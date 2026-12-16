// Temiz kurulum şema testi — Electron altında koşar (tests/db-electron.test.js başlatır).
// Regresyon: ilk açılışta (data.db ve data.json YOKKEN) yalnızca SCHEMA_SQL çalışıp
// ensureColumns migration'ları atlanıyordu; sonradan eklenen sütunlar (ör.
// uretim_formlari.baslangicTarihi/bitisTarihi/kapali, users.permissions) eksik kalıyor,
// ilk oturumda o alanlara yazan kayıt SQLITE_ERROR ile çöküyordu. Artık applyColumnMigrations
// üç açılış dalında da çağrılıyor. Bu test tam da o boş-dizin (branch 2) yolunu koşturur.
const path = require("path");
const os = require("os");
const fs = require("fs");
const Module = require("module");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "crm-clean-")); // BOŞ: data.db yok, data.json yok
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "electron") return { app: { getPath: () => tmpDir } };
  return origLoad(request, parent, isMain);
};

const root = path.join(__dirname, "..", "..");
let fail = 0;
const check = (name, ok) => { console.log((ok ? "PASS" : "FAIL") + "  " + name); if (!ok) fail++; };

process.on("uncaughtException", (e) => { console.error("FAIL (uncaught):", e && e.stack || e); process.exit(1); });

const dbmod = require(path.join(root, "electron", "db.cjs"));
dbmod.migrateFromJsonIfNeeded();
check("temiz kurulumda sqlite aktif", dbmod.isActive());

