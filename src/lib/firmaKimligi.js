// Spec 0166: tarihli firma kimliği. Firmanın bir tarihteki unvanı ve şirket türü TEK okuma yolundan okunur (C1); çıktılar,
// e-posta şablonları ve spec 0167'nin vergi ekranı bu modülü çağırır. Kimlik satırları `factory.kimlikGecmisi`'nde
// `[{ from, unvan, tur }]` (Karar 37); liste boşken ya da tarih ilk satırdan önceyken firma kaydının alanları okunur (C4, R5).
// React almaz, veri yazmaz. Saatin tek okuması `bugun` parametresinin varsayılanıdır (Karar 30): kurucular saat okumaz.
import { gecerliGunMu, gunMetni } from "./gecerlilik";
import { yerelBugun } from "./utils";

// ── Şirket türü ve vergi rejimi: tek sabit kümesi (C7, R11/2, R19) ──
export const SIRKET_TURU = Object.freeze({ SAHIS: "sahis", LTD: "ltd", AS: "as" });
export const SIRKET_TURLERI = Object.freeze([SIRKET_TURU.SAHIS, SIRKET_TURU.LTD, SIRKET_TURU.AS]);
export const SIRKET_TURU_ADLARI = Object.freeze({
  [SIRKET_TURU.SAHIS]: "Şahıs işletmesi",
  [SIRKET_TURU.LTD]: "Limited Şirket",
  [SIRKET_TURU.AS]: "Anonim Şirket",
});
export const VERGI_REJIMI = Object.freeze({ SAHIS: "sahis", KURUM: "kurum" });
const REJIM = Object.freeze({
  [SIRKET_TURU.SAHIS]: VERGI_REJIMI.SAHIS,
  [SIRKET_TURU.LTD]: VERGI_REJIMI.KURUM,
  [SIRKET_TURU.AS]: VERGI_REJIMI.KURUM,
});
// R19: Limited ve Anonim ikisi de kurum; tanınmayan ya da boş tür için null (sessizce şahıs sayılmaz, R2).
export const vergiRejimi = (tur) => REJIM[tur] ?? null;
export const sirketTuruAdi = (tur) => SIRKET_TURU_ADLARI[tur] || "";

// ── Dönemin güne çevrimi: tek yardımcı (R15, C10) ──
// "2027" → "2027-12-31", "2027-01" → "2027-01-31", geçerli gün aynen; tanınmayan değer "" (okuma yolu bugüne düşer).
export const donemSonuGunu = (donem) => {
  const d = String(donem ?? "").trim();
  if (/^\d{4}$/.test(d)) return `${d}-12-31`;
  const m = /^(\d{4})-(\d{2})$/.exec(d);
  if (m) {
    const y = Number(m[1]), a = Number(m[2]);
    if (a < 1 || a > 12) return "";
    const son = new Date(Date.UTC(y, a, 0)).getUTCDate();
    return `${m[1]}-${m[2]}-${String(son).padStart(2, "0")}`;
  }
  return gecerliGunMu(d) ? d : "";
};

// ── Liste ──
// Okuma sıralamayı kendisi yapar (AC-6, R6/4): başlangıcı geçerli günler, eskiden yeniye. Kayıttaki sıra önemsizdir.
export const kimlikListesi = (factory) => {
  const g = factory?.kimlikGecmisi;
  if (!Array.isArray(g)) return [];
  return g.filter(s => s && gecerliGunMu(s.from)).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
};
// Ekranın listesi en yeni üstte (R6/4).
export const kimlikListesiYeniUstte = (factory) => kimlikListesi(factory).reverse();

// Firma kaydının bugünkü unvanları (R10 zinciri). Liste boşken ve ilk satırın öncesinde okunur.
const kayitUnvanlari = (f, yedek) => {
  const evrak = f.evrakFirmaAdi || f.name || yedek;
  return { evrak, fatura: f.faturaFirmaAdi || evrak };
};
export const kayitEvrakUnvani = (factory, yedek = "") => kayitUnvanlari(factory || {}, yedek).evrak;

