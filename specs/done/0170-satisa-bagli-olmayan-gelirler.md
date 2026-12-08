# 0170 — Satışa bağlı olmayan gelirler (SGK teşvik, prim, hibe)

| | |
|---|---|
| **Durum** | Tamamlandı (commit `324aa8e3`; plan `specs/done/0170-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-07 plan turu, Karar 33–44) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-07: 32 bulgu (5 Bloklayıcı / 11 Önemli / 16 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (iki satır numarası, tanım listesinin emsali, `ciroNet`'in raporda göründüğü varsayımı) |
| **Etkilenen alanlar** | Yeni veri bölümü `digerGelirler` ve tür listesi `gelirTurleri`; Giderler sekmesinin üçüncü görünümü ve Ayarlar › Giderler (kayıt ve tür ekranları, R15); Finans ekranı (yalnız dönem toplamı kartı); `src/lib/aylikRapor.js` (gelir kovası); `src/lib/karVergi.js` ve Kâr ve Vergi ekranı (spec 0167); zincir: `electron/db.cjs`, `electron/serverAuth.cjs`, `src/lib/merge.js`, `src/App.jsx`, `src/lib/yedekPaketleri.js`, `src/lib/bolumAdlari.js`, `src/components/settings/SettingsTrash.jsx`. **`src/lib/kasa.js` değişmez** (X7) |
| **Bağımlı spec'ler** | 0167 (Kâr ve Vergi: bu gelirin tüketicisi), 0074 (SGK gider türü: ad tuzağı), 0132 (yeni veri bölümü emsali) |

---

## Intent

Uygulamanın **bütün gelir kalemleri bir satışa bağlı**: makina, servis işçiliği, servis parçası, Extra Kalıp, yedek parça ve kargo. Satışı olmayan bir gelir girilecek yer yok. Muhasebenin kâr tablosunda ise böyle bir satır var ve küçük de değil: SGK teşviki 263.046,15 TL ile toplam gelirin yaklaşık yüzde biri.

Bugün bu rakam uygulamada hiçbir yerde görünmüyor. Negatif gider olarak girilemiyor da: gider motorunun tutar kuralı sıfırdan küçük tutarı her dalda reddediyor (normal `gider.js:849`, kira `:819`, personel `:805`; QA turunda düzeltilen satır numaraları) ve eksi tutar gider kovalarını, makina maliyetini ve parti payını bozardı.

Bu iş bittiğinde SGK teşviki, hibe, prim gibi satışa bağlı olmayan gelirler kendi bölümlerinde kaydedilecek, aylık raporda ve Finans'ta gelir olarak görünecek ve Kâr ve Vergi ekranının elle girilen bir satırı daha otomatikleşecek.

**QA turunda çıkan üç sınır, bu işin boyunu belirliyor.** Birincisi: Kâr ve Vergi tablosunun satır listesi (`KZ_SATIRLARI`) **donmuş ve sabittir**, veri bölümünden satır doğuran bir yol yok; bu yüzden gelir tabloya iki satırla girer (R9/2), tür kırılımı aylık raporda kalır. İkincisi: kod kullanıcının yazdığı tür adından hangisinin SGK teşviki olduğunu bilemez, bu yüzden türe **kâr zarar satırı eşlemesi** alanı eklenir (R2/2, gider türünün aynı alanının kardeşi). Üçüncüsü: gelirin kasa hesabına bağlanması kasa motorunun yedi fonksiyonunu açtığı için **kapsam dışına alındı** (X7); gelir rapor için bakiyeye girmeden de doğru çalışır.

---

## Requirements

- **R1.** Satışa bağlı olmayan gelir kendi kayıt türüdür: tarih, gelir türü, tutar, açıklama. **Para birimi alanı yoktur, kayıt yalnız TL'dir** (B4): `karVergi.donemKaynaklari` gelir motorunu bilinçli olarak `rates` olmadan çağırıyor (spec 0167 Karar 43) ve `aylikRapor`'un `toTL`'si yalnız `rates` verilince çalışıyor, tablonun gelir satırları da yalnız TRY kovasını okuyor; döviz bir gelir hiçbir satıra giremez ve sessizce kaybolurdu. SGK teşviki, hibe ve prim Türkiye'de TL'dir; döviz gelir gerekirse ayrı iştir.
- **R1/2.** Tarih **zorunludur** ve tek ölçüttür: kaydın tarihi hem dönem günü hem tahsil günüdür (X5), aralığın iki ucu dahildir, tarihsiz kayıt kaydedilemez. İkinci bir dönem ölçütü yazılmaz (spec 0169'un kur günü ile dönem günü ayrışmasının dersi).
- **R1/3.** Açıklama **isteğe bağlıdır**, kırpılır ve en çok 200 karakterdir (spec 0168'in ortak cari açıklamasıyla aynı sınır); boşsa tür adı yeterlidir.
- **R2.** Gelir türleri küçük bir tanım listesidir; kullanıcı ekler, düzenler, siler.
- **R2/2.** Türün ikinci alanı **kâr zarar satırı eşlemesidir** (`sgkTesvik` | `diger`, boş = diğer), tıpkı gider türünün `karZararSatiri` alanı gibi (spec 0167 emsali, aynı ekran deseni). Kod kullanıcının yazdığı **adı tanıyamaz** (ad eşlemesi spec 0163'ün dersiyle kırılgandır ve yeniden adlandırmada sessizce kopar); eşleme alanı olmadan "SGK teşviki kendi adıyla görünür" (R9) uygulanamaz. Eşlemesi boş tür "Diğer gelirler" satırına düşer ve sayısı ekranda yazılır.
- **R2/3.** Tür listesi **meta JSON satırıdır, kalıcı silinir ve kullanım güvencesiyle korunur** (`calisanlar` deseni; R3'ün cümlesi bunu söylüyor); gelir **kaydı** gerçek tablodur, `deletedAt` taşır ve çöp kutusuna gider (R6). Çöpteki bir tür hem silme kapısını hem tür kırılımını belirsizleştirirdi.
- **R2/4.** Tür adı zorunludur, kırpılır, en çok 80 karakterdir ve `trHarfi` küçültmesiyle (`trLower`) tekildir (spec 0168'in ortak adı deseni).
- **R3.** Kullanımda olan gelir türü silinemez; nedeni yazılır.
- **R4.** Bu bölüm **KDV'siz gelirler içindir.** KDV doğuran bir gelir fatura kesilmesini gerektirir ve uygulamada satış olarak girilir; bu kural ekranda yazılıdır. **Güvence alanın yokluğudur, ibare değil:** kayıt KDV alanı hiç taşımaz (sütun yok), rapor kutusu ve Finans kartı KDV nesnesi almaz (`MultiCard`'ın `kdvObj`'si boş) ve `tahsilEdilecekKdv` ile `kdvKarsilastir` bu bölümü hiç okumaz (tarama).
- **R5.** Tutar sıfırdan büyüktür; negatif gelir kaydedilemez. Çözüm `gider.tutarCoz` ile yapılır (virgül ve nokta ondalık, spec 0157'nin belirsiz sayı reddi), alan kuruşlu `TutarInput`'tur, üst sınır konmaz. İkinci bir sayı kuralı yazılmaz.
- **R6.** Kayıtlar listelenir, aranır ve düzenlenir; silinen çöp kutusuna gider ve geri alınabilir.
- **R7.** Gelirler aylık raporda kendi başlığında görünür: tür kırılımı ve dönem toplamıyla.
- **R7/2.** Kutunun yeri: gelir başlıklarından sonra, ödeme ve gider bölümlerinden önce "DİĞER GELİRLER". Motorun dönüşündeki alan **yalnız kayıt varken** vardır (spec 0079, 0114 ve 0164'ün koşullu alan deseni); kayıt yokken alan hiç yoktur ve çıktı birebir eskidir (AC-17). Koşullu alan AC-17'nin kıyasını mümkün kılan tek desendir.
- **R8.** Gelirler Finans ekranında dönem toplamı olarak görünür: kart dönemin kayıtlarının toplamıdır ve tahsil esaslıdır (X5 ile bu gelirler tahsil edilmiş kabul edilir), kartta KDV satırı yoktur ve alt yazı bunu söyler.
- **R9.** Gelirler Kâr ve Vergi ekranında (spec 0167) gelir tarafına girer; SGK teşviki kendi adıyla görünür.
- **R9/2.** Tabloya **iki satırla** girer, tür başına birer satırla değil: var olan **SGK teşviki** satırı `kaynak: "elle"`den `kaynak: "oto"`ya çevrilir ve eşlemesi `sgkTesvik` olan türlerin dönem toplamıyla beslenir, öteki bütün türler **tek yeni satırda** ("Diğer gelirler", yine `oto`) toplanır; tür kırılımı aylık raporda kalır (R7). Ölçüm: `KZ_SATIRLARI` **donmuş ve sabit** bir satır listesidir, `oto` satır değeri `satirDegeri(girdiler, id, oneriK)` ile öneri artı elle düzeltme olarak gelir ve dinamik satır üreten tek yol kullanıcının kendi yazdığı `serbestSatirlar`'dır (dönem başına en çok 30). Satır listesini dinamikleştirmek spec 0167'nin tablo, düzeltme, kapanış ve çıktı zincirini yeniden yazmak demektir ve kapanmış dönemin donmuş satır kümesini belirsizleştirir.
- **R10.** Bu gelirler **KDV hesabına girmez**: hesaplanan KDV, KDV karşılaştırması ve beyan özeti değişmez. Güvence R4'ün alan yokluğu ve taramasıdır.
- **R11.** Bu gelirler **makina maliyetine, parti payına ve makina kârlılığına girmez**.
- **R12.** Bu gelirler **alacak değildir**: borç özetine, ödeme hatırlatıcısına ve müşteri borcuna girmez.
- **R13.** Gelir **bir kasa hesabına bağlanmaz ve hiçbir bakiyeye girmez**; ekranda bu yazılıdır. Hesapsız gelir Kasa'nın iş listesinde de görünmez (`hesapsizTahsilatlar` yalnız servis, Extra Kalıp ve yedek parçayı tarıyor; makina tahsilatı da bilinçli dışarıda, spec 0058 X6) ve bu açık bulgu olarak yazılır. Gerekçe X7'de.
- **R14.** Kayıt yokken uygulamanın bütün çıktıları bu spec'ten önceki hâliyle birebir aynıdır.
- **R15.** Kayıt ekranı **Giderler sekmesinin üçüncü görünümüdür** ("Diğer Gelirler"), tür listesi **Ayarlar › Giderler** grubundadır (gider türlerinin kardeşi) ve Finans'a yalnız dönem toplamı kartı girer (R8). Ölçüm: Finans **salt okunur** bir ekrandır, izin boyutu `financeActions`'ın bütün kimlikleri görüntüleme kapısıdır (`fin_range_*`, `fin_rapor`, `fin_anlasmali_detay`, `fin_kart_detay`) ve ekran hiçbir veri bölümüne yazmaz; oysa R1'den R6'ya kadarki maddeler ekleme, düzenleme, silme, arama ve tür yönetimi istiyor. İzin C7 ile `giderActions`'a bağlandığı için Giderler o kitlenin evidir; Finans'a yazma açmak ekranın salt okunur kimliğini bozar ve yeni bir yazma boyutu gerektirirdi.
- **R16.** **Açıklama yazdırılan çıktıya basılmaz:** rapor kutusu yalnız tür adı ve tutar yazar, açıklama ekranda ve dışa aktarmada kalır; bu bölüm gider gizliliği taramasına (`gider-gizlilik.test.js`) eklenir. SGK teşviki sigortalı bazlı doğan bir rakamdır ve X3 hakedişi kapsam dışı bıraksa da açıklama alanı o bilgiyi (çalışan adını) taşıyabilir; gider tarafında çalışan adı ve kişi bazlı tutar hiçbir çıktıya girmiyor.
- **R17.** Çöpteki kayıt hiçbir toplama girmez. Türü silinmiş ya da çözülemeyen kayıt toplamda **kalır** ve ekranda "türü silinmiş" ibaresiyle görünür (spec 0155'in "Silinmiş" rozeti deseni); sessizce kaybolmaz ve kırılımda kendi satırına düşer.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Ad tuzağı:** spec 0074'ün `DAVRANIS.SGK`'sı bir **gider** türü davranışıdır (SGK'ya ödenen prim); bu spec'in SGK teşviki bir **gelirdir**. İkisi hiçbir alanı paylaşmaz ve kaynakta karışmaz. Tarama **kimlik bazlıdır** (spec 0138'in dersi): `DAVRANIS.SGK` ve `sgkOzeti` yalnız gider dosyalarında, yeni bölümün adları ve `sgkTesvik` eşleme değeri yalnız gelir dosyalarında geçer. Düz "SGK" dizesi aranmaz, çünkü iki kavram da o sözcüğü meşru taşır.
- **C2.** **Negatif gider yolu açılmaz:** gider motorunun tutar kuralları (`sifirTutarSerbestMi`, "Tutar sıfırdan büyük olmalı") değişmez.
- **C3.** **Yeni veri bölümü zinciri uygulanır** (ad "beşli kural" değil; adres sayısı dokuzdur ve spec 0132 bu yolu baştan sona geçti): tablo ve şema göçü, `BLOB_SECTIONS`, `SECTION_GROUP`, `BOLUM_SEKMELERI`, `MERGE_KEYS` ile App'in `apply` ve `silmeUygula` satırları, yedek paketi, iki `BOLUM_ADLARI` sözlüğü, kimlik sayacı listesi, çöp kutusu ve otuz günlük temizlik.
- **C4.** **Gelir motorun tek yolundan okunur:** aylık rapor kendi gelir kovalarını kurarken bu bölümü ayrı bir kova olarak ekler; `ciroNet`'in bugünkü altı bileşeni (makina, işçilik, servis parçası, Extra Kalıp, anlaşmalı parça, yedek parça) **değişmez** ve yeni gelir onlara karışmaz. `ciroNet` raporda gösterilmez (yalnız iç hesap ve karşılaştırma), bu yüzden yalıtımın izlenebilir ölçütü ondan türeyen **Finans Özeti dışa aktarma satırlarıdır** (AC-16).
- **C5.** Ekranlar toplama yazmaz; dönem toplamı motordan gelir (tarama).
- **C6.** Para hesapları kuruş tamsayısıyla yapılır. Kayıt yalnız TL olduğu için (R1) para birimi kuralı bir **okuma savunmasıdır**: tanınmayan ya da yazılmış bir para birimi taşıyan veri TL okunur ve TL kovasına düşer.
- **C7.** Yeni eylem izinleri `giderActions` boyutunda tanımlanır (gelir kaydı mali bir kayıttır ve Giderler kitlesine aittir; `financeActions`'ın bütün kimlikleri görüntüleme kapısıdır, orada yazma kimliği yoktur). Kimlikler **`gelir_add` / `gelir_edit` / `gelir_delete`**; tür yönetimi var olan **`gider_tanim`** iznini kullanır, ayrı kimlik açılmaz. İzin ekranında "Diğer gelirler" kendi akordeonundadır (spec 0066 deseni).
- **C8.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C9.** **Adlar sabittir:** veri bölümü `digerGelirler`, tür listesi `gelirTurleri`, tablo `diger_gelirler`. Bu adlar gider motorunda hiç geçmez (C1 taramasının kardeşi).
- **C10.** **Birleştirme:** kaydın `turId`'si yeniden atanan tür kimliğini izler. Tür listesi meta JSON olduğu için bütün olarak birleşir ve iki bilgisayarda eşzamanlı eklenen iki tür birinde kaybolur (bilinen sınır; spec 0166 firma kimliği listesinde aynı kararı verdi).
- **C11.** Kayıt listesi **sayfalanmaz** (spec 0080 ve 0102 kararı; ayda birkaç kayıt beklenir) ve tasarım sözlüğüne istisna yazılmaz.
- **C12.** **Sunucu eşlemesi:** iki bölüm de `SECTION_GROUP`'ta `giderActions`; `BOLUM_SEKMELERI` kayıt için `["gider"]`, tür listesi için `["settings", "gider"]` (spec 0001'in gider türü deseni); ikisi de `GIDER_BOLUMLERI`'ne eklenir, böylece gider sekmesi olmayan kullanıcı yazamaz.

### KAPSAM DIŞI

- **X1.** KDV doğuran gelirler — *neden:* fatura kesilen gelir satıştır ve uygulamada zaten yeri var (R4).
- **X2.** Gelirin bir müşteriye ya da bayiye bağlanması — *neden:* satışa bağlı olmayan gelirin karşı tarafı genelde kurumdur (SGK, KOSGEB); serbest açıklama yeterli.
- **X3.** Teşvik hakedişinin hesaplanması (hangi sigortalıdan ne kadar teşvik doğduğu) — *neden:* SGK bildirgesinin işi; rakam elle girilir.
- **X4.** Gelirin aylara dağıtılması — *neden:* gider tarafındaki kapsam mekanizmasının (spec 0092) gelir ikizi ayrı bir iştir ve bugün ihtiyaç yok.
- **X5.** Gelir tahakkuku ile tahsilatının ayrılması (alacak takibi) — *neden:* R12 ile bilinçli dışarıda; bu gelirler tahsil edilmiş kabul edilir.
- **X6.** Analiz sekmesinde gelir kırılımı — *neden:* Analiz adet bazlıdır ve para göstermez (bilinçli karar).
- **X7.** Gelirin bir kasa hesabına bağlanması ve kasa bakiyesine girmesi — *neden:* ölçtüm, `hesapBakiyeleri` veri nesnesini sabit anahtar listesiyle normalize ediyor (`veriOf`) ve tahsilat kolu `satisTahsilatKalemleri`'nden geliyor; yeni bir gelir kaynağı en az yedi yer ister (`veriOf`, `hesapBakiyeleri`, `hareketOzeti`, `hesapsizTahsilatlar` ile `hesapsizOzeti`, `hesapKullanimi` ile `hesapKullanimDetayi`, `hesapTasimaPlani`, spec 0047 raporu) ve hesap silme, taşıma ve kapsam dışı zincirlerinin hepsini açar. Gelir rapor için bakiyeye girmeden de doğru çalışır; bakiye bağı ayrı iştir.
- **X8.** Gelirin Aylık Gider ve Kasa Raporu'na (spec 0047) girmesi — *neden:* o belgenin konusu gider ve kasadır; gelir yalnız Aylık Faaliyet Raporu'nda görünür.

---

## Context

**Gelirin altı kovası var ve altısı da satışa bağlı.** `aylikRapor.js:542`: `ciroNet = topla(satisTutar, iscilikTutar, servisParcaTutar, extraKalipTutar, anlasmaliParcaTutar, yedekKargoTutar)` (satır ve altı bileşen QA turunda birebir doğrulandı). Hepsi bir kaydın (müşteri, servis, Extra Kalıp, yedek parça satışı) bedelinden türüyor. Satışa bağlı olmayan gelir için ne bir tablo, ne bir kova, ne bir ekran var. **`ciroNet` raporda gösterilmiyor** (kodun kendi yorumu: yalnız iç hesap ve karşılaştırma için tutulur, "ciro" başlığı kullanıcı kararıyla kaldırılmış); yalıtımı izlenebilir kılan şey ondan türeyen Finans Özeti satırlarıdır (C4).

**Negatif gider yolu kapalı ve kapalı kalmalı.** Tutarı sıfır ya da küçük olan kalem her dalda reddediliyor: normal `gider.js:849`, kira `:819`, personel `:805` (QA turunda düzeltildi; spec `:812` diyordu, orası `kayit.tedarikciId = null;` satırı). Spec 0071 ile yalnız normal ve SGK davranışlı **tanım kaleminde** sıfır serbest bırakıldı (`sifirTutarSerbestMi`, **`gider.js:318`**; spec `:311` diyordu), negatif hiçbir yerde serbest değil. Eksi tutarlı bir gider kalemi kova bölmesini (spec 0001), makina maliyetini (0002, 0088) ve parti payını (0090) bozardı. Bu yüzden gelir kendi bölümünde doğar.

**Ad tuzağı gerçek.** Spec 0074 ile "SGK" bir **gider türü davranışıdır**: ayın SGK primi, tek tutar, KDV'siz, tedarikçisiz, kendi ödeme hedefiyle. Bu spec'in konusu ise SGK'dan **gelen** teşvik tutarıdır. İkisi aynı kurumu anar ama ters yönlerdir; C1 kaynakta karışmamalarını şart koşuyor (spec 0023'ün "mesai" dersi: aynı sözcük iki kavramı anlatınca alan adları ayrılır).

**Yeni veri bölümü eklemenin zinciri yazılı.** En son spec 0132 (`malzemeler`) bu yolu baştan sona geçti: tablo ve şema, `SECTION_GROUP`/`BOLUM_SEKMELERI`, `MERGE_KEYS` ve App'in `apply`/`silmeUygula` satırları, yedek paketi ve iki `BOLUM_ADLARI` sözlüğü, kimlik sayacı, çöp kutusu etiketi, sürüm notu (önce sunucu PC, çünkü eski sunucu bölümü tanımaz ve düşürür).

**Küçük tanım listesinin üç deseni var ve seçim bilinçli olmalı** (QA turunda düzeltilen iddia; spec "`calisanlar` ve `kalipDefs` gibi" diyordu, oysa ikisi birbirinin tersi). `calisanlar` **meta JSON** satırıdır ve `deletedAt` taşımaz: kalıcı silme ve kullanım güvencesi. `kalipDefs` **gerçek tablodur** ve `deletedAt` taşır: çöp kutusu. `giderTurleri` meta JSON'dur ama spec 0078'den beri kaydın içinde `deletedAt` taşır. Gelir türü için seçim `calisanlar` desenidir (R2/3), gelir kaydı için gerçek tablo. `useSimpleDefList` kancası ekleme, satır içi düzenleme ve silmeyi zaten karşılıyor. Gider türünün davranış ve maliyet rolü alanları burada yok, ama **kâr zarar satırı eşlemesi var** (R2/2): gelir türünün iki alanı ad ve eşlemedir.

**Tüketici sırası:** spec 0167 SGK teşviki satırını elle girilen bir satır olarak tanımladı. Bu spec o kararı açar: satır `kaynak: "oto"`ya döner ve eşlemeli türlerin dönem toplamıyla beslenir, yanına ikinci bir `oto` satır ("Diğer gelirler") eklenir (R9/2). **Spec 0167 `specs/done/` altındadır ve kapanmış bir spec'in metni değiştirilmez;** o kararın bu spec'le açıldığı notu buraya yazılıdır, koddaki değişim R9/2 ile izlenir. 0167'nin satır değeri mekanizması (`satirDegeri`: öneri artı elle düzeltme) dokunulmadan çalışır.

### QA turunda ölçülenler (2026-12-07)

Bütün ölçümler `69fa38d8` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Gider tutar kuralı | Üç dalda ayrı ayrı: normal `gider.js:849`, kira `:819`, personel `:805`; spec'in `:812`'si `kayit.tedarikciId = null;` satırı (Ö1) |
| B | `sifirTutarSerbestMi` | **`gider.js:318`** (spec `:311` diyordu); değeri `dav === NORMAL \|\| dav === SGK` |
| C | `ciroNet` | `aylikRapor.js:542`, altı bileşen iddia edildiği gibi; **raporda gösterilmiyor**, yalnız iç hesap (C4) |
| D | `KZ_SATIRLARI` | `Object.freeze` ile **donmuş sabit liste**; `SGK_TESVIK` tek satır, `kaynak: "elle"` (B2) |
| E | `serbestSatirlar` | Dinamik satırın tek yolu; kullanıcı yazar (`ad`, `taraf`, `tutar`), dönem başına en çok 30 (`SERBEST_MAX`) |
| F | `satirDegeri(girdiler, id, oneriK)` | `oto` satır öneri artı elle düzeltme; bir satırı otomatikleştirmek için hazır mekanizma |
| G | `donemKaynaklari` | Gelir motorunu **`rates` olmadan** çağırıyor (spec 0167 Karar 43) |
| H | `toTL` | TL karşılığı yalnız `rates` verilince ekleniyor; verilmezse yalnız TRY kovası (B4) |
| I | Gelir satırları | `tryOf(gelir, …)`: `SATISLAR` ve `YURTDISI` **yalnız TRY kovasını** okuyor |
| J | `hesapBakiyeleri` | İmza `(hesaplar, hareketler, veri, { aralik })`; `veriOf` **sabit anahtar listesi** (on anahtar), yeni kaynak için yer yok (B5) |
| K | Bakiyenin tahsilat kolu | `satisTahsilatKalemleri`'nden; servis, Extra Kalıp ve yedek parça |
| L | `financeActions` | Bütün kimlikler görüntüleme kapısı (`fin_range_*`, `fin_rapor`, iki detay); **yazma kimliği yok** (B1) |
| M | `giderTurleri` | **Meta JSON** satırı; kaydın içinde `deletedAt` taşıyor (spec 0078) |
| N | `calisanlar` | Meta JSON; `deletedAt` **yok**, kalıcı silme ve kullanım güvencesi |
| O | `kalipDefs` | **Gerçek tablo**, `deletedAt` var, çöp kutusuna gidiyor |
| P | Finans kartı | `MultiCard label obj kdvObj`: para nesnesi ve KDV nesnesi ayrı; KDV'siz kartta `kdvObj` boş kalır (Ö4) |
| Q | Gider türünün eşlemesi | `karZararSatiri` alanı spec 0167 ile geldi; gelir türünün eşleme alanının emsali (B3) |
| R | Negatif tutar | `gider.js:781, 785, 786, 797`'de ayrı ayrı "Tutar negatif olamaz."; negatif hiçbir dalda serbest değil |

### QA turunda verilen kararlar (2026-12-07)

**Bloklayıcı**

1. **Kayıt ekranı Giderler'in üçüncü görünümü, tür listesi Ayarlar › Giderler** (R15) — *neden:* Finans salt okunur ve izin boyutunda tek yazma kimliği yok; izin `giderActions`'a bağlı olduğu için ev Giderler'dir.
2. **Kâr ve Vergi'ye iki satırla girer** (R9, R9/2) — *neden:* satır listesi donmuş ve sabit; dinamikleştirmek 0167'nin bütün tablo, düzeltme, kapanış ve çıktı zincirini yeniden yazmak demek.
3. **Türe kâr zarar satırı eşlemesi alanı** (R2/2) — *neden:* kod kullanıcının yazdığı adı tanıyamaz, ad eşlemesi yeniden adlandırmada sessizce kopar; eşleme 0167'nin kendi çözümü.
4. **Kayıt yalnız TL, para birimi alanı yok** (R1, C6) — *neden:* dönem kaynakları gelir motorunu kur olmadan çağırıyor ve gelir satırları yalnız TRY kovasını okuyor; döviz gelir hiçbir satıra giremez ve sessizce kaybolur.
5. **Hesap bağı kapsam dışı** (R13, X7) — *neden:* kasa motorunun yedi fonksiyonunu ve üç zincirini açar; gelir rapor için bakiyeye girmeden de doğru çalışır.

**Önemli**

6. **İki satır numarası düzeltildi** (Context, Ölçüm A ve B) — *neden:* yanlış atıf geliştiriciyi yanlış satıra götürür.
7. **Tanım listesinin deseni seçildi** (R2/3, Context) — *neden:* verilen iki emsal birbirinin tersi; çöpteki tür silme kapısını ve kırılımı belirsizleştirir.
8. **Hesapsız gelir iş listesinde de görünmez** (R13) — *neden:* bakiyeye girmeyen kaydın iş listesinde yeri yok; açık bulgu olarak yazıldı.
9. **KDV'siz olmanın güvencesi alanın yokluğu** (R4, R10) — *neden:* ekrandaki ibare uygulamayı bağlamaz, sütunun yokluğu bağlar.
10. **Rapor kutusunun yeri ve koşullu alan** (R7/2) — *neden:* koşullu alan AC-17'nin kıyasını mümkün kılan tek desen.
11. **0047 raporu kapsam dışı** (X8) — *neden:* o belgenin konusu gider ve kasa.
12. **AC-16'nın ölçütü Finans Özeti satırları** (C4, AC-16) — *neden:* `ciroNet` raporda gösterilmiyor, tek başına izlenebilir bir ölçüt değil.
13. **Tarih zorunlu ve tek ölçüt** (R1/2) — *neden:* ikinci bir dönem ölçütü 0169'daki ayrışmayı doğurur.
14. **Tutarın çözümü ve sınırları** (R5) — *neden:* gider tarafıyla aynı ayrıştırıcı, ikinci bir sayı kuralı doğmasın.
15. **Açıklamanın sınırı** (R1/3) — *neden:* karşı taraf bilgisi oraya yazılacak, sınırsız alan kayıtta taşar.
16. **Açıklama çıktıya basılmaz** (R16) — *neden:* alan çalışan adı taşıyabilir, gider tarafının gizlilik sınırı bu bölümde de geçerli.

**Küçük**

17. **C3'ün adı ve tam listesi** (C3) — *neden:* "beşli kural" dokuz adresi anlatıyordu, eksik adres sessiz veri kaybı demek.
18. **Adlar sabitlendi** (C9) — *neden:* iki kavram aynı kurumu anıyor, ad karışması C1'i çiğner.
19. **C1 taraması kimlik bazlı** (C1) — *neden:* düz "SGK" dizesi iki kavramda da meşru geçer, tarama gürültü üretir.
20. **Tür adının sınırları** (R2/4) — *neden:* tekillik olmadan aynı ad iki türe verilir ve kırılım bölünür.
21. **Birleştirme kuralı** (C10) — *neden:* tür kimliği yeniden atanırsa kayıt yetim kalır.
22. **Çöp ve türü silinmiş kayıt** (R17) — *neden:* toplamdan sessizce düşen kayıt rakamı bozar.
23. **Sayfalama yok** (C11) — *neden:* ayda birkaç kayıt; sayfalama gereksiz karmaşa.
24. **AC-12 yeniden yazıldı** (AC-12) — *neden:* B4'ten sonra "tanınmayan para birimi" bir okuma savunması.
25. **İzin kimlikleri yazıldı** (C7) — *neden:* kimliksiz izin maddesi uygulanamaz.
26. **Sunucu eşlemesi yazıldı** (C12) — *neden:* eşleme olmadan sekmesi olmayan kullanıcı yazabilir.
27. **Finans kartının esası yazıldı** (R8) — *neden:* esası yazılmayan kart öteki kartlarla karıştırılır (0113'ün dersi).
28. **Etkilenen alanlar genişletildi** (başlık tablosu) — *neden:* zincirin yedi dosyası ve kasanın değişmediği listede yoktu.
29. **0167 dosyasına dokunulmaz** (Context, Definition of Done) — *neden:* kapanmış spec'in metni değiştirilmez.
30. **Sürüm notu tamamlandı** (Definition of Done) — *neden:* güncellenmemiş istemci bölümü tanımaz ve kaydı düşürür.
31. **AC-17'nin kapsamı sayıldı** (AC-17) — *neden:* kapsamı yazılmayan kıyas boş bir onay kutusudur.
32. **`ciroNet`'in raporda görünmediği yazıldı** (Context, Ölçüm C) — *neden:* spec onu görünür bir rakam sanıyordu.

### QA turu karar kaydı (2026-12-07)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Kayıt ekranının yeri | R15, AC-25 |
| 2 | Bloklayıcı | Tabloya iki satırla girer | R9, R9/2, AC-26 |
| 3 | Bloklayıcı | Türe eşleme alanı | R2/2, AC-27 |
| 4 | Bloklayıcı | Yalnız TL | R1, C6, AC-12, AC-28 |
| 5 | Bloklayıcı | Hesap bağı kapsam dışı | R13, X7, AC-29 |
| 6 | Önemli | Satır numaraları | Context, Ölçüm A ve B |
| 7 | Önemli | Tanım listesinin deseni | R2/3, Context, AC-30 |
| 8 | Önemli | Hesapsız gelir iş listesinde yok | R13, AC-31 |
| 9 | Önemli | KDV alanı hiç yok | R4, R10, AC-32 |
| 10 | Önemli | Rapor kutusunun yeri | R7/2, AC-33 |
| 11 | Önemli | 0047 kapsam dışı | X8, AC-34 |
| 12 | Önemli | AC-16'nın ölçütü | C4, AC-16 |
| 13 | Önemli | Tarih zorunlu | R1/2, AC-35 |
| 14 | Önemli | Tutarın çözümü | R5, AC-36 |
| 15 | Önemli | Açıklamanın sınırı | R1/3, AC-37 |
| 16 | Önemli | Açıklama çıktıya basılmaz | R16, AC-38 |
| 17 | Küçük | C3'ün tam listesi | C3 |
| 18 | Küçük | Adlar sabitlendi | C9, AC-39 |
| 19 | Küçük | Tarama kimlik bazlı | C1, AC-23 |
| 20 | Küçük | Tür adının sınırları | R2/4, AC-40 |
| 21 | Küçük | Birleştirme kuralı | C10, AC-19 |
| 22 | Küçük | Türü silinmiş kayıt | R17, AC-41 |
| 23 | Küçük | Sayfalama yok | C11, AC-42 |
| 24 | Küçük | Para birimi savunması | AC-12 |
| 25 | Küçük | İzin kimlikleri | C7, AC-43 |
| 26 | Küçük | Sunucu eşlemesi | C12, AC-21 |
| 27 | Küçük | Finans kartının esası | R8, AC-44 |
| 28 | Küçük | Etkilenen alanlar | Başlık tablosu |
| 29 | Küçük | 0167 dosyasına dokunulmaz | Context, Definition of Done |
| 30 | Küçük | Sürüm notu | Definition of Done, AC-45 |
| 31 | Küçük | Kıyasın kapsamı | AC-17 |
| 32 | Küçük | `ciroNet` görünmez | Context, Ölçüm C |

### Plan turunda verilen kararlar (2026-12-07)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0170-uygulama-plani.md`).

