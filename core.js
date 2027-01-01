import { DatabaseSync } from 'node:sqlite';
import { randomInt } from 'node:crypto';
// Explicit allowlist; keep the legacy single-server variable supported.
export function parseGuildIds(single='', multiple=''){
 const ids=[...new Set([single,multiple].join(',').split(/[,\s]+/).filter(Boolean))];
 if(!ids.length||ids.some(id=>!/^\d{17,20}$/.test(id)))throw Error('Set GUILD_ID or GUILD_IDS to valid Discord server IDs.');
 return new Set(ids);
}
export const creatures = {
  moonfox: {name:'Moonfox',emoji:'🦊',power:5,guard:3},
  mistowl: {name:'Mist Owl',emoji:'🦉',power:4,guard:4},
  starstag: {name:'Star Stag',emoji:'🦌',power:3,guard:5},
  crystalbear: {name:'Crystal Bear',emoji:'🐻',power:6,guard:2},
  duskdragon: {name:'Dusk Dragon',emoji:'🐉',power:2,guard:6},
};
export const items={tonic:{name:'Moonberry Tonic',cost:15},charm:{name:'Silverleaf Charm',cost:35},lantern:{name:'Glow Lantern',cost:60}};
export const encounters=[
 {name:'The Silent Hollow',target:'a lost starlight',difficulty:6},
 {name:'The Silverwood Trail',target:'a moonlit relic',difficulty:9},
 {name:'The Violet Ruins',target:'a crystal shard',difficulty:12},
 {name:'The Wandering Grove',target:'an enchanted bloom',difficulty:15},
 {name:'The Midnight Library',target:'an ancient page',difficulty:19}];
