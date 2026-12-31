'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
let requests=0;const deny=()=>{requests++;throw Error('network forbidden')};
globalThis.fetch=deny;
for(const [mod,names] of [['node:http',['request','get']],['node:https',['request','get']],['node:http2',['connect']],['node:net',['connect','createConnection']],['node:tls',['connect']],['node:dns',['lookup','resolve']],['node:dgram',['createSocket']]]){const m=require(mod);for(const n of names)m[n]=deny}
require('node:net').Socket.prototype.connect=deny;
const {run,verifyReceipt,verifyTrace,SCENARIOS}=require('../policy-runner.cjs');
const {canonical}=require('../replay.cjs');
const digest=x=>require('node:crypto').createHash('sha256').update(canonical(x)).digest('hex');
const serialize=r=>JSON.stringify(r,null,2)+'\n';
const days=r=>[4,14,23].map(d=>r.turns[d-1]);
test('matching transport/controller boundary is actually exercised with 34 real SDK spans',async()=>{
 const {receipt,spans}=await run('matching'),r=receipt.record;
 assert.equal(r.reportDigest,'6de392aa6004189e5def50cb3832e61dd3869cf46928872a6b120ff139453c29');
 assert.equal(r.baseline.reportDigest,'bea844898e89dcdfe736436f76e5f69616805ee2a16b63a783b41346b5c8c09e');
 assert.equal(r.scheduleDigest,'100355c2a6b4fd7b30ead4ca08d35d4bc3c9095fc3b99787197e8cb776f6240e');
 assert.deepEqual(days(r).map(x=>x.action),['apply','community','community']);
 assert.equal(r.actualAISelectedActions,0);assert.equal(r.providerCalls,0);assert.equal(r.actualAtlasCalls,0);
 assert.equal(r.attemptedCalls,3);assert.equal(r.validatedCalls,3);assert.equal(r.fixtureRequests,9);assert.equal(r.maxInFlight,1);
 assert.equal(spans.length,34);assert.equal(verifyTrace(receipt,spans),true);
 assert.doesNotMatch(JSON.stringify(spans),/prompt|content|PRIVATE_CANARY|127\.0\.0\.1|actionSequence|raw/);
 assert.equal(await verifyReceipt(serialize(receipt),'matching'),true);
 assert.equal(requests,0);
});
test('all fallback modes: no retries, cap, timeout latch, deterministic replay',async()=>{
 const expected={invalid:[3,2,8,'invalid_response'],denied:[0,0,0,'not_opted_in'],budget:[1,1,3,'budget'],hung:[2,1,5,'timeout'],late:[2,1,5,'timeout'],pin:[3,2,9,'model_mismatch']};
 for(const scenario of SCENARIOS.filter(x=>x!=='matching')){
  const {receipt,spans}=await run(scenario),r=receipt.record;
  const [a,v,n,status]=expected[scenario];assert.equal(r.attemptedCalls,a,scenario);assert.equal(r.validatedCalls,v,scenario);assert.equal(r.fixtureRequests,n,scenario);
  assert.equal(days(r)[1].status,status,scenario);assert.equal(spans.length,31+a);
  assert.equal(verifyTrace(receipt,spans),true);assert.equal(await verifyReceipt(serialize(receipt),scenario),true);
  assert.equal(r.maxInFlight,a?1:0);assert.equal(r.actualAISelectedActions,0);
  if(scenario==='hung'||scenario==='late'){assert.equal(r.timeoutLatched,true);assert.equal(days(r)[2].status,'timeout_latched')}
  if(scenario==='denied')assert.equal(r.reportDigest,r.baseline.reportDigest);
  assert.doesNotMatch(JSON.stringify({receipt,spans}),/PRIVATE_CANARY|prompt|tool_calls/);
 }
 assert.equal(requests,0);
});
test('tamper evidence, lineage and accessor/proxy rejection',async()=>{
 const {receipt,spans}=await run();
 let m=structuredClone(receipt);m.record.turns[3].action='rest';m.digest=digest(m.record);
 assert.equal(await verifyReceipt(serialize(m),'matching'),false);
 assert.equal(await verifyReceipt(serialize(receipt),'invalid'),false);
 let s=structuredClone(spans);const attempt=s.find(x=>x.name==='society.fixture_attempt');attempt.parentSpanId=s.find(x=>x.name==='society.fixture_run').spanId;assert.equal(verifyTrace(receipt,s),false);
 s=structuredClone(spans);s[0].attributes['life_study.prompt']='PRIVATE_CANARY';assert.equal(verifyTrace(receipt,s),false);
 s=structuredClone(spans);s.forEach(x=>x.traceId='0'.repeat(32));assert.equal(verifyTrace(receipt,s),false);
 let invoked=0;assert.equal(verifyTrace({get record(){invoked++;return receipt.record},digest:receipt.digest},spans),false);assert.equal(invoked,0);
 assert.equal(requests,0);
});

test('shared packet and sequential boundary reject private extra fields, getters and illegal or stale choices',()=>{
 const {createSequentialPolicy,digest}=require('../sequential-policy.cjs');
 const {packetFor,parseChoice}=require('../public-action.cjs');
 const {baseline}=require('../../society/engine.cjs');
 const seq=createSequentialPolicy(),obs=seq.packet().observation;
 assert.throws(()=>packetFor({...obs,seed:99}));
 let n=0;assert.throws(()=>packetFor({...obs,get own(){n++;return obs.own}}));assert.equal(n,0);
 assert.equal(parseChoice('{"action":"rest","action":"study"}',obs.legalActions),null);
 assert.equal(parseChoice('{"action":"rest","rationale":"PRIVATE_CANARY"}',obs.legalActions),null);
 const row={day:obs.day,observationDigest:digest(obs),action:baseline(obs),source:'scripted_baseline',status:'scripted',attempted:false,validated:false};
 assert.throws(()=>seq.step({...row,action:'no_such_action'}));assert.throws(()=>seq.step({...row,observationDigest:'0'.repeat(64)}));assert.throws(()=>seq.step({...row,action:{get toJSON(){n++;return ()=>row.action}}}));assert.equal(n,0);
 assert.throws(()=>seq.finish());seq.step(row);assert.equal(seq.packet().observation.day,2);assert.throws(()=>seq.step(row));
});

test('standalone trace verifier rejects inflated attempt totals and unrelated spans',async()=>{
 for(const scenario of ['matching','denied']){
  const {receipt,spans}=await run(scenario);
  assert.equal(verifyTrace(receipt,spans),true);
  const r=structuredClone(receipt),s=structuredClone(spans),root=s.find(x=>x.name==='society.fixture_run');
  r.record.attemptedCalls++;r.digest=digest(r.record);
  // Use a nonzero, unique, valid-shaped ID rather than relying on a malformed span.
  const extraId=Array.from({length:s.length+1},(_,i)=>(i+1).toString(16).padStart(16,'0')).find(id=>!s.some(x=>x.spanId===id));
  s.push({name:'unrelated_canary',traceId:root.traceId,spanId:extraId,parentSpanId:root.spanId,attributes:{'unapproved.attribute':'PRIVATE_CANARY'}});
  assert.equal(verifyTrace(r,s),false,scenario);
  assert.equal(await verifyReceipt(serialize(r),scenario),false);
  // Inflating the aggregate without the extra span also fails.
  assert.equal(verifyTrace(r,spans),false);
 }
 assert.equal(requests,0);
});
