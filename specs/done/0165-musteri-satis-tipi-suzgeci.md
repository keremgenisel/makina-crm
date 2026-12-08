# 0165 — Müşteri listesinde satış tipi süzgeci

| | |
|---|---|
| **Durum** | Tamamlandı (commit `8676bda1`; plan `specs/done/0165-uygulama-plani.md`) |
| **Sahip** | Analist yazdı; geliştirme: Claude |
| **Onaylayan** | Takım Yöneticisi |
| **Etkilenen alanlar** | Müşteriler ekranı (`src/components/Customers.jsx`); süzme kancası `src/hooks/useFilteredList.js` (yalnız var olan `ikinciFiltre` yuvası kullanılır); satış tipi listesi `src/lib/satisTipi.js` |
| **Bağımlı spec'ler** | 0014 (süzgeç çubuğu birliği), 0100 (ikinci süzgeç yuvası), 0106 (Teslim Bekleyenler süzgeci), 0114 (İhraç Kayıtlı seçimi), 0164 (KDV İstisnalı seçimi; **uygulandı**, commit `bbead1a9`) |

---

## Intent

Müşteri listesinde satış tipi bugün yalnız **görünür**, aranamaz ve süzülemez: Fatura sütununda her makinanın pili yazıyor ama "faturasız sattığımız makinalar hangileri" sorusuna cevap vermek için listenin tamamını gözle taramak gerekiyor. Arama kutusu da işe yaramıyor, çünkü "faturalı" yazmak Yurtiçi ile Yurtdışı'nı ayırt etmiyor (ikisi de o kelimeyi taşıyor).

Bu iş bittiğinde kullanıcı tek tıkla "yalnız faturasız yurtiçi satışlar" ya da "yalnız ihraç kayıtlı teslimler" listesini görebilecek, her satış tipinin kaç makina kaydı olduğunu süzgeç çubuğundaki sayıdan okuyabilecek ve bu seçimi var olan süzgeçlerle (garantisi bitenler, borçlu firmalar, teslim bekleyenler) **birlikte** kullanabilecek. Bugün bu iki soru birbirini dışlıyor; "garantisi bitmiş faturasız makinalar" diye bir liste alınamıyor.

---

## Requirements

