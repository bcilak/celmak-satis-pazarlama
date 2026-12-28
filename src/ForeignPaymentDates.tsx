import { businessToday } from "./businessDate";
import { useState } from "react";
import { api } from "./api";
import {
  foreignMethods,
  foreignMethodOf,
  foreignRowIssues,
  foreignBases,
  foreignConditions,
  foreignTermsEnglish,
  isForeignDirectBasis,
  isForeignEventBasis,
  type ForeignTerms,
  type ForeignMethod,
  type ForeignCondition,
  type ForeignBasis,
} from "./foreignPayments";
import { money } from "./types";
type Row = {
  id: number;
  foreignLabel?: string;
  foreignPercent?: number | null;
  foreignMethod?: ForeignMethod;
  foreignCondition?: ForeignCondition;
  dueBasis?: string;
  baseDate?: string;
  dueDate: string;
  termDays?: number;
  amount: number;
  paidAmount: number;
  currency: string;
  status: string;
  expectedCollectionDate?: string;
  collectionNote?: string;
};
type Doc = {
  sale: { id: number; foreignPaymentTerms?: string | null; status?: string };
  schedule: Row[];
};
export function ForeignPaymentDates({
  data,
  canEdit,
  onSaved,
}: {
  data: Doc;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [dates, setDates] = useState<Record<number, string>>({}),
    [expectations, setExpectations] = useState<
      Record<number, { date: string; note: string }>
    >({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!data.sale.foreignPaymentTerms) return null;
  const terms = JSON.parse(data.sale.foreignPaymentTerms) as ForeignTerms,
    rows = data.schedule.filter((r) => r.foreignLabel),
    changed = rows.filter(
      (r) => dates[r.id] !== undefined && dates[r.id] !== r.baseDate,
    ),
    expectedChanges = rows.filter(
      (r) =>
        expectations[r.id] &&
        (expectations[r.id].date !== (r.expectedCollectionDate || "") ||
          expectations[r.id].note !== (r.collectionNote || "")),
    );
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/sales/${data.sale.id}/foreign-payment-dates`, {
        method: "PUT",
        body: JSON.stringify({
          rows: changed.map((r) => ({
            id: r.id,
            baseDate: dates[r.id],
            expectedBaseDate: r.baseDate || "",
            expectedDueDate: r.dueDate,
          })),
        }),
      });
      setDates({});
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveExpected() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/sales/${data.sale.id}/foreign-collection-expectations`, {
        method: "PUT",
        body: JSON.stringify({
          rows: expectedChanges.map((r) => ({
            id: r.id,
            ...expectations[r.id],
            expectedDate: r.expectedCollectionDate || "",
            expectedNote: r.collectionNote || "",
          })),
        }),
      });
      setExpectations({});
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function expectation(row: Row, patch: { date?: string; note?: string }) {
    setExpectations((prev) => ({
      ...prev,
      [row.id]: {
        ...(prev[row.id] || {
          date: row.expectedCollectionDate || "",
          note: row.collectionNote || "",
        }),
        ...patch,
      },
    }));
  }
  return (
    <section className="panel pad">
      <h2>Yurt dışı ödeme planı</h2>
      <small>
        Başlangıç şablonu: {foreignConditions[terms.condition]} · Gerçek koşul
        aşağıdaki plandır.
      </small>
      <p>{foreignTermsEnglish(terms)}</p>
      <p className="info-note">
        Ödeme koşulu tahsilat değildir. Revizyonda tahsil edilmiş bölümler
        korunur; yalnızca değiştirilebilir kalan plan yeniden düzenlenir. B/L,
        bankaya ibraz/görülme ve kabul tarihleri ayrı başlangıçlardır. Eksik
        gerçekleşme tarihi sonradan girilebilir. Beklenen tahsilat tarihi ayrı
        bir takip alanıdır; asıl vadeyi, borcu veya tahsilatı değiştirmez.
        Gecikme sevkiyatı otomatik durdurmaz.
      </p>
      {rows.map((r) => {
        const actual = {
            percent: r.foreignPercent ?? 100,
            label: r.foreignLabel || "",
            basis: r.dueBasis as ForeignBasis,
            days: r.termDays || 0,
            baseDate: r.baseDate || "",
            ...(r.foreignMethod ? { method: r.foreignMethod } : {}),
          },
          condition = r.foreignCondition || terms.condition,
          issues = foreignRowIssues(actual, condition);
        const expected = expectations[r.id] || {
          date: r.expectedCollectionDate || "",
          note: r.collectionNote || "",
        };
        return (
          <div className="panel pad" key={r.id}>
            <p>{foreignMethods[foreignMethodOf(actual, condition)]}</p>
            {issues.length > 0 && (
              <p className="error-box">
                {issues.join(" ")} Önceki vade otomatik değiştirilmedi; ödeme
                planı revizyonuyla kontrol edin.
              </p>
            )}
            <b>
              {r.foreignPercent != null ? "%" + r.foreignPercent + " · " : ""}
              {r.foreignLabel} · {money(r.amount, r.currency)}
            </b>
            <p>
              {foreignBases[r.dueBasis as keyof typeof foreignBases]}
              {r.termDays ? " + " + r.termDays + " gün" : ""} ·{" "}
              {r.dueDate
                ? "Kararlaştırılan vade: " + r.dueDate
                : "Başlangıç tarihi bekleniyor"}
            </p>
            <p>
              Tahsil edilen: {money(r.paidAmount, r.currency)} · Kalan:{" "}
              {money(Math.max(0, r.amount - r.paidAmount), r.currency)}
            </p>
            {canEdit && (r.paidAmount === 0 || !r.baseDate) && (
              <label className="field">
                <span>
                  {isForeignDirectBasis(r.dueBasis || "")
                    ? "Kararlaştırılan ödeme tarihi"
                    : foreignMethodOf(actual, condition) === "DA" &&
                        actual.basis === "PRESENTATION"
                      ? "Evrakın alıcının bankasında görüldüğü tarih"
                      : "Seçilen olayın gerçekleşen tarihi"}
                </span>
                <input
                  type="date"
                  min="2000-01-01"
                  max={
                    isForeignEventBasis(r.dueBasis || "")
                      ? businessToday()
                      : undefined
                  }
                  disabled={busy || issues.length > 0}
                  value={dates[r.id] ?? r.baseDate ?? ""}
                  onChange={(e) =>
                    setDates({ ...dates, [r.id]: e.target.value })
                  }
                />
              </label>
            )}
            {canEdit &&
            ["APPROVED", "COMPLETED"].includes(data.sale.status || "") &&
            r.amount - r.paidAmount > 0.009 ? (
              <div className="form-grid">
                <label className="field">
                  <span>Beklenen tahsilat tarihi - ayrı takip bilgisi</span>
                  <input
                    type="date"
                    min="2000-01-01"
                    disabled={busy}
                    value={expected.date}
                    onChange={(e) => expectation(r, { date: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Tahsilat beklentisi / değişiklik gerekçesi</span>
                  <textarea
                    maxLength={1000}
                    disabled={busy}
                    value={expected.note}
                    onChange={(e) => expectation(r, { note: e.target.value })}
                  />
                </label>
              </div>
            ) : (
              <>
                <p>
                  Beklenen tahsilat:{" "}
                  {r.expectedCollectionDate || "Belirtilmedi"}
                </p>
                {r.collectionNote && <p>{r.collectionNote}</p>}
              </>
            )}
          </div>
        );
      })}
      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}
      {canEdit && changed.length > 0 && (
        <button
          type="button"
          className="primary-btn"
          disabled={busy}
          onClick={save}
        >
          Kararlaştırılan ödeme tarihlerini kaydet
        </button>
      )}{" "}
      {canEdit && expectedChanges.length > 0 && (
        <button
          type="button"
          className="primary-btn"
          disabled={
            busy || expectedChanges.some((r) => !expectations[r.id].note.trim())
          }
          onClick={saveExpected}
        >
          Tahsilat beklentilerini kaydet
        </button>
      )}
    </section>
  );
}
