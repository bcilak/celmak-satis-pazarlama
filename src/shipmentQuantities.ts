/** Quantities with different units must never be added together. */
export function shipmentQuantityTotals(items: { quantity:number;unit:string }[]) {
  const totals = new Map<string,number>();
  for (const item of items) {
    const unit = (item.unit?.trim() || "Adet").toLocaleUpperCase("tr-TR");
    totals.set(unit, (totals.get(unit) || 0) + item.quantity);
  }
  return Array.from(totals, ([unit,quantity]) => ({unit,quantity:Number(quantity.toFixed(4))}));
}
