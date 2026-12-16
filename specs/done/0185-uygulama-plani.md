# Spec 0185 uygulama planı: kart blokajı bitince borç kapanır

Spec: `specs/done/0185-kart-blokaji-bitince-borc-kapanir.md` (revizyon 3, plan turu Karar 16–22). Taban `c71fb689` (v3.69.0).

## 1. Dosyalar

| Yol | Değişiklik |
|---|---|
| `src/lib/utils.js` | `kartOdemesiMi(p)`; saf `gorunenMusteriler(customers, canliOdemeler, iadeler, kdvRates)` (çek, iade, kart kolları; kart kolunda ciro tabanı kapısı; ödemeler ham `customerId` ile tek geçişte gruplanır) |
| `src/hooks/useBugun.js` | `useBugun(okuyucu = yerelBugun)` |
| `src/App.jsx` | `livePayments` memo'dan önce; `utcGun = useBugun(today)`; memo tek çağrı, bağımlılıkta `utcGun` |
| `CLAUDE.md` | 0185 bölümü |
| `tests/kart-borcu-0185.test.js` | saf, çapraz, taramalar, performans |
| `tests/kart-borcu-0185-kiyas.test.js` | iki altın (`0185-once.json`, `0185-blokajli-once.json`) |
| `tests/ui/kart-borcu-0185.test.jsx` | gerçek App: Anasayfa, Müşteriler, Finans, takvim, gövde |
| `tests/fixtures/0185-veri.js`, `0185-tarama-once.json` | ortak veri, tarama tabanı |
| `scripts/evidence/0009-sayfa.jsx` | `anasayfa-0185-borclu`, `musteriler-0185-borclu` |

Dashboard, Finance, Customers, aylikRapor, SettingsExport değişmez (R10, Karar 16).

## 2. Sıra

1. Altınlar kaynağa dokunmadan: kıyas testi `c71fb689` memo gövdesinin birebir kopyasıyla (`eskiGorunen`), SHA'sı `git show c71fb689:src/App.jsx` metninden sabit (Karar 22). `YAZ_0185=1`.
2. lib (`kartOdemesiMi`, `gorunenMusteriler`).
3. hook.
4. App.
5. Testler, mutasyonlar (kapı, takvim, iade argümanı, gruplama).
6. Kanıt, CLAUDE.md.

## 3. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 2 | `ui/kart-borcu-0185` gerçek App Anasayfa | jsdom |
| 3, 4 | `ui/kart-borcu-0185` gerçek App Müşteriler | jsdom |
| 5 | `ui/kart-borcu-0185` gerçek App Finans | jsdom |
| 6 | `kart-borcu-0185` `hesaplaAylikRapor` | node |
| 7, 8, 9, 10, 19, 22 | `kart-borcu-0185` saf | node |
| 11 | `kart-borcu-0185` aynı referans | node |
| 12 | `ui/kart-borcu-0185` sahte saat, TZ İstanbul | jsdom |
| 13, 14, 16 | `kart-borcu-0185` taramalar | node |
| 14 (gövde) | `ui/kart-borcu-0185` gerçek App | jsdom |
| 15, 21 | `kart-borcu-0185-kiyas` | node |
| 17 | `kart-borcu-0185` çapraz | node |
| 18 | `kart-borcu-0185` beş koşunun en iyisi + getter sayacı | node |
| 20 | `kart-borcu-0185` `finansOzetiHesapla` + müşteri raporu hücresi | node |

## 4. Sürüm notu

Güncellemeden sonra blokajı bitmiş kart tahsilatları borç ekranlarından ve Excel'den kendiliğinden düşer; göç ve elle düzeltme gerekmez. Borç, blokajın bittiği gün Türkiye saatiyle 03:00'te kapanır. Güncellenmemiş bilgisayar düzeltmeyi görmez, yani iki bilgisayarda iki farklı borç rakamı görünebilir; veri ayrışmaz, yayın sırası zorunlu değildir.

## 5. Kapanış

Uygulama commit `adc5222a`. Kanıt `docs/evidence/0185-piksel-raporu.json` (92 görüntü, değişen yalnız iki yeni ekran), taban `0185-taban-piksel-raporu.json` (commit'li kodla, 0 fark).
