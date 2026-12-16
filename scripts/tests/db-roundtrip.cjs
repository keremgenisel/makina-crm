// SQLite katmanı tam tur testi — Electron altında koşar (better-sqlite3 Electron ABI'siyle
// derli olduğundan node ile çalışmaz; tests/db-electron.test.js bunu Electron ile başlatır).
// Kapsam: eski şema migration'ı, kritik alanların yazma/okuma turu (satisTamam, üretim formu
// işaretleri, teklif bağlantıları), tablo-atlama bütünlüğü ve audit_log 12 ay temizliği.
const path = require("path");
const os = require("os");
const fs = require("fs");
const Module = require("module");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "crm-dbtest-"));
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "electron") return { app: { getPath: () => tmpDir } };
  return origLoad(request, parent, isMain);
};

const root = path.join(__dirname, "..", "..");
let fail = 0;
const check = (name, ok) => { console.log((ok ? "PASS" : "FAIL") + "  " + name); if (!ok) fail++; };

// ── Eski şema: satisTamam kolonu ve audit retention öncesi durum ─────────────
const Database = require(path.join(root, "node_modules", "better-sqlite3"));
{
  const raw = new Database(path.join(tmpDir, "data.db"));
  raw.exec(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE teklifler (
      id INTEGER PRIMARY KEY, type TEXT, no TEXT, tarih TEXT, dil TEXT, currency TEXT,
      customer_id INTEGER, firma TEXT, yetkili TEXT, tel TEXT, vergiNo TEXT, vergiDairesi TEXT, adres TEXT,
      email TEXT, authority TEXT, forwarder TEXT, satirlar TEXT, iskonto REAL, kdvOrani REAL,
      odemeSekli TEXT, teslimSekli TEXT, teslimSuresi TEXT, teslimTarihi TEXT,
      notField TEXT, ek TEXT, teklifGecerlilik TEXT, kur TEXT, kurRate TEXT,
      teslimYeri TEXT, gtipNo TEXT, durum TEXT, createdAt TEXT, deletedAt TEXT, parentTeklifId INTEGER
    );
    CREATE TABLE audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, username TEXT, role TEXT,
      action TEXT, entity TEXT, entity_id INTEGER, entity_name TEXT, detail TEXT
    );
  `);
  raw.prepare(`INSERT INTO teklifler (id, type, no, firma, durum, customer_id) VALUES (101, 'teklif', 'T-1', 'Firma', 'onaylandi', 500)`).run();
  const eski = new Date(); eski.setMonth(eski.getMonth() - 14);
  const ins = raw.prepare(`INSERT INTO audit_log (ts, username, role, action, entity) VALUES (?, 'k', 'admin', 'olusturuldu', 'musteri')`);
  ins.run(eski.toISOString());
  ins.run(new Date().toISOString());
  raw.close();
}

// Beklenmeyen hata Electron'u açık bırakıp test zaman aşımına yol açmasın
process.on("uncaughtException", (e) => { console.error("FAIL (uncaught):", e.message); process.exit(1); });

const dbmod = require(path.join(root, "electron", "db.cjs"));
dbmod.migrateFromJsonIfNeeded();
check("sqlite aktif", dbmod.isActive());

// Migration: eski kayıtta satisTamam undefined kalmalı (tri-state)
let blob = dbmod.readBlobFromDb();
check("migration: eski teklif satisTamam undefined", blob.teklifler.find(t => t.id === 101)?.satisTamam === undefined);
// Audit retention: 14 aylık silindi, güncel kaldı
check("audit temizliği: 1 kayıt kaldı", dbmod.getAuditLog({}).total === 1);
// Genel arama (q): entity_name/detay içinde geçen metinle filtreler
dbmod.writeAuditEntry({ ts: new Date().toISOString(), username: "kerem", role: "admin", action: "duzenlendi", entity: "musteri", entity_id: 500, entity_name: "Genisel Catering", detail: null });
check("audit genel arama (q) eşleşir", dbmod.getAuditLog({ q: "Genisel" }).total === 1);
check("audit genel arama (q) eşleşmezse boş", dbmod.getAuditLog({ q: "olmayanmetin" }).total === 0);

// ── security_log (Kullanıcı Geçmişi): yaz/oku, filtre, temizle ────────────────
dbmod.writeSecurityEntry({ ts: new Date().toISOString(), actor: "kerem", action: "giris_basarili", ip: "192.168.1.5", detail: JSON.stringify({ rol: "admin" }) });
dbmod.writeSecurityEntry({ ts: new Date().toISOString(), actor: "deneme", action: "giris_basarisiz", ip: "192.168.1.9", detail: JSON.stringify({ sebep: "Yanlış şifre" }) });
dbmod.writeSecurityEntry({ ts: new Date().toISOString(), actor: "Cihaz: PC1", action: "uygulama_kilidi_basarisiz", detail: JSON.stringify({ sebep: "Yanlış şifre" }) });
check("security_log: 3 kayıt yazıldı", dbmod.getSecurityLog({}).total === 3);
check("security_log: action filtresi", dbmod.getSecurityLog({ action: "giris_basarisiz" }).total === 1);
check("security_log: actor filtresi", dbmod.getSecurityLog({ actor: "kerem" }).total === 1);
check("security_log: q IP ile eşleşir", dbmod.getSecurityLog({ q: "192.168.1.9" }).total === 1);
check("security_log: q sebep ile eşleşir", dbmod.getSecurityLog({ q: "Yanlış şifre" }).total === 2);
check("security_log: temizle 3 satır siler", dbmod.clearSecurityLog() === 3);
check("security_log: temizlik sonrası boş", dbmod.getSecurityLog({}).total === 0);

// ── Spec 0085 AC-8, AC-13, C3: iki sürüm alanı var olan JSON detayında birlikte gidip gelir; sütunlar değişmez ──
{
  dbmod.writeSecurityEntry({ ts: new Date().toISOString(), actor: "ayse", action: "giris_basarili", ip: "10.0.0.5", detail: JSON.stringify({ rol: "user", ikiAdimli: false, istemciSurum: "9.1.0" }) });
  const g = dbmod.getSecurityLog({ actor: "ayse", action: "giris_basarili" }).rows[0];
  check("spec 0085: security_log detayı istemciSurum'u taşır", JSON.parse(g.detail).istemciSurum === "9.1.0");
  dbmod.writeAuditEntry({ ts: new Date().toISOString(), username: "ayse", role: "user", action: "veri_kaydedildi", entity: "sunucu", entity_id: null, entity_name: "Notlar", detail: JSON.stringify({ bolumler: ["notes"], surum: 42, istemciSurum: "9.1.0" }) });
  const a = dbmod.getAuditLog({ q: "Notlar" }).rows.find(r => r.username === "ayse");
  check("spec 0085 AC-8: audit_log detayında veri sürümü (surum) ve uygulama sürümü (istemciSurum) birlikte", JSON.stringify(JSON.parse(a.detail)) === JSON.stringify({ bolumler: ["notes"], surum: 42, istemciSurum: "9.1.0" }));
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const sut = (t) => c.prepare(`PRAGMA table_info(${t})`).all().map(x => x.name).join(",");
  check("spec 0085 C3: security_log sütunları değişmedi", sut("security_log") === "id,ts,actor,action,target,ip,detail");
  check("spec 0085 C3: audit_log sütunları değişmedi", sut("audit_log") === "id,ts,username,role,action,entity,entity_id,entity_name,detail");
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  dbmod.clearSecurityLog();
}

// ── Tam tur: kritik alanlar ──────────────────────────────────────────────────
dbmod.writeBlobToDb({
  customers: [{ id: 500, faturaTarihi: "2026-07-25" /* spec 0184 AC-26 */, name: "Müşteri", model: "AK100_DS", fromTeklifId: 101, brutKg: 850, currency: "USD", satisKuru: 41.2345, uretimTarihi: "2026-03-14", partiId: 95,
    faturali: "Faturalı Yurtiçi", faturaBedeli: 600000,
    tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10, // spec 0079 AC-29
    ihracKayitli: true, // spec 0114 AC-49 (veritabanı katmanı tip ve tevkifatla birlikteliği denetlemez; kural motorda)
    kdvIstisnali: true, tesvikBelgeNo: "TB-2026/123", // spec 0164 AC-51 (veritabanı katmanı birlikteliği denetlemez; kural motorda)
    odemePlani: [{ id: 1, vadeTarihi: "2026-08-30", tutar: 100000, odemeId: null }],
    tipSecimleri: { konveyor: "9", bant: "8", filtre_1: "5" },
    city: "İstanbul", ilce: "Kadıköy",
    kaliplar: [{ ad: "Hamburger", olcu: "10", uretimFormGonder: true, uretimFormId: 77 }] },
    // Faturalı → Faturasıza çevrilmiş kayıt: uygulama faturaBedeli'ni "" yapar. Kapat/aç sonrası
    // eski bedel GERİ GELMEMELİ (falsy kalmalı).
    { id: 501, name: "Faturasız Müşteri", model: "AK100_DS", faturali: "Faturasız Yurtiçi", faturaBedeli: "", fabrikaSatisBedeli: 500000 }],
  partTypeDefs: [
    { id: "standart", ad: "Standart", renk: "slate", makinaSecici: false, stokDus: false, raporGoster: false, sistem: true },
    { id: "konveyor", ad: "Konveyör Saç", renk: "blu", makinaSecici: true, stokDus: true, raporGoster: false, sistem: true, rol: "konveyor" },
    { id: "bant", ad: "Bant", renk: "grn", makinaSecici: true, stokDus: true, raporGoster: true, sistem: true, rol: "bant" },
    { id: "filtre_1", ad: "Filtre", renk: "amb", makinaSecici: true, stokDus: true, raporGoster: true, sistem: false },
    // Spec 0115 AC-71: dördüncü bayrak meta JSON'da gidip gelir. Adı göçün tipiyle aynı olduğu için yeniden açılışta göç yalnız
    // bayrağını yazar (Karar 49), liste uzamaz.
    { id: "tip_kalip", ad: "Kalıp Revize", renk: "pur", makinaSecici: false, stokDus: false, raporGoster: false, kalipIsi: true, sistem: false },
  ],
  services: [{ id: 2, faturaTarihi: "2026-07-26" /* spec 0184 */, customerId: 500, type: "Garanti İçi", odendi: false, hesapId: 97, tevkifatli: true, tevkifatPay: 7, tevkifatPayda: 10, // spec 0079 AC-29
    ihracKayitli: true, // spec 0114 Ö-11: servis tablosunda sütun yok, işaret tutunamaz
    atolyeKaliplari: [{ id: 91, ad: "100_ERKEK KALIPLAR REVİZE", olcu: "" }, { id: 92, ad: "HAMBURGER", olcu: "Ø98" }], // spec 0115 AC-67
    kalipFabrikaTeslim: false, kalipKargoFirma: "Aras", kalipKargoTakipNo: "TK-7788", kalipKargoTarih: "2026-07-21", kalipKargoSorumlusu: "Ayşe", // spec 0117 AC-9
    durum: "Yapılıyor", tech: "Ahmet Yılmaz", panoGizli: false,
    fabrikaGirisZamani: "2026-07-20T09:15:00", bakimBaslangicZamani: "2026-07-20T11:30:00", bitisZamani: "2026-07-20T14:45:00",
    islemFirma: "Diğer", islemFirmaAd: "Harici Servis Ltd", islemFirmaYetkili: "Ahmet Yılmaz", islemFirmaTel: "05551234567", islemFirmaAdres: "Organize Sanayi 5. Cadde No:12", islemFirmaUlke: "Türkiye", islemFirmaSehir: "Bursa" },
    { id: 3, customerId: 500, type: "Periyodik Bakım", odendi: true, durum: "Tamamlandı", tech: "Mehmet Demir", panoGizli: true, kalipFabrikaTeslim: true, // spec 0117 AC-39
      // Servise ödeme yöntemi: kredi kartı + taksit komisyonu snapshot (satış tarafıyla aynı alanlar).
      yontem: "Kredi Kartı", taksitSayisi: 3, kartKomisyonu: { taksit: 3, oran: 7.47, toplamKesinti: 1435, blokajGun: 0, hesabaGecis: "2026-07-20", yansitildi: false },
      // Değişen parçalar JSON olarak saklanır (miktar/fiyat dahil); parça ücreti = miktar × fiyat = 18000.
      tahsilatTarihi: "2026-10-05",
      degisenParcalar: [{ partId: "7", ad: "aaaaaa", miktar: 2, fiyat: 9000, disTedarik: false }], parcaUcreti: 18000, parcaCurrency: "TRY", parcaGarantiDisi: true }],
  calisanlar: [{ id: 71, ad: "Ahmet Yılmaz", resmiMaliyet: 39223.13, eldenMaliyet: 15000 }, { id: 72, ad: "Mehmet Demir" }],
  // Gider kaydı (spec 0001): tür (meta JSON), tedarikçi, tekrarlayan tanım (JSON satırlar), kalem (model alt tablosu); standart gider bölümü spec 0082 ile ölü (aşağıda yalnız eski istemci gövdesi).
  giderTurleri: [{ id: 41, ad: "Fabrika kirası", davranis: "kira" }, { id: 42, ad: "Personel", davranis: "personel" }, { id: 43, ad: "Hammadde", davranis: "normal" },
    { id: 44, ad: "SGK", davranis: "sgk" }], // spec 0074 AC-33: SGK davranışı meta JSON'da
  tedarikciler: [{ id: 51, ad: "Demir Bant San.", yetkili: "Serkan", telefon: "0332", eposta: "a@b.c", vergiDairesi: "Selçuk", vergiNo: "123", adres: "OSB", not: "vadeli", deletedAt: "2026-10-01T09:00:00.000Z" }], // spec 0068 R9b: çöpteki tedarikçi
  giderTanimlari: [
    { id: 61, turId: 43, ad: "Sarf", tutar: 12000, kdvOrani: 20, kdvYonu: "dahil", dagitimAy: 12, baslangicAy: "2026-06", bitisAy: null, tedarikciId: 51, odemeYontemi: "Havale",
      atamaTur: "model", modelSatirlari: [{ modelAd: "AK100_DS", birimMaliyet: 600, adet: 20 }], uretilenAylar: ["2026-06", "2026-07"], kapatildi: false, tevkifatli: true, tevkifatPay: 2, tevkifatPayda: 10,
      kisitliGider: true }, // spec 0075 AC-34; spec 0076 AC-32: tanımda oran boş ("ayardaki oran")
    { id: 62, turId: 42, ad: "Murat", calisanId: 72, baslangicAy: "2026-06", bitisAy: "2026-08", uretilenAylar: ["2026-06"], kapatildi: true },
    // Spec 0182 AC-24: faturasız tanım (oran sıfır, yön null).
    { id: 63, turId: 43, ad: "Nakliye", tutar: 800, kdvOrani: 0, kdvYonu: null, baslangicAy: "2026-06", bitisAy: null, uretilenAylar: [], kapatildi: false, faturasiz: true },
  ],
  giderler: [
    { id: 81, tarih: "2026-07-10", turId: 43, aciklama: "Bant 70 adet", tedarikciId: 51, tutar: 140000, kdvOrani: 20, kdvYonu: "dahil", dagitimAy: 12, odemeYontemi: "Çek", sonOdemeTarihi: "2026-08-15", odendi: false, odemeTarihi: null,
      atamaTur: "model", modelSatirlari: [{ modelAd: "AK120_DSC", birimMaliyet: 3000, adet: 30 }, { modelAd: "AK100_DS", birimMaliyet: 1000, adet: 20 }], tanimId: null, donem: null,
      kisitliGider: true, indirilebilirOran: 70, dovizTutar: 3500, kur: 40, paraBirimi: "USD" }, // spec 0076 AC-32; spec 0153 AC-33: döviz kalem
    { id: 82, tarih: "2026-07-01", turId: 41, aciklama: "Kira", tutar: 20000, netTutar: 16000, girisYonu: "net", kdvYonu: "haric", stopajOrani: 20, kdvOrani: 20, odendi: true, odemeTarihi: "2026-07-05", tanimId: 61, donem: "2026-07", atamaTur: "", modelSatirlari: [],
      // Spec 0021: iki ödeme hedefi, stopaj taksitli; kimlikli alt satırlar.
      taksitler: [{ id: 9001, hedef: "ana", sira: 1, vade: "2026-07-05", tutar: 20000, odendi: true, odemeTarihi: "2026-07-05" },
        { id: 9002, hedef: "stopaj", sira: 1, vade: "2026-08-26", tutar: 2000, odendi: true, odemeTarihi: "2026-08-20" },
        { id: 9003, hedef: "stopaj", sira: 2, vade: "2026-09-26", tutar: 2000, odendi: false, odemeTarihi: null }] },
    { id: 83, tarih: "2026-07-01", turId: 42, calisanId: 71, calisanAd: "Ahmet Yılmaz", resmiTutar: 39223.13, eldenTutar: 15000, tutar: null, kdvOrani: 0, odendi: false, atamaTur: "", modelSatirlari: [], deletedAt: "2026-07-20T10:00:00.000Z",
      // Spec 0023: ek ödemeler (aynı türden iki satır), kimliksiz.
      ekOdemeler: [{ tur: "fazlaCalisma", aciklama: "Temmuz yoğunluğu", resmiTutar: 4000, eldenTutar: 1000 }, { tur: "prim", aciklama: "Teslim", resmiTutar: null, eldenTutar: 2500 }, { tur: "prim", aciklama: "", resmiTutar: 700, eldenTutar: null }],
      // Spec 0042: personelin iki ödeme hedefi (resmi = ana, elden); elden vadesi satırda (yeni sütun yok).
      taksitler: [{ id: 9011, hedef: "ana", sira: 1, vade: "2026-07-31", tutar: 43923.13, odendi: false, odemeTarihi: null },
        { id: 9012, hedef: "elden", sira: 1, vade: "2026-07-28", tutar: 18500, odendi: false, odemeTarihi: null }] },
    // Spec 0054 AC-21: ek ödemenin iki ayrı hedefi (ekResmi, ekElden) taksit satırında; yeni sütun yok.
    { id: 85, tarih: "2026-08-01", turId: 42, calisanId: 71, calisanAd: "Ahmet Yılmaz", resmiTutar: 30000, eldenTutar: 20000, tutar: null, kdvOrani: 0, odendi: false, atamaTur: "", modelSatirlari: [],
      ekOdemeler: [{ tur: "prim", aciklama: "Ağustos", resmiTutar: 5000, eldenTutar: 4500 }],
      taksitler: [{ id: 9021, hedef: "ana", sira: 1, vade: "2026-08-31", tutar: 30000, odendi: false, odemeTarihi: null },
        { id: 9022, hedef: "elden", sira: 1, vade: "2026-08-28", tutar: 20000, odendi: false, odemeTarihi: null },
        { id: 9023, hedef: "ekResmi", sira: 1, vade: "2026-08-31", tutar: 5000, odendi: false, odemeTarihi: null },
        { id: 9024, hedef: "ekElden", sira: 1, vade: "2026-08-31", tutar: 4500, odendi: false, odemeTarihi: null }] },
    // Spec 0070 R20 (Q2): SGK ve yol parası sütunları; SGK hedefi satırı vadesiyle (sgkVade sütunu yok).
    { id: 86, tarih: "2026-09-01", turId: 42, calisanId: 71, calisanAd: "Ahmet Yılmaz", resmiTutar: 30000, eldenTutar: null, sgkTutar: 9000.5, yolParasi: 1500, tutar: null, kdvOrani: 0, odendi: false, atamaTur: "", modelSatirlari: [],
      taksitler: [{ id: 9031, hedef: "ana", sira: 1, vade: "2026-09-30", tutar: 31500, odendi: false, odemeTarihi: null },
        { id: 9025, hedef: "sgk", sira: 1, vade: "2026-09-15", tutar: 9000.5, odendi: false, odemeTarihi: null }] },
    // Spec 0182 AC-24, AC-30/2: faturasız kalem; oran sıfır, yön null (okunan gövdede anahtar yok).
    { id: 88, tarih: "2026-09-12", turId: 43, aciklama: "Pazar alımı", tutar: 1000, kdvOrani: 0, kdvYonu: null, odendi: false, atamaTur: "", modelSatirlari: [], faturasiz: true },
    // Spec 0074 AC-33: SGK davranışlı kalem tek tutar, KDV'siz, tedarikçisiz; bugünkü sütunlarla roundtrip eder.
    { id: 87, tarih: "2026-09-30", turId: 44, aciklama: "Eylül SGK", tutar: 9333.25, kdvOrani: 0, kdvYonu: null, tedarikciId: null, odendi: false, atamaTur: "", modelSatirlari: [], sonOdemeTarihi: "2026-10-31" },
    // Spec 0075 AC-34, AC-35: tevkifatlı kalem (üç sütun) ve hedefi "tevkifat" olan taksit satırı.
    { id: 84, tarih: "2026-07-03", turId: 43, aciklama: "Makina nakliye", tutar: 6500, kdvOrani: 20, odendi: false, atamaTur: "makina", makinaTur: "stok", makinaId: 4, modelSatirlari: [],
      tevkifatli: true, tevkifatPay: 2, tevkifatPayda: 10, kisitliGider: true, indirilebilirOran: 0, // spec 0076 AC-39: oran 0 da saklanır
      taksitler: [{ id: 9041, hedef: "ana", sira: 1, vade: "2026-07-31", tutar: 7540, odendi: false, odemeTarihi: null }, { id: 9042, hedef: "tevkifat", sira: 1, vade: "2026-08-26", tutar: 260, odendi: false, odemeTarihi: null }] },
  ],
  // Spec 0024 A: kasa hesapları ve hareketler.
  kasaHesaplari: [{ id: 97, ad: "Ziraat", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: 100000.5, acilisTarihi: "2026-01-01", kapali: false },
    { id: 98, ad: "Kart", tur: "kart", paraBirimi: "TRY", acilisBakiyesi: -2000, acilisTarihi: null, kapali: true },
    { id: 99, ad: "Dolar", tur: "banka", paraBirimi: "USD", acilisBakiyesi: 0, acilisTarihi: "2026-01-01", kapali: false }],
  hesapHareketleri: [{ id: 971, tur: "odeme", tarih: "2026-07-05", tutar: 1234.56, yontem: "Havale", hesapId: 97, karsiHesapId: null, giderId: 81, taksitId: null, tamKapatir: false, kaynak: null, gocKaynak: null, aciklama: "kısmi" },
    { id: 972, tur: "virman", tarih: "2026-07-06", tutar: 500, hesapId: 97, karsiHesapId: 98, aciklama: "" },
    { id: 973, tur: "odeme", tarih: "2026-07-07", tutar: null, giderId: 82, taksitId: 9002, tamKapatir: true, kaynak: "goc", gocKaynak: "taksit:82:9002" },
    { id: 974, tur: "avans", tarih: "2026-07-08", tutar: 3000, calisanId: 55, hesapId: null },
    { id: 975, tur: "mahsup", tarih: "2026-07-09", tutar: 1000, calisanId: 55, giderId: 81, taksitId: null },
    { id: 976, tur: "odeme", tarih: "2026-07-10", tutar: 500, giderId: 81, yontem: "Çek (ciro)", hesapId: null, cekId: 991 },
    // Spec 0151 R1/2, C4/2 (AC-23, AC-24): bakiye düzeltmesi; yön ayrı sütunda, tutar pozitif.
    { id: 979, tur: "duzeltme", tarih: "2026-07-11", tutar: 250.5, yon: "cikan", hesapId: 97, aciklama: "Ekstre" },
    // Spec 0152 R2/2, R10/2, P4 (AC-25, AC-27): döviz ödeme (TL tutar + döviz tutar + kur + para birimi) ve bozdurma (iki bacak).
    { id: 980, tur: "odeme", tarih: "2026-07-12", tutar: 3550, yontem: "Havale", hesapId: 99, giderId: 81, taksitId: null, dovizTutar: 100, kur: 35.5, paraBirimi: "USD" },
    { id: 981, tur: "virman", tarih: "2026-07-13", tutar: 200, hesapId: 99, karsiHesapId: 97, karsiTutar: 7100, kur: 35.5, paraBirimi: "USD", karsiParaBirimi: "TRY" },
    // Spec 0155 C6 (AC-41): tedarikçi avansı ve mahsubu (yeni sütun tedarikciId).
    { id: 982, tur: "avans", tarih: "2026-07-14", tutar: 4000, tedarikciId: 71, hesapId: 97, yontem: "Havale", aciklama: "" },
    { id: 983, tur: "mahsup", tarih: "2026-07-15", tutar: 1500, tedarikciId: 71, giderId: 81, taksitId: null, hesapId: null }],
  // Spec 0058: kasa iş listesinden kapsam dışı bırakılanlar (tahsilat ve hareket girişi).
  kasaKapsamDisi: [{ id: 9581, tur: "tahsilat", kaynak: "servis", kayitId: 4242, zaman: "2026-10-01T10:00:00.000Z" },
    { id: 9582, tur: "hareket", kaynak: null, kayitId: 976, zaman: "2026-10-01T10:05:00.000Z" }],
  // Spec 0040: çek kaydı (yalnız kendi alanları, geçmiş JSON).
  cekler: [{ id: 991, paymentId: 900, no: "123456", banka: "Ziraat", kesideci: "Ali Veli", tur: "resmi", durum: "ciro",
    gecmis: [{ tarih: "2026-07-01", durum: "portfoy", not: "Alındı" }, { tarih: "2026-07-10", durum: "ciro", not: "Ciro: Demir Bant" }] },
    // Spec 0049: bağsız alınan çek (kendi tutar/para birimi/vade/kimden) ve verilen çek (alacaklı, banka hesabı).
    { id: 992, yon: "alinan", paymentId: null, no: "555", banka: "İş", kesideci: "Mehmet", tur: "hamiline", durum: "portfoy", tutar: 12500.5, currency: "TRY",
      vadeTarihi: "2026-11-30", tarih: "2026-09-01", kimden: "Eski müşteri", gecmis: [{ tarih: "2026-09-01", durum: "portfoy", not: "Portföye elle eklendi" }] },
    { id: 993, yon: "verilen", paymentId: null, no: "A-7", banka: "Ziraat", tur: "hamiline", durum: "yazildi", tutar: 3000, currency: "TRY", vadeTarihi: "2026-10-15",
      tarih: "2026-09-02", alacakliTur: "tedarikci", alacakliId: 71, alacakliAd: "Demir Bant", hesapId: 97, aciklama: "Eylül", gecmis: [] }],
  // Spec 0022: üretim partileri (biri kapalı, kapanış anlık görüntüsüyle).
  uretimPartileri: [{ id: 95, ad: "2026-1", baslangicAy: "2026-01", bitisAy: "2026-03", aciklama: "70 makina", kapanmaZamani: "2026-04-01T10:00:00", kapanisOrtaklari: { "2026-01": 100000, "2026-02": 150050 } },
    { id: 96, ad: "Açık", baslangicAy: "2026-08", bitisAy: null, aciklama: "", deletedAt: "2026-10-01T09:00:00.000Z" }], // spec 0068 R9b: çöpteki parti
  standartGiderler: [{ id: 91, grupId: 91, ad: "Kira", tutar: 20000, baslangicAy: "2026-01", bitisAy: "2026-06" }, { id: 92, grupId: 91, ad: "Kira", tutar: 25000, baslangicAy: "2026-07", bitisAy: null }],
  partSales: [{ id: 600, faturaTarihi: "2026-07-27" /* spec 0184 */, customerId: 500, tur: "Kalıp", ad: "Adana", olcu: "55x125", ucret: 100, odendi: false, tevkifatli: true, tevkifatPay: 2, tevkifatPayda: 10, ihracKayitli: true, kdvIstisnali: true, // spec 0079 AC-29, spec 0114 AC-49, spec 0164 AC-51 (numarasız)
    hesapId: 98, teklifId: 101, teklifKalemId: "k-kalip-1", uretimFormGonder: true, uretimFormId: 88,
    satisFirma: "Diğer", satisFirmaAd: "Aracı Firma", satisFirmaYetkili: "Mehmet Demir", satisFirmaTel: "05559876543", satisFirmaUlke: "Türkiye", satisFirmaSehir: "İzmir",
    kargoDurum: "Kargoya Verildi", kargoFirma: "Yurtiçi", kargoTakipNo: "KL-1", kargoTarih: "2026-07-20", kargoSorumlusu: "Ahmet", panoDusmeZamani: "2026-07-25T08:00", panoGizli: true, olusturmaZamani: "2026-07-20T14:35:10", fabrikaTeslim: true, teslimSekli: "fabrika",
    teslimatFarkli: true, teslimatAd: "Şube Deposu", teslimatTel: "02123334455", teslimatAdres: "Sanayi Mah. 5. Sok No:12", teslimatUlke: "Türkiye", teslimatSehir: "İstanbul", teslimatIlce: "Tuzla",
    yontem: "Kredi Kartı", vadeTarihi: "", tahsilEdildi: false,
    taksitSayisi: 3, kartKomisyonu: { taksit: 3, oran: 7.47, toplamKesinti: 7.97, netTutar: 92.03, blokajGun: 0, hesabaGecis: "2026-07-20", yansitildi: false }, tahsilatTarihi: "2026-11-02" }],
  payments: [
    { id: 900, customerId: 500, tarih: "2026-07-22", tutar: 132690.52, currency: "TRY", not: "Kart", yontem: "Kredi Kartı",
      taksitSayisi: 1, kartKomisyonu: { taksit: 1, oran: 3.1, toplamKesinti: 2880, netTutar: 129810, blokajGun: 40, hesabaGecis: "2026-08-31", yansitildi: true, bazTarih: "2026-07-22" }, hesapId: 97 },
    // Spec 0169 C4, AC-47: döviz tahsilatın kuru (dört ondalık) ve kursuz döviz tahsilat (gövdede anahtar yok).
    { id: 901, customerId: 500, tarih: "2027-02-01", tutar: 1500, currency: "USD", not: "", yontem: "Havale", kur: 41.1234 },
    { id: 902, customerId: 500, tarih: "2027-02-02", tutar: 300, currency: "USD", not: "", yontem: "Nakit" },
  ],
  dealers: [{ id: 3, name: "Bayi X", country: "Türkiye", city: "Kocaeli", ilce: "Gebze" }],
  yedekParcaSatislar: [
    { id: 650, dealerId: 3, aliciTipi: "bayi", hesapId: 97, tevkifatli: true, tevkifatPay: 9, tevkifatPayda: 10, // spec 0079 AC-29
      teklifId: 103, teklifKalemId: "k-parca-1", partId: "7", miktar: 5, birimFiyat: 120, currency: "TRY", tarih: "2026-07-15", odendi: false, faturaTipi: "Faturalı Yurtiçi",
      kargoFirma: "Yurtiçi Kargo", kargoTakipNo: "TK123", kargoTarih: "2026-07-16", kargoDurum: "Kargoya Verildi", kargoSorumlusu: "Ahmet Yılmaz", panoDusmeZamani: "2026-07-28T08:00", olusturmaZamani: "2026-07-15T10:20:30", batchId: 777001,
      teslimatFarkli: true, teslimatAd: "Şantiye Deposu", teslimatTel: "03121112233", teslimatAdres: "Başkent OSB 15. Cad No:8", teslimatUlke: "Türkiye", teslimatSehir: "Ankara", teslimatIlce: "Sincan",
      yontem: "Kredi Kartı", taksitSayisi: 6, kartKomisyonu: { taksit: 6, oran: 9.34, toplamKesinti: 60.54, netTutar: 539.46, blokajGun: 0, hesabaGecis: "2026-07-15", yansitildi: false },
      tahsisler: [ { miktar: 2, customerId: 500, serialNo: "S-1", makinaSerbest: "", tarih: "2026-07-20" },
                   { miktar: 1, customerId: null, serialNo: "", makinaSerbest: "Bayi X kendi müşterisi", tarih: "2026-07-21" } ] },
    // Alıcı müşteri (bayiye değil son müşteriye satış) — musteriId dolu, dealerId boş; panoGizli (arşiv) true; fabrika teslim
    { id: 651, faturaTarihi: "2026-07-28" /* spec 0184 */, aliciTipi: "musteri", musteriId: 500, partId: "8", miktar: 3, birimFiyat: 50, currency: "TRY", tarih: "2026-07-18", odendi: true, yontem: "Çek", vadeTarihi: "2026-10-01", tahsilEdildi: true, tahsilatTarihi: "2026-10-03", kargoDurum: "Teslim Edildi", panoGizli: true, fabrikaTeslim: true, tahsisler: [], ihracKayitli: true }, // spec 0114 AC-49
    // Anlaşmasız dış firma alıcı (kayıtlı bayi değil) — bilgiler kayda yazılır
    { id: 652, aliciTipi: "bayi", dealerId: null, disFirma: true, disFirmaAd: "Harici Parça Ltd", disFirmaYetkili: "Veli Kaya", disFirmaTel: "05553334455", disFirmaAdres: "Sanayi Sitesi 3. Blok No:7", disFirmaUlke: "Türkiye", disFirmaSehir: "Ankara", partId: "8", miktar: 2, birimFiyat: 75, currency: "TRY", tarih: "2026-07-19", odendi: false, tahsisler: [], ucretsizMi: true }, // spec 0095 AC-30
  ],
  gorusmeler: [
    { id: 7, customerId: 500, tarih: "2026-07-01", tur: "Telefon", not: "Fiyat bekliyor", takipTarihi: "2026-07-10", tamamlandi: false, kullanici: "kerem" },
    { id: 8, customerId: 500, tarih: "2026-07-02", tur: "Ziyaret", not: "Silinen görüşme", deletedAt: "2026-07-03T10:00:00.000Z" },
  ],
  dosyalar: [
    { id: 20, customerId: 500, refType: "servis", refId: 2, ad: "imzali-form.pdf", dosyaAdi: "k1-imzali-form.pdf", boyut: 12345, tur: "PDF", tarih: "2026-07-05", ekleyen: "kerem" },
    { id: 21, customerId: 500, refType: "makina", refId: null, ad: "sozlesme.pdf", dosyaAdi: "k2-sozlesme.pdf", boyut: 999, tur: "PDF", tarih: "2026-07-06", ekleyen: "kerem", deletedAt: "2026-07-07T10:00:00.000Z" },
    { id: 22, dealerId: 3, ad: "bayi-sozlesmesi.pdf", dosyaAdi: "k3-bayi-sozlesmesi.pdf", boyut: 500, tur: "PDF", tarih: "2026-07-08", ekleyen: "kerem" },
  ],
  stock: [{ id: 4, model: "AK100_DS", serialNo: "S-1" }, { id: 5, model: "AK100_DS", serialNo: "S-2", addedDate: "2026-09-20", note: "Silinen müşteriden geri döndü", uretimTarihi: "2026-02-11", partiId: 95 }], parts: [],
  // Yedek parça stoğu: eski sürümden kalmış NEGATİF satır (miktar -3) okumada/migration'da 0'a çekilmeli.
  partStock: [
    { id: 70, partId: "7", miktar: 12, notlar: "" },
    { id: 71, partId: "8", miktar: -3, notlar: "eski negatif" },
  ],
  // Spec 0065 (AC-18): karşı hareket ayrı tip ama şema aynı; satırlar yeni sütun olmadan saklanır.
  partStockLog: [
    { id: 72, partId: "7", miktar: -3, tip: "servis", referansId: 3, tarih: "2026-09-01", notlar: "" },
    { id: 73, partId: "7", miktar: 3, tip: "servis_iade", referansId: 3, tarih: "2026-09-02", notlar: "Servis kaydı silindi ya da düzenlendi" },
  ],
  notes: [
    { id: 30, content: "Kerem'in notu", updatedAt: "1", olusturan: "kerem" },
    { id: 31, content: "Eski sahipsiz not", updatedAt: "2" },
  ],
  factory: { city: "İstanbul", ilce: "Beşiktaş", name: "Altuntaş Makina", email: "info@altunmak.com", web: "www.altunmak.com", faturaFirmaAdi: "ALTUNMAK MACHINERY LTD.", haritaKonum: { il: "İstanbul", x: 123.4, y: 567.8 } },
  teklifler: [
    { id: 101, type: "teklif", no: "T-1", firma: "Firma", durum: "onaylandi", customerId: 500, satisTamam: true, tur: "makina", satirlar: [] },
    { id: 102, type: "teklif", no: "T-2", firma: "F2", durum: "taslak", satirlar: [] },
    // Spec 0006: bayi alıcı, nihai müşteri ve üretilmiş alt kalem listesi.
    { id: 103, type: "teklif", no: "T-3", firma: "Bayi", durum: "onaylandi", aliciTipi: "bayi", dealerId: 3, nihaiMusteriId: 500, uretilenKalemler: ["k-parca-1", "k-kalip-1"], satirlar: [] },
  ],
  appSettings: { autoBackup: false, teklifTakipGun: 1, tahsilatTakipGun: 14, autoLockMinutes: 5,
    translations: { fatura: { title: "COMMERCIAL INVOICE" } },
    mailTemplates: { teklifProforma: { konu: "Özel Konu {no}", metin: "Özel metin" } },
    calismaSaatleri: { baslangic: "09:00", bitis: "18:30", gunler: [1, 2, 3, 4, 5, 6],
      molalar: [{ baslangic: "12:30", bitis: "13:30" }, { baslangic: "16:00", bitis: "16:15" }] },
    servisAlarm: { acik: true, sesSn: 30, yanipSn: 45 },
    musteriSutunlari: { faturaBedeli: true, fabrikaSatis: false, komisyon: true, extraKalip: true },
    analizGizliModeller: ["AK-100", "AK-160"],
    giderAyarlari: { stopajOrani: 20, yururlukAy: "2026-06", varsayilanResmiMaliyet: 39223.13, hatirlatmaEsikGun: 15, hesapsizBaslangic: "2026-06-01", indirilebilirOran: 88 },
    krediKartiKomisyonlari: { bsmv: 5, satirlar: [{ taksit: 1, oran: 3.1, katkiPayi: 0.5, blokajGun: 40 }, { taksit: 3, oran: 7.47, katkiPayi: 0.5, blokajGun: 0 }] } },
});
blob = dbmod.readBlobFromDb();
check("satisTamam true korunur", blob.teklifler.find(t => t.id === 101)?.satisTamam === true);
check("satisTamam undefined korunur", blob.teklifler.find(t => t.id === 102)?.satisTamam === undefined);
check("factory.web tam turu", blob.factory?.web === "www.altunmak.com");
check("factory.faturaFirmaAdi tam turu", blob.factory?.faturaFirmaAdi === "ALTUNMAK MACHINERY LTD.");
check("spec 0006: teklif aliciTipi/dealerId/nihaiMusteriId/uretilenKalemler tam turu", (() => {
  const t = (blob.teklifler || []).find(x => x.id === 103);
  return t?.aliciTipi === "bayi" && t?.dealerId === 3 && t?.nihaiMusteriId === 500 && JSON.stringify(t?.uretilenKalemler) === JSON.stringify(["k-parca-1", "k-kalip-1"]);
})());
check("spec 0006: eski teklifte uretilenKalemler/dealerId alanı yok (liste yoksa eski davranış)", (() => {
  const t = (blob.teklifler || []).find(x => x.id === 102);
  return t && !("uretilenKalemler" in t) && !("dealerId" in t);
})());
check("spec 0006: yedek parça teklifId/teklifKalemId ve Extra Kalıp teklifKalemId tam turu", (() => {
  const y = (blob.yedekParcaSatislar || []).find(x => x.id === 650);
  const k = (blob.partSales || []).find(x => x.id === 600);
  return y?.teklifId === 103 && y?.teklifKalemId === "k-parca-1" && k?.teklifKalemId === "k-kalip-1";
})());
check("customer.brutKg tam turu", (blob.customers || []).find(c => c.id === 500)?.brutKg === 850);
// Spec 0002 C4: satış kuru (REAL) ve üretim tarihi (TEXT) satış kaydında; geri dönen stok satırının özgün üretim tarihi.
check("spec 0068 AC-20: tedarikçi ve üretim partisi deletedAt tam turu; canlı partide null", (() => {
  const t = (blob.tedarikciler || [])[0], p = (blob.uretimPartileri || []);
  return t?.deletedAt === "2026-10-01T09:00:00.000Z" && p.find(x => x.id === 96)?.deletedAt === "2026-10-01T09:00:00.000Z" && p.find(x => x.id === 95)?.deletedAt == null;
})());
check("spec 0022: üretim partileri tam turu (kapanış anlık görüntüsü JSON, açık partide null)", (() => {
  const p = (blob.uretimPartileri || []);
  const k = p.find(x => x.id === 95), a = p.find(x => x.id === 96);
  return p.length === 2 && k?.ad === "2026-1" && k.baslangicAy === "2026-01" && k.bitisAy === "2026-03" && k.aciklama === "70 makina"
    && k.kapanmaZamani === "2026-04-01T10:00:00" && k.kapanisOrtaklari?.["2026-02"] === 150050 && a?.bitisAy == null && a.kapanisOrtaklari == null;
})());
check("spec 0024: kasa hesapları (kapali boolean) ve hareketler (tamKapatir boolean) tam turu", (() => {
  const h = blob.kasaHesaplari || [], m = blob.hesapHareketleri || [];
  const z = h.find(x => x.id === 97), k = h.find(x => x.id === 98), o = m.find(x => x.id === 971), v = m.find(x => x.id === 972), g = m.find(x => x.id === 973);
  check("spec 0151: bakiye düzeltmesinin yönü tam turu; yönü olmayan harekete `yon` anahtarı yazılmaz (AC-24)", (() => {
    const d = m.find(x => x.id === 979);
    return d?.tur === "duzeltme" && d.yon === "cikan" && d.tutar === 250.5 && d.hesapId === 97 && d.aciklama === "Ekstre"
      && m.filter(x => x.id !== 979).every(x => !("yon" in x));
  })());
  check("spec 0152: döviz ödeme ve bozdurmanın alanları tam turu; döviz olmayan harekete beş alanın hiçbiri yazılmaz (AC-25, AC-26, AC-27)", (() => {
    const o = m.find(x => x.id === 980), b = m.find(x => x.id === 981);
    const alanlar = ["dovizTutar", "kur", "paraBirimi", "karsiTutar", "karsiParaBirimi"];
    return o?.tutar === 3550 && o.dovizTutar === 100 && o.kur === 35.5 && o.paraBirimi === "USD" && !("karsiTutar" in o)
      && b?.tutar === 200 && b.karsiTutar === 7100 && b.kur === 35.5 && b.paraBirimi === "USD" && b.karsiParaBirimi === "TRY" && !("dovizTutar" in b)
      && m.filter(x => x.id !== 980 && x.id !== 981).every(x => alanlar.every(a => !(a in x)));
  })());
  check("spec 0040: çek kaydı (geçmiş JSON) ve ciro hareketinin cekId'si tam turu", (() => {
    const c = (blob.cekler || []).find(x => x.id === 991);
    return c?.paymentId === 900 && c.no === "123456" && c.banka === "Ziraat" && c.kesideci === "Ali Veli" && c.tur === "resmi" && c.durum === "ciro"
      && c.gecmis?.length === 2 && c.gecmis[1].not === "Ciro: Demir Bant" && m.find(x => x.id === 976)?.cekId === 991;
  })());
  check("spec 0049: bağsız alınan ve verilen çekin kendi alanları tam turu; bağlı çekte yeni alan yazılmaz (AC-25)", (() => {
    const c = blob.cekler || [], b = c.find(x => x.id === 992), v = c.find(x => x.id === 993), eski = c.find(x => x.id === 991);
    return b?.yon === "alinan" && b.paymentId == null && b.tutar === 12500.5 && b.currency === "TRY" && b.vadeTarihi === "2026-11-30" && b.tarih === "2026-09-01" && b.kimden === "Eski müşteri"
      && v?.yon === "verilen" && v.durum === "yazildi" && v.alacakliTur === "tedarikci" && v.alacakliId === 71 && v.alacakliAd === "Demir Bant" && v.hesapId === 97 && v.aciklama === "Eylül"
      && !("yon" in eski) && !("tutar" in eski) && !("hesapId" in eski);
  })());
  check("spec 0155: tedarikçi avansı ve mahsubunun tedarikciId'si tam turu; tedarikçisiz harekete anahtar yazılmaz (AC-41)",
    m.find(x => x.id === 982)?.tedarikciId === 71 && m.find(x => x.id === 982)?.tutar === 4000 && m.find(x => x.id === 983)?.tedarikciId === 71
    && m.find(x => x.id === 983)?.giderId === 81 && m.filter(x => x.id !== 982 && x.id !== 983).every(x => !("tedarikciId" in x)));
  check("spec 0024 B: avans ve mahsup çalışan bağıyla tam turu", m.find(x => x.id === 974)?.calisanId === 55 && m.find(x => x.id === 974)?.hesapId == null
    && m.find(x => x.id === 975)?.tur === "mahsup" && m.find(x => x.id === 975)?.giderId === 81 && m.find(x => x.id === 975)?.calisanId === 55);
  return h.length === 3 /* spec 0152 ile: USD hesap (99) eklendi */ && z?.acilisBakiyesi === 100000.5 && z.kapali === false && k?.kapali === true && k.acilisBakiyesi === -2000
    && o?.tutar === 1234.56 && o.hesapId === 97 && o.giderId === 81 && o.tamKapatir === false && o.aciklama === "kısmi"
    && v?.tur === "virman" && v.karsiHesapId === 98 && g?.tamKapatir === true && g.tutar == null && g.gocKaynak === "taksit:82:9002";
})());
check("spec 0022: stock.partiId ve customers.partiId tam turu", (blob.stock || []).find(x => x.id === 5)?.partiId === 95 && (blob.customers || []).find(x => x.id === 500)?.partiId === 95);
check("customer.satisKuru + uretimTarihi tam turu (spec 0002)", (() => {
  const c = (blob.customers || []).find(x => x.id === 500);
  return c?.satisKuru === 41.2345 && c?.uretimTarihi === "2026-03-14" && c?.currency === "USD";
})());
check("kursuz / üretim tarihsiz eski kayıt boş döner (yaklaşık hesaba ve çözüm zincirine düşer)", (() => {
  const c = (blob.customers || []).find(x => x.id === 501);
  return c && c.satisKuru == null && c.uretimTarihi == null;
})());
check("stock.uretimTarihi tam turu (spec 0002 plan M3)", (blob.stock || []).find(s => s.id === 5)?.uretimTarihi === "2026-02-11");
check("customer.fromTeklifId", blob.customers[0]?.fromTeklifId === 101);
check("kalıp uretimFormGonder/Id", blob.customers[0]?.kaliplar[0]?.uretimFormGonder === true && blob.customers[0]?.kaliplar[0]?.uretimFormId === 77);
check("spec 0044 AC-19: servis, Extra Kalıp ve yedek parça tahsilat hesabı (hesapId) roundtrip", blob.services.find(x => x.id === 2)?.hesapId === 97 && blob.partSales.find(x => x.id === 600)?.hesapId === 98 && (blob.yedekParcaSatislar || []).find(x => x.id === 650)?.hesapId === 97);
check("partSale teklifId + uretim alanları", (() => { const ps = blob.partSales.find(p => p.id === 600); return ps?.teklifId === 101 && ps?.uretimFormGonder === true && ps?.uretimFormId === 88; })());
// Anlaşmasız dış firma alanları (servis "İşlemi Yapan Firma"=Diğer, kalıp "Satış Yapan Firma"=Diğer)
check("service islemFirma* (Diğer dış servis) roundtrip", (() => { const s = blob.services.find(x => x.id === 2); return s?.islemFirma === "Diğer" && s?.islemFirmaAd === "Harici Servis Ltd" && s?.islemFirmaYetkili === "Ahmet Yılmaz" && s?.islemFirmaTel === "05551234567" && s?.islemFirmaAdres === "Organize Sanayi 5. Cadde No:12" && s?.islemFirmaUlke === "Türkiye" && s?.islemFirmaSehir === "Bursa"; })());
check("service durum (Servis Panosu) roundtrip", blob.services.find(x => x.id === 2)?.durum === "Yapılıyor");
check("service zaman damgaları (giriş/başlangıç/bitiş) roundtrip", (() => { const s = blob.services.find(x => x.id === 2); return s?.fabrikaGirisZamani === "2026-07-20T09:15:00" && s?.bakimBaslangicZamani === "2026-07-20T11:30:00" && s?.bitisZamani === "2026-07-20T14:45:00"; })());
check("service panoGizli (arşiv) boolean roundtrip", (() => { const a = blob.services.find(x => x.id === 2); const b = blob.services.find(x => x.id === 3); return a?.panoGizli === false && b?.panoGizli === true && b?.durum === "Tamamlandı"; })());
// ── Gider kaydı (spec 0001) ──
check("gider: çalışan resmi/elden maliyeti (meta JSON) roundtrip", (() => { const a = (blob.calisanlar || []).find(c => c.id === 71); return a?.resmiMaliyet === 39223.13 && a?.eldenMaliyet === 15000; })());
check("gider: giderAyarlari (appSettings JSON) roundtrip", (() => { const g = blob.appSettings?.giderAyarlari; return g?.stopajOrani === 20 && g?.yururlukAy === "2026-06" && g?.varsayilanResmiMaliyet === 39223.13; })());
// Spec 0002 C4-3 ve 0003 C1: yeni alanlar yeni sütun açmadan giderAyarlari JSON'unda taşınır.
check("spec 0051 AC-29: giderAyarlari.hesapsizBaslangic roundtrip (yeni sütun yok)", blob.appSettings?.giderAyarlari?.hesapsizBaslangic === "2026-06-01");
check("giderAyarlari.hatirlatmaEsikGun roundtrip (spec 0003; spec 0082 ile ortak gider kaynağı örneği kalktı)", blob.appSettings?.giderAyarlari?.hatirlatmaEsikGun === 15);
check("gider: türler (meta JSON, davranış) roundtrip", (blob.giderTurleri || []).length === 4 && blob.giderTurleri.find(t => t.id === 41)?.davranis === "kira");
check("gider: tedarikçi tüm alanlar roundtrip", (() => { const t = (blob.tedarikciler || [])[0]; return t?.id === 51 && t.ad === "Demir Bant San." && t.yetkili === "Serkan" && t.telefon === "0332" && t.eposta === "a@b.c" && t.vergiDairesi === "Selçuk" && t.vergiNo === "123" && t.adres === "OSB" && t.not === "vadeli"; })());
check("gider: kalem alanları + odendi boolean roundtrip", (() => { const k = (blob.giderler || []).find(x => x.id === 81); const kira = (blob.giderler || []).find(x => x.id === 82); return k?.odendi === false && k.tutar === 140000 && k.odemeYontemi === "Çek" && k.sonOdemeTarihi === "2026-08-15" && k.tedarikciId === 51 && k.atamaTur === "model" && kira?.odendi === true && kira.girisYonu === "net" && kira.netTutar === 16000 && kira.stopajOrani === 20 && kira.tanimId === 61 && kira.donem === "2026-07"; })());
check("gider: model alt satırları sırasıyla roundtrip ve id taşımıyor", (() => { const m = (blob.giderler || []).find(x => x.id === 81)?.modelSatirlari || []; return m.length === 2 && m[0].modelAd === "AK120_DSC" && m[0].birimMaliyet === 3000 && m[0].adet === 30 && m[1].modelAd === "AK100_DS" && m.every(x => x.id === undefined); })());
check("spec 0042 AC-25 / AC-27: personelin elden hedef satırı (hedef, vade) roundtrip; kira satırları bozulmadı", (() => { const t = (blob.giderler || []).find(x => x.id === 83)?.taksitler || []; return t.length === 2 && t.map(x => x.hedef).join() === "ana,elden" && t[1].id === 9012 && t[1].vade === "2026-07-28" && t[1].tutar === 18500; })());
check("spec 0021: gider ödeme satırları kimlik, hedef, sıra, vade, tutar ve durumlarıyla roundtrip (C8)", (() => { const t = (blob.giderler || []).find(x => x.id === 82)?.taksitler || []; return t.length === 3 && t.map(x => x.id).join() === "9001,9002,9003" && t[1].hedef === "stopaj" && t[1].sira === 1 && t[1].vade === "2026-08-26" && t[1].tutar === 2000 && t[1].odendi === true && t[1].odemeTarihi === "2026-08-20" && t[2].odendi === false && t[2].odemeTarihi === null; })());
check("spec 0021: satırsız gider kalemi boş taksit dizisi döner", ((blob.giderler || []).find(x => x.id === 81)?.taksitler || null)?.length === 0);
check("spec 0054 AC-21: dört hedefli personel satırları (ana, elden, ekResmi, ekElden) kimlik, vade ve tutarla roundtrip", (() => { const t = (blob.giderler || []).find(x => x.id === 85)?.taksitler || []; return t.map(x => x.hedef).join() === "ana,elden,ekResmi,ekElden" && t.map(x => x.id).join() === "9021,9022,9023,9024" && t[2].tutar === 5000 && t[3].tutar === 4500 && t[3].vade === "2026-08-31"; })());
check("spec 0023: ek ödeme satırları sırasıyla, alanlarıyla ve kimliksiz roundtrip (AC-13, C7)", (() => { const e = (blob.giderler || []).find(x => x.id === 83)?.ekOdemeler || []; return e.length === 3 && e[0].tur === "fazlaCalisma" && e[0].aciklama === "Temmuz yoğunluğu" && e[0].resmiTutar === 4000 && e[0].eldenTutar === 1000 && e[1].resmiTutar == null && e[1].eldenTutar === 2500 && e[2].tur === "prim" && e.every(x => x.id === undefined); })());
check("spec 0023: ek ödemesiz kalem boş dizi döner", ((blob.giderler || []).find(x => x.id === 81)?.ekOdemeler || null)?.length === 0);
check("gider: satırsız kalem boş dizi döner", ((blob.giderler || []).find(x => x.id === 82)?.modelSatirlari || null)?.length === 0);
check("gider: personel resmi/elden + soft-delete roundtrip", (() => { const p = (blob.giderler || []).find(x => x.id === 83); return p?.resmiTutar === 39223.13 && p.eldenTutar === 15000 && p.calisanAd === "Ahmet Yılmaz" && p.deletedAt === "2026-07-20T10:00:00.000Z"; })());
check("spec 0074 AC-33: SGK türü (davranış sgk) ve SGK kalemi roundtrip eder; kalemde sgkTutar/kdvYonu yazılmaz", (() => {
  const t = (blob.giderTurleri || []).find(x => x.id === 44), k = (blob.giderler || []).find(x => x.id === 87);
  return t?.davranis === "sgk" && k?.turId === 44 && k.tutar === 9333.25 && k.kdvOrani === 0 && k.tedarikciId == null && k.sonOdemeTarihi === "2026-10-31" && !("sgkTutar" in k) && !("kdvYonu" in k);
})());
// Spec 0079 AC-29: satış tarafının üç tevkifat alanı dört tabloda roundtrip eder; kapalı kayıtta alan blob'a yazılmaz, bu
// müşteri bölümünde de geçerlidir (okuma destructuring'e geçti, R33/1).
check("spec 0079 AC-29: tevkifat üç alanı customers/services/part_sales/yedek_parca_satis'ta roundtrip eder; kapalı kayıtta alan yok (müşteri dahil)", (() => {
  const T = ["tevkifatli", "tevkifatPay", "tevkifatPayda"];
  const ac = (x, pay) => x?.tevkifatli === true && x.tevkifatPay === pay && x.tevkifatPayda === 10;
  const yok = (x) => !!x && T.every(a => !(a in x));
  const c = (blob.customers || []).find(x => x.id === 500), c2 = (blob.customers || []).find(x => x.id === 501);
  const sv = (blob.services || []).find(x => x.id === 2), ps = (blob.partSales || []).find(x => x.id === 600);
  const yp = (blob.yedekParcaSatislar || []).find(x => x.id === 650), yp2 = (blob.yedekParcaSatislar || []).find(x => x.id === 651);
  return ac(c, 5) && ac(sv, 7) && ac(ps, 2) && ac(yp, 9) && yok(c2) && yok(yp2);
})());
check("spec 0075 AC-34, AC-35: tevkifat üç alanı iki tabloda roundtrip eder; 'tevkifat' hedefli satır vadesiyle korunur; kapalı kalem ve tanımda alan yazılmaz", (() => {
  const k = (blob.giderler || []).find(x => x.id === 84), e = (blob.giderler || []).find(x => x.id === 83);
  const t = (blob.giderTanimlari || []).find(x => x.id === 61), t2 = (blob.giderTanimlari || []).find(x => x.id === 62);
  const tv = (k?.taksitler || []).find(x => x.hedef === "tevkifat");
  return k?.tevkifatli === true && k.tevkifatPay === 2 && k.tevkifatPayda === 10 && tv?.id === 9042 && tv.vade === "2026-08-26" && tv.tutar === 260
    && t?.tevkifatli === true && t.tevkifatPay === 2 && t.tevkifatPayda === 10
    && ["tevkifatli", "tevkifatPay", "tevkifatPayda"].every(a => !(a in e) && !(a in t2));
})());
check("spec 0076 AC-32: kısıtlama iki alanı iki tabloda roundtrip eder (oran 0 dahil; tanımda boş oran yazılmaz); kapalı kalem ve tanımda alan yazılmaz", (() => {
  const k = (blob.giderler || []).find(x => x.id === 81), k0 = (blob.giderler || []).find(x => x.id === 84), e = (blob.giderler || []).find(x => x.id === 83);
  const t = (blob.giderTanimlari || []).find(x => x.id === 61), t2 = (blob.giderTanimlari || []).find(x => x.id === 62);
  return k?.kisitliGider === true && k.indirilebilirOran === 70 && k0?.kisitliGider === true && k0.indirilebilirOran === 0
    && t?.kisitliGider === true && !("indirilebilirOran" in t)
    && ["kisitliGider", "indirilebilirOran"].every(a => !(a in e) && !(a in t2));
})());
check("spec 0153 AC-33: döviz kalemin üç alanı (dovizTutar, kur, paraBirimi) giderler tablosunda roundtrip eder; TL kaleme hiçbiri yazılmaz", (() => {
  const d = (blob.giderler || []).find(x => x.id === 81), e = (blob.giderler || []).find(x => x.id === 83);
  return d?.dovizTutar === 3500 && d.kur === 40 && d.paraBirimi === "USD" && d.tutar === 140000
    && ["dovizTutar", "kur", "paraBirimi"].every(a => !(a in e));
})());
check("spec 0076 AC-33: giderAyarlari.indirilebilirOran roundtrip (yeni sütun yok)", blob.appSettings?.giderAyarlari?.indirilebilirOran === 88);
check("gider: makina ataması roundtrip", (() => { const k = (blob.giderler || []).find(x => x.id === 84); return k?.atamaTur === "makina" && k.makinaTur === "stok" && k.makinaId === 4; })());
check("spec 0070 AC-5: sgkTutar ve yolParasi roundtrip eder, SGK satırı (hedef sgk) vadesiyle korunur; alanı olmayan kalemde alan yazılmaz", (() => {
  const k = (blob.giderler || []).find(x => x.id === 86), e = (blob.giderler || []).find(x => x.id === 83);
  const sgk = (k?.taksitler || []).find(x => x.hedef === "sgk");
  return k?.sgkTutar === 9000.5 && k.yolParasi === 1500 && sgk?.id === 9025 && sgk.vade === "2026-09-15" && sgk.tutar === 9000.5 && e && !("sgkTutar" in e) && !("yolParasi" in e);
})());
check("spec 0072 AC-23: dagitimAy iki tabloda roundtrip eder; alanı olmayan kalemde blob'a yazılmaz (R19)", (() => {
  const k = (blob.giderler || []).find(x => x.id === 81), kira = (blob.giderler || []).find(x => x.id === 82), t = (blob.giderTanimlari || []).find(x => x.id === 61);
  return k?.dagitimAy === 12 && t?.dagitimAy === 12 && kira && !("dagitimAy" in kira);
})());
check("spec 0071 AC-16: kdvYonu iki tabloda roundtrip eder, kira girisYonu ile yan yana durur; boş alan blob'a yazılmaz (R27)", (() => {
  const k = (blob.giderler || []).find(x => x.id === 81), kira = (blob.giderler || []).find(x => x.id === 82);
  const t = (blob.giderTanimlari || []).find(x => x.id === 61), p = (blob.giderTanimlari || []).find(x => x.id === 62);
  return k?.kdvYonu === "dahil" && kira?.kdvYonu === "haric" && kira.girisYonu === "net" && t?.kdvYonu === "dahil" && p && !("kdvYonu" in p);
})());
check("gider: tanım modelSatirlari/uretilenAylar (JSON) + kapatildi roundtrip", (() => { const t = (blob.giderTanimlari || []).find(x => x.id === 61); const k = (blob.giderTanimlari || []).find(x => x.id === 62); return t?.modelSatirlari?.[0]?.adet === 20 && t.uretilenAylar.join(",") === "2026-06,2026-07" && t.tedarikciId === 51 && t.kapatildi === false && k?.kapatildi === true && k.bitisAy === "2026-08"; })());
// Spec 0082 R6 (AC-16, AC-19): gövdede standart gider bölümü gelse bile (yukarıdaki veri eski istemciyi taklit eder) okunmaz ve yazılmaz.
check("spec 0082: okunan veride standart gider bölümü anahtarı yok", !("standartGiderler" in blob));
check("firma çalışanları (calisanlar meta) roundtrip", (() => { const a = (blob.calisanlar || []).find(c => c.id === 71); const b = (blob.calisanlar || []).find(c => c.id === 72); return a?.ad === "Ahmet Yılmaz" && b?.ad === "Mehmet Demir" && blob.calisanlar.length === 2; })());
check("partSale satisFirma* (Diğer aracı firma) roundtrip", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.satisFirma === "Diğer" && p?.satisFirmaAd === "Aracı Firma" && p?.satisFirmaYetkili === "Mehmet Demir" && p?.satisFirmaTel === "05559876543" && p?.satisFirmaUlke === "Türkiye" && p?.satisFirmaSehir === "İzmir"; })());
check("partSale kargo alanları (Extra Kalıp panosu) roundtrip; panoGizli boolean", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.kargoDurum === "Kargoya Verildi" && p?.kargoFirma === "Yurtiçi" && p?.kargoTakipNo === "KL-1" && p?.kargoTarih === "2026-07-20" && p?.kargoSorumlusu === "Ahmet" && p?.panoDusmeZamani === "2026-07-25T08:00" && p?.panoGizli === true; })());
check("partSale fabrikaTeslim (Extra Kalıp fabrika teslim, boolean) roundtrip", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.fabrikaTeslim === true; })());
check("partSale teslimSekli (açık teslim şekli işareti) roundtrip", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.teslimSekli === "fabrika"; })());
check("spec 0065 AC-18: karşı hareket (servis_iade) şema değişmeden roundtrip", (() => { const l = blob.partStockLog || []; const a = l.find(x => x.id === 72); const b = l.find(x => x.id === 73); return a?.tip === "servis" && a.miktar === -3 && b?.tip === "servis_iade" && b.miktar === 3 && b.referansId === 3 && b.notlar === "Servis kaydı silindi ya da düzenlendi"; })());
check("partStock negatif satır 0'a çekilir (stok eksiye düşmez); pozitif satır korunur", (() => { const neg = (blob.partStock || []).find(x => x.id === 71); const pos = (blob.partStock || []).find(x => x.id === 70); return neg?.miktar === 0 && pos?.miktar === 12; })());
check("Faturalı müşteride faturaBedeli persist; Faturasıza çevrilende temizlenmiş bedel geri gelmez (falsy)", (() => { const fatura = blob.customers.find(c => c.id === 500); const faturasiz = blob.customers.find(c => c.id === 501); return Number(fatura?.faturaBedeli) === 600000 && !faturasiz?.faturaBedeli && Number(faturasiz?.fabrikaSatisBedeli) === 500000; })());
check("servis degisenParcalar (miktar/fiyat) + parcaUcreti (miktar×fiyat) roundtrip", (() => { const sv = (blob.services || []).find(x => x.id === 3); const p = sv?.degisenParcalar?.[0]; return p?.miktar === 2 && Number(p?.fiyat) === 9000 && p?.partId === "7" && p?.disTedarik === false && sv?.parcaUcreti === 18000 && sv?.parcaCurrency === "TRY"; })());
check("servis ödeme yöntemi + kredi kartı taksit/komisyon snapshot roundtrip", (() => { const sv = (blob.services || []).find(x => x.id === 3); return sv?.yontem === "Kredi Kartı" && sv?.taksitSayisi === 3 && sv?.kartKomisyonu?.oran === 7.47 && sv?.kartKomisyonu?.toplamKesinti === 1435 && sv?.kartKomisyonu?.yansitildi === false; })());
check("partSale farklı teslimat adresi (Extra Kalıp) roundtrip; teslimatFarkli boolean", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.teslimatFarkli === true && p?.teslimatAd === "Şube Deposu" && p?.teslimatTel === "02123334455" && p?.teslimatAdres === "Sanayi Mah. 5. Sok No:12" && p?.teslimatUlke === "Türkiye" && p?.teslimatSehir === "İstanbul" && p?.teslimatIlce === "Tuzla"; })());
check("partSale ödeme yöntemi (Extra Kalıp) roundtrip", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.yontem === "Kredi Kartı" && p?.tahsilEdildi === false; })());
check("partSale kredi kartı taksit + komisyon snapshot (JSON) roundtrip", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.taksitSayisi === 3 && p?.kartKomisyonu?.oran === 7.47 && p?.kartKomisyonu?.toplamKesinti === 7.97 && p?.kartKomisyonu?.yansitildi === false; })());
check("spec 0058 AC-14: kapsam dışı girişleri (tahsilat ve hareket) alanlarıyla tam turu", (() => {
  const k = blob.kasaKapsamDisi || [];
  const t = k.find(x => x.id === 9581), h = k.find(x => x.id === 9582);
  return k.length === 2 && t?.tur === "tahsilat" && t.kaynak === "servis" && t.kayitId === 4242 && t.zaman === "2026-10-01T10:00:00.000Z"
    && h?.tur === "hareket" && h.kaynak == null && h.kayitId === 976;
})());
check("spec 0169 AC-47: tahsilatın kuru tam turu (1 birim = X TL)", (blob.payments || []).find(x => x.id === 901)?.kur === 41.1234);
check("spec 0169 AC-8 / C4: kursuz tahsilatın gövdesinde kur anahtarı yok", (() => { const p = (blob.payments || []).find(x => x.id === 902); return !!p && !("kur" in p); })());
check("spec 0169 C4: kursuz eski tahsilatta da kur anahtarı yok", !("kur" in ((blob.payments || []).find(x => x.id === 900) || { kur: 1 })));
check("spec 0024 R6: tahsilatın hesapId'si tam turu", (blob.payments || []).find(x => x.id === 900)?.hesapId === 97);
check("payment kredi kartı taksit + komisyon snapshot (blokaj, yansitildi, bazTarih) roundtrip", (() => { const p = (blob.payments || []).find(x => x.id === 900); return p?.taksitSayisi === 1 && p?.kartKomisyonu?.blokajGun === 40 && p?.kartKomisyonu?.hesabaGecis === "2026-08-31" && p?.kartKomisyonu?.yansitildi === true && p?.kartKomisyonu?.bazTarih === "2026-07-22"; })());
check("yedek parça satışı kredi kartı taksit + komisyon snapshot roundtrip", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 650); return s?.taksitSayisi === 6 && s?.kartKomisyonu?.oran === 9.34 && s?.kartKomisyonu?.toplamKesinti === 60.54; })());
check("appSettings krediKartiKomisyonlari (JSON) roundtrip", (() => { const a = blob.appSettings?.krediKartiKomisyonlari; return a?.bsmv === 5 && Array.isArray(a?.satirlar) && a.satirlar.length === 2 && a.satirlar[1]?.taksit === 3 && a.satirlar[1]?.oran === 7.47; })());
check("yedek parça ödeme yöntemi + çek tahsil (boolean) roundtrip", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 651); return s?.yontem === "Çek" && s?.vadeTarihi === "2026-10-01" && s?.tahsilEdildi === true; })());
check("tahsilatTarihi roundtrip (servis/kalıp/yedek parça)", (() => {
  const sv = (blob.services || []).find(x => x.id === 3);
  const p = (blob.partSales || []).find(x => x.id === 600);
  const yp = (blob.yedekParcaSatislar || []).find(x => x.id === 651);
  return sv?.tahsilatTarihi === "2026-10-05" && p?.tahsilatTarihi === "2026-11-02" && yp?.tahsilatTarihi === "2026-10-03";
})());
// Spec 0131 C5, C10: kapalı değer (null) dize olarak dönmez; yeni sütun yok, alan 0044'ten beri üç tabloda.
check("spec 0131: günü olmayan tahsilatta tahsilatTarihi boş döner (\"null\" dizesi değil)", (() => {
  const hepsi = [...(blob.services || []), ...(blob.partSales || []), ...(blob.yedekParcaSatislar || [])];
  return hepsi.some(x => !x.tahsilatTarihi) && hepsi.every(x => x.tahsilatTarihi !== "null" && x.tahsilatTarihi !== "");
})());
check("partSale olusturmaZamani roundtrip (pano sıralaması: en son eklenen üstte)", (() => { const p = blob.partSales.find(x => x.id === 600); return p?.olusturmaZamani === "2026-07-20T14:35:10"; })());
check("yedek parça satışı roundtrip (parent alanları + kargo)", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 650); return s?.dealerId === 3 && String(s?.partId) === "7" && s?.miktar === 5 && s?.birimFiyat === 120 && s?.odendi === false && s?.kargoTakipNo === "TK123" && s?.kargoDurum === "Kargoya Verildi" && (blob.yedekParcaSatislar || []).length === 3; })());
check("yedek parça tahsisleri (child tablo) roundtrip", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 650); const t = s?.tahsisler || []; return t.length === 2 && t[0].miktar === 2 && t[0].customerId === 500 && t[0].serialNo === "S-1" && t[1].customerId == null && t[1].makinaSerbest === "Bayi X kendi müşterisi"; })());
check("yedek parça satışı tahsissiz kayıt (boş tahsisler) roundtrip", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 651); return s?.miktar === 3 && s?.odendi === true && (s?.tahsisler || []).length === 0; })());
check("yedek parça satışı panoGizli (arşiv, boolean) roundtrip", (() => { const arsivli = (blob.yedekParcaSatislar || []).find(x => x.id === 651); const acik = (blob.yedekParcaSatislar || []).find(x => x.id === 650); return arsivli?.panoGizli === true && acik?.panoGizli === false; })());
check("yedek parça satışı alıcı tipi (bayi/müşteri) roundtrip", (() => { const bayi = (blob.yedekParcaSatislar || []).find(x => x.id === 650); const mus = (blob.yedekParcaSatislar || []).find(x => x.id === 651); return bayi?.aliciTipi === "bayi" && bayi?.dealerId === 3 && mus?.aliciTipi === "musteri" && mus?.musteriId === 500 && mus?.dealerId == null; })());
check("yedek parça satışı kargo sorumlusu + panoya düşme zamanı roundtrip", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 650); return s?.kargoSorumlusu === "Ahmet Yılmaz" && s?.panoDusmeZamani === "2026-07-28T08:00"; })());
check("yedek parça satışı oluşturma zamanı roundtrip (pano sıralaması)", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 650); return s?.olusturmaZamani === "2026-07-15T10:20:30"; })());
check("yedek parça satışı batchId roundtrip (toplu satış gruplaması)", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 650); return s?.batchId === 777001; })());
check("yedek parça satışı fabrikaTeslim (boolean) roundtrip", (() => { const mus = (blob.yedekParcaSatislar || []).find(x => x.id === 651); const bayi = (blob.yedekParcaSatislar || []).find(x => x.id === 650); return mus?.fabrikaTeslim === true && bayi?.fabrikaTeslim === false; })());
// Spec 0095 AC-30, AC-33, AC-44: garanti içi ücretsiz işareti `tevkifatOku` emsaliyle okunur: işaretli kayıtta true ve saklı
// birim fiyat (R12) korunur; işaretsiz kayıtta anahtar HİÇ yok (false da değil, `panoGizli`/`fabrikaTeslim` testlerinin tersine).
check("spec 0095 AC-30: ücretsiz işareti roundtrip; işaretsiz kayıtta alan gövdede yok", (() => {
  const u = (blob.yedekParcaSatislar || []).find(x => x.id === 652), a = (blob.yedekParcaSatislar || []).find(x => x.id === 650), b = (blob.yedekParcaSatislar || []).find(x => x.id === 651);
  return u?.ucretsizMi === true && u.birimFiyat === 75 && a && b && !("ucretsizMi" in a) && !("ucretsizMi" in b);
})());
check("spec 0095 AC-33: alanı bilmeyen (güncellenmemiş) istemcinin geri gönderdiği gövde bölümü değişmiş göstermez", (() => {
  const { degisenBolumler, stableStringify } = require(path.join(root, "electron", "serverAuth.cjs"));
  const eskiIstemci = JSON.parse(JSON.stringify(blob));
  eskiIstemci.yedekParcaSatislar.forEach(s => { if (s.ucretsizMi !== true) delete s.ucretsizMi; });
  return !degisenBolumler(blob, eskiIstemci).includes("yedekParcaSatislar")
    && stableStringify(blob.yedekParcaSatislar.filter(s => s.id !== 652)) === stableStringify(eskiIstemci.yedekParcaSatislar.filter(s => s.id !== 652));
})());
// Spec 0115 AC-67, AC-27, C11: servisin atölye kalıp listesi JSON sütununda gidip gelir; boş/kapalı kayıtta anahtar HİÇ yok
// (boş dizi de değil); alanı bilmeyen istemcinin gövdesi bölümü değişmiş göstermez.
check("spec 0115 AC-67 / AC-27: atolyeKaliplari services'te roundtrip; listesiz serviste anahtar yok", (() => {
  const s2 = (blob.services || []).find(x => x.id === 2), s3 = (blob.services || []).find(x => x.id === 3);
  const { degisenBolumler } = require(path.join(root, "electron", "serverAuth.cjs"));
  const eskiIstemci = JSON.parse(JSON.stringify(blob));
  return JSON.stringify(s2?.atolyeKaliplari) === JSON.stringify([{ id: 91, ad: "100_ERKEK KALIPLAR REVİZE", olcu: "" }, { id: 92, ad: "HAMBURGER", olcu: "Ø98" }])
    && !!s3 && !("atolyeKaliplari" in s3) && !degisenBolumler(blob, eskiIstemci).includes("services");
})());
check("spec 0115 AC-27: boş liste NULL yazılır (sütunda değer yok)", (() => {
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const r = c.prepare(`SELECT id, atolyeKaliplari FROM services ORDER BY id`).all();
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  return r.find(x => x.id === 3)?.atolyeKaliplari === null && typeof r.find(x => x.id === 2)?.atolyeKaliplari === "string";
})());
// Spec 0117 AC-9, AC-11, AC-39, C3: kalıbın dönüşü beş sütunda gidip gelir. Teslim şekli yalnız true iken 1 (Kargo ve yok NULL);
// boş değer gövdeye girmez (false da değil); alanı bilmeyen istemcinin gövdesi bölümü değişmiş göstermez.
check("spec 0117 AC-9 / AC-11 / AC-39: sevk alanları roundtrip; false ve boş değer gövdede yok", (() => {
  const s2 = (blob.services || []).find(x => x.id === 2), s3 = (blob.services || []).find(x => x.id === 3);
  const alanlar = ["kalipFabrikaTeslim", "kalipKargoFirma", "kalipKargoTakipNo", "kalipKargoTarih", "kalipKargoSorumlusu"];
  const others = (blob.services || []).filter(x => x.id !== 2 && x.id !== 3);
  return s2?.kalipKargoFirma === "Aras" && s2?.kalipKargoTakipNo === "TK-7788" && s2?.kalipKargoTarih === "2026-07-21" && s2?.kalipKargoSorumlusu === "Ayşe"
    && !("kalipFabrikaTeslim" in s2) && s3?.kalipFabrikaTeslim === true && alanlar.slice(1).every(a => !(a in s3))
    && others.every(x => alanlar.every(a => !(a in x)));
})());
check("spec 0117 AC-39: teslim şekli sütunu Fabrika Teslim'de 1, Kargo'da NULL", (() => {
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const r = c.prepare(`SELECT id, kalipFabrikaTeslim, kalipKargoFirma FROM services ORDER BY id`).all();
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  return r.find(x => x.id === 3)?.kalipFabrikaTeslim === 1 && r.find(x => x.id === 2)?.kalipFabrikaTeslim === null && r.find(x => x.id === 3)?.kalipKargoFirma === null;
})());
// Spec 0182 AC-24, AC-30/2 (R21, R21/2): faturasız bayrağı iki tabloda roundtrip eder; kapalı değer sütuna NULL, okunan gövdede
// anahtar hiç yok; faturasız kalemin kdvYonu (null) gövdeye girmez.
check("spec 0182 AC-24 / AC-30/2: faturasiz iki tabloda roundtrip; kapalıda gövdede yok; sütun kapalıda NULL", (() => {
  const g = (blob.giderler || []).find(x => x.id === 88), t = (blob.giderTanimlari || []).find(x => x.id === 63);
  const kapali = [(blob.giderler || []).find(x => x.id === 84), (blob.giderTanimlari || []).find(x => x.id === 61)];
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const rg = c.prepare(`SELECT id, faturasiz FROM giderler ORDER BY id`).all(), rt = c.prepare(`SELECT id, faturasiz FROM gider_tanimlari ORDER BY id`).all();
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  return g?.faturasiz === true && g.kdvOrani === 0 && !("kdvYonu" in g) && t?.faturasiz === true && t.kdvOrani === 0
    && kapali.every(x => !!x && !("faturasiz" in x))
    && rg.find(x => x.id === 88)?.faturasiz === 1 && rg.find(x => x.id === 84)?.faturasiz === null
    && rt.find(x => x.id === 63)?.faturasiz === 1 && rt.find(x => x.id === 61)?.faturasiz === null;
})());
// Spec 0184 AC-26 (R1, R1/2): fatura tarihi dört tabloda roundtrip eder; boş değer gövdede yok (null da değil); sütun boşta NULL.
check("spec 0184 AC-26: faturaTarihi customers/services/part_sales/yedek_parca_satis'ta roundtrip; boşta gövdede yok; sütun NULL", (() => {
  const b = (k, id) => (blob[k] || []).find(x => x.id === id);
  const dolu = [[b("customers", 500), "2026-07-25"], [b("services", 2), "2026-07-26"], [b("partSales", 600), "2026-07-27"], [b("yedekParcaSatislar", 651), "2026-07-28"]];
  const bos = [b("customers", 501), b("services", 3), b("yedekParcaSatislar", 650)];
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const ham = (t, id) => c.prepare(`SELECT faturaTarihi FROM ${t} WHERE id = ?`).get(id)?.faturaTarihi;
  const sutun = [ham("customers", 501), ham("services", 3), ham("yedek_parca_satis", 650)];
  const doluHam = ham("customers", 500);
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  return dolu.every(([x, v]) => x?.faturaTarihi === v) && bos.every(x => !!x && !("faturaTarihi" in x)) && sutun.every(v => v === null) && doluHam === "2026-07-25";
})());
// Spec 0114 AC-49, AC-50, C5: ihraç kayıtlı işaret üç tabloda roundtrip eder; kapalı kayıtta anahtar HİÇ yok (false da değil);
// servis kaydında sütun olmadığı için işaret tutunamaz (plan Ö-11); alanı bilmeyen istemcinin gövdesi bölümü değişmiş göstermez.
check("spec 0114 AC-49 / AC-50: ihracKayitli customers/part_sales/yedek_parca_satis'ta roundtrip; kapalıda alan yok; serviste yok", (() => {
  const b = (k, id) => (blob[k] || []).find(x => x.id === id);
  const var_ = [b("customers", 500), b("partSales", 600), b("yedekParcaSatislar", 651)].every(x => x?.ihracKayitli === true);
  const yok = [b("customers", 501), b("yedekParcaSatislar", 650), b("services", 2)].every(x => !!x && !("ihracKayitli" in x));
  const { degisenBolumler } = require(path.join(root, "electron", "serverAuth.cjs"));
  const eskiIstemci = JSON.parse(JSON.stringify(blob));
  for (const k of ["customers", "partSales", "yedekParcaSatislar"]) eskiIstemci[k].forEach(x => { if (x.ihracKayitli !== true) delete x.ihracKayitli; });
  return var_ && yok && !degisenBolumler(blob, eskiIstemci).some(k => ["customers", "partSales", "yedekParcaSatislar"].includes(k));
})());
// Spec 0164 AC-51, AC-52, C5: işaret ve belge numarası iki tabloda roundtrip eder; numarasız kayıtta numara anahtarı, kapalı
// kayıtta iki anahtar da HİÇ yok; alanı bilmeyen istemcinin gövdesi bölümü değişmiş göstermez.
check("spec 0164 AC-51 / AC-52: kdvIstisnali ve tesvikBelgeNo customers/part_sales'ta roundtrip; kapalıda alan yok", (() => {
  const b = (k, id) => (blob[k] || []).find(x => x.id === id);
  const m = b("customers", 500), k = b("partSales", 600);
  const var_ = m?.kdvIstisnali === true && m.tesvikBelgeNo === "TB-2026/123" && k?.kdvIstisnali === true && !("tesvikBelgeNo" in k);
  const yok = [b("customers", 501), b("yedekParcaSatislar", 651), b("services", 2)].every(x => !!x && !("kdvIstisnali" in x) && !("tesvikBelgeNo" in x));
  const { degisenBolumler } = require(path.join(root, "electron", "serverAuth.cjs"));
  const eskiIstemci = JSON.parse(JSON.stringify(blob));
  for (const t of ["customers", "partSales"]) eskiIstemci[t].forEach(x => { if (x.kdvIstisnali !== true) { delete x.kdvIstisnali; delete x.tesvikBelgeNo; } });
  return var_ && yok && !degisenBolumler(blob, eskiIstemci).some(t => ["customers", "partSales"].includes(t));
})());
check("spec 0164 AC-51: iki tabloda iki sütun; yedek parça ve servis tablosunda yok (X1)", (() => {
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const ad = (t) => c.prepare(`PRAGMA table_info(${t})`).all().map(x => x.name);
  const ok = ["customers", "part_sales"].every(t => ad(t).includes("kdvIstisnali") && ad(t).includes("tesvikBelgeNo"))
    && !ad("yedek_parca_satis").includes("kdvIstisnali") && !ad("services").includes("kdvIstisnali");
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  return ok;
})());
check("spec 0114 AC-49: üç tabloda ihracKayitli sütunu, servis tablosunda yok", (() => {
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const ad = (t) => c.prepare(`PRAGMA table_info(${t})`).all().map(x => x.name);
  const ok = ["customers", "part_sales", "yedek_parca_satis"].every(t => ad(t).includes("ihracKayitli")) && !ad("services").includes("ihracKayitli");
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  return ok;
})());
check("spec 0095 AC-44: iki tabloda aynı adlı ucretsizMi sütunu", (() => {
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const c = new Database(dbPath);
  const ad = (t) => c.prepare(`PRAGMA table_info(${t})`).all().map(x => x.name);
  const ok = ad("part_sales").includes("ucretsizMi") && ad("yedek_parca_satis").includes("ucretsizMi");
  c.close();
  dbmod.migrateFromJsonIfNeeded();
  return ok;
})());
check("yedek parça satışı disFirma (anlaşmasız dış firma alıcı) roundtrip", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 652); return s?.disFirma === true && s?.disFirmaAd === "Harici Parça Ltd" && s?.disFirmaYetkili === "Veli Kaya" && s?.disFirmaTel === "05553334455" && s?.disFirmaAdres === "Sanayi Sitesi 3. Blok No:7" && s?.disFirmaUlke === "Türkiye" && s?.disFirmaSehir === "Ankara" && s?.dealerId == null; })());
check("yedek parça satışı farklı teslimat adresi roundtrip", (() => { const s = (blob.yedekParcaSatislar || []).find(x => x.id === 650); const mus = (blob.yedekParcaSatislar || []).find(x => x.id === 651); return s?.teslimatFarkli === true && s?.teslimatAd === "Şantiye Deposu" && s?.teslimatTel === "03121112233" && s?.teslimatAdres === "Başkent OSB 15. Cad No:8" && s?.teslimatUlke === "Türkiye" && s?.teslimatSehir === "Ankara" && s?.teslimatIlce === "Sincan" && mus?.teslimatFarkli === false; })());
check("odemePlani JSON tam turu", blob.customers[0]?.odemePlani?.[0]?.vadeTarihi === "2026-08-30");
// Fabrika da ilçe taşır: "Bayiler" sekmesi fabrikayı da düzenliyor ve iki form aynı alanları
// paylaşıyor. Sütun eklenmeden form ilçeyi soruyordu ve kayıt sessizce siliniyordu.
check("factory.ilce roundtrip", blob.factory?.ilce === "Beşiktaş");
check("factory.haritaKonum roundtrip (elle fabrika pin konumu)", (() => { const h = blob.factory?.haritaKonum; return h?.il === "İstanbul" && h?.x === 123.4 && h?.y === 567.8; })());
check("customer.ilce roundtrip (Harita ilçe kırılımı)", (blob.customers || []).find(c => c.id === 500)?.ilce === "Kadıköy");
check("dealer.ilce roundtrip", (blob.dealers || []).find(d => d.id === 3)?.ilce === "Gebze");
check("customer.tipSecimleri roundtrip (genel parça tipi seçimleri)", (() => { const t = (blob.customers || []).find(c => c.id === 500)?.tipSecimleri; return t?.konveyor === "9" && t?.bant === "8" && t?.filtre_1 === "5"; })());
check("partTypeDefs roundtrip (kullanıcı tipi + davranış bayrakları)", (() => { const f = (blob.partTypeDefs || []).find(t => t.id === "filtre_1"); return f?.ad === "Filtre" && f?.makinaSecici === true && f?.stokDus === true && f?.raporGoster === true && f?.sistem === false && (blob.partTypeDefs || []).length === 5; })()); // spec 0115 ile 4 → 5 (kalıp işi tipi)
check("spec 0115 AC-71: kalipIsi bayrağı gidip gelir; göç aynı adlı tip varken listeyi uzatmaz", (() => {
  const t = (blob.partTypeDefs || []).find(x => x.id === "tip_kalip");
  return t?.kalipIsi === true && (blob.partTypeDefs || []).filter(x => x.ad === "Kalıp Revize").length === 1;
})());
check("gorusme tam turu", (() => { const g = (blob.gorusmeler || []).find(x => x.id === 7); return g?.customerId === 500 && g?.not === "Fiyat bekliyor" && g?.takipTarihi === "2026-07-10" && g?.tamamlandi === false && g?.kullanici === "kerem"; })());
check("gorusme deletedAt tam turu", (() => { const g = (blob.gorusmeler || []).find(x => x.id === 8); return g?.deletedAt === "2026-07-03T10:00:00.000Z" && (blob.gorusmeler || []).find(x => x.id === 7)?.deletedAt == null; })());
check("dosya künyesi roundtrip (servis bağı)", (() => { const d = (blob.dosyalar || []).find(x => x.id === 20); return d?.customerId === 500 && d?.refType === "servis" && d?.refId === 2 && d?.ad === "imzali-form.pdf" && d?.dosyaAdi === "k1-imzali-form.pdf" && d?.boyut === 12345 && d?.tur === "PDF" && d?.ekleyen === "kerem"; })());
check("dosya deletedAt roundtrip", (() => { const d = (blob.dosyalar || []).find(x => x.id === 21); return d?.deletedAt === "2026-07-07T10:00:00.000Z" && (blob.dosyalar || []).find(x => x.id === 20)?.deletedAt == null; })());
check("bayi dosyası roundtrip (dealerId, customerId yok)", (() => { const d = (blob.dosyalar || []).find(x => x.id === 22); return d?.dealerId === 3 && d?.customerId == null && d?.ad === "bayi-sozlesmesi.pdf"; })());
check("not olusturan roundtrip (sahipli + sahipsiz)", (() => { const a = (blob.notes || []).find(x => x.id === 30); const b = (blob.notes || []).find(x => x.id === 31); return a?.olusturan === "kerem" && a?.content === "Kerem'in notu" && b?.olusturan == null && b?.content === "Eski sahipsiz not"; })());
check("appSettings translations/mailTemplates tam turu", blob.appSettings?.translations?.fatura?.title === "COMMERCIAL INVOICE" && blob.appSettings?.mailTemplates?.teklifProforma?.konu === "Özel Konu {no}");
check("appSettings takip alanları tam turu", blob.appSettings?.teklifTakipGun === 1 && blob.appSettings?.tahsilatTakipGun === 14 && blob.appSettings?.autoLockMinutes === 5);
check("appSettings calismaSaatleri tam turu", blob.appSettings?.calismaSaatleri?.baslangic === "09:00" && blob.appSettings?.calismaSaatleri?.gunler?.length === 6 && blob.appSettings?.calismaSaatleri?.molalar?.length === 2 && blob.appSettings?.calismaSaatleri?.molalar?.[1]?.bitis === "16:15");
check("appSettings servisAlarm tam turu", blob.appSettings?.servisAlarm?.acik === true && blob.appSettings?.servisAlarm?.sesSn === 30 && blob.appSettings?.servisAlarm?.yanipSn === 45);
check("appSettings musteriSutunlari (JSON) roundtrip", (() => { const m = blob.appSettings?.musteriSutunlari; return m?.faturaBedeli === true && m?.fabrikaSatis === false && m?.komisyon === true && m?.extraKalip === true; })());
check("appSettings analizGizliModeller (JSON) roundtrip", (() => { const a = blob.appSettings?.analizGizliModeller; return Array.isArray(a) && a.length === 2 && a.includes("AK-100") && a.includes("AK-160"); })());

// ── Tablo atlama bütünlüğü ───────────────────────────────────────────────────
const v2 = { ...JSON.parse(JSON.stringify(blob)), teklifler: blob.teklifler.map(t => t.id === 102 ? { ...t, durum: "gonderildi" } : t) };
delete v2.dataVersion;
dbmod.writeBlobToDb(v2); // sadece teklifler değişti
const out = dbmod.readBlobFromDb();
check("değişen bölüm yazıldı", out.teklifler.find(t => t.id === 102)?.durum === "gonderildi");
check("atlanan bölüm korundu (customer)", out.customers[0]?.name === "Müşteri");
check("atlanan bölüm korundu (dealer)", out.dealers[0]?.name === "Bayi X");
check("FK zinciri: service korundu", out.services[0]?.type === "Garanti İçi");
check("atlanan bölüm korundu (gider model satırları)", (out.giderler.find(x => x.id === 81)?.modelSatirlari || []).length === 2);
check("atlanan bölüm korundu (gider ödeme satırları, spec 0021)", (out.giderler.find(x => x.id === 82)?.taksitler || []).length === 3);

// ── KAPAT → YENİDEN AÇ (uygulama restart) → veri kalıcı mı? (yedek parça satışı regresyonu) ──
dbmod.close();
dbmod.migrateFromJsonIfNeeded();
check("reopen: sqlite yeniden aktif", dbmod.isActive());
const reopen = dbmod.readBlobFromDb();
check("reopen: yedek parça satışları KAYBOLMADI", (reopen.yedekParcaSatislar || []).length === 3);
check("reopen: yedek parça alanları + tahsis korundu", (() => { const s = (reopen.yedekParcaSatislar || []).find(x => x.id === 650); return s?.miktar === 5 && s?.kargoSorumlusu === "Ahmet Yılmaz" && s?.olusturmaZamani === "2026-07-15T10:20:30" && (s?.tahsisler || []).length === 2; })());
check("reopen: servisler korundu", (reopen.services || []).find(x => x.id === 2)?.durum === "Yapılıyor");
check("reopen: gider kalemleri ve model satırları korundu", (() => { const g = reopen.giderler || []; return g.length === 8 && /* spec 0054 kalemi 85 ile 5, spec 0070 kalemi 86 ile 6, spec 0074 kalemi 87 ile 7, spec 0182 kalemi 88 ile 8 */  (g.find(x => x.id === 81)?.modelSatirlari || []).length === 2; })());
check("reopen: ek ödeme satırları kalıcı (spec 0023 AC-13)", ((reopen.giderler || []).find(x => x.id === 83)?.ekOdemeler || []).length === 3);
check("reopen: gider ödeme satırlarının kimlikleri kalıcı (spec 0021 C8)", ((reopen.giderler || []).find(x => x.id === 82)?.taksitler || []).map(x => x.id).join() === "9001,9002,9003");
check("spec 0068 AC-21: yeniden açılışta çöpteki tedarikçi ve parti çöpte kalır", (reopen.tedarikciler || [])[0]?.deletedAt === "2026-10-01T09:00:00.000Z" && (reopen.uretimPartileri || []).find(x => x.id === 96)?.deletedAt === "2026-10-01T09:00:00.000Z");
check("reopen: tedarikçi, tanım, tür korundu (spec 0082: standart gider bölümü okunmaz)", (reopen.tedarikciler || []).length === 1 && (reopen.giderTanimlari || []).length === 3 /* spec 0182 tanımı 63 ile 3 */ && (reopen.giderTurleri || []).length === 4 && !("standartGiderler" in reopen));
check("reopen: müşteriler korundu", (reopen.customers || []).find(c => c.id === 500)?.name === "Müşteri");

// ── REGRESYON: tahsis id çakışması TÜM save'i patlatıyordu ──
// Uygulama her değişiklikte okuduğu blob'u geri yazar. Eski kod tahsis id'sini (okumada atanan rowid)
// tekrar yazınca, yeni id'siz tahsislerin aldığı auto-rowid sonraki açık id ile çakışıyor ve
// "UNIQUE constraint failed: yedek_parca_tahsis.id" ile save geri alınıyordu (servis+kargo hiç yazılmıyordu).
const kotu = JSON.parse(JSON.stringify(reopen));
// En kötü durum: iki farklı satışın tahsislerine AYNI açık id (eski okumadan kalma) + id'siz yeni tahsis
kotu.yedekParcaSatislar.find(x => x.id === 650).tahsisler = [{ id: 1, miktar: 2, customerId: 500 }, { miktar: 3, customerId: null, makinaSerbest: "Yedek" }];
kotu.yedekParcaSatislar.find(x => x.id === 651).tahsisler = [{ id: 1, miktar: 1, customerId: 500 }];
let patladi = false;
try { dbmod.writeBlobToDb(kotu); } catch { patladi = true; }
check("tahsis id çakışması save'i patlatmıyor (regresyon)", !patladi);
dbmod.close();
dbmod.migrateFromJsonIfNeeded();
const reopen2 = dbmod.readBlobFromDb();
check("çift-yazma sonrası yedek parça satışları hâlâ 2", (reopen2.yedekParcaSatislar || []).length === 3);
check("çift-yazma sonrası 650 tahsisleri korundu (2 adet)", (reopen2.yedekParcaSatislar.find(x => x.id === 650)?.tahsisler || []).length === 2);
check("çift-yazma sonrası 651 tahsisi korundu (1 adet)", (reopen2.yedekParcaSatislar.find(x => x.id === 651)?.tahsisler || []).length === 1);
check("tahsis artık id taşımıyor (SQLite yönetir)", (reopen2.yedekParcaSatislar.find(x => x.id === 650)?.tahsisler || []).every(t => t.id === undefined));

// ── REGRESYON: yetim müşteri FK'si (silinmiş müşteriye bağlı görüşme/dosya) TÜM save'i patlatıyordu ──
// SettingsTrash bir müşteriyi kalıcı silerken görüşme/dosyalarını temizlemezse customerId artık olmayan
// bir müşteriye işaret eder → dosyalar/gorusmeler INSERT "FOREIGN KEY constraint failed" ile transaction'ı
// geri alır ve uygulamada HİÇBİR alan kaydedilemez. db.cjs yazımda yetim satırları atlayarak self-heal yapmalı.
const yetim = JSON.parse(JSON.stringify(reopen2));
const YOK_MUSTERI = 999999; // customers'ta olmayan id
yetim.gorusmeler = [
  { id: 7000, customerId: 500, tarih: "2026-08-01", not: "geçerli" },       // geçerli — korunmalı
  { id: 7001, customerId: YOK_MUSTERI, tarih: "2026-08-01", not: "yetim" }, // yetim — atlanmalı
];
yetim.dosyalar = [
  { id: 8000, customerId: 500, refType: "makina", ad: "gecerli.pdf", dosyaAdi: "g.pdf" },     // geçerli — korunmalı
  { id: 8001, customerId: YOK_MUSTERI, refType: "makina", ad: "yetim.pdf", dosyaAdi: "y.pdf" }, // yetim — atlanmalı
  { id: 8002, dealerId: 3, refType: "makina", ad: "bayi.pdf", dosyaAdi: "b.pdf" },             // bayi (customerId yok) — korunmalı
];
let yetimPatladi = false;
try { dbmod.writeBlobToDb(yetim); } catch (e) { yetimPatladi = true; console.error("yetim yazma hatası:", e.message); }
check("yetim müşteri FK'si save'i patlatmıyor (regresyon)", !yetimPatladi);
dbmod.close();
dbmod.migrateFromJsonIfNeeded();
const reopen3 = dbmod.readBlobFromDb();
check("yetim görüşme atlandı, geçerli korundu", (() => {
  const g = reopen3.gorusmeler || [];
  return g.some(x => x.id === 7000) && !g.some(x => x.id === 7001);
})());
check("yetim dosya atlandı, geçerli + bayi dosyası korundu", (() => {
  const d = reopen3.dosyalar || [];
  return d.some(x => x.id === 8000) && d.some(x => x.id === 8002) && !d.some(x => x.id === 8001);
})());

// ── Spec 0078 AC-28, AC-49: kasa/gider bölümleri çöp kutusunda (0082 ile beş). Beş tabloda deletedAt sütunu tam tur yapar, giderTurleri
// (meta JSON) alanı kayıtla taşır; canlı kayıtta boş deletedAt blob'a hiç yazılmaz (sunucu karşılaştırması null/yokluk ayırır).
{
  const ZAMAN78 = "2026-10-07T09:00:00.000Z";
  const BOLUM78 = ["hesapHareketleri", "cekler", "giderTanimlari", "giderTurleri", "kasaHesaplari"]; // spec 0082: standart gider kalktı
  const sil78 = structuredClone(reopen3);
  for (const k of BOLUM78) {
    if (!Array.isArray(sil78[k]) || !sil78[k].length) { check(`spec 0078: ${k} örnek veride var`, false); continue; }
    sil78[k][0] = { ...sil78[k][0], deletedAt: ZAMAN78 };
  }
  dbmod.writeBlobToDb(sil78);
  dbmod.close();
  dbmod.migrateFromJsonIfNeeded();
  const r78 = dbmod.readBlobFromDb();
  for (const k of BOLUM78) {
    const l = r78[k] || [];
    check(`spec 0078 AC-28: ${k} deletedAt tam turu`, l[0]?.deletedAt === ZAMAN78 && l.length === (sil78[k] || []).length);
    check(`spec 0078 AC-49: ${k} canlı kayıtta boş deletedAt blob'a yazılmaz`, l.slice(1).every(x => !("deletedAt" in x)));
  }
}

