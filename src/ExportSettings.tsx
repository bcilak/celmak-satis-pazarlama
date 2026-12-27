import { useState, type FormEvent } from "react";
import { api } from "./api";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import { BusinessNavLink as NavLink } from "./BusinessFilterControls";
import {
  type ExportProfile,
  type ExportTemplate,
  type ExportDocumentType,
  documentLabels,
} from "./exportTypes";
type Settings = {
  profile: { version: number; data: ExportProfile };
  templates: Record<ExportDocumentType, ExportTemplate>;
  canEdit: boolean;
};
const fields: Record<
  Exclude<keyof ExportProfile, "confirmed" | "banks">,
  string
> = {
  legalName: "Resmî şirket unvanı",
  address: "Şirket adresi",
  tax: "Vergi bilgileri",
  registry: "Ticaret sicil numarası",
  mersis: "MERSİS",
  email: "E-posta",
  phone: "Telefon",
  loadingAddress: "Yükleme adresi",
};
export function ExportSettings() {
  const r = useRemoteResource<Settings>("/export-settings");
  return (
    <>
      <header className="page-head">
        <div>
          <h1>İhracat firma ve belge ayarları</h1>
          <p>
            Üstte seçilen şirketin bilgileri kaydedilir. ÇELMAK ve ÇELPA
            ayarları ayrıdır.
          </p>
        </div>
        <NavLink to="/ihracat-dosyalari">İhracat dosyaları</NavLink>
      </header>
      {r.data ? (
        <Editor
          key={r.data.profile.version}
          settings={r.data}
          reload={r.reload}
        />
      ) : (
        <ListLoadStatus {...r} onRetry={r.reload} />
      )}
    </>
  );
}
function Editor({
  settings,
  reload,
}: {
  settings: Settings;
  reload: () => void;
}) {
  const [profile, setProfile] = useState(settings.profile.data),
    [templates, setTemplates] = useState(settings.templates),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/export-settings", {
        method: "PUT",
        body: JSON.stringify({
          expectedVersion: settings.profile.version,
          profile,
          templates,
        }),
      });
      reload();
      setMessage("Ayarlar kaydedildi.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={!settings.canEdit || busy}>
        <section className="panel pad">
          <h2>Belgeyi düzenleyen şirket</h2>
          <p className="info-note">
            Örnek belgelerdeki farklı adres ve banka bilgileri otomatik
            aktarılmaz. Yetkili firmadan teyit edilen bilgileri girin.
          </p>
          <div className="form-grid">
            {Object.entries(fields).map(([k, l]) => (
              <label className="field" key={k}>
                {l}
                <input
                  value={profile[k as keyof typeof fields]}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, [k]: e.target.value }))
                  }
                />
              </label>
            ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={profile.confirmed}
              onChange={(e) =>
                setProfile((p) => ({ ...p, confirmed: e.target.checked }))
              }
            />{" "}
            Bu şirket bilgileri firma tarafından teyit edildi
          </label>
        </section>
        <section className="panel pad">
          <h2>Banka hesapları</h2>
          {profile.banks.map((b, n) => (
            <div className="export-bank" key={b.id}>
              <div className="form-grid">
                <label className="field">
                  Para birimi
                  <select
                    value={b.currency}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        banks: p.banks.map((x, i) =>
                          i === n
                            ? {
                                ...x,
                                currency: e.target.value as typeof b.currency,
                              }
                            : x,
                        ),
                      }))
                    }
                  >
                    {["TRY", "EUR", "USD"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {(
                  [
                    ["bank", "Banka"],
                    ["branch", "Şube"],
                    ["beneficiary", "Hesap sahibi"],
                    ["iban", "IBAN / hesap numarası"],
                    ["swift", "SWIFT"],
                  ] as const
                ).map(([k, l]) => (
                  <label className="field" key={k}>
                    {l}
                    <input
                      value={b[k]}
                      onChange={(e) =>
                        setProfile((p) => ({
                          ...p,
                          banks: p.banks.map((x, i) =>
                            i === n ? { ...x, [k]: e.target.value } : x,
                          ),
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={b.confirmed}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      banks: p.banks.map((x, i) =>
                        i === n ? { ...x, confirmed: e.target.checked } : x,
                      ),
                    }))
                  }
                />{" "}
                Hesap firma tarafından teyit edildi
              </label>
              <button
                type="button"
                className="mini-btn"
                onClick={() =>
                  setProfile((p) => ({
                    ...p,
                    banks: p.banks.filter((_, i) => i !== n),
                  }))
                }
              >
                Hesabı kaldır
              </button>
            </div>
          ))}
          <button
            type="button"
            className="mini-btn"
            onClick={() =>
              setProfile((p) => ({
                ...p,
                banks: [
                  ...p.banks,
                  {
                    id: crypto.randomUUID(),
                    currency: "EUR",
                    bank: "",
                    branch: "",
                    beneficiary: "",
                    iban: "",
                    swift: "",
                    confirmed: false,
                  },
                ],
              }))
            }
          >
            Banka hesabı ekle
          </button>
        </section>
        <section className="panel pad">
          <h2>Belge şablonları</h2>
          <p>
            Başlık, gösterilen alanlar ve alt not değiştirilebilir. Kaydedilmiş
            belgeler kendi şablon sürümünü korur.
          </p>
          {(Object.keys(documentLabels) as ExportDocumentType[]).map((type) => (
            <div className="export-bank" key={type}>
              <h3>{documentLabels[type]}</h3>
              <label className="field">
                Belge başlığı
                <input
                  value={templates[type].title}
                  onChange={(e) =>
                    setTemplates((t) => ({
                      ...t,
                      [type]: { ...t[type], title: e.target.value },
                    }))
                  }
                />
              </label>
              {(
                [
                  ["bilingual", "Türkçe ürün adını da göster"],
                  ["showHS", "HS / GTİP"],
                  ["showBank", "Banka bilgisi"],
                  ["showSerials", "Seri numaraları"],
                  ["showImages", "Ürün görselleri"],
                ] as const
              ).map(([k, l]) => (
                <label className="export-check" key={k}>
                  <input
                    type="checkbox"
                    checked={templates[type][k]}
                    onChange={(e) =>
                      setTemplates((t) => ({
                        ...t,
                        [type]: { ...t[type], [k]: e.target.checked },
                      }))
                    }
                  />
                  {l}
                </label>
              ))}
              <label className="field">
                Alt not
                <textarea
                  value={templates[type].footer}
                  onChange={(e) =>
                    setTemplates((t) => ({
                      ...t,
                      [type]: { ...t[type], footer: e.target.value },
                    }))
                  }
                />
              </label>
            </div>
          ))}
        </section>
        {settings.canEdit && (
          <button className="primary-btn">Ayarları kaydet</button>
        )}
      </fieldset>
      {message && (
        <p role="status" className="info-note">
          {message}
        </p>
      )}
    </form>
  );
}
