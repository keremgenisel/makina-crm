# 0183 — Gider kaleminde kapatılan kutu kaydedilir

| | |
|---|---|
| **Durum** | Tamamlandı: commit `2f1ac4f5`; plan `specs/done/0183-uygulama-plani.md`; kanıt `0183-piksel-raporu.json` (0 piksel, eşleme kaydı yok) |
| **Revizyon** | 2 (2026-12-11 QA turu) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-11: 16 bulgu (3 Bloklayıcı / 7 Önemli / 6 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (kapı kuralının bütün kümelere uyduğu, atamanın korunmasının 0090 gereği olduğu, dokunulmayan düzenlemenin her kalemde birebir aynı gövdeyi yazdığı) |
| **Çekirdek karar** | 2026-12-11: silinen anahtarların listesi doğrulayıcının dönüşünden gelir (`silinenAlanlar`); kaydetme yolu eski kaydı o listeyle arındırır. QA turu kapı kuralını daralttı: kutu kümeleri kapı açık ya da kapalı her hâlde arındırılır, yalnız kapsam (kapalı kapıda) ve atama (açık kapıda) korunur. |
| **Etkilenen alanlar** | `src/lib/gider.js` (`giderKalemDogrula` dönüşü), `src/components/GiderForm.jsx` (`onSave` çağrısı), `src/components/Giderler.jsx` (`kaydet` birleştirmesi, `dovizAlanlariSiz`) |
| **Bağımlı spec'ler** | 0182 (faturasız bayrağı), 0076 (kısıtlı gider), 0075 (tevkifat), 0092 (kapsadığı ay sayısı), 0153 (döviz alanlarının noktasal yaması), 0090 (atamanın yazma kuralı), 0053 (`silinenler` adının bugünkü anlamı), 0021 (`planYenidenBol`) |

---

## Intent

Takım Yöneticisi şunu bildirdi: bir Nakliye kalemi önce sıfır KDV oranıyla girilmiş, sonra faturasıza çevrilmiş, sonra faturanın geldiği öğrenilince faturalıya döndürülmek istenmiş; kutu kaldırılıp kaydedilmesine rağmen liste kalemi hâlâ faturasız gösteriyor.

Ölçümde kök neden bulundu ve kusurun bildirilenden geniş olduğu görüldü. `Giderler.jsx:210`, mevcut kalemi kaydeden tek satır:

```js
setGiderler(p => p.map(k => (k.id === kayit.id ? { ...dovizAlanlariSiz(k), ...kayit } : k)));
```

Doğrulayıcı (`giderKalemDogrula`) kapalı kutunun anahtarını kayıttan **siler**, çünkü proje kuralı kapalı değeri gövdeye yazmamaktır (sunucu karşılaştırması null ile yokluğu ayırır: 0182 R5, 0076 R33, 0075 R10). Böylece kaydedilecek gövdede o anahtar hiç yoktur. Yukarıdaki satır ise eski kaydı yayıyor, dolayısıyla silinen anahtar **eski kayıttan geri geliyor**. Kullanıcının kutuyu kaldırması kaydediliyor ama bayrak sağ kalıyor.

**Ölçülen sonuç (bildirilen kalem):** doğrulayıcı hatasız geçiyor, kullanıcının girdiği KDV oranı (%20) kayda yazılıyor, ama birleştirme sonrası `faturasiz` yine `true` ve `kalemKdv` sıfır dönüyor. Liste bu yüzden `—` ve "faturasız" yazıyor; kalemin KDV'si dönemin indirilecek KDV toplamına girmiyor.

**Kusur tek bayrağa özgü değil.** Aynı satır, doğrulayıcının sildiği her anahtarı geri getiriyor; dört kutu ölçüldü, dördü de kapanmıyor:

| Kutu | Kaldırıp kaydedince ölçülen |
|---|---|
| Faturasız alım (0182) | faturasız kalıyor, KDV hesaplanmıyor |
| Gider kısıtlaması, binek araç (0076) | kısıt sürüyor, oran %70 kalıyor |
| Bu fatura tevkifatlı (0075) | tevkifat kesilmeye devam ediyor |
| Kapsadığı ay sayısı (0092) | alanı boşaltmak işlemiyor, eski ay sayısı kalıyor |

Spec 0153 aynı tuzağı döviz alanlarında fark etmiş ve noktasal olarak yamalamış: `dovizAlanlariSiz` yalnız üç döviz alanını siliyor (`Giderler.jsx:33`). Öteki bayraklar yamanın dışında kalmış. Bu spec yamayı tek kaynağa çevirir.

**İkinci sonuç: kusur tutarsız kayıt üretebiliyor.** Faturasız bir kalemde kutu kaldırılıp aynı kayıtta tevkifat kutusu işaretlenirse, doğrulayıcı kalemi faturalı sandığı için tevkifatı kabul eder ve kayıt hem `faturasiz: true` hem `tevkifatli: true` olur. Doğrulayıcı bu ikisini normalde reddediyor (0182 R5/2).

**QA turunda kusurun teşhisi doğrulandı, çözümün kuralı daraldı (2026-12-11).** Kök neden, tek birleştirme satırı ve dört kutunun ölçümü aynen geçerli. Üç ağır bulgu düzeltmeyi değiştirdi: (1) önerilen ad **zaten alınmış**, `silinenler` bu kod tabanında silinen ödeme hareketlerinin kimlikleridir ve tam olarak değiştirilecek iki fonksiyonun gövdesinde durur (R1/2, C6). (2) Kapı kuralı döviz alanlarında bugünkü davranışı **geriletiyordu**: bugün üç alan koşulsuz siliniyor, kapıya bağlanırsa türü kiraya çevrilen döviz kalem eski kayıttan `paraBirimi`, `kur` ve `dovizTutar` alır ve listede, ekstrede ve aramada döviz kalem görünür (R2, R11/2). (3) R12'nin "eski atama verisi 0090 gereği korunur" iddiası ters: 0090 R5/3 kira ve SGK'da atamanın **düşmesini** yazıyor ve bugünkü birleştirme o kuralı zaten işlemez kılmış (R3, R12/2). Bunların yanında dört sonuç yazılı hâle geldi: ödenmiş tevkifat taksidi olan kalemde kutuyu kaldırmak reddedilir (R15/2), tam ödenmiş kalemde faturasız kutusunu kaldırmak yeni bir borç doğurur (R15/3), bugün oluşmuş faturasız artı tevkifatlı kayıt bir kutu kaldırılana kadar kaydedilemez (R10/2), ve formun gösteremediği bozuk saklı değer düzeltmeden sonra düşer (C3/2).

---

## Requirements

### Tek kaynak ve tek arındırma

- **R1.** `giderKalemDogrula` dönüşüne **`silinenAlanlar`** eklenir: bu çağrıda kayıttan silinmiş ve geri yazılmamış anahtarların dizisi. Liste çalışma anında hesaplanır (sabit bir ad listesi değil), çünkü bir anahtar silinip hemen ardından geri yazılabiliyor.
- **R1/2.** **Ad tuzağı, alan adı `silinenler` DEĞİLDİR.** Ölçüm: `silinenler` bu kod tabanında **silinen ödeme hareketlerinin kimliklerini** taşır ve tam olarak değiştirilecek iki fonksiyonun gövdesinde durur (`GiderForm.jsx:110` form durumu, `:290` `odemePlani.silinenler`, `Giderler.jsx:170`, `:178`, `:212`, `:213`), ayrıca Anasayfa, Kasa, `OdemeGirisi` ve `odemeGirisiYaz`'ın parametre nesnesinde geçer. Aynı adı kullanmak `GiderForm.kaydet` içinde iki ayrı `silinenler` doğururdu (0023 R10 "mesai", 0168 C1 "ortak", 0182 C2 "faturasiz" dersi).
- **R1/3.** Doğrulayıcının **ikinci çağıranı** `vergiOdemesi.js:76` (0178): yeni kalem kurar, birleştirme yoktur ve yeni alanı okumaz. Dönüş şeklinin büyümesi onu etkilemez.
- **R1/4.** Liste **her çağrıda** hesaplanır ve `kayit: null` dönen (hatalı) çağrıda da döner; çağıran onu yalnız başarılı kayıtta kullanır. "Hata varken liste yok" gibi ikinci bir kural yazılmaz.
- **R2.** **Ölçüt kaydın kendisidir:** bir anahtar bu çağrıda silinmiş ve geri yazılmamışsa (yani kayıt nesnesinde **yok**) listeye girer. Kutu kümeleri için **kapı denetimi yazılmaz**; dört kümenin ölçütü doğrulayıcının kendi sonucudur.

| Alan kümesi | Kapı açık, yazılmadı | Kapı kapalı |
|---|---|---|
| `faturasiz` | girer | **girer** |
| `TEVKIFAT_ALANLARI` | girer | **girer** |
| `KISIT_ALANLARI` | girer | **girer** |
| `DOVIZ_KALEM_ALANLARI` | girer (döviz kipi kapalı) | **girer** |
| `ATAMA_ANAHTARLARI` | **girmez** (form geri yazar, 0090) | girer (0090 R5/3, R12/2) |
| `KAPSAM_ANAHTARI` | girer (`kapsamVerisiKoru` boş döndü) | **girmez** (0092 R8/2, R13) |

- **R2/2.** **Dört kutu kümesinin kapıya bağlanmaması tür değişimini de kapatır.** Ölçüm: `formdanKalem` (`GiderForm.jsx:76`) davranışa bakmaz, `k.faturasiz === true` olan her kalemi `kdvOrani: getKdvRateForDate(k.tarih)` ve `_kdvElle: false` ile açar. Kapı kapalıyken bayrak korunursa normal artı faturasız bir kalem kiraya çevrilince `faturasiz: true` kira kaleminde kalır (kutu o davranışta çizilmediği için görünmez), türü geri çevrilince kalem sessizce yeniden faturasız olur ve arada kalem her açılıp kaydedilişinde KDV oranı o günün oranına döner.
- **R3.** `ATAMA_ANAHTARLARI` yalnız **kapı kapalıyken** (kira, SGK) listeye girer; kapı açıkken girmez (R12). Gerekçe R12/2'de.
- **R4.** `Giderler.kaydet` düzenleme kolunda eski kaydı yalnız bu listeyle arındırır; `dovizAlanlariSiz` yerel yardımcısı kalkar (tek kaynak, C2). Arındırma **`gider.js`'in dışa verdiği tek yardımcıyla** yapılır (C2: ikinci bir arındırıcı `src/components` altında yazılmaz).
- **R4/2.** Arındırma `setGiderler` güncelleyicisinin içinde eski kaydın **kopyası** üzerinde yapılır (yerinde `delete` yok) ve kaydetme başarısız olursa (ödeme doğrulanamadı dalı) dizi hiç değişmez.
- **R5.** Liste `GiderForm`'dan `kaydet`'e üçüncü parametreyle taşınır (`onSave(kayit, plan, silinenAlanlar)`); tek çağıran `Giderler.jsx:450`, tek `onSave` çağrısı `GiderForm.jsx:320`.
- **R5/2.** **Geriye uyumluluk dalı yazılmaz:** parametre varsayılanı boş dizidir ve boş listede birleştirme hiçbir alanı arındırmaz. Döviz davranışı R2'nin kuralıyla korunur (`dovizAlanlariSiz`'in koşulsuz silmesine gerek kalmaz). Tek çağıranın listeyi geçirdiği tarama ile sabitlenir; yoksa ileride parametreyi geçmeyen bir çağrı bugünkü kusuru testsiz geri getirir.

