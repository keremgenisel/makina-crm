// @ts-check
/**
 * Sunucu izin bilgisini grup→eylem[] haritasına çözer. admin veya izinsiz → null (kısıt yok).
 * @param {import("../types").ServerPermissions | null | undefined} serverPermissions
 * @returns {Record<string, string[]> | null}
 */
export function parsePermissions(serverPermissions) {
  if (!serverPermissions || serverPermissions.role === "admin") return null;
  try { return JSON.parse(serverPermissions.permissions || "null"); } catch { return null; }
}

/**
 * Bir izin grubu için "bu eylem yapılabilir mi?" yükleci üretir. İzin yoksa her şeye izin verir.
 * @param {import("../types").ServerPermissions | null | undefined} serverPermissions
 * @param {string} groupKey
 * @returns {(action: string) => boolean}
 */
export function makeCanDo(serverPermissions, groupKey) {
  const perms = parsePermissions(serverPermissions);
  if (!perms) return () => true;
  const allowed = perms[groupKey] ?? null;
  return (action) => !allowed || allowed.includes(action);
}

/**
 * Görünür üst sekmeler. Yerel mod / sunucu PC / admin → tümü; user rolü → izin listesi.
 * Tek istisna (spec 0001 C6 kural 3): sekme listesi tanımsız user rolü "gider" sekmesini GÖRMEZ;
 * bu uygulamadaki "tanımsız = serbest" kuralının aksine gider yalnız açıkça verildiğinde görünür.
 * @param {Array<{id: string}>} tabs
 * @param {string | null} serverMode
 * @param {import("../types").ServerPermissions | null | undefined} serverPermissions
 */
export function gorunurSekmeler(tabs, serverMode, serverPermissions) {
  // Spec 0024 C6: Kasa yalnız Giderler ve Finans birlikte görünürken görünür (önkoşul; yarım veriyle bakiye yok).
  // Spec 0052 R2: Kasa'nın kendi sekme izni var; önkoşul üstüne gelir, izin listesinde "kasa" yazmıyorsa görünmez.
  /** @param {Array<{id: string}>} liste */
  // Spec 0088 R2: Makina Maliyeti gider verisi okur; Giderler görünmüyorsa çizilmez (sunucuda SEKME_ON_KOSULLARI aynası).
  const kasaSuz = (liste) => {
    const ids = new Set(liste.map(t => t.id));
    return liste.filter(t => (t.id !== "kasa" || (ids.has("gider") && ids.has("finance"))) && (t.id !== "maliyet" || ids.has("gider")) && (t.id !== "karvergi" || ids.has("gider"))); // spec 0167 C9: sunucu önkoşulunun aynası
  };
  if (serverMode !== "active") return kasaSuz(tabs);
  if (!serverPermissions || serverPermissions.role === "admin") return kasaSuz(tabs);
  const giderHaric = kasaSuz(tabs.filter(t => t.id !== "gider"));
  try {
    const allowed = JSON.parse(serverPermissions.permissions || "null")?.tabs;
    if (!Array.isArray(allowed)) return giderHaric;
    return kasaSuz(tabs.filter(t => allowed.includes(t.id)));
  } catch { return giderHaric; }
}

// ── Salt okunur mod izin seti ────────────────────────────────────────────────
// İstemci sunucuya ulaşamayınca alt bileşenlere gerçek izinler yerine bu set
// geçilir: her eylem kategorisi boş dizi (= tüm ekle/düzenle/sil butonları
// gizli), Ayarlar'da sadece Sunucu sekmesi açık (yeniden bağlanmak için).
// `tabs` bilerek yok — gezinme ve görüntüleme serbest. role "user" olmalı,
// çünkü parsePermissions "admin" görünce izinleri tamamen yok sayar.
export const READONLY_SERVER_PERMISSIONS = {
  role: "user",
  permissions: JSON.stringify({
    customerActions: [],
    dealerActions: [],
    evrakActions: [],
    stockActions: [],
    notActions: [],
    giderActions: [],
    settings: ["server"],
  }),
};

// Spec 0145 A-R2, A-R2/2, A-R2/3: Servis ve Kargo Panosu'ndaki kargo kartlarının kapıları TEK yerde. Yedek parça kargosu yalnız
// Stok sekmesiyle; Extra Kalıp kargosu Stok YA DA Müşteriler sekmesiyle (birleşim: bugün kartları gören Müşteriler sekmeli kullanıcı
// kaybetmez). Girdi görünür sekme listesidir (`gorunurSekmeler`'in sonucu). Kiosk (yalnız pano) iki kapıyı da kapalı görür (A-R6).
/** @param {Array<{id: string}> | null | undefined} sekmeler @param {string} id */
const sekmeVar = (sekmeler, id) => (sekmeler || []).some((/** @type {{id: string}} */ t) => t?.id === id);
/** @param {Array<{id: string}> | null | undefined} sekmeler */
export const kargoKapisi = (sekmeler) => sekmeVar(sekmeler, "stock");
/** @param {Array<{id: string}> | null | undefined} sekmeler */
export const kalipKargoKapisi = (sekmeler) => sekmeVar(sekmeler, "stock") || sekmeVar(sekmeler, "customers");

// Spec 0145 B-R2/2: istemci açılışında ilk izin tazelemesinin beklenme üst sınırı (ms). Süre dolarsa yerel ayardaki izinle çizilir.
export const IZIN_BEKLEME_MS = 1500;
