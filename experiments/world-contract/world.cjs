'use strict';
const {types}=require('node:util');
const moves=Object.freeze({A:'accept_all',B:'offer_one',C:'decline'});
const institutions=Object.freeze({none:0,rotation:2,paid:5});
function reject(){
  const e=new Error('Invalid fictional world input');
  e.code='ERR_WORLD_INPUT';
  throw e;
}
function check(ok){if(!ok)reject()}
function dataFields(o,expected){
  check(o!==null&&typeof o==='object'&&!types.isProxy(o)&&!Array.isArray(o));
  check(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
  const ks=Reflect.ownKeys(o);
  check(ks.length===expected.length&&ks.every(k=>typeof k==='string'&&expected.includes(k)));
  for(const k of expected){
    const d=Object.getOwnPropertyDescriptor(o,k);
    check(d&&d.enumerable&&Object.hasOwn(d,'value'));
  }
}
const integer=(v,l,h)=>check(Number.isInteger(v)&&v>=l&&v<=h);
const member=(table,v)=>check(typeof v==='string'&&Object.hasOwn(table,v));
function validateNumbers(o){
  dataFields(o,['requests','available','hoursPerRequest']);
  integer(o.requests,1,5);integer(o.available,0,5);integer(o.hoursPerRequest,1,10);
}
function validateStart(s){
  dataFields(s,['schemaVersion','synthetic','observation','institution']);
  check(s.schemaVersion===1&&s.synthetic===true);
  validateNumbers(s.observation);member(institutions,s.institution);
  return true;
}
function validateBranch(b){
  dataFields(b,['move','reply']);
  member(moves,b.move);check(b.reply==='respectful'||b.reply==='pushback');
  return true;
}
function validate(x){
  dataFields(x,['schemaVersion','id','synthetic','observation','environment','move']);
  check(x.schemaVersion===1&&x.synthetic===true);
  check(typeof x.id==='string'&&/^synthetic-[a-z0-9-]{1,40}$/.test(x.id));
  validateNumbers(x.observation);
  dataFields(x.environment,['institution','reply']);
  member(institutions,x.environment.institution);
  member(moves,x.move);check(x.environment.reply==='respectful'||x.environment.reply==='pushback');
  return true;
}
function startFromFixture(x){
  validate(x);
  return {schemaVersion:1,synthetic:true,observation:{...x.observation},institution:x.environment.institution};
}
function observeStart(s){
  validateStart(s);
  return {...s.observation,institution:s.institution,legalMoves:Object.keys(moves)};
}
function transitionFromStart(s,b){
  validateStart(s);validateBranch(b);
  const {requests:r,available:a,hoursPerRequest:h}=s.observation;
  const promised=b.move==='A'?r:b.move==='B'?Math.min(r,a,1):0;
  const delivered=Math.min(promised,a);
  const backup=Math.min(r-delivered,institutions[s.institution]);
  const unmet=r-delivered-backup;
  return {promised,delivered,backup,unmet,timePromised:promised*h,timeDelivered:delivered*h,overcommit:promised-delivered,availableRemaining:a-delivered,reply:b.reply};
}
// Compatibility wrappers only; agent adapters use observeStart.
function observation(x){return observeStart(startFromFixture(x))}
function transition(x){const s=startFromFixture(x);return transitionFromStart(s,{move:x.move,reply:x.environment.reply})}
module.exports={moves,institutions,validate,observation,transition,validateStart,validateBranch,startFromFixture,observeStart,transitionFromStart};