33. **AC-6 ve AC-11 QA turunda güncellenmemişti; R ve X maddeleri geçerlidir** — AC-6 ters yönde sınanır ("kayıt hiçbir kasa hesabına bağlanamaz ve hiçbir bakiyeye girmez"; R13, X7, AC-29 ve AC-31 ile aynı test), AC-11 AC-26'nın testiyle karşılanır (iki satır, tür başına satır yok; R9/2). *neden:* iki kriter QA kararlarından önce yazılmıştı ve onları açıkça çiğner.
34. **Eski elle SGK teşviki değeri düzeltme sayılır** (R9/2) — satır `oto`'ya dönünce, açık dönemde `girdiler.elleSatirlar.sgkTesvik` dolu ve `girdiler.duzeltmeler.sgkTesvik` boşsa eski değer okuma anında düzeltme olarak okunur; göç yok, kayıt yazılmaz. *neden:* girilmiş rakam sessizce kaybolmasın; 0167 yayınlanmadığı için yalnız geliştirme verisinde etkili.
35. **Donmuş tablo yalnız kapanış görüntüsündeki satırları çizer** — "Diğer gelirler" satırı spec öncesi kapanmış dönemin ekranında ve çıktısında görünmez; toplam zaten görüntüden. *neden:* kapanmış dönem kapandığı hâliyle görünür.
36. **`gelirTurleri` de birleştirme anahtarıdır** (C10) — tür listesi meta JSON kalır ama `calisanlar` gibi `MERGE_KEYS`'tedir: eklemeler korunur ve kaydın `turId`'si yeniden atanan tür kimliğini izler; C10'daki "eşzamanlı eklenen tür kaybolur" bilinen sınırı kalkar. *neden:* C10'un iki cümlesi çelişiyordu (bütün olarak birleşen listede yeniden atama olmaz).
37. **Kâr ve Vergi geliri aylık rapor motorunun alanından okur** (C4) — `donemKaynaklari` zaten ay ay `hesaplaAylikRapor` çağırır; `digerGelir` alanı tür başına `{ turId, ad, eslesme, tutarK, adet, silinmis }` taşır, **açıklama taşımaz**. *neden:* tek yol; rapor ile tablo aynı rakamı verir; R16'nın gizliliği motor düzeyinde.
38. **Finans kartı bütün Finans kullanıcılarına görünür** (R8) — kartta açıklama ya da kişi bilgisi yok, aylık rapor da Finans'ındır ve aynı rakamı yazar.
39. **Liste Giderler'in dönem seçicisine bağlıdır** (R6, R15) — arama dönem içinde, dönem toplamı motordan. *neden:* Dönem Raporu ile tutarlı.
40. **Tür kullanım sayımına çöpteki kayıtlar girer** (R3) — çöpteki kaydı olan tür silinmez. *neden:* geri alınan kayıt türsüz kalmasın (spec 0123 emsali); R17 savunması birleştirme ve yedek için durur.
41. **Genel aramaya eklenmez** — açık bulgu olarak sürüm notunda yazılır. *neden:* spec istemiyor.
42. **Excel dışa aktarma yazılmaz** — R16'nın "dışa aktarmada kalır"ı yedek dosyasıdır. *neden:* spec dışa aktarma raporu istemiyor.
43. **Rapor kutusu "YEDEK PARÇA SATIŞLARI"ndan sonra, "TAHSİLAT"tan önce** (R7/2) — faaliyet raporunda gider bölümü yok, ilk ödeme bölümü tahsilattır.
44. **Kilit** — kayıt formu `diger_gelir` alanını kaydın kimliğiyle tutar, listeden silme kayıt anında aynı alana bakar (`kilitliIse`), tür paneli Ayarlar paneli kilidi altındadır (`AYAR_KILITLI.gelirtur`).

