import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,relative,isAbsolute} from 'node:path';

// Text/event seam for the actual fictional demo module. This small adapter
// deliberately does not model browser layout, accessibility or rendering.
class Element {
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.attrs={};this._text='';this.disabled=false;this.onclick=null;this.className='';}
  get id(){return this.attrs.id??''}
  set textContent(value){this._text=String(value);this.children=[]}
  get textContent(){return [this._text,...this.children.map(c=>c.textContent)].join(' ')}
  append(...children){for(let child of children){if(typeof child==='string'){const node=new Element('#text');node.textContent=child;child=node}this.children.push(child)}}
  replaceChildren(...children){this._text='';this.children=[];this.append(...children)}
  querySelectorAll(selector){const match=node=>selector.startsWith('#')?node.id===selector.slice(1):selector.startsWith('.')?node.className.split(/\s+/).includes(selector.slice(1)):node.tagName===selector.toUpperCase();return this.children.flatMap(node=>[...(match(node)?[node]:[]),...node.querySelectorAll(selector)])}
  querySelector(selector){return this.querySelectorAll(selector)[0]??null}
  click(){if(!this.disabled)this.onclick?.({target:this})}
}
function parseBody(html){
  const body=new Element('body'),stack=[body];
  const markup=html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1];assert.ok(markup,'demo body exists');
  for(const token of markup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<!--[\s\S]*?-->/g,'').match(/<[^>]+>|[^<]+/g)??[]){
    if(token.startsWith('</')){if(stack.length>1)stack.pop();continue}
    if(token.startsWith('<')){
      const tag=token.match(/^<([\w-]+)/);if(!tag)continue;
      const node=new Element(tag[1]);
      for(const attr of token.slice(tag[0].length).matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))node.attrs[attr[1]]=attr[2]??attr[3];
      node.className=node.attrs.class??'';stack.at(-1).append(node);
      if(!['br','hr','img','input','meta','link'].includes(tag[1])&&!token.endsWith('/>'))stack.push(node);
    }else stack.at(-1).append(token);
  }
  return body;
}
const body=parseBody(readFileSync(new URL('./index.html',import.meta.url),'utf8'));
globalThis.document={body,createElement:tag=>new Element(tag),getElementById:id=>body.querySelector('#'+id)};
await import('./ui.mjs');
const $=id=>document.getElementById(id),text=node=>(node?.textContent??'').replace(/\s+/g,' ').trim();
const click=(parent,label)=>{const button=parent.querySelectorAll('button').find(node=>text(node)===label);assert.ok(button,`missing button ${label}`);button.click()};
const reset=()=>{$('reset').click();assert.equal(text($('day')),'1')};
const end=()=>click($('moves'),'End day');
const moveNames=()=>$('moves').querySelectorAll('button').map(text);
const money=(cash,unpaid)=>{assert.equal(text($('cash')),'$'+cash);assert.equal(text($('receivable')),'$'+unpaid)};
const card=label=>{const found=$('lines').querySelectorAll('article').find(x=>text(x.querySelector('h3')).includes(label));assert.ok(found,`missing line ${label}`);return found};

test('seven-day branches and settlement distinguish available cash from earned unpaid pay',()=>{
  reset();money(200,0);assert.match(text(body.querySelector('.stats')), /available cash now/i);assert.match(text(body.querySelector('.stats')), /earned unpaid pay \(not spendable now\)/i);for(let i=0;i<4;i++)end();assert.equal(text($('day')),'5');
  const work=card('Work shift'),build=card('Build prototype');
  assert.match(text(work),/close of day 7: \$140 available cash · \$100 earned unpaid pay/i);
  assert.match(text(build),/close of day 7: \$140 available cash · \$0 earned unpaid pay/i);
  assert.match(text(work),/Missed promises: 2 \(maximum 0\).*not met/i);
  assert.match(text(work),/Available cash: \$140 \(minimum \$200\).*not met/i);
  assert.match(text(work),/Prototype tasks: 1 \(at least 1\) — met(?:\s|$)/i);
  assert.doesNotMatch(text(work),/\b(?:maxMissed|minCash|minPrototype)\b/);
  assert.match(text($('result')),/Bounded search, not a global optimum/i);
  click(work,'Play first move');money(200,100);assert.equal(text($('hours')),'2h');
  end();end();end();assert.equal(text($('day')),'Done');money(140,100);
  assert.match(text($('result')),/Day 7 closed.*\$140 available cash.*\$100 earned unpaid pay/i);
  assert.match(text($('result')),/not spendable cash/i);assert.equal($('shock').disabled,true);assert.deepEqual(moveNames(),[]);
  reset();money(200,0);click($('moves'),'Work shift · $80 paid day 3');money(200,80);end();end();money(280,0);
});

