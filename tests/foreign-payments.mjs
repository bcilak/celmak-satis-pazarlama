import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {Module} from 'node:module';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-export-payments-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db,migrate}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
const {foreignTemplate,foreignAmounts}=await import('../src/foreignPayments.ts');
async function call(path,method='GET',body,user=2,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(user)},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
try{
 const foreign=await call('/customers','POST',{name:'Export terms fixture',isForeign:true,country:'Almanya'},1,201);
 const domestic=await call('/customers','POST',{name:'Domestic terms fixture'},1,201);
 const machine=(await call('/products')).find(p=>p.partCategory==='MACHINE');
 const part=await call('/products/custom','POST',{name:'Terms spare fixture',orderKind:'SPARE_PART',vatRate:20},1,201);
 const base={customerId:foreign.id,formName:'Export seller',paymentMethod:'TERM',paymentTermDays:30,downPayment:0,orderDate:'2026-12-01',currency:'EUR',exchangeRate:40,items:[{productId:machine.id,quantity:1,unitPrice:1000,vatRate:20}]};
 const create=(terms,extra={})=>call('/sales','POST',{...base,foreignPaymentTerms:terms,...extra},1,201);
 const detail=id=>call(`/sales/${id}/detail`);
 const source=foreignTemplate('ADVANCE_50');
 const sale=await create(source);let doc=await detail(sale.id);
 assert.equal(doc.sale.status,'APPROVED');assert.ok((await call('/sales')).find(r=>r.id===sale.id).foreignPaymentTerms);assert.equal(doc.sale.vatTotal,0);assert.equal(doc.schedule.length,2);assert.equal(doc.schedule[0].amount,500);assert.equal(doc.schedule[1].amount,500);assert.ok(doc.schedule.every(r=>r.dueDate===''&&r.paidAmount===0));
 assert.equal(db.prepare('SELECT balance FROM customers WHERE id=?').get(foreign.id).balance,40000,'Peşin terms never auto-collect');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM account_transactions WHERE customer_id=? AND source_type<>'SALE'").get(foreign.id).n,0);
 let report=await call('/reports/foreign-payments?state=WAITING_DATE');assert.equal(report.rows.filter(r=>r.saleId===sale.id).length,2);
 assert.ok(!(await call('/payment-alerts')).items.some(r=>r.saleId===sale.id),'Unknown date never overdue');
 assert.equal((await call('/reports/unbacked')).rows.find(r=>r.id===foreign.id).overdue,0);
 let row=doc.schedule[0];const patch={id:row.id,baseDate:'2026-12-01',expectedBaseDate:'',expectedDueDate:''};
 await call(`/sales/${sale.id}/foreign-payment-dates`,'PUT',{rows:[patch]},1);
 await call(`/sales/${sale.id}/foreign-payment-dates`,'PUT',{rows:[patch]},1,409);
 assert.equal(db.prepare('SELECT balance FROM customers WHERE id=?').get(foreign.id).balance,40000,'Date edit never changes ledger');
 assert.ok((await call('/reports/foreign-payments?state=OVERDUE')).rows.some(r=>r.id===row.id));
 // existing receipt engine supports partial and reversal for export obligations.
 const receipt=await call('/receipts','POST',{customerId:foreign.id,saleId:sale.id,paymentScheduleId:row.id,method:'BANK_TRANSFER',receiptDate:'2026-12-02',amount:200,currency:'EUR',exchangeRate:40},2,201);
 doc=await detail(sale.id);assert.equal(doc.schedule[0].paidAmount,200);
 assert.ok((await call('/reports/foreign-payments?state=PARTIAL')).rows.some(r=>r.id===row.id&&r.remaining===300));
 await call(`/sales/${sale.id}/foreign-payment-dates`,'PUT',{rows:[{...patch,expectedBaseDate:'2026-12-01',expectedDueDate:'2026-12-01'}]},1,409);
 // Revised export plan replaces only unpaid rows; partially paid rows stay intact.
 const terms=foreignTemplate('DA');terms.rows[0].days=30;terms.rows[0].baseDate='2026-12-03';
 await call(`/sales/${sale.id}/amendments`,'POST',{amendmentDate:'2026-12-03',reason:'Export plan revision',foreignPaymentTerms:terms,items:[{saleItemId:doc.items[0].id,productId:machine.id,quantity:1,unitPrice:1200,vatRate:20}]},2,201);
 doc=await detail(sale.id);assert.equal(doc.sale.grandTotal,1200);assert.equal(doc.schedule[0].paidAmount,200);const newRow=doc.schedule.find(r=>r.id!==row.id);assert.equal(newRow.amount,700);assert.equal(newRow.dueDate,'2027-01-02');assert.equal(newRow.dueBasis,'PRESENTATION');
 await call(`/sales/${sale.id}/foreign-payment-dates`,'PUT',{rows:[{id:newRow.id,baseDate:'2026-12-04',expectedBaseDate:'2026-12-03',expectedDueDate:'2027-01-02'}]},2);
 doc=await detail(sale.id);assert.equal(doc.schedule.find(r=>r.id===newRow.id).dueDate,'2027-01-03','Revision row metadata points to correct terms index');
 await call(`/sales/${sale.id}/amendments`,'POST',{amendmentDate:'2026-12-04',reason:'Invalid domestic replan',paymentPlan:[{paymentType:'CHECK',dueDate:'2027-01-01',amount:700}],items:[{saleItemId:doc.items[0].id,productId:machine.id,quantity:1,unitPrice:1200,vatRate:0}]},2,409);
 // Reversing a receipt after a replan restores the original obligation; date basis must remain its own.
 await call(`/receipts/${receipt.id}/reverse`,'POST',{reason:'Export reversal fixture'},2);
 doc=await detail(sale.id);assert.equal(doc.schedule.find(r=>r.id===row.id).paidAmount,0);
 await call(`/sales/${sale.id}/foreign-payment-dates`,'PUT',{rows:[{id:row.id,baseDate:'2026-12-05',expectedBaseDate:'2026-12-01',expectedDueDate:'2026-12-01'}]},2);
 doc=await detail(sale.id);assert.equal(doc.schedule.find(r=>r.id===row.id).dueDate,'2026-12-05');assert.equal(doc.schedule.find(r=>r.id===newRow.id).dueDate,'2027-01-03');assert.equal(JSON.parse(doc.sale.foreignPaymentTerms).rows[0].baseDate,'2026-12-04');
 // Different presets, spare orders, all supported tenors, at-sight invariant and pending B/L.
 for(const condition of ['ADVANCE_100','ADVANCE_30','DEFERRED','DP_SIGHT','DA','CUSTOM']){
  const t=foreignTemplate(condition);if(condition==='DEFERRED'){t.rows[0].basis='BL';t.rows[0].days=60;}
  const s=await create(t,{orderKind:'SPARE_PART',items:[{productId:part.id,quantity:1,unitPrice:100,vatRate:20}]});const d=await detail(s.id);assert.equal(d.sale.status,'APPROVED');assert.ok(d.schedule.every(r=>r.paidAmount===0));
  if(condition==='ADVANCE_30')assert.deepEqual(d.schedule.map(r=>r.amount),[30,70]);
 }
 for(const days of [15,30,45,60,75,90]){const t=foreignTemplate('DEFERRED');Object.assign(t.rows[0],{basis:'BL',baseDate:'2026-12-01',days});const s=await create(t);const d=await detail(s.id);assert.equal(d.schedule[0].dueDate,foreignAmounts(t,1000)[0].dueDate);}
 const sight=foreignTemplate('DP_SIGHT');sight.rows[0].days=30;
 await call('/sales','POST',{...base,foreignPaymentTerms:sight},1,400);
 const documentary=foreignTemplate('DOCUMENTARY');const dc=await create(documentary);assert.equal((await detail(dc.id)).schedule[0].dueBasis,'BANK_RECEIPT');
 const wrong=foreignTemplate('ADVANCE_50');wrong.rows[0].percent=40;
 await call('/sales','POST',{...base,foreignPaymentTerms:wrong},1,400);
 await call('/sales','POST',{...base,customerId:domestic.id,foreignPaymentTerms:source},1,400);
 await call('/sales','POST',{...base,downPayment:100,foreignPaymentTerms:source},1,400);
 const custom=foreignTemplate('CUSTOM');custom.rows=[{...custom.rows[0],percent:33.33,label:'First payment'},{...custom.rows[0],percent:66.67,label:'Remaining payment'}];assert.equal(foreignAmounts(custom,10.01).reduce((s,r)=>s+Math.round(r.amount*100),0),1001);
 // An early partial receipt must not prevent entering a previously unknown B/L date.
 const earlyTerms=foreignTemplate('DEFERRED');Object.assign(earlyTerms.rows[0],{basis:'BL',days:30});
 const early=await create(earlyTerms);const earlyRow=(await detail(early.id)).schedule[0];
 await call('/receipts','POST',{customerId:foreign.id,saleId:early.id,paymentScheduleId:earlyRow.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:100,currency:'EUR',exchangeRate:40},2,201);
 assert.ok((await call('/reports/foreign-payments?state=WAITING_DATE')).rows.some(r=>r.id===earlyRow.id));
 await call(`/sales/${early.id}/foreign-payment-dates`,'PUT',{rows:[{id:earlyRow.id,baseDate:'2026-12-02',expectedBaseDate:'',expectedDueDate:''}]},2);
 const earlyFinal=(await detail(early.id)).schedule[0];assert.equal(earlyFinal.dueDate,'2027-01-01');assert.equal(earlyFinal.paidAmount,100);
 await call(`/sales/${early.id}/foreign-payment-dates`,'PUT',{rows:[{id:earlyRow.id,baseDate:'2026-12-03',expectedBaseDate:'2026-12-02',expectedDueDate:'2027-01-01'}]},2,409);
 // Standard domestic/legacy data remains compatible, no forced conversion.
 const legacy=await call('/sales','POST',{...base,customerId:domestic.id,orderKind:'SPARE_PART',items:[{productId:part.id,quantity:1,unitPrice:120,vatRate:20}],paymentSchedule:[{dueDate:'2026-12-30',amount:120}]},1,201);
 assert.equal((await detail(legacy.id)).sale.foreignPaymentTerms,null);
 assert.ok((await call('/reports/foreign-payments?condition=DA')).rows.every(r=>r.condition==='DA'));
 // Scoped staff can manage their own export orders; cross-owner/cross-module mutations are refused.
 const owner=Number(db.prepare("INSERT INTO users(name,role,email,responsibility_scope) VALUES('Export owner','SALES','export-owner@example.test','FOREIGN')").run().lastInsertRowid);
 const partsOwner=Number(db.prepare("INSERT INTO users(name,role,email,responsibility_scope) VALUES('Parts owner','SALES','export-parts@example.test','SPARE_PART')").run().lastInsertRowid);
 const owned=await call('/sales','POST',{...base,foreignPaymentTerms:foreignTemplate('ADVANCE_100')},owner,201);const ownedDoc=await detail(owned.id),ownedRow=ownedDoc.schedule[0];
 const ownedPatch={rows:[{id:ownedRow.id,baseDate:'2026-12-02',expectedBaseDate:'',expectedDueDate:''}]};
 await call(`/sales/${owned.id}/foreign-payment-dates`,'PUT',ownedPatch,owner);
 await call(`/sales/${owned.id}/foreign-payment-dates`,'PUT',ownedPatch,partsOwner,403);
 await call(`/sales/${sale.id}/foreign-payment-dates`,'PUT',{rows:[{id:newRow.id,baseDate:'2026-12-05',expectedBaseDate:'2026-12-04',expectedDueDate:'2027-01-03'}]},owner,403);
 assert.ok((await call('/reports/foreign-payments','GET',undefined,partsOwner)).rows.every(r=>r.saleId!==owned.id));
 // Advance allocations reduce the earliest obligations, but never generate a duplicate receipt.
 const advanceBuyer=await call('/customers','POST',{name:'Advance export fixture',isForeign:true,country:'Almanya'},1,201);
 await call('/receipts','POST',{customerId:advanceBuyer.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:100,currency:'EUR',exchangeRate:40},2,201);
 const withAdvance=await create(foreignTemplate('ADVANCE_30'),{customerId:advanceBuyer.id,advanceAmount:100});
 assert.deepEqual((await detail(withAdvance.id)).schedule.map(r=>r.amount),[200,700]);
 assert.equal(db.prepare('SELECT balance FROM customers WHERE id=?').get(advanceBuyer.id).balance,36000);
 // Actual order/PDF renderer includes canonical English terms, pending dates and no domestic check templates.
 const result=await build({entryPoints:['src/OrderTools.tsx'],bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom','react-router-dom'],loader:{'.jpg':'dataurl'},define:{'import.meta.env':'{}'},plugins:[{name:'export-document',setup(b){b.onLoad({filter:/useRemoteResource\.ts$/},()=>({contents:'export function useRemoteResource(){return {data:globalThis.__exportDoc,error:"",loading:false,reload(){}}}',loader:'ts'}));}}]});
 const compiled=new Module(resolve('tests/export-print-render.cjs'));compiled.filename=resolve('tests/export-print-render.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);
 globalThis.__exportDoc=await detail((await create(foreignTemplate('ADVANCE_30'))).id);
 const html=renderToStaticMarkup(createElement(MemoryRouter,{initialEntries:['/satislar/1/yazdir']},createElement(Routes,null,createElement(Route,{path:'/satislar/:id/yazdir',element:createElement(compiled.exports.SalePrint)}))));
 assert.ok(html.includes('30% Advance payment'));assert.ok(html.includes('70% Balance, before loading of the goods'));assert.ok(html.includes('Date pending'));delete globalThis.__exportDoc;
 migrate();assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.ok(db.prepare("SELECT id FROM audit_logs WHERE action='FOREIGN_PAYMENT_DATES_UPDATED'").get());
 console.log('PASS: export-only presets, pending/event-based dates, no automatic receipts, partial collections, preserved paid revisions, canonical English PDF, filters and domestic compatibility.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
