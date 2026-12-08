# 0169 — Tahsilatta döviz kuru ve satış kur farkı

| | |
|---|---|
| **Durum** | Tamamlandı (commit `e029deb8`; plan `specs/done/0169-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-07 plan turu) |
| **Sahip** | Analist yazdı; geliştirme: Claude |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-07: 32 bulgu (5 Bloklayıcı / 11 Önemli / 16 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 4 (borcun para birimi içinde kaldığı, kambiyonun tek satır olduğu, `ui.jsx`'in döngü gerekçesi, bir satır numarası) |
| **Etkilenen alanlar** | `electron/db.cjs` `payments` yeni alan; tahsilat formu (`src/components/ui.jsx` `PaymentRowsEditor`, `src/components/customers/CustomerDetailModal.jsx`, `src/components/customers/CustomerAddEditForm.jsx`); iki kayıt kurucusu (`src/lib/makinaOdeme.js` ve müşteri detayının tahsilat formu); yeni hesap `src/lib/kurFarki.js`; tüketici `src/lib/karVergi.js` ve Kâr ve Vergi ekranının iki kambiyo satırı (spec 0167); `electron/serverAuth.cjs` **değişmez** (Ö1, C7) |
| **Bağımlı spec'ler** | 0152 (döviz ödeme ve bozdurma: bu işin emsali), 0153 (gider kaleminin donmuş kuru), 0002 (satış kuru `customers.satisKuru`), 0167 (kambiyo satırının tüketicisi), 0063 (tahsilat satırı yuvası) |

---

## Intent

Döviz satışta satışın kuru kayıtlı (`customers.satisKuru`, "1 birim = X TL", satış anında donuyor), ama **tahsilatın kuru hiç kayıtlı değil**. Bir makina 50.000 USD'ye satılıp üç ay sonra tahsil edildiğinde aradaki kur farkı muhasebenin kambiyo kârı ya da zararıdır; uygulama o farkı göremiyor, çünkü tahsilatın hangi kurla TL'ye döndüğünü bilmiyor.

Gider tarafında bu altyapı zaten kuruldu: spec 0153 gider kaleminin kurunu donduruyor, spec 0152 ödeme hareketinin kurunu tutuyor ve `src/lib/doviz.js` kur ayrıştırma, günün kuru önerisi ve alan yazımını tek yerde topluyor. Bu iş, aynı deseni **tahsilat tarafına** uygular ve iki kur arasındaki farkı hesaplar.

Sonuç, spec 0167'nin Kâr ve Vergi ekranındaki kambiyo satırını tamamlar: bugün o satır yalnız gider ödemesi ve tedarikçi avansı farkını içeriyor, bu işten sonra satış tahsilatı da girer.

**Bir sınır baştan yazılı:** geçmiş tahsilatların kuru kayıtlı olmadığı için **2026 dönemi geriye dönük hesaplanamaz**. Bu iş 2027 ve sonrası içindir; 2026 kambiyo satırları elle girilmeye devam eder.

**QA turunda çıkan ikinci sınır, bu işin önkoşulu:** kâr zarar tablosunun gelir satırları döviz satışı **satış kuruyla hiç kaydetmiyor**. `donemGeliri` fatura tipi kırılımını para birimi başına döndürüyor, iki gelir satırı (`SATISLAR`, `YURTDISI`) yalnız TRY kovasını okuyor ve döviz satışın TL karşılığı **elle** girilen ayrı bir satır (`DOVIZ_TL`, spec 0167 Karar 37). Kambiyo kârı ancak alacak satış kuruyla kaydedilmişse anlamlıdır: kullanıcı o satıra tahsilat kurlarıyla bulduğu TL'yi yazarsa fark zaten içindedir ve hesaplanan kambiyo **ikinci kez** sayılır. Bu yüzden satırın anlamı bu spec'le sabitleniyor (C9, R16): `DOVIZ_TL` **satış kurlarıyla** doldurulur.

---

## Requirements

- **R1.** Para birimi döviz olan bir tahsilat formunun her satırı, o satırın tahsil gününün kurunu taşır.
- **R1/2.** Kur **satır başınadır** (satır hesabının kardeşi, `satirEki` yuvasında; spec 0063 deseni), form başına değil. Para birimi form düzeyindedir ve makinanın kaydından gelir (`paymentForm.currency = detailView.currency`); satırın kendi para birimi yoktur ve satır modeli `{ yontem, tutar, vadeTarihi }` ile doğar. Bir formda nakit ve çek satırı birlikte girilebildiği için tek form kuru çekin kendi gününü kaybederdi (R13).
- **R2.** Kur, tahsilat girilirken **günün kuruyla önerilir**; kullanıcı değiştirebilir.
- **R2/2.** Kur **en çok dört ondalık** taşır (`kurCoz`'un elle giriş kuralı, `KUR_ONDALIK_ELLE`) ve **satış anındaki ilk ödemenin** kuru günün kurundan değil kaydın **`satisKuru`'sundan** önerilir. `satisKuruUygula` kendi aritmetiğiyle dört ondalığa yuvarlıyor (`Math.round(guncel * 10000) / 10000`), `kurCoz` ise öneriden gelen kurda altı ondalığa izin veriyor: iki rakam aynı kaynaktan gelmezse aynı gün yapılan ilk ödemede sıfır olması gereken fark yuvarlamadan kuruş üretir ve her döviz satış kapanışta nedensiz bir kambiyo satırı doğurur.
- **R2/3.** Kurun sınırları `kurCoz`'un bugünkü kurallarıdır (sıfır ve negatif reddi, sayıya çevrilemeyen reddi, ondalık sınırı); üstüne `kurSapmaUyarisi` (%50 sapma) **engellemeyen** uyarı olarak çizilir (spec 0157'nin parça maliyetindeki emsali).
- **R3.** Günün kuru alınamadıysa (çevrimdışı ya da henüz çekilmedi) alan boş kalır, nedeni yazılır ve **kayıt engellenmez**.
- **R4.** Kur bir kez kaydedildikten sonra **donar**: sonraki günlerde kur değişse de tahsilatın kuru değişmez. Donma "günün kuruyla yenilenmeme" demektir: düzenleme formu kayıtlı kuru gösterir, öneriyle ezmez, tutar değişince kuru yeniden önermez; kullanıcı elle değiştirebilir. Alanı salt okunur yapmak yanlış girilmiş kuru düzeltmeyi imkânsız kılardı.
- **R5.** TL tahsilatta kur alanı çizilmez ve kayda yazılmaz.
- **R6.** Kuru girilmemiş döviz tahsilat geçerli bir kayıttır ve kur farkı hesabına girmez. Sayısı **iki yerde** görünür: Kâr ve Vergi ekranında kambiyo satırlarının altında tek ibarede (rakamı kullanan yer) ve müşteri detayının tahsilat satırında rozetle ("kur girilmedi", kaydı düzeltme yeri). Yeni ekran açılmaz.
- **R7.** Kur farkı = tahsil edilen döviz tutarın tahsilat kuruyla TL karşılığı eksi aynı tutarın **satış kuruyla** TL karşılığı. Satışın kuru yoksa fark hesaplanmaz.
- **R7/2.** İşaret kuralı açıkça yazılır: `(tahsilat kuru − satış kuru) × döviz tutar` **sıfırdan büyükse kâr**, küçükse zarar. Bu, gider tarafındaki kuralın **tersidir**: `kasa.kurFarkiToplami`'da `fark > 0` zarar, negatif kâr sayılıyor (avans kovasının lira kalıntısı mantığı). İki kaynak tek bir "fark" alanında toplanırsa kâr ile zarar birbirini yanlış yönde götürür; bu yüzden iki modül de `{ karK, zararK }` döndürür (R11).
- **R8.** Kur farkı **borcu değiştirmez**: kalan borç döviz cinsinden hesaplanmaya devam eder ve bu işten önceki değeriyle birebir aynıdır.
- **R9.** Kur farkı ciroyu, KDV'yi, tahsilat toplamını ve makina kârlılığını değiştirmez; yalnız yeni bir raporlama kalemidir.
- **R10.** Dönem bazında kur farkı toplamı okunabilir: kâr ve zarar ayrı ayrı (biri gelir, öteki gider tarafına yazılır); dönüş `{ karK, zararK }` (ikisi de sıfır ya da pozitif, `kurFarkiToplami` emsali).
- **R10/2.** Okuyucu `karVergi.donemKaynaklari` içinde **aylık raporun kümesiyle** çağrılır (`veri.satisVeri.customers` ve `veri.satisVeri.payments`; çöp ve sahipsiz süzmesi orada yapılı) ve sonucu var olan `kur` nesnesine eklenerek döner. İkinci bir müşteri dizisi (`veri.customers`) kullanılmaz: iki farklı küme iki farklı kambiyo rakamı doğurur.
- **R10/3.** Aralığın iki ucu dahildir (`kurFarkiToplami`'nın bugünkü kuralı: `t < baslangic` ve `t > bitis` düşer); **tarihsiz tahsilat** hesaba girmez ve eksik sayacına girer.
- **R11.** Kâr toplamı spec 0167'nin **Kambiyo kârı** satırına, zarar toplamı **Kambiyo zararı** satırına eklenir. Kambiyo tek satır değildir: `KZ_SATIRLARI`'nda `KAMBIYO_KAR` (gelir) ve `KAMBIYO_ZARAR` (gider) ayrı satırlardır, ikisi de `kaynak: "oto"` ve bugün `kurFarkiToplami`'nın `{ karK, zararK }`'sından besleniyor. Tek rakam döndüren bir modül iki satırı besleyemez ve matrahta kâr ile zarar netleşirdi, oysa tablo onları ayrı gösteriyor.
- **R12.** Kuru girilmemiş tahsilatlar dönemin kur farkı özetinde ayrıca sayılır, böylece kullanıcı eksik girişi görür. Sayaç **para birimi uyuşmayan** tahsilatla karışmaz, o kendi sayacındadır (R18).
- **R13.** Kurun günü yöntem başına yazılır ve iki cümledir: **çekte** çekin tahsil gününün kuru (o gün `_cek.gelirTarihi` ile okuma anında zaten biliniyor), **kartta** ödeme tarihinin kuru. İkisi de önerilir, kullanıcı düzeltebilir. Kartta "blokajın bittiği gün" kullanılmaz (R13/2).
- **R13/2.** Kurun günü ile tahsilatın **dönem günü tek okuyucudan** gelir ve o okuyucu `utils.odemeGelirTarihi`'dir (`_cek.gelirTarihi || p.tarih`). Ölçüm: `odemeGelirTarihi` kart blokaj bitişini **hiç okumuyor** (`tahsilatTarihiOf` okuyor, o değil) ve aylık raporun tahsilat ayı ölçütü (`gerceklesen`) bu fonksiyondur. Kartta kuru blokaj bitişinden almak, kuru Şubat'ın, dönemi Aralık'ın olan bir tahsilat üretirdi; `odemeGelirTarihi`'ni kart tarihini okuyacak biçimde değiştirmek ise aylık raporun tahsilat ayını ve bekleyen çek kovasını kaydırır ve C3'ü çiğner.
- **R14.** Kur alanı girilmemiş eski tahsilatlar olduğu gibi kalır; göç yapılmaz ve hiçbir kayıt sonradan doldurulmaz.
- **R15.** Kur girilmemiş veride uygulamanın bütün çıktıları bu spec'ten önceki hâliyle birebir aynıdır.
- **R16.** `DOVIZ_TL` ("Döviz satışların TL karşılığı") satırının anlamı ekranda ve çıktıda **satış kurlarıyla TL karşılığı** diye yazılır ve satırın altında engellemeyen uyarı çizilir ("Bu satır satış kurlarıyla girilmelidir; kambiyo farkı ayrı satırda hesaplanıyor"). Satır otomatikleştirilmez: o, spec 0167'nin gelir satırlarını TRY kovasına bağlayan kararı ile aynı turun Karar 37'sini geri alır ve döviz satışların dönem kırılımını yeniden yazmayı gerektirir (C9).
- **R17.** Tahsilatı olan bir makinanın **para birimi değiştirilebilir**, ama engellemeyen uyarı çizilir: "Bu makinanın tahsilatları var; para birimi değişirse satış kuru yenilenir ve kur farkı rakamları değişir." Ölçüm: `satisKuruUygula` para birimi değişince (`paraOf(eski) !== para`) **bugünün kuruyla** yeniden damgalıyor, yani o satışın bütün geçmiş tahsilatlarının farkı değişir. Değişimi engellemek para birimi düzeltmesini kilitlerdi.
- **R18.** Tahsilatın para birimi makinanın para biriminden **farklıysa** o kayıt kur farkı hesabına girmez ve **kendi sayacına** girer ("para birimi satışla uyuşmayan tahsilat"), kuru girilmemişlerle karışmaz. Ölçüm: `sumPayments` `parseMoney(p.tutar)`'ı `p.currency`'ye **bakmadan** topluyor ve `calcCiro` makinanın kendi para biriminde; borç zinciri iki tarafın aynı para biriminde olduğunu varsayıyor, denetlemiyor. Yeni formda para birimi seçici yok, ama eski kayıtta ve Excel'den gelende farklı olabilir; o kayıtta "aynı tutarın satış kuruyla TL karşılığı" çarpımı anlamsızdır. Borç zincirine dokunulmaz (C3).
- **R19.** Kur farkının tabanı **kaydın `tutar` alanıdır** (borç ve ciroyla aynı taban); kart komisyonu kesintisi tabandan düşülmez ve ekranda ibare yazılır. Ölçüm: `ilkSatisOdemeleri` kart satırında `tutar: mk.tutar` yazıyor (`makinaKartOdemesi` ile KDV ve yansıtılan komisyon eklenmiş), bize geçen para ise komisyon kesildikten sonraki nettir. Komisyonu tabandan düşmek farkı üçüncü bir rakama bağlar ve `sumPayments` ile ayrışırdı.
- **R20.** Kur farkı yalnız **alınmış sayılan** tahsilatlardan hesaplanır (`utils.isPaymentReceived`): bekleyen çek ve blokajı bitmemiş kart girmez, karşılıksız çıkan çek hiç girmez. Tahsil edilmemiş çekin kuru gerçekleşmemiş bir farktır, dönem sonu değerlemesidir ve X2 ile kapsam dışıdır.
- **R20/2.** **Ciro edilmiş** tahsilat kur farkı hesabına girmez; nedeni kendi sayacında görünür. `cekGelirMi` ciroyu da gelir sayıyor ve `odemeGelirTarihi` ciro gününü veriyor, ama ciroda şirkete TL girmez, çek tedarikçiye devredilir; girerse hayali bir kambiyo rakamı doğar. (Döviz çekte ciro yolu bugün de kapalı: spec 0040 yalnız TL çeki ciro ediyor.)
- **R20/3.** Çöpteki tahsilat, çöpteki müşteri ve müşterisi çözülemeyen tahsilat hesaba girmez (aylık raporun `canliOdemeler` ve `sahipsizHaric` kuralı); nedeni sayaçta görünür.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Yeni döviz modülü yazılmaz:** kur **ayrıştırma**, ondalık kuralı ve **günün kuru önerisi** `src/lib/doviz.js`'ten gelir (spec 0152 ve 0153'ün kullandığı aynı yollar). Kaynakta ikinci bir kur ayrıştırıcı yasaktır (tarama). **Alan yazımı muaftır:** `dovizAlanlariYaz` beş alanlı bir hareket yazıcısıdır (`dovizTutar`, `kur`, `paraBirimi`, `karsiTutar`, `karsiParaBirimi`), tahsilatta ise yalnız `kur` var ve para birimi alanının adı `currency`; yazım tek alanlık kendi yardımcısıyla yapılır (alanı her çağrıda siler, yalnız doluyken yazar).
- **C2.** **Kur farkının tek hesabı** yeni yaprak modül `src/lib/kurFarki.js`'tedir; ekranlar ve raporlar çarpım yazmaz (tarama).
- **C3.** **Borç ve tahsilat zinciri değişmez:** `calcKalanBorc`, `sumPayments`, `tahsilEdilecekKdv`, `isPaymentReceived`, `cekGelirMi`, `odemeGelirTarihi` ve aylık rapor tahsilat kovaları bu işten etkilenmez (kıyas testi). Zincirin para birimini hiç okumaması (R18) **önceden var olan bir boşluktur** ve bu işte düzeltilmez.
- **C4.** Alan dört nokta kuralıyla eklenir (`SCHEMA_SQL`, `ensureColumns`, `INSERT`, okuma); boş değer gövdeye yazılmaz. Sütunun adı **`kur`** (hareket ve gider kalemiyle aynı ad, `DOVIZ_ALANLARI` üyesi) ve anlamı yorumla sabitlenir: "1 birim = X TL".
- **C5.** Kur farkı hesapları kuruş tamsayısıyla yapılır: iki TL karşılığı **ayrı ayrı** `karsiKurusu(dovizKurus, kur)` ile kuruşa çevrilir ve fark iki kuruş değerinin çıkarmasıdır. Tek çarpımda farkı kurla çarpmak yuvarlama artığı üretir.
- **C6.** Satışın kuru bu işte **yazılmaz**: `satisKaydi.satisKuruUygula`'nın bugünkü kuralları (yeni kayıtta günün kuru, para birimi değişince yenilenmesi, TL'de boş) dokunulmadan kalır. Yenilenmenin geçmiş kambiyo rakamını kaydırması uyarıyla karşılanır (R17) ve kapanmış dönemin özeti donmuş girdilerden okunur.
- **C7.** Yeni eylem izni yok ve **sunucu değişmez**: kur tahsilatın bir alanıdır, tahsilat formunda müşteri yetkisiyle girilir ve `payments` bölümü o grup için zaten bölüm düzeyinde güvenilir. `TAHSILAT_IZINLI_ALANLAR.payments` listesine **eklenmez**: o liste `tahsilatHesabiYalnizMi` istisnasının kapsamıdır ve Giderler ile Finans sekmeli ama müşteri grubu kısıtlı kullanıcının **yalnız hesap atamasını** geçirmek için var; kuru eklemek o kullanıcıya vergi rakamını değiştirme yolu açardı. Kasa ekranından kur düzeltmesi istenirse ayrı iştir.
- **C8.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C9.** **Döviz satışların TL karşılığı satırı satış kurlarıyla girilir** (R16): kambiyo kârı ancak alacak satış kuruyla kaydedilmişse anlamlıdır. Satırın otomatikleştirilmesi, döviz satışın gelir satırlarına TL olarak girmesi ve `donemGeliri`'nin para birimi başına dönüşünün değişmesi bu spec'in kapsamı dışıdır.
- **C10.** **Kasa bakiyesi etkilenmez:** hesap bakiyesi tahsilatın kendi para biriminde yürüdüğü için (hesabın para birimi tahsilatın para birimine eşit) kur alanı bakiyeye girmez ve TL karşılığı hiçbir bakiyeye yazılmaz.

### KAPSAM DIŞI

- **X1.** Geçmiş tahsilatların kurunun geriye dönük doldurulması — *neden:* veri yok ve tahmin edilen kur yanlış bir kambiyo rakamı üretir.
- **X2.** Dönem sonu döviz değerlemesi (31 Aralık'ta açık alacak ve borçların yeniden değerlenmesi) — *neden:* muhasebe alanı, spec 0167 X3 ile aynı karar.
- **X3.** Kur farkının muhasebe hesabına (646/656) eşlenmesi — *neden:* uygulamada hesap planı yok.
- **X4.** Kur farkının makina kârlılığına ve parti maliyetine girmesi — *neden:* maliyet satış anındaki kurla hesaplanıyor (spec 0002 R12) ve bu bilinçli; kur farkı finansal bir sonuçtur, üretim maliyeti değil.
- **X5.** Tedarikçi borcu ve gider ödemesindeki kur farkı — *neden:* verisi hazır ve spec 0167'nin kambiyo satırında zaten hesaplanıyor.
- **X6.** Döviz çek ve döviz kredi kartı için ayrı mekanizma — *neden:* ikisi de tahsilat satırıdır ve aynı kur alanını kullanır (R13).
- **X7.** Kur farkının müşteriye yansıtılması, kur farkı faturası — *neden:* ticari ve hukuki karar; uygulama fatura üretmez.
- **X8.** Borç zincirinin para birimi denetimi (`sumPayments`'in `currency` okuması) — *neden:* önceden var olan boşluk, düzeltmesi borç, ciro, alacak ve aylık rapor kovalarını birden değiştirir ve C3'ü çiğner; bu işte yalnız kur farkı hesabı o kaydı dışarıda bırakır (R18).

---

## Context

**Satışın kuru kayıtlı, tahsilatınki değil.** `customers.satisKuru` REAL alanı spec 0002 ile geldi; `satisKaydi.satisKuruUygula(eski, yeni, rates, bugun)` yeni kayıtta ve para birimi değişince o günün kurunu yazıyor, TL'de boş bırakıyor, kursuz eski kayda yalnız satış tarihi son 30 gündeyse yazıyor. Müşteri formunda kur satış anında donduğu belirtilerek gösteriliyor (`CustomerAddEditForm.jsx:514`). Maliyet tarafı `makinaMaliyeti.satisKurBilgisi(c, rates)` ile okuyor: kursuz satış güncel kurla "yaklaşık" sayılıyor, kur hiç yoksa toplam dışı kalıyor.

**`payments` tablosunda kur alanı yok.** Kolonlar: `id, customer_id, tarih, tutar, currency, note, yontem, vadeTarihi, tahsilEdildi, taksitSayisi, kartKomisyonu, deletedAt, hesapId` (on üç sütun; QA turunda birebir doğrulandı). Para birimi var, kur yok. Bu, bu spec'in var oluş nedenidir. **`tahsilatTarihi` alanı da yok:** spec 0131 onu yalnız servise, Extra Kalıp'a ve yedek parçaya ekledi; makina tahsilatında tahsil günü `odemeGelirTarihi` ile okuma anında türer (R13/2).

**Gider tarafındaki ikiz hazır.** Spec 0152 `hesap_hareketleri`'ne beş döviz alanı ekledi (`dovizTutar`, `kur`, `paraBirimi`, `karsiTutar`, `karsiParaBirimi`) ve `src/lib/doviz.js` modülünü kurdu: `kurOnerisi` (günün kuru, alınamadıysa `KUR_ALINMADI` ya da `KUR_CEVRIMDISI` nedeniyle), `kurCoz` (virgül ve nokta ondalık, elle dört ondalık, öneriden altı), `dovizSatirYamasi`, `dovizHesapYamasi`, `dovizAlanlariYaz` (alanları her çağrıda siler, yalnız doluyken yazar), `DOVIZ_ALANLARI`. Spec 0153 aynı modülü gider kalemine uyguladı ve kalemin kurunu dondurdu. Bu işin yapacağı şey aynı desenin üçüncü uygulamasıdır.

**Tahsilat satırının yuvası hazır.** `ui.jsx:228` `PaymentRowsEditor(rows, onChange, sym, krediKartiKomisyonlari, currency, kdvOrani, tahsilKdvOrani, tarih, cekler, satirEki)`: spec 0063 ile satır başına ek alan yuvası (`satirEki`) eklendi ve tahsilat hesabı seçicisi oraya kondu. Kur alanı aynı yuvaya girer, **alan dışarıdan `satirEki` ile verilir** (0063 deseni; satır numarası QA turunda düzeltildi, spec `:227` diyordu). Döngü gerekçesi çıkarıldı: dosyadaki içe alma yasağı `KartTaksitAlani`'nın `./ui`'yi almamasıyla ilgilidir, `ui.jsx`'in `doviz.js`'i almasında bugün döngü yoktur.

**Para birimi form düzeyinde, satırın kendi para birimi yok.** `paymentForm.currency` makinanın kaydından geliyor (`detailView.currency`), formda para birimi seçici yok ve kayıt kurucusu aynı para birimini bütün satırlara yazıyor; satır `{ yontem, tutar, vadeTarihi }` ile doğuyor. Bu yüzden kur satır başına, para birimi form başınadır (R1/2).

**İki kayıt kurucusu var ve ikisi de kuru yazacak:** `makinaOdeme.ilkSatisOdemeleri` (satış anındaki ilk ödeme) ve müşteri detayının tahsilat formu (ekleme ve düzenleme). İlk ödemenin kart satırı `tutar: mk.tutar` yazıyor, yani saklanan tutar müşterinin ödediği değil KDV ve yansıtılan komisyon eklenmiş tutardır (R19).

**Kur farkının öteki iki kaynağı zaten hesaplanabilir.** Gider kaleminin donmuş kuru (0153) ile ödeme hareketinin kuru (0152) kayıtlı, tedarikçi avansı kovasında kur farkı `kasa.js`'te hesaplanıyor (`kurFarkiK`) ve ekstrede görünüyor. Spec 0167 bu ikisini kambiyo satırında topluyor. Bu spec üçüncü kaynağı ekler (R11).

**Borç zinciri para birimini hiç okumuyor** (QA turunda düzeltilen iddia; spec'in ilk hâli "para birimi içinde kalıyor" diyordu). `sumPayments` `parseMoney(p.tutar)`'ı `p.currency`'ye **bakmadan** topluyor ve `calcCiro` makinanın kendi para biriminde çalışıyor: zincir iki tarafın aynı para biriminde olduğunu varsayıyor, denetlemiyor. Yeni formda para birimi seçici olmadığı için uygulamada iki taraf eşit kalıyor, ama eski kayıtta ve Excel'den gelende farklı olabilir. Bu önceden var olan boşluk bu işte düzeltilmez (X8); kur farkı hesabı o kaydı kendi sayacıyla dışarıda bırakır (R18). C3 yine sabitler: kur alanı eklenince borç rakamları değişmemeli.

**Yapısal asimetri:** gider ödemesinde `tutar` **TL**'dir ve `dovizTutar` dövizdir (spec 0152); tahsilatta `tutar` **kaydın kendi para birimindedir** ve TL karşılığı hiç saklanmaz. Aynı `kur` adı iki yerde ters yönde okunur; tahsilatta TL karşılığı türetilir, saklanmaz (C5).

**Kambiyo iki satırdır** (QA turunda düzeltilen iddia). `KZ_SATIRLARI`'nda `KAMBIYO_KAR` (gelir) ve `KAMBIYO_ZARAR` (gider) ayrı satırlar, ikisi de `kaynak: "oto"`; `donemKaynaklari` `kurFarkiToplami(hareketler, giderler, aralık)`'ı çağırıyor ve `{ karK, zararK }`'yı iki satıra ayrı ayrı veriyor (`karVergi.js:290`). İşaret kuralı orada tersdir: `fark > 0` zarar, negatif kâr (R7/2).

**Sınır açıkça kabul edilmiş:** 2026'nın tahsilatları kursuz kaldığı için o yılın kambiyo rakamı uygulamadan çıkmaz. Takım Yöneticisi'nin 2026-12-03 kararına göre 2026 kambiyo satırı Kâr ve Vergi ekranına elle girilecek.

### QA turunda ölçülenler (2026-12-07)

Bütün ölçümler `19134b0f` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `payments` sütunları | On üç sütun, iddia birebir doğru; `kur` yok, `tahsilatTarihi` de yok (0131 onu yalnız üç satış bölümüne ekledi) |
| B | `doviz.js` dışa verilenleri | `kurOnerisi`, `kurCoz`, `dovizSatirYamasi`, `dovizHesapYamasi`, `dovizAlanlariYaz`, `DOVIZ_ALANLARI` hepsi var, iddia doğru |
| C | `dovizAlanlariYaz` | **Beş alanlı hareket yazıcısı**; tahsilatta yalnız `kur` var ve para birimi alanının adı `currency` (C1 muafiyeti) |
| D | `satisKuruUygula` | Üç kural doğru; ama dört ondalığa **kendi aritmetiğiyle** yuvarlıyor (`Math.round(guncel * 10000) / 10000`), `kur.js`'i çağırmıyor (R2/2) |
| E | `satisKuruUygula` para birimi dalı | `paraOf(eski) !== para` iken **bugünün kuruyla** yeniden damgalıyor: geçmiş kambiyo rakamı kayar (R17) |
| F | `satisKurBilgisi` | Dört durum (`tl`, `kayitli`, `yaklasik`, `yok`), iddia doğru (AC-21'in ölçütü) |
| G | `sumPayments` | `parseMoney(p.tutar)`'ı **`p.currency`'ye bakmadan** topluyor: borç zinciri para birimini hiç okumuyor (R18, X8) |
| H | `calcCiro` | Makinanın kendi para biriminde (`fabrikaSatisBedeli` + KDV + komisyon), para birimi denetimi yok |
| I | Tahsilat formu | Para birimi **seçici yok**; `paymentForm.currency = detailView.currency` ve kurucu aynı değeri bütün satırlara yazıyor |
| J | Satır modeli | `{ yontem, tutar, vadeTarihi }`; satırın kendi para birimi yok (R1/2) |
| K | `PaymentRowsEditor` | `ui.jsx:228` (spec `:227` diyordu), `satirEki` yuvası var |
| L | `odemeGelirTarihi` | `_cek.gelirTarihi \|\| p.tarih`: kart blokaj bitişini **hiç okumuyor** (R13/2) |
| M | `tahsilatTarihiOf` | Kart blokaj bitişini okuyor; iki okuyucu aynı soruya iki cevap veriyor |
| N | Aylık raporun tahsilat ayı | `gerceklesen = canliOdemeler.filter(p => isPaymentReceived(p) && ayIci(odemeGelirTarihi(p)))`: ölçüt `odemeGelirTarihi` |
| O | `KZ_SATIRLARI` | İki kambiyo satırı: `KAMBIYO_KAR` (gelir) ve `KAMBIYO_ZARAR` (gider), ikisi de `kaynak: "oto"` (R11) |
| P | Gelir satırlarının kovası | `SATISLAR` ve `YURTDISI` **yalnız TRY kovasını** okuyor (`tryOf(gelir, …)`); döviz satış oraya hiç girmiyor |
| Q | `DOVIZ_TL` | "Döviz satışların TL karşılığı", `kaynak: "elle"`: döviz satışın TL'si kullanıcıdan geliyor (C9, R16) |
| R | `kurFarkiToplami` | `{ karK, zararK }`; işaret `fark > 0` → **zarar**, negatif → kâr (satış tarafının tersi, R7/2) |
| S | `donemKaynaklari` | `veri.satisVeri` (aylık rapor girdisi, içinde müşteri ve tahsilat) ve ayrıca `veri.customers` alıyor; gelir motoru `rates` **olmadan** çağrılıyor (R10/2) |
| T | `TAHSILAT_IZINLI_ALANLAR.payments` | `["hesapId"]`; liste `tahsilatHesabiYalnizMi` istisnasının kapsamı (C7) |
| U | `cekDogrula` | Para birimi **denetlemiyor**; döviz çek bağlı tahsilatta mümkün, ciro yolu yalnız TL (0040) |
| V | Tahsilat kurucuları | İki: `makinaOdeme.ilkSatisOdemeleri` ve müşteri detayının tahsilat formu (ekleme ve düzenleme) |
| W | İlk ödemenin kart satırı | `tutar: mk.tutar` (KDV ve yansıtılan komisyon eklenmiş); bize geçen para komisyon kesildikten sonraki net (R19) |

### QA turunda verilen kararlar (2026-12-07)

**Bloklayıcı**

1. **Döviz satışların TL karşılığı satırı satış kurlarıyla girilir** (C9, R16) — *neden:* kambiyo kârı ancak alacak satış kuruyla kaydedilmişse anlamlıdır; kullanıcı o satırı tahsilat kurlarıyla doldurursa hesaplanan fark ikinci kez sayılır.
2. **Kurun günü ile dönem günü tek okuyucudan, kartta ödeme tarihi** (R13, R13/2) — *neden:* `odemeGelirTarihi` kart blokaj bitişini okumuyor ve aylık raporun ayı o fonksiyondur; kuru başka günden almak kuru Şubat'ın, dönemi Aralık'ın olan tahsilat üretir.
3. **Para birimi değişimi engellenmez, uyarılır** (R17, C6) — *neden:* `satisKuruUygula` yenileyince geçmiş farklar kayar; engellemek para birimi düzeltmesini kilitler.
4. **Para birimi uyuşmayan tahsilat kendi sayacında, hesaba girmez** (R18, X8, C3) — *neden:* borç zinciri para birimini hiç okumuyor; uyuşmayan kayıtta satış kuruyla çarpım anlamsızdır, borcu düzeltmek ise kapsam dışı.
5. **Kur farkının tabanı kaydın `tutar` alanı** (R19) — *neden:* kart satırının saklanan tutarı komisyon ve KDV eklenmiş tutardır; komisyonu düşmek farkı üçüncü bir rakama bağlar ve `sumPayments` ile ayrışır.

**Önemli**

6. **Sunucu değişmez, `kur` alan listesine eklenmez** (C7) — *neden:* liste hesap atama istisnasının kapsamı; kuru eklemek müşteri yetkisi olmayan kullanıcıya vergi rakamını değiştirme yolu açar.
7. **Kur dört ondalık, ilk ödemenin kuru `satisKuru`'ndan** (R2/2) — *neden:* iki rakam aynı kaynaktan gelmezse aynı gün yapılan ödemede yuvarlamadan kuruş doğar ve her döviz satış nedensiz kambiyo satırı üretir.
8. **Kur satır başına** (R1, R1/2) — *neden:* bir formda nakit ve çek satırı birlikte girilebiliyor, tek form kuru çekin kendi gününü kaybeder.
9. **Kambiyo iki satır, kâr ve zarar ayrı beslenir** (R10, R11) — *neden:* tek rakam döndüren modül iki satırı besleyemez ve matrahta kâr ile zarar netleşir.
10. **İşaret kuralı açıkça yazılır ve gider tarafının tersidir** (R7/2) — *neden:* iki kaynak tek alanda toplanırsa kâr ile zarar yanlış yönde götürür.
11. **Okuyucu aylık raporun kümesiyle çağrılır** (R10/2) — *neden:* ikinci bir müşteri dizisi iki farklı kambiyo rakamı doğurur.
12. **Yalnız alınmış sayılan tahsilatlar** (R20) — *neden:* tahsil edilmemiş çekin kuru gerçekleşmemiş bir farktır, dönem sonu değerlemesidir (X2).
13. **Ciro edilmiş tahsilat girmez** (R20/2) — *neden:* ciroda şirkete TL girmez, tahsilat kuru diye bir an yoktur.
14. **Çekte tahsil günü, kartta ödeme tarihi** (R13) — *neden:* tek cümlede "hesaba girdiği gün" demek kartta uygulanamaz bir tarihe işaret ediyor.
15. **Düzenlemede kayıtlı kur korunur, öneriyle ezilmez** (R4) — *neden:* salt okunur yapmak yanlış girilmiş kuru düzeltmeyi imkânsız kılar.
16. **Eksik sayısı iki yerde görünür** (R6, R12) — *neden:* rakamı kullanan yer Kâr ve Vergi, kaydı düzeltme yeri tahsilat satırı.

**Küçük**

17. **Satır numarası düzeltildi** (Context, Ölçüm K) — *neden:* `:227` kaymış; yanlış atıf geliştiriciyi yanlış satıra götürür.
18. **Borç zincirinin para birimi cümlesi düzeltildi** (Context, Ölçüm G) — *neden:* spec zinciri para birimi duyarlı sanıyordu, oysa hiç okumuyor.
19. **`tahsilatTarihi` alanının olmadığı yazıldı** (Context, Ölçüm A) — *neden:* R13 öyle bir alan varsayıyor gibi okunuyordu.
20. **Kurun sınırları ve sapma uyarısı yazıldı** (R2/3) — *neden:* geçersiz kurun reddi ile şüpheli kurun uyarısı ayrı sorulardır.
21. **Alan adı ve anlamı sabitlendi** (C4) — *neden:* aynı ad iki yerde ters yönde okunuyor, yorum olmadan yanlış çarpım yazılır.
22. **Alan yazımı C1'den muaf** (C1) — *neden:* beş alanlı hareket yazıcısı tahsilatın tek alanına uymuyor.
23. **Yapısal asimetri yazıldı** (Context) — *neden:* giderde `tutar` TL, tahsilatta kaydın para birimi; TL karşılığı tahsilatta türetilir.
24. **`ui.jsx` döngü gerekçesi çıkarıldı** (Context, Ölçüm K) — *neden:* yasak başka bir dosyanın içe almasıyla ilgili, kur alanının yuvası 0063 deseni.
25. **İki kurucu etkilenen alanlara yazıldı** (başlık tablosu, Ölçüm V) — *neden:* biri atlanırsa ilk ödemenin kuru hiç yazılmaz.
26. **Kasa bakiyesinin etkilenmediği yazıldı** (C10) — *neden:* hesap bakiyesi tahsilatın para biriminde yürüyor, TL karşılığı hiçbir bakiyeye girmemeli.
27. **Kuruş kuralının tabanı yazıldı** (C5) — *neden:* tek çarpımda farkı kurla çarpmak yuvarlama artığı üretir.
28. **Aralığın uçları ve tarihsiz kayıt** (R10/3) — *neden:* `kurFarkiToplami`'nın kuralı tekrar edilmezse ikinci bir aralık yorumu doğar.
29. **Çöp ve sahipsiz kuralı** (R20/3) — *neden:* aylık raporla aynı küme olmazsa iki rakam ayrışır.
30. **AC-21'in ölçütü yazıldı** (AC-21) — *neden:* kârlılık satış kuruyla hesaplanıyor, ölçüt `satisKurBilgisi`'nin dönüşüdür.
31. **Sürüm notu tamamlandı** (Definition of Done) — *neden:* güncellenmemiş istemcinin düzenlemesi alanı düşürür (0114'ün alan alan form dersi).
32. **Etkilenen alanlar genişletildi** (başlık tablosu) — *neden:* tüketici `karVergi.js`, ikinci form ve sunucunun değişmediği listede yoktu.

### QA turu karar kaydı (2026-12-07)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Döviz TL satırı satış kurlarıyla | C9, R16, AC-29 |
| 2 | Bloklayıcı | Kur günü ile dönem günü tek okuyucu | R13, R13/2, AC-10, AC-30 |
| 3 | Bloklayıcı | Para birimi değişimi uyarılır | R17, C6, AC-31 |
| 4 | Bloklayıcı | Para birimi uyuşmazlığı kendi sayacında | R18, X8, C3, AC-32 |
| 5 | Bloklayıcı | Farkın tabanı kaydın tutarı | R19, AC-33 |
| 6 | Önemli | Sunucu değişmez | C7, AC-27, AC-34 |
| 7 | Önemli | Dört ondalık ve ilk ödemenin kuru | R2/2, AC-35, AC-36 |
| 8 | Önemli | Kur satır başına | R1, R1/2, AC-37 |
| 9 | Önemli | Kambiyo iki satır | R10, R11, AC-38 |
| 10 | Önemli | İşaret kuralı | R7/2, AC-39 |
| 11 | Önemli | Okuyucunun girdisi | R10/2, AC-40 |
| 12 | Önemli | Yalnız alınmış sayılan | R20, AC-41 |
| 13 | Önemli | Ciro girmez | R20/2, AC-42 |
| 14 | Önemli | Çekte tahsil günü, kartta ödeme tarihi | R13, AC-43 |
| 15 | Önemli | Düzenlemede kur korunur | R4, AC-44 |
| 16 | Önemli | Eksik sayısı iki yerde | R6, R12, AC-45 |
| 17 | Küçük | Satır numarası | Context, Ölçüm K |
| 18 | Küçük | Borç zinciri cümlesi | Context, AC-54 |
| 19 | Küçük | `tahsilatTarihi` yok | Context, Ölçüm A |
| 20 | Küçük | Kurun sınırları ve sapma | R2/3, AC-46 |
| 21 | Küçük | Alan adı ve anlamı | C4, AC-47 |
| 22 | Küçük | Tek alanlık yazıcı | C1, AC-48 |
| 23 | Küçük | Yapısal asimetri | Context |
| 24 | Küçük | Döngü gerekçesi çıkarıldı | Context |
| 25 | Küçük | İki kurucu | Başlık tablosu, AC-55 |
| 26 | Küçük | Kasa bakiyesi etkilenmez | C10, AC-49 |
| 27 | Küçük | Kuruş kuralının tabanı | C5, AC-50 |
| 28 | Küçük | Aralığın uçları | R10/3, AC-51 |
| 29 | Küçük | Çöp ve sahipsiz | R20/3, AC-52 |
| 30 | Küçük | Kârlılık ölçütü | AC-21, AC-56 |
| 31 | Küçük | Sürüm notu | AC-53, Definition of Done |
| 32 | Küçük | Etkilenen alanlar | Başlık tablosu |

### Plan turunda verilen kararlar (2026-12-07)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/0169-uygulama-plani.md`).

