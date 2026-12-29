import type { ExportPayload } from "./exportTypes";
export const round = (v: number) =>
  Math.round((v + Number.EPSILON) * 100) / 100;
export function documentTotals(p: ExportPayload) {
  const complete = p.items.every(
    (r) => r.quantity !== null && r.unitPrice !== null,
  );
  const subtotal = round(
    p.items.reduce(
      (sum, r) => sum + round((r.quantity || 0) * (r.unitPrice || 0)),
      0,
    ),
  );
  const quantities: Record<string, number> = {};
  for (const r of p.items)
    if (r.quantity !== null)
      quantities[r.unit] = (quantities[r.unit] || 0) + r.quantity;
  const net = p.items.every((r) => r.netKg !== null && r.quantity !== null)
    ? p.items.reduce((s, r) => s + r.netKg! * r.quantity!, 0)
    : null;
  const packageNet = p.packages.length && p.packages.every(g=>g.netKg!=null) ? p.packages.reduce((sum,g)=>sum+g.netKg!,0) : null;
  const gross =
    p.packages.length && p.packages.every((g) => g.grossKg !== null)
      ? p.packages.reduce((s, g) => s + g.grossKg!, 0)
      : null;
  const caps =
    p.packages.length && p.packages.every((g) => g.count !== null)
      ? p.packages.reduce((s, g) => s + g.count!, 0)
      : null;
  return {
    complete,
    subtotal,
    grandTotal: round(subtotal + p.freight + p.insurance - p.discount),
    quantities,
    netKg: net,
    packageNetKg: packageNet,
    grossKg: gross,
    packageCount: caps,
  };
}
