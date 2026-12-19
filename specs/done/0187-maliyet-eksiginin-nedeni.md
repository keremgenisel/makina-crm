# 0187 — Maliyet eksiğinin nedeni görünür olur

| | |
|---|---|
| **Durum** | Tamamlandı: commit `6b3f5a22`; plan `specs/done/0187-uygulama-plani.md` |
| **Revizyon** | 3 (2026-12-19 QA turu; plan turu Karar 16–23; triyaj AC-23 metni) |
| **QA turu** | 2026-12-19: 15 bulgu (3 Bloklayıcı / 7 Önemli / 5 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (`setOzeti`'nin eksik sayacının yalnız katalogda olmayan bileşeni saydığı, maliyetin dört yoldan çözülemediği, `maliyetYok` dalında malzeme nedeninin "kataloğda yok" olduğu) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi (2026-12-19, plan turu önerileri kabul edildi) |
| **Çekirdek kararlar** | Analistin önerisi, onay bekliyor: (1) özet satırı nedeni ayırır, (2) maliyetin çözülememe nedeni okuma anında taşınır, (3) silinmiş parçanın kit satırı model kartında görünür ve elle temizlenir, (4) silme anında otomatik temizlik yapılmaz |
| **Etkilenen alanlar** | `src/lib/makinaStandartMaliyet.js` (kit satırının nedeni, kırılım sayacı), `src/lib/urunAgaci.js` (eksik nedeninin tek okuyucusu, `MALIYET_EKSIK` sözlüğü, `setOzeti`'nin bölünmüş sayacı), `src/components/maliyet/ModelMaliyetleri.jsx` (özet ve döküm satırı), `src/components/ModelsManager.jsx` (kit satırının rozeti ve toplu kaldırma), `src/components/PartManager.jsx` (setin eksik ibaresi, QA turu B1) |
| **Bağımlı spec'ler** | 0088 (Makina Maliyeti ekranı ve `modelMaliyeti`), 0163 (kit çözücüsü, `kaynak` alanı ve düşen satır), 0121 (set içeriği ve `setOzeti`), 0135 (maliyet kalemleri), 0132 (malzeme kalemi), 0138 (eski biçimli kalem), 0123 (bileşen olan parçanın silme koruması), 0136 (donmuş parti görüntüsü ve çağrı sayısı testi), 0091 (`URETIM_METIN`: ekran metinleri tek yerde, karar motordan), 0148 (eksik nedeninin emsali: `malzemeEksikleri`), 0157 (döviz işlem kalemi ve elle döviz maliyet), 0159 (tutarı boş işlem kalemi), 0097 (tarihli okuma ve boşaltma kaydı), 0106 (ekranda durum dizesi karşılaştırması yasağı), 0176 (satır içi işlem düğmesi) |

---

## Intent

Takım Yöneticisi bir kullanıcı videosu iletti (2026-12-18). Kullanıcı Parça/Yedek Parça kataloğundan bazı parçaları **bilerek** silmiş; Makina Maliyeti ekranında altı modelin hepsinde aynı satır duruyor:

> eksik · 6 parçanın maliyeti yok

Kullanıcı videoda parçaları sildiğini söylüyor. Ekran ise silmeden hiç söz etmiyor, maliyetten söz ediyor. Takım Yöneticisi bu çelişkiyi görüp sordu: uyarı susturulsun mu, yoksa parça silinince kitleri yenileyen bir düğme mi olsun?

Ölçümde çıkan sonuç ikisi de değil. **Motor nedeni doğru tespit ediyor, ekran onu yok sayıyor.**

Uygulama kit satırının neden eksik olduğunu iki değerle ayırt ediyor (`neden: "parcaYok" | "maliyetYok"`), ama model listesindeki özet satırı nedeni hiç okumadan koşulsuz "maliyeti yok" yazıyor. Kullanıcı modelin detayını açmadığı için yalnız bu cümleyi görüyor; detayı açsa satırların yanında "parça silinmiş ya da yok" yazdığını görecekti.

İkinci bir kök neden daha var. Maliyetin çözülememesinin **dört ayrı sebebi** var ve dördü de tek cümleye ("maliyeti girilmedi") iniyor. İkisi doğrudan silmeyle ilgili: bir parça çöpe atılınca onu bileşen olarak taşıyan setin maliyeti düşüyor, bir malzeme çöpe atılınca onu kullanan parçanın maliyeti düşüyor. Her iki durumda da kitteki satır kendisi duruyor; eksik olan onun altındaki bağ. Ekran bunu söylemiyor.

Yani bu iş bir **teşhis işidir**: hesap doğru, uyarı yerinde, kusur uyarının ne dediği. Uyarıyı susturmak yanlış olur, çünkü eksik satırın tutarı sıfır sayılıyor; uyarı kalkarsa model maliyeti gerçekte olması gerekenden düşük görünür ve o rakamla fiyat verilir.

### Ölçüm tablosu

Bütün ölçümler `3956b25a` (v3.70.0) üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Kit satırının eksik nedeni | `modelMaliyeti` (`makinaStandartMaliyet.js:210-216`) satıra `eksik` ve `neden` yazar: parça canlı katalogta yoksa `"parcaYok"`, maliyeti çözülemiyorsa `"maliyetYok"` |
| B | Sayaç | `eksikSayisi: kit.filter(r => r.eksik).length` (satır 233) **iki nedeni birden toplar**, kırılım yok |
| C | Model listesindeki özet satırı | `ModelMaliyetleri.jsx:108`: `` `eksik · ${m.eksikSayisi} parçanın maliyeti yok` `` — koşulsuz, nedeni okumaz |
| D | Döküm (detay) satırı | `ModelMaliyetleri.jsx:40`: `r.neden === "parcaYok" ? "parça silinmiş ya da yok" : "maliyeti girilmedi"` — ayrım **yalnız burada** |
| E | Maliyetin null olma sebepleri | `parcaMaliyetKurus` (`urunAgaci.js:170-186`) dört yoldan null döner: set bileşeni kataloğda yok, malzeme kalemi çözülemiyor, eski biçimli kalem (satır 179), elle maliyet boş |
| F | Set dalı | `setOzeti` (satır 201-212): bileşen canlı haritada yoksa `eksik++`, dönüş `maliyetK: null` ve `eksik` sayısı **zaten var** |
| G | Malzeme dalı | `maliyetKalemleriOzeti(kalemler, malzemeKat, tarih)` malzeme çözülemezse `toplamK: null` ve `malzemeEksik` döner (0135) |
| H | Çöpteki bileşen | `setKatalogu` / `parcaHaritasi` yalnız canlı parçaları alır (`!p.deletedAt`), yani **çöpe atılan bileşen kataloğda yok sayılır** |
| I | 0123'ün koruması | Sette bileşen olan parça **kalıcı** silinemez, **çöpe atılabilir**; çöpe atma onayı kullanımı söyler ama maliyet etkisini söylemez |
| J | Kit çözücüsünün bilgisi | `kitCozucuKur` (`urunAgaci.js:659-681`) her satıra `kaynak` yazar: `"kimlik"` / `"ad"` / `"yok"`. `modelMaliyeti` `kaynak`'ı **okumaz, atar** |
| K | Model kartının kit satırı | `ModelsManager.jsx:282` yalnız `row.ad` (kayıttaki ad kopyası) yazar; parçanın canlı olup olmadığını söylemez. `parts` prop'u zaten var (satır 47) |
| L | Parti Hesabı | `PartiHesabi.jsx:126` yalnız "eksik" yazar; sayı ve neden yok |
| M | Donmuş parti (0136) | Kapanış görüntüsü `eksikSayisi` saklar (satır 481-491), **neden saklamaz**; kapanmış partide kırılım geriye dönük üretilemez |
| N | Metinleri iddia eden testler | `kit-yetim-0163.test.js`, `ui/kit-yetim-0163.test.jsx`, `ui/makina-maliyeti-0088.test.jsx` |

### QA turunda ölçülenler (2026-12-19)

Bütün ölçümler yine `3956b25a` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | `setOzeti`'nin `eksik` sayacı | **Üç** nedenle artıyor (`urunAgaci.js:201-212`): bileşen canlı katalogda yok, bileşen katalogda ama kendisi set (0121'in özyineleme yasağı), bileşen katalogda ve kendi maliyeti çözülemiyor (R4/5) |
| B | Sayacın bugünkü ibaresi | `setEksikMetni` (`urunAgaci.js:770`) "n bileşenin maliyeti yok; setin maliyeti girilmedi sayılır." diyor, yani "kataloğda yok" cümlesi parça kartıyla çelişirdi (R4/5) |
| C | Sayacın okuyucuları | İki yer: `PartManager.jsx:192` ve motorun kendisi; bölmek güvenli (R4/5) |
| D | `maliyetKalemleriOzeti`'nin null koşulu | `!satirlar.length \|\| malzemeEksik \|\| eskiKalem \|\| islemEksik \|\| !katkili.length` (`urunAgaci.js:141`), yani 0157'nin döviz işlem kalemi ve 0159'un tutarsız kalemleri de null yapıyor (R4) |
| E | Elle maliyetin döviz dalı | `bugunkuKurus` (`satır 153`) dolu maliyette kur ya da para birimi çözülemezse null döner (0157) (R4) |
| F | Malzeme dalının nedeni | `malzemeOzeti` (`malzeme.js:265-283`) `eksik` dizisini Türkçe ifadelerle döndürüyor; metin yeniden yazılmaz, taşınır (R4) |
| G | Dallanma sırası | `tekilMaliyetKurus`'ta eski kalem denetimi malzeme dalından **önce** (`urunAgaci.js:179-180`): set → eski kalem → malzeme → elle (R4/2) |
| H | Tarihli dal | Boşaltma kaydı `kurus: null`'dır (0097), yani o tarihte maliyet yok ama bugün olabilir; Model Maliyetleri tarihsiz çağırıyor (R4/3) |
| I | Kit çözücüsünün çıktısı | `defaultParcalar` ile indis indis hizalı DEĞİL: aynı parçaya ikinci kez adla çözülen satır çıktıdan **düşüyor** (`urunAgaci.js:675-682`); ham satır `satir` alanında taşınıyor (R8/2, R9) |
| J | `eksikSayisi`'nin okuyucuları | Parti Hesabı (`PartiHesabi.jsx:126`), donmuş görüntü önbelleği (`satır 308-312`) ve satır gruplama anahtarı (`satır 405`); R1/2 onu koruduğu için X2 tutuyor |
| K | `ModelsManager`'ın `parts` dizisi | App `parts={liveParts}` veriyor, yani **canlı** katalog; rozetin ölçütü motorun `parcaHaritasi`'yla aynı (R8) |
| L | `ModelMaliyetleri.jsx`'te kalan satır içi metinler | "ürün ağacı girilmemiş", döküm tablosunun dört başlığı, "(ek maliyet)", "Genel gider payı", kayıt bildirimi (`satır 70`), pencere başlığı (`satır 132`); hepsi kalmak zorunda (AC-16) |
| M | `parcaYok` satırının adı | Kayıttaki ad kopyası ve boş olabilir (`ad: r.ad \|\| ""`, `makinaStandartMaliyet.js:211`) (R7/3) |
| N | Özet ile dökümün sözcükleri | Özet "kataloğda yok", döküm "parça silinmiş ya da yok" diyecekti; aynı kavram iki sözcük kümesi (R2) |

### QA turunda verilen kararlar (2026-12-19)

**Bloklayıcı**

1. **Setin eksik sayacı bölünür** (R4/5, AC-7, AC-24) — *neden:* tek sayaç üç nedeni topluyor ve "kataloğda yok" cümlesi parça kartının aynı sayaç için yazdığı cümleyle çelişiyor.
2. **İki kova eklenir, biri yeniden adlandırılır** (R4, AC-25, AC-26) — *neden:* döviz işlem kalemi ve tutarsız kalem listesi hiçbir kovaya düşmüyordu; kovası olmayan hâl ekranda yanlış teşhis yazar.
3. **Malzeme nedeni taşınır, yeniden yazılmaz** (R4, R4/4, AC-8) — *neden:* neden zaten Türkçe ifade olarak hazır; "kataloğda yok" cümlesi 0148'in asıl konusunu (fiyatı girilmemiş malzeme) yanlış anlatırdı.

**Önemli**

4. **Dallanma sırası yazıldı** (R4/2, AC-11) — *neden:* eski kalem denetimi malzemeden önce; tablo sırasıyla yazan geliştirici iki kalemli parçayı yanlış etiketler.
5. **Tarihli dalın kovası** (R4/3) — *neden:* imzada `tarih` var; o tarihte maliyet kaydı olmayan parçanın hangi cümleyi alacağı yazılmazsa ilk tarihli çağıran yanlış basar.
6. **Düşen kit satırı da ölü satırdır** (R9, R10, AC-17) — *neden:* çözücü onu çıktıdan düşürüyor, kayıtta duruyor; görmeyen bir temizlik düğmesi kullanıcıya listeyi temizledim dedirtir.
7. **Satır eşlemesi kimlikle** (R8/2) — *neden:* çıktı indis indis hizalı değil; indisle eşleyen rozet tam da düşme olan kayıtlarda yanlış satıra düşer.
8. **AC-16'nın taraması daraltıldı** (AC-16) — *neden:* dosyada kalması gereken altı satır içi metin var, tarama bu hâliyle geçemezdi.
9. **Neden türü ekranda karşılaştırılmaz** (R4/6, R7/4, AC-27) — *neden:* 0106 ve 0091 R26/2 ekranda durum dizesi karşılaştırmasını yasaklıyor; altı kova altı karşılaştırma demekti.
10. **Neden tek turda hesaplanır** (R6/2, AC-28) — *neden:* okuyucu set ve kalem özetlerini ikinci kez koşuyor; motor bütün canlı modeller için çalışıyor.

**Küçük**

11. **Katalog haritası `useMemo` ile** (R8/3) — *neden:* çözücünün önbelleği harita nesnesinin kimliğine bağlı ve harita kurulduktan sonra değiştirilmez.
12. **Düğme sözlük biçiminde** (R10/2) — *neden:* satır içi işlem düğmesi bu kod tabanında tek biçimden gelir (0176).
13. **Adsız satırda kimlik yazılır** (R7/3) — *neden:* teşhisin amacı kullanıcıyı doğru parçaya götürmek; adsız satır yalnız "silinmiş" der.
14. **Özet ile döküm aynı sözcükleri kullanır** (R2) — *neden:* iki farklı cümle kullanıcıya iki ayrı sorun varmış gibi görünür.
15. **Sürüm notu netleşti** (Sürüm notu) — *neden:* düğme modelin Düzenle penceresinde, listede değil.

### QA turu karar kaydı (2026-12-19)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Setin sayacı bölünür | R4/5, AC-7, AC-24 |
| 2 | Bloklayıcı | İki kova eklenir | R4, AC-25, AC-26 |
| 3 | Bloklayıcı | Malzeme nedeni taşınır | R4, R4/4, AC-8 |
| 4 | Önemli | Dallanma sırası | R4/2, AC-11 |
| 5 | Önemli | Tarihli dalın kovası | R4/3 |
| 6 | Önemli | Düşen kit satırı | R9, R10, AC-17 |
| 7 | Önemli | Satır eşlemesi | R8/2 |
| 8 | Önemli | Taramanın kapsamı | AC-16 |
| 9 | Önemli | Tür sözlüğü | R4/6, R7/4, AC-27 |
| 10 | Önemli | Tek okuma turu | R6/2, AC-28 |
| 11 | Küçük | Harita `useMemo` | R8/3 |
| 12 | Küçük | Düğme biçimi | R10/2 |
| 13 | Küçük | Adsız satır | R7/3 |
| 14 | Küçük | Sözcük birliği | R2 |
| 15 | Küçük | Sürüm notu | Sürüm notu |

**QA turunda teşhis aynen durdu, nedenlerin sayısı ikiye katlandı (2026-12-19).** Kök neden, ölçüm tablosu ve kapsam dışı listesi aynen geçerli; ölçümler doğrulandı (motor nedeni yazıyor, ekran yok sayıyor, `eksikSayisi` iki nedeni topluyor, ayrım yalnız dökümde, `ModelsManager`'ın `parts` prop'u canlı dizi, `URETIM_METIN` bileşenin kendi sözlüğünde, kapanış görüntüsü nedeni saklamıyor). Üç ağır bulgu işi değiştirdi: (1) `setOzeti`'nin `eksik` sayacı **üç** nedeni topluyor (bileşen katalogda yok, bileşen kendisi set, bileşenin kendi maliyeti çözülemiyor) ve uygulamanın bugünkü metni aynı sayacı "n bileşenin maliyeti yok" diye yazıyor, yani "kataloğda yok" cümlesi parça kartıyla çelişirdi (R4/5). (2) Maliyetin çözülememesinin **dört değil altı** nedeni var: `maliyetKalemleriOzeti` döviz işlem kaleminin kuru eksikken (0157) ve bütün kalemlerin tutarı boşken (0159) de `null` dönüyor, elle maliyetin döviz dalı kursuz kalınca `null` dönüyor. (3) Malzeme dalının nedeni **zaten Türkçe ifade olarak hazır** (`malzemeOzeti(...).eksik`: "malzeme bulunamadı ya da çöpte", "biçim seçilmedi", "ölçü eksik", özgül ağırlık, 0148'in fiyat eksikleri); tek kovaya indirmek 0148'in asıl konusunu yanlış anlatırdı. Yanında dört sonuç yazılı hâle geldi: dallanma sırasında eski kalem malzemeden önce geliyor (R4/2), 0163'ün düşen kit satırı da ölü satır sayılıyor (R9), nedenin türü ekranda dizeyle karşılaştırılmıyor (R4/6) ve özet ile dökümün sözcükleri eşitlendi (R2).


### Plan turunda verilen kararlar (2026-12-19)

Takım Yöneticisi planın bütün önerilerini kabul etti.

16. **Maliyet ve neden tek geçişte** (R4/2, R5, R6/2, AC-12, AC-28) — `urunAgaci.maliyetCozumu(p, tarih, katalog, malzemeKat)` → `{ kurus, neden }`; `parcaMaliyetKurus` bunun `kurus`'unu, `maliyetEksikNedeni` `neden`'ini döndürür (iki imza aynı). Motor kit satırında `maliyetCozumu`'nu bir kez çağırır. *Neden:* ayrı okuyucu özetleri ikinci kez koşardı; tek geçişte AC-28 tutar ve hesap aynı kalır (altın kıyas).
17. **Toplu kaldırma düğmesinin yeri** (R10/2) — kit bir `Field` olduğu için "eylem yuvası" yok; düğme kit listesinin hemen üstünde `IslemDugmeleri sinif="eylem"` içinde, `Btn small` `danger`. *Neden:* `Field`'e yuva eklemek bütün formları etkilerdi.
18. **Kit bölümünün kapısı genişler** (R9) — bölüm "katalogda parça var **ya da** kit satırı var" iken çizilir. *Neden:* bütün parçalar silinince bölüm hiç çizilmiyordu; rozet ve düğme görünmezdi.
19. **Satır nesnesiyle eşleme ve hata temizliği** (R8/2) — form satırları `formaAc` kopyasıdır, çözücü aynı nesneyi `satir`'da döndürür; eşleme o nesnenin kimliğiyle. Kaldırmadan sonra satır indisli kit hataları (`formHata.kit`) sıfırlanır. *Neden:* indisler kayar, hata yanlış satıra düşerdi.
20. **İşlem kaleminin kısa ibaresi** (R7) — kalemin `neden` alanı (kartın uzun cümlesi) aynen taşınır; dökümde bilinen iki neden kısa yazılır ("kuru girilmemiş", "para birimi tanınmıyor"), tanınmayan neden aynen. *Neden:* uzun cümle "alım / işlem kalemi:" önekinin arkasında iki kez "girilmedi" derdi.
21. **Adedi geçersiz malzeme kalemi** (R4/4) — özet tamam ama adet geçersizse `eksik` dizisi boştur; neden `MALZEME_ADET_NEDENI` ("kalem adedi geçersiz"). *Neden:* kovanın ifadesiz kalmaması (AC-26).
22. **Karışık setin kovası** (R4/5) — hem katalogda olmayan hem maliyetsiz bileşeni olan sette kova `bilesenYok` (sayı yalnız yokları sayar); parça kartı iki ibareyi birlikte yazar. *Neden:* silme asıl teşhistir.
23. **Tarihli dal motor testinde** (R4/3) — bugün kimse tarihli nedeni okumadığı için kural yalnız motor testinde sabitlenir.

---

## Kapsam

### A. Özet satırı nedeni ayırır

**R1.** `modelMaliyeti`'nin dönüşüne nedene göre bölünmüş sayaç eklenir: `eksikKirilim: { parcaYok, maliyetYok }`. Anahtar **yalnız `eksikSayisi > 0` iken** yazılır; eksiksiz modelde çıktı spec öncesiyle birebir aynıdır (0121 ve 0136 deseni).

**R1/2.** Bugünkü `eksikSayisi` alanı **anlamını ve değerini korur** (iki nedenin toplamı). Mevcut tüketiciler (Parti Hesabı, donmuş görüntü, kapanış görüntüsü) dokunulmadan çalışır.

**R2.** Ekran metni tek yerde: `ModelMaliyetleri.jsx`'in `URETIM_METIN` sözlüğüne `eksikMetni(kirilim)` eklenir (bugün satır içi şablon; 0091 R31 "ekran metinleri tek yerde, testler buradan okur" kuralı). Üç hâl:

| Durum | Metin |
|---|---|
| Yalnız kataloğda olmayan | `eksik · 6 parça silinmiş ya da yok` |
| Yalnız maliyeti çözülemeyen | `eksik · 2 parçanın maliyeti yok` |
| İkisi birden | `eksik · 6 parça silinmiş ya da yok · 2 parçanın maliyeti yok` |

**R2/2.** Tekil ve çoğul ayrımı yapılmaz (uygulamanın bugünkü dili sayıyı her zaman yazar: "1 parçanın maliyeti yok").

**R2/3.** **Özet ile döküm aynı sözcükleri kullanır.** Dökümün bugünkü ibaresi "parça silinmiş ya da yok" (R7, değişmez), bu yüzden özet de "kataloğda yok" değil onu yazar. Aynı kavramı iki sözcük kümesiyle anlatmak kullanıcıya iki ayrı sorun varmış gibi görünür (Ölçüm N).

**R3.** Satırın `data-testid`'si (`eksik-isareti`) ve rengi (`--warnTx`) değişmez; yalnız metin değişir.

### B. Maliyetin çözülememe nedeni taşınır

**R4.** `urunAgaci.js`'e tek okuyucu eklenir: `maliyetEksikNedeni(p, tarih, katalog, malzemeKat)` → maliyeti çözülüyorsa `null`, çözülemiyorsa `{ tur, n?, neden? }`. **Yedi kova** (QA turunda dörtten çıktı):

| `tur` | Anlamı | Ek alan |
|---|---|---|
| `bilesenYok` | Parça settir, bileşenlerinden bir ya da daha çoğu canlı katalogda **yok** (çöpte olabilir) | `n`: o bileşenlerin sayısı |
| `bilesenMaliyet` | Parça settir, bileşenler katalogda ama bir ya da daha çoğunun maliyeti çözülemiyor (kendisi set olan bileşen de buraya girer, 0121'in özyineleme yasağı) | `n`: o bileşenlerin sayısı |
| `malzeme` | Parçanın malzeme kalemi var, malzeme çözülemiyor | `neden`: `malzemeOzeti(...).eksik`'in **ilk ifadesi** (R4/4) |
| `islemKalemi` | Döviz işlem kaleminin kuru girilmemiş ya da para birimi tanınmıyor (0157) | `neden`: kalemin kendi `neden` alanı |
| `eskiKalem` | Eski biçimli dış işlem kalemi taşıyor (0138 savunması) | yok |
| `elleDoviz` | Elle maliyet dolu ama dövizin kuru ya da para birimi çözülemiyor (0157, Ölçüm E) | yok |
| `tutarYok` | Hiçbir kalem ya da elle değer tutar vermiyor: kalemsiz ve maliyetsiz parça **ve** bütün kalemlerinin tutarı boş parça (0159, Ölçüm D) | yok |

**R4/2.** Okuyucu **yeni hesap yazmaz**: set dalı `setOzeti`'nin bölünmüş sayaçlarını (R4/5), kalem dalı `maliyetKalemleriOzeti`'nin `malzemeEksik` / `islemEksik` / `eskiKalem` alanlarını (Ölçüm D), elle dalı `bugunkuKurus`'un bugünkü sonucunu okur. **Sıra `parcaMaliyetKurus`'un dallanma sırasıyla birebir aynıdır:** set → **eski kalem** → malzeme kalemi → işlem kalemi → elle (Ölçüm G: eski kalem denetimi `tekilMaliyetKurus`'ta malzeme dalından ÖNCE). R4'ün tablosu kovaları anlatır, sırayı değil; iki fonksiyon aynı parça için farklı şey söylemez.

**R4/3.** **Tarihli dalın kovası.** Okuyucu `tarih` alır; o tarihte geçerli maliyet kaydı boşaltma kaydıysa (0097: `kurus: null`) bugün maliyet olsa da o tarihte yoktur ve kova `tutarYok`'tur. Model Maliyetleri tarihsiz çağırır, yani bugün ekranda görünmez; Parti Hesabı tarihli çağırdığı için kural şimdiden yazılıdır (X2 onu bugün okumuyor).

**R4/4.** **Malzeme nedeni taşınır, yeniden yazılmaz.** Ölçüm F: `malzemeOzeti` nedeni zaten Türkçe ifadeyle döndürüyor ("malzeme bulunamadı ya da çöpte", "biçim seçilmedi", "ölçü eksik", özgül ağırlık, 0148'in fiyat ve kur eksikleri). Okuyucu ilk ifadeyi `neden` alanında taşır, ekran "malzeme: `<neden>`" yazar. Tek kovaya indirip "kataloğda yok" demek 0148'in asıl konusunu (fiyatı girilmemiş malzeme) yanlış anlatırdı.

**R4/5.** **`setOzeti`'nin sayacı nedene göre bölünür.** Ölçüm A: bugünkü `eksik` üç nedenle artıyor. Dönüşe katalogda olmayan ve maliyeti çözülemeyen bileşenlerin sayıları ayrı ayrı eklenir, **yalnız sıfırdan büyükken** (0121 ve 0136 deseni; bölünmemiş veride çıktı birebir aynı); `eksik` ikisinin **toplamı** olarak kalır. İki okuyucusu var (Ölçüm C): motorun kendisi ve `PartManager.jsx:192`. Parça kartının ibaresi (`setEksikMetni`) de nedene göre ikiye ayrılır, yoksa aynı sayaç iki ekranda iki şey anlatır (Ölçüm B).

**R4/6.** **Tür sabitleri sözlükte, karşılaştırma ekranda değil.** `urunAgaci.js` donmuş `MALIYET_EKSIK` sözlüğünü ve nedeni ibareye çeviren **tek fonksiyonu** dışa verir; ekran nesneyi verip dönen ibareyi yazar, hiçbir `tur === "..."` karşılaştırması yazmaz (0106 C4 ve 0091 R26/2: karar motordan, ekran yalnız çizer). `URETIM_METIN` o fonksiyonu yeniden dışa verir (0093'ün `uretimdeDegil` deseni).

**R5.** `parcaMaliyetKurus`'un imzası, dönüşü ve hesabı **değişmez** (X1). Eksik neden yalnız anlatım içindir; hiçbir tutara, sıralamaya ya da sayaca girmez.

**R6.** `modelMaliyeti`'nin kit satırı, `neden === "maliyetYok"` olduğunda ek alan `nedenDetay` taşır (R4'ün sonucu). `neden === "parcaYok"` satırında bu alan yazılmaz (parçanın kendisi yok, okunacak maliyet de yok).

**R6/2.** **Neden tek turda hesaplanır.** Okuyucu `setOzeti` ile `maliyetKalemleriOzeti`'yi yeniden koşar; maliyet zaten o özetlerden gelmişti. Neden yalnız `birimK == null` dalında ve yalnız eksik satır için hesaplanır; motor bütün canlı modeller için çalıştığı ve 0136 donmuş partide motoru hiç çağırmamaya özen gösterdiği için çağrı sayısı testle sabitlenir (0092 ve 0136'nın `-cagri` emsali, AC-28).

**R7.** `ModelMaliyetleri`'nin döküm satırı (`Dokum`) nedeni yazar. Metinler `URETIM_METIN`'de:

| Durum | Metin |
|---|---|
| `parcaYok` | `parça silinmiş ya da yok` (bugünkü metin, değişmez) |
| `bilesenYok` | `2 bileşeni silinmiş ya da yok` |
| `bilesenMaliyet` | `2 bileşeninin maliyeti yok` |
| `malzeme` | `malzeme: <neden>` (R4/4'ün taşıdığı ifade) |
| `islemKalemi` | `alım / işlem kalemi: <neden>` (kalemin kendi nedeni) |
| `eskiKalem` | `maliyet kalemi eski biçimde, yeniden girilmeli` |
| `elleDoviz` | `maliyet dövizde, kuru girilmemiş` |
| `tutarYok` | `maliyeti girilmedi` (bugünkü metin, değişmez) |

**R7/2.** `nedenDetay` yoksa (eski bir çağrı, ya da okuyucu `null` döndürmüş) satır bugünkü "maliyeti girilmedi" metnini yazar. Ekran nedeni türetmez, yalnız yazar.

**R7/3.** **Adsız satırda kimlik yazılır.** Ölçüm M: `parcaYok` satırının adı kayıttaki ad kopyasıdır ve boş olabilir; o satır yalnız "parça silinmiş ya da yok" yazarsa hangi parça olduğu belli olmaz. Ad boşken satırın kimliği (`#<partId>`) yazılır; teşhisin amacı kullanıcıyı doğru parçaya götürmektir.

**R7/4.** Döküm satırı da ibareyi R4/6'nın tek fonksiyonundan alır; `nedenDetay.tur` karşılaştırması yazılmaz.

### C. Silinmiş parçanın kit satırı model kartında görünür

**R8.** Ayarlar › Katalog › Makina Modelleri'nin model formunda (Düzenle penceresi) kit satırı, parçanın canlı katalogta olup olmadığını gösterir. Çözüm **tek çözücüden** (`kitCozucuKur`, 0163 C1); ekran kendi arama yazmaz. Formun `parts` prop'u canlı dizidir (Ölçüm K), yani rozetin ölçütü motorun `parcaHaritasi`'yla aynı kümedir.

**R8/2.** **Eşleme satır nesnesinin kimliğiyle yapılır, indisle değil.** Ölçüm I: çözücünün çıktısı `defaultParcalar` ile indis indis hizalı değil, çünkü aynı parçaya ikinci kez adla çözülen satır çıktıdan düşüyor. Çözücü ham satırı `satir` alanında taşır; ekran o nesnenin kimliğiyle eşler.

**R8/3.** Katalog haritası (`setKatalogu(parts)`) form çiziminde bir kez kurulur (`useMemo`). Çözücünün önbelleği harita nesnesinin kimliğine bağlıdır ve harita kurulduktan sonra değiştirilmez (0163'ün kendi notu).

**R9.** **Ölü satırın ölçütü iki hâldir:** `kaynak === "yok"` **ya da** satır çözücünün çıktısında hiç yok (R8/2'nin düşen satırı; kayıtta duruyor ama ne kimlikle ne adla çözülüyor ve motorun kit dizisinde karşılığı yok). İkisine de aynı kırmızı "silinmiş ya da yok" rozeti. Rozet satırın kaldırılmasını engellemez, yalnız işaretler.

**R9/2.** Adla sessizce çözülen satır (`kaynak === "ad"`) işaretlenmez (X4).

**R10.** Kit başlığının eylem yuvasında, yalnız R9'un iki hâlinden biri varken, "Silinmiş parçaların satırlarını kaldır (n)" düğmesi. Sayı R9'un kümesini sayar (düşen satırlar dahil). Düğme **form durumundan** satırları düşürür; kayıt bugünkü gibi Kaydet'e kadar yazılmaz, Vazgeç geri alır.

**R10/2.** Düğme sözlüğün satır içi işlem düğmesi biçiminde (`Btn small`, 0176) ve kit başlığının eylem yuvasında durur.

**R11.** Parça silme anında kit satırlarına **dokunulmaz** (X3).

### Ortak

**R12.** Yeni veri alanı, veri bölümü, izin, sunucu kuralı, kilit alanı ve göç yoktur. Değişen tek şey okuma anında üretilen anlatımdır.

**R13.** `eksikSayisi`'nin üç okuyucusu (Parti Hesabı, donmuş görüntü önbelleği, satır gruplama anahtarı; Ölçüm J) dokunulmadan kalır. Yeni kırılım yalnız `modelMaliyeti`'nin dönüşündedir ve `direktOf` onu kopyalamaz, yani Parti Hesabı'na hiç ulaşmaz (X2).

---

## Kapsam dışı

- **X1. Hesap değişmez** — *neden:* direkt maliyet, eksik satırın sıfır sayılması, genel gider payı ve öneri fiyatı bugünkü değerlerinde kalır. Bu iş yalnız eksiğin **neden** eksik olduğunu söyler.
- **X2. Parti Hesabı'nın "eksik" rozeti ve donmuş parti görüntüsü** — *neden:* kapanış görüntüsü `eksikSayisi` saklıyor ama nedeni saklamıyor (Ölçüm M); kapanmış partide kırılım geriye dönük üretilemez, üretilmiş gibi yazmak yanıltıcı olur. Parti Hesabı bugünkü tek sözcüklük rozetinde kalır.
- **X3. Parça silinince kit satırının otomatik düşürülmesi** — *neden:* silme çöp kutusuna atmaktır ve geri alınabilir. Satır silme anında düşürülürse parça çöpten geri geldiğinde dönmez; model maliyeti sessizce eksik kalır ve kimse fark etmez. Bugünkü "satır durur, uyarı verir" davranışı bir korumadır. Temizlik R10'daki görünür düğmeyle elle yapılır.
- **X4. `kaynak === "ad"` ile sessiz çözülen satırın işaretlenmesi** — *neden:* 0163 bunu bilinçli bir kurtarma olarak yapıyor (silinip aynı adla yeniden eklenen parça kitte yaşamaya devam etsin). Ekranda işaretlemek ayrı bir karardır.
- **X5. 0123'ün silme onayına maliyet etkisi cümlesi** — *neden:* "bu parça çöpe atılırsa şu setlerin ve şu modellerin maliyeti hesaplanamaz" uyarısı değerli ama ayrı bir iştir; kullanım sayıları onayda bugün de yazıyor.
- **X6. Sipariş penceresi, satış fiyatı ve parça kartının kendi maliyet özeti** — *neden:* hepsi aynı `parcaMaliyetKurus`'u okur ve R5 gereği o değişmez; yeni okuyucuyu kullanmaları ayrı iştir.
- **X7. Model Maliyetleri'nin üstünde "eksik parçalar" toplu kutusu** — *neden:* altı modelin aynı parçayı işaret ettiği durumda tek listeden düzeltmek değerli olurdu, ama R2 ve R7 ile kullanıcı zaten hangi parçayı arayacağını öğreniyor. Toplu kutu ayrı spec'e bırakılır.
- **X8. Çöpteki bileşenin maliyete girmesi** — *neden:* bugünkü kural (çöpteki bileşen eksik sayılır, 0121 R6/2) doğrudur ve korunur.
- **X9. Kaldırma düğmesinin Makina Maliyeti › Model Maliyetleri'ne de konması** — *neden:* 2026-12-19'da Takım Yöneticisi istedi ve D bölümü olarak yazıldı, sonra uygulamada denenince Ayarlar › Katalog'daki tek giriş noktasının yettiğine karar verildi (revizyon 3 geri alındı). İkinci giriş noktası o ekranda form ve Vazgeç olmadığı için anında yazma ve onay penceresi gerektiriyordu; ayrıca Makina Maliyeti sekmesi olup Ayarlar sekmesi olmayan kullanıcıya model kitini değiştirme yolu açıyordu.
- **X10. Okuyucunun Parti Hesabı'na bağlanması** — *neden:* tarihli dalın kovası R4/3'te yazılı ama Parti Hesabı bugün nedeni okumuyor (X2); bağlamak kapanmış partinin geriye dönük nedeni sorusunu açar.

---

## Kabul kriterleri

**AC-1.** Kitinde yalnız kataloğda olmayan parça bulunan modelin özet satırı "eksik · n parça silinmiş ya da yok" yazar; "maliyeti yok" ifadesi geçmez ve döküm satırıyla aynı sözcükleri kullanır (R2/3).

**AC-2.** Kitinde yalnız maliyeti çözülemeyen parça bulunan modelin özet satırı bugünkü "eksik · n parçanın maliyeti yok" metnini yazar.

**AC-3.** İkisi birden olan modelin özet satırı iki sayıyı da kendi nedeniyle yazar.

**AC-4.** `eksikSayisi` iki nedenin toplamı olarak kalır; Parti Hesabı'nın rozeti ve donmuş parti görüntüsü dokunulmadan bugünkü çıktıyı verir.

**AC-5.** Eksiksiz kitli modelde `modelMaliyeti`'nin dönüşünde `eksikKirilim` anahtarı **yoktur**; eksiksiz veride motor çıktısı spec öncesiyle birebir aynıdır (altın kıyas).

**AC-6.** `maliyetEksikNedeni`, maliyeti çözülen parçada `null` döner.

**AC-7.** Bileşeni çöpe atılmış setin nedeni `{ tur: "bilesenYok", n }`'dir ve `n` **yalnız katalogda olmayan** bileşenlerin sayısına eşittir; bileşeni katalogda ama maliyeti girilmemiş setin nedeni `{ tur: "bilesenMaliyet", n }`'dir (R4/5).

**AC-8.** Malzemesi çöpe atılmış parçanın nedeni `{ tur: "malzeme", neden }`'dir ve `neden` `malzemeOzeti`'nin ilk eksik ifadesidir; fiyatı girilmemiş malzemede (0148) de aynı kova, kendi ifadesiyle (R4/4).

**AC-9.** Eski biçimli kalem taşıyan parçanın nedeni `{ tur: "eskiKalem" }`'dir.

**AC-10.** Maliyeti hiç girilmemiş parçanın nedeni `{ tur: "tutarYok" }`'tur; bütün kalemlerinin tutarı boş olan parça da aynı kovaya düşer (0159).

**AC-11.** `maliyetEksikNedeni`'nin dallanma sırası `parcaMaliyetKurus` ile aynıdır: set içeriği olan parça, maliyet kalemi de olsa, set kovalarından birini ya da `null` döner; **eski biçimli kalem malzeme kaleminden önce gelir**, yani ikisini birden taşıyan parça `eskiKalem` döner (R4/2).

**AC-12.** `parcaMaliyetKurus`, `parcaMaliyetiVar` ve `maliyetKaynagi`'nın imzası ve dönüşü değişmez (kaynak taraması).

**AC-13.** Model Maliyetleri'nin döküm satırı, bileşeni silinmiş set için "2 bileşeni silinmiş ya da yok", bileşeninin maliyeti girilmemiş set için "2 bileşeninin maliyeti yok" yazar.

**AC-14.** Döküm satırı, kataloğda olmayan parça için bugünkü "parça silinmiş ya da yok" metnini yazar.

**AC-15.** `nedenDetay` taşımayan satır bugünkü "maliyeti girilmedi" metnini yazar.

**AC-16.** Eksik satırının ve döküm nedeninin metni `URETIM_METIN` sözlüğünden okunur; **bu iki yerde** satır içi şablon kalmaz (kaynak taraması). Dosyada kalması gereken altı metin taramanın dışındadır ve tam yollu sayılıdır: "ürün ağacı girilmemiş", döküm tablosunun dört başlığı, "(ek maliyet)", "Genel gider payı", kayıt bildirimi (`satır 70`), pencere başlığı (`satır 132`) (Ölçüm L).

**AC-17.** Model formunda, parçası silinmiş kit satırının yanında rozet çizilir; canlı parçanın satırında çizilmez. Rozet **iki hâlde** çizilir (R9): çözücü satırı çözemediğinde ve aynı parçaya ikinci kez adla çözülüp düşen satırda.

**AC-18.** Böyle satır yokken "Silinmiş parçaların satırlarını kaldır" düğmesi çizilmez; düğmenin sayısı R9'un iki hâlini birlikte sayar.

**AC-19.** Düğme basıldığında yalnız kataloğda olmayan satırlar form durumundan düşer, canlı satırlar ve adetleri aynen kalır.

**AC-20.** Düğme basıldıktan sonra Vazgeç denirse kayıt değişmez.

**AC-21.** Parça çöpe atıldığında hiçbir modelin `defaultParcalar` dizisi değişmez (kaydedilen gövde ölçülür).

**AC-22.** Yeni veri alanı, veri bölümü, izin kimliği, sunucu bölüm eşlemesi ve kilit alanı eklenmez (anlamsal tarama).

**AC-23.** 0163'ün kit çözücüsü (`kitCozucuKur`) dokunulmadan kalır ve 0163'ün testleri yeşil kalır; `kit-yetim-0163`'ün çözücü tüketici listesi spec 0187 ile `ModelsManager.jsx`'i içerecek şekilde güncellenir (R8), öteki iddiaları dokunulmaz (triyaj 2026-12-19).

**QA turunda eklenen kriterler (2026-12-19)**

**AC-24.** `setOzeti`'nin dönüşünde katalogda olmayan ve maliyeti çözülemeyen bileşen sayıları ayrı ayrı vardır, **yalnız sıfırdan büyükken** (bölünmemiş veride çıktı spec öncesiyle birebir); `eksik` ikisinin toplamıdır ve parça kartının ibaresi nedene göre ayrışır (R4/5).

**AC-25.** Döviz işlem kaleminin kuru girilmemiş parçanın nedeni `{ tur: "islemKalemi", neden }`'dir (0157); elle maliyeti dövizde ama kursuz parçanın nedeni `{ tur: "elleDoviz" }`'dir.

**AC-26.** `maliyetEksikNedeni` maliyeti çözülemeyen hiçbir parçada `null` döndürmez: `parcaMaliyetKurus`'un `null` döndüğü her yol bir kovaya düşer (yedi kovanın kapsama ölçümü).

**AC-27.** `src/components` altında `nedenDetay.tur` karşılaştırması yoktur; ibare `urunAgaci.js`'in tek fonksiyonundan okunur (kaynak taraması, R4/6).

**AC-28.** Neden tek okuma turunda hesaplanır: eksik kit satırı için setin ve maliyet kalemlerinin özeti ikinci kez koşmaz (katalog ve malzeme haritalarının okuma sayısı tek okuma yolunun bir çağrısı kadardır); donmuş partide tek okuma yolu ve kardeşi hiç çağrılmaz (R6/2).

**AC-29.** Adı boş olan `parcaYok` satırının döküm hücresi kaydın kimliğini yazar (R7/3).

---

## Sürüm notu

Göç yoktur; değişen tek şey ekrandaki anlatımdır. Güncellenmemiş bir bilgisayar eski cümleyi yazmaya devam eder, veri ayrışmaz, yayın sırası zorunlu değildir.

Kullanıcıya iletilecek cümle: Makina Maliyeti'ndeki "eksik" uyarısı artık parçanın silinmiş mi olduğunu yoksa maliyetinin mi girilmediğini söylüyor, maliyet girilmemişse de nedenini yazıyor (malzemesi, kalemi ya da kuru); silinen bir parçanın kitte bıraktığı satırlar Ayarlar › Katalog › Makina Modelleri'nde modelin **Düzenle penceresi** açılıp "Silinmiş parçaların satırlarını kaldır" ile temizlenir.

---

## Definition of Done

- [x] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi `specs/done/0187-uygulama-plani.md` §3'te koşucu sütunuyla.
- [x] Her kriterin testi var ve test adı `AC-<n>` taşıyor (`maliyet-eksik-0187`, `-kiyas`, `-cagri`, `ui/maliyet-eksik-0187`).
- [x] Hesap değişmedi: motor çıktıları spec öncesi altınla (`tests/fixtures/0187-once.json`) yeni anahtarlar ayıklanınca birebir; eksiksiz modelde ayıklamasız.
- [x] `CLAUDE.md`'ye bu işin bölümü eklendi (tek geçiş, yedi kova, setin bölünmüş sayacı, özet ve döküm, model formu rozeti).
- [x] Görsel kanıt `docs/evidence/0187-piksel-raporu.json`; kapanışta taban `docs/evidence/0187-taban-piksel-raporu.json` (commit'li kodla, 0 fark), eşleme kayıtları `ayni`ye çevrildi.
- [x] Sürüm notu yazıldı (göç yok, yayın sırası zorunlu değil).
- [x] `npm test` yeşil, `npm run lint` hata sayısı sıfır.

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 3 | QA turu, plan turu (Karar 16–23), triyaj (AC-23 metni) |
| **Düzeltme turu sayısı** | 1 | triyaj (1 bulgu) |
| **Bulgu gerçek/gürültü oranı** | 1 / 0 | AC-23 "testleri dokunulmadan" diyordu, 0163 testinin tüketici listesi gerekçeyle güncellenmişti (spec ile plan çelişkisi) |
| **Regresyon sayısı** | 0 | |
| **Kaçan hata** | 0 | |

**Bu spec'ten çıkarılan ders:** "Dokunulmadan kalır" diyen bir kriter, yeni kodun o modülü yeni bir yerden çağıracağı bilindiği anda daraltılmalı: çağrı yerlerini sayan bekçi testi mutlaka güncellenir. Kriter "modülün gövdesi aynı" diye yazılır ve gövde özetiyle sınanır; test dosyasının bayt bayt aynı kalacağını söylemez. İkinci ders: tek okuma yoluna yan bilgi (neden) eklerken ikinci bir okuyucu yazmak yerine tek geçişli kardeş (`maliyetCozumu`) açılır; aksi hâlde özetler iki kez koşar ve çağrı sayan eski casus testler sessizce eksik sayar.
