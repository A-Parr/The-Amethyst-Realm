import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from './core.js';
import {openAscension} from './ascension-core.js';

test('server automatic tracking lazily includes existing undecided and new members, per server',()=>{
 const s=openStore();s.player('a','existing');s.setTrackingDefault('a',true);
 assert.equal(s.isTracking('a','existing'),true);assert.equal(s.isTracking('a','new'),true);
 assert.equal(s.trackText('a','existing',100000),true);
 assert.equal(s.trackText('a','existing',100001),false);
 assert.equal(s.trackVoice('a','new'),true);
 assert.equal(s.player('a','existing').messages,2);
 assert.equal(s.player('a','existing').text_xp,10);assert.equal(s.player('a','new').voice_xp,10);
 assert.equal(s.trackVoice('b','new'),false);assert.equal(s.isTracking('b','new'),false);
});
test('individual opt-outs erase stats and survive toggles; explicit opt-in works when automatic is disabled',()=>{
 const s=openStore(),a=openAscension(s);s.setTrackingDefault('a',true);s.trackVoice('a','u');s.trackText('a','u',100000);
 s.set('a','u','gems',99);s.setTracking('a','u','off');
 assert.equal(s.isTracking('a','u'),false);assert.equal(a.rank('a','u'),null);assert.equal(s.player('a','u').text_xp,0);
 assert.equal(s.player('a','u').voice_xp,0);assert.equal(s.player('a','u').messages,0);assert.equal(s.player('a','u').minutes,0);
 assert.equal(s.player('a','u').gems,99);
 s.setTrackingDefault('a',false);s.setTrackingDefault('a',true);assert.equal(s.trackVoice('a','u'),false);
 s.setTracking('a','u','on');s.setTrackingDefault('a',false);assert.equal(s.trackVoice('a','u'),true);
 s.setTracking('a','u','default');assert.equal(s.trackVoice('a','u'),false);assert.equal(s.player('a','u').voice_xp,10);
});
test('rank, leaderboard and earned roles respect server default and privacy',()=>{
 const s=openStore(),a=openAscension(s);s.setTrackingDefault('a',true);
 s.set('a','x','text_xp',500);s.set('a','y','text_xp',1000);s.setTracking('a','y','on');
 s.run('INSERT INTO level_rewards VALUES(?,?,?,?)','a','text',3,'cosmetic');
 assert.equal(a.rank('a','x').textRank,2);assert.equal(a.earned('a','x').length,1);
 assert.deepEqual(s.leaderboard('a','text_xp').map(r=>r.u),['y','x']);
 s.setTrackingDefault('a',false);
 assert.equal(a.rank('a','x'),null);assert.equal(a.earned('a','x').length,0);
 assert.deepEqual(s.leaderboard('a','text_xp').map(r=>r.u),['y']);
 s.setTrackingDefault('a',true);assert.equal(a.rank('a','x').text_xp,500);
 s.setTracking('a','x','off');assert.deepEqual(s.leaderboard('a','text_xp').map(r=>r.u),['y']);
});
test('one-time legacy migration conservatively preserves private rows, XP, settings and later preferences',()=>{
 const dir=mkdtempSync(join(tmpdir(),'realm-v14-'));const path=join(dir,'realm.sqlite');
 try{
  let s=openStore(path);s.run("DELETE FROM realm_schema WHERE key='tracking-v14'");
  s.player('a','legacy');s.set('a','legacy','gems',43);s.set('a','opted','tracking',1);s.set('a','opted','text_xp',120);s.setting('a','antinuke','alert');s.db.close();
  s=openStore(path);s.setTrackingDefault('a',true);
  assert.equal(s.trackingStatus('a','legacy').mode,-2);assert.equal(s.isTracking('a','legacy'),false);
  assert.equal(s.isTracking('a','opted'),true);assert.equal(s.player('a','opted').text_xp,120);
  assert.equal(s.player('a','legacy').gems,43);assert.equal(s.setting('a','antinuke'),'alert');
  assert.equal(s.trackingSummary('a').legacy,1);
  s.setTracking('a','legacy','default');s.setTracking('a','new','off');s.db.close();
  s=openStore(path);assert.equal(s.isTracking('a','legacy'),true);assert.equal(s.isTracking('a','new'),false);
  assert.equal(s.trackingSummary('a').legacy,0);s.db.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
