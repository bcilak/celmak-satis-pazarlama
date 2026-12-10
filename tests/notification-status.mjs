import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "celmak-notices-"));
process.env.CELMAK_IN_PROCESS_TEST = "true";
const { db, migrate, seed } = await import("../server/database.ts");
migrate();
seed();
const { notificationFeed } = await import("../server/notifications.ts");
const { auditRecordLink } = await import("../server/recordNavigation.ts");
const { recordLink } = await import("../src/recordLinks.ts");
const { app } = await import("../server/index.ts");
const { createLocalFetch } = await import("./in-process-api.mjs");
const fetch = createLocalFetch(app);
try {
  const customer = db.prepare("SELECT id FROM customers LIMIT 1").get();
  db.prepare(
    "INSERT INTO sales(number,customer_id,created_by,payment_method,payment_term_days,subtotal,vat_total,grand_total) VALUES('SAT-2026-999999',?,1,'TERM',30,10,0,10)",
  ).run(customer.id);
  const sale = db.prepare("SELECT id,number FROM sales LIMIT 1").get();
  const users = db
    .prepare("SELECT id,name FROM users ORDER BY id LIMIT 2")
    .all();
  const insert = db.prepare(
    "INSERT INTO approvals(entity_type,entity_id,requested_by,assigned_to,requested_at) VALUES('SALE',?,?,?,'2026-12-10 10:00:00')",
  );
  const approval = Number(
    insert.run(sale.id, users[0].id, users[1].id).lastInsertRowid,
  );
  const notice = Number(
    db
      .prepare(
        "INSERT INTO notifications(user_id,title,message,approval_id,created_at) VALUES(?,?,?,?,?)",
      )
      .run(
        users[1].id,
        "Sipariş onayınızı bekliyor",
        `${sale.number} onaya gönderildi`,
        approval,
        "2026-12-10 10:00:00",
      ).lastInsertRowid,
  );
  const find = () =>
    notificationFeed(users[1].id, 30).find((n) => n.id === notice);
  assert.equal(find().approvalStatus, "PENDING");
  assert.equal(find().link, `/satislar/${sale.id}`);
  assert.equal(
    notificationFeed(users[1].id, 30, ["APPROVALS"]).find(
      (n) => n.id === notice,
    ).link,
    `/onaylar/siparis/${sale.id}`,
  );
  assert.equal(
    notificationFeed(users[1].id, 30, []).find((n) => n.id === notice).link,
    null,
  );
  assert.equal(
    auditRecordLink("approval", approval, ["SALES"]),
    `/satislar/${sale.id}`,
  );
  assert.equal(auditRecordLink("approval", approval, []), null);
  assert.equal(recordLink("sale", "-1", ["SALES"]), null);
  assert.equal(
    recordLink("instrument", 7, ["INSTRUMENTS"]),
    "/kiymetli-evrak?filtre=ALL&kayit=7",
  );
  db.prepare(
    "UPDATE approvals SET status='APPROVED',decided_at='2026-12-10 10:05:00',decided_by_name='Onaylayan kişi' WHERE id=?",
  ).run(approval);
  assert.equal(find().title, "Sipariş onaylandı");
  assert.equal(find().decisionBy, "Onaylayan kişi");
  assert.equal(find().decidedAt, "2026-12-10 10:05:00");
  const request = async (path) => {
    const response = await fetch("http://local/api" + path, {
      headers: { "x-user-id": String(users[1].id) },
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  const bell = (await request("/notifications")).items.find(
    (n) => n.id === notice,
  );
  const dashboard = (await request("/dashboard")).notifications.find(
    (n) => n.id === notice,
  );
  assert.deepEqual(
    bell,
    dashboard,
    "Dashboard and bell share status, actor and exact record destination",
  );
  assert.equal(
    (await request("/sales/" + sale.id + "/detail")).sale.id,
    sale.id,
  );
  insert.run(sale.id, users[0].id, users[1].id);
  assert.equal(
    find().approvalStatus,
    "APPROVED",
    "Later approval must not override historical cycle",
  );
  db.prepare("UPDATE notifications SET approval_id=NULL WHERE id=?").run(
    notice,
  );
  assert.equal(
    find().approvalStatus,
    null,
    "Ambiguous legacy matches must not guess",
  );
  assert.equal(find().title, "Geçmiş onay talebi");
  assert.equal(
    find().link,
    `/satislar/${sale.id}`,
    "Ambiguous cycle can still link to an unambiguous order",
  );
  assert.equal(
    notificationFeed(users[0].id, 100).some((n) => n.id === notice),
    false,
  );
  assert.equal(
    db.prepare("SELECT title FROM notifications WHERE id=?").get(notice).title,
    "Sipariş onayınızı bekliyor",
  );
  db.prepare("DELETE FROM approvals WHERE id<>? AND entity_id=?").run(
    approval,
    sale.id,
  );
  assert.equal(
    find().approvalStatus,
    "APPROVED",
    "Unique legacy cycle can be resolved",
  );
  console.log(
    "Notification status, actor, legacy ambiguity and ownership checks passed.",
  );
} finally {
  db.close();
}
