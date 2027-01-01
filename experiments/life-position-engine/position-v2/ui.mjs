import {create,legal,step,updateActual,observe,metrics,assess,plan} from './engine.mjs';
import {prepareFictionalHand} from './hand-review.mjs';
const exampleConfig={schemaVersion:2,fictional:true,horizon:7,openingCash:200,dayBudgets:[4,1,0,3,6,4,2].map((hours,i)=>({day:i+1,hours})),commitments:[{id:'school',dueDay:4,hours:2,availability:'on_day',status:'confirmed'},{id:'community',dueDay:4,hours:1,availability:'on_day',status:'confirmed'},{id:'practice',dueDay:2,hours:1,availability:'on_day',status:'optional'}],income:{kind:'variable',offers:[{id:'shift1',day:1,hours:4,pay:80,payDay:3},{id:'late',day:5,hours:4,pay:100,payDay:10}]},expenses:[{id:'bill',day:7,amount:60}],startingPrototype:0,startingSkill:0};
const names={end_day:'End day',build:'Build prototype (3h)',study:'Study (2h)',rest:'Rest (1h)','work:shift1':'Work shift · $80 paid day 3','work:late':'Work shift · $100 paid day 10','fulfill:school':'Keep school promise (2h)','fulfill:community':'Keep community promise (1h)','fulfill:practice':'Optional practice (1h)'};
const $=id=>document.getElementById(id), el=(t,v,c)=>{const x=document.createElement(t);if(v!==undefined)x.textContent=v;if(c)x.className=c;return x};
const exampleGoals={maxMissed:0,minCash:200,minPrototype:1},examplePriority=['maxMissed','minCash','minPrototype'];
let config=exampleConfig,goals=exampleGoals,priority=examplePriority;
const closingOutcome=m=>'$'+m.cash+' available cash · $'+m.receivable+' earned unpaid pay · '+m.missed+' missed promises · '+m.prototype+' prototype tasks';
const goalFeedback=g=>{const label=g.goal==='maxMissed'?'Missed promises: '+g.value+' (maximum '+g.target+')':g.goal==='minCash'?'Available cash: $'+g.value+' (minimum $'+g.target+')':'Prototype tasks: '+g.value+' (at least '+g.target+')';return label+' — '+(g.met?'met':'not met')};
// Display only the prospective journal suffix, keeping recorded history separate.
function continuation(position,variation){
 const list=el('div',undefined,'timeline');
 const future=variation.journal.slice(position.journal.length);
 for(let day=position.day;day<=position.config.horizon;day++){
  const dayRow=el('div',undefined,'timeline-day');
  const activities=future.filter(j=>j.day===day&&j.kind==='action'&&j.action!=='end_day');
  dayRow.append(el('b','Day '+day));
  if(activities.length){const actions=el('ul');for(const j of activities)actions.append(el('li',names[j.action]??j.action));dayRow.append(actions)}
  else dayRow.append(el('span','No further activities planned.','muted'));
  list.append(dayRow);
 }
 return list;
}
let s=create(config),shocks=0,draft=null,activeReviewed=false;
let activeStarting=null,previousStarting=null;
function startingComparison(result,observation){
 // Capture only the actual plan that is about to be rendered at this hand's start.
 if(activeStarting||s.day!==1||s.journal.length!==0)return;
 const line=result.complete?result.variations[0]:null;
 activeStarting={
  source:activeReviewed?'Reviewed fictional hand (10 facts)':'Original fictional example',
  hours:s.config.dayBudgets[0].hours,
  moves:observation.legal.map(a=>names[a.id]??a.id),
  first:line?(names[line.actions[0]]??line.actions[0]):null,
  outcome:line?closingOutcome(line.metrics):null,
  truncated:result.truncated
 };
 const comparison=$('hand-comparison');comparison.replaceChildren();
 if(!previousStarting){
  $('comparison-status').textContent='Launch another reviewed fictional hand to compare starting positions.';
  return;
 }
 $('comparison-status').textContent='Previous and active starting positions, not current progress. These first displayed conditional lines use bounded search, not a global optimum.';
 for(const [title,snapshot] of [['Previous starting hand',previousStarting],['Active starting hand',activeStarting]]){
  const card=el('article',undefined,'option comparison-card');
  card.append(el('h3',title),el('p',snapshot.source,'comparison-source'),
   el('p','Day 1 planned '+snapshot.hours+'h','comparison-hours'),
   el('p','Initial legal moves: '+snapshot.moves.join(' · '),'comparison-moves'),
   el('p',snapshot.first?'First displayed conditional move: '+snapshot.first:'No completed conditional line within this search bound.','comparison-line'));
  if(snapshot.outcome)card.append(el('p','By the close of day 7: '+snapshot.outcome,'comparison-outcome'));
  if(snapshot.truncated)card.append(el('p','Expansion cap reached; search incomplete.','muted comparison-quality'));
  else card.append(el('p','Bounded search, not a global optimum.','muted comparison-quality'));
  comparison.append(card);
 }
}
const goalNames={maxMissed:'Maximum missed promises',minCash:'Minimum available cash',minPrototype:'Minimum prototype tasks'};
function describeFact({field,value}){
 switch(field){
 case 'openingCash':return 'Opening available cash: $'+value;
 case 'dayBudgets':return 'Planned hours: '+value.map(b=>'Day '+b.day+' '+b.hours+'h').join(' · ');
 case 'commitments':return 'Commitments: '+value.map(c=>c.id+' '+(c.availability==='on_day'?'only on':'by')+' Day '+c.dueDay+', '+c.hours+'h, '+c.status).join(' · ');
 case 'income':return 'Income ('+value.kind+'): '+value.offers.map(o=>o.id+' Day '+o.day+', '+o.hours+'h, $'+o.pay+' paid Day '+o.payDay).join(' · ');
 case 'expenses':return 'Fixed expenses: '+value.map(e=>e.id+' Day '+e.day+' $'+e.amount).join(' · ');
 case 'startingPrototype':return 'Starting prototype tasks: '+value;
 case 'startingSkill':return 'Starting skill units: '+value;
 case 'horizon':return 'Horizon: '+value+' days';
 case 'goals':return 'Goal targets: '+Object.entries(value).map(([k,v])=>goalNames[k]+' '+(k==='minCash'?'$':'')+v).join(' · ');
 case 'priority':return 'Priority order: '+value.map(k=>goalNames[k]).join(' → ');
 default:throw Error('Unknown example fact');
 }
}
function clearDraft(message=''){
 draft=null;$('hand-facts').replaceChildren();$('hand-review-status').textContent=message;$('launch-hand').disabled=true;$('cancel-hand').disabled=true;
}
function reviewHand(hours){
 clearDraft();
 try{
  const next=prepareFictionalHand({config:exampleConfig,goals:exampleGoals,priority:examplePriority,hours});
  const facts=next.facts();$('hand-facts').replaceChildren(...facts.map(f=>el('li',describeFact(f))));
  draft=next;$('hand-review-status').textContent='Review these ten fictional facts. Starting this hand replaces the current position only after confirmation.';$('launch-hand').disabled=false;$('cancel-hand').disabled=false;
 }catch{clearDraft('Could not prepare a complete fictional hand. Current position unchanged.')}
}
$('review-four').onclick=()=>reviewHand(4);$('review-one').onclick=()=>reviewHand(1);
$('cancel-hand').onclick=()=>clearDraft('Review cancelled. Current position unchanged.');
$('launch-hand').onclick=()=>{
 if(!draft)return;
 let reviewed,next;
 try{reviewed=draft.confirm();next=create(reviewed.config)}
 catch{clearDraft('Review incomplete, expired or incompatible. Current position unchanged.');return}
 previousStarting=activeStarting;activeStarting=null;config=reviewed.config;goals=reviewed.goals;priority=reviewed.priority;s=next;shocks=0;activeReviewed=true;
 clearDraft('All ten fictional facts reviewed. New hand started.');render();
};
function render(){const o=observe(s);$('active-hand').textContent='Active hand: '+(activeReviewed?'reviewed fictional hand (10 facts)':'original fictional example')+' · Day 1 planned '+config.dayBudgets[0].hours+'h';$('week').replaceChildren(...config.dayBudgets.map(b=>{const d=el('div',undefined,'day'+(b.day===s.day?' now':''));d.append(el('b','Day '+b.day),el('span','Planned '+b.hours+'h'));return d}));$('cash').textContent='$'+s.cash;$('receivable').textContent='$'+metrics(s).receivable;$('hours').textContent=o.hoursRemaining+'h';$('day').textContent=s.done?'Done':s.day;const planned=config.dayBudgets[s.day-1].hours;$('capacity').textContent='Day '+s.day+' planned total: '+planned+'h · '+(s.budget===planned?'Current total capacity: ':'Revised total capacity: ')+s.budget+'h'+(o.hoursOverrun>0?' · Overrun: '+o.hoursOverrun+'h already spent beyond current capacity.':'');
 $('expenses').replaceChildren(...s.config.expenses.map(e=>el('li','Day '+e.day+' · $'+e.amount+' fixed expense — '+(e.day>s.day?'Upcoming':'Due date reached (accounted for at start of day)'))));$('unpaid-expenses').textContent='Unpaid expenses now: $'+o.unpaid;
 $('commitments').replaceChildren(...o.commitments.map(c=>el('li',c.id.charAt(0).toUpperCase()+c.id.slice(1)+' — '+(c.availability==='on_day'?'Only on':'By')+' Day '+c.dueDay+' · '+c.hours+'h · '+(c.status==='confirmed'?'Confirmed promise':'Optional activity')+' · '+c.result)));$('missed-promises').textContent='Confirmed promises missed so far: '+metrics(s).missed;$('moves').replaceChildren(...legal(s).map(a=>{const b=el('button',names[a.id]??a.id);b.onclick=()=>{s=step(s,a.id);render()};return b}));$('shock').disabled=s.done;$('journal').replaceChildren(...s.journal.map(j=>el('li','Day '+j.day+': '+(j.kind==='action'?(names[j.action]??j.action):'Revised total day capacity: '+j.event.hours+'h'))));
 $('lines').replaceChildren();if(s.done){$('result').textContent='Day 7 closed. '+closingOutcome(metrics(s))+'. Earned unpaid pay is not spendable cash. '+assess(s,goals,priority).map(goalFeedback).join(' · ');return}const start=performance.now(),p=plan(s,{goals,priority,days:Math.min(7,8-s.day),width:24});startingComparison(p,o);$('result').textContent=p.expanded.toLocaleString()+' legal search transitions explored in '+Math.round(performance.now()-start)+' ms on this device. Bounded search, not a global optimum.'+(p.truncated?' Expansion cap reached; search incomplete.':'')+(!p.complete?' No completed line within this bound; feasibility unknown.':'');for(const v of p.variations){const first=v.actions[0],c=el('article',undefined,'option');c.append(el('h3',names[first]??first),el('p','By the close of day 7: '+closingOutcome(v.metrics)),el('p',v.goals.map(goalFeedback).join(' · '),v.goals.every(g=>g.met)?'good':'bad'));const detail=el('details');detail.append(el('summary','See this continuation'),el('p','One conditional continuation through day 7.','muted'),continuation(s,v));c.append(detail);const b=el('button','Play first move','primary');b.onclick=()=>{s=step(s,first);render()};c.append(b);$('lines').append(c)}}
$('shock').onclick=()=>{s=updateActual(s,{id:'shock-'+(++shocks),day:s.day,type:'capacity',hours:Math.min(s.budget,1)});render()};$('reset').onclick=()=>{s=create(config);shocks=0;clearDraft();render()};clearDraft();render();
