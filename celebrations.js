import {ChannelType,PermissionFlagsBits as P,EmbedBuilder,MessageFlags} from 'discord.js';
import {openCelebrations} from './celebration-core.js';

const ep={flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
const channels=[ChannelType.GuildText,ChannelType.GuildAnnouncement];
export function installCelebrations(store,client){
 const c=openCelebrations(store),changes=new Set();
 const queue=new Map();
 function enqueue(g,u,kind,before,after){
  const e=c.event(g,u,kind,before,after);if(!e)return;
  let q=queue.get(g);if(!q){q={items:[],working:false};queue.set(g,q);}
  if(q.items.length>=100)return; // Limit memory if Discord is unavailable; don't replay stale announcements.
  q.items.push(e);if(!q.working)void drain(g,q);
 }
 async function drain(g,q){
  q.working=true;
  try{
   while(q.items.length){
    const e=q.items.shift();
    if(!c.eligible(g,e.u)||c.config(g).channel!==e.channel)continue;
    try{
     const ch=await client.channels.fetch(e.channel);
     if(!ch||ch.guildId!==g||!channels.includes(ch.type)||!ch.permissionsFor(ch.guild.members.me)?.has([P.ViewChannel,P.SendMessages]))continue;
     if(!c.eligible(g,e.u)||c.config(g).channel!==e.channel)continue;
     const type=e.kind==='text'?'Message':'Voice';
     const title=e.reached.length?'Amethyst Milestone!':'A new level blooms!';
     const milestone=e.reached.length?'\nMilestone'+(e.reached.length>1?'s':'')+': **'+e.reached.join(', ')+'**.':'';
     const desc='<@'+e.u+'> reached **'+type+' Level '+e.to+'**!'+milestone+'\nCongratulations on your progress in the realm!';
     const embed=new EmbedBuilder().setColor(e.reached.length?0xe6bb73:0x9465c9).setTitle(title).setDescription(desc);
     // Fall back to regular text if Embed Links is not granted.
     await ch.send({...((ch.permissionsFor(ch.guild.members.me)?.has(P.EmbedLinks))?{embeds:[embed]}:{content:'**'+title+'**\n'+desc}),allowedMentions:{parse:[]}});
    }catch(err){console.warn('Realm celebration failed:',err.message);}
   }
  }finally{q.working=false;if(!q.items.length)queue.delete(g);}
 }
 async function member(i){
  const g=i.guildId,u=i.user.id,mode=i.options.getString('mode');
  if(mode!=='status')c.setPreference(g,u,mode);
  const label={default:'Follow server celebration default',public:'Allow public level celebrations',private:'Keep level celebrations private'}[c.preference(g,u)];
  return i.reply({content:'**Level celebration privacy**\nPreference: '+label+'\nPublic celebrations: '+(c.eligible(g,u)?'ON':'OFF')+'\nYour activity tracking and XP are unchanged by this setting.',...ep});
 }
 async function admin(i,n){
  if(!i.memberPermissions?.has(P.ManageGuild))throw Error('You need Manage Server permission.');
  const g=i.guildId,config=c.config(g);
  if(n==='status')return i.reply({content:'**Level celebrations**\nChannel: '+(config.channel?'<#'+config.channel+'>':'Disabled')+'\nMode: '+config.mode+'\nVisibility: '+config.visibility,...ep});
  if(changes.has(g))throw Error('A celebration configuration is in progress.');
  if(n==='disable'){c.disable(g);return i.reply({content:'Level celebrations disabled. Member preferences and XP were preserved.',...ep});}
  if(n!=='setup')throw Error('Unknown celebration action.');
  const ch=i.options.getChannel('channel'),mode=i.options.getString('frequency'),visibility=i.options.getString('visibility');
  if(!ch||ch.guildId!==g||!channels.includes(ch.type)||!ch.permissionsFor(i.guild.members.me)?.has([P.ViewChannel,P.SendMessages]))throw Error('Choose a server text/announcement channel where the bot can View Channel and Send Messages.');
  changes.add(g);
  try{
   await i.deferReply(ep);
   await ch.send({content:'**The Amethyst Realm: Level Celebrations**\n'+(mode==='all'?'New message and voice levels':'Milestones at levels 5, 10, 20, 30 and 50')+' can be celebrated here. '+(visibility==='automatic'?'Members who participate in activity tracking will be included by default.':'Only members who choose public celebrations will be included.')+' Use `/realm celebrations` to choose public or private announcements at any time. This does not change your XP or activity tracking. Announcements do not ping members.',allowedMentions:{parse:[]}});
   c.configure(g,ch.id,mode,visibility);
   return i.editReply('Level celebrations enabled in <#'+ch.id+'>.');
  }finally{changes.delete(g);}
 }
 return {enqueue,member,admin};
}
