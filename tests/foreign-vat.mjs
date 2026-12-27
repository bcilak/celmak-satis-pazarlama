import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {Module} from 'node:module';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-foreign-vat-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
async function call(path,method='GET',body,user=2,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(user)},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
try{
 const foreign=await call('/customers','POST',{name:'Foreign VAT fixture',isForeign:true,country:'Almanya'},1,201);
 const domestic=await call('/customers','POST',{name:'Domestic VAT fixture'},1,201);
 const machine=(await call('/products')).find(p=>p.partCategory==='MACHINE');
 const part=await call('/products/custom','POST',{name:'VAT part fixture',orderKind:'SPARE_PART',vatRate:20},1,201);
 const base={customerId:foreign.id,formName:'VAT test seller',paymentMethod:'TERM',paymentTermDays:30,downPayment:0,shortfallPolicy:'OPEN_ACCOUNT',orderDate:'2026-12-01'};
 let printed;
 for(const [kind,product] of [['MACHINE',machine],['SPARE_PART',part]]){
  const catalogBefore=db.prepare('SELECT vat_rate FROM products WHERE id=?').get(product.id).vat_rate;
  const sale=await call('/sales','POST',{...base,orderKind:kind,items:[{productId:product.id,quantity:1,unitPrice:120,vatRate:20}]},1,201);
  let doc=await call(`/sales/${sale.id}/detail`);assert.equal(doc.sale.vatTotal,0);assert.equal(doc.sale.subtotal,120);assert.equal(doc.sale.grandTotal,120);assert.equal(doc.items[0].vatRate,0);assert.equal(doc.items[0].unitPrice,120);
  assert.equal(db.prepare('SELECT vat_rate FROM products WHERE id=?').get(product.id).vat_rate,catalogBefore,'Foreign sales never alter the shared catalog VAT');
  await call(`/sales/${sale.id}/amendments`,'POST',{amendmentDate:'2026-12-02',reason:'Foreign price revision fixture',settlement:'OPEN_ACCOUNT',items:[{saleItemId:doc.items[0].id,productId:product.id,quantity:1,unitPrice:150,vatRate:20}]},2,201);
  doc=await call(`/sales/${sale.id}/detail`);assert.equal(doc.sale.vatTotal,0);assert.equal(doc.sale.subtotal,150);assert.equal(doc.sale.grandTotal,150);assert.equal(doc.items[0].vatRate,0);
  const shipment=await call('/shipments','POST',{saleId:sale.id,plannedDate:'2026-12-02',deliveryAddress:'Foreign delivery',items:[{saleItemId:doc.items[0].id,quantity:1}]},2,201);
  await call(`/shipments/${shipment.id}/status`,'POST',{status:'DELIVERED',actualDate:'2026-12-02',recipientName:'Foreign recipient'});
  await call(`/sales/${sale.id}/returns`,'POST',{returnDate:'2026-12-03',reason:'Foreign partial return fixture',items:[{saleItemId:doc.items[0].id,quantity:0.5}]},2,201);
  doc=await call(`/sales/${sale.id}/detail`);assert.equal(doc.returns[0].vatTotal,0);assert.equal(doc.returns[0].grandTotal,75);assert.equal(doc.returns[0].subtotal,75);printed=doc;
 }
 const local=await call('/sales','POST',{...base,customerId:domestic.id,orderKind:'SPARE_PART',items:[{productId:part.id,quantity:1,unitPrice:120,vatRate:20}]},1,201);
 const localDoc=await call(`/sales/${local.id}/detail`);assert.equal(localDoc.sale.subtotal,100);assert.equal(localDoc.sale.vatTotal,20);assert.equal(localDoc.items[0].vatRate,20);
 // Render the real order form with API documents; zero-VAT foreign forms omit the VAT row.
 const result=await build({entryPoints:['src/OrderTools.tsx'],bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom','react-router-dom'],loader:{'.jpg':'dataurl'},define:{'import.meta.env':'{}'},plugins:[{name:'vat-document',setup(build){build.onLoad({filter:/useRemoteResource\.ts$/},()=>({contents:'export function useRemoteResource(){return {data:globalThis.__vatDocument,error:"",loading:false,reload(){}}}',loader:'ts'}));}}]});
 const compiled=new Module(resolve('tests/vat-print-render.cjs'));compiled.filename=resolve('tests/vat-print-render.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);
 const render=doc=>{globalThis.__vatDocument=doc;return renderToStaticMarkup(createElement(MemoryRouter,{initialEntries:[`/satislar/${doc.sale.id}/yazdir`]},createElement(Routes,null,createElement(Route,{path:'/satislar/:id/yazdir',element:createElement(compiled.exports.SalePrint)}))))};
 const html=render(printed);assert.ok(html.includes('SİPARİŞ FORMU'));assert.ok(!html.includes('KDV'));assert.ok(render(localDoc).includes('KDV'),'Domestic forms retain VAT');
 delete globalThis.__vatDocument;
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: foreign machine/spare orders and revisions force zero VAT; entered totals/catalog preserved, VAT-free returns/PDF and domestic VAT retained.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
