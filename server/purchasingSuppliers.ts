// Satınalma uygulamasındaki tedarikçileri "Tedarikçi" etiketli cari olarak aktarma.
// Cari kayıtları satış-pazarlamanın malıdır: satınalma yalnızca kimlik/iletişim bilgisinin kaynağıdır.
// Bakiye, risk limiti, vade, hareketler ve diğer finansal alanlara hiçbir koşulda dokunulmaz.
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { exactNameKey, nameTokens, rankCandidates } from "../src/nameMatch.ts";

export const PURCHASING_SYSTEM = "SATINALMA";
const PER_PAGE = 500;
const MAX_PAGES = 100;
const DEFAULT_TIMEOUT_MS = 15000;

/** Kullanıcıya gösterilecek, anahtar veya ham yanıt içermeyen hata. */
export class PurchasingApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type PurchasingConfig = { url: string; key: string; timeoutMs: number };

/** Ayarlar her istekte ortam değişkeninden okunur; eksik veya geçersizse işlev kapalıdır. */
export function purchasingConfig(): PurchasingConfig | null {
  const url = (process.env.PURCHASING_API_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.PURCHASING_API_KEY || "").trim();
  if (!url || !key) return null;
  try {
    if (!["http:", "https:"].includes(new URL(url).protocol)) return null;
  } catch {
    return null;
  }
  const timeout = Number(process.env.PURCHASING_API_TIMEOUT_MS);
  return { url, key, timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS };
}

const text = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((value) => (value === null || value === undefined ? "" : String(value).replace(/\s+/g, " ").trim()));
const supplierSchema = z.object({
  id: z.number().int().positive(),
  code: text,
  name: text,
  contact_person: text,
  phone: text,
  email: text,
  address: text,
  tax_number: text,
  tax_office: text,
  status: text,
  is_active: z.boolean().nullish(),
  contacts: z
    .array(z.object({ name: text, phone: text, email: text, is_primary: z.boolean().nullish() }))
    .nullish()
    .catch(null),
});
export type PurchasingSupplier = z.infer<typeof supplierSchema>;
const pageSchema = z.object({
  suppliers: z.array(z.unknown()),
  pagination: z.object({ pages: z.number().int().min(0).nullish() }).nullish(),
});

/** Satınalma API'sinin tüm sayfalarını dolaşır. Yalnızca sunucu tarafında çağrılır. */
export async function fetchPurchasingSuppliers(config: PurchasingConfig) {
  const suppliers = new Map<number, PurchasingSupplier>();
  let invalid = 0;
  let page = 1;
  let pages: number;
  do {
    const url = new URL(`${config.url}/api/v1/suppliers`);
    url.search = new URLSearchParams({ page: String(page), per_page: String(PER_PAGE), include: "contacts", include_inactive: "true" }).toString();
    const signal = AbortSignal.timeout(config.timeoutMs);
    let body: unknown;
    try {
      // Yönlendirme izlenmez: anahtar başlığının başka bir adrese taşınmasını önler.
      const response = await fetch(url, { headers: { "X-API-Key": config.key, accept: "application/json" }, redirect: "manual", signal });
      if (response.status === 401 || response.status === 403)
        throw new PurchasingApiError("Satınalma sistemi erişim anahtarını kabul etmedi. Sistem yöneticisinden sunucudaki PURCHASING_API_KEY ayarını kontrol etmesini isteyin.", 502);
      if (response.status === 503)
        throw new PurchasingApiError("Satınalma sistemi tedarikçi paylaşımına şu an kapalı (orada erişim anahtarı tanımlı değil ya da bakımda). Sistem yöneticisine bildirin.", 502);
      if (response.status >= 300 && response.status < 400)
        throw new PurchasingApiError("Satınalma adresi başka bir adrese yönlendiriyor. Sistem yöneticisinden PURCHASING_API_URL ayarını tam ve doğru adresle girmesini isteyin.", 502);
      if (!response.ok) throw new PurchasingApiError(`Satınalma sistemi isteği tamamlayamadı (hata kodu ${response.status}). Biraz sonra yeniden deneyin.`, 502);
      body = await response.json();
    } catch (error) {
      if (error instanceof PurchasingApiError) throw error;
      if (signal.aborted) throw new PurchasingApiError("Satınalma sistemi zamanında yanıt vermedi. Biraz sonra yeniden deneyin.", 504);
      if (error instanceof SyntaxError) throw new PurchasingApiError("Satınalma sisteminden okunamayan bir yanıt geldi. Sistem yöneticisine bildirin.", 502);
      throw new PurchasingApiError("Satınalma sistemine ulaşılamadı. Bağlantıyı veya PURCHASING_API_URL ayarını kontrol edin ve yeniden deneyin.", 502);
    }
    const parsed = pageSchema.safeParse(body);
    if (!parsed.success) throw new PurchasingApiError("Satınalma sisteminden beklenmeyen biçimde yanıt geldi. Sistem yöneticisine bildirin.", 502);
    for (const raw of parsed.data.suppliers) {
      const supplier = supplierSchema.safeParse(raw);
      if (supplier.success) suppliers.set(supplier.data.id, supplier.data);
      else invalid++;
    }
    pages = Math.min(parsed.data.pagination?.pages || 1, MAX_PAGES);
    page++;
  } while (page <= pages);
  return { suppliers: [...suppliers.values()].sort((a, b) => a.id - b.id), invalid };
}

