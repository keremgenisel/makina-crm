// Sunucu kullanıcı izin tanımları (saf veri + parse yardımcıları).
// SettingsServer.jsx'ten ayrıldı; yalnızca UserManager kullanır. İzin JSON'u şu
// bölümlerden oluşur: tabs, settings, customerActions, dealerActions, stockActions,
// evrakActions, notActions, financeActions. parse* fonksiyonları bir kullanıcının
// permissions string'inden ilgili bölümü çıkarır (yoksa null = varsayılan/tümü açık).
import { makeCanDo } from "../../lib/permissions";

export const ALL_TABS = [
  { id: "dashboard", label: "Anasayfa" },
  { id: "customers", label: "Müşteriler" },
  { id: "dealers",   label: "Bayiler" },
  { id: "stock",     label: "Stok" },
  { id: "finance",   label: "Finans" },
  { id: "gider",     label: "Giderler" },
  { id: "kasa",      label: "Kasa" },
  { id: "maliyet",   label: "Makina Maliyeti" }, // spec 0088 R1, R2: kendi izni, varsayılan kapalı, Giderler önkoşul
  { id: "karvergi",  label: "Kâr ve Vergi" }, // spec 0167 R31, C9: kendi izni, varsayılan kapalı, Giderler önkoşul
  { id: "evrak",     label: "Evrak Yönetimi" },
  { id: "notes",     label: "Notlar" },
  { id: "servis",    label: "Servis ve Kargo Panosu" },
  { id: "harita",    label: "Faaliyet Haritası" },
  { id: "analiz",    label: "Analiz" },
  { id: "settings",  label: "Ayarlar" },
];
// "gider" ve "kasa" (spec 0052 R5) bilinçli olarak YOK: gider sekmesi varsayılan kapalıdır ve yalnız açıkça verilir (spec 0001 C6).
export const DEFAULT_USER_TABS = ["dashboard", "customers", "dealers", "stock", "evrak", "notes"];
// İzin ekranında "(varsayılan kapalı)" ibaresi alan sekmeler (spec 0001 C6, spec 0052 R5).
export const VARSAYILAN_KAPALI_SEKMELER = new Set(["gider", "kasa", "maliyet", "karvergi"]);
// Spec 0098 R2/2, R12/2, R12/3 (plan P1): tahsilat hesabı seçiminin kendi yetkisi. Kimliğin TEK yazıldığı yer burasıdır (C11);
// kapının formülü de burada ve App onu tek yerde çağırır (C1). Kasa ekranının görünürlüğüne bakmaz (R1): gider sekmesi şart değil,
// Finans ve Kasa sekmeleri okunmaz. Perde inikken kapalı (R11, C7); salt okunur modda `effectivePermissions.giderActions = []`
// olduğu için kapalı (R10); işlem izinleri tanımsızken (admin, yerel mod, sunucu PC, özelleştirilmemiş kullanıcı) açık (R7).
export const TAHSILAT_HESAP_ID = "tahsilat_hesap";
export const TAHSILAT_HESAP_IPUCU = "Bu yetki Kasa ekranını açmaz; yalnız tahsilatın hangi hesaba girdiğinin kaydın formunda seçilmesini sağlar.";
export const tahsilatHesapKapisi = (izinler, perdeIndi) => !perdeIndi && makeCanDo(izinler, "giderActions")(TAHSILAT_HESAP_ID);
// Spec 0052 R11: Kasa ekranının eylemleri. Spec 0098 R13/2 (C5): iki ayrı küme. `KASA_EYLEM_IDLERI` Kasa akordeonuna YERLEŞİMİ
// belirler (0066 AC-12'nin eşitliği korunur); `KASA_ETKISIZ_IDLERI` "Kasa sekmesi olmayanda etkisiz" ipucusunun kapsamıdır ve
// tahsilat hesabı ona girmez (Kasa'sız kullanıcıda işe yarayan kutudur).
export const KASA_EYLEM_IDLERI = new Set(["kasa_hesap", "virman", "avans", "ortak_cari", "iade_odemesi", TAHSILAT_HESAP_ID]); // spec 0168 R25; spec 0171 R23/2
export const KASA_ETKISIZ_IDLERI = new Set(["kasa_hesap", "virman", "avans", "ortak_cari", "iade_odemesi"]);
export const KASA_ETKISIZ_IPUCU = "Kasa sekmesi olmayan kullanıcıda bu eylemler kullanılmaz.";

