# Tasarım Sözlüğü

Uygulamanın paylaşılan arayüz yapı taşları (spec 0009). Hepsi **`src/components/tasarim.jsx`** dosyasında tanımlıdır.
Yeni bir ekran ya da bir ekranın yeni tasarıma dönüştürülmesi bu sözlükten yapılır: aşağıdaki öğelerden birine
karşılık gelen bir şeyi ekranın içinde yeniden yazmayın, buradakini kullanın. Burada karşılığı olmayan bir öğeye
ihtiyaç varsa, onu doğuran ekranın işinde tartışın ve karar verilince buraya ekleyin.

Ortak kurallar:

- Stil satır içidir (CSS framework, CSS module, styled-components yok).
- Renkler tema değişkenlerinden gelir: `var(--token, #yedek)`. Tek istisna gölgelerdir (`rgba(...)`); temada gölge
  değişkeni yok.
- **Her `var(--ad)` `src/lib/theme.js`'te tanımlı olmalıdır** (spec 0030). Tanımsız ad hata vermez, sessizce yedek açık renge
  düşer ve karanlık temada kutuyu beyaz bırakır. Yeni bir renk gerekiyorsa temaya eklenir: aydınlık değeri bugünkü yedek
  renk (görünüm değişmesin), karanlık değeri aynı ailenin karanlık tonlarına oturur. `tests/tema-degisken.test.js` bunu her
  koşuda denetler; çalışma anında kurulan adlar (`var(--hk${n})`) o testte adıyla listelenir.
- `data-testid` hiçbir bileşenin içinde sabit yazılmaz; gerekiyorsa çağıran `testId` ile verir.
- Kullanıcıya görünen metin çağırandan gelir ve Türkçedir.
- Bir ekran bu bileşenleri kullanmaya başladığında görünümünün değişmediği önce/sonra görüntüsüyle kanıtlanır
  (`scripts/evidence/0009-calistir.mjs`) ve kaydı `docs/evidence/kanit-eslemesi.json`'a eklenir; kaydı olmayan
  kullanan dosyayı `tests/tasarim-kaynak.test.js` yakalar. Test dosyasına dokunulmaz (spec 0011 R2). Kayıt varsayılan
  olarak "görünüm aynı" (0 piksel fark) bekler; ekranın yeni tasarıma dönüşümü gibi bilinçli bir görünüm değişikliğinde
  kayıt `beklenen: "degisti"` ve `onay` taşır. `onay` biçimi: `Takım Yöneticisi · YYYY-AA-GG · spec <no> <madde>`; bu kaydı
  yalnız Takım Yöneticisi'nin onayı açar. `degisti` kalıcı değildir: spec `specs/done/`'a taşınırken kayıtları `ayni`ye
  çevrilir ve yeni görünüm taban olur (spec 0011 AC-11b, AC-11c; `tests/kanit-eslemesi.test.js`). Taban raporu, bugünkü kodun onaylı "sonra"
  görüntüleriyle karşılaştırıldığı `<spec>-taban-piksel-raporu.json`'dur (0 fark); önce/sonra raporu kanıt olarak kalır.

---

## Segment

Segmentli seçici: birbirini dışlayan 2–6 seçenekten birini seçtirir.

- `options: [{ value, label, sayi? }]`, `value`, `onChange(value)`, `ariaLabel`, `disabled`
- `kip`:
  - `"radyo"` (varsayılan): `radiogroup` + `radio` + `aria-checked`. Form içindeki seçimler (brüt/net, atama türü).
    Form içi bir segmentin düğmelerini mevcut testler rol `button` ile sorguluyorsa `"dugme"` kipi kullanılır (spec 0015 R1: Extra Kalıp ve yedek parça formlarındaki Teslim Şekli).
  - `"dugme"`: `group` + `aria-pressed`, rol `button` kalır. **Liste süzgeç çubukları** (spec 0014) ve ekranın bugünkü erişilebilirlik sözleşmesi bunu gerektiren yerler (Evrak alıcı tipi).
  - `"sekme"` (spec 0014): `tablist` + `tab` + `aria-selected`. **Gezinme alt sekmeleri** (Stok, Evrak). Ok tuşu gezinmesi ve sekme paneli bağlantısı yoktur (bilinen erişilebilirlik borcu).
- `gorunum`:
  - `"hap"` (varsayılan): gri zemin üstünde beyaz aktif hap, satır sarar.
  - `"cerceve"`: çerçeveli düğmeler; seçili olan marka kenarlıklı ve açık turuncu zeminli. Yalnız form içi iki-üç seçenek.
- `genislik` (spec 0014):
  - `"esit"` (varsayılan): düğmeler kabı eşit paylaşır (Giderler görünümleri, Notlar süzgeci).
  - `"icerik"`: kap ve düğmeler içerik kadar, dar pencerede satır sarar. Dört ve daha fazla seçenekli ya da uzun etiketli çubuklar (Müşteriler, Bayiler, Finans, Analiz, Stok ve Evrak sekmeleri).
- `sayi` (spec 0014): seçeneğin yanında sayı rozeti. Düğmenin erişilebilir adı ve metin içeriği `Etiket (n)` olarak kalır (parantezler görsel olarak gizli). **Uygulamadaki tek sayaç çözümü budur**; sayıyı etiket metnine gömmeyin.

**Ne zaman kullanılır:** görünüm değiştirme (sekme benzeri alt görünümler), iki-üç değerli form seçimleri (brüt/net,
ödendi/ödenmedi, alıcı tipi), dönem türü gibi tek seçimli filtreler, listelerin süzgeç çubukları (sayılı ya da sayısız),
ekranların alt sekmeleri (`kip="sekme"`), tarih ön ayarları (özel aralığın tarih alanları segmentin **dışında**, altında durur).

