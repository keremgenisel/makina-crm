// Spec 0169: tahsilat kuru ve satış kur farkı testlerinin ortak verisi. Altın `tests/fixtures/0169-once.json` bu veriyle spec
// ÖNCESİ koddan üretildi (kursuz veri); veriyi değiştirmek altını geçersiz kılar. KURLU_PAYMENTS aynı kayıtların kur alanı
// eklenmiş hâlidir: borç, ciro, KDV, alacak ve tahsilat kovaları kursuz veriyle birebir aynı kalmalıdır (AC-19, AC-20).
import { cekleriUygula } from "../../src/lib/cek";

export const KDV = [{ from: "2000-01-01", rate: 20 }];
export const CUSTOMERS = [
  // USD satış, satış kuru kayıtlı.
  { id: 1, name: "Dolar Ltd", model: "AK100", installDate: "2027-01-05", currency: "USD", faturali: "Faturalı Yurtdışı", fabrikaSatisBedeli: 50000, kalanBorc: 0, satisKuru: 40, satisYapan: "Altuntaş Makina" },
  // EUR satış, satış kuru kayıtlı, faturalı yurtiçi (KDV'li).
  { id: 2, name: "Euro AŞ", model: "AK120", installDate: "2027-01-10", currency: "EUR", faturali: "Faturalı Yurtiçi", faturaBedeli: 10000, fabrikaSatisBedeli: 10000, kalanBorc: 0, satisKuru: 45, satisYapan: "Altuntaş Makina" },
  // USD satış, satış kuru yok (çevrimdışı satış).
  { id: 3, name: "Kursuz Satış", model: "AK100", installDate: "2027-01-12", currency: "USD", faturali: "Faturalı Yurtdışı", fabrikaSatisBedeli: 8000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  // TL satış.
  { id: 4, name: "Lira Gıda", model: "AK100", installDate: "2027-01-15", currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 100000, fabrikaSatisBedeli: 100000, kalanBorc: 0, satisYapan: "Altuntaş Makina" },
  // Çöpteki USD müşteri.
  { id: 5, name: "Silinmiş", model: "AK100", installDate: "2027-01-02", currency: "USD", faturali: "Faturalı Yurtdışı", fabrikaSatisBedeli: 5000, kalanBorc: 0, satisKuru: 40, deletedAt: "2027-02-01T00:00:00Z" },
];
export const CEKLER = [
  { id: 701, paymentId: 109, no: "C1", banka: "B", tur: "hamiline", durum: "tahsil", gecmis: [{ tarih: "2027-01-20", durum: "portfoy" }, { tarih: "2027-02-10", durum: "tahsil" }] },
  { id: 702, paymentId: 110, no: "C2", banka: "B", tur: "hamiline", durum: "portfoy", gecmis: [{ tarih: "2027-01-20", durum: "portfoy" }] },
  { id: 703, paymentId: 111, no: "C3", banka: "B", tur: "hamiline", durum: "karsiliksiz", gecmis: [{ tarih: "2027-01-20", durum: "portfoy" }, { tarih: "2027-02-01", durum: "karsiliksiz" }] },
  { id: 704, paymentId: 112, no: "C4", banka: "B", tur: "hamiline", durum: "ciro", gecmis: [{ tarih: "2027-01-20", durum: "portfoy" }, { tarih: "2027-02-05", durum: "ciro" }] },
];
// Kur alanı eklenecek kayıtlar: kimlik → kur.
export const KURLAR = { 101: 40, 102: 42, 103: 38, 104: 46, 105: 44, 106: 41, 109: 43, 110: 43, 111: 43, 112: 43, 113: 41 };
const HAM = [
  { id: 101, customerId: 1, tarih: "2027-01-05", tutar: 10000, currency: "USD", yontem: "Nakit", not: "İlk ödeme (satış anında)" },
  { id: 102, customerId: 1, tarih: "2027-02-01", tutar: 15000, currency: "USD", yontem: "Havale", hesapId: 52 },
  { id: 103, customerId: 1, tarih: "2027-03-31", tutar: 5000, currency: "USD", yontem: "Nakit" },
  { id: 104, customerId: 2, tarih: "2027-01-31", tutar: 3000, currency: "EUR", yontem: "Nakit" },
  // Kart: blokajı bitmiş ve bitmemiş.
  { id: 105, customerId: 2, tarih: "2027-02-15", tutar: 2400, currency: "EUR", yontem: "Kredi Kartı", taksitSayisi: 1, kartKomisyonu: { blokajGun: 30, hesabaGecis: "2027-03-17", kesinti: 50 } },
  { id: 106, customerId: 1, tarih: "2027-03-01", tutar: 1000, currency: "USD", yontem: "Kredi Kartı", taksitSayisi: 1, kartKomisyonu: { blokajGun: 400, hesabaGecis: "2028-04-01", kesinti: 20 } },
  // Kursuz satışa tahsilat ve TL tahsilat.
  { id: 107, customerId: 3, tarih: "2027-02-02", tutar: 2000, currency: "USD", yontem: "Nakit" },
  { id: 108, customerId: 4, tarih: "2027-02-03", tutar: 30000, currency: "TRY", yontem: "Nakit" },
  // Çekler: tahsil, portföy, karşılıksız, ciro.
  { id: 109, customerId: 1, tarih: "2027-01-20", tutar: 4000, currency: "USD", yontem: "Çek", vadeTarihi: "2027-02-10" },
  { id: 110, customerId: 1, tarih: "2027-01-20", tutar: 1000, currency: "USD", yontem: "Çek", vadeTarihi: "2027-04-10" },
  { id: 111, customerId: 1, tarih: "2027-01-20", tutar: 500, currency: "USD", yontem: "Çek", vadeTarihi: "2027-02-01" },
  { id: 112, customerId: 1, tarih: "2027-01-20", tutar: 700, currency: "USD", yontem: "Çek", vadeTarihi: "2027-02-05" },
  // Para birimi uyuşmayan (makina USD, tahsilat EUR; Excel'den gelmiş gibi).
  { id: 113, customerId: 1, tarih: "2027-02-20", tutar: 900, currency: "EUR", yontem: "Nakit" },
  // Sahipsiz, çöpteki müşteri, çöpteki tahsilat, tarihsiz.
  { id: 114, customerId: 99, tarih: "2027-02-04", tutar: 100, currency: "USD", yontem: "Nakit" },
  { id: 115, customerId: 5, tarih: "2027-01-06", tutar: 1000, currency: "USD", yontem: "Nakit" },
  { id: 116, customerId: 1, tarih: "2027-02-06", tutar: 300, currency: "USD", yontem: "Nakit", deletedAt: "2027-02-07T00:00:00Z" },
  { id: 117, customerId: 1, tarih: "", tutar: 200, currency: "USD", yontem: "Nakit" },
];
export const PAYMENTS = cekleriUygula(HAM, CEKLER);
export const kurEkle = (liste, kurlar = KURLAR) => liste.map(p => (kurlar[p.id] != null ? { ...p, kur: kurlar[p.id] } : p));
export const KURLU_PAYMENTS = kurEkle(PAYMENTS);
// 115 (çöpteki müşteri), 116 (çöpteki tahsilat), 114 (sahipsiz) ve 117 (tarihsiz) de kurlu olsa hesaba girmez.
export const KURLU_HEPSI = kurEkle(PAYMENTS, { ...KURLAR, 114: 50, 115: 50, 116: 50, 117: 50 });
export const HESAPLAR = [
  { id: 51, ad: "Kasa", tur: "kasa", paraBirimi: "TRY", acilisBakiyesi: 0, acilisTarihi: "2027-01-01" },
  { id: 52, ad: "Dolar hesabı", tur: "banka", paraBirimi: "USD", acilisBakiyesi: 0, acilisTarihi: "2027-01-01" },
];
export const satisVeri = (payments = PAYMENTS) => ({ customers: CUSTOMERS, services: [], partSales: [], payments, teklifler: [], dealers: [], yedekParcaSatislar: [] });
export const satisSecenek = { factoryName: "Altuntaş Makina", kdvRates: KDV, factory: { name: "Altuntaş Makina" } };
