/** One destination per record, with the same permission rules on every screen. */
export function recordLink(
  kind: string,
  id: unknown,
  permissions: readonly string[],
): string | null {
  const key = Number(id);
  if (!Number.isSafeInteger(key) || key <= 0) return null;
  const can = (p: string) => permissions.includes(p);
  switch (kind) {
    case "sale":
      return can("SALES")
        ? `/satislar/${key}`
        : can("APPROVALS")
          ? `/onaylar/siparis/${key}`
          : null;
    case "customer":
      return can("CUSTOMERS") ? `/musteriler/${key}` : null;
    case "shipment":
      return can("SHIPMENTS") ? `/sevkiyatlar?kayit=${key}` : null;
    case "instrument":
      return can("INSTRUMENTS")
        ? `/kiymetli-evrak?filtre=ALL&kayit=${key}`
        : null;
    case "product":
      return can("SALES") ? `/urunler/${key}` : null;
    default:
      return null;
  }
}

export function reportOrdersLink(input: {
  from: string;
  to: string;
  includePending: boolean;
  customerId?: number;
  productId?: number;
  productGroup?: string;
}) {
  const params = new URLSearchParams({
    baslangic: input.from,
    bitis: input.to,
    durum: input.includePending ? "REPORT_TOTAL" : "APPROVED_TOTAL",
    orderKind: "MACHINE",
  });
  if (input.customerId) params.set("customerId", String(input.customerId));
  if (input.productId) params.set("productId", String(input.productId));
  if (input.productGroup) params.set("productGroup", input.productGroup);
  return "/satislar?" + params.toString();
}