### Kapanan kutular

- **R6.** Faturasız kutusu kaldırılıp kaydedilen kalemde `faturasiz` anahtarı gövdede yoktur; KDV oranı formdan yazılır ve KDV hesaplanır. Liste KDV hücresi tutarı ve oranı yazar, "faturasız" ibaresi çizilmez.
- **R7.** Kısıt kutusu kaldırılan kalemde `kisitliGider` ve `indirilebilirOran` gövdede yoktur; kısıtlama etkisizdir, rozet ve özet satırları çizilmez.
- **R8.** Tevkifat kutusu kaldırılan kalemde `tevkifatli`, `tevkifatPay`, `tevkifatPayda` gövdede yoktur; tevkifat sıfırdır ve vergi dairesi hedefi doğmaz.
- **R9.** Kapsadığı ay sayısı boşaltılan kalemde `dagitimAy` gövdede yoktur; kapsam bir aydır, rozet çizilmez ve kalem kapsam hatırlatmasına girmez.
- **R10.** Faturasız ile tevkifatlı bir arada oluşamaz: faturasız kipte tevkifat bugünkü metinle reddedilir (0182 R5/2 korunur) ve kapanan faturasız bayrağı tevkifatlı kayıtla birleşmez.
- **R10/2.** **Bugün oluşmuş faturasız artı tevkifatlı kayıt, bir kutu kaldırılana kadar kaydedilemez.** Ölçüm: form iki kutuyu da işaretli açar, `tevkifatDogrula(form, dav, { faturasiz: true })` `FATURASIZ_TEVKIFAT_HATASI` döner ve kayıt engellenir; hata `tevkifatli` alanındadır ve kutu çizili olduğu için görünür. Bu bilinçli sonuçtur (tutarsızlık kullanıcıya çözdürülür) ve sürüm notunda yazılıdır.
- **R11.** Döviz kalem TL'ye çevrildiğinde üç döviz alanı bugünkü gibi düşer (0153 R1/3 korunur); döviz kipi açıkken kayıt bugünkü değerleri yazar.
- **R11/2.** **Döviz alanları kapıya bağlanmaz.** Ölçüm: bugün `dovizAlanlariSiz` üç alanı koşulsuz siliyor ve 0153 R1/3 "üç alan her çağrıda silinir" diyor. Kapıya bağlanırsa türü kiraya çevrilen döviz kalem eski kayıttan `paraBirimi`, `kur` ve `dovizTutar` alır; `dovizKalemMi(k)` davranışa bakmadığı için o kalem kalem listesinde, tedarikçi ekstresinde, 0047 raporunda ve genel aramada döviz kalem görünür.

