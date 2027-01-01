import {SlashCommandBuilder,PermissionFlagsBits as P,ChannelType,MessageFlags,EmbedBuilder} from 'discord.js';
import {randomBytes} from 'node:crypto';
import {level,creatures} from './core.js';
import {openAscension,stages,dayKey} from './ascension-core.js';
import {renderRankCard} from './rank-card.js';
const ep={flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
const sub=(name,description,fn=s=>s)=>s=>fn(s.setName(name).setDescription(description));
const type=s=>s.addStringOption(o=>o.setName('type').setDescription('Activity category').setRequired(true).addChoices({name:'Text',value:'text'},{name:'Voice',value:'voice'}));
const threshold=s=>s.addIntegerOption(o=>o.setName('level').setDescription('Minimum activity level').setMinValue(2).setMaxValue(100).setRequired(true));
const role=s=>s.addRoleOption(o=>o.setName('role').setDescription('Cosmetic reward role').setRequired(true));
const backupId=s=>s.addStringOption(o=>o.setName('id').setDescription('Backup ID').setRequired(true));
export const rewardCommand=new SlashCommandBuilder().setName('realm-rewards').setDescription('Optional cosmetic activity level reward roles')
 .addSubcommand(sub('list','Show configured level reward roles'))
 .addSubcommand(sub('sync','Claim eligible cosmetic reward roles'))
 .addSubcommand(sub('add','Owner: configure a cosmetic level reward',s=>role(threshold(type(s)))))
 .addSubcommand(sub('remove','Owner: remove a reward rule (does not remove roles)',s=>role(threshold(type(s)))));
export const backupCommand=new SlashCommandBuilder().setName('realm-backup').setDescription('Owner-only server structure backup and recovery').setDefaultMemberPermissions(P.Administrator)
 .addSubcommand(sub('create','Save a server structure snapshot'))
 .addSubcommand(sub('list','List saved backups'))
 .addSubcommand(sub('download','Download the backup JSON privately',backupId))
 .addSubcommand(sub('preview','Preview missing roles and channels',backupId))
 .addSubcommand(sub('restore','Recover missing roles/channels as inert/private copies',s=>backupId(s).addStringOption(o=>o.setName('confirm').setDescription('Type RECOVER to confirm safe recovery').setRequired(true))))
 .addSubcommand(sub('delete','Delete a saved backup',s=>backupId(s).addStringOption(o=>o.setName('confirm').setDescription('Type DELETE to confirm').setRequired(true))));
const supported=new Set([ChannelType.GuildCategory,ChannelType.GuildText,ChannelType.GuildVoice,ChannelType.GuildAnnouncement]);
function cosmetic(g,r){
 if(!r||r.id===g.id||r.managed||!g.members.me?.permissions.has(P.ManageRoles)||r.comparePositionTo(g.members.me.roles.highest)>=0||r.permissions.bitfield!==0n)return false;
 // Never assign a level reward that grants access or special channel permissions.
 for(const ch of g.channels.cache.values()){if(ch.permissionOverwrites?.cache.get(r.id)?.allow.bitfield>0n)return false;}
 return true;
}
export function installAscension(store){
 const a=openAscension(store),running=new Set(),backupsRunning=new Set();
 const owner=i=>{if(i.guild.ownerId!==i.user.id)throw Error('Only the server owner may change these settings.');};
 const say=(i,content)=>i.reply({content,...ep});
 async function sync(member){
  if(!member||member.user.bot)return 0;const g=member.guild,key=g.id+':'+member.id;if(running.has(key))return 0;
  const earned=a.earned(g.id,member.id).filter(r=>!member.roles.cache.has(r.role));if(!earned.length)return 0;
  running.add(key);try{let count=0;for(const x of earned){if(!store.isTracking(g.id,member.id))break;const r=g.roles.cache.get(x.role);if(cosmetic(g,r)&&member.manageable){try{await member.roles.add(r,'Realm activity level reward');count++;}catch(e){console.warn('Realm reward role failed',e.message);}}}return count;}finally{running.delete(key);}
 }
 async function reward(i){const n=i.options.getSubcommand(),g=i.guild,id=g.id;
  if(n==='list')return say(i,a.rewards(id).map(r=>(r.kind==='text'?'Text':'Voice')+' level '+r.level+' → <@&'+r.role+'>').join('\n').slice(0,1900)||'No level rewards configured.');
  if(n==='sync'){if(!store.isTracking(id,i.user.id))throw Error('Opt in with /realm tracking first.');await i.deferReply(ep);const m=await g.members.fetch({user:i.user.id,force:true});return i.editReply('Awarded '+await sync(m)+' new eligible cosmetic role(s).');}
  owner(i);const k=i.options.getString('type'),l=i.options.getInteger('level'),r=i.options.getRole('role');
  if(n==='add'){await g.channels.fetch();if(!cosmetic(g,r))throw Error('Use a manageable cosmetic role with no server permissions or channel permission grants.');if(a.rewards(id).length>=100)throw Error('Reward limit reached.');store.run('INSERT OR IGNORE INTO level_rewards VALUES(?,?,?,?)',id,k,l,r.id);return say(i,'Level reward saved. Eligible participating members receive it when they next earn XP or run /realm-rewards sync.');}
  store.run('DELETE FROM level_rewards WHERE g=? AND kind=? AND level=? AND role=?',id,k,l,r.id);return say(i,'Reward rule removed. Existing roles were not removed.');
 }
 async function rank(i){
  const target=i.options.getUser('member')||i.user,other=target.id!==i.user.id;
  if(target.bot)return say(i,'Choose a human member.');
  // A selected user must be a current member of this server.
  const member=other?i.options.getMember('member'):i.member;
  if(other&&!member)return say(i,'Choose a current member of this server.');
  const p=a.rankView(i.guildId,i.user.id,target.id);
  if(!p)return say(i,other?'No available activity ranking for that member.':'Tracking is off. Use /realm tracking to opt in.');
  const name=member?.displayName||member?.nick||target.username;
  const rankOnly=p.detail==='rank-only';
  const detail=(kind)=>{const text=kind==='Text',xp=text?p.text_xp:p.voice_xp,l=rankOnly?(text?p.textLevel:p.voiceLevel):level(xp),r=text?p.textRank:p.voiceRank;
   return kind+' level '+l+' • rank #'+r+(rankOnly?'':' • '+xp+' XP')+(p.detail==='self'?' • '+(text?p.messages+' messages':p.minutes+' minutes'):'');};
  const description=detail('Text')+'\n'+detail('Voice');
  if(!i.appPermissions?.has(P.EmbedLinks))return say(i,'Amethyst activity • '+name+'\n'+description);
  const e=new EmbedBuilder().setColor(0x9465c9).setTitle('Amethyst activity • '+name).setDescription(description);
  if(!i.appPermissions?.has(P.AttachFiles))return i.reply({embeds:[e],...ep});
  let png;try{png=renderRankCard({...p,name});}catch{return i.reply({embeds:[e],...ep});}
  e.setImage('attachment://amethyst-rank.png');return i.reply({embeds:[e],files:[{attachment:png,name:'amethyst-rank.png'}],...ep});
 }
 async function progression(i,n){const g=i.guildId,u=i.user.id,p=store.player(g,u);
  if(n==='evolve'){const x=a.evolve(g,u);return say(i,'✨ '+creatures[p.creature].name+' evolved into its '+x.name+' form! Power and guard increased.');}
  if(n==='evolution'){if(!p.creature)return say(i,'Choose a familiar first.');const s=a.stage(g,u,p.creature),next=stages[s];return say(i,'**'+creatures[p.creature].name+'** • '+(s?stages[s-1].name:'Base form')+'\n'+(next?'Next: '+next.name+' at adventure level '+next.level+' for '+next.cost+' shards.':'Final evolution reached.'));}
  if(n==='quests')return say(i,'**Daily quests • '+dayKey()+' UTC**\n'+a.questList(g,u).map(q=>(q.claimed?'✅':q.progress>=q.target?'🎁':'▫️')+' '+q.name+' — '+Math.min(q.progress,q.target)+'/'+q.target+' • '+q.reward+' shards').join('\n')+'\nUse /realm quest-claim to collect completed rewards.');
  if(n==='quest-claim'){const v=a.claimQuests(g,u);return say(i,v?'Claimed '+v+' shards!':'No unclaimed completed quests yet.');}
  if(n==='achievements')return say(i,'**Your achievements**\n'+a.achievementList(g,u).map(x=>(x.progress>=x.target?'🏅':'▫️')+' '+x.name+' — '+Math.min(x.target,x.progress)+'/'+x.target).join('\n'));
 }
 const readBackup=(g,id)=>{const b=store.get('SELECT * FROM realm_backups WHERE g=? AND id=?',g,id);if(!b)throw Error('Backup not found in this server.');return {...b,data:JSON.parse(b.snapshot)};};
 const recoverTarget=(g,id,source)=>store.get('SELECT target FROM realm_recovery WHERE g=? AND backup=? AND source=?',g,id,source)?.target;
 const saveTarget=(g,id,source,target)=>store.run('INSERT INTO realm_recovery VALUES(?,?,?,?) ON CONFLICT(g,backup,source) DO UPDATE SET target=excluded.target',g,id,source,target);
 async function backup(i){owner(i);const g=i.guild,gid=g.id,n=i.options.getSubcommand(),id=i.options.getString('id');
  if(n==='list')return say(i,store.all('SELECT id,created FROM realm_backups WHERE g=? ORDER BY created DESC',gid).map(x=>x.id+' • <t:'+Math.floor(x.created/1000)+':F>').join('\n')||'No snapshots yet.');
  if(n==='download'){const b=readBackup(gid,id);return i.reply({content:'Private structure snapshot. Contains role and channel permission metadata, not messages.',files:[{attachment:Buffer.from(JSON.stringify(b.data,null,2)),name:'realm-backup-'+id+'.json'}],...ep});}
  if(n==='delete'){if(i.options.getString('confirm')!=='DELETE')throw Error('Type DELETE to confirm.');if(backupsRunning.has(gid))throw Error('A backup operation is in progress.');readBackup(gid,id);store.tx(()=>{store.run('DELETE FROM realm_backups WHERE g=? AND id=?',gid,id);store.run('DELETE FROM realm_recovery WHERE g=? AND backup=?',gid,id)});return say(i,'Snapshot deleted. Recovered channels and roles were not changed.');}
  if(backupsRunning.has(gid))throw Error('A backup operation is already running.');backupsRunning.add(gid);
  try{await i.deferReply(ep);const roles=await g.roles.fetch(),channels=await g.channels.fetch();
   if(n==='create'){
    if(store.get('SELECT COUNT(*) AS n FROM realm_backups WHERE g=?',gid).n>=10)throw Error('10 snapshots already saved. Download and delete an older snapshot first.');
    const data={version:1,guildId:gid,name:g.name,created:Date.now(),roles:[...roles.values()].map(r=>({id:r.id,name:r.name,position:r.position,permissions:r.permissions.bitfield.toString(),color:r.color,hoist:r.hoist,mentionable:r.mentionable,managed:r.managed})),channels:[...channels.values()].filter(Boolean).map(c=>({id:c.id,name:c.name,type:c.type,parent:c.parentId??null,position:c.rawPosition??0,topic:c.topic??null,nsfw:c.nsfw??false,overwrites:[...(c.permissionOverwrites?.cache.values()??[])].map(o=>({id:o.id,type:o.type,allow:o.allow.bitfield.toString(),deny:o.deny.bitfield.toString()}))}))};
    const snapshot=JSON.stringify(data);if(Buffer.byteLength(snapshot)>7*1024*1024)throw Error('Snapshot is over the safe attachment size.');const bid=randomBytes(6).toString('hex');store.run('INSERT INTO realm_backups VALUES(?,?,?,?)',gid,bid,data.created,snapshot);return i.editReply('Snapshot '+bid+' saved: '+data.roles.length+' roles, '+data.channels.length+' channels. Use download to export or preview to review recovery.');
   }
   const b=readBackup(gid,id),data=b.data;if(data.guildId!==gid)throw Error('Backup ownership mismatch.');
   const hasRole=r=>roles.has(r.id)||roles.has(recoverTarget(gid,id,r.id));const hasChannel=c=>channels.has(c.id)||channels.has(recoverTarget(gid,id,c.id));
   const missingRoles=data.roles.filter(r=>!r.managed&&r.id!==gid&&!hasRole(r));const missingChannels=data.channels.filter(c=>supported.has(c.type)&&!hasChannel(c));const unsupported=data.channels.filter(c=>!supported.has(c.type)&&!hasChannel(c)).length;
   if(n==='preview')return i.editReply('Missing recoverable roles: '+missingRoles.length+' • channels/categories: '+missingChannels.length+' • unsupported missing channels: '+unsupported+'\nRecovery creates inert roles and private channels only. No existing objects, role assignments or permission grants are modified.');
   if(i.options.getString('confirm')!=='RECOVER')throw Error('Type RECOVER to confirm.');if(!g.members.me?.permissions.has([P.ManageRoles,P.ManageChannels]))throw Error('Bot needs Manage Roles and Manage Channels for recovery.');
   let done=0,failed=0;const limit=15;
   for(const r of missingRoles){if(done+failed>=limit)break;try{const newRole=await g.roles.create({name:r.name.slice(0,100),permissions:0n,color:r.color,hoist:false,mentionable:false,reason:'Realm safe recovery — owner review required'});saveTarget(gid,id,r.id,newRole.id);roles.set(newRole.id,newRole);done++;}catch(e){failed++;console.warn('Realm recovery role:',e.message);}}
   const ordered=[...missingChannels].sort((x,y)=>Number(y.type===ChannelType.GuildCategory)-Number(x.type===ChannelType.GuildCategory));
   for(const c of ordered){if(done+failed>=limit)break;const parent=c.parent&&(channels.get(c.parent)||channels.get(recoverTarget(gid,id,c.parent)));if(c.parent&&!parent)continue;
    try{const options={name:c.name.slice(0,100),type:c.type===ChannelType.GuildAnnouncement?ChannelType.GuildText:c.type,permissionOverwrites:[{id:gid,deny:[P.ViewChannel]}],reason:'Realm safe recovery — owner review required'};if(parent?.type===ChannelType.GuildCategory)options.parent=parent.id;const newChannel=await g.channels.create(options);saveTarget(gid,id,c.id,newChannel.id);channels.set(newChannel.id,newChannel);done++;}catch(e){failed++;console.warn('Realm recovery channel:',e.message);}}
   return i.editReply('Created '+done+' safe recovery object(s); '+failed+' failed. Run preview and restore again for remaining objects (15 attempts per run). Review permissions and role assignments manually.');
  }finally{backupsRunning.delete(gid);}
 }
 return {a,rank,progression,reward,backup,sync};
}
