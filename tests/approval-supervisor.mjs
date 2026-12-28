import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-supervisor-'));
process.env.CELMAK_IN_PROCESS_TEST='true';
const {app}=await import('../server/index.ts');
const {db,renameAdminEmail}=await import('../server/database.ts');
const {createLocalFetch}=await import('./in-process-api.mjs');
const fetch=createLocalFetch(app);
async function request(user,path,body,status=200){const r=await fetch('http://localhost/api'+path,{method:body?'POST':'GET',headers:{'x-user-id':String(user),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
const ayse=db.prepare("SELECT id FROM users WHERE email='cigdem@celmak.com'").get().id;
 const {renameAdminEmail:correctIdentity}=await import('../server/database.ts');
 assert.equal(db.prepare('SELECT name FROM users WHERE id=?').get(ayse).name,'Çiğdem Çelik');
 db.prepare('UPDATE users SET name=? WHERE id=?').run('Ayşe Arslan',ayse);
 const profileBefore=db.prepare('SELECT * FROM users WHERE id=?').get(ayse);
 correctIdentity();const profileAfter=db.prepare('SELECT * FROM users WHERE id=?').get(ayse);
 assert.ok(JSON.stringify({...profileAfter,name:profileBefore.name})===JSON.stringify({...profileBefore}),'Only display name changes; credentials, role and identifiers remain intact');
 assert.equal(profileAfter.name,'Çiğdem Çelik');
 const identityEvents=db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='USER_DISPLAY_NAME_CHANGED'").get().n;correctIdentity();assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='USER_DISPLAY_NAME_CHANGED'").get().n,identityEvents,'Correction is idempotent');

const account=db.prepare('SELECT * FROM users WHERE id=?').get(ayse);
db.prepare("UPDATE users SET email='ayse@celmak.com' WHERE id=?").run(ayse);
renameAdminEmail();renameAdminEmail();
assert.deepEqual(db.prepare('SELECT * FROM users WHERE id=?').get(ayse),account,'Only the email changes; account ID, password and permissions remain');
assert.equal(db.prepare("SELECT COUNT(*) n FROM users WHERE email='ayse@celmak.com'").get().n,0);
const customer=db.prepare('SELECT id FROM customers LIMIT 1').get().id;
const sale=Number(db.prepare("INSERT INTO sales(number,customer_id,created_by,payment_method,payment_term_days,subtotal,vat_total,grand_total,status) VALUES('SUP-1',?,1,'TERM',30,10,0,10,'PENDING_APPROVAL')").run(customer).lastInsertRowid);
const add=(creator=1)=>Number(db.prepare("INSERT INTO approvals(entity_type,entity_id,requested_by,assigned_to) VALUES('SALE',?,?,2)").run(sale,creator).lastInsertRowid);
const id=add();
let queue=await request(ayse,'/approvals');assert.equal(queue.find(a=>a.id===id).canDecide,true);
assert.ok((await request(ayse,'/notifications')).pendingApprovals>0);
assert.ok((await request(ayse,'/workspace')).groups.find(g=>g.key==='approvals').items.some(a=>a.href===`/onaylar/siparis/${sale}`));
for(const decision of ['REVISION_REQUESTED','REJECTED','APPROVED']){
 const target=decision==='REVISION_REQUESTED'?id:add();
 await request(ayse,`/approvals/${target}/decision`,{decision,reason:'Supervisor decision'});
 const row=db.prepare('SELECT * FROM approvals WHERE id=?').get(target);
 assert.equal(row.assigned_to,2);assert.equal(row.decided_by_user_id,ayse);assert.equal(row.decided_by_email,'cigdem@celmak.com');assert.equal(row.decided_by_name,'Çiğdem Çelik');assert.ok(row.decided_at);
 await request(2,`/approvals/${target}/decision`,{decision:'APPROVED'},409);
}
const own=add(ayse);assert.equal((await request(ayse,'/approvals')).find(a=>a.id===own).canDecide,false);
await request(ayse,`/approvals/${own}/decision`,{decision:'APPROVED'},403);
const detail=await request(ayse,`/sales/${sale}/detail`);assert.ok(detail.approvalHistory.some(a=>a.decidedByEmail==='cigdem@celmak.com'));
// An unrelated administrator still has no supervisory access.
const other=Number(db.prepare("INSERT INTO users(name,role,email) VALUES('Other','ADMIN','other@example.com')").run().lastInsertRowid);
assert.equal((await request(other,'/approvals')).length,0);
await request(other,`/approvals/${own}/decision`,{decision:'APPROVED'},403);
console.log('Approval supervisor access, decisions, actor history and duplicate protection passed');
db.close();
