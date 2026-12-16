# 0186 — Fatura tarihi girilmemiş satışlar görünür olur

| | |
|---|---|
| **Durum** | Tamamlandı: commit `e58150b2`; plan `specs/done/0186-uygulama-plani.md` |
| **Revizyon** | 3 (2026-12-16 plan turu, Karar 15–23) |
| **QA turu** | 2026-12-16: 14 bulgu (3 Bloklayıcı / 6 Önemli / 5 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (ölçütün `musteriDurumu.js`'e konabileceği, nötr pilin ton ayrımı testine ekleneceği, süzgeç sayılarının ham listeden geldiği) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **Çekirdek kararlar** | 2026-12-16 (Takım Yöneticisi): (1) eşik ayarı **Ayarlar › Uygulama › Müşteri Görünümü** panelinde ikinci kart; (2) eşik **ay** olarak girilir (gider yürürlük ayının ikizi); (3) eşik boşken özellik bütünüyle kapalıdır; (4) pil müşteri listesinin Durum sütununda, süzgeç birinci çubukta |
| **Etkilenen alanlar** | `src/lib/faturaTarihi.js` (ölçüt ve ay doğrulayıcısı, QA turu B1 ile buraya taşındı), `src/lib/musteriDurumu.js` (yalnız pil ve `satirDurumu` seçeneği), `src/components/Customers.jsx` (Durum sütunu, süzgeç çubuğu), `src/components/settings/SettingsMusteri.jsx` (ayar kartı), `electron/db.cjs` (ayar sütunu), `electron/serverAuth.cjs` (ayar alanı eşlemesi), `src/App.jsx` (yükleme yolu) |
| **Bağımlı spec'ler** | 0184 (fatura tarihi alanı ve faturalı satış kapısı), 0106 (müşteri satırının durum pilleri, saf modül kuralı, tek durum haritası), 0165 (ikinci süzgeç çubuğu), 0173 (`AyInput`), 0091 (ayar alanının yükleme yolu dersi), 0171 R30 (iade pili), 0161 (ayar sütununun koşullu okunması), 0071 R27 ile 0078 C4 (`null` ile yokluk ayrımı) |

---

## Intent

Spec 0184 faturalı satışlara fatura tarihi alanını ekledi. Takım Yöneticisi şimdi şunu istiyor: fatura tarihi girilmemiş müşteriler listede bir pille görünsün ve üstteki süzgeç çubuğundan süzülebilsin. Ama eski kayıtlara tek tek fatura tarihi girilemeyeceği için, **kendilerinin belirlediği bir tarihten sonraki** satışlar sayılsın.

Yani bu iş bir hatırlatma aracıdır: "şu aydan sonra sattıklarımızdan hangilerinin faturasını henüz kesmedik ya da tarihini girmedik". Hiçbir hesaba, rapora ya da vergiye girmez; 0184'ün mali tarih zinciri bu işten etkilenmez.

**Eşiğin birebir emsali uygulamada var:** gider tarafındaki yürürlük ayı (`giderAyarlari.yururlukAy`), "bu aydan önceki kalemler hiçbir hesaba girmez" diyor. Yeni ayar onun satış tarafındaki ikizidir.

**Eşik boşken özellik kapalıdır (C1, R11).** Ayar boş doğar; o hâlde pil çizilmez ve süzgeç seçeneği çıkmaz. Aksi hâlde güncellemeden sonra bütün eski faturalı satışlar bir anda "eksik" görünürdü, ki Takım Yöneticisi'nin kaçınmak istediği tam bu.

### Ölçüm tablosu

Bütün ölçümler `c71fb689` (v3.69.0) üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Ayarlar menüsünün "Uygulama" grubu | Uygulama · **Müşteri Görünümü** · Servis ve Kargo Panosu |
| B | Müşteri Görünümü panelinin içeriği | Tek kart: "Müşteri Liste Sütunları" (dört fiyat sütunu kutusu) |
| C | Müşteri süzgeç çubuğu (`Customers.jsx:516`) | Hepsi · Garantisi Devam Eden · Garantisi Bitenler · Borçlu Firmalar · Seri No Bekleyen · Teslim Bekleyenler (son üçü yalnız müşterilerde) |
| D | İkinci çubuk | Satış tipi süzgeci (0165), yalnız müşterilerde |
| E | Durum pilleri (`musteriDurumu.PILLER`) | Sekiz pil; renk bütçesi dolu (0106 AC-24), nötr tonlar iade ve "sipariş verildi" pillerinde |
| F | Satır durumu | `satirDurumu(musteri, { harita, grup, borclu, iadeEdildi })` → `{ piller, teslimBekliyor }` |
| G | Süzgeç sayılarının kaynağı | Bileşenin **canlı** müşteri dizisi (`customers` prop'u, çöp süzülmüş; arama ve öteki süzgeçlerden bağımsız; `satirDurumlari` Map'i). QA turunda düzeltildi: "ham liste" App'teki `rawCustomers` ile karışıyordu |
| H | Fatura tarihi kapısı (0184) | `faturaTarihiAcikMi`: satış tipi dört faturalı seçimden biri; boş tip Faturalı Yurtiçi sayılır |
| I | Ayar sütunu deseni | `app_settings` düz sütunlar (`teklifTakipGun`) ve koşullu okunan JSON sütunları (`cinsSirasi`, `fiyatAyarlari`) |

### QA turunda ölçülenler (2026-12-16)

Bütün ölçümler yine `c71fb689` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `musteriDurumu.js`'in bağımlılıkları | **Hiç yok**; dosyada tek `import` satırı bulunmuyor ve başlığı "Saf modül (0106 R25)" diyor (R5/3) |
| B | `satirDurumu`'nun deseni | `borclu` ve `iadeEdildi` boolean olarak çağırandan geliyor, modül onları türetmiyor (R5/3, R9) |
| C | Ay doğrulayıcısı | `gecerlilik.js`'te yok; emsal `yururlukAy` değeri `form.yururlukAy || null` ile doğrulamadan yazıyor (R3/2) |
| D | `AyInput`'un girdi serbestliği | `type="month"`; klavyeyle "0202-05" gibi ara değer girilebiliyor (0131 triyajının sınıfı, R3/2) |
| E | `app_settings` okuma yolu | Koşullu okunan beş sütun açıkça ayıklanmış; ayıklanmayan sütun `...rest` ile gövdeye `null` olarak giriyor (bugün `kaseResmi`) (R1/3) |
| F | Düz metin sütunu emsali | `kaseResmi`: `json()`'dan geçmez, okumada `parseJsonCol` çağrılmaz (R1/4) |
| G | `musteriSutunlari`'nın kayıt yolu | `save` nesneyi sabit anahtar listesinden yeniden kuruyor; oraya yazılan metin ilk kayıtta düşerdi (R1/5) |
| H | `AYAR_ALAN_SEKMELERI`'nin varsayılanı | Haritada olmayan alan `AYAR_VARSAYILAN_SEKMELER`'e düşüyor ve aynısını veriyor (R4) |
| I | Ton ayrımı testinin iddiası | Metin tokeni `n` ile başlamayan piller **tam altı**; yalnız onlar arasında 26 derece aranıyor, token çiftleri benzersiz olmalı (C6, R10/2) |
| J | Bugünkü iki nötr çift | `iade` `n800/n100/n300`, `gonderildi` `n600/n150/n200` (R10/2) |
| K | `isResale` kaydının raporu | Aylık rapor satış kümesini `!c.isResale` ile süzüyor, devir fabrikanın satışı sayılmıyor (R5/4) |
| L | Süzgecin durumu | `listFilter` yerel durum; seçenek listeden kalkınca seçim düşmüyor, `filterFn` süzmeye devam ediyor (R12/2) |
| M | Süzme ile gruplamanın sırası | Süzme kancada, "Firmaya Göre Grupla" tekilleştirmesi sonra; sayı makina kaydı sayar (R11/2) |
| N | `SettingsMusteri`'nin kökü | Tek `KartBolum` döndürüyor; ikinci kart fragment gerektirir (R2/2) |
| O | `Customers`'ın ayar erişimi | `appSettings` prop'u zaten geçiyor, yeni prop gerekmez |
| P | Panelin kilit alanı | `AYAR_KILITLI.musteri` = "Müşteri Görünümü"; yeni kilit alanı gerekmez (C3) |

### QA turunda verilen kararlar (2026-12-16)

**Bloklayıcı**

1. **Ölçüt `faturaTarihi.js`'e taşındı** (R5, R5/3, AC-17) — *neden:* `musteriDurumu.js` hiçbir şey içe almayan saf modül ve `satirDurumu` boolean'larını çağırandan alıyor.
2. **Ay doğrulayıcısı yazılır** (R3/2, AC-3) — *neden:* uygulamada ay yüklemi yok ve emsal hiç doğrulamıyor, kopyalanacak kural bulunmuyor.
3. **Sütun açıkça ayıklanır** (R1/3, AC-2) — *neden:* `...rest` yolunda boş sütun gövdeye `null` sızdırır ve sunucu karşılaştırmasını bozar.

**Önemli**

4. **İkinci el devir ölçüte girmez** (R5/4, AC-23) — *neden:* aylık rapor devri satış saymıyor; kesilmeyecek faturayı hatırlatmak aracı gürültüye boğar.
5. **Eşik boşalınca süzgeç düşer** (R12/2, AC-24) — *neden:* başka bilgisayardan temizlenen eşikte kullanıcı seçimsiz ve boş bir liste görürdü.
6. **Ton ayrımı listesine eklenmez** (C6, AC-21) — *neden:* test renkli pil sayısını tam altı diye sabitliyor, nötr pil o kümeye girmiyor.
7. **Token üçlüsü adıyla seçildi** (R10/2) — *neden:* iki nötr çift kullanımda; üçüncüsü yazılmazsa ya benzersizlik ya altı iddiası kırılır.
8. **Tek harita kuralı korunur** (R9/2) — *neden:* hücre, süzgeç ve sayı aynı kaynaktan okumazsa ayrışır; 0106 kuralı bu yüzden kondu.
9. **Gruplu görünüm yazıldı** (R11/2, AC-25) — *neden:* sayı makina sayar, liste firma satırı çizer; yazılmazsa kusur sanılır.

**Küçük**

10. **R4 açıklık için** (R4) — *neden:* eşleme işlevsel olarak zorunlu değil, varsayılan aynısını veriyor.
11. **İki ayrı emsal** (R1/4) — *neden:* düz metin JSON ayrıştırıcısından geçerse değer okunamaz.
12. **Ayrı sütunun gerekçesi** (R1/5) — *neden:* daha ucuz yolun neden seçilmediği yazılmazsa sonraki tur aynı soruyu sorar.
13. **Fragment gerekir** (R2/2) — *neden:* atlanınca ikinci kart birincinin içine girer.
14. **Sayıların kaynağı düzeltildi** (ölçüm G) — *neden:* "ham liste" App'teki `rawCustomers` ile karışıyordu; dizi çöp süzülmüş canlı dizidir.

### QA turu karar kaydı (2026-12-16)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Ölçütün yeri | R5, R5/3, AC-17 |
| 2 | Bloklayıcı | Ay doğrulayıcısı | R3/2, AC-3 |
| 3 | Bloklayıcı | Açık ayıklama | R1/3, AC-2 |
| 4 | Önemli | İkinci el devir | R5/4, AC-23 |
| 5 | Önemli | Süzgecin düşmesi | R12/2, AC-24 |
| 6 | Önemli | Ton ayrımı listesi | C6, AC-21 |
| 7 | Önemli | Token üçlüsü | R10/2 |
| 8 | Önemli | Tek harita | R9/2 |
| 9 | Önemli | Gruplu görünüm | R11/2, AC-25 |
| 10 | Küçük | Sunucu eşlemesi | R4 |
| 11 | Küçük | İki emsal | R1/4 |
| 12 | Küçük | Ayrı sütunun gerekçesi | R1/5 |
| 13 | Küçük | Fragment | R2/2 |
| 14 | Küçük | Sayıların kaynağı | Ölçüm tablosu G |

**QA turunda teşhis aynen durdu, ölçütün yeri ve pilin tonu değişti (2026-12-16).** Çekirdek kararlar, eşik boşken kapalı kuralı ve kapsam dışı listesi aynen geçerli. Üç ağır bulgu işi değiştirdi: (1) R5 ölçütü `musteriDurumu.js`'e koyuyordu, oysa o modülün **tek bir `import` satırı yok** ve `satirDurumu` kendi boolean'larını (`borclu`, `iadeEdildi`) çağırandan alıyor; ölçüt `faturaTarihi.js`'e taşındı (R5, R5/3). (2) Ay doğrulayıcısı uygulamada **yok**: `gecerlilik.js`'te ay yüklemi bulunmuyor ve emsal gösterilen gider yürürlük ayı değeri hiç doğrulamadan yazıyor, yani R3 kopyalanacak bir kural göstermiyordu (R3/2). (3) Yeni ayar sütunu okuma yolunda açıkça ayıklanmazsa `...rest` ile gövdeye `null` olarak girer ve sunucu karşılaştırmasını bozar (R1/3). Yanında üç sonuç yazılı hâle geldi: ikinci el devir kaydı ölçüte girmez (R5/4), eşik boşalınca seçili süzgeç düşer (R12/2) ve pilin token üçlüsü adıyla seçildi (R10/2), çünkü ton ayrımı testi renkli pil sayısını tam altı diye sabitliyor (C6).

### Plan turunda verilen kararlar (2026-12-16)

| # | Karar | Gerekçe | İşlendiği yer |
|---|---|---|---|
| 15 | `satirDurumu`'nun dönüşüne `faturaTarihiEksik: true` anahtarı yalnız seçenek doğruyken yazılır, iadede asla | Seçenek yokken çıktı birebir (C1); hücre, süzgeç ve sayı tek haritadan okur (R9/2) | R9, R9/2 |
| 16 | Ay doğrulayıcısının yıl penceresi 2000–2100, adlı sabitlerle | "0202-05" gibi klavye ara değerlerini reddeder, gelecek ay serbest kalır (R3) | R3/2 |
| 17 | AC-3 ekranda kayıtlı bozuk değerden ölçülür | jsdom `type="month"` alanına geçersiz değer sokulamıyor (değeri boşaltıyor); doğrulayıcı ayrıca saf testle | AC-3 |
| 18 | Süzgecin düşmesi `useEffect` ile `setListFilter("all")` (Finans `izinliAraliklar` deseni) | Spec "Hepsi'ne döner" diyor; türetilmiş koruma eşik yeniden girilince eski seçimi diriltirdi | R12/2, AC-24 |
| 19 | Kıyas dosyası `tests/fatura-tarihi-eksik-0186-kiyas.test.js` jsdom pragmasıyla gerçek `Customers` ve gerçek App'i çizer | Seçenek sayıları ve gövde gerçek ekrandan ölçülür; dosya adı DoD'deki gibi | C1, AC-20 |
| 20 | Kanıt eşlemesinin onay satırı plan onayına dayanır: "Takım Yöneticisi · 2026-12-16 · spec 0186 R2, R10, R11" | Onay satırı yalnız Takım Yöneticisi onayıyla yazılır; plan bu onayla kabul edildi | Definition of Done |
| 21 | Pil tonu spec'teki gibi (`n700` / `n200` / `n400`); ölçüldü: metin aydınlık 8,40 / karanlık 7,23, kenar aydınlık 2,08 / karanlık 2,29 | Karanlık zemin "KALIP SİPARİŞ VERİLDİ" pilinin kenar rengiyle aynı; ayrımı kenar ve metin tonu sağlıyor | R10/2, C6 |
| 22 | Ölçütün satış tarihi `satisOlayTarihi`'nden okunur (makinada `installDate`) | 0184'ün tek okuma yolu | R5 |
| 23 | Yeni ayar alanı önceki "yeni ayar alanı yok" bekçilerinde `tests/fixtures/0186-yeni-ayar.js` ile ayıklanır | Bekçiler `AYAR_ALAN_SEKMELERI`'ni sabitliyor; iddia başka hiçbir alan eklenmediği olarak sürer | C3, AC-22 |

---

## Requirements

### Ayar

- **R1.** Yeni ayar **`appSettings.faturaTarihiEsikAy`** (TEXT, `"YYYY-AA"`): `app_settings` sütunu, dört nokta kuralı, **koşullu okuma** (boşken gövdede anahtar yok; `cinsSirasi` emsali). Boşaltılınca değer `undefined` yazılır, anahtar **silinmez** (0091 R24/4: silinen anahtar birleştirmede sunucudaki eski değeri ezemez).
- **R1/2.** App yükleme yolu alanı gövdeden **açıkça** alır (0091 dersi: yayılım bellekteki bayat değeri korur ve sonraki kayıt onu geri yazar).
- **R1/3.** **Sütun okuma yolunda açıkça ayıklanır** ve yalnız doluyken gövdeye yazılır. Ölçüm: `app_settings` okuması koşullu okunan beş sütunun (`maliyetAyarlari`, `fiyatAyarlari`, `cinsSirasi`, `vergiAyarlari`, `uretimdeOlmayanModeller`) hepsini açıkça ayıklayıp koşullu yayıyor; ayıklanmayan her sütun `...rest` ile gövdeye giriyor ve boşken **`null`** oluyor (bugün `kaseResmi` böyle). `null` ile yokluk farkı bu kod tabanının en pahalı dersi (0071 R27, 0078 C4): `null` taşıyan gövdeyi sunucu karşılaştırması "değişmiş" görür ve sekmesi kısıtlı kullanıcı her kayıtta 403 alır.
- **R1/4.** **İki ayrı emsal:** koşullu yazma `cinsSirasi`'ndan (boşken sütun NULL), düz metin okuma `kaseResmi`'nden (değer `json()`'dan geçirilmez ve okumada `parseJsonCol` çağrılmaz; çağrılırsa `"2026-01"` ayrıştırılamaz).
- **R1/5.** Ayar neden `musteriSutunlari` nesnesinin içine konmuyor: ölçüm, o panelin `save`'inin nesneyi sabit anahtar listesinden yeniden kurduğunu gösterdi (`for (const { key } of ALANLAR) temiz[key] = …`), yani oraya yazılan bir metin ilk kayıtta düşerdi. Ayrı sütunun bedeli dört nokta artı yükleme yoludur ve bilinçli ödenir.
- **R2.** Panel: Ayarlar › Uygulama › **Müşteri Görünümü**'ne ikinci `KartBolum` ("Fatura Tarihi Takibi"), içinde `AyInput` (0173'ün tek ay bileşeni), ipucu ve Kaydet. Alan boş bırakılabilir; boşken ipucu özelliğin kapalı olduğunu söyler.
- **R2/2.** `SettingsMusteri` bugün kök olarak **tek `KartBolum`** döndürüyor; ikinci kart kök bir parça (fragment) gerektirir. Birinci kartın başlığı, açıklaması ve kaydetme yolu değişmez.
- **R3.** Doğrulama: değer takvimde geçerli bir ay olmalı. Gelecek ay serbesttir (özellik ileriye dönük açılabilir). Geçersiz değer kaydı engeller ve nedeni alanın altında yazılır.
- **R3/2.** **Ay doğrulayıcısı yeni yazılır ve yeri ölçütle aynı yaprak modüldür** (`faturaTarihi.js`). Ölçüm: `gecerlilik.js`'te yalnız `gecerliGunMu` var, ay yüklemi yok; emsal gösterilen gider yürürlük ayı değeri `form.yururlukAy || null` ile **doğrulamadan** yazılıyor, yani kopyalanacak bir kural yok. `AyInput` bir `type="month"` alanı olduğu için klavyeyle "0202-05" gibi ara değerler girilebiliyor (0131 triyajında aynı sınıf yaşandı). Kural: `^\d{4}-(0[1-9]|1[0-2])$` artı makul yıl penceresi; hata metni adlı sabit. Kayda sızmış bozuk bir değer listeyi bozamaz, çünkü R5/2 biçimsiz eşikte ölçütü `false` yapar.
- **R4.** Sunucu: `AYAR_ALAN_SEKMELERI.faturaTarihiEsikAy = ["settings"]`, **açıklık için** yazılır. Ölçüm: haritada olmayan alan `AYAR_VARSAYILAN_SEKMELER`'e düşüyor ve o da aynısını veriyor (0091'in kendi notu bunu söylüyor), yani eşleme işlevsel olarak zorunlu değil ve unutulması davranışı değiştirmez. Yeni eylem izni yoktur; Ayarlar sekmesi olan her kullanıcı değiştirir (`musteriSutunlari` emsali).

### Ölçüt

- **R5.** **Tek okuma yolu `faturaTarihiEksikMi(musteri, esikAy)`, yeri `src/lib/faturaTarihi.js`'tir.** Dört şart birden tutmalı:
  1. satış tipi faturalı (0184'ün `faturaTarihiAcikMi` kapısı; boş tip Faturalı Yurtiçi sayılır),
  2. satış tarihi (`installDate`) eşik ayının ilk gününden küçük değil,
  3. `faturaTarihi` boş ya da takvimde geçersiz,
  4. kayıt ikinci el devir değil (`isResale`, R5/4).
- **R5/2.** Eşik boş ya da biçimsizse, kaydın satış tarihi boş ya da biçimsizse ölçüt **`false`** döner. Tarihsiz kayıt eksik sayılmaz (hangi tarafa düştüğü bilinemez).
- **R5/3.** **Ölçüt `musteriDurumu.js`'e KONMAZ.** Ölçüm: o modülün tek bir `import` satırı yok ("Saf modül (0106 R25): React almaz, saat okumaz, veri yazmaz") ve kontrast testi onu doğrudan içe alıyor; ölçüt oraya konsa modül `faturaTarihi.js`'i, o da `gecerlilik.js` ile `satisTipi.js`'i çekerdi. Üstelik `satirDurumu` kendi deseninde boolean'ları (`borclu`, `iadeEdildi`) **çağırandan** alıyor. Bu yüzden ölçüt kapının, doğrulayıcının ve uyarıların zaten yaşadığı `faturaTarihi.js`'te durur; `musteriDurumu.js` yalnız pili ve `satirDurumu`'nun `faturaTarihiEksik` **boolean** seçeneğini alır.
- **R5/4.** **İkinci el devir kaydı ölçüte girmez.** Ölçüm: aylık rapor satış kümesini `canliMusteriler.filter(c => !c.isResale && …)` ile kuruyor, yani devir fabrikanın satışı sayılmıyor; devir kaydının fatura tarihi de boş olacağı için eşikten sonraki her devir "eksik" görünürdü. Kesilmeyecek bir faturayı hatırlatmak aracı gürültüye boğar ve pil ciddiye alınmaz.
- **R6.** Ölçüt tek yerdedir; ekranlar "fatura tarihi var mı" karşılaştırması yazmaz (tarama, gerekçeli istisnalar tam yollu).
- **R7.** İadesi olan makina ölçüte girmez: 0171 R30 gereği o satır yalnız iade pilini taşır ve süzgece de girmez.
- **R8.** Faturasız satış hiçbir zaman eksik sayılmaz (0184 R22: o kayıtlarda alan çizilmiyor).

### Pil ve süzgeç

- **R9.** `satirDurumu` yeni seçenek **`faturaTarihiEksik`** (boolean) alır ve pili listenin **sonuna** ekler. Seçenek verilmezse çıktı spec öncesiyle birebir aynıdır (C1).
- **R9/2.** **Tek harita kuralı korunur** (0106 Karar 36: "satır başına durum tek haritada; hücre, süzgeç ölçütü ve süzgeç sayısı onu okur"). Ölçüt satır durumu haritasının (`satirDurumlari`) içinde hesaplanır ve hücre, süzgecin `filterFn` dalı ile seçeneğin sayısı aynı haritadan okur; ikinci bir küme kurulmaz. Yoksa aynı soru iki kaynaktan cevaplanır ve hücre ile sayı ayrışır (bu ekranda daha önce yaşandı, kural o yüzden kondu).
- **R10.** Pil **nötr tonludur** (renk bütçesi dolu, 0106 AC-24: altı renkli pil var) ve var olan iki nötr tondan ayırt edilebilir; metni tek sabit ("FATURA TARİHİ GİRİLMEDİ"), `PILLER` sözlüğünde.
- **R10/2.** **Token üçlüsü adıyla seçilir:** metin `n700`, zemin `n200`, kenar `n400` (üçü de `theme.js`'te tanımlı olmalı, 0030 kuralı). Ölçüm: bugünkü iki nötr çift `iade` `n800/n100/n300` ve `gonderildi` `n600/n150/n200`; token çiftinin benzersiz olması kontrast testinin iddiası, renkli bir çift seçmek ise "tam altı renkli pil" iddiasını kırar ve Takım Yöneticisi kararı gerektirir. Üç gri pil yan yana duracağı için ayrımı kenar ve metin tonu sağlar.
- **R11.** Süzgeç birinci çubuğa, "Teslim Bekleyenler"in yanına girer: yalnız müşterilerde (`isCustomer`), **yalnız eşik doluyken**, sayısıyla birlikte; sayı bileşenin canlı müşteri dizisinden hesaplanır (arama ve öteki süzgeçlerden bağımsız, `TESLIM_SUZGECI` emsali); seçilince sayfa 1'e döner ve `filterFn`'in yeni dalı aynı haritayı okur (R9/2).
- **R11/2.** **Gruplu görünümde sayı ile satır sayısı ayrışır:** süzme kancadan önce, "Firmaya Göre Grupla" tekilleştirmesi sonra çalıştığı için sayı **makina kaydı** sayar, liste firma başına tek satır çizer ve temsilci satır başka bir makina olabilir (o satırda pil görünmez). Bu bugünkü bütün pillerde ve süzgeçlerde aynıdır, yeni bir kusur değildir; yazılı olmazsa kapanışta "sayı üç diyor ama iki satır var" diye kusur sanılır.
- **R12.** **Eşik boşken** pil çizilmez, süzgeç seçeneği listede yoktur ve hiçbir sayı hesaplanmaz (boşuna geçiş yok).
- **R12/2.** **Eşik boşalınca seçili süzgeç düşer:** `listFilter` yeni değerdeyken eşik temizlenirse süzgeç "Hepsi"ne döner (Finans'ın `izinliAraliklar` korumasının deseni). Ölçüm: `listFilter` yerel durumdur ve R12 yalnız seçeneği listeden kaldırır; başka bir bilgisayar eşiği temizlediğinde yoklama veriyi yeniler, seçenek kaybolur ama `filterFn` görünmeyen ölçütle süzmeye devam eder ve kullanıcı hiçbir seçimin işaretli olmadığı boş bir liste görür. Sekme değişince bileşen yeniden kurulduğu için tek açık yol budur.
- **R13.** İkinci çubuk (satış tipi süzgeci, 0165) değişmez; iki süzgeç birlikte çalışır.

### Değişmeyenler

- **R14.** Fatura tarihi alanının kendisi, 0184'ün mali tarih zinciri (ciro, KDV, alacak yaşı, Finans, aylık rapor, Kâr ve Vergi) ve dışa aktarma değişmez.
- **R15.** Kayıt gövdesi değişmez: bu iş hiçbir müşteri kaydına yazmaz, göç yoktur.
- **R16.** Bayiler ekranı (`SimpleDealers`) değişmez.
- **R17.** Servis, Extra Kalıp ve yedek parça kayıtlarının fatura tarihi bu işte okunmaz (X4).

---

## Constraints

### Uyulması zorunlu

- **C1.** **Eşik girilmemiş veride bütün çıktılar spec öncesiyle birebir aynıdır** ve bu altın dosyayla gösterilir (`tests/fixtures/0186-once.json`, spec öncesi koddan): müşteri listesinin satır pilleri, süzgeç çubuğunun seçenekleri ve sayıları, kaydedilen gövde.
- **C2.** Ölçüt tek yerdedir (R6) ve salt okunurdur: hiçbir kayda yazmaz, hiçbir hesaba girmez.
- **C3.** Yeni veri alanı yalnız ayardır; yeni kayıt alanı, yeni izin, yeni veri bölümü, yeni kilit alanı ve göç yoktur. Sunucuda tek değişiklik ayar alanı eşlemesidir (R4).
- **C4.** **Salt görünüm:** rakam, rapor, vergi ve çıktı tarafı ölçütü okumaz (tarama; `printTemplates.js`, `giderRaporu.js`, `aylikRapor.js`, `SettingsExport.jsx` yeni adları içe almaz).
- **C5.** Kullanıcıya görünen bütün metinler Türkçedir ve adlı sabitlerden okunur.
- **C6.** Yeni pilin tonu karanlık temada da ayırt edilir. **Üç şart ayrı ayrı:** (1) token çifti benzersizdir, (2) üç token `theme.js`'te tanımlıdır (0030 kuralı), (3) `KONTRAST_0030`'a bir satır (iki temada WCAG AA) ve kenarlı olduğu için `KENAR_0030`'a bir satır eklenir. **Ton ayrımı listesine eklenmez:** ölçüm, o testin metin tokeni `n` ile başlamayan pilleri sayıp **tam altı** olduğunu iddia ettiğini ve yalnız onlar arasında 26 derece aradığını gösterdi; nötr pil o kümeye girmez, renkli bir seçim ise iddiayı doğrudan kırar.

### KAPSAM DIŞI

- **X1.** Eski kayıtlara toplu fatura tarihi girme aracı — *neden:* Takım Yöneticisi eskileri doldurmayacağını söyledi; eşik tam bu yüzden var.
- **X2.** Aylık rapora ya da Finans'a "fatura tarihi girilmemiş n satış" uyarısı — *neden:* bu iş bir liste aracıdır; rapora girmek C4'ü bozar, istenirse ayrı iş.
- **X3.** Bayiler ekranında aynı pil ve süzgeç — *neden:* fatura tarihi makina satışının alanı, bayi kaydının değil.
- **X4.** Servis, Extra Kalıp ve yedek parça kayıtlarının fatura tarihi eksikliği — *neden:* 0184 alanı dört kayıt türüne ekledi, ama bildirilen ihtiyaç müşteri listesi; o üç tür kendi ekranlarında yaşıyor ve ayrı iş.
- **X5.** Eşikten önceki eksik kayıtların ayrı bir sayıyla gösterilmesi — *neden:* eşiğin amacı onları hiç saymamak.
- **X6.** Fatura tarihini zorunlu alan yapmak (kaydı engellemek) — *neden:* fatura satıştan sonra kesiliyor; kaydı engellemek satışı giremez hâle getirir.
- **X7.** Eksik kayıtlar için hatırlatma bildirimi ya da Anasayfa kartı — *neden:* istenen liste pili ve süzgeci; Anasayfa'ya kart eklemek ayrı karar.

---

## Acceptance Criteria

- **AC-1.** Ayarlar › Uygulama › Müşteri Görünümü panelinde "Fatura Tarihi Takibi" kartı ve ay alanı vardır.
- **AC-2.** Alan boş kaydedilince ayar gövdede yoktur (anahtar yazılmaz, `null` da değil; sütun okuma yolunda açıkça ayıklanır, R1/3) ve özellik kapalıdır.
- **AC-3.** Takvimde olmayan ay (ör. `"2026-13"`, `"0202-05"`) kaydı engeller ve nedeni alanın altında adlı sabitten yazılır (R3/2); kayda sızmış bozuk bir değerde ölçüt `false` döner ve liste bozulmaz.
- **AC-4.** Gelecek bir ay kabul edilir.
- **AC-5.** Ayar kaydedilip uygulama yeniden yüklendiğinde değer korunur (yükleme yolu, R1/2).
- **AC-6.** Eşik doluyken, eşik ayından sonra satılmış, faturalı tipli ve fatura tarihi boş müşterinin satırında "FATURA TARİHİ GİRİLMEDİ" pili görünür.
- **AC-7.** Aynı müşteri birinci süzgeç çubuğundaki yeni seçenekle süzülür ve seçeneğin sayısı onu içerir.
- **AC-8.** Fatura tarihi girilmiş müşteride pil yoktur ve süzgece girmez.
- **AC-9.** Eşik ayından **önce** satılmış, fatura tarihi boş müşteride pil yoktur ve süzgece girmez.
- **AC-10.** Faturasız satış tipli müşteride pil yoktur (fatura tarihi boş olsa da).
- **AC-11.** Satış tarihi boş müşteride pil yoktur.
- **AC-12.** İadesi olan müşteri yalnız iade pilini taşır ve süzgece girmez (R7).
- **AC-13.** Eşik boşken pil çizilmez, süzgeç seçeneği listede yoktur ve satır durumu spec öncesiyle birebir aynıdır.
- **AC-14.** Yeni süzgeç yalnız Müşteriler listesinde vardır; Bayiler'de yoktur.
- **AC-15.** Yeni süzgeç seçilince sayfa 1'e dönülür ve satış tipi süzgeciyle birlikte çalışır.
- **AC-16.** Süzgecin sayısı arama kutusundan ve öteki süzgeçlerden etkilenmez.
- **AC-17.** Ölçüt tek yerdedir (`faturaTarihi.js`) ve `src/components` altında ikinci bir kopyası yoktur (tarama); `musteriDurumu.js` hiçbir modülü içe almaz (saf modül özelliği korunur, R5/3).
- **AC-18.** Rapor, Finans, dışa aktarma ve yazdırma dosyaları yeni ölçütü içe almaz (tarama, C4).
- **AC-19.** Müşteri kaydının gövdesi değişmemiştir (gerçek App ile ölçülür) ve göç yoktur.
- **AC-20.** Eşik girilmemiş veride müşteri listesi, süzgeç seçenekleri ve kaydedilen gövde spec öncesiyle birebir aynıdır (altın `0186-once.json`).
- **AC-21.** Yeni pilin token çifti benzersizdir, üç token `theme.js`'te tanımlıdır ve pil `KONTRAST_0030` ile `KENAR_0030` tablolarında iki temada WCAG AA sağlar; ton ayrımı listesi altı renkli pilde kalır (C6).
- **AC-22.** Yeni izin, yeni veri bölümü ve yeni kilit alanı eklenmemiştir (tarama).


**QA turunda eklenen kriterler (2026-12-16)**

- **AC-23.** İkinci el devir kaydında (`isResale`) pil yoktur ve süzgece girmez, fatura tarihi boş ve satış eşikten sonra olsa da (R5/4).
- **AC-24.** Yeni süzgeç seçiliyken eşik temizlenirse süzgeç "Hepsi"ne döner; liste boş kalmaz ve seçimsiz bir çubuk görünmez (R12/2).
- **AC-25.** Süzgecin sayısı makina kaydı sayar; gruplu görünümde satır sayısı daha az olabilir ve temsilci satırda pil görünmeyebilir (R11/2, bugünkü pillerle aynı davranış).

---

## Definition of Done

- [x] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var.
- [x] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [x] Saf ve tarama testleri `tests/fatura-tarihi-eksik-0186.test.js`'te; ekran kriterleri `tests/ui/fatura-tarihi-eksik-0186.test.jsx`'te (gerçek `Customers` ve `Settings` ile); gövde kriteri `tests/ui/fatura-tarihi-eksik-0186-app.test.jsx`'te; kıyas `tests/fatura-tarihi-eksik-0186-kiyas.test.js`'te.
- [x] `CLAUDE.md`'ye bu işin bölümü eklendi: ayarın yeri ve adı, **dört şartlı** ölçüt ve ölçütün `faturaTarihi.js`'te durduğu (`musteriDurumu.js`'in saf modül özelliği), eşik boşken kapalı kuralı, pilin nötr token üçlüsü ve ton ayrımı listesine girmediği.
- [x] **Görsel kanıt** eklendi (`docs/evidence/0186-piksel-raporu.json`) ve kapanışta taban raporu (`docs/evidence/0186-taban-piksel-raporu.json`) bugünkü kodla üretildi; eşiği girilmemiş ekranlarda sıfır piksel fark beklenir, yeni pil ve süzgeçli ekranlar `beklenen: "degisti"` + onay satırıyla kaydedildi ve kapanışta `ayni`ye çevrildi.
- [x] Sürüm notu yazıldı: **önce sunucu bilgisayarı**; eşik girilene kadar hiçbir şey değişmez; eşik girildiğinde o aydan sonraki faturalı satışlardan fatura tarihi boş olanlar listede işaretlenir.
- [x] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [x] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [x] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 3 | QA turu, plan turu (Karar 15–23) |
| **Düzeltme turu sayısı** | 1 | triyaj (1 bulgu) |
| **Bulgu gerçek/gürültü oranı** | 1 / 0 | satış tarihi denetimi testsizdi: denenen iki biçimsiz değer dize karşılaştırmasıyla da false çıkıyordu (M5 kaçıyordu) |
| **Regresyon sayısı** | 0 | |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** Bir geçerlilik denetimini sınayan test, denetim kaldırılınca da aynı sonucu veren girdiler seçmemeli: biçimsiz tarih eşikten önceye düşüyorsa dize karşılaştırması onu zaten eler. Denetimin tek başına belirleyici olduğu girdi (anahtarı hiç olmayan kayıt, eşikten sonraya düşen geçersiz gün) testte bulunmalı. İkinci ders: "yeni ayar alanı yok" bekçileri bir ayar eklendiğinde zincirle (`0186-yeni-ayar.js`) güncellenir, iddia gevşetilmez.