// ---------------------------------------------------------------------------
// Plan (önizleme ve uygulama aynı fonksiyonla hesaplanır)

export type SyncField = "name" | "taxNumber" | "taxOffice" | "phone" | "email" | "address";
/** Güncellenebilecek alanlar ve kolonları. Finansal kolonlar bilerek bu listede yoktur. */
const fieldColumns: Record<SyncField, string> = { name: "name", taxNumber: "tax_number", taxOffice: "tax_office", phone: "phone", email: "email", address: "address" };
const fieldLabels: Record<SyncField, string> = { name: "Ünvan", taxNumber: "Vergi no", taxOffice: "Vergi dairesi", phone: "Telefon", email: "E-posta", address: "Adres" };
const fieldOrder = Object.keys(fieldColumns) as SyncField[];

export type SyncChange = { field: SyncField; label: string; from: string | null; to: string };
export type CustomerRef = { id: number; code: string; name: string };
/** matchedBy "CODE": cari kodu aynı olan aday; kod tek başına aynı firma kanıtı sayılmaz, kullanıcıya sorulur. */
export type SyncCandidate = CustomerRef & { score: number; changes: SyncChange[]; addSupplierTag: boolean; matchedBy?: "CODE" };
export type SyncAction = "CREATE" | "UPDATE" | "UNCHANGED" | "REVIEW" | "CONFLICT" | "SKIP";
export type SyncItem = {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierStatus: string;
  supplierActive: boolean;
  action: SyncAction;
  matchedBy?: "LINK" | "TAX_NUMBER" | "CODE";
  customer?: CustomerRef;
  changes: SyncChange[];
  addSupplierTag: boolean;
  createLink: boolean;
  newCustomer?: { code: string | null; values: Partial<Record<SyncField, string>>; note: string | null };
  candidates: SyncCandidate[];
  reason?: string;
  warnings: string[];
  token: string;
};

type CustomerRow = {
  id: number; code: string; name: string; taxNumber: string | null; taxOffice: string | null; phone: string | null; email: string | null; address: string | null;
  active: number; isTest: number; tags: string | null; linkedSupplierId: number | null;
};

const emailSchema = z.string().email();
const digits = (value: string | null | undefined) => (value || "").replace(/\D/g, "");

/** Tedarikçi kaydını cari alanlarına çevirir; cari kurallarına uymayan değerler aktarılmaz, uyarı olarak döner. */
function supplierValues(supplier: PurchasingSupplier) {
  const warnings: string[] = [];
  const primary = supplier.contacts?.find((c) => c.is_primary) || supplier.contacts?.[0];
  const values: Partial<Record<SyncField, string>> = {};
  if (supplier.name.length >= 2 && supplier.name.length <= 180) values.name = supplier.name;
  else if (supplier.name) warnings.push("Ünvan cari kuralına uymuyor (2–180 karakter); aktarılmadı.");
  const tax = digits(supplier.tax_number);
  if (/^\d{10,11}$/.test(tax)) values.taxNumber = tax;
  else if (supplier.tax_number) warnings.push("Vergi numarası 10–11 hane değil; aktarılmadı ve eşleştirmede kullanılmadı.");
  const limited = (field: SyncField, value: string, max: number) => {
    if (!value) return;
    if (value.length <= max) values[field] = value;
    else warnings.push(`${fieldLabels[field]} çok uzun (en fazla ${max} karakter); aktarılmadı.`);
  };
  limited("taxOffice", supplier.tax_office, 80);
  limited("phone", supplier.phone || primary?.phone || "", 30);
  limited("address", supplier.address, 300);
  const email = supplier.email || primary?.email || "";
  if (email && email.length <= 120 && emailSchema.safeParse(email).success) values.email = email;
  else if (email) warnings.push("E-posta adresi geçersiz; aktarılmadı.");
  const contact = supplier.contact_person || primary?.name || "";
  return { values, warnings, contact };
}

