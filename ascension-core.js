import {level} from './core.js';
export const stages=[{name:'Awakened',level:3,cost:50},{name:'Radiant',level:6,cost:125},{name:'Ascended',level:10,cost:250}];
export const quests=[{id:'explore',name:'Woodland Wanderer',target:3,reward:30},{id:'win',name:'Crystal Champion',target:1,reward:20},{id:'daily',name:'Moonlit Gift',target:1,reward:10}];
export const achievements=[{id:'explore',target:1,name:'First Footsteps'},{id:'explore',target:10,name:'Trailblazer'},{id:'win',target:5,name:'Crystal Champion'},{id:'daily',target:7,name:'Moonlit Regular'},{id:'evolve',target:1,name:'First Awakening'},{id:'evolve',target:3,name:'Ascension Adept'}];
export const dayKey=(now=Date.now())=>new Date(now).toISOString().slice(0,10);
export function openAscension(s){
 s.db.exec(`CREATE TABLE IF NOT EXISTS familiar_evolutions(g TEXT,u TEXT,creature TEXT,stage INTEGER DEFAULT 0,PRIMARY KEY(g,u,creature));
 CREATE TABLE IF NOT EXISTS quest_progress(g TEXT,u TEXT,day TEXT,kind TEXT,count INTEGER DEFAULT 0,claimed INTEGER DEFAULT 0,PRIMARY KEY(g,u,day,kind));
 CREATE TABLE IF NOT EXISTS achievement_progress(g TEXT,u TEXT,kind TEXT,count INTEGER DEFAULT 0,PRIMARY KEY(g,u,kind));
 CREATE TABLE IF NOT EXISTS level_rewards(g TEXT,kind TEXT,level INTEGER,role TEXT,PRIMARY KEY(g,kind,level,role));
 CREATE TABLE IF NOT EXISTS realm_backups(g TEXT,id TEXT,created INTEGER,snapshot TEXT,PRIMARY KEY(g,id));
 CREATE TABLE IF NOT EXISTS realm_recovery(g TEXT,backup TEXT,source TEXT,target TEXT,PRIMARY KEY(g,backup,source));`);
 const stage=(g,u,c)=>s.get('SELECT stage FROM familiar_evolutions WHERE g=? AND u=? AND creature=?',g,u,c)?.stage??0;
 function record(g,u,kind,now=Date.now()){
  if(!['explore','win','daily','evolve'].includes(kind))throw Error('Invalid progress type');
  s.run('INSERT INTO achievement_progress VALUES(?,?,?,1) ON CONFLICT(g,u,kind) DO UPDATE SET count=count+1',g,u,kind);
  if(quests.some(q=>q.id===kind))s.run('INSERT INTO quest_progress VALUES(?,?,?,?,1,0) ON CONFLICT(g,u,day,kind) DO UPDATE SET count=count+1',g,u,dayKey(now),kind);
 }
 function evolve(g,u){return s.tx(()=>{
  const p=s.player(g,u);if(!p.creature)throw Error('Choose a familiar first.');
  const old=stage(g,u,p.creature),next=stages[old];if(!next)throw Error('Your familiar has reached its final evolution.');
  if(level(p.xp)<next.level)throw Error('Reach adventure level '+next.level+' first.');
  if(p.gems<next.cost)throw Error('You need '+next.cost+' shards to evolve.');
  s.set(g,u,'gems',p.gems-next.cost);
  s.run('INSERT INTO familiar_evolutions VALUES(?,?,?,?) ON CONFLICT(g,u,creature) DO UPDATE SET stage=excluded.stage',g,u,p.creature,old+1);
  record(g,u,'evolve');return {...next,stage:old+1};
 });}
 const questList=(g,u,now=Date.now())=>quests.map(q=>{const p=s.get('SELECT count,claimed FROM quest_progress WHERE g=? AND u=? AND day=? AND kind=?',g,u,dayKey(now),q.id);return {...q,progress:p?.count??0,claimed:!!p?.claimed}});
 function claimQuests(g,u,now=Date.now()){return s.tx(()=>{
  let reward=0;for(const q of questList(g,u,now)){if(!q.claimed&&q.progress>=q.target){s.run('UPDATE quest_progress SET claimed=1 WHERE g=? AND u=? AND day=? AND kind=?',g,u,dayKey(now),q.id);reward+=q.reward;}}
  if(reward)s.set(g,u,'gems',s.player(g,u).gems+reward);return reward;
 });}
 const achievementList=(g,u)=>achievements.map(a=>({...a,progress:s.get('SELECT count FROM achievement_progress WHERE g=? AND u=? AND kind=?',g,u,a.id)?.count??0}));
 const rank=(g,u)=>{const p=s.player(g,u);if(!p.tracking)return null;return {...p,textRank:1+s.get('SELECT COUNT(*) AS n FROM players WHERE g=? AND tracking=1 AND text_xp>?',g,p.text_xp).n,voiceRank:1+s.get('SELECT COUNT(*) AS n FROM players WHERE g=? AND tracking=1 AND voice_xp>?',g,p.voice_xp).n}};
 const rewards=(g)=>s.all('SELECT kind,level,role FROM level_rewards WHERE g=? ORDER BY kind,level',g);
 const earned=(g,u)=>{const p=s.player(g,u);if(!p.tracking)return [];return rewards(g).filter(r=>level(r.kind==='text'?p.text_xp:p.voice_xp)>=r.level);};
 return {stage,record,evolve,questList,claimQuests,achievementList,rank,rewards,earned};
}
