/** Export terms are editable contractual plans, never proof of receipt. */
export const foreignConditions = {
  ADVANCE_100: "Tamamı peşin",
  ADVANCE_50: "%50 peşin / %50 yükleme öncesi",
  ADVANCE_30: "%30 peşin / %70 yükleme öncesi",
  DEFERRED: "Vadeli ödeme",
  BL_TERM: "B/L evrak tarihinden vadeli",
  DOCUMENTARY: "Evrak mukabili - bankaya ulaşma tarihinden vadeli",
  DP_SIGHT: "D/P at sight - görüldüğünde ödeme (vadesiz)",
  DA: "D/A - bankada görülme tarihinden vadeli",
  CUSTOM: "Özel ödeme planı",
} as const;
export const foreignBases = {
  FIXED: "Doğrudan ödeme tarihi",
  ORDER_CONFIRMATION: "Siparişin müşteriyle teyit tarihi",
  BEFORE_LOADING: "Yükleme öncesi - ödeme tarihi elle belirlenir",
  BL: "B/L üzerindeki evrak tarihi",
  BANK_RECEIPT: "Evrakın alıcının bankasına ulaştığı tarih",
  PRESENTATION: "Evrakın bankaya ibraz / görülme tarihi",
  ACCEPTANCE: "Kabul tarihi",
  BEFORE_DELIVERY: "Teslimat öncesi - sözleşmedeki açıklamaya göre",
} as const;
export const foreignMethods = {
  ADVANCE: "Peşin / ön ödeme",
  DEFERRED: "Vadeli ödeme - başlangıç seçilir",
  BL_TERM: "B/L evrak tarihinden vadeli",
  DOCUMENTARY: "Evrak mukabili - bankaya ulaşmasından vadeli",
  DP_SIGHT: "D/P at sight - görüldüğünde ödeme (ek vade yok)",
  DA: "D/A - evrakın bankada görüldüğü tarihten vadeli",
  OTHER: "Diğer / özel ödeme",
} as const;
export type ForeignMethod = keyof typeof foreignMethods;
export type ForeignCondition = keyof typeof foreignConditions;
export type ForeignBasis = keyof typeof foreignBases;
export type ForeignRow = {
  percent: number;
  method?: ForeignMethod;
  basis: ForeignBasis;
  days: number;
  baseDate: string;
  label: string;
};
export type ForeignTerms = {
  remainingOnly?: boolean;
  condition: ForeignCondition;
  rows: ForeignRow[];
};
export const isForeignDirectBasis = (basis: string) =>
  ["FIXED", "BEFORE_LOADING", "BEFORE_DELIVERY"].includes(basis);
export const isForeignEventBasis = (basis: string) =>
  [
    "BL",
    "BANK_RECEIPT",
    "PRESENTATION",
    "ACCEPTANCE",
    "ORDER_CONFIRMATION",
  ].includes(basis);
