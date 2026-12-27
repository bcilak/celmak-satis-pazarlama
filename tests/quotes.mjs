import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {Module} from 'node:module';import {build} from 'esbuild';import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {MemoryRouter,Routes,Route} from 'react-router-dom';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-quotes-'));process.env.CELMAK_IN_PROCESS_TEST='true';const {app}=await import('../server/index.ts');const {db,migrate}=await import('../server/database.ts');const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);const {foreignTemplate}=await import('../src/foreignPayments.ts');
async function call(path,method='GET',body,company='CELPA',status=200,user=2){const u=new URL('http://local/api'+path);u.searchParams.set('company',company);const r=await fetch(u,{method,headers:{'content-type':'application/json','x-user-id':String(user)},body:body===undefined?undefined:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
try{
 const buyer=await call('/customers','POST',{name:'Quotation buyer',isForeign:true,country:'Reunion'},'CELMAK',201);const product=(await call('/products')).find(p=>p.partCategory==='MACHINE');
 const payload={customerId:buyer.id,orderKind:'MACHINE',currency:'EUR',exchangeRate:40,validUntil:'2027-12-31',deliveryType:'EXW Balikesir',loadingPlace:'Turkey',contact:'Buyer representative',foreignPaymentTerms:foreignTemplate('ADVANCE_50'),items:[{productId:product.id,description:'Export machine offer',quantity:null,unitPrice:15500}]};
 const before=db.prepare('SELECT COUNT(*) n FROM account_transactions').get().n;
 const q=await call('/quotes','POST',payload,'CELPA',201);let doc=await call(`/quotes/${q.id}`);assert.equal(doc.quote.company,'CELPA');assert.equal(doc.payload.issuer.name,'ÇELPA');assert.equal(doc.payload.items[0].quantity,null);assert.equal(db.prepare('SELECT COUNT(*) n FROM account_transactions').get().n,before);
 assert.ok(!(await call('/quotes','GET',undefined,'CELMAK')).some(r=>r.id===q.id));await call(`/quotes/${q.id}`,'GET',undefined,'CELMAK',409);
 await call(`/quotes/${q.id}/status`,'POST',{status:'ACCEPTED',expectedRevision:1},'CELPA',409);
 await call(`/quotes/${q.id}/status`,'POST',{status:'SENT',expectedRevision:1,note:'Sent manually'});
 const old=JSON.stringify((await call(`/quotes/${q.id}?revision=1`)).payload);
 await call(`/quotes/${q.id}/revisions`,'POST',{...payload,expectedRevision:1,items:[{...payload.items[0],unitPrice:16000,quantity:2}]},'CELPA',201);
 assert.equal(JSON.stringify((await call(`/quotes/${q.id}?revision=1`)).payload),old,'Sent offer remains unchanged');
 await call(`/quotes/${q.id}/revisions`,'POST',{...payload,expectedRevision:1},'CELPA',409);
 assert.throws(()=>db.prepare('UPDATE quote_revisions SET payload_json=payload_json WHERE quote_id=?').run(q.id));
 await call(`/quotes/${q.id}/status`,'POST',{status:'SENT',expectedRevision:2});
 const sale={company:'CELPA',quoteId:q.id,quoteRevision:2,customerId:buyer.id,orderKind:'MACHINE',formName:'Quote converter',currency:'EUR',exchangeRate:40,paymentMethod:'TERM',paymentTermDays:30,downPayment:0,foreignPaymentTerms:foreignTemplate('ADVANCE_50'),items:[{productId:product.id,quantity:1,unitPrice:15900,vatRate:0}]};
 // Failed conversion leaves quote available; financial save and source claim are atomic.
 await call('/sales','POST',{...sale,advanceAmount:100},'CELPA',400);assert.equal((await call(`/quotes/${q.id}`)).quote.converted_sale_id,null);
 const created=await call('/sales','POST',sale,'CELPA',201);doc=await call(`/quotes/${q.id}`);assert.equal(doc.quote.converted_sale_id,created.id);assert.equal(doc.quote.status,'CONVERTED');
 const order=await call(`/sales/${created.id}/detail`);assert.equal(order.sale.company,'CELPA');assert.equal(order.sale.sourceQuoteId,q.id);assert.equal(order.sale.sourceQuoteRevision,2);assert.equal(order.items[0].quantity,1);assert.equal(order.items[0].unitPrice,15900);assert.equal(order.sale.vatTotal,0);
 await call('/sales','POST',sale,'CELPA',409);assert.equal(JSON.stringify((await call(`/quotes/${q.id}?revision=1`)).payload),old);
 assert.equal((await call(`/customers/${buyer.id}/ledger`)).customer.balance,636000);assert.equal((await call(`/customers/${buyer.id}/ledger`,'GET',undefined,'CELMAK')).customer.balance,0);
 const foreignUser=Number(db.prepare("INSERT INTO users(name,role,email,responsibility_scope) VALUES('Quotation foreign owner','SALES','quotes-foreign@example.test','FOREIGN')").run().lastInsertRowid);
 const partsUser=Number(db.prepare("INSERT INTO users(name,role,email,responsibility_scope) VALUES('Quotation parts owner','SALES','quotes-parts@example.test','SPARE_PART')").run().lastInsertRowid);
 const own=await call('/quotes','POST',payload,'CELMAK',201,foreignUser);await call(`/quotes/${own.id}/status`,'POST',{status:'SENT',expectedRevision:1},'CELMAK',200,foreignUser);await call(`/quotes/${own.id}/revisions`,'POST',{...payload,expectedRevision:1},'CELMAK',201,foreignUser);
 await call(`/quotes/${q.id}/status`,'POST',{status:'SENT',expectedRevision:2},'CELPA',403,foreignUser);
 await call(`/quotes/${own.id}`,'GET',undefined,'CELMAK',404,partsUser);
 // Actual order renderer identifies CELPA without inheriting CELMAK's legal identity.
 const result=await build({entryPoints:['src/OrderTools.tsx'],bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom','react-router-dom'],loader:{'.jpg':'dataurl'},define:{'import.meta.env':'{}'},plugins:[{name:'company-doc',setup(b){b.onLoad({filter:/useRemoteResource\.ts$/},()=>({contents:'export function useRemoteResource(){return {data:globalThis.__companyDocument,error:"",loading:false,reload(){}}}',loader:'ts'}));}}]});const compiled=new Module(resolve('tests/company-print.cjs'));compiled.filename=resolve('tests/company-print.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);globalThis.__companyDocument=order;
 const html=renderToStaticMarkup(createElement(MemoryRouter,{initialEntries:[`/satislar/${created.id}/yazdir`]},createElement(Routes,null,createElement(Route,{path:'/satislar/:id/yazdir',element:createElement(compiled.exports.SalePrint)}))));assert.ok(html.includes('ÇELPA'));assert.ok(html.includes('3370362901'));assert.ok(html.includes(q.number));assert.ok(!html.includes('No:8'));delete globalThis.__companyDocument;
 assert.equal((await call('/quotes?orderKind=SPARE_PART')).length,0);
 assert.equal((await call('/quotes?leadSource=AGRO')).length,0);
 const key='f3f3441a-090d-4271-8495-68dc4001048f';
 const replay=async()=>{const r=await fetch('http://local/api/quotes?company=CELPA',{method:'POST',headers:{'content-type':'application/json','x-user-id':'2','Idempotency-Key':key},body:JSON.stringify(payload)});assert.equal(r.status,201);return r.json();};
 const firstReplay=await replay(),secondReplay=await replay();assert.deepEqual(firstReplay,secondReplay);assert.equal(db.prepare('SELECT COUNT(*) n FROM quotes WHERE id=?').get(firstReplay.id).n,1);
 migrate();assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: quote snapshots/revisions, no financial posting, company/owner isolation, partial item conversion, atomic rollback, duplicate prevention and CELPA PDF identity.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
