'use strict';
// Contributor runner: fixture-only; no real network or model.
const {performance}=require('node:perf_hooks');
const check=x=>{if(!x)throw Error('invalid_integrated_fixture')};
const {MODELS,FIXTURE_DIGEST,makeSyntheticHttpFixture,createFixtureAdapter,fixtureAttempt,reply}=require('./fixture-transport.cjs');
const {baseline}=require('../society/engine.cjs');
const {canonical}=require('./replay.cjs');
const {createSequentialPolicy,DAYS,statuses,digest}=require('./sequential-policy.cjs');
const {ROOT_CONTEXT,trace,SpanStatusCode}=require('@opentelemetry/api');
const {TracerProvider,AlwaysOnSampler,SimpleSpanProcessor,InMemorySpanExporter}=require('@opentelemetry/sdk-trace');
const {resourceFromAttributes}=require('@opentelemetry/resources');
const SCENARIOS=Object.freeze(['matching','invalid','denied','budget','hung','late','pin']);
const RESOURCE={'service.name':'life-study-integrated-fixture','service.version':'0.1.0'};
const bool=v=>typeof v==='boolean';
const ID=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
function setup(scenario){
 check(SCENARIOS.includes(scenario));
 const model=MODELS[0],plan=['apply','community','community'].map(a=>fixtureAttempt(model,a));
 const conf={model,expectedDigest:FIXTURE_DIGEST,timeoutMs:20,attemptBudget:scenario==='budget'?1:3};
 const consent={allowLocalModel:scenario!=='denied',cloudDisabledConfirmed:true};
 if(scenario==='invalid')plan[1].chat=reply(JSON.stringify({model,done:true,done_reason:'stop',message:{role:'assistant',content:'{"action":"community","rationale":"PRIVATE_CANARY"}'}}));
 if(scenario==='hung'||scenario==='late')plan[1].chat={...plan[1].chat,kind:scenario==='hung'?'hang':'late'};
 if(scenario==='pin')plan[1].postflight=reply(JSON.stringify({models:[]}));
 return {conf,consent,plan};
}
function attrs(row){return {'life_study.day':row.day,'life_study.observation.digest':row.observationDigest,'life_study.source':row.source,'life_study.attempted':row.attempted,'life_study.validated':row.validated,'life_study.error':row.status}}
function project(spans){
 return spans.map(s=>{
  check(s.events.length===0&&s.links.length===0&&s.status.code===SpanStatusCode.OK&&!s.status.message&&digest(s.resource.attributes)===digest(RESOURCE));
  const c=s.spanContext(),p=s.parentSpanContext;
  check(ID(c.traceId,32)&&ID(c.spanId,16)&&(!p||p.traceId===c.traceId&&ID(p.spanId,16)));
  return {name:s.name,traceId:c.traceId,spanId:c.spanId,parentSpanId:p?.spanId??null,attributes:{...s.attributes}};
 });
}
function verifyTrace(receipt,spans){
 try{
  receipt=JSON.parse(canonical(receipt));spans=JSON.parse(canonical(spans));
  const r=receipt.record;check(receipt.digest===digest(r)&&r.schema==='life-study-integrated-fixture-v1'&&Array.isArray(r.turns)&&r.turns.length===30);
  // Derive the expected attempt count from the verified turn rows, not an
  // attacker-adjustable aggregate that could leave extra spans unaccounted for.
  const attemptedTurns=r.turns.filter(row=>row.attempted===true).length;
  check(r.attemptedCalls===attemptedTurns&&attemptedTurns<=DAYS.length);
  check(Array.isArray(spans)&&spans.length===31+r.attemptedCalls&&new Set(spans.map(s=>s.spanId)).size===spans.length);
  const roots=spans.filter(s=>s.name==='society.fixture_run');check(roots.length===1);const root=roots[0];
  check(root.parentSpanId===null&&digest(root.attributes)===digest({'life_study.source':'integrated_fixture'}));
  for(const s of spans)check(Object.keys(s).length===5&&['name','traceId','spanId','parentSpanId','attributes'].every(k=>Object.hasOwn(s,k))&&s.traceId===root.traceId&&ID(s.traceId,32)&&ID(s.spanId,16));
  for(let i=0;i<30;i++){
   const row=r.turns[i];check(row.day===i+1&&statuses.includes(row.status)&&bool(row.attempted)&&bool(row.validated));
   const turn=spans.filter(s=>s.name==='society.turn'&&s.attributes['life_study.day']===row.day);check(turn.length===1&&turn[0].parentSpanId===root.spanId&&digest(turn[0].attributes)===digest(attrs(row)));
   const attempts=spans.filter(s=>s.name==='society.fixture_attempt'&&s.parentSpanId===turn[0].spanId);
   check(attempts.length===Number(row.attempted));
   if(row.attempted){const a=attempts[0].attributes,l=a['life_study.latency_ms'];check(Number.isSafeInteger(l)&&l>=0&&l<=60000&&digest(a)===digest({...attrs(row),'life_study.latency_ms':l}));}
  }
  return true;
 }catch{return false}
}
async function run(scenario='matching'){
 const {conf,consent,plan}=setup(scenario),f=makeSyntheticHttpFixture(plan),adapter=createFixtureAdapter(conf,f);
 const exporter=new InMemorySpanExporter(),provider=new TracerProvider({resource:resourceFromAttributes(RESOURCE),sampler:new AlwaysOnSampler(),spanProcessors:[new SimpleSpanProcessor({exporter})]});
 const tracer=provider.getTracer('life-study-integrated-fixture','0.1.0');
 const root=tracer.startSpan('society.fixture_run',{attributes:{'life_study.source':'integrated_fixture'}},ROOT_CONTEXT),rootCtx=trace.setSpan(ROOT_CONTEXT,root);
 const sequential=createSequentialPolicy();let timeoutLatched=false;
 const finish=s=>{s.setStatus({code:SpanStatusCode.OK});s.end()};
 try{
  for(let day=1;day<=30;day++){
   const packet=sequential.packet(),obs=packet.observation,baselineAction=baseline(obs);
   const turn=tracer.startSpan('society.turn',{},rootCtx);
   let row={day,observationDigest:digest(obs),action:baselineAction,source:'scripted_baseline',status:'scripted',attempted:false,validated:false};
   if(DAYS.includes(day)){
    row.source='scripted_baseline_fallback';
    if(timeoutLatched)row.status='timeout_latched';
    else {
     // The adapter owns the reservation and hard busy gate; a timed-out run
     // additionally latches all later candidate days off, even after settlement.
     const eligible=consent.allowLocalModel&&consent.cloudDisabledConfirmed&&!adapter.stats().busy&&adapter.stats().attemptedDecisions<conf.attemptBudget;
     const attempt=eligible?tracer.startSpan('society.fixture_attempt',{},trace.setSpan(rootCtx,turn)):null;
     const start=performance.now(),result=await adapter.choose(obs,consent);
     check(result.actualModelUsed===false&&result.providerApiCalls===0&&result.fixtureIdentityAuthenticated===false&&result.attempted===eligible);
     check(statuses.includes(result.status)&&result.fixtureResponseValidated===(result.status==='ok'));
     row={...row,status:result.status,attempted:result.attempted,validated:result.fixtureResponseValidated,source:result.source,action:result.action};
     if(result.status==='timeout')timeoutLatched=true;
     if(attempt){attempt.setAttributes({...attrs(row),'life_study.latency_ms':Math.min(60000,Math.max(0,Math.ceil(performance.now()-start)))});finish(attempt)}
    }
   }
   sequential.step(row);
   turn.setAttributes(attrs(row));finish(turn);
  }
  const trajectory=sequential.finish(),{turns}=trajectory;
  const attemptedCalls=turns.filter(r=>r.attempted).length,validatedCalls=turns.filter(r=>r.validated).length;
  const stats=adapter.stats(),fixtureStats=f.stats();
  check(attemptedCalls===stats.attemptedDecisions&&attemptedCalls===fixtureStats.attempts&&attemptedCalls<=conf.attemptBudget&&fixtureStats.maxActive<=1);
  const record={schema:'life-study-integrated-fixture-v1',scenario,fictional:true,provenance:'synthetic_fixture_not_model_inference',actualAISelectedActions:0,providerCalls:0,actualAtlasCalls:0,configuration:conf,consent,fixturePlanDigest:digest(plan),attemptedCalls,validatedCalls,fixtureRequests:fixtureStats.httpRequests,maxInFlight:fixtureStats.maxActive,timeoutLatched,...trajectory};
  const receipt={record,digest:digest(record)};
  finish(root);await provider.forceFlush();const spans=project(exporter.getFinishedSpans());check(verifyTrace(receipt,spans));
  return {receipt,spans};
 }finally{exporter.reset();await provider.shutdown()}
}
async function verifyReceipt(serialized,scenario){
 try{check(typeof serialized==='string'&&Buffer.byteLength(serialized)<=512000);return serialized===JSON.stringify((await run(scenario)).receipt,null,2)+'\n'}catch{return false}
}
if(require.main===module)run(process.argv[2]??'matching').then(r=>process.stdout.write(JSON.stringify(r,null,2)+'\n')).catch(()=>{process.stderr.write('integrated_fixture_failed\n');process.exitCode=1});
module.exports={SCENARIOS,run,verifyReceipt,verifyTrace};