export function foreignMethodOf(
  row: ForeignRow,
  condition: ForeignCondition = "CUSTOM",
): ForeignMethod {
  return (
    row.method ||
    ((condition.startsWith("ADVANCE")
      ? "ADVANCE"
      : condition === "CUSTOM"
        ? "OTHER"
        : condition) as ForeignMethod)
  );
}
export function foreignMethodRule(
  method: ForeignMethod,
): { basis: ForeignBasis; days?: number } | null {
  return method === "DP_SIGHT"
    ? { basis: "PRESENTATION", days: 0 }
    : method === "DA"
      ? { basis: "PRESENTATION" }
      : method === "DOCUMENTARY"
        ? { basis: "BANK_RECEIPT" }
        : method === "BL_TERM"
          ? { basis: "BL" }
          : null;
}
export function foreignRowIssues(
  row: ForeignRow,
  condition: ForeignCondition = "CUSTOM",
): string[] {
  const method = foreignMethodOf(row, condition),
    rule = foreignMethodRule(method),
    issues: string[] = [];
  if (rule && row.basis !== rule.basis)
    issues.push(
      method === "DP_SIGHT"
        ? "D/P at sight için görülme/ibraz tarihi esas alınmalı."
        : method === "DA"
          ? "D/A için evrakın alıcının bankasında görüldüğü/ibraz edildiği tarih esas alınmalı; bankaya ulaşma veya kabul tarihi otomatik kullanılmaz."
          : method === "DOCUMENTARY"
            ? "Evrak mukabili için evrakın alıcının bankasına ulaştığı tarih esas alınmalı."
            : "B/L vadeli ödeme için B/L üzerindeki evrak tarihi esas alınmalı.",
    );
  if (method === "DP_SIGHT" && row.days !== 0)
    issues.push(
      "D/P at sight vadesizdir; 30/60/90 gibi ek gün verilemez. Vadeli evrak mukabili veya B/L vadeli yöntemini seçin.",
    );
  if (/\bB\s*\/?\s*L\b/i.test(row.label) && row.basis !== "BL")
    issues.push(
      "Açıklamasında B/L geçen ödeme, B/L üzerindeki evrak tarihini esas almalı.",
    );
  if (
    /\bD\s*\/?\s*P\s*(?:at\s*)?sight\b/i.test(row.label) &&
    (method !== "DP_SIGHT" || row.basis !== "PRESENTATION" || row.days !== 0)
  )
    issues.push(
      "Açıklamadaki D/P at sight ile seçilen ödeme yöntemi/vade uyumlu olmalı.",
    );
  return issues;
}
export function foreignMethodChange(
  row: ForeignRow,
  method: ForeignMethod,
): ForeignRow {
  const rule = foreignMethodRule(method);
  const defaults: Record<ForeignMethod, string> = {
    ADVANCE: "Advance payment",
    DEFERRED: "Payment",
    BL_TERM: "Payment",
    DOCUMENTARY: "Documentary collection",
    DP_SIGHT: "Documents against payment (D/P at sight)",
    DA: "Documents against acceptance (D/A)",
    OTHER: "Payment",
  };
  const canonical = new Set([
    ...Object.values(defaults),
    "Documents against payment",
    "Documents against acceptance",
  ]);
  return {
    ...row,
    method,
    label: canonical.has(row.label) ? defaults[method] : row.label,
    basis: rule?.basis || row.basis,
    days: rule?.days ?? row.days,
    baseDate: rule && row.basis !== rule.basis ? "" : row.baseDate,
  };
}
export const defaultForeignTerms = (): ForeignTerms => ({
  condition: "ADVANCE_100",
  rows: [
    {
      percent: 100,
      basis: "FIXED",
      days: 0,
      baseDate: "",
      label: "Advance payment",
    },
  ],
});
export function foreignTemplate(condition: ForeignCondition): ForeignTerms {
  const row = (
    percent: number,
    basis: ForeignBasis,
    label: string,
  ): ForeignRow => ({
    percent,
    basis,
    method: foreignMethodOf(
      { percent, basis, days: 0, baseDate: "", label },
      condition,
    ),
    days: 0,
    baseDate: "",
    label,
  });
  const result: ForeignTerms = {
    condition,
    rows:
      condition === "ADVANCE_50"
        ? [
            row(50, "ORDER_CONFIRMATION", "Advance payment"),
            row(50, "BEFORE_LOADING", "Balance"),
          ]
        : condition === "ADVANCE_30"
          ? [
              row(30, "ORDER_CONFIRMATION", "Advance payment"),
              row(70, "BEFORE_LOADING", "Balance"),
            ]
          : [
              row(
                100,
                condition === "BL_TERM"
                  ? "BL"
                  : condition === "DOCUMENTARY"
                    ? "BANK_RECEIPT"
                    : condition === "DP_SIGHT"
                      ? "PRESENTATION"
                      : condition === "DA"
                        ? "PRESENTATION"
                        : "FIXED",
                condition === "ADVANCE_100"
                  ? "Advance payment"
                  : condition === "DOCUMENTARY"
                    ? "Documentary collection"
                    : condition === "DP_SIGHT"
                      ? "Documents against payment (D/P at sight)"
                      : condition === "DA"
                        ? "Documents against acceptance (D/A)"
                        : "Payment",
              ),
            ],
  };
  if (["DA", "BL_TERM", "DOCUMENTARY"].includes(condition))
    result.rows[0].days = 30;
  return result;
}
/** Two-stage plans keep their total at 100%; plans with more stages remain explicitly editable. */
export function foreignPercent(
  terms: ForeignTerms,
  index: number,
  percent: number,
): ForeignTerms {
  const rows = terms.rows.map((r, i) => (i === index ? { ...r, percent } : r));
  if (
    rows.length === 2 &&
    Number.isFinite(percent) &&
    percent >= 0 &&
    percent <= 100
  )
    rows[1 - index] = {
      ...rows[1 - index],
      percent: Math.round((100 - percent) * 10000) / 10000,
    };
  return { ...terms, rows };
}
export function foreignDueDate(row: ForeignRow): string {
  if (!row.baseDate) return "";
  const date = new Date(row.baseDate + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + row.days);
  return date.toISOString().slice(0, 10);
}
export function foreignAmounts(
  terms: ForeignTerms,
  total: number,
  advance = 0,
) {
  let allocated = 0,
    percentTotal = 0,
    credit = Math.round(advance * 100);
  const cents = Math.round(total * 100);
  return terms.rows.map((row, i) => {
    percentTotal += row.percent;
    const next =
      i === terms.rows.length - 1
        ? cents
        : Math.min(cents, Math.round((cents * percentTotal) / 100));
    const gross = next - allocated;
    allocated = next;
    const applied = Math.min(credit, gross);
    credit -= applied;
    return {
      ...row,
      amount: (gross - applied) / 100,
      appliedAdvance: applied / 100,
      dueDate: foreignDueDate(row),
    };
  });
}
export function foreignRowEnglish(
  row: ForeignRow,
  condition: ForeignCondition = "CUSTOM",
): string {
  const method = foreignMethodOf(row, condition);
  const timing =
    row.basis === "BL"
      ? row.days
        ? `, ${row.days} days after B/L date`
        : ", on B/L date"
      : row.basis === "BANK_RECEIPT"
        ? row.days
          ? `, ${row.days} days after receipt of documents by the buyer’s bank`
          : ", upon receipt of documents by the buyer’s bank"
        : row.basis === "PRESENTATION"
          ? row.days
            ? method === "DA"
              ? `, ${row.days} days after sight of documents at the buyer’s bank`
              : `, ${row.days} days after presentation`
            : method === "DA"
              ? ", upon sight of documents at the buyer’s bank"
              : ", payable upon presentation"
          : row.basis === "ACCEPTANCE"
            ? row.days
              ? `, ${row.days} days after acceptance`
              : ", upon acceptance"
            : row.basis === "ORDER_CONFIRMATION"
              ? row.days
                ? `, ${row.days} days after order confirmation`
                : /order confirmation/i.test(row.label)
                  ? ""
                  : ", upon order confirmation"
              : row.basis === "BEFORE_LOADING"
                ? /before loading/i.test(row.label)
                  ? ""
                  : ", before loading of the goods"
                : row.basis === "BEFORE_DELIVERY"
                  ? /before delivery/i.test(row.label)
                    ? ""
                    : ", before delivery of the goods"
                  : row.baseDate
                    ? `, payable on ${row.baseDate}`
                    : "";
  const label =
    method === "DP_SIGHT" &&
    foreignRowIssues(row, condition).length === 0 &&
    !/D\s*\/\s*P.*sight/i.test(row.label)
      ? `D/P at sight - ${row.label}`
      : row.label;
  return `${row.percent}% ${label}${timing}`;
}
export function foreignTermsEnglish(terms: ForeignTerms): string {
  return (
    (terms.remainingOnly ? "Remaining unpaid payment plan: " : "") +
    terms.rows.map((row) => foreignRowEnglish(row, terms.condition)).join("; ")
  );
}
export function foreignPaymentLabel(
  terms: string | null | undefined,
  fallback: string,
): string {
  if (!terms) return fallback;
  const value = JSON.parse(terms) as ForeignTerms;
  return (
    value.rows
      .map(
        (r) =>
          `%${r.percent} ${foreignBases[r.basis]}${r.days ? " + " + r.days + " gün" : ""}`,
      )
      .join(" / ") || fallback
  );
}