// ensureColumns ile eklenen sütunlara yazma ilk oturumda çökmemeli
let hata = null;
try {
  dbmod.writeBlobToDb({
    customers: [{ id: 1, faturaTarihi: "2026-07-21" /* spec 0184 */, name: "İlk", model: "AK100", brutKg: 500, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10, ihracKayitli: true, kdvIstisnali: true, tesvikBelgeNo: "TB-1", // spec 0079 AC-34, spec 0114 AC-51, spec 0164 AC-53
      satisKuru: 38.5, uretimTarihi: "2026-08-01",
      odemePlani: [{ id: 1, vadeTarihi: "2026-09-01", tutar: 1000, odemeId: null }] }],
    teklifler: [{ id: 9, type: "teklif", no: "T-9", firma: "B", aliciTipi: "bayi", dealerId: 2, nihaiMusteriId: 1, uretilenKalemler: ["a"], satirlar: [] }],
    stock: [{ id: 3, model: "AK100", serialNo: "D-1", addedDate: "2026-09-01", note: "Silinen müşteriden geri döndü", uretimTarihi: "2026-05-05", partiId: 35 }],
    uretimFormlari: [{ id: 7, baslangicTarihi: "2026-07-01", bitisTarihi: "2026-07-05", kapali: true, not: "n", satirlar: [] }],
    // Yeni ensureColumns sütunları: anlaşmasız dış firma alanları + servis panosu durumu temiz kurulumda oluşmalı
    services: [{ id: 5, faturaTarihi: "2026-07-22", customerId: 1, type: "Periyodik Bakım", atolyeKaliplari: [{ id: 51, ad: "K", olcu: "1" }], kalipFabrikaTeslim: true, kalipKargoSorumlusu: "Ali", tevkifatli: true, tevkifatPay: 7, tevkifatPayda: 10, islemFirma: "Diğer", islemFirmaAd: "Dış Servis", islemFirmaTel: "0500", durum: "Bekliyor", tech: "Ali Veli", panoGizli: true, fabrikaGirisZamani: "2026-07-20T08:00:00",
      odendi: true, yontem: "Kredi Kartı", taksitSayisi: 1, kartKomisyonu: { taksit: 1, oran: 3.1, toplamKesinti: 200, blokajGun: 40, hesabaGecis: "2026-08-31", yansitildi: false } }],
    partSales: [{ id: 6, faturaTarihi: "2026-07-23", customerId: 1, tur: "Kalıp", ad: "K1", tevkifatli: true, tevkifatPay: 2, tevkifatPayda: 10, ihracKayitli: true, kdvIstisnali: true, tesvikBelgeNo: "TB-2", hesapId: 5, satisFirma: "Diğer", satisFirmaAd: "Aracı",
      teslimSekli: "kargo",
      teslimatFarkli: true, teslimatAd: "Depo", teslimatAdres: "Cad 1", teslimatSehir: "Bursa", teslimatIlce: "Nilüfer", teslimatUlke: "Türkiye",
      odendi: true, yontem: "Çek", vadeTarihi: "2026-11-01", tahsilEdildi: true }],
    // Temiz kurulumda yedek parça satışı + tahsis child tablosu oluşmalı (yazma çökmemeli)
    yedekParcaSatislar: [{ id: 8, faturaTarihi: "2026-07-24", dealerId: 2, tevkifatli: true, tevkifatPay: 9, tevkifatPayda: 10, ihracKayitli: true, teklifId: 9, teklifKalemId: "a", partId: "3", miktar: 5, birimFiyat: 90, currency: "TRY", tarih: "2026-07-15", odendi: true, yontem: "Kredi Kartı", taksitSayisi: 6, kartKomisyonu: { taksit: 6, oran: 9.34, toplamKesinti: 54, blokajGun: 0, yansitildi: false }, kargoDurum: "Hazırlanıyor", tahsisler: [{ miktar: 2, customerId: 1, serialNo: "SN", makinaSerbest: "", tarih: "2026-07-16" }] },
      { id: 81, dealerId: 2, partId: "3", miktar: 1, birimFiyat: 40, currency: "TRY", tarih: "2026-07-17", odendi: false, ucretsizMi: true, tahsisler: [] }], // spec 0095
    calisanlar: [{ id: 9, ad: "Ali Veli" }],
    // Gider kaydı (spec 0001): temiz kurulumda gider tabloları + model alt tablosu + giderAyarlari kolonu oluşmalı
    giderTurleri: [{ id: 30, ad: "Hammadde", davranis: "normal" }, { id: 38, ad: "SGK", davranis: "sgk" }], // spec 0074 AC-33
    tedarikciler: [{ id: 31, ad: "Tedarikçi A" }, { id: 39, ad: "Çöpteki", deletedAt: "2026-10-01T09:00:00.000Z" }], // spec 0068 R9b
    giderTanimlari: [{ id: 32, turId: 30, ad: "Sarf", tutar: 100, kdvYonu: "dahil", dagitimAy: 6, baslangicAy: "2026-07", uretilenAylar: [], modelSatirlari: [], tevkifatli: true, tevkifatPay: 9, tevkifatPayda: 10, kisitliGider: true, indirilebilirOran: 70, faturasiz: true }], // spec 0075 AC-37, spec 0076 AC-37, spec 0182 AC-24
    giderler: [{ id: 33, tarih: "2026-07-10", turId: 30, tutar: 1000, kdvOrani: 20, kdvYonu: "dahil", dagitimAy: 12, odendi: false, tedarikciId: 31, atamaTur: "model", modelSatirlari: [{ modelAd: "AK100", birimMaliyet: 100, adet: 5 }],
      ekOdemeler: [{ tur: "ikramiye", aciklama: "Bayram", resmiTutar: 500, eldenTutar: null }],
      taksitler: [{ id: 7001, hedef: "ana", sira: 1, vade: "2026-07-15", tutar: 600, odendi: true, odemeTarihi: "2026-07-15" }, { id: 7002, hedef: "ana", sira: 2, vade: "2026-08-15", tutar: 600, odendi: false, odemeTarihi: null }] },
      // Spec 0074 AC-33: SGK davranışlı kalem temiz kurulumda da yazılır.
      // Spec 0075 AC-37: tevkifatlı kalem temiz kurulumda da yazılır.
      { id: 35, tarih: "2026-07-20", turId: 30, aciklama: "Temizlik", tutar: 1000, kdvOrani: 20, odendi: false, atamaTur: "", modelSatirlari: [], tevkifatli: true, tevkifatPay: 9, tevkifatPayda: 10, kisitliGider: true, indirilebilirOran: 70, faturasiz: true, // spec 0182 AC-24 (veritabanı katmanı doğrulamaz)
        taksitler: [{ id: 7021, hedef: "ana", sira: 1, vade: "2026-07-31", tutar: 1020, odendi: false, odemeTarihi: null }, { id: 7022, hedef: "tevkifat", sira: 1, vade: "2026-08-26", tutar: 180, odendi: false, odemeTarihi: null }] },
      { id: 36, tarih: "2026-07-31", turId: 38, aciklama: "Temmuz SGK", tutar: 4200, kdvOrani: 0, tedarikciId: null, odendi: false, atamaTur: "", modelSatirlari: [] },
      // Spec 0054 AC-21: ek ödeme hedefleri temiz kurulumda da yazılır.
      { id: 37, tarih: "2026-07-31", turId: 30, resmiTutar: 1000, eldenTutar: 800, sgkTutar: 300, yolParasi: 50, tutar: null, kdvOrani: 0, odendi: false, atamaTur: "", modelSatirlari: [],
        ekOdemeler: [{ tur: "prim", aciklama: "", resmiTutar: 200, eldenTutar: 100 }],
        taksitler: [{ id: 7011, hedef: "ana", sira: 1, vade: "2026-07-31", tutar: 1000, odendi: false, odemeTarihi: null }, { id: 7012, hedef: "elden", sira: 1, vade: "2026-07-31", tutar: 800, odendi: false, odemeTarihi: null },
          { id: 7013, hedef: "ekResmi", sira: 1, vade: "2026-07-31", tutar: 200, odendi: false, odemeTarihi: null }, { id: 7014, hedef: "ekElden", sira: 1, vade: "2026-07-31", tutar: 100, odendi: false, odemeTarihi: null },
          { id: 7015, hedef: "sgk", sira: 1, vade: "2026-08-15", tutar: 300, odendi: false, odemeTarihi: null }] }],
    // Spec 0082: eski istemci gövdesini taklit eder; bölüm yazılmaz, okunmaz (AC-19).
    standartGiderler: [{ id: 34, grupId: 34, ad: "Kira", tutar: 20000, baslangicAy: "2026-07" }],
    uretimPartileri: [{ id: 35, ad: "P1", baslangicAy: "2026-07", bitisAy: null }, { id: 40, ad: "P0", baslangicAy: "2026-06", bitisAy: null, deletedAt: "2026-10-01T09:00:00.000Z" }], // spec 0068 R9b
    // Spec 0058: temiz kurulumda kasa_kapsam_disi tablosu.
    kasaKapsamDisi: [{ id: 39, tur: "hareket", kaynak: null, kayitId: 38, zaman: "2026-10-01T10:00:00.000Z" }],
    // Spec 0040: temiz kurulumda cekler tablosu ve hesap_hareketleri.cekId sütunu.
    cekler: [{ id: 36, paymentId: 37, no: "1", banka: "Z", tur: "hamiline", durum: "portfoy", gecmis: [] },
      // Spec 0049: temiz kurulumda çek tablosunun yeni sütunları.
      { id: 38, yon: "verilen", paymentId: null, no: "2", banka: "Z", tur: "hamiline", durum: "yazildi", tutar: 100, vadeTarihi: "2026-12-01", hesapId: 5, alacakliAd: "X", gecmis: [] }],
    hesapHareketleri: [{ id: 38, tur: "odeme", tarih: "2026-07-01", tutar: 1, giderId: 1, cekId: 36 }],
    payments: [{ id: 10, customerId: 1, tarih: "2026-07-22", tutar: 5000, currency: "TRY", yontem: "Kredi Kartı", taksitSayisi: 1, kartKomisyonu: { taksit: 1, oran: 3.1, toplamKesinti: 200, blokajGun: 40, hesabaGecis: "2026-08-31", yansitildi: false } }],
    appSettings: { autoBackup: false, teklifTakipGun: 3,
      mailTemplates: { teklifProforma: { konu: "K", metin: "M" } },
      krediKartiKomisyonlari: { bsmv: 5, satirlar: [{ taksit: 3, oran: 7.47, katkiPayi: 0.5, blokajGun: 0 }] },
      calismaSaatleri: { baslangic: "08:30", bitis: "19:00", gunler: [1, 2, 3, 4, 5], molalar: [{ baslangic: "12:30", bitis: "13:30" }] },
      giderAyarlari: { stopajOrani: 20, yururlukAy: "2026-07" } },
  });
} catch (e) { hata = e; }
check("ilk oturumda üretim formu / yeni sütunlara yazma çökmüyor", hata === null);

