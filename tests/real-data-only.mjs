import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import express from 'express';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-real-only-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');
const {db}=await import('../server/database.ts');
const {realDataOnly,visibleNotificationSql}=await import('../server/realDataOnly.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');
const wrapper=express();wrapper.use(express.json());wrapper.use('/api',realDataOnly(db));wrapper.use(app);
const fetch=createLocalFetch(wrapper);
const admin=db.prepare("SELECT id FROM users WHERE role='ADMIN' LIMIT 1").get().id;
async function call(path,method='GET',body){const r=await fetch('http://local/api'+path,{method,headers:{'x-user-id':String(admin),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
try{
 const id=Number(db.prepare("INSERT INTO customers(code,name,is_test) VALUES('ARCHIVED-TEST','Hidden test customer',1)").run().lastInsertRowid);
 const sale=Number(db.prepare("INSERT INTO sales(number,customer_id,created_by,payment_method,payment_term_days,subtotal,vat_total,grand_total) VALUES('SAT-2026-TEST-ONLY',?,?,'TERM',30,100,20,120)").run(id,admin).lastInsertRowid);
 for(const scope of ['REAL','TEST','ALL']){
  const list=await call('/customers?includeInactive=true&scope='+scope);assert.equal(list.status,200);assert.ok(!list.data.some(c=>c.id===id));
 }
 for(const path of [`/customers/${id}`,`/customers/${id}/account-history`,`/sales/${sale}/detail`,`/account-activity?scope=ALL&customerId=${id}`])assert.equal((await call(path)).status,404,path);
 assert.equal((await call(`/customers/${id}/test-status`,'PUT',{isTest:false})).status,410);
 assert.equal((await call('/sales/person-buyer','POST',{name:'New test',isTest:true})).status,410);
 assert.equal((await call('/sales','POST',{customerId:id})).status,404);
 assert.equal(db.prepare('SELECT is_test FROM customers WHERE id=?').get(id).is_test,1);
 assert.equal(db.prepare('SELECT count(*) n FROM sales WHERE id=?').get(sale).n,1);
 db.prepare("INSERT INTO notifications(user_id,title,message,link) VALUES(?,'Pending','SAT-2026-TEST-ONLY approval','/onaylar')").run(admin);
 delete process.env.CELMAK_IN_PROCESS_TEST;
 assert.equal(db.prepare(`SELECT count(*) n FROM notifications n WHERE ${visibleNotificationSql()}`).get().n,0);
 console.log('PASS: test records preserved, hidden across scopes, direct access and writes blocked, test notifications excluded.');
}finally{db.close();}
