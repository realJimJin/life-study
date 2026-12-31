export const MOVES={A:'Help this week, ask for rotation',B:'Offer one Saturday a month',C:'Decline weekly translation; offer a smaller task'};
export const WORDS={A:'I can do this Saturday. Could we rotate the rest?',B:'I can offer one Saturday a month.',C:'I can’t commit every week, but I can help with a smaller task.'};
export const REPLIES={accept:'The organization accepts the stated offer.',push_back:'The organization asks for more Saturdays.',no_reply:'No reply is observed.'};
export const SUPPORT=['none','rotation','funded'];
export const horizons=[7,30,90];
export function project({horizon=30,move='A',response='accept',support='none',freeSaturdayHours=6,protectedHours=4,translationHours=2,unavailableWeeks=[]}={}){
 if(!horizons.includes(horizon)||!Object.hasOwn(MOVES,move)||!Object.hasOwn(REPLIES,response)||!SUPPORT.includes(support)||![freeSaturdayHours,protectedHours,translationHours].every(Number.isSafeInteger)||freeSaturdayHours<0||protectedHours<0||protectedHours>freeSaturdayHours||translationHours<1||translationHours>24||freeSaturdayHours>24||!Array.isArray(unavailableWeeks)||unavailableWeeks.some(w=>!Number.isInteger(w)||w<0||w>12))throw Error('Invalid position');
 const blocked=new Set(unavailableWeeks),events=[],weeks=[];const add=(day,kind,detail)=>events.push({day,kind,detail});
 add(1,'user_move',WORDS[move]);add(2,'assumed_org_response',REPLIES[response]);
 if(response==='push_back')add(2,'scripted_continuation','Restate the stated limit; make no new promise.');
 if(response==='no_reply')add(2,'scripted_continuation','Do not presume agreement.');
 let asyncHours=0,smallTask='not_offered';if(move==='C'){smallTask=response==='accept'?'completed':'unconfirmed';if(smallTask==='completed'){asyncHours=1;add(3,'smaller_task','Complete one-hour asynchronous task; no Saturday translation coverage assumed.')}}
 for(let day=6,k=0;day<=horizon;day+=7,k++){
  const free=k%4===0&&!blocked.has(k),available=free?freeSaturdayHours:0,reserve=free?protectedHours:0,budget=available-reserve;
  const offered=move==='A'?k===0:move==='B'&&k%4===0;const promised=offered&&(move==='A'||response==='accept');const personal=promised&&budget>=translationHours?1:0;
  const missed=promised&&!personal?1:0;const outside=promised&&budget<translationHours?translationHours-budget:0;
  const org=personal?0:support==='funded'?1:support==='rotation'&&(k%4===1||k%4===2)?1:0;
  const row={week:k+1,day,availableHours:available,protectedHours:reserve,volunteerBudget:budget,offered,promise:promised?'confirmed':offered?'unconfirmed':'none',personalCoverage:personal,organizationCoverage:org,uncovered:1-personal-org,personalHours:personal*translationHours,remainingFreeHours:available-personal*translationHours,missedPromise:missed,shortfallHours:outside};weeks.push(row);
  add(day,'saturday_request',row);if(missed)add(day,'missed_confirmed_promise','Insufficient unprotected time; no automatic overwork.');
 }
 const sum=key=>weeks.reduce((n,w)=>n+w[key],0);return {schemaVersion:1,fictional:true,projection:'conditional_not_prediction',assumptions:{horizon,move,response,support,freeSaturdayHours,protectedHours,translationHours,unavailableWeeks:[...blocked].sort((a,b)=>a-b)},weeks,events,summary:{requests:weeks.length,confirmedPromises:weeks.filter(w=>w.promise==='confirmed').length,unconfirmedOffers:weeks.filter(w=>w.promise==='unconfirmed').length,personalCoverage:sum('personalCoverage'),organizationCoverage:sum('organizationCoverage'),uncovered:sum('uncovered'),missedPromises:sum('missedPromise'),shortfallHours:sum('shortfallHours'),personalSaturdayHours:sum('personalHours'),protectedHours:sum('protectedHours'),remainingFreeHours:sum('remainingFreeHours'),asyncHours,smallTask}};
}
export const evaluate=(position={})=>Object.keys(MOVES).flatMap(move=>Object.keys(REPLIES).flatMap(response=>SUPPORT.map(support=>project({...position,move,response,support}))));
