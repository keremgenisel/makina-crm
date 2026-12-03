# 0168 — Ortaklar cari hesabı, temettü ve huzur hakkı

| | |
|---|---|
| **Durum** | Uygulamada (plan onaylandı 2026-12-03, `specs/0168-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-03 plan turu) |
| **Sahip** | Analist yazdı; geliştirme: plan `specs/0168-uygulama-plani.md` |
| **Onaylayan** | Takım Yöneticisi |
| **Etkilenen alanlar** | Kasa ekranı (`src/components/Kasa.jsx`, yeni bölüm `kasa/OrtakCarileri.jsx`); hareket motoru `src/lib/kasa.js`; yeni küçük liste `ortaklar` (Ayarlar › Firma); `electron/db.cjs` `hesap_hareketleri` yeni alan |
| **Bağımlı spec'ler** | 0155 (tedarikçi avansı: bu işin birebir emsali), 0024 (kasa ve hareket modeli), 0073 (hareket düzenleme), 0052 (Kasa sekme izni), 0166 (şirket türü) |

---

## Intent

Şirket 2027'de Ltd'ye geçiyor ve üç ortağı var. Bugün bir ortak şirketten para çekerse kasadan çıkan bir hareket görünüyor, **kime gittiği kayıtlı olmuyor**. Şahıs işletmesinde bu bir muhasebe ayrıntısıydı; Ltd'de vergi konusuna dönüşüyor, çünkü ortağın şirketten çektiği para 131/331 hesaplarında izlenir ve üzerine adat faizi, örtülü sermaye ve transfer fiyatlandırması kuralları işler.

Uygulamanın yapması gereken şey vergi hesabı değil, **izlenebilirlik**: hangi hareketin hangi ortağa ait olduğunun kayıtlı olması. Yıl sonunda muhasebe bunu ayıklayabilsin. Buna ek olarak Ltd ile birlikte iki yeni ödeme biçimi doğuyor: ortağa düzenli ödenen **huzur hakkı** ve kârdan dağıtılan **temettü**. İkisi de bugün kasadan çıkan isimsiz birer hareket olarak görünüyor. Huzur hakkının gelir vergisi stopajı bugünkü personel mekanizmasında yok (QA turunda ölçüldü, R20) ve bu spec'in kapsamı dışındadır (X9).

Bu iş, uygulamada iki kez yazılmış bir mekanizmanın üçüncü örneğidir: çalışan avansı (spec 0024 B) ve tedarikçi avansı (spec 0155) aynı hareket tablosunu, aynı iki yönlü kovayı ve aynı ekstre deseni kullanıyor. Ortak cari hesabı bunların kardeşidir.

**Ama birebir devralınamaz** (QA turunda düzeltilen iddia; spec'in ilk hâli "yeni bir kavram getirmez" diyordu). Üç ölçüm işin şeklini değiştirdi. **Avans kovası tek yönlüdür:** `tedarikciAvanslari` açık avans tutuyor ve doğrulayıcı geri ödemeyi onunla sınırlıyor, oysa ortak cari hesabı işaretsizdir ve şirket ortağa da borçlu olabilir, yani sınır devralınamaz (R10/2). **Doğrulayıcı avans türüne çivilenmiş:** `avansDogrula` kaydı `tur: "avans"` sabitiyle yazıyor ve sekiz yer o dizeye bakıyor, yani "üçüncü taraf" ile "yeni tür" aynı iş değil (R6/2). **"Ortak" sözcüğü bu kod tabanında zaten paylaşılan demek** (ortak gider, ortak kova, `kapanisOrtaklari`), yani ad tuzağı baştan çözülmeli (C1).

---

## Requirements

### A. Ortak listesi

- **R1.** Ortaklar küçük bir tanım listesidir: ad ve pay oranı. Bölümün adı `ortaklar`, kayıt alanı `ortakCariId` (C1'in ad tuzağı kuralı).
- **R1/2.** Ad zorunludur, kırpılır ve en çok **80 karakter**dir; aynı ad iki kez eklenemez (`trLower` karşılaştırmasıyla) ve nedeni yazılır.
- **R2.** Liste Ayarlar › Firma altından yönetilir (ekle, düzenle, sil).
- **R3.** Ortak listesi **çöp kutusuna girmez, kalıcı silinir** (`calisanlar` emsali: meta JSON satırı, `deletedAt` yok) ve hareketi olan ortak silinemez, nedeni kullanıcıya yazılır. Çöp kutusu kuralı yalnız **hareketler** içindir (R26). Aynı soruyu cevaplayan çalışan listesi de bugün çöpe gitmiyor; tek listede iki silme deseni gereksiz zincir demektir.
- **R4.** Pay oranı yüzdedir ve toplamı 100 olmak zorunda değildir (eksik ya da fazla girilirse ekran uyarır, engellemez).
- **R4/2.** Oranın biçimi: sıfırdan büyük, en çok **100**, en çok **iki ondalık** (`malzeme.fireDogrula` ve `katDogrula` emsali); belirsiz sayı reddedilir (`tutarGirdisi` kuralı). Oran **boş bırakılabilir**; boşsa ortak temettü önerisine girmez ve nedeni yazılır (sessiz sıfır pay üretilmez).
- **R5.** Ortak listesi çalışan listesinden ayrıdır: aynı kişi hem ortak hem çalışan olabilir ve iki kayıt birbirine bağlanmaz.

### B. Ortak cari hareketi

- **R6.** Ortak cari hareketi iki yönlüdür: ortağın şirkete **koyduğu** para (hesaba giren) ve şirketten **çektiği** para (hesaptan çıkan).
- **R6/2.** Hareket **yeni bir türdür** (`ortakCari`), `avans` türünün üçüncü tarafı değil; doğrulaması ayrı fonksiyondur (`ortakCariDogrula`, `tedarikciAvansDogrula` emsali). `avansDogrula`'nın yalnız taraf denetimi genişler (C2), kaydı değişmez: o kayıt `tur: "avans"` sabitiyle yazılıyor ve `geriOdemeMi`, `kovaSira`, `tedarikciAvansMi`, `hesapsizOdemeler`, `hareketOzeti`, `HAREKET_COP_TUR`, `hareketIzni`, `KASA_SEKMELI_HAREKETLER` o dizeye bakıyor. Avans türüne binmek `avansBorclari`'nın çalışan kümesini ve `hareketOzeti`'nin `avansKirilimi`'ni kirletirdi; ayrı tür `KALEM_KAPATAN_TURLER` dışında kaldığı için R12'yi kendiliğinden sağlar.
- **R6/3.** Yön **iki değerde de açıkça yazılır** (0151'in düzeltme emsali); okuma `yon` yokluğunu bir yöne saymaz ve tanınmayan değeri reddeder. Avans türü çıkan yönü hiç yazmıyor (yokluk çıkan demek), ama işaretsiz bir bakiyede yokluğu yöne saymak sessiz hataya açıktır.
- **R6/4.** Düzenlemede hareketin ortağı değiştirilebilir (A ortağından B ortağına); onay istenmez, çünkü iki bakiye de okuma anında türer.
- **R7.** Hareket bir ortağa bağlıdır; ortaksız ortak cari hareketi kaydedilemez.
- **R7/2.** Açıklama zorunlu değildir, kırpılır ve en çok **200 karakter**dir; **çekiliş yönünde** boş açıklama uyarı doğurur ama engellemez (X1'e göre faizi muhasebe hesaplayacak, dayanağı bu satırdır).
- **R7/3.** Tarih ortak doğrulayıcıdan geçer (`gecerlilik.gecerliGunMu`) ve **gelecek tarih reddedilir** (0151'in düzeltme kuralıyla aynı); geçmiş tarih serbesttir.
- **R8.** Hareket bir kasa hesabına bağlanabilir ya da hesapsız kalabilir; hesaplı hareket bakiyeye girer, hesapsız girmez (bugünkü kural).
- **R8/2.** Hesapsız ortak hareketi Kasa'nın **hesapsız kayıtlar listesinde** kendi sayacıyla görünür ve **kapsam dışı bırakılabilir** (ödeme ve avans emsali). `hesapsizOdemeler` türleri tek tek sayıyor (`odeme`, `avans`, `duzeltme`); eklenmeyen tür listede hiç görünmez. Düzeltmenin kapsam dışı bırakılamaması bakiyeyi düzelten teknik kayıt olduğu içindi, ortak hareketi gerçek para hareketidir.
- **R8/3.** Hesap silinirken ortak hareketi **taşınabilir ve hesapsız bırakılabilir** (ödeme emsali; spec 0056). `hesapTasimaPlani` tür başına kural yazıyor (virman karşı bacak olamaz, verilen çek yalnız TL banka, düzeltme kendi dalında) ve tanınmayan tür sessizce taşınabilir kümesine düşüyor; kural yazılmazsa sonraki okuyucu bunu atlanmış sanar.
- **R9.** Döviz hesaptan yapılan ortak hareketi, spec 0152'nin döviz alanlarıyla kaydedilir ve kuru donar.
- **R9/2.** Bakiye **para birimi başına** tutulur (AC-17) ve para birimleri **toplanmaz**; kur farkı hesaplanmaz, ekran "para birimleri ayrı izlenir, kur farkı muhasebede hesaplanır" ibaresini yazar. Spec 0155'in avans kovası kur farkını kova kapanışında hesaplıyor, ortak cari hesabında ise kapanış anı yoktur (R10/2); iki para birimini tek bakiyeye indirmek hangi kurun kullanılacağı sorusunu doğurur ve o bu spec'in kapsam dışı bıraktığı muhasebe kararıdır (X1'in kardeşi).
- **R10.** Ortak bazında **bakiye** okuma anında türetilir: koyduğu eksi çektiği. Bakiye saklanmaz.
- **R10/2.** Bakiye **işaretsizdir ve iki yönlüdür:** çekiş koyduğundan fazla olabilir, kayıt reddedilmez. Avans kovasının sınırı (`"Geri ödeme açık avanstan fazla olamaz"`) devralınmaz; kova yürütmesi sınır kuralı olmadan devralınır. Ekran bakiyeyi iki yönlü yazar ("ortağın şirketten alacağı" / "ortağın şirkete borcu", 0155'in ekstre başlıklarının emsali). Ters sınır konursa ortağın para çekmesi uygulamada engellenirdi; bu bir muhasebe gerçeğidir, hata değil.
- **R11.** Ortak bazında **ekstre** vardır: hareketler tarih sırasıyla, yürüyen bakiyeyle.
- **R11/2.** Ekstre ortak `EkstrePenceresi`'ni kullanır (spec 0156: `wide maxWidth={1080}`, sayfalanmaz, devir en üstte bir kez) ve her satır kendi para biriminde yazılır; bakiye para birimi başınadır (R9/2).
- **R12.** Ortak cari hareketi gider değildir: gider raporuna, makina maliyetine, kovalara ve borç özetine girmez.

### C. Temettü

- **R13.** Temettü dağıtımı brüt tutar, stopaj oranı, kesilen stopaj ve ortağa ödenen net ile tanımlanır.
- **R13/2.** Temettü **iki harekettir ve tek işlemde yazılır** (0049'un kendi çek planı ve 0084'ün dönem ödemesi emsali): ortak cariye **net** çıkan, vergi dairesine **kesilen stopaj**. Brüt ve oran saklanmaz; ikisinin toplamından okunur ve ekranda gösterilir. Hareketin tek tutar alanı var, üçüncü bir rakamı saklamak hareket tablosuna temettüye özgü sütun eklemek demektir.
- **R13/3.** Temettü hareketinin açıklaması tek sabitten yazılır ("Temettü · `<dönem>`") ve ekstrede satırın kendi etiketi olur; ortağın kendi çekişinden ayırmak için alt tür eklenmez.
- **R14.** Stopaj oranı **ayardan** gelir ve kullanıcı tarafından güncellenir; koda yazılmaz. Alan spec 0167'nin `appSettings.vergiAyarlari` oran tablosuna **tarihli** eklenir (`{ from, …, temettuStopaji }`); `giderAyarlari.stopajOrani`'na dokunulmaz, o alan **kira stopajıdır** (varsayılanı 20, Ayarlar'daki adı "Varsayılan kira stopaj oranı"). Kira oranını paylaşmak iki kavramı tek rakama bağlardı; vergi ayarları zaten tarihlidir ve mevzuat değişince eski dağıtımın oranı değişmemelidir.
- **R15.** Ortağa ödenen net tutar ortak cari hesabına çıkan olarak işlenir.
- **R16.** Kesilen stopaj vergi dairesine ödenecek bir yükümlülük olarak görünür; ödeme hatırlatıcısına girer. Vadesi temettü kaydında kullanıcıdan alınır.
- **R16/2.** Stopaj **gider kalemi olarak girilmez**, hatırlatıcının **beşinci ve ayrı kaynağıdır** (0092 ve 0167 emsali): kendi saf kitaplığından gelir, Anasayfa kartında beşinci sayı ve pencerede beşinci bölüm olur, Giderler ekranının "Hatırlatma kapsamı" süzgeci bu bölümü **kapsamaz**. `odemeHatirlatmalari` yalnız gider kalemi okuyor ve 0167'nin dördüncü kaynağı yalnız kapanmış vergi dönemlerinin donmuş taksitlerini okuyor; gider kalemi yapmak stopajı gider raporuna ve kâr zarar tablosuna sokar, R18 ile C5'i birlikte çiğnerdi.
- **R17.** Temettü, pay oranına göre ortaklar arasında bölünerek önerilir; kullanıcı rakamları düzeltebilir. **Dağıtımın kendisi kayıt değildir:** pencere öneriyi hesaplar, kullanıcı düzeltir, sonuç ortak başına iki harekettir (R13/2) ve ekranda dağıtım hareketlerden okunur (aynı gün ve aynı açıklama etiketiyle). Üçüncü bir veri bölümü beşli kural, birleştirme ve çöp zinciri demekti; iki hareket aynı bilgiyi taşıyor. Dağıtımın belgesi kapsam dışıdır (X3).
- **R18.** Temettü kârdan dağıtılır, gider değildir: gider raporuna ve kâr zarar tablosuna gider olarak girmez.

### D. Huzur hakkı

- **R19.** Huzur hakkının **brütü ve ödemesi** yeni bir mekanizma değildir: var olan personel gider türü ile kaydedilir.
- **R20.** **Ölçüm yapıldı ve koşul sağlanmadı** (2026-12-03 QA turu, Ölçüm W): personel kaleminin dört hedefi (maaş resmi, maaş elden, ek ödeme resmi, ek ödeme elden) huzur hakkının brütünü ve ödemesini karşılıyor, ama **gelir vergisi stopajını karşılamıyor**: `stopajKurus` yalnız `DAVRANIS.KIRA`'da sıfırdan büyük döner, stopaj hedefi yalnız kira kaleminde açılır, SGK ise ayrı davranıştır. Bu bölüm bu yüzden bir **gider türü tanımı**dır; huzur hakkı stopajı bu spec'in kapsamı dışındadır (X9) ve kendi işine bırakılır.
- **R21.** Huzur hakkı ödemesi ortak cari hesabına **girmez**: ücret niteliğindedir, ortağın şirketten alacağı değildir.

### E. Ekran ve izin

- **R22.** Ortak carileri Kasa ekranında kendi bölümünde görünür; çalışan avansları ve tedarikçi avansları bölümlerinin kardeşidir.
- **R23.** Bölüm ortak başına bakiyeyi listeler; satırdan hareket girilir ve ekstre açılır.
- **R23/2.** Bölüm **bütün ortakları** listeler, bakiyesi sıfır olanı da ("bakiye yok" ibaresiyle); gizlemek ortağın hiç hareketi olmadığı izlenimi verirdi.
- **R24.** Hareketler Kasa'nın hareket listesinde ortağın adıyla görünür.
- **R24/2.** Aylık Gider ve Kasa Raporu'na (spec 0047) **tek toplu satır** girer ("Ortak cari hareketi", giren ve çıkan toplamıyla, **adsız**; 0060'ın "Personel ödemeleri" toplu satırının emsali) ve ortak başına kırılım rapora girmez. `hareketOzeti` tür başına kova tutuyor ve raporun HAREKETLER tablosu onu basıyor: tür eklenmezse rapor hareketi hiç görmez, satırın adı ortak adı olursa C7 kırılır.
- **R25.** Ortak cari hareketi kendi izniyle girilir: kimlik **`ortak_cari`**, yeri Kasa işlemleri grubudur. İzin **beş yere birlikte** yazılır: `GIDER_ACTION_GROUPS`'un Kasa grubuna etiketiyle, `KASA_EYLEM_IDLERI`, `KASA_ETKISIZ_IDLERI`, sunucuda `hareketIzni`'nin yeni dalı ve `KASA_SEKMELI_HAREKETLER`. `hareketIzni` tanınmayan türü **`gider_odeme`'ye düşürüyor**, yani dal eklenmezse ortak hareketi Kasa izni değil Giderler iznini isterdi; 0151 düzeltme türünde tam bu beş yeri saydı.
- **R25/2.** `avans` izninin etiketi düzeltilir: bugün "Çalışana avans ver ve sil" yazıyor, oysa spec 0155'ten beri aynı izin tedarikçi avansını da kapsıyor. Yeni metin "Avans ver ve sil (çalışan ve tedarikçi)" olur; ortak hareketi kendi kimliğini kullanır.
- **R26.** Ortak cari hareketleri çöp kutusuna gider ve geri alınabilir (bugünkü hareket kuralı).
- **R27.** Hiç ortak tanımlanmamışken bölüm boş durumunu gösterir ve Ayarlar'ı adres gösterir.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Yeni hareket tablosu yok, yeni tür var:** ortak cari hareketi `hesap_hareketleri` tablosunun **yeni bir türüdür** (`ortakCari`, R6/2) ve ortağı yeni bir alanda taşır (dört nokta kuralı; `calisanId` ve `tedarikciId` emsali, boşken gövdeye yazılmaz). **Ad tuzağı kuralı:** "ortak" bu kod tabanında **paylaşılan, genel** demektir (ortak gider, `kovalar.ortak`, `kapanisOrtaklari`, `ortakGiderKaynagi`, `kismiOrtak`), bu yüzden alan ve fonksiyon adları ortak cariyi açıkça söyler: `ortakCariId`, `ortakCariBakiyeleri`, `ORTAK_CARI_*`. Kaynak taraması çıplak `ortakId` ve `ortakBakiyeleri` adlarını yasaklar ve ortak gider ailesiyle karışmayı engeller ("mesai", "hammadde" ve "Fabrika Teslim" tuzaklarının dersi).
- **C2.** **Taraf tekildir:** bir harekette çalışan, tedarikçi ve ortak cari alanlarından en çok biri dolu olabilir; ikisi birlikte gelirse kayıt reddedilir. Metin tek sabittir ve üç tarafı sayacak biçimde genişler (bugünkü `IKI_TARAF_HATASI` yalnız çalışan ile tedarikçiyi anıyor).
- **C3.** **Tek okuyucu:** ortak cari bakiyeleri `kasa.js` içinde tek fonksiyondan okunur (`ortakCariBakiyeleri`; `avansBorclari` ve `tedarikciAvanslari` emsali); ekranlar kendi toplamasını yazmaz (tarama).
- **C4.** **Bakiye motorun tek yolundan:** hesap bakiyesine katkı `hesapBakiyeleri`'nin var olan döngüsüne yeni bir tür dalı olarak eklenir; ikinci bir bakiye hesabı yazılmaz.
- **C5.** **Ortak cari gider tarafını hiç etkilemez** (R12, R18): `hesaplaGiderRaporu`, `borcOzeti`, `odemeleriUygula`, makina maliyeti ve parti payı çıktıları ortak hareketi olan ve olmayan veride birebir aynıdır (kıyas testi).
- **C6.** **Stopaj oranı koda yazılmaz** (R14): ayar alanından okunur, kaynakta sabit oran aranır ve bulunamaz (tarama).
- **C7.** Ortak adı **hiçbir yazdırma ve dışa aktarma çıktısına girmez.** İki katmanlı korunur: (1) `gider-gizlilik.test.js`'in yasaklı ad listesine `ortaklar` ve `ortakCariId` eklenir (desenin uygulandığı dört dosya bu listeyi okumuyor, çatışma yok); (2) **çıktı temelli tarama** yazılır (0047 ve 0167 C6 emsali): ayırt edici bir ortak adıyla üretilen Aylık Gider ve Kasa Raporu ile dışa aktarma dosyaları taranır. Rapora yalnız adsız toplu satır girer (R24/2). Çöp kutusu satırı ortak adını yazabilir (spec 0155'in tedarikçi istisnası emsali).
- **C8.** Para hesapları kuruş tamsayısıyla yapılır.
- **C9.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C10.** **Kilit zinciri yazılır:** yeni kilit alanı `ortak_cari` (`KILIT_ALANLARI`'na etiketi ve pencereleriyle: `src/components/kasa/OrtakCarileri.jsx`, `src/components/Kasa.jsx`), Ayarlar paneli `ayar:ortaklar` (`AYAR_KILITLI`). `kilit-alanlari.test.js` veri yazan yeni bileşeni zorunlu kıldığı için atlanamaz.

### KAPSAM DIŞI

- **X1.** Adat faizi hesabı — *neden:* oran ve yöntem muhasebe kararıdır, yıl sonunda hesaplanır; uygulama hareketi kaydeder, faizi hesaplamaz.
- **X2.** Örtülü sermaye ve transfer fiyatlandırması denetimi — *neden:* mevzuat yorumu gerektirir, uygulamanın işi değil.
- **X3.** Temettü stopajının beyanı ve ödeme belgesi — *neden:* beyan muhasebenin işi; uygulama yalnız tutarı ve vadeyi hatırlatır.
- **X4.** Sermaye artırımı, pay devri, ortaklık yapısı değişikliği — *neden:* ticaret hukuku konusu; pay oranı tek alan olarak yeterli.
- **X5.** Ortak cari bakiyesinin kâr zarar tablosuna ya da bilançoya girmesi — *neden:* bilanço kavramı uygulamada yok (spec 0167 X5 ile aynı sınır).
- **X6.** Faturasız hareketlerin nakit tarafının otomatik olarak ortak cari hesabına aktarılması — *neden:* bu bir muhasebe ve beyan kararıdır, geçişten önce muhasebeyle konuşulması gerekir; uygulama kendiliğinden kayıt üretmez.
- **X7.** Huzur hakkı için ayrı bir mekanizma — *neden:* personel gider mekanizması yeterli (R19, R20).
- **X8.** Ortak başına yetki (bir kullanıcının yalnız kendi cari hesabını görmesi) — *neden:* uygulamada okuma filtresi hiç yok ve üç ortak da aynı şirketi yönetiyor.
- **X9.** Huzur hakkının gelir vergisi stopajı — *neden:* ölçümde bugünkü personel mekanizmasının stopajı karşılamadığı görüldü (R20); stopaj hedefi yalnız kira davranışında açılıyor ve bunu açmak personel kaleminin dört hedefli yapısını değiştirir. Kendi işine bırakılır; o güne kadar huzur hakkının brütü personel kalemi olarak girilir ve stopajı muhasebe hesaplar.

---

## Context

**Hareket tablosu üçüncü tarafı taşımaya hazır.** `electron/db.cjs`: `hesap_hareketleri (id, tur, tarih, tutar, yontem, hesapId, karsiHesapId, giderId, taksitId, tamKapatir, kaynak, gocKaynak, aciklama, calisanId, deletedAt, yon, dovizTutar, kur, paraBirimi, karsiTutar, karsiParaBirimi, tedarikciId)` **ve `cekId`** (yirmi ikinci sütun; `CREATE TABLE`'da değil, `ensureColumns` ile gelir, spec'in ilk hâli onu atlıyordu). `calisanId` spec 0024 B ile, `tedarikciId` spec 0155 ile eklendi; ikisi de dört nokta kuralıyla ve boşken gövdeye yazılmadan. Ortak cari alanı üçüncüsüdür ve aynı yolu izler. `cekId`'li hareketin düzenlenemez ve silinemez olması (spec 0073) ortak türünü etkilemez: ortak hareketi çek taşımaz.

**İki yönlü kova mekanizması iki kez yazıldı.** `kasa.avansBorclari(hareketler, giderler)` (`kasa.js:740`) çalışan avanslarını, `kasa.tedarikciAvanslari(hareketler, giderler)` (**`kasa.js:841`**) tedarikçi avanslarını okuyor. İkisi de para birimi başına kova tutuyor, hareketleri tarih sırasıyla yürütüyor ve açık bakiye döndürüyor. Doğrulama `avansDogrula(form, { calisanlar, hesaplar, tedarikciler, hareketler, giderler })` (**`kasa.js:903`**) iki tarafı ayırıyor, ama tedarikçi dalını kendi doğrulayıcısına veriyor ve çalışan dalının kaydını `tur: "avans"` sabitiyle yazıyor. (İki satır numarası QA turunda düzeltildi; spec'in ilk hâli `:827` ve `:889` diyordu.)

**Kova emsali sınırıyla birlikte gelmiyor** (QA turunda düzeltilen iddia). Tedarikçi kovası `acikK` tutuyor ve doğrulayıcı geri ödemeyi onunla sınırlıyor ("Geri ödeme açık avanstan fazla olamaz"); `kovaAdimi` döviz kovası açığı sıfıra inince lira kalıntısını (kur farkını) sıfırlıyor ve hiçbir yere yazmıyor. Ortak cari hesabında ne tek yön ne kapanış anı var: bakiye eksiye iner (R10/2) ve kur farkı hesaplanmaz (R9/2).

**Avans hareketi `yon` alanıyla iki yönlü.** `hesapBakiyeleri` (`kasa.js:116-117`) avans hareketini `yon === AVANS_YON.GIREN` ise giren, değilse çıkan olarak işliyor; **çıkan yön hiç yazılmıyor** (`avansDogrula` yalnız `giren` değerini kayda koyuyor), oysa spec 0151'in düzeltme türü iki yönü de açıkça yazıyor. Ortak cari hareketi aynı alanı kullanır ama düzeltme geleneğini izler: iki yön de açıkça yazılır (R6/3).

**Tür başına kurulmuş altı yer var ve hepsi tek tek sayıyor.** `hesapsizOdemeler` üç tür (`odeme`, `avans`, `duzeltme`), `hareketOzeti` tür başına kova, `HAREKET_COP_TUR` beş tür, `hareketIzni` tür başına izin (**tanınmayan tür `gider_odeme`**), `KASA_SEKMELI_HAREKETLER` üç tür, `hesapTasimaPlani` virman ve verilen çek için ayrı kural. Yeni tür bunların hepsine açıkça yazılır (R8/2, R8/3, R24/2, R25). Türe bakmayan iki yer kendiliğinden doğru çalışıyor: `hesapKullanimi` hesaba bağlı her hareketi sayıyor (hesap korunur) ve `hareketDuzenlemeDurumu` tanınmayan türü düzenlenebilir sayıyor (R13 bedava).

**Gider tarafı yalıtımı kendiliğinden geliyor.** `KALEM_KAPATAN_TURLER` yalnız `{ odeme, mahsup }`; yeni tür oraya girmediği için gider raporu, borç özeti, `odemeleriUygula`, makina maliyeti ve parti payı ortak hareketini hiç görmez (R12, C5).

**Döviz altyapısı hazır.** Spec 0152 ile hareketler `dovizTutar`, `kur`, `paraBirimi` taşıyor ve spec 0155 ile tedarikçi avansı döviz hesaptan girilebiliyor; ortak hareketi aynı alanları kullanır (R9).

**Temettü stopajının bariz ayarı dolu.** `appSettings.giderAyarlari.stopajOrani` var, varsayılanı 20 ve anlamı **kira stopajıdır** (`SettingsGider.jsx`'te erişilebilir adı "Varsayılan kira stopaj oranı", motorda `kiraHesapla` ve `stopajKurus` onu okuyor). Temettü oranı bu alanı paylaşmaz, spec 0167'nin tarihli oran tablosuna girer (R14).

**Hatırlatıcının dört kaynağı da stopajı okuyamaz.** `odemeHatirlatmalari(giderler, …)` yalnız gider kalemlerinin ödeme hedeflerinden satır kuruyor; spec 0092 "kapsam bitişi"ni üçüncü sayı olarak, spec 0167 `vergiTaksitHatirlatmalari`'nı dördüncü sayı olarak ekledi ve o ikincisi **yalnız kapanmış vergi dönemlerinin donmuş taksitlerini** okuyor. Temettü stopajı ne gider kalemi ne vergi dönemi taksididir, bu yüzden beşinci kaynaktır (R16/2).

**Huzur hakkı stopajı bugünkü mekanizmada yok** (QA turunda düzeltilen iddia). `gider.stopajKurus` yalnız `DAVRANIS.KIRA`'da sıfırdan büyük döner ve stopaj ödeme hedefi yalnız kira kaleminde açılır; personel kaleminin dört hedefi (maaş resmi, maaş elden, ek ödeme resmi, ek ödeme elden) brütü ve ödemeyi karşılar, stopajı karşılamaz. R20'nin koşulu bu yüzden sağlanmadı ve stopaj kapsam dışına yazıldı (X9).

**Kasa ekranı bölüm bölüm kurulu.** `Kasa.jsx:684` `CalisanAvanslari`, `:687` `TedarikciAvanslari` bileşenlerini çiziyor; ikisi de `bugun`, `aktifKullanici`, taraf listesi, `hesapHareketleri`, `setHesapHareketleri`, `kasaHesaplari` alıyor. Üçüncü bölüm aynı imzayla eklenir.

**Ortak listesi için emsal `calisanlar`.** Çalışanlar `{ id, ad }` küçük listesi olarak meta JSON'da tutuluyor (sütun göçü gerektirmeyen desen) ve `CalisanManager` `useSimpleDefList` kancasıyla yönetiliyor. Ortaklar listesi aynı yapıdadır, farkı pay oranı alanıdır. Zincirin kalanı da hazır emsaldir: `MERGE_KEYS`'te kayıt, yedek paketi "Tanımlar", `BOLUM_ADLARI`'nın iki sözlüğü, sunucuda `SECTION_GROUP: "settings"` ve `BOLUM_SEKMELERI: ["settings"]`. **Tek sapma:** `calisanlar`'ın `deletedAt` alanı yok, yani çöp kutusuna girmiyor; ortak listesi de girmez (R3) ve çöp kuralı yalnız hareketler içindir (R26).

**Gizlilik sınırı kurulu ve testli.** `gider-gizlilik.test.js` çalışan adını ve çalışan bazlı tutarı yazdırma ile dışa aktarma çıktılarında yasaklıyor; spec 0155'te tedarikçi avansı için çöp kutusu satırı istisna edilmişti (tedarikçi adı yazılabilir, çalışan adı yazılamaz). Ortak adı çalışan tarafındaki kurala tabidir: kişi adıdır ve çıktıya girmez (C7).

**Temettü kavramı 0167'de yok.** Spec 0167'nin `karVergi.js`'i kâr, matrah, vergi ve taksit biliyor; kâr dağıtımı kavramı taşımıyor ve gider türü eşlemesinin değerleri (`alis`, `genelUretim`, `genelYonetim`, `finansman`, `kkeg`, `yok`) temettüyü kapsamıyor. Temettü kârdan dağıtılır, gider değildir (R18); kullanıcı yanlışlıkla gider kalemi olarak girerse eşlemeyi "tabloya girmez" yapmalıdır, bu yüzden R13/2 hareketi gider kalemi yapmıyor.

**Takvim ve sıra:** bu iş Ltd geçişiyle birlikte anlam kazanıyor. Geçişten önce yapılması zorunlu değil, ama geçişten sonra geriye dönük girilmesi zor: ortak hareketleri gün gün olur ve sonradan hangi çekilişin hangi ortağa ait olduğunu hatırlamak güçtür. Spec 0167 (Kâr ve Vergi) temettü tutarını kârdan okuyacağı için bu spec ondan sonra gelir.

**Muhasebeyle konuşulacak konu, yazılım işi değil:** faturasız hareketlerin nakit tarafı bugün kasada duruyor. Ltd'de bu para ortaklar cari hesabına düşer ve orada açıklanması gerekir. Uygulama bunu kendiliğinden yapmaz (X6); kararı muhasebe verir, kullanıcı hareketi elle girer.

### QA turunda ölçülenler (2026-12-03)

Bütün ölçümler `cd811315` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Hareket tablosu | Yirmi iki sütun: `CREATE TABLE`'daki yirmi bir + `ensureColumns` ile `cekId`; spec'in listesi `cekId`'yi atlıyordu |
| B | `avansDogrula`'nın kaydı | `tur: "avans"` **sabiti** ile yazılıyor; tedarikçi dalı kendi doğrulayıcısına veriliyor (R6/2) |
| C | `"avans"` dizesine bakan yerler | Sekiz: `geriOdemeMi`, `kovaSira`, `tedarikciAvansMi`, `hesapsizOdemeler`, `hareketOzeti`, `HAREKET_COP_TUR`, `hareketIzni`, `KASA_SEKMELI_HAREKETLER` |
| D | Tedarikçi kovası | `acikK` tutuyor ve doğrulayıcı geri ödemeyi onunla sınırlıyor ("Geri ödeme açık avanstan fazla olamaz"): tek yönlü (R10/2) |
| E | `kovaAdimi` | Döviz kovası açığı sıfıra inince lira kalıntısını kur farkı olarak sıfırlıyor, hiçbir yere yazmıyor; ortak caride kapanış anı yok (R9/2) |
| F | `hesapBakiyeleri` avans dalı | `kasa.js:116-117`, iddia doğru; `yon === GIREN` giren, değilse çıkan |
| G | `yon` yazım geleneği | Avans **yalnız `giren`** yazıyor (çıkan yokluktur), düzeltme iki yönü de yazıyor (R6/3) |
| H | `hesapsizOdemeler` | Üç tür tek tek sayılıyor (`odeme`, `avans`, `duzeltme`); eklenmeyen tür listede hiç görünmez (R8/2) |
| I | Kapsam dışı (0058) | Ödeme ve avans kapsam dışı bırakılabiliyor, düzeltme **bilinçli olarak** bırakılamıyor (R8/2) |
| J | `hareketOzeti` | Tür başına kova (`odeme`, `virman`, `avans`, `mahsup`, `duzeltme`) ve 0047 raporu onu basıyor (R24/2) |
| K | `KALEM_KAPATAN_TURLER` | Yalnız `{ odeme, mahsup }`: yeni tür gider tarafını hiç etkilemez (R12, C5 bedava) |
| L | `hesapKullanimi` | Türe bakmadan hesaba bağlı her hareketi sayıyor: hesap kendiliğinden korunur |
| M | `hesapTasimaPlani` | Tür başına kural (virman karşı bacak olamaz, verilen çek yalnız TL banka, düzeltme kendi dalında); tanınmayan tür sessizce taşınabilir (R8/3) |
| N | `hareketDuzenlemeDurumu` | Tanınmayan türü düzenlenebilir ve silinebilir sayıyor: R13 kendiliğinden sağlanıyor |
| O | `HAREKET_COP_TUR` ve etiket | Beş tür; ad yalnız `tur === "avans" && tedarikciId != null` dalında yazılıyor (ortak için dal gerekir, C7) |
| P | `hareketIzni` | Tür başına izin, **tanınmayan tür `gider_odeme`'ye düşüyor**: dal eklenmezse Kasa izni değil Giderler izni istenir (R25) |
| Q | `KASA_SEKMELI_HAREKETLER` | Üç tür (`virman`, `avans`, `duzeltme`) ve `KASA_SEKMELI_KAYITLAR` onu okuyor (R25) |
| R | İzin kümeleri | `KASA_EYLEM_IDLERI` ve `KASA_ETKISIZ_IDLERI` dört ve üç kimlik; `avans` etiketi "Çalışana avans ver ve sil" (0155'ten beri eksik, R25/2) |
| S | `calisanlar` zinciri | Meta JSON satırı (`deletedAt` yok, çöpe girmez); `MERGE_KEYS`, yedek "Tanımlar" paketi, `BOLUM_ADLARI`, `SECTION_GROUP: "settings"`, `BOLUM_SEKMELERI: ["settings"]` hazır emsal (R3) |
| T | Kilit alanları | `calisan` ve `tedarikci` alanları pencere listeleriyle yazılı; yeni bileşen kendi alanını ister (C10) |
| U | `giderAyarlari.stopajOrani` | Var, varsayılanı 20, anlamı **kira stopajı** ("Varsayılan kira stopaj oranı"); `kiraHesapla` ve `stopajKurus` okuyor (R14) |
| V | Hatırlatıcı | `odemeHatirlatmalari` yalnız gider kalemi okuyor; 0167'nin dördüncü kaynağı yalnız kapanmış dönemlerin donmuş taksitleri; kart dört sayı çiziyor (R16/2) |
| W | Huzur hakkı stopajı | `stopajKurus` yalnız `DAVRANIS.KIRA`'da sıfırdan büyük; personel kaleminde stopaj hedefi açılmıyor: R20'nin koşulu sağlanmadı (X9) |
| X | "Ortak" sözcüğü | Kaynakta paylaşılan anlamında: ortak gider, `kovalar.ortak`, `kapanisOrtaklari`, `ortakGiderKaynagi`, `kismiOrtak`; `ortakId` ve `temettu` adları hiç yok (C1) |
| Y | Spec 0167 | `karVergi.js` kâr dağıtımı kavramı taşımıyor; eşleme değerleri temettüyü kapsamıyor (R18) |
| Z | Satır numaraları | `avansBorclari` `:740` ve `Kasa.jsx:684`/`:687` doğru; `tedarikciAvanslari` `:841` (spec `:827` diyordu), `avansDogrula` `:903` (spec `:889` diyordu) |

### QA turunda verilen kararlar (2026-12-03)

**Bloklayıcı**

1. **Ad tuzağı baştan çözülür: `ortakCariId`, `ortakCariBakiyeleri`** (C1) — *neden:* "ortak" bu kod tabanında paylaşılan demek; "mesai", "hammadde" ve "Fabrika Teslim" tuzakları ayrı spec'lerde bulgu olarak yazıldı, dördüncüsünü baştan engellemek bedava.
2. **Yeni tür (`ortakCari`) ve ayrı doğrulayıcı** (R6/2, C1) — *neden:* `avansDogrula` kaydı `tur: "avans"` sabitiyle yazıyor ve sekiz yer o dizeye bakıyor; avans türüne binmek çalışan kümesini ve avans kırılımını kirletirdi.
3. **Bakiye işaretsiz ve iki yönlü, kova sınırı devralınmaz** (R10/2, AC-18) — *neden:* ters sınır konursa ortağın para çekmesi uygulamada engellenir; bu bir muhasebe gerçeğidir.
4. **Temettü iki harekettir ve tek işlemde yazılır** (R13, R13/2) — *neden:* hareketin tek tutar alanı var; üçüncü rakamı saklamak temettüye özgü sütun eklemek demekti.
5. **Stopaj hatırlatıcının beşinci ve ayrı kaynağıdır** (R16, R16/2) — *neden:* dört kaynağın hiçbiri bunu okuyamaz; gider kalemi yapmak stopajı gider raporuna ve kâr zarar tablosuna sokar, R18 ile C5'i birlikte çiğnerdi.

**Önemli**

6. **Temettü oranı 0167'nin tarihli vergi ayarlarına girer** (R14) — *neden:* bariz alan (`giderAyarlari.stopajOrani`) kira stopajıyla dolu; mevzuat değişince eski dağıtımın oranı değişmemeli.
7. **Ortak listesi çöpe girmez, kalıcı silinir** (R3, Definition of Done) — *neden:* emsal `calisanlar` da çöpe gitmiyor; tek listede iki silme deseni gereksiz zincir.
8. **Hesapsız ortak hareketi listelenir ve kapsam dışı bırakılabilir** (R8/2) — *neden:* türler tek tek sayılıyor, eklenmeyen tür görünmez; düzeltme istisnası teknik kayıt olduğu içindi.
9. **İzin kimliği `ortak_cari` ve beş yere birlikte yazılır** (R25) — *neden:* `hareketIzni` tanınmayan türü `gider_odeme`'ye düşürüyor, yani dal eklenmezse yanlış izin istenir.
10. **`avans` izninin etiketi düzeltilir** (R25/2) — *neden:* 0155'ten beri tedarikçi avansını da kapsıyor, etiket yetkiyi olduğundan dar gösteriyor.
11. **Bakiye para birimi başına, kur farkı hesaplanmaz** (R9/2) — *neden:* ortak carinin kova kapanışı yok; iki para birimini tek bakiyeye indirmek hangi kurun kullanılacağı sorusunu doğurur, o da kapsam dışı muhasebe kararı.
12. **0047 raporuna adsız toplu satır girer** (R24/2) — *neden:* tür eklenmezse rapor hareketi hiç görmez, ad yazılırsa C7 kırılır; 0060'ın personel ödemeleri satırı aynı nedenle toplu.
13. **Hesap taşımada ortak hareketi taşınabilir ve hesapsız bırakılabilir** (R8/3) — *neden:* kuralsız bırakmak doğru sonucu verse de 0056'nın listesi eksik kalır.
14. **Pay oranının biçimi ve sınırı yazılır** (R4/2) — *neden:* oran boşken dağıtım sessizce sıfır verir; nedenini yazmak kullanıcıyı Ayarlar'a yönlendirir.
15. **Temettü dağıtımı kayıt değildir** (R17) — *neden:* üçüncü bir veri bölümü beşli kural, birleştirme ve çöp zinciri demekti; iki hareket aynı bilgiyi taşıyor.
16. **Huzur hakkı ölçümü yapıldı, koşul sağlanmadı** (R19, R20, X9) — *neden:* koşullu gereksinim kapsam kararını geliştiriciye bırakır; stopaj hedefi yalnız kira davranışında açılıyor.

**Küçük**

17. **İki satır numarası düzeltildi** (Context, Ölçüm Z) — *neden:* `:827` ve `:889` kaymış; yanlış atıf geliştiriciyi yanlış fonksiyona götürür.
18. **Sütun listesine `cekId` eklendi** (Context) — *neden:* yirmi ikinci sütun `ensureColumns` ile gelir; eksik liste tablonun hazır olduğu iddiasını zayıflatır.
19. **Yön iki değerde de açıkça yazılır** (R6/3) — *neden:* işaretsiz bakiyede yokluğu bir yöne saymak sessiz hataya açık.
20. **Ortak adının kuralı yazıldı** (R1/2) — *neden:* ad çakışması denetimsiz kalırsa iki ortak tek satır gibi okunur.
21. **Açıklamanın kuralı ve çekiliş uyarısı** (R7/2) — *neden:* faizi muhasebe hesaplayacak, dayanağı açıklama satırı.
22. **Tarih ortak doğrulayıcıdan, gelecek tarih reddedilir** (R7/3) — *neden:* `gecerlilik.js` tam bu iş için açıldı, ikinci bir doğrulayıcı gereksiz.
23. **Bölüm bütün ortakları listeler** (R23, R23/2) — *neden:* sıfır bakiyeliyi gizlemek hiç hareketi olmadığı izlenimi verir.
24. **Ekstre ortak pencereyi kullanır** (R11/2) — *neden:* 0156 pencerenin ölçülerini ve devir satırını zaten kurdu.
25. **Düzenlemede ortak değiştirilebilir** (R6/4) — *neden:* iki bakiye okuma anında türüyor, ek kural gerekmez.
26. **Kilit zinciri yazıldı** (C10) — *neden:* `kilit-alanlari.test.js` veri yazan yeni bileşeni zorunlu kılıyor.
27. **Gizlilik iki katmanlı: desen artı çıktı taraması** (C7) — *neden:* dosya düzeyinde ad yasağı tek başına ortak adının rapora sızmasını yakalamaz.
28. **Temettü hareketinin açıklaması tek sabitten** (R13/3) — *neden:* alt tür eklemeden ortağın kendi çekişinden ayırt etmek yeter.
29. **Etkilenen alanlar genişletildi** (başlık tablosu) — *neden:* izin, çöp, birleştirme, yedek, kilit ve hatırlatıcı dosyaları listede yoktu.
30. **Sürüm notu iki maddeyle tamamlandı** (Definition of Done) — *neden:* bölümü göndermeyen eski istemcinin yazımı listeyi silmemeli (0138'in dersi), boşalan oran `undefined` yazılmalı (0091 ile 0161'in dersi).
31. **Yalıtım kıyasının kapsamı yazıldı** (AC-31, Definition of Done) — *neden:* motor çıktısı ile kaydedilen gövde ayrı sorulardır ve ikisi de ölçülmeli.

### QA turu karar kaydı (2026-12-03)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Ad tuzağı ve adlandırma | C1, AC-32 |
| 2 | Bloklayıcı | Yeni tür ve ayrı doğrulayıcı | R6/2, C1, AC-33 |
| 3 | Bloklayıcı | Bakiye işaretsiz, sınır yok | R10/2, AC-18, AC-34, AC-35 |
| 4 | Bloklayıcı | Temettü iki hareket | R13, R13/2, AC-19, AC-36 |
| 5 | Bloklayıcı | Stopaj beşinci kaynak | R16, R16/2, AC-22, AC-37 |
| 6 | Önemli | Oran tarihli vergi ayarında | R14, AC-20, AC-38 |
| 7 | Önemli | Ortak listesi kalıcı silinir | R3, AC-39, Definition of Done |
| 8 | Önemli | Hesapsız liste ve kapsam dışı | R8/2, AC-11, AC-40 |
| 9 | Önemli | İzin beş yerde | R25, AC-30, AC-41 |
| 10 | Önemli | Avans izni etiketi | R25/2, AC-42 |
| 11 | Önemli | Para birimi başına bakiye | R9/2, AC-17, AC-43 |
| 12 | Önemli | Raporda adsız toplu satır | R24/2, AC-44 |
| 13 | Önemli | Hesap taşıma kuralı | R8/3, AC-45 |
| 14 | Önemli | Pay oranının biçimi | R4/2, AC-46 |
| 15 | Önemli | Dağıtım kayıt değil | R17, AC-47 |
| 16 | Önemli | Huzur hakkı stopajı kapsam dışı | R19, R20, X9, AC-48 |
| 17 | Küçük | Satır numaraları | Context, Ölçüm Z |
| 18 | Küçük | `cekId` sütunu | Context, AC-60 |
| 19 | Küçük | Yön açıkça yazılır | R6/3, AC-49 |
| 20 | Küçük | Ortak adının kuralı | R1/2, AC-50 |
| 21 | Küçük | Açıklama kuralı | R7/2, AC-51 |
| 22 | Küçük | Tarih denetimi | R7/3, AC-52 |
| 23 | Küçük | Bütün ortaklar listelenir | R23, R23/2, AC-53 |
| 24 | Küçük | Ekstre penceresi | R11/2, AC-54 |
| 25 | Küçük | Ortak değiştirilebilir | R6/4, AC-55 |
| 26 | Küçük | Kilit zinciri | C10, AC-56 |
| 27 | Küçük | Çıktı temelli gizlilik | C7, AC-57 |
| 28 | Küçük | Temettü açıklaması | R13/3, AC-58 |
| 29 | Küçük | Etkilenen alanlar | Başlık tablosu |
| 30 | Küçük | Sürüm notu | AC-61, Definition of Done |
| 31 | Küçük | Kıyasın kapsamı | AC-31, AC-59, Definition of Done |

### Plan turunda verilen kararlar (2026-12-03)

Takım Yöneticisi planın bütün önerilerini kabul etti.

32. **Stopaj kendi türü (`temettuStopaji`) ve iki yeni sütun: `vade`, `odendi`** (R13/2, R16) — stopaj hareketi temettü anında hesapsız ve ödenmemiş doğar, hiçbir bakiyeye girmez; "Ödendi" işareti hesap ve ödeme tarihi ister, işaretlenince bakiyeye girer ve hatırlatıcıdan düşer. Hesapsız iş listesine yalnız ödenmiş ama hesapsız stopaj girer. *neden:* ödenmemiş stopajı temettü günü bakiyeden düşmek kasadan çıkmamış parayı çıkmış gösterirdi.
33. **Temettü işleminin hareketleri var olan `kaynak` sütunuyla bağlanır** (`kaynak: "temettu:<işlem kimliği>"`; R17) — dağıtım ve brüt bu bağla okunur. *neden:* aynı gün aynı dönem için ikinci dağıtım karışırdı; yeni sütun gerekmez.
34. **Temettü stopaj oranı 0167'nin oran tablosuna eklenir** (`temettuStopaji`, 0–100, boş serbest; R14) — doğrulayıcı ve Vergi Ayarları formu genişler; oran temettü tarihindeki tablodan; tablo yok ya da oran boşsa temettü kaydedilmez ve nedeni yazılır. *neden:* 0167'nin `tabloDogrula`'sı tabloyu yalnız bilinen alanlarla yeniden kuruyor, yeni alan ilk düzenlemede düşerdi.
35. **Temettü yalnız TL** — stopaj liradır; ortak cari hareketi döviz hesaptan girilebilir (R9).
36. **Raporda iki adsız toplu satır** (R24/2) — "Ortak cari hareketi" ve "Temettü stopajı (vergi dairesi)". *neden:* aksi hâlde kasadan çıkan stopaj ödemesi raporda görünmezdi.
37. **AC-31'in okunuşu** — gövdede `ortaklar: []` gider (göndermeyen istemci son ortağın silinmesini sunucuya ulaştıramazdı, 0167 AC-51 emsali); veritabanının meta satırında boş liste yazılmaz. AC-31 "gövdenin bu spec'le gelen tek farkı boş liste" diye okunur.
38. **Ekstrede temettü satırı** — yalnız net çıkan, etiketi "Temettü · `<yıl>`", ayrıntıda brüt ve stopaj; stopaj hareketi `ortakCariId` taşır ama bakiyeyi etkilemez.
39. **Temettü dönemi dört haneli yıl**; açıklama tek sabitten ("Temettü · 2027").
40. **İzin:** ortak hareketi, temettü ve stopajın "ödendi" işareti `ortak_cari` ister ve Kasa sekmesi gerekir; ortaklar paneli Ayarlar sekmesiyle (yeni eylem izni yok, `calisanlar` emsali).
41. **Anasayfa'nın beşinci sayısı yalnız Kasa yetkisiyle** (0167 Karar 41 emsali).
42. **AC-48'in ekranı:** personel gider formunda sabit ipucu (huzur hakkının stopajı bu formda hesaplanmaz).
43. **Ortak silme:** çöpteki hareketi de olan ortak silinemez.
44. **Birleştirme:** `ortaklar` `MERGE_KEYS`'te; yeniden kimliklendirilen ortağın kimliği hareketin `ortakCariId`'sine eşlenir.

---

## Acceptance Criteria

**Ortak listesi**

- **AC-1.** Ortak eklenir, düzenlenir ve silinir.
- **AC-2.** Pay oranı girilir ve yüzde olarak saklanır.
- **AC-3.** Pay oranları toplamı 100 değilse ekran uyarır ama kaydı engellemez.
- **AC-4.** Hareketi olan ortak silinemez ve nedeni yazılır.
- **AC-5.** Ortak listesi çalışan listesinden bağımsızdır; aynı ad iki listede de bulunabilir.

**Hareket**

- **AC-6.** Ortağın şirkete koyduğu para hesaba giren olarak kaydedilir.
- **AC-7.** Ortağın çektiği para hesaptan çıkan olarak kaydedilir.
- **AC-8.** Ortaksız ortak cari hareketi reddedilir.
- **AC-9.** Bir harekette hem ortak hem çalışan (ya da tedarikçi) dolu olamaz; reddedilir.
- **AC-10.** Hesaplı hareket hesap bakiyesini değiştirir.
- **AC-11.** Hesapsız hareket hiçbir bakiyeye girmez, hesapsız kayıtlar listesinde kendi sayacıyla görünür ve kapsam dışı bırakılabilir.
- **AC-12.** Döviz hesaptan yapılan hareket kurunu donmuş olarak saklar.
- **AC-13.** Hareket düzenlenir ve silinir; silinen çöp kutusuna gider ve geri alınır.
- **AC-14.** Hareket Kasa'nın hareket listesinde ortağın adıyla görünür.

**Bakiye ve ekstre**

- **AC-15.** Ortak bakiyesi koyduğu eksi çektiği olarak türetilir ve saklanmaz.
- **AC-16.** Ekstre hareketleri tarih sırasıyla ve yürüyen bakiyeyle listeler.
- **AC-17.** Para birimi başına ayrı kova tutulur ve para birimleri toplanmaz.
- **AC-18.** Ortak bölümü **bütün ortakları** listeler; bakiye iki yönlü yazılır (ortağın alacağı ya da borcu) ve bakiyesi sıfır olan ortak "bakiye yok" ibaresiyle görünür.

**Temettü**

- **AC-19.** Temettü brüt tutar, stopaj oranı, kesilen stopaj ve net ödeme ile girilir; kayda **iki hareket** düşer ve brüt ile oran saklanmaz.
- **AC-20.** Stopaj oranı ayardan okunur; kaynakta sabit oran yoktur (tarama).
- **AC-21.** Net tutar ortak cari hesabına çıkan olarak işlenir.
- **AC-22.** Kesilen stopaj ödeme hatırlatıcısında kendi bölümünde görünür ve gider kalemi olarak girilmez.
- **AC-23.** Pay oranına göre dağıtım önerilir ve kullanıcı düzeltebilir.
- **AC-24.** Temettü gider raporuna ve kâr zarar tablosuna gider olarak girmez.

**Huzur hakkı**

- **AC-25.** Huzur hakkı personel gider mekanizmasıyla kaydedilir ve ortak cari hesabına girmez.
- **AC-26.** Huzur hakkı kalemi gider raporunda personel satırında görünür.

**Yalıtım ve koruma**

- **AC-27.** Ortak hareketi olan ve olmayan veride gider raporu, borç özeti, makina maliyeti ve parti payı çıktıları birebir aynıdır (kıyas testi).
- **AC-28.** Ortak adı hiçbir yazdırma ve dışa aktarma çıktısında geçmez (ayırt edici veriyle tarama).
- **AC-29.** Ortak bakiyesi tek okuyucudan gelir; ekranda ikinci bir toplama yoktur (tarama).
- **AC-30.** Ortak hareketi `ortak_cari` izniyle girilir; izinsiz kullanıcıda giriş kapalıdır ve sunucu yazımı reddeder (Kasa sekmesi önkoşuluyla).
- **AC-31.** Ortak kaydı olmayan veride uygulamanın kayıt gövdesi bu spec'ten önceki ile aynıdır; ortaklar listesi boşken gövdede ve meta satırında anahtar hiç bulunmaz.

**QA turu kriterleri (2026-12-03)**

- **AC-32.** Kaynakta çıplak `ortakId` ve `ortakBakiyeleri` adları yoktur; ortak cari adları ortak gider ailesiyle karışmaz (tarama).
- **AC-33.** Ortak cari hareketi kendi türüyle kaydedilir ve `avansBorclari`, `tedarikciAvanslari` ile `hareketOzeti`'nin avans kırılımı ortak hareketi olan veride değişmez.
- **AC-34.** Ortağın çektiği para koyduğundan fazla olabilir; kayıt reddedilmez ve bakiye eksiye iner.
- **AC-35.** Bakiye iki yönlü yazılır: ortağın şirketten alacağı ve ortağın şirkete borcu ayrı ibarelerle görünür.
- **AC-36.** Temettü kaydı ortak cariye net çıkan ve vergi dairesine kesilen stopaj olmak üzere iki hareketi tek işlemde yazar; biri reddedilirse hiçbiri yazılmaz.
- **AC-37.** Temettü stopajı Anasayfa kartında kendi sayısıyla ve pencerede kendi bölümünde görünür; Giderler ekranının hatırlatma kapsamı süzgeci onu kapsamaz.
- **AC-38.** Temettü stopaj oranı vergi ayarlarından tarihe göre okunur; kira stopaj oranı değişmez ve kaynakta sabit temettü oranı yoktur (tarama).
- **AC-39.** Ortak listesinden silinen kayıt çöp kutusuna gitmez, kalıcı silinir; hareketi olan ortak silinemez ve nedeni yazılır.
- **AC-40.** Hesapsız ortak hareketi kapsam dışı bırakılır ve kapsama geri alınır.
- **AC-41.** İzin kimliği izin ekranında Kasa işlemleri grubunda çizilir, etkisizlik ipucusunun kapsamındadır ve sunucuda Kasa sekmesi ister.
- **AC-42.** Avans izninin etiketi çalışan ve tedarikçi avansını birlikte söyler.
- **AC-43.** İki para biriminde hareketi olan ortağın bakiyesi iki satırda görünür; kur farkı hesaplanmaz ve ekran nedenini yazar.
- **AC-44.** Aylık Gider ve Kasa Raporu ortak cari hareketlerini tek toplu satırda ve adsız basar.
- **AC-45.** Hesap silinirken ortak hareketi başka hesaba taşınır ya da hesapsız bırakılır.
- **AC-46.** Sıfır, negatif, yüzden büyük, üç ondalıklı ve belirsiz pay oranı reddedilir; boş oran kabul edilir ve o ortak temettü önerisine girmez.
- **AC-47.** Kaynakta temettü dağıtımı için veri bölümü yoktur; dağıtım hareketlerden okunur (tarama).
- **AC-48.** Huzur hakkı kaleminde stopaj hedefi açılmaz; ekran stopajın kapsam dışı olduğunu söyler.
- **AC-49.** Ortak hareketinin yönü kayıtta açıkça yazılır; yönü yazılmamış ya da tanınmayan kayıt reddedilir.
- **AC-50.** Ortak adı boş bırakılamaz, kırpılır, seksen karakteri aşamaz ve aynı ad ikinci kez eklenemez.
- **AC-51.** Açıklama boş bırakılabilir ve iki yüz karakteri aşamaz; çekiliş yönünde boş açıklama uyarı doğurur ama kaydı engellemez.
- **AC-52.** Takvimde olmayan ve gelecek tarihli hareket reddedilir; geçmiş tarihli hareket kabul edilir.
- **AC-53.** Hiç hareketi olmayan ortak da bölümde görünür.
- **AC-54.** Ekstre penceresi ortak sunum ölçüleriyle açılır, sayfalanmaz ve devreden bakiyeyi bir kez yazar.
- **AC-55.** Hareketin ortağı düzenlemede değiştirilir ve iki ortağın bakiyesi birlikte düzelir.
- **AC-56.** Ortak bölümü ve Ayarlar paneli kendi kilit alanlarını alır; başkasının kilidi altındaki kayda yazılmaz.
- **AC-57.** Ayırt edici bir ortak adıyla üretilen rapor ve dışa aktarma dosyaları o adı taşımaz (çıktı taraması).
- **AC-58.** Temettü hareketinin açıklaması tek sabitten yazılır ve ekstrede kendi etiketiyle görünür.
- **AC-59.** Ortak hareketi olan veride kaydedilen gövdenin gider, kasa ve ortak dışındaki bölümleri bu spec'ten önceki ile aynıdır.
- **AC-60.** Ortak hareketi çek alanı taşımaz; çek hareketlerinin düzenleme ve silme kuralı değişmez.
- **AC-61.** Yeni bölümü göndermeyen eski istemcinin yazımı sunucudaki ortak listesini silmez; temettü oranı boşalınca gövdeye anahtar yazılmaz.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Dört nokta kuralı uygulandı (yeni hareket alanı); `db-roundtrip` ve `db-clean-install` kapsıyor.
- [ ] Ortak listesi yedek ("Tanımlar" paketi), birleştirme (`MERGE_KEYS`) ve iki `BOLUM_ADLARI` sözlüğüne eklendi; **çöp kutusuna girmez** (R3), çöp zinciri yalnız hareketler içindir.
- [ ] Kilit zinciri kuruldu: `ortak_cari` alanı pencere listesiyle ve `ayar:ortaklar` paneli (`kilit-alanlari` testi kapsıyor).
- [ ] Sunucu izin eşlemesi beş yerde yapıldı (`GIDER_ACTION_GROUPS`, `KASA_EYLEM_IDLERI`, `KASA_ETKISIZ_IDLERI`, `hareketIzni`, `KASA_SEKMELI_HAREKETLER`) ve `server-authz` ile `server-security` üzerinden uçtan uca sınandı.
- [ ] Gizlilik iki katmanda kapsandı: yasaklı ad deseni ve ayırt edici ortak adıyla üretilen çıktının taraması.
- [ ] Hatırlatıcının beşinci kaynağı kuruldu: saf kitaplık, Anasayfa kartının beşinci sayısı ve pencerenin beşinci bölümü.
- [ ] Gider tarafı yalıtım kıyası (AC-27) ve kayıt gövdesi kıyası (AC-31, AC-59) spec öncesi koddan üretilen altın dosyayla geçti.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0168-piksel-raporu.json`); taban rapor kapanışta yenilendi.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavramlar `CLAUDE.md`'ye yazıldı.
- [ ] Sürüm notu yazıldı: **önce sunucu PC**, sonra bütün istemciler; güncelleme bitene kadar ortak hareketi ve temettü girilmez. Not iki maddeyi ayrıca söyler: bölümü göndermeyen eski istemcinin yazımı sunucudaki ortak listesini silmez (0138'in ölü bölüm dersi) ve boşalan temettü oranı gövdede anahtar bırakmaz (0091 ile 0161'in dersi).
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
