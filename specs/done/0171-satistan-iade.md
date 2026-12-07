# 0171 — Satıştan iade (makina)

| | |
|---|---|
| **Durum** | Tamamlandı (commit `6299f004`; plan `specs/done/0171-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-07 plan turu, Karar 34–46) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-07: 33 bulgu (6 Bloklayıcı / 12 Önemli / 15 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (`IADE_TIPI`'nin dört girişi, X1'in "uygulama fatura kesmiyor" gerekçesi, dönüş ölçütünün kalıcı sanılması) |
| **Kapsam** | **Yalnız makina iadesi** (QA turu Karar 18); Extra Kalıp, yedek parça ve servis iadesi X8 ile ikinci spec'e devredildi |
| **Etkilenen alanlar** | Makina satış kaydı (`customers`); yeni veri bölümü `iadeler`; stok dönüşü (`src/lib/musteriKaskad.js` ve `Customers.jsx` zinciri); `src/lib/makinaMaliyeti.js` (`makinaListesi` kapısı, R29); `src/lib/utils.js` (borç zinciri, R14/2); `src/lib/aylikRapor.js` (iade kovası); `src/lib/karVergi.js` ve Kâr ve Vergi ekranı (spec 0167); `src/lib/kasa.js` (sekizinci hareket türü, R23/2); zincir: `electron/db.cjs`, `electron/serverAuth.cjs`, `src/lib/merge.js`, `src/App.jsx`, `src/lib/yedekPaketleri.js`, `src/lib/bolumAdlari.js`, `src/components/settings/SettingsTrash.jsx` |
| **Bağımlı spec'ler** | 0167 (Kâr ve Vergi: iade satırının tüketicisi), 0065 (stok hareketi ve karşı hareket), 0136 (donmuş parti maliyeti), 0090 (parti genel gider payı), 0114/0164 (fatura tipi ve KDV) |

---

## Intent

İade kavramı uygulamada **hiç yok**. Bir makina ya da parça iade edildiğinde bugün yapılabilecek tek şey satış kaydını çöpe atmaktır; bu da raporu **geriye dönük değiştirir**, çünkü aylık rapor canlı kayıtlardan hesaplanıyor. Mart'ta kesilen bir faturanın Kasım'da iadesi, Mart raporunu bozar ve muhasebeyle mutabakatı imkansız kılar.

Muhasebenin tablosunda satıştan iade 428.147,98 TL, yani toplam satışın yaklaşık yüzde ikisi. Bu rakam uygulamada görünmüyor.

İade dönemsel bir harekettir: **satış kendi ayında kalır, iade kendi ayında doğar**. Bu iş bittiğinde iade kendi kaydıyla girilecek, ciro ve KDV'den kendi ayında düşülecek, makina stoğa dönecek ve tahsil edilmiş bedel kasadan geri çıkacak.

**QA turunda iş ikiye bölündü (Karar 18).** Bu spec yalnız **makina iadesini** kapsar; Extra Kalıp, yedek parça ve servis iadesi X8 ile ikinci spec'e devredildi ve o türlere verilen kurallar R3/2, R3/3 ve R3/4'te kayıtlıdır. Gerekçe: altı bloklayıcının hepsi makina tarafındadır (stok dönüşü, parti maliyeti, borç zinciri, geri ödeme), dört satış türünü tek turda taşımak 0167 boyunda bir pakettir ve makina iadesi Kâr ve Vergi satırını tek başına besleyebilir.

**QA turunda çıkan dört sınır, bu işin şeklini belirliyor.** Birincisi: `makinaListesi` çöpte olmayan her müşteriyi ve her stok satırını bir makina sayıyor, yani stoğa dönen makina müşteri kaydı da canlı kaldığı için **iki kez** sayılır ve partinin payı R26'nın istediğinin tersine küçülür; bu yüzden iade edilen kayıt listenin müşteri kolundan düşer (R29). İkincisi: Kâr ve Vergi'nin gelir satırları aylık raporun fatura tipi kırılımlarını okuyor ve `IADE` satırı tablonun **gider** tarafındadır, yani iadeyi kovalardan düşmek çift sayım üretir; iade ayrı kovadır (R9, R11). Üçüncüsü: geri ödeme bugünkü yedi hareket türünden hiçbirine sığmıyor, sekizincisi gerekiyor (R23/2). Dördüncüsü: borç zinciri iade dizisini hiç almıyor ve on iki çağrı yeri var (R14/2).

Analistin daha önceki değerlendirmesinde bu madde **"işletme için en değerli madde"** diye işaretlenmişti: vergi tablosunun bir satırı olmasının ötesinde, bugün iade edilen bir makina için uygulamada yapılacak doğru bir şey yok.

---

## Requirements

### A. İade kaydı

- **R1.** İade kendi kaydıdır ve bir satışa bağlanır: hangi satışın iadesi olduğu kayıtlıdır.
- **R2.** İadenin **kendi tarihi** vardır ve satışın tarihinden bağımsızdır.
- **R2/2.** Tarih zorunludur, takvimde geçerlidir (`gecerlilik.gecerliGunMu`), **gelecek olamaz** ve **satış tarihinden önce olamaz**; ikisi de engeldir. Kapanmış bir Kâr ve Vergi dönemine (spec 0167) düşen iade kaydedilir ama o dönemin donmuş tablosunu değiştirmez ve orada sapma olarak bildirilir.
- **R3.** **Bu spec yalnız makina iadesini kapsar** (Karar 18). Extra Kalıp, yedek parça ve servis iadesi X8 ile ikinci spec'e devredildi; o türlere verilen kurallar aşağıda kayıtlıdır ve ikinci spec'te aynen geçerlidir.
- **R3/2.** *(İkinci spec, devredilen kural.)* **Servis iadesi yalnız bedel iadesidir:** işçilik ve bizim parça bedelimiz (kalem seçimiyle); parça iadeyle stoğa dönmez, parçanın stoktan dönüşü bugünkü ayrı işlemdir (`servisParcaGeriAl`). Anlaşmalı ve dış servisin işçiliği bizim gelirimiz olmadığı için iade edilemez ve nedeni yazılır.
- **R3/3.** *(İkinci spec, devredilen kural.)* Adet yalnız **yedek parçada** girilir (stok dönüşü ondan türer); Extra Kalıp'ta iade **kalıp satırı seçimiyle** yapılır (satış bir kalıp listesi taşır), serviste yalnız tutar girilir.
- **R3/4.** *(İkinci spec, devredilen kural.)* Yedek parça iadesinde **adet ve tutar ayrı alanlardır**: stok dönüşü yalnız adetten, ciro ve KDV yalnız tutardan hesaplanır; adedi sıfır iade (yalnız bedel) stoğa hiç dokunmaz. Tek alanla girilirse kısmi tutar iadesi stoğu yanlış döndürürdü.
- **R4.** **Makina iadesi her zaman tamdır:** yarım makina iade edilemez, adet alanı yoktur. Kısmi tutar bir bedel indirimidir ve X3 ile kapsam dışıdır.
- **R5.** Bir satışın iadelerinin toplamı satış bedelini aşamaz.
- **R5/2.** **Taban faturanın matrahıdır** (`faturaBedeliOf`, KDV hariç) ve sınır odur; KDV o matrahtan tek kapıdan türer, borçtan düşen tutar matrah artı KDV'dir. Makina kaydında üç tutar var (`fabrikaSatisBedeli` borcun ve `calcCiro`'nun tabanı, `faturaBedeli` KDV ve fatura tipi kırılımının tabanı, `gercekSatisBedeli` kârlılığın kuralı); fabrika satış bedelini sınır yapmak faturalı satışta iadeyi KDV kadar eksik gösterirdi.
- **R6.** İade, satışın fatura tipini ve KDV kuralını izler: faturalı satışın iadesinde KDV de iade edilir, faturasızda KDV yoktur, KDV istisnalı ve ihraç kayıtlı satışta satışın kuralı uygulanır.
- **R6/2.** **Kural kayıt anında donar:** iade kaydı satıştan okunan değerleri kendi içinde saklar (fatura tipi, KDV oranı, tevkifat payı ve paydası, ihraç kayıtlı ve KDV istisnalı işaretleri) ve hesap o donmuş kümeyle `satisKdvBolumu`'ndan geçer (spec 0079'un kart tabanı anlık görüntüsü ve spec 0169'un `payments.kur` deseni). Satıştan **canlı** okunursa, satışın fatura tipi sonradan düzeltilince geçmiş ayda kesilmiş iadenin KDV'si de değişir ve bu spec'in bütün gerekçesi olan dönemsellik kırılır. Satışın tipi sonradan değişirse iade satırında uyarı yazılır, rakam değişmez.
- **R7.** İade kaydı açıklama ve iade nedeni taşıyabilir; ikisi de **serbest metindir** (tanım listesi değil), kırpılır ve en çok 200 karakterdir. Nedenin tanım listesi olması gerekirse ayrı iştir.
- **R8.** İade silinebilir ve çöp kutusuna gider; silinince etkileri geri alınır.
- **R8/2.** Çöpteki iade hiçbir toplama girmez. Satışı çöpe atılmış iade toplamda **kalır** ve ekranda "satışı silinmiş" ibaresiyle görünür (spec 0170 R17 deseni); sessizce kaybolmaz.

### B. Raporlama

- **R9.** İade **ayrı bir kovadır** ve kendi ayında düşülür: `ciroNet` ve KDV özeti iadeyi düşer, **fatura tipi kırılımları ve adetler değişmez** (kovaların içine negatif tutar yazılmaz, spec 0170'in reddettiği desenin aynısı). Satışın ayı değişmez. Ölçüm: Kâr ve Vergi'nin gelir satırları `donemGeliri` ile o kırılımları okuyor, bu yüzden kovalardan düşmek R12'nin otomatik iade satırıyla **çift sayım** üretirdi.
- **R10.** İade, hesaplanan KDV'yi kendi ayında düşürür: "bu ay doğan toplam KDV"den düşülür ve beyan özetinde dipnotla söylenir. Tevkifatlı satışın iadesinde alıcının beyan edeceği pay da ters işaretle yazılır (spec 0079'un `tevkifatliSatis` kutusu deseni).
- **R11.** Aylık raporda iade kendi başlığında görünür: adet, tutar ve KDV.
- **R11/2.** Kutunun yeri gelir başlıklarından sonra "SATIŞTAN İADE"; motorun dönüşündeki alan **yalnız kayıt varken** vardır (spec 0170'in diğer gelirler kutusunu koşullu alanla çizen kararıyla aynı desen), kayıt yokken alan hiç yoktur ve çıktı birebir eskidir (AC-31).
- **R12.** Kâr ve Vergi ekranında (spec 0167) **gider tarafındaki** "Satıştan iade" satırı bu kayıtlardan otomatik dolar (`kaynak: "elle"` → `"oto"`); **gelir satırlarına dokunulmaz.** Ölçüm: o satır `TARAF.GIDER` tarafındadır, gelir satırları ise kırılımların TRY kovasını okur; iki tarafa birden yazmak aynı iadeyi iki kez düşürür.
- **R13.** İade, satışın kendi kaydını **değiştirmez**: satış bedeli, tarihi ve fatura tipi olduğu gibi kalır.
- **R14.** Müşterinin kalan borcu iade kadar azalır.
- **R14/2.** `calcKalanBorc`'a **isteğe bağlı** dördüncü parametre `iadeler` eklenir (verilmezse çıktı birebir eskidir; C10 ve AC-31 bunu zaten şart koşuyor); iade tahsilatla aynı tarafta düşülür ama **`sumPayments`'a karıştırılmaz**. Ölçüm: bugün `calcKalanBorc(customer, payments, kdvRates)` ve `calcCiro(customer, kdvRates, payments)` iade dizisi almıyor ve `src` altında on iki çağrı yeri var (App, Customers, CustomerAddEditForm, CustomerDetailModal, deriveCustomerDetail, SettingsTrash, Dashboard). İadeyi tahsilat saymak tahsilat yöntem kırılımına ve spec 0169'un kur farkı kümesine sahte satır sokardı. Borç özeti, Anasayfa ve Finans'ın Toplam Alacak'ı aynı okuyucudan beslendiği için kendiliğinden düzelir.
- **R15.** Dışa aktarmada iade görünür: müşteri raporunun sonuna "İade Tutarı" ve "İade Tarihi" sütunları (spec 0114'ün iki sütun deseni) ve Finans Özeti'ne iade satırı; kayıt yoksa hücreler boştur.

### C. Makina iadesinde stok

- **R16.** İade edilen makina stoğa döner; stok satırı iade edildiğini belirten bir notla doğar.
- **R16/2.** **Ölçüt not değil kalıcı alandır:** dönen satır `iadeId` taşır ve dönüşün tanınması ona bakar, not yalnız ekran metnidir. Satıra `uretimTarihi` ve `partiId` **açıkça yazılır** (bugünkü zincir zaten böyle yapıyor), böylece R17 ve R18 nota hiç bağlı olmaz. Ölçüm: `geriDonenStokMu(s)` tam olarak `s.note === "Silinen müşteriden geri döndü"` ve not kullanıcı tarafından düzenlenebilir (kodun kendi yorumu bunu söylüyor); `geriDonenStokBul` satırı not, model ve seri ile arıyor, kimlikle değil, yani aynı modelden iki iade ayırt edilemezdi.
- **R16/3.** Satır **her zaman** yazılır: bugünkü dönüş bloğunun `alreadyInStock` kapısı iade yolunda uygulanmaz. Ölçüm: o kapı aynı model ve serinin canlı bir satırı varsa (serisiz satışta o modelden serisiz satır varsa) hiçbir satır yazmıyor; silmede savunma, iadede sessiz veri kaybı olurdu. Seri çakışması engellemeyen uyarıdır.
- **R17.** Dönen makina **üretim tarihini ve parti bağını korur**; kalıp çapını (spec 0101) ve kit parçalarını da taşır, `makina_uretimi` log satırları yeni stok kimliğine bağlanır (bugünkü zincir). Makina stoğa **satışa hazır** durumuyla döner (`uretimDurumu` boş, spec 0100'ün bugünkü kuralı) ve müşterinin `makinaDurumu`'na (spec 0106) dokunulmaz.
- **R18.** Dönen makina, dönüş ayının üretimi olarak sayılmaz.
- **R19.** İade geri alınırsa (iade kaydı silinirse) dönen stok satırı yeniden düşülür.
- **R20.** Makina iadesi müşteri kaydını silmez: kayıt `iadeEdildi` işaretiyle canlı kalır ve geçmişte kalır. Satış bedeli, tarihi ve fatura tipi değişmez (R13).

### D. Parça iadesinde stok

- **R21.** *(İkinci spec, devredilen kural.)* İade edilen yedek parça stoğa geri eklenir; hareket **karşı hareket** olarak yazılır (spec 0065 deseni), satır silinmez. Servis parçası iadeyle dönmez (R3/2).
- **R21/2.** *(İkinci spec, devredilen kural.)* İade **kendi hareket tiplerini** kullanır (`satis_iadesi` gibi, okunur adı "Müşteri iade etti") ve `IADE_TIPI` haritasına değil kendi haritasına yazılır. Ölçüm: bugünkü `bayi_satis_iade`'nin okunur adı "Yedek parça satışı stoğa geri alındı", yani yanlış girişin düzeltmesi; iki kavramı tek tipte toplamak Stok Hareketleri penceresinde ve Stok Tutarlılığı raporunda kaydın neden değiştiğini kalıcı olarak kaybettirir. R22'nin kuralı net düşüm üzerinden aynen geçerlidir.
- **R22.** İkinci kez geri alma etkisizdir.

### E. Tahsilat ve kasa

- **R23.** İade edilen satışın tahsil edilmiş bedeli varsa geri ödeme kaydedilebilir: kasadan çıkan bir hareket.
- **R23/2.** Geri ödeme **sekizinci hareket türüdür** (`iadeOdemesi`): `hesapHareketleri`'nde, `iadeId` bağıyla, yönü hesaptan çıkan; izni `giderActions`'ta **`iade_odemesi`** ve Kasa sekmesi önkoşuludur (C9 bu kalem için esnetildi, çünkü bütün kasa hareketleri o boyutta ve o sekmededir). Ölçüm: `kasa.odemeDogrula` bir gider **kalemi** olmadan çalışmıyor ("Ödenecek kalem bulunamadı."), yani geri ödeme `odeme` olamaz; `duzeltme` bakiye düzeltmesidir ve raporda o adla görünür (spec 0151), `virman` iki hesap arasıdır. Bugün yedi tür var (ödeme, virman, avans, mahsup, düzeltme, ortak cari, temettü stopajı) ve var olan birini ödünç almak kasa motorunu, bakiyeyi, hesapsız listesini, hesap taşımayı, çöp kutusunu ve 0047 raporunu birden yanlış okuturdu.
- **R24.** Geri ödeme zorunlu değildir; iade kaydı geri ödeme olmadan da geçerlidir (alacak mahsubu olabilir).
- **R25.** Geri ödeme ile iade kaydı birbirine bağlıdır: iade silinince geri ödemenin ne olacağı kullanıcıya **iki seçenekle** sorulur. "Geri ödemeyi de sil" (hareket çöpe gider, bakiye döner; varsayılan) ve "geri ödemeyi bırak" (hareket kalır, iade bağı düşer, açıklamasına iadenin silindiği yazılır). Bağsız kalan bir hareket hiçbir listede görünmeden bakiyeyi değiştirirdi (spec 0049'un verilen çek dersi).

### F. Maliyet

- **R26.** İade edilen makina, **açık** partinin canlı makina adedini azaltır; o partinin makina başı genel gider payı yeniden hesaplanır.
- **R27.** Partinin maliyeti **dondurulmuşsa** (spec 0136) donmuş rakam korunur ve iade onu değiştirmez; sapma spec 0136'nın kendi kutusunda bildirilir. Kutu iade partinin canlı adedini değiştirdiği için kendiliğinden konuşur; metnine iade cümlesi ve kaç makinanın iade edildiği eklenir (spec 0092'nin "yayılan kalem" satırı deseni). Ölçüm: o kutu parti başına direkt maliyet ve pay kuruş eşitliğine bakıyor (`partiMaliyetSapmalari`) ve iade kavramını bilmiyor.
- **R28.** İadenin maliyet etkisi ekranda açıkça yazılır: hangi partinin payının değiştiği görünür.

### G. Ekran, liste ve kapı

- **R29.** İade edilen müşteri kaydı **`makinaListesi`'nin müşteri kolundan düşer** (tek satırlık kapı, `c.deletedAt` denetiminin yanında); stok kolu dönen satırı zaten sayar. Ölçüm: `makinaListesi` çöpte olmayan her müşteriyi ve çöpte olmayan her stok satırını bir makina sayıyor, yani R16 ile R20 birlikte uygulanınca aynı makina **iki satır** olur: partinin canlı adedi R26'nın istediğinin tersine artar, makina başı pay küçülür, model adetleri ve standart maliyet şişer, Parti Üretim Panosu aynı makinayı hem satıldı hem stokta gösterir. Kaydı silmek R13 ile R20'yi birlikte çiğnerdi.
- **R30.** İade kaydı **satışın kendi yerinden** girilir: makina iadesi müşteri detayının zaman çizelgesinden. Ayrı bir "İadeler" sekmesi açılmaz; liste müşteri detayında ve aylık raporda görünür.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Satış kaydı değiştirilmez** (R13): iade ayrı bir kayıttır ve satışın alanlarına yazılmaz. Böylece geçmiş ayın raporu yeniden hesaplandığında aynı sonucu verir.
- **C2.** **Çöpe atma iade değildir:** bugünkü silme davranışı aynen kalır; iade ikinci ve ayrı bir yoldur. Kullanıcıya hangisinin ne zaman kullanılacağı ekranda yazılır.
- **C3.** **Stok dönüşü tek yoldan:** makina dönüşü `musteriKaskad.js`'in bugünkü mekanizmasını (`GERI_DONEN_STOK_NOTU`, `geriDonenStokBul`, üretim tarihi ve parti bağının korunması) yeniden kullanır; ikinci bir dönüş yolu yazılmaz.
- **C4.** **Parça dönüşü karşı hareketle:** spec 0065'in kuralı aynen geçerlidir (`IADE_TIPI` haritası, net düşüm, `stokHareketi.js`); log satırı silinmez.
- **C5.** **KDV tek kapıdan:** iadenin KDV'si `utils.satisKdvBolumu` ailesinden okunur; ikinci bir KDV hesabı yazılmaz (spec 0079 ve 0114'ün kuralı).
- **C6.** **Yeni veri bölümü zinciri uygulanır** (ad "beşli kural" değil; adres sayısı dokuzdur ve spec 0132 bu yolu baştan sona geçti): tablo ve şema göçü, `BLOB_SECTIONS`, `SECTION_GROUP`, `BOLUM_SEKMELERI`, `MERGE_KEYS` ile App'in `apply` ve `silmeUygula` satırları, yedek paketi, iki `BOLUM_ADLARI` sözlüğü, kimlik sayacı listesi, çöp kutusu ve otuz günlük temizlik.
- **C7.** **Maliyet motoru değişmez:** iade, partinin canlı makina kümesini değiştirerek etki eder; `partiGenelPaylari` ve `makinaListesi` kendi kurallarıyla çalışmaya devam eder (R26).
- **C8.** Para hesapları kuruş tamsayısıyla yapılır.
- **C9.** Yeni eylem izinleri satışın kendi grubunda tanımlanır: makina iadesi **`customerActions`**'ta `cust_iade`. İkinci spec'in kimlikleri `cust_kalip_iade`, `yedek_parca_iade` ve `servis_iade_kaydi` olacaktır. **Tek istisna geri ödemedir:** `giderActions`'ta `iade_odemesi` ve Kasa sekmesi önkoşuludur (R23/2'nin gerekçesi).
- **C10.** İade kaydı olmayan veride uygulamanın bütün çıktıları bu spec'ten önceki hâliyle birebir aynıdır.
- **C11.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C12.** **Adlar sabittir:** veri bölümü ve tablo `iadeler`, satış bağı `satisTur` ile `satisId`, stok bağı `iadeId`. Bu adlar var olan stok hareketi tiplerinden (`IADE_TIPI`, `satis_iade`) ayrı tutulur ve ad tuzağı taraması yazılır (spec 0074 ve 0023 dersi).
- **C13.** **Satış çöpe atılırken iadesi onunla gider:** iade satışın kaskadına girer (aynı `deletedAt` damgası, `musteriKaskad` deseni) ve çöpten geri alma ikisini birlikte döndürür.
- **C14.** İade **satışın para biriminde** girilir (satıştan okunur, değiştirilemez); döviz satışın iadesinde iadenin kendi kuru girilir, çünkü Kâr ve Vergi yalnız TRY kovasını okuyor (spec 0169'un kuralı).
- **C15.** **Sunucu eşlemesi:** `iadeler` bölümünün `SECTION_GROUP`'u `customerActions`, `BOLUM_SEKMELERI` `["customers"]` (ikinci spec'te `"stock"` ve `"servis"` eklenir); ekleme ve silme `EYLEM_IDLERI` ile kayıt düzeyinde denetlenir; yeni hareket türü `hareketIzni`'ye eklenir.

### KAPSAM DIŞI

- **X1.** İade faturası belgesinin üretilmesi — *neden:* iade faturası entegratörden kesilir; uygulamanın bastığı yurt dışı faturası (`FaturaFormModal`, `buildFaturaHtml`) ayrı bir belgedir ve iade kavramı taşımaz (QA turunda düzeltilen gerekçe).
- **X2.** İade edilen makinanın yeniden satışında özel bir fiyat ya da maliyet kuralı — *neden:* dönen makina stoğun sıradan bir satırıdır; ikinci el ayrımı ayrı bir iştir.
- **X3.** İskonto, fiyat farkı ve ciro primi gibi satış sonrası düzeltmeler — *neden:* iadeden farklı kavramlar; gerekirse ayrı iş.
- **X4.** Garanti kapsamında değişimin iade olarak kaydedilmesi — *neden:* değişim bir iade + yeni satış değildir; servis mekanizması bunu zaten taşıyor.
- **X5.** Donmuş parti maliyetinin iadeyle yeniden hesaplanması — *neden:* spec 0136'nın donma kararı korunur; iade sapma olarak bildirilir (R27).
- **X6.** İadenin müşteriye otomatik alacak kaydı açması — *neden:* alacak satıştan türetiliyor; iade borcu azaltır (R14), ters yönde alacak kavramı yok.
- **X7.** Toplu iade (birden çok satışın tek işlemde iadesi) — *neden:* her iade kendi satışına bağlıdır; toplu giriş ayrı bir kolaylık işi.
- **X8.** Extra Kalıp, yedek parça ve servis iadesi — *neden:* altı bloklayıcının hepsi makina tarafındadır (iki kez sayılan makina, çift sayılan ciro, sekizinci hareket türü, borç zinciri) ve dört satış türünü tek turda taşımak spec 0167 boyunda bir pakettir. O türlerin kuralları R3/2, R3/3, R3/4 ve R21, R21/2'de kayıtlıdır ve yeni numara alacak ikinci spec'te aynen geçerlidir; bu spec'in bütün kuralları da orada geçerli kalır.

---

## Context

**İade kavramı kodda hiç yok.** Arama yapıldığında satış kaydını geri alan tek mekanizma silmedir ve silme kaskadı (`musteriKaskad.js`) kaydı çöpe atar. Aylık rapor canlı kayıtlardan hesaplandığı için çöpe atılan satış **geçmiş ayın raporundan da düşer**; bu, dönemsellik ilkesine aykırıdır ve kapanmış bir ayın mutabakatını bozar. R9 ile R13 bu yüzden birlikte yazıldı.

**Stoğa dönüş mekanizması hazır ve denenmiş.** Müşteri silindiğinde makinası stoğa dönüyor ve satır **üretim tarihini (`donenStokUretimTarihi`), parti bağını (`partiId`), kalıp çapını (spec 0101) ve kit parçalarını** taşıyor, `makina_uretimi` log satırları yeni stok kimliğine bağlanıyor; çöpten geri almada aynı satır yeniden düşülüyor. İade için gereken şey bu mekanizmanın ikinci bir tetikleyicisidir (C3), sıfırdan bir dönüş yolu değil. **Ama tanıma ölçütü kalıcı değil** (QA turunda düzeltilen varsayım): `geriDonenStokMu(s)` tam olarak `s.note === "Silinen müşteriden geri döndü"` ve not düzenlenebilir, `geriDonenStokBul` satırı not, model ve seri ile arıyor. Bu yüzden iade kalıcı bir `iadeId` alanı kullanır ve üretim tarihini satıra açıkça yazar (R16/2); `stokUretimTarihi` satırın kendi `uretimTarihi`'ni her zaman önce okuduğu için nota hiç ihtiyaç kalmaz. Bugünkü zincirin `alreadyInStock` kapısı da iade yolunda uygulanmaz (R16/3).

**Parça iadesinin deseni de hazır (ikinci spec'in konusu, X8).** Spec 0065 stok hareketini "yalnız büyüyen" bir kütük yaptı ve geri almayı **karşı hareketle** çözdü. `IADE_TIPI` bugün **altı** giriş taşıyor (`servis`, `bayi_satis`, `satis`, `makina_uretimi`, `set_uretimi`, `set_parcalama`; QA turunda düzeltildi, spec dördünü sayıyordu) ve **giriş** tiplerinin karşılığı ayrı bir haritada durur (`IPTAL_TIPI`: `set_girisi`, `parcalama_girisi`); giriş tipini `IADE_TIPI`'ne koymak `netDusumleri`'nin mutlak değeri yüzünden girişi düşüm saydırır (spec 0121 Karar 40). "Bu kayda ne düşüldü" sorusu net düşüme bakıyor ve ikinci geri alma etkisiz. R21 ve R22 bunu izler, ama **iade kendi tiplerini kullanır** (R21/2): bugünkü tiplerin okunur adı "stoğa geri alındı", yani yanlış girişin düzeltmesidir.

**Fatura tipi ve KDV tek kapıdan okunuyor.** `utils.satisKdvBolumu` bugün dört dallı: tevkifatsız, tevkifatlı, ihraç kayıtlı (spec 0114), KDV istisnalı (spec 0164). İadenin KDV'si satışın tipine göre bu kapıdan okunur (C5); iade için beşinci bir dal gerekmez, aynı kapı ters işaretle kullanılır.

**Parti maliyeti iki hâlde farklı davranır.** Spec 0090 ile açık partinin makina başı genel gider payı canlı makina adedine bölünüyor (`partiGenelPaylari`); spec 0136 ile kapanan partinin maliyeti donuyor (`kapanisMaliyeti`, markör alanı) ve ayar değişse de değişmiyor. İade edilen makina açık partide adedi azaltır ve pay büyür (R26); kapalı partide donmuş rakam korunur ve sapma bildirilir (R27, X5). Spec 0136 zaten bir sapma kutusu çiziyor, iade oraya düşer.

**Aylık raporun gelir kovaları ters işaret taşımıyor.** `ciroNet` altı kovanın toplamı ve hepsi pozitif. İade yeni bir kovadır ve rapor seviyesinde düşülür; kovaların kendi içlerine negatif tutar yazmak (0170'in reddettiği desenin aynısı) kırılımları ve adetleri bozardı.

**İş büyüklüğü ve bölünme:** dört satış türü, dönemsellik, stok dönüşü, tahsilat geri ödemesi ve parti maliyeti etkisi bir arada büyük bir pakettir. Analistin önerisi gerekirse ikiye bölmektir: **önce makina iadesi** (en değerli ve en karmaşık olan), sonra öteki üç tür. Bölünürse ikinci spec yeni numara alır ve bu spec'in kuralları aynen geçerli kalır.

### QA turunda ölçülenler (2026-12-07)

Bütün ölçümler `2df87922` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `makinaListesi` | Çöpte olmayan **her müşteri** ve **her stok satırı** bir makina; iki kol birbirini dışlamıyor (B1, R29) |
| B | `donemGeliri` | Gelir satırları aylık raporun dört fatura tipi kırılımını topluyor (`KIRILIMLAR`) |
| C | KZ `IADE` satırı | `{ ad: "Satıştan iade", taraf: TARAF.GIDER, kaynak: "elle" }`, yani **gider** tarafı (B2, R12) |
| D | `satisKdvBolumu` | Dört dal iddia edildiği gibi: istisna, ihraç kayıtlı, tevkifatlı, düz; ters işaretle kullanılabilir ✓ |
| E | `odemeDogrula` | Kalem olmadan reddediyor ("Ödenecek kalem bulunamadı."); geri ödeme `odeme` olamaz (B4) |
| F | Hareket türleri | Yedi tür (ödeme, virman, avans, mahsup, düzeltme, ortak cari, temettü stopajı); sekizincisi gerekiyor |
| G | `calcKalanBorc` / `calcCiro` | İade dizisi almıyor; `src` altında **12 çağrı yeri**, yedi dosya (B5) |
| H | `calcCiro` tabanı | `fabrikaSatisBedeli` artı KDV artı komisyon; `faturaBedeli` değil (B6) |
| I | `IADE_TIPI` | **Altı** giriş (spec dördünü sayıyordu); ayrıca ikinci harita `IPTAL_TIPI` iki girişle (Ö1) |
| J | `HAREKET_TIP_AD` | İade tiplerinin adı "… stoğa geri alındı", yani yanlış giriş düzeltmesi dili (Ö2) |
| K | `geriDonenStokMu` | `s.note === GERI_DONEN_STOK_NOTU`, düz dize eşitliği; not düzenlenebilir (Ö3) |
| L | `geriDonenStokBul` | Eşleşme not + model + seri; kimlik yok, aynı modelden iki dönüş ayrışmıyor (Ö3) |
| M | Dönüş bloğu | `uretimTarihi`, `partiId`, `kalipCapi`, kit `parcalar` taşınıyor; log satırları yeni kimliğe bağlanıyor ✓ |
| N | `alreadyInStock` | Aynı model ve seri varsa **hiç satır yazılmıyor**; iade yolunda sessiz kayıp (Ö4) |
| O | Taşınmayan alanlar | `uretimDurumu` (0100) ve `makinaDurumu` (0106) dönüş satırına yazılmıyor (Ö5) |
| P | `ciroNet` | Altı pozitif kova iddia edildiği gibi; **raporda gösterilmiyor**, yalnız iç hesap (spec 0170 ölçümü) |
| Q | `aylikRapor.js` | "iade" kelimesi hiç geçmiyor; yeni kova gerekiyor ✓ |
| R | `stokUretimTarihi` | Satırın kendi `uretimTarihi`'ni her zaman önce okuyor; not yalnız yedek yol (R16/2) |

### QA turunda verilen kararlar (2026-12-07)

**Bloklayıcı**

1. **İade edilen kayıt makina listesinin müşteri kolundan düşer** (R29, R20) — *neden:* yoksa aynı makina iki kez sayılır ve partinin payı R26'nın tersine küçülür.
2. **İade ayrı kovadır; KZ'de yalnız gider tarafı otomatikleşir** (R9, R11, R12) — *neden:* gelir satırları kırılımları okuduğu için iki taraf birden çift sayım üretir.
3. **KDV kuralı kayıt anında donar** (R6/2) — *neden:* canlı okuma, satışın tipi düzeltilince kapanmış ayın KDV'sini geriye dönük değiştirir.
4. **Geri ödeme sekizinci hareket türü** (R23/2, C9) — *neden:* `odeme` kalem istiyor, `duzeltme` bakiye düzeltmesidir, var olanı ödünç almak altı okuyucuyu yanlış besler.
5. **Borç zincirine isteğe bağlı `iadeler` parametresi** (R14/2) — *neden:* zincir iadeyi hiç görmüyor ve iadeyi tahsilat saymak kur farkı ile yöntem kırılımını bozar.
6. **Taban faturanın matrahıdır** (R5/2) — *neden:* üç tutar var ve KDV ile ciro matrahtan hesaplanıyor; fabrika satış bedeli sınır olursa iade KDV kadar eksik kalır.

**Önemli**

7. **`IADE_TIPI` altı giriş, ikinci harita ayrı** (Context, Ölçüm I) — *neden:* eksik liste geliştiriciyi yanlış haritaya götürür.
8. **İade kendi hareket tiplerini kullanır** (R21/2) — *neden:* iade ile yanlış giriş düzeltmesi tek tipte toplanırsa kaydın neden değiştiği kalıcı olarak kaybolur.
9. **Dönüşün ölçütü kalıcı `iadeId`** (R16/2) — *neden:* not düzenlenebilir ve aynı modelden iki dönüş ayırt edilemez.
10. **`alreadyInStock` kapısı iade yolunda uygulanmaz** (R16/3) — *neden:* sessiz veri kaybı; iade edilen makina hiç dönmez.
11. **Dönen makina satışa hazır durumla döner** (R17) — *neden:* durum alanları taşınmıyor, varsayılan açıkça yazılmalı.
12. **Servis iadesi yalnız bedel iadesidir** (R3/2) — *neden:* servis geri alınmaz, iki ayrı bedeli vardır ve anlaşmalı servisin işçiliği bizim gelirimiz değil.
13. **Adet yalnız yedek parçada** (R3/3, R4) — *neden:* makinada ve serviste adet kavramı yok, Extra Kalıp kalıp listesi taşıyor.
14. **Adet ve tutar ayrı alanlar** (R3/4) — *neden:* tek alanla kısmi tutar iadesi stoğu yanlış döndürür.
15. **Tarihin sınırları** (R2/2) — *neden:* sınırsız tarih dönemselliği ve kapanmış dönemi belirsizleştirir.
16. **Sapma kutusuna iade cümlesi** (R27) — *neden:* kutu iade kavramını bilmiyor, konuşsa da nedenini söylemez.
17. **İade silinirken iki seçenek** (R25) — *neden:* bağsız kalan hareket hiçbir listede görünmeden bakiyeyi değiştirir.
18. **İş ikiye bölündü: bu spec yalnız makina** (başlık tablosu, Intent, R3, X8) — *neden:* bloklayıcıların hepsi makina tarafında ve dört tür tek turda 0167 boyunda bir paket.

**Küçük**

19. **C6'nın adı ve tam listesi** (C6) — *neden:* "beşli kural" dokuz adresi anlatıyordu, eksik adres sessiz veri kaybı demek.
20. **Adlar sabitlendi** (C12) — *neden:* `IADE_TIPI` ve `satis_iade` zaten var; ad karışması taramayı ve okumayı bozar.
21. **X1'in gerekçesi düzeltildi** (X1) — *neden:* uygulama yurt dışı faturası basıyor, gerekçe yanlış bir iddiaya dayanıyordu.
22. **Neden ve açıklama serbest metin** (R7) — *neden:* alan kuralı yazılmayan metin kayıtta taşar.
23. **Çöp ve satışı silinmiş iade** (R8/2) — *neden:* toplamdan sessizce düşen kayıt rakamı bozar.
24. **Satış kaskadına iade girer** (C13) — *neden:* satış çöpe giderken yetim kalan iade toplamda kalırdı.
25. **Para birimi satıştan okunur** (C14) — *neden:* Kâr ve Vergi yalnız TRY kovasını okuyor, döviz iade sessizce kaybolur.
26. **Dışa aktarmanın yeri yazıldı** (R15) — *neden:* "sütun ya da satır" seçimi uygulanamaz bir cümle.
27. **Rapor kutusunun yeri ve koşullu alan** (R11/2) — *neden:* koşullu alan AC-31'in kıyasını mümkün kılan tek desen.
28. **KDV özetinin hangi satırı düşer** (R10) — *neden:* tevkifatlı iadede alıcının payı da ters işaret almalı.
29. **İzin kimlikleri yazıldı** (C9) — *neden:* kimliksiz izin maddesi uygulanamaz.
30. **Sunucu eşlemesi yazıldı** (C15) — *neden:* eşleme olmadan sekmesi olmayan kullanıcı yazabilir.
31. **Ekranların yeri** (R30) — *neden:* iade satışın bağlamında girilmezse yanlış satışa bağlanır.
32. **0167 dosyasına dokunulmaz** (Definition of Done) — *neden:* kapanmış spec'in metni değiştirilmez.
33. **AC-31'in kapsamı sayıldı** (AC-31) — *neden:* kapsamı yazılmayan kıyas boş bir onay kutusudur.

### QA turu karar kaydı (2026-12-07)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Makina listesinden düşme | R29, R20, AC-36 |
| 2 | Bloklayıcı | İade ayrı kova, gider tarafı | R9, R11, R12, AC-37 |
| 3 | Bloklayıcı | KDV kuralı donar | R6/2, AC-38 |
| 4 | Bloklayıcı | Sekizinci hareket türü | R23/2, C9, AC-39 |
| 5 | Bloklayıcı | Borç zincirine parametre | R14/2, AC-13 |
| 6 | Bloklayıcı | Taban fatura matrahı | R5/2, AC-4 |
| 7 | Önemli | `IADE_TIPI` altı giriş | Context, Ölçüm I |
| 8 | Önemli | İadenin kendi tipleri | R21/2, AC-40 |
| 9 | Önemli | Kalıcı `iadeId` ölçütü | R16/2, AC-41 |
| 10 | Önemli | Stok kapısı uygulanmaz | R16/3, AC-42 |
| 11 | Önemli | Satışa hazır dönüş | R17, AC-43 |
| 12 | Önemli | Servis iadesi bedel | R3/2, X8 |
| 13 | Önemli | Adet yalnız yedek parça | R3/3, R4, AC-44 |
| 14 | Önemli | Adet ve tutar ayrı | R3/4, X8 |
| 15 | Önemli | Tarih sınırları | R2/2, AC-45 |
| 16 | Önemli | Sapma cümlesi | R27, AC-29 |
| 17 | Önemli | Silmede iki seçenek | R25, AC-26 |
| 18 | Önemli | İş ikiye bölündü | Başlık tablosu, Intent, R3, X8 |
| 19 | Küçük | C6'nın tam listesi | C6 |
| 20 | Küçük | Adlar sabitlendi | C12, AC-46 |
| 21 | Küçük | X1'in gerekçesi | X1 |
| 22 | Küçük | Serbest metin sınırı | R7, AC-47 |
| 23 | Küçük | Satışı silinmiş iade | R8/2, AC-48 |
| 24 | Küçük | Satış kaskadı | C13, AC-49 |
| 25 | Küçük | Para birimi | C14, AC-50 |
| 26 | Küçük | Dışa aktarma yeri | R15, AC-15 |
| 27 | Küçük | Rapor kutusunun yeri | R11/2, AC-51 |
| 28 | Küçük | KDV özeti satırı | R10, AC-52 |
| 29 | Küçük | İzin kimlikleri | C9, AC-53 |
| 30 | Küçük | Sunucu eşlemesi | C15, AC-35 |
| 31 | Küçük | Ekranların yeri | R30, AC-54 |
| 32 | Küçük | 0167 dosyasına dokunulmaz | Definition of Done |
| 33 | Küçük | Kıyasın kapsamı | AC-31 |

### Plan turunda verilen kararlar (2026-12-07)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0171-uygulama-plani.md`). Ölçümler `2df87922` üzerinde.

