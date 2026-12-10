import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'celmak-form-balance-'));
process.env.DATA_DIR=dir;process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
const admin=db.prepare("SELECT id FROM users WHERE role='ADMIN' LIMIT 1").get().id;
async function call(path,method='GET',body,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(admin)},...(body===undefined?{}:{body:JSON.stringify(body)})});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
try{
 const c=await call('/customers','POST',{name:'Form balance buyer'},201);
 const p=await call('/products/custom','POST',{name:'Form balance part',orderKind:'SPARE_PART',unit:'Adet',vatRate:20},201);
 const payload={customerId:c.id,orderKind:'SPARE_PART',formName:'Fixture seller',paymentMethod:'CASH',paymentTermDays:30,downPayment:0,items:[{productId:p.id,quantity:1,unitPrice:120,vatRate:20}]};
 const cash=await call('/sales','POST',payload,201),card=await call('/sales','POST',{...payload,paymentMethod:'CREDIT_CARD'},201);
 const summary=async(id)=>(await call(`/sales/${id}/detail`)).paymentSummary;
 assert.equal((await summary(cash.id)).outstandingTry,0);assert.equal((await summary(card.id)).outstandingTry,0);
 const term=await call('/sales','POST',{...payload,paymentMethod:'TERM',paymentSchedule:[{dueDate:'2027-01-31',amount:120}]},201);
 assert.equal((await summary(term.id)).outstandingTry,120);
 // An unrelated payment belongs to the customer account, not automatically this order.
 await call('/receipts','POST',{customerId:c.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:20,currency:'TRY',exchangeRate:1},201);
 assert.equal((await summary(term.id)).outstandingTry,120);
 const receipt=await call('/receipts','POST',{customerId:c.id,saleId:term.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:40,currency:'TRY',exchangeRate:1},201);
 assert.equal((await summary(term.id)).outstandingTry,80);
 await call(`/receipts/${receipt.id}/reverse`,'POST',{reason:'Fixture correction'});assert.equal((await summary(term.id)).outstandingTry,120);
 const check=await call('/sales','POST',{...payload,paymentMethod:'CHECK',instrumentType:'CHECK',instrumentCount:1,paymentSchedule:[{paymentType:'CHECK',dueDate:'2027-01-31',amount:120}]},201);
 const instrument=(await call(`/sales/${check.id}/detail`)).schedule[0].instrumentId;
 const instrumentNumber=db.prepare('SELECT number FROM negotiable_instruments WHERE id=?').get(instrument).number;
 await call('/receipts','POST',{customerId:c.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:5,currency:'TRY',exchangeRate:1,reference:instrumentNumber},201);
 assert.equal((await summary(check.id)).outstandingTry,120,'A free-text transfer reference does not allocate the receipt to an order');
 await call(`/instruments/${instrument}`,'PUT',{issuer:'Form balance buyer',serialNumber:'FORM-CHECK-1',bankName:'Fixture Bank',issueDate:'2026-12-01'});
 await call(`/instruments/${instrument}/movements`,'POST',{status:'IN_PORTFOLIO',movementDate:'2026-12-01'});
 assert.equal((await summary(check.id)).outstandingTry,0);
 await call(`/instruments/${instrument}/movements`,'POST',{status:'BOUNCED',movementDate:'2026-12-01'});
 assert.equal((await summary(check.id)).outstandingTry,120);
 const cashDetail=await call(`/sales/${cash.id}/detail`);
 const shipment=await call('/shipments','POST',{saleId:cash.id,plannedDate:'2026-12-01',deliveryAddress:'Fixture delivery',items:[{saleItemId:cashDetail.items[0].id,quantity:1}]},201);
 await call(`/shipments/${shipment.id}/status`,'POST',{status:'DELIVERED',recipientName:'Fixture recipient',actualDate:'2026-12-01'});
 await call(`/sales/${cash.id}/returns`,'POST',{returnDate:'2026-12-01',reason:'Fixture returned goods',items:[{saleItemId:cashDetail.items[0].id,quantity:1}]},201);
 assert.equal((await summary(cash.id)).outstandingTry,0);assert.equal((await summary(cash.id)).creditTry,120);
 const cardDetail=await call(`/sales/${card.id}/detail`);
 await call(`/sales/${card.id}/amendments`,'POST',{amendmentDate:'2026-12-01',reason:'Fixture price difference',settlement:'OPEN_ACCOUNT',items:[{saleItemId:cardDetail.items[0].id,productId:p.id,quantity:1,unitPrice:150,vatRate:20}]},201);
 assert.equal((await summary(card.id)).outstandingTry,30);
 // Apply existing TL credit at the order's fixed FX rate exactly once.
 const fx=await call('/customers','POST',{name:'FX form balance buyer'},201);
 await call('/receipts','POST',{customerId:fx.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:100,currency:'EUR',exchangeRate:40},201);
 const prepaid=await call('/sales','POST',{...payload,customerId:fx.id,paymentMethod:'TERM',currency:'USD',exchangeRate:40,advanceAmount:3,items:[{productId:p.id,quantity:1,unitPrice:3,vatRate:20}]},201);
 assert.equal((await summary(prepaid.id)).outstandingTry,0);
 const cent=await call('/sales','POST',{...payload,customerId:fx.id,paymentMethod:'TERM',currency:'USD',exchangeRate:1.5,advanceAmount:0.01,items:[{productId:p.id,quantity:1,unitPrice:0.01,vatRate:20}]},201);
 const centDetail=await call(`/sales/${cent.id}/detail`);assert.equal(centDetail.sale.advanceAppliedTry,0.01);assert.equal(centDetail.paymentSummary.balanceTry,0);
 const machine=db.prepare("SELECT id FROM products WHERE part_category='MACHINE' LIMIT 1").get();
 const draft=await call('/sales','POST',{...payload,orderKind:'MACHINE',items:[{productId:machine.id,quantity:1,unitPrice:120,vatRate:20}]},201);
 assert.equal((await summary(draft.id)).recorded,false);assert.equal((await summary(draft.id)).balanceTry,null);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: PDF balance uses posted order movements; cash/card, partial receipt/reversal, general payments, FX advance and unposted drafts remain distinct.');
}finally{db.close();rmSync(dir,{recursive:true,force:true});}
