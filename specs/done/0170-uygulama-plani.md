# 0170 Uygulama Planı: Satışa bağlı olmayan gelirler

Spec: `specs/done/0170-satisa-bagli-olmayan-gelirler.md` (revizyon 3). Takım Yöneticisi 2026-12-07'de planı ve bütün önerileri onayladı. Tamamlandı: commit `324aa8e3`. Plan turu kararları spec'te Karar 33–44. Taban: `69fa38d8`.

## 1. Dosyalar

**Yeni:** `src/lib/digerGelir.js` (saf motor: `gelirDogrula`, `turDogrula`, `turKullanimi`, `digerGelirOzeti`, eşleme sabitleri, metinler), `src/components/gider/DigerGelirler.jsx` (Giderler'in üçüncü görünümü), `src/components/gider/DigerGelirForm.jsx` (kayıt formu, `wide`), `src/components/settings/GelirTurManager.jsx` (Ayarlar › Giderler › Gelir Türleri).

**Zincir (C3):** `electron/db.cjs` (tablo `diger_gelirler` dört nokta, `TABLES_WITH_TRASH`, meta JSON `gelirTurleri`, kimlik sayacı), `electron/serverAuth.cjs` (`BLOB_SECTIONS`, `SECTION_GROUP`, `BOLUM_SEKMELERI`, `GIDER_BOLUMLERI`, `EYLEM_IDLERI`, `KAYIT_DUZENLE_IZINLERI`), `electron/server.cjs` ve `src/lib/bolumAdlari.js` (`BOLUM_ADLARI`), `src/lib/merge.js` (`MERGE_KEYS`, `turId` yeniden atama), `src/lib/yedekPaketleri.js` ve `SettingsBackup.jsx` (Giderler paketi, geri yükleme dalı, kimlik sayacı), `src/App.jsx` (durum, yükleme, kayıt, otomatik yedek, `apply`/`silmeUygula`, otuz gün temizliği, canlı dizi, prop zinciri), `SettingsTrash.jsx` ve `src/lib/copKutusu.js`, `src/lib/kilitAlanlari.js`, `serverPermissionDefs.js` ve `UserManager.jsx` (izin kimlikleri, "Diğer gelir işlemleri" akordeonu), `SettingsAuditLog.jsx`.

**Tüketiciler:** `src/lib/aylikRapor.js` (koşullu `digerGelir` alanı), `src/lib/printTemplates.js` ("DİĞER GELİRLER" kutusu), `src/components/Finance.jsx` (dönem kartı), `src/lib/karVergi.js` (`SGK_TESVIK` `oto`, yeni `DIGER_GELIR` satırı, eşlemesiz gelir türü sayısı, Karar 34), `src/components/karvergi/KarVergi.jsx`, `KarZararTablosu.jsx` ve `src/lib/karVergiRaporu.js` (Karar 35, eşlemesiz sayı), `src/components/Giderler.jsx` (üçüncü görünüm), `src/components/Settings.jsx` (Gelir Türleri paneli).

**Dokunulmaz:** `src/lib/kasa.js`, `src/lib/gider.js`'in tutar kuralları, `src/lib/giderRaporu.js` (0047), KDV zinciri (`tahsilEdilecekKdv`, `kdvKarsilastir`, `giderKdv.js`), `SettingsExport.jsx`.

**Testler:** T1 `diger-gelir-0170` (motor, rapor, Kâr ve Vergi, taramalar), T2 `diger-gelir-0170-kiyas` (`0170-once.json`, veri `0170-veri.js`), T3 `ui/diger-gelir-0170` (Giderler görünümü, form, tür paneli, çöp, Finans kartı, Kâr ve Vergi, izin akordeonu), T4 `ui/diger-gelir-0170-app` (gerçek App: gövde, yedek, birleştirme, temizlik); ek bloklar `server-authz`, `merge`, `gider-gizlilik`, `db-roundtrip.cjs`, `db-clean-install.cjs`, `server-security.cjs`; bekçi zinciri `tests/fixtures/0170-yeni-bolum.js`.

## 2. Adım sırası

0. Spec öncesi altın (kod değişmeden). 1. Motor `digerGelir.js`. 2. Veritabanı. 3. Sunucu ve izin tanımları. 4. Zincir (birleştirme, yedek, sözlükler, App, çöp, temizlik, kilit). 5. Aylık rapor alanı ve kutusu, Kâr ve Vergi satırları. 6. Ekranlar. 7. Taramalar, App testi. 8. Kanıt, belgeler, tam takım, lint.

## 3. Riskler (kararlar spec'te Karar 33–44)

## 4. Kriter ↔ test

| Kriter | Test |
|---|---|
| AC-1, 28, 32 | T3, `db-roundtrip.cjs` |
| AC-2, 30, 40 | T3, T1 |
| AC-3, 41 | T1, T3 |
| AC-4, 36, 37 | T1, T3 |
| AC-5, 20 | T3, T4 |
| AC-6 (Karar 33), 7, 29, 31 | T1 (tarama), T4 |
| AC-8 | T3 |
| AC-9, 33, 38 | T1, `gider-gizlilik` 0170 bloğu |
| AC-10, 44 | T3 |
| AC-11 (Karar 33), 26, 27 | T1, T3 |
| AC-12 | T1 |
| AC-13, 14, 15, 16 | T2, T1 (tarama) |
| AC-17 | T2 |
| AC-18 | `yedek-paketleri-0086`, T4 |
| AC-19 | `merge` 0170 bloğu, T4 |
| AC-21, 43 | `server-authz` 0170 bloğu, `server-security.cjs`, T3 |
| AC-22, 23, 24, 34, 39 | T1 (tarama) |
| AC-25, 42 | T3 |
| AC-35 | T1 |
| AC-45 | §5, T1 (metin denetimi) |

## 5. Sürüm notu

Önce sunucu bilgisayarı, sonra bütün istemciler; güncelleme bitene kadar gelir kaydı girilmez. Güncellenmemiş sunucu yeni bölümleri tanımaz ve yeni istemcinin gelir kayıtlarını ve türlerini **düşürür**; güncellenmemiş bir bilgisayarda girilen ya da düzenlenen gelir kaybolur. Gelir hiçbir kasa bakiyesine girmez ve Kasa'nın hesapsız iş listelerinde görünmez (X7). Genel arama gelir kayıtlarını aramaz (Karar 41, açık bulgu). Kâr ve Vergi'nin SGK teşviki satırı artık gelir kayıtlarından beslenir; eşlemesi "SGK teşviki" olan bir gelir türü kurulmadan satır sıfır gelir. Gider işlemleri daha önce özelleştirilmiş (Kullanıcı Yönetimi'nde "özelleştir" açık) kullanıcılar, yöneticileri "Diğer gelir işlemleri" akordeonundaki yeni kutuları işaretleyene kadar gelir ekleyemez, düzenleyemez ve silemez (0098 emsali).
