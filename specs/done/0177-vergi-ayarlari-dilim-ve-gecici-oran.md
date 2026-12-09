# 0177 — Vergi Ayarları: dilim silme ve geçici vergi oranının kendi alanı

| | |
|---|---|
| **Durum** | Tamamlandı (commit `67f97a7a`; plan `specs/done/0177-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-09 plan turu, Karar 33–42) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-09: 32 bulgu (6 Bloklayıcı / 12 Önemli / 14 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 4 (dilim sırasının kullanıcıya bırakıldığı, sıfırın reddedildiği, oran kuralında ondalık sınırı olduğu, boş tarifede geçici hesabın çalışacağı) |
| **Etkilenen alanlar** | `src/components/settings/SettingsVergi.jsx` (oran tablosu formu, dilim satırı, yeni alan, özet satırı), `src/lib/karVergi.js` (`tabloDogrula`, `vergiHesapla`'nın şahıs kapısı, yeni tarihli oran okuyucusu, `geciciOranYok` metni, `ilkDilim`'in kalkması), `src/components/karvergi/VergiBlogu.jsx` (uygulanan oran ibaresi); spec 0175'in testleri ve `CLAUDE.md`'nin 0175 bölümü |
| **Bağımlı spec'ler** | 0167 (Kâr ve Vergi, vergi ayarları), 0175 (geçici vergi dönemi) |

---

## Intent

Takım Yöneticisi'nin iki isteği, ikisi de Vergi Ayarları ekranında.

Birincisi bir kusur: şahıs tarifesine "Dilim Ekle" ile eklenen dilim **kaldırılamıyor**. Form yalnız ekleme düğmesi taşıyor; yanlışlıkla eklenen ya da mevzuat değişince gereksiz kalan bir dilimden kurtulmanın tek yolu bütün tabloyu silip yeniden girmek.

İkincisi bir karar değişikliği. Spec 0175, geçici vergi oranını ayrı bir alan yapmak yerine **şahıs tarifesinin ilk diliminin oranından** okudu; gerekçesi 217 seri no'lu tebliğin "tarifenin ilk gelir dilimine uygulanan oran" ifadesi ve aynı sayıyı iki kez sormama isteğiydi. Takım Yöneticisi bu bağın kalkmasını istiyor: geçici vergi oranı ileride tarifenin ilk diliminden ayrışabilir ve o gün geldiğinde uygulama yeni bir sürüm beklemeden doğru hesaplamalıdır.

Bu istek 0167'nin kendi ilkesiyle tutarlı: oran mevzuat parametresidir, kullanıcı girer, kodda sabit yoktur. 0175'in bağı kurduğu yerde de aynı risk vardı; bağ kanunun bugünkü hâline dayanıyordu, kanun değişirse sessizce yanlış hesaplardı.

**QA turunda iki bölümün birbirini kestiği görüldü (2026-12-09).** Şahıs hesabının ilk kapısı tarifenin dolu olmasını istiyor; bütün dilimler kaldırıldıktan sonra geçici oran dolu olsa da hesap hiç çalışmıyor, yani A ile B birlikte uygulandığında boş tarifeli tablo geçici dönemi sessizce hesapsız bırakıyordu (R8/2). Dört iddia da düzeltildi: doğrulayıcı dilimleri üst sınıra göre **sıralıyor** (R6, X2), sıfır bugün **geçerli** bir orandır (AC-18), oran kuralında **ondalık sınırı yok** (R12) ve göç yapılmadığı için güncellemeden sonra **açık** geçici dönemlerin vergisi kaybolacak (R14/2). Üstüne bir sessiz kusur kapısı açıldı: sınırsız dilim kaldırılabildiği için en üst matrah hiç vergilenmeyebilir (R3/2).

---

## Requirements

### A. Dilim silinebilir

- **R1.** Şahıs tarifesindeki her dilimin yanında onu kaldıran bir düğme bulunur. Düğme spec 0176'nın satır içi işlem düğmesi kuralına uyar: **yalnız simge**, `title` ve erişilebilir ad, komşu düğmeyle 6 piksel aralık. Ölçüm: aynı dosyadaki Düzenle ve Sil düğmeleri bugün metinli, yani biçim yazılmazsa üçüncü bir düğme stili doğar.
- **R1/2.** Dilim satırının ızgarası **üçüncü bir sütun** alır, satır **alt kenardan** hizalanır ve düğme `Field`'in on dört piksellik alt boşluğunu taklit eden bir sarmalayıcıya alınır. Ölçüm: satır bugün iki sütunlu (`"200px 140px"`) ve hücreler `Field` taşıyor; etiketsiz hücredeki düğme o alt boşluk yüzünden giriş kutularıyla hizalanmaz (spec 0172'nin sözlüğe yazdığı kural, tam bu kusur için yazıldı).
- **R1/3.** Düğmenin erişilebilir adı `"<n>. dilimi kaldır"` (aynı dosyadaki "… tablosunu sil" deseni), ipucu metni "Kaldır"dır.
- **R2.** Kaldırma yalnız formdaki satırı düşürür; kayıt "Kaydet" ile kalıcı olur, "Vazgeç" ile eski tabloya dönülür.
- **R3.** Bütün dilimler kaldırılabilir; tarifesi boş bir tablo kaydedilebilir ve bu **yıllık dönem için** "oran girilmemiş" anlamına gelir (bugünkü boş tablo davranışı). Geçici dönem bundan etkilenmez, çünkü oranını kendi alanından okur (R8/2).
- **R3/2.** Tarifede **üst sınırı boş dilim kalmazsa** engellemeyen bir uyarı gösterilir: o sınırın üstündeki matrah vergilenmez. Kayıt engellenmez (bugünkü doğrulama da engellemiyor). Ölçüm: doğrulayıcı üst sınırı boş **birden çok** dilimi reddediyor ama **hiç** olmamasını engellemiyor; kademeli hesap kalan matrahı son dilimin sınırında bırakıyor, yani kaldırma yeni bir sessiz hesap kusuru kapısı açıyor.
- **R4.** Kaldırılan dilimden sonraki dilimlerin **değerleri** korunur; etiketlerin sıra numaraları yeniden sıralanır (etiketler satırın konumundan türüyor) ve bu beklenen davranıştır.
- **R5.** "Dilim Ekle" düğmesinin bugünkü davranışı değişmez.
- **R6.** **Formdaki** sıra kullanıcının girdiği sıradır ve kaldırma onu değiştirmez; **kaydedilen** tabloda dilimler bugünkü gibi üst sınıra göre sıralanır (sınırsız dilim sonda) ve bu kurala dokunulmaz. Ölçüm: doğrulayıcı kaydettiği tabloda dilimleri sıralıyor, bu 0175'in kendi kriteriydi ve kademeli hesap dilimleri sırayla yürüdüğü için sıralama taşıyıcı; "sıra kullanıcıya bırakılmış" iddiası QA turunda düzeltildi.

### B. Geçici vergi oranı kendi alanında

- **R7.** Oran tablosuna **"Geçici vergi oranı (%)"** alanı eklenir; kayıt alanının adı `geciciOran`, tarihli okuyucusu `geciciVergiOrani(ayar, gun)`'dur (`temettuStopaji` ile `temettuStopajOrani`'nın ikizi; tarihli tablo seçimini okuyucu yapar, R11 böylece kendiliğinden gelir).
- **R7/2.** Alan doğrulayıcının dönüşüne temettü stopaj oranıyla **aynı koşulla** eklenir (boşken anahtar hiç yazılmaz) ve form kurucusu onu kayıttan forma taşır. Ölçüm: doğrulayıcı kaydı baştan kuruyor ve yalnız tanıdığı anahtarları yazıyor, yani bu yazılmazsa girilen oran kaydedilince sessizce düşer.
- **R7/3.** Alanın yeri şahıs tarifesi bloğunun altı, "Dilim Ekle" düğmesinden sonra ve kurum bloğundan öncedir; genişliği temettü stopaj oranı alanıyla aynıdır.
- **R7/4.** Alanın altında engellemeyen bir ipucu durur: "Geçici vergi döneminde matrahın tamamına bu oran uygulanır" (spec 0175'in tek oran kuralını kullanıcıya söyler).
- **R8.** Geçici vergi dönemi hesabı bu alanı okur; şahıs tarifesinin ilk dilimiyle bağı kalkar.
- **R8/2.** Şahıs hesabının **ilk kapısı dönem türüne göre ayrılır:** geçici dönemde ölçüt **geçici oran alanının** dolu olmasıdır ve tarifeye hiç bakılmaz, yıllık dönemde bugünkü gibi tarifenin dolu olmasıdır. Ölçüm: bugün kapı `tarife dolu mu` diye soruyor ve geçici dalı o kapıdan **sonra** geliyor, yani tarifesi boş tabloda (R3) geçici oran dolu olsa da hesap çalışmaz ve kullanıcı yıllık dönemin neden metnini görür.
- **R8/3.** `ilkDilim` fonksiyonu **silinir** (spec 0175'in "ilk dilim en küçük üst sınırlı dilimdir" kararı bu spec'le kalkıyor); spec 0175'in onu doğrudan sınayan iki testi ve adını arayan taraması da kaldırılır. Ölçüm: `src` içindeki tek çağıranı bu bağdı, yani bağ kalkınca ölü koda düşer.
- **R8/4.** Kâr ve Vergi ekranının "uygulanan oran" ibaresi (spec 0175 R6) oranın nereden okunduğunu söylemeyi sürdürür ama adresi değişir: "şahıs tarifesinin ilk dilimi" yerine "vergi ayarlarındaki geçici vergi oranı".
- **R9.** Alan boşsa geçici dönemde vergi hesaplanmaz ve nedeni yazılır; uygulama hazır oran getirmez, ilk dilimden türetmez. Metin de değişir: bugünkü `geciciOranYok` *"Şahıs tarifesinin ilk diliminin oranı girilmemiş…"* diyor ve dolu tarifeye bakan kullanıcıya ne istendiğini anlatmaz; yeni metin "Geçici vergi oranı girilmemiş; geçici vergi hesaplanmadı. Oran Ayarlar › Firma › Vergi Ayarları'ndan girilir." olur (bugünkü `oranYok` metninin adres cümlesiyle aynı desen).
- **R10.** Yıllık dönemin hesabı değişmez: şahıs tarifesi kademeli olarak aynen uygulanır.
- **R11.** Oran tarihlidir: hangi tablo geçerliyse onun geçici vergi oranı kullanılır (bugünkü tarihli tablo seçimi).
- **R12.** Alan 0 ile 100 arasındadır ve tarifedeki oran alanlarıyla **birebir aynı** kuraldan geçer; ayrı bir ondalık basamak sınırı **konmaz**. Ölçüm: bugünkü oran kuralı yalnız aralığa bakıyor, ondalık sınırı yok; yeni bir sınır koymak iki alanı ayrıştırır ve spec'in kendi tutarlılık gerekçesini bozar (gerçekten isteniyorsa tarifedeki oranlara da uygulanmalı ve o ayrı bir iştir).
- **R13.** Kayıtlı tablo kartının özet satırı geçici vergi oranını da yazar: satır şahıs tarifesi satırından sonra, temettü stopaj oranı satırının hemen üstünde durur, kimliği `vergi-gecici-orani`'dir ve boşken bugünkü yüzde biçimleyicisinin boş karşılığını yazar (temettü satırının bugünkü davranışı).

### C. Ortak

- **R14.** Var olan kayıtlarda alan **boş doğar**; göç yapılmaz ve eski tablolardan değer türetilmez.
- **R14/2.** Bunun sonucu açıkça yazılıdır: **açık** (kapanmamış) geçici dönemler alan doldurulana kadar **vergisiz görünür** ve ekranda R9'un nedeni çıkar. Alan boşken geçici dönem **kapatılamaz**: geçici oranın yokluğu kapatmayı engelleyen nedenlerdendir (plan turu Karar 33). Bu bilinen sınırdır ve sürüm notunda durur. Ölçüm: bugün açık geçici dönem oranı tarifenin ilk diliminden okuyup hesaplıyor, yani güncellemeden sonra rakam kaybolur.
- **R15.** Kapanmış vergi dönemlerinin donmuş rakamları değişmez.
- **R16.** Kurum rejiminin hesabı bu spec'te değişmez.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Kodda oran sabiti yoktur** (0167 ilkesi): yeni alan boş bırakılabilir ve boşken hesap yapılmaz; hiçbir varsayılan değer koda yazılmaz. Tarama **spec 0175'in bugünkü oran sabiti taraması**dır ve yeni alanı da kapsar; ikinci bir tarama yazılmaz.
- **C2.** **Tek okuma yolu:** geçici vergi oranı yalnız R7'nin tarihli okuyucusundan okunur; ekranlar ve öteki motorlar kendi oranını türetmez. Taramanın kapsamı: `src` altında geçici oranı tarifeden türeten kod (`ilkDilim`, tarifenin ilk elemanını okuyan erişim) yasaktır ve okuyucu adıyla sayılıdır.
- **C3.** **0175'in bağı kaldırılır, kuralı kalır:** geçici dönemde şahıs rejiminde matrahın tamamına **tek oran** uygulanması kuralı aynen sürer; değişen yalnız oranın nereden okunduğudur.
- **C4.** Ayarın veri biçimi genişler, bozulmaz: bugünkü tablolar yeni alan olmadan da okunur ve yıllık hesapları değişmez.
- **C5.** Yeni veri bölümü, yeni izin ve yeni sunucu kuralı yoktur; alan bugünkü `vergiAyarlari` nesnesinin içinde yaşar.
- **C6.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C7.** **Spec 0175'in iki maddesi kalkar, kuralı kalır:** o spec'in "yeni ayar alanı yok, oran ilk dilimden okunur" kısıtı ile oranın adresini yazan iki maddesi ("oran ilk diliminin oranıdır", "ilk dilim en küçük üst sınırlı dilimdir") bu spec'le düşer; R1'in tek oran kuralı ve mahsup kuralları aynen sürer. 0175'in ters çevrilen test beklentileri "spec 0177 ile" notuyla güncellenir (uygulamanın bugünkü deseni).

### KAPSAM DIŞI

- **X1.** Kurum rejimi için ayrı geçici vergi oranı alanı — *neden:* kurumda geçici ile yıllık hesap arasında yapısal fark yok (ikisi de kazanç türü oranlarıyla), şahısta ise var (kademeli tarifeye karşı tek oran). Kurumda ihtiyaç doğarsa ayrı iş.
- **X2.** Üst üste binen dilimlerin denetlenmesi — *neden:* doğrulayıcı dilimleri **zaten** üst sınıra göre sıralıyor (QA turunda ölçüldü, R6) ve binişme denetimi ayrı bir iştir; bu bulgu yalnız silme eksikliği.
- **X3.** Geçmiş dönemlerin yeni oranla yeniden hesaplanması — *neden:* kapanmış dönem donmuştur (R15); açık dönem zaten canlı hesaplanır.
- **X4.** Oran tablosunun tamamının kopyalanarak yeni tarihle açılması — *neden:* kolaylık isteği, ayrı iş.
- **X5.** Mevzuat oranlarının uygulamayla birlikte gelmesi — *neden:* 0167'nin temel kararı; uygulama hazır oran getirmez.

---

## Context

**Form yalnız ekleme biliyor.** `SettingsVergi.jsx:81` dilim ekleme düğmesini çiziyor:

```jsx
<Btn small variant="ghost" onClick={() => setForm(p => ({ ...p, sahis: [...p.sahis, { ustSinir: "", oran: "" }] }))}>
  <Icon name="plus" size={13} /> Dilim Ekle</Btn>
```

Karşılığında bir kaldırma yolu yok. Doğrulayıcı (`tabloDogrula`) tamamen boş dilimleri (üst sınırı ve oranı birlikte boş olanları) kayıt sırasında zaten eliyor, yani kullanıcı eklediği satırın iki alanını da boşaltırsa satır kaydedilmiyor; "Dilim Ekle"nin eklediği satır da iki alanı boş doğduğu için bugün bile kaydedilmiyor. Ama bu gizli bir davranış: ekranda satır duruyor, kullanıcı onu kaldırdığını göremiyor ve dolu bir dilimi kaldırmanın yolu yok. İki mekanizma kaldırma eklendikten sonra **çakışmaz:** biri satırı formdan düşürür, öteki kayıtta eler. "Vazgeç"in eski tabloya dönmesi de bugünkü form davranışıdır (form durumu kayıttan kurulur), yeni bir iş değil.

**Doğrulayıcının iki kuralı bu işi doğrudan etkiliyor.** Her dilimin **oranı zorunlu** (üst sınırı boş bırakılabilen yalnız bir dilim var) ve kaydedilen tabloda dilimler **üst sınıra göre sıralanıyor**, sınırsız dilim sona alınıyor. Sıralama 0175'in kendi kriteriydi ve kademeli hesap dilimleri sırayla yürüdüğü için taşıyıcı; bu yüzden R6 formdaki sıra ile kaydedilen sırayı ayırır ve X2 sıralamayı kapsam dışı bırakmaz. Üst sınırı boş dilimin **hiç** olmaması engellenmiyor, oysa kademeli hesap kalan matrahı son dilimin sınırında bırakıyor: sınırsız dilim kaldırılırsa en üst matrah hiç vergilenmez ve bu yüzden R3/2 engellemeyen bir uyarı yazıyor.

**0175 oranı tarifenin ilk diliminden okuyor.** Geçici dönemde şahıs rejimine girildiğinde motor tarifenin en küçük üst sınırlı diliminin oranını (`ilkDilim`) tek oran olarak uyguluyor; oran boşsa hata metni *"Şahıs tarifesinin ilk diliminin oranı girilmemiş; geçici vergi hesaplanmadı."* Bu bağ bugün doğru sonuç veriyor, çünkü 217 seri no'lu tebliğ geçici vergi oranını tarifenin ilk gelir dilimine bağlıyor. `ilkDilim`'in `src` içindeki **tek çağıranı** bu bağ, yani bağ kalkınca fonksiyon ölü koda düşer ve silinir (R8/3).

**İki bölüm bugünkü kapıda kesişiyor.** Şahıs dalının **ilk** satırı tarifenin dolu olmasını istiyor ve geçici dalı o kapıdan sonra geliyor; yani R3 ile bütün dilimler kaldırıldıktan sonra geçici oran dolu olsa da hesap çalışmaz ve kullanıcı yıllık dönemin neden metnini görür. Kapı bu yüzden dönem türüne göre ayrılır (R8/2).

**Oran kuralının iki ölçümü.** Bugünkü kural yalnız aralığa bakıyor: **sıfır geçerli** bir orandır (hata metni de "0 ile 100 arasında olmalı" diyor) ve **ondalık basamak sınırı yok**. Bu yüzden AC-18 sıfırı reddetmez ve R12 yeni bir ondalık sınırı koymaz.

**Bağın riski.** Kanun iki oranı ayırırsa (ki geçici verginin dönem sayısı 2022'de üçe indi, 2025'te dörde döndü, yani bu alanda değişiklik sık) uygulama sessizce yanlış hesaplar: kullanıcı tarifeyi günceller, geçici vergi oranı da onunla birlikte değişir ve kimse fark etmez. Ayrı alan bu bağı koparır ve mevzuat değişiminde uygulamanın güncellenmesini gerektirmez. Bedeli, aynı sayının bugün iki kez girilmesidir; buna karşılık iki yerde tutulan oranın ayrışma riski doğar. Takım Yöneticisi bu takası bilerek seçti (2026-12-09).

**0175'in hangi kararı değişiyor.** O spec'in C1'i şunu diyordu: *"geçici vergi oranı ayarın bugünkü şahıs tarifesinin ilk diliminden okunur. Vergi ayarları ekranına alan eklenmez."* Bu kısıt kalkıyor. Buna karşılık R1'in kuralı (geçici dönemde şahısta matrahın tamamına tek oran, kademeli tarife değil) ve mahsup kuralları aynen sürüyor; değişen yalnız oranın adresi.

**Ayarın biçimi genişliyor.** Bugünkü tablo `{ from, sahis: [{ ustSinir, oran }], kurum: { genel, ihracat, uretim, asgari }, temettuStopaji }`. Yeni alan `geciciOran` adıyla bu nesnenin kardeşi olarak girer; bugünkü kayıtlarda yok ve yokluğu "girilmemiş" demektir. Yıllık hesap yeni alanı hiç okumadığı için eski tabloların yıllık çıktısı birebir aynı kalır. Doğrulayıcı kaydı baştan kurup yalnız tanıdığı anahtarları yazdığı için alanın hem doğrulayıcının dönüşüne hem form kurucusuna eklenmesi şart (R7/2); eklenmezse girilen oran kaydedilince sessizce düşer.

**Açık dönemler güncellemeden sonra vergisiz kalır.** Göç yapılmadığı için (R14) bugün tarifenin ilk diliminden hesaplanan **açık** geçici dönemler, alan doldurulana kadar vergisiz görünür ve ekranda nedeni çıkar (R14/2). Kapanmış dönemlerin donmuş rakamları değişmez.

### QA turunda ölçülenler (2026-12-09)

Bütün ölçümler `809e93e5` üzerinde, yani spec 0175 uygulandıktan sonraki kodda yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Şahıs dalının kapı sırası | İlk kapı "tarife dolu mu", geçici dalı ondan **sonra**: boş tarifede geçici hesap hiç çalışmaz (B1) |
| B | `tabloDogrula` sıralama | Kaydedilen tabloda dilimler **üst sınıra göre sıralanıyor**, sınırsız dilim sonda (B2) |
| C | Oran kuralı | Yalnız aralığa bakıyor: **sıfır geçerli** ve **ondalık sınırı yok** (B3, B4) |
| D | `geciciOranYok` metni | "Şahıs tarifesinin ilk diliminin oranı girilmemiş…" diyor; yeni alana göre yanlış kalır (B6) |
| E | `ilkDilim` | `src` içindeki tek çağıranı geçici daldaki bağ: bağ kalkınca ölü kod (Ö1) |
| F | `temettuStopaji` deseni | Tablonun kardeşi, boşken yazılmıyor ve kendi tarihli okuyucusu var: yeni alanın emsali (Ö2) |
| G | `tabloDogrula`'nın dönüşü | Kaydı baştan kuruyor ve yalnız tanıdığı anahtarları yazıyor (Ö3) |
| H | Ayarlar ekranının düğmeleri | Düzenle ve Sil bugün **metinli**; kuyrukta 0176 duruyor (Ö4) |
| I | Dilim satırı | İki sütunlu ızgara (`"200px 140px"`) ve hücreler `Field` taşıyor (Ö5) |
| J | `Field`'in alt boşluğu | On dört piksel: etiketsiz hücredeki düğme kutularla hizalanmaz (Ö5, spec 0172'nin kuralı) |
| K | Sınırsız dilim kuralı | **Birden çok** olması yasak, **hiç** olmaması serbest (Ö7) |
| L | Kademeli hesap | Kalan matrahı son dilimin sınırında bırakıyor: sınırsız dilim yoksa en üst matrah vergilenmez (Ö7) |
| M | Özet kartı | Temettü stopaj oranı kendi satırında ve kendi test kimliğini taşıyor: yeni satırın emsali (Ö8) |
| N | Açık geçici dönem | Bugün oranı tarifenin ilk diliminden okuyup hesaplıyor: güncellemeden sonra rakam kaybolur (B5) |
| O | Boş dilim elemesi | Doğrulayıcı üst sınırı ve oranı birlikte boş satırı kayıtta eliyor (K2, K4) |
| P | Form durumu | Kayıttan kuruluyor, yani "Vazgeç" bugün de eski tabloya dönüyor (K1) |
| Q | 0175'in testleri | `ilkDilim`'i doğrudan sınıyor, geçici hesabın ilk dilimden okuduğunu sabitliyor ve bir tarama adını arıyor (Ö11) |
| R | Her dilimin oranı | Doğrulayıcıda **zorunlu**; üst sınırı boş bırakılabilen yalnız bir dilim var (Context) |

### QA turunda verilen kararlar (2026-12-09)

**Bloklayıcı**

1. **Şahıs kapısı dönem türüne göre ayrılır** (R3, R8/2, AC-13, AC-14) — *neden:* iki bölüm birlikte uygulandığında boş tarifeli tablo geçici dönemi sessizce hesapsız bırakıyordu.
2. **Sıralama kuralı doğru yazıldı** (R6, X2, AC-3) — *neden:* yazıldığı gibi okunursa uygulayan kişi sıralamayı kaldırır ve kademeli hesap kırılır.
3. **Sıfır geçerli bir orandır** (AC-18) — *neden:* bugünkü kural onu kabul ediyor, kriteri tersine yazmak ya testi ya kuralı kırar.
4. **Ondalık sınırı konmaz** (R12) — *neden:* yeni sınır iki alanı ayrıştırır ve spec'in kendi tutarlılık gerekçesini bozar.
5. **Açık dönemlerin vergisiz kalması yazıldı** (R14/2, Context, Definition of Done) — *neden:* kullanıcı rakamın kaybolduğunu görecek, bunun bilinçli olduğu yazılı olmalı.
6. **Hata metni değişir** (R9) — *neden:* bugünkü metin dolu tarifeye bakan kullanıcıya ne istendiğini anlatmaz.

**Önemli**

7. **`ilkDilim` silinir** (R8/3) — *neden:* okunmayan bir okuma yolu sonraki geliştiriciye yanlış iz verir.
8. **Alanın adı ve okuyucusu** (R7) — *neden:* ad yazılmadan iki ayrı adla uygulanır ve tarihli okuma iki yerde kurulur.
9. **Doğrulayıcı ve form taşıması** (R7/2) — *neden:* eklenmezse girilen oran kaydedilince sessizce düşer.
10. **Düğmenin biçimi 0176'ya bağlı** (R1) — *neden:* biçim yazılmazsa üçüncü bir düğme stili doğar.
11. **Üçüncü sütunun hizalaması** (R1/2) — *neden:* spec 0172 bu kuralı tam bu kusur için yazdı.
12. **Düğmenin erişilebilir adı** (R1/3) — *neden:* adın varlığı isteniyor, metni de yazılı olmalı.
13. **Sınırsız dilim uyarısı** (R3/2) — *neden:* kaldırma yeni bir sessiz hesap kusuru kapısı açıyor.
14. **Özet satırının yeri ve kimliği** (R13) — *neden:* yeri yazılmazsa her turda başka yere konur.
15. **Bağın koptuğunu kanıtlayan ölçüm** (AC-15, AC-25) — *neden:* asıl kanıt ilk dilim değişince geçici verginin değişmemesidir.
16. **Kıyasın kapsamı** (AC-21, Definition of Done) — *neden:* kapsamı yazılmayan kıyas neyi koruduğunu söylemez.
17. **0175'in kalkan maddeleri** (C7, Definition of Done) — *neden:* o spec'in testleri ve belgesi bu spec'le çelişecek.
18. **Sürüm notuna üç cümle** (Definition of Done) — *neden:* kullanıcı rakamın neden kaybolduğunu ve nereye gireceğini bilmeli.

**Küçük**

19. **"Vazgeç" bugünkü davranış** (Context) — *neden:* yeni iş sanılmasın.
20. **İki eleme mekanizması çakışmıyor** (Context) — *neden:* biri formdan düşürür, öteki kayıtta eler.
21. **Doğrulayıcının kuralları Context'e** (Context) — *neden:* sıralama ve oran zorunluluğu bu işi doğrudan etkiliyor.
22. **Boş eklenen satır bugün de kaydedilmiyor** (Context) — *neden:* R5'in "davranış değişmez" vaadi ölçülebilir olsun.
23. **Etiket numaraları yeniden sıralanır** (R4) — *neden:* beklenen davranış yazılı olmalı.
24. **Alanın formdaki yeri** (R7/3) — *neden:* yeri yazılmayan alan her turda başka yere konur.
25. **Alanın ipucusu** (R7/4) — *neden:* tek oran kuralını kullanıcıya söyler.
26. **Ekran ibaresinin adresi** (R8/4) — *neden:* 0175'in ibaresi ilk dilimi anıyor.
27. **C2'nin tarama kapsamı** (C2) — *neden:* kapsamı yazılmayan tarama boş bir onay kutusudur.
28. **C1 aynı taramayı kullanır** (C1) — *neden:* ikinci bir oran sabiti taraması gereksiz.
29. **AC-7'nin metni adıyla** (AC-7) — *neden:* hangi neden metni beklendiği yazılı olmalı.
30. **AC-22'nin ölçüsü** (AC-22) — *neden:* ölçüsü yazılmayan koruma kriteri doğrulanamaz.
31. **Değişen kanıt ekranları** (Definition of Done) — *neden:* sayılmayan ekran çekilmez.
32. **Eşleme tablosuna koşucu sütunu** (Definition of Done) — *neden:* kriterlerin bir kısmı motor testinde ölçülür.

### Plan turunda verilen kararlar (2026-12-09)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0177-uygulama-plani.md`). Ölçümler `8cc92bda` üzerinde.

