// ── SQLite depolama katmanı (data.json'dan tek seferlik geçiş + okuma/yazma) ──
// crm:load/crm:save'in arkasında çalışır; renderer hiçbir şey bilmez, aynı blob şeklini görür.
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { app, safeStorage } = require("electron");

// Şifreli-yetenekli sürüm (better-sqlite3-multiple-ciphers, SQLCipher uyumlu) önce denenir;
// yoksa şifrelemesiz better-sqlite3'e düşülür. API aynıdır (drop-in).
let Database = null;
let dbEncryptable = false; // true → şifreli-yetenekli build yüklendi
try {
  Database = require("better-sqlite3-multiple-ciphers");
  dbEncryptable = true;
} catch (errMc) {
  try {
    Database = require("better-sqlite3");
    console.warn("better-sqlite3-multiple-ciphers yok; şifrelemesiz better-sqlite3 kullanılıyor:", errMc.message);
  } catch (err) {
    console.error("SQLite native modülü yüklenemedi, eski JSON depolamaya devam ediliyor:", err);
  }
}

let db = null;
let active = false;

const getJsonPath = () => path.join(app.getPath("userData"), "data.json");
const getDbPath = () => path.join(app.getPath("userData"), "data.db");
const getTmpDbPath = () => path.join(app.getPath("userData"), "data.db.tmp-migrating");
const getMigratedBackupPath = () => path.join(app.getPath("userData"), "data.migrated-backup.json");
const getFailMarkerPath = () => path.join(app.getPath("userData"), "data.migration-failed.json");
const getDbKeyPath = () => path.join(app.getPath("userData"), "db-key.enc");

// ── Veritabanı şifreleme anahtarı (at-rest) ──────────────────────────────────
// DB, AES ile şifreli tutulur (SQLCipher uyumlu). Anahtar OS anahtarlığında (safeStorage:
// Windows DPAPI / macOS Keychain) şifreli bir dosyada durur; ne DB'de ne düz dosyada bırakılır.
// safeStorage yoksa (nadir) şifreleme devre dışı kalır ve DB düz kalır (eski davranış) —
// anahtarı güvenli saklayamadan şifrelemek yanıltıcı olurdu.
let cachedDbKey; // undefined: hesaplanmadı, null: şifreleme yok, string: anahtar
function getDbKey() {
  if (cachedDbKey !== undefined) return cachedDbKey;
  if (!dbEncryptable) return (cachedDbKey = null);
  let canEncrypt;
  try { canEncrypt = !!safeStorage?.isEncryptionAvailable?.(); } catch { canEncrypt = false; }
  if (!canEncrypt) return (cachedDbKey = null);
  const p = getDbKeyPath();
  try {
    if (fs.existsSync(p)) return (cachedDbKey = safeStorage.decryptString(fs.readFileSync(p)));
  } catch (e) { console.error("[db] şifreleme anahtarı okunamadı:", e.message); }
  const key = crypto.randomBytes(32).toString("hex");
  try { fs.writeFileSync(p, safeStorage.encryptString(key)); cachedDbKey = key; }
  catch (e) { console.error("[db] anahtar kaydedilemedi, şifreleme devre dışı:", e.message); cachedDbKey = null; }
  return cachedDbKey;
}

// Şifreli-yetenekli açılış: anahtar varsa PRAGMA key uygular (yeni dosyayı şifreli oluşturur,
// var olan şifreliyi açar). Anahtar hex olduğundan enjeksiyon riski yok.
function openDb(dbPath) {
  const conn = new Database(dbPath);
  const key = getDbKey();
  if (key) conn.pragma(`key='${key}'`);
  return conn;
}

