import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-company-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db,migrate}=await import('../server/database.ts');const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
async function call(path,method='GET',body,company='CELMAK',status=200){const u=new URL('http://local/api'+path);u.searchParams.set('company',company);const r=await fetch(u,{method,headers:{'content-type':'application/json','x-user-id':'2'},body:body===undefined?undefined:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
try{
 const c=await call('/customers','POST',{name:'Shared foreign company fixture',isForeign:true,country:'Almanya'},'CELMAK',201);
 await call(`/customers/${c.id}/opening-balance`,'POST',{amount:100,date:'2026-12-01'},'CELMAK',201);
 await call(`/customers/${c.id}/opening-balance`,'POST',{amount:200,date:'2026-12-01'},'CELPA',201);
 const ledger=company=>call(`/customers/${c.id}/ledger`,'GET',undefined,company);
 assert.equal((await ledger('CELMAK')).customer.balance,100);assert.equal((await ledger('CELPA')).customer.balance,200);
 assert.equal((await ledger('CELMAK')).opening.amount,100);assert.equal((await ledger('CELPA')).opening.amount,200);
 await call('/receipts','POST',{customerId:c.id,amount:250,method:'BANK_TRANSFER',receiptDate:'2026-12-02',currency:'TRY',exchangeRate:1},'CELPA',201);
 assert.equal((await ledger('CELPA')).customer.balance,-50);assert.equal((await ledger('CELMAK')).customer.balance,100);
 assert.equal((await ledger('CELPA')).transactions.length,2);assert.equal((await ledger('CELMAK')).transactions.length,1);
 const machine=(await call('/products')).find(p=>p.partCategory==='MACHINE');
 const sale={customerId:c.id,formName:'Company seller',orderKind:'MACHINE',paymentMethod:'TERM',paymentTermDays:30,downPayment:0,shortfallPolicy:'OPEN_ACCOUNT',items:[{productId:machine.id,quantity:1,unitPrice:100,vatRate:0}]};
 await call('/sales','POST',{...sale,advanceAmount:50},'CELMAK',400);
 const saved=await call('/sales','POST',{...sale,advanceAmount:50},'CELPA',201);
 assert.equal((await ledger('CELPA')).customer.balance,50);assert.equal((await ledger('CELMAK')).customer.balance,100);
 assert.ok(!(await call('/sales')).some(r=>r.id===saved.id));assert.ok((await call('/sales','GET',undefined,'CELPA')).some(r=>r.id===saved.id));
 await call('/receipts','POST',{customerId:c.id,saleId:saved.id,amount:10,method:'BANK_TRANSFER',receiptDate:'2026-12-03'},'CELMAK',409);
 const detailCelpa=await call(`/customers/${c.id}`,'GET',undefined,'CELPA'),detailCelmak=await call(`/customers/${c.id}`);
 assert.equal(detailCelpa.stats.approvedSales,1);assert.equal(detailCelmak.stats.approvedSales,0);
 const statement=await call(`/account-activity?customerId=${c.id}`,'GET',undefined,'CELPA');assert.equal(statement.summary.closing,50);
 assert.equal((await call(`/account-activity?customerId=${c.id}`)).summary.closing,100);
 const reports=await call('/reports/unbacked','GET',undefined,'CELPA');assert.equal(reports.rows.find(r=>r.id===c.id).balance,50);
 const [a,b]=await Promise.all([ledger('CELPA'),ledger('CELMAK')]);assert.equal(a.customer.balance,50);assert.equal(b.customer.balance,100);
 migrate();assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: shared customer, independent openings/receipts/advances, company-scoped orders and cross-company rejection.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
