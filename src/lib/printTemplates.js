import LOGO from "../assets/logo.avif?inline";
import { sayi, st, gecenAyEki, altBaslik, gun, detayTablo, rozet, rozetSatiri, bolum, belgeAcilis } from "./raporSunumu";
import { today, todayTR, fmtTR, fmtCur, parseMoney, fmtKalipCapi, kalipText, stripAutoPrint, parcaAdi, parcaGruplari, numberToWordsEN, disServisMi, islemFirmaGoster, satisFirmaGoster, satisKdvBolumu, UCRETSIZ_IBARESI, fabrikaSatisiMi } from "./utils";
import { firmaKimligi, unvanliFirma, donemSonuGunu } from "./firmaKimligi";
import { RAPOR_FATURALANAN, RAPOR_TESLIM } from "./faturaTarihi"; // spec 0184 R18
import { COUNTRY_EN } from "./constants";
import { tamirListesi, tamirEtiketIcerigi, sevkTarihi, sevkTeslimSekli, kalipListesiMetni, kalipDonusuParcalari, kalipDonusuMetni } from "./kalipTamiri";
import { IHRAC_RAPOR_BASLIK, IHRAC_RAPOR_SATIRLARI, IHRAC_RAPOR_DIPNOTU, IHRAC_KDV_OZETI_DIPNOTU, ihracRaporAdet,
  IHRAC_DETAY_BASLIK, IHRAC_DETAY_SUTUNLARI, TEVKIFAT_DETAY_BASLIK, TEVKIFAT_DETAY_SUTUNLARI } from "./ihracKayitli";
import { ISTISNA_RAPOR_BASLIK, ISTISNA_RAPOR_MATRAH, ISTISNA_RAPOR_DIPNOTU, ISTISNA_KDV_OZETI_DIPNOTU, istisnaRaporAdet, istisnaNumarasizMetni,
  ISTISNA_DETAY_BASLIK, ISTISNA_DETAY_SUTUNLARI } from "./kdvIstisnasi";

// TIRNAK da kaçırılır: bu değerler yalnız metin düğümlerinde değil, HTML ÖZNİTELİĞİ içinde
// de kullanılıyor (ör. alt="${esc(...)}"). Tırnak kaçmazsa öznitelikten çıkılıp olay
// işleyicisi eklenebiliyordu. Metin düğümünde &quot; zaten " olarak görünür, kayıp yok.
const esc = (s) => String(s ?? "—").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
// Teklif/fatura şablonları kullanıcı alanlarını onlarca noktada enterpole ediyor; alan alan
// esc() çağırmak unutulmaya açık (ve unutulmuştu). Bu yüzden bu şablonlara giren veri
// nesneleri giriş noktasında DERİN kaçıştan geçirilir: tüm metin alanları HTML-güvenli
// olur, boş/sayı/null alanlar dokunulmadan kalır (falsy kontrolleri bozulmaz).
/** Kaşe resmi src="..." içine doğrudan giriyor ve ayrı parametre olduğu için şablonun
 *  derin kaçış süpürmesinin dışında kalıyor. Yalnız resim data-URL'i kabul edilir: başka
 *  her şey (javascript:, tırnak içeren değer) düşürülür. Kaşe kullanıcı tarafından
 *  Ayarlar'dan yükleniyor, yani "settings" yazma izni olan biri buraya değer koyabiliyor. */
export const guvenliKase = (v) => (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(String(v || "")) ? String(v) : "");

const escStr = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const escDeep = (v) => {
  if (typeof v === "string") return escStr(v);
  if (Array.isArray(v)) return v.map(escDeep);
  if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = escDeep(v[k]); return o; }
  return v;
};
const latinize = (s) => (s || "").replace(/İ/g, "I").replace(/ı/g, "i").replace(/Ş/g, "S").replace(/ş/g, "s").replace(/Ğ/g, "G").replace(/ğ/g, "g").replace(/Ç/g, "C").replace(/ç/g, "c");

// Servis tipi ve tamir yeri çevirisi için sabit eşlemeler
const TYPE_KEY_MAP = {
  "İlk Çalıştırma": "typeIlkCalistirma",
  "Garanti İçi": "typeGarantiIci",
  "Garanti Dışı": "typeGarantiDisi",
  "Periyodik Bakım": "typePeriyodikBakim",
};
const PLACE_KEY_MAP = {
  "Yerinde Onarım": "placeYerindeOnarim",
  "Fabrikada Onarım": "placeFabrikadaOnarim",
  "Kargo": "placeKargo",
  "Fabrika Teslim": "placeFabrikaTeslim",
};
const transType = (L, t) => (TYPE_KEY_MAP[t] && L[TYPE_KEY_MAP[t]]) ? L[TYPE_KEY_MAP[t]] : (t || "—");
const transPlace = (L, p) => (PLACE_KEY_MAP[p] && L[PLACE_KEY_MAP[p]]) ? L[PLACE_KEY_MAP[p]] : (p || "—");
const parcaAdiEN = (p) => typeof p === "string" ? p : (p?.adEN || p?.ad || "");
const kalipTextEN = (c) => {
  if (Array.isArray(c?.kaliplar) && c.kaliplar.length)
    return c.kaliplar.map(k => [k.olcu, k.adEN || k.ad].filter(Boolean).join(" - ")).filter(Boolean).join(" · ");
  return c?.kalip || "—";
};

// ── Varsayılan çeviriler — Servis Formu ──────────────────────────────────────
// Evrak başlığında logo altındaki firma bilgi bloğu (Ayarlar > Firma Bilgileri'nden gelir):
// firma adı (kalın), adres, "Şehir, Ülke", telefon · e-posta. Alanlar çağıran tarafından
// escape edilmiş olmalı (escDeep) — burada tekrar escape edilmez.
// Spec 0166 Karar 32: unvan çağıranda belgenin tarihiyle çözülür (firmaKimligi) ve `unvan` anahtarıyla gelir.
const firmaBlok = (f, nameSize = 13, textSize = 9) => {
  if (!f) return "";
  const ad = f.unvan || "";
  const adres = f.adres || f.address || "";
  const loc = [f.city, f.country].filter(Boolean).join(", ");
  const iletisim = [f.phone, f.email].filter(Boolean).join("  ·  ");
  return [
    ad ? `<div style="font-size:${nameSize}px;font-weight:800;color:#1a1a1a;margin-top:4px;line-height:1.4;">${ad}</div>` : "",
    adres ? `<div style="font-size:${textSize}px;color:#555;margin-top:2px;line-height:1.5;">${adres}</div>` : "",
    loc ? `<div style="font-size:${textSize}px;color:#555;">${loc}</div>` : "",
    iletisim ? `<div style="font-size:${textSize}px;color:#555;">${iletisim}</div>` : "",
    f.web ? `<div style="font-size:${textSize}px;color:#555;">${f.web}</div>` : "",
  ].join("");
};

export const DEFAULT_SERVIS_TRANSLATIONS = {
  TR: {
    title: "Servis Formu",
    formNoLabel: "Form No: №",
    raporTarihiLabel: "Rapor Tarihi:",
    firmaAdiLabel: "Firma Adı",
    telefonLabel: "Telefon",
    adresLabel: "Adres",
    makinaModeliLabel: "Makina Modeli",
    seriNoLabel: "Seri Numarası",
    servisTuruLabel: "Servis Türü",
    yapilanIslemLabel: "Yapılan İşlem",
    girisLabel: "Servise Giriş Tarihi",
    teknisyenLabel: "Teknisyen",
    atolyeKaliplariLabel: "Servis Gören Kalıplar", // spec 0115 R35/2: yalnız kalıp varken basılır; spec 0117 R21: yeni ad, anahtar aynı; 2026-10-30: öteki satırlar gibi büyük harfsiz
    kalipDonusuLabel: "Kalıbın Dönüşü", // spec 0127 R1/4: yalnız kalıp listesi dolu ve bir sevk alanı yazılıyken basılır
    servisUcretiLabel: "Servis Ücreti",
    parcaUcretiLabel: "Parça Ücreti",
    toplamLabel: "Toplam",
    kdvDahilLabel: "KDV dahil",
    // Spec 0079 R28: tevkifatlı serviste üç satır (yalnız tevkifatlı kayıtta basılır).
    toplamKdvLabel: "Faturadaki Toplam KDV",
    tevkifatLabel: "KDV Tevkifatı (alıcı beyan eder)",
    tahsilEdilecekKdvLabel: "Tahsil Edilecek KDV",
    disServisLabel: "İşlemi Yapan Firma (Anlaşmasız)",
    yetkiliLabel: "Yetkili Kişi",
    firmaTelLabel: "Firma Telefonu",
    firmaAdresLabel: "Firma Adresi",
    yapilanIslerBaslik: "YAPILAN İŞLER / PARÇA DEĞİŞİMLERİ",
    degisenParcalarBaslik: "DEĞİŞEN PARÇALAR",
    musteriTalimatiBaslik: "MÜŞTERİ TALİMATI / AÇIKLAMA",
    fabrikaNotuBaslik: "FABRİKA NOTU",
    servisResimleriBaslik: "SERVİS RESİMLERİ",
    teslimEden: "TESLİM EDEN",
    teslimAlan: "TESLİM ALAN",
    imzaEden: "Ad Soyad / İmza",
    imzaAlan: "Ad Soyad / İmza / Kaşe",
    sart1: "Yukarıda adı ve miktarı belirtilen parçaları tam olarak teslim aldım. Yapılan hizmeti kabul ediyorum.",
    sart2: "Tamir süresi 10 (on) iş gününü geçmez.",
    sart3: "Yere düşen malzemeler garanti kapsamı dışındadır.",
    sart4: "Teslim tarihinden itibaren 20 iş günü içerisinde alınmayan ürünlerden servisimiz sorumlu değildir.",
    typeIlkCalistirma: "İlk Çalıştırma",
    typeGarantiIci: "Garanti İçi",
    typeGarantiDisi: "Garanti Dışı",
    typePeriyodikBakim: "Periyodik Bakım",
    placeYerindeOnarim: "Yerinde Onarım",
    placeFabrikadaOnarim: "Fabrikada Onarım",
    placeKargo: "Kargo",
    placeFabrikaTeslim: "Fabrika Teslim",
  },
  EN: {
    title: "Service Form",
    formNoLabel: "Form No: №",
    raporTarihiLabel: "Report Date:",
    firmaAdiLabel: "Company Name",
    telefonLabel: "Phone",
    adresLabel: "Address",
    makinaModeliLabel: "Machine Model",
    seriNoLabel: "Serial Number",
    servisTuruLabel: "Service Type",
    yapilanIslemLabel: "Work Performed",
    girisLabel: "Service Entry Date",
    teknisyenLabel: "Technician",
    atolyeKaliplariLabel: "Serviced Molds",
    kalipDonusuLabel: "Mold Return",
    servisUcretiLabel: "Service Fee",
    parcaUcretiLabel: "Parts Fee",
    toplamLabel: "Total",
    kdvDahilLabel: "VAT included",
    toplamKdvLabel: "Total VAT on Invoice",
    tevkifatLabel: "VAT Withholding (declared by buyer)",
    tahsilEdilecekKdvLabel: "VAT to be Collected",
    disServisLabel: "Service Firm (Non-contracted)",
    yetkiliLabel: "Contact Person",
    firmaTelLabel: "Firm Phone",
    firmaAdresLabel: "Firm Address",
    yapilanIslerBaslik: "WORK PERFORMED / PARTS REPLACED",
    degisenParcalarBaslik: "REPLACED PARTS",
    musteriTalimatiBaslik: "CUSTOMER INSTRUCTIONS / NOTES",
    fabrikaNotuBaslik: "FACTORY NOTE",
    servisResimleriBaslik: "SERVICE PHOTOS",
    teslimEden: "DELIVERED BY",
    teslimAlan: "RECEIVED BY",
    imzaEden: "Name Surname / Signature",
    imzaAlan: "Name Surname / Signature / Stamp",
    sart1: "I have received all parts listed above in full. I accept the service performed.",
    sart2: "Repair time shall not exceed 10 (ten) business days.",
    sart3: "Items dropped on the floor are not covered under warranty.",
    sart4: "We are not responsible for uncollected products after 20 business days from the delivery date.",
    typeIlkCalistirma: "First Start-Up",
    typeGarantiIci: "Under Warranty",
    typeGarantiDisi: "Out of Warranty",
    typePeriyodikBakim: "Periodic Maintenance",
    placeYerindeOnarim: "On-Site Repair",
    placeFabrikadaOnarim: "Factory Repair",
    placeKargo: "Cargo / Shipping",
    placeFabrikaTeslim: "Factory Delivery",
  },
};

// ── Varsayılan çeviriler — Makina Geçmiş Raporu ──────────────────────────────
export const DEFAULT_MAKINA_TRANSLATIONS = {
  TR: {
    subBaslik: "Makina Servis ve Yedek Parça Geçmişi Raporu",
    raporTarihiLabel: "Rapor Tarihi:",
    satinAlanLabel: "Satın Alan",
    satisYapanLabel: "Satış Yapan",
    adresLabel: "Adres",
    makinaModeliLabel: "Makina Modeli",
    seriNoLabel: "Seri Numarası",
    kalipCapiLabel: "Makina Kalıp Çapı",
    kaliplarLabel: "Kalıplar",
    bantlarLabel: "Bant",
    garantiBaslangicLabel: "Satış / Garanti Başlangıç",
    garantiBitisLabel: "Garanti Bitiş",
    notLabel: "Not",
    garantiDevam: "Garanti devam ediyor",
    garantiBitti: "Garanti süresi dolmuş",
    sahiplikBaslik: "SAHİPLİK GEÇMİŞİ (2. El Devir)",
    thSira: "Sıra",
    thSahip: "Sahip",
    thKonum: "Konum",
    thSatisYapan: "Satış Yapan",
    thDevirTarihi: "Devir Tarihi",
    mevcutLabel: "Mevcut",
    servisBaslik: "SERVİS VE YEDEK PARÇA GEÇMİŞİ",
    kayitSuffix: "kayıt",
    thTarih: "Tarih",
    thTur: "Tür",
    thYapilanIslem: "Yapılan İşlem",
    thTeknisyen: "Teknisyen",
    thAciklama: "Açıklama",
    servisYok: "Servis kaydı bulunmuyor.",
    degisenParcalarLabel: "Değişen parçalar:",
    disServisLabel: "İşlemi yapan firma (anlaşmasız)",
    kalipBaslik: "EXTRA KALIPLAR",
    thKalip: "Kalıp",
    yedekParcaBaslik: "SATILAN YEDEK PARÇALAR",
    thParca: "Parça",
    thMiktar: "Miktar",
    thKaynak: "Kaynak",
    kaynakBayi: "Bayi üzerinden",
    kaynakDogrudan: "Doğrudan",
    typeIlkCalistirma: "İlk Çalıştırma",
    typeGarantiIci: "Garanti İçi",
    typeGarantiDisi: "Garanti Dışı",
    typePeriyodikBakim: "Periyodik Bakım",
    placeYerindeOnarim: "Yerinde Onarım",
    placeFabrikadaOnarim: "Fabrikada Onarım",
    placeKargo: "Kargo",
    placeFabrikaTeslim: "Fabrika Teslim",
  },
  EN: {
    subBaslik: "Machine Service and Spare Parts History Report",
    raporTarihiLabel: "Report Date:",
    satinAlanLabel: "Purchased By",
    satisYapanLabel: "Sold By",
    adresLabel: "Address",
    makinaModeliLabel: "Machine Model",
    seriNoLabel: "Serial Number",
    kalipCapiLabel: "Machine Mold Diameter",
    kaliplarLabel: "Molds",
    bantlarLabel: "Band",
    garantiBaslangicLabel: "Sale / Warranty Start",
    garantiBitisLabel: "Warranty End",
    notLabel: "Note",
    garantiDevam: "Warranty active",
    garantiBitti: "Warranty expired",
    sahiplikBaslik: "OWNERSHIP HISTORY (2nd Hand Transfer)",
    thSira: "No.",
    thSahip: "Owner",
    thKonum: "Location",
    thSatisYapan: "Sold By",
    thDevirTarihi: "Transfer Date",
    mevcutLabel: "Current",
    servisBaslik: "SERVICE AND SPARE PARTS HISTORY",
    kayitSuffix: "records",
    thTarih: "Date",
    thTur: "Type",
    thYapilanIslem: "Work Performed",
    thTeknisyen: "Technician",
    thAciklama: "Description",
    servisYok: "No service records found.",
    degisenParcalarLabel: "Replaced parts:",
    disServisLabel: "Service firm (non-contracted)",
    kalipBaslik: "EXTRA MOLDS",
    thKalip: "Mold",
    yedekParcaBaslik: "SPARE PARTS SOLD",
    thParca: "Part",
    thMiktar: "Quantity",
    thKaynak: "Source",
    kaynakBayi: "Via dealer",
    kaynakDogrudan: "Direct",
    typeIlkCalistirma: "First Start-Up",
    typeGarantiIci: "Under Warranty",
    typeGarantiDisi: "Out of Warranty",
    typePeriyodikBakim: "Periodic Maintenance",
    placeYerindeOnarim: "On-Site Repair",
    placeFabrikadaOnarim: "Factory Repair",
    placeKargo: "Cargo / Shipping",
    placeFabrikaTeslim: "Factory Delivery",
  },
};

