'use strict';
const {createHash}=require('node:crypto');
const {types}=require('node:util');
const {ROOT_CONTEXT,trace,SpanStatusCode}=require('@opentelemetry/api');
const {TracerProvider,AlwaysOnSampler,SimpleSpanProcessor,InMemorySpanExporter}=require('@opentelemetry/sdk-trace');
const {resourceFromAttributes}=require('@opentelemetry/resources');
const {World,defaults,baseline,replay,ACTIONS}=require('../society/engine.cjs');
const SCHEMA='synthetic-spatial-replay-v1', DAY=10;
const RESOURCE={'service.name':'life-study-spatial-replay','service.version':'0.1.0'};
const check=x=>{if(!x)throw new Error('invalid_spatial_replay')};
// Inputs are JSON-like own data only: do not invoke getters, proxies or toJSON.
const MAX_EVIDENCE_BYTES=512000;
function canonical(value){
 // Bound adversarial graphs before serialization; each primitive/key is charged
 // against one shared budget. Cycles and unusually deep trees fail closed.
 let budget=MAX_EVIDENCE_BYTES,nodes=0;
 const charge=n=>{budget-=n;check(budget>=0)};
 function walk(x,depth){
  check(depth<=32&&++nodes<=50000);
  if(x===null||typeof x==='boolean'||typeof x==='string'){
   if(typeof x==='string')check(x.length<=budget);
   const out=JSON.stringify(x);charge(Buffer.byteLength(out));return out;
  }
  if(typeof x==='number'){check(Number.isFinite(x));const out=JSON.stringify(x);charge(out.length);return out}
  check(x!==null&&typeof x==='object'&&!types.isProxy(x));
  if(Array.isArray(x)){
   check(Object.getPrototypeOf(x)===Array.prototype&&x.length<=1000&&Reflect.ownKeys(x).length===x.length+1);
   charge(x.length+2);
   return '['+Array.from({length:x.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(x,String(i));check(d&&d.enumerable&&Object.hasOwn(d,'value'));return walk(d.value,depth+1)}).join(',')+']';
  }
  check([Object.prototype,null].includes(Object.getPrototypeOf(x)));
  const keys=Reflect.ownKeys(x);check(keys.length<=1000&&keys.every(k=>typeof k==='string'));charge(keys.length*2+2);
  return '{'+keys.sort().map(k=>{const d=Object.getOwnPropertyDescriptor(x,k);check(d.enumerable&&Object.hasOwn(d,'value')&&k.length<=budget);const key=JSON.stringify(k);charge(Buffer.byteLength(key));return key+':'+walk(d.value,depth+1)}).join(',')+'}';
 }
 return walk(value,0);
}
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>sha(canonical(x));
function spatialCheckpoint(){
 // Only the existing offline mock and procedural renderer are used, never the live transport.
 const {render}=require('../atlas-mock/render.cjs');
 const fixture=require('../atlas-mock/fixture-manifest.json');
 const {MockAtlasAdapter,makeFixtureQuote,makeBody,REQUEST_HASH}=require('../atlas-mock/adapter.cjs');
 const r=render();
 check(digest(r.manifest)===digest(fixture));
 check(sha(r.rgbPng)===fixture.rgbSha256&&sha(r.depthPng)===fixture.depthSha256);
 const mock=new MockAtlasAdapter('pending_success',{rgbPng:r.rgbPng,depthPng:r.depthPng});
 const result=mock.execute({enabled:true,quote:makeFixtureQuote(700),approvedQuoteCredits:700,hardCeilingCredits:700,nowMs:0});
 const stats=mock.stats();
 check(result.status==='success'&&result.fixture===true&&result.realAtlasCalled===false&&result.chargedCredits===0&&stats.postCount===1&&stats.pollCount===1);
 return {day:DAY,source:'procedural_rgbd_input',mockContract:'atlasGenerate',mockStatus:'success',actualAtlasOutput:false,actualAtlasCalled:false,chargedCredits:0,retention:result.retention,
  camera:r.manifest.camera,targetCamera:makeBody().targetCameras[0],rgbSha256:fixture.rgbSha256,depthSha256:fixture.depthSha256,requestHash:REQUEST_HASH};
}
function makeEvidence(rendered){
 check(typeof rendered==='boolean');
 const world=new World(defaults()), actions=[];
 // Policy only receives the engine's public observation; spatial checkpoint after the run.
 for(let day=1;day<=30;day++){const o=world.observe();check(o.day===day&&!o.done);const a=baseline(o);actions.push(a);world.step(a)}
 const report=world.report();check(digest(replay(defaults(),actions))===digest(report));
 const checkpoint=rendered?spatialCheckpoint():null;
 const record={schema:SCHEMA,fictional:true,policy:'scripted_baseline',config:defaults(),actions,report,checkpoint,
  checkpointStateDigest:checkpoint?digest(report.history[DAY-1].after):null};
 return {record,digest:digest(record)};
}
// Canonical evidence is regenerated from the fixed scenario, not trusted from caller.
// A digest alone is not a signature; replay checks exact semantics and expected fixture.
function verifyEvidence(evidence){
 try{
  // Bound parsing: callers give serialized JSON, not arbitrary object graphs.
  check(typeof evidence==='string'&&Buffer.byteLength(evidence)<=MAX_EVIDENCE_BYTES);
  const e=JSON.parse(evidence);
  check(e&&typeof e==='object'&&e.record&&Object.hasOwn(e.record,'checkpoint'));
  const expected=makeEvidence(e.record.checkpoint!==null);
  check(canonical(e)===canonical(expected));
  return true;
 }catch{return false}
}
const attrs={
 'life_study.schema':v=>v===SCHEMA,'life_study.fictional':v=>v===true,
 'life_study.day':v=>Number.isInteger(v)&&v>=1&&v<=30,
 'life_study.action':v=>ACTIONS.includes(v),'life_study.render.source':v=>v==='procedural_rgbd_input',
 'life_study.render.status':v=>v==='mock_success','life_study.render.retention':v=>v==='mock_reference_not_durable',
 'life_study.render.actual_atlas':v=>v===false
};
const specs={
 'society.replay':['life_study.schema','life_study.fictional'],
 'society.turn':['life_study.day','life_study.action'],
 'spatial.checkpoint':['life_study.day','life_study.render.source','life_study.render.status','life_study.render.retention','life_study.render.actual_atlas']
};
const validTraceId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)&&v!=='0'.repeat(32);
const validSpanId=v=>typeof v==='string'&&/^[a-f0-9]{16}$/.test(v)&&v!=='0'.repeat(16);
function projectTrace(spans,rendered){
 check(Array.isArray(spans)&&spans.length===(rendered?32:31));
 return spans.map(s=>{
  const keys=specs[s.name];
  check(keys&&Object.keys(s.attributes).length===keys.length&&keys.every(k=>Object.hasOwn(s.attributes,k)&&attrs[k](s.attributes[k]))&&s.events.length===0&&s.links.length===0&&s.status.code===SpanStatusCode.OK&&!s.status.message);
  check(digest(s.resource.attributes)===digest(RESOURCE));
  const context=s.spanContext(),parent=s.parentSpanContext;
  check(validTraceId(context.traceId)&&validSpanId(context.spanId)&&(!parent||parent.traceId===context.traceId&&validSpanId(parent.spanId)));
  return {name:s.name,traceId:context.traceId,spanId:context.spanId,parentSpanId:parent?.spanId??null,attributes:{...s.attributes}};
 });
}
function verifyLineage(evidence,spans){
 try{
  // Reject accessors, proxies, custom prototypes and oversized/deep data before
  // any field access or JSON.stringify on untrusted objects.
  const serialized=canonical(evidence),serializedSpans=canonical(spans);
  evidence=JSON.parse(serialized);spans=JSON.parse(serializedSpans);
  check(verifyEvidence(serialized));
  const record=evidence.record,rendered=record.checkpoint!==null;
  check(Array.isArray(spans)&&spans.length===(rendered?32:31));
  const root=spans.find(s=>s.name==='society.replay');
  check(root&&root.parentSpanId===null&&spans.filter(s=>s.name==='society.replay').length===1);
  check(new Set(spans.map(s=>s.spanId)).size===spans.length);
  for(const s of spans){
   check(s&&Object.keys(s).length===5&&Object.keys(s).every(k=>['name','traceId','spanId','parentSpanId','attributes'].includes(k)));
   const keys=specs[s.name];check(keys&&Object.keys(s.attributes).length===keys.length&&keys.every(k=>Object.hasOwn(s.attributes,k)&&attrs[k](s.attributes[k])));
   check(validTraceId(s.traceId)&&validSpanId(s.spanId)&&s.traceId===root.traceId&&(s.parentSpanId===null||validSpanId(s.parentSpanId)));
  }
  const turns=spans.filter(s=>s.name==='society.turn');
  check(turns.length===30);
  for(let d=1;d<=30;d++){const rows=turns.filter(s=>s.attributes['life_study.day']===d);check(rows.length===1&&rows[0].parentSpanId===root.spanId&&rows[0].attributes['life_study.action']===record.actions[d-1])}
  const spatial=spans.filter(s=>s.name==='spatial.checkpoint');
  check(spatial.length===(rendered?1:0));
  if(rendered)check(spatial[0].attributes['life_study.day']===DAY&&spatial[0].parentSpanId===turns.find(s=>s.attributes['life_study.day']===DAY).spanId);
  return true;
 }catch{return false}
}
async function run(rendered=true){
 check(typeof rendered==='boolean');
 const exporter=new InMemorySpanExporter();
 const provider=new TracerProvider({resource:resourceFromAttributes(RESOURCE),sampler:new AlwaysOnSampler(),spanProcessors:[new SimpleSpanProcessor({exporter})]});
 const tracer=provider.getTracer('life-study-spatial-replay','0.1.0');
 const start=(name,attributes,parent=ROOT_CONTEXT)=>tracer.startSpan(name,{attributes},parent);
 const end=s=>{s.setStatus({code:SpanStatusCode.OK});s.end()};
 try{
  // Evidence generated entirely before emitting replay spans. These are explicitly replay
  // observations, not timing/latency claims for the underlying policy or renderer.
  const evidence=makeEvidence(rendered);
  const root=start('society.replay',{'life_study.schema':SCHEMA,'life_study.fictional':true});
  const rootContext=trace.setSpan(ROOT_CONTEXT,root);
  for(let d=1;d<=30;d++){
   const turn=start('society.turn',{'life_study.day':d,'life_study.action':evidence.record.actions[d-1]},rootContext);
   if(rendered&&d===DAY){end(start('spatial.checkpoint',{'life_study.day':d,'life_study.render.source':'procedural_rgbd_input','life_study.render.status':'mock_success','life_study.render.retention':'mock_reference_not_durable','life_study.render.actual_atlas':false},trace.setSpan(rootContext,turn)))}
   end(turn);
  }
  end(root);await provider.forceFlush();
  const spans=projectTrace(exporter.getFinishedSpans(),rendered);
  check(verifyLineage(evidence,spans));
  return {evidence,spans};
 }finally{exporter.reset();await provider.shutdown()}
}
if(require.main===module)run().then(r=>process.stdout.write(JSON.stringify(r,null,2)+'\n')).catch(()=>{process.stderr.write('spatial_replay_failed\n');process.exitCode=1});
module.exports={run,verifyEvidence,verifyLineage,canonical};
