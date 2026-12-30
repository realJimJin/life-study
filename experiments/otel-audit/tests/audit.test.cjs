'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const { LocalAudit, normalize, calculate, makeProviderRequest, validateProviderResult, SCHEMA, ACTIONS }=require('../audit.cjs');
const c={scenario:SCHEMA,freeDays:1,requestCount:4,hoursPerRequest:2,institution:'rotation',reaction:'resistant'};
const spans=exported=>exported.resourceSpans[0].scopeSpans[0].spans;
const attrs=span=>Object.fromEntries(span.attributes.map(x=>[x.key,Object.values(x.value)[0]]));
test('actual SDK spans form one root and two child spans; no GenAI claim',async()=>{
 const a=new LocalAudit();const r=a.replay(c);
 assert.equal(r.choice.source,'deterministic_policy');assert.equal(r.choice.action,'offer_one');assert.deepEqual(r.outcome,{accepted:1,other:2,uncovered:1,hours:2,outside:0,autonomy:'offers_stated_limit',relationship:'imagined_pushback'});
 const s=spans(await a.export()),root=s.find(x=>x.name==='life_study.replay'),decision=s.find(x=>x.name==='life_study.decision'),transition=s.find(x=>x.name==='life_study.transition');
 assert.equal(s.length,3);assert.match(root.traceId,/^[0-9a-f]{32}$/);assert.match(root.spanId,/^[0-9a-f]{16}$/);assert.equal(root.parentSpanId,undefined);
 for(const child of [decision,transition]){assert.equal(child.parentSpanId,root.spanId);assert.equal(child.traceId,root.traceId);assert.equal(child.status.code,1);assert(BigInt(child.endTimeUnixNano)>=BigInt(child.startTimeUnixNano))}
 assert.equal(attrs(decision)['life_study.model.used'],false);assert.equal(attrs(transition)['life_study.transition.real_world'],false);
 assert.equal(attrs(transition)['life_study.transition.uncovered'],'1');assert.match(attrs(decision)['life_study.rationale.public'],/free Saturday exists/);
 assert.equal(decision.events[0].name,'decision.selected');assert.equal(transition.events[0].name,'transition.simulated');
 assert(!JSON.stringify(s).includes('gen_ai.')); await a.close();
});
test('user move and zero-availability fallback separately attributed',async()=>{
 const a=new LocalAudit();
 assert.equal(a.replay({...c,action:'accept_all'}).choice.source,'manual_selection');
 assert.equal(a.replay({...c,freeDays:0}).choice.action,'decline_recurring');
 const s=spans(await a.export());const d=s.filter(x=>x.name==='life_study.decision');assert.equal(attrs(d[0])['life_study.decision.source'],'manual_selection');assert.equal(attrs(d[1])['life_study.rationale.code'],'no_availability');assert.notEqual(d[0].traceId,d[1].traceId);await a.close();
});
test('invalid/raw arbitrary data is rejected, error span leaks no raw values',async()=>{
 const a=new LocalAudit(),privateValue='PRIVATE_EMAIL@example.invalid';
 assert.throws(()=>a.replay({...c,rawText:privateValue}),/invalid_input_shape/);
 assert.throws(()=>a.replay({...c,scenario:privateValue}),/unknown_scenario/);
 assert.throws(()=>a.replay({...c,action:privateValue}),/unknown_action/);
 assert.throws(()=>a.replay({...c,freeDays:999}),/invalid_constraint/);
 const exported=await a.export(),s=spans(exported);assert.equal(s.length,4);assert(s.every(x=>x.status.code===2));
 const json=JSON.stringify(exported);assert(!json.includes(privateValue));assert(!json.includes('rawText'));assert(!json.includes('exception'));assert(!json.includes('stack'));await a.close();
});
test('future provider contract allowlists all fields and does not invoke provider',()=>{
 const request=makeProviderRequest(c);assert.deepEqual(request.candidateActions,ACTIONS);assert(Object.isFrozen(request));
 assert.deepEqual(validateProviderResult({actionCode:'offer_one',rationaleCode:'within_availability'}),{actionCode:'offer_one',rationaleCode:'within_availability'});
 assert.throws(()=>validateProviderResult({actionCode:'offer_one',rationaleCode:'free text'}),/unknown_rationale/);
 assert.throws(()=>validateProviderResult({actionCode:'offer_one',rationaleCode:'within_availability',reasoning:'secret'}),/invalid_provider_shape/);
});
test('bounded memory, clear, and close never leave partial trace',async()=>{
 const a=new LocalAudit({capacity:1});a.replay(c);assert.equal(spans(await a.export()).length,3);a.replay(c);assert.equal(spans(await a.export()).length,3);a.clear();assert.equal(spans(await a.export()).length,0);await a.close();assert.throws(()=>a.replay(c),/audit_closed/);
});
test('all allowable inputs conserve requests; model calculations are deterministic',()=>{
 let n=0;for(let freeDays=0;freeDays<=5;freeDays++)for(let requestCount=1;requestCount<=5;requestCount++)for(let hoursPerRequest=1;hoursPerRequest<=10;hoursPerRequest++)for(const institution of ['none','rotation','paid'])for(const reaction of ['supportive','resistant'])for(const action of ACTIONS){
 const input=normalize({...c,freeDays,requestCount,hoursPerRequest,institution,reaction,action});const o=calculate(input,action);assert.equal(o.accepted+o.other+o.uncovered,requestCount);assert.equal(o.hours,o.accepted*hoursPerRequest);assert(o.accepted>=0&&o.other>=0&&o.uncovered>=0);n++;
 }assert.equal(n,5400)
});
test('no network during configure/replay/export after import even with OTLP endpoint set',async()=>{
 const http=require('node:http'),https=require('node:https'),net=require('node:net');
 const orig={fetch:global.fetch,hr:http.request,hs:https.request,hg:http.get,hsg:https.get,connect:net.connect,create:net.createConnection};
 let attempts=0;const deny=()=>{attempts++;throw new Error('NETWORK_FORBIDDEN')};
 const old=process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
 process.env.OTEL_EXPORTER_OTLP_ENDPOINT='https://example.invalid/v1/traces';
 global.fetch=deny;http.request=deny;http.get=deny;https.request=deny;https.get=deny;net.connect=deny;net.createConnection=deny;
 try{const a=new LocalAudit();a.replay(c);await a.export();await a.close();assert.equal(attempts,0)}finally{if(old===undefined)delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;else process.env.OTEL_EXPORTER_OTLP_ENDPOINT=old;Object.assign(http,{request:orig.hr,get:orig.hg});Object.assign(https,{request:orig.hs,get:orig.hsg});Object.assign(net,{connect:orig.connect,createConnection:orig.create});global.fetch=orig.fetch}
});

