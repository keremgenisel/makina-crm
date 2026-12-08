import { useState, useMemo, useEffect, useRef, Fragment } from "react";
import { teklifKaydedildiMi, teklifUretimDurumu, uretilenKayitlar, kalipRolu } from "../lib/evrakUretim";
import { today, uid, parseMoney, calcTL, applyKurToForm, trLower, aramaKelimeleri, kelimelerEslesir, stripAutoPrint, fmtTR, withoutDeleted, numberToWordsEN, effectiveTeklifTur, downloadFile, customerToAliciFields } from "../lib/utils";
import { makeCanDo } from "../lib/permissions";
import { renderMailTemplate } from "../lib/mailTemplates";
import { logAction, snapshotOnceki } from "../lib/audit";
import { useMailSender, MailComposeModal } from "./MailCompose";
import { Icon, Field, Btn, Modal, ConfirmDialog, Pagination, LockConflict, DraftRestoreBar, DateInput } from "./ui";
import { Segment, KartBolum, BosDurum } from "./tasarim";
import { useFilteredList } from "../hooks/useFilteredList";
import { useLock } from "../hooks/useLock";
import { useKilitListesi } from "../hooks/useKilitListesi";
import { useFormDraft } from "../hooks/useFormDraft";
import LOGO_B64 from "../assets/logo.avif?inline";
import { COUNTRIES, COUNTRY_EN, COUNTRY_ALT, staticCities, CURRENCIES } from "../lib/constants";
import { buildPrintHtml, buildFaturaHtml } from "../lib/printTemplates";
import { FaturaFormModal } from "./documents/FaturaFormModal";
import { KalemSecPenceresi } from "./documents/KalemSecPenceresi";
import { SetIcerikSatiri, setEtiketEki, PARCA_YER_TUTUCU } from "./stock/SetRozeti";
import { parcaAramaDegerleri, parcaAramaSatiri } from "../lib/parcaBilgi";
import { fiyatBaglamiKur, parcaSatisFiyati } from "../lib/parcaFiyati";
import { firmaKimligi } from "../lib/firmaKimligi";

const PER_PAGE = 15;
const CUR_LABEL = { TRY: "TL", EUR: "EURO", USD: "USD" };

const DURUM_OPTS = ["taslak", "gonderildi", "onaylandi", "iptal"];
const DURUM_LABEL = { taslak: "Taslak", gonderildi: "Gönderildi", onaylandi: "Onaylandı", iptal: "İptal" };
const DURUM_STYLE = {
  taslak:     { bg: "var(--n150, #f1f5f9)", color: "var(--n600, #475569)" },
  gonderildi: { bg: "var(--bluBg2, #dbeafe)", color: "var(--blu700, #1d4ed8)" },
  onaylandi:  { bg: "var(--grnBg3, #d1fae5)", color: "var(--grn800, #065f46)" },
  iptal:      { bg: "var(--redBg2, #fee2e2)", color: "var(--red800, #991b1b)" },
};

const DurumBadge = ({ durum }) => {
  const s = DURUM_STYLE[durum] || DURUM_STYLE.taslak;
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 10, background: s.bg, color: s.color }}>
      {DURUM_LABEL[durum] || durum}
    </span>
  );
};


const fmtMoney = (val, currency) => {
  const num = parseMoney(val);
  if (!num && num !== 0) return "—";
  const isWhole = num % 1 === 0;
  return num.toLocaleString("tr-TR", { minimumFractionDigits: isWhole ? 0 : 2, maximumFractionDigits: 2 }) + " " + (CUR_LABEL[currency] || currency);
};

// Form içerik alanlarının TR/EN varsayılan değerleri (print etiketlerinden bağımsız)
const FORM_DEFAULTS = {
  TR: {
    odemeSekli: "",
    teslimSekli: "",
    teslimSuresi: "SİPARİŞ ONAYINIZA İSTİNADEN OPSİYONLUDUR.",
    notTeklif: "TÜRKİYE TESLİM FİYATIDIR. YURTDIŞI NAKLİYE, GÜMRÜK, ARDİYE VE VERGİLERİ HARİÇTİR.",
    ek: "SİZLERE TESLİMAT İLE İLGİLİ BİLDİRİLEN TARİHTEN İTİBAREN 7 GÜN İÇİNDE ÖDEMESİ YAPILMAYAN SİPARİŞLER İPTAL EDİLECEKTİR.",
    teklifGecerlilik: "TEKLİF TARİHİNDEN İTİBAREN 3 GÜN GEÇERLİDİR.",
    teslimYeri: "İSTANBUL TUZLA TESLİMDİR. TÜRKİYE GÜMRÜĞÜ GÖNDERİCİYE AİTTİR.",
  },
  EN: {
    odemeSekli: "",
    teslimSekli: "",
    teslimSuresi: "OPTIONAL UPON ORDER CONFIRMATION.",
    notTeklif: "TURKEY DELIVERY PRICE. OVERSEAS FREIGHT, CUSTOMS, WAREHOUSE AND TAXES ARE NOT INCLUDED.",
    ek: "ORDERS NOT PAID WITHIN 7 DAYS FROM THE NOTIFIED DATE WILL BE CANCELLED.",
    teklifGecerlilik: "VALID FOR 3 DAYS FROM THE DATE OF QUOTATION.",
    teslimYeri: "ISTANBUL TUZLA DELIVERY. TURKEY CUSTOMS BELONGS TO SENDER.",
  },
};

