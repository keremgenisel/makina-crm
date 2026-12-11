# 0182 — Faturasız gider kaleminde KDV hesaplanmaz

| | |
|---|---|
| **Durum** | Tamamlandı: commit `f4d042af`; plan `specs/done/0182-uygulama-plani.md`; kanıt `0182-piksel-raporu.json`, taban `0182-taban-piksel-raporu.json` |
| **Revizyon** | 2 (2026-12-11 QA turu) |
| **Sahip** | Analist yazdı; geliştirme atanmadı |
| **Onaylayan** | Takım Yöneticisi |
| **QA turu** | 2026-12-11: 18 bulgu (3 Bloklayıcı / 8 Önemli / 7 Küçük), hepsi onaylandı |
| **Düzeltilen iddialar** | 3 (formun canlı önizlemesinin tek noktadan düzeldiği, faturasız artı tevkifatlı kaydın hem silinip hem reddedildiği, güncellenmemiş bilgisayardan bayraklı kayıt gelebildiği) |
| **Çekirdek karar** | 2026-12-11: kalemin kendi bayrağı (tür davranışı değil); faturasız kalemde KDV hiç hesaplanmaz; faturasız olmak **KKEG üretmez** (Takım Yöneticisi kararı) |
| **Etkilenen alanlar** | `src/lib/gider.js` (KDV hesabı, doğrulayıcı, tekrarlayan üretim), `src/components/GiderForm.jsx` (tutar ve KDV bölümü, özet bloğu, tevkifat kutusu), `src/components/gider/GiderAlanlari.jsx` (yeni alan bileşeni), `src/components/gider/DonemRaporu.jsx` (kalem listesinin KDV hücresi), `src/components/settings/SettingsGiderTanimlari.jsx` (tanım formu ve listesi), `electron/db.cjs` (iki tabloda bir sütun), `tests/fixtures/0182-once.json` (kıyas altını) |
| **Bağımlı spec'ler** | 0071 (KDV dâhil giriş, `kdvYonu`), 0076 (kısıtlı gider: kalemin bayrağı deseni), 0075 (tevkifat), 0153 (döviz gider kalemi), 0156 (tedarikçi ekstresinin vergi köprüsü), 0167 (Kâr ve Vergi, KKEG eşlemesi) |

---

## Intent

Takım Yöneticisi şunu bildirdi: kullanıcılar faturasız bir mal ya da hizmet aldıklarında gider formuna girdikleri rakamın KDV hariç mi dâhil mi olduğunu karıştırıyor.

Ölçümde karışıklığın kaynağı bulundu ve sonucun yalnız bir görüntü sorunu olmadığı görüldü. Form yeni kalemi açarken KDV oranını gider tarihinin oranıyla (bugün yüzde 20) **ön dolduruyor** ve tutar alanının etiketi "Tutar (KDV hariç)" oluyor. Faturasız bir alımda kullanıcı ödediği 1.000 TL'yi yazarsa kayıt şu olur: matrah 1.000, KDV 200, tedarikçiye ödenecek 1.200. Üç sonuç birden yanlış çıkar. Borç 200 TL fazla görünür, ödeme penceresi 1.200 bekler, ve **indirilecek KDV toplamı 200 TL şişer**. O rakam Finans ve Giderler ekranlarındaki KDV Karşılaştırması kartına, yani "ödenmesi muhtemel KDV"ye gidiyor; hiç ödenmemiş bir KDV indirim olarak sayılır.

Kullanıcı doğru davranıp oranı sıfır yazsa bile kayıt iki anlamlı kalıyor: listede "0,00" ve "%0" yazar, ama bunun "faturasız olduğu için sıfır" mı "oran girilmedi" mi olduğu hiçbir yerden okunamaz. Sorun bir etiket sorunu değil, verinin iki anlama gelmesi.

Çözüm, 0076'nın kısıtlı gider bayrağının birebir ikizi: **kalemin bayrağı**, tür davranışı değil. Aynı tür (nakliye, tamir, market) bazen faturalı bazen faturasız alınıyor; tür düzeyinde bir ayar kullanıcıyı aynı şey için iki tür açmaya zorlardı.

**QA turunda işin ağırlık merkezi KDV'den mekanizmaya kaydı (2026-12-11).** Çekirdek karar ve KDV'nin tek hesap yeri doğru; cevapsız kalan, bayrağın motor dışındaki yollara nasıl ulaştığıydı. Üç ağır bulgu: (1) gider formu üç **sentetik** kalem nesnesi kuruyor (özetin KDV önizlemesi, ödeme planı, ödeme hedefleri) ve hiçbiri bayrağı taşımadığı için motora yazılan emniyet onlara ulaşmıyor; faturasız kipte ödeme bölümü KDV'li tutarı doldurup kayıt anında reddedilirdi (R4/3). (2) Spec'in iki maddesi çelişiyordu: tevkifat alanları siliniyor mu, kayıt reddediliyor mu (R13, R5/2). (3) Faturasız kipte çizilmeyen KDV oranı alanının doğrulaması kaydı görünmez biçimde engelleyebiliyordu (R5/3). Yanında tanım tarafı eksik çıktı (etiket, tevkifat kutusu, liste satırı, kaydın oranı) ve bir iddia ters çıktı: güncellenmemiş bir bilgisayar bayrağı yazamaz, yalnız düşürür (AC-9 gerekçesi düzeltildi).

**Faturasız olmak KKEG üretmez** (Takım Yöneticisi kararı, 2026-12-11): "mevzuat neyse onu uygulayalım, zaten faturasızsa KDV doğurmaz ve resmiyette herhangi bir şey olmaz". Yani bu işaret yalnız KDV'yi kapatır; Kâr ve Vergi tarafındaki KKEG eşlemesi (0167'nin tür düzeyindeki `karZararSatiri` alanı) olduğu gibi kalır ve bu bayrağı okumaz.

---

## Requirements

### Alan, kapı ve tek yollar

