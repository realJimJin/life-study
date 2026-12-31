'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
// All attempts fail and count, including those caught by the product.
let networkAttempts=0;
const deny=()=>{networkAttempts++;throw Error('network forbidden')};
globalThis.fetch=deny;
for(const [mod,names] of [['node:http',['request','get']],['node:https',['request','get']],['node:http2',['connect']],['node:net',['connect','createConnection']],['node:tls',['connect']],['node:dns',['lookup','resolve']],['node:dgram',['createSocket']]]){
 const m=require(mod);for(const n of names)m[n]=deny;
}
require('node:net').Socket.prototype.connect=deny;
const {evaluateDecisionFork,evaluateForkAction,verifyDecisionFork}=require('../decision-fork.cjs');
const {canonical}=require('../replay.cjs');
const {World,baseline,replay}=require('../../society/engine.cjs');
const digest=x=>createHash('sha256').update(canonical(x)).digest('hex');
let output;
test('all six legal day-10 alternatives share the exact prefix, prestate and exogenous schedule',async()=>{
 output=await evaluateDecisionFork();const r=output.record;
 assert.equal(output.digest,digest(r));assert.equal(r.day,10);assert.equal(r.horizon,30);
 assert.equal(r.referenceAction,'work');assert.deepEqual(r.branches.map(b=>b.action),['rest','study','work','commit','meet','community']);
 assert.deepEqual(r.branches.map(b=>b.action),r.before.legalActions);
 assert.equal(r.beforeDigest,digest(r.before));assert.equal(r.scheduleDigest,digest(r.schedule));
 assert.equal(r.beforeDigest,'b20e222ee9da219d5770156c4f2bbab6b9094ca92019a493372aea40378d77a3');
 assert.equal(r.scheduleDigest,'100355c2a6b4fd7b30ead4ca08d35d4bc3c9095fc3b99787197e8cb776f6240e');
 for(const b of r.branches){
  const world=new World(r.configuration);assert.equal(b.actions.length,30);
  assert.deepEqual(b.actions.slice(0,9),r.prefixActions);assert.equal(b.actions[9],b.action);
  for(let i=0;i<30;i++){
   const o=world.observe();assert(o.legalActions.includes(b.actions[i]));
   if(i===9){assert.deepEqual(o,r.before);assert.equal(digest(o),b.beforeDigest)}
   if(i>9)assert.equal(b.actions[i],baseline(o));
   world.step(b.actions[i]);
  }
  const report=world.report();assert.deepEqual(replay(r.configuration,b.actions),report);
  assert.deepEqual(report.history.map(h=>h.exogenous),r.schedule);assert.equal(digest(report),b.reportDigest);
  assert.deepEqual(report.history[9].after,b.after);assert.equal(digest(b.after),b.afterDigest);
  assert.deepEqual(report.metrics,b.finalMetrics);
 }
 const work=r.branches.find(b=>b.action==='work');
 assert.equal(work.reportDigest,r.reference.reportDigest);
 assert.equal(work.afterDigest,r.reference.checkpoint.anchorAfterDigest);
 assert.equal(r.reference.evidenceDigest,'0847a239ed929a4780edde5845db32b3a65af01c3b3801c207dab9ef3b49de17');
 assert.equal(r.reference.unrenderedEvidenceDigest,'c074de3482b898fb2932d33c91f0b1ca609d59418ad8260838a7aeb3cfa1ae41');
 assert.equal(r.reference.checkpoint.actualAtlasCalled,false);
 assert.equal(r.reference.checkpoint.actualAtlasOutput,false);
 assert.equal(r.reference.checkpoint.chargedCredits,0);
 assert.doesNotMatch(JSON.stringify(output),/traceId|spanId|prompt|reasoning|https?:|assetId/);
 assert.equal(networkAttempts,0);
});
test('single branch selection is legal at the fork, not merely a globally known action',async()=>{
 assert.deepEqual(await evaluateForkAction('community'),output.record.branches.find(b=>b.action==='community'));
 await assert.rejects(evaluateForkAction('apply'),/invalid_decision_fork/);
 await assert.rejects(evaluateForkAction({toString(){throw Error('must not execute')}}),/invalid_decision_fork/);
 assert.equal(networkAttempts,0);
});
test('canonical verification rejects tampering even with recomputed envelope digest',async()=>{
 assert.equal(await verifyDecisionFork(JSON.stringify(output)),true);
 for(const mutate of [
  r=>r.branches[0].after.own.money++,
  r=>r.schedule[9]='not_actual_event',
  r=>r.branches[0].actions[9]='apply',
  r=>r.reference.checkpoint.actualAtlasOutput=true,
 ]){
  const altered=structuredClone(output);mutate(altered.record);altered.digest=digest(altered.record);
  assert.equal(await verifyDecisionFork(JSON.stringify(altered)),false);
 }
 assert.equal(await verifyDecisionFork('not json'),false);
 assert.equal(await verifyDecisionFork('x'.repeat(512001)),false);
 let called=0;const object={toJSON(){called++;return output}};
 assert.equal(await verifyDecisionFork(object),false);assert.equal(called,0);
 assert.equal(networkAttempts,0);
});
