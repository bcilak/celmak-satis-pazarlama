import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-custom-parts-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');
const {db,seed}=await import('../server/database.ts');
const {seedDemoSpareParts,retireDemoSpareParts}=await import('../server/demo-parts.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');
const fetch=createLocalFetch(app);
async function call(path,method='GET',body,status=200){
 const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':'2'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;
}
try{
 assert.equal(db.prepare("SELECT COUNT(*) n FROM products WHERE code LIKE 'CLM-YP-%'").get().n,0,'Normal startup cannot create demo parts');
 const custom=await call('/products/custom','POST',{name:'Siparişe özel farklı ürün',orderKind:'SPARE_PART',unit:'kg',vatRate:20},201);
 assert.equal(custom.unit,'kg');assert.equal(custom.isCustom,1);assert.equal(custom.partCategory,'OTHER');assert.equal(custom.manualPrice,1);assert.equal(custom.stockTracking,0);
 assert.ok(!(await call('/products')).some(p=>p.id===custom.id));
 assert.ok(!(await call('/products/parts-catalog')).entries.some(p=>p.productId===custom.id));
 const customer=db.prepare('SELECT id FROM customers LIMIT 1').get();
 const sale=await call('/sales','POST',{customerId:customer.id,orderKind:'SPARE_PART',formName:'Formdaki isim',paymentMethod:'TERM',paymentTermDays:30,downPayment:0,paymentSchedule:[{dueDate:'2026-12-30',amount:360}],items:[{productId:custom.id,quantity:3,unitPrice:120,vatRate:20}]},201);
 assert.equal(sale.grandTotal,360);assert.equal(sale.subtotal,300);assert.equal(sale.vatTotal,60);
 const history=await call(`/sales/${sale.id}/detail`);assert.equal(history.items[0].isCustom,1);assert.equal(history.items[0].name,custom.name);assert.equal(history.items[0].unit,'kg');
 seedDemoSpareParts(db);
 const demos=db.prepare("SELECT id FROM products WHERE code LIKE 'CLM-YP-%' AND active=1").all();assert.equal(demos.length,40);
 // Link one illustrative product to history: retiring it must retain that ID and row.
 db.prepare('INSERT INTO sale_items(sale_id,product_id,quantity,unit_price,vat_rate,line_total) VALUES(?,?,1,10,0,10)').run(sale.id,demos[0].id);
 // Similar codes with independently supplied names must be preserved.
 db.prepare("INSERT INTO products(code,name,unit,unit_price,minimum_price,vat_rate,stock_quantity,part_category,inventory_source) VALUES('CLM-YP-USER-001','Gerçek yerel ürün','Adet',5,0,20,10,'OTHER','LOCAL')").run();
 const retired=retireDemoSpareParts(db);assert.equal(retired.length,40);
 assert.equal(retireDemoSpareParts(db).length,0);
 assert.equal(db.prepare("SELECT active FROM products WHERE code='CLM-YP-USER-001'").get().active,1);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM sale_items WHERE sale_id=?').get(sale.id).n,2);
 assert.equal((await call(`/sales/${sale.id}/detail`)).items.length,2);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='PART_DEMO_REMOVED'").get().n,40);
 seed();seed();
 assert.equal(db.prepare("SELECT COUNT(*) n FROM products WHERE code LIKE 'CLM-YP-%' AND active=1 AND code<>'CLM-YP-USER-001'").get().n,0);
 assert.ok((await call('/products')).every(p=>!retired.includes(p.id)&&p.id!==custom.id));
 assert.equal(db.prepare('SELECT active FROM products WHERE id=?').get(custom.id).active,1);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 const picker=readFileSync(new URL('../src/SpareCatalogPicker.tsx',import.meta.url),'utf8');assert.match(picker,/!p\.isCustom/);
 console.log('PASS: order-only custom spare product, explicit unit and gross price, hidden catalog, exact demo retirement, retained history, unrelated products and no restart resurrection.');
}finally{db.close();}
