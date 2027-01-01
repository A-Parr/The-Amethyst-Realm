import {ChannelType,PermissionFlagsBits as P,EmbedBuilder,MessageFlags} from 'discord.js';
import {openCelebrations} from './celebration-core.js';
import {renderRankCard} from './rank-card.js';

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
     const perms=ch.permissionsFor(ch.guild.members.me);
     const canEmbed=perms?.has(P.EmbedLinks);
     const payload={...(canEmbed?{embeds:[embed]}:{content:'**'+title+'**\n'+desc}),allowedMentions:{parse:[]}};
     if(perms?.has(P.AttachFiles)){
      try{
       const m=ch.guild.members.cache.get(e.u);
       const name=m?.displayName||client.users.cache.get(e.u)?.username||'Realm member';
       const fullCard=c.preference(g,e.u)==='card';
       const p=fullCard?store.player(g,e.u):{};
       const stats=fullCard?{text_xp:p.text_xp,voice_xp:p.voice_xp,textRank:1+store.activeCountAbove(g,'text_xp',p.text_xp),voiceRank:1+store.activeCountAbove(g,'voice_xp',p.voice_xp)}:{};
       const png=renderRankCard({name,...stats,celebration:e,fullCard});
       payload.files=[{attachment:png,name:'amethyst-level-up.png',description:fullCard?'Level-up card with message and voice levels, progress and ranks':'Level-up celebration card'}];
       if(canEmbed)embed.setImage('attachment://amethyst-level-up.png');
      }catch(err){console.warn('Realm celebration graphic failed:',err.message);}
     }
     if(!c.eligible(g,e.u)||c.config(g).channel!==e.channel)continue;
     await ch.send(payload);
    }catch(err){console.warn('Realm celebration failed:',err.message);}
   }
  }finally{q.working=false;if(!q.items.length)queue.delete(g);}
 }
 async function member(i){
  const g=i.guildId,u=i.user.id,mode=i.options.getString('mode');
  if(mode!=='status')c.setPreference(g,u,mode);
  const label={default:'Follow server celebration default',public:'Allow public level celebrations',card:'Share full public rank cards (message and voice XP, levels and ranks)',private:'Keep level celebrations private'}[c.preference(g,u)];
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
   await ch.send({content:'**The Amethyst Realm: Level Celebrations**\n'+(mode==='all'?'New message and voice levels':'Milestones at levels 5, 10, 20, 30 and 50')+' can be celebrated here. '+(visibility==='automatic'?'Members who participate in activity tracking will be included by default.':'Only members who choose public celebrations will be included.')+' Use `/realm celebrations` to choose public or private announcements at any time. This does not change your XP or activity tracking. Announcements do not ping members. Choose Share full public rank cards in /realm celebrations to include both message and voice XP progress and ranks; otherwise the image only shows the newly reached level.',allowedMentions:{parse:[]}});
   c.configure(g,ch.id,mode,visibility);
   return i.editReply('Level celebrations enabled in <#'+ch.id+'>.');
  }finally{changes.delete(g);}
 }
 return {enqueue,member,admin};
}
