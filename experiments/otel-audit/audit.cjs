'use strict';
const { isProxy } = require('node:util').types;
const { trace, ROOT_CONTEXT, SpanKind, SpanStatusCode } = require('@opentelemetry/api');
const { TracerProvider, AlwaysOnSampler, SimpleSpanProcessor, InMemorySpanExporter } = require('@opentelemetry/sdk-trace');
const { resourceFromAttributes } = require('@opentelemetry/resources');

const VERSION='0.1.0', SCHEMA='fictional-translator-v1', POLICY='availability-demo-v1';
const RESOURCE=Object.freeze({'service.name':'life-study-audit','service.version':VERSION});
const ACTIONS=Object.freeze(['accept_all','offer_one','decline_recurring']);
const REASONS=Object.freeze({
  within_availability:'The illustrative policy offers one Saturday only when a free Saturday exists.',
  no_availability:'The illustrative policy declines a recurring commitment when no Saturday is free.',
  manual_selection:'A participant selected this fictional alternative; no optimization is claimed.',
  coverage_priority:'The example prioritizes coverage of requests.',
  autonomy_priority:'The example prioritizes a stated schedule boundary.'
});
const INSTITUTIONS=Object.freeze(['none','rotation','paid']);
const REACTIONS=Object.freeze(['supportive','resistant']);
const INPUT_KEYS=['scenario','freeDays','requestCount','hoursPerRequest','institution','reaction','action'];
class AuditInputError extends Error { constructor(code){super(code);this.name='AuditInputError';this.code=code} }
const ERROR_CODES=Object.freeze(['invalid_input_shape','invalid_provider_shape','invalid_options','invalid_constraint','unknown_scenario','unknown_action','unknown_institution','unknown_reaction','unknown_rationale','audit_closed','internal_error']);
const reject=code=>{throw new AuditInputError(code)};
const plain=o=>o!==null&&typeof o==='object'&&!isProxy(o)&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
function ownData(o,allowed,code){
  if(!plain(o))reject(code);
  const result=Object.create(null);
  for(const k of Reflect.ownKeys(o)){
    if(typeof k!=='string'||!allowed.includes(k))reject(code);
    const d=Object.getOwnPropertyDescriptor(o,k);
    if(!d.enumerable||!Object.hasOwn(d,'value'))reject(code);
    result[k]=d.value;
  }
  return result;
}
function int(value,min,max){if(!Number.isInteger(value)||value<min||value>max)reject('invalid_constraint');return value}
function enumValue(value,allowed,code){if(typeof value!=='string'||!allowed.includes(value))reject(code);return value}
function normalize(input){
  input=ownData(input,INPUT_KEYS,'invalid_input_shape');
  return Object.freeze({
    scenario:enumValue(input.scenario,[SCHEMA],'unknown_scenario'),
    freeDays:int(input.freeDays,0,5), requestCount:int(input.requestCount,1,5), hoursPerRequest:int(input.hoursPerRequest,1,10),
    institution:enumValue(input.institution,INSTITUTIONS,'unknown_institution'),
    reaction:enumValue(input.reaction,REACTIONS,'unknown_reaction'),
    ...(Object.hasOwn(input,'action')?{action:enumValue(input.action,ACTIONS,'unknown_action')}:{})
  });
}
function select(input){
  if(input.action)return {action:input.action,source:'manual_selection',reason:'manual_selection'};
  return input.freeDays>0?{action:'offer_one',source:'deterministic_policy',reason:'within_availability'}:{action:'decline_recurring',source:'deterministic_policy',reason:'no_availability'};
}
function calculate(input,action){
  enumValue(action,ACTIONS,'unknown_action');
  const accepted=action==='accept_all'?input.requestCount:action==='offer_one'?Math.min(1,input.freeDays,input.requestCount):0;
  const remaining=input.requestCount-accepted;
  const other=input.institution==='paid'?remaining:input.institution==='rotation'?Math.min(2,remaining):0;
  return Object.freeze({
    accepted,other,uncovered:remaining-other,hours:accepted*input.hoursPerRequest,outside:Math.max(0,accepted-input.freeDays),
    autonomy:action==='accept_all'?'accepts_proposed_schedule':action==='offer_one'&&accepted>0?'offers_stated_limit':'declines_recurring',
    relationship:input.reaction==='supportive'?'imagined_acknowledgement':'imagined_pushback'
  });
}
// Future adapter receives ONLY validated code/numeric context. No prompt/PII or identity fields are accepted.
function makeProviderRequest(input){
  const c=normalize(input);
  return Object.freeze({schemaVersion:SCHEMA,scenarioCode:c.scenario,freeDays:c.freeDays,requestCount:c.requestCount,hoursPerRequest:c.hoursPerRequest,institution:c.institution,reaction:c.reaction,candidateActions:ACTIONS});
}
// Adapter is deliberately not invoked by v0.1. The result contract is data, not arbitrary provider text.
function validateProviderResult(value){
  value=ownData(value,['actionCode','rationaleCode'],'invalid_provider_shape');
  return Object.freeze({
    actionCode:enumValue(value.actionCode,ACTIONS,'unknown_action'),
    rationaleCode:enumValue(value.rationaleCode,['within_availability','no_availability','coverage_priority','autonomy_priority'],'unknown_rationale')
  });
}
function applySpan(span,attrs){span.setAttributes(attrs)}
function safeCode(err){
  if(!isProxy(err)&&err instanceof AuditInputError){const d=Object.getOwnPropertyDescriptor(err,'code');if(d&&Object.hasOwn(d,'value')&&ERROR_CODES.includes(d.value))return d.value;}
  return 'internal_error';
}
function safeFailure(span,err){
  const safe=safeCode(err);
  // Never recordException(error): exception strings/stack may contain personal content.
  span.setAttribute('life_study.error.code',safe);
  span.setStatus({code:SpanStatusCode.ERROR});
}
const SUCCESS={code:SpanStatusCode.OK};
const nanos=hr=>(BigInt(hr[0])*1000000000n+BigInt(hr[1])).toString();
function otlpValue(x){
  if(typeof x==='boolean')return {boolValue:x};
  if(typeof x==='number'&&Number.isSafeInteger(x))return {intValue:String(x)};
  if(typeof x==='string')return {stringValue:x};
  throw new Error('unsupported_attribute_type');
}
const attrList=attrs=>Object.entries(attrs).sort(([a],[b])=>a.localeCompare(b)).map(([key,val])=>({key,value:otlpValue(val)}));
// Fail closed for anything outside the exact local contracts, including arbitrary metadata.
const oneOf=(...values)=>v=>values.includes(v);
const range=(lo,hi)=>v=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const prefixed=(prefix,o)=>Object.fromEntries(Object.entries(o).map(([k,v])=>['life_study.'+prefix+k,v]));
const BASE=prefixed('',{'schema.version':oneOf(SCHEMA),fictional:oneOf(true),'engine.kind':oneOf('deterministic_demo'),'policy.version':oneOf(POLICY)});
const ROOT_CONTEXT_ATTRS=prefixed('',{'scenario.code':oneOf(SCHEMA),'constraints.free_days':range(0,5),'constraints.requests':range(1,5),'constraints.hours_per_request':range(1,10),'institution.code':oneOf(...INSTITUTIONS),'reaction.assumption':oneOf(...REACTIONS)});
const DECISION=prefixed('',{'decision.action':oneOf(...ACTIONS),'decision.source':oneOf('manual_selection','deterministic_policy'),'rationale.code':oneOf('manual_selection','within_availability','no_availability'),'rationale.public':oneOf(REASONS.manual_selection,REASONS.within_availability,REASONS.no_availability),'policy.version':oneOf(POLICY),'model.used':oneOf(false)});
const TRANSITION=prefixed('transition.',{source:oneOf('deterministic_simulation'),observed:oneOf(true),real_world:oneOf(false),accepted:range(0,5),other_coverage:range(0,5),uncovered:range(0,5),hours:range(0,50),outside_availability:range(0,5),autonomy_code:oneOf('accepts_proposed_schedule','offers_stated_limit','declines_recurring'),relationship_code:oneOf('imagined_acknowledgement','imagined_pushback')});
const FAIL=prefixed('',{'error.code':oneOf(...ERROR_CODES)});
function exactAttrs(attrs,contract){
  const checked=ownData(attrs,Object.keys(contract),'internal_error');
  if(Reflect.ownKeys(checked).length!==Object.keys(contract).length||Object.entries(contract).some(([k,pred])=>!Object.hasOwn(checked,k)||!pred(checked[k])))reject('internal_error');
  return checked;
}
function exportSpan(span){
  const ctx=span.spanContext(),name=span.name;
  const validId=(v,n)=>typeof v==='string'&&v.length===n&&/^[0-9a-f]+$/.test(v)&&/[^0]/.test(v);
  if(span.kind!==SpanKind.INTERNAL||!validId(ctx.traceId,32)||!validId(ctx.spanId,16))reject('internal_error');
  if(name==='life_study.replay'){if(span.parentSpanContext!==undefined)reject('internal_error');}
  else if(!span.parentSpanContext||!validId(span.parentSpanContext.spanId,16)||span.parentSpanContext.traceId!==ctx.traceId)reject('internal_error');
  const ok=span.status.code===SpanStatusCode.OK,failed=span.status.code===SpanStatusCode.ERROR;
  if(!ok&&!failed)reject('internal_error');
  let contract,eventName,eventContract;
  switch(name){
    case 'life_study.replay':
      contract=ok?{...BASE,...ROOT_CONTEXT_ATTRS}:{...BASE,...FAIL,...(Object.hasOwn(span.attributes,'life_study.scenario.code')?ROOT_CONTEXT_ATTRS:{})};break;
    case 'life_study.decision':
      contract=ok?DECISION:FAIL;
      eventName='decision.selected';eventContract=prefixed('',{'decision.action':oneOf(...ACTIONS)});break;
    case 'life_study.transition':
      contract=ok?TRANSITION:FAIL;
      eventName='transition.simulated';eventContract=prefixed('transition.',{source:oneOf('deterministic_simulation')});break;
    default:reject('internal_error');
  }
  const attrs=exactAttrs(span.attributes,contract);
  if(span.events.length!==(ok&&eventName?1:0))reject('internal_error');
  return {traceId:ctx.traceId,spanId:ctx.spanId,...(span.parentSpanContext?{parentSpanId:span.parentSpanContext.spanId}:{}),
    name,kind:span.kind+1,startTimeUnixNano:nanos(span.startTime),endTimeUnixNano:nanos(span.endTime),
    attributes:attrList(attrs),status:{code:span.status.code},
    events:span.events.map(event=>{if(event.name!==eventName)reject('internal_error');return {name:eventName,timeUnixNano:nanos(event.time),attributes:attrList(exactAttrs(event.attributes||{},eventContract))}})
  };
}
function exportTraces(finished){
  const spans=finished.map(exportSpan),byTrace=new Map();
  for(const s of spans){
    if(!byTrace.has(s.traceId))byTrace.set(s.traceId,[]);
    byTrace.get(s.traceId).push(s);
  }
  for(const group of byTrace.values()){
    const roots=group.filter(s=>s.name==='life_study.replay');
    if(roots.length!==1||new Set(group.map(s=>s.spanId)).size!==group.length)reject('internal_error');
    const [root]=roots,children=group.filter(s=>s!==root);
    if(children.some(s=>s.parentSpanId!==root.spanId)||new Set(children.map(s=>s.name)).size!==children.length)reject('internal_error');
    if(root.status.code===SpanStatusCode.OK&&(children.length!==2||children.some(s=>s.status.code!==SpanStatusCode.OK)))reject('internal_error');
  }
  return spans;
}
class LocalAudit {
  #capacity; #exporter; #provider; #tracer; #runs; #closed;
  constructor(options={}){
    const {capacity=32}=ownData(options,['capacity'],'invalid_options');
    this.#capacity=int(capacity,1,100);
    // No SDK auto-instrumentation, no global provider, no propagator, no network exporter.
    this.#exporter=new InMemorySpanExporter();
    this.#provider=new TracerProvider({resource:resourceFromAttributes(RESOURCE),sampler:new AlwaysOnSampler(),spanProcessors:[new SimpleSpanProcessor({exporter:this.#exporter})]});
    this.#tracer=this.#provider.getTracer('life-study.audit',VERSION);
    this.#runs=0;this.#closed=false;
  }
  replay(input){
    if(this.#closed)reject('audit_closed');
    if(this.#runs>=this.#capacity){this.clear()} // bounded, never partial trace eviction
    this.#runs++;
    const root=this.#tracer.startSpan('life_study.replay',{kind:SpanKind.INTERNAL,attributes:{'life_study.schema.version':SCHEMA,'life_study.fictional':true,'life_study.engine.kind':'deterministic_demo','life_study.policy.version':POLICY}},ROOT_CONTEXT);
    const parent=trace.setSpan(ROOT_CONTEXT,root);
    try{
      const c=normalize(input);
      applySpan(root,{'life_study.scenario.code':c.scenario,'life_study.constraints.free_days':c.freeDays,'life_study.constraints.requests':c.requestCount,'life_study.constraints.hours_per_request':c.hoursPerRequest,'life_study.institution.code':c.institution,'life_study.reaction.assumption':c.reaction});
      const decision=this.#tracer.startSpan('life_study.decision',{kind:SpanKind.INTERNAL},parent);
      let choice;
      try{
        choice=select(c);
        applySpan(decision,{'life_study.decision.action':choice.action,'life_study.decision.source':choice.source,'life_study.rationale.code':choice.reason,'life_study.rationale.public':REASONS[choice.reason],'life_study.policy.version':POLICY,'life_study.model.used':false});
        decision.addEvent('decision.selected',{'life_study.decision.action':choice.action});
        decision.setStatus(SUCCESS);
      }catch(err){safeFailure(decision,err);throw err}finally{decision.end()}
      const transition=this.#tracer.startSpan('life_study.transition',{kind:SpanKind.INTERNAL},parent);
      let o;
      try{
        o=calculate(c,choice.action);
        applySpan(transition,{'life_study.transition.source':'deterministic_simulation','life_study.transition.observed':true,'life_study.transition.real_world':false,'life_study.transition.accepted':o.accepted,'life_study.transition.other_coverage':o.other,'life_study.transition.uncovered':o.uncovered,'life_study.transition.hours':o.hours,'life_study.transition.outside_availability':o.outside,'life_study.transition.autonomy_code':o.autonomy,'life_study.transition.relationship_code':o.relationship});
        transition.addEvent('transition.simulated',{'life_study.transition.source':'deterministic_simulation'});
        transition.setStatus(SUCCESS);
      }catch(err){safeFailure(transition,err);throw err}finally{transition.end()}
      root.setStatus(SUCCESS);
      return Object.freeze({choice:Object.freeze(choice),outcome:o});
    }catch(err){safeFailure(root,err);throw new AuditInputError(safeCode(err))}finally{root.end()}
  }
  clear(){this.#exporter.reset();this.#runs=0}
  // Local/export-on-request OTLP-style JSON. Nothing is sent or stored automatically.
  async export(){await this.#provider.forceFlush();return {resourceSpans:[{resource:{attributes:attrList(RESOURCE)},scopeSpans:[{scope:{name:'life-study.audit',version:VERSION},spans:exportTraces(this.#exporter.getFinishedSpans())}]}]}}
  async close(){if(!this.#closed){this.clear();this.#closed=true;await this.#provider.shutdown()}}
}
module.exports={LocalAudit,normalize,calculate,select,makeProviderRequest,validateProviderResult,SCHEMA,ACTIONS};
