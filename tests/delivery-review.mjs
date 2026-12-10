import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalFetch} from './in-process-api.mjs';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-delivery-review-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
const fetch=createLocalFetch(app);
async function login(email){const r=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'Celmak!2026'})});assert.equal(r.status,200);return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
async function req(cookie,path,method='GET',body,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,status,`${path}: ${JSON.stringify(j)}`);return j;}
try{
 const admin=await login('mehmet@celmak.com'),sales=await login('selin@celmak.com');
 const customer=async(name,tags=['CUSTOMER'])=>req(admin,'/customers','POST',{name,tags,riskLimit:1000000},201);
 const balance=async id=>(await req(admin,`/customers/${id}/ledger`)).customer.balance;
 const base=await req(admin,'/dashboard');
 const supplier=await customer('Delivery supplier',['SUPPLIER']);
 await req(admin,`/customers/${supplier.id}/advance-balance`,'PUT',{amount:100,expectedBalance:0,reason:'Opening supplier debt'});
 const advance=await customer('Delivery advance');
 await req(admin,'/receipts','POST',{customerId:advance.id,method:'CASH',receiptDate:'2026-11-20',amount:25,currency:'TRY',exchangeRate:1},201);
 assert.equal((await req(admin,'/dashboard')).totals.receivables,base.totals.receivables,'supplier debt and customer advances must not reduce receivables');
 const cent=await customer('Delivery one cent');
 await req(admin,'/customers/opening-balances','POST',{date:'2026-11-20',rows:[{customerId:cent.id,name:'Delivery one cent',amount:0.01}]},201);
 assert.equal((await req(admin,'/dashboard')).totals.receivables,base.totals.receivables+0.01);
 const debtor=await customer('Delivery USD debtor');
 const product=await req(admin,'/products/parts','POST',{code:'DELIVERY-PART',name:'Delivery part',partCategory:'STANDARD',unit:'Adet',unitPrice:10,vatRate:0,stockQuantity:100},201);
 // Keep this approval regression on a machine fixture; spare orders now finalize immediately.
 db.prepare("UPDATE products SET part_category='MACHINE' WHERE id=?").run(product.id);
 await req(admin,'/products/parts','POST',{code:'INVALID-VAT',name:'Invalid VAT part',partCategory:'STANDARD',unit:'Adet',unitPrice:10,vatRate:5,stockQuantity:100},400);
 const sale=await req(sales,'/sales','POST',{formName:'Independent Form Name',customerId:debtor.id,orderKind:'MACHINE',paymentMethod:'TERM',paymentTermDays:30,downPayment:0,currency:'USD',exchangeRate:35,approvalAssigneeId:2,items:[{productId:product.id,quantity:1,unitPrice:10,vatRate:0}],paymentSchedule:[{dueDate:'2026-11-20',amount:10}]},201);
 await req(sales,`/sales/${sale.id}/submit`,'POST');
 const approval=(await req(admin,'/approvals')).find(a=>a.saleId===sale.id);
 assert.equal((await req(admin,'/dashboard')).totals.pendingApprovals,(await req(admin,'/notifications')).pendingApprovals);
 await req(admin,`/approvals/${approval.id}/decision`,'POST',{decision:'APPROVED'});
 const dashboard=await req(admin,'/dashboard');
 assert.equal(dashboard.totals.approvedSales,base.totals.approvedSales+350);
 assert.equal(dashboard.totals.receivables,base.totals.receivables+350.01);
 const recent=dashboard.recent.find(s=>s.id===sale.id);assert.equal(recent.currency,'USD');assert.equal(recent.exchangeRate,35);
 const detail=(await req(admin,`/sales/${sale.id}/detail`)).sale;assert.equal(detail.formName,'Independent Form Name');assert.notEqual(detail.createdBy,detail.formName);
 await req(admin,`/customers/${debtor.id}/test-status`,'PUT',{isTest:true});
 assert.equal((await req(admin,'/dashboard')).totals.approvedSales,base.totals.approvedSales);
 assert.equal((await req(admin,'/dashboard?scope=TEST')).totals.approvedSales,350);
 console.log('PASS: dashboard converts USD to TL, preserves original row currency, excludes supplier debt/advances, includes one cent and respects test scopes and assigned approvals.');

 let serial=0;
 const intake=async(id,amount=10)=>req(admin,'/instruments/intake','POST',{customerId:id,amount,currency:'TRY',exchangeRate:1,issuer:'Delivery issuer',serialNumber:`DELIVERY-${++serial}`,bankName:'Test bank',issueDate:'2026-11-20',dueDate:'2026-12-20'},201);
 const source=await customer('Delivery check source');
 const check=await intake(source.id);
 await req(admin,'/instruments/intake','POST',{customerId:source.id,amount:10,currency:'TRY',exchangeRate:1,issuer:'Future issuer',serialNumber:'FUTURE-01',bankName:'Test bank',issueDate:'2099-01-01',dueDate:'2099-01-02'},400);
 await req(admin,`/instruments/${check.id}/discount`,'POST',{company:'Test finance',discountRate:5,transactionDate:'2099-01-01'},400);
 const testSupplier=await customer('Delivery test supplier',['SUPPLIER']);
 await req(admin,`/customers/${testSupplier.id}/test-status`,'PUT',{isTest:true});
 await req(admin,`/customers/${testSupplier.id}/advance-balance`,'PUT',{amount:100,expectedBalance:0,reason:'Test supplier debt'});
 const endorsement={counterpartyCustomerId:supplier.id,settlementAmount:10,transactionDate:'2026-11-20',documentReference:'DELIVERY-INVOICE'};
 await req(admin,`/instruments/${check.id}/endorse`,'POST',{...endorsement,transactionDate:'2099-01-01'},400);
 await req(admin,`/instruments/${check.id}/endorse`,'POST',{...endorsement,counterpartyCustomerId:testSupplier.id},409);
 assert.equal(await balance(testSupplier.id),-100);assert.equal(await balance(source.id),-10);
 for(let cycle=0;cycle<2;cycle++){
  await req(admin,`/instruments/${check.id}/endorse`,'POST',endorsement);
  assert.equal(await balance(supplier.id),-90);
  await req(admin,`/customers/${source.id}/test-status`,'PUT',{isTest:true},409);
  await req(admin,`/customers/${supplier.id}/test-status`,'PUT',{isTest:true},409);
  await req(admin,`/instruments/${check.id}/movements`,'POST',{status:'BOUNCED',movementDate:'2026-11-20'});
  assert.equal(await balance(source.id),0);assert.equal(await balance(supplier.id),-100);
  await req(admin,`/instruments/${check.id}/movements`,'POST',{status:'BOUNCED',movementDate:'2026-11-20'},409);
  await req(admin,`/instruments/${check.id}/movements`,'POST',{status:'IN_PORTFOLIO',movementDate:'2026-11-20'});
  assert.equal(await balance(source.id),-10);
 }
 await req(admin,`/instruments/${check.id}/movements`,'POST',{status:'BOUNCED',movementDate:'2026-11-20'});
 assert.equal(await balance(source.id),0);assert.equal(await balance(supplier.id),-100,'a recovered check must not reopen a historical supplier settlement twice');
 console.log('PASS: cross-scope endorsements and linked scope changes are blocked; two endorsement/bounce/recovery cycles update both customers once per movement.');

 for(const withRecourse of [true,false]){
  const c=await customer(`Delivery discounted ${withRecourse}`),check=await intake(c.id);
  await req(admin,`/instruments/${check.id}/discount`,'POST',{company:'Test finance',discountRate:5,withRecourse,transactionDate:'2026-11-20'});
  await req(admin,`/instruments/${check.id}/movements`,'POST',{status:'BOUNCED',movementDate:'2026-11-20'},withRecourse?200:409);
  assert.equal(await balance(c.id),withRecourse?0:-10);
 }
 const collected=await intake(source.id);
 await req(admin,`/instruments/${collected.id}/movements`,'POST',{status:'COLLECTED',movementDate:'2026-11-20'});
 const row=(await req(admin,'/instruments')).find(i=>i.id===collected.id);
 assert.equal(row.collectionDate,'2026-11-20');assert.equal(row.collectedTryAmount,10);
 await req(admin,`/instruments/${collected.id}/movements`,'POST',{status:'BOUNCED',movementDate:'2026-11-20'},409);
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 assert.equal(db.prepare('SELECT c.id FROM customers c LEFT JOIN account_transactions t ON t.customer_id=c.id GROUP BY c.id HAVING ABS(c.balance-COALESCE(SUM(t.debit-t.credit),0))>0.009').all().length,0);
 console.log('PASS: recourse-only failure, standalone check collection details, closed check protection, ledger consistency and foreign keys.');
}finally{db.close();}