test('time disruption revises the day total without erasing spent work or creating remaining hours',()=>{
  reset();assert.equal(text($('hours')),'4h');assert.match(text($('week')),/Day 1 Planned 4h/i);
  assert.match(text($('capacity')),/planned total: 4h.*Current total capacity: 4h/i);assert.doesNotMatch(text($('capacity')),/Overrun:/i);
  $('shock').click();assert.equal(text($('hours')),'1h');assert.match(text($('capacity')),/planned total: 4h.*Revised total capacity: 1h/i);assert.doesNotMatch(text($('capacity')),/Overrun:/i);
  assert.match(text($('journal')),/Revised total day capacity: 1h/i);assert.deepEqual(moveNames(),['End day','Rest (1h)']);
  for(const [i,hours] of [4,1,0,3,6,4,2].entries())assert.match(text($('week').querySelectorAll('.day')[i]),new RegExp('Day '+(i+1)+' Planned '+hours+'h','i'));
  reset();click($('moves'),'Work shift · $80 paid day 3');$('shock').click();money(200,80);
  assert.equal(text($('hours')),'0h');assert.match(text($('capacity')),/planned total: 4h.*Revised total capacity: 1h.*Overrun: 3h/i);assert.deepEqual(moveNames(),['End day']);
  assert.match(text($('journal')),/Work shift.*\$80 paid day 3.*Revised total day capacity: 1h/i);
  end();assert.equal(text($('day')),'2');assert.equal(text($('hours')),'1h');assert.doesNotMatch(text($('capacity')),/Overrun:/i);
  reset();money(200,0);assert.equal(text($('hours')),'4h');assert.equal(text($('journal')),'');assert.match(text($('capacity')),/planned total: 4h/i);assert.doesNotMatch(text($('capacity')),/Overrun:/i);
});

test('both documented local entry pages reach interactive Position V2 and keep valid local anchors',()=>{
  const engine=fileURLToPath(new URL('../',import.meta.url));const experiments=resolve(engine,'..');const target=resolve(engine,'position-v2/index.html');
  const within=p=>{const r=relative(experiments,p);return !isAbsolute(r)&&r!=='..'&&!r.startsWith('../')};
  const anchors=page=>parseBody(readFileSync(page,'utf8')).querySelectorAll('a');
  const second=resolve(engine,'position02/index.html');
  assert.ok(anchors(second).some(a=>a.attrs.href==='../index.html'&&/Position 01/i.test(text(a))),'Position 02 back link');
  assert.ok(anchors(second).some(a=>a.attrs.href==='../position-v2/index.html'&&/interactive seven-day position/i.test(text(a))),'visible interactive position link');
  function reachable(entry){
    const queue=[entry],seen=new Set();
    while(queue.length){
      const page=queue.shift();if(seen.has(page))continue;seen.add(page);
      for(const anchor of anchors(page)){
        const href=anchor.attrs.href;if(!href||href.startsWith('#')||/^[a-z][a-z0-9+.-]*:/i.test(href)||href.startsWith('//'))continue;
        const local=resolve(dirname(page),href.split('#')[0]);assert.ok(within(local)&&existsSync(local),`invalid local link ${href} in ${relative(experiments,page)}`);
        assert.ok(text(anchor),`local link has no visible text: ${href}`);if(local.endsWith('.html'))queue.push(local);
      }
    }return seen;
  }
  for(const entry of [resolve(engine,'index.html'),resolve(engine,'position02/index.html')])assert.ok(reachable(entry).has(target),`interactive position unreachable from ${relative(experiments,entry)}`);
});