**Ne zaman kullanılmaz:**
- Seçenek çoksa (yediden fazla) ya da uzun metinliyse: `Select`.
- Birden fazla seçim yapılabiliyorsa: onay kutuları.
- Bir eylemi tetikleyen tek düğme için (aç/kapa dahil): `Btn`. Bağımsız bir aç/kapa (Müşteriler'deki "Firmaya Göre
  Grupla") tek seçimli gruba seçenek olarak sıkıştırılmaz.
- İzin süzmesi bileşene verilmez: yetkisiz seçenekleri ve "yasaklı aktif seçim → izinli ilk seçenek" kuralını ekran uygular,
  bileşene yalnız görünür seçenekler gider.
- `sekme` kipini süzgeç için, `dugme` kipini gezinme için kullanmayın; ekran okuyucu yanlış model kurar.

**Örnek:** `src/components/Giderler.jsx:327`
**Örnek:** `src/components/Documents.jsx:1139`
**Örnek:** `src/components/Customers.jsx:516` (düğme kipi, içerik genişliği, sayı rozeti; spec 0165 ile yanında ikinci boyut, satış tipi çubuğu: iki bağımsız süzgeç ayrı `Segment` grubudur, ilk seçenekleri aynı erişilebilir adı taşımaz, "Hepsi" / "Tüm tipler")
**Örnek:** `src/components/Stock.jsx:63` (sekme kipi)
**Örnek:** `src/components/Notes.jsx:132` (düğme kipi, eşit genişlik)
**Örnek:** `src/components/PartSaleForm.jsx:341` (form içi, düğme kipi, eşit genişlik)

### Ne zaman açılır liste? (spec 0042 R10)

Segment ile `ui.jsx` `Select` (açılır liste) arasındaki seçim ölçüyle yapılır:

- **Beş ve üstü seçenek**, ya da seçenek etiketleri uzunsa (bir satıra sığmıyorsa): açılır liste (`Select`).
- **Üç ve altı**, kısa etiketli, birbirini dışlayan seçim: segment (`kip="radyo"` form içinde, `kip="dugme"` form içi
  kısa seçimde).
- Dört seçenek arada kalır: etiketler kısa ve form satırı genişse segment, dar formda açılır liste.
- **Sekme ve süzgeç çubukları her zaman segmenttir** (spec 0014 birliği), seçenek sayısı ne olursa olsun.
  **İstisna (spec 0096 C14):** Ayarlar › Katalog › Parça/Yedek Parça'nın **tedarikçi süzgeci** `Select`'tir
  (`src/components/PartManager.jsx`, `aria-label="Tedarikçi süzgeci"`; spec 0135 R46 ile adı değişti, seçenekleri parçaların
  işlem kalemlerindeki tedarikçilerdir): seçenekler tedarikçi adlarıdır, uzun ve sayısı sınırsızdır; segment çubuğu birkaç
  satıra yayılırdı. Yalnız gider yetkisiyle çizilir.
  Aynı paneldeki ikinci süzgeç, **fiyat kipi süzgeci** (spec 0133 R4/3), kuralın kendisidir: üç seçenek, `Segment` `dugme`
  (`aria-label` "Fiyat kipi süzgeci"); iki süzgeç birlikte uygulanır.

İlk uygulaması ödeme yöntemidir: beş seçenekli (kasa yetkisiyle ANA hedefte yedi) olduğu için ödeme satırının yöntemi
açılır listedir (`src/components/gider/OdemeGirisi.jsx`; gider formu ve ödeme penceresi aynı bileşen, spec 0053). Kalem ve
tanım düzeyindeki "Varsayılan ödeme yöntemi" spec 0053 ile kalktı. Bu kural var olan segmentlerin toplu dönüşümü
değildir (0042 X5); yeni bir seçici eklenirken uygulanır.

**Katalog büyüklüğündeki listeler arama seçicisidir (spec 0122 R12):** seçenekler bir katalog kadar çoksa (onlarca ve
üstü: parça, kalıp, müşteri, bayi) seçici ne segment ne açılır listedir, `ui.jsx` `SearchPick`'tir (yazarak aranır,
Türkçe harf katlamalı, tıklama seçer ve paneli kapatır). Yukarıdaki segment ile açılır liste ölçüsü kısa listeler için
geçerli kalır. Parça seçicilerinin hepsi bu kuralı izler: servis formunun değişen parçaları, yedek parça satışı, Extra
Kalıp, model kiti ve spec 0122'den beri parça kartındaki setin içeriği (`PartManager.jsx` `SetIcerigiAlani`). Etiket
`getLabel`, anahtar `getKey={x => x.id}` ile geçilir (varsayılan anahtar etikete eşittir, aynı adlı iki öğe çakışır);
kutunun tutamağı yer tutucusudur, bu yüzden yer tutucu metni aynı ekrandaki öteki arama kutularından ayrı yazılır.
**Tablo hücresinde seçim penceresiyle (spec 0126):** seçici yatay kaydırmalı bir tablo kabının dar hücresindeyse arama
kutusunun paneli kapta kırpılır; o zaman hücrede seçili ad ve "Seç" düğmesi durur, `SearchPick` bir seçim penceresinin
içinde açılır (`documents/KalemSecPenceresi.jsx`, Evrak satır tablosu). Seçim penceresi 0050'nin Sınıf 1'i değildir (veri
girmez, tablo taşımaz): `wide` değil, footer'sız ve `overflowVisible` açılır ki panel pencerenin dışına taşabilsin; arama
kutusu gövdenin tek öğesidir ve açılışta odak alır. Kaldırma pencerenin dışında, adın yanındaki ayrı düğmedir.

## KartBolum

Başlıklı kart bölüm; iki görünüm varyantı var:

- **`varyant="ayar"`** (varsayılan): Ayarlar ekranının bölümü.
  - Gölgeli, 24 dolgu, 720 piksel genişlik sınırı (`wide` ile tam genişlik).
  - İkonlu koyu başlık (`title`, `icon`).
  - `collapsible` ile katlanabilir, başlangıç durumu `defaultOpen` (iç durum). `kart` varyantı da katlanır (aşağıda, spec 0016 G10).
- **`varyant="kart"`**: kenarlıklı, 18 dolgulu, ikonsuz kart. Başlık iki biçimde çizilir:
  - `baslikStili="etiket"` (varsayılan): küçük gri büyük harf etiket. Formun bölümlerini ayırmak için (Evrak).
  - `baslikStili="baslik"`: 15 punto koyu başlık + isteğe bağlı gri alt satır (`altBaslik`). Rapor ve özet kartları için (Giderler).
  - `baslikBosluk`: başlığın alt boşluğu (varsayılan etikette 14, başlıkta 12).
  - `baslikRengi`: `"inherit"` rengi miras alır.
  - `style`: yalnız kaba eklenir (flex payı, sıfır dolgu gibi yerleşim ayarları).
  - Başlıksız kullanım yalnız kaptır.
  - **Katlanma (spec 0016 G10):** `collapsible` + `defaultOpen` (iç durum) ya da denetimli `acik` + `onAcikDegis(yeni)`. Bölümü
    dışarıdan açan bir akış varsa (odak, süzgeç) denetimli kullanılır. Ok (▸/▾) başlığın solunda ayrı öğededir; başlık metni
    kendi öğesinde kalır, bu yüzden `getByText("Dosyalar (2)")` gibi sorgular çalışır. Kapalıyken yalnız başlık satırı çizilir.
  - **`eylemler`** (spec 0016 G10): başlık satırının sağındaki düğmeler (satır sarar); tıklamaları katlanmayı tetiklemez.
  - Bu iki özellik verilmediğinde çıktı öncekiyle birebir aynıdır.
- **Katlanan başlık klavyeyle açılır (spec 0081 R14), iki varyantta da:** `collapsible` iken başlık öğesi `role="button"`,
  `tabIndex={0}`, `aria-expanded` ve Enter/Space dinleyicisi taşır (`tasarim.jsx` `katlanirBaslik`, iki başlık yolunun tek
  yardımcısı). Başlık `<button>`'a çevrilmez (içinde `<div>`'ler var ve düğmenin varsayılanları yerleşimi kaydırır); görünüm
  değişmez, yalnız klavye odağında tarayıcının odak çerçevesi görünür. `eylemler` düğmeleri başlık düğmesinin **dışındadır**
  (iç içe düğme yok). Testlerde katlanan bölüm adıyla bulunur: `getByRole("button", { name: /^Başlık/ })`.
- **Katlama kararı çağıranda (spec 0081 C2):** paylaşılan bir kart bileşeni (örn. `KdvKarsilastirmaKarti`) katlanmayı kendi
  içine gömmez; `katlanir` gibi bir prop alır, varsayılanı katlanmaz. Aynı kart başka ekranda (Finans) açık kalır.

**Ne zaman kullanılır:** Ayarlar'da her bölüm (`ayar`); bir ekranda içeriği gruplayan her beyaz kart (`kart`).
Spec 0016 ile:
- **Liste kabı:** tabloyu ya da liste satırlarını saran kap başlıksız `kart`tır, `style={{ padding: 0, overflow: "auto" }}`
  (Müşteriler, Bayiler, Stok, Evrak, Notlar). Liste boşsa kap çizilmez, yerine `BosDurum`.
- **Başlık biçimi ekran türüne göre (R9):** liste ekranlarının başlıklı kartları `etiket` (Finans); rapor kutuları (Analiz) ve
  detay pencerelerinin bölümleri `baslik`. Bölüm başına yeniden karar verilmez.
- Kutu bir ızgara hücresiyse ızgara konumu dış öğede kalır, kart `style={{ height: "100%" }}` ile hücreyi doldurur (Analiz).

**Ne zaman kullanılmaz:**
- Tek bir sayıyı öne çıkaran özet kartı: `StatCard` / `StatKart`.
- Pencere içeriği: `Modal`.
- Form içindeki bölümler: kartla çevrelenmez, başlık `BolumBasligi` ile (spec 0015 R4).
- Tablo satırı ya da liste öğesi.

