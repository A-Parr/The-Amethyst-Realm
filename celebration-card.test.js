import test from 'node:test';
import assert from 'node:assert/strict';
import {renderRankCard} from './rank-card.js';
const celebration={kind:'voice',to:2,reached:[]};
test('simple celebration renders without accessing private statistics',()=>{
 const simple=renderRankCard({name:'Elsa',celebration,fullCard:false});
 const other=renderRankCard({name:'Elsa',celebration,fullCard:false,text_xp:8100,voice_xp:100,textRank:1,voiceRank:3});
 assert.deepEqual(simple,other);
 assert.equal(simple.readUInt32BE(16),960);
 assert.equal(simple.readUInt32BE(20),420);
});
test('full celebration renders both metrics and differs from simple card',()=>{
 const stats={name:'Elsa',celebration,text_xp:2720,voice_xp:162,textRank:1,voiceRank:1};
 const full=renderRankCard({...stats,fullCard:true});
 assert.notDeepEqual(full,renderRankCard({...stats,fullCard:false}));
 assert.notDeepEqual(full,renderRankCard({...stats,fullCard:true,voiceRank:2}));
});
