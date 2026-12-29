import {trailerText} from '../src/trailerConfigurations.ts';
import { exportProfile as profile } from "./exportProfile.ts";
import type { Express, Request } from "express";
import { z } from "zod";
import { db, audit, transaction } from "./database.ts";
import { currentCompany } from "./companyContext.ts";
import { technicalOf, photosOf } from "./productTechnical.ts";
import {
  payloadSchema,
  profileSchema,
  templateSchema,
} from "./exportSchemas.ts";
import { renderExportDocument, documentTotals } from "./exportRendering.ts";
import {
  defaultTemplate,
  exportTemplateVersion,
  type ExportFile,
  type ExportDocumentSummary,
  type ExportLine,
  type ExportPayload,
} from "../src/exportTypes.ts";
import { defaultForeignTerms } from "../src/foreignPayments.ts";
import { businessToday } from "../src/businessDate.ts";
type Row = Record<string, unknown>;
const types = ["PROFORMA", "INVOICE", "PACKING"] as const;
const fileSQL = `SELECT f.id,f.number,f.company,f.customer_id customerId,c.name customerName,f.currency,f.title,f.owner_id ownerId,f.created_at createdAt,f.quote_id quoteId,f.quote_revision quoteRevision,
 (SELECT COUNT(*) FROM export_file_sales fs WHERE fs.file_id=f.id) saleCount,
 (SELECT GROUP_CONCAT(s.number,', ') FROM export_file_sales fs JOIN sales s ON s.id=fs.sale_id WHERE fs.file_id=f.id) saleNumbers,
 (SELECT number FROM quotes q WHERE q.id=f.quote_id) quoteNumber,
 (SELECT status FROM quote_events e WHERE e.quote_id=f.quote_id AND e.revision=f.quote_revision ORDER BY e.id DESC LIMIT 1) quoteStatus,
 (SELECT COUNT(*) FROM shipments sh JOIN export_file_sales fs ON fs.sale_id=sh.sale_id WHERE fs.file_id=f.id AND sh.status='DELIVERED') deliveredCount,
 (SELECT COUNT(*) FROM shipments sh JOIN export_file_sales fs ON fs.sale_id=sh.sale_id WHERE fs.file_id=f.id AND sh.status<>'CANCELLED') shipmentCount,
 (SELECT json_group_array(sh.id) FROM shipments sh JOIN export_file_sales fs ON fs.sale_id=sh.sale_id WHERE fs.file_id=f.id AND sh.status<>'CANCELLED') activeShipmentIdsJson,
 (SELECT json_group_array(json_object('saleItemId',si.id,'quantity',MAX(0,si.quantity-COALESCE((SELECT SUM(ri.quantity) FROM sale_return_items ri WHERE ri.sale_item_id=si.id),0)))) FROM sale_items si JOIN export_file_sales fs ON fs.sale_id=si.sale_id JOIN sales sx ON sx.id=si.sale_id WHERE fs.file_id=f.id AND sx.status IN ('APPROVED','COMPLETED')) invoiceSourceItemsJson,
 (SELECT COUNT(*) FROM export_documents d WHERE d.file_id=f.id AND d.status<>'CANCELLED') documentCount,
 (SELECT COUNT(*) FROM export_documents d WHERE d.file_id=f.id AND d.status<>'CANCELLED' AND d.current_revision<>COALESCE(d.issued_revision,0)) draftCount,
 (SELECT COUNT(*) FROM export_documents d WHERE d.file_id=f.id AND d.status='ISSUED' AND d.current_revision=d.issued_revision) issuedCount,
 (SELECT COUNT(*) FROM export_documents d WHERE d.file_id=f.id AND d.status<>'CANCELLED' AND d.type='INVOICE') invoiceCount,
 (SELECT COUNT(*) FROM export_documents d WHERE d.file_id=f.id AND d.status<>'CANCELLED' AND d.type='PACKING') packingCount
 FROM export_files f JOIN customers c ON c.id=f.customer_id WHERE f.company=current_company() AND c.is_foreign=1 AND c.is_test=0`;
