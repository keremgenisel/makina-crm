# 0176 — İşlem düğmelerinde biçim birliği: eylem satırı sınıfı

| | |
|---|---|
| **Durum** | Tamamlandı (commit `75caeef8`; plan `specs/done/0176-uygulama-plani.md`) |
| **Revizyon** | 3 (2026-12-09 plan turu, Karar 25–33; uygulama turu Karar 34–35) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-09: 24 bulgu (5 Bloklayıcı / 9 Önemli / 10 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 5 (eylem satırı kabının bulunmadığı, iki sınıfın yeterli olduğu, iki korumanın bugünkü mekanizmayla kurulabildiği, iki envanterin tam olduğu, dört kaynak atfının doğru olduğu) |
| **Etkilenen alanlar** | `src/components/karvergi/KarVergi.jsx` (dönem başlığı), `src/components/gider/DigerGelirler.jsx` (liste satırı), `src/components/settings/SettingsCompany.jsx` + `src/components/settings/GelirTurManager.jsx` + `src/components/settings/SettingsSahipsiz.jsx` + `src/components/settings/SettingsVergi.jsx` (sarmalayıcı kopyaları), `src/components/stock/YedekParcaSatisTab.jsx` + `src/components/Kasa.jsx` + `src/components/MalzemeManager.jsx` (karışık satırlar), `src/components/tasarim.jsx` (yeni yapı taşı), `docs/tasarim-sozlugu.md`, `tests/tasarim-kaynak.test.js` (yapı taşı listesi), `CLAUDE.md` |
| **Bağımlı spec'ler** | 0009 (tasarım sözlüğü), 0172 (satır içi işlem düğmesi kuralı), 0167 (Kâr ve Vergi), 0170 (Diğer Gelirler) |

---

## Intent

Spec 0172 "satır içi işlem düğmesi simgedir" kuralını sözlüğe yazdı ve beş ekranı düzeltti. Kural **tablo satırıyla** sınırlıydı; kartın başlığında ya da bir bölümün üstünde duran eylem satırları için sözlük hiçbir şey söylemiyor. Takım Yöneticisi'nin 2026-12-08 tarihli üç bulgusu tam o boşlukta duruyor.

En net olanı Kâr ve Vergi'nin dönem başlığı: aynı satırda **Yazdır**, **Düzenle**, **Dönemi Kapat** metinleriyle çizilirken silme düğmesi yalnız çöp kutusu simgesi. Aynı satırda iki farklı biçim var ve hangisinin doğru olduğunu söyleyen bir kural yok. İkincisi Diğer Gelirler listesi: düğmeler doğru biçimde (simge) ama 0172'nin şart koştuğu 6 pikselik sarmalayıcı olmadan, yani yapışık. Üçüncüsü Vergi Ayarları: oran tablosu kartının başlığında "Düzenle" ve "Sil" metinle çiziliyor, oysa aynı işlem çifti Ayarlar'ın öteki ekranlarında simge.

Bu iş kuralı tamamlar: yerleşim sınıfları tanımlanır, her sınıfın biçimi yazılır ve kural ölçülebilir bir denetimle korunur. 0172'nin dersi buydu: kuralı sözlüğe yazmak yetmiyor, paylaşılan bir yapı taşı ve onu zorlayan bir denetim gerekiyor; yoksa kapsam dışı kalan ekran sessizce eskisi gibi kalıyor.

**QA turunda spec'in iki temel varsayımı düştü (2026-12-09).** Birincisi, eylem satırının paylaşılan kabı **zaten sözlükte var**: `KartBolum`'un `eylemler` yuvası düğmeleri 6 pikselik bir flex kabında çiziyor ve on dosya onu kullanıyor. Spec bu yuvayı hiç anmıyor ve ona rakip ikinci bir kap öneriyordu, hem de farklı boşlukla (8). İkincisi, iki tarama da bugünkü mekanizmayla kurulamıyor: bir satırın karışık olup olmadığı kaynaktan görülemez (Kâr ve Vergi'nin satırındaki "Yazdır" düğmesi başka dosyada, yedek parça kartındaki metinli düğme çıplak `<button>`), sözlük denetimi ise bileşen adıyla açılan bölümleri elle tutulan altı maddelik bir listeden okuyor ve bugünkü işlem düğmesi bölümü o listede olmadığı için örneği hiç denetlenmiyor.

Üstüne üç şey ölçüldü. **Üçüncü bir yerleşim var:** giriş kutusunun yanındaki işlem düğmesi (0177'nin dilim kaldırması, sipariş penceresinin model satırı, Kâr ve Vergi'nin düzeltme satırları) ne tablo satırı ne kart başlığıdır. **R15 fazla güçlü:** Çöp Kutusu'nun "Geri Al" ve "Kalıcı Sil" düğmeleri bir tablo satırında ve metinsiz olamaz, yani kuralın yasakladığı şey meşru olabiliyor; asıl kural satır bazlı tek biçimdir (R4). **İki envanter eksik:** metinli düzenle ve sil on bir dosyada (sekiz değil), sarmalayıcının iki kopyası daha var ve karışık satırlar üç ekranda daha duruyor.

---

## Requirements

### A. Yerleşim sınıfları ve tek biçim kuralı

- **R1.** İşlem düğmeleri **üç** sınıfa ayrılır ve sözlükte adlarıyla tanımlanır: **tablo satırı** (listenin her satırındaki düzenle ve sil), **eylem satırı** (bir kartın, bölümün ya da başlığın üstündeki düğme kümesi) ve **form satırı** (bir giriş kutusunun yanındaki işlem düğmesi).
- **R1/2.** Form satırı QA turunda ölçüldü ve üç yerde duruyor: 0177'nin dilim kaldırma düğmesi, sipariş penceresinin model satırı ve Kâr ve Vergi'nin düzeltme satırları. Biçimi **yalnız simgedir** ve hizalaması 0177'nin bugünkü kuralındadır (düğme giriş kutusunun dikey merkezinde); bu sınıfa bu iş dokunmaz, yalnız adı konur ki denetim onu doğru sınıflandırsın.
- **R2.** Tablo satırının **varsayılan** biçimi yalnız simgedir (bugünkü kural, 0172).
- **R3.** Eylem satırının **varsayılan** biçimi metinlidir; simgeyle anlatılamayan işlemler ("Dönemi Kapat", "Yazdır") orada bulunduğu için metin varsayılandır.
- **R4.** **Asıl kural, satır bazlı tek biçimdir ve üç sınıfta da geçerlidir:** bir satırdaki bütün düğmeler tek biçimdedir. Satırdaki işlemlerden biri metin gerektiriyorsa ("Geri Al", "Kalıcı Sil", "Dönemi Kapat", "Fiyatı Güncelle", "Aç", "Kapat", "Müşteriye Bağla") satırın tamamı metinlidir; gerektirmiyorsa tamamı simgedir. Sınıf yalnız varsayılanı belirler, kararı satırın içeriği verir.
- **R4/2.** "Biçim" üç şeyi kapsar: **metnin varlığı**, düğme boyutu (`small`) ve silmenin tehlike varyantı (`danger`). Satırın bütün düğmeleri aynı boyutta olur ve silme her üç sınıfta `danger` çizilir. Ölçüm: Vergi Ayarları'nın silme düğmesi bugün `ghost`, Kâr ve Vergi'nin satırındaki "Yazdır" düğmesi `small` taşımıyor; ikisi de bu kararla düzelir ve görsel kanıtta görünür.
- **R4/3.** Simge isteğe bağlıdır; belirleyici olan metnin varlığıdır. Ölçüm: "Yeniden Aç" düğmesi bugün metinli ve simgesiz, "Düzenle" metinli ve simgeli; ikisi de metinli sayılır ve aynı satırda durabilir. Bu kural yazılmazsa "Yeniden Aç"a da simge aramak gerekir.
- **R5.** Sınıf ayrımı düğmenin bulunduğu yere bakar, işin adına değil; aynı işlem (silme) iki sınıfta iki farklı biçimde çizilebilir ve bu bir tutarsızlık değildir.

### B. Kâr ve Vergi'nin dönem başlığı

- **R6.** Dönem başlığındaki silme düğmesi öteki düğmelerle aynı biçimde, **metinle** çizilir.
- **R7.** Düğmenin tehlike rengi ve onay penceresi değişmez.
- **R8.** Düğmelerin sırası, yetki kapıları ve pasiflik nedenleri değişmez.

### C. Diğer Gelirler listesi

- **R9.** Listenin işlem hücresindeki düzenle ve sil düğmeleri 0172'nin sarmalayıcısını kullanır ve aralarında 6 piksel boşluk bulunur.
- **R9/2.** Aynı dictionary kuralının ikinci parçası da uygulanır: işlem sütununun başlık hücresine iki simge düğme için 90 piksel sabit genişlik verilir. Ölçüm: bugün o hücre çıplak `<th />`. İki düğme ayrı izinlerle çizildiği için tek düğmeli kullanıcıda sütunda boşluk kalması kabul edilir.
- **R10.** Düğmelerin biçimi (simge), erişilebilir adları ve yetki kapıları değişmez.

### D. Vergi Ayarları

- **R11.** Oran tablosu kartının başlığındaki düzenle ve sil düğmeleri **eylem satırı** sayılır ve bugünkü metinli biçimini korur.
- **R12.** Karşılaştırma için: Firma Kimliği'nin düğmeleri tablo satırındadır ve simge kalır. İki ekranın farklı görünmesi sınıf ayrımının sonucudur, kusur değildir.

### E. Tek tanım ve koruma

- **R13.** **Eylem satırının kabı bugün de sözlüktedir:** `KartBolum`'un `eylemler` yuvası. Yuvası olan kartlar onu kullanmaya devam eder; yeni yapı taşı yalnız **yuvası olmayan** eylem satırları (Kâr ve Vergi'nin dönem başlığı, Vergi Ayarları'nın kart başlığı, gider kartlarının düğme satırı) ile tablo ve form satırları için kurulur. Bugünkü yerel kopyalar ona iner ve yeni kopya yazılmaz.
- **R13/2.** Ölçüm: `KartBolum`'un `eylemler` yuvasını on dosya kullanıyor ve boşluğu **6** pikseldir; `BosDurum`'un `eylemler` yuvası 8 pikseldir ve boş durum eylemlerine aittir, bu işin kapsamında değildir.
- **R14.** Boşluk **üç sınıfta da 6 pikseldir** ve yapı taşından gelir; `KartBolum`'un yuvasıyla aynı değerdir. Ölçüm: spec'in ilk hâli eylem satırına 8 piksel yazıyordu, bu `KartBolum`'un on ekranını ya bilinçsizce değiştirir ya da aynı sınıfı iki boşlukla çizerdi.
- **R15.** Tablo satırının varsayılanı simgedir ve satırdaki bir işlem metin gerektiriyorsa R4 uygulanır, yani satır bütünüyle metinli olur. Ölçüm: "tablo satırında metinli düzenle ya da sil yazılamaz" kuralı fazla güçlüydü; Çöp Kutusu'nun "Geri Al" ve "Kalıcı Sil" düğmeleri bir tablo satırındadır ve metinsiz olamaz.
- **R16.** Bir satırda metinli ve simge düğme birlikte bulunamaz ve bu **jsdom ölçümüyle** korunur: dönüştürülen her satır ekranda çizilir, kabın içindeki bütün düğmelerin metin içeriği okunur ve hepsinin dolu ya da hepsinin boş olduğu ölçülür. Ölçüm: kaynak taraması bu soruyu cevaplayamaz, çünkü Kâr ve Vergi'nin satırındaki "Yazdır" düğmesi başka bir dosyada (`rapor/KarVergiRaporuDugmesi.jsx`) ve yedek parça kartındaki metinli düğme çıplak `<button>`.
- **R17.** Hiçbir sayı, hesap, kayıt, izin ve sunucu kuralı değişmez; yalnız çizim değişir.
- **R18.** Değişen ekranlar karanlık temada da doğru çizilir.

### F. Sözlük denetimi, envanter ve karışık satırlar

- **R19.** Yeni yapı taşı **adıyla** spec'e yazılır, sözlükte o adla açılan bir bölüm alır ve `tests/tasarim-kaynak.test.js`'in yapı taşı listesine eklenir. Bölüm denetimin istediği üç parçayı taşır ("ne zaman kullanılır", "ne zaman kullanılmaz" ve dosya:satır gösteren gerçek örnek) ve örnek satırları yapı taşının kendi kullanımını gösterir (denetim o satırda bileşenin etiketini arar). Ölçüm: denetim elle tutulan altı maddelik bir listeyle çalışıyor, bugünkü işlem düğmesi bölümü o listede değil ve örneği hiç denetlenmiyor.
- **R20.** İstisna listeleri **tam taramadan** türetilir. Ölçüm: metinli düzenle ya da sil taşıyan dosyalar on bir (spec'in saydıklarının üstüne `SettingsTrash`, `HesapSilPenceresi`, `UretimFormu`, `CekPortfoyu` ve `ui.jsx`); sarmalayıcının iki kopyası daha var (`SettingsVergi` dilim kaldırma hücresi ve `SettingsSahipsiz` satırı, ikisi de 6 piksel).
- **R21.** QA turunda bulunan üç karışık satır kapsama alınır ve R4'ün kuralıyla çözülür: yedek parça kart satırı (metinli "Makinaya tahsis et" ile üç simge düğme), Kasa'nın hesap satırı (simgeli düzenle ve sil ile metinli "Aç" ve "Kapat") ve Malzemeler'in liste satırı (metinli "Fiyatı Güncelle" ile simgeli düzenle ve sil). Üçünde de satırda metin gerektiren bir işlem bulunduğu için satır bütünüyle metinli olur.
- **R22.** Yeni yapı taşını alan dosya `tasarim.jsx`'i zaten içe alan dosyalar arasından seçilir. Ölçüm: kanıt eşlemesi denetimi `tasarim`'i içe alan dosyaların listesini eşleme anahtarlarıyla **birebir** karşılaştırıyor; dönüştürülmesi beklenen dosyaların hepsi bugün de `tasarim`'i içe alıyor, yani yeni kayıt gerekmiyor, ama listenin dışından bir dosya yapı taşını alırsa gerçek ekranı olan bir kanıt kaydı şarttır.

---

## Constraints

### Uyulması zorunlu

- **C1.** **Tek yapı taşı:** sarmalayıcı `src/components/tasarim.jsx`'e girer ve ekranlar onu çağırır. Tarama **ada değil desene** bakar: `src/components` altında yorumsuz kodda işlem düğmesi saran `inline-flex` artı `gap: 6` ya da `gap: 8` sabiti yasaktır, istisnalar tam yollu ve sayılıdır. Ölçüm: yalnız `const ISLEM_DUGMELERI = {...}` adını yasaklamak yetmiyordu, satır içi yazılmış aynı kap taramadan geçiyor ve R13'ün "yeni kopya yazılmaz" sözü korunmuyordu.
- **C2.** **Düğme tek bileşenden:** düğmeler bugünkü `Btn` ve varyantlarıyla çizilir; yeni düğme bileşeni doğmaz.
- **C3.** **Erişilebilirlik korunur:** biçimi değişen her düğme bugünkü `title` ve `aria-label` değerlerini aynen taşır; testler düğmeyi erişilebilir adıyla bulur.
- **C4.** **Sınıf kararı ekranda verilmez:** bir düğme kümesinin hangi sınıfa girdiği sarmalayıcıya verilen değerle belirtilir; ekranlar boşluk ya da hizalama değeri yazmaz.
- **C5.** Sözlükteki sınıflar örnekleriyle (dosya:satır) yazılır. Örnek doğruluğu denetimi **yalnız yapı taşı listesindeki bileşenleri** kapsar, yani kural metni tek başına denetlenmez; bu yüzden R19 yapı taşının listeye eklenmesini şart koşar. Bugünkü `## Satır içi işlem düğmesi (spec 0172)` bölümünün "düzenleme kipindeki metinli düğme çiftleri de aynı sarmalayıcıyı kullanır" cümlesi korunur (kap biçimden bağımsız bir boşluk aracıdır).
- **C6.** Kullanıcıya görünen bütün metinler Türkçedir.
- **C7.** Bu spec hiçbir veri bölümüne, ayara, sunucu kuralına ve izne dokunmaz (tarama).
- **C8.** **Yeni Electron dosyası açılmaz:** biçim ölçümü jsdom'da yapılır (R16), boşluk ve sütun genişliği ölçümü var olan 0172 yerleşim dosyasına eklenir. Yeni bir Electron dosyası açılırsa `vite.config.js`'in elle tutulan Electron test listesine de eklenmesi gerekir, yoksa CI'da hiç koşmaz.

### KAPSAM DIŞI

- **X1.** Müşteri detayının zaman çizelgesindeki `SoftBtn` ve `DangerBtn` ailesi — *neden:* sözlükte zaten "oraya özgüdür" diye yazılı; o aile ayrı bir görsel dildir ve bu spec onu değiştirmez.
- **X2.** R21'in üç satırı dışındaki metinli silme düğmelerinin toptan dönüşümü — *neden:* QA turunda tam tarandı ve kendi satırında tutarlı oldukları görüldü; adıyla ertelenenler Gönderilen E-postalar, Çalışma Saatleri molaları, Kaşe ve İmza satırı, Çöp Kutusu, Sahipsiz Kayıtlar, hesap silme penceresi, üretim formu ve çek portföyü. Bunlar R16'nın denetiminde gerekçeli istisnadır (R20).
- **X3.** Düğme sırasının standartlaştırılması — *neden:* bulgu biçim tutarsızlığıdır, sıra değil.
- **X4.** Eylem satırının dar pencerede alta sarması — *neden:* bugünkü davranış korunur; duyarlı yerleşim ayrı iştir.
- **X5.** Yeni bir ikon seti ya da simge boyutu değişikliği — *neden:* bugünkü boyutlara dokunulmaz. Ölçüm: kaynakta 11, 12, 13 ve 14 piksel birlikte kullanılıyor (molalar 11, tablo satırları 12, kart başlıkları 13, yedek parça kart satırı 14), yani tek bir ölçü yok ve birleştirmek ayrı iştir.
- **X6.** "Dönemi Kapat" ve "Yazdır" düğmelerinin metinlerinin değişmesi — *neden:* yalnız biçim birliği konu; metinler 0167'nindir.

---

## Context

**Sözlüğün bugünkü kuralı tablo satırıyla sınırlı.** `docs/tasarim-sozlugu.md`'nin "Satır içi işlem düğmesi (spec 0172)" başlığı şöyle açılıyor: *"**Tablo satırındaki** 'düzenle' ve 'sil' gibi işlem düğmeleri yalnız simgedir."* Devamında 6 pikselik sarmalayıcı, iki ayrı ad (`title` ve `aria-label`) ve işlem sütununun sabit genişliği yazılı. Kart başlığı ya da bölüm başlığı üzerindeki düğme kümeleri için tek satır yok. Kural yazılmayınca her ekran kendi kararını verdi.

**Kâr ve Vergi'nin satırı aynı anda iki biçim taşıyor.** `KarVergi.jsx:191-199` (düğmeler 195, 196, 197 ve 198; QA turunda düzeltildi, spec'in ilk hâli 167-170 diyordu):

```jsx
<Btn small variant="ghost" …><Icon name="edit" size={13} /> Düzenle</Btn>
<Btn small testId="donem-kapat" …><Icon name="lock" size={13} /> Dönemi Kapat</Btn>
<Btn small variant="danger" aria-label="Dönemi sil"><Icon name="trash" size={13} /></Btn>
```

İlk ikisi metinli, üçüncüsü yalnız simge. **Satır yalnız düğme kümesi değil:** aynı flex kabında (boşluk 8, sarma açık) dönem başlığı (`<h3>`, `flex: 1`), şirket türünü yazan bir `<span>` ve başka dosyadan gelen "Yazdır" düğmesi de var; kapanmış dönemde ayrıca metinli ve simgesiz "Yeniden Aç" düğmesi çiziliyor. Bu satır tablo satırı değil, bir dönem başlığının eylem kümesi; 0172 onu hiç görmedi. Metin burada zorunlu, çünkü "Dönemi Kapat" simgeyle anlatılamaz; o hâlde silme de metinli olmalıdır (R6).

**Diğer Gelirler doğru biçimde ama sarmalayıcısız.** `DigerGelirler.jsx:96-97` iki simge düğmeyi doğrudan `<td>` içinde ardışık yazıyor; 0172'nin şart koştuğu `{ display: "inline-flex", gap: 6 }` kabı yok, bu yüzden düğmeler yapışık duruyor. Bu ekran 0172'nin bulgu listesinde değildi.

**Sarmalayıcı kopyalanarak yayıldı.** Ölçüm:

| Dosya | Sınıf | Kap | Boşluk |
|---|---|---|---|
| `SettingsCompany.jsx:36` | tablo satırı | yerel `ISLEM_DUGMELERI` | 6 px |
| `GelirTurManager.jsx:15` | tablo satırı (iki kullanım: metinli çift ve işlem düğmeleri) | yerel `ISLEM_DUGMELERI` | 6 px |
| `SettingsSahipsiz.jsx:110` | tablo satırı (metinli düğmeler) | satır içi `inline-flex` | 6 px |
| `SettingsVergi.jsx:91` | form satırı (0177 kaldırma) | satır içi `inline-flex` | 6 px |
| `src/components/MalzemeManager.jsx:213` | tablo satırı (karışık) | satır içi `flex` + `justifyContent` | 6 px |
| `YedekParcaSatisTab.jsx:297` | **eylem satırı** (karışık) | satır içi `flex` + `flexWrap` | 8 px |
| `DigerGelirler.jsx:96` | tablo satırı | **yok** | **yok** |
| `tasarim.jsx` `KartBolum` `eylemler` | eylem satırı (on dosya) | **sözlükte** | 6 px |

Aynı sabit iki dosyada ayrı ayrı tanımlı, iki dosyada da satır içi kopyalanmış. 0172 kuralı uygularken paylaşılan bir yapı taşı vermedi, bu yüzden düzeltmenin kendisi kopyalandı; Diğer Gelirler'i aynı yöntemle düzeltmek beşinci kopyayı doğururdu. **Eylem satırının kabı ise kopyalanmadı, zaten sözlükte:** `KartBolum`'un `eylemler` yuvası 6 pikselle çiziyor ve on dosya onu kullanıyor; yedek parça kartının 8 pikseli o yuvayı kullanmayan tek örnek, yani 8 bir kural değil tek bir sapma (R13/2, R14).

**Metinli düğmeler azınlıkta ama hepsi aynı değil.** Kaynakta `title="Düzenle"` ya da `title="Sil"` taşıyan **30** simge düğme çağrısına karşılık (QA turunda sayıldı, spec'in ilk hâli 31 diyordu), metin taşıyan düzenle ve sil düğmeleri **on bir** dosyada: `SettingsVergi` (kart başlığı), `KarVergi` (dönem başlığı), `CustomerDetailModal`, `MachineTimeline` (beş yer, zaman çizelgesi olayları), `SettingsCompany` (mola ve kaşe satırları), `SettingsSahipsiz`, `SettingsSentMail`, `SettingsTrash`, `HesapSilPenceresi`, `UretimFormu`, `CekPortfoyu` ve `ui.jsx`'in düğme aileleri. Bunların çoğu kendi satırında tutarlı; karışık olanlar Kâr ve Vergi'nin dönem başlığı ile R21'in üç satırı. Bu yüzden X2 toptan dönüşümü kapsam dışı bırakıyor, ama artık adıyla ve tam listeyle (R20).

**Çöp Kutusu kuralın sınırını gösteriyor.** `SettingsTrash.jsx:542` bir tablo hücresinde metinli "Geri Al" ve "Kalıcı Sil" düğmeleri taşıyor. "Geri Al" simgeyle anlatılamaz, yani o satırın metinli olması kusur değil. Spec'in ilk hâlindeki "tablo satırında metinli düzenle ya da sil yazılamaz" kuralı bu satırı yasaklıyordu ve aynı anda X2 onu erteliyordu; ikisi birden doğru olamazdı, çünkü tarama ertelenen dosyayı da görür. Asıl kural bu yüzden satır bazlı tek biçim oldu (R4) ve sınıf yalnız varsayılanı belirliyor (R2, R3).

**Vergi Ayarları neden değişmiyor.** `SettingsVergi.jsx:56-57` düğmeleri `<Icon name="edit" size={13} /> Düzenle` biçiminde, yani metinli (QA turunda düzeltildi, spec'in ilk hâli 47-48 diyordu; o iki satır iki fonksiyon tanımı). Ölçüm: o satırın silme düğmesi bugün `ghost`, yani R4/2'nin tehlike varyantı kuralıyla `danger`'a döner. Takım Yöneticisi bunu da işaretledi, çünkü aynı işlem çifti Firma Kimliği'nde simge. Ama ikisi farklı sınıfta: Firma Kimliği bir **tablo satırının** işlem hücresidir, Vergi Ayarları ise bir **kartın başlığıdır** (kartta tek bir oran tablosu vardır, satır listesi değildir). Sınıf ayrımı yazıldıktan sonra ikisi de kendi kuralına uyuyor. **Takım Yöneticisi bu ekranın da simgeye çevrilmesini isterse** R11 tersine yazılır ve o zaman kart başlıkları da tablo satırı sayılır; o durumda "Dönemi Kapat" gibi metin gerektiren düğmelerin bulunduğu satırlar için ayrı bir istisna gerekir.

**Görsel kanıt bilinçli değişecek.** Üç ekran ve türevleri değişeceği için `docs/evidence/kanit-eslemesi.json` kayıtları `beklenen: "degisti"` + Takım Yöneticisi onayı taşır; spec `done`'a taşınırken `ayni`ye çevrilir.

### QA turunda ölçülenler (2026-12-09)

Bütün ölçümler `cdd4a3fc` üzerinde, yani spec 0177 uygulandıktan sonraki kodda yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `KartBolum`'un `eylemler` yuvası | Var: `flex`, `alignItems: center`, **gap 6**, sarma açık; on dosya kullanıyor (B1) |
| B | `BosDurum`'un `eylemler` yuvası | Gap 8; boş durum eylemlerine ait, bu işin kapsamında değil (B1) |
| C | Kâr ve Vergi'nin eylem satırı | `191-199`; aynı kapta başlık, bilgi yazısı, başka dosyadan "Yazdır" ve dört düğme, gap 8 (B1, K1, K2) |
| D | Vergi Ayarları'nın kart başlığı | `56-57`; `flex`, gap 8, `<strong flex:1>` artı iki metinli düğme, silme `ghost` (K1, Ö4) |
| E | "Yazdır" düğmesi | Başka dosyada (`rapor/KarVergiRaporuDugmesi.jsx`) ve `small` taşımıyor (B4, Ö4) |
| F | Kapanmış dönemin satırı | "Yazdır" (metinli, simgeli), "Yeniden Aç" (metinli, **simgesiz**), silme (yalnız simge) (Ö5) |
| G | Form satırı | Üç yer: `SettingsVergi.jsx:91`, `SiparisPenceresi.jsx:163`, `KarZararTablosu.jsx:67` ve `:86` (B2) |
| H | Çöp Kutusu'nun satırı | `SettingsTrash.jsx:542`, bir `<td>` içinde metinli "Geri Al" ve "Kalıcı Sil" (B3) |
| I | Kasa'nın hesap satırı | `Kasa.jsx:669-677`, simgeli düzenle ve sil ile metinli "Aç" ve "Kapat" birlikte (Ö2) |
| J | Malzemeler'in liste satırı | `MalzemeManager.jsx:213`, metinli "Fiyatı Güncelle" ile iki simge düğme; kap `flex` artı `justifyContent` (Ö3) |
| K | Yedek parça kart satırı | `YedekParcaSatisTab.jsx:297`, metinli çıplak `<button>` ile üç simge düğme, simge 14, gap 8 (Ö1) |
| L | Sözlük denetiminin kapsamı | Elle tutulan altı maddelik yapı taşı listesi; bugünkü işlem düğmesi bölümü listede değil, örneği denetlenmiyor (B5) |
| M | Denetimin bölümden istedikleri | Bileşen adıyla açılan `##` bölümü, "ne zaman kullanılır", "ne zaman kullanılmaz" ve her örnek satırında bileşenin etiketi (B5, R19) |
| N | `C1`'in taraması | Yalnız `const ISLEM_DUGMELERI` adını yasaklıyor; satır içi aynı kap taramadan geçiyor (Ö7) |
| O | Sarmalayıcı kopyaları | Spec'in iki kopyasının üstüne iki satır içi kopya daha: `SettingsSahipsiz.jsx:110` ve `SettingsVergi.jsx:91` (Ö7) |
| P | Metinli düzenle ve sil | On bir dosya; spec sekiz diyordu (Ö6) |
| Q | Simge düğme sayısı | 30 çağrı; spec 31 diyordu (K3) |
| R | Simge boyutları | 11, 12, 13 ve 14 birlikte kullanılıyor; X5 iki değer sayıyordu (K4) |
| S | Diğer Gelirler'in işlem sütunu | Başlık hücresi çıplak `<th />`, sabit genişlik yok; iki düğme ayrı izinlerle çiziliyor (Ö8) |
| T | 0172'nin yerleşim dosyası | Var ve Electron listesinde; Firma Kimliği'nin 90 pikselini, iki simge düğme arasındaki 6 pikseli ve 0177'nin dilim hizalamasını zaten ölçüyor (Ö9, K8) |
| U | Kanıt eşlemesi denetimi | `tasarim`'i içe alan dosyalar ile eşleme anahtarları **tam küme eşitliği**; dönüşecek dosyaların hepsi bugün de içe alıyor (K5, R22) |
| V | `CLAUDE.md`'nin sözlük paragrafı | Sözlüğü "Paylaşılan **altı** yapı taşı" diye tanıtıyor (K10) |

### QA turunda verilen kararlar (2026-12-09)

**Bloklayıcı**

1. **Eylem satırının kabı `KartBolum`'un `eylemler` yuvasıdır ve boşluk üç sınıfta da 6 pikseldir** (R13, R13/2, R14, Context) — *neden:* 8 yazılırsa ya on ekranın görüntüsü bilinçsizce değişir ya da aynı sınıf iki boşlukla çizilir, yani spec'in amacı olan biçim birliği kaybolur.
2. **Üçüncü sınıf yazıldı: form satırı** (R1, R1/2) — *neden:* giriş kutusunun yanındaki işlem düğmesi üç yerde duruyor ve iki sınıflı taksonomide karşılığı yoktu; sınıflandırılmayan satır denetimde ya yanlış pozitif ya sessiz boşluk üretir.
3. **Asıl kural satır bazlı tek biçimdir, sınıf yalnız varsayılanı belirler** (R2, R3, R4, R15, Context) — *neden:* "tablo satırında metinli silme yasak" kuralı Çöp Kutusu'nun meşru satırını yasaklıyor ve aynı anda X2 onu erteliyordu; yeni biçim bütün ölçülen ekranları tek cümleyle açıklıyor.
4. **Karışık satır denetimi jsdom ölçümüdür** (R16, C8, AC-20) — *neden:* kaynak taraması bileşen sınırını geçemez ve çıplak `<button>`'ı tanımaz; ölçülemeyen kural korunamaz.
5. **Yapı taşı adıyla yazılır, sözlükte kendi bölümünü ve denetim listesinde yerini alır** (R19, C5) — *neden:* örnek doğruluğu denetimi yalnız listedeki bileşenleri kapsıyor, yani kural metni tek başına hiçbir şeyi korumuyor; 0172'nin dersi tam buydu.

**Önemli**

6. **Yedek parça kart satırı kapsama alındı** (R21) — *neden:* spec onu yalnız bir sarmalayıcı kopyası sanıyordu, oysa kendisi karışık bir eylem satırı.
7. **Kasa'nın hesap satırı kapsama alındı** (R21) — *neden:* Takım Yöneticisi'nin bulgusu "aynı satırda iki biçim"di; tablo tarafındaki örneği adı konmadan bırakılırsa bir sonraki tur aynı bulguyla açılır.
8. **Malzemeler'in liste satırı kapsama alındı ve kabı doğru yazıldı** (R21, Context) — *neden:* aynı karışıklık ve tabloda `inline-flex` diye tanıtılmış bir `flex` kabı.
9. **"Biçim" tanımlandı: metin varlığı, boyut ve tehlike varyantı** (R4/2) — *neden:* tanım verilmezse birlik yalnız metne iner ve aynı satır boyut ile renkte tutarsız kalır.
10. **Simge isteğe bağlıdır; belirleyici metnin varlığıdır** (R4/3, AC-10) — *neden:* "Yeniden Aç" metinli ve simgesiz; aksi hâlde ona da simge aramak gerekir ve kapanmış dönemin kriteri kendi içinde çelişir.
11. **Envanterler tam taramadan türetilir** (R20, X2, Context) — *neden:* istisnaların "tam yollu ve sayılı" olması isteniyor; eksik envanterden tam istisna listesi çıkmaz.
12. **Sarmalayıcı taraması ada değil desene bakar** (C1, Context) — *neden:* satır içi yazılmış aynı kap ad taramasından geçiyor ve R13'ün sözü korunmuyordu.
13. **İşlem sütununun sabit genişliği de uygulanır** (R9/2, AC-27) — *neden:* sözlüğün tablo satırı kuralı iki parçalı ve ekran bugün ikinci parçasını taşımıyor.
14. **Yerleşim ölçümünün yeri adıyla yazıldı** (C8, Definition of Done) — *neden:* dosya zaten var ve aynı ölçüleri yapıyor; yeni Electron dosyası elle listeye eklenmezse CI'da hiç koşmaz.

**Küçük**

15. **Üç satır atfı ve bir yol düzeltildi** (Context) — *neden:* uygulayan kişi yanlış satıra bakar; `MalzemeManager` `settings/` altında değil.
16. **Alıntının satırı doğru tanıtıldı** (Context) — *neden:* satır yalnız düğme kümesi değil, başlık ve bilgi yazısı da aynı kapta; kap kararı bu yüzden gerekiyor.
17. **Simge düğme sayısı 30** (Context) — *neden:* ölçülen sayı yazılır.
18. **Simge boyutu listesi düzeltildi** (X5) — *neden:* kaynakta dört ayrı boyut var, iki değil.
19. **Kanıt eşlemesinin tam küme eşitliği yazıldı** (R22, Context) — *neden:* listenin dışından bir dosya yapı taşını alırsa denetim kayıt olmadan kırılır.
20. **AC-23 altın dosyadan taramaya indi** (AC-23) — *neden:* yalnız çizim değişen bir işte bütün hesap çıktılarının altını boş bir onay kutusudur.
21. **Karanlık tema kriterinin ölçüsü yazıldı** (AC-25) — *neden:* "doğru çizilir" ölçülemez; projenin ölçüsü kontrast denetimi ve iki temalı kanıt çekimidir.
22. **Firma Kimliği'nin "değişmez" sözü ölçüme bağlandı** (R12, AC-22) — *neden:* 0172'nin yerleşim testi onun sütununu ve boşluğunu zaten sabitliyor.
23. **Sözlüğün bugünkü cümlesi korunur** (C5) — *neden:* metinli düğme çiftleri de aynı kabı kullanıyor; yazılmazsa sınıf parametresi "metin mi simge mi" diye yanlış okunur.
24. **`CLAUDE.md` maddesi eklendi** (Definition of Done) — *neden:* sözlük orada "altı yapı taşı" diye tanıtılıyor ve yedincisiyle o cümle yanlış olur.

### Plan turunda verilen kararlar (2026-12-09)

Takım Yöneticisi planın bütün önerilerini kabul etti (plan `specs/done/0176-uygulama-plani.md`). Ölçümler `b667d976` üzerinde.

25. **Yapı taşının adı `IslemDugmeleri`** (R19) — `sinif` değeriyle: `eylem` = blok `flex`, ortalı, sarma açık (bugünkü `KartBolum` yuvasının birebir aynısı, `div`; yuva artık onu çizer, tek tanım); `tablo` = `inline-flex` (hizalamasız, eski tablo kapları gibi; uygulamada ölçüldü: ortalamak düğmeleri 1 piksel kaydırıyordu); `form` = `inline-flex`, ortalı. Boşluk her sınıfta 6, yalnız yapı taşında. Sağa yaslanması gereken hücreler `hiza="sag"` değeri verir (C4: değer, sayı değil). Kap `data-islem-sinif` taşır.
26. **Kâr ve Vergi'nin başlığı** (R6) — başlık kabı (başlık, şirket türü, aralık 8) yerinde kalır; düğme kümesi (Yazdır dahil) yapı taşına girer, düğmeler arası 8'den 6'ya iner (R14'ün bilinçli sonucu). Silmenin görünen metni "Sil", simgesi kalır, erişilebilir adı "Dönemi sil" aynen.
27. **AC-29 R4'e göre okunur** — form satırının varsayılanı simgedir; metin gerektiren tek düğmeli satır (Kâr ve Vergi'nin "Öneriye dön"ü) metinli kalır. AC-29: dilim kaldırma ve sipariş satırı simge, 0177'nin hizası korunur, "Öneriye dön" metinli.
28. **Desen taraması** (C1, AC-19) — yalnız kapanış etiketine kadar içinde `<Btn` ya da `<button` geçen `inline-flex` artı aralık 6/8 kabını yakalar (açıklama satırları, etiketler, rozetler yakalanmaz). Tek gerekçeli istisna `rapor/SiparisRaporuDugmesi.jsx` (neden metni ve tek düğme, düğme kümesi değil). `Kasa.jsx`'in düzeltme başlığındaki iç kap kaldırılır (`KartBolum` yuvası aynı kap).
29. **Yedek parça kartının çıplak düğmesi** `Btn small ghost` olur (C2, R4/2); 🔗 karakteri metinde kalır (simge kümesinde bağlantı simgesi yok), simge boyutu 14 aynen (X5).
30. **Gerekçeli metinli satırlar** (AC-30) — Çöp Kutusu, Sahipsiz, Gönderilen E-postalar, Çalışma Saatleri, hesap silme, üretim formu ve çek portföyü testte tam yollu ve gerekçeli listede; metinli düğmeleri taşıdıkları denetlenir. Sahipsiz'in kabı yapı taşına iner, metni değişmez.
31. **AC-23 ve AC-24 altınlı kümeler taramasıyla** (0180 yöntemi) — değişen dosyalarda bölüm, ayar, izin ve `src/lib` içe alma kümeleri spec öncesi altınla (HEAD worktree'de); "`src/lib` değişmedi" kapanış raporunda `git diff --stat` ile.
32. **Kanıt eşlemesi** (R22) — yapı taşını alan dosyalar bugün `tasarim.jsx`'i içe alıyor; yeni anahtar gerekirse gerçek ekranıyla eklenir.
33. **Eski testler** — düğmeyi boş metinle ya da yalnız simgeyle varsayanlar "spec 0176 ile" güncellenir; düğmeler `title` ve `aria-label` ile bulunmaya devam eder (C3).

### Uygulama turunda verilen kararlar (2026-12-09)

34. **Kasa'nın hesap satırı spec öncesi hâline döner (Takım Yöneticisi)** (R21'in istisnası) — metinli "Düzenle" ve "Sil" dar ekranda bakiye sütununa taşıyordu. Satır yalnız simgeli düzenle ve sil ile metinli "Aç"/"Kapat"ı yan yana taşır ve yapı taşına girmez; R4'ün tek biçim kuralı bu satırda bilinçli olarak uygulanmaz. Test bu satırın spec öncesi biçimini sabitler; sözlükte bilinen borç.
35. **Düzenle ve sil her yerde yalnız simge (Takım Yöneticisi)** (R4, R6, R15 ve R21'in düzenle/sil yarısını ters çevirir) — uygulamada metinli "Düzenle" ya da "Sil" taşıyan bütün düğmeler simgeye iner: Kâr ve Vergi'nin dönem başlığı, Vergi Ayarları'nın kart başlığı, Malzemeler, yedek parça kartı, Sahipsiz Kayıtlar, müşteri detayının "Düzenle"si, makina geçmişinin beş "Sil"i, Gönderilen E-postalar, Çalışma Saatleri molaları, banka silme, kullanıcı silme, çek portföyündeki bağsız çek silme ve resim seçicinin "Sil"i. Notlar'ın silme düğmesi, Parça Tipleri'nin düzenle ve sil düğmeleri ve KDV Oranları'nın dönem silme düğmesi (zaten simgeydi, kendi stilleriyle) öteki düğmelerle aynı `Btn small` biçimine iner. Her biri `title` ve kaydın adını taşıyan erişilebilir ad alır. Kapsam dışı: onay pencerelerinin onay düğmesi (Üretim Formu'nun "Formu Sil" penceresi), farklı adlı düğmeler ("Kalıcı Sil", "Hesabı Sil", "Zorla Düzenle") ve kullanıcı izinlerinin "Düzenle"/"Kapat" aç/kapa anahtarı. Metin gerektiren öteki işlemler metinli kalır; satır bazlı tek biçim kuralı bu yüzden kalktı. Koruma: kaynak taraması metinli düzenle/sil düğmesini yasaklar; eski ekran metni kıyasları bu iki sözcüğü iki taraftan ayıklar (`tests/fixtures/0176-ayikla.js`).

### QA turu karar kaydı (2026-12-09)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Kap `KartBolum` yuvası, boşluk 6 | R13, R13/2, R14, Context |
| 2 | Bloklayıcı | Üçüncü sınıf: form satırı | R1, R1/2 |
| 3 | Bloklayıcı | Satır bazlı tek biçim | R2, R3, R4, R15, Context |
| 4 | Bloklayıcı | Denetim jsdom ölçümü | R16, C8, AC-20 |
| 5 | Bloklayıcı | Yapı taşı sözlük listesinde | R19, C5 |
| 6 | Önemli | Yedek parça kart satırı | R21 |
| 7 | Önemli | Kasa'nın hesap satırı | R21 |
| 8 | Önemli | Malzemeler'in liste satırı | R21, Context |
| 9 | Önemli | Biçim tanımı | R4/2 |
| 10 | Önemli | Simge isteğe bağlı | R4/3, AC-10 |
| 11 | Önemli | Tam envanter | R20, X2, Context |
| 12 | Önemli | Desen taraması | C1 |
| 13 | Önemli | İşlem sütunu genişliği | R9/2, AC-27 |
| 14 | Önemli | Yerleşim ölçümünün yeri | C8, Definition of Done |
| 15 | Küçük | Satır atıfları | Context |
| 16 | Küçük | Alıntının şekli | Context |
| 17 | Küçük | Simge düğme sayısı | Context |
| 18 | Küçük | Simge boyutları | X5 |
| 19 | Küçük | Kanıt eşlemesi kuralı | R22, Context |
| 20 | Küçük | AC-23 taramaya indi | AC-23 |
| 21 | Küçük | Karanlık tema ölçüsü | AC-25 |
| 22 | Küçük | Firma Kimliği ölçümü | R12, AC-22 |
| 23 | Küçük | Sözlük cümlesi korunur | C5 |
| 24 | Küçük | `CLAUDE.md` maddesi | Definition of Done |

---

## Acceptance Criteria

**Sınıf tanımı**

- **AC-1.** Sözlükte üç yerleşim sınıfı adlarıyla tanımlıdır ve örnekleri doğrudur.
- **AC-2.** Tablo satırı kuralı (yalnız simge, 6 piksel) bugünkü hâliyle korunur.
- **AC-3.** Eylem satırı kuralı (varsayılan metinli, satır bazlı tek biçim, 6 piksel) ve form satırı kuralı (yalnız simge) sözlükte yazılıdır.

**Kâr ve Vergi**

- **AC-4.** Dönem başlığındaki silme düğmesi metin taşır.
- **AC-5.** Satırdaki bütün düğmeler aynı biçimdedir.
- **AC-6.** Silme düğmesinin tehlike rengi korunur.
- **AC-7.** Silme onayı bugünkü metniyle açılır.
- **AC-8.** Düğmelerin sırası ve yetki kapıları değişmemiştir.
- **AC-9.** "Dönemi Kapat" düğmesinin pasiflik nedeni ve ipucu değişmemiştir.
- **AC-10.** Kapanmış dönemde çizilen düğme **kümesi** değişmez; silme düğmesi orada da metinlidir ve simgesiz "Yeniden Aç" ile aynı satırda durur.

**Diğer Gelirler**

- **AC-11.** Listenin düzenle ve sil düğmeleri arasında 6 piksel boşluk vardır.
- **AC-12.** Düğmeler yalnız simge gösterir (bugünkü biçim).
- **AC-13.** Erişilebilir adlar değişmemiştir.
- **AC-14.** Yetki kapıları değişmemiştir.

**Tek tanım**

- **AC-15.** Sarmalayıcı tasarım sözlüğü bileşeninden gelir.
- **AC-16.** Kaynakta yerel `ISLEM_DUGMELERI` tanımı kalmamıştır (tarama).
- **AC-17.** Firma Kimliği ve Gelir Türleri yeni yapı taşını kullanır ve görünümleri değişmez.
- **AC-18.** Yapı taşı üç sınıfı da kurar, boşluğu kendisi verir (6 piksel) ve değeri `KartBolum`'un `eylemler` yuvasıyla aynıdır.

**Koruma**

- **AC-19.** İşlem düğmesi saran `inline-flex` artı `gap` sabiti kaynakta yalnız yapı taşındadır (desen taraması; gerekçeli istisnalar tam yollu ve sayılı).
- **AC-20.** Dönüştürülen satırlarda metinli ve simge düğme birlikte bulunmaz (ekranda ölçülür: kabın içindeki bütün düğmelerin metni ya dolu ya boş).
- **AC-21.** Vergi Ayarları'nın düğmeleri bugünkü metinli biçimini korur.
- **AC-22.** Firma Kimliği'nin düğmeleri simge kalır; işlem sütununun 90 pikseli ve düğme arası 6 piksel 0172'nin yerleşim ölçümüyle korunur.
- **AC-23.** `src/lib` altında hiçbir dosya değişmemiştir ve kaydedilen gövde aynıdır (tarama); yalnız çizim değişir.
- **AC-24.** Kayıt gövdesi, veri bölümleri, ayarlar ve izinler değişmemiştir (tarama).
- **AC-25.** Değişen ekranlar karanlık temada da doğru çizilir: kontrast denetimi yeşildir ve görsel kanıt iki temada da çizim hatası vermez. Yeni renk eklenmediği için kontrast denetimine yeni çift girmez.
- **AC-26.** Zaman çizelgesinin düğme ailesi değişmemiştir.

**QA turu kriterleri (2026-12-09)**

- **AC-27.** Diğer Gelirler'in işlem sütununun başlık hücresi 90 piksel sabit genişlik taşır.
- **AC-28.** `KartBolum`'un `eylemler` yuvasını kullanan on dosyanın görüntüsü değişmez (boşluk 6 kaldı).
- **AC-29.** Form satırının düğmeleri yalnız simgedir ve 0177'nin hizalaması korunur.
- **AC-30.** Çöp Kutusu, Sahipsiz Kayıtlar, Gönderilen E-postalar, Çalışma Saatleri, hesap silme penceresi, üretim formu ve çek portföyünün metinli satırları değişmez ve denetimde gerekçeli istisnadır.
- **AC-31.** Yedek parça kart satırı, Kasa'nın hesap satırı ve Malzemeler'in liste satırı tek biçime geçmiştir.
- **AC-32.** Her üç sınıfta silme düğmesi `danger` varyantındadır ve bir satırın bütün düğmeleri aynı boyuttadır.
- **AC-33.** Yapı taşı sözlükte kendi adıyla açılan bir bölüm taşır, denetim listesindedir ve örnek satırları kendi kullanımını gösterir.
- **AC-34.** Yapı taşını kullanan her dosyanın kanıt kaydı vardır (tam küme eşitliği denetimi yeşildir).

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Boşluk ve sütun genişliği kriterleri (AC-11, AC-18, AC-27) gerçek yerleşimde ölçüldü; ölçüm var olan `tests/yerlesim-0172` dosyasına eklendi, yeni Electron dosyası açılmadı (C8).
- [ ] Karışık satır denetimi (AC-20) ekranda ölçüldü; kaynak taraması yalnız kabın kendisi için kullanıldı (AC-19) ve istisnalar tam yollu ve sayılı.
- [ ] Sözlüğe üç sınıf yazıldı; yapı taşı `tests/tasarim-kaynak.test.js`'in yapı taşı listesine eklendi ve örnek doğruluğu geçti (AC-33).
- [ ] Kullanıcıya görünen tüm metinler Türkçe.
- [ ] `CLAUDE.md`'nin tasarım sözlüğü paragrafı güncellendi: yapı taşı sayısı ve yeni yapı taşının ne zaman kullanıldığı yazıldı.
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0176-piksel-raporu.json`) ve kapanışta taban raporu (`docs/evidence/0176-taban-piksel-raporu.json`) bugünkü kodla üretildi; değişen ekranlar `beklenen: "degisti"` + onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi; `KartBolum` yuvasını kullanan ekranlar sıfır piksel fark verdi (AC-28).
- [ ] Karanlık tema kontrastı denetlendi (AC-25).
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
