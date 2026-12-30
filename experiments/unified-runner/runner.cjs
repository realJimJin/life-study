'use strict';
const {trace,ROOT_CONTEXT,SpanKind,SpanStatusCode}=require('@opentelemetry/api');
const {TracerProvider,AlwaysOnSampler,SimpleSpanProcessor,InMemorySpanExporter}=require('@opentelemetry/sdk-trace');
const {resourceFromAttributes}=require('@opentelemetry/resources');
const {types}=require('node:util');
const world=require('../world-contract/world.cjs');
const {chooseTrusted}=require('../local-ollama/ollama.cjs');
const VERSION='0.4.0',RESOURCE=Object.freeze({'service.name':'life-study-unified','service.version':VERSION});
const ACTIONS=Object.freeze({accept_all:'A',offer_one:'B',decline_recurring:'C'});
const R=['within_availability','no_availability','coverage_priority','autonomy_priority'];
const P=['transport_fixture','ollama_loopback'];
const S=['ok','not_opted_in','local_only_not_confirmed','busy','timeout','model_not_installed_or_mismatch','invalid_request','invalid_response','transport_error','invalid_adapter_report'];
const SKIP=S.slice(1,4), ERR=['invalid_start','invalid_reply','invalid_consent','internal_error'];
const fail=(code='internal_error')=>{throw new Error(code)};
const check=(p,code)=>{if(!p)fail(code)};
function isDataObject(o){return o!==null&&typeof o==='object'&&!types.isProxy(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o))}
function data(o,keys){
 check(isDataObject(o));
 const ks=Reflect.ownKeys(o);check(ks.length===keys.length&&ks.every(k=>typeof k==='string'&&keys.includes(k)));
 const x=Object.create(null);
 for(const k of keys){const d=Object.getOwnPropertyDescriptor(o,k);check(d&&d.enumerable&&Object.hasOwn(d,'value'));x[k]=d.value}return x;
}
function choiceReport(raw,obs,consent){
 check(isDataObject(raw));
 const d=Object.getOwnPropertyDescriptor(raw,'status');check(d&&Object.hasOwn(d,'value')&&S.slice(0,-1).includes(d.value));
 const ok=d.value==='ok',r=data(raw,['status','provenance','rationaleIsSelfReport',...(ok?['choice']:[])]);
 const p=data(r.provenance,['providerCode','modelCode','modelDigest','preflightPassed','requestAttempted','modelResponseValidated','modelUsed']);
 check(r.rationaleIsSelfReport===true&&P.includes(p.providerCode)&&['llama3.2:3b','qwen2.5:3b'].includes(p.modelCode));
 check(typeof p.modelDigest==='string'&&/^[0-9a-f]{64}$/.test(p.modelDigest)&&/[1-9a-f]/.test(p.modelDigest));
 check([p.preflightPassed,p.requestAttempted,p.modelResponseValidated,p.modelUsed].every(v=>typeof v==='boolean'));
 const used=ok&&p.providerCode==='ollama_loopback';
 check(p.modelUsed===used&&p.modelResponseValidated===used&&(!p.requestAttempted||p.preflightPassed)&&(!ok||(p.preflightPassed&&p.requestAttempted)));
 check(!SKIP.includes(r.status)||(!p.preflightPassed&&!p.requestAttempted));
 if(!consent.allowLocalModel||!consent.cloudDisabledConfirmed)check(!ok&&!p.preflightPassed&&!p.requestAttempted);
 if(!consent.allowLocalModel)check(r.status==='not_opted_in');
 else if(!consent.cloudDisabledConfirmed)check(r.status==='local_only_not_confirmed');
 const out={status:r.status,provider:p.providerCode,modelUsed:used,preflight:p.preflightPassed,attempted:p.requestAttempted};
 if(ok){const c=data(r.choice,['actionCode','rationaleCode']);check(typeof c.actionCode==='string'&&Object.hasOwn(ACTIONS,c.actionCode)&&R.includes(c.rationaleCode));const move=ACTIONS[c.actionCode],rationale=c.rationaleCode;check(rationale!=='within_availability'||(move==='B'&&obs.available>0));check(rationale!=='no_availability'||(move==='C'&&obs.available===0));out.choice={move,rationale}}
 return out;
}
const en=(...v)=>x=>v.includes(x),num=(min,max)=>x=>Number.isSafeInteger(x)&&x>=min&&x<=max,bool=x=>typeof x==='boolean';
const ROOT={schema:en('fictional-world-v1'),fictional:en(true),requests:num(1,5),available:num(0,5),hoursPerRequest:num(1,10),institution:en('none','rotation','paid')};
const BAD={schema:en('fictional-world-v1'),fictional:en(true),error:en(...ERR)};
const BRANCH={mode:en('baseline','adapter'),status:en(...S),modelUsed:bool};
const CHOICE={move:en('A','B','C'),rationale:en(...R)};
const INV={status:en(...S.slice(0,-1)),provider:en(...P),modelUsed:bool,preflight:bool,attempted:bool};
const OUT={promised:num(0,5),delivered:num(0,5),backup:num(0,5),unmet:num(0,5),timePromised:num(0,50),timeDelivered:num(0,50),overcommit:num(0,5),availableRemaining:num(0,5),reply:en('respectful','pushback'),realWorld:en(false)};
function safeAttrs(a,spec){const x=data(a,Object.keys(spec));for(const k of Object.keys(spec))check(spec[k](x[k]));return Object.fromEntries(Object.entries(x))}
const ns=x=>{check(Array.isArray(x)&&x.length===2&&x.every(Number.isSafeInteger)&&x[0]>=0&&x[1]>=0&&x[1]<1e9);return (BigInt(x[0])*1000000000n+BigInt(x[1])).toString()};
const goodId=(x,len)=>typeof x==='string'&&x.length===len&&/^[a-f0-9]+$/.test(x)&&/[^0]/.test(x);
function exportSpan(s){
 const c=s.spanContext(),a=s.attributes,name=s.name,success=s.status.code===SpanStatusCode.OK;
 check(s.kind===SpanKind.INTERNAL&&goodId(c.traceId,32)&&goodId(c.spanId,16)&&[SpanStatusCode.OK,SpanStatusCode.ERROR].includes(s.status.code)&&!s.status.message);
 let spec,eventSpec,eventName;
 if(name==='replay'){spec=success?ROOT:BAD;check(!s.parentSpanContext)}
 else{
  check(s.parentSpanContext&&goodId(s.parentSpanContext.spanId,16)&&s.parentSpanContext.traceId===c.traceId);
  check(isDataObject(a));
  const d=Object.getOwnPropertyDescriptor(a,'status');
  const branchStatus=d&&Object.hasOwn(d,'value')?d.value:undefined;
  if(name==='decision'){spec=branchStatus==='ok'?{...BRANCH,...CHOICE}:BRANCH;if(branchStatus==='ok'){eventName='selected';eventSpec={move:CHOICE.move}}}
  else if(name==='invocation'){spec=branchStatus==='invalid_adapter_report'?{status:en('invalid_adapter_report')}:INV}
  else if(name==='transition'){spec=OUT;eventName='simulated';eventSpec={realWorld:en(false)}}
  else fail();
 }
 const safe=safeAttrs(a,spec);check(s.events.length===Number(Boolean(eventName)));check(!s.links.length);
 const events=s.events.map(e=>{check(e.name===eventName);return {name:e.name,timeUnixNano:ns(e.time),attributes:safeAttrs(e.attributes||{},eventSpec)}});
 if(name==='decision'&&events.length)check(events[0].attributes.move===safe.move);
 if(name==='decision'||name==='invocation')check(success===(safe.status==='ok'||SKIP.includes(safe.status)));
 if(name==='transition')check(success);
 const startTimeUnixNano=ns(s.startTime),endTimeUnixNano=ns(s.endTime);
 check(BigInt(endTimeUnixNano)>=BigInt(startTimeUnixNano));
 return {name,traceId:c.traceId,spanId:c.spanId,...(s.parentSpanContext?{parentSpanId:s.parentSpanContext.spanId}:{}),status:s.status.code,startTimeUnixNano,endTimeUnixNano,attributes:safe,events};
}
function exportSpans(ss,ledger){
 const spans=ss.map(exportSpan),groups=new Map();
 check(spans.length===Array.from(ledger.values()).reduce((n,x)=>n+x.length,0));
 const durationOk=(child,parent)=>BigInt(child.startTimeUnixNano)>=BigInt(parent.startTimeUnixNano)&&BigInt(child.endTimeUnixNano)<=BigInt(parent.endTimeUnixNano);
 for(const actual of spans){
  const expected=ledger.get(actual.traceId)?.find(x=>x.spanId===actual.spanId);
  check(expected&&actual.name===expected.name&&actual.parentSpanId===expected.parentSpanId&&actual.status===expected.status);
  check(require('node:util').isDeepStrictEqual(actual.attributes,expected.attributes));
  check(require('node:util').isDeepStrictEqual(actual.events,expected.events));
  check(actual.startTimeUnixNano===expected.startTimeUnixNano&&actual.endTimeUnixNano===expected.endTimeUnixNano);
  check(actual.events.every(e=>BigInt(e.timeUnixNano)>=BigInt(actual.startTimeUnixNano)&&BigInt(e.timeUnixNano)<=BigInt(actual.endTimeUnixNano)));
 }
 for(const s of spans){if(!groups.has(s.traceId))groups.set(s.traceId,[]);groups.get(s.traceId).push(s)}
 for(const g of groups.values()){
  const rs=g.filter(s=>s.name==='replay'),kids=s=>g.filter(x=>x.parentSpanId===s.spanId);
  for(const child of g.filter(s=>s.parentSpanId!==undefined)){const parent=g.find(s=>s.spanId===child.parentSpanId);check(parent&&durationOk(child,parent));}
  check(rs.length===1&&new Set(g.map(s=>s.spanId)).size===g.length);
  const root=rs[0];if(root.status===SpanStatusCode.ERROR){check(g.length===1);continue}
  const ds=kids(root);check(ds.length===2&&ds.every(d=>d.name==='decision')&&new Set(ds.map(d=>d.attributes.mode)).size===2);
  const o=root.attributes, start={schemaVersion:1,synthetic:true,observation:{requests:o.requests,available:o.available,hoursPerRequest:o.hoursPerRequest},institution:o.institution};
  let reached=3,observedReply;for(const d of ds){
   const cs=kids(d),inv=cs.filter(s=>s.name==='invocation'),ts=cs.filter(s=>s.name==='transition'),model=d.attributes.mode==='adapter';
   check(inv.length===Number(model)&&ts.length===Number(d.attributes.status==='ok')&&cs.length===inv.length+ts.length);
   if(model){
    const v=inv[0].attributes;check(v.status===d.attributes.status&&(v.modelUsed??false)===d.attributes.modelUsed);
    if(v.status!=='invalid_adapter_report'){check(v.modelUsed===(v.status==='ok'&&v.provider==='ollama_loopback'));check(!v.attempted||v.preflight);check(v.status!=='ok'||v.attempted);check(!SKIP.includes(v.status)||(!v.preflight&&!v.attempted))}
   } else {
    check(d.attributes.status==='ok'&&!d.attributes.modelUsed);
    check(d.attributes.move===(o.available>0?'B':'C')&&d.attributes.rationale===(o.available>0?'within_availability':'no_availability'));
   }
   if(ts.length){
    const actual=ts[0].attributes;
    check(actual.realWorld===false);
    if(observedReply===undefined)observedReply=actual.reply;else check(observedReply===actual.reply);
    const expected=world.transitionFromStart(start,{move:d.attributes.move,reply:actual.reply});
    for(const key of Object.keys(expected))check(expected[key]===actual[key]);
    check(d.attributes.rationale!=='within_availability'||(d.attributes.move==='B'&&o.available>0));
    check(d.attributes.rationale!=='no_availability'||(d.attributes.move==='C'&&o.available===0));
   }
   check(cs.every(s=>kids(s).length===0));reached+=cs.length;
  }check(reached===g.length);
 }
 return spans;
}
const status=(span,ok)=>span.setStatus({code:ok?SpanStatusCode.OK:SpanStatusCode.ERROR});
class Runner{
 #sdk;#exporter;#tracer;#adapter;#capacity;#count=0;#busy=false;#closed=false;#ledger=new Map();
 constructor(adapter,capacity=16){check(Number.isInteger(capacity)&&capacity>=1&&capacity<=100);this.#adapter=adapter;this.#capacity=capacity;
  this.#exporter=new InMemorySpanExporter();this.#sdk=new TracerProvider({resource:resourceFromAttributes(RESOURCE),sampler:new AlwaysOnSampler(),spanProcessors:[new SimpleSpanProcessor({exporter:this.#exporter})]});this.#tracer=this.#sdk.getTracer('life-study.unified',VERSION);
 }
 async run(rawStart,rawReply,rawConsent){
  check(!this.#busy&&!this.#closed,'audit_unavailable');this.#busy=true;
  if(this.#count>=this.#capacity){this.#exporter.reset();this.#ledger.clear();this.#count=0}this.#count++;
  let root,invalidCode,evict=false;
  const records=new Map();
  // All spans/events use a single monotonic clock anchored once to wall epoch.
  // Independent SDK default clocks may differ by sub-millisecond clock rounding.
  const epoch=BigInt(Date.now())*1000000n,origin=process.hrtime.bigint();
  const now=()=>{const n=epoch+process.hrtime.bigint()-origin;return [Number(n/1000000000n),Number(n%1000000000n)]};

  const record=(span,name,parent,attrs={})=>{
   const c=span.spanContext(),parentId=parent?records.get(parent).spanId:undefined;
   check(goodId(c.traceId,32)&&goodId(c.spanId,16));
   records.set(span,{name,traceId:c.traceId,spanId:c.spanId,parentSpanId:parentId,attributes:{...attrs},events:[]});return span;
  };
  const attrs=(span,values)=>{Object.assign(records.get(span).attributes,values);span.setAttributes(values)};
  const mark=(span,ok)=>{records.get(span).status=ok?SpanStatusCode.OK:SpanStatusCode.ERROR;status(span,ok)};
  const event=(span,name,values)=>{const time=now();records.get(span).events.push(Object.freeze({name,timeUnixNano:ns(time),attributes:Object.freeze({...values})}));span.addEvent(name,values,time)};
  const end=span=>{span.end(now());const r=records.get(span);r.startTimeUnixNano=ns(span.startTime);r.endTimeUnixNano=ns(span.endTime)};

  try{
   const initial={schema:'fictional-world-v1',fictional:true};
   root=record(this.#tracer.startSpan('replay',{kind:SpanKind.INTERNAL,startTime:now(),attributes:initial},ROOT_CONTEXT),'replay',null,initial);
   const child=(name,parent)=>record(this.#tracer.startSpan(name,{kind:SpanKind.INTERNAL,startTime:now()},trace.setSpan(ROOT_CONTEXT,parent)),name,parent);
   let start,obs,consent,reply;
   const invalid=code=>{invalidCode=code;attrs(root,{error:code});mark(root,false);fail(code)};
   try{world.validateStart(rawStart);start=Object.freeze({schemaVersion:1,synthetic:true,observation:Object.freeze({...rawStart.observation}),institution:rawStart.institution});obs=world.observeStart(start)}catch{invalid('invalid_start')}
   try{check(rawReply==='respectful'||rawReply==='pushback');reply=rawReply}catch{invalid('invalid_reply')}
   try{const c=data(rawConsent,['allowLocalModel','cloudDisabledConfirmed']);check(bool(c.allowLocalModel)&&bool(c.cloudDisabledConfirmed));consent=Object.freeze({...c})}catch{invalid('invalid_consent')}
   attrs(root,{requests:obs.requests,available:obs.available,hoursPerRequest:obs.hoursPerRequest,institution:obs.institution});
   const transition=(d,mode,choice,modelUsed)=>{
    attrs(d,{mode,status:'ok',modelUsed,...choice});event(d,'selected',{move:choice.move});
    const t=child('transition',d);
    try{const outcome=world.transitionFromStart(start,{move:choice.move,reply});attrs(t,{...outcome,realWorld:false});event(t,'simulated',{realWorld:false});mark(t,true);mark(d,true);return Object.freeze(outcome)}finally{end(t)}
   };
   const baselineDecision=child('decision',root);const choice=Object.freeze(obs.available>0?{move:'B',rationale:'within_availability'}:{move:'C',rationale:'no_availability'});let baseline;
   try{baseline=Object.freeze({choice,outcome:transition(baselineDecision,'baseline',choice,false)})}finally{end(baselineDecision)}
   const decision=child('decision',root),invoke=child('invocation',decision);let result;
   try{
    const providerStart=Object.freeze({scenario:'fictional-translator-v1',freeDays:obs.available,requestCount:obs.requests,hoursPerRequest:obs.hoursPerRequest,institution:obs.institution});
    result=choiceReport(await chooseTrusted(this.#adapter,providerStart,consent),obs,consent);
    const {status:x,provider,modelUsed,preflight,attempted}=result;attrs(invoke,{status:x,provider,modelUsed,preflight,attempted});mark(invoke,x==='ok'||SKIP.includes(x))
   }catch{result={status:'invalid_adapter_report',modelUsed:false};attrs(invoke,{status:result.status});mark(invoke,false)}
   finally{end(invoke)}
   try{
    if(result.status==='ok'){check(consent.allowLocalModel&&consent.cloudDisabledConfirmed);result.choice=Object.freeze(result.choice);result.outcome=transition(decision,'adapter',result.choice,result.modelUsed)}
    else{attrs(decision,{mode:'adapter',status:result.status,modelUsed:false});mark(decision,SKIP.includes(result.status))}
   }finally{end(decision)}
   mark(root,true);return Object.freeze({fictional:true,baseline,adapter:Object.freeze(result)});
  }catch{if(invalidCode)fail(invalidCode);evict=true;fail()}
  finally{
   try{
    if(root)end(root);
    if(!evict&&root){
     const expected=Array.from(records.values(),r=>Object.freeze({...r,attributes:Object.freeze({...r.attributes}),events:Object.freeze([...r.events])}));
     check(expected.every(r=>r.traceId===expected[0].traceId&&r.status!==undefined&&r.startTimeUnixNano!==undefined&&r.endTimeUnixNano!==undefined));
     this.#ledger.set(expected[0].traceId,Object.freeze(expected));
    }
   }catch{evict=true}
   try{if(evict){this.#exporter.reset();this.#ledger.clear();this.#count=0}}finally{this.#busy=false}
  }
 }
 async export(){
  check(!this.#busy&&!this.#closed,'audit_unavailable');this.#busy=true;
  try{await this.#sdk.forceFlush();return {resource:RESOURCE,scope:{name:'life-study.unified',version:VERSION},spans:exportSpans(this.#exporter.getFinishedSpans(),this.#ledger)}}
  catch{this.#exporter.reset();this.#ledger.clear();this.#count=0;fail()}finally{this.#busy=false}
 }
 clear(){check(!this.#busy&&!this.#closed,'audit_unavailable');this.#exporter.reset();this.#ledger.clear();this.#count=0}
 async close(){
  check(!this.#busy,'audit_unavailable');if(this.#closed)return;this.#busy=true;
  try{this.#closed=true;this.#exporter.reset();this.#ledger.clear();this.#count=0;await this.#sdk.shutdown()}catch{fail()}finally{this.#busy=false}
 }
}
module.exports={Runner};
