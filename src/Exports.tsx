import { documentTotals } from "./exportCalculations";
import { useState, type FormEvent, useRef } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { api } from "./api";
import { BusinessNavLink as NavLink } from "./BusinessFilterControls";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import { companies } from "./companies";
import { businessToday } from "./businessDate";
import { ForeignPaymentEditor } from "./ForeignPaymentEditor";
import { foreignTermsEnglish } from "./foreignPayments";
import { useUnsavedChanges } from "./useUnsavedChanges";
import { UnsavedChangesDialog } from "./UnsavedChangesDialog";
import {
  documentLabels,
  type ExportDocumentType,
  type ExportFile,
  type ExportFileDetail,
  type ExportDocumentDetail,
  type ExportPayload,
  type ExportLine,
} from "./exportTypes";
import type { Customer, Sale } from "./types";
import { money } from "./types";
import { useNavigationUser } from "./navigationUser";
const labels = {
  DRAFT_SAVED: "Taslak kaydedildi",
  ISSUED: "Kesinleştirildi",
  CANCELLED: "İptal edildi",
};
export function ExportScreen() {
  const { id } = useParams(),
    loc = useLocation();
  if (loc.pathname === "/ihracat-dosyalari/yeni") return <NewFile />;
  if (loc.pathname.startsWith("/ihracat-belgeleri/"))
    return (
      <Document id={Number(id)} print={loc.pathname.endsWith("/yazdir")} />
    );
  if (id)
    return (
      <FileDetail
        id={Number(id)}
        create={loc.pathname.endsWith("/belge-yeni")}
      />
    );
  return <Files />;
}
function Files() {
  const r = useRemoteResource<ExportFile[]>("/export-files"),
    [search, setSearch] = useState("");
  const user = useNavigationUser();
  return (
    <>
      <header className="page-head">
        <div>
          <h1>İhracat dosyaları</h1>
          <p>Teklif, sipariş ve sevkiyatları bağlı belgelerle takip edin.</p>
        </div>
        <div className="button-row">
          <NavLink className="mini-btn" to="/katalog-gorselleri">
            Katalog görsellerini eşleştir
          </NavLink>
          <NavLink className="mini-btn" to="/ihracat-ayarlar">
            Firma ve şablon ayarları
          </NavLink>
          {user &&
            user.responsibilityScope !== "SPARE_PART" &&
            ["ADMIN", "SALES"].includes(user.role) && (
              <NavLink className="primary-btn" to="/ihracat-dosyalari/yeni">
                Yeni dosya
              </NavLink>
            )}
        </div>
      </header>
      <section className="panel pad">
        <label className="field">
          Dosya / cari ara
          <input value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </section>
      <ListLoadStatus {...r} onRetry={r.reload} />
      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Dosya</th>
              <th>Alıcı</th>
              <th>Şirket</th>
              <th>Para birimi</th>
            </tr>
          </thead>
          <tbody>
            {(r.data || [])
              .filter((f) =>
                (f.number + f.title + f.customerName)
                  .toLocaleLowerCase("tr")
                  .includes(search.toLocaleLowerCase("tr")),
              )
              .map((f) => (
                <tr key={f.id}>
                  <td>
                    <NavLink to={`/ihracat-dosyalari/${f.id}`}>
                      {f.number} · {f.title}
                    </NavLink>
                  </td>
                  <td>
                    <NavLink to={`/musteriler/${f.customerId}`}>
                      {f.customerName}
                    </NavLink>
                  </td>
                  <td>{companies[f.company].name}</td>
                  <td>{f.currency}</td>
                </tr>
              ))}
          </tbody>
        </table>
        {r.data?.length === 0 && (
          <p className="empty-inline">Henüz ihracat dosyası yok.</p>
        )}
      </section>
    </>
  );
}
function NewFile() {
  const [params] = useSearchParams(),
    nav = useNavigate(),
    user = useNavigationUser();
  const [customerId, setCustomer] = useState(
      Number(params.get("customerId") || 0),
    ),
    [currency, setCurrency] = useState(params.get("currency") || "EUR"),
    [title, setTitle] = useState(""),
    [saleIds, setSales] = useState<number[]>(
      params.get("saleId") ? [Number(params.get("saleId"))] : [],
    ),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const buyers = useRemoteResource<Customer[]>(
      "/customers?market=FOREIGN&leadSource=ALL",
    ),
    sales = useRemoteResource<Sale[]>(
      "/sales?market=FOREIGN&orderKind=ALL&leadSource=ALL",
    );
  const eligible = (sales.data || []).filter(
    (s) =>
      s.customerId === customerId &&
      s.currency === currency &&
      ["APPROVED", "COMPLETED"].includes(s.status) &&
      s.canManage !== false,
  );
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ id: number }>("/export-files", {
        method: "POST",
        body: JSON.stringify({
          customerId,
          currency,
          title,
          saleIds: saleIds.filter((id) => eligible.some((s) => s.id === id)),
          quoteId: params.get("quoteId") ? Number(params.get("quoteId")) : null,
          quoteRevision: params.get("quoteRevision")
            ? Number(params.get("quoteRevision"))
            : null,
        }),
      });
      nav(
        `/ihracat-dosyalari/${r.id}?company=${params.get("company") || "CELMAK"}`,
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (
    !user ||
    user.responsibilityScope === "SPARE_PART" ||
    !["ADMIN", "SALES"].includes(user.role)
  )
    return <p className="info-note">Dosya hazırlama yetkiniz yok.</p>;
  return (
    <>
      <h1>Yeni ihracat dosyası</h1>
      <p className="info-note">
        Aynı şirket, alıcı ve para birimindeki ana mamul ve yedek parça
        siparişlerini birlikte seçebilirsiniz. Belgeler yeni borç, tahsilat veya
        sevkiyat oluşturmaz.
      </p>
      <ListLoadStatus
        loading={buyers.loading || sales.loading}
        error={buyers.error || sales.error}
        onRetry={() => {
          buyers.reload();
          sales.reload();
        }}
      />
      <form onSubmit={save} className="panel pad">
        <fieldset disabled={busy}>
          <div className="form-grid">
            <label className="field">
              Dosya adı
              <input
                required
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="field">
              Alıcı
              <select
                required
                disabled={!!params.get("quoteId")}
                value={customerId}
                onChange={(e) => {
                  setCustomer(Number(e.target.value));
                  setSales([]);
                }}
              >
                <option value="0">Seçin</option>
                {(buyers.data || [])
                  .filter((c) => c.isForeign && c.active !== 0)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Para birimi
              <select
                disabled={!!params.get("quoteId")}
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value);
                  setSales([]);
                }}
              >
                {["TRY", "EUR", "USD"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <h2>Onaylı siparişler</h2>
          {eligible.map((s) => (
            <label key={s.id} className="export-check">
              <input
                type="checkbox"
                checked={saleIds.includes(s.id)}
                onChange={(e) =>
                  setSales((ids) =>
                    e.target.checked
                      ? [...ids, s.id]
                      : ids.filter((id) => id !== s.id),
                  )
                }
              />
              {s.number} ·{" "}
              {s.orderKind === "MACHINE" ? "Ana mamul" : "Yedek parça"} ·{" "}
              {money(s.grandTotal, s.currency)}
            </label>
          ))}
          {!eligible.length && (
            <p>Bu alıcı ve para biriminde uygun sipariş yok.</p>
          )}
          {params.get("quoteId") && (
            <p>
              Kaynak teklif: #{params.get("quoteId")} / R
              {params.get("quoteRevision")}. Siparişsiz dosyada yalnızca
              proforma hazırlanabilir.
            </p>
          )}
          <button
            className="primary-btn"
            disabled={(!saleIds.length && !params.get("quoteId")) || busy}
          >
            Dosyayı oluştur
          </button>
        </fieldset>
        {message && (
          <p role="alert" className="info-note">
            {message}
          </p>
        )}
      </form>
    </>
  );
}
function FileDetail({ id, create }: { id: number; create: boolean }) {
  const r = useRemoteResource<ExportFileDetail>(`/export-files/${id}`),
    [params] = useSearchParams();
  if (!r.data) return <ListLoadStatus {...r} onRetry={r.reload} />;
  const d = r.data,
    type = (params.get("type") || "PROFORMA") as ExportDocumentType;
  if (create)
    return d.file.canEdit && documentLabels[type] ? (
      <DocumentEditor key={`${id}-${type}`} source={d} type={type} />
    ) : (
      <p>Bu belgeyi hazırlama yetkiniz yok.</p>
    );
  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow">
            {d.file.number} · {companies[d.file.company].name}
          </span>
          <h1>{d.file.title}</h1>
          <NavLink to={`/musteriler/${d.file.customerId}`}>
            {d.file.customerName}
          </NavLink>{" "}
          · {d.file.currency}
        </div>
        <NavLink to="/ihracat-dosyalari">Dosyalara dön</NavLink>
      </header>
      <section className="panel pad">
        <h2>Bağlı kayıtlar</h2>
        {d.sales.map((s) => (
          <p key={s.id}>
            <NavLink to={`/satislar/${s.id}`}>{s.number}</NavLink> ·{" "}
            {s.orderKind === "MACHINE" ? "Ana mamul" : "Yedek parça"}
          </p>
        ))}
        {d.file.quoteId && (
          <NavLink
            to={`/teklifler/${d.file.quoteId}?revision=${d.file.quoteRevision}`}
          >
            Kaynak teklif / R{d.file.quoteRevision}
          </NavLink>
        )}
        <p className="info-note">
          Taslak kaydı finansal işlem oluşturmaz. Kesinleştirme, bu uygulamadaki
          belge sürümünü sabitler; resmî e-Fatura/e-İrsaliye gönderimi değildir.
        </p>
        {d.file.canEdit && (
          <div className="button-row">
            {(Object.keys(documentLabels) as ExportDocumentType[])
              .filter((t) => t === "PROFORMA" || d.sales.length > 0)
              .map((t) => (
                <NavLink
                  className="primary-btn"
                  key={t}
                  to={`/ihracat-dosyalari/${id}/belge-yeni?type=${t}`}
                >
                  {documentLabels[t]} hazırla
                </NavLink>
              ))}
          </div>
        )}
      </section>
      <AttachOrders source={d} reload={r.reload} />
      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Belge</th>
              <th>Tür</th>
              <th>Güncel sürüm</th>
              <th>Kesinleşen sürüm</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            {d.documents.map((doc) => (
              <tr key={doc.id}>
                <td>
                  <NavLink to={`/ihracat-belgeleri/${doc.id}`}>
                    {doc.number}
                  </NavLink>
                </td>
                <td>{documentLabels[doc.type]}</td>
                <td>R{doc.currentRevision}</td>
                <td>{doc.issuedRevision ? "R" + doc.issuedRevision : "—"}</td>
                <td>
                  {doc.status === "CANCELLED"
                    ? "İptal"
                    : doc.currentRevision === doc.issuedRevision
                      ? "Kesinleşti"
                      : doc.issuedRevision
                        ? "Yeni revizyon taslağı"
                        : "Taslak"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!d.documents.length && (
          <p className="empty-inline">Henüz belge hazırlanmadı.</p>
        )}
      </section>
    </>
  );
}
function AttachOrders({
  source,
  reload,
}: {
  source: ExportFileDetail;
  reload: () => void;
}) {
  const r = useRemoteResource<Sale[]>(
      `/sales?market=FOREIGN&orderKind=ALL&leadSource=ALL&customerId=${source.file.customerId}`,
    ),
    [ids, setIds] = useState<number[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  if (!source.file.canEdit) return null;
  const rows = (r.data || []).filter(
    (s) =>
      s.currency === source.file.currency &&
      ["APPROVED", "COMPLETED"].includes(s.status) &&
      !source.sales.some((x) => x.id === s.id),
  );
  async function attach() {
    setBusy(true);
    try {
      await api(`/export-files/${source.file.id}/orders`, {
        method: "POST",
        body: JSON.stringify({ saleIds: ids }),
      });
      setIds([]);
      reload();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel pad">
      <details>
        <summary>Dosyaya sipariş bağla</summary>
        <p>
          Aynı şirket, alıcı ve para birimindeki siparişler eklenebilir. Teklif
          siparişe dönüştüğünde siparişi buradan bağlayın.
        </p>
        <ListLoadStatus {...r} onRetry={r.reload} />
        {rows.map((s) => (
          <label className="export-check" key={s.id}>
            <input
              type="checkbox"
              checked={ids.includes(s.id)}
              onChange={(e) =>
                setIds((ids) =>
                  e.target.checked
                    ? [...ids, s.id]
                    : ids.filter((id) => id !== s.id),
                )
              }
            />
            {s.number} ·{" "}
            {s.orderKind === "MACHINE" ? "Ana mamul" : "Yedek parça"}
          </label>
        ))}
        {!rows.length && <p>Bağlanacak başka uygun sipariş yok.</p>}
        <button
          className="mini-btn"
          disabled={busy || !ids.length}
          onClick={() => void attach()}
        >
          Seçilen siparişleri bağla
        </button>
        {message && <p role="alert">{message}</p>}
      </details>
    </section>
  );
}
function initialPayload(
  s: ExportFileDetail,
  type: ExportDocumentType,
): ExportPayload {
  return {
    type,
    documentNumber: "",
    date: businessToday(),
    invoiceReference: "",
    issuer: s.profile.data,
    buyer: s.buyer,
    consignee: "",
    deliveryType: "",
    deliveryPlace: "",
    loadingPlace: s.profile.data.loadingAddress,
    destination: s.buyer.country,
    deliveryDate: "",
    truckPlate: "",
    containerNumber: "",
    sealNumber: "",
    paymentTerms: s.paymentTerms,
    bankId: "",
    freight: 0,
    insurance: 0,
    discount: 0,
    overrideReason: "",
    notes: "",
    packingConfirmed: false,
    shipmentIds: [],
    items:
      type === "PACKING"
        ? []
        : structuredClone(s.saleItems.length ? s.saleItems : s.quoteItems),
    packages: [],
    template: s.templates[type],
  };
}
function Document({ id, print }: { id: number; print: boolean }) {
  const [params] = useSearchParams(),
    loc = useLocation(),
    nav = useNavigate(),
    r = useRemoteResource<ExportDocumentDetail>(
      `/export-documents/${id}?revision=${params.get("revision") || ""}`,
    ),
    frame = useRef<HTMLIFrameElement>(null),
    [message, setMessage] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState<"issue" | "cancel" | null>(null);
  const source = useRemoteResource<ExportFileDetail>(
    r.data ? `/export-files/${r.data.file.id}` : null,
  );
  if (!r.data) return <ListLoadStatus {...r} onRetry={r.reload} />;
  const d = r.data,
    issued = d.events.some(
      (e) => e.action === "ISSUED" && e.revision === d.revision,
    ),
    editing = loc.pathname.endsWith("/revizyon");
  async function action() {
    if (!confirm || !r.data) return;
    setBusy(true);
    try {
      const reply = await api<{ message: string }>(
        `/export-documents/${id}/${confirm}`,
        {
          method: "POST",
          body: JSON.stringify({
            expectedRevision: r.data.document.currentRevision,
            note,
          }),
        },
      );
      setMessage(reply.message);
      setConfirm(null);
      r.reload();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if(editing&&(!d.canEdit||d.document.status==="CANCELLED"))return <p className="info-note">Bu belgeyi revize etme yetkiniz yok veya belge iptal edilmiş. <NavLink to={`/ihracat-belgeleri/${id}`}>Belgeye dön</NavLink></p>;
  if (editing)
    return source.data ? (
      <DocumentEditor
        key={`${id}-${d.revision}`}
        source={source.data}
        type={d.payload.type}
        existing={d}
      />
    ) : (
      <ListLoadStatus {...source} onRetry={source.reload} />
    );
  return (
    <>
      <header className="page-head no-print">
        <div>
          <h1>
            {d.document.number} · R{d.revision}
          </h1>
          <p>
            {documentLabels[d.payload.type]} · {companies[d.file.company].name}{" "}
            · {d.file.customerName}
          </p>
        </div>
        <NavLink to={`/ihracat-dosyalari/${d.file.id}`}>
          İhracat dosyasına dön
        </NavLink>
      </header>
      <section className="panel pad no-print">
        <div className="button-row">
          <label>
            Sürüm{" "}
            <select
              value={d.revision}
              onChange={(e) =>
                nav(
                  `/ihracat-belgeleri/${id}${print ? "/yazdir" : ""}?revision=${e.target.value}&company=${d.file.company}`,
                )
              }
            >
              {d.revisions.map((v) => (
                <option key={v.revision} value={v.revision}>
                  R{v.revision} · {v.createdBy}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary-btn"
            onClick={() => frame.current?.contentWindow?.print()}
          >
            Bu sürümü yazdır / PDF
          </button>
          {d.canEdit && d.document.status !== "CANCELLED" && (
            <NavLink
              className="mini-btn"
              to={`/ihracat-belgeleri/${id}/revizyon`}
            >
              Yeni revizyon hazırla
            </NavLink>
          )}
        </div>
        <p className="info-note">
          {d.document.status === "CANCELLED"
            ? "İPTAL EDİLMİŞ BELGE"
            : issued
              ? "Bu sürüm kesinleştirilmiş kayıttır."
              : "TASLAK — henüz kesinleştirilmedi."}
          {d.document.issuedRevision && d.document.issuedRevision !== d.revision
            ? ` Geçerli kesinleşmiş sürüm: R${d.document.issuedRevision}.`
            : ""}{" "}
          Revizyonlar önceki belgeyi değiştirmez.
        </p>
      </section>
      <iframe
        ref={frame}
        className="export-preview"
        title="Kaydedilen belge sürümü"
        sandbox="allow-same-origin allow-modals"
        srcDoc={
          !issued || d.document.status === "CANCELLED"
            ? d.html.replace(
                "</body>",
                `<div style="position:fixed;top:45%;left:20%;font-size:80px;opacity:.15;transform:rotate(-25deg)">${d.document.status === "CANCELLED" ? "CANCELLED" : "DRAFT"}</div></body>`,
              )
            : d.html
        }
      />
      {d.canEdit &&
        d.document.status !== "CANCELLED" &&
        d.revision === d.document.currentRevision && (
          <section className="panel pad no-print">
            <h2>Belge işlemleri</h2>
            {d.revision !== d.document.issuedRevision && (
              <button
                disabled={busy}
                className="primary-btn"
                onClick={() => {
                  setConfirm("issue");
                  setNote("");
                }}
              >
                Bu sürümü kesinleştir
              </button>
            )}{" "}
            <button
              className="mini-btn"
              disabled={busy}
              onClick={() => {
                setConfirm("cancel");
                setNote("");
              }}
            >
              Belgeyi iptal et
            </button>
            {confirm && (
              <div className="info-note">
                <h3>
                  {confirm === "issue"
                    ? "Bu sürüm kesinleştirilsin mi?"
                    : "Belge iptal edilsin mi?"}
                </h3>
                <p>
                  Cari borcu, ödeme ve sevkiyat kayıtları bu işlemle değişmez.
                </p>
                <label className="field">
                  {confirm === "cancel"
                    ? "İptal gerekçesi (zorunlu)"
                    : "İşlem notu"}
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={1000}
                  />
                </label>
                <button
                  className="primary-btn"
                  disabled={busy || (confirm === "cancel" && !note.trim())}
                  onClick={() => void action()}
                >
                  İşlemi tamamla
                </button>{" "}
                <button
                  className="mini-btn"
                  disabled={busy}
                  onClick={() => setConfirm(null)}
                >
                  Vazgeç
                </button>
              </div>
            )}
          </section>
        )}
      {message && (
        <p role="alert" className="info-note no-print">
          {message}
        </p>
      )}
      <section className="panel pad no-print">
        <h2>İşlem geçmişi</h2>
        {d.events.map((e) => (
          <p key={e.id}>
            R{e.revision} ·{" "}
            {labels[e.action as keyof typeof labels] || e.action} · {e.actor} ·{" "}
            {e.createdAt}
            {e.note ? " · " + e.note : ""}
          </p>
        ))}
      </section>
    </>
  );
}
const scalarFields = [
  ["date", "Belge tarihi", "date"],
  ["documentNumber", "Belge numarası (boşsa otomatik)", "text"],
  ["invoiceReference", "İlgili fatura / proforma no", "text"],
  ["deliveryType", "Teslim şekli / Incoterm", "text"],
  ["deliveryPlace", "Teslim şeklinin bağlı olduğu yer", "text"],
  ["loadingPlace", "Yükleme yeri", "text"],
  ["destination", "Varış yeri", "text"],
  ["deliveryDate", "Sevkiyat / teslim tarihi", "date"],
  ["truckPlate", "Araç plakası", "text"],
  ["containerNumber", "Konteyner numarası", "text"],
  ["sealNumber", "Mühür numarası", "text"],
] as const;
function DocumentEditor({
  source,
  type,
  existing,
}: {
  source: ExportFileDetail;
  type: ExportDocumentType;
  existing?: ExportDocumentDetail;
}) {
  const [p, setP] = useState<ExportPayload>(() =>
      existing
        ? structuredClone(existing.payload)
        : initialPayload(source, type),
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    nav = useNavigate(),
    baseline = useRef(
      JSON.stringify(existing?.payload || initialPayload(source, type)),
    );
  const guard = useUnsavedChanges();
  const patch = (changes: Partial<ExportPayload>) => {
    guard.markDirty();
    setP((p) => ({ ...p, ...changes }));
  };
  const patchLine = (key: string, changes: Partial<ExportLine>) => {
    guard.markDirty();
    setP((p) => ({
      ...p,
      items: p.items.map((i) => (i.key === key ? { ...i, ...changes } : i)),
    }));
  };
  const totals = documentTotals(p),
    lineTotal = totals.subtotal,
    total = totals.grandTotal;
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ id: number }>(
        existing
          ? `/export-documents/${existing.document.id}/revisions`
          : `/export-files/${source.file.id}/documents`,
        {
          method: "POST",
          body: JSON.stringify({
            expectedRevision: existing?.document.currentRevision || 0,
            payload: p,
          }),
        },
      );
      baseline.current = JSON.stringify(p);
      guard.allowLeave();
      nav(`/ihracat-belgeleri/${r.id}?company=${source.file.company}`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const available =
    type === "PACKING"
      ? source.shipments
          .filter((h) => p.shipmentIds.includes(h.id))
          .flatMap((h) => h.items)
      : type === "PROFORMA"
        ? [...source.saleItems, ...source.quoteItems]
        : source.saleItems;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>
            {documentLabels[type]} {existing ? "revizyonu" : "hazırla"}
          </h1>
          <p>
            {source.file.number} · {source.file.customerName} ·{" "}
            {source.file.currency}
          </p>
        </div>
        <NavLink to={`/ihracat-dosyalari/${source.file.id}`}>
          Dosyaya dön
        </NavLink>
      </header>
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          <section className="panel pad">
            <h2>Belge ve teslim bilgileri</h2>
            <div className="form-grid">
              {scalarFields.map(([k, l, t]) => (
                <label className="field" key={k}>
                  {l}
                  <input
                    type={t}
                    disabled={!!existing && k === "documentNumber"}
                    value={p[k]}
                    onChange={(e) => patch({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <label className="field">
              Alıcıdan farklı teslim alıcı / consignee
              <textarea
                value={p.consignee}
                onChange={(e) => patch({ consignee: e.target.value })}
              />
            </label>
          </section>
          <section className="panel pad">
            <h2>Belgeyi düzenleyen şirket</h2>
            <p className="info-note">
              Bu belgedeki değişiklikler firma kartını değiştirmez.{" "}
              <NavLink to="/ihracat-ayarlar">Firma ve banka ayarları</NavLink>
            </p>
            <button
              type="button"
              className="mini-btn"
              onClick={() =>
                patch({
                  issuer: structuredClone(source.profile.data),
                  bankId: "",
                })
              }
            >
              Güncel firma bilgilerini al
            </button>
            <div className="form-grid">
              {(
                [
                  ["legalName", "Şirket unvanı"],
                  ["address", "Adres"],
                  ["tax", "Vergi bilgileri"],
                  ["registry", "Sicil"],
                  ["mersis", "MERSİS"],
                  ["phone", "Telefon"],
                  ["email", "E-posta"],
                ] as const
              ).map(([k, l]) => (
                <label className="field" key={k}>
                  {l}
                  <input
                    value={p.issuer[k]}
                    onChange={(e) =>
                      patch({
                        issuer: {
                          ...p.issuer,
                          [k]: e.target.value,
                          confirmed: false,
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={p.issuer.confirmed}
                onChange={(e) =>
                  patch({
                    issuer: { ...p.issuer, confirmed: e.target.checked },
                  })
                }
              />{" "}
              Düzenleyen şirket bilgilerini teyit ettim
            </label>
            <label className="field">
              Banka hesabı
              <select
                value={p.bankId}
                onChange={(e) => patch({ bankId: e.target.value })}
              >
                <option value="">Seçin</option>
                {p.issuer.banks
                  .filter((b) => b.currency === source.file.currency)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bank} · {b.currency} · {b.iban}{" "}
                      {b.confirmed ? "" : "(teyit bekliyor)"}
                    </option>
                  ))}
              </select>
            </label>
          </section>
          <section className="panel pad">
            <h2>Alıcı bilgileri (belgeye özel)</h2>
            <div className="form-grid">
              {(
                [
                  ["name", "Unvan"],
                  ["address", "Adres"],
                  ["country", "Ülke"],
                  ["tax", "Vergi numarası"],
                  ["contact", "İlgili kişi"],
                  ["email", "E-posta"],
                  ["phone", "Telefon"],
                ] as const
              ).map(([k, l]) => (
                <label className="field" key={k}>
                  {l}
                  <input
                    value={p.buyer[k]}
                    onChange={(e) =>
                      patch({ buyer: { ...p.buyer, [k]: e.target.value } })
                    }
                  />
                </label>
              ))}
            </div>
          </section>
          {type === "PACKING" && (
            <section className="panel pad">
              <h2>Kaynak sevkiyatlar</h2>
              <p>
                Bir sevkiyatı kaldırmak o sevkiyata bağlı kalemleri ve paket
                içeriklerini de temizler.
              </p>
              {source.shipments.map((h) => (
                <label className="export-check" key={h.id}>
                  <input
                    type="checkbox"
                    checked={p.shipmentIds.includes(h.id)}
                    onChange={(e) => {
                      const ids = e.target.checked
                        ? [...p.shipmentIds, h.id]
                        : p.shipmentIds.filter((id) => id !== h.id);
                      const keys = new Set(
                        source.shipments
                          .filter((s) => ids.includes(s.id))
                          .flatMap((s) => s.items.map((i) => i.key)),
                      );
                      patch({
                        shipmentIds: ids,
                        items: e.target.checked
                          ? [...p.items, ...structuredClone(h.items)]
                          : p.items.filter((i) => keys.has(i.key)),
                        packages: p.packages.map((g) => ({
                          ...g,
                          contents: g.contents.filter((c) =>
                            keys.has(c.lineKey),
                          ),
                        })),
                        packingConfirmed: false,
                      });
                    }}
                  />
                  {h.number} · {h.status}
                </label>
              ))}
              {!source.shipments.length && (
                <p>Önce sipariş ekranından sevkiyat oluşturun.</p>
              )}
            </section>
          )}
          <section className="panel pad">
            <h2>Ürünler</h2>
            <p className="info-note">
              Fiyat, açıklama, HS ve ağırlık burada belgeye özel düzenlenir.
              Sipariş ve ürün kartı değişmez. Brüt kg birim referansıdır; toplam
              paket brüt kg ayrıca girilir.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ürün</th>
                    <th>Açıklama (İngilizce)</th>
                    <th>Miktar / birim</th>
                    {type !== "PACKING" && (
                      <th>Birim fiyat ({source.file.currency})</th>
                    )}
                    <th>Birim net kg</th>
                    <th>Birim brüt kg</th>
                    <th>HS / GTİP</th>
                    <th>Seri no (satır başına bir)</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {p.items.map((i) => (
                    <tr key={i.key}>
                      <td>
                        <NavLink to={`/urunler/${i.productId}`}>
                          {i.code}
                        </NavLink>
                        <small>{i.name}</small>
                      </td>
                      <td>
                        <textarea
                          aria-label={`${i.code} açıklama`}
                          value={i.description}
                          onChange={(e) =>
                            patchLine(i.key, { description: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          aria-label={`${i.code} miktar`}
                          type="number"
                          step="any"
                          min="0.000001"
                          value={i.quantity ?? ""}
                          onChange={(e) =>
                            patchLine(i.key, {
                              quantity:
                                e.target.value === ""
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                        />
                        {i.unit}
                      </td>
                      {type !== "PACKING" && (
                        <td>
                          <input
                            aria-label={`${i.code} birim fiyat`}
                            type="number"
                            step="any"
                            min="0"
                            value={i.unitPrice ?? ""}
                            onChange={(e) =>
                              patchLine(i.key, {
                                unitPrice:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                          />
                        </td>
                      )}
                      {(["netKg", "grossKg"] as const).map((k) => (
                        <td key={k}>
                          <input
                            aria-label={`${i.code} ${k}`}
                            type="number"
                            step="any"
                            min="0.000001"
                            value={i[k] ?? ""}
                            onChange={(e) =>
                              patchLine(i.key, {
                                [k]:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                          />
                        </td>
                      ))}
                      <td>
                        <input
                          aria-label={`${i.code} HS`}
                          value={i.hsCode}
                          onChange={(e) =>
                            patchLine(i.key, { hsCode: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <textarea
                          aria-label={`${i.code} seri numaraları`}
                          value={i.serials.join("\n")}
                          onChange={(e) =>
                            patchLine(i.key, {
                              serials: e.target.value.split("\n"),
                            })
                          }
                          onBlur={() =>
                            patchLine(i.key, {
                              serials: i.serials
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            patch({
                              items: p.items.filter((x) => x.key !== i.key),
                              packages: p.packages.map((g) => ({
                                ...g,
                                contents: g.contents.filter(
                                  (c) => c.lineKey !== i.key,
                                ),
                              })),
                              packingConfirmed: false,
                            })
                          }
                        >
                          Çıkar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {available
              .filter((i) => !p.items.some((x) => x.key === i.key))
              .map((i) => (
                <button
                  key={i.key}
                  type="button"
                  className="mini-btn"
                  onClick={() =>
                    patch({ items: [...p.items, structuredClone(i)] })
                  }
                >
                  {i.code} · ekle
                </button>
              ))}
            <label className="field">
              Kaynak bilgiden farklı fiyat / teknik bilgi gerekçesi
              <textarea
                value={p.overrideReason}
                maxLength={1000}
                onChange={(e) => patch({ overrideReason: e.target.value })}
              />
            </label>
          </section>
          {type === "PACKING" ? (
            <section className="panel pad">
              <h2>Paket / kap grupları</h2>
              <p className="info-note">
                Kap adedi ürün adedinden hesaplanmaz. Örneğin 10 parça tek sandıkta ise 1 kap; bir makine 3 sandıkta ise 3 kaptır. Her gerçek paket grubunu
                bir kez girin; net ve brüt kg grubun toplamıdır, kap adediyle
                çarpılmaz.
              </p>
              {p.packages.map((g, n) => {
                const update = (value: Partial<typeof g>) =>
                  patch({
                    packages: p.packages.map((x, i) =>
                      i === n ? { ...x, ...value } : x,
                    ),
                    packingConfirmed: false,
                  });
                return (
                  <section className="export-bank" key={g.key}>
                    <div className="form-grid">
                      {(
                        [
                          ["label", "Paket grubu"],
                          ["kind", "Ambalaj türü"],
                        ] as const
                      ).map(([k, l]) => (
                        <label className="field" key={k}>
                          {l}
                          <input
                            value={g[k]}
                            onChange={(e) => update({ [k]: e.target.value })}
                          />
                        </label>
                      ))}
                      {(
                        [
                          ["count", "Kap adedi"],
                          ["netKg", "Grubun toplam net kg"],
                          ["grossKg", "Grubun toplam brüt kg"],
                          ["lengthCm", "Uzunluk cm"],
                          ["widthCm", "Genişlik cm"],
                          ["heightCm", "Yükseklik cm"],
                        ] as const
                      ).map(([k, l]) => (
                        <label className="field" key={k}>
                          {l}
                          <input
                            type="number"
                            step={k === "count" ? "1" : "any"}
                            min="0.000001"
                            value={g[k] ?? ""}
                            onChange={(e) =>
                              update({
                                [k]:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <h3>Bu gruptaki ürün miktarları</h3>
                    {p.items.map((i) => (
                      <label className="field" key={i.key}>
                        {i.code} · {i.unit}
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={
                            g.contents.find((c) => c.lineKey === i.key)
                              ?.quantity || ""
                          }
                          onChange={(e) => {
                            const rest = g.contents.filter(
                              (c) => c.lineKey !== i.key,
                            );
                            update({
                              contents:
                                Number(e.target.value) > 0
                                  ? [
                                      ...rest,
                                      {
                                        lineKey: i.key,
                                        quantity: Number(e.target.value),
                                      },
                                    ]
                                  : rest,
                            });
                          }}
                        />
                      </label>
                    ))}
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() =>
                        patch({
                          packages: p.packages.filter((_, i) => i !== n),
                          packingConfirmed: false,
                        })
                      }
                    >
                      Grubu kaldır
                    </button>
                  </section>
                );
              })}
              <button
                type="button"
                className="mini-btn"
                onClick={() =>
                  patch({
                    packages: [
                      ...p.packages,
                      {
                        key: crypto.randomUUID(),
                        label: "",
                        kind: "",
                        count: null,
                        netKg: null,
                        grossKg: null,
                        lengthCm: null,
                        widthCm: null,
                        heightCm: null,
                        contents: [],
                      },
                    ],
                    packingConfirmed: false,
                  })
                }
              >
                Paket grubu ekle
              </button>
              <p>
                <label>
                  <input
                    type="checkbox"
                    checked={p.packingConfirmed}
                    onChange={(e) =>
                      patch({ packingConfirmed: e.target.checked })
                    }
                  />{" "}
                  Kap adetleri, ağırlıklar ve içerikler gerçek paketleme
                  bilgileriyle teyit edildi
                </label>
              </p>
            </section>
          ) : (
            <>
              <section className="panel pad">
                <h2>Belge toplamı</h2>
                <div className="form-grid">
                  {(
                    [
                      ["freight", "Navlun"],
                      ["insurance", "Sigorta"],
                      ["discount", "İndirim"],
                    ] as const
                  ).map(([k, l]) => (
                    <label className="field" key={k}>
                      {l}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={p[k]}
                        onChange={(e) => patch({ [k]: Number(e.target.value) })}
                      />
                    </label>
                  ))}
                </div>
                <p>
                  Ara toplam: {money(lineTotal, source.file.currency)} · Genel
                  toplam: {money(total, source.file.currency)}
                </p>
                <p>
                  Belgedeki navlun, sigorta ve indirim cari hesaba otomatik
                  işlenmez.
                </p>
              </section>
              <ForeignPaymentEditor
                value={p.paymentTerms}
                onChange={(value) => patch({ paymentTerms: value })}
                total={total}
                currency={source.file.currency}
                advance={0}
              />
            </>
          )}
          <section className="panel pad">
            <h2>Şablon ve notlar</h2>
            <label className="field">
              Belge başlığı
              <input
                required
                value={p.template.title}
                onChange={(e) =>
                  patch({ template: { ...p.template, title: e.target.value } })
                }
              />
            </label>
            {(
              [
                ["bilingual", "Türkçe ürün adı da görünsün"],
                ["showHS", "HS / GTİP"],
                ["showBank", "Banka bilgileri"],
                ["showSerials", "Seri numaraları"],
                ["showImages", "Gerçek ürün görselleri"],
              ] as const
            ).map(([k, l]) => (
              <label className="export-check" key={k}>
                <input
                  type="checkbox"
                  checked={p.template[k]}
                  onChange={(e) =>
                    patch({
                      template: { ...p.template, [k]: e.target.checked },
                    })
                  }
                />
                {l}
              </label>
            ))}
            <p>Görseli olmayan ürüne otomatik resim atanmaz.</p>
            <label className="field">
              Belge notu
              <textarea
                value={p.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </label>
            <label className="field">
              Alt not
              <textarea
                value={p.template.footer}
                onChange={(e) =>
                  patch({ template: { ...p.template, footer: e.target.value } })
                }
              />
            </label>
            <small>Ödeme koşulu: {foreignTermsEnglish(p.paymentTerms)}</small>
          </section>
          <div className="export-actions">
            <button className="primary-btn" disabled={busy || !p.items.length}>
              {busy ? "Kaydediliyor…" : "Taslak sürümü kaydet"}
            </button>
            <p>
              Eksik teknik bilgilerle taslak kaydedilebilir. Kesinleştirmede
              kontroller yapılır.
            </p>
          </div>
        </fieldset>
        {message && (
          <p role="alert" className="info-note">
            {message}
          </p>
        )}
      </form>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
