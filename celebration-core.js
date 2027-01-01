import {level} from './core.js';
export const milestones=[5,10,20,30,50];
export function levelCrossing(before,after,mode='all'){
 const from=level(before),to=level(after);
 if(to<=from)return null;
 const reached=milestones.filter(v=>v>from&&v<=to);
 if(mode==='milestones'&&!reached.length)return null;
 return {from,to,reached};
}
export function openCelebrations(s){
 s.db.exec("CREATE TABLE IF NOT EXISTS celebration_preferences(g TEXT,u TEXT,mode TEXT NOT NULL,PRIMARY KEY(g,u))");
 const config=g=>({channel:s.setting(g,'celebration_channel')||null,mode:s.setting(g,'celebration_mode')||'all',visibility:s.setting(g,'celebration_visibility')||'opt-in'});
 const configure=(g,channel,mode,visibility)=>s.tx(()=>{
  if(!channel||!['all','milestones'].includes(mode)||!['opt-in','automatic'].includes(visibility))throw Error('Invalid celebration settings.');
  s.setting(g,'celebration_channel',channel);s.setting(g,'celebration_mode',mode);s.setting(g,'celebration_visibility',visibility);
 });
 const disable=g=>s.setting(g,'celebration_channel','');
 const preference=(g,u)=>s.get('SELECT mode FROM celebration_preferences WHERE g=? AND u=?',g,u)?.mode||'default';
 const setPreference=(g,u,mode)=>{
  if(!['public','card','private','default'].includes(mode))throw Error('Invalid celebration preference.');
  s.run('INSERT INTO celebration_preferences VALUES(?,?,?) ON CONFLICT(g,u) DO UPDATE SET mode=excluded.mode',g,u,mode);
 };
 const eligible=(g,u)=>{const p=preference(g,u),c=config(g);return Boolean(c.channel&&s.isTracking(g,u)&&(p==='public'||p==='card'||(p==='default'&&c.visibility==='automatic')));};
 const event=(g,u,kind,before,after)=>{
  if(!['text','voice'].includes(kind)||!eligible(g,u))return null;
  const c=config(g),cross=levelCrossing(before,after,c.mode);
  return cross?{g,u,kind,channel:c.channel,...cross}:null;
 };
 return {config,configure,disable,preference,setPreference,eligible,event};
}
