// Spec 0167: Kâr ve Vergi. Saf motor: dönem kaydının doğrulaması, kâr zarar tablosu, matrah, vergi, geçici vergi mahsubu,
// taksit dağıtımı ve kapanış görüntüsü. React almaz, veri yazmaz, saat okumaz (bugün çağırandan). Bütün tutarlar kuruş
// tamsayısıyla (C11). Uygulama vergi HESAPLAMAZ, oran uygular: matrahı kullanıcı verir ya da kârdan yalnız kullanıcının girdiği
// düzeltme satırlarıyla türer (C1); oranlar ayardan okunur, kodda oran sabiti yoktur (C2).
import { taksitDurumu } from "./vergiTaksit";
import { kurus, esitBol, hesaplaGiderRaporu, turHaritasi, tutarCoz, DAVRANIS, ayEkleGun } from "./gider"; // ayEkleGun: spec 0181 R11/2
import { kurFarkiToplami } from "./kasa";
import { satisKurFarki } from "./kurFarki";
import { gelirSatirToplamlari, eslemesizGelirMetni } from "./digerGelir"; // spec 0170 R9/2, C4
import { iadeKzToplami } from "./iade"; // spec 0171 R12
import { hesaplaAylikRapor } from "./aylikRapor";
import { firmaKimligi, vergiRejimi, sirketTuruAdi, donemSonuGunu, VERGI_REJIMI } from "./firmaKimligi";
import { gecerliGunMu, gunMetni } from "./gecerlilik";
import { MALIYET_ROLU } from "./makinaStandartMaliyet";
import { SALE_TYPES } from "./constants";
import { IHRAC_SECENEK, ISTISNA_SECENEK } from "./satisTipi";

// ── Sabitler (R8/5, R19, C7 emsali) ──
export const DONEM_TURU = Object.freeze({ GECICI: "gecici", YILLIK: "yillik" });
export const DONEM_TURLERI = Object.freeze([DONEM_TURU.GECICI, DONEM_TURU.YILLIK]);
export const DONEM_TURU_ADLARI = Object.freeze({ [DONEM_TURU.GECICI]: "Geçici vergi dönemi", [DONEM_TURU.YILLIK]: "Yıllık" });
export const TARAF = Object.freeze({ GELIR: "gelir", GIDER: "gider" });
export const KZ_ESLEME = Object.freeze({ ALIS: "alis", GENEL_URETIM: "genelUretim", GENEL_YONETIM: "genelYonetim", FINANSMAN: "finansman", KKEG: "kkeg", YOK: "yok" });
export const KZ_ESLEMELERI = Object.freeze(Object.values(KZ_ESLEME));
export const KZ_ESLEME_ADLARI = Object.freeze({
  [KZ_ESLEME.ALIS]: "Alış", [KZ_ESLEME.GENEL_URETIM]: "Genel üretim giderleri", [KZ_ESLEME.GENEL_YONETIM]: "Genel yönetim giderleri",
  [KZ_ESLEME.FINANSMAN]: "Finansman giderleri", [KZ_ESLEME.KKEG]: "KKEG (vergi ve ceza)", [KZ_ESLEME.YOK]: "Tabloya girmez",
});
// Plan turu Karar 35: eşlemesi boş ve rolü "ürün ağacından gelir" olan türün önerisi Alış (kaydedilmez).
export const eslemeOnerisi = (tur) => (!tur?.karZararSatiri && tur?.maliyetRolu === MALIYET_ROLU.URUN_AGACI ? KZ_ESLEME.ALIS : null);
// Karar 36: personel davranışlı tür eşlenmez (İşçi ücretleri satırı R36 okuyucusundan).
export const eslenebilirMi = (tur) => (tur?.davranis || DAVRANIS.NORMAL) !== DAVRANIS.PERSONEL;

// Kâr zarar satırları: kaynak "oto" (uygulamadan, elle düzeltilebilir) ya da "elle". Taraf sabittir (R17/2).
export const KZ_SATIR = Object.freeze({
  SATISLAR: "satislar", YURTDISI: "yurtdisi", DOVIZ_TL: "dovizSatisTl", KAMBIYO_KAR: "kambiyoKar", SGK_TESVIK: "sgkTesvik", DIGER_GELIR: "digerGelir", STOK_FARKI: "stokFarki",
  ALIS: "alis", ISCI: "isciUcretleri", GENEL_URETIM: "genelUretim", GENEL_YONETIM: "genelYonetim", FINANSMAN: "finansman",
  KAMBIYO_ZARAR: "kambiyoZarar", KKEG_GIDER: "kkegGider", IADE: "satistanIade", AMORTISMAN: "amortisman",
});
const S = KZ_SATIR;
export const KZ_SATIRLARI = Object.freeze([
  { id: S.SATISLAR, ad: "Satışlar (yurt içi faturalı)", taraf: TARAF.GELIR, kaynak: "oto" },
  { id: S.YURTDISI, ad: "Yurtdışı satış", taraf: TARAF.GELIR, kaynak: "oto" },
  { id: S.DOVIZ_TL, ad: "Döviz satışların TL karşılığı", taraf: TARAF.GELIR, kaynak: "elle" },
  { id: S.KAMBIYO_KAR, ad: "Kambiyo kârı", taraf: TARAF.GELIR, kaynak: "oto" },
  // Spec 0170 R9/2 (Karar 34): SGK teşviki satırı satışa bağlı olmayan gelir kayıtlarından (eşlemesi sgkTesvik olan türler);
  // öteki gelir türleri tek "Diğer gelirler" satırında. Satır listesi sabit kalır (dinamik satır yok).
  { id: S.SGK_TESVIK, ad: "SGK teşviki", taraf: TARAF.GELIR, kaynak: "oto" },
  { id: S.DIGER_GELIR, ad: "Diğer gelirler", taraf: TARAF.GELIR, kaynak: "oto" },
  { id: S.STOK_FARKI, ad: "Dönem sonu stok farkı", taraf: TARAF.GELIR, kaynak: "elle" },
  { id: S.ALIS, ad: "Alış", taraf: TARAF.GIDER, kaynak: "oto" },
  { id: S.ISCI, ad: "İşçi ücretleri", taraf: TARAF.GIDER, kaynak: "oto" },
  { id: S.GENEL_URETIM, ad: "Genel üretim giderleri", taraf: TARAF.GIDER, kaynak: "oto" },
  { id: S.GENEL_YONETIM, ad: "Genel yönetim giderleri", taraf: TARAF.GIDER, kaynak: "oto" },
  { id: S.FINANSMAN, ad: "Finansman giderleri", taraf: TARAF.GIDER, kaynak: "oto" },
  { id: S.KAMBIYO_ZARAR, ad: "Kambiyo zararı", taraf: TARAF.GIDER, kaynak: "oto" },
  { id: S.KKEG_GIDER, ad: "Kanunen kabul edilmeyen giderler", taraf: TARAF.GIDER, kaynak: "oto" },
  // Spec 0171 R12 (AC-14): satıştan iade kayıtlarından otomatik dolar; gelir satırlarına dokunulmaz (çift sayım yok, R9).
  { id: S.IADE, ad: "Satıştan iade", taraf: TARAF.GIDER, kaynak: "oto" },
  { id: S.AMORTISMAN, ad: "Amortisman", taraf: TARAF.GIDER, kaynak: "elle" },
]);
// Elle girişten otomatiğe dönen satırlar (spec 0170 Karar 34, spec 0171 Karar 41).
export const ELLEDEN_OTOYA = Object.freeze([S.SGK_TESVIK, S.IADE]);
const ESLEME_SATIRI = { [KZ_ESLEME.ALIS]: S.ALIS, [KZ_ESLEME.GENEL_URETIM]: S.GENEL_URETIM, [KZ_ESLEME.GENEL_YONETIM]: S.GENEL_YONETIM, [KZ_ESLEME.FINANSMAN]: S.FINANSMAN, [KZ_ESLEME.KKEG]: S.KKEG_GIDER };
// Mali kâr düzeltmeleri (R21): kâra eklenen ve düşülenler.
export const MALI_ALANLAR = Object.freeze([
  { id: "kkeg", ad: "KKEG (kanunen kabul edilmeyen giderler)", isaret: 1 },
  { id: "istisna", ad: "İstisnalar", isaret: -1 },
  { id: "indirim", ad: "İndirimler", isaret: -1 },
  { id: "gecmisZarar", ad: "Geçmiş yıl zararları", isaret: -1 },
]);
export const KAZANC_TURLERI = Object.freeze([{ id: "genel", ad: "Genel" }, { id: "ihracat", ad: "İhracat kazancı" }, { id: "uretim", ad: "Üretim kazancı" }]);
const YURTICI_TIPLER = [SALE_TYPES[0], IHRAC_SECENEK, ISTISNA_SECENEK];
const YURTDISI_TIP = SALE_TYPES[1];
const FATURASIZ_TIPLER = [SALE_TYPES[2], SALE_TYPES[3]];
const KIRILIMLAR = ["makinaFaturaKirilimi", "extraKalipFaturaKirilimi", "yedekKargoFaturaKirilimi", "servisFaturaKirilimi"];

