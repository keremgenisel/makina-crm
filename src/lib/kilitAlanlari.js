// Spec 0064 R19, R22, R33: kayıt kilidi (useLock / crmLocks) alanlarının TEK listesi. Her alan: insan okunur etiket
// (geri yükleme ön denetimi ve bildirimler bunu yazar; ham entity_type ekranda görünmez) ve o alanı paylaşan pencere
// dosyaları. Aynı kaydı iki pencere farklı alan adıyla kilitlemesin diye bütün useLock( ve baskasiKilitli( çağrılarının
// ilk argümanı bu listededir (tests/kilit-alanlari.test.js). Saf modül: React almaz.
// `pencereler` o alanın kilidi ALTINDA çizilen dosyalardır, kilidi kendisi alan dosyalar değil: kilidi pencereyi açan
// ebeveyn alır (R25), iç pencere (OdemeKayitPenceresi, OdemePlaniPenceresi, CiroPenceresi, HesapSilPenceresi) yalnız
// o ebeveynin kilidini paylaşır. Anlık denetimle (baskasiKilitli) bir alana bakan dosya da o alanın listesindedir.
// Ad paylaşımı kasıtlıdır: `kasa_hesap` gibi adlar denetim kaydı varlığı, izin kimliği ve kilit alanı olarak aynıdır.
export const KILIT_ALANLARI = {
  // Spec 0128 R1, R10, Karar 18: liste silmeleri onay anında kaydın (ve kaskadın kendi alanlı çocuklarının) kilidine anlık bakar.
  customer: { etiket: "Müşteri", pencereler: ["src/components/customers/CustomerAddEditForm.jsx", "src/components/customers/CustomerDetailModal.jsx", "src/components/ServisPanosu.jsx", "src/components/Customers.jsx"] },
  dealer: { etiket: "Bayi", pencereler: ["src/components/SimpleDealers.jsx"] },
  note: { etiket: "Not", pencereler: ["src/components/Notes.jsx"] },
  teklif: { etiket: "Teklif", pencereler: ["src/components/Documents.jsx"] },
  fatura: { etiket: "Fatura", pencereler: ["src/components/Documents.jsx"] },
  yedek_parca: { etiket: "Yedek parça satışı", pencereler: ["src/components/stock/YedekParcaSatisTab.jsx", "src/components/customers/CustomerDetailModal.jsx", "src/components/ServisPanosu.jsx", "src/components/KargoPanosu.jsx", "src/components/Customers.jsx", "src/components/SimpleDealers.jsx"] },
  // Spec 0128 R9: müşteri detayı Extra Kalıp formunda kilidi tutar, anlık işlemlerinde grubun kilidine bakar (tek kilit alanı).
  part_sale: { etiket: "Extra Kalıp satışı", pencereler: ["src/components/ServisPanosu.jsx", "src/components/customers/CustomerDetailModal.jsx", "src/components/Customers.jsx"] },
  // Spec 0121 R29/2, C12, Karar 41: Set Hazırla penceresi aynı kilidi setin kimliğiyle alır; hareket penceresinin "Geri Al"ı ona anlık bakar.
  partstock: { etiket: "Parça stoğu", pencereler: ["src/components/stock/PartStokTab.jsx", "src/components/stock/SetHazirlaPenceresi.jsx", "src/components/stock/SetParcalaPenceresi.jsx", "src/components/stock/StokHareketleriPenceresi.jsx"] },
  stock: { etiket: "Makina stoğu", pencereler: ["src/components/stock/MakinaStokTab.jsx"] },
  "stok-seri": { etiket: "Stok seri numarası", pencereler: ["src/components/customers/CustomerAddEditForm.jsx"] },
  uretim_formu: { etiket: "Üretim formu", pencereler: ["src/components/stock/UretimFormu.jsx", "src/components/ServisPanosu.jsx"] }, // spec 0115 R27/4
  // ── Spec 0064 ──
  // R1, R25: gider formu, Giderler'in ve Anasayfa'nın ödeme penceresi, ödeme planı (ödendi ve hedef anahtarları pencere açar),
  // çöpe taşıma onayı (triyaj). Kasa (kapsam dışı) ve Çek Portföyü (ciro / Çek Yaz kaydı, R36) kalemin kilidine anlık bakar.
  gider: { etiket: "Gider kalemi", pencereler: ["src/components/Giderler.jsx", "src/components/Dashboard.jsx", "src/components/GiderForm.jsx",
    "src/components/gider/OdemeKayitPenceresi.jsx", "src/components/gider/OdemePlaniPenceresi.jsx", "src/components/gider/OdemeGirisi.jsx", "src/components/Kasa.jsx",
    "src/components/cek/CekPortfoyu.jsx"] }, // spec 0074 R18: SGK toplu ödeme penceresi kalktı
  // R2, R25: ciro, kendi çekimiz, çek durumu ve geçmişi (verilen çek dahil). CiroPenceresi yalnız ÇEKİN kilidini paylaşır; ödediği
  // gider kalemlerini korumaz, onlar kayıt anında Çek Portföyü'nün `gider` denetiminden geçer (R36).
  cek: { etiket: "Çek", pencereler: ["src/components/cek/CekPortfoyu.jsx", "src/components/cek/CiroPenceresi.jsx"] },
  // R3, R6, R25: hesap formu, hesap silme / taşıma, virmanın kaynak hesabı; R14 kapat / aç denetimi.
  kasa_hesap: { etiket: "Kasa hesabı", pencereler: ["src/components/Kasa.jsx", "src/components/kasa/HesapSilPenceresi.jsx", "src/components/kasa/BakiyeDuzeltPenceresi.jsx"] }, // spec 0151 R10/3
  // Spec 0155 C13 (AC-72): Tedarikçi avansları penceresi, avans formu (tedarikçi tarafı), mahsup kipini çizen ödeme girişi ve Kasa
  // hareket listesi tedarikçinin kilidine bakar.
  tedarikci: { etiket: "Tedarikçi", pencereler: ["src/components/gider/Tedarikciler.jsx", "src/components/kasa/TedarikciAvanslari.jsx", "src/components/kasa/CalisanAvanslari.jsx", "src/components/gider/OdemeGirisi.jsx", "src/components/Kasa.jsx"] },
  // Spec 0088 R32: Parti Hesabı planlanan adetleri kayıt anında partinin kilidine bakar.
  uretim_partisi: { etiket: "Üretim partisi", pencereler: ["src/components/gider/UretimPartileri.jsx", "src/components/maliyet/PartiHesabi.jsx"] },
  // R5, R20, R30: avans ver, avanstan mahsup, ekstreden avans silme, Ayarlar'da çalışan satırı.
  calisan: { etiket: "Çalışan", pencereler: ["src/components/kasa/CalisanAvanslari.jsx", "src/components/gider/OdemeGirisi.jsx", "src/components/CalisanManager.jsx", "src/components/Kasa.jsx"] },
  // R7, R9, R11–R13, R27: veri yazan Ayarlar panelleri (kimlik = Ayarlar kalem kimliği).
  // Spec 0088 R32: Makina Maliyeti ekranı kâr katsayısını (Makina Modelleri) ve tür rolünü (Gider Türleri) yazarken o panellerin
  // kilidine kayıt anında bakar.
  // Spec 0128 R12: dört katalog yöneticisi Settings'in `ayar` kilidi altında çizilir ve katalog bölümlerini yazar.
  ayar: { etiket: "Ayarlar paneli", pencereler: ["src/components/Settings.jsx", "src/components/maliyet/ModelMaliyetleri.jsx", "src/components/maliyet/HesapAyarlari.jsx",
    "src/components/ModelsManager.jsx", "src/components/PartManager.jsx", "src/components/KalipManager.jsx", "src/components/PartTypeManager.jsx",
    // Spec 0132 C6/2 (AC-86): malzeme paneli ve fiyat güncelleme penceresi `ayar:malzemeler` kilidi altında çizilir.
    "src/components/MalzemeManager.jsx", "src/components/MalzemeFiyatPenceresi.jsx",
    // Spec 0167 C8: Vergi Ayarları paneli `ayar:vergi` kilidi altında.
    "src/components/settings/SettingsVergi.jsx",
    // Spec 0168 C10: ortaklar paneli `ayar:ortaklar` kilidi altında.
    "src/components/settings/OrtakManager.jsx",
    // Spec 0170 Karar 44: gelir türü paneli `ayar:gelirtur` kilidi altında.
    "src/components/settings/GelirTurManager.jsx"] },
  // Spec 0088 R32 (plan sapması S2): Hesap Ayarları formu; Ayarlar paneli olmadığı için `ayar` alanına giremez (AYAR_KILITLI kuralı).
  maliyet_ayar: { etiket: "Makina Maliyeti hesap ayarları", pencereler: ["src/components/maliyet/HesapAyarlari.jsx"] },
  // Spec 0167: dönem formu, girdiler, kapatma ve taksit işareti dönemin kilidini paylaşır.
  vergi_donemi: { etiket: "Vergi dönemi", pencereler: ["src/components/karvergi/KarVergi.jsx"] },
  // Spec 0168 C10: ortak cari hareketi, temettü ve stopaj işareti ortağın kilidini paylaşır.
  ortak_cari: { etiket: "Ortak cari", pencereler: ["src/components/kasa/OrtakCarileri.jsx", "src/components/kasa/TemettuPenceresi.jsx", "src/components/Kasa.jsx"] },
  // Spec 0170 Karar 44: gelir kaydının formu kaydın kilidini tutar, listeden silme kayıt anında aynı alana bakar.
  diger_gelir: { etiket: "Gelir kaydı", pencereler: ["src/components/gider/DigerGelirler.jsx", "src/components/gider/DigerGelirForm.jsx"] },
};

