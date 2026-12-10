# 0176 Uygulama Planı: İşlem düğmelerinde biçim birliği

Spec: `specs/done/0176-islem-dugmelerinde-bicim-birligi.md` (revizyon 3). Takım Yöneticisi 2026-12-09'da planı ve bütün önerileri onayladı; plan turu kararları spec'te Karar 25–33. Taban: `b667d976`.

## 1. Dosyalar

- **Yapı taşı:** `src/components/tasarim.jsx` (`IslemDugmeleri`; `KartBolum`'un `eylemler` yuvası onu çizer).
- **Ekranlar:** `karvergi/KarVergi.jsx`, `rapor/KarVergiRaporuDugmesi.jsx` (`small`), `gider/DigerGelirler.jsx` (+ 90 px başlık), `settings/SettingsCompany.jsx`, `settings/GelirTurManager.jsx`, `settings/SettingsSahipsiz.jsx`, `settings/SettingsVergi.jsx` (kart başlığı eylem, silme `danger`; dilim kaldırma form), `karvergi/KarZararTablosu.jsx` (form), `Kasa.jsx` (düzeltme başlığının iç kabı kalkar; hesap satırı Karar 34 ile spec öncesi hâlinde), `MalzemeManager.jsx`, `stock/YedekParcaSatisTab.jsx`.
- **Testler:** yeni `tests/islem-dugmeleri-0176.test.js` (taramalar, altın `tests/fixtures/0176-importlar-once.json`), `tests/ui/islem-dugmeleri-0176.test.jsx` (ekran ölçümleri); `tests/tasarim-kaynak.test.js` (yapı taşı listesi yedi); Electron `scripts/tests/yerlesim-0172.cjs` + `scripts/tests/layout/yerlesim-0172.jsx` (Diğer Gelirler); eski testler "spec 0176 ile".
- **Belgeler ve kanıt:** `docs/tasarim-sozlugu.md` (`## IslemDugmeleri`), CLAUDE.md (yedi yapı taşı), `docs/evidence/0176-*`, `kanit-eslemesi.json`.

## 2. Adım sırası

1. Kanıt tabanı (değişecek dosyaların ve `KartBolum` yuvasını kullanan on dosyanın ekranları) ve kümeler altını (spec öncesi kod). 2. Yapı taşı. 3. Görünümü değişmeyen ekranlar, sonra değişenler. 4. Testler. 5. Kanıt. 6. Sözlük, CLAUDE.md, tam takım, Electron, lint.

## 3. Kararlar

Spec Karar 25–33.

## 4. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 3, 33 | `tasarim-kaynak` | Node |
| 2, 22 | `yerlesim-0172.cjs` (Firma Kimliği) | Electron |
| 4–10 | `ui/islem-dugmeleri-0176` (gerçek KarVergi) | jsdom |
| 11, 27 | `yerlesim-0172.cjs` (Diğer Gelirler) | Electron |
| 12, 13, 14 | `ui/islem-dugmeleri-0176` | jsdom |
| 15, 16, 19 | `islem-dugmeleri-0176` taramaları | Node |
| 17 | `ui/islem-dugmeleri-0176` + kanıt 0 piksel | jsdom + kanıt |
| 18 | `ui/islem-dugmeleri-0176` + `yerlesim-0172.cjs` | jsdom + Electron |
| 20, 21, 29, 31, 32 | `ui/islem-dugmeleri-0176` | jsdom |
| 23, 24, 26, 30 | `islem-dugmeleri-0176` taramaları (+ kanıt) | Node + kanıt |
| 25 | `tasarim-kontrast` + iki temalı kanıt | Node + kanıt |
| 28 | kanıt: `KartBolum` ekranları 0 piksel | kanıt |
| 34 | `kanit-eslemesi` | Node |

## 5. Sürüm notu

Yalnız görünüm: uygulamanın bütün düzenle ve sil düğmeleri yalnız simge (Kâr ve Vergi, Vergi Ayarları, Malzemeler, yedek parça kartı, makina geçmişi, Notlar, Parça Tipleri, KDV Oranları ve öteki listeler); Diğer Gelirler'in düzenle ve sil düğmeleri arasında boşluk; Vergi Ayarları'nda tablo silme düğmesi kırmızı.
