import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { CheckCircle2, RefreshCw, Search, Truck } from "lucide-react";
import { api } from "./api";
import { matchesWords } from "./search";

// Satınalma uygulamasındaki tedarikçileri "Tedarikçi" etiketli cari olarak aktarır.
// Önce önizleme gösterilir; hiçbir şey kullanıcı "Uygula" demeden kaydedilmez.

type Change = { field: string; label: string; from: string | null; to: string };
type CustomerRef = { id: number; code: string; name: string };
type Candidate = CustomerRef & { score: number; changes: Change[]; addSupplierTag: boolean; matchedBy?: "CODE" };
type Action = "CREATE" | "UPDATE" | "UNCHANGED" | "REVIEW" | "CONFLICT" | "SKIP";
type Item = {
  supplierId: number; supplierCode: string; supplierName: string; supplierStatus: string; supplierActive: boolean;
  action: Action; matchedBy?: "LINK" | "TAX_NUMBER" | "CODE"; customer?: CustomerRef; changes: Change[]; addSupplierTag: boolean; createLink: boolean;
  newCustomer?: { code: string | null; values: Record<string, string | undefined>; note: string | null };
  candidates: Candidate[]; reason?: string; warnings: string[]; token: string;
};
type Preview = { items: Item[]; counts: Record<Action, number>; total: number; invalid: number; fetchedAt: string };
type Result = {
  message: string;
  created: { supplierId: number; customerId: number; code: string; name: string }[];
  updated: { supplierId: number; customerId: number; code: string; name: string; fields: string[]; tagAdded: boolean; linked: boolean }[];
  skipped: { supplierId: number; name: string; reason: string }[];
};
/** "SKIP" = karar verilmedi; "CREATE" = yeni cari; sayı = bu cariyle eşleştir. */
type ReviewChoice = "SKIP" | "CREATE" | number;

const matchLabels: Record<string, string> = { LINK: "Daha önce bağlanmış", TAX_NUMBER: "Vergi numarası aynı", CODE: "Cari kodu aynı" };
const views: [string, string, Action[]][] = [
  ["TODO", "Yapılacaklar", ["CREATE", "UPDATE", "REVIEW"]],
  ["CREATE", "Eklenecek", ["CREATE"]],
  ["UPDATE", "Güncellenecek", ["UPDATE"]],
  ["REVIEW", "Kontrol edin", ["REVIEW"]],
  ["CONFLICT", "Çakışan", ["CONFLICT"]],
  ["SKIP", "Atlanan", ["SKIP"]],
  ["UNCHANGED", "Değişiklik yok", ["UNCHANGED"]],
  ["ALL", "Tümü", ["CREATE", "UPDATE", "REVIEW", "CONFLICT", "SKIP", "UNCHANGED"]],
];

function Changes({ changes, tag, link }: { changes: Change[]; tag: boolean; link: boolean }) {
  if (!changes.length && !tag && !link) return <small>Değişiklik yok</small>;
  return (
    <ul className="import-skipped">
      {changes.map((c) => <li key={c.field}><b>{c.label}:</b> {c.to} <small>(caride boştu)</small></li>)}
      {tag && <li><b>Cari türü:</b> Tedarikçi eklenecek</li>}
      {link && <li>Satınalma kaydına kalıcı olarak bağlanacak</li>}
    </ul>
  );
}

