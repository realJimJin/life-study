'use strict';
// Dependency-free test: execute the actual page JavaScript in a small DOM stub.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.resolve(__dirname,'../dist/index.html'),'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
class Element {
 constructor(tag='div') {this.tag=tag;this.children=[];this.attributes={};this.listeners={};this.value='';this.checked=false;this._text='';}
 set textContent(v){this._text=String(v);this.children=[]}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ')}
 append(...args){this.children.push(...args)}
 replaceChildren(...args){this.children=args;this._text=''}
 setAttribute(k,v){this.attributes[k]=String(v)}
 addEventListener(k,v){this.listeners[k]=v}
 focus(){this.focused=true}
}
const elements=new Map();
const doc={getElementById(id){if(!elements.has(id)) elements.set(id,new Element());return elements.get(id)},createElement(tag){return new Element(tag)},querySelectorAll(){return radios}};
const radios=['none','rotation','paid'].map(v=>Object.assign(new Element('input'),{value:v}));
const sandbox={document:doc,console,assert};
vm.createContext(sandbox);
vm.runInContext(source,sandbox);
const run=js=>vm.runInContext(js,sandbox);
const click=id=>run("$("+JSON.stringify(id)+").onclick()");
const change=(id,value)=>{const el=doc.getElementById(id);el.value=String(value);el.listeners.change({target:el})}
const selectInstitution=v=>{const el=radios.find(x=>x.value===v);el.listeners.change({target:el})};
const displayed=id=>doc.getElementById(id).textContent;
assert.match(displayed('replay'),/4 requested Saturdays, 1 free/);
doc.getElementById('steps').children[1].onclick();assert.equal(run('state.step'),1);assert(doc.getElementById('steps').children[1].focused);
doc.getElementById('steps').children[0].onclick();assert(doc.getElementById('steps').children[0].focused);
assert.match(displayed('comparison'), /8h[\s\S]*3 beyond availability[\s\S]*4 \/ 4/);
for(let i=0;i<3;i++)click('next');
assert.equal(run('state.step'),3);
assert.match(displayed('replay'),/requests are covered/);
click('next'); assert.equal(run('state.step'),0);
doc.getElementById('moves').children[1].onclick();
assert.match(displayed('selectedTitle'),/Offer one Saturday/);
assert(doc.getElementById('moves').children[1].focused);
click('resistant');assert.match(displayed('replay'),/One Saturday isn’t enough/);
selectInstitution('rotation'); assert.equal(run('outcome().other'),2); assert.match(displayed('comparison'),/3 \/ 4/);
selectInstitution('paid');assert.equal(run('outcome().other'),3);
for(const [id,v] of Object.entries({responseText:'A fictional reply',extraCoverage:'1',relationshipText:'Uncertain',autonomyText:'Clear limit'}))doc.getElementById(id).value=v;
click('saveOutcome');assert(doc.getElementById('outcomeSummary').focused);assert.equal(run('outcome().uncovered'),2);assert.match(displayed('comparison'),/Uncertain[\s\S]*Clear limit/);
click('prev');assert.match(displayed('replay'),/A fictional reply/);
click('supportive');assert.doesNotMatch(displayed('replay'),/A fictional reply/);
for(const [id,v] of Object.entries({customName:'Guide only',customCount:'0',customAction:'<img src=x onerror=alert(1)>',customAutonomy:'Other option'}))doc.getElementById(id).value=v;
click('saveCustom');assert(doc.getElementById('customSummary').focused);assert.equal(run('state.selected'),'D');assert.equal(run('outcome().time'),0);
click('next');assert.match(displayed('replay'),/<img src=x onerror=alert\(1\)>/);
change('requests',2);assert.equal(run('state.c.requests'),2);assert.equal(run('Object.keys(state.overrides).length'),0);
assert.match(displayed('replay'),/2 requested Saturdays, 1 free/);
change('available',-10);assert.equal(run('state.c.available'),0);
doc.getElementById('moves').children[1].onclick();click('resistant');assert.match(displayed('replay'),/expected your help/);assert.doesNotMatch(displayed('replay'),/One Saturday isn’t enough/);
change('hours',99);assert.equal(run('state.c.hours'),10);
click('reset');assert.equal(run('state.c.hours'),2);assert.equal(run('state.c.requests'),4);assert.equal(run('state.custom'),null);
assert.equal(doc.getElementById('comparison').children.length,3);
// Exhaustively exercise all finite default conditions.
assert.equal(run(`(()=>{let checks=0;for(let available=0;available<=5;available++)for(let requests=1;requests<=5;requests++)for(let hours=1;hours<=10;hours++)for(const institution of Object.keys(INSTITUTIONS))for(const response of ['supportive','resistant'])for(const move of MOVES){let c={available,requests,hours,institution},o=calculate(move,c,response);assert(o.accepted>=0&&o.other>=0&&o.uncovered>=0);assert.equal(o.accepted+o.other+o.uncovered,requests);assert.equal(o.time,o.accepted*hours);assert.equal(o.outside,Math.max(0,o.accepted-available));checks++}return checks})()`),5400);
assert(!/<script[^>]+src=|<link[^>]+href=|\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|\binnerHTML\s*=/i.test(html),'External resources, storage, raw HTML insertion');
console.log('PASS: replay, selection, branch assumptions, custom moves, institution coverage, constraints, reset; 5,400 exhaustive model cases; no external resources/storage.');
