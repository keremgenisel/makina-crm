# 0185 — Kart blokajı bitince kalan borç kapanır

| | |
|---|---|
| **Durum** | Tamamlandı: commit `adc5222a`; plan `specs/done/0185-uygulama-plani.md` |
| **Revizyon** | 3 (2026-12-16 plan turu, Karar 16–22) |
| **QA turu** | 2026-12-16: 15 bulgu (3 Bloklayıcı / 7 Önemli / 5 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (içe aktarılmış kayıtlarda kart ödemesi bulunmadığı, borcun blokaj bitişinden üç saat sonra kapandığı, kusurun beş yerde göründüğü) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **Çekirdek karar** | 2026-12-16: kredi kartı ödemesi olan müşterinin kalan borcu, çek ve iade emsalindeki gibi **okuma anında** hesaplanır; saklı alan veride aynen kalır |
| **Etkilenen alanlar** | `src/App.jsx` (`customersGorunen` memo'su), ölçütün yazıldığı yardımcı (`src/lib/utils.js`), gün kancası (`src/hooks/useBugun.js`, QA turu Ö1) |
| **Bağımlı spec'ler** | 0040 (çek kaydı olan müşterinin borcu okuma anında; birebir emsal), 0171 Karar 45 (iadesi olan müşteri, aynı memo), kredi kartı komisyon ve blokaj modeli |

---

## Intent

Takım Yöneticisi şunu bildirdi: Anasayfa'nın Borçlu Firmalar penceresinde bir müşterinin (FEYZALA GIDA) kredi kartı tahsilatı hesaba geçtiği hâlde kayıt hâlâ 615.000 ₺ borçlu görünüyor.

**Ölçüm kusuru doğruladı.** Müşterinin kalan borcu veride saklı bir alandır (`customers[].kalanBorc`) ve yalnız üç olayda yeniden yazılır: müşteri kaydı kaydedilince (`Customers.jsx`), tahsilat eklenip düzenlenip silinince (`CustomerDetailModal.jsx`), çöpten tahsilat geri alınınca (`SettingsTrash.jsx`). **Kart blokajının bitmesi bir olay değildir**, zamanla gelen bir durumdur; onu kimse tazelemez.

Zincir şöyle işliyor: kart ödemesi girildiği gün blokaj sürüyordu, `isPaymentReceived` kart ödemesini blokaj bitene kadar "alınmadı" saydığı için o an hesaplanan borç ödemeyi düşmez ve **tam borç** saklı alana yazılır. Blokaj bitince canlı hesap (`calcKalanBorc`) sıfıra iner, ama ekranlar `Math.max(saklı, canlı)` okuduğu için eski rakam canlıyı bastırır.

**Çek için çözülmüş, kart için çözülmemiş.** `App.jsx`'in `customersGorunen` memo'su **çek kaydı olan** ve **iadesi olan** müşterinin kalan borcunu okuma anında yeniden hesaplıyor; çek tahsil edilince borç bu yüzden kendiliğinden kapanıyor. Kredi kartı o kümede yok. Bu spec kart ödemesini aynı kümeye katar.

### Ölçüm tablosu

Bütün ölçümler `c71fb689` (v3.69.0) üzerinde yapıldı. Senaryo: blokajı bitmiş 615.000 ₺ kart ödemesi, saklı `kalanBorc` 615.000.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `kartTahsilEdildiMi` (blokaj bitti mi) | evet |
| B | `isPaymentReceived` (ödeme sayılıyor mu) | evet |
| C | Canlı hesap `calcKalanBorc` | **0** |
| D | Saklı `kalanBorc` | 615.000 |
| E | Anasayfanın gösterdiği (`Math.max`) | **615.000** |
| F | `customerHasAnyDebt` | **borçlu** |
| G | Saklı alanı yazan yer sayısı | üç (hiçbiri blokaj bitişinde çalışmaz) |
| H | `customersGorunen`'in yeniden hesapladığı küme | yalnız çek kaydı olan ve iadesi olan müşteriler |
| I | Kart ödemesinin şekli | `yontem: "Kredi Kartı"` + `kartKomisyonu` anlık görüntüsü (`blokajGun`, `hesabaGecis`) |
| J | Ekranlara giden dizi | hepsi `liveCustomers` = `withoutDeleted(customersGorunen)` |

### QA turunda ölçülenler (2026-12-16)

Bütün ölçümler yine `c71fb689` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `Math.max` korumasının gerekçesi | Kaynaktaki yorum: "kayıtlı kalanBorc'u olan ama ciro alanı olmayan (içe aktarılmış/eski) kayıtları gizlemez" (`Dashboard.jsx:143-144`, R1/2) |
| B | Ciro alanı boş kayıtta canlı hesap | `calcCiro` sıfır, `calcKalanBorc` = `max(0, 0 − ödeme)` = **0**; borç azalmaz, kaybolur (R1/2) |
| C | İçe aktarmanın yazdığı alanlar | `fabrikaSatisBedeli`, `faturaBedeli`, `komisyon` **ve** `kalanBorc` (`SettingsImport.jsx:162-163`); yani ciro tabanı kimi kayıtta var kimi kayıtta yok, "kart ödemesi bulunmaz" varsayımı ölçülmemiş (R1/2) |
| D | Bileşik desenin bugünkü geçişleri | `src/components` altında altı yer artı iki anlık görüntü yazıcısı; `"Kredi Kartı"` dizesi `src` altında 92 yerde (C1/2) |
| E | `kartTahsilEdildiMi`'nin blokajsız dalı | `kartKomisyonu` yoksa, nesne değilse ya da `blokajGun` sıfırsa koşulsuz doğru; o ödeme hiç bayatlamaz (R2/3) |
| F | `calcKalanBorc`'un ödeme süzmesi | `sumPayments` ve `calcCiro` bütün diziyi müşteri başına yeniden süzüyor, maliyet O(küme × ödeme) (R3/2) |
| G | Memo'nun koşma sıklığı | Her veri yenilemesinde; yoklama yalnız `dataVersion` değişince yüklüyor (`App.jsx:504`, `:573`), boşta on saniyede bir koşmuyor (R3/2) |
| H | `useBugun`'un takvimi ve yeniden çizimi | Yerel gün; yalnız gün dizesi değişince durum yazıyor, dakikalık boş tetikleme yok (R5, R5/2) |
| I | Okumanın takvimi | `kartTahsilEdildiMi` → `today()` = UTC; yerelle arasında üç saat (R5/2) |
| J | Aylık raporun müşteri dizisi | Finans `veri.customers` olarak kendi prop'unu (yani `liveCustomers`) veriyor; ham dizi kuralı yalnız servis, kalıp, yedek parça ve tahsilat için (R10 doğrulandı) |
| K | Ayarlar'ın dışa aktarma dizisi | `SettingsExport` `customers` prop'unu, yani `liveCustomers`'ı alıyor (`Settings.jsx:383`); Excel'in iki alacak çıktısı da düzelir (tablo satırları) |
| L | Kaydetme yolunun bugünkü davranışı | `Customers.jsx:408` canlı değeri koşulsuz yazıyor; `Math.max` yalnız düzenlenmemiş kaydı koruyor (C4/2) |
| M | Müşteri süzgecinin çağrısı | `customerHasAnyDebt`'e `{ payments, kdvRates, iadeler }` geçiyor (`Customers.jsx:129`), yani `max` dalı çalışıyor (AC-3) |
| N | Memo'nun iade argümanı | `iadeli.has(String(c.id)) ? canliIade : null` (R8/2) |
| O | Canlı ödeme dizisinin kopyalanması | Memo kendi içinde, `livePayments` dokuz satır sonra bir kez daha (R3/3) |

### QA turunda verilen kararlar (2026-12-16)

**Bloklayıcı**

1. **Ciro tabanı kapısı** (R1/2, AC-19) — *neden:* kapı olmazsa ciro alanı olmayan içe aktarılmış kayıtta borç azalmaz, bütünüyle kaybolur ve `Math.max` koruması devre dışı kalır.
2. **Taramanın şekli yazıldı** (C1/2, AC-13) — *neden:* bileşik desen bugün altı yerde var ve düz ad araması doksan iki yere çarpıyor.
3. **Ödemeler müşteri başına gruplanır** (R3/2, C6, AC-18) — *neden:* memo kök bileşende ve her kayıtta koşuyor; kart kümesiyle maliyet sınıf atlıyor.

**Önemli**

4. **Tetikleyici ile okuma aynı takvimde** (R5/2, X1, AC-12) — *neden:* iki takvim ayrışınca borç üç saat değil yaklaşık bir gün geç kapanıyor.
5. **Ölçüt blokajlı kart ödemesiyle sınırlı** (R2, R2/3) — *neden:* blokajsız ödeme hiç bayatlamaz; küme küçüldükçe hem R1/2'nin yüzeyi hem maliyet küçülür.
6. **Performans eşiği yazıldı** (C6, AC-18) — *neden:* "aynı sınıf" ölçülebilir değil, eşiksiz kriter her sonuçla geçer.
7. **Kaydetme yolunun aşırması ölçüldü** (C4/2, X7) — *neden:* korumanın yalnız düzenlenmemiş kaydı koruduğu bilinmeden R1/2'nin gerekçesi eksik kalır.
8. **Kusurun yedinci yeri** (yerler tablosu, AC-20) — *neden:* Excel'deki iki alacak çıktısı da `liveCustomers`'tan besleniyor, rakam değişiyor ve muhasebeye giden dosyaya giriyor.
9. **Yaşlandırma da anıldı** (AC-6) — *neden:* `kalanOf` raporun alacak toplamını değil yaşlandırma kovalarını da besliyor.
10. **İkinci altın blokajı sürenle** (C2/2, AC-21) — *neden:* kart ödemesi olmayan veri gerçek veritabanına uymuyor, asıl riskli hâl ölçülmemiş olurdu.

**Küçük**

11. **Ad `kartOdemesiMi(p)`** (R2) — *neden:* yüklem bir ödeme alıyor, `*VarMi` bu kod tabanında koleksiyon sorgular.
12. **Canlı ödeme dizisi yeniden kullanılır** (R3/3) — *neden:* aynı dizi iki kez kopyalanıyor, davranış değişmeden ücretsiz kazanç.
13. **Anasayfanın satır içi hesabı tek kapıya** (R9/2) — *neden:* yuvarlamasız kopya memo'dan sonra kuruş artığında ayrışır.
14. **İade argümanı birebir korunur** (R8/2) — *neden:* AC-9 sonucu ölçüyor, çağrının şeklini değil; sessizce bozulacak yer burası.
15. **Sürüm notuna karışık sürüm cümlesi** (Definition of Done) — *neden:* iki bilgisayarda iki farklı rakam görünecek, cevabı yazmak destek yükünü düşürür.

### QA turu karar kaydı (2026-12-16)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Ciro tabanı kapısı | R1/2, AC-19 |
| 2 | Bloklayıcı | Taramanın şekli | C1/2, AC-13 |
| 3 | Bloklayıcı | Müşteri başına dilim | R3/2, C6, AC-18 |
| 4 | Önemli | Takvim hizalaması | R5/2, X1, AC-12 |
| 5 | Önemli | Blokajlı kart ölçütü | R2, R2/3 |
| 6 | Önemli | Performans eşiği | C6, AC-18 |
| 7 | Önemli | Kaydetme yolunun aşırması | C4/2, X7 |
| 8 | Önemli | Yedinci yer (Excel) | Yerler tablosu, AC-20 |
| 9 | Önemli | Yaşlandırma | AC-6 |
| 10 | Önemli | İkinci altın | C2/2, AC-21 |
| 11 | Küçük | Yardımcının adı | R2 |
| 12 | Küçük | Dizi yeniden kullanımı | R3/3 |
| 13 | Küçük | Satır içi hesap | R9/2 |
| 14 | Küçük | İade argümanı | R8/2 |
| 15 | Küçük | Sürüm notu | Definition of Done |

**Kusurun görüldüğü yedi yer** (hepsi aynı saklı alandan beslenir, yani tek düzeltmeyle birlikte düzelir; son iki satır QA turunda ölçüldü):

| Yer | Bugünkü okuma |
|---|---|
| Anasayfa Borçlu Firmalar kartı ve penceresi | `Math.max(saklı, canlı)` (`Dashboard.jsx:145`, `:719`) |
| Müşteriler listesinin Borçlu Firmalar süzgeci ve satır vurgusu | `Math.max(saklı, canlı)` (`utils.js:841`) |
| Müşteri listesinin Kalan Borç sütunu | yalnız saklı (`Customers.jsx:596`) |
| Finans'ın Toplam Alacak kutusu | yalnız saklı (`Finance.jsx:361`) |
| Aylık Faaliyet Raporu'nun alacak bölümü ve alacak yaşlandırması | iadeli müşteride canlı, ötekinde saklı (`aylikRapor.js:477`) |
| Dışa Aktar'ın Finans Özeti alacağı | yalnız saklı (`SettingsExport.jsx:93`) |
| Dışa Aktar'ın müşteri raporundaki Kalan Borç sütunu | yalnız saklı (`SettingsExport.jsx:258`, `:540`) |

**Bekleyen etki:** ekranda blokajı süren iki kayıt daha var (17.01.2027 ve 28-30.12.2026 hesaba geçişli); blokajları bitince onlar da aynı duruma düşecek.

**QA turunda teşhis doğrulandı, düzeltmenin kapısı daraldı (2026-12-16).** Kök neden, zincir ve ölçüm tablosu aynen geçerli; iki iddiayı ayrıca ölçtüm ve doğru çıktılar (bütün ekranlar `liveCustomers` alıyor, Finans'ın rapor çağrısı `veri.customers` olarak kendi prop'unu verdiği için aylık rapor da düzeltilmiş diziyi okuyor, yani R10 ile AC-6 tutuyor). Üç ağır bulgu işi değiştirdi: (1) `Math.max(saklı, canlı)` koruması **tam olarak** ciro alanı olmayan içe aktarılmış kayıtlar için konmuş; memo canlı değeri yazınca karşılaştırmanın iki tarafı da canlı olur ve o kayıtlarda borç azalmaz, **bütünüyle kaybolur** (R1/2). (2) "Yöntem kredi kartı ve `kartKomisyonu` nesnesi" bileşik deseni `src/components` altında **zaten altı yerde** var ve `"Kredi Kartı"` dizesi `src` altında doksan iki yerde geçiyor, yani C1'in taraması bu hâliyle ilk koşuda kırılır (C1/2). (3) Memo kök bileşende ve her veri yenilemesinde koşuyor; `calcKalanBorc` bütün ödeme dizisini müşteri başına yeniden süzdüğü için kart kümesiyle maliyet sınıf atlar (R3/2). Yanında dört sonuç yazılı hâle geldi: ölçüt blokajı olan kart ödemesiyle sınırlandı (R2), gün tetikleyicisi ile okumanın takvimi eşitlendi (R5/2, X1), kaydetme yolunun aynı aşırmayı bugün de yaptığı ölçüldü (C4/2) ve kusurun yedinci yeri (Excel) tabloya girdi.

### Plan turunda verilen kararlar (2026-12-16)

| # | Karar | Gerekçe | İşlendiği yer |
|---|---|---|---|
| 16 | `Dashboard.jsx:719` değişmez; R9/2 kapsam dışı | Satır v3.21.0'da bilerek yuvarlamasız yapıldı; `calcKalanBorc`'a çevirmek bilinen 1 TL ayrışmasını geri getirir. Memo'nun yuvarlanmış değeriyle `Math.max` arasındaki en çok 0,5 TL'lik etkileşim kaydetme yolunda bugün de var, bu kusura ait değil | R9/2, R9/3, X9 |
| 17 | Tarama `blokajGun > 0` deseniyle (yorumlar ayıklanır), ölçülen sekiz kod satırı dosya başına sayılı | Bileşik desen yirmi meşru satıra çarpar ve ölçütün kopyasını ayırt etmez | C1/3, AC-13 |
| 18 | Memo'nun gövdesi saf `gorunenMusteriler(customers, canliOdemeler, iadeler, kdvRates)` olarak `utils.js`'e taşınır; App'te tek çağrı kalır | AC-11, AC-18, AC-19 ve AC-22 saf testle ölçülür; kural tek yerde (C1) | R1, R2 |
| 19 | Takvim: `useBugun(okuyucu = yerelBugun)`; App `useBugun(today)` ile UTC gününü memo'nun bağımlılığına alır | Tetikleyici ile okuma aynı `today()`'i kullanır, mevcut çağıranlar değişmez, `calcKalanBorc`'a parametre eklenmez (R3) | R5/2, AC-12 |
| 20 | Ödeme dilimleri ham `customerId` anahtarıyla gruplanır | `sumPayments` `===` ile süzüyor; tür uyuşmazlığı olan kayıt eskiden sayılmıyordu, yeni kodda da sayılmaz (birebir) | R3/2 |
| 21 | AC-18 beş koşunun en iyisiyle eşiğe vurulur, yapısal kanıt `customerId` getter sayacıyla | Tek koşu CI'da oynar; asıl regresyonu (O(küme × ödeme)) sayaç yakalar | C6, AC-18 |
| 22 | Altınlar `c71fb689`'daki memo gövdesinin birebir kopyasıyla üretilir, kopya App.jsx'in o sürümdeki metninin SHA'sıyla sabitlenir | Bu işte değişen tek kod memo'dur; kütüphaneler değişmez | C2, C2/2 |

---

## Requirements

### Tek yer, tek ölçüt

- **R1.** `App.jsx`'in `customersGorunen` memo'su, borcu okuma anında hesapladığı kümeye **blokajı olan kredi kartı ödemesi olan müşterileri** de katar. Çek ve iade kolları birebir korunur (R8).
- **R1/2.** **Ciro tabanı kapısı:** kart kolu bir kaydı yalnız gerçek bir ciro tabanı varken düzeltir (`calcCiro(c, kdvRates, odemeler) > 0`); taban sıfırken kayda dokunulmaz ve `Math.max(saklı, canlı)` koruması çalışmaya devam eder. Ölçüm: o koruma **tam olarak** ciro alanı olmayan içe aktarılmış ve eski kayıtlar için konmuş (`Dashboard.jsx:143-144`'ün kendi yorumu); kapı olmazsa ciro alanları boş, saklı borcu 615.000 olan kayda 100.000 TL kart tahsilatı girilince `calcKalanBorc` = `max(0, 0 − 100.000)` = **0** döner ve borç azalmaz, bütünüyle kaybolur. Revizyon 1'in "o kayıtlarda kart ödemesi bulunmaz" cümlesi ölçülmüş bir olgu değil varsayımdı: normal akış ana listeyi içe aktarıp tahsilatları uygulamada girmektir. Kapı **yalnız kart kolundadır**; çek ve iade kolları R8 ile C2 gereği birebir kalır (asimetri bilinçlidir, o kollarda bugünkü davranış değişmez). Kapının bilinen sonucu: küme dolu ama hiçbir kayıt düzeltilmiyorsa `.map` yine yeni bir dizi üretir (öğeler aynı nesneler kalır); bu bugünkü çek kolunun davranışıyla aynıdır, ikinci bir geçiş yazılmaz (AC-11 yalnız kümelerin boş olduğu hâli ölçer).
- **R2.** Ölçütün tek yazıldığı yer `src/lib/utils.js`'teki yeni yardımcıdır, adı **`kartOdemesiMi(p)`** (ödeme alır; çek kolundaki `p._cek`'in birebir ikizi, `kartOdemesiVarMi` adı müşteri sorguluyor gibi okunurdu): canlı ödemenin yöntemi kredi kartı, `kartKomisyonu` bir nesne **ve** `blokajGun` sıfırdan büyük. Müşteri kümesi memo'da kurulur; ekranlar ve memo kendi karşılaştırmasını yazmaz (tarama, C1/2).
- **R2/2.** Ölçüt **blokajın bitip bitmediğine bakmaz** (tarih karşılaştırması yapmaz, yoksa dönüş için tetikleyici gerekirdi). Blokajı süren kayıtta da canlı hesap doğru sonucu verir (ödeme sayılmaz, borç tam kalır).
- **R2/3.** **Blokajı olmayan kart ödemesi kümeye girmez.** Ölçüm: `kartTahsilEdildiMi` `kartKomisyonu` yoksa, nesne değilse ya da `blokajGun` sıfırsa koşulsuz doğru döner; o ödemeler girildikleri gün sayıldığı için saklı değer zaten doğru yazılmıştır ve asla bayatlamaz. Küme küçüldükçe hem R1/2'nin yüzeyi hem R3/2'nin maliyeti küçülür.
- **R3.** Hesap bugünkü `calcKalanBorc`'tur; yeni borç kuralı, yeni yuvarlama ve yeni parametre yoktur.
- **R3/2.** **Ödemeler müşteri başına bir kez gruplanır.** Ölçüm: `calcKalanBorc`'un içindeki `sumPayments` ve `calcCiro` bütün ödeme dizisini müşteri başına yeniden süzüyor, yani maliyet O(küme × ödeme); çek kümesi küçük olduğu için bugün sorun değil, kredi kartı yaygın yöntem olduğu için küme müşterilerin büyük kısmı olabilir (C6'nın örneğiyle 400 × 2.000 = 800 bin `isPaymentReceived` çağrısı) ve memo kök bileşende, **her veri yenilemesinde** (bu bilgisayarın ve başka bilgisayarların her kaydında; yoklama yalnız `dataVersion` değişince yüklüyor) koşuyor. Memo ödemeleri `customerId` ile tek geçişte gruplar ve `calcKalanBorc`'a o müşterinin dilimini verir: sonuç birebir aynıdır (iki fonksiyon da kimlikle süzüyor), maliyet O(ödeme + küme)'ye iner ve yeni parametre gerekmez (R3 korunur).
- **R3/3.** Memo `withoutDeleted(paymentsCekli)`'yi kendi içinde yeniden yürütmez: `livePayments` memo'su öne alınıp yeniden kullanılır (bugün aynı dizi dokuz satır arayla iki kez kopyalanıyor).
- **R4.** Kümelerin hiçbiri dolu değilse memo `customers`'ı aynen döndürür (bugünkü erken dönüş korunur, gereksiz kopya üretilmez).

### Tazelik

- **R5.** Memo, günü bağımlılığına alır: blokajın bittiği gün uygulama açık kalsa da borç kapanır. Kanca dakikada bir ve pencere odağında günü denetler, yalnız gün dizesi değişince yeniden çizer (dakikalık boş tetikleme yok, ölçüldü).
- **R5/2.** **Tetikleyici ile okuma aynı takvimdedir.** Ölçüm: `useBugun` **yerel** günü verir, `kartTahsilEdildiMi` ise `today()` ile **UTC** günü okur; Türkiye'de yerel gün 00:00'da, UTC günü 03:00'te döner. İkisi ayrışırsa 00:00'da memo yeniden hesaplanır ama okuma hâlâ dünü verir, 03:00'te okuma düzelir ama memo'yu tetikleyen bir şey olmaz ve borç bir sonraki yerel gece yarısına, yani yaklaşık bir gün daha kapanmaz. Gün kancası bu iş için UTC günüyle (`today()`) karşılaştırır ya da memo UTC gününü de bağımlılığına alır.
- **R6.** `isPaymentReceived` zincirinin UTC `today()` okuması bu işte değişmez (X1); R5/2 okumayı değil tetikleyiciyi hizalar.

### Değişmeyenler

- **R7.** Saklı `kalanBorc` alanı veride aynen kalır; yazıcıları (üç yer) değişmez, göç yoktur. Memo yalnız **görünüm** katmanıdır.
- **R8.** Çek kolu (`_cek` taşıyan ödeme) ve iade kolu (0171 Karar 45) birebir aynı davranır.
- **R8/2.** **Çağrının iade argümanı birebir korunur:** memo bugün `iadeli.has(String(c.id)) ? canliIade : null` geçiriyor; kart ölçütüyle kümeye giren iadeli müşteride iade yine düşülmelidir. Sessizce bozulabilecek yer burasıdır, çünkü AC-9 sonucu ölçer, çağrının şeklini değil.
- **R9.** `Math.max(saklı, canlı)` okuyan üç yerin **kuralı** değişmez; kart kolunda karşılaştırmanın iki tarafı da canlı olur, bu yüzden içe aktarılmış kayıtların korunması R1/2'nin ciro tabanı kapısına devredilir.
- **R9/2.** **Plan turunda kapsam dışına alındı (Karar 16, X9).** Önceki metin: `Dashboard.jsx:719` canlı tarafı satır içi hesaplıyor ve `Math.max(0, …)` ile `Math.round` uygulamıyor; o satır `calcKalanBorc`'u çağırır. Yoksa memo yuvarlanmış değeri yazdıktan sonra iki taraf kuruş artığında ayrışır ve kalan borcun ikinci bir kopyası orada durmaya devam eder.
- **R9/3.** `Dashboard.jsx:719` değişmez (Karar 16): satır v3.21.0'da (`71d273e2`) bilerek yuvarlamasız yapıldı, çünkü `calcKalanBorc`'un yuvarlaması komisyonla toplanınca Beklenen Tahsilat ve müşteri detayıyla 1 TL ayrışıyordu.
- **R10.** Finans, Aylık Faaliyet Raporu, Müşteriler listesi, Anasayfa **ve Dışa Aktar'ın iki alacak çıktısı** kendiliğinden düzelir; bu dosyalara kural yazılmaz (hepsi `liveCustomers`'tan beslenir, ölçüm J ve K).
- **R11.** Kart komisyonunun yansıtılması, ciro hesabı, tahsilat kayıtları, kasa bakiyesi ve KDV tarafı bu işten etkilenmez.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Kart ödemesi ölçütü tek yerdedir** (R2); `src/components` altında bu ölçütün ikinci bir kopyası yazılmaz.
- **C1/3.** **Plan turunda ölçülen şekil (Karar 17):** bileşik desen (yöntem kredi kartı ve `kartKomisyonu` aynı satırda) `src/components` altında **yirmi satırda** var, yani aşağıdaki "altı yer" sayımı eksikti ve bu desenle yazılan tarama ilk koşuda kırılırdı. Tarama ölçütün ayırt edici parçasına bakar: sayısal `blokajGun > 0` karşılaştırması. Bugün `src/components` altında dokuz satır, biri yorum (`Dashboard.jsx:276`), yani sekiz kod satırı; hepsi bekleyen kart gösterimi ya da form alanı (`SimpleDealers.jsx:672`, `Dashboard.jsx:277`, `:323`, `:350`, `KartTaksitAlani.jsx:72`, `:117`, `customers/CustomerAddEditForm.jsx:104`, `customers/detail/deriveCustomerDetail.js:181`); `App.jsx`'te sıfır, `src/lib` altında yalnız `utils.js`'in yüklemi ve `krediKarti.js`. Liste dosya başına sayılıdır (satır numarası kaydıkça kırılmasın).
- **C1/2.** **Taramanın şekli yazılıdır, yoksa ilk koşuda kırılır.** Ölçüm: "yöntem kredi kartı **ve** `kartKomisyonu` nesnesi" bileşik deseni `src/components` altında bugün **altı yerde** var (`customers/detail/deriveCustomerDetail.js:181` bekleyen kart tahsilatı listesi, `SimpleDealers.jsx:672` aynı bileşik satır içinde, `Dashboard.jsx:280`, `:285`, `:289`, `:295` bekleyen tahsilatlar, `Finance.jsx:199` komisyon yansıtması) ve iki anlık görüntü yazıcısı aynı karşılaştırmayı taşıyor (`ServisPanosu.jsx:613`, `CustomerDetailModal.jsx:264`); `"Kredi Kartı"` dizesi `src` altında **doksan iki yerde** geçiyor, yani düz ad araması ölçüm değildir. Tarama kimlik bazlıdır: istisnalar tam yollu, sayılı ve gerekçeli (üçü bekleyen kart tahsilatı gösterimi, ikisi anlık görüntü yazıcısı, biri komisyon yansıtması), yedinci bir kopya eklenemez ve liste eskiyince tarama kırılır (0138 emsali). Üç "bekleyen" yerini ortak bir yüklemde birleştirmek **ayrı iştir** ve X5 ile kapsam dışıdır.
- **C2.** **Kart ödemesi olmayan veride bütün çıktılar spec öncesiyle birebir aynıdır** ve bu altın dosyayla gösterilir (`tests/fixtures/0185-once.json`, spec öncesi koddan): müşteri dizisi, Anasayfa borçlu listesi ve sayısı, Müşteriler süzgeci, Finans Toplam Alacak, aylık rapor alacak bölümü ve yaşlandırması, Excel'in iki alacak çıktısı.
- **C2/2.** **İkinci altın blokajı SÜREN kart ödemesiyle kurulur** (`tests/fixtures/0185-blokajli-once.json`): aynı çıktıların hepsi orada da spec öncesiyle birebir kalır. Gerekçe: kart ödemesi olmayan veri gerçek bir veritabanına uymuyor, yani birinci altın bu işin riskli hâlini ölçmüyor; bu işin tek bilinçli farkı blokajı **bitmiş** kayıttır, süren kayıttaki her fark regresyondur ve yalnız gövde kıyası onu yakalar (AC-7 davranışı ölçer, gövdeyi değil).
- **C3.** Yeni veri alanı, yeni izin, yeni sunucu kuralı, yeni kilit alanı ve göç yoktur.
- **C4.** Memo kayda yazmaz: düzeltilmiş borç yalnız görünümdedir, kaydetme yolu borcu bugünkü gibi kendisi hesaplar. **Bilinen sınır (çek ve iade kolunda da var):** düzeltilmiş kaydı olduğu gibi geri yazan bir ekran olursa güncel değer kayda girer; bu bugünkü davranıştır ve bu spec onu değiştirmez.
- **C4/2.** **Kaydetme yolu aynı aşırmayı bugün de yapıyor** (ölçüldü): `Customers.jsx:408` kaydederken `kalanBorc`'u koşulsuz canlı hesapla yeniden yazıyor, yani ciro alanı olmayan bir kayıt elle düzenlenip kaydedilince saklı borcu bugün de kayboluyor. Yani `Math.max` koruması yalnız **düzenlenmemiş** kayıtları koruyor; R1/2'nin kapısı olmasa memo onu bütün kayıtlarda ve kullanıcı hiçbir şey yapmadan devre dışı bırakırdı. Kaydetme yolunun kendisi bu işte değişmez (X7).
- **C5.** Kullanıcıya görünen metin eklenmez (bu iş yalnız rakamı düzeltir).
- **C6.** **Performans eşikle ölçülür:** memo bin müşteri, iki bin ödeme ve müşterilerin yarısında blokajlı kart ödemesi olan veriyle, jsdom'da, tek memo koşusu için **≤ 50 ms** ölçülür ve süre kriterde yazılır. "Bugünkü çek koluyla aynı sınıf" ifadesi ölçülebilir olmadığı için kalktı (eşiksiz kriter her sonuçla geçer ve regresyonu yakalamaz); maliyetin O(ödeme + küme) kaldığı R3/2 ile sabitlenir.

