# 0173 — Tarih ve ay girişleri tek biçimden

| | |
|---|---|
| **Durum** | Tamamlandı (commit `57868e8f`; plan `specs/done/0173-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-08 plan turu, Karar 33–38; uygulamada Karar 39) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-08: 32 bulgu (6 Bloklayıcı / 12 Önemli / 14 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 5 (dosya ve çağrı sayısı, dört satır numarası, eksik üç dosya, dördüncü ham ay girdisi, R13 ile R16'nın karşılıksızlığı) |
| **Etkilenen alanlar** | `src/components/ui.jsx` (`DateInput`, `Field`'in etiket bağı ve `AyInput`'un yeni yeri), tarih alanı çizen **on iki** dosya, ham ay girdisi olan **dört çağrı** (`Giderler.jsx`, `Finance.jsx`, `rapor/GiderKasaRaporuDugmesi.jsx`, `gider/GiderAlanlari.jsx` `AyInput`) ve `AyInput`'u kullanan **yedi** yer, `src/components/karvergi/KarVergi.jsx`; yeni Electron yerleşim testi için `vite.config.js` (`ELECTRON_TESTLERI`) ve kanıt aracı `scripts/evidence/0009-sayfa.jsx`; kural `docs/tasarim-sozlugu.md` |
| **Bağımlı spec'ler** | 0009 (tasarım sözlüğü), 0015 (form birliği), 0167 (Kâr ve Vergi dönem formu), 0170 (Diğer Gelirler formu), 0171 (Satıştan İade formları) |

---

## Intent

Takım Yöneticisi'nin 2026-12-07 tarihli iki bulgusu, aynı kökten: **tarih ve ay girişlerinin paylaşılan bir biçimi yok.**

Uygulamanın tarih kutusu `DateInput` bileşeninden geliyor, ama bu bileşen hiçbir biçim taşımıyor; her çağıran kendi görünümünü satır içinde yazmış. Sonuç on bir dosyada birbirine benzeyen ama eşit olmayan kutular: dolgu kimi yerde 6, kimi yerde 7, kimi yerde 8 piksel; zemin kimi yerde beyaz, kimi yerde açık gri, kimi yerde hiç verilmemiş. Üç form hiç stil vermediği için tarayıcının kendi kutusunu çiziyor ve ekrandaki öteki tarih kutularından görünür biçimde farklı duruyor: Diğer Gelirler'in "Yeni Gelir"i, müşteri detayının Satıştan İade penceresi ve iadenin geri ödeme formu.

Ay girişinde durum tersine dönüyor: paylaşılan bir bileşen **var** (`AyInput`), ama Kâr ve Vergi'nin "Yeni Vergi Dönemi" formu onu kullanmıyor ve ayı düz metin olarak yazdırıyor ("2026-01"). Kullanıcı ayı elle, doğru biçimde yazmak zorunda; uygulamanın her yerinde ay bir seçiciyle girilirken burada yazım hatası yapmak mümkün.

Bu iş iki kuralı yerine koyar: tarih kutusunun biçimi bileşenin kendisinden gelir, ay girişi tek bileşenden yapılır.

**QA turunda beş iddia düzeltildi ve dört karar eklendi (2026-12-08).** Paylaşılan biçim `width: 100%` taşıyor, yani biçimi bileşene taşımak altı kutuyu satır içinde esnetir ve genişliği kabın vermesi gerekir (R1/2); paylaşılacak ay bileşeni gider tarafında duruyor ve Kâr ve Vergi'nin oradan alması uygulamadaki yazılı kurala aykırı olduğu için bileşen `ui.jsx`'e taşınır (R9/2); o bileşen `Field`'in etiket bağını kuramıyor, yani olduğu gibi kullanmak bugün bağlı olan etiketi koparır (R9/3); ve dördüncü bir ham ay girdisi var, hiçbir listede geçmediği için taramayı bugünkü kodla düşürür (R9/4).

---

## Requirements

### A. Tarih girişi

- **R1.** Tarih girişi, uygulamanın giriş kutusu biçimini **kendiliğinden** taşır; çağıran görünüm vermek zorunda kalmaz. Varsayılan biçim yalnız çağıran kendi `className`'ini vermediğinde uygulanır.
- **R1/2.** Paylaşılan biçim `width: 100%` taşıdığı için **satır içinde** duran tarih kutularının genişliğini saran kap verir (`<div style={{ width: 150 }}>` gibi); genişlik kutunun kendisine satır içi yazılmaz. Ölçüm: bugünkü doğrudan çağrıların hiçbiri genişlik vermiyor ve altısı bir flex satırının içinde duruyor (`SettingsSecurityLog.jsx:225`, `:227`, `SettingsAuditLog.jsx:280`, `:282`, `CustomerDetailModal.jsx:1148`, `:1154`, `CustomerAddEditForm.jsx:616`); yerel tarih girdisi bugün içeriği kadar yer kaplıyor, paylaşılan sınıfla kabın tamamını istemeye başlar ve komşu düğmelerle sıkışır. Bu altı yerde değişim "birkaç piksel" değil.
- **R1/3.** `DateInput` `style` prop'unu **kabul etmeye devam eder** (düşürmez). Ölçüm: `Input` bileşeni `style`'ı bilerek düşürüyor (`ui.jsx:104`), `DateInput` ise yaydığı için kabul ediyor; `DateInput` de düşürürse R4'ün çubuk istisnaları çalışmaz. Satır içi görünüme karşı asıl koruma C1'in taramasıdır, prop'un düşürülmesi değil.
- **R2.** Tarih kutusu metin kutusuyla aynı yükseklikte, aynı kenarlıkta, aynı köşe yuvarlamasında ve aynı yazı büyüklüğündedir.
- **R3.** Çağıranlar tarih kutusuna satır içi görünüm yazmaz; yazılmış olanlar kaldırılır. Tek istisna **belge formlarının ortak alan biçimi** (`Documents.jsx:1275`, `:1557` ve `documents/FaturaFormModal.jsx:87`, hepsi aynı `inputStyle`'ı kullanıyor): o biçim belgenin bütün alanlarının ortak görünümüdür, yalnız tarih alanını ondan ayırmak formu kendi içinde tutarsız yapar; istisna üç çağrıyla tam yolla sayılır.
- **R4.** Bir form alanı olarak değil, bir çubuğun ya da başlığın içine gömülü olarak kullanılan tarih ve ay girişleri bu kuralın dışındadır; bugünkü görünümlerini korur. İstisnalar **tam yolla sayılıdır** ve sözlükte gerekçesiyle yazılır (satır numaraları QA turunda düzeltildi): **ay** girdileri `Giderler.jsx:275` (dönem ayı, kenarlıksız başlık) ve `Finance.jsx:626` (rapor ayı); **tarih** girdileri `Finance.jsx:649` ve `:652` (tarih aralığı çubuğu). Listede olmayan bir çağrı istisna sayılmaz.
- **R5.** Devre dışı (düzenlenemez) tarih kutusu, devre dışı metin kutusuyla aynı görünür: görünüm `ui.css:64`'teki `.input:disabled` kuralından gelir (saydamlık 0,6) ve `CustomerAddEditForm.jsx:616`'nın satır içi koşullu zemini kalkar.
- **R6.** Tarihin biçimi, dili, takvim açılışı ve yazarken odak davranışı değişmez.
- **R7.** Bugün görünümsüz doğan üç kutu uygulamanın öteki tarih kutularıyla aynı görünür: Diğer Gelirler'in "Yeni Gelir" formu, müşteri detayının **Satıştan İade** penceresi ve iadenin geri ödeme formu.
- **R8.** Kural tarih ve tarih-saat girişlerinin ikisini de kapsar; aynı bileşen ikisini de çizdiği için biri düzeltilip öteki bırakılmaz.

### B. Ay girişi

- **R9.** Ay girişi tek bileşenden (`AyInput`) yapılır; ham ay girdisi ekranlarda doğrudan yazılmaz.
- **R9/2.** Bileşen **`src/components/ui.jsx`'e taşınır** ve `gider/GiderAlanlari.jsx` onu aynı adla yeniden dışa verir (yedi çağıran değişmez); Kâr ve Vergi onu `ui`'dan alır ve `gider/` dışındaki dosyaların `AyInput`'u `ui`'dan aldığı taramaya eklenir. Ölçüm: bileşen bugün `gider/GiderAlanlari.jsx:18-20`'de ve uygulamada `gider/` dışındaki dosyaların o dosyadan ilkel bileşen almamasını isteyen yazılı bir kural var (`TutarInput` spec 0087 ile aynı yolu izledi).
- **R9/3.** Taşıma sırasında `AyInput` `Field`'in etiketi girdiye bağlayabildiği türler listesine eklenir ve Kâr ve Vergi'nin iki alanı erişilebilir adı da taşır. Ölçüm: `Field` etiketi yalnız `Input`, `Select` ve `MoneyInput` türlerinde bağlıyor (`ui.jsx:71`); Kâr ve Vergi bugün `Field` içinde `Input` kullandığı için etiket bağlı, olduğu gibi `AyInput`'a geçmek bağı koparır.
- **R9/4.** `rapor/GiderKasaRaporuDugmesi.jsx:34`'teki dördüncü ham ay girdisi de `AyInput`'a geçer (genişliği saran kap verir) ve istisna listesine **girmez**. Ölçüm: o çağrı zaten doğru biçim sınıfını taşıyor, tek farkı genişliği; hiçbir listede geçmediği için C3'ün taraması bugünkü kodla düşerdi.
- **R9/5.** `AyInput` `disabled` prop'u taşır (yedi çağıran etkilenmez). Ölçüm: bugünkü imzası `({ value, onChange, id, ariaLabel })` ve devre dışı kipi yok; tarih kutusu destekliyor ve kullanılıyor, R5 de devre dışı görünümü şart koşuyor.
- **R9/6.** `AyInput`'un `onChange`'i çağırana **değeri** verir (olayı değil) ve boşu `null`'a çevirir; Kâr ve Vergi'nin çağrısı bunu `""`'ye geri çevirir, böylece form durumu `bosForm()`'un tipinde kalır. Ölçüm: `null` kaydedilen gövdeye sızmıyor (`donemDogrula` `?? ""` ile normalleştiriyor), ama form durumunun tipi iki değer arasında gidip gelmemeli.
- **R10.** Kâr ve Vergi'nin dönem formunda başlangıç ve bitiş ayı **seçiciyle** girilir, elle yazılmaz.
- **R11.** Ay girdisi tarayıcının yıl ve ay seçicisini açar, gün sormaz. Bu girdinin kendi davranışıdır, uygulamanın bir kararı değil; seçici penceresinin görünümü X1 ile kapsam dışıdır.
- **R12.** Kaydedilen değerin biçimi (`YYYY-AA`), doğrulama kuralları ve hata metinleri değişmez.
- **R13.** Dönem türü değişimi ay alanlarına **dokunmaz** (bugünkü davranış: tür seçicisi yalnız türü yazıyor, ölçtüm).
- **R14.** Ay seçici tarih kutusuyla aynı görünür.
- **R15.** Düzenleme kipinde kayıtlı aylar seçicide dolu gelir.
- **R16.** Kapanmış dönemde düzenleme formu **hiç açılmaz** (ölçüm: `KarVergi.jsx:166`, düzenleme düğmesi `yazabilir && !kap` ile çizilir), yani pasif ay alanı diye bir hâl yok; kural spec 0167'nindir ve bu iş ona dokunmaz.

### C. Ortak

- **R17.** Hiçbir kayıt, hesap, izin ve sunucu kuralı değişmez; değişen yalnız giriş alanlarının görünümü ve ay girişinin yöntemidir.
- **R18.** İki kural `docs/tasarim-sozlugu.md`'ye "Tarih girişi (spec 0173)" ve "Ay girişi (spec 0173)" başlıklarıyla yazılır (biçim bileşenden gelir, ay girişi tek bileşendendir); her bölüm sözlüğün bugünkü biçimindeki **Örnek** atfını taşır ve tarih bölümü R1/2'nin genişlik cümlesini içerir.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Biçim bileşende, çağıranda değil:** tarih kutusunun görünümü `DateInput`'un kendisinden gelir; çağıranın satır içi görünüm yazması taramayla yasaklanır (gerekçeli istisnalar R4'ün çubuk içi kullanımlarıdır ve tam yolla sayılır).
- **C2.** **Metin kutusuyla tek kaynak:** tarih kutusu metin kutusunun kullandığı biçim sınıfını kullanır; ikinci bir biçim tanımı yazılmaz (`ui.css`'te yeni bir tarih sınıfı doğmaz).
- **C3.** **Ay girişi tek bileşen:** ham `type="month"` girdisi `src/components` altında yalnız o bileşende geçer (tarama; çubuk içi gerekçeli istisnalar R4'te tam yolla sayılıdır ve **iki** çağrıdır: `Giderler.jsx:275`, `Finance.jsx:626`).
- **C4.** **Doğrulama motorda kalır:** ay seçicinin eklenmesi dönem doğrulamasına dokunmaz; `karVergi` motoru değişmez ve aynı hata metinlerini üretir.
- **C5.** **Davranış değişmez:** `DateInput`'un odaktayken DOM'a dokunmama kuralı (dışarıdan gelen değeri yalnız odak dışında yansıtma) korunur; bu kural kullanıcı yazarken imlecin kaçmasını önlüyor.
- **C6.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C7.** Bu spec hiçbir veri bölümüne, ayara, sunucu kuralına ve izne dokunmaz. Taramanın kapsamı: bu spec'in değiştirdiği dosyalarda veri bölümü adları, `appSettings` alan adları ve izin kimlikleri geçmez ve o dosyalara **yeni bir `src/lib` içe alması eklenmemiştir** (spec 0172 ile aynı ifade).
- **C8.** **Yerel biçim nesnelerinin birleştirilmesi kapsam dışıdır:** iki denetim kaydı ekranı aynı yerel nesneyi kopyalıyor (`SettingsSecurityLog.jsx:185` ve `SettingsAuditLog.jsx:235`, birebir aynı); tarih kutuları paylaşılan sınıfa geçince o nesne süzgeç satırının **iki metin kutusu ve açılır listesi** için kalır (`SettingsSecurityLog.jsx:216`, `:218`, `:219`; `SettingsAuditLog.jsx:267`, `:272`, `:274`; triyajda düzeltildi, "yalnız açılır liste" yanlıştı) ve bu spec onu birleştirmez. Sonuç olarak aynı satırda tarih kutusu paylaşılan biçimde (yazı 14, köşe 8), komşuları yerel biçimde (yazı 13, köşe 7) durur; bu bilinen borç olarak sözlüğe yazıldı.

### KAPSAM DIŞI

- **X1.** Takvim açılır penceresinin kendi görünümü — *neden:* işletim sisteminin ve tarayıcının çizdiği bir öğedir, uygulamanın denetiminde değil.
- **X2.** Tarihin ekranda gösterim biçimi (gün.ay.yıl sırası) — *neden:* bugünkü biçim değişmiyor, konu giriş kutusunun görünümü.
- **X3.** Tarih aralığı seçen çubukların (Finans, Giderler, Analiz) kendi düzeni — *neden:* R4 ile bilinçli dışarıda; onlar alan değil çubuk öğesidir.
- **X4.** Ay seçiciye yıl ok tuşları, önceki/sonraki ay düğmeleri gibi kolaylıklar eklemek — *neden:* uygulamanın bugünkü ay seçicisinde de yok; tutarlılık istendi, yeni kabiliyet değil.
- **X5.** Dönem formunun alanlarının yeniden düzenlenmesi ya da yeni alan eklenmesi — *neden:* bulgu yalnız ayın elle yazılması.
- **X6.** Tarih kutularının hizalama kusurları — *neden:* spec 0172.
- **X7.** Ay girişinin sunucu tarafında doğrulanması — *neden:* dönem kaydı bölüm düzeyinde güveniliyor ve bu spec kuralı değiştirmiyor.

---

## Context

**Tarih kutusu biçimsiz doğuyor.** `ui.jsx:92` `DateInput` ham bir `<input>` döndürüyor ve hiçbir sınıf ya da görünüm taşımıyor. Hemen altında `ui.jsx:104-107` `Input` bileşeni, türü `date` ya da `datetime-local` olduğunda **aynı bileşeni `className="input"` ile** çağırıyor; yani doğru biçim uygulamada zaten var (`ui.css:44` `.input, .select`), ama yalnız `Input` üzerinden gelen çağrılar alıyor.

**Doğrudan çağıranlar kendi görünümünü yazmış, hepsi farklı.** **On iki** dosya `DateInput`'u doğrudan çağırıyor ve çağrı sayısı **on sekiz** (QA turunda düzeltildi; yirmi satırlık arama sonucunun biri `ui.jsx`'in kendi çağrısı, biri `Finance.jsx:125`'teki yorum). Satır numaraları ve eksik üç dosya da QA turunda düzeltildi:

| Yer | Verilen görünüm |
|---|---|
| `Documents.jsx:1275`, `:1557` | ortak `inputStyle` (belge formu istisnası, R3) |
| `documents/FaturaFormModal.jsx:87` | aynı ortak `inputStyle` (tabloda eksikti, R3'e eklendi) |
| `Finance.jsx:649`, `:652` | dolgu `7px 10px`, zemin yok (çubuk istisnası, R4) |
| `CustomerDetailModal.jsx:1148` | dolgu `8px 10px`, zemin `surface` |
| `CustomerDetailModal.jsx:1154` | dolgu `6px 10px`, zemin `surface` |
| `CustomerAddEditForm.jsx:616` | dolgu `8px 10px`, zemin duruma göre `n150`/`n100` |
| `SettingsKdv.jsx:30` | dolgu `8px 10px`, zemin `n100` |
| `SettingsSecurityLog.jsx:225`, `:227` | paylaşılan yerel nesne `inp` (tabloda eksikti) |
| `SettingsAuditLog.jsx:280`, `:282` | aynı nesnenin ikinci kopyası (tabloda eksikti) |
| `stock/UretimFormu.jsx:391`, `:397` | kenarlık **1,5 piksel**, köşe 7 (tabloda eksikti) |
| **`DigerGelirForm.jsx:28`** | **hiç yok** (tarayıcı varsayılanı) |
| **`IadeBolumu.jsx:56`** | **hiç yok** |
| **`IadeOdemeFormu.jsx:33`** | **hiç yok** |

Aynı ekranın iki kutusu bile birbirinden farklı (6 ve 8 piksel dolgu). Takım Yöneticisi'nin gördüğü kusur listenin son üç satırı: stil verilmeyen kutu ötekilerden belirgin biçimde ayrılıyor. **Üretim formunun iki kutusu ayrı bir uyarı taşıyor:** kenarlık kalınlığı 1,5 pikselden 1'e, köşe 7'den 8'e inecek; bu ekranda ve baskıda görünür bir değişiklik ve kanıt kaydında öyle yazılır.

**Kusur yayılıyor, ve ölçüsü var.** On sekiz `DateInput` çağrısından **üçü** hiç görünüm vermiyor ve üçü de **son iki spec'le** yazıldı: `DigerGelirForm` spec 0170'le, iki iade formu spec 0171'le. Yani bu bir kerelik bir unutma değil: bileşen biçim taşımadığı için her yeni form yazarı ya komşu bir dosyadan stil kopyalıyor ya da hiç vermiyor, ve ikinci yol gittikçe daha sık seçiliyor. Düzeltme bileşende yapılmazsa bir sonraki yeni form da aynı kutuyu çizecek.

**Ay girişinde bileşen var ama kullanılmıyor, ve bileşenin kendisi yanlış yerde.** `gider/GiderAlanlari.jsx:18-20` `AyInput` doğru biçimi taşıyor (`className="input"`) ve yedi yerde kullanılıyor. Kâr ve Vergi'nin dönem formu ise `KarVergi.jsx:197-198` düz `Input` ile metin alıyor ve yer tutucu olarak "2026-01" ile "2026-12" yazıyor; kullanıcı biçimi elle tutturmak zorunda (ay girdisi yer tutucu göstermediği için iki yer tutucu kalkar). Ham ay girdisi **dört** yerde: ikisi çubuk içinde başlık gibi çizilen kenarlıksız öğeler ve R4'ün gerekçeli istisnası (`Giderler.jsx:275`, `Finance.jsx:626`), biri `AyInput`'un kendisi, dördüncüsü ise **`rapor/GiderKasaRaporuDugmesi.jsx:34`** ve hiçbir listede geçmiyordu (R9/4). İstisnaların **tam yolla sayılması** şart: liste olmazsa tarama ya hepsini kovar ya hiçbirini, ve bir sonraki geliştirici hangisinin bilinçli olduğunu bilemez.

**Bileşen gider tarafında duruyor ve etiket bağı kuramıyor.** `gider/` dışındaki dosyaların o dosyadan ilkel bileşen almamasını isteyen yazılı bir kural var (`TutarInput` spec 0087 ile `ui.jsx`'e taşındı ve `GiderAlanlari` onu yeniden dışa veriyor), bu yüzden `AyInput` aynı yolu izler (R9/2). Ayrıca `Field` etiketi yalnız `Input`, `Select` ve `MoneyInput` türlerinde girdiye bağlıyor (`ui.jsx:71`); `AyInput` o listede olmadığı için bugün kendi erişilebilir adını prop olarak alıyor, oysa Kâr ve Vergi'nin bugünkü `Input`'u `Field` ile **bağlı**. Olduğu gibi geçmek bağı koparırdı (R9/3). Bileşenin `disabled` kipi de yok (R9/5) ve `onChange`'i olay değil değer veriyor (R9/6).

**Belge formlarının ortak biçimi ayrı bir istisna.** `Documents.jsx:1275`, `:1557` ve `documents/FaturaFormModal.jsx:87` tarih alanını belgenin bütün alanlarıyla aynı `inputStyle` ile çiziyor; bu unutulmuş bir satır içi stil değil, formun kendi biçim kararı. R3 üçünü de korur: tek bir alanı ortak biçimden ayırmak, düzeltmeye çalıştığımız tutarsızlığın aynısını belge formunun içinde üretir.

**Dönem doğrulaması zaten var ve değişmiyor.** Dönem formunun ay alanları `karVergi` motorunun `donemDogrula` kuralından geçiyor (tür içinde çakışma yok, en çok on iki ay, takvimde geçerli ay). Seçiciye geçmek doğrulamayı gereksiz kılmaz: seçici boş bırakılabilir ve iki ayın ilişkisi yine denetlenir. C4 bu yüzden motoru dokunulmaz tutuyor. **Kaydedilen gövde risk altında değil (ölçtüm):** kayıt formun ham değerinden değil doğrulayıcının normalleştirdiği kayıttan kuruluyor ve doğrulayıcı boşu `?? ""` ile karşılıyor, yani `null` gövdeye sızmaz. Motor dosyası hiç değişmediği için onun kıyası taramayla yapılır (AC-23), altın dosya yalnız kaydedilen gövde için üretilir (AC-24).

**Değişimin yayılma alanı geniş.** Tarih kutusunun biçimi tek yerden gelince on iki dosyadaki kutuların görünümü değişir: çoğunda dolgu ve zemin birkaç piksel oynar, **altısında genişlik** (R1/2) ve üretim formunun ikisinde **kenarlık kalınlığı** değişir; iki kutunun beyaz zemini (`surface`) paylaşılan açık gri zemine döner. Bu bilinçli bir görünüm değişikliğidir: kanıt kayıtları `beklenen: "degisti"` artı onay satırı taşır ve kapanışta `ayni`ye çevrilir. Bulgunun üç kutusunu (`DigerGelirForm`, `IadeBolumu`, `IadeOdemeFormu`) ve iki denetim kaydı ekranını çizen kanıt ekranlarının varlığı denetlenir, eksikse eklenir; taban raporu da üretilir.

### QA turunda ölçülenler (2026-12-08)

Bütün ölçümler `f306a31d` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `ui.jsx:92` | `DateInput` ham `<input>` döndürüyor, hiçbir sınıf ya da görünüm taşımıyor ✓ (satır 91 değil) |
| B | `ui.jsx:104-107` | `Input` tarih türlerinde aynı bileşeni `className="input"` ile çağırıyor ✓ ve `style`'ı **bilerek düşürüyor** (R1/3) |
| C | `ui.css:44` | Paylaşılan biçimde **`width: 100%`** var: satır içi altı kutu esneyecek (B1) |
| D | `ui.css:64` | `.input:disabled` zaten var (saydamlık 0,6): R5 kendiliğinden karşılanır (K5) |
| E | Doğrudan çağıranlar | **On iki** dosya, **on sekiz** çağrı (Context on bir ve yirmi diyordu) |
| F | Kaymış satırlar | `CustomerDetailModal` :1148 ve :1154, `CustomerAddEditForm` :616, `Finance` :649 ve :652 |
| G | Tabloda eksik dosyalar | `SettingsSecurityLog`, `SettingsAuditLog`, `FaturaFormModal`, `UretimFormu` |
| H | Satır içi flex çağrıları | Altı çağrı genişliksiz ve flex satırında (B1) |
| I | `UretimFormu.jsx:391`, `:397` | Kenarlık 1,5 piksel, köşe 7: eşitlik görünür bir değişiklik (Ö4) |
| J | Görünümsüz üç kutu | `DigerGelirForm.jsx:28`, `IadeBolumu.jsx:56`, `IadeOdemeFormu.jsx:33` ✓ ve üçü de 0170 ile 0171'den |
| K | `type="month"` | **Dört** çağrı; `rapor/GiderKasaRaporuDugmesi.jsx:34` hiçbir listede yok (B3) |
| L | `Finance.jsx:626` | Rapor ayı çubukta, R4 istisnası ✓ ama satır numarası 616 değil |
| M | `Giderler.jsx:275` | Kenarlıksız başlık girdisi, R4 istisnası ✓ |
| N | `GiderAlanlari.jsx:18-20` | `AyInput` doğru sınıfı taşıyor ✓, gider klasöründe duruyor (B4) ve yedi yerde kullanılıyor |
| O | `ui.jsx:71` | `Field` etiketi yalnız üç türe bağlıyor; `AyInput` listede yok (B5) |
| P | `AyInput` imzası | `disabled` yok (B6); `onChange` olay değil **değer** veriyor ve boşu `null` yapıyor (Ö6) |
| Q | `KarVergi.jsx:197-198` | Düz `Input`, yer tutucular "2026-01" ve "2026-12" ✓ |
| R | `KarVergi.jsx:190-200` | Tür seçicisi yalnız türü yazıyor, ay alanlarına dokunmuyor: R13 karşılıksız (Ö5) |
| S | `KarVergi.jsx:166` | Düzenleme düğmesi `yazabilir && !kap`: kapanmış dönemde form açılmıyor, R16 karşılıksız (Ö5) |
| T | `donemDogrula` ve `formKaydet` | Kayıt doğrulayıcının normalleştirdiği kayıttan kuruluyor, boş `?? ""` ile karşılanıyor: gövde risk altında değil (Ö11) |
| U | `tasarim-kaynak.test.js:17`, `:102` | Örnek doğruluğu yalnız altı bileşen bölümü için koşuyor: iki yeni kuralı kapsamaz (Ö10) |
| V | `vite.config.js` | Electron testleri elle sayılı; liste güncellenmezse yeni test CI'da koşmaz (Ö9) |

### QA turunda verilen kararlar (2026-12-08)

**Bloklayıcı**

1. **Satır içi genişliği kap verir** (R1/2) — *neden:* paylaşılan biçim `width: 100%` taşıyor, altı kutu flex satırında esnerdi.
2. **`style` prop'u düşürülmez** (R1/3) — *neden:* düşürülürse R4'ün çubuk istisnaları sessizce kırılır.
3. **Dördüncü ham ay girdisi bileşene geçer** (R9/4, C3) — *neden:* listede olmayan çağrı taramayı bugünkü kodla düşürür.
4. **`AyInput` `ui.jsx`'e taşınır** (R9/2) — *neden:* gider klasöründen ilkel bileşen alınmaması yazılı bir kural.
5. **Etiket bağı korunur** (R9/3) — *neden:* bugün bağlı olan etiket, bileşene geçişte koparılmamalı.
6. **`AyInput` devre dışı kipi kazanır** (R9/5, R14) — *neden:* tarih kutusuyla eşitlik vaadi ilk devre dışı kullanımda kırılırdı.

**Önemli**

7. **Sayım ve satırlar düzeltildi** (Context) — *neden:* istisna listesi tam yola dayanıyor.
8. **Tabloya eksik üç dosya** (Context, R3) — *neden:* `FaturaFormModal`'ın istisna olup olmadığı belirsizdi.
9. **İstisna listesinin satırları düzeltildi** (R4) — *neden:* R4 ile C3 aynı listeye bakıyor.
10. **Üretim formunun kenarlığı bilinçli değişiklik** (Context) — *neden:* kalınlık değişimi ekranda ve baskıda görünür.
11. **R13 ve R16 netleştirildi** (R13, R16, AC-19, AC-22) — *neden:* vaadin ne olduğu belirsizken kriter her sonucu doğrular.
12. **`onChange` sözleşmesi yazıldı** (R9/6) — *neden:* form durumunun tipi iki değer arasında gidip gelmemeli.
13. **Ölçümün yöntemi ve eşiği** (AC-2) — *neden:* "aynı görünür" ölçülebilir bir ifade değil.
14. **Karşılaştırma tarafı belirlendi** (AC-2) — *neden:* her ekran için ayrı referans aranmamalı.
15. **Tek Electron testi, listeye eklenir** (Definition of Done) — *neden:* aynı turda iki Electron dosyası on dakikalık sınırı zorlar.
16. **Kuralların kendi sözlük denetimi** (AC-26, Definition of Done) — *neden:* var olan denetim bu kuralları kapsamıyor.
17. **Motor kıyası taramaya indi** (AC-23) — *neden:* dokunulmayan motor için altın dosya boş bir onay kutusudur.
18. **Kanıt ekranlarının kapsamı** (Context, Definition of Done) — *neden:* bulgunun üç kutusu kanıtta yoksa görsel kanıt olmaz.

**Küçük**

19. **`DateInput`'un satırı 92** (Context) — *neden:* atıf doğru olmalı.
20. **`AyInput`'un satır aralığı** (Context) — *neden:* bileşen üç satır.
21. **Ay sayımı başlıkta düzeltildi** (başlık tablosu) — *neden:* "dört dosya" dört çağrı ve yedi kullanım demekti.
22. **Beyaz zemin paylaşılana döner** (Context) — *neden:* iki kutu `surface` kullanıyor, değişim kayda geçmeli.
23. **Devre dışı zemin kuralından gelir** (R5) — *neden:* satır içi koşullu zemin paylaşılan kuralın işini yapıyordu.
24. **Belge istisnası genelleştirildi** (R3) — *neden:* aynı ortak biçimi üç çağrı kullanıyor.
25. **Yerel biçim kopyası kapsam dışı** (C8) — *neden:* iki dosyadaki kopyanın birleştirilmesi ayrı iş.
26. **R11 girdinin davranışı olarak yazıldı** (R11) — *neden:* uygulamanın kararı değil.
27. **AC-13 ölçülebilir hâle geldi** (AC-13) — *neden:* tarayıcı penceresinin içeriği okunamaz.
28. **Yer tutucular kalkar** (Context) — *neden:* ay girdisi yer tutucu göstermez.
29. **Hata metni adıyla yazıldı** (AC-15) — *neden:* motorun metni değişmiyor, kriter ona atıf yapmalı.
30. **C7'nin tarama kapsamı** (C7) — *neden:* kapsamı yazılmayan tarama boş bir onay kutusudur.
31. **Sözlük bölümlerinin başlıkları** (R18) — *neden:* başlıksız kural sonraki ekranda bulunamaz.
32. **Eşleme tablosuna koşucu sütunu** (Definition of Done) — *neden:* kriterlerin bir kısmı Electron'da ölçülüyor.

### QA turu karar kaydı (2026-12-08)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Satır içi genişliği kap verir | R1/2, AC-28 |
| 2 | Bloklayıcı | `style` düşürülmez | R1/3, AC-9 |
| 3 | Bloklayıcı | Dördüncü ham ay girdisi | R9/4, C3, AC-21 |
| 4 | Bloklayıcı | `AyInput` `ui.jsx`'e taşınır | R9/2, AC-29 |
| 5 | Bloklayıcı | Etiket bağı korunur | R9/3, AC-30 |
| 6 | Bloklayıcı | `AyInput` devre dışı kipi | R9/5, R14, AC-31 |
| 7 | Önemli | Sayım ve satırlar | Context |
| 8 | Önemli | Tabloya eksik üç dosya | Context, R3 |
| 9 | Önemli | İstisna listesinin satırları | R4, AC-9 |
| 10 | Önemli | Üretim formunun kenarlığı | Context |
| 11 | Önemli | R13 ve R16 netleşti | R13, R16, AC-19, AC-22 |
| 12 | Önemli | `onChange` sözleşmesi | R9/6, AC-14 |
| 13 | Önemli | Ölçümün yöntemi | AC-2 |
| 14 | Önemli | Karşılaştırma tarafı | AC-2 |
| 15 | Önemli | Tek Electron testi | Definition of Done |
| 16 | Önemli | Sözlük denetimi | AC-26, Definition of Done |
| 17 | Önemli | Motor kıyası taramaya | AC-23 |
| 18 | Önemli | Kanıt ekranları | Context, Definition of Done |
| 19 | Küçük | `DateInput` satırı | Context |
| 20 | Küçük | `AyInput` satır aralığı | Context |
| 21 | Küçük | Ay sayımı | Başlık tablosu |
| 22 | Küçük | Beyaz zemin | Context |
| 23 | Küçük | Devre dışı zemin | R5, AC-6 |
| 24 | Küçük | Belge istisnası | R3 |
| 25 | Küçük | Yerel biçim kopyası | C8 |
| 26 | Küçük | R11 girdinin davranışı | R11 |
| 27 | Küçük | AC-13 ölçütü | AC-13 |
| 28 | Küçük | Yer tutucular kalkar | Context |
| 29 | Küçük | Hata metni adı | AC-15 |
| 30 | Küçük | Tarama kapsamı | C7, AC-25 |
| 31 | Küçük | Sözlük başlıkları | R18, AC-26 |
| 32 | Küçük | Koşucu sütunu | Definition of Done |


### Plan turunda verilen kararlar (2026-12-08)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0173-uygulama-plani.md`). Ölçümler `d6b1ad5d` üzerinde.

