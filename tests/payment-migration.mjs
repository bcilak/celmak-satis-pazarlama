import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'celmak-payment-migration-'));
const {db,migrate}=await import('../server/database.ts');
try {
  migrate();
  db.prepare("INSERT INTO users(id,name,role,email) VALUES(1,'Migration actor','ADMIN','migration@example.test')").run();
  const customer=Number(db.prepare("INSERT INTO customers(code,name) VALUES('MIGRATION','Migration customer')").run().lastInsertRowid);
  const sale=Number(db.prepare("INSERT INTO sales(customer_id,created_by,payment_method,payment_term_days,subtotal,vat_total,grand_total) VALUES(?,1,'TERM',30,10,0,10)").run(customer).lastInsertRowid);
  // Recreate the actual legacy constraint in this disposable database.
  const schema=db.prepare("SELECT sql FROM sqlite_master WHERE name='payment_schedules'").get().sql;
  db.exec('PRAGMA foreign_keys=OFF');
  db.exec('DROP TABLE payment_schedules');
  db.exec(schema.replace(",'OPEN_ACCOUNT'",''));
  db.exec('PRAGMA foreign_keys=ON');
  db.prepare("INSERT INTO payment_schedules(id,sale_id,sequence_no,payment_type,due_date,amount,paid_amount) VALUES(123,?,1,'BANK_TRANSFER','2026-12-01',10,1)").run(sale);
  db.prepare("INSERT INTO receipts(customer_id,sale_id,payment_schedule_id,method,receipt_date,amount,try_amount,created_by) VALUES(?,?,123,'BANK_TRANSFER','2026-11-30',1,1,1)").run(customer,sale);
  db.exec("CREATE INDEX migration_schedule_date ON payment_schedules(due_date)");
  db.exec('CREATE TABLE migration_marks(schedule_id INTEGER)');
  db.exec('CREATE TRIGGER migration_schedule_insert AFTER INSERT ON payment_schedules BEGIN INSERT INTO migration_marks VALUES(NEW.id); END');
  const before=db.prepare('SELECT * FROM payment_schedules WHERE id=123').get();
  const receiptBefore=db.prepare('SELECT * FROM receipts').all();
  migrate();
  assert.deepEqual(db.prepare('SELECT * FROM payment_schedules WHERE id=123').get(),before);
  assert.deepEqual(db.prepare('SELECT * FROM receipts').all(),receiptBefore);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='migration_schedule_date'").get());
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='migration_schedule_insert'").get());
  db.prepare("INSERT INTO payment_schedules(sale_id,sequence_no,payment_type,due_date,amount) VALUES(?,2,'OPEN_ACCOUNT','2026-12-02',2)").run(sale);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM migration_marks').get().n,1);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  const after=db.prepare('SELECT * FROM payment_schedules ORDER BY id').all();migrate();assert.deepEqual(db.prepare('SELECT * FROM payment_schedules ORDER BY id').all(),after);
  console.log('PASS: populated legacy payment migration preserves IDs, partial payments, linked receipts, indexes, triggers and repeat migration');
} finally {db.close();}