33. **Geçici oran eksikken dönem kapatılmaz** (R14/2 düzeltildi) — `vergisizKapatilabilirMi` bugün yalnız oran tablosunun yokluğunu ve yürürlük öncesini kabul ediyor; `geciciOranYok` kapatmayı engelleyen nedenlerden kalır. *neden:* güncellemeden sonra alanı doldurmayı unutan kullanıcı geçici dönemi sessizce vergisiz dondururdu; kurum oranı eksikliği de bugün kapatmayı engelliyor (emsal).
34. **Dilim satırı 0172'nin satır paylaşımıyla hizalanır** (R1/2'nin yöntemi değişti) — dilim satırı etiket, kutu ve hata için üç satırı paylaşan ızgaradır (`subgrid`), düğme kutunun satırında durur. *neden:* alt kenardan hizalamada bir alanda hata metni çıkınca kutu yukarıda kalır, düğme kayardı.
35. **Düğmenin biçimi sözlükteki 0172 kuralından** (R1) — 0176 taslakta; kural sözlükte zaten yazılı: `Btn small`, çöp simgesi 12, `danger`, `title="Kaldır"`, `aria-label="<n>. dilimi kaldır"`. Dilim satırında komşu düğme yok; AC-29'un "komşu" yarısı düğme ile oran kutusu arasındaki ızgara aralığı (10 px) olarak Electron'da ölçülür. Kayıtlı kartın metinli düğmeleri 0176'nın işidir.
36. **AC-21'in kart metni yeni satır ayıklanarak karşılaştırılır** — R13 satırı boşken de "—" yazdığı için kartın metni değişmek zorunda; kıyas `vergi-gecici-orani` satırını ayıklar, öteki satırlar birebir.
37. **Sınırsız dilim uyarısı dolu dilimlerden hesaplanır** (R3/2) — kayıtta elenecek tamamen boş satırlar sayılmaz (form düzenlemede sona boş satır ekliyor), tamamen boş tarifede uyarı çıkmaz (R3); uyarı yalnız formda, `UyariSeridi` "uyari" ailesiyle.
38. **Okuyucu iki katlı** (C2, R7) — hesap seçilmiş tablodan `geciciOranOf(tablo)` ile okur; `geciciVergiOrani(ayar, gun)` aynı yardımcıyı `oranTablosuSec` üstünden çağırır. Tarama: `src` altında `.geciciOran` okuması yalnız `karVergi.js`'te ve formun kendi alanında; `ilkDilim` ve `sahis[0]` erişimi yasak.
39. **0175'in verisi geçici oranla güncellenir** — `0175-veri.js`'in ayarına bugünkü ilk dilim oranı (15) `geciciOran` olarak girer; 0175'in motor testleri ve tebliğ örneği aynı rakamla geçer, altın yenilenmez, kıyasta yalnız donmuş görüntüdeki `oranTablosu.geciciOran` ayıklanır. `ilkDilim`'in iki testi kalkar, AC-4 yeni metinle, AC-8 yeni ibareyle, AC-9 tersine döner.
40. **Kanıt verisi geçici oranla** — kanıt aracındaki geçici dönem ekranlarının verisine aynı oran (15) girer, bu ekranlarda yalnız ibare değişir; "geçici oran girilmemiş" ekranı ayrıca çekilir.
41. **Eski metin kıyasları ve içe alma bekçileri yenilenmez** — bu spec'in eklediği metin ve adlar `tests/fixtures/0177-ayikla.js` ile ayıklanır (0178 deseni).
42. **Kapanmış dönemler** — donmuş görüntü oran tablosunu olduğu gibi sakladığı için yeni kapanışta `geciciOran` da donar; kapanmış dönem yeniden hesaplanmaz (AC-22), değişiklik gerekmez.

