# 0171 Uygulama Planı: Satıştan iade (makina)

Spec: `specs/done/0171-satistan-iade.md` (revizyon 3). Takım Yöneticisi 2026-12-07'de planı ve bütün önerileri onayladı. Plan turu kararları spec'te Karar 34–46. Taban: `2df87922`.

## 1. Dosyalar

**Yeni:** `src/lib/iade.js` (saf motor: doğrulama, satıştan dondurulan anlık görüntü `iadeGoruntusu`, dönem özeti `iadeOzeti`, borç payı, geri ödeme sınırı, metinler `IADE_METIN`), `src/lib/makinaDonusu.js` (stoğa dönüşün tek planlayıcısı, C3; bugün `Customers.confirmDel` içindeki blok buraya taşınır, silme ve iade aynı fonksiyonu çağırır), `src/components/customers/detail/IadeBolumu.jsx` (iade formu `IadeFormu` ve zaman çizelgesi olayı `IadeOlayi`), `src/components/customers/detail/IadeSilPenceresi.jsx` (R25), `src/components/kasa/IadeOdemeFormu.jsx` (geri ödeme; müşteri detayı ve Kasa'nın tek editörü, Karar 40).

**Zincir (C6):** `electron/db.cjs` (tablo `iadeler`, `TABLES_WITH_TRASH`; `stock.iadeId`, `hesap_hareketleri.iadeId`), `electron/serverAuth.cjs` (`BLOB_SECTIONS`, `SECTION_GROUP`, `BOLUM_SEKMELERI`, `EYLEM_IDLERI`, `hareketIzni`, `KASA_SEKMELI_HAREKETLER`, kaskad, Karar 37 istisnası), `electron/server.cjs` ve `src/lib/bolumAdlari.js`, `src/lib/merge.js` (`MERGE_KEYS`; `satisId`, stok ve hareket `iadeId` eşlemesi), `src/App.jsx`, `src/lib/yedekPaketleri.js`.

**Tüketiciler:** `src/lib/utils.js` (`calcKalanBorc`, `customerHasAnyDebt` isteğe bağlı `iadeler`), `src/lib/makinaMaliyeti.js` (`makinaListesi`), `src/lib/makinaStandartMaliyet.js` (üç çağrı, donmuş görüntü, ibare), `src/lib/stokDurumu.js` (`partiUretimOzeti`), `src/lib/aylikRapor.js`, `src/lib/printTemplates.js`, `src/lib/karVergi.js` ve `KarZararTablosu.jsx`, `src/lib/kasa.js` (sekizinci tür), `src/lib/copKutusu.js`, `src/lib/giderRaporu.js`, `SettingsExport.jsx`, `Finance.jsx` (Karar 43).

**Ekran:** `CustomerDetailModal.jsx`, `MachineTimeline.jsx`, `Customers.jsx`, `SettingsTrash.jsx`, `Kasa.jsx`, Üretim Partileri ve Parti Hesabı, `serverPermissionDefs.js` ve `UserManager.jsx`, `SettingsAuditLog.jsx`.

## 2. Adım sırası

1. T0: spec öncesi koddan altın `tests/fixtures/0171-once.json` (AC-31 kapsamı).
2. T1: saf katman ve testleri (`iade.js`, `makinaDonusu.js` silme yolu birebir, borç, `makinaListesi`, parti panosu, rapor, Kâr ve Vergi, kasa).
3. T2: veri ve sunucu (Electron testleri).
4. T3: App zinciri ve borç çağrı yerleri (okuma anında iadeli borç).
5. T4: ekranlar. T5: çıktılar. T6: kıyas, taramalar, kanıt, CLAUDE.md, tam takım ve lint.

## 3. Kararlar

Spec Karar 34–46.

## 4. Kriter ↔ test

| AC | Test |
|---|---|
| 1, 3, 4, 5, 44, 45, 47, 50 | `iade-0171` (motor), `ui/iade-0171` (form) |
| 2, 22, 23, 33, 39, 40, 46 | `iade-0171` taramaları |
| 6, 48, 49 | `ui/iade-0171` (Çöp Kutusu, Customers kaskadı) |
| 7, 13, 21, 38, 54 | `iade-0171`, `ui/iade-0171`, `ui/iade-0171-app` |
| 8–12, 51, 52 | `iade-0171` (rapor motoru ve HTML) |
| 14, 37 | `iade-0171` Kâr ve Vergi bloğu, `ui/iade-0171` |
| 15 | `iade-0171` dışa aktarma bloğu |
| 16–20, 32, 41, 42, 43 | `iade-0171` dönüş bloğu, `ui/iade-0171-app` |
| 24, 25, 26, 53 | `iade-0171` kasa bloğu, `ui/iade-0171` |
| 27–30, 36 | `iade-0171` maliyet bloğu (Karar 35) |
| 31 | `iade-0171-kiyas` (`0171-once.json`) |
| 34 | `merge`, `server-authz`, `db-roundtrip.cjs`, `db-clean-install.cjs`, bekçi zinciri `0171-yeni-bolum.js` |
| 35 | `server-authz` 0171 bloğu, `server-security.cjs` |

## 5. Sürüm notu

Önce sunucu bilgisayarı, sonra bütün istemciler; güncelleme bitene kadar iade girilmez. Güncellenmemiş sunucu yeni bölümü tanımaz ve yeni istemcinin iade kayıtlarını **düşürür**; güncellenmemiş bir bilgisayarda girilen iade kaybolur. Müşteri işlemleri ya da gider işlemleri daha önce özelleştirilmiş kullanıcılar, yöneticileri yeni `cust_iade` ve `iade_odemesi` kutularını işaretleyene kadar iade ya da geri ödeme giremez. İade satışın tutarını girmez: satıştan dondurulur ve makina tam iade edilir (Karar 34); kısmi bedel indirimi bu işin kapsamında değildir (X3).