### Korunan davranışlar

- **R12.** **Normal davranışta eski atama verisi korunur** (0090): form kaydın bütün alanlarını yaydığı için (`GiderForm.jsx:58`) `atamaVerisiKoru` atama türü dolu kalemde değerleri geri yazar; liste kapı açıkken atama anahtarlarını taşımaz, yani makina atamasının `modelSatirlari` kalıntısı gibi yazılmayan kardeş anahtarlar da bugünkü gibi durur.
- **R12/2.** **Kira ve SGK kaleminde atama düşer** (0090 R5/3 uygulanır). Ölçüm: 0090 R5/3 birebir "atanamayan davranışta (kira, SGK) atama düşer" diyor; `atamaVerisiKoru(form, atanabilirMi(dav))` o davranışlarda `{}` döndürüyor ve bugünkü birleştirme anahtarları eski kayıttan geri getirdiği için kural bugün de işlemiyor. Veri kova motoru için ölüdür (`gider.js:1006`, `if (!atanabilirMi(davranis)) r.ortak = top`), yani silmek hiçbir rakamı değiştirmez ve kaydı yazılı kuralla aynı hâle getirir. Revizyon 1'in "korunur, 0090 K1 gereği" cümlesi yanlıştı: K1 hata üretmemeyi söylüyor, korumayı değil.
- **R13.** **Kapısı kapalı davranışta kapsam verisi korunur** (0092 R8/2): personel ve SGK kaleminde `kapsamSecilebilirMi` kapalı olduğu için `dagitimAy` listeye girmez ve saklı değer silinmez (o davranışta etkisizdir, 0092 R5/2).
- **R14.** Yeni kalem kolu (`kayit.id == null`) değişmez: orada eski kayıt yoktur, birleştirme de yoktur.
- **R15.** Ödeme planı, taksitler, türetilmiş ödeme durumu, iz kaydının `onceki` anlık görüntüsü ve vergi dönemi kilidi değişmez. Ödeme girişi doğrulaması zaten doğrulayıcının **arınmış** kaydıyla yapılıyor (`GiderForm.jsx:316`), yani düzeltmeden sonra plan ile kaydedilen kalem aynı kalemdir; bugün plan temiz kalemle doğrulanıp gövde kirli kaydediliyordu.
- **R15/2.** **Ödenmiş tevkifat taksidi olan kalemde tevkifat kutusunu kaldırmak reddedilir.** Ölçüm: `odemeSatirlariKur` tevkifat dalını ödeme almış satır yüzünden açık tutuyor (`gider.js:680`) ve `planYenidenBol` `kalanK < 0` olduğu için "Ödenmiş taksitlerin toplamı … yeni ödenecek tutarı aşıyor" hatasını `tevkifatli` alanına yazıyor; kayıt bugün de reddediliyor (doğrulayıcı temiz kayıtla çalışıyor). Kullanıcı önce ödemeyi siler. Bu kalemde "ödeme hareketleri değişmez" iddiası geçersizdir (AC-18 ikiye ayrıldı).
- **R15/3.** **Tam ödenmiş kalemde faturasız kutusunu kaldırmak yeni bir borç doğurur.** Ölçüm iki hâlli: **taksitli (satırlı)** kalemde `planYenidenBol`'da `kalanK > 0 && u === 0` → `u = 1`, yani ödenmiş satırlar korunarak KDV tutarında ödenmemiş yeni bir taksit doğar; **satırsız** kalemde yeni satır doğmaz, yalnız kalan KDV kadar açılır. İki hâlde de kalem "Kısmen ödendi" olur ve ödeme hatırlatıcısına girer. Borç gerçektir (KDV gerçekten ödenmemiştir) ve formun canlı ödeme kutusu kalanı kaydetmeden önce gösterir; bilinen sonuç olarak sürüm notunda yazılıdır.
- **R16.** Formun geçici alanları bugünkü gibi kayda sızmaz; bu spec onları listeye eklemez, çünkü kayıtlı gövdede zaten yoklar. Ölçüm: gider formunun geçici alanları `_manual`, `kurKaynak`, `_kurDokunuldu`, `_odenen` (doğrulayıcı siler) ve `_kdvElle` (`GiderForm.jsx:305`, bileşen siler); başka alt çizgili alan forma girmiyor.
- **R16/2.** `kurKaynak` ve `_kurDokunuldu` eski kayıtta durursa birleştirme onları bugün de geri getiriyor (`dovizAlanlariSiz` silmiyor); bu davranış değişmez. Listeye eklenmeleri gerekirse ayrı iştir.
- **R17.** Tekrarlayan tanım formu değişmez: `SettingsGiderTanimlari.jsx:105` kaydı olduğu gibi değiştirip eskiyi yaymadığı için tanımda kutu kaldırmak bugün de çalışıyor (ölçüldü).

