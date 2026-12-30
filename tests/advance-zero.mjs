import assert from 'node:assert/strict';
import {build} from 'esbuild';import {Module} from 'node:module';import {resolve,join} from 'node:path';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';
const built=await build({stdin:{contents:"export {MoneyInput} from './src/OrderTools';",resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom','react-router-dom'],loader:{'.jpg':'dataurl','.png':'dataurl'},define:{'import.meta.env':'{}'}});
const compiled=new Module(resolve('tests/advance-zero-render.cjs'));compiled.filename=resolve('tests/advance-zero-render.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(built.outputFiles[0].text,compiled.filename);
const render=(value,showZero)=>renderToStaticMarkup(createElement(compiled.exports.MoneyInput,{value,showZero,required:true,onChange(){}}));
assert.match(render(0,true),/value="0"/);assert.match(render(0,true),/required=""/);assert.match(render(0,false),/value=""/);assert.match(render(15580225,true),/value="15.580.225"/);assert.match(render(0.01,true),/value="0,01"/);
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-zero-advance-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts'),{db}=await import('../server/database.ts'),{createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
async function call(path,method='GET',body,status=200,user=2){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(user),'x-change-confirmed':'true','x-change-reason':encodeURIComponent('Zero advance regression')},body:body===undefined?undefined:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(d));return d;}
try{
 const actor=Number(db.prepare("INSERT INTO users(name,email,role,market_access,responsibility_scope) VALUES('Serkan fixture','serkan@celmak.com','ADMIN','DOMESTIC','ALL')").run().lastInsertRowid);
 const customer=await call('/customers','POST',{name:'Zero advance fixture'},201),foreign=await call('/customers','POST',{name:'Foreign zero boundary',isForeign:true,country:'Kosova'},201);
 const receipt=await call('/receipts','POST',{customerId:customer.id,method:'BANK_TRANSFER',receiptDate:'2026-12-30',amount:15580225,currency:'TRY',exchangeRate:1},201);
 const balance=async()=>Number((await call(`/customers/${customer.id}/ledger`)).customer.balance);
 assert.equal(await balance(),-15580225);
 const receiptBefore=JSON.stringify(db.prepare('SELECT * FROM receipts WHERE id=?').get(receipt.id));const movementsBefore=db.prepare('SELECT * FROM account_transactions WHERE customer_id=? ORDER BY id').all(customer.id);const salesBefore=JSON.stringify(db.prepare('SELECT * FROM sales ORDER BY id').all());
 const adjustment={amount:0,expectedBalance:-15580225,reason:'2027 bağlantı evrakları girilmek üzere sıfırlanmıştır.'};
 await call(`/customers/${customer.id}/advance-balance`,'PUT',{...adjustment,amount:-1},400,actor);await call(`/customers/${customer.id}/advance-balance`,'PUT',{...adjustment,reason:''},400,actor);await call(`/customers/${customer.id}/advance-balance`,'PUT',{...adjustment,expectedBalance:-15580224},409,actor);
 await call(`/customers/${foreign.id}/advance-balance`,'PUT',{...adjustment,expectedBalance:0},403,actor);
 await call(`/customers/${customer.id}/advance-balance`,'PUT',adjustment,200,actor);
 assert.equal(await balance(),0);assert.equal(JSON.stringify(db.prepare('SELECT * FROM receipts WHERE id=?').get(receipt.id)),receiptBefore);assert.equal(JSON.stringify(db.prepare('SELECT * FROM sales ORDER BY id').all()),salesBefore);
 const movementsAfter=db.prepare('SELECT * FROM account_transactions WHERE customer_id=? ORDER BY id').all(customer.id);assert.deepEqual(movementsAfter.slice(0,-1),movementsBefore);assert.equal(movementsAfter.at(-1).debit,15580225);assert.equal(movementsAfter.at(-1).credit,0);assert.equal(movementsAfter.at(-1).source_type,'ADVANCE_ADJUSTMENT');
 const history=db.prepare("SELECT actor_id,old_value,new_value FROM audit_logs WHERE action='ADVANCE_BALANCE_ADJUSTED' AND entity_id=? ORDER BY id DESC LIMIT 1").get(String(customer.id));assert.equal(history.actor_id,actor);assert.equal(JSON.parse(history.old_value).balance,-15580225);assert.equal(JSON.parse(history.new_value).balance,0);assert.equal(JSON.parse(history.new_value).reason,adjustment.reason);
 await call(`/customers/${customer.id}/advance-balance`,'PUT',adjustment,409,actor);await call(`/customers/${customer.id}/advance-balance`,'PUT',{...adjustment,expectedBalance:0},409,actor);assert.equal(db.prepare('SELECT COUNT(*) n FROM advance_balance_adjustments WHERE customer_id=?').get(customer.id).n,1);
 await call(`/customers/${customer.id}/opening-balance`,'POST',{amount:250000,date:'2026-12-30',note:'Old period after corrected advance'},201,actor);assert.equal(await balance(),250000);
 await call(`/customers/${customer.id}/advance-balance`,'PUT',{amount:0,expectedBalance:250000,reason:'Do not erase a debt'},409,actor);assert.equal(await balance(),250000);
 await call(`/customers/${customer.id}/opening-balance`,'PUT',{amount:0,expectedAmount:250000,date:'2026-12-30',reason:'Correct old-period opening to zero'},200,actor);assert.equal(await balance(),0);
 assert.equal((await call(`/customers/${customer.id}/legacy`)).opening.amount,0);assert.equal(JSON.stringify(db.prepare('SELECT * FROM receipts WHERE id=?').get(receipt.id)),receiptBefore);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS zero advance: required input keeps real zero, 15,580,225 TL reset preserves receipts/history and posts one audited difference, stale/replay/debt/foreign protections and legacy opening follow-up.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
