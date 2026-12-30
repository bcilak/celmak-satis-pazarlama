import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Archive, Pencil, Plus } from "lucide-react";
import { NavLink } from "react-router-dom";
import { api } from "./api";
import { businessToday as today } from "./businessDate";
import { MoneyInput } from "./OrderTools";
import { money } from "./types";
import type { OpeningBalance } from "./AdvanceCorrections";
import { legacyBalanceAfter, legacyBalanceText } from "./legacyPeriodValues";

type LegacyInstrument = {
  id: number; number: string; instrumentType: "CHECK" | "PROMISSORY_NOTE"; issuer: string; serialNumber: string; bankName?: string | null;
  issueDate: string; dueDate: string; amount: number; currency: string; exchangeRate: number; tryAmount: number; status: string;
  currentHolder?: string | null; receivedDate: string; note?: string | null; includedInOpening: number;
};
type LegacyData = { customer: { id: number; name: string; balance: number; active: number }; opening: OpeningBalance; instruments: LegacyInstrument[] };
type Effect = "INCLUDED_IN_OPENING" | "REDUCE_BALANCE";

const dateText = (value?: string | null) => (value ? value.slice(0, 10).split("-").reverse().join(".") : "—");
const emptyInstrument = (receivedDate: string) => ({
  instrumentType: "CHECK" as "CHECK" | "PROMISSORY_NOTE", amount: 0, currency: "TRY", exchangeRate: 1, issuer: "", serialNumber: "", bankName: "",
  issueDate: receivedDate, dueDate: today(), receivedDate, balanceEffect: "INCLUDED_IN_OPENING" as Effect, note: "",
});

/**
 * Eski dönem: sipariş girmeden cariye geçmiş yıllardan kalan bakiye (devir) ve elde kalan çek / senetler.
 * Evraklar normal kıymetli evrak gibi portföye girer; tahsil, ciro, banka ve karşılıksız işlemleri Çek ve Senetler ekranından yapılır.
 */
