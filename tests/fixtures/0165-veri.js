// Spec 0165: müşteri listesi satış tipi süzgeci test verisi. On altı makina kaydı: altı satış tipinin hepsi (biri sıfır kalsın diye
// "Faturasız Yurtdışı" yok), tipi girilmemiş ve tanınmayan tipli iki eski kayıt (Faturalı Yurtiçi okunur), iki işaret birlikte
// (istisna kazanır), aynı firmanın farklı tipte iki makinası (gruplu görünüm), garantisi bitmiş ve borçlu kayıtlar.
export const FY = "Faturalı Yurtiçi";
const k = (id, name, faturali, ek = {}) => ({ id, name, model: "AK100", serialNo: `S${id}`, currency: "TRY", installDate: `2026-0${1 + (id % 9)}-1${id % 10}`,
  faturali, faturaBedeli: 100000, fabrikaSatisBedeli: 100000, warrantyEnd: id % 3 === 0 ? "2020-01-01" : "2099-01-01", ...ek });
export const MUSTERILER = [
  k(1, "Alfa Gıda", FY),
  k(2, "Beta Gıda", "Faturasız Yurtiçi"),
  k(3, "Gama Makine", "Faturasız Yurtiçi"),
  k(4, "Delta Yemek", "Faturalı Yurtdışı", { currency: "EUR" }),
  k(5, "Epsilon Gıda", FY, { ihracKayitli: true }),
  k(6, "Zeta Lokanta", FY, { kdvIstisnali: true, tesvikBelgeNo: "TB-1" }),
  k(7, "Eta Döner", ""),
  k(8, "Teta Gıda", "Faturalı Yurt İçi"),
  k(9, "Iota Kasap", FY, { ihracKayitli: true, kdvIstisnali: true }),
  k(10, "Alfa Gıda", "Faturasız Yurtiçi"),
  k(11, "Kappa Köfte", FY, { kalanBorc: 5000 }),
  k(12, "Lambda Et", "Faturasız Yurtiçi", { kalanBorc: 3000 }),
  k(13, "Mu Pide", FY, { seriNoBekliyor: true, serialNo: "" }),
  k(14, "Nu Burger", "Faturalı Yurtdışı", { currency: "USD" }),
  k(15, "Xi Kebap", FY, { kdvIstisnali: true }),
  k(16, "Omikron Gıda", "Faturasız"),
];
// Borçlu olmayan kayıtların ödemesi tam (KDV dahil fazlasıyla); 11 ve 12 borçlu kalır.
export const ODEMELER = MUSTERILER.filter(c => ![11, 12].includes(c.id)).map(c => ({ id: 900 + c.id, customerId: c.id, tarih: "2026-01-10", tutar: 200000, currency: c.currency, yontem: "Nakit" }));
