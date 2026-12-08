// Spec 0172: yerleşim ve düğme tutarlılığı testlerinin ortak verisi (jsdom ekranları, kıyas, Electron düzeneği).
// Altın `tests/fixtures/0172-metin-once.json` bu veriyle spec ÖNCESİ koddan üretildi; veriyi değiştirmek altını geçersiz kılar.
export const UZUN_FIRMA = "ÇOK UZUN ADLI GIDA SANAYİ VE TİCARET LİMİTED ŞİRKETİ KADIKÖY ŞUBESİ MERKEZ MUTFAK VE LOJİSTİK DEPOSU";
export const UZUN_MODEL = "AKF3703_DS180_UZUNMODEL";
export const FIRMA = { name: "Altuntaş Makina", evrakFirmaAdi: "ALTUNTAŞ MAKİNA SANAYİ",
  kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }, { from: "2026-06-01", unvan: "Altuntaş Ltd.", tur: "ltd" }] };
export const GELIR_TURLERI = [{ id: 1, ad: "SGK teşviki", karZararSatiri: "sgkTesvik" }, { id: 2, ad: "Hibe" }];
export const VERGI_AYAR = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 100000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25, ihracat: 20, uretim: 24, asgari: 10 } }] };
// Analiz: "Tümünü göster" için sınırın (6) üstünde model; biri uzun adlı.
const MODELLER = [UZUN_MODEL, "AK100", "AK120", "AK140", "AK160", "AK180", "AK200", "AK220"];
export const ANALIZ_MUSTERI = MODELLER.map((m, i) => ({ id: 100 + i, name: `Firma ${i + 1}`, model: m, serialNo: `S-${i}`, installDate: "2025-03-01" }));
export const ANALIZ_SERVIS = ANALIZ_MUSTERI.flatMap((c, i) => Array.from({ length: (i % 3) + 1 + (i === 0 ? 4 : 0) }, (_, k) =>
  ({ id: 1000 + i * 10 + k, customerId: c.id, type: "Garanti Dışı", repairPlace: "Yerinde Onarım", date: `2026-0${(k % 8) + 1}-10`, tech: "Ali" })));
// Anasayfa: Son Satışlar ve Son Servis Talepleri'nde uzun adlı firma.
export const ANASAYFA_MUSTERI = [
  { id: 1, name: UZUN_FIRMA, model: "AK100", serialNo: "A-1", installDate: "2027-01-05", currency: "TRY", fabrikaSatisBedeli: 100000, faturali: "Faturalı Yurtiçi", kalanBorc: 0, city: "İstanbul" },
  { id: 2, name: "Kısa Firma", model: "AK120", serialNo: "A-2", installDate: "2027-01-03", currency: "TRY", fabrikaSatisBedeli: 90000, faturali: "Faturalı Yurtiçi", kalanBorc: 0, city: "Ankara" },
];
export const ANASAYFA_SERVIS = [{ id: 10, customerId: 1, type: "Garanti Dışı", date: "2027-01-08", repairPlace: "Yerinde Onarım", durum: "Bekliyor" },
  { id: 11, customerId: 2, type: "Garanti İçi", date: "2027-01-07", repairPlace: "Yerinde Onarım" }];
