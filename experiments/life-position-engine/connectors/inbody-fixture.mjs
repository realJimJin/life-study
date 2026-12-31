const METRICS=Object.freeze({bodyMass:'kg',bodyFatPercentage:'%',leanBodyMass:'kg',skeletalMuscleMass:'kg'});
const SOURCES=Object.freeze(['synthetic.inbody_result_sheet','synthetic.healthkit']);
const PURPOSE='local_measurement_review';
// Fictional examples only. No provider endpoint, credentials, user records or access.
const FIXTURE=Object.freeze([
 {id:'fixture-1',source:SOURCES[0],measuredAt:'2025-02-03T10:00:00.000Z',values:{bodyMass:92,bodyFatPercentage:24,leanBodyMass:69.92,skeletalMuscleMass:34}},
 {id:'fixture-2',source:SOURCES[1],measuredAt:'2025-02-10T10:00:00.000Z',values:{bodyMass:91,bodyFatPercentage:23.5,leanBodyMass:69.615}},
]);
const fail=m=>{throw Error(m);};
const exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const selection=(xs,allowed)=>Array.isArray(xs)&&xs.length>0&&new Set(xs).size===xs.length&&Array.from(xs).every(x=>typeof x==='string'&&allowed.includes(x));
const timestamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const projectMeasurement=(r,name)=>Object.hasOwn(r.values,name)?{status:'measured',value:r.values[name],unit:METRICS[name]}:{status:'missing',value:null,unit:METRICS[name]};
export const INBODY_METRICS=METRICS;
export function createInBodyFixture({now=()=>Date.now()}={}){
 let consent=null,rows=[];
 function active(){if(consent&&now()>=Date.parse(consent.expiresAt)){consent=null;rows=[];}return !!consent;}
 function grant(input){
  if(!exact(input,['affirmative','purpose','sources','metrics','expiresAt'])||input.affirmative!==true||input.purpose!==PURPOSE||!selection(input.sources,SOURCES)||!selection(input.metrics,Object.keys(METRICS))||!timestamp(input.expiresAt)||Date.parse(input.expiresAt)<=now())fail('Explicit scoped local-review consent is required.');
  consent=structuredClone(input);rows=structuredClone(FIXTURE.filter(r=>consent.sources.includes(r.source)));return {status:'granted',synthetic:true};
 }
 function localMeasurements(){if(!active())fail('No active local-review consent.');return {synthetic:true,purpose:PURPOSE,storage:'ephemeral_local_only',measurements:rows.map(r=>({id:r.id,source:r.source,measuredAt:r.measuredAt,metrics:Object.fromEntries(consent.metrics.map(m=>[m,projectMeasurement(r,m)]))}))};}
 function withdraw(){consent=null;rows=[];return {status:'withdrawn',synthetic:true};}
 function telemetry(){return {adapter:'inbody_fixture',mode:'synthetic',status:active()?'local_review_enabled':'no_active_consent'};}
 function modelContext(){return {healthMeasurements:'not_shared',capacity:'requires_explicit_user_input'};}
 return Object.freeze({grant,localMeasurements,withdraw,telemetry,modelContext});
}
