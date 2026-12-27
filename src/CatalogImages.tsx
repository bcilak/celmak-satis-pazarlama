import { useEffect, useRef, useState } from "react";
import { archivePhotos, type ArchivePhoto } from "./archiveImages";
import { api } from "./api";
import { useRemoteResource } from "./useRemoteResource";
import { BusinessNavLink as NavLink } from "./BusinessFilterControls";
import { ListLoadStatus } from "./ListLoadStatus";
import type { Product } from "./types";
export function CatalogImages() {
  const [photos, setPhotos] = useState<
      (ArchivePhoto & { url: string; productId: number; saved: boolean })[]
    >([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [search, setSearch] = useState("");
  const urls = useRef<string[]>([]),
    products = useRemoteResource<Product[]>("/products");
  useEffect(
    () => () => {
      urls.current.forEach(URL.revokeObjectURL);
    },
    [],
  );
  async function load(file: File) {
    setBusy(true);
    setMessage("");
    try {
      const result = await archivePhotos(file);
      urls.current.forEach(URL.revokeObjectURL);
      const next = result.map((p) => ({
        ...p,
        url: URL.createObjectURL(p.blob),
        productId: 0,
        saved: false,
      }));
      urls.current = next.map((p) => p.url);
      setPhotos(next);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(n: number) {
    const p = photos[n];
    if (!p.productId) return;
    setBusy(true);
    setMessage("");
    try {
      await api(
        `/products/${p.productId}/photos?caption=${encodeURIComponent(p.name)}`,
        { method: "POST", headers: { "content-type": p.mime }, body: p.blob },
      );
      setPhotos((rows) =>
        rows.map((p, i) => (i === n ? { ...p, saved: true } : p)),
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const options = (products.data || []).filter((p) =>
    (p.name + " " + p.code)
      .toLocaleLowerCase("tr")
      .includes(search.toLocaleLowerCase("tr")),
  );
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Katalog görsellerini eşleştir</h1>
          <p>
            Yüklediğiniz katalogdan gerçek görselleri seçip ürün kartlarına
            bağlayın.
          </p>
        </div>
        <NavLink to="/ihracat-dosyalari">İhracat dosyaları</NavLink>
      </header>
      <section className="panel pad">
        <p className="info-note">
          Resim ve model eşleşmesi otomatik tahmin edilmez. Her resmi kontrol
          edip doğru ürün koduna bağlayın. Farklı makine varyantlarını
          karıştırmayın. Bu işlem fiyat veya teknik bilgi aktarmıyor.
        </p>
        <label className="field">
          Resimli XLSX veya DOCX (en fazla 40 MB)
          <input
            type="file"
            disabled={busy}
            accept=".xlsx,.docx"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = "";
            }}
          />
        </label>
        <label className="field">
          Ürün seçeneklerinde ara
          <input value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <ListLoadStatus {...products} onRetry={products.reload} />
        {message && <p role="alert">{message}</p>}
        <p>
          {photos.length} uygun görsel · {photos.filter((p) => p.saved).length}{" "}
          ürüne bağlandı
        </p>
        <div className="export-photos">
          {photos.map((p, n) => (
            <figure key={p.url}>
              <img src={p.url} alt={p.name} />
              <figcaption>{p.name}</figcaption>
              <label className="field">
                Eşleşen ürün
                <select
                  disabled={busy || p.saved}
                  value={p.productId}
                  onChange={(e) =>
                    setPhotos((rows) =>
                      rows.map((p, i) =>
                        i === n
                          ? { ...p, productId: Number(e.target.value) }
                          : p,
                      ),
                    )
                  }
                >
                  <option value="0">Ürün seçin</option>
                  {(p.productId && !options.some((x) => x.id === p.productId)
                    ? [
                        products.data!.find((x) => x.id === p.productId)!,
                        ...options,
                      ]
                    : options
                  )
                    .filter(Boolean)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.code} · {x.name}
                      </option>
                    ))}
                </select>
              </label>
              <button
                className="primary-btn"
                disabled={busy || !p.productId || p.saved}
                onClick={() => void save(n)}
              >
                {p.saved ? "Kaydedildi" : "Bu ürüne bağla"}
              </button>
              {p.saved && (
                <NavLink to={`/urunler/${p.productId}`}>
                  Ürün kartını aç
                </NavLink>
              )}
            </figure>
          ))}
        </div>
      </section>
    </>
  );
}