const blob = dbmod.readBlobFromDb();
check("uretim formu baslangic/bitis/kapali tam turu", (() => {
  const u = (blob.uretimFormlari || []).find(x => x.id === 7);
  return u?.baslangicTarihi === "2026-07-01" && u?.bitisTarihi === "2026-07-05" && u?.kapali === true;
})());
check("customer brutKg + odemePlani tam turu", (() => {
  const c = (blob.customers || []).find(x => x.id === 1);
  return c?.brutKg === 500 && c?.odemePlani?.[0]?.vadeTarihi === "2026-09-01";
})());
check("temiz kurulumda spec 0006 sütunları oluştu (teklif alıcı/üretim, yedek parça belge bağı)", (() => {
  const t = (blob.teklifler || []).find(x => x.id === 9);
  const y = (blob.yedekParcaSatislar || []).find(x => x.id === 8);
  const ok = t?.aliciTipi === "bayi" && t?.dealerId === 2 && t?.nihaiMusteriId === 1 && t?.uretilenKalemler?.[0] === "a" && y?.teklifId === 9 && y?.teklifKalemId === "a";
  return ok;
})());
check("temiz kurulumda uretim_partileri tablosu ve stock.partiId sütunu oluştu (spec 0022)", (blob.uretimPartileri || []).length === 2 && (blob.stock || []).find(x => x.id === 3)?.partiId === 35);
// Spec 0078 AC-50: temiz kurulumda deletedAt sütunu (TABLES_WITH_TRASH 0082 ile yirmi iki); beş bölüm çöpe girebilir.
{
  const Z = "2026-10-07T09:00:00.000Z";
  const yaz = structuredClone(blob);
  if (!(yaz.kasaHesaplari || []).length) yaz.kasaHesaplari = [{ id: 77, ad: "Kasa", tur: "kasa", paraBirimi: "TRY", acilisBakiyesi: 0, acilisTarihi: "2026-07-01", kapali: false }];
  for (const k of ["hesapHareketleri", "cekler", "giderTanimlari", "giderTurleri", "kasaHesaplari"]) {
    if (Array.isArray(yaz[k]) && yaz[k].length) yaz[k] = yaz[k].map(x => ({ ...x, deletedAt: Z }));
  }
  let patladi = false;
  try { dbmod.writeBlobToDb(yaz); } catch (e) { patladi = true; console.error("spec 0078 temiz kurulum yazma:", e.message); }
  const r = dbmod.readBlobFromDb();
  check("spec 0078 AC-50: temiz kurulumda beş bölüm deletedAt yazılır ve okunur", !patladi
    && ["hesapHareketleri", "cekler", "giderTanimlari", "giderTurleri", "kasaHesaplari"].every(k => (r[k] || []).length > 0 && (r[k] || []).every(x => x.deletedAt === Z)));
}
check("spec 0082 AC-19: temiz kurulumda okunan veride standart gider bölümü anahtarı yok; tablo duruyor (ölü tablo, X1)", !("standartGiderler" in blob)
  && (() => { try { return Array.isArray(new (require(path.join(root, "node_modules", "better-sqlite3")))(dbmod.getDbPath(), { readonly: true }).prepare("SELECT * FROM standart_giderler").all()); } catch { return false; } })());
check("spec 0068 AC-20: temiz kurulumda tedarikciler ve uretim_partileri deletedAt sütunu oluştu", (blob.tedarikciler || []).find(x => x.id === 39)?.deletedAt === "2026-10-01T09:00:00.000Z" && (blob.uretimPartileri || []).find(x => x.id === 40)?.deletedAt === "2026-10-01T09:00:00.000Z");
check("spec 0095: temiz kurulumda yedek_parca_satis.ucretsizMi sütunu oluştu; işaretsizde alan yok", (blob.yedekParcaSatislar || []).find(x => x.id === 81)?.ucretsizMi === true
  && !("ucretsizMi" in ((blob.yedekParcaSatislar || []).find(x => x.id === 8) || { ucretsizMi: 1 })));
