import {create,legal,step,updateActual,observe,metrics,assess,plan} from './engine.mjs';
const config={schemaVersion:2,fictional:true,horizon:7,openingCash:200,dayBudgets:[4,1,0,3,6,4,2].map((hours,i)=>({day:i+1,hours})),commitments:[{id:'school',dueDay:4,hours:2,availability:'on_day',status:'confirmed'},{id:'community',dueDay:4,hours:1,availability:'on_day',status:'confirmed'},{id:'practice',dueDay:2,hours:1,availability:'on_day',status:'optional'}],income:{kind:'variable',offers:[{id:'shift1',day:1,hours:4,pay:80,payDay:3},{id:'late',day:5,hours:4,pay:100,payDay:10}]},expenses:[{id:'bill',day:7,amount:60}],startingPrototype:0,startingSkill:0};
const names={end_day:'End day',build:'Build prototype (3h)',study:'Study (2h)',rest:'Rest (1h)','work:shift1':'Work shift · $80 paid day 3','work:late':'Work shift · $100 paid day 10','fulfill:school':'Keep school promise (2h)','fulfill:community':'Keep community promise (1h)','fulfill:practice':'Optional practice (1h)'};
const $=id=>document.getElementById(id), el=(t,v,c)=>{const x=document.createElement(t);if(v!==undefined)x.textContent=v;if(c)x.className=c;return x};
const goals={maxMissed:0,minCash:200,minPrototype:1},priority=['maxMissed','minCash','minPrototype'];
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
let s=create(config),shocks=0;
function render(){const o=observe(s);$('week').replaceChildren(...config.dayBudgets.map(b=>{const d=el('div',undefined,'day'+(b.day===s.day?' now':''));d.append(el('b','Day '+b.day),el('span','Planned '+b.hours+'h'));return d}));$('cash').textContent='$'+s.cash;$('receivable').textContent='$'+metrics(s).receivable;$('hours').textContent=o.hoursRemaining+'h';$('day').textContent=s.done?'Done':s.day;const planned=config.dayBudgets[s.day-1].hours;$('capacity').textContent='Day '+s.day+' planned total: '+planned+'h · '+(s.budget===planned?'Current total capacity: ':'Revised total capacity: ')+s.budget+'h'+(o.hoursOverrun>0?' · Overrun: '+o.hoursOverrun+'h already spent beyond current capacity.':'');
 $('expenses').replaceChildren(...s.config.expenses.map(e=>el('li','Day '+e.day+' · $'+e.amount+' fixed expense — '+(e.day>s.day?'Upcoming':'Due date reached (accounted for at start of day)'))));$('unpaid-expenses').textContent='Unpaid expenses now: $'+o.unpaid;
 $('commitments').textContent='Promises: '+s.commitments.map(c=>c.id+' (day '+c.dueDay+') '+c.result).join(' · ');$('moves').replaceChildren(...legal(s).map(a=>{const b=el('button',names[a.id]??a.id);b.onclick=()=>{s=step(s,a.id);render()};return b}));$('shock').disabled=s.done;$('journal').replaceChildren(...s.journal.map(j=>el('li','Day '+j.day+': '+(j.kind==='action'?(names[j.action]??j.action):'Revised total day capacity: '+j.event.hours+'h'))));
 $('lines').replaceChildren();if(s.done){$('result').textContent='Day 7 closed. '+closingOutcome(metrics(s))+'. Earned unpaid pay is not spendable cash. '+assess(s,goals,priority).map(goalFeedback).join(' · ');return}const start=performance.now(),p=plan(s,{goals,priority,days:Math.min(7,8-s.day),width:24});$('result').textContent=p.expanded.toLocaleString()+' legal search transitions explored in '+Math.round(performance.now()-start)+' ms on this device. Bounded search, not a global optimum.'+(p.truncated?' Expansion cap reached; search incomplete.':'')+(!p.complete?' No completed line within this bound; feasibility unknown.':'');for(const v of p.variations){const first=v.actions[0],c=el('article',undefined,'option');c.append(el('h3',names[first]??first),el('p','By the close of day 7: '+closingOutcome(v.metrics)),el('p',v.goals.map(goalFeedback).join(' · '),v.goals.every(g=>g.met)?'good':'bad'));const detail=el('details');detail.append(el('summary','See this continuation'),el('p','One conditional continuation through day 7.','muted'),continuation(s,v));c.append(detail);const b=el('button','Play first move','primary');b.onclick=()=>{s=step(s,first);render()};c.append(b);$('lines').append(c)}}
$('shock').onclick=()=>{s=updateActual(s,{id:'shock-'+(++shocks),day:s.day,type:'capacity',hours:Math.min(s.budget,1)});render()};$('reset').onclick=()=>{s=create(config);shocks=0;render()};render();
