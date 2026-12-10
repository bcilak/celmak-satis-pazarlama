import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalFetch } from "./in-process-api.mjs";
import { businessToday } from "../src/businessDate.ts";
import { prepareOrderCopy } from "../src/orderCopy.ts";
import { readSavedViews, filterQuery } from "../src/savedViewStorage.ts";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "celmak-workspace-"));
process.env.CELMAK_IN_PROCESS_TEST = "true";
const { app } = await import("../server/index.ts");
const { db } = await import("../server/database.ts");
const fetch = createLocalFetch(app);
async function login(email) {
  const r = await fetch("http://local/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "Celmak!2026" }),
  });
  assert.equal(r.status, 200);
  return r.headers
    .getSetCookie()
    .map((x) => x.split(";")[0])
    .join("; ");
}
async function req(cookie, path, method = "GET", body, status = 200) {
  const r = await fetch("http://local/api" + path, {
    method,
    headers: { "content-type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json();
  assert.equal(r.status, status, `${path}: ${JSON.stringify(j)}`);
  return j;
}
const group = (data, key) => data.groups.find((g) => g.key === key);
try {
  await req("", "/search?q=fixture", "GET", undefined, 401);
  await req("", "/workspace", "GET", undefined, 401);
  const admin = await login("mehmet@celmak.com"),
    sales = await login("selin@celmak.com"),
    shipping = await login("ali@celmak.com");
  const customer = await req(
    admin,
    "/customers",
    "POST",
    { name: "Özel İŞ Arama Fixture", riskLimit: 10000 },
    201,
  );
  let search = await req(
    admin,
    "/search?q=" + encodeURIComponent("ozel is arama"),
  );
  assert.ok(group(search, "customers").items.some((c) => c.id === customer.id));
  assert.equal(
    (await req(admin, "/search?q=" + encodeURIComponent("%_"))).total,
    0,
    "wildcards must not expose all records",
  );
  await req(admin, "/search?q=a", "GET", undefined, 400);
  await req(admin, "/workspace?days=-1", "GET", undefined, 400);
  const product = await req(
    admin,
    "/products/parts",
    "POST",
    {
      code: "WORK-PART",
      name: "Work part",
      partCategory: "STANDARD",
      unit: "Adet",
      unitPrice: 20,
      vatRate: 0,
      stockQuantity: 100,
    },
    201,
  );
  // Approval fixture remains a machine order.
  db.prepare("UPDATE products SET part_category='MACHINE' WHERE id=?").run(product.id);
  const today = businessToday(),
    due = new Date(Date.parse(today + "T12:00:00Z") + 3 * 86400000)
      .toISOString()
      .slice(0, 10);
  const input = {
    customerId: customer.id,
    formName: "Form Person",
    orderKind: "MACHINE",
    paymentMethod: "CHECK",
    instrumentType: "CHECK",
    instrumentCount: 1,
    paymentTermDays: 30,
    downPayment: 0,
    currency: "TRY",
    exchangeRate: 1,
    approvalAssigneeId: 2,
    items: [{ productId: product.id, quantity: 1, unitPrice: 20, vatRate: 0 }],
    paymentSchedule: [{ dueDate: due, amount: 20 }],
  };
  const sale = await req(sales, "/sales", "POST", input, 201);
  assert.ok(
    group(await req(sales, "/workspace"), "drafts").items.some(
      (i) => i.label === sale.number,
    ),
  );
  assert.ok(
    !group(await req(admin, "/workspace"), "drafts").items.some(
      (i) => i.label === sale.number,
    ),
  );
  search = await req(
    shipping,
    "/search?q=" + encodeURIComponent("ozel is arama"),
  );
  assert.ok(!group(search, "sales"));
  assert.ok(!group(search, "instruments"));
  const shipBoard = await req(shipping, "/workspace");
  assert.ok(!group(shipBoard, "payments"));
  assert.ok(!group(shipBoard, "approvals"));
  assert.ok(!group(shipBoard, "drafts"));
  await req(shipping,`/sales/${sale.id}/shipment-plan`,'GET',undefined,409);
  const kg=await req(admin,'/products/parts','POST',{code:'WORK-KG',name:'Weight product',partCategory:'STANDARD',unit:'kg',unitPrice:5,vatRate:0,stockQuantity:100},201);
  db.prepare("UPDATE products SET part_category='MACHINE' WHERE id=?").run(kg.id);
  await req(sales,`/sales/${sale.id}`,'PUT',{...input,items:[...input.items,{productId:kg.id,quantity:2,unitPrice:5,vatRate:0}],paymentSchedule:[{dueDate:due,amount:30}]});
  await req(sales, `/sales/${sale.id}/submit`, "POST");
  const approval = (await req(admin, "/approvals")).find(
    (a) => a.saleId === sale.id,
  );
  assert.ok(
    group(await req(admin, "/workspace"), "approvals").items.some(
      (i) => i.id === approval.id,
    ),
  );
  await req(admin, `/approvals/${approval.id}/decision`, "POST", {
    decision: "APPROVED",
  });
  assert.ok(
    group(await req(admin, "/workspace?days=7"), "payments").items.some(
      (i) => i.label === sale.number,
    ),
  );
  assert.ok(
    !group(await req(admin, "/workspace?days=0"), "payments").items.some(
      (i) => i.label === sale.number,
    ),
  );
  assert.ok(
    group(await req(shipping, "/workspace"), "planning").items.some(
      (i) => i.id === sale.id,
    ),
  );
  await req(admin, `/customers/${customer.id}/test-status`, "PUT", {
    isTest: true,
  });
  assert.ok(
    !group(await req(admin, "/workspace"), "planning").items.some(
      (i) => i.id === sale.id,
    ),
  );
  assert.ok(
    group(await req(admin, "/workspace?scope=TEST"), "planning").items.some(
      (i) => i.id === sale.id,
    ),
  );
  assert.equal((await req(shipping,`/sales/${sale.id}/shipment-plan`)).sale.id,sale.id);
  const saleData = await req(admin, `/sales/${sale.id}/detail`);
  const instrumentId = saleData.schedule.find(
    (s) => s.instrumentId,
  )?.instrumentId;
  assert.ok(instrumentId);
  assert.ok(
    group(await req(admin, "/workspace?scope=TEST"), "instruments").items.some(
      (i) => i.id === instrumentId,
    ),
  );
  assert.ok(
    !group(await req(admin, "/workspace"), "instruments").items.some(
      (i) => i.id === instrumentId,
    ),
  );
  const shipment = await req(
    admin,
    "/shipments",
    "POST",
    {
      saleId: sale.id,
      plannedDate: today,
      deliveryAddress: "Workspace depot",
      items: saleData.items.map(i=>({saleItemId:i.id,quantity:i.quantity})),
    },
    201,
  );
  assert.ok(
    group(
      await req(shipping, "/workspace?scope=TEST&days=0"),
      "shipments",
    ).items.some((i) => i.id === shipment.id),
  );
  assert.ok(
    !group(await req(admin, "/workspace?scope=TEST"), "planning").items.some(
      (i) => i.id === sale.id,
    ),
  );
  const shipmentData = await req(admin, `/shipments/${shipment.id}`);
  const summary=(await req(shipping,'/shipments?scope=TEST')).find(s=>s.id===shipment.id);
  assert.deepEqual(Object.fromEntries(summary.quantities.map(q=>[q.unit,q.quantity])),{ADET:1,KG:2});
  const customerShipment=(await req(admin,`/customers/${customer.id}`)).shipments.find(s=>s.id===shipment.id);
  assert.deepEqual(customerShipment.quantities,summary.quantities);

  assert.ok(
    group(
      await req(
        shipping,
        "/search?q=" +
          encodeURIComponent(shipmentData.shipment.number) +
          "&scope=TEST",
      ),
      "shipments",
    ).items.some((i) => i.id === shipment.id),
  );
  const instruments = await req(admin, "/instruments?scope=TEST");
  const instrument = instruments.find((i) => i.id === instrumentId);
  assert.ok(
    group(
      await req(
        admin,
        "/search?q=" + encodeURIComponent(instrument.number) + "&scope=TEST",
      ),
      "instruments",
    ).items.some((i) => i.id === instrumentId),
  );
  assert.equal(
    (await req(admin, "/search?q=" + encodeURIComponent(sale.number))).total,
    0,
  );
  assert.ok(
    group(
      await req(
        admin,
        "/search?q=" + encodeURIComponent(sale.number) + "&scope=TEST",
      ),
      "sales",
    ).items.some((i) => i.id === sale.id),
  );
  const archived = await req(
    admin,
    "/customers",
    "POST",
    { name: "Archived Arama Fixture" },
    201,
  );
  await req(admin, `/customers/${archived.id}`, "DELETE");
  assert.equal(
    group(await req(admin, "/search?q=archived"), "customers").items.find(
      (i) => i.id === archived.id,
    ).status,
    "INACTIVE",
  );
  for (let i = 0; i < 9; i++)
    await req(admin, "/customers", "POST", { name: "LimitSearch " + i }, 201);
  const limited = group(await req(admin, "/search?q=LimitSearch"), "customers");
  assert.equal(limited.count, 9);
  assert.equal(limited.items.length, 6);
  const salesUser = db
    .prepare("SELECT id FROM users WHERE email='selin@celmak.com'")
    .get();
  await req(admin, `/admin/users/${salesUser.id}/permissions`, "PUT", {
    permissions: ["SECURITY"],
  });
  assert.deepEqual((await req(sales, "/search?q=LimitSearch")).groups, []);
  await req(sales, "/workspace", "GET", undefined, 403);
  const shippingUser = db
    .prepare("SELECT id FROM users WHERE email='ali@celmak.com'")
    .get();
  await req(admin, `/admin/users/${shippingUser.id}/permissions`, "PUT", {
    permissions: ["INSTRUMENTS", "SECURITY"],
  });
  assert.ok(
    !group(await req(shipping, "/search?q=LimitSearch"), "instruments"),
    "module grant must not bypass instrument role restrictions",
  );
  assert.ok(!group(await req(shipping, "/workspace"), "instruments"));
  console.log(
    "PASS: global search Turkish matching, bounded results, literal wildcards, archived access, role restrictions and real/test scopes; work center assigned tasks, date horizons and shipment planning.",
  );
  const source = {
    sale: {
      customerId: 12,
      orderKind: "MACHINE",
      currency: "USD",
      exchangeRate: 30,
      formName: "Old Name",
      advanceAmount: 10,
      downPayment: 20,
      status: "APPROVED",
      id: 99,
    },
    items: [{ productId: 4, quantity: 2, lineTotal: 240, vatRate: 20 }],
    shipments: [{ id: 1 }],
    schedule: [{ paidAmount: 20 }],
  };
  const copy = prepareOrderCopy(source, [12], today, [
    { currency: "USD", rate: 35 },
  ]);
  assert.equal(copy.customerId, 12);
  assert.equal(copy.exchangeRate, 35);
  assert.equal(copy.formName, "");
  assert.equal(copy.downPayment, 0);
  assert.equal(copy.advanceAmount, 0);
  assert.equal(copy.orderDate, today);
  assert.equal(copy.lines[0].unitPrice, 120);
  assert.ok(!("schedule" in copy));
  assert.ok(!("shipments" in copy));
  assert.ok(!("id" in copy));
  assert.equal(prepareOrderCopy(source, [], today, []).customerId, 0);
  assert.deepEqual(readSavedViews("{broken"), []);
  assert.deepEqual(
    readSavedViews('[null,{}, {"name":"Mine","query":"ara=test"}]'),
    [{ name: "Mine", query: "ara=test" }],
  );
  assert.equal(
    filterQuery(new URLSearchParams("sayfa=5&page=2&ara=test&scope=TEST")),
    "ara=test&scope=TEST",
  );
  console.log(
    "PASS: copying prepares gross product prices and current FX without approvals, collections, advances or shipments; inactive customers require reselection; saved views reject malformed data and reset pagination.",
  );
} finally {
  db.close();
}