/**
 * Yalnızca caride boş olan alanlar satınalmadan doldurulur. Dolu alanların (ünvan dahil) üzerine hiçbir zaman yazılmaz;
 * satınalmadaki değer farklıysa yalnızca bilgi olarak döner.
 */
function diff(customer: CustomerRow, values: Partial<Record<SyncField, string>>) {
  const changes: SyncChange[] = [];
  const kept: string[] = [];
  for (const field of fieldOrder) {
    const next = values[field];
    if (!next) continue; // Satınalmada boş olan alan carideki bilgiyi silmez.
    const current = (customer[field] ?? "").replace(/\s+/g, " ").trim();
    if (!current) { changes.push({ field, label: fieldLabels[field], from: null, to: next }); continue; }
    const same = field === "taxNumber" ? digits(current) === next : field === "email" ? current.toLocaleLowerCase("tr-TR") === next.toLocaleLowerCase("tr-TR") : current === next;
    if (!same) kept.push(`${fieldLabels[field]} carideki haliyle korunur (satınalmada: ${next}).`);
  }
  return { changes, kept };
}

const hasSupplierTag = (customer: CustomerRow) => (customer.tags || "").split(",").includes("SUPPLIER");
const ref = (c: CustomerRow): CustomerRef => ({ id: c.id, code: c.code, name: c.name });
const supplierInactiveReason = (s: PurchasingSupplier) => (s.status === "blacklisted" ? "Satınalmada kara listede" : s.is_active === false ? "Satınalmada pasif" : "");

