'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {World,defaults,replay,eventAt}=require('../engine.cjs'),{evaluate}=require('../paired-evaluation.cjs'),pilot=require('../assistant-policy-pilot.json');
const jsonSha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const result=evaluate();
test('fixed 24 distinct seed schedules, 72 deterministic runs; historical assistant pilot remains separate',()=>{
 assert.equal(result.cases.length,24);assert.deepEqual(result.protocol.seeds,Array.from({length:24},(_,i)=>3001+i));
 assert.equal(new Set(result.cases.map(c=>c.scheduleSha256)).size,24);
 assert.equal(result.protocol.modelInvocations,0);assert.equal(result.protocol.atlasInvocations,0);
 assert.equal(result.historicalPilot.pooledWithEvaluation,false);assert.equal(result.historicalPilot.reportSha256,pilot.hashes.actualReport);
 assert(!result.protocol.seeds.includes(pilot.configuration.seed));
 assert.equal(result.cases.reduce((n,c)=>n+Object.keys(c.runs).length,0),72);
});
test('every one of 2160 action choices replays and sees identical exogenous sequence within its seed',()=>{
 for(const c of result.cases){
  assert.deepEqual(c.configuration,{...defaults(),seed:c.configuration.seed});
  assert.deepEqual(c.schedule,Array.from({length:30},(_,i)=>eventAt(c.configuration.seed,i+1,1)));
  assert.equal(c.scheduleSha256,jsonSha(c.schedule));
  for(const branch of Object.values(c.runs)){
   const p=replay(c.configuration,branch.actions);
   assert.equal(p.history.length,30);assert.deepEqual(p.history.map(x=>x.exogenous),c.schedule);
   assert.deepEqual(p.metrics,branch.metrics);assert.equal(jsonSha(p),branch.reportSha256);
   assert.equal(jsonSha(p.history.map(x=>x.before)),branch.observationsSha256);
   assert(p.history.every(x=>x.before.legalActions.includes(x.action)));
  }
 }
});
test('paired differences and per-dimension distributions independently reproduce; no scalar winner',()=>{
 for(const c of result.cases)for(const [id,d] of Object.entries(c.pairedDifferences))for(const k of result.protocol.dimensions)
  assert.equal(d[k],c.runs[id].metrics[k]-c.runs.income_learning_first.metrics[k]);
 for(const [id,summary] of Object.entries(result.pairedSummary))for(const [k,s] of Object.entries(summary)){
  const vals=result.cases.map(c=>c.pairedDifferences[id][k]).sort((a,b)=>a-b);
  assert.equal(s.min,vals[0]);assert.equal(s.max,vals.at(-1));assert.equal(s.median,(vals[11]+vals[12])/2);
  assert.equal(s.mean,vals.reduce((sum,x)=>sum+x,0)/24);assert.equal(s.negative,vals.filter(x=>x<0).length);
  assert.equal(s.zero,vals.filter(x=>x===0).length);assert.equal(s.positive,vals.filter(x=>x>0).length);
  assert.equal(s.negative+s.zero+s.positive,24);
 }
 for(const k of ['winner','score','rank'])assert(!Object.hasOwn(result,k));
});
test('evaluation is byte-reproducible and uses no model or network transport',()=>{
 const http=require('node:http'),https=require('node:https'),net=require('node:net');
 const old=[http.request,https.request,global.fetch,net.connect,net.createConnection];let n=0;
 const deny=()=>{n++;throw Error('NETWORK_FORBIDDEN')};
 try{http.request=https.request=global.fetch=net.connect=net.createConnection=deny;
 assert.equal(JSON.stringify(evaluate()),JSON.stringify(result));assert.equal(n,0)}
 finally{[http.request,https.request,global.fetch,net.connect,net.createConnection]=old}
});
