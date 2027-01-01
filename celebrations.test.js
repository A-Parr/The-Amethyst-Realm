import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from './core.js';
import {openCelebrations,levelCrossing} from './celebration-core.js';

test('level events occur only when XP crosses a boundary, with milestone grouping',()=>{
 assert.equal(levelCrossing(0,10),null);
 assert.deepEqual(levelCrossing(90,100),{from:1,to:2,reached:[]});
 assert.deepEqual(levelCrossing(1590,1600),{from:4,to:5,reached:[5]});
 assert.deepEqual(levelCrossing(1590,8100),{from:4,to:10,reached:[5,10]});
 assert.equal(levelCrossing(90,100,'milestones'),null);
 assert.deepEqual(levelCrossing(1590,1600,'milestones').reached,[5]);
 assert.equal(levelCrossing(1600,0),null);
});
test('celebrations disabled by default; opt-in notification respects privacy without changing XP',()=>{
 const s=openStore(),c=openCelebrations(s);
 s.setTracking('g','u','on');s.set('g','u','text_xp',100);
 assert.equal(c.event('g','u','text',90,100),null);
 c.configure('g','chan','all','opt-in');
 assert.equal(c.event('g','u','text',90,100),null);
 c.setPreference('g','u','public');
 assert.deepEqual(c.event('g','u','text',90,100),{g:'g',u:'u',kind:'text',channel:'chan',from:1,to:2,reached:[]});
 c.setPreference('g','u','private');assert.equal(c.event('g','u','text',90,100),null);
 assert.equal(s.isTracking('g','u'),true);assert.equal(s.player('g','u').text_xp,100);
});
test('automatic mode tracks default followers, but explicit private and tracking opt-outs win',()=>{
 const s=openStore(),c=openCelebrations(s);
 s.setTrackingDefault('g',true);c.configure('g','chan','milestones','automatic');
 assert.equal(c.event('g','u','voice',90,100),null);
 assert.equal(c.event('g','u','voice',1590,1600).to,5);
 c.setPreference('g','u','private');assert.equal(c.event('g','u','voice',1590,1600),null);
 c.setPreference('g','u','default');assert.ok(c.event('g','u','voice',1590,1600));
 s.setTracking('g','u','off');assert.equal(c.event('g','u','voice',1590,1600),null);
 c.setPreference('g','u','public');assert.equal(c.event('g','u','voice',1590,1600),null);
});
test('separate server configuration, no retroactive messages, disable retains member preferences',()=>{
 const s=openStore(),c=openCelebrations(s);
 for(const g of ['one','two'])s.setTrackingDefault(g,true);
 c.configure('one','a','all','automatic');c.configure('two','b','all','opt-in');
 c.setPreference('one','u','private');c.setPreference('two','u','public');
 assert.equal(c.event('one','u','text',90,100),null);assert.equal(c.event('two','u','text',90,100).channel,'b');
 assert.equal(c.event('two','u','text',500,510),null);
 c.disable('two');assert.equal(c.event('two','u','text',90,100),null);assert.equal(c.preference('two','u'),'public');
 c.configure('two','c','all','opt-in');assert.equal(c.event('two','u','text',90,100).channel,'c');
});

test('detailed public cards require explicit per-server consent and remain subject to tracking',()=>{
 const s=openStore(),c=openCelebrations(s);
 for(const g of ['one','two']){s.setTrackingDefault(g,true);c.configure(g,'chan','all','automatic');}
 c.setPreference('one','u','card');
 assert.equal(c.preference('one','u'),'card');
 assert.equal(c.preference('two','u'),'default');
 assert.ok(c.event('one','u','voice',90,100));
 c.setPreference('one','u','public');assert.equal(c.preference('one','u'),'public');
 c.setPreference('one','u','card');s.setTracking('one','u','off');assert.equal(c.event('one','u','voice',90,100),null);
});
