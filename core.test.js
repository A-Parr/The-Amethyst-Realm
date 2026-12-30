import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore,level,duration} from './core.js';
test('daily gifts, transfer, and merchant balance are transactional',()=>{
 const s=openStore();assert.equal(s.claim('g','a',1000),30);assert.throws(()=>s.claim('g','a',2000));
 s.transfer('g','a','b',10);assert.equal(s.player('g','a').gems,20);assert.equal(s.player('g','b').gems,10);
 assert.throws(()=>s.transfer('g','a','b',99));s.buy('g','a','tonic');assert.equal(s.player('g','a').gems,5);
 s.set('g','a','health',2);s.use('g','a','tonic');assert.equal(s.player('g','a').health,10);assert.throws(()=>s.use('g','a','tonic'));
});
test('exploration cooldown and progression',()=>{const s=openStore();assert.throws(()=>s.explore('g','a'));s.set('g','a','creature','moonfox');const r=s.explore('g','a',10000,()=>10);assert.equal(r.success,true);assert.equal(s.player('g','a').xp,25);assert.throws(()=>s.explore('g','a',11000));assert.equal(level(100),2);});
test('activity opt-in, XP cooldown and guild separation',()=>{const s=openStore();s.trackText('g','a',100000);assert.equal(s.player('g','a').messages,0);s.set('g','a','tracking',1);s.trackText('g','a',100000);s.trackText('g','a',100001);s.trackVoice('g','a');assert.equal(s.player('g','a').text_xp,10);assert.equal(s.player('g','a').messages,2);assert.equal(s.player('g','a').voice_xp,10);assert.equal(s.player('other','a').gems,0);});
test('validated durations',()=>{assert.equal(duration('2h'),7200000);assert.throws(()=>duration('0m'));assert.throws(()=>duration('31d'));assert.throws(()=>duration('abc'));});