// Compare the displayed future with the actual engine's fictional example,
// independently replaying the events we click rather than reading UI state.
test('conditional continuation lists every remaining day in chronological action order',async()=>{
  const {create,step,updateActual,plan}=await import('./engine.mjs');
  const config={schemaVersion:2,fictional:true,horizon:7,openingCash:200,
    dayBudgets:[4,1,0,3,6,4,2].map((hours,i)=>({day:i+1,hours})),
    commitments:[{id:'school',dueDay:4,hours:2,availability:'on_day',status:'confirmed'},{id:'community',dueDay:4,hours:1,availability:'on_day',status:'confirmed'},{id:'practice',dueDay:2,hours:1,availability:'on_day',status:'optional'}],
    income:{kind:'variable',offers:[{id:'shift1',day:1,hours:4,pay:80,payDay:3},{id:'late',day:5,hours:4,pay:100,payDay:10}]},
    expenses:[{id:'bill',day:7,amount:60}],startingPrototype:0,startingSkill:0};
  const labels={end_day:'End day',build:'Build prototype (3h)',study:'Study (2h)',rest:'Rest (1h)','work:shift1':'Work shift · $80 paid day 3','work:late':'Work shift · $100 paid day 10','fulfill:school':'Keep school promise (2h)','fulfill:community':'Keep community promise (1h)','fulfill:practice':'Optional practice (1h)'};
  const check=state=>{
    const planned=plan(state,{goals:{maxMissed:0,minCash:200,minPrototype:1},priority:['maxMissed','minCash','minPrototype'],days:8-state.day,width:24});
    assert.ok(planned.complete);
    assert.equal($('lines').querySelectorAll('article').length,planned.variations.length);
    for(const variation of planned.variations){
      const branch=card(labels[variation.actions[0]]),details=branch.querySelector('details');
      assert.ok(details);assert.match(text(details),/conditional continuation/i);
      assert.match(text(branch),/close of day 7/i);
      assert.ok(text(branch).includes('$'+variation.metrics.cash+' available cash'));
      assert.ok(text(branch).includes('$'+variation.metrics.receivable+' earned unpaid pay'));
      assert.ok(text(branch).includes(variation.metrics.missed+' missed promises'));
      assert.ok(text(branch).includes(variation.metrics.prototype+' prototype tasks'));
      const days=details.querySelectorAll('.timeline-day');
      const future=variation.journal.slice(state.journal.length);
      assert.deepEqual(future.map(entry=>entry.action),variation.actions);
      assert.ok(future.every(entry=>entry.kind==='action'));
      assert.deepEqual(days.map(row=>text(row.querySelector('b'))),Array.from({length:8-state.day},(_,i)=>'Day '+(i+state.day)));
      for(const [i,row] of days.entries()){
        const expected=future.filter(entry=>entry.day===i+state.day&&entry.action!=='end_day').map(entry=>labels[entry.action]);
        assert.ok(expected.every(Boolean),'known example activity');
        assert.deepEqual(row.querySelectorAll('li').map(text),expected);
        if(!expected.length)assert.match(text(row),/No further activities planned/i);
      }
      assert.doesNotMatch(text(details),/Revised total day capacity/i);
    }
    assert.match(text($('result')),/Bounded search, not a global optimum/i);
  };
  reset();let state=create(config);check(state);card('Work shift');card('Build prototype');
  $('shock').click();state=updateActual(state,{id:'shock-1',day:1,type:'capacity',hours:1});assert.equal(text($('hours')),'1h');assert.deepEqual(moveNames(),['End day','Rest (1h)']);check(state);
  reset();state=create(config);
  click(card('Work shift'),'Play first move');state=step(state,'work:shift1');money(200,80);assert.equal(text($('hours')),'0h');check(state);
  end();state=step(state,'end_day');check(state);
  for(const branch of $('lines').querySelectorAll('article'))assert.doesNotMatch(text(branch.querySelector('details')),/Work shift · \$80 paid day 3/);
  reset();assert.equal(text($('journal')),'');
});


test('known fixed expense is visible before a move and accounted for at its due day',()=>{
  reset();money(200,0);
  assert.match(text($('expenses')),/Day 7 · \$60 fixed expense — Upcoming/i);
  assert.match(text($('unpaid-expenses')),/Unpaid expenses now: \$0/i);
  assert.match(text(body),/Fixed expenses are applied at the start of their due day.*amount not covered.*stays unpaid/i);
  for(let i=0;i<5;i++)end();
  assert.equal(text($('day')),'6');money(200,0);
  assert.match(text($('expenses')),/Day 7 · \$60 fixed expense — Upcoming/i);
  end();assert.equal(text($('day')),'7');money(140,0);
  assert.match(text($('expenses')),/Day 7 · \$60 fixed expense — Due date reached \(accounted for at start of day\)/i);
  assert.match(text($('unpaid-expenses')),/Unpaid expenses now: \$0/i);
  end();assert.equal(text($('day')),'Done');money(140,0);
  reset();money(200,0);assert.match(text($('expenses')),/Day 7 · \$60 fixed expense — Upcoming/i);
});