// ── Spec 0082 AC-18, AC-25 (R6, B2): standart gider tablosu ölü tablodur. Satırlar ham SQL ile yazılır; bölümü GÖNDEREN (eski
// istemci, boş dizi dahil) ve GÖNDERMEYEN iki kayıttan sonra satır sayısı değişmez. "Çöpü boşalt" da bir kayıttır, yani tabloya
// giden tek yol yazma yoludur ve o kaldırıldı.
{
  const dbPath = dbmod.getDbPath();
  const satirSay = () => { dbmod.close(); const c = new Database(dbPath); const n = c.prepare(`SELECT COUNT(*) AS n FROM standart_giderler`).get().n; c.close(); dbmod.migrateFromJsonIfNeeded(); return n; };
  dbmod.close();
  { const c = new Database(dbPath); c.prepare(`DELETE FROM standart_giderler`).run();
    const ins = c.prepare(`INSERT INTO standart_giderler (id, grupId, ad, tutar, baslangicAy, bitisAy, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    ins.run(7001, 7001, "Kira", 20000, "2026-01", null, null); ins.run(7002, 7002, "Elektrik", 4000, "2026-01", null, "2026-09-01T00:00:00.000Z"); c.close(); }
  dbmod.migrateFromJsonIfNeeded();
  check("spec 0082 AC-18: ham SQL ile yazılan iki satır var", satirSay() === 2);
  const b82 = dbmod.readBlobFromDb();
  check("spec 0082 AC-19: okunan veride bölüm anahtarı yok", !("standartGiderler" in b82));
  dbmod.writeBlobToDb({ ...b82, standartGiderler: [] });
  check("spec 0082 AC-18: bölümü boş dizi olarak GÖNDEREN (eski istemci) kayıt satırları silmez", satirSay() === 2);
  dbmod.writeBlobToDb({ ...b82, standartGiderler: [{ id: 7003, grupId: 7003, ad: "Yeni", tutar: 1, baslangicAy: "2026-01" }] });
  check("spec 0082 AC-18: bölümü dolu GÖNDEREN kayıt da yazmaz", satirSay() === 2);
  dbmod.writeBlobToDb(dbmod.readBlobFromDb());
  check("spec 0082 AC-18, AC-25: bölümü GÖNDERMEYEN kayıt (çöpü boşaltma dahil) satırlara dokunmaz", satirSay() === 2);
}

// ── Spec 0087 AC-4, AC-25, AC-31 (C1, C4): parça maliyeti (REAL, kuruşlu) ve iki model bölümünde ek maliyet kalemleri.
// Maliyetsiz parça ve ek kalemsiz modelin okunan gövdesi spec öncesi koddan üretilmiş fikstürle birebir aynı.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0087-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0087-govde-once.json"), "utf8"));
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  check("spec 0087 AC-4: maliyetsiz parçanın gövdesi spec öncesiyle birebir aynı (maliyet anahtarı yok)", esit(b.parts, once.parts) && b.parts.every(p => !("maliyet" in p)));
  check("spec 0087 AC-25: ek kalemsiz modelin gövdesi iki bölümde spec öncesiyle aynı", esit(b.standardModels, once.standardModels) && esit(b.customModels, once.customModels));
  const ek = [{ ad: "Büküm işçiliği", tutar: 90 }, { ad: "Kaplama", tutar: 145.6 }];
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.parts.push({ id: 10, ad: "Pul", models: [], maliyet: 7.5 }, { id: 11, ad: "Hediye vida", models: [], maliyet: 0 });
  girdi.standardModels[0].ekMaliyetler = ek;
  girdi.customModels[0].ekMaliyetler = [{ ad: "Montaj", tutar: 1234.56 }];
  dbmod.writeBlobToDb(girdi);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0087 AC-31: parça maliyeti kuruşuyla korunur (7,50)", c.parts.find(p => p.id === 10)?.maliyet === 7.5);
  check("spec 0087 AC-31, R4: sıfır maliyet girilmiş sayılır ve korunur", c.parts.find(p => p.id === 11)?.maliyet === 0);
  check("spec 0087 AC-31: standart modelin ek kalemleri sırasıyla korunur", esit(c.standardModels[0].ekMaliyetler, ek));
  check("spec 0087 AC-31: özel modelin ek kalemi kuruşuyla korunur", esit(c.customModels[0].ekMaliyetler, [{ ad: "Montaj", tutar: 1234.56 }]));
  check("spec 0087 AC-4: maliyetsiz parça yine anahtarsız", !("maliyet" in c.parts.find(p => p.id === 7)));
}

// ── Spec 0096 AC-28, AC-29, AC-36: tedarikçinin hammadde işareti ve parçanın hammadde kırılımı. İşaretsiz tedarikçinin ve
// kırılımsız parçanın okunan gövdesi spec öncesi koddan üretilmiş fikstürle birebir aynı (kapalı işaret ve boş kırılım
// gövdede hiç yok, `null` olarak da değil); dolu değerler gidiş dönüşte sırası ve şekliyle korunur, işaret `true` okunur.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0096-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0096-govde-once.json"), "utf8"));
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  check("spec 0096 AC-28: işaretsiz tedarikçi ve kırılımsız parçanın gövdesi spec öncesiyle birebir", esit(b.tedarikciler, once.tedarikciler) && esit(b.parts, once.parts));
  check("spec 0096 AC-36: kapalı işaret ve boş kırılım gövdede hiç yok", b.tedarikciler.every(t => !("hammadde" in t)) && b.parts.every(p => !("hammaddeler" in p)));
  const kirilim = [{ tedarikciId: 31, tutar: 8000.55 }, { tedarikciId: 33, tutar: null }, { tedarikciId: 32, tutar: 0 }];
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.tedarikciler[0].hammadde = true;
  girdi.tedarikciler.push({ id: 33, ad: "Döküm Ltd", hammadde: false });
  girdi.parts.push({ id: 10, ad: "Ayna dişlisi", models: [], hammaddeler: kirilim });
  girdi.parts[1].hammaddeler = [];
  dbmod.writeBlobToDb(girdi);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0096 AC-29: işaret true olarak okunur (1 değil); false yazılan işaret gövdede yok", c.tedarikciler.find(t => t.id === 31)?.hammadde === true && !("hammadde" in c.tedarikciler.find(t => t.id === 33)));
  check("spec 0096 AC-29: kırılım sırası, { tedarikciId, tutar } şekli, kuruş, boş tutar (null) ve sıfır korunur", esit(c.parts.find(p => p.id === 10)?.hammaddeler, kirilim));
  check("spec 0096 AC-28: boş liste olarak yazılan kırılım gövdede yok", !("hammaddeler" in c.parts.find(p => p.id === 8)));
}

// ── Spec 0097 AC-33, AC-36: parça maliyetinin tarihli geçmişi. Geçmişi olmayan parçanın okunan gövdesi spec öncesi koddan
// üretilmiş fikstürle birebir aynı (boş geçmiş gövdede hiç yok, `null` olarak da değil); dolu geçmiş sırası, `{ gecerli, kurus }`
// şekli, boş ilk tarih, kuruş tamsayısı ve `null` ("girilmedi") kaydıyla gidiş dönüşte korunur.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  check("spec 0097 AC-33: geçmişi olmayan parçaların gövdesi spec öncesiyle birebir", esit(b.parts, once.parts));
  check("spec 0097 AC-36: boş geçmiş gövdede hiç yok", b.parts.every(p => !("maliyetGecmisi" in p)));
  const gecmis = [{ gecerli: "", kurus: 1000 }, { gecerli: "2026-02-01", kurus: 1500 }, { gecerli: "2026-05-10", kurus: null }, { gecerli: "2026-06-01", kurus: 1725 }];
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.parts[0].maliyetGecmisi = gecmis;
  girdi.parts[1].maliyetGecmisi = [];
  dbmod.writeBlobToDb(girdi);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0097 AC-36: geçmiş sırası, şekli, boş ilk tarih, kuruş ve null kaydı korunur", esit(c.parts.find(p => p.id === 7)?.maliyetGecmisi, gecmis));
  check("spec 0097 AC-36: boş liste olarak yazılan geçmiş gövdede yok", !("maliyetGecmisi" in c.parts.find(p => p.id === 8)));
  check("spec 0097 AC-37: kardeş maliyet alanı TL olarak aynen (geçmiş onu değiştirmez)", c.parts.find(p => p.id === 7)?.maliyet === 120.5);
}

// ── Spec 0121 AC-32 (C5): setin içeriği. İçeriği olmayan parçanın okunan gövdesi spec öncesi koddan üretilmiş fikstürle (0097
// gövdesi, spec 0121'den önce) birebir aynı; boş içerik veritabanına NULL yazılır ve gövdede anahtar hiç yok; dolu içerik sırası
// ve `{ partId, miktar }` şekliyle korunur.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  check("spec 0121 AC-32: içeriği olmayan parçaların gövdesi spec öncesiyle birebir, setIcerigi anahtarı yok", esit(b.parts, once.parts) && b.parts.every(p => !("setIcerigi" in p)));
  const icerik = [{ partId: 8, miktar: 2 }, { partId: 9, miktar: 1 }];
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.parts[0].setIcerigi = icerik;
  girdi.parts[1].setIcerigi = [];
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const satirlar = ham.prepare(`SELECT id, setIcerigi FROM parts`).all();
  ham.close();
  check("spec 0121 AC-32: boş içerik NULL, dolu içerik JSON olarak yazıldı", satirlar.find(r => r.id === 8)?.setIcerigi === null && JSON.parse(satirlar.find(r => r.id === 7)?.setIcerigi || "[]").length === 2);
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0121 AC-32: içerik sırası ve { partId, miktar } şekli korunur", esit(c.parts.find(p => p.id === 7)?.setIcerigi, icerik));
  check("spec 0121 AC-32: boş liste olarak yazılan içerik gövdede yok", !("setIcerigi" in c.parts.find(p => p.id === 8)));
}

// ── Spec 0100 AC-38, AC-45 (C2, Karar 13): stok satırının üretim durumu. Durumu olmayan satırların okunan gövdesi spec öncesi
// koddan üretilmiş fikstürle birebir aynı (boş durum gövdede hiç yok, `null` olarak da değil); iki değer gidiş dönüşte korunur;
// tanınmayan dolu değer de korunur (plan P6: ekran onu satışa hazır sayar, eski istemci yeni değeri silmesin).
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0100-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0100-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  check("spec 0100 AC-45: durumsuz stok satırlarının gövdesi spec öncesiyle birebir", esit(b.stock, once.stock));
  check("spec 0100 AC-45: boş durum gövdede hiç yok", b.stock.every(x => !("uretimDurumu" in x)));
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.stock[0].uretimDurumu = "montaj";
  girdi.stock[1].uretimDurumu = "hazir";
  girdi.stock[2].uretimDurumu = "";
  girdi.stock[3].uretimDurumu = "kalite";
  dbmod.writeBlobToDb(girdi);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  const st = (id) => c.stock.find(x => x.id === id);
  check("spec 0100 AC-38: iki değer gidiş dönüşte korunur", st(70)?.uretimDurumu === "montaj" && st(71)?.uretimDurumu === "hazir");
  check("spec 0100 AC-38: boş dize olarak yazılan durum gövdede yok", !("uretimDurumu" in st(72)));
  check("spec 0100 plan P6: tanınmayan dolu değer okumada korunur", st(73)?.uretimDurumu === "kalite");
}

// ── Spec 0101 AC-4, AC-5, AC-8, AC-50 (C1, C2, C3, Karar 31): stok satırının kalıp çapı. Çapı olmayan satırların okunan
// gövdesi spec öncesi koddan üretilmiş fikstürle birebir aynı (alan gövdede hiç yok, `null` olarak da değil); dolu çap
// gidiş dönüşte aynı nesne (parçalar kırpılmadan); boş sütun, 'null' ve bozuk JSON anahtar yazdırmaz.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0101-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0101-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  check("spec 0101 AC-5: çapsız stok satırlarının gövdesi spec öncesiyle birebir", esit(b.stock, once.stock));
  check("spec 0101 AC-5: boş çap gövdede hiç yok", b.stock.every(x => !("kalipCapi" in x)));
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.stock[0].kalipCapi = { en: "50", yukseklik: "80", boy: "115" };
  girdi.stock[1].kalipCapi = { en: " 50 ", yukseklik: "  ", boy: "" };
  girdi.stock[3].kalipCapi = { en: "40", yukseklik: "70", boy: "100" }; // çöpteki satır
  dbmod.writeBlobToDb(girdi);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  const st = (id) => c.stock.find(x => x.id === id);
  check("spec 0101 AC-4: dolu çap gidiş dönüşte aynı nesne", esit(st(80)?.kalipCapi, { en: "50", yukseklik: "80", boy: "115" }));
  check("spec 0101 AC-37: boşluklu parçalar kırpılmadan saklanır", esit(st(81)?.kalipCapi, { en: " 50 ", yukseklik: "  ", boy: "" }));
  check("spec 0101 AC-4: çöpteki satır çapını taşır", esit(st(83)?.kalipCapi, { en: "40", yukseklik: "70", boy: "100" }) && !!st(83)?.deletedAt);
  check("spec 0101 AC-8: çapsız satırlarda alan yok", !("kalipCapi" in st(82)) && !("kalipCapi" in st(84)));
  const yol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(yol);
  ham.prepare(`UPDATE stock SET kalipCapi = 'null' WHERE id = 82`).run();
  ham.prepare(`UPDATE stock SET kalipCapi = '{bozuk' WHERE id = 84`).run();
  ham.close();
  dbmod.migrateFromJsonIfNeeded();
  const d = dbmod.readBlobFromDb();
  check("spec 0101 AC-8: 'null' ve bozuk JSON sütunu anahtar yazdırmaz", !("kalipCapi" in d.stock.find(x => x.id === 82)) && !("kalipCapi" in d.stock.find(x => x.id === 84)));
}

// ── Spec 0106 AC-30 (C2, C2/2): müşterinin makina durumu, müşteri kalıbının ve Extra Kalıp satışının kalıp durumu. Durum alanı
// olmayan kayıtların okunan gövdesi spec öncesi koddan üretilmiş fikstürle birebir aynı (alan gövdede hiç yok, `null` olarak da
// değil); dolu değerler gidiş dönüşte aynı; çöpteki kayıtlar alanı taşır.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0106-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0106-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  check("spec 0106 AC-30: durumsuz müşteri kayıtlarının gövdesi spec öncesiyle birebir", esit(b.customers, once.customers));
  check("spec 0106 AC-30: durumsuz Extra Kalıp satışlarının gövdesi spec öncesiyle birebir", esit(b.partSales, once.partSales));
  check("spec 0106 AC-30: boş durum gövdede hiç yok", b.customers.every(c => !("makinaDurumu" in c) && c.kaliplar.every(k => !("kalipDurumu" in k))) && b.partSales.every(p => !("kalipDurumu" in p)));
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.customers[0].makinaDurumu = "hazir";
  girdi.customers[0].kaliplar[1].kalipDurumu = "teslim";
  girdi.customers[2].makinaDurumu = "teslim"; // çöpteki kayıt
  girdi.partSales[1].kalipDurumu = "uretimde";
  girdi.partSales[2].kalipDurumu = "hazir"; // çöpteki satış
  dbmod.writeBlobToDb(girdi);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  const mu = (id) => c.customers.find(x => x.id === id);
  const ps = (id) => c.partSales.find(x => x.id === id);
  check("spec 0106 AC-30: makinaDurumu gidiş dönüşte aynı", mu(601)?.makinaDurumu === "hazir" && mu(603)?.makinaDurumu === "teslim" && !!mu(603)?.deletedAt && !("makinaDurumu" in mu(602)));
  check("spec 0106 AC-30: müşteri kalıbının kalipDurumu gidiş dönüşte aynı, boş kalıpta alan yok",
    mu(601)?.kaliplar[1]?.kalipDurumu === "teslim" && mu(601).kaliplar[1].uretimFormGonder === true && !("kalipDurumu" in mu(601).kaliplar[0]) && !("kalipDurumu" in mu(601).kaliplar[3]));
  check("spec 0106 AC-30: Extra Kalıp satışının kalipDurumu gidiş dönüşte aynı", ps(702)?.kalipDurumu === "uretimde" && ps(703)?.kalipDurumu === "hazir" && !("kalipDurumu" in ps(701)));
}

// ── Spec 0088 AC-43, AC-44 (C7, C8, C8/2): tür rolü (meta JSON), modelin kâr katsayısı ve Extra Kalıp fiyatı, partinin
// planlanan adetleri, appSettings.maliyetAyarlari. Rolsüz tür, katsayısız model, plansız parti ve maliyet ayarı olmayan
// uygulama ayarlarının okunan gövdesi spec öncesi koddan üretilmiş fikstürle birebir aynı.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0088-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0088-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  check("spec 0088 AC-44: rolsüz tür, katsayısız model ve plansız partinin gövdesi spec öncesiyle aynı",
    esit(b.giderTurleri, once.giderTurleri) && esit(b.standardModels, once.standardModels) && esit(b.customModels, once.customModels) && esit(b.uretimPartileri, once.uretimPartileri));
  check("spec 0088 AC-44: maliyet ayarı olmayan appSettings gövdesi spec öncesiyle aynı (anahtar yok)", esit(b.appSettings, once.appSettings) && !("maliyetAyarlari" in b.appSettings));
  const g = structuredClone(GOVDE_GIRDISI);
  g.giderTurleri[0].maliyetRolu = "genel"; g.giderTurleri[1].maliyetRolu = "urunAgaci";
  g.standardModels[0].karKatsayisi = 2.19498; g.standardModels[0].kalipListeFiyati = 4500.5;
  g.customModels[0].karKatsayisi = 1.97;
  g.uretimPartileri[0].planlananAdetler = { AK100_DS: 40, OZEL_1: 5 };
  g.appSettings.maliyetAyarlari = { baslangicAy: "2026-01", bitisAy: "2026-12", varsayilanAdet: 120 };
  dbmod.writeBlobToDb(g);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0088 AC-43: tür rolü meta JSON'da taşınır", c.giderTurleri.map(t => t.maliyetRolu).join() === "genel,urunAgaci");
  check("spec 0088 AC-43: kâr katsayısı beş ondalığıyla ve Extra Kalıp fiyatı kuruşuyla korunur (iki model bölümü)",
    c.standardModels[0].karKatsayisi === 2.19498 && c.standardModels[0].kalipListeFiyati === 4500.5 && c.customModels[0].karKatsayisi === 1.97 && !("kalipListeFiyati" in c.customModels[0]));
  check("spec 0088 AC-43: planlanan adetler korunur", esit(c.uretimPartileri[0].planlananAdetler, { AK100_DS: 40, OZEL_1: 5 }));
  check("spec 0088 AC-43: maliyet ayarları kendi anahtarında korunur", esit(c.appSettings.maliyetAyarlari, { baslangicAy: "2026-01", bitisAy: "2026-12", varsayilanAdet: 120 }));

  // Spec 0090 AC-45, AC-44: kapanıştaki genel gider havuzları (yeni alan) birebir geri gelir; boşken gövdeye yazılmaz (null da
  // değil). Eski kapanış alanı (kapanisOrtaklari) yerinde ve dokunulmadan kalır.
  const h = structuredClone(GOVDE_GIRDISI);
  h.uretimPartileri[0] = { ...h.uretimPartileri[0], bitisAy: h.uretimPartileri[0].baslangicAy, kapanisOrtaklari: { "2026-01": 5000 }, kapanisGenelHavuzlari: { "2026-01": 123456, "2026-02": 0 } };
  dbmod.writeBlobToDb(h);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const d = dbmod.readBlobFromDb();
  check("spec 0090 AC-45: kapanisGenelHavuzlari birebir geri gelir", esit(d.uretimPartileri[0].kapanisGenelHavuzlari, { "2026-01": 123456, "2026-02": 0 }));
  check("spec 0090 AC-44: eski kapanisOrtaklari korunur", esit(d.uretimPartileri[0].kapanisOrtaklari, { "2026-01": 5000 }));
  check("spec 0090 AC-45: alanı olmayan partinin gövdesinde anahtar yok (null da değil)", d.uretimPartileri.slice(1).every(p => !("kapanisGenelHavuzlari" in p)) && !("kapanisGenelHavuzlari" in b.uretimPartileri[0]));

  // Spec 0091 AC-9, AC-9/2, AC-9/3 (R24/2, R24/4): üretimde olmayan model listesi birebir geri gelir; boş liste ya da
  // undefined (son işaret kalkınca bellekteki değer) gövdeye yazılmaz, anahtar okunan gövdede hiç yoktur.
  check("spec 0091 AC-9/2: alan hiç verilmemişken okunan appSettings gövdesinde anahtar yok", !("uretimdeOlmayanModeller" in b.appSettings));
  const u = structuredClone(GOVDE_GIRDISI);
  u.appSettings.uretimdeOlmayanModeller = ["AK100_DS", "OZEL_1"];
  dbmod.writeBlobToDb(u);
  dbmod.close(); dbmod.migrateFromJsonIfNeeded();
  const e = dbmod.readBlobFromDb();
  check("spec 0091 AC-9: uretimdeOlmayanModeller birebir geri gelir", esit(e.appSettings.uretimdeOlmayanModeller, ["AK100_DS", "OZEL_1"]));
  for (const [ad, deger] of [["boş dizi", []], ["undefined (son işaret kalktı)", undefined], ["null", null]]) {
    const v = structuredClone(GOVDE_GIRDISI);
    v.appSettings.uretimdeOlmayanModeller = deger;
    dbmod.writeBlobToDb(v);
    dbmod.close(); dbmod.migrateFromJsonIfNeeded();
    const f = dbmod.readBlobFromDb();
    check(`spec 0091 AC-9/2, AC-9/3: ${ad} gövdeye yazılmaz, okunan gövdede anahtar yok`, !("uretimdeOlmayanModeller" in f.appSettings) && esit(f.appSettings, once.appSettings));
  }
}

// ── Spec 0132 AC-61, AC-87 (C5): malzeme kataloğu ve parçanın malzeme satırı. Malzeme satırı olmayan parçaların okunan gövdesi spec
// öncesi fikstürle birebir aynı (anahtar yok); malzeme kaydının bütün alanları (bantlar ve fiyat geçmişi JSON) gidiş dönüşte
// korunur; boş alan gövdeye yazılmaz (null olarak da değil); çöp damgası korunur.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b = dbmod.readBlobFromDb();
  check("spec 0132 AC-61: malzeme satırı olmayan parçaların gövdesi spec öncesiyle birebir, malzemeSatiri anahtarı yok", esit(b.parts, once.parts) && b.parts.every(p => !("malzemeSatiri" in p)));
  const tam = { id: 501, ad: "304 Paslanmaz", alasim: "AISI 304", ozgulAgirlik: 7.9, kiloFiyati: 2.95, paraBirimi: "USD", kur: 50,
    bantlar: [{ alt: 0, fiyat: 2.95 }, { alt: 151, fiyat: 3.2 }], boyFiyati: 900, geldigiBoy: 6, tedarikciId: 31, asgariSiparis: 250, fire: 8,
    fiyatGecmisi: [{ gecerli: "", kiloFiyati: 2.85, paraBirimi: "USD", kur: 48 }, { gecerli: "2026-06-01", kiloFiyati: 2.95, paraBirimi: "USD", kur: 50, bantlar: [{ alt: 0, fiyat: 2.95 }] }] };
  const sade = { id: 502, ad: "Sade" };
  const cop = { id: 503, ad: "Çöpteki", ozgulAgirlik: 7.85, deletedAt: "2026-10-01T09:00:00.000Z" };
  // Spec 0141 ile: pay ölçüye katlandı (göç her açılışta katlar). Spec 0143 ile: eski `yontem: "boy"` göçle çevrilir (aşağıdaki
  // 0143 bloğu); bu blok yöntemsiz satırla gidiş dönüşü ölçer, kartın iki ölü alanı (boy fiyatı, geldiği boy) geri gelmez.
  const satir = { malzemeId: 501, bicim: "mil", cap: 144, boy: 83, fire: 8, boydanSiparis: true, cubukBoyu: 6000 };
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.malzemeler = [tam, sade, cop];
  girdi.parts[0].malzemeSatiri = satir;
  girdi.parts[1].malzemeSatiri = {};
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, malzemeSatiri FROM parts`).all();
  const ms = ham.prepare(`SELECT * FROM malzemeler WHERE id = 502`).get();
  ham.close();
  check("spec 0132 AC-61: boş malzeme satırı NULL, dolu satır JSON nesne", ps.find(r => r.id === 8)?.malzemeSatiri === null && JSON.parse(ps.find(r => r.id === 7)?.malzemeSatiri || "{}").malzemeId === 501);
  check("spec 0132 AC-61: sade malzemenin boş alanları NULL yazıldı", ms && ms.ozgulAgirlik === null && ms.bantlar === null && ms.fiyatGecmisi === null && ms.deletedAt === null);
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  // Anahtar sırası JSON sütunlarında farklıdır (sunucunun karşılaştırması sıradan bağımsız, stableStringify); içerik birebir.
  const sirali = (o) => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  const { boyFiyati: _bf, geldigiBoy: _gb, ...tamCanli } = tam; // spec 0143 ile (D-R2): iki ölü alan geri gelmez
  check("spec 0132 AC-87 (spec 0143 ile): malzeme kaydının alanları birebir geri gelir, boy fiyatı ve geldiği boy hariç", esit(sirali(c.malzemeler.find(m => m.id === 501)), sirali(tamCanli)));
  check("spec 0132 AC-61: sade malzemenin gövdesi yalnız id ve ad (boş alan anahtarı yok)", esit(c.malzemeler.find(m => m.id === 502), sade));
  check("spec 0132 C7: çöpteki malzemenin damgası korunur", c.malzemeler.find(m => m.id === 503)?.deletedAt === cop.deletedAt);
  check("spec 0132 C5 / spec 0143 AC-25: parçanın malzeme satırı (işaret ve çubuk boyu dahil) birebir geri gelir", esit(c.parts.find(p => p.id === 7)?.malzemeSatiri, satir));
  check("spec 0132 AC-61: boş nesne olarak yazılan malzeme satırı gövdede yok", !("malzemeSatiri" in c.parts.find(p => p.id === 8)));
}

// ── Spec 0143 D-R2, D-R2/2 (AC-31, AC-32, AC-54, AC-55): malzemeler.boyFiyati ve geldigiBoy ölü sütun. Dolu gövde yazılmaz (sütun
// NULL), okumada gövdeye girmez (ham SQL ile yazılmış eski değer de); sütunlar ve satırlar durur. Kalemin işaret ve çubuk boyu
// maliyetKalemleri JSON'unda gidiş dönüşte korunur.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.malzemeler = [{ id: 701, ad: "Boylu kart", ozgulAgirlik: 7.9, kiloFiyati: 200, boyFiyati: 900, geldigiBoy: 6 }, { id: 702, ad: "Sade" }];
  const kalem = { tur: "malzeme", malzemeId: 701, bicim: "mil", cap: 30, boy: 400, adet: 1, boydanSiparis: true, cubukBoyu: 3000 };
  girdi.parts[0].maliyetKalemleri = [kalem];
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ms = ham.prepare(`SELECT id, boyFiyati, geldigiBoy FROM malzemeler ORDER BY id`).all();
  const sutun = (ad) => ham.prepare(`PRAGMA table_info(malzemeler)`).all().some(c => c.name === ad);
  check("spec 0143 AC-31: malzemeler tablosunda boyFiyati ve geldigiBoy sütunları duruyor", sutun("boyFiyati") && sutun("geldigiBoy"));
  check("spec 0143 AC-32 / AC-55: dolu boy fiyatı ve geldiği boy yazılmaz, satırlar silinmedi", ms.length === 2 && ms.every(r => r.boyFiyati === null && r.geldigiBoy === null));
  ham.prepare(`UPDATE malzemeler SET boyFiyati = 1200, geldigiBoy = 6 WHERE id = 701`).run(); // eski sürümün bıraktığı değer
  ham.close();
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0143 AC-54: okumada iki ölü sütun gövdeye girmez (ham SQL ile yazılmış eski değer de)", esit(c.malzemeler.find(m => m.id === 701), { id: 701, ad: "Boylu kart", ozgulAgirlik: 7.9, kiloFiyati: 200 }));
  check("spec 0143 AC-25: kalemin boydanSiparis ve cubukBoyu alanları gidiş dönüşte korunur", esit(c.parts.find(p => p.id === girdi.parts[0].id)?.maliyetKalemleri, [kalem]));
}

