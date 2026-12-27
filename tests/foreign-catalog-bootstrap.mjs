import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';import {DatabaseSync} from 'node:sqlite';
const dir=mkdtempSync(join(tmpdir(),'celmak-foreign-startup-'));process.env.DATA_DIR=dir;process.env.NODE_ENV='production';process.env.BOOTSTRAP_PASSWORD='Test-bootstrap-only-2026!';
const {db,migrate,seed}=await import('../server/database.ts');migrate();seed();
const insert=db.prepare('INSERT INTO customers(code,name,balance,is_foreign,country,active) VALUES(?,?,?,?,?,?)');
insert.run('MUS-000099','Domestic real customer',34567,0,'Türkiye',1);insert.run('ERP-LOCAL-8','Domestic archived customer',123,0,'Türkiye',0);insert.run('MUS-000004','AGRIKORP',500,0,'Türkiye',1);
// Bring the legacy opening-ledger fixture to the same state as an already running deployment.
seed();
const domesticBefore=JSON.stringify(db.prepare('SELECT * FROM customers WHERE id IN (1,2)').all());
const financialBefore=JSON.stringify(db.prepare('SELECT * FROM account_transactions').all());db.close();
function boot(){const env={...process.env,PORT:'0',CELMAK_IN_PROCESS_TEST:''};execFileSync(process.execPath,['--input-type=module','-e',"await import('./server/index.ts');process.exit(0)"],{cwd:process.cwd(),env,timeout:30000,stdio:'pipe'});}
let check;
try{
 boot();check=new DatabaseSync(join(dir,'celmak.db'));
 assert.equal(check.prepare('SELECT COUNT(*) n FROM customer_catalog_imports').get().n,32);assert.equal(check.prepare('SELECT COUNT(*) n FROM customers WHERE is_foreign=1').get().n,32);
 assert.equal(JSON.stringify(check.prepare('SELECT * FROM customers WHERE id IN (1,2)').all()),domesticBefore);assert.equal(JSON.stringify(check.prepare('SELECT * FROM account_transactions').all()),financialBefore);
 assert.equal(check.prepare('SELECT code FROM customers WHERE name=?').get('AGRIKORP').code,'MUS-000004');assert.equal(check.prepare('SELECT balance FROM customers WHERE name=?').get('AGRIKORP').balance,500);
 assert.equal(check.prepare('SELECT COUNT(*) n FROM customers').get().n,check.prepare('SELECT COUNT(DISTINCT code) n FROM customers').get().n);
 const foreign=check.prepare('SELECT customer_id id FROM customer_catalog_imports ORDER BY catalog_key LIMIT 1').get();check.prepare("UPDATE customers SET active=0,name='Renamed archived overseas' WHERE id=?").run(foreign.id);
 const beforeRestart=JSON.stringify(check.prepare('SELECT * FROM customers ORDER BY id').all());const auditCount=check.prepare('SELECT COUNT(*) n FROM audit_logs').get().n;check.close();check=null;
 boot();check=new DatabaseSync(join(dir,'celmak.db'));assert.equal(JSON.stringify(check.prepare('SELECT * FROM customers ORDER BY id').all()),beforeRestart,'Restart cannot restore archives or replace renamed customers');assert.equal(check.prepare('SELECT COUNT(*) n FROM audit_logs').get().n,auditCount);
 assert.equal(check.prepare('SELECT COUNT(*) n FROM audit_logs WHERE actor_id IS NULL').get().n>0,true);assert.deepEqual(check.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('PASS production foreign catalogue: automatic first boot, matched identities, unique codes, domestic balances/history preserved, audited system actor, repeat restart and archived/renamed records unchanged.');
}finally{check?.close();rmSync(dir,{recursive:true,force:true});}
