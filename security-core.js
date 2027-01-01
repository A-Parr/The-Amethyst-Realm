// Per-guild persisted configuration and bounded in-memory detection windows.
export const DEFAULTS={nuke:'off',raid:'off',auditLimit:3,joinLimit:8,spamLimit:8,mentionLimit:8,channel:'',trusted:[]};
export const MODES=['off','alert','contain'];
export function config(store,g){
 const raw=store.setting(g,'security_v1');
 if(!raw)return {...DEFAULTS,trusted:[]};
 try{return {...DEFAULTS,...JSON.parse(raw)}}catch{return {...DEFAULTS,trusted:[]}}
}
export function saveConfig(store,g,patch){const c={...config(store,g),...patch};store.setting(g,'security_v1',JSON.stringify(c));return c;}
export function openSecurity(store){
 store.db.exec(`CREATE TABLE IF NOT EXISTS security_incidents(id INTEGER PRIMARY KEY AUTOINCREMENT,g TEXT NOT NULL,kind TEXT NOT NULL,actor TEXT NOT NULL,detail TEXT NOT NULL,response TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS security_incidents_g ON security_incidents(g,created);
 CREATE TABLE IF NOT EXISTS security_locks(g TEXT,c TEXT,prior TEXT NOT NULL,PRIMARY KEY(g,c));`);
 return {
  incident(g,kind,actor,detail,response='Alert',now=Date.now()){
   return store.run('INSERT INTO security_incidents(g,kind,actor,detail,response,created) VALUES(?,?,?,?,?,?)',g,kind,actor,detail,response,now).lastInsertRowid;
  },
  response(id,g,response){store.run('UPDATE security_incidents SET response=? WHERE id=? AND g=?',response,id,g)},
  recent(g){return store.all('SELECT * FROM security_incidents WHERE g=? ORDER BY id DESC LIMIT 10',g)}
 };
}
export class Rolling {
 constructor(max=20000){this.buckets=new Map();this.seen=new Map();this.cooldowns=new Map();this.max=max;}
 trim(now){for(const [k,v] of this.buckets)if(v.last<now-120000)this.buckets.delete(k);for(const [k,t] of this.seen)if(t<now-120000)this.seen.delete(k);for(const [k,t] of this.cooldowns)if(t<=now)this.cooldowns.delete(k);}
 unique(id,now){if(this.seen.has(id))return false;this.seen.set(id,now);if(this.seen.size>this.max)this.seen.delete(this.seen.keys().next().value);return true;}
 hit(key,window,now=Date.now()){
  let b=this.buckets.get(key);if(!b){if(this.buckets.size>=this.max)this.buckets.delete(this.buckets.keys().next().value);b={values:[],last:now};this.buckets.set(key,b);}
  b.values=b.values.filter(t=>t>now-window);b.values.push(now);if(b.values.length>100)b.values.shift();b.last=now;return b.values.length;
 }
 allowAlert(key,now=Date.now(),cooldown=60000){if((this.cooldowns.get(key)||0)>now)return false;this.cooldowns.set(key,now+cooldown);if(this.cooldowns.size>this.max)this.cooldowns.delete(this.cooldowns.keys().next().value);return true;}
}
export function eligibleActor(id,owner,bot,trusted=[]){return !!id&&id!==owner&&id!==bot&&!trusted.includes(id);}
export function permissionState(overwrite,flag){return overwrite?.allow.has(flag)?'allow':overwrite?.deny.has(flag)?'deny':'inherit';}
export function restoreValue(prior){if(prior==='allow')return true;if(prior==='deny')return false;if(prior==='inherit')return null;throw Error('Invalid prior lock state');}