export function parseTabPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.tabs ?? null; } catch { return null; }
}

export function parseSettingsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.settings ?? null; } catch { return null; }
}

export function parseCustomerActionsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.customerActions ?? null; } catch { return null; }
}

export function parseDealerActionsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.dealerActions ?? null; } catch { return null; }
}

export function parseStockActionsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.stockActions ?? null; } catch { return null; }
}

export function parseEvrakActionsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.evrakActions ?? null; } catch { return null; }
}

export function parseNotActionsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.notActions ?? null; } catch { return null; }
}

export function parseGiderActionsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.giderActions ?? null; } catch { return null; }
}

export function parseFinanceActionsPerms(permissions) {
  try { return JSON.parse(permissions || "null")?.financeActions ?? null; } catch { return null; }
}

export const CUSTOMER_ACTION_GROUPS = [
  { grup: "Müşteri Listesi", items: [
    { id: "cust_add",    label: "Yeni müşteri ekle" },
    { id: "cust_edit",   label: "Müşteri düzenle" },
    { id: "cust_delete", label: "Müşteri sil" },
  ]},
  { grup: "Müşteri Detayı", items: [
    { id: "cust_detail_edit",        label: "Ana kaydı düzenle" },
    { id: "cust_detail_add_machine", label: "Bu firmaya makina ekle" },
    { id: "cust_detail_new_owner",   label: "Yeni sahip (2. El Devir)" },
    { id: "cust_detail_print",       label: "Yazdır / Sandık Etiketi" },
    { id: "cust_detail_mail",        label: "E-posta gönder" },
  ]},
  // ── Servis ve Kargo Panosu izinleri ──────────────────────────────────────────
  // Bu gruplar `servisPano: true` ile işaretli; UserManager onları ayrı "Servis Panosu
  // işlemleri" akordeonunda toplar (Müşteri işlemlerinden ayrılır). Hepsi customerActions
  // boyutundadır (ayrı sunucu boyutu yok), bilinçli olarak alt başlıklara bölünmüştür ki
  // uzun düz liste yerine anlaşılır dursun. Yeni bir servis-pano izni eklenince yeni id'yi
  // uygun alt gruba koy + server-permission-defs.test.js sıralamasını güncelle.
  { grup: "Servis Kaydı", servisPano: true, items: [
    { id: "cust_service_add",         label: "Yeni servis talebi ekle" },
    { id: "cust_service_edit",        label: "Servis kaydını düzenle" },
    { id: "cust_service_payment",     label: "Servis / parça ödeme durumu" },
    { id: "cust_service_delete",      label: "Servis kaydını sil" },
  ]},
  { grup: "Servis Kartı (Pano)", servisPano: true, items: [
    { id: "cust_service_pano_kaldir", label: "Panodan kaldır (arşivle)" },
    { id: "cust_service_pano_arsiv",  label: "Arşivi görüntüle / panoya geri al" },
  ]},
  { grup: "Kargo Panosu", servisPano: true, items: [
    // Servis ve Kargo Panosu'ndaki "Yeni Yedek Parça Satışı" düğmesi.
    { id: "servis_yedek_parca_add",   label: "Yeni yedek parça satışı (pano)" },
    { id: "kargo_pano_kaldir",        label: "Kargoyu panodan kaldır / hemen düşür" },
    { id: "kargo_pano_arsiv",         label: "Kargo arşivini görüntüle / panoya geri al" },
  ]},
  { grup: "Extra Kalıp Kargo Panosu", servisPano: true, items: [
    { id: "kalip_pano_kaldir",        label: "Kalıp kargosunu panodan kaldır / hemen düşür" },
    { id: "kalip_pano_arsiv",         label: "Kalıp kargo arşivini görüntüle / panoya geri al" },
  ]},
  { grup: "Makina Geçmişi — Kalıp", items: [
    { id: "cust_kalip_add",     label: "Extra Kalıp Satışı ekle" },
    { id: "cust_kalip_edit",    label: "Kalıp satışını düzenle" },
    { id: "cust_kalip_payment", label: "Kalıp ödeme durumu" },
    { id: "cust_kalip_delete",  label: "Kalıp satışını sil" },
  ]},
  // Spec 0171 C9, AC-53: makina iadesi satışın kendi grubunda; ekleme ve silme tek izin.
  { grup: "Satıştan İade", items: [
    { id: "cust_iade", label: "Makina iadesi gir ve sil" },
  ]},
  { grup: "Yedek Parça Satışı", items: [
    // Müşteri detay modalındaki "Yedek Parça Satışı" düğmesi + makina geçmişindeki kargo satırı işlemleri.
    { id: "cust_yedek_parca_add",     label: "Yedek parça satışı ekle (müşteri detayı)" },
    { id: "cust_yedek_parca_edit",    label: "Yedek parça satışını düzenle" },
    { id: "cust_yedek_parca_payment", label: "Yedek parça ödeme durumu" },
    { id: "cust_yedek_parca_delete",  label: "Yedek parça satışını sil" },
  ]},
  { grup: "Ödemeler / Kapora", items: [
    { id: "cust_payment_add",  label: "Kapora / ödeme ekle" },
    { id: "cust_taksit_tahsil", label: "Taksit tahsil et" },
    { id: "cust_payment_edit", label: "Ödeme düzenle / sil" },
  ]},
  { grup: "Görüşmeler", items: [
    { id: "cust_gorusme_add",  label: "Görüşme kaydı ekle/tamamla" },
    { id: "cust_gorusme_del",  label: "Görüşme kaydı sil" },
  ]},
  { grup: "Dosyalar", items: [
    { id: "cust_dosya_add",  label: "Dosya ekle" },
    { id: "cust_dosya_del",  label: "Dosya sil" },
  ]},
];

