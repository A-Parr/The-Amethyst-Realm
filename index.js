import 'dotenv/config';
import {securityCommand,installSecurity} from './security.js';
import {installAscension,rewardCommand,backupCommand} from './ascension.js';
import {installCelebrations} from './celebrations.js';
import { Client,GatewayIntentBits,ChannelType,SlashCommandBuilder,PermissionFlagsBits,EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,ModalBuilder,TextInputBuilder,TextInputStyle,MessageFlags,Events } from 'discord.js';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomInt,randomUUID} from 'node:crypto';
import {openStore,creatures,items,level,nextXP,duration,parseGuildIds} from './core.js';
const token=process.env.DISCORD_TOKEN;
if(!token)throw Error('Set DISCORD_TOKEN in environment variables.');
const guildIds=parseGuildIds(process.env.GUILD_ID,process.env.GUILD_IDS);
const dir=process.env.DATA_DIR||'./data';mkdirSync(dir,{recursive:true});const store=openStore(join(dir,'realm.sqlite'));
const {player,set,run,get,all,setting}=store;
const memberIntent=process.env.SECURITY_MEMBER_INTENT==='true',contentIntent=process.env.SECURITY_CONTENT_INTENT==='true';
const intents=[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.GuildVoiceStates,GatewayIntentBits.GuildModeration];
if(memberIntent)intents.push(GatewayIntentBits.GuildMembers);
if(contentIntent)intents.push(GatewayIntentBits.MessageContent);
const client=new Client({intents});
const security=installSecurity(client,store,guildIds,{memberIntent,contentIntent});
const asc=installAscension(store);
const cheers=installCelebrations(store,client);
const ep={flags:MessageFlags.Ephemeral}, color=0x9465c9;
const embed=(title,description)=>new EmbedBuilder().setColor(color).setTitle(title).setDescription(description);
const reply=(i,title,desc,priv=true)=>i.reply({embeds:[embed(title,desc)],...(priv?ep:{})});
const str=(s,n,d,req=true)=>s.addStringOption(o=>o.setName(n).setDescription(d).setRequired(req));
const usr=(s,n='member',req=true)=>s.addUserOption(o=>o.setName(n).setDescription('Choose a member').setRequired(req));
const num=(s,n,d,min=1,max=1000000,req=true)=>s.addIntegerOption(o=>o.setName(n).setDescription(d).setMinValue(min).setMaxValue(max).setRequired(req));
const role=(s,n='role',req=true)=>s.addRoleOption(o=>o.setName(n).setDescription('Choose a role').setRequired(req));
const choice=(s,n,d,arr)=>s.addStringOption(o=>o.setName(n).setDescription(d).setRequired(true).addChoices(...arr.map(([name,value])=>({name,value}))));
const sub=(b,n,d,f=s=>s)=>b.addSubcommand(s=>f(s.setName(n).setDescription(d)));
const realm=new SlashCommandBuilder().setName('realm').setDescription('Explore an enchanted woodland realm');
sub(realm,'help','Discover the realm and commands');
sub(realm,'familiar','Choose your magical identity',s=>choice(s,'creature','Choose your familiar',Object.entries(creatures).map(([k,v])=>[v.emoji+' '+v.name,k])));
sub(realm,'profile','View your adventurer profile');
sub(realm,'explore','Discover an enchanted location');
sub(realm,'daily','Collect a daily shard gift');
sub(realm,'rest','Restore your familiar health');
sub(realm,'wallet','View your virtual shards');
sub(realm,'gift','Give virtual shards to another player',s=>num(usr(s),'amount','Shards to give'));
sub(realm,'merchant','View the magical merchant');
sub(realm,'buy','Buy an adventure item',s=>choice(s,'item','Item',Object.entries(items).map(([k,v])=>[v.name,k])));
sub(realm,'use','Use an adventure item',s=>choice(s,'item','Item',Object.entries(items).map(([k,v])=>[v.name,k])));
sub(realm,'inventory','View your collected items');
sub(realm,'market','View server reward roles');
sub(realm,'redeem','Redeem a server reward role',s=>str(s,'name','Exact reward name'));
sub(realm,'tracking','Manage your activity privacy',s=>choice(s,'mode','Choose your tracking preference',[['Opt in','on'],['Opt out and erase activity','off'],['Follow server default','default'],['Check status','status']]));
sub(realm,'rank','View text and voice ranks for yourself or a member',s=>usr(s,'member',false));
sub(realm,'leaderboard','View participating community activity',s=>choice(s,'type','Ranking type',[['Text','text_xp'],['Voice','voice_xp']]));
sub(realm,'duel','Invite another member to a friendly contest',s=>usr(s));
sub(realm,'evolution','See your familiar evolution and next stage');
sub(realm,'evolve','Evolve your familiar using adventure levels and shards');
sub(realm,'quests','View daily quests');
sub(realm,'quest-claim','Collect completed quest rewards');
sub(realm,'achievements','View your achievement progress');
sub(realm,'celebrations','Choose public or private level celebrations',s=>choice(s,'mode','Celebration privacy',[['Allow public celebrations','public'],['Share full public rank cards','card'],['Keep celebrations private','private'],['Follow server default','default'],['Check status','status']]));
const admin=new SlashCommandBuilder().setName('realm-admin').setDescription('Configure the realm and run staff tools').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
admin.addSubcommandGroup(g=>g.setName('tracking').setDescription('Manage the server activity tracking default')
 .addSubcommand(s=>s.setName('enable').setDescription('Enable automatic activity tracking and post a privacy notice')
  .addChannelOption(o=>o.setName('channel').setDescription('Member-visible channel for the privacy notice').addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement).setRequired(true)))
 .addSubcommand(s=>s.setName('disable').setDescription('Disable automatic tracking; individual opt-ins remain active'))
 .addSubcommand(s=>s.setName('status').setDescription('View server tracking defaults and stored preferences')));
