import React, { useId, useState, useEffect, useRef, useLayoutEffect, cloneElement, isValidElement, Children, Fragment } from "react";
import { COUNTRIES, COUNTRY_EN, COUNTRY_ALT, staticCities, CITY_SUPPLEMENT, ODEME_YONTEMLERI } from "../lib/constants";
import { ILCELER } from "../lib/map/ilceler";
import { aramaKelimeleri, kelimelerEslesir, parseMoney } from "../lib/utils";
import { KartTaksitAlani, KartYansitmaOzeti } from "./KartTaksitAlani";
import { cekDogrula, CEK_TURLERI } from "../lib/cek";
import { tutarGosterim, tutarGirdisiIsle } from "../lib/tutarGirdisi";

export const Icon = ({ name, size = 16 }) => {
  const paths = {
    dashboard: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 3h2v-2h2v2h2v2h-2v2h-2v-2h-2z",
    customers:  "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm10 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
    machine:    "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
    service:    "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3-3a1 1 0 0 0 0-1.4l-1.6-1.6a1 1 0 0 0-1.4 0l-3 3zM5 8l4 4-6 6 2 2 6-6 4 4 1-1-4.5-4.5",
    plus:       "M12 5v14M5 12h14",
    edit:       "M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z",
    trash:      "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
    close:      "M18 6L6 18M6 6l12 12",
    search:     "M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
    check:      "M20 6L9 17l-5-5",
    print:      "M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z",
    store:      "M3 9l1-5h16l1 5M4 9v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M4 9h16M9 21v-6h6v6",
    box:        "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.27 6.96L12 12.01l8.73-5.05M12 22.08V12",
    finance:    "M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
    analiz:     "M3 3v18h18M7 16v-5M12 16V8M17 16v-9",
    gider:      "M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h3",
    kasa:       "M3 7h18v12H3zM3 11h18M7 15h3M16 7V5a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v2",
    vergi:      "M19 5L5 19M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    maliyet:    "M6 3h12v18H6zM9 7h6M9 11h1M12 11h1M15 11h0M9 14h1M12 14h1M9 17h1M12 17h1M15 14v3",
    mali:       "M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3M21 11h-5a2 2 0 0 0 0 4h5z", // spec 0043: Mali İşler grubu (cüzdan)
    chevronDown:  "M6 9l6 6 6-6",
    chevronUp:    "M6 15l6-6 6 6", // spec 0161: Cins Sıralaması satırını yukarı taşır
    chevronRight: "M9 6l6 6-6 6",
    expand:     "M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3",
    globe:      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2.5 9h19 M2.5 15h19 M12 2a15 15 0 0 1 0 20 M12 2a15 15 0 0 0 0 20",
    settings:   "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
    download:   "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
    upload:     "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
    refresh:    "M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15",
    catalog:    "M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z",
    notes:      "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
    parts:      "M14.7 6.3a4 4 0 0 0-5.4 5.4l-6 6a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l6-6a4 4 0 0 0 5.4-5.4l-2.5 2.5-2-2 2.5-2.5z",
    mail:       "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6",
    lock:       "M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM7 11V7a5 5 0 0 1 10 0v4",
    eye:        "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z M9 12a3 3 0 1 0 6 0 3 3 0 1 0 -6 0z",
    eyeOff:     "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22",
    evrak:      "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8",
    arrowRight: "M5 12h14M12 5l7 7-7 7",
    stamp:      "M10 4V2h4v2M7 4h10v8H7zM5 12h14v2H5zM4 17h16",
    userPlus:   "M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6",
    paperclip:  "M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48",
    warning:    "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01",
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name] || ""} />
    </svg>
  );
};

// ── UI Primitives ──────────────────────────────────────────────────────────
// Erişilebilirlik: label'ı ilk çocuğa (basit bir Input/Select/MoneyInput/textarea ise) htmlFor/id ile
// bağlar — ekran okuyucu ve "label'a tıkla, input'a odaklan" davranışı için. Karmaşık/çoklu çocuklu
// Field'lar (PickOrType, PaymentRowsEditor, özel dropdown'lar) bu eşleşmeye girmez, etiketsiz kalır —
// önceki davranışla aynı, yeni bir regresyon yok.
const LABELABLE_TYPES = new Set(["input", "select", "textarea"]);
// Spec 0172 Karar 35: isteğe bağlı `style` dış kaba eklenir (ızgarada satır paylaşımı için); verilmezse kap bugünküyle birebir aynı.
export const Field = ({ label, children, style }) => {
  const autoId = useId();
  const kids = Children.toArray(children);
  const [first, ...rest] = kids;
  // Spec 0173 R9/3: ay girişi de etiketi girdiye bağlar (Kâr ve Vergi'nin düz metin kutusundan geçişte bağ kopmasın).
  const isSimpleComponent = isValidElement(first) && (first.type === Input || first.type === Select || first.type === MoneyInput || first.type === AyInput);
  const isNativeField = isValidElement(first) && typeof first.type === "string" && LABELABLE_TYPES.has(first.type);
  const canLabel = (isSimpleComponent || isNativeField) && !first.props.id;
  return (
    <div style={style ? { marginBottom: 14, ...style } : { marginBottom: 14 }}>
      <label htmlFor={canLabel ? autoId : undefined} style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--n600, #475569)", marginBottom: 5 }}>{label}</label>
      {canLabel ? cloneElement(first, { id: autoId }) : first}
      {rest}
    </div>
  );
};
// Not: caller `style` bilerek düşürülür (uygulanmaz) — eski Input kendi inline stilini
// caller'ınkinin üzerine yazıp yok sayıyordu; aynı davranışı koruyoruz ki aydınlık mod
// birebir aynı kalsın. (Birkaç yerde ölü kalan style prop'u var: SettingsCompany IBAN
// monospace, PickOrType marginTop — eskiden de etkisizdi.)
// Native <input type="date"/"datetime-local"> KONTROLLÜ (value + her onChange'de setState) kullanıldığında
// Chromium/Electron, kullanıcı tarihi ELLE yazarken her tuşta gelen re-render'da alanın düzenleme
// durumunu sıfırlıyor → yazılan tarih "eski değerine geri dönüyor". Çözüm: alanı KONTROLSÜZ tut
// (defaultValue) ve DOM değerini yalnız DIŞ value gerçekten değiştiğinde VE alan odakta değilken
// senkronla — kullanıcı yazarken React araya girip ezmesin. onChange yine parent'a normal iletilir.
// Spec 0173 R1, R1/3, C2 (Karar 34): biçim bileşenden gelir (`className="input"`, metin kutusuyla tek kaynak); çağıranın sınıfı onu ezer
// (çubuk ve belge istisnaları `className=""` verir), `style` iletilir. Satır içi kutunun genişliğini saran kap verir (R1/2).
export const DateInput = ({ type = "date", value = "", onChange, className = "input", ...props }) => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    // Odaktayken (kullanıcı yazıyor) DOM'a dokunma; yalnız harici değişimi (odak dışı) yansıt.
    if (el && document.activeElement !== el && el.value !== (value || "")) el.value = value || "";
  }, [value]);
  return (
    <input ref={ref} lang="tr" {...props} className={className || undefined} type={type} defaultValue={value || ""}
      onChange={e => onChange?.(e)} />
  );
};