- **R1.** Müşteri listesinde satış tipine göre süzme yapılabilir: süzgecin değerleri "Hepsi" ve her satış tipi için bir seçenektir.
- **R2.** Satış tipi süzgeci var olan süzgeçten (garanti, borç, seri no, teslim) **bağımsız ikinci bir boyuttur**: ikisi birlikte seçilebilir ve liste ikisini birden karşılayan kayıtları gösterir.
- **R3.** Her seçeneğin yanında o seçeneğe uyan makina kaydı sayısı yazılıdır.
- **R4.** Satış tipi sayıları **birinci boyut uygulandıktan sonraki kümeden** sayılır: "Garantisi Bitenler" seçiliyken satış tipi sayıları garantisi bitmiş kayıtları sayar. Birinci boyutun sayıları satış tipi seçiminden etkilenmez (bugünkü hâliyle ham listeden sayılır).
- **R5.** Süzgeç listesi **satış tipinin bütün olası değerlerini** kapsar; bir kaydın satış tipi okunduğunda dönebilen hiçbir değer listede eksik kalamaz. Bugün bu **altı** değerdir: dört satış tipi + İhraç Kayıtlı (spec 0114) + KDV İstisnalı (spec 0164). Yarın yedinci bir işaret eklenirse süzgeç onu da göstermek zorundadır.
- **R6.** Satış tipi girilmemiş ya da tanınmayan bir değer taşıyan eski kayıt, listede hangi pili gösteriyorsa o seçeneğe girer (bugünkü okuma kuralı: tanınmayan değer "Faturalı Yurtiçi" sayılır). Süzgeç kendi okuma kuralını yazmaz.
- **R7.** Sayısı sıfır olan seçenek de çizilir ve seçilebilir: "hiç faturasız yurtdışı satış yok" bilgisi de bir cevaptır.
- **R8.** Süzgeç yalnız **Müşteriler** listesinde çizilir. Bayiler aynı ekranı kullanır ama bayi kaydının satış tipi yoktur; orada süzgeç hiç görünmez.
- **R9.** Süzgeç değiştiğinde liste ilk sayfaya döner.
- **R10.** Seçim ekranın geçici durumudur: başka sekmeye gidip dönünce "Hepsi"e döner, hiçbir yere kaydedilmez.
- **R11.** "Firmaya Göre Gruplu" görünüm açıkken süzgeç **makina kaydı bazında** çalışır: seçilen tipte en az bir makinası olan firma listede kalır, firmanın detayında bütün makinaları görünmeye devam eder.
- **R12.** Süzgeçten sonuç çıkmazsa ekran bugünkü boş durumunu gösterir; tablo çizilmez.
- **R13.** Satış tipi süzgeci "Hepsi" iken ekranın bütün çıktıları (liste, sıralama, sayfalama, sayılar, gruplu görünüm şeridi) bu işten önceki hâliyle birebir aynıdır.
- **R14.** Süzgeç çubuğu dar pencerede (1024 piksel) satır sararak sığar, listeyi yatay kaydırmaya zorlamaz.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Yeni süzme kopyası yazılmaz.** Süzme `useFilteredList`'in var olan `ikinciFiltre` yuvasıyla yapılır (spec 0100'de Stok'un durum süzgeci için açılan yuva, `MakinaStokTab.jsx:49` emsali); kancanın imzası ve davranışı değişmez, ekran kendi `filter` döngüsünü kurmaz.
- **C2.** **Rozet sayıları kancanın `oncesi` kümesinden okunur** (R4). Ekran ham listeden ikinci bir süzme turu yazmaz.
- **C3.** **Satış tipi tek okuma yolundan okunur:** kaydın tipi `satisTipiSecimi(kayit)` ile çözülür (`src/lib/satisTipi.js`; liste pilinin de okuduğu fonksiyon). Ekranda `faturali` alanının dize karşılaştırması ve `normalizeSaleType` kopyası yasaktır; süzgeç ile Fatura sütunu asla farklı tip gösteremez.
- **C4.** **Süzgeç seçeneklerinin listesi tek yerde durur** ve satış tipi değerlerinin kaynağıyla aynı dosyadadır (`src/lib/satisTipi.js`, spec 0164 C13 ile açılan yaprak modül: iki işaret modülü de ondan beslenir). Ekran kendi listesini yazmaz, form seçicisinin listesini de kullanmaz (aşağıda ölçülen tuzak). Yarın yedinci bir işaret eklenirse bu liste de genişletilir ve bunu bir test zorunlu kılar (R5).
- **C5.** Süzgeç çubuğu tasarım sözlüğünün süzgeç kuralına uyar: `Segment`, `kip="dugme"`, `genislik="icerik"`, sayılar `sayi` rozetiyle (etikete gömülmez), kendi `aria-label`'ı ile. `Select` kullanılmaz (sözlük süzgeç çubuklarında segment ister; parça kataloğunun dinamik tedarikçi listesi istisnası burada geçerli değil, satış tipi sabit bir kümedir).
- **C6.** **Yeni kalıcı alan, yeni ayar, yeni izin ve yeni sunucu kuralı yok** (R10): süzgeç salt okunur bir görünüm tercihidir. Bu durum spec'te açıkça yazılıdır ve kaynak taramasıyla sabitlenir.
- **C7.** Kayıt gövdesi, kayıt yolları ve satış tipinin kendisi değişmez: bu iş yalnız listeyi süzer.
- **C8.** Kullanıcıya görünen bütün metinler Türkçedir.

### KAPSAM DIŞI

