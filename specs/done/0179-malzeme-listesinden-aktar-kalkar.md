# 0179 — Malzeme Listesinden Aktar kalkar

| | |
|---|---|
| **Durum** | Tamamlandı (commit `96c03d95`; plan `specs/done/0179-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-10 plan turu, Karar 16–21; uygulama turu 22–24) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-10: 15 bulgu (3 Bloklayıcı / 6 Önemli / 6 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 4 (kanıt etkisinin tek ekran olduğu, aracın kanıt aracında tek ekranı olduğu, kilit tarafında tek liste bulunduğu, kıyas altınının bir şey koruduğu) |
| **Etkilenen alanlar** | `src/components/settings/SettingsMalzemeAktar.jsx` ve `src/lib/malzemeListesiAktarma.js` (silinir), `src/components/Settings.jsx` (panel kaydı, menü girişi, içe alma, kilit dağıtması), `src/lib/kilitAlanlari.js` (iki liste), `scripts/evidence/0009-sayfa.jsx` (beş ekran, yardımcı bileşen, türetilmiş fikstür, iki içe alma), `docs/evidence/kanit-eslemesi.json` (bir anahtar silinir, dört anahtarda on altı kayıt güncellenir), `tests/fixtures/0139-kaynak.js`, 0139'un üç test dosyası, üç başka spec'in testi, `scripts/olc/0139-kaynak-kiyas.mjs`, `CLAUDE.md`, `specs/README.md` |
| **Bağımlı spec'ler** | 0139 (B parçası: malzeme listesinden parça içe aktarma), 0132 (malzeme kataloğu), 0087 (parça kiti) |

---

## Intent

Spec 0139 iki iş yapmıştı: kilogram fire bantları (A) ve MALZEME LİSTESİ çalışma kitabından parça ile model kiti üreten bir içe aktarma aracı (B). B parçası kataloğu ilk kez doldurmak için yazıldı, işini gördü ve Takım Yöneticisi'ne göre artık gerekli değil.

Araç küçük değil: iki dosyada 33 KB kaynak, yanında 5,9 KB sentetik çalışma kitabı fikstürü ve 3 KB ölçüm betiği (dört dosyada yaklaşık 38 KB), kendi kilit alanı, üç test dosyası ve kanıt kaydı. Kullanılmadığı hâlde durması bedava da değil. Her yeni spec onun taramalarını, fikstürlerini ve kanıt ekranını yanında taşıyor; parça kaydının biçimi her değiştiğinde (0157'nin döviz maliyeti, 0158'in bilgi alanları, 0163'ün kit çözücüsü) bu aracın da güncellenmesi gerekiyor. Kaldırmak bakım yükünü kalıcı olarak düşürür.

Bir sınır baştan açık olmalı: **araç kalkar, ürettiği veri kalır.** Katalogdaki parçalar, model kitleri ve malzeme bağları olduğu gibi durur; bu iş hiçbir kaydı silmez.

**QA turunda işin ağırlık merkezi kaynakta değil, kanıtta çıktı (2026-12-10).** Ayarlar'ın sol menüsü akordeon, yani Veri Yönetimi girişleri yalnız o gruptaki bir panel açıkken çiziliyor; kanıt aracında o grubu açan **on altı ekran kaydı dört ayrı anahtarda** duruyor ve hepsi sıfır piksel bekliyor. Menüden bir satır kalkınca bu kayıtların hepsi kırılır (R13). Aracın kendi ekranı da bir değil **beş**, kaydı iki anahtarda ve kanıt sayfasında bir yardımcı bileşenle bir türetilmiş fikstür taşıyor (R4, R4/2). Kilit tarafında da tek liste yok: iki liste var ve ikisi de çift yönlü denetimli (R3, R3/2).

Dört iddia düzeltildi. Kanıt etkisi tek ekran değil (R13), aracın kanıt aracındaki ekranı tek değil (R4/2), kilit kaydı tek listede değil (R3/2) ve AC-11 ile AC-13'ün istediği altın dosya hiçbir şeyi korumuyor, çünkü silinen iki dosya hiçbir yazma yolunda değil ve kalan hiçbir kaynak dosyası onları içe almıyor (AC-11).

---

## Requirements

### A. Araç kalkar

- **R1.** Ayarlar › Veri Yönetimi › "Malzeme Listesinden Aktar" paneli kaldırılır; menüde girişi kalmaz.
- **R1/2.** Menü etiketi ve kart başlığı silinecek motorun içinden geliyor (`MALZEME_AKTAR_PANEL_ADI`), yani menü girişi, panel dalı ve o içe alma **tek değişiklikte birlikte** kalkar. Ölçüm: ara durum derlenmez; dosya silinip içe alma kalırsa uygulama açılmaz.
- **R2.** Panelin bileşeni ve karar motoru (`SettingsMalzemeAktar.jsx`, `malzemeListesiAktarma.js`) silinir.
- **R3.** Panelin kilit kaydı **iki listeden** çıkar: panel adı (`AYAR_KILITLI.malzemeaktar`) ve panel dosyalarının yolu (`AYAR_PANEL_DOSYALARI`).
- **R3/2.** İki listenin denetimi çift yönlüdür: dosya yollarının her biri için dosyanın var olması isteniyor (dosya silinip yol kalırsa kırılır) ve panel adlarının her anahtarının Ayarlar'da menü kimliği olarak geçmesi isteniyor (menü girişi silinip anahtar kalırsa kırılır). Bu yüzden iki liste de aynı değişiklikte güncellenir.
- **R4.** Kanıt aracındaki **beş** ekranı (`veri-0139-aktar-bos`, `-onizleme`, `-on-kosul`, `-hata`, `-sonuc`), onları çizen yardımcı bileşeni, türetilmiş fikstür sabitini ve iki içe alma satırını (bileşen ve çalışma kitabı fikstürü) kaldırılır.
- **R4/2.** Kanıt kaydı **iki anahtarda** duruyor: aracın kendi anahtarı bütünüyle silinir, `Settings.jsx` anahtarındaki `veri-0139-aktar-bos` kaydı da çıkar. Ölçüm: kanıt eşlemesi denetimi `tasarim`'i içe alan dosyalarla eşleme anahtarlarını tam küme eşitliğiyle karşılaştırıyor ve panel `tasarim`'i içe alıyor, yani silinen dosyanın anahtarı kalırsa test kırılır.
- **R5.** Aracın kendi üç test dosyası silinir.
- **R5/2.** Sentetik çalışma kitabı fikstürü (`tests/fixtures/0139-kaynak.js`) de silinir; 0139'un öteki iki fikstürü (`0139-veri.js`, `0139-ayikla.js`) A parçasına aittir ve **kalır**. Ölçüm: ad benzerliği yüzünden üçünü birden silmek A parçasının kıyas testlerini götürür.
- **R5/3.** Başka spec'lerin testlerindeki üç atıf farklı türdedir ve her biri kendi düzeltmesini alır: kiti yazan dosyaların **tam listesinden** bir girdi çıkar, motorun içeriğine bakan **iki iddia silinir** (dosya yokken okuma hata verir), `Ø` sayım sözlüğünden **bir anahtar** çıkar; üçünün gerekçe yorumları da güncellenir. Ölçüm: iddialar silinen dosyayı doğrudan okuyor, yani başka bir dosyaya yöneltilemez, konusu ortadan kalkıyor.
- **R6.** Ölçüm betiği (`scripts/olc/0139-kaynak-kiyas.mjs`) silinir.

### B. Veri korunur

- **R7.** Daha önce bu araçla üretilmiş parçalar, model kitleri, malzeme kalemleri ve bağlar **silinmez ve değiştirilmez**.
- **R8.** Kaldırma hiçbir veri bölümüne, sütuna ve ayara dokunmaz; göç yazılmaz.
- **R9.** Parça kataloğu, model kartı ve malzeme kataloğu ekranları bugünkü gibi çalışır.

### C. Kalanlar

- **R10.** Spec 0139'un **A parçası** (malzemenin kilogram fire bantları, `fireBantlari`) aynen kalır.
- **R11.** Parçanın elle eklenmesi, Excel ile içe ve dışa aktarılması (`parcaAktarma`) etkilenmez.
- **R12.** Model kartından kit düzenleme ve parça kartından model ile adet satırı (0087) etkilenmez.

### D. Kanıt ve derleme

- **R13.** Veri Yönetimi grubunu açan kanıt ekranlarının kayıtları güncellenir. Ölçüm: dört yedekleme, altı çöp kutusu ve iki dışa aktarma ekranı, dört anahtarda toplam **on altı kayıt** (`Settings.jsx`, `SettingsBackup.jsx`, `SettingsTrash.jsx`, `SettingsExport.jsx`), hepsi bugün sıfır piksel bekliyor. Menüden bir satır kalktığı için hepsi `beklenen: "degisti"` artı onay satırıyla kaydedilir, kapanışta `ayni`ye çevrilir. Veri Yönetimi grubunu açmayan ekranlar sıfır piksel fark verir.
- **R14.** Panel dalı kalkınca ortaya çıkan kullanılmayan bağ temizlenir: Ayarlar'ın kilit listesi dağıtması `kilitliIse` olmadan yazılır. Ölçüm: o bağ **yalnız** silinecek dala geçiyor, kardeşi (`baskasiKilitli`) iki panele gidiyor; temizlenmezse lint hatası doğar ve "hata sayısı sıfır" koşulu tutmaz. Ayarlar'ın prop imzası değişmez: dala geçen öteki dokuz prop'un başka tüketicileri var.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Veri silinmez:** bu spec yalnız kod ve ekran kaldırır. Hiçbir parça, kit, malzeme ya da bağ kaydı silinmez, hiçbir alan temizlenmez (tarama ve kıyas testi).
- **C2.** **Paylaşılan hiçbir şey kaldırılmaz:** silinen iki dosyanın **kullandığı** yedi ad yerinde kalır (`trLower`, `kitleriGuncelle`, `partiAdediCevir`, `parcaMaliyetKurus`, `setKatalogu`, `PARTI_BUYUKLUGU_HATASI`, `malzemeKatalogu`); hiçbiri bu araca özgü değildir ve hiçbiri yetim kalmaz. Ölçüm: parti büyüklüğü hatası `urunAgaci`'nın kendi içinde üretiliyor ve model kartı `partiAdediCevir`'i çağırıyor (0134'ün "Parti başına gir" alanı), aktarma motoru onu yalnız yeniden adlandırarak dışa veriyordu. Kaldırma yalnız bu araca özgü kodu kapsar (tarama).
- **C3.** **0139'un A parçası ayrıdır:** kilogram fire bantları, doğrulayıcısı, sipariş motorundaki etkisi ve testleri korunur.
- **C4.** Kaldırma sonrası `npm test` yeşil olmalı; başka spec'lerin testlerinde kalan atıflar güncellenir, susturulmaz.
- **C5.** Kullanıcıya görünen bütün metinler Türkçedir.

### KAPSAM DIŞI

- **X1.** Geçmişte bu araçla aktarılmış parçaların gözden geçirilmesi ya da temizlenmesi — *neden:* veri doğru ve kullanımda; kaldırılan yalnız onu üreten araç.
- **X2.** Yerine başka bir toplu içe aktarma aracı yazılması — *neden:* Takım Yöneticisi ihtiyacın bittiğini söyledi; Excel ile parça içe aktarma (`parcaAktarma`) zaten duruyor.
- **X3.** Veri Yönetimi menüsünün yeniden düzenlenmesi — *neden:* yalnız bir giriş kalkıyor, ötekilerin sırası değişmiyor.
- **X4.** `malzemeler` bölümünün ya da malzeme kataloğunun kaldırılması — *neden:* katalog kullanımda; kalkan yalnız ondan parça üreten araç.
- **X5.** 0139'un spec dosyasının `specs/done/`'dan çıkarılması — *neden:* tamamlanmış spec tarihsel kayıttır; bu spec onun B parçasının geri alındığını yazar.

---

## Context

**Araç 0139 ile geldi ve kataloğu ilk kez doldurdu.** `SettingsMalzemeAktar.jsx` (8,8 KB) MALZEME LİSTESİ çalışma kitabının dört sayfasını okuyup önizleme gösteriyor, onaylanınca `malzemeListesiAktarma.js` (25 KB) içindeki saf motorla parça kayıtları ve model kitleri üretiyor. Motor ad çakışması çözümü, önek eşlemesi, kit adedi çevrimi ve sayfa haritası gibi epey kural taşıyor; hepsi o çalışma kitabının biçimine özgü.

**Bağlı yerlerin ölçümü (QA turunda tamamlandı):**

| Yer | Ne var |
|---|---|
| `src/components/Settings.jsx` | Panel dalı, menü girişi (Veri Yönetimi'nin **yedinci ve son** öğesi), motordan gelen panel adının içe alması, `kilitliIse` dağıtması |
| `src/lib/kilitAlanlari.js` | İki liste: `AYAR_KILITLI.malzemeaktar` ve `AYAR_PANEL_DOSYALARI`'ndaki dosya yolu |
| `tests/malzeme-aktarma-0139.test.js` | Motorun kendi testleri |
| `tests/ui/malzeme-aktarma-0139.test.jsx` | Panelin testleri |
| `tests/ui/malzeme-aktarma-0139-app.test.jsx` | Gerçek App gövde testi |
| `tests/fixtures/0139-kaynak.js` | Sentetik çalışma kitabı fikstürü (5,9 KB); üç tüketicisi var |
| `tests/urun-agaci-0087.test.js` | Kiti yazan dosyaların tam listesinde bir girdi **ve** motorun içeriğine bakan iki iddia |
| `tests/siparis-0142.test.js` | `Ø` sayım sözlüğünde bir anahtar (değer 3) |
| `tests/kit-yetim-0163.test.js` | Motoru okuyup uygulanan bir olumsuz iddia (dosya yokken okuma hata verir) |
| `scripts/evidence/0009-sayfa.jsx` | Beş ekran, yardımcı bileşen, türetilmiş fikstür sabiti, iki içe alma |
| `scripts/olc/0139-kaynak-kiyas.mjs` | Gerçek dosyayla ölçüm betiği (3 KB; yerel, CI'da koşmaz) |
| `docs/evidence/kanit-eslemesi.json` | Aracın anahtarı (beş kayıt) ve `Settings.jsx` anahtarında bir kayıt daha |
| `docs/evidence/kanit-eslemesi.json` | Veri Yönetimi grubunu açan on altı kayıt dört anahtarda (R13) |
| `CLAUDE.md`, `specs/README.md` | 0139 bölümü ve spec tablosu |

**Bakım yükü ölçülebilir.** Araç parça kaydının biçimine bağlı: 0157 parçaya döviz maliyeti alanları ekledi, 0158 üç bilgi alanı ekledi, 0163 kit satırlarının çözümünü değiştirdi. Bunların her biri aktarma motorunun ürettiği kaydın hâlâ geçerli olup olmadığını sormayı gerektiriyor. Kullanılmayan bir yol için bu soruyu her seferinde sormak, kaldırmanın gerekçesi.

**Veri kalır, bu ayrımın altı çizilmeli.** Araç bir üretim aracıydı, bir saklama yeri değil. Ürettiği parçalar katalogda kendi kayıtları olarak duruyor ve malzeme kalemleri, kit satırları, model işaretleri bugünkü kurallarla yönetiliyor. Aracı kaldırmak bu kayıtların hiçbirine dokunmaz. **Bunun kanıtı altın dosya değil tarama:** ölçümde silinen iki dosyanın hiçbir yazma yolunda olmadığı ve kalan hiçbir kaynak dosyasının onları içe almadığı görüldü (tek içe alma Ayarlar'da ve o da kalkıyor), yani parça kaydı bu işten etkilenemez; parça kaydının biçimini zaten sabitleyen var olan kıyaslar (0132, 0135, 0157, 0158, 0163) dokunulmadan yeşil kalır (AC-11, AC-12, AC-13).

**Sol menü akordeon olduğu için kanıt etkisi ölçülebilir.** Veri Yönetimi girişleri yalnız o gruptaki bir panel açıkken çiziliyor, yani her Ayarlar ekranı değil, o grubu açan ekranlar etkileniyor: dört yedekleme, altı çöp kutusu ve iki dışa aktarma ekranı. Aracın beş ekranı ise bütünüyle kalkıyor. Menü girişinin grubun son öğesi olması öteki altı girişin sırasını koruyor (X3, AC-21).

**0139'un yarısı kalıyor.** O spec'in A parçası malzemenin kilogram fire bantlarıydı (`malzemeler.fireBantlari`, `ekFireKg`, sipariş motorundaki etkisi) ve kullanımda. Bu spec yalnız B parçasını geri alıyor; `specs/done/0139-...` dosyası tarihsel kayıt olarak yerinde kalır, CLAUDE.md'nin ilgili bölümü B parçasının kalktığını yazar.

### QA turunda ölçülenler (2026-12-10)

Bütün ölçümler `75caeef8` üzerinde, yani spec 0176 ve 0180 uygulandıktan sonraki kodda yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Ayarlar'ın sol menüsü | Akordeon: aynı anda tek grup açık, Veri Yönetimi girişleri yalnız o grup açıkken çizilir (B1) |
| B | Veri Yönetimi grubunu açan kanıt ekranları | Dört yedekleme, altı çöp kutusu, iki dışa aktarma; dört anahtarda on altı kayıt, hepsi sıfır piksel bekliyor (B1) |
| C | Aracın kanıt ekranları | Beş: `veri-0139-aktar-bos`, `-onizleme`, `-on-kosul`, `-hata`, `-sonuc` (B2) |
| D | Kanıt sayfasındaki yapı | Beş ekranın yanında bir yardımcı bileşen, bir türetilmiş fikstür sabiti ve iki içe alma satırı (B2) |
| E | Aracın kanıt kaydı | Kendi anahtarında beş kayıt **ve** `Settings.jsx` anahtarında bir kayıt daha (B2) |
| F | Kanıt eşlemesi denetimi | `tasarim`'i içe alan dosyalarla eşleme anahtarları tam küme eşitliği; panel `tasarim`'i içe alıyor (B2) |
| G | Kilit kayıtları | İki liste: panel adı ve panel dosyası yolu; denetim iki yönlü (B3) |
| H | Fikstür | `tests/fixtures/0139-kaynak.js`, 5,9 KB, üç tüketici; 0139'un öteki iki fikstürü A parçasına ait (Ö1) |
| I | Üç testteki atıf | Biri tam liste girdisi, ikisi silinen dosyayı okuyan iddia, biri sayım sözlüğü anahtarı (Ö2) |
| J | Silinen dosyaların yazma yolu | Yok; kalan hiçbir kaynak dosyası onları içe almıyor (Ö3) |
| K | Menü etiketi | Motorun içindeki sabitten geliyor ve kart başlığında da kullanılıyor (Ö4) |
| L | `kilitliIse` dağıtması | Yalnız silinecek dala geçiyor; kardeşi iki panele gidiyor (Ö5) |
| M | Dala geçen öteki dokuz prop | Hepsinin başka tüketicisi var, Ayarlar'ın imzası değişmiyor (Ö5) |
| N | Motorun kullandığı paylaşılan adlar | Yedi ad, hiçbiri yetim kalmıyor; parti hatası `urunAgaci`'nın kendi içinde üretiliyor (Ö6) |
| O | Dosya boyutları | Panel 8787 bayt, motor 25219 bayt, fikstür 5,9 KB, ölçüm betiği 3 KB (K2) |
| P | Menü girişinin yeri | Veri Yönetimi grubunun yedinci ve son öğesi (K3) |
| Q | Aracın adları | Kaynakta üç ad artı Türkçe etiket (K6) |

### QA turunda verilen kararlar (2026-12-10)

**Bloklayıcı**

1. **Veri Yönetimi grubunu açan on altı kanıt kaydı güncellenir** (R13, Context, Definition of Done) — *neden:* menüden bir satır kalkıyor ve bu kayıtlar sıfır piksel bekliyor; atlanırsa kanıt denetimi kırılır ve hangi farkın bilinçli olduğu kayıtta yazılı olmaz.
2. **Kanıt aracında beş ekran, iki kayıt anahtarı** (R4, R4/2, AC-6, AC-7) — *neden:* spec tek ekran ima ediyordu; silinen dosyanın anahtarı kalırsa tam küme eşitliği denetimi kırılır.
3. **Kilit kaydı iki listeden çıkar** (R3, R3/2, AC-5) — *neden:* denetim iki yönlü; yalnız birini güncellemek testi kırar.

**Önemli**

4. **Fikstür adıyla silinir, öteki iki fikstür kalır** (R5, R5/2, AC-9) — *neden:* ad benzerliği yüzünden üçünü birden silmek 0139'un A parçasının kıyaslarını götürür.
5. **Üç atfın her biri kendi düzeltmesini alır** (R5/3, AC-10) — *neden:* iki iddia silinen dosyayı doğrudan okuyor, başka bir dosyaya yöneltilemez.
6. **AC-11, AC-12 ve AC-13 altın dosyadan taramaya iner** (AC-11, AC-12, AC-13, Definition of Done) — *neden:* silinen iki dosya hiçbir yazma yolunda değil, yani altın dosya boş bir onay kutusudur; var olan beş parça kıyası aynı güvenceyi bedelsiz veriyor.
7. **Menü etiketinin motordan geldiği yazıldı** (R1/2) — *neden:* ayrı adımlarmış gibi okunursa ara durum derlenmez.
8. **`kilitliIse` temizlenir, imza değişmez** (R14, AC-22) — *neden:* temizlenmezse lint hatası doğar ve sıfır hata koşulu tutmaz.
9. **C2'nin kapsamı yedi adla yazıldı** (C2, Context) — *neden:* ölçüm yazılmazsa bir sonraki temizlik turunda "artık kullanılmıyor" diye silinmeye kalkılır.

**Küçük**

10. **Beş ekranın adı yazıldı** (R4, Context) — *neden:* adsız bir "ekran" maddesi eksik kaldırmaya yol açar.
11. **Envanter fikstürü ve ölçüm betiğini de sayar** (Intent, Context) — *neden:* aracın yükü iki dosya değil dört.
12. **AC-21'in ölçüsü yazıldı** (AC-21, Context) — *neden:* giriş grubun son öğesi, yani sıra iddiası sayıyla doğrulanır.
13. **Taban kanıt raporu eklendi** (Definition of Done) — *neden:* uygulamadaki her spec'in emsali; değişen görüntüler kapanışta bugünkü kodla doğrulanır.
14. **`specs/README.md` maddesi eklendi** (Definition of Done) — *neden:* son iki spec'in kapanışında CLAUDE.md ile README birlikte güncellendi.
15. **AC-4'ün tarama kapsamı yazıldı** (AC-4) — *neden:* hangi adların hangi klasörlerde arandığı belirsizdi.

### QA turu karar kaydı (2026-12-10)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | On altı kanıt kaydı | R13, Context, Definition of Done |
| 2 | Bloklayıcı | Beş ekran, iki anahtar | R4, R4/2, AC-6, AC-7 |
| 3 | Bloklayıcı | İki kilit listesi | R3, R3/2, AC-5 |
| 4 | Önemli | Fikstür ayrımı | R5, R5/2, AC-9 |
| 5 | Önemli | Üç atfın türü | R5/3, AC-10 |
| 6 | Önemli | Kıyas taramaya indi | AC-11, AC-12, AC-13, Definition of Done |
| 7 | Önemli | Menü etiketi motordan | R1/2 |
| 8 | Önemli | `kilitliIse` ve imza | R14, AC-22 |
| 9 | Önemli | C2'nin yedi adı | C2, Context |
| 10 | Küçük | Ekran adları | R4, Context |
| 11 | Küçük | Envanterin kapsamı | Intent, Context |
| 12 | Küçük | AC-21'in ölçüsü | AC-21, Context |
| 13 | Küçük | Taban kanıt raporu | Definition of Done |
| 14 | Küçük | README maddesi | Definition of Done |
| 15 | Küçük | Tarama kapsamı | AC-4 |


### Plan turunda verilen kararlar (2026-12-10)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0179-uygulama-plani.md`). Ölçümler `a450e419` üzerinde.

