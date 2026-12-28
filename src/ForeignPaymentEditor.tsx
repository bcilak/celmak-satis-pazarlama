import { businessToday } from "./businessDate";
import {
  foreignMethods,
  foreignMethodOf,
  foreignMethodRule,
  foreignMethodChange,
  foreignRowIssues,
  foreignConditions,
  foreignBases,
  foreignTemplate,
  foreignAmounts,
  foreignTermsEnglish,
  foreignPercent,
  isForeignDirectBasis,
  isForeignEventBasis,
  type ForeignTerms,
  type ForeignCondition,
  type ForeignMethod,
  type ForeignRow,
} from "./foreignPayments";
import { money } from "./types";
export function ForeignPaymentEditor({
  value,
  onChange,
  total,
  currency,
  advance,
  showAmounts = true,
}: {
  showAmounts?: boolean;
  value: ForeignTerms;
  onChange: (value: ForeignTerms) => void;
  total: number;
  currency: string;
  advance: number;
}) {
  const patch = (i: number, changes: Partial<ForeignRow>) =>
      onChange({
        ...value,
        rows: value.rows.map((r, n) => (n === i ? { ...r, ...changes } : r)),
      }),
    amounts = foreignAmounts(value, total, advance),
    sum = value.rows.reduce((s, r) => s + r.percent, 0);
  const percentValid =
    Math.abs(sum - 100) <= 0.00001 && value.rows.every((r) => r.percent > 0);
  return (
    <section className="panel pad">
      <h3>Yurt dışı ödeme planı</h3>
      <label className="field">
        <span>
          Başlangıç şablonu - yüzdeler ve ödeme bölümleri düzenlenebilir
        </span>
        <select
          value={value.condition}
          onChange={(e) =>
            onChange(foreignTemplate(e.target.value as ForeignCondition))
          }
        >
          {Object.entries(foreignConditions).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="info-note">
        Şablon adı yalnızca başlangıç önerisidir. Her bölümün gerçek ödeme
        yöntemi ayrıca seçilir; D/P at sight vadesizdir. Belgelerde girdiğiniz
        yüzdeler, açıklamalar ve vade başlangıcı kullanılır. İki bölümlü planda
        bir yüzdeyi değiştirince diğer bölüm %100'e tamamlanır. Başka bir şablon
        seçmek mevcut planı değiştirir.
      </p>
      {value.rows.length === 2 && (
        <div className="head-actions">
          {[20, 30, 50].map((percent) => (
            <button
              type="button"
              className="mini-btn"
              key={percent}
              onClick={() => onChange(foreignPercent(value, 0, percent))}
            >
              İlk ödeme %{percent} / kalan %{100 - percent}
            </button>
          ))}
        </div>
      )}
      {!showAmounts && (
        <p className="info-note">
          Miktarsız teklifte ödeme tutarı hesaplanmaz; yüzdeler kesinleşen
          tutara uygulanır.
        </p>
      )}
      <p className="info-note">
        Plan seçmek tahsilat oluşturmaz. Tarih bilinmiyorsa boş bırakın. B/L,
        evrakın bankaya ulaşması, ibraz/görülme ve kabul tarihleri ayrıdır; biri
        diğerinden tahmin edilmez. Yükleme öncesi ödeme tarihi elle girilir;
        ödeme koşulu sevkiyatı otomatik durdurmaz.
      </p>
      {value.rows.map((row, i) => {
        const method = foreignMethodOf(row, value.condition),
          rule = foreignMethodRule(method),
          issues = foreignRowIssues(row, value.condition);
        return (
          <section className="panel pad" key={i}>
            <h4>
              {i + 1}. ödeme · %{row.percent}{" "}
              {showAmounts
                ? percentValid
                  ? "· " + money(Math.max(0, amounts[i].amount), currency)
                  : "· Yüzdeleri tamamlayın"
                : ""}
            </h4>
            {method === "DA" && (
              <p className="info-note">
                D/A vadesi, evrakın alıcının bankasında görüldüğü/ibraz edildiği
                gerçek tarihten başlar. 30/60/90 veya anlaşılmış gün sayısını
                girin. Tarih bilinmiyorsa boş bırakın. 3–5 günlük tahsilat farkı
                asıl vadeye otomatik eklenmez; beklenen tahsilat tarihi ayrıca
                izlenir.
              </p>
            )}
            {issues.length > 0 && (
              <div className="error-box" role="alert">
                {issues.join(" ")}
                {rule && (
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => patch(i, foreignMethodChange(row, method))}
                  >
                    Bu bölümün vade kuralını uygula
                  </button>
                )}
              </div>
            )}
            <div className="form-grid">
              <label className="field">
                <span>Bu bölümün gerçek ödeme yöntemi</span>
                <select
                  aria-label={`${i + 1}. ödeme yöntemi`}
                  value={method}
                  onChange={(e) =>
                    patch(
                      i,
                      foreignMethodChange(row, e.target.value as ForeignMethod),
                    )
                  }
                >
                  {Object.entries(foreignMethods).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Ödeme açıklaması (belgede İngilizce)</span>
                <input
                  required
                  maxLength={160}
                  value={row.label}
                  onChange={(e) => patch(i, { label: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Ödeme yüzdesi</span>
                <input
                  aria-label={`${i + 1}. ödeme yüzdesi`}
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.01"
                  required
                  value={row.percent || ""}
                  onChange={(e) =>
                    onChange(foreignPercent(value, i, Number(e.target.value)))
                  }
                />
              </label>
              <label className="field">
                <span>Vade başlangıcı / ödeme aşaması</span>
                <select
                  value={row.basis}
                  disabled={!!rule}
                  onChange={(e) =>
                    patch(i, {
                      basis: e.target.value as ForeignRow["basis"],
                      days: 0,
                      baseDate: "",
                    })
                  }
                >
                  {Object.entries(foreignBases).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {!isForeignDirectBasis(row.basis) && (
                <label className="field">
                  <span>Başlangıçtan sonraki gün sayısı</span>
                  <input
                    type="number"
                    list="foreign-term-days"
                    required
                    min="0"
                    max={method === "DP_SIGHT" ? 0 : 365}
                    readOnly={method === "DP_SIGHT"}
                    step="1"
                    value={row.days}
                    onChange={(e) => patch(i, { days: Number(e.target.value) })}
                  />
                  <small>
                    {method === "DP_SIGHT"
                      ? "D/P at sight: görüldüğünde ödeme, ek vade 0 gün. Vadeli işlem için evrak mukabili veya B/L vadeli seçin."
                      : ""}
                  </small>
                  <small>
                    0: seçilen başlangıç tarihinde. 15/30/45/60/75/90 gün veya
                    özel gün.
                  </small>
                </label>
              )}
              <label className="field">
                <span>
                  {isForeignDirectBasis(row.basis)
                    ? "Beklenen ödeme tarihi"
                    : method === "DA"
                      ? "Evrakın alıcının bankasında görüldüğü tarih"
                      : "Seçilen olayın gerçekleşen tarihi"}{" "}
                  - biliniyorsa
                </span>
                <input
                  type="date"
                  min="2000-01-01"
                  max={
                    isForeignEventBasis(row.basis) ? businessToday() : undefined
                  }
                  value={row.baseDate}
                  onChange={(e) => patch(i, { baseDate: e.target.value })}
                />
                <small>
                  {amounts[i].dueDate
                    ? "Kararlaştırılan ödeme tarihi: " + amounts[i].dueDate
                    : "Başlangıç tarihi bekleniyor"}
                </small>
              </label>
            </div>
            {percentValid && amounts[i].appliedAdvance > 0 && (
              <p>
                Cari avansından karşılanan:{" "}
                {money(amounts[i].appliedAdvance, currency)}. Yukarıdaki tutar
                kalan ödemedir.
              </p>
            )}
            {value.rows.length > 1 && (
              <button
                type="button"
                className="mini-btn"
                onClick={() =>
                  onChange({
                    ...value,
                    rows: value.rows.filter((_, n) => n !== i),
                  })
                }
              >
                Bölümü kaldır
              </button>
            )}
          </section>
        );
      })}
      <datalist id="foreign-term-days">
        {[15, 30, 45, 60, 75, 90].map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <button
        type="button"
        className="mini-btn"
        disabled={value.rows.length >= 24}
        onClick={() =>
          onChange({
            ...value,
            rows: [
              ...value.rows,
              {
                percent: Math.max(0, Math.round((100 - sum) * 100) / 100),
                basis: "FIXED",
                method: "OTHER",
                days: 0,
                baseDate: "",
                label: "Payment",
              },
            ],
          })
        }
      >
        Ödeme bölümü ekle
      </button>
      {(Math.abs(sum - 100) > 0.00001 ||
        value.rows.some((r) => r.percent <= 0)) && (
        <p className="error-box" role="alert">
          Her bölümün yüzdesi sıfırdan büyük, toplamı %100 olmalı. Şu an %
          {sum.toLocaleString("tr-TR")}.
        </p>
      )}
      <p>
        <b>Belgede yer alacak ödeme koşulu:</b> {foreignTermsEnglish(value)}
      </p>
    </section>
  );
}
