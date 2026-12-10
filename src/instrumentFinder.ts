export function instrumentScope(params: URLSearchParams): string {
  return (
    params.get("filtre") ||
    (params.get("ara") || params.get("siparis") ? "ALL" : "ACTION")
  );
}
export function updateInstrumentFinder(
  params: URLSearchParams,
  name: string,
  value: string,
): URLSearchParams {
  const next = new URLSearchParams(params);
  if (name !== "kayit") next.delete("kayit");
  if (value) next.set(name, value);
  else next.delete(name);
  if (name === "ara") next.delete("siparis");
  if (name === "cariId") next.delete("cari");
  return next;
}

export function matchesInstrumentCustomer(
  item: { customerId?: number; customerName: string },
  params: URLSearchParams,
) {
  const id = params.get("cariId");
  if (id)
    return (
      Number.isSafeInteger(Number(id)) &&
      Number(id) > 0 &&
      item.customerId === Number(id)
    );
  const name = params.get("cari");
  return !name || item.customerName === name;
}

export function instrumentGroupKey(item: {
  legacy?: number;
  saleId?: number | null;
  saleNumber?: string;
  customerId?: number;
  customerName: string;
}) {
  if (item.saleId) return `sale-${item.saleId}`;
  if (item.saleNumber) return `sale-number-${item.saleNumber}`;
  const customerKey=item.customerId ? `customer-${item.customerId}` : `customer-name-${item.customerName}`;
  return item.legacy ? `legacy-${customerKey}` : customerKey;
}