16. **Eski kanıt kayıtlarına dokunulmaz, yeni kayıt eklenir** (R13, AC-23) — eşleme denetimi her kaydı kendi rapor dosyasıyla doğruluyor ve eski raporlar statik, yani menüden satır kalkınca eski kayıtlar kırılmaz; eşleme dosyasına yalnız ekleme yapılır. Veri Yönetimi grubunu açan ekranlar için 0179 raporuna yeni kayıtlar `degisti` + onay satırıyla eklenir, kapanışta taban raporuna `ayni` olarak bağlanır. Tek silme R4/2'nin iki kaydıdır (silinen dosyanın anahtarı ve `Settings.jsx`'teki `veri-0139-aktar-bos`), çünkü tam küme eşitliği bunu ister.
17. **Veri korunumu taramayla ve var olan kıyaslarla** (AC-11, AC-12, AC-13) — tarama `src`, `tests` ve `scripts`'i kapsar; beş kıyas (0132, 0135, 0157, 0158, 0163) dokunulmadan koşulur; AC-13 gerçek Ayarlar'da parça kartı ve model kartı kaydıyla, gövdedeki dizilerin beklenen değişiklik dışında aynı kaldığıyla ölçülür.
18. **AC-4'ün kapsamı** — `src`, `tests` ve `scripts` tam; `docs` altında yalnız `kanit-eslemesi.json` ve `tasarim-sozlugu.md`. Tarihsel piksel raporları, JPEG'ler ve `specs/done/` muaf (X5: tamamlanmış kayıtlar tarihtir).
19. **Etkilenen ekranlar ölçümle belirlenir** (R13, AC-24) — Ayarlar'ı çizen bütün kanıt ekranları (178) önce ve sonra çekilir; değişenler Veri Yönetimi grubunu açanlar olmalı, geri kalanı sıfır piksel. Ölçüm: spec'in saydığı on iki ekranın yanında `ayarlar-import`, `ayarlar-optimize`, `ayarlar-sahipsiz`, `ayarlar-cop-0108-uretim`, iki kilit ekranı da grubu açıyor.
20. **AC-25 tüketici taramasıyla** — yedi adın her biri tanımlı ve silinen dosyalar dışında en az bir tüketicisi var.
21. **Kanıt aracı kuralı** — taban ve sonrası aynı araçla ve aynı dizinde çekilir (0176 dersi); adım uyarıları raporda denetlenir.

