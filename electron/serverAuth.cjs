// Sunucu tarafı yazma yetkisi — istemcinin gönderdiği tam veri blob'unda hangi
// bölümlerin değiştiğini bulur ve kullanıcının o bölümü yazma izni olup olmadığını
// denetler. İzin sistemi (src/lib/permissions.js) yalnızca arayüzde çalıştığı için,
// elle HTTP isteği atan bir istemci bu denetim olmadan tüm veriyi ezebilirdi.
//
// Saf modül: Electron/SQLite bağımlılığı yok, node altında test edilebilir.
// BLOB_SECTIONS burada tek kaynaktan tanımlanır; electron/db.cjs buradan alır ki
// yeni bir veri bölümü eklenince SECTION_GROUP haritası da güncellenmezse test kırılsın.

// Kalıcı veri bölümleri (SQLite'a yazılan durum dizileri/nesneleri).
const BLOB_SECTIONS = [
  "customers", "services", "partSales", "payments", "dealers", "stock", "notes",
  "parts", "partStock", "partStockLog", "gorusmeler", "dosyalar", "kalipDefs", "standardModels",
  "customModels", "factory", "appSettings", "teklifler", "faturalar", "uretimFormlari",
  "partTypeDefs", "calisanlar", "yedekParcaSatislar",
  // Ortaklar listesi (spec 0168)
  "ortaklar",
  // Gider kaydı (spec 0001)
  "giderler", "giderTanimlari", "giderTurleri", "tedarikciler",
  // Üretim partisi (spec 0022)
  "uretimPartileri",
  // Kasa ve ödeme hareketleri (spec 0024 A)
  "kasaHesaplari", "hesapHareketleri",
  // Çek portföyü (spec 0040)
  "cekler",
  // Kasa iş listesinden kapsam dışı bırakılanlar (spec 0058)
  "kasaKapsamDisi",
  // Malzeme kataloğu (spec 0132)
  "malzemeler",
  // Kâr ve Vergi dönemleri (spec 0167)
  "vergiDonemleri",
  // Satışa bağlı olmayan gelirler ve gelir türleri (spec 0170 C3)
  "digerGelirler", "gelirTurleri",
  // Satıştan iade (spec 0171 C6)
  "iadeler",
];

// Her veri bölümü hangi izin grubuna bağlı. Gruplar src/lib/permissions.js ile aynı:
// customerActions/dealerActions/evrakActions/stockActions/notActions eylem listeleridir
// (boş dizi = o alanda hiçbir yazma yok); settings ise görünür alt-sekme listesidir.
const SECTION_GROUP = {
  customers: "customerActions",
  services: "customerActions",
  partSales: "customerActions",
  payments: "customerActions",
  // Spec 0040 C11: çek müşteri tahsilatıyla doğar; müşteri grubunda, gider bölümü değildir.
  cekler: "customerActions",
  gorusmeler: "customerActions",
  dosyalar: "customerActions",
  dealers: "dealerActions",
  teklifler: "evrakActions",
  faturalar: "evrakActions",
  stock: "stockActions",
  parts: "stockActions",
  partStock: "stockActions",
  partStockLog: "stockActions",
  uretimFormlari: "stockActions",
  yedekParcaSatislar: "stockActions",
  notes: "notActions",
  kalipDefs: "settings",
  partTypeDefs: "settings",
  calisanlar: "settings",
  ortaklar: "settings", // spec 0168 R2, Karar 40
  // Spec 0132 C5/2: katalog emsali; stockActions seçilmez (0087 C7'nin bilinen sınırı büyümesin).
  malzemeler: "settings",
  standardModels: "settings",
  customModels: "settings",
  factory: "settings",
  appSettings: "settings",
  // Gider kaydı: finans tarafında yazılabilen ilk veri; kendi izin boyutu (C6, plan K22).
  giderler: "giderActions",
  giderTanimlari: "giderActions",
  giderTurleri: "giderActions",
  tedarikciler: "giderActions",
  uretimPartileri: "giderActions",
  vergiDonemleri: "giderActions", // spec 0167 C7, Karar 41: yeni eylem izni yok, gider_tanim
  digerGelirler: "giderActions", gelirTurleri: "giderActions", // spec 0170 C7, C12
  iadeler: "customerActions", // spec 0171 C9, C15: makina iadesi satışın kendi grubunda (cust_iade)
  // Spec 0024 C6/Q7: hesaplar ve hareketler gider izin boyutunda; kendi eylem kimlikleri (kasa_hesap, gider_odeme, virman).
  kasaHesaplari: "giderActions",
  hesapHareketleri: "giderActions",
  // Spec 0058 R12: kapsam dışı kaydı Kasa ekranının verisi; eylem kimliği kasa_hesap (yeni izin boyutu yok, C4).
  kasaKapsamDisi: "giderActions",
};

// İzin nesnesindeki tüm grup anahtarları — kısıtlı kullanıcı tespiti için.
const IZIN_GRUPLARI = ["customerActions", "dealerActions", "evrakActions", "stockActions", "notActions", "settings", "giderActions"];

// Gider bölümleri (spec 0001 C6 kural 3 + plan K6): bu uygulamanın "tabs tanımsız = serbest" kuralının
// TEK istisnası. Sekme listesi tanımsız (veya izin gövdesi hiç olmayan) user rolü gider bölümlerini
// YAZAMAZ; arayüzde de gider sekmesi yalnız açıkça verildiğinde görünür.
const GIDER_BOLUMLERI = new Set(["giderler", "giderTanimlari", "giderTurleri", "tedarikciler", "uretimPartileri", "kasaHesaplari", "hesapHareketleri", "kasaKapsamDisi", "vergiDonemleri", "digerGelirler", "gelirTurleri"]);

// ── Sekme (tabs) düzeyi yazma kısıtı ────────────────────────────────────────────
// REGRESYON: arayüzün "Kullanıcı Ekle" formu izin gövdesine YALNIZ {tabs:[...]} yazıyordu.
// Sunucu tabs'ı hiç tanımadığı için 6 eylem grubunun hepsi tanımsız kalıyor, grupEngelli her
// biri için false dönüyor ve kisitliMi false oluyordu: üç katmanlı denetimin tamamı atlanıyor,
// "Ayarlar sekmesi kapalı" diye oluşturulan kullanıcı curl ile KDV oranını değiştirebiliyordu.
//
// Model: bir bölüm, onu MEŞRU olarak yazabilen ekranların sekmelerine bağlıdır. Kullanıcının
// bu sekmelerinden hiçbiri açık değilse o bölüm salt okunur olmalıdır. Eşleme grup→sekme değil
// bölüm→sekme(ler): bölümler tek bir ekrana ait değil (ör. makina satışı Müşteriler ekranından
// stok düşer, Kalıp Üretim formu Stok sekmesinden müşteri yazar). Grup→sekme kurulsaydı "Stok
// sekmesi kapalı" olan bir kullanıcı makina satamaz hale gelirdi; meşru kullanım kırılırdı.
// Listeler koddan doğrulandı (setX çağıran her bileşenin hangi sekmede render edildiğine bakılarak).
// "settings" her bölümde var: Ayarlar'daki yedek geri yükleme / içe aktarma / çöp kutusu
// gerçekten de tüm bölümleri yazar. "dashboard" yalnız gorusmeler'de (Dashboard görüşme yazar).
// Finans ve Harita sekmeleri hiçbir bölüm yazmaz, o yüzden hiçbir listede yoklar.
// "evrak" (spec 0006 C8): Evrak'tan "CRM'e Kaydet" yedek parça satışı (+ stok hareketi), Extra Kalıp satışı ve
// müşterinin kalıp listesini yazar; yalnız Evrak sekmeli kullanıcı bu yüzden 403 almamalı. Kayıt düzeyindeki
// ekleme izinleri (yedek parça, cust_kalip_add, cust_add) aynen aranır; gevşetme yok.
const BOLUM_SEKMELERI = {
  customers:      ["customers", "dealers", "stock", "settings", "evrak"],
  services:       ["customers", "dealers", "settings", "servis"],
  // "dealers" (spec 0007 C6): bayi modalındaki "Bayi Aracılığıyla Kalıp Satışı" Extra Kalıp yazar; cust_kalip_add aynen aranır.
  partSales:      ["customers", "stock", "settings", "servis", "evrak", "dealers"],
  payments:       ["customers", "settings"],
  // Spec 0040 C11: GIDER_BOLUMLERI'ne girmez; gider sekmesi olmayan tahsilatçı 403 almaz (AC-33), portföydeki işlemler için "gider".
  cekler:         ["customers", "gider", "settings"],
  gorusmeler:     ["customers", "dashboard", "settings"],
  dosyalar:       ["customers", "dealers", "settings", "servis"],
  dealers:        ["dealers", "settings"],
  teklifler:      ["evrak", "settings"],
  faturalar:      ["evrak", "settings"],
  stock:          ["stock", "customers", "settings"],
  parts:          ["settings"],
  // "servis": Servis Panosu'ndaki servis formu, müşteri detayındakiyle aynı — değişen parça
  // seçilince stoktan düşer/geri alır. Servis katı kiosk kullanıcısı (tabs:["servis"]) bu yüzden
  // servis kaynaklı stok hareketini yazabilmeli, yoksa parçalı servis kaydı 403 alır.
  // yedek parça satışı Stok sekmesinin yanı sıra müşteri ve bayi detay modallarından da eklenebilir
  // → stok hareketi (partStock/partStockLog) o sekmelerde de yazılabilmeli, yoksa satış 403 alır.
  partStock:      ["stock", "customers", "dealers", "settings", "servis", "evrak"],
  partStockLog:   ["stock", "customers", "dealers", "settings", "servis", "evrak"],
  uretimFormlari: ["stock", "settings"],
  // yedek parça satışı Stok + müşteri detayı + bayi detayı + Servis Panosu'ndan eklenebilir.
  yedekParcaSatislar: ["stock", "customers", "dealers", "servis", "settings", "evrak"],
  notes:          ["notes", "settings"],
  kalipDefs:      ["settings"],
  partTypeDefs:   ["settings"],
  calisanlar:     ["settings"],
  ortaklar:       ["settings"], // spec 0168
  // Spec 0132 C5/2 (AC-77): Makina Maliyeti malzemeyi yalnız okur; ikinci sekme yazılmaz.
  malzemeler:     ["settings"],
  // Spec 0088 C9: Makina Maliyeti ekranı modelin kâr katsayısını ve Extra Kalıp liste fiyatını yazar.
  standardModels: ["settings", "maliyet"],
  customModels:   ["settings", "maliyet"],
  factory:        ["settings"],
  appSettings:    ["settings", "stock"],
  // Gider kaydı (plan K23). giderler: Ayarlar'dan da yazılır (model yeniden adlandırma zinciri, yedek geri
  // yükleme). giderTanimlari: Gider sekmesindeki üretim uretilenAylar yazar + Ayarlar'daki tanım ekranı ve
  // çalışan silmede tanım kapatma. tedarikciler yalnız Giderler sekmesinde yönetilir
  // (R13, R22): settings izni tek başına gider verisine yazma yolu açmasın.
  giderler:         ["gider", "settings"],
  giderTanimlari:   ["gider", "settings"],
  giderTurleri:     ["settings", "maliyet"], // spec 0088 C9: gider türünün maliyet rolü
  tedarikciler:     ["gider"],
  // Spec 0052 R7: hesap tanımları Kasa sekmesine bağlı (önkoşul ON_KOSUL_SEKMELERI'nde). R8: ödeme hareketleri
  // Giderler'de kalır, çünkü gider formundan ve ödeme penceresinden de yazılır (Kasa'sız gider kullanıcısı öder).
  kasaHesaplari:    ["kasa"],
  hesapHareketleri: ["gider"],
  // Spec 0058 R12: kasa iş listesi kararı Kasa sekmesine bağlı (önkoşul ON_KOSUL_SEKMELERI'nde).
  kasaKapsamDisi:   ["kasa"],
  // Spec 0022 C5 (triyaj bulgu 3): parti tanımları yalnız Giderler sekmesinde yazılır. Makinayı partiye bağlamak
  // `stock` bölümündeki partiId alanıdır, bu bölüme dokunmaz; bu yüzden "stock" burada YOKTUR (eklenseydi etkisiz
  // kalırdı: gider bölümü olduğu için gider sekmesi olmayan kullanıcıyı K6 aynası zaten reddeder).
  uretimPartileri:  ["gider", "maliyet"], // spec 0088 R23: parti yönetimi Makina Maliyeti ekranında
  // Spec 0167 C9: dönem kayıtları yalnız Kâr ve Vergi ekranında yazılır (önkoşul Giderler, SEKME_ON_KOSULLARI).
  vergiDonemleri:   ["karvergi"],
  // Spec 0170 C12: gelir kaydı yalnız Giderler'de, tür listesi Ayarlar › Giderler'de (gider türü deseni).
  digerGelirler:    ["gider"],
  gelirTurleri:     ["settings", "gider"],
  // Spec 0171 C15: iade müşteri detayının zaman çizelgesinden girilir (R30); ikinci spec'te "stock" ve "servis" eklenir.
  iadeler:          ["customers"],
};

