import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-overseas-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');
const {db,migrate}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');
const {foreignCustomers,customerMarketMatches}=await import('../src/foreignCustomers.ts');
const fetch=createLocalFetch(app);
const admin=db.prepare("SELECT id FROM users WHERE role='ADMIN' AND active=1 LIMIT 1").get().id;
async function call(path,method='GET',body,user=admin){
 const r=await fetch(`http://local/api${path}`,{method,headers:{'content-type':'application/json','x-user-id':String(user)},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,data:await r.json()};
}
try{
 assert.equal(foreignCustomers.length,32);
 assert.equal(new Set(foreignCustomers.map(c=>c.key)).size,32);
 const existing=await call('/customers','POST',{name:'AGRIKORP'});
 assert.equal(existing.status,201);
 db.prepare('UPDATE customers SET balance=125 WHERE id=?').run(existing.data.id);
 // A manual/ERP code can already occupy the code implied by the next row ID.
 const nextId=Number(db.prepare("SELECT seq FROM sqlite_sequence WHERE name='customers'").get().seq)+1;
 const reservedCode=`MUS-${String(nextId).padStart(6,'0')}`;
 db.prepare('UPDATE customers SET code=? WHERE id=?').run(reservedCode,existing.data.id);

 const first=await call('/customers/foreign-catalog/import','POST');
 assert.equal(first.status,200,JSON.stringify(first.data));
 assert.equal(first.data.created.length,31);
 assert.equal(db.prepare('SELECT code FROM customers WHERE id=?').get(existing.data.id).code,reservedCode);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM customers').get().n,db.prepare('SELECT COUNT(DISTINCT code) n FROM customers').get().n);
 const importedCards=(await call('/customers?market=FOREIGN')).data;
 assert.equal(importedCards.length,32);

 assert.equal(first.data.matched.length,1);
 assert.equal(first.data.skipped.length,0);
 const c=(await call(`/customers/${existing.data.id}`)).data.customer;
 assert.equal(c.isForeign,1);assert.equal(c.country,'Bulgaristan');assert.equal(c.balance,125);
 await call(`/customers/${existing.data.id}`,'PUT',{name:'AGRIKORP renamed'});
 const retained=(await call(`/customers/${existing.data.id}`)).data.customer;
 assert.equal(retained.country,'Bulgaristan');assert.equal(retained.isForeign,1);
 const second=await call('/customers/foreign-catalog/import','POST');
 assert.equal(second.data.created.length,0);assert.equal(second.data.matched.length,32);
 assert.equal(db.prepare('SELECT balance FROM customers WHERE id=?').get(c.id).balance,125);
 migrate();assert.equal(db.prepare('SELECT COUNT(*) n FROM customer_catalog_imports').get().n,32);
 const overseas=await call('/customers','POST',{name:'Japan customer',isForeign:true,country:'Japonya',taxNumber:'1234567890123'});
 assert.equal(overseas.status,201);
 assert.equal((await call('/customers','POST',{name:'Domestic customer',taxNumber:'1234567890123'})).status,400);
 assert.equal((await call(`/customers/${overseas.data.id}`,'PUT',{name:'Japan customer',isForeign:false,taxNumber:'1234567890'})).status,200);
 const changed=(await call(`/customers/${overseas.data.id}`)).data.customer;
 assert.equal(changed.isForeign,0);assert.equal(changed.country,'Türkiye');
 assert.equal(customerMarketMatches(c,'FOREIGN'),true);assert.equal(customerMarketMatches(c,'DOMESTIC'),false);
 assert.equal(customerMarketMatches(changed,'DOMESTIC'),true);
 const sales=db.prepare("SELECT id FROM users WHERE role='SALES' LIMIT 1").get().id;
 assert.equal((await call('/customers/foreign-catalog/import','POST',undefined,sales)).status,403);
 // Ambiguous, test and conflicting-country matches must never be silently merged.
 db.prepare("UPDATE customers SET name='AGRIKORP' WHERE id=?").run(c.id);
 db.prepare('DELETE FROM customer_catalog_imports').run();
 db.prepare("UPDATE customers SET is_test=1 WHERE name=?").run(foreignCustomers[0].name);
 db.prepare("UPDATE customers SET country='Japonya' WHERE name=?").run(foreignCustomers[2].name);
 await call('/customers','POST',{name:foreignCustomers[3].alias});
 const safe=await call('/customers/foreign-catalog/import','POST');
 assert.equal(safe.data.created.length,0);assert.equal(safe.data.skipped.length,3);
 assert.equal(db.prepare('SELECT is_test FROM customers WHERE name=?').get(foreignCustomers[0].name).is_test,1);
 console.log('Overseas customer classification, import, idempotence and preservation passed.');
}finally{db.close();}
