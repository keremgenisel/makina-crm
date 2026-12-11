# 0183 — Uygulama planı

| | |
|---|---|
| **Spec** | `specs/done/0183-kapatilan-kutu-kaydedilir.md` (Tamamlandı: commit `2f1ac4f5`) (revizyon 2, QA turu işlendi) |
| **Taban** | `96ee03fb` (v3.68.0) |
| **Dal** | `main` üzerinde çalışılır; commit ve sürüm yalnız açık talimatla |

## 1. Çekirdek

Doğrulayıcı kapalı kutunun anahtarını siler, kaydetme yolu eski kaydı yayarak geri getirir. Düzeltme iki satırlık bir sözleşmedir:

```
giderKalemDogrula → { hatalar, uyarilar, kayit, silinenAlanlar }
Giderler.kaydet   → { ...eskiKaydiArindir(eski, silinenAlanlar), ...kayit }
```

`silinenAlanlar`'ın ölçütü **kaydın kendisidir**: bu çağrıda silinmiş ve geri yazılmamış (yani kayıt nesnesinde olmayan) anahtar listeye girer. Böylece atama ve kapsam gibi "sil, sonra geri yaz" yolları kendiliğinden doğru sonuç verir ve ikinci bir muhasebe tutulmaz.

## 2. Adımlar

- **P1. Altın dosya (spec öncesi kodla).** `tests/fixtures/0183-veri.js` (sekiz kalem: faturasız, kısıtlı, tevkifatlı, kapsamlı, dövizli, sade, kira artı atamalı, personel artı kapsamlı) ve `tests/kapatilan-kutu-0183-kiyas.test.js` yazılır. `YAZ_0183=1` ile **kaynak dosyalara dokunmadan** çalıştırılıp `tests/fixtures/0183-once.json` üretilir: dokunulmayan düzenlemenin gövdesi (bugünkü birleştirme formülüyle) ve yeni kalemin gövdesi. Kalemler C3/2'nin kapsamındadır (bozuk saklı değer ve kapalı kapı kalıntısı altına girmez).
- **P2. `src/lib/gider.js`.** `giderKalemDogrula`'nın sonunda tek ifadeyle `silinenAlanlar` kurulur (R1, R2): dört kutu kümesi koşulsuz, `ATAMA_ANAHTARLARI` yalnız kapı kapalıyken (R3, R12/2), `KAPSAM_ANAHTARI` yalnız kapı açıkken (R13); süzgeç `!(a in kayit)`. Dönüşe eklenir (hatalı çağrıda da, R1/4). Arındırıcı `eskiKaydiArindir(eski, silinenAlanlar)` dışa verilir (kopya döner, R4/2).
- **P3. `src/components/GiderForm.jsx`.** Doğrulayıcının dönüşünden `silinenAlanlar` alınır ve `onSave(kayit, odemeVar ? odemePlani : null, silinenAlanlar)` ile geçirilir (R5). Yerel `silinenler` durumu (ödeme hareketleri) adıyla ve anlamıyla aynen kalır (R1/2).
- **P4. `src/components/Giderler.jsx`.** `dovizAlanlariSiz` ve `DOVIZ_KALEM_ALANLARI` içe alması kalkar; `kaydet(kayit, odemePlani = null, silinenAlanlar = [])` ve birleştirme `eskiKaydiArindir` ile yazılır (R4, R5/2).
- **P5. Motor ve tarama testi** `tests/kapatilan-kutu-0183.test.js`: liste içeriği ve altı kümenin kapı kuralı (AC-14, AC-15, AC-23, AC-24), arındırıcının kopya davranışı (AC-30), ad tuzağı ve tek kaynak taramaları (AC-16, AC-22, AC-25), yeni alan/izin/sunucu/kilit taraması (AC-20), tanım formunun değişmediği (AC-17).
- **P6. Kaydetme yolu testi** `tests/ui/kapatilan-kutu-0183.test.jsx`: gerçek `Giderler` ile form doldurulur, kaydedilir, **yazılan gövde** ölçülür (AC-1…AC-13, AC-18, AC-18/2, AC-19, AC-21, AC-26…AC-29).
- **P7. Kıyas** P1'in altınıyla yeni yoldan ölçülür (AC-12, AC-13).
- **P8. Etkilenen testlere not.** 0075, 0076, 0092, 0153 ve 0182'nin ilgili kriterlerine "gerçek kaydetme yolu 0183 ile ölçülür", 0090'ın R5/3 atfına "kira ve SGK yarısı 0183 ile uygulanır" notu.
- **P9. `CLAUDE.md`.** 0182 bölümüne düzeltme ve yeni 0183 bölümü: silinen alanların listesi doğrulayıcıdan gelir, kaydetme yolu eski kaydı onunla arındırır, kapsam kapalı kapıda korunur, atama açık kapıda korunur, ad tuzağı.
- **P10. `npm test` ve `npm run lint`.**
- **P11. Görsel kanıt** `docs/evidence/0183-piksel-raporu.json`: etkilenen altı ekran (faturasız, kısıt, tevkifat, kapsam ve döviz gider formu ile tam kalem listesi) iki temada çekildi, taban `git stash push -- src` ile spec öncesi kodla aynı dizinde üretildi, **12 görüntüde sıfır piksel fark**. Ekran çizimi değişmediği için `docs/evidence/kanit-eslemesi.json`'a yeni kayıt eklenmedi (var olan `ayni` kayıtları geçerli kalır).

## 3. Ölçülen kararlar (QA turundan gelen)

