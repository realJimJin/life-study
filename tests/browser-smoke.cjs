'use strict';
// Run with Node and an installed Playwright package + Chromium.
// Override CHROMIUM_PATH where necessary; tests use file:// and block all HTTP.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
(async () => {
 const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
 try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors=[], network=[];
  page.on('pageerror', error=>errors.push(error.message));
  await page.route(/^https?:\/\//, route=>{network.push(route.request().url());return route.abort()});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href);
  const content = () => page.locator('#comparison').innerText();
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
  await page.getByRole('button',{name:'Apply assumptions'}).click();
  assert(await page.locator('#outcomeSummary').evaluate(el=>el===document.activeElement));
  assert.match(await page.locator('#comparison tr').nth(1).innerText(), /2 \/ 4[\s\S]*Uncertain; ask and listen[\s\S]*A stated limit/);
  await page.getByRole('button',{name:'Previous'}).click();
  assert.match(await page.locator('#replay').innerText(), /I understand, but we need to make a plan/);
  await page.getByRole('button',{name:'Supportive response'}).click();
  assert.doesNotMatch(await page.locator('#replay').innerText(), /I understand, but we need to make a plan/);
  await page.locator('#customDetails summary').click();
  await page.locator('#customName').fill('Guide only');
  await page.locator('#customCount').fill('0');
  await page.locator('#customAction').fill('I can send a fictional checklist.');
  await page.getByRole('button',{name:'Add variation'}).click();
  assert(await page.locator('#customSummary').evaluate(el=>el===document.activeElement));
  assert.match(await page.locator('#comparison tr').nth(3).innerText(), /Guide only[\s\S]*0h[\s\S]*4 \/ 4/);
  await page.getByRole('button',{name:'Next move'}).click();
  assert.match(await page.locator('#replay').innerText(), /fictional checklist/);
  await page.locator('#requests').fill('2');await page.locator('#requests').press('Tab');
  assert.match(await page.locator('#replay').innerText(), /2 requested Saturdays, 1 free/);
  await page.locator('#available').fill('0');await page.locator('#available').press('Tab');
  await page.getByRole('button',{name:/Offer one Saturday/}).click();
  await page.getByRole('button',{name:'Resistant response'}).click();
  assert.match(await page.locator('#replay').innerText(), /expected your help/);
  assert.doesNotMatch(await page.locator('#replay').innerText(), /One Saturday isn’t enough/);
  await page.getByRole('button',{name:'Reset scenario'}).click();
  assert.equal(await page.locator('#comparison tr').count(),3);
  assert.match(await page.locator('#comparison tr').nth(1).innerText(),/1 \/ 4/);
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:840});
   const dim=await page.evaluate(()=>({viewport:window.innerWidth,doc:document.documentElement.scrollWidth}));
   assert(dim.doc<=dim.viewport,`Page overflows at ${width}: ${JSON.stringify(dim)}`);
   assert(await page.locator('#next').isVisible());
  }
  assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(network.length,0,network.join('\n'));
 } finally {
  await browser.close();
 }
 console.log('PASS: replay, branches, contexts, assumption edits, custom move, constraints/reset, 320/390/768/1280 layout bounds, no page errors or HTTP traffic.');
})().catch(e=>{console.error(e);process.exitCode=1});