33. **Çek satırında kur önerilmez** (R13, AC-9, AC-43) — yeni tahsilatın çek satırında kur alanı çizilir ama doldurulmaz; ipucu "Çekin kuru tahsil edildiği günün kurudur; çek tahsil edilince ödemeyi düzenleyip girin." Satır öneriyle dolduktan sonra yöntemi Çek'e çevrilirse dokunulmamış öneri silinir. Tahsil edilmiş çekin düzenlemesinde "Günün kurunu kullan" düğmesi çıkar; tahsil günü bugünse ipucu "bugünün kuru" der, değilse `ONERI_BUGUN_IBARESI`. AC-9 ve AC-43'ün "önerilir"i bu düğmedir. *neden:* uygulamada geçmiş kur yok; olmayan bir günün kurunu uydurmak yanlış kambiyo doğurur, Kasa'nın çek ekranından tahsilata yazmak C7'nin yetki ayrımını bozar.
34. **Düzenleme formu hiçbir zaman kendiliğinden doldurmaz** (R4, R14, X1) — kursuz kaydın düzenlemesinde alan boş açılır, öneri yalnız "Günün kurunu kullan" düğmesiyle gelir. *neden:* eski bir tahsilatı açıp kaydetmek ona bugünün kurunu damgalardı.
35. **Öneri dört ondalığa yuvarlanır, doğrulama her zaman elle kuralıyla** (R2/2, AC-35) — öneri `ondalikYuvarla(…, 4)` ile alana gelir ve kur her yolda `KUR_KAYNAK.ELLE` ile çözülür. *neden:* `satisKuruUygula`'nın yuvarlamasıyla aynı rakam; aynı gün fark sıfır.
36. **İlk ödemenin kuru `satisKuru`'dan** (R2/2, AC-36) — formda öneri `satisKuruUygula`'nın salt okunur çağrısından gelir (fonksiyon değişmez, C6); satır geçici `_kurKaynak: "oneri"` taşır ve kayıtta dokunulmamış satıra kaydın `satisKuru`'su yazılır. Çevrimdışıysa iki taraf boş kalır.
37. **R15'in okunuşu** — "bütün çıktılar" hesap ve rapor çıktılarıdır (borç, ciro, KDV, alacak, aylık rapor, Finans, Excel, Kâr ve Vergi rakamları). Zaman çizelgesi rozeti, Kâr ve Vergi eksik ibaresi ve `DOVIZ_TL` ibaresi spec'in bilinçli eklemeleridir; kıyas onları ayıklar (`tests/fixtures/0169-ayikla.js`).
38. **Rozet sayaçla aynı kümeyi gösterir** (R6) — rozet yalnız kur farkına girebilecek (alınmış sayılan, para birimi uyuşan, ciro edilmemiş, müşterisi canlı, satış kuru kayıtlı) kursuz döviz tahsilatta çizilir; ölçüt tek yüklem `kurFarkiUygunMu`. *neden:* bekleyen çekte ve uyuşmayan kayıtta yanıltıcı uyarı olmasın.
39. **Rozette tarih kapısı yok** — 2026 tahsilatları da rozet taşır. *neden:* spec tarih sınırı yazmıyor; kullanıcı bildiği kuru girebilir, 2026 kambiyosu zaten elle giriliyor.
40. **Satış kuru olmayan kayıt kendi sayacında** (AC-13) — `satisKurusuz`, aynı ibarede ayrı cümle. *neden:* yoksa rakam sessizce eksik kalır; düzeltme yeri müşteri kaydıdır, "kur girilmedi" ile karışmamalı.
41. **Küme kur farkı modülünde aynı iki adımla kurulur** (R10/2, R20/3) — `deletedAt` süzmesi ve `sahipsizHaric(canliMusteriler, { payments })`; çapraz test aylık raporun tahsilat kümesiyle aynı kimlikleri sabitler. Çöpteki tahsilat sayılmaz, müşterisi çözülemeyen ya da çöpte olan `sahipsiz` sayacına girer. *neden:* `aylikRapor.js`'e dokunmamak (C3).
42. **Excel'e kur sütunu eklenmez.** *neden:* spec istemiyor, R15 birebirliği bozulurdu.
43. **Kartın dönemi sonradan değişebilir** — `isPaymentReceived` bugünün tarihiyle çalıştığı için blokajı sonra biten kart, hesaplandığı ana göre döneme sonradan girer (aylık raporla aynı davranış); kapanmış dönem donmuş kalır. `CLAUDE.md` ve sürüm notunda yazılı.
44. **`DOVIZ_TL` satırının adı değişmez** — ibare ve uyarı satırın altında ayrı metin; tarihsiz tahsilat her dönemin eksik sayacında görünür ve ibare bunu söyler. *neden:* kapanış görüntüleri ve rapor satırları ada bağlı.

