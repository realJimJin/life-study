import {createIntake,record,current,pendingProposals,toPosition02} from './intake.mjs';
import {create,observe,assess,planFrom,GOALS} from '../position02/position-02.mjs';
const deny=(reason,details={})=>({ok:false,reason,...details});
const fields=['cash','dailyHours','weeklyCost','pay','prototype','mentorConsent','horizon','scenario','incomeOpportunity','numericGoals','commitments'];
const obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const canonical=x=>Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export const FIXED_ASSUMPTIONS='fictional-position02-mwf-four-hour-shifts-next-dawn-pay-fixed-obligations-and-hypothetical-events-v1';
export function bridgePosition02(state,{priority,acknowledgedAssumptions}={}){
 let validated=createIntake();try{if(!obj(state)||state.schemaVersion!==1||!Array.isArray(state.records)||state.records.length>5000)return deny('invalid_intake');for(const r of state.records){if(!obj(r))return deny('invalid_intake');const {id,supersedes,...input}=r;validated=record(validated,input);if(!same(validated.records.at(-1),{id,...input,supersedes}))return deny('invalid_lineage')}if(validated.nextId!==state.nextId)return deny('invalid_lineage')}catch{return deny('invalid_intake')}
 const c=current(validated,'synthetic'),pending=pendingProposals(validated,'synthetic');
 if(c.incomeOpportunity?.status==='confirmed'&&c.incomeOpportunity.value!=='reliable_shift')return deny('incompatible_income',{field:'incomeOpportunity'});
 const missing=fields.filter(k=>c[k]?.status!=='confirmed'),unreviewed=fields.filter(k=>pending[k]);if(missing.length||unreviewed.length)return deny('review_required',{missing,unreviewed});
 if(c.pay.value<=0)return deny('positive_confirmed_shift_pay_required',{field:'pay'});
 const goals=c.numericGoals.value;if(!obj(goals)||!Object.keys(goals).length||Object.keys(goals).some(k=>!Object.hasOwn(GOALS,k))||!Array.isArray(priority)||priority.length!==Object.keys(goals).length||new Set(priority).size!==priority.length||priority.some(k=>!Object.hasOwn(goals,k)))return deny('explicit_goal_priority_required');
 if(acknowledgedAssumptions!==FIXED_ASSUMPTIONS)return deny('fixed_fictional_assumptions_unacknowledged');
 const mapped=toPosition02(validated,{ackFixedFictionalAssumptions:true});if(!mapped.ok)return deny('intake_mapping_rejected',{details:mapped});
 const initial=create(mapped.config);const expected=initial.obligations.map(o=>({label:o.id,dueDay:o.due,hours:o.hours,status:o.status}));
 const normalize=xs=>xs.map(x=>({label:x.label,dueDay:x.dueDay,hours:x.hours,status:x.status})).sort((a,b)=>a.dueDay-b.dueDay||a.label.localeCompare(b.label));
 if(!same(normalize(c.commitments.value),normalize(expected)))return deny('fixed_obligations_mismatch',{expected});
 assess(initial,mapped.goals);return {ok:true,fictional:true,conditional:true,config:structuredClone(mapped.config),goals:structuredClone(mapped.goals),priority:[...priority],initialObservation:observe(initial),sourceFacts:{...mapped.sourceFacts,commitments:{id:c.commitments.id,confidence:c.commitments.confidence,observedAt:c.commitments.observedAt}},acknowledgedAssumptions:FIXED_ASSUMPTIONS,unmapped:mapped.unmapped.filter(x=>x!=='commitments'),limitations:['No personal facts mapped','Only compatible fictional recurring shift schedule','Goals are explicit host-reviewed choices; hypothetical future events are not forecasts']};
}
export function planBridgedPosition(state,options){const b=bridgePosition02(state,options);if(!b.ok)return b;return {...b,plan:planFrom(create(b.config),{goals:b.goals,priority:b.priority,days:b.config.horizon,width:24})}}
