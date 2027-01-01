import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {openStore} from './core.js';
import {openAscension,dayKey} from './ascension-core.js';
import {renderRankCard} from './rank-card.js';
test('familiar evolution costs shards, requires adventure level, and is per familiar and server',()=>{
 const s=openStore(),a=openAscension(s);s.set('g','u','creature','moonfox');s.set('g','u','gems',500);
 assert.throws(()=>a.evolve('g','u'),/level/);s.set('g','u','xp',8100);assert.equal(a.evolve('g','u').stage,1);
 assert.equal(s.player('g','u').gems,450);assert.equal(a.evolve('g','u').stage,2);assert.equal(a.evolve('g','u').stage,3);
 assert.equal(s.player('g','u').gems,75);assert.throws(()=>a.evolve('g','u'),/final/);
 assert.equal(a.stage('g','u','mistowl'),0);assert.equal(a.stage('other','u','moonfox'),0);
 assert.equal(a.achievementList('g','u').find(x=>x.name==='Ascension Adept').progress,3);
});
test('daily quests reset in UTC, claim once, and remain server scoped',()=>{
 const s=openStore(),a=openAscension(s),now=Date.UTC(2026,11,31,12);
 for(let x=0;x<3;x++)a.record('g','u','explore',now);a.record('g','u','daily',now);
 assert.equal(dayKey(now),'2026-12-31');assert.equal(a.claimQuests('g','u',now),40);
 assert.equal(a.claimQuests('g','u',now),0);assert.equal(s.player('g','u').gems,40);
 assert.equal(a.claimQuests('other','u',now),0);assert.ok(a.questList('g','u',now+86400000).every(x=>x.progress===0));
 assert.equal(a.achievementList('g','u')[0].progress,3);
});
test('rank and rewards require opt-in; rank ties and server scope',()=>{
 const s=openStore(),a=openAscension(s);for(const u of ['a','b','c'])s.set('g',u,'tracking',1);
 s.set('g','a','text_xp',400);s.set('g','b','text_xp',500);s.set('g','c','text_xp',400);
 s.set('other','a','text_xp',10000);s.set('g','hidden','text_xp',99999);
 assert.equal(a.rank('g','a').textRank,2);assert.equal(a.rank('g','c').textRank,2);assert.equal(a.rank('g','hidden'),null);
 s.run('INSERT INTO level_rewards VALUES(?,?,?,?)','g','text',3,'r');
 assert.equal(a.earned('g','a').length,1);assert.equal(a.earned('other','a').length,0);
 s.set('g','a','tracking',0);assert.equal(a.earned('g','a').length,0);
});
test('backup snapshots and recovery IDs are server scoped and additive',()=>{
 const s=openStore();s.set('g','u','gems',73);s.setting('g','antinuke','alert');openAscension(s);
 s.run('INSERT INTO realm_backups VALUES(?,?,?,?)','g','id',123,'{}');
 s.run('INSERT INTO realm_recovery VALUES(?,?,?,?)','g','id','old','new');
 assert.equal(s.get('SELECT snapshot FROM realm_backups WHERE g=? AND id=?','other','id'),undefined);
 assert.equal(s.get('SELECT target FROM realm_recovery WHERE g=? AND backup=? AND source=?','other','id','old'),undefined);
 assert.equal(s.player('g','u').gems,73);assert.equal(s.setting('g','antinuke'),'alert');
 openAscension(s);assert.equal(s.get('SELECT target FROM realm_recovery WHERE g=? AND backup=? AND source=?','g','id','old').target,'new');
});
test('rank card is valid RGB PNG with expected dimensions and scanlines',()=>{
 const b=renderRankCard({name:'Hera',text_xp:620,voice_xp:120,textRank:1,voiceRank:2,messages:42,minutes:12});
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(b.readUInt32BE(16),960);assert.equal(b.readUInt32BE(20),420);
 let p=8,idat=[];while(p<b.length){const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8);if(type==='IDAT')idat.push(b.subarray(p+8,p+8+n));p+=12+n;}
 assert.equal(inflateSync(Buffer.concat(idat)).length,(960*3+1)*420);
});

test('member rank lookups are read-only, server-scoped and privacy-limited',()=>{
 const s=openStore(),a=openAscension(s);
 s.setTrackingDefault('g',true);s.setTrackingDefault('other',true);
 assert.equal(a.rankView('g','viewer','new'),null);
 assert.equal(s.get('SELECT u FROM players WHERE g=? AND u=?','g','new'),undefined);
 s.set('g','target','text_xp',620);s.set('g','target','voice_xp',120);s.set('g','target','messages',42);s.set('g','target','minutes',12);
 s.set('g','higher','text_xp',900);s.set('other','target','text_xp',9000);
 assert.deepEqual(a.rankView('g','viewer','target'),{detail:'rank-only',textRank:2,voiceRank:1,textLevel:3,voiceLevel:2});
 const self=a.rankView('g','target','target');assert.equal(self.messages,42);assert.equal(self.minutes,12);assert.equal(self.text_xp,620);
 s.run('INSERT INTO celebration_preferences VALUES(?,?,?)','g','target','card');
 assert.deepEqual(a.rankView('g','viewer','target'),{detail:'shared',textRank:2,voiceRank:1,text_xp:620,voice_xp:120});
 assert.equal(a.rankView('other','viewer','target').detail,'rank-only');
 s.setTracking('g','target','off');assert.equal(a.rankView('g','viewer','target'),null);
 assert.equal(a.rankView('other','viewer','target').textLevel,10);
});
test('limited lookup card ignores exact XP and raw totals',()=>{
 const p={name:'Elsa',detail:'rank-only',textRank:2,voiceRank:1,textLevel:3,voiceLevel:2};
 const a=renderRankCard(p);
 assert.deepEqual(a,renderRankCard({...p,text_xp:620,voice_xp:120,messages:42,minutes:12}));
 assert.equal(a.readUInt32BE(16),960);
 const b=renderRankCard({name:'Elsa',detail:'shared',textRank:2,voiceRank:1,text_xp:620,voice_xp:120});
 assert.deepEqual(b,renderRankCard({name:'Elsa',detail:'shared',textRank:2,voiceRank:1,text_xp:620,voice_xp:120,messages:42,minutes:12}));
 assert.notDeepEqual(a,b);
});