function visible(req: Request, f: ExportFile) {
  return (
    req.user.responsibilityScope !== "SPARE_PART" ||
    ((!f.quoteId ||
      db
        .prepare("SELECT id FROM quotes WHERE id=? AND order_kind='SPARE_PART'")
        .get(f.quoteId)) &&
      !db
        .prepare(
          "SELECT s.id FROM export_file_sales fs JOIN sales s ON s.id=fs.sale_id WHERE fs.file_id=? AND s.order_kind<>'SPARE_PART'",
        )
        .get(f.id))
  );
}
function writable(req: Request, f: ExportFile) {
  return (
    req.user.responsibilityScope !== "SPARE_PART" &&
    ["ADMIN", "SALES"].includes(req.user.role) &&
    (req.user.role === "ADMIN" || f.ownerId === req.user.id) &&
    visible(req, f) &&
    (req.user.role === "ADMIN" ||
      !db
        .prepare(
          "SELECT s.id FROM sales s JOIN export_file_sales fs ON fs.sale_id=s.id WHERE fs.file_id=? AND COALESCE(s.responsible_user_id,s.created_by)<>?",
        )
        .get(f.id, req.user.id))
  );
}
function fileOf(req: Request, id: number) {
  const f = db.prepare(fileSQL + " AND f.id=?").get(id) as
    ExportFile | undefined;
  return f && visible(req, f) ? { ...f, canEdit: !!writable(req, f) } : null;
}
function templates() {
  return Object.fromEntries(
    types.map((type) => {
      const r = db
        .prepare(
          "SELECT data_json FROM export_templates WHERE company=current_company() AND type=?",
        )
        .get(type);
      return [
        type,
        r ? JSON.parse(String(r.data_json)) : defaultTemplate(type),
      ];
    }),
  );
}
function line(row: Row): ExportLine {
  const id = Number(row.product_id),
    t = technicalOf(id);
  return {
    key: row.shipmentItemId ? "H" + row.shipmentItemId : "S" + row.id,
    saleItemId: Number(row.sale_item_id || row.id),
    shipmentItemId: row.shipmentItemId ? Number(row.shipmentItemId) : null,
    productId: id,
    code: String(row.code),
    name: String(row.name),
    description: [t.englishName || String(row.name),trailerText(row.trailer_config_json as string|null)].filter(Boolean).join(' — '),
    unit: String(row.unit),
    kind: String(row.part_category),
    quantity: Number(row.available),
    available: Number(row.available),
    unitPrice: Number(row.unit_price),
    netKg: t.netKg,
    grossKg: t.grossKg,
    hsCode: t.hsCode,
    serials: [],
    photos: photosOf(id),
  };
}
function sources(f: ExportFile) {
  const sales = db
    .prepare(
      "SELECT s.id,s.number,s.order_kind orderKind,s.foreign_payment_terms FROM sales s JOIN export_file_sales fs ON fs.sale_id=s.id WHERE fs.file_id=? AND s.company=current_company()",
    )
    .all(f.id);
  const saleItems = db
    .prepare(
      `SELECT si.*,p.code,p.name,p.unit,p.part_category,MAX(0,si.quantity-COALESCE((SELECT SUM(ri.quantity) FROM sale_return_items ri WHERE ri.sale_item_id=si.id),0)) available FROM sale_items si JOIN products p ON p.id=si.product_id JOIN export_file_sales fs ON fs.sale_id=si.sale_id JOIN sales s ON s.id=si.sale_id WHERE fs.file_id=? AND s.company=current_company() AND s.status IN ('APPROVED','COMPLETED')`,
    )
    .all(f.id)
    .map(line);
  const shipments = db
    .prepare(
      "SELECT h.id,h.number,h.status FROM shipments h JOIN export_file_sales fs ON fs.sale_id=h.sale_id WHERE fs.file_id=? AND h.company=current_company() AND h.status<>'CANCELLED'",
    )
    .all(f.id)
    .map((h) => ({
      id: Number(h.id),
      number: String(h.number),
      status: String(h.status),
      items: db
        .prepare(
          "SELECT si.*,hi.id shipmentItemId,hi.sale_item_id,hi.quantity available,p.code,p.name,p.unit,p.part_category FROM shipment_items hi JOIN sale_items si ON si.id=hi.sale_item_id JOIN products p ON p.id=hi.product_id WHERE hi.shipment_id=?",
        )
        .all(h.id)
        .map(line),
    }));
  let quoteItems: ExportLine[] = [],
    paymentTerms = defaultForeignTerms();
  if (sales[0]?.foreign_payment_terms)
    paymentTerms = JSON.parse(String(sales[0].foreign_payment_terms));
  if (f.quoteId) {
    const r = db
      .prepare(
        "SELECT payload_json FROM quote_revisions WHERE quote_id=? AND revision=?",
      )
      .get(f.quoteId, f.quoteRevision);
    if (r) {
      const q = JSON.parse(String(r.payload_json));
      paymentTerms = q.foreignPaymentTerms;
      quoteItems = q.items.map((i: Row, n: number) => {
        const t = (i.technical ||
          technicalOf(Number(i.productId))) as ReturnType<typeof technicalOf>;
        return {
          key: "Q" + n,
          saleItemId: null,
          shipmentItemId: null,
          productId: Number(i.productId),
          code: String(i.code),
          name: String(i.name),
          description: String(i.description),
          unit: String(i.unit),
          kind: q.orderKind,
          quantity: i.quantity,
          available: i.quantity ?? 0,
          unitPrice: i.unitPrice,
          netKg: t.netKg,
          grossKg: t.grossKg,
          hsCode: t.hsCode,
          serials: [],
          photos: i.photos || [],
        };
      });
    }
  }
  const c = db
    .prepare(
      "SELECT name,address,country,tax_number tax,'' contact,email,phone FROM customers WHERE id=?",
    )
    .get(f.customerId)!;
  return {
    sales,
    saleItems,
    shipments,
    quoteItems,
    paymentTerms,
    buyer: Object.fromEntries(
      ["name", "address", "country", "tax", "contact", "email", "phone"].map(
        (k) => [k, String(c[k] || "")],
      ),
    ),
  };
}
const docs = (fileId: number) =>
  (db
    .prepare(
      `SELECT d.id,d.file_id fileId,d.type,d.number,d.current_revision currentRevision,d.issued_revision issuedRevision,d.status,d.updated_at updatedAt,
      (SELECT json_extract(r.payload_json,'$.shipmentIds') FROM export_document_revisions r WHERE r.document_id=d.id AND r.revision=d.issued_revision AND json_valid(r.payload_json)) issuedShipmentIdsJson,
      (SELECT json_extract(r.payload_json,'$.items') FROM export_document_revisions r WHERE r.document_id=d.id AND r.revision=d.issued_revision AND json_valid(r.payload_json)) issuedItemsJson
      FROM export_documents d WHERE d.file_id=? ORDER BY d.id DESC`,
    )
    .all(fileId) as unknown as (ExportDocumentSummary & {issuedShipmentIdsJson:string|null;issuedItemsJson:string|null})[]).map(({issuedShipmentIdsJson,issuedItemsJson,...doc})=>({...doc,issuedShipmentIds:JSON.parse(String(issuedShipmentIdsJson||'[]')) as number[],issuedItems:(JSON.parse(String(issuedItemsJson||'[]')) as ExportLine[]).filter(i=>i.saleItemId!==null&&i.quantity!==null).map(i=>({saleItemId:i.saleItemId!,quantity:i.quantity!}))}));
