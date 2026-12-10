import {
  canCreateOrder,
  canCreateShipment,
  canOpenModule,
} from "../src/userAccess.ts";
import { instrumentGroupKey } from "../src/instrumentFinder.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { businessToday, addBusinessDays } from "../src/businessDate.ts";
import {
  matchesInstrumentCustomer,
  updateInstrumentFinder,
} from "../src/instrumentFinder.ts";
import {
  parseTcmbRates,
  latestExchangeRates,
} from "../server/exchangeRates.ts";
import { createLocalFetch } from "./in-process-api.mjs";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "celmak-handover-"));
process.env.CELMAK_IN_PROCESS_TEST = "true";
const { app } = await import("../server/index.ts");
const { db } = await import("../server/database.ts");
const localFetch = createLocalFetch(app);
async function req(path, method = "GET", body, status = 200, user = 2) {
  const response = await localFetch("http://local/api" + path, {
    method,
    headers: { "content-type": "application/json", "x-user-id": String(user) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  assert.equal(response.status, status, `${path}: ${JSON.stringify(result)}`);
  return result;
}
const originalFetch = globalThis.fetch;
const xml = (date = "11/27/2026", eur = "40.0000") =>
  `<Tarih_Date Date="${date}" Tarih="27.11.2026"><Currency CurrencyCode="USD"><Unit>1</Unit><ForexSelling>35.0000</ForexSelling></Currency><Currency CurrencyCode="EUR"><Unit>1</Unit><ForexSelling>${eur}</ForexSelling></Currency></Tarih_Date>`;
try {
  assert.equal((await req("/customers/1/account-history")).transactions[0].target,"/avanslar?customerId=1");
  assert.equal(
    canCreateOrder({ role: "ACCOUNTING", permissions: ["SALES"] }),
    false,
  );
  assert.equal(canCreateOrder({ role: "SALES", permissions: [] }), false);
  assert.equal(canCreateOrder({ role: "SALES", permissions: ["SALES"] }), true);
  assert.equal(
    canCreateShipment({ role: "AUDITOR", permissions: ["SHIPMENTS"] }),
    false,
  );
  assert.equal(
    canCreateShipment({ role: "SHIPPING", permissions: ["SHIPMENTS"] }),
    true,
  );
  assert.equal(
    canOpenModule({ role: "AUDITOR", permissions: ["APPROVALS"] }, "SALES"),
    false,
  );
  assert.equal(canCreateOrder({ role: "ADMIN" }), true);
  assert.notEqual(
    instrumentGroupKey({ customerName: "Aynı firma", customerId: 11 }),
    instrumentGroupKey({ customerName: "Aynı firma", customerId: 12 }),
  );
  assert.equal(
    instrumentGroupKey({
      customerName: "A",
      customerId: 1,
      saleId: 9,
      saleNumber: "SAT-2026-9",
    }),
    instrumentGroupKey({
      customerName: "A değişti",
      customerId: 1,
      saleId: 9,
      saleNumber: "SAT-2026-9",
    }),
  );
  assert.equal(
    addBusinessDays(businessToday(new Date("2026-12-31T21:30:00Z")), 30),
    "2027-01-31",
  );
  assert.equal(addBusinessDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addBusinessDays("2026-03-01", -1), "2026-02-28");
  assert.throws(() => addBusinessDays("2026-02-30", 1));
  const parsed = parseTcmbRates(xml(), "2026-11-29");
  assert.equal(parsed.rateDate, "2026-11-27");
  assert.equal(parsed.rates[0].rate, 35);
  assert.equal(
    parseTcmbRates(
      xml().replace("<Unit>1</Unit>", "<Unit>100</Unit>"),
      "2026-11-29",
    ).rates[0].rate,
    0.35,
  );
  for (const bad of [
    xml("02/30/2026"),
    xml("01/01/2099"),
    xml("11/27/2026", "0"),
    xml("11/27/2026", "bad"),
    xml().replace('Date="11/27/2026"', ""),
  ])
    assert.throws(() => parseTcmbRates(bad, "2026-11-29"));
  let fetchSignal;
  globalThis.fetch = async (_url, options) => {
    fetchSignal = options.signal;
    return new Response(xml(), { headers: { "content-type": "text/xml" } });
  };
  const rates = await req("/exchange-rates/tcmb", "POST");
  assert.equal(rates.rateDate, "2026-11-27");
  assert.ok(fetchSignal instanceof AbortSignal);
  assert.match(rates.message, /27.11.2026/);
  const countBefore = db
    .prepare("SELECT COUNT(*) n FROM exchange_rates")
    .get().n;
  globalThis.fetch = async () => new Response(xml("11/28/2026", "invalid"));
  await req("/exchange-rates/tcmb", "POST", undefined, 503);
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM exchange_rates").get().n,
    countBefore,
    "A malformed second currency must not save the first one",
  );
  db.prepare(
    "INSERT INTO exchange_rates(currency,rate_date,rate,source) VALUES('USD','2026-11-26',34,'TEST')",
  ).run();
  assert.equal(
    latestExchangeRates(db).find((r) => r.currency === "USD").rateDate,
    "2026-11-27",
    "A late insert of an older rate must not become the latest rate",
  );
  const customer = await req(
    "/customers",
    "POST",
    { name: "Handover cheque customer", riskLimit: 10000 },
    201,
  );
  const base = {
    customerId: customer.id,
    amount: 10,
    currency: "TRY",
    exchangeRate: 1,
    issuer: "IĞDIR TARIM",
    bankName: "İŞ BANKASI",
    serialNumber: "AB 123",
    issueDate: "2026-11-20",
    dueDate: "2026-12-20",
  };
  const first = await req("/instruments/intake", "POST", base, 201);
  const before = (await req(`/customers/${customer.id}/ledger`)).customer
    .balance;
  await req(
    "/instruments/intake",
    "POST",
    {
      ...base,
      issuer: "ığdır  tarım",
      bankName: "iş   bankası",
      serialNumber: "ab123",
    },
    400,
  );
  assert.equal(
    (await req(`/customers/${customer.id}/ledger`)).customer.balance,
    before,
  );
  const other = await req(
    "/instruments/intake",
    "POST",
    { ...base, serialNumber: "OTHER" },
    201,
  );
  await req(
    `/instruments/${other.id}`,
    "PUT",
    {
      issuer: "ığdır tarım",
      bankName: "iş bankası",
      serialNumber: "ab123",
      issueDate: "2026-11-20",
    },
    409,
  );
  await req(`/instruments/${first.id}`, "PUT", {
    issuer: "ığdır tarım",
    bankName: "iş bankası",
    serialNumber: "ab123",
    issueDate: "2026-11-20",
  });
  // This account may read picker options needed by Instruments, but not customer details or ledgers.
  db.prepare("UPDATE users SET permissions_configured=1 WHERE id=3").run();
  db.prepare("DELETE FROM user_permissions WHERE user_id=3").run();
  db.prepare(
    "INSERT INTO user_permissions(user_id,permission,granted_by) VALUES(3,'INSTRUMENTS',2)",
  ).run();
  await req("/instruments", "GET", undefined, 200, 3);
  await req("/customers", "GET", undefined, 200, 3);
  await req("/configuration", "GET", undefined, 200, 3);
  await req(`/customers/${customer.id}`, "GET", undefined, 403, 3);
  await req(`/customers/${customer.id}/ledger`, "GET", undefined, 403, 3);
  const sameName = [
    { customerId: 11, customerName: "Aynı firma" },
    { customerId: 12, customerName: "Aynı firma" },
  ];
  assert.deepEqual(
    sameName
      .filter((r) =>
        matchesInstrumentCustomer(r, new URLSearchParams("cariId=12")),
      )
      .map((r) => r.customerId),
    [12],
  );
  assert.equal(
    sameName.filter((r) =>
      matchesInstrumentCustomer(r, new URLSearchParams("cari=Aynı firma")),
    ).length,
    2,
  );
  assert.equal(
    updateInstrumentFinder(
      new URLSearchParams("cari=Eski&kayit=4"),
      "cariId",
      "12",
    ).toString(),
    "cariId=12",
  );
  const product = await req(
    "/products/parts",
    "POST",
    {
      code: "HANDOVER-1",
      name: "Handover part",
      partCategory: "STANDARD",
      unit: "Adet",
      unitPrice: 10,
      vatRate: 0,
      stockQuantity: 100,
    },
    201,
  );
  const ordersBefore = db.prepare("SELECT COUNT(*) n FROM sales").get().n;
  await req(
    "/sales",
    "POST",
    {
      customerId: customer.id,
      formName: "Form signer",
      orderKind: "SPARE_PART",
      paymentMethod: "TERM",
      paymentTermDays: 30,
      currency: "USD",
      exchangeRate: 1e308,
      approvalAssigneeId: 2,
      items: [
        { productId: product.id, quantity: 1, unitPrice: 10, vatRate: 0 },
      ],
      paymentSchedule: [{ dueDate: "2026-12-31", amount: 10 }],
    },
    400,
    1,
  );
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM sales").get().n,
    ordersBefore,
    "Invalid converted totals must not leave an unapprovable draft",
  );

  const legacy = await req(
    "/customers",
    "POST",
    { name: "Legacy untagged debtor", riskLimit: 10000 },
    201,
  );
  await req(
    "/customers/opening-balances",
    "POST",
    {
      date: "2026-11-20",
      rows: [
        {
          customerId: legacy.id,
          name: "Legacy untagged debtor",
          amount: 12.34,
        },
      ],
    },
    201,
  );
  db.prepare("DELETE FROM customer_tags WHERE customer_id=?").run(legacy.id);
  const unbacked = (await req("/reports/unbacked")).rows.find(
    (r) => r.id === legacy.id,
  );
  assert.equal(unbacked.balance, 12.34);
  assert.equal(unbacked.unplanned, 12.34);
  const history = await req("/customers/" + legacy.id + "/account-history");
  assert.equal(
    history.transactions[0].target,
    "/avanslar?customerId=" + legacy.id,
  );
  assert.deepEqual(
    history.transactions,
    (await req("/customers/" + legacy.id + "/ledger")).transactions,
  );
  db.prepare("UPDATE customers SET is_test=1 WHERE id=?").run(legacy.id);
  assert.equal(
    (await req("/reports/unbacked")).rows.some((r) => r.id === legacy.id),
    false,
  );
  assert.equal(
    (await req("/reports/unbacked?scope=TEST")).rows.find(
      (r) => r.id === legacy.id,
    ).balance,
    12.34,
  );
  db.prepare("UPDATE customers SET is_test=0,active=0 WHERE id=?").run(
    legacy.id,
  );
  assert.equal(
    (await req("/reports/unbacked")).rows.some((r) => r.id === legacy.id),
    false,
  );
  const supplier = await req(
    "/customers",
    "POST",
    { name: "Handover supplier", tags: ["SUPPLIER"], riskLimit: 10000 },
    201,
  );
  await req(
    "/customers/opening-balances",
    "POST",
    {
      date: "2026-11-20",
      rows: [
        { customerId: supplier.id, name: "Handover supplier", amount: 20 },
      ],
    },
    201,
  );
  assert.equal(
    (await req("/reports/unbacked")).rows.some((r) => r.id === supplier.id),
    false,
    "Supplier debt is not a customer receivable",
  );
  console.log(
    "PASS: legacy untagged receivables, supplier exclusion, archived/test isolation and account-history/ledger navigation parity.",
  );
  console.log(
    "PASS: Istanbul calendar, TCMB publication dates/validation/atomicity, dated fallbacks, Turkish duplicate cheques, restricted picker access, same-name customer filters and currency overflow rejection.",
  );
} finally {
  globalThis.fetch = originalFetch;
  db.close();
}
