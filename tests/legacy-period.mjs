// Eski dönem: cari kartından elle devir bakiyesi ve siparişe bağlı olmayan eski çek / senet girişi.
// Evrak sonradan karşılıksız, tahsil, banka ve ciro akışlarında normal evrak gibi davranmalı.
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalFetch} from './in-process-api.mjs';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-legacy-period-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
const fetch=createLocalFetch(app);
async function login(email){const r=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'Celmak!2026'})});assert.equal(r.status,200);return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
async function req(cookie,path,method='GET',body,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,status,`${method} ${path}: ${JSON.stringify(j)}`);return j;}
const DAY='2026-11-20';
try{
 const admin=await login('mehmet@celmak.com'),accounting=await login('zeynep@celmak.com'),sales=await login('selin@celmak.com');
 const customer=async(name,tags=['DEALER'])=>req(admin,'/customers','POST',{name,tags,riskLimit:1000000},201);
 const balance=async id=>(await req(admin,`/customers/${id}/ledger`)).customer.balance;
 const instrument=async id=>(await req(admin,'/instruments')).find(x=>x.id===id);
 const legacy=async id=>req(admin,`/customers/${id}/legacy`);

 // 1) Cari kartından elle eski dönem bakiyesi: yetki, tarih, tek sefer; sonra mevcut düzeltme akışı çalışır.
 const dealer=await customer('Legacy dealer');
 assert.equal((await legacy(dealer.id)).opening,null);
 await req(sales,`/customers/${dealer.id}/opening-balance`,'POST',{amount:1000,date:DAY},403);
 await req(admin,`/customers/${dealer.id}/opening-balance`,'POST',{amount:1000,date:'2099-01-01'},400);
 await req(admin,`/customers/${dealer.id}/opening-balance`,'POST',{amount:0,date:DAY},400);
 const posted=await req(accounting,`/customers/${dealer.id}/opening-balance`,'POST',{amount:1000,date:'2025-12-31',note:'2025 sonu eski sistem'},201);
 assert.match(posted.message,/borcu/);
 assert.equal(await balance(dealer.id),1000);
 await req(admin,`/customers/${dealer.id}/opening-balance`,'POST',{amount:50,date:DAY},409);
 assert.equal(await balance(dealer.id),1000,'second opening entry must not post');
 let info=await legacy(dealer.id);assert.equal(info.opening.amount,1000);assert.equal(info.opening.date,'2025-12-31');
 await req(admin,`/customers/${dealer.id}/opening-balance`,'PUT',{expectedAmount:1000,amount:1200,date:DAY,reason:'Eski sistemde eksik aktarılmış'});
 assert.equal(await balance(dealer.id),1200);assert.equal((await legacy(dealer.id)).opening.amount,1200);
 const advanceCustomer=await customer('Legacy advance customer',['CUSTOMER']);
 await req(admin,`/customers/${advanceCustomer.id}/opening-balance`,'POST',{amount:-300,date:DAY},201);
 assert.equal(await balance(advanceCustomer.id),-300);
 console.log('PASS: manual opening balance can be entered once from the customer card and corrected later');

 // 2) Eski çek, devirde düşülmüş: cari bakiyesi değişmez, evrak portföye girer ve eski dönem olarak işaretlenir.
 const base={currency:'TRY',exchangeRate:1,issueDate:'2025-10-01',dueDate:'2026-02-01',receivedDate:'2025-12-31'};
 await req(sales,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,instrumentType:'CHECK',amount:400,issuer:'Old drawer',serialNumber:'OLD-1',bankName:'Old bank',balanceEffect:'INCLUDED_IN_OPENING'},403);
 await req(admin,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,instrumentType:'CHECK',amount:400,issuer:'Old drawer',serialNumber:'OLD-1',balanceEffect:'INCLUDED_IN_OPENING'},400);
 await req(admin,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,receivedDate:'2099-01-01',instrumentType:'CHECK',amount:400,issuer:'Old drawer',serialNumber:'OLD-1',bankName:'Old bank',balanceEffect:'INCLUDED_IN_OPENING'},400);
 await req(admin,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,dueDate:'2025-01-01',instrumentType:'CHECK',amount:400,issuer:'Old drawer',serialNumber:'OLD-1',bankName:'Old bank',balanceEffect:'INCLUDED_IN_OPENING'},400);
 const c1=await req(accounting,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,instrumentType:'CHECK',amount:400,issuer:'Old drawer',serialNumber:'OLD-1',bankName:'Old bank',balanceEffect:'INCLUDED_IN_OPENING',note:'2025 çeki'},201);
 assert.match(c1.number,/^EVR-ESK-C-\d{6}$/);assert.match(c1.message,/bakiyesi değişmedi/);
 assert.equal(await balance(dealer.id),1200,'included legacy check must not change balance');
 let row=await instrument(c1.id);
 assert.equal(row.status,'IN_PORTFOLIO');assert.equal(row.currentHolder,'Çelmak');assert.equal(row.legacy,1);assert.equal(row.saleNumber,null);
 info=await legacy(dealer.id);assert.equal(info.instruments.length,1);assert.equal(info.instruments[0].includedInOpening,1);assert.equal(info.instruments[0].receivedDate,'2025-12-31');assert.equal(info.instruments[0].note,'2025 çeki');
 await req(admin,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,instrumentType:'CHECK',amount:400,issuer:' old drawer ',serialNumber:'old-1',bankName:'OLD BANK',balanceEffect:'INCLUDED_IN_OPENING'},409);
 const activity=await req(admin,`/account-activity?customerId=${dealer.id}&scope=ALL&kind=ACCOUNT`);
 const legacyRows=activity.rows.filter(r=>r.instrumentNumber===c1.number);
 assert.deepEqual(legacyRows.map(r=>r.eventType).sort(),['INSTRUMENT_RECEIVED','LEGACY_INSTRUMENT'],'statement shows both rows linked to the check');
 console.log('PASS: legacy check included in the opening balance enters portfolio without changing the balance; duplicates are refused');

 // 3) Bu çek karşılıksız çıkarsa müşterinin borcu çek tutarı kadar yeniden açılır.
 await req(admin,`/instruments/${c1.id}/movements`,'POST',{status:'BOUNCED',movementDate:DAY});
 assert.equal(await balance(dealer.id),1600);
 console.log('PASS: bounced legacy check reopens the customer debt');

 // 4) Eski senet, cariden düşülerek: bakiye azalır; bankaya verip geri almak ve tahsil etmek bakiyeyi tekrar değiştirmez.
 const s1=await req(admin,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,instrumentType:'PROMISSORY_NOTE',amount:250,issuer:'Senet borçlusu',serialNumber:'SN-7',balanceEffect:'REDUCE_BALANCE'},201);
 assert.match(s1.number,/^EVR-ESK-S-/);
 assert.equal(await balance(dealer.id),1350);
 await req(admin,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,instrumentType:'PROMISSORY_NOTE',amount:250,issuer:'Senet borçlusu',serialNumber:'sn-7',balanceEffect:'REDUCE_BALANCE'},409);
 await req(admin,`/instruments/${s1.id}/movements`,'POST',{status:'GIVEN_TO_BANK',counterparty:'Tahsil bankası',movementDate:DAY});
 await req(admin,`/instruments/${s1.id}/movements`,'POST',{status:'IN_PORTFOLIO',movementDate:DAY});
 assert.equal(await balance(dealer.id),1350,'bank round trip must not post again');
 await req(admin,`/instruments/${s1.id}/movements`,'POST',{status:'COLLECTED',movementDate:DAY});
 assert.equal(await balance(dealer.id),1350,'collection of a received legacy note must not post again');
 assert.equal((await instrument(s1.id)).status,'COLLECTED');
 console.log('PASS: legacy promissory note reduces balance once; bank and collection keep the balance');

 // 5) Eski çek tedarikçiye ciro edilir (borçsuz tedarikçi, onaylı); karşılıksız çıkarsa iki cari de doğru açılır; ciro geri alınabilir.
 const supplier=await customer('Legacy supplier',['SUPPLIER']);
 const c2=await req(admin,`/customers/${dealer.id}/legacy-instruments`,'POST',{...base,instrumentType:'CHECK',amount:300,issuer:'Second drawer',serialNumber:'OLD-2',bankName:'Old bank',balanceEffect:'INCLUDED_IN_OPENING'},201);
 await req(admin,`/instruments/${c2.id}/endorse`,'POST',{counterpartyCustomerId:supplier.id,settlementAmount:300,transactionDate:DAY,allowSupplierAdvance:true});
 assert.equal(await balance(supplier.id),300);assert.equal(await balance(dealer.id),1350);
 await req(admin,`/instruments/${c2.id}/endorsement/reverse`,'POST',{reason:'Yanlış tedarikçi',date:DAY});
 assert.equal(await balance(supplier.id),0);assert.equal((await instrument(c2.id)).status,'IN_PORTFOLIO');
 await req(admin,`/instruments/${c2.id}/endorse`,'POST',{counterpartyCustomerId:supplier.id,settlementAmount:300,transactionDate:DAY,allowSupplierAdvance:true});
 await req(admin,`/instruments/${c2.id}/movements`,'POST',{status:'BOUNCED',movementDate:DAY});
 assert.equal(await balance(supplier.id),0);assert.equal(await balance(dealer.id),1650);
 console.log('PASS: legacy check can be endorsed, reversed, re-endorsed and a bounce reopens both accounts correctly');

 // 6) Dövizli eski çek: TL karşılığı kurla hesaplanır; cariden düşülürse TL tutarı düşer.
 const usd=await req(admin,`/customers/${advanceCustomer.id}/legacy-instruments`,'POST',{...base,currency:'USD',exchangeRate:40,instrumentType:'CHECK',amount:10,issuer:'USD drawer',serialNumber:'USD-1',bankName:'FX bank',balanceEffect:'REDUCE_BALANCE'},201);
 assert.equal((await instrument(usd.id)).tryAmount,400);assert.equal(await balance(advanceCustomer.id),-700);
 await req(admin,`/customers/${advanceCustomer.id}/legacy-instruments`,'POST',{...base,currency:'TRY',exchangeRate:2,instrumentType:'CHECK',amount:10,issuer:'Bad rate',serialNumber:'R-1',bankName:'Bank',balanceEffect:'REDUCE_BALANCE'},400);
 console.log('PASS: foreign currency legacy check uses the entered rate');

 // 7) Tanımsız cari reddedilir.
 await req(admin,`/customers/999999/legacy-instruments`,'POST',{...base,instrumentType:'CHECK',amount:5,issuer:'Nobody',serialNumber:'N-1',bankName:'Bank',balanceEffect:'REDUCE_BALANCE'},404);
 await req(admin,`/customers/999999/legacy`,'GET',undefined,404);

 const {legacyBalanceAfter,legacyBalanceText}=await import('../src/legacyPeriodValues.ts');
 assert.equal(legacyBalanceAfter(1000,400,'INCLUDED_IN_OPENING'),1000);assert.equal(legacyBalanceAfter(1000,400,'REDUCE_BALANCE'),600);assert.equal(legacyBalanceAfter(100,400,'REDUCE_BALANCE'),-300);
 const f=v=>v.toFixed(2);
 assert.equal(legacyBalanceText(5,f),'5.00 borç');assert.equal(legacyBalanceText(-5,f),'5.00 avans');assert.equal(legacyBalanceText(0,f),'bakiye yok');
 console.log('PASS: on-screen legacy balance preview matches server behaviour');

 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 assert.equal(db.prepare('SELECT c.id FROM customers c LEFT JOIN account_transactions t ON t.customer_id=c.id GROUP BY c.id HAVING ABS(c.balance-COALESCE(SUM(t.debit-t.credit),0))>0.009').all().length,0);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM negotiable_instruments WHERE number LIKE 'TMP-%'").get().n,0);
 console.log('PASS: ledger totals match customer balances and foreign keys are intact');
}finally{db.close();}