// ── Sınırlar ve metinler (C13) ──
export const DONEM_AD_MAX = 60;
export const SERBEST_AD_MAX = 80;
export const SERBEST_MAX = 30;
export const DONEM_AY_MAX = 12;
export const TAKSIT_MAX = 24;
export const KZ_METIN = Object.freeze({
  sekme: "Kâr ve Vergi",
  // Spec 0169 R16, C9, AC-29: döviz satışların TL karşılığı satırının anlamı (satır adı değişmez, Karar 44).
  dovizTlIbaresi: "Satış kurlarıyla TL karşılığı girilir.",
  dovizTlUyarisi: "Bu satır satış kurlarıyla girilmelidir; kambiyo farkı ayrı satırda hesaplanıyor.",
  turYok: "Bu dönemin tarihinde şirket türü girilmemiş. Ayarlar › Firma › Firma Kimliği'nden şirket türünü, Ayarlar › Firma › Vergi Ayarları'ndan oranları girin.",
  // Spec 0175 R3 (AC-4): savunma dalı; doğrulayıcı oranı zorunlu tuttuğu için ekrandan üretilemez.
  geciciOranYok: "Geçici vergi oranı girilmemiş; geçici vergi hesaplanmadı. Oran Ayarlar › Firma › Vergi Ayarları'ndan girilir.", // spec 0177 R9
  oranYok: "Vergi oranı tablosu girilmemiş; vergi hesaplanmadı. Oranlar Ayarlar › Firma › Vergi Ayarları'ndan girilir.",
  oranOnce: (gun) => `Dönemin tarihi (${gunMetni(gun)}) ilk vergi oranı tablosunun başlangıcından önce; vergi hesaplanmadı.`,
  yururlukOncesi: "Dönem bütünüyle gider kayıtlarının yürürlük ayından önce; gider tarafı boş, vergi hesaplanmadı.",
  kapsamDisi: (bas, bit) => `${gunMetni(bas)} – ${gunMetni(bit)} aralığı gider kayıtlarının yürürlüğünden önce: bu aralıkta gider kaydı yok.`,
  faturasiz: "Faturasız satışlar (tabloya girmez)",
  elden: "Elden ödenen ücretler (tabloya girmez)",
  sahipsiz: (n) => `Müşterisi silinmiş ${n} kayıt tabloya girmedi.`,
  devir: "İkinci el devirler satış sayılmaz (devir yeni satış değildir).",
  kkegIpucu: "Kısıtlı kalemlerin indirilemeyen KDV'si gider satırlarının içindedir; buraya ikinci kez yazılmaz. Öneri: kısıtlı kalemlerin KKEG'i ve KKEG eşlemeli türler.",
  matrahElle: "Matrah elle girildi; düzeltme satırları hesaba girmiyor.",
  eslesmemisGelir: eslemesizGelirMetni, // spec 0170 AC-27
  eslesmemis: (n) => `${n} gider türü kâr zarar satırına eşlenmemiş; tutarları tabloya girmedi (Ayarlar › Giderler › Gider Türleri).`,
  ikiKimlik: "Dönem iki şirket türüne yayılıyor; beyan kapanıştaki türle verilir. Gerekirse dönemi bölün.",
  sapma: "Kapanıştan sonra değişen kayıt var: aşağıdaki satırların canlı rakamı donmuş rakamdan farklı.",
  esitlik: (k) => `Satışlar + Yurtdışı satış = faturalı TL ciro (${k}).`,
  // Spec 0178 R2, R13: ödeme bir gider kalemi ve kasa hareketi üretir; taksidin durumu o kalemden okunur.
  odemeBag: "Taksit buradan ödenir: ödeme bir gider kalemi ve kasa hareketi üretir, kasa bakiyesi düşer; taksidin durumu o kalemden okunur.",
  asgariYok: "Asgari vergi matrahı girilmedi; asgari vergi hesaplanmadı.",
  kazancYok: "Kazanç türleri girilmedi; kurumlar vergisi hesaplanmadı.",
  kazancFark: (k) => `Kazanç türlerinin toplamı matrahtan ${k} farklı.`,
  kapanmadi: (gun) => `Dönem ${gunMetni(gun)} tarihinde bitiyor; bitmeden kapatılamaz.`,
  hatirlatmaIbaresi: "Vergi taksitleri ayrı bir kaynaktır; Giderler'in hatırlatma süzgeci onları kapsamaz.",
});