check("temiz kurulumda üç bölümün hesapId sütunu oluştu (spec 0044)", (blob.partSales || [])[0]?.hesapId === 5);
check("temiz kurulumda cekler tablosunun 0049 sütunları oluştu (AC-25)", (blob.cekler || []).find(c => c.id === 38)?.hesapId === 5 && (blob.cekler || []).find(c => c.id === 38)?.tutar === 100);
check("temiz kurulumda cekler tablosu ve hesap_hareketleri.cekId sütunu oluştu (spec 0040)", (blob.cekler || [])[0]?.no === "1" && (blob.hesapHareketleri || [])[0]?.cekId === 36);
check("temiz kurulumda stock.uretimTarihi sütunu oluştu (spec 0002)", (blob.stock || []).find(x => x.id === 3)?.uretimTarihi === "2026-05-05");
check("temiz kurulumda satisKuru/uretimTarihi sütunları oluştu (spec 0002)", (() => {
  const c = (blob.customers || []).find(x => x.id === 1);
  return c?.satisKuru === 38.5 && c?.uretimTarihi === "2026-08-01";
})());
check("appSettings JSON sütunları tam turu", blob.appSettings?.mailTemplates?.teklifProforma?.konu === "K" && blob.appSettings?.teklifTakipGun === 3);
check("temiz kurulumda calismaSaatleri kolonu oluştu + tam turu", blob.appSettings?.calismaSaatleri?.baslangic === "08:30" && blob.appSettings?.calismaSaatleri?.molalar?.[0]?.baslangic === "12:30");
check("temiz kurulumda dış firma sütunları oluştu (service)", (() => { const s = (blob.services || []).find(x => x.id === 5); return s?.islemFirma === "Diğer" && s?.islemFirmaAd === "Dış Servis" && s?.islemFirmaTel === "0500"; })());
check("temiz kurulumda dış firma sütunları oluştu (partSale)", (() => { const p = (blob.partSales || []).find(x => x.id === 6); return p?.satisFirma === "Diğer" && p?.satisFirmaAd === "Aracı"; })());
check("temiz kurulumda Extra Kalıp teslimat sütunları oluştu (partSale)", (() => { const p = (blob.partSales || []).find(x => x.id === 6); return p?.teslimatFarkli === true && p?.teslimatAd === "Depo" && p?.teslimatSehir === "Bursa" && p?.teslimatIlce === "Nilüfer"; })());
check("temiz kurulumda Extra Kalıp teslimSekli sütunu oluştu (partSale)", (() => { const p = (blob.partSales || []).find(x => x.id === 6); return p?.teslimSekli === "kargo"; })());
check("temiz kurulumda ödeme yöntemi sütunları oluştu (partSale çek)", (() => { const p = (blob.partSales || []).find(x => x.id === 6); return p?.yontem === "Çek" && p?.vadeTarihi === "2026-11-01" && p?.tahsilEdildi === true; })());
check("temiz kurulumda servis durum + panoGizli sütunu + çalışanlar (meta)", (() => { const s = (blob.services || []).find(x => x.id === 5); const c = (blob.calisanlar || []).find(x => x.id === 9); return s?.durum === "Bekliyor" && s?.panoGizli === true && c?.ad === "Ali Veli"; })());
check("temiz kurulumda servis zaman damgası sütunu oluştu", (() => { const s = (blob.services || []).find(x => x.id === 5); return s?.fabrikaGirisZamani === "2026-07-20T08:00:00"; })());
check("temiz kurulumda servis ödeme yöntemi + kredi kartı sütunları oluştu", (() => { const s = (blob.services || []).find(x => x.id === 5); return s?.yontem === "Kredi Kartı" && s?.taksitSayisi === 1 && s?.kartKomisyonu?.blokajGun === 40 && s?.kartKomisyonu?.hesabaGecis === "2026-08-31"; })());
check("temiz kurulumda yedek parça satışı + tahsis tabloları oluştu", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 8); return s?.miktar === 5 && s?.dealerId === 2 && (s?.tahsisler || [])[0]?.customerId === 1 && s?.tahsisler[0]?.serialNo === "SN"; })());
check("temiz kurulumda yedek parça ödeme yöntemi sütunu oluştu", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 8); return s?.yontem === "Kredi Kartı"; })());
check("temiz kurulumda kredi kartı taksit + komisyon sütunları oluştu (yedek parça)", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 8); return s?.taksitSayisi === 6 && s?.kartKomisyonu?.oran === 9.34 && s?.kartKomisyonu?.toplamKesinti === 54; })());
check("temiz kurulumda kredi kartı taksit + komisyon sütunları oluştu (payment, blokaj)", (() => { const p = (blob.payments || []).find(x => x.id === 10); return p?.taksitSayisi === 1 && p?.kartKomisyonu?.blokajGun === 40 && p?.kartKomisyonu?.hesabaGecis === "2026-08-31"; })());
check("spec 0184 AC-26: temiz kurulumda faturaTarihi sütunu dört tabloda var ve yazıldı", (() => { const b = (k, id) => (blob[k] || []).find(x => x.id === id); return b("customers", 1)?.faturaTarihi === "2026-07-21" && b("services", 5)?.faturaTarihi === "2026-07-22" && b("partSales", 6)?.faturaTarihi === "2026-07-23" && b("yedekParcaSatislar", 8)?.faturaTarihi === "2026-07-24"; })());
check("spec 0182 AC-24: temiz kurulumda faturasiz sütunu iki tabloda var ve yazıldı", (() => { const g = (blob.giderler || []).find(x => x.id === 35); const t = (blob.giderTanimlari || []).find(x => x.id === 32); return g?.faturasiz === true && t?.faturasiz === true; })());
check("spec 0076 AC-37: temiz kurulumda kısıtlama sütunları iki tabloda var ve yazıldı", (() => { const g = (blob.giderler || []).find(x => x.id === 35); const t = (blob.giderTanimlari || []).find(x => x.id === 32); return g?.kisitliGider === true && g.indirilebilirOran === 70 && t?.kisitliGider === true && t.indirilebilirOran === 70; })());
check("spec 0079 AC-34: temiz kurulumda satış tarafının tevkifat sütunları dört tabloda var ve yazıldı", (() => {
  const ac = (x, pay) => x?.tevkifatli === true && x.tevkifatPay === pay && x.tevkifatPayda === 10;
  return ac((blob.customers || []).find(x => x.id === 1), 5) && ac((blob.services || []).find(x => x.id === 5), 7)
    && ac((blob.partSales || []).find(x => x.id === 6), 2) && ac((blob.yedekParcaSatislar || []).find(x => x.id === 8), 9);
})());
check("spec 0115 AC-68: temiz kurulumda atolyeKaliplari sütunu var ve yazıldı", (blob.services || []).find(x => x.id === 5)?.atolyeKaliplari?.[0]?.ad === "K");
check("spec 0117 C2: temiz kurulumda sevk sütunları var ve yazıldı", (() => { const x = (blob.services || []).find(y => y.id === 5); return x?.kalipFabrikaTeslim === true && x?.kalipKargoSorumlusu === "Ali"; })());
check("spec 0164 AC-53: temiz kurulumda kdvIstisnali ve tesvikBelgeNo sütunları iki tabloda var ve yazıldı", (() => {
  const b = (k, id) => (blob[k] || []).find(x => x.id === id);
  return b("customers", 1)?.kdvIstisnali === true && b("customers", 1)?.tesvikBelgeNo === "TB-1"
    && b("partSales", 6)?.kdvIstisnali === true && b("partSales", 6)?.tesvikBelgeNo === "TB-2";
})());
check("spec 0114 AC-51: temiz kurulumda ihracKayitli sütunu üç tabloda var ve yazıldı", (() => {
  const b = (k, id) => (blob[k] || []).find(x => x.id === id);
  return b("customers", 1)?.ihracKayitli === true && b("partSales", 6)?.ihracKayitli === true && b("yedekParcaSatislar", 8)?.ihracKayitli === true
    && !("ihracKayitli" in b("yedekParcaSatislar", 81));
})());
check("spec 0075 AC-37: temiz kurulumda tevkifat sütunları iki tabloda var ve 'tevkifat' satırı yazıldı", (() => { const g = (blob.giderler || []).find(x => x.id === 35); const t = (blob.giderTanimlari || []).find(x => x.id === 32); return g?.tevkifatli === true && g.tevkifatPay === 9 && (g.taksitler || []).some(x => x.hedef === "tevkifat" && x.tutar === 180) && t?.tevkifatli === true && t.tevkifatPayda === 10; })());
check("spec 0074 AC-33: temiz kurulumda SGK türü ve SGK kalemi yazıldı", (() => { const g = (blob.giderler || []).find(x => x.id === 36); return (blob.giderTurleri || []).find(t => t.id === 38)?.davranis === "sgk" && g?.turId === 38 && g.tutar === 4200; })());
check("spec 0070 AC-5: temiz kurulumda sgkTutar/yolParasi sütunları ve SGK satırı var", (() => { const g = (blob.giderler || []).find(x => x.id === 37); return g?.sgkTutar === 300 && g.yolParasi === 50 && (g.taksitler || []).some(t => t.hedef === "sgk" && t.vade === "2026-08-15"); })());
check("spec 0072 AC-23: temiz kurulumda dagitimAy sütunu iki tabloda var", (blob.giderler || []).find(x => x.id === 33)?.dagitimAy === 12 && (blob.giderTanimlari || []).find(x => x.id === 32)?.dagitimAy === 6);
check("spec 0071 AC-16: temiz kurulumda kdvYonu sütunu iki tabloda var", (blob.giderler || []).find(x => x.id === 33)?.kdvYonu === "dahil" && (blob.giderTanimlari || []).find(x => x.id === 32)?.kdvYonu === "dahil");
check("temiz kurulumda gider ek ödeme tablosu oluştu (spec 0023)", ((blob.giderler || []).find(x => x.id === 33)?.ekOdemeler || []).length === 1);
check("spec 0054 AC-21: temiz kurulumda ek ödeme hedef satırları (ekResmi, ekElden) yazıldı", ((blob.giderler || []).find(x => x.id === 37)?.taksitler || []).map(x => x.hedef).join() === "ana,elden,ekResmi,ekElden,sgk"); // spec 0070: aynı fikstürde SGK satırı da var
check("spec 0058 AC-14: temiz kurulumda kasa_kapsam_disi tablosu oluştu ve giriş yazıldı", (blob.kasaKapsamDisi || []).map(x => `${x.id}:${x.tur}:${x.kayitId}`).join() === "39:hareket:38");
check("temiz kurulumda gider ödeme satırı tablosu oluştu ve kimlikler yazıldı (spec 0021)", ((blob.giderler || []).find(x => x.id === 33)?.taksitler || []).map(x => x.id).join() === "7001,7002");
check("temiz kurulumda gider tabloları + model alt tablosu + giderAyarlari oluştu", (() => { const g = (blob.giderler || []).find(x => x.id === 33); return g?.tedarikciId === 31 && g?.modelSatirlari?.[0]?.adet === 5 && (blob.tedarikciler || []).length === 2 && (blob.giderTanimlari || []).length === 1 && (blob.giderTurleri || []).length === 2 && !("standartGiderler" in blob) /* spec 0082 */ && blob.appSettings?.giderAyarlari?.yururlukAy === "2026-07"; })());
check("temiz kurulumda appSettings krediKartiKomisyonlari kolonu oluştu", (() => { const a = blob.appSettings?.krediKartiKomisyonlari; return a?.bsmv === 5 && a?.satirlar?.[0]?.oran === 7.47; })());