test('known commitments distinguish required time and confirmed promises from optional activities',()=>{
  const commitment=(name,day,hours,kind,result)=>{
    const row=$('commitments')?.querySelectorAll('li').find(x=>text(x).startsWith(name+' —'));
    assert.ok(row,'missing commitment '+name);
    assert.equal(text(row),name+' — Only on Day '+day+' · '+hours+'h · '+kind+' · '+result);
  };
  const check=(school,community,practice,missed)=>{
    commitment('School',4,2,'Confirmed promise',school);
    commitment('Community',4,1,'Confirmed promise',community);
    commitment('Practice',2,1,'Optional activity',practice);
    assert.equal(text($('missed-promises')),'Confirmed promises missed so far: '+missed);
  };
  reset();money(200,0);assert.equal(text($('hours')),'4h');
  check('pending','pending','pending',0);
  assert.match(text(body),/Optional activities can be skipped without counting as missed promises/i);
  assert.match(text(body),/On-day commitments can only be done on their scheduled day/i);
  assert.ok(moveNames().every(name=>!/Keep .* promise|Optional practice/i.test(name)));
  end();assert.equal(text($('day')),'2');assert.ok(moveNames().includes('Optional practice (1h)'));
  end();assert.equal(text($('day')),'3');check('pending','pending','skipped',0);
  end();assert.equal(text($('day')),'4');assert.equal(text($('hours')),'3h');
  assert.ok(moveNames().includes('Keep school promise (2h)'));assert.ok(moveNames().includes('Keep community promise (1h)'));
  end();assert.equal(text($('day')),'5');check('missed','missed','skipped',2);
  reset();end();click($('moves'),'Optional practice (1h)');assert.equal(text($('hours')),'0h');
  check('pending','pending','fulfilled',0);end();end();assert.equal(text($('day')),'4');
  assert.equal(text($('hours')),'3h');click($('moves'),'Keep school promise (2h)');assert.equal(text($('hours')),'1h');
  check('fulfilled','pending','fulfilled',0);assert.ok(moveNames().includes('Keep community promise (1h)'));
  click($('moves'),'Keep community promise (1h)');assert.equal(text($('hours')),'0h');assert.deepEqual(moveNames(),['End day']);
  check('fulfilled','fulfilled','fulfilled',0);end();assert.equal(text($('day')),'5');check('fulfilled','fulfilled','fulfilled',0);
  reset();check('pending','pending','pending',0);money(200,0);assert.equal(text($('hours')),'4h');assert.equal(text($('journal')),'');
});