// ── Spec 0134 C4, AC-58–AC-60; spec 0141 ile ters çevrildi (D-R1, D-R1/2, D-R1/3, AC-38, AC-39, AC-58, AC-66): emniyet payı
// sütunları şemada ölü kalır. Değeri dolu gövde yazılmaz (sütun NULL), okumada gövdeye girmez; payı olmayan gövde spec öncesiyle
// (0097 altını) birebir. Sütunlar var olan veritabanında durur.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  check("spec 0134 AC-58 / spec 0141 C1: payı olmayan parçaların gövdesi spec öncesiyle birebir, emniyetPayi anahtarı yok", esit(dbmod.readBlobFromDb().parts, once.parts));
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.parts[0].emniyetPayi = 10;
  girdi.parts[1].emniyetPayi = 0;
  girdi.malzemeler = [{ id: 601, ad: "Paylı", emniyetPayi: 12.5 }, { id: 602, ad: "Paysız" }];
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, emniyetPayi FROM parts`).all();
  const ms = ham.prepare(`SELECT id, emniyetPayi FROM malzemeler`).all();
  const sutun = (t) => ham.prepare(`PRAGMA table_info(${t})`).all().some(c => c.name === "emniyetPayi");
  check("spec 0141 AC-38 / AC-66: parts ve malzemeler tablolarında emniyetPayi sütunu duruyor", sutun("parts") && sutun("malzemeler"));
  ham.close();
  check("spec 0141 AC-39 / D-R1/2: dolu emniyet payı yazılmaz, bütün satırlarda NULL", ps.length > 0 && ps.every(r => r.emniyetPayi === null) && ms.every(r => r.emniyetPayi === null));
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0141 AC-39: okumada parçada emniyetPayi anahtarı yok", c.parts.every(p => !("emniyetPayi" in p)));
  check("spec 0141 AC-58: okumada malzemede emniyetPayi anahtarı yok", esit(c.malzemeler.find(m => m.id === 601), { id: 601, ad: "Paylı" }) && esit(c.malzemeler.find(m => m.id === 602), { id: 602, ad: "Paysız" }));
  // AC-58'in eski yarısı: ham SQL ile dolu değer yazılmış (eski sürümün bıraktığı) satır da gövdeye girmez.
  dbmod.close();
  const ham2 = new Database(dbYol);
  ham2.prepare(`UPDATE malzemeler SET emniyetPayi = 9 WHERE id = 601`).run();
  ham2.prepare(`UPDATE parts SET emniyetPayi = 9 WHERE id = 7`).run();
  ham2.close();
  dbmod.migrateFromJsonIfNeeded();
  const c2 = dbmod.readBlobFromDb();
  check("spec 0141 AC-58: sütunda kalmış değer okumada gövdeye girmez (genel null süzgecinden önce ayıklanır)", !("emniyetPayi" in c2.malzemeler.find(m => m.id === 601)) && !("emniyetPayi" in c2.parts.find(p => p.id === 7)));
}

// ── Spec 0139 C7, AC-19, AC-20: malzemenin çap bandına göre ek fire tablosu kendi JSON sütunu; boş tablo NULL ve gövdede anahtar yok.
{
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  const tablo = [{ alt: 0, kg: 0 }, { alt: 21, kg: 0.05 }, { alt: 141, kg: 1.75 }];
  dbmod.writeBlobToDb({ malzemeler: [{ id: 701, ad: "Tablolu", fire: 0, fireBantlari: tablo }, { id: 702, ad: "Tablosuz", fireBantlari: [] }, { id: 703, ad: "Alansız" }] });
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ms = ham.prepare(`SELECT id, fireBantlari FROM malzemeler`).all();
  ham.close();
  check("spec 0139 AC-19: boş tablo veritabanına NULL yazılır", ms.find(r => r.id === 702)?.fireBantlari === null && ms.find(r => r.id === 703)?.fireBantlari === null);
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0139 AC-20: kaydedilen tablo birebir geri okunur", esit(c.malzemeler.find(m => m.id === 701)?.fireBantlari, tablo));
  check("spec 0139 AC-19: boş tablo gövdeye yazılmaz (anahtar yok)", esit(c.malzemeler.find(m => m.id === 702), { id: 702, ad: "Tablosuz" }) && esit(c.malzemeler.find(m => m.id === 703), { id: 703, ad: "Alansız" }));
}

// ── Spec 0133 C5, C5/2, AC-47, AC-80, AC-94 (Karar 33): fiyat kipi ve parçanın katı `parts`'ta kendi sütunu; elle sabit kip değer
// olarak saklanmaz ve gövdede anahtar yok; varsayılan kat ile yuvarlama `app_settings.fiyatAyarlari` JSON, boşken NULL ve anahtar yok.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b0 = dbmod.readBlobFromDb();
  check("spec 0133 AC-47: kipsiz parçaların gövdesi spec öncesiyle birebir, fiyatKipi ve karKati anahtarı yok", esit(b0.parts, once.parts) && b0.parts.every(p => !("fiyatKipi" in p) && !("karKati" in p)));
  check("spec 0133 Karar 33: fiyat ayarı girilmemişken appSettings'te anahtar yok", !("fiyatAyarlari" in (b0.appSettings || {})));
  check("spec 0161 AC-30: cins sırası girilmemişken appSettings'te anahtar yok", !("cinsSirasi" in (b0.appSettings || {})));
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.parts[0].fiyatKipi = "maliyet";
  girdi.parts[0].karKati = 2.457;
  girdi.parts[1].fiyatKipi = "elle"; // tanınmayan değer saklanmaz (R1/2)
  girdi.appSettings = { ...(girdi.appSettings || {}), fiyatAyarlari: { varsayilanKat: 2.4, yuvarlama: "yukari10" }, cinsSirasi: ["Rulman", "Keçe"] };
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, fiyatKipi, karKati FROM parts`).all();
  const as = ham.prepare(`SELECT fiyatAyarlari, cinsSirasi FROM app_settings WHERE id = 1`).get();
  ham.close();
  check("spec 0133 C5/2: kip TEXT ve yalnız 'maliyet', kat REAL; ötekilerde NULL", ps.find(r => r.id === 7)?.fiyatKipi === "maliyet" && ps.find(r => r.id === 7)?.karKati === 2.457
    && ps.filter(r => r.id !== 7).every(r => r.fiyatKipi === null && r.karKati === null));
  check("spec 0133 Karar 33: fiyat ayarı JSON sütunda", JSON.parse(as?.fiyatAyarlari || "{}").yuvarlama === "yukari10");
  check("spec 0161 AC-30: cins sırası JSON düz dizi olarak sütunda", as?.cinsSirasi === '["Rulman","Keçe"]');
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0161 AC-30: cins sırası gidiş dönüşte aynı sırayla geri gelir", JSON.stringify(c.appSettings?.cinsSirasi) === '["Rulman","Keçe"]');
  // Spec 0161 AC-30, AC-54: boş liste yazılmaz (NULL) ve okumada gövdede anahtar yok.
  dbmod.writeBlobToDb({ ...structuredClone(c), appSettings: { ...c.appSettings, cinsSirasi: [] } });
  check("spec 0161 AC-30: boş cins sırası gövdeye yazılmaz", !("cinsSirasi" in (dbmod.readBlobFromDb().appSettings || {})));
  dbmod.writeBlobToDb(c);
  // Spec 0186 R1, R1/3, R1/4, AC-2, AC-5: eşik ayı düz metin; girilmemişken, boş dizeyle ya da undefined ile gövdede anahtar yok (null da değil).
  check("spec 0186 AC-2: eşik girilmemişken appSettings'te anahtar yok", !("faturaTarihiEsikAy" in (b0.appSettings || {})));
  dbmod.writeBlobToDb({ ...structuredClone(c), appSettings: { ...c.appSettings, faturaTarihiEsikAy: "2026-06" } });
  check("spec 0186 AC-5: eşik ayı düz metin olarak geri gelir", dbmod.readBlobFromDb().appSettings?.faturaTarihiEsikAy === "2026-06");
  for (const [etiket, bosDeger] of [["boş dize", ""], ["boşluk", "  "], ["undefined", undefined], ["null", null]]) {
    dbmod.writeBlobToDb({ ...structuredClone(c), appSettings: { ...c.appSettings, faturaTarihiEsikAy: bosDeger } });
    check("spec 0186 AC-2: boş eşik (" + etiket + ") gövdede anahtar bırakmaz", !("faturaTarihiEsikAy" in (dbmod.readBlobFromDb().appSettings || {})));
  }
  dbmod.writeBlobToDb(c);
  check("spec 0133 AC-94 / AC-80: kip ve kat geri gelir; tanınmayan kip gövdede yok", c.parts.find(p => p.id === 7)?.fiyatKipi === "maliyet" && c.parts.find(p => p.id === 7)?.karKati === 2.457
    && !("fiyatKipi" in c.parts.find(p => p.id === 8)));
  check("spec 0133 Karar 33: fiyat ayarı birebir geri gelir", esit(c.appSettings.fiyatAyarlari, { varsayilanKat: 2.4, yuvarlama: "yukari10" }));
  const bos = structuredClone(c);
  bos.appSettings = { ...bos.appSettings, fiyatAyarlari: undefined };
  dbmod.writeBlobToDb(bos);
  check("spec 0133 (0091 R24/4 emsali): undefined ayar NULL yazılır ve gövdede anahtar yok", !("fiyatAyarlari" in dbmod.readBlobFromDb().appSettings));
}

