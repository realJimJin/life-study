import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Structural HTML regression only; no application module or forecast executes.
test('current statistics have semantic label/value pairs with stable value IDs',()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 const outer=html.match(/<dl\s+class="stats">([\s\S]*?)<\/dl>/);
 assert.ok(outer,'current statistics are a definition list');
 const pairs=[...outer[1].matchAll(/<div>\s*<dt>([^<]+)<\/dt>\s*<dd>\s*<strong\s+id="([^"]+)">[^<]+<\/strong>\s*<\/dd>\s*<\/div>/g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(pairs,[['Available cash now','cash'],['Earned unpaid pay (not spendable now)','receivable'],['Hours left today','hours'],['Day','day']]);
 for(const [,id] of pairs)assert.equal([...html.matchAll(new RegExp('\\bid="'+id+'"','g'))].length,1,'unique statistic ID '+id);
});