// Spec 0173 R9, R9/2, R9/5, R9/6: ay girişinin tek bileşeni (gider/GiderAlanlari'ndan taşındı, orada yeniden dışa verilir). onChange
// DEĞER verir, boş `null`; `disabled` paylaşılan `.input:disabled` görünümünü alır.
export const AyInput = ({ value, onChange, id, ariaLabel, disabled }) => (
  <input type="month" id={id} aria-label={ariaLabel} className="input" value={value || ""} disabled={disabled} onChange={e => onChange(e.target.value || null)} />
);

export const Input = ({ style: _ignoredStyle, ...props }) =>
  (props.type === "date" || props.type === "datetime-local")
    ? <DateInput {...props} className="input" />
    : <input {...props} className="input" />;
// Şifre alanı — sağda göz ikonuyla göster/gizle. `Input` ile aynı props (value/onChange/placeholder/
// autoFocus/onKeyDown), type="password" sabit (toggle iç state'le yönetiliyor, dışarıdan verilmez).
export const PasswordInput = (props) => {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <input {...props} type={show ? "text" : "password"} className="input" style={{ paddingRight: 36 }} />
      <button type="button" tabIndex={-1} onClick={() => setShow(s => !s)} title={show ? "Şifreyi gizle" : "Şifreyi göster"}
        style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--n400, #94a3b8)", padding: 4, display: "flex", alignItems: "center" }}>
        <Icon name={show ? "eyeOff" : "eye"} size={16} />
      </button>
    </div>
  );
};
// Elektrik kesintisi/çökme sonrası bulunan form taslağını geri yükleme şeridi (bkz. useFormDraft)
export const DraftRestoreBar = ({ draft, onRestore, onDiscard }) => {
  if (!draft) return null;
  let saat = "";
  try { saat = new Date(draft.ts).toLocaleString("tr-TR"); } catch { /* yoksay */ }
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", background: "var(--warnBg, #fef9c3)", border: "1px solid var(--warnBr, #fde047)", borderRadius: 8, padding: "8px 12px", marginBottom: 14 }}>
      <span style={{ fontSize: 12, color: "var(--warnTx, #854d0e)", fontWeight: 600 }}>
        ⚡ Yarım kalan taslak bulundu{saat ? ` (${saat})` : ""}. Devam etmek ister misiniz?
      </span>
      <div style={{ display: "flex", gap: 6 }}>
        <Btn small onClick={onRestore}>Geri Yükle</Btn>
        <Btn small variant="ghost" onClick={onDiscard}>Yoksay</Btn>
      </div>
    </div>
  );
};
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[0-9+()\s-]{7,}$/;
export const Select = ({ children, style: _ignoredStyle, ...props }) => (
  <select {...props} className="select">
    {children}
  </select>
);
// Hızlı seç (kayıtlı firmalardan) + serbest yazım — tek değeri tutan input asıl kaynak,
// Select sadece onu doldurmak için bir kısayol. "Satış Yapan" / "Satan Firma" gibi
// kayıtlı olmayan bir isim de (örn. özel satılmış önceki sahip) girilebilen alanlarda kullanılır.
export const PickOrType = ({ value, onChange, options = [], placeholder = "" }) => (
  <div>
    <Select value="" onChange={e => { if (e.target.value) onChange(e.target.value); }}>
      <option value="">Hızlı seç... (veya aşağıya elle yazın)</option>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </Select>
    <Input value={value || ""} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ marginTop: 6 }} />
  </div>
);
// Arama kutulu liste seçici — tanımlı bir listeden (parça/kalıp gibi) arayarak ve tıklayarak seçim
// yapılır, PickOrType'taki gibi serbest yazım yok. Liste, formu uzatmasın diye input'un altına
// kayan bir panel (overlay) olarak açılır — sadece input'a odaklanınca (tıklanınca) görünür. Bir
// öğeye tıklamak onu hemen seçer/ekler, kısa bir "eklendi" onayı gösterir ve paneli kapatır — yeniden
// eklemek için input'a tekrar tıklanması gerekir (her seçim ayrı, kapanan bir işlem). 150+ öğelik
// kataloglarda (örn. yedek parça listesi) formun büyümeden kullanılabilmesi için bu davranış önemli.
// Spec 0160 R2/6, P3: arama sonucu satırının alt satırı tek yerde (0158'in bilgi satırının ölçüleri). `kirp` tek satıra kırpar
// (Analiz'in seçicisi, R2/5). Metin boşsa hiç çizilmez.
export const AramaAltSatir = ({ children, kirp = false }) => (children ? (
  <div data-testid="arama-alt-satir" style={{ fontSize: 11, fontWeight: 400, color: "var(--n500, #64748b)", marginTop: 2, ...(kirp ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } : {}) }}>{children}</div>
) : null);
// Spec 0160 C1/2, C3: `aramaDegerleri(item)` eşleşme değerleri (etiketle birlikte aranır, arama daralmaz), `getAlt(item)` alt satır
// metni. İkisi isteğe bağlı; verilmezse ya da alt satır boşsa satırın HTML'i birebir eskidir (P4).
export const SearchPick = ({ items, onPick, getLabel = (x) => String(x), getKey = (x) => getLabel(x), placeholder = "Ara...", emptyText = "Bulunamadı.", aramaDegerleri, getAlt }) => {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(null);
  // Sonuç sayısı sınırlanmıyor — panel zaten scrollable (maxHeight:220, overflowY:auto); eski sabit
  // limit (8) bazı öğelerin (örn. 150 parçalık listede 8'den sonrası) hiç görünmemesine yol açıyordu.
  // Spec 0149 R8/2: kelimeler render başına bir kez (eskiden sorgu kayıt başına normalleştiriliyordu).
  const kelimeler = aramaKelimeleri(q);
  const filtered = kelimeler.length ? items.filter(it => kelimelerEslesir(kelimeler, [getLabel(it), ...(aramaDegerleri ? aramaDegerleri(it) : [])])) : items;
  const pick = (it) => {
    onPick(it);
    setQ("");
    setOpen(false);
    setJustAdded(getLabel(it));
    setTimeout(() => setJustAdded(null), 2000);
  };
  return (
    <div style={{ position: "relative" }}>
      <div style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={14} /></span>
        <input value={q} onChange={e => setQ(e.target.value)}
          onFocus={() => { setOpen(true); setJustAdded(null); }}
          onClick={() => { setOpen(true); setJustAdded(null); }}
          onBlur={() => setOpen(false)}
          placeholder={placeholder}
          className="input" style={{ paddingLeft: 32 }} />
      </div>
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 30, background: "var(--surface, #ffffff)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, overflow: "hidden", maxHeight: 220, overflowY: "auto", boxShadow: "0 10px 28px rgba(0,0,0,.14)" }}>
          {filtered.map(it => (
            <div key={getKey(it)} onMouseDown={e => { e.preventDefault(); pick(it); }} className="sp-option">
              {(() => { const alt = getAlt ? getAlt(it) : ""; return alt ? <><div>{getLabel(it)}</div><AramaAltSatir>{alt}</AramaAltSatir></> : getLabel(it); })()}
            </div>
          ))}
          {filtered.length === 0 && (
            <div style={{ padding: "10px 12px", fontSize: 13, color: "var(--n400, #94a3b8)" }}>{emptyText}</div>
          )}
        </div>
      )}
      {justAdded && (
        <div style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: "var(--grn800, #065f46)", background: "var(--grnBg3, #d1fae5)", padding: "6px 10px", borderRadius: 6 }}>
          ✓ "{justAdded}" eklendi
        </div>
      )}
    </div>
  );
};
// Kapora/Ödeme satırları: PartSaleForm'daki çoklu-kalıp ekleme deseninin genelleştirilmiş hali
// (Select + MoneyInput + sil butonu, "+ Satır Ekle"). Yöntem "Çek" seçilince ek bir Vade Tarihi
// alanı çıkar. Bu bileşen sadece satırları düzenler — her satırdan ayrı bir kayıt üretmek
// (customerId/tarih bağlamı farklı olduğu için) çağıran tarafın işi.
// Spec 0040 R1, R2, R14: `cekler` verilirse "Çek" satırında çek kaydının alanları (numara, banka, keşideci, tür) çizilir;
// aynı banka ve numaralı kayıtlı çek uyarı verir (engellemez). Her çek ayrı satırdır (bir tahsilat bir çek taşır).
// Spec 0063 R15, C6: satirEki(satir, i) satırın altına çağıranın verdiği içeriği çizer (tahsilat hesabı). Seçici buraya
// içe alınmaz: kasa/TahsilatHesap ui.jsx'ten içe alır, döngü olurdu (KartTaksitAlani'ndaki tuzak).
// Spec 0079 revizyon 2 (R9/2): kdvOrani etikettir ("KDV %20"); kart tutarı ve kırılım müşterinin ödediği tahsilKdvOrani ile
// (tevkifatlı satışta düşük). Verilmezse ikisi aynıdır.
export const PaymentRowsEditor = ({ rows, onChange, sym = "₺", krediKartiKomisyonlari = null, currency = "TRY", kdvOrani = 0, tahsilKdvOrani = kdvOrani, tarih, cekler = null, satirEki = null }) => {
  const satirlar = rows || [];
  const toplam = satirlar.reduce((s, r) => s + (Number(r.tutar) || 0), 0);
  const satirGuncelle = (i, patch) => onChange(satirlar.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const satirSil = (i) => onChange(satirlar.filter((_, idx) => idx !== i));
  const satirEkle = () => onChange([...satirlar, { yontem: "Nakit", tutar: "", vadeTarihi: "" }]);
  return (
    <div>
      {satirlar.map((r, i) => (
        <div key={i} style={{ marginBottom: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: r.yontem === "Çek" ? "1fr 1fr 1fr 36px" : "1fr 1fr 36px", gap: 8, alignItems: "center" }}>
            <Select aria-label={`Ödeme yöntemi ${i + 1}`} value={r.yontem || "Nakit"} onChange={e => satirGuncelle(i, { yontem: e.target.value })}>
              {ODEME_YONTEMLERI.map(y => <option key={y}>{y}</option>)}
            </Select>
            <MoneyInput ariaLabel={`Tahsilat tutarı ${i + 1}`} value={r.tutar} sym={sym} onChange={v => satirGuncelle(i, { tutar: v })} />
            {r.yontem === "Çek" && (
              <Input type="date" value={r.vadeTarihi || ""} placeholder="Vade Tarihi" onChange={e => satirGuncelle(i, { vadeTarihi: e.target.value })} />
            )}
            <button type="button" title="Bu satırı kaldır" onClick={() => satirSil(i)}
              style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid var(--redBr, #fecaca)", background: "var(--redBg, #fef2f2)", color: "var(--red600, #dc2626)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="trash" size={15} /></button>
          </div>
          {r.yontem === "Çek" && Array.isArray(cekler) && (() => {
            const d = cekDogrula(r.cek || {}, { cekler });
            const set = (patch) => satirGuncelle(i, { cek: { ...(r.cek || {}), ...patch } });
            const alan = { padding: "7px 10px", border: "1px solid var(--n300, #cbd5e1)", borderRadius: 8, fontSize: 13, background: "var(--surface, #ffffff)", color: "var(--n900, #0f172a)", minWidth: 0 };
            return (
              <div data-testid="cek-alanlari" style={{ marginTop: 6 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 130px", gap: 8 }}>
                  <input aria-label="Çek numarası" placeholder="Çek no *" value={r.cek?.no || ""} onChange={e => set({ no: e.target.value })} style={alan} />
                  <input aria-label="Banka" placeholder="Banka *" value={r.cek?.banka || ""} onChange={e => set({ banka: e.target.value })} style={alan} />
                  <input aria-label="Keşideci" placeholder="Keşideci (çeki yazan)" value={r.cek?.kesideci || ""} onChange={e => set({ kesideci: e.target.value })} style={alan} />
                  <select aria-label="Çek türü" value={r.cek?.tur || "hamiline"} onChange={e => set({ tur: e.target.value })} style={alan}>
                    {CEK_TURLERI.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                {d.uyari && <div role="status" style={{ fontSize: 11.5, color: "var(--amb800, #92400e)", marginTop: 4 }}>{d.uyari}</div>}
                <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 4 }}>Her çek ayrı satırdır: müşteri üç çek verdiyse üç satır girin. Çek tutarı bu satırın tutarıdır.</div>
              </div>
            );
          })()}
          {r.yontem === "Kredi Kartı" && krediKartiKomisyonlari && (
            <>
              <KartTaksitAlani ayar={krediKartiKomisyonlari} tutar={parseMoney(r.tutar) * (1 + tahsilKdvOrani / 100)} currency={currency}
                taksit={r.taksitSayisi} setTaksit={v => satirGuncelle(i, { taksitSayisi: v })}
                yansit={!!r.kkYansit} setYansit={v => satirGuncelle(i, { kkYansit: v })}
                tarih={tarih} kartTarihi={r.kartTarihi} setKartTarihi={v => satirGuncelle(i, { kartTarihi: v })} />
              {r.kkYansit && parseMoney(r.tutar) > 0 && (
                // Girilen tutar KDV HARİÇ mal bedeli → faturalıda karta KDV + komisyon eklenir (Extra Kalıp gibi).
                <KartYansitmaOzeti netTaban={parseMoney(r.tutar)} taksit={r.taksitSayisi} ayar={krediKartiKomisyonlari}
                  kdvOrani={kdvOrani} tahsilKdvOrani={tahsilKdvOrani} currency={currency} satisLabel="Ödeme (mal bedeli)" tarih={r.kartTarihi || tarih} />
              )}
            </>
          )}
          {satirEki && satirEki(r, i)}
        </div>
      ))}
      <button type="button" onClick={satirEkle}
        style={{ marginTop: 4, padding: "8px 16px", borderRadius: 8, border: "1px dashed var(--brand, #e85d1a)", background: "var(--ambBg3, #fff7ed)", color: "var(--brand, #e85d1a)", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
        + Ödeme Ekle
      </button>
      {toplam > 0 && (
        <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: "var(--blu700, #1d4ed8)" }}>
          Toplam: {new Intl.NumberFormat("tr-TR").format(toplam)}{sym}
        </div>
      )}
    </div>
  );
};
// Para girişi: değer SAYI olarak tutulur, ekranda binlik ayraçlı + ₺ gösterilir
// Aranabilir açılır liste: uzun seçenek listelerinde (kalıp tanımları gibi) native
// select yerine kullanılır. Üstte arama kutusu, altta en fazla ~10 satır görünür liste
// (fazlası kaydırılır). options: [{ value, label }].
export const SearchSelect = ({ value, onChange, options = [], placeholder = "Seçin...", searchPlaceholder = "Ara...", initialLimit = 0 }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  useEffect(() => {
    if (!open) { setQ(""); return; }
    const onDoc = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    setTimeout(() => inputRef.current?.focus(), 30);
    return () => { document.removeEventListener("mousedown", onDoc); window.removeEventListener("keydown", onKey); };
  }, [open]);
  // Arama varsa tümünde filtrele; boşken initialLimit verilmişse yalnızca ilk N'i göster (uzun listeler
  // baştan aşağı taşmasın, gerisi aramayla bulunur).
  const kelimeler = aramaKelimeleri(q); // spec 0149 R8/2
  // Spec 0160 C1/3: seçeneğin isteğe bağlı `ara` (eşleşme değerleri) ve `alt` (alt satır) anahtarları; yoksa birebir eski.
  const matched = kelimeler.length ? options.filter(o => kelimelerEslesir(kelimeler, [o.label, ...(o.ara || [])])) : options;
  const filtered = (!kelimeler.length && initialLimit > 0) ? matched.slice(0, initialLimit) : matched;
  const gizliSayisi = matched.length - filtered.length;
  const secili = options.find(o => o.value === value);
  return (
    <div ref={boxRef} style={{ position: "relative" }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        style={{ width: "100%", boxSizing: "border-box", padding: "9px 12px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 13, background: "var(--n100, #f8fafc)", textAlign: "left", cursor: "pointer", color: secili ? "var(--n900, #0f172a)" : "var(--n400, #94a3b8)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{secili ? secili.label : placeholder}</span>
        <span style={{ fontSize: 9, color: "var(--n400, #94a3b8)", flexShrink: 0 }}>▼</span>
      </button>
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 1300, background: "var(--surface, #ffffff)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 10, boxShadow: "0 12px 32px rgba(0,0,0,.14)", overflow: "hidden" }}>
          <div style={{ padding: 8, borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={13} /></span>
              <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} placeholder={searchPlaceholder}
                style={{ width: "100%", boxSizing: "border-box", padding: "7px 10px 7px 28px", border: "1.5px solid var(--brand, #e85d1a)", borderRadius: 7, fontSize: 13, outline: "none" }} />
            </div>
          </div>
          <div style={{ maxHeight: 380, overflowY: "auto" }}>
            {value && (
              <button type="button" className="ss-option" style={{ color: "var(--n400, #94a3b8)", fontSize: 12 }}
                onClick={() => { onChange(""); setOpen(false); }}>— Seçimi kaldır —</button>
            )}
            {filtered.length === 0 && <div style={{ padding: "10px 12px", fontSize: 12.5, color: "var(--n400, #94a3b8)" }}>Sonuç bulunamadı.</div>}
            {filtered.map(o => (
              <button key={o.value} type="button"
                onClick={() => { onChange(o.value); setOpen(false); }}
                className={`ss-option${o.value === value ? " ss-option--selected" : ""}`}>
                {o.alt ? <><div>{o.label}</div><AramaAltSatir>{o.alt}</AramaAltSatir></> : o.label}
              </button>
            ))}
            {gizliSayisi > 0 && (
              <div style={{ padding: "8px 12px", fontSize: 11.5, color: "var(--n400, #94a3b8)", borderTop: "1px solid var(--n150, #f1f5f9)", background: "var(--n100, #f8fafc)" }}>
                +{gizliSayisi} sonuç daha — aramak için yazın
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Kuruşlu tutar girişi: MoneyInput yalnız tam sayı aldığı için (ör. 39.223,13 işveren maliyeti) ayrı
// bileşen. Durum ham metni tutar; sayıya çevirme ve doğrulama kayıtta tutarCoz ile yapılır (AC-2).
// Spec 0045: görünüm binlik noktalıdır, imleç korunur (lib/tutarGirdisi.js, tek yer). Spec 0087 R3: gider/GiderAlanlari.jsx'ten buraya taşındı (parça
// maliyeti de kullanır); GiderAlanlari aynı adla yeniden dışa verir. Oran alanı (sym "%") ayraç
// almaz ve bugünkü gibi ham çalışır (R9, Q3).
export const TutarInput = ({ value, onChange, placeholder = "0,00", sym = "₺", invalid = false, id, ariaLabel, disabled }) => {
  const oran = sym === "%";
  const ref = useRef(null);
  const tusRef = useRef(null);
  const imlecRef = useRef(null);
  const [, yenile] = useState(0); // reddedilen tuşta da imleç geri konsun diye çizimi zorlar
  const gosterim = oran ? (value ?? "") : tutarGosterim(value);
  useLayoutEffect(() => {
    const el = ref.current;
    if (imlecRef.current == null || !el || document.activeElement !== el) return;
    el.setSelectionRange(imlecRef.current, imlecRef.current);
    imlecRef.current = null;
  });
  const degisti = (e) => {
    if (oran) { onChange(e.target.value); return; }
    const r = tutarGirdisiIsle({ yeni: e.target.value, onceki: gosterim, imlec: e.target.selectionStart, tus: tusRef.current });
    tusRef.current = null;
    imlecRef.current = r.imlec;
    yenile(n => n + 1);
    onChange(r.ham);
  };
  return (
    <div style={{ position: "relative" }}>
      <input ref={ref} id={id} aria-label={ariaLabel} value={gosterim} disabled={disabled} inputMode="decimal"
        onKeyDown={e => { tusRef.current = e.key; }} onChange={degisti} placeholder={placeholder} className="input"
        style={{ paddingRight: 28, textAlign: "right", fontWeight: 600, ...(invalid ? { borderColor: "var(--red500, #ef4444)", background: "var(--redBg, #fef2f2)" } : {}) }} />
      <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)", fontSize: 14, pointerEvents: "none" }}>{sym}</span>
    </div>
  );
};
export const MoneyInput = ({ value, onChange, placeholder = "0", sym = "₺", id, ariaLabel }) => {
  const display = (value === "" || value == null || isNaN(value)) ? "" : new Intl.NumberFormat("tr-TR").format(value);
  const handle = (e) => {
    const raw = e.target.value.replace(/[^0-9]/g, ""); // sadece rakam
    onChange(raw === "" ? "" : parseInt(raw, 10));
  };
  return (
    <div style={{ position: "relative" }}>
      <input id={id} aria-label={ariaLabel} value={display} onChange={handle} placeholder={placeholder} inputMode="numeric"
        className="input" style={{ paddingRight: 28, textAlign: "right", fontWeight: 600 }} />
      <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)", fontSize: 14, pointerEvents: "none" }}>{sym}</span>
    </div>
  );
};
// Not: type özniteliği bilerek eklenmez — mevcut davranış korunur (form içindeki bazı
// Btn'ler varsayılan submit'e güveniyor olabilir). Görünüm + etkileşim durumları ui.css'te.
// aria-label isteğe bağlı: yalnız görünen metni bağlamsız olan düğmeye (ör. hedef başına "Başka yöntemle satır ekle") ad verir.
// aria-pressed isteğe bağlı: tek aç/kapa düğmesi (spec 0091 R9, ör. "Üretimde olmayanları da göster").
export const Btn = ({ children, onClick, variant = "primary", small, disabled, title, "aria-label": ariaLabel, "aria-pressed": ariaPressed, testId }) => (
  <button onClick={onClick} disabled={disabled} title={title} aria-label={ariaLabel} aria-pressed={ariaPressed} data-testid={testId}
    className={`btn btn--${variant}${small ? " btn--sm" : ""}`}>
    {children}
  </button>
);

// Ataş rozeti: bir kayda (servis/kalıp/parça/ödeme) bağlı dosya varsa 📎 + adet; tıklayınca o
// kaydın dosyaları açılır. Müşteri makina geçmişi ve anlaşmalı servis servis kartları paylaşır.
// Küçük ikon+metin buton stilleri (Makina Geçmişi'ndeki Yazdır/Sil ile birebir) — modal içindeki
// tüm aksiyon bölümleri (görüşmeler, dosyalar, timeline) tek görünümü paylaşsın diye ortak.
const SOFT_BTN_STYLE = { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "3px 9px", background: "var(--n150, #f1f5f9)", color: "var(--n500, #64748b)", border: "1px solid var(--n200, #e2e8f0)" };
const DANGER_BTN_STYLE = { ...SOFT_BTN_STYLE, background: "var(--redBg, #fef2f2)", color: "var(--red600, #dc2626)", border: "1px solid var(--redBr, #fecaca)" };
export const SoftBtn = ({ children, onClick, disabled, title }) => (
  <button onClick={onClick} disabled={disabled} title={title} style={{ ...SOFT_BTN_STYLE, opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer" }}>{children}</button>
);
export const DangerBtn = ({ children, onClick, disabled, title }) => (
  <button onClick={onClick} disabled={disabled} title={title} style={{ ...DANGER_BTN_STYLE, opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer" }}>{children}</button>
);

export const AtesRozeti = ({ n, onClick }) => n > 0 ? (
  <button onClick={onClick} title="Bu kayda ait dosyalar"
    style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", background: "var(--n150, #f1f5f9)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 6, padding: "2px 7px", cursor: "pointer" }}>
    <Icon name="paperclip" size={11} /> {n}
  </button>
) : null;

// Spec 0100 R25/3, C12: `ek` isteğe bağlı ek satır yuvasıdır; verilmediğinde kartın çizimi birebir aynı kalır.
export const StatCard = ({ label, value, sub, color, onClick, ek }) => (
  <div onClick={onClick} className={`stat-card${onClick ? " stat-card--clickable" : ""}`} style={{ borderLeft: `4px solid ${color}` }}>
    <div style={{ fontSize: 13, color: "var(--n500, #64748b)", fontWeight: 500, marginBottom: 6 }}>{label}</div>
    <div style={{ fontSize: 26, fontWeight: 700, color: "var(--n900, #0f172a)" }}>{value}</div>
    {sub && <div style={{ fontSize: 12, color: "var(--n400, #94a3b8)", marginTop: 4 }}>{sub}</div>}
    {ek}
  </div>
);

export const Modal = ({ title, onClose, children, footer, wide, maxWidth, maxHeight, overflowVisible }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
  <div className="modal-backdrop" style={{ zIndex: 1000 }}>
    {footer ? (
      <div style={{ background: "var(--surface, #ffffff)", borderRadius: 14, width: "100%", maxWidth: maxWidth ?? (wide ? 900 : 520), maxHeight: maxHeight ?? (wide ? "94vh" : "90vh"), display: "flex", flexDirection: "column", boxShadow: "0 20px 60px rgba(0,0,0,.2)" }}>
        <div style={{ padding: "28px 28px 0", flexShrink: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "var(--n900, #0f172a)" }}>{title}</div>
            <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--n500, #64748b)" }}><Icon name="close" /></button>
          </div>
        </div>
        <div style={{ padding: "0 28px 20px", overflowY: "auto", flex: 1 }}>
          {children}
        </div>
        <div style={{ padding: "12px 28px 16px", flexShrink: 0, borderTop: "1px solid var(--n200, #e2e8f0)", display: "flex", justifyContent: "flex-end", gap: 8 }}>
          {/* Spec 0045 R11: düğmeler arası boşluk kabın kendisinden gelir (sarmalayıcılı formlarda tek çocuk, fark yok). */}
          {footer}
        </div>
      </div>
    ) : (
      <div style={{ background: "var(--surface, #ffffff)", borderRadius: 14, padding: 28, width: "100%", maxWidth: maxWidth ?? (wide ? 900 : 520), maxHeight: overflowVisible ? undefined : (maxHeight ?? (wide ? "94vh" : "90vh")), overflow: overflowVisible ? "visible" : undefined, overflowY: overflowVisible ? undefined : "auto", boxShadow: "0 20px 60px rgba(0,0,0,.2)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: "var(--n900, #0f172a)" }}>{title}</div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--n500, #64748b)" }}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    )}
  </div>
  );
};

export const ConfirmDialog = ({ message, title = "Emin misiniz?", icon = "trash", onConfirm, onCancel, confirmLabel = "Evet, Sil", confirmIcon = "trash", cancelLabel = "Vazgeç", confirmVariant = "danger" }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
  <div className="modal-backdrop" style={{ zIndex: 1100 }}>
    <div style={{ background: "var(--surface, #ffffff)", borderRadius: 14, padding: 28, width: "100%", maxWidth: 400, boxShadow: "0 20px 60px rgba(0,0,0,.2)", textAlign: "center" }}>
      <div style={{ width: 48, height: 48, borderRadius: "50%", background: "var(--redBg2, #fee2e2)", color: "var(--red600, #dc2626)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
        <Icon name={icon} size={22} />
      </div>
      <div style={{ fontSize: 16, fontWeight: 700, color: "var(--n900, #0f172a)", marginBottom: 8 }}>{title}</div>
      <div style={{ fontSize: 13, color: "var(--n500, #64748b)", marginBottom: 22 }}>{message}</div>
      <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
        <Btn variant="ghost" onClick={onCancel}>{cancelLabel}</Btn>
        <Btn variant={confirmVariant} onClick={onConfirm}><Icon name={confirmIcon} size={14} /> {confirmLabel}</Btn>
      </div>
    </div>
  </div>
  );
};


export const Pagination = ({ total, page, setPage, perPage = 10 }) => {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return null;
  return (
    <div style={{ display: "flex", gap: 6, justifyContent: "center", alignItems: "center", padding: "14px 0" }}>
      <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="page-btn">‹ Önceki</button>
      {Array.from({ length: pages }, (_, i) => i + 1)
        .filter(n => n === 1 || n === pages || Math.abs(n - page) <= 1)
        .reduce((acc, n, i, arr) => { if (i > 0 && n - arr[i-1] > 1) acc.push("…"); acc.push(n); return acc; }, [])
        .map((n, i) => n === "…"
          ? <span key={"e"+i} style={{ color: "var(--n400, #94a3b8)", fontSize: 13 }}>…</span>
          : <button key={n} onClick={() => setPage(n)} className={`page-num${page === n ? " page-num--active" : ""}`}>{n}</button>
        )}
      <button onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages} className="page-btn">Sonraki ›</button>
    </div>
  );
};


// Makina kalıp çapı: üç kutu (Çap × Arka Ölçü × Boy), tek bir {en, yukseklik, boy} nesnesi yazar. Spec 0101 R7–R7/3:
// müşteri formu ve stok formu bu bileşeni çağırır (CountryCityFields ile aynı sınıf: başlığı da içinde taşır, ikinci kopya
// yazılmaz). onChange bütün nesneyi verir; boş nesneyi temizlemek çağıranın kayıt yolunun işidir (stokta utils.kalipCapiYaz).
const KALIP_CAPI_PARCALARI = [["en", "Çap"], ["yukseklik", "Arka Ölçü"], ["boy", "Boy"]];
export const KalipCapiFields = ({ value, onChange, label = "Makina Kalıp Çapı" }) => (
  <Field label={label}>
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      {KALIP_CAPI_PARCALARI.map(([anahtar, ad], i) => (
        <Fragment key={anahtar}>
          {i > 0 && <span style={{ color: "var(--n400, #94a3b8)", fontWeight: 700, fontSize: 14, flexShrink: 0 }}>×</span>}
          <Input value={value?.[anahtar] || ""} placeholder={ad} aria-label={ad}
            onChange={e => onChange({ ...(value || {}), [anahtar]: e.target.value })} />
        </Fragment>
      ))}
    </div>
  </Field>
);

// Ülke + Şehir (+ gerekiyorsa İlçe) alanları — API'den gelen şehir listesini kullanır,
// tüm formlarda ortak. İlçe yalnız Türkiye'nin belirli illerinde çıkar (ILCE_ILLERI);
// o liste harita verisiyle AYNI kaynaktan üretilir, böylece formda seçilen her ilçenin
// haritada karşılığı olur. onIlce verilmeyen formlarda İlçe alanı hiç görünmez.
export const CountryCityFields = ({ country, city, ilce, onCountry, onCity, onIlce, geoData, loadingGeo }) => {
  // API ülke adı farklı yazımlarda olabilir; sırayla dene
  const candidates = country ? [COUNTRY_EN[country], country, COUNTRY_ALT[country]].filter(Boolean) : [];
  let fromApi = [];
  if (geoData) {
    for (const cand of candidates) {
      if (geoData[cand] && geoData[cand].length) { fromApi = geoData[cand]; break; }
    }
  }
  // API gelmediyse Türkiye için statik 81 il devreye girer
  const base = fromApi.length > 0 ? fromApi : staticCities(country);
  // API'nin döndürmediği şehirleri (ör. Suudi Arabistan-Unaizah, Kosova-Peje) elle tamamla — liste
  // dolu olunca alan <Select> olduğu için aksi halde bu şehirler hiç seçilemiyordu.
  const supplement = CITY_SUPPLEMENT[country] || [];
  const cityList = supplement.length
    ? [...new Set([...base, ...supplement])].sort((a, b) => a.localeCompare(b, "tr"))
    : base;
  const ilceListesi = (onIlce && country === "Türkiye" && ILCELER[city]) || null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: ilceListesi ? "1fr 1fr 1fr" : "1fr 1fr", gap: 12 }}>
      <Field label="Ülke">
        <Select value={country || ""} onChange={e => { onCountry(e.target.value); onCity(""); onIlce?.(""); }}>
          <option value="">{loadingGeo ? "Yükleniyor..." : "Ülke seçin..."}</option>
          {COUNTRIES.map(c => <option key={c}>{c}</option>)}
        </Select>
      </Field>
      <Field label="Şehir">
        {cityList.length > 0 ? (
          <Select value={city || ""} onChange={e => { onCity(e.target.value); onIlce?.(""); }}>
            <option value="">Şehir seçin...</option>
            {cityList.map(c => <option key={c}>{c}</option>)}
          </Select>
        ) : (
          <Input value={city || ""} onChange={e => { onCity(e.target.value); onIlce?.(""); }}
            placeholder={loadingGeo ? "Şehirler yükleniyor..." : "Şehir yazın"} />
        )}
      </Field>
      {ilceListesi && (
        <Field label="İlçe">
          <Select value={ilce || ""} onChange={e => onIlce(e.target.value)}>
            <option value="">İlçe seçin...</option>
            {ilceListesi.map(i => <option key={i}>{i}</option>)}
          </Select>
        </Field>
      )}
    </div>
  );
};

export const ImageUpload = ({ value, onChange, maxPx = 250, label = "Resim", preserveFormat = false }) => {
  const ref = React.useRef(null);
  const pick = () => ref.current?.click();
  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        // preserveFormat=true: kaşe/imza — alpha kanalı için WebP, 600px sınırı
        const limit = preserveFormat ? 600 : maxPx;
        const scale = Math.min(1, limit / Math.max(img.width, img.height, 1));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        // WebP önce (daha küçük + alpha destekler), fallback JPEG/PNG
        const webp = canvas.toDataURL("image/webp", preserveFormat ? 0.85 : 0.80);
        onChange(webp.startsWith("data:image/webp")
          ? webp
          : canvas.toDataURL(preserveFormat ? "image/png" : "image/jpeg", 0.72));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      <input ref={ref} type="file" accept="image/*" style={{ display: "none" }} onChange={onFile} />
      {value ? (
        <img src={value} alt={label}
          style={{ width: 80, height: 60, objectFit: "contain", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, background: "var(--n100, #f8fafc)", cursor: "pointer" }}
          onClick={pick} title="Değiştirmek için tıkla" />
      ) : (
        <div onClick={pick} style={{ width: 80, height: 60, border: "1px dashed var(--n200, #e2e8f0)", borderRadius: 8, background: "var(--n100, #f8fafc)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 11, color: "var(--n400, #94a3b8)" }}>
          Resim yok
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <button type="button" onClick={pick}
          style={{ padding: "5px 12px", fontSize: 12, fontWeight: 600, borderRadius: 8, border: "1px solid var(--n200, #e2e8f0)", background: "var(--n100, #f8fafc)", cursor: "pointer", color: "var(--n600, #475569)" }}>
          {value ? "Değiştir" : "Resim Seç"}
        </button>
        {value && (
          <button type="button" onClick={() => onChange("")} title="Sil" aria-label="Resmi sil"
            style={{ padding: "5px 12px", fontSize: 12, fontWeight: 600, borderRadius: 8, border: "1px solid var(--redBr, #fecaca)", background: "var(--redBg, #fef2f2)", cursor: "pointer", color: "var(--red600, #dc2626)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name="trash" size={12} />
          </button>
        )}
      </div>
    </div>
  );
};

export const LockConflict = ({ lockedBy, lockedAt, onForce, onCancel }) => {
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef(null);
  useEffect(() => {
    const calc = () => setElapsed(Math.max(0, Math.round((Date.now() - new Date(lockedAt).getTime()) / 60000)));
    calc();
    intervalRef.current = setInterval(calc, 30000);
    return () => clearInterval(intervalRef.current);
  }, [lockedAt]);
  return (
    <div style={{ padding: "40px 24px", textAlign: "center" }}>
      <div style={{ marginBottom: 12, display: "flex", justifyContent: "center", color: "var(--n500, #64748b)" }}><Icon name="lock" size={40} /></div>
      <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8, color: "var(--n900, #0f172a)" }}>Bu kayıt şu an düzenleniyor</div>
      <div style={{ color: "var(--n500, #64748b)", fontSize: 14, marginBottom: 28 }}>
        <strong style={{ color: "var(--n900, #0f172a)" }}>{lockedBy}</strong>
        {" "}bu kaydı {elapsed === 0 ? "az önce" : `${elapsed} dakika önce`} açtı.
      </div>
      <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
        <Btn variant="ghost" onClick={onCancel}>Geri Dön</Btn>
        <Btn onClick={onForce}>Zorla Düzenle</Btn>
      </div>
    </div>
  );
};