// ── Spec 0135 R45, C4, C4/2, AC-77, AC-78, AC-90, AC-91: parçanın maliyet kalemleri JSON sütunda. Kalem listesi boş olan
// parçaların gövdesi spec öncesiyle birebir (anahtar yok); dolu liste bütün alanlarıyla (malzemenin ölçüleri ve payları, adet,
// işlemin adı, tedarikçisi, tutarı, boş tutarın null'ı) geri gelir; boş liste NULL yazılır.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  const b0 = dbmod.readBlobFromDb();
  check("spec 0135 AC-77: kalemsiz parçaların gövdesi spec öncesiyle birebir, maliyetKalemleri anahtarı yok", esit(b0.parts, once.parts) && b0.parts.every(p => !("maliyetKalemleri" in p)));
  const kalemler = [
    // Spec 0141 ile katlandı. Spec 0143 ile: eski `yontem: "boy"` yerine işaret ve çubuk boyu (açılış göçü boy kalemini çevirirdi).
    { tur: "malzeme", malzemeId: 501, bicim: "boru", cap: 62, et: 5, boy: 403, fire: 4, adet: 2, boydanSiparis: true, cubukBoyu: 6000 },
    { tur: "islem", ad: "Lazer kesim", tedarikciId: 31, tutar: 125.5 },
    { tur: "islem", ad: "Kaplama", tutar: null },
  ];
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.parts[0].maliyetKalemleri = kalemler;
  girdi.parts[1].maliyetKalemleri = [];
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, maliyetKalemleri FROM parts`).all();
  ham.close();
  check("spec 0135 AC-77: boş kalem listesi NULL, dolu liste JSON dizi", ps.find(r => r.id === 8)?.maliyetKalemleri === null && JSON.parse(ps.find(r => r.id === 7)?.maliyetKalemleri || "[]").length === 3);
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  const okunan = c.parts.find(p => p.id === 7)?.maliyetKalemleri;
  check("spec 0135 AC-78: kalemlerin bütün alanları birebir geri gelir", esit(okunan, kalemler));
  check("spec 0135 AC-90 / AC-91: tür ayırıcısı, düz malzeme alanları, tedarikçisiz kalemde anahtar yok, boş tutar null",
    okunan?.[0]?.tur === "malzeme" && okunan?.[0]?.cap === 62 /* spec 0141 ile katlandı */ && okunan?.[1]?.tur === "islem" && !("tedarikciId" in (okunan?.[2] || {})) && okunan?.[2]?.tutar === null);
  check("spec 0135 AC-77: boş olarak yazılan kalem listesi gövdede yok", !("maliyetKalemleri" in c.parts.find(p => p.id === 8)));
}

// ── Spec 0136 R19, R19/2, C4, AC-42, AC-44, AC-48, AC-49: kapanış maliyet görüntüsü (`kapanisMaliyeti`) JSON sütunda. Dolu görüntü
// bütün alanlarıyla geri gelir; boş haritalı ama markörlü görüntü yazılır; görüntüsüz partinin gövdesinde anahtar yok (null da değil).
{
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  const tam = { kapanisGunu: "2026-04-02", makinalar: { "stok:1": { direktK: 2600, eksikSayisi: 0, payK: 150001, tarihsiz: false }, "musteri:11": { direktK: null, eksikSayisi: 0, payK: 150000, tarihsiz: true, neden: "modelYok" } },
    planlar: { OZ: { direktK: 1500, eksikSayisi: 1 } }, havuzK: 600001, makinaBasiK: 150000, adet: 2, durum: "tamam", neden: null };
  const bosHarita = { kapanisGunu: "2026-04-02", makinalar: {}, planlar: {}, havuzK: 0, makinaBasiK: null, adet: 0, durum: "makinaYok", neden: "Bağlı makina yok." };
  const partiler = [
    { id: 91, ad: "Dolu", baslangicAy: "2026-01", bitisAy: "2026-03", kapanmaZamani: "2026-04-02T09:00:00", kapanisMaliyeti: tam },
    { id: 92, ad: "Boş", baslangicAy: "2026-01", bitisAy: "2026-01", kapanmaZamani: "2026-04-02T09:00:00", kapanisMaliyeti: bosHarita },
    { id: 93, ad: "Görüntüsüz", baslangicAy: "2026-01", bitisAy: "2026-02", kapanmaZamani: "2026-03-01T09:00:00" },
    { id: 94, ad: "Açık", baslangicAy: "2026-04", bitisAy: null },
  ];
  dbmod.writeBlobToDb({ uretimPartileri: partiler });
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, kapanisMaliyeti FROM uretim_partileri`).all();
  ham.close();
  check("spec 0136 AC-44: görüntüsüz partide sütun NULL", ps.find(r => r.id === 93)?.kapanisMaliyeti === null && ps.find(r => r.id === 94)?.kapanisMaliyeti === null);
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  const bul = (id) => c.uretimPartileri.find(p => p.id === id);
  check("spec 0136 AC-42 / AC-47: görüntünün bütün alanları birebir geri gelir (kuruş, null, neden)", esit(bul(91).kapanisMaliyeti, tam));
  check("spec 0136 AC-48: boş haritalı markörlü görüntü yazılır ve okunur", esit(bul(92).kapanisMaliyeti, bosHarita));
  check("spec 0136 AC-49: görüntüsüz partinin gövdesinde anahtar yok (null da değil)", !("kapanisMaliyeti" in bul(93)) && !("kapanisMaliyeti" in bul(94)));
}