// Var olan DÜZ bir data.db'yi yerinde şifreler (tek seferlik geçiş). Zaten şifreliyse dokunmaz.
function ensureEncrypted(dbPath) {
  const key = getDbKey();
  if (!key) return; // şifreleme kapalı → düz kalır (eski davranış)
  const conn = new Database(dbPath);
  let plaintext;
  try { conn.prepare("SELECT count(*) FROM sqlite_master").get(); plaintext = true; } // anahtarsız okunabiliyorsa düz
  catch { plaintext = false; } // okunamadı → zaten şifreli (ya da bozuk; açılış aşaması ele alır)
  try {
    if (plaintext) {
      try { fs.copyFileSync(dbPath, dbPath + ".pre-encrypt.bak"); } catch { /* yedek başarısız → yine de dene */ }
      // rekey WAL journal modunda desteklenmiyor ("Rekeying is not supported in WAL journal mode").
      // Önce rollback journal'a geç (bu WAL'ı checkpoint'ler); rekey sonrası açılışta openDb + WAL geri döner.
      try { conn.pragma("journal_mode = DELETE"); } catch { /* yoksay */ }
      conn.pragma(`rekey='${key}'`); // yerinde şifrele
      console.log("[db] mevcut veritabanı at-rest şifrelendi.");
    }
  } finally {
    try { conn.close(); } catch { /* yoksay */ }
  }
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
-- Hız sınırı sayaçları (login brute-force): sunucu yeniden başlasa da kilit korunsun diye kalıcı.
CREATE TABLE IF NOT EXISTS rate_limit (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT, phone TEXT, email TEXT, adres TEXT, city TEXT, ilce TEXT, country TEXT,
  yetkili1Ad TEXT, yetkili1Tel TEXT, yetkili2Ad TEXT, yetkili2Tel TEXT,
  contact TEXT, aciklama TEXT,
  model TEXT, serialNo TEXT, kalipCapi TEXT, seriNoBekliyor INTEGER,
  satisYapan TEXT, installDate TEXT, warrantyEnd TEXT,
  faturali TEXT, faturaBedeli REAL, fabrikaSatisBedeli REAL, komisyon REAL, currency TEXT,
  kalanBorc REAL, isResale INTEGER, prevOwners TEXT,
  kalip TEXT, kalipSayisi INTEGER, extraKalipFiyati TEXT, deletedAt TEXT,
  bantlar TEXT,
  konveyorSacId TEXT, bantSecimiId TEXT, sourceStockId INTEGER,
  fromTeklifId INTEGER,
  odemePlani TEXT,
  brutKg REAL,
  tipSecimleri TEXT,
  satisKuru REAL, uretimTarihi TEXT, partiId INTEGER,
  tevkifatli INTEGER, tevkifatPay INTEGER, tevkifatPayda INTEGER, ihracKayitli INTEGER,
  kdvIstisnali INTEGER, tesvikBelgeNo TEXT,
  makinaDurumu TEXT, faturaTarihi TEXT
);

CREATE TABLE IF NOT EXISTS gorusmeler (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  tarih TEXT, tur TEXT, notField TEXT,
  takipTarihi TEXT, tamamlandi INTEGER, kullanici TEXT, deletedAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_gorusmeler_customer ON gorusmeler(customer_id);

CREATE TABLE IF NOT EXISTS dosyalar (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  dealer_id INTEGER,
  refType TEXT, refId INTEGER,
  ad TEXT, dosyaAdi TEXT, boyut INTEGER, tur TEXT,
  tarih TEXT, ekleyen TEXT, aciklama TEXT, deletedAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_dosyalar_customer ON dosyalar(customer_id);

CREATE TABLE IF NOT EXISTS customer_kaliplar (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  ad TEXT, olcu TEXT, fiyat REAL, part_sale_id INTEGER, sort_order INTEGER,
  uretimFormGonder INTEGER, uretimFormId INTEGER, kalipDurumu TEXT
);
CREATE INDEX IF NOT EXISTS idx_kaliplar_customer ON customer_kaliplar(customer_id);

CREATE TABLE IF NOT EXISTS dealers (
  id INTEGER PRIMARY KEY,
  name TEXT, contact TEXT, phone TEXT, email TEXT, adres TEXT, country TEXT, city TEXT, ilce TEXT, note TEXT,
  bayiMi INTEGER, anlasmaliServisMi INTEGER, deletedAt TEXT
);

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  type TEXT, repairPlace TEXT, date TEXT, tech TEXT, yapilanIsler TEXT, musteriTalimati TEXT, fabrikaNotu TEXT,
  servisUcreti REAL, currency TEXT, faturaTipi TEXT, odendi INTEGER,
  degisenParcalar TEXT, parcaUcretsizMi INTEGER, parcaUcreti REAL, parcaCurrency TEXT, parcaGarantiDisi INTEGER,
  islemFirma TEXT, parcaAltuntastanMi INTEGER, deletedAt TEXT,
  islemFirmaAd TEXT, islemFirmaYetkili TEXT, islemFirmaTel TEXT, islemFirmaUlke TEXT, islemFirmaSehir TEXT, islemFirmaAdres TEXT,
  durum TEXT, panoGizli INTEGER,
  fabrikaGirisZamani TEXT, bakimBaslangicZamani TEXT, bitisZamani TEXT,
  yontem TEXT, vadeTarihi TEXT, tahsilEdildi INTEGER, taksitSayisi INTEGER, kartKomisyonu TEXT,
  tahsilatTarihi TEXT, hesapId INTEGER,
  tevkifatli INTEGER, tevkifatPay INTEGER, tevkifatPayda INTEGER,
  atolyeKaliplari TEXT,
  kalipFabrikaTeslim INTEGER, kalipKargoFirma TEXT, kalipKargoTakipNo TEXT, kalipKargoTarih TEXT, kalipKargoSorumlusu TEXT,
  faturaTarihi TEXT
);
CREATE INDEX IF NOT EXISTS idx_services_customer ON services(customer_id);

CREATE TABLE IF NOT EXISTS stock (
  id INTEGER PRIMARY KEY, model TEXT, serialNo TEXT, addedDate TEXT, note TEXT, parcalar TEXT, deletedAt TEXT, uretimTarihi TEXT, partiId INTEGER, uretimDurumu TEXT, kalipCapi TEXT
);

CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, content TEXT, updatedAt TEXT, olusturan TEXT, deletedAt TEXT);
CREATE TABLE IF NOT EXISTS parts (id INTEGER PRIMARY KEY, ad TEXT, adEN TEXT, kod TEXT, tanim TEXT, tanimEN TEXT, fiyatTRY REAL, fiyatUSD REAL, fiyatEUR REAL, models TEXT, deletedAt TEXT, tip TEXT, resim TEXT, maliyet REAL, hammaddeler TEXT, maliyetGecmisi TEXT, setIcerigi TEXT, malzemeSatiri TEXT, emniyetPayi REAL, fiyatKipi TEXT, karKati REAL, maliyetKalemleri TEXT, tedarikciId INTEGER, olcu TEXT, hammaddeAdi TEXT, cins TEXT, maliyetParaBirimi TEXT, maliyetKuru REAL);

CREATE TABLE IF NOT EXISTS part_stock (
  id INTEGER PRIMARY KEY,
  part_id INTEGER,
  miktar INTEGER,
  notlar TEXT,
  sonGuncelleme TEXT
);
CREATE TABLE IF NOT EXISTS part_stock_log (
  id INTEGER PRIMARY KEY,
  part_id INTEGER,
  miktar INTEGER,
  tip TEXT,
  referans_id INTEGER,
  tarih TEXT,
  notlar TEXT
);

CREATE TABLE IF NOT EXISTS part_sales (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  tur TEXT, ad TEXT, olcu TEXT, tarih TEXT, ucret REAL, currency TEXT,
  odendi INTEGER, faturaTipi TEXT, ucretsizMi INTEGER, batchId INTEGER, deletedAt TEXT,
  teklifId INTEGER, uretimFormGonder INTEGER, uretimFormId INTEGER,
  satisFirma TEXT, satisFirmaAd TEXT, satisFirmaYetkili TEXT, satisFirmaTel TEXT, satisFirmaUlke TEXT, satisFirmaSehir TEXT,
  kargoDurum TEXT, kargoFirma TEXT, kargoTakipNo TEXT, kargoTarih TEXT, kargoSorumlusu TEXT, panoDusmeZamani TEXT, panoGizli INTEGER, olusturmaZamani TEXT, fabrikaTeslim INTEGER, teslimSekli TEXT,
  teslimatFarkli INTEGER, teslimatAd TEXT, teslimatTel TEXT, teslimatAdres TEXT, teslimatUlke TEXT, teslimatSehir TEXT, teslimatIlce TEXT,
  yontem TEXT, vadeTarihi TEXT, tahsilEdildi INTEGER, taksitSayisi INTEGER, kartKomisyonu TEXT,
  tahsilatTarihi TEXT, teklifKalemId TEXT, hesapId INTEGER,
  tevkifatli INTEGER, tevkifatPay INTEGER, tevkifatPayda INTEGER, ihracKayitli INTEGER,
  kdvIstisnali INTEGER, tesvikBelgeNo TEXT,
  kalipDurumu TEXT, faturaTarihi TEXT
);
CREATE INDEX IF NOT EXISTS idx_partsales_customer ON part_sales(customer_id);

CREATE TABLE IF NOT EXISTS yedek_parca_satis (
  id INTEGER PRIMARY KEY,
  dealer_id INTEGER,
  musteri_id INTEGER, aliciTipi TEXT,
  partId INTEGER, miktar INTEGER, birimFiyat REAL, currency TEXT,
  tarih TEXT, odendi INTEGER, faturaTipi TEXT,
  kargoFirma TEXT, kargoTakipNo TEXT, kargoTarih TEXT, kargoDurum TEXT,
  kargoSorumlusu TEXT, panoDusmeZamani TEXT, olusturmaZamani TEXT,
  notlar TEXT, panoGizli INTEGER, batchId INTEGER, fabrikaTeslim INTEGER,
  disFirma INTEGER, disFirmaAd TEXT, disFirmaYetkili TEXT, disFirmaTel TEXT, disFirmaAdres TEXT, disFirmaUlke TEXT, disFirmaSehir TEXT,
  teslimatFarkli INTEGER, teslimatAd TEXT, teslimatTel TEXT, teslimatAdres TEXT, teslimatUlke TEXT, teslimatSehir TEXT, teslimatIlce TEXT,
  yontem TEXT, vadeTarihi TEXT, tahsilEdildi INTEGER, taksitSayisi INTEGER, kartKomisyonu TEXT, deletedAt TEXT,
  tahsilatTarihi TEXT, teklifId INTEGER, teklifKalemId TEXT, hesapId INTEGER,
  tevkifatli INTEGER, tevkifatPay INTEGER, tevkifatPayda INTEGER, ihracKayitli INTEGER, ucretsizMi INTEGER, faturaTarihi TEXT
);
CREATE TABLE IF NOT EXISTS yedek_parca_tahsis (
  id INTEGER PRIMARY KEY,
  satis_id INTEGER NOT NULL REFERENCES yedek_parca_satis(id),
  miktar INTEGER, customer_id INTEGER, serialNo TEXT, makinaSerbest TEXT, tarih TEXT, sort_order INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ypt_satis ON yedek_parca_tahsis(satis_id);

-- Gider kaydı (spec 0001). Model dağılım satırları kalemin alt kaydıdır (C12, plan K31):
-- yedek_parca_tahsis deseni, satır kendi id'sini taşımaz, kalemle birlikte silinip yeniden yazılır.
CREATE TABLE IF NOT EXISTS giderler (
  id INTEGER PRIMARY KEY,
  tarih TEXT, turId INTEGER, aciklama TEXT, tedarikciId INTEGER,
  tutar REAL, kdvOrani REAL, odemeYontemi TEXT, sonOdemeTarihi TEXT, odendi INTEGER, odemeTarihi TEXT,
  stopajOrani REAL, girisYonu TEXT, netTutar REAL,
  calisanId INTEGER, calisanAd TEXT, resmiTutar REAL, eldenTutar REAL,
  tanimId INTEGER, donem TEXT,
  atamaTur TEXT, makinaTur TEXT, makinaId INTEGER,
  deletedAt TEXT, kdvYonu TEXT, sgkTutar REAL, yolParasi REAL, dagitimAy INTEGER,
  tevkifatli INTEGER, tevkifatPay INTEGER, tevkifatPayda INTEGER,
  kisitliGider INTEGER, indirilebilirOran INTEGER,
  dovizTutar REAL, kur REAL, paraBirimi TEXT, vergiDonemId INTEGER, vergiTaksitId TEXT,
  faturasiz INTEGER
);
CREATE TABLE IF NOT EXISTS gider_model_satirlari (
  id INTEGER PRIMARY KEY,
  gider_id INTEGER NOT NULL REFERENCES giderler(id),
  modelAd TEXT, birimMaliyet REAL, adet INTEGER, sort_order INTEGER
);
CREATE INDEX IF NOT EXISTS idx_gms_gider ON gider_model_satirlari(gider_id);
-- Personel ek ödemeleri (spec 0023 C7): fazla mesai, prim, ikramiye. Kimliksiz alt satır (model satırları deseni),
-- kalemle birlikte silinip yeniden yazılır. Ad bilinçli: "mesai" sözcüğü servis işçilik süresine ayrılmış (R10).
CREATE TABLE IF NOT EXISTS gider_ek_odemeleri (
  id INTEGER PRIMARY KEY,
  gider_id INTEGER NOT NULL REFERENCES giderler(id),
  tur TEXT, aciklama TEXT, resmiTutar REAL, eldenTutar REAL, sort_order INTEGER
);
CREATE INDEX IF NOT EXISTS idx_geo_gider ON gider_ek_odemeleri(gider_id);
-- Gider ödeme satırları (spec 0021 C8, plan T1/T2): taksitler ve kiranın iki ödeme hedefi. Satır tek tek
-- işaretlendiği için KALICI kimlik taşır, ama kimlik birincil anahtar DEĞİLDİR (taksit_id sütunu): birincil anahtar
-- SQLite'ın rowid'i, satırlar kalemle birlikte silinip yeniden yazılır (yedek_parca_tahsis rowid çakışması dersi).
CREATE TABLE IF NOT EXISTS gider_taksitleri (
  id INTEGER PRIMARY KEY,
  gider_id INTEGER NOT NULL REFERENCES giderler(id),
  taksit_id INTEGER, hedef TEXT, sira INTEGER, vade TEXT, tutar REAL, odendi INTEGER, odemeTarihi TEXT, sort_order INTEGER
);
CREATE INDEX IF NOT EXISTS idx_gtk_gider ON gider_taksitleri(gider_id);
CREATE TABLE IF NOT EXISTS gider_tanimlari (
  id INTEGER PRIMARY KEY,
  turId INTEGER, ad TEXT, tutar REAL, kdvOrani REAL, baslangicAy TEXT, bitisAy TEXT,
  calisanId INTEGER, girisYonu TEXT, tedarikciId INTEGER, odemeYontemi TEXT,
  atamaTur TEXT, makinaTur TEXT, makinaId INTEGER, modelSatirlari TEXT,
  uretilenAylar TEXT, kapatildi INTEGER, kdvYonu TEXT, dagitimAy INTEGER,
  tevkifatli INTEGER, tevkifatPay INTEGER, tevkifatPayda INTEGER, deletedAt TEXT,
  kisitliGider INTEGER, indirilebilirOran INTEGER, faturasiz INTEGER
);
-- Üretim partileri (spec 0022): maliyet dağıtımının tabanı; kalıcı silme (tedarikçi deseni). Makina bağı
-- stock.partiId / customers.partiId (satışta damgalanır). kapanisOrtaklari: kapanıştaki ay ortakları (JSON, R15).
CREATE TABLE IF NOT EXISTS uretim_partileri (
  id INTEGER PRIMARY KEY,
  ad TEXT, baslangicAy TEXT, bitisAy TEXT, aciklama TEXT, kapanmaZamani TEXT, kapanisOrtaklari TEXT, deletedAt TEXT, planlananAdetler TEXT, kapanisGenelHavuzlari TEXT, kapanisMaliyeti TEXT
);
-- Kasa (spec 0024 A): hesaplar ve hesap hareketleri. Bakiye saklanmaz, hareketlerden türetilir (C1).
-- Hareket türleri: "odeme" (gider ödemesi: giderId, taksitId?; tamKapatir = göçten gelen tam kapatma) ve "virman".
-- gocKaynak: göç izinin anahtarı ("gider:ID" / "taksit:GID:TID"); göç tekrarında ikinci kayıt üretilmez (AC-22).
CREATE TABLE IF NOT EXISTS cekler (
  id INTEGER PRIMARY KEY,
  paymentId INTEGER, no TEXT, banka TEXT, kesideci TEXT, tur TEXT, durum TEXT, gecmis TEXT,
  yon TEXT, tutar REAL, currency TEXT, vadeTarihi TEXT, tarih TEXT, kimden TEXT, customerId INTEGER,
  alacakliTur TEXT, alacakliId INTEGER, alacakliAd TEXT, hesapId INTEGER, aciklama TEXT, deletedAt TEXT
);
CREATE TABLE IF NOT EXISTS kasa_hesaplari (
  id INTEGER PRIMARY KEY,
  ad TEXT, tur TEXT, paraBirimi TEXT, acilisBakiyesi REAL, acilisTarihi TEXT, kapali INTEGER, deletedAt TEXT
);
CREATE TABLE IF NOT EXISTS hesap_hareketleri (
  id INTEGER PRIMARY KEY,
  tur TEXT, tarih TEXT, tutar REAL, yontem TEXT, hesapId INTEGER, karsiHesapId INTEGER, giderId INTEGER, taksitId INTEGER,
  tamKapatir INTEGER, kaynak TEXT, gocKaynak TEXT, aciklama TEXT, calisanId INTEGER, deletedAt TEXT, yon TEXT,
  dovizTutar REAL, kur REAL, paraBirimi TEXT, karsiTutar REAL, karsiParaBirimi TEXT, tedarikciId INTEGER, ortakCariId INTEGER, vade TEXT, odendi INTEGER
);
-- Spec 0058 R11, C2: kasa iş listesinden kapsam dışı bırakılan kayıtlar; tek liste, kayda kimlikle bağlı.
CREATE TABLE IF NOT EXISTS kasa_kapsam_disi (
  id INTEGER PRIMARY KEY,
  tur TEXT, kaynak TEXT, kayitId INTEGER, zaman TEXT
);
CREATE TABLE IF NOT EXISTS tedarikciler (
  id INTEGER PRIMARY KEY,
  ad TEXT, yetkili TEXT, telefon TEXT, eposta TEXT, vergiDairesi TEXT, vergiNo TEXT, adres TEXT, notField TEXT, deletedAt TEXT, hammadde INTEGER
);
-- Spec 0132 C5, C5/2: malzeme kataloğu. bantlar ve fiyatGecmisi JSON; boş alan okumada gövdeye yazılmaz (AC-61).
-- Spec 0167: vergi dönemleri (Kâr ve Vergi). Kullanıcı girdileri tek JSON (girdiler), taksit ödeme işaretleri ayrı JSON
-- (taksitOdemeleri, kapanıştan etkilenmez), kapanış görüntüsü JSON (kapanis, kapanisGunu markörü). Çöp kutusuna gider.
-- Spec 0170 C3, C9: satışa bağlı olmayan gelirler (SGK teşviki, hibe, prim). Yalnız TL, KDV alanı yok (R1, R4); çöp kutusuna gider.
CREATE TABLE IF NOT EXISTS diger_gelirler (
  id INTEGER PRIMARY KEY,
  tarih TEXT, turId INTEGER, tutar REAL, aciklama TEXT, deletedAt TEXT
);
-- Spec 0171 C6, C12: satıştan iade (yalnız makina). Satış bağı satisTur + satisId; satıştan dondurulan kural ve tutarlar tek
-- JSON (donmus, R6/2). Çöp kutusuna gider.
CREATE TABLE IF NOT EXISTS iadeler (
  id INTEGER PRIMARY KEY,
  satisTur TEXT, satisId INTEGER, tarih TEXT, paraBirimi TEXT, kur REAL, neden TEXT, aciklama TEXT, donmus TEXT, deletedAt TEXT
);
CREATE TABLE IF NOT EXISTS vergi_donemleri (
  id INTEGER PRIMARY KEY,
  ad TEXT, tur TEXT, baslangicAy TEXT, bitisAy TEXT, girdiler TEXT, taksitOdemeleri TEXT, kapanis TEXT, deletedAt TEXT
);
CREATE TABLE IF NOT EXISTS malzemeler (
  id INTEGER PRIMARY KEY,
  ad TEXT, alasim TEXT, ozgulAgirlik REAL, kiloFiyati REAL, paraBirimi TEXT, kur REAL, bantlar TEXT, boyFiyati REAL, geldigiBoy REAL,
  tedarikciId INTEGER, asgariSiparis REAL, fire REAL, fiyatGecmisi TEXT, deletedAt TEXT, emniyetPayi REAL, fireBantlari TEXT
);
-- Spec 0137 R27: dış işlem kataloğu. Spec 0138 R17, Karar 30: ÖLÜ TABLO. Ne okunur ne yazılır; satırlar yerinde durur (güncellenmemiş
-- istemci boşaltamasın, geri dönüş yolu açık kalsın). Yalnız bir kerelik göç okur (disIslemGocu).
CREATE TABLE IF NOT EXISTS dis_islemler (
  id INTEGER PRIMARY KEY,
  ad TEXT, birim TEXT, birimFiyati REAL, paraBirimi TEXT, kur REAL, tedarikciId INTEGER, fiyatGecmisi TEXT, deletedAt TEXT
);
-- Spec 0082 R6, X1: ölü tablo. Ne okunur ne yazılır; satırlar yerinde durur (güncellenmemiş istemci boşaltamasın).
CREATE TABLE IF NOT EXISTS standart_giderler (
  id INTEGER PRIMARY KEY,
  grupId INTEGER, ad TEXT, tutar REAL, baslangicAy TEXT, bitisAy TEXT, deletedAt TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  tarih TEXT, tutar REAL, currency TEXT, note TEXT,
  yontem TEXT, vadeTarihi TEXT, tahsilEdildi INTEGER, taksitSayisi INTEGER, kartKomisyonu TEXT, deletedAt TEXT, hesapId INTEGER, kur REAL
);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id);

CREATE TABLE IF NOT EXISTS kalip_defs (id INTEGER PRIMARY KEY, ad TEXT, deletedAt TEXT, kod TEXT, urunAdi TEXT, urunAdiEN TEXT, tanim TEXT, tanimEN TEXT, resim TEXT);
CREATE TABLE IF NOT EXISTS standard_models (model TEXT PRIMARY KEY, sogutma TEXT, kapasite TEXT, kalip TEXT, kompresor TEXT, tanim TEXT, tanimEN TEXT, defaultParcalar TEXT, defaultBantlar TEXT, urunAdi TEXT, urunAdiEN TEXT, resim TEXT, ekMaliyetler TEXT, karKatsayisi REAL, kalipListeFiyati REAL);
CREATE TABLE IF NOT EXISTS custom_models (model TEXT PRIMARY KEY, sogutma TEXT, kapasite TEXT, kalip TEXT, kompresor TEXT, deletedAt TEXT, tanim TEXT, tanimEN TEXT, defaultParcalar TEXT, defaultBantlar TEXT, urunAdi TEXT, urunAdiEN TEXT, resim TEXT, ekMaliyetler TEXT, karKatsayisi REAL, kalipListeFiyati REAL);
CREATE TABLE IF NOT EXISTS teklifler (
  id INTEGER PRIMARY KEY,
  type TEXT, no TEXT, tarih TEXT, dil TEXT, currency TEXT,
  customer_id INTEGER,
  firma TEXT, yetkili TEXT, tel TEXT, vergiNo TEXT, vergiDairesi TEXT, adres TEXT,
  email TEXT, authority TEXT, forwarder TEXT,
  satirlar TEXT,
  iskonto REAL, kdvOrani REAL,
  odemeSekli TEXT, teslimSekli TEXT, teslimSuresi TEXT, teslimTarihi TEXT,
  notField TEXT, ek TEXT, teklifGecerlilik TEXT, kur TEXT, kurRate TEXT,
  teslimYeri TEXT, gtipNo TEXT,
  durum TEXT, createdAt TEXT, deletedAt TEXT,
  parentTeklifId INTEGER,
  satisTamam INTEGER, tur TEXT, country TEXT, city TEXT, modelYiliDegeri TEXT, customFieldValues TEXT,
  takipKapali INTEGER,
  aliciTipi TEXT, dealer_id INTEGER, nihaiMusteriId INTEGER, uretilenKalemler TEXT
);

CREATE TABLE IF NOT EXISTS factory (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT, contact TEXT, phone TEXT, email TEXT, adres TEXT, country TEXT, city TEXT, ilce TEXT, note TEXT, bankaAdi TEXT, hesapAdi TEXT, swift TEXT, ibanTL TEXT, ibanEUR TEXT, ibanUSD TEXT, gtipNo TEXT, bankalar TEXT, evrakFirmaAdi TEXT, web TEXT, faturaFirmaAdi TEXT, haritaKonum TEXT, kimlikGecmisi TEXT);
CREATE TABLE IF NOT EXISTS app_settings (id INTEGER PRIMARY KEY CHECK (id = 1), autoBackup INTEGER, backupFolder TEXT, frequency TEXT, lastBackup TEXT, kdvRate REAL, kdvRates TEXT, kaseResmi TEXT, pinnedPartIds TEXT, evrakFormConfig TEXT, calismaSaatleri TEXT, servisAlarm TEXT, krediKartiKomisyonlari TEXT, musteriSutunlari TEXT, analizGizliModeller TEXT, giderAyarlari TEXT, maliyetAyarlari TEXT, uretimdeOlmayanModeller TEXT, fiyatAyarlari TEXT, cinsSirasi TEXT, vergiAyarlari TEXT, faturaTarihiEsikAy TEXT);

CREATE TABLE IF NOT EXISTS faturalar (
  id INTEGER PRIMARY KEY,
  no TEXT, tarih TEXT, firma TEXT, adres TEXT, ulke TEXT, sehir TEXT,
  vatId TEXT, localTaxNo TEXT,
  satirlar TEXT,
  currency TEXT, kur TEXT, origin TEXT,
  payment TEXT, delivery TEXT,
  paketAdedi TEXT, brutAgirlik TEXT, olculer TEXT,
  gtipNo TEXT, notField TEXT, createdAt TEXT, deletedAt TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY,
  username    TEXT NOT NULL UNIQUE,
  password    TEXT NOT NULL,
  role        TEXT NOT NULL DEFAULT 'user',
  is_active   INTEGER NOT NULL DEFAULT 1,
  permissions TEXT,
  created_at  TEXT,
  token_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS locks (
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  locked_by   TEXT NOT NULL,
  locked_at   TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  PRIMARY KEY (entity_type, entity_id)
);

CREATE TABLE IF NOT EXISTS uretim_formlari (
  id INTEGER PRIMARY KEY,
  tarih TEXT,
  notField TEXT,
  createdAt TEXT,
  satirlar TEXT,
  deletedAt TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         TEXT NOT NULL,
  username   TEXT NOT NULL,
  role       TEXT,
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  INTEGER,
  entity_name TEXT,
  detail     TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_log(ts);

CREATE TABLE IF NOT EXISTS security_log (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  ts       TEXT NOT NULL,
  actor    TEXT,
  action   TEXT NOT NULL,
  target   TEXT,
  ip       TEXT,
  detail   TEXT
);
CREATE INDEX IF NOT EXISTS idx_security_ts ON security_log(ts);

`;

// Daha önce oluşturulmuş bir data.db'ye, şemaya sonradan eklenen sütunları ekler (ALTER TABLE) —
// CREATE TABLE IF NOT EXISTS zaten var olan tabloları değiştirmediği için, yeni alan eklenince
// (örn. payments.yontem) mevcut kullanıcıların veritabanı bu fonksiyon olmadan eski şemada kalır.
function ensureColumns(conn, table, columns) {
  const existing = new Set(conn.prepare(`PRAGMA table_info(${table})`).all().map(r => r.name));
  for (const [name, type] of columns) {
    if (!existing.has(name)) conn.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  }
}
const PAYMENTS_NEW_COLUMNS = [["yontem", "TEXT"], ["vadeTarihi", "TEXT"], ["tahsilEdildi", "INTEGER"]];
// Kredi kartı taksit komisyonu: taksitSayisi (INTEGER, ...rest ile otomatik okunur) + kartKomisyonu
// (JSON snapshot: kesinti kırılımı + blokaj + hesaba geçiş tarihi). payments/part_sales/yedek_parca_satis
// üçünde de aynı iki alan (bkz. src/lib/krediKarti.js). JSON olduğu için okumada parseJsonCol gerekir.
const KART_KOMISYON_COLUMNS = [["taksitSayisi", "INTEGER"], ["kartKomisyonu", "TEXT"]];
// Spec 0024 R6: tahsilatın girdiği kasa/banka hesabı.
const PAYMENTS_HESAP_COLUMN = [["hesapId", "INTEGER"]];
// Spec 0169 C4, AC-47: tahsilatın kuru. Anlamı "1 birim = X TL" (birim tahsilatın `currency`'si); TL tahsilatta yazılmaz, boşken
// okumada gövdeye konmaz. Ad hareket ve gider kalemiyle aynı (`kur`), ama yön farklı: tahsilatta `tutar` kaydın para birimindedir.
const PAYMENTS_KUR_COLUMN = [["kur", "REAL"]];
// Spec 0044 R1: servis, Extra Kalıp ve yedek parça tahsilatının girdiği hesap (dört nokta kuralı).
const SATIS_HESAP_COLUMN = [["hesapId", "INTEGER"]];
// Spec 0024 B: avans ve mahsup çalışana bağlıdır.
const HAREKET_CALISAN_COLUMN = [["calisanId", "INTEGER"]];
// Spec 0040: ciro hareketi portföydeki çeke bağlıdır (R4, R7).
const HAREKET_CEK_COLUMN = [["cekId", "INTEGER"]];
// Spec 0151 R1/2, C4/2: bakiye düzeltmesinin yönü ("giren" | "cikan"); tutar pozitif kalır. Boş değer okumada gövdeye yazılmaz.
const HAREKET_YON_COLUMN = [["yon", "TEXT"]];
// Spec 0152 R2/2, R10/2, P4 (C5): döviz ödeme ve bozdurmanın beş alanı; yalnız döviz harekette dolu, okumada boşken gövdeye yazılmaz.
// Spec 0155 C6: tedarikçi avansı ve mahsubunun tedarikçisi (çalışan yerine); boşken okumada gövdeye yazılmaz.
const HAREKET_TEDARIKCI_COLUMN = [["tedarikciId", "INTEGER"]];
// Spec 0168 C1, Karar 32: ortak cari hareketinin ortağı; temettü stopajının vadesi ve ödendi işareti. Boşken gövdede yok.
const HAREKET_ORTAK_CARI_COLUMNS = [["ortakCariId", "INTEGER"], ["vade", "TEXT"], ["odendi", "INTEGER"]];
const HAREKET_DOVIZ_COLUMNS = [["dovizTutar", "REAL"], ["kur", "REAL"], ["paraBirimi", "TEXT"], ["karsiTutar", "REAL"], ["karsiParaBirimi", "TEXT"]];
// Spec 0049: bağsız alınan çekin kendi alanları (tutar, para birimi, vade, alınma tarihi, kimden/müşteri) ve verilen çekin
// alacaklısı, banka hesabı, açıklaması. Bağlı çekte bu alanlar boştur (bilgi tahsilattan okunur, Q2).
const CEKLER_0049_COLUMNS = [["yon", "TEXT"], ["tutar", "REAL"], ["currency", "TEXT"], ["vadeTarihi", "TEXT"], ["tarih", "TEXT"], ["kimden", "TEXT"],
  ["customerId", "INTEGER"], ["alacakliTur", "TEXT"], ["alacakliId", "INTEGER"], ["alacakliAd", "TEXT"], ["hesapId", "INTEGER"], ["aciklama", "TEXT"]];
// Tahsilat tarihi: "ödendi" işaretlendiği gün (nakit/havale), çek tahsil günü veya KK hesaba geçiş günü.
// Rapordaki "giren para" bu tarihe göre aya gruplanır (yoksa satış/servis tarihine düşer). Düz TEXT →
// ...rest ile otomatik okunur; yalnız CREATE + ensureColumns + INSERT gerekir. services/part_sales/yedek_parca_satis.
const TAHSILAT_TARIHI_COLUMN = [["tahsilatTarihi", "TEXT"]];
const DEALERS_NEW_COLUMNS = [["bayiMi", "INTEGER"], ["anlasmaliServisMi", "INTEGER"]];
// Spec 0115 R8/2, C11: servisin atölyeye giren kalıp listesi (JSON). Boş liste NULL yazılır, okuma ayıklar.
const SERVICES_ATOLYE_KALIP_COLUMN = [["atolyeKaliplari", "TEXT"]];
const atolyeKalipYaz = (liste) => (Array.isArray(liste) && liste.length > 0 ? JSON.stringify(liste) : null);
// Spec 0117 R26/2, R27/2, C3: tamir edilen kalıbın dönüşü (kalıp önekli, onarım yerinden ayrı kavram, C1). Teslim şekli yalnız
// `true` iken 1 yazılır; boş değer NULL yazılır ve okumada gövdeye hiç girmez.
const SERVICES_KALIP_SEVK_COLUMNS = [["kalipFabrikaTeslim", "INTEGER"], ["kalipKargoFirma", "TEXT"], ["kalipKargoTakipNo", "TEXT"], ["kalipKargoTarih", "TEXT"], ["kalipKargoSorumlusu", "TEXT"]];
const kalipSevkYaz = (s) => ({
  kalipFabrikaTeslim: s.kalipFabrikaTeslim === true ? 1 : null,
  kalipKargoFirma: s.kalipKargoFirma || null, kalipKargoTakipNo: s.kalipKargoTakipNo || null,
  kalipKargoTarih: s.kalipKargoTarih || null, kalipKargoSorumlusu: s.kalipKargoSorumlusu || null,
});
const kalipSevkOku = (r) => ({
  ...(r.kalipFabrikaTeslim === 1 ? { kalipFabrikaTeslim: true } : {}),
  ...Object.fromEntries(["kalipKargoFirma", "kalipKargoTakipNo", "kalipKargoTarih", "kalipKargoSorumlusu"].filter(a => r[a]).map(a => [a, r[a]])),
});
const SERVICES_NEW_COLUMNS = [["islemFirma", "TEXT"], ["parcaAltuntastanMi", "INTEGER"], ["fabrikaNotu", "TEXT"]];
// "İşlemi Yapan Firma" = "Diğer" (anlaşmasız dış servis) seçilince yalnız servise kaydedilen firma
// bilgileri — müşteri/bayi kaydı oluşturulmaz. Bu sütunlar olmadan renderer'ın yazdığı değerler
// sessizce düşer (bkz. INSERT açık sütun listesi).
const SERVICES_DIS_FIRMA_COLUMNS = [["islemFirmaAd", "TEXT"], ["islemFirmaYetkili", "TEXT"], ["islemFirmaTel", "TEXT"], ["islemFirmaUlke", "TEXT"], ["islemFirmaSehir", "TEXT"], ["islemFirmaAdres", "TEXT"]];
// Servis Panosu (Kanban) durumu: "Bekliyor" / "Yapılıyor" / "Tamamlandı". Boş = eski kayıt (panoda görünmez).
// panoGizli: Tamamlandı kartını "Panodan Kaldır" ile arşivler; servis kaydı DURUR (silinmez), yalnız
// panoda görünmez olur (durum "Tamamlandı" kalır, geçmiş rozeti korunur). INTEGER (0/1) boolean.
// Zaman takibi (düz TEXT, yerel "YYYY-MM-DDTHH:mm:ss"): fabrikaya giriş / bakım başlangıcı / bitiş.
// SELECT `...rest` ile otomatik okunur; SCHEMA + ensureColumns + INSERT gerekir.
const SERVICES_DURUM_COLUMN = [["durum", "TEXT"], ["panoGizli", "INTEGER"],
  ["fabrikaGirisZamani", "TEXT"], ["bakimBaslangicZamani", "TEXT"], ["bitisZamani", "TEXT"]];
// KDV oranı artık tek bir sayı (kdvRate) değil, tarihe bağlı dönemler listesi (kdvRates, JSON) —
// eski kdvRate sütunu geriye uyumluluk için okunmaya devam eder (bkz. normalizeKdvRates).
const APP_SETTINGS_NEW_COLUMNS = [["kdvRates", "TEXT"]];
// Yedek parça tanımlarına sonradan eklenen TL/USD/EUR fiyat alanları — servis formunda parça
// seçilince fiyatın otomatik dolması için (bkz. partFiyatForCurrency).
const PARTS_NEW_COLUMNS = [["fiyatTRY", "REAL"], ["fiyatUSD", "REAL"], ["fiyatEUR", "REAL"], ["models", "TEXT"]];
const PARTS_EXTRA_COLUMNS = [["adEN", "TEXT"], ["kod", "TEXT"], ["tanim", "TEXT"], ["tanimEN", "TEXT"]];
const STOCK_NEW_COLUMNS = [["parcalar", "TEXT"]];
const MODELS_NEW_COLUMNS = [["tanim", "TEXT"], ["tanimEN", "TEXT"], ["defaultParcalar", "TEXT"]];
const MODELS_URUN_COLUMNS = [["urunAdi", "TEXT"], ["urunAdiEN", "TEXT"]];
const MODELS_RESIM_COLUMN = [["resim", "TEXT"]];
const MODELS_BANTLAR_COLUMN = [["defaultBantlar", "TEXT"]];
// Spec 0087 R9: modelin ek maliyet kalemleri ([{ ad, tutar }] JSON, her makina için TL, KDV hariç); boş liste NULL.
const MODELS_EK_MALIYET_COLUMN = [["ekMaliyetler", "TEXT"]];
const ekMaliyetYaz = (v) => (Array.isArray(v) && v.length ? JSON.stringify(v) : null);
// Spec 0088 C7: modelin kâr katsayısı ve Extra Kalıp liste fiyatı (TL, KDV hariç); boşsa NULL ve gövdeye yazılmaz.
const MODELS_MALIYET_0088_COLUMNS = [["karKatsayisi", "REAL"], ["kalipListeFiyati", "REAL"]];
// Spec 0088 R18: üretim partisinin planlanan adetleri ({ model: adet } JSON); boşsa NULL.
const URETIM_PARTI_PLAN_COLUMN = [["planlananAdetler", "TEXT"]];
// Spec 0090 R36: kapanıştaki ayların genel gider havuzu (JSON { "YYYY-AA": kuruş }). Boşken okumada blob'a hiç yazılmaz (null da
// değil). Eski `kapanisOrtaklari` (kova tabanlı) yerinde kalır, okunmayan ölü alandır (C7).
const URETIM_PARTI_GENEL_HAVUZ_COLUMN = [["kapanisGenelHavuzlari", "TEXT"]];
// Spec 0136 R19, R19/2, C4: kapanış maliyet görüntüsü (JSON). Markörlü (kapanisGunu) nesne boş haritalarla da yazılır; görüntüsüz
// partide NULL ve okumada gövdeye yazılmaz (`kapanisGenelHavuzlari` deseni, AC-44, AC-49).
const URETIM_PARTI_MALIYET_COLUMN = [["kapanisMaliyeti", "TEXT"]];
const planYaz = (v) => (v && typeof v === "object" && Object.keys(v).length ? JSON.stringify(v) : null);
// Spec 0088 R29: Makina Maliyeti hesap ayarları (dönem, varsayılan adet); kendi JSON sütunu, boşsa gövdeye yazılmaz.
const APP_SETTINGS_MALIYET_COLUMN = [["maliyetAyarlari", "TEXT"]];
// Spec 0091 R24, R24/2: üretimde olmayan model adları (JSON liste); boş liste yazılmaz ve okumada gövdeye konmaz.
const APP_SETTINGS_URETIM_MODEL_COLUMN = [["uretimdeOlmayanModeller", "TEXT"]];
const KALIP_DEFS_NEW_COLUMNS = [["kod", "TEXT"], ["urunAdi", "TEXT"], ["urunAdiEN", "TEXT"], ["tanim", "TEXT"], ["tanimEN", "TEXT"]];
const KALIP_DEFS_RESIM_COLUMN = [["resim", "TEXT"]];
const TEKLIFLER_NEW_COLUMNS = [["email", "TEXT"], ["authority", "TEXT"], ["forwarder", "TEXT"], ["kurRate", "TEXT"], ["parentTeklifId", "INTEGER"]];
// Teklifin CRM'e aktarıldığını işaretleyen satisTamam ve sonradan eklenen form alanları — bu
// kolonlar olmadan renderer'ın kaydettiği değerler yazımda sessizce düşüyor ve uygulama yeniden
// açıldığında onaylı teklif tekrar dönüştürülebilir hale geliyordu (tek-kullanımlık koruma kaybı).
const TEKLIFLER_CONVERT_COLUMNS = [["satisTamam", "INTEGER"], ["tur", "TEXT"], ["country", "TEXT"], ["city", "TEXT"], ["modelYiliDegeri", "TEXT"], ["customFieldValues", "TEXT"]];
// Tekliften doğan kayıtların teklif bağlantısı: makina kaydında fromTeklifId, parça/kalıp
// satışında teklifId — tek-kullanımlık korumanın kalıcı kanıtı olarak saklanır.
const CUSTOMERS_FROM_TEKLIF_COLUMN = [["fromTeklifId", "INTEGER"]];
// Üretim formu takibi: kalıp/parça satırının üretim formuna gönderilme işareti ve bağlandığı form
const PART_SALES_TEKLIF_URETIM_COLUMNS = [["teklifId", "INTEGER"], ["uretimFormGonder", "INTEGER"], ["uretimFormId", "INTEGER"]];
// Extra kalıp satışında "Satış Yapan Firma" (Fabrika / bayi / "Diğer"). "Diğer" iken yalnız satışa
// kaydedilen anlaşmasız firma bilgileri — müşteri/bayi kaydı oluşturulmaz.
const PART_SALES_SATIS_FIRMA_COLUMNS = [["satisFirma", "TEXT"], ["satisFirmaAd", "TEXT"], ["satisFirmaYetkili", "TEXT"], ["satisFirmaTel", "TEXT"], ["satisFirmaUlke", "TEXT"], ["satisFirmaSehir", "TEXT"]];
// Extra Kalıp'ın Servis ve Kargo Panosu'na "kargo" olarak düşmesi için sevkiyat alanları (panoGizli INTEGER).
const PART_SALES_KARGO_COLUMNS = [["kargoDurum", "TEXT"], ["kargoFirma", "TEXT"], ["kargoTakipNo", "TEXT"], ["kargoTarih", "TEXT"], ["kargoSorumlusu", "TEXT"], ["panoDusmeZamani", "TEXT"], ["panoGizli", "INTEGER"], ["olusturmaZamani", "TEXT"], ["fabrikaTeslim", "INTEGER"], ["teslimSekli", "TEXT"], ["teslimatFarkli", "INTEGER"], ["teslimatAd", "TEXT"], ["teslimatTel", "TEXT"], ["teslimatAdres", "TEXT"], ["teslimatUlke", "TEXT"], ["teslimatSehir", "TEXT"], ["teslimatIlce", "TEXT"], ["yontem", "TEXT"], ["vadeTarihi", "TEXT"], ["tahsilEdildi", "INTEGER"]];
const KALIPLAR_URETIM_COLUMNS = [["uretimFormGonder", "INTEGER"], ["uretimFormId", "INTEGER"]];
// Bayiye yedek parça (kargo) satışı — kargo takibi ve not alanları (tablo SCHEMA'da tüm alanlarıyla
// oluşur; bu liste eski/kısmi bir DB'de eksik kalırsa tamamlar — dört-nokta kuralı gereği).
const YEDEK_PARCA_COLUMNS = [["kargoFirma", "TEXT"], ["kargoTakipNo", "TEXT"], ["kargoTarih", "TEXT"], ["kargoDurum", "TEXT"], ["notlar", "TEXT"], ["musteri_id", "INTEGER"], ["aliciTipi", "TEXT"], ["kargoSorumlusu", "TEXT"], ["panoDusmeZamani", "TEXT"], ["olusturmaZamani", "TEXT"], ["panoGizli", "INTEGER"], ["batchId", "INTEGER"], ["fabrikaTeslim", "INTEGER"], ["disFirma", "INTEGER"], ["disFirmaAd", "TEXT"], ["disFirmaYetkili", "TEXT"], ["disFirmaTel", "TEXT"], ["disFirmaAdres", "TEXT"], ["disFirmaUlke", "TEXT"], ["disFirmaSehir", "TEXT"], ["teslimatFarkli", "INTEGER"], ["teslimatAd", "TEXT"], ["teslimatTel", "TEXT"], ["teslimatAdres", "TEXT"], ["teslimatUlke", "TEXT"], ["teslimatSehir", "TEXT"], ["teslimatIlce", "TEXT"], ["yontem", "TEXT"], ["vadeTarihi", "TEXT"], ["tahsilEdildi", "INTEGER"]];
const YEDEK_PARCA_TAHSIS_COLUMNS = [["makinaSerbest", "TEXT"], ["sort_order", "INTEGER"]];
// Ödeme planı (taksit vadeleri, JSON) ve teklif takip hatırlatmasından çıkarma işareti
const CUSTOMERS_ODEME_PLANI_COLUMN = [["odemePlani", "TEXT"]];
const TEKLIFLER_TAKIP_COLUMN = [["takipKapali", "INTEGER"]];
// Spec 0006 (R10/R12/R13/R15): belgenin bayi alıcısı, nihai müşterisi ve üretilmiş alt kalem kimlikleri (JSON);
// üretilen yedek parça / Extra Kalıp kaydının kaynak belge ve alt kalem bağı.
const TEKLIFLER_URETIM_COLUMNS = [["aliciTipi", "TEXT"], ["dealer_id", "INTEGER"], ["nihaiMusteriId", "INTEGER"], ["uretilenKalemler", "TEXT"]];
const YEDEK_PARCA_TEKLIF_COLUMNS = [["teklifId", "INTEGER"], ["teklifKalemId", "TEXT"]];
const PART_SALES_TEKLIF_KALEM_COLUMN = [["teklifKalemId", "TEXT"]];
const CUSTOMERS_BANTLAR_COLUMN = [["bantlar", "TEXT"]];
const CUSTOMERS_BRUT_KG_COLUMN = [["brutKg", "REAL"]]; // sandık etiketi brüt ağırlık
const DOSYALAR_DEALER_COLUMN = [["dealer_id", "INTEGER"]]; // bayi/anlaşmalı servis dosyaları için
const NOTES_OLUSTURAN_COLUMN = [["olusturan", "TEXT"]]; // notu oluşturan kullanıcı adı (çok kullanıcıda "Benim Notlarım" filtresi)
const CUSTOMERS_PART_SECIMLERI_COLUMNS = [["konveyorSacId", "TEXT"], ["bantSecimiId", "TEXT"]];
// Kullanıcı-tanımlı parça tiplerinin makina seçimleri (JSON: { [tipId]: partId }) — eski
// konveyorSacId/bantSecimiId'nin genelleşmiş hali (bkz. utils.migrateTipSecimleri).
const CUSTOMERS_TIP_SECIMLERI_COLUMN = [["tipSecimleri", "TEXT"]];
// İlçe kırılımı istenen iller için (Harita). Müşteri ve bayide aynı alan adı.
const ILCE_COLUMN = [["ilce", "TEXT"]];
const CUSTOMERS_SOURCE_STOCK_COLUMN = [["sourceStockId", "INTEGER"]];
// Makina maliyeti (spec 0002 C4 istisnaları 1–2): satış anındaki kur snapshot'ı ("1 birim = X TL") ve
// satışta stok satırı silindiği için satış kaydına yazılan üretim tarihi. Stokta: silinen müşteriden
// geri dönen satırın özgün üretim tarihi (plan M3).
const CUSTOMERS_MALIYET_COLUMNS = [["satisKuru", "REAL"], ["uretimTarihi", "TEXT"], ["partiId", "INTEGER"]];
const STOCK_URETIM_COLUMN = [["uretimTarihi", "TEXT"], ["partiId", "INTEGER"]];
// Spec 0100 R1, C2: stoktaki makinanın üretim durumu ("montaj" | "hazir"); boşsa NULL ve okumada gövdeye yazılmaz.
const STOCK_URETIM_DURUMU_COLUMN = [["uretimDurumu", "TEXT"]];
// Spec 0171 R16/2: iadeyle stoğa dönen satırın kalıcı bağı (dönüş nota değil buna bakar); boşken gövdeye yazılmaz.
const STOCK_IADE_COLUMN = [["iadeId", "INTEGER"]];
// Spec 0171 R23/2: iade geri ödemesinin bağı; boşken gövdeye yazılmaz.
const HAREKET_IADE_COLUMN = [["iadeId", "INTEGER"]];
// Spec 0101 R1, C1: stoktaki makinanın kalıp çapı (JSON {en, yukseklik, boy}, customers.kalipCapi emsali); boşsa NULL.
const STOCK_KALIP_CAPI_COLUMN = [["kalipCapi", "TEXT"]];
// Spec 0106 C2: müşteri kaydının makina durumu ("montaj" | "hazir" | "teslim") ve kalıbın durumu (müşteri kalıbında ve Extra Kalıp
// satışında aynı ad, "bekliyor" … "teslim"). Boşsa NULL ve okumada gövdeye yazılmaz (C2/2).
const CUSTOMERS_MAKINA_DURUMU_COLUMN = [["makinaDurumu", "TEXT"]];
const KALIP_DURUMU_COLUMN = [["kalipDurumu", "TEXT"]];
const PARTS_TIP_RESIM_COLUMNS = [["tip", "TEXT"], ["resim", "TEXT"]];
// Spec 0087 R1, C6: parçanın alış maliyeti (TL, KDV hariç, ondalıklı); girilmemişse NULL.
const PARTS_MALIYET_COLUMN = [["maliyet", "REAL"]];
// Spec 0096 (C3, C3/4, C4): parçanın hammadde tedarikçisi kırılımı (JSON `[{ tedarikciId, tutar }]`, `ekMaliyetler` emsali;
// boş liste NULL) ve tedarikçinin hammadde işareti (boolean). İkisi de okumada koşullu: boş/kapalı değer gövdeye YAZILMAZ.
const PARTS_HAMMADDE_COLUMN = [["hammaddeler", "TEXT"]];
const TEDARIKCI_HAMMADDE_COLUMN = [["hammadde", "INTEGER"]];
const hammaddeYaz = (v) => (Array.isArray(v) && v.length ? JSON.stringify(v) : null);
// Spec 0097 R1/3, C3: parça maliyetinin tarihli geçmişi (JSON `[{ gecerli, kurus }]`, kuruş); `hammaddeler`'in deseni: boş liste
// NULL ve okumada gövdeye yazılmaz (her parçaya `null` konsaydı sunucu karşılaştırması her kaydı değişmiş görürdü).
const PARTS_MALIYET_GECMISI_COLUMN = [["maliyetGecmisi", "TEXT"]];
// Spec 0121 R1/3, C5: setin içeriği (JSON `[{ partId, miktar }]`); `hammaddeler` deseni: boş liste NULL, okumada gövdeye yazılmaz.
const PARTS_SET_ICERIGI_COLUMN = [["setIcerigi", "TEXT"]];
// Spec 0132 Karar 28, C5: parçanın tek malzeme satırı (JSON nesne); boşken NULL, okumada gövdeye yazılmaz.
const PARTS_MALZEME_SATIRI_COLUMN = [["malzemeSatiri", "TEXT"]];
// Spec 0140 A-R1/2, C6: parçanın Ana tedarikçisi (kök alan; maliyet kalemlerinin içindeki tedarikciId ayrı). Boşken NULL ve gövdede yok.
const PARTS_TEDARIKCI_COLUMN = [["tedarikciId", "INTEGER"]];
// Spec 0135 R45, C4, C4/2: parçanın maliyet kalemleri (JSON `[{ tur: "malzeme" | "islem", … }]`); `hammaddeler` deseni: boş liste
// NULL ve okumada gövdeye yazılmaz (AC-77).
const PARTS_MALIYET_KALEMLERI_COLUMN = [["maliyetKalemleri", "TEXT"]];
// Spec 0134 C4, Karar 28: emniyet payı yüzdesi parçada ve malzemede; boşken gövdeye yazılmaz (AC-58).
const EMNIYET_PAYI_COLUMN = [["emniyetPayi", "REAL"]];
// Spec 0139 C7: malzeme kartının çap bandına göre ek fire tablosu (JSON [{ alt, kg }]); boş tablo NULL, okumada gövdeye yazılmaz.
const MALZEME_FIRE_BANT_COLUMN = [["fireBantlari", "TEXT"]];
// Spec 0133 C5, C5/2, R1/2: fiyat kipi (yalnız "maliyet" değeri yazılır; elle sabit kip değer olarak saklanmaz) ve parçanın kâr katı;
// ayar `app_settings.fiyatAyarlari` (JSON, Karar 33). Boş değer okumada gövdeye yazılmaz (AC-47).
const PARTS_FIYAT_COLUMNS = [["fiyatKipi", "TEXT"], ["karKati", "REAL"]];
// Spec 0158 C2, C2/2, C3/2: parçanın bilgi alanları (yalnız bilgi; hiçbir hesaba girmez). `hammadde` adı tedarikçinin bayrağıdır.
const PARTS_BILGI_COLUMNS = [["olcu", "TEXT"], ["hammaddeAdi", "TEXT"], ["cins", "TEXT"]];
const bilgiYaz = (v) => { const t = v == null ? "" : String(v).trim(); return t ? t : null; };
// Spec 0157 R1/2, C7, C5 (AC-36, AC-42): parçanın elle maliyetinin para birimi ve donmuş kuru. Yalnız dövizde dolu; boşken NULL ve
// okumada gövdeye yazılmaz. Tanınmayan değer olduğu gibi saklanır (kayıt değişmez, motor "girilmedi" sayar, P1).
const PARTS_MALIYET_DOVIZ_COLUMNS = [["maliyetParaBirimi", "TEXT"], ["maliyetKuru", "REAL"]];
const kurYaz = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const APP_SETTINGS_FIYAT_COLUMN = [["fiyatAyarlari", "TEXT"]];
// Spec 0161 R3, C5 (AC-30, AC-45, AC-54): sipariş listesinin cins öncelik listesi `app_settings.cinsSirasi` (JSON düz dizi). Boş liste
// NULL yazılır ve okumada gövdeye girmez (0091 `uretimdeOlmayanModeller` emsali).
const APP_SETTINGS_CINS_SIRA_COLUMN = [["cinsSirasi", "TEXT"]];
// Spec 0167 C8: vergi oran tabloları `app_settings.vergiAyarlari` (JSON); boşken NULL ve okumada gövdede anahtar yok.
const APP_SETTINGS_VERGI_COLUMN = [["vergiAyarlari", "TEXT"]];
// Spec 0186 R1, R1/3, R1/4: fatura tarihi takibinin eşik ayı (`"YYYY-AA"`, düz metin; `json()` ve `parseJsonCol` yok, `kaseResmi`
// emsali). Boşken NULL ve okumada açıkça ayıklanır, gövdede anahtar yok (`null` sızarsa sunucu karşılaştırması bozulur).
const APP_SETTINGS_FATURA_ESIK_COLUMN = [["faturaTarihiEsikAy", "TEXT"]];
const nesneYaz = (v) => (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length ? JSON.stringify(v) : null);
const APP_SETTINGS_KASE_COLUMN = [["kaseResmi", "TEXT"]];
const APP_SETTINGS_PINNED_COLUMN = [["pinnedPartIds", "TEXT"]];
const APP_SETTINGS_EVRAK_COLUMN = [["evrakFormConfig", "TEXT"]];
const APP_SETTINGS_AUTOLOCK_COLUMN = [["autoLockMinutes", "INTEGER"]];
// Takip süreleri: teklif hatırlatma eşiği ve beklenen tahsilat penceresi (gün) — Ayarlar > Tanımlar > Takip Süreleri
const APP_SETTINGS_TAKIP_COLUMNS = [["teklifTakipGun", "INTEGER"], ["tahsilatTakipGun", "INTEGER"]];
// translations bugüne kadar hiç kolon olmadığı için kaydedilmiyordu (sessiz alan kaybı) —
// mailTemplates ile birlikte kalıcı hale getirildi.
const APP_SETTINGS_JSON_COLUMNS = [["translations", "TEXT"], ["mailTemplates", "TEXT"]];
// Firma çalışma saatleri (JSON): mesai başlangıç/bitiş, çalışılan günler, molalar — servis işçilik
// süresi bu pencerelere göre hesaplanır (bkz. utils.mesaiDk). Ayarlar > Firma.
const APP_SETTINGS_CALISMA_COLUMN = [["calismaSaatleri", "TEXT"]];
const APP_SETTINGS_SERVIS_ALARM_COLUMN = [["servisAlarm", "TEXT"]];
// Kredi kartı taksit komisyon tablosu (JSON): { bsmv, satirlar:[{taksit,oran,katkiPayi,blokajGun}] }
const APP_SETTINGS_KK_KOMISYON_COLUMN = [["krediKartiKomisyonlari", "TEXT"]];
const APP_SETTINGS_MUSTERI_SUTUN_COLUMN = [["musteriSutunlari", "TEXT"]];
const APP_SETTINGS_ANALIZ_MODEL_COLUMN = [["analizGizliModeller", "TEXT"]];
// Gider ayarları (spec 0001): {stopajOrani, yururlukAy, varsayilanResmiMaliyet}; JSON dört nokta kuralı.
const APP_SETTINGS_GIDER_COLUMN = [["giderAyarlari", "TEXT"]];
// Spec 0071 R17: tutarın KDV hariç mi dâhil mi girildiği ("haric" | "dahil"; personelde null). Kira brüt/net için
// kullanılan girisYonu'ndan AYRI sütun (iki seçim kirada birlikte durur). Boş değer "hariç" sayılır (R27), göç yok.
const GIDER_KDV_YONU_COLUMN = [["kdvYonu", "TEXT"]];
// Spec 0070 R20 (Q2): personel kaleminin SGK ve yol parası bileşenleri (SGK vadesi sütun değil, gider_taksitleri'ndeki
// hedef "sgk" satırının vadesidir).
const GIDER_SGK_YOL_COLUMNS = [["sgkTutar", "REAL"], ["yolParasi", "REAL"]];
// Spec 0072 R19: maliyete dağıtım ay sayısı (giderler ve gider_tanimlari). 1 ya da boş değer saklanmaz (null) ve
// okumada blob'a yazılmaz (eski kaydın görünümü ve sunucu karşılaştırması değişmez).
const GIDER_DAGITIM_COLUMN = [["dagitimAy", "INTEGER"]];
const dagitimAyYaz = (v) => { const n = Number(v); return Number.isInteger(n) && n > 1 ? n : null; };
// Spec 0075 R31 (Ö-19): KDV tevkifatı (giderler ve gider_tanimlari; dört nokta kuralı tablo başına). Kapalı kalemde üç
// sütun null yazılır ve okumada blob'a hiç yazılmaz (alanı tanımayan istemcinin blob'u değişmiş görünmesin). Spec 0079 R33/2,
// R34: satış tarafının dört tablosu (customers, services, part_sales, yedek_parca_satis) aynı küme ve aynı yardımcılarla.
const TEVKIFAT_COLUMNS = [["tevkifatli", "INTEGER"], ["tevkifatPay", "INTEGER"], ["tevkifatPayda", "INTEGER"]];
const tevkifatYaz = (g) => (g?.tevkifatli ? { tevkifatli: 1, tevkifatPay: Number(g.tevkifatPay) || null, tevkifatPayda: Number(g.tevkifatPayda) || null }
  : { tevkifatli: null, tevkifatPay: null, tevkifatPayda: null });
const tevkifatOku = (tevkifatli, tevkifatPay, tevkifatPayda) => (toBool(tevkifatli) ? { tevkifatli: true, tevkifatPay, tevkifatPayda } : {});
// Spec 0095 (C3, C4, AC-30): yedek parça satışının garanti içi ücretsiz işareti. Alan Extra Kalıp'takiyle aynı adı taşır
// (R17) ama okuması `tevkifatOku` emsalidir: kapalı değer gövdeye YAZILMAZ (false da değil; yoksa güncellenmemiş istemcinin
// gövdesiyle karşılaştırma bölümü değişmiş gösterir, C3/2). `part_sales`'in koşulsuz `toBool(ucretsizMi)` okuması değişmedi.
const YEDEK_PARCA_UCRETSIZ_COLUMN = [["ucretsizMi", "INTEGER"]];
// Spec 0114 C5, R5/2: ihraç kayıtlı teslim işareti üç tabloda (customers, part_sales, yedek_parca_satis; servis hariç, R2).
// Kapalı değer null yazılır ve okumada gövdeye hiç yazılmaz (false da değil; `tevkifatOku` emsali).
const IHRAC_KAYITLI_COLUMN = [["ihracKayitli", "INTEGER"]];
// Spec 0184 R1, R1/2: faturalı satışta fatura tarihi (dört tablo). Boş değer sütuna null, okunan gövdeye hiç yazılmaz; okuma dört
// tabloda da açık ayıklamayla (`...rest` yolunda boş sütun gövdeye null sızdırırdı).
const FATURA_TARIHI_COLUMN = [["faturaTarihi", "TEXT"]];
const faturaTarihiYaz = (g) => (typeof g?.faturaTarihi === "string" && g.faturaTarihi.trim() ? g.faturaTarihi.trim() : null);
const faturaTarihiOku = (v) => (v ? { faturaTarihi: v } : {});
const ihracYaz = (g) => (g?.ihracKayitli === true ? 1 : null);
const ihracOku = (v) => (toBool(v) ? { ihracKayitli: true } : {});
// Spec 0164 C5, C6: KDV istisnası işareti ve teşvik belgesi numarası (customers, part_sales). Kapalı değer null yazılır,
// okumada gövdeye hiç yazılmaz (sunucu karşılaştırması yokluk ile null'ı ayırır). Göç yok.
const KDV_ISTISNA_COLUMNS = [["kdvIstisnali", "INTEGER"], ["tesvikBelgeNo", "TEXT"]];
const istisnaYaz = (g) => (g?.kdvIstisnali === true
  ? { kdvIstisnali: 1, tesvikBelgeNo: (g.tesvikBelgeNo != null && String(g.tesvikBelgeNo).trim()) || null }
  : { kdvIstisnali: null, tesvikBelgeNo: null });
const istisnaOku = (v, no) => (toBool(v) ? { kdvIstisnali: true, ...(no ? { tesvikBelgeNo: no } : {}) } : {});
const ucretsizOku = (ucretsizMi) => (toBool(ucretsizMi) ? { ucretsizMi: true } : {});
// Spec 0076 R33: kısmen indirilebilen gider (binek araç). İki tablo, dört nokta tablo başına; kapalı kalemde iki sütun null
// yazılır ve okumada blob'a hiç yazılmaz. Tanımda oran boş olabilir ("ayardaki oran", R8/3): bayrak açık, oran yok.
const GIDER_KISIT_COLUMNS = [["kisitliGider", "INTEGER"], ["indirilebilirOran", "INTEGER"]];
// Spec 0153 C8: döviz kalemin üç alanı yalnız `giderler`'de (X3: tanım lira kalır); boş değer gövdeye yazılmaz.
const GIDER_DOVIZ_COLUMNS = [["dovizTutar", "REAL"], ["kur", "REAL"], ["paraBirimi", "TEXT"]];
// Spec 0178 R8: vergi ödemesinden doğan kalemin vergi dönemi ve taksit bağı (boşken gövdede yok).
const GIDER_VERGI_COLUMNS = [["vergiDonemId", "INTEGER"], ["vergiTaksitId", "TEXT"]];
const kisitYaz = (g) => (g?.kisitliGider ? { kisitliGider: 1, indirilebilirOran: Number.isInteger(Number(g.indirilebilirOran)) && g.indirilebilirOran !== "" && g.indirilebilirOran != null ? Number(g.indirilebilirOran) : null }
  : { kisitliGider: null, indirilebilirOran: null });
const kisitOku = (kisitliGider, indirilebilirOran) => (toBool(kisitliGider) ? { kisitliGider: true, ...(indirilebilirOran != null ? { indirilebilirOran } : {}) } : {});
// Spec 0182 R21, R21/2: faturasız gider kalemi ve tanımı (kisitYaz/kisitOku emsali). Kapalı değer sütuna null yazılır, okunan
// gövdeye hiç yazılmaz (null da değil).
const GIDER_FATURASIZ_COLUMN = [["faturasiz", "INTEGER"]];
const faturasizYaz = (g) => (g?.faturasiz === true ? 1 : null);
const faturasizOku = (v) => (toBool(v) ? { faturasiz: true } : {});
const USERS_PERMISSIONS_COLUMN = [["permissions", "TEXT"]];
// Şifre her değiştiğinde artar ve JWT'deki tv alanıyla karşılaştırılır — böylece admin bir
// kullanıcının şifresini değiştirince o kullanıcının eski oturumu (token süresi dolmadan) düşer.
const USERS_TOKEN_VERSION_COLUMN = [["token_version", "INTEGER NOT NULL DEFAULT 1"]];
// İki adımlı doğrulama (TOTP): secret + açık mı + kurtarma kodu hash'leri (JSON) + son kabul
// edilen kod (replay: aynı kod 30 sn içinde iki kez kullanılamasın).
const USERS_TOTP_COLUMNS = [["totp_secret", "TEXT"], ["totp_enabled", "INTEGER NOT NULL DEFAULT 0"], ["totp_recovery", "TEXT"], ["totp_last_code", "TEXT"]];
const URETIM_FORMLARI_DONEM_COLUMNS = [["baslangicTarihi", "TEXT"], ["bitisTarihi", "TEXT"]];
const URETIM_FORMLARI_KAPALI_COLUMN = [["kapali", "INTEGER"]];
// Spec 0166 C2: tarihli firma kimliği ([{ from, unvan, tur }], JSON); boş liste NULL, okumada gövdeye yalnız dolu listede yazılır.
const FACTORY_KIMLIK_COLUMN = [["kimlikGecmisi", "TEXT"]];
const FACTORY_NEW_COLUMNS = [["bankaAdi", "TEXT"], ["hesapAdi", "TEXT"], ["swift", "TEXT"], ["ibanTL", "TEXT"], ["ibanEUR", "TEXT"], ["ibanUSD", "TEXT"], ["gtipNo", "TEXT"], ["bankalar", "TEXT"], ["evrakFirmaAdi", "TEXT"], ["web", "TEXT"], ["faturaFirmaAdi", "TEXT"], ["haritaKonum", "TEXT"]];
// Çöp Kutusu (soft-delete): sonradan eklenen deletedAt sütunu — mevcut veritabanlarında bu
// sütun olmadığı için, daha önce kaydedilen deletedAt değerleri SQLite'a hiç yazılmıyor ve
// uygulama yeniden açıldığında silinen kayıtlar kendi bölümlerine geri dönüyordu.
const DELETED_AT_COLUMN = [["deletedAt", "TEXT"]];
// Spec 0068 R8, R9, R9b: tedarikçi ve üretim partisi de çöp kutusuna gider (önceden kalıcı siliniyordu).
const TABLES_WITH_TRASH = ["customers", "dealers", "services", "stock", "notes", "parts", "part_sales", "payments", "kalip_defs", "custom_models", "uretim_formlari", "gorusmeler", "dosyalar", "teklifler", "faturalar", "yedek_parca_satis", "tedarikciler", "uretim_partileri",
  // Spec 0078 R1, R5: kasa ve gider kayıtları çöp kutusuna (giderTurleri meta JSON, alan kayıtla taşınır).
  "hesap_hareketleri", "cekler", "gider_tanimlari", "kasa_hesaplari",
  // Spec 0132 C7: malzeme kartı çöp kutusuna gider (tablo SCHEMA_SQL'de deletedAt ile doğar; liste eski kurulumlar için).
  "malzemeler", "vergi_donemleri",
  // Spec 0170 R6: gelir kaydı çöp kutusuna gider (tür listesi meta JSON, kalıcı silinir).
  "diger_gelirler",
  // Spec 0171 R8: iade kaydı çöp kutusuna gider.
  "iadeler"];

const toInt = (b) => (b ? 1 : 0);
const toBool = (v) => !!v;
// bayiMi/parcaAltuntastanMi gibi "alan yoksa varsayılan true" mantığı taşıyan alanlar için: SQL'de
// NULL ile false birbirine karıştırılmamalı (toInt/toBool ile undefined her zaman false'a düşer ve
// "tanımsız" durumu kaybolur — eski/dokunulmamış kayıtlar yanlışlıkla false'a sabitlenir). Bu yüzden
// bu iki alan NULL (tanımsız) / 0 (false) / 1 (true) üç durumunu ayrı ayrı korur.
const toIntTriState = (v) => (v === undefined || v === null ? null : (v ? 1 : 0));
const toBoolTriState = (v) => (v === null || v === undefined ? undefined : !!v);
const json = (v) => (v === undefined ? null : JSON.stringify(v));
const parseJsonCol = (v, fallback) => {
  if (v === null || v === undefined) return fallback;
  try { return JSON.parse(v); } catch { return fallback; }
};

function maxIdAcross(arrays) {
  let max = 100;
  for (const arr of arrays) {
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (typeof item?.id === "number" && item.id > max) max = item.id;
    }
  }
  return max;
}

// ── Şema + tüm tabloları tek transaction'da doldurma (migration ve normal save'te paylaşılır) ──
function populateAll(conn, data, skip = new Set()) {
  const insertCustomer = conn.prepare(`
    INSERT INTO customers (id, name, phone, email, adres, city, ilce, country, yetkili1Ad, yetkili1Tel, yetkili2Ad, yetkili2Tel,
      contact, aciklama, model, serialNo, kalipCapi, seriNoBekliyor, satisYapan, installDate, warrantyEnd, faturali,
      faturaBedeli, fabrikaSatisBedeli, komisyon, currency, kalanBorc, isResale, prevOwners, kalip, kalipSayisi, extraKalipFiyati, deletedAt, bantlar,
      konveyorSacId, bantSecimiId, sourceStockId, fromTeklifId, odemePlani, brutKg, tipSecimleri, satisKuru, uretimTarihi, partiId,
      tevkifatli, tevkifatPay, tevkifatPayda, makinaDurumu, ihracKayitli, kdvIstisnali, tesvikBelgeNo, faturaTarihi)
    VALUES (@id, @name, @phone, @email, @adres, @city, @ilce, @country, @yetkili1Ad, @yetkili1Tel, @yetkili2Ad, @yetkili2Tel,
      @contact, @aciklama, @model, @serialNo, @kalipCapi, @seriNoBekliyor, @satisYapan, @installDate, @warrantyEnd, @faturali,
      @faturaBedeli, @fabrikaSatisBedeli, @komisyon, @currency, @kalanBorc, @isResale, @prevOwners, @kalip, @kalipSayisi, @extraKalipFiyati, @deletedAt, @bantlar,
      @konveyorSacId, @bantSecimiId, @sourceStockId, @fromTeklifId, @odemePlani, @brutKg, @tipSecimleri, @satisKuru, @uretimTarihi, @partiId,
      @tevkifatli, @tevkifatPay, @tevkifatPayda, @makinaDurumu, @ihracKayitli, @kdvIstisnali, @tesvikBelgeNo, @faturaTarihi)
  `);
  const insertKalip = conn.prepare(`
    INSERT INTO customer_kaliplar (customer_id, ad, olcu, fiyat, part_sale_id, sort_order, uretimFormGonder, uretimFormId, kalipDurumu) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  if (Array.isArray(data.customers) && !skip.has("customers")) {
    conn.prepare(`DELETE FROM services`).run();
    conn.prepare(`DELETE FROM part_sales`).run();
    conn.prepare(`DELETE FROM payments`).run();
    conn.prepare(`DELETE FROM gorusmeler`).run();
    conn.prepare(`DELETE FROM dosyalar`).run();
    conn.prepare(`DELETE FROM customer_kaliplar`).run();
    conn.prepare(`DELETE FROM customers`).run();
    for (const c of data.customers) {
      insertCustomer.run({
        id: c.id, name: c.name ?? null, phone: c.phone ?? null, email: c.email ?? null, adres: c.adres ?? null,
        city: c.city ?? null, ilce: c.ilce ?? null, country: c.country ?? null,
        yetkili1Ad: c.yetkili1Ad ?? null, yetkili1Tel: c.yetkili1Tel ?? null, yetkili2Ad: c.yetkili2Ad ?? null, yetkili2Tel: c.yetkili2Tel ?? null,
        contact: c.contact ?? null, aciklama: c.aciklama ?? null,
        model: c.model ?? null, serialNo: c.serialNo ?? null, kalipCapi: json(c.kalipCapi), seriNoBekliyor: toInt(c.seriNoBekliyor),
        satisYapan: c.satisYapan ?? null, installDate: c.installDate ?? null, warrantyEnd: c.warrantyEnd ?? null, faturali: c.faturali ?? null,
        faturaBedeli: c.faturaBedeli ?? null, fabrikaSatisBedeli: c.fabrikaSatisBedeli ?? null, komisyon: c.komisyon ?? null, currency: c.currency ?? null,
        kalanBorc: c.kalanBorc ?? null, isResale: toInt(c.isResale), prevOwners: json(c.prevOwners ?? []),
        kalip: c.kalip ?? null, kalipSayisi: c.kalipSayisi ?? null, extraKalipFiyati: c.extraKalipFiyati ?? null,
        deletedAt: c.deletedAt ?? null,
        bantlar: json(c.bantlar ?? []),
        konveyorSacId: c.konveyorSacId ?? null,
        bantSecimiId: c.bantSecimiId ?? null,
        sourceStockId: c.sourceStockId ?? null,
        fromTeklifId: c.fromTeklifId ?? null,
        odemePlani: json(c.odemePlani ?? []),
        brutKg: c.brutKg ?? null,
        tipSecimleri: json(c.tipSecimleri ?? {}),
        satisKuru: c.satisKuru ?? null,
        uretimTarihi: c.uretimTarihi ?? null,
        partiId: c.partiId ?? null,
        ...tevkifatYaz(c),
        makinaDurumu: c.makinaDurumu || null,
        ihracKayitli: ihracYaz(c),
        ...istisnaYaz(c), // spec 0164
        faturaTarihi: faturaTarihiYaz(c), // spec 0184
      });
      (c.kaliplar || []).forEach((k, idx) => {
        insertKalip.run(c.id, k.ad ?? null, k.olcu ?? null, k.fiyat ?? null, k.partSaleId ?? null, idx, toInt(k.uretimFormGonder), k.uretimFormId ?? null, k.kalipDurumu || null);
      });
    }
  }

  if (Array.isArray(data.services) && !skip.has("services")) {
    conn.prepare(`DELETE FROM services`).run();
    const stmt = conn.prepare(`
      INSERT INTO services (id, customer_id, type, repairPlace, date, tech, yapilanIsler, musteriTalimati, fabrikaNotu,
        servisUcreti, currency, faturaTipi, odendi, degisenParcalar, parcaUcretsizMi, parcaUcreti, parcaCurrency, parcaGarantiDisi,
        islemFirma, parcaAltuntastanMi, deletedAt,
        islemFirmaAd, islemFirmaYetkili, islemFirmaTel, islemFirmaUlke, islemFirmaSehir, islemFirmaAdres, durum, panoGizli,
        fabrikaGirisZamani, bakimBaslangicZamani, bitisZamani, yontem, vadeTarihi, tahsilEdildi, taksitSayisi, kartKomisyonu, tahsilatTarihi, hesapId,
        tevkifatli, tevkifatPay, tevkifatPayda, atolyeKaliplari,
        kalipFabrikaTeslim, kalipKargoFirma, kalipKargoTakipNo, kalipKargoTarih, kalipKargoSorumlusu, faturaTarihi)
      VALUES (@id, @customer_id, @type, @repairPlace, @date, @tech, @yapilanIsler, @musteriTalimati, @fabrikaNotu,
        @servisUcreti, @currency, @faturaTipi, @odendi, @degisenParcalar, @parcaUcretsizMi, @parcaUcreti, @parcaCurrency, @parcaGarantiDisi,
        @islemFirma, @parcaAltuntastanMi, @deletedAt,
        @islemFirmaAd, @islemFirmaYetkili, @islemFirmaTel, @islemFirmaUlke, @islemFirmaSehir, @islemFirmaAdres, @durum, @panoGizli,
        @fabrikaGirisZamani, @bakimBaslangicZamani, @bitisZamani, @yontem, @vadeTarihi, @tahsilEdildi, @taksitSayisi, @kartKomisyonu, @tahsilatTarihi, @hesapId,
        @tevkifatli, @tevkifatPay, @tevkifatPayda, @atolyeKaliplari,
        @kalipFabrikaTeslim, @kalipKargoFirma, @kalipKargoTakipNo, @kalipKargoTarih, @kalipKargoSorumlusu, @faturaTarihi)
    `);
    for (const s of data.services) {
      stmt.run({
        id: s.id, customer_id: s.customerId ?? null, type: s.type ?? null, repairPlace: s.repairPlace ?? null,
        date: s.date ?? null, tech: s.tech ?? null, yapilanIsler: s.yapilanIsler ?? null, musteriTalimati: s.musteriTalimati ?? null, fabrikaNotu: s.fabrikaNotu ?? null,
        servisUcreti: s.servisUcreti ?? null, currency: s.currency ?? null, faturaTipi: s.faturaTipi ?? null, odendi: toInt(s.odendi),
        degisenParcalar: json(s.degisenParcalar ?? []), parcaUcretsizMi: toInt(s.parcaUcretsizMi), parcaUcreti: s.parcaUcreti ?? null,
        parcaCurrency: s.parcaCurrency ?? null, parcaGarantiDisi: toInt(s.parcaGarantiDisi),
        islemFirma: s.islemFirma ?? null, parcaAltuntastanMi: toIntTriState(s.parcaAltuntastanMi),
        deletedAt: s.deletedAt ?? null,
        islemFirmaAd: s.islemFirmaAd ?? null, islemFirmaYetkili: s.islemFirmaYetkili ?? null, islemFirmaTel: s.islemFirmaTel ?? null,
        islemFirmaUlke: s.islemFirmaUlke ?? null, islemFirmaSehir: s.islemFirmaSehir ?? null, islemFirmaAdres: s.islemFirmaAdres ?? null, durum: s.durum ?? null, panoGizli: toInt(s.panoGizli),
        fabrikaGirisZamani: s.fabrikaGirisZamani ?? null, bakimBaslangicZamani: s.bakimBaslangicZamani ?? null, bitisZamani: s.bitisZamani ?? null,
        yontem: s.yontem ?? null, vadeTarihi: s.vadeTarihi ?? null, tahsilEdildi: s.yontem === "Çek" ? toInt(s.tahsilEdildi) : null,
        taksitSayisi: s.taksitSayisi ?? null, kartKomisyonu: s.kartKomisyonu ? json(s.kartKomisyonu) : null,
        tahsilatTarihi: s.tahsilatTarihi ?? null, hesapId: s.hesapId ?? null,
        ...tevkifatYaz(s), atolyeKaliplari: atolyeKalipYaz(s.atolyeKaliplari), ...kalipSevkYaz(s), faturaTarihi: faturaTarihiYaz(s),
      });
    }
  }

  if (Array.isArray(data.partSales) && !skip.has("partSales")) {
    conn.prepare(`DELETE FROM part_sales`).run();
    const stmt = conn.prepare(`
      INSERT INTO part_sales (id, customer_id, tur, ad, olcu, tarih, ucret, currency, odendi, faturaTipi, ucretsizMi, batchId, deletedAt, teklifId, uretimFormGonder, uretimFormId,
        satisFirma, satisFirmaAd, satisFirmaYetkili, satisFirmaTel, satisFirmaUlke, satisFirmaSehir,
        kargoDurum, kargoFirma, kargoTakipNo, kargoTarih, kargoSorumlusu, panoDusmeZamani, panoGizli, olusturmaZamani, fabrikaTeslim, teslimSekli,
        teslimatFarkli, teslimatAd, teslimatTel, teslimatAdres, teslimatUlke, teslimatSehir, teslimatIlce,
        yontem, vadeTarihi, tahsilEdildi, taksitSayisi, kartKomisyonu, tahsilatTarihi, teklifKalemId, hesapId,
        tevkifatli, tevkifatPay, tevkifatPayda, kalipDurumu, ihracKayitli, kdvIstisnali, tesvikBelgeNo, faturaTarihi)
      VALUES (@id, @customer_id, @tur, @ad, @olcu, @tarih, @ucret, @currency, @odendi, @faturaTipi, @ucretsizMi, @batchId, @deletedAt, @teklifId, @uretimFormGonder, @uretimFormId,
        @satisFirma, @satisFirmaAd, @satisFirmaYetkili, @satisFirmaTel, @satisFirmaUlke, @satisFirmaSehir,
        @kargoDurum, @kargoFirma, @kargoTakipNo, @kargoTarih, @kargoSorumlusu, @panoDusmeZamani, @panoGizli, @olusturmaZamani, @fabrikaTeslim, @teslimSekli,
        @teslimatFarkli, @teslimatAd, @teslimatTel, @teslimatAdres, @teslimatUlke, @teslimatSehir, @teslimatIlce,
        @yontem, @vadeTarihi, @tahsilEdildi, @taksitSayisi, @kartKomisyonu, @tahsilatTarihi, @teklifKalemId, @hesapId,
        @tevkifatli, @tevkifatPay, @tevkifatPayda, @kalipDurumu, @ihracKayitli, @kdvIstisnali, @tesvikBelgeNo, @faturaTarihi)
    `);
    for (const p of data.partSales) {
      stmt.run({
        id: p.id, customer_id: p.customerId ?? null, tur: p.tur ?? null, ad: p.ad ?? null, olcu: p.olcu ?? null,
        tarih: p.tarih ?? null, ucret: p.ucret ?? null, currency: p.currency ?? null, odendi: toInt(p.odendi),
        faturaTipi: p.faturaTipi ?? null, ucretsizMi: toInt(p.ucretsizMi), batchId: p.batchId ?? null,
        deletedAt: p.deletedAt ?? null,
        teklifId: p.teklifId ?? null, uretimFormGonder: toInt(p.uretimFormGonder), uretimFormId: p.uretimFormId ?? null,
        satisFirma: p.satisFirma ?? null, satisFirmaAd: p.satisFirmaAd ?? null, satisFirmaYetkili: p.satisFirmaYetkili ?? null,
        satisFirmaTel: p.satisFirmaTel ?? null, satisFirmaUlke: p.satisFirmaUlke ?? null, satisFirmaSehir: p.satisFirmaSehir ?? null,
        kargoDurum: p.kargoDurum ?? null, kargoFirma: p.kargoFirma ?? null, kargoTakipNo: p.kargoTakipNo ?? null,
        kargoTarih: p.kargoTarih ?? null, kargoSorumlusu: p.kargoSorumlusu ?? null, panoDusmeZamani: p.panoDusmeZamani ?? null,
        panoGizli: toInt(p.panoGizli), olusturmaZamani: p.olusturmaZamani ?? null, fabrikaTeslim: toInt(p.fabrikaTeslim), teslimSekli: p.teslimSekli ?? null,
        teslimatFarkli: toInt(p.teslimatFarkli), teslimatAd: p.teslimatAd ?? null, teslimatTel: p.teslimatTel ?? null,
        teslimatAdres: p.teslimatAdres ?? null, teslimatUlke: p.teslimatUlke ?? null, teslimatSehir: p.teslimatSehir ?? null, teslimatIlce: p.teslimatIlce ?? null,
        yontem: p.yontem ?? null, vadeTarihi: p.vadeTarihi ?? null, tahsilEdildi: toInt(p.tahsilEdildi),
        taksitSayisi: p.taksitSayisi ?? null, kartKomisyonu: p.kartKomisyonu ? json(p.kartKomisyonu) : null,
        tahsilatTarihi: p.tahsilatTarihi ?? null, teklifKalemId: p.teklifKalemId ?? null, hesapId: p.hesapId ?? null,
        ...tevkifatYaz(p),
        kalipDurumu: p.kalipDurumu || null,
        ihracKayitli: ihracYaz(p),
        ...istisnaYaz(p), // spec 0164
        faturaTarihi: faturaTarihiYaz(p), // spec 0184
      });
    }
  }

  if (Array.isArray(data.yedekParcaSatislar) && !skip.has("yedekParcaSatislar")) {
    conn.prepare(`DELETE FROM yedek_parca_tahsis`).run();
    conn.prepare(`DELETE FROM yedek_parca_satis`).run();
    const stmt = conn.prepare(`
      INSERT INTO yedek_parca_satis (id, dealer_id, musteri_id, aliciTipi, partId, miktar, birimFiyat, currency, tarih, odendi, faturaTipi,
        kargoFirma, kargoTakipNo, kargoTarih, kargoDurum, kargoSorumlusu, panoDusmeZamani, olusturmaZamani, notlar, panoGizli, batchId, fabrikaTeslim,
        disFirma, disFirmaAd, disFirmaYetkili, disFirmaTel, disFirmaAdres, disFirmaUlke, disFirmaSehir,
        teslimatFarkli, teslimatAd, teslimatTel, teslimatAdres, teslimatUlke, teslimatSehir, teslimatIlce,
        yontem, vadeTarihi, tahsilEdildi, taksitSayisi, kartKomisyonu, deletedAt, tahsilatTarihi, teklifId, teklifKalemId, hesapId,
        tevkifatli, tevkifatPay, tevkifatPayda, ucretsizMi, ihracKayitli, faturaTarihi)
      VALUES (@id, @dealer_id, @musteri_id, @aliciTipi, @partId, @miktar, @birimFiyat, @currency, @tarih, @odendi, @faturaTipi,
        @kargoFirma, @kargoTakipNo, @kargoTarih, @kargoDurum, @kargoSorumlusu, @panoDusmeZamani, @olusturmaZamani, @notlar, @panoGizli, @batchId, @fabrikaTeslim,
        @disFirma, @disFirmaAd, @disFirmaYetkili, @disFirmaTel, @disFirmaAdres, @disFirmaUlke, @disFirmaSehir,
        @teslimatFarkli, @teslimatAd, @teslimatTel, @teslimatAdres, @teslimatUlke, @teslimatSehir, @teslimatIlce,
        @yontem, @vadeTarihi, @tahsilEdildi, @taksitSayisi, @kartKomisyonu, @deletedAt, @tahsilatTarihi, @teklifId, @teklifKalemId, @hesapId,
        @tevkifatli, @tevkifatPay, @tevkifatPayda, @ucretsizMi, @ihracKayitli, @faturaTarihi)
    `);
    // id'yi SQLite atasın (customer_kaliplar deseni). tahsis saf çocuk kayıt; id uygulamada referans
    // edilmiyor. Eskiden t.id (okumada atanan rowid) ile yeni null'lar karışınca SQLite'ın null için
    // seçtiği rowid, sonraki açık id ile ÇAKIŞIYOR ve TÜM save transaction'ı geri alınıyordu
    // (UNIQUE constraint failed: yedek_parca_tahsis.id → servis+kargo hiç kaydedilmiyordu).
    const tStmt = conn.prepare(`
      INSERT INTO yedek_parca_tahsis (satis_id, miktar, customer_id, serialNo, makinaSerbest, tarih, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of data.yedekParcaSatislar) {
      stmt.run({
        id: s.id, dealer_id: s.dealerId ?? null, musteri_id: s.musteriId ?? null, aliciTipi: s.aliciTipi ?? null,
        partId: s.partId ?? null, miktar: s.miktar ?? null,
        birimFiyat: s.birimFiyat ?? null, currency: s.currency ?? null, tarih: s.tarih ?? null,
        odendi: toInt(s.odendi), faturaTipi: s.faturaTipi ?? null,
        kargoFirma: s.kargoFirma ?? null, kargoTakipNo: s.kargoTakipNo ?? null, kargoTarih: s.kargoTarih ?? null,
        kargoDurum: s.kargoDurum ?? null, kargoSorumlusu: s.kargoSorumlusu ?? null, panoDusmeZamani: s.panoDusmeZamani ?? null,
        olusturmaZamani: s.olusturmaZamani ?? null, notlar: s.notlar ?? null, panoGizli: toInt(s.panoGizli), batchId: s.batchId ?? null, fabrikaTeslim: toInt(s.fabrikaTeslim),
        disFirma: toInt(s.disFirma), disFirmaAd: s.disFirmaAd ?? null, disFirmaYetkili: s.disFirmaYetkili ?? null, disFirmaTel: s.disFirmaTel ?? null, disFirmaAdres: s.disFirmaAdres ?? null, disFirmaUlke: s.disFirmaUlke ?? null, disFirmaSehir: s.disFirmaSehir ?? null,
        teslimatFarkli: toInt(s.teslimatFarkli), teslimatAd: s.teslimatAd ?? null, teslimatTel: s.teslimatTel ?? null, teslimatAdres: s.teslimatAdres ?? null, teslimatUlke: s.teslimatUlke ?? null, teslimatSehir: s.teslimatSehir ?? null, teslimatIlce: s.teslimatIlce ?? null,
        yontem: s.yontem ?? null, vadeTarihi: s.vadeTarihi ?? null, tahsilEdildi: toInt(s.tahsilEdildi),
        taksitSayisi: s.taksitSayisi ?? null, kartKomisyonu: s.kartKomisyonu ? json(s.kartKomisyonu) : null, deletedAt: s.deletedAt ?? null,
        tahsilatTarihi: s.tahsilatTarihi ?? null, teklifId: s.teklifId ?? null, teklifKalemId: s.teklifKalemId ?? null, hesapId: s.hesapId ?? null,
        ...tevkifatYaz(s), ucretsizMi: s.ucretsizMi === true ? 1 : null, ihracKayitli: ihracYaz(s), faturaTarihi: faturaTarihiYaz(s),
      });
      (s.tahsisler || []).forEach((t, idx) => {
        tStmt.run(s.id, t.miktar ?? null, t.customerId ?? null, t.serialNo ?? null, t.makinaSerbest ?? null, t.tarih ?? null, idx);
      });
    }
  }

  if (Array.isArray(data.payments) && !skip.has("payments")) {
    conn.prepare(`DELETE FROM payments`).run();
    const stmt = conn.prepare(`INSERT INTO payments (id, customer_id, tarih, tutar, currency, note, yontem, vadeTarihi, tahsilEdildi, taksitSayisi, kartKomisyonu, deletedAt, hesapId, kur) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const p of data.payments) {
      stmt.run(p.id, p.customerId ?? null, p.tarih ?? null, p.tutar ?? null, p.currency ?? null, p.not ?? null, p.yontem ?? null, p.vadeTarihi ?? null, p.yontem === "Çek" ? toInt(p.tahsilEdildi) : null, p.taksitSayisi ?? null, p.kartKomisyonu ? json(p.kartKomisyonu) : null, p.deletedAt ?? null, p.hesapId ?? null, Number(p.kur) > 0 ? Number(p.kur) : null);
    }
  }

  // gorusmeler.customer_id ve dosyalar.customer_id → customers(id) FK'si taşır. Bir müşteri Çöp
  // Kutusu'ndan KALICI silindiğinde (SettingsTrash) bu çocuk kayıtlar temizlenmezse customerId artık
  // var olmayan bir müşteriye işaret eder → INSERT "FOREIGN KEY constraint failed" ile TÜM save
  // transaction'ını geri alır ve uygulamada HİÇBİR alan kaydedilemez hale gelir. Savunma: yazımdan önce
  // geçerli müşteri id kümesini (tablo bu noktada zaten yazılmış durumda) kur, yetim referanslı satırları
  // atla. Böylece hem geçmişte oluşmuş yetimler bir sonraki kayıtta kendiliğinden temizlenir (self-heal),
  // hem de gelecekte hangi yoldan gelirse gelsin yetim FK save'i bir daha kilitleyemez.
  const gecerliMusteriIdler = new Set(conn.prepare(`SELECT id FROM customers`).all().map((r) => r.id));
  const musteriYetimMi = (cid) => cid != null && !gecerliMusteriIdler.has(cid);
  let atlananYetim = 0;

  if (Array.isArray(data.gorusmeler) && !skip.has("gorusmeler")) {
    conn.prepare(`DELETE FROM gorusmeler`).run();
    const stmt = conn.prepare(`INSERT INTO gorusmeler (id, customer_id, tarih, tur, notField, takipTarihi, tamamlandi, kullanici, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const g of data.gorusmeler) {
      if (musteriYetimMi(g.customerId)) { atlananYetim++; continue; }
      stmt.run(g.id, g.customerId ?? null, g.tarih ?? null, g.tur ?? null, g.not ?? null, g.takipTarihi ?? null, toInt(g.tamamlandi), g.kullanici ?? null, g.deletedAt ?? null);
    }
  }

  if (Array.isArray(data.dosyalar) && !skip.has("dosyalar")) {
    conn.prepare(`DELETE FROM dosyalar`).run();
    const stmt = conn.prepare(`INSERT INTO dosyalar (id, customer_id, dealer_id, refType, refId, ad, dosyaAdi, boyut, tur, tarih, ekleyen, aciklama, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const d of data.dosyalar) {
      if (musteriYetimMi(d.customerId)) { atlananYetim++; continue; }
      stmt.run(d.id, d.customerId ?? null, d.dealerId ?? null, d.refType ?? null, d.refId ?? null, d.ad ?? null, d.dosyaAdi ?? null, d.boyut ?? null, d.tur ?? null, d.tarih ?? null, d.ekleyen ?? null, d.aciklama ?? null, d.deletedAt ?? null);
    }
  }
  if (atlananYetim > 0) console.warn(`Yetim FK temizliği: müşterisi silinmiş ${atlananYetim} görüşme/dosya kaydı atlandı.`);

  if (Array.isArray(data.dealers) && !skip.has("dealers")) {
    conn.prepare(`DELETE FROM dealers`).run();
    const stmt = conn.prepare(`INSERT INTO dealers (id, name, contact, phone, email, adres, country, city, ilce, note, bayiMi, anlasmaliServisMi, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const d of data.dealers) stmt.run(d.id, d.name ?? null, d.contact ?? null, d.phone ?? null, d.email ?? null, d.adres ?? null, d.country ?? null, d.city ?? null, d.ilce ?? null, d.note ?? null, toIntTriState(d.bayiMi), toInt(d.anlasmaliServisMi), d.deletedAt ?? null);
  }

  if (Array.isArray(data.stock) && !skip.has("stock")) {
    conn.prepare(`DELETE FROM stock`).run();
    const stmt = conn.prepare(`INSERT INTO stock (id, model, serialNo, addedDate, note, parcalar, deletedAt, uretimTarihi, partiId, uretimDurumu, kalipCapi, iadeId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    // Spec 0101 C3: boş çap renderer'da (utils.kalipCapiYaz) gövdeden düşer; burada yalnız alan yokluğu NULL olur.
    for (const s of data.stock) stmt.run(s.id, s.model ?? null, s.serialNo ?? null, s.addedDate ?? null, s.note ?? null, json(s.parcalar ?? []), s.deletedAt ?? null, s.uretimTarihi ?? null, s.partiId ?? null, s.uretimDurumu || null, s.kalipCapi == null ? null : json(s.kalipCapi), s.iadeId ?? null);
  }

  if (Array.isArray(data.notes) && !skip.has("notes")) {
    conn.prepare(`DELETE FROM notes`).run();
    const stmt = conn.prepare(`INSERT INTO notes (id, content, updatedAt, olusturan, deletedAt) VALUES (?, ?, ?, ?, ?)`);
    for (const n of data.notes) stmt.run(n.id, n.content ?? null, n.updatedAt ?? null, n.olusturan ?? null, n.deletedAt ?? null);
  }

  if (Array.isArray(data.parts) && !skip.has("parts")) {
    conn.prepare(`DELETE FROM parts`).run();
    const stmt = conn.prepare(`INSERT INTO parts (id, ad, adEN, kod, tanim, tanimEN, fiyatTRY, fiyatUSD, fiyatEUR, models, deletedAt, tip, resim, maliyet, hammaddeler, maliyetGecmisi, setIcerigi, malzemeSatiri, fiyatKipi, karKati, maliyetKalemleri, tedarikciId, olcu, hammaddeAdi, cins, maliyetParaBirimi, maliyetKuru) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`); // spec 0141 D-R1: emniyetPayi ölü sütun
    for (const p of data.parts) stmt.run(p.id, p.ad ?? null, p.adEN ?? null, p.kod ?? null, p.tanim ?? null, p.tanimEN ?? null, p.fiyatTRY ?? null, p.fiyatUSD ?? null, p.fiyatEUR ?? null, json(p.models ?? []), p.deletedAt ?? null, p.tip ?? "Standart", p.resim ?? null, p.maliyet ?? null, hammaddeYaz(p.hammaddeler), hammaddeYaz(p.maliyetGecmisi), hammaddeYaz(p.setIcerigi), nesneYaz(p.malzemeSatiri), p.fiyatKipi === "maliyet" ? "maliyet" : null, p.karKati ?? null, hammaddeYaz(p.maliyetKalemleri), p.tedarikciId == null || p.tedarikciId === "" ? null : p.tedarikciId, bilgiYaz(p.olcu), bilgiYaz(p.hammaddeAdi), bilgiYaz(p.cins), bilgiYaz(p.maliyetParaBirimi), kurYaz(p.maliyetKuru));
  }

  if (Array.isArray(data.partStock) && !skip.has("partStock")) {
    conn.prepare(`DELETE FROM part_stock`).run();
    const stmt = conn.prepare(`INSERT INTO part_stock (id, part_id, miktar, notlar, sonGuncelleme) VALUES (?, ?, ?, ?, ?)`);
    for (const s of data.partStock) stmt.run(s.id, s.partId ?? null, s.miktar ?? 0, s.notlar ?? null, s.sonGuncelleme ?? null);
  }

  if (Array.isArray(data.partStockLog) && !skip.has("partStockLog")) {
    conn.prepare(`DELETE FROM part_stock_log`).run();
    const stmt = conn.prepare(`INSERT INTO part_stock_log (id, part_id, miktar, tip, referans_id, tarih, notlar) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const l of data.partStockLog) stmt.run(l.id, l.partId ?? null, l.miktar ?? 0, l.tip ?? null, l.referansId ?? null, l.tarih ?? null, l.notlar ?? null);
  }

  if (Array.isArray(data.kalipDefs) && !skip.has("kalipDefs")) {
    conn.prepare(`DELETE FROM kalip_defs`).run();
    const stmt = conn.prepare(`INSERT INTO kalip_defs (id, ad, deletedAt, kod, urunAdi, urunAdiEN, tanim, tanimEN, resim) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const k of data.kalipDefs) stmt.run(k.id, k.ad ?? null, k.deletedAt ?? null, k.kod ?? null, k.urunAdi ?? null, k.urunAdiEN ?? null, k.tanim ?? null, k.tanimEN ?? null, k.resim ?? null);
  }

  if (Array.isArray(data.standardModels) && !skip.has("standardModels")) {
    conn.prepare(`DELETE FROM standard_models`).run();
    const stmt = conn.prepare(`INSERT INTO standard_models (model, sogutma, kapasite, kalip, kompresor, tanim, tanimEN, defaultParcalar, defaultBantlar, urunAdi, urunAdiEN, resim, ekMaliyetler, karKatsayisi, kalipListeFiyati) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const m of data.standardModels) stmt.run(m.model, m.sogutma ?? null, m.kapasite ?? null, m.kalip ?? null, m["kompresör"] ?? null, m.tanim ?? null, m.tanimEN ?? null, json(m.defaultParcalar ?? []), json(m.defaultBantlar ?? []), m.urunAdi ?? null, m.urunAdiEN ?? null, m.resim ?? null, ekMaliyetYaz(m.ekMaliyetler), m.karKatsayisi ?? null, m.kalipListeFiyati ?? null);
  }

  if (Array.isArray(data.customModels) && !skip.has("customModels")) {
    conn.prepare(`DELETE FROM custom_models`).run();
    const stmt = conn.prepare(`INSERT INTO custom_models (model, sogutma, kapasite, kalip, kompresor, deletedAt, tanim, tanimEN, defaultParcalar, defaultBantlar, urunAdi, urunAdiEN, resim, ekMaliyetler, karKatsayisi, kalipListeFiyati) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const m of data.customModels) stmt.run(m.model, m.sogutma ?? null, m.kapasite ?? null, m.kalip ?? null, m["kompresör"] ?? null, m.deletedAt ?? null, m.tanim ?? null, m.tanimEN ?? null, json(m.defaultParcalar ?? []), json(m.defaultBantlar ?? []), m.urunAdi ?? null, m.urunAdiEN ?? null, m.resim ?? null, ekMaliyetYaz(m.ekMaliyetler), m.karKatsayisi ?? null, m.kalipListeFiyati ?? null);
  }

  // Parça tipleri: küçük ve şeması esnek (davranış bayrakları) olduğu için kendi tablosu
  // yerine meta'da tek JSON satırı olarak saklanır (soft-delete için deletedAt dahil korunur).
  if (Array.isArray(data.partTypeDefs) && !skip.has("partTypeDefs")) {
    conn.prepare(`INSERT INTO meta (key, value) VALUES ('partTypeDefs', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(data.partTypeDefs));
  }

  // Firma çalışanları (servis panosu teknisyen seçici + servis formu). Küçük {id, ad} listesi;
  // partTypeDefs gibi meta'da tek JSON satırı (ayrı tablo/kolon migration gerekmez).
  // Spec 0168 R1, R3, Karar 37: ortaklar listesi (calisanlar emsali, meta JSON; çöpe girmez). Boş liste satırı siler.
  if (Array.isArray(data.ortaklar) && !skip.has("ortaklar")) {
    if (data.ortaklar.length) conn.prepare(`INSERT INTO meta (key, value) VALUES ('ortaklar', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(data.ortaklar));
    else conn.prepare(`DELETE FROM meta WHERE key = 'ortaklar'`).run();
  }
  // Spec 0170 R2/3: gelir türleri meta JSON (calisanlar deseni; kalıcı silinir). Boş liste satırı siler (0168 emsali).
  if (Array.isArray(data.gelirTurleri) && !skip.has("gelirTurleri")) {
    if (data.gelirTurleri.length) conn.prepare(`INSERT INTO meta (key, value) VALUES ('gelirTurleri', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(data.gelirTurleri));
    else conn.prepare(`DELETE FROM meta WHERE key = 'gelirTurleri'`).run();
  }
  if (Array.isArray(data.calisanlar) && !skip.has("calisanlar")) {
    conn.prepare(`INSERT INTO meta (key, value) VALUES ('calisanlar', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(data.calisanlar));
  }

  // ── Gider kaydı (spec 0001) ──
  // Gider türleri: küçük {id, ad, davranis} tanım listesi; calisanlar gibi meta'da tek JSON satırı.
  if (Array.isArray(data.giderTurleri) && !skip.has("giderTurleri")) {
    conn.prepare(`INSERT INTO meta (key, value) VALUES ('giderTurleri', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(data.giderTurleri));
  }
  if (Array.isArray(data.giderler) && !skip.has("giderler")) {
    conn.prepare(`DELETE FROM gider_model_satirlari`).run();
    conn.prepare(`DELETE FROM gider_taksitleri`).run();
    conn.prepare(`DELETE FROM gider_ek_odemeleri`).run();
    conn.prepare(`DELETE FROM giderler`).run();
    const stmt = conn.prepare(`
      INSERT INTO giderler (id, tarih, turId, aciklama, tedarikciId, tutar, kdvOrani, odemeYontemi, sonOdemeTarihi, odendi, odemeTarihi,
        stopajOrani, girisYonu, netTutar, calisanId, calisanAd, resmiTutar, eldenTutar, tanimId, donem, atamaTur, makinaTur, makinaId, deletedAt, kdvYonu, sgkTutar, yolParasi, dagitimAy,
        tevkifatli, tevkifatPay, tevkifatPayda, kisitliGider, indirilebilirOran, dovizTutar, kur, paraBirimi, vergiDonemId, vergiTaksitId, faturasiz)
      VALUES (@id, @tarih, @turId, @aciklama, @tedarikciId, @tutar, @kdvOrani, @odemeYontemi, @sonOdemeTarihi, @odendi, @odemeTarihi,
        @stopajOrani, @girisYonu, @netTutar, @calisanId, @calisanAd, @resmiTutar, @eldenTutar, @tanimId, @donem, @atamaTur, @makinaTur, @makinaId, @deletedAt, @kdvYonu, @sgkTutar, @yolParasi, @dagitimAy,
        @tevkifatli, @tevkifatPay, @tevkifatPayda, @kisitliGider, @indirilebilirOran, @dovizTutar, @kur, @paraBirimi, @vergiDonemId, @vergiTaksitId, @faturasiz)
    `);
    // Alt satıra id verilmez (yedek_parca_tahsis dersi: rowid çakışması tüm kaydı geri alıyordu).
    const mStmt = conn.prepare(`INSERT INTO gider_model_satirlari (gider_id, modelAd, birimMaliyet, adet, sort_order) VALUES (?, ?, ?, ?, ?)`);
    const ekStmt = conn.prepare(`INSERT INTO gider_ek_odemeleri (gider_id, tur, aciklama, resmiTutar, eldenTutar, sort_order) VALUES (?, ?, ?, ?, ?, ?)`);
    const tkStmt = conn.prepare(`INSERT INTO gider_taksitleri (gider_id, taksit_id, hedef, sira, vade, tutar, odendi, odemeTarihi, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const g of data.giderler) {
      stmt.run({
        id: g.id, tarih: g.tarih ?? null, turId: g.turId ?? null, aciklama: g.aciklama ?? null, tedarikciId: g.tedarikciId ?? null,
        tutar: g.tutar ?? null, kdvOrani: g.kdvOrani ?? null, odemeYontemi: g.odemeYontemi ?? null, sonOdemeTarihi: g.sonOdemeTarihi ?? null,
        odendi: toInt(g.odendi), odemeTarihi: g.odemeTarihi ?? null,
        stopajOrani: g.stopajOrani ?? null, girisYonu: g.girisYonu ?? null, netTutar: g.netTutar ?? null,
        calisanId: g.calisanId ?? null, calisanAd: g.calisanAd ?? null, resmiTutar: g.resmiTutar ?? null, eldenTutar: g.eldenTutar ?? null,
        tanimId: g.tanimId ?? null, donem: g.donem ?? null,
        atamaTur: g.atamaTur ?? null, makinaTur: g.makinaTur ?? null, makinaId: g.makinaId ?? null, deletedAt: g.deletedAt ?? null,
        kdvYonu: g.kdvYonu ?? null, sgkTutar: g.sgkTutar ?? null, yolParasi: g.yolParasi ?? null, dagitimAy: dagitimAyYaz(g.dagitimAy),
        ...tevkifatYaz(g), ...kisitYaz(g), dovizTutar: g.dovizTutar ?? null, kur: g.kur ?? null, paraBirimi: g.paraBirimi ?? null,
        vergiDonemId: g.vergiDonemId ?? null, vergiTaksitId: g.vergiTaksitId ?? null, faturasiz: faturasizYaz(g),
      });
      (g.modelSatirlari || []).forEach((m, idx) => mStmt.run(g.id, m.modelAd ?? null, m.birimMaliyet ?? null, m.adet ?? null, idx));
      (g.ekOdemeler || []).forEach((e, idx) => ekStmt.run(g.id, e.tur ?? null, e.aciklama ?? null, e.resmiTutar ?? null, e.eldenTutar ?? null, idx));
      (g.taksitler || []).forEach((t, idx) => tkStmt.run(g.id, t.id ?? null, t.hedef ?? null, t.sira ?? null, t.vade ?? null, t.tutar ?? null, toInt(t.odendi), t.odemeTarihi ?? null, idx));
    }
  }
  if (Array.isArray(data.giderTanimlari) && !skip.has("giderTanimlari")) {
    conn.prepare(`DELETE FROM gider_tanimlari`).run();
    const stmt = conn.prepare(`INSERT INTO gider_tanimlari (id, turId, ad, tutar, kdvOrani, baslangicAy, bitisAy, calisanId, girisYonu, tedarikciId, odemeYontemi, atamaTur, makinaTur, makinaId, modelSatirlari, uretilenAylar, kapatildi, kdvYonu, dagitimAy, tevkifatli, tevkifatPay, tevkifatPayda, deletedAt, kisitliGider, indirilebilirOran, faturasiz) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const t of data.giderTanimlari) {
      stmt.run(t.id, t.turId ?? null, t.ad ?? null, t.tutar ?? null, t.kdvOrani ?? null, t.baslangicAy ?? null, t.bitisAy ?? null, t.calisanId ?? null, t.girisYonu ?? null, t.tedarikciId ?? null, t.odemeYontemi ?? null, t.atamaTur ?? null, t.makinaTur ?? null, t.makinaId ?? null, json(t.modelSatirlari ?? []), json(t.uretilenAylar ?? []), toInt(t.kapatildi), t.kdvYonu ?? null, dagitimAyYaz(t.dagitimAy), ...Object.values(tevkifatYaz(t)), t.deletedAt ?? null, ...Object.values(kisitYaz(t)), faturasizYaz(t));
    }
  }
  if (Array.isArray(data.kasaHesaplari) && !skip.has("kasaHesaplari")) {
    conn.prepare(`DELETE FROM kasa_hesaplari`).run();
    const stmt = conn.prepare(`INSERT INTO kasa_hesaplari (id, ad, tur, paraBirimi, acilisBakiyesi, acilisTarihi, kapali, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const h of data.kasaHesaplari) stmt.run(h.id, h.ad ?? null, h.tur ?? null, h.paraBirimi ?? null, h.acilisBakiyesi ?? null, h.acilisTarihi ?? null, toInt(h.kapali), h.deletedAt ?? null);
  }
  if (Array.isArray(data.hesapHareketleri) && !skip.has("hesapHareketleri")) {
    conn.prepare(`DELETE FROM hesap_hareketleri`).run();
    const stmt = conn.prepare(`INSERT INTO hesap_hareketleri (id, tur, tarih, tutar, yontem, hesapId, karsiHesapId, giderId, taksitId, tamKapatir, kaynak, gocKaynak, aciklama, calisanId, cekId, deletedAt, yon, dovizTutar, kur, paraBirimi, karsiTutar, karsiParaBirimi, tedarikciId, ortakCariId, vade, odendi, iadeId)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const m of data.hesapHareketleri) stmt.run(m.id, m.tur ?? null, m.tarih ?? null, m.tutar ?? null, m.yontem ?? null, m.hesapId ?? null, m.karsiHesapId ?? null,
      m.giderId ?? null, m.taksitId ?? null, toInt(m.tamKapatir), m.kaynak ?? null, m.gocKaynak ?? null, m.aciklama ?? null, m.calisanId ?? null, m.cekId ?? null, m.deletedAt ?? null, m.yon || null,
      m.dovizTutar ?? null, m.kur ?? null, m.paraBirimi || null, m.karsiTutar ?? null, m.karsiParaBirimi || null, m.tedarikciId ?? null,
      m.ortakCariId ?? null, m.vade || null, m.odendi == null ? null : toInt(m.odendi), m.iadeId ?? null);
  }
  if (Array.isArray(data.kasaKapsamDisi) && !skip.has("kasaKapsamDisi")) {
    conn.prepare(`DELETE FROM kasa_kapsam_disi`).run();
    const stmt = conn.prepare(`INSERT INTO kasa_kapsam_disi (id, tur, kaynak, kayitId, zaman) VALUES (?, ?, ?, ?, ?)`);
    for (const g of data.kasaKapsamDisi) stmt.run(g.id, g.tur ?? null, g.kaynak ?? null, g.kayitId ?? null, g.zaman ?? null);
  }
  // Spec 0040: çek kaydı yalnız kendi alanlarını taşır (Q2); geçmiş kimliksiz alt satırlar, tek JSON sütunu (R12).
  if (Array.isArray(data.cekler) && !skip.has("cekler")) {
    conn.prepare(`DELETE FROM cekler`).run();
    const stmt = conn.prepare(`INSERT INTO cekler (id, paymentId, no, banka, kesideci, tur, durum, gecmis, yon, tutar, currency, vadeTarihi, tarih, kimden, customerId, alacakliTur, alacakliId, alacakliAd, hesapId, aciklama, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const c of data.cekler) stmt.run(c.id, c.paymentId ?? null, c.no ?? null, c.banka ?? null, c.kesideci ?? null, c.tur ?? null, c.durum ?? null, json(Array.isArray(c.gecmis) ? c.gecmis : []),
      c.yon ?? null, c.tutar ?? null, c.currency ?? null, c.vadeTarihi ?? null, c.tarih ?? null, c.kimden ?? null, c.customerId ?? null,
      c.alacakliTur ?? null, c.alacakliId ?? null, c.alacakliAd ?? null, c.hesapId ?? null, c.aciklama ?? null, c.deletedAt ?? null);
  }
  if (Array.isArray(data.uretimPartileri) && !skip.has("uretimPartileri")) {
    conn.prepare(`DELETE FROM uretim_partileri`).run();
    const stmt = conn.prepare(`INSERT INTO uretim_partileri (id, ad, baslangicAy, bitisAy, aciklama, kapanmaZamani, kapanisOrtaklari, deletedAt, planlananAdetler, kapanisGenelHavuzlari, kapanisMaliyeti) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const p of data.uretimPartileri) stmt.run(p.id, p.ad ?? null, p.baslangicAy ?? null, p.bitisAy ?? null, p.aciklama ?? null, p.kapanmaZamani ?? null, p.kapanisOrtaklari ? json(p.kapanisOrtaklari) : null, p.deletedAt ?? null, planYaz(p.planlananAdetler), p.kapanisGenelHavuzlari && Object.keys(p.kapanisGenelHavuzlari).length ? json(p.kapanisGenelHavuzlari) : null, p.kapanisMaliyeti && typeof p.kapanisMaliyeti === "object" && p.kapanisMaliyeti.kapanisGunu ? json(p.kapanisMaliyeti) : null);
  }
  if (Array.isArray(data.tedarikciler) && !skip.has("tedarikciler")) {
    conn.prepare(`DELETE FROM tedarikciler`).run();
    const stmt = conn.prepare(`INSERT INTO tedarikciler (id, ad, yetkili, telefon, eposta, vergiDairesi, vergiNo, adres, notField, deletedAt, hammadde) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const t of data.tedarikciler) stmt.run(t.id, t.ad ?? null, t.yetkili ?? null, t.telefon ?? null, t.eposta ?? null, t.vergiDairesi ?? null, t.vergiNo ?? null, t.adres ?? null, t.not ?? null, t.deletedAt ?? null, t.hammadde === true ? 1 : null);
  }
  // Spec 0132 C5: malzeme kataloğu.
  // Spec 0170 C3, AC-28, AC-32: gelir kaydı yalnız beş alan; para birimi ve KDV yazılmaz (sütunu yok).
  // Spec 0171 C6: satıştan iade.
  if (Array.isArray(data.iadeler) && !skip.has("iadeler")) {
    conn.prepare(`DELETE FROM iadeler`).run();
    const stmt = conn.prepare(`INSERT INTO iadeler (id, satisTur, satisId, tarih, paraBirimi, kur, neden, aciklama, donmus, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const i of data.iadeler) stmt.run(i.id, i.satisTur ?? null, i.satisId ?? null, i.tarih ?? null, i.paraBirimi || null, i.kur ?? null, i.neden || null, i.aciklama || null,
      i.donmus == null ? null : json(i.donmus), i.deletedAt ?? null);
  }
  if (Array.isArray(data.digerGelirler) && !skip.has("digerGelirler")) {
    conn.prepare(`DELETE FROM diger_gelirler`).run();
    const stmt = conn.prepare(`INSERT INTO diger_gelirler (id, tarih, turId, tutar, aciklama, deletedAt) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const g of data.digerGelirler) stmt.run(g.id, g.tarih ?? null, g.turId ?? null, g.tutar ?? null, g.aciklama || null, g.deletedAt ?? null);
  }
  if (Array.isArray(data.vergiDonemleri) && !skip.has("vergiDonemleri")) { // spec 0167
    conn.prepare(`DELETE FROM vergi_donemleri`).run();
    // Spec 0178 R17: `taksitOdemeleri` ölü sütun (şemada kalır; ne yazılır ne okunur).
    const stmt = conn.prepare(`INSERT INTO vergi_donemleri (id, ad, tur, baslangicAy, bitisAy, girdiler, kapanis, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const doluNesne = (o) => (o && typeof o === "object" && Object.keys(o).length ? json(o) : null);
    for (const d of data.vergiDonemleri) stmt.run(d.id, d.ad ?? null, d.tur ?? null, d.baslangicAy ?? null, d.bitisAy ?? null, doluNesne(d.girdiler), doluNesne(d.kapanis), d.deletedAt ?? null);
  }
  if (Array.isArray(data.malzemeler) && !skip.has("malzemeler")) {
    conn.prepare(`DELETE FROM malzemeler`).run();
    // Spec 0141 D-R1: emniyetPayi ölü sütun. Spec 0143 D-R2, D-R2/2: boyFiyati ve geldigiBoy de ölü sütun (şemada kalır, yazılmaz;
    // tablo her kayıtta silinip yeniden yazıldığı için ilk kayıttan sonra iki sütun bütün satırlarda NULL olur).
    const stmt = conn.prepare(`INSERT INTO malzemeler (id, ad, alasim, ozgulAgirlik, kiloFiyati, paraBirimi, kur, bantlar, tedarikciId, asgariSiparis, fire, fiyatGecmisi, deletedAt, fireBantlari) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const m of data.malzemeler) stmt.run(m.id, m.ad ?? null, m.alasim ?? null, m.ozgulAgirlik ?? null, m.kiloFiyati ?? null, m.paraBirimi ?? null, m.kur ?? null, hammaddeYaz(m.bantlar), m.tedarikciId ?? null, m.asgariSiparis ?? null, m.fire ?? null, hammaddeYaz(m.fiyatGecmisi), m.deletedAt ?? null, hammaddeYaz(m.fireBantlari));
  }
  // Spec 0138 R17/2 (AC-32): dış işlem yazma yolu kaldırıldı; gövdede gelse bile ölü tablo boşaltılmaz (0082 emsali).
  // Spec 0082 R6 (B2): standart gider yazma yolu kaldırıldı; gövdede gelse bile tablo boşaltılmaz.

  if (Array.isArray(data.teklifler) && !skip.has("teklifler")) {
    conn.prepare(`DELETE FROM teklifler`).run();
    const stmt = conn.prepare(`INSERT INTO teklifler (id, type, no, tarih, dil, currency, customer_id, firma, yetkili, tel, vergiNo, vergiDairesi, adres, email, authority, forwarder, satirlar, iskonto, kdvOrani, odemeSekli, teslimSekli, teslimSuresi, teslimTarihi, notField, ek, teklifGecerlilik, kur, kurRate, teslimYeri, gtipNo, durum, createdAt, deletedAt, parentTeklifId, satisTamam, tur, country, city, modelYiliDegeri, customFieldValues, takipKapali, aliciTipi, dealer_id, nihaiMusteriId, uretilenKalemler) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const t of data.teklifler) {
      stmt.run(t.id, t.type ?? null, t.no ?? null, t.tarih ?? null, t.dil ?? null, t.currency ?? null, t.customerId ?? null, t.firma ?? null, t.yetkili ?? null, t.tel ?? null, t.vergiNo ?? null, t.vergiDairesi ?? null, t.adres ?? null, t.email ?? null, t.authority ?? null, t.forwarder ?? null, json(t.satirlar ?? []), t.iskonto ?? null, t.kdvOrani ?? null, t.odemeSekli ?? null, t.teslimSekli ?? null, t.teslimSuresi ?? null, t.teslimTarihi ?? null, t.not ?? null, t.ek ?? null, t.teklifGecerlilik ?? null, t.kur ?? null, t.kurRate ?? null, t.teslimYeri ?? null, t.gtipNo ?? null, t.durum ?? null, t.createdAt ?? null, t.deletedAt ?? null, t.parentTeklifId ?? null, toIntTriState(t.satisTamam), t.tur ?? null, t.country ?? null, t.city ?? null, t.modelYiliDegeri ?? null, json(t.customFieldValues ?? {}), toInt(t.takipKapali), t.aliciTipi ?? null, t.dealerId ?? null, t.nihaiMusteriId ?? null, t.uretilenKalemler ? json(t.uretilenKalemler) : null);
    }
  }

  if (data.factory && !skip.has("factory")) {
    conn.prepare(`DELETE FROM factory`).run();
    const f = data.factory;
    conn.prepare(`INSERT INTO factory (id, name, contact, phone, email, adres, country, city, ilce, note, bankaAdi, hesapAdi, swift, ibanTL, ibanEUR, ibanUSD, gtipNo, bankalar, evrakFirmaAdi, web, faturaFirmaAdi, haritaKonum, kimlikGecmisi) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(f.name ?? null, f.contact ?? null, f.phone ?? null, f.email ?? null, f.adres ?? null, f.country ?? null, f.city ?? null, f.ilce ?? null, f.note ?? null,
           f.bankaAdi ?? null, f.hesapAdi ?? null, f.swift ?? null, f.ibanTL ?? null, f.ibanEUR ?? null, f.ibanUSD ?? null, f.gtipNo ?? null,
           Array.isArray(f.bankalar) ? json(f.bankalar) : null, f.evrakFirmaAdi ?? null, f.web ?? null, f.faturaFirmaAdi ?? null,
           f.haritaKonum ? json(f.haritaKonum) : null,
           Array.isArray(f.kimlikGecmisi) && f.kimlikGecmisi.length ? json(f.kimlikGecmisi) : null);
  }

  if (data.appSettings && !skip.has("appSettings")) {
    conn.prepare(`DELETE FROM app_settings`).run();
    const s = data.appSettings;
    conn.prepare(`INSERT INTO app_settings (id, autoBackup, backupFolder, frequency, lastBackup, kdvRate, kdvRates, kaseResmi, pinnedPartIds, evrakFormConfig, autoLockMinutes, teklifTakipGun, tahsilatTakipGun, translations, mailTemplates, calismaSaatleri, servisAlarm, krediKartiKomisyonlari, musteriSutunlari, analizGizliModeller, giderAyarlari, maliyetAyarlari, uretimdeOlmayanModeller, fiyatAyarlari, cinsSirasi, vergiAyarlari, faturaTarihiEsikAy) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(toInt(s.autoBackup), s.backupFolder ?? null, s.frequency ?? null, s.lastBackup ?? null, s.kdvRate ?? null, json(s.kdvRates), s.kaseResmi ?? null, json(s.pinnedPartIds ?? []), json(s.evrakFormConfig ?? null), s.autoLockMinutes ?? null, s.teklifTakipGun ?? null, s.tahsilatTakipGun ?? null, json(s.translations ?? null), json(s.mailTemplates ?? null), json(s.calismaSaatleri ?? null), json(s.servisAlarm ?? null), json(s.krediKartiKomisyonlari ?? null), json(s.musteriSutunlari ?? null), json(s.analizGizliModeller ?? []), json(s.giderAyarlari ?? null), s.maliyetAyarlari ? json(s.maliyetAyarlari) : null, s.uretimdeOlmayanModeller?.length ? json(s.uretimdeOlmayanModeller) : null, s.fiyatAyarlari && Object.keys(s.fiyatAyarlari).length ? json(s.fiyatAyarlari) : null, Array.isArray(s.cinsSirasi) && s.cinsSirasi.length ? json(s.cinsSirasi) : null,
           Array.isArray(s.vergiAyarlari?.tablolar) && s.vergiAyarlari.tablolar.length ? json(s.vergiAyarlari) : null,
           typeof s.faturaTarihiEsikAy === "string" && s.faturaTarihiEsikAy.trim() ? s.faturaTarihiEsikAy.trim() : null);
  }

  if (Array.isArray(data.faturalar) && !skip.has("faturalar")) {
    conn.prepare(`DELETE FROM faturalar`).run();
    const stmtF = conn.prepare(`INSERT INTO faturalar (id, no, tarih, firma, adres, ulke, sehir, vatId, localTaxNo, satirlar, currency, kur, origin, payment, delivery, paketAdedi, brutAgirlik, olculer, gtipNo, notField, createdAt, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const f of data.faturalar) {
      stmtF.run(f.id, f.no ?? null, f.tarih ?? null, f.firma ?? null, f.adres ?? null, f.ulke ?? null, f.sehir ?? null, f.vatId ?? null, f.localTaxNo ?? null, json(f.satirlar ?? []), f.currency ?? null, f.kur ?? null, f.origin ?? null, f.payment ?? null, f.delivery ?? null, f.paketAdedi ?? null, f.brutAgirlik ?? null, f.olculer ?? null, f.gtipNo ?? null, f.not ?? null, f.createdAt ?? null, f.deletedAt ?? null);
    }
  }

  if (Array.isArray(data.uretimFormlari) && !skip.has("uretimFormlari")) {
    conn.prepare(`DELETE FROM uretim_formlari`).run();
    const stmtU = conn.prepare(`INSERT INTO uretim_formlari (id, tarih, baslangicTarihi, bitisTarihi, kapali, notField, createdAt, satirlar, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const u of data.uretimFormlari) {
      const bas = u.baslangicTarihi ?? u.tarih ?? null;
      const bit = u.bitisTarihi ?? u.tarih ?? null;
      stmtU.run(u.id, bas, bas, bit, u.kapali ? 1 : 0, u.not ?? null, u.createdAt ?? null, json(u.satirlar ?? []), u.deletedAt ?? null);
    }
  }

  const nextId = typeof data.nextId === "number"
    ? data.nextId
    : maxIdAcross([data.customers, data.dealers, data.services, data.stock, data.partSales, data.payments, data.kalipDefs, data.partStock, data.partStockLog, data.uretimFormlari, data.yedekParcaSatislar, data.giderler, data.giderTanimlari, data.tedarikciler, data.uretimPartileri, data.kasaHesaplari, data.hesapHareketleri, data.cekler, data.kasaKapsamDisi, data.malzemeler, data.vergiDonemleri, data.ortaklar, data.digerGelirler, data.gelirTurleri, data.iadeler]) + 1;
  conn.prepare(`INSERT INTO meta (key, value) VALUES ('nextId', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(String(nextId));
}

function writeFailMarker(err) {
  try {
    fs.writeFileSync(getFailMarkerPath(), JSON.stringify({ at: new Date().toISOString(), error: String(err?.message || err) }, null, 2), "utf-8");
  } catch { /* yoksay */ }
}

// Şema oluşturulduktan sonra (SCHEMA_SQL) sonradan eklenen tüm sütunları ekler.
// SCHEMA_SQL'deki CREATE TABLE'lar zamanla eksik kaldığı için bu ayrı adım şart:
// hem mevcut DB açılışında (migration), hem temiz kurulumda, hem de JSON→SQLite
// geçişinde ÇAĞRILMALI — yoksa temiz kurulan bir bilgisayarda ilk oturumda yeni
// sütunlar (ör. uretim_formlari.baslangicTarihi) olmadan kayıt yazma çöker.
// ensureColumns idempotent (var olan sütunu atlar), tekrar çağrılması zararsız.
function applyColumnMigrations(conn) {
  ensureColumns(conn, "payments", PAYMENTS_NEW_COLUMNS);
  ensureColumns(conn, "dealers", DEALERS_NEW_COLUMNS);
  ensureColumns(conn, "services", SERVICES_NEW_COLUMNS);
  ensureColumns(conn, "services", SERVICES_DIS_FIRMA_COLUMNS);
  ensureColumns(conn, "services", SERVICES_DURUM_COLUMN);
  ensureColumns(conn, "services", PAYMENTS_NEW_COLUMNS);   // yontem, vadeTarihi, tahsilEdildi (servise ödeme yöntemi)
  ensureColumns(conn, "services", KART_KOMISYON_COLUMNS);  // taksitSayisi, kartKomisyonu (kredi kartı komisyonu)
  ensureColumns(conn, "services", TAHSILAT_TARIHI_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_NEW_COLUMNS);
  ensureColumns(conn, "parts", PARTS_NEW_COLUMNS);
  ensureColumns(conn, "parts", PARTS_EXTRA_COLUMNS);
  ensureColumns(conn, "standard_models", MODELS_NEW_COLUMNS);
  ensureColumns(conn, "custom_models", MODELS_NEW_COLUMNS);
  ensureColumns(conn, "standard_models", MODELS_URUN_COLUMNS);
  ensureColumns(conn, "custom_models", MODELS_URUN_COLUMNS);
  ensureColumns(conn, "standard_models", MODELS_RESIM_COLUMN);
  ensureColumns(conn, "custom_models", MODELS_RESIM_COLUMN);
  ensureColumns(conn, "standard_models", MODELS_BANTLAR_COLUMN);
  ensureColumns(conn, "custom_models", MODELS_BANTLAR_COLUMN);
  ensureColumns(conn, "kalip_defs", KALIP_DEFS_NEW_COLUMNS);
  ensureColumns(conn, "kalip_defs", KALIP_DEFS_RESIM_COLUMN);
  ensureColumns(conn, "teklifler", TEKLIFLER_NEW_COLUMNS);
  ensureColumns(conn, "teklifler", TEKLIFLER_CONVERT_COLUMNS);
  ensureColumns(conn, "teklifler", TEKLIFLER_TAKIP_COLUMN);
  ensureColumns(conn, "teklifler", TEKLIFLER_URETIM_COLUMNS);
  ensureColumns(conn, "yedek_parca_satis", YEDEK_PARCA_TEKLIF_COLUMNS);
  ensureColumns(conn, "part_sales", PART_SALES_TEKLIF_KALEM_COLUMN);
  ensureColumns(conn, "customers", CUSTOMERS_FROM_TEKLIF_COLUMN);
  ensureColumns(conn, "customers", CUSTOMERS_ODEME_PLANI_COLUMN);
  ensureColumns(conn, "customers", CUSTOMERS_BRUT_KG_COLUMN);
  ensureColumns(conn, "part_sales", PART_SALES_TEKLIF_URETIM_COLUMNS);
  ensureColumns(conn, "part_sales", PART_SALES_SATIS_FIRMA_COLUMNS);
  ensureColumns(conn, "part_sales", PART_SALES_KARGO_COLUMNS);
  ensureColumns(conn, "part_sales", KART_KOMISYON_COLUMNS);
  ensureColumns(conn, "part_sales", TAHSILAT_TARIHI_COLUMN);
  ensureColumns(conn, "payments", KART_KOMISYON_COLUMNS);
  ensureColumns(conn, "payments", PAYMENTS_HESAP_COLUMN);
  ensureColumns(conn, "payments", PAYMENTS_KUR_COLUMN);
  ensureColumns(conn, "services", SATIS_HESAP_COLUMN);
  ensureColumns(conn, "services", SERVICES_ATOLYE_KALIP_COLUMN); // spec 0115
  ensureColumns(conn, "services", SERVICES_KALIP_SEVK_COLUMNS); // spec 0117
  ensureColumns(conn, "part_sales", SATIS_HESAP_COLUMN);
  ensureColumns(conn, "yedek_parca_satis", SATIS_HESAP_COLUMN);
  ensureColumns(conn, "hesap_hareketleri", HAREKET_CALISAN_COLUMN);
  ensureColumns(conn, "hesap_hareketleri", HAREKET_CEK_COLUMN);
  ensureColumns(conn, "hesap_hareketleri", HAREKET_YON_COLUMN);
  ensureColumns(conn, "hesap_hareketleri", HAREKET_DOVIZ_COLUMNS);
  ensureColumns(conn, "hesap_hareketleri", HAREKET_TEDARIKCI_COLUMN);
  ensureColumns(conn, "hesap_hareketleri", HAREKET_ORTAK_CARI_COLUMNS); // spec 0168
  ensureColumns(conn, "hesap_hareketleri", HAREKET_IADE_COLUMN); // spec 0171
  ensureColumns(conn, "cekler", CEKLER_0049_COLUMNS);
  ensureColumns(conn, "customer_kaliplar", KALIPLAR_URETIM_COLUMNS);
  ensureColumns(conn, "yedek_parca_satis", YEDEK_PARCA_COLUMNS);
  ensureColumns(conn, "yedek_parca_satis", YEDEK_PARCA_UCRETSIZ_COLUMN); // spec 0095
  ensureColumns(conn, "yedek_parca_satis", KART_KOMISYON_COLUMNS);
  ensureColumns(conn, "yedek_parca_satis", TAHSILAT_TARIHI_COLUMN);
  ensureColumns(conn, "yedek_parca_tahsis", YEDEK_PARCA_TAHSIS_COLUMNS);
  ensureColumns(conn, "customers", CUSTOMERS_BANTLAR_COLUMN);
  ensureColumns(conn, "customers", CUSTOMERS_PART_SECIMLERI_COLUMNS);
  ensureColumns(conn, "customers", CUSTOMERS_TIP_SECIMLERI_COLUMN);
  ensureColumns(conn, "customers", ILCE_COLUMN);
  ensureColumns(conn, "dealers", ILCE_COLUMN);
  ensureColumns(conn, "factory", ILCE_COLUMN);
  ensureColumns(conn, "customers", CUSTOMERS_SOURCE_STOCK_COLUMN);
  ensureColumns(conn, "customers", CUSTOMERS_MALIYET_COLUMNS);
  ensureColumns(conn, "parts", PARTS_TIP_RESIM_COLUMNS);
  ensureColumns(conn, "parts", PARTS_MALIYET_COLUMN);
  ensureColumns(conn, "parts", PARTS_HAMMADDE_COLUMN); // spec 0096
  ensureColumns(conn, "parts", PARTS_MALIYET_GECMISI_COLUMN); // spec 0097
  ensureColumns(conn, "parts", PARTS_SET_ICERIGI_COLUMN); // spec 0121
  ensureColumns(conn, "parts", PARTS_MALZEME_SATIRI_COLUMN); // spec 0132
  ensureColumns(conn, "parts", PARTS_MALIYET_KALEMLERI_COLUMN); // spec 0135
  ensureColumns(conn, "parts", EMNIYET_PAYI_COLUMN); // spec 0134; spec 0141 D-R1/3 (karar 36): ölü sütun, kayıt kalır (AC-66)
  ensureColumns(conn, "malzemeler", EMNIYET_PAYI_COLUMN); // spec 0134; spec 0141 D-R1/3
  ensureColumns(conn, "malzemeler", MALZEME_FIRE_BANT_COLUMN); // spec 0139
  ensureColumns(conn, "parts", PARTS_FIYAT_COLUMNS); // spec 0133
  ensureColumns(conn, "parts", PARTS_TEDARIKCI_COLUMN); // spec 0140
  ensureColumns(conn, "parts", PARTS_BILGI_COLUMNS); // spec 0158
  ensureColumns(conn, "parts", PARTS_MALIYET_DOVIZ_COLUMNS); // spec 0157
  ensureColumns(conn, "app_settings", APP_SETTINGS_FIYAT_COLUMN); // spec 0133
  ensureColumns(conn, "app_settings", APP_SETTINGS_CINS_SIRA_COLUMN); // spec 0161
  ensureColumns(conn, "app_settings", APP_SETTINGS_VERGI_COLUMN); // spec 0167
  ensureColumns(conn, "app_settings", APP_SETTINGS_FATURA_ESIK_COLUMN); // spec 0186
  ensureColumns(conn, "tedarikciler", TEDARIKCI_HAMMADDE_COLUMN); // spec 0096
  ensureColumns(conn, "standard_models", MODELS_EK_MALIYET_COLUMN);
  ensureColumns(conn, "custom_models", MODELS_EK_MALIYET_COLUMN);
  ensureColumns(conn, "standard_models", MODELS_MALIYET_0088_COLUMNS);
  ensureColumns(conn, "custom_models", MODELS_MALIYET_0088_COLUMNS);
  ensureColumns(conn, "uretim_partileri", URETIM_PARTI_PLAN_COLUMN);
  ensureColumns(conn, "uretim_partileri", URETIM_PARTI_GENEL_HAVUZ_COLUMN);
  ensureColumns(conn, "uretim_partileri", URETIM_PARTI_MALIYET_COLUMN); // spec 0136
  ensureColumns(conn, "app_settings", APP_SETTINGS_MALIYET_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_URETIM_MODEL_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_KASE_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_PINNED_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_EVRAK_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_AUTOLOCK_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_TAKIP_COLUMNS);
  ensureColumns(conn, "app_settings", APP_SETTINGS_JSON_COLUMNS);
  ensureColumns(conn, "app_settings", APP_SETTINGS_CALISMA_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_SERVIS_ALARM_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_KK_KOMISYON_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_MUSTERI_SUTUN_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_ANALIZ_MODEL_COLUMN);
  ensureColumns(conn, "app_settings", APP_SETTINGS_GIDER_COLUMN);
  ensureColumns(conn, "giderler", GIDER_KDV_YONU_COLUMN);
  ensureColumns(conn, "giderler", GIDER_SGK_YOL_COLUMNS);
  ensureColumns(conn, "gider_tanimlari", GIDER_KDV_YONU_COLUMN);
  ensureColumns(conn, "giderler", GIDER_DAGITIM_COLUMN);
  ensureColumns(conn, "gider_tanimlari", GIDER_DAGITIM_COLUMN);
  ensureColumns(conn, "giderler", TEVKIFAT_COLUMNS); // spec 0075 R31
  ensureColumns(conn, "gider_tanimlari", TEVKIFAT_COLUMNS);
  // Spec 0079 R33: tevkifatlı satış faturası (gelir tarafı), dört tablo.
  for (const t of ["customers", "services", "part_sales", "yedek_parca_satis"]) ensureColumns(conn, t, TEVKIFAT_COLUMNS);
  for (const t of ["customers", "part_sales", "yedek_parca_satis"]) ensureColumns(conn, t, IHRAC_KAYITLI_COLUMN); // spec 0114
  for (const t of ["customers", "services", "part_sales", "yedek_parca_satis"]) ensureColumns(conn, t, FATURA_TARIHI_COLUMN); // spec 0184 R1
  for (const t of ["customers", "part_sales"]) ensureColumns(conn, t, KDV_ISTISNA_COLUMNS); // spec 0164 (X1: yedek parçaya eklenmez)
  ensureColumns(conn, "giderler", GIDER_KISIT_COLUMNS); // spec 0076 R33
  ensureColumns(conn, "giderler", GIDER_DOVIZ_COLUMNS); // spec 0153 C8
  ensureColumns(conn, "giderler", GIDER_VERGI_COLUMNS); // spec 0178 R8
  ensureColumns(conn, "gider_tanimlari", GIDER_KISIT_COLUMNS);
  for (const t of ["giderler", "gider_tanimlari"]) ensureColumns(conn, t, GIDER_FATURASIZ_COLUMN); // spec 0182 R21
  ensureColumns(conn, "factory", FACTORY_NEW_COLUMNS);
  ensureColumns(conn, "factory", FACTORY_KIMLIK_COLUMN); // spec 0166
  ensureColumns(conn, "stock", STOCK_NEW_COLUMNS);
  ensureColumns(conn, "stock", STOCK_URETIM_COLUMN);
  ensureColumns(conn, "stock", STOCK_URETIM_DURUMU_COLUMN);
  ensureColumns(conn, "stock", STOCK_IADE_COLUMN); // spec 0171
  ensureColumns(conn, "stock", STOCK_KALIP_CAPI_COLUMN);
  ensureColumns(conn, "customers", CUSTOMERS_MAKINA_DURUMU_COLUMN);
  ensureColumns(conn, "customer_kaliplar", KALIP_DURUMU_COLUMN);
  ensureColumns(conn, "part_sales", KALIP_DURUMU_COLUMN);
  for (const table of TABLES_WITH_TRASH) ensureColumns(conn, table, DELETED_AT_COLUMN);
  ensureColumns(conn, "users", USERS_PERMISSIONS_COLUMN);
  ensureColumns(conn, "users", USERS_TOKEN_VERSION_COLUMN);
  ensureColumns(conn, "users", USERS_TOTP_COLUMNS);
  ensureColumns(conn, "uretim_formlari", URETIM_FORMLARI_DONEM_COLUMNS);
  ensureColumns(conn, "uretim_formlari", URETIM_FORMLARI_KAPALI_COLUMN);
  ensureColumns(conn, "dosyalar", DOSYALAR_DEALER_COLUMN);
  ensureColumns(conn, "notes", NOTES_OLUSTURAN_COLUMN);
  // Yedek parça stoğu hiçbir zaman eksiye düşmesin (sıfırda kalsın): eski sürümlerde servis/kit
  // tüketimi negatife düşürmüş olabilir → depolanan negatif satırları bir kerelik 0'a çek. İdempotent
  // (negatif yoksa no-op); okuma tarafı da Math.max(0,...) ile ayrıca güvence altına alır.
  try { conn.prepare(`UPDATE part_stock SET miktar = 0 WHERE miktar < 0`).run(); } catch { /* tablo yoksa yok say */ }
}

// ── Kasa göçü (spec 0024 R4, AC-21, AC-22; plan Q3, Q4) ──
// Eskiden "ödendi" işaretli gider kalemleri ve 0021 taksit satırları, onları kapatan ödeme hareketine dönüşür.
// Yalnız YEREL veritabanı açılışında çalışır (bu fonksiyon HTTP/istemci yolunda yoktur; istemci verisi sunucudan
// gelir). Tekrarsız: meta bayrağı + hareket başına göç izi (gocKaynak). Tutar: taksitsiz kalemde motorun (KDV,
// stopaj, ek ödeme) hesabı burada yapılamadığı için hareket tutarsızdır ve hedefini tam kapatır (tamKapatir);
// taksit satırında satırın tutarı yazılır. Göç hareketi hesapsızdır (R8). Göçten hemen önce veritabanının
// zaman damgalı kopyası alınır (yalnız taşınacak kayıt varsa).
// require(esm): Electron'un Node sürümü ES modülünü eşzamanlı yükler; aynı dosyayı arayüz de içe aktarır.
const { kasaGocuHareketleri } = require("./kasaGocuSaf.mjs");
const KASA_GOCU_BAYRAGI = "kasaGocu0024";
const gocKimligi = () => 1e15 + crypto.randomInt(0, 2 ** 47); // utils.uid aralığında (1e15 üstü)
function kasaGocu(conn, dbPath = null) {
  if (conn.prepare(`SELECT value FROM meta WHERE key = ?`).get(KASA_GOCU_BAYRAGI)) return { atlandi: true, eklenen: 0 };
  const izler = new Set(conn.prepare(`SELECT gocKaynak FROM hesap_hareketleri WHERE gocKaynak IS NOT NULL`).all().map(r => r.gocKaynak));
  // Kalemleri yedek biçimine çevirip saf çekirdeğe verir (geri yükleme yolu da aynı çekirdeği kullanır, triyaj bulgu 1).
  const taksitler = new Map();
  for (const t of conn.prepare(`SELECT gider_id, taksit_id, tutar, odendi, odemeTarihi FROM gider_taksitleri`).all()) {
    if (!taksitler.has(t.gider_id)) taksitler.set(t.gider_id, []);
    taksitler.get(t.gider_id).push({ id: t.taksit_id, tutar: t.tutar, odendi: !!t.odendi, odemeTarihi: t.odemeTarihi });
  }
  const giderler = conn.prepare(`SELECT id, odendi, odemeTarihi, odemeYontemi, deletedAt FROM giderler`).all()
    .map(k => ({ ...k, odendi: !!k.odendi, taksitler: taksitler.get(k.id) || [] }));
  const yeni = kasaGocuHareketleri(giderler, izler);
  if (yeni.length && dbPath && fs.existsSync(dbPath)) {
    try { conn.pragma("wal_checkpoint(FULL)"); } catch { /* WAL değilse yoksay */ }
    fs.copyFileSync(dbPath, `${dbPath}.kasa-gocu-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`);
  }
  const ins = conn.prepare(`INSERT INTO hesap_hareketleri (id, tur, tarih, tutar, yontem, hesapId, karsiHesapId, giderId, taksitId, tamKapatir, kaynak, gocKaynak, aciklama)
    VALUES (?, 'odeme', ?, ?, ?, NULL, NULL, ?, ?, ?, 'goc', ?, NULL)`);
  conn.transaction(() => {
    for (const y of yeni) ins.run(gocKimligi(), y.tarih ?? null, y.tutar ?? null, y.yontem ?? null, y.giderId, y.taksitId, y.tamKapatir ? 1 : 0, y.gocKaynak);
    conn.prepare(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(KASA_GOCU_BAYRAGI, new Date().toISOString());
  })();
  return { atlandi: false, eklenen: yeni.length };
}

// ── Kasa sekme izni geri doldurması (spec 0052 R12, AC-6, AC-17..AC-19) ──
// 0052 öncesinde Kasa, Giderler ve Finans birlikte verilen kullanıcıda kendiliğinden görünüyordu. Kasa'nın artık kendi
// sekme izni var; mevcut kullanıcı hak kaybetmesin diye sekme listesinde hem "gider" hem "finance" olup "kasa" olmayan
// kullanıcıya bir kez "kasa" eklenir. İstemcide yokluğa bakan bir kural YOKTUR (R3, X5): geri doldurmadan sonra liste
// tektir. Tanımsız ya da bozuk izin gövdesine, admin'e ve başka hiçbir kullanıcıya dokunulmaz. Yerel modda kullanıcı
// kaydı olmadığı için döngü boş geçer, yalnız işaret yazılır. Yedek alınmaz (yalnız izin listesine bir değer eklenir).
const KASA_SEKME_GOCU_BAYRAGI = "kasaSekmeGocu0052";
function kasaSekmeGocu(conn) {
  if (conn.prepare(`SELECT value FROM meta WHERE key = ?`).get(KASA_SEKME_GOCU_BAYRAGI)) return { atlandi: true, guncellenen: 0 };
  const guncelle = conn.prepare(`UPDATE users SET permissions = ? WHERE id = ?`);
  let guncellenen = 0;
  conn.transaction(() => {
    for (const u of conn.prepare(`SELECT id, role, permissions FROM users`).all()) {
      if (u.role === "admin" || !u.permissions) continue;
      let p;
      try { p = JSON.parse(u.permissions); } catch { continue; }
      if (!p || typeof p !== "object" || !Array.isArray(p.tabs)) continue;
      if (!p.tabs.includes("gider") || !p.tabs.includes("finance") || p.tabs.includes("kasa")) continue;
      guncelle.run(JSON.stringify({ ...p, tabs: [...p.tabs, "kasa"] }), u.id);
      guncellenen++;
    }
    conn.prepare(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(KASA_SEKME_GOCU_BAYRAGI, new Date().toISOString());
  })();
  return { atlandi: false, guncellenen };
}

// Spec 0115 R4–R4/3, C5, Karar 49, 57: kalıp revize parçalarının bir kerelik tip göçü. Plan saf çekirdekte
// (electron/kalipTamiriGocuSaf.mjs). Parça tipi satırı yoksa ya da liste boşsa hiçbir şey yazılmaz, bayrak da yazılmaz
// (bir sonraki açılışta yeniden denenir; App sistem tiplerini o zaman tohumlamış olur). Yedek alınmaz.
const KALIP_TAMIRI_GOCU_BAYRAGI = "kalipTamiriGocu0115";
const { kalipTamiriGocPlani } = require("./kalipTamiriGocuSaf.mjs");
function kalipTamiriGocu(conn, simdi = Date.now()) {
  if (conn.prepare(`SELECT value FROM meta WHERE key = ?`).get(KALIP_TAMIRI_GOCU_BAYRAGI)) return { atlandi: true, tasinan: 0 };
  const satir = conn.prepare(`SELECT value FROM meta WHERE key = 'partTypeDefs'`).get();
  if (!satir) return { atlandi: false, yazildi: false, tasinan: 0 };
  const tipler = parseJsonCol(satir.value, null);
  const parcalar = conn.prepare(`SELECT id, ad, tip, deletedAt FROM parts`).all();
  const plan = kalipTamiriGocPlani(tipler, parcalar, { simdi });
  if (!plan.yaz) return { atlandi: false, yazildi: false, tasinan: 0 };
  conn.transaction(() => {
    if (plan.tipler) {
      conn.prepare(`UPDATE meta SET value = ? WHERE key = 'partTypeDefs'`).run(JSON.stringify(plan.tipler));
      const yeniAd = plan.tipler[plan.tipler.length - 1].ad;
      const guncelle = conn.prepare(`UPDATE parts SET tip = ? WHERE id = ?`);
      for (const id of plan.parcalar) guncelle.run(yeniAd, id);
    }
    conn.prepare(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(KALIP_TAMIRI_GOCU_BAYRAGI, new Date(simdi).toISOString());
  })();
  return { atlandi: false, yazildi: true, tasinan: plan.parcalar.length };
}

// Spec 0138 R15–R16/2, C4, Karar 29–32: dış işlem kataloğu kalkarken katalog bağlı işlem kalemini serbest kaleme çeviren bir
// kerelik göç. Plan saf çekirdekte (electron/disIslemGocuSaf.mjs); ölü `dis_islemler` tablosunu yalnız okur. Üç açılış dalında da
// çağrılır ve bayrak her hâlde yazılır (0115'in "verisi yoksa bayrağı yazma" deseni burada yanlış: tablo temiz kurulumda boş
// doğar, yeniden denemenin karşılığı yok). Veritabanı yedeği YALNIZ değişecek parça varken alınır (kasaGocu emsali, AC-28).
// İstemci kipinde yerel veritabanı açılmadığı için hiç çalışmaz (AC-29). Parçanın yalnız `maliyetKalemleri` sütunu yazılır (C4).
const DIS_ISLEM_GOCU_BAYRAGI = "disIslemGocu0138";
const { disIslemGocPlani } = require("./disIslemGocuSaf.mjs");
function disIslemGocu(conn, dbPath = null) {
  if (conn.prepare(`SELECT value FROM meta WHERE key = ?`).get(DIS_ISLEM_GOCU_BAYRAGI)) return { atlandi: true, degisen: 0 };
  const parcalar = conn.prepare(`SELECT id, maliyetKalemleri FROM parts WHERE maliyetKalemleri IS NOT NULL`).all()
    .map(p => ({ id: p.id, maliyetKalemleri: parseJsonCol(p.maliyetKalemleri, []) }));
  const isler = conn.prepare(`SELECT id, ad, birim, birimFiyati, paraBirimi, kur, tedarikciId, deletedAt FROM dis_islemler`).all();
  const { degisen } = disIslemGocPlani(parcalar, isler);
  if (degisen.length && dbPath && fs.existsSync(dbPath)) {
    try { conn.pragma("wal_checkpoint(FULL)"); } catch { /* WAL değilse yoksay */ }
    fs.copyFileSync(dbPath, `${dbPath}.dis-islem-gocu-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`);
  }
  const guncelle = conn.prepare(`UPDATE parts SET maliyetKalemleri = ? WHERE id = ?`);
  conn.transaction(() => {
    for (const p of degisen) guncelle.run(JSON.stringify(p.maliyetKalemleri), p.id);
    conn.prepare(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(DIS_ISLEM_GOCU_BAYRAGI, new Date().toISOString());
  })();
  return { atlandi: false, degisen: degisen.length };
}

// Spec 0141 D-R3–D-R4/2, D-R6, C5 (karar 31): kaldırılan işleme payının göçü. Plan saf çekirdekte (electron/islemePayiGocuSaf.mjs;
// form ve tek türetme aynı katlama fonksiyonunu çağırır). Bayrak TAŞIMAZ ve her yerel açılışta çalışır (Kararlar 1): sürüm arası
// pencerede güncellenmemiş bir bilgisayarın yazdığı pay da sonraki açılışta katlanır. Yalnız iki JSON sütununu `UPDATE` eder
// (`maliyetKalemleri`, `malzemeSatiri`; D-R3/3), blob yolunu kullanmaz. Çöpteki parçalar da girer (AC-37). Değişecek kalem yoksa
// hiçbir şey yazmaz ve yedek almaz; varsa önce `data.db.isleme-payi-gocu-<zaman>.bak` (yalnız dosya yolu verilen dalda).
const { islemePayiGocPlani } = require("./islemePayiGocuSaf.mjs");
function islemePayiGocu(conn, dbPath = null) {
  const satirlar = conn.prepare(`SELECT id, maliyetKalemleri, malzemeSatiri FROM parts WHERE maliyetKalemleri IS NOT NULL OR malzemeSatiri IS NOT NULL`).all();
  const plan = islemePayiGocPlani(satirlar);
  if (!plan.length) return { degisen: 0 };
  if (dbPath && fs.existsSync(dbPath)) {
    try { conn.pragma("wal_checkpoint(FULL)"); } catch { /* WAL değilse yoksay */ }
    fs.copyFileSync(dbPath, `${dbPath}.isleme-payi-gocu-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`);
  }
  const kalem = conn.prepare(`UPDATE parts SET maliyetKalemleri = ? WHERE id = ?`);
  const satir = conn.prepare(`UPDATE parts SET malzemeSatiri = ? WHERE id = ?`);
  conn.transaction(() => {
    for (const p of plan) {
      if (p.maliyetKalemleri !== undefined) kalem.run(p.maliyetKalemleri, p.id);
      if (p.malzemeSatiri !== undefined) satir.run(p.malzemeSatiri, p.id);
    }
  })();
  return { degisen: plan.length };
}

// Spec 0143 D-R3–D-R4/2, C4: kaldırılan boy fiyatı yönteminin göçü. Plan saf çekirdekte (electron/boyGocuSaf.mjs; yedekten geri
// yükleme aynı çekirdeği çağırır). Bayrak TAŞIMAZ, her yerel açılışta çalışır (0141 emsali). Yalnız `parts`'ın iki JSON sütununu
// `UPDATE` eder; blob yolunu kullanmaz. Kartın geldiği boyu `malzemeler.geldigiBoy` ölü sütunundan okunur (açılışta, ilk kayıttan
// önce hâlâ doludur); JSON'dan aktarma dalında harita gövdeden verilir (D-R3/4). Çevrilecek kalem yoksa hiçbir şey yazmaz ve yedek
// almaz; varsa önce `data.db.boy-gocu-<zaman>.bak` (yalnız dosya yolu verilen dalda, D-R4/2).
const { boyGocPlani } = require("./boyGocuSaf.mjs");
function boyGocu(conn, dbPath = null, harita = null) {
  const satirlar = conn.prepare(`SELECT id, maliyetKalemleri, malzemeSatiri FROM parts WHERE maliyetKalemleri IS NOT NULL OR malzemeSatiri IS NOT NULL`).all();
  const h = harita || new Map(conn.prepare(`SELECT id, geldigiBoy FROM malzemeler WHERE geldigiBoy IS NOT NULL`).all().map(r => [String(r.id), r.geldigiBoy]));
  const plan = boyGocPlani(satirlar, h);
  if (!plan.length) return { degisen: 0 };
  if (dbPath && fs.existsSync(dbPath)) {
    try { conn.pragma("wal_checkpoint(FULL)"); } catch { /* WAL değilse yoksay */ }
    fs.copyFileSync(dbPath, `${dbPath}.boy-gocu-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`);
  }
  const kalem = conn.prepare(`UPDATE parts SET maliyetKalemleri = ? WHERE id = ?`);
  const satir = conn.prepare(`UPDATE parts SET malzemeSatiri = ? WHERE id = ?`);
  conn.transaction(() => {
    for (const p of plan) {
      if (p.maliyetKalemleri !== undefined) kalem.run(p.maliyetKalemleri, p.id);
      if (p.malzemeSatiri !== undefined) satir.run(p.malzemeSatiri, p.id);
    }
  })();
  return { degisen: plan.length };
}

function migrateFromJsonIfNeeded() {
  if (!Database) return; // native modül yüklenemedi, eski JSON modunda kal

  const dbPath = getDbPath();
  if (fs.existsSync(dbPath)) {
    try {
      ensureEncrypted(dbPath); // düz (eski) DB ise yerinde şifrele; zaten şifreliyse dokunmaz
      db = openDb(dbPath);     // anahtar varsa PRAGMA key ile açar
      db.pragma("journal_mode = WAL");
      db.pragma("foreign_keys = ON");
      // Sonradan eklenen yeni tabloları oluşturur (CREATE TABLE IF NOT EXISTS idempotent — var olanları bozmaz).
      db.exec(SCHEMA_SQL);
      applyColumnMigrations(db);
      kasaGocu(db, dbPath);
      kasaSekmeGocu(db);
      kalipTamiriGocu(db);
      disIslemGocu(db, dbPath);
      islemePayiGocu(db, dbPath); // spec 0141 D-R4/2
      boyGocu(db, dbPath); // spec 0143 D-R3/3
      pruneAuditLog(db);
      pruneSecurityLog(db);
      active = true;
      // Şifreli DB sağlıkla açıldı → migration'ın bıraktığı DÜZ yedeği sil (at-rest sızmasın).
      // Yalnız bu açılış başarısız olursa (crash) yedek kalır ve bir sonraki denemede kurtarır.
      try { fs.rmSync(dbPath + ".pre-encrypt.bak", { force: true }); } catch { /* yoktu */ }
    } catch (err) {
      console.error("SQLite açılamadı, JSON moduna geçiliyor:", err);
      try { db?.close(); } catch { /* yoksay */ }
      db = null;
      active = false;
    }
    return;
  }

  if (fs.existsSync(getFailMarkerPath())) return; // bilinen-bozuk girdi, eski JSON modunda kal

  const jsonPath = getJsonPath();
  if (!fs.existsSync(jsonPath)) {
    // Temiz kurulum: boş şema oluştur + sonradan eklenen sütunları da uygula
    // (yoksa ilk oturumda yeni sütunlar eksik kalır, kayıt yazma çöker).
    const conn = openDb(dbPath); // yeni dosya anahtar varsa şifreli oluşturulur
    conn.pragma("foreign_keys = ON");
    conn.exec(SCHEMA_SQL);
    applyColumnMigrations(conn);
    kasaGocu(conn); // temiz kurulum: taşınacak kayıt yok, yalnız bayrak yazılır
    kasaSekmeGocu(conn); // kullanıcı yok, yalnız işaret: sonradan açılan kullanıcılar yeni kurala tabidir
    kalipTamiriGocu(conn); // tip listesi yok: hiçbir şey yazmaz, ikinci açılışta denenir (R4/2)
    disIslemGocu(conn); // spec 0138 R16/2: taşınacak kalem yok, yalnız bayrak yazılır (AC-34)
    islemePayiGocu(conn); // spec 0141 D-R4/2: temiz kurulumda katlanacak kalem yok, hiçbir şey yazmaz
    boyGocu(conn); // spec 0143 D-R3/3: temiz kurulumda çevrilecek kalem yok, hiçbir şey yazmaz
    db = conn;
    active = true;
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
  } catch (err) {
    console.error("Geçiş: data.json okunamadı/parse edilemedi, eski biçimde devam ediliyor:", err);
    writeFailMarker(err);
    return;
  }
  if (!parsed || typeof parsed !== "object") {
    writeFailMarker(new Error("Geçersiz veri biçimi"));
    return;
  }

  // Eski (v2.7.0 öncesi) veri "payments" alanını hiç içermeyebilir; bu durumda App.jsx'in
  // kendi kalanBorc'tan ödeme geçmişi türeten geçiş mantığının (App.jsx ~satır 98-114) bir kez daha
  // eski JSON yolunda çalışıp data.json'ı "payments" ile birlikte yeniden kaydetmesini bekleriz —
  // bu iş mantığını burada tekrar etmemek için SQLite geçişini bir sonraki açılışa erteliyoruz.
  if (Array.isArray(parsed.customers) && parsed.customers.length > 0 && !Array.isArray(parsed.payments)) {
    console.log("SQLite geçişi bir sonraki açılışa erteleniyor (eski veri 'payments' alanını içermiyor).");
    return;
  }

  const tmpPath = getTmpDbPath();
  if (fs.existsSync(tmpPath)) { try { fs.unlinkSync(tmpPath); } catch { /* yoksay */ } }

  let conn;
  try {
    conn = openDb(tmpPath); // yeni dosya anahtar varsa şifreli oluşturulur
    conn.pragma("journal_mode = WAL");
    conn.exec(SCHEMA_SQL);
    applyColumnMigrations(conn); // populateAll yeni sütunlara yazdığı için geçişten ÖNCE şart
    conn.transaction(() => populateAll(conn, parsed))();
    kasaGocu(conn); // data.json yedeği zaten kalıyor (migrated backup)
    kasaSekmeGocu(conn);
    kalipTamiriGocu(conn);
    disIslemGocu(conn); // data.json yedeği zaten kalıyor (migrated backup)
    islemePayiGocu(conn); // spec 0141 D-R4/2: data.json'dan gelen pay da katlanır
    boyGocu(conn, null, new Map((Array.isArray(parsed?.malzemeler) ? parsed.malzemeler : []).filter(m => m && m.geldigiBoy != null).map(m => [String(m.id), m.geldigiBoy]))); // spec 0143 D-R3/4: harita gövdeden
    conn.close();

    fs.renameSync(tmpPath, dbPath);
    fs.renameSync(jsonPath, getMigratedBackupPath());

    db = openDb(dbPath);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    active = true;
    console.log("SQLite geçişi tamamlandı:", dbPath);
  } catch (err) {
    console.error("SQLite geçişi başarısız oldu, eski JSON biçimine devam ediliyor:", err);
    try { conn?.close(); } catch { /* yoksay */ }
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch { /* yoksay */ }
    writeFailMarker(err);
    active = false;
  }
}

function isActive() { return active; }

// Bağlantıyı kapat (temiz kapanış / test için). Sonraki migrateFromJsonIfNeeded yeniden açar.
function close() { try { db?.close(); } catch { /* zaten kapalı */ } db = null; active = false; }

// Güvenlik Durumu paneli için: veritabanı at-rest şifreli mi?
// encrypted: bu oturumda DB gerçekten şifreli açıldı mı. canEncrypt: ortam şifrelemeye elverişli mi
// (şifreli-yetenekli build + güvenli anahtar deposu). safeStorage yoksa şifreleme kullanılamaz.
function dbEncryptionStatus() {
  let safe;
  try { safe = !!safeStorage?.isEncryptionAvailable?.(); } catch { safe = false; }
  return {
    encrypted: !!(active && dbEncryptable && getDbKey()),
    canEncrypt: !!(dbEncryptable && safe),
  };
}

function readBlobFromDb() {
  // Tüm kaliplar tek sorguda çekilip customer_id'ye göre JS'te gruplanır — müşteri sayısı
  // büyüdükçe müşteri-başına ayrı sorgu (N+1) yerine sabit sayıda sorgu kullanmak için.
  const kaliplarByCustomer = new Map();
  for (const k of db.prepare(`SELECT * FROM customer_kaliplar ORDER BY customer_id, sort_order`).all()) {
    const item = { ad: k.ad, olcu: k.olcu };
    if (k.fiyat !== null && k.fiyat !== undefined) item.fiyat = k.fiyat;
    if (k.part_sale_id !== null && k.part_sale_id !== undefined) item.partSaleId = k.part_sale_id;
    if (k.uretimFormGonder) item.uretimFormGonder = true;
    if (k.uretimFormId !== null && k.uretimFormId !== undefined) item.uretimFormId = k.uretimFormId;
    if (k.kalipDurumu) item.kalipDurumu = k.kalipDurumu; // spec 0106 C2/2: boşsa gövdede yok
    if (!kaliplarByCustomer.has(k.customer_id)) kaliplarByCustomer.set(k.customer_id, []);
    kaliplarByCustomer.get(k.customer_id).push(item);
  }

  // Spec 0079 R33/1: üç tevkifat sütunu ayrılır ve yalnız açıkken geri yazılır; ham yayılsaydı her müşteri
  // `tevkifatli: null, …` taşır, alanı tanımayan istemcinin blob'u sürekli "değişmiş" görünürdü.
  // Spec 0106 C2/2: makina durumu ayrılır ve yalnız doluyken geri yazılır (stok okumasının 0100 deseni).
  const customers = db.prepare(`SELECT * FROM customers`).all().map(({ tevkifatli, tevkifatPay, tevkifatPayda, makinaDurumu, ihracKayitli, kdvIstisnali, tesvikBelgeNo, faturaTarihi, ...c }) => ({
    ...c,
    ...faturaTarihiOku(faturaTarihi), // spec 0184 R1/2
    ...ihracOku(ihracKayitli), // spec 0114 C5
    ...istisnaOku(kdvIstisnali, tesvikBelgeNo), // spec 0164 C5
    ...(makinaDurumu ? { makinaDurumu } : {}),
    ...tevkifatOku(tevkifatli, tevkifatPay, tevkifatPayda),
    kalipCapi: parseJsonCol(c.kalipCapi, undefined),
    seriNoBekliyor: toBool(c.seriNoBekliyor),
    isResale: toBool(c.isResale),
    prevOwners: parseJsonCol(c.prevOwners, []),
    kaliplar: kaliplarByCustomer.get(c.id) || [],
    bantlar: parseJsonCol(c.bantlar, []),
    odemePlani: parseJsonCol(c.odemePlani, []),
    tipSecimleri: parseJsonCol(c.tipSecimleri, {}),
  }));

  const dealers = db.prepare(`SELECT * FROM dealers`).all().map((d) => ({
    ...d,
    bayiMi: toBoolTriState(d.bayiMi),
    anlasmaliServisMi: toBool(d.anlasmaliServisMi),
  }));

  const services = db.prepare(`SELECT * FROM services`).all().map((row) => {
    const { customer_id, degisenParcalar, odendi, parcaUcretsizMi, parcaGarantiDisi, parcaAltuntastanMi, panoGizli, tahsilEdildi, kartKomisyonu, tevkifatli, tevkifatPay, tevkifatPayda, atolyeKaliplari,
      kalipFabrikaTeslim, kalipKargoFirma, kalipKargoTakipNo, kalipKargoTarih, kalipKargoSorumlusu, faturaTarihi, ...rest } = row;
    const atolye = parseJsonCol(atolyeKaliplari, null);
    return {
      ...rest,
      ...(Array.isArray(atolye) && atolye.length > 0 ? { atolyeKaliplari: atolye } : {}), // spec 0115 C11: yalnız dolu liste
      ...kalipSevkOku({ kalipFabrikaTeslim, kalipKargoFirma, kalipKargoTakipNo, kalipKargoTarih, kalipKargoSorumlusu }), // spec 0117 C3
      ...tevkifatOku(tevkifatli, tevkifatPay, tevkifatPayda), // spec 0079 R33
      ...faturaTarihiOku(faturaTarihi), // spec 0184 R1/2
      customerId: customer_id,
      degisenParcalar: parseJsonCol(degisenParcalar, []),
      odendi: toBool(odendi),
      parcaUcretsizMi: toBool(parcaUcretsizMi),
      parcaGarantiDisi: toBool(parcaGarantiDisi),
      parcaAltuntastanMi: toBoolTriState(parcaAltuntastanMi),
      panoGizli: toBool(panoGizli),
      // Kredi kartı komisyonu (JSON) + çek tahsil durumu (yalnız Çek'te anlamlı, satış tarafıyla aynı desen)
      kartKomisyonu: parseJsonCol(kartKomisyonu, null),
      ...(rest.yontem === "Çek" ? { tahsilEdildi: toBool(tahsilEdildi) } : {}),
    };
  });

  // Spec 0100 C2, Karar 13: yeni sütun ayıklanır (yayılırsa her satıra `uretimDurumu: null` girer ve bugünkü gövde değişirdi);
  // boş olmayan her değer korunur, tanınmayan değeri ekran satışa hazır sayar (plan P6).
  // Spec 0101 C2, C3, Karar 31: kalıp çapı da ayıklanır; yalnız sütun boşluğu denetlenir (parçalara bakılmaz), ayrıştırılan
  // değer nesne değilse (NULL, 'null', bozuk JSON) gövdeye anahtar yazılmaz.
  const stock = db.prepare(`SELECT * FROM stock`).all().map(({ uretimDurumu, kalipCapi, iadeId, ...s }) => {
    const kc = parseJsonCol(kalipCapi, null);
    return {
      ...s,
      parcalar: parseJsonCol(s.parcalar, []),
      ...(uretimDurumu ? { uretimDurumu } : {}),
      ...(kc && typeof kc === "object" ? { kalipCapi: kc } : {}),
      ...(iadeId != null ? { iadeId } : {}), // spec 0171 R16/2
    };
  });
  const notes = db.prepare(`SELECT * FROM notes`).all();
  // Spec 0087 C4: boş maliyet gövdeye yazılmaz (`...p` yayılsaydı her parça `maliyet: null` taşırdı ve maliyeti tanımayan
  // istemcinin gövdesi sunucu karşılaştırmasında değişmiş görünürdü).
  // Spec 0096 C3/2: hammadde kırılımı da ayrıştırılır, yalnız doluyken gövdeye yazılır (`...p` her parçaya `hammaddeler: null` koyardı).
  const parts = db.prepare(`SELECT * FROM parts`).all().map(({ maliyet, hammaddeler, maliyetGecmisi, setIcerigi, malzemeSatiri, emniyetPayi: _oluSutun, fiyatKipi, karKati, maliyetKalemleri, tedarikciId, olcu, hammaddeAdi, cins, maliyetParaBirimi, maliyetKuru, ...p }) => ({ // spec 0141 D-R1: ölü sütun okunmaz
    ...p,
    adEN: p.adEN ?? "",
    kod: p.kod ?? "",
    tanim: p.tanim ?? "",
    tanimEN: p.tanimEN ?? "",
    models: parseJsonCol(p.models, []),
    tip: p.tip ?? "Standart",
    resim: p.resim ?? "",
    ...(maliyet == null ? {} : { maliyet }),
    ...(() => { const h = parseJsonCol(hammaddeler, []); return Array.isArray(h) && h.length ? { hammaddeler: h } : {}; })(),
    ...(() => { const g = parseJsonCol(maliyetGecmisi, []); return Array.isArray(g) && g.length ? { maliyetGecmisi: g } : {}; })(),
    ...(() => { const c = parseJsonCol(setIcerigi, []); return Array.isArray(c) && c.length ? { setIcerigi: c } : {}; })(), // spec 0121 C5
    ...(() => { const s = parseJsonCol(malzemeSatiri, null); return s && typeof s === "object" && !Array.isArray(s) && Object.keys(s).length ? { malzemeSatiri: s } : {}; })(), // spec 0132 C5
    ...(fiyatKipi === "maliyet" ? { fiyatKipi } : {}), ...(karKati == null ? {} : { karKati }), // spec 0133 C5
    ...(() => { const k = parseJsonCol(maliyetKalemleri, []); return Array.isArray(k) && k.length ? { maliyetKalemleri: k } : {}; })(), // spec 0135 C4
    ...(tedarikciId == null ? {} : { tedarikciId }), // spec 0140 C6
    ...(olcu ? { olcu } : {}), ...(hammaddeAdi ? { hammaddeAdi } : {}), ...(cins ? { cins } : {}), // spec 0158 C2/2: boş alan gövdeye girmez
    ...(maliyetParaBirimi ? { maliyetParaBirimi } : {}), ...(maliyetKuru == null ? {} : { maliyetKuru }), // spec 0157 C7
  }));

  const partStock = db.prepare(`SELECT * FROM part_stock`).all().map((s) => ({
    // Stok hiçbir zaman eksiye düşmez (sıfırda kalır) — okumada da güvence altına al: eski/negatif
    // kalmış satırlar 0 olarak döner (uygulama asla negatif görmez; sonraki kayıtta 0 kalıcılaşır).
    id: s.id, partId: String(s.part_id), miktar: Math.max(0, Number(s.miktar) || 0), notlar: s.notlar, sonGuncelleme: s.sonGuncelleme,
  }));
  const partStockLog = db.prepare(`SELECT * FROM part_stock_log`).all().map((l) => ({
    id: l.id, partId: String(l.part_id), miktar: l.miktar, tip: l.tip, referansId: l.referans_id, tarih: l.tarih, notlar: l.notlar,
  }));

  const partSales = db.prepare(`SELECT * FROM part_sales`).all().map((row) => {
    // Spec 0106 C2/2: kalıp durumu ayrılır, yalnız doluyken geri yazılır.
    const { customer_id, odendi, ucretsizMi, uretimFormGonder, panoGizli, fabrikaTeslim, teslimatFarkli, tahsilEdildi, kartKomisyonu, tevkifatli, tevkifatPay, tevkifatPayda, kalipDurumu, ihracKayitli, kdvIstisnali, tesvikBelgeNo, faturaTarihi, ...rest } = row;
    return { ...rest, ...faturaTarihiOku(faturaTarihi), ...(kalipDurumu ? { kalipDurumu } : {}), ...tevkifatOku(tevkifatli, tevkifatPay, tevkifatPayda), ...ihracOku(ihracKayitli), ...istisnaOku(kdvIstisnali, tesvikBelgeNo), customerId: customer_id, odendi: toBool(odendi), ucretsizMi: toBool(ucretsizMi), uretimFormGonder: toBool(uretimFormGonder), panoGizli: toBool(panoGizli), fabrikaTeslim: toBool(fabrikaTeslim), teslimatFarkli: toBool(teslimatFarkli), tahsilEdildi: toBool(tahsilEdildi), kartKomisyonu: parseJsonCol(kartKomisyonu, null) };
  });

  // Bayiye yedek parça (kargo) satışı + makina tahsisleri (child tablo, satis_id'ye göre gruplanır).
  const tahsisBySatis = new Map();
  for (const t of db.prepare(`SELECT * FROM yedek_parca_tahsis ORDER BY satis_id, sort_order`).all()) {
    if (!tahsisBySatis.has(t.satis_id)) tahsisBySatis.set(t.satis_id, []);
    tahsisBySatis.get(t.satis_id).push({ miktar: t.miktar, customerId: t.customer_id, serialNo: t.serialNo, makinaSerbest: t.makinaSerbest, tarih: t.tarih });
  }
  const yedekParcaSatislar = db.prepare(`SELECT * FROM yedek_parca_satis`).all().map((row) => {
    const { dealer_id, musteri_id, partId, odendi, panoGizli, fabrikaTeslim, disFirma, teslimatFarkli, tahsilEdildi, kartKomisyonu, tevkifatli, tevkifatPay, tevkifatPayda, ucretsizMi, ihracKayitli, faturaTarihi, ...rest } = row;
    return { ...rest, ...faturaTarihiOku(faturaTarihi), ...tevkifatOku(tevkifatli, tevkifatPay, tevkifatPayda), ...ucretsizOku(ucretsizMi), ...ihracOku(ihracKayitli), dealerId: dealer_id, musteriId: musteri_id, partId: partId != null ? String(partId) : null, odendi: toBool(odendi), panoGizli: toBool(panoGizli), fabrikaTeslim: toBool(fabrikaTeslim), disFirma: toBool(disFirma), teslimatFarkli: toBool(teslimatFarkli), tahsilEdildi: toBool(tahsilEdildi), kartKomisyonu: parseJsonCol(kartKomisyonu, null), tahsisler: tahsisBySatis.get(row.id) || [] };
  });

  const payments = db.prepare(`SELECT * FROM payments`).all().map((row) => {
    const { customer_id, note, tahsilEdildi, kartKomisyonu, kur, ...rest } = row;
    // tahsilEdildi sadece Çek ödemelerinde anlamlı; SQLite'tan 0/1/null gelir, isPaymentReceived/
    // isCekVadesiGecmis === true ile kıyasladığı için gerçek boolean'a çevrilmesi gerekiyor.
    return { ...rest, customerId: customer_id, not: note, kartKomisyonu: parseJsonCol(kartKomisyonu, null), ...(rest.yontem === "Çek" ? { tahsilEdildi: toBool(tahsilEdildi) } : {}),
      ...(kur != null && Number(kur) > 0 ? { kur: Number(kur) } : {}) }; // spec 0169 C4: boş kur gövdeye yazılmaz
  });

  const gorusmeler = db.prepare(`SELECT * FROM gorusmeler`).all().map((row) => {
    const { customer_id, notField, tamamlandi, ...rest } = row;
    return { ...rest, customerId: customer_id, not: notField, tamamlandi: toBool(tamamlandi) };
  });

  const dosyalar = db.prepare(`SELECT * FROM dosyalar`).all().map((row) => {
    const { customer_id, dealer_id, ...rest } = row;
    const kunye = { ...rest, customerId: customer_id };
    if (dealer_id != null) kunye.dealerId = dealer_id;
    return kunye;
  });

  const kalipDefs = db.prepare(`SELECT * FROM kalip_defs`).all();

  const teklifler = db.prepare(`SELECT * FROM teklifler`).all().map(({ dealer_id, uretilenKalemler, ...t }) => ({
    ...t,
    customerId: t.customer_id,
    // Spec 0006: bayi alıcı ve üretilmiş alt kalem kimlikleri (JSON). Boş liste alanı taşınmaz (eski belge).
    ...(dealer_id != null ? { dealerId: dealer_id } : {}),
    ...(uretilenKalemler ? { uretilenKalemler: parseJsonCol(uretilenKalemler, []) } : {}),
    satirlar: parseJsonCol(t.satirlar, []),
    not: t.notField,
    // NULL (hiç işaretlenmemiş) ile false (açıkça işaretlenmiş) ayrımı korunur —
    // Documents.jsx satisTamam === undefined kontrolüne dayanıyor
    satisTamam: toBoolTriState(t.satisTamam),
    customFieldValues: parseJsonCol(t.customFieldValues, {}),
  }));

  // Spec 0087 C4/2: boş ek maliyet listesi gövdeye hiç yazılmaz (iki eski JSON listesinin `[]` deseni izlenmez).
  const ekMaliyetOku = (v) => { const a = parseJsonCol(v, []); return Array.isArray(a) && a.length ? { ekMaliyetler: a } : {}; };
  const standardModels = db.prepare(`SELECT * FROM standard_models`).all().map((m) => ({
    model: m.model, sogutma: m.sogutma, kapasite: m.kapasite, kalip: m.kalip, "kompresör": m.kompresor,
    tanim: m.tanim ?? "", tanimEN: m.tanimEN ?? "",
    urunAdi: m.urunAdi ?? "", urunAdiEN: m.urunAdiEN ?? "",
    defaultParcalar: parseJsonCol(m.defaultParcalar, []),
    defaultBantlar: parseJsonCol(m.defaultBantlar, []),
    resim: m.resim ?? null,
    ...ekMaliyetOku(m.ekMaliyetler),
    ...(m.karKatsayisi == null ? {} : { karKatsayisi: m.karKatsayisi }),
    ...(m.kalipListeFiyati == null ? {} : { kalipListeFiyati: m.kalipListeFiyati }),
  }));
  const customModels = db.prepare(`SELECT * FROM custom_models`).all().map((m) => ({
    model: m.model, sogutma: m.sogutma, kapasite: m.kapasite, kalip: m.kalip, "kompresör": m.kompresor, deletedAt: m.deletedAt,
    tanim: m.tanim ?? "", tanimEN: m.tanimEN ?? "",
    urunAdi: m.urunAdi ?? "", urunAdiEN: m.urunAdiEN ?? "",
    defaultParcalar: parseJsonCol(m.defaultParcalar, []),
    defaultBantlar: parseJsonCol(m.defaultBantlar, []),
    resim: m.resim ?? null,
    ...ekMaliyetOku(m.ekMaliyetler),
    ...(m.karKatsayisi == null ? {} : { karKatsayisi: m.karKatsayisi }),
    ...(m.kalipListeFiyati == null ? {} : { kalipListeFiyati: m.kalipListeFiyati }),
  }));

  const factoryRow = db.prepare(`SELECT * FROM factory WHERE id = 1`).get();
  let factory = null;
  if (factoryRow) {
    // Spec 0166 C2, AC-43: kimlik geçmişi `rest`'ten ayıklanır, yalnız dolu listede yazılır (null da değil).
    const { id, kimlikGecmisi, ...rest } = factoryRow;
    const kimlik = parseJsonCol(kimlikGecmisi, null);
    factory = {
      ...rest,
      ...(Array.isArray(kimlik) && kimlik.length ? { kimlikGecmisi: kimlik } : {}),
      bankaAdi: rest.bankaAdi ?? "", hesapAdi: rest.hesapAdi ?? "", swift: rest.swift ?? "",
      ibanTL: rest.ibanTL ?? "", ibanEUR: rest.ibanEUR ?? "", ibanUSD: rest.ibanUSD ?? "",
      gtipNo: rest.gtipNo ?? "",
      bankalar: parseJsonCol(rest.bankalar, null),
      haritaKonum: parseJsonCol(rest.haritaKonum, null),
      evrakFirmaAdi: rest.evrakFirmaAdi ?? "",
      faturaFirmaAdi: rest.faturaFirmaAdi ?? "",
    };
  }

  const settingsRow = db.prepare(`SELECT * FROM app_settings WHERE id = 1`).get();
  let appSettings = null;
  if (settingsRow) {
    const { id, autoBackup, kdvRates, pinnedPartIds, evrakFormConfig, translations, mailTemplates, calismaSaatleri, servisAlarm, krediKartiKomisyonlari, musteriSutunlari, analizGizliModeller, giderAyarlari, maliyetAyarlari, uretimdeOlmayanModeller, fiyatAyarlari, cinsSirasi, vergiAyarlari, faturaTarihiEsikAy, ...rest } = settingsRow;
    appSettings = { ...rest, autoBackup: toBool(autoBackup), kdvRates: parseJsonCol(kdvRates, undefined), pinnedPartIds: parseJsonCol(pinnedPartIds, []), evrakFormConfig: parseJsonCol(evrakFormConfig, null), translations: parseJsonCol(translations, null), mailTemplates: parseJsonCol(mailTemplates, null), calismaSaatleri: parseJsonCol(calismaSaatleri, null), servisAlarm: parseJsonCol(servisAlarm, null), krediKartiKomisyonlari: parseJsonCol(krediKartiKomisyonlari, undefined), musteriSutunlari: parseJsonCol(musteriSutunlari, null), analizGizliModeller: parseJsonCol(analizGizliModeller, []), giderAyarlari: parseJsonCol(giderAyarlari, null), ...(maliyetAyarlari ? { maliyetAyarlari: parseJsonCol(maliyetAyarlari, null) } : {}), ...(fiyatAyarlari ? { fiyatAyarlari: parseJsonCol(fiyatAyarlari, null) } : {}), ...(cinsSirasi ? { cinsSirasi: parseJsonCol(cinsSirasi, null) } : {}), ...(vergiAyarlari ? { vergiAyarlari: parseJsonCol(vergiAyarlari, null) } : {}),
      ...(uretimdeOlmayanModeller ? { uretimdeOlmayanModeller: parseJsonCol(uretimdeOlmayanModeller, []) } : {}),
      ...(faturaTarihiEsikAy ? { faturaTarihiEsikAy } : {}) }; // spec 0186 R1/3: yalnız doluyken
  }

  const nextIdRow = db.prepare(`SELECT value FROM meta WHERE key = 'nextId'`).get();
  const nextId = nextIdRow ? Number(nextIdRow.value) : undefined;

  const partTypeDefsRow = db.prepare(`SELECT value FROM meta WHERE key = 'partTypeDefs'`).get();
  const partTypeDefs = partTypeDefsRow ? parseJsonCol(partTypeDefsRow.value, []) : [];

  const calisanlarRow = db.prepare(`SELECT value FROM meta WHERE key = 'calisanlar'`).get();
  const calisanlar = calisanlarRow ? parseJsonCol(calisanlarRow.value, []) : [];
  const gelirTurleriRow = db.prepare(`SELECT value FROM meta WHERE key = 'gelirTurleri'`).get(); // spec 0170
  const gelirTurleri = gelirTurleriRow ? parseJsonCol(gelirTurleriRow.value, []) : [];
  const ortaklarRow = db.prepare(`SELECT value FROM meta WHERE key = 'ortaklar'`).get(); // spec 0168
  const ortaklar = ortaklarRow ? parseJsonCol(ortaklarRow.value, []) : [];

  // ── Gider kaydı (spec 0001) ──
  const giderTurleriRow = db.prepare(`SELECT value FROM meta WHERE key = 'giderTurleri'`).get();
  const giderTurleri = giderTurleriRow ? parseJsonCol(giderTurleriRow.value, []) : [];
  const modelSatirByGider = new Map();
  for (const m of db.prepare(`SELECT * FROM gider_model_satirlari ORDER BY gider_id, sort_order`).all()) {
    if (!modelSatirByGider.has(m.gider_id)) modelSatirByGider.set(m.gider_id, []);
    modelSatirByGider.get(m.gider_id).push({ modelAd: m.modelAd, birimMaliyet: m.birimMaliyet, adet: m.adet });
  }
  const taksitByGider = new Map();
  for (const t of db.prepare(`SELECT * FROM gider_taksitleri ORDER BY gider_id, sort_order`).all()) {
    if (!taksitByGider.has(t.gider_id)) taksitByGider.set(t.gider_id, []);
    taksitByGider.get(t.gider_id).push({ id: t.taksit_id, hedef: t.hedef, sira: t.sira, vade: t.vade, tutar: t.tutar, odendi: toBool(t.odendi), odemeTarihi: t.odemeTarihi });
  }
  const ekByGider = new Map();
  for (const e of db.prepare(`SELECT * FROM gider_ek_odemeleri ORDER BY gider_id, sort_order`).all()) {
    if (!ekByGider.has(e.gider_id)) ekByGider.set(e.gider_id, []);
    ekByGider.get(e.gider_id).push({ tur: e.tur, aciklama: e.aciklama || "", resmiTutar: e.resmiTutar, eldenTutar: e.eldenTutar });
  }
  // Spec 0071 R27: boş kdvYonu blob'a yazılmaz (alanı tanımayan istemcinin blob'u sunucu karşılaştırmasında değişmiş görünmesin).
  const kdvYonuAlani = (v) => (v == null ? {} : { kdvYonu: v });
  // Spec 0070: boş SGK / yol parası da blob'a yazılmaz (alanı tanımayan istemcinin blob'u değişmiş görünmesin).
  const bosOlmayan = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));
  const giderler = db.prepare(`SELECT * FROM giderler`).all().map(({ odendi, kdvYonu, sgkTutar, yolParasi, dagitimAy, tevkifatli, tevkifatPay, tevkifatPayda, kisitliGider, indirilebilirOran, dovizTutar, kur, paraBirimi, vergiDonemId, vergiTaksitId, faturasiz, ...rest }) => ({
    ...rest, ...kdvYonuAlani(kdvYonu), ...bosOlmayan({ sgkTutar, yolParasi, dagitimAy, dovizTutar, kur, paraBirimi, vergiDonemId, vergiTaksitId }), ...tevkifatOku(tevkifatli, tevkifatPay, tevkifatPayda), ...kisitOku(kisitliGider, indirilebilirOran), ...faturasizOku(faturasiz), odendi: toBool(odendi), modelSatirlari: modelSatirByGider.get(rest.id) || [], taksitler: taksitByGider.get(rest.id) || [],
    ekOdemeler: ekByGider.get(rest.id) || [],
  }));
  const giderTanimlari = db.prepare(`SELECT * FROM gider_tanimlari`).all().map(({ modelSatirlari, uretilenAylar, kapatildi, kdvYonu, dagitimAy, tevkifatli, tevkifatPay, tevkifatPayda, deletedAt, kisitliGider, indirilebilirOran, faturasiz, ...rest }) => ({
    ...rest, ...bosOlmayan({ deletedAt }), ...kdvYonuAlani(kdvYonu), ...bosOlmayan({ dagitimAy }), ...tevkifatOku(tevkifatli, tevkifatPay, tevkifatPayda), ...kisitOku(kisitliGider, indirilebilirOran), ...faturasizOku(faturasiz), modelSatirlari: parseJsonCol(modelSatirlari, []), uretilenAylar: parseJsonCol(uretilenAylar, []), kapatildi: toBool(kapatildi),
  }));
  // Spec 0096 C3 (AC-36): hammadde işareti `tevkifatOku` emsaliyle; kapalıyken gövdede hiç yok, açıkken `true` (sayı değil).
  // `deletedAt: null`'ın gövdeye girmesi bu işte değişmedi (plan P5, spec öncesi gövde fikstürü aynı).
  const tedarikciler = db.prepare(`SELECT * FROM tedarikciler`).all().map(({ notField, hammadde, ...rest }) => ({ ...rest, not: notField, ...(toBool(hammadde) ? { hammadde: true } : {}) }));
  // Spec 0132 C5, AC-61: boş alanlar gövdeye yazılmaz; JSON alanları yalnız doluyken.
  // Spec 0141 D-R1, AC-58: ölü `emniyetPayi` sütunu ayıklanır (genel null süzgeci dolu değeri gövdeye taşırdı).
  // Spec 0143 D-R2/2 (AC-54): iki ölü sütun açık ayıklamayla gövdeye girmez (0141 emniyetPayi emsali).
  // Spec 0167 C7: boş alan gövdeye yazılmaz (null ile yokluk sunucu karşılaştırmasında ayrı).
  // Spec 0170 C3: boş alan gövdeye yazılmaz (null ile yokluk sunucu karşılaştırmasında ayrı).
  // Spec 0171 C6: boş alan gövdeye yazılmaz; donmus JSON.
  const iadeler = db.prepare(`SELECT * FROM iadeler`).all().map(({ donmus, ...rest }) => ({
    ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v != null)), ...(donmus ? { donmus: parseJsonCol(donmus, {}) } : {}) }));
  const digerGelirler = db.prepare(`SELECT * FROM diger_gelirler`).all().map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)));
  const vergiDonemleri = db.prepare(`SELECT * FROM vergi_donemleri`).all().map(({ girdiler, taksitOdemeleri: _olu, kapanis, ...rest }) => ({ // spec 0178 R17: ölü sütun okunmaz
    ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v != null)),
    ...(girdiler ? { girdiler: parseJsonCol(girdiler, {}) } : {}),
    ...(kapanis ? { kapanis: parseJsonCol(kapanis, null) } : {}),
  }));
  const malzemeler = db.prepare(`SELECT * FROM malzemeler`).all().map(({ bantlar, fiyatGecmisi, fireBantlari, emniyetPayi: _oluSutun, boyFiyati: _oluBoyFiyati, geldigiBoy: _oluGeldigiBoy, ...rest }) => ({
    ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v != null)),
    ...(() => { const b = parseJsonCol(bantlar, []); return Array.isArray(b) && b.length ? { bantlar: b } : {}; })(),
    ...(() => { const g = parseJsonCol(fiyatGecmisi, []); return Array.isArray(g) && g.length ? { fiyatGecmisi: g } : {}; })(),
    ...(() => { const f = parseJsonCol(fireBantlari, []); return Array.isArray(f) && f.length ? { fireBantlari: f } : {}; })(), // spec 0139 AC-19
  }));
  // Spec 0078 C4: boş deletedAt blob'a yazılmaz (sunucu karşılaştırması null ile yokluğu ayırır).
  const kasaHesaplari = db.prepare(`SELECT * FROM kasa_hesaplari`).all().map(({ kapali, deletedAt, ...rest }) => ({ ...rest, kapali: toBool(kapali), ...bosOlmayan({ deletedAt }) }));
  // Spec 0151 C4/2: `yon` yalnız doluyken gövdeye (düzeltmesiz hareketin gövdesi spec öncesiyle birebir, AC-24).
  const hesapHareketleri = db.prepare(`SELECT * FROM hesap_hareketleri`).all().map(({ tamKapatir, deletedAt, yon, dovizTutar, kur, paraBirimi, karsiTutar, karsiParaBirimi, tedarikciId, ortakCariId, vade, odendi, iadeId, ...rest }) => ({ ...rest, tamKapatir: toBool(tamKapatir), ...bosOlmayan({ deletedAt, yon, dovizTutar, kur, paraBirimi, karsiTutar, karsiParaBirimi, tedarikciId, ortakCariId, vade, iadeId }), ...(odendi == null ? {} : { odendi: toBool(odendi) }) }));
  const kasaKapsamDisi = db.prepare(`SELECT * FROM kasa_kapsam_disi`).all();
  // Spec 0049: boş kalan yeni alanlar blob'a hiç yazılmaz; eski (bağlı) çek kaydı okununca 0040'taki şekliyle aynı kalır
  // (sunucunun kayıt karşılaştırması null ile yokluğu ayırır).
  const cek0049 = new Set([...CEKLER_0049_COLUMNS.map(([ad]) => ad), "deletedAt"]); // spec 0078 C4
  const cekler = db.prepare(`SELECT * FROM cekler`).all().map(({ gecmis, ...rest }) => ({
    ...Object.fromEntries(Object.entries(rest).filter(([k, v]) => v != null || !cek0049.has(k))), gecmis: parseJsonCol(gecmis, []) }));
  // Spec 0088 C8/2: planlanan adet boşsa gövdeye yazılmaz (alanları yayan okuma `null` yazar, sunucu sahte fark görürdü).
  const uretimPartileri = db.prepare(`SELECT * FROM uretim_partileri`).all().map(({ kapanisOrtaklari, planlananAdetler, kapanisGenelHavuzlari, kapanisMaliyeti, ...rest }) => ({ ...rest, kapanisOrtaklari: parseJsonCol(kapanisOrtaklari, null), ...(kapanisGenelHavuzlari ? { kapanisGenelHavuzlari: parseJsonCol(kapanisGenelHavuzlari, null) } : {}), ...(kapanisMaliyeti ? { kapanisMaliyeti: parseJsonCol(kapanisMaliyeti, null) } : {}), ...(planlananAdetler ? { planlananAdetler: parseJsonCol(planlananAdetler, {}) } : {}) }));

  const faturalar = db.prepare(`SELECT * FROM faturalar`).all().map(({ notField, satirlar, ...rest }) => ({
    ...rest,
    not: notField,
    satirlar: parseJsonCol(satirlar, []),
  }));

  const uretimFormlari = db.prepare(`SELECT * FROM uretim_formlari`).all().map(({ notField, satirlar, baslangicTarihi, bitisTarihi, tarih, kapali, ...rest }) => ({
    ...rest,
    tarih: baslangicTarihi || tarih || null,
    baslangicTarihi: baslangicTarihi || tarih || null,
    bitisTarihi: bitisTarihi || tarih || null,
    kapali: !!kapali,
    not: notField,
    satirlar: parseJsonCol(satirlar, []),
  }));

  return {
    customers, dealers, stock, kalipDefs, partTypeDefs, calisanlar, ortaklar, standardModels, customModels, factory,
    services, notes, parts, partSales, payments, gorusmeler, dosyalar, teklifler, appSettings, nextId,
    partStock, partStockLog, faturalar, uretimFormlari, yedekParcaSatislar,
    giderler, giderTanimlari, giderTurleri, tedarikciler, uretimPartileri, kasaHesaplari, hesapHareketleri, cekler, kasaKapsamDisi,
    malzemeler, vergiDonemleri, digerGelirler, gelirTurleri, iadeler,
  };
}

// Değişmeyen bölümleri yeniden yazmamak için son yazılan içeriğin özeti (süreç belleğinde).
// Her kayıt TÜM tabloları DELETE+INSERT ile baştan yazıyordu; resimli tanım tabloları
// büyüdükçe tek karakterlik düzenleme bile pahalıya mal oluyordu. Süreç yeniden
// başlayınca önbellek boş başlar ve ilk kayıt her bölümü yazar (güvenli taraf).
const lastWrittenHash = new Map();
// Tek kaynak: electron/serverAuth.cjs (sunucu yetki denetimi de aynı listeyi kullanır)
const { BLOB_SECTIONS } = require("./serverAuth.cjs");

function writeBlobToDb(data) {
  const skip = new Set();
  const pendingHashes = new Map();
  for (const key of BLOB_SECTIONS) {
    if (data[key] === undefined) continue;
    const h = crypto.createHash("md5").update(JSON.stringify(data[key])).digest("hex");
    if (lastWrittenHash.get(key) === h) skip.add(key);
    else pendingHashes.set(key, h);
  }
  // customers bloğu FK zinciri gereği services/part_sales/payments tablolarını da siler;
  // customers yeniden yazılacaksa bu üçü atlanamaz (yoksa silinip geri yazılmazlar)
  if (!skip.has("customers")) { skip.delete("services"); skip.delete("partSales"); skip.delete("payments"); skip.delete("gorusmeler"); skip.delete("dosyalar"); }
  db.transaction(() => populateAll(db, data, skip))();
  // Özetler yalnızca transaction başarıyla bittikten sonra kesinleşir — hata/rollback
  // durumunda bir sonraki kayıt bölümü yeniden yazar
  for (const [key, h] of pendingHashes) lastWrittenHash.set(key, h);
}

// ── Meta yardımcıları ──────────────────────────────────────────────────────────
function getMetaValue(key) {
  if (!db) return null;
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key);
  return row ? row.value : null;
}
function setMetaValue(key, value) {
  if (!db) return;
  db.prepare("INSERT INTO meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, String(value));
}

// ── Hız sınırı sayaçları (kalıcı, login brute-force için) ────────────────────
function getRateBucket(bucket) {
  if (!db) return null;
  return db.prepare("SELECT bucket, count, reset_at FROM rate_limit WHERE bucket = ?").get(bucket) || null;
}
function setRateBucket(bucket, count, resetAt) {
  if (!db) return;
  db.prepare("INSERT INTO rate_limit (bucket,count,reset_at) VALUES (?,?,?) ON CONFLICT(bucket) DO UPDATE SET count=excluded.count, reset_at=excluded.reset_at").run(bucket, count, resetAt);
}
function deleteRateBucket(bucket) {
  if (!db) return;
  db.prepare("DELETE FROM rate_limit WHERE bucket = ?").run(bucket);
}
function pruneRateBuckets(now) {
  if (!db) return;
  db.prepare("DELETE FROM rate_limit WHERE reset_at < ?").run(now);
}
function getDataVersion() {
  const v = getMetaValue("dataVersion");
  return v ? parseInt(v) : 0;
}
function bumpDataVersion() {
  const next = getDataVersion() + 1;
  setMetaValue("dataVersion", String(next));
  return next;
}

// ── Kullanıcı CRUD ────────────────────────────────────────────────────────────
function getUserByUsername(username) {
  if (!db) return null;
  return db.prepare("SELECT * FROM users WHERE username = ?").get(username);
}
function getUserById(id) {
  if (!db) return null;
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}
// ── İki adımlı doğrulama (TOTP) ──────────────────────────────────────────────
// Kurulum: secret'ı yaz ama henüz açma (enable=0). enable ile doğrulanınca aç + kurtarma kodları.
function setUserTotpSecret(id, secret) {
  if (!db) return;
  db.prepare("UPDATE users SET totp_secret=?, totp_enabled=0, totp_recovery=NULL, totp_last_code=NULL WHERE id=?").run(secret, id);
}
function enableUserTotp(id, recoveryJson) {
  if (!db) return;
  // token_version artışı: 2FA açılınca DİĞER cihazlardaki mevcut oturumlar (eski jetonlar) düşsün
  // ve 2FA ile yeniden giriş gereksin. Aksi halde 2FA yalnız yeni girişleri korur, açık oturumları değil.
  db.prepare("UPDATE users SET totp_enabled=1, totp_recovery=?, token_version=COALESCE(token_version,1)+1 WHERE id=?").run(recoveryJson, id);
}
function setUserTotpRecovery(id, recoveryJson) {
  if (!db) return;
  db.prepare("UPDATE users SET totp_recovery=? WHERE id=?").run(recoveryJson, id);
}
function setUserTotpLastCode(id, code) {
  if (!db) return;
  db.prepare("UPDATE users SET totp_last_code=? WHERE id=?").run(code, id);
}
function disableUserTotp(id) {
  if (!db) return;
  // token_version artışı: 2FA kapatılınca/sıfırlanınca da mevcut oturumlar düşsün (yeniden giriş gereksin)
  db.prepare("UPDATE users SET totp_secret=NULL, totp_enabled=0, totp_recovery=NULL, totp_last_code=NULL, token_version=COALESCE(token_version,1)+1 WHERE id=?").run(id);
}
// token_version'ı artırır → o kullanıcının tüm mevcut oturumları (eski jetonları) düşer.
// Tek oturum zorlaması (girişte) ve admin "tüm cihazlardan çıkar" için kullanılır. Yeni tv'yi döndürür.
function bumpUserTokenVersion(id) {
  if (!db) return null;
  db.prepare("UPDATE users SET token_version=COALESCE(token_version,1)+1 WHERE id=?").run(id);
  return getUserById(id)?.token_version ?? null;
}
function getAllUsers() {
  if (!db) return [];
  return db.prepare("SELECT id,username,role,is_active,permissions,created_at,totp_enabled FROM users ORDER BY id").all();
}
function createUser(username, hash, role, permissions) {
  if (!db) throw new Error("DB aktif değil");
  const r = db.prepare("INSERT INTO users (username,password,role,is_active,permissions,created_at) VALUES (?,?,?,1,?,?)").run(username, hash, role, permissions ?? null, new Date().toISOString());
  return r.lastInsertRowid;
}
function updateUser(id, fields) {
  if (!db) return;
  const parts = [], vals = [];
  if (fields.is_active !== undefined)  { parts.push("is_active=?");   vals.push(fields.is_active ? 1 : 0); }
  // Rol değişiminde de token_version artar: yoksa admin'likten düşürülen kullanıcının elindeki
  // eski jeton role:"admin" taşımaya devam ederdi ve jetonun doğal ömrü (30 gün) boyunca
  // yönetici kalırdı (kullanıcı ekleme/silme, denetim kaydı temizleme). Şifre dalıyla aynı mantık.
  if (fields.role)                     { parts.push("role=?");         vals.push(fields.role); parts.push("token_version=COALESCE(token_version,1)+1"); }
  if (fields.password) {
    parts.push("password=?");
    vals.push(fields.password);
    // Şifre değişince mevcut oturumlar düşsün: requireAuth token'daki tv ile karşılaştırır
    parts.push("token_version=COALESCE(token_version,1)+1");
  }
  if (fields.permissions !== undefined){ parts.push("permissions=?");  vals.push(fields.permissions); }
  if (!parts.length) return;
  db.prepare(`UPDATE users SET ${parts.join(",")} WHERE id=?`).run(...vals, id);
}
function deleteUser(id) {
  if (!db) return;
  db.prepare("DELETE FROM users WHERE id=?").run(id);
}
function hasAnyUser() {
  if (!db) return false;
  return db.prepare("SELECT COUNT(*) as c FROM users").get().c > 0;
}

// ── Kayıt kilitleme ───────────────────────────────────────────────────────────
const LOCK_TTL_MS = 2 * 60 * 1000; // 2 dakika

function cleanExpiredLocks() {
  if (!db) return;
  db.prepare("DELETE FROM locks WHERE expires_at < ?").run(new Date().toISOString());
}

function acquireLock(entityType, entityId, username, force = false) {
  if (!db) return { ok: true };
  cleanExpiredLocks();
  const existing = db.prepare("SELECT * FROM locks WHERE entity_type=? AND entity_id=?").get(entityType, String(entityId));
  if (existing && !force && existing.locked_by !== username) {
    return { error: "locked", lockedBy: existing.locked_by, lockedAt: existing.locked_at };
  }
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + LOCK_TTL_MS).toISOString();
  db.prepare(`INSERT INTO locks (entity_type,entity_id,locked_by,locked_at,expires_at) VALUES (?,?,?,?,?)
    ON CONFLICT(entity_type,entity_id) DO UPDATE SET locked_by=excluded.locked_by,locked_at=excluded.locked_at,expires_at=excluded.expires_at`)
    .run(entityType, String(entityId), username, now, expiresAt);
  return { ok: true };
}

function releaseLock(entityType, entityId, username) {
  if (!db) return;
  db.prepare("DELETE FROM locks WHERE entity_type=? AND entity_id=? AND locked_by=?")
    .run(entityType, String(entityId), username);
}

function listLocks() {
  if (!db) return [];
  cleanExpiredLocks();
  return db.prepare("SELECT * FROM locks ORDER BY locked_at").all();
}

function releaseAllLocksByUser(username) {
  if (!db) return;
  db.prepare("DELETE FROM locks WHERE locked_by=?").run(username);
}

function writeAuditEntry({ ts, username, role, action, entity, entity_id, entity_name, detail } = {}) {
  if (!db) return;
  db.prepare(`INSERT INTO audit_log (ts, username, role, action, entity, entity_id, entity_name, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(ts || new Date().toISOString(), username || "yerel", role || null, action || "", entity || "", entity_id ?? null, entity_name || null, detail || null);
}

// İşlem geçmişi otomatik temizliği: retention süresinden eski kayıtlar açılışta silinir —
// tablo sınırsız büyüyüp veritabanı dosyasını şişirmesin (çöp kutusundaki purgeOldTrash
// deseninin audit karşılığı). ts ISO-8601 saklandığı için string karşılaştırması yeterli.
const AUDIT_RETENTION_MONTHS = 12;
function pruneAuditLog(conn) {
  try {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - AUDIT_RETENTION_MONTHS);
    conn.prepare(`DELETE FROM audit_log WHERE ts < ?`).run(cutoff.toISOString());
  } catch (err) { console.error("audit_log temizliği başarısız:", err); }
}

// İşlem geçmişini tamamen temizler (sadece admin çağırır); silinen satır sayısını döndürür
function clearAuditLog() {
  if (!db) return 0;
  return db.prepare(`DELETE FROM audit_log`).run().changes;
}

// ── Kullanıcı/güvenlik geçmişi (security_log) ────────────────────────────────
// Giriş denemeleri (başarılı/başarısız), kullanıcı yönetimi, 2FA ve uygulama
// kilidi olayları. audit_log'dan (veri CRUD'u) bilinçli olarak ayrı tutulur.
function writeSecurityEntry({ ts, actor, action, target, ip, detail } = {}) {
  if (!db) return;
  db.prepare(`INSERT INTO security_log (ts, actor, action, target, ip, detail) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(ts || new Date().toISOString(), actor || null, action || "", target || null, ip || null, detail || null);
}

function pruneSecurityLog(conn) {
  try {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - AUDIT_RETENTION_MONTHS);
    conn.prepare(`DELETE FROM security_log WHERE ts < ?`).run(cutoff.toISOString());
  } catch (err) { console.error("security_log temizliği başarısız:", err); }
}

function clearSecurityLog() {
  if (!db) return 0;
  return db.prepare(`DELETE FROM security_log`).run().changes;
}

function getSecurityLog({ limit = 100, offset = 0, actor, action, dateFrom, dateTo, q } = {}) {
  if (!db) return { rows: [], total: 0 };
  let where = "WHERE 1=1";
  const params = [];
  if (actor)  { where += " AND actor = ?";  params.push(actor); }
  if (action) { where += " AND action = ?"; params.push(action); }
  if (q) { // genel arama: yapan, hedef, IP, detay ve eylemde geçen metin
    where += " AND (actor LIKE ? OR target LIKE ? OR ip LIKE ? OR detail LIKE ? OR action LIKE ?)";
    const pat = `%${String(q).trim()}%`;
    params.push(pat, pat, pat, pat, pat);
  }
  if (dateFrom) { where += " AND ts >= ?"; params.push(dateFrom); }
  if (dateTo)   { where += " AND ts <= ?"; params.push(dateTo + "T23:59:59Z"); }
  const rows = db.prepare(`SELECT * FROM security_log ${where} ORDER BY ts DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM security_log ${where}`).get(...params)?.cnt ?? 0;
  return { rows, total };
}

function getAuditLog({ limit = 100, offset = 0, username, entity, dateFrom, dateTo, q } = {}) {
  if (!db) return { rows: [], total: 0 };
  let where = "WHERE 1=1";
  const params = [];
  if (username) { where += " AND username = ?"; params.push(username); }
  if (entity)   { where += " AND entity = ?";   params.push(entity); }
  if (q) { // genel arama: kayıt adı, kullanıcı, detay, eylem ve bölümde geçen metin
    where += " AND (entity_name LIKE ? OR username LIKE ? OR detail LIKE ? OR action LIKE ? OR entity LIKE ?)";
    const pat = `%${String(q).trim()}%`;
    params.push(pat, pat, pat, pat, pat);
  }
  if (dateFrom) { where += " AND ts >= ?";       params.push(dateFrom); }
  if (dateTo)   { where += " AND ts <= ?";       params.push(dateTo + "T23:59:59Z"); }
  const rows = db.prepare(`SELECT * FROM audit_log ${where} ORDER BY ts DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM audit_log ${where}`).get(...params)?.cnt ?? 0;
  return { rows, total };
}

module.exports = {
  migrateFromJsonIfNeeded, kasaGocu, kasaSekmeGocu, kalipTamiriGocu, disIslemGocu, islemePayiGocu, boyGocu, isActive, close, dbEncryptionStatus, readBlobFromDb, writeBlobToDb, getDbPath, getJsonPath,
  getMetaValue, setMetaValue, getDataVersion, bumpDataVersion,
  getRateBucket, setRateBucket, deleteRateBucket, pruneRateBuckets,
  getUserByUsername, getUserById, getAllUsers, createUser, updateUser, deleteUser, hasAnyUser,
  setUserTotpSecret, enableUserTotp, setUserTotpRecovery, setUserTotpLastCode, disableUserTotp, bumpUserTokenVersion,
  acquireLock, releaseLock, listLocks, releaseAllLocksByUser,
  writeAuditEntry, getAuditLog, clearAuditLog,
  writeSecurityEntry, getSecurityLog, clearSecurityLog,
};