### KAPSAM DIŞI

- **X1.** `isPaymentReceived` zincirinin UTC `today()` okumasını yerel güne çevirmek — *neden:* aynı fonksiyon gelir tarafında da okunuyor (Finans, aylık rapor); değiştirmek bu kusurdan bağımsız geniş bir iştir. Sonucu (QA turunda düzeltildi): borç, blokajın bittiği **UTC günü** başlayınca, yani Türkiye saatiyle 03:00'te kapanır; revizyon 1'in "ilk üç saat" cümlesi tetikleyici ile okumanın aynı takvimde olduğunu varsayıyordu (R5/2).
- **X2.** Saklı `kalanBorc` alanının bütünüyle kaldırılıp her yerde canlı hesaba geçilmesi — *neden:* içe aktarılmış kayıtlarda ciro alanı yok, canlı hesap sıfır verir; o kayıtların borcu yalnız saklı alanda duruyor.
- **X3.** `Math.max(saklı, canlı)` kuralının daraltılması — *neden:* bu işle gereksizleşiyor (R9), dokunmak X2'nin riskini getirir.
- **X4.** Finans'ın yalnız saklı değeri okuması ve raporun iade dışı kayıtlarda saklıya düşmesi — *neden:* ikisi de bu işle kendiliğinden düzelir; o dosyalara kural yazmak tek kaynağı bozar.
- **X5.** Blokajı süren kart tahsilatının "bekleyen tahsilat" olarak ayrı bir rakamla gösterilmesi — *neden:* bugün rozetle gösteriliyor, yeni bir kutu bu kusurun çözümü değil.
- **X6.** Geçmişte yanlış kalmış saklı değerlerin toplu tazelenmesi — *neden:* göç yok (C3); değerler okuma anında doğru gösterilecek, kayda dokunmaya gerek kalmıyor.
- **X7.** Kaydetme yolunun ciro tabanı olmayan kayıtta saklı borcu ezmesi (C4/2) — *neden:* bugünkü davranış, bu kusurdan bağımsız ve elle düzenleme gerektiriyor; düzeltmek `calcKalanBorc`'un yazıldığı dört yeri birden ilgilendiren ayrı bir iştir.
- **X9.** `Dashboard.jsx:719`'un yuvarlamasız satır içi hesabının tek kapıya alınması (R9/2, Karar 16) — *neden:* v3.21.0'ın bilinçli düzeltmesi, değiştirmek Beklenen Tahsilat ile 1 TL ayrışmayı geri getirir.
- **X8.** Bekleyen kart tahsilatının üç ayrı yerdeki yükleminin ortak bir yardımcıda birleştirilmesi (C1/2) — *neden:* bu işin ölçütü tarihten bağımsız, onlarınki değil; birleştirmek X5'in gösterim kararına dokunur.

