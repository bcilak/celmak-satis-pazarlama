export function parseOpeningAmount(raw: string): number | null | "invalid" {
  const value = raw.replace(/\s+/g, " ").trim();
  if (!value) return null;
  let amount: number;
  if (/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(value)) amount = Number(value);
  else if (/^-?[\d.]+(,\d+)?$/.test(value)) amount = Number(value.replace(/\./g, "").replace(",", "."));
  else return "invalid";
  return Number.isFinite(amount) ? amount : "invalid";
}

export function isZeroOpeningBalance(amount: number): boolean {
  return Number(amount.toFixed(2)) === 0;
}
