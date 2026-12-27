import { useSearchParams } from "react-router-dom";
import { ReportTabs } from "./UnbackedReport";
import { RecordLink } from "./RecordLink";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import {
  foreignConditions,
  foreignBases,
  foreignMethods,
} from "./foreignPayments";
import { money } from "./types";
import { downloadCsv } from "./csv";
type Row = {
  id: number;
  saleId: number;
  saleNumber: string;
  customerId: number;
  customerName: string;
  condition: keyof typeof foreignConditions;
  method: keyof typeof foreignMethods;
  ruleWarning: string;
  label: string;
  percent: number | null;
  english: string;
  basis: keyof typeof foreignBases;
  days: number;
  dueDate: string;
  expectedCollectionDate: string;
  collectionNote: string;
  amount: number;
  paidAmount: number;
  remaining: number;
  currency: string;
  state: string;
  overdue: boolean;
};
const states: Record<string, string> = {
  ALL: "Tüm durumlar",
  WAITING_DATE: "Tarih bekleniyor",
  UPCOMING: "Vadesi gelen / gelecek",
  OVERDUE: "Vadesi geçmiş",
  PARTIAL: "Kısmen tahsil edildi",
  PAID: "Tamamen tahsil edildi",
};
export function ForeignPaymentReport() {
  const [params, setParams] = useSearchParams(),
    condition = params.get("condition") || "ALL",
    state = params.get("state") || "ALL",
    method = params.get("method") || "ALL";
  const q = new URLSearchParams(params);
  q.set("condition", condition);
  q.set("state", state);
  q.set("method", method);
  const { data, error, loading, reload } = useRemoteResource<{
    today: string;
    rows: Row[];
  }>("/reports/foreign-payments?" + q);
  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next);
  };
  const rows = data?.rows || [];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Yurt dışı ödeme takibi</h1>
          <p>
            Ana mamul ve parça siparişlerinin gerçek ödeme planları ve tahsilat
            beklentileri.
          </p>
        </div>
        <div className="head-actions no-print">
          <button
            className="mini-btn"
            disabled={!rows.length}
            onClick={() =>
              downloadCsv(
                "celmak-yurtdisi-odemeler.csv",
                [
                  "Cari",
                  "Sipariş",
                  "Başlangıç şablonu",
                  "Gerçek ödeme yöntemi",
                  "Kontrol uyarısı",
                  "Plan payı (%)",
                  "Ödeme açıklaması",
                  "Vade başlangıcı",
                  "Gün",
                  "Kararlaştırılan vade",
                  "Beklenen tahsilat",
                  "Tahsilat notu",
                  "Para birimi",
                  "Tutar",
                  "Tahsil edilen",
                  "Kalan",
                  "Durum",
                ],
                rows.map((r) => [
                  r.customerName,
                  r.saleNumber,
                  foreignConditions[r.condition],
                  foreignMethods[r.method],
                  r.ruleWarning,
                  r.percent ?? "",
                  r.label,
                  foreignBases[r.basis],
                  r.days,
                  r.dueDate || "Tarih bekleniyor",
                  r.expectedCollectionDate,
                  r.collectionNote,
                  r.currency,
                  r.amount,
                  r.paidAmount,
                  r.remaining,
                  r.overdue ? "Vadesi geçmiş" : states[r.state],
                ]),
              )
            }
          >
            CSV indir
          </button>
          <button className="mini-btn" onClick={() => window.print()}>
            Yazdır / PDF
          </button>
        </div>
      </div>
      <ReportTabs />
      <section className="panel pad no-print">
        <div className="form-grid">
          <label className="field">
            <span>Gerçek ödeme yöntemi</span>
            <select
              value={method}
              onChange={(e) => change("method", e.target.value)}
            >
              <option value="ALL">Tüm yöntemler</option>
              {Object.entries(foreignMethods).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Başlangıç şablonu</span>
            <select
              value={condition}
              onChange={(e) => change("condition", e.target.value)}
            >
              <option value="ALL">Tüm ödeme şablonları</option>
              {Object.entries(foreignConditions).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Ödeme durumu</span>
            <select
              value={state}
              onChange={(e) => change("state", e.target.value)}
            >
              {Object.entries(states).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <p className="info-note">
        {data?.today} itibarıyla. Gecikme kararlaştırılan vadeye göre
        gösterilir; beklenen tahsilat tarihi bu vadeyi değiştirmez. Tarihi
        bilinmeyen bölüm gecikmiş sayılmaz. Şablon adı yüzdeleri sınırlamaz;
        yüzdeler ilgili bölümün oluşturulduğu plana aittir (revizyonda yalnızca
        kalan tutarın planı olabilir). Farklı para birimleri toplanmaz. Cari
        borcun tamamı için cari ekstresini inceleyin.
      </p>
      <ListLoadStatus error={error} loading={loading} onRetry={reload} />
      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Cari / sipariş</th>
              <th>Ödeme planı / şablon</th>
              <th>Kararlaştırılan vade</th>
              <th>Beklenen tahsilat</th>
              <th>Tutar</th>
              <th>Tahsil edilen</th>
              <th>Kalan / durum</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <RecordLink kind="customer" id={r.customerId}>
                    {r.customerName}
                  </RecordLink>
                  <small>
                    <RecordLink kind="sale" id={r.saleId}>
                      {r.saleNumber}
                    </RecordLink>
                  </small>
                </td>
                <td>
                  {r.english}
                  <small>{foreignMethods[r.method]}</small>
                  {r.ruleWarning && (
                    <small className="error-box">
                      {r.ruleWarning} Önceki kayıt otomatik değiştirilmedi.
                    </small>
                  )}
                  <small>
                    Başlangıç şablonu: {foreignConditions[r.condition]}
                  </small>
                </td>
                <td>
                  {r.dueDate || "Başlangıç tarihi bekleniyor"}
                  <small>
                    {foreignBases[r.basis]}
                    {r.days ? " + " + r.days + " gün" : ""}
                  </small>
                </td>
                <td>
                  {r.expectedCollectionDate || "Belirtilmedi"}
                  {r.collectionNote && <small>{r.collectionNote}</small>}
                </td>
                <td>{money(r.amount, r.currency)}</td>
                <td>{money(r.paidAmount, r.currency)}</td>
                <td>
                  {money(r.remaining, r.currency)}
                  <small>
                    {r.overdue ? "Vadesi geçmiş · " : ""}
                    {states[r.state]}
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !error && !rows.length && (
          <p className="empty-inline">
            Bu filtrelerde ödeme bölümü bulunamadı.
          </p>
        )}
      </section>
    </>
  );
}