---

## Acceptance Criteria

- **AC-1.** Blokajı bitmiş kart tahsilatıyla tam kapatılmış müşteri Anasayfa'nın Borçlu Firmalar kartında sayılmaz.
- **AC-2.** Aynı müşteri Borçlu Firmalar penceresinin listesinde görünmez.
- **AC-3.** Aynı müşteri Müşteriler listesinin Borçlu Firmalar süzgecinde görünmez ve satırı sarı vurgulanmaz.
- **AC-4.** Aynı müşterinin Kalan Borç sütunu sıfır gösterir.
- **AC-5.** Finans'ın Toplam Alacak kutusu o müşterinin borcunu içermez.
- **AC-6.** Aylık Faaliyet Raporu'nun alacak bölümü, **alacak yaşlandırması** ve borçlu firma sayısı o müşteriyi içermez.
- **AC-7.** Blokajı **süren** kart tahsilatında müşteri bugünkü gibi borçlu kalır ve rozetleri değişmez.
- **AC-8.** Blokajı kısmen kapatan kart tahsilatında kalan borç doğru tutarla görünür (ödeme borcun tamamını kapatmıyorsa rakam sıfırlanmaz).
- **AC-9.** Kart ödemesi olan müşterinin iadesi varsa iade kolu bugünkü gibi çalışır (iki ölçüt çakışmaz).
- **AC-10.** Çek kaydı olan müşterinin davranışı spec öncesiyle birebir aynıdır.
- **AC-11.** Kart, çek ve iade ölçütlerinin hiçbiri tutmadığında memo `customers` dizisinin **aynı referansını** döndürür (gereksiz yeniden çizim olmaz).
- **AC-12.** Memo günü bağımlılığına alır ve tetikleyici ile okuma aynı takvimdedir (R5/2): blokajı biten kaydın borcu, uygulama açıkken, aynı günün içinde kapanır (yerel gece yarısında tetiklenip UTC gününü bekleyen bir gecikme olmaz).
- **AC-13.** Kart ödemesi ölçütü tek yardımcıdadır (`kartOdemesiMi`); tarama `blokajGun > 0` desenine bakar (Karar 17), bugünkü sekiz meşru kod satırı tam yollu ve gerekçeli, dosya başına sayılıdır, liste eskiyince tarama kırılır ve yeni bir kopya eklenemez (C1/3).
- **AC-14.** Saklı `kalanBorc` alanının yazıcıları değişmemiştir (tarama) ve kaydedilen gövde spec öncesiyle birebir aynıdır (gerçek App ile ölçülür).
- **AC-15.** Kart ödemesi olmayan veride müşteri dizisi, Anasayfa listesi, Müşteriler süzgeci, Finans alacağı ve aylık rapor spec öncesiyle birebir aynıdır (altın `0185-once.json`).
- **AC-16.** Yeni veri alanı, yeni izin, yeni sunucu kuralı ve yeni kilit alanı eklenmemiştir (tarama).
- **AC-17.** Kasa bakiyesi, tahsilat kayıtları, ciro ve KDV tarafı değişmemiştir (çapraz ölçüm).
- **AC-18.** Memo bin müşteri, iki bin ödeme ve müşterilerin yarısında blokajlı kart ödemesi olan veriyle ölçülmüştür; tek koşu **50 ms**'nin altındadır ve ödemeler müşteri başına bir kez gruplanmıştır (R3/2, C6).


