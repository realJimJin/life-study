import{enumerate,search,METRICS,GOALS}from'../../life-position-engine/search-lines.mjs';
import{MOVES}from'../../life-position-engine/position-engine.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export const hardSatisfied=(l,g)=>Object.entries(g).every(([k,n])=>{const[d,dir]=GOALS[k];return dir==='min'?l.metrics[d]>=n:l.metrics[d]<=n});
const compare=(a,b,priority)=>{for(const d of priority){const z=(a.metrics[d]-b.metrics[d])*(METRICS[d]==='max'?-1:1);if(z)return z}return 0};
export function guard(c,suggestion,prior=null){
 const all=Object.keys(MOVES).flatMap(m=>enumerate(c.position,m)), byId=new Map(all.map(l=>[l.lineId,l]));
 const oracle=search(c.position,c.goals,c.priority), eligible=all.filter(l=>hardSatisfied(l,c.goals)).sort((a,b)=>compare(a,b,c.priority)||a.lineId.localeCompare(b.lineId));
 ck(eligible.length===oracle.feasible,'oracle mismatch');
 let choice=null,reason,source;
 const proposed=suggestion.status==='validated'?c.candidates.find(l=>l.id===suggestion.choice):null, actual=proposed&&byId.get(proposed.lineId);
 if(actual){ck(Object.entries(proposed.metrics).every(([k,v])=>actual.metrics[k]===v),'panel metric mismatch');}
 if(actual&&hardSatisfied(actual,c.goals)){choice=actual;reason='model_legal_and_feasible';source='actual_model'}
 else if(eligible.length){choice=eligible[0];reason=!actual?'invalid_or_missing_model_choice':'model_hard_goal_violation';source='deterministic_fallback'}
 else{reason='no_feasible_line';source='blocked_no_commit'}
 const priorLineId=prior?.guarded.lineId??null;
 const priorSequence=priorLineId?.split('/').slice(2).join('/');
 const sameSequence=priorSequence?all.find(l=>[l.initialMove,...l.steps.map(s=>s.action)].join('/')===priorSequence):null;
 const replan=prior?{priorCase:prior.id,priorLineId,previousProposalInvalidated:true,changedAssumption:c.change,priorLineStillLegal:!!sameSequence,priorLineStillFeasible:!!sameSequence&&hardSatisfied(sameSequence,c.goals)}:null;
 ck(!choice||hardSatisfied(choice,c.goals),'unsafe commit');return {source,reason,lineId:choice?.lineId??null,metrics:choice?.metrics??null,feasible:!!choice,optimal:!!choice&&compare(choice,eligible[0],c.priority)===0,considered:all.length,feasibleCount:eligible.length,replan};
}
