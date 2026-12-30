'use strict';
const {types}=require('node:util');
const ACTIONS=Object.freeze(['rest','study','apply','work','commit','fulfill','meet','community']);
const EVENTS=Object.freeze(['ordinary','hiring_open','funding','expense','high_demand','peer_available']);
const fail=()=>{const e=new Error('Invalid simulation input or unavailable action');e.code='ERR_SIMULATION_INPUT';throw e};
const ok=x=>{if(!x)fail()};
function data(v,keys){
 ok(v!==null&&typeof v==='object'&&!types.isProxy(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v)));
 const ks=Reflect.ownKeys(v);ok(ks.length===keys.length&&ks.every(k=>typeof k==='string'&&keys.includes(k)));
 const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(v,k);ok(d&&d.enumerable&&Object.hasOwn(d,'value'));out[k]=d.value}return out;
}
const int=(v,a,b)=>{ok(Number.isSafeInteger(v)&&v>=a&&v<=b);return v};
const copy=x=>JSON.parse(JSON.stringify(x));
const deepFreeze=x=>{if(x&&typeof x==='object'){for(const y of Object.values(x))deepFreeze(y);Object.freeze(x)}return x};
const defaults=()=>({seed:2027,money:60,languageLevel:1,jobLanguageRequired:3,applicationCost:2,communityAccessCost:3,interpretationSupport:0,employerBudget:150,communityBudget:20});
function config(raw){
 const c=data(raw,Object.keys(defaults()));
 int(c.seed,1,2147483647);int(c.money,0,500);int(c.languageLevel,0,5);int(c.jobLanguageRequired,0,5);
 int(c.applicationCost,0,20);int(c.communityAccessCost,0,20);int(c.interpretationSupport,0,1);
 int(c.employerBudget,0,500);int(c.communityBudget,0,500);return c;
}
// Keyed exogenous schedule: same seed/day/domain always returns same event.
// No sequential RNG draws and no action-dependent random-number consumption.
function eventAt(seed,day,domain=1){
 int(seed,1,2147483647);int(day,1,30);int(domain,1,2147483647);
 let x=(seed^Math.imul(day,0x9e3779b1)^Math.imul(domain,0x85ebca6b))>>>0;
 x=Math.imul(x^(x>>>16),0x7feb352d)>>>0;x=Math.imul(x^(x>>>15),0x846ca68b)>>>0;x=(x^(x>>>16))>>>0;
 return EVENTS[x%EVENTS.length];
}
class World {
 #config;#s;#history=[];
 constructor(raw){
  const c=config(raw);this.#config=Object.freeze({...c});
  this.#s={day:1,done:false,energy:8,freeHours:8,money:c.money,language:c.languageLevel,employed:false,jobDays:0,studyDays:0,applications:0,rejected:0,application:null,commitment:null,communityFulfilled:0,missed:0,peerMeetings:0,peerHelp:0,peerBusy:0,employer:{budget:c.employerBudget,hiring:false,wages:0},pendingPay:0,paidWages:0,community:{budget:c.communityBudget,backlog:3,coveredByOthers:0},expensesUnpaid:0,taskHours:0,events:[],exogenous:null};this.#begin();
 }
 #begin(){
  const s=this.#s,c=this.#config;let events=[];const event=eventAt(c.seed,s.day,1);s.exogenous=event;
  events.push(event);
  if(s.pendingPay>0){s.money+=s.pendingPay;s.paidWages+=s.pendingPay;s.pendingPay=0;events.push('wages_paid')}
  s.energy=Math.min(8,s.energy+3);s.freeHours=8;
  s.employer.hiring=event==='hiring_open'||s.day%5===1;
  if(event==='funding'){s.employer.budget+=20;s.community.budget+=5}
  if(event==='expense'){const paid=Math.min(s.money,5);s.money-=paid;s.expensesUnpaid+=5-paid}
  if(event==='high_demand')s.community.backlog+=2;
  s.community.backlog+=1;
  if(s.day%7===0){const paid=Math.min(s.money,12);s.money-=paid;s.expensesUnpaid+=12-paid;events.push('weekly_expense')}
  if(s.application&&s.application.due===s.day){
   if(s.application.eligible&&s.employer.budget>=15){s.employed=true;events.push('job_offer')}
   else{s.rejected++;events.push('application_declined')}
   s.application=null;
  }
  // Peer availability is exogenous; actual help is conditional on prior shared activity.
  s.peerBusy=Math.max(0,s.peerBusy-1);
  if(event==='peer_available'&&s.peerMeetings>=1&&s.peerBusy===0&&s.community.backlog>0){
   s.community.backlog--;s.peerHelp++;s.peerBusy=2;events.push('peer_help')
  }
  // Community coordinator independently buys at most one service slot every third day.
  if(s.day%3===0&&s.community.budget>=2&&s.community.backlog>0){
   s.community.budget-=2;s.community.backlog--;s.community.coveredByOthers++;events.push('institution_cover')
  }
  if(s.commitment&&s.community.backlog===0){s.commitment=null;events.push('commitment_released')}
  if(s.employed&&s.employer.budget<15){s.employed=false;events.push('job_paused')}
  s.events=events;
 }
 #actions(){
  const s=this.#s,c=this.#config;
  if(s.done)return [];
  const actions=['rest'];
  if(s.energy>=2)actions.push('study');
  if(!s.application&&!s.employed&&s.employer.hiring&&s.energy>=1&&s.money>=c.applicationCost)actions.push('apply');
  if(s.employed&&s.energy>=4&&s.employer.budget>=15)actions.push('work');
  if(!s.commitment&&s.community.backlog>0&&s.energy>=1)actions.push('commit');
  const communityCost=Math.max(0,c.communityAccessCost-c.interpretationSupport*2);
  if(s.commitment&&s.community.backlog>0&&s.day<=s.commitment.due&&s.energy>=3&&s.money>=communityCost)actions.push('fulfill');
  if(s.energy>=1&&s.peerBusy===0)actions.push('meet');
  if(s.energy>=3&&s.money>=communityCost&&s.community.backlog>0)actions.push('community');
  return ACTIONS.filter(a=>actions.includes(a));
 }
 observe(){
  const s=this.#s,c=this.#config;
  // No seed, future event list, application eligibility snapshot, or NPC budgets.
  return deepFreeze({day:s.day,done:s.done,own:{money:s.money,energy:s.energy,freeHours:s.freeHours,language:s.language,employed:s.employed,applicationPending:!!s.application,applicationDue:s.application?.due??null,commitmentDue:s.commitment?.due??null,pendingPay:s.pendingPay},conditions:{jobOpen:s.employer.hiring,jobLanguageRequired:c.jobLanguageRequired,applicationCost:c.applicationCost,communityAccessCost:Math.max(0,c.communityAccessCost-c.interpretationSupport*2),interpretationSupport:c.interpretationSupport,communityBacklog:s.community.backlog,peerAvailable:s.peerBusy===0},relationships:{peerMeetings:s.peerMeetings,peerHelp:s.peerHelp,fulfilled:s.communityFulfilled,missed:s.missed},events:[...s.events],exogenous:s.exogenous,legalActions:this.#actions()});
 }
 step(action){
  ok(typeof action==='string'&&this.#actions().includes(action));
  const s=this.#s,c=this.#config;const before=this.observe();let hours=0;const notes=[];
  switch(action){
   case 'rest':hours=0;s.energy=Math.min(8,s.energy+3);break;
   case 'study':hours=2;s.energy-=2;s.language=Math.min(5,s.language+1);s.studyDays++;break;
   case 'apply':hours=1;s.energy-=1;s.money-=c.applicationCost;s.applications++;s.application={due:s.day+2,eligible:s.language>=c.jobLanguageRequired};notes.push('application_submitted');break;
   case 'work':hours=6;s.energy-=4;s.pendingPay+=15;s.employer.budget-=15;s.employer.wages+=15;s.jobDays++;notes.push('wages_earned');break;
   case 'commit':hours=1;s.energy-=1;s.commitment={due:s.day+2};notes.push('commitment_made');break;
   case 'fulfill':hours=3;s.energy-=3;s.money-=Math.max(0,c.communityAccessCost-c.interpretationSupport*2);s.communityFulfilled++;s.community.backlog--;s.commitment=null;notes.push('commitment_fulfilled');break;
   case 'meet':hours=2;s.energy-=1;s.peerMeetings++;s.peerBusy=2;notes.push('peer_met');break;
   case 'community':hours=3;s.energy-=3;s.money-=Math.max(0,c.communityAccessCost-c.interpretationSupport*2);s.community.backlog--;s.communityFulfilled++;notes.push('community_service');break;
  }
  if(s.commitment&&s.community.backlog===0){s.commitment=null;notes.push('commitment_released')}
  if(s.commitment&&s.day===s.commitment.due){s.missed++;s.commitment=null;notes.push('commitment_missed')}
  s.taskHours+=hours;s.freeHours=8-hours;
  if(s.day===30)s.done=true;
  const observedAfter=this.observe();
  const after=deepFreeze({...observedAfter,own:{...observedAfter.own,freeHours:8-hours},legalActions:[]});
  this.#history.push(deepFreeze({day:s.day,action,hours,notes,exogenous:s.exogenous,before,after}));
  if(s.done)return after;
  s.day++;this.#begin();return this.observe();
 }
 report(){
  const s=this.#s;
  // Explicit post-run report only. Never forward to the policy.
  ok(s.done);
  return deepFreeze(copy({day:s.day,metrics:{money:s.money,energy:s.energy,language:s.language,jobDays:s.jobDays,wages:s.employer.wages,paidWages:s.paidWages,pendingPay:s.pendingPay,studyDays:s.studyDays,applications:s.applications,rejected:s.rejected,applicationOutstanding:!!s.application,expensesUnpaid:s.expensesUnpaid,taskHours:s.taskHours,communityFulfilled:s.communityFulfilled,missed:s.missed,commitmentOutstanding:!!s.commitment,communityBacklog:s.community.backlog,communityCoveredByOthers:s.community.coveredByOthers,peerMeetings:s.peerMeetings,peerHelp:s.peerHelp,employerBudget:s.employer.budget,communityBudget:s.community.budget},history:this.#history}));
 }
}
function baseline(o){
 const a=o.legalActions;
 for(const x of ['fulfill','work'])if(a.includes(x))return x;
 if(o.own.language<o.conditions.jobLanguageRequired&&a.includes('study'))return 'study';
 for(const x of ['apply','meet','commit','community','rest'])if(a.includes(x))return x;
 fail();
}
function replay(c,actions){
 ok(!types.isProxy(actions)&&Array.isArray(actions)&&Object.getPrototypeOf(actions)===Array.prototype&&actions.length===30);
 const keys=Reflect.ownKeys(actions);ok(keys.length===31&&keys.every(k=>typeof k==='string'&&(k==='length'||/^(0|[1-9]|[12][0-9])$/.test(k))));
 const world=new World(c);for(let i=0;i<30;i++){const d=Object.getOwnPropertyDescriptor(actions,String(i));ok(d&&d.enumerable&&Object.hasOwn(d,'value'));world.step(d.value)}return world.report();
}
module.exports={World,defaults,baseline,replay,ACTIONS,eventAt};
