# 0180 Uygulama Planı: Vergi Ayarlarında silinen boş dilim geri gelmez

Spec: `specs/done/0180-vergi-ayarlarinda-bos-dilim-satiri.md` (revizyon 3). Takım Yöneticisi 2026-12-09'da planı ve bütün önerileri onayladı; plan turu kararları spec'te Karar 17–23. Taban: `cdd4a3fc`.

## 1. Dosyalar

- **Ekran:** `src/components/settings/SettingsVergi.jsx` (`formOf` boş satır eklemez; `BOS_TARIFE_IPUCU` ve boş tarifede ipucu). `bosForm`, `tabloDogrula`, `karVergi.js` dokunulmaz.
- **Testler:** `tests/ui/vergi-ayarlari-0177.test.jsx` (Spec 0180 bloğu ve "spec 0180 ile" güncellenen 0177 beklentileri), `tests/ui/yerlesim-0172-kiyas.test.jsx` (`tests/fixtures/0180-ayikla.js`).
- **Kanıt ve belgeler:** `scripts/evidence/0009-sayfa.jsx` (boş tarife adımı dörde), `docs/evidence/0180-*`, `kanit-eslemesi.json`, CLAUDE.md'nin 0177 bölümü.

## 2. Adım sırası

1. Kanıt tabanı (spec öncesi kodla). 2. Kod. 3. Testler. 4. Kanıt (adım listesi, karşılaştırmalı çekim, adım uyarısı yok). 5. CLAUDE.md, tam takım, Electron, lint.

## 3. Kararlar

Spec Karar 17–23.

## 4. Kriter ↔ test

Bütün kriterler `tests/ui/vergi-ayarlari-0177.test.jsx` (jsdom); AC-17 kanıt aracında (Electron, `ayarlar-vergi-form` 0 piksel).

| AC | Ölçüm |
|---|---|
| 1, 2, 4 | Satır sayısı kayıttaki dilim sayısına eşit, iki alanı boş satır yok, sıra aynı |
| 3 | Değerler aynen; sınırsız dilim boş, dokunmadan kayıtta `null` |
| 5, 6 | Eklenip silinen boş satır ve silinen dolu dilim yeniden açılışta yok |
| 7, 8 | Dilim Ekle boş satır ekler; yeni tablo formu tek boş satırla |
| 9, 14, 15 | Boş tarifede satır yok ve ipucu var; dolu tarifede ipucu yok, son dilim kalkınca ipucu |
| 10 | Ortadaki boş satır kayıtta elenir |
| 11 | Kaynak taraması + aç, dokunma, kaydet gövde eşitliği |
| 12 | Geçici oran, kurum, temettü açılışta dolu |
| 13 | Tarama: sunucu, izin, veritabanı dosyaları değişmedi |
| 16 | Uyarı yalnız dolu tarifede ve sınırsız dilim yokken |