// appSettings tek bir bölüm ama iki ayrı sahibi var: asıl ayarlar (KDV, otomatik yedek) Ayarlar
// sekmesine, pinnedPartIds ise Stok > Parça ekranındaki "dashboarda ekle" düğmesine ait. Bölüm
// düzeyinde bakılsaydı ikisinden biri mutlaka yanlış olurdu: Ayarlar'a bağlansa varsayılan
// kullanıcı (Ayarlar kapalı, Stok açık) parça sabitleyemezdi; Stok'a da izin verilseydi asıl
// açık (KDV oranını değiştirme) kapanmazdı. O yüzden appSettings ALAN düzeyinde denetlenir.
const AYAR_ALAN_SEKMELERI = {
  kdvRates:      ["settings"],
  kdvRate:       ["settings"], // eski tek-oranlı veri
  autoBackup:    ["settings"],
  backupFolder:  ["settings"],
  frequency:     ["settings"],
  pinnedPartIds: ["settings", "stock"],
  musteriSutunlari:   ["settings"], // Ayarlar > Uygulama > Müşteri Görünümü (liste fiyat sütunları)
  analizGizliModeller: ["settings"], // Ayarlar > Katalog > Makina Modelleri ("Analiz'de Göster")
  giderAyarlari:  ["settings"], // Ayarlar > Giderler > Gider Ayarları + Firma Çalışanları varsayılan resmi maliyet
  maliyetAyarlari: ["settings", "maliyet"], // spec 0088 R29: Makina Maliyeti › Hesap Ayarları (dönem, varsayılan adet)
  fiyatAyarlari: ["settings"], // spec 0133 R21, C7/2: Ayarlar › Uygulama › Fiyat Ayarları (varsayılan kâr katı, yuvarlama); açıkça yazıldı, eylem izni yok
  vergiAyarlari: ["settings"], // spec 0167 C8: Ayarlar › Firma › Vergi Ayarları; eylem izni yok
  cinsSirasi: ["settings"], // spec 0161 R3, C6: Ayarlar › Uygulama › Cins Sıralaması (sipariş listesinin cins öncelik listesi); açıkça yazıldı, eylem izni yok
  faturaTarihiEsikAy: ["settings"], // spec 0186 R4: Ayarlar › Uygulama › Müşteri Görünümü (açıklık için; varsayılan aynısını verir)
  uretimdeOlmayanModeller: ["settings"], // spec 0091 C4: Ayarlar > Katalog > Makina Modelleri ("Üretimde"); haritada olmasa da AYAR_VARSAYILAN_SEKMELER aynısını verirdi
};
// Hiçbir sekmeye ait olmayan alanlar: otomatik yedekleme her istemcide App.jsx'te çalışır ve
// başarılı yedek sonrası lastBackup yazar — sekmesi olmayan bu yazma engellenirse Ayarlar
// sekmesi kapalı her kullanıcıda otomatik yedek 403 alırdı.
const AYAR_SERBEST_ALANLAR = new Set(["lastBackup"]);
// Haritada olmayan yeni bir alan eklenirse güvenli tarafta kal: Ayarlar sekmesine aitmiş say.
const AYAR_VARSAYILAN_SEKMELER = ["settings"];

// Nesne anahtarlarını sıralayarak kararlı (deterministik) JSON üretir. İstemci veriyi
// yüklerken alan sırasını değiştirebildiği için, alan sırasından kaynaklı sahte
// "değişti" tespitini önler; yalnızca gerçek değer farkları kalır.
function stableStringify(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  // undefined değerli anahtar JSON'da hiç yer almaz; burada da yok sayılmalı. Yoksa veritabanından okunan
  // blob (ör. teklif satisTamam → undefined) ile istemcinin JSON'la geri gönderdiği aynı veri "değişmiş"
  // sayılır ve sekmesi kısıtlı kullanıcı hiçbir değişiklik yapmadığı bölümler yüzünden her kayıtta 403 alır.
  const keys = Object.keys(v).filter(k => v[k] !== undefined).sort();
  return "{" + keys.map(k => JSON.stringify(k) + ":" + stableStringify(v[k])).join(",") + "}";
}

// İki blob arasında değişen bölüm anahtarlarını döndürür. İstemci bir bölümü hiç
// göndermediyse (undefined) o bölüm "dokunulmamış" sayılır.
function degisenBolumler(oldBlob, newBlob) {
  const old = oldBlob || {};
  const yeni = newBlob || {};
  const changed = [];
  for (const key of BLOB_SECTIONS) {
    if (yeni[key] === undefined) continue;
    if (stableStringify(old[key]) !== stableStringify(yeni[key])) changed.push(key);
  }
  return changed;
}

function parsePerms(permissionsJson) {
  if (!permissionsJson) return null;
  try {
    const p = typeof permissionsJson === "string" ? JSON.parse(permissionsJson) : permissionsJson;
    return p && typeof p === "object" ? p : null;
  } catch { return null; }
}

// Bir grup için kullanıcı yazmaktan tümden engelli mi?
function grupEngelli(perms, group) {
  const v = perms[group];
  if (group === "settings") {
    // settings alt-sekme görünürlük listesidir; yalnızca bağlantı sekmesi ("server")
    // varsa kullanıcı hiçbir ayar/veri yazamaz. Tanımsız (dizi değil) = tam erişim.
    if (!Array.isArray(v)) return false;
    return !v.some(x => x !== "server");
  }
  // eylem grupları: boş dizi = tüm ekle/düzenle/sil engelli. Tanımsız = tam erişim.
  return Array.isArray(v) && v.length === 0;
}

// Spec 0052 R7.3: bazı bölümler yazan sekmenin yanında önkoşul sekmeleri de ister (hepsi gerekli). Sunucu
// türetilmiş görünür listeyi değil ham perms.tabs'ı okuduğu için, "kasa" yazılı ama Finans'ı olmayan kullanıcı
// arayüzde göremediği Kasa'nın verisini yazamasın diye istemcideki kasaSuz önkoşulu burada da uygulanır.
const ON_KOSUL_SEKMELERI = {
  kasaHesaplari: ["gider", "finance"],
  kasaKapsamDisi: ["gider", "finance"], // spec 0058 R12 (0052 deseni)
};

// Bir bölüm, kullanıcının açık sekmelerinden hiçbiri tarafından yazılamıyor mu?
// tabs tanımsızsa (dizi değil) tüm sekmeler açık sayılır — mevcut istemci semantiği.
// Spec 0088 C9/2 (plan P1): SEKME düzeyinde önkoşul. `ON_KOSUL_SEKMELERI` bölüme uygulanır; Makina Maliyeti'nin önkoşulu
// (Giderler) oraya yazılsaydı Ayarlar'ı olup Giderler'i olmayan kullanıcının model düzenlemesi de reddedilirdi. Ham sekme
// listesi denetimden önce bundan geçer: önkoşulu sağlanmayan sekme yokmuş sayılır (istemcinin gorunurSekmeler kuralının aynası).
const SEKME_ON_KOSULLARI = { maliyet: ["gider"], karvergi: ["gider"] }; // spec 0167 C9: Kâr ve Vergi de Giderler önkoşullu
const etkinSekmeler = (tabs) => (Array.isArray(tabs) ? tabs.filter(t => (SEKME_ON_KOSULLARI[t] || []).every(o => tabs.includes(o))) : tabs);

