# 0167 — Kâr ve Vergi: dönem kâr zarar özeti ve vergi hesabı

| | |
|---|---|
| **Durum** | Tamamlandı (commit `c8ca620d`; plan `specs/done/0167-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-03 plan turu) |
| **Sahip** | Analist yazdı; geliştirme: Claude |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-03: 33 bulgu (5 Bloklayıcı / 11 Önemli / 17 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (gelir kırılımının tek para birimli sanılması, gider ödemesinin kur farkı, gizlilik taramasının ekrana uygulanabilirliği) |
| **Etkilenen alanlar** | Yeni sekme `karvergi` (Mali İşler grubu); yeni veri bölümü `vergiDonemleri`; yeni ayar alanı `appSettings.vergiAyarlari`; yeni ayar ekranı (Ayarlar › Firma › Vergi Ayarları); gider türüne yeni alan (kâr zarar satırı); yeni saf motor `src/lib/karVergi.js`, rapor kurucusu `src/lib/karVergiRaporu.js`, ekran `src/components/karvergi/`, düğme `src/components/rapor/`; okuma kaynakları `src/lib/aylikRapor.js` (değişmez), `src/lib/gider.js` ve `src/lib/kasa.js` (birer yeni dönem okuyucusu eklenir, R36 ve R37); izin ve menü zinciri `src/components/settings/serverPermissionDefs.js`, `src/lib/permissions.js`, `src/lib/menuGruplari.js`, `electron/serverAuth.cjs`; hatırlatıcı `src/lib/odemeHatirlatma.js` ile Anasayfa kartı (R29/2); `src/components/settings/SettingsTrash.jsx` ve `src/App.jsx` |
| **Bağımlı spec'ler** | 0166 (şirket türü ve tarihli firma kimliği), 0088 (gider türünün maliyet rolü, sekme önkoşulu emsali), 0003 (ödeme hatırlatıcısı), 0043 (Mali İşler menü grubu), 0153/0152 (döviz kuru altyapısı) |

---

## Intent

Müşteri her dönem muhasebesinden bir Excel alıyor: üstte gelir ve gider kalemlerinin karşılıklı toplandığı bir kâr özeti, altta geçici vergi mahsuplu gelir vergisi hesabı ve ödeme takvimi. Bu tablo bugün yalnız muhasebecinin bilgisayarında duruyor. Uygulamada kâr kavramı firma düzeyinde yok (üç ayrı rapor var: Aylık Faaliyet, Gider ve Kasa, Makina Maliyeti), vergi kavramı ise hiç yok. Vergi ödeme tarihleri de kayıtsız: 17 Şubat, 31 Mart ve 31 Temmuz yaklaşırken uygulama kimseyi uyarmıyor.

Bu iş bittiğinde Mali İşler altında **Kâr ve Vergi** adında bir ekran olacak: dönem seçilir, kâr zarar tablosu çizilir, vergi hesaplanır, taksitler ödeme hatırlatıcısına düşer.

QA turunda ölçülen üç şey bu işin şeklini değiştirdi. **Gelir kırılımları tek para birimli değil:** `ftEkle` her kovayı para birimi başına tutuyor ve uygulamanın tek lira çevrimi günün kuruyla çalışıp çevrimdışıyken boş dönüyor, yani faturalı satış toplamı sanıldığı gibi hazır değil (R14/2). **Gider ödemesinin kur farkı diye bir şey yok:** döviz kalem kendi donmuş kuruyla kapanıyor, hesaplanan tek kur farkı tedarikçi avansı kovasının kapanışıdır (R14/4). **Dönemin resmi işçi ücreti toplamı hiçbir motorda yok:** var olan okuyucu tek kalem için çalışıyor, tür kırılımının personel satırı ise çalışan bazlı, yani gizlilik sınırını ekranda değil veride kurmak gerekiyor (R36).

**Uygulama vergi hesaplamıyor, oran uyguluyor.** Bu ayrım bu spec'in omurgasıdır. Matrahı muhasebe verir; uygulama yalnız "matrah × oran" aritmetiğini yapar, geçici vergiyi mahsup eder ve taksitleri takvime koyar. Oranlar koda yazılmaz, kullanıcı tarafından güncellenen ayar verisidir: mevzuat değiştiğinde sürüm çıkmaz. Şirket türü (Şahıs, Ltd, A.Ş.) 2027 geçişiyle değişeceği için tarihlidir ve spec 0166'dan okunur.

---

## Requirements

### A. Vergi ayarları

- **R1.** Vergi oranları Ayarlar'dan girilir ve kullanıcı tarafından güncellenir; koda gömülmez.
- **R1/2.** Tablonun şekli yazılıdır: `{ from, sahis: [{ ustSinir, oran }], kurum: { genel, ihracat, uretim, asgari } }`. `from` geçerlilik başlangıcı (`"YYYY-MM-DD"`), `ustSinir` son dilimde boştur (R6), oranlar yüzdedir (R7).
- **R2.** Oranların şekli şirket türüne göre değişir: **şahıs** için artan oranlı tarife (dilim üst sınırı + oran satırları), **kurum** (Ltd ve A.Ş.) için kazanç türüne göre oranlar (genel, ihracat kazancı, üretim kazancı) ve ayrıca yurt içi asgari vergi oranı.
- **R3.** Ltd ile A.Ş. **aynı oran tablosunu** kullanır: ikisi de kurumlar vergisi mükellefidir, vergi hesabında farkları yoktur. Tür seçimi üçlü kalır (spec 0166), oran tablosu ikilidir.
- **R4.** Oran tabloları **tarihlidir**: her tablonun bir geçerlilik başlangıcı vardır ve bir dönem kendi tarihindeki tabloyu kullanır (dönemin tarihi R8/2'den gelir).
- **R4/2.** Seçim **üç dallıdır ve tek fonksiyonda yazılır**: (1) başlangıcı dönemin tarihine eşit ya da ondan küçük en geç tablo; (2) **ilk tablodan önceki dönem → tablo yok**, vergi hesaplanmaz ve nedeni yazılır; (3) hiç tablo yoksa aynı neden. İkinci dal emsalden **bilinçli sapmadır**: `getKdvRateForDate` ilk dönemin öncesinde ve tarihsiz çağrıda listenin **ilk** dönemini döndürür; ilk oran tablosunu geriye uygulamak yanlış vergi üretir (spec 0166'nın aynı turda açılan kenar dalı kararıyla aynı ders).
- **R5.** Uygulama **hazır oran getirmez**; tablolar boş doğar. Boş tabloyla vergi hesaplanmaz, ekran nedenini yazar.
- **R6.** Şahıs tarifesinde dilimler üst sınıra göre sıralı olmalıdır; son dilimin üst sınırı boştur (üstü).
- **R7.** Oran değerleri yüzde olarak girilir, 0 ile 100 arasındadır.

### B. Dönem kaydı

- **R8.** Dönem bir kayıttır: türü (geçici vergi dönemi ya da yıllık), başlangıç ve bitiş ayı, adı.
- **R8/2.** Dönemin şirket türü ve oran tablosu **bitiş ayının son günüyle** okunur; çevrim 0166'nın `donemSonuGunu` yardımcısından gelir, ikinci bir çevrim yazılmaz. Dönem iki kimlik satırına yayılıyorsa ekran uyarı yazar ve kullanıcı dönemi böler. Beyan, dönem kapanışındaki mükellefiyete göre verilir.
- **R8/3.** Çakışma **tür içinde** engellenir: aynı türden iki dönem aynı ayı paylaşamaz. Türler arası çakışma serbesttir (geçici vergi dönemi yıllık dönemin içindedir) ve ekran geçici dönemin hangi yıllık döneme ait olduğunu yazar; bu bağ geçici vergi mahsubunun (R26) doğrulanabilmesi için gerekir.
- **R8/4.** Dönem adı zorunlu değildir: boşsa türden ve bitiş ayından üretilir ("2026 Yıllık"); girilen ad kırpılır ve en çok **60 karakter**dir.
- **R8/5.** Dönem türünün değerleri tek sabit kümesinde tutulur (`gecici` / `yillik`); ekranlarda dize karşılaştırması yapılmaz (0164 C7 emsali, tarama).
- **R8/6.** Başlangıç ayı bitiş ayından sonra olamaz ve dönem en çok **on iki ay** sürer; aylar ve taksit vadeleri ortak `src/lib/gecerlilik.js`'in `gecerliGunMu`'su ile sınanır (spec 0132 Karar 24), ikinci bir tarih doğrulayıcısı yazılmaz. Geçmiş tarihli vade kabul edilir (R12 geçmiş dönemi istiyor).
- **R9.** Her dönem kendi kâr zarar satırlarını ve vergi hesabını taşır.
- **R10.** Dönem **kapatılabilir**. Kapanan dönem **bütün rakamlarını** kendi içine yazar: kullandığı şirket türü ve oran tablosu, her kâr zarar satırının tutarı, kâr, matrah, hesaplanan vergi ve taksitler. Okuma anında hiçbiri yeniden türetilmez (spec 0136'nın `kapanisMaliyeti` deseni, markör alanı dahil).
- **R10/2.** Kapanmış dönemin donmuş rakamları canlı veriyle karşılaştırılır; fark varsa ekran **"kapanıştan sonra değişen kayıt var"** uyarısı yazar. Yalnız ayarı dondurmak yetmez: kâr ve matrah canlı veriden türüyor, dönem kapandıktan sonra o aya bir gider kalemi girilirse beyan edilmiş rakam sessizce kayardı.
- **R10/3.** Bitiş ayı gelmeden dönem **kapatılamaz** ve nedeni yazılır; dönemi bitmeden dondurmak eksik veriyi kalıcı yapardı.
- **R11.** Kapanmış dönem yeniden açılabilir; açılınca donmuş değerler düşer ve dönem güncel ayarla yeniden hesaplanır.
- **R12.** Geçmiş dönem girilebilir: 2026 (şahıs) dönemi 2027'de de açılıp görülebilir ve kendi türüyle hesaplanır.

### C. Kâr zarar tablosu

- **R13.** Tablo satır satır kurulur; her satırın bir **kaynağı** vardır: uygulamadan gelen (otomatik), kullanıcının girdiği (elle), ya da otomatik gelip elle düzeltilen.
- **R13/2.** Otomatik satır tutarı sıfır olsa da çizilir (muhasebenin tablosu sabit satırlıdır, AC-28'in ruhu); elle satır kullanıcının isteğiyle durur.
- **R14.** Uygulamadan gelen satırlar şunlardır: **satışlar** (yalnız faturalı yurt içi), **yurtdışı satış**, **işçi ücretleri** (yalnız resmi kısım), **alış** (ürün ağacı rollü gider türleri), **genel üretim giderleri**, **genel yönetim giderleri**, **finansman giderleri**, **kambiyo kârı ve zararı** (yalnız tedarikçi avansı kur farkı, R14/4).
- **R14/2.** Gelir satırları kırılımın **TRY kovasından** kurulur; döviz satışlar ayrı bir satırda **kendi para biriminde** listelenir ve lira karşılığı elle girilen satır olur. Uygulama gelir satırını günün kuruyla liraya çevirmez: `ftEkle` her kovayı para birimi başına tutuyor, tek lira çevrimi (`toTL`) günün kurunu (`rates`) kullanıyor ve kur alınamadığında `null` dönüyor. Günün kuru kapanmış bir dönemin kârını her açılışta değiştirir ve R10'un donma vaadiyle çelişir; satış bazında donmuş kuru (`customers.satisKuru`) toplamak ise C4'ün yasakladığı ikinci toplamadır.
- **R14/3.** "Satışlar" satırı **yurt içi** faturalı tipleri toplar (Faturalı Yurtiçi, İhraç Kayıtlı, KDV İstisnalı); "Yurtdışı Satış" yalnız **Faturalı Yurtdışı** kovasıdır. İkisinin toplamının faturalı cironun tamamına eşitliği ekranda yazılır. İki satır çakışamaz: aynı kovayı iki satırda saymak geliri iki kez toplar. İhraç kayıtlı ve KDV istisnalı satışın alıcısı yurt içindedir (satış tipi kayıtta "Faturalı Yurtiçi"dir), ikisi yurtdışı sayılmaz.
- **R14/4.** Kambiyo satırı yalnız **tedarikçi avansı kovasının kapanışındaki** kur farkının dönem toplamıdır (R37). Gider ödemesinde kur farkı doğmaz: döviz kalemin ödemesi `gider.hedefDovizKipi` ile **kalemin donmuş kuruyla** kapanıyor (spec 0153'ün bilinçli tasarımı). Bozdurma ve tahsilat kur farkı elle girilen satırdır (X3, X9).
- **R15.** Elle girilen satırlar şunlardır: **SGK teşvik**, **satıştan iade**, **amortisman**, **dönem sonu stok farkı**, **mali kâr düzeltmeleri** (KKEG, istisna, indirim, geçmiş yıl zararı) ve kullanıcının eklediği serbest satırlar.
- **R15/2.** KKEG satırının yanında uygulamanın hesapladığı kısıtlı kalem KKEG toplamı (`hesaplaGiderRaporu`'nun `kisitli.kkegToplam` alanı) **öneri** olarak gösterilir ve ipucu şunu yazar: kısıtlı kalemlerin indirilemeyen KDV'si gider satırlarının içindedir, buraya ikinci kez yazılmaz. Gider toplamı o tutarı zaten içeriyor (`GIDER_TOPLAMI_CUMLESI`); uyarı olmadan çift sayım sessizdir.
- **R15/3.** Serbest satırın adı zorunludur, kırpılır ve en çok **80 karakter**dir; dönem başına en çok **30 serbest satır** eklenir (spec 0135'in kalem sınırı emsali).
- **R16.** Otomatik bir satır elle değiştirilebilir; değiştirilen satır işaretlenir ve uygulamanın önerdiği rakam yanında gösterilir.
- **R16/2.** Önerilen rakam veri değişince canlı yeniden okunur, düzeltme korunur ve satırda **"öneriye dön"** düğmesi bulunur.
- **R17.** Her satır gelir ya da gider tarafındadır; kâr = toplam gelir − toplam gider.
- **R17/2.** Otomatik satırların tarafı sabittir ve değiştirilemez; yalnız serbest satırın tarafı kullanıcıdan gelir. "Satışlar"ı gider tarafına alan bir tıklama kârı sessizce ikiye katlardı.
- **R18.** Tablo, kapsamadığı iki şeyi açıkça yazar: **faturasız satışlar** ve **elden ödenen ücretler** bu tabloya girmez, tutarları bilgi satırı olarak gösterilir.
- **R18/2.** Gelir motorunun süzmeleri tabloya miras kalır ve üçüncü bilgi satırı olur: `hesaplaAylikRapor` ikinci el devrini (`isResale`) satıştan çıkarır (devir yeni satış değildir, fabrikanın ilk satışı kendi ayında sayılmıştır) ve sahipsiz kayıtları süzüp sayısını döndürür (`sahipsizAdet`). Tablo sahipsiz kayıt sayısını yazar, devir kuralı olduğu gibi kalır.
- **R19.** Gider türleri kâr zarar satırına eşlenir: bir gider türü "alış", "genel üretim", "genel yönetim", "finansman", **"KKEG"** ya da "tabloya girmez" olarak işaretlenir. İşaretlenmemiş tür hiçbir satıra girmez ve sayısı ekranda yazılır. **"KKEG" eşlemesi vergi ve ceza türleri içindir:** o türün kalemleri kâr zarar tablosunun gider tarafına **girmez** ve tutarı KKEG satırına önerilen rakam olarak akar. Vergi ödemesi bugün gider kalemi olarak giriliyor (X12); "genel yönetim"e eşlenirse gelir vergisi kârı azaltır ve kendi matrahını küçültür, bu döngü veri modeliyle kapatılır.
- **R20.** Satır eşlemesi gider türünün **maliyet rolünden ayrı bir kavramdır** (rol makina maliyetine girişi, eşleme kâr zarar tablosundaki yeri belirler).

### D. Vergi hesabı

- **R21.** Vergi matrahı kullanıcının girdiği düzeltme satırlarıyla kârdan türetilir: matrah = kâr + KKEG − istisnalar − indirimler − geçmiş yıl zararları.
- **R22.** Matrah, kullanıcı isterse doğrudan da girilebilir (muhasebe tek rakam veriyorsa).
- **R22/2.** Matrah doğrudan girildiğinde düzeltme satırları kayıtta kalır, salt okunur gösterilir ve ekran "matrah elle girildi, düzeltme satırları hesaba girmiyor" ibaresini yazar; elle değer silinince satırlar yeniden devreye girer.
- **R23.** Hesaplanan vergi = matraha, dönemin şirket türüne göre oran tablosunun uygulanması. Şahısta kademeli tarife, kurumda kazanç türüne göre oran.
- **R24.** Kurumda ayrıca **asgari vergi** hesaplanır ve ikisinin büyüğü ödenecek vergi olur; ekran hangisinin uygulandığını yazar.
- **R24/2.** Asgari verginin **matrahı da kullanıcıdan alınır** (ayrı alan, varsayılan boş); boşsa asgari vergi hesaplanmaz ve nedeni yazılır. Uygulama onu türetmez (C1 ile tutarlı): kurumlar vergisinde asgari vergi farklı bir matrah üzerinden hesaplanır.
- **R25.** Kurumda kazancın türlere ayrılması (üretim, ihracat, genel) **kullanıcı tarafından girilir**; uygulama satış verisinden türetmez.
- **R25/2.** Kazanç türlerinin toplamı matraha **eşit olmak zorundadır**; eşit değilse kayıt reddedilir ve fark yazılır. Aksi hâlde vergi sessizce eksik hesaplanırdı.
- **R26.** Ödenen geçici vergi mahsup edilir; kalan ödenecek vergidir. Varsayılan **otomatiktir**: aynı yılın kapanmış geçici vergi dönemlerinin ödenmiş taksit toplamı, dönem bağıyla (R8/3). Alan elle düzeltilebilir; düzeltilince işaretlenir ve önerilen rakam yanında yazılır (R16'nın deseni). Veri uygulamada var, elle girmek çift kayıt doğururdu; düzeltme hakkı muhasebenin farklı rakam vermesi için gerekli.
- **R27.** Ödenecek vergi taksitlere bölünür; taksit sayısı ve vade tarihleri kullanıcı tarafından girilir ya da düzeltilir.
- **R27/2.** Taksit sayısı **1 ile 24 arasında** tam sayıdır (spec 0021'in 1–60 sınırından dar: vergi taksitleri yılda ikidir). Taksit tutarı da düzeltilebilir, ama tutarlar toplamı ödenecek vergiye eşit olmak zorundadır; fark varsa kayıt reddedilir ve fark yazılır (spec 0024'ün çoklu ödeme doğrulamasının ruhu).
- **R28.** Oran tablosu eksikse vergi hesaplanmaz ve ekran nedenini yazar; kâr zarar tablosu yine çizilir.

### E. Ödeme takvimi ve ekran

- **R29.** Dönemin vergi taksitleri ödeme hatırlatıcısında görünür: vadesi geçmiş ve yaklaşan olarak, bugünkü gider hatırlatmalarıyla aynı eşikle.
- **R29/2.** Vergi taksitleri **dördüncü ve ayrı bir kaynaktır** (spec 0092 emsali): kendi saf kitaplığından gelir, Anasayfa kartında **dördüncü** sayı ve pencerede dördüncü bölüm olarak çizilir, Giderler ekranının "Hatırlatma kapsamı" süzgeci bu bölümü **kapsamaz** (0092 X11 ile aynı karar, ekranda tek satır ibare). `odemeHatirlatmalari` satırlarını yalnız gider kalemlerinin ödeme hedeflerinden kuruyor; vergi dönemini o motora sokmak borç özetini, açık kalemleri ve ekstreleri de etkilerdi.
- **R30.** Taksit ödendi olarak işaretlenir; işaret dönemin kaydında durur.
- **R30/2.** İşaret gider kalemiyle bağ kurmaz: vergi ödemesinin gider kalemi ile dönemin taksiti iki ayrı kayıttır ve ekran bunu tek satırla söyler (X12 ile tutarlı).
- **R31.** Ekran Mali İşler grubunda **Kâr ve Vergi** adıyla yer alır ve kendi izniyle açılır; varsayılanı kapalıdır ve Giderler sekmesini önkoşul tutar.
- **R32.** Şirket türü girilmemişse ekran tablo çizmez, kullanıcıyı Vergi Ayarları'na yönlendirir.
- **R33.** Dönemler yan yana karşılaştırılabilir: en az kâr, matrah ve ödenecek vergi satırlarında.
- **R33/2.** Karşılaştırma en çok **iki dönem**dir; üçüncüsü seçilince en eskisi düşer. Sınır hesap maliyetinden gelir (R39: her dönem on iki gelir motoru çağrısı demek).
- **R34.** Ekran yazdırılabilir; çıktı muhasebenin tablosunun düzenini izler (üstte kâr zarar, altta vergi hesabı ve ödeme planı).
- **R34/2.** Rapor kurucusu ortak sunum modülünün dilini kullanır (`raporSunumu.js`, spec 0059 emsali) ve kendi kaçışlamasını yapar; yerleşim C14'tedir.
- **R35.** Çıktıda ve ekranda **çalışan adı, çalışan bazlı tutar ve resmi/elden ayrıntısı yer almaz**; işçi ücretleri tek toplam satırdır.
- **R36.** `gider.js`'e dönem düzeyinde **tek okuyucu** eklenir (`personelDonemKirilimi(kalemler)` → `{ resmiK, eldenK }`, içinde `personelHedefKurus`'u çağırır) ve `hesaplaGiderRaporu` onu **opt-in** alanla döndürür (spec 0059 ve 0092'nin seçenek deseni; seçeneksiz çıktı birebir eski). Ekran `turKirilimi.calisanlar`'a **hiç dokunmaz**. Bugün dönemin resmi ücret toplamı hiçbir motorda yok: var olan `personelHedefKirilimi` tek kalem için çalışıyor, tür kırılımının personel satırı ise çalışan bazlı (`calisanlar[].resmi/elden/yol/ek`). Gizlilik sınırı böylece veri düzeyinde kurulur ve ekran çalışan listesini hiç görmez.
- **R37.** `kasa.js`'e tedarikçi avansı kur farkının dönem toplamı için **tek okuyucu** eklenir (`kurFarkiToplami(hareketler, giderler, { baslangic, bitis })`); kova yürütmesi (`kovaYurut`, `kovaAdimi`) yeniden yazılmaz, var olan kur farkı okunur. Bugün `kurFarkiK` yalnız `tedarikciEkstresi`'nin içinden, tedarikçi başına okunabiliyor; dönem toplamı yok.
- **R38.** Gider verisinin **yürürlük kapsamı** tabloda zorunlu olarak yazılır: `yururlukKapsami` dönemi kesiyorsa (`durum: "kismi"`) kapsam dışı aralık ve "bu aralıkta gider kaydı yok" cümlesi basılır; dönem bütünüyle yürürlük öncesindeyse (`yururlukOncesi`) vergi bloğu hiç çizilmez. Kapatma engellenmez ama onay metni kapsamı söyler. Uygulamanın gider verisi belirli bir aydan başlıyor: uyarısız bir kâr rakamı yanlış vergi doğurur ve hata dönem kapanınca donar.
- **R39.** Dönemin gelir tarafı aylık motorun sonuçlarının toplanmasıyla kurulur ve toplama **tek yardımcıda** durur (`karVergi.donemGeliri(aylar)`); yalnız kırılım kovaları, para birimi başına toplanır, başka hiçbir alan toplanmaz. `hesaplaAylikRapor` tek ay alıyor, gider motoru aralık alıyor: yıllık dönem on iki, karşılaştırma yirmi dört çağrı demek, bu yüzden sonuç memolanır. Gelir motoruna aralık parametresi eklemek bütün tüketicilerini etkiler ve C4 onu değiştirmeyi yasaklıyor.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Uygulama matrahı kendi türetmez** (R21, R22): kârdan matraha giden yol yalnız kullanıcının girdiği düzeltme satırlarından geçer. Satış, gider ve kovalardan matrah türeten kod yazılamaz (kaynak taraması).
- **C2.** **Oran koda yazılmaz.** Kaynakta vergi oranı sabiti bulunamaz; bütün oranlar ayardan okunur (tarama). Tek istisna yok.
- **C3.** **Tarihli seçim tek kuraldan, kenar dalları ayrı:** sıralama ve seçim ifadesi spec 0166'nın `firmaKimligi` ve `utils.getKdvRateForDate` ile aynıdır (başlangıcı tarihe eşit ya da ondan küçük en geç satır, düz dize karşılaştırması); kenar dalları R4/2'de yazılıdır ve emsalden bilinçli sapar. Dönemin tarihi R8/2'den gelir (bitiş ayının son günü, `donemSonuGunu`). İkinci bir seçim ya da çevrim kuralı yazılmaz.
- **C4.** **Otomatik satırlar var olan motorlardan okunur, yeniden hesaplanmaz:** satış ve fatura tipi kırılımı `hesaplaAylikRapor`'un döndürdüğü kırılımlardan, gider kalemleri `hesaplaGiderRaporu`'nun tür kırılımından, kambiyo kur farkı `kasa.js`'in var olan kova hesabından. `hesaplaAylikRapor` **değişmez**; `gider.js` ve `kasa.js` yalnız birer dönem okuyucusu kazanır (R36, R37) ve var olan hesapları yeniden yazmaz. İkinci bir toplama yazılmaz, **iki gerekçeli istisna dışında:** (1) aylık gelir sonuçlarının dönem için toplanması (R39, tek yardımcı, yalnız kırılım kovaları); (2) R36 ve R37'nin motor içindeki dönem toplamları. İkisi de kaynak taramasında adıyla sayılır.
- **C5.** **Personel satırı tek okuma yolundan:** dönemin resmi ve elden toplamı R36'nın `personelDonemKirilimi` okuyucusundan alınır (içinde `personelHedefKurus`); `resmiTutar`/`eldenTutar` alanları ve `turKirilimi.calisanlar` ekranda hiç okunmaz (tarama).
- **C6.** **Gizlilik sınırı çıktı temelli korunur:** ayırt edici çalışan adı ve tutarıyla üretilen **gerçek çıktı** (HTML) taranır ve hiçbirini taşımaz (spec 0047 emsali, AC-45 bunu zaten söylüyor); işçi ücretleri satırı tek toplamdır. Dosya düzeyinde ad yasağı bu ekrana uygulanamaz: `gider-gizlilik.test.js`'in `YASAKLI` deseni `giderler|tedarikciler|ekOdemeler|resmiTutar|…` adlarını yasaklıyor ve bu ekran gider verisini okumak zorunda; ayrıca `src/components/gider/` altındaki hiçbir dosya yazdırma API'si çağırmıyor, yani R34'ün yazdırması oraya konulamaz (C14).
- **C7.** **Yeni veri bölümü beşli kuralla eklenir:** `vergiDonemleri` için tablo, şema göçü, `BLOB_SECTIONS` + `SECTION_GROUP` + `BOLUM_SEKMELERI`, `MERGE_KEYS` ve App'in birleştirme uygulaması, yedek paketi ve iki `BOLUM_ADLARI` sözlüğü, kimlik sayacı listesi. **Çöp kutusu zincirinin altı halkası da sayılır** (AC-14): `deletedAt` sütunu, `TABLES_WITH_TRASH` (bugün yirmi üç tablo), `SettingsTrash`'in satır türü ve etiketi, App'in `purgeOldTrash` çağrısı (bugün yirmi yedi), geri almada ad çakışması denetimi ve "çöpü boşalt" kolu. Eksik halka ya sessiz veri kaybı ya hiç silinmeyen kayıt demektir (0078 ve 0132'nin dersi).
- **C8.** **Yeni ayar alanı dört nokta kuralıyla:** `appSettings.vergiAyarlari` JSON sütunu, boşken `NULL` ve gövdede anahtar yok; `AYAR_ALAN_SEKMELERI.vergiAyarlari = ["settings"]`; App'in yükleme yolunda alan **açıkça** alınır ve ayar boşalınca anahtar silinmez, değeri `undefined` yapılır (spec 0091 ve 0161'in dersi: yoksa bayat liste korunur, birleştirme onu geri getirir ve sonraki kayıt geri yazar). Alan `disAppSettingsSuz`'un makineye özgü listesine girmez.
- **C9.** **Sekme zinciri spec 0088 emsalini izler:** `ALL_TABS`'a kayıt (bugün on dört sekme), `VARSAYILAN_KAPALI_SEKMELER`'e kimlik, `DEFAULT_USER_TABS`'ta **yer almaz**, `MENU_GRUPLARI`'nın `mali` grubuna beşinci çocuk, sunucuda `SEKME_ON_KOSULLARI = { karvergi: ["gider"] }` ve okunan bölümlerin `BOLUM_SEKMELERI` eşlemesine `"karvergi"`. **İstemci kapısı ayrıca yazılır:** `permissions.gorunurSekmeler`'in `kasaSuz` süzgeci sunucudaki önkoşulun aynasıdır ve yeni sekme oraya da eklenir (0088 R2 emsali); yoksa sekme istemcide Giderler olmadan da çizilirdi.
- **C10.** **Kapanan dönem donar** (R10): kullanılan tür ve oran tablosu **ile bütün rakamlar** (satır tutarları, kâr, matrah, hesaplanan vergi, taksitler) dönemin kaydına yazılır; okuma anında hiçbiri yeniden türetilmez (spec 0136 ve 0153 deseni). Donmuş rakam canlı veriyle karşılaştırılır ve fark uyarı doğurur (R10/2).
- **C11.** Vergi tutarlarının bütün hesapları **kuruş tamsayısıyla** yapılır (`gider.kurus` ailesi); float toplama yasaktır.
- **C12.** Ekran satır hesabı yazmaz: kâr, matrah, vergi ve taksit dağıtımı saf motorda (`src/lib/karVergi.js`) hesaplanır, bileşen yalnız çizer (kaynak taraması).
- **C13.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C14.** **Yerleşim kuralı** (C6'nın sonucu, 0047 emsali): saf motor `src/lib/karVergi.js`, rapor kurucusu `src/lib/karVergiRaporu.js`, ekran `src/components/karvergi/`, yazdırma düğmesi `src/components/rapor/`. Hiçbiri `src/components/gider/` altına konmaz (o klasör yazdırma API'si çağıramaz) ve `printTemplates.js` ile `raporSunumu.js`'e gider alanı adı sızdırılmaz.

### KAPSAM DIŞI

- **X1.** Amortisman modülü (duran varlık kaydı, amortisman tablosu, aylık pay) — *neden:* Takım Yöneticisi'nin 2026-12-03 kararı; tabloya elle girilen tek satır olarak girer.
- **X2.** Hammadde stok takibi ve dönem sonu stok değerlemesi — *neden:* aynı karar; "dönem sonu stok farkı" elle girilen tek satırdır.
- **X3.** Dönem sonu döviz değerlemesi (31 Aralık'ta açık alacak ve borçların yeniden değerlenmesi) — *neden:* muhasebe alanı; kambiyo satırının bu kısmı elle girilir.
- **X4.** Kazancın üretim, ihracat ve genel diye uygulamada ayrıştırılması — *neden:* bu bir muhasebe hesabıdır, satış verisinden türetilemez (R25).
- **X5.** Beyanname üretimi, GİB formatı, e-beyanname gönderimi — *neden:* muhasebenin yasal işi; uygulama belge üretmez.
- **X6.** KDV beyanı ve KDV hesabı — *neden:* uygulamada zaten var (KDV karşılaştırması) ve bu tablonun konusu değil.
- **X7.** Satıştan iadenin otomatikleşmesi — *neden:* spec 0171; o güne kadar elle satır.
- **X8.** SGK teşvikinin otomatikleşmesi — *neden:* spec 0170; o güne kadar elle satır.
- **X9.** Tahsilat kur farkının otomatikleşmesi — *neden:* spec 0169; `payments` tablosunda kur alanı yok.
- **X10.** Geçmiş yıl zararlarının yıldan yıla taşınması ve otomatik mahsubu — *neden:* mahsup sırası ve süresi mevzuat konusudur; tek satır olarak elle girilir.
- **X11.** İki mükellefin verisinin ayrılması — *neden:* spec 0166 X1 ile aynı karar.
- **X12.** Vergi tutarının kasaya ödeme hareketi olarak yazılması — *neden:* vergi ödemesi bugün de gider kalemi olarak giriliyor; iki yoldan girilmesi çift sayım doğurur. Hatırlatıcı yalnız uyarır.

---

## Context

**Üç rapor var, firma kârı yok.** Aylık Faaliyet Raporu gelir tarafını (`hesaplaAylikRapor`), Aylık Gider ve Kasa Raporu gider ve kasa tarafını (`giderKasaRaporu`), Makina Maliyeti ekranı parti ve model bazında standart maliyeti veriyor. Hiçbiri "bu dönemde firma ne kazandı" sorusunu cevaplamıyor.

**Satış tarafı hazır ve kırılımlı.** `aylikRapor.js` satışları fatura tipine göre zaten ayırıyor: `ftEkle` her satışı `satisTipiSecimi` ile çözüp kovalara koyuyor, `FT_SIRA` sırasıyla `ftSirali` dört kırılım döndürüyor: `makinaFaturaKirilimi`, `extraKalipFaturaKirilimi`, `yedekKargoFaturaKirilimi`, `servisFaturaKirilimi`. Her giriş `{ faturaTipi, net, kdv, adet }` ve faturalı tipler dört: Faturalı Yurtiçi, Faturalı Yurtdışı, İhraç Kayıtlı, KDV İstisnalı (`isFaturali` tek kural). Toplam ciro (`ciroNet`) faturasızı da içerdiği için doğrudan kullanılamaz (R18'in kaynağı).

**Ama kırılım tek para birimli değil** (QA turunda düzeltilen iddia; spec'in ilk hâli "yeni bir hesap gerektirmiyor" diyordu). `ftEkle` her kovayı **para birimi başına** tutuyor (`{ net: { TRY, USD, EUR }, kdv: {…}, adet }`); raporun tek lira çevrimi `toTL` ve girdisi `rates`, yani API'den gelen **günün** kuru, `ratesErr` hâlinde `null` (o zaman `ciroNetTL` de `null`). Yani kapanmış bir dönemin kârı bugünün kuruyla çevrilir ve kur alınamadığında gelir satırı hiç üretilemez. Her satışın donmuş kuru kayıtta var (`customers.satisKuru`) ama kırılım para birimlerini topladığı için satıra ulaşılamıyor. R14/2 bu yüzden gelir satırlarını TRY kovasından kuruyor.

**İki motorun pencere şekli farklı.** `hesaplaAylikRapor(veri, "YYYY-MM")` tek ay alıyor (`ayIci` dize öneki karşılaştırması), `hesaplaGiderRaporu(veri, { baslangic, bitis })` aralık alıyor. Yıllık dönemin gelir tarafı on iki çağrı, karşılaştırması yirmi dört çağrı demek ve her çağrı bütün müşteri, servis, Extra Kalıp ve kargo dizilerini geziyor (R39, R33/2).

**Gider tarafı tür kırılımı veriyor ama satır eşlemesi yok.** `hesaplaGiderRaporu` `turKirilimi` döndürüyor (`gider.js:1343`): satır başına `{ turId, ad, davranis, toplam, adet }`, tutarlar **lirada** ve tek para biriminde (döviz kalemin `tutar`'ı spec 0153'ten beri donmuş lira karşılığıdır). Personel satırı ayrıca `calisanlar[]` taşıyor (`ad`, `resmi`, `elden`, `yol`, `ek`), yani C6'nın koruduğu veri kırılımın içinde: bu yüzden ekran o alana hiç dokunmaz (C5, R36).

**Gider toplamı vergi matrahı değildir ve uygulama bunu kendi yazıyor.** `GIDER_TOPLAMI_CUMLESI`: "Gider toplamlarına KDV hariç tutar girer; kısıtlı kalemlerde indirilemeyen KDV de eklenir"; `VERGI_MATRAHI_NOTU` aynı şeyi KKEG ve amortisman için söylüyor. Yani kısıtlı kalemlerin indirilemeyen KDV'si gider satırlarının **içinde** ve rapor nesnesi `kisitli.kkegToplam`'ı ayrıca döndürüyor; aynı tutarı KKEG satırına ikinci kez yazmak matrahı iki kez düzeltirdi (R15/2). Gider türünün `maliyetRolu` üç değerli (`makinaStandartMaliyet.js:19`): `urunAgaci` (ürün ağacından gelir), `genel` (genel gider havuzuna girer), `yok` (maliyete girmez). Bu rol **makina maliyetine girişi** belirliyor; muhasebenin tablosundaki "Genel Üretim Giderleri" ile "Genel Yönetim Giderleri" ayrımı bugün hiçbir alanda yok. R19'un yeni alanı bu yüzden gerekiyor ve R20 iki kavramın karışmamasını şart koşuyor.

**Personel ayrımı kalem düzeyinde hazır, dönem düzeyinde yok** (QA turunda düzeltilen iddia). Gider motoru personel kaleminin resmi ve elden kısmını ayrı tutuyor (`personelHedefKurus`, `gider.js:165`): `resmiK` = `resmiTutar` + ek ödemelerin resmi kısmı, `eldenK` = `eldenTutar` + yol parası + ek ödemelerin elden kısmı. Ama `personelHedefKirilimi(k, hedef, ayrim)` **tek kalem** için tek hedefin `{ maasK, ekOdemeK }`'sını döndürüyor; dönemin toplamı için kalemleri gezip hedef başına toplamak gerekir, bu da C4'ün yasağıdır. Tek alternatif olan `turKirilimi`'nin personel satırı ise çalışan bazlı. R36 bu yüzden motora dönem düzeyinde bir okuyucu ekliyor. Muhasebenin "İşçi Ücretleri" satırı resmi kısımdır; elden kısım R18'in ikinci bilgi satırıdır.

**Kambiyonun yarısı hazır.** Gider kaleminin döviz kuru donuyor (spec 0153: `kalemParaBirimi`, `kalemKurMetni`), ödeme hareketinin kuru kayıtlı (spec 0152: `hesap_hareketleri` `dovizTutar`, `kur`, `paraBirimi`), tedarikçi avansı kovasında kur farkı **hesaplanıyor** (`kasa.js:788-810`, `kurFarkiK`) ve spec 0155'ten beri ekstrede satır olarak görünüyor. Eksik olan bu farkların dönem toplamı: `kurFarkiK` yalnız `tedarikciEkstresi`'nin içinden, tedarikçi başına okunabiliyor (R37).

**Gider ödemesinde kur farkı doğmuyor** (QA turunda düzeltilen iddia). Döviz kalemin ödemesi `gider.hedefDovizKipi` ile **kalemin donmuş kuruyla** kapanıyor (`gider.js:99`), yani kalem ile ödeme arasında fark oluşmuyor; spec 0153'ün bilinçli tasarımı. Hesaplanan tek kur farkı tedarikçi avansı kovasının kapanışıdır (R14/4). Satış tarafı ise yarım: satışın kuru kayıtlı (`customers.satisKuru`), **tahsilatın kuru kayıtlı değil** (`payments` tablosunun kolonları: id, customer_id, tarih, tutar, currency, note, yontem, vadeTarihi, tahsilEdildi, taksitSayisi, kartKomisyonu, deletedAt, hesapId). Bu yüzden kambiyo satırı karma: otomatik kısmı gider tarafından, kalanı elle (X9, spec 0169).

**Tarihli oranın emsali uygun, iki kenar dalı değil.** `utils.getKdvRateForDate(dateStr, kdvRates)` (`utils.js:341`) `[{ from, rate }]` listesini sıralayıp tarihe uyan dönemi seçiyor; `SettingsKdv.jsx` kullanıcıya dönem ekletiyor, siliyor, bugünkü oranı ayrıca gösteriyor. Vergi oran tablosu aynı şeklin bir nesne taşıyan hâlidir (C3, R1/2). **Emsalin kenar dalları kopyalanamaz:** `let applicable = sorted[0]` ile başlıyor, yani tarih ilk dönemin öncesindeyse ya da boşsa varsayılana değil **ilk döneme** düşüyor. Oran tablosunda bu yanlış: ilk tabloyu geriye uygulamak yanlış vergi üretir (R4/2; spec 0166'nın kenar dalı kararıyla aynı ders).

**Gider verisi belirli bir aydan başlıyor.** `yururlukKapsami({ baslangic, bitis }, yururlukAy)` dönemi kesiyor: bütünüyle yürürlük öncesindeyse `{ durum: "oncesi" }` ve motor boş dönüyor, kısmen öncesindeyse `{ durum: "kismi", etkinBaslangic, kapsamDisi: { baslangic, bitis } }`. Yürürlük ayı 2026-09 ise 2026 yıllık döneminin sekiz ayında gider yok; uyarısız bir kâr rakamı yanlış vergi doğurur ve hata dönem kapanınca donar (R38).

**Sekme eklemenin emsali spec 0088.** `ALL_TABS` (`src/components/settings/serverPermissionDefs.js:8`) on dört sekme tutuyor; `maliyet` satırının yorumu kuralı yazıyor: "kendi izni, varsayılan kapalı, Giderler önkoşul". Sunucu tarafında `SEKME_ON_KOSULLARI = { maliyet: ["gider"] }` (`electron/serverAuth.cjs:243`) ve `etkinSekmeler` bu önkoşulu uyguluyor. Menü grubu `MENU_GRUPLARI` (`src/lib/menuGruplari.js`) `mali` grubunda dört çocuk tutuyor: `finance`, `gider`, `kasa`, `maliyet`. Beşinci çocuk eklenecek. **İstemcide ikinci bir kapı var:** `permissions.gorunurSekmeler`'in `kasaSuz` süzgeci (`permissions.js:38-41`) sunucudaki önkoşulun aynasıdır ve `maliyet` satırını orada süzüyor; yeni sekme oraya da eklenmeli (C9).

**Ödeme hatırlatıcısı yalnız gider kalemi okuyor.** `odemeHatirlatmalari(giderler, { turler, tedarikciler, yururlukAy, esikGun, beyanAyari }, bugun)` (`odemeHatirlatma.js:104`) satırlarını yalnız gider kalemlerinin ödeme hedeflerinden kuruyor; Anasayfa kartı üç sayı, pencere üç bölüm çiziyor (spec 0092 ile kapsam bitişi eklendi). Vergi dönemini o motora sokmak borç özetini, açık kalemleri ve ekstreleri de etkilerdi; bu yüzden dördüncü kaynak **ayrı** kitaplıktan gelir (R29/2).

**Donma deseni tanıdık.** Spec 0136 kapanan partinin maliyetini donduruyor (`kapanisMaliyeti` JSON, markör alanı), 0153 kalemin kurunu donduruyor. Kapanan vergi döneminin türü ve oran tablosu aynı biçimde saklanır (C10).

**Gizlilik sınırı yazılı ve testli ama bu ekrana dosya düzeyinde uygulanamaz.** `gider-gizlilik.test.js`'in `YASAKLI` deseni `resmiTutar|eldenTutar|calisanAd|giderler|giderTanimlari|tedarikciler|ekOdemeler|…` adlarını **dosya düzeyinde** yasaklıyor ve `printTemplates.js`, `raporSunumu.js`, `aylikRapor.js`, `SettingsExport.jsx`'e uyguluyor; ayrıca `src/components/gider/` altındaki hiçbir dosya `appPrint|printHtml|downloadCSV|XLSX|writeFile` çağırmıyor. Bu ekran gider verisini okumak zorunda ve R34 yazdırma istiyor, yani iki denetim de harfiyen uygulanamaz. Spec 0047 aynı çatışmayı **çıktı temelli** garantiyle çözdü (üretilen HTML ayırt edici ad ve tutarla taranır) ve kurucuyu `giderRaporu.js`'e, düğmeyi `src/components/rapor/`'a koydu; bu iş aynı yerleşimi izler (C6, C14). Spec 0060'ta sınır "tür bazında evet, kişi bazında hayır" diye çizilmişti; o sınır aynen geçerli.

**Takvim:** müşterinin elindeki tabloya göre yıllık beyan Mart'ta veriliyor ve vergi Mart ile Temmuz'da iki taksitte ödeniyor; geçici verginin son taksidi Şubat'ta. Ekranın Mart'tan önce hazır olması, 2026 döneminin uygulamada görülebilmesi için gerekiyor.

### QA turunda ölçülenler (2026-12-03)

Bütün ölçümler `0d549edb` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Dört fatura tipi kırılımı | `makinaFaturaKirilimi`, `extraKalipFaturaKirilimi`, `yedekKargoFaturaKirilimi`, `servisFaturaKirilimi` var; `FT_SIRA` altı kova (dört satış tipi + İhraç Kayıtlı + KDV İstisnalı) |
| B | Kovaların şekli | `ftEkle` para birimi başına tutuyor: `{ net: { TRY, USD, EUR }, kdv: {…}, adet }`; spec'in "tek hesap gerektirmiyor" iddiası eksikti (R14/2) |
| C | Lira çevrimi | Tek yol `toTL`, girdisi `rates` (API'den günün kuru); `ratesErr`'de `null` ve `ciroNetTL` de `null` |
| D | Faturalı tipler | Dört: Faturalı Yurtiçi, Faturalı Yurtdışı, İhraç Kayıtlı, KDV İstisnalı; tek kural `isFaturali` (`utils.js:326`) |
| E | İki motorun penceresi | `hesaplaAylikRapor` tek ay (`ayIci` dize öneki), `hesaplaGiderRaporu` aralık (`{ baslangic, bitis }`): yıllık dönem on iki gelir çağrısı (R39) |
| F | `turKirilimi` | `{ turId, ad, davranis, toplam, adet }`, tutarlar lirada; personel satırı ayrıca çalışan bazlı `calisanlar[]` (`ad`, `resmi`, `elden`, `yol`, `ek`) |
| G | Personel okuyucusu | `personelHedefKirilimi(k, hedef, ayrim)` **tek kalem** için çalışıyor; dönem toplamı hiçbir motorda yok (R36) |
| H | Gider toplamı | `GIDER_TOPLAMI_CUMLESI` ve `VERGI_MATRAHI_NOTU`: kısıtlı kalemlerin indirilemeyen KDV'si toplamın içinde, `kisitli.kkegToplam` ayrıca dönüyor (R15/2) |
| I | Kur farkı | `kurFarkiK` yalnız `kasa.kovaAdimi`'nda (tedarikçi avansı kovası kapanışı) ve yalnız `tedarikciEkstresi`'nin içinden, tedarikçi başına okunuyor; dönem toplamı yok (R37) |
| J | Gider ödemesi | `hedefDovizKipi` (`gider.js:99`) kalemin donmuş kurunu döndürüyor: ödeme kalemi kendi kuruyla kapatır, kur farkı doğmaz (R14/4) |
| K | Yürürlük kapsamı | `yururlukKapsami` `oncesi` ve `kismi` durumlarını `kapsamDisi` aralığıyla döndürüyor; dönem yürürlükten önce başlıyorsa gider verisi eksik (R38) |
| L | Maliyet rolü | `MALIYET_ROLU` üç değer (`urunAgaci`, `genel`, `yok`); kâr zarar satırı ayrı kavram, iddia doğru (R20) |
| M | `payments` sütunları | On üç sütun (id, customer_id, tarih, tutar, currency, note, yontem, vadeTarihi, tahsilEdildi, taksitSayisi, kartKomisyonu, deletedAt, hesapId): **kur alanı gerçekten yok**, iddia doğru |
| N | Emsalin kenar dalları | `getKdvRateForDate` ilk dönemin öncesinde ve tarihsiz çağrıda **ilk dönemi** döndürüyor; oran tablosunda kopyalanamaz (R4/2) |
| O | İzin listeleri | `ALL_TABS` on dört sekme, `maliyet` satırının yorumu kuralı yazıyor; `VARSAYILAN_KAPALI_SEKMELER` üç kimlik; `DEFAULT_USER_TABS`'ta gider ve kasa bilinçli yok |
| P | Sunucu önkoşulu | `SEKME_ON_KOSULLARI = { maliyet: ["gider"] }` (`serverAuth.cjs:243`) ve `etkinSekmeler` onu uyguluyor, iddia doğru |
| Q | İstemci kapısı | `permissions.gorunurSekmeler`'in `kasaSuz` süzgeci (`permissions.js:38`) önkoşulun aynası; C9'da sayılmamıştı |
| R | Menü grubu | `MENU_GRUPLARI` `mali` grubunda dört çocuk (`finance`, `gider`, `kasa`, `maliyet`), iddia doğru |
| S | Hatırlatıcı | `odemeHatirlatmalari(giderler, …)` yalnız gider kalemi okuyor; kart üç sayı, pencere üç bölüm (R29/2) |
| T | Gizlilik taraması | `YASAKLI` deseni `giderler`, `tedarikciler`, `ekOdemeler`, `resmiTutar` adlarını dosya düzeyinde yasaklıyor; `src/components/gider/` yazdırma API'si çağıramıyor (C6, C14) |
| U | Spec 0166 | `firmaKimligi(factory, tarih, yedek, bugun)`, `vergiRejimi(tur)` (Ltd ve A.Ş. → kurum) ve `donemSonuGunu(donem)` dışa veriliyor: C3, R3 ve R8/2 karşılanıyor |
| V | Çöp zinciri | `TABLES_WITH_TRASH` yirmi üç tablo, App'te `purgeOldTrash` yirmi yedi çağrı; C7 bu halkaları saymıyordu |
| W | Ayar zinciri | `AYAR_ALAN_SEKMELERI` on üç alan; `disAppSettingsSuz` yalnız makineye özgü alanları düşürüyor; `karVergi`, `vergiAyarlari`, `karvergi` adları kaynakta yok (çakışma yok) |
| X | Rapor süzmeleri | `hesaplaAylikRapor` `isResale` satışları çıkarıyor ve `sahipsizHaric` ile sahipsiz kayıtları süzüp `sahipsizAdet` döndürüyor (R18/2) |

### QA turunda verilen kararlar (2026-12-03)

**Bloklayıcı**

1. **Gelir satırları TRY kovasından kurulur, döviz satış ayrı satırda** (R14/2) — *neden:* kırılım para birimi başına tutuluyor ve tek lira çevrimi günün kuruyla çalışıp çevrimdışıyken boş dönüyor; günün kuru kapanmış dönemin kârını her açılışta değiştirir, satış bazında donmuş kur toplamak ise C4'ün yasağıdır.
2. **"Satışlar" yurt içi faturalı tipleri toplar, "Yurtdışı Satış" yalnız Faturalı Yurtdışı'dır** (R14/3) — *neden:* iki satır aynı kovayı sayarsa gelir iki kez toplanır; ihraç kayıtlı ve KDV istisnalı satışın alıcısı yurt içindedir.
3. **Dönemin personel kırılımı için motora tek okuyucu eklenir** (R36, C5) — *neden:* bugün dönem toplamı hiçbir motorda yok, tek alternatif çalışan bazlı kırılımdır ve gizlilik sınırı ekranda değil veride kurulmalı.
4. **Kambiyo satırı yalnız tedarikçi avansı kur farkıdır, dönem toplamı için tek okuyucu eklenir** (R14/4, R37, AC-24) — *neden:* döviz kalem kendi donmuş kuruyla kapanıyor, gider ödemesinde kur farkı doğmuyor; var olmayan bir hesabı kriter yapmak geliştiriciyi yeni mekanizma yazmaya ya da kriteri atlamaya zorlar.
5. **Yürürlük kapsamı tabloda zorunlu yazılır** (R38) — *neden:* gider verisi belirli bir aydan başlıyor; uyarısız kâr rakamı yanlış vergi doğurur ve hata dönem kapanınca donar.

**Önemli**

6. **Aylık gelir sonuçlarının toplanması C4'ün gerekçeli istisnası, tek yardımcıda ve memolu** (R39, C4) — *neden:* gelir motoruna aralık eklemek bütün tüketicilerini etkiler ve C4 onu değiştirmeyi yasaklıyor; toplamayı adıyla izinli kılmak tek dürüst yol.
7. **KKEG satırının yanında uygulamanın hesapladığı tutar öneri olarak gösterilir ve ipucu yazılır** (R15/2) — *neden:* gider toplamı indirilemeyen KDV'yi zaten içeriyor, uyarı olmadan çift sayım sessizdir.
8. **Gizlilik garantisi çıktı temelli, yerleşim kuralı yazılı** (C6, C14) — *neden:* dosya düzeyinde ad yasağı gider verisi okuyan bir ekranda hiç geçmez ve `src/components/gider/` yazdırma API'si çağıramaz; 0047 aynı çatışmayı bu yerleşimle çözdü.
9. **Vergi taksitleri dördüncü ve ayrı kaynak; kart dört sayı, Giderler süzgeci kapsamaz** (R29/2) — *neden:* vergi dönemini gider motoruna sokmak borç özetini, açık kalemleri ve ekstreleri de etkilerdi.
10. **Gider türü eşlemesine "KKEG" değeri eklenir** (R19, R30/2) — *neden:* vergi ödemesi gider kalemi olarak giriliyor; "genel yönetim"e eşlenirse gelir vergisi kendi matrahını küçültür, döngü veri modeliyle kapatılır.
11. **Dönemin türü bitiş ayının son günüyle okunur** (R8/2, C3) — *neden:* beyan dönem kapanışındaki mükellefiyete göre verilir; 0166'nın `donemSonuGunu` yardımcısı kullanılırsa ikinci bir çevrim doğmaz.
12. **Oran tablosunun şekli ve seçimin üç dalı yazılır** (R1/2, R4/2) — *neden:* emsalin kenar dalı ilk tabloyu geriye uygular ve yanlış vergi üretir; 0166 turunda aynı dal bloklayıcıydı.
13. **Çakışma tür içinde engellenir, türler arası bağ yazılır** (R8/3) — *neden:* geçici vergi mahsubu ancak dönem ilişkisi belliyse doğrulanabilir.
14. **Ödenen geçici vergi otomatik gelir ve düzeltilebilir** (R26) — *neden:* veri uygulamada var, elle girmek çift kayıt doğurur; düzeltme hakkı muhasebenin farklı rakam vermesi için gerekli.
15. **Kapanışta bütün rakamlar donar ve sonradan değişen kayıt uyarılır** (R10, R10/2, C10) — *neden:* kâr ve matrah canlı veriden türüyor, yalnız ayarı dondurmak beyan edilmiş rakamı korumaz; 0136 bu sorunu bu desenle çözdü.
16. **Çöp kutusu zincirinin altı halkası C7'ye yazılır** (C7) — *neden:* eksik halka ya sessiz veri kaybı ya hiç silinmeyen kayıt demek.

**Küçük**

17. **Ad kuralları** (R8/4, R15/3) — *neden:* dönem adı türden üretilebilir, serbest satırın adı zorunlu ve sınırlı olmalı (0135'in kalem sınırı emsali).
18. **Dönem türü sabit kümede** (R8/5) — *neden:* üçüncü bir tür eklenince tek yer güncellenir (0164 C7 emsali).
19. **Tarih denetimi ortak modülden** (R8/6) — *neden:* `gecerlilik.js` tam bu iş için açıldı (0132 Karar 24), ikinci bir doğrulayıcı gereksiz.
20. **Bitiş ayı gelmeden dönem kapatılamaz** (R10/3) — *neden:* dönemi bitmeden dondurmak eksik veriyi kalıcı yapar.
21. **Otomatik satırın tarafı değişmez** (R17/2) — *neden:* "Satışlar"ı gider tarafına alan bir tıklama kârı sessizce ikiye katlar.
22. **"Öneriye dön" düğmesi** (R16/2) — *neden:* düzeltme kalıcıdır, kullanıcı önerilen rakama dönemezse satır sonsuza kadar elle kalır.
23. **Sıfır tutarlı otomatik satır çizilir** (R13/2) — *neden:* muhasebenin tablosu sabit satırlıdır, AC-28'in ruhu.
24. **Taksit sayısı 1–24 ve tutar toplamı ödenecek vergiye eşit** (R27/2) — *neden:* vergi taksitleri yılda ikidir; eşitlik şartı olmadan taksit toplamı vergiden sapar.
25. **Matrah elle girilince düzeltme satırları salt okunur** (R22/2) — *neden:* satırların sessizce yok sayılması kullanıcıya iki farklı matrah gösterirdi.
26. **Asgari verginin matrahı da kullanıcıdan** (R24/2) — *neden:* kurumlar vergisinde asgari vergi farklı bir matrah üzerinden hesaplanır; uygulama türetmez (C1).
27. **Kazanç türlerinin toplamı matraha eşit** (R25/2) — *neden:* aksi hâlde vergi sessizce eksik hesaplanır.
28. **Karşılaştırma en çok iki dönem** (R33/2) — *neden:* her dönem on iki gelir motoru çağrısı demek.
29. **Rapor ortak sunum dilini kullanır, kanıt eşlemesi DoD'ye eklenir** (R34/2, Definition of Done) — *neden:* 0059 emsali; eşleme kaydı güncellenmezse `tasarim-kaynak` testi kırılır (0164 emsali).
30. **İzin zincirinin istemci tarafı C9'a yazılır** (C9) — *neden:* sunucudaki önkoşulun aynası istemcide ayrı bir süzgeçtir, yazılmazsa sekme Giderler olmadan da çizilir.
31. **Rapor süzmeleri bilgi satırı olur** (R18/2) — *neden:* ikinci el devri ve sahipsiz kayıtlar tabloya miras kalıyor, kullanıcı farkı görmeli.
32. **Etkilenen alanlar genişletildi** (başlık tablosu) — *neden:* hatırlatıcı, izin ve menü zinciri ile çöp kutusu dosyaları listede yoktu.
33. **Sürüm notu ve C8 iki maddeyle tamamlandı** (C8, Definition of Done) — *neden:* bölümü göndermeyen eski istemcinin yazımı listeyi silmemeli (0138'in dersi), boşalan ayar `undefined` yazılmalı (0091 ve 0161'in dersi).

### QA turu karar kaydı (2026-12-03)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Gelir satırları TRY kovasından | R14/2, AC-52, AC-53 |
| 2 | Bloklayıcı | Satışlar ile yurtdışı satış ayrıldı | R14/3, AC-15, AC-16, AC-54 |
| 3 | Bloklayıcı | Dönem personel okuyucusu | R36, C5, AC-18, AC-55 |
| 4 | Bloklayıcı | Kambiyo yalnız avans kur farkı | R14/4, R37, AC-24, AC-56 |
| 5 | Bloklayıcı | Yürürlük kapsamı uyarısı | R38, AC-57 |
| 6 | Önemli | Aylık toplama gerekçeli istisna | R39, C4, AC-58 |
| 7 | Önemli | KKEG önerisi ve ipucu | R15/2, AC-59 |
| 8 | Önemli | Gizlilik çıktı temelli, yerleşim | C6, C14, AC-60 |
| 9 | Önemli | Vergi taksitleri dördüncü kaynak | R29/2, AC-61 |
| 10 | Önemli | Eşlemeye KKEG değeri | R19, R30/2, AC-62 |
| 11 | Önemli | Tür bitiş ayının son günüyle | R8/2, C3, AC-63 |
| 12 | Önemli | Oran tablosunun şekli ve üç dal | R1/2, R4/2, AC-64 |
| 13 | Önemli | Çakışma tür içinde | R8/3, AC-65 |
| 14 | Önemli | Geçici vergi otomatik | R26, AC-34, AC-66 |
| 15 | Önemli | Kapanışta bütün rakamlar donar | R10, R10/2, C10, AC-11, AC-67, AC-68 |
| 16 | Önemli | Çöp zinciri C7'de | C7, AC-69 |
| 17 | Küçük | Ad kuralları | R8/4, R15/3, AC-70 |
| 18 | Küçük | Dönem türü sabit küme | R8/5, AC-71 |
| 19 | Küçük | Tarih denetimi | R8/6, AC-72 |
| 20 | Küçük | Bitiş gelmeden kapatılamaz | R10/3, AC-73 |
| 21 | Küçük | Otomatik satırın tarafı sabit | R17/2, AC-74 |
| 22 | Küçük | Öneriye dön | R16/2, AC-75 |
| 23 | Küçük | Sıfır tutarlı satır çizilir | R13/2, AC-76 |
| 24 | Küçük | Taksit sayısı ve tutar toplamı | R27/2, AC-77 |
| 25 | Küçük | Matrah elle girilince satırlar salt okunur | R22/2, AC-78 |
| 26 | Küçük | Asgari verginin matrahı | R24/2, AC-33, AC-79 |
| 27 | Küçük | Kazanç toplamı matraha eşit | R25/2, AC-80 |
| 28 | Küçük | Karşılaştırma iki dönem | R33/2, AC-81 |
| 29 | Küçük | Rapor dili ve kanıt eşlemesi | R34/2, AC-82, Definition of Done |
| 30 | Küçük | İstemci sekme kapısı | C9, AC-41 |
| 31 | Küçük | Rapor süzmeleri bilgi satırı | R18/2, AC-83 |
| 32 | Küçük | Etkilenen alanlar genişledi | Başlık tablosu |
| 33 | Küçük | Sürüm notu ve C8 | C8, AC-84, Definition of Done |

### Plan turunda verilen kararlar (2026-12-03)

Takım Yöneticisi planın bütün önerilerini kabul etti.

34. **KKEG eşlemeli tür gider tarafında kendi satırında, aynı tutar KKEG düzeltmesine önerilir** (R19, R15/2, AC-62) — *neden:* tür gider tarafından tamamen çıkarılıp bir de KKEG düzeltmesine önerilirse kâr zaten yüksektir ve matrah ikinci kez büyür (çift sayım). Ticari kârda vergi ödemesi gerçekten giderdir ve mali kâra eklenir; matrahta net etki sıfır, R19'un döngüsü de kapanır (vergi kendi matrahını küçültmez). AC-62 buna göre yeniden yazıldı.
35. **Alış satırı yalnız kâr zarar eşlemesinden; rol yalnız öneridir** (R14, R20, AC-19, AC-23) — *neden:* AC-19 rolden, AC-23 rolden bağımsızlık istiyordu. Eşlemesi boş ve rolü "ürün ağacından gelir" olan türün seçicisi "Alış"ı öneri olarak gösterir, kaydetmez.
36. **Personel davranışlı tür eşlenmez** (R14, R36) — *neden:* ücret iki satırda sayılırdı; "İşçi ücretleri" satırı R36 okuyucusundan otomatiktir. SGK ve öteki davranışlar sıradan eşlemeyle.
37. **Döviz satışların lira karşılığı tek elle satır** (R14/2, AC-52, AC-54) — "Döviz satışların TL karşılığı" gelir tarafında; altında tip ve para birimi başına tutarlar bilgi olarak, öneri rakamı yok. AC-54'ün eşitliği TRY kovası üzerinden (Satışlar + Yurtdışı Satış = faturalı TRY toplamı).
38. **Kambiyo iki otomatik satır** (R14/4, R17/2, AC-24) — "Kambiyo kârı" gelir, "Kambiyo zararı" gider tarafında; ayrım adım başına işaretten. *neden:* kur farkı iki yönlüdür, satırın tarafı sabit olmalıdır. Pozitif kalıntı (avansa verilen lira geri alınandan fazla) zarardır.
39. **Taksit ödeme işaretleri ayrı alanda** (R10, R30) — `taksitOdemeleri: { taksitId: gün }`; kapanıştan etkilenmez, sapma karşılaştırmasına girmez, yeniden açmada kimliği aynı kalan taksitin işareti korunur. *neden:* 2026 yıllık dönemi Mart'ta kapanır, Temmuz taksiti sonra ödenir; donmuş liste işaret taşıyamaz.
40. **Geçici vergi mahsubunun otomatik önerisi yalnız yıllık dönemde** (R26, AC-34) — geçici dönemde mahsup elle girilir, boşsa 0. *neden:* geçici vergi kümülatif dönemlerle hesaplanır ve kuralı mevzuattır (C1'in ruhu).
41. **Yeni eylem izni yok, yazımlar `gider_tanim` + Kâr ve Vergi sekmesi** (R31, C9) — dönem ekleme, düzenleme, silme, kapatma ve taksit işareti (0088 emsali). Anasayfa'nın dördüncü sayısı ve bölümü yalnız `karvergi` sekmesi görünürken çizilir; öteki kullanıcıda kart bugünkü gibi üç sayıdır (AC-61 yetkili kullanıcıda sınanır, 0092 kıyası korunur).
42. **Kullanıcı girdileri tek JSON alanda** (`girdiler`; elle satırlar, düzeltmeler, elle matrah, kazanç ayrımı, asgari matrah, mahsup düzeltmesi, taksit planı), donmuş görüntü ayrı alanda (`kapanis`, `kapanisGunu` markörü, 0136 deseni). *neden:* her girdiye sütun açmak dört nokta kuralını on kez tekrarlar.
43. **Gelir motoru `rates` olmadan çağrılır; dönem başına tek memo** (R14/2, R39, AC-53) — kâr hiç `toTL` ile çevrilmez; karşılaştırma en çok iki dönem.
44. **Dönemin iki kimlik satırına yayılması uyarıdır** (R8/2, AC-63) — başlangıç ve bitiş günlerinin `firmaKimligi` türü farklıysa yazılır, kayıt engellenmez.
45. **Hatırlatıcı yalnız kapanmış dönemlerin donmuş taksitlerini okur** (R29, AC-38; uygulama sırasında eklendi) — *neden:* vergi dönem kapanınca kesinleşir; açık dönemin taksit tutarı canlı veriyle değişir ve hatırlatıcının her çizimde dönem başına on iki gelir motoru çağrısı yapması gerekirdi. Ödenmiş ve vadesiz taksit düşer.

---

## Acceptance Criteria

**Ayarlar**

- **AC-1.** Vergi Ayarları ekranından şahıs tarifesi girilir: dilim üst sınırı ve oranı.
- **AC-2.** Kurum oranları girilir: genel, ihracat kazancı, üretim kazancı ve asgari vergi oranı.
- **AC-3.** Oran tablosu tarihlidir; aynı başlangıçta iki tablo bulunamaz.
- **AC-4.** Uygulama ilk kurulumda hiçbir oran getirmez.
- **AC-5.** 0 ile 100 dışındaki oran reddedilir.
- **AC-6.** Şahıs tarifesinde dilimler üst sınıra göre sıralanır ve son dilimin üst sınırı boş bırakılabilir.
- **AC-7.** Ltd ve A.Ş. aynı oran tablosunu okur.
- **AC-8.** Ayar boşken ekran vergi hesaplamaz ve nedenini yazar.

**Dönem**

- **AC-9.** Dönem eklenir: tür, başlangıç ayı, bitiş ayı, ad.
- **AC-10.** Dönem kapatılır ve kullandığı şirket türü ile oran tablosu kaydına yazılır.
- **AC-11.** Kapanmış dönemde ayar **ya da canlı veri** değişse de rakamlar değişmez (bütün satır tutarları, kâr, matrah, vergi ve taksitler donar).
- **AC-12.** Dönem yeniden açılınca donmuş değerler düşer ve güncel ayarla hesaplanır.
- **AC-13.** 2026 dönemi şahıs, 2027 dönemi kurum olarak hesaplanır (tür dönemin tarihinden, spec 0166'dan okunur).
- **AC-14.** Dönem silinince kayıtları da gider; çöp kutusu kuralı uygulanır.

**Kâr zarar tablosu**

- **AC-15.** Satışlar satırı yalnız **yurt içi** faturalı tipleri sayar (Faturalı Yurtiçi, İhraç Kayıtlı, KDV İstisnalı).
- **AC-16.** Yurtdışı satış kendi satırında görünür ve yalnız Faturalı Yurtdışı kovasıdır; iki satır aynı kovayı saymaz.
- **AC-17.** Faturasız satış toplamı bilgi satırı olarak yazılır ve kâra girmez.
- **AC-18.** İşçi ücretleri satırı yalnız resmi kısmı sayar ve değeri R36'nın dönem okuyucusundan gelir; elden kısım bilgi satırıdır.
- **AC-19.** Alış satırı "alış" eşlemeli gider türlerinden gelir; eşlemesi boş ve maliyet rolü "ürün ağacından gelir" olan türde Ayarlar'daki seçici "Alış"ı öneri olarak gösterir, kaydetmez (plan turu Karar 35).
- **AC-20.** Genel üretim ve genel yönetim giderleri, gider türüne yapılan eşlemeye göre ayrı satırlarda toplanır.
- **AC-21.** Finansman giderleri kendi satırında toplanır.
- **AC-22.** Kâr zarar satırına eşlenmemiş gider türü hiçbir satıra girmez ve sayısı ekranda yazılır.
- **AC-23.** Kâr zarar satırı eşlemesi, türün maliyet rolünden bağımsızdır: rol değişince tablo satırı değişmez.
- **AC-24.** Kambiyo satırı **tedarikçi avansı** kur farkının dönem toplamını gösterir; gider ödemesinde kur farkı doğmadığı için o kol yoktur.
- **AC-25.** Elle girilen satır (amortisman, stok farkı, SGK teşvik, satıştan iade, serbest satır) eklenir ve kâra girer.
- **AC-26.** Otomatik bir satır elle değiştirilince işaretlenir ve uygulamanın önerdiği rakam yanında gösterilir.
- **AC-27.** Kâr = toplam gelir − toplam gider; iki toplam da ekranda yazılır.
- **AC-28.** Dönemde hiç kayıt yoksa tablo sıfırlarla çizilir, boş ekran gösterilmez.

**Vergi hesabı**

- **AC-29.** Matrah, kâr artı eksi düzeltme satırlarından türetilir.
- **AC-30.** Matrah doğrudan da girilebilir ve girildiğinde türetilen değerin yerine geçer.
- **AC-31.** Şahıs döneminde vergi kademeli tarifeyle hesaplanır.
- **AC-32.** Kurum döneminde vergi kazanç türlerine göre hesaplanır; kazanç ayrımı kullanıcıdan gelir.
- **AC-33.** Kurumda asgari vergi, kullanıcının girdiği asgari matrahtan ayrıca hesaplanır ve büyüğü ödenecek vergi olur; hangisinin uygulandığı yazılır.
- **AC-34.** Ödenen geçici vergi mahsup edilir; varsayılan değer aynı yılın kapanmış geçici dönemlerinin ödenmiş taksitlerinden otomatik gelir ve düzeltilebilir.
- **AC-35.** Ödenecek vergi taksitlere bölünür; taksit sayısı ve vadeleri düzeltilebilir.
- **AC-36.** Bütün vergi hesapları kuruş tamsayısıyla yapılır; kuruş artığı son taksite yazılır.
- **AC-37.** Oran tablosu eksikken kâr zarar tablosu yine çizilir, vergi bloğu nedeniyle birlikte boş kalır.

**Takvim ve ekran**

- **AC-38.** Vergi taksitleri ödeme hatırlatıcısında vadesi geçmiş ve yaklaşan olarak görünür.
- **AC-39.** Taksit ödendi işaretlenir ve hatırlatıcıdan düşer.
- **AC-40.** Ekran Mali İşler grubunda "Kâr ve Vergi" adıyla görünür.
- **AC-41.** Sekme varsayılan olarak kapalıdır ve Giderler olmadan görünmez; kapı istemcide ve sunucuda ayrı ayrı sınanır.
- **AC-42.** Şirket türü girilmemişken ekran tablo çizmez ve Vergi Ayarları'nı adres gösterir.
- **AC-43.** Dönemler kâr, matrah ve ödenecek vergi satırlarında karşılaştırılır.
- **AC-44.** Ekran yazdırılır; çıktı üstte kâr zarar, altta vergi hesabı ve ödeme planı düzenindedir.

**Gizlilik ve koruma**

- **AC-45.** Çıktıda ve ekranda çalışan adı, çalışan bazlı tutar ve resmi/elden ayrıntısı yoktur (ayırt edici veriyle üretilmiş çıktı taranır).
- **AC-46.** Kaynakta vergi oranı sabiti yoktur (tarama).
- **AC-47.** Kaynakta satış, gider ve kovalardan matrah türeten kod yoktur (tarama).
- **AC-48.** Ekran hesap yazmaz; kâr, matrah, vergi ve taksit dağıtımı saf motordadır (tarama).
- **AC-49.** Otomatik satırlar var olan motorların çıktısından okunur; ikinci bir toplama yoktur (tarama).
- **AC-50.** Bu spec'ten önceki bütün çıktılar (aylık rapor, gider ve kasa raporu, Makina Maliyeti, Finans) birebir aynıdır (kıyas testi).
- **AC-51.** Dönem kaydı olmayan veride uygulamanın kayıt gövdesi bu spec'ten önceki ile aynıdır.

**QA turu kriterleri (2026-12-03)**

- **AC-52.** Gelir satırları kırılımın TRY kovasından kurulur; döviz satışlar ayrı satırda kendi para biriminde listelenir ve lira karşılığı elle girilen satırdır.
- **AC-53.** Günün kuru alınamadığında (çevrimdışı) kâr zarar tablosu yine çizilir ve gelir satırları değişmez.
- **AC-54.** "Satışlar" ile "Yurtdışı Satış" toplamı faturalı cironun tamamına eşittir, eşitlik ekranda yazılır ve hiçbir kova iki satırda sayılmaz.
- **AC-55.** İşçi ücretleri satırının değeri dönem okuyucusundan gelir; ekran çalışan bazlı kırılımı hiç okumaz (tarama).
- **AC-56.** Tedarikçi avansı kur farkının dönem toplamı tek okuyucudan gelir; kova yürütmesi yeniden yazılmaz (tarama).
- **AC-57.** Dönem yürürlük ayından önce başlıyorsa tablo kapsam dışı aralığı ve "bu aralıkta gider kaydı yok" cümlesini yazar; dönem bütünüyle yürürlük öncesindeyse vergi bloğu çizilmez.
- **AC-58.** Aylık gelir sonuçlarının toplanması tek yardımcıdadır ve kaynakta ikinci bir toplama yoktur; iki gerekçeli istisna adıyla sayılır (tarama).
- **AC-59.** KKEG satırının yanında uygulamanın hesapladığı kısıtlı kalem KKEG toplamı öneri olarak görünür ve çift sayım ipucusu yazılır.
- **AC-60.** Ayırt edici çalışan adı ve tutarıyla üretilen gerçek çıktı taranır ve hiçbirini taşımaz; motor, rapor kurucusu, ekran ve düğme C14'teki yerlerindedir (tarama).
- **AC-61.** Anasayfa kartı dört sayı çizer ve pencerede vergi taksitleri dördüncü bölümdedir; Giderler ekranının hatırlatma kapsamı süzgeci bu bölümü kapsamaz.
- **AC-62.** "KKEG" eşlemeli gider türünün kalemleri gider tarafının işletme satırlarına (alış, genel üretim, genel yönetim, finansman) girmez; gider tarafında kendi "Kanunen kabul edilmeyen giderler" satırında görünür ve aynı tutar KKEG düzeltmesine önerilir (plan turu Karar 34: matrahta net etki sıfır).
- **AC-63.** Dönemin şirket türü ve oran tablosu bitiş ayının son günüyle okunur; dönem iki kimlik satırına yayılıyorsa uyarı yazılır.
- **AC-64.** Dönemin tarihi ilk oran tablosunun başlangıcından önceyse vergi hesaplanmaz ve nedeni yazılır (emsalin "ilk dönem" dalı uygulanmaz).
- **AC-65.** Aynı türden iki dönem aynı ayı paylaşamaz; geçici dönem ile yıllık dönem çakışabilir ve ekran bağı yazar.
- **AC-66.** Ödenen geçici vergi düzeltilince işaretlenir ve önerilen rakam yanında gösterilir.
- **AC-67.** Kapanışta satır tutarları, kâr, matrah, hesaplanan vergi ve taksitler kaydına yazılır.
- **AC-68.** Kapanıştan sonra dönemin canlı verisi değişirse ekran uyarı yazar ve donmuş rakamlar değişmez.
- **AC-69.** Dönem çöp kutusuna gider, geri alınır, kalıcı silinir ve otuz günde temizlenir; aynı adda canlı dönem varken geri alma yapılmaz.
- **AC-70.** Dönem adı boş bırakılabilir ve türden üretilir, girilen ad 60 karakteri aşamaz; serbest satırın adı zorunludur, 80 karakteri aşamaz ve dönem başına en çok otuz serbest satır eklenir.
- **AC-71.** Dönem türünün sabit değerleri yalnız motor modülünde geçer (tarama).
- **AC-72.** Başlangıç ayı bitişten sonra olan, on iki ayı aşan ya da takvimde olmayan ay reddedilir; taksit vadesi aynı ortak doğrulayıcıdan geçer ve geçmiş tarihli vade kabul edilir.
- **AC-73.** Bitiş ayı gelmeden dönem kapatılamaz ve nedeni yazılır.
- **AC-74.** Otomatik satırın tarafı değiştirilemez; yalnız serbest satırın tarafı seçilir.
- **AC-75.** Elle değiştirilen satırda "öneriye dön" düğmesi bulunur ve basılınca satır otomatik değerine döner.
- **AC-76.** Tutarı sıfır olan otomatik satır da çizilir.
- **AC-77.** Taksit sayısı 1 ile 24 arasındadır; taksit tutarları toplamı ödenecek vergiye eşit olmazsa kayıt reddedilir ve fark yazılır.
- **AC-78.** Matrah doğrudan girilince düzeltme satırları salt okunur gösterilir ve ibare yazılır; elle değer silinince satırlar yeniden hesaba girer.
- **AC-79.** Asgari verginin matrahı boşken asgari vergi hesaplanmaz ve nedeni yazılır.
- **AC-80.** Kazanç türlerinin toplamı matraha eşit olmazsa kayıt reddedilir ve fark yazılır.
- **AC-81.** Karşılaştırmada en çok iki dönem bulunur; üçüncüsü seçilince en eskisi düşer.
- **AC-82.** Çıktı ortak sunum modülünün dilini kullanır ve ekranın kanıt eşlemesi kaydı güncellenir.
- **AC-83.** Devredilen makina satışları ile sahipsiz kayıtlar tabloya girmez; sahipsiz kayıt sayısı bilgi satırı olarak yazılır.
- **AC-84.** Yeni bölümü göndermeyen eski istemcinin yazımı sunucudaki dönem listesini silmez; vergi ayarı boşalınca gövdeye anahtar yazılmaz ve birleştirme eski değeri geri getirmez.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Beşli kural uygulandı: yeni veri bölümü sunucu, birleştirme, yedek, çöp kutusu ve izin zincirine eklendi; çöp zincirinin altı halkası (C7) tek tek sayıldı.
- [ ] Dört nokta kuralı uygulandı; App'in yükleme yolu yeni ayar alanını açıkça alıyor.
- [ ] Sekme zinciri spec 0088 emsaliyle kuruldu (`ALL_TABS`, varsayılan kapalı, `DEFAULT_USER_TABS` dışı, menü grubu, sunucu önkoşulu **ve istemci süzgeci**).
- [ ] Gizlilik taraması bu ekranın çıktısını kapsıyor (`gider-gizlilik.test.js`).
- [ ] Oran sabiti, matrah türetmesi, ikinci toplama ve yerleşim (C14) taramaları yeşil.
- [ ] Ekranın kanıt eşlemesi kaydı (`docs/evidence/kanit-eslemesi.json`) `beklenen: "degisti"` ve onay satırıyla güncellendi.
- [ ] Kıyas testi (AC-50, AC-51) spec öncesi koddan üretilen altın dosyayla geçti.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0167-piksel-raporu.json`), boş durumlar dâhil; taban rapor kapanışta yenilendi.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavramlar `CLAUDE.md`'ye yazıldı.
- [ ] Sürüm notu yazıldı: **önce sunucu PC**, sonra bütün istemciler; güncelleme bitene kadar dönem kaydı ve vergi ayarı girilmez. Not iki maddeyi ayrıca söyler: bölümü göndermeyen eski istemcinin yazımı sunucudaki dönem listesini silmez (0138'in dersi) ve boşalan vergi ayarı gövdede anahtar bırakmaz (0091 ile 0161'in dersi).
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 3 | QA turu (rev. 2) + plan turu Karar 34–44; uygulamada Karar 45 |
| **Düzeltme turu sayısı** | 1 | Triyaj 2026-12-03 |
| **Bulgu gerçek/gürültü oranı** | 7 / 0 | Kapatma girdi ve vergi kuralı, okumada kilit, birleştirme apply bekçisi, eksik testler, geri almada çakışma, donmuş düzeltmeler görünmüyordu, sabit ve biçim |
| **Regresyon sayısı** | 0 | Yirmi civarı eski test yeni sekme, bölüm ve sayılar için "spec 0167 ile" güncellendi |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** Ekranın kilidini dönem seçilince almak okumayı da kilitliyordu; çok kullanıcılı ekranlarda kilit yazma anında alınmalı (0128 deseni). Ayrıca yeni bir birleştirme anahtarı için App'teki apply satırının bekçisi yoktu; artık tarama bütün anahtarları kapsıyor.