34. **İade tutarı girilmez, satıştan kayıt anında dondurulur; satış başına tek iade** (R4, R5, R5/2, R6/2 yorumu) — iade kaydı satışın üç tutarını donmuş saklar: ciro düşümü `gercekSatisBedeli` (aylık raporun ve Kâr ve Vergi'nin saydığı tutar), KDV `satisKdvBolumu(faturali, faturaBedeli, …)` (raporun saydığı KDV), borç düşümü kayıt anındaki `calcCiro`. AC-4 "ikinci iade reddedilir" olarak sınanır. *neden:* R5/2'nin tabanı `faturaBedeliOf` faturasız satışta 0 döner (faturasız makina hiç iade edilemezdi, R6 ve AC-10 ile çelişki); rapor ciroyu `gercekSatisBedeli` ile sayıyor, borç `calcCiro` ile; matrahla düşmek tam iadeden sonra ciro ve borç bırakırdı.
35. **Parti adedi ve makina başı pay iadeyle değişmez** (R26, AC-27–AC-30 yorumu) — dönen stok satırı `partiId` taşır (R17) ve müşteri kolundan düşülür (R29); `makinaListesi`'nde −1 +1, adet aynı. Makina partinin üretimidir ve stoktadır. Parti Hesabı'nda iade edilen makina "satıldı"dan "stokta"ya geçer (kâr kendiliğinden düzelir); AC-27 "parti adedi değişmez, satılmış sayısı azalır" diye sınanır. Donmuş partide görüntü stok satırının `iadeId`'si üzerinden müşterinin `musteri:<id>` anahtarıyla bulunur (AC-28). AC-29 ve AC-30: sapma kutusu konuşmaz (fark yok); Üretim Partileri ve Parti Hesabı'nda "n makina iade edildi, stokta" ibaresi. *neden:* R17 ve R29 birlikte uygulanınca R26'nın istediği azalma imkânsızdır ve ekonomik olarak da yanlıştır.
36. **`iadeEdildi` saklanmaz, iade kayıtlarından türer** (R20, C1) — `iadeEdildiMi(c, iadeler)`; `makinaListesi` ve `partiUretimOzeti` isteğe bağlı `iadeler` alır, verilmezse çıktı birebir eski (C10). *neden:* saklı işaret iade silinince ayrıca temizlenmeli ve birleştirmede ayrışabilir; C1 satış kaydına yazmayı yasaklar.
37. **Dar sunucu istisnası: iadenin stok dönüşü `cust_iade` ile** — yeni stok satırının `iadeId`'si aynı yazımda eklenen bir iadeyi gösteriyorsa (silmede aynı yazımda silinen iadeyi) `stock_makina_add` / `stock_makina_delete` aranmaz. *neden:* `stockActions`'ı kısıtlanmış müşteri kullanıcısı iade girerken 403 alırdı.
38. **Dönen makina stokta değilse iade silinmez** (R19) — dönen satır satılmış ya da silinmişse silme nedenle reddedilir. *neden:* aynı makina iki müşteride görünürdü.
39. **İadesi olan müşteri silinirken dönüş bloğu çalışmaz** (C3, C13) — ölçüt iade kaydının varlığıdır, `alreadyInStock` değil; çöpten geri almada iadenin stok satırı stoktan çıkarılmaz. R8/2'nin "satışı silinmiş iade" hâline yalnız birleştirme ya da eski istemci yoluyla düşülür; ibaresi yine yazılır.
40. **Geri ödeme iade formundan girilir, Kasa'dan düzenlenir** (R23, R23/2) — hesap zorunlu ve iadenin para biriminde; tutar en çok tahsil edilen eksi önceki geri ödemeler; bölüm yalnız Kasa yetkisi ve `iade_odemesi` ile çizilir (Kasa'sı olmayan kullanıcı iadeyi geri ödemesiz girer, R24).
41. **Kâr ve Vergi'nin eski elle "Satıştan iade" değeri 0170 Karar 34 deseniyle** — açık dönemde eski değer düzeltme sayılır, satıra dokunulunca silinir (`ELLEDEN_OTOYA`). *neden:* 0167 yayınlanmadı; tek desen.
42. **Döviz iadenin kuru günün kuruyla önerilir, elle düzeltilir** (C14) — Kâr ve Vergi'nin `IADE` satırı = TRY iade + Σ döviz iade × iadenin kuru; rapor kovaları para birimi başına.
43. **Finans ekranında "Satıştan İade" kartı; "Ödenmesi Muhtemel KDV" iadenin KDV'sini düşer** — Toplam Bedel ve adet kartları değişmez (R9). *neden:* spec Finans ekranını yazmamıştı; KDV kartı düşmezse aylık raporla çelişir.
44. **İade sonrası satış düzenlemesi kilitlenmez** (R6/2, AC-38) — fatura tipi değişirse iade satırında uyarı, rakam aynı.
45. **Aylık raporun alacağı iadeli borçla** — rapor saklı `kalanBorc`'u okuyor; iadesi olan müşteride okuma anında iadeli borç kullanılır.
46. **Kapanmış Kâr ve Vergi dönemine düşen iade 0167'nin sapma uyarısıyla bildirilir** (R2/2) — yeni kod yok, testle ölçülür.