export function buildSupplierPlan(db: DatabaseSync, suppliers: PurchasingSupplier[]): SyncItem[] {
  const customers = db.prepare(`SELECT c.id,c.code,c.name,c.tax_number taxNumber,c.tax_office taxOffice,c.phone,c.email,c.address,c.active,c.is_test isTest,
    (SELECT GROUP_CONCAT(tag) FROM customer_tags ct WHERE ct.customer_id=c.id) tags, l.purchasing_supplier_id linkedSupplierId
    FROM customers c LEFT JOIN customer_supplier_links l ON l.customer_id=c.id`).all() as CustomerRow[];
  const byLink = new Map(customers.filter((c) => c.linkedSupplierId !== null).map((c) => [c.linkedSupplierId!, c]));
  const byCode = new Map(customers.map((c) => [c.code, c]));
  const usable = (c: CustomerRow) => c.active === 1 && c.isTest === 0;
  const nameIndex = customers.filter((c) => usable(c) && c.linkedSupplierId === null).map((c) => ({ item: c, tokens: nameTokens(c.name), key: exactNameKey(c.name) }));

  const items: SyncItem[] = suppliers.map((supplier) => {
    const { values, warnings, contact } = supplierValues(supplier);
    const base = {
      supplierId: supplier.id, supplierCode: supplier.code, supplierName: supplier.name || `Tedarikçi #${supplier.id}`,
      supplierStatus: supplier.status || "", supplierActive: supplier.is_active !== false,
      changes: [] as SyncChange[], addSupplierTag: false, createLink: false, candidates: [] as SyncCandidate[], warnings, token: "",
    };
    if (supplier.status === "pending") warnings.push("Satınalmada onay bekliyor.");
    const closed = supplierInactiveReason(supplier);

    // 1) Kalıcı bağ → 2) vergi numarası otomatik eşleştirir. Cari kodu ve ad benzerliği yalnızca aday önerir; karar kullanıcınındır.
    let match: CustomerRow | undefined;
    let matchedBy: SyncItem["matchedBy"];
    let conflict = "";
    let codeCandidate: CustomerRow | undefined;
    const linked = byLink.get(supplier.id);
    if (linked) {
      match = linked;
      matchedBy = "LINK";
    } else if (values.taxNumber) {
      const same = customers.filter((c) => usable(c) && digits(c.taxNumber) === values.taxNumber);
      const free = same.filter((c) => c.linkedSupplierId === null);
      if (free.length === 1) { match = free[0]; matchedBy = "TAX_NUMBER"; }
      else if (free.length > 1) conflict = `Bu vergi numarası ${free.length} ayrı caride kayıtlı (${free.map((c) => c.code).join(", ")}); hangisi olduğuna karar verilemedi.`;
      else if (same.length) conflict = `Bu vergi numarası başka bir satınalma tedarikçisine bağlı caride kayıtlı (${same[0].code} · ${same[0].name}).`;
    }
    if (!match && !conflict && supplier.code) {
      const coded = byCode.get(supplier.code);
      if (coded) {
        if (coded.linkedSupplierId !== null) conflict = `${coded.code} kodu başka bir satınalma tedarikçisine bağlı caride kullanılıyor (${coded.name}).`;
        else if (!coded.active) conflict = `${coded.code} kodu pasif bir caride kullanılıyor (${coded.name}); yeni cari açılamaz.`;
        else if (coded.isTest) conflict = `${coded.code} kodu bir test carisinde kullanılıyor (${coded.name}); yeni cari açılamaz.`;
        else if (values.taxNumber && digits(coded.taxNumber) && digits(coded.taxNumber) !== values.taxNumber) conflict = `${coded.code} kodlu cari (${coded.name}) farklı bir vergi numarasına sahip; aynı firma olduğu doğrulanamadı.`;
        else codeCandidate = coded;
      }
    }

    if (conflict) return { ...base, action: "CONFLICT", reason: conflict };
    if (match) {
      const customer = ref(match);
      if (closed) return { ...base, action: "SKIP", matchedBy, customer, reason: `${closed}; bağlı cariye dokunulmadı.` };
      if (!match.active) return { ...base, action: "SKIP", matchedBy, customer, reason: "Bağlı cari pasif; yeniden açılmadı ve güncellenmedi." };
      const { changes, kept } = diff(match, values);
      warnings.push(...kept);
      const addSupplierTag = !hasSupplierTag(match);
      const createLink = matchedBy !== "LINK";
      const action: SyncAction = changes.length || addSupplierTag || createLink ? "UPDATE" : "UNCHANGED";
      return { ...base, action, matchedBy, customer, changes, addSupplierTag, createLink };
    }
    if (closed) return { ...base, action: "SKIP", reason: `${closed}; yeni cari açılmaz.` };
    if (!values.name) return { ...base, action: "CONFLICT", reason: "Tedarikçinin ünvanı eksik veya geçersiz; cari açılamaz." };
    const codeUsable = !codeCandidate && supplier.code.length >= 2 && supplier.code.length <= 40;
    if (codeCandidate) warnings.push(`${supplier.code} kodu ${codeCandidate.name} carisinde kullanılıyor; yeni cari açılırsa otomatik cari kodu verilecek.`);
    else if (supplier.code && !codeUsable) warnings.push("Tedarikçi kodu cari kodu olarak kullanılamıyor; otomatik cari kodu verilecek.");
    const note = contact ? `Satınalmadan aktarıldı. Yetkili: ${contact}`.slice(0, 1000) : "Satınalmadan aktarıldı.";
    const newCustomer = { code: codeUsable ? supplier.code : null, values, note };
    const byName = rankCandidates(values.name, nameIndex, 3)
      .filter((c) => c.score >= 0.5 && c.item.id !== codeCandidate?.id)
      .map(({ item, score }): SyncCandidate => ({ ...ref(item), score: Math.round(score * 100) / 100, changes: diff(item, values).changes, addSupplierTag: !hasSupplierTag(item) }));
    const candidates: SyncCandidate[] = codeCandidate
      ? [{ ...ref(codeCandidate), score: 1, matchedBy: "CODE" as const, changes: diff(codeCandidate, values).changes, addSupplierTag: !hasSupplierTag(codeCandidate) }, ...byName].slice(0, 3)
      : byName;
    if (candidates.length)
      return { ...base, action: "REVIEW", newCustomer, candidates, reason: codeCandidate
        ? `Cari kodu aynı olan bir cari var (${codeCandidate.code} · ${codeCandidate.name}). Kod tek başına aynı firma olduğunu göstermez: aynı firma ise eşleştirin, değilse yeni cari açın.`
        : "Benzer adlı cari var. Aynı firma ise eşleştirin, değilse yeni cari açın." };
    return { ...base, action: "CREATE", newCustomer };
  });

  // Aynı cariye birden fazla tedarikçi düşüyorsa (kalıcı bağ hariç) hiçbirini otomatik bağlama.
  const claims = new Map<number, SyncItem[]>();
  for (const item of items) if (item.customer && item.matchedBy && item.matchedBy !== "LINK" && (item.action === "UPDATE" || item.action === "UNCHANGED")) claims.set(item.customer.id, [...(claims.get(item.customer.id) || []), item]);
  for (const group of claims.values()) {
    if (group.length < 2) continue;
    for (const item of group) Object.assign(item, { action: "CONFLICT", changes: [], addSupplierTag: false, createLink: false, reason: `Birden fazla satınalma tedarikçisi aynı cariyle eşleşiyor (${item.customer!.code} · ${item.customer!.name}).` });
  }
  // Aynı kodla yeni açılacak iki tedarikçi olamaz.
  const newCodes = new Map<string, SyncItem[]>();
  for (const item of items) if ((item.action === "CREATE" || item.action === "REVIEW") && item.newCustomer?.code) newCodes.set(item.newCustomer.code, [...(newCodes.get(item.newCustomer.code) || []), item]);
  for (const [code, group] of newCodes) if (group.length > 1) for (const item of group) Object.assign(item, { action: "CONFLICT", newCustomer: undefined, candidates: [], reason: `Satınalmada ${code} kodu birden fazla tedarikçide var; cari açılmadı.` });

  for (const item of items) item.token = itemToken(item);
  return items;
}