function catalogLine(id:number):ExportLine|null {
 const p=db.prepare("SELECT id,code,name,unit,part_category FROM products WHERE id=? AND active=1 AND is_custom=0").get(id);
 if(!p)return null;
 const t=technicalOf(id);
 return {key:'C'+id,productId:id,saleItemId:null,shipmentItemId:null,code:String(p.code),name:String(p.name),description:t.englishName||String(p.name),unit:String(p.unit),kind:String(p.part_category),quantity:null,available:0,unitPrice:null,netKg:t.netKg,grossKg:t.grossKg,hsCode:t.hsCode,serials:[],photos:photosOf(id)};
}
function validate(
  p: ExportPayload,
  f: ExportFile,
  old: ExportPayload | null,
  issue = false,
  docId = 0,
) {
  const s = sources(f),
    source =
      p.type === "PACKING"
        ? s.shipments
            .filter((h) => p.shipmentIds.includes(Number(h.id)))
            .flatMap((h) => h.items)
        : p.type === "PROFORMA"
          ? [...s.saleItems, ...s.quoteItems]
          : s.saleItems;
  if (p.type !== "PROFORMA" && !s.saleItems.length)
    throw new Error(
      "Bu belge için onaylı siparişleri içeren yeni bir ihracat dosyası açın.",
    );
  if (new Set(p.items.map((i) => i.key)).size !== p.items.length)
    throw new Error("Belge kalemleri mükerrer olamaz.");
  if (
    new Set(p.shipmentIds).size !== p.shipmentIds.length ||
    p.shipmentIds.some((id) => !s.shipments.some((h) => Number(h.id) === id))
  )
    throw new Error("Sevkiyat seçimi bu dosyaya ait olmalı.");
  let changed = false;
  for (const i of p.items) {
    const base = source.find((x) => x.key === i.key) || (p.type==='PROFORMA' && i.key==='C'+i.productId ? catalogLine(i.productId) : null);
    if (
      !base ||
      base.productId !== i.productId ||
      base.saleItemId !== i.saleItemId ||
      base.shipmentItemId !== i.shipmentItemId ||
      base.code !== i.code ||
      base.unit !== i.unit ||
      base.kind !== i.kind
    )
      throw new Error(
        "Kaynak ürün, birim veya sipariş kalemi değişmiş. Dosyayı yenileyin.",
      );
    if (
      i.quantity !== null &&
      base.available > 0 &&
      i.quantity > base.available + 1e-7
    )
      throw new Error(i.code + ": miktar kaynak miktarı aşamaz.");
    if (i.quantity !== null && base.available === 0 && i.saleItemId)
      throw new Error(i.code + ": kaynakta kullanılabilir miktar kalmadı.");
    if (i.netKg !== null && i.grossKg !== null && i.grossKg < i.netKg)
      throw new Error(i.code + ": brüt ağırlık netten küçük olamaz.");
    for (const photo of i.photos)
      if (
        !db
          .prepare("SELECT id FROM product_photos WHERE id=? AND product_id=?")
          .get(photo.id, i.productId)
      )
        throw new Error("Görsel seçilen ürüne ait değil.");
    const previous = old?.items.find((x) => x.key === i.key) || base;
    if (
      ["unitPrice", "netKg", "grossKg", "hsCode", "description"].filter(k=>k!=="unitPrice" || !i.key.startsWith("C") || !!old?.items.some(x=>x.key===i.key)).some(
        (k) => i[k as keyof ExportLine] !== previous[k as keyof ExportLine],
      )
    )
      changed = true;
    if (issue) {
      if (
        i.quantity === null ||
        i.quantity <= 0 ||
        (p.type !== "PACKING" && i.unitPrice === null)
      )
        throw new Error("Kesinleştirmek için tüm miktar ve fiyatları girin.");
      if (p.template.showHS && !i.hsCode)
        throw new Error(i.code + ": HS/GTİP bilgisi eksik.");
      if (
        i.serials.length &&
        (i.quantity !== i.serials.length ||
          new Set(i.serials).size !== i.serials.length)
      )
        throw new Error(
          i.code + ": seri numarası adedi miktara eşit ve benzersiz olmalı.",
        );
      const sourceId = p.type === "PACKING" ? i.shipmentItemId : i.saleItemId;
      if (p.type !== "PROFORMA" && sourceId) {
        const used = Number(
          db
            .prepare(
              "SELECT COALESCE(SUM(a.quantity),0) n FROM export_allocations a JOIN export_documents d ON d.id=a.document_id WHERE a.kind=? AND a.source_id=? AND d.status='ISSUED' AND d.id<>?",
            )
            .get(p.type, sourceId, docId)?.n || 0,
        );
        if (used + i.quantity > base.available + 1e-7)
          throw new Error(
            i.code + ": başka kesinleşmiş belgede kullanılmış miktar var.",
          );
      }
    }
  }
  if (changed && !p.overrideReason.trim())
    throw new Error(
      "Kaynak fiyatı veya teknik bilgiyi belgeye özel değiştiriyorsanız gerekçesini yazın.",
    );
  const total = documentTotals(p);
  if (
    !Number.isFinite(total.grandTotal) ||
    total.grandTotal < 0 ||
    total.grandTotal > 1e12
  )
    throw new Error("Belge tutarını ve indirimleri kontrol edin.");
  if (!issue) return;
  const serials = p.items.flatMap((i) => i.serials);
  if (new Set(serials).size !== serials.length)
    throw new Error(
      "Aynı seri numarası farklı belge kalemlerinde tekrar kullanılamaz.",
    );
  if (
    !p.date ||
    !p.issuer.confirmed ||
    !p.issuer.legalName ||
    !p.issuer.address ||
    !p.buyer.name ||
    !p.buyer.address ||
    !p.buyer.country ||
    !p.deliveryType ||
    !p.deliveryPlace
  )
    throw new Error(
      "Tarih, teyit edilmiş düzenleyen firma, alıcı adresi/ülkesi ve teslim şekli/yeri eksiksiz olmalı.",
    );
  if (p.template.showBank) {
    const b = p.issuer.banks.find((b) => b.id === p.bankId);
    if (
      !b ||
      !b.confirmed ||
      b.currency !== f.currency ||
      !b.bank ||
      !b.beneficiary ||
      (!b.iban && !b.swift)
    )
      throw new Error(
        "Belge para birimine uygun, teyit edilmiş banka hesabı seçin.",
      );
  }
  if (p.type === "PACKING") {
    if (
      !p.packingConfirmed ||
      !p.packages.length ||
      !p.shipmentIds.length ||
      p.items.some((i) => i.netKg === null)
    )
      throw new Error(
        "Gerçek paketler, kap adetleri, net kg ve sevkiyat seçimi teyit edilmeli.",
      );
    if (new Set(p.packages.map((g) => g.key)).size !== p.packages.length)
      throw new Error("Paket grupları mükerrer olamaz.");
    const amounts = new Map<string, number>();
    for (const g of p.packages) {
      if (
        !g.count ||
        !g.label ||
        !g.contents.length ||
        g.netKg === null ||
        g.grossKg === null ||
        g.grossKg < g.netKg
      )
        throw new Error(
          "Her paket grubunun etiketi, kap adedi, içeriği, toplam net ve brüt kg bilgisi gerekli.",
        );
      let net = 0;
      for (const c of g.contents) {
        const i = p.items.find((i) => i.key === c.lineKey);
        if (!i) throw new Error("Paket içeriği belge kalemine ait olmalı.");
        amounts.set(c.lineKey, (amounts.get(c.lineKey) || 0) + c.quantity);
        net += c.quantity * i.netKg!;
      }
      if (Math.abs(net - g.netKg) > 0.02)
        throw new Error(
          g.label +
            ": paket net kg ile içindeki ürünlerin net kg toplamı uyuşmuyor.",
        );
    }
    for (const i of p.items)
      if (Math.abs((amounts.get(i.key) || 0) - i.quantity!) > 1e-7)
        throw new Error(
          i.code + ": paket içerikleri belge miktarını tam karşılamalı.",
        );
  }
}
export function registerExportDocuments(app: Express) {
  app.get("/api/export-settings", (req, res) =>
    res.json({
      profile: profile(),
      templates: templates(),
      canEdit:
        ["ADMIN", "SALES"].includes(req.user.role) &&
        req.user.responsibilityScope !== "SPARE_PART",
    }),
  );
  app.put("/api/export-settings", (req, res) => {
    if (
      !["ADMIN", "SALES"].includes(req.user.role) ||
      req.user.responsibilityScope === "SPARE_PART"
    )
      return res
        .status(403)
        .json({ message: "Firma şablonlarını düzenleme yetkiniz yok." });
    const p = z
      .object({
        expectedVersion: z.number().int().min(0),
        profile: profileSchema,
        templates: z.object({
          PROFORMA: templateSchema,
          INVOICE: templateSchema,
          PACKING: templateSchema,
        }),
      })
      .strict()
      .safeParse(req.body);
    if (!p.success)
      return res
        .status(400)
        .json({ message: "Firma ve şablon alanlarını kontrol edin." });
    if (
      new Set(p.data.profile.banks.map((b) => b.id)).size !==
      p.data.profile.banks.length
    )
      return res
        .status(400)
        .json({ message: "Banka hesap kodları benzersiz olmalı." });
    try {
      transaction(() => {
        if (profile().version !== p.data.expectedVersion)
          throw new Error("Firma ayarları değişmiş. Yenileyin.");
        const v = p.data.expectedVersion + 1;
        db.prepare(
          "INSERT INTO export_profiles(company,version,data_json,updated_by) VALUES (current_company(),?,?,?) ON CONFLICT(company) DO UPDATE SET version=excluded.version,data_json=excluded.data_json,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP",
        ).run(v, JSON.stringify(p.data.profile), req.user.id);
        for (const t of types)
          db.prepare(
            "INSERT INTO export_templates(company,type,version,data_json,updated_by) VALUES (current_company(),?,?,?,?) ON CONFLICT(company,type) DO UPDATE SET version=excluded.version,data_json=excluded.data_json,updated_by=excluded.updated_by",
          ).run(t, v, JSON.stringify(p.data.templates[t]), req.user.id);
        audit(
          req.user.id,
          "EXPORT_SETTINGS_UPDATED",
          "company",
          currentCompany(),
          null,
          p.data,
          req.ip,
          req.correlationId,
        );
      });
      res.json({
        message: "Ayarlar kaydedildi. Önceki belge sürümleri korunur.",
      });
    } catch (e) {
      res.status(409).json({ message: (e as Error).message });
    }
  });
  app.get("/api/export-files", (req, res) =>
    res.json(
      (
        db
          .prepare(fileSQL + " ORDER BY f.id DESC")
          .all() as unknown as ExportFile[]
      )
        .filter((f) => visible(req, f))
        .map((f) => ({ ...f, activeShipmentIds:JSON.parse(String((f as ExportFile & {activeShipmentIdsJson?:string}).activeShipmentIdsJson||'[]')) as number[], invoiceSourceItems:JSON.parse(String((f as ExportFile & {invoiceSourceItemsJson?:string}).invoiceSourceItemsJson||'[]')) as {saleItemId:number;quantity:number}[], progressDocuments:docs(f.id), canEdit: !!writable(req, f) })),
    ),
  );
  app.post("/api/export-files", (req, res) => {
    const p = z
      .object({
        customerId: z.number().int().positive(),
        currency: z.enum(["TRY", "EUR", "USD"]),
        title: z.string().trim().min(1).max(200),
        saleIds: z.array(z.number().int().positive()).max(100),
        quoteId: z.number().int().positive().nullable(),
        quoteRevision: z.number().int().positive().nullable(),
      })
      .strict()
      .safeParse(req.body);
    if (!p.success)
      return res
        .status(400)
        .json({ message: "Dosya alanlarını kontrol edin." });
    if (
      req.user.responsibilityScope === "SPARE_PART" ||
      !["ADMIN", "SALES"].includes(req.user.role)
    )
      return res.status(403).json({ message: "Dosya hazırlama yetkiniz yok." });
    const v = p.data;
    if (
      !db
        .prepare(
          "SELECT id FROM customers WHERE id=? AND active=1 AND is_foreign=1 AND is_test=0",
        )
        .get(v.customerId)
    )
      return res.status(400).json({ message: "Aktif yurt dışı alıcı seçin." });
    try {
      const id = transaction(() => {
        for (const id of new Set(v.saleIds)) {
          const s = db
            .prepare(
              "SELECT *,COALESCE(responsible_user_id,created_by) owner FROM sales WHERE id=? AND company=current_company() AND status IN ('APPROVED','COMPLETED')",
            )
            .get(id);
          if (
            !s ||
            s.customer_id !== v.customerId ||
            s.currency !== v.currency ||
            (req.user.responsibilityScope === "SPARE_PART" &&
              s.order_kind !== "SPARE_PART") ||
            (req.user.role !== "ADMIN" && s.owner !== req.user.id)
          )
            throw new Error(
              "Siparişlerin şirketi, alıcısı, para birimi ve sorumlusu uygun olmalı.",
            );
        }
        if (v.quoteId) {
          const q = db
              .prepare(
                "SELECT * FROM quotes WHERE id=? AND company=current_company()",
              )
              .get(v.quoteId),
            r = db
              .prepare(
                "SELECT payload_json FROM quote_revisions WHERE quote_id=? AND revision=?",
              )
              .get(v.quoteId, v.quoteRevision);
          if (
            !q ||
            !r ||
            q.customer_id !== v.customerId ||
            (req.user.role !== "ADMIN" && q.owner_id !== req.user.id) ||
            (req.user.responsibilityScope === "SPARE_PART" &&
              q.order_kind !== "SPARE_PART") ||
            JSON.parse(String(r.payload_json)).currency !== v.currency
          )
            throw new Error("Teklif sürümü bu dosyaya uygun değil.");
        }
        const id = Number(
          db
            .prepare(
              "INSERT INTO export_files(company,customer_id,currency,title,owner_id,quote_id,quote_revision) VALUES (current_company(),?,?,?,?,?,?)",
            )
            .run(
              v.customerId,
              v.currency,
              v.title,
              req.user.id,
              v.quoteId,
              v.quoteRevision,
            ).lastInsertRowid,
        );
        db.prepare("UPDATE export_files SET number=? WHERE id=?").run(
          `IHR-${currentCompany()}-${businessToday().slice(0, 4)}-${String(id).padStart(6, "0")}`,
          id,
        );
        for (const saleId of new Set(v.saleIds))
          db.prepare(
            "INSERT INTO export_file_sales(file_id,sale_id) VALUES (?,?)",
          ).run(id, saleId);
        audit(
          req.user.id,
          "EXPORT_FILE_CREATED",
          "export_file",
          id,
          null,
          v,
          req.ip,
          req.correlationId,
        );
        return id;
      });
      res.status(201).json({ id });
    } catch (e) {
      res.status(409).json({ message: (e as Error).message });
    }
  });
  app.post("/api/export-files/:id/orders", (req, res) => {
    const f = fileOf(req, Number(req.params.id)),
      p = z
        .object({
          saleIds: z.array(z.number().int().positive()).min(1).max(100),
        })
        .strict()
        .safeParse(req.body);
    if (!p.success)
      return res.status(400).json({ message: "Bağlanacak siparişleri seçin." });
    if (!f || !writable(req, f))
      return res.status(403).json({ message: "Dosya düzenleme yetkiniz yok." });
    try {
      transaction(() => {
        for (const id of new Set(p.data.saleIds)) {
          const s = db
            .prepare(
              "SELECT *,COALESCE(responsible_user_id,created_by) owner FROM sales WHERE id=? AND company=current_company() AND status IN ('APPROVED','COMPLETED')",
            )
            .get(id);
          if (
            !s ||
            s.customer_id !== f.customerId ||
            s.currency !== f.currency ||
            (req.user.responsibilityScope === "SPARE_PART" &&
              s.order_kind !== "SPARE_PART") ||
            (req.user.role !== "ADMIN" && s.owner !== req.user.id)
          )
            throw new Error(
              "Siparişlerin şirketi, alıcısı, para birimi ve sorumlusu dosyayla uyumlu olmalı.",
            );
          db.prepare(
            "INSERT OR IGNORE INTO export_file_sales(file_id,sale_id) VALUES (?,?)",
          ).run(f.id, id);
        }
        audit(
          req.user.id,
          "EXPORT_FILE_ORDERS_LINKED",
          "export_file",
          f.id,
          null,
          p.data,
          req.ip,
          req.correlationId,
        );
      });
      res.json({
        message: "Siparişler dosyaya bağlandı. Önceki belgeler değişmedi.",
      });
    } catch (e) {
      res.status(409).json({ message: (e as Error).message });
    }
  });
  app.get('/api/export-files/:id/catalog/:productId',(req,res)=>{
 const f=fileOf(req,Number(req.params.id));
 if(!f||!f.canEdit)return res.status(404).json({message:'Dosya bulunamadı veya düzenleme yetkiniz yok.'});
 const item=catalogLine(Number(req.params.productId));
 if(!item)return res.status(404).json({message:'Aktif katalog ürünü bulunamadı.'});
 res.json(item);
 });
  app.get("/api/export-files/:id", (req, res) => {
    const f = fileOf(req, Number(req.params.id));
    if (!f)
      return res.status(404).json({ message: "İhracat dosyası bulunamadı." });
    res.json({
      file: f,
      profile: profile(),
      templates: templates(),
      ...sources(f),
      documents: docs(f.id),
    });
  });
  app.patch('/api/export-files/:id',(req,res)=>{
    const input=z.object({title:z.string().trim().min(1).max(200),expectedTitle:z.string().min(1).max(200)}).strict().safeParse(req.body);
    if(!input.success)return res.status(400).json({message:'Dosya adı ve önceki adı gereklidir.'});
    const result=transaction(()=>{
      const f=fileOf(req,Number(req.params.id));
      if(!f||!writable(req,f))return {status:403,message:'Bu dosyanın adını değiştirme yetkiniz yok.'};
      if(f.title!==input.data.expectedTitle)return {status:409,message:'Dosya adı başka bir işlemde değişti. Sayfayı yenileyin.'};
      if(f.title!==input.data.title){db.prepare('UPDATE export_files SET title=? WHERE id=? AND company=current_company()').run(input.data.title,f.id);audit(req.user.id,'EXPORT_FILE_RENAMED','export_file',f.id,{title:f.title},{title:input.data.title},req.ip,req.correlationId);}
      return {status:200,message:'Dosya adı güncellendi.'};
    });res.status(result.status).json({message:result.message});
  });
  const save = (req: Request, res: import("express").Response) => {
    const p = z
      .object({
        expectedRevision: z.number().int().min(0),
        payload: payloadSchema,
      })
      .strict()
      .safeParse(req.body);
    if (!p.success)
      return res.status(400).json({
        message: "Belge alanlarını kontrol edin.",
        details: p.error.flatten(),
      });
    const id = Number(req.params.documentId || 0),
      d = id
        ? db
            .prepare(
              "SELECT * FROM export_documents WHERE id=? AND company=current_company()",
            )
            .get(id)
        : null,
      f = fileOf(req, Number(d?.file_id || req.params.id));
    if (!f || !writable(req, f))
      return res
        .status(403)
        .json({ message: "Dosyada düzenleme yetkiniz yok." });
    try {
      const result = transaction(() => {
        if (
          id &&
          (!d ||
            d.current_revision !== p.data.expectedRevision ||
            d.status === "CANCELLED")
        )
          throw new Error("Belge değişmiş veya iptal edilmiş. Yenileyin.");
        if (!id && p.data.expectedRevision !== 0)
          throw new Error("Yeni belge sürümü geçersiz.");
        const old = d
            ? JSON.parse(
                String(
                  db
                    .prepare(
                      "SELECT payload_json FROM export_document_revisions WHERE document_id=? AND revision=?",
                    )
                    .get(id, d.current_revision)?.payload_json,
                ),
              )
            : null,
          v = p.data.payload;
        if (d && (v.type !== d.type || v.documentNumber !== d.number))
          throw new Error("Revizyonda belge türü ve numarası değiştirilemez.");
        validate(v, f, old);
        const revision = Number(d?.current_revision || 0) + 1;
        const number = d
          ? String(d.number)
          : v.documentNumber.trim() ||
            `${v.type}-${currentCompany()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        v.documentNumber = number;
        const docId =
          id ||
          Number(
            db
              .prepare(
                "INSERT INTO export_documents(file_id,company,type,number) VALUES (?,current_company(),?,?)",
              )
              .run(f.id, v.type, number).lastInsertRowid,
          );
        const html = renderExportDocument(v, f, revision);
        db.prepare(
          "INSERT INTO export_document_revisions(document_id,revision,payload_json,html,created_by) VALUES (?,?,?,?,?)",
        ).run(docId, revision, JSON.stringify(v), html, req.user.id);
        db.prepare(
          "UPDATE export_documents SET current_revision=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
        ).run(revision, docId);
        db.prepare(
          "INSERT INTO export_document_events(document_id,revision,action,actor_id) VALUES (?,?,'DRAFT_SAVED',?)",
        ).run(docId, revision, req.user.id);
        audit(
          req.user.id,
          "EXPORT_DOCUMENT_SAVED",
          "export_document",
          docId,
          null,
          { revision, type: v.type, company: currentCompany() },
          req.ip,
          req.correlationId,
        );
        return { id: docId, revision };
      });
      res.status(201).json(result);
    } catch (e) {
      res.status(409).json({
        message: (e as Error).message.includes(
          "UNIQUE constraint failed: export_documents",
        )
          ? "Bu şirkette bu belge türü ve numarası zaten kullanılmış. Farklı bir numara girin veya mevcut belgeyi açın."
          : (e as Error).message,
      });
    }
  };
  app.post("/api/export-files/:id/documents", save);
  app.post("/api/export-documents/:documentId/revisions", save);
  app.get("/api/export-documents/:documentId", (req, res) => {
    const d = db
        .prepare(
          "SELECT * FROM export_documents WHERE id=? AND company=current_company()",
        )
        .get(Number(req.params.documentId)),
      f = d && fileOf(req, Number(d.file_id));
    if (!d || !f) return res.status(404).json({ message: "Belge bulunamadı." });
    const revision = Number(req.query.revision || d.current_revision);
    const r = db
      .prepare(
        "SELECT * FROM export_document_revisions WHERE document_id=? AND revision=?",
      )
      .get(d.id, revision);
    if (!r)
      return res.status(404).json({ message: "Belge sürümü bulunamadı." });
    const payload=JSON.parse(String(r.payload_json)) as ExportPayload;
    const isIssued=!!db.prepare("SELECT id FROM export_document_events WHERE document_id=? AND revision=? AND action='ISSUED'").get(d.id,revision);
    const previewUpdated=revision===d.current_revision && d.status!=='CANCELLED' && !isIssued && !String(r.html).includes(`data-export-template="${exportTemplateVersion(payload.type)}"`);
    res.json({
      document: docs(f.id).find((x) => x.id === d.id),
      file: f,
      revision,
      payload: JSON.parse(String(r.payload_json)),
      html: r.html,
      previewUpdated,
      previewHtml:previewUpdated?renderExportDocument(payload,f,revision):undefined,
      canEdit: !!writable(req, f),
      revisions: db
        .prepare(
          "SELECT r.revision,r.created_at createdAt,u.name createdBy FROM export_document_revisions r JOIN users u ON u.id=r.created_by WHERE document_id=? ORDER BY revision DESC",
        )
        .all(d.id),
      events: db
        .prepare(
          "SELECT e.id,e.revision,e.action,u.name actor,e.note,e.created_at createdAt FROM export_document_events e JOIN users u ON u.id=e.actor_id WHERE document_id=? ORDER BY e.id DESC",
        )
        .all(d.id),
    });
  });
  for (const action of ["issue", "cancel"])
    app.post(`/api/export-documents/:documentId/${action}`, (req, res) => {
      const p = z
        .object({
          expectedRevision: z.number().int().positive(),
          note: z.string().trim().max(1000),
        })
        .strict()
        .safeParse(req.body);
      if (!p.success)
        return res
          .status(400)
          .json({ message: "İşlem bilgilerini kontrol edin." });
      try {
        transaction(() => {
          const d = db
              .prepare(
                "SELECT * FROM export_documents WHERE id=? AND company=current_company()",
              )
              .get(Number(req.params.documentId)),
            f = d && fileOf(req, Number(d.file_id));
          if (!d || !f || !writable(req, f))
            throw new Error("Belge üzerinde işlem yetkiniz yok.");
          if (
            d.status === "CANCELLED" ||
            d.current_revision !== p.data.expectedRevision ||
            (action === "issue" && d.issued_revision === d.current_revision)
          )
            throw new Error("Belge değişmiş veya işlem daha önce tamamlanmış.");
          if (action === "cancel") {
            if (!p.data.note) throw new Error("İptal gerekçesini yazın.");
            db.prepare(
              "UPDATE export_documents SET status='CANCELLED',updated_at=CURRENT_TIMESTAMP WHERE id=?",
            ).run(d.id);
          } else {
            const v = JSON.parse(
              String(
                db
                  .prepare(
                    "SELECT payload_json FROM export_document_revisions WHERE document_id=? AND revision=?",
                  )
                  .get(d.id, d.current_revision)?.payload_json,
              ),
            ) as ExportPayload;
            validate(v, f, v, true, Number(d.id));
            const saved=db.prepare('SELECT html,payload_json FROM export_document_revisions WHERE document_id=? AND revision=?').get(d.id,d.current_revision)!;
            if(!String(saved.html).includes(`data-export-template="${exportTemplateVersion(v.type)}"`)){
              const previousRevision=Number(d.current_revision),next=previousRevision+1;
              db.prepare('INSERT INTO export_document_revisions(document_id,revision,payload_json,html,created_by) VALUES (?,?,?,?,?)').run(d.id,next,String(saved.payload_json),renderExportDocument(v,f,next),req.user.id);
              db.prepare('UPDATE export_documents SET current_revision=? WHERE id=?').run(next,d.id);
              db.prepare("INSERT INTO export_document_events(document_id,revision,action,actor_id,note) VALUES (?,?,'DRAFT_SAVED',?,?)").run(d.id,next,req.user.id,'Şablon görünümü güncellendi; belge bilgileri değişmedi.');
              audit(req.user.id,'EXPORT_DOCUMENT_LAYOUT_UPDATED','export_document',Number(d.id),{revision:previousRevision},{revision:next,template:exportTemplateVersion(v.type)},req.ip,req.correlationId);
              d.current_revision=next;
            }

            db.prepare(
              "DELETE FROM export_allocations WHERE document_id=?",
            ).run(d.id);
            if (v.type !== "PROFORMA")
              for (const i of v.items)
                db.prepare(
                  "INSERT INTO export_allocations(document_id,kind,source_id,quantity) VALUES (?,?,?,?)",
                ).run(
                  d.id,
                  v.type,
                  v.type === "PACKING" ? i.shipmentItemId : i.saleItemId,
                  i.quantity,
                );
            db.prepare(
              "UPDATE export_documents SET status='ISSUED',issued_revision=current_revision,updated_at=CURRENT_TIMESTAMP WHERE id=?",
            ).run(d.id);
          }
          db.prepare(
            "INSERT INTO export_document_events(document_id,revision,action,actor_id,note) VALUES (?,?,?,?,?)",
          ).run(
            d.id,
            d.current_revision,
            action === "issue" ? "ISSUED" : "CANCELLED",
            req.user.id,
            p.data.note,
          );
          audit(
            req.user.id,
            "EXPORT_DOCUMENT_" + action.toUpperCase(),
            "export_document",
            Number(d.id),
            null,
            { revision: d.current_revision, note: p.data.note },
            req.ip,
            req.correlationId,
          );
        });
        res.json({
          message:
            action === "issue"
              ? "Belge kesinleştirildi. Cari hesap değişmedi."
              : "Belge iptal edildi. Cari hesap ve sevkiyat değişmedi.",
        });
      } catch (e) {
        res.status(409).json({ message: (e as Error).message });
      }
    });
}