// Girdiler ham metin olarak saklanır (Türkçe biçim: "1.234,56"); çözüm tek tutar ayrıştırıcısından (gider.tutarCoz).
const say = (v) => { const c = tutarCoz(v); return c.bos ? null : c.gecersiz ? NaN : c.deger; };
const kurusOf = (v) => { const c = tutarCoz(v); return c.bos || c.gecersiz ? 0 : kurus(c.deger); };
export const tutarGecersizMi = (v) => tutarCoz(v).gecersiz;
export const maliKurus = (girdiler, id) => kurusOf(girdiler?.mali?.[id]);
export const kazancKurus = (girdiler, id) => kurusOf(girdiler?.kazanc?.[id]);
export const KAPATMA_ONAYI = (kapsam, vergiNeden = null) => `Dönem kapatılınca bütün rakamlar (satırlar, kâr, matrah, vergi, taksitler) donar; sonradan değişen kayıt yalnız uyarı doğurur.${kapsam?.durum === "kismi" ? " " + KZ_METIN.kapsamDisi(kapsam.baslangic, kapsam.bitis) : ""}${vergiNeden ? ` Vergi hesaplanmadan kapanacak: ${vergiNeden}` : ""}`;
export const GECERSIZ_GIRDI_NEDENI = "Geçersiz tutar girilmiş alan var; düzeltilmeden dönem kapatılamaz.";
const ayGun = (ay) => `${ay}-01`;
export const gecerliAyMi = (ay) => typeof ay === "string" && /^\d{4}-\d{2}$/.test(ay) && gecerliGunMu(ayGun(ay));
export const donemAylari = (d) => {
  if (!gecerliAyMi(d?.baslangicAy) || !gecerliAyMi(d?.bitisAy) || d.baslangicAy > d.bitisAy) return [];
  const out = [];
  let [y, m] = d.baslangicAy.split("-").map(Number);
  while (out.length <= DONEM_AY_MAX) {
    const a = `${y}-${String(m).padStart(2, "0")}`;
    out.push(a);
    if (a === d.bitisAy) return out;
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
};

// ── Ad (R8/4) ──
export const donemAdi = (d) => {
  const ad = String(d?.ad ?? "").trim();
  if (ad) return ad;
  const yil = String(d?.bitisAy || "").slice(0, 4);
  return d?.tur === DONEM_TURU.YILLIK ? `${yil} Yıllık` : `${yil} Geçici (${String(d?.baslangicAy || "").slice(5)}–${String(d?.bitisAy || "").slice(5)})`;
};

// ── Vergi ayarları (R1–R7, AC-1–AC-8) ──
// Şekil: { tablolar: [{ from, sahis: [{ ustSinir, oran }], kurum: { genel, ihracat, uretim, asgari } }] }.
export const ORAN_HATASI = "Oran 0 ile 100 arasında olmalı.";
export const UST_SINIR_HATASI = "Dilimin üst sınırı sıfırdan büyük bir sayı olmalı; yalnız son dilimin üst sınırı boş bırakılabilir.";
export const TABLO_TARIH_HATASI = "Geçerlilik başlangıcı takvimde var olan bir gün olmalı.";
export const tabloAyniTarihHatasi = (t) => `${gunMetni(t)} tarihinde başlayan bir oran tablosu zaten var.`;
const oranGecerli = (v) => { const n = say(v); return n === null || (Number.isFinite(n) && n >= 0 && n <= 100); };
// Spec 0168 R14, Karar 34: temettü stopaj oranı aynı tarihli tabloda (`temettuStopaji`); kira stopajından ayrı kavram.
export const TEMETTU_STOPAJ_ETIKETI = "Temettü stopaj oranı";
export const temettuStopajOrani = (ayar, gun) => { const v = oranTablosuSec(ayar, gun).tablo?.temettuStopaji; return v == null || v === "" ? null : Number(v); };
// Spec 0177 R7–R7/4, R11 (Karar 38): geçici vergi oranı tablonun kardeşi alan (`geciciOran`); temettü stopajının ikizi.
// Hesap seçilmiş tablodan `geciciOranOf` ile, ayar düzeyinde tarihli okuma `geciciVergiOrani` ile (aynı yardımcı). Tarifeden türetilmez.
export const GECICI_ORAN_ETIKETI = "Geçici vergi oranı";
export const GECICI_ORAN_IPUCU = "Geçici vergi döneminde matrahın tamamına bu oran uygulanır.";
export const geciciOranOf = (tablo) => { const v = tablo?.geciciOran; return v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v); };
export const geciciVergiOrani = (ayar, gun) => geciciOranOf(oranTablosuSec(ayar, gun).tablo);
// R3/2 (Karar 37): kayıtta elenecek tamamen boş satırlar sayılmaz; doğrulayıcı ile uyarı aynı elemeyi kullanır.
const bosDilimMi = (d) => String(d?.ustSinir ?? "").trim() === "" && String(d?.oran ?? "").trim() === "";
export const doluDilimler = (sahis) => (sahis || []).filter(d => !bosDilimMi(d));
export const SINIRSIZ_DILIM_UYARISI = "Tarifede üst sınırı boş dilim yok: son dilimin üst sınırını aşan matrah vergilenmez. Kayıt engellenmez.";
export const sinirsizDilimYokMu = (sahis) => { const l = doluDilimler(sahis); return l.length > 0 && !l.some(d => String(d?.ustSinir ?? "").trim() === ""); };
export const KURUM_ALANLARI = Object.freeze([{ id: "genel", ad: "Genel oran" }, { id: "ihracat", ad: "İhracat kazancı oranı" }, { id: "uretim", ad: "Üretim kazancı oranı" }, { id: "asgari", ad: "Yurt içi asgari vergi oranı" }]);
export const tabloDogrula = (t, tablolar = [], haricFrom = null) => {
  const hata = {};
  const from = String(t?.from ?? "").trim();
  if (!gecerliGunMu(from)) hata.from = TABLO_TARIH_HATASI;
  else if ((tablolar || []).some(x => x.from === from && x.from !== haricFrom)) hata.from = tabloAyniTarihHatasi(from);
  const dilimler = doluDilimler(t?.sahis).map(d => ({ ustSinir: say(d.ustSinir), oran: say(d.oran) }));
  dilimler.forEach((d, i) => {
    if (d.oran === null || !oranGecerli(d.oran)) hata[`sahis.${i}.oran`] = ORAN_HATASI;
    if (d.ustSinir !== null && !(Number.isFinite(d.ustSinir) && d.ustSinir > 0)) hata[`sahis.${i}.ustSinir`] = UST_SINIR_HATASI;
  });
  if (dilimler.filter(d => d.ustSinir === null).length > 1) hata.sahis = UST_SINIR_HATASI;
  const kurum = {};
  for (const { id } of KURUM_ALANLARI) {
    const v = say(t?.kurum?.[id]);
    if (!oranGecerli(t?.kurum?.[id])) hata[`kurum.${id}`] = ORAN_HATASI;
    else if (v !== null) kurum[id] = v;
  }
  // AC-6: dilimler üst sınıra göre sıralanır, sınırsız dilim sonda.
  const ts = say(t?.temettuStopaji);
  if (!oranGecerli(t?.temettuStopaji)) hata.temettuStopaji = ORAN_HATASI;
  const go = say(t?.geciciOran); // spec 0177 R7/2, R12: temettüyle aynı kural ve aynı koşul
  if (!oranGecerli(t?.geciciOran)) hata.geciciOran = ORAN_HATASI;
  const sirali = [...dilimler].sort((a, b) => (a.ustSinir === null ? 1 : b.ustSinir === null ? -1 : a.ustSinir - b.ustSinir));
  return Object.keys(hata).length ? { hata, tablo: null } : { hata: null, tablo: { from, sahis: sirali, kurum, ...(ts != null ? { temettuStopaji: ts } : {}), ...(go != null ? { geciciOran: go } : {}) } };
};
export const vergiTablolari = (ayar) => (Array.isArray(ayar?.tablolar) ? ayar.tablolar.filter(t => t && gecerliGunMu(t.from)) : [])
  .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
// Ayarın yeni hâli: boş liste undefined (C8, 0091 dersi; çağıran anahtarı silmez, undefined yazar).
export const vergiAyariYaz = (ayar, { haricFrom = null, tablo = null } = {}) => {
  const l = vergiTablolari(ayar).filter(t => t.from !== haricFrom);
  if (tablo) l.push(tablo);
  l.sort((a, b) => (a.from < b.from ? -1 : 1));
  return l.length ? { tablolar: l } : undefined;
};
// R4/2, C3: üç dal tek fonksiyonda. Emsal getKdvRateForDate'in "ilk dönem" dalı bilerek kopyalanmadı (AC-64).
export const oranTablosuSec = (ayar, gun) => {
  const l = vergiTablolari(ayar);
  if (!l.length) return { tablo: null, neden: KZ_METIN.oranYok };
  let t = null;
  for (const x of l) { if (x.from <= gun) t = x; else break; }
  return t ? { tablo: t, neden: null } : { tablo: null, neden: KZ_METIN.oranOnce(gun) };
};