// ── Spec 0140 A-R1/2, C6, AC-4, AC-5: parçanın Ana tedarikçisi (kök alan) kendi INTEGER sütunu; boş değer NULL ve gövdede anahtar
// yok; Ana tedarikçisi olmayan parçaların gövdesi spec öncesiyle birebir (0097 altını). Maliyet kalemindeki tedarikciId ayrı kalır.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  check("spec 0140 AC-4: Ana tedarikçisi olmayan parçaların gövdesi spec öncesiyle birebir, tedarikciId anahtarı yok", esit(dbmod.readBlobFromDb().parts, once.parts));
  const girdi = structuredClone(GOVDE_GIRDISI);
  girdi.parts[0].tedarikciId = 12;
  girdi.parts[1].tedarikciId = "";
  girdi.parts[1].maliyetKalemleri = [{ tur: "islem", ad: "Kaplama", tedarikciId: 31, tutar: 5 }];
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, tedarikciId FROM parts`).all();
  ham.close();
  check("spec 0140 C6: Ana tedarikçi INTEGER sütunda, boş değer NULL", ps.find(r => r.id === 7)?.tedarikciId === 12 && ps.filter(r => r.id !== 7).every(r => r.tedarikciId === null));
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  check("spec 0140 AC-5: Ana tedarikçi birebir geri gelir", c.parts.find(p => p.id === 7)?.tedarikciId === 12);
  check("spec 0140 AC-4 / AC-56: boş Ana tedarikçide anahtar yok; kalem içindeki tedarikçi bağı ayrı ve aynen", !("tedarikciId" in c.parts.find(p => p.id === 8))
    && c.parts.find(p => p.id === 8)?.maliyetKalemleri?.[0]?.tedarikciId === 31);
}

// ── Spec 0138 R17, R17/2, R24 (AC-6, AC-33): dış işlem tablosu ölü tablodur. Satırları (çöptekiler dahil) okunmaz, gövdede bölüm
// gelse de yazılmaz ve tablo boşaltılmaz; kimlik sayacının yedek hesabı bölümü okumaz.
{
  const dbPath = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbPath);
  ham.prepare(`INSERT INTO dis_islemler (id, ad, birim, birimFiyati, tedarikciId, deletedAt) VALUES (?, ?, ?, ?, ?, ?)`).run(701, "Isıl işlem", "adet", 35, 801, null);
  ham.prepare(`INSERT INTO dis_islemler (id, ad, birim, birimFiyati, tedarikciId, deletedAt) VALUES (?, ?, ?, ?, ?, ?)`).run(702, "Çöpteki galvano", "kilo", 18, null, "2026-10-01T10:00:00");
  ham.close();
  dbmod.migrateFromJsonIfNeeded();
  const b = dbmod.readBlobFromDb();
  check("spec 0138 AC-6 / R17: ölü tablonun satırları (çöpteki dahil) gövdeye okunmaz", !("disIslemler" in b));
  dbmod.writeBlobToDb({ ...b, disIslemler: [], nextId: undefined }); // güncellenmemiş istemcinin boş listesi
  dbmod.writeBlobToDb({ ...b, disIslemler: [{ id: 9001, ad: "Yeni", birim: "adet" }] });
  const ham2 = new Database(dbPath);
  const satirlar = ham2.prepare(`SELECT id, ad, deletedAt FROM dis_islemler ORDER BY id`).all();
  ham2.close();
  check("spec 0138 AC-33 / R17/2: gövdedeki bölüm ölü tabloyu boşaltmaz ve yazmaz; satırlar yerinde", satirlar.length === 2 && satirlar[0].id === 701 && satirlar[1].deletedAt === "2026-10-01T10:00:00");
  check("spec 0138 AC-33: tablo şemada duruyor (CREATE TABLE kalır, Karar 30)", /CREATE TABLE IF NOT EXISTS dis_islemler/.test(fs.readFileSync(path.join(root, "electron", "db.cjs"), "utf-8")));
}

// ── Spec 0158 C2, C2/2 (AC-55, AC-71): parçanın bilgi alanları (olcu, hammaddeAdi, cins) kendi TEXT sütunlarında; boş ya da yalnız
// boşluklu değer NULL yazılır ve gövdeye anahtar girmez; dolu değer kırpılmış geri gelir. Alanlar boşken gövde spec öncesiyle birebir.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  check("spec 0158 AC-71: bilgi alanları boşken parçaların gövdesi spec öncesiyle birebir, üç anahtar yok", esit(dbmod.readBlobFromDb().parts, once.parts));
  const girdi = structuredClone(GOVDE_GIRDISI);
  Object.assign(girdi.parts[0], { olcu: " M8 × 40 ", hammaddeAdi: "Paslanmaz A2", cins: "Cıvata" });
  Object.assign(girdi.parts[1], { olcu: "", hammaddeAdi: "   ", cins: null });
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, olcu, hammaddeAdi, cins FROM parts`).all();
  ham.close();
  check("spec 0158 AC-55: üç alan TEXT sütunda, boş değer NULL", ps.find(r => r.id === 7)?.olcu === "M8 × 40" && ps.filter(r => r.id !== 7).every(r => r.olcu === null && r.hammaddeAdi === null && r.cins === null));
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  const p7 = c.parts.find(p => p.id === 7); const p8 = c.parts.find(p => p.id === 8);
  check("spec 0158 AC-55: dolu alanlar kırpılmış geri gelir", p7?.olcu === "M8 × 40" && p7.hammaddeAdi === "Paslanmaz A2" && p7.cins === "Cıvata");
  check("spec 0158 AC-71: boş alanın anahtarı gövdede yok", !("olcu" in p8) && !("hammaddeAdi" in p8) && !("cins" in p8));
}

