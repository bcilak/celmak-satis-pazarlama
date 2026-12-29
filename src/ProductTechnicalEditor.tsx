import {useUnsavedChanges} from './useUnsavedChanges';
import {UnsavedChangesDialog} from './UnsavedChangesDialog';
import { useState, type FormEvent } from "react";
import { api } from "./api";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import { type Technical, type ProductPhoto } from "./exportTypes";
import { productImageUrl } from "./productImages";
type Card = {
  productId: number;
  version: number;
  unit: string;
  technical: Technical;
  photos: ProductPhoto[];
  canEdit: boolean;
};
const labels: Record<keyof Technical, string> = {
  englishName: "İngilizce ürün adı",
  netKg: "Birim net ağırlık (kg)",
  grossKg: "Birim brüt ağırlık (kg)",
  lengthCm: "Ürün uzunluk (cm)",
  widthCm: "Ürün genişlik (cm)",
  heightCm: "Ürün yükseklik (cm)",
  packageLengthCm: "Referans paket uzunluk (cm)",
  packageWidthCm: "Referans paket genişlik (cm)",
  packageHeightCm: "Referans paket yükseklik (cm)",
  hsCode: "HS / GTİP kodu",
  notes: "Teknik not",
};
export function ProductTechnicalEditor({ id,onSaved }: { id: number;onSaved?:()=>void }) {
  const [notice,setNotice]=useState('');
  const r = useRemoteResource<Card>(`/products/${id}/technical`);
  return (
    <section className="panel pad" id="teknik-bilgiler" style={{scrollMarginTop:24}}>
      <h2>Görseller ve teknik bilgiler · HS / kg</h2><p>HS kodunu, tek ürünün ağırlığını, ölçülerini ve İngilizce adını girip Teknik bilgileri kaydet düğmesine basın. Bilgiler yeni teklif ve ihracat belgelerinde kullanılır; eski belgeler korunur.</p>{notice&&<p role="status" className="info-note">{notice}</p>}
      <p className="info-note">
        Bilinmeyen değerleri boş bırakın. Paket ölçüsü ve birim brüt kg
        referanstır; gerçek sevkiyatın kap adedi ve toplam brüt kg bilgisi
        packing list üzerinde ayrıca girilir.
      </p>
      {r.data ? (
        <Editor
          key={`${id}-${r.data.version}-${r.data.photos.map((p) => `${p.id}:${p.primary}`).join()}`}
          card={r.data}
          reload={()=>{setNotice('Ürün kartı güncellendi. Geçmiş teklif ve belgeler değişmedi.');r.reload();onSaved?.();}}
        />
      ) : (
        <ListLoadStatus {...r} onRetry={r.reload} />
      )}
    </section>
  );
}
function Editor({ card, reload }: { card: Card; reload: () => void }) {
  const guard=useUnsavedChanges();
  const [technical, setTechnical] = useState(card.technical),
    [unit, setUnit] = useState(card.unit),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    if(busy)return;
    if(technical.netKg!==null&&technical.grossKg!==null&&technical.grossKg<technical.netKg){setMessage("Birim brüt kg, birim net kg değerinden küçük olamaz. Ağırlıkları kontrol edin.");return;}
    setBusy(true);
    setMessage("");
    try {
      await api(`/products/${card.productId}/technical`, {
        method: "PUT",
        previewBefore:{unit:card.unit,technical:card.technical},
        body: JSON.stringify({
          expectedVersion: card.version,
          unit,
          technical,
        }),
      });
      guard.allowLeave();reload();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setBusy(true);
    setMessage("");
    try {
      await api(
        `/products/${card.productId}/photos?caption=${encodeURIComponent(file.name)}`,
        { method: "POST", headers: { "content-type": file.type }, body: file },
      );
      reload();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function photo(id: number, data: object) {
    setBusy(true);
    try {
      await api(`/products/${card.productId}/photos/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      reload();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!card.canEdit&&<p className="info-note">Bu ürün kartını görüntüleyebilirsiniz; bilgileri düzenleme yetkiniz yok.</p>}
      <UnsavedChangesDialog guard={guard}/><form onSubmit={save} onChange={guard.markDirty}>
        <fieldset disabled={!card.canEdit || busy}>
          <div className="form-grid">
            <label className="field">
              Satış birimi
              <input
                required
                maxLength={20}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
            </label>
            {Object.entries(labels).map(([key, label]) => {
              const k = key as keyof Technical,
                value = technical[k],
                numeric = typeof value === "number" || value === null;
              return (
                <label className="field" key={key}>
                  {label}
                  <input
                    type={numeric ? "number" : "text"}
                    step="any"
                    min={numeric ? "0.000001" : undefined}
                    max={numeric ? 1e9 : undefined}
                    maxLength={numeric?undefined:k==='notes'?2000:k==='englishName'?500:32}
                    value={value ?? ""}
                    onChange={(e) =>
                      setTechnical((t) => ({
                        ...t,
                        [key]: numeric
                          ? e.target.value === ""
                            ? null
                            : Number(e.target.value)
                          : e.target.value,
                      }))
                    }
                  />
                </label>
              );
            })}
          </div>
          {card.canEdit && (
            <button className="primary-btn">Teknik bilgileri kaydet</button>
          )}
        </fieldset>
      </form>
      {guard.dirty&&<p className="info-note">Teknik bilgilerde kaydedilmemiş değişiklik var. Görsel eklemeden veya değiştirmeden önce Teknik bilgileri kaydet düğmesine basın.</p>}
      <div className="export-photos">
        {card.photos.map((p) => (
          <figure key={p.id}>
            <img
              src={productImageUrl(p.url)}
              alt={p.caption || "Ürün görseli"}
            />
            <figcaption>{p.primary ? "Ana görsel" : ""}</figcaption>
            {card.canEdit && (
              <>
                <button
                  className="mini-btn"
                  disabled={busy || guard.dirty || !!p.primary}
                  onClick={() => photo(p.id, { primary: true })}
                >
                  Ana görsel yap
                </button>
                <button
                  className="mini-btn"
                  disabled={busy||guard.dirty}
                  onClick={() => photo(p.id, { active: false })}
                >
                  Kaldır
                </button>
              </>
            )}
          </figure>
        ))}
      </div>
      {card.canEdit && (
        <label className="field">
          Ürün görseli yükle (JPEG, PNG, WebP; en fazla 2 MB)
          <input
            disabled={busy||guard.dirty}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
      )}
      {message && (
        <p role="alert" className="info-note">
          {message}
        </p>
      )}
    </>
  );
}
