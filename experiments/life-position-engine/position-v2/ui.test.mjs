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