export function SupplierSync() {
  const [status, setStatus] = useState<{ configured: boolean; links: number; message?: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [choices, setChoices] = useState<Record<number, ReviewChoice>>({});
  const [view, setView] = useState("TODO");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    api<{ configured: boolean; links: number; message?: string }>("/customers/purchasing-sync/status").then(setStatus).catch((e) => setError(e.message));
  }, []);

  const load = async () => {
    setBusy("preview");
    setError("");
    setResult(null);
    try {
      const response = await api<Preview>("/customers/purchasing-sync/preview", { method: "POST", body: "{}" });
      setPreview(response);
      setExcluded(new Set());
      setChoices({});
      setView(response.counts.CREATE + response.counts.UPDATE + response.counts.REVIEW ? "TODO" : "ALL");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const items = useMemo(() => preview?.items || [], [preview]);
  const isSelected = (item: Item) =>
    item.action === "REVIEW" ? (choices[item.supplierId] ?? "SKIP") !== "SKIP" : (item.action === "CREATE" || item.action === "UPDATE") && !excluded.has(item.supplierId);
  const selected = items.filter(isSelected);
  const undecided = items.filter((item) => item.action === "REVIEW" && (choices[item.supplierId] ?? "SKIP") === "SKIP").length;
  const actions = views.find(([key]) => key === view)?.[2] || [];
  const visible = items.filter((item) => actions.includes(item.action) && matchesWords([item.supplierName, item.supplierCode, item.customer?.name, item.customer?.code].filter(Boolean).join(" "), query));

  const apply = async () => {
    setBusy("apply");
    setError("");
    try {
      const response = await api<Result>("/customers/purchasing-sync/apply", {
        method: "POST",
        body: JSON.stringify({ items: selected.map((item) => ({ supplierId: item.supplierId, token: item.token, ...(item.action === "REVIEW" ? { choice: choices[item.supplierId] } : {}) })) }),
      });
      setResult(response);
      setPreview(null);
      setStatus((current) => (current ? { ...current, links: current.links + response.created.length + response.updated.filter((u) => u.linked).length } : current));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const toggle = (id: number) => {
    const next = new Set(excluded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExcluded(next);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">CARİ YÖNETİMİ</span>
          <h1>Satınalmadan tedarikçileri çek</h1>
          <p>Satınalma sistemindeki tedarikçileri “Tedarikçi” türünde cari olarak ekleyin veya mevcut carilerin boş kalan bilgilerini tamamlayın. Carideki dolu bilgilerin (ünvan dahil) üzerine yazılmaz. Önce ne yapılacağını görürsünüz; siz onaylamadan hiçbir şey kaydedilmez. Bakiye, risk limiti, vade ve cari hareketleri hiçbir zaman değişmez.</p>
        </div>
        <NavLink className="mini-btn" to="/musteriler">Carilere dön</NavLink>
      </div>
      {error && <div className="error-box" role="alert">{error}</div>}
      {status && !status.configured && (
        <section className="panel import-drop">
          <Truck />
          <h2>Satınalma bağlantısı henüz kurulmamış</h2>
          <p>{status.message || "Sistem yöneticisinin sunucuda satınalma bağlantı ayarlarını yapması gerekir."} Ayar yapıldıktan sonra bu sayfayı yenileyin.</p>
        </section>
      )}
      {result && (
        <section className="panel import-result">
          <div className="advance-covered"><CheckCircle2 /><div><b>{result.message}</b><p>Eklenen ve güncellenen cariler Cariler ekranında “Tedarikçiler” süzgecinde görünür.</p></div></div>
          {result.created.length > 0 && <><h3>Eklenen cariler</h3><ul className="import-skipped">{result.created.map((x) => <li key={x.supplierId}><NavLink to={`/musteriler/${x.customerId}`}><b>{x.name}</b></NavLink> — {x.code}</li>)}</ul></>}
          {result.updated.length > 0 && <><h3>Güncellenen cariler</h3><ul className="import-skipped">{result.updated.map((x) => <li key={x.supplierId}><NavLink to={`/musteriler/${x.customerId}`}><b>{x.name}</b></NavLink> — {[x.fields.join(", "), x.tagAdded && "Tedarikçi türü eklendi", x.linked && "satınalmaya bağlandı"].filter(Boolean).join(" · ") || "bilgiler aynı"}</li>)}</ul></>}
          {result.skipped.length > 0 && <><h3>Atlananlar</h3><ul className="import-skipped">{result.skipped.map((x) => <li key={x.supplierId}><b>{x.name}</b> — {x.reason}</li>)}</ul></>}
          <div className="head-actions"><NavLink className="primary-btn" to="/musteriler?tur=SUPPLIER">Tedarikçi carileri gör</NavLink><button type="button" className="mini-btn" disabled={Boolean(busy)} onClick={load}><RefreshCw /> Yeniden kontrol et</button></div>
        </section>
      )}
      {status?.configured && !preview && !result && (
        <section className="panel import-drop">
          <Truck />
          <h2>Satınalmadaki tedarikçi listesini getirin</h2>
          <p>Liste satınalma sisteminden alınır ve carilerinizle karşılaştırılır: daha önce bağlanmış cari ve aynı vergi numarası otomatik eşleşir. Yalnızca cari kodu aynı olan veya adı benzeyen cariler otomatik birleştirilmez; size sorulur. Eşleşen caride yalnızca boş alanlar doldurulur.{status.links ? ` Şu an ${status.links} cari satınalmaya bağlı.` : ""}</p>
          <button type="button" className="primary-btn" disabled={Boolean(busy)} onClick={load}><RefreshCw /> {busy === "preview" ? "Tedarikçiler getiriliyor…" : "Tedarikçileri getir ve karşılaştır"}</button>
        </section>
      )}
      {preview && (
        <section className="panel">
          <div className="import-summary">
            <div><small>Eklenecek</small><b>{preview.counts.CREATE}</b></div>
            <div><small>Güncellenecek</small><b>{preview.counts.UPDATE}</b></div>
            <div><small>Kontrol edin</small><b>{preview.counts.REVIEW}</b></div>
            <div><small>Çakışan</small><b>{preview.counts.CONFLICT}</b></div>
            <div><small>Atlanan</small><b>{preview.counts.SKIP}</b></div>
            <div><small>Değişiklik yok</small><b>{preview.counts.UNCHANGED}</b></div>
            <button className="primary-btn" disabled={Boolean(busy) || !selected.length} onClick={apply}>{busy === "apply" ? "Uygulanıyor…" : `Seçilen ${selected.length} kalemi uygula`}</button>
          </div>
          {undecided > 0 && (
            <div className="review-warning">
              <span><b>{undecided} tedarikçi için karar bekleniyor.</b> Sistemde adı benzeyen bir cari var. Aynı firma ise listeden o cariyi seçin, farklı firma ise “Yeni cari aç”ı seçin. Karar vermediklerinize dokunulmaz.</span>
              {view !== "REVIEW" && <button type="button" className="mini-btn" onClick={() => setView("REVIEW")}>Karar bekleyenleri göster</button>}
            </div>
          )}
          {preview.invalid > 0 && <p className="info-note">Satınalmadan gelen {preview.invalid} kayıt okunamadı ve listeye alınmadı.</p>}
          <div className="toolbar import-toolbar">
            <div className="chip-filters">
              {views.map(([key, label, kinds]) => (
                <button key={key} type="button" className={view === key ? "active" : ""} onClick={() => setView(key)}>{label} ({items.filter((item) => kinds.includes(item.action)).length})</button>
              ))}
            </div>
            <label className="search-input"><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tedarikçi veya cari ara…" /></label>
            <button type="button" className="mini-btn" disabled={Boolean(busy)} onClick={load}><RefreshCw /> Yeniden getir</button>
          </div>
          <div className="table-wrap">
            <table className="import-table">
              <thead><tr><th /><th>Satınalmadaki tedarikçi</th><th>Cari</th><th>Yapılacak</th><th>Durum</th></tr></thead>
              <tbody>
                {visible.map((item) => {
                  const choice = choices[item.supplierId] ?? "SKIP";
                  const candidate = typeof choice === "number" ? item.candidates.find((c) => c.id === choice) : undefined;
                  const toggleable = item.action === "CREATE" || item.action === "UPDATE";
                  return (
                    <tr key={item.supplierId} className={isSelected(item) ? "" : "muted-row"}>
                      <td><input type="checkbox" aria-label={`${item.supplierName} uygulansın`} disabled={!toggleable} checked={isSelected(item)} onChange={() => toggle(item.supplierId)} /></td>
                      <td><b>{item.supplierName}</b><small>{[item.supplierCode, item.supplierStatus === "pending" && "onay bekliyor", item.supplierStatus === "blacklisted" && "kara listede", !item.supplierActive && "pasif"].filter(Boolean).join(" · ")}</small></td>
                      <td>
                        {item.action === "REVIEW" ? (
                          <select className="match-select" aria-label={`${item.supplierName} için karar`} value={String(choice)} onChange={(e) => setChoices({ ...choices, [item.supplierId]: e.target.value === "SKIP" || e.target.value === "CREATE" ? e.target.value : Number(e.target.value) })}>
                            <option value="SKIP">Karar verin (şimdilik atla)</option>
                            <option value="CREATE">+ Farklı firma, yeni cari aç</option>
                            {item.candidates.map((c) => <option key={c.id} value={c.id}>Aynı firma: {c.name} · {c.code} {c.matchedBy === "CODE" ? "(cari kodu aynı)" : `(%${Math.round(c.score * 100)})`}</option>)}
                          </select>
                        ) : item.customer ? (
                          <><NavLink to={`/musteriler/${item.customer.id}`}><b>{item.customer.name}</b></NavLink><small>{item.customer.code}{item.matchedBy ? ` · ${matchLabels[item.matchedBy]}` : ""}</small></>
                        ) : item.newCustomer ? (
                          <small>Yeni cari{item.newCustomer.code ? ` · kod ${item.newCustomer.code}` : " · otomatik kod"}</small>
                        ) : "—"}
                      </td>
                      <td>
                        {item.action === "UPDATE" && <Changes changes={item.changes} tag={item.addSupplierTag} link={item.createLink} />}
                        {(item.action === "CREATE" || (item.action === "REVIEW" && choice === "CREATE")) && (
                          <small>{[item.newCustomer?.values.taxNumber && `VKN ${item.newCustomer.values.taxNumber}`, item.newCustomer?.values.phone, item.newCustomer?.values.email].filter(Boolean).join(" · ") || "Yalnızca ünvan"} · Tedarikçi türünde açılır</small>
                        )}
                        {candidate && <Changes changes={candidate.changes} tag={candidate.addSupplierTag} link />}
                        {item.action === "REVIEW" && choice === "SKIP" && <small>{item.reason}</small>}
                        {(item.action === "CONFLICT" || item.action === "SKIP") && <small>{item.reason}</small>}
                        {item.action === "UNCHANGED" && <small>Bilgiler zaten aynı</small>}
                        {item.warnings.length > 0 && <ul className="import-skipped">{item.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
                      </td>
                      <td>
                        {item.action === "CREATE" && <span className="import-chip ok">Eklenecek</span>}
                        {item.action === "UPDATE" && <span className="import-chip ok">Güncellenecek</span>}
                        {item.action === "REVIEW" && <span className="import-chip warn">{choice === "SKIP" ? "Benzer cari var · kontrol edin" : choice === "CREATE" ? "Yeni cari (onaylandı)" : "Eşleştirme (onaylandı)"}</span>}
                        {item.action === "CONFLICT" && <span className="import-chip bad">Çakışma</span>}
                        {item.action === "SKIP" && <span className="import-chip skip">Atlanacak</span>}
                        {item.action === "UNCHANGED" && <span className="import-chip skip">Değişiklik yok</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!visible.length && <div className="empty-inline"><span>Bu süzgeçte tedarikçi yok.</span></div>}
        </section>
      )}
    </>
  );
}