- **R1.** Faturasızlık **kalemin** alanıdır: `giderler.faturasiz` (ve tekrarlayan tanımda `gider_tanimlari.faturasiz`). Gider türünün ya da davranışının alanı değildir.
- **R2.** Tek kapı `gider.faturasizSecilebilirMi(dav)` = yalnız **normal** davranış. Kira, personel ve SGK kalemlerinde kutu çizilmez ve bayrak yazılmaz (X2).
- **R3.** Tek okuma yolu `gider.faturasizMi(k, dav)` = kapı açık **ve** `k.faturasiz` doğru. Ekranlar bayrağı kendi hesabı için doğrudan okumaz; tek istisna gider formu ile tanım formunun kendi form durumu (tarama, gerekçeli istisna listesi).
- **R4.** **KDV'nin tek hesap yeri değişmez ve bayrağı okur:** `gider.js`'in modül içi `kdvKurus(k, dav)` fonksiyonu faturasız kalemde **sıfır** döner. Böylece ödenecek tutar, kısıt hesabı, vergi kırılımı, indirilecek KDV toplamı, borç ve ekstre köprüsü tek noktadan düzelir; hiçbir tüketiciye ikinci bir kural yazılmaz. Formun canlı önizlemesi bu emniyete **dahil değildir**, çünkü sentetik nesnelerle çalışır (R4/3).
- **R4/2.** `kdvAyir` (0071'in dâhil girişten ayırma fonksiyonu) bu bayraktan etkilenmez: kendi içinde bayrak taşımayan geçici bir kalem nesnesiyle çalışır ve faturasız kipte hiç çağrılmaz (R6).
- **R4/3.** **Motor emniyeti formun sentetik nesnelerine ulaşmaz; form iki emniyeti birlikte kurar.** Gider formu üç yerde kalem benzeri geçici nesne kuruyor: özetin KDV önizlemesi (`kalemKdv({ tutar, kdvOrani })`), ödeme planı önizlemesinin `kalemBenzeri`'si ve ödeme bölümünün `onizlemeKalem`'i. Üçü de oranı form durumundan alır, yani bayrak yalnız motora yazılırsa faturasız kipte özet KDV yazar, ödeme hedefi KDV'li çıkar, "Hepsini ödendi işaretle" KDV'li tutarı doldurur ve kayıt anında gerçek kalemin kalanı aşıldığı için ödeme reddedilir. Çözüm tek türevle ikili: (a) formun `kdvOran` türevi faturasız kipte **sıfırdır** (üç nesne de kendiliğinden doğru olur, dâhil ayrımı da doğmaz), (b) `onizlemeKalem` ve `kalemBenzeri` bayrağı **taşır** ve bayrak iki `useMemo`'nun bağımlılık dizisine girer. Tevkifat ve kısıt bayrakları bugün bu nesnelere aynı yolla (yayılım) taşınıyor, emsal odur.
- **R4/4.** `kalemVergiKirilimi`'nin `kdvOrani` alanı da faturasız kalemde **sıfır** döner. Ölçüm: alan bugün kaydın oranını okuyor (`kdvliMi` kapısıyla), yani faturasız kalemde eski oran dönmeye devam ederdi; bugünkü tek tüketicisi (ekstre köprüsü) satırı `kdvK > 0` ile kapattığı için zararsız, ama alanı okuyacak yeni bir tüketici yanlış oranı yazar.
- **R5.** **Tek yazma yolu `giderKalemDogrula`:** alan her çağrıda silinir ve yalnız kapı açık ve kutu işaretliyken yazılır. Faturasız kipte aynı çağrıda `kdvOrani: 0` ve `kdvYonu: null` yazılır, tevkifatın üç alanı (`tevkifatli`, `tevkifatPay`, `tevkifatPayda`) kayıttan **silinir**. Kutu kapalıyken `faturasiz` anahtarı kayda **hiç yazılmaz** (`false` da değil).
- **R5/2.** **R5'in "tevkifatın üç alanı silinir" cümlesi yalnız tevkifat kutusu kapalıyken geçerlidir** (bugünkü `tevkifatDogrula` davranışı). Faturasız artı tevkifatlı bir kayıt sessizce temizlenmez, **reddedilir** (R13); yoksa kullanıcının girdiği tevkifat haber verilmeden silinirdi.
- **R5/3.** **Faturasız kipte KDV oranı doğrulaması hiç çalışmaz** ve `kdvOrani: 0` yazılır (KDV'siz davranışın bugünkü dalıyla aynı). Ölçüm: doğrulayıcı normal davranışta oranı koşulsuz denetliyor; kullanıcı orana geçersiz bir şey yazıp sonra kutuyu işaretlerse alan çizilmediği için hata görünmez kalır ve kayıt nedensiz engellenir. Form durumundaki değer **silinmez**, böylece R15 çalışmaya devam eder.
- **R6.** Faturasız kipte KDV yönü (hariç/dâhil) kavramı yoktur: `kdvYonu` null yazılır, girilen tutar doğrudan matrahtır ve ayırma yapılmaz.
- **R6/2.** **Dâhil girilmiş bir kalemde kutu işaretlenince girilen rakam korunur ve anlamı matraha döner.** Ölçüm: dâhil girilmiş kalemde form tutar alanını hariç artı KDV ile, yani kullanıcının yazdığı rakamla yeniden kuruyor; ayırma kalkınca o rakam doğrudan matrah olur (1.000 + 200 girilmişse matrah 1.200, ödenecek 1.200). Bu bilinçlidir, çünkü ödenen rakam odur; özet bloğu sonucu zaten gösterir. Aynısı tanımda da geçerlidir (tanım girilen rakamı saklar).
- **R7.** **Varsayılan faturalıdır.** Bayrağı olmayan kayıt faturalıdır; göç yazılmaz, bugüne kadar girilmiş bütün kalemler ve tanımlar faturalı sayılır (R21).
- **R8.** Döviz kalem (0153) faturasız olabilir: lira karşılığı bugünkü tek çarpımla hesaplanır, KDV sıfır olduğu için `girilenHaric` girilen rakamı aynen verir.
- **R9.** Kısıtlı gider bayrağı (0076, binek araç) faturasız kalemde de işaretlenebilir ve kuralı değişmez: KDV sıfır olduğu için indirilemeyen KDV sıfır çıkar, kısıtın KKEG matrahı bugünkü gibi matrahtan hesaplanır. İki bayrak birbirini okumaz ve biri ötekini kapatmaz.
- **R10.** Kapsadığı ay sayısı (0092), taksit planı, vade, ödeme hedefleri, para birimi ve tedarikçi seçimi bu işten etkilenmez.
- **R10/2.** **Ödeme almış kalemde bayrak değiştirilebilir** (0153'ün döviz kilidi burada uygulanmaz): işin amacı yanlış girilmiş kalemi düzeltmektir ve kilitlemek kullanıcıyı kaydı silip yeniden girmeye, yani ödeme bağını kaybetmeye zorlardı. Bilinen sonuç: ödenecek tutar KDV kadar düştüğü için kayıtlı ödeme onu aşabilir ve kalem **fazla ödenmiş** görünür (bugünkü yöntem kırılımı bu hâli tanıyor); kullanıcı ödemeyi ödeme penceresinden düzeltir. Taksitli kalemde ödenmiş taksitlerin toplamını aşan düşürme bugünkü plan hatasını verir.

### Gider formu

- **R11.** Normal davranışlı kalemde, tutar ve KDV satırının hemen üstünde onay kutusu: **"Faturasız alım (KDV yok)"**. Varsayılan işaretsiz. Bileşen `GiderAlanlari.jsx`'e yazılır (`KisitAlani` ve `KapsamAlani` emsali) ve aynı bileşen tanım formunda da çizilir.
- **R11/2.** Kutunun yeri tanım formunda da aynıdır: tutar ve KDV satırının **üstünde**. Etiket ancak tutarın üstündeyken "bu rakam KDV'siz" demiş olur.
- **R12.** Kutu işaretliyken: KDV oranı alanı çizilmez, KDV yönü seçimi (`kdvYonuAlani`) çizilmez, tutar alanının etiketi yalnız **"Tutar *"** olur (KDV eki yazılmaz), "KDV oranı gider tarihine göre ön doldurulur" ipucusu çizilmez.
- **R12/2.** **Bu dört madde tek türevden gelir:** formun `yonSecilebilir` türevi faturasız kipte false olur (`kdvYonuSecilebilirMi(dav, girisYonu) && !faturasiz`). Ölçüm: yön seçicisine bağlı **beşinci** bir ipucu daha var ("KDV oranı sıfır olduğu için dâhil ve hariç aynı tutarı verir") ve o ipucu `kdvYonuAlani`'nın içinde değil kardeşidir, yani dört maddeyi tek tek saymak onu kaçırırdı; üstelik ipucunun koşulu oranın sıfır olmasıdır, yani tam da faturasız kipte ekrana gelirdi. Kapıyı tek yerde daraltmak aynı sınıftan yeni bir kaçağı da önler.
- **R13.** Kutu işaretliyken tevkifat kutusu **pasif** ve nedeni yanında yazılır (adlı sabit); kutu işaretlenirken formda duran tevkifat seçimi temizlenir. Doğrulayıcı da faturasız artı tevkifatlı kaydı kabul etmez (ikinci emniyet).
- **R13/2.** **Reddin metni ve yeri yazılıdır:** adlı yeni bir sabit (0164'ün `ISTISNA_TEVKIFAT_HATASI` emsali) ve hata **`tevkifatli` alanına** yazılır. Ölçüm: bugünkü `TEVKIFAT_KDV_SIFIR_HATASI` hatayı `kdvOrani` alanına yazıyor ve o alan faturasız kipte çizilmeyeceği için hata görünmez kalırdı; `tevkifatli` alanının hata yuvası var ve tevkifat kutusu normal davranışta faturasız kipte de çiziliyor. Formun seçimi temizlemesi (R13) bu hatanın normal kullanımda hiç görünmemesini sağlar.
- **R14.** Özet bloğunda (`normal-ozet`) faturasız kalemde KDV satırı çizilmez; yerine tek satırlık ibare durur (adlı sabit, "Faturasız alım, KDV hesaplanmaz" gibi). "Ödenecek" satırı ve "Gider toplamına X girer" satırı kalır ve matraha eşittir.
- **R14/2.** Faturasız **ve** kısıtlı kalemde kısıt özetinin iki KDV satırı ("İndirilebilir KDV (%n)", "İndirilemeyen KDV") da çizilmez; "Gider tutarı (maliyete giren)" ve KKEG satırları kalır (ikisi de matrahtan türer). Ölçüm: blok tek yerde (`KisitOzetSatirlari`) dört satır çiziyor, ikisi KDV; sıfır yazmaları yanlış değil ama R14'ün gerekçesi burada da geçerli.
- **R15.** Kutu işaretlenip kaldırıldığında KDV oranı alanı geri gelir ve gider tarihinin oranıyla dolar (kullanıcı oranı elle değiştirmişse onun değeri korunur, bugünkü `_kdvElle` kuralı).
- **R15/2.** Kutu kaldırılınca KDV **yönü** "hariç" olarak döner; kutu işaretlenmeden önceki "dâhil" seçimi geri gelmez (R6 yönü kavram olarak kapattığı için form durumunda saklanmaz). Tutar alanındaki rakam iki yönde de aynen kalır (R6/2).

### Kalem listesi ve tanım

- **R16.** Dönem Raporu'nun kalem listesinde faturasız kalemin KDV hücresi tutar ve oran yazmaz: `—` ve altında soluk **"faturasız"** ibaresi (kendi test kimliğiyle). "0,00" ve "%0" yazılmaz.
- **R16/2.** Faturasız **ve** kısıtlı kalemde hücre yalnız bu ikisini taşır: KDV hücresinin "indirilebilir 0,00" satırı çizilmez ve tutar hücresindeki kısıt rozeti yalnız oranı yazar ("%70 indirilebilir"), sıfır tutarlı "indirilemeyen KDV" eki düşer. Gerekçe R16'nın kendisi: Intent'in şikâyeti sıfırın ne anlama geldiğinin okunamamasıdır, aynı belirsizlik kısıtlı satırda yeniden üretilmez.
- **R17.** KDV alt toplamı ve indirilebilir KDV alt toplamı değişmez (faturasız kalemin katkısı sıfırdır).
- **R18.** Tekrarlayan tanım işareti taşır: tanım formunda aynı kutu çizilir, kutu işaretliyken KDV oranı ve KDV yönü alanları çizilmez, tanım listesinde "Faturasız" ibaresi görünür ve "KDV hariç/dâhil girildi" ibaresi çizilmez.
- **R18/2.** **Kalemin dört kuralı tanıma da birebir uygulanır:** tutar alanının etiketi yalnız "Tutar" olur (ölçüm: etiket bugün yön kapısından geliyor, yani faturasız tanımda "Tutar (KDV hariç)" kalırdı, Intent'in şikâyetinin ta kendisi), yön ve oran alanları çizilmez, tevkifat kutusu pasif ve nedenli olur, kutu işaretlenirken tevkifat seçimi temizlenir ve tanım doğrulayıcısı da R13/2'nin hatasını verir. Ölçüm: tanımın tevkifatı boş oranda reddedilmiyor (`kdvBosSerbest`) ve tekrarlayan üretim onu kaleme taşıyor, yani faturasız tanım her ay tevkifatlı kalem üretirdi.
- **R18/3.** Tanım kaydında da `kdvOrani: 0` ve `kdvYonu: null` saklanır (kalemle tek kural) ve liste hücresinin **birinci** satırı faturasız tanımda adlı sabitle "Faturasız" olur. Ölçüm: o satır bugün `KDV %n` ya da boş oranda "KDV tarihe göre" yazıyor; R18 yalnız ikinci satırı (yön) kaldırdığı için faturasız tanım "KDV %0" ya da "KDV tarihe göre" yazardı.
- **R18/4.** Bayrak tanım kaydına **açıkça** yazılır (tevkifat ve kısıtın `alanlar` emsali) ve form durumunun boş hâline eklenir. Ölçüm: tanım kaydı alan alan kuruluyor ve düzenlemede kaydın tamamı değiştiriliyor, yani açıkça yazılmayan bir alan dokunulmadan kaydedilen tanımda sessizce düşer (0095, 0114 ve 0153'te yaşanan tuzak).
- **R18/5.** **Kayıtlı faturasız tanımın formu KDV oranı boş ("tarihe göre") açılır** (R15'in tanım karşılığı, kalemdeki Karar 21). Triyaj (2026-12-11): tanım kayıttaki 0 oranla açılıyordu; kutu kaldırılınca tanım faturalı ama açıkça %0 KDV'li kalem üretirdi ve "tarihe göre" hâline dönemezdi.
- **R19.** `tekrarlayanUret` faturasız tanımdan ürettiği kaleme bayrağı taşır ve `kdvOrani: 0` ile `kdvYonu: null` yazar; bugünkü "tanımda oran yoksa üretim ayının oranını yaz" kuralı faturasız tanımda uygulanmaz.
- **R20.** 0071'in sıfır tutarlı tekrarlayan kalem kuralı değişmez: faturasız tanım da tutarsız kalem üretebilir ve "Tutar girilmedi" rozetini alır.

### Veri ve tüketiciler

- **R21.** Sütun dört nokta kuralıyla iki tabloya eklenir (`SCHEMA_SQL`, `applyColumnMigrations`, `INSERT`, okuma eşlemesi); INTEGER, 0076'nın `kisitYaz`/`kisitOku` deseniyle.
- **R21/2.** Kapalı değerin iki katmanı ayrıdır (emsalin kendisi): **sütuna null yazılır**, **okunan gövdeye hiç yazılmaz** (null da değil; sunucu karşılaştırması yokluk ile null'ı ayırır).
- **R22.** İndirilecek KDV toplamı (`hesaplaGiderRaporu`), Finans ve Giderler'in KDV Karşılaştırması kartı ve dönemin beyan rakamı kendiliğinden düzelir: faturasız kalem artık sıfır katkı verir. Bu dosyalara kural yazılmaz (R4).
- **R23.** Tedarikçi ekstresinin borç ayrıntısı (0156) faturasız kalemde KDV ve tevkifat satırlarını çizmez, köprü "Matrah = Tedarikçiye ödenecek" olur. Bu, 0156'nın "tutarı sıfır satır çizilmez" kuralından kendiliğinden doğar; ekstre dosyasına kural yazılmaz.
- **R24.** Aylık Gider ve Kasa Raporu'nun kalem tabloları KDV sütunu taşımadığı için değişmez; raporun "İndirilecek KDV" özet satırı R22 ile düzelir.
- **R25.** Kâr ve Vergi (0167) bu bayrağı okumaz: faturasız kalem bugünkü gibi türünün kâr zarar satırına girer, KKEG önerisine katkı vermez (C1).

---

## Constraints

### Uyulması zorunlu

- **C1.** **Faturasız olmak KKEG üretmez.** Bayrak yalnız KDV'yi kapatır. Kâr ve Vergi'nin KKEG eşlemesi tür düzeyinde kalır ve bu alanı okumaz. (Takım Yöneticisi kararı; gerekçe Intent'te.)
- **C2.** **Ad tuzağı:** satış tarafında "Faturasız Yurtiçi" bir **satış tipidir** (`SALE_TYPES`) ve `karVergi.js`'in `FATURASIZ_TIPLER` kümesi o tipleri sayar. Gider kaleminin `faturasiz` alanı bambaşka bir kavramdır. İki taraf birbirinin alanını okumaz (tarama).
- **C2/2.** **Taramanın şekli yazılıdır, yoksa ilk koşuda kırılır:** ölçüt kimlik bazlıdır (kalem ya da tanım okuması `.faturasiz` ve `faturasizMi(`), satış tarafının dört adı (`FATURASIZ_TIPLER`, kâr zarar metin anahtarı `faturasiz`, `faturasizK` ile `faturasizDoviz`, ekranın `kz-faturasiz` kimliği) tam yollu gerekçeli istisna listesinde sayılır ve liste eskiyince tarama kırılır (0138 emsali). Ölçüm: `faturasiz` **alan adı** kaynakta boştur (satış tarafı `faturali` ve `faturaTipi` kullanır), yani 0023'ün "mesai" dersi gibi bir ad değişikliği gerekmiyor; düz metin araması ise bugünkü dört ada çarpar.
- **C3.** Tek okuma yolu (R3), tek hesap yeri (R4) ve tek yazma yolu (R5) korunur; ekranlar KDV sıfırlama kuralı yazmaz. Tek istisna formun kendi önizlemesidir: sentetik kalem nesneleri motorun dışında kurulduğu için bayrağı ve sıfır oranı form türetir (R4/3), hesabı yine motor yapar.
- **C4.** **Bayrak kapalıyken bütün çıktılar spec öncesiyle birebir aynıdır** ve bu altın dosyayla gösterilir (`tests/fixtures/0182-once.json`, spec öncesi koddan üretilir).
- **C5.** Kullanıcıya görünen bütün metinler Türkçedir ve adlı sabitlerden okunur.
- **C6.** Yeni izin, yeni veri bölümü, yeni sunucu kuralı ve yeni kilit alanı yoktur (`giderler` bölüm düzeyinde güvenilir).
- **C7.** Göç yazılmaz (R7).

### KAPSAM DIŞI

- **X1.** Faturasız kalemin Kâr ve Vergi'de KKEG sayılması ya da vergi matrahından çıkarılması — *neden:* C1, Takım Yöneticisi kararı. İstenirse ayrı iş.
- **X2.** Kira, personel ve SGK kaleminde faturasızlık — *neden:* personel ve SGK'da KDV zaten hesaplanmıyor (`kdvliMi` false); kira kaleminin brüt/net ve stopaj dünyası ayrı ve faturasız kira bugün KDV oranı sıfır girilerek zaten doğru kaydedilebiliyor. Dar tutuldu.
- **X3.** Üç değerli belge türü (fatura / fiş ya da gider pusulası / belgesiz) — *neden:* bu ayrım KDV indirimi değil **gider kabul edilebilirliği** sorusuna ait ve C1 ile birlikte uygulamada bir rakamı değiştirmiyor. İkili bayrak yeterli; fişli alım da "faturalı" kipte girilir (fişte KDV gösteriliyorsa indirilir).
- **X4.** Belge numarası, belge tarihi ya da belge görüntüsü alanı — *neden:* yeni bir evrak kavramı açar, istek bu değil.
- **X5.** Genel aramanın faturasızlığı araması — *neden:* arama kalemin tutarını, tarihini ve metnini arıyor; bayrak bir süzgeç değil.
- **X6.** Dönem Raporu'na faturasız kalem süzgeci ya da özet kartı — *neden:* istek giriş anındaki karışıklık; sayma ihtiyacı doğarsa ayrı iş.
- **X7.** Faturasız kalemde tedarikçi seçiminin zorunlu olmaktan çıkması ya da uyarı verilmesi — *neden:* tedarikçi bugün de zorunlu değil, davranış korunuyor.
- **X8.** Geriye dönük işaretleme aracı (bugüne kadar faturasız girilmiş kalemleri toplu işaretleme) — *neden:* Takım Yöneticisi göç istemedi; kullanıcı gerekirse kalemi tek tek düzenler.
- **X9.** Satış tarafı — *neden:* orada `faturaTipi` zaten var ve KDV'yi kapatıyor.

---

## Context

Bütün ölçümler `c9c74be8` üzerinde yapıldı.

**KDV oranı ön doldurulur ve etiket "KDV hariç" der.** `GiderForm.jsx:36` yeni kalemi kurarken:

```js
kdvOrani: tutarMetni(getKdvRateForDate(tarih, kdvRates)), stopajOrani: tutarMetni(giderAyarlari?.stopajOrani ?? 20),
```

`GiderForm.jsx:120` gider tarihi değişince oranı yeniden yazar (kullanıcı orana dokunmadıysa, `_kdvElle`). Tutar alanının etiketi `GiderForm.jsx:431`'de üç hâlli: KDV'siz davranışta "Tutar *", dâhil kipte "Tutar (KDV dâhil) *", öteki hâlde "Tutar (KDV hariç) *". Faturasız alımda hiçbiri doğru değil: girilen rakam ödenen rakamdır ve KDV diye bir şey yoktur.

**KDV'nin tek hesap yeri.** `gider.js:212`:

```js
const kdvKurus = (k, dav) => (!kdvliMi(dav) ? 0 : Math.round(kurus(k.tutar) * (Number(k.kdvOrani) || 0) / 100));
```

Bu fonksiyonu okuyanlar: `odenecekKurus` (satır 333), `kisitHesabi` (279), `kalemVergiKirilimi` (342, ekstre köprüsü), `kalemKdv` (328, liste ve form önizlemesi), `tevkifatKurus` (230) ve `hesaplaGiderRaporu`'nun indirilecek KDV toplamı (1269). Bayrağı burada okumak, aynı kuralı altı yere yazmaktan güvenli.

**Şişen indirilecek KDV.** `gider.js:1269` dönem raporunda `indKdv += kh.indirilebilirK`; `kisitHesabi` kısıt yoksa bütün KDV'yi indirilebilir sayar. Rapor nesnesinin `indirilecekKdv` alanı Finans'ın ve Giderler'in KDV Karşılaştırması kartına, oradan da "ödenmesi muhtemel KDV" rakamına giriyor. Faturasız kalemde oran yüzde 20 kalırsa beyan rakamı yanlış çıkar; bu, karışıklığın görünmeyen ama en pahalı sonucu.

**Kayıt bugün iki anlamlı.** Kalem listesinin KDV hücresi (`DonemRaporu.jsx:399`) `tl2(kalemKdv(k, d))` ve altında `%{k.kdvOrani ?? 0}` yazıyor. Oranı sıfır kalem ile faturasız kalem ekranda aynı görünüyor.

**Desen hazır.** 0076'nın `kisitliGider` bayrağı tam olarak bu şekli taşıyor: kalemin alanı, tek kapı (`kisitliGiderMi(dav)`), tek hesap (`kisitHesabi`), ortak bileşen (`KisitAlani`, kalem ve tanım formu), iki tabloda iki sütun (`GIDER_KISIT_COLUMNS`), kapalıyken gövdeye yazılmayan değer (`kisitYaz`/`kisitOku`, `db.cjs:701`), ve bayraksız veride birebir eski çıktıyı koruyan altın dosya. Bu spec aynı iskeleti tek sütunla tekrar eder.

**Tevkifat faturasızla çelişir.** `gider.js:237` zaten şunu söylüyor: `TEVKIFAT_KDV_SIFIR_HATASI` = "KDV'si olmayan faturada tevkifat olmaz; KDV oranını girin ya da tevkifat kutusunu kapatın." Yani doğrulayıcı bugün de faturasız artı tevkifatlı durumu reddediyor, ama hatayı KDV oranı alanına yazıyor; faturasız kipte o alan çizilmeyeceği için hata görünmez kalırdı. Bu yüzden R13 kutuyu pasif yapar ve işaretlenirken seçimi temizler (0164'ün KDV istisnası işaretinin tevkifat alanlarını silmesiyle aynı desen).

**Ekstre kendiliğinden düzelir.** 0156'nın borç ayrıntısı köprüsü tutarı sıfır olan satırı çizmiyor, yani faturasız kalemde KDV ve tevkifat satırları düşer ve köprü "Matrah = Tedarikçiye ödenecek" olur. Ekstre dosyasına dokunulmaz, yalnız kriter ölçülür.

**Mevzuat notu (bilgi).** KDV indirimi için verginin belgede gösterilmesi şart; bu belge her zaman fatura olmak zorunda değil, işletme tüketimine yönelik ve fatura düzenleme sınırını aşmayan alımlarda ödeme kaydedici cihaz fişiyle de indirim kabul ediliyor. Asıl faaliyete konu mal alımında ise fatura zorunlu. Hiç belge yoksa ne KDV indirilir ne de gider vergi matrahından düşülür. Uygulama bu ayrımı denetlemez (X3): fişte KDV gösteriliyorsa kullanıcı kalemi faturalı kipte girer, hiç belge yoksa faturasız kipte girer ve C1 gereği uygulama onu yine de yönetim gideri olarak izler.

### Ölçüm tablosu

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Yeni kalem formunun KDV oranı | Gider tarihinin oranıyla ön dolu (`GiderForm.jsx:36`, `:120`) |
| B | Tutar etiketinin üç hâli | KDV'siz davranış, dâhil, hariç (`GiderForm.jsx:431`); faturasız hâli yok |
| C | KDV'nin tek hesap yeri | `gider.js:212` `kdvKurus`; altı tüketici onu okuyor |
| D | İndirilecek KDV toplamı | `gider.js:1269`, rapor alanı `indirilecekKdv`; Finans ve Giderler kartına gidiyor |
| E | Liste KDV hücresi | `DonemRaporu.jsx:399`; faturasız ile oranı sıfır kalem ayırt edilemiyor |
| F | Tevkifatın KDV sıfır kuralı | `gider.js:246`; hata KDV oranı alanına yazılıyor |
| G | Kısıt hesabı KDV sıfırken | `indirilemeyenK` sıfır, `kkegMatrahK` matrahtan; iki bayrak çakışmıyor (`gider.js:278`) |
| H | 0076'nın sütun deseni | `GIDER_KISIT_COLUMNS` iki tabloda, `kisitYaz`/`kisitOku` kapalı değeri gövdeye yazmıyor (`db.cjs:696`, `:1340`) |
| I | Tanım formunun KDV yolu | `SettingsGiderTanimlari.jsx:62`; boş oran "tarihe göre" demek (`kdvBosSerbest`) |
| J | Tanım listesinin KDV ibaresi | `SettingsGiderTanimlari.jsx:126` "KDV dâhil/hariç girildi" |
| K | Tekrarlayan üretimin oran kuralı | `gider.js:1095` `t.kdvOrani ?? getKdvRateForDate(tarih, kdvRates)` |
| L | Ekstre köprüsü | `kalemVergiKirilimi` (`gider.js:338`) `kdvKurus`'u okuyor; 0156 sıfır satırı çizmiyor |
| M | Raporun kalem tabloları | KDV sütunu yok (`giderRaporu.js:119`); yalnız özet satırı etkilenir |
| N | Ortak alan bileşenlerinin yeri | `GiderAlanlari.jsx:27` `KisitAlani`, `:54` `KapsamAlani`; yeni bileşen oraya |
| O | Özet bloğunun koşulu | `GiderForm.jsx:519` normal davranış, tutar sıfırdan büyük, tevkifat kutusu kapalı |
| P | Satış tarafındaki ad çakışması | `karVergi.js:96` ve `:357` `FATURASIZ_TIPLER` satış tipi kümesi (C2) |

### QA turunda ölçülenler (2026-12-11)

Bütün ölçümler yine `c9c74be8` üzerinde yapıldı.

| # | Ölçüm | Sonuç |
|---|---|---|
| A | Özetin KDV önizlemesi | Sentetik nesne: `kalemKdv({ tutar, kdvOrani })`, oran form durumundan (R4/3) |
| B | Ödeme planı ve ödeme hedefleri | İki sentetik nesne daha (`kalemBenzeri`, `onizlemeKalem`); tevkifat ve kısıt bayrakları yayılımla taşınıyor (R4/3) |
| C | Tevkifatın bugünkü doğrulaması | Kutu kapalıyken alanları siliyor, açıkken hatayı `kdvOrani` alanına yazıyor (R5/2, R13/2) |
| D | `tevkifatli` alanının hata yuvası | Var ve kutu normal davranışta her zaman çiziliyor, yani hata görünür (R13/2) |
| E | KDV oranı doğrulaması | Normal davranışta koşulsuz; geçersiz metin çizilmeyen alanda görünmez hata doğurur (R5/3) |
| F | Yön seçicisinin beşinci ipucusu | "dâhil ve hariç aynı tutarı verir"; `kdvYonuAlani`'nın kardeşi, koşulu oranın sıfır olması (R12/2) |
| G | Tanım formunun tutar etiketi | Yön kapısından geliyor, faturasız tanımda "Tutar (KDV hariç)" kalırdı (R18/2) |
| H | Tanımın tevkifatı | Boş oranda reddedilmiyor (`kdvBosSerbest`); tekrarlayan üretim onu kaleme taşıyor (R18/2) |
| I | Tanım listesinin birinci satırı | `KDV %n` ya da "KDV tarihe göre"; R18 yalnız ikinci satırı kaldırıyordu (R18/3) |
| J | Dâhil kalemin form tutarı | Hariç artı KDV ile, yani kullanıcının yazdığı rakamla yeniden kuruluyor (R6/2) |
| K | Döviz kilidi emsali | Ödeme almış kalemde para birimi ve kur kilitli (0153 R7); faturasızda uygulanmıyor (R10/2) |
| L | Liste hücresinin kısıt satırları | KDV hücresinde "indirilebilir", tutar hücresinde rozet; faturasızda sıfır yazarlar (R16/2) |
| M | Kısıt özeti | Tek yerde dört satır, ikisi KDV (R14/2) |
| N | Satış tarafındaki dört ad | `FATURASIZ_TIPLER`, metin anahtarı, `faturasizK` ile `faturasizDoviz`, `kz-faturasiz` (C2/2) |
| O | `faturasiz` alan adı | Kaynakta boş; satış tarafı `faturali` ve `faturaTipi` kullanıyor, ad değişikliği gerekmiyor (C2/2) |
| P | Boş `kdvYonu`'nun okunması | Gövdeye hiç yazılmıyor (0071'in boş yön kuralı), yani veritabanı turundan sonra anahtar yok (AC-4) |
| Q | `kalemVergiKirilimi`'nin oranı | Kaydın oranını okuyor; tüketicisi satırı `kdvK > 0` ile kapattığı için bugün zararsız (R4/4) |
| R | Tanım kaydının yazıcısı | Alan alan kuruluyor ve düzenlemede kaydın tamamı değiştiriliyor (R18/4) |

### QA turunda verilen kararlar (2026-12-11)

**Bloklayıcı**

1. **Formun sentetik nesneleri bayrağı taşır ve `kdvOran` faturasızda sıfırdır** (R4/3, C3, AC-30) — *neden:* motora yazılan emniyet bu üç nesneye ulaşmıyor; faturasız kipte ödeme bölümü KDV'li tutarı doldurup kayıt anında reddedilirdi.
2. **Faturasız artı tevkifatlı kayıt reddedilir, sessizce temizlenmez** (R5/2, R13, R13/2, AC-31) — *neden:* spec'in iki maddesi çelişiyordu; sessiz temizlik kullanıcının girdiğini haber vermeden siler, bugünkü hata ise çizilmeyen alana yazıldığı için görünmez kalır.
3. **Faturasız kipte KDV oranı doğrulaması çalışmaz** (R5/3, AC-32) — *neden:* çizilmeyen alanda duran geçersiz değer kaydı nedensiz ve görünmez biçimde engeller.

**Önemli**

4. **R12 tek türevden gelir (`yonSecilebilir && !faturasiz`)** (R12/2, AC-33) — *neden:* yön seçicisine bağlı beşinci bir ipucu var ve koşulu oranın sıfır olması, yani tam da faturasız kipte ekrana gelirdi.
5. **Tanım formuna kalemin dört kuralı birebir** (R18/2, AC-34) — *neden:* etiket "KDV hariç" kalırdı ve faturasız tanım her ay tevkifatlı kalem üretirdi.
6. **Tanım kaydının oranı ve liste satırı** (R18/3, AC-35) — *neden:* faturasız tanım listede "KDV %0" ya da "KDV tarihe göre" yazarak aynı iki anlamlılığı üretirdi.
7. **Dâhil girilmiş rakam korunur, anlamı matraha döner** (R6/2, R15/2, AC-36) — *neden:* ödenen rakam odur; yazılı olmazsa "tutar neden arttı" diye hata sanılır.
8. **Ödeme almış kalemde bayrak değiştirilebilir** (R10/2, AC-37) — *neden:* işin amacı yanlış girişi düzeltmek; kilitlemek kaydı silip yeniden girmeye ve ödeme bağını kaybetmeye zorlar.
9. **Faturasız artı kısıtlı kalemin liste hücresi** (R16/2, AC-38) — *neden:* R16'nın gerekçesi kısıtlı satırda da geçerli, sıfırın anlamı okunamaz.
10. **Faturasız artı kısıtlı kalemin özeti** (R14/2, AC-39) — *neden:* aynı gerekçe; blok tek yerde olduğu için düzeltme tek koşul.
11. **Taramanın şekli ve istisna listesi yazılı** (C2/2, AC-29) — *neden:* düz metin araması bugünkü dört ada çarpar ve geliştirici kuralı gevşetmek zorunda kalır.

**Küçük**

12. **AC-4'ün katmanı ayrıldı** (AC-4, AC-30/2) — *neden:* boş `kdvYonu` gövdeye yazılmıyor, yani doğrulayıcı çıktısı null, okunan gövdede anahtar yok.
13. **`kalemVergiKirilimi`'nin oranı faturasızda sıfır** (R4/4, AC-40) — *neden:* alanı okuyacak yeni bir tüketici yanlış oranı yazar.
14. **AC-9'un gerekçesi düzeltildi** (AC-9) — *neden:* güncellenmemiş bilgisayar bayrağı yazamaz, yalnız düşürür; kriter motor emniyeti olarak kalır.
15. **Sürüm notunun sonucu keskinleştirildi** (Definition of Done) — *neden:* bayrak düşse de oran sıfır kaldığı için rakamlar bozulmaz; KDV ancak o bilgisayarda gider tarihi değiştirilirse geri doğar.
16. **Kutunun yeri tanımda da yazılı** (R11/2, AC-41) — *neden:* etiket ancak tutarın üstündeyken anlamlı.
17. **Bayrak tanım kaydına açıkça yazılır** (R18/4, AC-42) — *neden:* alan alan kurulan kayıtta yazılmayan alan dokunulmadan kaydedilen tanımda düşer.
18. **Sütun ile gövde katmanı ayrıldı** (R21/2, AC-24) — *neden:* cümle yanlış okunursa geliştirici alanı INSERT'ten çıkarmaya çalışır.

### QA turu karar kaydı (2026-12-11)

| # | Derece | Karar | İşlendiği yer |
|---|---|---|---|
| 1 | Bloklayıcı | Sentetik nesneler ve sıfır oran | R4/3, C3, AC-30 |
| 2 | Bloklayıcı | Tevkifat reddi | R5/2, R13, R13/2, AC-31 |
| 3 | Bloklayıcı | Oran doğrulaması atlanır | R5/3, AC-32 |
| 4 | Önemli | Tek türev `yonSecilebilir` | R12/2, AC-33 |
| 5 | Önemli | Tanım formunun dört kuralı | R18/2, AC-34 |
| 6 | Önemli | Tanımın oranı ve liste satırı | R18/3, AC-35 |
| 7 | Önemli | Dâhil rakamın anlamı | R6/2, R15/2, AC-36 |
| 8 | Önemli | Ödeme almış kalem | R10/2, AC-37 |
| 9 | Önemli | Kısıtlı faturasız hücre | R16/2, AC-38 |
| 10 | Önemli | Kısıtlı faturasız özet | R14/2, AC-39 |
| 11 | Önemli | Taramanın şekli | C2/2, AC-29 |
| 12 | Küçük | AC-4'ün katmanı | AC-4, AC-30/2 |
| 13 | Küçük | Kırılımın oranı | R4/4, AC-40 |
| 14 | Küçük | AC-9'un gerekçesi | AC-9 |
| 15 | Küçük | Sürüm notu | Definition of Done |
| 16 | Küçük | Kutunun yeri | R11/2, AC-41 |
| 17 | Küçük | Tanım kaydının yazıcısı | R18/4, AC-42 |
| 18 | Küçük | Sütun ile gövde | R21/2, AC-24 |

### Plan turunda verilen kararlar (2026-12-11, Takım Yöneticisi onayı)

20. **İki sentetik nesne oranı `kdvOran`'dan değil, kendi türevinden okur** (R4/3) — *neden:* `kalemBenzeri` ve `onizlemeKalem` oranı doğrudan form durumundan alıyordu, yani R4/3'ün (a) maddesi yalnız özeti düzeltirdi. İki nesne `faturasiz ? 0 : tutarCoz(form.kdvOrani).deger` ile kurulur ve bayrağı da taşır (iki emniyet); faturalı kipte değer bayt bayt eskisidir (C4).
21. **Kayıtlı faturasız kalemin formu gider tarihinin oranıyla ve "elle değil" açılır** (R15, AC-16) — *neden:* kayıt `kdvOrani: 0` taşır; aynen açılsaydı kutu kaldırılınca oran 0 görünürdü. Alan kutu açıkken çizilmediği için açılış değeri görünmez; yeni kalemle aynı davranış ikinci bir kural yazmadan elde edilir.
22. **Kalem ve tanım kaydının ortak çözümü motorda: `faturasizDogrula(form, dav)`** (R5, R18/3, C3) — *neden:* tanım kaydını bileşen kuruyor; kural oraya yazılsaydı ekran KDV sıfırlama kuralı yazmış olurdu (AC-28). `kisitDogrula` ve `tevkifatDogrula` şekli; bileşen yalnız alanları atar.
23. **Faturasız artı tevkifatlı kayıt üretilmez** (AC-12, R5/2) — *neden:* reddedilen kayıt yazılmaz, yani "üç alan silinir" kayıt düzeyinde ölçülemez; ölçüt `tevkifatDogrula`'nın `faturasiz` seçeneğinin alan döndürmemesi ve hatanın `tevkifatli` alanında olmasıdır.
24. **Liste rozeti motordan** (R16/2) — *neden:* ekran bayrağı okumaz; `kisitliRozetMetni` faturasız kalemde yalnız oranı yazar.
25. **Değişen kanıt kümesi ölçümle belirlenir** (DoD) — *neden:* kutu normal davranışlı her gider formunda ve tanım formunda çizildiği için var olan bu ekranlar da değişir; liste, rapor ve tanım listesi gibi faturasız kalem göstermeyen ekranlar 0 piksel kalır.
26. **AC-8 bileşen düzeyinde ölçülür** — *neden:* iki kart da rakamı yalnız rapor nesnesinin `indirilecekKdv`'sinden okur; gerçek `Giderler` ve `Finance` yeterlidir.
27. **AC-37 motor düzeyinde ölçülür; kilit eklenmez** (R10/2) — *neden:* fazla ödeme bugünkü motorda kapanan tutarın ödenecekle sınırlanmasıyla görünür (`_odenen`), yeni gösterge gerekmez.

### Uygulamada verilen kararlar (2026-12-11)

28. **Kalem listesinin metin kıyası ayrı altınla** (AC-25) — *neden:* metin ekranı jsdom ister; `tests/ui/faturasiz-gider-0182-liste-kiyas.test.jsx` ve `0182-liste-once.json` (spec öncesi koddan). Motor kıyası DoD'daki dosyada.
29. **Satış tarafının istisna listesinde `KZ_METIN.faturasiz` iki dosyada** (C2/2) — *neden:* kâr zarar metin anahtarı Kâr ve Vergi raporunda ve tablosunda okunuyor; kimlik taraması onu kalem okuması sanırdı. İstisna tam yollu ve listedeki her ad dosyada gerçekten aranır (eskiyince kırılır).
30. **`form-pencere-boyutu` alan sırası "spec 0182 ile" güncellendi** — *neden:* kutu tutarın üstünde, alan sırasına girer.

---

## Acceptance Criteria

- **AC-1.** Normal davranışlı yeni gider kaleminde "Faturasız alım (KDV yok)" kutusu çizilir ve varsayılan işaretsizdir.
- **AC-2.** Kira, personel ve SGK davranışında kutu çizilmez.
- **AC-3.** Kutu işaretlenince KDV oranı alanı ve KDV yönü seçimi formdan kalkar, tutar alanının etiketi "Tutar *" olur.
- **AC-4.** Kutu işaretli kalem kaydedilince **doğrulayıcının çıktısında** `faturasiz` doğru, `kdvOrani` sıfır ve `kdvYonu` null olur.
- **AC-5.** Kutu işaretsiz kaydedilen kalemin gövdesinde `faturasiz` anahtarı **hiç yoktur** (null da değil).
- **AC-6.** Faturasız kalemin KDV'si sıfırdır ve tedarikçiye ödenecek tutarı matrahına eşittir.
- **AC-7.** Faturasız kalem dönemin indirilecek KDV toplamına katkı vermez.
- **AC-8.** Faturasız kalemli bir dönemde Giderler ve Finans ekranlarındaki KDV Karşılaştırması kartının indirilecek KDV rakamı o kalemi saymaz.
- **AC-9.** KDV oranı yüzde 20 kalmış bir kayıt faturasız işaretini taşıyorsa KDV'si yine sıfır okunur (R4'ün ikinci emniyeti; motor düzeyinde ölçülür). Senaryo güncellenmemiş bir bilgisayar **değildir**: o bilgisayar bayrağı yazamaz, yalnız düşürür ve bayrağı yazan taraf aynı çağrıda oranı sıfırlar. Ulaşılabilir yollar yedekten geri yükleme ve ileride bayrağı yazan başka bir koldur.
- **AC-10.** Faturasız kipte "KDV dâhil" girişi yapılamaz: kayıtta `kdvYonu` null olur ve girilen rakam aynen matrah olarak saklanır.
- **AC-11.** Kutu işaretliyken tevkifat kutusu pasiftir, nedeni yazılır, ve formda duran tevkifat seçimi temizlenir.
- **AC-12.** Doğrulayıcı faturasız artı tevkifatlı kaydı kabul etmez; tevkifatın üç alanı kayıttan silinir.
- **AC-13.** Faturasız kalem kısıtlı gider olarak işaretlenebilir: indirilemeyen KDV sıfır, kısıtın KKEG matrahı bugünkü kuralla hesaplanır.
- **AC-14.** Döviz faturasız kalem kaydedilir: lira karşılığı girilen döviz tutarının kurla çarpımıdır, KDV sıfırdır.
- **AC-15.** Özet bloğunda faturasız kalemde KDV satırı çizilmez, yerine ibare durur; "Ödenecek" ve "Gider toplamına X girer" satırları matraha eşittir.
- **AC-16.** Kutu işaretlenip kaldırıldığında KDV oranı alanı geri gelir ve gider tarihinin oranıyla dolar.
- **AC-17.** Kalem listesinde faturasız kalemin KDV hücresi `—` ve "faturasız" ibaresi gösterir; "0,00" ve "%0" yazmaz.
- **AC-18.** KDV alt toplamı faturasız kalemi saymaz ve öteki kalemlerin toplamı değişmez.
- **AC-19.** Tanım formunda aynı kutu çizilir; işaretliyken KDV oranı ve KDV yönü alanları çizilmez.
- **AC-20.** Faturasız tanım listede "Faturasız" ibaresi gösterir ve "KDV hariç/dâhil girildi" ibaresini göstermez.
- **AC-21.** Faturasız tanımdan üretilen kalem bayrağı taşır, `kdvOrani` sıfır ve `kdvYonu` null olur; üretim ayının oranı yazılmaz.
- **AC-22.** Faturasız tanım tutarsız kalem üretebilir ve kalem "Tutar girilmedi" rozetini alır (0071 kuralı korunur).
- **AC-23.** Tedarikçi ekstresinin borç ayrıntısı faturasız kalemde KDV ve tevkifat satırlarını çizmez; köprünün kapanışı matraha eşittir.
- **AC-24.** Sütun iki tabloda dört noktada tanımlıdır; kapalı değer **sütuna null** yazılır ve **okunan gövdeye hiç** yazılmaz (Electron veritabanı testi).
- **AC-25.** Faturasız kalemi olmayan veride bütün çıktılar (dönem raporu nesnesi, kalem listesi metni, kayıt gövdesi, ekstre, Aylık Gider ve Kasa Raporu, KDV karşılaştırması) spec öncesiyle birebir aynıdır (altın `0182-once.json`).
- **AC-26.** Kâr ve Vergi tabloları ve KKEG önerisi faturasız kalemden etkilenmez; `karVergi.js` bayrağı okumaz (tarama).
- **AC-27.** Yeni izin, yeni veri bölümü, yeni sunucu kuralı ve yeni kilit alanı eklenmemiştir (tarama).
- **AC-28.** `src/components` altında `.faturasiz` okuması yalnız gider formu ve tanım formunun kendi form durumundadır; başka ekran bayrağı okumaz ve hiçbir ekran KDV sıfırlama kuralı yazmaz (tarama, gerekçeli istisna listesi tam yollu).
- **AC-29.** Gider kaleminin bayrağı ile satış tipi kümesi (`FATURASIZ_TIPLER`) birbirini okumaz: tarama kimlik bazlıdır, satış tarafının dört adı tam yollu gerekçeli istisna listesinde sayılır ve liste eskiyince tarama kırılır (C2/2).


**QA turunda eklenen kriterler (2026-12-11)**

- **AC-30.** Faturasız kipte formun özeti, ödeme planı önizlemesi ve ödeme bölümünün hedef tutarları KDV'siz çıkar; "Hepsini ödendi işaretle" matrahı doldurur ve kayıt reddedilmez.
- **AC-30/2.** Kutu işaretli kalem veritabanı turundan sonra `faturasiz` doğru ve `kdvOrani` sıfır taşır; `kdvYonu` anahtarı okunan gövdede **yoktur**.
- **AC-31.** Faturasız artı tevkifatlı kayıt adlı bir hatayla reddedilir ve hata `tevkifatli` alanında görünür.
- **AC-32.** KDV oranı alanında geçersiz bir değer dururken kutu işaretlenip kaydedilen kalem geçer ve `kdvOrani` sıfır yazılır.
- **AC-33.** Faturasız kipte "KDV oranı sıfır olduğu için dâhil ve hariç aynı tutarı verir" ipucusu çizilmez.
- **AC-34.** Tanım formunda faturasız kipte tutar etiketi yalnız "Tutar" olur, yön ve oran alanları çizilmez, tevkifat kutusu pasif ve nedenlidir, kutu işaretlenirken tevkifat seçimi temizlenir ve faturasız artı tevkifatlı tanım reddedilir.
- **AC-35.** Faturasız tanımın kaydında `kdvOrani` sıfır ve `kdvYonu` null olur; liste hücresinin birinci satırı "Faturasız" yazar ve "KDV %0" ile "KDV tarihe göre" yazmaz.
- **AC-36.** KDV dâhil girilmiş bir kalemde kutu işaretlenince tutar alanındaki rakam değişmez ve matrah olarak kaydedilir; ödenecek tutar ona eşittir.
- **AC-37.** Ödeme almış kalemde kutu işaretlenebilir ve kayıt geçer; kayıtlı ödeme yeni tutarı aşarsa kalem fazla ödenmiş görünür.
- **AC-38.** Faturasız ve kısıtlı kalemin KDV hücresi "indirilebilir" satırı çizmez; tutar hücresindeki kısıt rozeti yalnız oranı yazar.
- **AC-39.** Faturasız ve kısıtlı kalemin özetinde iki KDV satırı çizilmez; gider tutarı ve KKEG satırları durur.
- **AC-40.** Faturasız kalemde `kalemVergiKirilimi`'nin `kdvOrani` alanı sıfırdır.
- **AC-41.** Kutu tanım formunda da tutar ve KDV satırının üstünde çizilir.
- **AC-42.** Faturasız bir tanım maliyet alanlarına dokunulmadan düzenlenip kaydedilince işaret düşmez.

---

## Definition of Done

- [ ] Tüm kabul kriterleri karşılandı; kriter → test eşlemesi tabloyla gösterildi ve tabloda **hangi koşucu** sütunu var.
- [ ] Her kriterin testi var ve test adı `AC-<n>: <metin>` taşıyor.
- [ ] Motor ve tarama testleri `tests/faturasiz-gider-0182.test.js`'te; ekran kriterleri `tests/ui/faturasiz-gider-0182.test.jsx`'te; kıyas `tests/faturasiz-gider-0182-kiyas.test.js`'te (altın spec öncesi koddan üretildi).
- [ ] Kullanıcıya görünen bütün metinler Türkçe ve adlı sabitlerden geliyor.
- [ ] `CLAUDE.md`'ye bu spec'in bölümü eklendi: kalemin bayrağı, tek kapı, tek hesap yeri, tek yazma yolu, KKEG üretmediği (C1) ve satış tipiyle ad tuzağı (C2).
- [ ] **Görsel kanıt** eklendi (`docs/evidence/0182-piksel-raporu.json`) ve kapanışta taban raporu (`docs/evidence/0182-taban-piksel-raporu.json`) bugünkü kodla üretildi; gider formunun ve tanım formunun değişen hâlleri `beklenen: "degisti"` + onay satırıyla kaydedildi, kapanışta `ayni`ye çevrildi; faturasız kalemi olmayan ekranlar sıfır piksel fark verdi.
- [ ] Sürüm notu yazıldı: **önce sunucu bilgisayarı**, sonra bütün istemciler; güncelleme bitene kadar faturasız kutusu işaretlenmez. Güncellenmemiş bir bilgisayarda kalem düzenlenirse işaret düşer ama `kdvOrani` sıfır kaldığı için **rakamlar bozulmaz**, kayıt yalnız yeniden iki anlamlı olur; KDV ancak o bilgisayarda gider **tarihi** değiştirilirse (oranın ön doldurulması) geri doğar.
- [ ] `npm test` yeşil (çıktısıyla), `npm run lint` hata sayısı sıfır.
- [ ] Takım Yöneticisi onayladı. **Commit ve sürüm yayını yalnız açık talimatla yapılır.**
- [ ] **SCORECARD dolduruldu** ve spec `specs/done/` klasörüne taşındı.

---

## SCORECARD

| Ölçüt | Değer | Not |
|---|---|---|
| **Spec revizyon sayısı** | 2 | QA turu (18 bulgu) |
| **Düzeltme turu sayısı** | 1 | triyaj (3 bulgu) |
| **Bulgu gerçek/gürültü oranı** | 3 / 0 | iki gerçek kusur (tanımın oranı, R15'in tarih yarısının testi), bir ölü satır yorumu |
| **Regresyon sayısı** | 0 | |
| **Kaçan hata** | 1 | kayıtlı faturasız tanım oran 0 ile açılıyordu (kalemde Karar 21 ile kapatılmış kural tanıma taşınmamıştı) |

**Bu spec'ten çıkarılan ders:** Bir kalem kuralı "tanıma da birebir" deniyorsa form açılışı da dahil her adım iki forma ayrı ayrı uygulanmalı; kayıt ile form durumunun farklı değer taşıdığı yerler (oran 0 saklanır, form tarih oranıyla açılır) iki formda ayrıca sınanır. Motor emniyeti formun sentetik önizleme nesnelerine ulaşmaz; mutasyon bunu ilk denemede gösterdi.
