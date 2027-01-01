import {createPositionEvidenceSession} from '../connectors/source-to-position.mjs';
import {POSITION_CLAIMS} from '../connectors/position-claims.mjs';

const fields=Object.values(POSITION_CLAIMS).map(c=>c.field);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const deny=()=>{throw Error('All ten reviewed fictional facts must compile before starting a hand')};

// The existing session remains the authority on reviewed synthetic facts.
// No data is read from accounts, stored, or inferred from identity.
export function requireReviewedHand(result,expected){
 if(!result?.ok||result.fictional!==true||!result.conditional||
   Object.keys(result.provenance??{}).length!==fields.length||
   fields.some(field=>!Object.hasOwn(result.provenance,field)||result.provenance[field].factId!==expected[field]))deny();
 return result;
}

export function prepareFictionalHand({config,goals,priority,hours,clock=()=>new Date().toISOString()}){
 if(![1,4].includes(hours)||config?.fictional!==true||config.horizon!==7)deny();
 const values={...structuredClone(config),goals:structuredClone(goals),priority:structuredClone(priority)};
 values.dayBudgets[0].hours=hours;
 const now=clock(),expiry=new Date(Date.parse(now)+10*60*1000).toISOString();
 const session=createPositionEvidenceSession({scenarioId:'fictional-hand-'+hours,fictional:true,clock});
 const grants={},expected={};
 for(const [kind,claim] of Object.entries(POSITION_CLAIMS)){
  if(!grants[claim.source])grants[claim.source]=session.grant({source:claim.source,allowedKinds:Object.entries(POSITION_CLAIMS).filter(([,c])=>c.source===claim.source).map(([k])=>k),expiresAt:expiry});
  const factId='example-'+claim.field;expected[claim.field]=factId;
  const input={factId,kind,value:values[claim.field],sourceRef:'local-fictional-example',observedAt:now,expiresAt:expiry,inputFactIds:[]};
  if(claim.source==='values')session.proposeUser(grants[claim.source],input);
  else session.requestAdapter(grants[claim.source]).propose(input);
 }
 const initial=session.pendingReviews();
 if(initial.pending.length!==fields.length)deny();
 const frozen=structuredClone(initial);
 let used=false;
 return Object.freeze({
  facts:()=>frozen.pending.map(({fact})=>({field:POSITION_CLAIMS[fact.kind].field,value:structuredClone(fact.value)})),
  // Called only by the host on the deliberate confirmation of every displayed fact.
  confirm(){
   if(used)deny();used=true;
   const fresh=session.pendingReviews();
   if(fresh.revision!==frozen.revision||!same(fresh.pending,frozen.pending))deny();
   for(const original of frozen.pending){
    const latest=session.pendingReviews();
    const pending=latest.pending.find(p=>p.fact.factId===original.fact.factId);
    if(!pending||pending.reviewToken!==original.reviewToken)deny();
    session.review(pending.fact.factId,'confirm',{revision:latest.revision,reviewToken:pending.reviewToken});
   }
   const result=requireReviewedHand(session.compile(),expected);
   for(const field of fields){
    const value=['goals','priority'].includes(field)?result[field]:result.config[field];
    if(!same(value,values[field]))deny();
   }
   return result;
  }
 });
}
