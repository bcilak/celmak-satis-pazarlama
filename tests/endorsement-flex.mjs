// Tedarikçiye ciro: borcu aşan / borcu olmayan ciro (açık onayla) ve ciroyu geri alma.
// Onay verilmeyen isteklerde eski davranışın değişmediği de burada kilitlenir.
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalFetch} from './in-process-api.mjs';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-endorsement-flex-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
const fetch=createLocalFetch(app);
async function login(email){const r=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:'Celmak!2026'})});assert.equal(r.status,200);return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
async function req(cookie,path,method='GET',body,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json',cookie},body:body===undefined?undefined:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,status,`${method} ${path}: ${JSON.stringify(j)}`);return j;}
const DAY='2026-11-20';
try{
 const admin=await login('mehmet@celmak.com'),accounting=await login('zeynep@celmak.com'),sales=await login('selin@celmak.com');
 const customer=async(name,tags=['CUSTOMER'])=>req(admin,'/customers','POST',{name,tags,riskLimit:1000000},201);
 const balance=async id=>(await req(admin,`/customers/${id}/ledger`)).customer.balance;
 const instrument=async id=>(await req(admin,'/instruments')).find(x=>x.id===id);
 const history=async id=>(await req(admin,`/customers/${id}/ledger`)).transactions;
 let serial=0;
 const intake=async(customerId,amount)=>req(admin,'/instruments/intake','POST',{customerId,amount,currency:'TRY',exchangeRate:1,issuer:'Flex issuer',serialNumber:`FLEX-${++serial}`,bankName:'Flex bank',issueDate:DAY,dueDate:'2027-01-20'},201);
 const supplierWithDebt=async(name,debt)=>{const s=await customer(name,['SUPPLIER']);if(debt)await req(admin,`/customers/${s.id}/advance-balance`,'PUT',{amount:debt,expectedBalance:0,reason:'Supplier debt for test'});return s;};
 const source=await customer('Flex check owner');

 // 1) Onay verilmeden eski davranış aynen sürer: borcu olmayan ve borcu yetmeyen tedarikçiye ciro reddedilir.
 const noDebt=await supplierWithDebt('Flex supplier without debt',0);
 const small=await supplierWithDebt('Flex supplier small debt',60);
 const c1=await intake(source.id,100);
 assert.equal(await balance(source.id),-100);
 const refusedNoDebt=await req(admin,`/instruments/${c1.id}/endorse`,'POST',{counterpartyCustomerId:noDebt.id,settlementAmount:100,transactionDate:DAY,documentReference:'NO-DEBT'},409);
 assert.equal(refusedNoDebt.code,'SUPPLIER_DEBT_EXCEEDED');assert.equal(refusedNoDebt.openDebt,0);assert.equal(refusedNoDebt.excess,100);
 const refusedSmall=await req(admin,`/instruments/${c1.id}/endorse`,'POST',{counterpartyCustomerId:small.id,settlementAmount:100,transactionDate:DAY,documentReference:'SMALL'},409);
 assert.equal(refusedSmall.openDebt,60);assert.equal(refusedSmall.excess,40);
 assert.equal((await instrument(c1.id)).status,'IN_PORTFOLIO');
 assert.equal(await balance(noDebt.id),0);assert.equal(await balance(small.id),-60);assert.equal(await balance(source.id),-100);
 // Referans yine zorunlu değil artık, ama boş referans eski kuralla aynı reddi değiştirmez.
 console.log('PASS: without explicit approval, endorsements above supplier debt are still refused and nothing moves');

 // 2) Açık onayla: borcu yetmeyen tedarikçiye tam ciro; fazlası tedarikçide avansımız olur. Müşteri carisi değişmez.
 await req(sales,`/instruments/${c1.id}/endorse`,'POST',{counterpartyCustomerId:small.id,settlementAmount:100,transactionDate:DAY,allowSupplierAdvance:true},403);
 const ok=await req(accounting,`/instruments/${c1.id}/endorse`,'POST',{counterpartyCustomerId:small.id,settlementAmount:100,transactionDate:DAY,allowSupplierAdvance:true});
 assert.match(ok.message,/avans/i);
 assert.equal(await balance(small.id),40,'60 debt closed, 40 becomes our advance at the supplier');
 assert.equal(await balance(source.id),-100,'customer account must not change on endorsement');
 let row=await instrument(c1.id);assert.equal(row.status,'ENDORSED');assert.equal(row.endorsementCompany,'Flex supplier small debt');assert.equal(row.endorsementAmount,100);
 console.log('PASS: approved endorsement above debt closes the debt and leaves the excess as supplier advance; reference is optional');

 // 3) Ciroyu geri al: yetki, neden, tarih kontrolleri; sonra çek portföye döner, tedarikçi eski haline döner.
 await req(sales,`/instruments/${c1.id}/endorsement/reverse`,'POST',{reason:'Wrong supplier',date:DAY},403);
 await req(admin,`/instruments/${c1.id}/endorsement/reverse`,'POST',{reason:'x',date:DAY},400);
 await req(admin,`/instruments/${c1.id}/endorsement/reverse`,'POST',{reason:'Wrong supplier',date:'2099-01-01'},400);
 await req(admin,`/instruments/${c1.id}/endorsement/reverse`,'POST',{reason:'Wrong supplier',date:'2026-11-19'},400);
 const undone=await req(admin,`/instruments/${c1.id}/endorsement/reverse`,'POST',{reason:'Wrong supplier',date:DAY});
 assert.match(undone.message,/geri alındı/);
 row=await instrument(c1.id);assert.equal(row.status,'IN_PORTFOLIO');assert.equal(row.currentHolder,'Çelmak');assert.equal(row.endorsementCompany,null,'a reversed endorsement must not be listed as endorsed');
 assert.equal(await balance(small.id),-60);assert.equal(await balance(source.id),-100);
 const smallRows=await history(small.id);
 const original=smallRows.find(t=>t.transactionType==='INSTRUMENT_PAYMENT');const reversal=smallRows.find(t=>t.transactionType==='ENDORSEMENT_REVERSAL');
 assert.ok(original.isReversed,'original endorsement row is marked reversed');assert.equal(reversal.reversalOfId,original.id);assert.equal(reversal.credit,original.debit);
 await req(admin,`/instruments/${c1.id}/endorsement/reverse`,'POST',{reason:'Twice',date:DAY},409);
 assert.equal(await balance(small.id),-60);
 console.log('PASS: endorsement reversal restores the check and supplier balance once, keeps both ledger rows and blocks repeats');

 // 4) Geri alınan çek yeniden ciro edilebilir; karşılıksız çıkarsa her iki cari doğru açılır.
 const big=await supplierWithDebt('Flex supplier big debt',500);
 await req(admin,`/instruments/${c1.id}/endorse`,'POST',{counterpartyCustomerId:big.id,settlementAmount:100,transactionDate:DAY,documentReference:'AF-1'});
 assert.equal(await balance(big.id),-400);assert.equal(await balance(small.id),-60);
 await req(admin,`/instruments/${c1.id}/movements`,'POST',{status:'BOUNCED',movementDate:DAY});
 assert.equal(await balance(big.id),-500);assert.equal(await balance(source.id),0);assert.equal(await balance(small.id),-60);
 await req(admin,`/instruments/${c1.id}/endorsement/reverse`,'POST',{reason:'Already bounced',date:DAY},409);
 console.log('PASS: a reversed check can be endorsed again and a later bounce only touches the current supplier');

 // 5) Borcu hiç olmayan tedarikçiye onaylı ciro, sonra karşılıksız: tedarikçideki avans geri alınır.
 const c2=await intake(source.id,80);
 await req(admin,`/instruments/${c2.id}/endorse`,'POST',{counterpartyCustomerId:noDebt.id,settlementAmount:80,transactionDate:DAY,allowSupplierAdvance:true});
 assert.equal(await balance(noDebt.id),80);
 await req(admin,`/instruments/${c2.id}/movements`,'POST',{status:'BOUNCED',movementDate:DAY});
 assert.equal(await balance(noDebt.id),0);
 console.log('PASS: bounced check endorsed to a supplier without debt removes the supplier advance');

 // 6) Bankadan alınıp ciro edilen çek geri alınınca bankadaki durumuna ve banka adına döner.
 const c3=await intake(source.id,30);
 await req(admin,`/instruments/${c3.id}/movements`,'POST',{status:'GIVEN_TO_BANK',counterparty:'Teminat Bankası',movementDate:DAY});
 await req(admin,`/instruments/${c3.id}/endorse`,'POST',{counterpartyCustomerId:big.id,settlementAmount:30,transactionDate:DAY,documentReference:'AF-2'});
 await req(admin,`/instruments/${c3.id}/endorsement/reverse`,'POST',{reason:'Cancelled with supplier',date:DAY});
 row=await instrument(c3.id);assert.equal(row.status,'GIVEN_TO_BANK');assert.equal(row.currentHolder,'Teminat Bankası');
 assert.equal(await balance(big.id),-500);
 console.log('PASS: reversing an endorsement made from the bank restores bank status and holder');

 // 7) Düzeltmeden önce kaydedilmiş eski ciro satırı (kaynak: INSTRUMENT_ENDORSE) da doğru geri alınır.
 const c4=await intake(source.id,20);
 await req(admin,`/instruments/${c4.id}/endorse`,'POST',{counterpartyCustomerId:big.id,settlementAmount:20,transactionDate:DAY,documentReference:'AF-3'});
 db.prepare("UPDATE account_transactions SET source_type='INSTRUMENT_ENDORSE',source_id=? WHERE customer_id=? AND transaction_type='INSTRUMENT_PAYMENT' AND source_type='INSTRUMENT_MOVEMENT' AND source_id=(SELECT MAX(id) FROM instrument_movements WHERE instrument_id=? AND movement_kind='ENDORSEMENT')").run(c4.id,big.id,c4.id);
 await req(admin,`/instruments/${c4.id}/endorsement/reverse`,'POST',{reason:'Legacy row',date:DAY});
 assert.equal(await balance(big.id),-500);
 console.log('PASS: legacy endorsement ledger rows are found and reversed');

 const {endorsementImpact,supplierBalanceText}=await import('../src/endorsementImpact.ts');
 assert.deepEqual(endorsementImpact(-150,100),{openDebt:150,closes:100,excess:0,balanceAfter:-50});
 assert.deepEqual(endorsementImpact(-60,100),{openDebt:60,closes:60,excess:40,balanceAfter:40});
 assert.deepEqual(endorsementImpact(0,100),{openDebt:0,closes:0,excess:100,balanceAfter:100});
 assert.deepEqual(endorsementImpact(25,100),{openDebt:0,closes:0,excess:100,balanceAfter:125});
 assert.deepEqual(endorsementImpact(-0.99,1),{openDebt:0.99,closes:0.99,excess:0.01,balanceAfter:0.01});
 const f=v=>v.toFixed(2);
 assert.equal(supplierBalanceText(-10,f),'10.00 borcumuz var');assert.equal(supplierBalanceText(5,f),'borç yok · 5.00 avansımız var');assert.equal(supplierBalanceText(0,f),'borç yok');
 console.log('PASS: on-screen endorsement impact matches server rule (debt closed first, excess becomes supplier advance)');

 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 assert.equal(db.prepare('SELECT c.id FROM customers c LEFT JOIN account_transactions t ON t.customer_id=c.id GROUP BY c.id HAVING ABS(c.balance-COALESCE(SUM(t.debit-t.credit),0))>0.009').all().length,0);
 console.log('PASS: ledger totals match customer balances and foreign keys are intact');
}finally{db.close();}
