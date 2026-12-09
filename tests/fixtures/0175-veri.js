// Spec 0175: geçici vergi dönemi testlerinin ortak verisi (0167 düzeneği). Altınlar `0175-once.json` (geçici dönemsiz) ve
// `0175-gecici-once.json` (geçici dönemli) bu veriyle spec ÖNCESİ koddan üretildi; veriyi değiştirmek altınları geçersiz kılar.
import { donemKaynaklari, DONEM_TURU } from "../../src/lib/karVergi";
import { satisVeri, satisSecenek, GIDERLER, HAREKETLER, turler, tedarikciler } from "./0167-veri";

export const T = turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
export const VERI = { satisVeri, satisSecenek, giderler: GIDERLER, turler: T, tedarikciler, yururlukAy: "2026-01", hareketler: HAREKETLER };
export const SAHIS = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
export const LTD = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Ltd. Şti.", tur: "ltd" }] };
// Bilerek SIRASIZ dilimler (R2/2): en küçük üst sınırlı dilim ikinci eleman.
// spec 0177 ile (Karar 39): geçici oran kendi alanında; bugünkü ilk dilim oranı (15) girildi, rakamlar aynı kalır.
export const AYAR = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 300000, oran: 20 }, { ustSinir: 100000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25, ihracat: 20, uretim: 24, asgari: 10 }, geciciOran: 15 }] };
export const KURUM_GIRDI = { matrahElle: "100.000", kazanc: { genel: "60.000", ihracat: "40.000" }, asgariMatrah: "90.000" };
export const YILLIK = { id: 1, tur: DONEM_TURU.YILLIK, baslangicAy: "2026-01", bitisAy: "2026-12" };
export const YILLIK_KURUM = { ...YILLIK, id: 2, girdiler: KURUM_GIRDI };
// Kapanmış 1. dönem (donmuş ödenecek vergi 12.340 ₺, taksit planı elle değiştirilmiş: toplam farklı ve ödenmemiş).
export const G1 = { id: 11, tur: DONEM_TURU.GECICI, baslangicAy: "2026-01", bitisAy: "2026-03",
  kapanis: { kapanisGunu: "2026-05-01", odenecekK: 1234000, mahsupK: 0, taksitler: [{ id: "t1", tutarK: 1000000 }] } };
export const G2 = { id: 12, tur: DONEM_TURU.GECICI, baslangicAy: "2026-01", bitisAy: "2026-06" }; // kümülatif, açık
export const G3 = { id: 13, tur: DONEM_TURU.GECICI, baslangicAy: "2026-07", bitisAy: "2026-09" }; // çeyreklik, açık
export const ctx = (d, o = {}) => ({ kaynak: donemKaynaklari(d, VERI), turler: T, factory: SAHIS, vergiAyarlari: AYAR, donemler: [d], bugun: "2027-01-10", ...o });
