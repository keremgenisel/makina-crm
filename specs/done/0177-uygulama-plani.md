# 0177 Uygulama Planı: Vergi Ayarları, dilim silme ve geçici vergi oranının kendi alanı

Spec: `specs/done/0177-vergi-ayarlari-dilim-ve-gecici-oran.md` (revizyon 3). Takım Yöneticisi 2026-12-09'da planı ve bütün önerileri onayladı; plan turu kararları spec'te Karar 33–42. Taban: `8cc92bda`.

## 1. Dosyalar

- **Motor:** `src/lib/karVergi.js` (`GECICI_ORAN_ETIKETI`, `GECICI_ORAN_IPUCU`, `SINIRSIZ_DILIM_UYARISI`, `geciciOranOf`, `geciciVergiOrani`, `doluDilimler`, `sinirsizDilimYokMu`; `tabloDogrula` alanı taşır; `vergiHesapla`'nın şahıs kapısı dönem türüne göre; `ilkDilim` silinir; `geciciOranYok` ve `TEK_ORAN_KAYNAGI` yeni metin).
- **Ekran:** `src/components/settings/SettingsVergi.jsx` (kaldırma düğmesi, subgrid dilim satırı, uyarı, alan ve ipucu, kart satırı).
- **Testler:** yeni `vergi-ayarlari-0177`, `ui/vergi-ayarlari-0177-kiyas` (altınlar spec öncesi koddan, HEAD worktree'de), `ui/vergi-ayarlari-0177`; güncellenen 0175'in iki test dosyası ve verisi, 0175 kıyası, `ui/yerlesim-0172-kiyas` ve içe alma bekçileri (`tests/fixtures/0177-ayikla.js`); Electron `scripts/tests/yerlesim-0172.cjs`.
- **Kanıt ve belgeler:** `scripts/evidence/0009-sayfa.jsx`, `docs/evidence/0177-*`, `kanit-eslemesi.json`, CLAUDE.md (0175 bölümü ve yeni 0177 bölümü).

## 2. Adım sırası

1. Altınlar (spec öncesi kodla, worktree). 2. Motor ve motor testleri. 3. Ekran ve jsdom testleri. 4. 0175 testlerinin ters çevrilmesi, kıyas ve bekçi ayıklamaları. 5. Electron hizalama ölçümü. 6. Kanıt (taban, karşılaştırmalı çekim, eşleme). 7. CLAUDE.md, sürüm notu, tam takım, Electron, lint.

## 3. Kararlar

Spec Karar 33–42.

## 4. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 2, 4, 5, 6, 8, 9, 29 (simge, title, ad), 31 | `ui/vergi-ayarlari-0177` | jsdom |
| 3 | `vergi-ayarlari-0177` + `ui/vergi-ayarlari-0177` | Node, jsdom |
| 7, 11, 12, 13, 14, 15, 17, 22, 25, 26 | `vergi-ayarlari-0177` | Node |
| 10, 19, 28, 32, R8/4 ibaresi | `ui/vergi-ayarlari-0177` | jsdom |
| 18 | `vergi-ayarlari-0177` + `ui/vergi-ayarlari-0177` | Node, jsdom |
| 16, 20, 21 | `ui/vergi-ayarlari-0177-kiyas` | Node, jsdom |
| 23, 24, 27 | `vergi-ayarlari-0177` taramaları | Node |
| 29 (aralık), 30 | `yerlesim-0172.cjs` vergiayar bloğu | Electron |

## 5. Sürüm notu

Geçici vergi oranı artık Ayarlar › Firma › Vergi Ayarları'nda kendi alanından girilir; şahıs tarifesinin ilk diliminden okunmaz. Güncellemeden sonra açık geçici dönemlerin vergisi alan doldurulana kadar hesaplanmaz, ekranda nedeni yazar ve dönem kapatılamaz; kapanmış dönemler değişmez. Alan tarihlidir: her oran tablosunda ayrıca girilir. Şahıs tarifesindeki dilimler artık tek tek kaldırılabilir.
