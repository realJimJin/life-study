'use strict';
// Pure strict public observation and one-key action contract.
const {types}=require('node:util');
const {ACTIONS}=require('../society/engine.cjs');
const check=x=>{if(!x)throw Error('invalid_public_action_contract')};
const freeze=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}return x};
const CONTRACT=freeze({schema:'synthetic-public-action-v1'});
const eventCodes=Object.freeze(['ordinary','hiring_open','funding','expense','high_demand','peer_available','wages_paid','weekly_expense','job_offer','application_declined','peer_help','institution_cover','commitment_released','job_paused']);
const exogenousCodes=eventCodes.slice(0,6);
function exact(o,keys){
 check(o!==null&&typeof o==='object'&&!types.isProxy(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o)));
 const actual=Reflect.ownKeys(o);check(actual.length===keys.length&&actual.every(k=>typeof k==='string'&&keys.includes(k)));
 const out=Object.create(null);
 for(const k of keys){const d=Object.getOwnPropertyDescriptor(o,k);check(d&&d.enumerable&&Object.hasOwn(d,'value'));out[k]=d.value}return out;
}
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const bool=v=>typeof v==='boolean';
const due=v=>v===null||integer(v,1,32);
function sequence(raw,allowed,max){
 check(raw!==null&&typeof raw==='object'&&!types.isProxy(raw)&&Array.isArray(raw)&&Object.getPrototypeOf(raw)===Array.prototype&&raw.length<=max&&Reflect.ownKeys(raw).length===raw.length+1);
 const a=[];
 for(let i=0;i<raw.length;i++){const d=Object.getOwnPropertyDescriptor(raw,String(i));check(d&&d.enumerable&&Object.hasOwn(d,'value')&&allowed.includes(d.value));a.push(d.value)}
 check(new Set(a).size===a.length);return a;
}
function packetFor(raw){
 const o=exact(raw,['day','done','own','conditions','relationships','events','exogenous','legalActions']);
 const own=exact(o.own,['money','energy','freeHours','language','employed','applicationPending','applicationDue','commitmentDue','pendingPay']);
 const c=exact(o.conditions,['jobOpen','jobLanguageRequired','applicationCost','communityAccessCost','interpretationSupport','communityBacklog','peerAvailable']);
 const r=exact(o.relationships,['peerMeetings','peerHelp','fulfilled','missed']);
 check(integer(o.day,1,30)&&o.done===false&&integer(own.money,0,1000)&&integer(own.energy,0,8)&&integer(own.freeHours,0,8)&&integer(own.language,0,5)&&bool(own.employed)&&bool(own.applicationPending)&&due(own.applicationDue)&&due(own.commitmentDue)&&integer(own.pendingPay,0,15));
 check(bool(c.jobOpen)&&integer(c.jobLanguageRequired,0,5)&&integer(c.applicationCost,0,20)&&integer(c.communityAccessCost,0,20)&&integer(c.interpretationSupport,0,1)&&integer(c.communityBacklog,0,100)&&bool(c.peerAvailable));
 check(Object.values(r).every(x=>integer(x,0,30)));
 const events=sequence(o.events,eventCodes,eventCodes.length),legal=sequence(o.legalActions,ACTIONS,ACTIONS.length);
 check(exogenousCodes.includes(o.exogenous)&&events[0]===o.exogenous&&legal.includes('rest'));
 const observation={day:o.day,done:o.done,own:{...own},conditions:{...c},relationships:{...r},events,exogenous:o.exogenous,legalActions:legal};
 // No configuration, seed, prior outcomes, schedule, provider URL, prompt,
 // geometry, hidden state or personal fields can enter this exact packet.
 return freeze({schema:CONTRACT.schema,observation,responseSchema:{type:'object',required:['action'],additionalProperties:false,properties:{action:{enum:[...legal]}}}});
}
function parseChoice(raw,legal){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>128)return null;
 const m=raw.match(/^[ \t\r\n]*\{[ \t\r\n]*"action"[ \t\r\n]*:[ \t\r\n]*"([a-z]+)"[ \t\r\n]*\}[ \t\r\n]*$/);
 return m&&legal.includes(m[1])?m[1]:null;
}
module.exports={packetFor,parseChoice,exact,freeze};
