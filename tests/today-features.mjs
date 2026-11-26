import {createHash} from 'node:crypto';
import {backupDatabase} from '../scripts/backup.mjs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalFetch} from './in-process-api.mjs';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-new-features-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');const fetch=createLocalFetch(app);
let passed=0;
async function req(cookie,path,method='GET',body,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,status,`${path}: ${JSON.stringify(j)}`);passed++;return j;}
async function login(email){const r=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'Celmak!2026'})});assert.equal(r.status,200);return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
try{
 const admin=await login('mehmet@celmak.com'),sales=await login('selin@celmak.com');
 const product=await req(admin,'/products/parts','POST',{code:'NEW-TEST',name:'Test',partCategory:'STANDARD',unit:'Adet',unitPrice:10,vatRate:0,stockQuantity:100},201);
 const customer=async(name)=>req(admin,'/customers','POST',{name,riskLimit:10000},201);
 const payload=(id)=>({customerId:id,orderKind:'SPARE_PART',paymentMethod:'SPLIT',paymentTermDays:30,downPayment:0,currency:'TRY',exchangeRate:1,approvalAssigneeId:2,items:[{productId:product.id,quantity:1,unitPrice:10,vatRate:0}],paymentSchedule:[{paymentType:'CREDIT_CARD',dueDate:'2026-01-01',amount:9}]});
 const approve=async(id)=>{await req(sales,`/sales/${id}/submit`,'POST');const queue=await req(admin,'/approvals');const a=queue.find(x=>x.saleId===id&&x.status==='PENDING');await req(admin,`/approvals/${a.id}/decision`,'POST',{decision:'APPROVED'});};
 const c=await customer('Shortfall no advance');
 await req(sales,'/sales','POST',payload(c.id),409);
 await req(sales,'/sales','POST',{...payload(c.id),shortfallPolicy:'USE_ADVANCE'},409);
 const open=await req(sales,'/sales','POST',{...payload(c.id),shortfallPolicy:'OPEN_ACCOUNT'},201);await approve(open.id);
 let d=await req(admin,`/sales/${open.id}/detail`);assert.equal(d.sale.shortfallAmount,1);assert.equal(d.schedule[0].paymentType,'CREDIT_CARD');
 await req(admin,'/receipts','POST',{customerId:c.id,paymentScheduleId:d.schedule[0].id,method:'CREDIT_CARD',receiptDate:'2026-01-01',amount:9,currency:'TRY',exchangeRate:1},201);
 assert.equal((await req(admin,`/customers/${c.id}/ledger`)).customer.balance,1);
 const adv=await customer('Shortfall with advance');await req(admin,'/receipts','POST',{customerId:adv.id,method:'BANK_TRANSFER',receiptDate:'2026-01-01',amount:1,currency:'TRY',exchangeRate:1},201);
 const use=await req(sales,'/sales','POST',{...payload(adv.id),shortfallPolicy:'USE_ADVANCE'},201);await approve(use.id);d=await req(admin,`/sales/${use.id}/detail`);assert.equal(d.sale.advanceAmount,1);
 const excess=await customer('Excess');const p={...payload(excess.id),paymentMethod:'TERM',downPayment:11,paymentSchedule:undefined};await req(sales,'/sales','POST',p,409);
 const extra=await req(sales,'/sales','POST',{...p,overpaymentPolicy:'CREDIT_BALANCE'},201);await approve(extra.id);assert.equal((await req(admin,`/customers/${excess.id}/ledger`)).customer.balance,-1);
 await req(admin,`/customers/${excess.id}/advance-balance`,'PUT',{amount:5,expectedBalance:-1,reason:'Test correction'});assert.equal((await req(admin,`/customers/${excess.id}/ledger`)).customer.balance,-5);
 await req(admin,`/customers/${excess.id}/advance-balance`,'PUT',{amount:7,expectedBalance:-1,reason:'Stale correction'},409);
 await req(sales,`/customers/${excess.id}/advance-balance`,'PUT',{amount:7,expectedBalance:-5,reason:'Denied'},403);
 const before=db.prepare('SELECT SUM(balance) n FROM customers').get().n;const report=await req(admin,'/reports/doubtful');assert.equal(report.total,936529.01);
 const info=await req(admin,'/reports/doubtful','POST',{customerName:'Information only',amount:123,note:'Test'},201);await req(admin,`/reports/doubtful/${info.id}`,'PUT',{customerName:'Information updated',amount:124,note:'Updated'});await req(admin,`/reports/doubtful/${info.id}`,'DELETE');assert.equal(db.prepare('SELECT SUM(balance) n FROM customers').get().n,before);
 const alarms=await req(admin,'/payment-alerts');assert.ok(alarms.items.some(x=>x.customerId===adv.id));assert.ok(!alarms.items.some(x=>x.customerId===excess.id));
 await req(admin,'/shipments/999/status','POST',{status:'IN_TRANSIT'},400);


 const intake={customerId:c.id,amount:10,currency:'TRY',exchangeRate:1,issuer:'Test Issuer',bankName:'Bank',serialNumber:'QA-ONE',issueDate:'2026-01-01',dueDate:'2026-12-01'};
 const instrument=await req(admin,'/instruments/intake','POST',intake,201);
 const instrument2=await req(admin,'/instruments/intake','POST',{...intake,serialNumber:'QA-TWO'},201);
 await req(admin,`/instruments/${instrument2.id}`,'PUT',{issuer:intake.issuer,bankName:intake.bankName,serialNumber:intake.serialNumber,issueDate:intake.issueDate},409);
 await req(admin,`/instruments/${instrument2.id}`,'PUT',{issuer:intake.issuer,bankName:intake.bankName,serialNumber:'QA-TWO',issueDate:'2027-01-01'},400);
 await req(admin,`/instruments/${instrument.id}/movements`,'POST',{status:'IN_PORTFOLIO',movementDate:'2026-01-01'},409);
 await req(admin,`/instruments/${instrument.id}/movements`,'POST',{status:'COLLECTED',movementDate:'2099-01-01'},400);
 db.prepare("UPDATE negotiable_instruments SET status='ASSIGNED' WHERE id=?").run(instrument2.id);
 await req(admin,`/instruments/${instrument2.id}/movements`,'POST',{status:'COLLECTED',movementDate:'2026-01-01'},409);
 console.log('PASS: duplicate check identity, invalid issue date, repeated movement, future collection, transferred check closed');
 // Delivery audit regressions: financial validation, duplicate submissions and security.
 const receiptBody={customerId:excess.id,method:'BANK_TRANSFER',receiptDate:'2026-01-01',amount:1,currency:'TRY',exchangeRate:1};
 await req(admin,'/receipts','POST',{...receiptBody,amount:0.001},400);
 await req(admin,'/receipts','POST',{...receiptBody,exchangeRate:2},400);
 await req(admin,'/receipts','POST',{...receiptBody,receiptDate:'2099-01-01'},400);
 await req(admin,'/receipts','POST',{...receiptBody,saleId:open.id},400);
 await req(admin,'/receipts','POST',{...receiptBody,method:'CHECK'},400);
 async function keyed(cookie,path,body,key,status=201){const r=await fetch('http://local/api'+path,{method:'POST',headers:{'content-type':'application/json',cookie,'Idempotency-Key':key},body:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,status,JSON.stringify(j));passed++;return j;}
 const receiptKey=crypto.randomUUID();const first=await keyed(admin,'/receipts',receiptBody,receiptKey);const second=await keyed(admin,'/receipts',receiptBody,receiptKey);assert.equal(first.id,second.id);assert.ok(second.message);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM receipts WHERE id=?").get(first.id).n,1);
 await keyed(admin,'/receipts',{...receiptBody,amount:2},receiptKey,400);
 const orderKey=crypto.randomUUID();const orderBody={...payload(excess.id),shortfallPolicy:'OPEN_ACCOUNT'};const initial=await keyed(sales,'/sales',orderBody,orderKey);const repeated=await keyed(sales,'/sales',orderBody,orderKey);assert.equal(initial.id,repeated.id);
 d=await req(admin,`/sales/${extra.id}/detail`);
 await req(admin,'/shipments','POST',{saleId:extra.id,plannedDate:'2026-01-01',deliveryAddress:'Test address',items:[{saleItemId:d.items[0].id,quantity:0.6},{saleItemId:d.items[0].id,quantity:0.6}]},400);
 // A pending or rejected revision must not affect the approved order or ledger.
 const oldBalance=(await req(admin,`/customers/${c.id}/ledger`)).customer.balance;
 d=await req(admin,`/sales/${open.id}/detail`);
 const revision=await req(admin,`/sales/${open.id}/amendments`,'POST',{amendmentDate:'2026-01-01',reason:'Review test',items:d.items.map(x=>({saleItemId:x.id,productId:x.productId,quantity:x.quantity,unitPrice:11,vatRate:x.vatRate}))},201);
 const ayse=await login('ayse@celmak.com');const queued=(await req(ayse,'/approvals')).find(x=>x.revisionRequestId===revision.revisionId);assert.ok(queued);
 assert.equal((await req(admin,`/sales/${open.id}/detail`)).sale.grandTotal,10);
 await req(ayse,`/approvals/${queued.id}/decision`,'POST',{decision:'REJECTED',reason:'Do not apply'});
 assert.equal((await req(admin,`/sales/${open.id}/detail`)).sale.grandTotal,10);assert.equal((await req(admin,`/customers/${c.id}/ledger`)).customer.balance,oldBalance);
 db.prepare("UPDATE users SET two_factor_enabled=1,totp_secret='JBSWY3DPEHPK3PXP' WHERE id=2").run();
 await req(admin,'/auth/2fa/setup','POST',{},409);assert.equal(db.prepare('SELECT two_factor_enabled n FROM users WHERE id=2').get().n,1);
 let limited=false;for(let i=0;i<45;i++){const r=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'unknown@example.com',password:'invalid-password'})});if(r.status===429){limited=true;break;}assert.equal(r.status,401);}assert.ok(limited,'Login attempts must be limited');
 console.log('PASS: financial context, idempotency, shipment duplicates, revision rejection isolation, 2FA preservation, login rate limiting');

 const sizeCheck={...payload(c.id),paymentMethod:'CASH',paymentSchedule:undefined};await req(sales,'/sales','POST',{...sizeCheck,items:[{productId:product.id,quantity:1,unitPrice:1e300,vatRate:0}]},400);await req(sales,'/sales','POST',{...sizeCheck,items:[{productId:product.id,quantity:1,unitPrice:0.001,vatRate:0}]},400);
 // Partial receipts reverse only their own paid portion and reopen the schedule.
 const partialCustomer=await customer('Partial reverse audit');
 const partialOrder=await req(sales,'/sales','POST',{...payload(partialCustomer.id),paymentSchedule:[{paymentType:'BANK_TRANSFER',dueDate:'2026-01-01',amount:10}]},201);await approve(partialOrder.id);
 const partialDetail=await req(admin,`/sales/${partialOrder.id}/detail`);
 const partialReceipt=await req(admin,'/receipts','POST',{customerId:partialCustomer.id,paymentScheduleId:partialDetail.schedule[0].id,method:'BANK_TRANSFER',receiptDate:'2026-01-01',amount:4,currency:'TRY',exchangeRate:1},201);
 assert.equal((await req(admin,`/customers/${partialCustomer.id}/ledger`)).customer.balance,6);
 await req(admin,`/receipts/${partialReceipt.id}/reverse`,'POST',{reason:'x'},400);
 await req(sales,`/receipts/${partialReceipt.id}/reverse`,'POST',{reason:'Denied'},403);
 await req(admin,`/receipts/${partialReceipt.id}/reverse`,'POST',{reason:'Wrong entry'});
 const reversedLedger=await req(admin,`/customers/${partialCustomer.id}/ledger`);assert.equal(reversedLedger.customer.balance,10);assert.equal(reversedLedger.schedules[0].remainingAmount,10);assert.equal(reversedLedger.receipts.find(x=>x.id===partialReceipt.id).status,'REVERSED');
 await req(admin,`/receipts/${partialReceipt.id}/reverse`,'POST',{reason:'Repeat'},404);
 // Repeated bounce/recovery cycles cannot lose or duplicate customer credits.
 const recovered=await customer('Repeated check recovery');
 const recovery=await req(admin,'/instruments/intake','POST',{...intake,customerId:recovered.id,serialNumber:'RECOVERY-01',amount:10},201);
 for(let cycle=0;cycle<2;cycle++){
   await req(admin,`/instruments/${recovery.id}/movements`,'POST',{status:'BOUNCED',movementDate:'2026-11-20'});
   assert.equal((await req(admin,`/customers/${recovered.id}/ledger`)).customer.balance,0);
   await req(admin,`/instruments/${recovery.id}/movements`,'POST',{status:'IN_PORTFOLIO',movementDate:'2026-11-20'});
   assert.equal((await req(admin,`/customers/${recovered.id}/ledger`)).customer.balance,-10);
 }
 await req(admin,`/instruments/${recovery.id}/movements`,'POST',{status:'RETURNED',movementDate:'2026-11-20'});assert.equal((await req(admin,`/customers/${recovered.id}/ledger`)).customer.balance,0);
 const fxCustomer=await customer('Foreign currency collection');
 const fx=await req(admin,'/instruments/intake','POST',{...intake,customerId:fxCustomer.id,serialNumber:'FX-01',amount:10,currency:'USD',exchangeRate:50},201);
 await req(admin,`/instruments/${fx.id}/movements`,'POST',{status:'COLLECTED',movementDate:'2026-11-20',exchangeRate:60});
 const fxLedger=await req(admin,`/customers/${fxCustomer.id}/ledger`);assert.equal(fxLedger.customer.balance,-500,'Bank FX gain must not reopen an already settled customer debt');
 const fxReceipt=fxLedger.receipts.find(x=>x.reference===fx.number);assert.ok(fxReceipt);
 await req(admin,`/receipts/${fxReceipt.id}/reverse`,'POST',{reason:'Must use instrument workflow'},409);
 await req(admin,`/receipts/${fxReceipt.id}`,'PUT',{method:'BANK_TRANSFER',receiptDate:'2026-01-01',amount:10,exchangeRate:60,reason:'Must not correct instrument receipt'},409);
 await req(admin,'/e-documents','POST',{documentType:'E_INVOICE',sourceType:'SALE',sourceId:999999},404);
 await req(admin,'/e-documents','POST',{documentType:'E_INVOICE',sourceType:'SALE',sourceId:initial.id},409);
 await req(admin,'/configuration/edocument.provider','PUT',{value:'LOGO'});
 await req(admin,'/e-documents','POST',{documentType:'E_INVOICE',sourceType:'SALE',sourceId:extra.id},201);
 await req(admin,'/e-documents','POST',{documentType:'E_INVOICE',sourceType:'SALE',sourceId:extra.id},409);
 console.log('PASS: partial receipt reversal, reopening schedule, instrument receipt protection, repeated bounce/recovery, FX collection balance, document source and duplicate validation');
 const reset1=crypto.randomUUID(),reset2=crypto.randomUUID();for(const token of [reset1,reset2])db.prepare("INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES (1,?,datetime('now','+30 minutes'))").run(createHash('sha256').update(token).digest('hex'));
 await req('','/auth/reset-password','POST',{token:reset1,password:'Changed-password-2026!'});
 await req('','/auth/reset-password','POST',{token:reset2,password:'Must-not-work-2026!'},400);
 await req(sales,'/session','GET',undefined,401);await req(admin,'/session');
 console.log('PASS: password reset invalidates all older links and user sessions without affecting another user');
 const roundingCustomer=await customer('Currency precision audit');const roundedReceipt=await req(admin,'/receipts','POST',{customerId:roundingCustomer.id,method:'BANK_TRANSFER',receiptDate:'2026-01-01',amount:1.23,currency:'USD',exchangeRate:41.2345},201);assert.equal((await req(admin,`/customers/${roundingCustomer.id}/ledger`)).customer.balance,-50.72);await req(admin,`/receipts/${roundedReceipt.id}/reverse`,'POST',{reason:'Rounding recovery'});assert.equal((await req(admin,`/customers/${roundingCustomer.id}/ledger`)).customer.balance,0);console.log('PASS: currency conversion rounded to cents, reversal restores exact balance');
 const allBalances=db.prepare('SELECT c.id,c.balance,ROUND(COALESCE(SUM(t.debit-t.credit),0),2) ledgerBalance FROM customers c LEFT JOIN account_transactions t ON t.customer_id=c.id GROUP BY c.id').all();for(const row of allBalances)assert.equal(Number(row.balance.toFixed(2)),row.ledgerBalance,`Ledger mismatch for customer ${row.id}`);console.log(`PASS: ledger and stored balance match for all ${allBalances.length} test customers`);
 const backupPath=join(process.env.DATA_DIR,'backup-test.db');backupDatabase(join(process.env.DATA_DIR,'celmak.db'),backupPath);const copy=new DatabaseSync(backupPath,{readOnly:true});assert.deepEqual(copy.prepare('SELECT id,balance FROM customers ORDER BY id').all(),db.prepare('SELECT id,balance FROM customers ORDER BY id').all());copy.close();assert.throws(()=>backupDatabase(join(process.env.DATA_DIR,'celmak.db'),backupPath));console.log('PASS: live WAL-safe backup, identical balances, overwrite prevention');
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 console.log(`PASS: ${passed} API assertions; shortfall consent/open balance/advance, card collections, overpayment -1 balance, advance edit/stale/permissions, doubtful CRUD/isolation, due alarms, shipment status restriction`);
}finally{db.close();}
