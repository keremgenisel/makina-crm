# 0182 — Uygulama planı: faturasız gider kaleminde KDV hesaplanmaz

Spec: `specs/done/0182-faturasiz-gider-kalemi.md`; Tamamlandı: commit `f4d042af` (revizyon 2, plan turu Karar 20–27, uygulama Karar 28–30). Ölçüm tabanı `c9c74be8`.

`docs/` altında `architecture`, `conventions`, `testing` dosyaları yok; kural kaynağı `CLAUDE.md` (0071, 0075, 0076, 0153 bölümleri) ve `docs/tasarim-sozlugu.md`.

## 1. Dosyalar

| Dosya | Değişiklik |
|---|---|
| `src/lib/gider.js` | `faturasizSecilebilirMi`, `faturasizMi`, `faturasizDogrula`, altı adlı sabit; `kdvKurus` faturasızda 0; `tevkifatDogrula` `faturasiz` seçeneği (ret, hata `tevkifatli`'de); `giderKalemDogrula` (bayrak her çağrıda silinir, oran doğrulaması atlanır, yön null, oran 0); `kalemVergiKirilimi.kdvOrani` 0; `kisitliRozetMetni` yalnız oran; `tekrarlayanUret` normal dalı |
| `src/components/gider/GiderAlanlari.jsx` | `FaturasizAlani`, `FATURASIZ_TEMIZLIK` |
| `src/components/GiderForm.jsx` | form durumu `faturasiz`; `kdvOran`, `sentetikOran`, `yonSecilebilir` türevleri; iki sentetik nesne bayrağı taşır; kutu tutarın üstünde; etiket, oran alanı, ipucu; tevkifat pasif ve nedenli; özet ibaresi, kısıt özetinde KDV satırı yok; kayıtlı faturasız kalem tarih oranıyla açılır |
| `src/components/settings/SettingsGiderTanimlari.jsx` | aynı kutu, `bosForm`, açılış, `faturasizDogrula` ile kayıt, liste hücresi, tevkifat pasif ve hata yuvası |
| `src/components/gider/DonemRaporu.jsx` | KDV hücresi `faturasizMi` ile `—` + "faturasız" |
| `electron/db.cjs` | `faturasiz INTEGER` iki tabloda dört nokta, `faturasizYaz` / `faturasizOku` |
| `tests/faturasiz-gider-0182.test.js` | motor ve taramalar (yeni) |
| `tests/ui/faturasiz-gider-0182.test.jsx` | ekran (yeni) |
| `tests/faturasiz-gider-0182-kiyas.test.js` + `tests/fixtures/0182-once.json`, `0182-veri.js` | kıyas (yeni) |
| `tests/ui/faturasiz-gider-0182-liste-kiyas.test.jsx` + `0182-liste-once.json` | kalem listesi metin kıyası (yeni, Karar 28) |
| `scripts/tests/db-roundtrip.cjs`, `db-clean-install.cjs` | AC-24, AC-30/2 |
| `tests/ui/form-pencere-boyutu.test.jsx` | alan sırası "spec 0182 ile" |
| `scripts/evidence/0009-sayfa.jsx` | beş yeni ekran |
| `docs/evidence/0182-*`, `kanit-eslemesi.json`, `CLAUDE.md` | kanıt ve belge |

## 2. Sıra

1. Kıyas altınları spec öncesi koddan (`YAZ_0182=1`).
2. Motor.
3. `db.cjs`.
4. Ortak bileşen.
5. Gider formu.
6. Tanım formu.
7. Dönem Raporu.
8. Testler, tam takım, Electron, lint.
9. Kanıt: taban `git stash push -- src` ile aynı dizinde, sonra çekim.

## 3. Riskler ve kararlar

Plan turunda Karar 20–27, uygulamada Karar 28–30 (spec'te).

## 4. Kriter ↔ test

`M` = `faturasiz-gider-0182.test.js` (vitest, node), `U` = `ui/faturasiz-gider-0182.test.jsx` (jsdom), `K` = kıyas (node ve jsdom), `E` = `db-roundtrip.cjs` / `db-clean-install.cjs` (Electron).

| Kriter | Test | Koşucu |
|---|---|---|
| AC-1, AC-2 | gider formu, dört davranış | U |
| AC-3, AC-33 | alanlar, etiket, iki ipucu | U |
| AC-4, AC-5 | doğrulayıcı çıktısı; formun kayıt gövdesi | M + U |
| AC-6, AC-7, AC-9, AC-40 | motor | M |
| AC-8 | Giderler ve Finans KDV kartı | U |
| AC-10, AC-36 | dâhil rakam matrah olur | M + U |
| AC-11, AC-31 | tevkifat pasif, temizlik, ret ve hata yeri | U + M |
| AC-12 | ret, alan yok | M |
| AC-13, AC-14 | kısıtlı ve döviz faturasız | M |
| AC-15, AC-39 | özet | U |
| AC-16, AC-32 | kutu kaldırılınca oran; geçersiz oranla kayıt | U + M |
| AC-17, AC-18, AC-38 | kalem listesi | U + M |
| AC-19, AC-20, AC-34, AC-35, AC-41, AC-42 | tanım formu ve listesi | U |
| AC-21, AC-22 | tekrarlayan üretim | M |
| AC-23 | ekstre (motor ve pencere) | M + U |
| AC-24, AC-30/2 | sütun ve gövde | E |
| AC-25 | `0182-once.json`, `0182-liste-once.json` | K |
| AC-26, AC-27, AC-28, AC-29 | taramalar | M |
| AC-30 | ödeme bölümü, plan, "Hepsini ödendi işaretle" | U |
| AC-37 | ödeme almış kalem | M |

## 5. Sürüm notu

Gider formunda ve tekrarlayan tanımda "Faturasız alım (KDV yok)" kutusu: işaretli kalemde KDV hesaplanmaz, girilen rakam ödenen tutardır, indirilecek KDV'ye girmez. Faturasız olmak KKEG üretmez. Önce sunucu bilgisayarı, sonra bütün istemciler; güncelleme bitene kadar kutu işaretlenmez. Güncellenmemiş bir bilgisayarda kalem düzenlenirse işaret düşer ama oran sıfır kaldığı için rakamlar bozulmaz; KDV ancak o bilgisayarda gider tarihi değiştirilirse geri doğar. Göç yok: bugüne kadar girilen kalemler faturalı sayılır.