### Uygulama turunda ölçülenler (2026-12-10)

22. **İşlem Geçmişi'nin `parca_tanimi` kayıt türü etiketi kalkar** — türü yalnız bu araç (ve 0150 ile kalkan 0133 toplu fiyat kipi) yazıyordu; 0082 AC-30'un ölü anahtar denetimi onu yakaladı. 0082 emsaliyle etiket haritadan çıkar; eski kayıtlar on iki aylık saklama süresince ham anahtarla görünür (bilinen sınır, sürüm notunda). `ice_aktarildi` eylem etiketi kalır: eylem haritası bilerek tek yönlüdür.
23. **Kilogram fire tablosu kanıt sayfasına taşındı** — 0139'un A parçasının kanıt ekranları fire bandı tablosunu silinen çalışma kitabı fikstüründen alıyordu (`KG_TABLOSU`); tablo aynı değerlerle kanıt sayfasının içine yazıldı, A parçasının ekranları değişmez.
24. **Kanıt ölçümü** (R13, AC-23, AC-24) — Ayarlar'ı çizen 177 ekran çekildi; değişen tam olarak Veri Yönetimi grubunu açan **on altı** ekran: dört yedekleme, `kilit-geri-yukleme`, iki dışa aktarma, içe aktarma, resim optimizasyonu, beş çöp kutusu, `kilit-cop-kutusu`, Sahipsiz Kayıtlar (spec'in saydığı on ikiye ek olarak; `ayarlar-cop-0108-uretim` paneli menüsüz çizdiği için değişmedi). Kayıtlar `Settings.jsx` ve ekranın panel dosyası anahtarlarına eklendi (otuz iki). Ölçümde iki ekran araç gürültüsü verdi: `ayarlar-kkkomisyon` (sayı kutusu rakamları 3 piksel kaydı; spec öncesi kaynakla yeniden çekilince sonraki hâlle birebir aynı, rapor bu tabanla) ve `kilit-toplu-yedek-parca` (Ayarlar ekranı değil, öneki yüzünden listeye girdi; her çekimde aydınlık temada farklı, rapordan çıkarıldı).