---

## Acceptance Criteria

**Alan ve form**

- **AC-1.** Para birimi döviz olan formun her tahsilat satırında kur alanı çizilir.
- **AC-2.** TL tahsilatta kur alanı çizilmez ve kayda yazılmaz.
- **AC-3.** Kur alanı günün kuruyla önerilir.
- **AC-4.** Günün kuru alınamadıysa alan boş gelir ve neden yazılır; kayıt yapılabilir.
- **AC-5.** Kullanıcı önerilen kuru değiştirebilir.
- **AC-6.** Kaydedilen kur sonradan günün kuru değişse de aynı kalır.
- **AC-7.** Kuru girilmemiş döviz tahsilat kaydedilir ve geçerlidir.
- **AC-8.** Kur alanı boşken kayıt gövdesine anahtar yazılmaz.
- **AC-9.** Çek tahsilatında kur, çekin tahsil edildiği günün kuru olarak önerilir.
- **AC-10.** Kredi kartı tahsilatında kur, **ödeme tarihinin** kuru olarak önerilir (blokaj bitişinin kuru kullanılmaz).
- **AC-11.** Geçersiz kur (sıfır, negatif, sayıya çevrilemeyen) reddedilir ve neden yazılır.

**Kur farkı hesabı**

- **AC-12.** Kur farkı, tahsilatın kuru ile satışın kuru arasındaki farktan hesaplanır.
- **AC-13.** Satışın kuru yoksa fark hesaplanmaz ve kayıt bu hesaba girmez.
- **AC-14.** Tahsilatın kuru yoksa fark hesaplanmaz.
- **AC-15.** Kur farkı kâr ve zarar olarak ayrı toplanır.
- **AC-16.** Dönem toplamı tarih aralığına göre hesaplanır.
- **AC-17.** Kuru girilmemiş tahsilat sayısı dönem özetinde ayrıca döner.
- **AC-18.** Bütün hesaplar kuruş tamsayısıyla yapılır.