---

## Acceptance Criteria

**Kayıt**

- **AC-1.** Makina satışına iade kaydı girilir; kendi tarihi vardır.
- **AC-2.** Extra Kalıp, yedek parça ve servis satışına iade **girilemez**; bu üç tür X8 ile ikinci spec'e devredildi ve ekranlarında iade yolu yoktur.
- **AC-3.** Makina iadesinde adet alanı yoktur; iade her zaman tamdır.
- **AC-4.** İadelerin toplamı faturanın matrahını aşamaz; aşan giriş reddedilir.
- **AC-5.** İade nedeni ve açıklaması kaydedilir.
- **AC-6.** İade silinir, çöp kutusuna gider ve geri alınır.
- **AC-7.** Satış kaydının bedeli, tarihi ve fatura tipi iadeden sonra değişmemiştir.

**Raporlama**

- **AC-8.** İade `ciroNet`'i kendi ayında düşürür; fatura tipi kırılımları, adetler ve satışın ayı değişmez.
- **AC-9.** İade hesaplanan KDV'yi kendi ayında düşürür.
- **AC-10.** Faturasız satışın iadesinde KDV düşülmez.
- **AC-11.** KDV istisnalı ve ihraç kayıtlı satışın iadesinde satışın KDV kuralı uygulanır.
- **AC-12.** Aylık raporda iade kutusu adet, tutar ve KDV ile görünür.
- **AC-13.** Müşterinin kalan borcu iade kadar azalır.
- **AC-14.** Kâr ve Vergi ekranının **gider tarafındaki** satıştan iade satırı bu kayıtlardan dolar; gelir satırları değişmez.
- **AC-15.** Dışa aktarmada iade görünür.

