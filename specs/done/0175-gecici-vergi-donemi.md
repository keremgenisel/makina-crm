# 0175 — Geçici vergi dönemi: oran, kümülatif mahsup ve dönem önerisi

| | |
|---|---|
| **Durum** | Tamamlandı (commit `550cca44`; plan `specs/done/0175-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-08 plan turu, Karar 33–38) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-08: 32 bulgu (6 Bloklayıcı / 12 Önemli / 14 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 4 (kümülatif dönemin kaydedilebildiği, "ilk dilim" güvencesinin kaynağı, dönemin kendisini mahsup etmediği, R3'ün ekrandan erişilebildiği) |
| **Etkilenen alanlar** | `src/lib/karVergi.js` (`vergiHesapla`, `sahisVergisi`'nin çağrısı, `geciciMahsupOnerisi`, `donemDogrula`'nın çakışma kolu, `donemHesabi`, metin sabitleri), `src/components/karvergi/KarVergi.jsx` (dönem formu ve dönem önerisi), `src/components/karvergi/VergiBlogu.jsx` (tek oran ibaresi, mahsup ibaresi); kanıt aracı `scripts/evidence/0009-sayfa.jsx` |
| **Bağımlı spec'ler** | 0167 (Kâr ve Vergi), 0166 (şirket türü ve vergi rejimi), 0173 (ay seçici) |
| **Mevzuat dayanağı** | 217 seri no'lu Gelir Vergisi Genel Tebliği (RG 27.12.1998); 7566 sayılı Kanun (RG 19.12.2025); GİB Beyanname Verme ve Ödeme Süreleri |

---

## Intent

Spec 0167 Kâr ve Vergi ekranını kurdu ve dönemi iki türe ayırdı: "Geçici vergi dönemi" ve "Yıllık". Ama ayrım bugün yalnız bir etikettir. Geçici verginin kendi kuralı hiçbir yerde yok: uygulama geçici dönemde de yıllık dönemdeki hesabı yapıyor.

Bunun üç somut sonucu var. Birincisi ve en ağırı **oran yapısı**: şahıs işletmesinde yıllık vergi artan oranlı tarifeyle hesaplanır, geçici vergi ise matrahın tamamına tek oran uygulanarak. Uygulama şahıs rejiminde koşulsuz kademeli tarifeye gidiyor, yani geçici dönemde vergiyi olduğundan yüksek hesaplıyor ve bunu hiçbir uyarı vermeden yapıyor. İkincisi **mahsup**: geçici vergi dönemleri birbirini kapsar, her dönemin vergisinden önceki dönemlerin vergisi düşülür; uygulamanın otomatik önerisi yalnız yıllık dönemde çalışıyor. Üçüncüsü **dönem girişi**: dört çeyreğin tarihleri bellidir ama kullanıcı ayları elle yazıyor ve takvime uymayan bir aralık kaydedebiliyor.

Bu iş 0167'nin temel ilkesini bozmaz: uygulama yine vergi hesaplamaz, oran uygular ve oranı kullanıcı girer. Nitekim ölçüm şunu gösterdi: geçici vergi oranı **zaten ayarda var**, yalnız okunmuyor.

**QA turunda dördüncü bir sonuç çıktı (2026-12-08) ve en ağırı o:** spec'in önerdiği kümülatif dönemler bugünkü doğrulamayla **kaydedilemiyor**, çünkü çakışma denetimi aynı türden her örtüşmeyi reddediyor ve kümülatif aralıklar tanım gereği örtüşür (R22). Bu düzeltilmeden B ve C bölümleri hiç uygulanamaz, A bölümü de aşağıda yasaklanan yarım çözüme düşer. Yanında iki mekanizma boşluğu kapandı: mahsupta hangi büyüklüğün toplandığı (R9/2) ve dönemin kendisini mahsup etmesini engelleyen kimlik denetimi (R7/2, bugünkü fonksiyonda yok). İki iddianın gerekçesi de düzeltildi: "ilk dilim" güvencesi yürüme sırasından değil doğrulayıcının sıralamasından geliyor (R2/2) ve oranı girilmemiş dilim ekrandan hiç kaydedilemiyor (R3).

---

## Requirements

### A. Şahısta geçici vergi tek oranla hesaplanır

- **R1.** Geçici vergi döneminde şahıs rejiminde matrahın tamamına **tek oran** uygulanır; artan oranlı tarife uygulanmaz.
- **R2.** Bu oran bugünkü şahıs tarifesinin **ilk diliminin oranıdır**; yeni bir ayar alanı açılmaz.
- **R2/2.** "İlk dilim" dizinin **en küçük üst sınırlı** dilimidir, ilk elemanı değil. Ölçüm: `tabloDogrula` kaydetmeden önce dilimleri üst sınıra göre sıralıyor (sınırsız dilim sonda), yani doğrulayıcıdan geçen tabloda ikisi aynı; ama doğrulayıcıdan geçmeyen bir tablo (eski yedekten geri yükleme, elle düzenlenmiş veri) sıralı olmayabilir. Context'in "yürüme sırası" gerekçesi QA turunda düzeltildi.
- **R3.** İlk dilimin oranı girilmemişse vergi hesaplanmaz ve nedeni **adlı bir metinle** yazılır (`KZ_METIN.geciciOranYok`: "Şahıs tarifesinin ilk diliminin oranı girilmemiş; geçici vergi hesaplanmadı."); uygulama hazır oran getirmez (0167 ilkesi). Bu bir **savunma dalıdır ve ekrandan erişilemez:** `tabloDogrula` her dilimin oranını zorunlu tutuyor, yani kaydedilen tabloda ilk dilimin oranı her zaman dolu ve geçerli; erişilebilir tek "oran yok" hâli tablonun hiç girilmemesi ve o AC-5'in metnini verir. Dal yine yazılır, çünkü `oranUygula` boş oranı sessizce sıfır vergiye çevirir.
- **R4.** Yıllık dönemde şahıs hesabı bugünkü gibi kademeli tarifeyle yapılır; çıktısı birebir değişmez.
- **R5.** Kurum rejiminde (Ltd, A.Ş.) geçici ve yıllık dönem aynı hesabı kullanır; bu spec kurum tarafına dokunmaz. Buna **yurt içi asgari kurumlar vergisi karşılaştırması da dahildir:** geçici dönemde de bugünkü gibi yapılır ve büyük olan ödenecek sayılır; bunun doğruluğu X6 ile ayrı bir işe bırakıldı (bilinen sınır).
- **R6.** Hangi oranın uygulandığı ekranda görünür: geçici dönemde tek oranın uygulandığı, oranın değeri ve **nereden okunduğu** ("şahıs tarifesinin ilk dilimi") yazılır. Oran yüzde işaretiyle ve ayarın girdiği ondalıkla yazılır.
- **R6/2.** Motorun çıktısının **şekli değişmez:** tek oranda da dilim dizisi aynı biçimde, tek elemanla döner (`[{ dilimK: matrahK, oran, vergiK }]`) ve dönüşe uygulanan oranla birlikte bir `tekOran` işareti eklenir. Ekran ibareyi o işaretten yazar, oran seçimi yapmaz (C2).
- **R6/3.** İbare vergi bloğunda "Uygulanan" satırının yanında durur ve metni adlı bir sabittir.

### B. Mahsup: dönemler birbirini kapsar

- **R7.** Mahsup önerisi **dönem türünden bağımsız** hesaplanır: aralığı bu dönemin aralığının içinde kalan, kendisi olmayan, kapanmış geçici dönemlerin vergisi toplanır ve hesaplanan vergiden düşülür.
- **R7/2.** "Kendisi olmayan" şartı **kimlikle** uygulanır (`String(g.id) !== String(d.id)`). Ölçüm: bugünkü fonksiyonda kimlik denetimi yok ve çalışmasının tek nedeni dönemin yıllık olması; dönem geçici olunca kendi aralığını kapsadığı için kendi vergisini kendinden düşerdi ve kapanmış her geçici dönemin ödenecek vergisi sıfıra inerdi.
- **R8.** Kapsam ölçütü bugünkü ölçüttür (öteki dönemin aralığı bu dönemin aralığının içinde kalıyor mu); yeni bir kural yazılmaz.
- **R9.** **Ödenmişlik şartı yalnız yıllık dönemde aranır.** Geçici dönemler arası mahsupta dönemin vergisinin tahakkuk etmiş olması yeter, ödenmiş olması gerekmez.
- **R9/2.** Toplanan büyüklük dönem türüne göre ayrışır: **geçici** dönemde kapanmış dönemin donmuş **ödenecek vergisi** (`kapanis.odenecekK`, tebliğin "ödenmesi gereken geçici vergi" dediği ve örneğinde 15 ile 30 olan tutar), **yıllık** dönemde bugünkü gibi **ödenmiş taksitlerin** toplamı. Ölçüm: `taksitDagit` elle tutar girildiğinde toplamın ödenecek tutardan farklı olmasına izin veriyor (hata veriyor ama donmuş görüntü böyle bir plan taşıyabilir), yani taksit planı düzenlenebilir bir alan, ödenecek vergi ise hesabın sonucudur ve mahsubun tabanı o olmalıdır.
- **R10.** Mahsuba yalnız **kapanmış** dönemler girer; açık dönemin rakamı canlıdır ve mahsupta okunmaz.
- **R11.** Öneri bağlayıcı değildir: kullanıcı mahsup tutarını elle değiştirebilir (bugünkü davranış).
- **R12.** Mahsup satırının ekrandaki ibaresi dönem türüne göre **iki adlı metinden** seçilir ve geçici dönemde ödenmemiş vergilerin de sayıldığını söyler; bugünkü "Geçici dönemde mahsup elle girilir." cümlesi kaynaktan kalkar.
- **R12/2.** Ekranın dallandığı işaretin anlamı değişir: bugün `otomatik` alanı "dönem yıllık mı" demek (`d?.tur === DONEM_TURU.YILLIK`), bundan sonra "öneri hesaplandı mı" demektir ve iki türde de doğrudur; adı `oneriVar` olur. İşaret yalnız canlı hesapta durur, donmuş görüntüye girmez; mahsup ibaresi bu işaretle çizilir (triyaj bulgu 3).
- **R13.** Dönem kapanınca mahsup tutarı da donar (bugünkü davranış).

### C. Dönem aralığı önerilir

- **R14.** Dönem türü "Geçici vergi dönemi" seçilince yıl ve dönem numarası seçilerek aralık **önerilir**; dört dönem listelenir.
- **R14/2.** Dönem numarası yalnız **form içi bir kolaylıktır:** kayda yazılmaz (C6 yeni alanı yasaklıyor) ve dönem adı bugünkü gibi aralıktan türer. Kümülatif girişte bitiş ayı çeyreği tek anlamlı belirlediği için bilgi kaybı olmaz.
- **R14/3.** Yıl varsayılan olarak bugünün yılıdır (yerel gün) ve seçilebilir aralık bugünün yılı artı eksi beş yıldır; dört dönem o yıla göre üretilir. Sınırsız bir yıl alanı, bu spec'in kapatmak istediği elle yazım hatasını geri getirirdi.
- **R15.** Önerilen aralık **kümülatiftir**: yılın başından o çeyreğin sonuna. Dört dönemin adları adlı bir sabit listede durur ve Türkçe ay adlarıyla kümülatif aralığı yazar: "1. dönem (Ocak-Mart)", "2. dönem (Ocak-Haziran)", "3. dönem (Ocak-Eylül)", "4. dönem (Ocak-Aralık)".
- **R16.** Öneri bağlayıcı değildir; kullanıcı ayları değiştirebilir ve çeyreklik aralık da girebilir.
- **R16/2.** Dönem numarası ya da yıl seçimi ay alanlarını **koşulsuz doldurur** (seçim açık bir kullanıcı eylemidir); ikisi de seçilmedikçe ay alanlarına dokunulmaz.
- **R16/3.** Dönem türü yıllığa çevrilince numara seçicisi kaybolur, seçilmiş numara form durumundan düşer ve **ay alanlarına dokunulmaz** (R13 ile tutarlı).
- **R17.** Takvim çeyreğiyle bitmeyen bir geçici dönem **engellenmez**, engellemeyen bir uyarıyla bildirilir. Ölçüt **bitiş ayının** 03, 06, 09 ya da 12 olmasıdır (başlangıç ayına bakılmaz, çünkü çeyreklik giriş de serbesttir, C4); uyarı `donemDogrula`'nın hata nesnesine **girmez** (kaydı engellemez), formda bitiş ayının altında engellemeyen bir ibare olarak çizilir ve metni adlı bir sabittir.
- **R18.** Dördüncü dönem listede yer alır ve 2025 takvim yılından beri beyan edildiği ekranda yazılı olur: ibare dönem numarası seçicisinin altında engellemeyen bir ipucudur, metni adlı bir sabittir ve **yalnız dördüncü dönem seçiliyken** çizilir.
- **R19.** Yıllık dönemin girişi değişmez.

### D. Ortak

- **R20.** Mevzuattan gelen hiçbir oran koda sabit yazılmaz (0167 ilkesi sürer); bu spec yalnız **hangi oranın okunacağını** belirler.
- **R21.** Kapanmış dönemlerin bugünkü kayıtları değişmez; geriye dönük yeniden hesap yapılmaz.

### E. Çakışma kuralı

- **R22.** Dönem çakışması **tür bazında** denetlenir: **yıllık** dönemlerde bugünkü gibi her örtüşme reddedilir, **geçici** dönemlerde yalnız **aynı bitiş ayına** sahip ikinci bir dönem reddedilir ve kapsama ilişkisi serbest kalır. Ölçüm: bugünkü denetim aynı türden her örtüşmeyi reddediyor, yani kümülatif zincirin (Ocak-Mart, Ocak-Haziran, Ocak-Eylül, Ocak-Aralık) ikinci dönemi hiç kaydedilemiyor ve B bölümünün bütün mahsup mekanizması kapsayan aralığa dayandığı için öneri her zaman sıfır kalıyordu. Kümülatif zincirde her çeyreğin bitişi tek olduğu gibi çeyreklik girişte de bitişler farklıdır, yani kural iki giriş biçiminde de yinelemeyi yakalar.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Yeni ayar alanı yok (R2):** geçici vergi oranı ayarın bugünkü şahıs tarifesinin ilk diliminden okunur. Vergi ayarları ekranına alan eklenmez, veri biçimi değişmez.
- **C2.** **Tek hesap yolu:** oranın hangi yapıda uygulanacağı kararı `vergiHesapla` içinde kalır ve dönem türü ona `tur` adıyla ve `DONEM_TURU` değeriyle **parametre olarak** geçer; varsayılanı `DONEM_TURU.YILLIK`'tır, yani parametresiz çağrı bugünkü davranışı verir ve C7'nin kıyası motor düzeyinde de korunur. Ölçüm: fonksiyonun **tek çağrı yeri** var (`donemHesabi`), yani bu karar tek satırlık. Ekranlar oran seçmez, dönem türüne göre dallanmaz, çarpım yazmaz (tarama).
- **C3.** **Tek mahsup yolu:** mahsup önerisi tek fonksiyonda hesaplanır; ekranlar kendi toplamasını yapmaz (tarama).
- **C4.** **Kümülatif giriş zorunlu değil:** kapsam ölçütü hem kümülatif hem çeyreklik aralıkta doğru sonuç verdiği için kullanıcı biçim seçmekte serbesttir. Mahsup, önceki dönemin aralığı bu dönemin içinde kaldığında yapılır; çeyreklik girişte yapılmaz, çünkü o matrah zaten önceki çeyreği içermez.
- **C5.** **Kapanmış dönem dokunulmazdır:** donmuş görüntü ne yeniden hesaplanır ne de yeni kuralla düzeltilir.
- **C6.** Yeni veri bölümü, yeni alan, yeni izin ve yeni sunucu kuralı yoktur. Taramanın kapsamı: bu spec'in değiştirdiği dosyalarda veri bölümü adları, `appSettings` alan adları ve izin kimlikleri geçmez ve `karVergi.js` dışındaki dosyalara **yeni bir motor içe alması eklenmemiştir** (spec 0172 ve 0173 ile aynı ifade).
- **C7.** Yıllık dönemin ve kurum rejiminin çıktısı bu spec'ten önceki ile birebir aynıdır (kıyas testi). Kıyasın kapsamı: altın **geçici dönemi olmayan** veriden üretilir (yıllık dönem ve kurum rejimi; o veride bu spec hiçbir şeyi değiştirmemeli, ayıklama gerekmez), ayrıca geçici dönemli ikinci bir veride yeni alanlar (`tekOran`, uygulanan oran, mahsubun yeni dalı) ayıklanarak eski alanların birebir kaldığı ölçülür.
- **C8.** Kullanıcıya görünen bütün metinler Türkçedir.

### KAPSAM DIŞI

- **X1.** Taksit vadesinin önerilmesi (dönemi izleyen ikinci ayın 17'si) — *neden:* beyan günü bir mevzuat parametresidir ve geçmişte 14'tü; koda sabit yazmak 0167'nin oran ilkesine ters düşer, bunun için ayrı bir ayar alanı açmak ise yılda dört kez vade yazmaktan ağır bir çözümdür. Vade bugünkü gibi elle girilir.
- **X2.** Dönem içinde kesilen stopajın (tevkifatın) geçici vergiden mahsubu — *neden:* bu firmanın gelir tarafında tevkifat bugün yok; gerekirse mahsup alanına elle yazılır. Ayrı bir alan ve kural istiyorsa kendi spec'i olur.
- **X3.** Geçici vergide %10 yanılma payı ve eksik beyan cezası — *neden:* uygulama beyanname üretmiyor, ceza hesaplamıyor.
- **X4.** Özel hesap dönemi (takvim yılından farklı hesap dönemi) — *neden:* firma takvim yılı kullanıyor; özel hesap döneminde çeyrekler hesap döneminin başlangıcından sayılır ve bu ayrı bir takvim kuralıdır.
- **X5.** Zararın dönemler arasında otomatik taşınması — *neden:* kümülatif aralık girildiğinde zarar zaten matrahın içindedir; ayrıca bir taşıma mekanizması gerekmez.
- **X6.** Yurt içi asgari kurumlar vergisinin geçici dönemde uygulanıp uygulanmayacağı — *neden:* kurum tarafı bu spec'in dışında (R5); kuralın kendisi de tartışmalıdır ve muhasebeden teyit ister.
- **X7.** Dört dönemin girilmesinin zorunlu kılınması ya da eksik dönem uyarısı — *neden:* uygulama beyanname takibi yapmıyor; dönem girmek kullanıcının kararıdır.
- **X8.** Geçmişte kapanmış dönemlerin yeni oran kuralıyla yeniden hesaplanması — *neden:* C5; donmuş rakam beyan edilmiş rakamdır.

---

## Context

**Geçici vergi dört dönemdir ve dördüncüsü 2025'te geri geldi.** 7338 sayılı Kanun 2022'de dördüncü dönemi kaldırmıştı; **7566 sayılı Kanun** (Resmî Gazete 19.12.2025, sayı 33112) Gelir Vergisi Kanunu'nun mükerrer 120. maddesinin birinci fıkrasındaki "ilk dokuz ayı için belirlenen" ibaresini madde metninden çıkardı ve dördüncü dönem geri döndü. Yürürlük 1/1/2025'ten itibaren başlayan vergilendirme dönemleri. GİB'in "Beyanname Verme ve Ödeme Süreleri" belgesi dört dönemi dipnotuyla birlikte sayıyor: 1. dönem 17 Mayıs, 2. dönem 17 Ağustos, 3. dönem 17 Kasım, 4. dönem 17 Şubat; beyan ve ödeme dönemi izleyen ikinci ayın 17'sinde biter. Firmanın muhasebesinden gelen tabloda duran "17 Şubat'ta ödenecek" satırı bu dördüncü dönemdir.

**Şahısta oran tek, kademeli değil.** 217 seri no'lu Gelir Vergisi Genel Tebliği: *"Geçici vergi, ilgili hesap döneminin üçer aylık kazançlarına, gelir vergisi mükellefleri için Gelir Vergisi Kanununun 103 üncü maddesinde yer alan tarifenin ilk gelir dilimine uygulanan %15 oranının, kurumlar vergisi mükellefleri için ise %25 oranının uygulanması suretiyle hesaplanacaktır."* Yani geçici vergide şahıs tarifesinin üst dilimleri hiç devreye girmez.

**Matrah kümülatiftir ve önceki dönemin vergisi düşülür.** Aynı tebliğ: *"Geçici vergi dönemleri üçer aylık olmakla birlikte, beyan edilecek kazancın hesaplanmasında 3, 6, 9 ve 12 aylık mali tablolar esas alınacaktır. Örneğin, üçüncü döneme ilişkin geçici vergi; Ocak-Eylül dönemine ilişkin olarak çıkarılacak 9 aylık mali tablolara göre bulunan kazanç üzerinden hesaplanan vergiden, birinci ve ikinci dönemlerde ödenmesi gereken geçici vergilerin indirilmesiyle bulunacaktır."* Tebliğin sayısal örneğinde Ocak-Eylül kazancı 800 birim, vergisi 800 × %15 = 120, önceki iki dönemde ödenmesi gereken 15 + 30 = 45, üçüncü dönemde ödenecek 75.

**İki mahsup, iki ayrı şart.** Dönemler arası mahsupta tebliğ "ödenmesi gereken" der, yani tahakkuk yeter. Yıl sonunda ise aynı tebliğin 79. maddesi tersini söyler: *"üçer aylık dönemler itibariyle tahakkuk ettirilmiş ancak ödenmemiş bulunan geçici verginin yıllık beyanname üzerinden hesaplanan gelir veya kurumlar vergisinden mahsup edilmesi mümkün değildir."* Bu asimetri mevzuatın kendisindedir; uygulamanın da onu yansıtması gerekir (R9), yoksa ödemesini geciktiren mükellef bir sonraki geçici dönemde ikinci kez vergilendirilmiş görünür.

**Uygulamanın bugünkü hesabı ölçüldü.** `karVergi.js:376` şahıs rejiminde koşulsuz kademeli tarifeye gidiyor:

```js
if (rejim === VERGI_REJIMI.SAHIS) {
  const s = sahisVergisi(matrahK, tablo.sahis);   // dilim dilim yürür
```

`oranTablosuSec(ayar, gun)` tabloyu yalnız tarihe göre seçiyor, dönem türüne bakmıyor. Sonuç: tek oran tablosunu iki dönem türü paylaşıyor ve ikisi birden doğru olamaz. Dilimli tarife girilirse geçici dönem yüksek, tek dilim girilirse yıllık dönem yanlış hesaplanır. Ekranda hiçbir uyarı çıkmaz. Fonksiyonun **tek çağrı yeri** `donemHesabi`'dir, yani dönem türünü parametre olarak geçirmenin bedeli tek satırdır (C2).

**Oran zaten ayarda, yalnız okunmuyor.** Ayarın bugünkü biçimi `{ from, sahis: [{ ustSinir, oran }], kurum: { genel, ihracat, uretim, asgari }, temettuStopaji }`. Tebliğin istediği oran "tarifenin ilk gelir dilimine uygulanan oran". Bu yüzden C1 yeni alan açmayı yasaklıyor: alan açmak aynı sayıyı ikinci kez sormak olurdu ve iki yerde tutulan oran er geç ayrışır.

**"İlk dilim" güvencesi doğrulayıcıdan geliyor (QA turunda düzeltildi).** Spec önce bunu `sahisVergisi`'nin yürüme sırasına bağlıyordu; gerçek güvence `tabloDogrula`'nın kaydetmeden önce dilimleri **üst sınıra göre sıralaması** (sınırsız dilim sonda). Doğrulayıcıdan geçen her tabloda dizinin ilk elemanı en alt dilimdir, kullanıcının giriş sırası ne olursa olsun; ama doğrulayıcıdan geçmeyen bir tablo (eski yedekten geri yükleme, elle düzenlenmiş veri) sıralı olmayabilir, bu yüzden okuma en küçük üst sınırlı dilimi seçer (R2/2).

**Oranı boş dilim ekrandan kaydedilemiyor.** `tabloDogrula` her dilimin oranını zorunlu tutuyor (`d.oran === null || !oranGecerli(d.oran)` → oran hatası), yani kaydedilen tabloda ilk dilimin oranı her zaman dolu ve geçerli. Erişilebilir tek "oran yok" hâli tablonun hiç girilmemiş olması ve o zaten bugünkü metni veriyor (AC-5). R3'ün dalı yine yazılır çünkü `oranUygula` oranı `Number(oran)` ile okuyor ve boş değer sessizce sıfır vergi üretir; ama kriteri yalnız motor düzeyinde ölçülür.

**Mevzuat bağı bir varsayımdır.** Tebliğ geçici vergi oranını "tarifenin ilk gelir dilimine uygulanan oran" diye tanımlıyor, yani iki oran bugün hukuken aynı; R2 bunu bir **okuma kuralına** çeviriyor. Mevzuat ileride geçici vergi oranını tarifeden ayırırsa kural sessizce yanlışlanır. Bu yüzden R6'nın ekran ibaresi oranın nereden okunduğunu da söyler: ayrışma kullanıcıya görünür olur.

**Kurum tarafında fark yok.** Kurumda geçici vergi kurumlar vergisi oranıyla hesaplanır ve kazanç türlerine göre indirimli oranlar geçici dönemde de uygulanır; uygulamanın kurum dalı zaten kazanç türü başına oran uyguluyor, yani geçici ile yıllık arasında yapısal fark yok (R5). **Ama kurum dalı bir şey daha yapıyor:** yurt içi asgari kurumlar vergisini hesaplayıp büyük olanı ödenecek sayıyor; bu geçici dönemde de bugünkü gibi çalışır ve doğruluğu X6 ile ayrı bir işe bırakıldı (bilinen sınır, R5).

**Mahsup altyapısı var, kapısı dar.** `donemHesabi` mahsubu her dönem türünde hesaba katıyor:

```js
const oneriK  = geciciMahsupOnerisi(d, ctx.donemler);
const mahsupK = duzeltildi ? kurusOf(m) : oneriK;
sonuc.odenecekK = Math.max(0, v.odenecekVergiK - mahsupK);
```

Yani kullanıcı geçici dönemde mahsubu elle yazarsa **doğru yerden, vergiden** düşülüyor. Eksik olan yalnız otomatik öneri: `geciciMahsupOnerisi` ilk satırında yıllık olmayan dönemde sıfır dönüyor (`if (d?.tur !== DONEM_TURU.YILLIK) return 0`). `VergiBlogu.jsx:93` bunu ekranda da söylüyor: *"Geçici dönemde mahsup elle girilir."* Mahsup alanının yer tutucusu da öneriyi yazdığı için bugün geçici dönemde `0,00` görünüyor; öneri hesaplanınca yer tutucu değişir ve bu bilinçli bir görünüm değişikliğidir.

**Fonksiyonun iki boşluğu QA turunda ölçüldü.** Birincisi: döngü **ödenmiş taksitlerin tutarlarını** topluyor (`if (g.taksitOdemeleri?.[ts.id]) t += ts.tutarK`), oysa `taksitDagit` elle tutar girildiğinde toplamın ödenecek vergiden farklı olmasına izin veriyor (hata veriyor ama donmuş görüntü böyle bir plan taşıyabilir); bu yüzden geçici dönemde toplanan büyüklük dönemin donmuş **ödenecek vergisi** olur (R9/2). İkincisi: döngüde **kimlik denetimi yok** ve bugün çalışmasının tek nedeni dönemin yıllık olması; dönem geçici olunca kendi aralığını kapsadığı için kendi vergisini kendinden düşerdi (R7/2).

**Kapsam ölçütü iki giriş biçimini kendiliğinden ayırıyor.** Fonksiyonun bugünkü ölçütü "öteki dönemin aralığı bu dönemin aralığının içinde kalıyor mu". Kümülatif girişte 2. dönem (Ocak-Haziran) 1. dönemi (Ocak-Mart) kapsar, vergisi düşülür; çeyreklik girişte 2. dönem (Nisan-Haziran) onu kapsamaz, düşülmez. İkisi de doğrudur, çünkü çeyreklik matrah zaten önceki çeyreği içermez. Bu yüzden C4 kullanıcıyı kümülatif girmeye zorlamıyor; karışık giriş de tutarlı kalır. **Çeyreklik dönemler bugünkü çakışma kuralıyla da kaydedilebiliyor** (örtüşmedikleri için), yani R22'nin düzeltmesi yalnız kümülatif giriş için gerekiyor.

**Çift sayım riski yok.** Taksitler `odenecekK`'den dağıtılıyor, yani bir dönemin taksit toplamı zaten kendi mahsubu düşülmüş tutardır. Tebliğin örneğinde toplanan 15 ve 30 da dönemlerin ödenecek tutarlarıdır.

**Dönem girişi bugün serbest ama kümülatif aralığa kapalı.** `donemDogrula` dört şeye bakıyor: ay geçerli mi, başlangıç bitişten sonra mı, dönem on iki ayı aşıyor mu, aynı türde çakışma var mı. Takvim çeyreğiyle uyum denetlenmiyor ve hazır dönem önerilmiyor; kullanıcı ayları `AyInput` ile tek tek seçiyor (spec 0173). **Dördüncü denetim kümülatif zinciri tümden engelliyor** (R22): aynı türden her örtüşme reddediliyor, yani Ocak-Mart kaydedildikten sonra Ocak-Haziran kaydedilemiyor.

**Üç sınır ölçüldü ve değişmiyor.** On iki ay sınırı tam sınırda duruyor (`DONEM_AY_MAX` 12 ve denetim "on ikiyi aşıyor mu"), yani kümülatif dördüncü dönem Ocak-Aralık geçer. Kümülatif dördüncü dönemin aralığı yıllık dönemle **birebir aynı** olur; türler farklı olduğu için çakışma vermez ve yıllık dönemin mahsubu dördüncü dönemi de kapsar (her dönemin ödenecek vergisi kendi mahsubu düşülmüş tutar olduğu için toplam yine yıl içinde ödenen vergidir, çift sayım yok). Dönem adı geçici dönemde aralıktan türüyor (`donemAdi`), yani dönem numarası kayda girmez ve numara yalnız form içi bir kolaylıktır (R14/2).

**Bu işin görünür etkisi beklenenden küçük, ama sıfır değil.** Oran tek olduğunda kümülatif ile çeyreklik hesap cebirsel olarak aynı sonucu verir: `(Q1+Q2)×o − Q1×o = Q2×o`. Fark üç durumda doğar ve üçü de olabilir: bir çeyreğin zararla kapanması, KKEG ve istisna gibi düzeltmelerin yıl içinde birikmesi, ve oranın kademeli uygulanması. Üçüncüsü bugünkü kusurun kendisidir; bu yüzden A ve B maddeleri birlikte uygulanmalıdır, ayrı ayrı yarım çözüm verirler.

### QA turunda ölçülenler (2026-12-08)

Bütün ölçümler `83d8272b` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `vergiHesapla` şahıs dalı | Koşulsuz kademeli tarifeye gidiyor ✓ ve fonksiyonun **tek çağrı yeri** var (`donemHesabi`) |
| B | `oranTablosuSec` | Tabloyu yalnız tarihe göre seçiyor, dönem türüne bakmıyor ✓ |
| C | `tabloDogrula` sıralama | Dilimleri **üst sınıra göre sıralıyor** (sınırsız sonda): "ilk dilim" güvencesi buradan geliyor, yürüme sırasından değil (B5) |
| D | `tabloDogrula` oran şartı | Her dilimin oranı **zorunlu**: oranı boş dilim ekrandan kaydedilemiyor, R3 savunma dalı (B4) |
| E | `oranUygula` | Oranı `Number(oran)` ile okuyor: boş oran sessizce sıfır vergi üretir, dal yine gerekli (B4) |
| F | `donemDogrula` çakışma | Aynı türden **her örtüşme** reddediliyor: kümülatif zincir hiç kaydedilemiyor (B1) |
| G | `DONEM_AY_MAX` | 12 ve denetim "on ikiyi aşıyor mu": kümülatif Ocak-Aralık geçer (K9) |
| H | `geciciMahsupOnerisi` ilk satır | Yıllık olmayan dönemde sıfır dönüyor ✓ |
| I | Aynı fonksiyonun döngüsü | **Ödenmiş taksitlerin** tutarlarını topluyor: geçici tarafta toplanacak büyüklük yazılmamıştı (B2) |
| J | Aynı fonksiyonun ayıklaması | **Kimlik denetimi yok**: dönem geçici olunca kendini mahsup ederdi (B3) |
| K | Kapsam ölçütü | Kapsayan aralık; kümülatif ile çeyreklik girişi kendiliğinden ayırıyor ✓ |
| L | `kapanisOf` kapısı | Yalnız kapanmış dönemler mahsuba giriyor ✓ |
| M | `taksitDagit` | Elle tutar girildiğinde toplam ödenecek vergiden farklı olabiliyor (B2'nin gerekçesi) |
| N | `donemHesabi` | `otomatik: tur === YILLIK` yazıyor ve ekran ondan dallanıyor (B6); `geciciMahsupOnerisi` tek yerden çağrılıyor ✓ |
| O | Mahsubun yeri | `odenecekK`'den düşülüyor ve taksitler ondan dağıtılıyor: çift sayım yok ✓ |
| P | `VergiBlogu.jsx:93` | "Geçici dönemde mahsup elle girilir." ✓; yer tutucu öneriyi yazıyor, yani değişecek (K3) |
| Q | `donemAdi` | Geçici dönemde ad aralıktan türüyor, dönem numarası kayda girmiyor (Ö3) |
| R | Kurum dalı | Kazanç türü başına oran **ve** asgari vergi karşılaştırması yapıyor (Ö10) |
| S | Kümülatif 4. dönem | Aralığı yıllık dönemle birebir aynı; türler farklı olduğu için çakışma vermiyor (K8) |
| T | Ayarın biçimi | Geçici vergi oranı `sahis` dilimlerinde zaten var, yeni alan gerekmiyor ✓ |

### QA turunda verilen kararlar (2026-12-08)

**Bloklayıcı**

1. **Çakışma kuralı tür bazında ayrılır** (R22, AC-31, AC-36, AC-37) — *neden:* kümülatif aralıklar örtüştüğü için bugünkü kuralla kaydedilemiyor ve B ile C bölümleri hiç uygulanamıyordu.
2. **Mahsupta toplanan büyüklük yazıldı** (R9/2, AC-38) — *neden:* taksit planı düzenlenebilir bir alan, mahsubun tabanı hesabın sonucu olmalı.
3. **Kendini mahsup etmeme kimlikle** (R7/2, AC-12) — *neden:* bugünkü fonksiyonda denetim yok, ilk uygulamada her dönemin vergisi sıfıra inerdi.
4. **R3 savunma dalı ve adlı metin** (R3, AC-4) — *neden:* ekrandan erişilemeyen bir dal, adı olmayan bir hata metniyle uygulanamaz.
5. **"İlk dilim" en küçük üst sınırlı dilimdir** (R2/2) — *neden:* güvence doğrulayıcının sıralamasından geliyor, sıralı olmayan tabloda ilk eleman yanlış dilim olur.
6. **Ekranın dallandığı işaretin anlamı değişir** (R12, R12/2, AC-47) — *neden:* bayrak tür eşitliği olduğu için geçici otomatikleşince yanlış dalı seçerdi.

**Önemli**

7. **Parametrenin adı ve varsayılanı** (C2) — *neden:* tek çağrı yeri var, karar ucuz; yazılmazsa testler iki imza varsayar.
8. **Çıktının şekli korunur** (R6/2, AC-39) — *neden:* şekil değişirse donmuş görüntüler ile canlı hesap ayrışır.
9. **Dönem numarası kaydedilmez** (R14/2, AC-41) — *neden:* saklamak yeni alan demek (C6), türetmek kümülatif girişte yeterli.
10. **Öneri seçimi ayları koşulsuz doldurur** (R16/2, AC-43) — *neden:* seçim açık bir kullanıcı eylemi; ezme kuralı yazılmazsa her uygulayan farklı karar verir.
11. **Yıl seçiminin sınırları** (R14/3, AC-42) — *neden:* sınırsız yıl alanı elle yazım hatasını geri getirir.
12. **Çeyrek uyarısının ölçütü, yeri ve metni** (R17, AC-45) — *neden:* uyarıyı doğrulayıcının hata nesnesine koymak kaydı engeller ve R17 ile çelişir.
13. **Dördüncü dönem ibaresi koşullu** (R18, AC-46) — *neden:* sürekli görünen mevzuat notu formu uzatır.
14. **Tebliğ örneği testinin girdisi** (AC-23) — *neden:* örnek spec'te yazılı, testin girdisi de yazılı olmalı.
15. **Oranın mevzuatla bağı varsayım olarak yazıldı** (Context, R6) — *neden:* ikinci ayar alanını yasaklamanın bedeli varsayımın yazılı olmasıdır.
16. **Kurumda asgari vergi bugünkü gibi** (R5, AC-48) — *neden:* kapsam dışı bırakmak bugünkü davranışı yazmaktan muaf tutmaz.
17. **Kıyasın kapsamı** (C7, AC-6, AC-7) — *neden:* ayıklamasız kıyas yeni alanlar yüzünden kendiliğinden kırılır.
18. **Sürüm notuna iki cümle** (Definition of Done) — *neden:* kullanıcı açık dönemin neden değiştiğini ve elle girdiğinin kaybolmadığını bilmeli.

**Küçük**

19. **Kapsam ölçütünün bugünkü hâli** (Context) — *neden:* "kendisi olmayan" yazılıydı, kodda yoktu.
20. **Tek çağrı yeri Context'e** (Context, C2) — *neden:* C2'nin bedelinin tek satır olduğu görünsün.
21. **Yer tutucu değişir** (Context) — *neden:* bilinçli görünüm değişikliği kayda geçsin.
22. **İşaretin adı `oneriVar`** (R12/2) — *neden:* `otomatik` yeni anlamını taşımıyor.
23. **Tür yıllığa çevrilince numara düşer** (R16/3, AC-44) — *neden:* aylara dokunmamak R13 ile tutarlı olmalı.
24. **Dört dönemin adları** (R15) — *neden:* metinler adlı bir sabit listede dursun.
25. **Çeyreklik dal bugünkü kuralla da kaydedilebiliyor** (Context) — *neden:* R22'nin yalnız kümülatif için gerektiği görünsün.
26. **Dördüncü dönem ile yıllığın aynı aralığı** (Context) — *neden:* çakışma vermediği ve çift sayım olmadığı yazılı olsun.
27. **On iki ay sınırı tam sınırda** (Context) — *neden:* sınır değiştirilmesin diye yazılı olsun.
28. **İbarenin yeri** (R6/3) — *neden:* yeri yazılmayan ibare her turda başka yere konur.
29. **Oranın biçimi** (R6, AC-8) — *neden:* uygulamanın öteki oran gösterimleriyle aynı olmalı.
30. **C6'nın tarama kapsamı** (C6) — *neden:* kapsamı yazılmayan tarama boş bir onay kutusudur.
31. **Değişen kanıt ekranları** (Definition of Done) — *neden:* sayılmayan ekranlar çekilmez.
32. **Eşleme tablosuna koşucu sütunu** (Definition of Done) — *neden:* kriterlerin çoğu motor testinde ölçülür.

### QA turu karar kaydı (2026-12-08)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Çakışma kuralı tür bazında | R22, AC-31, AC-36, AC-37 |
| 2 | Bloklayıcı | Mahsupta toplanan büyüklük | R9/2, AC-38 |
| 3 | Bloklayıcı | Kendini mahsup etmeme | R7/2, AC-12 |
| 4 | Bloklayıcı | R3 savunma dalı ve metni | R3, AC-4 |
| 5 | Bloklayıcı | İlk dilimin tanımı | R2/2 |
| 6 | Bloklayıcı | İşaretin anlamı | R12, R12/2, AC-47 |
| 7 | Önemli | Parametrenin adı | C2 |
| 8 | Önemli | Çıktının şekli | R6/2, AC-39 |
| 9 | Önemli | Numara kaydedilmez | R14/2, AC-41 |
| 10 | Önemli | Ezme kuralı | R16/2, AC-43 |
| 11 | Önemli | Yılın sınırları | R14/3, AC-42 |
| 12 | Önemli | Çeyrek uyarısı | R17, AC-45 |
| 13 | Önemli | Dördüncü dönem ibaresi | R18, AC-46 |
| 14 | Önemli | Tebliğ örneği girdisi | AC-23 |
| 15 | Önemli | Mevzuat varsayımı | Context, R6 |
| 16 | Önemli | Kurumda asgari vergi | R5, AC-48 |
| 17 | Önemli | Kıyasın kapsamı | C7, AC-6, AC-7 |
| 18 | Önemli | Sürüm notu | Definition of Done |
| 19 | Küçük | Kapsam ölçütü ölçümü | Context |
| 20 | Küçük | Tek çağrı yeri | Context, C2 |
| 21 | Küçük | Yer tutucu | Context |
| 22 | Küçük | İşaretin adı | R12/2 |
| 23 | Küçük | Tür değişimi | R16/3, AC-44 |
| 24 | Küçük | Dönem adları | R15 |
| 25 | Küçük | Çeyreklik dal | Context |
| 26 | Küçük | Dördüncü dönem ile yıllık | Context |
| 27 | Küçük | On iki ay sınırı | Context |
| 28 | Küçük | İbarenin yeri | R6/3 |
| 29 | Küçük | Oranın biçimi | R6, AC-8 |
| 30 | Küçük | Tarama kapsamı | C6, AC-34 |
| 31 | Küçük | Kanıt ekranları | Definition of Done |
| 32 | Küçük | Koşucu sütunu | Definition of Done |


### Plan turunda verilen kararlar (2026-12-08)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/0175-uygulama-plani.md`). Ölçümler `83d8272b` üzerinde.

33. **Kıyasta tek ad eşlemesi** (C7, AC-6 yorumu) — geçici dönemsiz verinin altını ayıklamasızdır; tek istisna R12/2'nin yeniden adlandırdığı `mahsup.otomatik` alanıdır ve kıyasta `oneriVar` adıyla aynı değer (`true`) olarak karşılaştırılır. *neden:* alan geçici dönemsiz veride de var; "ayıklamasız" ile R12/2 birlikte yalnız böyle karşılanır.
34. **Tek oran ibaresi yalnız açık dönemde** (R6, R6/3, C5 yorumu) — donmuş görüntü uygulanan oranı saklamaz; saklamak yeni alan olurdu (C6). Kapanmış geçici dönem bugünkü görünümüyle kalır.
35. **Aylar dönem numarası seçilince dolar** (R16/2, AC-43 yorumu) — numara seçilince aylar koşulsuz dolar; numara seçiliyken yıl değişirse yeniden dolar; numara yokken yalnız yıl değişimi aylara dokunmaz. *neden:* yıl varsayılanla dolu gelir ve tek başına aralık belirlemez; formu açmak ya da yılı değiştirmek kullanıcının yazdığı ayları silmemeli.
36. **Düzenleme kipinde numara boş açılır** (R14/2 yorumu) — yıl kaydın bitiş yılından gelir. *neden:* numara kayıtta yok; bitiş ayından türetmek çeyreklik girişte yanlış dönem adı gösterirdi.
37. **C6 taraması "yeni eklenmez" yöntemiyle** (C6, AC-34 yorumu) — değişen dosyaların bölüm, ayar ve izin kimliği ile `src/lib` içe alma kümeleri spec öncesi altınla (`tests/fixtures/0175-importlar-once.json`) aynıdır (0172 ve 0173 yöntemi). *neden:* dosyalar bugün bölüm ve ayar adları taşıyor; "geçmez" yazıldığı gibi ilk gün kırılırdı.
38. **Mahsup donmuş ödenecek vergiyi olduğu gibi toplar** (R9/2 yorumu) — zararla kapanmış dönemin donmuş `odenecekK`'si 0'dır ve öyle toplanır; ayrı kural yok (tebliğ örneğiyle tutarlı).

---

## Acceptance Criteria

**Oran**

- **AC-1.** Geçici dönemde şahıs rejiminde matrahın tamamına tek oran uygulanır.
- **AC-2.** Uygulanan oran şahıs tarifesinin ilk diliminin oranıdır.
- **AC-3.** Matrah ilk dilimin üst sınırını aşsa da üst dilimler devreye girmez.
- **AC-4.** İlk dilimin oranı girilmemişse vergi hesaplanmaz ve `KZ_METIN.geciciOranYok` metni döner. **Yalnız motor düzeyinde ölçülür:** doğrulayıcı oranı zorunlu tuttuğu için bu hâl ekrandan üretilemez (bilinen sınır).
- **AC-5.** Oran tablosu hiç girilmemişse bugünkü neden metni değişmez.
- **AC-6.** Yıllık dönemde şahıs hesabı kademeli tarifeyle yapılır ve çıktısı spec öncesiyle birebir aynıdır (altın geçici dönemi olmayan veriden, ayıklamasız).
- **AC-7.** Kurum rejiminde geçici ve yıllık dönemin hesabı aynıdır ve spec öncesiyle birebir aynıdır (aynı altın).
- **AC-8.** Geçici dönemde ekran tek oranın uygulandığını, oranın değerini (yüzde işaretiyle, ayarın girdiği ondalıkla) ve nereden okunduğunu yazar.
- **AC-9.** Vergi ayarları ekranına alan eklenmemiştir ve kayıtlı ayarın biçimi değişmemiştir.

**Mahsup**

- **AC-10.** Geçici dönemde mahsup önerisi hesaplanır.
- **AC-11.** Öneriye aralığı bu dönemin içinde kalan kapanmış geçici dönemler girer.
- **AC-12.** Dönem kendisini mahsup etmez; ayıklama kimlik karşılaştırmasıyla yapılır.
- **AC-13.** Çeyreklik aralık girilmişse önceki çeyrek mahsup edilmez.
- **AC-14.** Kümülatif aralık girilmişse önceki dönemler mahsup edilir.
- **AC-15.** Geçici dönemde ödenmemiş taksitler de mahsuba girer.
- **AC-16.** Yıllık dönemde yalnız ödenmiş taksitler mahsuba girer (bugünkü kural).
- **AC-17.** Açık (kapanmamış) dönem mahsuba girmez.
- **AC-18.** Kullanıcı mahsup tutarını elle değiştirebilir ve değiştirdiği değer kullanılır.
- **AC-19.** Elle düzeltme ekranda işaretlenir (bugünkü davranış).
- **AC-20.** Mahsup satırının ibaresi geçici dönemde ödenmemişlerin de sayıldığını yazar.
- **AC-21.** Dönem kapanınca mahsup tutarı donar.
- **AC-22.** Kapanmış dönemin donmuş mahsubu yeni kuralla yeniden hesaplanmaz.
- **AC-23.** Tebliğin örneği sayısal olarak çıkar. Girdi: şahıs rejimi, ilk dilim oranı yüzde on beş, üç **kapanmış** kümülatif dönem (Ocak-Mart matrah 100, Ocak-Haziran 300, Ocak-Eylül 800 birim); beklenen ödenecek vergiler 15, 30 ve 75.

**Dönem önerisi**

- **AC-24.** Geçici dönem türü seçilince dört dönem önerisi listelenir.
- **AC-25.** Dönem seçilince aralık kümülatif olarak dolar.
- **AC-26.** Kullanıcı dolan ayları değiştirebilir.
- **AC-27.** Çeyrekle bitmeyen aralık kaydedilebilir ve uyarı gösterilir.
- **AC-28.** Uyarı kaydı engellemez.
- **AC-29.** Dördüncü dönem listede vardır ve ne zamandan beri beyan edildiği yazılıdır.
- **AC-30.** Yıllık dönemin girişi değişmemiştir.
- **AC-31.** Bugünkü dönem doğrulama kuralları (ay geçerliliği, sıra, on iki ay sınırı) aynen çalışır; çakışma kuralı R22'ye göre tür bazında çalışır.

**Koruma**

- **AC-32.** Kaynakta mevzuattan gelen oran sabiti yoktur (tarama).
- **AC-33.** Ekranlar oran yapısına göre dallanmaz ve mahsup toplamaz (tarama).
- **AC-34.** Yeni veri bölümü, yeni alan, yeni izin ve yeni sunucu kuralı eklenmemiştir ve `karVergi.js` dışındaki dosyalara yeni motor içe alması girmemiştir (tarama).
- **AC-35.** Kayıt gövdesi spec öncesiyle aynı biçimdedir.

**QA turu kriterleri (2026-12-08)**

- **AC-36.** Aynı bitiş ayına sahip ikinci bir geçici dönem reddedilir ve bugünkü çakışma metni görünür.
- **AC-37.** Kümülatif dört geçici dönem (Ocak-Mart, Ocak-Haziran, Ocak-Eylül, Ocak-Aralık) aynı yılda birlikte kaydedilebilir.
- **AC-38.** Geçici dönemde mahsuba kapanmış dönemin donmuş ödenecek vergisi girer; taksit planı elle değiştirilmiş olsa da sonuç değişmez.
- **AC-39.** Tek oranda motorun dilim dizisi aynı biçimde tek elemanla döner ve uygulanan oranla birlikte tek oran işareti gelir.
- **AC-40.** Yıllık dönemde aynı dizi bugünkü gibi dilim dilim döner.
- **AC-41.** Dönem numarası kayda yazılmaz; dönem adı aralıktan türer.
- **AC-42.** Yıl varsayılan olarak bugünün yılıdır ve seçilebilir aralık bugünün yılı artı eksi beş yıldır.
- **AC-43.** Dönem numarası ya da yıl seçimi ay alanlarını doldurur; ikisi seçilmedikçe ay alanlarına dokunulmaz.
- **AC-44.** Dönem türü yıllığa çevrilince numara seçicisi kaybolur ve ay alanları değişmez.
- **AC-45.** Çeyrek uyarısı doğrulayıcının hata nesnesine girmez; kayıt uyarıya rağmen tamamlanır.
- **AC-46.** Dördüncü dönemin mevzuat ibaresi yalnız o dönem seçiliyken görünür.
- **AC-47.** Öneri işareti iki dönem türünde de doğrudur ve donmuş görüntüye girmez.
- **AC-48.** Kurum rejiminde geçici dönemde de asgari vergi karşılaştırması yapılır.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** (motor testi, jsdom ya da Electron) sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Kıyas testi (AC-6, AC-7, AC-35) spec öncesi koddan üretilen altın dosyayla geçti: altın geçici dönemi olmayan veriden (ayıklamasız), ikinci veri geçici dönemli ve yeni alanlar ayıklanmış.
- [ ] Tebliğ örneği testi (AC-23) sayısal olarak doğrulandı.
- [ ] Tarama testleri yeşil (oran sabiti, ekran dallanması, yeni alan yokluğu).
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0175-piksel-raporu.json` ve taban raporu `docs/evidence/0175-taban-piksel-raporu.json`); değişen ekranlar `beklenen: "degisti"` artı onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi.
- [ ] Değişen ekranlar sayıldı ve kanıt aracında çizildi: dönem formu (geçici tür seçili, dört dönem listesi, çeyrek uyarısı, dördüncü dönem ibaresi) ve vergi bloğu (tek oran ibaresi, yeni mahsup ibaresi).
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavram `CLAUDE.md`'ye yazıldı: geçici dönemde şahıs tek oran, mahsupta ödenmişlik şartı yalnız yıllıkta.
- [ ] Sürüm notu yazıldı: geçici dönemin vergisi bu sürümden sonra farklı hesaplanır ve **açık (kapanmamış) geçici dönemlerin rakamı güncellemeden sonra kendiliğinden değişir** (canlı hesap); kapanmış dönemler değişmez; **elle girilmiş mahsup tutarları korunur**, otomatik öneri onları ezmez.
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | | |
| **Düzeltme turu sayısı** | | |
| **Bulgu gerçek/gürültü oranı** | / | |
| **Regresyon sayısı** | | |
| **Kaçan hata** | | |

**Bu spec'ten çıkarılan ders:**
