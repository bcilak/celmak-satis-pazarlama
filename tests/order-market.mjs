import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {initialOrderMarket,orderMarketCounts,orderMarketCustomers} from '../src/orderMarket.ts';
const sample=[...Array.from({length:65},(_,i)=>({id:i+1,name:'A overseas '+i,isForeign:1})),{id:66,name:'Z domestic',isForeign:0}];
assert.equal(initialOrderMarket('?bolge=DOMESTIC'),'DOMESTIC');assert.equal(initialOrderMarket(''), 'ALL');assert.equal(initialOrderMarket('?company=CELMAK'),'ALL');assert.equal(initialOrderMarket('?market=FOREIGN'),'FOREIGN');assert.equal(initialOrderMarket('?company=CELPA'),'FOREIGN');assert.equal(initialOrderMarket('?market=DOMESTIC','FOREIGN'),'FOREIGN');
assert.deepEqual(orderMarketCounts(sample),{ALL:66,DOMESTIC:1,FOREIGN:65});assert.equal(orderMarketCustomers(sample,'ALL').length,66);assert.equal(orderMarketCustomers(sample,'DOMESTIC')[0].id,66);assert.equal(orderMarketCustomers(sample,'FOREIGN').length,65);
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-order-market-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
async function call(path,user=1,status=200){const r=await fetch('http://local/api'+path,{headers:{'content-type':'application/json','x-user-id':String(user)}});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
try{
 const local=Number(db.prepare("INSERT INTO customers(code,name,is_foreign) VALUES('MARKET-LOCAL','Z local fixture',0)").run().lastInsertRowid);
 const foreign=Number(db.prepare("INSERT INTO customers(code,name,is_foreign) VALUES('MARKET-FOREIGN','A foreign fixture',1)").run().lastInsertRowid);
 const restricted=Number(db.prepare("INSERT INTO users(name,email,role,responsibility_scope) VALUES('Export fixture','market-export@example.test','SALES','FOREIGN')").run().lastInsertRowid);
 assert.equal(db.prepare('SELECT responsibility_scope FROM users WHERE id=1').get().responsibility_scope,'ALL');
 // The order picker explicitly requests all accessible customers, overriding report-only market/source filters.
 const all=await call('/customers?market=ALL&leadSource=ALL');assert.ok(all.some(c=>c.id===local));assert.ok(all.some(c=>c.id===foreign));
 assert.ok((await call('/customers?market=DOMESTIC')).some(c=>c.id===local));assert.ok(!(await call('/customers?market=DOMESTIC')).some(c=>c.id===foreign));assert.ok((await call('/customers?market=FOREIGN')).some(c=>c.id===foreign));
 const allowed=await call('/customers?market=ALL&leadSource=ALL',restricted);assert.ok(allowed.some(c=>c.id===foreign));assert.ok(!allowed.some(c=>c.id===local));await call('/customers?market=DOMESTIC',restricted,403);
 console.log('PASS: explicit all/domestic/foreign picker counts, late-alphabet domestic customers, company defaults, unrestricted sales access and enforced export responsibility.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
