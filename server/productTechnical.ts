import express, { type Express, type Request } from "express";
import { z } from "zod";
import { createHash } from "node:crypto";
import { db, audit, transaction } from "./database.ts";
import {
  emptyTechnical,
  type Technical,
  type ProductPhoto,
} from "../src/exportTypes.ts";
const value = z.number().finite().positive().max(1e9).nullable();
export const technicalSchema = z
  .object({
    englishName: z.string().trim().max(500),
    netKg: value,
    grossKg: value,
    lengthCm: value,
    widthCm: value,
    heightCm: value,
    packageLengthCm: value,
    packageWidthCm: value,
    packageHeightCm: value,
    hsCode: z
      .string()
      .trim()
      .max(32)
      .regex(/^[A-Za-z0-9. /-]*$/),
    notes: z.string().trim().max(2000),
  })
  .strict()
  .refine(
    (t) => t.netKg === null || t.grossKg === null || t.grossKg >= t.netKg,
    "Brüt ağırlık net ağırlıktan küçük olamaz.",
  );
export function technicalOf(id: number): Technical {
  const row = db
    .prepare("SELECT technical_json FROM products WHERE id=?")
    .get(id);
  return row?.technical_json
    ? JSON.parse(String(row.technical_json))
    : emptyTechnical();
}
export function photosOf(id: number): ProductPhoto[] {
  return db
    .prepare(
      "SELECT id,caption,is_primary primaryPhoto FROM product_photos WHERE product_id=? AND active=1 ORDER BY is_primary DESC,id",
    )
    .all(id)
    .map((p) => ({
      id: Number(p.id),
      caption: String(p.caption),
      primary: Number(p.primaryPhoto),
      url: `/api/product-images/${p.id}`,
    }));
}
function editable(req: Request, product: { part_category: unknown }) {
  return (
    ["ADMIN", "SALES"].includes(req.user.role) &&
    (req.user.responsibilityScope !== "SPARE_PART" ||
      product.part_category !== "MACHINE")
  );
}
function imageType(bytes: Buffer) {
  if (
    bytes.length > 12 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "image/png";
  if (
    bytes.length > 4 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255
  )
    return "image/jpeg";
  if (
    bytes.length > 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}
export function imageDataUri(id: number) {
  const row = db
    .prepare("SELECT mime,data FROM product_photos WHERE id=?")
    .get(id);
  if (!row) return "";
  return `data:${row.mime};base64,${Buffer.from(row.data as Uint8Array).toString("base64")}`;
}
export function registerProductTechnical(app: Express) {
  app.get("/api/products/:id/technical", (req, res) => {
    const p = db
      .prepare(
        "SELECT id,unit,technical_version version,part_category FROM products WHERE id=?",
      )
      .get(Number(req.params.id));
    if (!p) return res.status(404).json({ message: "Ürün bulunamadı." });
    res.json({
      productId: p.id,
      unit: p.unit,
      version: p.version,
      technical: technicalOf(Number(p.id)),
      photos: photosOf(Number(p.id)),
      canEdit: editable(req, p as { part_category: unknown }),
    });
  });
  app.put("/api/products/:id/technical", (req, res) => {
    const input = z
      .object({
        expectedVersion: z.number().int().min(0),
        unit: z.string().trim().min(1).max(20),
        technical: technicalSchema,
      })
      .strict()
      .safeParse(req.body);
    if (!input.success)
      return res
        .status(400)
        .json({
          message:
            "Birim ve teknik bilgileri kontrol edin. Bilinmeyen sayısal alanları boş bırakın.",
          details: input.error.flatten(),
        });
    const p = db
      .prepare(
        "SELECT id,unit,technical_json,technical_version version,part_category FROM products WHERE id=?",
      )
      .get(Number(req.params.id));
    if (!p) return res.status(404).json({ message: "Ürün bulunamadı." });
    if (!editable(req, p as { part_category: unknown }))
      return res
        .status(403)
        .json({ message: "Bu ürünün teknik kartını değiştirme yetkiniz yok." });
    if (
      p.unit !== input.data.unit &&
      db
        .prepare("SELECT id FROM sale_items WHERE product_id=? LIMIT 1")
        .get(p.id)
    )
      return res
        .status(409)
        .json({
          message:
            "Bu ürünün geçmiş siparişleri var. Birim değişikliği geçmiş miktarların anlamını değiştireceği için mevcut birimi koruyun; farklı birim için ayrı ürün kartı açın.",
        });
    if (p.version !== input.data.expectedVersion)
      return res
        .status(409)
        .json({
          message: "Ürün kartı başka bir işlemde değişti. Ekranı yenileyin.",
        });
    const before={...p,technical:technicalOf(Number(p.id))};
    transaction(() => {
      db.prepare(
        "UPDATE products SET unit=?,technical_json=?,technical_version=technical_version+1 WHERE id=?",
      ).run(input.data.unit, JSON.stringify(input.data.technical), p.id);
      audit(
        req.user.id,
        "PRODUCT_TECHNICAL_UPDATED",
        "product",
        Number(p.id),
        before,
        input.data,
        req.ip,
        req.correlationId,
      );
    });
    res.json({
      message: "Teknik kart güncellendi. Önceki belge ve siparişler değişmedi.",
    });
  });
  app.post(
    "/api/products/:id/photos",
    express.raw({
      type: ["image/png", "image/jpeg", "image/webp"],
      limit: "2mb",
    }),
    (req, res) => {
      const p = db
        .prepare("SELECT id,part_category FROM products WHERE id=?")
        .get(Number(req.params.id));
      if (!p) return res.status(404).json({ message: "Ürün bulunamadı." });
      if (!editable(req, p as { part_category: unknown }))
        return res
          .status(403)
          .json({ message: "Bu ürüne görsel ekleme yetkiniz yok." });
      if (!Buffer.isBuffer(req.body) || req.body.length < 12)
        return res
          .status(400)
          .json({ message: "JPEG, PNG veya WebP görsel seçin." });
      const mime = imageType(req.body);
      if (!mime)
        return res
          .status(400)
          .json({
            message:
              "Görsel biçimi doğrulanamadı. SVG ve çalıştırılabilir dosyalar kabul edilmez.",
          });
      const hash = createHash("sha256").update(req.body).digest("hex"),
        existing = db
          .prepare(
            "SELECT id,active FROM product_photos WHERE product_id=? AND hash=?",
          )
          .get(p.id, hash);
      if (existing) {
        if (
          !existing.active &&
          Number(
            db
              .prepare(
                "SELECT COUNT(*) n FROM product_photos WHERE product_id=? AND active=1",
              )
              .get(p.id)?.n,
          ) >= 12
        )
          return res
            .status(409)
            .json({ message: "En fazla 12 etkin görsel tutulabilir." });
        if (!existing.active)
          transaction(() => {
            db.prepare("UPDATE product_photos SET active=1 WHERE id=?").run(
              existing.id,
            );
            audit(
              req.user.id,
              "PRODUCT_PHOTO_RESTORED",
              "product",
              Number(p.id),
              null,
              { photoId: existing.id },
              req.ip,
              req.correlationId,
            );
          });
        return res.status(200).json({ id: existing.id, duplicate: true });
      }
      if (
        Number(
          db
            .prepare(
              "SELECT COUNT(*) n FROM product_photos WHERE product_id=? AND active=1",
            )
            .get(p.id)?.n,
        ) >= 12
      )
        return res
          .status(409)
          .json({
            message: "Bir üründe en fazla 12 etkin görsel tutulabilir.",
          });
      const caption = String(req.query.caption || "")
        .trim()
        .slice(0, 200);
      const id = transaction(() => {
        const first = !db
          .prepare(
            "SELECT id FROM product_photos WHERE product_id=? AND active=1",
          )
          .get(p.id);
        const id = Number(
          db
            .prepare(
              "INSERT INTO product_photos(product_id,mime,data,hash,caption,is_primary,created_by) VALUES (?,?,?,?,?,?,?)",
            )
            .run(
              p.id,
              mime,
              req.body,
              hash,
              caption,
              first ? 1 : 0,
              req.user.id,
            ).lastInsertRowid,
        );
        audit(
          req.user.id,
          "PRODUCT_PHOTO_ADDED",
          "product",
          Number(p.id),
          null,
          { photoId: id, caption },
          req.ip,
          req.correlationId,
        );
        return id;
      });
      res.status(201).json({ id });
    },
  );
  app.put("/api/products/:id/photos/:photoId", (req, res) => {
    const input = z
      .object({
        primary: z.boolean().optional(),
        active: z.boolean().optional(),
        caption: z.string().trim().max(200).optional(),
      })
      .strict()
      .safeParse(req.body);
    if (!input.success)
      return res
        .status(400)
        .json({ message: "Görsel bilgilerini kontrol edin." });
    const p = db
        .prepare("SELECT id,part_category FROM products WHERE id=?")
        .get(Number(req.params.id)),
      photo = db
        .prepare("SELECT * FROM product_photos WHERE id=? AND product_id=?")
        .get(Number(req.params.photoId), Number(req.params.id));
    if (!p || !photo)
      return res.status(404).json({ message: "Ürün görseli bulunamadı." });
    if (!editable(req, p as { part_category: unknown }))
      return res
        .status(403)
        .json({ message: "Görsel düzenleme yetkiniz yok." });
    if (
      !photo.active &&
      (input.data.active || input.data.primary) &&
      Number(
        db
          .prepare(
            "SELECT COUNT(*) n FROM product_photos WHERE product_id=? AND active=1",
          )
          .get(p.id)?.n,
      ) >= 12
    )
      return res
        .status(409)
        .json({ message: "En fazla 12 etkin görsel tutulabilir." });
    transaction(() => {
      if (input.data.primary) {
        db.prepare(
          "UPDATE product_photos SET is_primary=0 WHERE product_id=?",
        ).run(p.id);
        db.prepare(
          "UPDATE product_photos SET active=1,is_primary=1 WHERE id=?",
        ).run(photo.id);
      }
      if (input.data.active !== undefined)
        db.prepare(
          "UPDATE product_photos SET active=?,is_primary=CASE WHEN ?=0 THEN 0 ELSE is_primary END WHERE id=?",
        ).run(Number(input.data.active), Number(input.data.active), photo.id);
      if (input.data.caption !== undefined)
        db.prepare("UPDATE product_photos SET caption=? WHERE id=?").run(
          input.data.caption,
          photo.id,
        );
      audit(
        req.user.id,
        "PRODUCT_PHOTO_UPDATED",
        "product",
        Number(p.id),
        { id: photo.id, active: photo.active, caption: photo.caption },
        input.data,
        req.ip,
        req.correlationId,
      );
    });
    res.json({
      message:
        "Görsel bilgileri güncellendi. Eski belgelerdeki görseller korunur.",
    });
  });
  app.get("/api/product-images/:id", (req, res) => {
    const p = db
      .prepare("SELECT mime,data,hash FROM product_photos WHERE id=?")
      .get(Number(req.params.id));
    if (!p) return res.status(404).end();
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.setHeader("ETag", `"${p.hash}"`);
    res.type(String(p.mime)).send(Buffer.from(p.data as Uint8Array));
  });
}