function sekmeEngelli(perms, section) {
  const tabs = etkinSekmeler(perms?.tabs);
  if (!Array.isArray(tabs)) return GIDER_BOLUMLERI.has(section); // K6: gider bölümlerinde tanımsız = kapalı
  const yazanSekmeler = BOLUM_SEKMELERI[section];
  if (!yazanSekmeler) return true; // haritada yok → güvenli tarafta reddet
  if (!yazanSekmeler.some(t => tabs.includes(t))) return true;
  return !(ON_KOSUL_SEKMELERI[section] || []).every(t => tabs.includes(t));
}

// appSettings içinde değişen alanlardan ilk izinsiz olanın adını döndürür (yoksa null).
// Yalnız gerçekten DEĞİŞEN alanlara bakar: istemci blob'un tamamını geri yazdığı için
// dokunulmamış alanlar her istekte gelir ve bunlar reddedilmemeli.
function ayarAlanEngelli(perms, eskiAyar, yeniAyar) {
  const eski = eskiAyar || {}, yeni = yeniAyar || {};
  const tumAlanlar = new Set([...Object.keys(eski), ...Object.keys(yeni)]);
  for (const alan of tumAlanlar) {
    if (AYAR_SERBEST_ALANLAR.has(alan)) continue;
    if (stableStringify(eski[alan]) === stableStringify(yeni[alan])) continue;
    const sekmeler = AYAR_ALAN_SEKMELERI[alan] || AYAR_VARSAYILAN_SEKMELER;
    const tabs = etkinSekmeler(perms?.tabs);
    if (Array.isArray(tabs) && !sekmeler.some(t => tabs.includes(t))) return alan;
  }
  return null;
}

// Kullanıcının en az bir bölümde yazma kısıtı var mı? (Yoksa pahalı fark denetimi atlanır.)
// Hem eylem grupları hem sekme görünürlüğü sayılır: yalnız {tabs:[...]} taşıyan bir izin
// gövdesi de kısıtlıdır (regresyon: eskiden false dönüp tüm denetimi atlatıyordu).
function kisitliMi(permissionsJson, role) {
  if (role === "admin") return false;
  const perms = parsePerms(permissionsJson);
  if (!perms) return false;
  if (IZIN_GRUPLARI.some(g => grupEngelli(perms, g))) return true;
  return BLOB_SECTIONS.some(s => sekmeEngelli(perms, s));
}

// ── Gider "zincir" değişiklikleri ────────────────────────────────────────────────
// Gider verisini yalnız Giderler sekmesi olan kullanıcı yazar (C6, K6). İki Ayarlar işlemi ise gider
// verisine zincirleme dokunur ve Giderler sekmesi olmayan kullanıcıda da geçmelidir:
//   1) model yeniden adlandırma (ModelsManager.cascadeRename): yalnız modelSatirlari[].modelAd değişir;
//   2) açık personel tanımı olan çalışanı silme (CalisanManager): tanımın yalnız bitisAy'ı ve kapatildi=true.
// Bu fonksiyon, bir gider bölümündeki değişikliğin YALNIZ bunlardan ibaret olup olmadığını söyler:
// ekleme yok, silme yok, kalan tüm alanlar birebir aynı. Aksi her şey (ödendi, tutar, yeni kalem…) gider
// sekmesi ister.
const ZINCIR_BOLUMLERI = new Set(["giderler", "giderTanimlari"]);
function zincirNormal(section, r) {
  const { modelSatirlari, ...rest } = r || {};
  const n = { ...rest, modelSatirlari: (modelSatirlari || []).map(({ modelAd: _m, ...x }) => x) };
  if (section === "giderTanimlari" && r?.kapatildi === true) { delete n.bitisAy; delete n.kapatildi; }
  return n;
}
function giderZincirDegisikligiMi(section, eskiArr, yeniArr) {
  if (!ZINCIR_BOLUMLERI.has(section) || !Array.isArray(eskiArr) || !Array.isArray(yeniArr)) return false;
  if (eskiArr.length !== yeniArr.length) return false;
  const eskiById = new Map(eskiArr.map(r => [r?.id, r]));
  for (const y of yeniArr) {
    const e = eskiById.get(y?.id);
    if (!e) return false; // yeni kayıt → zincir değil
    if (stableStringify(e) === stableStringify(y)) continue;
    // Tanım kapatma: kapatildi yalnız false→true yönünde; açılan tanım zincir değildir.
    if (section === "giderTanimlari" && e.kapatildi === true && y.kapatildi !== true) return false;
    const eN = zincirNormal(section, { ...e, kapatildi: y.kapatildi === true ? true : e.kapatildi });
    const yN = zincirNormal(section, y);
    if (stableStringify(eN) !== stableStringify(yN)) return false;
  }
  return true;
}
const giderSekmesiVar = (perms) => Array.isArray(perms?.tabs) && perms.tabs.includes("gider");

// K6 aynası: izin gövdesi olmayan veya sekme listesi tanımsız user rolü, değişen bir gider bölümü
// yazıyorsa o bölümün adını döndürür (zincir değişikliği hariç). kisitliMi izinsiz kullanıcıda pahalı
// denetimi atladığı için bu kontrol server.cjs'te her yazımda AYRICA çalışır. tabs dizi ise
// yazmaYetkisiVar'daki gider sekmesi kuralı karar verir.
function giderAynaEngeli(permissionsJson, role, changedSections, oldBlob, newBlob) {
  if (role === "admin") return null;
  const perms = parsePerms(permissionsJson);
  if (Array.isArray(perms?.tabs)) return null;
  return (changedSections || []).find(s => GIDER_BOLUMLERI.has(s) && !giderZincirDegisikligiMi(s, oldBlob?.[s], newBlob?.[s])
    && !(s === "kasaKapsamDisi" && kapsamDisiTemizlikMi(oldBlob, newBlob))) || null;
}

