import { useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Bookmark, X } from "lucide-react";
import {
  readSavedViews,
  filterQuery,
  type SavedView,
} from "./savedViewStorage";
export function SavedViews({ userId }: { userId: number }) {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const scope = "REAL";
  const storageKey = `celmak-views:${userId}:${pathname}:${scope}${params.get("company")==="CELPA"?":CELPA":""}`;
  return (
    <ViewControls
      key={storageKey}
      storageKey={storageKey}
      params={params}
      apply={(query) => {const next=new URLSearchParams(query);if(params.has("company"))next.set("company",params.get("company")!);setParams(next);}}
    />
  );
}
function ViewControls({
  storageKey,
  params,
  apply,
}: {
  storageKey: string;
  params: URLSearchParams;
  apply: (query: string) => void;
}) {
  const [views, setViews] = useState<SavedView[]>(() => {
    try {
      return readSavedViews(localStorage.getItem(storageKey));
    } catch {
      return [];
    }
  });
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  function write(next: SavedView[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setViews(next);
      return true;
    } catch {
      setMessage(
        "Tarayıcı bu görünümü kaydedemedi. Mevcut filtrelerle çalışmaya devam edebilirsiniz.",
      );
      return false;
    }
  }
  function save() {
    const title = name.trim();
    if (!title) return;
    const exists = views.some((v) => v.name === title);
    if (!exists && views.length >= 8) {
      setMessage(
        "En fazla 8 görünüm kaydedebilirsiniz. Kullanmadığınız bir görünümü kaldırın.",
      );
      return;
    }
    const next = [
      ...views.filter((v) => v.name !== title),
      { name: title, query: filterQuery(params) },
    ];
    if (write(next)) {
      setEditing(false);
      setName("");
      setMessage(
        exists ? "Görünüm güncellendi." : "Görünüm bu tarayıcıda kaydedildi.",
      );
    }
  }
  return (
    <section className="saved-views no-print" aria-label="Kaydedilen filtreler">
      <div>
        <Bookmark size={15} />
        <b>Filtrelerim</b>
        {views.map((view) => (
          <span className="saved-view" key={view.name}>
            <button
              type="button"
              aria-pressed={filterQuery(params) === view.query}
              onClick={() => {
                apply(view.query);
                setMessage("");
              }}
            >
              {view.name}
            </button>
            <button
              type="button"
              aria-label={view.name + " görünümünü kaldır"}
              onClick={() => {
                if (write(views.filter((v) => v.name !== view.name)))
                  setMessage("Görünüm kaldırıldı.");
              }}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            setEditing((v) => !v);
            setMessage("");
          }}
        >
          Bu filtreyi kaydet
        </button>
      </div>
      {editing && (
        <div>
          <input
            autoFocus
            aria-label="Görünüm adı"
            placeholder="Örn. Bu ayın siparişleri"
            value={name}
            maxLength={48}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
          />
          <button
            type="button"
            className="mini-btn"
            disabled={!name.trim()}
            onClick={save}
          >
            Kaydet
          </button>
          <button
            type="button"
            className="text-btn"
            onClick={() => setEditing(false)}
          >
            Vazgeç
          </button>
          <small>Aynı adla kaydetmek mevcut görünümü günceller.</small>
        </div>
      )}
      {message && <small role="status">{message}</small>}
    </section>
  );
}
