// Spec 0183 kıyas verisi: kaydetme yolunun arındırma kuralı ölçülür.
// Her durum { ad, eski, ham }: `eski` kayıtlı gövde, `ham` formun doğrulayıcıya verdiği nesne
// (GiderForm.kaydet'in `ham`'ı; kutulara dokunulmamış hâl, C3/2 kapsamı).
export const turler = [
  { id: 1, ad: "Nakliye", davranis: "normal", maliyetRolu: "genel" },
  { id: 2, ad: "Kira", davranis: "kira", maliyetRolu: "genel" },
  { id: 3, ad: "Personel", davranis: "personel", maliyetRolu: "genel" },
  { id: 4, ad: "SGK", davranis: "sgk", maliyetRolu: "genel" },
];
export const tedarikciler = [{ id: 10, ad: "Aras Nakliyat" }];

const ortakHam = {
  taksitSayisi: "1", stopajTaksitSayisi: "1", tevkifatTaksitSayisi: "1", stopajVade: "", eldenVade: "", tevkifatVade: "",
  odemeYontemi: "", sonOdemeTarihi: null, odemeTarihi: null, odendi: false, tanimId: null, donem: null,
  girisYonu: "brut", kdvYonu: "haric", netTutar: "", resmiTutar: "", eldenTutar: "", yolParasi: "", calisanId: null,
  ekOdemeler: [], taksitler: [], modelSatirlari: [], dagitimAy: "",
  faturasiz: false, tevkifatli: false, tevkifatPay: "", tevkifatPayda: "", kisitliGider: false, indirilebilirOran: "",
  paraBirimi: "TRY", kur: "", kurKaynak: null,
};
const ortakEski = { tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, odendi: false, odemeTarihi: null, taksitler: [], ekOdemeler: [], kdvYonu: "haric" };

export const DURUMLAR = [
  { ad: "faturasiz",
    eski: { ...ortakEski, id: 1, turId: 1, tutar: 1000, kdvOrani: 0, kdvYonu: null, faturasiz: true },
    ham: { ...ortakHam, id: 1, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "1.000", kdvOrani: "20", faturasiz: true, kdvYonu: "haric" } },
  { ad: "kisitli",
    eski: { ...ortakEski, id: 2, turId: 1, tutar: 1000, kdvOrani: 20, kisitliGider: true, indirilebilirOran: 70 },
    ham: { ...ortakHam, id: 2, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "1.000", kdvOrani: "20", kisitliGider: true, indirilebilirOran: "70" } },
  { ad: "tevkifatli",
    eski: { ...ortakEski, id: 3, turId: 1, tutar: 1000, kdvOrani: 20, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 },
    ham: { ...ortakHam, id: 3, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "1.000", kdvOrani: "20", tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 } },
  { ad: "kapsamli",
    eski: { ...ortakEski, id: 4, turId: 1, tutar: 1200, kdvOrani: 20, dagitimAy: 12 },
    ham: { ...ortakHam, id: 4, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "1.200", kdvOrani: "20", dagitimAy: "12" } },
  { ad: "dovizli",
    eski: { ...ortakEski, id: 5, turId: 1, tutar: 3450, kdvOrani: 20, dovizTutar: 100, kur: 34.5, paraBirimi: "USD" },
    ham: { ...ortakHam, id: 5, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "100", kdvOrani: "20", paraBirimi: "USD", kur: "34,5", kurKaynak: "turetilen" } },
  { ad: "sade",
    eski: { ...ortakEski, id: 6, turId: 1, tutar: 500, kdvOrani: 20 },
    ham: { ...ortakHam, id: 6, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "500", kdvOrani: "20" } },
  { ad: "kira",
    eski: { ...ortakEski, id: 7, turId: 2, tedarikciId: null, tutar: 20000, netTutar: 16000, kdvOrani: 20, stopajOrani: 20, girisYonu: "brut" },
    ham: { ...ortakHam, id: 7, turId: 2, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: null, tutar: "20.000", netTutar: "16.000", kdvOrani: "20", stopajOrani: "20", girisYonu: "brut" } },
  { ad: "personel-kapsamli",
    eski: { ...ortakEski, id: 8, turId: 3, tedarikciId: null, tutar: null, kdvOrani: 0, calisanId: 5, calisanAd: "Ali", resmiTutar: 30000, eldenTutar: null, dagitimAy: 6 },
    ham: { ...ortakHam, id: 8, turId: 3, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: null, tutar: "", kdvOrani: "0", calisanId: 5, calisanAd: "Ali", resmiTutar: "30.000", eldenTutar: "", dagitimAy: "6" } },
];

// Yeni kalem kolu (AC-13): eski kayıt yok, birleştirme yok.
export const YENI_HAM = { ...ortakHam, id: null, turId: 1, tarih: "2026-12-01", aciklama: "Yeni", tedarikciId: 10, tutar: "750", kdvOrani: "20" };

// Bilinçli fark (C3/2 kapsamı dışında): formun gösteremediği değerler düzeltmeden sonra düşer.
// Kira kaleminin atama kalıntısı (0090 R5/3, AC-24) ve geçersiz saklı kapsam (0092 R4/2, AC-29).
export const KIRA_ATAMALI = {
  eski: { ...ortakEski, id: 9, turId: 2, tedarikciId: null, tutar: 20000, netTutar: 16000, kdvOrani: 20, stopajOrani: 20, girisYonu: "brut", atamaTur: "makina", makinaTur: "stok", makinaId: 7, modelSatirlari: [] },
  ham: { ...ortakHam, id: 9, turId: 2, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: null, tutar: "20.000", netTutar: "16.000", kdvOrani: "20", stopajOrani: "20", girisYonu: "brut", atamaTur: "makina", makinaTur: "stok", makinaId: 7 },
};
export const NORMAL_ATAMALI = {
  // Triyaj (bulgu 2): R12'nin kardeş anahtar kalıntısı; makina atamalı kalemde duran eski model satırları (atamaVerisiKoru onu
  // yazmaz, kapı açık dalı eski kayıttan geri getirir).
  eski: { ...ortakEski, id: 11, turId: 1, tutar: 1000, kdvOrani: 20, atamaTur: "makina", makinaTur: "stok", makinaId: 7, modelSatirlari: [{ modelAd: "AK100", birimMaliyet: 250, adet: 4 }] },
  ham: { ...ortakHam, id: 11, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "1.000", kdvOrani: "20", atamaTur: "makina", makinaTur: "stok", makinaId: 7 },
};
export const BOZUK_KAPSAM = {
  eski: { ...ortakEski, id: 10, turId: 1, tutar: 1000, kdvOrani: 20, dagitimAy: 99 },
  ham: { ...ortakHam, id: 10, turId: 1, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: 10, tutar: "1.000", kdvOrani: "20", dagitimAy: "" },
};
// Kapalı kapı kalıntısı (R2/2, AC-26): normal kalemin bayrakları türü kiraya çevrilince düşer.
export const TUR_DEGISEN = {
  eski: { ...ortakEski, id: 12, turId: 1, tutar: 1000, kdvOrani: 0, faturasiz: true, kisitliGider: true, indirilebilirOran: 70, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10, dovizTutar: 100, kur: 34.5, paraBirimi: "USD" },
  ham: { ...ortakHam, id: 12, turId: 2, tarih: "2026-12-01", aciklama: "Aralık", tedarikciId: null, tutar: "20.000", kdvOrani: "20", stopajOrani: "20", girisYonu: "brut" },
};