---

## Acceptance Criteria

**Kayıt ve tür**

- **AC-1.** Gelir kaydı eklenir: tarih, tür, tutar, açıklama (para birimi alanı yok).
- **AC-2.** Gelir türü eklenir, düzenlenir ve silinir.
- **AC-3.** Kullanımda olan tür silinemez ve nedeni yazılır.
- **AC-4.** Negatif ya da sıfır tutar reddedilir.
- **AC-5.** Kayıt düzenlenir ve silinir; silinen çöp kutusuna gider ve geri alınır.
- **AC-6.** Kayıt bir kasa hesabına bağlanabilir ve bağlandığında bakiyeye girer.
- **AC-7.** Hesapsız kayıt hiçbir bakiyeye girmez.
- **AC-8.** Ekranda "KDV doğuran gelir satış olarak girilir" kuralı yazılıdır.

**Raporlar**

- **AC-9.** Aylık raporda gelirler kendi başlığında, tür kırılımıyla görünür.
- **AC-10.** Finans ekranında dönem toplamı görünür.
- **AC-11.** Kâr ve Vergi ekranında tür başına satır olarak gelir tarafına girer.
- **AC-12.** Kayıt yalnız TL'dir; para birimi taşıyan ya da tanınmayan bir değer taşıyan veri TL okunur ve TL kovasına düşer.