**Yalıtım**

- **AC-19.** Kalan borç bu işten önceki değeriyle birebir aynıdır.
- **AC-20.** Ciro, KDV, tahsilat toplamı ve alacak bu işten etkilenmez.
- **AC-21.** Makina kârlılığı ve parti maliyeti bu işten etkilenmez; ölçüt `satisKurBilgisi`'nin dönüşünün değişmemesidir (`durum` `tl`, `kayitli`, `yaklasik`, `yok`).
- **AC-22.** Kur girilmemiş veride bütün çıktılar spec öncesiyle birebir aynıdır (kıyas testi).
- **AC-23.** Satışın kuru bu işte hiçbir yolda yeniden yazılmaz (tarama).

**Tüketici ve koruma**

- **AC-24.** Kâr ve Vergi ekranının kambiyo satırı, satış tahsilatı farkını da içerir.
- **AC-25.** Kaynakta ikinci bir kur ayrıştırıcı yoktur; kur ilkelleri `doviz.js`'ten gelir (tarama).
- **AC-26.** Kur farkı çarpımı yalnız tek hesap modülünde geçer (tarama).
- **AC-27.** Kur bugünkü tahsilat yetkileriyle yazılır; `TAHSILAT_IZINLI_ALANLAR.payments` listesi **değişmemiştir** ve müşteri grubu kısıtlı kullanıcı kuru yazamaz.
- **AC-28.** Yeni eylem izni ve yeni veri bölümü eklenmemiştir (tarama).

