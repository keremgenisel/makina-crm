# 0180 — Vergi Ayarlarında silinen boş dilim geri gelmez

| | |
|---|---|
| **Durum** | Tamamlandı (commit `b607d175`; plan `specs/done/0180-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-09 plan turu, Karar 17–23) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-09: 16 bulgu (2 Bloklayıcı / 6 Önemli / 8 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 4 (kayıtlı değerlerin açılışta birebir geldiği, kusurun silmenin kalıcı olmamasından doğduğu, kıyas altınının bir şey koruduğu, benzer desenin taranmadığı) |
| **Etkilenen alanlar** | `src/components/settings/SettingsVergi.jsx` (form kurulumu, boş tarife ipucu), `scripts/evidence/0009-sayfa.jsx` (boş tarife ekranının adım listesi) |
| **Bağımlı spec'ler** | 0177 (dilim silme ve geçici vergi oranı), 0167 (vergi ayarları) |

---

## Intent

Spec 0177 şahıs tarifesine dilim silme düğmesi ekledi. Takım Yöneticisi şunu bildirdi: boş bir dilim silinip kaydedildiğinde, form yeniden açılınca o dilim geri geliyor.

Ölçümde kusurun kaydetmede değil **form açılışında** olduğu görüldü. Kayıt doğru çalışıyor: doğrulayıcı tamamen boş dilimleri zaten eliyor, yani silinen boş satır veriye hiç girmiyor. Ama formu kayıttan kuran fonksiyon, dilimlerin sonuna **her açılışta** bir boş satır ekliyor. Kullanıcı o satırı siliyor, kaydediyor, formu yeniden açıyor ve aynı boş satırı yeniden görüyor; sildiği şeyin geri geldiğini sanıyor.

Boş satır 0177'den önce zararsız bir kolaylıktı: yeni dilim girmek isteyen kullanıcı hazır bir satır buluyordu. 0177 silme düğmesini ekleyince o satır da silinebilir göründü ve kolaylık bir kusura dönüştü. "Dilim Ekle" düğmesi zaten var, yani hazır boş satırın işlevi kalmadı.

**QA turunda iki yan etki ölçüldü (2026-12-09).** Düzeltme kaynakta tek satır ama kanıt tarafında beş ekranı etkiliyor: kanıt verisinin tarifesi dört dilim taşıdığı için düzenleme formu bugün beş satır çiziyor ve 0177'nin "boş tarife" ekranı tarifeyi boşaltmak için "Kaldır"a beş kez basıyor; satır sayısı düşünce beşinci basış karşılık bulmaz ve çekim çıktısında adım uyarısı doğar (R9). İkincisi, boş tarifeyi kullanıcı bugün yalnız bütün dilimleri kendi elleriyle sildikten sonra, yani niçin boş olduğunu bilerek görüyor; bu spec'ten sonra tarifesi kayıtlı olmayan bir tablo açılışta da boş gelecek ve o ekranda ne yazacağı yazılmamıştı (R10).

Dört iddia düzeltildi. Kayıtlı değerler açılışta **birebir** gelmiyor: üst sınırı olmayan dilim kayıtta boş değer, formda boş dizge (AC-3). Bildirilen kusur silmenin kalıcı olmamasından değil, o satırın **hiç doğmamasından** kapanıyor (R4/2). AC-11'in istediği altın dosya hiçbir şeyi korumuyor, çünkü doğrulayıcı boş satırları zaten eliyor ve kaydedilen gövde bu spec'ten etkilenemez (AC-11). "Hazır boş satır" deseni **tarandı** ve `src/components` altında tek örneğinin bu dosya olduğu görüldü (X3).

---

## Requirements

- **R1.** Var olan bir oran tablosu düzenlemeye açıldığında forma **kendiliğinden boş dilim satırı eklenmez**; yalnız kayıtlı dilimler çizilir.
- **R2.** Yeni oran tablosu açılışında bugünkü gibi tek bir boş dilim satırıyla başlanır; boş formu kuran fonksiyon (`bosForm`) değişmez.
- **R3.** Yeni dilim eklemenin yolu "Dilim Ekle" düğmesidir ve davranışı değişmez.
- **R3/2.** Bu spec'ten sonra formda boş dilim satırının **tek kaynağı** o düğmedir; başka hiçbir yol boş satır üretmez. R6 ile X2'nin sessiz eleme kuralı bundan sonra yalnız kullanıcının kendi eklediği satırı kapsar.
- **R4.** Silinen dilim kaydedilip form yeniden açıldığında geri gelmez.
- **R4/2.** Bildirilen kusur, silmenin kalıcı olmasıyla değil, o satırın **hiç doğmamasıyla** kapanır: kullanıcının sildiğini sandığı satır formun kendi eklediği satırdı ve veriye hiç girmemişti. R4 ile AC-5 "Dilim Ekle" ile eklenip silinen satır için okunur; açılışta eklenen satır diye bir şey kalmadığı için onun geri gelmesi de söz konusu değildir.
- **R5.** Kayıtlı dilimlerin sırası, değerleri ve sayısı açılışta birebir korunur.
- **R6.** Doğrulayıcının boş dilimleri eleme kuralı değişmez.
- **R6/2.** 0177'nin sınırsız dilim uyarısı bu işten **etkilenmez**: uyarının ölçütü tamamen boş satırları zaten eliyor, yani açılışta eklenen satır uyarıyı bugün de değiştirmiyor ve boş tarifede uyarı bugün de çıkmıyor. Uyarıya ve ölçütüne dokunulmaz (AC-16).
- **R7.** Tarifesi boş bir tablo düzenlemeye açıldığında dilim satırı çizilmez; kullanıcı "Dilim Ekle" ile başlar.
- **R8.** Geçici vergi oranı, kurum alanları ve temettü stopajı bu işten etkilenmez.

### Kanıt aracı ve boş tarife

- **R9.** Kanıt aracının 0177 ekranlarının adım listesi satır sayısına göre düzeltilir: kanıt verisinin tarifesi dört dilim taşıdığı için "boş tarife" ekranı bugün "Kaldır"a **beş** kez basıyor, bu spec'ten sonra dört satır kalacağı için adım listesi **dörde** iner. Bırakılırsa çekilen görüntü yine boş tarifeyi gösterir ama beşinci basış karşılık bulmaz ve satıra adım uyarısı düşer; proje kuralı yeni bir kanıt adımının çıktıda adım uyarısı bırakmamasıdır.
- **R10.** Şahıs tarifesi boşken başlığın altında engellemeyen tek satırlık bir ipucu durur ("Tarife girilmedi; dilim eklemek için aşağıdaki düğmeyi kullanın." gibi), metni adlı bir sabittir ve tarife doluyken çizilmez. Boş durum kutusu kullanılmaz: o desen liste ve tablo içindir, form bölümünde ağır kaçar.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Kayıt yolu değişmez:** bu spec yalnız formun açılış durumunu düzeltir; doğrulama, kayıt gövdesi ve veri biçimi aynen kalır (AC-11).
- **C2.** Kaydedilmiş tabloların okunuşu değişmez; hiçbir göç yazılmaz.
- **C3.** Yeni veri alanı, yeni izin ve yeni sunucu kuralı yoktur.
- **C4.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C5.** **Yeni test dosyası açılmaz:** bütün kriterler var olan `SettingsVergi` ekran testine eklenir. Kriterlerin hepsi jsdom'da ölçülebilir, gerçek yerleşim ölçümü gerekmez.

### KAPSAM DIŞI

- **X1.** Dilimlerin otomatik sıralanması ya da üst üste binen dilimlerin denetlenmesi — *neden:* 0177'de de kapsam dışıydı; sıra kullanıcının kararı.
- **X2.** Boş dilim satırının kaydedilmeye çalışılması durumunda hata verilmesi — *neden:* bugünkü sessiz eleme davranışı korunuyor (R6); kullanıcı artık o satırı görmediği için sorun doğmuyor.
- **X3.** Öteki ayar formlarında benzer "hazır boş satır" davranışının düzeltilmesi — *neden:* desen QA turunda tarandı ve `src/components` altında **tek örneğinin** bu dosya olduğu görüldü, yani düzeltilecek ikinci bir yer yok; ileride çıkarsa ayrı iş.

---

## Context

**Form açılışı kayıtlı dilimlerin sonuna satır ekliyor.** `SettingsVergi.jsx:13`:

```js
sahis: [...t.sahis.map(d => ({ ustSinir: d.ustSinir ?? "", oran: d.oran ?? "" })), { ustSinir: "", oran: "" }],
```

Son eleman koşulsuz eklenen boş satır; satırın geri kalanı (`kurum`, `temettuStopaji`, 0177'nin `geciciOran` alanı) bu işten etkilenmez. Yeni tablo formu (`bosForm`, satır 12) ise zaten tek bir boş dilimle başlıyor ve bu doğru: hiç satırı olmayan bir formda kullanıcının nereye yazacağı belirsiz olurdu.

**Kayıt tarafı sağlam.** `tabloDogrula` dilimleri süzerken üst sınırı ve oranı birlikte boş olanları atıyor, yani boş satır veriye hiç girmiyor. Kullanıcının sildiği şey zaten kaydedilmemişti; geri gelen de kayıttan okunan bir dilim değil, formun kendi eklediği satır. Bu yüzden düzeltme tek yerde: açılış.

**0177 davranışı görünür kıldı.** Silme düğmesi eklenmeden önce boş satır yalnız bir yazım alanıydı; kullanıcı doldurur ya da boş bırakırdı, boş bırakınca sessizce elenirdi. Silme düğmesi gelince o satır da silinebilir hâle geldi ve kullanıcı onu gerçek bir dilim sandı. Kusur 0177'nin kendisinde değil, eski bir kolaylığın yeni düğmeyle çelişmesinde.

**Boş satırın işlevi kalmadı.** "Dilim Ekle" düğmesi 0167'den beri var ve yeni dilim eklemenin açık yolu o. Açılışta satır eklemek, kullanıcıya hiç istemediği bir dilimi varmış gibi göstermekten başka bir şey yapmıyor.

### QA turunda ölçülenler (2026-12-09)

Bütün ölçümler `cdd4a3fc` üzerinde, yani spec 0177 uygulandıktan sonraki kodda yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Kanıt verisinin tarifesi | **Dört** dilim: düzenleme formu bugün beş satır çiziyor (B1) |
| B | Boş tarife ekranının adım listesi | "Kaldır"a **beş** kez basıyor; satır dörde inince beşinci basış karşılık bulmaz (B1) |
| C | Bulunamayan adımın sonucu | Çekim durmaz, satıra adım uyarısı düşer ve özette sayılır; çekilen hâl yine boş tarifedir (B1) |
| D | Kanıt aracındaki 0177 düzenleme ekranları | Beşi de düzenleme formunu çiziyor; dördü satır sayısıyla, biri yalnız ipucuyla değişir (B1, B2) |
| E | Boş tarifenin bugünkü görünürlüğü | Yalnız kullanıcı bütün dilimleri **kendi sildikten sonra** görülüyor; açılışta hiç boş gelmiyor (B2) |
| F | Sınırsız dilim uyarısının ölçütü | Tamamen boş satırları zaten eliyor: açılışta eklenen satır uyarıyı bugün de etkilemiyor (Ö1) |
| G | Boş tarifede uyarı | Dolu dilim kalmadığı için uyarı bugün de çıkmıyor (Ö1) |
| H | Doğrulayıcının boş satır elemesi | Üst sınırı ve oranı birlikte boş satırı kayıtta atıyor, yani kaydedilen gövde bu spec'ten etkilenemez (Ö2) |
| I | Sınırsız dilimin iki hâli | Kayıtta boş değer, formda boş dizge; kaydedilince yine sınırsız kalıyor (Ö3) |
| J | `CLAUDE.md`'nin 0177 bölümü | `formOf`'u adıyla anıyor ("form kurucuları alanı taşır") (Ö5) |
| K | `SettingsVergi` ekran testi | Var; bu spec'in kriterlerinin hepsi orada jsdom'da ölçülebilir (Ö6) |
| L | "Hazır boş satır" deseni | `src/components` altında tek örneği bu dosya (K3) |
| M | Dilim satırının test kimliği | Satır kendi kimliğini taşıyor; sayım onunla yapılabilir (K5) |
| N | Kayıtlı dilimin oranı | Doğrulayıcıda zorunlu: açılışta iki alanı da boş olan satır ancak eklenen satırdan gelebilir (K6) |
| O | Yeni oran tablosu formu | `bosForm`'dan kuruluyor, bu işten etkilenmiyor: kanıtta sıfır piksel fark beklenir (K8) |
| P | Kanıt eşlemesindeki kayıt | `SettingsVergi.jsx` dokuz 0177 ekranıyla kayıtlı; taban raporu emsali her spec'te var (K7) |
| Q | R2'nin kurucu adı | R2 hangi kurucuyu koruduğunu söylemiyordu; Context onu zaten adıyla anıyor (K2) |

### QA turunda verilen kararlar (2026-12-09)

**Bloklayıcı**

1. **Kanıt adım listesi dörde iner ve beş ekran yenilenir** (R9, Context, Definition of Done) — *neden:* satır sayısı düşünce beşinci basış karşılık bulmaz ve çıktıda adım uyarısı doğar; proje kuralı yeni bir adımın uyarı bırakmamasıdır.
2. **Boş tarifede tek satırlık ipucu durur** (R10, AC-14, AC-15) — *neden:* boş tarife ilk kez açılışta da görülecek ve kullanıcı niçin boş olduğunu bilmeyecek; ne yazacağı yazılmazsa her uygulayan farklı karar verir.

**Önemli**

3. **Sınırsız dilim uyarısının etkilenmediği yazılır** (R6/2, AC-16, Context) — *neden:* uyarı aynı satırları okuyor; ölçüldüğü yazılmazsa uygulayan kişi gereksizce oraya dokunur.
4. **AC-11 altın dosyadan kaynak ve davranış kıyasına iner** (AC-11, Definition of Done) — *neden:* doğrulayıcı boş satırları zaten eliyor, yani altın dosya boş bir onay kutusudur.
5. **Sınırsız dilimin form değeri doğru yazılır** (AC-3) — *neden:* "birebir gelir" harfiyen okunursa yanlış; o dilim kayıtta boş değer, formda boş dizgedir.
6. **Düzeltmenin anlamı netleşir** (R4/2, AC-5) — *neden:* satır silinip kalıcı olmuyor değil, hiç doğmuyor; yanlış çerçeve uygulayanı yanlış yere bakmaya götürür.
7. **`CLAUDE.md`'nin 0177 bölümü güncellenir** (Definition of Done) — *neden:* belgede adıyla anılan bir fonksiyonun davranışı değişiyor; yazılmazsa sonraki okuyan eski hâli doğru sanar.
8. **Testler var olan ekran testine eklenir ve koşucu sütunu yazılır** (C5, Definition of Done) — *neden:* on yedi kriterin hepsi jsdom'da ölçülebilir, yeni dosya ve Electron ölçümü gerekmez.

**Küçük**

9. **Kod alıntısı 0177 sonrası hâle indirildi** (Context) — *neden:* alıntı geçici oran alanını taşımıyordu, bayat kalıyordu.
10. **R2 kurucuyu adıyla anar** (R2) — *neden:* R2 hangi kurucuyu koruduğunu söylemiyordu; Context onu zaten adıyla anıyor.
11. **X3 taramayla güçlendirildi** (X3) — *neden:* gerekçe taranmadığını ima ediyordu; desenin tek örneği bu dosya.
12. **Boş satırın tek kaynağı düğmedir** (R3/2) — *neden:* R6 ile X2'nin sessiz eleme kuralının bundan sonra neyi kapsadığı yazılı olmalı.
13. **AC-1'in ölçüsü yazıldı** (AC-1) — *neden:* sayımın neye göre yapılacağı belirsizdi; satırın kendi test kimliği var.
14. **AC-2 farklı bir şeyi ölçer** (AC-2) — *neden:* AC-1 ile aynı şeyi ölçüyordu.
15. **Taban kanıt raporu eklenir** (Definition of Done) — *neden:* uygulamadaki her spec'in emsali; değişen görüntüler kapanışta bugünkü kodla doğrulanır.
16. **Yeni tablo formu sıfır piksel fark verir** (AC-17, Definition of Done) — *neden:* R2'nin kanıtı o ekrandır ve bugün hiçbir yerde gösterilmiyor.

### Plan turunda verilen kararlar (2026-12-09)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0180-uygulama-plani.md`). Ölçümler `cdd4a3fc` üzerinde.

