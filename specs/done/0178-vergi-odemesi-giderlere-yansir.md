# 0178 — Vergi ödemesi gerçek kayıttır: Kâr ve Vergi'den ödenir, Giderler'de görünür

| | |
|---|---|
| **Durum** | Tamamlandı (commit `048c0a8e`; plan `specs/done/0178-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-09 plan turu, Karar 33–42) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-09: 32 bulgu (6 Bloklayıcı / 12 Önemli / 14 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 4 (alanın biçimi bayrak değil tarih, alanı iki motor daha okuyor, KKEG eşlemesinin çift sayım sanılması, ödemenin bugünkü yoldan tek işlemde yazılabileceği) |
| **Etkilenen alanlar** | `src/lib/karVergi.js` (`geciciMahsupKapsami` ve sarmalayıcısı, mahsup ibaresi, taksit durumunun tek okuyucusu), `src/lib/vergiHatirlatma.js` (kaynağı değişiyor), yeni ödeme yolu, `src/components/karvergi/KarVergi.jsx` (işaret kutusu kalkar, ödeme girişi gelir, üç yeni prop), `src/components/karvergi/VergiBlogu.jsx` (taksit tablosu), `src/components/Giderler.jsx` ve `src/components/gider/DonemRaporu.jsx` (kalem rozeti), `src/App.jsx` (prop zinciri ve dönem açılışı), `electron/db.cjs` (`giderler` iki sütun; `vergi_donemleri.taksitOdemeleri` ölü sütuna düşer), `src/lib/merge.js` (dönem bağının yeniden atanması) |
| **Bağımlı spec'ler** | 0167 (Kâr ve Vergi, taksit planı), 0175 (geçici vergi dönemi, mahsup), 0024 (ödeme bir harekettir), 0021 (gider taksitleri), 0168 (temettü planı deseni) |

---

## Intent

Kâr ve Vergi ekranı bir ödeme planı üretiyor: dönemin vergisi taksitlere bölünüyor, her taksidin vadesi ve tutarı var. Ama ödemenin kendisi orada bir **işaret kutusundan** ibaret. Kullanıcı taksidi "ödendi" diye işaretliyor, uygulama bunu dönem kaydının içinde bir bayrak olarak saklıyor ve iş orada bitiyor.

Bunun iki sonucu var. Birincisi, ödenen para hiçbir yerde görünmüyor: kasa bakiyesi düşmüyor, Giderler listesinde kalem yok, gider ve kasa raporunda iz yok. Oysa vergi gerçek bir nakit çıkışı ve firma onu takip etmek istiyor. İkincisi, kullanıcı aynı ödemeyi iki yerde yönetmek zorunda: bir kez Kâr ve Vergi'de işaretliyor, bir kez de Giderler'de elle kalem açıyor. İki kayıt birbirinden habersiz; biri silinse öteki kalıyor.

Takım Yöneticisi'nin isteği şu: taksit **buradan ödensin** ve ödeme **giderlere yansısın**. Ekran beta aşamasında olduğu ve bugüne kadar hiçbir taksit işaretlenmediği için geriye dönük uyumluluk yükü de yok: işaret alanı tümüyle kaldırılabilir. Bu, uygulamanın 0024'te verdiği kararın vergi tarafına uygulanmasıdır: ödeme bir harekettir, saklı bir bayrak değil; durum okuma anında o hareketten türer.

Bir sınır baştan çizilmeli. Vergi muhasebe anlamında gider değildir, kârın kullanımıdır. Uygulamanın Giderler ekranı ise harcanan parayı ölçer ve bunu ekranın başında yazar. Vergi ödemesi oraya **nakit çıkışı** olarak girer, kâr zarar tablosunun **dört gerçek gider satırına** ise girmez; yoksa aynı vergi hem matrahı düşürür hem matrahtan hesaplanır.

**QA turunda bu sınırın yeri düzeltildi (2026-12-09).** Spec önce KKEG eşlemesini de tehlikeli sayıyordu; ölçüm şunu gösterdi: uygulamanın KKEG eşlemesi matrahta **net etkisizdir** (gider tarafında düşen tutar KKEG düzeltmesiyle geri eklenir, spec 0167'nin kendi kararı) ve türün adı zaten "KKEG (vergi ve ceza)". Yani KKEG yasak değil, muhasebe bakımından **doğru olan** eşlemedir ve önerilen eşleme olur (R10/2).

**Üç mekanizma boşluğu da kapandı.** `taksitOdemeleri` alanını iki motor daha okuyor (vergi hatırlatıcısı ve yıllık mahsup) ve ikisinin de imzası gider kalemlerine erişmiyor, yani alan kaldırılırken onlar da aynı okuyucuya bağlanmalı (R13/2, R23/2); kalem taksit tutarıyla açılırsa kısmi ödeme vergi borcunu adsız bir tarafa yazıp X4 ile çelişir, bu yüzden kalemin tutarı **ödenen tutardır** (R2/2); ve ödemenin bugünkü yazma yolu kalemi yazmıyor, bu yüzden iki geçişli yazım ile üç yeni prop gerekir (R7/2).

---

## Requirements

### A. Ödeme gerçek bir kayıttır

- **R1.** Taksit tablosundaki "ödendi" işaret kutusu kalkar; yerine taksidi ödeyen bir **ödeme girişi** gelir.
- **R2.** Ödeme girişi bir **gider kalemi** ve ona bağlı bir **ödeme hareketi** üretir; hareket bir kasa hesabından çıkar ve bakiyeyi düşürür.
- **R2/2.** **Kalemin şekli:** tutarı **ödenen tutardır**, taksit tutarı değil (her ödeme bir kalem ve bir hareket üretir, kalem her zaman tam ödenmiş doğar ve hiç açık borç olmaz); **KDV'siz** doğar (oran sıfır, giriş yönü hariç) ve kullanıcıya KDV sorulmaz; **tedarikçisizdir** (X4 vergi dairesini tedarikçi saymıyor); **TL'dir** ve döviz alanları hiç yazılmaz; açıklaması dönem adı ile taksit numarasından kendiliğinden dolar ve değiştirilebilir. Ölçümler: gider kaleminin açık kalanı borç özetine, "Tedarikçilere açık borç" kartına ve ödeme hatırlatıcısına giriyor, yani taksit tutarıyla açılan kalemin kısmi ödemesi vergi borcunu adsız bir tarafa yazar ve 0167'nin kendi vergi hatırlatıcısıyla aynı borcu iki kez gösterir; normal davranışlı tür KDV'lidir (`kdvliMi`), oran sıfırlanmazsa vergi "İndirilecek KDV" kartına girer; normal davranışta döviz de seçilebilir (`dovizSecilebilirMi`). **Bilinen sınır:** tedarikçisiz kalem tedarikçi kırılımında "seçilmemiş" tarafında toplanır.
- **R3.** Kullanıcı ödeme girerken tarihi, tutarı, kasa hesabını, ödeme yöntemini ve gider türünü seçer.
- **R3/2.** **Kasa hesabı zorunludur** (R2 bakiyenin düşmesini istiyor; hesapsız ödeme Kasa'nın iş listesine düşerdi) ve seçici yalnız TL hesapları listeler. Yöntemin ve hesabın varsayılanı bugünkü gider ödemesindeki son kullanılan değerlerden okunur.
- **R3/3.** Tarih gider takibinin **yürürlük ayından önceyse** engellemeyen bir uyarı gösterilir ve nedeni yazılır: kalem o tarihte ne Giderler listesinde ne dönem raporunda görünür. Ölçüm: gider motoru yürürlük ayından önceki tarihli kalemleri bütün hesaplardan düşüyor (`yururlukKapsami`, `esikAltiKalemSayisi`), yani uyarı olmadan kullanıcı ödediği vergiyi hiçbir yerde göremez.
- **R4.** Varsayılan tutar taksidin kalan tutarıdır; kullanıcı değiştirebilir, kısmi ödeme girilebilir.
- **R4/2.** Taksidin kalanını aşan tutar **taksit düzeyinde kendi doğrulamasıyla** reddedilir ve metni adlı bir sabittir. Ölçüm: bugünkü ödeme kuralı **kalemin** kalanına bakıyor; kalem ödenen tutarla açıldığı için (R2/2) hiç aşılmaz, yani taksit sınırı ayrıca yazılmazsa bir taksite tutarından fazla ödeme girilebilir ve mahsup şişer.
- **R5.** Varsayılan tarih bugündür; vade değil (vade bir plandır, ödeme bir olaydır).
- **R6.** Bir taksit birden çok ödeme alabilir; taksidin kalanı ödemeler düştükçe azalır.
- **R7.** Ödeme kaydı tek işlemde yazılır: kalem, hareket ve bağ aynı anda oluşur; biri yazılamazsa hiçbiri yazılmaz.
- **R7/2.** Mekanizma spec 0053'ün gider formundaki **iki geçişli** yoludur: kayıt geçici bir kimlikle doğrulanır, hata varsa hiçbir şey yazılmaz; geçerse gerçek kimlik verilir, aynı doğrulama yeniden koşar ve kalem ile hareket **tek işleyicide** yazılır. Ekran bunun için üç yeni prop alır: `setGiderler`, `setHesapHareketleri` ve `kasaHesaplari`. Ölçüm: bugünkü yazma yolu yalnız hareketlere ve çeklere yazıyor, kalemi yazmıyor; doğrulayıcı da var olan bir kalem istiyor ("Ödenecek kalem bulunamadı."); ekran `giderler`, `giderTurleri`, `tedarikciler` ve `hesapHareketleri`'ni okuyor ama hiçbir yazıcı almıyor.

### B. Bağ ve çift sayım koruması

- **R8.** Üretilen gider kalemi hangi **vergi dönemine** ve hangi **taksite** ait olduğunu taşır.
- **R9.** Kullanıcı ödeme girerken gider türünü seçer; son kullanılan tür bir sonraki ödemede önerilir.
- **R9/2.** Seçici yalnız **normal davranışlı** türleri listeler ve nedeni yazılır; son kullanılan tür **ekranın yerel durumunda** tutulur, ayara yazılmaz. Ölçüm: kira, personel ve SGK davranışlı türler kalem doğrulamasında başka alanlar istiyor (kiraya veren, çalışan) ve tedarikçi, KDV ile döviz kapıları davranışa göre dallanıyor, yani o türler seçilirse doğrulama anlamsız hatalar verir; ayara yazmak ise C6'nın "yeni alan yok" kuralıyla çelişirdi.
- **R10.** Seçilen türün kâr zarar eşlemesi **dört gerçek gider satırından biriyse** (Alış, Genel üretim giderleri, Genel yönetim giderleri, Finansman giderleri) **ya da eşlenmemişse** engellemeyen bir uyarı gösterilir ve nedeni yazılır: vergi ödemesi o satırlara girerse aynı vergi hem matrahı düşürür hem matrahtan hesaplanır.
- **R10/2.** "Tabloya girmez" ve **"KKEG (vergi ve ceza)"** eşlemeleri **güvenlidir** ve uyarı üretmez; önerilen eşleme **KKEG**'dir. Ölçüm: uygulamanın KKEG eşlemesi matrahta **net etkisiz** (eşlemesi KKEG olan türün tutarı gider tarafında KKEG satırına yazılıyor ve aynı tutar KKEG düzeltmesine akıyor, spec 0167'nin kendi kararı), türün adı zaten vergiyi anıyor ve bu spec'in kendi X6'sı gecikme zammı için "KKEG'dir" diyor. Eski eşik KKEG'i de uyarı kapsamına alıp kullanıcıyı "Tabloya girmez"e itiyordu ve uygulamanın zaten modellediği KKEG beyanını kaybettiriyordu.
- **R11.** Uyarı kaydı engellemez; eşleme kullanıcının kararıdır.
- **R12.** Vergi ödemesinden doğan kalem, gider kalemlerinin bugünkü bütün kurallarına uyar: dönem raporuna, kasa raporuna ve tedarikçi ekstresine bugünkü kurallarıyla girer.

### C. Durum okuma anında türer

- **R13.** Bir taksidin ödenmişliği, ona bağlı canlı gider kalemlerinin ödenen tutarından **türetilir**; dönem kaydında saklı bir "ödendi" bayrağı yazılmaz.
- **R13/2.** Aynı okuyucu **vergi hatırlatıcısına** ve **yıllık mahsuba** da kaynak olur; ikisi de bugün dönem kaydındaki alanı okuyor ve kendi başlarına gider kalemine erişemiyor (R23/2). Ölçüm: hatırlatıcı ödenmiş taksidi tam o alandan atlıyor ve imzası dönemler ile eşik günden başka bir şey almıyor, yani alan kaldırılıp hatırlatıcı bağlanmazsa **ödenmiş vergi kalıcı olarak "vadesi geçmiş" görünür**.
- **R14.** Bağlı kalem çöpe atılırsa ya da ödemesi silinirse taksit kendiliğinden ödenmemiş duruma döner.
- **R14/2.** Okuyucu **hem kalemi hem hareketi** canlı sayma şartına bağlar (çöpteki kalemin hareketi de sayılmaz, bugünkü canlı kalem kümesi deseni) ve vergi bağı taşıyan kalemin çöp onayında bağlı ödemenin ne olacağı kullanıcıya sorulur (spec 0171'in iade geri ödemesi deseni). Ölçüm: spec 0078'den beri gider kalemi çöpe atılınca ona bağlı ödeme hareketi çöpe **gitmiyor** ve kasa bakiyesi düşük kalıyor; bu yazılmazsa bakiye eksilmiş, taksit ödenmemiş ve ortada bağsız bir hareket kalır, yani kasa ile taksit birbirini yalanlar.
- **R15.** Kısmen ödenen taksit "kısmen ödendi" olarak görünür ve kalanı yazar.
- **R16.** Ödeme tarihleri taksit satırında görünür.
- **R17.** Dönem kaydının `taksitOdemeleri` alanı **kaldırılır**: ne yazılır ne okunur. Uygulama beta aşamasında olduğu ve bu alanda işaretlenmiş kayıt bulunmadığı için geriye dönük okuma yolu bırakılmaz. Veritabanı sütunu **ölü sütun** olarak şemada kalır (uygulamanın bugünkü deseni), okuma ve yazma yolundan çıkar ve değerler ilk kayıttan sonra boşalır.
- **R17/2.** İşaret kutusuyla birlikte kalkan iki iz eyleminin (`odendi` ve `odeme_iptal`, dönem kaydı üzerinde) etiketleri **işlem geçmişi haritasında kalır**, çünkü on iki aylık geçmiş o anahtarlarla duruyor ve harita boşalırsa ham anahtar görünür. Yeni ödeme bugünkü gider kalemi ve kasa hareketi izlerini kendiliğinden bırakır; dönem kaydına iz yazılmaz.

### D. Görünürlük

- **R18.** Vergi ödemesinden doğan kalem Giderler listesinde görünür ve hangi vergi dönemine ait olduğu rozetle belli olur.
- **R19.** Kalemin rozetinden dönemin kendisine gidilebilir. Rozet kalemin **vergi dönemi bağından** okunur ve dönemin adı okuma anında türer (kayda ad kopyalanmaz, yoksa dönem yeniden adlandırılınca rozet bayatlar); gidiş App'te bir açılış sayacıyla Kâr ve Vergi sekmesini o dönem seçili açar (genel aramanın bugünkü deseni).
- **R20.** Kâr ve Vergi'nin taksit tablosunda her taksidin ödenen tutarı, kalanı ve ödeme tarihleri okunur.
- **R21.** Dönem kapanınca taksit planı ve tutarları donar; ödemeler donmaz, sonradan da girilebilir.
- **R21/2.** Ödeme girişi **yalnız kapanmış dönemde** açılır; açık dönemde düğme pasif ve nedenlidir ("dönem kapanmadan taksit planı kesinleşmez"). Ölçüm: açık dönemde taksit planı canlı, tutarlar her hesapta yeniden bölünüyor ve 0167'nin hatırlatıcısı tam bu yüzden yalnız kapanmış dönemleri okuyor; canlı plana bağlanan bir ödeme, plan değişince yanlış taksidi işaretler.

### E. Mahsup

- **R22.** Spec 0175'in mahsup kuralları değişmez: geçici dönemler arası mahsupta tahakkuk yeter, yıllık beyannamedeki mahsupta verginin **ödenmiş** olması gerekir.
- **R23.** Yıllık mahsupta "ödenmiş" ölçütü gerçek ödemelerden türer: bağlı gider kaleminin ödenmiş tutarı.
- **R23/2.** Değişen üç şey adıyla yazılıdır: 0175'in gerçek fonksiyonu **`geciciMahsupKapsami`** (dışa verilen `geciciMahsupOnerisi` onun ince sarmalayıcısıdır) ve **ikisi de** ödeme bağlamını bir parametre olarak alır, çünkü bugünkü imzaları yalnız dönemi ve dönemler listesini alıyor; mahsup satırının yıllık ibaresi (`MAHSUP_IBARESI`) "bu yılın kapanmış geçici dönemlerinin **ödenmiş vergisi (gider kaleminden)**" olur, çünkü bugünkü metni "ödenmiş taksitleri" diyor ve kaynak değişince yanlış kalır.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Vergi matrahı düşürmez:** bu spec hiçbir koşulda vergi ödemesini kâr zarar tablosunun **dört gerçek gider satırına** (Alış, Genel üretim, Genel yönetim, Finansman) eklemez. KKEG satırı bu yasağın dışındadır, çünkü uygulamanın KKEG eşlemesi matrahta net etkisizdir (gider tarafında düşen tutar KKEG düzeltmesiyle geri eklenir). Hangi satıra gireceği yalnız kullanıcının seçtiği türün eşlemesine bağlıdır ve R10 ile R10/2 onu uyarır.
- **C2.** **Tek yazma yolu:** ödeme kaydı 0024'ün bugünkü yolundan geçer (`odemeGirisiYaz`); vergi için ikinci bir ödeme mekanizması yazılmaz.
- **C3.** **Tek okuma yolu:** bir taksidin ödenmişliği tek bir fonksiyondan okunur ve o fonksiyon adıyla sayılıdır; ekranlar kalem ve hareket toplamaz. Taramanın kapsamı: `src/components` altında vergi taksidinin ödemesini toplayan kod ve `taksitOdemeleri` okuması yasaktır.
- **C4.** **Saklı bayrak yazılmaz:** yeni ödemelerde dönem kaydına "ödendi" yazılmaz (0024'ün dersi). Eski bayraklar okunur, yazılmaz.
- **C5.** **Kalem gider kalemidir:** vergi için ayrı bir kayıt türü açılmaz; bugünkü `giderler` bölümünün kuralları, izinleri ve doğrulaması aynen geçerlidir.
- **C6.** **Yeni izin yok:** ödeme girişi bugünkü gider **ekleme** ve **ödeme** izinlerini ister ve düğme ikisi birden varken çizilir, biri yoksa pasif ve nedenli olur. Ölçüm: sunucu kalem eklemeyi `gider_add`, hareketi `gider_odeme` ile denetliyor; bölüm eşlemeleri de bugünkü hâliyle yeter, çünkü Kâr ve Vergi Giderler sekmesini önkoşul tutuyor ve bu ekranı gören kullanıcının gider yazma yolu açıktır.
- **C7.** **Para hesapları kuruşla:** tutarlar bugünkü kuruş kurallarıyla hesaplanır; yuvarlama farkı taksit tutarını değiştirmez.
- **C8.** Kapanmış dönemin donmuş rakamları değişmez; ödeme donmuş plana eklenir, planı değiştirmez.
- **C9.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C10.** **Birleştirme:** kalemin taşıdığı vergi dönemi bağı, yeniden atanan dönem kimliğini izler (bugünkü yeniden atama deseni); taksit bağı dönem içi bir dize olduğu için çevrilmez.
- **C11.** **Çöp kutusu satırı değişmez:** vergi ödemesinden doğan kalem çöp kutusunda bugünkü gider satırı olarak görünür, satıra vergi dönemi adı eklenmez (çöp etiketlerinde ad yazmama deseni).

### KAPSAM DIŞI

- **X1.** KDV, muhtasar ve öteki beyanname ödemelerinin otomatikleşmesi — *neden:* bu spec yalnız Kâr ve Vergi ekranının ürettiği taksit planını kapsar; öteki vergiler bugünkü gibi Giderler'den elle girilir.
- **X2.** Giderler'de açılmış bir kalemin sonradan bir taksite bağlanması — *neden:* ters yön bağ, eşleştirme arayüzü ister; bağ yalnız ödeme Kâr ve Vergi'den girilince kurulur.
- **X3.** Vergi taksitlerinin gider taksitleriyle (spec 0021) birleştirilmesi — *neden:* iki ayrı plan kavramı; vergi planı dönemin kendi planıdır, gider kaleminin taksit planı değildir.
- **X4.** Vergi dairesinin tedarikçi olarak tanımlanması ve ekstresinin tutulması — *neden:* borç özetinde vergi dairesi zaten sentetik bir taraftır (0021, 0075); vergi dönemi borcu oraya katılmaz.
- **X5.** Ödeme hatırlatıcısına vergi taksitlerinin **yeni bir kaynak olarak** eklenmesi — *neden:* 0167 bunu kendi hatırlatıcısıyla zaten yapıyor (kapanmış dönemlerin donmuş taksitleri, Anasayfa'nın dördüncü sayısı) ve bu spec onun **mekanizmasını değiştirmez**. Ama kaynağı değişir: hatırlatıcı bugün ödenmiş taksidi dönem kaydındaki alandan atlıyor, o alan kalktığı için R13/2'nin okuyucusuna bağlanır (QA turunda düzeltildi; bağlanmazsa ödenmiş vergi kalıcı olarak gecikmiş görünür).
- **X6.** Gecikme zammı, faiz ve ceza hesabı — *neden:* uygulama beyanname üretmiyor; gecikme bedeli ayrı bir gider kalemi olarak elle girilir ve KKEG'dir.
- **X7.** Eski "ödendi" işaretlerinin göçü — *neden:* uygulama beta aşamasında ve bu alanda işaretlenmiş kayıt yok (Takım Yöneticisi, 2026-12-09); göç yazmak gerekmiyor, alan kaldırılıyor (R17).
- **X8.** Ödemenin dövizle yapılması — *neden:* vergi TL ödenir.

---

## Context

**Bugün ödeme bir bayrak ve alanın biçimi QA turunda düzeltildi.** Dönem kaydı `taksitOdemeleri` adında bir nesne taşıyor ve ekran bunu bir onay kutusuyla açıp kapatıyor (`KarVergi.jsx:107-110`). Alan bir **bayrak değil tarih** saklıyor: işaretlenen taksite bugünün günü yazılıyor (`{ t1: "2027-01-10" }` biçimi testlerde de sabit). Yani tarih **sorulmuyor** ama kaydediliyor; R16'nın vaadi bugün de kısmen var, yeni olan şey tarihin sorulması ve birden çok tarihin görünmesi. Kutunun arkasında başka hiçbir kayıt yok: kasa hesabı seçilmiyor, tutar girilmiyor. Dolayısıyla ödenen vergi ne kasa bakiyesinde, ne Giderler listesinde, ne de gider ve kasa raporunda görünüyor.

**Alanı iki motor daha okuyor.** Vergi hatırlatıcısı ödenmiş taksidi tam o alandan atlıyor (`vergiHatirlatma.js:16`) ve imzası yalnız dönemleri, eşik günü ve bugünü alıyor; yıllık mahsup da aynı alanı okuyor (`karVergi.js:441`, 0175'in `geciciMahsupKapsami` fonksiyonunun yıllık kolu) ve imzası yalnız dönemi ile dönemler listesini alıyor. İkisi de gider kalemine erişemiyor, yani alan kaldırılırken ikisi de R13/2'nin okuyucusuna bağlanmalı; yoksa ödenmiş vergi kalıcı olarak gecikmiş görünür ve yıllık mahsup sıfıra iner.

**Uygulamanın bu soruyu nasıl çözdüğü belli.** Spec 0024 gider ödemelerinde aynı sorunu çözmüştü ve kararı şuydu: ödeme bir harekettir, kalemin `odendi` bayrağı doğruluk kaynağı değildir, durum okuma anında hareketlerden türer. Aynı desen 0168'de temettü için de kullanıldı: `temettuPlani` tek işlemde ortak cari hareketi ile stopaj kaydını birlikte üretiyor, ikisi ortak bir işlem kimliğiyle bağlı. Bu spec aynı deseni vergi taksidine uyguluyor.

**Kalem gider kalemidir, yeni tür değil.** Firmanın gider türlerinde bugün "(ÜÇ AYLIK GEÇİCİ VERGİ)" adında bir tür var ve bir kalem taşıyor, yani kullanıcı ödemeyi zaten elle Giderler'e giriyor. Bu spec o elle işi otomatikleştiriyor ve kaydı taksitle bağlıyor; yeni bir kayıt türü açmıyor. Böylece kalem, gider kalemlerinin bugünkü bütün yollarından (dönem raporu, kasa raporu, arama, çöp kutusu) kendiliğinden geçiyor.

**Çift sayım tehlikesi gerçek, ama KKEG onun dışında (QA turunda düzeltildi).** Uygulamanın Giderler ekranı başında şunu yazıyor: *"Uygulamanın gider toplamı vergi matrahı değildir: uygulama harcanan parayı ölçer."* Yani nakit çıkışı olarak vergi oraya girebilir. Ama kâr zarar tablosu başka bir şey ölçer: ticari kârı. Vergi ödemesi oranın **dört gerçek gider satırından** birine girerse kâr düşer, matrah düşer ve o matrahtan hesaplanan vergi de düşer; yani vergi kendi kendini küçültür. **KKEG satırı bunun istisnasıdır:** uygulamanın KKEG eşlemesi gider tarafında düşen tutarı KKEG düzeltmesiyle geri ekliyor, yani matrahta net etki sıfır (spec 0167'nin kendi kararı) ve eşlemenin adı zaten "KKEG (vergi ve ceza)". Bu yüzden uyarının eşiği dört gerçek satır ile eşlenmemiş tür, önerilen eşleme ise KKEG'dir (R10, R10/2). Uyarının engellemeyen olması bilinçli: eşleme kullanıcının kararıdır ve uygulama onun yerine karar vermez (0167 ilkesi).

**Mahsup tarafı değişmez ama dayanağı güçlenir.** Spec 0175 iki ayrı şart koymuştu: geçici dönemler arası mahsupta tahakkuk yeter, yıllık beyannamedeki mahsupta verginin ödenmiş olması gerekir (217 seri no'lu tebliğ md. 79). Bugün "ödenmiş" ölçütü bir onay kutusundan okunuyor; bu spec'ten sonra gerçek bir kasa hareketinden okunacak, yani ölçüt veriyle desteklenmiş olacak.

**Göç gerekmiyor, çünkü işaretlenmiş kayıt yok.** Kâr ve Vergi ekranı beta aşamasında ve Takım Yöneticisi'nin 2026-12-09 tarihli teyidine göre bugüne kadar hiçbir taksit "ödendi" işaretlenmedi. Bu yüzden spec geriye dönük okuma yolu bırakmıyor: `taksitOdemeleri` alanı kaldırılıyor, ekranda "eski kayıt" ayrımı yapılmıyor ve göç yazılmıyor (R17, X7). Alan ilerideki bir sürümde veride kalıntı olarak bulunursa okunmaz, yani etkisizdir.

**Veri.** `giderler` tablosuna iki alan eklenir (dört nokta kuralı): `vergiDonemId` ve `vergiTaksitId`. Boş değerler gövdeye yazılmaz, yani vergi dışı kalemlerin kaydı birebir aynı kalır. Yeni veri bölümü yok. Dönem kaydının `taksitOdemeleri` sütunu şemada **ölü sütun** olarak kalır (okunmaz, yazılmaz; SQLite'ta sütun düşürmek uygulamanın yolu değil) ve değerleri ilk kayıttan sonra boşalır. Sunucu tarafında `giderler` ve `hesapHareketleri` bugünkü kurallarıyla güvenilir (ölçtüm: bölüm eşlemeleri Giderler sekmesini istiyor ve Kâr ve Vergi zaten onu önkoşul tutuyor), kayıt düzeyinde ekleme `gider_add`, hareket `gider_odeme` istiyor.

**Kalemin tarihi hangi aya düştüğünü belirler.** Gider dönem raporu kalemi **ödeme tarihinin** ayında sayar, taksit vadesinin ayında değil; ikisi farklı aylara düşebilir ve bu bilinçlidir (ödeme bir olaydır, vade bir plandır, R5).

**Açık dönemde plan canlı.** Kapanmamış dönemin taksit tutarları her hesapta yeniden bölünüyor; 0167'nin hatırlatıcısı tam bu yüzden yalnız kapanmış dönemleri okuyor. Bu yüzden ödeme girişi yalnız kapanmış dönemde açılır (R21/2): canlı plana bağlanan bir ödeme, plan değişince yanlış taksidi işaretler.

### QA turunda ölçülenler (2026-12-09)

Bütün ölçümler `809e93e5` üzerinde, yani spec 0175 uygulandıktan sonraki kodda yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `taksitOdemeleri`'nin biçimi | Bayrak değil **tarih** saklıyor (işaretlenen taksite bugünün günü yazılıyor; testlerde de sabit) |
| B | `vergiHatirlatma.js:16` | Ödenmiş taksidi tam o alandan atlıyor ve imzası gider kalemine erişmiyor (B1) |
| C | `geciciMahsupKapsami` yıllık kolu | Aynı alanı okuyor (`karVergi.js:441`) ve imzası yalnız dönem ile dönemler listesini alıyor (B2) |
| D | `MAHSUP_IBARESI` yıllık metni | "ödenmiş taksitleri" diyor; kaynak değişince yanlış kalır (B2) |
| E | `KZ_ESLEME` | Altı değer; KKEG'in adı zaten **"KKEG (vergi ve ceza)"** (B3) |
| F | KKEG'in matrah etkisi | Gider tarafında düşen tutar KKEG düzeltmesiyle geri ekleniyor: **net etki sıfır** (B3) |
| G | Ödemenin yazma yolu | Yalnız hareketlere ve çeklere yazıyor, **kalemi yazmıyor** (B6) |
| H | Ödemenin doğrulayıcısı | Var olan bir kalem istiyor ("Ödenecek kalem bulunamadı.") (B6) |
| I | `KarVergi` propları | `giderler`, `giderTurleri`, `tedarikciler`, `hesapHareketleri` **okuyor**, hiçbir yazıcı almıyor (B6) |
| J | Gider kaleminin açık kalanı | Borç özetine, "Tedarikçilere açık borç" kartına ve ödeme hatırlatıcısına giriyor (B4) |
| K | Kalemin çöpe atılması | Bağlı ödeme hareketi çöpe **gitmiyor** (0078); kasa bakiyesi düşük kalıyor (B5) |
| L | `kdvliMi` | Normal davranışlı tür KDV'li: oran sıfırlanmazsa vergi indirilecek KDV'ye girer (Ö2) |
| M | Davranış kapıları | Tedarikçi, KDV, döviz ve kapsam kapıları davranışa göre dallanıyor; kira, personel, SGK başka alan istiyor (Ö3, Ö5) |
| N | `yururlukKapsami` | Yürürlük ayından önceki tarihli kalem bütün hesaplardan düşüyor (Ö6) |
| O | Açık dönemin planı | Taksit tutarları canlı, her hesapta yeniden bölünüyor (Ö8) |
| P | Bölüm eşlemeleri | `giderler` gider ile ayarlar sekmesini, `hesapHareketleri` gider sekmesini istiyor: yeni sunucu kuralı gerekmiyor ✓ |
| Q | Kayıt düzeyi izinler | Kalem eklemek `gider_add`, hareket `gider_odeme` istiyor (K1) |
| R | `db.cjs` | `taksitOdemeleri` sütunu şemada, INSERT'te ve okumada duruyor (Ö12) |
| S | İz eylemleri | İşaret kutusu `odendi` ve `odeme_iptal` eylemlerini dönem kaydına yazıyor (Ö9) |
| T | 0167 emsali | Firmanın gider türlerinde zaten geçici vergi adında bir tür ve bir kalem var ✓ |

### QA turunda verilen kararlar (2026-12-09)

**Bloklayıcı**

1. **Hatırlatıcı aynı okuyucuya bağlanır** (R13/2, X5) — *neden:* alan kalkınca ödenmiş vergi kalıcı olarak gecikmiş görünürdü.
2. **Yıllık mahsup da aynı okuyucuya bağlanır** (R23/2) — *neden:* iki fonksiyonun adı, imzası ve bir ekran metni yazılmadan R23 uygulanamaz.
3. **Uyarının eşiği daraldı, önerilen eşleme KKEG** (R10, R10/2, C1) — *neden:* KKEG matrahta net etkisiz ve muhasebe bakımından doğru olan eşleme; eski eşik kullanıcıyı ondan uzaklaştırıyordu.
4. **Kalemin tutarı ödenen tutardır** (R2/2) — *neden:* taksit tutarıyla açılan kalem vergi borcunu adsız bir tarafa yazar ve X4 ile çelişir.
5. **Okuyucu hem kalemi hem hareketi canlı sayar; çöp onayı sorar** (R14/2) — *neden:* yoksa kasa ile taksit birbirini yalanlar.
6. **İki geçişli yazım ve üç yeni prop** (R7/2) — *neden:* bugünkü yazma yolu kalemi yazmıyor, doğrulayıcı da var olan kalem istiyor.

**Önemli**

7. **Alanın biçimi düzeltildi** (Context) — *neden:* bayrak değil tarih; R16'nın vaadi bugün de kısmen var.
8. **Kalem KDV'siz doğar** (R2/2) — *neden:* oran sıfırlanmazsa vergi indirilecek KDV'ye ve beyan karşılaştırmasına girer.
9. **Tür yalnız normal davranışlı** (R9/2) — *neden:* öteki davranışlar doğrulamada anlamsız hatalar verir.
10. **Kalem tedarikçisiz doğar** (R2/2) — *neden:* X4 vergi dairesini tedarikçi saymıyor; hangi tarafta toplandığı yazılı olmalı.
11. **Kalem TL doğar** (R2/2) — *neden:* X8 verginin TL ödendiğini söylüyor, kalemin alanları da öyle olmalı.
12. **Yürürlük ayı uyarısı** (R3/3) — *neden:* uyarı olmadan kullanıcı ödediği vergiyi hiçbir yerde göremez.
13. **Taksit düzeyinde sınır** (R4/2) — *neden:* kalem ödenen tutarla açıldığı için aşılamaz, sınır taksitte olmalı.
14. **Ödeme yalnız kapanmış dönemde** (R21/2) — *neden:* canlı plana bağlanan ödeme, plan değişince yanlış taksidi işaretler.
15. **İz etiketleri haritada kalır** (R17/2) — *neden:* on iki aylık geçmiş o anahtarlarla duruyor.
16. **Rozetin kaynağı ve gidiş yolu** (R19) — *neden:* ad kopyalanırsa dönem yeniden adlandırılınca rozet bayatlar.
17. **Kıyasın kapsamı** (AC-30, Definition of Done) — *neden:* kapsamı yazılmayan kıyas neyi koruduğunu söylemez.
18. **Ölü sütun ve karışık sürüm cümlesi** (R17, Context, Definition of Done) — *neden:* SQLite'ta sütun düşürmek uygulamanın yolu değil.

**Küçük**

19. **Düğmenin izin kapısı** (C6) — *neden:* sunucu iki izni birden istiyor.
20. **Son kullanılan tür ekran durumunda** (R9/2) — *neden:* ayara yazmak C6 ile çelişirdi.
21. **Yöntemin varsayılanı** (R3/2) — *neden:* bugünkü gider ödemesiyle aynı olmalı.
22. **Hesabın varsayılanı** (R3/2) — *neden:* aynı desen.
23. **Kalemin açıklaması** (R2/2) — *neden:* elle yazmak her ödemede tekrar iş demek.
24. **Hesap zorunlu** (R3/2) — *neden:* hesapsız ödeme Kasa'nın iş listesine düşerdi.
25. **Kalemin tarihi hangi aya düşer** (Context) — *neden:* vade ile ödeme tarihi farklı aylara düşebilir.
26. **AC-16 yeni eşiğe göre** (AC-16) — *neden:* B3'ün kararıyla tutarlı olmalı.
27. **İki alanın adı** (Context) — *neden:* adı yazılmayan alan iki ayrı adla uygulanır.
28. **Birleştirme kuralı** (C10) — *neden:* dönem kimliği yeniden atanırsa bağ kopar.
29. **Çöp satırının etiketi** (C11) — *neden:* çöp etiketlerinde ad yazmama deseni korunmalı.
30. **C3'ün tarama kapsamı** (C3) — *neden:* kapsamı yazılmayan tarama boş bir onay kutusudur.
31. **Değişen kanıt ekranları** (Definition of Done) — *neden:* sayılmayan ekran çekilmez.
32. **Eşleme tablosuna koşucu sütunu** (Definition of Done) — *neden:* kriterlerin bir kısmı motor testinde ölçülür.

### QA turu karar kaydı (2026-12-09)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Hatırlatıcının kaynağı | R13/2, X5, AC-35 |
| 2 | Bloklayıcı | Yıllık mahsubun kaynağı | R23/2, AC-28 |
| 3 | Bloklayıcı | Uyarının eşiği ve önerilen eşleme | R10, R10/2, C1, AC-13, AC-15, AC-36 |
| 4 | Bloklayıcı | Kalemin tutarı ödenen tutar | R2/2, AC-37 |
| 5 | Bloklayıcı | Canlı şartı ve çöp onayı | R14/2, AC-19, AC-38 |
| 6 | Bloklayıcı | İki geçişli yazım ve proplar | R7/2, AC-7 |
| 7 | Önemli | Alanın biçimi | Context |
| 8 | Önemli | Kalem KDV'siz | R2/2, AC-39 |
| 9 | Önemli | Tür yalnız normal | R9/2, AC-40 |
| 10 | Önemli | Kalem tedarikçisiz | R2/2, AC-39 |
| 11 | Önemli | Kalem TL | R2/2, AC-39 |
| 12 | Önemli | Yürürlük uyarısı | R3/3, AC-41 |
| 13 | Önemli | Taksit düzeyinde sınır | R4/2, AC-10 |
| 14 | Önemli | Yalnız kapanmış dönem | R21/2, AC-42 |
| 15 | Önemli | İz etiketleri kalır | R17/2 |
| 16 | Önemli | Rozetin kaynağı | R19, AC-26 |
| 17 | Önemli | Kıyasın kapsamı | AC-30, Definition of Done |
| 18 | Önemli | Ölü sütun | R17, Context, Definition of Done |
| 19 | Küçük | İzin kapısı | C6, AC-34 |
| 20 | Küçük | Son kullanılan tür | R9/2, AC-12 |
| 21 | Küçük | Yöntemin varsayılanı | R3/2 |
| 22 | Küçük | Hesabın varsayılanı | R3/2 |
| 23 | Küçük | Kalemin açıklaması | R2/2 |
| 24 | Küçük | Hesap zorunlu | R3/2, AC-43 |
| 25 | Küçük | Kalemin tarihinin ayı | Context |
| 26 | Küçük | AC-16 yeni eşik | AC-16 |
| 27 | Küçük | İki alanın adı | Context |
| 28 | Küçük | Birleştirme | C10 |
| 29 | Küçük | Çöp satırı | C11 |
| 30 | Küçük | Tarama kapsamı | C3, AC-23 |
| 31 | Küçük | Kanıt ekranları | Definition of Done |
| 32 | Küçük | Koşucu sütunu | Definition of Done |


### Plan turunda verilen kararlar (2026-12-09)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/0178-uygulama-plani.md`). Ölçümler `809e93e5` üzerinde.

