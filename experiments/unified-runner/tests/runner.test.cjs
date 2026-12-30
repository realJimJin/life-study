'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {Runner}=require('../runner.cjs');
const {createFixtureAdapter,createLocalAdapter}=require('../../local-ollama/ollama.cjs');
const {InMemorySpanExporter}=require('@opentelemetry/sdk-trace');
const config={model:'llama3.2:3b',expectedDigest:'a'.repeat(64),timeoutMs:1000};
const start={schemaVersion:1,synthetic:true,observation:{requests:4,available:1,hoursPerRequest:2},institution:'rotation'};
const consent={allowLocalModel:true,cloudDisabledConfirmed:true};
const installed=JSON.stringify({models:[{name:config.model,model:config.model,digest:config.expectedDigest,size:123}]});
const output=JSON.stringify({model:config.model,done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify({actionCode:'accept_all',rationaleCode:'coverage_priority'}),thinking:'PRIVATE_CANARY'}});
function fixture(){const calls=[];return {calls,adapter:createFixtureAdapter(config,async(path,method,body)=>{calls.push({path,method,body});return path==='/api/tags'?installed:output})}}
test('actual SDK golden six-span lineage, canonical counterfactuals, no latent/prompt/output/digest leakage',async()=>{
 const {adapter,calls}=fixture();const r=new Runner(adapter);const result=await r.run(start,'pushback',consent),report=await r.export(),s=report.spans;
 assert.equal(s.length,6);assert.deepEqual(result.adapter.outcome,{promised:4,delivered:1,backup:2,unmet:1,timePromised:8,timeDelivered:2,overcommit:3,availableRemaining:0,reply:'pushback'});
 assert.equal(result.baseline.outcome.delivered,1);assert.equal(result.adapter.modelUsed,false);assert.equal(calls.length,2);
 assert(!calls[1].body.includes('pushback'));assert(!calls[1].body.includes('PRIVATE_CANARY'));
 const root=s.find(x=>x.name==='replay');const decisions=s.filter(x=>x.name==='decision');
 assert(decisions.every(x=>x.parentSpanId===root.spanId));assert(s.every(x=>x.traceId===root.traceId));
 for(const d of decisions)assert.equal(s.filter(x=>x.parentSpanId===d.spanId).length,d.attributes.mode==='adapter'?2:1);
 const json=JSON.stringify(report);for(const secret of ['PRIVATE_CANARY',config.expectedDigest,'llama3.2','messages','prompt','thinking','127.0.0.1','gen_ai.'])assert(!json.includes(secret));
 await r.close();
});
test('disabled consent yields safe five spans; invalid raw start/reply/consent yields one root each, no provider call',async()=>{
 const {adapter,calls}=fixture(),r=new Runner(adapter);
 const x=await r.run(start,'respectful',{...consent,allowLocalModel:false});assert.equal(x.adapter.status,'not_opted_in');assert.equal((await r.export()).spans.length,5);assert.equal(calls.length,0);r.clear();
 let touched=0;const bad=Object.defineProperty({...start},'institution',{enumerable:true,get(){touched++;return 'PRIVATE_CANARY'}});
 await assert.rejects(r.run(bad,'respectful',consent),/invalid_start/);
 await assert.rejects(r.run(start,'PRIVATE_CANARY',consent),/invalid_reply/);
 await assert.rejects(r.run(start,'respectful',{...consent,allowLocalModel:'yes'}),/invalid_consent/);
 assert.equal(touched,0);assert.equal(calls.length,0);const s=(await r.export()).spans;assert.equal(s.length,3);assert(s.every(x=>x.status===2&&x.name==='replay'));assert(!JSON.stringify(s).includes('PRIVATE_CANARY'));await r.close();
});
test('unbranded/proxy adapter never executes or claims model use; safe baseline retained',async()=>{
 let touched=0;const bad={choose(){touched++;return {status:'ok',private:'PRIVATE_CANARY'}}};
 for(const adapter of [bad,new Proxy(bad,{get(){touched++;return null}})]){
  const r=new Runner(adapter);const x=await r.run(start,'respectful',{...consent,allowLocalModel:false});assert.equal(x.adapter.status,'invalid_adapter_report');assert.equal(x.adapter.modelUsed,false);assert(!Object.hasOwn(x.adapter,'outcome'));assert(!JSON.stringify(await r.export()).includes('PRIVATE_CANARY'));await r.close();
 }assert.equal(touched,0);
});
test('pending run/export/close are exclusive; retention is whole replay batch',async()=>{
 let release;const adapter=createFixtureAdapter(config,(path)=>path==='/api/tags'?Promise.resolve(installed):new Promise(r=>{release=r}));
 const r=new Runner(adapter,1),p=r.run(start,'respectful',consent);
 await new Promise(r=>setImmediate(r));await assert.rejects(r.export(),/audit_unavailable/);await assert.rejects(r.close(),/audit_unavailable/);await assert.rejects(r.run(start,'respectful',consent),/audit_unavailable/);
 release(output);await p;const e=r.export();await assert.rejects(r.run(start,'respectful',consent),/audit_unavailable/);await e;
 await r.run(start,'respectful',{...consent,allowLocalModel:false});assert.equal((await r.export()).spans.length,5);
 const c=r.close();await assert.rejects(r.export(),/audit_unavailable/);await c;assert.throws(()=>r.clear(),/audit_unavailable/);
});
test('strict export rejects contaminated attributes/events/IDs/lineage and exposes safe failure only',async()=>{
 const proto=InMemorySpanExporter.prototype,original=proto.getFinishedSpans;
 const mutations=[s=>{s.attributes.raw='PRIVATE_CANARY'},s=>Object.defineProperty(s.attributes,'status',{get(){throw Error('PRIVATE_CANARY')},enumerable:true}),s=>s.spanContext=()=>({traceId:'0'.repeat(32),spanId:'a'.repeat(16)}),s=>s.parentSpanContext={...s.parentSpanContext,spanId:'f'.repeat(16)},s=>{s.events[0].name='PRIVATE_CANARY'},s=>{s.attributes[Symbol('PRIVATE_CANARY')]=true}];
 for(const mutate of mutations){const {adapter}=fixture();const r=new Runner(adapter);await r.run(start,'respectful',consent);
  proto.getFinishedSpans=function(){const s=original.call(this);mutate(s.find(x=>x.name==='decision'&&x.attributes.status==='ok'));return s};
  try{await assert.rejects(r.export(),/^Error: internal_error$/)}finally{proto.getFinishedSpans=original;await r.close()}
 }
});
test('no network in fixture or no-consent actual adapter runtime',async()=>{
 const http=require('node:http'),https=require('node:https'),net=require('node:net'),old=[http.request,https.request,global.fetch,net.connect];let attempts=0;const deny=()=>{attempts++;throw Error('NETWORK_FORBIDDEN')};
 try{http.request=https.request=global.fetch=net.connect=deny;const {adapter}=fixture();const r=new Runner(adapter);await r.run(start,'respectful',consent);await r.export();await r.close();const real=new Runner(createLocalAdapter(config));await real.run(start,'respectful',{...consent,allowLocalModel:false});await real.close();assert.equal(attempts,0)}
 finally{[http.request,https.request,global.fetch,net.connect]=old}
});