// ── Dönem doğrulama (R8–R8/6, AC-9, AC-65, AC-70, AC-72) ──
export const DONEM_TUR_HATASI = "Dönem türünü seçin.";
export const AY_HATASI = "Ay takvimde var olan bir ay olmalı (YYYY-AA).";
export const AY_SIRA_HATASI = "Başlangıç ayı bitiş ayından sonra olamaz.";
export const AY_UZUN_HATASI = `Dönem en çok ${DONEM_AY_MAX} ay sürer.`;
export const DONEM_AD_HATASI = `Dönem adı en çok ${DONEM_AD_MAX} karakter olabilir.`;
export const cakismaHatasi = (d) => `Aynı türden "${donemAdi(d)}" dönemi bu aylarla çakışıyor.`;
export const donemDogrula = (form, donemler = [], haricId = null) => {
  const hata = {};
  const tur = form?.tur;
  if (!DONEM_TURLERI.includes(tur)) hata.tur = DONEM_TUR_HATASI;
  const bas = String(form?.baslangicAy ?? "").trim(), bit = String(form?.bitisAy ?? "").trim();
  if (!gecerliAyMi(bas)) hata.baslangicAy = AY_HATASI;
  if (!gecerliAyMi(bit)) hata.bitisAy = AY_HATASI;
  if (!hata.baslangicAy && !hata.bitisAy) {
    if (bas > bit) hata.bitisAy = AY_SIRA_HATASI;
    else if (donemAylari({ baslangicAy: bas, bitisAy: bit }).length > DONEM_AY_MAX) hata.bitisAy = AY_UZUN_HATASI;
  }
  const ad = String(form?.ad ?? "").trim();
  if (ad.length > DONEM_AD_MAX) hata.ad = DONEM_AD_HATASI;
  if (!Object.keys(hata).length) {
    // Spec 0175 R22: yıllıkta her örtüşme, geçicide yalnız aynı bitiş ayı (kümülatif zincir kaydedilebilsin).
    const c = (donemler || []).find(d => d && !d.deletedAt && String(d.id) !== String(haricId) && d.tur === tur
      && (tur === DONEM_TURU.GECICI ? d.bitisAy === bit : d.baslangicAy <= bit && bas <= d.bitisAy));
    if (c) hata.bitisAy = cakismaHatasi(c);
  }
  return Object.keys(hata).length ? { hata, kayit: null } : { hata: null, kayit: { tur, baslangicAy: bas, bitisAy: bit, ...(ad ? { ad } : {}) } };
};
// R8/3: geçici dönemin bağlı olduğu yıllık dönem (aralığı onu kapsayan).
export const yillikBagi = (d, donemler = []) => (d?.tur !== DONEM_TURU.GECICI ? null
  : (donemler || []).find(y => y && !y.deletedAt && y.tur === DONEM_TURU.YILLIK && y.baslangicAy <= d.baslangicAy && d.bitisAy <= y.bitisAy) || null);

// ── Girdiler doğrulaması (R15/3, R25/2, R27/2) ──
export const SERBEST_AD_HATASI = "Satır adı boş bırakılamaz.";
export const SERBEST_AD_UZUN = `Satır adı en çok ${SERBEST_AD_MAX} karakter olabilir.`;
export const SERBEST_SAYI_HATASI = `Dönem başına en çok ${SERBEST_MAX} serbest satır eklenir.`;
export const TUTAR_HATASI = "Tutar sayı olmalı.";
export const TAKSIT_SAYI_HATASI = `Taksit sayısı 1 ile ${TAKSIT_MAX} arasında tam sayı olmalı.`;
export const VADE_HATASI = "Vade takvimde var olan bir gün olmalı.";
export const taksitToplamHatasi = (k) => `Taksit tutarlarının toplamı ödenecek vergiden ${trKurus(k)} farklı.`;
export const serbestSatirDogrula = (s, mevcutSayi = 0) => {
  const hata = {};
  const ad = String(s?.ad ?? "").trim();
  if (!ad) hata.ad = SERBEST_AD_HATASI; else if (ad.length > SERBEST_AD_MAX) hata.ad = SERBEST_AD_UZUN;
  if (mevcutSayi >= SERBEST_MAX) hata.ad = SERBEST_SAYI_HATASI;
  const t = say(s?.tutar);
  if (t === null || Number.isNaN(t)) hata.tutar = TUTAR_HATASI;
  const taraf = s?.taraf === TARAF.GIDER ? TARAF.GIDER : TARAF.GELIR;
  return Object.keys(hata).length ? { hata, satir: null } : { hata: null, satir: { ad, taraf, tutar: t } };
};
export const taksitSayisiDogrula = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= TAKSIT_MAX ? null : TAKSIT_SAYI_HATASI; };

// ── Biçim ──
const binlik = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const trKurus = (k) => (k == null ? "—" : `${binlik.format(k / 100)} ₺`);

// ── Kaynaklar (R39, C4): motor çağrıları tek yerde; ekran bunu memolar ──
// veri: { satisVeri: { customers, services, partSales, payments, teklifler, dealers, yedekParcaSatislar }, satisSecenek: { factoryName, kdvRates, factory },
//         giderler, turler, tedarikciler, stock, customers, yururlukAy, hareketler }
export const donemKaynaklari = (d, veri = {}) => {
  const aylar = donemAylari(d);
  if (!aylar.length) return null;
  // Karar 43: gelir motoru `rates` OLMADAN çağrılır (kâr günün kuruyla çevrilmez).
  const { rates: _r, ...satisSecenek } = veri.satisSecenek || {};
  const aylik = aylar.map(ay => hesaplaAylikRapor(veri.satisVeri || {}, ay, satisSecenek));
  const bas = ayGun(aylar[0]), bit = donemSonuGunu(aylar[aylar.length - 1]);
  const giderRapor = hesaplaGiderRaporu({ giderler: veri.giderler || [], turler: veri.turler || [], tedarikciler: veri.tedarikciler || [],
    stock: veri.stock || [], customers: veri.customers || [], yururlukAy: veri.yururlukAy || null }, { baslangic: bas, bitis: bit }, { personelDonem: true });
  // Spec 0169 R10/2, R11: satış tahsilatının kur farkı aylık raporun kümesiyle (veri.satisVeri), kâr ve zarar ayrı; gider
  // tarafının farkıyla aynı nesnede `satis` kolu olarak döner (işaret kuralları ters, toplama karZararTablosu'nda kol kol).
  const kur = { ...kurFarkiToplami(veri.hareketler || [], veri.giderler || [], { baslangic: bas, bitis: bit }),
    satis: satisKurFarki(veri.satisVeri || {}, { baslangic: bas, bitis: bit }) };
  return { aylar, aylik, giderRapor, kur, bas, bit };
};

// R39, C4 gerekçeli istisna (1): aylık gelir sonuçlarının dönem için toplanması, TEK yardımcı. Yalnız dört fatura tipi
// kırılımının kovaları, para birimi başına, kuruşla. Dönüş: Map(faturaTipi → Map(pb → netK)).
export const donemGeliri = (aylar = []) => {
  const r = new Map();
  for (const a of aylar || []) for (const alan of KIRILIMLAR) for (const g of a?.[alan] || []) {
    if (!r.has(g.faturaTipi)) r.set(g.faturaTipi, new Map());
    const m = r.get(g.faturaTipi);
    for (const [pb, v] of Object.entries(g.net || {})) m.set(pb, (m.get(pb) || 0) + kurus(v));
  }
  return r;
};
const tryOf = (gelir, tipler) => tipler.reduce((t, tip) => t + (gelir.get(tip)?.get("TRY") || 0), 0);
const dovizOf = (gelir, tipler) => tipler.flatMap(tip => [...(gelir.get(tip) || new Map())].filter(([pb, v]) => pb !== "TRY" && v).map(([pb, netK]) => ({ faturaTipi: tip, paraBirimi: pb, netK })));

