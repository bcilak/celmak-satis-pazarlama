import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const dir=mkdtempSync(join(tmpdir(),'celmak-profiles-'));
process.env.DATA_DIR=dir;process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');const {db}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');const fetch=createLocalFetch(app);
const admin=db.prepare("SELECT id FROM users WHERE role='ADMIN' LIMIT 1").get().id;
async function call(user,path,method='GET',body,status=200){
 const r=await fetch('http://local/api'+path,{method,headers:{'content-type':'application/json',...(typeof user==='number'?{'x-user-id':String(user)}:{cookie:user})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const result=await r.json();assert.equal(r.status,status,`${path}: ${JSON.stringify(result)}`);return result;
}
const temporary=randomUUID(),changed=randomUUID();
async function createProfile(scope,email){
 const user=await call(admin,'/admin/users','POST',{name:scope+' fixture',email,role:'SALES',responsibilityScope:scope,password:temporary},201);
 const r=await fetch('http://local/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:temporary})});assert.equal(r.status,200);
 const cookie=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 await call(cookie,'/sales','GET',undefined,403);
 await call(cookie,'/auth/change-password','POST',{currentPassword:temporary,newPassword:changed});
 const session=await call(cookie,'/session');assert.equal(session.currentUser.responsibilityScope,scope);assert.ok(!session.currentUser.mustChangePassword);
 return {id:user.id,cookie};
}
try{
 const parts=await createProfile('SPARE_PART','profile-parts@example.test'),foreign=await createProfile('FOREIGN','profile-foreign@example.test');
 const domestic=await call(admin,'/customers','POST',{name:'Domestic profile buyer'},201);
 const overseas=await call(foreign.cookie,'/customers','POST',{name:'Overseas profile buyer',country:'Almanya'},201);
 const p=await call(parts.cookie,'/products/custom','POST',{name:'Profile spare fixture',orderKind:'SPARE_PART',unit:'Adet',vatRate:20},201);
 const machine=db.prepare("SELECT id FROM products WHERE part_category='MACHINE' LIMIT 1").get();
 const payload={customerId:domestic.id,orderKind:'SPARE_PART',formName:'Fixture seller',paymentMethod:'TERM',shortfallPolicy:'OPEN_ACCOUNT',paymentTermDays:30,downPayment:0,items:[{productId:p.id,quantity:1,unitPrice:120,vatRate:20}]};
 const domesticPart=await call(parts.cookie,'/sales','POST',payload,201);
 const overseasMachine=await call(foreign.cookie,'/sales','POST',{...payload,customerId:overseas.id,orderKind:'MACHINE',items:[{productId:machine.id,quantity:1,unitPrice:240,vatRate:20}]},201);
 assert.equal(db.prepare('SELECT status FROM sales WHERE id=?').get(overseasMachine.id).status,'APPROVED');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM approvals WHERE entity_id=?').get(overseasMachine.id).n,0);
 await call(parts.cookie,`/sales/${overseasMachine.id}/detail`,'GET',undefined,403);
 await call(foreign.cookie,`/sales/${domesticPart.id}/detail`,'GET',undefined,403);
 await call(parts.cookie,'/sales?orderKind=MACHINE','GET',undefined,403);
 await call(foreign.cookie,'/sales?market=DOMESTIC','GET',undefined,403);
 await call(parts.cookie,'/sales','POST',{...payload,orderKind:'MACHINE',items:[{productId:machine.id,quantity:1,unitPrice:240,vatRate:20}]},403);
 await call(foreign.cookie,'/sales','POST',{...payload,customerId:domestic.id},403);
 assert.ok((await call(parts.cookie,'/sales')).every(x=>x.orderKind==='SPARE_PART'));
 assert.ok((await call(foreign.cookie,'/sales')).every(x=>x.isForeign===1));
 for(const u of [parts,foreign]){await call(u.cookie,'/admin/users','GET',undefined,403);await call(u.cookie,'/configuration/edocument.provider','PUT',{value:'LOGO'},403);}
 await call(parts.cookie,`/customers/${domestic.id}/opening-balance`,'POST',{amount:50,date:'2026-12-01',note:'Opening fixture'},201);
 // Financial operations are allowed without a manager approval.
 await call(parts.cookie,'/receipts','POST',{customerId:domestic.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:20,currency:'TRY',exchangeRate:1},201);
 assert.equal((await call(parts.cookie,`/customers/${domestic.id}/ledger`)).customer.balance,150);
 await call(parts.cookie,`/customers/${domestic.id}/opening-balance`,'POST',{amount:50,date:'2026-12-01'},409);
 await call(parts.cookie,`/customers/${domestic.id}/opening-balance`,'PUT',{amount:60,expectedAmount:50,date:'2026-12-01',reason:'Opening correction fixture'});
 assert.equal((await call(parts.cookie,`/customers/${domestic.id}/ledger`)).customer.balance,160);
 const detail=await call(parts.cookie,`/sales/${domesticPart.id}/detail`);
 const revision=await call(parts.cookie,`/sales/${domesticPart.id}/amendments`,'POST',{amendmentDate:'2026-12-01',reason:'Direct revision fixture',items:[{saleItemId:detail.items[0].id,productId:p.id,quantity:1,unitPrice:130,vatRate:20}],settlement:'OPEN_ACCOUNT'},201);
 assert.equal(revision.direct,true);assert.equal(db.prepare('SELECT grand_total FROM sales WHERE id=?').get(domesticPart.id).grand_total,130);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM approvals WHERE entity_id=?').get(domesticPart.id).n,0);
 const overlap=await call(parts.cookie,'/sales','POST',{...payload,customerId:overseas.id},201);
 const overlapLine=(await call(parts.cookie,`/sales/${overlap.id}/detail`)).items[0];
 const shipment=await call(parts.cookie,'/shipments','POST',{saleId:overlap.id,plannedDate:'2026-12-01',deliveryAddress:'Shared order delivery',items:[{saleItemId:overlapLine.id,quantity:0.5}]},201);
 const linkedReceipt=await call(parts.cookie,'/receipts','POST',{customerId:overseas.id,saleId:overlap.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:20,currency:'TRY',exchangeRate:1},201);
 await call(foreign.cookie,`/sales/${overlap.id}/detail`);
 await call(foreign.cookie,`/sales/${overlap.id}/amendments`,'POST',{},403);
 const transferred=await call(parts.cookie,`/sales/${overlap.id}/responsibility`,'POST',{userId:foreign.id,expectedUserId:parts.id});assert.ok(transferred.message);
 await call(parts.cookie,`/sales/${overlap.id}/amendments`,'POST',{},403);
 assert.equal((await call(foreign.cookie,`/sales/${overlap.id}/detail`)).sale.responsibleUserId,foreign.id);
 const oldShipments=await call(parts.cookie,`/shipments?saleId=${overlap.id}`),newShipments=await call(foreign.cookie,`/shipments?saleId=${overlap.id}`);
 assert.equal(oldShipments.find(x=>x.id===shipment.id).canManage,false);assert.equal(newShipments.find(x=>x.id===shipment.id).canManage,true);
 assert.ok(!(await call(parts.cookie,'/shipment-plans')).some(x=>x.id===overlap.id));
 assert.ok((await call(foreign.cookie,'/shipment-plans')).some(x=>x.id===overlap.id));
 const oldLedger=await call(parts.cookie,`/customers/${overseas.id}/ledger`);
 assert.equal(oldLedger.receipts.find(x=>x.id===linkedReceipt.id).canEdit,false);
 await call(parts.cookie,`/receipts/${linkedReceipt.id}/reverse`,'POST',{reason:'Stale owner action'},403);
 const notices=await call(foreign.cookie,'/notifications');assert.ok(notices.items.some(x=>x.title==='Sipariş sorumluluğu size aktarıldı'&&x.link===`/satislar/${overlap.id}`));
 const beforeInvalidRevision=JSON.stringify(db.prepare('SELECT * FROM account_transactions ORDER BY id').all());
 await call(foreign.cookie,`/sales/${overlap.id}/amendments`,'POST',{amendmentDate:'2026-12-01',reason:'Cannot reduce allocated quantity',items:[{saleItemId:overlapLine.id,productId:p.id,quantity:0.2,unitPrice:120,vatRate:20}]},409);
 assert.equal(JSON.stringify(db.prepare('SELECT * FROM account_transactions ORDER BY id').all()),beforeInvalidRevision);
 await call(foreign.cookie,'/receipts','POST',{customerId:domestic.id,method:'CASH',receiptDate:'2026-12-01',amount:10,currency:'TRY',exchangeRate:1},403);
 await call(parts.cookie,`/customers/${domestic.id}/test-status`,'PUT',{isTest:true},403);
 // Geography changes cannot bypass an order's original approval workflow.
 const historical=await call(admin,'/sales','POST',{...payload,orderKind:'MACHINE',items:[{productId:machine.id,quantity:1,unitPrice:240,vatRate:20}]},201);
 assert.equal((await call(admin,`/sales/${historical.id}/detail`)).sale.approvalRequired,1);
 await call(admin,`/customers/${domestic.id}`,'PUT',{name:'Domestic profile buyer',isForeign:true});
 await call(admin,`/sales/${historical.id}/submit`,'POST',{});
 assert.equal(db.prepare('SELECT status FROM sales WHERE id=?').get(historical.id).status,'PENDING_APPROVAL');
 db.prepare('UPDATE sales SET approval_required=NULL WHERE id=?').run(historical.id);
 const {migrate}=await import('../server/database.ts');migrate();
 assert.equal(db.prepare('SELECT approval_required FROM sales WHERE id=?').get(historical.id).approval_required,1);
 await call(admin,`/customers/${overseas.id}`,'PUT',{name:'Overseas profile buyer',isForeign:false});
 assert.equal((await call(admin,`/sales/${overseasMachine.id}/detail`)).sale.approvalRequired,0);
 const foreignDetail=await call(admin,`/sales/${overseasMachine.id}/detail`);
 const foreignRevision=await call(admin,`/sales/${overseasMachine.id}/amendments`,'POST',{amendmentDate:'2026-12-01',reason:'Pinned direct policy fixture',items:[{saleItemId:foreignDetail.items[0].id,productId:machine.id,quantity:1,unitPrice:250,vatRate:20}]},201);
 assert.equal(foreignRevision.direct,true);
 // EUR received at its receipt rate creates a TL credit, not a separate EUR wallet.
 const fxCustomer=await call(admin,'/customers','POST',{name:'Shared FX advance buyer'},201);
 const fxReceipt=await call(parts.cookie,'/receipts','POST',{customerId:fxCustomer.id,method:'BANK_TRANSFER',receiptDate:'2026-12-01',amount:100,currency:'EUR',exchangeRate:40},201);
 const fxPayload={...payload,customerId:fxCustomer.id,currency:'USD',exchangeRate:45,advanceAmount:80,items:[{productId:p.id,quantity:1,unitPrice:80,vatRate:20}]};
 const fxOrder=await call(parts.cookie,'/sales','POST',fxPayload,201);
 assert.equal((await call(parts.cookie,`/sales/${fxOrder.id}/detail`)).sale.advanceAppliedTry,3600);
 assert.equal((await call(parts.cookie,`/customers/${fxCustomer.id}/ledger`)).customer.balance,-400);
 await call(parts.cookie,'/sales','POST',fxPayload,400);
 const originalReceipt=db.prepare('SELECT amount,currency,exchange_rate FROM receipts WHERE id=?').get(fxReceipt.id);
 assert.deepEqual({...originalReceipt},{amount:100,currency:'EUR',exchange_rate:40});
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS: mandatory password change, bounded profile APIs/lists, direct foreign approval, financial permissions and administration denial.');
}finally{db.close();rmSync(dir,{recursive:true,force:true});}
