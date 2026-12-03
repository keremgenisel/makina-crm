# 0165 uygulama planı: Müşteri listesinde satış tipi süzgeci

Spec: `specs/done/0165-musteri-satis-tipi-suzgeci.md` (plan turu Karar 1–9). Taban: `d4995a00`.
Takım Yöneticisi 2026-12-03'te planı ve bütün önerileri onayladı. Tamamlandı: commit `8676bda1`.

## 1. Dosyalar

**Değişecek**
- `src/lib/satisTipi.js`: süzgeç seçeneklerinin tek listesi `SATIS_TIPI_SUZGEC_DEGERLERI` (dört tip, İhraç Kayıtlı, KDV İstisnalı; pil
  sırası), "Tüm tipler" sabiti `SATIS_TIPI_SUZGEC_HEPSI` ve etiketi, saf sayım `satisTipiSayilari(kayitlar)`.
- `src/components/Customers.jsx`: geçici `tipSuzgeci`; `useFilteredList`'e `ikinciFiltre` (Tüm tipler'de verilmez); `oncesi`'nden
  `useMemo` ile sayılar; yalnız `isCustomer` iken ikinci `Segment` (`kip="dugme"`, `genislik="icerik"`, `ariaLabel="Satış tipi süzgeci"`,
  değişince `setPage(1)`); içe aktarma `satisTipi.js`'ten.
- `scripts/tests/suzgec-yerlesim.cjs`: ikinci çubuk ayrı ölçülür.
- `scripts/evidence/0009-sayfa.jsx`, `docs/evidence/kanit-eslemesi.json`, `docs/tasarim-sozlugu.md`, `CLAUDE.md`.

**Yeni testler**
- `tests/satis-tipi-suzgeci-0165.test.js` (T1): saf yardımcı, AC-28 kapsaması, taramalar.
- `tests/ui/satis-tipi-suzgeci-0165.test.jsx` (T2): gerçek `Customers`.
- `tests/ui/satis-tipi-suzgeci-0165-app.test.jsx` (T3): gerçek App.
- `tests/ui/satis-tipi-suzgeci-0165-kiyas.test.jsx` (T4): Tüm tipler kıyası; altın `tests/fixtures/0165-once.json`, veri
  `tests/fixtures/0165-veri.js`.

Kanca, sunucu, veritabanı, izin, App ve dışa aktarma değişmez.

## 2. Adım sırası

0. Altın önce (spec öncesi kodla). 1. Kütüphane ve saf testler. 2. Ekran. 3. Ekran ve App testleri. 4. Electron yerleşim.
5. Kanıt (önce/sonra/taban), eşleme, sözlük, `CLAUDE.md`, tam takım, lint.

## 3. Kararlar

Spec'in plan turu Karar 1–9.

## 4. Kriter ve test eşlemesi

| Kriter | Test |
|---|---|
| AC-1, AC-2, AC-4, AC-5 | T2 |
| AC-3 | T2 (`isCustomer={false}`), T3 (gerçek App Bayiler) |
| AC-6 – AC-12 | T2 |
| AC-13 – AC-18 | T2 |
| AC-19, AC-20, AC-21, AC-22, AC-23 | T2 |
| AC-24, AC-26 | T3 |
| AC-25 | T4 |
| AC-27, AC-29 | T1 |
| AC-28 | T1 |
| AC-30 | `tests/suzgec-yerlesim.test.js` (Electron) |

## 5. Sürüm notu

Müşteriler listesine satış tipi süzgeci eklendi (Tüm tipler, dört satış tipi, İhraç Kayıtlı, KDV İstisnalı). Veri, izin ve sunucu
değişmedi; sunucu ve istemcilerin güncellenme sırası önemli değildir.
