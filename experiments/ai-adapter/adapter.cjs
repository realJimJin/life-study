'use strict';
const {isProxy,isPromise}=require('node:util').types;
const SCHEMA='fictional-translator-v1';
const POLICY='availability-demo-v1';
const ACTIONS=Object.freeze(['accept_all','offer_one','decline_recurring']);
const RATIONALES=Object.freeze(['within_availability','no_availability','coverage_priority','autonomy_priority']);
const PROVENANCE=Object.freeze({providerCode:'local_test_double',modelCode:'scripted-fixture-v1',modelUsed:false});
const freeze=Object.freeze;

function fail(code){throw new Error(code)}
function data(value,keys,code){
  if(value===null||typeof value!=='object'||isProxy(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail(code);
  const out=Object.create(null);
  for(const key of Reflect.ownKeys(value)){
    if(typeof key!=='string'||!keys.includes(key))fail(code);
    const d=Object.getOwnPropertyDescriptor(value,key);
    if(!d.enumerable||!Object.hasOwn(d,'value'))fail(code);
    out[key]=d.value;
  }
  if(Object.keys(out).length!==keys.length)fail(code);
  return freeze(out);
}
function integer(value,min,max,code){if(!Number.isSafeInteger(value)||value<min||value>max)fail(code);return value}
function enumeration(value,allowed,code){if(!allowed.includes(value))fail(code);return value}
function normalize(input){
  const c=data(input,['scenario','freeDays','requestCount','hoursPerRequest','institution','reaction'],'invalid_scenario');
  return freeze({scenario:enumeration(c.scenario,[SCHEMA],'invalid_scenario'),freeDays:integer(c.freeDays,0,5,'invalid_scenario'),
    requestCount:integer(c.requestCount,1,5,'invalid_scenario'),hoursPerRequest:integer(c.hoursPerRequest,1,10,'invalid_scenario'),
    institution:enumeration(c.institution,['none','rotation','paid'],'invalid_scenario'),reaction:enumeration(c.reaction,['supportive','resistant'],'invalid_scenario')});
}
function request(c){
  // Important: "reaction" belongs only to the independent environment. Not a known fact at selection time.
  return freeze({schemaVersion:SCHEMA,scenarioCode:c.scenario,freeDays:c.freeDays,requestCount:c.requestCount,
    hoursPerRequest:c.hoursPerRequest,institution:c.institution,candidateActions:ACTIONS});
}
function response(value,c){
  const r=data(value,['actionCode','rationaleCode'],'invalid_response');
  const actionCode=enumeration(r.actionCode,ACTIONS,'invalid_response'),rationaleCode=enumeration(r.rationaleCode,RATIONALES,'invalid_response');
  if(rationaleCode==='within_availability'&&!(actionCode==='offer_one'&&c.freeDays>0))fail('invalid_response');
  if(rationaleCode==='no_availability'&&!(actionCode==='decline_recurring'&&c.freeDays===0))fail('invalid_response');
  return freeze({actionCode,rationaleCode});

}
function baseline(c){return freeze({actionCode:c.freeDays>0?'offer_one':'decline_recurring',rationaleCode:c.freeDays>0?'within_availability':'no_availability'})}
function transition(c,action){
  const accepted=action==='accept_all'?c.requestCount:action==='offer_one'?Math.min(1,c.freeDays,c.requestCount):0;
  const remaining=c.requestCount-accepted;
  const other=c.institution==='paid'?remaining:c.institution==='rotation'?Math.min(2,remaining):0;
  return freeze({accepted,other,uncovered:remaining-other,hours:accepted*c.hoursPerRequest,outside:Math.max(0,accepted-c.freeDays),
    autonomy:action==='accept_all'?'accepts_proposed_schedule':action==='offer_one'&&accepted>0?'offers_stated_limit':'declines_recurring',
    relationship:c.reaction==='supportive'?'imagined_acknowledgement':'imagined_pushback',realWorld:false});
}
/** Internal trusted adapter integration boundary, presently only fake local provider provenance.
 *  Calls arbitrary injected code; this is not a sandbox. Never pass untrusted plugins here.
 *  Provider must honor AbortSignal; timeout bounds the caller's wait, not arbitrary CPU work.
 */
class Study {
  #decide; #timeoutMs; #inflight=false;
  constructor(options){
    const o=data(options,['decide','timeoutMs','providerCode','modelCode'],'invalid_config');
    if(typeof o.decide!=='function'||isProxy(o.decide))fail('invalid_config');
    enumeration(o.providerCode,[PROVENANCE.providerCode],'invalid_config');
    enumeration(o.modelCode,[PROVENANCE.modelCode],'invalid_config');
    this.#decide=o.decide;this.#timeoutMs=integer(o.timeoutMs,1,10000,'invalid_config');
  }
  async compare(input,options){
    const c=normalize(input);
    const consent=data(options,['allowAdapter'],'invalid_consent').allowAdapter;
    if(typeof consent!=='boolean')fail('invalid_consent');
    const d=baseline(c);
    const deterministic=freeze({choice:d,outcome:transition(c,d.actionCode),policyVersion:POLICY});
    const report=(status,choice)=>freeze({fictional:true,scenario:c,deterministic,adapter:freeze({status,provenance:PROVENANCE,
      ...(choice?{choice,outcome:transition(c,choice.actionCode)}:{})})});
    if(!consent)return report('not_opted_in');
    if(this.#inflight)return report('busy');
    this.#inflight=true;
    const controller=new AbortController();
    let timer;
    try{
      const validate=value=>{try{return {status:'ok',choice:response(value,c)}}catch{return {status:'invalid_response'}}};
      let task;
      try{
        const value=this.#decide(request(c),{signal:controller.signal});
        // Never assimilate arbitrary synchronous thenables: descriptor validation comes first.
        // Native Promise resolution may already have assimilated an async callback's output;
        // registered adapters are trusted code, not a hostile-code sandbox.
        task=isProxy(value)?Promise.resolve({status:'invalid_response'}):
          isPromise(value)?Promise.prototype.then.call(value,validate,()=>({status:'provider_error'})):
          Promise.resolve(validate(value));
      }catch{task=Promise.resolve({status:'provider_error'})}
      task=task.finally(()=>{this.#inflight=false});

      const timeout=new Promise(resolve=>{timer=setTimeout(()=>{resolve({status:'timeout'});controller.abort()},this.#timeoutMs)});
      // Late responses are handled but never mutate a returned report; unresolved work blocks a second request.
      const result=await Promise.race([task,timeout]);
      return report(result.status,result.choice);
    }finally{clearTimeout(timer)}
  }
}
module.exports={Study,SCHEMA,ACTIONS,PROVENANCE};
