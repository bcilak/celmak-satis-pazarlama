import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
process.env.NODE_ENV='production';
process.env.BOOTSTRAP_PASSWORD='Production-test-2026!';
const dir=mkdtempSync(join(tmpdir(),'celmak-production-audit-'));process.env.DATA_DIR=dir;
const {db,migrate,seed}=await import('../server/database.ts');
try {
 migrate();seed();
 for(const table of ['customers','account_transactions','exchange_rates'])assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n,0,table);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM users WHERE must_change_password=0').get().n,0);
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 db.prepare("INSERT INTO audit_logs (actor_id,action,entity_type,entity_id,correlation_id) VALUES (5,'LEGACY_MIGRATION_CHECK','user','5','LEGACY-ROW')").run();
 const historicalRow=db.prepare("SELECT * FROM audit_logs WHERE correlation_id='LEGACY-ROW'").get();migrate();assert.deepEqual(db.prepare("SELECT * FROM audit_logs WHERE correlation_id='LEGACY-ROW'").get(),historicalRow);assert.throws(()=>db.prepare("UPDATE audit_logs SET actor_email='changed' WHERE correlation_id='LEGACY-ROW'").run());
 seed();
 console.log('PASS: repeat migration preserves existing audit records and immutable-history protection');
 console.log('PASS: production bootstrap, mandatory password change, no demo debt/customers/rates, repeat seed and foreign keys');
}finally{
 db.close();assert.equal(dirname(resolve(dir)),resolve(tmpdir()));assert.ok(basename(dir).startsWith('celmak-production-audit-'));rmSync(dir,{recursive:true,force:true});
}
