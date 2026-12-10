import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalFetch } from "./in-process-api.mjs";
import { reportOrdersLink, recordLink } from "../src/recordLinks.ts";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "celmak-navigation-"));
process.env.CELMAK_IN_PROCESS_TEST = "true";
const { app } = await import("../server/index.ts");
const { db } = await import("../server/database.ts");
const { auditRecordLink } = await import("../server/recordNavigation.ts");
const fetch = createLocalFetch(app);
async function get(path, status = 200, user = 2) {
  const response = await fetch("http://local/api" + path, {
    headers: { "x-user-id": String(user) },
  });
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  return body;
}
try {
  db.prepare("INSERT INTO products(code,name,unit,unit_price,minimum_price,vat_rate,stock_quantity,part_category) VALUES('NAV-PART','Navigation fixture','Adet',10,0,20,1,'OTHER')").run();
  const customers = db
    .prepare("SELECT id FROM customers ORDER BY id LIMIT 2")
    .all();
  const machine = db
    .prepare(
      "SELECT id,product_group productGroup FROM products WHERE part_category='MACHINE' ORDER BY id LIMIT 1",
    )
    .get();
  const part = db
    .prepare(
      "SELECT id FROM products WHERE part_category<>'MACHINE' ORDER BY id LIMIT 1",
    )
    .get();
  const insert = db.prepare(
    "INSERT INTO sales(number,customer_id,created_by,status,order_kind,order_date,payment_method,payment_term_days,subtotal,vat_total,grand_total) VALUES(?,?,1,'APPROVED',?,'2026-11-25','TERM',30,10,0,10)",
  );
  const line = db.prepare(
    "INSERT INTO sale_items(sale_id,product_id,quantity,unit_price,vat_rate,line_total) VALUES(?,?,1,10,0,10)",
  );
  const ids = [];
  for (const [i, [customer, product, kind]] of [
    [customers[0].id, machine.id, "MACHINE"],
    [customers[1].id, machine.id, "MACHINE"],
    [customers[0].id, part.id, "SPARE_PART"],
  ].entries()) {
    const id = Number(
      insert.run(`SAT-2026-99000${i}`, customer, kind).lastInsertRowid,
    );
    line.run(id, product);
    ids.push(id);
  }
  assert.deepEqual(
    (
      await get(
        "/sales?customerId=" + customers[0].id + "&productId=" + machine.id,
      )
    ).map((s) => s.id),
    [ids[0]],
  );
  assert.equal(
    (await get("/sales?productId=" + machine.id + "&orderKind=MACHINE")).length,
    2,
  );
  assert.equal(
    (
      await get(
        "/sales?customerId=" + customers[1].id + "&productId=" + part.id,
      )
    ).length,
    0,
  );
  await get("/sales?customerId=-1", 400);
  await get("/sales?productId=bad", 400);
  const product = await get(`/products/${machine.id}/detail`);
  assert.equal(product.id, machine.id);
  assert.ok(product.unit);
  await get("/products/999999/detail", 404);
  await get(`/products/${machine.id}/detail`, 403, 4);
  const detail = await get("/customers/" + customers[0].id);
  assert.equal(
    detail.sales.find((s) => s.id === ids[0]).customerId,
    customers[0].id,
  );
  assert.equal(
    (await get("/sales")).find((s) => s.id === ids[1]).customerId,
    customers[1].id,
  );
  const href = reportOrdersLink({
    from: "2026-11-01",
    to: "2026-11-30",
    includePending: true,
    productId: machine.id,
    customerId: customers[0].id,
  });
  const params = new URL(href, "http://local").searchParams;
  assert.equal(params.get("durum"), "REPORT_TOTAL");
  assert.equal(params.get("orderKind"), "MACHINE");
  assert.equal(params.get("baslangic"), "2026-11-01");
  assert.equal(params.get("bitis"), "2026-11-30");
  assert.equal(params.get("customerId"), String(customers[0].id));
  assert.equal(
    recordLink("product", machine.id, ["SALES"]),
    `/urunler/${machine.id}`,
  );
  assert.equal(recordLink("product", machine.id, ["APPROVALS"]), null);
  assert.equal(
    auditRecordLink("cash_sale", ids[0], ["SALES"]),
    `/satislar/${ids[0]}`,
  );
  assert.equal(
    auditRecordLink("product", machine.id, ["SALES"]),
    `/urunler/${machine.id}`,
  );
  // A matching record identifier must never cross the real/test data boundary.
  db.prepare("UPDATE customers SET is_test=1 WHERE id=?").run(customers[0].id);
  assert.equal((await get("/sales?customerId=" + customers[0].id)).length, 0);
  assert.equal(
    (await get("/sales?scope=TEST&customerId=" + customers[0].id)).length,
    2,
  );
  assert.equal(
    (await get("/sales?scope=ALL&productId=" + machine.id)).length,
    2,
  );
  console.log(
    "PASS: exact customer/product order links, preserved report context, product cards, permissions, source links and real/test isolation.",
  );
} finally {
  db.close();
}
