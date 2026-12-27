import { normalizeSearch } from "./search";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import { customerTagLabels, money, type Customer } from "./types";

const fold = normalizeSearch;

/**
 * Aramalı cari seçimi: ad, cari kodu, il/ilçe veya telefonla süzer.
 * Ok tuşlarıyla gezilir, Enter ile seçilir, Esc ile kapanır.
 */
export function CustomerPicker({
  customers,
  value,
  onChange,
  required,
  placeholder = "Cari adı, kodu, il veya telefon yazın…",
}: {
  customers: Customer[];
  value: number;
  onChange: (id: number) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(blurTimer.current), []);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = customers.find((c) => c.id === value);
  useEffect(()=>{inputRef.current?.setCustomValidity(required&&!selected?"Lütfen listeden bir cari seçin.":"");},[required,selected]);
  const words = fold(query).split(/\s+/).filter(Boolean);
  const filtered = (words.length
    ? customers.filter((c) => {
        const haystack = fold([c.name, c.code, c.city, c.district, c.phone, c.taxNumber].filter(Boolean).join(" "));
        return words.every((w) => haystack.includes(w));
      })
    : customers
  );
  const matches = filtered.slice(0, 50);
  const activeIndex = Math.min(active, Math.max(0, matches.length - 1));
  const activeOptionId = matches[activeIndex] ? `${listId}-${matches[activeIndex].id}` : undefined;
  useEffect(() => {
    if (open && activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeOptionId]);

  const choose = (customer: Customer) => {
    onChange(customer.id);
    setQuery("");
    setOpen(false);
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive(open ? Math.min(activeIndex + 1, Math.max(0, matches.length - 1)) : 0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive(open ? Math.max(activeIndex - 1, 0) : Math.max(0, matches.length - 1));
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (matches[activeIndex]) choose(matches[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  };
  const tags = (c: Customer) => (c.tags || "").split(",").filter(Boolean).map((t) => customerTagLabels[t] || t).join(", ");

  return (
    <div className="customer-picker">
      <div className={`customer-picker-box ${open ? "open" : ""}`}>
        <Search aria-hidden="true" />
        <input
          ref={inputRef}
          role="combobox"
          aria-label="Cari seçimi"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open ? activeOptionId : undefined}
          value={open ? query : selected ? `${selected.name} · ${selected.code}` : query}
          placeholder={placeholder}
          // Boş seçimle form gönderilmesin: seçili cari yoksa tarayıcı zorunlu alan uyarısı verir.
          required={required && !selected}
          onFocus={() => { clearTimeout(blurTimer.current); setOpen(true); setQuery(""); setActive(0); }}
          onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150); }}
          onChange={(e) => { if(selected)onChange(0); setQuery(e.target.value); setOpen(true); setActive(0); }}
          onKeyDown={onKey}
          autoComplete="off"
        />
        {selected && !open && (
          <button type="button" className="customer-picker-clear" aria-label="Cari seçimini kaldır" onClick={() => { onChange(0); inputRef.current?.focus(); }}><X /></button>
        )}
      </div>
      {open && (
        <ul className="customer-picker-list" id={listId} role="listbox">
          {matches.map((c, index) => (
            <li
              key={c.id}
              id={`${listId}-${c.id}`}
              role="option"
              aria-selected={index === activeIndex}
              className={index === activeIndex ? "active" : ""}
              onMouseDown={(e) => { e.preventDefault(); choose(c); }}
              onMouseEnter={() => setActive(index)}
            >
              <span><b>{c.name}{c.active===0?" · Pasif":""}</b><small>{[c.code,c.isForeign?`Yurt dışı${c.country?' · '+c.country:''}`:'Yurt içi', [c.district, c.city].filter(Boolean).join(" / "), tags(c)].filter(Boolean).join(" · ")}</small></span>
              <em className={c.balance > 0.009 ? "debt" : c.balance < -0.009 ? "credit" : ""}>{c.balance > 0.009 ? `Borç ${money(c.balance)}` : c.balance < -0.009 ? `Avans ${money(-c.balance)}` : "Bakiye yok"}</em>
            </li>
          ))}
          {!matches.length && <li className="empty">“{query}” ile eşleşen cari yok.</li>}
          {filtered.length > 50 && <li className="empty">{filtered.length} eşleşmeden ilk 50 cari gösteriliyor. Aramayı daraltmak için yazın.</li>}
        </ul>
      )}
    </div>
  );
}
