import {createFixtureAdapter,tools} from './mcp-core.mjs';
const usage=process.argv.slice(2);if(usage.length>1||(usage.length===1&&!usage[0].startsWith('--fixture-sources=')))throw Error('Fixture mode only; optional --fixture-sources=calendar,finance,work');
const adapter=createFixtureAdapter(usage.length?usage[0].slice('--fixture-sources='.length).split(',').filter(Boolean):[]);
let phase='new',buffer='';const VERSION='2025-06-18';
const obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const send=x=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...x})+'\n');
const err=(id,code,message)=>send({id,error:{code,message}});
const result=(id,r)=>send({id,result:r});
function handle(line){let x;try{x=JSON.parse(line)}catch{return err(null,-32700,'Parse error')}
 if(!obj(x)||x.jsonrpc!=='2.0'||typeof x.method!=='string'||(Object.hasOwn(x,'params')&&!obj(x.params))||(Object.hasOwn(x,'id')&&!(typeof x.id==='string'||Number.isSafeInteger(x.id))))return err(null,-32600,'Invalid Request');
 const id=x.id,p=x.params??{};if(id===undefined){if(x.method==='notifications/initialized'&&phase==='initializing')phase='ready';return;}
 if(x.method==='ping')return result(id,{});
 if(x.method==='initialize'){if(phase!=='new'||typeof p.protocolVersion!=='string'||!obj(p.capabilities)||!obj(p.clientInfo)||typeof p.clientInfo.name!=='string'||typeof p.clientInfo.version!=='string')return err(id,-32602,'Invalid initialize');phase='initializing';return result(id,{protocolVersion:VERSION,capabilities:{tools:{listChanged:false}},serverInfo:{name:'life-study-intake-fixtures',version:'0.1.0'},instructions:'Synthetic fixture data only. Host launch grants restrict reading. No user confirmations, personal records, or external connections.'})}
 if(phase!=='ready')return err(id,-32002,'Initialize first');
 if(x.method==='tools/list'){if(Object.keys(p).some(k=>k!=='_meta'))return err(id,-32602,'Invalid list params');return result(id,{tools})}
 if(x.method==='tools/call'){if(typeof p.name!=='string'||(p.arguments!==undefined&&!obj(p.arguments))||Object.keys(p).some(k=>!['name','arguments','_meta'].includes(k)))return err(id,-32602,'Invalid call params');if(!tools.some(t=>t.name===p.name))return err(id,-32602,'Unknown tool');try{const data=adapter.call(p.name,p.arguments??{});return result(id,{content:[{type:'text',text:JSON.stringify(data)}],isError:false})}catch{return result(id,{content:[{type:'text',text:'Invalid or unauthorized fixture request'}],isError:true})}}
 return err(id,-32601,'Method not found');
}
process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{buffer+=chunk;let i;while((i=buffer.indexOf('\n'))>=0){if(i>65536){adapter.close();process.exit(2)}const line=buffer.slice(0,i);buffer=buffer.slice(i+1);handle(line)}if(buffer.length>65536){adapter.close();process.exit(2)}});process.stdin.on('end',()=>adapter.close());