test('explicit review launches a different fictional starting hand, with active-hand reset',async()=>{
  reset();money(200,0);assert.equal(text($('hours')),'4h');
  assert.match(text($('active-hand')),/original fictional example/i);
  assert.match(text($('comparison-status')),/Launch another reviewed fictional hand/i);assert.equal($('hand-comparison').querySelectorAll('article').length,0);
  click($('moves'),'Work shift · $80 paid day 3');money(200,80);
  $('review-one').click();money(200,80);assert.equal(text($('hours')),'0h');
  assert.match(text($('active-hand')),/original fictional example/i);
  const facts=$('hand-facts').querySelectorAll('li').map(text);
  assert.equal(facts.length,10);
  assert.ok(facts.includes('Opening available cash: $200'));
  assert.ok(facts.includes('Planned hours: Day 1 1h · Day 2 1h · Day 3 0h · Day 4 3h · Day 5 6h · Day 6 4h · Day 7 2h'));
  assert.ok(facts.some(x=>/school only on Day 4, 2h, confirmed.*community only on Day 4, 1h, confirmed.*practice only on Day 2, 1h, optional/.test(x)));
  assert.ok(facts.some(x=>/shift1 Day 1, 4h, \$80 paid Day 3.*late Day 5, 4h, \$100 paid Day 10/.test(x)));
  assert.ok(facts.includes('Fixed expenses: bill Day 7 $60'));
  assert.ok(facts.includes('Starting prototype tasks: 0'));assert.ok(facts.includes('Starting skill units: 0'));assert.ok(facts.includes('Horizon: 7 days'));
  assert.ok(facts.some(x=>/Maximum missed promises 0.*Minimum available cash \$200.*Minimum prototype tasks 1/.test(x)));
  assert.ok(facts.some(x=>/Priority order: Maximum missed promises → Minimum available cash → Minimum prototype tasks/.test(x)));
  $('cancel-hand').click();assert.equal($('launch-hand').disabled,true);money(200,80);
  end();assert.equal(text($('day')),'2');assert.equal($('hand-comparison').querySelectorAll('article').length,0);
  $('review-one').click();$('launch-hand').click();
  assert.match(text($('active-hand')),/reviewed fictional hand \(10 facts\).*Day 1 planned 1h/i);
  assert.match(text($('hand-review-status')),/All ten fictional facts reviewed/i);
  const [originalStart,reviewedStart]=$('hand-comparison').querySelectorAll('article');
  assert.match(text(originalStart),/Previous starting hand.*Original fictional example.*Day 1 planned 4h.*End day.*Rest.*Build prototype.*Study.*Work shift.*First displayed conditional move: Work shift.*close of day 7: \$220 available cash/i);
  assert.match(text(reviewedStart),/Active starting hand.*Reviewed fictional hand.*Day 1 planned 1h.*Initial legal moves: End day · Rest \(1h\).*First displayed conditional move: End day.*close of day 7: \$140 available cash/i);
  assert.equal(text($('day')),'1');money(200,0);assert.equal(text($('hours')),'1h');assert.equal(text($('journal')),'');
  assert.deepEqual(moveNames(),['End day','Rest (1h)']);
  const low=$('lines').querySelectorAll('article');
  assert.ok(low.length>0);for(const branch of low){
    assert.match(text(branch),/close of day 7: \$140 available cash/i);
    assert.doesNotMatch(text(branch.querySelector('h3')),/Work shift|Build prototype|Study/i);
    assert.doesNotMatch(text(branch.querySelectorAll('.timeline-day')[0]),/Work shift|Build prototype|Study/i);
  }
  click($('moves'),'Rest (1h)');end();assert.equal(text($('day')),'2');
  reset();money(200,0);assert.equal(text($('hours')),'1h');assert.deepEqual(moveNames(),['End day','Rest (1h)']);assert.equal(text($('journal')),'');
  $('review-four').click();assert.equal(text($('hours')),'1h');
  $('launch-hand').click();assert.match(text($('active-hand')),/reviewed fictional hand.*Day 1 planned 4h/i);
  assert.deepEqual(moveNames(),['End day','Rest (1h)','Build prototype (3h)','Study (2h)','Work shift · $80 paid day 3']);
  assert.match(text(card('Work shift')),/close of day 7: \$220 available cash/i);
  click($('moves'),'Work shift · $80 paid day 3');money(200,80);reset();assert.equal(text($('hours')),'4h');money(200,0);assert.equal(text($('journal')),'');

  // The actual review screen must fail closed even if its local fixture draft expires.
  const RealDate=globalThis.Date;let instant=RealDate.parse('2026-12-31T10:00:00.000Z');
  try{
    globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[instant]))}static now(){return instant}};
    click($('moves'),'Work shift · $80 paid day 3');money(200,80);
    $('review-one').click();instant+=11*60*1000;$('launch-hand').click();
    assert.match(text($('hand-review-status')),/Review incomplete, expired or incompatible.*Current position unchanged/i);
    assert.match(text($('active-hand')),/reviewed fictional hand.*Day 1 planned 4h/i);
    assert.equal(text($('hours')),'0h');money(200,80);assert.equal($('launch-hand').disabled,true);
  }finally{globalThis.Date=RealDate;reset()}

  const {prepareFictionalHand,requireReviewedHand}=await import('./hand-review.mjs');
  const {createPositionEvidenceSession}=await import('../connectors/source-to-position.mjs');
  let now='2026-12-31T10:00:00.000Z';const clock=()=>now;
  const config={schemaVersion:2,fictional:true,horizon:7,openingCash:200,dayBudgets:[4,1,0,3,6,4,2].map((hours,i)=>({day:i+1,hours})),commitments:[],income:{kind:'none',offers:[]},expenses:[],startingPrototype:0,startingSkill:0};
  const goals={minCash:200},priority=['minCash'];
  const invalid=createPositionEvidenceSession({scenarioId:'fictional-incomplete',fictional:true,clock});
  const grant=invalid.grant({source:'values',allowedKinds:['position_goals'],expiresAt:'2026-12-31T11:00:00.000Z'});
  const proposal={factId:'goal',kind:'position_goals',value:goals,sourceRef:'test-fixture',observedAt:now,expiresAt:'2026-12-31T11:00:00.000Z',inputFactIds:[]};
  assert.throws(()=>invalid.proposeUser(grant,{...proposal,value:{minCash:-1}}));
  invalid.proposeUser(grant,proposal);assert.equal(invalid.pendingReviews().pending.length,1);
  assert.throws(()=>requireReviewedHand(invalid.compile(),{}),/All ten reviewed fictional facts/);
  assert.throws(()=>prepareFictionalHand({config,goals,priority,hours:2,clock}));
  const expiring=prepareFictionalHand({config,goals,priority,hours:1,clock});
  assert.equal(expiring.facts().length,10);now='2026-12-31T10:11:00.000Z';assert.throws(()=>expiring.confirm());
});