| Karar | Uygulamada karşılığı |
|---|---|
| Ad `silinenAlanlar` | `silinenler` yerel ödeme durumu olarak kalır; tarama ikisini ayırır |
| Dört kutu kümesi kapısız | Tek ifadede koşulsuz; `dovizAlanlariSiz`'in koşulsuz silmesi böyle korunur |
| Kira ve SGK'da atama düşer | `atanabilirMi(dav)` false iken `ATAMA_ANAHTARLARI` listeye girer |
| Geriye uyumluluk yok | Varsayılan `[]`; boş listede arındırma yok |
| Ödenmiş tevkifatta ret | Bugünkü `planYenidenBol` hatası; yalnız kriter yazılır, kod değişmez |
| Yeni taksit doğar | Bugünkü `planYenidenBol` davranışı; kriter ve sürüm notu |

## 4. Bilinen sınırlar

Göç yok (X2): yanlış bayrak taşıyan kalem açılıp kaydedilerek düzeltilir. Faturasız artı tevkifatlı kayıt bir kutu kaldırılana kadar kaydedilemez (R10/2). Tam ödenmiş kalemin düzeltilmesi KDV kadar yeni bir taksit doğurur (R15/3).

## 5. Kriter → test eşlemesi

| Kriter | Test | Koşucu |
|---|---|---|
| AC-1, AC-2 | `ui/kapatilan-kutu-0183` "AC-1 / AC-2" · `kapatilan-kutu-0183` "AC-1, AC-2" | vitest jsdom · node |
| AC-3 | `ui/kapatilan-kutu-0183` "AC-3" | vitest jsdom |
| AC-4 | `ui/kapatilan-kutu-0183` "AC-4" · `kapatilan-kutu-0183` "AC-4" | vitest jsdom · node |
| AC-5 | `ui/kapatilan-kutu-0183` "AC-5" · `kapatilan-kutu-0183` "AC-5" | vitest jsdom · node |
| AC-6 | `ui/kapatilan-kutu-0183` "AC-6" · `kapatilan-kutu-0183` "AC-6" | vitest jsdom · node |
| AC-7 | `ui/kapatilan-kutu-0183` "AC-7" | vitest jsdom |
| AC-8, AC-9 | `ui/kapatilan-kutu-0183` "AC-8" ve "AC-9" · `kapatilan-kutu-0183` aynı adlar | vitest jsdom · node |
| AC-10, AC-11 | `ui/kapatilan-kutu-0183` "AC-11 / AC-24" · `kapatilan-kutu-0183` "AC-10" ve "AC-11" | vitest jsdom · node |
| AC-12, AC-13 | `kapatilan-kutu-0183-kiyas` (sekiz kalem artı yeni kalem) · `ui/kapatilan-kutu-0183` "AC-13" | vitest node · jsdom |
| AC-14, AC-15 | `kapatilan-kutu-0183` "Spec 0183 silinenAlanlar" bloğu | vitest node |
| AC-16, AC-17, AC-20, AC-22, AC-25 | `kapatilan-kutu-0183` "Spec 0183 taramalar" bloğu | vitest node |
| AC-18, AC-18/2, AC-27 | `ui/kapatilan-kutu-0183` "Spec 0183: ödeme ve iz" bloğu | vitest jsdom |
| AC-19, AC-21 | `ui/kapatilan-kutu-0183` "AC-19" ve "AC-21" | vitest jsdom |
| AC-23, AC-24, AC-26 | `kapatilan-kutu-0183` "AC-26" ve "AC-24" · `ui/kapatilan-kutu-0183` "AC-26" | vitest node · jsdom |
| AC-28, AC-29 | `kapatilan-kutu-0183` "AC-28" ve "AC-29" · `ui/kapatilan-kutu-0183` "AC-29" | vitest node · jsdom |
| AC-30 | `kapatilan-kutu-0183` "Spec 0183 arındırıcı" bloğu | vitest node |

Veritabanı, sunucu ve birleştirme dokunulmadığı için Electron koşucusunda yeni test yok; `VITEST_ELECTRON=only` takımı dokunulmadan yeşil (18 dosya, 29 test).

## 6. Sürüm notu metni

Gider kaleminde kaldırılan kutu artık kaydediliyor. Bugüne kadar faturasız, kısıtlı, tevkifatlı ya da kapsamlı bir kalemde kutuyu kaldırıp kaydetmek işlemiyordu: kayıt eski işareti koruyordu. Güncellemeden sonra yanlış işaret taşıyan kalem **açılıp kaydedilerek** düzeltilir (otomatik düzeltme yoktur, çünkü veriden bu işaretin kullanıcının kararı mı kusurun kalıntısı mı olduğu anlaşılmaz).

Dikkat edilecek dört nokta:

1. Bugüne kadar faturasız görünen kalemlerin KDV'si dönemin **indirilecek KDV toplamına girmemiştir**; düzeltilen kalemler o aydan sonra toplamda görünür.
2. Tamamı ödenmiş bir kalem düzeltilince KDV kadar yeni bir borç doğar: taksitli kalemde ödenmiş taksitler korunur ve KDV tutarında yeni bir taksit eklenir, satırsız kalemde kalan açılır. Kalem "Kısmen ödendi" olur ve ödeme hatırlatıcısında görünür.
3. Faturasız ve tevkifatlı işaretini birlikte taşıyan eski kayıt, iki kutudan biri kaldırılana kadar kaydedilemez (hata tevkifat kutusunun yanında yazar).
4. Türü kutusu olmayan bir davranışa (kira, personel, SGK) çevrilmiş kalemlerde kalan işaret kalıntısı ilk kayıtta düşer; kira ve SGK kalemlerinde eski atama verisi de düşer (kova hesabında etkisizdi).