// ── Spec 0157 R1/2, C7, C6/2 (AC-36, AC-42, AC-43): parçanın elle maliyetinin para birimi ve kuru kendi sütunlarında; lira parçada
// iki anahtar gövdede yok (gövde spec öncesiyle birebir); işlem kaleminin para birimi ve kuru ile geçmiş satırının döviz alanları JSON içinde
// aynen döner.
{
  const { GOVDE_GIRDISI } = require(path.join(root, "tests", "fixtures", "0097-govde-girdisi.cjs"));
  const once = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "0097-govde-once.json"), "utf8"));
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb(structuredClone(GOVDE_GIRDISI));
  check("spec 0157 AC-36: lira veride parçaların gövdesi spec öncesiyle birebir, iki anahtar yok", esit(dbmod.readBlobFromDb().parts, once.parts));
  const girdi = structuredClone(GOVDE_GIRDISI);
  Object.assign(girdi.parts[0], { maliyet: 120, maliyetParaBirimi: "USD", maliyetKuru: 50.370257,
    maliyetGecmisi: [{ gecerli: "", kurus: 500000 }, { gecerli: "2026-11-01", kurus: 604443, dovizTutar: 120, kur: 50.370257, paraBirimi: "USD" }] });
  Object.assign(girdi.parts[1], { maliyetParaBirimi: "", maliyetKuru: null, maliyetKalemleri: [{ tur: "islem", ad: "Kaplama", tutar: 33.33, paraBirimi: "EUR", kur: 41.1234 }, { tur: "islem", ad: "Büküm", tutar: 10 }] });
  dbmod.writeBlobToDb(girdi);
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const ps = ham.prepare(`SELECT id, maliyet, maliyetParaBirimi, maliyetKuru FROM parts`).all();
  ham.close();
  const r7 = ps.find(r => r.id === girdi.parts[0].id);
  check("spec 0157 AC-36 / AC-42: para birimi TEXT, kur REAL sütunda; boş değer NULL", r7?.maliyetParaBirimi === "USD" && r7.maliyetKuru === 50.370257 && r7.maliyet === 120
    && ps.filter(r => r.id !== r7.id).every(r => r.maliyetParaBirimi === null && r.maliyetKuru === null));
  dbmod.migrateFromJsonIfNeeded();
  const c = dbmod.readBlobFromDb();
  const p0 = c.parts.find(p => p.id === girdi.parts[0].id); const p1 = c.parts.find(p => p.id === girdi.parts[1].id);
  check("spec 0157 AC-42: döviz maliyet üç alanla geri gelir", p0?.maliyet === 120 && p0.maliyetParaBirimi === "USD" && p0.maliyetKuru === 50.370257);
  check("spec 0157 AC-41: geçmiş satırının döviz alanları JSON'da aynen döner", esit(p0.maliyetGecmisi, girdi.parts[0].maliyetGecmisi));
  check("spec 0157 AC-42: boş alanın anahtarı gövdede yok", !("maliyetParaBirimi" in p1) && !("maliyetKuru" in p1));
  check("spec 0157 AC-43: işlem kaleminin para birimi ve kuru JSON'da aynen döner", esit(p1.maliyetKalemleri, girdi.parts[1].maliyetKalemleri));
}