**QA turunda eklenen kriterler (2026-12-16)**

- **AC-19.** Ciro alanları boş, saklı borcu olan kayda blokajlı kart ödemesi girilince borç **kaybolmaz**: memo o kaydı düzeltmez ve `Math.max` koruması saklı değeri göstermeye devam eder (R1/2). Ciro tabanı olan kayıtta düzeltme bugünkü gibi çalışır.
- **AC-20.** Dışa Aktar'ın Finans Özeti alacağı ve müşteri raporundaki Kalan Borç sütunu, blokajı bitmiş kart tahsilatıyla kapatılmış müşteride sıfır gösterir (ekranla aynı rakam).
- **AC-21.** Blokajı **süren** kart ödemesi olan veride müşteri dizisi ve yedi çıktının hepsi spec öncesiyle birebir aynıdır (ikinci altın `0185-blokajli-once.json`, C2/2).
- **AC-22.** Blokajı olmayan kart ödemesi (`kartKomisyonu` yok ya da `blokajGun` sıfır) kümeye girmez; o müşterinin kaydı memo'da dokunulmadan kalır (R2/3).

---

## Definition of Done

- [x] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var.
- [x] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [x] Saf ve tarama testleri `tests/kart-borcu-0185.test.js`'te; ekran kriterleri `tests/ui/kart-borcu-0185.test.jsx`'te (gerçek App ile: Anasayfa, Müşteriler, Finans, Dışa Aktar); kıyas `tests/kart-borcu-0185-kiyas.test.js`'te (iki altın da spec öncesi koddan üretildi: `0185-once.json` ve `0185-blokajli-once.json`).
- [x] `CLAUDE.md`'ye düzeltme yazıldı: kalan borcun okuma anında hesaplandığı küme artık çek, iade **ve kart ödemesi**; saklı alanın blokaj bitişinde tazelenmediği not edildi.
- [x] **Görsel kanıt** eklendi (`docs/evidence/0185-piksel-raporu.json`) ve kapanışta taban raporu (`docs/evidence/0185-taban-piksel-raporu.json`) bugünkü kodla üretildi; bu iş yalnız rakamı düzelttiği için kart ödemesi olmayan ekranlarda sıfır piksel fark beklenir.
- [x] Sürüm notu yazıldı: güncellemeden sonra blokajı bitmiş kart tahsilatları borç ekranlarından kendiliğinden düşer; geçmişte bu yüzden borçlu görünen kayıtlar için elle düzeltme gerekmez (göç yok). **Karışık sürüm:** güncellenmemiş bilgisayar bu düzeltmeyi görmez, yani aynı anda iki bilgisayarda iki farklı borç rakamı görünebilir; düzeltme yalnız görünüm katmanında olduğu için veri ayrışmaz ve yayın sırası (önce sunucu) bu işte zorunlu değildir.
- [x] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [x] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [x] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 3 | QA turu, plan turu (Karar 16–22) |
| **Düzeltme turu sayısı** | 1 | triyaj (1 bulgu) |
| **Bulgu gerçek/gürültü oranı** | 1 / 0 | AC-12 testinde yerel gün dönümünde tik yoktu; kancanın yerel günü okuması (M10) kaçıyordu |
| **Regresyon sayısı** | 0 | |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** İki takvimin ayrıştığı bir hatayı sınayan test, ayrışmanın ortasında da bir tik içermeli: başlangıç ve bitiş anı arasındaki ara durum (yerel gün döndü, UTC dönmedi) atlanırsa tetikleyicinin yanlış takvimi okuması yakalanmaz. Kanıt sayfasında "spec öncesi" çekimin o zamanki App zincirini birebir kurması gerekir; yalnız yeni kolu kaldırmak (çek ve iade kollarını da atlamak) tabanı şişirdi ve ilk raporu yanlış gösterdi.
