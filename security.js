import { SlashCommandBuilder, PermissionFlagsBits as P, ChannelType, AuditLogEvent as A, Events, MessageFlags, EmbedBuilder } from 'discord.js';
import { createHash } from 'node:crypto';
import {config,saveConfig,openSecurity,Rolling,eligibleActor,permissionState,restoreValue} from './security-core.js';
const privateReply={flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
const sub=(name,description,fn=s=>s)=>s=>fn(s.setName(name).setDescription(description));
const modes=s=>s.addStringOption(o=>o.setName('mode').setDescription('Protection response').setRequired(true)
 .addChoices({name:'Off',value:'off'},{name:'Alert only (recommended)',value:'alert'},{name:'Automatic containment',value:'contain'}));
const channel=s=>s.addChannelOption(o=>o.setName('channel').setDescription('Select a text channel').addChannelTypes(ChannelType.GuildText).setRequired(true));
export const securityCommand=new SlashCommandBuilder().setName('realm-security').setDescription('Configure and review Realm security').setDefaultMemberPermissions(P.Administrator)
 .addSubcommand(sub('setup','Set your private staff security alert channel',channel))
 .addSubcommand(sub('antinuke','Set the anti-nuke response mode',modes))
 .addSubcommand(sub('antiraid','Set the anti-raid response mode',modes))
 .addSubcommand(sub('thresholds','Configure detection limits',s=>s
 .addIntegerOption(o=>o.setName('audit').setDescription('Audit actions within 60 seconds').setMinValue(2).setMaxValue(50))
 .addIntegerOption(o=>o.setName('joins').setDescription('New members within 60 seconds').setMinValue(3).setMaxValue(100))
 .addIntegerOption(o=>o.setName('spam').setDescription('Messages by one member within 10 seconds').setMinValue(5).setMaxValue(50))
 .addIntegerOption(o=>o.setName('mentions').setDescription('Distinct mentions in one message').setMinValue(3).setMaxValue(50))))
 .addSubcommand(sub('whitelist','Add or remove a trusted account',s=>s
 .addStringOption(o=>o.setName('action').setDescription('Whitelist action').setRequired(true).addChoices({name:'Add',value:'add'},{name:'Remove',value:'remove'}))
 .addUserOption(o=>o.setName('member').setDescription('Trusted account').setRequired(true))))
 .addSubcommand(sub('status','View security settings and permission checks'))
 .addSubcommand(sub('logs','View the ten latest incidents'))
 .addSubcommand(sub('lockdown','Temporarily restrict @everyone from sending in one text channel',channel))
 .addSubcommand(sub('unlock','Restore the saved @everyone Send Messages setting',channel));
const auditLabels=new Map([
 [A.ChannelDelete,'channel deletion'],[A.RoleDelete,'role deletion'],[A.MemberBanAdd,'member ban'],[A.MemberKick,'member kick'],
 [A.ChannelCreate,'channel creation'],[A.RoleCreate,'role creation'],[A.WebhookCreate,'webhook creation'],[A.WebhookDelete,'webhook deletion'],
 [A.BotAdd,'bot addition'],[A.GuildUpdate,'server settings change'],[A.RoleUpdate,'role changes'],[A.MemberRoleUpdate,'member role changes'],
 [A.ChannelOverwriteCreate,'channel overwrite creation'],[A.ChannelOverwriteUpdate,'channel overwrite update'],[A.ChannelOverwriteDelete,'channel overwrite deletion']
].filter(([id])=>id!==undefined));
const destructive=new Set([A.ChannelDelete,A.RoleDelete,A.MemberBanAdd,A.MemberKick,A.WebhookDelete]);
const riskyRoles=[P.Administrator,P.ManageGuild,P.ManageRoles,P.ManageChannels,P.ManageWebhooks,P.BanMembers,P.KickMembers,P.ModerateMembers,P.ManageMessages];
export function installSecurity(client,store,guildIds,{memberIntent=false,contentIntent=false}={}){
 const history=openSecurity(store),roll=new Rolling(),inflight=new Set();
 const timer=setInterval(()=>roll.trim(Date.now()),60000);timer.unref();
 const allowed=g=>guildIds.has(g.id);
 const cfg=g=>config(store,g.id);
 const exempt=(g,c,id)=>!eligibleActor(id,g.ownerId,client.user?.id,c.trusted);
 const admin=i=>{if(!i.memberPermissions?.has(P.Administrator))throw Error('Administrator permission is required.');};
 const owner=i=>{if(i.guild.ownerId!==i.user.id)throw Error('Only the server owner may change security settings or lock channels.');};
 const logChannel=async(g,c)=>{
  if(!c.channel)return null;
  const ch=await g.channels.fetch(c.channel).catch(()=>null);
  if(ch?.type!==ChannelType.GuildText||ch.guildId!==g.id||!ch.permissionsFor(g.roles.everyone)||ch.permissionsFor(g.roles.everyone).has(P.ViewChannel))return null;
  return ch;
 };
 async function alert(g,c,kind,actor,detail,key,contain){
  if(!roll.allowAlert(g.id+':'+key))return;
  const id=history.incident(g.id,kind,actor||'',detail);
  let response='Alert only';
  if(contain){try{response=await contain()}catch(e){response='Containment failed: '+String(e.message||e).slice(0,180)}}
  history.response(id,g.id,response);
  const ch=await logChannel(g,c);
  if(ch){const e=new EmbedBuilder().setColor(0x9966cc).setTitle('Realm security • '+kind).setDescription(detail)
   .addFields({name:'Account',value:actor?'<@'+actor+'> (`'+actor+'`)':'Not applicable'},{name:'Response',value:response}).setTimestamp();
   await ch.send({embeds:[e],allowedMentions:{parse:[]}}).catch(e=>console.error('Security log delivery failed:',e.message));
  }
  console.log('Realm security incident',g.id,kind,String(id),response);
 }
 async function stripDangerousRoles(g,id,c){
  // Only act on a confirmed audit executor; never ban, kick, or modify owner or trusted users.
  if(exempt(g,c,id))return 'Exempt account';
  const m=await g.members.fetch({user:id,force:true}).catch(()=>null);
  const me=g.members.me;
  if(!m||!me||!m.manageable||!me.permissions.has(P.ManageRoles))return 'Cannot contain: member or role hierarchy';
  if(m.roles.cache.some(r=>r.id!==g.id&&r.permissions.any(riskyRoles)&&(r.managed||r.comparePositionTo(me.roles.highest)>=0)))return 'Cannot safely contain: privileged role is managed or above bot';
  const roles=m.roles.cache.filter(r=>r.id!==g.id&&!r.managed&&r.comparePositionTo(me.roles.highest)<0&&r.permissions.any(riskyRoles));
  if(!roles.size)return 'No removable privileged roles';
  // Preserve ordinary roles; remove each known privileged role only.
  let removed=0;
  for(const role of roles.values()){try{await m.roles.remove(role,'Realm anti-nuke: confirmed audit activity');removed++}catch(e){console.error('Realm containment role removal failed',e.message)}}
  return 'Removed '+removed+'/'+roles.size+' privileged role(s); owner review required';
 }
 async function timeoutSpammer(m,c){
  if(!m||m.user.bot||exempt(m.guild,c,m.id)||m.permissions.has(P.Administrator)||!m.moderatable)return 'Cannot timeout or exempt account';
  if(m.communicationDisabledUntilTimestamp>Date.now())return 'Already timed out; unchanged';
  await m.timeout(5*60000,'Realm anti-raid: sustained message flood');return '5-minute timeout';
 }
 const safe=fn=>(...args)=>Promise.resolve(fn(...args)).catch(e=>console.error('Realm security error:',e.message||e));
 client.on(Events.GuildAuditLogEntryCreate,safe(async(entry,g)=>{
  if(!allowed(g))return;const c=cfg(g),id=entry.executorId,label=auditLabels.get(entry.action),now=Date.now();
  if(c.nuke==='off'||!label||exempt(g,c,id)||!entry.id||!roll.unique(g.id+':audit:'+entry.id,now)||Math.abs(now-entry.createdTimestamp)>120000)return;
  const base=g.id+':audit:'+id;
  const total=roll.hit(base,60000,now);
  const damage=destructive.has(entry.action)?roll.hit(base+':destructive',60000,now):0;
  if(total>=c.auditLimit){
   // For automatic role removal, require the destructive threshold itself, not mere creation or config churn.
   const act=c.nuke==='contain'&&damage>=c.auditLimit?()=>stripDangerousRoles(g,id,c):undefined;
   await alert(g,c,'Anti-nuke',id,total+' monitored audit actions in 60 seconds; latest: '+label+'.', 'audit:'+id+(act?':contain':':alert'),act);
  }
 }));
 client.on(Events.GuildMemberAdd,safe(async m=>{
  const g=m.guild;if(!allowed(g)||m.user.bot)return;const c=cfg(g);if(c.raid==='off')return;
  const now=Date.now(),n=roll.hit(g.id+':joins',60000,now);
  const young=now-m.user.createdTimestamp<24*3600000?roll.hit(g.id+':young',60000,now):0;
  if(n>=c.joinLimit)await alert(g,c,'Join surge','',n+' human accounts joined in 60 seconds. Review recent members.', 'join');
  if(young>=Math.max(3,Math.ceil(c.joinLimit/2)))await alert(g,c,'New account cluster','',young+' accounts younger than 24 hours joined in 60 seconds. Review only.', 'young');
 }));
 client.on(Events.MessageCreate,safe(async m=>{
  const g=m.guild;if(!g||!allowed(g)||m.author.bot||m.webhookId||!m.member)return;
  const c=cfg(g),id=m.author.id;if(c.raid==='off'||exempt(g,c,id))return;
  const now=Date.now(),base=g.id+':msg:'+id;
  const n=roll.hit(base,10000,now);
  if(n>=c.spamLimit){await alert(g,c,'Message flood',id,n+' messages in 10 seconds.', 'spam:'+id,c.raid==='contain'?()=>timeoutSpammer(m.member,c):undefined);return;}
  if(m.mentions.users.size+m.mentions.roles.size>=c.mentionLimit||m.mentions.everyone)
   await alert(g,c,'Mass mentions',id,'Message contained a large number of mentions. Review only.', 'mention:'+id);
  if(contentIntent&&m.content){
   const normalized=m.content.trim().toLowerCase().replace(/\s+/g,' ');
   if(normalized.length>=8){const digest=createHash('sha256').update(normalized).digest('hex');const repeats=roll.hit(base+':'+digest,15000,now);if(repeats>=5)await alert(g,c,'Repeated messages',id,'Five similar messages in 15 seconds. Review only.', 'repeat:'+id);}
   if(/(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)/i.test(m.content))await alert(g,c,'Invite link',id,'Discord invitation link detected; not necessarily malicious. Review only.', 'invite:'+id);
  }
 }));
 async function command(i){
  admin(i);const g=i.guild,c=cfg(g),n=i.options.getSubcommand(),me=g.members.me,send=content=>i.reply({content,...privateReply});
  if(n==='status')return send('**Realm security**\nAnti-nuke: '+c.nuke+' • Anti-raid: '+c.raid+'\nAudit threshold: '+c.auditLimit+'/60s • Join threshold: '+c.joinLimit+'/60s\nSpam: '+c.spamLimit+'/10s • Mentions: '+c.mentionLimit+'\nStaff channel: '+(c.channel?'<#'+c.channel+'>':'not configured')+'\nTrusted: '+(c.trusted.map(id=>'<@'+id+'>').join(', ').slice(0,500)||'none')+'\nView Audit Log: '+(me?.permissions.has(P.ViewAuditLog)?'yes':'NO')+' • Manage Roles: '+(me?.permissions.has(P.ManageRoles)?'yes':'NO')+' • Moderate Members: '+(me?.permissions.has(P.ModerateMembers)?'yes':'NO')+'\nMember intent: '+(memberIntent?'enabled':'disabled (join monitoring unavailable)')+' • Content intent: '+(contentIntent?'enabled':'disabled (repeat/invite checks unavailable)'));
  if(n==='logs'){const rows=history.recent(g.id);return send(rows.length?rows.map(x=>'#'+x.id+' • '+x.kind+' • <t:'+Math.floor(x.created/1000)+':R>\n'+x.detail+' '+x.response).join('\n\n').slice(0,1950):'No security incidents recorded.');}
  owner(i);
  if(n==='setup'){const ch=i.options.getChannel('channel');if(ch.type!==ChannelType.GuildText||ch.permissionsFor(g.roles.everyone)?.has(P.ViewChannel)||!ch.permissionsFor(g.roles.everyone))throw Error('Select a private staff-only text channel.');if(!ch.permissionsFor(me)?.has([P.ViewChannel,P.SendMessages,P.EmbedLinks]))throw Error('Bot requires View Channel, Send Messages and Embed Links in the staff channel.');saveConfig(store,g.id,{channel:ch.id});return send('Security alert channel saved. Use /realm-security antinuke and antiraid to enable monitoring.');}
  if(n==='antinuke'||n==='antiraid'){const mode=i.options.getString('mode');if(mode!=='off'&&!await logChannel(g,c))throw Error('Configure a private alert channel with setup first.');if(n==='antinuke'&&mode!=='off'&&!me?.permissions.has(P.ViewAuditLog))throw Error('Bot needs View Audit Log.');if(mode==='contain'&&!me?.permissions.has(n==='antinuke'?P.ManageRoles:P.ModerateMembers))throw Error('Bot lacks the permission needed for containment.');saveConfig(store,g.id,{[n==='antinuke'?'nuke':'raid']:mode});return send(n+' set to '+mode+'.');}
  if(n==='thresholds'){const patch={};for(const [opt,k] of [['audit','auditLimit'],['joins','joinLimit'],['spam','spamLimit'],['mentions','mentionLimit']]){const x=i.options.getInteger(opt);if(x!==null)patch[k]=x;}saveConfig(store,g.id,patch);return send('Thresholds saved.');}
  if(n==='whitelist'){const id=i.options.getUser('member').id, trusted=new Set(c.trusted);if(i.options.getString('action')==='add'){if(trusted.size>=100&&!trusted.has(id))throw Error('Whitelist limit reached.');trusted.add(id)}else trusted.delete(id);saveConfig(store,g.id,{trusted:[...trusted]});return send('Trusted-account list updated.');}
  if(n==='lockdown'||n==='unlock'){
   const selected=i.options.getChannel('channel'),key=g.id+':'+selected.id;
   const ch=await g.channels.fetch(selected.id,{force:true});
   if(!ch)throw Error('Channel no longer exists.');
   if(ch.type!==ChannelType.GuildText||ch.guildId!==g.id)throw Error('Choose a server text channel.');
   if(!ch.permissionsFor(me)?.has(P.ManageRoles))throw Error('Bot needs Manage Roles for this channel.');
   if(inflight.has(key))throw Error('A lock operation is already running.');
   inflight.add(key);
   try{
    const rec=store.get('SELECT prior FROM security_locks WHERE g=? AND c=?',g.id,ch.id);
    const current=permissionState(ch.permissionOverwrites.cache.get(g.id),P.SendMessages);
    if(n==='lockdown'){
     if(rec)throw Error('Channel already has a saved lockdown.');if(current==='deny')throw Error('Channel already denies @everyone Send Messages.');
     // Save first, so a restart cannot lose the old permission value.
     store.run('INSERT INTO security_locks VALUES(?,?,?)',g.id,ch.id,current);
     try{await ch.permissionOverwrites.edit(g.roles.everyone,{SendMessages:false},{reason:'Realm owner-requested lockdown'});}catch(e){throw Error('Lock may not have applied; saved prior state retained. Use unlock to review and clear. '+e.message);}
     return send('Locked @everyone Send Messages in <#'+ch.id+'>. Explicit role/member allows may bypass this. Use unlock to restore.');
    }
    if(!rec)throw Error('No saved Realm lockdown for this channel.');
    if(current==='deny')await ch.permissionOverwrites.edit(g.roles.everyone,{SendMessages:restoreValue(rec.prior)},{reason:'Realm owner-requested unlock'});
    else if(current!==rec.prior)throw Error('Permission changed outside Realm; refusing to overwrite it. Review the channel manually.');
    store.run('DELETE FROM security_locks WHERE g=? AND c=?',g.id,ch.id);
    return send('Saved Send Messages permission restored (other channel permissions unchanged).');
   }finally{inflight.delete(key)}
  }
 }
 return {command};
}
