# Spec 0186 uygulama planı: fatura tarihi girilmemiş satışlar görünür olur

Spec: `specs/done/0186-fatura-tarihi-eksik-musteriler.md` (revizyon 3, plan turu Karar 15–23). Taban `0fd36e91`.

## 1. Dosyalar

| Yol | Değişiklik |
|---|---|
| `src/lib/faturaTarihi.js` | `ESIK_AYARI`, `esikAyDogrula`, `esikAyiGecerliMi`, `faturaTarihiEksikMi`, panel ve süzgeç metinleri |
| `src/lib/musteriDurumu.js` | `PILLER.faturaTarihiEksik`, `FATURA_TARIHI_SUZGECI`, `satirDurumu`'nun `faturaTarihiEksik` seçeneği (Karar 15); hâlâ `import` yok |
| `src/components/Customers.jsx` | harita, `filterFn` dalı, birinci çubukta seçenek (eşik açıkken), eşik kapanınca "Hepsi" (Karar 18) |
| `src/components/settings/SettingsMusteri.jsx` | fragment, ikinci `KartBolum` "Fatura Tarihi Takibi" |
| `electron/db.cjs` | `app_settings.faturaTarihiEsikAy` TEXT, dört nokta, düz metin, açık ayıklama |
| `electron/serverAuth.cjs` | `AYAR_ALAN_SEKMELERI.faturaTarihiEsikAy = ["settings"]` |
| `src/App.jsx` | yükleme yolunda açıkça |
| `scripts/evidence/0009-sayfa.jsx` | `ayarlar-musteri-0186`, `musteriler-0186-pil`, `musteriler-0186-suzgec`, `musteriler-0186-gruplu` |
| `docs/evidence/kanit-eslemesi.json` | yeni kayıtlar `degisti` + onay (Karar 20) |
| `CLAUDE.md` | 0186 bölümü |
| testler | `fatura-tarihi-eksik-0186`, `-kiyas` (jsdom), `ui/fatura-tarihi-eksik-0186`, `-app`, `tasarim-kontrast`, `db-roundtrip.cjs`, `db-clean-install.cjs`, bekçi zinciri `0186-yeni-ayar.js` |

## 2. Sıra

1. Altın kaynağa dokunmadan (`YAZ_0186=1`).
2. lib, sonra veri (db, serverAuth, App), sonra ekran.
3. Testler, mutasyonlar, bekçi zinciri.
4. Kanıt, eşleme, CLAUDE.md.

## 3. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1 | `ui/fatura-tarihi-eksik-0186` | jsdom |
| 2 | `db-roundtrip.cjs`, `ui/fatura-tarihi-eksik-0186` | Electron, jsdom |
| 3, 4 | `fatura-tarihi-eksik-0186`, `ui/fatura-tarihi-eksik-0186` | node, jsdom |
| 5, 19 | `ui/fatura-tarihi-eksik-0186-app` | jsdom |
| 6–13, 23 | `fatura-tarihi-eksik-0186`, `ui/fatura-tarihi-eksik-0186` | node, jsdom |
| 14–16, 24, 25 | `ui/fatura-tarihi-eksik-0186` | jsdom |
| 17, 18, 22 | `fatura-tarihi-eksik-0186` (taramalar) | node |
| 20 | `fatura-tarihi-eksik-0186-kiyas` | jsdom |
| 21 | `tasarim-kontrast` | node |

## 4. Sürüm notu

Önce sunucu bilgisayarı. Ayarlar › Uygulama › Müşteri Görünümü'nde "Fatura Tarihi Takibi" ayı girilene kadar hiçbir şey değişmez; girildiğinde o aydan sonraki faturalı satışlardan fatura tarihi boş olanlar Müşteriler listesinde "FATURA TARİHİ GİRİLMEDİ" piliyle işaretlenir ve süzgeçle listelenir.

## 5. Kapanış

Uygulama commit `e58150b2`. Kanıt `docs/evidence/0186-piksel-raporu.json` (38 görüntü; mevcut Müşteriler ekranları 0 piksel, değişen Müşteri Görünümü paneli ve dört yeni ekran), taban `0186-taban-piksel-raporu.json` (commit'li kodla, 0 fark); eşleme kayıtları `ayni`ye çevrildi.