// HTML üretimi (Yazdır ve E-posta eki/PDF için paylaşılan mantık) — tek bir servis kaydının "Servis Formu"
// forEmail: true ise "Teslim Eden"/"Teslim Alan" imza alanları çıkarılır
// translations: { _lang: "TR"|"EN", TR: {...overrides}, EN: {...overrides} }
export function buildServiceFormHtml(sv, customers, kdvRates, { forEmail = false, translations = {}, kaseResmi = "", factory = null, resimler = [] } = {}) {
  const lang = translations?._lang || "TR";
  const L = { ...DEFAULT_SERVIS_TRANSLATIONS[lang] || DEFAULT_SERVIS_TRANSLATIONS.TR, ...(translations?.[lang] || {}) };

  const cust = customers.find(c => c.id === sv.customerId) || {};
  const adres = [cust.adres, lang === "EN" ? latinize(cust.city) : cust.city, lang === "EN" ? (COUNTRY_EN[cust.country] || cust.country) : cust.country].filter(Boolean).join(", ") || "—";
  const servisUcretiVar = (sv.type === "Garanti Dışı" || sv.type === "Periyodik Bakım") && parseMoney(sv.servisUcreti) > 0;
  const parcaUcretiVar = !sv.parcaUcretsizMi && parseMoney(sv.parcaUcreti) > 0;
  const ucret = servisUcretiVar ? fmtCur(sv.servisUcreti, sv.currency) : "—";
  const parcaUcret = parcaUcretiVar ? fmtCur(sv.parcaUcreti, sv.parcaCurrency) : "—";
  const sameCurrency = (sv.currency || "TRY") === (sv.parcaCurrency || sv.currency || "TRY");
  let toplam = null, tevkifatSatirlari = [];
  // Spec 0079 R28: tevkifatlı serviste toplam KDV, tevkifat ve tahsil edilecek KDV ayrı satırlarda; tevkifatsızda çıktı aynı.
  const tevkifatSatirlariKur = (b, cur) => (b.tevkifatli ? [[L.toplamKdvLabel, fmtCur(b.toplamKdv, cur)],
    [`${L.tevkifatLabel} ${b.pay}/${b.payda}`, fmtCur(b.tevkifat, cur)], [L.tahsilEdilecekKdvLabel, fmtCur(b.bizKdv, cur)]] : []);
  if (servisUcretiVar && parcaUcretiVar) {
    if (sameCurrency) {
      const toplamTutar = parseMoney(sv.servisUcreti) + parseMoney(sv.parcaUcreti);
      const b = satisKdvBolumu(sv.faturaTipi, toplamTutar, sv.date, kdvRates, sv);
      const kdv = b.bizKdv;
      tevkifatSatirlari = tevkifatSatirlariKur(b, sv.currency);
      toplam = fmtCur(toplamTutar, sv.currency) + (kdv > 0 ? ` (${L.kdvDahilLabel}: ${fmtCur(toplamTutar + kdv, sv.currency)})` : "");
    } else {
      toplam = `${fmtCur(sv.servisUcreti, sv.currency)} + ${fmtCur(sv.parcaUcreti, sv.parcaCurrency)}`;
    }
  } else if (servisUcretiVar || parcaUcretiVar) {
    const toplamTutar = servisUcretiVar ? parseMoney(sv.servisUcreti) : parseMoney(sv.parcaUcreti);
    const cur = servisUcretiVar ? sv.currency : sv.parcaCurrency;
    const b = satisKdvBolumu(sv.faturaTipi, toplamTutar, sv.date, kdvRates, sv);
    const kdv = b.bizKdv;
    tevkifatSatirlari = tevkifatSatirlariKur(b, cur);
    toplam = kdv > 0 ? `${fmtCur(toplamTutar, cur)} (${L.kdvDahilLabel}: ${fmtCur(toplamTutar + kdv, cur)})` : null;
  }

  const infoRows = [
    [L.firmaAdiLabel, cust.name],
    [L.telefonLabel, cust.phone],
    [L.adresLabel, adres],
    [L.makinaModeliLabel, cust.model],
    [L.seriNoLabel, cust.serialNo],
    [L.servisTuruLabel, transType(L, sv.type)],
    [L.yapilanIslemLabel, transPlace(L, sv.repairPlace)],
    [L.girisLabel, fmtTR(sv.date)],
    [L.teknisyenLabel, sv.tech],
    // Spec 0115 R35, R35/2: atölyeye alınan kalıplar (yalnız liste doluyken)
    ...(tamirListesi(sv).length ? [[L.atolyeKaliplariLabel, kalipListesiMetni(sv)]] : []),
    // Spec 0127 R1–R2, R4/2: kalıbın dönüşü kalıp satırının hemen altında; kapı saklı alanlarda (yardımcı null döner).
    // Teslim şekli onarım yeri sözlüğüyle burada çevrilir, yardımcıya çözülmüş metin geçer.
    ...(kalipDonusuParcalari(sv) ? [[L.kalipDonusuLabel, kalipDonusuMetni(sv, transPlace(L, sevkTeslimSekli(sv)))]] : []),
    // Anlaşmasız dış servis: işlemi yapan firmanın bilgileri (yalnız bu servise kayıtlı)
    ...(disServisMi(sv) ? [
      [L.disServisLabel, islemFirmaGoster(sv)],
      ...(sv.islemFirmaYetkili ? [[L.yetkiliLabel, sv.islemFirmaYetkili]] : []),
      ...(sv.islemFirmaTel ? [[L.firmaTelLabel, sv.islemFirmaTel]] : []),
      ...((sv.islemFirmaAdres || sv.islemFirmaSehir || sv.islemFirmaUlke) ? [[L.firmaAdresLabel, [lang === "EN" ? latinize(sv.islemFirmaAdres) : sv.islemFirmaAdres, [lang === "EN" ? latinize(sv.islemFirmaSehir) : sv.islemFirmaSehir, lang === "EN" ? (COUNTRY_EN[sv.islemFirmaUlke] || sv.islemFirmaUlke) : sv.islemFirmaUlke].filter(Boolean).join(", ")].filter(Boolean).join(" · ")]] : []),
    ] : []),
    [L.servisUcretiLabel, ucret],
    ...(sv.degisenParcalar?.length ? [[L.parcaUcretiLabel, parcaUcret]] : []),
    ...(toplam ? [[L.toplamLabel, toplam]] : []),
    ...tevkifatSatirlari,
  ].map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");

  const html = `<!DOCTYPE html>
<html lang="${lang.toLowerCase()}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob: 'unsafe-inline'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:;">
<title>${esc(L.title)} - ${esc(cust.name)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #000; padding: 20px; max-width: 800px; margin: 0 auto; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #000; padding-bottom: 8px; margin-bottom: 14px; }
  .header h1 { margin: 0; font-size: 18px; letter-spacing: 1px; }
  .header .sub { font-size: 11px; }
  .header .right { font-size: 10px; text-align: right; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; }
  th, td { border: 1px solid #000; padding: 4px 8px; text-align: left; }
  .info th { width: 180px; background: #eee; }
  h2 { font-size: 12px; margin: 0 0 6px; }
  .box-area { border: 1px solid #000; border-radius: 4px; min-height: 44px; padding: 8px; font-size: 10.5px; white-space: pre-wrap; line-height: 1.5; margin-bottom: 12px; }
  /* Servis resimleri: satırda 3 tane, aralarında boşluk; bölümün altı/üstü nefes alsın.
     Boy A4'ün beşte biri (297mm / 5). object-fit:contain, resim oranı bozulmasın diye. */
  .servis-resimler { display: flex; flex-wrap: wrap; gap: 6mm; margin: 6mm 0 10mm; }
  .sr-hucre { width: calc((100% - 12mm) / 3); }
  .sr-hucre img { display: block; width: 100%; height: 59.4mm; object-fit: contain; background: #f7f7f7; border: 1px solid #ccc; border-radius: 3px; }
  /* Bir resim satırı sayfa ortasından bölünmesin */
  .sr-hucre { break-inside: avoid; page-break-inside: avoid; }
  .terms { font-size: 9px; color: #444; line-height: 1.5; margin-top: 6px; border-top: 1px solid #ccc; padding-top: 8px; }
  .printbtn { display: block; margin: 0 auto 16px; padding: 8px 24px; background: #e85d1a; color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; }
  @media print { @page { margin: 10mm 12mm; size: A4; } .printbtn { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <img src="${LOGO}" alt="Altuntaş Makina" style="height:34px;display:block" />
      ${firmaBlok(factory ? escDeep(unvanliFirma(factory, firmaKimligi(factory, sv.date, "").evrakUnvani)) : null, 11, 8.5)}
      <div class="sub" style="margin-top:4px">${esc(L.title)}</div>
    </div>
    <div class="right">
      <div>${esc(L.formNoLabel)} ${esc(String(sv.id))}</div>
      <div>${esc(L.raporTarihiLabel)} ${todayTR()}</div>
    </div>
  </div>
  <table class="info"><tbody>${infoRows}</tbody></table>

  <h2>${esc(L.musteriTalimatiBaslik)}</h2>
  <div class="box-area">${esc(sv.musteriTalimati || "")}</div>

  ${sv.degisenParcalar?.length ? `
  <h2>${esc(L.degisenParcalarBaslik)}</h2>
  ${(() => {
    // Garanti İçi serviste parçalar garanti kapsamında değişir → fiyat yazılmaz.
    const garantiKapsaminda = sv.type === "Garanti İçi";
    const lines = parcaGruplari(sv.degisenParcalar).map(({ p, adet }) => {
      const ad = lang === "EN" ? parcaAdiEN(p) : parcaAdi(p);
      const fiyat = typeof p === "object" ? parseMoney(p.fiyat) : 0;
      const suffix = (typeof p === "object" && p.disTedarik) ? (lang === "EN" ? " [Ext. Supply]" : " [Dış Tedarik]") : "";
      const adetTxt = adet > 1 ? ` x${adet}` : "";
      return esc((fiyat > 0 && !garantiKapsaminda) ? `${ad}${suffix} (${fmtCur(fiyat, sv.parcaCurrency)})${adetTxt}` : `${ad}${suffix}${adetTxt}`);
    });
    const cellStyle = "border:none;padding:8px;vertical-align:top;font-size:10.5px;line-height:1.6;width:50%";
    if (lines.length <= 5) {
      return `<div class="box-area" style="min-height:auto;line-height:1.8">${lines.map(l => `<div>${l}</div>`).join("")}</div>`;
    }
    const mid = Math.ceil(lines.length / 2);
    return `<table style="width:100%;border-collapse:collapse;margin-bottom:24px;border:1px solid #000;border-radius:4px"><tr>
      <td style="${cellStyle};border-right:1px solid #ccc">${lines.slice(0, mid).map(l => `<div>${l}</div>`).join("")}</td>
      <td style="${cellStyle}">${lines.slice(mid).map(l => `<div>${l}</div>`).join("")}</td>
    </tr></table>`;
  })()}
  ` : ""}

  <h2>${esc(L.fabrikaNotuBaslik)}</h2>
  <div class="box-area">${esc(sv.fabrikaNotu || "")}</div>

  ${resimler.length ? `
  <h2>${esc(L.servisResimleriBaslik)}</h2>
  <div class="servis-resimler">
    ${resimler.map((r) => `<div class="sr-hucre"><img src="${r.dataUrl}" alt="${esc(r.ad || "")}"></div>`).join("")}
  </div>
  ` : ""}

  ${forEmail ? "" : `<table style="width:100%;border-collapse:collapse;margin-bottom:24px;border:none">
    <tr>
      <td style="border:none;width:50%;padding:0 16px 0 0;vertical-align:top">
        <div style="font-size:10.5px;font-weight:700;margin-bottom:30px">${esc(L.teslimEden)}</div>
        <div style="border-top:1px solid #000;padding-top:4px;font-size:9.5px;color:#444">${esc(L.imzaEden)}</div>
      </td>
      <td style="border:none;width:50%;padding:0 0 0 16px;vertical-align:top">
        <div style="font-size:10.5px;font-weight:700;margin-bottom:30px">${esc(L.teslimAlan)}</div>
        <div style="border-top:1px solid #000;padding-top:4px;font-size:9.5px;color:#444">${esc(L.imzaAlan)}</div>
      </td>
    </tr>
  </table>`}

  <div class="terms">
    1- ${esc(L.sart1)}<br>
    2- ${esc(L.sart2)}<br>
    3- ${esc(L.sart3)}<br>
    4- ${esc(L.sart4)}
  </div>
  ${kaseResmi ? `<div style="text-align:right;margin-top:20px;"><img src="${guvenliKase(kaseResmi)}" style="max-height:80px;max-width:150px;object-fit:contain;" alt="kaşe"></div>` : ""}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };</` + `script>
</body>
</html>`;

  return html;
}

