import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalFetch} from './in-process-api.mjs';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-test-customers-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');
const {db}=await import('../server/database.ts');
const fetch=createLocalFetch(app);
let cookie='';
async function request(path,method='GET',body,status=200){
 const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;
}
try {
 const login=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'mehmet@celmak.com',password:'Celmak!2026'})});
 assert.equal(login.status,200);cookie=login.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 const {id}=await request('/customers','POST',{name:'Scope customer',riskLimit:10000},201);
 const product=await request('/products/parts','POST',{code:'SCOPE-TEST',name:'Scope part',partCategory:'STANDARD',unit:'Adet',unitPrice:10,vatRate:0,stockQuantity:100},201);
 // Keep this approval regression on a machine fixture; spare orders now finalize immediately.
 db.prepare("UPDATE products SET part_category='MACHINE' WHERE id=?").run(product.id);
 const adminCookie=cookie;
 const salesLogin=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'selin@celmak.com',password:'Celmak!2026'})});
 cookie=salesLogin.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 const orderInput={formName:'  Sarp Solaklar  ',customerId:id,orderKind:'MACHINE',paymentMethod:'SPLIT',paymentTermDays:30,downPayment:0,currency:'TRY',exchangeRate:1,approvalAssigneeId:2,items:[{productId:product.id,quantity:2,unitPrice:10,vatRate:0}],paymentSchedule:[{paymentType:'PROMISSORY_NOTE',dueDate:'2026-01-01',amount:20}]};
 const sale=await request('/sales','POST',orderInput,201);
 assert.equal((await request(`/sales/${sale.id}/detail`)).sale.formName,'Sarp Solaklar');
 await request(`/sales/${sale.id}`,'PUT',{...orderInput,formName:'Başka İsim'});
 assert.equal((await request(`/sales/${sale.id}/detail`)).sale.formName,'Başka İsim');
 await request('/sales','POST',{...orderInput,formName:'   '},400);
 await request('/sales','POST',{...orderInput,formName:'A'.repeat(101)},400);
 await request(`/sales/${sale.id}/submit`,'POST');
 cookie=adminCookie;
 const approval=(await request('/approvals')).find(a=>a.saleId===sale.id);
 await request(`/approvals/${approval.id}/decision`,'POST',{decision:'APPROVED'});
 const detail=await request(`/sales/${sale.id}/detail`);
 const shipment=await request('/shipments','POST',{saleId:sale.id,plannedDate:'2026-11-20',deliveryAddress:'Test depot',items:[{saleItemId:detail.items[0].id,quantity:1}]},201);
 await request(`/shipments/${shipment.id}/status`,'POST',{status:'DELIVERED',actualDate:'2026-11-20',vehiclePlate:'10 TEST 01',driverName:'Driver',dispatchNumber:'SCOPE-01',recipientName:'Recipient'});
 await request('/receipts','POST',{customerId:id,method:'BANK_TRANSFER',receiptDate:'2026-01-01',amount:1,currency:'TRY',exchangeRate:1},201);
 const endpoints=['/customers','/sales','/shipments','/instruments','/approvals','/shipment-plans','/e-documents'];
 const before=new Map();for(const path of endpoints)before.set(path,await request(path));
 const original=await request(`/customers/${id}`);
 const allBefore=await request('/account-activity?scope=ALL');
 await request(`/customers/${id}/test-status`,'PUT',{isTest:true});
 assert.equal((await request(`/customers/${id}`)).customer.isTest,1);
 assert.equal((await request(`/sales/${sale.id}/detail`)).sale.customerIsTest,1);
 assert.equal((await request(`/shipments/${shipment.id}`)).shipment.customerIsTest,1);
 for(const path of endpoints){
   const real=await request(path),test=await request(path+'?scope=TEST'),all=await request(path+'?scope=ALL');
   assert.deepEqual(all,path==='/customers'?before.get(path).map(c=>({...c,isTest:c.id===id?1:0})):before.get(path),path+' historical data changed');
   assert.equal(real.length+test.length,all.length,path+' partition mismatch');
   assert.ok(!real.some(r=>test.some(t=>t.id===r.id)),path+' mixed scopes');
 }
 assert.ok(!(await request('/customers')).some(c=>c.id===id));
 assert.ok((await request('/sales?scope=TEST')).length>0);
 const real=await request('/account-activity'),test=await request('/account-activity?scope=TEST');
 assert.ok(real.rows.every(r=>r.customerId!==id));assert.ok(test.rows.every(r=>r.customerId===id));
 for(const key of ['count','debit','credit','deliveredValue','deliveredCount','closing'])assert.ok(Math.abs(real.summary[key]+test.summary[key]-allBefore.summary[key])<0.011,key+' aggregate mixed');
 for(const scope of ['REAL','TEST','ALL']){
  const report=await request(`/account-activity?scope=${scope}&from=2026-01-01&to=2026-12-31`);
  const expected=db.prepare(`SELECT COALESCE(SUM(at.debit-at.credit),0) balance FROM account_transactions at JOIN customers c ON c.id=at.customer_id WHERE at.transaction_date<='2026-12-31' AND ${scope==='ALL'?'1=1':`c.is_test=${scope==='TEST'?1:0}`}`).get().balance;
  assert.ok(Math.abs(report.summary.closing-expected)<0.011);
  await request('/dashboard?scope='+scope);await request('/payment-alerts?scope='+scope);await request('/reports/unbacked?scope='+scope);await request('/reports/machine-orders?scope='+scope);
 }
 const realBeforeNew=await request('/account-activity');
 const newReceipt=await request('/receipts','POST',{customerId:id,method:'BANK_TRANSFER',receiptDate:'2026-02-01',amount:2,currency:'TRY',exchangeRate:1},201);
 assert.deepEqual(await request('/account-activity'),realBeforeNew);
 assert.equal((await request('/account-activity?scope=TEST')).summary.credit,test.summary.credit+2);
 await request(`/receipts/${newReceipt.id}/reverse`,'POST',{reason:'Verify test isolation reversal'});
 assert.deepEqual(await request('/account-activity'),realBeforeNew);
 const csv=await fetch('http://local/api/account-activity?format=CSV',{headers:{cookie}});assert.equal(csv.status,200);assert.ok(!(await csv.text()).includes(original.customer.name));
 const archived=await request('/customers','POST',{name:'Archived customer isolation test'},201);
 await request(`/customers/${archived.id}`,'DELETE');
 assert.equal((await request(`/customers/${archived.id}`)).customer.active,0);
 assert.ok(!(await request('/customers')).some(c=>c.id===archived.id));
 assert.ok((await request('/customers?includeInactive=true')).some(c=>c.id===archived.id));
 const inactive=await request('/customers?status=INACTIVE');
 assert.ok(inactive.some(c=>c.id===archived.id));assert.ok(inactive.every(c=>c.active===0));
 const active=await request('/customers?status=ACTIVE');assert.ok(active.every(c=>c.active===1));assert.ok(!active.some(c=>c.id===archived.id));
 assert.deepEqual(await request('/customers?status=ACTIVE&includeInactive=true'),active);
 await request(`/customers/${archived.id}/test-status`,'PUT',{isTest:true});
 assert.ok((await request('/customers?includeInactive=true&scope=TEST')).some(c=>c.id===archived.id));
 assert.ok((await request('/customers?status=INACTIVE&scope=TEST')).some(c=>c.id===archived.id));
 assert.ok(!(await request('/customers?status=INACTIVE')).some(c=>c.id===archived.id));
 assert.ok(!(await request('/customers?includeInactive=true')).some(c=>c.id===archived.id));
 await request(`/customers/${id}/test-status`,'PUT',{isTest:false});
 assert.deepEqual(await request('/sales'),before.get('/sales'));
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='CUSTOMER_TEST_STATUS_CHANGED'").get().n,3);
 console.log('PASS: scopes isolate historical lists, statements, balances, exports and reports; archived customers remain accessible and classifiable; unmarking restores original data.');
} finally {db.close();}
