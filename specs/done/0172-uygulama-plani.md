# 0172 Uygulama Planı: Yerleşim ve düğme tutarlılığı

Spec: `specs/done/0172-yerlesim-ve-dugme-tutarliligi.md` (revizyon 3). Takım Yöneticisi 2026-12-08'de planı ve bütün önerileri onayladı. Plan turu kararları spec'te Karar 35–40. Taban: `f306a31d`.

## 1. Dosyalar

**Ekranlar:** `src/components/settings/SettingsCompany.jsx` (Firma Kimliği düğmeleri simge, `title`, silme `danger`, 6 piksellik `gap` sarmalayıcısı, işlem sütunu 90 piksel), `src/components/settings/GelirTurManager.jsx` ("Ekle" `marginBottom: 14` sarmalayıcısında, iki kipte düğme çiftine `gap` sarmalayıcısı), `src/components/settings/SettingsVergi.jsx` (kurum ızgarası satır paylaşımı), `src/components/karvergi/VergiBlogu.jsx` (düzeltme ızgarası satır paylaşımı, KKEG önerisi dördüncü satırda KKEG sütununda), `src/components/Analiz.jsx` (`yogunlukRow`: ad kendi öğesinde, kırpma, `minWidth: 0`, `title`), `src/components/Dashboard.jsx` (Son Satışlar ve Son Servis Talepleri ad öğesinde `minWidth: 0` ve `title`; iki kart `minWidth: 0`, Karar 41).

**Paylaşılan:** `src/components/ui.jsx` `Field` isteğe bağlı `style` (Karar 35).

**Kural ve kanıt:** `docs/tasarim-sozlugu.md` üç bölüm; `scripts/evidence/0009-sayfa.jsx` üç yeni ekran (`anasayfa-0172-uzun-ad`, `analiz-0172-yogunluk`, `analiz-0172-yogunluk-tumu`); `docs/evidence/kanit-eslemesi.json` (`degisti` + onay, kapanışta `ayni`); `docs/evidence/0172-piksel-raporu.json`, `0172-taban-piksel-raporu.json`.

**Testler:** `tests/yerlesim-0172.test.js` (Electron; düzenek `scripts/tests/layout/yerlesim-0172.{html,jsx}`, ölçüm `scripts/tests/yerlesim-0172.cjs`; `vite.config.js` `ELECTRON_TESTLERI`), `tests/ui/yerlesim-0172.test.jsx` (jsdom), `tests/yerlesim-0172-kaynak.test.js` (C5, C7, AC-31), `tests/ui/yerlesim-0172-kiyas.test.jsx` (AC-29; düzenekler `tests/ui/yerlesim-0172-ekranlar.jsx`, veri `tests/fixtures/0172-veri.js`), altınlar `tests/fixtures/0172-metin-once.json`, `0172-importlar-once.json` (spec öncesi koddan).

## 2. Adım sırası

1. Spec öncesi altınlar (metin, içe alma ve kimlik kümeleri) ve kanıt tabanı görüntüleri.
2. `Field` `style`; tam takım.
3. Ekranlar: Firma Kimliği, Gelir Türleri, Dashboard, Analiz, Vergi Ayarları, Kâr ve Vergi.
4. jsdom testleri ve kaynak taramaları.
5. Electron yerleşim testi, listeye eklenir.
6. Sözlük bölümleri ve C5 denetimi.
7. Kanıt raporu, eşleme, tam takım, Electron, lint.

## 3. Kararlar

Spec Karar 35–40 (plan turu) ve 41 (uygulama).

## 4. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 2, 3, 4, 5, 6, 11, 40 | `ui/yerlesim-0172` Firma Kimliği ve Gelir Türleri blokları | jsdom |
| 7, 35 | `yerlesim-0172` (sütun 90 px, sol kenarlar, 6 px); stil `ui/yerlesim-0172` | Electron + jsdom |
| 8 | `yerlesim-0172` Ekle alt kenarı | Electron |
| 9, 10 | `ui/yerlesim-0172` (sarmalayıcı stili), `yerlesim-0172` (ölçülen aralık) | jsdom + Electron |
| 12, 13, 14, 37 | `yerlesim-0172` (etiket sarması iddiası, üst kenar farkı < 0,5 px, hata varken) | Electron |
| 15, 22 | `ui/yerlesim-0172` (etiketler, sıra, sütun tanımları) | jsdom |
| 16, 32, 34 | `yerlesim-0172-kaynak` C5 denetimi | jsdom |
| 17, 18, 23, 24, 26 | `yerlesim-0172` (taşma, `scrollWidth`, 1280 ve 1024 px) | Electron |
| 19, 20, 21, 25, 27, 28, 38, 39 | `ui/yerlesim-0172` (yapı, ipucu, tıklama); 38 ve 39 ayrıca Electron | jsdom + Electron |
| 36 | `ui/yerlesim-0172` (yerleşim stili, metin, test kimliği), `yerlesim-0172` (konum) | jsdom + Electron |
| 29 | `ui/yerlesim-0172-kiyas` metin kıyası (Karar 36) | jsdom |
| 30, 31, 41 | `yerlesim-0172-kaynak` taramaları (Karar 37) | jsdom |
| 33 | Kanıt raporu iki tema | Kanıt |

## 5. Sürüm notu

Yalnız görünüm değişir; veri, ayar, izin ve sunucu değişmez. Güncelleme sırası serbesttir.
