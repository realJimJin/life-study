'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
// Install before loading SDK/experiment. All attempts fail and count, even caught ones.
let networkAttempts=0;
const deny=()=>{networkAttempts++;throw new Error('network forbidden')};
globalThis.fetch=deny;
for(const [mod,names] of [['node:http',['request','get']],['node:https',['request','get']],['node:http2',['connect']],['node:net',['connect','createConnection']],['node:tls',['connect']],['node:dns',['lookup','resolve']],['node:dgram',['createSocket']]]){
 const m=require(mod);for(const n of names)m[n]=deny;
}
require('node:net').Socket.prototype.connect=deny;
const {run,verifyEvidence,verifyLineage,canonical}=require('../replay.cjs');
const {World,defaults,baseline}=require('../../society/engine.cjs');
let rendered,plain;
test('actual local SDK, bounded one-camera mock, canonical replay and same symbolic trajectory',async()=>{
 rendered=await run(true);plain=await run(false);
 assert.equal(rendered.spans.length,32);assert.equal(plain.spans.length,31);
 const r=rendered.evidence.record,p=plain.evidence.record;
 assert.equal(r.actions.length,30);assert.equal(r.report.history.length,30);
 assert.deepEqual(r.actions,p.actions);assert.deepEqual(r.report,p.report);
 const w=new World(defaults());
 for(let i=0;i<30;i++){const o=w.observe();assert.equal(r.actions[i],baseline(o));assert.ok(o.legalActions.includes(r.actions[i]));w.step(r.actions[i])}
 assert.deepEqual(w.report(),r.report);
 assert.equal(r.checkpoint.day,10);assert.equal(r.checkpoint.actualAtlasCalled,false);
 assert.equal(r.checkpoint.actualAtlasOutput,false);assert.equal(r.checkpoint.chargedCredits,0);
 assert.equal(r.checkpoint.retention,'mock_reference_not_durable');assert.equal(p.checkpoint,null);
 assert.equal(p.checkpointStateDigest,null);
 assert.equal(verifyEvidence(JSON.stringify(rendered.evidence)),true);
 assert.equal(verifyEvidence(JSON.stringify(plain.evidence)),true);
 assert.equal(verifyLineage(rendered.evidence,rendered.spans),true);
 assert.equal(verifyLineage(plain.evidence,plain.spans),true);
 assert.equal(networkAttempts,0);
});
test('canonical replay rejects edited state/actions/camera/retention even with recomputed digest',()=>{
 const {createHash}=require('node:crypto');
 for(const edit of [
  x=>x.record.actions[0]='rest',
  x=>x.record.report.history[0].after.own.money++,
  x=>x.record.checkpoint.camera.intrinsics.fx++,
  x=>x.record.checkpoint.actualAtlasOutput=true,
  x=>x.record.checkpoint.retention='durable',
  x=>x.record.checkpointStateDigest='0'.repeat(64),
  x=>x.record.EXTRA='PRIVATE_CANARY',
 ]){
  const copy=structuredClone(rendered.evidence);edit(copy);
  copy.digest=createHash('sha256').update(canonical(copy.record)).digest('hex');
  assert.equal(verifyEvidence(JSON.stringify(copy)),false);
 }
 assert.equal(verifyEvidence('x'.repeat(512001)),false);
 assert.equal(verifyEvidence('not json'),false);
 assert.throws(()=>canonical({get x(){throw Error('getter should never execute')}}),/invalid_spatial_replay/);
});
test('trace tree rejects unknown attributes, wrong action/day/parent, duplicate, extras',()=>{
 for(const edit of [
  s=>s[0].attributes.prompt='PRIVATE_CANARY',
  s=>s.find(x=>x.name==='spatial.checkpoint').parentSpanId=s.find(x=>x.name==='society.replay').spanId,
  s=>s.find(x=>x.name==='society.turn').attributes['life_study.day']=31,
  s=>s.find(x=>x.name==='society.turn').attributes['life_study.action']='UNKNOWN',
  s=>s[0].spanId=s[1].spanId,
  s=>s.forEach(x=>x.traceId='0'.repeat(32)),
  s=>{const root=s.find(x=>x.name==='society.replay'),id=root.spanId;root.spanId='0'.repeat(16);s.filter(x=>x.parentSpanId===id).forEach(x=>x.parentSpanId=root.spanId)},
  s=>s[0].spanId=1234567890123456,
  s=>s.push(s[0]),
  s=>s[0].providerUrl='PRIVATE_CANARY',
 ]){
  const spans=structuredClone(rendered.spans);edit(spans);assert.equal(verifyLineage(rendered.evidence,spans),false);
 }
 const text=JSON.stringify(rendered.spans);
 assert.doesNotMatch(text,/PRIVATE_CANARY|https?:|prompt|reasoning|assetId|requestHash|operationId|rgbSha256/);
});
test('lineage input rejects accessor/proxy/custom serialization before invocation',()=>{
 let invoked=0;
 const getter=()=>{invoked++;throw Error('must not execute')};
 const evidence=structuredClone(rendered.evidence),record=evidence.record;
 Object.defineProperty(evidence,'record',{enumerable:true,get:()=>{invoked++;return record}});
 assert.equal(verifyLineage(evidence,rendered.spans),false);
 const spans=structuredClone(rendered.spans);
 Object.defineProperty(spans[0].attributes,'life_study.day',{enumerable:true,get:getter});
 assert.equal(verifyLineage(rendered.evidence,spans),false);
 const proxy=new Proxy(rendered.spans,{get:getter,ownKeys:getter,getPrototypeOf:getter});
 assert.equal(verifyLineage(rendered.evidence,proxy),false);
 const nested=structuredClone(rendered.evidence);
 nested.record.checkpoint.camera=new Proxy(nested.record.checkpoint.camera,{get:getter,ownKeys:getter,getPrototypeOf:getter});
 assert.equal(verifyLineage(nested,rendered.spans),false);
 assert.equal(verifyLineage({...rendered.evidence,toJSON:getter},rendered.spans),false);
 const cyclic={};cyclic.self=cyclic;
 assert.equal(verifyLineage(cyclic,rendered.spans),false);
 assert.equal(verifyLineage(rendered.evidence,[...rendered.spans,{oversized:'x'.repeat(512001)}]),false);
 assert.equal(invoked,0);
});
test('separate runs reset local in-memory trace; replay evidence deterministic despite fresh SDK IDs',async()=>{
 const second=await run(true);
 assert.deepEqual(second.evidence,rendered.evidence);
 const root=r=>r.spans.find(s=>s.name==='society.replay');
 assert.notEqual(root(second).traceId,root(rendered).traceId);
 assert.notEqual(root(plain).traceId,root(rendered).traceId);
 assert.equal(second.spans.length,32);
 assert.equal(networkAttempts,0);
});