33. **`gider/` dışındaki üç dosyanın içe alma satırı değişir** (R9/2 yorumu) — `SettingsGider`, `SettingsGiderTanimlari` ve `maliyet/HesapAyarlari` `AyInput`'u `ui`'dan alır; çağrıları ve görünümleri değişmez. `gider/` içindeki çağıran yeniden dışa vermeyle çalışır. *neden:* R9/2'nin "yedi çağıran değişmez" cümlesi aynı maddenin taramasıyla çelişiyor; `TutarInput` 0087'de aynı yolu izledi.
34. **İstisna olan beş tarih çağrısı `className=""` alır** (R3, R4, C1 yorumu) — `DateInput`'un varsayılan sınıfı parametre varsayılanıdır; belge formlarının üç ve Finans'ın iki tarih kutusu boş sınıf vererek bugünkü görünümünü korur (kanıtta 0 piksel). *neden:* varsayılan sınıf satır içi stilin yazmadığı özellikleri (yükseklik, odak halkası, `width: 100%`) istisnalara da getirirdi; "`style` varsa sınıf yok" kuralı örtük kalırdı.
35. **Saran kabın genişliği bugün ölçülen genişliktir** (R1/2 yorumu) — her satır içi kutunun spec öncesi genişliği Electron'da ölçülür (`tests/fixtures/0173-genislik-once.json`) ve kap en yakın tam sayıyla verilir. Spec'in listesindeki altı çağrıya ek olarak `SettingsKdv` ve `stock/UretimFormu`'nun kutuları da kap alır. *neden:* genişliği belli olmayan kapta duran kutu da esner; ölçülmüş genişlik "genişlik değişmedi"yi ölçülebilir yapar.
36. **Rapor düğmesinin ay kutusu paylaşılan dolguyu alır** (R9/4 yorumu) — bugünkü `5px 8px` dolgusu kalkar, kutu biraz yükselir; kanıtta `degisti` yazılır. *neden:* R14'ün eşitlik vaadi tek kutuda istisna taşımamalı.
37. **Dönem gövdesi altını bugünkü düz metin kutusuyla üretilir** (AC-24 yorumu) — "2026-01" ve "2026-12" yazılıp kaydedilen gövde altındır; yeni kodda aynı aylar seçiciye verilir.
38. **Devre dışı ay kutusu Electron düzeneğinde ölçülür** (AC-31 yorumu) — R16 gereği gerçek ekranda devre dışı ay alanı yok; düzenekte `AyInput disabled` ile `DateInput disabled` yan yana çizilir, jsdom'da özniteliğin girdiye geçtiği sınanır.