**Örnek:** `src/components/settings/SettingsCompany.jsx:220` (ayar, katlanabilir)
**Örnek:** `src/components/settings/SettingsKKKomisyon.jsx:54` (ayar, geniş)
**Örnek:** `src/components/Documents.jsx:1134` (kart, etiket başlık)
**Örnek:** `src/components/gider/DonemRaporu.jsx:62` (kart, başlık + alt satır)
**Örnek:** `src/components/SimpleDealers.jsx:378` (başlıksız liste kabı)
**Örnek:** `src/components/SimpleDealers.jsx:564` (detay bölümü, başlık)
**Örnek:** `src/components/customers/detail/CustomerFilesSection.jsx:102` (denetimli katlanma, eylem yuvası)
**Örnek:** `src/components/customers/detail/MachineTimeline.jsx:113` (eylem yuvası, alt başlık)

## BolumBasligi

Kartsız bölüm başlığı (spec 0015 R4): `KartBolum` kart varyantının etiket başlığı (küçük gri büyük harf), kart olmadan.
Tek tanımdır: `KartBolum`'un etiket başlığı da bununla çizilir.

- `children`: başlık metni (içinde küçük bir açıklama `span`'ı olabilir).
- `bosluk`: alt boşluk (varsayılan 14). `ust`: üst boşluk (varsayılan yok; ardışık form bölümleri arasında 28).

**Ne zaman kullanılır:** bir form penceresinin içinde alanları bölümlere ayırmak için (Firma Bilgileri, Makina Bilgileri,
Satış / Finans); bir form bölümünün başında, yanında düğmeler olan başlık satırında.

**Ne zaman kullanılmaz:**
- İçeriği beyaz kartla gruplayan ekran bölümleri: `KartBolum` (`kart`).
- Ayarlar bölümü: `KartBolum` (`ayar`).
- Tablo başlıkları ve alan etiketleri: bölüm başlığı değildir.
- Kenarlıksız bir `KartBolum` ile taklit edilmez.

**Örnek:** `src/components/customers/CustomerAddEditForm.jsx:185`
**Örnek:** `src/components/stock/MakinaStokTab.jsx:296` (düğmeli başlık satırında, alt boşluk 0)

## BosDurum

Boş durum kutusu: listelenecek kayıt yokken gösterilen, kesikli kenarlıklı, ortalanmış kutu.

- `baslik`, isteğe bağlı `metin` (açıklama satırı; boşsa hiç çizilmez, spec 0016 G1), isteğe bağlı `eylemler` (düğmeler), `testId`
  (uygulamadaki liste kutuları `bos-<ekran>` kimliğini taşır).
- **Tablonun yerine geçer, altına değil** (spec 0016 R1): kayıt yokken tablo, başlık satırı ve sayfalama hiç çizilmez. Liste bir
  kartın içindeyse kart başlığı kalır, tablonun yeri kutuya verilir (Finans kartları, bayi detay bölümleri, Analiz kutuları).

**Ne zaman kullanılır:** bir rapor, liste ya da görünüm hiç satır üretmiyorsa (sıfır tutarlı tablo yerine); veri
girilmemiş bir dönem seçildiyse; **arama ya da süzgeç sonucu boşsa da** (spec 0016 R1).
- "Hiç kayıt yok" ile "aramaya ya da süzgece uyan kayıt yok" ayrı durumlardır. Ekran bu ayrımı yapıyorsa iki ayrı başlık
  kullanılır ("Henüz teklif yok." / "Arama sonucu bulunamadı."); yapmıyorsa tek metin başlık olur ve ayrım yeni metin yazarak
  kazandırılmaz (spec 0016 R2). Süzgeç sonucu boşken "henüz kayıt yok" yazmak kullanıcıya verisinin silindiğini düşündürür.
- Metin ekranın bugünkü metnidir; iki cümleyse ilk cümle başlık, kalanı açıklama olur. Geliştirici açıklama metni yazmaz.

**Ne zaman kullanılmaz:**
- Hata için: `UyariSeridi` ya da `HataMetni`.
- Eylem düğmesi: uygulamanın liste kutularında düğme yoktur (spec 0016 C6, X7). Eklenirse izin kurallarına uyar, izinsiz
  kullanıcıya gösterilmez; hangi ekranda hangi düğme olacağı ürün kararıdır.
- Form içindeki boş satır listeleri (Evrak formunun satırları gibi): formun kendi işidir.

**Örnek:** `src/components/Giderler.jsx:394`
**Örnek:** `src/components/Customers.jsx:559` (iki durum, sabit açıklama, spec 0016 R6)
**Örnek:** `src/components/Documents.jsx:887` (ayrımlı ekran, yalnız başlık)

## UyariSeridi

Uyarı şeridi: ekranın üstünde ya da bir bölümün başında, renkli zeminli bilgi satırı. `role="status"`.

- `aile`: `"bilgi"` (mavi), `"uyari"` (amber), `"basari"` (yeşil), `"hata"` (kırmızı, spec 0016 G4). **Tanımsız bir değer hata
  vermez, `bilgi` ailesine düşer.**
- `baslik` (kalın), isteğe bağlı `metin` (açıklama satırı), `testId`.
- `children`: serbest içerik (spec 0011, aşağıya bakın).
- `hata` ailesi ekran düzeyindeki hata ve tükenme mesajları içindir (ör. "3 parça tükendi"); bir alanın hatası yine `HataMetni`.

**Ne zaman kullanılır:** işlemin sonucunu bildirmek (`basari`), kullanıcının dikkat etmesi gereken ama işi durdurmayan
bir durum (`uyari`), eksik kurulum ya da yönlendirme (`bilgi`).

**Ne zaman kullanılmaz:**
- Bir form alanının hatası: `HataMetni`.
- Kısa süreli geri bildirim: bildirim (toast).
- Onay isteyen durum: `ConfirmDialog`.

**İstisna, sayfa sonundaki şerit (spec 0083 R16):** ekran düzeyindeki kalıcı bilgi şeridi, kullanıcının ekrana asıl geliş
nedeninin önüne geçiyorsa **bölümüyle birlikte** sayfa sonuna alınabilir. Şerit kendi bölümünden koparılmaz, bölümün iç
sırası korunur ve şeridin metni yerine göre yeniden yazılmaz. Örnek: Kasa › Hesaplar'da deneme dönemi şeridi ve hesapsız
notu, hesabı belirtilmemiş kayıtlar bloğuyla birlikte Çalışan avanslarının altında durur; kullanıcı Kasa'ya bakiyeler için gelir.

**Örnek:** `src/components/Giderler.jsx:359`
**Örnek:** `src/components/Kasa.jsx:738` (sayfa sonundaki şerit, spec 0083)
**Örnek:** `src/components/stock/PartStokTab.jsx:159` (hata ailesi)

### Serbest içerik (spec 0011)

**Varsayılan biçim başlık artı açıklamadır.** Şerit ayrıca `children` ile serbest içerik alır:
`<UyariSeridi aile="bilgi">Firmaya göre gruplu görünüm: <b>{n} firma</b> ({m} makina kaydı). …</UyariSeridi>`.

- Serbest içerik ailenin koyu (800) tonuyla çizilir: `blu800`, `amb800`, `grn800`. Cümle içindeki `<b>` bu rengi miras alır.
- Kap aynıdır: zemin, kenarlık, köşe, dolgu, `role="status"` ve `testId`. Tanımsız aile burada da `bilgi`'ye düşer.
- `children` verilince (boş değer değilse: `null`, `undefined`, `false`, `""` dışında) `baslik` ve `metin` **yok sayılır**; iki biçim birleştirilmez.

**Ne zaman kullanılır:** yalnız vurgulanan parça **cümlenin ortasında** duruyorsa ve cümle kalın başlık + açıklama satırı
olarak yeniden yazılamıyorsa (ör. "… **12 firma** (15 makina kaydı) …"). Kullanıcının bugün gördüğü cümle korunarak
şerite taşınırken.

**Ne zaman kullanılmaz:**
- Uyarı bir başlık ve açıklamaya bölünebiliyorsa: varsayılan biçim (`baslik`, `metin`).
- Şeridin içine kendi düzenini kurmak için (liste, tablo, düğme satırı, ayrı renkli parçalar): serbest içerik bir düzen kapısı değildir. Böyle bir ihtiyaç yeni bir yapı taşı sorusudur ve kendi işinde tartışılır.
- Renk değiştirmek için: aile dışında renk verilmez.

İlk kullanım: spec 0010 (Müşteriler ekranındaki gruplu görünüm şeridi).

## HataMetni

Alanın hemen altında kırmızı hata metni. `role="alert"`, boş içerikte hiç çizilmez.

**Ne zaman kullanılır:** doğrulama hatası olan bir alanın altında; kayıt neden yapılamadıysa onu söyleyen kısa cümle.

**Ne zaman kullanılmaz:**
- Ekran düzeyindeki durumlar: `UyariSeridi`.
- Uyarı için başka bir varyant (simgeli, amber) yazılmaz; eski `Warn` spec 0015'te kaldırıldı.

**Örnek:** `src/components/CalisanManager.jsx:220`
**Örnek:** `src/components/customers/CustomerAddEditForm.jsx:154` (canlı doğrulama, form açılır açılmaz görünür)

## Ipucu

Alanın altında küçük gri açıklama. Boş içerikte çizilmez.

**Ne zaman kullanılır:** bir alanın ne işe yaradığını ya da seçimin sonucunu bir cümleyle anlatmak için.

**Ne zaman kullanılmaz:**
- Uzun açıklama için: bölümün açıklama paragrafı.
- Uyarı niteliğinde bilgi için: `UyariSeridi`.

**Örnek:** `src/components/CalisanManager.jsx:238`
**Örnek:** `src/components/PartSaleForm.jsx:388` (seçimin sonucunu anlatan cümle)

---

## IslemDugmeleri

Spec 0176. İşlem düğmesi kümesinin tek kabı (`src/components/tasarim.jsx`). Boşluk her sınıfta **6 piksel** ve yalnız burada
yazılı; ekran yalnız sınıfı (`sinif`) ve gerekirse `hiza="sag"` değerini verir, boşluk ya da hizalama sayısı yazmaz. Kap
`data-islem-sinif` taşır.

Üç yerleşim sınıfı, yere göre (işin adına göre değil):

- **`tablo`**: liste satırının işlem hücresi. Varsayılan biçim **yalnız simge** (aşağıdaki "Satır içi işlem düğmesi" kuralı).
- **`eylem`**: bir kartın, bölümün ya da başlığın üstündeki düğme kümesi. Varsayılan biçim **metinli** ("Dönemi Kapat",
  "Yazdır" simgeyle anlatılamaz). `KartBolum`'un `eylemler` yuvası da bu sınıfı çizer.
- **`form`**: bir giriş kutusunun yanındaki işlem düğmesi. Varsayılan biçim **yalnız simge**; hizası kutunun dikey merkezi.

**Düzenle ve sil her yerde yalnız simgedir (spec 0176 Karar 35, Takım Yöneticisi):** `edit` ve `trash` simgesi, `title`
("Düzenle" / "Sil") ve kaydın adını taşıyan `aria-label`; metinli "Düzenle" ya da "Sil" yazılmaz (`tests/islem-dugmeleri-0176.test.js`
tarar). Tek istisna onay penceresinin kendi onay düğmesidir; "Kalıcı Sil", "Hesabı Sil" gibi farklı adlı düğmeler kapsam dışıdır.
Satırdaki öteki işlemler metin gerektiriyorsa ("Geri Al", "Dönemi Kapat", "Fiyatı Güncelle", "Aç", "Kapat", "Öneriye dön",
"Müşteriye Bağla") metinli kalır, yani düzenle ve sil bu satırlarda simge olarak yanlarında durur (Karar 35 ilk hâldeki "satır
bazlı tek biçim" kuralının yerini aldı). Ortak biçim: aynı boyut (`small`) ve silmenin `danger` varyantı. Düğmeler `Btn` ile
çizilir; çıplak `<button>` yazılmaz.

**Ne zaman kullanılır:** iki ya da daha çok işlem düğmesi yan yana durduğunda (tablo hücresi, kart ya da dönem başlığı, kart
altı eylem satırı) ve bir giriş kutusunun yanındaki işlem düğmesinde.

**Ne zaman kullanılmaz:** `KartBolum`'un `eylemler` yuvası varken (yuva zaten bu kabı çizer); pencere alt düğme satırında
(`Modal` `footer`'ı kendi aralığını verir); düğme kümesi olmayan açıklama, rozet ya da etiket kaplarında; müşteri detayının
zaman çizelgesindeki `SoftBtn` / `DangerBtn` ailesinde.

**Örnek:** `src/components/settings/SettingsCompany.jsx:83` (tablo: kimlik satırı, yalnız simge)
**Örnek:** `src/components/karvergi/KarVergi.jsx:195` (eylem: dönem başlığı; "Dönemi Kapat" metinli, düzenle ve sil simge)
**Örnek:** `src/components/MalzemeManager.jsx:214` (tablo: liste satırı; "Fiyatı Güncelle" metinli, düzenle ve sil simge, `hiza="sag"`)
**Örnek:** `src/components/settings/SettingsVergi.jsx:95` (form: dilim kaldırma)
**Örnek:** `src/components/karvergi/KarZararTablosu.jsx:68` (form: "Öneriye dön" metin ister, tek düğme metinli)

## Menü grubu (spec 0043)

Kenar çubuğunda bir **grup, aynı soruyu cevaplayan en az üç ekran biriktiğinde açılır.** İki ekranlık grup
bir satır kazandırır ve zorlama durur. İlk ve bugün tek uygulaması "Mali İşler"dir (Finans, Giderler, Kasa; spec 0088 ile Makina Maliyeti, spec 0167 ile Kâr ve Vergi).

- Grup tanımı `src/lib/menuGruplari.js` `MENU_GRUPLARI`'ndadır; satır düzeni saf `menuSatirlari` üretir.
  Grup yalnız çizim katmanıdır: sekmelerin adı, kimliği ve yetkisi değişmez, grubun kendi izni yoktur.
- İzin süzmesinden sonra grupta tek ekran kalırsa grup çizilmez, ekran düz satır olur. Dar kipte (66 piksel)
  grup hiç çizilmez; yeni bir açılır kutu deseni açılmaz.
- Başlık satırı yalnız açar kapar, ekran açmaz; `aria-expanded` taşır. Kapalıyken içindeki ekran açıksa başlık
  etkin satır görünümünü alır. Açık/kapalı durumu makineye özeldir (`localStorage`).
- Alt satırlar başlığın ikon hizasından girintili, solda ince çizgiyle bağlı ve biraz küçüktür (ikon kutusu
  26 piksel).

## Pencere alt düğme satırı (spec 0045)

Form pencereleri düğmelerini `Modal`'ın `footer` yuvasına verir. **Düğmeler arasındaki boşluk kabın kendisinden gelir**
(`gap: 8`); formun kendi sarmalayıcı yazması gerekmez ve unutulması artık düğmeleri yapıştırmaz.

- Sıra: ikincil düğme (İptal / Vazgeç / Kapat) solda, birincil düğme en sağda; satır sağa hizalıdır.
- Düğmeler doğrudan (`<>…</>` parçasıyla) verilebilir. 0015'ten kalan `<div style={{ display: "flex", gap: 8 }}>`
  sarmalayıcıları zararsızdır (kabın tek çocuğu olduğu için boşluk ikiye katlanmaz) ama yeni formda gerekmez.
- Tek düğmeli pencerede kabın boşluğu görünmez.

**Örnek:** `src/components/GiderForm.jsx:149` (sarmalayıcısız iki düğme)

## Satır içi işlem düğmesi (spec 0172)

Tablo satırındaki "düzenle" ve "sil" gibi işlem düğmeleri **yalnız simgedir**: `Btn small`, simge boyutu **12**, düzenleme
`ghost`, silme `danger`. Metin taşımazlar; iki ayrı ad taşırlar: `title` kısa fare ipucusudur ("Düzenle", "Sil"),
`aria-label` ekran okuyucunun adıdır ve satırı tanıtır ("01.06.2026 kimlik satırını düzenle"). İkisi aynı metne indirilmez.

- Düğmeler arasında **6 piksel** boşluk vardır ve bir sarmalayıcıdan gelir: spec 0176'dan beri `IslemDugmeleri`'nin `tablo`
  sınıfı (aşağıda). Boşluk karakteri ya da sol kenar boşluğu kullanılmaz (punto değişince kayar). Düzenleme kipindeki metinli
  düğme çiftleri de aynı sarmalayıcıyı kullanır.
- İşlem sütunu metin kalkınca daralmasın diye başlık hücresine sabit genişlik verilir (iki simge düğme için 90 piksel).
- Müşteri detayının zaman çizelgesindeki `SoftBtn` / `DangerBtn` ailesi oraya özgüdür; tablolarda kullanılmaz.

**Örnek:** `src/components/settings/SettingsCompany.jsx:84` (kimlik satırı, `title=` ve `aria-label`)

## Izgarada alan hizalama (spec 0172)

Alanları eşit sütunlu ızgaraya (`repeat(4, 1fr)`) koyan formda giriş kutularının üst kenarı aynı hizada olmalıdır; etiket
iki satıra sarsa da, alanlardan birinin altında hata metni çıksa da. Mekanizma **satır paylaşımıdır**: her `Field`
`style={{ display: "grid", gridTemplateRows: "subgrid", gridRow: "span 3" }}` alır, etiket, kutu ve hata metni ızgaranın
üç satırını paylaşır; ızgaranın satır aralığı sıfırdır (`columnGap` verilir, `rowGap: 0`), etiketle kutu arasındaki
boşluk `Field`'in kendisinden gelir.

- Alt kenardan hizalama (`alignItems: "end"`) yetmez: koşullu hata metni kutunun altına bir satır ekler ve o alanın kutusu
  ötekilerden yukarı kayar. Hücreye fazladan öğe (öneri satırı gibi) konmaz, ızgaranın kendi satırına taşınır.
- Etiket kısaltılmaz, sabit yükseklik verilmez, satır sonu zorlanmaz.
- `Field` alt kenarda **14 piksel** boşluk taşır. Etiketsiz bir hücre (ızgaradaki "Ekle" düğmesi gibi) komşu kutularla aynı alt
  kenarda durması için aynı alt boşluğu taşıyan bir sarmalayıcıya alınır (`marginBottom: 14`).

**Örnek:** `src/components/settings/SettingsVergi.jsx:23` (kurum oranları ve şahıs dilimleri, `subgrid`)

## Metin kırpma zinciri (spec 0172)

Dar bir yerde uzun metni (firma adı, model adı) üç noktayla kırpmak için kırpan öğe `overflow: hidden`,
`textOverflow: "ellipsis"` ve `whiteSpace: "nowrap"` taşır **ve küçülebilir olmalıdır**: öğe bir flex ya da ızgara kalemiyse
daralma iznini **kendisi** taşır (`minWidth: 0`); üstündeki her flex kabı da küçülebilir olur. Blok kutuya verilen daralma
izni hiçbir şey yapmaz. Kap bir ızgara kalemiyse (`1fr` sütunu gibi) o da `minWidth: 0` alır; `1fr`'in en küçük genişliği
içeriği kadardır ve kırpılmayan metin sütunu genişletir.

- Kırpılan metnin tamamı ipucunda okunur: `title` kırpılan öğenin kendisine verilir, satırın kendi ipucusu varsa korunur.
  İpucu her zaman yazılır (kırpıldığında yalnız yazmak çizim sırasında ölçüm gerektirir).
- Ad ile alt satır aynı öğede durmaz; alt satır kırpılmaz ve sarar.
- Taşma kırpmayla çözülür, sütun büyütülerek değil. Sabit karakter sınırı kullanılmaz.

**Örnek:** `src/components/Dashboard.jsx:454` (Son Satışlar firma adı, `minWidth: 0`)

## Tarih girişi (spec 0173)

Tarih ve tarih-saat kutusu `DateInput`'tur ve **biçimini kendisi taşır**: metin kutusunun paylaşılan sınıfı (`.input`); çağıran
satır içi görünüm (dolgu, zemin, kenarlık) yazmaz. Yükseklik, kenarlık, köşe, yazı büyüklüğü, dolgu ve zemin metin kutusuyla aynıdır
(tarih düzenleme alanının ve takvim simgesinin iç dolgusu `ui.css`'te paylaşılan sınıfın iç öğesi olarak sıfırlanır, yeni sınıf yok).

- Paylaşılan biçim `width: 100%` taşır: **satır içinde duran tarih kutusunun genişliğini saran kap verir**
  (`<div style={{ width: 139 }}>`), genişlik kutuya satır içi yazılmaz.
- Devre dışı kutu `.input:disabled` kuralıyla (saydamlık 0,6) metin kutusu gibi görünür; koşullu satır içi zemin yazılmaz.
- İstisnalar tam yolla sayılıdır ve `className=""` ile sınıfsız çizilir: belge formlarının ortak `inputStyle`'ı (Evrak'ın iki,
  yurt dışı faturanın bir tarih alanı) ve Finans'ın tarih aralığı çubuğu. Yeni istisna taramayı kırar.

**Örnek:** `src/components/ui.jsx:95` (`DateInput`, varsayılan `className = "input"`)

## Ay girişi (spec 0173)

Ay tek bileşenden girilir: `AyInput` (`ui.jsx`; `gider/GiderAlanlari` aynı adla yeniden verir). Ham `type="month"` girdisi ekranlarda
yazılmaz; istisnalar yalnız çubuk içine gömülü iki girdidir (Giderler'in dönem ayı başlığı, Finans'ın rapor ayı). `onChange` olay değil
**değer** verir ve boşu `null` yapar; form durumu boş dizge tutuyorsa çağıran `v || ""` ile çevirir. `Field` etiketi `AyInput`'u
girdiye bağlar; `disabled` desteklenir ve tarih kutusuyla aynı görünür.

**Örnek:** `src/components/karvergi/KarVergi.jsx:247` (dönem formunun başlangıç ayı, `AyInput`)

## Pencere boyutu (spec 0050)

Boyut sayıları **tek yerde**, `Modal`'ın varsayılanlarındadır (`ui.jsx`): dar pencere 520 × 90vh, **geniş pencere
(`wide`) 900 × 94vh**. Ekran kendi sayısını yazmaz; hangi pencerenin hangi sınıfta olduğu burada durur. Pencere dar
ekranda kendiliğinden küçülür (`width: 100%`), içerik pencerenin içinde kayar, alt düğme satırı yerinde kalır.

- **Sınıf 1, geniş (`wide`, `maxWidth`/`maxHeight` verilmez):** veri girme ve tablo pencereleri. Gider formu (yeni ve
  düzenle, kira dahil), Ödeme Kaydet, Avans Ver, Virman, Kasa hesap formu, Çeki Ciro Et ve Kendi Çekimizi Yaz, Portföye
  Çek Ekle, Tedarikçi formu, Üretim Partisi formu, Ödeme Planı. Yeni bir veri girme penceresi de bu sınıfta açılır; çok
  sütunlu tablo penceresi geniş tablo sınıfında açılır (spec 0156 C4/3).
- **Geniş tablo penceresi (spec 0156, `wide maxWidth={1080}`):** satırları açılan ve altıdan çok sütunlu tablo taşıyan
  pencere. Bugün Tedarikçi/Çalışan Ekstresi. 1080 uygulamada var olan sayıdır (müşteri detayı); pencere ölçüleri envanteri
  üçte kalır (520 dar, 900 `wide`, 1080 geniş tablo ve detay; bayi detayının 760'ı kendi istisnasıyla). Yeni bir ölçü
  açılmaz.
- **Sınıf 2, kendi küçük boyutunda:** onay (`ConfirmDialog`), "silinemez" ve tek düğmeli bilgi pencereleri; Çek Durumu
  ve Çek Geçmişi (alınan ve verilen); bir iki alanlık kısa pencereler (Tahsilat Hesap penceresi,
  varsayılan 520). Bunları genişletmek boş alan üretir.
- **Seçim penceresi (spec 0126):** yalnız bir arama kutusu taşıyan pencere (Evrak'ın "Parça/Kalıp Kataloğundan Seç"i)
  Sınıf 1 değildir: `maxWidth={600}`, footer'sız ve `overflowVisible` (arama paneli pencereden taşar, kırpılmaz); emsali
  "Stoğa Parça Ekle".
- **Kapsam dışı:** müşteri ve bayi **detay** modalları kendi genişliğini korur (bayi 760, 0007 R16; müşteri 1080).
- Genişleyen pencerede formun sarmalayan alan satırları kendiliğinden yan yana dizilir; alan sırası ve etiketleri
  değişmez. Yerleşim `tests/form-pencere-yerlesim.test.js` ile Electron'da (1280 ve 1024 px) ölçülür, değerler
  `tests/ui/form-pencere-boyutu.test.jsx` ile.

## Tutar girdisi (spec 0045)

Kuruşlu tutar alanı `TutarInput` (`src/components/gider/GiderAlanlari.jsx`) yazarken binlik noktası gösterir, imleci
korur; biçimleme ve çözümleme yalnız `src/lib/tutarGirdisi.js`'tedir. Form durumu ham metni tutar ("80000",
"1234,56"). Oran alanı `sym="%"` ile çizilir ve ayraç almaz. Tam sayılı `MoneyInput` (`ui.jsx`) ayrıdır (0045 X1).

## Bileşik alanlar (spec 0101)

Birkaç kutudan oluşup tek bir veri parçasını yazan alanlar `ui.jsx`'te tek bileşendir ve başlığını (`Field`) kendi içinde
taşır; ekran yalnız değeri ve geri çağırımı verir, kutuları yeniden çizmez. Bugün iki tane var: `CountryCityFields`
(ülke, şehir, gerekiyorsa ilçe) ve `KalipCapiFields` ("Makina Kalıp Çapı": Çap × Arka Ölçü × Boy, `{en, yukseklik, boy}`
nesnesi; müşteri formu ve stok formu çağırır, üç kutu `aria-label` taşır). Boş değeri temizlemek bileşenin değil kayıt
yolunun işidir (stokta `utils.kalipCapiYaz`). Kaynak taraması: `tests/kalip-capi-0101.test.js`.

## Çoklu seçim listesi (spec 0140)

Bir listeden birden çok kayıt seçtirilen yerde `tasarim.jsx` `CokluSecim` kullanılır: arama kutusu, onay kutulu satırlar,
"Tümünü seç" (yalnız aramaya uyan satırları ekler) ve "Temizle", seçilenler × ile kaldırılan pillerle; erişilebilir ad `ariaLabel`, arama kutusu
"<ad> araması". Seçim boşken ne olduğunu çağıran `bosMetni` ile söyler (sipariş listesinde "bütün tedarikçiler"). Tek seçim
için açılır liste ya da `Segment`; arama gerekip tek seçim olan yerde `SearchPick` kullanılır.
**Örnek:** `src/components/stock/SiparisPenceresi.jsx:158`

## Arama sonucu alt satırı (spec 0160)

Parça aranan kutuların sonuç satırı iki satırlıdır: üstte ad (Evrak'ta set eki dahil), altında `ui.jsx` `AramaAltSatir` ile parçanın kod, ölçü, hammadde ve cinsi (punto 11, `n500`, üst boşluk 2, " · " ayracı; boşsa hiç çizilmez). `SearchPick` bunu isteğe bağlı `getAlt(item)` ile, `SearchSelect` seçeneğin `alt` anahtarıyla çizer; verilmezse satırın HTML'i birebir eskidir. Arama panellerinde satır sarar, Analiz'in seçicisinde tek satıra kırpılır (`kirp`). Üç bilgi satırı biçimi bilinçli olarak ayrıdır ve birleştirilmez: katalog listesi ölçü, hammadde, cins (kod kendi sütununda); sipariş penceresi hammadde, cins; arama sonucu kod, ölçü, hammadde, cins. Alan listesi tek yerde: `lib/parcaBilgi.js` `parcaAramaDegerleri` / `parcaAramaSatiri`.

## Sıralı liste düzenleme (spec 0161)

Kullanıcının sırasını belirlediği kısa listeler (Ayarlar › Uygulama › Cins Sıralaması) sürükle bırak değil satır başına üç düğmeyle düzenlenir: yukarı taşı, aşağı taşı, kaldır (`Btn small variant="ghost"`, erişilebilir ad `"<öğe>: yukarı taşı"`; ilk satırda yukarı, son satırda aşağı pasif). Ekleme satırı listenin altında metin kutusu ve "Ekle"; değişiklik taslaktır, tek "Kaydet" ile yazılır. Boş liste `BosDurum`. Sürükle bırak yalnız panoda kalır (erişilebilirliği ve testi zor).

## Sayfalama (spec 0062)

Tanım gereği büyüyen her liste paylaşılan `Pagination` (`ui.jsx`) ve `usePagination` / `useFilteredList` kancalarıyla
sayfalanır; elle pager yazılmaz.

- **Boyut:** tam sayfa listede **10**, pencere içi listede **5**; 15 yalnız Evrak ve Parça Stoğu kadar yoğun tablolarda,
  gerekçesi yazılarak. Yeni değer uydurulmaz.
- **Kanca:** motor çıktısı ya da kendi süzme durumu olan liste `usePagination(liste, boyut, sifirlamaAnahtari)`; arama
  kutusunu hook'a bırakan liste `useFilteredList`. Süzgeç, seçim ya da dönem değişince sayfa 1'e dönmesi gereken listede
  bu değerler **sıfırlama anahtarına** yazılır (efekt ve elle `setPage(1)` yazılmaz). Aç/kapa anahtarları (personel
  grubu, "Adları göster") anahtara girmez: grup satırı herhangi bir sayfada olabilir.
- **Satır kümesi:** grup satırı olan listede çizilen satırlar sayfalanır (grup tek satır, açılınca çocukları kümeye
  girer); başlıktaki kayıt sayısı veri gerçeği olarak kalır.
- **Toplamlar ve toplu işlemler sayfaya bağlanmaz:** toplam, kart ve bakiye bütün listeden okunur; toplu düğme bütün
  listeye uygulanır ve metni "Listedeki n kayıt" der ("Görünen" denmez).
- **Boş ve tek sayfa:** liste boşsa bugünkü boş durum, tek sayfaysa çubuğu `Pagination`'ın kendisi gizler; ekranda ek
  koşul yazılmaz. Aynı ekrandaki iki liste iki ayrı sayfa durumu tutar.
- **Yazdırma ve dışa aktarma sayfalamayı görmez.**
- **İstisna (spec 0080):** Giderler › Dönem Raporu'nun **Gider Kalemleri** listesi ve **Tedarikler ve Ekstre** listesi sayfalanmaz;
  süzgeçten geçen bütün satırlar tek seferde çizilir (faturalarla satır satır karşılaştırma, tarayıcı araması, alt toplamı
  tutturma). Yavaşlama görülürse sayfalama ayrı bir spec'le **yalnız Tarih Aralığı kipine** geri gelir; **Ay kipi hiçbir
  koşulda sayfalanmaz.** Bu iki listeye "kurala uydurmak" için sayfalama eklenmez.
- **İstisna (spec 0084 C6):** Giderler'in **Kira stopajı beyan dönemleri** penceresindeki dönem listesi ve bir dönemin ödeme
  satırı listesi sayfalanmaz: dönem listesi yılda dört satırdır (aylık kipte on iki), bir dönemin ödeme satırı listesi en çok
  birkaç satırdır. `tests/sayfalama-0062.test.js`'in `LISTELER` tablosuna kayıt eklenmez (klasör taraması yalnız elle pager
  yazılmasını yasaklar; kayıt eklemek tersine sayfalama ister).
- **İstisna (spec 0102):** Stok › **Makina Stoğu** listesi sayfalanmaz; aramadan, model ve üretim durumu süzgecinden geçen
  bütün makinalar tek seferde çizilir (liste bir sayım listesi gibi okunur: partideki makinaları seri seri gözden geçirme,
  tarayıcı araması). Liste kabına yükseklik sınırı ya da ikinci kaydırma eklenmez, liste sanallaştırılmaz. Arama ve
  süzgeçler `useFilteredList`'ten gelmeye devam eder; ekran kancadan sayfa dilimi yerine tam kümeyi okur. Yavaşlama
  görülürse sayfalama ayrı bir spec'le geri gelir. Stok'un öteki alt sekmeleri sayfalı kalır; `LISTELER` tablosuna kayıt
  eklenmez (0084 C6 ile aynı neden).
- **İstisna (spec 0156 C5):** **Tedarikçi/Çalışan Ekstresi** penceresinin listesi sayfalanmaz: satırlar açılan ayrıntı
  taşır, muhasebe tedarikçinin ekstresiyle satır satır karşılaştırır ve devreden bakiye listenin en üstünde bir kez durur.
  Ayrıntılar varsayılan kapalı olduğu için yük satır sayısıyla doğrusaldır (üç yüz satır jsdom ölçümü,
  `tests/ui/ekstre-detayi-0156.test.jsx`).

## Bilinen borç

Aşağıdakiler aynı fikrin **kapsam dışı** ya da **görünüşü farklı** kopyalarıdır. Spec 0009 bunlara bilerek dokunmadı;
her biri ilgili ekranın dönüşüm işinde karara bağlanır.

- **Rozet (durum pili), spec 0106:** sözlükte rozet yapı taşı yok. İki yerel kopya var: `src/components/stock/MakinaStokTab.jsx` `Rozet` (Makina Stoğu durum sütunu) ve `src/components/customers/DurumPili.jsx` (müşteri listesinin Durum sütunu); ikisi aynı ölçüdedir (11,5 punto, 700 kalınlık, 6 köşe, "3px 9px" dolgu) ve renklerini tema değişkenlerinden alır. **Üçüncü kopya yazılmadan önce rozet sözlüğe taşınır** (Stok ekranının kanıt turunu da kapsar).
- **Tamir rozeti, spec 0115 (Karar 55):** `src/components/TamirRozeti.jsx` ("KALIP ATÖLYEDE bitmemiş/toplam", amber `amb700`/`ambBg`/`ambBr`) tek bileşendir; Servis ve Kargo Panosu kartı ile Makina Geçmişi'nin servis satırı onu çağırır. Ölçüsü yukarıdaki durum pili kopyalarıyla değil panonun kart pilleriyle aynı ailedendir (servis türü pili: 7 köşe, "3px 8px" dolgu) ve bilinçli olarak sözlüğe taşınmadı (plan turu kararı). Rozet sözlüğe taşınırken bu bileşen de kapsama alınır.
- **Kayıt işareti rozeti (tevkifat ve ihraç kayıtlı), spec 0114:** durum pilinden ayrı bir aile (10,5 punto, 700 kalınlık, 5 köşe, "2px 7px" dolgu). Tevkifat rozeti iki yerde satır içi yazılı (`src/components/customers/detail/MachineTimeline.jsx` `TevkifatRozeti`, `src/components/stock/YedekParcaSatisTab.jsx`); ihraç kayıtlı rozeti tek bileşendir (`src/components/IhracKayitliOzet.jsx` `IhracKayitliRozeti`, teal) ve iki ekranda o kullanılır (plan Ö-7). İki aile sözlüğe taşınırken birlikte ele alınır; bu işte taşınmadı.
- **Form içi katalog daraltma, spec 0120:** aynı soru (formdaki parça kataloğunu daraltmak ve tek tıkla bütününe dönmek) iki biçimde çözülü. `src/components/ServiceForm.jsx` "Değişen Parçalar" alanı `Segment` (düğme kipi, "Kalıp işi (n)" / "Tüm parçalar (m)" rozetli) ve ayrı `Ipucu` ibaresi kullanır; `src/components/stock/MakinaStokTab.jsx` ise tek onay kutusuyla (`showAllParts`, `availableParts`) ibareyi, sayıyı ve kaçış kapısını aynı cümlede taşır. İkisi de kümeyi boşaltmaz (daraltılmış küme boşsa tam liste). Bu iş Segment'i seçti çünkü sözlüğün süzgeç biçimi odur ve rozet ister; onay kutusu yakın kopyadır. **Üçüncü kopya yazılmadan önce bu desen sözlüğe ortak bileşen olarak taşınır** ve iki kopya ona geçer.
- **Kasa'nın hesap satırı, spec 0176 (Karar 34):** `src/components/Kasa.jsx` hesap listesinin işlem hücresi yalnız simgeli düzenle ve sil ile metinli "Aç"/"Kapat"ı aynı satırda taşır (`IslemDugmeleri`'nin satır bazlı tek biçim kuralına aykırı). Metinli biçim dar ekranda bakiye sütununa taştığı için Takım Yöneticisi kararıyla spec öncesi hâlinde bırakıldı; düzeltme sütun genişlikleriyle birlikte ayrı iştir.
- **Denetim kaydı süzgeç satırı, spec 0173 (C8):** `src/components/settings/SettingsSecurityLog.jsx` ve `src/components/settings/SettingsAuditLog.jsx` süzgeç satırlarının iki metin kutusu ve açılır listesi birebir aynı yerel `inp` nesnesini kopyalıyor (yazı 13, köşe 7); aynı satırdaki tarih kutuları spec 0173'ten beri paylaşılan `.input` biçimindedir (yazı 14, köşe 8). Satır kendi içinde tutarsızdır. Birleştirme (metin kutuları `Input`/`className="input"`, liste `Select`) C8 ile kapsam dışı bırakıldı; iki ekranın dönüşüm işinde birlikte yapılır ve yerel nesne kalkar.

### Ödenen borç (spec 0014)

- `src/components/Analiz.jsx` → `Chip` (`aria-pressed`'li dolu turuncu pil düğmesi): kaldırıldı, tarih ön ayarları `Segment` (düğme kipi).
- Filtre pilleri `Segment`'e taşındı:
  - Finans: `src/components/Finance.jsx`, tarih aralığı düğmeleri.
  - Müşteriler: `src/components/Customers.jsx`, süzgeç pilleri (sayı rozetiyle).
  - Bayiler: `src/components/SimpleDealers.jsx`, süzgeç pilleri (sayı rozetiyle).
  - Stok: `src/components/stock/YedekParcaSatisTab.jsx`, süzgeç pilleri (sayı rozetiyle).
  - Notlar: `src/components/Notes.jsx`.
- Stok ve Evrak'ın alt çizgili alt sekmeleri `Segment` sekme kipine taşındı.

### Ödenen borç (spec 0015)

- `src/components/ui.jsx` → `Warn` (`warn-msg` sınıfı, ⚠ öneki, amber alan uyarısı): kaldırıldı; 32 kullanımı `HataMetni`'ye
  (kırmızı, `role="alert"`, önek yok) taşındı. `.warn-msg` CSS sınıfı da kalktı.
- Form bölüm başlıkları (müşteri formu, makina stoğu formu): yerel ikonlu büyük harf blokları yerine `BolumBasligi`.
- Extra Kalıp ve yedek parça formlarındaki yerel Teslim Şekli segmentleri: `Segment` (düğme kipi).
- Kapsamdaki form pencerelerinin gövde içi eylem satırları (`form-footer-bar` dahil): pencerenin `footer` yuvası.

### Ödenen borç (spec 0016)

- Liste ekranlarının boş satırları (tablonun altına düşen gri cümleler) `BosDurum`'a geçti; kayıt yokken tablo çizilmiyor:
  Müşteriler, Bayiler (liste ve detay), Stok'un dört alt sekmesi, Finans, Evrak, Notlar, Analiz.
- Gölgeli ve kenarlıklı yerel liste kapları, Finans'ın yerel kart başlıkları, Analiz'in yerel kutu stili (`S.panel`, `S.h2`,
  `S.bos`) ve bayi detayının büyük harfli bölüm başlıkları `KartBolum`'a geçti.
- Satır içi mesaj kutuları `UyariSeridi`'ye geçti: Müşteriler gruplu görünüm şeridi, Parça Stoğu'nun tükenen/azalan parça
  mesajları, Kalıp Üretim'in "dönem sonlandırılmış" mesajı.
- Aşama 2 (müşteri detayı): Görüşmeler, Dosyalar, Kalıplar, İşlemler, Sahiplik Geçmişi ve Makina Geçmişi `KartBolum` başlıklı
  karta; görüşme, dosya ve geçmiş boş durumları `BosDurum`'a; farklı para birimi borcu, çevrimdışı dosya uyarısı ve Yeni Sahip
  penceresinin iki mesajı `UyariSeridi`'ye geçti.

### Ödenen borç (spec 0090)

- `src/components/gider/GiderAlanlari.jsx` → atama alanının gri bilgi kutusu (nötr aile yok): atama alanı bileşeniyle birlikte
  kalktı (gider formunda makina maliyeti ataması ve aylara dağıtım yok, spec 0090).

### Ödenen borç (spec 0089)

- `src/components/gider/MakinaMaliyetDetay.jsx` → "Gider verisi girilmemiş" kesikli bilgi kutusu ve
  `src/components/gider/MakinaKarliligi.jsx` → boş durum kartı (`karlilik-bos`): iki yakın kopya dosyalarıyla birlikte kalktı
  (Giderler'in Makina Kârlılığı ve Makina ve Model görünümleri spec 0089 ile kaldırıldı).

### Kapsam dışı ekranlardaki kopyalar

- `src/components/Customers.jsx` → "Firmaya Göre Grupla" aç/kapa düğmesi (mavi pil): süzgeç değil, tekil aç/kapa; sözlükte karşılığı yok (spec 0014 R1).
- `src/components/Finance.jsx` → tutar göster/gizle düğmesi (pil): süzgeç değil, tekil aç/kapa.
- `src/components/maliyet/ModelMaliyetleri.jsx:84` → "Üretimde olmayanları da göster" düğmesi (hayalet `Btn`, `aria-pressed`): süzgeç çubuğu değil, tekil aç/kapa; `Segment`'ten gelmez (spec 0091 C16, emsal `Kasa.jsx`'in "Hepsini göster"i).
- `src/components/Documents.jsx` → Belge Detayları, Ürünler ve Teklif Koşulları kartları: aynı `kart` görünümü, satır içi. **İlk dönüşüm adayları.**
- `src/components/documents/FaturaFormModal.jsx` → beş kart (Alıcı Bilgileri, Fatura Bilgileri, Ürünler, Paketleme, Banka / Hesap Bilgileri): aynı `kart` görünümü, satır içi. **İlk dönüşüm adayları.**
- `src/components/settings/SettingsDocuments.jsx` → `Accordion`: katlanabilir bölümün ayrı bir biçimi.

### Kapsam içindeki yakın kopyalar (görünüşü farklı, taşınmadı)

- `src/components/SimpleDealers.jsx` → bayi detayındaki "🏭 FABRİKA — Ana üretici" ve "ANLAŞMALI SERVİS" şeritleri (kayıt türü
  etiketi, mesaj değil) ve kırmızı "Ödenmemiş Parça Borcu" paneli (tutar ve kayıt listesi taşıyan özet). Spec 0016 G5.
- `src/components/Documents.jsx` → yeşil "CRM'e Kaydet" bandı: düğme taşıyor; serbest içerik düzen kapısı değildir (spec 0016 G5).

- `src/components/GiderForm.jsx` → mükerrer personel uyarısı (amber, 12.5 punto, başlık satır içi) ve kırmızı
  "Kayıt yapılmadı" kutusu (`role="alert"`; kırmızı aile yok).
- `src/components/settings/SettingsGider.jsx` → eşik uyarısı (amber, `role="alert"`).
- `src/components/gider/KdvKarsilastirmaKarti.jsx` → "karşılaştırma yapılamıyor" kesikli kutusu (10 köşe, gri zemin).
- `src/components/Giderler.jsx` → "Hatırlatma kapsamı" aç/kapa düğmesi (`aria-pressed`).
- `src/components/MaliyetKalemleriAlani.jsx` → parça kartının kalem listesinin toplam kutusu (`kalem-toplam`): gider formunun
  `normal-ozet` kutusunun yakın kopyası (nötr zemin, kenarlık, 12 köşe), tutarı mavi (spec 0099 R14, Karar 5; spec 0135 R11
  ile hammadde bölümünün kutusunun yerine geçti).
- `src/components/stock/PartStokTab.jsx` → "Stoğa Parça Ekle" penceresinin eylem satırı gövde içinde kalır: pencere
  `overflowVisible` (parça listesi pencerenin dışına açılır), alt yuvalı pencere gövdeyi kaydırdığı için listeyi kırpardı
  (spec 0015 R8, F5).
- `src/components/customers/CustomerDetailModal.jsx` → detayın kendi alt formlarındaki (Yeni Sahip, Ödeme) gövde içi eylem
  satırları ve "Sandık Etiketi" penceresinin büyük harf başlıkları (Gönderen, Alıcı, Makina): formlar; 0015 bu dosyada yalnız
  `Warn`'u, 0016 yalnız okuma bölümlerini ve iki mesajı taşıdı.
- `src/components/customers/CustomerDetailModal.jsx` → "MALİYET VE KÂR" kutusu: Giderler'in bileşeni (gider perdesi arkasında),
  yerel kart ve büyük harfle yazılmış başlık; spec 0016 kapsam dışı bıraktı.

### Erişilebilirlik borcu

- `KartBolum` başlığı bir başlık öğesi (`h2`/`h3`) değil, `div`. Analiz kutuları spec 0016'ya kadar `h2` taşıyordu; ekran okuyucunun
  başlıklar arası gezinmesi bu kutularda kalktı. Başlık düzeyi seçeneği ayrı iştir.

- `Segment` `kip="sekme"`: ok tuşuyla sekmeler arası gezinme (roving tabindex) ve `tabpanel` bağlantısı yok; yalnız nitelikler var (spec 0014 Z4).

- `KartBolum` `kart` varyantının **etiket başlığının** kontrastı düşük: aydınlıkta 2.56, karanlıkta 2.98. WCAG AA 4.5 ister.
- Segment'in pasif seçenek metni sınırda: aydınlıkta 4.34, karanlıkta 4.32.
- Bugünkü görünüm bunlar; değiştirmek tema ve erişilebilirlik işidir (spec 0009 X4, X6). Ayrı iş önerilir.
- `SearchPick` (`ui.jsx`) arama kutusunun erişilebilir adı yok: kutu yalnız `placeholder` taşır, `aria-label` ya da bağlı
  etiket yok; yer tutucu etiket değildir. Bu, altı çağıran dosyanın (servis formu, yedek parça satışı, Extra Kalıp, model
  kiti, tahsis penceresi ve spec 0122'den beri parça kartındaki set içeriği) ortak borcudur. Spec 0122 set içeriğinin
  etiketli açılır listesini bu kutuya çevirdiği için borç orada büyüdü; `ui.jsx`'e etiket eklemek bütün çağıranları
  etkilediği için ayrı iş önerilir (spec 0122 R14, X9).