export function LegacyPeriod({ customerId, canEdit, onChanged, renderStatus }: {
  customerId: number; canEdit: boolean; onChanged: () => void; renderStatus: (status: string) => ReactNode;
}) {
  const [data, setData] = useState<LegacyData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [openingForm, setOpeningForm] = useState<null | { side: "DEBT" | "ADVANCE"; amount: number; currency: string; exchangeRate: number; date: string; note: string; reason: string }>(null);
  const [instrumentForm, setInstrumentForm] = useState<null | ReturnType<typeof emptyInstrument>>(null);

  const [reload, setReload] = useState(0);
  const load = useCallback(() => setReload((x) => x + 1), []);
  useEffect(() => {
    let live = true;
    api<LegacyData>(`/customers/${customerId}/legacy`)
      .then((result) => { if (live) { setData(result); setLoadError(""); } })
      .catch((e: Error) => { if (live) setLoadError(e.message); });
    return () => { live = false; };
  }, [customerId, reload]);

  const run = async (work: () => Promise<string>) => {
    if (lock.current) return false;
    lock.current = true; setBusy(true); setError(""); setMessage("");
    try { const text = await work(); setMessage(text); load(); onChanged(); return true; }
    catch (e) { setError((e as Error).message); return false; }
    finally { lock.current = false; setBusy(false); }
  };

  if (loadError) return <section className="panel"><div className="error-box">{loadError}</div><button className="mini-btn" onClick={load}>Tekrar dene</button></section>;
  if (!data) return <section className="panel"><p className="muted-note">Eski dönem kayıtları yükleniyor…</p></section>;

  const { opening, instruments, customer } = data;
  const editable = canEdit && customer.active !== 0;

  const startOpening = () => {
    setError(""); setMessage("");
    setOpeningForm(opening
      ? { side: opening.amount < 0 ? "ADVANCE" : "DEBT", amount: Math.abs(opening.amount), currency: opening.currency, exchangeRate: opening.exchangeRate, date: today(), note: "", reason: "" }
      : { side: "DEBT", amount: 0, currency: "TRY", exchangeRate: 1, date: today(), note: "", reason: "" });
  };
  const saveOpening = async () => {
    if (!openingForm) return;
    const signed = openingForm.side === "DEBT" ? openingForm.amount : -openingForm.amount;
    const what = `${money(openingForm.amount, openingForm.currency)} ${openingForm.side === "DEBT" ? "eski dönem borcu (müşteri bize borçlu)" : "eski dönem avansı (biz müşteriye borçluyuz)"}`;
    if (!window.confirm(opening
      ? `${customer.name} carisinin eski dönem bakiyesi ${what} olarak düzeltilecek.\n\nEski kayıt silinmez; fark ayrı satırla işlenir. Devam edilsin mi?`
      : `${customer.name} carisine ${what} işlenecek.\n\nCari bakiyesi bu tutar kadar değişecek. Devam edilsin mi?`)) return;
    const ok = await run(async () => opening
      ? (await api<{ message: string }>(`/customers/${customerId}/opening-balance`, { method: "PUT", body: JSON.stringify({ expectedAmount: opening.amount, amount: signed, date: openingForm.date, reason: openingForm.reason }) })).message
      : (await api<{ message: string }>(`/customers/${customerId}/opening-balance`, { method: "POST", body: JSON.stringify({ amount: signed, currency: openingForm.currency, exchangeRate: openingForm.currency === "TRY" ? 1 : openingForm.exchangeRate, date: openingForm.date, note: openingForm.note.trim() || undefined }) })).message);
    if (ok) setOpeningForm(null);
  };

  const startInstrument = () => { setError(""); setMessage(""); setInstrumentForm(emptyInstrument(opening?.date && opening.date <= today() ? opening.date : today())); };
  const f = instrumentForm;
  const label = f?.instrumentType === "PROMISSORY_NOTE" ? "Senet" : "Çek";
  const tryAmount = f ? Number((f.amount * (f.currency === "TRY" ? 1 : f.exchangeRate)).toFixed(2)) : 0;
  const balanceAfter = f ? legacyBalanceAfter(customer.balance, tryAmount, f.balanceEffect) : customer.balance;
  const instrumentInvalid = !f || f.amount <= 0 || f.issuer.trim().length < 2 || !f.serialNumber.trim() || (f.instrumentType === "CHECK" && f.bankName.trim().length < 2) || !f.issueDate || !f.dueDate || !f.receivedDate || f.dueDate < f.issueDate || f.receivedDate > today();
  const saveInstrument = async () => {
    if (!f || instrumentInvalid) return;
    const ok = await run(async () => (await api<{ message: string }>(`/customers/${customerId}/legacy-instruments`, { method: "POST", body: JSON.stringify({
      instrumentType: f.instrumentType, amount: f.amount, currency: f.currency, exchangeRate: f.currency === "TRY" ? 1 : f.exchangeRate,
      issuer: f.issuer.trim(), serialNumber: f.serialNumber.trim(), bankName: f.instrumentType === "CHECK" ? f.bankName.trim() : undefined,
      issueDate: f.issueDate, dueDate: f.dueDate, receivedDate: f.receivedDate, balanceEffect: f.balanceEffect, note: f.note.trim() || undefined,
    }) })).message);
    // Art arda giriş için form açık kalır; tür, tarih ve cari etkisi korunur, evraka özgü alanlar temizlenir.
    if (ok) setInstrumentForm({ ...f, amount: 0, serialNumber: "", note: "" });
  };

  const open = instruments.filter((x) => ["IN_PORTFOLIO", "GIVEN_TO_BANK"].includes(x.status));
  const openTotal = open.reduce((sum, x) => sum + x.tryAmount, 0);

  return (
    <div className="legacy-period">
      <section className="panel legacy-opening">
        <div className="legacy-head">
          <div><span className="eyebrow">ESKİ DÖNEM</span><h2>Geçmiş yıllardan kalan bakiye (devir)</h2>
            <p>Siparişe bağlamadan, eski sistemdeki cari bakiyesini girin. Elinizdeki çek ve senetler bu bakiyeden zaten düşülmüşse “net” tutarı girin.</p></div>
          <div className="advance-balance"><span>Bugünkü cari bakiyesi</span><strong>{legacyBalanceText(customer.balance, money)}</strong><small>Tüm hareketler dahil · TL</small></div>
        </div>
        {opening ? (
          <div className="legacy-opening-row">
            <span><b>Eski dönem {opening.amount < 0 ? "avansı" : opening.amount > 0 ? "borcu" : "bakiyesi (kapandı)"}</b><small>Devir tarihi {dateText(opening.date)}</small></span>
            <strong>{money(Math.abs(opening.amount), opening.currency)}{opening.currency !== "TRY" && <small>{money(Math.abs(opening.tryAmount))}</small>}</strong>
            {editable && !openingForm && <button type="button" className="mini-btn" disabled={busy} onClick={startOpening}><Pencil /> Düzelt</button>}
          </div>
        ) : (
          <div className="legacy-opening-row empty">
            <span><b>Eski dönem bakiyesi girilmemiş</b><small>{editable ? "Müşterinin eski dönemden kalan borcu veya avansı varsa buradan girin." : "Giriş yönetici veya muhasebe tarafından yapılır."}</small></span>
            {editable && !openingForm && <button type="button" className="primary-btn" disabled={busy} onClick={startOpening}><Plus /> Eski dönem bakiyesi gir</button>}
          </div>
        )}
        {openingForm && (
          <form className="legacy-form" onSubmit={(e) => { e.preventDefault(); saveOpening(); }}>
            <div className="form-grid">
              <div className="field"><span>Bakiye türü</span><div className="tag-picker compact">
                {([["DEBT", "Borç · müşteri bize borçlu"], ["ADVANCE", "Avans · biz müşteriye borçluyuz"]] as const).map(([value, text]) =>
                  <label key={value} className={openingForm.side === value ? "selected" : ""}><input type="radio" name="legacy-side" checked={openingForm.side === value} onChange={() => setOpeningForm({ ...openingForm, side: value })} />{text}</label>)}
              </div></div>
              <label className="field"><span>{opening ? "Doğru tutar" : "Tutar"} ({openingForm.currency})</span><MoneyInput showZero={!!opening} currency={openingForm.currency} value={openingForm.amount} onChange={(amount) => setOpeningForm({ ...openingForm, amount })} /></label>
              {!opening && <label className="field"><span>Para birimi</span><select value={openingForm.currency} onChange={(e) => setOpeningForm({ ...openingForm, currency: e.target.value, exchangeRate: e.target.value === "TRY" ? 1 : openingForm.exchangeRate })}><option value="TRY">TL</option><option value="USD">USD</option><option value="EUR">EUR</option></select></label>}
              {!opening && openingForm.currency !== "TRY" && <label className="field"><span>Kur (1 {openingForm.currency} = ? TL)</span><input type="number" min="0.0001" step="0.0001" value={openingForm.exchangeRate} onChange={(e) => setOpeningForm({ ...openingForm, exchangeRate: Number(e.target.value) })} /></label>}
              <label className="field"><span>{opening ? "Düzeltme tarihi" : "Devir tarihi"}</span><input type="date" required max={today()} value={openingForm.date} onChange={(e) => setOpeningForm({ ...openingForm, date: e.target.value })} /></label>
              {opening
                ? <label className="field wide"><span>Düzeltme nedeni *</span><input required minLength={3} maxLength={300} value={openingForm.reason} onChange={(e) => setOpeningForm({ ...openingForm, reason: e.target.value })} placeholder="Örn. Eski sistemdeki bakiye yanlış aktarılmış" /></label>
                : <label className="field wide"><span>Açıklama (isteğe bağlı)</span><input maxLength={300} value={openingForm.note} onChange={(e) => setOpeningForm({ ...openingForm, note: e.target.value })} placeholder="Örn. 2025 yılı sonu eski sistem bakiyesi" /></label>}
            </div>
            <small className="muted-note">{opening ? "Eski kayıt silinmez: eski ve yeni tutar arasındaki fark ayrı bir düzeltme satırı olarak cariye işlenir." : "Kayıt cari ekstresinde “Açılış bakiyesi (devir)” olarak görünür. Her cariye bir kez girilir; sonradan Düzelt ile değiştirilebilir."}</small>
            <div className="head-actions">
              <button type="button" className="mini-btn" disabled={busy} onClick={() => setOpeningForm(null)}>Vazgeç</button>
              <button className="primary-btn" disabled={busy || (opening ? openingForm.amount < 0 || openingForm.reason.trim().length < 3 : openingForm.amount <= 0) || !openingForm.date || openingForm.date > today() || (openingForm.currency !== "TRY" && !(openingForm.exchangeRate > 0))}>{busy ? "Kaydediliyor…" : opening ? "Düzeltmeyi kaydet" : "Eski dönem bakiyesini kaydet"}</button>
            </div>
          </form>
        )}
      </section>

      <section className="panel legacy-instruments">
        <div className="legacy-head">
          <div><span className="eyebrow">ESKİ DÖNEM EVRAKI</span><h2>Elde kalan eski çek ve senetler</h2>
            <p>Siparişe bağlamadan bu cariye ait eski çek ve senetleri portföye alın. Sonra Çek ve Senetler ekranından tahsil edebilir, bankaya verebilir veya tedarikçiye ciro edebilirsiniz.</p></div>
          <div className="advance-balance"><span>Portföy / bankadaki eski evrak</span><strong>{money(openTotal)}</strong><small>{open.length} açık evrak · {instruments.length} toplam</small></div>
        </div>
        {editable && !f && <div className="head-actions"><button type="button" className="primary-btn" disabled={busy} onClick={startInstrument}><Plus /> Eski çek / senet ekle</button></div>}
        {f && (
          <form className="legacy-form" onSubmit={(e) => { e.preventDefault(); saveInstrument(); }}>
            <div className="form-grid">
              <div className="field"><span>Evrak türü</span><div className="tag-picker compact">
                {([["CHECK", "Çek"], ["PROMISSORY_NOTE", "Senet"]] as const).map(([value, text]) =>
                  <label key={value} className={f.instrumentType === value ? "selected" : ""}><input type="radio" name="legacy-type" checked={f.instrumentType === value} onChange={() => setInstrumentForm({ ...f, instrumentType: value })} />{text}</label>)}
              </div></div>
              <label className="field"><span>{label} tutarı ({f.currency}) *</span><MoneyInput currency={f.currency} value={f.amount} onChange={(amount) => setInstrumentForm({ ...f, amount })} /></label>
              <label className="field"><span>Para birimi</span><select value={f.currency} onChange={(e) => setInstrumentForm({ ...f, currency: e.target.value, exchangeRate: e.target.value === "TRY" ? 1 : f.exchangeRate })}><option value="TRY">TL</option><option value="USD">USD</option><option value="EUR">EUR</option></select></label>
              {f.currency !== "TRY" && <label className="field"><span>Kur (1 {f.currency} = ? TL)</span><input type="number" min="0.0001" step="0.0001" value={f.exchangeRate} onChange={(e) => setInstrumentForm({ ...f, exchangeRate: Number(e.target.value) })} /></label>}
              <label className="field"><span>{f.instrumentType === "CHECK" ? "Keşideci" : "Borçlu (senedi imzalayan)"} *</span><input maxLength={160} value={f.issuer} onChange={(e) => setInstrumentForm({ ...f, issuer: e.target.value })} placeholder={f.instrumentType === "CHECK" ? "Çeki yazan kişi / firma" : "Senedi imzalayan kişi / firma"} /></label>
              <label className="field"><span>{f.instrumentType === "CHECK" ? "Çek seri no" : "Senet no"} *</span><input maxLength={80} value={f.serialNumber} onChange={(e) => setInstrumentForm({ ...f, serialNumber: e.target.value })} /></label>
              {f.instrumentType === "CHECK" && <label className="field"><span>Banka *</span><input maxLength={120} value={f.bankName} onChange={(e) => setInstrumentForm({ ...f, bankName: e.target.value })} placeholder="Örn. Ziraat Bankası Konya Şb." /></label>}
              <label className="field"><span>Düzenleme tarihi *</span><input type="date" value={f.issueDate} onChange={(e) => setInstrumentForm({ ...f, issueDate: e.target.value })} /></label>
              <label className="field"><span>Vade tarihi *</span><input type="date" min={f.issueDate} value={f.dueDate} onChange={(e) => setInstrumentForm({ ...f, dueDate: e.target.value })} /></label>
              <label className="field"><span>Teslim alma tarihi *</span><input type="date" max={today()} value={f.receivedDate} onChange={(e) => setInstrumentForm({ ...f, receivedDate: e.target.value })} /></label>
              <div className="field wide"><span>Cari bakiyesine etkisi</span><div className="legacy-effect">
                <label className={f.balanceEffect === "INCLUDED_IN_OPENING" ? "selected" : ""}><input type="radio" name="legacy-effect" checked={f.balanceEffect === "INCLUDED_IN_OPENING"} onChange={() => setInstrumentForm({ ...f, balanceEffect: "INCLUDED_IN_OPENING" })} />
                  <span><b>Devir bakiyesinde zaten düşülmüş</b><small>Eski dönem bakiyesini net girdiyseniz bunu seçin. Cari bakiyesi değişmez; evrak karşılıksız çıkarsa tutar müşteriye borç olarak geri yazılır.</small></span></label>
                <label className={f.balanceEffect === "REDUCE_BALANCE" ? "selected" : ""}><input type="radio" name="legacy-effect" checked={f.balanceEffect === "REDUCE_BALANCE"} onChange={() => setInstrumentForm({ ...f, balanceEffect: "REDUCE_BALANCE" })} />
                  <span><b>Cari bakiyesinden düş</b><small>Eski dönem bakiyesini evrak düşülmeden (brüt) girdiyseniz bunu seçin. Evrak tutarı müşterinin borcundan düşülür.</small></span></label>
              </div></div>
              <label className="field wide"><span>Not (isteğe bağlı)</span><input maxLength={500} value={f.note} onChange={(e) => setInstrumentForm({ ...f, note: e.target.value })} placeholder="Örn. 2024 yılından kalan çek" /></label>
            </div>
            {f.dueDate < f.issueDate && <div className="error-box">Vade tarihi düzenleme tarihinden önce olamaz.</div>}
            {f.amount > 0 && <p className="info-note legacy-preview">Kayıttan sonra cari bakiyesi: <b>{legacyBalanceText(balanceAfter, money)}</b>{f.balanceEffect === "INCLUDED_IN_OPENING" ? " (değişmez)" : ` (${money(tryAmount)} düşülür)`}</p>}
            <div className="head-actions">
              <button type="button" className="mini-btn" disabled={busy} onClick={() => setInstrumentForm(null)}>Kapat</button>
              <button className="primary-btn" disabled={busy || instrumentInvalid}>{busy ? "Kaydediliyor…" : `${label}i kaydet`}</button>
            </div>
            <small className="muted-note">Kaydettikten sonra form açık kalır; sıradaki evrakı hemen girebilirsiniz.</small>
          </form>
        )}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Evrak</th><th>Keşideci / borçlu</th><th>Vade</th><th>Tutar</th><th>Durum</th><th>Cari etkisi</th></tr></thead>
            <tbody>
              {instruments.map((x) => (
                <tr key={x.id} className={["IN_PORTFOLIO", "GIVEN_TO_BANK"].includes(x.status) && x.dueDate < today() ? "overdue-row" : ""}>
                  <td><NavLink className="link-btn" to={`/kiymetli-evrak?filtre=ALL&ara=${encodeURIComponent(x.number)}`}>{x.number}</NavLink><small>{x.instrumentType === "CHECK" ? "Çek" : "Senet"} · teslim {dateText(x.receivedDate)}</small></td>
                  <td><b>{x.issuer}</b><small>{x.serialNumber}{x.bankName ? ` · ${x.bankName}` : ""}</small></td>
                  <td>{dateText(x.dueDate)}</td>
                  <td>{money(x.amount, x.currency)}{x.currency !== "TRY" && <small>{money(x.tryAmount)}</small>}</td>
                  <td>{renderStatus(x.status)}{x.currentHolder && x.currentHolder !== "Çelmak" && <small>{x.currentHolder}</small>}</td>
                  <td><small>{x.includedInOpening ? "Devirde düşülmüş" : "Cariden düşüldü"}</small></td>
                </tr>
              ))}
              {!instruments.length && <tr><td colSpan={6}><p className="muted-note"><Archive /> Bu cariye girilmiş eski dönem çek / senedi yok.</p></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {message && <div className="toast" role="status">{message}</div>}
      {error && <div className="error-box" role="alert">{error}</div>}
    </div>
  );
}