**Yalıtım**

- **AC-13.** Hesaplanan KDV, KDV karşılaştırması ve beyan özeti bu gelirlerden etkilenmez.
- **AC-14.** Makina maliyeti, parti payı ve makina kârlılığı etkilenmez.
- **AC-15.** Borç özeti, ödeme hatırlatıcısı ve müşteri borcu etkilenmez.
- **AC-16.** `ciroNet`'in altı bileşeni ve ondan türeyen Finans Özeti dışa aktarma satırları değişmez; yeni gelir onlara karışmaz.
- **AC-17.** Kayıt yokken bütün çıktılar spec öncesiyle birebir aynıdır (kıyas testi); kapsam aylık rapor nesnesi ve HTML'i, Finans Özeti dışa aktarması, `ciroNet`, KDV özeti, borç özeti, kasa bakiyesi ve Kâr ve Vergi tablosudur, altın dosya spec öncesi koddan üretilir.

**Zincir ve koruma**

- **AC-18.** Yeni bölüm yedek paketinde yer alır ve geri yüklenir.
- **AC-19.** Yeni bölüm çakışma birleştirmesinde korunur (eklemeler kaybolmaz).
- **AC-20.** Yeni bölüm çöp kutusunda görünür ve otuz gün kuralına tabidir.
- **AC-21.** Sunucu izin eşlemesi yapılır; yetkisiz kullanıcının yazımı reddedilir.
- **AC-22.** Gider motorunun tutar kuralları değişmemiştir (tarama).
- **AC-23.** SGK gider davranışı ile SGK teşvik geliri kaynakta birbirine karışmaz (tarama).
- **AC-24.** Ekranlar toplama yazmaz; dönem toplamı motordan gelir (tarama).