// ── Spec 0166: tarihli firma kimliği (AC-1, AC-7, AC-8, AC-43) ──
{
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  const tabanFirma = { name: "Altuntaş Makina", evrakFirmaAdi: "Altuntaş Makina Sanayi", city: "Konya" };
  dbmod.writeBlobToDb({ customers: [], factory: { ...tabanFirma } });
  let b = dbmod.readBlobFromDb();
  check("spec 0166 AC-8 / AC-43: kimlik geçmişi yokken gövdede anahtar yok (null da değil)", b.factory && !("kimlikGecmisi" in b.factory));
  dbmod.writeBlobToDb({ customers: [], factory: { ...tabanFirma, kimlikGecmisi: [] } });
  b = dbmod.readBlobFromDb();
  check("spec 0166 AC-8: boş liste NULL yazılır, okumada anahtar yok", !("kimlikGecmisi" in b.factory));
  const liste = [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }, { from: "2027-01-01", unvan: "Altuntaş Makina Sanayi Ltd. Şti.", tur: "ltd" },
    { from: "2028-06-01", unvan: "Altuntaş Makina A.Ş.", tur: "as" }];
  dbmod.writeBlobToDb({ customers: [], factory: { ...tabanFirma, kimlikGecmisi: liste } });
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const satir = ham.prepare(`SELECT kimlikGecmisi FROM factory WHERE id = 1`).get();
  ham.close();
  check("spec 0166 AC-1: kimlik geçmişi factory tablosunun JSON sütununda", esit(JSON.parse(satir?.kimlikGecmisi || "null"), liste));
  dbmod.migrateFromJsonIfNeeded();
  b = dbmod.readBlobFromDb();
  check("spec 0166 AC-1 / AC-7: üç satır, üç şirket türü aynen döner", esit(b.factory.kimlikGecmisi, liste));
  check("spec 0166 C4: firma kaydının unvan alanları yerinde", b.factory.name === "Altuntaş Makina" && b.factory.evrakFirmaAdi === "Altuntaş Makina Sanayi");
}