---

## Constraints

### Uyulması zorunlu

- **C1.** **Doğrulayıcının silme kuralı değişmez:** kapalı kutunun anahtarı gövdeye yazılmaz (null ya da false da değil). Bu spec kuralı değil, kaydetme yolunu düzeltir.
- **C2.** **Liste tek kaynaktadır:** silinen alanlar yalnız `gider.js`'te hesaplanır ve arındırma da onun dışa verdiği tek yardımcıdan geçer; `src/components` altında ikinci bir silinen alan listesi ya da ikinci bir arındırma yardımcısı yazılmaz.
- **C2/2.** **Taramanın şekli yazılıdır, yoksa ölçülemez.** Ölçüm: beş küme adı `src/components` altında meşru yerlerde geçiyor (`gider/GiderAlanlari.jsx:3` ve `settings/SettingsGiderTanimlari.jsx`'in dört satırı `KAPSAM_ANAHTARI`), `TEVKIFAT_ALANLARI` satış tarafında bambaşka bir kavram olarak `satisTevkifat.js`, `kdvIstisnasi.js` ve `ihracKayitli.js`'te duruyor (0079 ad tuzağı), ve `GiderForm.jsx:305` meşru bir `delete kayit._kdvElle` taşıyor. Ölçüt kimlik bazlıdır: `dovizAlanlariSiz` adı kaynakta hiç geçmez, `src/components` altında gider kaydını eski kayıtla birleştiren tek satır `kaydet`'in düzenleme kolu olur ve o satır listeyi kullanır, küme adlarının meşru geçişleri tam yollu gerekçeli istisna listesinde sayılır ve liste eskiyince tarama kırılır (0138 emsali).
- **C3.** **Hiçbir kutuya dokunulmayan düzenleme spec öncesiyle birebir aynı gövdeyi yazar** ve bu altın dosyayla gösterilir (`tests/fixtures/0183-once.json`, spec öncesi koddan üretilir).
- **C3/2.** **C3'ün kapsamı "formun gösterebildiği değerleri taşıyan kalem"dir.** Ölçüm: formun gösteremediği bozuk saklı değer düzeltmeden sonra düşer, bugün korunuyor. İki hâl var: geçersiz `dagitimAy` (ör. 99) formda boş açılır (0092 R4/2) ve kaydedince anahtar düşer; kapalı kapıda kalmış bayrak kalıntısı (R2/2) da düşer. İkisi de beklenen davranıştır ve kendi kriterleriyle ölçülür; altın dosya bu kalemlerle kurulmaz.
- **C4.** Yeni veri alanı, yeni izin, yeni sunucu kuralı, yeni kilit alanı ve göç yoktur.
- **C5.** Kullanıcıya görünen bütün metinler Türkçedir ve adlı sabitlerden okunur (bu iş yeni metin getirmiyor).
- **C6.** **Ad tuzağı:** yeni alanın adı `silinenAlanlar`, `silinenler` değildir (R1/2); `silinenler` silinen ödeme hareketlerinin kimliklerini taşır ve iki kavram hiçbir yerde karışmaz (tarama).

### KAPSAM DIŞI

- **X1.** Bugüne kadar yanlış bayrak taşıyan kayıtların taranması ya da kullanıcıya listelenmesi — *neden:* tek kalem bildirildi, uygulama beta ve düzeltmeden sonra kalemi açıp kaydetmek yetiyor. Güçlü bir işaret var (`faturasiz` doğru ama `kdvOrani` sıfırdan büyük; ya da faturasız ile tevkifatlı bir arada), istenirse ayrı iş.
- **X2.** Veri göçü — *neden:* veriden "bu bayrak kullanıcının kararı mı, kusurun kalıntısı mı" ayırt edilemez; sessiz göç kullanıcının bilinçli faturasız kalemlerini de bozardı.
- **X3.** Tekrarlayan tanım formu — *neden:* ölçümde sağlam (R17).
- **X4.** Atama alanlarının kaldırılabilmesi — *neden:* 0090 ile giriş kapısı kalktı, eski veri bilinçli korunuyor (R12); kaldırma yolu açmak ayrı iş.
- **X5.** Parça kartının `{ ...eski, ...f }` birleştirmesi (`PartManager.jsx:503`) — *neden:* orada eski alanların korunması bilinçli (0135'in dokunma işareti), kusur değil.
- **X6.** Satış tarafının birleştirmeleri (`yedekParcaGuncelle`, `kalipGuncelle`) — *neden:* onlar kendi tek yazıcılarından geçiyor (0079 R5/1, 0095, 0114 R24, 0164); ölçümde kusurlu değil.
- **X7.** Doğrulayıcının kaydı formdan yaymak yerine sıfırdan kurması — *neden:* bütün gider yolunu yeniden yazmak gerekir, bu kusur için gereksiz büyük.

---

## Context

Bütün ölçümler `96ee03fb` (v3.68.0) üzerinde yapıldı.

**Kaydetme yolunun iki kolu.** `Giderler.jsx` `kaydet` (satır 192): yeni kalemde `{ ...kayit, id: uid() }` (birleştirme yok), mevcut kalemde satır 210'daki birleştirme. Tek çağıran satır 450 (`onSave={kaydet}`); form doğrulamayı satır 303'te yapıp satır 320'de `onSave(kayit, plan)` ile çağırıyor. Yani silinen alan listesini taşımanın tek yolu bu çağrıdır.

**Doğrulayıcının sildiği anahtarlar.** `gider.js` `giderKalemDogrula` içinde, sırasıyla:

| Satır | Silinen | Geri yazan |
|---|---|---|
| 776 | `faturasiz` | `fz.alanlar` (yalnız kutu işaretliyken) |
| 780 | `DOVIZ_KALEM_ALANLARI` | döviz kipi açıkken |
| 897 | `TEVKIFAT_ALANLARI` | `tv.alanlar` |
| 901 | `KISIT_ALANLARI` | `ks.alanlar` |
| 945 | `ATAMA_ANAHTARLARI` | `atamaVerisiKoru(form, ...)` |
| 949 | `KAPSAM_ANAHTARI` | `kapsamVerisiKoru(form, true)` |

Beş küme de dışa verili (`DOVIZ_KALEM_ALANLARI`, `TEVKIFAT_ALANLARI`, `KISIT_ALANLARI`, `ATAMA_ANAHTARLARI`, `KAPSAM_ANAHTARI`); `faturasiz` tek alan olduğu için kümesi yok.

**Form kapalı kutuyu `false` olarak taşıyor.** `GiderForm.jsx:43` yeni formu `faturasiz: false` ile kuruyor, satır 76 kayıtlı kalemi açarken faturalı kalemde yine `{ faturasiz: false }` yazıyor. Yani kullanıcının kararı forma doğru giriyor; kayıp doğrulayıcının silmesiyle birleştirmenin eski kaydı yayması arasında oluyor.

**Form kaydın bütün alanlarını yayıyor.** `GiderForm.jsx:58` formu `{ ...k, ... }` ile kuruyor, yani atama ve kapsam alanları formda duruyor. Bu yüzden normal davranışta atama verisi kayda formdan geri yazılıyor ve R12 kendiliğinden sağlanıyor; kapsam alanında ise kullanıcı alanı boşaltabildiği için kayıp gerçek bir kusurdur.

**Kusur niçin kaçtı.** 0182'nin AC-5 testi (`faturasiz-gider-0182.test.js:40`) "kutu işaretsiz kaydedilen kalemde `faturasiz` anahtarı hiç yok" iddiasını **doğrulayıcıyı izole çağırarak** ölçüyor. Doğrulayıcı doğru çalışıyor; kayıp ondan sonraki birleştirmede. Aynı boşluk 0075, 0076 ve 0092'nin kriterlerinde de var. Bu spec'in kriterleri **gerçek kaydetme yolunu** ölçer.

**Bileşen içindeki `giderler` zenginleştirilmiştir** (`Giderler.jsx:94`, `odemeleriUygula`), ama birleştirme `setGiderler(p => ...)` içindeki ham diziden okuduğu için türetilmiş alanlar (`_odenen`) gövdeye sızmıyor; `eski` yalnız iz kaydının anlık görüntüsü için kullanılıyor. Bu doğru davranış korunur.

### Ölçüm tablosu

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Faturasız kutusu kaldırılıp kaydedilince | `faturasiz` eski kayıttan geri geliyor, `kalemKdv` sıfır, oran %20 yazılı |
| B | Kısıt kutusu kaldırılınca | `kisitEtkiliMi` hâlâ doğru |
| C | Tevkifat kutusu kaldırılınca | `kalemTevkifat` hâlâ sıfırdan büyük |
| D | Kapsam alanı boşaltılınca | `kapsamAyOf` hâlâ eski değer |
| E | Dördünde doğrulayıcı hatası | Yok (dört kayıt da hatasız geçiyor) |
| F | `dovizAlanlariSiz` kapsamı | Yalnız üç döviz alanı (`Giderler.jsx:33`) |
| G | Tekrarlayan tanım kaydı | Kaydı olduğu gibi değiştiriyor, kusur yok (`SettingsGiderTanimlari.jsx:105`) |
| H | `kaydet` çağıran sayısı | Bir (`Giderler.jsx:450`) |
| I | Formun kapalı kutu değeri | `false` (form doğru, kayıp sonraki adımda) |
| J | 0182 AC-5'in ölçtüğü yer | Doğrulayıcı, izole; kaydetme yolu ölçülmemiş |
| K | Benzer birleştirme taraması | `PartManager.jsx:503` (bilinçli, X5), satış tarafı tek yazıcılardan geçiyor (X6) |

### QA turunda ölçülenler (2026-12-11)

Bütün ölçümler yine `96ee03fb` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `silinenler` adının bugünkü anlamı | Silinen ödeme hareketlerinin kimlikleri; `GiderForm.jsx:110`, `:290`, `Giderler.jsx:170`, `:178`, `:212`, `:213` artı Anasayfa, Kasa, `OdemeGirisi`, `odemeGirisiYaz` (R1/2) |
| B | `dovizAlanlariSiz`'in bugünkü kapısı | Yok, üç alanı koşulsuz siliyor; 0153 R1/3 "her çağrıda siler" diyor (R11/2) |
| C | `dovizKalemMi(k)`'nin davranış denetimi | Yok; kirada kalan döviz alanları kalemi döviz gösterir (R11/2) |
| D | 0090 R5/3'ün sözü | "Atanamayan davranışta (kira, SGK) atama düşer"; bugünkü birleştirme kuralı işlemez kılıyor (R12/2) |
| E | Kira ve SGK'da atamanın kova etkisi | Yok (`gider.js:1006`, o davranışlar her zaman ortak), yani silmek rakamı değiştirmez (R12/2) |
| F | `formdanKalem`'in faturasız dalı | Davranışa bakmaz; `kdvOrani`'yı tarih oranıyla ve `_kdvElle: false` ile yeniden yazar (`GiderForm.jsx:76`, R2/2) |
| G | Ödenmiş tevkifat taksidi + kutu kaldırma | `planYenidenBol` `kalanK < 0` ile reddediyor, hata `tevkifatli` alanında (R15/2) |
| H | Tam ödenmiş kalemde KDV artışı | Satırlı kalemde `planYenidenBol` yeni ve ödenmemiş bir taksit doğuruyor (`u = 1`), satırsızda yalnız kalan açılıyor (R15/3) |
| I | Faturasız artı tevkifatlı kaydın açılışı | Doğrulayıcı reddediyor, kayıt bir kutu kaldırılana kadar yazılamıyor (R10/2) |
| J | Geçersiz saklı `dagitimAy` | Formda boş açılıyor (0092 R4/2), düzeltmeden sonra anahtar düşer (C3/2) |
| K | Küme adlarının `src/components` geçişleri | `GiderAlanlari.jsx:3` ve `SettingsGiderTanimlari.jsx`'in dört satırı meşru; satış tarafında `TEVKIFAT_ALANLARI` ayrı kavram (C2/2) |
| L | Bileşendeki meşru silme | `GiderForm.jsx:305` `delete kayit._kdvElle` (C2/2) |
| M | Doğrulayıcının ikinci çağıranı | `vergiOdemesi.js:76` (0178), yeni kalem, birleştirme yok (R1/3) |
| N | Formun geçici alanları | `_manual`, `kurKaynak`, `_kurDokunuldu`, `_odenen`, `_kdvElle`; başkası yok (R16) |
| O | Ödeme girişinin doğrulanma yeri | Doğrulayıcının arınmış kaydı (`GiderForm.jsx:316`); gövde kirli kaydediliyordu (R15) |
| P | `setGiderler` yazıcıları | Dört yer; eski kayıtla birleştiren tek satır `kaydet`'in düzenleme kolu (C2/2) |

### QA turunda verilen kararlar (2026-12-11)

**Bloklayıcı**

1. **Alanın adı `silinenAlanlar`** (R1/2, C6, AC-22) — *neden:* `silinenler` zaten silinen ödeme hareketleridir ve değiştirilecek iki fonksiyonun gövdesinde durur.
2. **Dört kutu kümesi kapıya bağlanmaz** (R2, R11/2, AC-23) — *neden:* kapı kuralı 0153 R1/3'ü geriletiyor ve türü değişen döviz kalemi listede döviz gösteriyordu.
3. **Kira ve SGK'da atama düşer** (R3, R12/2, AC-10, AC-24) — *neden:* 0090 R5/3'ün yazılı kuralı budur, veri kova motoru için ölüdür ve iki spec aynı cümlede çelişemez.

**Önemli**

4. **Geriye uyumluluk dalı yazılmaz** (R5/2, AC-25) — *neden:* `dovizAlanlariSiz` kalkıyor, o dal yazılamaz; tek çağıran listeyi geçirir ve tarama bunu sabitler.
5. **Tür değişiminde kutu alanları temizlenir** (R2/2, AC-26) — *neden:* görünmeyen bayrak tür geri çevrilince kalemi yeniden faturasız yapıyor ve arada KDV oranını değiştiriyor.
6. **Ödenmiş tevkifat taksidinde kutu kaldırmak reddedilir** (R15/2, AC-18) — *neden:* "değişmez" ile "reddedilir" aynı kriterle ölçülemez.
7. **Tam ödenmiş kalemde yeni borç doğar** (R15/3, AC-27, sürüm notu) — *neden:* borç gerçektir ama beklenmezse düzeltme kusur sanılır; uygulamada ölçüldü, yeni taksit yalnız satırlı kalemde doğar.
8. **Faturasız artı tevkifatlı kayıt kilitlenir** (R10/2, AC-28) — *neden:* tutarsızlığı kullanıcı çözer; yazılı olmazsa yeni kusur sanılır.
9. **C3'ün kapsamı daraltıldı** (C3/2, AC-12, AC-29) — *neden:* formun gösteremediği bozuk saklı değer düzeltmeden sonra düşer, altın dosya bu kalemlerle kurulamaz.
10. **Taramanın şekli yazıldı** (C2/2, AC-16) — *neden:* düz ad araması meşru beş geçişte ve satış tarafında kırılır.

**Küçük**

11. **İkinci çağıran yazıldı** (R1/3) — *neden:* dönüş şekli değişen fonksiyonun bütün çağıranları sayılmalı.
12. **Liste hatalı çağrıda da döner** (R1/4) — *neden:* ikinci bir kural doğmasın.
13. **Arındırma kopya üzerinde** (R4/2, AC-30) — *neden:* yerinde silme React durumunu bozar ve testsiz kalır.
14. **İki kur geçici alanı listeye girmez** (R16/2) — *neden:* kayıtlı gövdede yoklar, davranış bugünküyle aynı kalır.
15. **İz kaydının kapsamı açıkça yazıldı** (AC-19) — *neden:* `onceki` zenginleştirilmiş kalemden geliyor ve türetilmiş alanları da taşıyor.
16. **0153 ve 0090 not listesine eklendi** (Definition of Done) — *neden:* yeri değişen kuralın kendi spec'inde izi kalmalı.

### QA turu karar kaydı (2026-12-11)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Alanın adı | R1/2, C6, AC-22 |
| 2 | Bloklayıcı | Kutu kümeleri kapısız | R2, R11/2, AC-23 |
| 3 | Bloklayıcı | Kira ve SGK'da atama düşer | R3, R12/2, AC-10, AC-24 |
| 4 | Önemli | Geriye uyumluluk yok | R5/2, AC-25 |
| 5 | Önemli | Tür değişimi | R2/2, AC-26 |
| 6 | Önemli | Ödenmiş tevkifat | R15/2, AC-18 |
| 7 | Önemli | Yeni borç doğar | R15/3, AC-27 |
| 8 | Önemli | Tutarsız kayıt kilitlenir | R10/2, AC-28 |
| 9 | Önemli | Altının kapsamı | C3/2, AC-12, AC-29 |
| 10 | Önemli | Taramanın şekli | C2/2, AC-16 |
| 11 | Küçük | İkinci çağıran | R1/3 |
| 12 | Küçük | Hatalı çağrıda liste | R1/4 |
| 13 | Küçük | Kopya üzerinde arındırma | R4/2, AC-30 |
| 14 | Küçük | Kur geçici alanları | R16/2 |
| 15 | Küçük | İz kaydının kapsamı | AC-19 |
| 16 | Küçük | Not listesi | Definition of Done |

---

## Acceptance Criteria

Kriterler **gerçek kaydetme yolunu** ölçer: form doldurulur, kaydedilir, yazılan gövde sınanır (doğrulayıcıyı izole çağırmak yetmez).

- **AC-1.** Faturasız işaretli bir kalem açılıp kutu kaldırılıp kaydedilince yazılan gövdede `faturasiz` anahtarı yoktur.
- **AC-2.** Aynı kalemin KDV oranı formdan yazılır ve KDV sıfırdan büyük hesaplanır; tedarikçiye ödenecek tutar matrah artı KDV olur.
- **AC-3.** Aynı kalem listede KDV tutarını ve oranını gösterir; "faturasız" ibaresi çizilmez.
- **AC-4.** Kısıt kutusu kaldırılıp kaydedilince gövdede `kisitliGider` ve `indirilebilirOran` yoktur; kısıt rozeti ve özet satırları çizilmez.
- **AC-5.** Tevkifat kutusu kaldırılıp kaydedilince gövdede tevkifatın üç alanı yoktur; tevkifat sıfırdır.
- **AC-6.** Kapsadığı ay sayısı boşaltılıp kaydedilince gövdede `dagitimAy` yoktur; kapsam rozeti çizilmez.
- **AC-7.** Faturasız bir kalemde kutu kaldırılıp aynı kayıtta tevkifat işaretlenince kayıt faturalı ve tevkifatlı olur; `faturasiz` ile `tevkifatli` birlikte bulunan gövde oluşmaz.
- **AC-8.** Döviz kalem TL'ye çevrilip kaydedilince `dovizTutar`, `kur` ve `paraBirimi` gövdede yoktur (0153 R1/3).
- **AC-9.** Döviz kipi açıkken kaydedilen kalemin üç alanı bugünkü değerleriyle yazılır.
- **AC-10.** Normal davranışlı kalemde atama verisi (`atamaTur` ve kardeşleri) kaydedildikten sonra da gövdede durur (R12).
- **AC-11.** Personel kaleminde saklı `dagitimAy` kaydedildikten sonra da gövdede durur (R13, 0092 R8/2).
- **AC-12.** Hiçbir kutuya dokunulmadan açılıp kaydedilen kalemin gövdesi spec öncesiyle birebir aynıdır (altın `0183-once.json`; faturasız, kısıtlı, tevkifatlı, kapsamlı, dövizli ve sade kalemlerle). Kapsam C3/2'nin tanımıdır: formun gösterebildiği değerleri taşıyan kalemler.
- **AC-13.** Yeni kalem kolu değişmemiştir: yeni kaydın gövdesi spec öncesiyle birebir aynıdır.
- **AC-14.** `giderKalemDogrula` dönüşü `silinenAlanlar` taşır; dört kutu kümesi kapıdan bağımsız listeye girer, `KAPSAM_ANAHTARI` yalnız kapı açıkken girer (personel ve SGK'da girmez).
- **AC-15.** `ATAMA_ANAHTARLARI` kapı açıkken (normal davranış) listede yoktur; kapalıyken (kira, SGK) listededir (R3, R12/2).
- **AC-16.** `dovizAlanlariSiz` kaynakta yoktur; `src/components` altında gider kaydını eski kayıtla birleştiren tek satır `kaydet`'in düzenleme kolu olup listeyi kullanır, küme adlarının meşru geçişleri tam yollu gerekçeli istisna listesinde sayılır ve liste eskiyince tarama kırılır (C2/2).
- **AC-17.** Tekrarlayan tanım formunun kayıt yolu değişmemiştir (tarama) ve tanımda kutu kaldırmak çalışır.
- **AC-18.** Faturasız, kısıt ve kapsam kutusu kaldırılan ödemeli kalemde ödeme hareketleri ve plan değişmez (taksit satırlarının kimlikleri ve tutarları korunur).
- **AC-18/2.** Ödenmiş tevkifat taksidi olan kalemde tevkifat kutusunu kaldırmak bugünkü hata metniyle reddedilir; hata `tevkifatli` alanındadır ve kalem kaydedilmez (R15/2).
- **AC-19.** İşlem geçmişi kaydının `onceki` anlık görüntüsü bugünkü alanları taşır: zenginleştirilmiş kalemden geldiği için türetilmiş alanlar da (`_odenen`) içindedir ve bu davranış değişmez.
- **AC-20.** Yeni veri alanı, yeni izin, yeni sunucu kuralı ve yeni kilit alanı eklenmemiştir (tarama).
- **AC-21.** Vergi dönemine bağlı kalemin form kilidi bugünkü metinle çalışmaya devam eder (0178 triyaj bulgu 1).


**QA turunda eklenen kriterler (2026-12-11)**

- **AC-22.** Doğrulayıcının dönüşündeki alanın adı `silinenAlanlar`'dır; kaynakta `silinenler` adı yalnız silinen ödeme hareketleri için kullanılır ve iki kavram aynı kapsamda karışmaz (tarama, C6).
- **AC-23.** Türü döviz kipi olmayan bir davranışa çevrilip kaydedilen döviz kalemde `dovizTutar`, `kur` ve `paraBirimi` gövdede yoktur ve kalem döviz kalem sayılmaz (R11/2).
- **AC-24.** Kira ve SGK kaleminde atama anahtarları kaydedildikten sonra gövdede yoktur (R12/2, 0090 R5/3).
- **AC-25.** `kaydet` listeyi parametreden alır, varsayılanı boş dizidir, boş listede hiçbir alan arındırılmaz ve tek çağıran listeyi geçirir (tarama, R5/2).
- **AC-26.** Kutusu olmayan bir davranışa çevrilip kaydedilen kalemde o kutunun alanları gövdede kalmaz (faturasız, kısıt, tevkifat ve döviz için ayrı ayrı, R2/2).
- **AC-27.** ANA hedefi tam ödenmiş **taksitli** kalemde faturasız kutusu kaldırılınca ödenmiş taksitler korunur ve KDV tutarında yeni, ödenmemiş bir taksit doğar; **satırsız** kalemde yeni satır doğmaz, yalnız ödenecek tutar KDV kadar artar (R15/3).
- **AC-28.** Faturasız ve tevkifatlı bayrağı birlikte taşıyan kayıt açılıp kaydedilemez (hata `tevkifatli` alanında); bir kutu kaldırılınca kayıt geçer (R10/2).
- **AC-29.** Geçersiz saklı `dagitimAy` taşıyan kalem açılıp kaydedilince anahtar gövdeden düşer ve kapsam bir aydır (C3/2, 0092 R4/2).
- **AC-30.** Arındırma eski kaydın kopyası üzerinde yapılır (durumdaki nesne değişmez) ve ödeme doğrulanamadığı dalda gider dizisi hiç değişmez (R4/2).

---

## Definition of Done

- [x] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var (`specs/done/0183-uygulama-plani.md` §5).
- [x] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [x] Motor ve tarama testleri `tests/kapatilan-kutu-0183.test.js`'te (27 test); kaydetme yolunun kriterleri `tests/ui/kapatilan-kutu-0183.test.jsx`'te (18 test, gerçek `Giderler` ile, yazılan gövde ölçülür); kıyas `tests/kapatilan-kutu-0183-kiyas.test.js`'te (9 test, altın spec öncesi koddan üretildi).
- [x] `CLAUDE.md`'ye 0183 bölümü ve 0182'nin "tek yazma yolu" satırına düzeltme yazıldı: silinen alanların listesi doğrulayıcının dönüşünden gelir, kaydetme yolu eski kaydı onunla arındırır, kutu kümeleri kapısızdır, kapsam kapalı kapıda ve atama açık kapıda korunur, ad tuzağı yazılı.
- [x] 0075, 0076, 0092 ve 0182'nin ilgili kriterlerine "gerçek kaydetme yolu 0183 ile ölçülür" notu, 0090'ın R5/3 kriterine "kira ve SGK yarısı kaydetme yolunda da uygulanır" notu, 0153'ün kıyasına yeni alanın ayıklaması (`tests/fixtures/0183-ayikla.js`) düşüldü.
- [x] **Görsel kanıt** eklendi (`docs/evidence/0183-piksel-raporu.json`): etkilenen altı gider ekranı iki temada, taban spec öncesi kodla aynı dizinde üretildi, 12 görüntüde **sıfır piksel fark**; ekran çizimi değişmediği için `kanit-eslemesi.json`'a yeni kayıt eklenmedi.
- [x] Sürüm notu yazıldı (metin `specs/done/0183-uygulama-plani.md` §6): güncellemeden sonra yanlış bayrak taşıyan kalemler açılıp kaydedilerek düzeltilir (göç yok, X2); bugüne kadar faturasız görünen kalemlerin KDV'si dönemin indirilecek KDV toplamına girmemiştir; tam ödenmiş bir kalem düzeltilince taksitli kalemde KDV tutarında yeni bir taksit doğar, satırsız kalemde kalan açılır ve kalem kısmen ödenmiş görünür (R15/3); faturasız ve tevkifatlı bayrağı birlikte taşıyan kalem bir kutu kaldırılana kadar kaydedilemez (R10/2); türü kutusu olmayan bir davranışa çevrilmiş kalemlerin bayrak kalıntısı ilk kayıtta düşer (R2/2).
- [x] `npm test` yeşil: `VITEST_ELECTRON=skip` 657 dosya / 9341 test, `VITEST_ELECTRON=only` 18 dosya / 29 test; `npm run lint` 0 hata (64 uyarı, tabanla aynı).
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [x] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 2 | QA turu (16 bulgu) |
| **Düzeltme turu sayısı** | 1 | triyaj (2 test bulgusu) |
| **Bulgu gerçek/gürültü oranı** | 2 / 0 | AC-23'ün adlı testi yoktu; R12'nin kardeş anahtar kalıntısı davranışla sınanmıyordu |
| **Regresyon sayısı** | 0 | |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** Bir kuralın "neden" cümlesinde anılan hâl (burada makina atamalı kalemde duran eski model satırları) fikstürde yoksa, yalnız listenin şeklini ölçen test mutasyonu yakalar ama davranışı yakalamaz; spec'in açıkça yazdığı her kalıntı hâli fikstüre girmeli ve gövdede iddia edilmeli.
