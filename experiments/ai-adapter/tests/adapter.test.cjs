'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {Study,SCHEMA,ACTIONS,PROVENANCE}=require('../adapter.cjs');
const c={scenario:SCHEMA,freeDays:1,requestCount:4,hoursPerRequest:2,institution:'rotation',reaction:'resistant'};
const make=(decide,timeoutMs=100)=>new Study({decide,timeoutMs,providerCode:PROVENANCE.providerCode,modelCode:PROVENANCE.modelCode});
const pick=()=>({actionCode:'accept_all',rationaleCode:'coverage_priority'});
test('explicit per-call opt-in, otherwise baseline only',async()=>{
  let n=0;const s=make(()=>{n++;return pick()});
  assert.equal((await s.compare(c,{allowAdapter:false})).adapter.status,'not_opted_in');
  await assert.rejects(s.compare(c,{}),/invalid_consent/);assert.equal(n,0);
  await s.compare(c,{allowAdapter:true});assert.equal(n,1);
});
test('identical fictional baseline & candidate, no future reaction sent to provider',async()=>{
  const seen=[];const s=make((req)=>{seen.push(req);return pick()});
  const a=await s.compare(c,{allowAdapter:true}),b=await s.compare({...c,reaction:'supportive'},{allowAdapter:true});
  assert.deepEqual(seen[0],seen[1]);assert(!Object.hasOwn(seen[0],'reaction'));assert(Object.isFrozen(seen[0]));assert(Object.isFrozen(seen[0].candidateActions));
  assert.equal(a.deterministic.choice.actionCode,'offer_one');assert.equal(a.adapter.choice.actionCode,'accept_all');
  assert.equal(a.deterministic.outcome.hours,2);assert.equal(a.adapter.outcome.hours,8);assert.equal(a.adapter.outcome.outside,3);
  assert.equal(a.deterministic.outcome.relationship,a.adapter.outcome.relationship);assert.notEqual(a.adapter.outcome.relationship,b.adapter.outcome.relationship);
  assert.equal(a.adapter.provenance.modelUsed,false);assert.equal(a.adapter.outcome.realWorld,false);
});
test('reject raw provider fields, unauthorized action, arbitrary identifiers, accessor/symbol/nonenumerable keys',async()=>{
  let touched=0;const secret='PRIVATE_CANARY';
  const bad=[{...pick(),rawText:secret},{...pick(),actionCode:secret},Object.defineProperty(pick(),'rationaleCode',{enumerable:true,get(){touched++;return secret}}),
    {...pick(),[Symbol(secret)]:secret},Object.defineProperty(pick(),'hidden',{value:secret}),new Proxy(pick(),{ownKeys(){touched++;return []}})];
  for(const value of bad){const r=await make(()=>value).compare(c,{allowAdapter:true});assert.equal(r.adapter.status,'invalid_response');assert(!JSON.stringify(r).includes(secret));assert(!Object.hasOwn(r.adapter,'outcome'))}
  assert.equal(touched,0);
  assert.throws(()=>new Study({decide:pick,timeoutMs:10,providerCode:secret,modelCode:secret}),/invalid_config/);
});
test('timeout aborts, late answer cannot mutate or falsely promote provenance',async()=>{
  let release,signal;const s=make((_,ctx)=>{signal=ctx.signal;return new Promise(r=>{release=r})},10);
  const r=await s.compare(c,{allowAdapter:true});assert.equal(r.adapter.status,'timeout');assert(signal.aborted);
  assert.equal((await s.compare(c,{allowAdapter:true})).adapter.status,'busy');release(pick());await new Promise(r=>setImmediate(r));
  assert.equal(r.adapter.status,'timeout');assert(!Object.hasOwn(r.adapter,'choice'));
});
test('errors are fixed statuses, not provider messages/stack',async()=>{
  const r=await make(()=>{throw new Error('PRIVATE_CANARY')}).compare(c,{allowAdapter:true});assert.equal(r.adapter.status,'provider_error');assert(!JSON.stringify(r).includes('PRIVATE_CANARY'));
});
test('no network from coordinator or fake adapter',async()=>{
  const http=require('node:http'),https=require('node:https'),net=require('node:net');
  const originals=[global.fetch,http.request,https.request,net.connect,net.createConnection];let n=0;
  const deny=()=>{n++;throw new Error('NETWORK_FORBIDDEN')};
  try{
    global.fetch=http.request=https.request=net.connect=net.createConnection=deny;
    await make(pick).compare(c,{allowAdapter:true});assert.equal(n,0);
  }finally{[global.fetch,http.request,https.request,net.connect,net.createConnection]=originals}
});
test('all 5400 branch cases conserve requests',async()=>{
  let n=0;
  for(const choice of ACTIONS){
    const s=make(()=>({actionCode:choice,rationaleCode:'coverage_priority'}));
    for(let freeDays=0;freeDays<=5;freeDays++)for(let requestCount=1;requestCount<=5;requestCount++)for(let hoursPerRequest=1;hoursPerRequest<=10;hoursPerRequest++)for(const institution of ['none','rotation','paid'])for(const reaction of ['supportive','resistant']){
      const r=await s.compare({...c,freeDays,requestCount,hoursPerRequest,institution,reaction},{allowAdapter:true});
      for(const branch of [r.deterministic,r.adapter]){const o=branch.outcome;assert.equal(o.accepted+o.other+o.uncovered,requestCount);assert.equal(o.hours,o.accepted*hoursPerRequest)}
      n++;
    }
  }
  assert.equal(n,5400)
});

test('synchronous thenable accessor never executes before validation',async()=>{
  let touched=0;
  const malicious=Object.defineProperty(pick(),'then',{get(){touched++;return Promise.resolve},enumerable:true});
  const r=await make(()=>malicious).compare(c,{allowAdapter:true});
  assert.equal(r.adapter.status,'invalid_response');assert.equal(touched,0);
});
test('factual availability rationale must match action and initial capacity',async()=>{
  for(const choice of [{actionCode:'accept_all',rationaleCode:'no_availability'},{actionCode:'offer_one',rationaleCode:'no_availability'},{actionCode:'accept_all',rationaleCode:'within_availability'}]){
    assert.equal((await make(()=>choice).compare(c,{allowAdapter:true})).adapter.status,'invalid_response');
  }
  const valid={actionCode:'offer_one',rationaleCode:'within_availability'};
  assert.equal((await make(()=>valid).compare(c,{allowAdapter:true})).adapter.status,'ok');
  assert.equal((await make(()=>valid).compare({...c,freeDays:0},{allowAdapter:true})).adapter.status,'invalid_response');
  const zero={actionCode:'decline_recurring',rationaleCode:'no_availability'};
  assert.equal((await make(()=>zero).compare({...c,freeDays:0},{allowAdapter:true})).adapter.status,'ok');
  assert.equal((await make(()=>zero).compare(c,{allowAdapter:true})).adapter.status,'invalid_response');
});