### Uygulamada verilen karar (2026-12-08)

39. **Tarih kutusunun iç dolguları paylaşılan sınıfta sıfırlanır** (R2, C2, AC-2 yorumu) — paylaşılan `.input` sınıfını zaten taşıyan tarih ve ay kutuları (Kâr ve Vergi'nin taksit vadesi, Evrak dışındaki `Input` tarih alanları) metin kutusundan 2 piksel yüksek çiziliyordu (Electron'da 36,5'e karşı 34,5): Chromium'un tarih düzenleme alanı ve takvim simgesi kendi iç dolgusunu taşıyor. `ui.css`'e paylaşılan sınıfın iç öğeleri için iki kural eklendi (`.input::-webkit-datetime-edit`, `-fields-wrapper` üst ve alt dolgu 0; `.input::-webkit-calendar-picker-indicator` dolgu ve kenar boşluğu 0); yeni sınıf yok (C2). *neden:* R2 ve AC-2 aynı yüksekliği şart koşuyor; düzeltme bileşene değil sınıfa yazıldığı için uygulamadaki **bütün** paylaşılan sınıflı tarih ve ay kutuları 2 piksel kısalır (servis formu, gider formu ve öteki tarih alanları dahil); kanıtta `gider-formu` bunun örneğidir. Sınıfsız istisnalar (belge formları, Finans çubuğu) etkilenmez.

---

## Acceptance Criteria

**Tarih girişi**

- **AC-1.** Tarih kutusu çağıran hiçbir görünüm vermeden uygulamanın giriş kutusu biçiminde çizilir.
- **AC-2.** Tarih kutusu **aynı formdaki bir metin kutusuyla** yan yana karşılaştırılır (aynı kap, aynı yazı büyüklüğü bağlamı) ve şu özellikler eşittir: yükseklik, kenarlık genişliği ve rengi, köşe yuvarlaması, yazı büyüklüğü, dolgu, zemin. Yükseklik `getBoundingClientRect()` ile, ötekiler `getComputedStyle` ile ölçülür; yükseklik farkı yarım pikselden küçüktür (gerçek yerleşimde ölçülür).
- **AC-3.** Kaynakta tarih kutusuna satır içi görünüm yazan çağrı kalmamıştır (tarama; gerekçeli istisnalar sayılıdır).
- **AC-4.** Diğer Gelirler'in "Yeni Gelir" formundaki tarih kutusu öteki form tarih kutularıyla aynı ölçülerdedir.
- **AC-5.** Satıştan İade penceresinin ve iade geri ödemesi formunun tarih kutuları da aynı ölçülerdedir.
- **AC-6.** Devre dışı tarih kutusu devre dışı metin kutusuyla aynı görünür ve görünümü paylaşılan `:disabled` kuralından gelir; satır içi koşullu zemin kalmamıştır.
- **AC-7.** Tarih değeri yazarken imleç kaçmaz; dışarıdan gelen değer yalnız odak dışındayken yansır.
- **AC-8.** Takvim simgesi ve tarih biçimi bugünkü gibidir.
- **AC-9.** Çubuk içine gömülü tarih ve ay girişleri bugünkü görünümünü korur; istisna listesi tam yollu, sayılı ve her satırı tarih mi ay mı olduğunu söyler.
- **AC-10.** Tarih-saat girişi de aynı biçimi taşır.

**Ay girişi**

- **AC-11.** Kâr ve Vergi dönem formunda başlangıç ayı seçiciyle girilir.
- **AC-12.** Bitiş ayı seçiciyle girilir.
- **AC-13.** Ay alanının girdi türü `month`'tur (tarayıcı penceresinin içeriği ölçülemez).
- **AC-14.** Seçilen değer `YYYY-AA` biçiminde kaydedilir ve alan boşaltılınca form durumu boş dizge tutar.
- **AC-15.** Boş bırakılan ay motorun bugünkü `AY_HATASI` metnini verir.
- **AC-16.** Başlangıcı bitişten sonra olan dönem bugünkü hata metnini verir.
- **AC-17.** On iki ayı aşan dönem bugünkü hata metnini verir.
- **AC-18.** Düzenleme kipinde kayıtlı aylar seçicide dolu gelir.
- **AC-19.** Dönem türü değişimi ay alanlarına dokunmaz (bugünkü davranış).
- **AC-20.** Ay seçici tarih kutusuyla aynı ölçülerdedir.
- **AC-21.** Kaynakta ham ay girdisi yalnız tek bileşende geçer (tarama; gerekçeli istisnalar sayılıdır).
- **AC-22.** Kapanmış dönemde düzenleme formu açılmaz (spec öncesiyle aynı).

**Koruma**

- **AC-23.** `karVergi` motoru değişmemiştir (tarama) ve dönem formunun hata metinleri spec öncesiyle aynıdır (ekran testi); motor için altın dosya üretilmez.
- **AC-24.** Kaydedilen dönem gövdesi bu spec'ten önceki ile birebir aynıdır.
- **AC-25.** Kayıt gövdeleri, veri bölümleri, ayarlar ve izinler değişmemiştir (tarama).
- **AC-26.** Sözlükte iki kural R18'deki başlıklarla yazılıdır ve örneklerinin atfettiği satırda kuralın anahtar dizgisi (`className="input"` ya da `AyInput`) geçer.
- **AC-27.** Değişen ekranlar karanlık temada da doğru çizilir.

**QA turu kriterleri (2026-12-08)**

- **AC-28.** Satır içinde duran tarih kutularının genişliği saran kaptan gelir; kutuya satır içi genişlik yazılmamıştır ve bulunduğu çubuk ya da satır taşmaz (gerçek yerleşimde ölçülür).
- **AC-29.** Ay bileşeni `src/components/ui.jsx`'te tanımlıdır, gider dosyası onu yeniden dışa verir ve Kâr ve Vergi onu `ui`'dan alır (tarama).
- **AC-30.** Kâr ve Vergi'nin iki ay alanının etiketi girdiye bağlıdır.
- **AC-31.** Devre dışı ay alanı devre dışı tarih kutusuyla aynı görünür.
- **AC-32.** Üretim formunun iki tarih kutusu paylaşılan kenarlık ve köşe değerlerini taşır.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** (jsdom ya da Electron) sütunu var.
- [ ] Her kriterin testi ya da kanıt kaydı var (AC-27 kanıt raporuyla karşılanır, plan eşlemesinde "Kanıt"); test adı `AC-<n>: <metin>` taşıyor.
- [ ] Ölçü kriterleri (AC-2, AC-4, AC-5, AC-20, AC-28) gerçek yerleşimde ölçüldü: **tek** Electron dosyası `tests/yerlesim-0173.test.js` ile ve o dosya `vite.config.js`'in Electron listesine eklendi (yoksa CI'ın Electron işinde koşmaz).
- [ ] Satır içi görünüm ve ham ay girdisi taramaları yeşil; istisnalar (çubuk içi dört çağrı + belge formunun ortak biçimi) tam yollu ve sayılı.
- [ ] Kaydedilen dönem gövdesi (AC-24) spec öncesi koddan üretilen altın dosyayla geçti; motor tarafı (AC-23) taramayla ve hata metinleriyle doğrulandı.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0173-piksel-raporu.json` ve taban raporu `docs/evidence/0173-taban-piksel-raporu.json`); değişen ekranlar sayıldı, `beklenen: "degisti"` artı onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi.
- [ ] Bulgunun üç kutusunu (Diğer Gelirler, Satıştan İade, iade geri ödemesi) ve iki denetim kaydı ekranını çizen kanıt ekranlarının varlığı denetlendi, eksik olanlar eklendi.
- [ ] Sözlüğe iki kural R18'deki başlıklarla yazıldı ve **kendi** örnek doğruluğu denetimi geçti; var olan `tasarim-kaynak` denetimi bu kuralları kapsamıyor (spec 0172 ile aynı denetim paylaşılabilir).
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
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