// ── Kâr zarar tablosu (R13–R19, R38) ──
const satirDegeri = (girdiler, id, oneriK) => {
  const d = girdiler?.duzeltmeler?.[id];
  return d == null || d === "" ? { tutarK: oneriK, duzeltildi: false } : { tutarK: kurusOf(d), duzeltildi: true };
};
export const karZararTablosu = (kaynak, girdiler = {}, turler = []) => {
  const gelir = donemGeliri(kaynak?.aylik || []);
  const gr = kaynak?.giderRapor || {};
  const turMap = turHaritasi(turler);
  // Gider satırları: tür kırılımı eşlemeye göre (Karar 35, 36); personel ayrı okuyucudan (R36).
  const toplamlar = new Map(Object.values(ESLEME_SATIRI).map(id => [id, 0]));
  const eslesmemis = new Set();
  for (const t of gr.turKirilimi || []) {
    if (t.davranis === DAVRANIS.PERSONEL) continue;
    const tur = turMap.get(String(t.turId));
    const e = tur?.karZararSatiri;
    if (!KZ_ESLEMELERI.includes(e)) { eslesmemis.add(String(t.turId)); continue; }
    if (e === KZ_ESLEME.YOK) continue;
    toplamlar.set(ESLEME_SATIRI[e], toplamlar.get(ESLEME_SATIRI[e]) + kurus(t.toplam));
  }
  const pd = gr.personelDonem || { resmiK: 0, eldenK: 0 };
  const gelirSatirlari = gelirSatirToplamlari((kaynak?.aylik || []).map(a => a?.digerGelir));
  const oneri = {
    [S.SATISLAR]: tryOf(gelir, YURTICI_TIPLER), [S.YURTDISI]: tryOf(gelir, [YURTDISI_TIP]),
    // Spec 0169 R11, AC-38: kambiyo kârı ve zararı iki kaynaktan ayrı ayrı (gider ödemesi + tedarikçi avansı, satış tahsilatı).
    [S.KAMBIYO_KAR]: (kaynak?.kur?.karK || 0) + (kaynak?.kur?.satis?.karK || 0), [S.KAMBIYO_ZARAR]: (kaynak?.kur?.zararK || 0) + (kaynak?.kur?.satis?.zararK || 0), [S.ISCI]: pd.resmiK,
    ...Object.fromEntries(toplamlar),
    // Spec 0170 R9/2, Karar 37: satışa bağlı olmayan gelirler aylık rapor motorunun alanından (tek yol, C4).
    [S.SGK_TESVIK]: gelirSatirlari.sgkK, [S.DIGER_GELIR]: gelirSatirlari.digerK,
    // Spec 0171 R12, Karar 42: TRY iade artı döviz iade × iadenin kuru (aylık raporun satistanIade alanından, tek yol).
    [S.IADE]: iadeKzToplami((kaynak?.aylik || []).map(a => a?.satistanIade)),
  };
  const elle = girdiler?.elleSatirlar || {};
  // Spec 0170 Karar 34: SGK teşviki satırı elle girişten otomatiğe döndü; açık dönemde eski elle değer yazılmış ve düzeltme boşsa
  // o değer okuma anında düzeltme sayılır (girilmiş rakam sessizce kaybolmasın; göç ve yazım yok).
  // Spec 0170 Karar 34, spec 0171 Karar 41: elle girişten otomatiğe dönen satırlarda açık dönemin eski elle değeri yazılmış ve
  // düzeltme boşsa o değer okuma anında düzeltme sayılır (girilmiş rakam sessizce kaybolmasın; göç ve yazım yok). Ekran satıra
  // dokunulunca eski değeri siler (KarZararTablosu).
  const etkinGirdi = ELLEDEN_OTOYA.reduce((g, id) => {
    const eski = elle[id];
    return eski != null && eski !== "" && (g?.duzeltmeler?.[id] == null || g.duzeltmeler[id] === "")
      ? { ...g, duzeltmeler: { ...(g?.duzeltmeler || {}), [id]: eski } } : g;
  }, girdiler);
  const satirlar = KZ_SATIRLARI.map(s => {
    if (s.kaynak === "oto") return { ...s, oneriK: oneri[s.id], ...satirDegeri(etkinGirdi, s.id, oneri[s.id]) };
    return { ...s, oneriK: null, tutarK: kurusOf(elle[s.id]), duzeltildi: false };
  });
  const serbest = (girdiler?.serbestSatirlar || []).map((x, i) => ({ id: x.id ?? `s${i + 1}`, ad: x.ad, taraf: x.taraf === TARAF.GIDER ? TARAF.GIDER : TARAF.GELIR, kaynak: "serbest", tutarK: kurusOf(x.tutar) }));
  const hepsi = [...satirlar, ...serbest];
  const gelirToplamK = hepsi.filter(s => s.taraf === TARAF.GELIR).reduce((t, s) => t + s.tutarK, 0);
  const giderToplamK = hepsi.filter(s => s.taraf === TARAF.GIDER).reduce((t, s) => t + s.tutarK, 0);
  const kkegTurK = toplamlar.get(S.KKEG_GIDER);
  return {
    satirlar, serbest, gelirToplamK, giderToplamK, karK: gelirToplamK - giderToplamK,
    faturaliTlK: tryOf(gelir, [...YURTICI_TIPLER, YURTDISI_TIP]),
    bilgi: {
      faturasizK: tryOf(gelir, FATURASIZ_TIPLER), faturasizDoviz: dovizOf(gelir, FATURASIZ_TIPLER),
      dovizSatislar: dovizOf(gelir, [...YURTICI_TIPLER, YURTDISI_TIP]), eldenK: pd.eldenK,
      sahipsizAdet: Number(kaynak?.aylik?.[0]?.sahipsizAdet) || 0,
      // Spec 0169 R6, R12: kur farkına girmeyen satış tahsilatlarının sayaçları; kapanışla donar.
      ...(kaynak?.kur?.satis ? { satisKurSayac: { ...kaynak.kur.satis.sayac, eksik: kaynak.kur.satis.eksik } } : {}),
    },
    kkegOneriK: kurus(gr.kisitli?.kkegToplam || 0) + kkegTurK,
    eslesmemisTurSayisi: eslesmemis.size,
    ...(gelirSatirlari.eslemesizSayisi ? { eslemesizGelirTurSayisi: gelirSatirlari.eslemesizSayisi } : {}), // spec 0170 AC-27
    kapsam: gr.yururlukOncesi ? { durum: "oncesi" } : gr.kapsamDisi ? { durum: "kismi", ...gr.kapsamDisi } : { durum: "tam" },
  };
};

// ── Matrah (R21, R22, C1) ──
export const matrahHesapla = (karK, girdiler = {}) => {
  const mali = girdiler?.mali || {};
  const turetilenK = MALI_ALANLAR.reduce((t, a) => t + a.isaret * kurusOf(mali[a.id]), karK);
  const e = girdiler?.matrahElle;
  const elle = e != null && e !== "";
  return { turetilenK, matrahK: elle ? kurusOf(e) : turetilenK, elle };
};