export const DEALER_ACTION_GROUPS = [
  { grup: "Bayi Listesi", items: [
    { id: "dealer_add",    label: "Yeni bayi ekle" },
    { id: "dealer_edit",   label: "Bayi düzenle" },
    { id: "dealer_delete", label: "Bayi sil" },
  ]},
  { grup: "Dosyalar", items: [
    { id: "dealer_dosya_add", label: "Dosya ekle" },
    { id: "dealer_dosya_del", label: "Dosya sil" },
  ]},
  { grup: "Yedek Parça Satışı", items: [
    // Bayi detay modalındaki "Yedek Parça Satışı" düğmesi.
    { id: "dealer_yedek_parca_add", label: "Yedek parça satışı ekle (bayi)" },
  ]},
];

export const EVRAK_ACTION_GROUPS = [
  { grup: "Teklif", items: [
    { id: "evrak_teklif_add",     label: "Yeni teklif oluştur" },
    { id: "evrak_teklif_edit",    label: "Teklifi düzenle" },
    { id: "evrak_teklif_print",   label: "Yazdır / PDF kaydet" },
    { id: "evrak_teklif_mail",    label: "E-posta ile gönder" },
    { id: "evrak_teklif_convert", label: "Proformaya çevir / CRM'e kaydet" },
    { id: "evrak_teklif_delete",  label: "Teklifi sil" },
  ]},
  { grup: "Proforma", items: [
    { id: "evrak_proforma_add",     label: "Yeni proforma oluştur" },
    { id: "evrak_proforma_edit",    label: "Proformayı düzenle" },
    { id: "evrak_proforma_print",   label: "Yazdır / PDF kaydet" },
    { id: "evrak_proforma_mail",    label: "E-posta ile gönder" },
    { id: "evrak_proforma_convert", label: "Yurt dışı faturaya çevir" },
    { id: "evrak_proforma_delete",  label: "Proformayı sil" },
  ]},
  { grup: "Yurt Dışı Fatura", items: [
    { id: "evrak_fatura_add",    label: "Yeni fatura oluştur" },
    { id: "evrak_fatura_edit",   label: "Faturayı düzenle" },
    { id: "evrak_fatura_print",  label: "Yazdır / PDF kaydet" },
    { id: "evrak_fatura_mail",   label: "E-posta ile gönder" },
    { id: "evrak_fatura_delete", label: "Faturayı sil" },
  ]},
];

export const NOT_ACTION_GROUPS = [
  { grup: "Not İşlemleri", items: [
    { id: "not_add",    label: "Yeni not oluştur" },
    { id: "not_edit",   label: "Not düzenle / kaydet" },
    { id: "not_delete", label: "Notu sil" },
  ]},
  { grup: "Not Filtreleri", items: [
    { id: "not_filter_benim", label: "\"Benim Notlarım\" filtresi" },
    { id: "not_filter_tumu",  label: "\"Tümü\" filtresi (herkesin notları)" },
  ]},
];