test('comparison keeps only starting positions and changes solely on successful hand launch',()=>{
  const launch=hours=>{$(hours===1?'review-one':'review-four').click();$('launch-hand').click()};
  const cards=()=>{const node=$('hand-comparison');assert.ok(node,'missing starting hand comparison');return node.querySelectorAll('article')};
  const values=row=>['.comparison-source','.comparison-hours','.comparison-moves','.comparison-line','.comparison-outcome','.comparison-quality'].map(selector=>text(row.querySelector(selector)));
  const check=(a,b)=>{
    assert.equal(cards().length,2);const [previous,current]=cards();
    assert.equal(text(previous.querySelector('h3')),'Previous starting hand');assert.equal(text(current.querySelector('h3')),'Active starting hand');
    for(const [row,hours] of [[previous,a],[current,b]]){
      const [source,day,moves,first,outcome,quality]=values(row);
      assert.match(source,/Reviewed fictional hand/i);assert.equal(day,'Day 1 planned '+hours+'h');
      assert.equal(moves,'Initial legal moves: '+(hours===4?'End day · Rest (1h) · Build prototype (3h) · Study (2h) · Work shift · $80 paid day 3':'End day · Rest (1h)'));
      assert.equal(first,'First displayed conditional move: '+(hours===4?'Work shift · $80 paid day 3':'End day'));
      assert.equal(outcome,'By the close of day 7: $'+(hours===4?220:140)+' available cash · $0 earned unpaid pay · 0 missed promises · 1 prototype tasks');
      assert.match(quality,/Bounded search, not a global optimum/i);
    }
    assert.match(text($('comparison-status')),/starting positions, not current progress.*not a global optimum/i);
  };
  reset();launch(4);launch(1);check(4,1);const initial=text($('hand-comparison'));
  $('review-four').click();assert.equal(text($('hand-comparison')),initial);
  $('cancel-hand').click();assert.equal(text($('hand-comparison')),initial);
  click($('moves'),'Rest (1h)');$('shock').click();end();assert.equal(text($('day')),'2');assert.equal(text($('hand-comparison')),initial);
  reset();assert.equal(text($('hours')),'1h');check(4,1);assert.equal(text($('hand-comparison')),initial);
  const RealDate=globalThis.Date;let instant=RealDate.parse('2026-12-31T10:00:00.000Z');
  try{
    globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[instant]))}static now(){return instant}};
    $('review-four').click();instant+=11*60*1000;$('launch-hand').click();
    assert.match(text($('hand-review-status')),/Review incomplete, expired or incompatible.*Current position unchanged/i);
    assert.equal(text($('hand-comparison')),initial);assert.equal(text($('hours')),'1h');
  }finally{globalThis.Date=RealDate}
  launch(4);check(1,4);launch(4);check(4,4);assert.deepEqual(values(cards()[0]),values(cards()[1]));
  reset();check(4,4);assert.equal(text($('hours')),'4h');assert.equal(text($('journal')),'');
});