// ── Vergi (R23–R25/2) ──
const oranUygula = (k, oran) => Math.round(Math.max(0, k) * Number(oran) / 100);
export const sahisVergisi = (matrahK, dilimler = []) => {
  let kalan = Math.max(0, matrahK), onceki = 0, vergi = 0;
  const detay = [];
  for (const d of dilimler) {
    if (kalan <= 0) break;
    const ustK = d.ustSinir == null ? Infinity : kurus(d.ustSinir);
    const dilimK = Math.min(kalan, ustK - onceki);
    if (dilimK > 0) { const v = oranUygula(dilimK, d.oran); vergi += v; detay.push({ dilimK, oran: d.oran, vergiK: v }); kalan -= dilimK; }
    onceki = ustK;
  }
  return { vergiK: vergi, detay };
};
// C2: dönem türü `tur` parametresiyle gelir; varsayılan yıllık = bugünkü davranış.
export const vergiHesapla = ({ matrahK, rejim, tablo, girdiler = {}, tur = DONEM_TURU.YILLIK }) => {
  if (rejim === VERGI_REJIMI.SAHIS) {
    if (tur === DONEM_TURU.GECICI) {
      // Spec 0175 R1, R6/2: geçici dönemde matrahın tamamına tek oran; şekil aynı, tek elemanlı dizi. Spec 0177 R8, R8/2: oran kendi
      // alanından, kapı dönem türüne göre (geçicide tarifeye hiç bakılmaz).
      const oran = geciciOranOf(tablo);
      if (oran == null) return { neden: KZ_METIN.geciciOranYok };
      const dilimK = Math.max(0, matrahK), vergiK = oranUygula(dilimK, oran);
      return { neden: null, hesaplananK: vergiK, odenecekVergiK: vergiK, uygulanan: "hesaplanan", detay: dilimK > 0 ? [{ dilimK, oran, vergiK }] : [], tekOran: oran };
    }
    if (!tablo?.sahis?.length) return { neden: KZ_METIN.oranYok };
    const s = sahisVergisi(matrahK, tablo.sahis);
    return { neden: null, hesaplananK: s.vergiK, odenecekVergiK: s.vergiK, uygulanan: "hesaplanan", detay: s.detay };
  }
  // Kurum (Ltd ve A.Ş. aynı tablo, R3).
  const kz = girdiler?.kazanc || {};
  const girilmis = KAZANC_TURLERI.filter(t => kz[t.id] != null && kz[t.id] !== "");
  if (!girilmis.length) return { neden: KZ_METIN.kazancYok };
  const toplamK = KAZANC_TURLERI.reduce((t, x) => t + kurusOf(kz[x.id]), 0);
  if (toplamK !== matrahK) return { neden: KZ_METIN.kazancFark(trKurus(toplamK - matrahK)) };
  let hesaplananK = 0;
  const detay = [];
  for (const t of KAZANC_TURLERI) {
    const k = kurusOf(kz[t.id]);
    if (!k) continue;
    const oran = tablo?.kurum?.[t.id];
    if (oran == null) return { neden: `${t.ad} oranı girilmemiş; vergi hesaplanmadı.` };
    const v = oranUygula(k, oran); hesaplananK += v; detay.push({ tur: t.id, ad: t.ad, kazancK: k, oran, vergiK: v });
  }
  const am = girdiler?.asgariMatrah;
  let asgariK = null, asgariNeden = null;
  if (am == null || am === "") asgariNeden = KZ_METIN.asgariYok;
  else if (tablo?.kurum?.asgari == null) asgariNeden = "Asgari vergi oranı girilmemiş; asgari vergi hesaplanmadı.";
  else asgariK = oranUygula(kurusOf(am), tablo.kurum.asgari);
  const asgariUygulanir = asgariK != null && asgariK > hesaplananK;
  return { neden: null, hesaplananK, asgariK, asgariNeden, odenecekVergiK: asgariUygulanir ? asgariK : hesaplananK, uygulanan: asgariUygulanir ? "asgari" : "hesaplanan", detay };
};

// ── Geçici vergi mahsubu (R26; spec 0175 R7–R10): iki türde de öneri ──
// Kapsanan, kendisi olmayan (kimlikle, R7/2), kapanmış geçici dönemler. Geçicide donmuş ödenecek vergi (tahakkuk yeter, R9/2),
// yıllıkta yalnız ödenmiş taksitler (R9).
// Triyaj bulgu 1: vergisi hesaplanmadan kapanmış (donmuş ödenecek vergisi boş) kapsanan dönemler öneriye sıfır girer; sayısı
// `vergisizSayi` ile döner ve ibarede yazılır (kullanıcı o dönemin mahsubunu elle girmesi gerektiğini bilsin).
// Spec 0178 R23, R23/2 (Karar 37): yıllık kolun "ödenmiş" ölçütü bağlı gider kaleminin ödemesinden (tek okuyucu
// `vergiOdemesi.taksitOdemeleri`'nin sonucu `odeme`); taksit başına ödenen tutar, taksidin tutarıyla sınırlı.
export const geciciMahsupKapsami = (d, donemler = [], odeme = null) => {
  if (!d) return { oneriK: 0, vergisizSayi: 0 };
  let t = 0, vergisiz = 0;
  for (const g of donemler || []) {
    if (!g || g.deletedAt || g.tur !== DONEM_TURU.GECICI || String(g.id) === String(d.id) || !(d.baslangicAy <= g.baslangicAy && g.bitisAy <= d.bitisAy)) continue;
    const k = kapanisOf(g);
    if (!k) continue;
    if (k.vergiNeden) { vergisiz++; continue; } // kapanış görüntüsü vergisiz kapanışta nedeni saklar
    if (d.tur === DONEM_TURU.GECICI) t += Math.max(0, Number(k.odenecekK) || 0);
    else for (const ts of k.taksitler || []) t += taksitDurumu(odeme, g.id, ts).odenenK;
  }
  return { oneriK: t, vergisizSayi: vergisiz };
};
export const geciciMahsupOnerisi = (d, donemler = [], odeme = null) => geciciMahsupKapsami(d, donemler, odeme).oneriK;
// R12: mahsup satırının ibaresi (iki adlı metin).
export const MAHSUP_IBARESI = Object.freeze({
  [DONEM_TURU.GECICI]: "Öneri: bu dönemin içinde kalan kapanmış geçici dönemlerin ödenecek vergisi (ödenmemiş olanlar da sayılır)",
  [DONEM_TURU.YILLIK]: "Öneri: bu yılın kapanmış geçici dönemlerinin ödenmiş vergisi (gider kaleminden)",
});
export const mahsupVergisizMetni = (n) => `Vergisi hesaplanmadan kapanmış ${n} dönem öneriye girmedi; ödediyseniz mahsubu elle girin.`;
export const mahsupIbaresi = (tur, oneriK, vergisizSayi = 0) => `${MAHSUP_IBARESI[tur] || MAHSUP_IBARESI[DONEM_TURU.YILLIK]}: ${trKurus(oneriK)}${vergisizSayi > 0 ? `. ${mahsupVergisizMetni(vergisizSayi)}` : ""}`;
// R6, R6/3: tek oranın ibaresi (oran ayarın girdiği ondalıkla, virgülle).
export const TEK_ORAN_KAYNAGI = "vergi ayarlarındaki geçici vergi oranı"; // spec 0177 R8/4
export const tekOranIbaresi = (oran) => `Geçici dönemde tek oran: %${String(oran).replace(".", ",")} (${TEK_ORAN_KAYNAGI})`;

// ── Geçici dönem önerisi (spec 0175 R14–R18; spec 0181 ile çeyreklik, R1, R1/2) ──
export const GECICI_DONEM_ADLARI = Object.freeze(["1. dönem (Ocak-Mart)", "2. dönem (Nisan-Haziran)", "3. dönem (Temmuz-Eylül)", "4. dönem (Ekim-Aralık)"]);
export const GECICI_YIL_ARALIGI = 5;
export const DORDUNCU_DONEM_IPUCU = "Dördüncü geçici vergi dönemi 2025 takvim yılından beri beyan edilir (7566 sayılı Kanun).";
export const CEYREK_UYARISI = "Bitiş ayı takvim çeyreğiyle (Mart, Haziran, Eylül, Aralık) bitmiyor; geçici dönemler genelde çeyrek sonunda biter. Kayıt engellenmez.";
// Spec 0181 R1 (0175 R15 ters çevrildi): çeyreklik aralık; aritmetik dönem numarasından (C9: 0084 taraması ay bölmesini yasaklar).
// Kümülatif aralık kullanıcının elle girişidir (R2).
const ayMetni = (y, a) => `${y}-${String(a).padStart(2, "0")}`;
export const geciciDonemOnerisi = (yil, no) => {
  const n = Number(no), y = Number(yil);
  if (!Number.isInteger(n) || n < 1 || n > 4 || !Number.isInteger(y)) return null;
  return { baslangicAy: ayMetni(y, (n - 1) * 3 + 1), bitisAy: ayMetni(y, n * 3) };
};
export const geciciYilSecenekleri = (bugun) => {
  const y = Number(String(bugun || "").slice(0, 4));
  return Number.isInteger(y) && y > 0 ? Array.from({ length: 2 * GECICI_YIL_ARALIGI + 1 }, (_, i) => y - GECICI_YIL_ARALIGI + i) : [];
};
// R16/2, R16/3, Karar 35: form durumunun öneri geçişi (yıl ve numara yalnız formda, kayda yazılmaz, R14/2).
// Numara seçilince aylar koşulsuz dolar; numara seçiliyken yıl değişirse yeniden dolar; numara yokken yıl aylara dokunmaz.
// Tür yıllığa dönünce numara düşer, aylara dokunulmaz.
export const geciciSecimUygula = (form, degisim = {}) => {
  const f = { ...form, ...degisim };
  if (f.tur !== DONEM_TURU.GECICI) { const { geciciNo: _n, ...r } = f; return r; }
  if ("geciciNo" in degisim || ("geciciYil" in degisim && f.geciciNo)) {
    const o = geciciDonemOnerisi(f.geciciYil, f.geciciNo);
    if (o) return { ...f, ...o };
  }
  return f;
};
// R17: engellemeyen uyarı; doğrulayıcının hata nesnesine girmez.
export const geciciCeyrekUyarisi = (form) => {
  if (form?.tur !== DONEM_TURU.GECICI || !gecerliAyMi(form?.bitisAy)) return null;
  return [3, 6, 9, 12].includes(Number(form.bitisAy.slice(5, 7))) ? null : CEYREK_UYARISI;
};

