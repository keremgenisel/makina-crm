# 0169 Uygulama Planı: Tahsilatta döviz kuru ve satış kur farkı

Spec: `specs/done/0169-tahsilatta-doviz-kuru.md` (revizyon 3). Takım Yöneticisi 2026-12-07'de planı ve bütün önerileri onayladı. Tamamlandı: commit `e029deb8`. Plan turu kararları spec'te Karar 33–44. Taban: `19134b0f`.

## 1. Dosyalar

**Yeni:** `src/lib/kurFarki.js` (tek hesap: `tahsilatKurYaz`, `tahsilatKurCoz`, `tahsilatKurOnerisi`, `kurFarkiUygunMu`, `satisKurFarki`, `kurFarkiBilgisi` metinleri), `src/components/kasa/TahsilatKur.jsx` (satır kur alanı `OdemeSatiriKur`, düzenleme formunun `TahsilatKurAlani`).

**Değişen:** `electron/db.cjs` (`payments.kur REAL`, dört nokta), `src/lib/makinaOdeme.js` (`ilkSatisOdemeleri` `satisKuru` seçeneği), `src/components/Customers.jsx` (ilk ödemeye `satisKuru`, detaya `rates`/`ratesErr`), `src/components/customers/CustomerAddEditForm.jsx` (ilk ödeme kur alanı, para birimi uyarısı R17), `src/components/customers/CustomerDetailModal.jsx` (ekleme satır kuru, düzenleme form kuru, yazım), `src/components/customers/detail/MachineTimeline.jsx` (rozet), `src/lib/karVergi.js` (`donemKaynaklari` satış kolu, kambiyo önerisi iki kaynağın toplamı, `bilgi.satisKurSayac`, metinler), `src/components/karvergi/KarZararTablosu.jsx` ve `src/lib/karVergiRaporu.js` (eksik ibaresi, `DOVIZ_TL` ibaresi ve uyarısı), `src/App.jsx` (`rates`/`ratesErr` Müşteriler'e), belgeler ve kanıt.

**Dokunulmaz:** `utils.js` borç ve tahsilat zinciri, `aylikRapor.js`, `satisKaydi.js`, `serverAuth.cjs`, `server.cjs`, `merge.js`, `SettingsExport.jsx`.

**Testler:** T1 `kur-farki-0169` (motor, taramalar), T2 `kur-farki-0169-kiyas` (`0169-once.json`, veri `0169-veri.js`, ayıklama `0169-ayikla.js`), T3 `ui/kur-farki-0169`, T4 `ui/kur-farki-0169-app`; ek bloklar `makina-odeme`, `server-authz`, `db-roundtrip.cjs`, `db-clean-install.cjs`.

## 2. Adım sırası

0. Spec öncesi altın (yapıldı). 1. Veritabanı dört nokta. 2. Motor `kurFarki.js`. 3. Kurucular. 4. Formlar, rozet, para birimi uyarısı. 5. Kâr ve Vergi tüketicisi. 6. Taramalar ve App testi. 7. Kanıt, belgeler, tam takım, lint.

## 3. Riskler (kararlar spec'te Karar 33–44)

## 4. Kriter ↔ test

| Kriter | Test |
|---|---|
| AC-1–5, 11, 35, 46 | T3 |
| AC-6, 44 | T3 |
| AC-7, 8, 48 | T1, T3, T4 |
| AC-9, 10, 43 | T3, T1 |
| AC-12–18, 32, 33, 39, 41, 42, 50, 51, 52 | T1 |
| AC-19, 20, 21, 22, 30, 49, 54, 56 | T2 |
| AC-23, 25, 26, 28, 40, 47, 53 | T1 (tarama) |
| AC-24, 29, 38, 45 | T1, T3, T4 |
| AC-27, 34 | `server-authz` 0169 bloğu |
| AC-31 | T3 |
| AC-36, 37, 55 | `makina-odeme` 0169 bloğu, T3, T4 |

## 5. Sürüm notu

Önce sunucu bilgisayarı, sonra bütün istemciler; güncelleme bitene kadar döviz tahsilatın kuru girilmez. Güncellenmemiş bilgisayarın tahsilat düzenlemesi `kur` alanını düşürür (form alan alan kurulur, 0114'ün dersi) ve o bilgisayarda girilen tahsilat kursuz kalıp eksik sayacına düşer. 2026 dönemi geriye dönük hesaplanmaz; 2026 kambiyo satırları elle girilir. Döviz satışların TL karşılığı satırı satış kurlarıyla girilir. Blokajı sonradan biten kart tahsilatı kur farkına sonradan girebilir (aylık raporla aynı); kapanmış dönem donmuş kalır.