---

## Acceptance Criteria

**Kaldırma**

- **AC-1.** Ayarlar › Veri Yönetimi'nde "Malzeme Listesinden Aktar" girişi yoktur.
- **AC-2.** Panelin bileşen dosyası kaynakta yoktur.
- **AC-3.** Aktarma motorunun dosyası kaynakta yoktur.
- **AC-4.** Aracın dört adına (bileşen adı, motor dosyasının adı, panel kimliği ve Türkçe etiket) yapılan atıf `src`, `tests`, `scripts` ve `docs` altında kalmamıştır (tarama).
- **AC-5.** Panelin kilit kaydı iki listede de yoktur (panel adları ve panel dosyaları).
- **AC-6.** Kanıt aracında aracın beş ekranı, yardımcı bileşeni, türetilmiş fikstürü ve iki içe alması yoktur.
- **AC-7.** Kanıt eşlemesinde aracın anahtarı yoktur, `Settings.jsx` anahtarında da aracın ekranı geçmez ve tam küme eşitliği denetimi yeşildir.
- **AC-8.** Ölçüm betiği kaynakta yoktur.
- **AC-9.** Aracın üç test dosyası ve çalışma kitabı fikstürü silinmiştir; 0139'un öteki iki fikstürü yerindedir.
- **AC-10.** Başka spec'lerin testlerindeki üç atıf kendi türüne göre düzeltilmiştir (bir liste girdisi, iki silinen iddia, bir sözlük anahtarı) ve o testler yeşildir.

