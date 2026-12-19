// Spec 0187: maliyet eksiğinin nedeni. Canlı veriye bağlanmaz; her parça bir kovayı ya da çözülen bir hâli temsil eder.
// Kovalar (R4): bilesenYok, bilesenMaliyet, malzeme, islemKalemi, eskiKalem, elleDoviz, tutarYok; ayrıca parcaYok (kit satırı).
const mk = (o) => ({ tur: "malzeme", adet: 1, ...o });
const islem = (ad, tutar, o = {}) => ({ tur: "islem", ad, tutar, ...o });
export const MALZEMELER = [
  { id: 701, ad: "Çelik", ozgulAgirlik: 7.85, kiloFiyati: 100 },
  { id: 702, ad: "Fiyatsız çelik", ozgulAgirlik: 7.85 }, // 0148: fiyatı girilmemiş
  { id: 703, ad: "Çöpteki çelik", ozgulAgirlik: 7.85, kiloFiyati: 90, deletedAt: "2026-12-01T10:00:00" },
];
export const PARCALAR = [
  { id: 1, ad: "Elle parça", maliyet: 50 },
  { id: 2, ad: "Maliyetsiz", tedarikciId: 1 },
  { id: 3, ad: "Çöpteki parça", maliyet: 20, deletedAt: "2026-12-01T10:00:00" },
  { id: 4, ad: "Malzemeli", maliyetKalemleri: [mk({ malzemeId: 701, bicim: "mil", cap: 30, boy: 100 })] },
  { id: 5, ad: "Çöpteki malzemeli", maliyetKalemleri: [mk({ malzemeId: 703, bicim: "mil", cap: 30, boy: 100 })] },
  { id: 6, ad: "Fiyatsız malzemeli", maliyetKalemleri: [mk({ malzemeId: 702, bicim: "mil", cap: 30, boy: 100 })] },
  { id: 7, ad: "Kursuz işlem", maliyetKalemleri: [islem("Kaplama", 10, { paraBirimi: "USD" })] },
  { id: 8, ad: "Eski kalemli", maliyetKalemleri: [{ tur: "islem", islemId: 99, miktar: 1 }, mk({ malzemeId: 703, bicim: "mil", cap: 30, boy: 100 })] },
  { id: 9, ad: "Kursuz elle döviz", maliyet: 10, maliyetParaBirimi: "USD" },
  { id: 10, ad: "Tutarsız kalemli", maliyetKalemleri: [islem("Torna", "")] },
  { id: 11, ad: "Bileşeni çöpte set", setIcerigi: [{ partId: "3", miktar: 2 }, { partId: "1", miktar: 1 }, { partId: "404", miktar: 1 }] },
  { id: 12, ad: "Bileşeni maliyetsiz set", setIcerigi: [{ partId: "2", miktar: 2 }, { partId: "1", miktar: 1 }, { partId: "11", miktar: 1 }] },
  { id: 13, ad: "Karışık set", setIcerigi: [{ partId: "3", miktar: 1 }, { partId: "2", miktar: 1 }] },
  { id: 14, ad: "Tam set", setIcerigi: [{ partId: "1", miktar: 2 }, { partId: "4", miktar: 1 }] },
  // 0097: boşaltma kaydı (tarihli dal, R4/3): 2026-06'dan sonra maliyet yok, bugün 30.
  { id: 15, ad: "Tarihli", maliyet: 30, maliyetGecmisi: [{ gecerli: "", kurus: 2500 }, { gecerli: "2026-06-01", kurus: null }, { gecerli: "2026-09-01", kurus: 3000 }] },
];
export const CANLI = PARCALAR.filter(p => !p.deletedAt);
const r = (partId, ad, miktar = 1) => ({ partId, ad, miktar });
// Eksiksiz model (AC-5): anahtar hiç yazılmaz.
export const TAM = { model: "AK_TAM", defaultParcalar: [r("1", "Elle parça", 2), r("4", "Malzemeli"), r("14", "Tam set")], ekMaliyetler: [{ ad: "Montaj", tutar: 100 }] };
// Yalnız kataloğda olmayan (AC-1): çöpteki parça, hiç olmayan kimlik, adsız ölü satır.
export const SILINMIS = { model: "AK_SIL", defaultParcalar: [r("3", "Çöpteki parça"), r("888", "Yok böyle"), r("889", ""), r("1", "Elle parça")] };
// Yalnız maliyeti çözülemeyen (AC-2): yedi kova.
export const MALIYETSIZ = { model: "AK_MAL", defaultParcalar: [r("2", "Maliyetsiz"), r("5", "Çöpteki malzemeli"), r("6", "Fiyatsız malzemeli"), r("7", "Kursuz işlem"),
  r("8", "Eski kalemli"), r("9", "Kursuz elle döviz"), r("10", "Tutarsız kalemli"), r("11", "Bileşeni çöpte set"), r("12", "Bileşeni maliyetsiz set")] };
// İkisi birden (AC-3).
export const KARISIK = { model: "AK_KAR", defaultParcalar: [r("3", "Çöpteki parça"), r("888", "Yok böyle"), r("2", "Maliyetsiz"), r("13", "Karışık set"), r("1", "Elle parça")] };
export const MODELLER = [TAM, SILINMIS, MALIYETSIZ, KARISIK];
export const KATALOG = { standardModels: [TAM], customModels: [SILINMIS, MALIYETSIZ, KARISIK], parts: PARCALAR, malzemeler: MALZEMELER };
