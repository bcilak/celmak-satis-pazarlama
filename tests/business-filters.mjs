import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {businessApiPath,businessLink,businessQuery,changeBusinessFilter,marketLabels} from '../src/businessFilters.ts';
assert.equal(businessApiPath('/shipment-plans','?market=FOREIGN&orderKind=SPARE_PART'),'/shipment-plans?market=FOREIGN&orderKind=SPARE_PART');
assert.equal(businessLink('/sevkiyatlar/yeni','?market=FOREIGN&orderKind=SPARE_PART'),'/sevkiyatlar/yeni?market=FOREIGN&orderKind=SPARE_PART');
assert.equal(businessApiPath('/sales?sort=DATE_DESC','?market=FOREIGN&orderKind=SPARE_PART'),'/sales?sort=DATE_DESC&market=FOREIGN&orderKind=SPARE_PART');
assert.equal(businessApiPath('/sales/1/detail','?market=FOREIGN'),'/sales/1/detail');
assert.equal(businessLink('/satislar?customerId=4','?market=FOREIGN&orderKind=SPARE_PART'),'/satislar?customerId=4&market=FOREIGN&orderKind=SPARE_PART');
assert.equal(businessLink('/satislar/yeni','?market=FOREIGN'),'/satislar/yeni');
assert.equal(businessQuery('?market=BAD&orderKind=BAD').toString(),'');
assert.deepEqual(Object.values(marketLabels),['Tüm cariler','Yurt içi carileri','Yurt dışı carileri']);
assert.equal(businessApiPath('/payment-alerts','?market=FOREIGN&orderKind=SPARE_PART'),'/payment-alerts?market=FOREIGN');
assert.equal(changeBusinessFilter('?customerId=5&scheduleId=7&page=2&bolge=FOREIGN&sirala=DATE_DESC&orderKind=MACHINE','market','DOMESTIC').toString(),'sirala=DATE_DESC&orderKind=MACHINE&market=DOMESTIC');
assert.equal(changeBusinessFilter('?market=FOREIGN&bolge=FOREIGN&sayfa=3','market','ALL').toString(),'');
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-business-filters-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db,migrate}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
db.prepare('UPDATE users SET name=? WHERE id=2').run('Zafer Günday');
async function call(path,method='GET',body,user=5,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(user)},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
try{
 const home=await call('/customers','POST',{name:'Domestic buyer'},1,201);
 const foreign=await call('/customers','POST',{name:'Overseas buyer',isForeign:true,country:'Bulgaristan'},1,201);
 const test=await call('/customers','POST',{name:'Overseas TEST',isForeign:true,country:'Almanya'},1,201);await call(`/customers/${test.id}/test-status`,'PUT',{isTest:true});
 const part=await call('/products/custom','POST',{name:'Siparişe özel kg parça',orderKind:'SPARE_PART',unit:'kg',vatRate:20},1,201);
 const machine=(await call('/products')).find(x=>x.partCategory==='MACHINE');
 const orders=[];
 for(const [customer,kind,price] of [[home,'MACHINE',120],[home,'SPARE_PART',240],[foreign,'MACHINE',360],[foreign,'SPARE_PART',480],[test,'SPARE_PART',960]]){
  const sale=await call('/sales','POST',{customerId:customer.id,orderKind:kind,formName:'Manual name',paymentMethod:'CASH',paymentTermDays:30,downPayment:0,orderDate:'2026-12-01',approvalAssigneeId:2,items:[{productId:kind==='MACHINE'?machine.id:part.id,quantity:1,unitPrice:price,vatRate:20}]},1,201);
  if(kind==='MACHINE'&&customer.id!==foreign.id){await call(`/sales/${sale.id}/submit`,'POST',undefined,1);const approval=(await call('/approvals?scope=ALL')).find(a=>a.saleId===sale.id&&a.status==='PENDING');await call(`/approvals/${approval.id}/decision`,'POST',{decision:'APPROVED'});}
  const detail=await call(`/sales/${sale.id}/detail`);const shipment=await call('/shipments','POST',{saleId:sale.id,plannedDate:'2026-12-01',deliveryAddress:'Depo',items:[{saleItemId:detail.items[0].id,quantity:1}]},2,201);
  await call(`/shipments/${shipment.id}/status`,'POST',{status:'DELIVERED',actualDate:'2026-12-01',recipientName:'Alıcı'});
  orders.push({id:sale.id,shipment:shipment.id,customer:customer.id,kind,price});
 }
 for(const order of orders){
  db.prepare("INSERT INTO negotiable_instruments(number,instrument_type,customer_id,sale_id,due_date,amount,try_amount,created_by) VALUES(?,'CHECK',?,?,'2027-01-01',10,10,2)").run('FILTER-CHECK-'+order.id,order.customer,order.id);
  db.prepare("INSERT INTO e_documents(document_type,source_type,source_id,provider,created_by) VALUES('E_INVOICE','SALE',?,'NOT_CONFIGURED',2)").run(order.id);
  db.prepare("INSERT INTO e_documents(document_type,source_type,source_id,provider,created_by) VALUES('E_DISPATCH','SHIPMENT',?,'NOT_CONFIGURED',2)").run(order.shipment);
 }
 const filter='market=FOREIGN&orderKind=SPARE_PART';
 assert.equal((await call('/instruments?'+filter)).length,1);
 assert.equal((await call('/approvals?'+filter)).length,0);
 assert.equal((await call('/e-documents?'+filter)).length,2);
 assert.equal((await call('/e-documents?'+filter+'&scope=ALL')).length,4);
 const search=await call('/search?q=FILTER&'+filter);assert.equal(search.groups.find(g=>g.key==='instruments').count,1);
 const sales=await call('/sales?'+filter);assert.equal(sales.length,1);assert.equal(sales[0].grandTotal,480);
 assert.equal((await call('/sales?market=DOMESTIC&orderKind=MACHINE')).length,1);
 assert.equal((await call('/sales?'+filter+'&scope=ALL')).length,2);
 assert.equal((await call('/customers?market=FOREIGN')).some(c=>c.id===home.id),false);
 const dash=await call('/dashboard?'+filter);assert.equal(dash.recent.length,1);assert.equal(dash.totals.approvedSales,480);
 const sh=await call('/shipments?'+filter);assert.equal(sh.length,1);assert.equal(sh[0].orderKind,'SPARE_PART');assert.equal(sh[0].quantities[0].unit,'KG');
 const report=await call('/reports/products?from=2026-01-01&to=2026-12-10&'+filter);assert.equal(report.rows.length,1);assert.equal(report.rows[0].tryTotal,480);assert.equal(report.rows[0].isCustom,1);assert.equal(report.rows[0].unit,'kg');
 const legacy=await call('/reports/machine-orders?from=2026-01-01&to=2026-12-10&market=FOREIGN');assert.ok(legacy.rows.every(r=>r.orderKind==='MACHINE'));
 const pinnedMachine=await call('/reports/machine-orders?from=2026-01-01&to=2026-12-10&orderKind=ALL');assert.ok(pinnedMachine.rows.length);assert.ok(pinnedMachine.rows.every(r=>r.orderKind==='MACHINE'));
 const bothKinds=await call('/reports/products?from=2026-01-01&to=2026-12-10&orderKind=ALL');assert.deepEqual([...new Set(bothKinds.rows.map(r=>r.orderKind))].sort(),['MACHINE','SPARE_PART']);
 const activity=await call('/account-activity?'+filter);assert.ok(activity.rows.length>=3);assert.ok(activity.rows.every(r=>r.customerId===foreign.id&&r.orderKind==='SPARE_PART'));assert.equal(activity.summary.deliveredValue,480);assert.equal(activity.summary.debit,480);assert.equal(activity.summary.credit,480);
 const exactShipment=await call('/shipments?'+filter+'&customerId='+foreign.id+'&productId='+part.id+'&orderFrom=2026-12-01&orderTo=2026-12-01');assert.equal(exactShipment.length,1);
 assert.equal((await call('/shipments?'+filter+'&customerId='+home.id)).length,0);
 await call('/shipments?orderFrom=2026-12-10&orderTo=2026-12-01','GET',undefined,2,400);
 const allActivity=await call('/account-activity?market=FOREIGN');assert.equal(allActivity.summary.deliveredValue,840);
 await call('/receipts','POST',{customerId:foreign.id,method:'BANK_TRANSFER',receiptDate:'2026-12-02',amount:30,currency:'TRY',exchangeRate:1,note:'Siparişe bağlanmamış avans'},2,201);
 const withAdvance=await call('/account-activity?'+filter);assert.equal(withAdvance.summary.credit,480);assert.equal(withAdvance.summary.closing,-30);
 const generic=await call('/account-activity?market=FOREIGN');assert.equal(generic.summary.credit,870);
 const workspace=await call('/workspace?'+filter+'&days=30');assert.ok(workspace.groups.every(g=>g.items.every(i=>!i.label?.includes('Domestic'))));
 const csv=await fetch('http://local/api/account-activity?format=CSV&'+filter,{headers:{'x-user-id':'2'}});assert.equal(csv.status,200);const text=await csv.text();assert.ok(text.includes('Overseas buyer'));assert.ok(!text.includes('Domestic buyer'));assert.ok(!text.includes('Overseas TEST'));
 await call('/sales?market=INVALID','GET',undefined,2,400);await call('/account-activity?orderKind=INVALID','GET',undefined,2,400);
 const info=await call('/reports/doubtful','POST',{customerName:'Independent overseas note',amount:12,market:'FOREIGN'},2,201);
 assert.ok((await call('/reports/doubtful?market=FOREIGN')).rows.some(r=>r.id===info.id));assert.ok(!(await call('/reports/doubtful?market=DOMESTIC')).rows.some(r=>r.id===info.id));
 migrate();assert.equal((await call('/reports/doubtful?market=FOREIGN')).rows.find(r=>r.id===info.id).amount,12);
 // The global collection alarm follows the same market filter as the page.
 for(const order of orders.filter(o=>o.kind==='SPARE_PART')){
  db.prepare('UPDATE customers SET balance=100 WHERE id=?').run(order.customer);
  db.prepare("INSERT INTO payment_schedules(sale_id,sequence_no,payment_type,due_date,amount) VALUES(?,99,'BANK_TRANSFER','2020-01-01',10)").run(order.id);
 }
 const foreignAlerts=await call('/payment-alerts?market=FOREIGN');
 assert.ok(foreignAlerts.items.length>0);assert.ok(foreignAlerts.items.every(i=>i.customerId===foreign.id));
 const domesticAlerts=await call('/payment-alerts?market=DOMESTIC');
 assert.ok(domesticAlerts.items.length>0);assert.ok(domesticAlerts.items.every(i=>i.customerId===home.id));
 const allAlerts=await call('/payment-alerts');assert.equal(allAlerts.items.length,foreignAlerts.items.length+domesticAlerts.items.length);
 const before=JSON.stringify(db.prepare('SELECT id,balance FROM customers ORDER BY id').all());
 await call(`/customers/${foreign.id}`,'PUT',{name:'Overseas buyer',isForeign:false});
 assert.equal((await call('/sales?'+filter)).length,0);assert.ok((await call('/sales?market=DOMESTIC&orderKind=SPARE_PART')).some(s=>s.customerId===foreign.id));assert.equal(JSON.stringify(db.prepare('SELECT id,balance FROM customers ORDER BY id').all()),before);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: end-to-end region/type filters, custom kg parts, dashboard, orders, shipments, reports, statement/CSV, legacy defaults, test isolation, informational region and reclassification.');
}finally{db.close();}