**Veri korunur**

- **AC-11.** Kalan hiçbir kaynak dosyası silinen iki modülü içe almaz ve o modüller hiçbir yazma yolunda değildi (tarama).
- **AC-12.** Parça kaydının biçimini sabitleyen var olan kıyaslar (0132, 0135, 0157, 0158, 0163) dokunulmadan yeşildir.
- **AC-13.** Parça kataloğu, model kiti ve malzeme kalemi ekranları kayıt gövdesini değiştirmeden çalışır (ekran testi).
- **AC-14.** Hiçbir veri bölümü, sütun ve ayar değişmemiştir (tarama).
- **AC-15.** Göç yazılmamıştır.

**Kalanlar**

- **AC-16.** Malzemenin kilogram fire bantları ve doğrulaması çalışmaya devam eder.
- **AC-17.** Fire bantlarının sipariş motorundaki etkisi değişmemiştir.
- **AC-18.** Parçanın Excel ile içe ve dışa aktarılması çalışmaya devam eder.
- **AC-19.** Model kartından kit düzenleme çalışmaya devam eder.
- **AC-20.** Parça kartından model ve adet satırı çalışmaya devam eder.
- **AC-21.** Veri Yönetimi menüsünün öteki altı girişi ve sırası değişmemiştir (kalkan giriş grubun son öğesiydi).

