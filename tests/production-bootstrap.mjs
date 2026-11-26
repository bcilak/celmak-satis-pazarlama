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
 seed();
 console.log('PASS: production bootstrap, mandatory password change, no demo debt/customers/rates, repeat seed and foreign keys');
}finally{
 db.close();assert.equal(dirname(resolve(dir)),resolve(tmpdir()));assert.ok(basename(dir).startsWith('celmak-production-audit-'));rmSync(dir,{recursive:true,force:true});
}