test('private internals cannot be used to inject or retain spans',async()=>{
 const a=new LocalAudit({capacity:1});const privateValue='PRIVATE_VALUE_CANARY';
 for(const k of ['tracer','provider','exporter','runs','capacity','closed']){
  assert.equal(a[k],undefined); a[k]=privateValue;
 }
 a.replay(c);const previous=spans(await a.export())[0].traceId;a.replay(c);
 const current=spans(await a.export());assert.equal(current.length,3);assert(current.every(s=>s.traceId!==previous));assert(!JSON.stringify(current).includes(privateValue));
 await a.close();assert.equal(spans(await a.export()).length,0);
});
test('input and provider contracts reject accessors, nonenumerable fields, symbols and proxies without invoking getters',async()=>{
 const a=new LocalAudit(),privateValue='PRIVATE_META_CANARY';let invoked=0;
 const getter=()=>{invoked++;return privateValue};
 const variants=(base,key)=>[
  Object.defineProperty({...base},key,{get:getter,enumerable:true}),
  Object.defineProperty({...base},'secret',{value:privateValue,enumerable:false}),
  {...base,[Symbol(privateValue)]:privateValue},
  new Proxy(base,{ownKeys:getter})
 ];
 for(const value of variants(c,'scenario'))assert.throws(()=>a.replay(value),/invalid_input_shape/);
 for(const value of variants({actionCode:'offer_one',rationaleCode:'within_availability'},'actionCode'))assert.throws(()=>validateProviderResult(value),/invalid_provider_shape/);
 assert.throws(()=>new LocalAudit(Object.defineProperty({},'capacity',{get:getter,enumerable:true})),/invalid_options/);
 assert.equal(invoked,0);const output=await a.export();assert(!JSON.stringify(output).includes(privateValue));assert(spans(output).every(s=>attrs(s)['life_study.error.code']==='invalid_input_shape'));await a.close();
});
test('export fails closed if SDK spans are contaminated with arbitrary metadata or invalid event/name/value',async()=>{
 const {InMemorySpanExporter}=require('@opentelemetry/sdk-trace');
 const proto=InMemorySpanExporter.prototype,original=proto.getFinishedSpans;
 const privateValue='PRIVATE_EXPORT_CANARY'; const mutations=[
  s=>s.attributes['life_study.meta']=privateValue,
  s=>s.attributes['life_study.decision.action']=privateValue,
  s=>s.name=privateValue,
  s=>s.events[0].name=privateValue,
  s=>s.events[0].attributes['life_study.meta']=privateValue,
  s=>Object.defineProperty(s.attributes,'life_study.decision.action',{get(){throw new Error(privateValue)},enumerable:true}),
  s=>s.attributes[Symbol(privateValue)]=privateValue,
  s=>s.spanContext=()=>({traceId:privateValue,spanId:'123456789abcdef0'}),
  s=>s.spanContext=()=>({traceId:'0'.repeat(32),spanId:'123456789abcdef0'}),
  s=>s.parentSpanContext={...s.parentSpanContext,spanId:privateValue},
  s=>s.parentSpanContext={...s.parentSpanContext,spanId:'f'.repeat(16)},
  s=>s.parentSpanContext={...s.parentSpanContext,traceId:'f'.repeat(32)},
  s=>s.parentSpanContext=undefined,
  s=>s.kind=2
 ];
 for(const mutate of mutations){
  const a=new LocalAudit();a.replay(c);
  proto.getFinishedSpans=function(){const list=original.call(this);mutate(list.find(s=>s.name==='life_study.decision'));return list};
  try{await assert.rejects(a.export(),/^AuditInputError: internal_error$/)}finally{proto.getFinishedSpans=original;await a.close()}
 }
});
