import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, X, RefreshCw, ArrowRight, ClipboardList } from "lucide-react";
import { api } from "./api";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import { money, statusLabels, type User } from "./types";

type Item = {
  id: number;
  label: string;
  description: string;
  href: string;
  status?: string;
  date?: string;
  amount?: number;
  currency?: string;
  isTest?: number;
};
type Group = {
  key: string;
  title: string;
  count: number;
  items: Item[];
  hint?: string;
};
const can = (user: User, p: string) =>
  user.role === "ADMIN" || !!user.permissions?.includes(p);
const extraLabels: Record<string, string> = {
  ACTIVE: "Aktif",
  INACTIVE: "Pasif",
  OVERDUE: "Gecikmiş",
  UPCOMING: "Yaklaşıyor",
};
const label = (status: string) =>
  extraLabels[status] || statusLabels[status] || status;
const scopes: Record<string, string> = {
  REAL: "Gerçek cariler",
  TEST: "Test carileri",
  ALL: "Tüm cariler (test dahil)",
};
const scopeText = () =>
  scopes[sessionStorage.getItem("celmak-data-scope") || "REAL"] || scopes.REAL;

export function GlobalSearch({ user }: { user: User }) {
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0),
    [retry, setRetry] = useState(0),
    [generation, setGeneration] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    groups: Group[];
    total: number;
    error: string;
  }>({ key: "", groups: [], total: 0, error: "" });
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const key = query.trim() + "#" + retry + "#" + generation;
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!event.repeat && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if(!open)setGeneration(v=>v+1);
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [open]);
  useEffect(() => {
    const modal = dialog.current;
    if (open && modal && !modal.open) {
      modal.showModal();
      input.current?.focus();
    }
    return () => modal?.close();
  }, [open]);
  useEffect(() => {
    if (!open || query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ groups: Group[]; total: number }>(
        "/search?q=" + encodeURIComponent(query.trim()),
        { signal: controller.signal },
      )
        .then((data) => {
          if (!controller.signal.aborted)
            setResult({ key, ...data, error: "" });
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setResult({ key, groups: [], total: 0, error: e.message });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, key]);
  const loading = query.trim().length >= 2 && result.key !== key;
  const groups = !loading && query.trim().length >= 2 ? result.groups : [];
  const items = groups.flatMap((g) => g.items);
  const activeIndex = Math.min(active, Math.max(0, items.length - 1));
  useEffect(() => {
    if (open)
      document
        .getElementById("module-result-" + activeIndex)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);
  const visit = (href: string) => {
    setOpen(false);
    navigate(href);
  };
  return (
    <>
      <button
        type="button"
        className="mini-btn global-search-trigger"
        aria-label="Genel arama"
        onClick={() => {setGeneration(v=>v+1);setActive(0);setOpen(true);}}
      >
        <Search size={16} />
        <span>Genel arama</span>
        <kbd>Ctrl K</kbd>
      </button>
      {open && (
        <dialog
          ref={dialog}
          className="global-search-dialog"
          aria-label="Tüm modülde ara"
          onCancel={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="global-search-surface">
            <header>
              <div>
                <b>Modülde ara</b>
                <small>{scopeText()} · Yetkiniz olan kayıtlarda arar</small>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Aramayı kapat"
                onClick={() => setOpen(false)}
              >
                <X />
              </button>
            </header>
            <label className="search-input">
              <Search />
              <input
                ref={input}
                role="combobox"
                aria-label="Cari, sipariş, sevkiyat veya evrak ara"
                aria-autocomplete="list"
                aria-expanded={!!items.length}
                aria-controls="module-search-results"
                aria-activedescendant={
                  items.length ? "module-result-" + activeIndex : undefined
                }
                value={query}
                maxLength={100}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                placeholder="Cari adı, sipariş / sevk no, çek seri no…"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((v) =>
                      Math.max(0, Math.min(v + 1, items.length - 1)),
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((v) => Math.max(0, v - 1));
                  } else if (e.key === "Enter" && items[activeIndex]) {
                    e.preventDefault();
                    visit(items[activeIndex].href);
                  }
                }}
              />
            </label>
            {query.trim().length < 2 ? (
              <div className="search-shortcuts">
                <p>En az 2 karakter yazın. ↑ ↓ ile seçin, Enter ile açın.</p>
                {can(user, "CUSTOMERS") && (
                  <button
                    className="mini-btn"
                    onClick={() => visit("/musteriler")}
                  >
                    Carilere git
                  </button>
                )}
                {can(user, "SALES") && (
                  <button
                    className="mini-btn"
                    onClick={() => visit("/satislar")}
                  >
                    Siparişlere git
                  </button>
                )}
                {can(user, "SHIPMENTS") && (
                  <button
                    className="mini-btn"
                    onClick={() => visit("/sevkiyatlar")}
                  >
                    Sevkiyatlara git
                  </button>
                )}
              </div>
            ) : (
              <>
                <p role="status" className="search-status">
                  {loading
                    ? "Aranıyor…"
                    : result.error
                      ? "Arama tamamlanamadı"
                      : `${result.total} eşleşme. Her bölümde ilk 6 kayıt gösterilir.`}
                </p>
                {!loading && result.error && (
                  <div role="alert" className="error-box">
                    {result.error}
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => setRetry((v) => v + 1)}
                    >
                      Yeniden dene
                    </button>
                  </div>
                )}
                <div
                  id="module-search-results"
                  role="listbox"
                  aria-label="Arama sonuçları"
                  className="module-search-results"
                >
                  {groups
                    .filter((g) => g.count > 0)
                    .map((g) => (
                      <section key={g.key} role="group" aria-label={g.title}>
                        <h2>
                          {g.title} <small>{g.count}</small>
                        </h2>
                        {g.items.map((item) => {
                          const index = items.indexOf(item);
                          return (
                            <button
                              id={"module-result-" + index}
                              type="button"
                              role="option"
                              aria-selected={index === activeIndex}
                              className={
                                index === activeIndex ? "selected" : ""
                              }
                              key={item.id}
                              onMouseEnter={() => setActive(index)}
                              onClick={() => visit(item.href)}
                            >
                              <span>
                                <b>{item.label}</b>
                                <small>
                                  {item.description}
                                  {item.isTest ? " · Test carisi" : ""}
                                </small>
                              </span>
                              <span>
                                {item.amount !== undefined && (
                                  <strong>
                                    {money(item.amount, item.currency)}
                                  </strong>
                                )}
                                {item.status && (
                                  <small>{label(item.status)}</small>
                                )}
                              </span>
                              <ArrowRight size={15} />
                            </button>
                          );
                        })}
                      </section>
                    ))}
                </div>
              </>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}

export function WorkCenter({ user }: { user: User }) {
  const [params,setParams]=useSearchParams();
  const requestedDays=Number(params.get("days")||7);
  const days=[0,7,30].includes(requestedDays)?requestedDays:7;
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const { data, loading, error, reload } = useRemoteResource<{
    today: string;
    until: string;
    groups: Group[];
  }>("/workspace?days=" + days);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") reload();
    };
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [reload]);
  const links: Record<string, string> = {
    drafts: "/satislar?durum=DRAFT",
    approvals: "/onaylar",
    payments: can(user, "RECEIPTS") ? "/tahsilatlar" : "/satislar",
    planning: "/sevkiyatlar/yeni",
    shipments: "/sevkiyatlar",
    instruments: "/kiymetli-evrak?filtre=ACTION",
  };
  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow">GÜNLÜK İŞ TAKİBİ</span>
          <h1>İş Merkezi</h1>
          <p>
            Sipariş, ödeme, onay ve sevkiyat işlerinizi tek yerden takip edin.
          </p>
        </div>
        <button type="button" className="mini-btn" onClick={reload}>
          <RefreshCw size={16} />
          Yenile
        </button>
      </header>
      <section className="panel work-center-toolbar">
        <span>{scopeText()}</span>
        <label className="field">
          <span>Takip dönemi</span>
          <select
            value={days}
            onChange={(e) => {const next=new URLSearchParams(params);next.set("days",e.target.value);setParams(next);}}
          >
            <option value={0}>Bugün ve gecikenler</option>
            <option value={7}>Önümüzdeki 7 gün ve gecikenler</option>
            <option value={30}>Önümüzdeki 30 gün ve gecikenler</option>
          </select>
        </label>
        {can(user, "CUSTOMERS") && (
          <NavLink className="mini-btn" to="/musteriler">
            <Search size={15} />
            Cari bul
          </NavLink>
        )}
        {can(user, "SALES") && ["SALES", "ADMIN"].includes(user.role) && (
          <NavLink className="primary-btn" to="/satislar/yeni">
            Yeni sipariş
          </NavLink>
        )}
      </section>
      <ListLoadStatus loading={loading} error={error} onRetry={reload} />
      {data&&<p className="info-note">Takip dönemi: {data.today.split("-").reverse().join(".")} – {data.until.split("-").reverse().join(".")}. Vadesi geçmiş işler de gösterilir.</p>}
      {data&&!data.groups.length&&<section className="panel work-center-card"><h2>Bu hesap için takip kartı bulunmuyor</h2><p>Yetkiniz olan modüllere sol menüden veya genel aramadan ulaşabilirsiniz.</p></section>}
      {data && (
        <div className="work-center-grid">
          {data.groups.map((g) => (
            <section className="panel work-center-card" key={g.key}>
              <header>
                <ClipboardList size={20} />
                <h2>{g.title}</h2>
                <button
                  type="button"
                  className="work-count"
                  aria-expanded={!collapsed.includes(g.key)}
                  aria-controls={"work-" + g.key}
                  onClick={() =>
                    setCollapsed((v) =>
                      v.includes(g.key)
                        ? v.filter((k) => k !== g.key)
                        : [...v, g.key],
                    )
                  }
                >
                  {g.count}
                </button>
              </header>
              <p>{g.hint}</p>
              {!collapsed.includes(g.key) && (
                <div id={"work-" + g.key} className="work-center-items">
                  {g.items.map((item) => (
                    <NavLink to={item.href} key={item.id}>
                      <span>
                        <b>{item.label}</b>
                        <small>
                          {item.description}
                          {item.isTest ? " · Test carisi" : ""}
                        </small>
                        {item.date && (
                          <small>
                            {item.date.split("-").reverse().join(".")}
                          </small>
                        )}
                      </span>
                      <span>
                        {item.amount !== undefined && (
                          <strong>{money(item.amount, item.currency)}</strong>
                        )}
                        {item.status && (
                          <small
                            className={
                              item.status === "OVERDUE" ? "work-overdue" : ""
                            }
                          >
                            {label(item.status)}
                          </small>
                        )}
                      </span>
                      <ArrowRight size={16} />
                    </NavLink>
                  ))}
                  {!g.count && (
                    <p className="work-empty">
                      Bu başlıkta bekleyen iş bulunmuyor.
                    </p>
                  )}
                  {g.count > g.items.length && (
                    <p className="work-empty">
                      İlk {g.items.length} kayıt gösteriliyor.
                    </p>
                  )}
                  <NavLink
                    className="text-btn"
                    to={links[g.key] || "/musteriler"}
                  >
                    İlgili ekranı aç →
                  </NavLink>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
