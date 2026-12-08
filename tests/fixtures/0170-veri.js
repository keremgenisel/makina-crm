// Spec 0170: satışa bağlı olmayan gelir testlerinin ortak verisi. 0167 düzeneği (satışlar, gider kalemleri, kasa hareketleri,
// tedarikçi avansı) üstüne gelir türleri ve kayıtları. Altın `tests/fixtures/0170-once.json` gelir kaydı OLMAYAN veriyle spec
// ÖNCESİ koddan üretildi; veriyi değiştirmek altını geçersiz kılar.
import { satisVeri as SATIS_167, satisSecenek, giderVeri, raporGirdisi as RAPOR_167, GIDERLER, HAREKETLER, turler, tedarikciler, HESAPLAR, KDV, CUSTOMERS } from "./0167-veri";

export { satisSecenek, giderVeri, GIDERLER, HAREKETLER, turler, tedarikciler, HESAPLAR, KDV, CUSTOMERS };
// Eşlenmiş gider türleri (0167 testinin eşlemesi).
export const GIDER_TURLERI = turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
// Gelir türleri: biri SGK teşviki eşlemeli, biri "diğer" eşlemeli, biri eşlemesiz (Diğer gelirler satırına düşer).
export const GELIR_TURLERI = [
  { id: 901, ad: "SGK teşviki", karZararSatiri: "sgkTesvik" },
  { id: 902, ad: "KOSGEB hibesi", karZararSatiri: "diger" },
  { id: 903, ad: "Fuar desteği" },
];
export const GELIRLER = [
  { id: 911, tarih: "2026-09-01", turId: 901, tutar: 26304.62, aciklama: "Ağustos teşviki · Ayşe Gizlitepe" },
  { id: 912, tarih: "2026-09-30", turId: 901, tutar: 12000 },
  { id: 913, tarih: "2026-09-15", turId: 902, tutar: 50000, aciklama: "KOSGEB" },
  { id: 914, tarih: "2026-03-05", turId: 903, tutar: 7500.5 },
  // Türü silinmiş kayıt (R17): toplamda kalır.
  { id: 915, tarih: "2026-09-20", turId: 999, tutar: 1000 },
  // Çöpteki kayıt (R17): hiçbir toplama girmez.
  { id: 916, tarih: "2026-09-21", turId: 901, tutar: 99999, deletedAt: "2026-09-22T00:00:00Z" },
  // Para birimi yazılmış (okuma savunması, AC-12): TL okunur.
  { id: 917, tarih: "2026-09-25", turId: 902, tutar: 300, paraBirimi: "USD" },
];
export const satisVeri = (gelir = false) => ({ ...SATIS_167, ...(gelir ? { digerGelirler: GELIRLER, gelirTurleri: GELIR_TURLERI } : {}) });
export const raporGirdisi = (gelir = false) => ({ ...RAPOR_167(), satisVerisi: satisVeri(gelir), ...(gelir ? { digerGelirler: GELIRLER, gelirTurleri: GELIR_TURLERI } : {}) });
export const kzVeri = (gelir = false) => ({ satisVeri: satisVeri(gelir), satisSecenek, giderler: GIDERLER, turler: GIDER_TURLERI, tedarikciler, yururlukAy: "2026-01", hareketler: HAREKETLER });