// R9, R27: kilitlenen Ayarlar panelleri (Settings.jsx'teki sabit kimlikler) ve insan okunur adları. "Çalışma saatleri"
// ayrı panel değildir, `company`'nin içindedir. Salt okunur paneller (securitylog, auditlog, sentmail, securitystatus,
// export) ve bilgisayara özgü ayar yazanlar (eposta, server, danger) burada yoktur. `security` paylaşılan
// `autoLockMinutes`'i yazdığı için kilitlidir (plan notu).
export const AYAR_KILITLI = {
  app: "Uygulama", musteri: "Müşteri Görünümü", fiyat: "Fiyat Ayarları", cinssira: "Cins Sıralaması", servispano: "Servis ve Kargo Panosu", company: "Firma Bilgileri", calisanlar: "Firma Çalışanları",
  models: "Makina Modelleri", kaliplar: "Kalıp Modelleri", yedekparca: "Parça/Yedek Parça", parcatipi: "Parça Tipleri", malzemeler: "Malzemeler",
  gidertur: "Gider Türleri", gidertanim: "Tekrarlayan Giderler", giderayar: "Gider Ayarları",
  kdv: "KDV Oranı", kkkomisyon: "Kredi Kartı Komisyonları", evrak: "Teklif/Proforma/Yurt Dışı Fatura", ceviri: "Çeviriler", takip: "Takip Süreleri",
  mailsablon: "E-posta Şablonları", security: "Uygulama Şifresi", backup: "Yedekleme", import: "İçe Aktar", optimize: "Resim Optimize", trash: "Çöp Kutusu", sahipsiz: "Sahipsiz Kayıtlar",
  malzemeaktar: "Malzeme Listesinden Aktar", // spec 0139 B-R1/2 (AC-56)
  vergi: "Vergi Ayarları", // spec 0167 C8
  ortaklar: "Ortaklar", // spec 0168 C10
  gelirtur: "Gelir Türleri", // spec 0170 Karar 44
};
// R31: kilitli panelde "Geri Dön" ilk görünen salt okunur panele geçer.
export const AYAR_SALT_OKUNUR = ["securitystatus", "export", "sentmail", "auditlog", "securitylog"];