**Makina stoğu**

- **AC-16.** İade edilen makina stoğa döner; satırı iade notuyla ve `iadeId` bağıyla doğar.
- **AC-17.** Dönen makina üretim tarihini korur.
- **AC-18.** Dönen makina parti bağını korur.
- **AC-19.** Dönen makina dönüş ayının üretimi sayılmaz.
- **AC-20.** İade silinince dönen stok satırı yeniden düşülür.
- **AC-21.** Makina iadesi müşteri kaydını silmez; kayıt iade edilmiş olarak görünür.

**Parça stoğu**

- **AC-22.** *(İkinci spec.)* Yedek parça iadesi bu spec'in kapsamında değildir; parça stoğuna dokunan bir iade yolu yoktur (tarama).
- **AC-23.** *(İkinci spec.)* Karşı hareket ve ikinci geri almanın etkisizliği kuralı R21 ve R21/2'de kayıtlıdır.

**Tahsilat**

- **AC-24.** İade edilen satışın tahsil edilmiş bedeli için geri ödeme kaydedilir ve kasadan düşer.
- **AC-25.** Geri ödeme girilmeden de iade geçerlidir.
- **AC-26.** İade silinirken geri ödemenin ne olacağı kullanıcıya sorulur.

**Maliyet**

- **AC-27.** Açık partideki makina iadesi partinin canlı adedini azaltır ve makina başı pay yeniden hesaplanır.
- **AC-28.** Kapanmış partinin donmuş maliyeti iadeden sonra değişmez.
- **AC-29.** Kapanmış partide iade olduğunda sapma bildirilir.
- **AC-30.** İadenin hangi partinin payını değiştirdiği ekranda görünür.

