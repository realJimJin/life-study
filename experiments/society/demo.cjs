'use strict';
const {World,defaults,baseline}=require('./engine.cjs');
function run(config,policy){const w=new World(config);while(!w.observe().done)w.step(policy(w.observe()));return w.report()}
const community=o=>['fulfill','community','meet','commit','rest'].find(a=>o.legalActions.includes(a));
const base=defaults();
const fixtures=[
 {id:'current_gates',label:'Current access gates',config:base},
 {id:'interpretation_support',label:'Interpretation support',config:{...base,interpretationSupport:1}},
 {id:'lower_hiring_gate',label:'Lower hiring language gate',config:{...base,jobLanguageRequired:1}}
];
const scenarios=fixtures.map(s=>({...s,trajectories:[
 {id:'baseline',label:'Income and learning first',report:run(s.config,baseline)},
 {id:'community_first',label:'Community first',report:run(s.config,community)}
]}));
console.log(JSON.stringify({schema:'fictional-society-v1',fictional:true,scenarios},null,2));
