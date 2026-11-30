import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalFetch } from "./in-process-api.mjs";
import {
  sortOrders,
  readOrderSort,
  orderSortOptions,
  orderDateRange,
  orderSortSql,
} from "../src/orderSorting.ts";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "celmak-order-sorting-"));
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
try {
  const admin = await login("mehmet@celmak.com"),
    sales = await login("selin@celmak.com");
  const customer = await req(
    admin,
    "/customers",
    "POST",
    { name: "Sorting customer", riskLimit: 10000 },
    201,
  );
  const product = await req(
    admin,
    "/products/parts",
    "POST",
    {
      code: "SORT-1",
      name: "Sorting part",
      partCategory: "STANDARD",
      unit: "Adet",
      unitPrice: 10,
      vatRate: 0,
      stockQuantity: 100,
    },
    201,
  );
  const dates = [
    "2026-11-25",
    "2026-11-12",
    "2026-11-23",
    "2026-11-11",
    "2026-11-23",
    "2026-01-01",
    "2026-11-30",
    "2026-02-28",
    "2026-11-29",
  ];
  const created = [];
  for (let i = 0; i < dates.length; i++) {
    const currency = i === 1 ? "USD" : "TRY",
      rate = currency === "USD" ? 35 : 1,
      amount = i === 1 ? 10 : 100 + i;
    const sale = await req(
      sales,
      "/sales",
      "POST",
      {
        customerId: customer.id,
        formName: "Order signer",
        orderKind: "SPARE_PART",
        paymentMethod: "TERM",
        paymentTermDays: 30,
        downPayment: 0,
        currency,
        exchangeRate: rate,
        approvalAssigneeId: 2,
        orderDate: dates[i],
        items: [
          { productId: product.id, quantity: 1, unitPrice: amount, vatRate: 0 },
        ],
        paymentSchedule: [{ dueDate: "2026-12-31", amount }],
      },
      201,
    );
    created.push({
      ...sale,
      id: sale.id,
      orderDate: dates[i],
      createdAt: "2026-11-30 12:00:00",
      grandTotal: amount,
      exchangeRate: rate,
    });
  }
  const snapshot = structuredClone(created);
  for (const [sort] of orderSortOptions) {
    const expected = sortOrders(created, sort).map((s) => s.id);
    const api = (await req(admin, "/sales?sort=" + sort)).map((s) => s.id);
    assert.deepEqual(api, expected, sort + " API order");
    const dashboard = (await req(admin, "/dashboard?sort=" + sort)).recent.map(
      (s) => s.id,
    );
    assert.deepEqual(
      dashboard,
      expected.slice(0, 6),
      sort + " must sort before selecting six records",
    );
  }
  assert.deepEqual(
    created,
    snapshot,
    "sorting must not mutate the source list",
  );
  const defaultIds = (await req(admin, "/sales")).map((s) => s.id);
  assert.deepEqual(
    defaultIds,
    sortOrders(created, "DATE_DESC").map((s) => s.id),
  );
  assert.equal(defaultIds[0], created[6].id);
  assert.equal(
    (await req(admin, "/dashboard?sort=DATE_ASC")).recent[0].id,
    created[5].id,
  );
  assert.equal(
    sortOrders(created, "AMOUNT_DESC")[0].currency,
    "USD",
    "compare TL values, not raw currency amounts",
  );
  for (const sort of ["DATE_ASC", "DATE_DESC"]) {
    const tied = sortOrders(created, sort).filter(
      (s) => s.orderDate === "2026-11-23",
    );
    assert.deepEqual(
      tied.map((s) => s.id),
      [created[4].id, created[2].id],
    );
  }
  assert.equal(readOrderSort("bad"), "DATE_DESC");
  assert.equal(
    orderSortSql("s.id; DROP TABLE sales"),
    "COALESCE(s.order_date,date(s.created_at)) DESC,s.id DESC",
  );
  assert.deepEqual(
    (
      await req(
        admin,
        "/sales?sort=" + encodeURIComponent("bad;DROP TABLE sales"),
      )
    ).map((s) => s.id),
    defaultIds,
  );
  assert.deepEqual(
    (await req(admin, `/customers/${customer.id}`)).sales.map((s) => s.id),
    defaultIds,
  );
  await req(admin, `/customers/${customer.id}/test-status`, "PUT", {
    isTest: true,
  });
  assert.equal((await req(admin, "/dashboard")).recent.length, 0);
  assert.deepEqual(
    (await req(admin, "/dashboard?scope=TEST&sort=DATE_ASC")).recent.map(
      (s) => s.id,
    ),
    sortOrders(created, "DATE_ASC")
      .slice(0, 6)
      .map((s) => s.id),
  );
  const fallback = [
    { ...created[0], orderDate: undefined, createdAt: "2026-01-01 10:00:00" },
    created[1],
  ];
  assert.equal(sortOrders(fallback, "DATE_ASC")[0].id, created[0].id);
  assert.deepEqual(orderDateRange("MONTH", "2026-11-30"), {
    from: "2026-11-01",
    to: "2026-11-30",
  });
  assert.deepEqual(orderDateRange("YEAR", "2026-11-30"), {
    from: "2026-01-01",
    to: "2026-11-30",
  });
  assert.deepEqual(orderDateRange("LAST_30", "2024-03-01"), {
    from: "2024-02-01",
    to: "2024-03-01",
  });
  console.log(
    "PASS: six order sorting modes, date/ID ties, mixed currencies, SQL/client parity, correct dashboard limit, customer history, real/test scopes, immutable input and quick period ranges.",
  );
} finally {
  db.close();
}