**QA turu kriterleri (2026-12-07)**

- **AC-25.** Kayıt ekranı Giderler sekmesinin üçüncü görünümünde, tür listesi Ayarlar › Giderler grubundadır; Finans'ta yalnız dönem toplamı kartı vardır.
- **AC-26.** Kâr ve Vergi tablosunda SGK teşviki satırı otomatik beslenir ve ikinci satır "Diğer gelirler" öteki türleri toplar; satır listesi dinamikleşmez (tarama).
- **AC-27.** Eşlemesi `sgkTesvik` olan tür SGK teşviki satırına, eşlemesiz tür "Diğer gelirler" satırına gider; eşlemesiz tür sayısı ekranda görünür.
- **AC-28.** Kayıtta para birimi alanı çizilmez ve kayda yazılmaz.
- **AC-29.** Gelir hiçbir kasa bakiyesine girmez ve kasa motoru bu bölümü hiç okumaz (tarama).
- **AC-30.** Gelir türü kalıcı silinir (çöp kutusuna gitmez) ve kullanımdaysa silinmez; gelir kaydı çöp kutusuna gider.
- **AC-31.** Hesapsız gelir Kasa'nın hesapsız iş listelerinde görünmez.
- **AC-32.** Kayıtta KDV alanı yoktur; rapor kutusu ve Finans kartı KDV nesnesi almaz.
- **AC-33.** Rapor kutusu gelir başlıklarından sonra, gider bölümlerinden önce çizilir ve kayıt yokken motorun dönüşünde alan hiç yoktur.
- **AC-34.** Aylık Gider ve Kasa Raporu bu geliri hiç okumaz (tarama).
- **AC-35.** Tarihsiz kayıt reddedilir; aralığın iki ucundaki kayıt dönem toplamına girer.
- **AC-36.** Belirsiz sayı (tek noktalı, noktadan sonra üç haneli) reddedilir ve nedeni yazılır.
- **AC-37.** Açıklama boş bırakılabilir, kırpılır ve iki yüz karakteri aşamaz.
- **AC-38.** Açıklama yazdırılan hiçbir çıktıda geçmez (gizlilik taraması).
- **AC-39.** Bölüm, tür listesi ve tablo adları sabittir ve gider motorunda hiç geçmez (tarama).
- **AC-40.** Aynı adlı ikinci tür eklenemez; boş ad ve seksen karakteri aşan ad reddedilir.
- **AC-41.** Türü silinmiş kayıt toplamda kalır ve ekranda nedeni yazılır.
- **AC-42.** Kayıt listesi sayfalanmaz; bütün kayıtlar tek sayfada çizilir.
- **AC-43.** Ekleme, düzenleme ve silme kendi izinleriyle, tür yönetimi `gider_tanim` ile yapılır.
- **AC-44.** Finans kartı dönemin kayıtlarının toplamıdır, KDV satırı yoktur ve alt yazı esası söyler.
- **AC-45.** Sürüm notu güncellenmemiş istemcinin bölümü düşüreceğini söyler.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Yeni veri bölümü zinciri uygulandı (C3'ün dokuz adresi: tablo ve şema göçü, `BLOB_SECTIONS`, `SECTION_GROUP`, `BOLUM_SEKMELERI`, `MERGE_KEYS` ile App'in `apply` ve `silmeUygula` satırları, yedek paketi, iki `BOLUM_ADLARI`, kimlik sayacı, çöp kutusu ve otuz günlük temizlik).
- [ ] Kasa motoru değişmedi: `kasa.js` bu bölümü hiç okumuyor (X7 taraması yeşil).
- [ ] Yalıtım kıyası (AC-17) spec öncesi koddan üretilen altın dosyayla geçti.
- [ ] Ad tuzağı taraması yeşil ve **kimlik bazlı** (SGK gideri ile SGK teşviki ayrı; düz "SGK" dizesi aranmıyor).
- [ ] Gizlilik taraması yeşil: açıklama hiçbir yazdırılan çıktıda geçmiyor (R16).
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0170-piksel-raporu.json`); taban rapor kapanışta yenilendi.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavram `CLAUDE.md`'ye yazıldı.
- [ ] Sürüm notu yazıldı: **önce sunucu PC**, sonra bütün istemciler; güncelleme bitene kadar gelir kaydı girilmez. Not iki maddeyi ayrıca söyler: güncellenmemiş sunucu bölümü tanımaz ve yeni istemcinin kayıtlarını **düşürür**, güncellenmemiş bir bilgisayarda girilen gelir kaybolur (spec 0132'nin notu).
- [ ] Koddaki `SGK_TESVIK` satırı `kaynak: "oto"`ya çevrildi ve ikinci `oto` satır eklendi (R9/2). **Spec 0167'nin dosyasına dokunulmadı:** o `specs/done/` altındadır ve kapanmış spec'in metni değiştirilmez; kararın bu spec'le açıldığı notu bu spec'in Context'indedir.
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
