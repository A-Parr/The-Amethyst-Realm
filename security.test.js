import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from './core.js';
import {config,saveConfig,openSecurity,Rolling,eligibleActor,permissionState,restoreValue} from './security-core.js';
test('security defaults are disabled and configuration is isolated',()=>{
 const s=openStore();assert.equal(config(s,'a').nuke,'off');assert.equal(config(s,'a').raid,'off');
 saveConfig(s,'a',{nuke:'alert',trusted:['x'],auditLimit:4});
 assert.deepEqual(config(s,'a').trusted,['x']);assert.equal(config(s,'a').auditLimit,4);
 assert.equal(config(s,'b').nuke,'off');assert.deepEqual(config(s,'b').trusted,[]);
});
test('incidents, response updates and channel lock records are server scoped',()=>{
 const s=openStore(),h=openSecurity(s),a=h.incident('a','anti-nuke','actor','three audit actions');
 h.incident('b','raid','','join surge');h.response(a,'b','wrong server');
 assert.equal(h.recent('a')[0].response,'Alert');
 h.response(a,'a','reviewed');assert.equal(h.recent('a')[0].response,'reviewed');
 assert.equal(h.recent('b')[0].kind,'raid');
 s.run('INSERT INTO security_locks VALUES(?,?,?)','a','c','inherit');
 assert.equal(s.get('SELECT prior FROM security_locks WHERE g=? AND c=?','b','c'),undefined);
});
test('rolling counters expire, separate actor and guild keys, deduplicate and suppress repeated alerts',()=>{
 const r=new Rolling();
 assert.equal(r.hit('a:user',10000,1000),1);assert.equal(r.hit('a:user',10000,2000),2);
 assert.equal(r.hit('b:user',10000,2000),1);assert.equal(r.hit('a:other',10000,2000),1);
 assert.equal(r.hit('a:user',10000,12000),1);
 assert.equal(r.unique('entry',1000),true);assert.equal(r.unique('entry',1001),false);
 assert.equal(r.allowAlert('a:user',1000,60000),true);assert.equal(r.allowAlert('a:user',1500),false);
 assert.equal(r.allowAlert('a:user',61001),true);
 r.trim(200000);assert.equal(r.unique('entry',200001),true);
});
test('self, owner, unknown and trusted accounts cannot be automatically contained',()=>{
 for(const id of ['',null,'owner','bot','trusted'])assert.equal(eligibleActor(id,'owner','bot',['trusted']),false);
 assert.equal(eligibleActor('other','owner','bot',['trusted']),true);
});
test('channel unlock preserves tri-state permission semantics',()=>{
 const overwrite=(allow,deny)=>({allow:{has:()=>allow},deny:{has:()=>deny}});
 assert.equal(permissionState(undefined,1),'inherit');
 assert.equal(restoreValue(permissionState(overwrite(true,false),1)),true);
 assert.equal(restoreValue(permissionState(overwrite(false,true),1)),false);
 assert.equal(restoreValue(permissionState(overwrite(false,false),1)),null);
 assert.throws(()=>restoreValue('invalid'));
});
