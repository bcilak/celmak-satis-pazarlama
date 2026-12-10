/**
 * Tedarikçiye ciro etkisi (TL): carinin bakiyesi eksi ise bizim ona borcumuzdur.
 * Ciro tutarı önce bu borcu kapatır; artan kısım tedarikçide avansımız olarak kalır.
 */
export function endorsementImpact(supplierBalance: number, settlementTry: number) {
  const openDebt = Number(Math.max(0, -supplierBalance).toFixed(2));
  const amount = Number(Math.max(0, settlementTry).toFixed(2));
  const closes = Number(Math.min(openDebt, amount).toFixed(2));
  const excess = Number(Math.max(0, amount - openDebt).toFixed(2));
  return { openDebt, closes, excess, balanceAfter: Number((supplierBalance + amount).toFixed(2)) };
}

/** Tedarikçi seçiminde gösterilen kısa bakiye özeti. */
export function supplierBalanceText(balance: number, format: (value: number) => string) {
  if (balance < -0.005) return `${format(-balance)} borcumuz var`;
  if (balance > 0.005) return `borç yok · ${format(balance)} avansımız var`;
  return "borç yok";
}
