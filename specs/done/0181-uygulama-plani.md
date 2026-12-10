# 0181 — Uygulama planı: geçici dönem aralığı çeyreklik, vade ve taksit önerisi

Spec: `specs/done/0181-donem-araligi-ve-vade-onerisi.md`; Tamamlandı: commit `8d67a773` (revizyon 2, plan turu Karar 20–26, uygulama Karar 27–29). Ölçüm tabanı `40db96d1` (v3.67.0).

`docs/` altında `architecture`, `conventions`, `testing` dosyaları yok; kural kaynağı `CLAUDE.md` (0167, 0175, 0177, 0178 bölümleri) ve `docs/tasarim-sozlugu.md`.

## 1. Dosyalar

| Dosya | Değişiklik |
|---|---|
| `src/lib/karVergi.js` | `GECICI_DONEM_ADLARI` çeyreklik (tek satır); `geciciDonemOnerisi` çeyreklik (`(n - 1) * 3 + 1`); yeni `taksitOnerisi({ tur, rejim, bitisAy })`, `VADE_ONERI_NOTU`; `taksitDagit(odenecekK, plan, secenek)`; `donemHesabi` seçeneği geçirir; `ayEkleGun` içe alınır |
| `src/components/karvergi/VergiBlogu.jsx` | vade kutusu `t.vade` (öneri dahil), "önerilen" ibaresi (`VADE_ONERI_IBARESI`), yer tutucu `oneriSayi`, not (`vade-oneri-notu`) |
| `src/components/karvergi/KarVergi.jsx` | değişmedi (form motorun önerisini `geciciSecimUygula` ile okuyor) |
| `tests/donem-vade-0181.test.js` | motor, kapanış ve hatırlatıcı zinciri, taramalar (yeni) |
| `tests/donem-vade-0181-kiyas.test.js` | AC-29, AC-38, AC-46 kıyası (yeni) |
| `tests/ui/donem-vade-0181.test.jsx` | gerçek `KarVergi` (yeni) |
| `tests/fixtures/0181-once.json` | spec öncesi koddan altın (`YAZ_0181=1`) |
| `tests/fixtures/0181-ayikla.js` | `ayikla0181` (taksit nesnesi), `ayikla0181Html` (çıktının ödeme planı tablosu) |
| `tests/gecici-vergi-0175.test.js`, `tests/ui/gecici-vergi-0175.test.jsx` | "spec 0181 ile" ters çevrilen iddialar |
| 0175, 0177, 0178, 0170, 0171 kıyasları | ayıklamayı çağırır; altınlar yenilenmedi (Karar 27) |
| `scripts/evidence/0009-sayfa.jsx` | `karvergi-0181-gecici`, `-yillik-sahis`, `-yillik-kurum` |
| `docs/evidence/0181-piksel-raporu.json` + JPEG, `kanit-eslemesi.json` | kanıt |
| `CLAUDE.md` | 0175 bölümüne not, 0181 bölümü |

## 2. Sıra

1. Kıyas altını spec öncesi koddan (`0181-once.json`).
2. Motor.
3. Ayıklama ve eski kıyaslar.
4. Ekran.
5. Ters çevrilen 0175 testleri.
6. Yeni testler, tam takım, Electron, lint.
7. Kanıt: taban `git stash push -- src` ile aynı dizinde, sonra çekim ve eşleme.

## 3. Riskler ve kararlar

Plan turunda: Karar 20–26 (spec'te). Uygulamada: Karar 27 (sekiz altın), 28 (çıktının ödeme planı), 29 (kanıtın değişen kümesi).

## 4. Kriter ↔ test

| Kriter | Test |
|---|---|
| AC-1–AC-5, AC-32 | `donem-vade-0181` A bloğu; `ui/donem-vade-0181` dönem formu |
| AC-6, AC-7 | `donem-vade-0181` AC-6/AC-7; `ui/donem-vade-0181` AC-5/6/7 (gövde) |
| AC-8, AC-51 | iki dosyada AC-8/AC-51 |
| AC-9 | `donem-vade-0181` AC-9 |
| AC-10, AC-11 | `donem-vade-0181` AC-10/AC-11 |
| AC-12–AC-15, AC-33, AC-34 | `donem-vade-0181` B bloğu; `ui` AC-12 |
| AC-16, AC-36, AC-35 | `donem-vade-0181` AC-16/AC-36, AC-35; `ui` AC-35/AC-16, AC-12/AC-36 |
| AC-17, AC-39, AC-40, AC-22 | `donem-vade-0181` AC-17/AC-39, AC-22/AC-40; `ui` AC-22/39/40 |
| AC-18–AC-21, AC-18a, AC-23, AC-24, AC-41, AC-47 | `donem-vade-0181` C bloğu; `ui` AC-18…, AC-23… |
| AC-25, AC-43 | `donem-vade-0181` AC-25/AC-43; `ui` AC-25/AC-43 |
| AC-26, AC-27, AC-45, AC-44 | `donem-vade-0181` D bloğu ve taramalar; `ui` AC-12/26/27, AC-44 |
| AC-28 | `donem-vade-0181` AC-28; `ui` AC-28; kanıt `karvergi-0167-donmus` 0 piksel |
| AC-29, AC-38, AC-46 | `donem-vade-0181-kiyas`; `donem-vade-0181` AC-38, AC-46 |
| AC-30, AC-31, AC-49, AC-48 | `donem-vade-0181` taramalar |
| AC-37 | `donem-vade-0181` AC-37 (kapanış + hatırlatıcı) |
| AC-42 | `donem-vade-0181` AC-42 |
| AC-50 | `0181-piksel-raporu.json`, `kanit-eslemesi.json`, `tasarim-kaynak`, `kanit-eslemesi` |

## 5. Sürüm notu

Geçici dönem önerisi artık çeyreklik; zararla kapanan bir çeyrekten sonra aralığı elle kümülatife çevirmek gerekebilir. Taksit vadeleri öneriliyor (geçicide izleyen ikinci ayın 17'si; yıllıkta şahısta 31 Mart ve 31 Temmuz iki taksit, kurumda 30 Nisan tek taksit); hafta sonu ve tatil kaydırması yapılmaz. Bundan sonra kapatılan dönemlerin taksitleri, vade elle girilmese de ödeme hatırlatıcısında görünür. Kâr ve Vergi çıktısının ödeme planı açık dönemde önerilen vadeyi basar. Yeni alan, izin ve sunucu kuralı yok; sunucu ve istemci sırası önemli değil.
