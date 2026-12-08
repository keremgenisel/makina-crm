# 0172 — Yerleşim ve düğme tutarlılığı: altı ekranda hizalama ve taşma

| | |
|---|---|
| **Durum** | Tamamlandı (commit `974d6817`; plan `specs/done/0172-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-08 plan turu, Karar 35–40; uygulamada Karar 41) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-08: 34 bulgu (6 Bloklayıcı / 12 Önemli / 16 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 6 (Gelir Türleri ızgarasının hizalaması, Anasayfa'da eksik alanın yeri, "kusur tek bir satırda", KKEG'in kaçıncı alan olduğu, 6 pikselin emsali, C5'in dayandığı denetim) |
| **Etkilenen alanlar** | `src/components/settings/SettingsCompany.jsx` (Firma Kimliği), `src/components/settings/GelirTurManager.jsx`, `src/components/settings/SettingsVergi.jsx`, `src/components/karvergi/VergiBlogu.jsx`, `src/components/Analiz.jsx`, `src/components/Dashboard.jsx`; paylaşılan bileşen `src/components/ui.jsx` (`Field` alt boşluğu ya da düğme sarmalayıcısı; dokunulursa **uygulamadaki bütün formları** etkiler); kural `docs/tasarim-sozlugu.md`; yeni Electron yerleşim testi için `vite.config.js` (`ELECTRON_TESTLERI` listesi) ve kanıt aracı `scripts/evidence/0009-sayfa.jsx` |
| **Bağımlı spec'ler** | 0009 (tasarım sözlüğü), 0166 (Firma Kimliği bölümü), 0167 (Vergi Ayarları, Kâr ve Vergi), 0170 (Gelir Türleri) |

---

## Intent

Takım Yöneticisi'nin 2026-12-07 tarihli **beş ekranda altı** görsel bulgusu (Gelir Türleri'nde iki bulgu var: hiza ve aralık). Hiçbiri hesabı, veriyi ya da davranışı değiştirmez; hepsi **çizim** kusuru: iki satıra sarkan bir etiketin yanındaki kutuyu aşağı kaydırması, dar bir sütuna sığmayan metnin çubuğun üstüne binmesi, aynı işi yapan düğmelerin bir ekranda metinli bir ekranda simge olması ve iki düğmenin aralıksız yapışması.

Dördü son üç spec'le (0166, 0167, 0170) gelen yeni ekranlarda, ikisi uzun metnin dar bir alana sığmamasından. Ortak sebep şu: bu ekranlar alanları `repeat(4, 1fr)` gibi ızgaralara koyarken etiket yüksekliğinin değişebileceğini hesaba katmadı ve satır içi işlem düğmelerinin uygulamadaki biçimini kopyalamadı. Bu yüzden iş yalnız altı düzeltme değil, **üç kuralın sözlüğe yazılması**: eşit sütunlu ızgarada alanların giriş kutuları satır paylaşımıyla hizalanır, satır içi işlem düğmeleri simgedir, ve metin kırpması yalnız kırpan öğenin kendisi küçülebildiğinde çalışır.

**QA turunda altı iddia düzeltildi (2026-12-08) ve dördü teşhisin kendisindeydi.** Anasayfa'da eksik olan daralma izni spec'in gösterdiği satırda değil, kırpan ad öğesinin kendisinde (R17); "kusur tek bir satırda" iddiası yanlış, Son Servis Talepleri satırı birebir aynı kodu taşıyor ve yalnız verideki adlar kısa olduğu için taşmıyor (R16/2); Kâr ve Vergi ızgarasında KKEG hücresi fazladan bir öğe taşıdığı için alt kenardan hizalama o kutuyu ötekilerden ayırır (R9/2) ve KKEG o listenin **birinci** alanıdır, dördüncüsü değil; Gelir Türleri ızgarasında alt kenardan hizalama **zaten yazılıdır**, sebep paylaşılan `Field` bileşeninin on dört piksellik alt boşluğudur (R5). Üstüne iki vaat daraltıldı: "fark sıfır piksel" bir alanda hata metni varken tutmaz (çözüm satır paylaşımı, R8/2) ve metni kaldırılan düğmelerin sütunu genişlik verilmedikçe zorunlu olarak daralır (R4/2).

---

## Requirements

### A. Firma Kimliği: işlem düğmeleri simge olur

- **R1.** Ayarlar › Firma › Firma Bilgileri › Firma Kimliği listesindeki "Düzenle" ve "Sil" düğmeleri **yalnız simge** gösterir; metin etiketi taşımaz. Simge boyutu **12**'dir (emsal Gelir Türleri; bugün 13 kullanılıyor).
- **R1/2.** Silme düğmesi `danger` varyantına geçer (bugün `ghost`); emsal Gelir Türleri'nin satır içi silme düğmesidir. Bu bilinçli bir görünüm değişikliğidir ve kanıt kaydında yazılır.
- **R2.** Her iki düğmeye `title` **eklenir** (bugün yok): değerleri Gelir Türleri'yle aynı kısa biçimde ("Düzenle", "Sil"). Erişilebilir ad (`aria-label`) bugünkü uzun biçimde **aynen kalır** (`<tarih> kimlik satırını düzenle`). İki alanın işi farklıdır (biri fare ipucusu, biri ekran okuyucu) ve ikisi aynı metne indirilmez; indirilirse bugünkü testler kırılır.
- **R3.** Düğmelerin görevi, onayı ve sonucu değişmez.
- **R4.** Metin kalkınca **öteki üç sütunun başlık ve içerik hizası aynı kalır**.
- **R4/2.** İşlem sütunu kendi genişliğini korur: başlık hücresine iki simge düğmenin genişliği kadar sabit genişlik verilir (90 piksel) ve hücre sağa hizalı kalır. Ölçüm: hücre bugün `whiteSpace: "nowrap"` ve sağa hizalı ama **sütuna genişlik verilmemiş** (başlık hücresi boş), yani otomatik tablo yerleşiminde genişlik içerikten türer ve metin kalkınca sütun zorunlu olarak daralır. Sabit genişlik olmadan "sütun bugünkü genişliğinde kalır" ölçülemez bir vaatti.

### B. Gelir Türleri: Ekle hizası ve düğme aralığı

- **R5.** "Ekle" düğmesi, komşu alanların **giriş kutularının** alt kenarıyla aynı hizada durur. Çözüm düğmeyi `Field`'in alt boşluğunu taklit eden bir sarmalayıcıya almaktır (`marginBottom: 14`). Ölçüm: ızgara **zaten `alignItems: "end"` taşıyor**; sebep paylaşılan `Field` bileşeninin `marginBottom: 14`'üdür, çünkü ızgara kalemin kenar boşluğu kutusunu hizalar ve kutunun görünen alt kenarı satırın alt kenarından on dört piksel yukarıda kalır, boşluğu olmayan `Btn` ise tam alt kenarda durur. `alignItems` değeriyle oynamak hizayı düzeltmez.
- **R6.** **Bu spec'in dokunduğu iki tablodaki** (Gelir Türleri ve Firma Kimliği) satır içi işlem düğmeleri arasında boşluk bulunur; düğmeler birbirine yapışmaz. Ölçüm: iki tabloda da bugün boşluk üreten hiçbir şey yok; Firma Kimliği'nin düğmeleri bu spec'le simgeye döndüğü için aralıksız iki simge metinli hâlinden daha kötü görünür.
- **R7.** Boşluk **6 pikseldir** ve bu **yeni bir karardır**, bugünkü bir değer değil (ölçüm: `.btn` sınıfı kenar boşluğu taşımıyor, Gelir Türleri'nin düzenleme kipinde ayırıcı yalnız bir boşluk karakteri, görüntüleme kipinde hiç ayırıcı yok). Uygulanışı `display: inline-flex` ve `gap: 6` olan bir sarmalayıcıdır; boşluk karakteri ya da sol kenar boşluğu kullanılmaz, çünkü punto değişince kayar.

### C. Değişken yükseklikli etiketler hizayı bozmaz

- **R8.** Ayarlar › Firma › Vergi Ayarları'nın kurum oranları satırında dört alanın **giriş kutularının üst kenarı aynı hizadadır**; etiketlerden biri iki satıra sarsa da kutu aşağı kaymaz.
- **R8/2.** Hizalamanın mekanizması **satır paylaşımıdır** (CSS `subgrid`; uygulamada emsali var, tedarikçi ekstresinin satırı aynı mekanizmayı kullanıyor): ızgara iki satırlı kurulur, her hücre kendi içinde o iki satırı paylaşır, etiketler birinci satırı ve giriş kutuları ikinci satırı doldurur. Alt kenardan hizalama **yetmez**, çünkü her hücrede giriş kutusunun ALTINDA koşullu bir hata metni var (dolduğunda 12 punto artı 4 piksel boşlukla bir satır ekler) ve tek alanda hata varken o alanın kutusu ötekilerden yukarı kayar. Satır paylaşımı etiket sarmasını ve hata metnini birlikte kapatır.
- **R9.** Kâr ve Vergi ekranının "Vergi Hesabı ve Ödeme Planı" bölümündeki dört düzeltme alanı için aynı kural geçerlidir (KKEG etiketi iki satırdır; KKEG o listenin **birinci** alanıdır).
- **R9/2.** Bundan önce KKEG'in öneri satırı ızgaranın **ikinci satırına**, KKEG'in sütununun altına taşınır (test kimliği ve metni aynen; "Öneriyi kullan" düğmesi onunla gider). Ölçüm: ızgaranın hücreleri çıplak alan değil, her biri bir kap ve yalnız KKEG kabı giriş kutusunun altında ikinci bir öğe taşıyor; hücre içerikleri eşit olmadığı sürece hiçbir hizalama değeri dört kutuyu aynı hizaya getirmez.
- **R10.** Kural ekranlara özgü değildir: alanları eşit sütunlu ızgaraya koyan ve giriş kutularının hizalanması beklenen her yerde satırlar paylaşılır (R8/2) ve bu `docs/tasarim-sozlugu.md`'ye yazılır.
- **R11.** Hizalama alanların genişliğini, sırasını ve etiket metinlerini değiştirmez.

### D. Analiz: model adı çubuğun üstüne binmez

- **R12.** Analiz › Model Servis Yoğunluğu satırlarında model adı kendi sütununda kalır; çubuğun üzerine taşmaz.
- **R13.** Sütuna sığmayan uzun ad **kırpılır ve kırpıldığı görünür** (üç nokta); tam ad fareyle üzerine gelince ipucunda okunur.
- **R13/2.** Model adı **kendi öğesine** alınır: kırpma, daralma izni (`minWidth: 0`) ve ipucu orada durur, "n makina" alt satırı onun kardeşi olur ve hücre dikey bir flex kabına döner. Ölçüm: bugün ad ve alt satır **tek öğenin** içinde; kırpma o öğeye verilirse alt satır da kırpma kutusuna girer ve R14 ölçülemez olur.
- **R13/3.** İpucu **kırpılan ad öğesine** verilir, satırın tamamına değil (Anasayfa'nın R17 kararıyla aynı desen).
- **R13/4.** İpucu **her zaman** yazılır, yalnız kırpıldığında değil: koşullu ipucu genişlik ölçmeyi, yani çizim sırasında ölçüm yapmayı gerektirir; kısa adda ipucu zararsızdır.
- **R14.** Satırın altındaki "n makina" bilgisi ve sağdaki oran metni bugünkü yerinde kalır.
- **R15.** Aynı kural kutunun "Tümünü göster" penceresinde de geçerlidir.

### E. Anasayfa: uzun firma adı satırı taşırmaz

- **R16.** Anasayfa › Son Satışlar kutusunda firma adı kutunun genişliğini aşmaz; satır sayfayı yatay kaydırmaz.
- **R16/2.** Aynı düzeltme **Son Servis Talepleri** kutusunun satırına da uygulanır. Ölçüm: o satırın ad öğesi ve saran kabı Son Satışlar'ınkiyle **birebir aynı** (aynı kırpma stilleri, aynı eksik daralma izni); iki blok arasında yapısal fark yok, orada taşma görülmemesinin nedeni verideki adların kısa olması. "Kusur tek bir satırda" iddiası QA turunda düzeltildi.
- **R17.** Sığmayan ad **kırpılır ve kırpıldığı görünür**; adın tamamı fareyle üzerine gelince ipucunda okunur. İpucu **adın kendi öğesine** verilir; satırın bugünkü ipucusu ("Müşteri detayını aç") korunur. Daralma izni (`minWidth: 0`) **ad öğesinin kendisine** yazılır. Ölçüm: adı saran kap, ebeveyni flex kap olmadığı için bir flex kalemi DEĞİL; bir blok kutuya daralma izni vermek onu küçültmez, yani spec'in önce işaret ettiği satıra ekleme yapmak kusuru düzeltmezdi. Daralmayan öğe ad öğesinin kendisi: flex kalemi olarak varsayılan en küçük genişliği içeriği kadar ve kesilmeyen metin tam genişliğini istiyor. Rozetin daralmama işareti (`flexShrink: 0`) olduğu gibi kalır.
- **R18.** Tür rozeti, tarih ve alt satır (model, seri numarası, konum ya da tutar) bugünkü yerinde ve biçiminde kalır; rozet kırpılmaz. **Alt satır bugünkü gibi sarar ve kırpılmaz** (bilinçli karar; kırpma yalnız firma adına uygulanır).
- **R19.** Satırların tıklama davranışı ve gittiği yer değişmez.

### F. Ortak

- **R20.** Hiçbir sayı, hesap, kayıt ya da izin değişmez; yalnız çizim değişir.
- **R21.** Değişen ekranların karanlık temadaki görünümü de kontrol edilir.

### G. Sözlük

- **R22.** `docs/tasarim-sozlugu.md`'ye üç yeni bölüm yazılır: "Satır içi işlem düğmesi (spec 0172)" (simge, 12 punto, `title` ve erişilebilir ad, 6 piksel aralık, silmede `danger`), "Izgarada alan hizalama (spec 0172)" (satır paylaşımı, `Field`'in on dört piksellik alt boşluğu ve etiketsiz hücrenin onu taklit etmesi), "Metin kırpma zinciri (spec 0172)" (kırpan öğenin kendisi flex kalemiyse daralma iznini o taşır). Her bölüm sözlüğün bugünkü biçimindeki **Örnek** atfını (dosya ve satır) taşır.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Düğme tek bileşenden:** satır içi işlem düğmesi `Btn small` ile ve bugünkü varyantlarıyla çizilir; yeni bir düğme bileşeni ya da yerel kopya yazılmaz. Uygulamada ikinci bir satır içi düğme ailesi var (`SoftBtn` ve `DangerBtn`); o aile **müşteri detayının zaman çizelgesine özgü kalır** ve bu spec'in dokunduğu tablolarda kullanılmaz.
- **C2.** **Simge düğmenin erişilebilirliği zorunludur:** metin kaldırılan her düğme `title` **ve** `aria-label` taşır (ikisi birden; tarama). Testler düğmeyi erişilebilir adıyla bulur, metinle değil.
- **C3.** **Hizalama hücrede çözülür, etiketle değil:** etiket metinleri kısaltılmaz, sabit yükseklik verilmez, satır sonu zorlanmaz; çözüm ızgaranın hizalamasıdır (R10).
- **C4.** **Kırpma zinciri kırpan öğeden başlar:** metni kırpan öğe bir flex kalemiyse **daralma iznini kendisi taşır** (`minWidth: 0`), üstündeki her flex kabı da küçülebilir olur. Blok kutuya verilen daralma izni hiçbir şey yapmaz; izni yanlış halkaya yazmak düzeltmeyi uygular ama kusuru bırakır (QA turunda ölçüldü, R17).
- **C4b.** **Taşma kırpmayla çözülür, sütun büyütülerek değil:** Analiz satırının sütun genişliği değişirse çubuk daralır ve kutunun dengesi bozulur; ad sütunu bugünkü genişliğinde kalır (R12, R13).
- **C5.** Sözlükteki üç yeni kural örnekleriyle (dosya:satır) yazılır ve **kendi** örnek doğruluğu denetiminden geçer: atfedilen satırda kuralın anahtar dizgisi (`subgrid`, `minWidth: 0`, `title=`) geçmelidir. Ölçüm: var olan `tests/tasarim-kaynak.test.js` denetimi yalnız sözlüğün altı `tasarim.jsx` bileşen bölümü için koşuyor ve atfedilen satırda **bileşen adının** geçmesini istiyor; üç yeni kural bileşen bölümü olmadığı için o denetime giremez. Yazılı atfın kendisi, hiç denetlenmeyen üç kuralı denetlenmiş sanmaya yol açardı.
- **C6.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C7.** Bu spec hiçbir veri bölümüne, ayara, sunucu kuralına ve izne dokunmaz. Taramanın kapsamı: bu spec'in değiştirdiği dosyalarda veri bölümü adları, `appSettings` alan adları ve izin kimlikleri geçmez ve dokunulan altı ekran dosyasına **yeni bir `src/lib` içe alması eklenmemiştir**.

### KAPSAM DIŞI

- **X0.** Firma adının veride kısaltılması ya da kayda karakter sınırı konması — *neden:* ad doğru ve tam kayıtlıdır; sorun yalnız dar bir kutuda gösterimidir ve kırpma çizimde yapılır.
- **X1.** Uygulamanın öteki ekranlarındaki metinli işlem düğmelerinin toptan simgeye çevrilmesi — *neden:* bu spec Takım Yöneticisi'nin altı bulgusunu kapatır; toplu dönüşüm ayrı ve büyük bir iştir, sözlüğe yazılan kural sonraki ekranları zaten bağlar.
- **X2.** Dar pencerede (1024 piksel altı) ızgaraların tek sütuna inmesi — *neden:* bugünkü davranış korunur, duyarlı yerleşim ayrı iştir.
- **X3.** Analiz'in öteki çubuklu kutularında (parça, kalıp, teknisyen) ad kırpması — *neden:* doğru desen aynı dosyada **zaten yazılı** (teknisyen satırı daralma iznini taşıyor) ve bugün taşma görülmedi; o satır bu işin emsalidir, aynı kusur başka kutuda çıkarsa aynı çözüm uygulanır.
- **X4.** Model adının tam hâlinin satırda iki satıra sarması — *neden:* satır yüksekliği değişir ve kutudaki satır sayısı azalır; kırpma + ipucu seçildi (R13).
- **X5.** Tarih ve ay giriş kutularının biçim tutarlılığı — *neden:* spec 0173.
- **X6.** Gelir Türleri tablosunun sütun düzeni ve "Kayıt" sütununun anlamı — *neden:* bulgu yalnız düğmelerin hizası ve aralığıdır.

---

## Context

**Firma Kimliği düğmeleri metinli, uygulamanın geri kalanı simge.** `SettingsCompany.jsx:81-82`: `<Btn small variant="ghost" …><Icon name="edit" size={13} /> Düzenle</Btn>` ve `<Icon name="trash" size={13} /> Sil`. Aynı işi yapan satır içi düğmeler Gelir Türleri'nde (`GelirTurManager.jsx:94-95`), parça kataloğunda ve stok listelerinde **yalnız simge** (`title="Düzenle"` + `aria-label` + `<Icon size={12} />`). Erişilebilir adlar zaten var (`${gunMetni(s.from)} kimlik satırını sil`), yani metni kaldırmak testleri kırmaz.

**Gelir Türleri'nin giriş satırı üç sütunlu ve hizalaması zaten yazılı (QA turunda düzeltildi):** `GelirTurManager.jsx:58` `gridTemplateColumns: "1fr 220px auto"`, **`alignItems: "end"`**. Hücrenin alt kenarı satırın alt kenarıdır, yani sorun hizalamanın eksikliği değil; sebep `ui.jsx:75`'teki `Field`'in `marginBottom: 14`'ü. Izgara kalemin **kenar boşluğu kutusunu** hizaladığı için giriş kutusunun görünen alt kenarı satırın alt kenarından on dört piksel yukarıda kalıyor, boşluğu olmayan `Btn` (kenar boşluğu taşımayan `.btn` sınıfı) tam alt kenarda duruyor. Düzeltme düğmeyi aynı alt boşluğu taşıyan bir sarmalayıcıya almaktır (R5). Tablodaki iki düğme `<td>` içinde ardışık ve aralarında boşluk yok (`GelirTurManager.jsx:92-96`); **6 piksel yeni bir karardır** (düzenleme kipindeki ayırıcı yalnız bir boşluk karakteri, `:88`; görüntüleme kipinde hiç ayırıcı yok). Aynı yapışıklık Firma Kimliği'nde de var (R6).

**İki ekranda aynı kusur, aynı kök neden.** `SettingsVergi.jsx:81` ve `VergiBlogu.jsx:40` alanları `gridTemplateColumns: "repeat(4, 1fr)"` ile diziyor, hizalama belirtilmiyor (varsayılan `stretch`). Uzun etiket sarınca (Vergi Ayarları'nda **dördüncü** alan "Yurt içi asgari vergi oranı (%)", Kâr ve Vergi'de **birinci** alan "KKEG (kanunen kabul edilmeyen giderler)"; QA turunda düzeltilen sıra iddiası) o hücrenin giriş kutusu bir satır aşağı iner. Bu, etiket uzunluğuna bağlı sessiz bir kusurdur: etiket kısalırsa kendiliğinden düzelir, uzarsa yeniden bozulur. Çözüm hizalamadır, metin değil (C3). **Ama alt kenardan hizalamak yetmez, iki sebeple:** her hücrede giriş kutusunun ALTINDA koşullu bir hata metni var (`SettingsVergi.jsx:85`, `VergiBlogu.jsx:18`) ve tek alanda hata varken o alanın kutusu ötekilerden yukarı kayar; Kâr ve Vergi'nin KKEG hücresi ise ayrıca bir öneri satırı taşıyor (`VergiBlogu.jsx:43-48`, negatif üst boşluklu, içinde bir düğme de olabiliyor). Bu yüzden mekanizma satır paylaşımıdır (R8/2; uygulamadaki emsal `EkstrePenceresi.jsx:234`) ve öneri satırı ızgaranın ikinci satırına taşınır (R9/2).

**Analiz satırı dar bir ad sütunu kullanıyor.** `Analiz.jsx:289`: `gridTemplateColumns: "90px 1fr"`. Model adı (`Analiz.jsx:290`) 90 pikselik hücrede kırpma kuralı olmadan yazılıyor; "AKF3703_DS180" gibi uzun bir ad hücreyi taşırıp sağdaki çubuğun üzerine biniyor. Izgara hücresinin varsayılan en küçük genişliği içeriği kadardır, bu yüzden taşma sessizdir. Bu satırda bugün **hiç ipucu yok**, yani kırpma eklenirken ipucu da eklenir (R13); yoksa kırpılan ad hiçbir yerde tam okunamaz. Ayrıca ad ile "n makina" alt satırı **tek öğenin** içinde, bu yüzden ad kendi öğesine alınır (R13/2). Doğru desen aynı dosyada zaten var: teknisyen satırı (`Analiz.jsx:303`) daralma iznini taşıyor. **Satır fonksiyonu kutu ile "Tümünü göster" penceresinde paylaşılıyor** (`Analiz.jsx:282-285`), yani R15 ayrı bir iş değil, kendiliğinden gelen sonuçtur.

**Anasayfa'da kırpma yazılmış ama etkisiz, ve eksik olan yer QA turunda düzeltildi.** `Dashboard.jsx:448` firma adının `<span>`'ına `overflow: hidden`, `textOverflow: ellipsis` ve `whiteSpace: nowrap` veriyor, yani niyet doğru. Eksik olan daralma izni **o `<span>`'ın kendisinde**: flex kalemi olarak varsayılan en küçük genişliği içeriği kadar ve kesilmeyen metin tam genişliğini istiyor, bu yüzden kırpma hiç devreye girmiyor ve satır kutuyu taşırıp sayfayı yatay kaydırıyor. Adı saran kap (`:443`, `display: flex` ve `gap: 7`) bir **flex kalemi değil**, çünkü ebeveyni (`:439`) flex kap değil; o kaba daralma izni vermek hiçbir şey yapmaz. **Son Servis Talepleri satırı (`:494`, `:496`) birebir aynı kodu taşıyor** (aynı kırpma stilleri, aynı eksik izin); orada taşma görülmemesinin nedeni verideki adların kısa olması, kodun farkı değil. Bu yüzden düzeltme iki satıra birlikte uygulanır (R16/2).

**Karakter sayısıyla kesmek yerine kutuya göre kırpmak öneriliyor (R17).** Sabit bir karakter sınırı pencere genişliğinden habersizdir: geniş ekranda boşu boşuna kısaltır, dar pencerede yine taşar ve sınırın kaç olacağı her kutuda yeniden tartışılır. Kutuya göre kırpma pencere büyüdükçe daha çok harf gösterir, küçüldükçe kendiliğinden kısalır, tam ad ipucunda durmaya devam eder. Bu, aynı spec'in Analiz satırı için önerdiği çözümle aynıdır (R13), yani iki bulgu tek kuralla kapanır. **Takım Yöneticisi 2026-12-07'de bu çözümü onayladı:** sabit karakter sınırı yerine kutuya göre kırpma yazıldı.

**Sözlükte bu üç kural yok.** `docs/tasarim-sozlugu.md` düğme varyantlarını ve form alanlarını anlatıyor, ama (a) satır içi işlem düğmesinin simge olduğu, (b) eşit sütunlu ızgarada giriş kutularının satır paylaşımıyla hizalandığı ve (c) metin kırpmasının yalnız kırpan öğenin kendisi küçülebildiği yerde çalıştığı yazılı değil. Altısı da yazılı kuralın bulunmadığı yerlerde çıktığına göre eksik sözlük, bir kerelik dikkatsizlikten daha iyi açıklıyor. Üç bölümün adı ve içeriği R22'de yazılı, denetimi C5'te.

**Görsel kanıt bilinçli değişecek, ama iki boşluk var (QA turunda ölçüldü).** Beş ekran ve türevleri değişeceği için `docs/evidence/kanit-eslemesi.json` kayıtları `beklenen: "degisti"` artı Takım Yöneticisi onayı taşır; spec `done`'a taşınırken `ayni`ye çevrilir. **Birincisi:** `Dashboard.jsx` sözlüğü içe almadığı için eşlemede kaydı yok ve istenmez; kanıt aracındaki `anasayfa-*` ekranlarının hiçbirinde uzun firma adı yok, bu yüzden uzun adlı yeni bir ekran eklenir, yoksa rapor sıfır fark verir ve düzeltmenin görsel kanıtı olmaz. **İkincisi:** Analiz'in "Model Servis Yoğunluğu" kutusu hiçbir kanıt ekranında çizilmiyor (var olan Analiz ekranları servis listesini boş veriyor ya da parça kırılımına odaklı), bu yüzden uzun model adlı iki ekran eklenir (kutu ve "Tümünü göster" penceresi, R15).

### QA turunda ölçülenler (2026-12-08)

Bütün ölçümler `f306a31d` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `SettingsCompany.jsx:81-82` | İki düğme metinli, yalnız `aria-label` var (`title` yok), aralarında boşluk üreten hiçbir şey yok ✓ ve kısmen yeni |
| B | `SettingsCompany.jsx:79` | İşlem hücresi `whiteSpace: "nowrap"` ve sağa hizalı, **sütuna genişlik verilmemiş** (başlık hücresi boş): metin kalkınca sütun zorunlu daralır (B1) |
| C | `GelirTurManager.jsx:94-95` | Simge emsali doğrulandı: `title` artı `aria-label` artı 12 punto simge, silme `danger` ✓ |
| D | `GelirTurManager.jsx:58` | Izgara **zaten `alignItems: "end"` taşıyor**; spec'in teşhisi yanlıştı (Ö1) |
| E | `ui.jsx:75` | `Field` `marginBottom: 14`; hizasızlığın gerçek sebebi bu (Ö1) |
| F | `.btn` sınıfı | Kenar boşluğu taşımıyor; 6 piksel yeni bir karar (Ö3) |
| G | `GelirTurManager.jsx:88` | Düzenleme kipinde ayırıcı yalnız bir boşluk karakteri, görüntüleme kipinde hiç yok (Ö3) |
| H | `SettingsVergi.jsx:81` | `repeat(4, 1fr)`, hizalama belirtilmemiş ✓ |
| I | `KURUM_ALANLARI` | Dördüncü etiket uzun ("Yurt içi asgari vergi oranı") ✓ |
| J | `VergiBlogu.jsx:40-48` | Hücreler çıplak alan değil; **yalnız KKEG hücresi** kutunun altında ikinci bir öğe taşıyor (B2) |
| K | `MALI_ALANLAR` | KKEG listenin **birinci** alanı, dördüncüsü değil (B2) |
| L | `SettingsVergi.jsx:85`, `VergiBlogu.jsx:18` | İki ızgarada da hata metni giriş kutusunun ALTINDA ve koşullu: alt kenardan hizalamayı kırar (B3) |
| M | `EkstrePenceresi.jsx:234` | Satır paylaşımının (`subgrid`) uygulamada emsali var (B3) |
| N | `Analiz.jsx:289-290` | 90 pikselik sütun, kırpma yok, ipucu yok ✓ ve ad ile alt satır **tek öğede** (B6) |
| O | `Analiz.jsx:303` | Teknisyen satırı daralma iznini taşıyor: doğru desen aynı dosyada (K16) |
| P | `Dashboard.jsx:439`, `:443`, `:448` | `:443` bir **flex kalemi değil** (ebeveyni flex kap değil); eksik izin `:448`'in kendisinde (B4) |
| Q | `Dashboard.jsx:494`, `:496` | Son Servis satırı Son Satışlar'la **birebir aynı**; kusur iki satırda (B5) |
| R | `tasarim-kaynak.test.js:17`, `:102` | Örnek doğruluğu yalnız altı bileşen bölümü için koşuyor ve bileşen adı arıyor: üç yeni kuralı kapsamaz (Ö5) |
| S | `kanit-eslemesi.json` ve kanıt aracı | `Dashboard.jsx` kaydı yok (sözlüğü kullanmıyor); uzun adlı ekran ve yoğunluk kutusu ekranı hiç yok (Ö6, Ö7) |
| T | `vite.config.js` | Electron testleri elle sayılı (bugün on altı dosya); liste güncellenmezse yeni test CI'ın Electron işinde koşmaz (Ö11) |

### QA turunda verilen kararlar (2026-12-08)

**Bloklayıcı**

1. **İşlem sütununa sabit genişlik** (R4, R4/2, AC-7) — *neden:* genişlik verilmedikçe metin kalkınca sütun zorunlu daralır ve kriter ölçülemez.
2. **KKEG önerisi ızgaranın ikinci satırına** (R9, R9/2) — *neden:* hücre içerikleri eşit olmadan hiçbir hizalama dört kutuyu hizaya getirmez.
3. **Hizalama satır paylaşımıyla** (R8, R8/2, R10) — *neden:* hata metni alt kenardan hizalamayı kırar, yani sıfır fark koşulsuz tutmaz.
4. **Daralma izni kırpan öğenin kendisine** (R17, C4) — *neden:* blok kutuya verilen izin hiçbir şey yapmaz, düzeltme uygulanır ama kusur kalır.
5. **Son Servis Talepleri satırı da düzeltilir** (R16/2) — *neden:* iki satır birebir aynı kodu taşıyor, ikinci kopyayı bırakmak sözlüğe yazılan kuralla çelişir.
6. **Model adı kendi öğesine** (R13/2) — *neden:* ad ve alt satır tek öğedeyken kırpma alt satırı da kutuya alır ve R14 ölçülemez olur.

**Önemli**

7. **"Ekle" düğmesi `Field`'in alt boşluğunu taklit eder** (R5) — *neden:* hizalama zaten yazılı, sebep paylaşılan bileşenin boşluğu.
8. **Düğme aralığı iki tabloda birden** (R6) — *neden:* Firma Kimliği'nin düğmeleri bu spec'le simgeye dönüyor, aralıksız iki simge daha kötü görünür.
9. **6 piksel yeni karar, `gap` ile uygulanır** (R7) — *neden:* yanlış emsal iddiası sonraki ekranda "zaten böyleydi" diye kopyalanır.
10. **`title` eklenir, erişilebilir ad aynen kalır** (R2, AC-3, AC-4) — *neden:* iki alanın işi farklı, aynı metne indirmek bugünkü testleri kırar.
11. **Üç kural için kendi örnek denetimi** (C5) — *neden:* var olan denetim bileşen bölümlerine bakıyor, üç kural denetlenmemiş kalırdı.
12. **Anasayfa'ya uzun adlı kanıt ekranı** (Context, Definition of Done) — *neden:* taşmayı gösteren ekran yoksa rapor sıfır fark verir.
13. **Analiz'e yoğunluk kutusu ekranları** (Context, Definition of Done) — *neden:* R15 pencereyi de bağlıyor, kanıtsız kalmamalı.
14. **Hiza ölçümünün yöntemi ve eşiği** (AC-12, AC-13) — *neden:* kesirli yerleşimde tam sıfır kendiliğinden kırılır.
15. **Kırpmanın ölçütü ve koşucusu** (AC-18, AC-24, Definition of Done) — *neden:* üç nokta çizimi yalnız gerçek yazı tipiyle doğrulanır.
16. **Taşma ölçümünün genişlikleri** (AC-23) — *neden:* genişliği yazılmayan ölçüm her çalıştırmada başka şey ölçer.
17. **Tek Electron yerleşim testi, listeye eklenir** (Definition of Done) — *neden:* bulgu başına ayrı dosya on dakikalık sınırı zorlar.
18. **Kıyas kapsamı daraltıldı** (AC-29, AC-41) — *neden:* çizim spec'inde motor altını boş bir onay kutusudur; gerçek risk ekranın metninin kazara değişmesi.

**Küçük**

19. **Bulgu sayısı tutarlı** (Intent, X1) — *neden:* iki yerde farklı sayı yazılıydı.
20. **Etkilenen alanlara üç dosya** (başlık tablosu) — *neden:* `ui.jsx` bütün formları etkiler, `vite.config.js` ve kanıt aracı değişir.
21. **İkinci düğme ailesi kapsam dışı** (C1) — *neden:* `SoftBtn` ve `DangerBtn` zaman çizelgesine özgü, karıştırılırsa görünüm bölünür.
22. **Simge boyutu 12** (R1) — *neden:* iki tablo arasındaki 13 ile 12 farkı sürdürülmemeli.
23. **Silme düğmesi `danger`** (R1/2) — *neden:* emsal Gelir Türleri; bilinçli görünüm değişikliği olarak kayda geçer.
24. **İpucu kırpılan ad öğesine** (R13/3) — *neden:* satıra verilen ipucu adın tamamını göstermez.
25. **İpucu her zaman yazılır** (R13/4) — *neden:* koşullu ipucu çizim sırasında genişlik ölçmeyi gerektirir.
26. **Pencere kendiliğinden geliyor** (Context, R15) — *neden:* satır fonksiyonu paylaşılıyor, ayrı iş sanılmamalı.
27. **Alt satır sarar, kırpılmaz** (R18) — *neden:* yazılmazsa uygulayan kişi onu da kırpar.
28. **Satır ipucusunun ölçütü** (AC-28) — *neden:* fare konumuna bağlı kriter ölçülemez.
29. **Karanlık tema ölçütü** (AC-33) — *neden:* yeni renk yok, kontrast testine bağlanamaz.
30. **Eşleme tablosuna koşucu sütunu** (Definition of Done) — *neden:* kriterlerin bir kısmı Electron'da ölçülüyor.
31. **Sözlük bölümlerinin adları** (R22) — *neden:* başlıksız kural sonraki ekranda bulunamaz.
32. **Taban kanıt raporu** (Definition of Done) — *neden:* uygulamadaki her spec'in emsali.
33. **C7 taramasının kapsamı** (C7) — *neden:* kapsamı yazılmayan tarama boş bir onay kutusudur.
34. **X3'ün gerekçesi düzeltildi** (X3) — *neden:* doğru desen aynı dosyada yazılı, emsal belli olmalı.

### QA turu karar kaydı (2026-12-08)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | İşlem sütununa sabit genişlik | R4, R4/2, AC-7, AC-35 |
| 2 | Bloklayıcı | KKEG önerisi ikinci satıra | R9, R9/2, AC-36 |
| 3 | Bloklayıcı | Hizalama satır paylaşımıyla | R8, R8/2, R10, AC-37 |
| 4 | Bloklayıcı | Daralma izni kırpan öğeye | R17, C4, AC-38 |
| 5 | Bloklayıcı | Son Servis satırı da düzeltilir | R16/2, AC-38 |
| 6 | Bloklayıcı | Model adı kendi öğesine | R13/2, AC-39 |
| 7 | Önemli | Ekle düğmesinin alt boşluğu | R5, AC-8 |
| 8 | Önemli | Aralık iki tabloda | R6, AC-35 |
| 9 | Önemli | 6 piksel yeni karar | R7, AC-10 |
| 10 | Önemli | `title` eklenir | R2, AC-3, AC-4 |
| 11 | Önemli | Kuralların kendi denetimi | C5 |
| 12 | Önemli | Anasayfa kanıt ekranı | Context, Definition of Done |
| 13 | Önemli | Analiz kanıt ekranları | Context, Definition of Done |
| 14 | Önemli | Hiza ölçümünün eşiği | AC-12, AC-13 |
| 15 | Önemli | Kırpmanın ölçütü | AC-18, AC-24 |
| 16 | Önemli | Taşmanın genişlikleri | AC-23 |
| 17 | Önemli | Tek Electron testi | Definition of Done |
| 18 | Önemli | Kıyas kapsamı | AC-29, AC-41 |
| 19 | Küçük | Bulgu sayısı | Intent, X1 |
| 20 | Küçük | Etkilenen alanlar | Başlık tablosu |
| 21 | Küçük | İkinci düğme ailesi | C1 |
| 22 | Küçük | Simge boyutu 12 | R1, AC-40 |
| 23 | Küçük | Silme `danger` | R1/2, AC-40 |
| 24 | Küçük | İpucu ad öğesinde | R13/3, AC-19 |
| 25 | Küçük | İpucu her zaman | R13/4 |
| 26 | Küçük | Pencere kendiliğinden | Context, AC-21 |
| 27 | Küçük | Alt satır sarar | R18 |
| 28 | Küçük | Satır ipucusunun ölçütü | AC-28 |
| 29 | Küçük | Karanlık tema ölçütü | AC-33 |
| 30 | Küçük | Koşucu sütunu | Definition of Done |
| 31 | Küçük | Sözlük bölüm adları | R22, AC-16, AC-32, AC-34 |
| 32 | Küçük | Taban kanıt raporu | Definition of Done |
| 33 | Küçük | Tarama kapsamı | C7, AC-41 |
| 34 | Küçük | X3'ün gerekçesi | X3 |


### Plan turunda verilen kararlar (2026-12-08)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0172-uygulama-plani.md`). Ölçümler `f306a31d` üzerinde.