Kapsam dışı gözlem: `tabloDogrula` hata anahtarlarını elenmiş dilim sırasıyla veriyor, form satır sırasıyla gösteriyor; ortada boş satır varsa hata yanlış satırın altına düşebilir. Bu spec'te dokunulmaz.

### QA turu karar kaydı (2026-12-09)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Kapı dönem türüne göre | R3, R8/2, AC-13, AC-14, AC-26 |
| 2 | Bloklayıcı | Sıralama kuralı | R6, X2, AC-3 |
| 3 | Bloklayıcı | Sıfır geçerli | AC-18 |
| 4 | Bloklayıcı | Ondalık sınırı yok | R12 |
| 5 | Bloklayıcı | Açık dönemler vergisiz | R14/2, Context, Definition of Done |
| 6 | Bloklayıcı | Hata metni değişir | R9, AC-13 |
| 7 | Önemli | `ilkDilim` silinir | R8/3, AC-27 |
| 8 | Önemli | Alanın adı ve okuyucusu | R7, AC-17 |
| 9 | Önemli | Doğrulayıcı ve form taşıması | R7/2, AC-28 |
| 10 | Önemli | Düğmenin biçimi | R1, AC-29 |
| 11 | Önemli | Üçüncü sütunun hizalaması | R1/2, AC-30 |
| 12 | Önemli | Erişilebilir ad | R1/3, AC-8 |
| 13 | Önemli | Sınırsız dilim uyarısı | R3/2, AC-31 |
| 14 | Önemli | Özet satırı | R13, AC-19 |
| 15 | Önemli | Bağın koptuğu ölçümü | AC-15, AC-25 |
| 16 | Önemli | Kıyasın kapsamı | AC-21, Definition of Done |
| 17 | Önemli | 0175'in kalkan maddeleri | C7, Definition of Done |
| 18 | Önemli | Sürüm notu | Definition of Done |
| 19 | Küçük | Vazgeç bugünkü davranış | Context |
| 20 | Küçük | İki eleme çakışmıyor | Context |
| 21 | Küçük | Doğrulayıcının kuralları | Context |
| 22 | Küçük | Boş satır bugün de düşüyor | Context, AC-9 |
| 23 | Küçük | Etiket numaraları | R4 |
| 24 | Küçük | Alanın yeri | R7/3, AC-10 |
| 25 | Küçük | Alanın ipucusu | R7/4, AC-32 |
| 26 | Küçük | İbarenin adresi | R8/4 |
| 27 | Küçük | C2'nin kapsamı | C2, AC-23 |
| 28 | Küçük | C1 aynı tarama | C1, AC-23 |
| 29 | Küçük | AC-7'nin metni | AC-7 |
| 30 | Küçük | AC-22'nin ölçüsü | AC-22 |
| 31 | Küçük | Kanıt ekranları | Definition of Done |
| 32 | Küçük | Koşucu sütunu | Definition of Done |