**QA turu kriterleri (2026-12-07)**

- **AC-29.** Döviz satışların TL karşılığı satırı satış kurlarıyla girileceğini ekranda ve çıktıda yazar; satırın altında engellemeyen uyarı çizilir.
- **AC-30.** Kurun günü ile tahsilatın dönem günü aynı okuyucudan gelir; aylık raporun tahsilat ayı değişmez.
- **AC-31.** Tahsilatı olan makinanın para birimi değiştirilebilir ve uyarı çizilir; uyarı kaydı engellemez.
- **AC-32.** Para birimi makinanın para biriminden farklı olan tahsilat kur farkına girmez ve kendi sayacında döner.
- **AC-33.** Kart tahsilatında kur farkının tabanı kaydın tutar alanıdır; komisyon kesintisi tabandan düşülmez.
- **AC-34.** Sunucunun tahsilat alan listesi değişmemiştir (tarama); kur yazımı müşteri grubu yetkisi ister.
- **AC-35.** Dört ondalıktan fazla kur reddedilir ve neden yazılır.
- **AC-36.** Satış anındaki ilk ödemenin kuru kaydın satış kurundan önerilir; aynı gün kaydedilen ödeme sıfır kur farkı üretir.
- **AC-37.** Aynı formda iki satıra iki ayrı kur girilir ve ikisi de kendi satırına kaydedilir.
- **AC-38.** Kâr toplamı Kambiyo kârı satırına, zarar toplamı Kambiyo zararı satırına gider; iki satır ayrı beslenir.
- **AC-39.** Tahsilat kuru satış kurundan büyükken sonuç kâr, küçükken zarar sayılır.
- **AC-40.** Dönem toplamı aylık raporun müşteri ve tahsilat kümesinden okunur (tarama).
- **AC-41.** Bekleyen çek, blokajı bitmemiş kart ve karşılıksız çek kur farkına girmez.
- **AC-42.** Ciro edilmiş tahsilat kur farkına girmez ve nedeni sayaçta görünür.
- **AC-43.** Çek tahsilatında kur çekin tahsil gününün, kart tahsilatında ödeme tarihinin kuruyla önerilir.
- **AC-44.** Düzenleme formu kayıtlı kuru gösterir, öneriyle ezmez ve tutar değişince kuru yeniden önermez.
- **AC-45.** Kuru girilmemiş tahsilat sayısı Kâr ve Vergi ekranında ve tahsilat satırının rozetinde görünür.
- **AC-46.** Günün kurundan yüzde ellinin üzerinde sapan kur uyarı doğurur ama kaydı engellemez.
- **AC-47.** Kaydedilen alanın adı `kur`'dur ve anlamı "1 birim = X TL" olarak yorumda yazılıdır.
- **AC-48.** Kur alanı tek alanlık yazıcıdan geçer; yazıcı alanı her çağrıda siler ve yalnız doluyken yazar.
- **AC-49.** Kur alanı kasa hesap bakiyesini değiştirmez ve TL karşılığı hiçbir bakiyeye yazılmaz.
- **AC-50.** Fark iki TL karşılığının kuruş değerlerinin çıkarmasıdır; tek çarpımla hesaplanmaz (tarama).
- **AC-51.** Aralığın iki ucundaki tahsilat hesaba girer; tarihsiz tahsilat girmez ve eksik sayacına girer.
- **AC-52.** Çöpteki tahsilat, çöpteki müşteri ve müşterisi çözülemeyen tahsilat hesaba girmez.
- **AC-53.** Sürüm notu güncellenmemiş istemcinin düzenlemesinin kur alanını düşüreceğini söyler.
- **AC-54.** Borç zincirinin para birimini okumadığı ölçümle sabitlenir; bu işten sonra da aynı kalır.
- **AC-55.** İki kayıt kurucusu da kuru yazar; ilk ödeme ve tahsilat formu aynı alanı üretir.
- **AC-56.** `satisKurBilgisi`'nin dönüşü bu işten önceki ile birebir aynıdır.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Dört nokta kuralı uygulandı; `db-roundtrip` ve `db-clean-install` kapsıyor.
- [ ] Sunucu **değişmedi** ve bu `server-authz` ile sınandı: `TAHSILAT_IZINLI_ALANLAR.payments` listesi aynı, müşteri grubu kısıtlı kullanıcı kuru yazamıyor (C7).
- [ ] Kur ayrıştırma ve öneri `doviz.js`'ten alındı; ikinci ayrıştırıcı taraması yeşil. Alan yazımı tek alanlık kendi yardımcısındadır (C1 muafiyeti).
- [ ] Kambiyonun iki satırı ayrı beslendi ve `DOVIZ_TL` satırının ibaresi ile uyarısı eklendi (C9, R16).
- [ ] Yalıtım kıyası (AC-22) spec öncesi koddan üretilen altın dosyayla geçti; kıyas borç, ciro, KDV, alacak, tahsilat kovaları ve `satisKurBilgisi`'nin dönüşünü kapsıyor (AC-54, AC-56).
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0169-piksel-raporu.json`); taban rapor kapanışta yenilendi.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavram `CLAUDE.md`'ye yazıldı: 2026'nın geriye dönük hesaplanamadığı, döviz satışın TL karşılığı satırının satış kurlarıyla girildiği (C9) ve borç zincirinin para birimini okumadığı açık bulgusu (X8).
- [ ] Sürüm notu yazıldı: **önce sunucu PC**, sonra bütün istemciler; güncelleme bitene kadar döviz tahsilatın kuru girilmez. Not iki maddeyi ayrıca söyler: güncellenmemiş bilgisayarın tahsilat düzenlemesi `kur` alanını **düşürür** (form alan alan kurulduğu için, 0114'ün dersi) ve o bilgisayarda girilen tahsilat kursuz kalıp eksik sayacına düşer.
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 3 | QA turu (32 bulgu) ve plan turu (Karar 33–44) |
| **Düzeltme turu sayısı** | 1 | Triyaj: 6 bulgu |
| **Bulgu gerçek/gürültü oranı** | 6 / 0 | Beşi test boşluğu ya da küçük kusur; biri bilgi (sahipsizHaric adımı, dokunulmadı) |
| **Regresyon sayısı** | 0 | Kıyas altını ve tam takım yeşil |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** İki yoldan aynı rakama varan bir güvence (formun önizlemesi ile kaydın satış kuru) testte ölçülemez: yollardan birini silen mutasyon eşdeğer kalır. Önizleme günün kurunu izlediği sürece ilk ödemenin satış kuru aktarımı arayüzden sınanamıyordu; öneri bağlama bağlanınca (para birimi, çek) aktarım gerçek bir iş yaptı ve test onu yakaladı. Bir korumanın testini yazarken önce o korumayı silip testin düşüp düşmediğine bakmak gerekir.