test('valid-range but corrupted arithmetic or choice is rejected',async()=>{
 const proto=InMemorySpanExporter.prototype,original=proto.getFinishedSpans;
 for(const mutate of [s=>{s.find(x=>x.name==='transition').attributes.delivered=2},s=>{s.find(x=>x.name==='transition').attributes.timeDelivered=4},s=>{s.find(x=>x.name==='decision'&&x.attributes.mode==='baseline').attributes.rationale='coverage_priority'}]){
  const {adapter}=fixture(),r=new Runner(adapter);await r.run(start,'respectful',consent);
  proto.getFinishedSpans=function(){const s=original.call(this);mutate(s);return s};
  try{await assert.rejects(r.export(),/^Error: internal_error$/)}finally{proto.getFinishedSpans=original;await r.close()}
 }
});
test('immutable snapshot and malformed response remain safe',async()=>{
 let settle;const adapter=createFixtureAdapter(config,path=>path==='/api/tags'?Promise.resolve(installed):new Promise(r=>{settle=r}));
 const r=new Runner(adapter);const x=structuredClone(start),c={...consent};const pending=r.run(x,'pushback',c);x.observation.available=5;c.allowLocalModel=false;
 await new Promise(r=>setImmediate(r));settle(output);const result=await pending;assert.equal(result.adapter.outcome.overcommit,3);await r.close();
 const bad=createFixtureAdapter(config,async path=>path==='/api/tags'?installed:JSON.stringify({model:config.model,done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify({actionCode:'accept_all',rationaleCode:'PRIVATE_CANARY'})}}));
 const rr=new Runner(bad);const report=await rr.run(start,'respectful',consent);assert.equal(report.adapter.status,'invalid_response');assert(!Object.hasOwn(report.adapter,'outcome'));assert(!JSON.stringify(report).includes('PRIVATE_CANARY'));assert(!JSON.stringify(await rr.export()).includes('PRIVATE_CANARY'));await rr.close();
});
test('expected-run ledger rejects coordinated fixture-to-real, reply and timing forgery; clears whole contaminated batch',async()=>{
 const proto=InMemorySpanExporter.prototype,original=proto.getFinishedSpans;
 const mutations=[
  s=>{const d=s.find(x=>x.name==='decision'&&x.attributes.mode==='adapter'),i=s.find(x=>x.name==='invocation');d.attributes.modelUsed=true;i.attributes.modelUsed=true;i.attributes.provider='ollama_loopback'},
  s=>{for(const t of s.filter(x=>x.name==='transition'))t.attributes.reply='respectful'},
  s=>{const root=s.find(x=>x.name==='replay'),child=s.find(x=>x.name==='decision');child.startTime=[root.startTime[0]-1,root.startTime[1]]},
  s=>{const child=s.find(x=>x.name==='transition');child.events[0].time=[child.endTime[0]+1,child.endTime[1]]},
  s=>{const root=s.find(x=>x.name==='replay');root.attributes.institution='paid';for(const t of s.filter(x=>x.name==='transition')){t.attributes.backup=3;t.attributes.unmet=0}}
 ];
 for(const mutate of mutations){
  const {adapter}=fixture(),r=new Runner(adapter);await r.run(start,'pushback',consent);
  proto.getFinishedSpans=function(){const s=original.call(this);mutate(s);return s};
  try{await assert.rejects(r.export(),/^Error: internal_error$/)}finally{proto.getFinishedSpans=original}
  assert.equal((await r.export()).spans.length,0);
  await r.run(start,'respectful',{...consent,allowLocalModel:false});assert.equal((await r.export()).spans.length,5);
  r.clear();assert.equal((await r.export()).spans.length,0);await r.close();
 }
});