// ── Tek okuma yolu (C1, C3, R3–R5/2, R10/2) ──
// Üç dal tek fonksiyonda: (1) başlangıcı tarihe eşit ya da küçük en geç satır, (2) ilk satırdan önceki tarih → firma kaydı,
// (3) tarihsiz ya da takvimde geçersiz tarih → bugün. Emsal getKdvRateForDate'in "ilk dönem" kenar dalı bilerek kopyalanmadı.
// Dönüş: { unvan, evrakUnvani, faturaUnvani, tur, satir } (tur ve satir firma kaydından okunduğunda null).
export const firmaKimligi = (factory, tarih, yedek = "", bugun = yerelBugun()) => {
  const f = factory || {};
  const gun = gecerliGunMu(tarih) ? tarih : bugun;
  let satir = null;
  for (const s of kimlikListesi(f)) {
    if (s.from <= gun) satir = s;
    else break;
  }
  const k = kayitUnvanlari(f, yedek);
  if (!satir) return { unvan: k.evrak, evrakUnvani: k.evrak, faturaUnvani: k.fatura, tur: null, satir: null };
  const unvan = String(satir.unvan ?? "").trim() || k.evrak;
  return { unvan, evrakUnvani: unvan, faturaUnvani: f.faturaFirmaAdi || unvan, tur: SIRKET_TURU_ADLARI[satir.tur] ? satir.tur : null, satir };
};

// Çözülmüş unvanı taşıyan firma nesnesi: `firmaBlok` ve `raporSunumu.belgeAcilis` yalnız `unvan` okur (Karar 32).
export const unvanliFirma = (factory, unvan) => ({ ...(factory || {}), unvan });

// ── Doğrulama (R1/2, R1/3, R2, R7) ──
export const UNVAN_MAX = 120;
export const KIMLIK_TARIH_HATASI = "Başlangıç tarihi takvimde var olan bir gün olmalı.";
export const kimlikAyniTarihHatasi = (t) => `${gunMetni(t)} tarihinde başlayan bir kimlik satırı zaten var.`;
export const KIMLIK_UNVAN_BOS_HATASI = "Unvan boş bırakılamaz.";
export const KIMLIK_UNVAN_UZUN_HATASI = `Unvan en çok ${UNVAN_MAX} karakter olabilir.`;
export const KIMLIK_TUR_HATASI = "Şirket türünü seçin.";

// `haricFrom`: düzenlenen satırın kayıttaki başlangıcı (kendisiyle çakışmasın). Dönüş { hata: { from?, unvan?, tur? } | null, satir }.
export const kimlikSatiriDogrula = (giris, factory, haricFrom = null) => {
  const from = String(giris?.from ?? "").trim();
  const unvan = String(giris?.unvan ?? "").trim();
  const tur = giris?.tur;
  const hata = {};
  if (!gecerliGunMu(from)) hata.from = KIMLIK_TARIH_HATASI;
  else if (kimlikListesi(factory).some(s => s.from === from && s.from !== haricFrom)) hata.from = kimlikAyniTarihHatasi(from);
  if (!unvan) hata.unvan = KIMLIK_UNVAN_BOS_HATASI;
  else if (unvan.length > UNVAN_MAX) hata.unvan = KIMLIK_UNVAN_UZUN_HATASI;
  if (!SIRKET_TURLERI.includes(tur)) hata.tur = KIMLIK_TUR_HATASI;
  return Object.keys(hata).length ? { hata, satir: null } : { hata: null, satir: { from, unvan, tur } };
};