/** Önizlemede gösterilen kalemin özeti; uygula adımında değiştiyse kalem uygulanmaz. */
function itemToken(item: SyncItem) {
  const { token: _token, warnings: _warnings, ...rest } = item;
  void _token;
  void _warnings;
  return createHash("sha256").update(JSON.stringify(rest)).digest("hex").slice(0, 24);
}

export function summarize(items: SyncItem[]) {
  const counts: Record<SyncAction, number> = { CREATE: 0, UPDATE: 0, UNCHANGED: 0, REVIEW: 0, CONFLICT: 0, SKIP: 0 };
  for (const item of items) counts[item.action]++;
  return counts;
}

// ---------------------------------------------------------------------------
// Uygulama

export const applySchema = z.object({
  items: z
    .array(z.object({ supplierId: z.number().int().positive(), token: z.string().min(1).max(64), choice: z.union([z.literal("CREATE"), z.number().int().positive()]).optional() }))
    .min(1)
    .max(5000),
});
export type ApplyDecision = z.infer<typeof applySchema>["items"][number];

export type ApplyHooks = {
  /** Yeni cariyi mevcut cari açma akışıyla açar (denetim kaydı dahil). */
  createCustomer: (input: { name: string; code?: string; codeSource: "AUTO" | "EXTERNAL"; externalSystem?: string; externalId?: string; taxNumber?: string; taxOffice?: string; phone?: string; email?: string; address?: string; note?: string }) => { id: number; code: string };
  audit: (action: string, entityId: number | string, oldValue: unknown, newValue: unknown) => void;
  actorId: number;
};

export type ApplyResult = {
  created: { supplierId: number; customerId: number; code: string; name: string }[];
  updated: { supplierId: number; customerId: number; code: string; name: string; fields: string[]; tagAdded: boolean; linked: boolean }[];
  skipped: { supplierId: number; name: string; reason: string }[];
};