- **X1.** Bayiler listesinde satış tipi süzgeci — *neden:* bayi kaydının satış tipi alanı yok (R8).
- **X2.** Boş durum metninin süzgeci anması ("Faturasız Yurtdışı satış kaydı yok" gibi) — *neden:* ekranın tek boş durum metni bugün altı süzgecin hepsini karşılıyor; metni süzgeç bazında bölmek ayrı iştir ve bu işin sorusunu değiştirmez.
- **X3.** Gruplu görünüm şeridindeki "(N makina kaydı)" sayısının süzgece göre güncellenmesi — *neden:* o sayı bugün de ham listeden geliyor ve mevcut altı süzgeçte de süzgeci görmüyor; tutarsızlık bu işle doğmuyor, düzeltilmesi bütün süzgeçleri kapsayan ayrı bir iştir.
- **X4.** Arama kutusunun satış tipini de araması — *neden:* arama tipleri ayırt edemez ("faturalı" iki tipe de uyar), bu işin çözümü süzgeçtir.
- **X5.** Süzgeç seçiminin kaydedilmesi ya da kullanıcı tercihi olarak hatırlanması — *neden:* yeni ayar alanı, sunucu alan eşlemesi ve yedek zinciri demek; bu iş için ağır (R10).
- **X6.** Dışa aktarmanın (Excel) süzgeci görmesi — *neden:* dışa aktarma bugün de bütün kayıtları alıyor; süzülmüş dışa aktarma bütün liste ekranlarını kapsayan ayrı bir karardır.
- **X7.** Satış tipine göre sıralama (Fatura sütunu başlığına tıklayarak) — *neden:* istenen şey süzme; sıralanabilir sütun listesi (`sortBy`) ayrı bir kavram ve satış tipinin doğal bir sırası yok.
- **X8.** Birden çok satış tipini birlikte seçme (çoklu seçim) — *neden:* süzgeç çubuğu tek seçimli bir gruptur (sözlük kuralı); çoklu seçim onay kutusu ister ve bugün sorulan soru tek tip.
- **X9.** Teşvik belgesi numarasıyla süzme ya da arama (spec 0164'ün `tesvikBelgeNo` alanı) — *neden:* numara kayıt başına ayrı bir değerdir, süzgeç kategorisi değil; aranması istenirse arama alanlarına eklenir ve bu ayrı bir iştir (aylık rapor numarası girilmemiş teslimleri zaten sayıyor).
- **X10.** Aylık rapor, Finans ve Analiz tarafında satış tipi kırılımı — *neden:* raporların fatura tipi kırılımı zaten var (spec 0114 R33/2, spec 0164 ile KDV istisnalı satırı da); bu iş yalnız müşteri listesini süzer.

---

## Context

Bugünkü davranış ve tuzaklar, kodda ölçüldü.

**Süzgeç bugün tek boyutludur.** `Customers.jsx:141` içindeki `filterFn` tek bir `listFilter` değerini beş dalda çözüyor (`warranty`, `warranty-active`, `debt`, `serial-pending`, ve spec 0106'nın `TESLIM_SUZGECI.deger`'i); çubuk `Customers.jsx:532`'de `Segment kip="dugme" genislik="icerik" ariaLabel="Müşteri süzgeci"` olarak çiziliyor ve altı seçeneğin sayıları **ham `customers` dizisinden** sayılıyor. Üç seçenek (`debt`, `serial-pending`, teslim) `isCustomer` kapısının arkasında, yani Bayiler'de çizilmiyor: yeni süzgeç de aynı kapıyı kullanacak (R8).

**İkinci boyut için yuva hazır.** `useFilteredList` (`src/hooks/useFilteredList.js`) isteğe bağlı `ikinciFiltre` alıyor ve `oncesi` (arama + `filterFn` uygulanmış, ikinci süzgeçten önceki küme) döndürüyor; yorumda yazılı: "ekran süzgeç rozetlerinin sayılarını bu kümeden alır". Emsal `src/components/stock/MakinaStokTab.jsx:46-52`: `filterFn` model süzgeci, `ikinciFiltre` durum süzgeci, rozet sayıları `oncesi`'nden kurulan özetten (`useMemo` ile, bağımlılıkları açıkça yazılmış). Yuva verilmezse davranış birebir eskidir, yani "Hepsi" seçiminde R13 kendiliğinden sağlanır.

**Satış tipinin tek okuma yolu zaten listede kullanılıyor.** `Customers.jsx:666` Fatura sütununda `satisTipiSecimi(c)` ile tipi çözüp `satisTipiPilStili(tip)` ile pili boyuyor. `satisTipiSecimi` (`src/lib/satisTipi.js`) sırayla sınıyor: KDV istisnalı işaretli kayıtta `ISTISNA_SECENEK` ("KDV İstisnalı"), ihraç kayıtlıda `IHRAC_SECENEK` ("İhraç Kayıtlı"), ikisi de yoksa `normalizeSaleType(faturaTipi ?? faturali)`; `normalizeSaleType` tanınmayan ya da boş değeri "Faturalı Yurtiçi"ye indiriyor (R6'nın kaynağı). Süzgeç aynı fonksiyonu çağırdığı için süzgeç ile sütun asla ayrışamaz (C3).

**Seçenek listesinin kaynağı dikkat ister; tuzak ölçüldü, varsayım değil.** Form seçicisinin imzası spec 0164 ile iki kapılı: `satisTipiSecenekleri(ihracDahil = true, istisnaDahil = false)`. İkinci kapının **varsayılanı kapalı** (`satisTipi.js` yorumu: "ileride eklenen bir form kazara açmasın") ve yalnız iki form onu açıyor: makina formu (`CustomerAddEditForm.jsx:523` `istisnaDahil`) ve Extra Kalıp (`PartSaleForm.jsx:148`); yedek parça formu beş, servis formu (`ihracDahil={false}`) dört seçenek görüyor. Yani süzgeç form listesini çağırırsa: `satisTipiSecenekleri()` beş değer döner, **"KDV İstisnalı" eksik kalır** ve o tipteki makinalar hiçbir seçeneğe girmez. Kimse de fark etmez, çünkü liste eksik olduğunda hata değil sessiz bir boşluk doğar. Bu yüzden süzgecin kendi listesi gerekir (C4) ve R5'in testi okuma kümesini kapsama şartı olarak yazılır: `satisTipiSecimi`'nin dönebildiği her değer (bugün `SALE_TYPES` + `IHRAC_SECENEK` + `ISTISNA_SECENEK`) süzgeç listesinde olmalıdır. Kaldıraç hazır: `tests/kdv-istisnasi-0164.test.js:57-59` iki kapının kümesini zaten sabitliyor.

**Fatura sütunu bugün altı pil çiziyor.** `satisTipiPilStili` (`satisTipi.js`) KDV istisnalı kayda mor (`purBg`/`pur700`), ihraç kayıtlıya teal, dört tipe `SALE_TYPE_STYLE`, tanınmayana gri veriyor; süzgeç çubuğundaki seçeneklerin sırası bu altı değerle aynı olmalıdır ki kullanıcı listede gördüğü pili çubukta arayıp bulsun. **Not:** `Customers.jsx:12` bu üç fonksiyonu hâlâ `ihracKayitli.js`'ten alıyor (o modül dördünü `satisTipi.js`'ten yeniden dışa veriyor); süzgeç eklenirken ekranın içe aktarmasını `satisTipi.js`'e çevirmek tercih edilir, ama zorunlu değildir ve davranışı değiştirmez.

**Firma gruplaması süzmeden sonra çalışıyor.** `Customers.jsx:150` tekilleştirmeyi `searched` (yani arama + `filterFn` sonucu) üzerinde yapıyor; `ikinciFiltre` de kancanın içinde, tekilleştirmeden önce uygulanır. Sonuç R11'in istediği davranıştır ve ek kod gerektirmez: süzgeç makina kaydını süzer, tekilleştirme kalanlardan firma seçer. Sıralama (`sorted`) ve sayfalama (`paged`) bundan sonra, yani süzgeç sıralamayı bozmaz.

**Gruplu görünüm şeridi ham sayıyı yazıyor** (`Customers.jsx:555` civarı: "N firma (M makina kaydı)"); `M` = `customers.length`, süzülmüş sayı değil. Bu bugün de böyle ve mevcut altı süzgeçte de böyle; X3 ile kapsam dışı.

**Dar pencere yerleşimi ölçülüyor.** `tests/suzgec-yerlesim.test.js` (Electron; `scripts/tests/suzgec-yerlesim.cjs`) süzgeç çubuğunu `[role="group"][aria-label="Müşteri süzgeci"]` ile bulup dar pencerede taşma ölçüyor. İkinci çubuk eklenince bu test yeni çubuğu da ölçmelidir (R14), yoksa 1024 pikselde taşma kimsenin görmediği bir yerde kalır.

**Sayfa sıfırlama deseni:** mevcut çubuk `onChange` içinde `setListFilter(v); setPage(1);` yapıyor; yeni çubuk aynı deseni izler (R9).

**Yetki ve sunucu:** `customers` bölümü bugünkü izinlerle yazılıyor; bu iş hiçbir kayıt yazmadığı için `serverAuth.cjs`, izin tanımları ve veritabanı dokunulmaz (C6).


### Plan turu kararları (2026-12-03, Takım Yöneticisi bütün önerileri kabul etti)

| # | Karar | Gerekçe |
|---|---|---|
| 1 | İkinci çubuğun ilk seçeneği **"Tüm tipler"** (R1'in "Hepsi"si). AC-1, AC-5, AC-10 ve AC-14 bu adla okunur. | Açılışta iki çubuğun ilk sayısı eşit olduğu için iki "Hepsi (n)" düğmesi doğardı: ekran okuyucu ve göz ayırt edemez, erişilebilir adla sorgulayan altı eski test "birden çok eleman" hatasıyla kırılırdı. |
| 2 | `Customers.jsx`'in kanıt kayıtları bu spec'in raporuna `degisti` ve "Takım Yöneticisi · 2026-12-03 · spec 0165 R1" onayıyla bağlanır, kapanışta taban raporuyla `ayni`ye çevrilir. AC-25 ve R13 listenin içeriği, sırası, sayfalaması, sayıları ve şeridi olarak okunur, piksel değil. | Yeni çubuk satırı liste ekranının her görüntüsünde görünür; bu zorunlu ve bilinçli bir görünüm farkıdır. |
| 3 | Durum `tipSuzgeci`, değeri doğrudan `satisTipiSecimi`'nin döndürdüğü etiket; "Tüm tipler" ayrı sabit. AC-29'un dize karşılaştırması yasağı `faturali` alanına uygulanır. | Süzme tek karşılaştırma olur, eşleme tablosu gerekmez. |
| 4 | Rozet sayıları `oncesi` üzerinde tek geçişte (`satisTipiSayilari`), `useMemo` bağımlılıkları açık yazılır (0100 emsali). | `oncesi` her çizimde yeni dizi; altı ayrı süzme turu yazılmaz. |
| 5 | Uygulamada Bayiler sekmesi `SimpleDealers`'tır; `Customers isCustomer={false}` yolunu testler ve kanıt aracı çizer. AC-3 iki yoldan ölçülür. | R8'in "aynı ekranı kullanır" ifadesi bugünkü App'te geçerli değil. |
| 6 | R11 ek kod istemez (tekilleştirme süzülmüş kümeden, detay ham listeden). | Ölçüldü. |
| 7 | R10/AC-24: `Customers` sekmeden çıkınca kaldırılır, durum kendiliğinden sıfırlanır. | Kaydetme yok. |
| 8 | Electron yerleşim testi ikinci çubuğu adıyla ayrı ölçer; eski kontroller aynen. | AC-30. |
| 9 | AC-28 iki yönlüdür: okuma ızgarasının her çıktısı listede, listenin her değeri bir girdiden üretilebilir; form listesinin bu liste olmadığı da sabitlenir. | Spec'in ölçtüğü tuzak (form listesinde KDV İstisnalı yok). |

---

## Acceptance Criteria

**Çubuk ve kapı**

- **AC-1.** Müşteriler listesinde satış tipi süzgeç çubuğu çizilir ve ilk seçeneği "Tüm tipler"dir (plan turu Karar 1).
- **AC-2.** Çubuk satış tipinin bütün değerleri için birer seçenek gösterir (bugün altı: Faturalı Yurtiçi, Faturalı Yurtdışı, Faturasız Yurtiçi, Faturasız Yurtdışı, İhraç Kayıtlı, KDV İstisnalı).
- **AC-3.** Bayiler listesinde satış tipi süzgeç çubuğu hiç çizilmez.
- **AC-4.** Çubuğun erişilebilir adı vardır ve mevcut müşteri süzgeci çubuğundan ayrı bir gruptur.
- **AC-5.** Açılışta seçim "Tüm tipler"dir.

**Süzme**

- **AC-6.** "Faturasız Yurtiçi" seçilince listede yalnız satış tipi faturasız yurtiçi olan makina kayıtları kalır.
- **AC-7.** "İhraç Kayıtlı" seçilince listede yalnız ihraç kayıtlı işaretli makina kayıtları kalır.
- **AC-8.** "KDV İstisnalı" seçilince listede yalnız KDV istisnalı işaretli makina kayıtları kalır; ihraç kayıtlı ve sıradan faturalı yurtiçi kayıtlar düşer.
- **AC-9.** Satış tipi girilmemiş eski kayıt "Faturalı Yurtiçi" seçiminde listede görünür.
- **AC-10.** "Tüm tipler" seçilince süzme yapılmaz, liste bütün kayıtları gösterir.
- **AC-11.** Satış tipi süzgeci ile birinci süzgeç birlikte uygulanır: "Garantisi Bitenler" + "Faturasız Yurtiçi" seçiminde listede yalnız iki koşulu birden karşılayan kayıtlar kalır.
- **AC-12.** Satış tipi süzgeci aramayla birlikte uygulanır: arama kutusu doluyken süzgeç aranan kümeyi daraltır.

**Sayılar**

- **AC-13.** Her seçeneğin yanında sayı rozeti vardır.
- **AC-14.** "Tüm tipler" seçeneğinin sayısı birinci süzgeçten geçen kayıt sayısına eşittir.
- **AC-15.** Birinci süzgeç "Garantisi Bitenler" iken satış tipi sayıları yalnız garantisi bitmiş kayıtları sayar.
- **AC-16.** Satış tipi seçimi birinci süzgecin sayılarını değiştirmez.
- **AC-17.** Hiç kaydı olmayan satış tipinin seçeneği sıfır sayısıyla çizilir ve tıklanabilir.
- **AC-18.** Arama kutusu doluyken satış tipi sayıları aranan kümeden sayılır.

**Liste davranışı**

- **AC-19.** İkinci sayfadayken süzgeç değiştirilirse liste ilk sayfaya döner.
- **AC-20.** Süzgeç seçiliyken listenin sıralaması bugünkü kuralla aynıdır (sıralama süzgeçten sonra uygulanır).
- **AC-21.** "Firmaya Göre Gruplu" açıkken süzgeç seçilen tipte makinası olan firmaları listeler; o firmanın başka tipteki makinaları listede ayrı satır açmaz.
- **AC-22.** Gruplu görünümde süzgeçle listelenen bir firmanın detayı açıldığında firmanın bütün makinaları (süzgeçten geçmeyenler dâhil) görünür.
- **AC-23.** Süzgeçten hiçbir kayıt geçmezse tablo çizilmez, ekranın boş durumu görünür.
- **AC-24.** Sekmeden çıkıp Müşteriler'e dönülünce süzgeç "Hepsi"e dönmüştür.

**Geriye dönük uyumluluk ve koruma**

- **AC-25.** Satış tipi süzgeci "Hepsi" iken listenin içeriği, sırası, sayfalaması, birinci süzgecin sayıları ve gruplu görünüm şeridi bu spec'ten önceki kodla birebir aynıdır (kıyas testi).
- **AC-26.** Süzgeç hiçbir kayda yazmaz: süzgeçle oynandıktan sonra kaydedilen veri gövdesi değişmez.
- **AC-27.** Bu spec yeni eylem izni, yeni veri bölümü, yeni ayar alanı ve yeni sunucu kuralı eklemez (kaynak taraması).
- **AC-28.** Satış tipi okumasının dönebildiği her değer süzgeç listesinde vardır; listeye girmeyen bir değer eklenirse test kırılır.
- **AC-29.** Ekran kaynağında satış tipi dizesinin elle karşılaştırması ve ikinci bir okuma kuralı yoktur (kaynak taraması).
- **AC-30.** İki süzgeç çubuğu 1024 piksel genişlikte satır sararak sığar ve liste yatay kaymaz (Electron yerleşim ölçümü).

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Süzme `useFilteredList`'in `ikinciFiltre` yuvasıyla yapıldı; kancanın imzası değişmedi (kaynak taraması).
- [ ] Rozet sayıları `oncesi` kümesinden okunuyor; ekranda ikinci bir süzme turu yok.
- [ ] Satış tipi `satisTipiSecimi` ile okunuyor; ekranda dize karşılaştırması yok (tarama).
- [ ] Süzgeç listesi tek yerde tanımlı ve okuma kümesini kapsıyor (AC-28 testi).
- [ ] Yeni kalıcı alan, ayar, izin ve sunucu kuralı eklenmediği taramayla sabitlendi.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] Arayüz kriterlerinin **görsel kanıtı** eklendi (`docs/evidence/0165-piksel-raporu.json`), boş durum dâhil; taban rapor kapanışta yenilendi.
- [ ] Dar pencere yerleşimi `tests/suzgec-yerlesim.test.js` ile ölçüldü (AC-30).
- [ ] "Hepsi" kıyası (AC-25) spec öncesi koddan üretilen altın dosyayla geçti.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Yeni kavram ya da mimari karar varsa `CLAUDE.md` ve gerekiyorsa `docs/tasarim-sozlugu.md` güncellendi.
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 1 + plan turu | Plan turu Karar 1–9 |
| **Düzeltme turu sayısı** | 1 | Triyaj 2026-12-03 |
| **Bulgu gerçek/gürültü oranı** | 2 / 0 | Memo'nun elle bağımlılık listesi gün dönümünde bayat sayı veriyordu (gerçek); ölü kapı yorumla belgelendi |
| **Regresyon sayısı** | 0 | Dört eski ekran kıyası yeni çubuğu ayıklayacak şekilde güncellendi ("spec 0165 ile") |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** Testler bileşeni her çizimde yeni `[]` alan varsayılan prop'larla çizince memo'lar her çizimde yeniden hesaplanır ve bayat bağımlılık listesi görünmez; memo'lu bir hesap test edilirken prop'lar gerçek App'teki gibi kararlı verilmeli.