// Listenin yeni hâli: `haricFrom` satırı çıkar, `satir` (varsa) eklenir; eskiden yeniye. Boş liste `undefined` (Karar 33, C2).
export const kimlikListesiYaz = (factory, { haricFrom = null, satir = null } = {}) => {
  const liste = kimlikListesi(factory).filter(s => s.from !== haricFrom).map(s => ({ from: s.from, unvan: s.unvan, tur: s.tur }));
  if (satir) liste.push(satir);
  liste.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  return liste.length ? liste : undefined;
};

// R6/2, Karar 35: "Mevcut unvanı ilk kimlik satırı olarak ekle" düğmesi, listede firma kaydının evrak unvanını taşıyan satır yokken.
export const mevcutUnvanEklenebilirMi = (factory) => {
  const ad = kayitEvrakUnvani(factory);
  return !!ad && !kimlikListesi(factory).some(s => s.unvan === ad);
};

// R9/2: başlangıcı bugünden sonra olan satır.
export const yururlugeGirmediMi = (satir, bugun) => !!satir && satir.from > bugun;

// ── Ekran metinleri (C8) ──
export const KIMLIK_BASLIGI = "Firma Kimliği (Unvan ve Şirket Türü)";
export const KIMLIK_ACIKLAMA = "Her çıktı kendi tarihindeki unvanı basar. Unvan ya da şirket türü değişince yeni bir satır ekleyin; eski satırları silmeyin.";
export const BUGUN_GECERLI_ETIKETI = "Bugün geçerli kimlik";
export const KIMLIK_YOK_IBARESI = "Kimlik satırı yok; bütün çıktılar Firma Bilgileri'ndeki unvanı basar.";
export const YURURLUGE_GIRMEDI = "yürürlüğe girmedi";
export const MEVCUT_UNVAN_DUGMESI = "Mevcut unvanı ilk kimlik satırı olarak ekle";
export const KIMLIK_EKLE_DUGMESI = "Kimlik Satırı Ekle";
export const KIMLIK_FATURA_IPUCU = "Yurt dışı faturası için ayrı unvan Firma Bilgileri'ndeki \"Yurt Dışı Fatura Firma Adı\" alanında kalır; burada tek unvan girilir.";
export const KIMLIK_EVRAK_NOTU = "Liste doluyken Firma Bilgileri'ndeki \"Evrak'ta Görünen Firma Adı\", ilk kimlik satırından önceki tarihli belgelerin unvanıdır. Unvan değişikliğini o alana değil, yeni bir kimlik satırı olarak girin.";
export const KIMLIK_UNVANSIZ_IBARESI = "Firma Bilgileri'nde unvan girilmemiş";
export const KIMLIK_TUR_YOK = "Şirket türü girilmedi";
export const FABRIKA_AD_UYARISI = "Unvan değişikliği Ayarlar › Firma › Firma Kimliği'nden yeni bir satır olarak girilir. Bu ad kayıtları fabrikaya bağlayan anahtardır; yalnız yazım hatası düzeltmek için değiştirin.";
// R6/3: silme onayı hangi tarihten sonraki çıktıların etkilendiğini yazar.
export const kimlikSilmeOnayMetni = (factory, satir) => {
  const kalan = { ...(factory || {}), kimlikGecmisi: kimlikListesiYaz(factory, { haricFrom: satir.from }) || [] };
  const yeni = firmaKimligi(kalan, satir.from, "", satir.from).evrakUnvani;
  // Triyaj (bulgu 4): ara ibare yalnız sonraki satır varken; firma kaydında ad da yoksa boş unvan yerine ibare.
  const sonrakiVar = kimlikListesi(factory).some(s => s.from > satir.from);
  const ara = sonrakiVar ? " (bir sonraki satırın başlangıcına kadar)" : "";
  const sonuc = yeni ? `"${yeni}" unvanıyla basılır` : `firma unvanı olmadan basılır (${KIMLIK_UNVANSIZ_IBARESI})`;
  return `${gunMetni(satir.from)} ve sonrasında tarihli çıktılar${ara} artık ${sonuc}.`;
};