// changedSections içindeki her bölüm için kullanıcının yazma izni var mı?
// İki boyut denetlenir: eylem grubu (customerActions vb.) ve sekme görünürlüğü (tabs).
// Dönüş: { ok: true } veya { ok: false, reddedilenBolum, reddedilenAlan? }.
// oldBlob/newBlob yalnız appSettings alan düzeyi denetimi için gerekir; verilmezse o bölüm
// de bölüm düzeyinde denetlenir (daha katı taraf).
// Not (blob mimarisi sınırı): grup boş değil ama kısmi ise (ör. düzenleyebilir ama
// silemez) blob düzeyinde eylem ayrımı yapılamaz, o yüzden yazmaya izin verilir.
// Bu denetim en büyük açığı kapatır: yetkisiz/salt-okunur kullanıcının bir bölümü ezmesi.
// Spec 0040 Q6: bu yazımdaki çek değişikliklerinin hepsi ciroya giriş ya da ciro iptali mi (yeni/silinen çek yok, yalnız
// durum ve geçmiş değişiyor ve durumun bir ucu "ciro").
function cekYalnizCiroMu(oldBlob, newBlob) {
  const eski = Array.isArray(oldBlob?.cekler) ? oldBlob.cekler : null, yeni = Array.isArray(newBlob?.cekler) ? newBlob.cekler : null;
  if (!eski || !yeni || eski.length !== yeni.length) return false;
  const eskiById = new Map(eski.map(r => [r.id, r]));
  let degisen = 0;
  for (const r of yeni) {
    const e = eskiById.get(r.id);
    if (!e) return false;
    if (stableStringify(e) === stableStringify(r)) continue;
    const { durum: d1, gecmis: _g1, ...a } = e, { durum: d2, gecmis: _g2, ...b } = r;
    if (stableStringify(a) !== stableStringify(b) || d1 === d2 || (d1 !== "ciro" && d2 !== "ciro")) return false;
    degisen++;
  }
  return degisen > 0;
}
// Spec 0049 R15, Q8: tahsilata bağlı olmayan çekler (portföye elle eklenen alınan çek, fabrikanın verdiği çek) bir gider
// ödeme aracıdır; müşteri grubuna değil `gider_odeme`'ye bağlıdır. Bu yazımda eklenen, silinen ya da değişen BÜTÜN çek
// kayıtları (eski ve yeni hâlleriyle) bağsızsa, müşteri grubu kısıtlı kullanıcı `gider_odeme` ile yazabilir.
const bagsizCek = (r) => r && r.paymentId == null;
function cekYalnizBagsizMi(oldBlob, newBlob) {
  const eski = Array.isArray(oldBlob?.cekler) ? oldBlob.cekler : [], yeni = Array.isArray(newBlob?.cekler) ? newBlob.cekler : null;
  if (!yeni) return false;
  const eskiById = new Map(eski.map(r => [r.id, r])), yeniIdler = new Set(yeni.map(r => r.id));
  let degisen = 0;
  for (const r of yeni) {
    const e = eskiById.get(r.id);
    if (e && stableStringify(e) === stableStringify(r)) continue;
    if (!bagsizCek(r) || (e && !bagsizCek(e))) return false;
    degisen++;
  }
  for (const e of eski) if (!yeniIdler.has(e.id)) { if (!bagsizCek(e)) return false; degisen++; }
  return degisen > 0;
}
// Spec 0044 R12, Q5: Kasa ekranından hesap atama. Kasa'yı gören kullanıcının (Giderler + Finans sekmeleri, 0024 C6)
// Müşteriler/Stok sekmesi olmayabilir; bu üç bölümde kayıt eklemeyen/silmeyen ve yalnız `hesapId` değiştiren yazım ona
// açıktır. Yeni izin tanımlanmaz.
// Spec 0056 R20: makina tahsilatı ve verilen çek de (hesap taşımada hesapId'leri değişir).
const TAHSILAT_HESAP_BOLUMLERI = new Set(["services", "partSales", "yedekParcaSatislar", "payments", "cekler"]);
// Spec 0131 C6, C6/2: izinli alanlar bölüme göre. Kasa'dan tahsilat günü düzeltmesi yalnız üç satış bölümünde serbest;
// makina tahsilatında (payments, X2) ve çekte yalnız hesapId.
const TAHSILAT_IZINLI_ALANLAR = {
  services: ["hesapId", "tahsilatTarihi"], partSales: ["hesapId", "tahsilatTarihi"], yedekParcaSatislar: ["hesapId", "tahsilatTarihi"],
  payments: ["hesapId"], cekler: ["hesapId"],
};
const izinliAlanlarSiz = (kayit, alanlar) => { const k = { ...kayit }; for (const a of alanlar) delete k[a]; return k; };
function tahsilatHesabiYalnizMi(section, oldBlob, newBlob) {
  if (!TAHSILAT_HESAP_BOLUMLERI.has(section)) return false;
  const eski = Array.isArray(oldBlob?.[section]) ? oldBlob[section] : null, yeni = Array.isArray(newBlob?.[section]) ? newBlob[section] : null;
  if (!eski || !yeni || eski.length !== yeni.length) return false;
  const eskiById = new Map(eski.map(r => [r.id, r]));
  let degisen = 0;
  for (const r of yeni) {
    const e = eskiById.get(r.id);
    if (!e) return false;
    if (stableStringify(e) === stableStringify(r)) continue;
    const alanlar = TAHSILAT_IZINLI_ALANLAR[section];
    if (stableStringify(izinliAlanlarSiz(e, alanlar)) !== stableStringify(izinliAlanlarSiz(r, alanlar))) return false;
    degisen++;
  }
  return degisen > 0;
}
// Kasa yalnız Giderler ve Finans sekmeleri birlikte açıkken görünür; sekme listesi tanımsız kullanıcı gider sekmesini
// görmez (0001 C6 kural 3), dolayısıyla Kasa'yı da. Spec 0052 R14: bu 0044 istisnası bilerek Kasa sekme iznine
// BAĞLANMAZ; tahsilat hesabını gider + finans sekmeli kullanıcı atar.
// Spec 0058 R20: kapsam dışı girişi yeni blob'a göre geçersiz mi (istemcideki kasa.kapsamGirisiGecersizMi'nin gevşek hâli:
// para birimine bakmaz; yalnız bir girişin silinmesine izin verir, en kötü durumda kayıt iş listesine geri döner).
const KAPSAM_KAYNAK_BOLUM = { servis: "services", kalip: "partSales", yedekParca: "yedekParcaSatislar" };
function kapsamGirisiGecersizMi(g, blob) {
  if (g?.tur === "hareket") {
    const h = (Array.isArray(blob?.hesapHareketleri) ? blob.hesapHareketleri : []).find(m => m && String(m.id) === String(g.kayitId));
    // Spec 0078 R14: çöpteki hareket silinmiş sayılır (soft-delete ile kayıt dizide kalır).
    return !h || !!h.deletedAt || h.hesapId != null || h.cekId != null;
  }
  const bolum = KAPSAM_KAYNAK_BOLUM[g?.kaynak];
  if (!bolum) return true;
  const r = (Array.isArray(blob?.[bolum]) ? blob[bolum] : []).find(x => x && String(x.id) === String(g.kayitId));
  if (!r) return true;
  if (r.deletedAt || r.hesapId == null) return false;
  return (Array.isArray(blob?.kasaHesaplari) ? blob.kasaHesaplari : []).some(h => String(h.id) === String(r.hesapId) && !h.deletedAt); // spec 0078 R14: canlı hesap
}
// Yalnız silme olan (eklenen ya da değişen giriş yok) ve silinen her girişi geçersiz olan yazım: hesap atayan ama kasa_hesap
// izni ya da Kasa sekmesi olmayan kullanıcının kaydı bu temizlik yüzünden 403 almasın.
function kapsamDisiTemizlikMi(oldBlob, newBlob) {
  const eski = Array.isArray(oldBlob?.kasaKapsamDisi) ? oldBlob.kasaKapsamDisi : null, yeni = Array.isArray(newBlob?.kasaKapsamDisi) ? newBlob.kasaKapsamDisi : null;
  if (!eski || !yeni || yeni.length >= eski.length) return false;
  const eskiById = new Map(eski.map(r => [r.id, r]));
  for (const r of yeni) { const e = eskiById.get(r.id); if (!e || stableStringify(e) !== stableStringify(r)) return false; }
  const yeniIdler = new Set(yeni.map(r => r.id));
  return eski.filter(e => !yeniIdler.has(e.id)).every(e => kapsamGirisiGecersizMi(e, newBlob));
}
// Spec 0056 R25 (Q1): hesap taşıma yazımı. Aynı yazımda en az bir kasa hesabı siliniyor; taşınan bölümlerde kayıt
// eklenmiyor ya da silinmiyor; değişen her kayıtta değişen tek alan hesapId / karsiHesapId; eski değer silinen bir hesap,
// yeni değer boş ya da açık (yeni blob'da var, kapalı değil) bir hesap. Bu yazım, kasa_hesap + Kasa sekmesi olan
// kullanıcıda tür izinlerini (gider_odeme / virman / avans) ve müşteri grubunu istemez: taşımada içerik değişmez.
const TASIMA_BOLUMLERI = ["hesapHareketleri", "payments", "services", "partSales", "yedekParcaSatislar", "cekler"];
// Triyaj (0056 R4, C4): istisna yalnız deneme dönemi açıkken geçerlidir; dönem bitince sunucuda da korumalar döner. Dönem
// KAYITLI (eski) blob'un ayarından okunur, aynı yazımda ayarı değiştirerek açılamaz. Kural istemcideki kasa.denemeDonemiAcik
// ile aynı: alan yoksa "2027-01-01", boş dize kapalı, bitiş günü dahil değil; bugün sunucunun yerel tarihi.
const DENEME_DONEMI_VARSAYILAN = "2027-01-01";
const yerelBugunSunucu = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function denemeDonemiAcikSunucu(giderAyarlari, bugun = yerelBugunSunucu()) {
  const v = giderAyarlari?.denemeDonemiBitis;
  const bitis = v === undefined ? DENEME_DONEMI_VARSAYILAN : (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return !!bitis && !!bugun && bugun < bitis;
}
function hesapTasimaYazimiMi(oldBlob, newBlob, bugun = yerelBugunSunucu()) {
  if (!denemeDonemiAcikSunucu(oldBlob?.appSettings?.giderAyarlari, bugun)) return false;
  const eskiH = Array.isArray(oldBlob?.kasaHesaplari) ? oldBlob.kasaHesaplari : [], yeniH = Array.isArray(newBlob?.kasaHesaplari) ? newBlob.kasaHesaplari : null;
  if (!yeniH) return false;
  // Spec 0078 R26: silinen hesap kimlik yokluğundan YA DA bu yazımda yeni dolan deletedAt'ten bulunur (çöp kutusu kimliği
  // dizide bırakır); hedef hesap canlı ve açık olmalıdır.
  const yeniById = new Map(yeniH.map(h => [String(h.id), h]));
  const silinen = new Set(eskiH.filter(h => !h.deletedAt && (!yeniById.has(String(h.id)) || yeniById.get(String(h.id)).deletedAt)).map(h => String(h.id)));
  if (!silinen.size) return false;
  const acik = new Set(yeniH.filter(h => !h.kapali && !h.deletedAt).map(h => String(h.id)));
  let degisen = 0;
  for (const bolum of TASIMA_BOLUMLERI) {
    const yeni = Array.isArray(newBlob?.[bolum]) ? newBlob[bolum] : null;
    if (!yeni) continue;
    const eski = Array.isArray(oldBlob?.[bolum]) ? oldBlob[bolum] : [];
    if (eski.length !== yeni.length) return false;
    const eskiById = new Map(eski.map(r => [r.id, r]));
    for (const r of yeni) {
      const e = eskiById.get(r.id);
      if (!e) return false;
      if (stableStringify(e) === stableStringify(r)) continue;
      const { hesapId: h1, karsiHesapId: k1, ...a } = e, { hesapId: h2, karsiHesapId: k2, ...b } = r;
      if (stableStringify(a) !== stableStringify(b)) return false;
      for (const [o, n] of [[h1, h2], [k1, k2]]) {
        if (stableStringify(o) === stableStringify(n)) continue;
        if (o == null || !silinen.has(String(o))) return false;
        if (n != null && !acik.has(String(n))) return false;
      }
      degisen++;
    }
  }
  return degisen > 0;
}
const tasimaYetkilisi = (perms) => eylemIzinli(perms, "giderActions", "kasa_hesap") && kasaSekmesiVar(perms);
const kasaGorunurMu = (perms) => Array.isArray(perms?.tabs) && perms.tabs.includes("gider") && perms.tabs.includes("finance");
function yazmaYetkisiVar(permissionsJson, role, changedSections, oldBlob, newBlob) {
  if (role === "admin") return { ok: true };
  const perms = parsePerms(permissionsJson);
  const ayna = giderAynaEngeli(permissionsJson, role, changedSections, oldBlob, newBlob);
  if (ayna) return { ok: false, reddedilenBolum: ayna };
  if (!perms) return { ok: true }; // izin tanımsız = tam erişim (mevcut istemci semantiği)
  const tasima = tasimaYetkilisi(perms) && hesapTasimaYazimiMi(oldBlob, newBlob);
  for (const section of changedSections) {
    const group = SECTION_GROUP[section];
    if (!group) return { ok: false, reddedilenBolum: section }; // haritada yok → güvenli tarafta reddet
    if (tahsilatHesabiYalnizMi(section, oldBlob, newBlob) && kasaGorunurMu(perms)) continue;
    if (section === "kasaKapsamDisi" && kapsamDisiTemizlikMi(oldBlob, newBlob)) continue; // spec 0058 R20
    // Spec 0171 Karar 37: stok grubu kısıtlı müşteri kullanıcısı iadenin stok dönüşünü cust_iade ile yazar (yalnız dönüş).
    if ((section === "stock" || section === "partStockLog") && grupEngelli(perms, group) && iadeStokIzinli(perms, oldBlob, newBlob)) {
      if (sekmeEngelli(perms, section)) return { ok: false, reddedilenBolum: section };
      continue;
    }
    if (TASIMA_BOLUMLERI.includes(section) && tasima) continue; // spec 0056 R25
    // Gider bölümleri (C6, K6): Giderler sekmesi yoksa yalnız zincir değişikliği geçer (model adı taşıma,
    // çalışan silmede tanım kapatma), o da yazan Ayarlar sekmesi açıksa. Grup kısıtı (giderActions)
    // zincire uygulanmaz: zincir bir gider işlemi değil, Ayarlar işleminin yan etkisidir.
    if (GIDER_BOLUMLERI.has(section) && !giderSekmesiVar(perms)) {
      if (!giderZincirDegisikligiMi(section, oldBlob?.[section], newBlob?.[section])) return { ok: false, reddedilenBolum: section };
      if (Array.isArray(perms.tabs) && !perms.tabs.includes("settings")) return { ok: false, reddedilenBolum: section };
      continue;
    }
    // yedek parça satışı birden çok boyuta yayılır (müşteri/bayi/pano/stok EKLE izinleri): stok grubu
    // boş olsa da bu izinlerden biri varsa yazılabilmeli, yoksa müşteri/bayi detayından ekleme 403 alırdı.
    if (section === "yedekParcaSatislar") {
      // Bölüm düzeyinde EKLE izinleri gibi SİL izinleri (müşteri detayı / müşteri silme kaskadı) da
      // yeterli; yoksa stok grubu boş bir müşteri kullanıcısı kendi silme iznini kullanamazdı (403).
      // cust_delete de yeterli: müşteri silme kaskadı alıcı-müşteri satışlarını damgalar (kayıt düzeyi
      // denetim eylemDenetimi/kaskadSilmeMi'de — kaskad dışı silme yine reddedilir).
      if (grupEngelli(perms, "stockActions") && !yedekParcaEkleyebilir(perms) && !yedekParcaSilebilir(perms) && !eylemIzinli(perms, "customerActions", "cust_delete") && !eylemIzinli(perms, "dealerActions", "dealer_delete")) return { ok: false, reddedilenBolum: section };
      if (sekmeEngelli(perms, section)) return { ok: false, reddedilenBolum: section };
      continue;
    }
    // dosyalar iki sahipli (müşteri dosyaları + bayi dosyaları): müşteri grubu tümden kapalı ama bayi
    // grubu açıksa ve bu yazımda değişen dosyaların HEPSİ bayi dosyasıysa bölüm yazılabilir (bayi
    // sorumlusu kendi bayi dosyasını künyeden silebilsin, bayi kaskadı geçsin); kayıt düzeyi izinler
    // eylemDenetimi'nde. Blob yoksa/karışıksa eski katı kural (müşteri grubu) geçerli kalır.
    if (section === "dosyalar" && grupEngelli(perms, group) && !grupEngelli(perms, "dealerActions") && dosyalarYalnizBayiMi(oldBlob, newBlob)) {
      if (sekmeEngelli(perms, section)) return { ok: false, reddedilenBolum: section };
      continue;
    }
    // Spec 0040 Q6: ciroyu Giderler kullanıcısı yapar; müşteri grubu kısıtlı olsa da yazımdaki bütün çek değişiklikleri
    // ciroya giriş/çıkış ise (ciro, ciro iptali) ve gider_odeme izni varsa bölüm yazılabilir (kayıt düzeyi eylemDenetimi'nde).
    if (section === "cekler" && grupEngelli(perms, group) && eylemIzinli(perms, "giderActions", "gider_odeme") && (cekYalnizCiroMu(oldBlob, newBlob) || cekYalnizBagsizMi(oldBlob, newBlob))) {
      if (sekmeEngelli(perms, section)) return { ok: false, reddedilenBolum: section };
      continue;
    }
    if (grupEngelli(perms, group)) return { ok: false, reddedilenBolum: section };
    // appSettings iki sahipli: sekme denetimi bölüm değil ALAN düzeyinde yapılır.
    if (section === "appSettings" && oldBlob && newBlob) {
      const alan = ayarAlanEngelli(perms, oldBlob.appSettings, newBlob.appSettings);
      if (alan) return { ok: false, reddedilenBolum: section, reddedilenAlan: alan };
      continue;
    }
    if (sekmeEngelli(perms, section)) return { ok: false, reddedilenBolum: section };
  }
  return { ok: true };
}

// ── Eylem düzeyi (ekle/sil) yetki denetimi ──────────────────────────────────────
// yazmaYetkisiVar yalnız BÖLÜM düzeyinde bakar: grup tümden engelli değilse (kısmi izin,
// örn. "düzenle var, sil yok") tüm bölüm değişikliğine izin verir. Bu, el yapımı bir istekle
// düzenleme yetkilisinin SİLME yapmasına açık bırakır. Aşağıdaki denetim, gelen blob'u eskisiyle
// kayıt-kayıt (id) diff'leyip izinsiz EKLE/SİL'i yakalar. DÜZENLEME bilinçli olarak bölüm
// düzeyinde bırakıldı: durum toggle'ları (ödendi, taksit) düzenleme gibi görünür ve alan-düzeyi
// ayrım olmadan yanlış-pozitife yol açardı; en tehlikeli olan SİLME ise burada net biçimde ayrışır.
// Değer string ya da (record)=>string (teklif/proforma gibi tür bağımlı). Bölüm yoksa denetlenmez
// (config/settings bölümleri ve stok miktar/log gibi belirsizler bölüm düzeyinde kalır).
const EYLEM_IDLERI = {
  customers:      { ekle: "cust_add",         sil: "cust_delete" },
  services:       { ekle: "cust_service_add", sil: "cust_service_delete" },
  partSales:      { ekle: "cust_kalip_add",   sil: "cust_kalip_delete" },
  payments:       { ekle: "cust_payment_add", sil: "cust_payment_edit" }, // ödeme silme "düzenle/sil" altında
  cekler:         { ekle: "cust_payment_add", sil: "cust_payment_edit" }, // spec 0040 C11: çek tahsilatla birlikte doğar
  gorusmeler:     { ekle: "cust_gorusme_add", sil: "cust_gorusme_del" },
  // Bayi dosyası (dealerId var, customerId yok) bayi grubunun izinleriyle denetlenir — HTTP dosya
  // ucundaki dosyaSilmeYetkisi ile aynı karar; eskiden künye yolunda hep müşteri izni aranıyordu.
  dosyalar:       { ekle: "cust_dosya_add",   sil: "cust_dosya_del", bayi: { grup: "dealerActions", ekle: "dealer_dosya_add", sil: "dealer_dosya_del" } },
  dealers:        { ekle: "dealer_add",       sil: "dealer_delete" },
  faturalar:      { ekle: "evrak_fatura_add", sil: "evrak_fatura_delete" },
  stock:          { ekle: "stock_makina_add", sil: "stock_makina_delete" },
  uretimFormlari: { ekle: "stock_uretim_add", sil: "stock_uretim_delete" },
  yedekParcaSatislar: { ekle: "yedek_parca_add", sil: "yedek_parca_delete" },
  notes:          { ekle: "not_add",          sil: "not_delete" },
  // Gider kaydı (plan K22): kalem / tanım yönetimi / tedarikçi ayrı yetkilendirilir. Tekrarlayan tanımdan
  // üretilen kalem gider_add değil gider_tekrar_uret ister; ama yalnız kalem gerçekten bir tanıma uyuyorsa
  // (bkz. eylemDenetimi: tanimliUretimMi). Aksi hâlde tanimId eklemek serbest kalem için izin atlatırdı.
  giderler:         { ekle: "gider_add", sil: "gider_delete" },
  giderTanimlari:   { ekle: "gider_tanim", sil: "gider_tanim" },
  giderTurleri:     { ekle: "gider_tanim", sil: "gider_tanim" },
  uretimPartileri:  { ekle: "gider_tanim", sil: "gider_tanim" },
  vergiDonemleri:   { ekle: "gider_tanim", sil: "gider_tanim" }, // spec 0167 Karar 41
  digerGelirler:    { ekle: "gelir_add", sil: "gelir_delete" }, // spec 0170 C7
  gelirTurleri:     { ekle: "gider_tanim", sil: "gider_tanim" },
  iadeler:          { ekle: "cust_iade", sil: "cust_iade" }, // spec 0171 C9, AC-53
  tedarikciler:     { ekle: "tedarikci_add", sil: "tedarikci_delete" },
  // Spec 0024 C6/Q7: ödemenin izni hareket bölümünün ekleme ve silmesindedir (kalemin odendi alanında değil).
  kasaHesaplari:    { ekle: "kasa_hesap", sil: "kasa_hesap" },
  kasaKapsamDisi:   { ekle: "kasa_hesap", sil: "kasa_hesap" }, // spec 0058 R9, R12
  hesapHareketleri: { ekle: hareketIzni, sil: hareketIzni },
  teklifler: {
    ekle: (r) => (r?.type === "proforma" ? "evrak_proforma_add" : "evrak_teklif_add"),
    sil:  (r) => (r?.type === "proforma" ? "evrak_proforma_delete" : "evrak_teklif_delete"),
  },
};

// ── Alan (field) düzeyi düzenleme yetkisi ────────────────────────────────────────
// eylemDenetimi yalnız EKLE/SİL yakalar; düzenleme bilinçli olarak bölüm düzeyinde bırakıldı
// (ödendi/taksit gibi toggle'lar düzenleme gibi görünüp yanlış-pozitif yapardı). Ama panoda
// KUTU SÜRÜKLEME = tek bir durum alanının değişmesidir ve kendi iznine bağlanabilir: yalnız o
// alan değiştiyse ilgili izni iste, kaydın diğer alanları (ödendi vb.) dokunulmadan kalsın.
// Böylece kutu sürükleme (kargo/servis durum) sunucuda da izne bağlanır, diğer düzenlemeler değil.
const ALAN_IZINLERI = {
  services:           [{ alan: "durum",      group: "customerActions", id: "cust_service_edit" }],
  partSales:          [{ alan: "kargoDurum", group: "customerActions", id: "cust_kalip_edit" }],
  yedekParcaSatislar: [{ alan: "kargoDurum", group: "stockActions",    id: "yedek_parca_edit" }],
};
// Spec 0024 R3/Q1: giderler.odendi ve 0021 taksit satırı bayrakları artık doğruluk kaynağı değildir (durum hareketten
// okunur, kayıt bu alanları temizler); eski alan denetimleri kaldırıldı, yoksa göç öncesi ödenmiş bir kalemi düzenleyen
// gider_edit kullanıcısı bayrak temizlendiği için 403 alırdı.

// Spec 0024: bir hareketin izni türüne bağlı. Var olan hareketi düzenlemek de (tutar, hesap, hedef) aynı izni ister.
// Spec 0024 B (B3): avans kendi iznine (`avans`) bağlı; mahsup bir gider borcunu kapattığı için `gider_odeme`.
// Spec 0151 R10/2 (Karar 3): bakiye düzeltmesi hesap yönetimi iznine (`kasa_hesap`) bağlı; varsayılan gider_odeme dalına düşmez.
// Spec 0168 R25, Karar 40: ortak cari hareketi ve temettü stopajı `ortak_cari` (tanınmayan tür gider_odeme'ye düşerdi).
function hareketIzni(r) { return r?.tur === "virman" ? "virman" : r?.tur === "avans" ? "avans" : r?.tur === "duzeltme" ? "kasa_hesap" : r?.tur === "ortakCari" || r?.tur === "temettuStopaji" ? "ortak_cari" : r?.tur === "iadeOdemesi" ? "iade_odemesi" : "gider_odeme"; } // spec 0171 R23/2
const DAMGA_DUZENLEME_DISI = new Set(["digerGelirler", "iadeler"]); // spec 0170 C7; spec 0171 (çöpe atma SİL dalında, kaskad dahil)
// Spec 0171 triyaj: iade kaydının alanını değiştirmek (tarih, neden, donmuş rakam) eklemeyle aynı izni ister; yoksa bölüm düzeyinde
// cust_edit gibi bir müşteri izniyle dondurulmuş ciro ve KDV değiştirilebilirdi.
const KAYIT_DUZENLE_IZINLERI = { kasaHesaplari: () => "kasa_hesap", hesapHareketleri: hareketIzni, kasaKapsamDisi: () => "kasa_hesap", vergiDonemleri: () => "gider_tanim", digerGelirler: () => "gelir_edit", gelirTurleri: () => "gider_tanim", iadeler: () => "cust_iade" }; // spec 0167 Karar 41; spec 0170 C7
const KAYIT_DUZENLE_GRUBU = { iadeler: "customerActions" }; // tanımsız bölüm giderActions

// Spec 0052 triyaj bulgu 1: hesap bakiyesini yalnız Kasa ekranından değiştiren kayıtlar Kasa sekmesi ister (önkoşul
// Giderler + Finans, ON_KOSUL_SEKMELERI ile aynı). Virman ve avans hareketi ile verilen (kendi) çek eklenemez, silinemez,
// düzenlenemez; ödeme ve mahsup Giderler'de kalır (R8), çünkü gider formundan ve ödeme penceresinden de yazılır.
// Güncellenmemiş PC'de Kasa ekranı açık kalsa da (R17) bu yazımlar sunucuda reddedilir.
const KASA_SEKMELI_HAREKETLER = new Set(["virman", "avans", "duzeltme", "ortakCari", "temettuStopaji", "iadeOdemesi"]); // spec 0151 R10/2, P5; spec 0168 R25
const kasaSekmesiVar = (perms) => Array.isArray(perms?.tabs) && ["kasa", ...ON_KOSUL_SEKMELERI.kasaHesaplari].every(t => perms.tabs.includes(t));
const KASA_SEKMELI_KAYITLAR = {
  hesapHareketleri: (r) => KASA_SEKMELI_HAREKETLER.has(r?.tur),
  cekler: (r) => r?.yon === "verilen",
  kasaKapsamDisi: () => true, // spec 0058 R12
};
function kasaKaydiDegistiMi(eski, yeni) {
  for (const [bolum, kasaKaydi] of Object.entries(KASA_SEKMELI_KAYITLAR)) {
    if (!Array.isArray(yeni?.[bolum])) continue; // istemci bu bölümü göndermedi → dokunulmadı
    const eskiArr = Array.isArray(eski?.[bolum]) ? eski[bolum] : [];
    const eskiById = new Map(eskiArr.map(r => [r.id, r]));
    const yeniById = new Map(yeni[bolum].map(r => [r.id, r]));
    for (const r of yeni[bolum]) {
      const e = eskiById.get(r.id);
      if ((kasaKaydi(r) || kasaKaydi(e)) && (!e || stableStringify(e) !== stableStringify(r))) return bolum;
    }
    // Spec 0058 R20: geçersiz (kaydına hesap atanmış ya da kaydı silinmiş) kapsam dışı girişinin silinmesi temizliktir.
    for (const e of eskiArr) if (kasaKaydi(e) && !yeniById.has(e.id) && !(bolum === "kasaKapsamDisi" && kapsamGirisiGecersizMi(e, yeni))) return bolum;
  }
  return null;
}

// Bir eylem id'si kullanıcının grup dizisinde izinli mi? Dizi değilse (tanımsız) tam erişim.
function eylemIzinli(perms, group, actionId) {
  const a = perms[group];
  return !Array.isArray(a) || a.includes(actionId);
}

// Yedek parça satışı EKLE izni dört ayrı arayüzden gelir (Stok sekmesi, müşteri detayı, bayi detayı,
// pano); her biri kendi izin id'siyle butonu gizler. Sunucu kaydın hangi arayüzden geldiğini blob'dan
// AYIRT EDEMEZ, bu yüzden EKLE bu izinlerden HERHANGİ biri varsa kabul edilir (kullanıcı-onaylı sınır:
// arayüzde ayrışır, sunucuda "biri yeterli"). Boyutlardan biri tanımsızsa (dizi değil) tam erişimdir.
const YEDEK_PARCA_EKLE_IZINLERI = [
  ["customerActions", "cust_yedek_parca_add"],
  ["customerActions", "servis_yedek_parca_add"],
  ["dealerActions", "dealer_yedek_parca_add"],
  ["stockActions", "yedek_parca_add"],
];
function yedekParcaEkleyebilir(perms) {
  return YEDEK_PARCA_EKLE_IZINLERI.some(([g, id]) => eylemIzinli(perms, g, id));
}

// Yedek parça satışı SİL izni de iki arayüzden gelir (Stok sekmesi ve müşteri detayı); blob arayüzü
// ayırt edemediğinden herhangi biri yeterli (EKLE ile aynı esnek/kullanıcı-onaylı yaklaşım).
const YEDEK_PARCA_SIL_IZINLERI = [
  ["stockActions", "yedek_parca_delete"],
  ["customerActions", "cust_yedek_parca_delete"],
];
function yedekParcaSilebilir(perms) {
  return YEDEK_PARCA_SIL_IZINLERI.some(([g, id]) => eylemIzinli(perms, g, id));
}

// dosyalar bölümünde bu yazımda değişen (eklenen/silinen/düzenlenen) her kayıt bayi dosyası mı
// (dealerId var, customerId yok)? Diziler yoksa ya da hiç değişiklik yoksa false (katı kurala dön).
function dosyalarYalnizBayiMi(oldBlob, newBlob) {
  const eski = oldBlob?.dosyalar, yeni = newBlob?.dosyalar;
  if (!Array.isArray(eski) || !Array.isArray(yeni)) return false;
  const bayi = (r) => !!r && r.dealerId != null && r.customerId == null;
  const eskiById = new Map(eski.map(r => [r.id, r]));
  const yeniById = new Map(yeni.map(r => [r.id, r]));
  let degisen = 0;
  for (const r of yeni) {
    const e = eskiById.get(r.id);
    if (e && stableStringify(e) === stableStringify(r)) continue;
    degisen += 1;
    if (!bayi(r) || (e && !bayi(e))) return false;
  }
  for (const r of eski) {
    if (yeniById.has(r.id)) continue;
    degisen += 1;
    if (!bayi(r)) return false;
  }
  return degisen > 0;
}

// ── Müşteri silme kaskadı ────────────────────────────────────────────────────────
// Müşteri Çöp Kutusu'na taşınınca istemci ona bağlı servis/kalıp/ödeme/görüşme/dosya/yedek parça
// kayıtlarını da AYNI yazımda damgalar (Customers.jsx confirmDel). Bu çocuk silmeler müşteriyi
// silme yetkisinin (cust_delete) doğal parçasıdır; her biri için ayrı silme izni aramak, yalnız
// cust_delete taşıyan meşru kullanıcıyı 403'e düşürürdü. Kural: kaydın müşterisi bu yazımda
// siliniyorsa (eskide aktif, yenide yok/damgalı) ve kullanıcı cust_delete taşıyorsa serbest.
const KASKAD_BOLUMLERI = new Set(["services", "partSales", "payments", "gorusmeler", "dosyalar", "yedekParcaSatislar", "iadeler"]);
function kaskadMusteriId(section, r) {
  if (section === "yedekParcaSatislar") return r?.aliciTipi === "musteri" ? r.musteriId : null;
  if (section === "iadeler") return r?.satisTur === "makina" ? r.satisId : null; // spec 0171 C13
  return r?.customerId ?? null;
}
// Bayi kaskadı (SimpleDealers.jsx confirmDel): alıcısı bayi olan yedek parça satışı + bayi dosyası.
function kaskadBayiId(section, r) {
  if (!r || r.disFirma) return null;
  if (section === "yedekParcaSatislar") return (r.aliciTipi === "bayi" || (r.aliciTipi == null && r.musteriId == null)) ? (r.dealerId ?? null) : null;
  if (section === "dosyalar") return r.customerId == null ? (r.dealerId ?? null) : null;
  return null;
}
// Ebeveyn (müşteri/bayi) bu yazımda siliniyor mu: eskide aktif, yenide yok ya da damgalı.
function ebeveynSiliniyorMu(eskiArr, yeniArr, id) {
  if (!Array.isArray(yeniArr)) return false; // ebeveyn bölümü bu yazımda gönderilmedi → dokunulmadı → kaskad değil
  const e = (Array.isArray(eskiArr) ? eskiArr : []).find(c => c && c.id === id);
  if (!e || e.deletedAt) return false; // zaten çöpteydi / yoktu → kaskad değil
  const y = yeniArr.find(c => c && c.id === id);
  return !y || !!y.deletedAt;
}
function kaskadSilmeMi(section, r, eski, yeni, perms) {
  if (!KASKAD_BOLUMLERI.has(section)) return false;
  const cid = kaskadMusteriId(section, r);
  if (cid != null && eylemIzinli(perms, "customerActions", "cust_delete") && ebeveynSiliniyorMu(eski.customers, yeni.customers, cid)) return true;
  const bid = kaskadBayiId(section, r);
  if (bid != null && eylemIzinli(perms, "dealerActions", "dealer_delete") && ebeveynSiliniyorMu(eski.dealers, yeni.dealers, bid)) return true;
  return false;
}

// Yeni gider kalemi gerçekten bir tekrarlayan tanımdan mı üretildi? Tanım var olmalı (yeni blob, yoksa eski),
// türü kalemle aynı olmalı, dönem (YYYY-MM) tanım aralığına ve kalem tarihinin ayına uymalı.
function tanimliUretimMi(r, eski, yeni) {
  if (r?.tanimId == null || !r.donem) return false;
  const tanimlar = Array.isArray(yeni.giderTanimlari) ? yeni.giderTanimlari : (Array.isArray(eski.giderTanimlari) ? eski.giderTanimlari : []);
  const t = tanimlar.find(x => String(x?.id) === String(r.tanimId));
  if (!t || String(t.turId) !== String(r.turId)) return false;
  const d = String(r.donem);
  if (String(r.tarih || "").slice(0, 7) !== d) return false;
  return !!t.baslangicAy && t.baslangicAy <= d && (!t.bitisAy || d <= t.bitisAy);
}

// Gelen blob'daki izinsiz EKLE/SİL'leri yakalar. Dönüş { ok:true } | { ok:false, reddedilenBolum, islem, gerekli }.
// Spec 0171 Karar 37: iadenin stok dönüşü. Bu yazımda eklenen ya da silinen (damgalanan) iadelerin kimlikleri.
function iadeDegisenIdleri(eski, yeni) {
  const e = new Map((Array.isArray(eski?.iadeler) ? eski.iadeler : []).map(r => [String(r.id), r]));
  const y = new Map((Array.isArray(yeni?.iadeler) ? yeni.iadeler : []).map(r => [String(r.id), r]));
  const ids = new Set();
  for (const [id, r] of y) { const o = e.get(id); if (!o || (!o.deletedAt && r.deletedAt)) ids.add(id); }
  for (const [id, o] of e) if (!o.deletedAt && !y.has(id)) ids.add(id);
  return ids;
}
// Yazımdaki stok ve kütük değişikliklerinin HEPSİ bu yazımda eklenen/silinen iadelerin dönüşü mü: stok satırı o iadenin
// `iadeId`'sini taşır (eklenen ya da çıkarılan), kütükte yalnız makina üretimi satırlarının `referansId`'si değişir.
function iadeStokYazimiMi(eski, yeni) {
  const ids = iadeDegisenIdleri(eski, yeni);
  if (!ids.size) return false;
  const es = new Map((Array.isArray(eski?.stock) ? eski.stock : []).map(r => [String(r.id), r]));
  const ys = new Map((Array.isArray(yeni?.stock) ? yeni.stock : []).map(r => [String(r.id), r]));
  for (const id of new Set([...es.keys(), ...ys.keys()])) {
    const a = es.get(id), b = ys.get(id);
    if (a && b && stableStringify(a) === stableStringify(b)) continue;
    const r = b || a;
    if (r?.iadeId == null || !ids.has(String(r.iadeId))) return false;
  }
  const el = Array.isArray(eski?.partStockLog) ? eski.partStockLog : [], yl = Array.isArray(yeni?.partStockLog) ? yeni.partStockLog : [];
  if (Array.isArray(yeni?.partStockLog)) {
    if (el.length !== yl.length) return false;
    const em = new Map(el.map(l => [String(l.id), l]));
    for (const l of yl) {
      const o = em.get(String(l.id));
      if (!o) return false;
      if (stableStringify(o) === stableStringify(l)) continue;
      if (!String(l.tip || "").startsWith("makina_uretimi") /* üretim hareketi ve karşı hareketi (0065 AC-18: tip adları burada yazılmaz) */ || stableStringify({ ...o, referansId: null }) !== stableStringify({ ...l, referansId: null })) return false;
    }
  }
  return true;
}
const iadeStokIzinli = (perms, eski, yeni) => eylemIzinli(perms, "customerActions", "cust_iade") && iadeStokYazimiMi(eski, yeni);

function eylemDenetimi(oldBlob, newBlob, permissionsJson, role) {
  if (role === "admin") return { ok: true };
  const perms = parsePerms(permissionsJson);
  if (!perms) return { ok: true }; // izin tanımsız = tam erişim
  const eski = oldBlob || {}, yeni = newBlob || {};
  const tasima = tasimaYetkilisi(perms) && hesapTasimaYazimiMi(eski, yeni); // spec 0056 R25
  const aktifMi = (r) => r && !r.deletedAt;
  const idBul = (v, r) => (typeof v === "function" ? v(r) : v);
  for (const [section, map] of Object.entries(EYLEM_IDLERI)) {
    const yeniArr = yeni[section];
    if (!Array.isArray(yeniArr)) continue; // istemci bu bölümü göndermedi → dokunulmadı
    const group = SECTION_GROUP[section];
    const eskiArr = Array.isArray(eski[section]) ? eski[section] : [];
    const eskiById = new Map(eskiArr.map(r => [r.id, r]));
    const yeniById = new Map(yeniArr.map(r => [r.id, r]));
    // EKLE: eskide olmayan yeni id
    for (const r of yeniArr) {
      if (r.id == null || eskiById.has(r.id)) continue;
      // yedek parça satışı EKLE dört boyuttan gelebilir → herhangi biri yeterli (bkz. yedekParcaEkleyebilir).
      if (section === "yedekParcaSatislar") {
        if (!yedekParcaEkleyebilir(perms)) return { ok: false, reddedilenBolum: section, islem: "ekle", gerekli: "yedek_parca_add" };
        continue;
      }
      // Spec 0049 Q8: bağsız çek (elle alınan ya da verilen) gider_odeme ile eklenir.
      if (section === "cekler" && bagsizCek(r)) {
        if (!eylemIzinli(perms, "giderActions", "gider_odeme")) return { ok: false, reddedilenBolum: section, islem: "ekle", gerekli: "gider_odeme" };
        continue;
      }
      // Spec 0171 Karar 37: iadeyle stoğa dönen satır cust_iade ile eklenir.
      if (section === "stock" && r.iadeId != null && iadeStokIzinli(perms, eski, yeni)) continue;
      // Tanımdan üretilmiş gider kalemi: gider_tekrar_uret yeterli (gider_add gerekmez).
      if (section === "giderler" && tanimliUretimMi(r, eski, yeni) && eylemIzinli(perms, group, "gider_tekrar_uret")) continue;
      const bayiDosyasi = map.bayi && kaskadBayiId(section, r) != null; // bayi dosyası → bayi grubu izinleri
      const id = bayiDosyasi ? map.bayi.ekle : idBul(map.ekle, r);
      if (id && !eylemIzinli(perms, bayiDosyasi ? map.bayi.grup : group, id)) return { ok: false, reddedilenBolum: section, islem: "ekle", gerekli: id };
    }
    // SİL: eskide AKTİF bir kayıt yenide yok VEYA deletedAt set (soft/hard); çöpteki purge muaf
    for (const r of eskiArr) {
      if (!aktifMi(r)) continue;
      const y = yeniById.get(r.id);
      if (y && !y.deletedAt) continue; // duruyor ve aktif → silme değil
      if (kaskadSilmeMi(section, r, eski, yeni, perms)) continue; // müşteri silme kaskadı (cust_delete yeter)
      if (section === "stock" && r.iadeId != null && iadeStokIzinli(perms, eski, yeni)) continue; // spec 0171 Karar 37 (iade silinince)
      if (section === "kasaKapsamDisi" && kapsamGirisiGecersizMi(r, yeni)) continue; // spec 0058 R20: temizlik
      if (section === "cekler" && bagsizCek(r)) {
        if (!eylemIzinli(perms, "giderActions", "gider_odeme")) return { ok: false, reddedilenBolum: section, islem: "sil", gerekli: "gider_odeme" };
        continue;
      }
      // yedek parça satışı SİL iki boyuttan gelebilir → herhangi biri yeterli (bkz. yedekParcaSilebilir).
      if (section === "yedekParcaSatislar") {
        if (!yedekParcaSilebilir(perms)) return { ok: false, reddedilenBolum: section, islem: "sil", gerekli: "yedek_parca_delete" };
        continue;
      }
      const bayiDosyasi = map.bayi && kaskadBayiId(section, r) != null;
      const id = bayiDosyasi ? map.bayi.sil : idBul(map.sil, r);
      if (id && !eylemIzinli(perms, bayiDosyasi ? map.bayi.grup : group, id)) return { ok: false, reddedilenBolum: section, islem: "sil", gerekli: id };
    }
  }
  // DÜZENLEME (alan düzeyi): eskide+yenide aynı id'li kayıtta, izlenen bir alan değiştiyse iznini iste.
  for (const [section, alanlar] of Object.entries(ALAN_IZINLERI)) {
    const yeniArr = yeni[section];
    if (!Array.isArray(yeniArr)) continue; // istemci bu bölümü göndermedi → dokunulmadı
    const eskiById = new Map((Array.isArray(eski[section]) ? eski[section] : []).map(r => [r.id, r]));
    for (const r of yeniArr) {
      const e = eskiById.get(r.id);
      if (!e) continue; // yeni kayıt → EKLE dalında denetlendi, düzenleme değil
      for (const { alan, group, id } of alanlar) {
        if (stableStringify(e[alan]) === stableStringify(r[alan])) continue; // o alan değişmemiş
        if (!eylemIzinli(perms, group, id)) return { ok: false, reddedilenBolum: section, islem: "duzenle", gerekli: id };
      }
    }
  }
  // Spec 0040 C11, Q6: çekin durumu kendi iznine bağlı: "ciro edildi"ye girmek ya da ondan çıkmak gider_odeme (bir ödeme
  // hareketi doğurur/siler), diğer durum değişiklikleri cust_payment_edit.
  if (Array.isArray(yeni.cekler)) {
    const eskiById = new Map((Array.isArray(eski.cekler) ? eski.cekler : []).map(r => [r.id, r]));
    // Triyaj: "ciro edildi"ye geçiş (ya da ciro edilmiş doğan çek) aynı yazımda o çeke bağlı en az bir YENİ ödeme hareketi
    // ister; yoksa hazırlanmış bir istekle çek hareketsiz ciro edilir, tahsilat gelire girer ama hiçbir borç kapanmazdı.
    const eskiHareketIdleri = new Set((Array.isArray(eski.hesapHareketleri) ? eski.hesapHareketleri : []).map(h => h?.id));
    const yeniCiroCekleri = new Set((Array.isArray(yeni.hesapHareketleri) ? yeni.hesapHareketleri : [])
      .filter(h => h && h.cekId != null && !eskiHareketIdleri.has(h.id)).map(h => String(h.cekId)));
    for (const r of yeni.cekler) {
      const e = eskiById.get(r.id);
      if (r.durum === "ciro" && (!e || e.durum !== "ciro") && !yeniCiroCekleri.has(String(r.id))) {
        return { ok: false, reddedilenBolum: "cekler", islem: e ? "duzenle" : "ekle", gerekli: "ciro_hareketi" };
      }
      // Spec 0049 Q8: verilen çek bir gideri kapatarak doğar; aynı yazımda ona bağlı yeni bir ödeme hareketi ister.
      if (!e && r.yon === "verilen" && !yeniCiroCekleri.has(String(r.id))) {
        return { ok: false, reddedilenBolum: "cekler", islem: "ekle", gerekli: "cek_hareketi" };
      }
      // Spec 0049 Q8: bağsız çekte her değişiklik (durum ya da alan) gider_odeme ister. Triyaj: bağlı çeki bağsıza (ya da
      // tersine) çeviren yazım iki tarafın iznini birden ister; yoksa paymentId boşaltılarak cust_payment_edit atlanırdı.
      if (e && tasima && stableStringify({ ...e, hesapId: null }) === stableStringify({ ...r, hesapId: null })) continue; // spec 0056 R25
      if (e && (bagsizCek(e) || bagsizCek(r)) && stableStringify(e) !== stableStringify(r)) {
        if (!eylemIzinli(perms, "giderActions", "gider_odeme")) return { ok: false, reddedilenBolum: "cekler", islem: "duzenle", gerekli: "gider_odeme" };
        if (bagsizCek(e) !== bagsizCek(r) && !eylemIzinli(perms, "customerActions", "cust_payment_edit")) return { ok: false, reddedilenBolum: "cekler", islem: "duzenle", gerekli: "cust_payment_edit" };
        if (bagsizCek(e) && bagsizCek(r)) continue;
      }
      if (!e || e.durum === r.durum) continue;
      const ciro = e.durum === "ciro" || r.durum === "ciro";
      const [grup, id] = ciro ? ["giderActions", "gider_odeme"] : ["customerActions", "cust_payment_edit"];
      if (!eylemIzinli(perms, grup, id)) return { ok: false, reddedilenBolum: "cekler", islem: "duzenle", gerekli: id };
      if (e.durum === "ciro" && r.durum === "karsiliksiz" && !eylemIzinli(perms, "customerActions", "cust_payment_edit")) return { ok: false, reddedilenBolum: "cekler", islem: "duzenle", gerekli: "cust_payment_edit" };
    }
  }
  // Spec 0024 C6: hesap ve hareket kaydını düzenlemek ekleme/silmeyle aynı izni ister (bölüm düzeyinde bırakılsaydı
  // gider_edit kullanıcısı bir ödemenin tutarını ya da hesabını değiştirebilirdi).
  for (const [section, idOf] of Object.entries(KAYIT_DUZENLE_IZINLERI)) {
    const yeniArr = yeni[section];
    if (!Array.isArray(yeniArr)) continue;
    if (tasima && section === "hesapHareketleri") continue; // spec 0056 R25: yalnız hesap alanı değişti (hesapTasimaYazimiMi)
    const eskiById = new Map((Array.isArray(eski[section]) ? eski[section] : []).map(r => [r.id, r]));
    for (const r of yeniArr) {
      const e = eskiById.get(r.id);
      if (!e || stableStringify(e) === stableStringify(r)) continue;
      // Spec 0170 C7: gelir kaydında çöpe atma kendi iznini (gelir_delete, SİL dalı) ister, düzenleme iznini değil; çöpten geri
      // alma bölüm düzeyindedir (0068 emsali). Damga dışında bir alan değiştiyse düzenleme sayılır.
      if (DAMGA_DUZENLEME_DISI.has(section) && stableStringify({ ...e, deletedAt: undefined }) === stableStringify({ ...r, deletedAt: undefined })) continue;
      const id = idOf(e) === idOf(r) ? idOf(r) : null;
      const grup = KAYIT_DUZENLE_GRUBU[section] || "giderActions";
      if (id ? !eylemIzinli(perms, grup, id) : !(eylemIzinli(perms, grup, idOf(e)) && eylemIzinli(perms, grup, idOf(r))))
        return { ok: false, reddedilenBolum: section, islem: "duzenle", gerekli: id || idOf(r) };
    }
  }
  // Spec 0052 triyaj bulgu 1: eylem izni denetimlerinden sonra (gerekçe özel izni göstersin) sekme kapısı.
  const kasaBolumu = kasaKaydiDegistiMi(eski, yeni);
  if (kasaBolumu && !kasaSekmesiVar(perms)) return { ok: false, reddedilenBolum: kasaBolumu, islem: "kasa", gerekli: "kasa_sekmesi" };
  return { ok: true };
}

// Fiziksel dosya uçları (/api/files upload & delete) yetkisi. Künye zaten /api/data'da
// bölüm-bazlı denetlenir; bu, fiziksel upload/delete'i de aynı seviyeye çeker (yoksa salt-okunur
// bir kullanıcı düzenleyemediği kayıtların dosyalarını silebilir/orphan yükleyebilirdi).
// Dosya bölümleri müşteri VEYA bayi işlemlerine bağlı — ikisinden de tümden engelliyse reddet.
// (Grup boş değil ama kısmiyse blob mimarisiyle aynı sınır: bölüm düzeyinde güvenilir.)
function dosyaIslemYetkisi(permissionsJson, role) {
  if (role === "admin") return true;
  const perms = parsePerms(permissionsJson);
  if (!perms) return true; // izin tanımsız = tam erişim (mevcut istemci semantiği)
  if (sekmeEngelli(perms, "dosyalar")) return false;
  return !(grupEngelli(perms, "customerActions") && grupEngelli(perms, "dealerActions"));
}

// Fiziksel dosya SİLME yetkisi — künyeye (hedef nesneye) bakar.
// dosyaIslemYetkisi yalnız "müşteri VEYA bayi yazma tümden kapalı mı" diye sorduğu için
// hangi dosyanın silindiğine bakmıyordu: customerActions:[] olan bir bayi sorumlusu, künyesine
// hiç dokunamadığı müşteri sözleşmelerini fiziksel olarak geri dönüşsüz silebiliyordu
// (POST /api/data 403 verirken DELETE /api/files 200 veriyordu; doğrulanmış asimetri).
// Künyedeki dealerId/customerId hangi tarafa ait olduğunu söyler; eylem id'si künye yolundaki
// eylemDenetimi ile AYNI olsun ki iki yol aynı kararı versin.
function dosyaSilmeYetkisi(permissionsJson, role, kunye) {
  if (role === "admin") return true;
  const perms = parsePerms(permissionsJson);
  if (!perms) return true; // izin tanımsız = tam erişim (mevcut istemci semantiği)
  // Künyesi olmayan dosya = orphan. İstemci künyeyi state'ten düşürüp fiziksel silmeyi hemen
  // çağırır, blob kaydı ise 500 ms geciktirmelidir; künye sunucuda henüz durur. Yine de yarış
  // ya da eski artıklar için künyesiz kalınabilir — o durumda korunacak bir sahip yok, eski
  // (kaba) kurala düşülür, yoksa meşru çöp temizliği kilitlenirdi.
  if (!kunye) return dosyaIslemYetkisi(permissionsJson, role);
  const bayiDosyasi = kunye.dealerId != null && kunye.customerId == null;
  const group = bayiDosyasi ? "dealerActions" : "customerActions";
  if (grupEngelli(perms, group)) return false;
  if (sekmeEngelli(perms, "dosyalar")) return false;
  return eylemIzinli(perms, group, bayiDosyasi ? "dealer_dosya_del" : "cust_dosya_del");
}

// Son-admin koruması: bir PATCH, hedef kullanıcı aktif admin iken onu user'a düşürüyor VEYA
// pasifleştiriyorsa ve sistemde başka aktif admin kalmıyorsa true döner (istek engellenmeli).
// Böylece sistemin yönetici olmadan kilitli kalması önlenir. is_active hem 1/0 hem true/false gelebilir.
function sonAdminiDusururMu(users, targetId, patch = {}) {
  const aktifAdmin = (u) => u.role === "admin" && (u.is_active === 1 || u.is_active === true);
  const hedef = (users || []).find(u => String(u.id) === String(targetId));
  if (!hedef || !aktifAdmin(hedef)) return false;
  const rolDusuyor = patch.role !== undefined && patch.role !== "admin";
  const pasiflesiyor = patch.is_active !== undefined && !patch.is_active;
  if (!rolDusuyor && !pasiflesiyor) return false;
  const baskaAktifAdmin = (users || []).some(u => String(u.id) !== String(targetId) && aktifAdmin(u));
  return !baskaAktifAdmin;
}

module.exports = {
  iadeStokYazimiMi, cekYalnizCiroMu, cekYalnizBagsizMi, tahsilatHesabiYalnizMi, hesapTasimaYazimiMi, denemeDonemiAcikSunucu, kapsamGirisiGecersizMi, kapsamDisiTemizlikMi, BLOB_SECTIONS, SECTION_GROUP, IZIN_GRUPLARI, BOLUM_SEKMELERI, ON_KOSUL_SEKMELERI, KASA_SEKMELI_KAYITLAR, kasaKaydiDegistiMi, AYAR_ALAN_SEKMELERI, GIDER_BOLUMLERI, giderAynaEngeli, giderZincirDegisikligiMi,
  SEKME_ON_KOSULLARI, etkinSekmeler, stableStringify, degisenBolumler, parsePerms, grupEngelli, sekmeEngelli, ayarAlanEngelli, kisitliMi, yazmaYetkisiVar, eylemDenetimi, EYLEM_IDLERI, ALAN_IZINLERI, dosyaIslemYetkisi, dosyaSilmeYetkisi, sonAdminiDusururMu,
};
