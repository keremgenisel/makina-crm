# 0164 — Yatırım teşvik belgeli satışta KDV istisnası

| | |
|---|---|
| **Durum** | Tamamlandı (commit `bbead1a9`; plan `specs/done/0164-uygulama-plani.md`) |
| **Revizyon** | 2 (2026-12-03 QA turu) |
| **Sahip** | Analist yazdı; geliştirme: Claude |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-03: 29 bulgu (4 Bloklayıcı / 10 Önemli / 15 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (kapının çağrı sayıları, `ui.jsx`'in kapıyı çağırdığı, rapor detay tablosunun metin sütunu için hazır desen olduğu) |
| **Etkilenen alanlar** | Müşteriler (makina satışı ve liste), Müşteri detayı (Extra Kalıp, zaman çizelgesi), Anasayfa (borçlu firma), Bayiler, Finans, Aylık Faaliyet Raporu, Giderler ve Finans'ın KDV Karşılaştırması kartı, Dışa Aktarma; saf motorlar `utils.satisKdvBolumu`, yeni `lib/kdvIstisnasi.js`, yeni yaprak `lib/satisTipi.js`, `aylikRapor.js`, `giderKdv.js`, `gider.kdvKarsilastir`, `satisTevkifat.js` |
| **Bağımlı spec'ler** | 0079 (tevkifatlı satış), 0114 (ihraç kayıtlı), 0116 (ihraç ibaresi kalktı), 0095 (ücretsiz yedek parça) |

---

## Intent

Yatırım teşvik belgesi olan müşteri, satın aldığı makinanın faturasını KDV'siz istiyor; kanun bu hakkı veriyor ve fabrika bu satışı yapmak zorunda. Bugün uygulamada KDV'siz satılan bir makinayı doğru kaydedecek yer yok: "Faturalı Yurtiçi" seçilirse uygulama KDV'yi kendiliğinden hesaplıyor ve müşterinin borcunu olmayan bir KDV kadar şişiriyor, "Faturasız" seçilirse fatura kesilmiş olduğu hâlde kayıt faturasız görünüyor ve aylık raporun fatura tipi kırılımı yanlış çıkıyor. Bugün bu satışlar ya elle düzeltilerek ya hiç girilmeyerek yürüyor.

İstisna yalnız KDV'yi kaldırır, bedeli kaldırmaz: istisnalı satışın mal bedeli ciroya, fatura tipi kırılımına ve ödenmediyse açık alacağa sıradan faturalı satış gibi girer. Raporun istisna matrahı bir **bilgi** rakamıdır, alacaktan düşülen bir tutar değildir.

Bu iş bittiğinde satış tipi olarak **KDV İstisnalı** seçilebilecek; o satışta uygulamanın hiçbir yerinde KDV doğmayacak (borç, kalan borç, tahsilat, kredi kartı komisyon tabanı, aylık raporun KDV toplamı), satış yine faturalı sayılacak ve aylık raporda muhasebenin beyannamede göstereceği istisna matrahı firma firma listelenecek. Satılan makinanın hangi teşvik belgesiyle istisnalı kesildiği kayıtta duracak, böylece bir inceleme halinde "hangi belgeye dayandık" sorusu uygulamadan cevaplanabilecek.

---

## Requirements

- **R1.** Makina satışında ve Extra Kalıp satışında satış tipi listesinde altıncı bir seçenek bulunur: **KDV İstisnalı**. Seçenek `SatisTipiSecici`'nin ikinci kapı prop'uyla açılır ve varsayılanı **kapalı**dır; ileride eklenen bir form seçeneği kazara açmaz.
- **R1/2.** Satış tipi seçicisinin dört paylaşılan fonksiyonu (`satisTipiSecenekleri`, `satisTipiSecimi`, `satisTipiUygula`, `satisTipiPilStili`) ve üç işaretin alan adı listeleri yeni yaprak modül **`lib/satisTipi.js`**'e taşınır; `ihracKayitli.js` ile `kdvIstisnasi.js` ikisi de ondan beslenir, birbirini içe almaz. `ihracKayitli.js` dört adı yeniden dışa verir, böylece bugünkü yedi çağrı yeri dokunulmaz (spec 0132 `malzeme.js` ile `kur.js` ayrımının ve 0153'ün yeniden dışa verme deseninin emsali).
- **R2.** Seçenek yalnız **faturalı yurtiçi** satışta anlamlıdır. Yurtdışı satış zaten KDV'siz işliyor, faturasız satışta fatura yoktur; iki durumda da seçenek etkisizdir ve işaret kayda yazılmaz.
- **R3.** KDV istisnalı satışta **KDV hiç doğmaz**: faturanın KDV'si sıfırdır, müşteriden tahsil edilecek KDV sıfırdır, kalan borç yalnız mal bedelidir. Mal bedelinin kendisi değişmez: ciro, fatura tipi kırılımı ve açık alacak onu sıradan faturalı satış gibi sayar. Bu, ihraç kayıtlı teslimden (spec 0114) farklıdır: orada fatura KDV'li kesilir ve KDV tecil edilir, burada fatura KDV'siz kesilir.
- **R3/2.** Kapının (`utils.satisKdvBolumu`) istisna dalı `{ toplamKdv: 0, tevkifat: 0, bizKdv: 0, tevkifatli: false, kdvIstisnali: true }` döndürür. Matrah kapıya girmez: çağıran onu `parseMoney(bedel)` ile alır (ihraç kutusunun bugünkü yolu). Tüketiciler "bu kayıt istisnalı mı" sorusunu yalnız `kdvIstisnali` anahtarıyla sorar. `calcKDV` dokunulmaz ve faturanın ham KDV'si olarak kalır (spec 0079 R10); varsayımsal KDV hiçbir yerde saklanmaz ve basılmaz (X5).
- **R4.** İstisnanın dayanağı tektir: **yatırım teşvik belgesi** (KDV Kanunu 13/d). Ekranda seçeneğin yanında bu dayanak yazılıdır; kullanıcı dayanak seçmez.
- **R5.** İstisnalı satışta **teşvik belgesi numarası** kayda girilebilir. Zorunlu değildir: boş bırakılırsa kayıt engellenmez, formda engellemeyen bir uyarı çıkar.
- **R5/2.** Belge numarasının sınırları: değer kırpılır, en çok **50 karakter**, biçim denetimi **yoktur** (C11), aynı numara birden çok satışta serbesttir ve beklenen durumdur (bir belge birçok makinayı kapsar), boş değer kayda yazılmaz (C5).
- **R5/3.** Uyarı `Ipucu` ile çizilir, `HataMetni` ile değil (spec 0015 kırmızı `role="alert"` metnini hata için ayırdı); istisnalı seçili ve numara boş olduğu sürece görünür, kayıt düğmesini engellemez.
- **R6.** KDV istisnası, KDV tevkifatı ve ihraç kayıtlı teslim aynı kayıtta birlikte bulunamaz. Biri seçilince ötekilerin alanları temizlenir; üçü birlikte bir kayda yazılmak isterse kayıt reddedilir ve nedeni söylenir.
- **R6/2.** Reddin tek fonksiyonu `kdvIstisnasiDogrula(form, saleType)`'dır: istisna artı tevkifat ve istisna artı ihraç kayıtlı çakışmalarını **iki ayrı metinle** reddeder. Dört yazıcıda doğrulama zincirinin **başına** konur (`kdvIstisnasiDogrula(...) || satisTevkifatDogrula(...) || ihracKayitliDogrula(...)`), yani en dar kural önce sınanır ve ret metni deterministik olur.
- **R6/3.** Okuma da deterministiktir: eski ya da elle üretilmiş veride iki işaret bir arada bulunursa `satisKdvBolumu`'nun **istisna dalı ihraç dalının önünde** sınanır. İki dalın parası aynıdır (tahsil edilecek KDV sıfır), fark yalnız rozet ve rapor kutusudur.
- **R7.** Satış tipi istisnalı olmaktan çıkarsa (başka bir tip seçilirse) istisna işareti ve belge numarası kayıttan silinir.
- **R7/2.** Silme yalnız **kayda** uygulanır; formun belge numarası anahtarı temizlenmez, böylece yanlış tip seçip geri dönen kullanıcı numarayı yeniden yazmaz. Kapı kapalıyken değer kayda hiç girmediği için veri kirlenmez.
- **R8.** Ücretsiz verilen satışta (spec 0095) istisna işareti anlamsızdır ve yazılmaz: ücretsiz teslimde fatura bedeli yoktur.
- **R9.** İstisnalı satış listelerde kendi rozetiyle görünür: müşteri detayının zaman çizelgesinde satış olayında ve Extra Kalıp satırında. Rozet belge numarası girilmişse onu da yazar.
- **R9/2.** Rozet ve pil **mor** ailededir (`pur700` metin, `purBg` zemin; ikisi de `theme.js` `TOKENS`'ta tanımlı, yeni token açılmaz, spec 0030 kuralı). Tevkifatın mavisi ve ihraç kayıtlının teali ile karışmaz (spec 0114 Karar 23 emsali); `tasarim-kontrast`'a rozet ve pil için birer satır eklenir.
- **R10.** Müşteri listesinin Fatura sütunu ve Makina Geçmişi'nin satış pili istisnalı makinada "KDV İstisnalı" yazar ve R9/2'nin mor tonunu taşır. İki ekran da seçimi `satisTipiSecimi`'nden, rengi `satisTipiPilStili`'nden okur, kendi renk tablosunu yazmaz.
- **R11.** Müşteri detayında istisnalı makinanın KDV miktarı sıfır gösterilir ve nedeni yazılır; Kalan Borç kartında KDV'nin neden borca girmediği tek satırla söylenir.
- **R11/2.** "KDV Miktarı" hücresinin bugünkü koşulu (`bizKdv > 0` ya da ihraç dalında `toplamKdv > 0`) istisnalı satışta sağlanmaz, çünkü R3/2 ile iki rakam da sıfırdır. Koşula istisna dalı eklenir ve hücre sıfırı nedeniyle birlikte yazar; "veri girilmemiş" ile "KDV yok" ayrımı korunur.
- **R12.** Aylık Faaliyet Raporu'nda, o ayda istisnalı teslim varsa kendi kutusu basılır: teslim adedi, istisna matrahı ve firma firma detay (firma, tür, tarih, matrah, teşvik belgesi numarası). İstisnalı teslim yoksa kutu hiç basılmaz.
- **R12/2.** İstisnalı kayıt **fatura tipi kırılımında kendi satırına** düşer ("KDV İstisnalı"); `FT_SIRA` "Faturalı Yurtiçi", "İhraç Kayıtlı", "KDV İstisnalı" ve kalan üç tip olarak genişler. Genişletilmezse `ftSirali`'nın süzmesi istisnalı kaydı kırılımdan sessizce düşürür, net ve adet hiçbir satırda görünmez (spec 0114 Karar 44'ün emsali). Aynı karar "Satılan makinalar" detayının `faturaTipi` alanını da "KDV İstisnalı" yapar.
- **R12/3.** Teslim adedinin sayım anahtarı 0114 ile aynıdır: makina `"m"+id`, Extra Kalıp `"k"+(batchId ?? id)`, yani **bir fatura bir teslimdir**.
- **R12/4.** İstisna matrahının kaynağı makinada `faturaBedeli`, Extra Kalıp'ta `ucret`'tir (`fabrikaSatisBedeli` değil; ihraç kutusunun bugünkü yolu): beyannamede gösterilecek matrah faturanın tutarıdır. Fatura bedeli girilmemiş istisnalı satış kutuda sıfır matrahla sayılır.
- **R12/5.** Detay tablosunun metin sütunu için hazır desen yoktur: `detayEkle` yalnız para alanı biriktirir ve `detaySirali` onları yayar. Belge numarası için isteğe bağlı **metin alanı** eklenir (sayım anahtarı başına ilk dolu değer kazanır; bir makina ya da bir parti tek anahtar olduğu için çakışma doğmaz); metin para sözlüğüne konmaz, yoksa yayılım bozulur ve 0114'ün kıyas altınları kirlenir.
- **R13.** Aynı kutuda, istisnanın **tam istisna** olduğu yazılıdır: bu teslim için yüklenilen KDV indirilmeye devam eder, indirim yetmezse iade hakkı doğar. Rapor bir iade tutarı hesaplamaz, yalnız bu kuralı yazar.
- **R14.** Raporda, belge numarası girilmemiş istisnalı teslim varsa sayısı yazılır; böylece muhasebe eksik belgeleri görür. Sayaç R12/5'in metin alanıyla aynı turda birikir, ikinci bir geçiş yapılmaz.
- **R15.** Finans ve Giderler'in KDV Karşılaştırması kartında istisnalı teslim varsa bilgi satırı çıkar: dönemin istisna matrahı ve "bu matrah için KDV hesaplanmaz, yüklenilen KDV indirilmeye devam eder" notu. Satır farka eklenmez.
- **R15/2.** Satır **yalnız TL** okur (`kdvKarsilastir`'ın seçenek nesnesine `istisnaMatrahiTL` eklenir; `ertelenenKdvTL` emsali) ve kartın bugünkü dört bilgi satırı gibi `> 0` koşuluyla çizilir. Döviz cinsinden istisna matrahı yalnız rapor kutusunun kendi para birimi kovalarında görünür. `kdvObjTopla` zinciri değişmez (0079 ve 0114'ün rakamları riske girmez).
- **R16.** Aynı kartta, istisnalı teslim varken fark eksiye düşerse (devreden KDV) bunun istisnadan kaynaklanabileceği ve iade hakkı doğurduğu tek satırla söylenir.
- **R17.** İstisnalı satış kredi kartıyla tahsil edilirse komisyon tabanı KDV'siz bedeldir; ödeme tutarının mal ve KDV olarak ayrıştırılmasında KDV payı sıfırdır (`tahsilKdvOrani` istisna dalında sıfır döner).
- **R17/2.** Kart tabanı deseni `satisTevkifat.js`'in dört fonksiyonunu kapsar: `tabanKaydi`, `kartTabanIsaretle`, `etkinEtiket`, `anlikEtiket`. Anlık görüntünün alanı **`istisnaTaban: true`**, etiketi **`"istisna"`**dır ve istisna dalı dördünde de ihraç dalının önünde sınanır. Kart uyarısının metni kavram adı taşımayan tek cümleye çevrilir ("Kredi kartı komisyonu eski KDV tabanıyla hesaplanmış ve kayıtlı hâliyle kalır."), böylece üç kavramın üçünde de doğru olur.
- **R17/3.** Kart özetinin KDV satırının etiketi düzeltilir: tahsil oranı sıfırken bugün "Tahsil edilen KDV (%20, tevkifat düşülmüş)" basılıyor, yani gerekçe yanlış yazılı (aynı kusur bugün ihraç kayıtlı satışta da var). Koşul üçe çıkar ve tahsil oranı sıfırken nötr "Tahsil edilen KDV" basılır. Bu bilinçli bir görünüm değişikliğidir: kanıt kaydına `beklenen: "degisti"` ve onay satırıyla girer.
- **R18.** Dışa aktarmanın müşteri ve Extra Kalıp raporlarına iki sütun eklenir: KDV istisnası (evet/boş) ve teşvik belgesi numarası. İstisnasız kayıtta ikisi de boştur. Sütunlar satırın **sonuna**, 0114'ün iki sütununun arkasına eklenir.
- **R18/2.** Mevcut sütunlar değişmez (0114 emsali): "Satış Tipi" `normalizeSaleType` ile "Faturalı Yurtiçi" yazar, "KDV" `tahsilEdilecekKdv` ile sıfır yazar; ayrım yalnız yeni iki sütunda görünür. Kayıt gerçekten faturalı yurtiçi olduğu için (C1) sütunu değiştirmek Excel'i okuyan muhasebenin alışkanlığını ve istisnasız kıyası bozar.
- **R19.** Extra Kalıp satışında istisnalı seçildiğinde, kalıbın teşvik belgesi eki listede yer alması gerektiğini söyleyen engellemeyen bir not çıkar.
- **R19/2.** Extra Kalıp formu çok satırlıdır: işaret ve belge numarası **form düzeyindedir** ve partinin bütün kalıp satırlarına aynı yazılır (`satisTevkifatUygula`'nın bugünkü kuralı). Parti tek faturadır, satır başına ayrı istisna fatura gerçeğiyle çelişir.
- **R20.** Kayıtlı eski satışlar değişmez: işaret kullanıcı girdikçe doğar, geçmiş kayıtlara hiçbir şey yazılmaz.
- **R21.** İstisnalı satışı olmayan bir veride uygulamanın bütün çıktıları (ekran, rapor, dışa aktarma, kayıt gövdesi) bu spec'ten önceki hâliyle birebir aynıdır.
- **R22.** Güncellenmemiş bir bilgisayar istisna işaretini tanımaz ve o kaydı düzenlerse işareti düşürür; bu durumda KDV yeniden doğar ve borç şişer. Bu yüzden sürüm notu önce sunucu bilgisayarının, sonra bütün istemcilerin güncellenmesini ve güncelleme bitene kadar istisnalı satış girilmemesini söyler.
- **R23.** Aylık raporun "KDV ÖZETİ" bölümünün genel dipnotu ("Yalnızca Faturalı Yurtiçi işlemler KDV doğurur…") **değişmez**; istisnalı teslim varken onun yanına koşullu bir dipnot basılır: bu teslimlerin matrahı yukarıdaki toplama KDV katmaz, tutarı için kendi kutusuna bakılır (spec 0114'ün `IHRAC_KDV_OZETI_DIPNOTU` emsali). Genel cümleyi düzeltmek istisnasız bütün raporların altınını yenilerdi.
- **R24.** Extra Kalıp'ın alan alan kurulan düzenleme formu (`CustomerDetailModal`) işaretle birlikte **belge numarasını da** taşır (`kdvIstisnasiFormu(kayit)` ikisini döndürür). Taşınmayan anahtar dokunulmadan kaydedilen kayıtta silinir (spec 0114 AC-7'nin dersi); belge numarası inceleme kanıtı olduğu için sessizce kaybolması R5'in amacını boşa çıkarır.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Satış tipi listesine beşinci bir değer EKLENMEZ.** `SALE_TYPES` dört değerde kalır. Kayıt "Faturalı Yurtiçi" + ayrı bir istisna işareti olarak tutulur; ekranda altıncı seçenek olarak görünür. Nedeni spec 0114'te ölçülmüş bir derstir: `normalizeSaleType` tanımadığı bir dizeyi sessizce "Faturalı Yurtiçi"ye ya da "Yurtdışı"na indirir, yani beşinci bir satış tipi dizesi güncellenmemiş bir bilgisayarda kaydı sessizce bozar.
- **C2.** **KDV'nin tek kapısı değişmez.** Hesap `utils.satisKdvBolumu` içinde yapılır (bugün üç dal: normal, tevkifatlı, ihraç kayıtlı; dördüncü dal eklenir). Gelir, borç, alacak, tahsilat, kart tabanı ve rapor bu kapıdan geçtiği için bir ekran daha KDV kuralı yazmaz. **Dönüş nesnesinin anahtar kümesi dala göre değişir ve öyle kalır** (normal dal dört anahtar, ihraç dalı iki anahtar daha); korunan şey var olan dalların bugünkü anahtarlarıdır. Dördüncü dalın kümesi R3/2'de yazılıdır ve her tüketici istisnayı yalnız `kdvIstisnali` ile sorar.
- **C3.** **İşaretin ve belge numarasının tek yazıcısı olur.** Alanları her kayıtta silen, yalnız kapı açıkken yazan tek bir fonksiyon bulunur (spec 0114'ün `ihracKayitliUygula` emsali). `{ ...eski, ...yeni }` biçiminde birleştirme yapan düzenleme yolları alanı bu fonksiyondan geçirir.
- **C4.** **Üç kavram ayrıdır ve karıştırılmaz** (spec 0114 C4'ün genişletilmiş hâli): tevkifatta KDV'nin bir kısmını alıcı beyan eder, ihraç kayıtlıda KDV'nin tamamı tecil edilir, istisnada KDV hiç hesaplanmaz. Üçünün alanları, rozetleri, rapor kutuları ve kart satırları ayrıdır.
- **C5.** Kapalı değer kayda yazılmaz: işaret kapalıyken ve belge numarası boşken kayıt gövdesinde anahtar bulunmaz (sunucunun değişiklik karşılaştırması yokluk ile `null`'ı ayırır).
- **C6.** Yeni kalıcı alanlarda **dört nokta kuralı** uygulanır (`SCHEMA_SQL` + `applyColumnMigrations` + `INSERT` + `SELECT`) ve `db-roundtrip` testine eklenir.
- **C7.** **Yeni izin yoktur.** İstisna işaretini yazmak satışın kendisini yazmakla aynı yetkidir; sunucunun bölüm eşlemesi ve eylem izinleri değişmez. Bu durum spec'te açıkça yazılıdır.
- **C8.** Hesap React'sız saf motorda kalır; ekran yalnız gösterir. İstisna metinleri (dayanak ibaresi, rozet, kart, rapor, dışa aktarma, ret metinleri) tek bir saf modülde (`lib/kdvIstisnasi.js`) toplanır, bileşenlerin içine yazılmaz; paylaşılan seçici fonksiyonları R1/2 gereği `lib/satisTipi.js`'te durur.
- **C9.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C10.** Aynı rakamı üreten Finans ve Aylık Faaliyet Raporu aynı motor çağrısından beslenir (spec 0114 C9 emsali; Finans ile raporun ayrışması bu projede iki kez hata oldu).
- **C11.** **Mevzuat hesabı uygulamaya yazılmaz.** Uygulama istisnanın şartlarını denetlemez: alıcının belgesi olup olmadığını, makinanın belge eki listede bulunup bulunmadığını, listedeki miktarın aşılıp aşılmadığını ve faturanın belge tarihinden sonra kesilip kesilmediğini kullanıcı ve muhasebe bilir. Uygulama yalnız kullanıcının seçimini kaydeder ve rakamları ona göre üretir.
- **C12.** Ad tuzağı: yeni işaretin adı gider tarafındaki `kdvYonu` (KDV dâhil/hariç giriş, spec 0071) ve `tevkifatli` ile karıştırılmaz; gider motoruna bağlanmaz.
- **C13.** **Dairesel içe aktarma yasağı.** `kdvIstisnasi.js` ile `ihracKayitli.js` birbirini içe almaz (R1/2). Spec 0133'te ölçülmüş tuzak: döngüde modül düzeyinde okunan ad `undefined` gelir ve doğrulama sessizce çalışmaz. Kaynak taraması iki yönü de sabitler.
- **C14.** Arayüz kanıtı zinciri tamamlanır: belge numarası alanını çizen yeni bileşenin kaydı `docs/evidence/kanit-eslemesi.json`'a girer (`tasarim-kaynak.test.js` `tasarim.jsx` kullanan her dosya için bunu ister; `SatisTevkifatAlani.jsx`'in kaydı emsaldir), rozet ve pil `tasarim-kontrast`'a eklenir, R17/3'ün bilinçli görünüm değişikliği `beklenen: "degisti"` ve onay satırıyla kaydedilir. `KartTaksitAlani.jsx` `tasarim.jsx`'i içe almadığı için eşleme kapsamı dışındadır; R17/3'ün kanıtı yalnız raporda (`kalip-formu-0164-kart-ihrac`). R17/2'nin nötr uyarısı `SatisTevkifatAlani.jsx` altında iki `degisti` kaydıyla (triyaj bulgu 1).

### KAPSAM DIŞI

- **X1.** Yedek parça satışı ve servis — *neden:* 13/d "makine ve teçhizat teslimi" der; yedek parça ve sarf malzemesi kapsam dışıdır, montaj ve kurulum hizmetinin kapsamı ise kaynakların çeliştiği bir alandır. Seçenek bu iki formda hiç görünmez. İstenirse ayrı spec'le açılır.
- **X2.** Sanayi sicil belgesi dayanağı (KDV Kanunu Geçici Madde 39) — *neden:* son uzatma 21.12.2022 tarihli 6583 sayılı Cumhurbaşkanı Kararı ile 31.12.2024'e kadardı ve uzatılmadı; bugün böyle bir istisna uygulanamaz. İleride geri gelirse dayanak listesi bir satır uzatılarak karşılanır.
- **X3.** Teklif ve proforma çıktısına istisna ibaresi basmak — *neden:* spec 0116 emsali (ihraç kayıtlı ibaresi müşteri istemediği için kaldırıldı); fatura muhasebede kesiliyor ve istisna ibaresini oraya onlar yazıyor.
- **X4.** Teşvik belgesi eki makine listesinin uygulamada tutulması ve satılan makinanın listeyle karşılaştırılması — *neden:* liste uygulamada yok, müşteri başına belge eki liste yönetmek kendi başına bir iştir ve bugün kimse istemiyor.
- **X5.** "İstisna olmasaydı ne kadar KDV doğardı" rakamının raporlanması — *neden:* beyan için gereksiz (beyannamede istisna matrahı ve yüklenilen KDV gösterilir, hesaplanan KDV gösterilmez) ve müşteri o KDV'yi zaten indirecekti, yani vazgeçilmiş bir gelir değil.
- **X6.** KDV iade talebinin takibi, iade dosyası ve yüklenilen KDV listesi — *neden:* muhasebenin işi; uygulama yüklenilen KDV'yi teslim bazında izlemiyor.
- **X7.** e-fatura istisna kodunun (308) kayda yazılması ya da basılması — *neden:* uygulama fatura kesmiyor; kodu muhasebe kendi programında giriyor.
- **X8.** Ödeme planı, taksit ve vade tarafı — *neden:* istisna yalnız bedelin KDV'sini etkiler, ödemenin kendisini etkilemez.
- **X9.** Gider tarafı, yani fabrikanın satın aldığı makinaların KDV'si — *neden:* ayrı kavram; bu spec yalnız bizim kestiğimiz satış faturasını konu alır.
- **X10.** İstisna tutarının yıllık ya da belge bazlı sınır denetimi — *neden:* sınır belge eki listedeki miktardır, o da X4 gereği uygulamada yok.
- **X11.** Teşvik belgesi numarasının genel aramada aranması — *neden:* spec 0114 ihraç işaretini aramaya eklememişti ve istisna sorgusu muhasebenin işidir; eklemek `GlobalSearch`'ün kategori kümesini ve spec 0149'un eşleşme nedenini genişletir.
- **X12.** 2. el devirde (`saveNewOwner`) işaretin ve belge numarasının temizlenmesi — *neden:* kayıt tasarım gereği **fabrikanın ilk satışını** temsil eder (devir yeni kayıt açmaz, yalnız sahip bilgisi değişir) ve o fatura gerçekten istisnalıydı; işaret kayıtta kalır, rozet yeni sahibin adının yanında görünür. Bilinen sınır: aylık rapor `isResale` kayıtlarını satışlardan elediği için istisnalı satıldığı ay devredilen makina kutuya hiç girmez (spec 0002'den beri bilinen ayrışma).
- **X13.** Aylık raporun KDV ÖZETİ bölümündeki genel dipnot cümlesinin düzeltilmesi — *neden:* R23 koşullu dipnotla çözüyor; genel cümleyi değiştirmek istisnasız bütün raporların altın dosyalarını yeniler.

---

## Context

Bugünkü davranış ve tuzaklar, kodda ölçüldü.

**Satış tipi dört değerdir ve KDV yalnız bir tipte doğar.** `src/lib/constants.js:177` dört değeri sabitler. `src/lib/utils.js` `calcKDV` ilk satırında `if (!isFaturali(saleType) || !isYurtIci(saleType)) return 0;` yazar: yurtdışı ve faturasız satışta KDV zaten sıfırdır. Yani bu spec'in yeri yalnız **faturalı yurtiçi**dir ve ihracatın KDV'sizliği için yeni bir şey gerekmez.

**KDV'nin tek kapısı `satisKdvBolumu`'dur** (`src/lib/utils.js`): bugün üç dal döndürüyor, ihraç dalı `{ toplamKdv: toplam, tevkifat: 0, bizKdv: 0, tevkifatli: false, ihracKayitli: true, ertelenenKdv: toplam }`. Kapının tüketicileri 2026-12-03'te yeniden ölçüldü (QA turu, Ö10; spec'in ilk rakamları `satisKdvBolumu`'na değil `tahsilEdilecekKdv` ailesine aitti ve birkaçı sapıyordu). `satisKdvBolumu` **doğrudan** 8 dosyada ve 10 kez çağrılıyor; `satisKdvBolumu` ile `tahsilEdilecekKdv`, `tahsilKdvOrani` ve `ihracKayitliEtkinMi` birlikte sayıldığında dosya başına: `Finance.jsx` 18, `Dashboard.jsx` 18, `aylikRapor.js` 15, `SimpleDealers.jsx` 9, `deriveCustomerDetail.js` 9, `satisTevkifat.js` 5, `MachineTimeline.jsx` 5, `CustomerDetailModal.jsx` 5, `SettingsExport.jsx` 4, `satisTahsilat.js` 3, üç satış formu 3'er, `printTemplates.js` 2 (ikisi de servis formu çıktısında, X1 gereği kapsam dışı). **`ui.jsx` kapıyı hiç çağırmaz**: oranları `kdvOrani` ve `tahsilKdvOrani` prop'larıyla formlardan alır. Hiçbir kabul kriteri bu rakamlara bağlanmaz. **Dördüncü dalın `toplamKdv: 0` döndürmesi bu zincirin tamamını kendiliğinden düzeltir**; hiçbir tüketiciye kural yazılmaz. Kardeş kapı `tahsilKdvOrani` kart tabanı ve ödeme ayrıştırması için oran döndürür ve ihraç dalında sıfırdır (spec 0114 R11).

**Spec 0114 bu işin birebir ikizidir ve şablonudur.** `src/lib/kdvIstisnasi.js` yazılırken `src/lib/ihracKayitli.js` deseni izlenir (2026-12-03 ölçümü: modülün adları kaynakta 145 yerde geçiyor, 10 dosya onu içe alıyor; spec'in "35 atıf" rakamı doğrulanamadı): kapı (`ihracKayitliSecilebilirMi`), seçenek listesi (`satisTipiSecenekleri`), kayıttan seçime çevrim (`satisTipiSecimi`), seçimden form anahtarlarına çevrim (`satisTipiUygula`), tek yazıcı (`ihracKayitliUygula`), alan alan kurulan formlar için taşıyıcı (`ihracKayitliFormu`), doğrulama (`ihracKayitliDogrula`) ve bütün ekran metinleri. 0114'ten **daha küçüktür**: ertelenen KDV diye taşınacak bir rakam olmadığı için rozet, kart, rapor ve dışa aktarma tarafı tek rakamla (matrah) çalışır.

**Satış tipi seçicisinin tek tanımı var:** `src/components/SatisTipiSecici.jsx`, seçenekleri `lib/ihracKayitli.js`'ten alır ve `ihracDahil` prop'uyla servis formunda beşinci seçeneği kapatır. Dört çağıranı: `customers/CustomerAddEditForm.jsx:522` (makina, `alan="faturali"`), `PartSaleForm.jsx:147` (Extra Kalıp), `YedekParcaSatisForm.jsx:165` (yedek parça), `ServiceForm.jsx:294` (servis, `ihracDahil={false}`). R1 ve X1 gereği yeni seçenek **yalnız ilk ikisinde** görünür; bunun için seçiciye ikinci bir kapı prop'u gerekir ve varsayılanı **kapalı** olmalıdır, böylece ileride eklenen bir form seçeneği kazara açmaz.

**Tek yazıcının çağrı yerleri hazır:** makina `Customers.jsx:328` (ekleme) ve `:381` (düzenleme), Extra Kalıp `lib/kalipSatisi.js:13` (`kalipSatisOrtak`) ve `:89` (`kalipGuncelle`). Yeni yazıcı bu dört yerde tevkifat yazıcısının arkasına eklenir. Alan alan kurulan düzenleme formu `CustomerDetailModal.jsx:475` (Extra Kalıp) işareti `ihracKayitliFormu` ile taşıyor; yeni işaret de aynı yerde taşınmalı, yoksa dokunulmadan kaydedilen kayıtta silinir (spec 0114 AC-7'nin dersi).

**Formun KDV kutusu motordan beslenir:** `lib/satisTevkifat.js` `satisTevkifatOzeti` özet nesnesini kurar ve ihraç dalında iki anahtar ekler; `src/components/IhracKayitliOzet.jsx` yalnız çizer. İstisna dalı aynı yere eklenir ve kutuda satır sayısı azalır (KDV yok).

**Kart komisyon tabanı işaretle taşınır:** `lib/satisTevkifat.js:45-65` ihraç kayıtlı satışın anlık görüntüsüne `ihracTaban: true` yazar ve geri okurken KDV'siz taban olarak çözer; işaret sonradan açılırsa eski anlık görüntü değişmez ve formda "yeni tabanla hesapla" uyarısı çıkar. İstisna için aynı desen gerekir (R17).

**Aylık rapor kutusu ve detay tablosu hazır desen:** `lib/aylikRapor.js:101-107` `kdvBol` içinde ihraç dalı matrahı ve ertelenen KDV'yi para birimi başına biriktirir, `:601` sonucu `ihracKayitliTeslim` nesnesi olarak yalnız teslim varsa döndürür (yoksa anahtar hiç yok, kıyas testleri buna dayanır). `printTemplates.js:1712-1722` kutuyu ve firma firma detay tablosunu basar. Tanınmayan para birimi Finans'ın kuralıyla TL kovasına düşer (spec 0114 AC-20). **Desen yalnız para için hazırdır** (Ö5): `detayEkle` değerleri `tutarlar[ad]` altında para birimi haritası olarak biriktirir ve `detaySirali` onları yayar, metin alanı yoktur (R12/5). Fatura tipi kırılımı tarafında da bir tuzak var (B1): `ftEkle` tipi `satisTipiSecimi`'nden okur ama `ftSirali` `FT_SIRA.filter(t => map[t])` ile süzer, yani listede olmayan bir tip sessizce düşer (R12/2).

**KDV Karşılaştırması zinciri:** `lib/giderKdv.js` `satisKdvAylar` aynı motor turundan `kdv`, `aliciBeyan` ve `ertelenen` döndürür; `lib/gider.js` `kdvKarsilastir` adlandırılmış seçenekle (`{ ertelenenKdvTL }`) bilgi alanı ekler ve zaten `devreden` alanı döndürür; kart `components/gider/KdvKarsilastirmaKarti.jsx:75-77` bilgi satırını çizer. R15 ve R16 bu üç yere birer satır ekler. **Önemli:** istisna indirilecek KDV'yi azaltmaz (tam istisna), yani istisnalı satış arttıkça kartın farkı eksiye döner ve `devreden` büyür; bu bir hata değildir ve R16 bunu ekranda söyler.

**Veritabanı deseni hazır:** `electron/db.cjs:653-655` tek kolonluk `IHRAC_KAYITLI_COLUMN` ile `ihracYaz` / `ihracOku` çiftini tanımlar (kapalı değer `null` yazılır, okumada gövdeye hiç yazılmaz), `:1264` üç tabloya `ensureColumns` ile ekler, okuma tarafında `customers` (`:1600-1602`) ve `part_sales` (`:1692-1693`) alanı destructuring ile ayırır. Yeni iki alan (işaret INTEGER, belge numarası TEXT) **iki tabloya** eklenir: `customers` ve `part_sales` (X1 gereği `yedek_parca_satis`'e eklenmez). Göç yoktur.

**Sunucu, izin ve birleştirme değişmez:** `customers` ve `part_sales` bölümleri bugünkü izinlerle yazılıyor, alan denetimi (`ALAN_IZINLERI`) yalnız sayılı alanları izliyor ve bu iki alan oraya girmez (C7).

**Mevzuat arka planı (2026-12-03 araştırması, muhasebeden teyit edilmeli).** Dayanak KDV Kanunu 13/d: *"Yatırım Teşvik Belgesi sahibi mükelleflere belge kapsamındaki makina ve teçhizat teslimleri"* vergiden müstesnadır; maddenin devamı *"yatırım teşvik belgesinde öngörüldüğü şekilde gerçekleşmemesi halinde, zamanında alınmayan vergi, vergi ziyaı cezası uygulanarak gecikme faizi ile birlikte tahsil edilir"* der, yani belge ve liste kontrolü satıcının da riskidir (R5'in belge numarası alanının gerekçesi). Kanunun 32. maddesi 13. maddeyi sayar, yani bu **tam istisnadır**: yüklenilen KDV indirilir, indirim yetmezse iade edilir (R13, R15, R16). e-faturada istisna kodu 308'dir ama uygulama fatura kesmediği için kapsam dışıdır (X7). Sanayi sicil belgesine dayanan Geçici Madde 39 istisnası 31.12.2024'te sona erdi ve uzatılmadı (X2).

### QA turunda ölçülenler (2026-12-03)

Bütün ölçümler `4b10d8dd` (v3.65.0) üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Spec'in satır atıfları | `constants.js:177`, `SatisTipiSecici` dört çağıranı (`CustomerAddEditForm:522`, `PartSaleForm:147`, `YedekParcaSatisForm:165`, `ServiceForm:294`), yazıcı yerleri (`Customers.jsx:328`/`:381`, `kalipSatisi.js:13`/`:89`), `CustomerDetailModal.jsx:475`, `satisTevkifat.js:45-65`, `aylikRapor.js:101-107`/`:601`, `printTemplates.js:1712-1722`, `KdvKarsilastirmaKarti.jsx:75-77`, `db.cjs:653-655`/`:1264`/`:1600`/`:1692`: hepsi doğru |
| B | Kapının doğrudan çağrısı | `satisKdvBolumu(` 8 dosyada, toplam 10 çağrı; sarmalayıcı `tahsilEdilecekKdv(` 18 dosyada |
| C | Birleşik çağrı sayıları | Finans 18, Anasayfa 18, `aylikRapor` 15, `printTemplates` 2; spec'in rakamları sapıyordu (Ö10) |
| D | `ui.jsx` | Kapıyı hiç çağırmaz, iki oranı prop olarak alır (`PaymentRowsEditor:227`) |
| E | `calcKDV(` çağrıları | `utils.js` dışında beş çağrı, hepsi ikinci argümanı `100` olan etiket çağrısı (spec 0079 AC-11 taraması geçerli) |
| F | Kapının dönüş şekli | Anahtar kümesi dala göre değişiyor: normal dal dört anahtar, ihraç dalı `ihracKayitli` ve `ertelenenKdv` ile altı (C2'nin "anahtarlar korunur" ifadesi bu yüzden daraltıldı) |
| G | C1'in gerekçesi | `normalizeSaleType("KDV İstisnalı")` sessizce `"Faturalı Yurtiçi"` döndürüyor: beşinci tip dizesi güncellenmemiş bilgisayarda kaydı gerçekten bozardı |
| H | `ftSirali` | `FT_SIRA.filter(t => map[t])`: listede olmayan tip çıktıdan düşer, net ve adet kaybolur (B1) |
| I | Paylaşılan seçici fonksiyonları | Dördü de `lib/ihracKayitli.js`'te; yedi çağrı yeri (`SatisTipiSecici`, `Customers`, `MachineTimeline`, `deriveCustomerDetail`, `aylikRapor` iki yer) |
| J | Formların `onSec` davranışı | `ServiceForm:294` yalnız `faturaTipi`'ni alır (0114 triyajı), öteki üç form bütün anahtarları yayar |
| K | `yedekParcaRec` | Kaydı açık alan listesiyle kurar, formu yaymaz: forma sızan bir `false` anahtar kayda geçmez |
| L | Kart tabanı | `tabanKaydi`, `kartTabanIsaretle`, `etkinEtiket`, `anlikEtiket` dördü de ihraç için birer dal taşıyor (R17/2) |
| M | `KartTaksitAlani.jsx:112` | Tahsil oranı etiket oranından farklıysa "tevkifat düşülmüş" basıyor; bugün ihraç kayıtlı satışta da yanlış (R17/3) |
| N | `detayEkle` | Yalnız para alanı biriktiriyor, metin sütunu için desen yok (Ö5, R12/5) |
| O | `kdvKarsilastir` | Dört konumlu parametre artı seçenek nesnesi; kart dört bilgi satırını `> 0` koşuluyla çiziyor ve yalnız TRY okuyor (R15/2) |
| P | KDV ÖZETİ dipnotu | `printTemplates.js:1872` "Yalnızca Faturalı Yurtiçi işlemler KDV doğurur…": istisnalı ayda yanıltıcı (R23) |
| Q | Müşteri detayı KDV hücresi | Koşul `bizKdv > 0 || (ihracKayitli && toplamKdv > 0)`: R3/2'nin sıfırlarıyla hücre boş kalır (R11/2) |
| R | Kalan borç sırası | `Customers.jsx:388` `kalanBorc`'u yazıcılardan **sonra** yeniden hesaplıyor, yani yeni yazıcı doğru yere eklenirse borç kendiliğinden düzeliyor |
| S | Sunucu (C7) | `ALAN_IZINLERI` `customers`'ı hiç izlemiyor, `partSales`'te yalnız `kargoDurum` var: yeni alanlar sunucu kuralı gerektirmiyor |
| T | Dört nokta emsali | `ihracKayitli` `SCHEMA_SQL`'de (satır 111, 200, 218), `applyColumnMigrations`'ta (`:1264`), INSERT'te ve SELECT'te: dördü tam |
| U | Dışa aktarma kuyruğu | Müşteri ve Extra Kalıp başlıkları 0079'un iki ve 0114'ün iki sütunuyla bitiyor; 0114 kıyası `slice(0, eski.length)` artı "ek sütunlar boş" yöntemini kullanıyor (Ö1) |
| V | 2. el devir | `saveNewOwner` kaydı yerinde güncelliyor, fatura ve KDV alanlarına dokunmuyor: işaret kayıtta kalır (X12) |
| W | Rapor satış kümesi | `satislar = canliMusteriler.filter(c => !c.isResale && ayIci(c.installDate))`: devredilen makina o ayın satışlarından düşer (X12) |
| X | Kanıt zinciri | `docs/evidence/kanit-eslemesi.json` `SatisTevkifatAlani.jsx` kaydını taşıyor; yeni bileşen için de gerekiyor (C14) |
| Y | Tema | `pur700` ve `purBg` `theme.js` `TOKENS`'ta tanımlı: mor rozet için yeni token gerekmiyor (R9/2) |

### QA turunda verilen kararlar (2026-12-03)

**Bloklayıcı**

1. **Fatura tipi kırılımı kendi satırını alır.** İstisnalı kayıt "KDV İstisnalı" satırına düşer, `FT_SIRA` genişler (R12/2) — *neden:* `ftSirali`'nın süzmesi listede olmayan tipi sessizce düşürüyor ve Intent tam olarak bugünkü kırılımın yanlışlığından şikâyet ediyor.
2. **Paylaşılan seçici fonksiyonları yeni yaprak modüle taşınır** (`lib/satisTipi.js`, R1/2, C13) — *neden:* R6 karşılıklı temizlik istediği için iki işaret modülü birbirini içe alırdı ve spec 0133'ün dairesel içe aktarma tuzağı doğrulamayı sessizce bozardı.
3. **AC-40 düzeltildi:** istisna yalnız KDV'yi kaldırır, matrah ciroya ve açık alacağa girer (R3, AC-40, AC-55) — *neden:* eski kriter R3 ile çelişiyordu ve harfiyen uygulanırsa ödenmemiş istisnalı satış alacaktan düşerdi.
4. **Kapının istisna dalının dönüş kümesi sabitlendi** (`toplamKdv: 0` dahil, R3/2, C2) — *neden:* her tüketici istisnayı anahtar adıyla soracak ve `toplamKdv`'nin değeri AC-12 ile X5'in birlikte dayattığı sıfırdır; sıfırın müşteri detayı hücresine etkisi R11/2'de ayrıca çözüldü.

**Önemli**

5. **AC-50'ye üç bilinçli istisna yazıldı** (altıncı seçenek, iki boş dışa aktarma sütunu, kayıt gövdesi değişmez) ve kıyas 0114 AC-30'un yöntemiyle kurulur — *neden:* kriter yazıldığı hâliyle R1 ve R18 yüzünden hiç geçmezdi.
6. **R6'nın reddi tek fonksiyonda ve zincirin başında** (R6/2) — *neden:* üç kavramın ikili çakışmaları çağrı sırasına göre farklı metin üretir ve iki kriter sabitlenemezdi; en dar kural önce sınanırsa kullanıcı kendi seçiminin nedenini okur.
7. **Kart tabanı deseni dört fonksiyonla, alan adı `istisnaTaban`, uyarı metni nötrleştirildi** (R17/2) — *neden:* alan adı ve sıra yazılmazsa iki geliştirici farklı yazar; bugünkü uyarı cümlesi tevkifat dilinde ve istisnalı satışta yanlıştır.
8. **Kart özetinin KDV etiketi düzeltilir** (R17/3) — *neden:* para satırının gerekçesi yanlış yazılı ve düzeltme bugün ihraç kayıtlı satıştaki aynı kusuru da kapatıyor; kapsam dışı bırakılsa istisna onu ikinci kez üretirdi.
9. **Rapor detayına metin alanı mekanizması eklenir** (R12/5) — *neden:* belge numarası para sözlüğüne konursa `detaySirali`'nın yayılımı bozulur ve 0114'ün kıyas altınları kirlenir.
10. **Belge numarasının sınırları yazıldı** (kırpma, 50 karakter, biçim denetimi yok, yinelenme serbest; R5/2) — *neden:* biçimi uygulama bilemez (C11) ve yinelenmeyi engellemek gerçek kullanımı kırar, çünkü bir belge birçok makinayı kapsar.
11. **KDV kartı satırı yalnız TL ve `> 0` koşuluyla** (R15/2) — *neden:* kartın bugünkü dört bilgi satırı bu kuralla çalışıyor, ayrıksı koşul kartı tutarsız yapar ve `kdvObjTopla` zincirine dokunmak 0079 ile 0114'ün rakamlarını riske atar.
12. **Rozet ve pil mor ailede, kontrast kaydıyla** (R9/2, C14) — *neden:* mor bu kavrama tasarım turunda ayrıldı, tevkifatın mavisi ve ihraç kayıtlının teali ile karışmaz ve mevcut token yeni token açmayı gereksiz kılıyor.
13. **KDV ÖZETİ'ne koşullu dipnot eklenir, genel cümle değişmez** (R23, X13) — *neden:* genel cümle istisnalı ayda yanıltıcı ama onu düzeltmek istisnasız bütün raporların altın dosyalarını yeniler.
14. **Ölçüm rakamları düzeltildi ve etiketlendi; hiçbir kritere bağlanmaz** (Context, Ö10) — *neden:* yanlış ölçüm geliştiriciyi `printTemplates`'te olmayan dört çağrıyı aramaya gönderirdi.

**Küçük**

15. **Müşteri detayı KDV hücresine istisna dalı** (R11/2) — *neden:* AC-31 ancak bu dalla karşılanır, sıfırın gösterilmesi "veri girilmemiş" ile "KDV yok" ayrımını korur.
16. **Dayanak ibaresi tek sabit, seçicinin altında `Ipucu`** (R4, C8) — *neden:* C8 metinlerin saf modülde toplanmasını istiyor ve mevzuat ibaresi değişirse tek yer güncellenir.
17. **R5'in uyarısı `Ipucu`** (R5/3) — *neden:* kayıt engellenmediği için kırmızı hata dili yanlış sinyal verir (spec 0015 `HataMetni`'ni hata için ayırdı).
18. **R7 yalnız kayıttan siler, form anahtarı kalır** (R7/2) — *neden:* yanlış tip seçip geri dönen kullanıcı numarayı yeniden yazmaz ve değer kapı kapalıyken kayda hiç girmez.
19. **Okuma sırası: istisna dalı ihraç dalının önünde** (R6/3) — *neden:* iki dalın parası aynı, fark yalnız rozet ve kutu; sıra yazılı olmazsa test yazılamaz.
20. **Dışa aktarmanın mevcut sütunları değişmez** (R18/2) — *neden:* kayıt gerçekten faturalı yurtiçi (C1) ve sütunu değiştirmek muhasebenin alışkanlığını ve istisnasız kıyası bozar.
21. **Teslim adedinin sayım anahtarı 0114 ile aynı** (R12/3) — *neden:* iki kutu aynı ayda aynı mantıkla saysın.
22. **İstisna matrahının kaynağı `faturaBedeli` ve `ucret`** (R12/4) — *neden:* beyannamede gösterilecek matrah faturanın tutarıdır, ciro alanı ayrı kavramdır.
23. **Extra Kalıp'ta işaret form düzeyinde** (R19/2) — *neden:* parti tek faturadır, satır başına ayrı istisna fatura gerçeğiyle çelişir.
24. **2. el devirde işaret kayıtta kalır, aynı ay devredilen makina kutuya girmez** (X12) — *neden:* kayıt tasarım gereği fabrikanın ilk satışını temsil ediyor ve o fatura gerçekten istisnalıydı; `isResale` elemesi 0002'den beri bilinen ayrışmadır.
25. **DoD'nin yazdırma satırı "teklif ve proforma" diye daraltıldı** — *neden:* X3 yalnız o iki belgeyi kapsıyor, genel ifade R12'nin rapor kutusuyla çelişip taramayı imkânsız kılardı.
26. **Kanıt eşlemesi kaydı DoD'ye eklendi** (C14) — *neden:* kayıt olmadan `tasarim-kaynak` testi kırılır, piksel raporu tek başına yetmez.
27. **Etkilenen alanlara Anasayfa ve Bayiler eklendi** — *neden:* ikisi de kapıyı yoğun çağırıyor ve istisnalı satışta kendiliğinden değişiyor; kriter gerektirmese de geliştirici neyin değiştiğini bilmeli.
28. **Belge numarası genel aramada aranmaz** (X11) — *neden:* 0114 ihraç işaretini aramaya eklememişti ve eklemek arama kategorilerini ve 0149'un eşleşme nedenini genişletir.
29. **Extra Kalıp'ın alan alan formu belge numarasını da taşır** (R24) — *neden:* taşınmayan anahtar dokunulmadan kaydedilen kayıtta silinir (0114 AC-7'nin dersi) ve belge numarası inceleme kanıtıdır.

### QA turu karar kaydı (2026-12-03)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Fatura tipi kırılımında kendi satırı, `FT_SIRA` genişler | R12/2, AC-56, AC-57 |
| 2 | Bloklayıcı | Seçici fonksiyonları `lib/satisTipi.js`'e, dairesel içe aktarma yasak | R1/2, C13, AC-58 |
| 3 | Bloklayıcı | Matrah ciroya ve açık alacağa girer | Intent, R3, AC-40, AC-55 |
| 4 | Bloklayıcı | İstisna dalının dönüş kümesi ve `toplamKdv: 0` | R3/2, C2, AC-59 |
| 5 | Önemli | AC-50'nin üç bilinçli istisnası ve kıyas yöntemi | AC-50, AC-60 |
| 6 | Önemli | Tek doğrulayıcı, zincirin başında | R6/2, AC-18, AC-19 |
| 7 | Önemli | Kart tabanı dört fonksiyon, `istisnaTaban`, nötr uyarı | R17/2, AC-17, AC-61 |
| 8 | Önemli | Kart özetinin KDV etiketi nötrleşir | R17/3, C14, AC-62 |
| 9 | Önemli | Rapor detayına metin alanı | R12/5, AC-36, AC-63 |
| 10 | Önemli | Belge numarasının sınırları | R5/2, AC-64, AC-65 |
| 11 | Önemli | KDV kartı satırı yalnız TL ve `> 0` | R15/2, AC-43, AC-66 |
| 12 | Önemli | Mor rozet ve pil, kontrast kaydı | R9/2, C14, AC-67 |
| 13 | Önemli | KDV ÖZETİ'ne koşullu dipnot | R23, X13, AC-68 |
| 14 | Önemli | Ölçüm rakamları düzeltildi | Context (ölçüm C, D) |
| 15 | Küçük | KDV hücresine istisna dalı | R11/2, AC-31 |
| 16 | Küçük | Dayanak ibaresi tek sabit | R4, C8, AC-69 |
| 17 | Küçük | R5 uyarısı `Ipucu` | R5/3, AC-23 |
| 18 | Küçük | Form anahtarı korunur | R7/2, AC-70 |
| 19 | Küçük | Okuma sırası istisna önce | R6/3, AC-71 |
| 20 | Küçük | Mevcut dışa aktarma sütunları değişmez | R18/2, AC-72 |
| 21 | Küçük | Sayım anahtarı 0114 ile aynı | R12/3, AC-73 |
| 22 | Küçük | Matrah kaynağı `faturaBedeli` / `ucret` | R12/4, AC-74 |
| 23 | Küçük | Extra Kalıp'ta form düzeyi | R19/2, AC-75 |
| 24 | Küçük | 2. el devir ve `isResale` sınırı | X12, AC-76 |
| 25 | Küçük | DoD yazdırma satırı daraltıldı | Definition of Done |
| 26 | Küçük | Kanıt eşlemesi kaydı | C14, Definition of Done |
| 27 | Küçük | Etkilenen alanlar genişledi | Başlık tablosu |
| 28 | Küçük | Genel arama kapsam dışı | X11 |
| 29 | Küçük | Alan alan form belge numarasını taşır | R24, AC-77 |


### Plan turu kararları (2026-12-03, Takım Yöneticisi bütün önerileri kabul etti)

| # | Karar | Gerekçe |
|---|---|---|
| 30 | Alan adları: işaret **`kdvIstisnali`** (kapı dönüşündeki anahtarla aynı ad, R3/2), belge numarası **`tesvikBelgeNo`**. | `kdvYonu` ve `tevkifatli` ile karışmaz (C12). |
| 31 | Kapı `utils.js`'te `kdvIstisnaliEtkinMi` olarak da yazılır (0114'ün `ihracKayitliEtkinMi` ikizi); modüldeki `kdvIstisnasiSecilebilirMi` ile eşdeğerliği test sabitler. | `kdvIstisnasi.js` `utils`'i içe aldığı için `utils` onu alamaz. |
| 32 | 50 karakter reddi aynı `kdvIstisnasiDogrula`'nın üçüncü metnidir (kırpmadan sonra ölçülür); formda alanın altında `HataMetni`, kurucular da reddeder. Girdiye `maxLength` konmaz. | Uzunluk gerçek hatadır; `maxLength` yapıştırılan numarayı sessizce keserdi. |
| 33 | `satisTipiUygula` forma `kdvIstisnali: false` da yazar; gövdeye sızmaz çünkü tek yazıcı her çağrıda siler. | 0114'ün `ihracKayitli: false` emsali; gerçek App gövde testiyle sabitlenir. |
| 34 | Ekran metinleri: rozet `KDV İSTİSNALI` (+ ` · Belge <no>`), KDV kutusu üç satır (Matrah, "KDV (istisna, 13/d)" 0, tahsil edilecek fatura toplamı), KDV hücresi "0 · KDV istisnası (13/d)", Kalan Borç satırı "KDV istisnalı fatura: KDV borca girmez."; hepsi `kdvIstisnasi.js`'te tek sabit. | Spec metni bırakmıştı. |
| 35 | R16'nın koşulu R15/2 ile aynı TL ölçütüdür: `istisnaMatrahi > 0 && devreden > 0`. | Yalnız döviz istisnası olan dönemde iki satır da çıkmaz (AC-66 ile tutarlı). |
| 36 | Rapor detayına `detayEkle`'nin isteğe bağlı `metinler` parametresi; `detaySirali` `belgeNo`'yu yalnız `metinler` varken yayar; numarasız sayacı aynı turda numaralı anahtarlar kümesinden çıkarılır. | AC-63 ve R14 (ikinci geçiş yok). |
| 37 | Bayi aracılığıyla Extra Kalıp satışı aynı formu kullandığı için seçenek orada da görünür; Evrak'ın "CRM'e Kaydet" yolu işareti yazmaz (0095 emsali). | Kalıp teslimidir; Evrak'tan gelen satış formdan işaretlenir. |
| 38 | `SATIS_TEVKIFAT_KART_UYARISI`'nın nötrleşmesi istisnasız kıyas verisinde görünmez (yalnız bayrak sonradan açılınca çıkar); eski testlerdeki metin iddiaları "spec 0164 ile" güncellenir. | R17/2. |

---

## Acceptance Criteria

**Seçenek ve kapı**

- **AC-1.** Makina ekleme formunda satış tipi listesi altı seçenek gösterir ve altıncısı "KDV İstisnalı"dır.
- **AC-2.** Extra Kalıp satış formunda satış tipi listesi altı seçenek gösterir.
- **AC-3.** Yedek parça satış formunda satış tipi listesi beş seçenek gösterir (ihraç kayıtlı dahil, KDV istisnalı yok).
- **AC-4.** Servis formunda satış tipi listesi dört seçenek gösterir (ne ihraç kayıtlı ne KDV istisnalı).
- **AC-5.** Satış tipi seçicisinin istisna kapısı verilmediğinde seçenek çizilmez (varsayılan kapalı).
- **AC-6.** "KDV İstisnalı" seçilen kayıt kaydedildiğinde satış tipi "Faturalı Yurtiçi" olarak saklanır; `SALE_TYPES` dizisi dört değerdedir.
- **AC-7.** Kaydı "KDV İstisnalı" olan bir makina formda yeniden açıldığında seçici "KDV İstisnalı" gösterir.
- **AC-8.** Satış tipi "Faturasız Yurtiçi" olan bir kayda istisna işareti yazılmak istenirse işaret kayda girmez.
- **AC-9.** Satış tipi "Faturalı Yurtdışı" olan bir kayda istisna işareti yazılmak istenirse işaret kayda girmez.
- **AC-10.** İstisnalı bir kaydın satış tipi "Faturasız Yurtiçi"ye çevrilip kaydedilirse işaret ve belge numarası kayıttan silinir.
- **AC-11.** Ücretsiz işaretli Extra Kalıp satışında istisna işareti kayda yazılmaz.

**Hesap**

- **AC-12.** İstisnalı makina satışında faturanın KDV'si sıfırdır.
- **AC-13.** İstisnalı makina satışında müşterinin kalan borcu yalnız mal bedelidir (KDV borca girmez).
- **AC-14.** İstisnalı satışta "tahsil edilecek KDV" sıfırdır.
- **AC-15.** İstisnalı satışta ödeme tutarının mal ve KDV olarak ayrıştırılmasında KDV payı sıfırdır.
- **AC-16.** İstisnalı satış kredi kartıyla tahsil edildiğinde komisyon tabanı KDV'siz bedeldir.
- **AC-17.** İstisna işareti sonradan açılan bir makinada daha önce kaydedilmiş kart komisyonu anlık görüntüsü değişmez ve formda yeni tabanla hesaplama uyarısı çıkar; uyarı metni kavram adı (tevkifat, ihraç, istisna) taşımaz.
- **AC-18.** Aynı kayıtta istisna işareti ile tevkifat birlikte bulunursa kayıt reddedilir ve hata metni iki kavramın birlikte olamayacağını söyler.
- **AC-19.** Aynı kayıtta istisna işareti ile ihraç kayıtlı işaret birlikte bulunursa kayıt reddedilir.
- **AC-20.** Formda "KDV İstisnalı" seçilince tevkifat kutusu pasif olur ve nedeni yazılır.
- **AC-21.** Formda "KDV İstisnalı" seçilince kayıtta duran tevkifat alanları temizlenir.

**Belge numarası**

- **AC-22.** İstisnalı satış formunda teşvik belgesi numarası alanı çizilir; istisnalı olmayan satışta çizilmez.
- **AC-23.** Belge numarası boş bırakılan istisnalı satış kaydedilir ve formda engellemeyen bir uyarı görünür.
- **AC-24.** Girilen belge numarası kayda yazılır, kaydın yeniden açılışında alanda görünür.
- **AC-25.** Boş belge numarası kayıt gövdesinde anahtar olarak bulunmaz.

**Ekran**

- **AC-26.** İstisnalı makinanın satış olayı zaman çizelgesinde "KDV İstisnalı" rozetiyle görünür.
- **AC-27.** Belge numarası girilmişse rozet numarayı da yazar; girilmemişse rozet yalnız istisna ibaresini yazar.
- **AC-28.** İstisnalı Extra Kalıp satışı zaman çizelgesinde rozetiyle görünür.
- **AC-29.** Ücretsiz Extra Kalıp satışında istisna rozeti çizilmez.
- **AC-30.** Müşteri listesinin Fatura sütunu istisnalı makinada "KDV İstisnalı" yazar.
- **AC-31.** Müşteri detayında istisnalı makinanın KDV miktarı hücresi sıfır gösterir ve nedenini yazar (hücrenin bugünkü `toplamKdv > 0` koşulu istisna dalıyla genişletilir, R11/2).
- **AC-32.** Müşteri detayının Kalan Borç kartında istisnalı makinada KDV'nin borca girmediğini söyleyen satır çıkar; istisnasız makinada çıkmaz.
- **AC-33.** Extra Kalıp formunda "KDV İstisnalı" seçilince kalıbın teşvik belgesi listesinde yer alması gerektiğini söyleyen not çıkar ve kayıt engellenmez.

**Rapor ve kart**

- **AC-34.** Ayında istisnalı teslim olan Aylık Faaliyet Raporu'nda "KDV İstisnalı Teslimler" kutusu basılır; adet ve istisna matrahı yazar.
- **AC-35.** Ayında istisnalı teslim olmayan raporda bu kutu hiç basılmaz.
- **AC-36.** Kutunun altında firma firma detay tablosu basılır: firma, tür, tarih, matrah ve teşvik belgesi numarası (numara R12/5'in metin alanından gelir).
- **AC-37.** Detay tablosundaki matrahların toplamı kutunun matrahına eşittir.
- **AC-38.** Kutuda tam istisna kuralını (yüklenilen KDV indirilir, yetmezse iade hakkı doğar) söyleyen not basılır.
- **AC-39.** Belge numarası girilmemiş istisnalı teslim varsa kutuda sayısı yazar; hepsinde numara varsa bu satır basılmaz.
- **AC-40.** İstisnalı teslimin **KDV'si** raporun KDV toplamına girmez; matrahı ciro, fatura tipi kırılımı ve açık alacakta sıradan faturalı satış gibi sayılır.
- **AC-41.** USD ve EUR cinsinden istisnalı teslimler kutuda kendi para birimlerinde ayrı ayrı toplanır.
- **AC-42.** Tanınmayan para birimli istisnalı teslim TL kovasına düşer.
- **AC-43.** Dönemde matrahı sıfırdan büyük istisnalı teslim varsa Finans'ın KDV Karşılaştırması kartında istisna matrahı bilgi satırı olarak görünür ve farka eklenmez.
- **AC-44.** Aynı bilgi satırı Giderler'in KDV Karşılaştırması kartında da görünür ve iki ekran aynı rakamı yazar.
- **AC-45.** Dönemde istisnalı teslim yoksa kartta bu satır çıkmaz.
- **AC-46.** İstisnalı teslim varken fark eksiye düşerse kartta iade hakkını söyleyen satır çıkar.

**Dışa aktarma**

- **AC-47.** Müşteri dışa aktarmasının sonunda iki yeni sütun bulunur: KDV istisnası ve teşvik belgesi numarası.
- **AC-48.** İstisnasız müşteri satırında iki sütun da boştur.
- **AC-49.** Extra Kalıp dışa aktarmasında aynı iki sütun bulunur ve istisnalı satırda doludur.

**Geriye dönük uyumluluk**

- **AC-50.** İstisnalı satışı olmayan bir veride motorun çıktısı, kayıt gövdeleri, ekran metinleri, aylık rapor HTML'i ve dışa aktarma satırları bu spec'ten önceki kodla birebir aynıdır (kıyas testi, altın dosya). **Üç bilinçli istisna vardır ve kıyasta ayıklanır:** makina ile Extra Kalıp seçicilerinde altıncı seçenek, müşteri ile Extra Kalıp dışa aktarmasının sonundaki iki boş sütun, R17/3'ün nötrleşen kart etiketi. Kayıt gövdesi hiç değişmez.
- **AC-51.** İstisna işareti ve belge numarası veritabanına yazılıp okunduğunda değerleri korunur (roundtrip).
- **AC-52.** İşaret kapalı ve belge numarası boş olan kayıtta iki alan da veritabanı okumasının gövdesinde bulunmaz.
- **AC-53.** Temiz kurulumda iki yeni kolon oluşur.
- **AC-54.** Bu spec hiçbir yeni eylem izni, yeni veri bölümü ve yeni sunucu kuralı eklemez (kaynak taraması).

**QA turu kriterleri (2026-12-03)**

- **AC-55.** Ödenmemiş istisnalı makina satışının mal bedeli açık alacakta görünür ve matrahı ciroya girer.
- **AC-56.** İstisnalı satış aylık raporun fatura tipi kırılımında kendi satırında ("KDV İstisnalı") görünür; satır yalnız istisnalı kayıt varken basılır ve net ile adet kaybolmaz.
- **AC-57.** Raporun "Satılan makinalar" detayında istisnalı makinanın fatura tipi "KDV İstisnalı" yazar.
- **AC-58.** Dört paylaşılan seçici fonksiyonu `lib/satisTipi.js`'ten dışa verilir; `kdvIstisnasi.js` ile `ihracKayitli.js` birbirini içe almaz (iki yönlü kaynak taraması) ve `ihracKayitli.js` dört adı yeniden dışa verir.
- **AC-59.** Kapının istisna dalı `kdvIstisnali: true` ile birlikte `toplamKdv`, `tevkifat`, `bizKdv` değerlerini sıfır ve `tevkifatli`'yi `false` döndürür; `calcKDV`'nin ham değeri değişmez.
- **AC-60.** İstisnasız veri kıyası dışa aktarmayı `slice(0, eski uzunluk)` ile karşılaştırır ve ek sütunların boş olduğunu ayrıca doğrular.
- **AC-61.** İstisnalı satışın kart komisyonu anlık görüntüsü `istisnaTaban: true` taşır ve geri okunduğunda KDV'siz taban olarak çözülür.
- **AC-62.** Kart özetinde tahsil oranı sıfır olduğunda KDV satırının etiketi nötrdür; "tevkifat düşülmüş" ibaresi basılmaz (istisnalı ve ihraç kayıtlı satışın ikisinde de).
- **AC-63.** Rapor detayındaki teşvik belgesi numarası metin alanından gelir; para birimi haritasına yazılmaz ve mevcut iki kutunun çıktısı değişmez.
- **AC-64.** Belge numarasının baştaki ve sondaki boşlukları kırpılır; 50 karakteri aşan numara reddedilir ve nedeni söylenir.
- **AC-65.** Aynı teşvik belgesi numarası iki ayrı istisnalı satışta kullanılabilir; uyarı ya da ret çıkmaz.
- **AC-66.** Yalnız döviz cinsinden istisnalı teslimi olan dönemde KDV Karşılaştırması kartında bilgi satırı çıkmaz; matrah rapor kutusunun kendi para birimi kovasında görünür.
- **AC-67.** İstisna rozeti ve satış pili `pur700` ile `purBg` token'larını kullanır ve `tasarim-kontrast` testinde kayıtlıdır; yeni tema token'ı eklenmez.
- **AC-68.** İstisnalı teslim olan ayda KDV ÖZETİ bölümünde koşullu dipnot basılır, istisnasız ayda basılmaz; bölümün genel dipnot cümlesi değişmez.
- **AC-69.** Satış tipi seçicisinin altında dayanak ibaresi ("yatırım teşvik belgesi, KDV Kanunu 13/d") görünür ve tek sabitten gelir.
- **AC-70.** İstisnalı satışta numara yazılıp tip faturasıza çevrilip yeniden istisnalıya dönülürse formdaki numara korunur; arada kaydedilirse kayda girmez.
- **AC-71.** İstisna ve ihraç kayıtlı işaretleri bir arada bulunan bir kayıtta okuma istisna dalını uygular (rozet ve rapor kutusu istisnanındır).
- **AC-72.** Müşteri dışa aktarmasında istisnalı satırın "Satış Tipi" sütunu "Faturalı Yurtiçi", "KDV" sütunu sıfır yazar.
- **AC-73.** İki kalıp satırı olan istisnalı Extra Kalıp partisi rapor kutusunda tek teslim sayılır.
- **AC-74.** Fabrika satış bedeli ile fatura bedeli farklı olan istisnalı makinada kutunun matrahı fatura bedelidir.
- **AC-75.** Çok satırlı Extra Kalıp formunda kaydedilen bütün satırlar aynı işareti ve aynı belge numarasını taşır.
- **AC-76.** Yeni sahibe devredilen (`isResale`) istisnalı makinanın işareti ve belge numarası kayıtta korunur.
- **AC-77.** Extra Kalıp düzenleme formu açılıp maliyet ve istisna alanlarına dokunulmadan kaydedilirse işaret ve belge numarası kayıtta kalır.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Hesap içeren iş, React'sız **saf motorda** yazıldı ve kendi testi var; arayüz yalnız gösteriyor.
- [ ] Aynı sayıyı üreten Finans ve aylık rapor **aynı kaynağı** kullanıyor.
- [ ] Yeni kalıcı alanlarda **dört nokta kuralı** uygulandı ve `db-roundtrip` testine eklendi.
- [ ] Yeni veri bölümü yok; bu durum kaynak taramasıyla sabitlendi.
- [ ] Yeni eylem izni eklenmediği açıkça yazıldı ve sunucu tarafının değişmediği taramayla gösterildi.
- [ ] Soft-delete ve çöp kutusu simetrisi etkilenmedi (yeni bölüm yok).
- [ ] Kullanıcıya görünen tüm metinler Türkçe; **teklif ve proforma** çıktısına istisna ibaresi basılmadığı (X3) taramayla sabitlendi. Aylık raporun istisna kutusu ve koşullu dipnotu bu taramanın dışındadır (R12, R23).
- [ ] Para gösteriliyor: çoklu para kuralına uyuyor, tanınmayan para birimi tanımlı biçimde ele alınıyor.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0164-piksel-raporu.json`), boş ve hata durumları dâhil.
- [ ] Yeni bileşenin kaydı `docs/evidence/kanit-eslemesi.json`'a eklendi ve R17/3'ün bilinçli görünüm değişikliği `beklenen: "degisti"` artı onay satırıyla kaydedildi (C14).
- [ ] Rozet ve satış pili `tasarim-kontrast`'a eklendi; yeni tema token'ı açılmadı (R9/2).
- [ ] `kdvIstisnasi.js` ile `ihracKayitli.js` arasında dairesel içe aktarma olmadığı iki yönlü taramayla sabitlendi (C13).
- [ ] İstisnasız veri kıyası (AC-50) altın dosyayla geçti.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] `CLAUDE.md` güncellendi (yeni kavram ve üç kavramın ayrımı).
- [ ] Sürüm notu yazıldı: önce sunucu bilgisayarı, sonra bütün istemciler; güncelleme bitene kadar istisnalı satış girilmez (R22).
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 2 + plan turu | QA turu 29 bulgu; plan turu Karar 30–38 |
| **Düzeltme turu sayısı** | 1 | Triyaj 2026-12-03 |
| **Bulgu gerçek/gürültü oranı** | 3 / 1 | Kanıt eşlemesi (R17/2), Excel içe aktarması (R7), R12/5 testi düzeltildi; dördüncü bulgunun metni kesik geldi, uygulanmadı |
| **Regresyon sayısı** | 0 | Altı eski test yeni seçenek ve sütunlar yüzünden beklendiği gibi güncellendi ("spec 0164 ile") |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** Kaydı alan alan değil yayarak birleştiren her yazım yolu (burada Excel içe aktarması) işaret alanlarının tek yazıcısından geçmeli; aksi hâlde tip değişince işaret pasif kalır ve tip geri dönünce kimse seçmeden yeniden etkinleşir.
