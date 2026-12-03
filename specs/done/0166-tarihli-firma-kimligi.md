# 0166 — Tarihli firma kimliği: belgede unvan ve şirket türü

| | |
|---|---|
| **Durum** | Tamamlandı (commit `363b4e7a`; plan `specs/done/0166-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-03 plan turu) |
| **Sahip** | Analist yazdı; geliştirme: Claude |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-03: 29 bulgu (5 Bloklayıcı / 10 Önemli / 14 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 4 ("on yedi okuma", "desen her yerde aynı", "çıktı kurucuları saat okumaz", üretim formunun anteti) |
| **Etkilenen alanlar** | Firma kaydı (`electron/db.cjs` `factory`); yeni okuma yolu `src/lib/firmaKimligi.js`; yazdırma kurucuları (`src/lib/printTemplates.js`, `src/lib/raporSunumu.js`, `src/lib/giderRaporu.js`, `src/lib/siparisRaporu.js`, `src/lib/fiyatListesiRaporu.js`); e-posta şablonları (`src/components/Documents.jsx`, `src/components/customers/CustomerDetailModal.jsx`, `src/components/settings/SettingsExport.jsx`, `src/components/stock/UretimFormu.jsx`); Ayarlar › Firma (`src/components/settings/SettingsCompany.jsx`); Bayiler'in fabrika düzenleme penceresi (`src/components/SimpleDealers.jsx`); `src/App.jsx` (yükleme normalizasyonu ve varsayılan firma) |
| **Bağımlı spec'ler** | 0167 (Kâr ve Vergi ekranı: şirket türünü buradan okur), 0127 (kargo etiketi), 0144/0158 (sipariş belgesi), 0088 (Makina Maliyeti) |

---

## Intent

Şirket 2027'de Ltd'ye geçiyor. Uygulama **tek firma kaydı** tutuyor (`factory` tablosu `CHECK (id = 1)`), yani 1 Ocak'ta unvan güncellenince **2026'da kesilmiş bir teklifi, proformayı ya da servis formunu yeniden yazdırdığınızda yeni Ltd unvanıyla basar**. Belge kendi tarihindeki firmayı değil, bugünkü firmayı gösterir. Bu geriye dönük bir belge yanlışıdır ve geçiş tarihinden sonra düzeltilemez: o tarihten sonra basılan her eski belge yanlış unvan taşır.

Aynı veri ikinci bir ihtiyacı daha karşılıyor. Spec 0167'nin Kâr ve Vergi ekranı, dönemin vergi rejimini bilmek zorunda: 2026 dönemi şahıs (gelir vergisi), 2027 dönemi kurum (kurumlar vergisi). Şirket türü de tıpkı unvan gibi **tarihe bağlı bir firma özelliğidir**. İkisini tek kavramda toplamak, ikinci bir yarım mekanizma doğmasını önler.

Uygulamada bu kaygının bir kanıtı zaten var: `factory.prevNames` alanı Bayiler ekranından yazılıyor ve yüklemede bütün referansları güncel adla eşitlemek için okunuyor, ama `factory` tablosunda sütunu olmadığı için hiç kaydedilmiyor. Yarım mekanizma doğmuş ve sessizce ölü kalmış; bu iş onu kaldırır.

Bu işin dokunmadığı bir anahtar var ve karıştırılmaması gerekiyor: `factory.name` **atıf anahtarıdır**. Kayıtlarda saklı firma adları (`services.islemFirma`, `partSales.satisFirma`, `customers.satisYapan`) onunla karşılaştırılarak "bu bizim mi" sorusu cevaplanıyor. Unvan değişikliği kimlik satırından girilir, `factory.name` geçişte değiştirilmez.

Bu iş bittiğinde firmanın kimliği zaman içinde takip edilir: her çıktı kendi tarihindeki unvanı basar, her dönem kendi şirket türüyle hesaplanır, ve kullanıcı geçiş tarihini Ayarlar'dan tek satırda girer.

---

## Requirements

- **R1.** Firma kaydı, zaman içindeki kimliğini tutar: her satırda **geçerlilik başlangıcı**, **unvan** ve **şirket türü** bulunur. Satır **tek unvan** taşır; evrak ve fatura unvanı ayrımı `factory` kaydında kalır (R10/2).
- **R1/2.** Unvan kırpılır ve boş bırakılamaz: boş unvanlı satır reddedilir, nedeni yazılır. Boş unvan anteti bütünüyle boşaltırdı (`printTemplates.js` `firmaBlok` adı hiç çizmez).
- **R1/3.** Unvanın uzunluk sınırı **120 karakter**dir (kırpıldıktan sonra); aşan değer reddedilir. Antet tek satırdır (0164'ün 50 karakterlik teşvik belgesi numarası emsali).
- **R2.** Şirket türü üç değerden biridir: **Şahıs işletmesi**, **Limited Şirket**, **Anonim Şirket**. Tür **zorunludur**: seçilmemiş satır reddedilir ve varsayılan tür atanmaz, çünkü spec 0167 dönemin vergi rejimini buradan okuyacak ve boş tür sessizce şahıs sayılırsa yanlış vergi çıkar.
- **R3.** Bir çıktı basıldığında, firmanın **o belgenin tarihindeki** unvanı basılır; bugünkü unvan değil.
- **R4.** Belgenin tarihi yoksa ya da takvimde geçerli değilse **bugünün** kimliği kullanılır ve çıktı yine basılır; hiçbir çıktı tarih yüzünden engellenmez. Bu, emsal `getKdvRateForDate`'ten bilinçli sapmadır: o, tarihsiz çağrıda listenin **ilk** dönemini döndürür (R5/2).
- **R5.** Kimlik geçmişi boşsa ya da belgenin tarihi ilk satırın başlangıcından önceyse bugünkü firma kaydının unvanı kullanılır (bugünkü davranış birebir korunur). Bu da emsalden sapmadır: `getKdvRateForDate` ilk dönemin öncesinde **ilk dönemi** döndürür.
- **R5/2.** Seçim **üç dallıdır ve tek fonksiyonda yazılır**: (1) başlangıcı tarihe eşit ya da ondan küçük en geç satır, (2) ilk satırdan önceki tarih → `factory` kaydı, (3) tarihsiz ya da takvimde geçersiz tarih → bugün. Emsalin kenar davranışı kopyalanamaz: kopyalanırsa tek satırlık ("01.01.2027 Ltd") bir listede 2026 teklifi Ltd unvanıyla basılır ve bu spec'in var olma nedeni çözülmemiş kalır.
- **R6.** Kimlik satırları Ayarlar › Firma'dan eklenir, düzenlenir ve silinir; başlangıç tarihi, unvan ve şirket türü girilir.
- **R6/2.** Ekranda **"Mevcut unvanı ilk kimlik satırı olarak ekle"** düğmesi bulunur: bugünkü `evrakFirmaAdi` (yoksa `name`) değerini, kullanıcının gireceği bir başlangıç tarihiyle ilk satır olarak yazar. Bu olmadan mekanizma yarım kalır: liste geçmişi kapatmadıkça R5'in geri düşüşü devreye girer ve kullanıcı geçişte `evrakFirmaAdi`'yi güncellerse bütün eski belgeler yeni unvanla basılır.
- **R6/3.** Satır silmek `ConfirmDialog` ile onaylanır ve onay metni **hangi tarihten sonraki çıktıların** etkilendiğini yazar (0155'in geri alma onayları emsali). Silme, geçmiş belgelerin antetini sessizce değiştirir.
- **R6/4.** Liste **en yeni üstte** sıralanır (0097'nin maliyet geçmişi listesinin emsali); okuma sıralamayı kendisi yapar (AC-6).
- **R7.** Aynı başlangıç tarihinde iki satır bulunamaz; tarih takvimde geçerli olmalıdır. Geçerlilik ortak modül `src/lib/gecerlilik.js`'in `gecerliGunMu`'su ile sınanır (spec 0132 Karar 24 bu modülü tam bu iş için açtı); ikinci bir tarih doğrulayıcısı yazılmaz.
- **R8.** Ekran her zaman **bugün geçerli olan** kimliği ayrıca gösterir (unvan ve şirket türü), böylece kullanıcı hangi kimliğin yürürlükte olduğunu tek bakışta görür.
- **R8/2.** Liste doluyken ekran, `factory` kaydındaki "Evrak'ta Görünen Firma Adı"nın artık **ilk satırdan önceki** belgelerin unvanı olduğunu tek satırla yazar. Kullanıcının geçişteki ilk içgüdüsü o alanı yeni unvana çevirmek olacak; o anda liste yalnız geçiş satırını taşıyorsa bütün eski belgeler yeni unvanla basılır.
- **R9.** Geleceğe tarihli satır girilebilir: 2026'da "01.01.2027'den itibaren Ltd" satırı eklenir ve o tarih gelene kadar bugünkü kimlik yürürlükte kalır.
- **R9/2.** Geleceğe tarihli satır listede soluk **"yürürlüğe girmedi"** ibaresi taşır; R8'in bugünkü kimlik göstergesiyle birlikte okunur ve kullanıcı 2026'da Ltd satırını görüp unvanın değiştiğini sanmaz.
- **R10.** Yurt dışı faturasının firma adı bugünkü önceliğini korur: fatura unvanı varsa o, yoksa evrak unvanı, yoksa firma adı. Tarihli seçim bu zincirin **üstünde** çalışır, zinciri değiştirmez.
- **R10/2.** Zincir **okuma yolunun içinde çözülür**, çağıranda yazılmaz: kimlik satırı yürürlükteyken `evrakUnvani` satırın unvanıdır, `faturaUnvani` ise `factory.faturaFirmaAdi || satırın unvanı` olur (bugünkü öncelik korunur). Dönüş nesnesi üç unvanı **çözülmüş** verir.
- **R10/3.** Satır formunda **tek unvan alanı** bulunur ve altında ipucu yazar: yurt dışı faturası için ayrı unvan Firma Bilgileri'nde kalır. Yoksa kullanıcı fatura unvanını neden burada bulamadığını sorar.
- **R11.** Şirket türü hiçbir hesabı bu spec'te değiştirmez; yalnız saklanır ve okunur. Vergi hesabı spec 0167'nin işidir.
- **R11/2.** Bu kaynak taramasıyla sabitlenir: tür sabitleri yalnız `src/lib/firmaKimligi.js` ve Ayarlar ekranında geçer, başka hiçbir dosyada bulunmaz (0164 C7 emsali). "Hesabı etkilemez" iddiası ancak ad taramasıyla ölçülür.
- **R12.** Kimlik geçmişi girilmemiş bir kurulumda uygulamanın bütün çıktıları bu spec'ten önceki hâliyle birebir aynıdır.
- **R13.** Geçmiş kimlik satırı sonradan düzeltilebilir; düzeltme eski belgelerin bir sonraki basımına yansır (çıktı anlık türetilir, kayıtta saklanmaz).
- **R14.** `factory.name` **atıf anahtarıdır** ve bu iş onu tarihlemez. Bayiler ekranının fabrika düzenleme penceresindeki ad alanının yanına tek satır uyarı eklenir: unvan değişikliği kimlik satırından girilir, buradaki ad yalnız yazım hatası düzeltmek için değiştirilir. Ad alanı düzenlenebilir kalır.
- **R15.** Aya ya da yıla bağlı çıktılar okuma yoluna **dönemin son gününü** verir; dönüşüm tek yardımcıda durur (`donemSonuGunu`). Aylık rapor `rapor.ay` ("2027-01") taşıyor ve düz dize karşılaştırmasında `"2027-01-01" <= "2027-01"` **yanlıştır** (kısa önek küçüktür), yani Ocak 2027 raporu 2026 unvanıyla basılırdı. Rapor dönemin kapanışını anlattığı için son gün doğru temsildir.
- **R16.** Gider ve kasa raporu, sipariş belgesi ve fiyat listesi kimliği **çağıranda çözer** ve ortak `raporSunumu.belgeAcilis`'e çözülmüş firma nesnesini verir; `belgeAcilis` tarih almaz. `giderRaporu.js`'in sekiz alanlık firma projeksiyonu kimlik listesini taşımadığı için çözüm `giderKasaRaporu` içinde yapılır.
- **R17.** E-posta şablonlarının firma adı: eki belge olan beş şablon (teklif ve proforma, yurt dışı faturası, makina raporu, servis formu, üretim formu) **belgenin tarihindeki** unvanı kullanır, dışa aktarma e-postası **bugünkü** unvanı kullanır. Dışa aktarmanın eki bir kayıt listesidir, belge değildir (X5 ile tutarlı); ötekilerde metin ile ek aynı unvanı taşımalıdır.
- **R18.** `factory.prevNames` kaldırılır: Bayiler ekranındaki üretimi, `App.jsx`'in yükleme normalizasyonu ve bütün okumaları. Alanın `factory` tablosunda sütunu yok (INSERT'te geçmiyor), yani değer hiç kaydedilmiyor ve normalizasyon hiç çalışmıyor. Kalıcı olmadığı için kaldırmak hiçbir veriye dokunmaz.
- **R19.** Okuma yolu şirket türünün **vergi rejimi** eşlemesini de dışa verir: `vergiRejimi(tur)` → şahıs ya da kurum (Limited ve Anonim ikisi de kurum). Spec 0167 R3 "Ltd ile A.Ş. aynı oran tablosunu kullanır" diyor; eşleme orada yazılırsa C7'nin tek küme amacı yarım kalır ve dördüncü bir tür eklenince iki yer güncellenir.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Tek okuma yolu:** firmanın bir tarihteki kimliği yeni yaprak modül `src/lib/firmaKimligi.js`'in **`firmaKimligi(factory, tarih, yedek = "")`** fonksiyonundan okunur (`{ unvan, evrakUnvani, faturaUnvani, tur }`, üçü R10/2 ile çözülmüş). **Üçüncü parametre zorunludur çünkü yedekler site site farklıdır** (ölçüldü: "Altuntaş Makina", ASCII "Altuntas Makina", "ALTUNTAŞ MAKİNA SANAYİ", boş dize); `|| yedek` deseni fonksiyonun içinde kalır, yoksa `evrakFirmaAdi || name` deseni kalkar ama `|| "Altuntaş Makina"` deseni on beş yerde kalır ve tarama hiçbir şeyi korumaz. Kaynakta desenin ikinci bir kopyası yazılamaz; ölçülen on beş okuma bu fonksiyona çevrilir, C11'in iki gerekçeli istisnası dışında (kaynak taraması).
- **C2.** **Yeni tablo yok, `factory` tek kayıt kalır.** Geçmiş, `factory`nin bir JSON sütununda tutulur (dört nokta kuralı: `SCHEMA_SQL`, `ensureColumns`, `INSERT`, okuma). Boş liste `NULL` yazılır ve okumada gövdeye anahtar eklenmez. **Okuma `...rest` yayılımından ayıklanır ve yalnız dolu listede koşullu yayılır:** `factory` okuması `SELECT *` sonucunu yaydığı için yeni sütun gövdeye kendiliğinden `null` olarak girer ve AC-8 sessizce geçmez. Emsal `app_settings`'in `maliyetAyarlari` satırlarıdır; `factory`nin `bankalar` ve `haritaKonum` alanları her zaman anahtar yazdığı için orada emsal yoktur.
- **C3.** **Sıralama ve seçim ifadesi `getKdvRateForDate` ile aynıdır, kenar dalları farklıdır** (spec'siz emsal, `src/lib/utils.js`): satırlar başlangıca göre sıralanır, tarihe eşit ya da ondan küçük en geç satır seçilir; tarihler bu projenin konvansiyonuyla **düz dize** karşılaştırmasıyla işlenir (`"YYYY-MM-DD"`, `Date`'e çevrilmez). İki kenar dalı emsalden ayrılır ve R5/2'de yazılıdır: emsal hem tarihsiz çağrıda hem ilk dönemin öncesinde **ilk dönemi** döndürür, bu iş ikisinde de `factory` kaydına ya da bugüne düşer. Üç dal tek fonksiyonda durur, ikinci bir seçim kuralı yazılmaz.
- **C4.** **Göç yok.** Mevcut `factory.name` / `evrakFirmaAdi` / `faturaFirmaAdi` alanları yerinde kalır ve bugünkü anlamlarını sürdürür: geçmiş listesi boşken ya da tarih listenin öncesindeyken okunan değer onlardır.
- **C5.** Çıktı kurucuları **kimlik seçimi için** kullandıkları tarihi çağırandan ya da belgenin kendi kaydından alır; bu seçim için `today()` ya da yerel saat okunmaz. **Bugünkü kod bu kuralın mutlak hâlini sağlamıyor** (ölçüldü): `printTemplates.js` dört yerde yerel saat okuyor (`:383` servis formunun "Rapor Tarihi", `:479` garanti karşılaştırması, `:572` makina raporunun "Rapor Tarihi", `:1047` model yılı). Dördü gerekçeli istisnadır ve kaldırılmaları ayrı iştir; ikisi kullanıcıya "bu rapor bugün basıldı" demek için var.
- **C6.** Yeni eylem izni yok: kimlik geçmişi `factory` bölümünün parçasıdır ve bugünkü firma düzenleme yetkisiyle değişir.
- **C7.** Şirket türünün değerleri ve **vergi rejimi eşlemesi** (R19) tek sabit kümesinde tutulur, ekranlarda dize karşılaştırması yapılmaz (`sahis` / `ltd` / `as`).
- **C8.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C9.** **Atıf anahtarı ile unvan ayrı kavramlardır.** Kayıtlarda saklı firma adları (`services.islemFirma`, `partSales.satisFirma`, `customers.satisYapan` ve `prevOwners[].satisYapan`) `factory.name` ile karşılaştırılarak "bu bizim mi" sorusunu cevaplıyor (`isAltuntasServisi`, `fabrikaSatisiMi`, `kalipBorcTarafi` ve ölçülen otuz yedi çağrı yeri). Bu zincire dokunulmaz; unvan değişikliği `factory.name`'e yazılmaz. Bayiler ekranının fabrika düzenlemesi **ad değişince geçmiş kayıtların saklı adlarını yeniden yazıyor**; o mekanizma ile bu işin tarihli okuması aynı anda devreye girerse antette eski unvan, belge gövdesindeki "Satış Yapan" ve "İşlem Firma" yeni unvan görünür.
- **C10.** Ay ya da yıl taşıyan dönemin güne çevrimi **tek yardımcıdadır** (`donemSonuGunu`, R15) ve modül onu dışa verir; spec 0167 dönemin türünü okurken aynı yardımcıyı çağırır, kendi çevrimini yazmaz.
- **C11.** **İki okuma tek okuma yolunun dışındadır ve gerekçelidir.** `printTemplates.js:507` (`factory?.name`) ve `:538` (`factory?.name || factory?.evrakFirmaAdi`, sıra ters) bir antet değil **karşılaştırma etiketi** üretiyor: makina raporunun yedek parça satırında `ps.satisFirma` fabrikanın adına eşit değilse "Satış Yapan" satırı basılıyor. Bu karşılaştırmanın tarihi belgenin değil **satırın** tarihidir ve ikisi var olan `utils.fabrikaSatisiMi(ad, factory.name)` ile yapılır (eski varsayılanı da tanır). Antet kuralını buraya uygulamak unvan değişiminden sonra bütün eski satırlarda "Satış Yapan" doğurur. AC-25'in taraması bu iki satırı tam yoluyla istisna listesine alır.
- **C12.** Arayüz kanıtı zinciri tamamlanır: `SettingsCompany.jsx` `tasarim.jsx`'ten `KartBolum` kullanıyor ve `docs/evidence/kanit-eslemesi.json`'da kaydı var; yeni bölüm o kaydın ekranlarını değiştirir, kayıt `beklenen: "degisti"` ve onay satırıyla güncellenir (0164 emsali).

### KAPSAM DIŞI

- **X1.** İki mükellefin verisini ayırmak (şahıs ve Ltd kayıtlarının ayrı tutulması) — *neden:* kayıtlar aynı veritabanında kalır ve tarih sınırı (01.01.2027) pratikte yeterlidir; mükellef ayrımı büyük bir iştir ve analistin önerisi yapılmamasıdır.
- **X2.** Adres, telefon, vergi numarası, banka hesabı ve IBAN'ın tarihli geçmişi — *neden:* unvan belgenin hukuki kimliğidir, ötekiler iletişim ve ödeme bilgisidir; eski bir belgede güncel IBAN'ın basılması çoğu durumda daha doğrudur. Gerekirse ayrı iş.
- **X3.** Belgeye basılan unvanın kayıt anında dondurulması — *neden:* servis formu ve makina geçmişi raporu gibi çıktıların arkasında donmuş alan tutulacak bir belge kaydı yok; tek mekanizma (tarihli liste) yedi çıktının hepsini karşılıyor (Context'te ölçüldü).
- **X4.** Devir ve açılış bilançosu, devreden alacak ve borç ayrımı — *neden:* muhasebe alanı; uygulamada alacak satıştan türetiliyor ve tarih sınırıyla yürüyor.
- **X5.** Unvan değişikliğinin Excel dışa aktarmalarına yansıması — *neden:* dışa aktarma kayıt listesidir, belge değildir; firma adı orada başlık bilgisidir.
- **X6.** Geçmişteki unvan değişikliklerinin otomatik bulunması — *neden:* veride böyle bir iz yok; kullanıcı geçmişi elle girer.
- **X7.** Vergi dairesi ve vergi numarasının belgelere basılması — *neden:* bugün de basılmıyor (`factory`de alan yok); yeni alan eklemek ayrı iştir.
- **X8.** Üretim formu çıktısına firma anteti eklenmesi — *neden:* `uretimFormPrint.buildPrintHtml(form)` `factory` almıyor ve çıktıda firma adı **hiç yok**; antet eklemek bugüne kadar olmayan bir görünüm değişikliğidir ve AC-24'ün kıyasını kırar. Üretim formunun tek okuması e-posta şablonudur (R17).
- **X9.** Atıf anahtarının (`factory.name` ile saklı adların karşılaştırması) tarihli çözüme bağlanması — *neden:* otuz yedi çağrı yerini ve saklı ad kuralını değiştirmek bu işin boyunu aşar; C9 ile anahtar yerinde bırakılır ve geçişte değiştirilmemesi sürüm notuyla söylenir.
- **X10.** İki bilgisayarın eşzamanlı kimlik satırı eklemesinin birleştirilmesi — *neden:* `merge.js` firma bilgisini bütün nesne olarak taşıyor ("yalnız bu PC değiştirdiyse kazanır"), yani eşzamanlı iki eklemede biri kaybolur. Bilinen sınır; 0091 X8 ile aynı sınıf.

---

## Context

**Firma tek kayıttır ve tarihsizdir.** `electron/db.cjs:357`: `CREATE TABLE IF NOT EXISTS factory (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT, contact TEXT, phone TEXT, email TEXT, adres TEXT, country TEXT, city TEXT, ilce TEXT, note TEXT, bankaAdi TEXT, hesapAdi TEXT, swift TEXT, ibanTL TEXT, ibanEUR TEXT, ibanUSD TEXT, gtipNo TEXT, bankalar TEXT, evrakFirmaAdi TEXT, web TEXT, faturaFirmaAdi TEXT, haritaKonum TEXT)`. Yirmi iki alanın hiçbiri tarih taşımıyor ve **şirket türü alanı yok**. `app_settings` de aynı biçimde tek satır.

**Unvan on beş yerde okunuyor, desen her yerde aynı değil** (2026-12-03 QA turu ölçümü; spec'in ilk "on yedi okuma" ve "desen her yerde aynı" iddiaları düzeltildi). `evrakFirmaAdi` adı `src` altında **yirmi dört** yerde geçiyor; desen ailesine giren **on beş** okuma var ve bunların yalnız **yedisi** basılı belge antetidir. **Sekiz dosya** (`giderRaporu.js` de okur): `printTemplates.js`, `raporSunumu.js`, `giderRaporu.js`, `Documents.jsx`, `CustomerDetailModal.jsx`, `UretimFormu.jsx`, `SettingsExport.jsx`, `SettingsCompany.jsx`. **İki okuma desenden ayrılıyor:** `printTemplates.js:507` yalnız `factory?.name` okur, `:538` sırayı ters çevirir (`factory?.name || factory?.evrakFirmaAdi`); ikisi antet değil karşılaştırma etiketi üretir (C11). Bir okuma da `??` ile form ilk durumudur (`SettingsCompany.jsx:49`). Yurt dışı faturasında zincir bir basamak uzundur (`printTemplates.js:1458`): `f.faturaFirmaAdi || f.evrakFirmaAdi || f.name`. Yedekler dosyadan dosyaya değişiyor ("Altuntaş Makina", ASCII "Altuntas Makina", "ALTUNTAŞ MAKİNA SANAYİ", `""`); tek okuma yoluna çevirirken bu yedekler korunur (R12, C1'in üçüncü parametresi).

**Altı okuma e-posta şablonudur, antet değil:** `Documents.jsx:772` ve `:793`, `CustomerDetailModal.jsx:922` ve `:937`, `SettingsExport.jsx:198`, `UretimFormu.jsx:179`. Beşinin eki bir belgedir, altıncısı dışa aktarma dosyasıdır (R17).

**Yedi çıktı kurucusu var** (`printTemplates.js`): `buildPrintHtml` (teklif ve proforma), `buildFaturaHtml`, `buildServiceFormHtml`, `buildMachineReportHtml`, `buildSandikEtiketiHtml`, `buildKargoEtiketiHtml`, `buildAylikRaporHtml`; ayrıca `raporSunumu.js` (gider ve kasa raporu, sipariş belgesi, fiyat listesi) ve `UretimFormu.jsx`'in kendi çıktısı.

**Her çıktının tarihi nereden gelir, ölçüldü:**

| Çıktı | Tarih kaynağı | Geçmişe dönük basılır mı |
|---|---|---|
| Teklif, proforma | `teklifler.tarih` | **Evet**, sık |
| Yurt dışı faturası | `faturalar.tarih` | **Evet** |
| Servis formu | servis kaydının tarihi | **Evet** |
| Makina geçmişi raporu | makinanın satış tarihi | **Evet** |
| Üretim formu | formun kendi tarihi (yalnız **e-posta şablonu**; çıktıda firma adı yok, X8) | Evet |
| Sandık etiketi, kargo etiketi | basıldığı an | Hayır, anlık |
| Aylık faaliyet raporu, gider ve kasa raporu | raporun ayı | Evet |
| Sipariş belgesi, fiyat listesi | basıldığı an | Hayır, anlık |

Anlık çıktılar bugünün kimliğini kullanır; bu R4'ün kendiliğinden sonucudur, ayrı kural gerekmez.

**Tarihli değer seçiminin hazır emsali var.** `utils.getKdvRateForDate(dateStr, kdvRates)` (`utils.js:341`): `[{ from, rate }]` listesini `from`'a göre sıralar, tarihe eşit ya da ondan küçük en geç dönemi seçer, liste boşsa varsayılana düşer. Ayar ekranı `SettingsKdv.jsx` kullanıcıya dönem ekletiyor. Aynı veri şekli ve aynı **sıralama ve seçim ifadesi** bu iş için de doğrudur (C3); farkı, satırın bir sayı değil bir nesne (`{ from, unvan, tur }`) taşıması. **İki kenar dalı kopyalanamaz:** emsal `let applicable = sorted[0]` ile başlıyor, yani tarih ilk dönemin öncesindeyse ya da boşsa varsayılana değil **ilk döneme** düşüyor. Unvanda bu yanlış: tek satırlık bir listede ("01.01.2027 Ltd") 2026 teklifi Ltd basılır. R5/2 üç dalı ayrı yazıyor.

**Spec 0167 aynı listeyi okuyacak.** Kâr ve Vergi ekranı dönemin vergi rejimini (şahıs ya da kurum) bu listeden türetecek ve kapanan dönemde kullandığı türü kendi içine donduracak. Bu yüzden tür alanı bu spec'te doğar, 0167'de değil: iki spec aynı veriyi iki kez tanımlamasın.

**Yarım bir ad geçmişi zaten var ve ölü.** `factory.prevNames` dizisi `SimpleDealers.jsx:222`'de yazılıyor ve `App.jsx:1157`'de yüklemede **bütün referansları güncel adla eşitlemek** için okunuyor, ama `factory` tablosunda `prevNames` sütunu yok (INSERT'te geçmiyor, okuma `SELECT *` ile geliyor), yani değer hiç kaydedilmiyor ve normalizasyon hiç çalışmıyor. Dört nokta kuralının ihlali; R18 alanı kaldırıyor.

**Fabrika adı Bayiler ekranından değiştirilebiliyor ve geçmişi yeniden yazıyor.** `SimpleDealers.jsx:209` fabrikayı bayi gibi düzenletiyor, `:224` `factory.name`'i değiştiriyor ve ad değişmişse geçmiş kayıtların saklı adlarını yeniden yazıyor (`customers.satisYapan`, `prevOwners[].satisYapan`, `services.islemFirma`); bildirim "geçmiş kayıtlarda da değiştirildi" diyor. Uygulamanın bugünkü cevabı "geçmişi öne taşı", bu işin cevabı "geçmişi koru, tarihe göre çöz". İkisi aynı gün devreye girerse belge kendi içinde çelişir (C9, R14).

**Saklı firma adı bir atıf anahtarıdır.** `utils.js`'in `isAltuntasServisi` (`:667`), `fabrikaSatisiMi` (`:763`) ve `kalipBorcTarafi` (`:767`) kuralları kaydın saklı adını **bugünkü** `factory.name` ile (ve ayrıca sabit eski varsayılan "Altuntaş Makina" ile) karşılaştırıyor; `factory?.name` deseni kaynakta otuz yedi yerde geçiyor. Kayıtlar satış anındaki adı saklıyor (`satisFirma: factoryName`). Ad geçişte değiştirilirse ciro, borç atfı ve "Satış Yapan" kırılımları kayar (C9, X9).

**Aya bağlı çıktılar gün taşımıyor.** `buildAylikRaporHtml(rapor, factory)`'ın elinde `rapor.ay` ("2027-01"), `ayEtiketi` ve `donem` var; `giderKasaRaporu` da `ay` ile çalışıyor. Düz dize karşılaştırmasında `"2027-01-01" <= "2027-01"` yanlıştır, yani Ocak 2027 raporu 2026 unvanıyla basılır. Spec 0167 dönemi yıl olarak okuyor, aynı tuzak (R15, C10).

**Etiket kurucuları `factory` almıyor.** `buildSandikEtiketiHtml(gonderen, alici, …)` ve `buildKargoEtiketiHtml(gonderen, alici, …)` hazır bir gönderen nesnesi alıyor; nesneyi `printTemplates.js:721` `etiketGonderen` ve `CustomerDetailModal.jsx:866` kuruyor. AC-15 bu yüzden kendiliğinden sağlanır, kurucuya tarih geçmek gerekmez.

**Donma deseni uygulamada tanıdık.** Spec 0136 parti kapanışında maliyeti donduruyor, 0153 gider kaleminin döviz kurunu donduruyor, 0097 parça maliyetini tarihli okuyor. Bu iş üçüncüsüne benziyor: değer kayıtta donmaz, okuma anında tarihe göre çözülür (C4, X3).

**Kullanıcının elindeki takvim:** Ltd geçişi 01.01.2027. Yani bu işin 2026 Aralık içinde bitmesi gerekiyor; geçişten sonra yapılırsa aradaki süre boyunca basılan eski belgeler yanlış unvanla çıkar ve bunların hangileri olduğu izlenemez.

### QA turunda ölçülenler (2026-12-03)

Bütün ölçümler `dc2eb7be` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Spec'in satır atıfları | `db.cjs:357` yirmi iki alanlı tek `factory` kaydı ve şirket türü alanı yok, `utils.js:341` `getKdvRateForDate`, `printTemplates.js:1458` fatura zinciri: üçü de doğru |
| B | Yedi çıktı kurucusu | `printTemplates.js`'te yedi kurucu var; `raporSunumu.belgeAcilis` ayrıca dört belgenin ortak kabıdır |
| C | Okuma sayımı | `evrakFirmaAdi` `src` altında 24 geçiş, desen ailesi 15 okuma, basılı antet yalnız 7 (spec'in "on yedi" rakamı yanlıştı) |
| D | Ayrık desenler | `printTemplates.js:507` yalnız `factory?.name`, `:538` ters sıra; ikisi antet değil karşılaştırma etiketi (C11) |
| E | Yedekler | Dört farklı: "Altuntaş Makina", ASCII "Altuntas Makina", "ALTUNTAŞ MAKİNA SANAYİ", boş dize |
| F | E-posta şablonları | Altı okuma antet değil şablon alanı (Ö6, R17) |
| G | Yerel saat | `printTemplates.js` dört yerde okuyor (`:383`, `:479`, `:572`, `:1047`): C5 ile AC-26'nın mutlak hâli bugünkü kodla çelişiyordu |
| H | Emsalin kenar dalları | `getKdvRateForDate` hem tarihsiz çağrıda hem ilk dönemin öncesinde **ilk dönemi** döndürüyor; AC-4 ile AC-5 bunun tersini istiyor (R5/2) |
| I | Aya bağlı çıktılar | `rapor.ay` = "2027-01"; `"2027-01-01" <= "2027-01"` yanlış, Ocak 2027 raporu bir ay kayıyor (R15) |
| J | Üretim formu çıktısı | `uretimFormPrint.buildPrintHtml(form)` `factory` almıyor, çıktıda firma adı hiç yok (X8) |
| K | Etiket kurucuları | `buildSandikEtiketiHtml` ve `buildKargoEtiketiHtml` hazır gönderen nesnesi alıyor, `factory` almıyor: AC-15 kendiliğinden sağlanıyor |
| L | Gider raporu projeksiyonu | `giderRaporu.js:312` sekiz alanlık `firma` nesnesi kuruyor, kimlik listesi `belgeAcilis`'e ulaşmıyor (R16) |
| M | `belgeAcilis` | Dört belge çağırıyor: gider ve kasa raporu, sipariş belgesi, fiyat listesi, aylık faaliyet raporu |
| N | `factory` okuması | `db.cjs:1783` `const { id, ...rest }`: yeni sütun gövdeye `null` olarak girer, AC-8 kendiliğinden geçmez (C2) |
| O | `prevNames` | `SimpleDealers.jsx:222` yazıyor, `App.jsx:1157` okuyor, `factory` tablosunda sütunu YOK: hiç kaydedilmiyor, normalizasyon hiç çalışmıyor (R18) |
| P | Bayiler'in fabrika düzenlemesi | `SimpleDealers.jsx:209`/`:224` adı değiştiriyor ve geçmiş kayıtların saklı adlarını yeniden yazıyor (C9, R14) |
| Q | Atıf anahtarı | `isAltuntasServisi` (`utils.js:667`), `fabrikaSatisiMi` (`:763`), `kalipBorcTarafi` (`:767`) saklı adı bugünkü `factory.name` ile karşılaştırıyor; desen kaynakta 37 yerde |
| R | Sunucu (C6) | `factory` → `settings` grubu, `BOLUM_SEKMELERI.factory = ["settings"]`: yeni izin gerekmiyor, iddia doğru |
| S | Birleştirme | `merge.js:277` firma bilgisini bütün nesne olarak taşıyor: eşzamanlı iki eklemede biri kaybolur (X10) |
| T | Kayıt yolu | `SettingsCompany.save` `setFactory(prev => ({ ...prev, … }))` ve Bayiler'in formu `{ ...factory }` yayıyor: liste güncellenmemiş istemcide de düşmez, yalnız görünmez (sürüm notu) |
| U | Kanıt zinciri | `SettingsCompany.jsx` `tasarim.jsx`'ten `KartBolum` alıyor ve `kanit-eslemesi.json`'da kaydı var (C12) |
| V | Tarih doğrulayıcısı | Ortak `src/lib/gecerlilik.js` `gecerliGunMu` ile yerinde (spec 0132 Karar 24): ikinci doğrulayıcı gerekmiyor (R7) |
| W | Spec 0167'nin ihtiyacı | R2 ve R3: üç tür iki rejime düşüyor (Ltd ile A.Ş. aynı tablo), dönem yıl olarak okunuyor: R19 ve C10 bunu karşılıyor |

### QA turunda verilen kararlar (2026-12-03)

**Bloklayıcı**

1. **Seçim kuralı üç dalda ayrı yazıldı; emsalin kenar davranışı kopyalanmıyor** (R4, R5, R5/2, C3) — *neden:* emsal tarihsiz çağrıda ve ilk dönemin öncesinde ilk dönemi döndürüyor; kopyalanırsa tek satırlık listede 2026 teklifi yeni unvanla basılır ve spec'in var olma nedeni çözülmez.
2. **Ekran mevcut unvanı ilk kimlik satırı olarak ekleyebilir ve `factory` alanının artık geçmişin unvanı olduğunu yazar** (R6/2, R8/2) — *neden:* mekanizma ancak liste geçmişi kapatınca çalışır; kullanıcı geçişte "Evrak'ta Görünen Firma Adı"nı yeni unvana çevirirse bütün eski belgeler yine yanlış basar.
3. **`factory.name` atıf anahtarı olarak tanımlandı, geçişte değiştirilmez ve Bayiler penceresine uyarı eklenir** (R14, C9, X9) — *neden:* o ekran adı değiştirip geçmiş kayıtların saklı adlarını yeniden yazıyor; iki mekanizma aynı anda çalışırsa antet ile belge gövdesi farklı unvan taşır ve borç atfı kayar.
4. **Aya ve yıla bağlı çıktılar dönemin son gününü verir, çevrim tek yardımcıda durur** (R15, C10) — *neden:* `"2027-01-01" <= "2027-01"` yanlış olduğu için Ocak 2027 raporu 2026 unvanıyla basılırdı; çevrim iki spec'te iki kez yazılırsa ikinci kopya kayar.
5. **AC-14 e-posta şablonuna daraltıldı, üretim formu çıktısına antet eklenmesi kapsam dışı** (R17, X8, AC-14) — *neden:* bugünkü çıktıda firma adı hiç yok; antet eklemek görünüm değişikliğidir ve AC-24'ün kıyasını kırar.

**Önemli**

6. **AC-26 ile C5 "kimlik seçimi için saat okunmaz" diye daraltıldı, dört mevcut okuma gerekçeli istisna** (C5, AC-26) — *neden:* tarama bugünkü hâliyle hiç geçmez; iki okuma kullanıcıya raporun bugün basıldığını söylemek için var.
7. **Okuma yolunun imzasına yedek parametresi eklendi** (C1) — *neden:* dört farklı yedek ölçüldü; yedek çağıranda bırakılırsa `|| "Altuntaş Makina"` deseni on beş yerde kalır ve tarama hiçbir şeyi korumaz.
8. **Fatura zinciri okuma yolunun içinde çözülür, dönüş nesnesi üç unvanı çözülmüş verir** (R10/2, C1) — *neden:* zincir çağıranda kalırsa on beş yerde tekrarlanır ve tek okuma yolunun amacı boşa çıkar.
9. **`printTemplates.js:507` ile `:538` okuma yolunun dışında kalır ve `fabrikaSatisiMi` ile çözülür** (C11, AC-25) — *neden:* ikisi antet değil karşılaştırma etiketi; antet kuralı uygulanırsa unvan değişiminden sonra bütün eski satırlarda "Satış Yapan" doğar.
10. **Rapor kabının kimliği çağıranda çözülür, `belgeAcilis` tarih almaz** (R16) — *neden:* `belgeAcilis` dört belgenin ortak kabı ve `giderRaporu`'nun daraltılmış projeksiyonu listeyi taşımıyor; çözülmüş nesne tek biçimli kalır.
11. **E-posta şablonlarının tarihi yazıldı: beşi belgenin tarihi, dışa aktarma bugün** (R17) — *neden:* dışa aktarmanın eki kayıt listesidir (X5 ile tutarlı), ötekilerde metin ile ek çelişmemelidir.
12. **Ölçüm rakamları düzeltildi ve hiçbir kritere bağlanmadı** (Context, ölçüm C ve D) — *neden:* yanlış rakam geliştiriciyi var olmayan iki okumayı aramaya gönderir ve "hepsi aynı desen" varsayımı C11'in tuzağını gizler.
13. **`factory` okuması `rest`'ten ayıklanır ve yalnız dolu listede yayılır** (C2, AC-43) — *neden:* `SELECT *` yolu gövdeye `null` koyar; null ile yokluk farkı sunucu karşılaştırmasında anlamlı (0091'in dersi).
14. **`prevNames` kaldırılır** (R18, X9) — *neden:* kalıcı değil, yükleme normalizasyonu hiç çalışmıyor ve yeni listeyle zıt yönde çalışan ikinci bir kural olarak durur; kaldırmak hiçbir veriye dokunmaz.
15. **Vergi rejimi eşlemesi okuma yolundan dışa verilir** (R19, C7) — *neden:* 0167'de yazılırsa tek sabit kümesi amacı yarım kalır ve dördüncü bir tür eklenince iki yer güncellenir.

**Küçük**

16. **Şirket türü zorunlu** (R2) — *neden:* 0167 rejimi buradan okuyacak, boş tür sessizce şahıs sayılırsa yanlış vergi çıkar.
17. **Unvan kırpılır, boş reddedilir** (R1/2) — *neden:* boş unvan anteti bütünüyle boşaltır.
18. **Unvan en çok 120 karakter** (R1/3) — *neden:* antet tek satırdır; 0164'ün belge numarası sınırı emsali.
19. **Satır silme onaylıdır ve etkilenen tarihi yazar** (R6/3) — *neden:* silme geçmiş belgelerin antetini sessizce değiştirir.
20. **Geleceğe tarihli satırda "yürürlüğe girmedi" ibaresi** (R9/2) — *neden:* kullanıcı 2026'da Ltd satırını görüp unvanın değiştiğini sanmasın.
21. **Liste en yeni üstte** (R6/4) — *neden:* 0097'nin maliyet geçmişi listesinin emsali.
22. **Satır formunda tek unvan alanı ve ipucu** (R10/3) — *neden:* fatura unvanının neden burada olmadığı ekranda yazılı olsun.
23. **Eşzamanlı satır eklemesi bilinen sınır** (X10) — *neden:* firma bilgisi bütün nesne olarak birleşiyor; ayrı bir birleştirme kuralı bu işin boyunu aşar.
24. **Kanıt eşlemesi kaydı DoD'ye eklendi** (C12, Definition of Done) — *neden:* kayıt güncellenmezse `tasarim-kaynak` testi kırılır, piksel raporu tek başına yetmez.
25. **Etkilenen alanlar genişletildi** (başlık tablosu) — *neden:* `giderRaporu.js`, `SimpleDealers.jsx` ve `App.jsx` listede yoktu, geliştirici onları aramaz.
26. **Context'in iki ölçümü düzeltildi: üretim formu satırı ve dosya sayısı** (Context) — *neden:* tablo geliştiricinin iş listesi; yanlış satır var olmayan bir anteti aramaya gönderir.
27. **Tarih biçimi ve doğrulayıcı yazıldı** (C3, R7) — *neden:* düz dize karşılaştırması bu projenin konvansiyonu ve `gecerlilik.js` tam bu iş için açıldı.
28. **AC-28'in taraması tanımlandı** (R11/2, AC-53) — *neden:* "hesabı etkilemez" iddiası ancak ad taramasıyla sabitlenir.
29. **Sürüm notuna "önce sunucu bilgisayarı" maddesi eklendi** (Definition of Done) — *neden:* güncellenmemiş istemcide liste düşmez ama görünmez, kullanıcı farkında olmadan eski yoldan belge basar.

### QA turu karar kaydı (2026-12-03)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Seçim kuralı üç dalda ayrı | R4, R5, R5/2, C3, AC-4, AC-5, AC-29 |
| 2 | Bloklayıcı | Mevcut unvanı ilk satır olarak ekle | R6/2, R8/2, AC-30, AC-31 |
| 3 | Bloklayıcı | `factory.name` atıf anahtarı, geçişte değişmez | R14, C9, X9, AC-32, AC-33 |
| 4 | Bloklayıcı | Dönemin son günü, tek çevrim yardımcısı | R15, C10, AC-34, AC-35 |
| 5 | Bloklayıcı | AC-14 şablona daraldı, antet kapsam dışı | R17, X8, AC-14, AC-36 |
| 6 | Önemli | Saat okuma kuralı daraltıldı | C5, AC-26, AC-37 |
| 7 | Önemli | Okuma yoluna yedek parametresi | C1, AC-38 |
| 8 | Önemli | Fatura zinciri okuma yolunda çözülür | R10/2, C1, AC-39 |
| 9 | Önemli | İki karşılaştırma okuması istisna | C11, AC-25, AC-40 |
| 10 | Önemli | Rapor kabı çözülmüş nesneyle | R16, AC-41 |
| 11 | Önemli | E-posta şablonlarının tarihi | R17, AC-42 |
| 12 | Önemli | Ölçüm rakamları düzeltildi | Context (ölçüm C, D) |
| 13 | Önemli | `factory` okuması ayıklanır | C2, AC-8, AC-43 |
| 14 | Önemli | `prevNames` kaldırılır | R18, X9, AC-44 |
| 15 | Önemli | `vergiRejimi` dışa verilir | R19, C7, AC-45 |
| 16 | Küçük | Şirket türü zorunlu | R2, AC-46 |
| 17 | Küçük | Unvan kırpılır, boş reddedilir | R1/2, AC-47 |
| 18 | Küçük | Unvan 120 karakter | R1/3, AC-47 |
| 19 | Küçük | Silme onayı tarihi yazar | R6/3, AC-48 |
| 20 | Küçük | "Yürürlüğe girmedi" ibaresi | R9/2, AC-49 |
| 21 | Küçük | Liste en yeni üstte | R6/4, AC-50 |
| 22 | Küçük | Formda tek unvan alanı | R10/3, AC-51 |
| 23 | Küçük | Eşzamanlı ekleme bilinen sınır | X10 |
| 24 | Küçük | Kanıt eşlemesi kaydı | C12, Definition of Done |
| 25 | Küçük | Etkilenen alanlar genişledi | Başlık tablosu |
| 26 | Küçük | Context'in iki ölçümü düzeltildi | Context |
| 27 | Küçük | Tarih biçimi ve doğrulayıcı | C3, R7, AC-52 |
| 28 | Küçük | Tür taraması tanımlandı | R11/2, AC-53 |
| 29 | Küçük | Sürüm notuna sunucu maddesi | Definition of Done |

### Plan turunda verilen kararlar (2026-12-03)

Takım Yöneticisi planın bütün önerilerini kabul etti.

30. **Okuma yolunun dördüncü parametresi `bugun`** (R4, C1, C5, AC-37) — `firmaKimligi(factory, tarih, yedek, bugun = yerelBugun())`. *neden:* üçüncü dal "bugünün kimliği"ni istiyor ama etiket, sipariş ve dışa aktarma gibi anlık çıktıların elinde tarih yok; saatin tek okuması okuma yolunun varsayılanında durur, kurucular saat okumaz, testler `bugun`'ü açıkça verir.
31. **`printTemplates.js:538` dokunulmaz, yalnız `:507` `fabrikaSatisiMi`'ye çevrilir** (C11, AC-40) — *neden:* `:538` bir karşılaştırma değil, doğrudan satışın kaynak sütununa basılan addır ve `factory.name` geçişte değişmediği için (C9) doğru kalır; gerekçeli istisna listesinde durur. `:507`'nin çevrimi, saklı adı eski varsayılan "Altuntaş Makina" olup `factory.name`'i farklı olan satırda "Satış Yapan" ibaresini kaldırır (düzeltme; kıyas verisinde ad varsayılan).
32. **`firmaBlok` ve `belgeAcilis` çözülmüş `unvan` anahtarını okur** (C1, R16, AC-25, AC-41) — *neden:* ikisi de desenin birer kopyasıydı (ölçümde sayılmamıştı); kurucular kimliği çözüp `{ ...factory, unvan }` verir, kaçış bugünkü yoldan yapılır.
33. **Yükleme yolu `kimlikGecmisi`'ni açıkça alır** (C2, AC-43) — *neden:* `App.jsx` firmayı `{ ...f, ...data.factory }` ile yayıyor; başka bilgisayarın boşalttığı liste gövdede anahtarsız gelir ve bu bilgisayar eski listeyi bellekte tutup geri yazardı (0091'in dersi). Boş liste `undefined` yazılır.
34. **AC-35'in taraması kimlik seçimine daraltıldı** (C10, AC-35) — *neden:* `aylikRapor.js` ve `giderRaporu.js` dönem etiketi için kendi ay sonu hesaplarını zaten yapıyor; tarama `donemSonuGunu`'nun tek tanımını ve ay ya da yıl taşıyan her `firmaKimligi(` çağrısının bu yardımcıdan geçtiğini ölçer, etiket hesaplarına dokunmaz.
35. **"Mevcut unvanı ilk kimlik satırı olarak ekle" düğmesi, listede firma kaydının evrak unvanını taşıyan satır yokken görünür** (R6/2, AC-30) — *neden:* kullanıcı önce geçiş satırını girerse düğme yine çıkar; düğme formu unvanla doldurur, tarih ve tür boş gelir (R2: varsayılan tür yok).
36. **AC-53 taraması tür dizelerini ve görünen adları arar; `"as"` için bugünkü sayı ölçülüp gerekçeli istisna yazılır** (R11/2) — *neden:* iki harfli dize yanlış eşleşme üretebilir.
37. **Kimlik satırının alanları `{ from, unvan, tur }`, firma alanı `kimlikGecmisi`** (C2, C3) — *neden:* emsal `getKdvRateForDate` ve Context'teki satır biçimiyle aynı ad.
38. **Kimlik listesi Firma Bilgileri'nin "Kaydet"inden bağımsız, anında yazılır** (R6) — *neden:* bugünkü form kaydı listeye dokunmuyor; iki yol birbirini ezmez.
39. **Yurt dışı faturası e-postası `evrakUnvani`'yi ASCII yedekle kullanır** (R12, R17) — *neden:* bugün evrak unvanını okuyor, fatura unvanını değil; davranış birebir korunur.
40. **Kıyas altını sabit sistem saatiyle üretilir** (AC-24) — *neden:* dört kurucu saat okuyor; sabitlenmezse altın günden güne kırılır (0127 dersi).

---

## Acceptance Criteria

**Veri ve okuma**

- **AC-1.** Firma kaydı, başlangıç tarihi + unvan + şirket türü taşıyan satırlardan oluşan bir kimlik geçmişi tutabilir.
- **AC-2.** Bir tarih verildiğinde o tarihte geçerli olan kimlik döner: başlangıcı o tarihe eşit ya da ondan küçük en geç satır.
- **AC-3.** Liste boşken herhangi bir tarih için bugünkü firma kaydının unvanı döner.
- **AC-4.** Tarih listenin ilk satırının başlangıcından önceyse bugünkü firma kaydının unvanı döner (emsal `getKdvRateForDate`'ten bilinçli sapma: o ilk dönemi döndürür).
- **AC-5.** Tarih boş ya da takvimde geçersizse bugünün kimliği döner (emsal yine ilk dönemi döndürür).
- **AC-6.** Satırlar kayıtta sıralı değilse de doğru satır seçilir (seçim sıralamayı kendi yapar).
- **AC-7.** Şirket türü üç değerden birini alır ve kayıtta saklanır.
- **AC-8.** Kimlik geçmişi boşken kayıt gövdesine bu alan hiç yazılmaz.

**Çıktılar**

- **AC-9.** Tarihi 2026 olan bir teklif, kimlik geçmişinde 01.01.2027'den itibaren yeni unvan tanımlıyken bile **2026 unvanıyla** basılır.
- **AC-10.** Aynı teklif, 2027 tarihli yeni bir teklifle birlikte basıldığında her biri kendi tarihinin unvanını taşır.
- **AC-11.** Yurt dışı faturası kendi tarihindeki kimliği kullanır ve fatura unvanı önceliği korunur.
- **AC-12.** Servis formu servisin tarihindeki unvanı basar.
- **AC-13.** Makina geçmişi raporu makinanın satış tarihindeki unvanı basar.
- **AC-14.** Üretim formunun **e-posta şablonu** formun kendi tarihindeki unvanı kullanır; çıktıya firma anteti eklenmez (X8).
- **AC-15.** Sandık ve kargo etiketi bugünkü unvanı basar.
- **AC-16.** Aylık faaliyet raporu ile gider ve kasa raporu, raporun ayındaki unvanı basar.
- **AC-17.** Tarihi bulunamayan bir çıktı yine basılır ve bugünkü unvanı taşır.

**Ayar ekranı**

- **AC-18.** Ayarlar › Firma'da kimlik satırı eklenir, düzenlenir ve silinir.
- **AC-19.** Ekran bugün geçerli olan unvanı ve şirket türünü ayrıca gösterir.
- **AC-20.** Aynı başlangıç tarihinde ikinci bir satır eklenemez; neden kullanıcıya yazılır.
- **AC-21.** Takvimde geçersiz tarih reddedilir.
- **AC-22.** Geleceğe tarihli satır kabul edilir ve o tarih gelene kadar bugünkü kimlik yürürlükte kalır.
- **AC-23.** Satır silinince o tarihten sonraki çıktılar bir önceki satırın (ya da liste boşalırsa firma kaydının) unvanına döner.

**Geriye dönük uyumluluk ve koruma**

- **AC-24.** Kimlik geçmişi girilmemiş bir veride yedi çıktının hepsi bu spec'ten önceki kodla birebir aynıdır (kıyas testi).
- **AC-25.** Kaynakta `evrakFirmaAdi || name` deseni yalnız tek okuma yolunun içinde geçer (tarama).
- **AC-26.** Çıktı kurucuları **kimlik seçimi için** yerel saat okumaz; bugünkü dört okuma (`printTemplates.js:383`, `:479`, `:572`, `:1047`) gerekçeli istisna listesinde adıyla durur (tarama).
- **AC-27.** Bu spec yeni eylem izni, yeni veri bölümü ve yeni sunucu kuralı eklemez (tarama).
- **AC-28.** Şirket türü bu spec'te hiçbir hesabı etkilemez: tür girilmiş ve girilmemiş veride bütün para ve adet çıktıları aynıdır.

**QA turu kriterleri (2026-12-03)**

- **AC-29.** Seçimin üç dalı ayrı ayrı sınanır: eşit ya da küçük en geç satır; ilk satırdan önceki tarih `factory` kaydını verir; tarihsiz ve takvimde geçersiz tarih bugünü verir. Üçü tek fonksiyonun dallarıdır.
- **AC-30.** "Mevcut unvanı ilk kimlik satırı olarak ekle" düğmesi, bugünkü evrak unvanını kullanıcının girdiği başlangıç tarihiyle ilk satır olarak yazar.
- **AC-31.** Liste doluyken ekran, "Evrak'ta Görünen Firma Adı"nın ilk satırdan önceki belgelerin unvanı olduğunu yazar.
- **AC-32.** `factory.name` değişmeden kimlik satırı eklendiğinde ciro, borç atfı ve "Satış Yapan" kırılımları birebir aynı kalır.
- **AC-33.** Bayiler ekranının fabrika düzenleme penceresinde ad alanının yanında, unvan değişikliğinin kimlik satırından girildiğini söyleyen uyarı görünür.
- **AC-34.** Ocak 2027 aylık raporu ile gider ve kasa raporu, 01.01.2027'den itibaren geçerli kimlikle basılır (dönemin son günü).
- **AC-35.** Ay ve yıl taşıyan dönemin güne çevrimi tek yardımcıdan gelir; ikinci bir çevrim kaynakta yoktur (tarama).
- **AC-36.** Üretim formu çıktısı bu spec'ten önceki kodla birebir aynıdır; firma adı basılmaz.
- **AC-37.** Kimlik seçimi hiçbir kurucuda yerel saatten türemez; dört mevcut okuma istisna listesindedir.
- **AC-38.** Dört farklı yedek korunur: boş dizeli iki okuma boş döner, ASCII yedekli İngilizce fatura e-postası ASCII değeri, teklif ve proforma kendi büyük harfli yedeğini, ötekiler "Altuntaş Makina"yı döndürür.
- **AC-39.** Kimlik satırı yürürlükteyken de fatura unvanı önceliği korunur: `faturaFirmaAdi` doluysa o basılır, boşsa satırın unvanı.
- **AC-40.** Makina raporunun yedek parça satırında "Satış Yapan" yalnız gerçekten fabrika dışı satışta basılır; unvan değişikliği eski satırlarda bu ibareyi doğurmaz.
- **AC-41.** Gider ve kasa raporu, sipariş belgesi ve fiyat listesi kimliği çağıranda çözer; `raporSunumu.belgeAcilis` tarih parametresi almaz (tarama).
- **AC-42.** Eki belge olan beş e-posta şablonu belgenin tarihindeki unvanı, dışa aktarma e-postası bugünkü unvanı kullanır.
- **AC-43.** Kimlik geçmişi boşken `factory` okuması gövdeye bu anahtarı hiç yazmaz (`null` da değil, roundtrip).
- **AC-44.** `prevNames` adı kaynakta hiç geçmez ve yükleme yolu saklı adları yeniden yazmaz (tarama).
- **AC-45.** `vergiRejimi` üç türü iki rejime eşler: Şahıs işletmesi şahıs, Limited ve Anonim kurum.
- **AC-46.** Şirket türü seçilmemiş satır reddedilir ve varsayılan tür atanmaz.
- **AC-47.** Unvanın baştaki ve sondaki boşlukları kırpılır; boş unvan ve 120 karakteri aşan unvan reddedilir, nedeni yazılır.
- **AC-48.** Satır silme onay sorar ve onay metni hangi tarihten sonraki çıktıların etkilendiğini yazar.
- **AC-49.** Başlangıcı bugünden sonra olan satır listede "yürürlüğe girmedi" ibaresi taşır.
- **AC-50.** Liste en yeni satır üstte sıralanır; kayıttaki sıra ne olursa olsun okuma doğru satırı seçer.
- **AC-51.** Satır formunda tek unvan alanı vardır ve yurt dışı fatura unvanının Firma Bilgileri'nde kaldığını söyleyen ipucu görünür.
- **AC-52.** Takvimde olmayan tarih ortak `gecerliGunMu` ile reddedilir; kaynakta ikinci bir tarih doğrulayıcısı yoktur (tarama).
- **AC-53.** Şirket türünün sabit değerleri yalnız okuma yolu modülünde ve Ayarlar ekranında geçer (tarama).

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Tek okuma yolu kuruldu ve ölçülen on beş çağrı ona çevrildi; C11'in iki gerekçeli istisnası tam yoluyla listelendi (tarama).
- [ ] `prevNames` kaldırıldı: üretimi, yükleme normalizasyonu ve bütün okumaları (tarama).
- [ ] Dört nokta DB kuralı uygulandı; `db-roundtrip` ve `db-clean-install` kapsıyor.
- [ ] Kimliksiz veride çıktı kıyası (AC-24) spec öncesi koddan üretilen altın dosyayla geçti.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0166-piksel-raporu.json`); taban rapor kapanışta yenilendi.
- [ ] `SettingsCompany.jsx`'in kanıt eşlemesi kaydı `beklenen: "degisti"` ve onay satırıyla güncellendi (C12).
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavram `CLAUDE.md`'ye yazıldı.
- [ ] Sürüm notu yazıldı: **önce sunucu bilgisayarı, sonra bütün istemciler** (güncellenmemiş istemcide liste düşmez ama görünmez, kullanıcı farkında olmadan eski yoldan belge basar); kimlik satırı girilmeden davranış değişmez; geçiş satırı 01.01.2027 için önceden girilebilir; **geçişte "Firma Adı" değiştirilmez** (atıf anahtarı, C9).
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 3 | QA turu (rev. 2) + plan turu Karar 30–40 |
| **Düzeltme turu sayısı** | 1 | Triyaj 2026-12-03 |
| **Bulgu gerçek/gürültü oranı** | 4 / 0 | Sipariş ve fiyat listesinde firma bloğu kaçışsızdı; makina e-postası testi tarihi ayırt etmiyordu; Bayiler penceresinin liste koruması davranış testsizdi; silme onayı metninin iki kenarı |
| **Regresyon sayısı** | 0 | Gider/kasa raporu firma projeksiyonu değişti; üç eski kıyas `0166-ayikla.js` ile, `kalip-sevki-0117` taraması "spec 0166 ile" |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** Yükleme yolunun `{ ...f, ...data }` yayılımı, gövdede anahtarı olmayan (boşaltılmış) bir alanı bellekteki eski değerle korur; var olup olmama arasında gidip gelen her alan yükleme yolunda açıkça alınmalı (0091'in dersi, firmada tekrarlandı). Ayrıca "çağıran kaçışlar" sözleşmeli ortak kaba yeni bir serbest metin girerken bütün çağıranlar tek tek ölçülmeli.