// Spec 0087 AC-31: temiz kurulumda parça maliyeti ve iki model tablosunda ek maliyet kalemleri ilk oturumda yazılır.
{
  let h = null;
  try {
    dbmod.writeBlobToDb({
      parts: [{ id: 41, ad: "Pul", models: ["AK100"], maliyet: 7.5 }],
      standardModels: [{ model: "AK100", defaultParcalar: [{ partId: "41", ad: "Pul", miktar: 4 }], ekMaliyetler: [{ ad: "Büküm", tutar: 90 }] }],
      customModels: [{ model: "OZEL", defaultParcalar: [], ekMaliyetler: [{ ad: "Kaplama", tutar: 145.6 }] }],
    });
  } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0087 AC-31: temiz kurulumda maliyet ve ek maliyet sütunları var ve yazıldı", h === null
    && b.parts.find(p => p.id === 41)?.maliyet === 7.5
    && b.standardModels.find(m => m.model === "AK100")?.ekMaliyetler?.[0]?.tutar === 90
    && b.customModels.find(m => m.model === "OZEL")?.ekMaliyetler?.[0]?.tutar === 145.6);
}

// Spec 0158 AC-55: temiz kurulumda parçanın bilgi alanları ilk oturumda yazılır.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [{ id: 42, ad: "Cıvata", models: [], olcu: "M8 × 40", hammaddeAdi: "Paslanmaz", cins: "DIN 933" }] }); } catch (e) { h = e; }
  const p = dbmod.readBlobFromDb().parts.find(x => x.id === 42);
  check("spec 0158 AC-55: temiz kurulumda bilgi sütunları var ve yazıldı", h === null && p?.olcu === "M8 × 40" && p.hammaddeAdi === "Paslanmaz" && p.cins === "DIN 933");
}

// Spec 0157 AC-36: temiz kurulumda parçanın maliyet para birimi ve kuru ilk oturumda yazılır.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [{ id: 43, ad: "İthal rulman", models: [], maliyet: 120, maliyetParaBirimi: "USD", maliyetKuru: 40 }] }); } catch (e) { h = e; }
  const p = dbmod.readBlobFromDb().parts.find(x => x.id === 43);
  check("spec 0157 AC-36: temiz kurulumda iki sütun var ve yazıldı", h === null && p?.maliyetParaBirimi === "USD" && p.maliyetKuru === 40 && p.maliyet === 120);
}