**Koruma**

- **AC-31.** İade kaydı olmayan veride bütün çıktılar spec öncesiyle birebir aynıdır (kıyas testi); kapsam aylık rapor nesnesi ve HTML'i, Finans Özeti dışa aktarması, `ciroNet`, KDV özeti, borç özeti, kasa bakiyesi, Kâr ve Vergi tablosu, `makinaListesi`, parti payları ve stok hareketi netleridir, altın dosya spec öncesi koddan üretilir.
- **AC-32.** Stok dönüşü tek yoldan yapılır; ikinci bir dönüş mekanizması yoktur ve dönüş nota bakmaz (tarama).
- **AC-33.** İadenin KDV'si tek kapıdan okunur; ikinci bir KDV hesabı yoktur (tarama).
- **AC-34.** Yeni bölüm yedek, birleştirme, çöp kutusu ve izin zincirine eklenmiştir.
- **AC-35.** Yetkisiz kullanıcının iade yazımı sunucuda reddedilir.

**QA turu kriterleri (2026-12-07)**

- **AC-36.** İade edilen müşteri kaydı makina listesinde görünmez; aynı makina stok ve müşteri kolunda birlikte sayılmaz.
- **AC-37.** İade fatura tipi kırılımlarını ve adetleri değiştirmez; Kâr ve Vergi'nin gelir satırları iadeden önce ve sonra aynıdır.
- **AC-38.** Satışın fatura tipi iadeden sonra değiştirilirse iadenin KDV'si değişmez ve satırda uyarı görünür.
- **AC-39.** Geri ödeme kendi hareket türüyle yazılır; `odeme` ve `duzeltme` türleri bu yolda kullanılmaz (tarama).
- **AC-40.** *(İkinci spec'in kuralı, bu turda yalnız yazıldı.)* İade hareketi `IADE_TIPI` haritasına yazılmaz.
- **AC-41.** Dönen stok satırı `iadeId` taşır; notu elle değiştirilen satır yine dönüş sayılır.
- **AC-42.** Stokta aynı model ve seriden canlı satır varken de iade satırı yazılır; çakışma yalnız uyarıdır.
- **AC-43.** Dönen makina satışa hazır durumla döner; müşterinin makina durumu değişmez.
- **AC-44.** Makina iadesi formunda adet alanı çizilmez.
- **AC-45.** Gelecek tarihli ve satıştan önceki tarihli iade reddedilir; nedeni yazılır.
- **AC-46.** Bölüm, tablo ve bağ adları sabittir ve stok hareketi tiplerinden ayrıdır (tarama).
- **AC-47.** İade nedeni ve açıklaması kırpılır ve iki yüz karakteri aşamaz.
- **AC-48.** Satışı çöpe atılmış iade toplamda kalır ve ekranda nedeni yazılır.
- **AC-49.** Satış çöpe atılınca iadesi aynı damgayla gider ve geri alınınca ikisi birlikte döner.
- **AC-50.** İade satışın para biriminde girilir; alan değiştirilemez ve döviz iadede kur istenir.
- **AC-51.** Rapor kutusu gelir başlıklarından sonra çizilir ve kayıt yokken motorun dönüşünde alan hiç yoktur.
- **AC-52.** Tevkifatlı satışın iadesinde alıcının beyan edeceği pay ters işaretle görünür.
- **AC-53.** İade ekleme ve silme kendi izniyle, geri ödeme `iade_odemesi` ile yapılır.
- **AC-54.** İade yalnız müşteri detayının zaman çizelgesinden girilir; ayrı bir iade sekmesi yoktur.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Yeni veri bölümü zinciri uygulandı (C6'nın dokuz adresi); `db-roundtrip` ve `db-clean-install` kapsıyor.
- [ ] Makina listesi kapısı ölçüldü: iade edilen makina hiçbir çıktıda iki kez sayılmıyor (R29).
- [ ] Stok dönüşü var olan mekanizmayı yeniden kullanıyor (tarama).
- [ ] Parça stoğuna dokunan iade yolu yok; üç tür ikinci spec'e devredildi (X8 taraması yeşil).
- [ ] Dönemsellik testi: geçmiş ayın raporu iadeden sonra birebir aynı; satışın fatura tipi değişince de iadenin KDV'si aynı (R6/2).
- [ ] Yalıtım kıyası (AC-31) spec öncesi koddan üretilen altın dosyayla geçti.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0171-piksel-raporu.json`); taban rapor kapanışta yenilendi.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavramlar `CLAUDE.md`'ye yazıldı.
- [ ] Sürüm notu yazıldı: **önce sunucu PC**, sonra bütün istemciler; güncelleme bitene kadar iade girilmez. Not iki maddeyi ayrıca söyler: güncellenmemiş sunucu bölümü tanımaz ve yeni istemcinin iade kayıtlarını **düşürür**, güncellenmemiş bir bilgisayarda girilen iade kaybolur (spec 0132'nin notu).
- [ ] Koddaki `IADE` satırı `kaynak: "oto"`ya çevrildi (R12). **Spec 0167'nin dosyasına dokunulmadı:** o `specs/done/` altındadır ve kapanmış spec'in metni değiştirilmez; kararın bu spec'le açıldığı notu bu spec'in Context'indedir.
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

**İkinci spec (X8) için devredilen kurallar:** R3/2 (servis iadesi bedel iadesidir), R3/3 (adet yalnız yedek parçada), R3/4 (adet ve tutar ayrı), R21 ve R21/2 (karşı hareket ve iadenin kendi tipleri). Bu spec'in bütün kuralları orada da geçerlidir.

**Bu spec'ten çıkarılan ders:**
