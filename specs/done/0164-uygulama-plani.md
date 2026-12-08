# 0164 uygulama planı: Yatırım teşvik belgeli satışta KDV istisnası

Spec: `specs/done/0164-yatirim-tesvik-kdv-istisnasi.md` (revizyon 2 + plan turu Karar 30–38). Taban: `4b10d8dd` (v3.65.0).
Takım Yöneticisi 2026-12-03'te planı ve bütün önerileri onayladı. Tamamlandı: commit `bbead1a9`.

## 1. Dosyalar

**Yeni**
- `src/lib/satisTipi.js` (yaprak; yalnız `constants` ve `utils`): `IHRAC_SECENEK`, `ISTISNA_SECENEK`, işaret alan adları, `satisTipiSecenekleri(ihracDahil, istisnaDahil = false)`, `satisTipiSecimi`, `satisTipiUygula`, `satisTipiPilStili` (mor pil).
- `src/lib/kdvIstisnasi.js` (`utils`, `satisTipi`, `satisTevkifat`; `ihracKayitli`'yi içe almaz): kapı `kdvIstisnasiSecilebilirMi`, tek yazıcı `kdvIstisnasiUygula`, taşıyıcı `kdvIstisnasiFormu`, doğrulayıcı `kdvIstisnasiDogrula` (üç metin), bütün metinler, `kdvIstisnasiExportHucreleri`.
- `src/components/KdvIstisnasiAlani.jsx`: dayanak ibaresi, belge no alanı, boş numara uyarısı (`Ipucu`), uzunluk hatası (`HataMetni`), Extra Kalıp notu, `KdvIstisnasiOzetSatirlari`, `KdvIstisnasiRozeti`.
- Testler: `tests/kdv-istisnasi-0164.test.js` (T1), `tests/ui/kdv-istisnasi-0164-kiyas.test.jsx` (T2), `tests/ui/kdv-istisnasi-0164.test.jsx` (T3), `tests/ui/kdv-istisnasi-0164-app.test.jsx` (T4); fikstürler `tests/fixtures/0164-veri.js`, `0164-once.json`.

**Değişecek**
- `utils.js` (`kdvIstisnaliEtkinMi`, `satisKdvBolumu` istisna dalı ihraçtan önce, `tahsilKdvOrani`), `ihracKayitli.js` (taşıma + yeniden dışa verme, yazıcısı istisnayı da siler), `satisTevkifat.js` (dört kart tabanı fonksiyonu, özet anahtarı, yazıcı istisnayı temizler, nötr uyarı).
- Yazıcılar: `Customers.jsx` (iki kol), `kalipSatisi.js` (`kalipSatisOrtak`, `kalipGuncelle`); doğrulama zincirinin başı.
- Ekran: `SatisTipiSecici.jsx` (`istisnaDahil`), `CustomerAddEditForm.jsx`, `PartSaleForm.jsx`, `SatisTevkifatAlani.jsx`, `CustomerDetailModal.jsx` (KDV hücresi, Kalan Borç, alan alan Extra Kalıp formu), `MachineTimeline.jsx`, `KartTaksitAlani.jsx`, `settings/SettingsExport.jsx`.
- Rapor ve kart: `aylikRapor.js`, `printTemplates.js`, `giderKdv.js`, `gider.js` (`kdvKarsilastir`), `gider/KdvKarsilastirmaKarti.jsx`, `Finance.jsx`, `Giderler.jsx`.
- Veri: `electron/db.cjs` (`customers`, `part_sales`; dört nokta), `scripts/tests/db-roundtrip.cjs`, `db-clean-install.cjs`.
- Kanıt ve belge: `tests/tasarim-kontrast.test.js`, `docs/evidence/kanit-eslemesi.json`, `scripts/evidence/0009-sayfa.jsx`, `CLAUDE.md`.

## 2. Adım sırası

0. Altın önce: kıyas testi ve `0164-once.json` bugünkü kodla (`YAZ_0164=1`).
1. Saf taşıma (`satisTipi.js`), davranış değişmez, takım yeşil.
2. Kapı. 3. `kdvIstisnasi.js`. 4. `satisTevkifat.js`. 5. `db.cjs`. 6. Dört yazıcı yeri ve alan alan form.
7. Rapor motoru ve HTML. 8. KDV karşılaştırması zinciri ve kart. 9. Ekranlar ve dışa aktarma.
10. Taramalar, kanıt, eşleme, kontrast, `CLAUDE.md`, sürüm notu.

## 3. Kararlar (spec Karar 30–38)

Alan adları `kdvIstisnali` / `tesvikBelgeNo`; kapı `utils`'te de; uzunluk reddi doğrulayıcının üçüncü metni, `maxLength` yok; forma
`kdvIstisnali: false` yazılır, gövdeye sızmaz; metinler tek sabit; R16 TL ölçütüyle; rapor metin alanı `metinler` parametresi;
bayi aracılı Extra Kalıp'ta seçenek görünür, Evrak yolu yazmaz; kart uyarısının nötrleşmesi istisnasız veride görünmez.

## 4. Kriter ve test eşlemesi

| Kriter | Test |
|---|---|
| AC-1–5, 69 | T3 (dört form, prop'suz seçici, dayanak ibaresi); T1 (tek sabit taraması) |
| AC-6, 7 | T4 (gövde), T1 (`SALE_TYPES`) |
| AC-8, 9, 11 | T1 (yazıcı) |
| AC-10 | T1, T4 |
| AC-70 | T3 |
| AC-12–15, 59 | T1 |
| AC-16, 61 | T1 |
| AC-17 | T1, T3 |
| AC-18, 19, 64, 65 | T1 |
| AC-20, 21 | T3, T1 |
| AC-22, 23, 24 | T3 |
| AC-25 | T4, `db-roundtrip.cjs` |
| AC-26–29, 71 | T3, T1 |
| AC-30 | T3 |
| AC-31, 32 | T3 |
| AC-33, 75, 77 | T3, T1 |
| AC-76 | T3 |
| AC-34–42, 55, 56, 57, 63, 68, 73, 74 | T1 |
| AC-43, 45, 46, 66 | T1, T3 |
| AC-44 | T3 Finans, `ui/kdv-istisnasi-0164-giderler` Giderler (aynı rakam; ayrı dosya: spec 0081 C7 taraması) |
| AC-47, 48, 49, 72 | T1 |
| AC-50, 60 | T2 |
| AC-51, 52, 53 | `db-roundtrip.cjs`, `db-clean-install.cjs` |
| AC-54, 58 | T1 (taramalar) |
| AC-62 | T3 |
| AC-67 | `tasarim-kontrast`, T1 |

## 5. Sürüm notu

Bu sürümde makina ve Extra Kalıp satışında satış tipi olarak **KDV İstisnalı** seçilebilir (yatırım teşvik belgesi, KDV Kanunu 13/d).
**Önce sunucu bilgisayarını, sonra bütün istemcileri güncelleyin; bütün bilgisayarlar güncellenene kadar istisnalı satış girmeyin.**
Güncellenmemiş bir bilgisayar istisna işaretini tanımaz; o kaydı düzenlerse işaret düşer, KDV yeniden doğar ve müşterinin borcu şişer.