// Yazdırma: tek bir servis kaydının "Servis Formu"nu üret
export function printServiceForm(sv, customers, kdvRates, translations = {}, kaseResmi = "", factory = null, resimler = []) {
  const cust = customers.find(c => c.id === sv.customerId) || {};
  const defaultName = `servis-formu-${(cust.serialNo || cust.name || "kayit").replace(/\s+/g, "-")}.pdf`;
  const htmlPrint = stripAutoPrint(buildServiceFormHtml(sv, customers, kdvRates, { translations, kaseResmi: "", factory, resimler }));
  const htmlPdf   = kaseResmi ? stripAutoPrint(buildServiceFormHtml(sv, customers, kdvRates, { translations, kaseResmi, factory, resimler })) : null;
  if (window.appPrint) {
    window.appPrint.printHtml(htmlPrint, htmlPdf, defaultName);
    return;
  }
  const blob = new Blob([htmlPrint], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank");
  if (!w) {
    const a = document.createElement("a");
    a.href = url;
    a.download = defaultName.replace(".pdf", ".html");
    a.click();
  }
}

// HTML üretimi (Yazdır ve E-posta eki/PDF için paylaşılan mantık) — Makina Servis ve Yedek Parça Geçmişi Raporu
// translations: { _lang: "TR"|"EN", TR: {...overrides}, EN: {...overrides} }
export function buildMachineReportHtml(detailView, detailHistory, partSales, translations = {}, kaseResmi = "", parts = [], factory = null, partTypeDefs = [], yedekParcaSatislar = [], dealers = []) {
  const lang = translations?._lang || "TR";
  const L = { ...DEFAULT_MAKINA_TRANSLATIONS[lang] || DEFAULT_MAKINA_TRANSLATIONS.TR, ...(translations?.[lang] || {}) };

  const detailWarrantyOk = detailView?.warrantyEnd && detailView.warrantyEnd >= today();
  const infoRows = [
    [L.satinAlanLabel, detailView.name],
    [L.satisYapanLabel, detailView.satisYapan || detailView.contact || "—"],
    [L.adresLabel, `${detailView.adres ? detailView.adres + ", " : ""}${lang === "EN" ? latinize(detailView.city || "") : (detailView.city || "")}${detailView.country ? " / " + (lang === "EN" ? (COUNTRY_EN[detailView.country] || detailView.country) : detailView.country) : ""}` || "—"],
    [L.makinaModeliLabel, detailView.model || "—"],
    [L.seriNoLabel, detailView.serialNo || "—"],
    ...(fmtKalipCapi(detailView.kalipCapi) ? [[L.kalipCapiLabel, fmtKalipCapi(detailView.kalipCapi)]] : []),
    [L.kaliplarLabel, lang === "EN" ? kalipTextEN(detailView) : kalipText(detailView)],
    // "Raporda göster" işaretli her parça tipinin makina seçimi. Sistem tipleri seed'inde
    // Bant açık, Konveyör kapalıdır (mevcut davranış korunur). Eski konveyorSacId/bantSecimiId
    // ve eski "bantlar" dizisi geriye dönük uyum için okunur.
    ...(partTypeDefs || []).filter(t => t.raporGoster).flatMap(t => {
      const lines = [];
      const pid = (detailView.tipSecimleri || {})[t.id]
        || (t.rol === "konveyor" ? detailView.konveyorSacId : t.rol === "bant" ? detailView.bantSecimiId : null);
      if (pid) { const part = parts.find(p => String(p.id) === String(pid)); if (part) lines.push(part.ad); }
      if (t.rol === "bant" && Array.isArray(detailView.bantlar) && detailView.bantlar.length > 0) {
        detailView.bantlar.forEach(b => lines.push(`${b.ad}${b.en && b.boy ? " (" + b.en + "×" + b.boy + ")" : ""}${b.miktar > 1 ? " ×" + b.miktar : ""}`));
      }
      const label = t.rol === "bant" ? L.bantlarLabel : t.ad;
      return lines.length > 0 ? [[label, lines.join(" · ")]] : [];
    }),
    [L.garantiBaslangicLabel, detailView.installDate ? fmtTR(detailView.installDate) : "—"],
    [L.garantiBitisLabel, `${detailView.warrantyEnd ? fmtTR(detailView.warrantyEnd) : "—"} (${detailWarrantyOk ? L.garantiDevam : L.garantiBitti})`],
    [L.notLabel, detailView.aciklama || "—"],
  ].map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");

  // Spec 0166 C11, Karar 31: "Satış Yapan" bir karşılaştırma etiketidir (unvan değil): atıf anahtarı factory.name ile, eski varsayılanı
  // da tanıyan fabrikaSatisiMi'den.
  const svcRows = detailHistory.length === 0
    ? `<tr><td colspan="5" style="text-align:center">${esc(L.servisYok)}</td></tr>`
    : detailHistory.map(sv =>
        `<tr><td>${esc(fmtTR(sv.date))}</td><td>${esc(transType(L, sv.type))}</td><td>${esc(transPlace(L, sv.repairPlace || "—"))}</td><td>${esc(sv.tech || "—")}</td><td>${esc(sv.yapilanIsler || sv.description || "")}${sv.degisenParcalar?.length ? `<br><b>${esc(L.degisenParcalarLabel)}</b> ${esc(parcaGruplari(sv.degisenParcalar).map(({ p, adet }) => { const ad = lang === "EN" ? parcaAdiEN(p) : parcaAdi(p); const suffix = (typeof p === "object" && p.disTedarik) ? (lang === "EN" ? " [Ext. Supply]" : " [Dış Tedarik]") : ""; return ad + suffix + (adet > 1 ? ` x${adet}` : ""); }).join(", "))}` : ""}${disServisMi(sv) ? `<br><b>${esc(L.disServisLabel)}:</b> ${esc([islemFirmaGoster(sv), sv.islemFirmaYetkili, sv.islemFirmaTel].filter(Boolean).join(" · "))}` : ""}</td></tr>`
      ).join("");

  const givenParts = (partSales || []).filter(ps => ps.customerId === detailView.id).sort((a, b) => (a.tarih || "").localeCompare(b.tarih || ""));
  const partRows = givenParts.map(ps =>
    `<tr><td>${esc(fmtTR(ps.tarih))}</td><td>${esc(ps.ad)}${ps.olcu ? ` (${esc(ps.olcu)})` : ""}${!fabrikaSatisiMi(ps.satisFirma, factory?.name) ? `<br><span style="color:#555">${esc(L.satisYapanLabel)}: ${esc(satisFirmaGoster(ps))}</span>` : ""}</td></tr>`
  ).join("");

  // Bu makinaya tahsis edilmiş yedek parça satışları (bayi üzerinden tahsis edildiyse belirtilir).
  const yedekParcaTahsisleri = [];
  for (const s of (yedekParcaSatislar || [])) {
    if (s.deletedAt) continue;
    for (const t of (s.tahsisler || [])) {
      if (t.customerId !== detailView.id) continue;
      const part = (parts || []).find(p => String(p.id) === String(s.partId));
      const bayi = s.aliciTipi === "bayi" ? ((dealers || []).find(d => d.id === s.dealerId)?.name || "") : "";
      // Müşterinin KENDİ makinasına doğrudan alımında tahsis = satış olayı → SATIŞ tarihini kullan
      // (ekrandaki makina geçmişiyle aynı). Eski kayıtlarda otomatik tahsise bugünün tarihi damgalandığı
      // için geçmiş tarihli satışta rapor bugünü gösteriyordu; bu okuma-tarafı kuralı onları da düzeltir.
      const musteriKendiMakinasi = s.aliciTipi === "musteri" && Number(s.musteriId) === t.customerId;
      const tarih = musteriKendiMakinasi ? (s.tarih || t.tarih) : (t.tarih || s.tarih);
      yedekParcaTahsisleri.push({ tarih, ad: part?.ad || "—", miktar: t.miktar, bayi });
    }
  }
  yedekParcaTahsisleri.sort((a, b) => String(a.tarih || "").localeCompare(String(b.tarih || "")));
  // Bayi üzerinden gelmeyen (müşterinin doğrudan aldığı) satırlarda "Doğrudan" yerine fabrikanın
  // firma adını yaz (satış firma seçicideki "Fabrika" karşılığı).
  // Spec 0166 C11, Karar 31: gerekçeli istisna; atıf anahtarı factory.name basılır, tarihli unvan değil (geçişte ad değişmez).
  const fabrikaKaynakAd = factory?.name || factory?.evrakFirmaAdi || L.kaynakDogrudan;
  const yedekParcaRows = yedekParcaTahsisleri.map(r =>
    `<tr><td>${esc(fmtTR(r.tarih))}</td><td>${esc(r.ad)}</td><td>${esc(r.miktar)}</td><td>${r.bayi ? `${esc(L.kaynakBayi)}: ${esc(r.bayi)}` : esc(fabrikaKaynakAd)}</td></tr>`
  ).join("");

  const html = `<!DOCTYPE html>
<html lang="${lang.toLowerCase()}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob: 'unsafe-inline'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:;">
<title>${esc(L.subBaslik)} - ${esc(detailView.name)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #000; padding: 20px; max-width: 800px; margin: 0 auto; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #000; padding-bottom: 8px; margin-bottom: 14px; }
  .header h1 { margin: 0; font-size: 18px; letter-spacing: 1px; }
  .header .sub { font-size: 11px; }
  .header .right { font-size: 10px; text-align: right; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; }
  th, td { border: 1px solid #000; padding: 4px 8px; text-align: left; }
  .info th { width: 180px; background: #eee; }
  .svc th { background: #eee; }
  h2 { font-size: 12px; margin: 0 0 6px; }
  .printbtn { display: block; margin: 0 auto 16px; padding: 8px 24px; background: #e85d1a; color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; }
  @media print { @page { margin: 10mm 12mm; size: A4; } .printbtn { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <img src="${LOGO}" alt="Altuntaş Makina" style="height:34px;display:block" />
      ${firmaBlok(factory ? escDeep(unvanliFirma(factory, firmaKimligi(factory, detailView?.installDate, "").evrakUnvani)) : null, 11, 8.5)}
      <div class="sub" style="margin-top:4px">${esc(L.subBaslik)}</div>
    </div>
    <div class="right">
      <div>${esc(L.raporTarihiLabel)} ${todayTR()}</div>
    </div>
  </div>
  <table class="info"><tbody>${infoRows}</tbody></table>
  ${(Array.isArray(detailView.prevOwners) && detailView.prevOwners.length > 0) ? `
  <h2>${esc(L.sahiplikBaslik)}</h2>
  <table class="svc">
    <thead><tr><th>${esc(L.thSira)}</th><th>${esc(L.thSahip)}</th><th>${esc(L.thKonum)}</th><th>${esc(L.thSatisYapan)}</th><th>${esc(L.thDevirTarihi)}</th></tr></thead>
    <tbody>
      ${detailView.prevOwners.map((o, i) => `<tr><td>${i + 1}. ${esc(L.mevcutLabel === "Mevcut" ? "Sahip" : "Owner")}</td><td>${esc(o.name)}</td><td>${esc([lang === "EN" ? latinize(o.city) : o.city, lang === "EN" ? (COUNTRY_EN[o.country] || o.country) : o.country].filter(Boolean).join(" / ") || "—")}</td><td>${esc(o.satisYapan || "—")}</td><td>${esc(o.soldDate || "—")}</td></tr>`).join("")}
      <tr style="background:#f0fdf4"><td><b>${esc(L.mevcutLabel)}</b></td><td><b>${esc(detailView.name)}</b></td><td>${esc([lang === "EN" ? latinize(detailView.city) : detailView.city, lang === "EN" ? (COUNTRY_EN[detailView.country] || detailView.country) : detailView.country].filter(Boolean).join(" / ") || "—")}</td><td>${esc(detailView.satisYapan || "—")}</td><td>—</td></tr>
    </tbody>
  </table>` : ""}
  <h2>${esc(L.servisBaslik)} (${detailHistory.length} ${esc(L.kayitSuffix)})</h2>
  <table class="svc">
    <thead><tr><th>${esc(L.thTarih)}</th><th>${esc(L.thTur)}</th><th>${esc(L.thYapilanIslem)}</th><th>${esc(L.thTeknisyen)}</th><th>${esc(L.thAciklama)}</th></tr></thead>
    <tbody>${svcRows}</tbody>
  </table>
  ${givenParts.length > 0 ? `
  <h2>${esc(L.kalipBaslik)} (${givenParts.length} ${esc(L.kayitSuffix)})</h2>
  <table class="svc">
    <thead><tr><th>${esc(L.thTarih)}</th><th>${esc(L.thKalip)}</th></tr></thead>
    <tbody>${partRows}</tbody>
  </table>` : ""}
  ${yedekParcaTahsisleri.length > 0 ? `
  <h2>${esc(L.yedekParcaBaslik)} (${yedekParcaTahsisleri.length} ${esc(L.kayitSuffix)})</h2>
  <table class="svc">
    <thead><tr><th>${esc(L.thTarih)}</th><th>${esc(L.thParca)}</th><th>${esc(L.thMiktar)}</th><th>${esc(L.thKaynak)}</th></tr></thead>
    <tbody>${yedekParcaRows}</tbody>
  </table>` : ""}
  ${kaseResmi ? `<div style="text-align:right;margin:16px 0 8px;"><img src="${guvenliKase(kaseResmi)}" style="max-height:80px;max-width:150px;object-fit:contain;" alt="kaşe"></div>` : ""}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };</` + `script>
</body>
</html>`;

  return html;
}

export const DEFAULT_SANDIK_TRANSLATIONS = {
  TR: { baslik: "SANDIK ETİKETİ", gonderen: "GÖNDEREN", alici: "ALICI", varis: "VARIŞ", model: "MODEL", seriNo: "SERİ NO", brutKg: "BRÜT KG", tel: "Tel", yetkili: "Yetkili", kirilabilir: "KIRILABİLİR", buTaraf: "BU TARAF ÜSTTE", kuruTutun: "KURU TUTUN" },
  EN: { baslik: "PACKING LABEL", gonderen: "FROM", alici: "TO", varis: "DESTINATION", model: "MODEL", seriNo: "SERIAL NO", brutKg: "GROSS KG", tel: "Tel", yetkili: "Contact", kirilabilir: "FRAGILE", buTaraf: "THIS SIDE UP", kuruTutun: "KEEP DRY" },
};

// Sandık Üstü Etiketi — A4, her zaman çift dilli (EN / TR): FROM / GÖNDEREN, TO / ALICI,
// dev DESTINATION / VARIŞ bandı, MODEL · SERIAL NO · elle doldurulan GROSS KG şeridi,
// altta standart taşıma işaretleri (kırılabilir / bu taraf üstte / kuru tutun).
export function buildSandikEtiketiHtml(gonderen, alici, translations = {}) {
  const g = gonderen || {};
  const a = alici || {};
  const LTR = { ...DEFAULT_SANDIK_TRANSLATIONS.TR, ...(translations?.TR || {}) };
  const LEN = { ...DEFAULT_SANDIK_TRANSLATIONS.EN, ...(translations?.EN || {}) };
  // Çift dilli etiket: "EN / TR". İki dilde aynıysa (MODEL gibi) tek yazılır; eski
  // kayıtlı çevirilerdeki sondaki ":" temizlenir.
  const bi = (k) => {
    const en = String(LEN[k] || "").replace(/\s*:\s*$/, "").trim();
    const tr = String(LTR[k] || "").replace(/\s*:\s*$/, "").trim();
    if (!en) return tr;
    if (!tr || en.toLocaleLowerCase("tr-TR") === tr.toLocaleLowerCase("tr-TR")) return en;
    return `${en} / ${tr}`;
  };
  // Varış: şehir dev; ülke yurtdışıysa İngilizce adıyla (nakliyeci için), yurtiçiyse Türkçe.
  const sehir = String(a.city || "").toLocaleUpperCase("tr-TR");
  const ulkeAd = (a.country && a.country !== "Türkiye" && COUNTRY_EN[a.country]) ? COUNTRY_EN[a.country] : (a.country || "");
  const ulke = String(ulkeAd).toLocaleUpperCase("tr-TR");
  const bosluk = "___________";
  const gonderenSatirlar = [
    g.adres ? `<div style="font-size:9pt;color:#333;line-height:1.55;">${esc(g.adres)}</div>` : "",
    (g.city || g.country) ? `<div style="font-size:9pt;color:#333;line-height:1.55;">${esc([g.city, g.country].filter(Boolean).join(", "))}</div>` : "",
    g.tel ? `<div style="font-size:9pt;color:#333;line-height:1.55;">${esc(g.tel)}</div>` : "",
    g.email ? `<div style="font-size:9pt;color:#333;line-height:1.55;">${esc(g.email)}</div>` : "",
    g.web ? `<div style="font-size:9pt;color:#333;line-height:1.55;">${esc(g.web)}</div>` : "",
  ].join("");
  const aliciSatirlar = [
    a.adres ? `<div style="font-size:10pt;line-height:1.6;">${esc(a.adres)}</div>` : "",
    a.tel ? `<div style="font-size:10pt;line-height:1.6;">${esc(a.tel)}</div>` : "",
    a.yetkili1Ad ? `<div style="font-size:10pt;line-height:1.6;"><b>${bi("yetkili")}:</b> ${esc(a.yetkili1Ad)}${a.yetkili1Tel ? " · " + esc(a.yetkili1Tel) : ""}</div>` : "",
    a.yetkili2Ad ? `<div style="font-size:10pt;line-height:1.6;"><b>${bi("yetkili")}:</b> ${esc(a.yetkili2Ad)}${a.yetkili2Tel ? " · " + esc(a.yetkili2Tel) : ""}</div>` : "",
  ].join("");
  const ikonKirilabilir = `<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8"><path d="M8 3h8l-1.5 6a2.5 2.5 0 0 1-5 0L8 3z"/><path d="M12 11v8M8 21h8"/></svg></div>`;
  const ikonBuTaraf = `<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8"><path d="M7 21V9M7 9l-3 3M7 9l3 3M17 21V9M17 9l-3 3M17 9l3 3"/></svg></div>`;
  const ikonKuru = `<div class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8"><path d="M4 12a8 8 0 0 1 16 0H4z"/><path d="M12 12v6a2 2 0 0 1-4 0M12 4V2"/></svg></div>`;
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<title>Sandık Etiketi</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; background: #fff; color: #000; }
  .page { border: 1.6mm solid #000; margin: 10mm; height: 277mm; display: flex; flex-direction: column; }
  .kutuBaslik { font-size: 8.5pt; font-weight: 900; letter-spacing: 2px; background: #eee; padding: 1.8mm 4.5mm; border-bottom: 0.4mm solid #000; }
  .ic { width: 12mm; height: 12mm; border: 0.6mm solid #000; display: flex; align-items: center; justify-content: center; }
  .ic svg { width: 8mm; height: 8mm; }
  @media print { @page { margin: 0; size: A4 portrait; } .page { margin: 10mm; } }
</style>
</head>
<body>
<div class="page">
  <div style="display:flex;border-bottom:1.6mm solid #000;">
    <div style="flex:1;padding:5mm 6mm;display:flex;align-items:center;">
      <img src="${LOGO}" alt="Logo" style="height:60px;object-fit:contain;display:block;">
    </div>
    <div style="width:62mm;border-left:1.6mm solid #000;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2mm;">
      <div style="font-size:11pt;font-weight:900;letter-spacing:1.5px;">${esc(LEN.baslik)}</div>
      <div style="font-size:11pt;font-weight:900;letter-spacing:1.5px;margin-top:1.5mm;">${esc(LTR.baslik)}</div>
    </div>
  </div>
  <div style="display:flex;border-bottom:1mm solid #000;">
    <div style="flex:1;border-right:1mm solid #000;display:flex;flex-direction:column;">
      <div class="kutuBaslik">${bi("gonderen")}</div>
      <div style="padding:3mm 4.5mm;">
        ${g.ad ? `<div style="font-size:11pt;font-weight:800;margin-bottom:1.5mm;">${esc(g.ad)}</div>` : ""}
        ${gonderenSatirlar}
      </div>
    </div>
    <div style="flex:1.3;display:flex;flex-direction:column;">
      <div class="kutuBaslik">${bi("alici")}</div>
      <div style="padding:3mm 4.5mm;">
        <div style="font-size:15pt;font-weight:900;margin-bottom:1.5mm;">${esc(a.firmaAdi || "—")}</div>
        ${aliciSatirlar}
      </div>
    </div>
  </div>
  <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;border-bottom:1mm solid #000;text-align:center;padding:5mm;overflow:hidden;">
    <div style="font-size:10pt;font-weight:900;letter-spacing:3px;color:#555;">${bi("varis")}</div>
    ${sehir ? `<div style="font-size:${sehir.length > 14 ? "34pt" : "50pt"};font-weight:900;line-height:1.05;margin-top:4mm;overflow-wrap:anywhere;">${esc(sehir)}</div>` : ""}
    ${ulke ? `<div style="font-size:20pt;font-weight:800;letter-spacing:${ulke.length > 14 ? "2px" : "7px"};margin-top:2.5mm;overflow-wrap:anywhere;">${esc(ulke)}</div>` : ""}
  </div>
  <div style="display:flex;border-bottom:1mm solid #000;text-align:center;">
    <div style="flex:1.3;padding:2.5mm;border-right:0.4mm solid #000;"><div style="color:#666;font-size:7.5pt;font-weight:800;letter-spacing:1px;">${bi("model")}</div><div style="font-size:11pt;font-weight:800;margin-top:1mm;">${a.model ? esc(a.model) : bosluk}</div></div>
    <div style="flex:1.3;padding:2.5mm;border-right:0.4mm solid #000;"><div style="color:#666;font-size:7.5pt;font-weight:800;letter-spacing:1px;">${bi("seriNo")}</div><div style="font-size:11pt;font-weight:800;margin-top:1mm;">${a.serialNo ? esc(a.serialNo) : bosluk}</div></div>
    <div style="flex:1;padding:2.5mm;"><div style="color:#666;font-size:7.5pt;font-weight:800;letter-spacing:1px;">${bi("brutKg")}</div><div style="font-size:11pt;font-weight:800;margin-top:1mm;">${a.brutKg ? esc(String(a.brutKg)) : bosluk}</div></div>
  </div>
  <div style="display:flex;align-items:center;justify-content:center;gap:8mm;padding:3.5mm;">
    <div style="display:flex;gap:4mm;">${ikonKirilabilir}${ikonBuTaraf}${ikonKuru}</div>
    <div style="font-size:8pt;color:#444;line-height:1.6;">${bi("kirilabilir")} &nbsp;·&nbsp; ${bi("buTaraf")} &nbsp;·&nbsp; ${bi("kuruTutun")}</div>
  </div>
</div>
<script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };</script>
</body>
</html>`;
}

// ── Sevk / Kargo Etiketi (100×150 mm, yatay) ───────────────────────────────────
// Yedek parça (kargo / fabrika teslim / farklı adres) VE Extra Kalıp (kargo / fabrika teslim)
// satışları için TEK şablon. Başlıklar (GÖNDEREN / ALICI / Firma / Yetkili / Tel / Adres /
// İÇERİK / TESLİM ŞEKLİ / TARİH / KARGO-TAKİP NO) her durumda birebir aynı; yalnız alanlara
// giren veri değişir. Kaynak farkını iki adaptör (yedekParcaEtiketVerisi / kalipEtiketVerisi)
// normalize eder, builder tek kalır. Gönderen her durumda fabrikadır.
const etiketGonderen = (factory) => {
  const f = factory || {};
  return {
    ad: firmaKimligi(f, "", "Altuntaş Makina").evrakUnvani, // spec 0166 AC-15: etiket anlık, bugünün kimliği
    adres: f.adres || f.address || "",
    city: f.city || "", country: f.country || "",
    phone: f.phone || "", email: f.email || "",
  };
};

// Yedek parça satış batch'i (grup) → etiket verisi. Farklı adres (teslimatFarkli) ise büyük yazan
// firma teslimat firması/kişisidir (Seçenek B; sipariş veren gösterilmez); adres teslimat adresidir.
export function yedekParcaEtiketVerisi(grup, { parts = [], dealers = [], customers = [], factory = null } = {}) {
  const list = Array.isArray(grup) ? grup.filter(Boolean) : [grup].filter(Boolean);
  const s = list[0] || {};
  const buyerAdi = (r) => r.aliciTipi === "musteri"
    ? (customers.find(x => x.id === Number(r.musteriId))?.name || "(müşteri)")
    : r.disFirma ? (r.disFirmaAd || "(dış firma)")
    : (dealers.find(x => x.id === Number(r.dealerId))?.name || "(bayi)");
  let alici;
  if (s.teslimatFarkli) {
    alici = { firma: s.teslimatAd || buyerAdi(s), yetkili: "", tel: s.teslimatTel || "",
      adres: s.teslimatAdres || "", city: s.teslimatSehir || "", ilce: s.teslimatIlce || "", country: s.teslimatUlke || "" };
  } else if (s.aliciTipi === "musteri") {
    const c = customers.find(x => x.id === Number(s.musteriId)) || {};
    alici = { firma: c.name || "(müşteri)", yetkili: c.yetkili1Ad || "", tel: c.phone || c.yetkili1Tel || "",
      adres: c.adres || "", city: c.city || "", ilce: c.ilce || "", country: c.country || "" };
  } else if (s.disFirma) {
    alici = { firma: s.disFirmaAd || "(dış firma)", yetkili: s.disFirmaYetkili || "", tel: s.disFirmaTel || "",
      adres: s.disFirmaAdres || "", city: s.disFirmaSehir || "", ilce: "", country: s.disFirmaUlke || "" };
  } else {
    const d = dealers.find(x => x.id === Number(s.dealerId)) || {};
    alici = { firma: d.name || "(bayi)", yetkili: d.yetkili1Ad || "", tel: d.phone || "",
      adres: d.adres || "", city: d.city || "", ilce: d.ilce || "", country: d.country || "" };
  }
  const icerik = list.map(g => ({ ad: parcaAdi(parts.find(p => String(p.id) === String(g.partId))) || "(parça)", miktar: parseInt(g.miktar) || 0 }));
  const fabrikaTeslim = !!s.fabrikaTeslim;
  return {
    gonderen: etiketGonderen(factory), alici, icerik,
    opts: { teslimSekli: fabrikaTeslim ? "Fabrika Teslim" : "Kargo", tarih: fmtTR(s.tarih),
      kargoFirma: fabrikaTeslim ? "" : (s.kargoFirma || ""), kargoTakipNo: fabrikaTeslim ? "" : (s.kargoTakipNo || "") },
  };
}

// Extra Kalıp (partSales) satış batch'i → etiket verisi. Alıcı = müşteri. İçerik "kalıp adı · Ölçü".
// Farklı adres (teslimatFarkli) ise büyük yazan firma teslimat firması/kişisidir (Seçenek B; sipariş
// veren müşteri gösterilmez); adres teslimat adresidir — yedek parça etiketiyle aynı davranış.
export function kalipEtiketVerisi(grup, { customers = [], factory = null } = {}) {
  const list = Array.isArray(grup) ? grup.filter(Boolean) : [grup].filter(Boolean);
  const s = list[0] || {};
  const c = customers.find(x => x.id === Number(s.customerId)) || {};
  const alici = s.teslimatFarkli
    ? { firma: s.teslimatAd || c.name || "(müşteri)", yetkili: "", tel: s.teslimatTel || "",
        adres: s.teslimatAdres || "", city: s.teslimatSehir || "", ilce: s.teslimatIlce || "", country: s.teslimatUlke || "" }
    : { firma: c.name || "(müşteri)", yetkili: c.yetkili1Ad || "", tel: c.phone || c.yetkili1Tel || "",
        adres: c.adres || "", city: c.city || "", ilce: c.ilce || "", country: c.country || "" };
  const icerik = list.map(g => ({ ad: `${g.ad || "(kalıp)"}${g.olcu ? " · Ölçü: " + g.olcu : ""}`, miktar: 1 }));
  const fabrikaTeslim = !!s.fabrikaTeslim;
  return {
    gonderen: etiketGonderen(factory), alici, icerik,
    opts: { teslimSekli: fabrikaTeslim ? "Fabrika Teslim" : "Kargo", tarih: fmtTR(s.tarih),
      kargoFirma: fabrikaTeslim ? "" : (s.kargoFirma || ""), kargoTakipNo: fabrikaTeslim ? "" : (s.kargoTakipNo || "") },
  };
}

// Spec 0115 R37, R37/2, Karar 40: altıncı durum, tamir edilen kalıbın müşteriye dönüşü. Alıcı müşterinin kayıtlı adresi,
// içerik servisin bütün listesi ("ad · Ölçü"); ek ibare ve kargo takip alanı yok. Spec 0117 R17–R19/2: teslim şekli ve tarih
// kayıttan (boşsa "Kargo" ve servis tarihi); `opts` yalnız iki anahtar taşır, kargo firması ve takip numarası girmez.
export function tamirEtiketVerisi(servis, { customers = [], factory = null } = {}) {
  const s = servis || {};
  const c = customers.find(x => x.id === Number(s.customerId)) || {};
  const alici = { firma: c.name || "(müşteri)", yetkili: c.yetkili1Ad || "", tel: c.phone || c.yetkili1Tel || "",
    adres: c.adres || "", city: c.city || "", ilce: c.ilce || "", country: c.country || "" };
  return { gonderen: etiketGonderen(factory), alici, icerik: tamirEtiketIcerigi(s), opts: { teslimSekli: sevkTeslimSekli(s), tarih: fmtTR(sevkTarihi(s)) } };
}

// Saf HTML üreteci. veri = { gonderen, alici, icerik[], opts }.
export function buildKargoEtiketiHtml(gonderen, alici, icerik = [], opts = {}) {
  const g = gonderen || {}, a = alici || {}, o = opts || {};
  const gonderenSatirlar = [g.adres, [g.city, g.country].filter(Boolean).join(" / "), g.phone]
    .filter(Boolean).map(x => `<div class="fl">${esc(x)}</div>`).join("");
  // İlçesi olan adreste sıra: ilçe / şehir · ülke (ilçe yoksa yalnız şehir · ülke).
  const aliciAdres = [a.adres, [a.ilce, a.city].filter(Boolean).join(" / "), a.country].filter(Boolean).join(" · ");
  const kv = (k, v) => v ? `<div class="kv"><b>${esc(k)}</b>${esc(v)}</div>` : "";
  const kalemler = icerik.length ? icerik : [{ ad: "—", miktar: 0 }];
  const satirlar = kalemler.map(it =>
    `<div class="item"><span class="nm">${esc(it.ad)}</span><span class="lead"></span><span class="qt">${it.miktar ? esc(String(it.miktar)) + " adet" : ""}</span></div>`
  ).join("");
  // Az kalem → tek sütun (uzun içerik tam genişlik alsın, kırpılmasın); çok kalem → 2 sütun (sığsın).
  const tekSutun = kalemler.length <= 3;
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<title>Kargo Etiketi</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; background: #fff; color: #000; }
  /* Çerçeve kenardan 4mm içeride: termal yazıcının basılamayan payı + mekanik kaymayı tolere eder,
     kenardaki çizgi kırpılmasın (142×92 + her yönde 4mm margin = 150×100 fiziksel etiket). */
  .label { width: 142mm; height: 92mm; margin: 4mm auto; border: 1mm solid #000; display: flex; flex-direction: column; overflow: hidden; }
  /* Üst bant (logo + SEVK) ~%50 alçaltıldı → içeriğe dikey yer açar. */
  .head { display: flex; border-bottom: 1mm solid #000; }
  .brand { flex: 1; padding: 1.5mm 5mm; display: flex; align-items: center; }
  /* Logo düz siyah — termal (Palmx) yazıcı tek renk basar; gri tonlama noktalı/soluk çıkar,
     brightness(0) net siyah silüet verir. */
  .brand img { height: 8mm; object-fit: contain; display: block; filter: grayscale(1) brightness(0); }
  /* SEVK bandı: siyah zemin KALDIRILDI (yazıcı arka planı basmıyordu, beyaz yazı görünmüyordu).
     Zemin beyaz, yazı siyah; sol çizgiyle ayrılmış hücre. */
  .kind { width: 58mm; color: #000; border-left: 1mm solid #000; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 8pt; font-weight: 900; letter-spacing: 1px; padding: 1.5mm; }
  .parties { display: flex; border-bottom: 1mm solid #000; }
  .party { flex: 1; padding: 3mm 4.5mm; }
  .party.to { flex: 1.35; border-left: 1mm solid #000; }
  /* Gönderen+alıcı fontları ~%25 küçültüldü → uzun adreste (7+ satır) bile içerik/alt bant taşmasın.
     Alıcı firma adı gönderendekiyle AYNI boyutta (8pt/800) — eskiden 15pt idi, uzun adreste şişiriyordu. */
  .h { font-size: 6pt; font-weight: 900; letter-spacing: 2px; color: #555; margin-bottom: 1.2mm; }
  .from-name { font-size: 8pt; font-weight: 800; margin-bottom: 1mm; }
  .fl { font-size: 6.5pt; color: #333; line-height: 1.5; }
  .to-name { font-size: 8pt; font-weight: 800; line-height: 1.2; margin-bottom: 1mm; overflow-wrap: anywhere; }
  .kv { font-size: 7pt; line-height: 1.5; }
  .kv b { display: inline-block; min-width: 15mm; font-weight: 700; }
  .items { flex: 1; padding: 2.8mm 4.5mm; border-bottom: 1mm solid #000; overflow: hidden; }
  /* İçerik iki sütun (yan yana) → aynı yükseklikte iki kat kalem sığar. Satırlar satır-satır dolar.
     .tek: az kalem varken tek sütun (uzun içerik tam genişlik). */
  .item-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 6mm; }
  .item-grid.tek { grid-template-columns: 1fr; }
  .item { display: flex; justify-content: space-between; align-items: baseline; font-size: 8pt; padding: 0.5mm 0; gap: 3mm; }
  /* min-width:0 + sarma → uzun içerik KESİLMEZ, gerekirse alt satıra taşar (kırpma yok). */
  .item .nm { min-width: 0; overflow-wrap: anywhere; white-space: normal; }
  .item .qt { font-weight: 800; white-space: nowrap; }
  .item .lead { flex: 1; border-bottom: 0.3mm dotted #999; transform: translateY(-1mm); min-width: 4mm; }
  /* Alt bant (teslim şekli / tarih / kargo takip) ~%50 alçaltıldı. */
  .foot { display: flex; }
  .fc { flex: 1; padding: 1.2mm 4.5mm; }
  .fc + .fc { border-left: 0.4mm solid #000; }
  .fc .fh { font-size: 6.5pt; font-weight: 800; letter-spacing: 1px; color: #555; }
  .fc .fv { font-size: 8.5pt; font-weight: 800; margin-top: 0.4mm; }
  /* Ekran önizlemesinde etiketi "Baskı Önizleme" banner'ından biraz aşağı al (yalnız ekran;
     baskıda @page margin:0 ve etiketin 4mm termal payı aynen kalır, fiziksel hizayı bozmaz). */
  @media screen { body { padding-top: 10mm; } }
  @media print { @page { size: 150mm 100mm; margin: 0; } }
</style>
</head>
<body>
<div class="label">
  <div class="head">
    <div class="brand"><img src="${LOGO}" alt="Logo"></div>
    <div class="kind">SEVK / KARGO ETİKETİ</div>
  </div>
  <div class="parties">
    <div class="party from">
      <div class="h">GÖNDEREN</div>
      <div class="from-name">${esc(g.ad)}</div>
      ${gonderenSatirlar}
    </div>
    <div class="party to">
      <div class="h">ALICI</div>
      <div class="to-name">${esc(a.firma || "—")}</div>
      ${kv("Yetkili", a.yetkili)}
      ${kv("Tel", a.tel)}
      ${kv("Adres", aliciAdres)}
    </div>
  </div>
  <div class="items">
    <div class="h">İÇERİK</div>
    <div class="item-grid${tekSutun ? " tek" : ""}">${satirlar}</div>
  </div>
  <div class="foot">
    <div class="fc"><div class="fh">TESLİM ŞEKLİ</div><div class="fv">${esc(o.teslimSekli || "—")}</div></div>
    <div class="fc"><div class="fh">TARİH</div><div class="fv">${esc(o.tarih || "—")}</div></div>
  </div>
</div>
<script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };</script>
</body>
</html>`;
}

// Etiket verisini yazdır (Electron önizleme penceresi; tarayıcıda blob fallback).
export function printKargoEtiketi(veri) {
  const html = buildKargoEtiketiHtml(veri.gonderen, veri.alici, veri.icerik, veri.opts);
  if (window.appPrint) { window.appPrint.printHtml(html, null, "kargo-etiketi.pdf"); return; }
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) { const el = document.createElement("a"); el.href = url; el.download = "kargo-etiketi.html"; el.click(); }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Bileşenlerin çağırdığı kısayollar: adaptör + yazdır tek adımda.
export function yedekParcaEtiketYazdir(grup, deps) { printKargoEtiketi(yedekParcaEtiketVerisi(grup, deps)); }
export function kalipEtiketYazdir(grup, deps) { printKargoEtiketi(kalipEtiketVerisi(grup, deps)); }
export function tamirEtiketYazdir(servis, deps) { printKargoEtiketi(tamirEtiketVerisi(servis, deps)); }

// Yazdırma: Makina Servis ve Yedek Parça Geçmişi Raporu
export function printMachineReport(detailView, detailHistory, partSales, translations = {}, kaseResmi = "", parts = [], factory = null, partTypeDefs = [], yedekParcaSatislar = [], dealers = []) {
  const defaultName = `makina-raporu-${(detailView.serialNo || detailView.name || "kayit").replace(/\s+/g, "-")}.pdf`;
  const htmlPrint = stripAutoPrint(buildMachineReportHtml(detailView, detailHistory, partSales, translations, "", parts, factory, partTypeDefs, yedekParcaSatislar, dealers));
  const htmlPdf   = kaseResmi ? stripAutoPrint(buildMachineReportHtml(detailView, detailHistory, partSales, translations, kaseResmi, parts, factory, partTypeDefs, yedekParcaSatislar, dealers)) : null;
  if (window.appPrint) {
    window.appPrint.printHtml(htmlPrint, htmlPdf, defaultName);
    return;
  }
  const blob = new Blob([htmlPrint], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = defaultName.replace(".pdf", ".html");
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const CUR_LABEL = { TRY: "TL", EUR: "EURO", USD: "USD" };

// ── Teklif/Proforma/Fatura Print Templates ─────────────────────────────────────
export const DEFAULT_TRANSLATIONS = {
  TR: {
    titleTeklif: "TEKLİF FORMU", titleProforma: "PROFORMA FATURA",
    alicrLabel: "ALICI BİLGİLERİ", firmLabel: "Firma", yetkiliLabel: "Yetkili / Tel",
    adresLabel: "Adres", vergiLabel: "Vergi No / Dairesi",
    docLabelTeklif: "TEKLİF BİLGİLERİ", docLabelProforma: "PROFORMA BİLGİLERİ",
    tarihLabel: "Tarih", noLabel: "Teklif No", proformaNoLabel: "Proforma No",
    modelYiliLabel: "Model Yılı", modelYiliSuffix: "Yeni ve Kullanılmamıştır",
    kurLabel: "Kur (Bugün)", teslimYeriLabel: "Teslim Yeri",
    authorityLabel: "Yetkili", forwarderLabel: "Gönderen",
    thSira: "#", thKod: "KOD", thAd: "ÜRÜN ADI",
    thTanim: "AÇIKLAMA / ÖZELLİKLER", thMiktar: "ADET", thBirimFiyat: "BİRİM FİYAT", thTutar: "TUTAR",
    subtotalLabel: "ARA TOPLAM", iskontoLabel: "İSKONTO", netLabel: "NET TOPLAM",
    kdvPrefix: "KDV", grandLabel: "GENEL TOPLAM",
    koşullarBaslik: "TEKLİF KOŞULLARI",
    odemeSekli: "Ödeme Şekli", iskontoRow: "İskonto", teslimSekli: "Teslim Şekli",
    teslimSuresi: "Teslim Süresi", teslimTarihi: "Teslim Tarihi",
    gecerlilik: "Geçerlilik Süresi", notLabel: "Not", ekLabel: "Ek Bilgi",
    onayBaslik: "MÜŞTERİ ONAYI", onayAlt: "İsim Soyisim / Kaşe · İmza · Fatura Bilgileri",
    bankaBaslik: "ÖDEME VE BANKA BİLGİLERİ", hesapAdiLabel: "Hesap Adı",
    ibanTLLabel: "IBAN (TL)", ibanEURLabel: "IBAN (EUR)", ibanUSDLabel: "IBAN (USD)",
    sartlarBaslik: "GENEL ŞARTLAR",
    sart1: "Birim fiyatlara KDV dahil değildir.",
    sart2: "Onaylanmayan ve ödemesi yapılmayan sipariş kabul edilmemektedir.",
    sart3: "Teklifimiz, yukarıdaki miktarlarda sipariş verilmesi durumunda bu koşullar dahilinde geçerlidir.",
    notAlt: "Bu belge gizlidir. Yetkisiz kişilerle paylaşılmamalıdır.",
  },
  EN: {
    titleTeklif: "QUOTATION", titleProforma: "PROFORMA INVOICE",
    alicrLabel: "BUYER INFORMATION", firmLabel: "Company", yetkiliLabel: "Contact / Phone",
    adresLabel: "Address", vergiLabel: "Tax No / Office",
    docLabelTeklif: "QUOTATION DETAILS", docLabelProforma: "PROFORMA DETAILS",
    tarihLabel: "Date", noLabel: "Quote No", proformaNoLabel: "Proforma No",
    modelYiliLabel: "Model Year", modelYiliSuffix: "New and Unused",
    kurLabel: "Exchange Rate", teslimYeriLabel: "Delivery Point",
    authorityLabel: "Authority", forwarderLabel: "Forwarder",
    thSira: "#", thKod: "CODE", thAd: "PRODUCT NAME",
    thTanim: "DESCRIPTION / SPECIFICATIONS", thMiktar: "QTY", thBirimFiyat: "UNIT PRICE", thTutar: "AMOUNT",
    subtotalLabel: "SUBTOTAL", iskontoLabel: "DISCOUNT", netLabel: "NET TOTAL",
    kdvPrefix: "VAT", grandLabel: "GRAND TOTAL",
    koşullarBaslik: "TERMS & CONDITIONS",
    odemeSekli: "Payment Terms", iskontoRow: "Discount", teslimSekli: "Delivery Method",
    teslimSuresi: "Lead Time", teslimTarihi: "Delivery Date",
    gecerlilik: "Quote Validity", notLabel: "Note", ekLabel: "Additional Info",
    onayBaslik: "CUSTOMER APPROVAL", onayAlt: "Name / Stamp · Signature · Billing Information",
    bankaBaslik: "PAYMENT & BANK INFORMATION", hesapAdiLabel: "Account Name",
    ibanTLLabel: "IBAN (TL)", ibanEURLabel: "IBAN (EUR)", ibanUSDLabel: "IBAN (USD)",
    sartlarBaslik: "GENERAL TERMS",
    sart1: "All unit prices are exclusive of VAT.",
    sart2: "Orders that are not approved and paid will not be accepted.",
    sart3: "This quotation is valid only for the quantities stated above under the specified conditions.",
    notAlt: "This document is confidential. Do not share with unauthorized parties.",
  },
};

export const DEFAULT_SARTLAR = [
  { TR: DEFAULT_TRANSLATIONS.TR.sart1, EN: DEFAULT_TRANSLATIONS.EN.sart1 },
  { TR: DEFAULT_TRANSLATIONS.TR.sart2, EN: DEFAULT_TRANSLATIONS.EN.sart2 },
  { TR: DEFAULT_TRANSLATIONS.TR.sart3, EN: DEFAULT_TRANSLATIONS.EN.sart3 },
];

export const DEFAULT_FATURA_TRANSLATIONS = {
  title: "INVOICE",
  invoiceNoLabel: "Invoice No",
  dateLabel: "Date",
  fromLabel: "FROM",
  billToLabel: "BILL TO",
  thDescription: "Description",
  thSerialNo: "Serial No",
  thQty: "Qty",
  thUnitPrice: "Unit Price",
  thAmount: "Amount",
  paymentLabel: "Payment",
  deliveryLabel: "Delivery",
  packingLabel: "Packing",
  gtipLabel: "GTIP No",
  originLabel: "Country of Origin",
  exchangeRateLabel: "Exchange Rate",
  notesLabel: "Notes",
  bankLabel: "Bank Details",
  totalLabel: "Total",
};

// ── Print HTML ────────────────────────────────────────────────────────────────
export function buildPrintHtml(form, factory, translations = {}, kaseResmi = "", evrakFormConfig = null) {
  // Kullanıcı verisi tek noktadan HTML-güvenli hale getirilir (bkz. escDeep)
  form = escDeep(form); factory = escDeep(factory); translations = escDeep(translations || {}); evrakFormConfig = escDeep(evrakFormConfig);
  const f = factory || {};
  const bankalar = (Array.isArray(f.bankalar) && f.bankalar.length > 0)
    ? f.bankalar
    : (f.bankaAdi || f.hesapAdi || f.swift || f.ibanTL || f.ibanEUR || f.ibanUSD)
      ? [{ bankaAdi: f.bankaAdi, hesapAdi: f.hesapAdi, swift: f.swift, ibanTL: f.ibanTL, ibanEUR: f.ibanEUR, ibanUSD: f.ibanUSD }]
      : [];
  const isTR = form.dil !== "EN";
  const isProforma = form.type === "proforma";
  const cur = form.currency || "EUR";
  const curLabel = CUR_LABEL[cur] || cur;
  const BRAND = "#1a1a1a";

  // Çeviriler artık belge-belge: DEFAULT < eski düz TR/EN (geriye dönük ortak havuz) < belgeye özel
  // namespace (teklif/proforma). Böylece teklif ve proforma etiketleri bağımsız özelleştirilebilir.
  const ceviriNs = isProforma ? "proforma" : "teklif";
  const base = isTR
    ? { ...DEFAULT_TRANSLATIONS.TR, ...(translations?.TR || {}), ...(translations?.[ceviriNs]?.TR || {}) }
    : { ...DEFAULT_TRANSLATIONS.EN, ...(translations?.EN || {}), ...(translations?.[ceviriNs]?.EN || {}) };
  const L = {
    ...base,
    title:     isProforma ? base.titleProforma : base.titleTeklif,
    docLabel:  isProforma ? base.docLabelProforma : base.docLabelTeklif,
    newUnused: `${new Date().getFullYear()} — ${base.modelYiliSuffix}`,
    kdvLabel:  `${base.kdvPrefix} %${form.kdvOrani}`,
  };

  const docType = form.type;
  const FL_DEFAULTS = {
    alici: { yetkili: { TR: "Yetkili / Tel", EN: "Authority" }, vergiNo: { TR: "Vergi No / Dairesi", EN: "Tax No / Office" }, adres: { TR: "Adres", EN: "Address" }, country: { TR: "Ülke", EN: "Country" }, city: { TR: "Şehir", EN: "City" } },
    belge:  { forwarder: { TR: "Gönderen", EN: "Forwarder" }, kur: { TR: "Kur (Bugün)", EN: "Exchange Rate" }, teslimYeri: { TR: "Teslim Yeri", EN: "Delivery Point" }, not: { TR: "Not", EN: "Note" } },
    kosullar: { odemeSekli: { TR: "Ödeme Şekli", EN: "Payment Terms" }, teslimSekli: { TR: "Teslim Şekli", EN: "Delivery Method" }, teslimSuresi: { TR: "Teslim Süresi", EN: "Lead Time" }, teslimTarihi: { TR: "Teslim Tarihi", EN: "Delivery Date" }, teslimYeri: { TR: "Teslim Yeri", EN: "Delivery Point" }, teklifGecerlilik: { TR: "Geçerlilik Süresi", EN: "Quote Validity" }, kur: { TR: "Kur (Bugün)", EN: "Exchange Rate" }, not: { TR: "Not", EN: "Note" } },
  };
  const fl = (section, key) => {
    const lbl = evrakFormConfig?.[docType]?.fieldLabels?.[section]?.[key];
    const def = FL_DEFAULTS[section]?.[key];
    return isTR ? (lbl?.TR || def?.TR || "") : (lbl?.EN || def?.EN || def?.TR || "");
  };
  const isHiddenPrint = (section, key) =>
    (evrakFormConfig?.[docType]?.hiddenFields?.[section] || []).includes(key);

  const cfRowsHtml = (section) =>
    (evrakFormConfig?.[docType]?.customFields || [])
      .filter(cf => cf.section === section)
      .map(cf => {
        const label = (!isTR && cf.label.EN) ? cf.label.EN : cf.label.TR;
        const value = form.customFieldValues?.[cf.id];
        if (!value) return "";
        return `<tr>
          <td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;width:30%;">${label}</td>
          <td style="padding:2px 8px;">${value}</td>
        </tr>`;
      }).join("");

  const totals = (() => {
    const toplam = (form.satirlar || []).reduce((s, r) => s + (r.subItems || []).reduce((s2, item) => s2 + (parseMoney(item.birimFiyat) || 0) * (parseFloat(item.miktar) || 0), 0), 0);
    const iskonto = parseMoney(form.iskonto) || 0;
    const araToplam = toplam - iskonto;
    const kdv = araToplam * (parseFloat(form.kdvOrani) || 0) / 100;
    return { toplam, iskonto, araToplam, kdv, genelToplam: araToplam + kdv };
  })();

  const n = (val) => {
    const num = typeof val === "number" ? val : parseMoney(val);
    if ((!num && num !== 0) || val === "" || val === null || val === undefined) return "";
    return num.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const fmt2 = (val) => { const s = n(val); return s ? `${s} ${curLabel}` : "—"; };
  const fmt2TL = (val) => { const num = parseMoney(val); return num ? `${num.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL` : ""; };

  const companyName = firmaKimligi(f, form.tarih, "ALTUNTAŞ MAKİNA SANAYİ").evrakUnvani; // spec 0166 R3
  const companyAddr = f.adres || "Topçular mah. Keresteciler sit. İşgören sok. No:33/2-3 Eyüp / İSTANBUL";
  const companyLoc = [f.city, f.country].filter(Boolean).join(", "); // Şehir, Ülke sırası
  const companyPhone = f.phone || "";
  const companyEmail = f.email || "";

  // ── HEADER ─────────────────────────────────────────────────────────────────
  const enProforma = !isTR && isProforma;
  const header = `
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
    <tr>
      <td style="vertical-align:top;padding-right:20px;">
        <img src="${LOGO}" style="height:56px;object-fit:contain;display:block;" alt="logo" />
        ${firmaBlok({ unvan: companyName, adres: companyAddr, city: f.city, country: f.country, phone: companyPhone, email: companyEmail, web: f.web })}
      </td>
      <td style="text-align:right;vertical-align:middle;white-space:nowrap;">
        <div style="display:inline-block;background:${BRAND};color:#fff;padding:7px 16px;border-radius:6px;text-align:center;">
          <div style="font-size:13px;font-weight:900;letter-spacing:1px;">${L.title}</div>
          ${form.no ? `<div style="font-size:10px;margin-top:3px;opacity:.9;">${form.no}</div>` : ""}
          <div style="font-size:10px;margin-top:3px;opacity:.9;">${fmtTR(form.tarih) || ""}</div>
        </div>
      </td>
    </tr>
  </table>
  <div style="height:3px;background:${BRAND};border-radius:2px;margin-bottom:14px;"></div>`;

  // ── ALICI + BELGE BİLGİLERİ ─────────────────────────────────────────────
  const infoSection = `
  <table style="width:100%;border-collapse:collapse;margin-bottom:10px;font-size:10px;">
    <tr>
      <td style="width:45%;vertical-align:top;padding-right:8px;">
        <div style="background:#f8f9fa;border-radius:6px;border:1px solid #e2e8f0;overflow:hidden;">
          <div style="background:#475569;color:#fff;font-weight:700;font-size:9.5px;letter-spacing:.5px;padding:4px 8px;">${L.docLabel}</div>
          <table style="width:100%;border-collapse:collapse;font-size:10px;">
            ${!isHiddenPrint("belge", "forwarder") ? `<tr>
              <td style="padding:4px 8px 2px;color:#888;font-size:9px;font-weight:600;width:42%;">${fl("belge", "forwarder")}</td>
              <td style="padding:4px 8px 2px;font-weight:700;">${companyName}</td>
            </tr>` : ""}
            ${(form.no || !isProforma) ? `<tr>
              <td style="padding:${!isHiddenPrint("belge", "forwarder") ? "2px" : "4px"} 8px 2px;color:#888;font-size:9px;font-weight:600;width:42%;">${isProforma ? L.proformaNoLabel : L.noLabel}</td>
              <td style="padding:${!isHiddenPrint("belge", "forwarder") ? "2px" : "4px"} 8px 2px;font-weight:700;">${form.no || "—"}</td>
            </tr>` : ""}
            <tr>
              <td style="padding:2px 8px 2px;color:#888;font-size:9px;font-weight:600;">${L.tarihLabel}</td>
              <td style="padding:2px 8px 2px;">${fmtTR(form.tarih) || ""}</td>
            </tr>
            ${!isHiddenPrint("belge", "modelYiliDegeri") ? `<tr>
              <td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${L.modelYiliLabel}</td>
              <td style="padding:2px 8px;">${form.modelYiliDegeri || L.newUnused}</td>
            </tr>` : ""}
            ${form.currency !== "TRY" && form.kur && !isHiddenPrint("belge", "kur") ? `<tr>
              <td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${fl("belge", "kur")}</td>
              <td style="padding:2px 8px;">${form.kur}</td>
            </tr>` : ""}
            ${isProforma && form.teslimYeri && !isHiddenPrint("belge", "teslimYeri") ? `<tr>
              <td style="padding:2px 8px 6px;color:#888;font-size:9px;font-weight:600;vertical-align:top;">${fl("belge", "teslimYeri")}</td>
              <td style="padding:2px 8px 6px;font-size:9.5px;">${form.teslimYeri}</td>
            </tr>` : `<tr><td colspan="2" style="padding:3px;"></td></tr>`}
            ${cfRowsHtml("belge")}
          </table>
        </div>
      </td>
      <td style="width:55%;vertical-align:top;">
        <div style="background:#f8f9fa;border-radius:6px;border:1px solid #e2e8f0;overflow:hidden;">
          <div style="background:${BRAND};color:#fff;font-weight:700;font-size:9.5px;letter-spacing:.5px;padding:4px 8px;">${L.alicrLabel}</div>
          <table style="width:100%;border-collapse:collapse;font-size:10px;">
            <tr>
              <td style="padding:4px 8px 2px;color:#888;font-size:9px;font-weight:600;width:30%;">${L.firmLabel}</td>
              <td style="padding:4px 8px 2px;font-weight:700;font-size:11px;color:#1a1a1a;">${form.firma || "—"}</td>
            </tr>
            ${!isHiddenPrint("alici", "yetkili") || !isHiddenPrint("alici", "tel") ? `<tr>
              <td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${fl("alici", "yetkili")}</td>
              <td style="padding:2px 8px;">${[!isHiddenPrint("alici", "yetkili") ? form.yetkili : "", !isHiddenPrint("alici", "tel") ? form.tel : ""].filter(Boolean).join("  /  ") || "—"}</td>
            </tr>` : ""}
            ${form.authority && !isHiddenPrint("alici", "yetkili") ? `<tr>
              <td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${fl("alici", "yetkili")}</td>
              <td style="padding:2px 8px;">${form.authority}</td>
            </tr>` : ""}
            ${(form.vergiNo || form.vergiDairesi) && !isHiddenPrint("alici", "vergiNo") && !isHiddenPrint("alici", "vergiDairesi") ? `<tr>
              <td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${fl("alici", "vergiNo")}</td>
              <td style="padding:2px 8px;">${[form.vergiNo, form.vergiDairesi].filter(Boolean).join("  /  ")}</td>
            </tr>` : ""}
            ${form.adres && !isHiddenPrint("alici", "adres") ? `<tr>
              <td style="padding:2px 8px 2px;color:#888;font-size:9px;font-weight:600;vertical-align:top;">${fl("alici", "adres")}</td>
              <td style="padding:2px 8px 2px;">${form.adres}</td>
            </tr>` : ""}
            ${(() => {
              const showC = form.country && !isHiddenPrint("alici", "country");
              const showS = form.city && !isHiddenPrint("alici", "city");
              if (!showC && !showS) return `<tr><td colspan="2" style="padding:3px;"></td></tr>`;
              const lbl = showC && showS ? `${fl("alici", "country")} / ${fl("alici", "city")}` : showC ? fl("alici", "country") : fl("alici", "city");
              const cityVal = showS ? (isTR ? form.city : form.city.replace(/İ/g,"I").replace(/ı/g,"i").replace(/Ş/g,"S").replace(/ş/g,"s").replace(/Ğ/g,"G").replace(/ğ/g,"g").replace(/Ç/g,"C").replace(/ç/g,"c")) : "";
              const val = [showC ? (isTR ? form.country : (COUNTRY_EN[form.country] || form.country)) : "", cityVal].filter(Boolean).join(", ");
              return `<tr><td style="padding:2px 8px 6px;color:#888;font-size:9px;font-weight:600;">${lbl}</td><td style="padding:2px 8px 6px;">${val}</td></tr>`;
            })()}
            ${cfRowsHtml("alici")}
          </table>
        </div>
      </td>
    </tr>
  </table>`;

  // ── EN PROFORMA BİLGİ TABLOSU ─────────────────────────────────────────────
  const vergiStr = [form.vergiNo, form.vergiDairesi].filter(Boolean).join(" / ");
  const showModelYiliEN = !isHiddenPrint("belge", "modelYiliDegeri");
  const infoSectionEN = `
  <table style="width:100%;border-collapse:collapse;margin-bottom:10px;font-size:10px;">
    <tr>
      <td style="width:50%;vertical-align:top;padding-right:8px;">
        <div style="background:#f8f9fa;border-radius:6px;border:1px solid #e2e8f0;overflow:hidden;height:100%;">
          <div style="background:#1a1a1a;color:#fff;font-weight:700;font-size:9.5px;letter-spacing:.5px;padding:4px 8px;">FROM</div>
          <table style="width:100%;border-collapse:collapse;font-size:10px;">
            <tr>
              <td style="padding:4px 8px 2px;color:#888;font-size:9px;font-weight:600;width:35%;">COMPANY</td>
              <td style="padding:4px 8px 2px;font-weight:700;font-size:11px;color:#1a1a1a;">${companyName}</td>
            </tr>
            ${form.no ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${L.proformaNoLabel}</td><td style="padding:2px 8px;font-weight:700;">${form.no}</td></tr>` : ""}
            ${companyAddr ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">ADDRESS</td><td style="padding:2px 8px;">${companyAddr}</td></tr>` : ""}
            ${companyLoc ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">COUNTRY / CITY</td><td style="padding:2px 8px;">${companyLoc}</td></tr>` : ""}
            ${companyPhone ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">PHONE</td><td style="padding:2px 8px;">${companyPhone}</td></tr>` : ""}
            ${companyEmail ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">EMAIL</td><td style="padding:2px 8px;">${companyEmail}</td></tr>` : ""}
            ${showModelYiliEN ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${L.modelYiliLabel}</td><td style="padding:2px 8px;">${form.modelYiliDegeri || L.newUnused}</td></tr>` : ""}
            ${form.currency !== "TRY" && form.kur && !isHiddenPrint("belge", "kur") ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">${fl("belge", "kur")}</td><td style="padding:2px 8px;">${form.kur}</td></tr>` : ""}
            ${form.teslimYeri && !isHiddenPrint("belge", "teslimYeri") ? `<tr style="background:#fff;"><td style="padding:2px 8px 4px;color:#888;font-size:9px;font-weight:600;vertical-align:top;">${fl("belge", "teslimYeri")}</td><td style="padding:2px 8px 4px;">${String(form.teslimYeri).replace(/\n/g, "<br>")}</td></tr>` : ""}
          </table>
        </div>
      </td>
      <td style="width:50%;vertical-align:top;">
        <div style="background:#f8f9fa;border-radius:6px;border:1px solid #e2e8f0;overflow:hidden;height:100%;">
          <div style="background:#475569;color:#fff;font-weight:700;font-size:9.5px;letter-spacing:.5px;padding:4px 8px;">BILL TO</div>
          <table style="width:100%;border-collapse:collapse;font-size:10px;">
            <tr>
              <td style="padding:4px 8px 2px;color:#888;font-size:9px;font-weight:600;width:35%;">COMPANY</td>
              <td style="padding:4px 8px 2px;font-weight:700;font-size:11px;color:#1a1a1a;">${form.firma || "—"}</td>
            </tr>
            ${form.adres ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">ADDRESS</td><td style="padding:2px 8px;">${form.adres.replace(/\n/g, "<br>")}</td></tr>` : ""}
            ${(form.country || form.city) ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">COUNTRY / CITY</td><td style="padding:2px 8px;">${[COUNTRY_EN[form.country] || form.country, form.city ? form.city.replace(/İ/g,"I").replace(/ı/g,"i").replace(/Ş/g,"S").replace(/ş/g,"s").replace(/Ğ/g,"G").replace(/ğ/g,"g").replace(/Ç/g,"C").replace(/ç/g,"c") : ""].filter(Boolean).join(", ")}</td></tr>` : ""}
            ${vergiStr ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">TAX ADMIN</td><td style="padding:2px 8px;">${vergiStr}</td></tr>` : ""}
            ${(form.authority || form.yetkili) ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">CONTACT</td><td style="padding:2px 8px;">${form.authority || form.yetkili}</td></tr>` : ""}
            ${form.tel ? `<tr style="background:#fff;"><td style="padding:2px 8px 4px;color:#888;font-size:9px;font-weight:600;">TELEPHONE</td><td style="padding:2px 8px 4px;">${form.tel}</td></tr>` : ""}
          </table>
        </div>
      </td>
    </tr>
  </table>`;

  // ── ÜRÜN TABLOSU ──────────────────────────────────────────────────────────
  const allItems = (form.satirlar || [])
    .flatMap(r => r.subItems || [])
    .filter(item => item.kod || item.makinaAdi || (parseMoney(item.birimFiyat) > 0));
  const rowsHtml = allItems.map((item, i) => {
    const tutar = (parseMoney(item.birimFiyat) || 0) * (parseFloat(item.miktar) || 0);
    const tutarTL = item.tlKarsiligi ? (parseMoney(item.tlKarsiligi) || 0) * (parseFloat(item.miktar) || 0) : null;
    const birimHtml = item.tlKarsiligi
      ? `${fmt2(parseMoney(item.birimFiyat))}<br><span style="font-size:9.5px;color:#777;">(${fmt2TL(item.tlKarsiligi)})</span>`
      : fmt2(parseMoney(item.birimFiyat));
    const tutarHtml = item.tlKarsiligi
      ? `${fmt2(tutar)}<br><span style="font-size:9.5px;color:#777;">(${fmt2TL(tutarTL)})</span>`
      : fmt2(tutar);
    const rowBg = i % 2 === 0 ? "#fff" : "#f8fafc";
    return `
    <tr style="background:${rowBg};">
      <td style="text-align:center;padding:5px 4px;border-bottom:1px solid #e8ecf0;color:#888;font-size:9.5px;">${i + 1}</td>
      <td style="padding:5px 6px;border-bottom:1px solid #e8ecf0;font-weight:700;font-size:9.5px;color:${BRAND};">${item.kod || ""}</td>
      <td style="padding:5px 6px;border-bottom:1px solid #e8ecf0;font-weight:600;font-size:10px;">
        ${item.resim ? `<img src="${item.resim}" style="width:60px;height:45px;object-fit:contain;display:block;margin-bottom:4px;border-radius:4px;border:1px solid #e8ecf0;">` : ""}
        ${item.makinaAdi || ""}
      </td>
      <td style="padding:5px 6px;border-bottom:1px solid #e8ecf0;font-size:9px;color:#444;line-height:1.5;">${(item.tanim || "").replace(/\n/g, "<br>")}</td>
      <td style="text-align:center;padding:5px 4px;border-bottom:1px solid #e8ecf0;font-weight:600;">${item.miktar || 1}</td>
      <td style="text-align:right;padding:5px 8px;border-bottom:1px solid #e8ecf0;white-space:nowrap;">${birimHtml}</td>
      <td style="text-align:right;padding:5px 8px;border-bottom:1px solid #e8ecf0;font-weight:700;white-space:nowrap;">${tutarHtml}</td>
    </tr>`;
  }).join("");

  const totalPrintItems = (form.satirlar || []).reduce((s, r) => s + (r.subItems || []).length, 0);
  const emptyRows = Math.max(0, 3 - totalPrintItems);
  const emptyHtml = Array(emptyRows).fill(`<tr style="background:#fff;"><td colspan="7" style="padding:8px;border-bottom:1px solid #e8ecf0;"></td></tr>`).join("");

  const productTable = `
  <div style="border-radius:8px;border:1px solid #dde3ea;overflow:hidden;margin-bottom:10px;">
    <table style="width:100%;border-collapse:collapse;font-size:10px;">
      <thead>
        <tr style="background:${BRAND};">
          <th style="padding:5px 4px;text-align:center;color:#fff;font-size:9px;font-weight:700;width:4%;">${L.thSira}</th>
          <th style="padding:5px 6px;text-align:left;color:#fff;font-size:9px;font-weight:700;width:9%;">${L.thKod}</th>
          <th style="padding:5px 6px;text-align:left;color:#fff;font-size:9px;font-weight:700;width:17%;">${L.thAd}</th>
          <th style="padding:5px 6px;text-align:left;color:#fff;font-size:9px;font-weight:700;">${L.thTanim}</th>
          <th style="padding:5px 4px;text-align:center;color:#fff;font-size:9px;font-weight:700;width:6%;">${L.thMiktar}</th>
          <th style="padding:5px 8px;text-align:right;color:#fff;font-size:9px;font-weight:700;width:14%;">${L.thBirimFiyat}</th>
          <th style="padding:5px 8px;text-align:right;color:#fff;font-size:9px;font-weight:700;width:14%;">${L.thTutar}</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        ${emptyHtml}
      </tbody>
    </table>
  </div>`;

  // ── TOPLAM KUTUSU ─────────────────────────────────────────────────────────
  const totalsBox = `
  <div style="display:flex;justify-content:flex-end;margin-bottom:10px;">
    <div style="min-width:240px;border-radius:8px;border:1px solid #dde3ea;overflow:hidden;">
      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        ${totals.iskonto > 0 ? `
        <tr style="background:#f8f9fa;">
          <td style="padding:5px 10px;color:#555;font-weight:600;">${L.subtotalLabel}</td>
          <td style="padding:5px 10px;text-align:right;font-weight:600;">${fmt2(totals.toplam)}</td>
        </tr>
        <tr style="background:#f1f5f9;">
          <td style="padding:5px 10px;color:#475569;font-weight:600;">${L.iskontoLabel}</td>
          <td style="padding:5px 10px;text-align:right;color:#475569;font-weight:600;">− ${fmt2(totals.iskonto)}</td>
        </tr>
        <tr style="background:#f8f9fa;">
          <td style="padding:5px 10px;color:#555;font-weight:600;">${L.netLabel}</td>
          <td style="padding:5px 10px;text-align:right;font-weight:600;">${fmt2(totals.araToplam)}</td>
        </tr>` : `
        <tr style="background:#f8f9fa;">
          <td style="padding:5px 10px;color:#555;font-weight:600;">${L.subtotalLabel}</td>
          <td style="padding:5px 10px;text-align:right;font-weight:600;">${fmt2(totals.toplam)}</td>
        </tr>`}
        ${parseFloat(form.kdvOrani) > 0 ? `
        <tr style="background:#f8f9fa;">
          <td style="padding:5px 10px;color:#555;font-weight:600;">${L.kdvLabel}</td>
          <td style="padding:5px 10px;text-align:right;">${fmt2(totals.kdv)}</td>
        </tr>` : ""}
        <tr style="background:${BRAND};">
          <td style="padding:7px 10px;color:#fff;font-weight:800;font-size:11px;">${L.grandLabel}</td>
          <td style="padding:7px 10px;text-align:right;color:#fff;font-weight:900;font-size:12px;">${fmt2(totals.genelToplam)}</td>
        </tr>
      </table>
    </div>
  </div>`;

  // ── NOTLAR / KOŞULLAR (proforma sayfa 1 altı) ─────────────────────────────
  const proformaNotlar = isProforma ? `
  ${(form.not || form.ek) ? `
  <div style="border-radius:6px;border:1px solid #e2e8f0;padding:8px 12px;font-size:9px;color:#444;margin-bottom:8px;line-height:1.6;">
    ${form.not ? `<div><b>${fl("belge", "not")}:</b> ${form.not}</div>` : ""}
    ${form.ek ? `<div style="margin-top:4px;">${form.ek}</div>` : ""}
  </div>` : ""}
  ${(bankalar.some(b => b.bankaAdi || b.swift || b.ibanTL || b.ibanEUR || b.ibanUSD) || form.gtipNo) ? `
  <div style="border-radius:6px;background:#f8f9fa;border:1px solid #e2e8f0;padding:8px 12px;font-size:9.5px;line-height:1.7;">
    <div style="font-weight:700;color:#1a1a1a;font-size:10px;margin-bottom:4px;">${L.bankaBaslik}</div>
    ${bankalar.map((b, bi) => `
      ${bi > 0 ? `<div style="border-top:1px solid #e2e8f0;margin:4px 0;"></div>` : ""}
      ${b.bankaAdi ? `<div style="color:#444;">${b.bankaAdi}</div>` : ""}
      ${b.hesapAdi ? `<div>${L.hesapAdiLabel}: <b>${b.hesapAdi}</b></div>` : ""}
      ${b.swift ? `<div>SWIFT: <b>${b.swift}</b></div>` : ""}
      ${b.ibanTL ? `<div>${L.ibanTLLabel}: <b style="font-family:monospace;">${b.ibanTL}</b></div>` : ""}
      ${b.ibanEUR ? `<div>${L.ibanEURLabel}: <b style="font-family:monospace;">${b.ibanEUR}</b></div>` : ""}
      ${b.ibanUSD ? `<div>${L.ibanUSDLabel}: <b style="font-family:monospace;">${b.ibanUSD}</b></div>` : ""}
    `).join("")}
    ${form.gtipNo ? `<div style="margin-top:4px;border-top:1px solid #e2e8f0;padding-top:4px;">GTIP NO: <b>${form.gtipNo}</b></div>` : ""}
  </div>` : ""}
  ${enProforma ? `<div style="text-align:right;margin-top:12px;"><img src="${LOGO}" style="height:48px;object-fit:contain;" alt="logo" /></div>` : ""}` : "";

  // ── GENEL ŞARTLAR NOTU (teklif sayfa 1 altı) ──────────────────────────────
  const activeSartlar = (() => {
    const saved = evrakFormConfig?.teklif?.sartlar;
    if (saved && saved.length > 0) return saved.map(s => isTR ? (s.TR || s.EN || "") : (s.EN || s.TR || ""));
    return [L.sart1, L.sart2, L.sart3];
  })().filter(Boolean);

  const notAltText = (() => {
    const alt = evrakFormConfig?.[docType]?.notAlt;
    if (alt) return isTR ? (alt.TR || alt.EN || "") : (alt.EN || alt.TR || "");
    return L.notAlt;
  })();

  const teklifSartlar = !isProforma ? `
  <div style="border-top:2px solid #e2e8f0;margin-top:6px;padding-top:8px;font-size:10px;color:#64748b;line-height:1.7;">
    <b style="color:#475569;">${L.sartlarBaslik}:</b>
    ${activeSartlar.map(s => `<span style="display:inline-block;margin-right:12px;">• ${s}</span>`).join("")}
  </div>` : "";

  const proformaKase = isProforma && kaseResmi
    ? `<div style="margin-top:24px;text-align:right;"><img src="${guvenliKase(kaseResmi)}" style="max-height:80px;max-width:150px;object-fit:contain;" alt="kaşe"></div>`
    : "";
  const page1 = header + (enProforma ? infoSectionEN : infoSection) + productTable + totalsBox + proformaNotlar + teklifSartlar + proformaKase;

  // ── SAYFA 2 (sadece teklif) ───────────────────────────────────────────────
  const page2 = !isProforma ? `
  <div style="page-break-before:always;">
    ${header}

    <div style="font-size:12px;font-weight:800;color:${BRAND};border-bottom:2px solid ${BRAND};padding-bottom:4px;margin-bottom:10px;">${L.koşullarBaslik}</div>

    <table style="width:100%;border-collapse:collapse;font-size:10px;border-radius:8px;overflow:hidden;border:1px solid #dde3ea;margin-bottom:14px;">
      ${[
        !isHiddenPrint("kosullar", "odemeSekli") && [fl("kosullar", "odemeSekli"), form.odemeSekli],
        [L.iskontoRow, totals.iskonto > 0 ? fmt2(totals.iskonto) : "—"],
        !isHiddenPrint("kosullar", "teslimSekli") && [fl("kosullar", "teslimSekli"), form.teslimSekli],
        !isHiddenPrint("kosullar", "teslimSuresi") && [fl("kosullar", "teslimSuresi"), form.teslimSuresi],
        !isHiddenPrint("kosullar", "teslimTarihi") && [fl("kosullar", "teslimTarihi"), form.teslimTarihi ? fmtTR(form.teslimTarihi) : ""],
        !isHiddenPrint("kosullar", "teslimYeri") && [fl("kosullar", "teslimYeri"), form.teslimYeri],
        !isHiddenPrint("kosullar", "teklifGecerlilik") && [fl("kosullar", "teklifGecerlilik"), form.teklifGecerlilik],
        !isHiddenPrint("kosullar", "kur") && [fl("kosullar", "kur"), form.kur],
        !isHiddenPrint("kosullar", "not") && [fl("kosullar", "not"), form.not],
        ...(evrakFormConfig?.teklif?.customFields || [])
          .filter(cf => cf.section === "kosullar" && form.customFieldValues?.[cf.id])
          .map(cf => [(!isTR && cf.label.EN) ? cf.label.EN : cf.label.TR, form.customFieldValues[cf.id]]),
      ].filter(row => row && row[1]).map(([label, val], i) => `
      <tr style="background:${i % 2 === 0 ? "#f8f9fa" : "#fff"};">
        <td style="padding:6px 10px;font-weight:700;color:#475569;font-size:10px;width:28%;border-right:1px solid #e2e8f0;">${label}</td>
        <td style="padding:6px 10px;color:#1a1a1a;">${val}</td>
      </tr>`).join("")}
    </table>

    <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
      <tr>
        <td style="width:50%;padding-right:10px;vertical-align:top;">
          <div style="border-radius:8px;border:2px solid ${BRAND};padding:10px 12px;">
            <div style="font-weight:800;font-size:10px;color:${BRAND};margin-bottom:8px;">${L.onayBaslik}</div>
            <div style="font-size:9px;color:#888;margin-bottom:6px;">${L.onayAlt}</div>
            <div style="height:40px;"></div>
            <div style="border-bottom:1px solid #999;margin-top:4px;"></div>
          </div>
        </td>
        <td style="width:50%;padding-left:10px;vertical-align:top;">
          ${bankalar.length > 0 ? `
          <div style="border-radius:8px;background:#f8f9fa;border:1px solid #e2e8f0;padding:10px 12px;">
            <div style="font-weight:800;font-size:10px;color:#1a1a1a;margin-bottom:8px;">${L.bankaBaslik}</div>
            ${bankalar.map((b, bi) => `
              ${bi > 0 ? `<div style="border-top:1px solid #e2e8f0;margin:4px 0;"></div>` : ""}
              ${b.bankaAdi ? `<div style="font-size:9px;color:#444;margin-bottom:2px;">${b.bankaAdi}${b.swift ? `  ·  SWIFT: <b>${b.swift}</b>` : ""}</div>` : ""}
              ${b.hesapAdi ? `<div style="font-size:9px;margin-bottom:2px;">${L.hesapAdiLabel}: <b>${b.hesapAdi}</b></div>` : ""}
              ${b.ibanTL ? `<div style="font-size:9px;margin-bottom:2px;">${L.ibanTLLabel}: <b style="font-family:monospace;">${b.ibanTL}</b></div>` : ""}
              ${b.ibanEUR ? `<div style="font-size:9px;margin-bottom:2px;">${L.ibanEURLabel}: <b style="font-family:monospace;">${b.ibanEUR}</b></div>` : ""}
              ${b.ibanUSD ? `<div style="font-size:9px;">${L.ibanUSDLabel}: <b style="font-family:monospace;">${b.ibanUSD}</b></div>` : ""}
            `).join("")}
          </div>` : ""}
          ${kaseResmi ? `<div style="margin-top:10px;text-align:right;"><img src="${guvenliKase(kaseResmi)}" style="max-height:80px;max-width:150px;object-fit:contain;" alt="kaşe"></div>` : ""}
        </td>
      </tr>
    </table>

    <div style="font-size:10px;color:#94a3b8;text-align:center;border-top:1px solid #e2e8f0;padding-top:8px;">${notAltText}</div>
  </div>` : "";

  return `<!DOCTYPE html><html lang="${isTR ? "tr" : "en"}"><head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; margin: 0; padding: 20px; color: #1a1a1a; background: #fff; }
    @media print {
      @page { margin: 10mm 12mm; size: A4; }
      body { padding: 0; }
    }
  </style>
  </head><body>
  ${page1}
  ${page2}
  </body></html>`;
}

export function buildFaturaHtml(fatura, factory, total, logoB64, kaseResmi = "", faturaT = {}, faturaCfg = null) {
  // Kullanıcı verisi tek noktadan HTML-güvenli hale getirilir (bkz. escDeep)
  fatura = escDeep(fatura); factory = escDeep(factory); faturaT = escDeep(faturaT || {}); faturaCfg = escDeep(faturaCfg);
  const L = { ...DEFAULT_FATURA_TRANSLATIONS, ...faturaT };
  const f = factory || {};
  // Yurt dışı faturaya özel firma adı: yalnızca burada kullanılır (teklif/proforma etkilenmez).
  // Boş ise normal evrak firma adına düşer (geriye dönük uyumlu).
  // Spec 0166 R10/2: zincir okuma yolunda çözülür, kimlik faturanın tarihinden.
  const faturaKimligi = firmaKimligi(f, fatura.tarih, "Altuntaş Makina");
  const faturaFirma = faturaKimligi.faturaUnvani;
  const cur = fatura.currency || "USD";
  const fmt2 = (n) => (parseMoney(n) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amountWords = numberToWordsEN(total, cur);
  const isH = (section, key) => (faturaCfg?.hiddenFields?.[section] || []).includes(key);

  // Banka bilgileri — factory.bankalar'dan (teklif/proforma ile aynı kaynak)
  const bankalar = (Array.isArray(f.bankalar) && f.bankalar.length > 0)
    ? f.bankalar
    : (f.bankaAdi || f.hesapAdi || f.swift || f.ibanTL || f.ibanEUR || f.ibanUSD)
      ? [{ bankaAdi: f.bankaAdi, hesapAdi: f.hesapAdi, swift: f.swift, ibanTL: f.ibanTL, ibanEUR: f.ibanEUR, ibanUSD: f.ibanUSD }]
      : [];
  const bankHtml = bankalar.map((b, bi) => `
    ${bi > 0 ? `<div style="border-top:1px solid #e2e8f0;margin:5px 0;"></div>` : ""}
    ${b.bankaAdi ? `<div>${b.bankaAdi}</div>` : ""}
    ${b.swift ? `<div>SWIFT: <b>${b.swift}</b></div>` : ""}
    ${b.hesapAdi ? `<div>Account Name: <b>${b.hesapAdi}</b></div>` : ""}
    ${b.ibanTL  ? `<div>IBAN (TRY): <b style="font-family:monospace;">${b.ibanTL}</b></div>` : ""}
    ${b.ibanEUR ? `<div>IBAN (EUR): <b style="font-family:monospace;">${b.ibanEUR}</b></div>` : ""}
    ${b.ibanUSD ? `<div>IBAN (USD): <b style="font-family:monospace;">${b.ibanUSD}</b></div>` : ""}
  `).join("");

  const hasSeriNo = (fatura.satirlar || []).some(r => r.seriNo);

  const itemRows = (fatura.satirlar || []).filter(r => r.model || r.aciklama).map((r, i) => {
    const adet = parseFloat(r.adet) || 0;
    const fiyat = parseMoney(r.birimFiyat) || 0;
    const tutar = adet * fiyat;
    const desc = r.aciklama || "";
    const modelCode = r.model ? `<b style="font-family:monospace;font-size:9px;">${r.model}</b>${desc ? "<br>" : ""}` : "";
    const tanimHtml = r.tanim ? `<div style="font-size:8.5px;color:#64748b;line-height:1.5;">${String(r.tanim).replace(/\n/g, "<br>")}</div>` : "";
    const resimHtml = r.resim ? `<img src="${r.resim}" style="width:90px;height:68px;object-fit:contain;display:block;border-radius:4px;border:1px solid #e8ecf0;">` : "";
    const bg = i % 2 === 0 ? "#fff" : "#f8fafc";
    return `<tr style="background:${bg};">
      <td style="padding:5px 8px;border-bottom:1px solid #e8ecf0;text-align:center;color:#888;font-size:9.5px;vertical-align:top;">${i + 1}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e8ecf0;vertical-align:top;">
        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div style="flex-shrink:0;${resimHtml ? "width:90px;" : "max-width:140px;"}text-align:center;">
            ${resimHtml}
            <div style="${resimHtml ? "margin-top:4px;" : ""}font-size:10px;font-weight:600;line-height:1.35;">${modelCode}${desc}</div>
          </div>
          ${tanimHtml ? `<div style="flex:1;min-width:0;text-align:center;"><div style="display:inline-block;text-align:left;">${tanimHtml}</div></div>` : ""}
        </div>
      </td>
      ${hasSeriNo ? `<td style="padding:5px 8px;border-bottom:1px solid #e8ecf0;text-align:center;font-family:monospace;font-size:9.5px;vertical-align:top;">${r.seriNo || "—"}</td>` : ""}
      <td style="padding:5px 8px;border-bottom:1px solid #e8ecf0;text-align:center;vertical-align:top;">${r.adet || 1}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e8ecf0;text-align:right;vertical-align:top;white-space:nowrap;">${cur} ${fmt2(fiyat)}</td>
      <td style="padding:5px 8px;border-bottom:1px solid #e8ecf0;text-align:right;font-weight:700;vertical-align:top;white-space:nowrap;">${cur} ${fmt2(tutar)}</td>
    </tr>`;
  }).join("");

  const packingParts = [
    !isH("paketleme", "paketAdedi") && fatura.paketAdedi ? `${fatura.paketAdedi} Package` : "",
    !isH("paketleme", "brutAgirlik") && fatura.brutAgirlik ? `Gross Weight: ${fatura.brutAgirlik}` : "",
    !isH("paketleme", "olculer") && fatura.olculer ? `Dim: ${fatura.olculer}` : "",
  ].filter(Boolean);
  const packingText = packingParts.join(" / ");

  const logo = logoB64 ? `<img src="${logoB64}" style="height:56px;object-fit:contain;" alt="logo">` : "";
  const fromLines = [faturaKimligi.evrakUnvani, f.adres || f.address || "", [f.city, f.country].filter(Boolean).join(", "), f.phone || "", f.email || ""].filter(Boolean).join("<br>");
  const toLines = [
    fatura.firma || "—",
    !isH("alici", "adres") && fatura.adres ? fatura.adres.replace(/\n/g, "<br>") : "",
    !isH("alici", "ulke") || !isH("alici", "sehir") ? [!isH("alici", "ulke") ? (COUNTRY_EN[fatura.ulke] || fatura.ulke) : "", !isH("alici", "sehir") ? fatura.sehir : ""].filter(Boolean).join(", ") : "",
    !isH("alici", "vatId") && fatura.vatId ? `VAT ID: ${fatura.vatId}` : "",
    !isH("alici", "localTaxNo") && fatura.localTaxNo ? `Local Tax Number: ${fatura.localTaxNo}` : "",
  ].filter(Boolean).join("<br>");
  const tarihEN = fatura.tarih ? new Date(fatura.tarih + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

  // Özel alan satırları (fatura nesnesinde `_cf_<id>` anahtarlarıyla saklanır)
  const cfRows = (faturaCfg?.customFields || []).map(cf => {
    const val = fatura[`_cf_${cf.id}`] ?? "";
    if (!val) return "";
    const label = cf.label.EN || cf.label.TR || "";
    return `<div style="margin-bottom:10px;"><div class="lbl">${label}</div><div class="val">${val}</div></div>`;
  }).join("");

  return `<!DOCTYPE html><html lang="en"><head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; margin: 0; padding: 20px; color: #1a1a1a; background: #fff; }
    @media print { @page { margin: 10mm 12mm; size: A4; } body { padding: 0; } }
    table.items { width: 100%; border-collapse: collapse; }
    table.items th { background: #1a1a1a; color: #fff; padding: 5px 8px; font-size: 9px; text-transform: uppercase; letter-spacing: .5px; }
    .lbl { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; color: #888; margin-bottom: 3px; }
    .val { font-size: 10.5px; line-height: 1.6; }
  </style></head><body>
  <table style="width:100%;margin-bottom:16px;">
    <tr>
      <td style="vertical-align:top;">${logo}${firmaBlok(unvanliFirma(f, faturaFirma), 12)}</td>
      <td style="text-align:right;vertical-align:top;">
        <div style="font-size:22px;font-weight:900;letter-spacing:2px;color:#1a1a1a;">${L.title}</div>
        <div style="margin-top:4px;font-size:10px;">
          <span class="lbl">${L.invoiceNoLabel}:&nbsp;</span><b>${fatura.no || "—"}</b>&emsp;
          <span class="lbl">${L.dateLabel}:&nbsp;</span><b>${tarihEN}</b>
        </div>
      </td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:10px;">
    <tr>
      <td style="width:50%;vertical-align:top;padding-right:8px;">
        <div style="background:#f8f9fa;border-radius:6px;border:1px solid #e2e8f0;overflow:hidden;height:100%;">
          <div style="background:#1a1a1a;color:#fff;font-weight:700;font-size:9.5px;letter-spacing:.5px;padding:4px 8px;">${L.fromLabel}</div>
          <table style="width:100%;border-collapse:collapse;font-size:10px;">
            <tr>
              <td style="padding:4px 8px 2px;color:#888;font-size:9px;font-weight:600;width:35%;">COMPANY</td>
              <td style="padding:4px 8px 2px;font-weight:700;font-size:11px;color:#1a1a1a;">${faturaFirma}</td>
            </tr>
            ${(f.adres || f.address) ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">ADDRESS</td><td style="padding:2px 8px;">${String(f.adres || f.address).replace(/\n/g, "<br>")}</td></tr>` : ""}
            ${[f.city, f.country].filter(Boolean).length ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">COUNTRY / CITY</td><td style="padding:2px 8px;">${[f.city, f.country].filter(Boolean).join(", ")}</td></tr>` : ""}
            ${f.phone ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">PHONE</td><td style="padding:2px 8px;">${f.phone}</td></tr>` : ""}
            ${f.email ? `<tr><td style="padding:2px 8px 4px;color:#888;font-size:9px;font-weight:600;">EMAIL</td><td style="padding:2px 8px 4px;">${f.email}</td></tr>` : ""}
          </table>
        </div>
      </td>
      <td style="width:50%;vertical-align:top;">
        <div style="background:#f8f9fa;border-radius:6px;border:1px solid #e2e8f0;overflow:hidden;height:100%;">
          <div style="background:#475569;color:#fff;font-weight:700;font-size:9.5px;letter-spacing:.5px;padding:4px 8px;">${L.billToLabel}</div>
          <table style="width:100%;border-collapse:collapse;font-size:10px;">
            <tr>
              <td style="padding:4px 8px 2px;color:#888;font-size:9px;font-weight:600;width:35%;">COMPANY</td>
              <td style="padding:4px 8px 2px;font-weight:700;font-size:11px;color:#1a1a1a;">${fatura.firma || "—"}</td>
            </tr>
            ${!isH("alici", "adres") && fatura.adres ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">ADDRESS</td><td style="padding:2px 8px;">${fatura.adres.replace(/\n/g, "<br>")}</td></tr>` : ""}
            ${(!isH("alici", "ulke") || !isH("alici", "sehir")) && (fatura.ulke || fatura.sehir) ? `<tr><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">COUNTRY / CITY</td><td style="padding:2px 8px;">${[!isH("alici", "ulke") ? (COUNTRY_EN[fatura.ulke] || fatura.ulke) : "", !isH("alici", "sehir") ? fatura.sehir : ""].filter(Boolean).join(", ")}</td></tr>` : ""}
            ${!isH("alici", "vatId") && fatura.vatId ? `<tr style="background:#fff;"><td style="padding:2px 8px;color:#888;font-size:9px;font-weight:600;">VAT ID</td><td style="padding:2px 8px;">${fatura.vatId}</td></tr>` : ""}
            ${!isH("alici", "localTaxNo") && fatura.localTaxNo ? `<tr><td style="padding:2px 8px 4px;color:#888;font-size:9px;font-weight:600;">LOCAL TAX NO</td><td style="padding:2px 8px 4px;">${fatura.localTaxNo}</td></tr>` : ""}
          </table>
        </div>
      </td>
    </tr>
  </table>

  <table class="items" style="margin-bottom:14px;">
    <thead><tr>
      <th style="text-align:center;width:32px;">#</th>
      <th style="text-align:left;">${L.thDescription}</th>
      ${hasSeriNo ? `<th style="text-align:center;width:110px;">${L.thSerialNo}</th>` : ""}
      <th style="text-align:center;width:50px;">${L.thQty}</th>
      <th style="text-align:right;width:130px;">${L.thUnitPrice}</th>
      <th style="text-align:right;width:130px;">${L.thAmount}</th>
    </tr></thead>
    <tbody>${itemRows}</tbody>
  </table>

  <table style="width:100%;margin-bottom:14px;">
    <tr>
      <td style="vertical-align:top;padding-right:16px;width:55%;">
        ${!isH("belge", "payment") && fatura.payment ? `<div style="margin-bottom:8px;"><div class="lbl">${L.paymentLabel}</div><div class="val">${fatura.payment}</div></div>` : ""}
        ${!isH("belge", "delivery") && fatura.delivery ? `<div style="margin-bottom:8px;"><div class="lbl">${L.deliveryLabel}</div><div class="val">${fatura.delivery}</div></div>` : ""}
        ${packingText ? `<div style="margin-bottom:8px;"><div class="lbl">${L.packingLabel}</div><div class="val">${packingText}</div></div>` : ""}
        ${!isH("belge", "gtipNo") && fatura.gtipNo ? `<div style="margin-bottom:8px;"><div class="lbl">${L.gtipLabel}</div><div class="val">${fatura.gtipNo}</div></div>` : ""}
        ${!isH("belge", "origin") && fatura.origin ? `<div style="margin-bottom:8px;"><div class="lbl">${L.originLabel}</div><div class="val">${fatura.origin}</div></div>` : ""}
        ${!isH("belge", "kur") && fatura.kur ? `<div style="margin-bottom:8px;"><div class="lbl">${L.exchangeRateLabel}</div><div class="val">${fatura.kur}</div></div>` : ""}
        ${!isH("paketlemeNot", "not") && !isH("paketleme", "not") && fatura.not ? `<div style="margin-bottom:8px;"><div class="lbl">${L.notesLabel}</div><div class="val">${fatura.not}</div></div>` : ""}
        ${cfRows}
      </td>
      <td style="vertical-align:top;">
        ${bankHtml ? `<div style="margin-bottom:12px;"><div class="lbl">${L.bankLabel}</div><div class="val" style="font-size:9.5px;">${bankHtml}</div></div>` : ""}
        <div style="border-top:2px solid #1a1a1a;padding-top:8px;text-align:right;">
          <div style="font-size:9.5px;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px;">${L.totalLabel}</div>
          <div style="font-size:18px;font-weight:900;">${cur} ${fmt2(total)}</div>
          <div style="font-size:9px;color:#555;font-style:italic;margin-top:4px;">${amountWords}</div>
        </div>
        ${kaseResmi ? `<div style="margin-top:24px;text-align:right;"><img src="${guvenliKase(kaseResmi)}" style="max-height:80px;max-width:150px;object-fit:contain;" alt="kaşe"></div>` : ""}
      </td>
    </tr>
  </table>
  </body></html>`;
}

// ── Aylık Faaliyet Raporu ─────────────────────────────────────────────────────
// Finance.jsx hesaplanmış özet verir; burada yalnızca sunum yapılır (escDeep ile güvenli)
export function buildAylikRaporHtml(rapor, factory) {
  rapor = escDeep(rapor); factory = escDeep(factory);
  // TRY, raporda "TL" olarak gösterilir (kullanıcı isteği); diğer para birimleri kendi koduyla.
  // Rakam ile para birimi hiçbir zaman ayrı satıra düşmesin (dar sütunlarda "150.875 / TL" kırılıyordu):
  // her tutar tek bir nowrap span'ı. Metin içeriği "150.875 TL" olarak değişmez.
  const paraSatir = (obj) => Object.entries(obj || {}).filter(([, v]) => v > 0)
    .map(([cur, v]) => `<span style="white-space:nowrap">${sayi(v)} ${cur === "TRY" ? "TL" : cur}</span>`).join(" + ") || "—";
  // Önceki ay karşılaştırma eki: satır değerinin yanına küçük gri "geçen ay: X"
  const o = rapor.onceki || null;
  const ga = gecenAyEki(o);

  const modelRows = (rapor.modelKirilimi || []).map(m =>
    `<tr><td style="padding:3px 8px 3px 0;font-size:11px;">${m.model}</td><td style="padding:3px 8px;font-size:11px;text-align:right;">${m.adet} adet</td><td style="padding:3px 0;font-size:11px;text-align:right;color:#475569;">${paraSatir(m.gelir)}</td></tr>`).join("");
  const saticiRows = (rapor.satisYapanKirilimi || []).map(x =>
    `<tr><td style="padding:3px 8px 3px 0;font-size:11px;">${x.ad}</td><td style="padding:3px 8px;font-size:11px;text-align:right;">${x.adet} adet</td></tr>`).join("");
  const servisRows = (rapor.servisKirilimi || []).map(x =>
    `<tr><td style="padding:3px 8px 3px 0;font-size:11px;">${x.tip}</td><td style="padding:3px 8px;font-size:11px;text-align:right;">${x.adet}</td></tr>`).join("");
  const tahsilatYontemRows = (rapor.tahsilatYontemKirilimi || []).map(x =>
    `<tr><td style="padding:3px 8px 3px 0;font-size:11px;">${x.yontem}</td><td style="padding:3px 8px;font-size:11px;text-align:right;color:#64748b;">${x.adet} kayıt</td><td style="padding:3px 0;font-size:11px;text-align:right;font-weight:700;">${paraSatir(x.tutar)}</td></tr>`).join("");

  // Spec 0170 R7, R7/2, R16 (Karar 43): satışa bağlı olmayan gelirler kendi kutusunda, gelir başlıklarından sonra ve TAHSİLAT'tan
  // önce; yalnız ayda kayıt varken. Yalnız tür adı ve tutar basılır, açıklama motor alanında hiç yoktur.
  const dg = rapor.digerGelir || null;
  const dgPara = (k) => paraSatir({ TRY: (Number(k) || 0) / 100 });
  const digerGelirKutusu = dg ? bolum("DİĞER GELİRLER", `${dgPara(dg.toplamK)} · KDV'siz`, `
    ${rozetSatiri(rozet("KDV'siz", "haric"), rozet(rapor.ayEtiketi, ""))}
    <div style="font-size:10px;color:#475569;margin-bottom:8px;line-height:1.5;">Satışa bağlı olmayan gelirler (SGK teşviki, hibe, prim). Satış tutarlarına ve KDV özetine girmez.</div>
    <table>
      ${(dg.turler || []).map(t => st(t.ad, `${t.adet} kayıt · ${dgPara(t.tutarK)}`)).join("")}
      ${st("Toplam", `${dg.adet} kayıt · ${dgPara(dg.toplamK)}${ga(o?.digerGelir ? dgPara(o.digerGelir.toplamK) : "—")}`)}
    </table>`) : "";

  // Spec 0171 R11, R11/2, R10 (AC-12, AC-51, AC-52): satıştan iade kendi kutusunda, gelir başlıklarından sonra ve TAHSİLAT'tan
  // önce; yalnız ayda kayıt varken. Rakamlar motorun satistanIade nesnesinden; kutu yeniden hesaplamaz.
  const ia = rapor.satistanIade || null;
  const iadeKutusu = ia ? bolum("SATIŞTAN İADE", `${ia.adet} makina · ${paraSatir(ia.net)}`, `
    ${rozetSatiri(rozet(rapor.ayEtiketi, ""))}
    <div style="font-size:10px;color:#475569;margin-bottom:8px;line-height:1.5;">İade kendi ayında ciro ve KDV'den düşülür; satışın ayı ve fatura tipi kırılımları değişmez.</div>
    <table>
      ${st("İade edilen makina", `${ia.adet} adet`)}
      ${st("İade tutarı (KDV hariç)", paraSatir(ia.net))}
      ${st("İade KDV'si (bu ay doğan KDV'den düşülen)", paraSatir(ia.kdv))}${ia.aliciBeyan ? st("Alıcının beyanından düşen KDV (tevkifat)", `-${paraSatir(ia.aliciBeyan)}`) : ""}${ia.ertelenen ? st("Tecil edilen KDV'den düşen (ihraç kayıtlı)", `-${paraSatir(ia.ertelenen)}`) : ""}
    </table>${detayTablo("İADE EDİLEN MAKİNALAR", ["Firma", "İade tarihi", "Model", "Fatura", "Tutar", "KDV"],
      (ia.detay || []).map(d => [d.satisSilinmis ? `${d.firma} (satışı silinmiş)` : d.firma, gun(d.tarih), d.model, d.faturaTipi, paraSatir({ [d.paraBirimi]: d.net }), paraSatir({ [d.paraBirimi]: d.kdv })]),
      ["left", "left", "left", "left", "right", "right"])}`) : "";
  const iadeKdvSatiri = ia ? st("Satıştan iade KDV'si (düşüldü)", `-${paraSatir(ia.kdv)}`) : "";
  const iadeDipnot = ia ? `<div style="font-size:9.5px;color:#64748b;margin-top:4px;">Bu ay doğan KDV'den satıştan iadelerin KDV'si düşüldü.</div>` : "";

  // ── Firma firma detay tabloları ──
  // Spec 0184 R19: fatura tarihi olay tarihinden farklı satırın tarih hücresinde ibare (motorun `faturaIbaresi` alanı; yoksa hücre
  // bugünküyle birebir).
  const gunIb = (r) => gun(r.tarih) + (r.faturaIbaresi ? `<div style="font-size:9px;color:#64748b;">${r.faturaIbaresi}</div>` : "");
  // Detay tablosu: başlık + kolon başlıkları + satırlar (hücreler HTML). Boşsa hiç basılmaz.

  const satisDetayTablo = detayTablo("SATILAN MAKİNALAR (firma firma · eskiden yeniye)", ["Firma", "Tarih", "Model", "Fatura", "Tutar"],
    (rapor.satisDetay || []).map(r => [r.firma, gunIb(r), r.model, r.faturaTipi, paraSatir(r.tutar)]), ["left", "left", "left", "left", "right"]);
  const extraKalipDetayTablo = detayTablo("EXTRA KALIP ALAN FİRMALAR (eskiden yeniye)", ["Firma", "Tarih", "Teslim", "Adet", "Tutar"],
    (rapor.extraKalipDetay || []).map(r => [r.firma, gunIb(r), r.teslimSekli, r.adet, paraSatir(r.tutar)]), ["left", "left", "left", "right", "right"]);
  const yedekKargoDetayTablo = detayTablo("YEDEK PARÇA ALAN FİRMALAR (eskiden yeniye)", ["Alıcı", "Tarih", "Tür", "Teslim", "Miktar", "Tutar", "KDV", "Durum"],
    (rapor.yedekKargoDetay || []).map(r => [r.firma, gunIb(r), r.aliciTuru, r.teslimSekli, r.miktar, paraSatir(r.tutar), paraSatir(r.kdv), r.ucretsiz ? UCRETSIZ_IBARESI : r.odendi ? "Ödendi" : "Ödenmedi"]), ["left", "left", "left", "left", "right", "right", "right", "left"]); // spec 0095 AC-38
  // Bakım onarım Durum sütunu: kredi kartıyla ödenen kayıt "Ödendi" ama para blokajda ise bunu
  // belirt (yöntem + hesaba geçiş günü) — müşteri "ödendi yazıyor, giren parada neden yok" sormasın.
  const servisDurum = (r) => {
    if (r.ucretsiz) return "Ücretsiz";
    if (!r.odendi) return "Ödenmedi";
    if (r.yontem === "Kredi Kartı") return r.kkBlokajda ? `Ödendi · Kredi Kartı (blokajda, hesaba geçiş ${gun(r.kkHesabaGecis) || "—"})` : "Ödendi · Kredi Kartı";
    return "Ödendi";
  };
  const anlasmaliParcaDetayTablo = detayTablo("ANLAŞMALI SERVİSLERE PARÇA (firma firma · eskiden yeniye)", ["Müşteri Firma", "Tarih", "Servis Firması", "Parça Ücreti", "KDV", "Durum"],
    (rapor.anlasmaliParcaDetay || []).map(r => [r.firma, gunIb(r), r.servisFirma, paraSatir(r.tutar), paraSatir(r.kdv), servisDurum(r)]), ["left", "left", "left", "right", "right", "left"]);
  const servisDetayTablo = detayTablo("BAKIM ONARIM VERİLEN FİRMALAR (eskiden yeniye)", ["Firma", "Tarih", "Tip", "İşçilik", "Parça", "KDV", "Durum"],
    (rapor.servisDetay || []).map(r => [r.firma, gunIb(r), r.tip, paraSatir(r.iscilik), paraSatir(r.parca), paraSatir(r.kdv), servisDurum(r)]), ["left", "left", "left", "right", "right", "right", "left"]);
  const tahsilatDetayTablo = detayTablo("KİMDEN TAHSİL EDİLDİ (eskiden yeniye)", ["Firma", "Yöntem", "Tarih", "Tutar"],
    (rapor.tahsilatDetay || []).map(r => [r.firma, r.yontem, gun(r.tarih), paraSatir(r.tutar)]), ["left", "left", "left", "right"]);
  const bekleyenCekDetayTablo = detayTablo("VADESİ BEKLEYEN ÇEKLER", ["Firma", "Vade", "Tutar"],
    (rapor.bekleyenCekDetay || []).map(r => [r.firma, gun(r.vadeTarihi), paraSatir(r.tutar)]), ["left", "left", "right"]);
  const alacakDetayTablo = detayTablo("BORÇLU FİRMALAR", ["Firma", "Kaynak", "Açık Borç"],
    (rapor.alacakDetay || []).map(r => [r.firma, (r.kaynaklar || []).join(", "), paraSatir(r.tutar)]), ["left", "left", "right"]);
  const teklifDetayTablo = detayTablo("VERİLEN TEKLİFLER (firma firma · eskiden yeniye)", ["Firma", "Durum", "Tarih", "Tutar"],
    (rapor.teklifDetay || []).map(r => [r.firma, r.durum, gun(r.tarih), paraSatir(r.tutar)]), ["left", "left", "left", "right"]);

  // ── Kırılım tabloları: fatura tipi / teslim şekli / onarım yeri / yaşlandırma ──
  const faturaTablo = (baslik, arr) => detayTablo(baslik, ["Fatura Tipi", "Adet", "Net", "KDV"],
    (arr || []).map(x => [x.faturaTipi, x.adet, paraSatir(x.net), paraSatir(x.kdv)]), ["left", "right", "right", "right"]);
  const TESLIM_AD = { kargo: "Kargo", fabrikaTeslim: "Fabrika Teslim", gonderilmedi: "Panoya gönderilmedi" };
  const teslimTablo = (baslik, map, adetEt) => detayTablo(baslik, ["Teslim Şekli", adetEt || "Adet", "Net", "KDV"],
    ["kargo", "fabrikaTeslim", "gonderilmedi"].filter(k => map && map[k]).map(k => [TESLIM_AD[k], map[k].adet, paraSatir(map[k].net), paraSatir(map[k].kdv)]), ["left", "right", "right", "right"]);
  const onarimYeriTablo = detayTablo("ONARIM YERİ KIRILIMI", ["Onarım Yeri", "Adet", "Net gelir"],
    (rapor.onarimYeriKirilimi || []).map(x => [x.yer, x.adet, paraSatir(x.net)]), ["left", "right", "right"]);
  const yasToplam = (rapor.alacakYaslandirma || []).reduce((s, x) => { for (const c in (x.tutar || {})) s[c] = (s[c] || 0) + x.tutar[c]; return s; }, {});
  const yasPay = (t) => { const tp = yasToplam.TRY || 0, v = (t.tutar || {}).TRY || 0; return tp ? `%${Math.round(v / tp * 100)}` : "—"; };
  const yaslandirmaTablo = detayTablo("YAŞLANDIRMA (borcun yaşına göre)", ["Yaş aralığı", "Firma", "Tutar", "Pay"],
    (rapor.alacakYaslandirma || []).map(x => [x.aralik, x.firma, paraSatir(x.tutar), yasPay(x)]), ["left", "right", "right", "right"]);
  // Kredi kartı blokajında bekleyenler — açık alacağın kendiliğinden tahsilata düşecek alt kümesi (hesaba geçiş tarihiyle).
  const kkBlokajdaTablo = detayTablo("KREDİ KARTI BLOKAJINDA BEKLEYENLER (hesaba geçince tahsilata düşer)", ["Firma", "Kaynak", "İşlem tarihi", "Hesaba geçiş", "Tutar"],
    (rapor.kkBlokajda || []).map(x => [x.firma, x.kaynak, gun(x.tarih), gun(x.hesabaGecis), paraSatir(x.tutar)]), ["left", "left", "left", "left", "right"]);

  // ── Bölüm kabuğu: koyu başlık çubuğu (sol ad + sağ tutar) + rozet satırı + gövde ──
  // Spec 0079 R29, R30: tevkifatlı satış yoksa kutu ve dipnot hiç basılmaz (tevkifatsız rapor birebir eski, 0059 altını).
  // Rakamlar motorun tevkifatliSatis nesnesinden; kutu yeniden hesaplamaz.
  const tev = rapor.tevkifatliSatis;
  const tevkifatDipnot = tev ? `<div style="font-size:9.5px;color:#64748b;margin-top:4px;">Tevkifatlı satış var: yukarıdaki KDV rakamları bizim beyan edeceğimiz KDV'dir; alıcıların beyan edeceği kısım için "Tevkifatlı Satışlar" kutusuna bakın.</div>` : "";
  const tevkifatKutusu = tev ? `
  ${bolum("TEVKİFATLI SATIŞLAR", `${tev.adet} satış`, `<table>
    ${st("Matrah (KDV hariç)", paraSatir(tev.matrah))}
    ${st("Faturadaki toplam KDV", paraSatir(tev.toplamKdv))}
    ${st("Alıcının beyan edeceği KDV (tevkifat)", paraSatir(tev.aliciBeyan))}
    ${st("Bizim beyan edeceğimiz KDV", paraSatir(tev.bizBeyan))}
  </table>${detayTablo(TEVKIFAT_DETAY_BASLIK, TEVKIFAT_DETAY_SUTUNLARI, (tev.detay || []).map(d => [d.firma, d.tur, gun(d.tarih), paraSatir(d.matrah), paraSatir(d.toplamKdv), paraSatir(d.aliciBeyan)]), ["left", "left", "left", "right", "right", "right"])}
  <div style="font-size:9.5px;color:#94a3b8;margin-top:6px;">Alıcının beyan edeceği KDV bilgi amaçlıdır; KDV özetine ve açık alacağa girmez.</div>`)}` : "";
  // Spec 0114 R29–R31, R30/2, R33/2: ihraç kayıtlı teslim yoksa kutu ve iki dipnot hiç basılmaz (rapor birebir eski). Rakamlar
  // motorun ihracKayitliTeslim nesnesinden; kutu tahakkuk esaslıdır, beşinci satır matraha eşittir (R29/2).
  const ihr = rapor.ihracKayitliTeslim;
  const ihracDipnot = ihr ? `<div style="font-size:9.5px;color:#64748b;margin-top:4px;">${IHRAC_KDV_OZETI_DIPNOTU}</div>` : "";
  const ihracKutusu = ihr ? `
  ${bolum(IHRAC_RAPOR_BASLIK, ihracRaporAdet(ihr.adet), `<table>
    ${st(IHRAC_RAPOR_SATIRLARI.matrah, paraSatir(ihr.matrah))}
    ${st(IHRAC_RAPOR_SATIRLARI.toplamKdv, paraSatir(ihr.toplamKdv))}
    ${st(IHRAC_RAPOR_SATIRLARI.ertelenenKdv, paraSatir(ihr.ertelenenKdv))}
    ${st(IHRAC_RAPOR_SATIRLARI.faturaToplami, paraSatir(ihr.faturaToplami))}
  </table>${detayTablo(IHRAC_DETAY_BASLIK, IHRAC_DETAY_SUTUNLARI, (ihr.detay || []).map(d => [d.firma, d.tur, gun(d.tarih), paraSatir(d.matrah), paraSatir(d.ertelenenKdv)]), ["left", "left", "left", "right", "right"])}
  <div style="font-size:9.5px;color:#94a3b8;margin-top:6px;">${IHRAC_RAPOR_DIPNOTU}</div>`)}` : "";
  // Spec 0164 R12–R14, R23: KDV istisnalı teslim yoksa kutu ve koşullu dipnot hiç basılmaz (rapor birebir eski). Rakamlar motorun
  // kdvIstisnaliTeslim nesnesinden; detayın belge numarası metin alanıdır (R12/5), girilmemişse "—".
  const ist = rapor.kdvIstisnaliTeslim;
  const istisnaDipnot = ist ? `<div style="font-size:9.5px;color:#64748b;margin-top:4px;">${ISTISNA_KDV_OZETI_DIPNOTU}</div>` : "";
  const istisnaKutusu = ist ? `
  ${bolum(ISTISNA_RAPOR_BASLIK, istisnaRaporAdet(ist.adet), `<table>
    ${st(ISTISNA_RAPOR_MATRAH, paraSatir(ist.matrah))}
  </table>${ist.numarasiz > 0 ? `<div data-istisna-numarasiz style="font-size:10px;color:#b45309;margin-top:6px;">${istisnaNumarasizMetni(ist.numarasiz)}</div>` : ""}${detayTablo(ISTISNA_DETAY_BASLIK, ISTISNA_DETAY_SUTUNLARI, (ist.detay || []).map(d => [d.firma, d.tur, gun(d.tarih), paraSatir(d.matrah), d.belgeNo || "—"]), ["left", "left", "left", "right", "left"])}
  <div style="font-size:9.5px;color:#94a3b8;margin-top:6px;">${ISTISNA_RAPOR_DIPNOTU}</div>`)}` : "";
  const netKdvBaslik = (net, kdv) => `Net <b style="color:#fff;">${paraSatir(net)}</b> · KDV ${paraSatir(kdv)}`;
  const komVar = Object.values(rapor.bankaKomisyonuTutar || {}).some(v => v > 0);

  // ── BU AYIN ÖZETİ — iki para kavramı, her biri içinde kaynak kırılımıyla; ciro YOK ──
  const tileKirilim = (arr, cizgi) => (arr && arr.length) ? `<div style="margin-top:8px;padding-top:7px;border-top:1px dashed ${cizgi};">${arr.map(x => `<div style="display:flex;justify-content:space-between;gap:8px;font-size:10px;color:#475569;margin-top:2px;"><span>${x.ad}</span><span style="font-variant-numeric:tabular-nums;white-space:nowrap;">${paraSatir(x.tutar)}</span></div>`).join("")}</div>` : "";
  const tile = (renk, bg, cizgi, etiket, tutar, kdvAlt, not, kirilim) => `
    <div style="flex:1;min-width:180px;background:${bg};border:1px solid ${cizgi};border-radius:8px;padding:11px 13px;">
      <div style="font-size:11px;font-weight:600;color:${renk};">${etiket}</div>
      <div style="font-size:19px;font-weight:800;margin-top:4px;white-space:nowrap;">${paraSatir(tutar)}</div>
      ${kdvAlt ? `<div style="font-size:10.5px;color:#64748b;margin-top:1px;">İçindeki KDV: <b style="color:#0f766e;">${paraSatir(kdvAlt)}</b></div>` : ""}
      <div style="font-size:10px;color:#64748b;margin-top:2px;">${not}</div>
      ${tileKirilim(kirilim, cizgi)}
    </div>`;
  // Üstteki tahsilat kutusu: net (KDV hariç) + KDV + toplam ayrı ayrı (kullanıcı kararı); kaynak kırılımı net.
  // Üstteki servis satırı "kaç servis TAHSİL EDİLDİ" demeli (toplam/ücretli servis sayısıyla karışmasın);
  // motor kaynak adı "Bakım onarım" kalır (testler ona bağlı), yalnız görüntü adı değişir.
  const KAYNAK_GORUNUM = { "Bakım onarım": "Tahsil edilen bakım onarım" };
  const tahsilatKaynakTile = (rapor.tahsilatKaynakKirilimi || []).map(x => ({ ad: `${KAYNAK_GORUNUM[x.kaynak] || x.kaynak} (${x.adet})`, tutar: x.net || x.tutar }));
  const alacakKaynakTile = [
    ...(rapor.alacakKaynakKirilimi || []).map(x => ({ ad: x.kaynak, tutar: x.tutar })),
    // Alacağın kredi kartı blokajında bekleyen kısmı (hesaba geçince kendiliğinden tahsilata düşer)
    ...((rapor.kkBlokajda || []).length ? [{ ad: "↳ bunun KK blokajında (kendiliğinden geçer)", tutar: rapor.kkBlokajdaTutar }] : []),
  ];
  const paraRow = (label, tutar, emph) => `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:${emph ? 4 : 2}px;"><span style="font-size:${emph ? 11 : 10.5}px;color:${emph ? "#0f766e" : "#64748b"};font-weight:${emph ? 700 : 400};">${label}</span><span style="font-size:${emph ? 18 : 12}px;font-weight:${emph ? 800 : 600};font-variant-numeric:tabular-nums;white-space:nowrap;">${paraSatir(tutar)}</span></div>`;
  const tahsilatTile = `
    <div style="flex:1;min-width:180px;background:#ecfdf7;border:1px solid #b8e6da;border-radius:8px;padding:11px 13px;">
      <div style="font-size:11px;font-weight:600;color:#0f766e;">🟢 Bu ay giren para (tahsilat)</div>
      ${paraRow("Net (KDV hariç)", rapor.tahsilatNet, true)}
      ${paraRow("KDV", rapor.tahsilatKdv, false)}
      ${paraRow("Toplam (KDV dahil)", rapor.tahsilatTutar, false)}
      <div style="font-size:10px;color:#64748b;margin-top:3px;">Fiilen tahsil edilen · nereden geldi (KDV hariç):</div>
      ${tileKirilim(tahsilatKaynakTile, "#b8e6da")}
    </div>`;
  const ozetKutusu = `
    <div style="border:1px solid #f0b690;border-radius:8px;margin-bottom:12px;overflow:hidden;">
      <div style="background:linear-gradient(90deg,#e85d1a,#f59e0b);color:#fff;font-weight:800;font-size:12px;letter-spacing:.5px;padding:7px 12px;">BU AYIN ÖZETİ</div>
      <div style="padding:12px 14px;background:#fffaf5;">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start;">
          ${tahsilatTile}
          ${tile("#b3401a", "#fdf1ec", "#f0cdbe", "🔴 Açık alacak (tahsil edilecek)", rapor.acikBorc, null, "Birikmiş borç · KDV dahil · 📌 rapor anı · ne için:", alacakKaynakTile)}
        </div>
        <div style="font-size:10.5px;color:#64748b;margin-top:10px;padding-top:8px;border-top:1px dashed #f1e4d6;">
          ${rapor.satisAdet} makina · ${rapor.servisAdet} servis (${rapor.servisUcretliAdet ?? 0} ücretli, ${rapor.servisUcretsizAdet ?? 0} ücretsiz) · ${rapor.extraKalipAdet} extra kalıp · ${rapor.yedekKargoAdet} yedek parça satışı · ${rapor.teklifAdet} teklif · Bu ay doğan KDV: <b>${paraSatir(rapor.toplamKdv)}</b>
        </div>
      </div>
    </div>`;

  return `${belgeAcilis({ title: `Aylık Rapor ${rapor.ayEtiketi}`, baslik: "Aylık Faaliyet Raporu", ust: rapor.ayEtiketi, donem: rapor.donem, factory: unvanliFirma(factory, firmaKimligi(factory, donemSonuGunu(rapor.ay), "Altuntaş Makina").evrakUnvani), sonSatir: `Oluşturma: ${rapor.olusturmaTarihi}` })}

  ${ozetKutusu}

  ${bolum("MAKİNA SATIŞLARI", netKdvBaslik(rapor.satisTutar, rapor.satisKdv), `
    ${rozetSatiri(rozet("Tutarlar KDV hariç", "haric"), rozet(rapor.ayEtiketi, ""))}
    <table>
      ${rapor.teslimAdet != null && rapor.teslimAdet !== rapor.satisAdet
        ? st(RAPOR_FATURALANAN, `${rapor.satisAdet} adet${ga(`${o?.satisAdet} adet`)}`) + st(RAPOR_TESLIM, `${rapor.teslimAdet} adet`)
        : st("Satılan makina", `${rapor.satisAdet} adet${ga(`${o?.satisAdet} adet`)}`)}
      ${rapor.ikinciElAdet > 0 || o?.ikinciElAdet > 0 ? st("2. el devir", `${rapor.ikinciElAdet} adet${ga(`${o?.ikinciElAdet} adet`)}`) : ""}
      ${st("Satış bedeli (net)", `${paraSatir(rapor.satisTutar)}${ga(paraSatir(o?.satisTutar))}`)}
      ${st("Fatura bedeli (bilgi)", paraSatir(rapor.faturaTutar))}
      ${st("Makina KDV'si", paraSatir(rapor.satisKdv))}
      ${st("Ödenen komisyon", paraSatir(rapor.komisyonTutar))}
    </table>
    ${faturaTablo("FATURA TİPİ KIRILIMI", rapor.makinaFaturaKirilimi)}
    ${modelRows ? `${altBaslik("MODEL KIRILIMI")}<table>${modelRows}</table>` : ""}
    ${saticiRows ? `${altBaslik("SATIŞ YAPAN KIRILIMI")}<table>${saticiRows}</table>` : ""}
    ${satisDetayTablo}`)}

  ${bolum("BAKIM ONARIM GELİRLERİ", netKdvBaslik(rapor.servisNet, rapor.servisBolumKdv), `
    ${rozetSatiri(rozet("Tutarlar KDV hariç", "haric"), rozet(rapor.ayEtiketi, ""))}
    <table>
      ${st("Servis kaydı", `${rapor.servisAdet} adet · ${rapor.servisUcretliAdet ?? 0} ücretli · ${rapor.servisUcretsizAdet ?? 0} ücretsiz${ga(`${o?.servisAdet} adet`)}`)}
      ${st("İşçilik geliri", `${paraSatir(rapor.iscilikTutar)}${ga(paraSatir(o?.iscilikTutar))}`)}
      ${st("Parça geliri (Altuntaş servisi)", paraSatir(rapor.servisParcaTutar))}
      ${st("Parça geliri (anlaşmalı servisler)", paraSatir(rapor.anlasmaliParcaTutar))}
      ${st("Servis + parça KDV'si", paraSatir(rapor.servisBolumKdv))}
    </table>
    ${servisRows ? `${altBaslik("TİP KIRILIMI")}<table>${servisRows}</table>` : ""}
    ${onarimYeriTablo}
    ${faturaTablo("FATURA TİPİ KIRILIMI", rapor.servisFaturaKirilimi)}
    ${servisDetayTablo}
    ${anlasmaliParcaDetayTablo}`)}

  ${bolum("EXTRA KALIP SATIŞLARI", netKdvBaslik(rapor.extraKalipTutar, rapor.extraKalipKdv), `
    ${rozetSatiri(rozet("Tutarlar KDV hariç", "haric"), rozet(rapor.ayEtiketi, ""))}
    <table>
      ${st("Extra kalıp satışı", `${rapor.extraKalipAdet} adet · ${paraSatir(rapor.extraKalipTutar)}${ga(paraSatir(o?.extraKalipTutar))}`)}
      ${st("Extra kalıp KDV'si", paraSatir(rapor.extraKalipKdv))}
    </table>
    ${teslimTablo("TESLİM ŞEKLİ KIRILIMI", rapor.extraKalipTeslim)}
    ${faturaTablo("FATURA TİPİ KIRILIMI", rapor.extraKalipFaturaKirilimi)}
    ${extraKalipDetayTablo}`)}

  ${bolum("YEDEK PARÇA SATIŞLARI", netKdvBaslik(rapor.yedekKargoTutar, rapor.yedekKargoKdv), `
    ${rozetSatiri(rozet("Tutarlar KDV hariç", "haric"), rozet(rapor.ayEtiketi, ""))}
    <table>
      ${st("Yedek parça satışı", `${rapor.yedekKargoAdet || 0} satış · ${rapor.yedekKargoMiktar || 0} adet · ${paraSatir(rapor.yedekKargoTutar)}${ga(paraSatir(o?.yedekKargoTutar))}`)}
      ${st("Yedek parça KDV'si", paraSatir(rapor.yedekKargoKdv))}
      ${(paraSatir(rapor.yedekKargoMusteriTutar) !== "—" || paraSatir(rapor.yedekKargoBayiTutar) !== "—") ? st("Alıcı ayrımı (Müşteri / Bayi)", `${paraSatir(rapor.yedekKargoMusteriTutar)} / ${paraSatir(rapor.yedekKargoBayiTutar)}`) : ""}
    </table>
    ${teslimTablo("TESLİM ŞEKLİ KIRILIMI", rapor.yedekKargoTeslimTutar, "Satış")}
    ${faturaTablo("FATURA TİPİ KIRILIMI", rapor.yedekKargoFaturaKirilimi)}
    ${yedekKargoDetayTablo}`)}

  ${digerGelirKutusu}${iadeKutusu}${bolum("TAHSİLAT — BU AY GİREN PARA", `${paraSatir(rapor.tahsilatTutar)} · KDV dahil`, `
    ${rozetSatiri(rozet("Tutarlar KDV dahil", "dahil"), rozet(rapor.ayEtiketi, ""))}
    <div style="font-size:10px;color:#475569;margin-bottom:8px;line-height:1.5;background:#f8fafc;border-left:3px solid #0d9488;padding:6px 10px;">
      <b>Ne demek?</b> Bu ay fiilen kasaya/hesaba giren paradır: nakit/havale girildiği anda, çekler ancak tahsil edildiklerinde
      sayılır. Bu, "yapılan iş" değil "giren para"dır; vadesi gelmemiş çekler aşağıda ayrı gösterilir.
    </div>
    <table>
      ${st("Gerçekleşen tahsilat (KDV dahil)", `${rapor.tahsilatAdet} kayıt · ${paraSatir(rapor.tahsilatTutar)}${ga(paraSatir(o?.tahsilatTutar))}`)}
      ${st("Ay içinde alınan, vadesi bekleyen çek", `${rapor.bekleyenCekAdet} adet · ${paraSatir(rapor.bekleyenCekTutar)}`)}
      ${st("Ay içinde tahsil edilen çek", rapor.cekTahsilAdet + " adet")}
    </table>
    ${tahsilatYontemRows ? `${altBaslik("YÖNTEM KIRILIMI")}<table>${tahsilatYontemRows}</table>` : ""}
    ${tahsilatDetayTablo}
    ${bekleyenCekDetayTablo}`)}

  ${komVar ? bolum("ÖDENEN BANKA KOMİSYONU", paraSatir(rapor.bankaKomisyonuTutar), `
    ${rozetSatiri(rozet("Gider · POS kesintisi", ""), rozet(rapor.ayEtiketi, ""))}
    <div style="font-size:10px;color:#475569;margin-bottom:8px;line-height:1.5;background:#fbf3e8;border-left:3px solid #c98a2b;padding:6px 10px;">
      <b>Ne demek?</b> Bu ay kredi kartıyla alınan tahsilatlardan bankanın kestiği toplam komisyondur (bir giderdir).
      Müşteriye yansıtılan kısım dahildir, çünkü banka her durumda keser.
    </div>
    <table>
      ${st("Ödenen banka komisyonu", paraSatir(rapor.bankaKomisyonuTutar))}
    </table>`) : ""}

  ${bolum("AÇIK ALACAKLAR (tahsil edilecek)", `${paraSatir(rapor.acikBorc)} · KDV dahil`, `
    ${rozetSatiri(rozet("Tutarlar KDV dahil", "dahil"), rozet("📌 Rapor anı (seçilen ay değil)", "now"))}
    <table>
      ${st("Toplam açık alacak (KDV dahil)", paraSatir(rapor.acikBorc))}
      ${st("Borçlu firma", rapor.borcluFirma + " firma")}
      ${st("Vadesi geçmiş çek", rapor.gecikenCek + " adet")}
      ${st("Vadesi geçmiş taksit", rapor.gecikenTaksit + " adet")}
      ${(rapor.kkBlokajda || []).length ? st("Kredi kartı blokajında bekleyen (kendiliğinden geçer)", `${rapor.kkBlokajda.length} kayıt · ${paraSatir(rapor.kkBlokajdaTutar)}`) : ""}
    </table>
    ${kkBlokajdaTablo}
    ${yaslandirmaTablo}
    ${alacakDetayTablo}
    <div style="font-size:9.5px;color:#94a3b8;margin-top:6px;">Bu bölüm seçilen aya değil, raporun oluşturulduğu andaki güncel duruma aittir.</div>`)}

  ${bolum("KDV ÖZETİ (beyanname için)", paraSatir(rapor.toplamKdv), `<table>
    ${st("Satış (makina) KDV'si", paraSatir(rapor.kdvKalemleri?.satis))}
    ${st("Servis + parça KDV'si", paraSatir(rapor.kdvKalemleri?.servis))}
    ${st("Extra kalıp KDV'si", paraSatir(rapor.kdvKalemleri?.extraKalip))}
    ${st("Yedek parça (kargo ve fabrika teslim) KDV'si", paraSatir(rapor.kdvKalemleri?.yedekKargo))}
    ${st("Anlaşmalı servis parçası KDV'si", paraSatir(rapor.kdvKalemleri?.anlasmaliParca))}${iadeKdvSatiri}
    <tr><td style="padding:6px 8px 3px 0;font-size:12px;font-weight:800;border-top:2px solid #1a1a1a;">BU AY DOĞAN TOPLAM KDV</td><td style="padding:6px 0 3px;font-weight:800;font-size:13px;text-align:right;border-top:2px solid #1a1a1a;">${paraSatir(rapor.toplamKdv)}</td></tr>
  </table>
  <div style="font-size:9.5px;color:#94a3b8;margin-top:6px;">Yalnızca Faturalı Yurtiçi işlemler KDV doğurur; faturasız ve yurtdışı işlemler bu toplama girmez. Beyanname öncesi kontrol amaçlıdır.</div>${tevkifatDipnot}${ihracDipnot}${istisnaDipnot}${iadeDipnot}`)}${tevkifatKutusu}${ihracKutusu}${istisnaKutusu}

  ${bolum("VERİLEN TEKLİFLER", "", `
    ${rozetSatiri(rozet(rapor.ayEtiketi, ""))}
    <table>
      ${st("Ay içinde verilen teklif", `${rapor.teklifAdet} adet${ga(`${o?.teklifAdet} adet`)}`)}
      ${st("Bunlardan bugüne kadar onaylanan / satışa dönen", rapor.onaylananTeklif + " adet")}
      ${st("Cevap bekleyen toplam teklif", rapor.bekleyenTeklif + " adet")}
    </table>
    ${teklifDetayTablo}`)}
  ${rapor.sahipsizAdet > 0 ? `<div style="margin-top:10px;font-size:10px;color:#64748b;border:1px dashed #cbd5e1;border-radius:6px;padding:6px 10px;">
    Not: müşterisi artık bulunmayan <b>${rapor.sahipsizAdet}</b> sahipsiz kayıt (servis / kalıp / yedek parça / ödeme) bu rapora dahil edilmedi.
    Temizlik: Ayarlar &gt; Veri Yönetimi &gt; Sahipsiz Kayıtlar.
  </div>` : ""}
</body></html>`;
}
