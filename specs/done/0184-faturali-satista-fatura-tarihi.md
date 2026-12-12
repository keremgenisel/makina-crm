# 0184 — Faturalı satışta fatura tarihi

| | |
|---|---|
| **Durum** | Tamamlandı: commit `9a4d4e07`; plan `specs/done/0184-uygulama-plani.md` |
| **Revizyon** | 2 (2026-12-11 QA turu) |
| **QA turu** | 2026-12-11: 16 bulgu (4 Bloklayıcı / 7 Önemli / 5 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (mali zincirin dar olduğu, tahsilat ve kasa tarafının hiç etkilenmediği, tek okuma yolunun adının serbest olduğu) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **Çekirdek kararlar** | 2026-12-11 (Takım Yöneticisi): (1) muhasebe faturayı **kestiği ayda** beyan ediyor, uygulamanın para tarafı fatura tarihini izleyecek; (2) alan dört kayıt türüne de gelir; (3) fatura numarası kapsam dışı; (4) ciro, KDV ve borcun yaşı fatura tarihine taşınır, garanti ile operasyon tarafı olay tarihinde kalır |
| **Etkilenen alanlar** | `src/lib/aylikRapor.js` (satış, Extra Kalıp, yedek parça, servis para blokları, alacak yaşlandırması), `src/components/Finance.jsx` (aralık süzmesi), `src/lib/utils.js` (tek okuma yolu ve kalan borcun KDV'si), `src/lib/satisTahsilat.js` (tahsilat kaleminin KDV'si, QA turu), `src/lib/iade.js` (donmuş iade görüntüsü, QA turu), borç tutarı gösteren dört ekran (`Dashboard.jsx`, `SimpleDealers.jsx`, `customers/detail/deriveCustomerDetail.js`, `customers/detail/MachineTimeline.jsx`; QA turu), dört satış formu ve dört kayıt yazıcısı, `electron/db.cjs` (dört tablo), `src/components/settings/SettingsExport.jsx` |
| **Bağımlı spec'ler** | 0001 C10 (KDV karşılaştırması tek motordan), 0079 (tevkifat), 0114 (ihraç kayıtlı ve alan alan form dersi), 0164 (KDV istisnası), 0167 (Kâr ve Vergi dönem geliri, `girdiler.mali` ad tuzağı), 0061 (alacak yaşlandırması), 0171 (satıştan iade), 0113 (Finans'ın tahsil esaslı kutuları), 0044 (tahsilat kalemi kasa bakiyesini besler), 0111 (toplu düzenlemede alanın taşınması), 0169 (satış kurunun damgası) |

---

## Intent

Takım Yöneticisi şunu bildirdi: faturalı satışlarda makina teslim edildikten iki ya da üç hafta sonra fatura kesilebiliyor ve bu durumda uygulamada KDV yanlış çıkıyor; fatura kesilen ayda yansıması gerekirken uygulama garanti başlangıç tarihini alıyor gibi görünüyor.

**Ölçüm teşhisi doğruladı.** Makina satışının mali tarafının tamamı `installDate` alanından okunuyor ve bu alanın formdaki etiketi **"Garanti Başlangıç"**. Tek alan beş işi birden yapıyor: garantinin başlangıcı, satışın hangi ayın cirosu olduğu, KDV'nin hangi ayda beyan edileceği, hangi KDV oranının uygulanacağı ve kalan borcun KDV'si. `faturaTarihi` diye bir alan uygulamanın hiçbir yerinde yok (dört kayıt türünde de sıfır sonuç); fatura numarası da yok.

**Mevzuat tarafı beklenenin tersini söylüyor ve bu bilinçli olarak aşılıyor.** KDV'de beyan dönemini fatura tarihi değil, vergiyi doğuran olayın tarihi belirler: mal tesliminde vergi teslimle doğar (KDV Kanunu md. 10/a) ve fatura sonraki ayda kesilse bile KDV teslim ayının beyannamesine girer; ters yön yalnız fatura teslimden önce kesildiğinde geçerlidir (md. 10/b). Fatura teslimden itibaren yedi gün içinde düzenlenmelidir (VUK 231/5). Yani uygulama bugün mevzuata uygun davranıyor.