const nextDocNo = (teklifler, type) => {
  const year = new Date().getFullYear();
  const prefix = `${year}-`;
  const max = teklifler
    .filter(t => t.type === type && (t.no || "").startsWith(prefix))
    .reduce((m, t) => Math.max(m, parseInt((t.no || "").slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(5, "0")}`;
};

export const makeEmpty = (type, teklifler, factory, dil = "TR", evrakFormConfig = null) => {
  const D = FORM_DEFAULTS[dil] || FORM_DEFAULTS.TR;
  const fd = evrakFormConfig?.[type]?.fieldDefaults || {};
  const fv = (key, fallback) => fd[key]?.[dil] ?? fd[key]?.TR ?? fallback;
  return {
    id: null, type,
    no: nextDocNo(teklifler, type),
    tarih: today(), dil,
    currency: dil === "EN" ? "EUR" : "TRY",
    customerId: null,
    firma: "", yetkili: "", tel: "", vergiNo: "", vergiDairesi: "", adres: "", email: "", country: "", city: "", tur: "",
    authority: "", forwarder: fv("forwarder", ""),
    satirlar: [],
    iskonto: "", kdvOrani: dil === "EN" ? "0" : "20",
    odemeSekli: fv("odemeSekli", D.odemeSekli),
    teslimSekli: fv("teslimSekli", D.teslimSekli),
    teslimSuresi: fv("teslimSuresi", D.teslimSuresi),
    teslimTarihi: "",
    not: type === "proforma" ? fv("not", "") : fv("not", D.notTeklif),
    ek: fv("ek", type === "proforma" ? D.ek : ""),
    teklifGecerlilik: type === "teklif" ? fv("teklifGecerlilik", D.teklifGecerlilik) : "",
    kur: "",
    teslimYeri: fv("teslimYeri", type === "proforma" ? D.teslimYeri : ""),
    gtipNo: factory?.gtipNo || "",
    modelYiliDegeri: fv("modelYiliDegeri", ""),
    durum: "taslak",
    createdAt: today(),
    customFieldValues: Object.fromEntries(
      (evrakFormConfig?.[type]?.customFields || [])
        .filter(cf => cf.defaultValue)
        .map(cf => [cf.id, cf.defaultValue])
    ),
  };
};

const makeSubItem = (type) => ({ id: String(uid()), type, kod: "", makinaAdi: "", tanim: "", miktar: 1, birimFiyat: "", tlKarsiligi: "" });
const makeRow = () => ({ rowId: String(uid()), pickTip: "", selectedModel: "", selectedKalip: "", selectedPart: "", subItems: [makeSubItem("makina")] });

const migrateRow = (r) => {
  if (r.subItems) return { ...r, subItems: r.subItems.filter(i => i.type !== "bant") };
  return { rowId: r.rowId, selectedModel: r.selectedModel || "", selectedKalip: r.selectedKalip || "", selectedPart: r.selectedPart || "",
    subItems: [{ id: String(uid()), type: "makina", kod: r.kod || "", makinaAdi: r.makinaAdi || "", tanim: r.tanim || "", miktar: r.miktar || 1, birimFiyat: r.birimFiyat || "", tlKarsiligi: r.tlKarsiligi || "" }] };
};

// ── Özel alan input bileşeni ──────────────────────────────────────────────────
const CfInput = ({ cf, dil, value, onChange, inputStyle }) => {
  const label = cf.label.TR;
  if (cf.type === "select") {
    const options = cf.options || [];
    return (
      <Field label={label}>
        <select value={value} onChange={e => onChange(e.target.value)} style={inputStyle}>
          <option value="">—</option>
          {options.map((opt, i) => (
            <option key={i} value={opt.TR}>{opt.TR}</option>
          ))}
        </select>
      </Field>
    );
  }
  const suggestions = (cf.suggestions || "").trim();
  const listId = suggestions ? `cf-datalist-${cf.id}` : undefined;
  return (
    <Field label={label}>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        style={inputStyle}
        autoComplete="off"
        {...(listId ? { list: listId } : {})}
      />
      {listId && (
        <datalist id={listId}>
          {suggestions.split(",").map(s => s.trim()).filter(Boolean).map(s => <option key={s} value={s} />)}
        </datalist>
      )}
    </Field>
  );
};

export const Documents = ({
  teklifler, setTeklifler,
  faturalar = [], setFaturalar,
  customers,
  partSales = [],
  allModels = [],
  factory,
  appSettings = {},
  showToast = () => {},
  kalipDefs = [],
  parts = [],
  geoData = null,
  loadingGeo = false,
  // Spec 0006: tek "CRM'e Kaydet" eylemi (App.evrakKaydet); bayi alıcı ve üretilen kayıt listesi için veri.
  onEvrakKaydet = null,
  dealers = [],
  yedekParcaSatislar = [],
  serverPermissions = null,
  openDocId = null,
  onDocOpenConsumed = null,
  aktifKullanici = null, // spec 0128 R1: silme onayının kendi kilidini engel saymaması için
  malzemeler = [], // spec 0133 R10/3: maliyete bağlı parçanın fiyatı malzemeden türeyebilir
}) => {
  const effectiveTur = effectiveTeklifTur;
  // Spec 0133 R10, Karar 32: satır fiyatının tek okuma yolu; bağlam ekranda bir kez kurulur.
  const fiyatBaglami = useMemo(() => fiyatBaglamiKur({ parts, malzemeler, fiyatAyarlari: appSettings?.fiyatAyarlari }), [parts, malzemeler, appSettings?.fiyatAyarlari]);
  const kaydedildiMi = (t) => teklifKaydedildiMi(t, { customers, partSales, yedekParcaSatislar, parts });
  const uretimDurumu = (t) => teklifUretimDurumu(t, { parts, customers });
  const evrakFormConfig = appSettings?.evrakFormConfig || null;

  const canDoEvrak = makeCanDo(serverPermissions, "evrakActions");

  const isFieldHidden = (type, section, key) =>
    (evrakFormConfig?.[type]?.hiddenFields?.[section] || []).includes(key);

  const isFieldDeleted = (type, section, key) =>
    (evrakFormConfig?.[type]?.deletedFields?.[section] || []).includes(key);

  const canShow = (type, section, key) =>
    !isFieldHidden(type, section, key) && !isFieldDeleted(type, section, key);

  const getFieldLabel = (type, section, key, fallbackTR) => {
    const lbl = evrakFormConfig?.[type]?.fieldLabels?.[section]?.[key];
    return lbl?.TR || fallbackTR;
  };

  const getUnifiedOrder = (type, section, builtinKeys) => {
    const savedOrder = evrakFormConfig?.[type]?.fieldOrder?.[section] || [];
    const cfs = (evrakFormConfig?.[type]?.customFields || []).filter(cf => cf.section === section);
    const cfKeys = cfs.map(cf => String(cf.id));
    const allKeys = [...builtinKeys, ...cfKeys];
    const inOrder = new Set(savedOrder);
    return [
      ...savedOrder.filter(k => allKeys.includes(k)),
      ...allKeys.filter(k => !inOrder.has(k)),
    ];
  };

  const cfById = (type, id) =>
    (evrakFormConfig?.[type]?.customFields || []).find(cf => String(cf.id) === String(id));

  const getCfValue = (cfId) => form?.customFieldValues?.[cfId] ?? "";
  const setCfValue = (cfId, val) =>
    setForm(p => p ? ({ ...p, customFieldValues: { ...(p.customFieldValues || {}), [cfId]: val } }) : p);

  const [subTab, setSubTab] = useState("teklif"); // "teklif" | "proforma" | "fatura"
  const [odakDocId, setOdakDocId] = useState(null); // genel aramadan gelen: listede vurgulanacak belge
  const [form, _setForm] = useState(null); // null = form kapalı
  const [confirmDel, setConfirmDel] = useState(null);
  // Spec 0128 R1, R2: teklif/proforma ve fatura silmesi onay anında kaydın kilidine anlık bakar (kilit tutmaz).
  const { kilitliIse } = useKilitListesi(aktifKullanici);
  const [donusturBanner, setDonusturBanner] = useState(null); // onaylı teklif → "CRM'e Kaydet" bildirimi
  // Listede "üretilen kayıtlar" satırı açık olan belge (spec 0006 AC-43).
  const [uretilenAcik, setUretilenAcik] = useState(null);
  const { lockLoading: teklifLockLoading, lockConflict: teklifLock, forceAcquire: forceTeklifLock } = useLock("teklif", form?.id ?? null);

  // ── Teklif resimleri: kayıtta ve taslakta SOYULUR, kullanım anında doldurulur ──
  // subItem'lardaki base64 ürün resimleri model/kalıp/parça tanımının kopyasıdır; her
  // teklife gömmek veri blob'unu (dolayısıyla her kaydetmeyi ve istemci yüklemesini)
  // katlıyordu. Kalıcı kayıtta resim tutulmaz; form açılırken, yazdırırken ve maile
  // eklerken satırın seçili tanımından yeniden doldurulur.
  const stripTeklifImages = (f) => ({
    ...f,
    satirlar: (f.satirlar || []).map(r => ({ ...r, subItems: (r.subItems || []).map(({ resim, ...it }) => it) })),
  });
  const hydrateTeklifImages = (f) => ({
    ...f,
    satirlar: (f.satirlar || []).map(r => ({ ...r, subItems: (r.subItems || []).map(it => {
      if (it.resim) return it;
      let resim = "";
      if (it.type === "makina" && r.selectedModel) resim = allModels.find(m => m.model === r.selectedModel)?.resim || "";
      else if (it.type === "kalip" && r.selectedKalip) resim = kalipDefs.find(k => k.ad === r.selectedKalip)?.resim || "";
      else if (it.type === "parca" && r.selectedPart) resim = parts.find(p => String(p.id) === String(r.selectedPart))?.resim || "";
      return resim ? { ...it, resim } : it;
    }) })),
  });
  const teklifDraftKey = form ? `${form.type || "teklif"}:${form.id ?? "new"}` : null;
  const teklifDraft = useFormDraft(teklifDraftKey, form, _setForm, { stripFn: stripTeklifImages, restoreFn: hydrateTeklifImages });
  // null ile kapatmak = Kaydet ya da bilerek Vazgeç → taslak silinir (çökmede bu yol çalışmaz, taslak kalır)
  const setForm = (v) => { if (v === null) teklifDraft.clearDraft(); _setForm(v); };

  // ── Yurt Dışı Fatura state ──
  // Fatura satırlarındaki ürün resimleri de teklifle aynı desenle yönetilir:
  // kayıtta/taslakta soyulur, form açılırken ve yazdırırken tanımlardan doldurulur
  const stripFaturaImages = (f) => ({ ...f, satirlar: (f.satirlar || []).map(({ resim, ...r }) => r) });
  const hydrateFaturaImages = (f) => ({
    ...f,
    satirlar: (f.satirlar || []).map(r => {
      // Eşleşen tanımı bul: resim + Ürün Seç değeri (urunKey) birlikte türetilir.
      // Böylece proformadan dönüştürülen ve eski kayıtlı satırlarda da seçim dolu gelir.
      let out = { ...r };
      const kalip = (r.urunTip === "kalip" || !r.urunTip)
        ? kalipDefs.find(x => (x.kod && x.kod === r.model) || x.urunAdiEN === r.aciklama || x.ad === r.aciklama)
        : null;
      const parca = (r.urunTip === "parca" || (!r.urunTip && !kalip))
        ? parts.find(x => x.kod && x.kod === r.model)
        : null;
      const makina = (r.urunTip === "makina" || (!r.urunTip && !kalip && !parca)) && r.model
        ? allModels.find(x => x.model === r.model)
        : null;
      if (r.urunTip === "kalip" || (!r.urunTip && kalip)) {
        if (kalip) { out.urunTip = "kalip"; if (!out.urunKey) out.urunKey = `kalip::${kalip.ad}`; if (!out.resim) out.resim = kalip.resim || ""; }
      } else if (r.urunTip === "parca" || (!r.urunTip && parca)) {
        if (parca) { out.urunTip = "parca"; if (!out.urunKey) out.urunKey = `parca::${parca.id}`; if (!out.resim) out.resim = parca.resim || ""; }
      } else if (makina) {
        out.urunTip = "makina"; if (!out.urunKey) out.urunKey = `makina::${makina.model}`; if (!out.resim) out.resim = makina.resim || "";
      }
      return out;
    }),
  });
  const [faturaForm, _setFaturaForm] = useState(null);
  const faturaDraftKey = faturaForm ? `fatura:${faturaForm.id ?? "new"}` : null;
  const faturaDraft = useFormDraft(faturaDraftKey, faturaForm, _setFaturaForm, { stripFn: stripFaturaImages, restoreFn: hydrateFaturaImages });
  const setFaturaForm = (v) => { if (v === null) faturaDraft.clearDraft(); _setFaturaForm(v); };
  const { lockLoading: faturaLockLoading, lockConflict: faturaLock, forceAcquire: forceFaturaLock } = useLock("fatura", faturaForm?.id ?? null);
  const [faturaConfirmDel, setFaturaConfirmDel] = useState(null);
  const liveFaturalar = useMemo(() => withoutDeleted(faturalar).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")), [faturalar]);
  const [faturaSearch, setFaturaSearch] = useState("");
  const filteredFaturalar = useMemo(() => {
    const kelimeler = aramaKelimeleri(faturaSearch); // spec 0149
    if (!kelimeler.length) return liveFaturalar;
    return liveFaturalar.filter(f => kelimelerEslesir(kelimeler, [f.firma, f.no]));
  }, [liveFaturalar, faturaSearch]);

  const makeEmptyFatura = () => {
    const fCfg = appSettings?.evrakFormConfig?.fatura;
    const fd = fCfg?.fieldDefaults || {};
    const fv = (key, fallback) => fd[key]?.EN ?? fd[key]?.TR ?? fd[key] ?? fallback;
    return {
      id: null,
      no: "",
      tarih: today(),
      firma: "",
      adres: "",
      ulke: "",
      sehir: "",
      vatId: "",
      localTaxNo: "",
      satirlar: [{ id: uid(), urunKey: "", urunTip: "", model: "", aciklama: "", tanim: "", seriNo: "", adet: "1", birimFiyat: "" }],
      currency: "USD",
      kur: "",
      origin:      fv("origin",      "Türkiye"),
      payment:     fv("payment",     "T/T in advance"),
      delivery:    fv("delivery",    "CIF Istanbul"),
      paketAdedi:  fv("paketAdedi",  "1"),
      brutAgirlik: fv("brutAgirlik", "180 KG"),
      olculer:     fv("olculer",     "70x100x80 CM"),
      gtipNo:      factory?.gtipNo  || "",
      not: "",
      createdAt: today(),
    };
  };

  const faturaCityList = useMemo(() => {
    const ulke = faturaForm?.ulke || "";
    if (!ulke) return [];
    const cands = [COUNTRY_EN[ulke], ulke, COUNTRY_ALT?.[ulke]].filter(Boolean);
    let cities = [];
    if (geoData) { for (const c of cands) { if (geoData[c]?.length) { cities = geoData[c]; break; } } }
    if (!cities.length) cities = staticCities(ulke);
    return cities;
  }, [faturaForm?.ulke, geoData]);

  const calcFaturaTotal = (f) =>
    (f?.satirlar || []).reduce((s, r) => s + (parseMoney(r.birimFiyat) || 0) * (parseFloat(r.adet) || 0), 0);

  const saveFatura = () => {
    if (!faturaForm) return;
    if (!faturaForm.firma.trim()) { showToast("Firma adı girilmedi.", "err"); return; }
    const entry = stripFaturaImages({ ...faturaForm }); // resimler kayıtta tutulmaz, kullanım anında doldurulur
    if (!entry.id) { entry.id = uid(); entry.createdAt = today(); }
    setFaturalar(p => {
      const idx = p.findIndex(f => f.id === entry.id);
      return idx >= 0 ? p.map(f => f.id === entry.id ? entry : f) : [...p, entry];
    });
    const isFaturaUpdate = !!faturaForm.id && liveFaturalar.some(f => f.id === faturaForm.id);
    setFaturaForm(null);
    logAction({ serverPermissions, action: isFaturaUpdate ? "duzenlendi" : "olusturuldu", entity: "fatura", entityId: entry.id, entityName: entry.firma, detail: isFaturaUpdate ? { onceki: snapshotOnceki(liveFaturalar.find(f => f.id === entry.id)) } : undefined });
    showToast("Fatura kaydedildi.");
  };

  const delFatura = (id) => {
    const fat = liveFaturalar.find(f => f.id === id);
    if (kilitliIse("fatura", id, fat?.firma, showToast)) { setFaturaConfirmDel(null); return; }
    setFaturalar(p => p.map(f => f.id === id ? { ...f, deletedAt: today() } : f));
    setFaturaConfirmDel(null);
    logAction({ serverPermissions, action: "silindi", entity: "fatura", entityId: id, entityName: fat?.firma });
    showToast("Fatura silindi.");
  };

  const fetchFaturaRate = async (currency) => {
    if (!currency || currency === "TRY") { setFaturaForm(p => p ? ({ ...p, kur: "" }) : p); return; }
    try {
      const res = await fetch(`https://open.er-api.com/v6/latest/${currency}`);
      const data = await res.json();
      const rate = data?.rates?.TRY;
      if (rate) {
        const todayFmt = new Date().toLocaleDateString("tr-TR");
        const rateStr = rate.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        setFaturaForm(p => p ? ({ ...p, kur: `1 ${currency} = ${rateStr} TL (${todayFmt})` }) : p);
      }
    } catch { showToast("Döviz kuru alınamadı, kuru elle girebilirsiniz.", "warn"); }
  };

  const printFatura = (f) => {
    const total = calcFaturaTotal(f);
    const kase = appSettings?.kaseResmi || "";
    const fCfg = appSettings?.evrakFormConfig?.fatura || null;
    f = hydrateFaturaImages(f); // kayıtta resim yok, yazdırma için doldur
    const html = buildFaturaHtml(f, factory, total, LOGO_B64, kase, appSettings?.translations?.fatura || {}, fCfg);
    if (window.appPrint?.printHtml) {
      window.appPrint.printHtml(html, null, `Invoice-${(f.firma || "").replace(/\s+/g, "-")}-${f.no || f.tarih || ""}.pdf`);
    } else {
      downloadFile(`invoice-${f.no || f.tarih || "belge"}.html`, html);
    }
  };

  // ── Bayi alıcı (spec 0006 R12/R13): bayi araması ve bayi belgesinde nihai müşteri ──
  const [bayiSearch, setBayiSearch] = useState("");
  const [nihaiSearch, setNihaiSearch] = useState("");
  const liveDealers = useMemo(() => (dealers || []).filter(d => !d.deletedAt), [dealers]);
  const bayiResults = useMemo(() => {
    const kelimeler = aramaKelimeleri(bayiSearch); // spec 0149
    if (!kelimeler.length) return [];
    return liveDealers.filter(d => kelimelerEslesir(kelimeler, [d.name])).slice(0, 6);
  }, [bayiSearch, liveDealers]);
  const nihaiResults = useMemo(() => {
    const kelimeler = aramaKelimeleri(nihaiSearch); // spec 0149
    if (!kelimeler.length) return [];
    return customers.filter(c => !c.deletedAt && kelimelerEslesir(kelimeler, [c.name, c.serialNo])).slice(0, 6);
  }, [nihaiSearch, customers]);
  // Bayi seçilince belgenin firma bilgileri bayinin kayıtlı bilgileriyle dolar; alanlar düzenlenebilir kalır.
  const bayiToAliciFields = (d) => ({ dealerId: d.id, firma: d.name || "", yetkili: d.contact || "", tel: d.phone || "", adres: d.adres || "", email: d.email || "", country: d.country || "", city: d.city || "" });

  // ── Müşteri arama (alıcı alanlarını doldurmak için) ──
  const [custSearch, setCustSearch] = useState("");
  const custResults = useMemo(() => {
    const kelimeler = aramaKelimeleri(custSearch); // spec 0149
    if (!kelimeler.length) return [];
    const seen = new Set();
    return customers.filter(c => {
      if (!kelimelerEslesir(kelimeler, [c.name])) return false;
      const key = trLower(c.name || "");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6);
  }, [custSearch, customers]);

  // ── Liste filtresi ──
  const liveTeklifler = useMemo(() => withoutDeleted(teklifler), [teklifler]);
  // Açık formdaki teklif daha önce CRM'e aktarılmış mı — form snapshot'ı yerine canlı kayıt
  // üzerinden bakılır ki modal açıkken başka yerden yapılan dönüştürme de anında yansısın
  const formKullanildi = form?.type === "teklif" && form.id
    ? kaydedildiMi(liveTeklifler.find(x => x.id === form.id) || form)
    : false;
  const filtered = useMemo(() =>
    liveTeklifler.filter(t => t.type === subTab).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")),
  [liveTeklifler, subTab]);
  const { search, setSearch, page, setPage, filtered: searched, paged } = useFilteredList(filtered, {
    searchFn: (t, sorgu) => kelimelerEslesir(sorgu.kelimeler, [t.firma, t.no]), // spec 0149 R8/3
    perPage: PER_PAGE,
  });

  // ── Totaller ──
  const calcTotals = (f) => {
    const toplam = (f?.satirlar || []).reduce((s, r) =>
      s + (r.subItems || []).reduce((s2, item) => s2 + (parseMoney(item.birimFiyat) || 0) * (parseFloat(item.miktar) || 0), 0), 0);
    const iskonto = parseMoney(f?.iskonto) || 0;
    const araToplam = toplam - iskonto;
    const kdv = araToplam * (parseFloat(f?.kdvOrani) || 0) / 100;
    return { toplam, iskonto, araToplam, kdv, genelToplam: araToplam + kdv };
  };

  // ── Döviz kuru API'den çek ──
  // Verilen kura göre tüm satırların TL karşılığını yeniden hesaplar (API'den kur çekince).
  const recalcSatirlarTL = (satirlar, rate) =>
    (satirlar || []).map(r => ({ ...r, subItems: (r.subItems || []).map(item => ({ ...item, tlKarsiligi: calcTL(item.birimFiyat, rate) })) }));

  // Kur alanı elle değiştirilince, yazılan sayısal kurdan TL karşılıkları yeniden
  // hesaplanır. Hem teklif (2. sayfa koşullar) hem proforma (belge) kur inputu kullanır.
  const applyManualKur = (kurText) => setForm(p => applyKurToForm(p, kurText));

  const fetchAndSetRate = async (currency, { overwrite = true } = {}) => {
    // TL belgelerde dönüşüm yok ama "Kur (Bugün)" alanına bilgi olarak güncel EUR kuru yazılır
    // (Türkçe teklif/proformada kur elle aranmasın diye). kurRate ve TL karşılığı hesapları
    // yalnızca dövizli belgelerde güncellenir.
    const bilgiAmacli = !currency || currency === "TRY";
    const kurCur = bilgiAmacli ? "EUR" : currency;
    try {
      const res = await fetch(`https://open.er-api.com/v6/latest/${kurCur}`);
      const data = await res.json();
      const rate = data?.rates?.TRY;
      if (rate) {
        const todayFmt = new Date().toLocaleDateString("tr-TR");
        const rateStr = rate.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const kurText = `1 ${kurCur} = ${rateStr} TL (${todayFmt})`;
        if (bilgiAmacli) {
          setForm(p => p ? ({ ...p, kur: (overwrite || !p.kur) ? kurText : p.kur }) : p);
        } else {
          setForm(p => p ? ({
            ...p,
            kur: (overwrite || !p.kur) ? kurText : p.kur,
            kurRate: rate,
            satirlar: recalcSatirlarTL(p.satirlar, rate),
          }) : p);
        }
      }
    } catch { showToast("Döviz kuru alınamadı, kuru elle girebilirsiniz.", "warn"); }
  };

  // ── Form açma ──
  const openNew = (type) => {
    const nf = makeEmpty(type, liveTeklifler, factory, "TR", evrakFormConfig);
    setForm(nf);
    setCustSearch("");
    fetchAndSetRate(nf.currency); // TL belgede EUR kuru bilgi olarak dolar
  };

  const openEdit = (t) => {
    // Kayıtta resim tutulmadığı için form açılırken tanımlardan doldurulur (küçük önizlemeler)
    setForm(hydrateTeklifImages({ ...t, satirlar: (t.satirlar || []).map(migrateRow) }));
    setCustSearch("");
    if (!t.kur) fetchAndSetRate(t.currency, { overwrite: false }); // kayıtlı kuru ezme, boşsa doldur
  };

  // Genel arama / Dashboard teklif takibi: belgeyi DÜZENLEMEYE atlamak yerine (servislerdeki gibi)
  // ilgili listede vurgula + görünür alana kaydır. Düzenleme kullanıcının kendi tıklamasına kalsın.
  useEffect(() => {
    if (openDocId == null) return;
    const t = liveTeklifler.find(x => x.id === openDocId);
    if (t) {
      setSubTab(t.type === "proforma" ? "proforma" : "teklif");
      setSearch("");
      setOdakDocId(openDocId);
    }
    onDocOpenConsumed?.();
  }, [openDocId, liveTeklifler]);

  // Odaklı belge başka sayfadaysa o sayfaya geç
  useEffect(() => {
    if (odakDocId == null) return;
    const idx = searched.findIndex(t => t.id === odakDocId);
    if (idx >= 0) { const hedef = Math.floor(idx / PER_PAGE) + 1; if (hedef !== page) setPage(hedef); }
  }, [odakDocId, searched]);

  // Odaklı belge satırını görünür alana kaydır (sayfa/subTab yerleşince)
  const odakDocRef = useRef(null);
  useEffect(() => {
    if (odakDocId == null) return;
    const tmr = setTimeout(() => odakDocRef.current?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 60);
    return () => clearTimeout(tmr);
  }, [odakDocId, paged, subTab]);

  const convertToProforma = (t) => {
    const existingProforma = liveTeklifler.find(p => p.type === "proforma" && p.parentTeklifId === t.id);
    if (existingProforma) {
      showToast("Bu teklif için zaten bir proforma oluşturulmuş.", "err");
      return;
    }
    const dil = t.dil || "TR";
    const D = FORM_DEFAULTS[dil] || FORM_DEFAULTS.TR;
    const fdP = evrakFormConfig?.proforma?.fieldDefaults || {};
    const fvP = (key, fallback) => fdP[key]?.[dil] ?? fdP[key]?.TR ?? fallback;
    const newForm = {
      ...t,
      id: null,
      type: "proforma",
      no: nextDocNo(liveTeklifler, "proforma"),
      parentTeklifId: t.id,
      dil,
      kdvOrani: dil === "EN" ? "0" : t.kdvOrani,
      odemeSekli: fvP("odemeSekli", D.odemeSekli),
      teslimSekli: fvP("teslimSekli", D.teslimSekli),
      teslimSuresi: fvP("teslimSuresi", D.teslimSuresi),
      ek: fvP("ek", D.ek),
      not: "",
      teslimYeri: t.teslimYeri || fvP("teslimYeri", D.teslimYeri),
      gtipNo: t.gtipNo || factory?.gtipNo || "",
      teklifGecerlilik: "",
      durum: "taslak",
      createdAt: today(),
      satirlar: (t.satirlar || []).map(r => ({ ...migrateRow(r), rowId: String(uid()) })),
    };
    setForm(hydrateTeklifImages(newForm));
    setCustSearch("");
    setSubTab("proforma");
    fetchAndSetRate(newForm.currency, { overwrite: newForm.currency !== "TRY" });
  };

  const convertToFatura = (proforma) => {
    const existingFatura = liveFaturalar.find(f => f.parentProformaId === proforma.id);
    if (existingFatura) { showToast("Bu proforma için zaten bir fatura oluşturulmuş.", "err"); return; }
    const base = makeEmptyFatura();
    const cur = proforma.currency !== "TRY" ? proforma.currency : "USD";
    const satirlar = (proforma.satirlar || [])
      .flatMap(r => (r.subItems || [])
        .filter(item => item.kod || item.makinaAdi || parseMoney(item.birimFiyat) > 0)
        .map(item => ({
          id: String(uid()),
          urunTip: item.type || "",
          model: item.kod || "",
          aciklama: item.makinaAdi || "",
          tanim: item.tanim || "",
          seriNo: "",
          adet: String(item.miktar || 1),
          birimFiyat: item.birimFiyat || "",
        }))
      );
    setFaturaForm(hydrateFaturaImages({
      ...base,
      parentProformaId: proforma.id,
      firma:      proforma.firma         || "",
      adres:      proforma.adres         || "",
      ulke:       proforma.country       || "",
      sehir:      proforma.city          || "",
      vatId:      proforma.vergiNo       || "",
      localTaxNo: proforma.vergiDairesi  || "",
      currency:   cur,
      kur:        proforma.kur           || "",
      gtipNo:     proforma.gtipNo        || base.gtipNo,
      payment:    proforma.odemeSekli    || base.payment,
      delivery:   [proforma.teslimSekli, proforma.teslimYeri].filter(Boolean).join(" – ") || base.delivery,
      satirlar:   satirlar.length > 0 ? satirlar : base.satirlar,
    }));
    setSubTab("fatura");
    if (cur !== "TRY") fetchFaturaRate(cur);
  };

  // ── Kaydet ──
  const PROFORMA_SYNC_FIELDS = ["firma", "yetkili", "tel", "vergiNo", "vergiDairesi", "adres", "email", "authority", "forwarder", "satirlar", "iskonto", "currency", "kur", "kurRate", "gtipNo", "teslimYeri"];

  const save = () => {
    if (!form.firma.trim()) { showToast("Firma adı girilmedi.", "err"); return; }
    if (form.type === "teklif" && !form.no.trim()) { showToast("Teklif numarası girilmedi.", "err"); return; }
    if (form.type === "proforma" && !String(form.no || "").trim()) { showToast("Proforma numarası girilmedi.", "err"); return; }
    const entry = stripTeklifImages({ ...form }); // resimler kayıtta tutulmaz, kullanım anında doldurulur
    const isUpdate = !!form.id;
    if (!entry.id) entry.id = uid();
    const prevEntry = isUpdate ? liveTeklifler.find(t => t.id === entry.id) : null;
    // satisTamam tek yönlüdür: form açıkken teklif başka yerden dönüştürülmüş olabilir,
    // eski form snapshot'ının true değerini false'a geri çevirmesine izin verme
    if (prevEntry?.satisTamam && !entry.satisTamam) entry.satisTamam = true;
    let linkedUpdated = false;
    setTeklifler(p => {
      const idx = p.findIndex(t => t.id === entry.id);
      let updated = idx >= 0 ? p.map(t => t.id === entry.id ? entry : t) : [...p, entry];
      if (isUpdate) {
        const syncPatch = Object.fromEntries(PROFORMA_SYNC_FIELDS.map(f => [f, entry[f]]));
        if (entry.type === "teklif") {
          updated = updated.map(t => {
            if (t.type !== "proforma" || t.parentTeklifId !== entry.id || t.deletedAt) return t;
            linkedUpdated = true;
            return { ...t, ...syncPatch };
          });
        } else if (entry.type === "proforma" && entry.parentTeklifId) {
          updated = updated.map(t => {
            if (t.type !== "teklif" || t.id !== entry.parentTeklifId || t.deletedAt) return t;
            linkedUpdated = true;
            return { ...t, ...syncPatch };
          });
        }
      }
      return updated;
    });
    const linkedLabel = entry.type === "teklif" ? "Bağlı proforma da güncellendi." : "Bağlı teklif de güncellendi.";
    const logEntity = entry.type === "teklif" ? "teklif" : "proforma";
    logAction({ serverPermissions, action: isUpdate ? "duzenlendi" : "olusturuldu", entity: logEntity, entityId: entry.id, entityName: entry.firma, detail: { no: entry.no, durum: entry.durum, ...(isUpdate ? { onceki: snapshotOnceki(liveTeklifler.find(t => t.id === entry.id)) } : {}) } });
    showToast(isUpdate ? (linkedUpdated ? `Belge güncellendi. ${linkedLabel}` : "Belge güncellendi.") : "Belge kaydedildi.");
    // Spec 0006 R9: onaylanan teklif, türünden bağımsız tek "CRM'e Kaydet" önerisi alır.
    if (entry.type === "teklif" && entry.durum === "onaylandi" && prevEntry?.durum !== "onaylandi") {
      // Bulgu 3 / AC-27: kayıt üreten kalemi olmayan onaylı belgede hata yok, kullanıcıya söylenir, belge beklemez.
      if (uretimDurumu(entry) === "gerekmiyor") showToast("Belgede CRM'e kaydedilecek kalem yok (bant / belirsiz / serbest metin); kayıt gerektirmiyor.");
      else if (!kaydedildiMi(entry)) setDonusturBanner(entry);
    }
    setForm(null);
  };

  // ── Sil ──
  const del = (id) => {
    const doc = liveTeklifler.find(t => t.id === id);
    if (kilitliIse("teklif", id, doc?.firma, showToast)) { setConfirmDel(null); return; }
    setTeklifler(p => p.map(t => t.id === id ? { ...t, deletedAt: today() } : t));
    logAction({ serverPermissions, action: "silindi", entity: doc?.type === "proforma" ? "proforma" : "teklif", entityId: id, entityName: doc?.firma });
    showToast("Belge silindi.");
    setConfirmDel(null);
  };

  // ── Satır işlemleri ──
  const addRow = () => setForm(p => ({ ...p, satirlar: [...(p.satirlar || []), makeRow()] }));
  const removeRow = (rowId) => setForm(p => ({ ...p, satirlar: p.satirlar.filter(r => r.rowId !== rowId) }));
  const updateSubItem = (rowId, itemId, field, val) =>
    setForm(p => ({ ...p, satirlar: p.satirlar.map(r => r.rowId !== rowId ? r : { ...r, subItems: r.subItems.map(item => item.id === itemId ? { ...item, [field]: val } : item) }) }));

  const pickModel = (rowId, modelName) => {
    setForm(p => ({ ...p, satirlar: p.satirlar.map(r => {
      if (r.rowId !== rowId) return r;
      if (!modelName) return { ...r, selectedModel: "" };
      const m = allModels.find(x => x.model === modelName);
      if (!m) return r;
      const tanim = form.dil === "EN" ? (m.tanimEN || m.tanim || "") : (m.tanim || "");
      const makinaAdi = form.dil === "EN" ? (m.urunAdiEN || m.urunAdi || "") : (m.urunAdi || "");
      const existing = r.subItems.find(i => i.type === "makina");
      const updated = { ...(existing || makeSubItem("makina")), kod: m.model, makinaAdi, tanim, resim: m.resim || "" };
      const subItems = existing ? r.subItems.map(i => i.type === "makina" ? updated : i) : [updated, ...r.subItems];
      return { ...r, selectedModel: m.model, subItems };
    }) }));
  };

  const pickKalip = (rowId, kalipAd) => {
    setForm(p => ({ ...p, satirlar: p.satirlar.map(r => {
      if (r.rowId !== rowId) return r;
      if (!kalipAd) return { ...r, selectedKalip: "", subItems: r.subItems.filter(i => i.type !== "kalip") };
      const k = kalipDefs.find(x => x.ad === kalipAd);
      const makinaAdi = p.dil === "EN" ? (k?.urunAdiEN || k?.urunAdi || kalipAd) : (k?.urunAdi || kalipAd);
      const tanim = p.dil === "EN" ? (k?.tanimEN || k?.tanim || "") : (k?.tanim || "");
      const existing = r.subItems.find(i => i.type === "kalip");
      const updated = { ...(existing || makeSubItem("kalip")), kod: k?.kod || "", makinaAdi, tanim, resim: k?.resim || "" };
      const subItems = existing ? r.subItems.map(i => i.type === "kalip" ? updated : i) : [...r.subItems, updated];
      return { ...r, selectedKalip: kalipAd, subItems };
    }) }));
  };

  // Spec 0126 R1, R2/2: satırın parça/kalıp seçim penceresi ({ rowId, tur }); pencere kaydı döndürür, dönüşüm burada.
  const [secim, setSecim] = useState(null);
  const formAcik = !!form;
  // Triyaj: seçim penceresi açıkken form başka bir yoldan kapanırsa (Escape engelli, Kaydet/Vazgeç pencerenin altında; savunma)
  // seçim düşer; yoksa bir sonraki belge açılışında pencere kendiliğinden açılırdı (`form && secim`).
  useEffect(() => { if (!formAcik) setSecim(null); }, [formAcik]);
  const pencereSecimi = (kayit) => {
    if (!secim) return;
    if (secim.tur === "kalip") pickKalip(secim.rowId, kayit.ad);
    else pickPart(secim.rowId, String(kayit.id));
  };

  const pickPart = (rowId, partId) => {
    setForm(p => ({ ...p, satirlar: p.satirlar.map(r => {
      if (r.rowId !== rowId) return r;
      if (!partId) return { ...r, selectedPart: "", subItems: r.subItems.filter(i => i.type !== "parca") };
      const part = parts.find(pt => String(pt.id) === String(partId));
      if (!part) return r;
      const cur = p?.currency || "TRY";
      const raw = parcaSatisFiyati(part, cur === "USD" || cur === "EUR" ? cur : "TRY", fiyatBaglami).deger; // spec 0133 R10
      const num = parseMoney(raw);
      const birimFiyat = num > 0 ? num.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : "";
      const tl = calcTL(birimFiyat, p?.kurRate);
      const makinaAdi = p.dil === "EN" ? (part.adEN || part.ad) : part.ad;
      const tanim = p.dil === "EN" ? (part.tanimEN || part.tanim || "") : (part.tanim || "");
      const existing = r.subItems.find(i => i.type === "parca");
      const updated = { ...(existing || makeSubItem("parca")), kod: part.kod || "", makinaAdi, tanim, birimFiyat, tlKarsiligi: tl || "", resim: part.resim || "" };
      const subItems = existing ? r.subItems.map(i => i.type === "parca" ? updated : i) : [...r.subItems, updated];
      return { ...r, selectedPart: String(partId), subItems };
    }) }));
  };

  // Tür seçimi (fatura formundaki iki aşamalı akışın aynısı): tür değişince satır sıfırlanır,
  // seçilen türün boş alt satırı açılır (alanlar listeden seçmeden elle de doldurulabilir).
  const pickTur = (rowId, tip) => {
    setForm(p => ({ ...p, satirlar: p.satirlar.map(r => r.rowId !== rowId ? r
      : { rowId: r.rowId, pickTip: tip, selectedModel: "", selectedKalip: "", selectedPart: "", subItems: tip ? [makeSubItem(tip)] : [] }) }));
  };


  // ── Yazdır ──
  const docDefaultName = (doc) =>
    `${doc.type === "proforma" ? "Proforma" : "Teklif"}-${(doc.firma || "").replace(/\s+/g, "-") || "belge"}-${doc.no || doc.tarih || ""}.pdf`;

  const printDoc = (rawDoc) => {
    const doc = hydrateTeklifImages(rawDoc); // kayıtta resim yok, yazdırma için doldur
    const kase = appSettings?.kaseResmi || "";
    const htmlPrint = buildPrintHtml(doc, factory, appSettings?.translations, "", evrakFormConfig);
    const htmlPdf   = kase ? buildPrintHtml(doc, factory, appSettings?.translations, kase, evrakFormConfig) : null;
    if (window.appPrint?.printHtml) {
      window.appPrint.printHtml(htmlPrint, htmlPdf, docDefaultName(doc));
    } else {
      downloadFile(`${doc.type}-${doc.no || doc.tarih}.html`, htmlPrint);
    }
  };

  // ── E-posta ──
  const { mailDraft, setMailDraft, mailSendState, setMailSendState, sendMail } = useMailSender(serverPermissions);

  const openMailDoc = (rawDoc) => {
    const doc = hydrateTeklifImages(rawDoc); // kayıtta resim yok, mail eki için doldur
    const html = stripAutoPrint(buildPrintHtml(doc, factory, appSettings?.translations, appSettings?.kaseResmi || "", evrakFormConfig));
    const enMi = doc.dil === "EN";
    const typeLabel = doc.type === "proforma" ? (enMi ? "Proforma Invoice" : "Proforma") : (enMi ? "Quotation" : "Teklif");
    const sablon = renderMailTemplate(appSettings?.mailTemplates, enMi ? "teklifProformaEN" : "teklifProforma", {
      tur: typeLabel, firma: doc.firma || "", no: doc.no || doc.tarih || "", tarih: fmtTR(doc.tarih) || "",
      firmaAdi: firmaKimligi(factory, doc.tarih, "Altuntaş Makina").evrakUnvani, // spec 0166 R17: belgenin tarihi
    });
    setMailDraft({
      to: doc.email || "",
      subject: sablon.konu,
      text: sablon.metin,
      pdfHtml: html,
      pdfFileName: `${doc.type}-${(doc.no || doc.tarih || "belge").replace(/\s+/g, "-")}.pdf`,
      type: doc.type,
    });
    setMailSendState({ state: "idle", error: null });
  };

  const openMailFatura = (rawFat) => {
    const fat = hydrateFaturaImages(rawFat); // kayıtta resim yok, mail eki için doldur
    const total = calcFaturaTotal(fat);
    const fCfg = appSettings?.evrakFormConfig?.fatura || null;
    const html = stripAutoPrint(buildFaturaHtml(fat, factory, total, LOGO_B64, appSettings?.kaseResmi || "", appSettings?.translations?.fatura || {}, fCfg));
    // Yurt dışı faturanın alıcısı yabancı: konu ve metin İngilizce hazırlanır, modalda düzenlenebilir
    const sablon = renderMailTemplate(appSettings?.mailTemplates, "fatura", {
      firma: fat.firma || "Sir/Madam", no: fat.no || fat.tarih || "", tarih: fat.tarih || "",
      firmaAdi: firmaKimligi(factory, fat.tarih, "Altuntas Makina").evrakUnvani, // spec 0166 R17, Karar 39
    });
    setMailDraft({
      to: fat.email || "",
      subject: sablon.konu,
      text: sablon.metin,
      pdfHtml: html,
      pdfFileName: `invoice-${(fat.no || fat.tarih || "belge").replace(/\s+/g, "-")}.pdf`,
      type: "fatura",
    });
    setMailSendState({ state: "idle", error: null });
  };

  const previewMailAttachment = () => {
    if (!mailDraft?.pdfHtml) return;
    if (window.appPrint) { window.appPrint.printHtml(mailDraft.pdfHtml); return; }
    const blob = new Blob([mailDraft.pdfHtml], { type: "text/html;charset=utf-8" });
    window.open(URL.createObjectURL(blob), "_blank");
  };

  const sendMailDraft = async () => {
    const res = await sendMail({ to: mailDraft.to, subject: mailDraft.subject, text: mailDraft.text, pdfHtml: mailDraft.pdfHtml, pdfFileName: mailDraft.pdfFileName, type: mailDraft.type });
    if (res?.ok) showToast("E-posta gönderildi.");
  };

  const f = (key) => ({ value: form?.[key] ?? "", onChange: e => setForm(p => ({ ...p, [key]: e.target.value })) });
  const totals = form ? calcTotals(form) : null;
  const showTL = form?.currency !== "TRY";

  // ── FORM MODAL ────────────────────────────────────────────────────────────────
  const inputStyle = { width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 14, fontFamily: "inherit", background: "var(--n100, #f8fafc)", outline: "none" };
  const taStyle = { ...inputStyle, resize: "vertical", minHeight: 60 };

  // ── LİSTE GÖRÜNÜMÜ ──────────────────────────────────────────────────────────
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--n900, #0f172a)" }}>Evrak Yönetimi</h2>
        <div style={{ display: "flex", gap: 8 }}>
          {subTab !== "fatura" ? (
            <>
              {canDoEvrak("evrak_teklif_add") && <Btn onClick={() => openNew("teklif")}><Icon name="plus" size={14} /> Yeni Teklif</Btn>}
              {canDoEvrak("evrak_proforma_add") && (
                <button onClick={() => openNew("proforma")} style={{ padding: "9px 18px", borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 6, background: "var(--n150, #f1f5f9)", color: "var(--n700, #334155)", border: "1px solid var(--n300, #cbd5e1)", whiteSpace: "nowrap" }}>
                  <Icon name="plus" size={14} /> Yeni Proforma
                </button>
              )}
            </>
          ) : (
            canDoEvrak("evrak_fatura_add") && <Btn onClick={() => { const f = makeEmptyFatura(); setFaturaForm(f); fetchFaturaRate(f.currency); }}><Icon name="plus" size={14} /> Yeni Fatura</Btn>
          )}
        </div>
      </div>

      {/* Dönüştür Banner */}
      {donusturBanner && (
          <div data-testid="crm-kaydet-banner" style={{ background: "var(--grnBg3, #d1fae5)", border: "1.5px solid #34d399", borderRadius: 10, padding: "11px 16px", marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--grn800, #065f46)" }}>Teklif onaylandı:</span>
              <span style={{ fontSize: 13, color: "var(--grn800, #065f46)" }}>{donusturBanner.firma || "—"}</span>
              <span style={{ fontSize: 12, color: "var(--emerald, #059669)" }}>· Belgenin kalemleri CRM'e kaydedilsin mi?</span>
            </div>
            <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
              {canDoEvrak("evrak_teklif_convert") && onEvrakKaydet && (
                <Btn small onClick={() => { onEvrakKaydet(donusturBanner); setDonusturBanner(null); }}
                  style={{ background: "var(--emerald, #059669)", color: "#fff" }}>
                  <Icon name="check" size={12} /> CRM'e Kaydet
                </Btn>
              )}
              <Btn small variant="ghost" onClick={() => setDonusturBanner(null)}>×</Btn>
            </div>
          </div>
      )}

      {/* Alt sekme */}
      <div style={{ marginBottom: 16 }}>
        {/* Spec 0014: gezinme alt sekmeleri, sözlükteki segmentli seçicinin sekme kipi. Yan etkiler (sayfa, arama, odak) burada. */}
        <Segment kip="sekme" genislik="icerik" ariaLabel="Evrak türleri" value={subTab}
          onChange={id => { setSubTab(id); setPage(1); setSearch(""); setOdakDocId(null); }}
          options={[["teklif","Teklifler"],["proforma","Proformalar"],["fatura","Yurt Dışı Fatura"]].map(([id, label]) => ({ value: id, label }))} />
      </div>

      {subTab !== "fatura" ? (<>
      {/* Arama */}
      <div style={{ position: "relative", marginBottom: 14 }}>
        <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={15} /></span>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Firma adı veya belge no ara..."
          style={{ padding: "9px 12px 9px 36px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, width: "100%", boxSizing: "border-box", fontSize: 14, background: "var(--n100, #f8fafc)", outline: "none" }} />
      </div>

      {/* Tablo */}
        {searched.length === 0 ? (
          filtered.length === 0
            ? <BosDurum testId="bos-evrak" baslik={`Henüz ${subTab === "teklif" ? "teklif" : "proforma"} yok.`} />
            : <BosDurum testId="bos-evrak" baslik="Arama sonucu bulunamadı." />
        ) : (
          <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--n100, #f8fafc)" }}>
                {["No / Tarih", "Firma", "Dil", "Toplam", "Durum", ""].map(h => (
                  <th key={h} style={{ padding: "8px 12px", textAlign: h === "" ? "right" : "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paged.map(t => {
                const totals = calcTotals(t);
                const hasProforma = subTab === "teklif" && liveTeklifler.some(p => p.type === "proforma" && p.parentTeklifId === t.id);
                const odakli = t.id === odakDocId; // genel aramadan vurgulanan belge
                return (
                  <Fragment key={t.id}>
                  <tr ref={odakli ? odakDocRef : null} data-odak-belge={odakli ? "1" : undefined}
                    onClick={canDoEvrak(subTab === "teklif" ? "evrak_teklif_edit" : "evrak_proforma_edit") ? () => openEdit(t) : undefined}
                    style={{ borderBottom: "1px solid var(--n150, #f1f5f9)", cursor: canDoEvrak(subTab === "teklif" ? "evrak_teklif_edit" : "evrak_proforma_edit") ? "pointer" : "default", ...(odakli ? { background: "var(--ambBg3, #fff7ed)", boxShadow: "inset 3px 0 0 var(--brand, #e85d1a)" } : null) }}
                    onMouseEnter={e => e.currentTarget.style.background = "var(--n100, #f8fafc)"}
                    onMouseLeave={e => e.currentTarget.style.background = odakli ? "var(--ambBg3, #fff7ed)" : ""}>
                    <td style={{ padding: "10px 12px" }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{t.no || "—"}</div>
                      <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)" }}>{fmtTR(t.tarih)}</div>
                    </td>
                    <td style={{ padding: "10px 12px", fontSize: 13 }}>{t.firma || "—"}</td>
                    <td style={{ padding: "10px 12px" }}>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: t.dil === "EN" ? "var(--bluBg2, #dbeafe)" : "var(--grnBg, #f0fdf4)", color: t.dil === "EN" ? "var(--blu700, #1d4ed8)" : "var(--grn900, #166534)" }}>{t.dil}</span>
                    </td>
                    <td style={{ padding: "10px 12px", fontSize: 13, fontWeight: 600 }}>{fmtMoney(totals.genelToplam, t.currency)}</td>
                    <td style={{ padding: "10px 12px" }}><DurumBadge durum={t.durum} /></td>
                    <td style={{ padding: "10px 12px" }}>
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }} onClick={e => e.stopPropagation()}>
                        {canDoEvrak(subTab === "teklif" ? "evrak_teklif_edit" : "evrak_proforma_edit") && <Btn small variant="ghost" onClick={() => openEdit(t)}><Icon name="edit" size={12} /></Btn>}
                        {canDoEvrak(subTab === "teklif" ? "evrak_teklif_print" : "evrak_proforma_print") && <Btn small variant="ghost" onClick={() => printDoc(t)} title="Yazdır / PDF Kaydet"><Icon name="print" size={12} /></Btn>}
                        {canDoEvrak(subTab === "teklif" ? "evrak_teklif_mail" : "evrak_proforma_mail") && <Btn small variant="ghost" onClick={() => openMailDoc(t)} title="E-posta ile Gönder"><Icon name="mail" size={12} /></Btn>}
                        {subTab === "proforma" && canDoEvrak("evrak_proforma_convert") && t.dil === "EN" && (() => {
                          const hasFatura = liveFaturalar.some(f => f.parentProformaId === t.id);
                          return (
                            <Btn small variant="ghost" onClick={() => convertToFatura(t)}
                              title={hasFatura ? "Fatura oluşturuldu" : "Faturaya Dönüştür"}
                              style={{ color: hasFatura ? "var(--n400, #94a3b8)" : "var(--blue2, #0369a1)", opacity: hasFatura ? 0.5 : 1, cursor: hasFatura ? "default" : "pointer" }}>
                              <Icon name="arrowRight" size={12} />
                            </Btn>
                          );
                        })()}
                        {subTab === "teklif" && canDoEvrak("evrak_teklif_convert") && (
                          <Btn small variant="ghost" onClick={() => convertToProforma(t)}
                            title={hasProforma ? "Proforma mevcut" : "Proformaya Dönüştür"}
                            style={{ color: hasProforma ? "var(--n400, #94a3b8)" : "var(--blue2, #0369a1)", opacity: hasProforma ? 0.5 : 1 }}>
                            <Icon name="arrowRight" size={12} />
                          </Btn>
                        )}
                        {subTab === "teklif" && canDoEvrak("evrak_teklif_convert") && t.durum === "onaylandi" && !kaydedildiMi(t) && onEvrakKaydet && (
                          <Btn small variant="ghost" onClick={() => { setDonusturBanner(null); onEvrakKaydet(t); }} title="CRM'e Kaydet" style={{ color: "var(--grn600, #16a34a)" }}><Icon name="check" size={12} /></Btn>
                        )}
                        {subTab === "teklif" && (() => {
                          const d0 = uretimDurumu(t);
                          // Bulgu 3: üretilebilir kalemi olmayan belge beklemez, ayrı rozetle görünür.
                          if (d0 === "gerekmiyor") return <span data-testid="kayit-gerektirmiyor" title="Belgede CRM kaydı üreten kalem yok (bant / belirsiz / serbest metin)" style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 6, background: "var(--n150, #f1f5f9)", color: "var(--n600, #475569)", lineHeight: 1.6 }}>Kayıt gerektirmiyor</span>;
                          const d = kaydedildiMi(t) ? "kaydedildi" : d0;
                          if (d === "kaydedilmedi") return t.customerId ? <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 6, background: "var(--grnBg3, #d1fae5)", color: "var(--grn800, #065f46)", lineHeight: 1.6 }}>✓ Bağlı</span> : null;
                          return (
                            <button type="button" data-testid="uretilen-kayitlar-dugmesi" onClick={() => setUretilenAcik(a => (a === t.id ? null : t.id))} title="Üretilen kayıtlar"
                              style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 6, border: "none", cursor: "pointer", lineHeight: 1.6,
                                background: d === "kismen" ? "var(--ambBg, #fffbeb)" : "var(--grnBg3, #d1fae5)", color: d === "kismen" ? "var(--amb700, #b45309)" : "var(--grn800, #065f46)" }}>
                              {d === "kismen" ? "◐ Kısmen kaydedildi" : "✓ Kaydedildi"}
                            </button>
                          );
                        })()}
                        {canDoEvrak(subTab === "teklif" ? "evrak_teklif_delete" : "evrak_proforma_delete") && <Btn small variant="danger" onClick={() => setConfirmDel(t.id)}><Icon name="trash" size={12} /></Btn>}
                      </div>
                    </td>
                  </tr>
                  {uretilenAcik === t.id && (() => {
                    // Spec 0006 R16 / AC-43: belgeden üretilmiş kayıtlar kalıcı bağlardan (fromTeklifId / teklifId).
                    const u = uretilenKayitlar(t, { customers, partSales, yedekParcaSatislar });
                    const parcaAdi = (id) => parts.find(p => String(p.id) === String(id))?.ad || "Yedek parça";
                    const satirlar = [
                      ...u.makinalar.map(c => `Makina · ${c.name || ""} ${c.model ? `(${c.model})` : ""}`),
                      ...u.kaliplar.map(k => `Extra Kalıp · ${k.ad}`),
                      ...u.yedekParcalar.map(y => `Yedek parça · ${parcaAdi(y.partId)} × ${y.miktar}`),
                    ];
                    return (
                      <tr data-testid="uretilen-kayitlar"><td colSpan={10} style={{ padding: "6px 12px 12px 24px", background: "var(--n100, #f8fafc)", fontSize: 12.5 }}>
                        <b>Üretilen kayıtlar</b>{satirlar.length ? satirlar.map((x, i) => <div key={i}>{x}</div>) : <div style={{ color: "var(--n500, #64748b)" }}>Bu belgeden üretilmiş kayıt bulunamadı (eski kayıt veya silinmiş).</div>}
                      </td></tr>
                    );
                  })()}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          </KartBolum>
        )}
      <Pagination total={searched.length} page={page} setPage={setPage} perPage={PER_PAGE} />
      </>) : (<>
        {/* Fatura Arama */}
        <div style={{ position: "relative", marginBottom: 14 }}>
          <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={15} /></span>
          <input value={faturaSearch} onChange={e => setFaturaSearch(e.target.value)} placeholder="Firma adı veya fatura no ara..."
            style={{ padding: "9px 12px 9px 36px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, width: "100%", boxSizing: "border-box", fontSize: 14, background: "var(--n100, #f8fafc)", outline: "none" }} />
        </div>
        {/* Fatura Listesi */}
          {filteredFaturalar.length === 0 ? (
            liveFaturalar.length === 0
              ? <BosDurum testId="bos-fatura" baslik="Henüz fatura yok." />
              : <BosDurum testId="bos-fatura" baslik="Arama sonucu bulunamadı." />
          ) : (
            <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--n100, #f8fafc)" }}>
                  {["Fatura No / Tarih", "Firma", "Toplam", ""].map(h => (
                    <th key={h} style={{ padding: "8px 12px", textAlign: h === "" ? "right" : "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredFaturalar.map(fat => {
                  const total = calcFaturaTotal(fat);
                  const cur = fat.currency || "USD";
                  return (
                    <tr key={fat.id}
                      style={{ borderBottom: "1px solid var(--n150, #f1f5f9)" }}
                      onMouseEnter={e => e.currentTarget.style.background = "var(--n100, #f8fafc)"}
                      onMouseLeave={e => e.currentTarget.style.background = ""}>
                      <td style={{ padding: "10px 12px" }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{fat.no || "—"}</div>
                        <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)" }}>{fmtTR(fat.tarih)}</div>
                      </td>
                      <td style={{ padding: "10px 12px", fontSize: 13 }}>
                        <div>{fat.firma || "—"}</div>
                        {(fat.ulke || fat.sehir) && <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)" }}>{[fat.ulke, fat.sehir].filter(Boolean).join(" / ")}</div>}
                        {fat.parentProformaId && (() => { const src = liveTeklifler.find(t => t.id === fat.parentProformaId); return src ? <div style={{ fontSize: 10, color: "var(--n400, #94a3b8)", marginTop: 1 }}>← {src.no}</div> : null; })()}
                      </td>
                      <td style={{ padding: "10px 12px", fontSize: 13, fontWeight: 700 }}>
                        {total > 0 ? total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + cur : "—"}
                      </td>
                      <td style={{ padding: "10px 12px" }}>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }} onClick={e => e.stopPropagation()}>
                          {canDoEvrak("evrak_fatura_edit") && <Btn small variant="ghost" onClick={() => setFaturaForm(hydrateFaturaImages({ ...fat }))}><Icon name="edit" size={12} /></Btn>}
                          {canDoEvrak("evrak_fatura_print") && <Btn small variant="ghost" onClick={() => printFatura(fat)} title="Yazdır / PDF Kaydet"><Icon name="print" size={12} /></Btn>}
                          {canDoEvrak("evrak_fatura_mail") && <Btn small variant="ghost" onClick={() => openMailFatura(fat)} title="E-posta ile Gönder"><Icon name="mail" size={12} /></Btn>}
                          {canDoEvrak("evrak_fatura_delete") && <Btn small variant="danger" onClick={() => setFaturaConfirmDel(fat.id)}><Icon name="trash" size={12} /></Btn>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </KartBolum>
          )}
      </>)}

      {confirmDel && (
        <ConfirmDialog
          message="Bu belge silinecek. Bu işlem geri alınamaz."
          onConfirm={() => del(confirmDel)}
          onCancel={() => setConfirmDel(null)}
        />
      )}

      {mailDraft && (
        <MailComposeModal draft={mailDraft} setDraft={setMailDraft} sendState={mailSendState} onSend={sendMailDraft}
          ekAlani={
            <div style={{ fontSize: 11.5, color: "var(--n400, #94a3b8)", marginBottom: 4, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              📎 {mailDraft.pdfFileName} otomatik ek olarak gönderilecek.
              <button onClick={previewMailAttachment} type="button"
                style={{ fontSize: 11, fontWeight: 700, color: "var(--blu700, #1d4ed8)", background: "var(--bluBg, #eff6ff)", border: "1px solid var(--bluBr, #bfdbfe)", borderRadius: 6, padding: "2px 9px", cursor: "pointer" }}>
                Eki Önizle
              </button>
            </div>
          } />
      )}

      {faturaConfirmDel && (
        <ConfirmDialog
          message="Bu fatura silinecek. Bu işlem geri alınamaz."
          onConfirm={() => delFatura(faturaConfirmDel)}
          onCancel={() => setFaturaConfirmDel(null)}
        />
      )}

      {faturaForm && <FaturaFormModal
        faturaForm={faturaForm}
        setFaturaForm={setFaturaForm}
        kalipDefs={kalipDefs}
        parts={parts}
        draftBar={<DraftRestoreBar draft={faturaDraft.draft} onRestore={faturaDraft.restoreDraft} onDiscard={faturaDraft.discardDraft} />}
        faturaLock={faturaLock}
        forceFaturaLock={forceFaturaLock}
        saveFatura={saveFatura}
        faturaCityList={faturaCityList}
        fetchFaturaRate={fetchFaturaRate}
        appSettings={appSettings}
        allModels={allModels}
      />}

      {/* ── FORM MODAL ──────────────────────────────────────────────────────── */}
      {form && (
      <Modal wide maxWidth={1180} maxHeight="88vh"
        title={form.id ? "Belgeyi Düzenle" : (form.type === "teklif" ? "Yeni Teklif" : "Yeni Proforma")}
        onClose={() => { if (secim) return; setForm(null); }}>
        {/* Spec 0126 R3/6: Modal Escape'i window'da dinler; seçim penceresi açıkken Escape yalnız onu kapatır. */}
        {(teklifLock && form.id) ? (
          <LockConflict lockedBy={teklifLock.lockedBy} lockedAt={teklifLock.lockedAt}
            onForce={forceTeklifLock} onCancel={() => setForm(null)} />
        ) : <>
        <DraftRestoreBar draft={teklifDraft.draft} onRestore={teklifDraft.restoreDraft} onDiscard={teklifDraft.discardDraft} />
        {/* Durum + Kaydet */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
          {form.type === "teklif" && form.durum === "onaylandi" && form.id && !formKullanildi && canDoEvrak("evrak_teklif_convert") && onEvrakKaydet ? (() => {
            const saved = liveTeklifler.find(x => x.id === form.id);
            return (
              <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--grnBg3, #d1fae5)", border: "1.5px solid #34d399", borderRadius: 8, padding: "6px 12px" }}>
                <span style={{ fontSize: 12, color: "var(--grn800, #065f46)", fontWeight: 600 }}>{saved && uretimDurumu(saved) === "kismen" ? "Kısmen kaydedildi" : "Teklif onaylandı"}</span>
                <Btn small onClick={() => { if (saved) { setForm(null); onEvrakKaydet(saved); } }} style={{ background: "var(--emerald, #059669)", color: "#fff" }}>
                  <Icon name="check" size={12} /> CRM'e Kaydet
                </Btn>
              </div>
            );
          })() : <div />}
          {formKullanildi && <span style={{ fontSize: 12, padding: "6px 12px", borderRadius: 8, background: "var(--grnBg3, #d1fae5)", color: "var(--grn800, #065f46)", fontWeight: 700 }}>✓ CRM'e kaydedildi</span>}
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <select value={form.tur || ""} onChange={e => setForm(p => ({ ...p, tur: e.target.value }))}
              style={{ padding: "9px 10px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 13, background: "var(--n100, #f8fafc)", boxSizing: "border-box" }}>
              <option value="">Otomatik ({["makina","parca","kalip","diger"].includes(effectiveTur(form)) ? {makina:"Makina",parca:"Yedek Parça",kalip:"Kalıp",diger:"Diğer"}[effectiveTur(form)] : ""})</option>
              <option value="makina">Makina Satışı</option>
              <option value="parca">Yedek Parça</option>
              <option value="kalip">Kalıp</option>
              <option value="diger">Diğer</option>
            </select>
            <select value={form.durum} onChange={e => setForm(p => ({ ...p, durum: e.target.value }))}
              style={{ width: 130, padding: "9px 12px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 14, background: "var(--n100, #f8fafc)", boxSizing: "border-box" }}>
              {DURUM_OPTS.map(d => <option key={d} value={d}>{DURUM_LABEL[d]}</option>)}
            </select>
          </div>
        </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
        {/* Alıcı Bilgileri */}
        <KartBolum varyant="kart" title="Alıcı Bilgileri">

          {/* Alıcı tipi (spec 0006 R12): müşteri veya bayi. Yalnız teklifte; kayıt üretimi tekliften doğar. */}
          {form.type === "teklif" && (
            <div style={{ marginBottom: 10 }}>
              <Segment kip="dugme" gorunum="cerceve" ariaLabel="Alıcı tipi"
                options={[{ value: "musteri", label: "Alıcı: Müşteri" }, { value: "bayi", label: "Alıcı: Bayi" }]}
                value={form.aliciTipi === "bayi" ? "bayi" : "musteri"}
                onChange={v => setForm(p => (v === "bayi" ? { ...p, aliciTipi: "bayi", customerId: null } : { ...p, aliciTipi: "musteri", dealerId: null, nihaiMusteriId: null }))} />
            </div>
          )}
          {form.type === "teklif" && form.aliciTipi === "bayi" ? (
            <div data-testid="bayi-alici" style={{ marginBottom: 10 }}>
              <div style={{ position: "relative", marginBottom: 8 }}>
                <input aria-label="Bayi ara" value={bayiSearch} onChange={e => setBayiSearch(e.target.value)} placeholder="Bayi ara (firma adı)..." style={{ ...inputStyle, paddingLeft: 32 }} />
                <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={13} /></span>
                {bayiResults.length > 0 && (
                  <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "var(--surface, #ffffff)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,.10)", zIndex: 100, marginTop: 2 }}>
                    {bayiResults.map(d => (
                      <div key={d.id} onClick={() => { setForm(p => ({ ...p, ...bayiToAliciFields(d) })); setBayiSearch(""); }} style={{ padding: "8px 12px", cursor: "pointer", fontSize: 13, borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
                        <b>{d.name}</b>{d.city ? ` — ${d.city}` : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {form.dealerId && <div style={{ fontSize: 12, color: "var(--n600, #475569)", marginBottom: 8 }}>Seçili bayi: <b>{liveDealers.find(d => String(d.id) === String(form.dealerId))?.name || "(bulunamadı)"}</b></div>}
              {/* R13: kalıp ve makina kalemleri için nihai müşteri (malın gideceği makina). */}
              <div style={{ position: "relative" }}>
                <input aria-label="Nihai müşteri ara" value={nihaiSearch} onChange={e => setNihaiSearch(e.target.value)} placeholder="Nihai müşteri (kalıp/makina için, isteğe bağlı)..." style={{ ...inputStyle, paddingLeft: 32 }} />
                <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={13} /></span>
                {nihaiResults.length > 0 && (
                  <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "var(--surface, #ffffff)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,.10)", zIndex: 100, marginTop: 2 }}>
                    {nihaiResults.map(c => (
                      <div key={c.id} onClick={() => { setForm(p => ({ ...p, nihaiMusteriId: c.id })); setNihaiSearch(""); }} style={{ padding: "8px 12px", cursor: "pointer", fontSize: 13, borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
                        <b>{c.name}</b>{c.model ? ` — ${c.model}${c.serialNo ? ` · ${c.serialNo}` : ""}` : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {form.nihaiMusteriId && (() => {
                const c = customers.find(x => String(x.id) === String(form.nihaiMusteriId));
                return <div data-testid="nihai-musteri" style={{ fontSize: 12, color: "var(--n600, #475569)", marginTop: 6 }}>Nihai müşteri: <b>{c ? `${c.name}${c.model ? ` (${c.model})` : ""}` : "(bulunamadı)"}</b> <button type="button" onClick={() => setForm(p => ({ ...p, nihaiMusteriId: null }))} style={{ border: "none", background: "none", color: "var(--red600, #dc2626)", cursor: "pointer", fontSize: 12 }}>Kaldır</button></div>;
              })()}
            </div>
          ) : (
          <div style={{ position: "relative", marginBottom: 10 }}>
            <input value={custSearch} onChange={e => setCustSearch(e.target.value)}
              placeholder="Mevcut müşteriden ara (firma adı)..."
              style={{ ...inputStyle, paddingLeft: 32 }} />
            <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={13} /></span>
            {custResults.length > 0 && (
              <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "var(--surface, #ffffff)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, boxShadow: "0 4px 16px rgba(0,0,0,.10)", zIndex: 100, marginTop: 2 }}>
                {custResults.map(c => (
                  <div key={c.id} onClick={() => {
                    setForm(p => ({ ...p, ...customerToAliciFields(c) }));
                    setCustSearch("");
                  }} style={{ padding: "8px 12px", cursor: "pointer", fontSize: 13, borderBottom: "1px solid var(--n150, #f1f5f9)" }}
                    onMouseEnter={e => e.currentTarget.style.background = "var(--n100, #f8fafc)"}
                    onMouseLeave={e => e.currentTarget.style.background = ""}
                  >
                    <b>{c.name}</b>{c.yetkili1Ad ? ` — ${c.yetkili1Ad}` : ""}
                  </div>
                ))}
              </div>
            )}
          </div>
          )}

          <Field label="Firma Adı"><input {...f("firma")} style={inputStyle} /></Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {getUnifiedOrder(form.type, "alici", ["yetkili","tel","vergiNo","vergiDairesi","adres","email","country","city"]).map(key => {
              const cf = cfById(form.type, key);
              if (cf) return <div key={key}><CfInput cf={cf} dil={form.dil} value={getCfValue(cf.id)} onChange={v => setCfValue(cf.id, v)} inputStyle={inputStyle} /></div>;
              if (!canShow(form.type, "alici", key)) return null;
              const wide = key === "adres" || key === "email";
              const ws = wide ? { gridColumn: "1 / -1" } : {};
              if (key === "yetkili") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "alici", "yetkili", "Yetkili")}><input {...f("yetkili")} style={inputStyle} /></Field></div>;
              if (key === "tel") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "alici", "tel", "Telefon")}><input {...f("tel")} style={inputStyle} /></Field></div>;
              if (key === "vergiNo") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "alici", "vergiNo", "Vergi No")}><input {...f("vergiNo")} style={inputStyle} /></Field></div>;
              if (key === "vergiDairesi") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "alici", "vergiDairesi", "Vergi Dairesi")}><input {...f("vergiDairesi")} style={inputStyle} /></Field></div>;
              if (key === "adres") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "alici", "adres", "Adres")}><textarea {...f("adres")} style={taStyle} /></Field></div>;
              if (key === "email") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "alici", "email", "E-posta")}><input {...f("email")} style={inputStyle} /></Field></div>;
              if (key === "country") return (
                <div key={key}>
                  <Field label={getFieldLabel(form.type, "alici", "country", "Ülke")}>
                    <select value={form.country || ""} onChange={e => setForm(p => ({ ...p, country: e.target.value, city: "" }))} style={inputStyle}>
                      <option value="">{loadingGeo ? "Yükleniyor..." : "Ülke seçin..."}</option>
                      {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </Field>
                </div>
              );
              if (key === "city") {
                const cands = form.country ? [COUNTRY_EN[form.country], form.country, COUNTRY_ALT[form.country]].filter(Boolean) : [];
                let cityList = [];
                if (geoData) { for (const cand of cands) { if (geoData[cand]?.length) { cityList = geoData[cand]; break; } } }
                if (!cityList.length) cityList = staticCities(form.country);
                return (
                  <div key={key}>
                    <Field label={getFieldLabel(form.type, "alici", "city", "Şehir")}>
                      {cityList.length > 0 ? (
                        <select value={form.city || ""} onChange={e => setForm(p => ({ ...p, city: e.target.value }))} style={inputStyle}>
                          <option value="">Şehir seçin...</option>
                          {cityList.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      ) : (
                        <input value={form.city || ""} onChange={e => setForm(p => ({ ...p, city: e.target.value }))} style={inputStyle} placeholder={loadingGeo ? "Şehirler yükleniyor..." : "Şehir yazın"} />
                      )}
                    </Field>
                  </div>
                );
              }
              return null;
            })}
          </div>
        </KartBolum>

        {/* Belge Detayları */}
        <div style={{ background: "var(--surface, #ffffff)", borderRadius: 12, border: "1px solid var(--n200, #e2e8f0)", padding: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .6, marginBottom: 14 }}>Belge Detayları</div>
          {/* Belge alanları — tümü birleşik sırada */}
          {(() => {
            const teklif_keys = ["no", "tarih", "dil", "currency", "kdvOrani", "gtipNo", "modelYiliDegeri", "kur"];
            const proforma_keys = ["no", "tarih", "dil", "currency", "kdvOrani", "gtipNo", "modelYiliDegeri", "kur", "teslimYeri", "not", "ek"];
            const defaultKeys = form.type === "proforma" ? proforma_keys : teklif_keys;
            const BELGE_WIDE = new Set(["forwarder", "teslimYeri", "not", "ek", "modelYiliDegeri"]);
            const ordered = getUnifiedOrder(form.type, "belge", defaultKeys);
            return (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {ordered.map(key => {
                  const cf = cfById(form.type, key);
                  if (cf) return <div key={key}><CfInput cf={cf} dil={form.dil} value={getCfValue(cf.id)} onChange={v => setCfValue(cf.id, v)} inputStyle={inputStyle} /></div>;
                  if (!canShow(form.type, "belge", key)) return null;
                  if ((key === "gtipNo" || key === "teslimYeri" || key === "not" || key === "ek") && form.type !== "proforma") return null;
                  if (key === "kur" && form.type === "proforma" && form.currency === "TRY") return null;
                  if (key === "kur" && form.type !== "proforma") return null;
                  const wide = BELGE_WIDE.has(key);
                  const ws = wide ? { gridColumn: "1 / -1" } : {};
                  if (key === "no") return <div key={key}><Field label={form.type === "proforma" ? "Proforma No" : "Teklif No"}><input {...f("no")} style={inputStyle} /></Field></div>;
                  if (key === "tarih") return <div key={key}><Field label="Tarih"><DateInput {...f("tarih")} className="" style={inputStyle} /></Field></div>;
                  if (key === "dil") return (
                    <div key={key}><Field label="Dil">
                      <select value={form.dil} onChange={e => {
                        const dil = e.target.value;
                        const D = FORM_DEFAULTS[dil] || FORM_DEFAULTS.TR;
                        const fd = evrakFormConfig?.[form.type]?.fieldDefaults || {};
                        const fv = (key, fallback) => fd[key]?.[dil] ?? fd[key]?.TR ?? fallback;
                        setForm(p => ({
                          ...p, dil,
                          kdvOrani: dil === "EN" ? "0" : p.kdvOrani,
                          modelYiliDegeri: fv("modelYiliDegeri", p.modelYiliDegeri),
                          odemeSekli: fv("odemeSekli", D.odemeSekli),
                          teslimSekli: fv("teslimSekli", D.teslimSekli),
                          teslimSuresi: fv("teslimSuresi", D.teslimSuresi),
                          not: p.type === "proforma" ? p.not : fv("not", D.notTeklif),
                          ek: fv("ek", D.ek),
                          teklifGecerlilik: p.type === "teklif" ? fv("teklifGecerlilik", D.teklifGecerlilik) : "",
                          teslimYeri: p.type === "proforma" ? fv("teslimYeri", D.teslimYeri) : p.teslimYeri,
                        }));
                      }} style={inputStyle}>
                        <option value="TR">Türkçe (TR)</option>
                        <option value="EN">English (EN)</option>
                      </select>
                    </Field></div>
                  );
                  if (key === "currency") return (
                    <div key={key}><Field label="Para Birimi">
                      <select value={form.currency} onChange={e => {
                        const cur = e.target.value;
                        setForm(p => ({ ...p, currency: cur }));
                        fetchAndSetRate(cur);
                      }} style={inputStyle}>
                        {CURRENCIES.map(c => <option key={c} value={c}>{c} — {CUR_LABEL[c]}</option>)}
                      </select>
                    </Field></div>
                  );
                  if (key === "kdvOrani") return <div key={key}><Field label="KDV Oranı (%)"><input {...f("kdvOrani")} type="number" min="0" max="100" style={inputStyle} /></Field></div>;
                  if (key === "gtipNo") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "belge", "gtipNo", "GTIP No")}><input {...f("gtipNo")} style={inputStyle} placeholder="8438 50 00 00 00" /></Field></div>;
                  if (key === "modelYiliDegeri") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "belge", "modelYiliDegeri", "Model Yılı")}><input {...f("modelYiliDegeri")} style={inputStyle} placeholder={`${new Date().getFullYear()} — Yeni ve Kullanılmamıştır`} /></Field></div>;
                  if (key === "kur") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "belge", "kur", "Kur (Bugün)")}><input value={form.kur ?? ""} onChange={e => applyManualKur(e.target.value)} style={inputStyle} placeholder="1 EUR = 38,50 TL" /></Field></div>;
                  if (key === "teslimYeri") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "belge", "teslimYeri", "Teslim Yeri / Gümrük Notu")}><textarea {...f("teslimYeri")} style={taStyle} /></Field></div>;
                  if (key === "not") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "belge", "not", "Not (Proforma)")}><textarea {...f("not")} style={taStyle} /></Field></div>;
                  if (key === "ek") return <div key={key} style={ws}><Field label={getFieldLabel(form.type, "belge", "ek", "Ek Bilgi")}><textarea {...f("ek")} style={taStyle} /></Field></div>;
                  return null;
                })}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Satırlar */}
      <div style={{ background: "var(--surface, #ffffff)", borderRadius: 12, border: "1px solid var(--n200, #e2e8f0)", padding: 18, marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .6 }}>Ürün / Hizmet Satırları</div>
          <Btn small onClick={addRow}><Icon name="plus" size={12} /> Satır Ekle</Btn>
        </div>

        {(form.satirlar || []).length === 0 ? (
          <div style={{ padding: "20px 0", textAlign: "center", color: "var(--n400, #94a3b8)", fontSize: 13 }}>Henüz satır eklenmedi. "Satır Ekle" butonunu kullanın.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "var(--n100, #f8fafc)" }}>
                  <th style={{ padding: "6px 8px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", width: 170 }}>Ürün Seç</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", width: 90 }}>KOD</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", width: 150 }}>Ürün Adı</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", minWidth: 180 }}>Tanım</th>
                  <th style={{ padding: "6px 8px", textAlign: "center", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", width: 60 }}>Miktar</th>
                  <th style={{ padding: "6px 8px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", width: 130 }}>Birim Fiyat</th>
                  {showTL && <th style={{ padding: "6px 8px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", width: 120 }}>TL Karşılığı</th>}
                  <th style={{ width: 32 }} />
                </tr>
              </thead>
              <tbody>
                {form.satirlar.map((row) => {
                  const makinaItem = row.subItems?.find(i => i.type === "makina");
                  const kalipItem  = row.subItems?.find(i => i.type === "kalip");
                  const parcaItem  = row.subItems?.find(i => i.type === "parca");
                  const hasModel = !!row.selectedModel;
                  // Fatura formundaki iki aşamalı seçim: önce tür, sonra o türün listesi.
                  // pickTip olmayan eski satırlarda tür, mevcut seçimden/elle girilmiş içerikten çıkarılır.
                  const doluMu = (it) => !!(it && (it.kod || it.makinaAdi || it.tanim || parseMoney(it.birimFiyat) > 0));
                  const tip = row.pickTip !== undefined ? row.pickTip
                    : (hasModel || doluMu(makinaItem)) ? "makina"
                    : (row.selectedKalip || kalipItem) ? "kalip"
                    : (row.selectedPart || parcaItem) ? "parca" : "";
                  // Fatura formundaki gibi her satır tek ürün taşır: yeni ürün "Satır Ekle" ile ayrı satırda eklenir.
                  // Kalıp/parça alt yuvaları yalnızca eski kayıtlardan gelen gruplu satırlarda (alt öğe zaten doluysa) gösterilir.
                  const slots = tip === "makina" ? [
                    { type: "makina", item: makinaItem },
                    ...(kalipItem ? [{ type: "kalip", item: kalipItem }] : []),
                    ...(parcaItem ? [{ type: "parca", item: parcaItem }] : []),
                  ] : tip === "kalip" ? [
                    { type: "kalip", item: kalipItem },
                    ...(parcaItem ? [{ type: "parca", item: parcaItem }] : []),
                  ] : tip === "parca" ? [{ type: "parca", item: parcaItem }] : [];
                  const visibleSlots = slots;
                  const totalSpan = Math.max(visibleSlots.length, 1);
                  // Spec 0126 R3, R3/3 (Karar 26): seçili ad, "Seç" düğmesi ve yalnız seçiliyken kaldır düğmesi.
                  const secimHucresi = (tur, ad, secili) => (
                    <div data-testid={`secim-${tur}`}>
                      {ad && <div data-testid={`secili-${tur}`} style={{ fontSize: 12, fontWeight: 600, color: "var(--n800, #1e293b)", overflowWrap: "anywhere", marginBottom: 4 }}>{ad}</div>}
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <Btn small variant="ghost" aria-label={tur === "kalip" ? "Kalıp seç" : "Parça seç"} onClick={() => setSecim({ rowId: row.rowId, tur })}>Seç</Btn>
                        {secili && (
                          <Btn small variant="ghost" aria-label={tur === "kalip" ? "Kalıp seçimini kaldır" : "Parça seçimini kaldır"}
                            title={tur === "kalip" ? "Kalıp seçimini kaldır" : "Parça seçimini kaldır"}
                            onClick={() => (tur === "kalip" ? pickKalip(row.rowId, "") : pickPart(row.rowId, ""))}><Icon name="close" size={11} /></Btn>
                        )}
                      </div>
                    </div>
                  );
                  const turSelect = (
                    <select value={tip} onChange={e => pickTur(row.rowId, e.target.value)} style={{ ...inputStyle, fontSize: 12 }}>
                      <option value="">— Tür Seç —</option>
                      <option value="makina">Makina</option>
                      {kalipDefs.length > 0 && <option value="kalip">Kalıp</option>}
                      {parts.length > 0 && <option value="parca">Yedek Parça</option>}
                    </select>
                  );

                  const renderDataCells = (item) => item ? (
                    <>
                      <td style={{ padding: "6px 8px" }}>
                        <input value={item.kod} onChange={e => updateSubItem(row.rowId, item.id, "kod", e.target.value)}
                          placeholder="KOD" style={{ ...inputStyle, fontSize: 12 }} />
                      </td>
                      <td style={{ padding: "6px 8px" }}>
                        <input value={item.makinaAdi} onChange={e => updateSubItem(row.rowId, item.id, "makinaAdi", e.target.value)}
                          placeholder="Ürün Adı" style={{ ...inputStyle, fontSize: 12 }} />
                      </td>
                      <td style={{ padding: "6px 8px" }}>
                        <textarea value={item.tanim} onChange={e => updateSubItem(row.rowId, item.id, "tanim", e.target.value)}
                          style={{ ...taStyle, minHeight: item.type === "makina" ? 72 : 40, fontSize: 12 }} />
                      </td>
                      <td style={{ padding: "6px 8px", textAlign: "center" }}>
                        <input type="number" min="1" value={item.miktar} onChange={e => updateSubItem(row.rowId, item.id, "miktar", e.target.value)}
                          style={{ ...inputStyle, textAlign: "center", width: 56 }} />
                      </td>
                      <td style={{ padding: "6px 8px" }}>
                        <input value={item.birimFiyat}
                          onChange={e => {
                            const raw = e.target.value;
                            if (raw === "" || raw.endsWith(",") || /,\d$/.test(raw)) { updateSubItem(row.rowId, item.id, "birimFiyat", raw); return; }
                            const num = parseMoney(raw);
                            if (num <= 0 && raw.trim() !== "0") { updateSubItem(row.rowId, item.id, "birimFiyat", raw); return; }
                            const [int, dec] = num.toFixed(2).split(".");
                            const intFmt = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
                            const formatted = dec === "00" ? intFmt : `${intFmt},${dec.replace(/0+$/, "")}`;
                            const tl = calcTL(formatted, form.kurRate);
                            setForm(p => ({ ...p, satirlar: p.satirlar.map(r => r.rowId !== row.rowId ? r : { ...r, subItems: r.subItems.map(si => si.id !== item.id ? si : { ...si, birimFiyat: formatted, tlKarsiligi: tl }) }) }));
                          }}
                          placeholder="0" style={inputStyle} />
                      </td>
                      {showTL && (
                        <td style={{ padding: "6px 8px" }}>
                          <input value={item.tlKarsiligi} onChange={e => updateSubItem(row.rowId, item.id, "tlKarsiligi", e.target.value)}
                            placeholder={form.kurRate ? "Hesaplanıyor..." : "TL karşılığı"}
                            style={{ ...inputStyle, fontSize: 12, background: item.tlKarsiligi ? "var(--grnBg, #f0fdf4)" : "var(--n100, #f8fafc)" }} />
                        </td>
                      )}
                    </>
                  ) : (
                    <td colSpan={showTL ? 5 : 4} style={{ padding: "8px", color: "var(--n300, #cbd5e1)", fontSize: 11 }}>— seçilmedi —</td>
                  );

                  if (visibleSlots.length === 0) return (
                    <tr key={row.rowId} style={{ borderBottom: "1px solid var(--n200, #e2e8f0)", verticalAlign: "middle" }}>
                      <td style={{ padding: "6px 8px", verticalAlign: "middle", borderRight: "1px solid var(--n150, #f1f5f9)" }}>{turSelect}</td>
                      <td colSpan={showTL ? 6 : 5} style={{ padding: "8px", color: "var(--n300, #cbd5e1)", fontSize: 11 }}>— önce tür seçin —</td>
                      <td style={{ padding: "6px 8px", verticalAlign: "top" }}>
                        <Btn small variant="danger" onClick={() => removeRow(row.rowId)}><Icon name="trash" size={11} /></Btn>
                      </td>
                    </tr>
                  );

                  return visibleSlots.map(({ type, item }, idx) => (
                    <tr key={`${row.rowId}-${type}`} style={{ borderBottom: idx === totalSpan - 1 ? "1px solid var(--n200, #e2e8f0)" : "1px dashed var(--n150, #f1f5f9)", verticalAlign: "middle" }}>
                      <td style={{ padding: "6px 8px", verticalAlign: "middle", borderRight: "1px solid var(--n150, #f1f5f9)" }}>
                        {idx === 0 && <div style={{ marginBottom: 4 }}>{turSelect}</div>}
                        {type === "makina" && (
                          <select value={row.selectedModel || ""} onChange={e => pickModel(row.rowId, e.target.value)}
                            style={{ ...inputStyle, fontSize: 12 }}>
                            <option value="">— Model Seç —</option>
                            {allModels.map(m => <option key={m.model} value={m.model}>{m.model}</option>)}
                          </select>
                        )}
                        {/* Spec 0126 R1, R3/2: seçim pencereyle (satır içi arama kutusunun paneli bu kapta kırpılıyordu, R1/2);
                            ad satırın kendi verisinden, tanımlarda olmayan eski kalıp adı da görünür. */}
                        {type === "kalip" && secimHucresi("kalip", row.selectedKalip || "", !!row.selectedKalip)}
                        {type === "kalip" && form.type === "teklif" && (() => {
                          // Spec 0006 R3/R4 (plan E1): makinayla verilen standart kalıp mı, ayrı satılan Extra Kalıp mı.
                          const belgedeMakinaVar = (form.satirlar || []).some(r => r.selectedModel && (r.subItems || []).some(i => i.type === "makina"));
                          const zorunlu = (row.subItems || []).some(i => i.type === "makina");
                          return (
                            <select aria-label="Kalıp rolü" value={kalipRolu(row, belgedeMakinaVar)} disabled={zorunlu}
                              onChange={e => { const v = e.target.value; setForm(p => ({ ...p, satirlar: p.satirlar.map(r => (r.rowId === row.rowId ? { ...r, kalipRolu: v } : r)) })); }}
                              style={{ ...inputStyle, fontSize: 11.5, marginTop: 4 }}>
                              <option value="makinayla">Makinayla verilir</option>
                              <option value="extra">Extra Kalıp (ayrı satış)</option>
                            </select>
                          );
                        })()}
                        {type === "parca" && (() => {
                          // Spec 0126 R3/2 (Karar 25): katalogda varsa Türkçe ad, yoksa alt kalemin kayıtlı adı; R6, R6/2, R6/3:
                          // set ise içerik satırı aynı hücrede (yeni <tr> yok), set katalogda yoksa çizilmez.
                          const secili = row.selectedPart ? parts.find(p => String(p.id) === String(row.selectedPart)) : null;
                          const ad = row.selectedPart ? (secili?.ad || item?.makinaAdi || PARCA_YER_TUTUCU) : "";
                          return (
                            <>
                              {secimHucresi("parca", ad, !!row.selectedPart)}
                              {secili && <SetIcerikSatiri part={secili} parts={parts} />}
                            </>
                          );
                        })()}
                      </td>
                      {renderDataCells(item)}
                      {idx === 0 && (
                        <td rowSpan={totalSpan} style={{ padding: "6px 8px", verticalAlign: "top" }}>
                          <Btn small variant="danger" onClick={() => removeRow(row.rowId)}><Icon name="trash" size={11} /></Btn>
                        </td>
                      )}
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Toplam özeti */}
        {(form.satirlar || []).length > 0 && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
            <div style={{ minWidth: 280, background: "var(--n100, #f8fafc)", borderRadius: 10, padding: 14, fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "var(--n500, #64748b)" }}>Toplam</span>
                <span style={{ fontWeight: 600 }}>{fmtMoney(totals.toplam, form.currency)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ color: "var(--n500, #64748b)" }}>İskonto</span>
                <input
                  value={(form.iskonto === "" || form.iskonto == null || form.iskonto === 0) ? "" : new Intl.NumberFormat("tr-TR").format(form.iskonto)}
                  onChange={e => { const raw = e.target.value.replace(/[^0-9]/g, ""); setForm(p => ({ ...p, iskonto: raw === "" ? "" : parseInt(raw, 10) })); }}
                  placeholder="0" inputMode="numeric"
                  style={{ ...inputStyle, width: 120, textAlign: "right", fontSize: 12, fontWeight: 400 }}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, paddingTop: 6, borderTop: "1px solid var(--n200, #e2e8f0)" }}>
                <span style={{ color: "var(--n500, #64748b)" }}>Ara Toplam</span>
                <span style={{ fontWeight: 600 }}>{fmtMoney(totals.araToplam, form.currency)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "var(--n500, #64748b)" }}>KDV %{form.kdvOrani}</span>
                <span style={{ fontWeight: 600 }}>{fmtMoney(totals.kdv, form.currency)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 14, paddingTop: 8, borderTop: "2px solid var(--n200, #e2e8f0)" }}>
                <span>Genel Toplam</span>
                <span style={{ color: "var(--brand, #e85d1a)" }}>{fmtMoney(totals.genelToplam, form.currency)}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Koşullar (Teklif için) */}
      {form.type === "teklif" && (
        <div style={{ background: "var(--surface, #ffffff)", borderRadius: 12, border: "1px solid var(--n200, #e2e8f0)", padding: 18, marginBottom: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .6, marginBottom: 14 }}>Teklif Koşulları (2. Sayfa)</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {getUnifiedOrder("teklif", "kosullar", ["odemeSekli","teslimSekli","teslimYeri","teslimSuresi","teslimTarihi","teklifGecerlilik","kur","not"]).map(key => {
              const cf = cfById("teklif", key);
              if (cf) return <div key={key}><CfInput cf={cf} dil={form.dil} value={getCfValue(cf.id)} onChange={v => setCfValue(cf.id, v)} inputStyle={inputStyle} /></div>;
              if (!canShow("teklif", "kosullar", key)) return null;
              const wide = key === "teslimYeri" || key === "not";
              const ws = wide ? { gridColumn: "1 / -1" } : {};
              if (key === "odemeSekli") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "odemeSekli", "Ödeme Şekli")}><input {...f("odemeSekli")} style={inputStyle} /></Field></div>;
              if (key === "teslimSekli") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "teslimSekli", "Teslim Şekli")}><input {...f("teslimSekli")} style={inputStyle} /></Field></div>;
              if (key === "teslimYeri") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "teslimYeri", "Teslim Yeri / Gümrük Notu")}><textarea {...f("teslimYeri")} style={taStyle} /></Field></div>;
              if (key === "teslimSuresi") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "teslimSuresi", "Teslim Süresi")}><input {...f("teslimSuresi")} style={inputStyle} /></Field></div>;
              if (key === "teslimTarihi") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "teslimTarihi", "Teslim Tarihi")}><DateInput {...f("teslimTarihi")} className="" style={inputStyle} /></Field></div>;
              if (key === "teklifGecerlilik") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "teklifGecerlilik", "Teklif Geçerlilik Süresi")}><input {...f("teklifGecerlilik")} style={inputStyle} /></Field></div>;
              if (key === "kur") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "kur", "Kur (Bugün)")}><input value={form.kur ?? ""} onChange={e => applyManualKur(e.target.value)} style={inputStyle} placeholder="1 EUR = 52,00 TL" /></Field></div>;
              if (key === "not") return <div key={key} style={ws}><Field label={getFieldLabel("teklif", "kosullar", "not", "Not")}><textarea {...f("not")} style={taStyle} /></Field></div>;
              return null;
            })}
          </div>
        </div>
      )}

      {/* Alt kaydet: yapışkan — uzun formda kaydırırken hep görünür, tek Kaydet */}
      <div className="form-footer-bar">
        <Btn variant="ghost" onClick={() => setForm(null)}>Vazgeç</Btn>
        <Btn onClick={save}><Icon name="check" size={14} /> Kaydet</Btn>
      </div>
      </>}
      </Modal>
      )}
      {/* Spec 0126 R1–R2/2: form penceresinin üstünde çizilir (DOM'da sonra gelir); tek bileşen, tür parametreyle. */}
      {form && secim && (secim.tur === "kalip" ? (
        <KalemSecPenceresi baslik="Kalıp Kataloğundan Seç" items={kalipDefs} getLabel={k => k.ad} getKey={k => k.id ?? k.ad}
          placeholder="Kalıp ara..." onPick={pencereSecimi} onClose={() => setSecim(null)} />
      ) : (
        <KalemSecPenceresi baslik="Parça Kataloğundan Seç" items={parts}
          getLabel={p => `${p.ad || ""}${setEtiketEki(p)}`} getKey={p => p.id} aramaDegerleri={parcaAramaDegerleri} getAlt={parcaAramaSatiri} /* spec 0160 R2, C8/2 */
          placeholder="Parça ara..." onPick={pencereSecimi} onClose={() => setSecim(null)} />
      ))}
    </div>
  );
};

// ── Varsayılan çeviriler — Ayarlar → Çeviriler'den override edilebilir ────────
