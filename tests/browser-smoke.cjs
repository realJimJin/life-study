'use strict';
// Run with Node and installed Playwright Chromium or Firefox.
// BROWSER and VIEWPORT_WIDTH select full smoke run; optional CHROMIUM_PATH.
// Tests use file:// and context-wide HTTP blocking with service workers disabled.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const kind=process.env.BROWSER||'chromium';
const width=Number(process.env.VIEWPORT_WIDTH||1280);
assert(['chromium','firefox'].includes(kind));
assert([390,1280].includes(width));
(async () => {
 const opts={headless:true};
 if(kind==='chromium'&&process.env.CHROMIUM_PATH)opts.executablePath=process.env.CHROMIUM_PATH;
 const browser=await ({chromium,firefox})[kind].launch(opts);
 try {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[], network=[];
  page.on('pageerror', error=>errors.push(error.message));
  await context.route(/^https?:\/\//, route=>{network.push(route.request().url());return route.abort()});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href);
  // One real pointer click: locator.click() may retry if a blur replaces the target.
  async function physicalSingleClick(locator){
   await locator.scrollIntoViewIfNeeded();
   const box=await locator.boundingBox();assert(box&&box.width>0&&box.height>0);
   await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  }
  assert.match(await page.locator('#replay').innerText(), /4 requested Saturdays, 1 free/);
  await page.locator('#steps button').nth(1).focus();await page.keyboard.press('Enter');
  assert(await page.locator('#steps button').nth(1).evaluate(el => el===document.activeElement));
  await page.locator('#steps button').nth(0).focus();await page.keyboard.press('Enter');
  assert.match(await page.locator('#comparison tr').nth(0).innerText(), /8h[\s\S]*3 beyond availability[\s\S]*4 \/ 4/);
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /2h[\s\S]*0 beyond availability[\s\S]*1 \/ 4/);
  await page.getByRole('button',{name:'Next move'}).click();
  assert.match(await page.locator('#replay').innerText(), /all of the requested Saturdays/);
  await page.getByRole('button',{name:'Next move'}).click();
  assert.match(await page.locator('#replay').innerText(), /appreciate your help/);
  await page.getByRole('button',{name:'Next move'}).click();
  assert.match(await page.locator('#replay').innerText(), /requests are covered/);
  await page.getByRole('button',{name:'Replay variation'}).click();
  assert.match(await page.locator('#replay').innerText(), /4 requested Saturdays, 1 free/);
  await page.getByRole('button',{name:/Offer one Saturday/}).focus();await page.keyboard.press('Enter');
  assert(await page.getByRole('button',{name:/Offer one Saturday/}).evaluate(el=>el===document.activeElement));
  await page.getByRole('button',{name:'Resistant response'}).click();
  assert.match(await page.locator('#replay').innerText(), /One Saturday isn’t enough/);
  await page.getByRole('radio',{name:/Volunteer rotation/}).check();
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /3 \/ 4/);
  await page.getByRole('radio',{name:/Paid interpreter/}).check();
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /4 \/ 4/);
  await page.locator('#outcomeDetails summary').click();
  await page.locator('#responseText').fill('I understand, but we need to make a plan.');
  await page.locator('#extraCoverage').fill('1');
  await page.locator('#relationshipText').fill('Uncertain; ask and listen.');
  await page.locator('#autonomyText').fill('A stated limit.');
  const draft=await page.locator('#responseText, #extraCoverage, #relationshipText, #autonomyText').evaluateAll(els=>els.map(el=>el.value));
  await page.getByRole('button',{name:'Next move'}).click();
  await page.getByRole('button',{name:'Previous'}).click();
  await page.locator('#steps button').nth(3).click();
  assert.deepEqual(await page.locator('#responseText, #extraCoverage, #relationshipText, #autonomyText').evaluateAll(els=>els.map(el=>el.value)),draft);
  await page.getByRole('button',{name:'Apply assumptions'}).click();
  assert(await page.locator('#outcomeSummary').evaluate(el=>el===document.activeElement));
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /2 \/ 4[\s\S]*Uncertain; ask and listen[\s\S]*A stated limit/);
  await page.locator('#hours').fill('');
  await page.locator('#hours').press('Tab');
  assert.equal(await page.locator('#hours').inputValue(),'2');
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /Uncertain; ask and listen/);
  await page.getByRole('button',{name:'Previous'}).click();
  assert.match(await page.locator('#replay').innerText(), /I understand, but we need to make a plan/);
  await page.getByRole('button',{name:'Supportive response'}).click();
  assert.doesNotMatch(await page.locator('#replay').innerText(), /I understand, but we need to make a plan/);
  // Return to the exact overridden move/response/institution before editing a real constraint.
  await page.getByRole('button',{name:'Resistant response'}).click();
  assert.match(await page.locator('#replay').innerText(), /I understand, but we need to make a plan/);
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /Uncertain; ask and listen/);
  await page.locator('#hours').fill('3');
  await page.locator('#hours').press('Tab');
  assert.equal(await page.locator('#hours').inputValue(),'3');
  assert.doesNotMatch(await page.locator('#comparison tr').nth(1).innerText(), /Uncertain; ask and listen|A stated limit/);
  assert.doesNotMatch(await page.locator('#responseText').inputValue(), /I understand, but we need to make a plan/);
  await page.locator('#hours').fill('2');
  await page.locator('#hours').press('Tab');
  await page.getByRole('button',{name:'Supportive response'}).click();

  await page.locator('#customDetails summary').click();
  await page.locator('#customName').fill('   ');
  await page.getByRole('button',{name:'Add variation'}).click();
  assert.equal(await page.locator('#customName').getAttribute('aria-invalid'),'true');
  assert(await page.locator('#customName').evaluate(el=>el===document.activeElement&&Boolean(el.validationMessage)));
  await page.locator('#customName').fill('Guide only');
  assert.equal(await page.locator('#customName').getAttribute('aria-invalid'),'false');
  await page.locator('#customCount').fill('9.5');
  await page.getByRole('button',{name:'Add variation'}).click();
  assert.equal(await page.locator('#customCount').inputValue(),'5');
  await page.locator('#customDetails summary').click();
  await page.locator('#customCount').fill('0');
  await page.locator('#customAction').fill('I can send a fictional checklist.');
  await page.getByRole('button',{name:'Add variation'}).click();
  assert(await page.locator('#customSummary').evaluate(el=>el===document.activeElement));
  assert.match(await page.locator('#comparison tr').nth(3).innerText(), /Guide only[\s\S]*0h[\s\S]*4 \/ 4/);
  await page.getByRole('button',{name:'Next move'}).click();
  assert.match(await page.locator('#replay').innerText(), /fictional checklist/);
  await page.locator('#requests').fill('2');
  await physicalSingleClick(page.getByRole('button',{name:/Offer one Saturday/}));
  assert.match(await page.locator('#selectedTitle').innerText(),/Offer one Saturday/);
  assert.match(await page.locator('#replay').innerText(), /2 requested Saturdays, 1 free/);
  await page.locator('#hours').fill('3');
  await physicalSingleClick(page.locator('#steps button').nth(1));
  assert.match(await page.locator('#counter').innerText(), /Position 2 of 4/);
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /3h/);
  await page.locator('#available').fill('0');await page.locator('#available').press('Tab');
  await page.getByRole('button',{name:/Offer one Saturday/}).click();
  await page.getByRole('button',{name:'Resistant response'}).click();
  assert.match(await page.locator('#replay').innerText(), /expected your help/);
  assert.doesNotMatch(await page.locator('#replay').innerText(), /One Saturday isn’t enough/);
  assert(await page.locator('input,textarea').evaluateAll(els=>els.every(el=>el.getAttribute('autocomplete')==='off')));
  // Reset populated live state without reloading first.
  await page.locator('#outcomeDetails summary').click();
  await page.locator('#responseText').fill('Fictional reset-only reply');
  await page.locator('#relationshipText').fill('Fictional reset-only relationship');
  await page.getByRole('button',{name:'Apply assumptions'}).click();
  assert.match(await page.locator('#comparison').innerText(), /Fictional reset-only relationship/);
  await page.locator('#customDetails summary').click();
  await page.locator('#customName').fill('Fictional reset-only draft');
  assert.equal(await page.locator('#comparison tr').count(),4);
  await page.getByRole('button',{name:'Reset scenario'}).click();
  assert.equal(await page.locator('#comparison tr').count(),3);
  assert.equal(await page.locator('#available').inputValue(),'1');
  assert.equal(await page.locator('#requests').inputValue(),'4');
  assert.equal(await page.locator('#hours').inputValue(),'2');
  assert(await page.locator('input[name="institution"][value="none"]').isChecked());
  assert.match(await page.locator('#selectedTitle').innerText(), /Accept every request/);
  assert.match(await page.locator('#counter').innerText(), /Position 1 of 4/);
  assert.equal(await page.locator('#supportive').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#customName').inputValue(),'Offer asynchronous help');
  assert.equal(await page.locator('#customCount').inputValue(),'1');
  assert.doesNotMatch(await page.locator('#comparison').innerText(), /Fictional reset-only|Guide only/);
  assert.doesNotMatch(await page.locator('#responseText').inputValue(), /Fictional reset-only/);
  // Keep reload privacy check separate.
  await page.locator('#customDetails summary').click();
  await page.locator('#customName').fill('Local fictional draft');
  await page.reload();
  assert.equal(await page.locator('#customName').inputValue(),'Offer asynchronous help');
  assert.equal(await page.locator('#customCount').inputValue(),'1');
  assert.equal(await page.locator('#comparison tr').count(),3);
  await page.getByRole('button',{name:'Reset scenario'}).click();
  assert.equal(await page.locator('#comparison tr').count(),3);
  assert.match(await page.locator('#comparison tr').nth(1).innerText(),/1 \/ 4/);
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:840});
   const dim=await page.evaluate(()=>({viewport:window.innerWidth,doc:document.documentElement.scrollWidth}));
   assert(dim.doc<=dim.viewport,`Page overflows at ${width}: ${JSON.stringify(dim)}`);
   assert(await page.locator('#next').isVisible());
  }
  // Real max-length unbroken user text must wrap without hiding or clipping content.
  const longName='W'.repeat(54),longAction='W'.repeat(260),longReply='W'.repeat(300),
    longRelationship='W'.repeat(130),longAutonomy='W'.repeat(140);
  await page.locator('#customDetails summary').click();
  await page.locator('#customName').fill(longName);
  await page.locator('#customAction').fill(longAction);
  await page.locator('#customAutonomy').fill('W'.repeat(100));
  await page.getByRole('button',{name:'Add variation'}).click();
  await page.locator('#outcomeDetails summary').click();
  await page.locator('#responseText').fill(longReply);
  await page.locator('#relationshipText').fill(longRelationship);
  await page.locator('#autonomyText').fill(longAutonomy);
  await page.getByRole('button',{name:'Apply assumptions'}).click();
  async function assertTextFits(locator,expected,label){
   assert((await locator.textContent()).includes(expected),label+' lost text');
   const fits=await locator.evaluate(el=>{
    const bounds=el.getBoundingClientRect(),range=document.createRange();
    range.selectNodeContents(el);
    return el.scrollWidth<=el.clientWidth+1&&Array.from(range.getClientRects()).every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1);
   });
   assert(fits,label+' has overflowing text');
  }
  for(const narrowWidth of [320,390,768,1280]){
   await page.setViewportSize({width:narrowWidth,height:840});
   await assertTextFits(page.locator('#selectedTitle'),longName,'selected title '+narrowWidth);
   await assertTextFits(page.locator('#moves button').nth(3).locator('.title'),longName,'move label '+narrowWidth);
   await page.locator('#steps button').nth(1).click();
   await assertTextFits(page.locator('#replay h3'),longName,'replay move title '+narrowWidth);
   await assertTextFits(page.locator('#replay p'),longAction,'replay action '+narrowWidth);
   await page.locator('#steps button').nth(2).click();
   await assertTextFits(page.locator('#replay h3'),longReply,'replay reply '+narrowWidth);
   await page.locator('#steps button').nth(3).click();
   await assertTextFits(page.locator('#replay p'),longRelationship,'replay relationship '+narrowWidth);
   const row=page.locator('#comparison tr').nth(3);
   await assertTextFits(row.locator('td').nth(0),longName,'summary title '+narrowWidth);
   await assertTextFits(row.locator('td').nth(3),longRelationship,'summary relationship '+narrowWidth);
   await assertTextFits(row.locator('td').nth(4),longAutonomy,'summary autonomy '+narrowWidth);
   const dim=await page.evaluate(()=>({viewport:window.innerWidth,doc:document.documentElement.scrollWidth}));
   assert(dim.doc<=dim.viewport,'Long input overflows page at '+narrowWidth);
  }
  assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(network.length,0,network.join('\n'));
 } finally {
  await browser.close();
 }
 console.log('PASS '+kind+' '+width+'px: replay, branches, contexts, assumption edits, single-click navigation, custom move, constraints/reset, 320/390/768/1280 layout bounds, no page errors or HTTP traffic.');
})().catch(e=>{console.error(e);process.exitCode=1});
