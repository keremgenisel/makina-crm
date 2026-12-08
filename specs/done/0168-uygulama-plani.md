# 0168 Uygulama Planı: Ortaklar cari hesabı, temettü ve huzur hakkı

Spec: `specs/done/0168-ortaklar-cari-hesabi.md` (revizyon 3). Takım Yöneticisi 2026-12-03'te planı ve bütün önerileri onayladı. Tamamlandı: commit `6c3957b2`. Plan turu kararları spec'te Karar 32–44. Taban: `cd811315`.

## 1. Dosyalar

**Yeni:** `src/lib/ortakCari.js` (sabitler, `ortakDogrula`, `ortakCariDogrula`, `temettuOnerisi`, `temettuPlani`, `temettuDagitimlari`, `stopajOdemeDogrula`), `src/lib/temettuHatirlatma.js`, `src/components/settings/OrtakManager.jsx`, `src/components/kasa/OrtakCarileri.jsx`, `src/components/kasa/TemettuPenceresi.jsx`.

**Değişen:** `src/lib/kasa.js` (`ortakCariBakiyeleri`, `ortakCariEkstresi`, `hesapBakiyeleri`, `hesapsizOdemeler`, `hareketOzeti`, `hesapTasimaPlani`, `IKI_TARAF_HATASI`), `src/lib/copKutusu.js`, `src/lib/karVergi.js` + `SettingsVergi.jsx` (`temettuStopaji`), `electron/db.cjs` (`ortakCariId`, `vade`, `odendi`; meta `ortaklar`), `electron/serverAuth.cjs`, `electron/server.cjs`, `serverPermissionDefs.js`, `merge.js`, `bolumAdlari.js`, `yedekPaketleri.js`, `kilitAlanlari.js`, `App.jsx`, `Settings.jsx`, `SettingsBackup.jsx`, `Kasa.jsx`, `Dashboard.jsx`, `gider/OdemeHatirlatma.jsx`, `GiderForm.jsx`, `giderRaporu.js`, belgeler ve kanıt.

**Testler:** T1 `ortak-cari-0168`, T2 `ortak-cari-0168-kiyas` (`0168-once.json`), T3 `ui/ortak-cari-0168`, T4 `ui/ortak-cari-0168-app`, T5 `gider-kasa-raporu-0168`, T6 `gider-gizlilik` 0168 bloğu; ek bloklar `server-authz`, `server-security.cjs`, `db-roundtrip.cjs`, `db-clean-install.cjs`, `merge`; bekçi zinciri `tests/fixtures/0168-yeni-bolum.js`.

## 2. Adım sırası

0. Spec öncesi altın. 1. Motor ve `kasa.js`. 2. Veritabanı ve sunucu. 3. Birleştirme, yedek, kilit, izin. 4. Ayarlar (ortaklar, temettü oranı). 5. Kasa bölümü ve temettü penceresi. 6. Hatırlatıcı. 7. Rapor. 8. App, kıyas, gizlilik testleri. 9. Kanıt, belgeler, tam takım, lint.

## 3. Riskler (kararlar spec'te Karar 32–44)

## 4. Kriter ↔ test

| Kriter | Test |
|---|---|
| AC-1–5, 39, 46, 50 | T1, T3 |
| AC-6–12, 15, 34, 49, 51, 52, 55, 60 | T1 |
| AC-11, 40, 45 | T1, T3 |
| AC-13, 14 | T3 |
| AC-16, 17, 18, 35, 43, 53, 54 | T1, T3 |
| AC-19, 21, 23, 36, 47, 58 | T1, T3 |
| AC-20, 38 | T1, T3 |
| AC-22, 37 | T1, T4 |
| AC-24, 27 | T2 |
| AC-25, 26, 48 | T1, T3 |
| AC-28, 57 | T6 |
| AC-29, 32, 33 | T1 |
| AC-30, 41 | `server-authz`, `server-security.cjs`, T3 |
| AC-31, 59, 61 | T2, T4, `db-roundtrip.cjs`, `server-security.cjs` |
| AC-42 | T3 |
| AC-44 | T5 |
| AC-56 | `kilit-alanlari`, T3 |

## 5. Sürüm notu

Önce sunucu bilgisayarı, sonra bütün istemciler; güncelleme bitene kadar ortak hareketi ve temettü girilmez. Bölümü göndermeyen eski istemcinin yazımı ortak listesini silmez; boşalan temettü oranı gövdede anahtar bırakmaz.
