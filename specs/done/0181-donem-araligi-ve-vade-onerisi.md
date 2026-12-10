# 0181 — Geçici dönem aralığı çeyreklik olur, vadeler önerilir

| | |
|---|---|
| **Durum** | Tamamlandı: commit `8d67a773`; plan `specs/done/0181-uygulama-plani.md`; kanıt `0181-piksel-raporu.json`, taban `0181-taban-piksel-raporu.json` |
| **Revizyon** | 2 (2026-12-10 QA turu) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-10: 19 bulgu (3 Bloklayıcı / 8 Önemli / 8 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (hatırlatıcının öneriden etkilenmediği, taksit çıktısının eski kıyasları kırmadığı, tür yokken önerinin ekranda ölçülebildiği) |
| **Etkilenen alanlar** | `src/lib/karVergi.js` (`geciciDonemOnerisi`, `GECICI_DONEM_ADLARI`, `taksitDagit`, yeni vade ve taksit sayısı önerisi, not metni), `src/components/karvergi/KarVergi.jsx` (dönem formu), `src/components/karvergi/VergiBlogu.jsx` (taksit tablosu, yer tutucu, not), `tests/fixtures/0181-ayikla.js` (yeni; altı eski altının ayıklaması), 0175 ve 0177'nin testleri (ters çevrilen kriterler), `scripts/evidence/0009-sayfa.jsx` ve `docs/evidence/kanit-eslemesi.json` (beş ekran) |
| **Bağımlı spec'ler** | 0175 (geçici vergi dönemi), 0167 (Kâr ve Vergi, taksit planı), 0166 (şirket türü ve vergi rejimi) |
| **Mevzuat dayanağı** | GİB Beyanname Verme ve Ödeme Süreleri; Gelir Vergisi Kanunu 117. madde (7338 ile değişik); Kurumlar Vergisi Kanunu (beyan ve ödeme süresi) |

---

## Intent

Takım Yöneticisi'nin üç isteği, üçü de Kâr ve Vergi'nin dönem ve taksit tarafında.

Birincisi dönem aralığı. Spec 0175, geçici dönem seçilince aralığı **kümülatif** öneriyordu: 1. dönem Ocak-Mart, 2. dönem Ocak-Haziran, 3. dönem Ocak-Eylül, 4. dönem Ocak-Aralık. Gerekçesi 217 seri no'lu tebliğin "beyan edilecek kazancın hesaplanmasında 3, 6, 9 ve 12 aylık mali tablolar esas alınacaktır" ifadesiydi. Kullanıcı bunu ekranda gördüğünde yanlış buldu: dönemlerin hepsi Ocak'ta başlıyor, oysa 2. dönem Nisan'da başlamalı. İstek, önerinin **çeyreklik** olması.

İkincisi ve üçüncüsü vade. Geçici vergi dörder dönemde, her dönemi izleyen ikinci ayın 17'sinde ödeniyor; yıllık gelir vergisi ise Mart ve Temmuz aylarının son gününde iki eşit taksitte. Bu tarihler bellidir, ama uygulama bugün her vadeyi boş bırakıyor ve kullanıcı dört dönemde dört kez elle yazıyor. İstek, vadelerin **önerilmesi**, ama kullanıcının değiştirebilmesi.

Takım Yöneticisi ayrıca şunu söyledi: bir iki günlük sapma önemli değil. Bu, önerinin resmî takvimle birebir tutma zorunluluğunu kaldırıyor ve ekrana bir not düşmeyi gerektiriyor.

**QA turunda işin ağırlık merkezi takvimden mekanizmaya kaydı (2026-12-10).** Üç takvim kuralı tartışmasız ve birincil kaynaktan doğrulanmış; cevapsız kalan, önerinin **nereye** yazıldığıydı. Taksit planının formu yoktur: ekran her tuş vuruşunda doğrudan kayda yazıyor, yani R8'in "yazılır" ifadesinin bir tetikleyicisi yok (R8/2). Taksit sayısı önerisi `taksitDagit`'in bugünkü imzasına sığmıyor (C2/2) ve boş sayıyı 2'ye çıkarmak elle tutar girilmiş eski kayıtta sessizce sıfır tutarlı bir ikinci taksit doğuruyor (R10a/2). Üçüncü ağır bulgu kıyas tarafında: altı eski altın dosyası `taksit` nesnesini bütün olarak karşılaştırıyor ve bu iş onu değiştiriyor (C8). Bir iddia da ters çıktı: öneri türetildiğinde kapanışta donuyor, yani hatırlatıcı onu görüyor (R16/2, X5 yeniden yazıldı).

---

## Requirements

### A. Geçici dönem aralığı çeyreklik önerilir

- **R1.** Geçici vergi dönemi seçilince önerilen aralık **o çeyreğin kendisidir**: 1. dönem Ocak-Mart, 2. dönem Nisan-Haziran, 3. dönem Temmuz-Eylül, 4. dönem Ekim-Aralık.
- **R1/2.** Açılır listedeki dört adın parantezi de çeyreklik aralığı yazar: "1. dönem (Ocak-Mart)", "2. dönem (Nisan-Haziran)", "3. dönem (Temmuz-Eylül)", "4. dönem (Ekim-Aralık)". Ölçüm: ad listesi bugün kümülatif aralığı yazıyor ve 0175 R15 onu bilerek öyle sabitlemiş; adlar bırakılırsa kullanıcı "2. dönem (Ocak-Haziran)" seçip formun Nisan-Haziran dolmasını görür, yani bugün şikâyet ettiği belirsizlik ekranda kalır. Liste tek satırda durmaya devam eder (C9'un taraması onu satır olarak ayıklıyor).
- **R2.** Öneri bağlayıcı değildir; kullanıcı ayları değiştirebilir ve kümülatif aralık da girebilir.
- **R3.** Çeyreğe uymayan aralık bugünkü gibi engellenmez, uyarıyla bildirilir.
- **R3/2.** Uyarı bugünkü gibi yalnız **bitiş ayına** bakar; çeyreğin ortasında başlayan bir aralık (ör. Şubat-Haziran) sessiz geçer. Bu bilinen sınır bilinçlidir: başlangıcı da denetlemek R2'nin serbest bıraktığı kümülatif girişi uyarıya boğar.
- **R4.** Yıllık dönemin aralık önerisi değişmez.
- **R5.** Mahsup kuralı değişmez: önceki dönemin aralığı bu dönemin içinde kalıyorsa vergisi düşülür, kalmıyorsa düşülmez. Çeyreklik aralıkta mahsup kendiliğinden devre dışı kalır ve bu doğrudur, çünkü o matrah önceki çeyreği içermez.

### B. Geçici dönem vadeleri önerilir

- **R6.** Geçici vergi döneminde taksit vadesi önerilir: dönemin bitiş ayını izleyen ikinci ayın **17'si**.
- **R6/2.** Önerinin girdisi **dönemin bitiş ayıdır**, dönem numarası değil. Ölçüm: numara kayda yazılmıyor (0175 R14/2), yalnız form içi bir kolaylıktır; kaydedilmiş bir dönemde numara yoktur ve öneri numaraya bakarsa hiç çalışmaz. Aşağıdaki kriterler numarayı yalnız örnek olarak anar.
- **R6/3.** Geçici dönemin vade önerisi **rejimden bağımsızdır**: kurumda da şahısta da aynı gündür. Ölçüm: kodda geçici vergi tarafında rejim ayrımı yok ve GİB'in süreler belgesi geçici vergi beyannamesini mükellef türüne göre ayırmıyor; ayrışan yalnız yıllık dönemdir.
- **R7.** Dördüncü dönemin vadesi izleyen yılın Şubat ayının 17'sidir.
- **R7/2.** R7 ayrı bir kural değil, R6'nın Aralık'a uygulanmış hâlidir (Aralık artı iki ay). Kaynak tektir ve yıl taşması ay aritmetiğinin kendisinden gelir; ikinci bir dal yazılmaz.
- **R8.** Öneri yalnız vadesi boş olan taksite yazılır; kullanıcının girdiği vade ezilmez.
- **R8/2.** Öneri **okuma anında türetilir, kayda yazılmaz**: `taksitDagit` vadeyi `plan.vadeler[i]` boşken önerilen günden alır, ekran da dolu değeri yoksa öneriyi gösterir. Ölçüm: taksit planının formu ve kaydet düğmesi yok, ekran her tuş vuruşunda doğrudan kayda yazıyor, yani "yazma" için bir tetikleyici bulunmuyor; kayda yazan bir mekanizma yalnız taksit kutusunu açan kullanıcıda çalışır, üstelik dokunulmamış her döneme vade damgalar. Türetme C3'ü kendiliğinden sağlar, çünkü dolu alan okunmaz bile.
- **R9.** Taksit sayısı birden çoksa yalnız ilk taksidin vadesi önerilir; ötekileri kullanıcı girer.
- **R9/2.** Öneri **konumsaldır**: i. taksit önerilen vade listesinin i. elemanını alır, liste bitince öneri yoktur. Geçicide liste tek elemanlıdır (R9), yıllık şahısta iki elemanlıdır (R11). Böylece kullanıcı sayıyı 3 yaparsa üçüncü taksidin vadesi boş kalır, 1 yaparsa yalnız ilk vade önerilir ve R13 ile çelişen bir "yeniden kurma" olayı hiç doğmaz.

### C. Yıllık dönem taksitleri ve vadeleri önerilir

- **R10.** Yıllık dönemde öneri **şirket türüne göre** değişir; tür Firma Kimliği'nden okunur (spec 0166).
- **R10/2.** Tür, **vergiyi hesaplayan kimliğin** türüdür, yani dönemin bitiş ayının günündeki tür. Dönem içinde tür değişmişse (`donemKimligi`'nin `ikiKimlik` işareti) öneri de bitiş ayını izler. Ölçüm: oran ve rejim bugün aynı kimlikten okunuyor; öneriyi başka bir güne bağlamak ekranda açıklanamayan bir çelişki doğurur (kurum oranıyla hesaplanmış bir dönem şahıs vadesi önerir).
- **R10a.** Şahıs rejiminde taksit sayısı **2** olarak önerilir.
- **R10a/2.** Sayı önerisi yalnız **taksit tutarları boşken** uygulanır; kullanıcı tutar girmişse sayı bugünkü gibi kalır. Ölçüm: `taksitDagit` tutarlardan biri doluysa "elle" dalına giriyor ve okunamayan ikinci tutarı sıfır sayıyor; toplam tuttuğu için hata da vermiyor, yani tek taksitine tutar yazmış bir yıllık şahıs dönemi güncellemeden sonra sessizce 0,00 TL'lik ikinci bir taksit kazanır ve o taksit hatırlatıcıda da görünür. Bu, C3'ün tutar tarafıdır.
- **R11.** Şahıs rejiminde birinci taksidin vadesi izleyen yılın **Mart ayının son günü**, ikinci taksidin vadesi izleyen yılın **Temmuz ayının son günü** olarak önerilir.
- **R11/2.** Yıllık vadelerin tek aritmetiği **dönemin bitiş ayıdır**: şahısta bitiş ayına üç ve yedi ay eklenen ayların son günü, kurumda dört ay eklenen ayın son günü. Takvim yılı hesap döneminde bu Mart, Temmuz ve Nisan'a denk gelir, yani R11 ile R11a'nın "izleyen yıl" ifadeleri tek yoldan doğar. Ölçüm: bugünkü doğrulama takvim yılından kısa bir yıllık dönemi (ör. Ocak-Haziran) engellemiyor ve orada iki ifade farklı sonuç verir; ay ekleme ile ay sonu yardımcıları (`gider.ayEkleGun`, `firmaKimligi.donemSonuGunu`) motorda zaten içe alınmış, yeni tarih aritmetiği yazılmaz.
- **R11a.** Kurum rejiminde (Ltd, A.Ş.) taksit sayısı **1** önerilir ve vadesi hesap döneminin kapandığı ayı izleyen **dördüncü ayın son günüdür**; takvim yılı hesap döneminde bu, izleyen yılın **Nisan ayının son günü** olur.
- **R11b.** Şirket türü girilmemişse taksit ve vade önerisi yapılmaz; kullanıcı elle girer.
- **R11b/2.** Bu kuralın ekran tarafı ölçülemez: tür yokken motor erken dönüyor ve taksit tablosu **hiç çizilmiyor** (ekran uyarı şeridine düşüyor). Kriteri motor düzeyinde ölçün; ekran tarafının iddiası "tablo çizilmez"dir.
- **R12.** Taksit sayısı ve vadeler bağlayıcı değildir; kullanıcı değiştirebilir.
- **R13.** Kullanıcı taksit sayısını değiştirirse vade önerileri yeniden kurulmaz; girilmiş vadeler korunur.
- **R13/2.** R8/2'nin türetme modelinde "kurma" diye bir olay yoktur: sayı değişince girilmiş vadeler kayıtta durduğu yerde kalır, boş kalan konumlar R9/2'nin listesine göre öneri alır ya da almaz. Kuralın güvencesi mekanizmanın kendisidir, ayrı bir koruma yazılmaz.

### D. Önerinin sınırı yazılı olur

- **R14.** Taksit tablosunun yanında, önerilen vadelerin resmî takvime göre hesaplandığı ve **hafta sonu ile resmî tatil kaydırmasının uygulanmadığı** yazılır; bir iki günlük sapma olabileceği belirtilir.
- **R14/2.** Not yazma iznine bağlanmaz, tabloyla birlikte **salt okunur kullanıcıya da** çizilir. Ölçüm: izni olmayan kullanıcı vade hücresinde girdi kutusu değil düz tarih görüyor, yani türetilen öneri ona girilmiş bir vade gibi görünür; aynı tabloyu gören iki kullanıcı aynı cümleyi okumalı.
- **R15.** Not yalnız vade önerisi olan dönem türlerinde gösterilir.
- **R15/2.** Notun metni ve görünürlüğü **motordan** gelir (öneri varken dolu, yoksa boş bir alan); ekran onu koşulsuz çizer ve dönem türü karşılaştırması yazmaz. Ölçüm: iki var olan tarama bunu zorunlu kılıyor; biri `VergiBlogu.jsx`'te `DONEM_TURU` kullanımını, öteki `"gecici"` ile `"yillik"` dizelerini motor dosyası dışında yasaklıyor.
- **R16.** Kapanmış dönemin donmuş taksit planı ve vadeleri değişmez; öneri yalnız açık dönemde çalışır.
- **R16/2.** Ama **kapanış anında** öneri donmuş plana girer: kapanış görüntüsü taksitlerin vadesini canlı hesaptan kopyalıyor, yani kullanıcı taksit kutusuna hiç dokunmadan kapatırsa donan vade öneridir ve ödeme hatırlatıcısı onu görür. Bu bilinçli bir kazançtır (bugün vadesiz taksit hatırlatıcıya hiç girmiyor), hatırlatıcı motoru değişmez ve sürüm notunda yazılır.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Öneri hesaba girmez:** vade bir hatırlatmadır, vergi tutarını etkilemez. Bu yüzden takvim kuralı (17'si, ay sonu) koda yazılabilir; 0167'nin "oran koda yazılmaz" ilkesi hesaba giren değerler içindir ve vade onlardan değildir. Mevzuat değişirse öneri yanlış olur ama kullanıcı düzeltir ve hiçbir rakam bozulmaz.
- **C2.** **Tek öneri yolu:** dönem aralığı ve vade önerileri tek bir saf fonksiyondan gelir; ekranlar tarih aritmetiği yazmaz (tarama).
- **C2/2.** `taksitDagit` üçüncü bir seçenek nesnesi alır (dönem türü, rejim, bitiş ayı); önerilen taksit sayısı ve vade listesi aynı saf fonksiyondan gelir. Seçenek verilmeyen çağrı spec öncesi davranışı korur. Ekrandaki "Taksit sayısı" kutusunun yer tutucusu da önerilen sayıyı yazar, sabit "1" kalmaz. Ölçüm: bugünkü imza iki parametreli ve rejimi, türü, bitiş ayını bilmiyor; tek çağıranı `donemHesabi`. Yer tutucu düzeltilmezse kutuda "1" yazarken tabloda iki satır durur.
- **C3.** **Öneri ezmez:** doldurulmuş bir alan hiçbir koşulda öneriyle değiştirilmez (R8, R13).
- **C4.** **Mahsup motoru değişmez:** 0175'in kapsam ölçütü aynen kalır; bu spec yalnız önerilen aralığı değiştirir.
- **C5.** Kapanmış dönemlerin donmuş görüntüsüne dokunulmaz.
- **C6.** Yeni veri alanı, yeni izin ve yeni sunucu kuralı yoktur.
- **C7.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C8.** **Eski kıyas altınları yenilenmez, ayıklanır:** altı altın dosyası (0175'in iki, 0177'nin iki, 0178'in iki altını) dönem hesabının çıktısını bütün olarak karşılaştırıyor ve içlerinde taksit nesnesi vadesiz tek satırla duruyor. Bu işin bilinçli değişikliği (vade ve şahıs yıllıkta taksit sayısı) `tests/fixtures/0181-ayikla.js` ile iki taraftan düşülür; altınlar yeniden üretilmez. Emsal 0175, 0177 ve 0178'in kendi ayıklamalarıdır.
- **C9.** **Ters çevrilen kriterler yazılı olur:** bu iş 0175'in dört kararını tersine çeviriyor ve iki test dosyasını değiştiriyor; liste Context'te durur ve test yorumlarına "spec 0181 ile" notu düşülür. Ad listesi (R1/2) tek satırda kalır, çünkü 0084'ün desen taraması onu satır olarak ayıklıyor ve o tarama çeyrek aritmetiğinin bir desenini de yasaklıyor.

### KAPSAM DIŞI

- **X1.** Takvim yılından farklı (özel) hesap dönemi — *neden:* kurumda süre "hesap döneminin kapandığı ayı izleyen dördüncü ay" diye tanımlı ve özel hesap döneminde bu ay kayar; firma takvim yılı kullanıyor, öneri ona göre kurulur ve kullanıcı gerekirse değiştirir.
- **X1a.** Küresel Asgari Tamamlayıcı Kurumlar Vergisi — *neden:* çok uluslu grupları ilgilendiren ayrı bir vergidir ve beyan süresi de ayrıdır (hesap dönemini izleyen on beşinci ay); bu spec onu kapsamaz.
- **X2.** Hafta sonu ve resmî tatil kaydırması — *neden:* Takım Yöneticisi bir iki günlük sapmayı kabul etti (2026-12-10); tatil takvimi yıldan yıla değişir ve uygulamanın tatil listesi tutması ayrı bir iştir. Sınır R14 ile ekranda yazılı.
- **X3.** Beyan tarihinin ayrıca gösterilmesi — *neden:* beyan ve ödeme aynı gün bitiyor; uygulama beyanname üretmiyor.
- **X4.** Geçici vergi dönemlerinin kümülatif hesaplanması zorunlu kılınması — *neden:* R2 ile kullanıcı kümülatif aralık girmekte serbest; aşağıdaki bilinen sınır bunun ne zaman gerektiğini söylüyor.
- **X5.** Ödeme hatırlatıcısı motorunun değişmesi — *neden:* hatırlatıcı 0167'de kapanmış dönemlerin donmuş taksitlerini okuyor ve bu iş onu dokunmadan bırakıyor. **QA turunda düzeltildi (2026-12-10):** spec önce "öneri açık dönemde çalışır ve ikisi karışmaz" diyordu, ama kapanış görüntüsü vadeyi canlı hesaptan kopyaladığı için öneri kapanışta donar ve hatırlatıcıya girer (R16/2). Değişmeyen hatırlatıcının kendisidir, değişen donan verinin kaynağıdır.
- **X6.** Vade gününün ayardan girilmesi — *neden:* C1; vade hesaba girmediği ve kullanıcı değiştirebildiği için ayar alanı açmak yılda dört kez vade yazmaktan ağır olur.

---

## Context

**Bugünkü öneri kümülatif.** `karVergi.js:470`:

```js
export const geciciDonemOnerisi = (yil, no) => {
  …
  return { baslangicAy: `${y}-01`, bitisAy: `${y}-${String(n * 3).padStart(2, "0")}` };
};
```

Başlangıç ayı koşulsuz Ocak. Kullanıcının gördüğü bu: 2. dönem seçildiğinde form Ocak-Haziran doluyor.

**Kümülatif ile çeyreklik arasındaki fark ölçülebilir ve çoğu zaman sıfır.** Geçici vergide şahıs için tek oran uygulandığı (0175, 0177) için iki yöntem cebirsel olarak eşitlenir:

```
Kümülatif:  (Q1+Q2) × o − Q1 × o  =  Q2 × o
Çeyreklik:                           Q2 × o
```

Fark yalnız üç durumda doğar ve bu bilinen sınır spec'in kabul ettiği bedeldir:

1. **Bir çeyrek zararla kapanırsa.** Q1 zarar, Q2 kâr: kümülatif aralıkta zarar Q2'nin matrahından düşer, çeyreklik aralıkta düşmez ve o dönem için fazla vergi hesaplanır. Kullanıcı bu durumda aralığı elle kümülatife çevirebilir (R2).
2. **Yıl içinde biriken düzeltmeler.** KKEG, istisna, indirim ve geçmiş yıl zararı yılın tamamına ait tutarlardır; çeyreklik aralıkta kullanıcı onları çeyreğe düşen payıyla girmek zorunda kalır.
3. **Resmî beyannameyle karşılaştırma.** Geçici vergi beyannamesi kümülatiftir; uygulamanın çeyreklik tablosu "bu çeyrekte ne kadar vergi doğdu" sorusunu cevaplar, beyanname "bu döneme kadar toplam ne ödenecek" sorusunu. İki rakam normal bir yılda aynıdır, zararlı bir çeyrekten sonra ayrışır.

Takım Yöneticisi çeyreklik gösterimi bilerek seçti (2026-12-10): ekranda okunaklı olan, her dönemin kendi çeyreğini göstermesi.

**Mahsup kendiliğinden doğru kalır.** 0175'in kapsam ölçütü şuydu: önceki dönemin aralığı bu dönemin aralığının içinde kalıyorsa vergisi düşülür. Çeyreklik aralıkta (Nisan-Haziran) 1. dönem (Ocak-Mart) içinde kalmaz, yani mahsup yapılmaz; bu doğrudur, çünkü o matrah zaten Ocak-Mart kârını içermiyor. Kullanıcı kümülatif girerse mahsup kendiliğinden devreye girer. Tek ölçüt iki giriş biçimini de yönetiyor, bu yüzden C4 motoru dokunulmaz tutuyor.

**Vade bugün hep boş.** `taksitDagit` her taksidin vadesini `plan.vadeler[i]` dizisinden okuyor ve o dizi kullanıcı yazmadıkça boş. Spec 0175 vade önerisini bilinçli olarak kapsam dışı bırakmıştı (X1); gerekçesi beyan gününün bir mevzuat parametresi olması ve koda yazmanın 0167'nin ilkesine ters düşmesiydi. **Bu gerekçe bu spec'te yeniden değerlendirildi ve geçersiz bulundu:** o ilke hesaba giren değerler içindir. Oran yanlışsa vergi yanlış hesaplanır; vade yanlışsa yalnız bir hatırlatma yanlış olur ve kullanıcı onu görüp düzeltir. Üstelik öneri hiçbir doldurulmuş alanı ezmiyor (R8).

**Doğrulanan takvim.** GİB'in "Beyanname Verme ve Ödeme Süreleri" belgesi geçici vergi beyannamesini şöyle veriyor: *"3 Aylık dönemi izleyen 2 nci ayın 17 nci günü saat 23.59'a kadar verilir"*, dönemler 17 Mayıs, 17 Ağustos, 17 Kasım ve (7566 sayılı Kanun'la 2025'ten itibaren) 17 Şubat. Yıllık gelir vergisi için Gelir Vergisi Kanunu'nun 117. maddesi (7338 sayılı Kanun'la değişik) Mart ve Temmuz aylarında iki eşit taksit öngörüyor; GİB'in 2025 takvim yılı duyurusunda beyan dönemi 1-31 Mart 2026, ikinci taksit son günü 31 Temmuz 2026 olarak geçiyor.

**Kurum takvimi birincil kaynaktan alındı ve bir tuzağı var.** GİB'in süreler belgesinde "Kurumlar Vergisi Beyannamesi" başlığı **üç kez** geçiyor. Asıl olan birincisi: *"Hesap döneminin kapandığı ayı izleyen 4 üncü ayın birinci gününden son günü saat 23.59'a kadar verilir … Beyanname verme süresi içinde ödenir."* Yani takvim yılı hesap döneminde beyan 1-30 Nisan, ödeme aynı süre içinde ve **tek taksit**; GİB'in 2026 duyurusu da son günü 30 Nisan olarak veriyor. Öteki iki satır **Küresel Asgari Tamamlayıcı Kurumlar Vergisi**'ne ait (hesap dönemini izleyen on ikinci ve on beşinci ay) ve bambaşka bir vergidir; belgeyi okurken bu üç satır kolayca karışır, X1a onu kapsam dışı bırakıyor.

**Gelir vergisinin taksitleri de aynı belgeden doğrulandı:** *"İzleyen yılın Mart ayı başından itibaren Mart ayının son günü saat 23.59'a kadar verilir. 1. Taksit Mart ayı sonuna kadar, 2. Taksit Temmuz ayı sonuna kadar ödenir."* Kanun dayanağı Gelir Vergisi Kanunu'nun 117. maddesi (7338 sayılı Kanun'la değişik).

**Geçici vergi iki rejimde de aynı.** GİB'in süreler belgesi geçici vergi beyannamesini mükellef türüne göre ayırmıyor: üçer aylık dönemi izleyen ikinci ayın 17'si. Bu yüzden B bölümünün kuralları rejimden bağımsızdır ve Ltd'ye geçişte değişmez; değişen yalnız yıllık dönemin taksit sayısı ve vadesidir.

**Tatil kaydırması yapılmıyor.** Resmî süre hafta sonuna ya da tatile denk gelirse ilk iş gününe kayar (2026'da 17 Mayıs pazara denk geldiği için süre 18 Mayıs'a kaymıştı). Uygulamanın tatil takvimi tutması ayrı bir iş; Takım Yöneticisi bir iki günlük sapmayı kabul ettiği için öneri ham tarihi yazar ve R14 bunu ekranda söyler.

### QA turunda ölçülenler (2026-12-10)

Bütün ölçümler `40db96d1` (v3.67.0) üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `geciciDonemOnerisi` | `karVergi.js:470`, başlangıç ayı koşulsuz Ocak; spec'in iddiası doğru |
| B | `GECICI_DONEM_ADLARI` | Kümülatif adları taşıyor ve tek satırda duruyor; 0175 R15 onu böyle sabitlemiş (R1/2, C9) |
| C | Taksit planının formu | Yok: ekran her tuş vuruşunda doğrudan kayda yazıyor, kaydet düğmesi ve açılış olayı bulunmuyor (R8/2) |
| D | `taksitDagit` imzası | İki parametre; rejimi, dönem türünü ve bitiş ayını bilmiyor, tek çağıranı `donemHesabi` (C2/2) |
| E | Boş taksit sayısı | 1 sayılıyor; ekrandaki kutunun yer tutucusu sabit "1" (C2/2) |
| F | Elle tutarlı planda sayı artışı | Okunamayan ikinci tutar sıfır sayılıyor, toplam tuttuğu için hata doğmuyor: sessizce 0,00 TL'lik taksit (R10a/2) |
| G | Eski kıyas altınları | Altı dosyada taksit nesnesi vadesiz tek satırla duruyor ve bütün olarak karşılaştırılıyor (C8) |
| H | Kapanış görüntüsü | Taksitlerin vadesini canlı hesaptan donduruyor; hatırlatıcı vadesiz taksidi atlıyor (R16/2, X5) |
| I | Şirket türü yokken | Motor erken dönüyor, taksit yok; ekran uyarı şeridine düşüyor ve tabloyu hiç çizmiyor (R11b/2) |
| J | İki var olan tarama | Biri ekranda `DONEM_TURU` kullanımını, öteki dönem türü dizelerini motor dışında yasaklıyor (R15/2) |
| K | 0084'ün desen taraması | Bir çeyrek aritmetiği desenini motorda yasaklıyor ve ad listesini satır olarak ayıklıyor (C9) |
| L | Tarih yardımcıları | Ay ekleme ve ay sonu yardımcıları motorda zaten içe alınmış, yeni aritmetik gerekmiyor (R11/2) |
| M | Dönem numarası | Kayda yazılmıyor; kaydedilmiş dönemde numara yok (R6/2) |
| N | Dönem kimliği | Tür bitiş ayının gününden okunuyor ve iki kimlikli dönem işaretleniyor (R10/2) |
| O | Salt okunur kullanıcı | Vade hücresinde girdi kutusu değil düz tarih görüyor (R14/2) |
| P | Çeyrek uyarısı | Yalnız bitiş ayına bakıyor, başlangıcı denetlemiyor (R3/2) |
| Q | Kanıt fikstürleri | İki dönem fikstüründe vade ve sayı zaten dolu; değişen ekranlar üç form ve iki taksit ekranı (AC-50) |
| R | Geçici vergide rejim | Kodda ayrım yok; kurum fikstürünün vadesi boş (R6/3) |

### Ters çevrilen kriterler (spec 0181 ile)

| Kaynak | Eski karar | Yeni karar |
|---|---|---|
| 0175 R15 | Önerilen aralık kümülatiftir; ad listesi kümülatif aralığı yazar | Aralık ve adlar çeyrekliktir (R1, R1/2) |
| 0175 AC-25 | Dönem seçilince aralık kümülatif olarak dolar | Çeyreklik dolar (AC-2) |
| 0175 X1 | Taksit vadesinin önerilmesi kapsam dışıdır | Vade önerilir; gerekçe C1'de yeniden değerlendirildi |
| 0175 Context | "Kümülatif aralık" yorumu motorun önerisinin üstünde | Çeyreklik aralık yorumu |

Test tarafında `tests/gecici-vergi-0175.test.js`'in ad listesi ile öneri iddiaları ve `tests/ui/gecici-vergi-0175.test.jsx`'in açılır liste iddiası düşer; üçü de "spec 0181 ile" notuyla güncellenir.

### QA turunda verilen kararlar (2026-12-10)

**Bloklayıcı**

1. **Öneri okuma anında türetilir, kayda yazılmaz** (R8/2, R13/2, AC-35, AC-36) — *neden:* taksit planının formu ve kaydet düğmesi olmadığı için "yazma" mekanizmasının tetikleyicisi yok; türetme dokunulmamış dönemi de kapsar ve veriyi kirletmez.
2. **`taksitDagit` seçenek nesnesi alır, yer tutucu önerilen sayıyı yazar** (C2/2, AC-46, AC-47) — *neden:* bugünkü imza rejimi ve türü bilmiyor, yani taksit sayısı önerisi tek öneri yolundan (C2) geçemez.
3. **Altı eski altın ayıklanır, yenilenmez** (C8, AC-29, AC-48, Definition of Done) — *neden:* altınlar dönem hesabını bütün olarak karşılaştırıyor ve taksit çıktısı bilinçli değişiyor; yenilemek spec öncesi davranışın kanıtını yok eder.

**Önemli**

4. **Açılır listenin adları da çeyreklik olur** (R1/2, AC-32) — *neden:* kullanıcının şikâyeti "Ocak'ta başlıyor gibi görünüyor"du; adlar bırakılırsa şikâyetin yarısı ekranda kalır.
5. **Ters çevrilen 0175 kararları yazılı olur** (C9, Context) — *neden:* bu depoda bir kriteri ters çevirmek yazılı karar gerektirir, yoksa iki spec birbirine zıt iddia taşır.
6. **Öneri bitiş ayından türer, dönem numarasından değil** (R6/2, AC-33) — *neden:* numara kayda yazılmıyor; numaraya bakan öneri kaydedilmiş dönemde hiç çalışmaz.
7. **X5 yeniden yazıldı: hatırlatıcı öneriyi görür** (R16/2, X5, AC-37, Definition of Done) — *neden:* kapanış vadeyi canlı hesaptan donduruyor, yani iddia kodla çelişiyordu; kullanıcı bunu sürpriz olarak yaşamasın.
8. **Notun metni ve görünürlüğü motordan gelir** (R15/2, AC-45) — *neden:* iki var olan tarama ekranda dönem türü karşılaştırmasını yasaklıyor.
9. **Taksit sayısı önerisi elle tutar varken uygulanmaz** (R10a/2, AC-38) — *neden:* bugünkü hesap okunamayan tutarı sıfır sayıp hata vermiyor, yani eski kayıt sessizce sıfır tutarlı bir taksit kazanır.
10. **Yıllık vadeler tek aritmetikten, bitiş ayından** (R11/2, AC-41) — *neden:* takvim yılından kısa bir yıllık dönem kaydedilebiliyor ve orada "izleyen yıl" ile "bitişi izleyen ay" farklı sonuç verir.
11. **Öneri listesi konumsaldır** (R9/2, AC-39, AC-40) — *neden:* sayı önerilenden farklıyken hangi taksidin vade alacağı yazılı değildi; konumsal kural R9 ile R11'i tek kuralda birleştirir.

**Küçük**

12. **Not salt okunur kullanıcıya da çizilir** (R14/2, AC-44) — *neden:* izni olmayan kullanıcı öneriyi girilmiş vade gibi görüyor.
13. **Çeyrek uyarısının sınırı yazıldı** (R3/2, AC-51) — *neden:* başlangıcı denetlemek kümülatif girişi uyarıya boğar, ama sınır yazılı olmalı.
14. **Geçici vade önerisi rejimden bağımsızdır** (R6/3, AC-34) — *neden:* iki rejimin ayrıştığı tek yer yıllık; test sabitlemezse ileride yanlışlıkla ayrışır.
15. **Ad listesi tek satırda kalır, çeyrek aritmetiği numaradan yazılır** (C9, AC-49) — *neden:* 0084'ün taraması ad satırını ayıklıyor ve bir çeyrek deseni yasaklıyor.
16. **R7 kural değil, R6'nın örneğidir** (R7/2) — *neden:* iki kural iki uygulama yolu davet eder.
17. **Tür dönem içinde değişmişse bitiş ayı izlenir** (R10/2, AC-42) — *neden:* oranı ve vadeyi aynı kimlik yönetmeli.
18. **R11b'nin ekran iddiası "tablo çizilmez"dir** (R11b/2, AC-43) — *neden:* kriter yanlış yerde aranırsa testi yazılamaz.
19. **Kanıt ekranları adıyla sayıldı** (AC-50, Definition of Done) — *neden:* kanıt eşlemesi tam küme eşitliğiyle denetleniyor, hangi kaydın değiştiği önceden bilinmeli.

### QA turu karar kaydı (2026-12-10)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Öneri türetilir | R8/2, R13/2, AC-35, AC-36 |
| 2 | Bloklayıcı | `taksitDagit` seçeneği | C2/2, AC-46, AC-47 |
| 3 | Bloklayıcı | Altı altın ayıklanır | C8, AC-29, AC-48, DoD |
| 4 | Önemli | Çeyreklik adlar | R1/2, AC-32 |
| 5 | Önemli | Ters çevrilen kararlar | C9, Context |
| 6 | Önemli | Bitiş ayı kaynağı | R6/2, AC-33 |
| 7 | Önemli | X5 yeniden yazıldı | R16/2, X5, AC-37, DoD |
| 8 | Önemli | Not motordan | R15/2, AC-45 |
| 9 | Önemli | Elle tutar korunur | R10a/2, AC-38 |
| 10 | Önemli | Yıllık vade aritmetiği | R11/2, AC-41 |
| 11 | Önemli | Konumsal öneri | R9/2, AC-39, AC-40 |
| 12 | Küçük | Not salt okunurda | R14/2, AC-44 |
| 13 | Küçük | Uyarının sınırı | R3/2, AC-51 |
| 14 | Küçük | Rejimden bağımsız vade | R6/3, AC-34 |
| 15 | Küçük | Tek satır ve desen | C9, AC-49 |
| 16 | Küçük | R7'nin kaynağı | R7/2 |
| 17 | Küçük | İki kimlikli dönem | R10/2, AC-42 |
| 18 | Küçük | R11b'nin ekran iddiası | R11b/2, AC-43 |
| 19 | Küçük | Kanıt ekranları | AC-50, DoD |

### Plan turunda verilen kararlar (2026-12-10, Takım Yöneticisi onayı)

20. **`ayEkleGun` var olan `./gider` içe almasına eklenir** (R11/2) — *neden:* QA ölçümü L'nin "motorda zaten içe alınmış" iddiası yalnız `donemSonuGunu` için doğruydu; aynı modülden bir ad daha almak yeni bağımlılık ve yeni aritmetik doğurmaz.
21. **Vade kutusu dolu değeri, yoksa öneriyi gösterir; boşaltılan kutuya öneri geri gelir** (R8/2, AC-36) — *neden:* öneri okuma anında türetildiği için "boş vade" diye bir hâl kalmaz ve tarih kutusu yer tutucu taşımaz. Önerilen vadenin altında soluk "önerilen" ibaresi (`vade-onerisi`) öneriyi girilmiş vadeden ayırır.
22. **Geçici dönemin önerisi rejime bakmaz, yıllık dönemin önerisi rejim ister** (R6/3, R11b) — *neden:* şirket türü yokken motor taksit kurmadan döndüğü için iki kural ekranda çakışmaz; AC-25 ve AC-43 motor düzeyinde ölçülür.
23. **Değişen kanıt ekranları ölçümle belirlenir** (AC-50) — *neden:* not her açık dönemin taksit tablosuna girer ve kapanmış dönem fikstürleri çekim anında donduruluyor; hangi ekranın değiştiği önceden sayılamaz, rapordan okunur.
24. **R10a/2'nin "tutar girilmiş" ölçütü tutar dizisinin tamamıdır** — *neden:* sayı önerisi uygulanmadan önce kesilecek bir sayı yok; herhangi bir dolu tutar sayı önerisini kapatır ve boş sayı bugünkü gibi 1'dir.
25. **Not ve "önerilen" ibaresi yalnız açık dönemde** (R14, R16) — *neden:* kapanış görüntüsü taksitleri `id, sira, vade, tutarK` ile dondurur; donmuş vade sıradan bir vadedir, öneri yalnız açık dönemde çalışır.
26. **AC-29 kıyası taksit nesnesini toplam tutar, elle işareti ve hata metnine indirger** (C8) — *neden:* yıllık şahısta sayı önerisi tutarı iki taksite böler ama toplam aynı kalır; vergi, mahsup ve ödenecek tutar ayıklamasız karşılaştırılır.

### Uygulamada verilen kararlar (2026-12-10)

27. **Ayıklanan eski altın sekizdir, altı değil** (C8, AC-48) — *neden:* uygulamada 0170 ve 0171'in kıyasları da kırıldı; ikisi de yıllık şahıs dönem hesabını ve Kâr ve Vergi çıktısını (`karVergiRaporuHtml`) altında taşıyor. Sekizi de yenilenmedi; dönem hesabı `ayikla0181`, çıktının "Ödeme planı" tablosu `ayikla0181Html` ile iki taraftan düşülür.
28. **Kâr ve Vergi çıktısının ödeme planı tablosu açık dönemde öneriyi basar; not çıktıya girmez** — *neden:* çıktı aynı motorun taksitlerini okuyor; ikinci bir yol yazılmadı. Not ekranın bilgisidir, çıktıya eklenmesi istenirse ayrı iştir.
29. **Kanıtta değişen küme: notun eklendiği bütün açık dönem ekranları ve 0178'in kapanmış dönem ekranları** (AC-50) — *neden:* 0178 ekranlarının kapanış görüntüsü kanıt sayfasında çekim anında bugünkü kodla dondurulur, yani vadesi öneri olarak donar; bu R16/2'nin kendisidir. AC-28'in görsel kanıtı hazır donmuş görüntülü `karvergi-0167-donmus` ekranıdır (0 piksel). `karvergi-0175-ceyrek` de değişti: formun arkasındaki açık dönemin tablosu not satırıyla uzadı.

### Triyajda verilen kararlar (2026-12-10)

30. **Ödenecek vergi sıfırsa öneri yok; hatırlatıcı tutarı sıfır taksidi atlar** (R16/2, AC-37) — *neden:* zararla kapanan dönemde öneri vadesi kapanışta donuyor ve hatırlatıcı 0,00 TL'lik "vadesi geçmiş" taksit gösteriyordu. İki katman birlikte: `taksitDagit` `odenecekK > 0` değilse öneri uygulamaz, `vergiTaksitHatirlatmalari` `kalanK <= 0` olan her taksidi atlar (0178'den beri açık olan sıfır tutarlı taksit de).
31. **Sayı alanı boşken tutar yazılınca ekranın gördüğü önerilen sayı da kayda yazılır** (R10a/2) — *neden:* tutar yazılır yazılmaz sayı önerisi kapanıyor, iki satırlı tablo tek satıra inip yazılan tutar kayboluyordu. R10a/2'nin kuralı eski kayıt içindir; ekranda yeni girilen tutar satır çalmamalı. Yalnız önerilen sayı birden büyükken ve sayı alanı boşken yazılır.
32. **"önerilen" ibaresi satır akışından çıkar** (AC-36; 2026-12-11 kullanıcı bulgusu) — *neden:* ibare vade hücresini uzatıyor, satır ortaya hizalandığı için vade kutusu öteki hücrelerden 6,5 px yukarıda kalıyordu. İbare vade öğesinin altına mutlak konumlanır, yeri satırın bütün hücrelerine verilen eşit alt boşluktur; ölçüm `scripts/tests/yerlesim-0172.cjs` (Electron, iki ekran, 1280 ve 1024 px).

---

## Acceptance Criteria

**Dönem aralığı**

- **AC-1.** 1. dönem seçilince aralık Ocak-Mart gelir.
- **AC-2.** 2. dönem seçilince aralık Nisan-Haziran gelir.
- **AC-3.** 3. dönem seçilince aralık Temmuz-Eylül gelir.
- **AC-4.** 4. dönem seçilince aralık Ekim-Aralık gelir.
- **AC-5.** Yıl değişince öneri o yılın çeyreğini verir.
- **AC-6.** Kullanıcı ayları değiştirebilir.
- **AC-7.** Kümülatif aralık girilebilir ve kaydedilir.
- **AC-8.** Çeyreğe uymayan aralıkta bugünkü uyarı gösterilir ve kayıt engellenmez.
- **AC-9.** Yıllık dönemin aralık önerisi değişmemiştir.
- **AC-10.** Çeyreklik aralıkta önceki dönemin vergisi mahsup edilmez.
- **AC-11.** Kümülatif aralıkta önceki dönemin vergisi mahsup edilir (0175 kuralı).

**Geçici vergi vadesi**

- **AC-12.** 1. dönemde ilk taksidin vadesi 17 Mayıs önerilir.
- **AC-13.** 2. dönemde 17 Ağustos önerilir.
- **AC-14.** 3. dönemde 17 Kasım önerilir.
- **AC-15.** 4. dönemde izleyen yılın 17 Şubat'ı önerilir.
- **AC-16.** Dolu bir vade öneriyle ezilmez.
- **AC-17.** Taksit sayısı birden çoksa yalnız ilk taksidin vadesi önerilir.

**Yıllık taksit ve vade**

- **AC-18.** Yıllık dönemde şahıs rejiminde taksit sayısı 2 önerilir.
- **AC-18a.** Öneri şirket türüne göre değişir ve tür Firma Kimliği'nden okunur.
- **AC-19.** Birinci taksidin vadesi izleyen yılın Mart ayının son günü önerilir.
- **AC-20.** İkinci taksidin vadesi izleyen yılın Temmuz ayının son günü önerilir.
- **AC-21.** Mart ve Temmuz'un gün sayısı doğru hesaplanır (31).
- **AC-22.** Kullanıcı taksit sayısını değiştirince girilmiş vadeler korunur.
- **AC-23.** Kurum rejiminde taksit sayısı 1 önerilir.
- **AC-24.** Kurum rejiminde vade izleyen yılın Nisan ayının son günü önerilir.
- **AC-25.** Şirket türü girilmemişse taksit ve vade önerisi yapılmaz.

**Not ve koruma**

- **AC-26.** Taksit tablosunda tatil kaydırması yapılmadığını söyleyen not vardır.
- **AC-27.** Not yalnız öneri yapılan dönem türlerinde görünür.
- **AC-28.** Kapanmış dönemin taksit planı ve vadeleri değişmemiştir.
- **AC-29.** Vergi tutarları ve mahsup rakamları spec öncesiyle birebir aynıdır (kıyas testi; aynı aralık girildiğinde). Taksit sayısı ve vadeleri **bilinçli değişti** ve kıyastan ayıklanır (C8).
- **AC-30.** Ekranlarda tarih aritmetiği yoktur (tarama).
- **AC-31.** Yeni alan, yeni izin ve yeni sunucu kuralı eklenmemiştir (tarama).

**QA turunda eklenen kriterler (2026-12-10)**

- **AC-32.** Açılır listedeki dört adın parantezi çeyreklik aralığı yazar.
- **AC-33.** Vade önerisi dönemin bitiş ayından türer ve dönem numarası taşımayan kaydedilmiş dönemde de çalışır.
- **AC-34.** Kurum rejiminde geçici dönemin vade önerisi şahısla aynıdır.
- **AC-35.** Öneri kayda yazılmaz: taksit kutusuna dokunulmamış dönemin kaydında vade alanı doğmaz.
- **AC-36.** Ekran dolu vadeyi, yoksa öneriyi gösterir.
- **AC-37.** Taksit kutusuna dokunulmadan kapatılan dönemde donan vade öneridir ve ödeme hatırlatıcısında görünür.
- **AC-38.** Taksit tutarı elle girilmiş yıllık şahıs döneminde taksit sayısı önerisi uygulanmaz ve sıfır tutarlı ikinci taksit doğmaz.
- **AC-39.** Öneri konumsaldır: taksit sayısı önerilenden fazlaysa fazladan taksitlerin vadesi boş kalır.
- **AC-40.** Yıllık şahıs döneminde taksit sayısı bire indirilirse yalnız ilk vade önerilir.
- **AC-41.** Yıllık vadeler bitiş ayından türer: şahısta üç ve yedi ay sonrasının, kurumda dört ay sonrasının son günü; takvim yılında Mart, Temmuz ve Nisan'a denk gelir.
- **AC-42.** Dönem içinde şirket türü değişmişse öneri bitiş ayının türünü izler.
- **AC-43.** Şirket türü girilmemişse taksit tablosu hiç çizilmez; öneri motor düzeyinde de yapılmaz.
- **AC-44.** Not, yazma izni olmayan kullanıcıya da görünür.
- **AC-45.** Notun metni ve görünürlüğü motordan gelir; ekranda dönem türü karşılaştırması yoktur ve iki var olan tarama yeşil kalır.
- **AC-46.** `taksitDagit` seçenek nesnesiyle çağrılır; seçeneksiz çağrı spec öncesi çıktıyı verir.
- **AC-47.** Taksit sayısı kutusunun yer tutucusu önerilen sayıyı yazar.
- **AC-48.** Altı eski kıyas altını `tests/fixtures/0181-ayikla.js` ile ayıklanır ve yenilenmez.
- **AC-49.** 0084'ün desen taraması yeşil kalır: ad listesi tek satırda ve çeyrek aritmetiği dönem numarasından.
- **AC-50.** Kanıt kaydı: üç dönem formu ekranı aralık metniyle, iki taksit ekranı vade önerisiyle değişir; kapanmış dönemin ekranları sıfır piksel kalır ve bu AC-28'in görsel kanıtıdır.
- **AC-51.** Çeyreğin ortasında başlayan aralık uyarı doğurmaz (bilinen sınır, R3/2).

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Kıyas testi (AC-29) spec öncesi koddan üretilen altın dosyayla geçti.
- [ ] `tests/fixtures/0181-ayikla.js` yazıldı; altı eski altın (0175'in iki, 0177'nin iki, 0178'in iki dosyası) ayıklamayla geçti ve yenilenmedi (C8).
- [ ] Ters çevrilen 0175 kararları Context'teki tabloda yazılı ve üç test iddiası "spec 0181 ile" notuyla güncellendi (C9).
- [ ] Tarih aritmetiği taraması yeşil; 0084'ün desen taraması ve iki dönem türü taraması da yeşil (AC-45, AC-49).
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0181-piksel-raporu.json`) ve taban raporu alındı; değişen beş ekran (üç dönem formu, iki taksit tablosu) `beklenen: "degisti"` + onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi; kapanmış dönemin ekranlarının sıfır piksel kaldığı rapordan okundu (AC-50).
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] `CLAUDE.md`'nin 0175 bölümü güncellendi: dönem önerisi çeyreklik, vadeler öneriliyor.
- [ ] Sürüm notu yazıldı: geçici dönem önerisi artık çeyreklik; zararla kapanan bir çeyrekten sonra aralığı elle kümülatife çevirmek gerekebilir. Yıllık dönemde taksit ve vade şirket türüne göre önerilir. Bundan sonra kapatılan dönemlerin taksitleri, vade elle girilmese de ödeme hatırlatıcısında görünür (R16/2).
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 2 | QA turu (19 bulgu) |
| **Düzeltme turu sayısı** | 2 | triyaj (3 bulgu) ve kullanıcı bulgusu (satır hizası) |
| **Bulgu gerçek/gürültü oranı** | 4 / 0 | triyajın üç bulgusu ve hiza bulgusu gerçek |
| **Regresyon sayısı** | 0 | |
| **Kaçan hata** | 1 | "önerilen" ibaresi satır hizasını bozuyordu; jsdom ölçemedi, Electron ölçümü eklendi |

**Bu spec'ten çıkarılan ders:** Tablo hücresinin altına eklenen ikinci satır, satırın öteki hücrelerinin ortalamasını kaydırır; bir hücreye ek metin konduğunda yerleşim Electron'da ölçülmeli. Öneri gibi türetilen bir değer kapanışta donuyorsa sıfır tutarlı durumu (zararlı dönem) ayrıca sınanmalı.