// ── Taksit ve vade önerisi (spec 0181 R6–R13, C1, C2, C2/2) ──
// Öneri hesaba girmez (C1): yalnız hatırlatmadır, kullanıcı değiştirir. Hafta sonu ve tatil kaydırması yapılmaz (X2, R14).
export const VADE_ONERI_NOTU = "Önerilen vadeler resmî takvime göre hesaplanır; hafta sonu ve resmî tatil kaydırması uygulanmaz, gerçek son gün bir iki gün sapabilir. Vadeyi değiştirebilirsiniz.";
const ayinSonGunu = (ay, n) => donemSonuGunu(String(ayEkleGun(`${ay}-01`, n) || "").slice(0, 7)); // R11/2: bitiş ayına n ay ekle, ayın son günü
// Saf tek öneri yolu: { sayi, vadeler } ya da null. Girdi dönemin BİTİŞ AYIDIR, dönem numarası değil (R6/2).
// Geçici: bitiş ayını izleyen ikinci ayın 17'si, rejimden bağımsız (R6, R6/3; Aralık'ta yıl taşması ay aritmetiğinden, R7/2).
// Yıllık şahıs: iki taksit, bitiş ayına 3 ve 7 ay eklenen ayların son günü (R10a, R11, R11/2). Yıllık kurum: tek taksit, 4 ay
// eklenen ayın son günü (R11a). Yıllıkta rejim yoksa öneri yok (R11b).
export const taksitOnerisi = ({ tur, rejim, bitisAy } = {}) => {
  if (!gecerliAyMi(bitisAy)) return null;
  if (tur === DONEM_TURU.GECICI) return { sayi: 1, vadeler: [ayEkleGun(`${bitisAy}-17`, 2)] };
  if (tur !== DONEM_TURU.YILLIK) return null;
  if (rejim === VERGI_REJIMI.SAHIS) return { sayi: 2, vadeler: [ayinSonGunu(bitisAy, 3), ayinSonGunu(bitisAy, 7)] };
  if (rejim === VERGI_REJIMI.KURUM) return { sayi: 1, vadeler: [ayinSonGunu(bitisAy, 4)] };
  return null;
};

// ── Taksitler (R27, R27/2, AC-35, AC-36, AC-77) ──
// Spec 0181 C2/2: üçüncü parametre `secenek` ({ tur, rejim, bitisAy }) verilmezse çıktı spec öncesiyle birebir (AC-46).
// Verilirse öneri OKUMA ANINDA türetilir, kayda yazılmaz (R8/2): boş vade önerilen listenin aynı konumundaki günü alır (R9/2),
// dolu vade okunmaz bile (C3). Sayı önerisi yalnız sayı boşken ve hiçbir tutar girilmemişken (R10a/2: elle tutarlı eski kayıt
// sıfır tutarlı taksit kazanmasın). Öneri varken sonuç `oneriSayi` ve `vadeNotu` (R15/2), önerilen taksit `vadeOnerildi` taşır.
export const taksitDagit = (odenecekK, plan = {}, secenek = null) => {
  // Triyaj (bulgu 1): ödenecek vergi yoksa öneri yok; yoksa kapanışta donan vade 0 TL'lik taksiti hatırlatıcıya sokardı.
  const oneri = secenek && odenecekK > 0 ? taksitOnerisi(secenek) : null;
  const tutarVar = Array.isArray(plan?.tutarlar) && plan.tutarlar.some(v => v != null && v !== "");
  const sayiBos = plan?.sayi == null || plan.sayi === "";
  const sayi = sayiBos ? (oneri && !tutarVar ? oneri.sayi : 1) : Number(plan.sayi);
  const sayiHata = taksitSayisiDogrula(sayi);
  if (sayiHata) return { hata: sayiHata, taksitler: [] };
  const elle = Array.isArray(plan?.tutarlar) && plan.tutarlar.slice(0, sayi).some(v => v != null && v !== "");
  const tutarlar = elle ? Array.from({ length: sayi }, (_, i) => kurusOf(plan.tutarlar[i])) : esitBol(Math.max(0, odenecekK), sayi);
  const taksitler = tutarlar.map((tutarK, i) => {
    const girilen = plan?.vadeler?.[i] || "";
    const onerilen = !girilen && oneri?.vadeler?.[i] ? oneri.vadeler[i] : "";
    const vade = girilen || onerilen;
    return { id: `t${i + 1}`, sira: i + 1, vade, tutarK, vadeHata: vade && !gecerliGunMu(vade) ? VADE_HATASI : null, ...(onerilen ? { vadeOnerildi: true } : {}) };
  });
  const fark = tutarlar.reduce((a, b) => a + b, 0) - Math.max(0, odenecekK);
  return { hata: elle && fark !== 0 ? taksitToplamHatasi(fark) : null, taksitler, elle, ...(oneri ? { oneriSayi: tutarVar ? 1 : oneri.sayi, vadeNotu: VADE_ONERI_NOTU } : {}) };
};

// ── Kimlik (R8/2, AC-13, AC-63) ──
export const donemKimligi = (d, factory, bugun) => {
  const gun = donemSonuGunu(d?.bitisAy);
  const k = firmaKimligi(factory, gun, "", bugun);
  const bas = firmaKimligi(factory, gecerliAyMi(d?.baslangicAy) ? ayGun(d.baslangicAy) : gun, "", bugun);
  return { gun, tur: k.tur, rejim: vergiRejimi(k.tur), turAdi: sirketTuruAdi(k.tur), unvan: k.evrakUnvani, ikiKimlik: !!(bas.tur && k.tur && bas.tur !== k.tur) };
};

// ── Kapanış (R10, C10) ──
export const kapanisOf = (d) => (d?.kapanis && d.kapanis.kapanisGunu ? d.kapanis : null);
export const kapatilabilirMi = (d, bugun) => {
  const gun = donemSonuGunu(d?.bitisAy);
  return bugun > gun ? null : KZ_METIN.kapanmadi(gun);
};

