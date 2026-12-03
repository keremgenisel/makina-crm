// Spec 0167: Kâr ve Vergi testlerinin ortak verisi. 0059 düzeneği üstüne: kısıtlı (binek) kalem, vergi ve ceza türü, döviz
// tedarikçi avansı (biri kur kârı, biri kur zararıyla kapanır), bütün satış tipleri ve iki para birimi, devir satışı. Altın
// `tests/fixtures/0167-once.json` bu veriyle spec ÖNCESİ koddan üretildi; veriyi değiştirmek altını geçersiz kılar.
import { giderKalemDogrula, turHaritasi } from "../../src/lib/gider";
import { GIDERLER as G59, H as H59, HESAPLAR, tedarikciler, PAYMENTS, CEKLER, AD } from "./0059-veri";

export { HESAPLAR, tedarikciler, AD };
export const turler = [
  { id: 1, ad: "Hammadde", davranis: "normal" }, { id: 2, ad: "Kira", davranis: "kira" }, { id: 3, ad: "Maaşlar", davranis: "personel" },
  { id: 4, ad: "Akaryakıt", davranis: "normal" }, { id: 5, ad: "Vergi ve Ceza", davranis: "normal" }, { id: 6, ad: "Banka Masrafı", davranis: "normal" },
  { id: 7, ad: "Muhtelif", davranis: "normal" },
];
export const turMap = turHaritasi(turler);
let n = 8000;
const kayit = (form) => {
  const r = giderKalemDogrula(form, { turMap, tedarikciler, uid: () => ++n });
  if (r.hatalar.length) throw new Error(JSON.stringify(r.hatalar));
  return r.kayit;
};
export const K_BINEK = kayit({ id: 21, tarih: "2026-09-08", turId: 4, tutar: 5000, kdvOrani: 20, aciklama: "Binek yakıt", kisitliGider: true, indirilebilirOran: 70 });
export const K_VERGI = kayit({ id: 22, tarih: "2026-09-26", turId: 5, tutar: 7500, kdvOrani: 0, aciklama: "Geçici vergi ödemesi" });
export const K_BANKA = kayit({ id: 23, tarih: "2026-09-12", turId: 6, tutar: 350, kdvOrani: 0, aciklama: "Havale masrafı" });
export const K_MUHTELIF = kayit({ id: 24, tarih: "2026-09-14", turId: 7, tutar: 210, kdvOrani: 0, aciklama: "Kırtasiye" });
export const K_PERSONEL2 = kayit({ id: 25, tarih: "2026-03-31", turId: 3, calisanId: 22, calisanAd: "Ayşe Gizlitepe", resmiTutar: 28888, eldenTutar: 4444, yolParasi: 1111,
  ekOdemeler: [{ tur: "ikramiye", aciklama: "Mart", resmiTutar: "", eldenTutar: 999 }] });
export const GIDERLER = [...G59, K_BINEK, K_VERGI, K_BANKA, K_MUHTELIF, K_PERSONEL2];
// Döviz tedarikçi avansı: 11'e 100 USD (4.000 TL), K1'e 4.200 TL ile mahsup → lira kalıntısı −200 (kur kârı);
// 13'e 50 USD (2.000 TL), K7'ye 1.900 TL ile mahsup → +100 (kur zararı).
export const AVANS_H = [
  { id: 150, tur: "avans", tarih: "2026-09-02", tutar: 4000, dovizTutar: 100, kur: 40, paraBirimi: "USD", tedarikciId: 11, hesapId: 53 },
  { id: 151, tur: "mahsup", tarih: "2026-09-20", tutar: 4200, dovizTutar: 100, kur: 42, paraBirimi: "USD", tedarikciId: 11, giderId: 1, taksitId: null, hesapId: null },
  { id: 152, tur: "avans", tarih: "2026-09-03", tutar: 2000, dovizTutar: 50, kur: 40, paraBirimi: "USD", tedarikciId: 13, hesapId: 53 },
  { id: 153, tur: "mahsup", tarih: "2026-09-21", tutar: 1900, dovizTutar: 50, kur: 38, paraBirimi: "USD", tedarikciId: 13, giderId: 7, taksitId: null, hesapId: null },
  { id: 154, tur: "avans", tarih: "2027-01-05", tutar: 410, dovizTutar: 10, kur: 41, paraBirimi: "USD", tedarikciId: 11, hesapId: 53 },
  { id: 155, tur: "mahsup", tarih: "2027-01-15", tutar: 430, dovizTutar: 10, kur: 43, paraBirimi: "USD", tedarikciId: 11, giderId: 1, taksitId: null, hesapId: null },
];
export const HAREKETLER = [...H59, ...AVANS_H];

