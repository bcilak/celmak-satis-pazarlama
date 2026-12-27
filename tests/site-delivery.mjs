import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const dir=mkdtempSync(join(tmpdir(),'celmak-site-delivery-'));
process.env.DATA_DIR=dir;process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
const admin=db.prepare("SELECT id FROM users WHERE role='ADMIN' LIMIT 1").get().id;
const manager=db.prepare("SELECT id FROM users WHERE role='ADMIN' AND id<>? LIMIT 1").get(admin).id;
async function call(path,method='GET',body,user=admin,status=200){
 const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(user)},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await r.json();assert.equal(r.status,status,`${path}: ${JSON.stringify(data)}`);return data;
}
try{
 const staff=await call('/admin/users','POST',{name:'Spare site fixture',email:'site-spare@example.test',role:'SALES',responsibilityScope:'SPARE_PART',password:randomUUID()},admin,201);
 db.prepare('UPDATE users SET must_change_password=0 WHERE id=?').run(staff.id);
 const buyer=await call('/customers','POST',{name:'Shared site buyer'},admin,201);
 const dual=await call('/customers','POST',{name:'Buyer and supplier fixture',tags:['CUSTOMER','SUPPLIER']},admin,201);
 await call(`/customers/${dual.id}`,'PUT',{name:'Buyer and supplier fixture',phone:'000-test',tags:['CUSTOMER','SUPPLIER']},staff.id);
 await call(`/customers/${buyer.id}`,'PUT',{name:'Shared site buyer',tags:['CUSTOMER','SUPPLIER']},staff.id,403);
 await call(`/customers/${dual.id}`,'PUT',{name:'Buyer and supplier fixture',tags:['CUSTOMER']},staff.id,403);
 const machine=db.prepare("SELECT id FROM products WHERE part_category='MACHINE' LIMIT 1").get();
 const payload={customerId:buyer.id,orderKind:'MACHINE',formName:'Site seller',paymentMethod:'TERM',shortfallPolicy:'OPEN_ACCOUNT',paymentTermDays:30,downPayment:0,approvalAssigneeId:manager,items:[{productId:machine.id,quantity:1,unitPrice:120,vatRate:20}]};
 const main=await call('/sales','POST',payload,admin,201);await call(`/sales/${main.id}/submit`,'POST',{},admin);
 const approval=(await call('/approvals','GET',undefined,manager)).find(x=>x.saleId===main.id&&x.status==='PENDING');await call(`/approvals/${approval.id}/decision`,'POST',{decision:'APPROVED'},manager);
 const part=await call('/products/custom','POST',{name:'Site spare fixture',orderKind:'SPARE_PART',unit:'Adet',vatRate:20},staff.id,201);
 const spare=await call('/sales','POST',{...payload,orderKind:'SPARE_PART',items:[{productId:part.id,quantity:1,unitPrice:120,vatRate:20}]},staff.id,201);
 const ledger=await call(`/customers/${buyer.id}/ledger`,'GET',undefined,staff.id);assert.equal(ledger.customer.balance,240);
 assert.equal(ledger.transactions.find(x=>x.sourceType==='SALE'&&x.sourceId===main.id).target,null);
 assert.equal(ledger.transactions.find(x=>x.sourceType==='SALE'&&x.sourceId===spare.id).target,`/satislar/${spare.id}`);
 db.prepare("INSERT INTO notifications(user_id,title,message,link) VALUES (?,'Historical record','Site fixture',?)").run(staff.id,`/satislar/${main.id}`);
 assert.equal((await call('/notifications','GET',undefined,staff.id)).items[0].link,null);
 assert.equal((await call('/dashboard','GET',undefined,staff.id)).notifications[0].link,null);
 const mainAlert=Number(db.prepare("INSERT INTO payment_schedules(sale_id,sequence_no,payment_type,due_date,amount) VALUES(?,99,'BANK_TRANSFER','2020-01-01',10)").run(main.id).lastInsertRowid);
 const spareAlert=Number(db.prepare("INSERT INTO payment_schedules(sale_id,sequence_no,payment_type,due_date,amount) VALUES(?,99,'BANK_TRANSFER','2020-01-01',10)").run(spare.id).lastInsertRowid);
 const scopedAlerts=await call('/payment-alerts','GET',undefined,staff.id);
 assert.ok(scopedAlerts.items.some(i=>i.id===spareAlert));assert.ok(!scopedAlerts.items.some(i=>i.id===mainAlert));

 const auditor=(await call('/admin/users','POST',{name:'Site audit fixture',email:'site-auditor@example.test',role:'AUDITOR',password:randomUUID()},admin,201)).id;
 db.prepare('UPDATE users SET must_change_password=0 WHERE id=?').run(auditor);
 await call(`/admin/users/${auditor}/permissions`,'PUT',{permissions:['APPROVALS']});
 await call(`/sales/${main.id}/detail`,'GET',undefined,auditor);await call(`/sales/${main.id}/responsibility`,'GET',undefined,auditor);
 const person=await call('/sales/person-buyer','POST',{name:'Site duplicate person',phone:'0001234'},staff.id,201);
 const duplicate=await call('/sales/person-buyer','POST',{name:'Site duplicate person',phone:'0001234'},staff.id,409);assert.equal(duplicate.matches[0].id,person.id);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM customers WHERE name='Site duplicate person'").get().n,1);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: scoped shared-ledger navigation, notification links, dual-role editing, approval-only readers and reusable person buyers.');
}finally{db.close();rmSync(dir,{recursive:true,force:true});}