// R33 (AC-35): kilit almayan dosyalar ve gerekçeleri. Spec 0128 R11: tarama src/components altında veri bölümüne yazan ya da
// kilit çağıran HER dosyayı kapsar (ölçüt BLOB_SECTIONS'tan türer); listede de pencere listesinde de olmayan yazan dosya
// testi düşürür (yeni bir pencere kilitsiz doğmasın).
export const KILITSIZ_DOSYALAR = {
  "src/components/maliyet/PayOzeti.jsx": "salt okunur özet (spec 0088)",
  "src/components/kasa/IadeOdemeFormu.jsx": "yalnız form (spec 0171): kaydı onKaydet ile döndürür; yazım çağıranda, müşteri detayında kayıt kilidi altında, Kasa'da iadenin müşterisinin kilidine anlık bakılarak",
  "src/components/stock/SiparisPenceresi.jsx": "salt okunur sipariş penceresi (spec 0140 B-R5, C4; 0134 C8/2 emsali): düzenlemeler geçicidir, hiçbir veri bölümüne yazmaz, kilit almaz",
  "src/components/gider/DonemRaporu.jsx": "salt okunur rapor görünümü",
  "src/components/gider/AcikKalemler.jsx": "salt okunur liste (spec 0061); \"Ödeme kaydet\" Giderler'in gider kilitli ödeme penceresini açar",
  "src/components/gider/EkstrePenceresi.jsx": "salt okunur ekstre; avans silme çağıranın (CalisanAvanslari, TedarikciAvanslari) anlık denetiminden geçer",
  "src/components/gider/StopajDonemleri.jsx": "toplu stopaj ödemesi kayıt anında kalemlerin gider kilidine anlık bakar (spec 0084 R19); pencere kilit tutmaz",
  "src/components/gider/GiderAlanlari.jsx": "paylaşılan alanlar; pencereyi açan kilitler",
  "src/components/gider/GiderPerdesi.jsx": "bilgi sayfası",
  "src/components/gider/KdvKarsilastirmaKarti.jsx": "salt okunur kart",
  "src/components/gider/OdemeHatirlatma.jsx": "liste; Ödendi düğmesi Anasayfa'nın gider kilitli ödeme penceresini açar",
  "src/components/kasa/TahsilatHesap.jsx": "satış kaydının formuna gömülü alan / pencere; kaydın kendi kilidi (müşteri, yedek parça) altında",
  "src/components/kasa/TahsilatKur.jsx": "tahsilat formuna gömülü kur alanı (spec 0169); veri yazmaz, formun kendi kilidi (müşteri) altında",
  "src/components/cek/CekEklePenceresi.jsx": "yeni kayıt (kimlik yok, R17)",
  "src/components/settings/csvUtils.js": "yardımcı",
  "src/components/settings/serverPermissionDefs.js": "izin tanımları",
  "src/components/settings/BagliBilgisayarlar.jsx": "salt okunur kart (spec 0085, 0112); güvenlik geçmişini ve kullanıcı listesini okur, yazma yapmaz",
  "src/components/settings/SettingsAuditLog.jsx": "salt okunur panel",
  "src/components/settings/SettingsSecurityLog.jsx": "salt okunur panel",
  "src/components/settings/SettingsSecurityStatus.jsx": "salt okunur panel",
  "src/components/settings/SettingsSentMail.jsx": "salt okunur panel",
  "src/components/settings/SettingsExport.jsx": "salt okunur panel (dışa aktarma)",
  "src/components/settings/SettingsMail.jsx": "bilgisayara özgü kimlik bilgisi (blob değil)",
  "src/components/settings/SettingsTwoFactor.jsx": "kullanıcı başına sunucu uç noktası (X2)",
  "src/components/settings/SettingsServer.jsx": "bilgisayara özgü sunucu ayarı (blob değil)",
  "src/components/settings/SettingsDanger.jsx": "bilgisayara özgü işlemler (kaldırma, uygulama kilidi)",
  "src/components/settings/UserManager.jsx": "kullanıcı başına sunucu uç noktası (X2)",
  // Spec 0128 R11/3: ölçütün yakaladığı, kendisi yazmayan ya da ana kaydın kilidi altında yazan dosyalar.
  "src/components/Stock.jsx": "kap: setter'ları alt sekmelere iletir, kendisi kayıt yazmaz; alt sekmeler kendi kilidini alır",
  "src/components/MakinaMaliyeti.jsx": "kap: setter'ları alt görünümlere iletir; yazımlar ayar / uretim_partisi / maliyet_ayar denetimiyle",
  "src/components/ServisPencere.jsx": "ayrı pencerenin köprüsü: setter'lar panoya geçer, denetim panonun kendisinde (C4)",
  "src/components/customers/detail/CustomerFilesSection.jsx": "müşteri detayının dosya bölümü; müşterinin (customer) kilidi altında yazar",
  "src/components/DealerFilesSection.jsx": "bayi detayının dosya bölümü; bayinin (dealer) kilidi altında yazar",
};
// Settings.jsx'in `ayar` kilidi altında çizilen panel dosyaları (her biri bir AYAR_KILITLI kimliğinin panelidir).
export const AYAR_PANEL_DOSYALARI = [
  "src/components/settings/SettingsApp.jsx", "src/components/settings/SettingsMusteri.jsx", "src/components/settings/SettingsFiyat.jsx", "src/components/settings/SettingsCinsSira.jsx", "src/components/settings/SettingsServisPanosu.jsx",
  "src/components/settings/SettingsCompany.jsx", "src/components/settings/GiderTurManager.jsx", "src/components/settings/SettingsGiderTanimlari.jsx",
  "src/components/settings/SettingsGider.jsx", "src/components/settings/SettingsKdv.jsx", "src/components/settings/SettingsKKKomisyon.jsx",
  "src/components/settings/SettingsDocuments.jsx", "src/components/settings/SettingsTranslations.jsx", "src/components/settings/SettingsTakip.jsx",
  "src/components/settings/SettingsMailTemplates.jsx", "src/components/settings/SettingsSecurity.jsx", "src/components/settings/SettingsBackup.jsx", "src/components/settings/SettingsImport.jsx",
  "src/components/settings/SettingsOptimize.jsx", "src/components/settings/SettingsTrash.jsx", "src/components/settings/SettingsSahipsiz.jsx",
  "src/components/settings/SettingsMalzemeAktar.jsx", // spec 0139 B-R1/2 (AC-56)
];

export const kilitAlaniEtiketi = (alan) => KILIT_ALANLARI[alan]?.etiket || "Kayıt";
// Ekranda gösterilen kilit adı: alanın etiketi + kayıt kimliği; Ayarlar panelinde panelin adı (ham kimlik yazılmaz).
export const kilitEtiketi = (alan, id) => (alan === "ayar" && AYAR_KILITLI[id] ? `${kilitAlaniEtiketi(alan)} · ${AYAR_KILITLI[id]}` : `${kilitAlaniEtiketi(alan)} · ${id}`);
// R14: anlık işlemin reddinde gösterilen TEK metin (Kasa, çalışan avansları, çek portföyü). `ad` verilirse kimlik yerine
// o yazılır.
export const kilitRedMesaji = (k, ad) => `${kilitEtiketi(k.entity_type, ad ?? k.entity_id)} şu an "${k.locked_by}" tarafından düzenleniyor; işlem yapılmadı.`;