Takım Yöneticisi ölçümü ve bu notu gördükten sonra şunu bildirdi: **muhasebe geç kesilen faturayı kestiği ayda beyan ediyor.** Uygulamanın muhasebe kaydıyla tutması, mevzuatın ideal hâlini göstermesinden daha değerli; mutabakat tutmazsa KDV Karşılaştırması kartı işe yaramaz. Uygulama zaten vergi şartlarını denetlemiyor (0164 C11, 0075'in alt sınır notu): kararı kullanıcı verir, uygulama rakamı taşır ve riski görünür kılar.

Bu spec faturanın kesildiği tarihi dört satış kaydına ayrı bir alan olarak ekler, para ve KDV okuyan her yeri o tarihe bağlar, garanti ile operasyon tarafını olay tarihinde bırakır ve ay atlayan faturada engellemeyen bir uyarı yazar.

**QA turunda teşhis doğrulandı, kapsam ölçüldü ve üç iddia düzeltildi (2026-12-11).** Çekirdek kararlar ve ölçüm tablosu aynen geçerli. Dört ağır bulgu işi değiştirdi: (1) "mali zincir dar" iddiası ölçümle tutmuyor, KDV'nin dört kapısı **26 dosyada yaklaşık 120 yerde** çağrılıyor ve R3'ün taraması bu hâliyle uygulanamaz; kapsam üç kümeye ayrıldı (R3, R3/2). (2) `satisTahsilat.js` listede yoktu, oysa tahsilat kaleminin KDV'sini olay tarihinden hesaplıyor ve aynı fonksiyon kasa bakiyesini besliyor (R11/2, C7/2). (3) Finans tek süzülmüş kümeden hem parayı hem adedi türettiği için R8 ile R14 birbirini kesiyordu; iki küme kuralı yazıldı (R5/2, R8/2, R14/2). (4) Önerilen ad **alınmış**: `karVergi.girdiler.mali` Kâr ve Vergi'nin mali düzeltmeler girdisidir ve `maliyet` ailesi dört yüzü aşkın geçiş taşır; tek okuma yolunun adı `satisGelirTarihi` oldu (R2, C8). Yanında altı sonuç yazılı hâle geldi: ters yönde ay atlayan fatura da uyarır (R23), alan alan kurulan düzenleme formları alanı taşır (R22/2), dışa aktarmanın hesaplanan KDV sütunları mali tarihten okur (R24/2), içe aktarma alanı okumaz (R24/3), iadenin donmuş görüntüsü mali tarihi okur (R11/3) ve döviz satışın kur damgası olay tarihinde kalır (X9).

---

## Requirements

### Alan ve tek okuma yolu

- **R1.** Yeni alan **`faturaTarihi`** dört tabloda: `customers` (makina satışı), `services`, `part_sales` (Extra Kalıp), `yedek_parca_satis`. TEXT, `"YYYY-MM-DD"`; dört nokta kuralı; boş değer okunan gövdeye **yazılmaz**; göç yoktur (R21). Ölçüm: ad kaynakta serbest (`faturaTarihi` ve `faturaNo` taraması `src` ve `electron` altında sıfır sonuç).
- **R1/2.** Okuma **dört tabloda da açık ayıklamayla** yazılır (0114'ün `ihracOku` emsali), `...rest` yoluna bırakılmaz; boş sütun gövdeye `null` olarak sızarsa sunucu karşılaştırması her kaydı "değişmiş" görür.
- **R2.** **Tek okuma yolu `satisGelirTarihi(kayit, olayTarihi)`**: kaydın `faturaTarihi` alanı takvimde geçerli bir günse o, değilse olay tarihi. Geçersiz ya da biçimsiz değer sessizce olay tarihine düşer (0153'ün "tanınmayan değer varsayılana düşer" emsali). **Ad `maliTarih` DEĞİLDİR** (C8): ölçüm, `karVergi.js`'te `girdiler.mali`'nin Kâr ve Vergi dönem kaydının **mali düzeltmeler** girdi grubu olduğunu (`MALI_ALANLAR`, `maliKurus`, yirmi bir geçiş) ve `maliyet` ailesinin dört yüzü aşkın geçiş taşıdığını gösterdi; "mali" sözcüğüne dayanan bir tarama ikisine de çarpar. Seçilen ad bugünkü aileyi izler: `odemeGelirTarihi` ödemenin hangi ayın geliri olduğunu söyleyen okuyucudur (0040 R6).
- **R2/2.** Olay tarihi kayıt türüne göre: makina `installDate`, servis `date`, Extra Kalıp ve yedek parça `tarih`. Çağıran olay tarihini kendisi verir; fonksiyon kayıt türünü bilmez.
- **R2/3.** Fonksiyonun yeri **`src/lib/utils.js`**, `gercekSatisBedeli` ve `faturaBedeliOf`'un komşusu; `aylikRapor`, `satisTahsilat`, `iade` ve ekranlar oradan alır. Yeni bir yaprak modül döngü riski getirmez ama dört satış kaydının ortak okuyucuları zaten orada olduğu için gereksiz bir dosya açar.
- **R3.** **Kapsam üç kümedir ve tarama bu kümeleri adıyla ölçer** ("hiçbir yer" denmez). Ölçüm: KDV'nin dört kapısı (`tahsilEdilecekKdv`, `satisKdvBolumu`, `tahsilKdvOrani`, `getKdvRateForDate`) `src` altında **26 dosyada yaklaşık 120 yerde** çağrılıyor; revizyon 1'in "mali zincir dar" cümlesi yanlıştı.

| Küme | Kapsam | Ne yapar |
|---|---|---|
| (a) Ay gruplaması | Aylık rapor, Finans, alacak yaşlandırması, Kâr ve Vergi, KDV Karşılaştırması | Kaydın hangi ayın parası olduğu mali tarihten |
| (b) Oran seçimi | Aylık raporun `kdvBol` çağrıları, `calcCiro`, `satisTahsilat`, iadenin donmuş görüntüsü **ve borç tutarı gösteren dört ekran** (`Dashboard`, `SimpleDealers`, `deriveCustomerDetail`, `MachineTimeline`) | KDV oranı mali tarihten |
| (c) Kapsam dışı | Kayıt kartlarının KDV pili, dört formun canlı önizlemesi, yazdırma şablonları, kart komisyonu tabanı | Olay tarihinden okumaya devam eder |

- **R3/2.** (b) kümesinde **borç ekranlarının olması zorunludur:** o dört ekran `tahsilEdilecekKdv`'yi kendisi çağırıyor (`Dashboard.jsx` on dört, `SimpleDealers.jsx` dokuz, `deriveCustomerDetail.js` dokuz, `MachineTimeline.jsx` beş çağrı) ve rakamları müşterinin kalan borcuyla karşılaştırılıyor; biri mali tarihten biri olay tarihinden okursa **aynı borç iki ekranda iki rakam gösterir**.
- **R3/3.** (c) kümesinin gerekçesi ölçülmüştür: iki tarih yalnız aralarına bir **KDV oran sınırı** düşerse farklı oran verir ve bugünkü oran tablosunda tek dönem var; o kümenin rakamı pratikte değişmez. Yeni bir okuyucu hangi kümeye girdiğini yazmak zorundadır.
- **R4.** Doğrulama: fatura tarihi takvimde geçerli ve gelecekte olmayan bir gün olmalıdır (`gecerlilik.gecerliGunMu` emsali); geçersiz değer kaydı engeller ve nedeni alanın altında yazar. Fatura tarihinin olay tarihinden önce olması **engellenmez** (teslimden önce kesilen fatura mevzuatta geçerlidir, md. 10/b).

### Fatura tarihine taşınanlar

- **R5.** `hesaplaAylikRapor`'un dört para bloğu mali tarihe göre süzülür: makina satışları, Extra Kalıp satışları, yedek parça (kargo) satışları, servisler (hem anlaşmalı parça hem genel servis bloğu).
- **R5/2.** **İki küme kuralı:** motor satış kayıtlarını iki kez süzer, `satisParaAy` (mali tarih o ayda) ve `teslimAy` (olay tarihi o ayda). Para blokları, firma firma satış detayı, model kırılımı ve satış yapan kırılımı **`satisParaAy`**'dan; teslim adedi ve ikinci el devir sayısı **`teslimAy`**'dan. Gerekçe: model ve satış yapan kırılımları gelir taşıyor, adet tarafına bağlanırsa kutu toplamıyla kırılım toplamı ayrışır (bu motorun en sık kırılan değişmezi).
- **R6.** KDV'nin tutarı ve **oranın seçildiği tarih** mali tarihten okunur (`getKdvRateForDate`), böylece oran değişimine denk gelen satışta faturadaki oranla uygulamanın oranı tutar.
- **R7.** Fatura tipi kırılımları, KDV özeti, tevkifatlı satış kutusu (0079), ihraç kayıtlı teslimler kutusu (0114) ve KDV istisnalı teslimler kutusu (0164) mali tarihe göre kurulur.
- **R8.** `Finance.jsx`'in aralık süzmesi mali tarihten okur; ekranın para kutuları ve kırılımları aylık raporun para bloklarıyla aynı ayı gösterir. 0113'ün tahsil esaslı dört kutusu da para olduğu için mali tarihe taşınır (tahsil koşulu değişmez).
- **R8/2.** **Finans'ta da iki küme vardır** (R5/2 ile aynı kural): ölçüm, `Finance.jsx:151`'in tek süzülmüş kümeden hem parayı hem `totalMakina`'yı türettiğini gösterdi. Adet kartları olay tarihinden, para kutuları mali tarihten okur; yoksa Finans "kaç makina" sorusuna raporun teslim adedinden farklı cevap verirdi.
- **R9.** KDV Karşılaştırması kartı (`giderKdv.satisKdvAylar`) kendiliğinden düzelir: o fonksiyon aylık rapor motorunu çağırıyor, dosyasına kural yazılmaz (0001 C10 korunur).
- **R10.** Kâr ve Vergi'nin dönem geliri (`karVergi.donemKaynaklari`) kendiliğinden düzelir; o dosyaya da kural yazılmaz.
- **R11.** Kalan borcun KDV'si (`calcCiro`'nun iki `tahsilEdilecekKdv` çağrısı, `utils.js:846`, `:853`) mali tarihten okunur, yani borç rakamı faturadaki KDV ile tutar; borç tutarı gösteren dört ekran da aynı tarihten okur (R3/2).
- **R11/2.** **Tahsilat kaleminin KDV'si de mali tarihten okunur** (`satisTahsilat.js:110`, `:115`, `:121`). Ölçüm: o fonksiyon `tutar = bedel + kdv` döndürüyor ve 0044 C2 gereği **kasa bakiyesini de besliyor**; oran olay tarihinde kalırsa müşterinin ödediği tutarın KDV'si faturadakinden farklı hesaplanır ve mutabakat bozulur. Ay gruplaması (`tahsilatTarihiOf`) aynen kalır. Bilinen sonuç C7/2'de.
- **R11/3.** **Satıştan iadenin donmuş görüntüsü mali tarihi okur** (`iade.js:70`, `:89`): iade faturayı ters çevirir, yani düşülen KDV faturadaki KDV olmalıdır. İadenin kendi ayı (`iade.tarih`) değişmez (0171).
- **R12.** Alacak yaşlandırmasının (0061) yaş referansı mali tarihtir: borç faturayla doğar, teslimle değil. Alacağın **toplamı** bugünkü gibi anlık hesaptır ve tarihten etkilenmez.

### Olay tarihinde kalanlar

- **R13.** Garanti başlangıcı ve bitişi: `installDate` ile `warrantyEnd` zinciri değişmez.
- **R14.** Teslim adedi: ayın makina teslim sayısı ve ikinci el devir sayısı olay tarihine göre sayılır (R18, R5/2).
- **R14/2.** Finans'ın adet kartları da olay tarihinden sayılır (R8/2); AC-12 bu ayrımı ölçer.
- **R15.** Üretim tarihi, makina maliyeti, parti payları ve parti kapanışı değişmez (0088, 0090, 0097, 0136).
- **R16.** Analiz sekmesi değişmez (para içermiyor, bilinçli karar).
- **R17.** Servis ve Kargo Panosu, makina geçmişi zaman çizelgesi, müşteri listesi, genel arama ve üretim formu olay tarihini okumaya devam eder.
- **R17/2.** Tahsilat tarafı değişmez: ödemenin kendi tarihi var (0131), kasa ve bakiye zinciri bu işten etkilenmez.

### Raporun okunurluğu

- **R18.** Aylık Faaliyet Raporu'nda para tabloları mali tarihe göre listelenir; **teslim adedi ayrı bir satırdır** ve olay tarihine göre sayılır. Satış kutusu iki rakamı birbirine karıştırmadan verir: "bu ay faturalanan" ve "bu ay teslim edilen". Teslim adedi satırı **yalnız iki rakam farklıysa** basılır (R20/2).
- **R19.** Para tablosunun satırında fatura tarihi olay tarihinden farklıysa ibare yazılır (adlı sabit; "teslim 23.10 · fatura 05.11" gibi). Fark yoksa satır bugünkü hâliyle basılır.
- **R19/2.** İbare **tek üretici fonksiyondan** gelir ve iki bağlamda iki uzunluğu vardır: raporun para satırı ile zaman çizelgesinin satış olayı (R25) aynı fonksiyonu çağırır, çizelge kısa hâli kullanır. İki ekranda iki metin yazılırsa biri eskir.
- **R20.** Aylık rapor nesnesine eklenen alanlar yalnız fatura tarihi girilmiş kayıt varken döner; alan boşken nesne spec öncesiyle birebir aynıdır (C1).
- **R20/2.** Bu kural R18'in teslim adedi satırını da bağlar: satır yalnız para adedi ile teslim adedi **farklıysa** basılır, farksız ayda rapor bugünküyle birebir kalır. İkisi birlikte okunmazsa "satır bazen var bazen yok" belirsizliği doğar.

### Ekran

- **R21.** Dört satış formunda "Fatura Tarihi" alanı; **boş bırakılabilir** ve boşken bugünkü davranış birebir sürer. Makina formunda alan Garanti Başlangıç'ın yanında, etiketi ikisinin farkını anlatan bir ipucuyla.
- **R22.** Alan yalnız **faturalı** satış tipinde çizilir (Faturalı Yurtiçi, Faturalı Yurtdışı, İhraç Kayıtlı, KDV İstisnalı); faturasız satışa fatura tarihi yazılmaz ve tip faturasıza çevrilince alan kayıttan silinir (tek yazıcı).
- **R22/2.** **Tek yazıcı adıyla yazılıdır** (triyaj Karar 35 ile içe aktarma da çağrı yeridir) (0164'ün `kdvIstisnasiUygula` emsali): alanı her çağrıda siler, yalnız kapı açık ve değer geçerliyken yazar. Çağrı yerleri sayılı: müşterinin iki kolu, `kalipSatisOrtak` ve `kalipGuncelle`, `yedekParcaRec` ve `yedekParcaGuncelle`, iki servis kurucusu, 0111'in toplu düzenleme planı. **Alan alan kurulan düzenleme formları alanı açıkça taşır** (toplu yedek parça ve Extra Kalıp düzenlemesi); taşımazsa dokunulmadan kaydedilen kayıtta fatura tarihi sessizce silinir (0095, 0114 R24 ve 0153'te üç kez yaşanan tuzak).
- **R22/3.** Kapı tek yerden okunur (`satisTipi.satisTipiSecimi`); dört formda dört ayrı dize karşılaştırması yazılmaz (0165 kuralı). Eski servis kayıtlarının `faturaTipi` alanı boş olabilir, o kayıtlarda alan çizilmez.
- **R23.** Fatura tarihi olay tarihinden **başka bir aya** düşerse engellemeyen uyarı çıkar: mevzuat KDV'nin teslim ayında beyan edilmesini istiyor, uygulama kullanıcının kaydettiği tarihi esas alıyor. Metin tek sabittir ve kaydı engellemez (C3).
- **R23/2.** Uyarı **iki yönde de** çıkar ve metin iki hâli anlatır: fatura sonraki aya düşerse para ileri kayar, önceki aya düşerse **geçmiş bir ayın raporu ve açık bir vergi döneminin matrahı değişir**. Revizyon 1 yalnız ileri yönü uyarıyordu, oysa R4 ile AC-5 erken faturayı kabul ediyor (mevzuatta md. 10/b ile geçerli).
- **R24.** Dışa aktarmanın müşteri, servis, Extra Kalıp ve yedek parça sayfalarına "Fatura Tarihi" sütunu eklenir (mevcut sütunların sonuna; eski sütun sırası korunur).
- **R24/2.** Dışa aktarmanın **hesaplanan KDV sütunları da mali tarihten okur**: müşteri sayfası KDV'yi, tevkifat ve ihraç hücrelerini bugün `installDate` ile yazıyor (`SettingsExport.jsx:250`, `:257`, `:258`). Excel'e düşen KDV faturadakiyle tutmazsa muhasebeye giden dosya iki rakam gösterir.
- **R24/3.** **İçe aktarma alanı okumaz** ve bu yazılıdır. Ölçüm: müşteri içe aktarması konum eşlemeli (`SettingsImport.jsx:121`, `r[12]`), yani sona eklenen sütun okunmaz ve dışa aktar / içe aktar turu fatura tarihini kaybeder (bugün hesaplanan KDV sütunlarında da böyle). Okutmak 0158'in on ikinci ve on üçüncü sütun dersi gibi ayrı bir doğrulama yükü getirir, istenirse ayrı iş.
- **R25.** Makina geçmişi zaman çizelgesinin satış olayında, fatura tarihi farklıysa küçük bir ibare görünür (R19 ile aynı sabit).

---

## Constraints

### Uyulması zorunlu

- **C1.** **Fatura tarihi girilmemiş veride bütün çıktılar spec öncesiyle birebir aynıdır** ve bu altın dosyayla gösterilir (`tests/fixtures/0184-once.json`, spec öncesi koddan üretilir): aylık rapor nesnesi ve HTML'i, Finans ekranı, KDV Karşılaştırması kartı, Kâr ve Vergi dönem geliri, kalan borç, dışa aktarma satırları.
- **C2.** Mali tarihin tek okuma yolu vardır (R2, R3); ekranlar ve motorlar kendi "fatura tarihi varsa onu al" ifadesini yazmaz.
- **C3.** **Uygulama vergi şartlarını denetlemez** (0164 C11): R23'ün uyarısı bilgilendirir, kaydı engellemez; hangi tarihin doğru olduğu kullanıcının ve muhasebecisinin kararıdır.
- **C4.** Göç yoktur: mevcut kayıtların fatura tarihi boş kalır ve raporları değişmez.
- **C5.** Yeni izin, yeni veri bölümü, yeni sunucu kuralı ve yeni kilit alanı yoktur; alan bugünkü bölüm izinleriyle yazılır.
- **C6.** Kullanıcıya görünen bütün metinler Türkçedir ve adlı sabitlerden okunur.
- **C7.** Tahsilatın **ay gruplaması**, kasa hareketleri ve gider tarafı bu işten etkilenmez (R17/2).
- **C7/2.** **Bilinen istisna (ölçüldü):** tahsilat kaleminin KDV'si mali tarihten okunduğu için (R11/2) kasa bakiyesi, fatura tarihi girilmiş **ve** iki tarih arasına bir KDV oran sınırı düşen kayıtta değişir; başka hiçbir hâlde değişmez (bugünkü oran tablosunda tek dönem var). Revizyon 1'in "kasa ve bakiye hiç etkilenmez" sözü bu kadarıyla düzeltildi.
- **C8.** **Ad tuzağı:** tek okuma yolunun adı `satisGelirTarihi`, `maliTarih` değildir (R2); `karVergi.girdiler.mali` Kâr ve Vergi'nin mali düzeltmeler girdisidir ve `maliyet` ailesi ayrı bir kavramdır. Tarama kimlik bazlıdır ve üç kavramı ayırır.

### KAPSAM DIŞI

- **X1.** Fatura numarası alanı — *neden:* Takım Yöneticisi kararı (2026-12-11); bugün Excel'de izleniyor, istenirse ayrı iş.
- **X2.** Gider tarafının alış faturaları — *neden:* gider kaleminin kendi tarihi zaten faturanın tarihidir, orada böyle bir ayrım yok.
- **X3.** Evrak sekmesinin yurt dışı faturası — *neden:* o bir belge kaydıdır, satışın mali tarihiyle ilgisi yok.
- **X4.** Geçmiş kayıtlara toplu fatura tarihi girme aracı — *neden:* göç yok (C4); gerekirse kayıtlar tek tek düzenlenir.
- **X5.** Teslim tarihi diye ayrı bir alan — *neden:* Garanti Başlangıç bugün o işi görüyor ve kullanıcı onu teslim gününe göre giriyor; dördüncü bir tarih alanı açmak gereksiz.
- **X6.** KDV beyannamesi üretimi ya da muhasebe programına aktarım — *neden:* uygulama beyan hazırlamıyor, yalnız karşılaştırma gösteriyor.
- **X7.** Analiz, pano ve operasyon raporlarının mali tarihe bağlanması — *neden:* onlar adet ve süre raporlarıdır (R16, R17).
- **X8.** Fatura tarihinin genel aramada aranması — *neden:* arama kaydın metnini ve tutarını arıyor; tarih araması bugün de olay tarihinden.
- **X9.** Döviz satışın kur damgasının fatura tarihine bağlanması — *neden:* `satisKuruUygula` satışın gerçekleştiği günün kurunu damgalıyor ve 0169 kur farkını o kurla hesaplıyor; faturaya göre damgalamak 0169'un bütün kıyas altınlarını kırar. Bu spec'in sorusu ay gruplaması, kur değil.
- **X10.** Kayıt kartlarının KDV pili, dört formun canlı önizlemesi, yazdırma şablonları ve kart komisyonu tabanı — *neden:* R3'ün (c) kümesi; iki tarih yalnız oran sınırı aralarına düşerse ayrışır ve bugünkü oran tablosunda tek dönem var (R3/3).

---

## Context

Bütün ölçümler `96ee03fb` (v3.68.0) üzerinde yapıldı.

**Tek alan beş işi yapıyor.** `installDate`, formda "Garanti Başlangıç" etiketiyle giriliyor (`CustomerAddEditForm.jsx:442`) ve şu beş soruyu birden cevaplıyor:

| Soru | Okuyan yer |
|---|---|
| Garanti ne zaman başladı, ne zaman bitiyor | `warrantyEnd` zinciri |
| Satış hangi ayın cirosu | `aylikRapor.js:139`, `Finance.jsx:151` |
| KDV hangi ayda beyan edilecek | `aylikRapor.js:143` → `satisKdvAylar` → KDV Karşılaştırması kartı |
| Hangi KDV oranı uygulanacak | `getKdvRateForDate` (`utils.js:341`) |
| Kalan borcun KDV'si | `utils.js:846`, `:853` |

**Öteki üç türün tarihi de olay tarihidir:** Extra Kalıp "Veriliş Tarihi" (`PartSaleForm.jsx:119`), yedek parça "Tarih" (`YedekParcaSatisForm.jsx:144`), servis "Tarih" (`ServiceForm.jsx:187`).

**Etki yüzeyi.** `installDate` yirmi dosyada yetmiş altı yerde geçiyor, ama çoğu mali değil (garanti, zaman çizelgesi, arama, dışa aktarma, üretim formu, analiz). Mali zincir dar: `aylikRapor.js` motoru ve onu çağıran üç tüketici (`Finance.jsx` ekranı, `giderKdv.satisKdvAylar`, `karVergi.donemKaynaklari`) ile `utils.js`'in borç hesabı. Motor düzeltilince üç tüketici kendiliğinden düzelir (R9, R10).

**Alacak iki parçadır.** Toplam alacak bütün canlı müşterilerin açık borcundan anlık hesaplanıyor, ay süzmesi yok; yaşlandırma ise `yasEkle(c.id, c.installDate, ...)` ile teslim tarihinden sayıyor. Bu yüzden R12 yalnız yaşı taşır, toplamı değil.

**Fatura tarihi uygulamada hiç yok.** `faturaTarihi` ve `faturaNo` taramaları dört kayıt türünde de sıfır sonuç veriyor. Müşteri kaydının fatura ile ilgili alanları yalnız `faturali` (satış tipi) ve `faturaBedeli`.

**Mevzuat notu (bilgi).** KDV beyan dönemini vergiyi doğuran olayın tarihi belirler: teslimle doğar (md. 10/a), teslimden önce fatura kesilirse fatura tarihinde doğar (md. 10/b), fatura teslimden itibaren yedi gün içinde düzenlenir (VUK 231/5). Kaynaklardaki örnek bildirilen duruma birebir uyuyor: 29 Kasım'da teslim edilen malın faturası 5 Aralık'ta kesilse de KDV Kasım beyannamesine girer. Bu spec kullanıcının muhasebe pratiğini izler ve farkı R23'ün uyarısıyla görünür kılar.

### Ölçüm tablosu

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Makinanın mali tarihi | `installDate`, formdaki etiketi "Garanti Başlangıç" |
| B | `faturaTarihi` alanı | Dört kayıt türünde de yok (tarama sıfır) |
| C | Fatura numarası | Yok; Excel'de ayrı izleniyor |
| D | KDV oranının seçildiği tarih | Aynı alan (`getKdvRateForDate`) |
| E | `installDate` etki yüzeyi | 20 dosya, 76 geçiş; mali olan beş yer |
| F | KDV karşılaştırma kartının kaynağı | `satisKdvAylar` → `hesaplaAylikRapor` (0001 C10) |
| G | Kâr ve Vergi'nin gelir kaynağı | Aynı motor (`donemKaynaklari`) |
| H | Alacak toplamı | Anlık hesap, tarihten bağımsız |
| I | Alacak yaşlandırması | `installDate`'ten sayıyor |
| J | Extra Kalıp / yedek parça / servis tarihleri | "Veriliş Tarihi" / "Tarih" / "Tarih", hepsi olay tarihi |
| K | Mevzuat | Beyan dönemi teslim tarihinden (KDVK 10/a); fatura yedi gün içinde (VUK 231/5) |

### QA turunda ölçülenler (2026-12-11)

Bütün ölçümler yine `96ee03fb` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | KDV'nin dört kapısının çağrı yüzeyi | 26 dosya, yaklaşık 120 çağrı; "mali zincir dar" iddiası yanlış (R3) |
| B | Listede olmayan para okuyucuları | `Dashboard.jsx` 14, `SimpleDealers.jsx` 9, `deriveCustomerDetail.js` 9, `MachineTimeline.jsx` 5, `CustomerDetailModal.jsx` 5, `satisTahsilat.js` 3, `iade.js` 2 çağrı (R3, R3/2) |
| C | Tahsilat kaleminin KDV'si | Olay tarihinin oranıyla (`satisTahsilat.js:110`, `:115`, `:121`); `tutar = bedel + kdv` (R11/2) |
| D | O fonksiyonun ikinci tüketicisi | Kasa bakiyesi (0044 C2), yani C7 ile çelişiyordu (C7/2) |
| E | Finans'ın süzmesi | Tek küme; hem para hem `totalMakina` ondan (`Finance.jsx:151`, R8/2) |
| F | Raporun satış kutusundan türeyenler | Para blokları, firma detayı, model kırılımı, satış yapan kırılımı, ikinci el adedi; üçü gelir taşıyor (R5/2) |
| G | `mali` adının bugünkü anlamı | `karVergi.girdiler.mali` = mali düzeltmeler girdisi (`MALI_ALANLAR`, 21 geçiş); `maliyet` ailesi 400'ü aşkın geçiş (R2, C8) |
| H | `gelirTarihi` kökü | Serbest; bugünkü aile `odemeGelirTarihi` (ödemenin gelir ayı, 0040 R6) ve çekin türetilmiş `_cek.gelirTarihi` alanı (R2) |
| I | `faturaTarihi` ve `faturaNo` | `src` ve `electron` altında sıfır sonuç, ad serbest (R1) |
| J | İadenin donmuş görüntüsü | `iade.js:70`, `:89` `satisKdvBolumu(..., c.installDate, ...)` ile donduruyor (R11/3) |
| K | Dışa aktarmanın KDV sütunları | `SettingsExport.jsx:250`, `:257`, `:258` olay tarihinden (R24/2) |
| L | İçe aktarmanın müşteri eşlemesi | Konum bazlı (`SettingsImport.jsx:121`, `r[12]`); sona eklenen sütun okunmaz (R24/3) |
| M | Servis bloğunun tarih okuması | Yedi yerde `s.date` (süzgeç, `kdvBol`, detay, `tahsilEdilecekKdv`, `satisKdvBolumu`, iki ayrı tevkifat payı) (R5) |
| N | Döviz satışın kur damgası | `satisKuruUygula` satışın gününün kurunu damgalıyor, 0169 onu okuyor (X9) |
| O | Erken fatura | R4 ile AC-5 kabul ediyor, R23 yalnız ileri yönü uyarıyordu (R23/2) |
| P | Müşteri okumasının deseni | Destructuring (0114 dersi); öteki üç tablo `...rest` ile otomatik (R1/2) |

### QA turunda verilen kararlar (2026-12-11)

**Bloklayıcı**

1. **Kapsam üç kümeye ayrıldı** (R3, R3/2, R3/3, AC-23, AC-28) — *neden:* R3'ün taraması 26 dosyaya yayılıyordu ve arada kalan hâlde aynı borç iki ekranda iki rakam gösterirdi.
2. **Tahsilat kaleminin KDV'si mali tarihten** (R11/2, C7/2, AC-29) — *neden:* aynı fonksiyon kasa bakiyesini besliyor; oran olay tarihinde kalırsa ödenen tutar faturadakinden farklı hesaplanır.
3. **İki küme kuralı (para ve adet)** (R5/2, R8/2, R14/2, AC-12, AC-19) — *neden:* Finans tek kümeden hem parayı hem adedi türetiyor, R8 ile R14 birbirini kesiyordu.
4. **Tek okuma yolunun adı `satisGelirTarihi`** (R2, C8, AC-30) — *neden:* `mali` hem Kâr ve Vergi'nin girdi grubu hem maliyet ailesinin kökü.

**Önemli**

5. **Uyarı iki yönde** (R23, R23/2, AC-16, AC-17) — *neden:* geriye kayan fatura geçmiş ayın raporunu ve açık dönemin matrahını sessizce değiştirir.
6. **Tek yazıcı ve alan alan formlar** (R22/2, AC-31) — *neden:* üç spec'te yaşanan tuzak; taşınmazsa dokunulmadan kaydedilen kayıtta alan silinir.
7. **Dışa aktarmanın KDV sütunları mali tarihten** (R24/2, AC-21) — *neden:* Excel'deki KDV faturadakiyle tutmalı.
8. **İçe aktarma alanı okumaz** (R24/3, AC-32) — *neden:* konum eşlemeli dosyaya yeni alan okutmak ayrı bir doğrulama yükü.
9. **İadenin donmuş görüntüsü mali tarihten** (R11/3, AC-33) — *neden:* iade faturayı ters çevirir.
10. **Teslim adedi satırı yalnız fark varken** (R18, R20/2) — *neden:* C1'in altını farksız ayda birebir kalmalı.
11. **Kur damgası olay tarihinde** (X9) — *neden:* kur satışın gününün kuru; faturaya bağlamak 0169'un altınlarını kırar.

**Küçük**

12. **Fonksiyonun yeri `utils.js`** (R2/3) — *neden:* dört satış kaydının ortak okuyucuları zaten orada.
13. **İbare tek üretici fonksiyondan** (R19/2, AC-20) — *neden:* iki ekranda iki metin yazılırsa biri eskir.
14. **Dört tabloda açık okuma ayıklaması** (R1/2, AC-26) — *neden:* `...rest` yolunda boş sütun gövdeye `null` sızdırır ve sunucu her kaydı değişmiş görür.
15. **Kapı tek yerden okunur** (R22/3, AC-1) — *neden:* dört formda dört dize karşılaştırması yeni bir ad tuzağı sınıfı açar.
16. **Sürüm notunun ölçülmüş sonucu** (Definition of Done) — *neden:* alan düşünce kaydın parası olay tarihine döner, yani ayı ve KDV'si sessizce değişir.

### QA turu karar kaydı (2026-12-11)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Kapsam üç küme | R3, R3/2, R3/3, AC-23, AC-28 |
| 2 | Bloklayıcı | Tahsilat ve kasa | R11/2, C7/2, AC-29 |
| 3 | Bloklayıcı | Para ve adet iki küme | R5/2, R8/2, R14/2, AC-12, AC-19 |
| 4 | Bloklayıcı | Ad `satisGelirTarihi` | R2, C8, AC-30 |
| 5 | Önemli | Uyarı iki yönde | R23, R23/2, AC-16, AC-17 |
| 6 | Önemli | Tek yazıcı, alan alan formlar | R22/2, AC-31 |
| 7 | Önemli | Dışa aktarmanın KDV sütunları | R24/2, AC-21 |
| 8 | Önemli | İçe aktarma okumaz | R24/3, AC-32 |
| 9 | Önemli | İadenin donmuş görüntüsü | R11/3, AC-33 |
| 10 | Önemli | Teslim adedi satırı | R18, R20/2 |
| 11 | Önemli | Kur damgası | X9 |
| 12 | Küçük | Fonksiyonun yeri | R2/3 |
| 13 | Küçük | İbarenin üreticisi | R19/2, AC-20 |
| 14 | Küçük | Okuma ayıklaması | R1/2, AC-26 |
| 15 | Küçük | Kapının tek yeri | R22/3, AC-1 |
| 16 | Küçük | Sürüm notu | Definition of Done |

### Plan turunda verilen kararlar (2026-12-11, Takım Yöneticisi onayı)

17. **Müşteri detayının KDV satırı (b) kümesinde** (R3, R3/2) — *neden:* `CustomerDetailModal.jsx:173`'teki `makinaKdv` detaydaki "KDV Miktarı"nı ve Kalan Borç kartını besliyor; olay tarihinden okursa aynı borç iki ekranda iki rakam gösterir. Spec'in kendi ölçümü (QA tablosu B) dosyayı sayıyor ama (b) listesinde yoktu.
18. **Finans'ın 12 aylık gelir trendi (a) kümesinde** (R8) — *neden:* grafik gelir topluyor; para kutusu Kasım derken grafik Ekim derse R8'in çapraz kuralı bozulur.
19. **Finans ekranı ayrı jsdom kıyasıyla** (C1, AC-22) — *neden:* DoD'nin tek kıyas dosyası node'da koşuyor; ekranlar `tests/ui/fatura-tarihi-0184-ekran-kiyas.test.jsx` ve `0184-ekran-once.json` ile (0182 liste kıyası emsali). Aynı dosya Anasayfa'nın borç penceresini, müşteri listesini ve detayını, bayi detayını ve dışa aktarmayı da kapsar.
20. **Kart satış kutusu para kümesinde, kart komisyonu tabanı olay tarihinde** (R3 (c)) — *neden:* "Kredi kartı ile satış" kutusu para kutusudur, ayı ve oranı mali tarihten; kaydın anlık görüntüsündeki `kartKomisyonu` tabanı donmuş değerdir ve (c) kümesinde kalır.
21. **Tek yazıcı, doğrulama, uyarı ve ibare yaprak modülde `src/lib/faturaTarihi.js`** (R2/3, R22/2) — *neden:* `kdvIstisnasi.js` ve `ihracKayitli.js` emsali; okuyucu (`satisGelirTarihi`) `utils.js`'te kalır.
22. **Kapı `faturaTarihiAcikMi` = `satisTipiSecimi` dört faturalı seçimden biri** (R22, R22/3) — *neden:* İhraç Kayıtlı ve KDV İstisnalı kayıtta Faturalı Yurtiçi'dir ama seçimde ayrı görünür; tek sorgu ikisini de tanır.
23. **Eski servisin boş tipi ve panonun ayrı penceresi** (R22/3) — *neden:* pano aynı `ServiceForm`'u çizdiği için alan ayrı pencerede de çalışır, köprüye yeni alan gerekmez (alan kaydın içinde taşınır). Boş tip için Karar 31'e bakın.
24. **Değişen kanıt kümesi ölçümle** (DoD) — *neden:* faturalı tipteki her satış formuna alan girdiği için var olan form ekranları değişir; liste, rapor ve Finans ekranları 0 piksel kalır.
25. **AC-9 ve AC-28 iki dönemli oran tablosuyla** — *neden:* bugünkü tabloda tek dönem var; `tests/fixtures/0184-veri.js` `IKI_DONEM` (2026-11-01'den itibaren %18) teslim ve fatura tarihini sınırın iki yanına koyar.

### Uygulamada verilen kararlar (2026-12-11)

26. **Olay tarihinin kısayolu `utils.satisOlayTarihi(kayit)`** (R2/2) — *neden:* motorlar ve ekranlar `satisGelirTarihi(k, satisOlayTarihi(k))`'yı tek kısayolla çağırır (makina `installDate`, servis `date`, ötekiler `tarih`); fonksiyon yine kayıt türünü bilmez.
27. **Teslim adedi alanı `teslimAdet`, yalnız fatura tarihi olay tarihinden farklı kayıt varken** (R18, R20) — *neden:* `satisAdet` para kümesinin adedidir (model ve satış yapan kırılımıyla aynı küme); teslim adedi ayrı alandır ve fatura tarihsiz veride nesnede yoktur. Raporda iki satır ("Bu ay faturalanan makina", "Bu ay teslim edilen makina") yalnız iki rakam farklıyken.
28. **Servis adedi para kümesinden** (R5) — *neden:* raporun servis kutusu ve onarım yeri kırılımı gelir taşıyor; adet ayrı bir küme açmaz. Fatura tarihi olmayan servislerde değişmez.
29. **Dışa aktarmanın sütunu her sayfada en sonda** (R24) — *neden:* eski testler son sütunları konumla okuyor; `tests/fixtures/0184-ayikla.js` yeni sütunu iki taraftan düşürür ("spec 0184 ile" notlu: 0079, 0095, 0106 tarama, 0114 iki dosya, 0127 iki dosya, 0164 iki dosya).
30. **Finans Özeti'nin KDV'si de mali tarihten** (R24/2) — *neden:* tüm zamanların toplamıdır, ay süzmesi yoktur, ama oranın seçildiği tarih mali tarih olmalı (C2 taraması bu üç çağrıyı buldu).
31. **Boş satış tipi Faturalı Yurtiçi sayılır** (R22/3 sapması) — *neden:* uygulama boş tipi her yerde (KDV dahil, `normalizeSaleType`) Faturalı Yurtiçi sayıyor ve yeni servis formu tipi boş açıyor; alan çizilmeseydi yeni servise fatura tarihi girilemezdi.
32. **Zaman çizelgesinin ibaresi kendi satırında** (R25) — *neden:* satış olayının açıklamasının altında, `faturaIbaresi(..., { kisa: true })` ("fatura 05.11.2026"); raporla aynı üretici.
33. **İçe alma bekçileri** — *neden:* 0172/0173/0175'in "yeni lib içe alması yok" taraması `tests/fixtures/0178-ayikla.js`'in listesine `faturaTarihi` modülüyle genişletildi (bilinçli içe alma).
34. **Kanıt ve yerleşim bekçileri** — *neden:* 0107'nin kanıt kaydı testi 0184 raporundaki ek kayıtları ayırır; 0173'ün Electron yerleşim denetimi "Fatura Tarihi" kutusunu sayıdan ve konum eşlemesinden ayırır (biçim ve yükseklik denetimi ona da uygulanır).

### Triyaj kararları (2026-12-11)

35. **İçe aktarma da tek yazıcıdan geçer** (R22, R22/2, R24/3) — *neden:* `iceAktarmaBirlestir` tipi faturasıza çeviren satırda kalan tarihi silmiyordu; okuyucu tipe bakmadığı için faturasız satışın cirosu görünmeyen bir tarihe göre başka aya kayıyordu (0164'ün içe aktarma dersi). Okuyucunun (R2) metni değişmedi; kural yazıcıda.
36. **Yazıcının çağrı yerleri sayılı ve gerçek kayıt yollarından sınanır** (AC-2, AC-3, AC-15) — *neden:* müşterinin iki kolu, iki servis kurucusu ve yedek parça düzenlemesi yazıcı kaldırılınca testsiz kalıyordu; tarama yedi yeri sayar, müşteri ve servis düzenlemesi ile `yedekParcaGuncelle` ayrıca davranışla ölçülür.
37. **`kalip-formu-odendi` kanıt fikstürü düzeltildi** — *neden:* kalıp `kaliplar: []` ile verildiği için ödeme bölümü çizilmiyor ve adım kaydıramıyordu (uyarı spec öncesinde de vardı); ekran iki tarafta yeniden çekildi, 0 piksel.

### Kapanış sonrası karar (2026-12-12, Takım Yöneticisi)

38. **Müşteri formunda fatura tarihi para birimi satırında, satış tipinin yanında** (R21) — *neden:* alan satış tipine bağlı olduğu için yanında durması daha okunur; satır kapı açıkken üç, kapalıyken iki sütundur. Kanıt `docs/evidence/0184-yerlesim-piksel-raporu.json` (0184 tabanına karşı müşteri formu ekranları), taban `0184-yerlesim-taban-piksel-raporu.json` (0 fark).

---

## Acceptance Criteria

- **AC-1.** Dört satış formunda da faturalı satış tipinde "Fatura Tarihi" alanı çizilir; faturasız tipte çizilmez ve kapı tek yerden okunur (`satisTipiSecimi`; dört formda dize karşılaştırması yoktur, R22/3).
- **AC-2.** Satış tipi faturasıza çevrilip kaydedilince `faturaTarihi` gövdede yoktur.
- **AC-3.** Boş fatura tarihiyle kaydedilen kayıtta alan gövdede yoktur (boş dize de değil).
- **AC-4.** Takvimde olmayan ya da gelecekteki fatura tarihi kaydı engeller ve nedenini alanın altında yazar.
- **AC-5.** Olay tarihinden önceki fatura tarihi kabul edilir (mevzuatta geçerli hâl).
- **AC-6.** Teslimi Ekim, faturası Kasım olan makina satışı Kasım ayının cirosuna ve KDV'sine girer; Ekim ayının cirosunda ve KDV'sinde görünmez.
- **AC-7.** Aynı satış Ekim ayının **teslim adedinde** sayılır, Kasım'ın teslim adedinde sayılmaz.
- **AC-8.** Aynı satışın garanti başlangıcı ve bitişi değişmez.
- **AC-9.** KDV oranı fatura tarihindeki orandan seçilir (oran değişimine denk gelen satışla ölçülür).
- **AC-10.** KDV Karşılaştırması kartı (Finans ve Giderler) Kasım ayında o satışın KDV'sini gösterir, Ekim'de göstermez; kart dosyalarına kural yazılmamıştır (tarama).
- **AC-11.** Kâr ve Vergi'nin dönem geliri fatura tarihine göre kurulur; `karVergi.js` mali tarih kuralı yazmaz (tarama).
- **AC-12.** Finans'ın **para kutuları** aylık raporun para bloklarıyla, **adet kartları** raporun teslim adediyle aynı ayı gösterir (çapraz ölçüm, R8/2).
- **AC-13.** Kalan borcun KDV'si fatura tarihindeki oranla hesaplanır.
- **AC-14.** Alacak yaşlandırmasında borcun yaşı fatura tarihinden sayılır; toplam alacak değişmez.
- **AC-15.** Servis, Extra Kalıp ve yedek parça satışlarında da fatura tarihi aynı kuralla çalışır (her biri için bir kriter).
- **AC-16.** Fatura tarihi ay atlatan bir kayıtta engellemeyen uyarı görünür ve kayıt yapılabilir; uyarı **ileri ve geri** yönde ayrı metinle çıkar (R23/2).
- **AC-17.** Uyarı, fatura tarihi olay tarihiyle **aynı aydaysa** görünmez (önceki aya düşen fatura uyarır, R23/2).
- **AC-18.** Aylık raporun para tablosunda fatura tarihi farklı olan satır ibareyi taşır; farksız satır bugünkü hâliyle basılır.
- **AC-19.** Satış kutusu "bu ay faturalanan" ile "bu ay teslim edilen" rakamlarını ayrı verir; teslim adedi satırı yalnız iki rakam farklıysa basılır (R20/2). Model kırılımı ve satış yapan kırılımı para kümesinden kurulur, ikinci el devir sayısı teslim kümesinden (R5/2).
- **AC-20.** Makina geçmişi zaman çizelgesinde fatura tarihi farklıysa ibare görünür ve raporun ibaresiyle aynı üretici fonksiyondan gelir (R19/2).
- **AC-21.** Dışa aktarmanın dört sayfasında "Fatura Tarihi" sütunu vardır, eski sütunların sırası değişmemiştir ve hesaplanan KDV, tevkifat ve ihraç sütunları mali tarihten okunur (R24/2).
- **AC-22.** Fatura tarihi girilmemiş veride aylık rapor nesnesi, raporun HTML'i, Finans ekranı, KDV kartı, Kâr ve Vergi dönem geliri, kalan borç ve dışa aktarma satırları spec öncesiyle birebir aynıdır (altın `0184-once.json`).
- **AC-23.** R3'ün (a) ve (b) kümelerindeki her yer mali tarihten okur; (c) kümesi olay tarihinde kalır ve listesi tam yollu, sayılı ve gerekçelidir (tarama, C2, R3/3). Yeni bir okuyucu hangi kümeye girdiğini yazmadan eklenemez.
- **AC-24.** Analiz, Servis ve Kargo Panosu, üretim formu, maliyet ve parti zinciri fatura tarihinden etkilenmez (çapraz ölçüm).
- **AC-25.** Tahsilatın ay gruplaması, kasa hareketleri ve gider tarafı değişmez (C7).
- **AC-26.** Dört tabloda sütun dört noktada tanımlıdır ve boş değer okunan gövdeye yazılmaz; dördünde de okuma açık ayıklamayla yapılır (Electron veritabanı testi, R1/2).
- **AC-27.** Yeni izin, yeni veri bölümü, yeni sunucu kuralı ve yeni kilit alanı eklenmemiştir (tarama).


**QA turunda eklenen kriterler (2026-12-11)**

- **AC-28.** Borç tutarı gösteren dört ekranın (Anasayfa, Bayiler, müşteri detayı, makina geçmişi) borç rakamı müşterinin kalan borcuyla aynı KDV'yi taşır: fatura tarihi girilmiş ve iki tarih arasına oran sınırı düşen kayıtta dört ekran ve `calcKalanBorc` aynı rakamı verir (R3/2).
- **AC-29.** Tahsilat kaleminin KDV'si mali tarihten hesaplanır; tahsilatın ay gruplaması değişmez ve kasa bakiyesi yalnız oran sınırı aralarına düşen kayıtta değişir (R11/2, C7/2).
- **AC-30.** Tek okuma yolunun adı `satisGelirTarihi`'dir; kaynakta `maliTarih` adı yoktur ve `karVergi.girdiler.mali` ile `maliyet` ailesi bu kavramla karışmaz (tarama, C8).
- **AC-31.** Fatura tarihi girilmiş bir kayıt maliyet ve tutar alanlarına dokunulmadan düzenlenip kaydedilince alan gövdede durur (toplu yedek parça ve Extra Kalıp düzenlemesi için ayrı ayrı, R22/2).
- **AC-32.** Excel içe aktarması fatura tarihi sütununu okumaz ve var olan kaydın fatura tarihine dokunmaz (R24/3).
- **AC-33.** Satıştan iadenin donmuş görüntüsü mali tarihten kurulur; iadenin kendi ayı değişmez (R11/3).

---

## Definition of Done

- [x] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var (`specs/done/0184-uygulama-plani.md` §3).
- [x] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [x] Motor ve tarama testleri `tests/fatura-tarihi-0184.test.js`'te (28 test); ekran kriterleri `tests/ui/fatura-tarihi-0184.test.jsx`'te; gerçek kayıt yolları `tests/ui/fatura-tarihi-0184-app.test.jsx`'te (6 test); ekran kıyası `tests/ui/fatura-tarihi-0184-ekran-kiyas.test.jsx`'te; kıyas `tests/fatura-tarihi-0184-kiyas.test.js`'te (altın spec öncesi koddan üretildi).
- [x] Kullanıcıya görünen bütün metinler Türkçe ve adlı sabitlerden geliyor.
- [x] `CLAUDE.md`'ye bu spec'in bölümü eklendi: mali tarihin tek okuma yolu, fatura tarihine taşınanlar ve olay tarihinde kalanlar, mevzuat notu ve kullanıcının kararı.
- [x] **Görsel kanıt** eklendi (`docs/evidence/0184-piksel-raporu.json`: 132 ekran iki temada, değişen 58 ekranın hepsi form) ve kapanışta taban raporu (`docs/evidence/0184-taban-piksel-raporu.json`) bugünkü kodla üretildi; dört formun yeni alanı ve raporun değişen kutuları `beklenen: "degisti"` + onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi; fatura tarihi girilmemiş ekranlar sıfır piksel fark verdi; taban 116 görüntüde 0 fark.
- [x] Sürüm notu yazıldı (`specs/done/0184-uygulama-plani.md` §4): **önce sunucu bilgisayarı**, sonra bütün istemciler. Güncellenmemiş bir bilgisayar alanı düşürür ve bunun ölçülmüş sonucu şudur: alan düşen kaydın **parası olay tarihine döner**, yani o kaydın ayı ve KDV'si sessizce değişir (yalnız bir işaretin kaybı değildir). Geçmiş kayıtların fatura tarihi boş kalır ve raporları değişmez; geçmiş bir kayda sonradan fatura tarihi girilirse o ayların raporu ve **kapanmamış** vergi dönemleri değişir, kapanmış dönemler donmuş olduğu için etkilenmez. Fatura tarihi önceki aya girilirse geçmiş ayın raporu da değişir (R23/2).
- [x] `npm test` yeşil: `VITEST_ELECTRON=skip` 662 dosya / 9389 test, `VITEST_ELECTRON=only` 18 dosya / 29 test; `npm run lint` 0 hata (64 uyarı, tabanla aynı).
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [x] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 2 | QA turu |
| **Düzeltme turu sayısı** | 1 | triyaj (3 bulgu) |
| **Bulgu gerçek/gürültü oranı** | 3 / 0 | içe aktarma yazıcıdan geçmiyordu; beş çağrı yeri testsizdi; kanıt fikstürü ödeme bölümünü çizmiyordu |
| **Regresyon sayısı** | 0 | |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** Bir alanın "tek yazıcısı" tanımlanırken çağrı yerlerinin listesi bütün yazma yollarından (içe aktarma dahil) türetilmeli ve testte sayılmalı; 0164'te aynı ders yazılmıştı, buna rağmen içe aktarma listeden düştü. Saf yazıcıyı ölçen test, çağrı yerinin kaldırılmasını yakalamaz.
