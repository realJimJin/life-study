import {POSITION_CLAIMS} from './position-claims.mjs';
// Local, read-only hand-of-life facts. No provider tokens, full messages, or action tools.
const copy=structuredClone, obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const fail=m=>{throw Error(m)};
const sources=new Set(['time','money','opportunities','capability','relationships','capacity','values']);
const sourceKinds={
 time:['busy_window','commitment','deadline'],
 money:['available_cash','recurring_expense','obligation','confirmed_income'],
 opportunities:['application_status','offer','grant_status','deadline'],
 capability:['artifact_status','skill_evidence','milestone'],
 relationships:['invitation','commitment','contact_boundary'],
 capacity:['sleep_duration','activity_duration','self_reported_capacity'],
 values:['goal','boundary','priority','risk_tolerance','identity_context','usable_time']
};
for(const [kind,c] of Object.entries(POSITION_CLAIMS))sourceKinds[c.source].push(kind);
const safeId=v=>typeof v==='string'&&/^[a-zA-Z0-9:_-]{1,120}$/.test(v);
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const dense=(a,max=5000)=>Array.isArray(a)&&a.length<=max&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);
const bounded=v=>typeof v==='string'?v.length>0&&v.length<=300:typeof v==='number'?Number.isFinite(v)&&Math.abs(v)<=1e9:typeof v==='boolean';
export function newSnapshot(now){if(!date(now))fail('Invalid snapshot time');return{schema:1,createdAt:now,facts:[],grants:[]}}
export function grantSource(s,{source,scopeId,allowedKinds,expiresAt,approvedAt}){
 if(!sources.has(source)||!safeId(scopeId)||!dense(allowedKinds,100)||!allowedKinds.length||new Set(allowedKinds).size!==allowedKinds.length||allowedKinds.some(k=>!sourceKinds[source].includes(k))||!date(expiresAt)||!date(approvedAt)||approvedAt>=expiresAt||approvedAt<s.createdAt)fail('Invalid scope grant');
 if(s.grants.some(g=>g.scopeId===scopeId))fail('Scope already exists');
 return {...s,grants:[...s.grants,{source,scopeId,allowedKinds:[...allowedKinds],expiresAt,approvedAt,revoked:false}]};
}
export function proposeFact(s,f,now){
 const keys=['factId','kind','subject','value','unit','source','sourceRef','scopeId','observedAt','expiresAt','verification','inputFactIds'];
 if(!obj(f)||Object.keys(f).length!==keys.length||keys.some(k=>!Object.hasOwn(f,k))||!date(now)||now<s.createdAt||!safeId(f.factId)||!safeId(f.subject)||!safeId(f.sourceRef)||!safeId(f.scopeId)||!sources.has(f.source)||!sourceKinds[f.source].includes(f.kind)||!date(f.observedAt)||!date(f.expiresAt)||f.observedAt>now||f.expiresAt<=f.observedAt||f.expiresAt<=now||!['observed','userAuthored','hypothesis','unknown'].includes(f.verification)||typeof f.unit!=='string'||f.unit.length>30||!dense(f.inputFactIds,5000)||new Set(f.inputFactIds).size!==f.inputFactIds.length||f.inputFactIds.some(id=>!s.facts.some(x=>x.factId===id)))fail('Invalid fact');
 if(f.inputFactIds.some(id=>s.facts.some(x=>x.factId===id&&x.kind===f.kind&&x.subject===f.subject)))fail('Same-group dependency is not supported');
 const typed=POSITION_CLAIMS[f.kind];if(typed&&(typed.source!==f.source||typed.unit!==f.unit))fail('Typed source or unit mismatch');if(f.verification==='unknown'?f.value!==null:typed?!typed.validate(f.value):!bounded(f.value))fail('Unknown must be null; use minimal typed value');
 if(f.verification==='userAuthored'&&f.source!=='values')fail('Only explicit user statement can set values');
 if(f.source==='values'&&f.verification!=='userAuthored'&&f.verification!=='unknown')fail('Values cannot be inferred from connector evidence');
 if(f.kind==='available_cash'&&(f.verification!=='unknown'&&(typeof f.value!=='number'||f.value<0||f.unit!=='USD')))fail('Available cash must be nonnegative USD; unknown is not zero');
 if(s.facts.some(x=>x.factId===f.factId))fail('Duplicate fact');
 const g=s.grants.find(g=>g.scopeId===f.scopeId&&g.source===f.source&&!g.revoked&&g.approvedAt<=now&&g.expiresAt>now&&g.allowedKinds.includes(f.kind));
 if(!g||f.expiresAt>g.expiresAt)fail('Read outside consent scope');
 return {...s,facts:[...s.facts,{...copy(f),review:'pending',proposedAt:now,confirmedAt:null}]};
}
export function reviewFact(s,factId,choice,now){if(!date(now)||now<s.createdAt||!['confirm','dismiss'].includes(choice))fail('Invalid review');const f=s.facts.find(x=>x.factId===factId);if(!f||f.review!=='pending')fail('No pending fact');const g=s.grants.find(x=>x.scopeId===f.scopeId&&!x.revoked&&x.approvedAt<=now&&x.expiresAt>now);if(now<f.proposedAt||now<f.observedAt)fail('Review predates proposal');if(choice==='confirm'&&POSITION_CLAIMS[f.kind]&&f.inputFactIds.some(id=>!compileFacts(s,now).effectiveFactIds.includes(id)))fail('Typed claim dependencies must be effective before review');if(choice==='confirm'&&(!g||f.expiresAt<=now||f.verification==='unknown'||f.verification==='hypothesis'))fail('Cannot confirm stale or hypothetical data');return {...s,facts:s.facts.map(x=>x.factId===factId?{...x,review:choice==='confirm'?'confirmed':'dismissed',confirmedAt:choice==='confirm'?now:null}:x)}}
export function withdrawFact(s,factId,now){if(!date(now)||now<s.createdAt)fail('Invalid withdrawal time');const f=s.facts.find(x=>x.factId===factId);if(!f||f.review!=='confirmed'||f.confirmedAt>now||f.withdrawnAt)fail('No confirmed fact to withdraw');return {...s,facts:s.facts.map(x=>x.factId===factId?{...x,withdrawnAt:now}:x)}}
export function revokeSource(s,scopeId){if(!s.grants.some(g=>g.scopeId===scopeId))fail('Unknown scope');const removed=new Set(s.facts.filter(f=>f.scopeId===scopeId).map(f=>f.factId));for(const f of s.facts)if(f.inputFactIds.some(id=>removed.has(id)))removed.add(f.factId);return {...s,grants:s.grants.map(g=>g.scopeId===scopeId?{...g,revoked:true}:g),facts:s.facts.filter(f=>!removed.has(f.factId))}}
export function compileFacts(s,now){
 if(!date(now)||now<s.createdAt)fail('Invalid plan time');const groups=new Map(),unavailable=[],validIds=new Set(),conflicts=[],confirmed=[],byId=new Map(s.facts.map(f=>[f.factId,f])),groupKey=f=>f.kind+'|'+f.subject;
 const excluded=(f,reason)=>unavailable.push({factId:f.factId,kind:f.kind,reason});
 for(const f of s.facts){if(f.review==='dismissed')continue;if(f.withdrawnAt&&f.withdrawnAt<=now){excluded(f,'withdrawn');continue}const grant=s.grants.find(g=>g.scopeId===f.scopeId&&!g.revoked&&g.approvedAt<=now&&g.expiresAt>now);let reason=!grant?'scope_expired_or_revoked':f.expiresAt<=now?'stale':f.review!=='confirmed'?'not_confirmed':!date(f.proposedAt)||!date(f.confirmedAt)||f.observedAt>now||f.proposedAt>now||f.confirmedAt>now?'not_yet_observed_or_confirmed':null;if(reason){excluded(f,reason);continue}const k=groupKey(f);(groups.get(k)??(groups.set(k,[]),groups.get(k))).push(f)}
 const candidates=new Set([...groups.values()].flat().map(f=>f.factId));let removed=true;while(removed){removed=false;for(const [key,group] of groups){const keep=[];for(const f of group){if(f.inputFactIds.some(id=>!candidates.has(id))){candidates.delete(f.factId);excluded(f,'dependency_unavailable');removed=true}else keep.push(f)}if(keep.length)groups.set(key,keep);else groups.delete(key)}}
 const canonical=x=>Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;const pending=new Map(groups),resolved=new Set(),conflictIds=new Set();
 while(pending.size){let changed=false;for(const [key,group] of pending){const dependencies=new Set(group.flatMap(f=>f.inputFactIds.map(id=>byId.get(id)).filter(Boolean).map(groupKey)).filter(k=>groups.has(k)));if([...dependencies].some(k=>!resolved.has(k)))continue;const eligible=[];for(const f of group){if(f.inputFactIds.some(id=>!validIds.has(id))){excluded(f,f.inputFactIds.some(id=>conflictIds.has(id))?'dependency_conflicted':'dependency_unavailable');continue}eligible.push(f)}if(new Set(eligible.map(f=>JSON.stringify([canonical(f.value),f.unit]))).size>1){conflicts.push({key,factIds:eligible.map(f=>f.factId)});eligible.forEach(f=>conflictIds.add(f.factId))}else if(eligible.length){eligible.forEach(f=>validIds.add(f.factId));confirmed.push(copy(eligible.sort((a,b)=>b.observedAt.localeCompare(a.observedAt)||a.factId.localeCompare(b.factId))[0]))}pending.delete(key);resolved.add(key);changed=true}if(!changed){for(const group of pending.values())for(const f of group)excluded(f,'cyclic_dependency_group');break}}
 return {schema:1,asOf:now,confirmed,conflicts,unavailable,effectiveFactIds:[...validIds],conditional:true};
}