**QA turu kriterleri (2026-12-10)**

- **AC-22.** Ayarlar'ın kilit listesi dağıtmasında kullanılmayan bağ kalmamıştır ve Ayarlar'ın prop imzası değişmemiştir; `npm run lint` hata sayısı sıfırdır.
- **AC-23.** Veri Yönetimi grubunu açan on altı kanıt kaydı `beklenen: "degisti"` artı onay satırıyla kaydedilmiştir ve kapanışta `ayni`ye çevrilmiştir.
- **AC-24.** Veri Yönetimi grubunu açmayan kanıt ekranları sıfır piksel fark verir.
- **AC-25.** Silinen motorun kullandığı yedi paylaşılan ad yerinde durur ve hiçbiri yetim kalmaz (tarama).

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Veri korunduğu altın dosyayla değil taramayla ve var olan beş parça kıyasının dokunulmadan yeşil kalmasıyla gösterildi (AC-11, AC-12, AC-13).
- [ ] Ad taraması (AC-4) yeşil; dört ad ve dört klasör kapsandı.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır (AC-22).
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0179-piksel-raporu.json`) ve kapanışta taban raporu (`docs/evidence/0179-taban-piksel-raporu.json`) bugünkü kodla üretildi; Veri Yönetimi grubunu açan on altı kayıt dört anahtarda `beklenen: "degisti"` + onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi; aracın anahtarı silindi (AC-7, AC-23, AC-24).
- [ ] `CLAUDE.md`'nin 0139 bölümü güncellendi: B parçası kaldırıldı, A parçası (kilogram fire) duruyor.
- [ ] `specs/README.md`'nin spec tablosu güncellendi.
- [ ] Sürüm notu yazıldı: Malzeme Listesinden Aktar aracı kaldırıldı; daha önce aktarılan parçalar ve kitler olduğu gibi duruyor.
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