35. **`Field` isteğe bağlı `style` alır** (R8/2, R9, R10; `ui.jsx`) — prop verilmeyen her form birebir aynıdır; iki ızgarada `display: grid`, `gridTemplateRows: subgrid`, `gridRow: span 3` verilir ve etiket, kutu, hata metni ızgaranın üç satırını paylaşır. *neden:* satır paylaşımı için üç öğenin ızgaranın doğrudan çocuğu olması gerekir, bugün tek kapta; `Field`'i bırakıp elle etiket yazmak 0015'in form birliğini bozar.
36. **AC-29'un kapsamı altı ekran, iki bilinen fark ayıklanarak** (AC-29 yorumu) — Gelir Türleri, Vergi Ayarları, Analiz ve Anasayfa birebir; Firma Kimliği iki düğme metni ("Düzenle", "Sil") ayıklanarak birebir; Kâr ve Vergi öneri bloğu ayrı karşılaştırılıp gerisi birebir. *neden:* metni kaldırılan düğme ve yeri değişen öneri metnin içeriğini bilerek değiştirir; kriterin amacı kazara değişikliği yakalamaktır.
37. **C7 ve AC-41 "yeni eklenmez" olarak ölçülür** (C7, AC-30, AC-41 yorumu) — altı dosyanın `src/lib` içe almaları ile içindeki veri bölümü, ayar alanı ve izin kimliği kümesi spec öncesi altınla (`tests/fixtures/0172-importlar-once.json`) aynıdır. *neden:* `SettingsVergi` bugün `vergiAyarlari`'nı yazıyor, `Dashboard` ve `GelirTurManager` izin okuyor; "geçmez" yazıldığı gibi ilk gün kırılırdı.
38. **AC-7'deki hiza başlık ile içeriğin sol kenarıdır** (R4, AC-7 yorumu) — ilk üç sütunda başlık hücresi ile içerik hücresinin sol kenar farkı yarım pikselden küçüktür, işlem sütunu 90 pikseldir. *neden:* son sütun daralınca tablonun genişliği öteki sütunlara dağılır; mutlak genişlik zorunlu değişir.
39. **Gelir Türleri'nin düzenleme kipindeki "Vazgeç / Kaydet" çifti de 6 piksellik aralığı alır** (R6, R7 yorumu) — aynı sarmalayıcı, metinler kalır (X1). *neden:* aynı tablonun aynı hücresi; boşluk karakterini bırakmak R7 ile çelişir.
40. **Kanıt kaydının onayı bu plan onayıdır** (Definition of Done) — değişen ekranların eşleme kaydı "Takım Yöneticisi · 2026-12-08 · spec 0172 R1–R18" satırını taşır.

