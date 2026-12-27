import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { db, transaction, audit } from "./database.ts";
export function registerForeignCollection(
  app: Express,
  allow: (...roles: ("ADMIN" | "SALES" | "ACCOUNTING")[]) => RequestHandler,
) {
  app.put(
    "/api/sales/:id/foreign-collection-expectations",
    allow("ADMIN", "SALES", "ACCOUNTING"),
    (req, res) => {
      const date = z.union([
        z.literal(""),
        z
          .string()
          .date()
          .refine((d) => d >= "2000-01-01"),
      ]);
      const parsed = z
        .object({
          rows: z
            .array(
              z
                .object({
                  id: z.number().int().positive(),
                  date,
                  note: z.string().trim().min(1).max(1000),
                  expectedDate: date,
                  expectedNote: z.string().max(1000),
                })
                .strict(),
            )
            .min(1)
            .max(24),
        })
        .strict()
        .safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({
            message:
              "Beklenen tahsilat tarihini ve açıklamayı kontrol edin. Değişiklik gerekçesini yazın.",
          });
      if (
        new Set(parsed.data.rows.map((r) => r.id)).size !==
        parsed.data.rows.length
      )
        return res
          .status(400)
          .json({ message: "Aynı ödeme bölümü birden fazla gönderilemez." });
      const id = Number(req.params.id),
        sale = db
          .prepare(
            "SELECT s.id,s.status FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=? AND s.company=current_company() AND s.foreign_payment_terms IS NOT NULL AND c.is_foreign=1 AND c.is_test=0",
          )
          .get(id);
      if (!sale)
        return res
          .status(404)
          .json({ message: "Yurt dışı sipariş bulunamadı." });
      if (!["APPROVED", "COMPLETED"].includes(String(sale.status)))
        return res
          .status(409)
          .json({
            message:
              "Yalnızca kesinleşmiş siparişlerin açık ödeme bölümleri için tahsilat beklentisi girilebilir.",
          });
      try {
        transaction(() => {
          const before: unknown[] = [],
            after: unknown[] = [];
          for (const p of parsed.data.rows) {
            const row = db
              .prepare(
                "SELECT id,expected_collection_date date,collection_note note,amount,paid_amount paid,status FROM payment_schedules WHERE id=? AND sale_id=? AND foreign_label<>''",
              )
              .get(p.id, id);
            if (
              !row ||
              row.status === "CANCELLED" ||
              Number(row.amount) - Number(row.paid) <= 0.009
            )
              throw new Error(
                "Bu ödeme bölümü kapanmış, iptal edilmiş veya başka siparişe ait.",
              );
            if (row.date !== p.expectedDate || row.note !== p.expectedNote)
              throw new Error(
                "Tahsilat beklentisi başka bir işlemde değişti. Ekranı yenileyin.",
              );
            before.push({ id: p.id, date: row.date, note: row.note });
            after.push({ id: p.id, date: p.date, note: p.note });
          }
          for (const p of parsed.data.rows)
            db.prepare(
              "UPDATE payment_schedules SET expected_collection_date=?,collection_note=? WHERE id=?",
            ).run(p.date, p.note, p.id);
          audit(
            req.user.id,
            "FOREIGN_COLLECTION_EXPECTATION_UPDATED",
            "sale",
            id,
            { rows: before },
            { rows: after },
            req.ip,
            req.correlationId,
          );
        });
        res.json({
          message:
            "Tahsilat beklentisi kaydedildi. Kararlaştırılan vade, tahsilat ve bakiye değişmedi.",
        });
      } catch (e) {
        res.status(409).json({ message: (e as Error).message });
      }
    },
  );
}
