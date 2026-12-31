'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
let calls=0;const deny=()=>{calls++;throw Error('network forbidden')};globalThis.fetch=deny;
for(const [mod,names] of [['node:http',['request','get']],['node:https',['request','get']],['node:http2',['connect']],['node:net',['connect','createConnection']],['node:tls',['connect']],['node:dns',['lookup','resolve']],['node:dgram',['createSocket']]])for(const n of names)require(mod)[n]=deny;
require('node:net').Socket.prototype.connect=deny;
const {explain,verifyExplanation,METRICS}=require('../decision-effects.cjs');
const {SCENARIOS}=require('../policy-runner.cjs');
const {digest}=require('../sequential-policy.cjs');
test('exact matching chronology separates original-path baseline from same-state alternative',async()=>{
 const x=await explain(),r=x.record,[a,b,c]=r.steps;
 assert.equal(x.digest,'c2858dc076d97ad04da39bb164203ef61566f061a24c7eb46ed0c474f53439a7');
 assert.equal(r.receiptDigest,'df4c69a12c73af438f53ed7e65a1d77f73a95af255ad6503d5fa5d1533def13f');
 assert.deepEqual([a.action,b.action,c.action],['apply','community','community']);
 assert.deepEqual([a.baselineActionSameState,b.baselineActionSameState,c.baselineActionSameState],['apply','work','commit']);
 assert.equal(c.baselineActionOriginalPath,'work');assert.equal(c.originalBaselineActionLegalHere,false);
 assert.equal(a.previousPrefixReportDigest,a.nextPrefixReportDigest);
 const values=s=>[s.money,s.communityFulfilled,s.communityBacklog];
 assert.deepEqual(values(a.finalDeltaFromThisPrefix),[0,0,0]);
 assert.deepEqual(values(b.finalDeltaFromThisPrefix),[-21,2,-3]);
 assert.deepEqual(values(c.finalDeltaFromThisPrefix),[-18,1,-1]);
 assert.deepEqual(values(r.totalDelta),[-39,3,-4]);assert.equal(r.actualAISelectedActions,0);assert.equal(r.providerCalls,0);assert.equal(r.actualAtlasCalls,0);
 assert.equal(calls,0);
});
test('all seven fixture scenarios telescope on identical schedule, no-op fallback has zero incremental effect',async()=>{
 for(const scenario of SCENARIOS){
  const r=(await explain(scenario)).record;
  for(const k of METRICS)assert.equal(r.steps.reduce((n,x)=>n+x.finalDeltaFromThisPrefix[k],0),r.totalDelta[k],scenario);
  for(const step of r.steps){
   assert(step.legalActions.includes(step.baselineActionSameState));assert(step.legalActions.includes(step.action));
   if(step.action===step.baselineActionSameState){assert.equal(step.previousPrefixReportDigest,step.nextPrefixReportDigest);assert(Object.values(step.finalDeltaFromThisPrefix).every(n=>n===0))}
  }
  if(scenario==='denied')assert(Object.values(r.totalDelta).every(n=>n===0));
 }
 assert.equal(calls,0);
});
test('recomputed hash tamper, wrong scenario and malformed explanation rejected by regeneration',async()=>{
 const e=await explain();assert.equal(await verifyExplanation(JSON.stringify(e),'matching'),true);
 const mutated=structuredClone(e);mutated.record.steps[2].baselineActionSameState='work';mutated.digest=digest(mutated.record);
 assert.equal(await verifyExplanation(JSON.stringify(mutated),'matching'),false);
 assert.equal(await verifyExplanation(JSON.stringify(e),'denied'),false);
 assert.equal(await verifyExplanation('{"record":null}','matching'),false);
 assert.equal(calls,0);
});