admin.addSubcommandGroup(g=>g.setName('celebrations').setDescription('Configure optional level celebrations')
 .addSubcommand(s=>s.setName('setup').setDescription('Choose a celebration channel and privacy policy')
  .addChannelOption(o=>o.setName('channel').setDescription('Member-visible celebration channel').addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement).setRequired(true))
  .addStringOption(o=>o.setName('frequency').setDescription('Which levels to celebrate').setRequired(true).addChoices({name:'Every level + milestones',value:'all'},{name:'Milestones only',value:'milestones'}))
  .addStringOption(o=>o.setName('visibility').setDescription('Default privacy for public celebrations').setRequired(true).addChoices({name:'Members must opt in (recommended)',value:'opt-in'},{name:'Automatic unless private',value:'automatic'})))
 .addSubcommand(s=>s.setName('disable').setDescription('Disable public level celebrations'))
 .addSubcommand(s=>s.setName('status').setDescription('Show level celebration settings')));
sub(admin,'xp-rate','Set activity XP per eligible minute',s=>num(choice(s,'type','Activity type',[['Text','text_rate'],['Voice','voice_rate']]),'amount','XP',1,100));
sub(admin,'shards','Adjust a player balance',s=>num(choice(usr(s),'action','Adjustment',[['Give','give'],['Remove','remove']]),'amount','Shards'));
sub(admin,'market-add','Create a role reward',s=>role(num(str(s,'name','Reward name'),'cost','Shard cost')));
sub(admin,'market-remove','Remove a reward',s=>str(s,'name','Exact reward name'));
sub(admin,'log-channel','Set moderation audit channel',s=>s.addChannelOption(o=>o.setName('channel').setDescription('Private staff text channel').setRequired(true)));
sub(admin,'temp-role','Assign a temporary role',s=>str(role(usr(s)),'duration','e.g. 2h or 7d'));
sub(admin,'warn','Record a private moderation warning',s=>str(usr(s),'reason','Reason'));
sub(admin,'cases','View moderation history privately',s=>usr(s));
sub(admin,'timeout','Apply a Discord timeout',s=>str(str(usr(s),'duration','e.g. 15m or 2h'),'reason','Reason'));
sub(admin,'quarantine','Assign a preconfigured restricted role',s=>role(usr(s)));
sub(admin,'release','Remove a restricted role',s=>role(usr(s)));
sub(admin,'slowmode','Adjust current channel slow mode',s=>num(s,'seconds','Seconds',0,21600));
sub(admin,'giveaway','Create a giveaway in this channel',s=>role(num(str(str(s,'prize','Prize'),'duration','e.g. 2h or 3d'),'winners','Winner count',1,20),'role',false));
sub(admin,'giveaway-end','End a giveaway by message ID',s=>str(s,'id','Giveaway message ID'));
sub(admin,'giveaway-reroll','Choose replacement winners',s=>str(s,'id','Giveaway message ID'));
sub(admin,'giveaway-cancel','Cancel an active giveaway',s=>str(s,'id','Giveaway message ID'));
sub(admin,'giveaway-list','List active giveaways');
const play=new SlashCommandBuilder().setName('realm-play').setDescription('Play cozy minigames');
sub(play,'number','Guess the secret number');
sub(play,'memory','Find matching woodland symbols');
sub(play,'minefield','Find crystals without disturbing sleeping sprites');
sub(play,'typing','Type an enchanted phrase from memory');
sub(play,'three','Play three-in-a-row against the realm');
const sessions=new Map();
const btn=(id,label,style=ButtonStyle.Secondary,disabled=false)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
const row=(...b)=>new ActionRowBuilder().addComponents(b);
const shuffled=a=>{a=[...a];for(let j=a.length-1;j>0;j--){let k=randomInt(j+1);[a[j],a[k]]=[a[k],a[j]];}return a;};
function ensureRole(i,r,member,market=false){
 if(!r||r.managed||r.id===i.guild.id||!i.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)||r.position>=i.guild.members.me.roles.highest.position)throw Error('That role cannot be managed by the bot.');
 if(i.guild.ownerId!==i.user.id&&r.position>=i.member.roles.highest.position)throw Error('That role is above your role.');
 const dangerous=[PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.ViewAuditLog,PermissionFlagsBits.MentionEveryone];
 if(r.permissions.any(dangerous))throw Error('Privileged roles cannot be assigned by realm features.');
 if(member&&i.guild.ownerId!==i.user.id&&member.roles.highest.position>=i.member.roles.highest.position)throw Error('That member is not below your role.');
}
function requirePerm(i,p){if(!i.memberPermissions.has(p))throw Error('You lack the required Discord permission.');}
async function audit(i,u,action,reason){
 run('INSERT INTO cases(g,u,staff,action,reason,created) VALUES(?,?,?,?,?,?)',i.guildId,u,i.user.id,action,reason,Date.now());
 const channel=setting(i.guildId,'log_channel');if(channel){const c=await client.channels.fetch(channel).catch(()=>null);if(c?.isTextBased()&&c.guildId===i.guildId&&!c.permissionsFor(i.guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel))await c.send({embeds:[embed('Realm staff action',action+' • <@'+u+'>\nStaff: <@'+i.user.id+'>\n'+reason)],allowedMentions:{parse:[]}}).catch(console.error);}
}
function giveawayEmbed(x){return embed('🎁 Realm Giveaway',x.prize+'\n'+(x.status==='active'?'Ends <t:'+Math.floor(x.ends/1000)+':R>\nWinners: '+x.winners+(x.role?'\nRequired role: <@&'+x.role+'>':''):'Status: '+x.status+'\n'+(JSON.parse(x.result).map(u=>'<@'+u+'>').join(', ')||'No winners')));}
async function finishGiveaway(x,reroll=false){
 const guild=await client.guilds.fetch(x.g),c=await guild.channels.fetch(x.c);
 if(!c?.isTextBased())throw Error('Giveaway channel is inaccessible.');
 const pool=[];for(const entry of all('SELECT u FROM entries WHERE id=?',x.id)){let m=await guild.members.fetch(entry.u).catch(()=>null);if(m&&!m.user.bot&&(!x.role||m.roles.cache.has(x.role))&&(!reroll||!JSON.parse(x.result).includes(m.id)))pool.push(m.id);}
 const winners=shuffled(pool).slice(0,x.winners);run("UPDATE giveaways SET status='ended',result=? WHERE id=?",JSON.stringify(winners),x.id);
 const fresh=get('SELECT * FROM giveaways WHERE id=?',x.id);const message=await c.messages.fetch(x.id).catch(()=>null);await message?.edit({embeds:[giveawayEmbed(fresh)],components:[],allowedMentions:{parse:[]}});await c.send({content:winners.length?'🎉 Realm giveaway winners: '+winners.map(u=>'<@'+u+'>').join(', '):'The realm giveaway ended with no eligible entrants.',allowedMentions:{users:winners}});
}
async function handleRealm(i,n){
 const g=i.guildId,u=i.user.id,p=player(g,u),s=k=>i.options.getString(k),member=()=>i.options.getUser('member');
 switch(n){
 case 'help':return reply(i,'🔮 Welcome to The Amethyst Realm','Choose a magical familiar, explore, earn virtual shards and visit the merchant.\n**Adventure:** /realm familiar, explore, rest, daily, profile\n**Economy:** /realm wallet, gift, merchant, buy, use, inventory, market, redeem\n**Activity (optional):** /realm tracking, rank, leaderboard\n**Games:** /realm-play • **Friendly contests:** /realm duel\n**Ascension:** /realm evolution, evolve, quests, quest-claim, achievements; /realm-rewards list, sync.\nShards have no real-world monetary value.');
 case 'familiar':set(g,u,'creature',s('creature'));return reply(i,'Familiar bonded',creatures[s('creature')].emoji+' '+creatures[s('creature')].name+' is your adventure companion!');
 case 'profile':return reply(i,'Your adventure profile',(creatures[p.creature]?.name||'No familiar yet')+'\nLevel '+level(p.xp)+' • '+p.xp+'/'+nextXP(p.xp)+' XP\nHealth '+p.health+'/10\n💎 '+p.gems+' shards');
 case 'explore':{const r=store.explore(g,u);asc.a.record(g,u,'explore');return reply(i,'🌿 '+r.e.name,(r.success?'You discovered '+r.e.target+'!':'You explored carefully and returned with a small discovery.')+'\n+'+r.xp+' XP • +'+r.gems+' shards');}
 case 'daily':store.claim(g,u);asc.a.record(g,u,'daily');return reply(i,'Daily gift','You received 30 amethyst shards.');
 case 'rest':set(g,u,'health',10);return reply(i,'A quiet respite','Your familiar is fully rested.');
 case 'wallet':return reply(i,'Your wallet','💎 '+p.gems+' virtual shards');
 case 'gift':{const t=member();if(t.bot)throw Error('Choose a human member.');store.transfer(g,u,t.id,i.options.getInteger('amount'));return reply(i,'Gift delivered','Your shards have been transferred.');}
 case 'merchant':return reply(i,'The Lantern Merchant',Object.entries(items).map(([k,v])=>v.name+' • '+v.cost+' shards').join('\n'));
 case 'buy':store.buy(g,u,s('item'));return reply(i,'Purchased',items[s('item')].name);
 case 'use':store.use(g,u,s('item'));return reply(i,'Item used',items[s('item')].name);
 case 'inventory':return reply(i,'Your satchel',all('SELECT item,qty FROM inventory WHERE g=? AND u=? AND qty>0',g,u).map(x=>items[x.item]?.name+' × '+x.qty).join('\n')||'Nothing collected yet.');
 case 'market':return reply(i,'Community market',all('SELECT name,cost FROM shop WHERE g=? ORDER BY cost LIMIT 30',g).map(x=>x.name+' • '+x.cost+' shards').join('\n')||'No rewards are listed yet.');
 case 'redeem':{await i.deferReply(ep);const x=get('SELECT * FROM shop WHERE g=? AND name=?',g,s('name'));if(!x)throw Error('Reward not found.');const r=await i.guild.roles.fetch(x.role),m=await i.guild.members.fetch(u);if(!r)throw Error('Reward role no longer exists.');const fake={...i,guild:i.guild,user:i.guild.ownerId===u?i.user:{id:i.guild.ownerId},member:i.member};ensureRole(fake,r,null,true);if(m.roles.cache.has(r.id))throw Error('You already have this role.');store.tx(()=>{const balance=player(g,u).gems;if(balance<x.cost)throw Error('Not enough shards.');set(g,u,'gems',balance-x.cost);});try{await m.roles.add(r,'Realm market reward');}catch(e){set(g,u,'gems',player(g,u).gems+x.cost);throw e;}return i.editReply('Redeemed '+x.name+'!');}
 case 'tracking':{
  const mode=s('mode'),t=mode==='status'?store.trackingStatus(g,u):store.setTracking(g,u,mode);
  const pref=t.mode===1?'Explicit opt-in':t.mode===-1?'Explicit opt-out':t.mode===-2?'Private legacy preference':'Follow server default';
  return reply(i,'Activity privacy','Tracking: **'+(t.active?'ON':'OFF')+'**\nPreference: '+pref+'\nServer default: '+(t.automatic?'ON':'OFF')+(mode==='off'?'\nYour recorded activity has been erased.':'')+'\nOnly message counts and eligible voice minutes are recorded, never message bodies or audio.');
 }
 case 'rank':return asc.rank(i);
 case 'celebrations':return cheers.member(i);
 case 'evolve':case 'evolution':case 'quests':case 'quest-claim':case 'achievements':return asc.progression(i,n);
 case 'leaderboard':{const k=s('type');const a=store.leaderboard(g,k);return reply(i,'Activity leaderboard',a.map((x,j)=>(j+1)+'. <@'+x.u+'> • '+x.xp+' XP').join('\n')||'No participating members yet.');}
 case 'duel':{const target=member();if(target.bot||target.id===u)throw Error('Choose another human member.');const id=randomUUID();sessions.set(id,{kind:'duel',owner:u,target:target.id,g,ends:Date.now()+120000});return i.reply({content:'<@'+target.id+'>, a friendly magical contest invitation from <@'+u+'>. Accept only if you want to play.',allowedMentions:{users:[target.id]},components:[row(btn('r:'+id+':accept','Accept',ButtonStyle.Success),btn('r:'+id+':decline','Decline'))]});}
 }
}
const trackingChanges=new Set();
async function handleTrackingAdmin(i,n){
 requirePerm(i,PermissionFlagsBits.ManageGuild);const g=i.guildId;
 if(n==='status'){
  const t=store.trackingSummary(g);
  return reply(i,'Server activity tracking','Automatic tracking: **'+(t.automatic?'ON':'OFF')+'**\nExplicit opt-ins: '+t.manual+'\nStored default-followers: '+t.following+'\nExplicit opt-outs: '+t.optedOut+'\nProtected legacy records: '+t.legacy+'\nOnly stored records are counted. Eligible new members follow the server default. Individual opt-outs override it.');
 }
 if(trackingChanges.has(g))throw Error('A tracking setting change is in progress.');
 if(n==='disable'){store.setTrackingDefault(g,false);return reply(i,'Server tracking disabled','Automatic tracking is OFF. Explicit opt-ins remain active. XP is preserved; default-following members stop earning XP and are hidden from rankings.');}
 if(n!=='enable')throw Error('Unknown tracking action.');
 if(store.trackingDefault(g))return reply(i,'Server tracking','Automatic tracking is already ON.');
 const c=i.options.getChannel('channel');
 if(!c||c.guildId!==g||!c.isTextBased()||c.isThread()||typeof c.send!=='function')throw Error('Choose a member-visible server text channel.');
 trackingChanges.add(g);
 try{
  await i.deferReply(ep);
  await c.send({content:'**The Amethyst Realm: Activity Tracking**\nThis server is enabling automatic message and eligible voice activity XP. The bot records counts, XP and voice minutes, not message content or audio. Rankings are visible to members who use the leaderboard. Participation is optional. Use `/realm tracking mode:Opt out and erase activity` at any time to stop tracking and clear your activity totals. Use `/realm tracking` to check status or choose your preference. Existing private legacy records stay private until their members choose otherwise.',allowedMentions:{parse:[]}});
  store.setTrackingDefault(g,true);
  return i.editReply('Automatic tracking is ON for this server. Notice posted in <#'+c.id+'>. Individual opt-outs and protected legacy records remain private. XP starts with future eligible activity only.');
 }finally{trackingChanges.delete(g);}
}
async function handleAdmin(i,n){
 if(i.options.getSubcommandGroup(false)==='tracking')return handleTrackingAdmin(i,n);
 if(i.options.getSubcommandGroup(false)==='celebrations')return cheers.admin(i,n);
 requirePerm(i,PermissionFlagsBits.ManageGuild);const g=i.guildId,s=k=>i.options.getString(k),a=k=>i.options.getInteger(k),u=i.options.getUser('member'),r=i.options.getRole('role');
 switch(n){
 case 'xp-rate':setting(g,s('type'),String(a('amount')));return reply(i,'Rate saved','New activity rate: '+a('amount')+' XP.');
 case 'shards':{const p=player(g,u.id);set(g,u.id,'gems',Math.max(0,p.gems+a('amount')*(s('action')==='give'?1:-1)));return reply(i,'Balance adjusted','Updated virtual shard balance.');}
 case 'market-add':requirePerm(i,PermissionFlagsBits.ManageRoles);ensureRole(i,r);if(s('name').length>80)throw Error('Keep names under 80 characters.');run('INSERT INTO shop VALUES(?,?,?,?) ON CONFLICT(g,name) DO UPDATE SET cost=excluded.cost,role=excluded.role',g,s('name'),a('cost'),r.id);return reply(i,'Reward listed',s('name'));
 case 'market-remove':run('DELETE FROM shop WHERE g=? AND name=?',g,s('name'));return reply(i,'Market updated','Reward removed.');
 case 'log-channel':{const c=i.options.getChannel('channel');if(!c.isTextBased()||c.permissionsFor(i.guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel))throw Error('Select a private staff text channel.');setting(g,'log_channel',c.id);return reply(i,'Settings saved','Staff audit channel set.');}
 case 'temp-role':case 'quarantine':case 'release':{requirePerm(i,PermissionFlagsBits.ManageRoles);const m=await i.guild.members.fetch(u.id);ensureRole(i,r,m);if(n==='release'){await m.roles.remove(r,'Realm release');run('DELETE FROM temporary WHERE g=? AND u=? AND role=?',g,u.id,r.id);}else{if(m.roles.cache.has(r.id))throw Error('Member already holds this role.');const ms=n==='temp-role'?duration(s('duration')):null;await m.roles.add(r,'Realm '+n);if(ms)run('INSERT OR REPLACE INTO temporary VALUES(?,?,?,?)',g,u.id,r.id,Date.now()+ms);}await audit(i,u.id,n,r.name);return reply(i,'Role updated','Action recorded.');}
 case 'warn':requirePerm(i,PermissionFlagsBits.ModerateMembers);await audit(i,u.id,'warning',s('reason').slice(0,1000));return reply(i,'Warning recorded','Staff-only record created; no DM sent.');
 case 'cases':requirePerm(i,PermissionFlagsBits.ModerateMembers);return reply(i,'Recent staff records',all('SELECT * FROM cases WHERE g=? AND u=? ORDER BY id DESC LIMIT 8',g,u.id).map(x=>'#'+x.id+' '+x.action+' • '+x.reason.slice(0,250)).join('\n')||'No records.');
 case 'timeout':{requirePerm(i,PermissionFlagsBits.ModerateMembers);const ms=duration(s('duration'));if(ms>28*86400000)throw Error('Discord timeouts are limited to 28 days.');const m=await i.guild.members.fetch(u.id);if(!m.moderatable||(i.guild.ownerId!==i.user.id&&m.roles.highest.position>=i.member.roles.highest.position))throw Error('Cannot moderate that member.');await m.timeout(ms,s('reason').slice(0,500));await audit(i,u.id,n,s('reason').slice(0,1000));return reply(i,'Timeout applied','Action recorded.');}
 case 'slowmode':requirePerm(i,PermissionFlagsBits.ManageChannels);if(!i.channel.setRateLimitPerUser)throw Error('Unsupported channel.');await i.channel.setRateLimitPerUser(a('seconds'));return reply(i,'Slowmode saved',a('seconds')+' seconds.');
 case 'giveaway':{const x={prize:s('prize').slice(0,400),ends:Date.now()+duration(s('duration')),winners:a('winners'),role:r?.id||'',status:'active'};await i.deferReply(ep);const m=await i.channel.send({embeds:[giveawayEmbed(x)],components:[row(btn('give:join','Enter / Leave',ButtonStyle.Success))],allowedMentions:{parse:[]}});run('INSERT INTO giveaways(id,g,c,prize,ends,winners,role) VALUES(?,?,?,?,?,?,?)',m.id,g,i.channelId,x.prize,x.ends,x.winners,x.role);return i.editReply('Giveaway posted! Message ID: '+m.id);}
 case 'giveaway-list':return reply(i,'Active giveaways',all("SELECT id,prize,ends FROM giveaways WHERE g=? AND status='active' ORDER BY ends LIMIT 20",g).map(x=>x.id+' • '+x.prize.slice(0,60)+' • <t:'+Math.floor(x.ends/1000)+':R>').join('\n')||'None.');
 case 'giveaway-end':case 'giveaway-reroll':case 'giveaway-cancel':{await i.deferReply(ep);const x=get('SELECT * FROM giveaways WHERE id=? AND g=?',s('id'),g);if(!x||(n==='giveaway-reroll'?x.status!=='ended':x.status!=='active'))throw Error('No matching giveaway in the required state.');if(n==='giveaway-cancel'){run("UPDATE giveaways SET status='cancelled' WHERE id=?",x.id);const c=await i.guild.channels.fetch(x.c);const m=await c?.messages.fetch(x.id).catch(()=>null);await m?.edit({embeds:[giveawayEmbed({...x,status:'cancelled'})],components:[]});}else await finishGiveaway(x,n==='giveaway-reroll');return i.editReply('Giveaway updated.');}
 }
}
function board(id,x){
 const b=(k,label,style=ButtonStyle.Secondary,disabled=false)=>btn('r:'+id+':'+k,label,style,disabled);
 if(x.kind==='number')return [row(...[1,2,3,4,5].map(n=>b(n,''+n))),row(...[6,7,8,9,10].map(n=>b(n,''+n)))];
 if(x.kind==='typing')return [row(b('type','Enter phrase',ButtonStyle.Primary))];
 if(x.kind==='memory')return [0,1].map(j=>row(...Array.from({length:4},(_,k)=>{let q=j*4+k;return b(q,x.matched.includes(q)||x.open.includes(q)?x.tiles[q]:'?',x.matched.includes(q)?ButtonStyle.Success:ButtonStyle.Secondary,x.matched.includes(q)||x.open.includes(q));})));
 if(x.kind==='minefield')return [0,1,2].map(j=>row(...Array.from({length:3},(_,k)=>{let q=j*3+k;return b(q,x.open.includes(q)?'💎':'🌿',x.open.includes(q)?ButtonStyle.Success:ButtonStyle.Secondary,x.open.includes(q));})));
 if(x.kind==='three')return [0,1,2].map(j=>row(...Array.from({length:3},(_,k)=>{let q=j*3+k;return b(q,x.tiles[q]||'·',ButtonStyle.Secondary,!!x.tiles[q]);})));
}
const wins=t=>[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]].some(w=>t[w[0]]&&w.every(k=>t[k]===t[w[0]]));
async function startGame(i,n){
 const id=randomUUID(),x={kind:n,owner:i.user.id,g:i.guildId,ends:Date.now()+120000,open:[],matched:[]};
 let prompt='';
 switch(n){
 case 'number':x.answer=randomInt(1,11);x.attempts=3;prompt='Guess the hidden number from 1 to 10. You have three chances.';break;
 case 'memory':x.tiles=shuffled(['🌙','🌙','🍄','🍄','🦋','🦋','⭐','⭐']);prompt='Match four pairs of woodland symbols. A mismatched pair hides when you pick again.';break;
 case 'minefield':x.traps=shuffled([0,1,2,3,4,5,6,7,8]).slice(0,2);prompt='Find all seven hidden crystals. Two tiles contain sleeping sprites!';break;
 case 'typing':x.phrase=shuffled(['silver moon over the grove','amethyst stars light the path','a lantern guides the woodland','the quiet fox watches the stars'])[0];prompt='Type this phrase exactly: **'+x.phrase+'**';break;
 case 'three':x.tiles=Array(9).fill('');prompt='You are X. Play against the realm (O).';break;
 }
 sessions.set(id,x);return i.reply({embeds:[embed('Realm minigame',prompt)],components:board(id,x),...ep});
}
async function endGame(i,id,x,won,message){sessions.delete(id);if(won){const p=player(x.g,x.owner);set(x.g,x.owner,'gems',p.gems+5);asc.a.record(x.g,x.owner,'win');}return i.update({embeds:[embed('Game complete',message+(won?'\n+5 virtual shards!':''))],components:[]});}
async function handleComponent(i){
 if(i.customId==='give:join'){const x=get('SELECT * FROM giveaways WHERE id=? AND g=?',i.message.id,i.guildId);if(!x||x.status!=='active'||Date.now()>=x.ends)throw Error('This giveaway is closed.');if(x.role&&!i.member.roles.cache.has(x.role))throw Error('You do not have the required role.');const has=get('SELECT 1 FROM entries WHERE id=? AND u=?',x.id,i.user.id);if(has)run('DELETE FROM entries WHERE id=? AND u=?',x.id,i.user.id);else run('INSERT INTO entries VALUES(?,?)',x.id,i.user.id);return i.reply({content:has?'Entry removed.':'You are entered!',...ep});}
 const [prefix,id,k]=i.customId.split(':');if(prefix!=='r')return;
 const x=sessions.get(id);if(!x||x.g!==i.guildId||Date.now()>x.ends)throw Error('This session has expired. Start a new one.');
 if(x.kind==='duel'){if(i.user.id!==x.target)throw Error('Only the invited member can respond.');sessions.delete(id);if(k==='decline')return i.update({content:'The invitation was declined.',components:[],allowedMentions:{parse:[]}});const a=randomInt(1,21),b=randomInt(1,21);let winner=a===b?null:a>b?x.owner:x.target;if(winner)set(x.g,winner,'gems',player(x.g,winner).gems+5);return i.update({content:'✨ Friendly contest: '+a+' vs '+b+'. '+(winner?'<@'+winner+'> wins 5 shards!':'A tie!'),components:[],allowedMentions:{parse:[]}});}
 if(i.user.id!==x.owner)throw Error('Start your own game with /realm-play.');
 if(i.isModalSubmit()){if(x.kind!=='typing')throw Error('Invalid game.');const won=i.fields.getTextInputValue('answer').trim().toLowerCase()===x.phrase;sessions.delete(id);if(won){set(x.g,x.owner,'gems',player(x.g,x.owner).gems+5);asc.a.record(x.g,x.owner,'win');}return i.reply({content:won?'Correct! +5 shards.':'Not quite. The phrase was: '+x.phrase,...ep});}
 if(x.kind==='typing'){return i.showModal(new ModalBuilder().setCustomId('r:'+id+':answer').setTitle('Enchanted phrase').addComponents(row(new TextInputBuilder().setCustomId('answer').setLabel('Type the phrase').setStyle(TextInputStyle.Short).setRequired(true))));}
 const q=Number(k);let prompt='';
 if(x.kind==='number'){if(q===x.answer)return endGame(i,id,x,true,'You found the number!');if(--x.attempts===0)return endGame(i,id,x,false,'The number was '+x.answer+'.');prompt=(q<x.answer?'Try higher.':'Try lower.')+' '+x.attempts+' attempts remaining.';}
 if(x.kind==='memory'){if(x.open.length===2)x.open=[];if(x.matched.includes(q)||x.open.includes(q))throw Error('Select another tile.');x.open.push(q);if(x.open.length===2&&x.tiles[x.open[0]]===x.tiles[x.open[1]]){x.matched.push(...x.open);x.open=[];}if(x.matched.length===8)return endGame(i,id,x,true,'You matched all four pairs!');prompt='Matched '+x.matched.length/2+'/4 pairs.';}
 if(x.kind==='minefield'){if(x.traps.includes(q))return endGame(i,id,x,false,'A sprite stirred! Try another meadow.');if(!x.open.includes(q))x.open.push(q);if(x.open.length===7)return endGame(i,id,x,true,'All crystals found!');prompt='Crystals found: '+x.open.length+'/7.';}
 if(x.kind==='three'){if(x.tiles[q])throw Error('Tile already taken.');x.tiles[q]='X';if(wins(x.tiles))return endGame(i,id,x,true,'You made three in a row!');const free=x.tiles.flatMap((v,j)=>v?[]:[j]);if(!free.length)return endGame(i,id,x,false,'A friendly draw!');x.tiles[free[randomInt(free.length)]]='O';if(wins(x.tiles))return endGame(i,id,x,false,'The realm made three in a row.');if(x.tiles.every(Boolean))return endGame(i,id,x,false,'A friendly draw!');prompt='Your turn!';}
 return i.update({embeds:[embed('Realm minigame',prompt)],components:board(id,x)});
}
const registering=new Set();
async function registerGuild(id){
 if(!guildIds.has(id)||registering.has(id))return false;
 registering.add(id);
 try{
  const guild=await client.guilds.fetch(id);
  await guild.commands.set([realm.toJSON(),admin.toJSON(),play.toJSON(),securityCommand.toJSON(),rewardCommand.toJSON(),backupCommand.toJSON()]);
  console.log('Realm commands registered for guild '+id+' ('+guild.name+').');
  return true;
 }catch(e){
  console.error('Realm registration failed for guild '+id+': '+e.message);
  return false;
 }finally{registering.delete(id);}
}
client.once(Events.ClientReady,async c=>{
 console.log('Realm online as '+c.user.tag+'; '+guildIds.size+' approved guild(s).');
 for(const id of guildIds)await registerGuild(id);
});
client.on(Events.GuildCreate,g=>{if(guildIds.has(g.id))registerGuild(g.id).catch(console.error);});
function awardActivity(g,u,kind,member){
 if(!store.isTracking(g,u))return;
 const key=kind==='text'?'text_xp':'voice_xp',before=player(g,u)[key];
 const awarded=kind==='text'?store.trackText(g,u):store.trackVoice(g,u);
 if(awarded){const after=player(g,u)[key];cheers.enqueue(g,u,kind,before,after);asc.sync(member).catch(console.error);}
}
client.on(Events.MessageCreate,m=>{if(guildIds.has(m.guildId)&&!m.author.bot){try{awardActivity(m.guildId,m.author.id,'text',m.member);}catch(e){console.error(e);}}});
client.on(Events.InteractionCreate,async i=>{
 if(!guildIds.has(i.guildId))return;
 try{if(i.isChatInputCommand()){
 const n=i.options.getSubcommand();if(i.commandName==='realm')await handleRealm(i,n);else if(i.commandName==='realm-admin')await handleAdmin(i,n);else if(i.commandName==='realm-play')await startGame(i,n);else if(i.commandName==='realm-security')await security.command(i);else if(i.commandName==='realm-rewards')await asc.reward(i);else if(i.commandName==='realm-backup')await asc.backup(i);
 }else if(i.isButton()||i.isModalSubmit())await handleComponent(i);
 }catch(e){console.error(e);const content='⚠️ '+(e.message||'Something went wrong.').slice(0,500);try{if(i.deferred)await i.editReply({content});else if(i.replied)await i.followUp({content,...ep});else await i.reply({content,...ep});}catch(err){console.error(err);}}
});
let running=false;
async function tick(){
 if(running||!client.isReady())return;running=true;
 try{
 for(const guildId of guildIds){
  const guild=client.guilds.cache.get(guildId);
  if(guild)for(const v of guild.voiceStates.cache.values()){const m=v.member;if(!m||m.user.bot||!v.channelId||v.channelId===guild.afkChannelId||v.selfDeaf||v.serverDeaf)continue;
   const others=[...v.channel.members.values()].filter(a=>!a.user.bot&&!a.voice.selfDeaf&&!a.voice.serverDeaf);if(others.length>=2)awardActivity(guildId,m.id,'voice',m);}
 }
 for(const x of all('SELECT * FROM temporary WHERE expires<=?',Date.now())){if(!guildIds.has(x.g))continue;try{const g=await client.guilds.fetch(x.g);let m=await g.members.fetch(x.u).catch(e=>{if(e.code===10007)return null;throw e;});if(m)await m.roles.remove(x.role,'Realm temporary role expired');run('DELETE FROM temporary WHERE g=? AND u=? AND role=?',x.g,x.u,x.role);}catch(e){console.error('Temporary role expiry',e);}}
 for(const x of all("SELECT * FROM giveaways WHERE status='active' AND ends<=?",Date.now())){if(!guildIds.has(x.g))continue;try{await finishGiveaway(x);}catch(e){console.error('Giveaway finish',e);}}
 for(const [id,x] of sessions)if(x.ends<Date.now())sessions.delete(id);
 }finally{running=false;}
}
setInterval(()=>tick().catch(console.error),60000).unref();
client.login(token);