17. **İpucunun metni** (R10) — `BOS_TARIFE_IPUCU` = "Şahıs tarifesi girilmedi; dilim eklemek için "Dilim Ekle" düğmesini kullanın.", sabit `SettingsVergi.jsx`'te (`VERGI_AYAR_IPUCU` emsali). *neden:* "aşağıdaki düğme" ekran okuyucuda yer bildirmez, düğmenin adı her durumda doğru kalır.
18. **Test dosyası `tests/ui/vergi-ayarlari-0177.test.jsx`** (C5) — satır kaldırma ve sayısı orada sınanıyor, güncellenecek beklentiler de orada; `ui/kar-vergi-0167` yeni tablo formundan başladığı için etkilenmez.
19. **0172'nin metin kıyası** — altın yenilenmez; düzenleme formundaki boş satırın iki etiketi `tests/fixtures/0180-ayikla.js` ile ayıklanır (0177 deseni).
20. **Electron ölçümleri** (`yerlesim-0172.cjs`'teki 0177 bloğu) bütün satırları ölçtüğü için değişmez; Electron takımı koşturulur.
21. **AC-11'in "aç, dokunma, kaydet" testi** üç dilimli, sınırsız dilimli ve geçici oranlı tabloyla; 0177'nin spec öncesi altınlı kıyası ikinci bağımsız kanıttır.
22. **İpucu ve uyarı birlikte görünmez** — boş tarifede sınırsız dilim uyarısı çıkmadığı için (R6/2); AC-16 testinde birlikte sınanır.
23. **Kanıt** — 0177'nin beş düzenleme ekranı değişir (dördü satır sayısıyla, boş tarife yalnız ipucuyla); `ayarlar-vergi-form` 0 piksel (AC-17); form açmayan Vergi Ayarları ekranları 0 piksel; yeni ekran eklenmez.

### QA turu karar kaydı (2026-12-09)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Kanıt adım listesi ve beş ekran | R9, Context, Definition of Done |
| 2 | Bloklayıcı | Boş tarife ipucu | R10, AC-14, AC-15 |
| 3 | Önemli | Uyarı etkilenmez | R6/2, AC-16, Context |
| 4 | Önemli | AC-11 kaynak ve davranış kıyası | AC-11, Definition of Done |
| 5 | Önemli | Sınırsız dilimin form değeri | AC-3 |
| 6 | Önemli | Düzeltmenin anlamı | R4/2, AC-5 |
| 7 | Önemli | `CLAUDE.md` maddesi | Definition of Done |
| 8 | Önemli | Test yeri ve koşucu sütunu | C5, Definition of Done |
| 9 | Küçük | Kod alıntısı güncellendi | Context |
| 10 | Küçük | R2 kurucuyu adıyla anar | R2 |
| 11 | Küçük | X3 taramayla güçlendirildi | X3 |
| 12 | Küçük | Boş satırın tek kaynağı | R3/2 |
| 13 | Küçük | AC-1'in ölçüsü | AC-1 |
| 14 | Küçük | AC-2 ayrıştı | AC-2 |
| 15 | Küçük | Taban kanıt raporu | Definition of Done |
| 16 | Küçük | Yeni tablo formu sıfır piksel | AC-17, Definition of Done |

---

## Acceptance Criteria

- **AC-1.** Var olan bir tablo düzenlemeye açıldığında çizilen dilim satırı sayısı kayıttaki dilim sayısına eşittir; sayım dilim satırının kendi test kimliğiyle yapılır.
- **AC-2.** Açılışta çizilen satırların hiçbirinin iki alanı da boş değildir (kayıtlı dilimin oranı zorunlu olduğu için böyle bir satır ancak eklenen satırdan gelebilir).
- **AC-3.** Kayıtlı dilimlerin üst sınır ve oran değerleri açılışta aynen gelir; üst sınırı olmayan dilim boş görünür ve dokunulmadan kaydedilince yine sınırsız kalır.
- **AC-4.** Kayıtlı dilimlerin sırası korunur.
- **AC-5.** "Dilim Ekle" ile eklenen boş satır silinip kaydedildikten sonra form yeniden açıldığında o satır yoktur.
- **AC-6.** Dolu bir dilim silinip kaydedildikten sonra form yeniden açıldığında o dilim yoktur.
- **AC-7.** "Dilim Ekle" düğmesi boş satır ekler ve davranışı değişmemiştir.
- **AC-8.** Yeni oran tablosu formu tek boş dilimle açılır.
- **AC-9.** Tarifesi boş bir tablo düzenlemeye açıldığında dilim satırı çizilmez.
- **AC-10.** Doğrulayıcı tamamen boş dilimleri bugünkü gibi eler.
- **AC-11.** Doğrulayıcı dosyası değişmemiştir (tarama) ve bir tabloyu açıp hiçbir alana dokunmadan kaydetmek açılış kaydıyla birebir aynı gövdeyi yazar (ekran testi).
- **AC-12.** Geçici vergi oranı, kurum alanları ve temettü stopajı açılışta bugünkü gibi dolar.
- **AC-13.** Yeni alan, yeni izin ve yeni sunucu kuralı eklenmemiştir (tarama).

**QA turu kriterleri (2026-12-09)**

- **AC-14.** Tarifesi boş bir tablo düzenlemeye açıldığında dilim satırı çizilmez ve başlığın altında ipucu görünür.
- **AC-15.** Tarifesi dolu bir tablo açıldığında ipucu çizilmez; son dilim de "Kaldır" ile kaldırılınca ipucu görünür.
- **AC-16.** Sınırsız dilim uyarısı spec öncesiyle aynı hâllerde çıkar: üst sınırı boş dilim kalmayan dolu tarifede çıkar, boş tarifede çıkmaz.
- **AC-17.** Yeni oran tablosu formu görsel kanıtta sıfır piksel fark verir (R2'nin kanıtı).

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Yeni test dosyası açılmadı; kriterler var olan `SettingsVergi` ekran testine eklendi (C5).
- [ ] AC-11 altın dosyayla değil kaynak taraması ve "aç, dokunma, kaydet" ekran testiyle gösterildi (kaydedilen gövde bu spec'ten etkilenemez).
- [ ] Kullanıcıya görünen tüm metinler Türkçe; boş tarife ipucusu adlı bir sabitten geliyor.
- [ ] `CLAUDE.md`'nin 0177 bölümü güncellendi: `formOf` artık boş satır eklemiyor, yeni tablo formu tek boş satırla başlıyor ve boş tarife ipucu gösteriyor.
- [ ] Kanıt aracının "boş tarife" ekranının adım listesi dörde indirildi ve çekim çıktısında adım uyarısı yok.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0180-piksel-raporu.json`) ve kapanışta taban raporu (`docs/evidence/0180-taban-piksel-raporu.json`) bugünkü kodla üretildi; 0177'nin beş düzenleme ekranı `beklenen: "degisti"` + onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi; yeni oran tablosu formu sıfır piksel fark verdi (AC-17).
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