---

## Acceptance Criteria

**Dilim silme**

- **AC-1.** Her dilim satırının yanında kaldırma düğmesi vardır.
- **AC-2.** Kaldırma o satırı formdan düşürür.
- **AC-3.** Kalan dilimlerin **değerleri** korunur ve kayıt bugünkü sıralama kuralından (üst sınıra göre, sınırsız dilim sonda) geçer.
- **AC-4.** Kaydedilince kaldırılan dilim tabloda yoktur.
- **AC-5.** "Vazgeç" kaldırmayı geri alır; kayıtlı tablo değişmez.
- **AC-6.** Bütün dilimler kaldırılıp kaydedilebilir ve tarife boş kalır.
- **AC-7.** Tarifesi boş tabloda yıllık dönem bugünkü `KZ_METIN.oranYok` metnini verir.
- **AC-8.** Kaldırma düğmesi erişilebilir ad taşır.
- **AC-9.** "Dilim Ekle" davranışı değişmemiştir: eklediği satır iki alanı boş doğar ve kaydedilmez.

**Geçici vergi oranı**

- **AC-10.** Oran tablosu formunda geçici vergi oranı alanı vardır.
- **AC-11.** Geçici dönemde şahıs hesabı bu alandaki oranı uygular.
- **AC-12.** Matrahın tamamına tek oran uygulanır; kademeli tarife uygulanmaz.
- **AC-13.** Alan boşsa geçici dönemde vergi hesaplanmaz ve R9'un yeni neden metni yazılır (metin tarifeyi anmaz).
- **AC-14.** Tarifenin ilk dilimi doluyken bile, geçici oran alanı boşsa vergi hesaplanmaz.
- **AC-15.** Geçici oran ile ilk dilim oranı farklı girilirse hesap geçici oranı kullanır.
- **AC-16.** Yıllık dönemde şahıs hesabı kademeli tarifeyle yapılır ve spec öncesiyle birebir aynıdır.
- **AC-17.** Tarihli tablo seçimi geçici oran için de geçerlidir.
- **AC-18.** Negatif, yüzden büyük ve belirsiz değerler bugünkü oran kuralıyla reddedilir; **sıfır geçerlidir** ve geçici vergi oranı sıfırken hesap sıfır vergi verir.
- **AC-19.** Kayıtlı tablo kartının özet satırı geçici vergi oranını, temettü satırının hemen üstünde ve kendi test kimliğiyle yazar; boşken bugünkü boş karşılığı görünür.
- **AC-20.** Alanı olmayan eski kayıtlar okunur ve yıllık çıktıları değişmez.

