import type { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
export type CatalogPhotoEntry = {
  model: string;
  name: string;
  group: string;
  file: string;
  hash: string;
  source: string;
  sheet: string;
  row: number;
  originalMedia: string;
  originalModel: string;
  sourceHash: string;
  convertedFromEmf: boolean;
  crop: Record<string, string> | null;
};
const folder = fileURLToPath(new URL("./catalog-images/", import.meta.url));
let cached: CatalogPhotoEntry[] | null = null;
export function catalogPhotoManifest(): CatalogPhotoEntry[] {
  return (cached ??= JSON.parse(
    readFileSync(resolve(folder, "manifest.json"), "utf8"),
  ));
}
/** Call inside the caller's transaction. Only photographs are added; existing choices stay intact. */
export function importCatalogPhotos(db: DatabaseSync) {
  const skipped: { model: string; reason: string }[] = [],
    models = new Set<string>();
  let added = 0,
    existing = 0;
  const lookup = db.prepare(
    "SELECT id,name,product_group,product_subgroup FROM products WHERE active=1 AND is_custom=0 AND part_category='MACHINE' AND catalog_source='PRICE_LIST_2026_07_22' AND manufacturer_model=?",
  );
  const find = db.prepare(
    "SELECT id,active FROM product_photos WHERE product_id=? AND hash=?",
  );
  const insert = db.prepare(
    "INSERT INTO product_photos(product_id,mime,data,hash,caption,is_primary) VALUES (?,?,?,?,?,?)",
  );
  for (const row of catalogPhotoManifest()) {
    const products = lookup
      .all(row.model)
      .filter(
        (p) =>
          p.name === row.name &&
          (p.product_subgroup || p.product_group) === row.group,
      );
    if (products.length !== 1) {
      skipped.push({
        model: row.model,
        reason: "Ürün adı, modeli ve kategorisi tek bir kayıtla eşleşmedi.",
      });
      continue;
    }
    const p = products[0];
    models.add(row.model);
    // A retired photo also counts as imported, so a user's removal is never undone at restart.
    if (find.get(p.id, row.hash)) {
      existing++;
      continue;
    }
    if (
      Number(
        db
          .prepare(
            "SELECT COUNT(*) n FROM product_photos WHERE product_id=? AND active=1",
          )
          .get(p.id)?.n,
      ) >= 12
    ) {
      skipped.push({
        model: row.model,
        reason: "Üründeki 12 etkin görsel sınırına ulaşıldı.",
      });
      continue;
    }
    if (!/^[a-f0-9]{64}\.(png|jpeg|jpg)$/.test(row.file))
      throw new Error("Katalog görsel dosyası doğrulanamadı.");
    const bytes = readFileSync(resolve(folder, row.file));
    if (
      bytes.length > 2 * 1024 * 1024 ||
      createHash("sha256").update(bytes).digest("hex") !== row.hash
    )
      throw new Error("Katalog görsel bütünlüğü doğrulanamadı: " + row.model);
    const first = !db
      .prepare("SELECT id FROM product_photos WHERE product_id=?")
      .get(p.id);
    insert.run(
      p.id,
      row.file.endsWith(".png") ? "image/png" : "image/jpeg",
      bytes,
      row.hash,
      `${row.model} · ${row.source === "LOCATR_QUOTATION_2026" ? "Teklif örneği" : "Ürün kataloğu"}`,
      first ? 1 : 0,
    );
    added++;
  }
  return { added, existing, products: models.size, skipped };
}
