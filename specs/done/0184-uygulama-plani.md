# 0184 — Uygulama planı: faturalı satışta fatura tarihi

Spec: `specs/done/0184-faturali-satista-fatura-tarihi.md` (revizyon 2, plan turu Karar 17–25, uygulama Karar 26–33). Ölçüm tabanı `96ee03fb`.

`docs/` altında `architecture`, `conventions`, `testing` dosyaları yok; kural kaynağı `CLAUDE.md` (0044, 0061, 0079, 0111, 0113, 0114, 0164, 0167, 0171 bölümleri).

## 1. Dosyalar

| Dosya | Değişiklik |
|---|---|
| `src/lib/utils.js` | `satisGelirTarihi`, `satisOlayTarihi`; `calcCiro`'nun iki KDV çağrısı |
| `src/lib/faturaTarihi.js` (yeni) | kapı, tek yazıcı, form taşıyıcısı, doğrulama, form hatası, iki yönlü uyarı, ibare üreticisi, rapor etiketleri |
| `src/lib/aylikRapor.js` | para kümesi (`mt`) ve teslim kümesi; `kdvBol` ve KDV kapıları; yaşlandırma; ibare alanı; `teslimAdet` |
| `src/lib/printTemplates.js` | detay tablolarında ibare; teslim adedi satırı yalnız farkta |
| `src/lib/satisTahsilat.js`, `src/lib/iade.js` | KDV oranı mali tarihten |
| `src/components/Finance.jsx` | para kümeleri mali, adet kümeleri olay; gelir trendi; KDV kapıları |
| `Dashboard.jsx`, `SimpleDealers.jsx`, `customers/detail/deriveCustomerDetail.js`, `customers/detail/MachineTimeline.jsx`, `customers/CustomerDetailModal.jsx` (satır 173) | borç tutarlarının KDV'si mali tarihten; zaman çizelgesinde ibare |
| `src/components/settings/SettingsExport.jsx` | dört sayfaya sütun; müşteri sayfası ve Finans Özeti KDV'si mali tarihten |
| Yazıcılar: `Customers.jsx` (iki kol), `kalipSatisi.js`, `yedekParcaSatis.js`, `CustomerDetailModal.saveService`, `ServisPanosu.kaydet`; alan alan formlar (toplu yedek parça, Extra Kalıp) | tek yazıcı ve form taşıyıcısı |
| `src/components/FaturaTarihiAlani.jsx` (yeni), dört form | alan, hata, ipucu, uyarı; kayıt düğmesi denetimi |
| `electron/db.cjs` | `faturaTarihi TEXT` dört tabloda, açık okuma ayıklaması |
| Testler (yeni) | `tests/fatura-tarihi-0184.test.js`, `tests/fatura-tarihi-0184-kiyas.test.js`, `tests/ui/fatura-tarihi-0184.test.jsx`, `tests/ui/fatura-tarihi-0184-app.test.jsx`, `tests/ui/fatura-tarihi-0184-ekran-kiyas.test.jsx`; fikstürler `0184-veri.js`, `0184-uret.js`, `0184-ayikla.js`, altınlar `0184-once.json`, `0184-ekran-once.json` |
| `scripts/tests/db-roundtrip.cjs`, `db-clean-install.cjs` | AC-26 |
| Kanıt ve belgeler | `scripts/evidence/0009-sayfa.jsx` beş ekran, `docs/evidence/0184-*`, `kanit-eslemesi.json`, `CLAUDE.md`, sözlük satır atıfları |

## 2. Sıra

1. Altınlar (spec öncesi kod).
2. Okuyucu ve yaprak modül.
3. `db.cjs`.
4. Motor.
5. Finans ve borç ekranları.
6. Dışa aktarma.
7. Yazıcılar ve formlar.
8. Testler, tam takım, Electron testleri, lint.
9. Kanıt.

## 3. Kriter ↔ test

`M` = `fatura-tarihi-0184.test.js` (node), `U` = `ui/fatura-tarihi-0184.test.jsx` (jsdom), `A` = `ui/fatura-tarihi-0184-app.test.jsx` (jsdom, gerçek Customers ve detay), `K` = iki kıyas, `E` = `db-roundtrip.cjs` / `db-clean-install.cjs` (Electron).

| Kriter | Test | Koşucu |
|---|---|---|
| AC-1 | dört form; kapı | U + M |
| AC-2, AC-3 | tek yazıcı | M |
| AC-4 | doğrulama, kurucu reddi, form hatası | M + U |
| AC-5 | erken fatura kabul | M |
| AC-6, AC-7, AC-8 | para ve teslim kümeleri, garanti | M |
| AC-9 | iki dönemli oran | M |
| AC-10 | `satisKdvAylar`, tarama | M |
| AC-11 | `donemKaynaklari`, tarama | M |
| AC-12 | Finans çaprazı | U |
| AC-13 | `calcCiro`, `calcKalanBorc` | M |
| AC-14 | yaşlandırma | M |
| AC-15 | üç kayıt türü; yazıcılar; servis kurucusu | M + A |
| AC-16, AC-17 | uyarı | U + M |
| AC-18, AC-19 | ibare, teslim satırı, kırılımlar | M |
| AC-20 | zaman çizelgesi | U |
| AC-21 | dışa aktarma | M + U |
| AC-22 | `0184-once.json`, `0184-ekran-once.json` | K |
| AC-23 | kümeler taraması | M |
| AC-24, AC-25 | çapraz ve tarama | M |
| AC-26 | sütun ve gövde | E |
| AC-27, AC-30 | taramalar | M |
| AC-28 | Anasayfa, müşteri detayı, Bayiler, makina geçmişi | U |
| AC-29 | tahsilat kalemi | M |
| AC-31 | toplu yedek parça, Extra Kalıp | A |
| AC-32 | içe aktarma | M |
| AC-33 | iade görüntüsü | M |

## 4. Sürüm notu

Faturalı satışlarda (makina, servis, Extra Kalıp, yedek parça) "Fatura Tarihi" alanı: ciro, KDV ve borcun yaşı fatura tarihinden okunur, garanti ve teslim adedi satışın tarihinde kalır. Önce sunucu bilgisayarı, sonra bütün istemciler. Güncellenmemiş bir bilgisayar alanı düşürür: alan düşen kaydın parası satışın tarihine döner, yani o kaydın ayı ve KDV'si sessizce değişir. Geçmiş kayıtların fatura tarihi boş kalır ve raporları değişmez; geçmiş bir kayda sonradan fatura tarihi girilirse o ayların raporu ve kapanmamış vergi dönemleri değişir (kapanmış dönemler donmuştur). Fatura tarihi önceki aya girilirse geçmiş ayın raporu da değişir. Mevzuat KDV'nin teslim ayında beyanını ister; uygulama girilen tarihi esas alır ve ay atlayan faturada uyarır.