### Uygulamada verilen karar (2026-12-08)

41. **Anasayfa'nın iki kartı da daralma izni alır** (R16, R17, C4 yorumu) — Son Satışlar ve Son Servis Talepleri kartları `gridTemplateColumns: "1fr 1fr"` ızgarasının kalemleridir ve `1fr`'in en küçük genişliği içeriği kadardır; ad öğesine daralma izni verildikten sonra da kırpılmayan ad kartı (ve sütunu) genişletiyordu (Electron'da ölçüldü: ana alan yatay kayıyordu, ad kırpılmıyordu). İki karta `minWidth: 0` yazıldı. *neden:* C4'ün "üstündeki her kap küçülebilir olur" kuralı; QA turu zincirin flex halkasını buldu, ızgara halkası uygulamada çıktı.

### Triyajda verilen karar (2026-12-08)

42. **KKEG önerisi KKEG alanının üçüncü öğesindedir** (R9/2, AC-36 yorumu) — öneri ızgaranın ayrı satırında değil, KKEG `Field`'inin kutusunun altındaki tek sarmalayıcıda, hata metniyle birlikte durur (satır paylaşımının üçüncü satırı). AC-36'nın "ızgaranın ikinci satırında, KKEG'in sütununun altında" ifadesi "KKEG kutusunun altında, KKEG sütununda" olarak okunur ve öneri ile KKEG kutusu arasındaki boşluk öteki sütunda hata olsa da aynıdır (6 piksel). *neden:* ızgaranın ayrı satırına konan öneri, öteki sütundaki hata metni ortak üçüncü satırı büyütünce kutusundan 24 piksele uzaklaşıyordu (triyajda Electron'da ölçüldü); hücre içerikleri satır paylaşımıyla zaten eşitlendiği için öneri kendi hücresinde kalabilir.

---

## Acceptance Criteria

**Firma Kimliği**

- **AC-1.** Kimlik satırındaki düzenleme düğmesi metin taşımaz, yalnız simge gösterir.
- **AC-2.** Silme düğmesi metin taşımaz, yalnız simge gösterir.
- **AC-3.** İki düğmeye de `title` ipucusu eklenmiştir (bugün yok).
- **AC-4.** İki düğmenin erişilebilir adı bu spec'ten önceki ile aynıdır ve `title` ile aynı metne indirilmemiştir.
- **AC-5.** Düzenleme düğmesi satırı aynı değerlerle düzenleme kipinde açar.
- **AC-6.** Silme düğmesi bugünkü onay penceresini aynı metinle açar.
- **AC-7.** İşlem sütunu sabit genişliğiyle çizilir ve öteki üç sütunun başlık ile içerik hizası değişmemiştir.

**Gelir Türleri**

- **AC-8.** "Ekle" düğmesinin alt kenarı komşu alanların alt kenarıyla aynı hizadadır.
- **AC-9.** Tablodaki düzenleme ve silme düğmeleri arasında boşluk vardır.
- **AC-10.** Boşluk 6 pikseldir ve bir sarmalayıcının `gap` değerinden gelir (boşluk karakteri ya da kenar boşluğu değil).
- **AC-11.** Düğmelerin işlevi ve erişilebilir adları değişmemiştir.

**Değişken yükseklikli etiketler**

- **AC-12.** Vergi Ayarları'nın kurum satırında dört giriş kutusunun üst kenarı aynı hizadadır: `getBoundingClientRect().top` değerleri arasındaki fark **yarım pikselden küçüktür** (gerçek yerleşimde ölçülür).
- **AC-13.** Kâr ve Vergi'nin düzeltme satırında dört giriş kutusunun üst kenarı aynı hizadadır (aynı yöntem ve eşik).
- **AC-14.** Etiketlerden biri iki satıra sardığında da hiza bozulmaz.
- **AC-15.** Etiket metinleri, alan sırası ve genişlikleri değişmemiştir.
- **AC-16.** Sözlükte ızgara hizalama kuralı yazılıdır ve örneğinin atfettiği satırda kuralın anahtar dizgisi geçer.

**Analiz**

- **AC-17.** Uzun model adı çubuğun çizildiği alana taşmaz.
- **AC-18.** Sütuna sığmayan ad kırpılır ve kırpıldığı görülür: öğenin `scrollWidth` değeri `clientWidth`'i aşar ve `textOverflow` değeri yazılıdır (gerçek yerleşimde ölçülür).
- **AC-19.** Kırpılan adın tamamı ipucunda okunur; ipucu satırın tamamına değil ad öğesine verilmiştir.
- **AC-20.** "n makina" alt satırı ve oran metni bugünkü yerindedir.
- **AC-21.** Aynı davranış "Tümünü göster" penceresinde de geçerlidir (satır fonksiyonu paylaşıldığı için kendiliğinden).
- **AC-22.** Ad sütununun genişliği değişmemiştir.

**Anasayfa**

- **AC-23.** Son Satışlar kutusunda çok uzun firma adı taşma yapmaz; belgenin `scrollWidth` değeri `clientWidth`'i aşmaz. Ölçüm 1280 ve 1024 piksel genişlikte, gerçek yerleşimde yapılır.
- **AC-24.** Sığmayan ad kırpılır ve kırpıldığı görülür (AC-18'in ölçütü ve koşucusu).
- **AC-25.** Kırpılan adın tamamı ipucunda okunur.
- **AC-26.** Tür rozeti kırpılmaz ve bugünkü boyutundadır.
- **AC-27.** Satırın tıklama davranışı ve gittiği yer değişmemiştir.
- **AC-28.** Satırın `title` değeri değişmemiştir ve ad öğesi kendi `title`'ını taşır.

**Koruma**

- **AC-29.** Dokunulan dört ekranın metin içeriği (`textContent`) bu spec'ten önceki ile birebir aynıdır. Motor altın dosyası yazılmaz: bu spec hiçbir hesaba dokunmuyor, gerçek risk ekranın metninin kazara değişmesidir.
- **AC-30.** Kayıt gövdesi, veri bölümleri, ayarlar ve izinler değişmemiştir (tarama).
- **AC-31.** Metni kaldırılan her düğme hem `title` hem `aria-label` taşır (tarama).
- **AC-32.** Sözlükte satır içi işlem düğmesi kuralı yazılıdır ve örneğinin atfettiği satırda kuralın anahtar dizgisi geçer.
- **AC-33.** Değişen ekranların karanlık tema görüntüleri kanıt raporunda alınmıştır (yeni renk eklenmediği için kontrast testine madde girmez).
- **AC-34.** Sözlükte kırpma zinciri kuralı yazılıdır ve örneğinin atfettiği satırda kuralın anahtar dizgisi geçer.

**QA turu kriterleri (2026-12-08)**

- **AC-35.** Firma Kimliği satırındaki iki simge düğme arasında 6 piksel boşluk vardır ve işlem sütunu sabit genişliğiyle çizilir.
- **AC-36.** KKEG önerisi ızgaranın ikinci satırında, KKEG'in sütununun altındadır; metni ve test kimliği değişmemiştir.
- **AC-37.** Alanlardan birinde hata metni varken de dört giriş kutusunun üst kenarı aynı hizadadır.
- **AC-38.** Firma adını kırpan öğenin kendisi küçülebilirdir ve aynı düzeltme Son Servis Talepleri satırında da vardır.
- **AC-39.** Analiz'de model adı kendi öğesindedir; "n makina" alt satırı kırpma kutusunun dışındadır.
- **AC-40.** Satır içi işlem düğmelerinin simge boyutu 12'dir ve silme düğmesi `danger` varyantındadır.
- **AC-41.** Dokunulan altı ekran dosyasına yeni bir motor içe alması eklenmemiştir; veri bölümü adları, ayar alanları ve izin kimlikleri geçmez (tarama).

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** (jsdom ya da Electron) sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Hizalama, kırpma ve taşma kriterleri (AC-12, AC-13, AC-14, AC-17, AC-18, AC-23, AC-24, AC-37, AC-38) gerçek yerleşimde ölçüldü (jsdom yerleşim yapmaz): **tek** Electron dosyası `tests/yerlesim-0172.test.js` ile ve o dosya `vite.config.js`'in Electron listesine eklendi (yoksa CI'ın Electron işinde koşmaz). jsdom tarafı yalnız stil varlığını sabitler (`overflow`, `textOverflow`, `whiteSpace`, daralma izni).
- [ ] Sözlüğe üç kural R22'deki adlarla yazıldı ve **kendi** örnek doğruluğu denetimi (C5) geçti; var olan `tasarim-kaynak` denetimi bu kuralları kapsamıyor.
- [ ] Kıyas (AC-29) dört ekranın metin içeriğiyle, taramalar (AC-41, C7) kaynakla geçti; motor altın dosyası yazılmadı.
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0172-piksel-raporu.json` ve taban raporu `docs/evidence/0172-taban-piksel-raporu.json`); değişen ekranlar `beklenen: "degisti"` artı onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi.
- [ ] Kanıt aracına üç yeni ekran eklendi: uzun firma adlı Anasayfa, uzun model adlı Analiz yoğunluk kutusu ve onun "Tümünü göster" penceresi. `Dashboard.jsx` sözlüğü kullanmadığı için eşleme kaydı istenmez.
- [ ] Karanlık tema kontrastı denetlendi.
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