export const level=x=>Math.floor(Math.sqrt(Math.max(0,x)/100))+1;
export const nextXP=x=>100*level(x)**2;
export function duration(s){const m=/^(\d+)(m|h|d)$/.exec(s); if(!m)throw Error('Use a duration like 30m, 2h, or 7d.');const ms=Number(m[1])*({m:60000,h:3600000,d:86400000}[m[2]]);if(!Number.isSafeInteger(ms)||ms<60000||ms>30*86400000)throw Error('Duration must be 1 minute to 30 days.');return ms;}
export function openStore(path=':memory:'){
 const db=new DatabaseSync(path); db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS players(g TEXT,u TEXT,tracking INTEGER DEFAULT 0,creature TEXT DEFAULT '',xp INTEGER DEFAULT 0,gems INTEGER DEFAULT 0,health INTEGER DEFAULT 10,text_xp INTEGER DEFAULT 0,voice_xp INTEGER DEFAULT 0,messages INTEGER DEFAULT 0,minutes INTEGER DEFAULT 0,last_text INTEGER DEFAULT 0,last_explore INTEGER DEFAULT 0,last_daily INTEGER DEFAULT 0,PRIMARY KEY(g,u));
 CREATE TABLE IF NOT EXISTS familiar_evolutions(g TEXT,u TEXT,creature TEXT,stage INTEGER DEFAULT 0,PRIMARY KEY(g,u,creature));
 CREATE TABLE IF NOT EXISTS inventory(g TEXT,u TEXT,item TEXT,qty INTEGER NOT NULL,PRIMARY KEY(g,u,item));
 CREATE TABLE IF NOT EXISTS settings(g TEXT,key TEXT,value TEXT,PRIMARY KEY(g,key));
 CREATE TABLE IF NOT EXISTS shop(g TEXT,name TEXT,cost INTEGER,role TEXT,PRIMARY KEY(g,name));
 CREATE TABLE IF NOT EXISTS temporary(g TEXT,u TEXT,role TEXT,expires INTEGER,PRIMARY KEY(g,u,role));
 CREATE TABLE IF NOT EXISTS cases(id INTEGER PRIMARY KEY AUTOINCREMENT,g TEXT,u TEXT,staff TEXT,action TEXT,reason TEXT,created INTEGER);
 CREATE TABLE IF NOT EXISTS giveaways(id TEXT PRIMARY KEY,g TEXT,c TEXT,prize TEXT,ends INTEGER,winners INTEGER,role TEXT,status TEXT DEFAULT 'active',result TEXT DEFAULT '[]');
 CREATE TABLE IF NOT EXISTS entries(id TEXT,u TEXT,PRIMARY KEY(id,u));`);
 const run=(s,...a)=>db.prepare(s).run(...a), get=(s,...a)=>db.prepare(s).get(...a), all=(s,...a)=>db.prepare(s).all(...a);
 const player=(g,u)=>{run('INSERT OR IGNORE INTO players(g,u) VALUES(?,?)',g,u);return get('SELECT * FROM players WHERE g=? AND u=?',g,u)};
 const set=(g,u,key,v)=>{if(!['tracking','creature','xp','gems','health','text_xp','voice_xp','messages','minutes','last_text','last_explore','last_daily'].includes(key))throw Error('Invalid field');player(g,u);run('UPDATE players SET '+key+'=? WHERE g=? AND u=?',v,g,u)};
 const setting=(g,k,v)=>v===undefined?get('SELECT value FROM settings WHERE g=? AND key=?',g,k)?.value:run('INSERT INTO settings VALUES(?,?,?) ON CONFLICT(g,key) DO UPDATE SET value=excluded.value',g,k,v);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 // v1.3 stored opt-outs and undecided members identically (tracking=0).
 // Preserve those legacy rows as private rather than silently overruling a possible opt-out.
 db.exec('CREATE TABLE IF NOT EXISTS realm_schema(key TEXT PRIMARY KEY)');
 tx(()=>{if(!get("SELECT key FROM realm_schema WHERE key='tracking-v14'")){run('UPDATE players SET tracking=-2 WHERE tracking=0');run("INSERT INTO realm_schema VALUES('tracking-v14')");}});
 const trackingDefault=g=>setting(g,'tracking_default')==='on';
 const setTrackingDefault=(g,on)=>setting(g,'tracking_default',on?'on':'off');
 const isTracking=(g,u)=>{const mode=get('SELECT tracking FROM players WHERE g=? AND u=?',g,u)?.tracking??0;return mode===1||(mode===0&&trackingDefault(g));};
 const trackingStatus=(g,u)=>{const mode=get('SELECT tracking FROM players WHERE g=? AND u=?',g,u)?.tracking??0;return {mode,active:isTracking(g,u),automatic:trackingDefault(g)};};
 const setTracking=(g,u,mode)=>tx(()=>{if(!['on','off','default'].includes(mode))throw Error('Invalid tracking preference');const p=player(g,u);if(mode==='off'){for(const k of ['text_xp','voice_xp','minutes','messages','last_text'])set(g,u,k,0);}set(g,u,'tracking',mode==='on'?1:mode==='off'?-1:0);return trackingStatus(g,u);});
 const activeClause='(tracking=1 OR (tracking=0 AND ?=1))';
 const activeCountAbove=(g,k,xp)=>{if(!['text_xp','voice_xp'].includes(k))throw Error('Invalid ranking type');return get('SELECT COUNT(*) AS n FROM players WHERE g=? AND '+activeClause+' AND '+k+'>?',g,Number(trackingDefault(g)),xp).n;};
 const leaderboard=(g,k)=>{if(!['text_xp','voice_xp'].includes(k))throw Error('Invalid ranking type');return all('SELECT u,'+k+' AS xp FROM players WHERE g=? AND '+activeClause+' ORDER BY xp DESC,u LIMIT 10',g,Number(trackingDefault(g)));};
 const trackingSummary=g=>({automatic:trackingDefault(g),manual:get('SELECT COUNT(*) AS n FROM players WHERE g=? AND tracking=1',g).n,following:get('SELECT COUNT(*) AS n FROM players WHERE g=? AND tracking=0',g).n,optedOut:get('SELECT COUNT(*) AS n FROM players WHERE g=? AND tracking=-1',g).n,legacy:get('SELECT COUNT(*) AS n FROM players WHERE g=? AND tracking=-2',g).n});
 const incItem=(g,u,i,n)=>run('INSERT INTO inventory VALUES(?,?,?,?) ON CONFLICT(g,u,item) DO UPDATE SET qty=qty+excluded.qty',g,u,i,n);
 const claim=(g,u,now=Date.now())=>tx(()=>{let p=player(g,u);if(p.last_daily&&now-p.last_daily<86400000)throw Error('Your daily gift is not ready yet.');set(g,u,'last_daily',now);set(g,u,'gems',p.gems+30);return 30;});
 const explore=(g,u,now=Date.now(),rng=randomInt)=>tx(()=>{let p=player(g,u);let c=creatures[p.creature];if(!c)throw Error('Choose a familiar first with /realm familiar.');if(p.last_explore&&now-p.last_explore<60000)throw Error('Rest for a minute between explorations.');if(p.health<1)throw Error('Your familiar needs rest. Use /realm rest.');const e=encounters[Math.min(encounters.length-1,Math.floor((level(p.xp)-1)/2))];const stage=get('SELECT stage FROM familiar_evolutions WHERE g=? AND u=? AND creature=?',g,u,p.creature)?.stage??0;const roll=rng(1,13)+c.power+level(p.xp)+stage;const success=roll>=e.difficulty;const xp=success?25:8,gems=success?rng(8,19):2;set(g,u,'last_explore',now);set(g,u,'xp',p.xp+xp);set(g,u,'gems',p.gems+gems);set(g,u,'health',Math.max(0,p.health-(success?1:Math.max(1,4-Math.floor((c.guard+stage)/2)))));return {e,success,xp,gems};});
 const transfer=(g,from,to,n)=>tx(()=>{if(from===to||!Number.isSafeInteger(n)||n<1)throw Error('Choose a different member and a positive amount.');const a=player(g,from),b=player(g,to);if(a.gems<n)throw Error('Not enough shards.');set(g,from,'gems',a.gems-n);set(g,to,'gems',b.gems+n);});
 const buy=(g,u,i)=>tx(()=>{const p=player(g,u),it=items[i];if(!it||p.gems<it.cost)throw Error('Item unavailable or not enough shards.');set(g,u,'gems',p.gems-it.cost);incItem(g,u,i,1);});
 const use=(g,u,i)=>tx(()=>{const p=player(g,u);if(!items[i]||!(get('SELECT qty FROM inventory WHERE g=? AND u=? AND item=?',g,u,i)?.qty>0))throw Error('You do not have that item.');if(i==='tonic')set(g,u,'health',10);else if(i==='charm')set(g,u,'xp',p.xp+20);else set(g,u,'xp',p.xp+40);incItem(g,u,i,-1);});
 const trackText=(g,u,now=Date.now())=>{if(!isTracking(g,u))return false;const p=player(g,u);run('UPDATE players SET messages=messages+1 WHERE g=? AND u=?',g,u);if(now-p.last_text>=60000){run('UPDATE players SET text_xp=text_xp+?, last_text=? WHERE g=? AND u=?',Number(setting(g,'text_rate')??10),now,g,u);return true;}return false;};
 const trackVoice=(g,u)=>{if(isTracking(g,u)){player(g,u);run('UPDATE players SET voice_xp=voice_xp+?,minutes=minutes+1 WHERE g=? AND u=?',Number(setting(g,'voice_rate')??10),g,u);return true;}return false;};
 return {db,run,get,all,player,set,setting,tx,claim,explore,transfer,buy,use,trackText,trackVoice,trackingDefault,setTrackingDefault,isTracking,trackingStatus,setTracking,activeCountAbove,leaderboard,trackingSummary};
}