**Koruma**

- **AC-21.** Kurum rejiminin hesabı spec öncesiyle birebir aynıdır (kıyas testi, ayıklamasız). Altın **geçici oranı olmayan** veriden üretilir ve kapsam şudur: yıllık dönem tablosu, kurum rejimi, kaydedilen tablo gövdesi ve kartın özet metni. Geçici oranlı ikinci bir veride yeni alan ayıklanarak eski alanların birebir kaldığı ölçülür.
- **AC-22.** Kapanmış dönemin donmuş vergisi ve mahsubu, geçici oran alanı değişse de aynı kalır.
- **AC-23.** Kaynakta geçici vergi oranı sabiti yoktur ve geçici oranı tarifeden türeten kod kalmamıştır (spec 0175'in bugünkü oran sabiti taraması ile C2'nin taraması).
- **AC-24.** Yeni veri bölümü, yeni izin ve yeni sunucu kuralı eklenmemiştir (tarama).

**QA turu kriterleri (2026-12-09)**

- **AC-25.** İlk dilimin oranı değiştiğinde geçici dönemin vergisi değişmez (bağın koptuğunun kanıtı).
- **AC-26.** Tarifesi boş, geçici oranı dolu tabloda geçici dönem hesaplanır; yıllık dönem bugünkü neden metnini verir.
- **AC-27.** Kaynakta tarifenin ilk dilimini seçen fonksiyon kalmamıştır.
- **AC-28.** Girilen geçici oran kaydedilir ve düzenlemede forma geri gelir; boş bırakılınca kayıtta anahtar oluşmaz.
- **AC-29.** Kaldırma düğmesi yalnız simge gösterir, ipucu taşır ve komşu düğmeyle arasında boşluk vardır.
- **AC-30.** Kaldırma düğmesi dilimin giriş kutularıyla aynı hizada durur (gerçek yerleşimde ölçülür).
- **AC-31.** Tarifede üst sınırı boş dilim kalmadığında uyarı gösterilir ve kayıt engellenmez.
- **AC-32.** Yeni alanın altında tek oran kuralını söyleyen ipucu görünür.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** (motor testi, jsdom ya da Electron) sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Kıyas testi (AC-16, AC-20, AC-21) spec öncesi koddan üretilen altın dosyayla geçti: altın geçici oranı olmayan veriden (ayıklamasız), ikinci veri geçici oranlı ve yeni alan ayıklanmış.
- [ ] AC-30'un hizalaması gerçek yerleşimde ölçüldü (jsdom yerleşim yapmaz); ölçüm var olan bir Electron yerleşim dosyasına eklendi, yenisi açılmadı.
- [ ] Oran sabiti taraması yeşil.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0177-piksel-raporu.json` ve taban raporu `docs/evidence/0177-taban-piksel-raporu.json`); Vergi Ayarları ekranı `beklenen: "degisti"` artı onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi.
- [ ] Değişen ekranlar sayıldı ve kanıt aracında çizildi: oran tablosu formunun üç hâli (dilimli, bir dilimi kaldırılmış, tarifesi boş), yeni alanın dolu ve boş hâli, sınırsız dilim uyarısının görüldüğü hâl ve kayıtlı tablo kartının özet satırı.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] `CLAUDE.md`'nin 0175 bölümü güncellendi: geçici vergi oranı artık kendi alanından okunuyor; o spec'in yeni alanı yasaklayan kısıtı ile oranın adresini yazan iki maddesi düştü ve `ilkDilim` kalktı.
- [ ] Spec 0175'in ters çevrilen test beklentileri "spec 0177 ile" notuyla güncellendi (`ilkDilim`'in iki testi ve adını arayan tarama).
- [ ] Sürüm notu yazıldı: geçici vergi oranı ayrı alandan girilir; **açık geçici dönemlerin vergisi alan doldurulana kadar hesaplanmaz** ve ekranda nedeni çıkar; kapanmış dönemler değişmez; alan **tarihlidir**, yani her oran tablosunda ayrıca girilir.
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