// Spec 0096: temiz kurulumda tedarikçinin hammadde işareti ve parçanın hammadde kırılımı ilk oturumda yazılır.
{
  let h = null;
  try {
    dbmod.writeBlobToDb({
      tedarikciler: [{ id: 51, ad: "Sac A.Ş.", hammadde: true }],
      parts: [{ id: 52, ad: "Ayna", models: [], hammaddeler: [{ tedarikciId: 51, tutar: 17000 }] }],
    });
  } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0096: temiz kurulumda hammadde ve hammaddeler sütunları var ve yazıldı", h === null
    && b.tedarikciler.find(t => t.id === 51)?.hammadde === true
    && JSON.stringify(b.parts.find(p => p.id === 52)?.hammaddeler) === JSON.stringify([{ tedarikciId: 51, tutar: 17000 }]));
}

// Spec 0097: temiz kurulumda parçanın maliyet geçmişi ilk oturumda yazılır.
{
  let h = null;
  const gecmis = [{ gecerli: "", kurus: 1000 }, { gecerli: "2026-02-01", kurus: 1500 }];
  try { dbmod.writeBlobToDb({ parts: [{ id: 53, ad: "Rulman", models: [], maliyet: 15, maliyetGecmisi: gecmis }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0097: temiz kurulumda maliyetGecmisi sütunu var ve yazıldı", h === null
    && JSON.stringify(b.parts.find(p => p.id === 53)?.maliyetGecmisi) === JSON.stringify(gecmis));
}

// Spec 0121 AC-32 (C5): temiz kurulumda setin içeriği ilk oturumda yazılır.
{
  let h = null;
  const icerik = [{ partId: 53, miktar: 2 }];
  try { dbmod.writeBlobToDb({ parts: [{ id: 54, ad: "Rulman seti", models: [], setIcerigi: icerik }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0121: temiz kurulumda setIcerigi sütunu var ve yazıldı", h === null
    && JSON.stringify(b.parts.find(p => p.id === 54)?.setIcerigi) === JSON.stringify(icerik));
}

// Spec 0132 AC-61, AC-87 (C5): temiz kurulumda malzeme tablosu ve parçanın malzeme satırı ilk oturumda yazılır.
{
  let h = null;
  const satir = { malzemeId: 91, bicim: "lama", kalinlik: 10, genislik: 20, boy: 125 };
  try { dbmod.writeBlobToDb({ malzemeler: [{ id: 91, ad: "8620", ozgulAgirlik: 7.85, kiloFiyati: 95, bantlar: [{ alt: 0, fiyat: 95 }] }], parts: [{ id: 92, ad: "Çubuk", models: [], malzemeSatiri: satir }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0132: temiz kurulumda malzemeler tablosu ve malzemeSatiri sütunu var ve yazıldı", h === null
    && b.malzemeler?.find(m => m.id === 91)?.bantlar?.length === 1 && JSON.stringify(b.parts.find(p => p.id === 92)?.malzemeSatiri) === JSON.stringify(satir));
}

// Spec 0134 C4; spec 0141 ile ters çevrildi (D-R1/3, AC-66): temiz kurulumda iki emniyet payı sütunu VAR ama yazılmaz ve okunmaz.
{
  let h = null;
  try { dbmod.writeBlobToDb({ malzemeler: [{ id: 93, ad: "Paylı", emniyetPayi: 7 }], parts: [{ id: 94, ad: "Paylı parça", models: [], emniyetPayi: 3 }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0141: temiz kurulumda emniyet payı yazılmaz ve okunmaz (kayıt hatasız)", h === null
    && !("emniyetPayi" in (b.malzemeler?.find(m => m.id === 93) || { emniyetPayi: 1 })) && !("emniyetPayi" in (b.parts.find(p => p.id === 94) || { emniyetPayi: 1 })));
  const sutunVar = (t) => { try { return new (require(path.join(root, "node_modules", "better-sqlite3")))(dbmod.getDbPath(), { readonly: true }).prepare(`PRAGMA table_info(${t})`).all().some(c => c.name === "emniyetPayi"); } catch { return false; } };
  check("spec 0141 AC-66: temiz kurulumda parts ve malzemeler tablolarında emniyetPayi sütunu var (ölü sütun)", sutunVar("parts") && sutunVar("malzemeler"));
}

// Spec 0140 C6: temiz kurulumda parçanın Ana tedarikçisi sütunu ilk oturumda yazılır ve okunur.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [{ id: 95, ad: "Rulman", models: [], tedarikciId: 12 }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0140: temiz kurulumda parts.tedarikciId sütunu var ve yazıldı", h === null && b.parts.find(p => p.id === 95)?.tedarikciId === 12);
}

// Spec 0139 C7: temiz kurulumda malzemenin ek fire tablosu sütunu ilk oturumda yazılır ve okunur.
{
  let h = null;
  const tablo = [{ alt: 0, kg: 0 }, { alt: 50, kg: 0.3 }];
  try { dbmod.writeBlobToDb({ malzemeler: [{ id: 98, ad: "Tablolu", fireBantlari: tablo }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0139: temiz kurulumda fireBantlari sütunu var ve yazıldı", h === null && JSON.stringify(b.malzemeler?.find(m => m.id === 98)?.fireBantlari) === JSON.stringify(tablo));
}

// Spec 0136 AC-43 (C4): temiz kurulumda kapanış maliyet görüntüsü sütunu ilk oturumda yazılır ve okunur.
{
  let h = null;
  const g = { kapanisGunu: "2026-04-02", makinalar: { "stok:1": { direktK: 100, eksikSayisi: 0, payK: 5, tarihsiz: false } }, planlar: {}, havuzK: 5, makinaBasiK: 5, adet: 1, durum: "tamam", neden: null };
  try { dbmod.writeBlobToDb({ uretimPartileri: [{ id: 97, ad: "Kapalı", baslangicAy: "2026-01", bitisAy: "2026-02", kapanisMaliyeti: g }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0136: temiz kurulumda kapanisMaliyeti sütunu var ve yazıldı", h === null && JSON.stringify(b.uretimPartileri.find(p => p.id === 97)?.kapanisMaliyeti) === JSON.stringify(g));
}

// Spec 0135 AC-79 (C4): temiz kurulumda maliyet kalemleri sütunu ilk oturumda yazılır ve okunur.
{
  let h = null;
  const kalemler = [{ tur: "malzeme", malzemeId: 91, bicim: "lama", kalinlik: 10, genislik: 20, boy: 125, adet: 3 }, { tur: "islem", ad: "Büküm", tedarikciId: 7, tutar: 40 }];
  try { dbmod.writeBlobToDb({ parts: [{ id: 96, ad: "Kalemli parça", models: [], maliyetKalemleri: kalemler }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0135: temiz kurulumda maliyetKalemleri sütunu var ve yazıldı", h === null
    && JSON.stringify(b.parts.find(p => p.id === 96)?.maliyetKalemleri) === JSON.stringify(kalemler));
}

// Spec 0133 C5/2: temiz kurulumda fiyat kipi, parçanın katı ve fiyat ayarı sütunları ilk oturumda yazılır.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [{ id: 95, ad: "Bağlı parça", models: [], fiyatKipi: "maliyet", karKati: 2.5 }], appSettings: { fiyatAyarlari: { varsayilanKat: 2.77 } } }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0133: temiz kurulumda fiyatKipi, karKati ve fiyatAyarlari sütunları var ve yazıldı", h === null
    && b.parts.find(p => p.id === 95)?.fiyatKipi === "maliyet" && b.parts.find(p => p.id === 95)?.karKati === 2.5 && b.appSettings?.fiyatAyarlari?.varsayilanKat === 2.77);
}

// Spec 0161 AC-45: temiz kurulumda cins öncelik listesi sütunu var, yazılır ve okunur.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [], appSettings: { cinsSirasi: ["Rulman", "Keçe"] } }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0161 AC-45: temiz kurulumda cinsSirasi sütunu var ve yazıldı", h === null && JSON.stringify(b.appSettings?.cinsSirasi) === '["Rulman","Keçe"]');
  {
    // Spec 0186 R1: temiz kurulumda faturaTarihiEsikAy sütunu var; düz metin yazılır ve geri gelir.
    let h2 = null;
    try { dbmod.writeBlobToDb({ parts: [], appSettings: { faturaTarihiEsikAy: "2026-06" } }); } catch (e) { h2 = e; }
    const b2 = dbmod.readBlobFromDb();
    check("spec 0186 R1: temiz kurulumda faturaTarihiEsikAy sütunu var ve yazıldı", h2 === null && b2.appSettings?.faturaTarihiEsikAy === "2026-06");
  }
}

// Spec 0167 C7, C8: temiz kurulumda vergi_donemleri tablosu ve vergiAyarlari sütunu var, yazılır ve okunur.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [], vergiDonemleri: [{ id: 71, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: { mali: { kkeg: "1" } } }], appSettings: { vergiAyarlari: { tablolar: [{ from: "2026-01-01", sahis: [], kurum: { genel: 25 } }] } } }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0167: temiz kurulumda vergi dönemi ve vergi ayarı yazıldı", h === null && b.vergiDonemleri?.[0]?.girdiler?.mali?.kkeg === "1" && b.appSettings?.vergiAyarlari?.tablolar?.[0]?.kurum?.genel === 25);
}

// Spec 0168 C9: temiz kurulumda ortaklar ve ortak cari sütunları var, yazılır ve okunur.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [], ortaklar: [{ id: 71, ad: "Ali" }], hesapHareketleri: [{ id: 72, tur: "temettuStopaji", tarih: "2026-11-20", tutar: 10, ortakCariId: 71, hesapId: null, odendi: false, vade: "2026-12-26" }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0168: temiz kurulumda ortaklar ve stopaj hareketi yazıldı", h === null && b.ortaklar?.[0]?.ad === "Ali" && b.hesapHareketleri?.[0]?.vade === "2026-12-26" && b.hesapHareketleri?.[0]?.odendi === false);
}

// Spec 0178 R8: temiz kurulumda giderler.vergiDonemId ve vergiTaksitId sütunları var.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [], giderler: [{ id: 81, tarih: "2026-05-10", turId: 5, tutar: 1, kdvOrani: 0, vergiDonemId: 11, vergiTaksitId: "t1" }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0178: temiz kurulumda vergi bağlı kalem yazıldı", h === null && b.giderler?.[0]?.vergiDonemId === 11 && b.giderler?.[0]?.vergiTaksitId === "t1");
}

// Spec 0171 C6: temiz kurulumda iadeler tablosu ve stock/hesap_hareketleri.iadeId sütunları var.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [], iadeler: [{ id: 91, satisTur: "makina", satisId: 1, tarih: "2026-09-01", paraBirimi: "TRY", donmus: { netTutar: 5 } }],
    stock: [{ id: 92, model: "AK100", iadeId: 91, parcalar: [] }], hesapHareketleri: [{ id: 93, tur: "iadeOdemesi", tarih: "2026-09-02", tutar: 1, hesapId: 1, iadeId: 91 }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0171: temiz kurulumda iade, dönen stok satırı ve geri ödeme yazıldı", h === null && b.iadeler?.[0]?.donmus?.netTutar === 5 && b.stock?.[0]?.iadeId === 91 && b.hesapHareketleri?.[0]?.iadeId === 91);
}

// Spec 0170 C3: temiz kurulumda diger_gelirler tablosu var; gelir kaydı ve türü yazılır ve okunur.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [], gelirTurleri: [{ id: 81, ad: "SGK teşviki", karZararSatiri: "sgkTesvik" }], digerGelirler: [{ id: 82, tarih: "2026-09-01", turId: 81, tutar: 100 }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0170: temiz kurulumda gelir kaydı ve türü yazıldı", h === null && b.digerGelirler?.[0]?.tutar === 100 && b.gelirTurleri?.[0]?.karZararSatiri === "sgkTesvik");
}

// Spec 0169 C4: temiz kurulumda payments.kur sütunu var; kur yazılır, boş kur gövdeye girmez.
{
  let h = null;
  try { dbmod.writeBlobToDb({ parts: [], customers: [{ id: 81, name: "Dolar", currency: "USD" }], payments: [{ id: 82, customerId: 81, tarih: "2027-02-01", tutar: 100, currency: "USD", yontem: "Nakit", kur: 40.5 }, { id: 83, customerId: 81, tarih: "2027-02-01", tutar: 1, currency: "USD", yontem: "Nakit" }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0169: temiz kurulumda tahsilat kuru yazıldı", h === null && b.payments?.find(p => p.id === 82)?.kur === 40.5 && !("kur" in (b.payments?.find(p => p.id === 83) || { kur: 1 })));
}

// Spec 0100 AC-38 (C2): temiz kurulumda stok satırının üretim durumu ilk oturumda yazılır; durumsuz satırda alan yok.
{
  let h = null;
  try { dbmod.writeBlobToDb({ stock: [{ id: 81, model: "AK100", serialNo: "M-1", uretimDurumu: "montaj" }, { id: 82, model: "AK100", serialNo: "M-2" }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0100: temiz kurulumda uretimDurumu sütunu var ve yazıldı; durumsuz satırda alan yok", h === null
    && b.stock.find(x => x.id === 81)?.uretimDurumu === "montaj" && !("uretimDurumu" in b.stock.find(x => x.id === 82)));
}

// Spec 0101 AC-6 (C1): temiz kurulumda stok satırının kalıp çapı ilk oturumda yazılıp geri okunur; çapsız satırda alan yok.
{
  let h = null;
  const kc = { en: "50", yukseklik: "80", boy: "115" };
  try { dbmod.writeBlobToDb({ stock: [{ id: 91, model: "AK100", serialNo: "KC-1", kalipCapi: kc }, { id: 92, model: "AK100", serialNo: "KC-2" }] }); } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0101 AC-6: temiz kurulumda kalipCapi sütunu var ve yazıldı; çapsız satırda alan yok", h === null
    && JSON.stringify(b.stock.find(x => x.id === 91)?.kalipCapi) === JSON.stringify(kc) && !("kalipCapi" in b.stock.find(x => x.id === 92)));
}

// Spec 0106 AC-31 (C2): temiz kurulumda üç durum sütunu (müşteri, müşteri kalıbı, Extra Kalıp) ilk oturumda yazılıp geri okunur.
{
  let h = null;
  try {
    dbmod.writeBlobToDb({
      customers: [{ id: 95, name: "D AŞ", model: "AK100", makinaDurumu: "montaj", kaliplar: [{ ad: "Y55", olcu: "55", kalipDurumu: "teslim" }, { ad: "K40", olcu: "40" }] }, { id: 96, name: "E AŞ", kaliplar: [] }],
      partSales: [{ id: 97, customerId: 95, tur: "Kalıp", ad: "Y45", kalipDurumu: "hazir" }, { id: 98, customerId: 95, tur: "Kalıp", ad: "Y46" }],
    });
  } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  const m = b.customers.find(x => x.id === 95);
  check("spec 0106 AC-31: temiz kurulumda makinaDurumu ve iki kalipDurumu sütunu var ve yazıldı; boşlar gövdede yok", h === null
    && m?.makinaDurumu === "montaj" && m.kaliplar[0].kalipDurumu === "teslim" && !("kalipDurumu" in m.kaliplar[1])
    && !("makinaDurumu" in b.customers.find(x => x.id === 96))
    && b.partSales.find(x => x.id === 97)?.kalipDurumu === "hazir" && !("kalipDurumu" in b.partSales.find(x => x.id === 98)));
}

// Spec 0088 AC-43: temiz kurulumda kâr katsayısı, Extra Kalıp fiyatı, planlanan adetler ve maliyet ayarları ilk oturumda yazılır.
{
  let h = null;
  try {
    dbmod.writeBlobToDb({
      standardModels: [{ model: "AK100", defaultParcalar: [], karKatsayisi: 2.5, kalipListeFiyati: 4500 }],
      customModels: [{ model: "OZEL", defaultParcalar: [], karKatsayisi: 1.9 }],
      uretimPartileri: [{ id: 81, ad: "P", baslangicAy: "2026-01", planlananAdetler: { AK100: 3 } }],
      appSettings: { maliyetAyarlari: { baslangicAy: "2026-01", bitisAy: "2026-12", varsayilanAdet: 120 } },
    });
  } catch (e) { h = e; }
  const b = dbmod.readBlobFromDb();
  check("spec 0088 AC-43: temiz kurulumda 0088 sütunları var ve yazıldı", h === null
    && b.standardModels.find(m => m.model === "AK100")?.karKatsayisi === 2.5 && b.standardModels.find(m => m.model === "AK100")?.kalipListeFiyati === 4500
    && b.customModels.find(m => m.model === "OZEL")?.karKatsayisi === 1.9 && b.uretimPartileri.find(p => p.id === 81)?.planlananAdetler?.AK100 === 3
    && b.appSettings?.maliyetAyarlari?.varsayilanAdet === 120);
}

// Spec 0166 (DoD): temiz kurulumda factory.kimlikGecmisi sütunu oluşur, ilk oturumda yazılır ve okunur.
{
  let h = null;
  try { dbmod.writeBlobToDb({ customers: [], factory: { name: "F", kimlikGecmisi: [{ from: "2027-01-01", unvan: "F Ltd. Şti.", tur: "ltd" }] } }); } catch (e) { h = e; }
  const f = dbmod.readBlobFromDb().factory;
  check("spec 0166: temiz kurulumda kimlik geçmişi yazılır ve okunur", h === null && f?.kimlikGecmisi?.[0]?.tur === "ltd" && f.kimlikGecmisi[0].unvan === "F Ltd. Şti.");
}

// users.permissions (ensureColumns ile gelir) — kullanıcı yazma/okuma çökmemeli
let userHata = null;
try { dbmod.createUser("admin", "hash", "user", JSON.stringify({ customerActions: [] })); }
catch (e) { userHata = e; }
check("permissions sütununa kullanıcı yazımı çökmüyor", userHata === null && dbmod.getUserByUsername("admin")?.permissions === JSON.stringify({ customerActions: [] }));

// Spec 0138 R16/2 (AC-34): temiz kurulumda dış işlem bölümü oluşmaz, göç bayrağı yine yazılır.
check("spec 0138 AC-34: temiz kurulumda blob'da dış işlem bölümü yok ve göç bayrağı yazıldı", !("disIslemler" in dbmod.readBlobFromDb()) && !!dbmod.getMetaValue("disIslemGocu0138"));

fs.rmSync(tmpDir, { recursive: true, force: true });
if (fail) { console.error(`${fail} kontrol BASARISIZ`); process.exit(1); }
console.log("TUM KONTROLLER GECTI");
process.exit(0);
