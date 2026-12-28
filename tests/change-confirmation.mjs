import assert from 'node:assert/strict';
import {build} from 'esbuild';import {Module} from 'node:module';import {resolve,join} from 'node:path';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';
const result=await build({stdin:{contents:"export * from './src/api.ts';export * from './src/changeConfirmationService.ts';export * from './src/changePresentation.ts';",resolveDir:process.cwd()},bundle:true,write:false,format:'cjs',platform:'node',define:{'import.meta.env':'{}'}});
const compiled=new Module(resolve('tests/change-render.cjs'));compiled.filename=resolve('tests/change-render.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);
const {api,registerChangeConfirmation,needsChangeConfirmation,changeFields}=compiled.exports;
assert.equal(needsChangeConfirmation('/sales/2/amendments','POST'),true);assert.equal(needsChangeConfirmation('/export-files/2/orders','POST'),true);assert.equal(needsChangeConfirmation('/quotes/2/revisions','POST'),true);assert.equal(needsChangeConfirmation('/auth/password','PUT'),false);assert.equal(needsChangeConfirmation('/notifications/2/read','PATCH'),false);assert.equal(needsChangeConfirmation('/sales','POST'),false);
assert.deepEqual(changeFields({name:'Safe',password:'secret',password_hash:'secret',technical:{netWeightKg:20},items:[{secret:'hidden'}]}),{'Ad / unvan':'Safe','Net kg':'20'});
const old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch};
globalThis.document={};globalThis.window=new EventTarget();let sent=0;globalThis.fetch=async(_url,options)=>{sent++;assert.equal(decodeURIComponent(options.headers['x-change-reason']),'Adres düzeltildi');assert.equal(options.headers['x-change-confirmed'],'true');assert.equal(options.confirmationHandled,undefined);return Response.json({ok:true});};
try{let unregister=registerChangeConfirmation(async()=>null);await assert.rejects(api('/customers/1',{method:'PUT',body:'{}'}),/vazgeçildi/);assert.equal(sent,0);unregister();unregister=registerChangeConfirmation(async()=> 'Adres düzeltildi');await api('/customers/1',{method:'PUT',body:JSON.stringify({address:'Test'})});assert.equal(sent,1);unregister();}finally{for(const [key,value] of Object.entries(old)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-change-confirmation-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');const {createLocalFetch}=await import('./in-process-api.mjs');const localFetch=createLocalFetch(app);
async function call(path,method='GET',body,extra={},status=200){const r=await localFetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':'2',...extra},body:body===undefined?undefined:JSON.stringify(body)});const text=await r.text();assert.equal(r.status,status,path+': '+text);return JSON.parse(text);}
try{
 const c=await call('/customers','POST',{name:'Audit fixture',isForeign:false},{},201);
 await call(`/customers/${c.id}/note`,'PUT',{note:'Corrected address note'},{'x-change-reason':encodeURIComponent('Adres düzeltildi'),'x-change-confirmed':'true'});
 const history=await call(`/customers/${c.id}/change-history`);const entry=history.find(x=>x.action==='CUSTOMER_NOTE_UPDATED');assert.ok(entry);assert.equal(entry.reason,'Adres düzeltildi');assert.equal(entry.confirmed,1);assert.equal(entry.actorEmail,'mehmet@celmak.com');assert.equal(entry.after.Not,'Corrected address note');
 const alternate=await call(`/customers/${c.id}/change-history?company=CELPA`);assert.equal(alternate.length,0,'Company histories stay separate');
 const audit=await call('/audit-logs?withMeta=true&search='+encodeURIComponent('Adres düzeltildi'));assert.ok(audit.items.some(x=>x.changeReason==='Adres düzeltildi'));
 const product=(await call('/products')).find(p=>p.partCategory==='MACHINE'&&!p.exportConfigOnly);
 const approver=Number(db.prepare("INSERT INTO users(name,email,role,market_access) VALUES('Zafer Günday','zafer@celmak.com','ADMIN','DOMESTIC')").run().lastInsertRowid);
 const sale=await call('/sales','POST',{customerId:c.id,formName:'Original signer',orderKind:'MACHINE',paymentMethod:'TERM',paymentTermDays:30,downPayment:0,shortfallPolicy:'OPEN_ACCOUNT',approvalAssigneeId:approver,items:[{productId:product.id,quantity:1,unitPrice:100,vatRate:10}]},{},201);
 await call(`/sales/${sale.id}/document-details`,'PATCH',{formName:'Revised signer',expected:{formName:'Original signer'}},{'x-change-reason':encodeURIComponent('Form ismi düzeltildi'),'x-change-confirmed':'true'});
 await call(`/sales/${sale.id}/document-details`,'PATCH',{formName:'Stale overwrite',expected:{formName:'Original signer'}},{},409);
 assert.equal(db.prepare('SELECT form_name FROM sales WHERE id=?').get(sale.id).form_name,'Revised signer');
 const saleHistory=await call(`/sales/${sale.id}/change-history`);assert.ok(saleHistory.some(x=>x.action==='SALE_FORM_NAME_UPDATED'&&x.reason==='Form ismi düzeltildi'));
 const foreign=await call('/customers','POST',{name:'Foreign history boundary',isForeign:true,country:'Kosova'},{},201);
 await call(`/customers/${foreign.id}/change-history`,'GET',undefined,{'x-user-id':String(approver)},403);
 const before=JSON.stringify(db.prepare('SELECT * FROM account_transactions').all());await call(`/customers/${c.id}/change-history`);assert.equal(JSON.stringify(db.prepare('SELECT * FROM account_transactions').all()),before);
 console.log('PASS: cancellation sends no mutation, edit confirmation metadata, secret-safe previews, actor/reason/history, company isolation and read-only history.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
