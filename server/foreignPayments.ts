import { businessToday } from "../src/businessDate.ts";
import { z } from "zod";
import {
  foreignAmounts,
  foreignTermsEnglish,
  foreignRowIssues,
  isForeignDirectBasis,
  isForeignEventBasis,
  type ForeignTerms,
} from "../src/foreignPayments.ts";
export const foreignTermsSchema = z
  .object({
    remainingOnly: z.boolean().optional(),
    condition: z.enum([
      "ADVANCE_100",
      "ADVANCE_50",
      "ADVANCE_30",
      "DEFERRED",
      "BL_TERM",
      "DOCUMENTARY",
      "DP_SIGHT",
      "DA",
      "CUSTOM",
    ]),
    rows: z
      .array(
        z.object({
          method: z
            .enum([
              "ADVANCE",
              "DEFERRED",
              "BL_TERM",
              "DOCUMENTARY",
              "DP_SIGHT",
              "DA",
              "OTHER",
            ])
            .optional(),
          percent: z.number().finite().positive().max(100),
          basis: z.enum([
            "FIXED",
            "BL",
            "BANK_RECEIPT",
            "PRESENTATION",
            "ACCEPTANCE",
            "BEFORE_DELIVERY",
            "BEFORE_LOADING",
            "ORDER_CONFIRMATION",
          ]),
          days: z.number().int().min(0).max(365),
          baseDate: z.union([z.literal(""), z.string().date()]),
          label: z.string().trim().min(1).max(160),
        }),
      )
      .min(1)
      .max(24),
  })
  .superRefine((terms, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (Math.abs(terms.rows.reduce((s, r) => s + r.percent, 0) - 100) > 0.00001)
      fail("Ödeme yüzdeleri toplamı %100 olmalı.");
    for (const row of terms.rows) {
      for (const issue of foreignRowIssues(row, terms.condition)) fail(issue);
      if (isForeignDirectBasis(row.basis) && row.days !== 0)
        fail("Doğrudan ödeme tarihinde gün farkı kullanılamaz.");
      if (
        row.baseDate &&
        isForeignEventBasis(row.basis) &&
        row.baseDate > businessToday()
      )
        fail("Gerçekleşen başlangıç tarihi gelecekte olamaz.");
      if (row.baseDate && row.baseDate < "2000-01-01")
        fail("Başlangıç tarihi geçersiz.");
    }
    // Percentages remain editable; actual row methods enforce their confirmed date/tenor semantics.
  });
export function validateForeignPlan(
  terms: ForeignTerms,
  total: number,
  advance: number,
) {
  const rows = foreignAmounts(terms, total, advance);
  if (rows.some((r) => r.amount < 0))
    throw new Error("Ödeme planı tutarı geçersiz.");
  return rows;
}
export { foreignTermsEnglish };