export const FINANCE_ACTION_GROUPS = [
  { grup: "Finans — Tarih Aralıkları", items: [
    { id: "fin_range_all",       label: "Tüm Zamanlar" },
    { id: "fin_range_thisMonth", label: "Bu Ay" },
    { id: "fin_range_thisYear",  label: "Bu Yıl" },
    { id: "fin_range_lastYear",  label: "Geçen Yıl" },
    { id: "fin_range_custom",    label: "Özel Tarih" },
  ]},
  { grup: "Finans — İşlemler", items: [
    { id: "fin_rapor",           label: "Aylık rapor oluştur" },
    { id: "fin_anlasmali_detay", label: "Anlaşmalı servis detayını aç" },
    { id: "fin_kart_detay",      label: "Kredi kartı satış detayını aç" },
  ]},
];

export const STOCK_ACTION_GROUPS = [
  { grup: "Makina Stoğu", items: [
    { id: "stock_makina_add",    label: "Stoğa makina ekle" },
    { id: "stock_makina_edit",   label: "Makina düzenle" },
    { id: "stock_makina_delete", label: "Makina sil" },
  ]},
  { grup: "Parça / Yedek Parça Stoğu", items: [
    { id: "stock_parca_add",  label: "Stoğa parça ekle" },
    { id: "stock_parca_edit", label: "Stok miktarı düzelt" },
    { id: "stock_parca_pin",  label: "Parçayı dashboarda ekle/çıkar" },
    // Spec 0140 B-R3, karar 41: sipariş listesi penceresi (iki giriş noktası). Salt okunur; sunucuda bölüm kuralı yok.
    { id: "stock_siparis_listesi", label: "Sipariş listesini aç" },
  ]},
  { grup: "Kalıp Üretim", items: [
    { id: "stock_uretim_add",    label: "Yeni form oluştur" },
    { id: "stock_uretim_edit",   label: "Formu düzenle" },
    { id: "stock_uretim_print",  label: "Formu yazdır" },
    { id: "stock_uretim_mail",   label: "E-posta ile gönder" },
    { id: "stock_uretim_delete", label: "Formu sil" },
  ]},
  { grup: "Yedek Parça Satışı (Bayi/Kargo)", items: [
    { id: "yedek_parca_add",    label: "Yedek parça satışı ekle" },
    { id: "yedek_parca_edit",   label: "Satış düzenle / makinaya tahsis et" },
    { id: "yedek_parca_delete", label: "Satış sil" },
  ]},
];

// Gider işlemleri (spec 0001 C6, plan K22): kalem işlemleri, tanım yönetimi ve tedarikçi yönetimi ayrı
// yetkilendirilir. Sunucu boyutu `giderActions`; ekle/sil kayıt düzeyinde (serverAuth EYLEM_IDLERI),
// ödeme durumu alan düzeyinde (ALAN_IZINLERI) denetlenir.
export const GIDER_ACTION_GROUPS = [
  { grup: "Kalem işlemleri", items: [
    { id: "gider_add",         label: "Gider ekle" },
    { id: "gider_edit",        label: "Gider düzenle" },
    { id: "gider_delete",      label: "Gider sil (çöp kutusuna)" },
    { id: "gider_odeme",       label: "Ödeme kaydet ve sil" },
    { id: "gider_tekrar_uret", label: "Tekrarlayan kalemleri oluştur" },
  ]},
  { grup: "Tanım yönetimi", items: [
    { id: "gider_tanim", label: "Gider türleri, tekrarlayan tanımlar, gider ayarları ve çalışan maliyetleri" },
  ]},
  { grup: "Tedarikçi yönetimi", items: [
    { id: "tedarikci_add",    label: "Tedarikçi ekle" },
    { id: "tedarikci_edit",   label: "Tedarikçi düzenle" },
    { id: "tedarikci_delete", label: "Tedarikçi sil" },
  ]},
  // Spec 0170 C7: satışa bağlı olmayan gelir kayıtları; izin ekranında kendi "Diğer gelir işlemleri" akordeonunda (0066 deseni).
  // Gelir türlerinin yönetimi `gider_tanim` ile (ayrı kimlik yok).
  { grup: "Diğer gelirler", items: [
    { id: "gelir_add",    label: "Gelir kaydı ekle" },
    { id: "gelir_edit",   label: "Gelir kaydı düzenle" },
    { id: "gelir_delete", label: "Gelir kaydı sil (çöp kutusuna)" },
  ]},
  // Spec 0098 R2, R2/2, R13: kendi grubu, Kasa akordeonunda "Hesaplar ve hareketler"in önünde; `notu` grubun kendi ipucusudur
  // (etkisizlik ipucusu `ipucu` alanında ve ayrı testId ile kalır, R13/2).
  { grup: "Tahsilat hesabı", notu: TAHSILAT_HESAP_IPUCU, items: [
    { id: TAHSILAT_HESAP_ID, label: "Tahsilat hesabını seçme (servis, Extra Kalıp, yedek parça ve makina tahsilatı)" },
  ]},
  // Spec 0024 C6/Q7: Kasa ekranı (hesaplar ve virman). Spec 0052 R11: Kasa sekmesi olmayan kullanıcıda etkisizdir.
  // Spec 0066 R1: izin ekranında kendi "Kasa işlemleri" akordeonunda; grup adı başlığı tekrarlamasın diye "Hesaplar ve hareketler".
  { grup: "Hesaplar ve hareketler", items: [
    { id: "kasa_hesap", label: "Hesap ekle, düzenle, kapat ve sil ve kasa iş listesini düzenleme" }, // spec 0058 R9
    { id: "virman",     label: "Hesaplar arası virman" },
    { id: "avans",      label: "Avans ver ve sil (çalışan ve tedarikçi)" }, // spec 0168 R25/2
    { id: "ortak_cari", label: "Ortak cari hareketi ve temettü gir, düzenle ve sil" }, // spec 0168 R25
    { id: "iade_odemesi", label: "Satıştan iadenin geri ödemesini gir, düzenle ve sil" }, // spec 0171 R23/2
  ]},
];

