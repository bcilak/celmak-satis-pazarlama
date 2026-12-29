import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-domestic-parts-'));process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts'),{db,migrate,applyDomesticPartsAccountPolicy}=await import('../server/database.ts'),{createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
async function call(user,path,method='GET',body,status=200){const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json','x-user-id':String(user)},body:body===undefined?undefined:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(d));return d;}
try{
 const admin=2;
 const busra=Number(db.prepare("INSERT INTO users(name,email,role,market_access,responsibility_scope,password_hash) VALUES('Büşra Mercan','busra@celmak.com','SALES','ALL','SPARE_PART','preserve-existing-password')").run().lastInsertRowid);
 db.prepare("INSERT INTO auth_sessions(user_id,token_hash,expires_at) VALUES(?,'busra-old-session','2099-01-01')").run(busra);
 const adminBefore=JSON.stringify(db.prepare('SELECT id,role,market_access,responsibility_scope,password_hash FROM users WHERE id<>? ORDER BY id').all(busra));
 const financeBefore=JSON.stringify(db.prepare('SELECT * FROM account_transactions ORDER BY id').all());
 applyDomesticPartsAccountPolicy();
 const account=db.prepare('SELECT role,market_access,responsibility_scope,password_hash FROM users WHERE id=?').get(busra);
 assert.equal(account.role,'SALES');assert.equal(account.market_access,'DOMESTIC');assert.equal(account.responsibility_scope,'SPARE_PART');assert.equal(account.password_hash,'preserve-existing-password');
 assert.ok(db.prepare("SELECT revoked_at FROM auth_sessions WHERE token_hash='busra-old-session'").get().revoked_at);
 assert.equal(JSON.stringify(db.prepare('SELECT id,role,market_access,responsibility_scope,password_hash FROM users WHERE id<>? ORDER BY id').all(busra)),adminBefore);assert.equal(JSON.stringify(db.prepare('SELECT * FROM account_transactions ORDER BY id').all()),financeBefore);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='USER_SCOPE_RESTRICTED' AND entity_id=?").get(String(busra)).n,1);applyDomesticPartsAccountPolicy();migrate();assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='USER_SCOPE_RESTRICTED' AND entity_id=?").get(String(busra)).n,1);
 const session=(await call(busra,'/session')).currentUser;assert.equal(session.marketAccess,'DOMESTIC');assert.equal(session.responsibilityScope,'SPARE_PART');assert.deepEqual(session.permissions.sort(),['DASHBOARD','CUSTOMERS','SALES','RECEIPTS','SHIPMENTS','INSTRUMENTS','SECURITY'].sort());
 const domestic=await call(admin,'/customers','POST',{name:'Parts local buyer'},201),foreign=await call(admin,'/customers','POST',{name:'Parts overseas buyer',isForeign:true,country:'Kosova'},201),supplier=await call(admin,'/customers','POST',{name:'Unrelated supplier',tags:['SUPPLIER']},201);
 const part=await call(busra,'/products/custom','POST',{name:'Domestic parts fixture',orderKind:'SPARE_PART',unit:'Adet',vatRate:20},201),machine=(await call(admin,'/products')).find(p=>p.partCategory==='MACHINE'&&!p.exportConfigOnly);
 const base={customerId:domestic.id,orderKind:'SPARE_PART',formName:'Parts seller',paymentMethod:'TERM',shortfallPolicy:'OPEN_ACCOUNT',paymentTermDays:30,downPayment:0,items:[{productId:part.id,quantity:2,unitPrice:120,vatRate:20}]};
 const own=await call(busra,'/sales','POST',base,201),other=await call(admin,'/sales','POST',base,201);
 const main=await call(admin,'/sales','POST',{...base,orderKind:'MACHINE',approvalAssigneeId:5,items:[{productId:machine.id,quantity:1,unitPrice:120,vatRate:20}]},201),overseas=await call(admin,'/sales','POST',{...base,customerId:foreign.id},201);
 assert.equal((await call(busra,`/sales/${own.id}/detail`)).sale.status,'APPROVED');
 for(const path of [`/sales/${main.id}/detail`,`/sales/${overseas.id}/detail`,`/customers/${foreign.id}`,`/customers/${supplier.id}`,'/sales?orderKind=MACHINE','/sales?market=FOREIGN','/sales?company=CELPA','/quotes','/export-files','/export-settings','/reports/machine-orders','/reports/foreign-payments','/approvals','/admin/users'])await call(busra,path,'GET',undefined,403);
 await call(busra,'/sales','POST',{...base,customerId:foreign.id},403);await call(busra,'/sales','POST',{...base,orderKind:'MACHINE',items:[{productId:machine.id,quantity:1,unitPrice:120,vatRate:20}]},403);
 assert.ok((await call(busra,'/sales')).every(s=>s.orderKind==='SPARE_PART'&&!s.isForeign));assert.ok(!(await call(busra,'/customers')).some(c=>[foreign.id,supplier.id].includes(c.id)));
 await call(busra,'/receipts','POST',{customerId:domestic.id,saleId:own.id,method:'BANK_TRANSFER',receiptDate:'2026-12-29',amount:10,currency:'TRY',exchangeRate:1},201);
 await call(busra,'/receipts','POST',{customerId:domestic.id,saleId:other.id,method:'BANK_TRANSFER',receiptDate:'2026-12-29',amount:10,currency:'TRY',exchangeRate:1},403);
 const detail=await call(busra,`/sales/${own.id}/detail`);await call(busra,'/shipments','POST',{saleId:own.id,plannedDate:'2026-12-29',deliveryAddress:'Parts delivery',items:[{saleItemId:detail.items[0].id,quantity:1}]},201);
 const {marketPathAllowed}=await import('../src/marketAccess.ts');assert.equal(marketPathAllowed(session,'/raporlar/bayi-model'),false);assert.equal(marketPathAllowed(session,'/teklifler'),false);assert.equal(marketPathAllowed(session,'/yedek-parcalar'),true);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS Büşra scope: domestic spare orders, own collections and shipments; foreign/main/supplier/admin/approval denial; audited idempotent migration, revoked old sessions, unchanged password and other administrators.');
}finally{db.close();rmSync(process.env.DATA_DIR,{recursive:true,force:true});}
