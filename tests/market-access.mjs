import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-market-access-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db,migrate}=await import('../server/database.ts');const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
async function call(path,method='GET',body,user=2,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(user)},body:body===undefined?undefined:JSON.stringify(body)});const text=await r.text();assert.equal(r.status,status,path+': '+text);return JSON.parse(text)}
try{
 const root=2;const user=(name,email,role,market,scope='ALL')=>Number(db.prepare('INSERT INTO users(name,email,role,market_access,responsibility_scope) VALUES(?,?,?,?,?)').run(name,email,role,market,scope).lastInsertRowid);
 const zafer=user('Zafer Günday','zafer@celmak.com','ADMIN','DOMESTIC'),serkan=user('Serkan Kaça','serkan@celmak.com','SALES','DOMESTIC'),bulent=user('Bülent','bulent@celmak.com','SALES','FOREIGN','FOREIGN');
 const local=await call('/customers','POST',{name:'Region Local Company',isForeign:false},root,201);const overseas=await call('/customers','POST',{name:'Region Foreign Company',isForeign:true,country:'Kosova'},root,201);
 const product=(await call('/products')).find(p=>p.partCategory==='MACHINE'&&!p.exportConfigOnly);
 const base={formName:'Market fixture',orderKind:'MACHINE',paymentMethod:'TERM',paymentTermDays:30,downPayment:0,shortfallPolicy:'OPEN_ACCOUNT',approvalAssigneeId:zafer,items:[{productId:product.id,quantity:1,unitPrice:2000,vatRate:10}]};
 const {marketPathAllowed,foreignProductToolsAllowed}=await import('../src/marketAccess.ts');
 assert.equal(marketPathAllowed({marketAccess:'DOMESTIC'},'/urunler?market=FOREIGN'),false);assert.equal(marketPathAllowed({marketAccess:'DOMESTIC'},`/urunler/${product.id}`),true,'Basic product/report links stay available');
 assert.equal(foreignProductToolsAllowed({marketAccess:'ALL'},'?market=DOMESTIC'),false);assert.equal(foreignProductToolsAllowed({marketAccess:'ALL'},'?market=FOREIGN'),true);assert.equal(foreignProductToolsAllowed({marketAccess:'DOMESTIC'},'?market=FOREIGN'),false);
 for(const u of [zafer,serkan]){await call(`/products/${product.id}/technical`,'GET',undefined,u,403);await call(`/products/${product.id}/technical`,'PUT',{},u,403);await call(`/products/${product.id}/photos/1`,'PUT',{primary:true},u,403);await call(`/products/${product.id}/detail`,'GET',undefined,u);}
 await call(`/products/${product.id}/technical`,'GET',undefined,bulent);
 const localSale=await call('/sales','POST',{...base,customerId:local.id},root,201);const foreignSale=await call('/sales','POST',{...base,customerId:overseas.id},bulent,201);
 await call(`/sales/${localSale.id}/submit`,'POST',undefined,root);
 for(const u of [zafer,serkan]){
  const session=await call('/session','GET',undefined,u);assert.equal(session.currentUser.marketAccess,'DOMESTIC');assert.ok(!session.currentUser.permissions.includes('USER_MANAGEMENT'));
  const customers=await call('/customers?market=ALL','GET',undefined,u);assert.ok(customers.some(c=>c.id===local.id));assert.ok(!customers.some(c=>c.id===overseas.id));
  const orders=await call('/sales?market=ALL','GET',undefined,u);assert.ok(orders.some(s=>s.id===localSale.id));assert.ok(!orders.some(s=>s.id===foreignSale.id));
  for(const route of [`/customers/${overseas.id}`,`/sales/${foreignSale.id}/detail`,`/sales/${foreignSale.id}/responsibility`,'/customers?market=FOREIGN','/quotes','/export-files','/export-settings','/reports/products?market=FOREIGN','/sales?company=CELPA','/admin/users'])await call(route,'GET',undefined,u,403);
  const report=await call('/reports/products','GET',undefined,u);assert.ok(report.rows.every(r=>!r.isForeign));
  const search=await call('/search?q=Region','GET',undefined,u);assert.ok(!JSON.stringify(search).includes('Region Foreign'));
  await call('/customers','POST',{name:'Wrong market',isForeign:true},u,403);
  await call('/customers/opening-balances','POST',{rows:[{customerId:overseas.id,amount:100}]},u,403);
 }
 const foreignCustomers=await call('/customers?market=ALL','GET',undefined,bulent);assert.ok(foreignCustomers.some(c=>c.id===overseas.id));assert.ok(!foreignCustomers.some(c=>c.id===local.id));
 for(const route of [`/customers/${local.id}`,`/sales/${localSale.id}/detail`,'/customers?market=DOMESTIC','/reports/products?market=DOMESTIC'])await call(route,'GET',undefined,bulent,403);
 const foreignDoc=await call(`/sales/${foreignSale.id}/detail`,'GET',undefined,bulent);assert.equal(foreignDoc.sale.status,'APPROVED');
 await call(`/sales/${foreignSale.id}/amendments`,'POST',{amendmentDate:'2026-12-27',reason:'Foreign operator price change',settlement:'OPEN_ACCOUNT',items:foreignDoc.items.map(i=>({saleItemId:i.id,productId:i.productId,quantity:i.quantity,unitPrice:2100,vatRate:0}))},bulent,201);
 const approval=(await call('/approvals','GET',undefined,zafer)).find(a=>a.saleId===localSale.id&&a.status==='PENDING');assert.ok(approval);await call(`/approvals/${approval.id}/decision`,'POST',{decision:'APPROVED'},zafer);
 await call(`/sales/${foreignSale.id}/responsibility`,'POST',{userId:zafer,expectedUserId:bulent},root,403);
 const note=db.prepare('INSERT INTO notifications(user_id,title,message,link) VALUES(?,?,?,?)');note.run(zafer,'Foreign private',foreignDoc.sale.number,`/satislar/${foreignSale.id}`);note.run(zafer,'Domestic visible','Region local',`/satislar/${localSale.id}`);
 const notifications=await call('/notifications','GET',undefined,zafer);assert.ok(!JSON.stringify(notifications).includes('Foreign private'));assert.ok(JSON.stringify(notifications).includes('Domestic visible'));
 assert.ok((await call('/customers','GET',undefined,root)).some(c=>c.id===overseas.id));
 const shipment=await call('/shipments','POST',{saleId:foreignSale.id,plannedDate:'2026-12-27',deliveryAddress:'Kosova delivery fixture',items:[{saleItemId:foreignDoc.items[0].id,quantity:1}]},bulent,201);
 await call(`/shipments/${shipment.id}`,'GET',undefined,bulent);await call(`/shipments/${shipment.id}`,'GET',undefined,zafer,403);
 const ledgerBefore=JSON.stringify(db.prepare('SELECT * FROM account_transactions').all());
 const file=await call('/export-files','POST',{customerId:overseas.id,currency:'TRY',title:'Export next steps fixture',saleIds:[foreignSale.id],quoteId:null,quoteRevision:null},bulent,201);
 const progress=await call(`/sales/${foreignSale.id}/detail`,'GET',undefined,bulent);assert.equal(progress.exportFiles[0].id,file.id);assert.equal(progress.shipments[0].id,shipment.id);assert.equal(JSON.stringify(db.prepare('SELECT * FROM account_transactions').all()),ledgerBefore,'Creating a dossier does not create accounting postings');
 const {build}=await import('esbuild'),{Module}=await import('node:module'),{resolve}=await import('node:path'),{createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server'),{MemoryRouter}=await import('react-router-dom');
 const result=await build({entryPoints:['src/OrderNextSteps.tsx'],bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom','react-router-dom'],define:{'import.meta.env':'{}'}});
 const compiled=new Module(resolve('tests/order-next-render.cjs'));compiled.filename=resolve('tests/order-next-render.cjs');compiled.paths=Module._nodeModulePaths(process.cwd());compiled._compile(result.outputFiles[0].text,compiled.filename);
 const operator=(await call('/session','GET',undefined,bulent)).currentUser;
 const html=renderToStaticMarkup(createElement(MemoryRouter,null,createElement(compiled.exports.OrderNextSteps,{data:progress,user:operator})));assert.ok(html.includes('Sevk formu'));assert.ok(html.includes('Paketleme listesi'));assert.ok(html.includes('type=PACKING'));assert.ok(html.includes('Proforma'));assert.ok(html.includes('Tahsilat ekranını aç'));assert.ok(html.includes('ödemenin alındığı anlamına gelmez'));
 const history=JSON.stringify({customers:db.prepare('SELECT * FROM customers').all(),sales:db.prepare('SELECT * FROM sales').all(),ledger:db.prepare('SELECT * FROM account_transactions').all()});migrate();assert.equal(JSON.stringify({customers:db.prepare('SELECT * FROM customers').all(),sales:db.prepare('SELECT * FROM sales').all(),ledger:db.prepare('SELECT * FROM account_transactions').all()}),history);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: domestic ADMIN and sales versus foreign operator, direct/API/report/search/notification isolation, foreign revision, domestic approvals, owner transfer restrictions and preservation on migration.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