// ── Spec 0167: vergi dönemleri ve vergi ayarı (C7, C8, AC-14, AC-51, AC-84) ──
{
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb({ customers: [], appSettings: { kdvRate: 20 } });
  let b = dbmod.readBlobFromDb();
  check("spec 0167 AC-51: dönemsiz ve ayarsız gövdede vergiAyarlari anahtarı yok, vergiDonemleri boş", !("vergiAyarlari" in b.appSettings) && esit(b.vergiDonemleri, []));
  const tam = { id: 801, ad: "2026 Yıllık", tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12",
    girdiler: { mali: { kkeg: "7.500" }, taksit: { sayi: "2", vadeler: ["2027-03-31", "2027-07-31"] } }, taksitOdemeleri: { t1: "2027-03-30" },
    kapanis: { kapanisGunu: "2027-01-10", tur: "sahis", karK: 12345, taksitler: [{ id: "t1", sira: 1, vade: "2027-03-31", tutarK: 100 }] } };
  const sade = { id: 802, tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03" };
  const cop = { id: 803, tur: "gecici", baslangicAy: "2026-04", bitisAy: "2026-06", deletedAt: "2026-10-01T09:00:00.000Z" };
  const ayar = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 158000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25 } }] };
  dbmod.writeBlobToDb({ customers: [], vergiDonemleri: [tam, sade, cop], appSettings: { kdvRate: 20, vergiAyarlari: ayar } });
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const r = ham.prepare(`SELECT * FROM vergi_donemleri WHERE id = 802`).get();
  const ay = ham.prepare(`SELECT vergiAyarlari FROM app_settings WHERE id = 1`).get();
  ham.close();
  check("spec 0167 C7: sade dönemin JSON alanları NULL", r && r.girdiler === null && r.taksitOdemeleri === null && r.kapanis === null && r.ad === null);
  check("spec 0167 C8: vergi ayarı app_settings JSON sütununda", esit(JSON.parse(ay?.vergiAyarlari || "null"), ayar));
  dbmod.migrateFromJsonIfNeeded();
  b = dbmod.readBlobFromDb();
  const sirali = (o) => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  // spec 0178 ile (R17): `taksitOdemeleri` ölü sütun; ne yazılır ne okunur, öteki alanlar birebir.
  const { taksitOdemeleri: _olu, ...tamSiz } = tam;
  check("spec 0167 AC-67: dolu dönem (girdiler, kapanış) birebir geri gelir", esit(sirali(b.vergiDonemleri.find(d => d.id === 801)), sirali(tamSiz)));
  check("spec 0178 R17: taksitOdemeleri gövdede yok", !("taksitOdemeleri" in b.vergiDonemleri.find(d => d.id === 801)));
  check("spec 0167 C7: sade dönemin gövdesinde boş anahtar yok", esit(sirali(b.vergiDonemleri.find(d => d.id === 802)), sirali(sade)));
  check("spec 0167 AC-14: çöpteki dönemin damgası korunur", b.vergiDonemleri.find(d => d.id === 803)?.deletedAt === cop.deletedAt);
  check("spec 0167 C8: vergi ayarı birebir döner", esit(b.appSettings.vergiAyarlari, ayar));
  dbmod.writeBlobToDb({ customers: [], vergiDonemleri: [sade], appSettings: { kdvRate: 20, vergiAyarlari: undefined } });
  b = dbmod.readBlobFromDb();
  check("spec 0167 AC-84: boşalan vergi ayarı NULL yazılır, gövdede anahtar yok", !("vergiAyarlari" in b.appSettings));
  dbmod.writeBlobToDb({ customers: [] });
  b = dbmod.readBlobFromDb();
  check("spec 0167 AC-84 (db): bölümü göndermeyen yazım dönem listesini silmez", b.vergiDonemleri.length === 1 && b.vergiDonemleri[0].id === 802);
}

// ── Spec 0178 R8, R17, AC-31: giderler.vergiDonemId/vergiTaksitId; vergi dışı kalemin gövdesi değişmez; ölü sütun yazılmaz ──
{
  const vk = { id: 9301, tarih: "2026-05-10", turId: 5, tutar: 4000, kdvOrani: 0, aciklama: "Vergi", vergiDonemId: 11, vergiTaksitId: "t1" };
  const nk = { id: 9302, tarih: "2026-05-11", turId: 5, tutar: 10, kdvOrani: 0, aciklama: "Düz" };
  dbmod.writeBlobToDb({ customers: [], giderler: [vk, nk], vergiDonemleri: [{ id: 11, tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03", taksitOdemeleri: { t1: "2026-05-10" } }] });
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const kol = ham.prepare(`PRAGMA table_info(giderler)`).all().map(c => c.name);
  const dr = ham.prepare(`SELECT taksitOdemeleri FROM vergi_donemleri WHERE id = 11`).get();
  const nr = ham.prepare(`SELECT vergiDonemId, vergiTaksitId FROM giderler WHERE id = 9302`).get();
  ham.close();
  check("spec 0178 R8: giderler iki sütunu taşır", kol.includes("vergiDonemId") && kol.includes("vergiTaksitId"));
  check("spec 0178 R17: ölü sütuna yazılmaz", dr && dr.taksitOdemeleri === null);
  check("spec 0178 C6: vergi dışı kalemde iki sütun NULL", nr && nr.vergiDonemId === null && nr.vergiTaksitId === null);
  dbmod.migrateFromJsonIfNeeded();
  const b = dbmod.readBlobFromDb();
  const v = b.giderler.find(k => k.id === 9301), n = b.giderler.find(k => k.id === 9302);
  check("spec 0178 R8: bağ birebir döner", v?.vergiDonemId === 11 && v?.vergiTaksitId === "t1");
  check("spec 0178 AC-31: vergi dışı kalemin gövdesinde iki anahtar yok", n && !("vergiDonemId" in n) && !("vergiTaksitId" in n));
}

// ── Spec 0171: satıştan iade (C6, C12; AC-34, AC-39): iade tablosu, stok ve hareket iade bağı ──
{
  const sirali = (x) => (Array.isArray(x) ? x.map(sirali) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sirali(x[k])])) : x);
  const esit = (a, c) => JSON.stringify(sirali(a)) === JSON.stringify(sirali(c));
  dbmod.writeBlobToDb({ customers: [] });
  let b = dbmod.readBlobFromDb();
  check("spec 0171: iadesiz gövdede iade bölümü boş liste", esit(b.iadeler, []));
  const i1 = { id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", paraBirimi: "TRY", neden: "Arıza",
    donmus: { faturaTipi: "Faturalı Yurtiçi", matrah: 90000, netTutar: 100000, toplamKdv: 18000, bizKdv: 18000, tevkifat: 0, ciro: 118000 } };
  const i2 = { id: 9002, satisTur: "makina", satisId: 812, tarih: "2026-09-16", paraBirimi: "USD", kur: 41.25, donmus: { netTutar: 1000 }, deletedAt: "2026-09-20T00:00:00Z" };
  const st = { id: 7998, model: "AK100", serialNo: "S-811", addedDate: "2026-09-15", iadeId: 9001, parcalar: [] };
  const st2 = { id: 7997, model: "AK100", serialNo: "S-1", addedDate: "2026-09-15", parcalar: [] };
  const hr = { id: 1, tur: "iadeOdemesi", tarih: "2026-09-16", tutar: 5000, hesapId: 51, iadeId: 9001 };
  dbmod.writeBlobToDb({ customers: [], iadeler: [i1, i2], stock: [st, st2], hesapHareketleri: [hr] });
  dbmod.close();
  dbmod.migrateFromJsonIfNeeded();
  b = dbmod.readBlobFromDb();
  check("spec 0171 AC-34: iade kaydı birebir döner (donmus JSON, kur, çöp damgası)", esit(b.iadeler.find(x => x.id === 9001), i1) && esit(b.iadeler.find(x => x.id === 9002), i2));
  check("spec 0171 C12: stok satırının iadeId'si döner; iadesiz satırda anahtar yok", b.stock.find(x => x.id === 7998)?.iadeId === 9001 && !("iadeId" in b.stock.find(x => x.id === 7997)));
  check("spec 0171 R23/2: geri ödeme hareketi iadeId ile döner", b.hesapHareketleri.find(x => x.id === 1)?.iadeId === 9001 && b.hesapHareketleri.find(x => x.id === 1)?.tur === "iadeOdemesi");
  check("spec 0171 AC-39: iadeEdildi saklanmaz", !b.customers?.some?.(c => "iadeEdildi" in c));
  dbmod.writeBlobToDb({ customers: [] });
  b = dbmod.readBlobFromDb();
  check("spec 0171: bölümü göndermeyen yazım iade kayıtlarını silmez", b.iadeler.length === 2);
  dbmod.writeBlobToDb({ customers: [], iadeler: [], stock: [], hesapHareketleri: [] });
}

// ── Spec 0170: satışa bağlı olmayan gelirler ve gelir türleri (C3, R1, R2/3; AC-1, AC-12, AC-28, AC-32) ──
{
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb({ customers: [] });
  let b = dbmod.readBlobFromDb();
  check("spec 0170 AC-17: gelirsiz gövdede iki bölüm boş liste", esit(b.digerGelirler, []) && esit(b.gelirTurleri, []));
  const turler = [{ id: 901, ad: "SGK teşviki", karZararSatiri: "sgkTesvik" }, { id: 902, ad: "KOSGEB hibesi" }];
  const g1 = { id: 911, tarih: "2026-09-01", turId: 901, tutar: 26304.62, aciklama: "Ağustos" };
  const g2 = { id: 912, tarih: "2026-09-02", turId: 902, tutar: 5000 };
  // Okuma savunması (AC-12, AC-28): para birimi ya da KDV anahtarı taşıyan gövde yazılsa da sütunu yok, okunmaz.
  const g3 = { id: 913, tarih: "2026-09-03", turId: 902, tutar: 1, paraBirimi: "USD", kdvOrani: 20, deletedAt: "2026-09-04T00:00:00Z" };
  dbmod.writeBlobToDb({ customers: [], gelirTurleri: turler, digerGelirler: [g1, g2, g3] });
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const meta = ham.prepare(`SELECT value FROM meta WHERE key = 'gelirTurleri'`).get();
  const sutunlar = ham.prepare(`PRAGMA table_info(diger_gelirler)`).all().map(r => r.name);
  ham.close();
  check("spec 0170 R2/3: gelir türleri meta JSON satırında", esit(JSON.parse(meta?.value || "null"), turler));
  check("spec 0170 AC-28 / AC-32: tabloda para birimi ve KDV sütunu yok", esit(sutunlar, ["id", "tarih", "turId", "tutar", "aciklama", "deletedAt"]));
  dbmod.migrateFromJsonIfNeeded();
  b = dbmod.readBlobFromDb();
  check("spec 0170 AC-1: gelir kaydı birebir döner (boş açıklama gövdede yok)", esit(b.digerGelirler.find(x => x.id === 911), g1) && esit(b.digerGelirler.find(x => x.id === 912), g2));
  check("spec 0170 AC-12 / R6: para birimi ve KDV anahtarı okunmaz; çöp damgası korunur", esit(b.digerGelirler.find(x => x.id === 913), { id: 913, tarih: "2026-09-03", turId: 902, tutar: 1, deletedAt: "2026-09-04T00:00:00Z" }));
  check("spec 0170 R2: gelir türleri birebir döner", esit(b.gelirTurleri, turler));
  dbmod.writeBlobToDb({ customers: [] });
  b = dbmod.readBlobFromDb();
  check("spec 0170: bölümü göndermeyen yazım gelir kayıtlarını ve türlerini silmez", b.digerGelirler.length === 3 && b.gelirTurleri.length === 2);
  dbmod.writeBlobToDb({ customers: [], gelirTurleri: [], digerGelirler: [] });
  dbmod.close();
  const ham2 = new Database(dbYol);
  const meta2 = ham2.prepare(`SELECT value FROM meta WHERE key = 'gelirTurleri'`).get();
  ham2.close();
  check("spec 0170: boş tür listesi meta satırını siler", meta2 === undefined);
  dbmod.migrateFromJsonIfNeeded();
}

// ── Spec 0168: ortaklar listesi ve ortak cari hareketleri (C9, Karar 32, 37; AC-12, AC-31, AC-61) ──
{
  const esit = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  dbmod.writeBlobToDb({ customers: [] });
  let b = dbmod.readBlobFromDb();
  check("spec 0168 AC-31: ortaksız gövdede ortaklar boş liste", esit(b.ortaklar, []));
  const ortaklar = [{ id: 71, ad: "Ali Ortak", payOrani: 60 }, { id: 72, ad: "Veli Ortak" }];
  const oc = { id: 970, tur: "ortakCari", tarih: "2026-11-10", tutar: 4050, yon: "giren", ortakCariId: 71, hesapId: 2, dovizTutar: 100, kur: 40.5, paraBirimi: "USD", aciklama: "Sermaye" };
  const st = { id: 971, tur: "temettuStopaji", tarih: "2026-11-20", tutar: 1500, ortakCariId: 72, hesapId: null, odendi: false, vade: "2026-12-26", kaynak: "temettu:5", aciklama: "Temettü · 2025" };
  const stOd = { id: 972, tur: "temettuStopaji", tarih: "2026-12-01", tutar: 900, ortakCariId: 71, hesapId: 1, odendi: true, vade: "2026-12-26", kaynak: "temettu:5", aciklama: "Temettü · 2025" };
  const av = { id: 973, tur: "avans", tarih: "2026-11-10", tutar: 100, calisanId: 5, hesapId: null };
  dbmod.writeBlobToDb({ customers: [], ortaklar, hesapHareketleri: [oc, st, stOd, av] });
  const dbYol = dbmod.getDbPath();
  dbmod.close();
  const ham = new Database(dbYol);
  const meta = ham.prepare(`SELECT value FROM meta WHERE key = 'ortaklar'`).get();
  const avR = ham.prepare(`SELECT ortakCariId, vade, odendi FROM hesap_hareketleri WHERE id = 973`).get();
  ham.close();
  check("spec 0168 C9: ortaklar meta JSON satırında", esit(JSON.parse(meta?.value || "null"), ortaklar));
  check("spec 0168 C9: ortak dışı harekette üç yeni sütun NULL", avR && avR.ortakCariId === null && avR.vade === null && avR.odendi === null);
  dbmod.migrateFromJsonIfNeeded();
  b = dbmod.readBlobFromDb();
  const sirali = (o) => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  const bul = (id) => b.hesapHareketleri.find(m => m.id === id);
  check("spec 0168 AC-1: ortaklar birebir döner", esit(b.ortaklar, ortaklar));
  const okunan = bul(970) || {};
  check("spec 0168 AC-12: döviz ortak hareketi kuru ve yönüyle birebir döner", Object.keys(oc).every(k => esit(okunan[k], oc[k])));
  check("spec 0168 Karar 32: ödenmemiş stopaj odendi false ve vadesiyle döner", bul(971)?.odendi === false && bul(971)?.vade === "2026-12-26" && bul(971)?.ortakCariId === 72);
  check("spec 0168 Karar 32: ödenmiş stopaj odendi true döner", bul(972)?.odendi === true && bul(972)?.hesapId === 1);
  check("spec 0168 C9: ortak dışı hareketin gövdesinde yeni anahtar yok", !("ortakCariId" in bul(973)) && !("vade" in bul(973)) && !("odendi" in bul(973)));
  dbmod.writeBlobToDb({ customers: [] });
  b = dbmod.readBlobFromDb();
  check("spec 0168 AC-61: bölümü göndermeyen yazım ortak listesini silmez", esit(b.ortaklar, ortaklar));
  dbmod.writeBlobToDb({ customers: [], ortaklar: [] });
  dbmod.close();
  const ham2 = new Database(dbYol);
  const meta2 = ham2.prepare(`SELECT value FROM meta WHERE key = 'ortaklar'`).get();
  ham2.close();
  check("spec 0168 Karar 37: boş liste meta satırını siler", meta2 === undefined);
  dbmod.migrateFromJsonIfNeeded();
  b = dbmod.readBlobFromDb();
  check("spec 0168 Karar 37: boş listede gövde boş dizi", esit(b.ortaklar, []));
}

fs.rmSync(tmpDir, { recursive: true, force: true });
if (fail) { console.error(`${fail} kontrol BASARISIZ`); process.exit(1); }
console.log("TUM KONTROLLER GECTI");
process.exit(0);
