'use strict';
const {MockAtlasAdapter,makeFixtureQuote}=require('./adapter.cjs');
const adapter=new MockAtlasAdapter('pending_success');
const quote=makeFixtureQuote(700,0,60000);
const result=adapter.execute({enabled:true,quote,approvedQuoteCredits:700,hardCeilingCredits:1000,nowMs:1});
console.log(JSON.stringify({quote,execution:result,journal:adapter.snapshot(),transport:adapter.stats()},null,2));