// ── Tam hesap: ekran, rapor ve kapanışın tek kaynağı ──
// ctx: { kaynak (donemKaynaklari sonucu), turler, factory, vergiAyarlari, donemler, bugun }
export const donemHesabi = (d, ctx = {}) => {
  const girdiler = d?.girdiler || {};
  const kimlik = donemKimligi(d, ctx.factory, ctx.bugun);
  const tablo = karZararTablosu(ctx.kaynak, girdiler, ctx.turler);
  const kap = kapanisOf(d);
  if (kap) {
    // Donmuş dönem: rakamlar okuma anında türetilmez (C10); canlı tablo yalnız sapma için.
    const sapma = tablo.satirlar.filter(s => s.kaynak === "oto" && (kap.satirlar?.[s.id]?.oneriK ?? 0) !== s.oneriK).map(s => ({ id: s.id, ad: s.ad, donmusK: kap.satirlar?.[s.id]?.oneriK ?? 0, canliK: s.oneriK }));
    return { donmus: true, kapanis: kap, kimlik: { ...kimlik, tur: kap.tur, rejim: kap.rejim, turAdi: sirketTuruAdi(kap.tur) }, sapma, canli: tablo };
  }
  const matrah = matrahHesapla(tablo.karK, girdiler);
  const sonuc = { donmus: false, kimlik, tablo, matrah, vergi: null, vergiNeden: null, mahsup: null, taksit: null, oranTablosu: null };
  if (!kimlik.rejim) { sonuc.vergiNeden = KZ_METIN.turYok; sonuc.turYok = true; return sonuc; }
  if (tablo.kapsam.durum === "oncesi") { sonuc.vergiNeden = KZ_METIN.yururlukOncesi; return sonuc; }
  const sec = oranTablosuSec(ctx.vergiAyarlari, kimlik.gun);
  sonuc.oranTablosu = sec.tablo;
  if (!sec.tablo) { sonuc.vergiNeden = sec.neden; return sonuc; }
  const v = vergiHesapla({ matrahK: matrah.matrahK, rejim: kimlik.rejim, tablo: sec.tablo, girdiler, tur: d?.tur === DONEM_TURU.GECICI ? DONEM_TURU.GECICI : DONEM_TURU.YILLIK });
  if (v.neden) { sonuc.vergiNeden = v.neden; return sonuc; }
  sonuc.vergi = v;
  const { oneriK, vergisizSayi } = geciciMahsupKapsami(d, ctx.donemler, ctx.vergiOdeme); // spec 0178: ödeme bağlamı
  const m = girdiler.mahsup;
  const duzeltildi = m != null && m !== "";
  const mahsupK = duzeltildi ? kurusOf(m) : oneriK;
  // spec 0175 R12/2: öneri iki türde de hesaplanır; ekran ibareyi bu işaretten çizer. `vergisizSayi` yalnız varken (triyaj bulgu 1).
  sonuc.mahsup = { oneriK, mahsupK, duzeltildi, oneriVar: true, ...(vergisizSayi ? { vergisizSayi } : {}) };
  sonuc.odenecekK = Math.max(0, v.odenecekVergiK - mahsupK);
  sonuc.taksit = taksitDagit(sonuc.odenecekK, girdiler.taksit, { tur: d?.tur, rejim: kimlik.rejim, bitisAy: d?.bitisAy }); // spec 0181 C2/2, R10/2: rejim bitiş ayının kimliğinden
  return sonuc;
};
export const kapanisGoruntusu = (d, h, bugun) => ({
  kapanisGunu: bugun, tur: h.kimlik.tur, rejim: h.kimlik.rejim, oranTablosu: h.oranTablosu || null,
  satirlar: Object.fromEntries(h.tablo.satirlar.map(s => [s.id, { oneriK: s.oneriK, tutarK: s.tutarK, duzeltildi: s.duzeltildi }])),
  serbest: h.tablo.serbest.map(s => ({ ad: s.ad, taraf: s.taraf, tutarK: s.tutarK })),
  gelirToplamK: h.tablo.gelirToplamK, giderToplamK: h.tablo.giderToplamK, karK: h.tablo.karK,
  matrahK: h.matrah.matrahK, matrahElle: h.matrah.elle, vergiNeden: h.vergiNeden || null,
  // Triyaj (bulgu 6): matrahın nasıl türediği de donar (düzeltmeler, türetilen matrah, kurumda kazanç ayrımı ve asgari matrah).
  matrahTuretilenK: h.matrah.turetilenK,
  mali: Object.fromEntries(MALI_ALANLAR.map(m => [m.id, maliKurus(d?.girdiler, m.id)])),
  ...(h.kimlik?.rejim === VERGI_REJIMI.KURUM ? { kazanc: Object.fromEntries(KAZANC_TURLERI.map(t => [t.id, kurusOf(d?.girdiler?.kazanc?.[t.id])])),
    asgariMatrahK: d?.girdiler?.asgariMatrah == null || d.girdiler.asgariMatrah === "" ? null : kurusOf(d.girdiler.asgariMatrah) } : {}),
  hesaplananK: h.vergi?.hesaplananK ?? null, asgariK: h.vergi?.asgariK ?? null, uygulanan: h.vergi?.uygulanan ?? null, odenecekVergiK: h.vergi?.odenecekVergiK ?? null,
  mahsupK: h.mahsup?.mahsupK ?? null, odenecekK: h.odenecekK ?? null,
  taksitler: (h.taksit?.taksitler || []).map(t => ({ id: t.id, sira: t.sira, vade: t.vade, tutarK: t.tutarK })),
  bilgi: h.tablo.bilgi, kapsam: h.tablo.kapsam,
});
// Kapatmayı engelleyen nedenler: dönem bitmemiş, taksit planı hatalı.
// Triyaj (bulgu 1): girdilerde geçersiz tutar varsa kapatılmaz (motor onu 0 sayardı ve 0 olarak donardı).
export const girdiHatasiVar = (g = {}) => {
  const degerler = [
    ...Object.values(g.elleSatirlar || {}), ...Object.values(g.duzeltmeler || {}), ...Object.values(g.mali || {}), ...Object.values(g.kazanc || {}),
    g.asgariMatrah, g.mahsup, g.matrahElle, ...(g.serbestSatirlar || []).map(x => x?.tutar), ...((g.taksit?.tutarlar) || []),
  ];
  return degerler.some(v => tutarGecersizMi(v));
};
// Vergisiz kapatılabilen "bilinçli boş" nedenler (oran tablosu yok ya da dönem tablodan önce, yürürlük öncesi); bunlar onay metninde
// söylenir. Öteki vergi nedenleri (kazanç farkı, kazanç ya da oran eksik) kapatmayı engeller (R25/2, AC-80).
export const vergisizKapatilabilirMi = (h) => !h?.vergiNeden || h.vergiNeden === KZ_METIN.oranYok || h.vergiNeden === KZ_METIN.yururlukOncesi
  || h.vergiNeden === KZ_METIN.oranOnce(h?.kimlik?.gun);
export const kapatmaNedeni = (d, h, bugun) => kapatilabilirMi(d, bugun) || (girdiHatasiVar(d?.girdiler) ? GECERSIZ_GIRDI_NEDENI : null)
  || (h?.turYok ? KZ_METIN.turYok : null) || (!vergisizKapatilabilirMi(h) ? h.vergiNeden : null)
  || h?.taksit?.hata || (h?.taksit?.taksitler || []).find(t => t.vadeHata)?.vadeHata || null;

// R33: karşılaştırma satırı (donmuşsa donmuş rakamlar).
export const ozetOf = (h) => (h?.donmus
  ? { karK: h.kapanis.karK, matrahK: h.kapanis.matrahK, odenecekK: h.kapanis.odenecekK }
  : { karK: h?.tablo?.karK ?? null, matrahK: h?.matrah?.matrahK ?? null, odenecekK: h?.odenecekK ?? null });
export const KARSILASTIRMA_MAX = 2;
export const karsilastirmaSec = (secili = [], id) => {
  const l = secili.map(String);
  if (l.includes(String(id))) return l.filter(x => x !== String(id));
  const y = [...l, String(id)];
  return y.length > KARSILASTIRMA_MAX ? y.slice(y.length - KARSILASTIRMA_MAX) : y;
};
