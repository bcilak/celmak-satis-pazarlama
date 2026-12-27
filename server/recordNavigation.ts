import { db } from "./database.ts";
import { recordLink } from "../src/recordLinks.ts";

export function auditRecordLink(
  kind: string,
  id: unknown,
  permissions: readonly string[],
): string | null {
  if(kind==='company'&&permissions.includes('SALES')&&['CELMAK','CELPA'].includes(String(id)))return `/ihracat-ayarlar?company=${id}`;
  if(['export_file','export_document','quote'].includes(kind)&&permissions.includes('SALES')){
    const key=Number(id);if(!Number.isSafeInteger(key)||key<=0)return null;
    const table=kind==='export_file'?'export_files':kind==='export_document'?'export_documents':'quotes';
    const row=db.prepare(`SELECT company FROM ${table} WHERE id=?`).get(key);
    return row?`/${kind==='export_file'?'ihracat-dosyalari':kind==='export_document'?'ihracat-belgeleri':'teklifler'}/${key}?company=${row.company}`:null;
  }
  const key = Number(id);
  if (!Number.isSafeInteger(key) || key <= 0) return null;
  if(kind==='opening')kind='opening_balance';
  if (["down_payment", "cash_sale", "card_sale"].includes(kind)) kind = "sale";
  if (kind === "receipt_reversal") kind = "receipt";
  if (["instrument_received", "fx_instrument"].includes(kind))
    kind = "instrument";
  if (kind === "opening_balance" && permissions.includes("RECEIPTS"))
    return db.prepare("SELECT id FROM customers WHERE id=?").get(key)
      ? `/avanslar?customerId=${key}`
      : null;
  const relatedTables: Record<
    string,
    { table: string; column: string; kind: string }
  > = {
    sale_amendment: {
      table: "sale_amendments",
      column: "sale_id",
      kind: "sale",
    },
    sale_return: { table: "sale_returns", column: "sale_id", kind: "sale" },
    instrument_movement: {
      table: "instrument_movements",
      column: "instrument_id",
      kind: "instrument",
    },
    check_advance: {
      table: "check_advances",
      column: "customer_id",
      kind: "customer",
    },
    opening_balance_adjustment: {
      table: "opening_balance_adjustments",
      column: "customer_id",
      kind: "customer",
    },
    advance_adjustment: {
      table: "advance_balance_adjustments",
      column: "customer_id",
      kind: "customer",
    },
  };
  const related = relatedTables[kind];
  if (related) {
    const row = db
      .prepare(`SELECT ${related.column} id FROM ${related.table} WHERE id=?`)
      .get(key);
    if (row && related.kind === "customer" && permissions.includes("RECEIPTS"))
      return `/avanslar?customerId=${row.id}`;
    return row ? recordLink(related.kind, row.id, permissions) : null;
  }
  if (kind === "approval") {
    const approval = db
      .prepare(
        "SELECT entity_id FROM approvals WHERE id=? AND entity_type='SALE'",
      )
      .get(key);
    return approval
      ? recordLink("sale", approval.entity_id, permissions)
      : null;
  }
  if (kind === "receipt" && permissions.includes("RECEIPTS")) {
    const receipt = db
      .prepare("SELECT customer_id FROM receipts WHERE id=?")
      .get(key);
    return receipt
      ? `/tahsilatlar?customerId=${receipt.customer_id}&receiptId=${key}#tahsilat-${key}`
      : null;
  }
  const tables: Record<string, string> = {
    sale: "sales",
    customer: "customers",
    shipment: "shipments",
    instrument: "negotiable_instruments",
    product: "products",
  };
  const table = tables[kind];
  return table && db.prepare(`SELECT id FROM ${table} WHERE id=?`).get(key)
    ? recordLink(kind, key, permissions)
    : null;
}