33. **Vergi bağlı kalem borç kapsamına girmez** (AC-20 ile AC-37'nin uzlaştırılması) — `gider.borcKapsamindaMi` vergi dönemi bağı taşıyan kalemi dışarıda bırakır; borç özeti, açık kalemler ve gider hatırlatıcısı bu tek kapıyı okur. *neden:* ödemesi Kasa'dan silinen kalem açık borca düşer ve aynı borç hem gider tarafında hem vergi hatırlatıcısında görünürdü; vergi borcunun tek takipçisi Kâr ve Vergi'dir (X4). Bağsız veride hiçbir şey değişmez.
34. **Çöp onayı iki seçenekli** (R14/2, AC-38) — "Ödemeyi de çöpe at" (önerilen; hareket kalemle aynı damgayı alır, bakiye geri gelir) ve "Ödemeyi bırak" (hareket kasada kalır). Çöp Kutusu kalemi geri alınca aynı damgalı hareket de geri gelir. *neden:* spec 0171'in iade deseni.
35. **Ödemesi olan dönem yeniden açılamaz** (R21/2'nin tamamlayıcısı) — yeniden açma düğmesi pasif ve nedenlidir ("önce ödemeleri silin"). *neden:* açılan dönemin planı canlı olur ve ödeme yanlış taksidi işaretlerdi.
36. **Kısmen ödenmiş taksit hatırlatıcıda kalan tutarla kalır** (R13/2, AC-35 yorumu) — tam ödenmiş taksit düşer.
37. **Yıllık mahsup taksit başına ödenen tutarı sayar** (R23 yorumu) — taksidin tutarıyla sınırlı; kısmi ödeme de sayılır.
38. **Çek yöntemleri listede yok** (R3 yorumu) — "Çek (ciro)" ve "Çek (kendi)" kendi çek kaydı ve doğrulama yolu ister; vergi ödemesi kasa hesabından çıkıştır.
39. **Kasa sekmesi olmayan kullanıcıda düğme pasif** (R3/2 yorumu) — App kasa hesaplarını yalnız Kasa yetkisiyle verir; hesap zorunlu olduğu için düğme nedeniyle pasif kalır.
40. **Rozet Kâr ve Vergi yetkisi yoksa düz metin** (R19 yorumu).
41. **Tür önerisinin sırası** (R9, AC-12, AC-36 yorumu) — son kullanılan tür; yoksa ilk KKEG eşlemeli normal tür; o da yoksa boş ve seçim zorunlu. Seçicinin altında önerilen eşleme ibaresi.
42. **Dönem kilidi alınmaz** (C2 yorumu) — ödeme dönem kaydına yazmaz; kayıt anında dönemin hâlâ kapalı olduğu ve taksidin donmuş planda bulunduğu yeniden sınanır.

---

## Acceptance Criteria

**Ödeme girişi**

- **AC-1.** Taksit satırında ödeme girişi açılır; işaret kutusu yoktur.
- **AC-2.** Ödeme girişi tarih, tutar, kasa hesabı, yöntem ve gider türü sorar.
- **AC-3.** Varsayılan tutar taksidin kalanıdır; yöntem ve hesap son kullanılan değerlerden gelir.
- **AC-4.** Varsayılan tarih bugündür.
- **AC-5.** Kaydedilen ödeme bir gider kalemi üretir.
- **AC-6.** Kaydedilen ödeme bir ödeme hareketi üretir ve seçilen hesabın bakiyesi azalır.
- **AC-7.** Kalem, hareket ve bağ tek yazımda oluşur; doğrulama hatasında hiçbiri yazılmaz.
- **AC-8.** Bir taksite birden çok ödeme girilebilir.
- **AC-9.** Kısmi ödeme girilebilir.
- **AC-10.** Taksidin kalanını aşan tutar taksit düzeyindeki kendi doğrulamasıyla reddedilir.

**Bağ ve uyarı**

- **AC-11.** Üretilen kalem vergi dönemi ve taksit bağını taşır.
- **AC-12.** Son kullanılan gider türü bir sonraki ödemede önerilir.
- **AC-13.** Türün eşlemesi dört gerçek gider satırından biriyse ya da eşlenmemişse uyarı gösterilir.
- **AC-14.** Uyarı kaydı engellemez.
- **AC-15.** Eşlemesi "Tabloya girmez" ya da "KKEG (vergi ve ceza)" olan türde uyarı gösterilmez.
- **AC-16.** Eşleme "Tabloya girmez" ya da "KKEG" iken vergi ödemesi **matrahı değiştirmez** (KKEG'de gider tarafındaki tutar KKEG düzeltmesiyle geri eklenir).

**Durum**

- **AC-17.** Taksidin ödenen tutarı bağlı kalemlerin ödemelerinden türer.
- **AC-18.** Dönem kaydına "ödendi" bayrağı yazılmaz ve `taksitOdemeleri` alanı okunmaz (tarama).
- **AC-19.** Bağlı kalem çöpe atılınca taksit ödenmemiş duruma döner (okuyucu çöpteki kalemin hareketini de saymaz).
- **AC-20.** Ödeme hareketi silinince taksidin kalanı artar.
- **AC-21.** Kısmen ödenen taksit kalanıyla birlikte görünür.
- **AC-22.** Ödeme tarihleri taksit satırında okunur.
- **AC-23.** Ödenmişlik tek fonksiyondan okunur; ekranlarda taksit ödemesi toplayan kod ve `taksitOdemeleri` okuması yoktur (tarama).

**Görünürlük**

- **AC-24.** Kalem Giderler listesinde görünür.
- **AC-25.** Kalemde vergi dönemi rozeti vardır.
- **AC-26.** Rozetten döneme gidilir; rozetin yazdığı ad okuma anında türer ve dönem yeniden adlandırılınca güncel kalır.
- **AC-27.** Kalem gider ve kasa raporunda bugünkü kurallarıyla yer alır.

**Mahsup**

- **AC-28.** Yıllık mahsup yalnız ödenmiş taksitleri sayar (0175 kuralı) ve ölçütü bağlı gider kaleminin ödemesinden okur; mahsup satırının yıllık ibaresi bunu söyler.
- **AC-29.** Geçici dönemler arası mahsup tahakkukla çalışmaya devam eder (0175 kuralı).

**Koruma**

- **AC-30.** Vergi ödemesi olmayan veride bütün çıktılar spec öncesiyle birebir aynıdır (kıyas testi, ayıklamasız). Kapsam: gider dönem raporu, kasa bakiyesi, borç özeti, aylık gider ve kasa raporu, Kâr ve Vergi tablosu, mahsup önerisi ve vergi hatırlatıcısı. Vergi ödemeli ikinci bir veride yeni alanlar ayıklanarak eski alanların birebir kaldığı ölçülür.
- **AC-31.** Vergi dışı gider kalemlerinin kayıt gövdesi değişmemiştir.
- **AC-32.** Kapanmış dönemin donmuş taksit planı ve tutarları değişmemiştir.
- **AC-33.** Yeni veri bölümü, yeni izin ve yeni sunucu kuralı eklenmemiştir (tarama).
- **AC-34.** Ödeme girişi düğmesi gider ekleme ve ödeme izinlerinin ikisi birden varken çizilir; biri yokken pasif ve nedenlidir ve yetkisiz yazım sunucuda bugünkü gibi reddedilir.

**QA turu kriterleri (2026-12-09)**

- **AC-35.** Ödenen bir taksit vergi hatırlatıcısında görünmez; hatırlatıcı ödenmişliği aynı okuyucudan alır.
- **AC-36.** Önerilen gider türü eşlemesi KKEG'dir ve KKEG seçiliyken uyarı çıkmaz.
- **AC-37.** Kısmi ödemede kalemin tutarı ödenen tutardır; kalem açık borç olarak hiçbir listede görünmez.
- **AC-38.** Vergi bağı taşıyan kalem çöpe atılırken bağlı ödemenin ne olacağı kullanıcıya sorulur.
- **AC-39.** Üretilen kalem KDV'siz, tedarikçisiz ve TL doğar; açıklaması dönem adı ile taksit numarasından dolar.
- **AC-40.** Tür seçicisi yalnız normal davranışlı türleri listeler.
- **AC-41.** Tarih yürürlük ayından önceyse uyarı gösterilir ve kayıt engellenmez.
- **AC-42.** Kapanmamış dönemde ödeme girişi açılmaz; düğme pasif ve nedenlidir.
- **AC-43.** Kasa hesabı seçilmeden ödeme kaydedilemez.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** (motor testi, jsdom ya da Electron) sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Kıyas testi (AC-30, AC-31) spec öncesi koddan üretilen altın dosyayla geçti: altın vergi ödemesi olmayan veriden (ayıklamasız), ikinci veri vergi ödemeli ve yeni alanlar ayıklanmış.
- [ ] Tek okuma yolu ve saklı bayrak taramaları yeşil.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0178-piksel-raporu.json` ve taban raporu `docs/evidence/0178-taban-piksel-raporu.json`); taksit tablosu ve Giderler listesi `beklenen: "degisti"` artı onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi.
- [ ] Değişen ekranlar sayıldı ve kanıt aracında çizildi: taksit tablosunun üç hâli (ödenmemiş, kısmen, tam ödenmiş), ödeme girişi penceresi, eşleme uyarısının görüldüğü hâl, açık dönemdeki pasif düğme ve Giderler listesinin rozetli satırı.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavram `CLAUDE.md`'ye yazıldı: vergi taksidi ödemesi gider kalemi üretir, ödenmişlik ondan türer.
- [ ] Sürüm notu yazıldı: önce sunucu bilgisayarı; güncelleme bitene kadar vergi taksidi ödemesi girilmez ve **güncellenmemiş bir bilgisayarda işaretlenen taksit yeni sürümde okunmaz** (alan ölü sütuna düştü).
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
