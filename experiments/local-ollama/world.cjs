'use strict';
const {isProxy}=require('node:util').types;
const freeze=Object.freeze;
const canonical=require('../world-contract/world.cjs');
const MOVE_IDS=freeze({accept_all:'A',offer_one:'B',decline_recurring:'C'});
const SCHEMA='fictional-translator-v1';
const ACTIONS=freeze(['accept_all','offer_one','decline_recurring']);
const RATIONALES=freeze(['within_availability','no_availability','coverage_priority','autonomy_priority']);
function reject(code){throw new Error(code)}
function ownData(value,keys,code='invalid_input'){
 if(value===null||typeof value!=='object'||isProxy(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))reject(code);
 const out=Object.create(null);
 for(const k of Reflect.ownKeys(value)){
  if(typeof k!=='string'||!keys.includes(k))reject(code);
  const d=Object.getOwnPropertyDescriptor(value,k);
  if(!d.enumerable||!Object.hasOwn(d,'value'))reject(code);
  out[k]=d.value;
 }
 if(Object.keys(out).length!==keys.length)reject(code);
 return freeze(out);
}
function enumOf(v,list,code='invalid_input'){if(!list.includes(v))reject(code);return v}
function int(v,min,max,code='invalid_input'){if(!Number.isSafeInteger(v)||v<min||v>max)reject(code);return v}
function canonicalStart(c){
 return {schemaVersion:1,synthetic:true,observation:{requests:c.requestCount,available:c.freeDays,hoursPerRequest:c.hoursPerRequest},institution:c.institution};
}
function observeStart(raw){
 const c=ownData(raw,['scenario','freeDays','requestCount','hoursPerRequest','institution']);
 enumOf(c.scenario,[SCHEMA]);
 const o=canonical.observeStart(canonicalStart(c));
 return freeze({scenario:SCHEMA,freeDays:o.available,requestCount:o.requests,hoursPerRequest:o.hoursPerRequest,institution:o.institution});
}
function validateChoice(raw,start){
 const c=observeStart(start),r=ownData(raw,['actionCode','rationaleCode'],'invalid_response');
 const actionCode=enumOf(r.actionCode,ACTIONS,'invalid_response'),rationaleCode=enumOf(r.rationaleCode,RATIONALES,'invalid_response');
 if(actionCode==='offer_one'&&c.freeDays===0)reject('invalid_response');
 if(rationaleCode==='within_availability'&&!(actionCode==='offer_one'&&c.freeDays>0))reject('invalid_response');
 if(rationaleCode==='no_availability'&&!(actionCode==='decline_recurring'&&c.freeDays===0))reject('invalid_response');
 return freeze({actionCode,rationaleCode});
}
function baseline(start){
 const c=observeStart(start);return freeze({actionCode:c.freeDays>0?'offer_one':'decline_recurring',rationaleCode:c.freeDays>0?'within_availability':'no_availability'});
}
function validateLatent(latent){
 const {reaction}=ownData(latent,['reaction']);return freeze({reaction:enumOf(reaction,['supportive','resistant'])});
}
function transitionFromStart(start,action,latent){
 const c=observeStart(start);enumOf(action,ACTIONS);
 const {reaction}=validateLatent(latent);
 const out=canonical.transitionFromStart(canonicalStart(c),{move:MOVE_IDS[action],reply:reaction==='supportive'?'respectful':'pushback'});
 return freeze({promised:out.promised,delivered:out.delivered,backup:out.backup,unmet:out.unmet,timePromised:out.timePromised,timeDelivered:out.timeDelivered,
 overcommit:out.overcommit,availableRemaining:out.availableRemaining,reply:out.reply,realWorld:false});
}
module.exports={observeStart,transitionFromStart,baseline,validateChoice,validateLatent,ownData,enumOf,int,SCHEMA,ACTIONS,RATIONALES};