export const CUSTOMERS = [
  { id: 1, name: "Kutu Gıda", model: "AK100", installDate: "2026-09-04", currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 100000, fabrikaSatisBedeli: 100000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  { id: 2, name: "Global GmbH", model: "AK120", installDate: "2026-09-10", currency: "USD", faturali: "Faturalı Yurtdışı", fabrikaSatisBedeli: 20000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  { id: 3, name: "Lira İhracat", model: "AK100", installDate: "2026-09-12", currency: "TRY", faturali: "Faturalı Yurtdışı", fabrikaSatisBedeli: 30000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  { id: 4, name: "İhraççı AŞ", model: "AK100", installDate: "2026-09-15", currency: "TRY", faturali: "Faturalı Yurtiçi", ihracKayitli: true, faturaBedeli: 40000, fabrikaSatisBedeli: 40000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  { id: 5, name: "Teşvikli AŞ", model: "AK100", installDate: "2026-09-18", currency: "TRY", faturali: "Faturalı Yurtiçi", kdvIstisnali: true, faturaBedeli: 50000, fabrikaSatisBedeli: 50000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  { id: 6, name: "Peşin Kasap", model: "AK100", installDate: "2026-09-20", currency: "TRY", faturali: "Faturasız Yurtiçi", fabrikaSatisBedeli: 25000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  { id: 7, name: "Euro Faturasız", model: "AK100", installDate: "2026-09-22", currency: "EUR", faturali: "Faturasız Yurtdışı", fabrikaSatisBedeli: 9000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  { id: 8, name: "Devir Alan", model: "AK100", installDate: "2026-09-25", isResale: true, currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 70000, fabrikaSatisBedeli: 70000, kalanBorc: 0 },
  { id: 9, name: "Mart Müşterisi", model: "AK100", installDate: "2026-03-10", currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 60000, fabrikaSatisBedeli: 60000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
];
export const SERVICES = [
  { id: 400, customerId: 1, type: "Garanti Dışı", servisUcreti: 1000, currency: "TRY", faturaTipi: "Faturalı Yurtiçi", date: "2026-09-16", odendi: true, tahsilatTarihi: "2026-09-16", yontem: "Nakit", hesapId: 51 },
  { id: 401, customerId: 99, type: "Garanti Dışı", servisUcreti: 800, currency: "TRY", faturaTipi: "Faturalı Yurtiçi", date: "2026-09-17" }, // sahipsiz
];
export const PART_SALES = [
  { id: 410, customerId: 1, tur: "Kalıp", ad: "K", ucret: 500, currency: "TRY", faturaTipi: "Faturasız Yurtiçi", tarih: "2026-09-19", odendi: true, satisFirma: "Altuntaş Makina" },
  { id: 411, customerId: 2, tur: "Kalıp", ad: "K2", ucret: 300, currency: "USD", faturaTipi: "Faturalı Yurtdışı", tarih: "2026-09-21", satisFirma: "Altuntaş Makina" },
];
export const KDV = [{ from: "2000-01-01", rate: 20 }];
export const satisVeri = { customers: CUSTOMERS, services: SERVICES, partSales: PART_SALES, payments: [], teklifler: [], dealers: [], yedekParcaSatislar: [] };
export const satisSecenek = { factoryName: "Altuntaş Makina", kdvRates: KDV, factory: { name: "Altuntaş Makina" } };
export const giderVeri = { giderler: GIDERLER, turler, tedarikciler, stock: [], customers: [], yururlukAy: "2026-01" };
export const raporGirdisi = () => ({
  giderler: GIDERLER, hareketler: HAREKETLER, turler, tedarikciler, stock: [], customers: CUSTOMERS, canliModeller: new Set(), yururlukAy: "2026-01", esikGun: 7,
  satisVerisi: satisVeri, kdvSecenek: { factoryName: "Altuntaş Makina" }, hesaplar: HESAPLAR, cekler: CEKLER, payments: PAYMENTS,
  services: SERVICES, partSales: PART_SALES, yedekParcaSatislar: [], dealers: [], factory: { name: "Altuntaş Makina", city: "Konya" },
});