/** Kullanıcının onayladığı kalemleri yeniden hesaplanan plana göre uygular. Çağıran taraf transaction açmalıdır. */
export function applySupplierPlan(db: DatabaseSync, plan: SyncItem[], decisions: ApplyDecision[], hooks: ApplyHooks): ApplyResult {
  const result: ApplyResult = { created: [], updated: [], skipped: [] };
  const byId = new Map(plan.map((item) => [item.supplierId, item]));
  const addTag = db.prepare("INSERT OR IGNORE INTO customer_tags (customer_id,tag) VALUES (?,'SUPPLIER')");
  const link = db.prepare(`INSERT INTO customer_supplier_links (purchasing_supplier_id,customer_id,supplier_code,linked_by,last_synced_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(purchasing_supplier_id) DO UPDATE SET supplier_code=excluded.supplier_code,last_synced_at=CURRENT_TIMESTAMP`);
  const linkedCustomer = db.prepare("SELECT purchasing_supplier_id id FROM customer_supplier_links WHERE customer_id=?");
  const seen = new Set<number>();

  const updateExisting = (item: SyncItem, matchedBy: string, customer: CustomerRef, changes: SyncChange[], tag: boolean, createLink: boolean) => {
    const existingLink = linkedCustomer.get(customer.id) as { id: number } | undefined;
    if (existingLink && existingLink.id !== item.supplierId) return result.skipped.push({ supplierId: item.supplierId, name: item.supplierName, reason: "Cari bu arada başka bir tedarikçiye bağlandı; yeniden önizleyin." });
    const columns = changes.map((change) => fieldColumns[change.field]);
    if (changes.length) {
      const previous = db.prepare(`SELECT ${columns.join(",")} FROM customers WHERE id=?`).get(customer.id);
      db.prepare(`UPDATE customers SET ${columns.map((column) => `${column}=?`).join(",")} WHERE id=?`).run(...changes.map((change) => change.to), customer.id);
      hooks.audit("CUSTOMER_PURCHASING_SYNCED", customer.id, { ...previous, matchedBy }, { ...Object.fromEntries(changes.map((change) => [fieldColumns[change.field], change.to])), purchasingSupplierId: item.supplierId, supplierTagAdded: tag });
    } else if (tag || createLink) hooks.audit("CUSTOMER_PURCHASING_SYNCED", customer.id, { matchedBy }, { purchasingSupplierId: item.supplierId, supplierTagAdded: tag, linked: createLink });
    if (tag) addTag.run(customer.id);
    link.run(item.supplierId, customer.id, item.supplierCode || null, hooks.actorId);
    const name = changes.find((change) => change.field === "name")?.to || customer.name;
    result.updated.push({ supplierId: item.supplierId, customerId: customer.id, code: customer.code, name, fields: changes.map((change) => change.label), tagAdded: tag, linked: createLink });
  };

  for (const decision of decisions) {
    if (seen.has(decision.supplierId)) continue;
    seen.add(decision.supplierId);
    const item = byId.get(decision.supplierId);
    if (!item) { result.skipped.push({ supplierId: decision.supplierId, name: `Tedarikçi #${decision.supplierId}`, reason: "Satınalmada artık bulunamadı." }); continue; }
    if (item.token !== decision.token) { result.skipped.push({ supplierId: item.supplierId, name: item.supplierName, reason: "Önizlemeden sonra satınalmada veya carilerde değişiklik oldu; yeniden önizleyip kontrol edin." }); continue; }
    if (item.action === "UPDATE") updateExisting(item, item.matchedBy || "", item.customer!, item.changes, item.addSupplierTag, item.createLink);
    else if (item.action === "CREATE" || (item.action === "REVIEW" && decision.choice === "CREATE")) {
      const values = item.newCustomer!.values;
      const created = hooks.createCustomer({
        name: values.name!, code: item.newCustomer!.code || undefined, codeSource: item.newCustomer!.code ? "EXTERNAL" : "AUTO",
        externalSystem: PURCHASING_SYSTEM, externalId: String(item.supplierId),
        taxNumber: values.taxNumber, taxOffice: values.taxOffice, phone: values.phone, email: values.email, address: values.address, note: item.newCustomer!.note || undefined,
      });
      link.run(item.supplierId, created.id, item.supplierCode || null, hooks.actorId);
      result.created.push({ supplierId: item.supplierId, customerId: created.id, code: created.code, name: values.name! });
    } else if (item.action === "REVIEW" && typeof decision.choice === "number") {
      const candidate = item.candidates.find((c) => c.id === decision.choice);
      if (!candidate) result.skipped.push({ supplierId: item.supplierId, name: item.supplierName, reason: "Seçilen cari önerilen eşleşmeler arasında değil." });
      else updateExisting(item, "USER_CHOICE", candidate, candidate.changes, candidate.addSupplierTag, true);
    } else if (item.action === "REVIEW") result.skipped.push({ supplierId: item.supplierId, name: item.supplierName, reason: "Benzer adlı cari için karar verilmedi." });
    else if (item.action !== "UNCHANGED") result.skipped.push({ supplierId: item.supplierId, name: item.supplierName, reason: item.reason || "Uygulanacak değişiklik yok." });
  }
  return result;
}