// Spec 0066 R4, R14, R15: izin ekranının Gider ve Kasa akordeonları aynı listenin iki süzülmüş görünümüdür. İçinde
// KASA_EYLEM_IDLERI kimliği olan grup bütün olarak Kasa akordeonuna gider; ad eşleşmesi ve ayrı bayrak yok. İki
// akordeon da aynı `giderActions` dizisini yazar (izin boyutu değişmedi, R3).
export const kasaGrubuMu = (g) => g.items.some(i => KASA_EYLEM_IDLERI.has(i.id));
// Spec 0098 R13/2: etkisizlik ipucusu yalnız bu yüklemi sağlayan gruplara basılır.
export const kasaEtkisizGrupMu = (g) => g.items.some(i => KASA_ETKISIZ_IDLERI.has(i.id));
// Spec 0170 C7: gelir kimlikli grup kendi akordeonunda; o da aynı `giderActions` dizisini yazar.
export const GELIR_EYLEM_IDLERI = new Set(["gelir_add", "gelir_edit", "gelir_delete"]);
export const gelirGrubuMu = (g) => g.items.some(i => GELIR_EYLEM_IDLERI.has(i.id));
export const GIDER_AKORDEON_GRUPLARI = GIDER_ACTION_GROUPS.filter(g => !kasaGrubuMu(g) && !gelirGrubuMu(g));
export const GELIR_AKORDEON_GRUPLARI = GIDER_ACTION_GROUPS.filter(gelirGrubuMu);
export const KASA_AKORDEON_GRUPLARI = GIDER_ACTION_GROUPS.filter(kasaGrubuMu);
// Spec 0066 R5, R9, R17: ortak "özelleştir" anahtarı ve tek dizi gerçeği ekranda yazılı.
export const GIDER_KASA_ORTAK_NOT = "Bu ayar Gider, Diğer gelir ve Kasa işlemlerini birlikte yönetir; birini özelleştirmek hepsini özelleştirir.";
export const GIDER_VARSAYILAN_METNI = "Varsayılan (Giderler sekmesi açıksa tüm gider ve kasa işlemleri açık)";
export const GELIR_VARSAYILAN_METNI = "Varsayılan (Giderler sekmesi açıksa tüm gelir işlemleri açık)"; // spec 0170
export const KASA_VARSAYILAN_METNI = "Varsayılan (Kasa sekmesi açıksa tüm kasa ve gider işlemleri açık)";

export const DANGER_SECTION = { id: "danger", label: "Uygulamayı Kaldır", grup: "Tehlikeli Bölge" };
