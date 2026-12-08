// Spec 0171: satıştan iade testlerinin ortak verisi. 0170 düzeneği (0167 satışları, gider kalemleri, kasa hareketleri, gelirler) üstüne
// partiye bağlı, stoktan satılmış iki makina (biri tevkifatlı), stokta bir parti makinası, makina üretim kütüğü ve tahsilatlar.
// Altın `tests/fixtures/0171-once.json` iade kaydı OLMAYAN veriyle spec ÖNCESİ koddan üretildi; veriyi değiştirmek altını geçersiz kılar.
import { satisVeri as SATIS_170, satisSecenek, giderVeri, raporGirdisi as RAPOR_170, kzVeri as KZ_170, GIDERLER, HAREKETLER, turler, tedarikciler, HESAPLAR, KDV, CUSTOMERS as C_167, GELIRLER, GELIR_TURLERI } from "./0170-veri";

export { satisSecenek, giderVeri, GIDERLER, HAREKETLER, turler, tedarikciler, HESAPLAR, KDV, GELIRLER, GELIR_TURLERI };
export const PARTI = { id: 801, ad: "Bahar 2026", baslangicAy: "2026-01", bitisAy: null, planlananAdetler: { AK100: 2, AK120: 2 } };
export const C_TEV = { id: 10, name: "Tevkifatlı Belediye", model: "AK100", serialNo: "S-10", installDate: "2026-03-20", currency: "TRY", faturali: "Faturalı Yurtiçi",
  faturaBedeli: 80000, fabrikaSatisBedeli: 80000, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10, kalanBorc: 0, satisYapan: "Altuntaş Makina",
  partiId: 801, sourceStockId: 701, uretimTarihi: "2026-02-01", kalipCapi: { en: "50", yukseklik: "40", boy: "30" } };
export const C_PARTI = { id: 11, name: "Partili Lokanta", model: "AK120", serialNo: "S-11", installDate: "2026-04-02", currency: "TRY", faturali: "Faturalı Yurtiçi",
  faturaBedeli: 90000, fabrikaSatisBedeli: 100000, komisyon: 0, kalanBorc: 0, satisYapan: "Altuntaş Makina", partiId: 801, sourceStockId: 702, uretimTarihi: "2026-02-10" };
export const CUSTOMERS = [...C_167, C_TEV, C_PARTI];
export const STOCK = [{ id: 703, model: "AK100", serialNo: "S-3", addedDate: "2026-05-01", partiId: 801, uretimTarihi: "2026-04-20", note: "", parcalar: [] }];
export const PART_STOCK_LOG = [
  { id: 7101, partId: 50, miktar: -2, tip: "makina_uretimi", referansId: 701, tarih: "2026-02-01", notlar: "AK100" },
  { id: 7102, partId: 50, miktar: -3, tip: "makina_uretimi", referansId: 702, tarih: "2026-02-10", notlar: "AK120" },
  { id: 7103, partId: 51, miktar: -1, tip: "makina_uretimi", referansId: 702, tarih: "2026-02-10", notlar: "AK120" },
  { id: 7104, partId: 50, miktar: -2, tip: "makina_uretimi", referansId: 703, tarih: "2026-04-20", notlar: "AK100" },
];
export const PAYMENTS = [
  { id: 7201, customerId: 11, tarih: "2026-04-05", tutar: 30000, currency: "TRY", yontem: "Havale", hesapId: 51 },
  { id: 7202, customerId: 10, tarih: "2026-03-25", tutar: 10000, currency: "TRY", yontem: "Nakit", hesapId: 51 },
];
export const satisVeri = (o = {}) => ({ ...SATIS_170(true), customers: CUSTOMERS, payments: PAYMENTS, ...o });
export const raporGirdisi = (o = {}) => ({ ...RAPOR_170(true), customers: CUSTOMERS, payments: PAYMENTS, stock: STOCK, satisVerisi: satisVeri(o), ...o });
export const kzVeri = (o = {}) => ({ ...KZ_170(true), satisVeri: satisVeri(o) });
export const maliyetVeri = (o = {}) => ({ customers: CUSTOMERS, stock: STOCK, partStockLog: PART_STOCK_LOG, uretimPartileri: [PARTI], giderler: GIDERLER,
  giderTurleri: turler.map(t => ({ ...t, maliyetRolu: "genel" })), yururlukAy: "2026-01", ...o });
// Model maliyeti satırları (partiHesabi'nin bugünkü direkt maliyet girdisi, `modelMaliyetleri` çıktısının şekli).
export const MODELLER = [{ model: "AK100", direktK: 4000000, eksikSayisi: 0, karKatsayisi: 1.5, uretimde: true }, { model: "AK120", direktK: 5000000, eksikSayisi: 0, karKatsayisi: 1.5, uretimde: true }];
