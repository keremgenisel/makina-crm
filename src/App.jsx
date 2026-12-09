import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { guncellemeHataMetni } from "./lib/guncellemeHatasi";
import { sonTahsilatHesabi, kapsamDisiTemizle, avansliTedarikciler } from "./lib/kasa";
import LOGO from "./assets/logo.avif?inline";
import {
  DEFAULT_KDV_RATES, DEFAULT_KK_KOMISYONLARI, BACKUP_APP_TAG, BACKUP_SCHEMA_VERSION,
  ALTUNMAK_MODELS, INIT_CUSTOMERS, INIT_DEALERS, INIT_SERVICES, INIT_STOCK, INIT_KALIPLAR, INIT_PART_TYPES,
} from "./lib/constants";
import { URETIM_ALANI } from "./lib/uretimdekiModeller";
import { today, setIdCounter, getIdCounter, uid, bumpId, clearMintedIds, parseMoney, calcCiro, calcKalanBorc, iadeliMusteriIdleri, normalizeKdvRates, disAppSettingsSuz, mergeAppSettings, yerelYedekAyariOku, yerelYedekAyariYaz, safeStandardModels, purgeOldTrash, withoutDeleted, isTailscaleServerUrl, serverKonumEtiketi, surumDahaYeni, guncellemeSeridiGorunur, migrateTipSecimleri, simdiYerel } from "./lib/utils";
import { odemeleriUygula, turHaritasi, canliModelSeti, kalemdeGecenTedarikciler } from "./lib/gider";
import { kullanilanMalzemeler } from "./lib/malzeme";
import { setteGecenParcalar, setteGecenParcaMi } from "./lib/urunAgaci";
import { hatirlatmaEsigi } from "./lib/odemeHatirlatma";
import { stopajBeyanAyari } from "./lib/stopajDonemi";
import { cekleriUygula, odemeleriAyikla, ciroluTahsilatIdleri, bagliCekler, bagliHareketiOlanCekler } from "./lib/cek";
import { menuSatirlari, MENU_GRUPLARI, MALI_ISLER_ANAHTARI, grupIcindeMi } from "./lib/menuGruplari";
import { teklifUretimPlani, uretilenKalemBirlesimi, bekleyenIsYokkenMakinaKalemleri } from "./lib/evrakUretim";
import { kargoPlanlandiMi } from "./lib/yedekParcaSatis";
import { evrakAdimlariniYaz } from "./lib/evrakUygula";
import { UretimOzeti } from "./components/evrak/UretimOzeti";
import { buildMergePlan, birlesmeTabaniKur, kimlikOf } from "./lib/merge";
import { stokEtkisi, stokuUygula } from "./lib/stokHareketi";
import { kayitSirasiOlustur } from "./lib/kayitSirasi";
import { yeniBekleyenler, panoDisiBildirimVerilsinMi, servisPlanlandiMi, yeniKargolar } from "./lib/servisAlarm";
import { yerelServisMi } from "./lib/yerelServis";
import { bildirimCal } from "./lib/bildirimSes";
import { kilidiAc } from "./lib/alarmSes";
import { setAuditUsername, logAction } from "./lib/audit";
import { READONLY_SERVER_PERMISSIONS, gorunurSekmeler, makeCanDo, kargoKapisi, kalipKargoKapisi, IZIN_BEKLEME_MS } from "./lib/permissions";
import { tahsilatHesapKapisi } from "./components/settings/serverPermissionDefs";
import { Icon, ConfirmDialog } from "./components/ui";
import { LockScreen } from "./components/LockScreen";
import { ServerLogin } from "./components/ServerLogin";
import { Dashboard } from "./components/Dashboard";
import { Customers } from "./components/Customers";
import { SimpleDealers } from "./components/SimpleDealers";
import { Stock } from "./components/Stock";
import { Finance } from "./components/Finance";
import { Analiz } from "./components/Analiz";
import { Giderler } from "./components/Giderler";
import { GiderPerdesi } from "./components/gider/GiderPerdesi";
import { Kasa } from "./components/Kasa";
import { MakinaMaliyeti } from "./components/MakinaMaliyeti";
import { KarVergi } from "./components/karvergi/KarVergi";
import { giderPerdesiIndi } from "./lib/yayinPerdesi";
import { Notes } from "./components/Notes";
import { ServisPanosu } from "./components/ServisPanosu";
import { Harita } from "./components/Harita";
import { Settings } from "./components/Settings";
import { Documents } from "./components/Documents";
import { GlobalSearch } from "./components/GlobalSearch";
import { KayitPerdesi } from "./components/KayitPerdesi";
import { kayitMesaji, CAKISMA_MESAJI, DENEME_TUKENDI_MESAJI, KAYDEDILDI_MESAJI, KACIS_MESAJI, YENIDEN_BAGLANDI_MESAJI, YENIDEN_BAGLANDI_KAYDEDILDI_MESAJI,
  YENIDEN_DENEME_BEKLEMELERI, yenidenDenenirMi, govdeSaklanirMi, uyariGosterilsinMi, veriYenilenebilirMi, perdeGorunurMu, PERDE_ESIK_MS, PERDE_KACIS_MS,
  SEBEP } from "./lib/kayitDurumu";

const TABS = [
  { id: "dashboard", label: "Anasayfa",     icon: "dashboard" },
  { id: "customers", label: "Müşteriler",   icon: "customers" },
  { id: "dealers",   label: "Bayiler",      icon: "store"     },
  { id: "stock",     label: "Stok",         icon: "box"       },
  { id: "finance",   label: "Finans",       icon: "finance"   },
  { id: "gider",     label: "Giderler",     icon: "gider"     },
  // Spec 0024 C6/Q9: kendi izin kutusu yok; Giderler + Finans görünürse ve yayın perdesi kalkıksa görünür.
  { id: "kasa",      label: "Kasa",         icon: "kasa"      },
  // Spec 0088 R1, R2: Makina Maliyeti; kendi izni, varsayılan kapalı, Giderler önkoşul (permissions.gorunurSekmeler).
  { id: "maliyet",   label: "Makina Maliyeti", icon: "maliyet" },
  // Spec 0167 R31, C9: Kâr ve Vergi; kendi izni, varsayılan kapalı, Giderler önkoşul.
  { id: "karvergi",  label: "Kâr ve Vergi", icon: "vergi" },
  { id: "evrak",     label: "Evrak Yönetimi", icon: "evrak"   },
  { id: "notes",     label: "Notlar",       icon: "notes"     },
  { id: "servis",    label: "Servis ve Kargo Panosu", icon: "service"  },
  { id: "harita",    label: "Faaliyet Haritası", icon: "globe" },
  { id: "analiz",    label: "Analiz",       icon: "analiz"    },
  { id: "settings",  label: "Ayarlar",      icon: "settings"  },
];

export default function App() {
  const [tab, setTab] = useState("dashboard");
  const notesRef = useRef(null); // Notlar'da kaydedilmemiş taslak varken başka sekmeye geçişi onaya bağlamak için
  const [custFilter, setCustFilter] = useState("all"); // dashboard'dan filtreyle gelme: all|warranty|warranty-active|debt|serial-pending
  const [custDetailId, setCustDetailId] = useState(null); // dashboard'dan belirli bir müşterinin detayını açarak gelme
  const [odakServisId, setOdakServisId] = useState(null); // genel arama: müşteri detayında belirli servisi vurgula/kaydır
  const [odakKalipId, setOdakKalipId] = useState(null); // genel arama: müşteri detayında belirli Extra Kalıp satışını vurgula/kaydır
  const [odakGorusmeId, setOdakGorusmeId] = useState(null); // anasayfa Aranacaklar: müşteri detayında belirli görüşmeyi aç/vurgula
  const [odakTaksitId, setOdakTaksitId] = useState(null); // anasayfa Beklenen Tahsilat: müşteri detayında belirli taksiti vurgula
  const [odakOdemeId, setOdakOdemeId] = useState(null); // anasayfa Borçlu Firmalar: müşteri detayında belirli ödemeyi (çek/kredi kartı) vurgula
  const [odakNonce, setOdakNonce] = useState(0); // her odak navigasyonunda artar → aynı kayda tekrar tıklamada da kaydırma/flaş tetiklenir
  const [settingsTab, setSettingsTab] = useState(null); // genel arama: Ayarlar'da belirli bölümü aç (ör. Firma Çalışanları)
  const [custReturnTab, setCustReturnTab] = useState(null); // detay kapanınca geri dönülecek sekme
  const [custNewPrefill, setCustNewPrefill] = useState(null); // teklif→müşteri dönüşümü: yeni müşteri formu önceden doldurulur
  const [docOpenId, setDocOpenId] = useState(null); // genel arama / teklif takibi: Evrak sekmesinde belirli belgeyi aç
  const [dealerOpenId, setDealerOpenId] = useState(null); // genel arama: Bayiler sekmesinde belirli bayinin detayını aç
  const [dealerFilter, setDealerFilter] = useState("all"); // dashboard'dan filtreyle gelme: all|borclu
  const [stockDefaultSubTab, setStockDefaultSubTab] = useState("makina"); // dashboard'dan üretim sekmesine yönlendirme
  const [ypOpenId, setYpOpenId] = useState(null); // bayi detayından: Stok > Yedek Parça Satışı'nda ilgili satışa git
  const [savedServerUrl, setSavedServerUrl] = useState(""); // giriş ekranı için önceki sunucu adresi
  const [savedUsername, setSavedUsername] = useState(""); // giriş ekranı için önceki kullanıcı adı
  const [appVersion, setAppVersion] = useState(""); // spec 0085 R1/R2: köprüden gelir; gelene kadar ekranda sürüm yazılmaz
  // Kenar menü ikon rayına daraltıldı mı? Her bilgisayara özel (localStorage) — appSettings'e koyulsa
  // tüm istemcilere senkron olurdu; menü görünümü kişisel bir tercih.
  const [sidebarDar, setSidebarDar] = useState(() => { try { return localStorage.getItem("sidebarDar") === "1"; } catch { return false; } });
  const toggleSidebar = () => setSidebarDar(v => { const n = !v; try { localStorage.setItem("sidebarDar", n ? "1" : "0"); } catch { /* yoksay */ } return n; });
  // Spec 0043 R3, R4: "Mali İşler" menü grubu açık mı (makineye özel; hiç yazılmamışsa açık).
  const [maliAcik, setMaliAcik] = useState(() => { try { return localStorage.getItem(MALI_ISLER_ANAHTARI) !== "0"; } catch { return true; } });
  const maliAcikYaz = (n) => { setMaliAcik(n); try { localStorage.setItem(MALI_ISLER_ANAHTARI, n ? "1" : "0"); } catch { /* yoksay */ } };
  const [haritaAcik, setHaritaAcik] = useState(false); // Faaliyet Haritası ayrı penceresi açık mı
  const [servisPanoAcik, setServisPanoAcik] = useState(false); // Servis ve Kargo Panosu ayrı penceresi açık mı
  const [haritaUlke, setHaritaUlke] = useState(null);  // Harita drill durumu — sekme değişip dönünce korunsun
  const [haritaIl, setHaritaIl] = useState(null);
  // Otomatik yedek alanları (autoBackup/backupFolder/frequency/lastBackup) makinaya özgüdür: veri
  // dosyasından/sunucudan gelmez (disAppSettingsSuz), bu PC'nin localStorage'ından okunur.
  const [appSettings, setAppSettings] = useState(() => ({ autoBackup: false, backupFolder: "", frequency: "weekly", lastBackup: null, kdvRates: DEFAULT_KDV_RATES, krediKartiKomisyonlari: DEFAULT_KK_KOMISYONLARI, pinnedPartIds: [], ...yerelYedekAyariOku() }));
  const [loaded, setLoaded] = useState(false);
  const [saveTrigger, setSaveTrigger] = useState(0); // load sırasında yerel değer sunucuyu ezdiyse save effect'i yeniden tetikler
  const postLoadNeedsSaveRef = useRef(false); // yükleme, sunucudan farklı yerel veri korudu mu
  const saveTimer = useRef(null);
  const suppressSaveRef = useRef(false); // reload sırasında debounced save'in tetiklenmesini engeller
  const lastAttemptedSaveRef = useRef(null); // çakışmada yerel değişiklikleri birleştirmek için son save datası
  const [serverOnline, setServerOnline] = useState(true);
  const serverOnlineRef = useRef(true); // polling effect closure'ında stale state'den kaçınmak için
  const failedSaveRef = useRef(null);   // sunucu kpalıyken başarısız olan son save datası
  // Spec 0077 R7: kayıt uyarısı NEDEN BAŞINA en fazla 20 sn'de bir (çakışma uyarısı bağlantı hatasını bastırmaz).
  const sonUyarilarRef = useRef({});
  // Spec 0077 R19 (S4), R23: kayıt durumu ("bos" | "bekliyor" | "yolda") App state'idir; perde yalnız onu okur. Yolda sayacı
  // zincirdeki kayıtları sayar (biri biterken öteki yoldaysa durum "yolda" kalır).
  const [kayitDurumu, setKayitDurumu] = useState("bos");
  const [perdeAcik, setPerdeAcik] = useState(false);
  const yoldaSayacRef = useRef(0);
  const yoldaBaslangicRef = useRef(null);
  const sonBitisRef = useRef(0);
  const perdeKacildiRef = useRef(false);
  const perdeZamanlariRef = useRef([]);
  const kayitSonuRef = useRef(null);
  const kayitNesilRef = useRef(0);
  // Spec 0077 R14 (S2), R33 (S8): birleştirmenin tabanı (son yükleme / son başarılı kayıt); yeniden yükleme tazelemeden önce
  // eski hâli oncekiTabanRef'e alınır ve birleştirme onu kullanır (0065 bilinenLogRef deseni).
  const tabanRef = useRef(null);
  const oncekiTabanRef = useRef(null);

  // ── Uygulama şifresi (açılış kilidi) — isteğe bağlı, Ayarlar'dan açılır. Veri yüklemesinden
  // bağımsız çalışır, sadece bir UI kapısı. null = durum henüz kontrol edilmedi (kısa an için
  // boş ekran, kilitli/kilitsiz arasında flicker olmasın diye).
  const [unlocked, setUnlocked] = useState(null);
  useEffect(() => {
    if (!window.appLock) { setUnlocked(true); return; }
    window.appLock.status().then(s => {
      if (!s?.enabled) { setUnlocked(true); return; }
      // lockOnClose=false ise kapatılıp açılınca kilit sorulmaz, sadece hareketsizlik kilidi çalışır
      setUnlocked(s.lockOnClose === false);
    }).catch(() => setUnlocked(true));
  }, []);

  // ── Hareketsizlik sonrası otomatik kilit ──
  useEffect(() => {
    const minutes = appSettings?.autoLockMinutes;
    if (!unlocked || !minutes || !window.appLock) return;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const s = await window.appLock.status().catch(() => null);
        if (s?.enabled) setUnlocked(false);
      }, minutes * 60 * 1000);
    };
    const events = ["mousemove", "mousedown", "keydown", "touchstart", "wheel", "scroll"];
    events.forEach(ev => document.addEventListener(ev, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach(ev => document.removeEventListener(ev, reset));
    };
  }, [unlocked, appSettings?.autoLockMinutes]);

  // ── Sunucu modu: null=kontrol bekleniyor | "none"=yerel mod | "login"=giriş gerekli | "active"=giriş yapıldı ──
  const [serverMode, setServerMode] = useState(null);
  const [serverPermissions, setServerPermissions] = useState(null); // { role, permissions (JSON string | null) }
  // Spec 0145 B-R3/2 (QA kararı 4): "izin yerleşti" ayrı bayraktır; iznin boşluğu ölçüt olamaz (admin ve kısıtsız kullanıcıda izin null).
  // Yalnız istemci kipinde ve ilk tazeleme sürerken false olur; yerel mod, sunucu PC ve köprüsüz ortamda hiç düşmez (B-R2/3, B-R3).
  const [izinYerlesti, setIzinYerlesti] = useState(true);

  // ── Salt okunur mod: istemci sunucuya ulaşamıyorsa (evde/bağlantı koptu) düzenleme kilitlenir ──
  // Veri önbellekten veya son yüklemeden görüntülenmeye devam eder; bağlantı dönünce kendiliğinden açılır.
  const readOnly = serverMode === "active" && !serverOnline;
  // İstemci sunucuya Tailscale (100.x) adresi üzerinden mi bağlı? Menüde göstermek için.
  const serverViaTailscale = isTailscaleServerUrl(savedServerUrl);
  // Tailscale adresiyle bağlı olsak bile sunucuyla aynı yerel ağda mıyız? (LAN yoklaması)
  const [sameLan, setSameLan] = useState(false);
  const effectivePermissions = readOnly ? READONLY_SERVER_PERMISSIONS : serverPermissions;

  // ── Tab izin filtresi: yerel mod / sunucu PC / admin → tüm tablar; user rolü → izin listesi ──
  // Giderler sekmesi tek istisnadır (spec 0001 C6 kural 3): tabs tanımsız user rolü görmez (gorunurSekmeler).
  // Spec 0024 C7: yayın perdesi inikken Kasa sekmesi menüde hiç görünmez.
  const visibleTabs = useMemo(() => gorunurSekmeler(TABS, serverMode, serverPermissions).filter(t => (t.id !== "kasa" && t.id !== "maliyet" && t.id !== "karvergi") || !giderPerdesiIndi()), [serverMode, serverPermissions]);
  // Gider verisi ve ondan türeyen her rakam (KDV karşılaştırması, çalışan maliyeti, çöp gider satırları,
  // Ayarlar > Giderler grubu) yalnız gider sekmesi görünen kullanıcıya çizilir (R11, plan K7).
  // GEÇİCİ yayın perdesi (spec 0008, lib/yayinPerdesi.js): izin (giderSekmesi) değişmez; perde inikken sekme
  // menüde kalır ama bilgi sayfası gösterir ve türev görünümlerin hepsi bu tek kapıdan kapanır.
  const giderSekmesi = useMemo(() => visibleTabs.some(t => t.id === "gider"), [visibleTabs]);
  const giderYetki = giderSekmesi && !giderPerdesiIndi();
  // Spec 0024 C6: Kasa ekranı ve onun türevleri gider yetkisi + Finans sekmesi ister; Kasa sekmesi de aynı koşulla görünür. Tahsilat hesabı
  // seçimi bu kapıda DEĞİL, kendi yetkisinde (`tahsilatHesapYetki`, spec 0098).
  const kasaYetki = useMemo(() => giderYetki && visibleTabs.some(t => t.id === "kasa"), [giderYetki, visibleTabs]);
  // Spec 0098 R1, R12, R12/2, R12/3 (C1): tahsilat hesabı seçiminin TEK kapısı; Kasa ekranının görünürlüğünden bağımsızdır (R6: Kasa
  // ekranı bununla açılmaz). Yalnız tahsilat zincirine gider (Müşteriler, Bayiler, Stok, Servis Panosu sekmesi ve kiosk); `kasaYetki`
  // öteki tüketicilerinde (Giderler, Finans raporu, Kasa, genel arama) aynen kalır (C9).
  const tahsilatHesapYetki = useMemo(() => tahsilatHesapKapisi(effectivePermissions, giderPerdesiIndi()), [effectivePermissions]);
  // Spec 0088 R2: Makina Maliyeti ekranı ve ona giden yollar (genel aramanın parti sonucu) bu kapıdan.
  const maliyetYetki = useMemo(() => giderYetki && visibleTabs.some(t => t.id === "maliyet"), [giderYetki, visibleTabs]);
  // Spec 0167 R31, Karar 41: Kâr ve Vergi ekranı ve Anasayfa'nın vergi taksiti sayısı bu kapıdan.
  const karVergiYetki = useMemo(() => giderYetki && visibleTabs.some(t => t.id === "karvergi"), [giderYetki, visibleTabs]);
  // Spec 0052 R7: hesap tanımlarını sunucuda yalnız Kasa sekmeli kullanıcı yazar. Yedek geri yüklemesi Kasa'sı olmayan
  // kullanıcıda hesap tanımlarına dokunmaz (dokunsaydı bütün kayıt 403 alırdı). Perdeden bağımsızdır (0008 K3 deseni).
  const kasaSekmesi = useMemo(() => gorunurSekmeler(TABS, serverMode, serverPermissions).some(t => t.id === "kasa"), [serverMode, serverPermissions]);
  // Kargo panosu (Servis Panosu içindeki "Kargo" görünümü) yalnız Stok erişimi olanlara açılır —
  // servis-katı kiosk kullanıcısı (tabs:["servis"]) görmez, böylece kargo yönetimi ofiste kalır.
  const kargoYetki = useMemo(() => kargoKapisi(visibleTabs), [visibleTabs]);
  // Spec 0115 R27/2: panonun "kalıpları da bitti işaretle" düğmesi Stok sekmesini ister (kargoYetki kardeşi).
  const uretimYetki = kargoYetki;
  // Spec 0145 A-R2 (Karar 1, QA kararı 1): Extra Kalıp kargo kartları Stok YA DA Müşteriler sekmesiyle; tanım permissions.js'te
  // tek yerde, altı okuyucu (pano üç liste ve alarm, uygulama bildirimi, ayrı pencere görüntüsü) bu bayrağı okur (A-R3/2).
  const kalipYetki = useMemo(() => kalipKargoKapisi(visibleTabs), [visibleTabs]);
  // Yetki dışı sekmeye HER geçişi geri çevir: menüde gizlemek yetmez, tab state'i
  // genel arama ve anasayfa kısayolları gibi yerlerden de set ediliyor. Render daima
  // activeTab üzerinden yapılır, izinsiz hedefe tek kare bile içerik çizilmez.
  const activeTab = visibleTabs.find(t => t.id === tab) ? tab : (visibleTabs[0]?.id || "dashboard");
  useEffect(() => {
    if (tab !== activeTab) setTab(activeTab);
  }, [tab, activeTab]);
  // Tam kiosk: client kullanıcının TEK görünür sekmesi Servis Panosu ise, uygulama kabuğu
  // (kenar menü, arama, güncelleme çubuğu) tümden atlanır; yalnız pano tam ekran gösterilir.
  const kioskMode = serverMode === "active" && visibleTabs.length === 1 && visibleTabs[0]?.id === "servis";
  const menuSatirlariListe = useMemo(() => menuSatirlari(visibleTabs, MENU_GRUPLARI, { dar: sidebarDar }), [visibleTabs, sidebarDar]);
  // Spec 0043 R3, AC-4: gruptaki bir ekrana geçilince grup açılır (kullanıcı orada kapatabilir; R6 başlığı etkin gösterir).
  useEffect(() => {
    if (MENU_GRUPLARI.some(g => grupIcindeMi(g, tab)) && !maliAcik) maliAcikYaz(true);
  }, [tab]);
  const dataVersionRef = useRef(null);
  const loadFromStorageRef = useRef(null);
  // Spec 0065 triyaj (bulgu 1): sunucuda olduğu BİLİNEN stok hareketi kimlikleri (son yükleme ya da başarılı kayıt).
  // Birleştirme yalnız sunucuda olmayan VE bu kümede olmayan satırı "yeni" sayar; bilinen ama artık sunucuda olmayan satır
  // sunucuda silinmiştir (eski istemcinin geri alması, yedekten geri yükleme) ve diriltilmez. Yeniden yükleme kümeyi
  // tazelemeden önce eski hâli `oncekiBilinenLogRef`'e alınır; birleştirme o hâli kullanır.
  const bilinenLogRef = useRef(new Set());
  const oncekiBilinenLogRef = useRef(new Set());
  useEffect(() => {
    if (!window.appServer) { setServerMode("none"); return; }
    window.appServer.getConfig().then(cfg => {
      if (cfg?.username) { setAuditUsername(cfg.username); setSavedUsername(cfg.username); }
      if (!cfg?.serverUrl) { setServerMode("none"); return; }
      setSavedServerUrl(cfg.serverUrl);
      const active = cfg.isActive ? "active" : "login";
      setServerMode(active);
      if (cfg.isActive) setServerPermissions({ role: cfg.role, permissions: cfg.permissions ?? null });
      // Spec 0145 B-R1/2, B-R1/3, B-R2/2 (AC-27, AC-28): ilk çizim açılıştaki jeton tazelemesinin sonucuna bağlı (yeni ağ turu yok:
      // tazeleme zaten açılışta atılıyordu). En çok IZIN_BEKLEME_MS beklenir; süre dolarsa ya da hata dönerse yerel ayardaki izinle
      // çizilir ve geç gelen cevap izni yine yerleştirir (B-R2/4). Bekleme ham izni bekler, salt okunur modu değil (B-R4/2).
      if (cfg.isActive && window.appServer.refreshToken) {
        setIzinYerlesti(false);
        let bitti = false;
        const yerles = () => { if (!bitti) { bitti = true; setIzinYerlesti(true); } };
        const sure = setTimeout(yerles, IZIN_BEKLEME_MS);
        Promise.resolve().then(() => window.appServer.refreshToken()).then(r => {
          if (r && r.ok) setServerPermissions(p => (p?.role === r.role && p?.permissions === (r.permissions ?? null)) ? p : { role: r.role, permissions: r.permissions ?? null });
          clearTimeout(sure); yerles();
        }).catch(() => { clearTimeout(sure); yerles(); });
      }
      // Son çalışan adres LAN ise rozeti baştan "Yerel Ağ" göster (checkLan bitene kadar "Tailscale"
      // flaşı olmasın). checkLan birazdan doğrular/günceller.
      if (cfg.isActive && cfg.lastGoodUrl && !isTailscaleServerUrl(cfg.lastGoodUrl)) setSameLan(true);
    }).catch(() => setServerMode("none"));
  }, []);

  // ── Yerel değişiklikleri sunucu verisinin üzerine birleştirir (çakışma/yeniden yükleme sonrası) ──
  // serverData: az önce sunucudan yüklenen blob. Karar mantığı saf ve test edilebilir
  // (src/lib/merge.js buildMergePlan); burada yalnızca plan state'e uygulanır.
  const mergeLocalIntoReloaded = (myData, serverData) => {
    const plan = buildMergePlan(myData, serverData, { bilinenLogIdleri: oncekiBilinenLogRef.current, taban: oncekiTabanRef.current });
    if (!plan) return;
    const { adds, maps, stockDeductIds, serialConflicts } = plan;
    for (const sc of serialConflicts) {
      showToast(`Seri no çakışması: ${sc.serialNo} başka bir müşteriye atandı. "${sc.name}" kaydı seri no bekliyor olarak eklendi.`, "warn");
    }
    const remapRef = (map, val) => (map.has(val) ? map.get(val) : val);

    // Uygula — 750ms bekleme sırasında oluşmuş yerel eklerle çarpışmamak için prev'e karşı
    // ID kontrolü korunur
    const apply = (setter, key) => {
      if (!adds[key].length) return;
      setter(prev => {
        const onceki = Array.isArray(prev) ? prev : []; // hesapHareketleri eski sunucuda null kalır (0024 triyaj bulgu 2)
        // Spec 0077 R30 (S3): kimlik bölümün kimlik alanından (özel modelde ad).
        const ids = new Set(onceki.map(x => kimlikOf(key, x)));
        const toAdd = adds[key].filter(x => !ids.has(kimlikOf(key, x)));
        return toAdd.length ? [...onceki, ...toAdd] : prev;
      });
    };
    // Spec 0077 R15 (B-4), AC-56: deletedAt kararları adds'ten AYRI geçişle, var olan kayda yazılır (eklenmez).
    const silmeUygula = (setter, key) => {
      const m = plan.silmeler?.[key];
      if (!m?.size) return;
      setter(prev => (Array.isArray(prev) ? prev.map(x => (m.has(kimlikOf(key, x)) ? { ...x, deletedAt: m.get(kimlikOf(key, x)) } : x)) : prev));
    };
    apply(setCustomers, "customers");
    apply(setTeklifler, "teklifler");
    apply(setPartSales, "partSales");
    apply(setServices, "services");
    apply(setPayments, "payments");
    apply(setGorusmeler, "gorusmeler");
    apply(setDosyalar, "dosyalar");
    apply(setUretimFormlari, "uretimFormlari");
    apply(setFaturalar, "faturalar");
    apply(setCalisanlar, "calisanlar");
    apply(setOrtaklar, "ortaklar"); // spec 0168 Karar 44
    apply(setYedekParcaSatislar, "yedekParcaSatislar");
    apply(setGiderTurleri, "giderTurleri");
    apply(setTedarikciler, "tedarikciler");
    apply(setMalzemeler, "malzemeler"); // spec 0132 C5 (AC-59)
    apply(setVergiDonemleri, "vergiDonemleri"); // spec 0167 C7
    apply(setGelirTurleri, "gelirTurleri"); // spec 0170 Karar 36
    apply(setDigerGelirler, "digerGelirler"); // spec 0170 C3
    apply(setIadeler, "iadeler"); // spec 0171 C6
    apply(setGiderTanimlari, "giderTanimlari");
    apply(setGiderler, "giderler");
    apply(setUretimPartileri, "uretimPartileri");
    apply(setKasaHesaplari, "kasaHesaplari");
    apply(setHesapHareketleri, "hesapHareketleri");
    apply(setCekler, "cekler");
    apply(setKasaKapsamDisi, "kasaKapsamDisi");
    // Spec 0077 R30: bugüne kadar birleşmeyen yedi bölüm (standardModels bilinçli olarak yok, X7).
    apply(setDealers, "dealers");
    apply(setNotes, "notes");
    apply(setStock, "stock");
    apply(setParts, "parts");
    apply(setKalipDefs, "kalipDefs");
    apply(setPartTypeDefs, "partTypeDefs");
    apply(setCustomModels, "customModels");
    // Spec 0077 R14, R16, R17: silme ve çöpten geri alma bu PC'nin kararıysa korunur (kaskad çocukları kayıt bazında).
    silmeUygula(setCustomers, "customers");
    silmeUygula(setTeklifler, "teklifler");
    silmeUygula(setPartSales, "partSales");
    silmeUygula(setServices, "services");
    silmeUygula(setPayments, "payments");
    silmeUygula(setGorusmeler, "gorusmeler");
    silmeUygula(setDosyalar, "dosyalar");
    silmeUygula(setUretimFormlari, "uretimFormlari");
    silmeUygula(setFaturalar, "faturalar");
    silmeUygula(setCalisanlar, "calisanlar");
    silmeUygula(setOrtaklar, "ortaklar"); // spec 0168 (ortak çöpe girmez; satır zincirin bütünlüğü için)
    silmeUygula(setYedekParcaSatislar, "yedekParcaSatislar");
    silmeUygula(setTedarikciler, "tedarikciler");
    silmeUygula(setMalzemeler, "malzemeler");
    silmeUygula(setVergiDonemleri, "vergiDonemleri");
    silmeUygula(setGelirTurleri, "gelirTurleri"); // spec 0170 (tür çöpe girmez; satır zincirin bütünlüğü için)
    silmeUygula(setDigerGelirler, "digerGelirler");
    silmeUygula(setIadeler, "iadeler"); // spec 0171
    silmeUygula(setGiderler, "giderler");
    silmeUygula(setUretimPartileri, "uretimPartileri");
    silmeUygula(setDealers, "dealers");
    silmeUygula(setNotes, "notes");
    silmeUygula(setStock, "stock");
    silmeUygula(setParts, "parts");
    silmeUygula(setKalipDefs, "kalipDefs");
    silmeUygula(setPartTypeDefs, "partTypeDefs");
    silmeUygula(setCustomModels, "customModels");
    // Spec 0078 R30 (S2): çöp kutusuna giren altı kasa/gider bölümü (hesapHareketleri null başlangıcı silmeUygula'da korunur).
    silmeUygula(setHesapHareketleri, "hesapHareketleri");
    silmeUygula(setCekler, "cekler");
    silmeUygula(setGiderTanimlari, "giderTanimlari");
    silmeUygula(setGiderTurleri, "giderTurleri");
    silmeUygula(setKasaHesaplari, "kasaHesaplari");
    // Spec 0077 R32 (S9): hiç hareketi olmayan, yeniden kimliklendirilmiş parçanın stok satırı.
    if (plan.parcaStoklari?.length) setPartStock(prev => [...prev, ...plan.parcaStoklari.filter(x => !prev.some(p => String(p.partId) === String(x.partId)))]);
    // Spec 0077 R33 (S8): firma bilgisi yalnız bu PC'de değiştiyse.
    if (plan.firma) setFactory(plan.firma);
    // Spec 0065 R1–R3, R20: stok hareketleri eklenir; adet, YENİDEN YÜKLENMİŞ (sunucu) adede yalnız gerçekten eklenen
    // hareketlerin etkisi uygulanarak bulunur (yerel mutlak adet geri yazılmaz; 0 tabanlı).
    if (adds.partStockLog.length) {
      setPartStockLog(prev => {
        const onceki = Array.isArray(prev) ? prev : [];
        const ids = new Set(onceki.map(x => x.id));
        const eklenen = adds.partStockLog.filter(x => !ids.has(x.id));
        if (!eklenen.length) return prev;
        // Normalde planın etkisi aynen kullanılır; 750 ms beklemede aynı kimlikli satır yerelde zaten belirmişse (prev'de)
        // o satır eklenmez ve etki yalnız gerçekten eklenenlerden, aynı fonksiyonla yeniden hesaplanır (çift etki olmasın).
        const etki = eklenen.length === adds.partStockLog.length ? plan.stokEtkisi : stokEtkisi(eklenen);
        setPartStock(ps => stokuUygula(ps, etki));
        return [...onceki, ...eklenen];
      });
    }

    // Birleştirilen müşterilerin kaynak stok satırları düşülür — yoksa sunucudan gelen
    // stok listesi, az önce satılan makinayı tekrar "satılabilir" olarak diriltir
    if (stockDeductIds.size) setStock(prev => prev.filter(s => !stockDeductIds.has(s.id)));

    // Müşterilerde güncellenen kalıp girdileri (mevcut müşteriye yeni kalıp eklendi)
    setCustomers(prev => prev.map(c => {
      const mc = (myData.customers || []).find(x => x.id === c.id);
      if (!mc) return c;
      const eIds = new Set((c.kaliplar || []).map(k => k.partSaleId).filter(Boolean));
      const nks = (mc.kaliplar || [])
        .filter(k => k.partSaleId && !eIds.has(remapRef(maps.partSales, k.partSaleId)))
        .map(k => maps.partSales.has(k.partSaleId) ? { ...k, partSaleId: maps.partSales.get(k.partSaleId) } : k);
      if (!nks.length) return c;
      return { ...c, kaliplar: [...(c.kaliplar || []), ...nks], kalipSayisi: (c.kaliplar || []).length + nks.length };
    }));
    // satisTamam tek yönlüdür: yereldeki true işaretini sunucu verisi ezmesin. Silme işareti spec 0077 R14'ten beri genel
    // taban kuralıyla (silmeUygula) korunur; buradaki tabansız "yerel silme kazanır" dalı başka PC'nin çöpten geri aldığı
    // teklifi yeniden siliyordu.
    setTeklifler(prev => prev.map(t => {
      const mine = (myData.teklifler || []).find(x => x.id === t.id);
      if (!mine) return t;
      let out = t;
      if (mine.satisTamam && !out.satisTamam) out = { ...out, satisTamam: true };
      // Spec 0006 R10: üretilmiş alt kalem listesi yalnız büyür → iki tarafın birleşimi (AC-35).
      const birlesim = uretilenKalemBirlesimi(out.uretilenKalemler, mine.uretilenKalemler);
      if (birlesim !== out.uretilenKalemler) out = { ...out, uretilenKalemler: birlesim };
      return out;
    }));
    // appSettings singleton'ını da yerel değerle koru (MERGE_KEYS eklerinin korunması gibi):
    // yeniden-yükleme, bu PC'de yapılıp henüz sunucuya round-trip etmemiş ayar değişikliğini
    // (Analiz "göster" checkbox'ı = analizGizliModeller, musteriSutunlari, servisAlarm vb.)
    // sunucudaki eski değerle geri alıyordu (LAN/çok-PC'de "kapat-aç'ta seçim geri geliyor").
    if (myData?.appSettings) setAppSettings(prev => mergeAppSettings(prev, myData.appSettings));
  };

  // ── Sunucu olayları: çakışma / oturum sona erme / versiyon güncelleme ──
  useEffect(() => {
    if (!window.appServer) return;
    const u1 = window.appServer.onVersionUpdate(v => { dataVersionRef.current = v; });
    const u2 = window.appServer.onConflict(async () => {
      bildir(CAKISMA_MESAJI, SEBEP.CAKISMA); // spec 0077 R2 (Ö-19): çakışmanın TEK mesajı burada, sonucu söyler
      clearTimeout(saveTimer.current);
      const myData = lastAttemptedSaveRef.current;
      lastAttemptedSaveRef.current = null;
      const loadedBlob = await loadFromStorageRef.current?.();
      // Suppress 700ms bittikten sonra merge yap ki save effect tetiklensin
      if (myData) setTimeout(() => mergeLocalIntoReloaded(myData, loadedBlob), 750);
    });
    const u3 = window.appServer.onSessionExpired(() => {
      showToast("Oturum süresi doldu. Lütfen tekrar giriş yapın.", "err");
      setServerMode("login");
    });
    const u4 = window.appServer.onError(_msg => {
      if (serverOnlineRef.current) { serverOnlineRef.current = false; setServerOnline(false); }
    });
    const u5 = window.appServer.onDataChanged?.(async () => {
      if (!yenilemeSerbestMi()) return; // spec 0077 R9 (S7): kendi kaydımız beklerken / yoldayken yenileme yok
      clearTimeout(saveTimer.current);
      const myPending = pendingSave.current;
      pendingSave.current = null;
      const loadedBlob = await loadFromStorageRef.current?.();
      if (myPending) setTimeout(() => mergeLocalIntoReloaded(myPending, loadedBlob), 750);
    });
    return () => { u1?.(); u2?.(); u3?.(); u4?.(); u5?.(); };
  }, []);

  // ── Faaliyet Haritası ayrı penceresi: açık/kapalı durumunu izle ──
  useEffect(() => {
    if (!window.appHarita) return;
    const a = window.appHarita.onAcildi(() => setHaritaAcik(true));
    const k = window.appHarita.onKapandi(() => setHaritaAcik(false));
    return () => { a?.(); k?.(); };
  }, []);

  // ── Servis ve Kargo Panosu ayrı penceresi: açık/kapalı durumunu izle ──
  useEffect(() => {
    if (!window.appServisPano) return;
    const a = window.appServisPano.onAcildi(() => setServisPanoAcik(true));
    const k = window.appServisPano.onKapandi(() => setServisPanoAcik(false));
    return () => { a?.(); k?.(); };
  }, []);

  // ── Haritada firmaya tıklanınca o müşterinin detay kartını aç (Müşteriler sekmesi) ──
  // Hem ana penceredeki Harita sekmesinden hem ayrı harita penceresinden (IPC) tetiklenir.
  const haritadanMusteriAc = useCallback((id) => {
    if (id == null) return;
    setCustReturnTab("harita");   // detay kapanınca haritaya dön
    setCustFilter("all");
    setCustDetailId(id);
    setTab("customers");
  }, []);

  // Harita drill durumunu hatırla (Harita sekme değişince unmount olur; geri dönünce geri yüklenir)
  const haritaDurumChange = useCallback((ulke, il) => { setHaritaUlke(ulke); setHaritaIl(il); }, []);

  // Ayrı harita penceresinden gelen firma seçimi (ana süreç bu pencereyi öne getirir)
  useEffect(() => {
    if (!window.appHarita?.onFirmaSec) return undefined;
    return window.appHarita.onFirmaSec((id) => haritadanMusteriAc(id));
  }, [haritadanMusteriAc]);

  // ── Sunucu PC polling: istemci kaydetmelerini 5 saniyede yakala ──────────
  useEffect(() => {
    if (!window.appServer || !window.crmStorage?.getVersion) return;
    let isSvr = false;
    window.appServer.getConfig().then(cfg => { isSvr = !!cfg?.isServer; }).catch(() => {});
    const id = setInterval(async () => {
      if (!isSvr || suppressSaveRef.current) return;
      try {
        const v = await window.crmStorage.getVersion();
        // Spec 0077 R8, R9, R13: veri yenileme tek kapıdan; atlanan turda pendingSave ve saveTimer'a dokunulmaz.
        if (typeof v === "number" && v !== dataVersionRef.current && yenilemeSerbestMi()) {
          clearTimeout(saveTimer.current);
          const myPending = pendingSave.current;
          pendingSave.current = null;
          const loadedBlob = await loadFromStorageRef.current?.();
          if (myPending) setTimeout(() => mergeLocalIntoReloaded(myPending, loadedBlob), 750);
        }
      } catch (err) { console.warn("Sunucu PC versiyon kontrolü başarısız:", err?.message); }
    }, 5000);
    return () => clearInterval(id);
  }, []);

  // ── Token otomatik yenileme ──
  // Jeton 30 gün geçerli (server.cjs). Açılışta HEMEN bir kez yenilenir: böylece uygulama her
  // açıldığında 30 günlük pencere baştan kayar ve PC uzun süre (gece/hafta sonu) kapalı kalıp
  // açıldığında şifre tekrar sorulmaz. Ayrıca uygulama günlerce açık kalırsa jeton dolmasın diye
  // günde bir yenilenir. (Jeton hâlâ geçerliyken /auth/me sessizce tazeler; süresi tümüyle dolduysa
  // 401 → sessionExpired zaten devreye girer.)
  useEffect(() => {
    if (serverMode !== "active" || !window.appServer?.refreshToken) return;
    // Spec 0145 B-R1/3: açılıştaki ilk tazeleme sunucu ayarı okunurken (izin beklemesiyle) atılır; burada yalnız günlük aralık.
    const id = setInterval(() => window.appServer.refreshToken(), 24 * 60 * 60 * 1000);
    return () => clearInterval(id);
  }, [serverMode]);

  // ── İstemci PC polling: veri sync + izin güncelleme + devre dışı bırakma + offline/online ──
  useEffect(() => {
    if (serverMode !== "active" || !window.appServer?.apiRequest) return;
    // Spec 0145 B-R1/4, B-R1/5 (AC-32): ilk tur beklemeden bir kez çalışır; ilk yükleme veri sürümünü yerleştirmeden veri yüklemez.
    const tur = async (ilk) => {
      try {
        const result = await window.appServer.apiRequest({ method: "GET", path: "/api/version" });
        // 401 → kullanıcı pasif yapıldı veya token süresi doldu → giriş ekranına gönder
        if (result?.status === 401 || result?.error === "Oturum gerekli") {
          setServerMode("login");
          return;
        }
        if (!result?.ok) {
          // Spec 0145 B-R1/5: ilk tur çevrimdışı işaretlemez (ilk yükleme ve sonraki turlar bunu zaten yapar); yalnız izni hızlandırır.
          if (!ilk && serverOnlineRef.current) { serverOnlineRef.current = false; setServerOnline(false); }
          return;
        }
        // Sunucu tekrar erişilebilir — yeniden bağlan
        if (!serverOnlineRef.current) {
          serverOnlineRef.current = true;
          setServerOnline(true);
          if (failedSaveRef.current) {
            // Spec 0077 R6 (B-2), AC-52: yeniden deneme beklenir ve sonucu okunur (zincirden, gönderim anı sürümüyle);
            // başarısızlıkta gövde geri konur ve "kaydedildi" denmez.
            const retry = failedSaveRef.current;
            failedSaveRef.current = null;
            lastAttemptedSaveRef.current = retry;
            const sonuc = await kaydetSirali(retry);
            if (sonuc.ok) { lastAttemptedSaveRef.current = null; tabanRef.current = birlesmeTabaniKur(retry); bildir(YENIDEN_BAGLANDI_KAYDEDILDI_MESAJI, "yeniden_baglandi"); }
            else {
              if (govdeSaklanirMi(sonuc.sebep)) failedSaveRef.current = sonuc.veri;
              bildir(kayitMesaji(sonuc.sebep), sonuc.sebep);
            }
          } else {
            bildir(YENIDEN_BAGLANDI_MESAJI, "yeniden_baglandi");
          }
        }
        // İzinler veya rol değiştiyse güncelle (sekme kısıtları anında yansısın)
        const { role: newRole, permissions: newPerms, dataVersion: sv } = result.data || {};
        if (newRole !== undefined) {
          setServerPermissions(p => (p?.role !== newRole || p?.permissions !== newPerms) ? { role: newRole, permissions: newPerms ?? null } : p);
        }
        // Veri versiyonu değiştiyse state'i yenile. Spec 0077 R8, R10, R13: tek kapı (bekleyen / yoldaki kayıt, bastırma
        // penceresi); atlanan turda izin, rol ve çevrimiçi denetimi yukarıda yapılmış olur, pendingSave'e dokunulmaz.
        if (typeof sv === "number" && (!ilk || dataVersionRef.current != null) && sv !== dataVersionRef.current && yenilemeSerbestMi()) {
          clearTimeout(saveTimer.current);
          const myPending = pendingSave.current;
          pendingSave.current = null;
          const loadedBlob = await loadFromStorageRef.current?.();
          if (myPending) setTimeout(() => mergeLocalIntoReloaded(myPending, loadedBlob), 750);
        }
      } catch {
        // Network error — sunucu erişilemiyor
        if (!ilk && serverOnlineRef.current) { serverOnlineRef.current = false; setServerOnline(false); }
      }
    };
    tur(true);
    const id = setInterval(() => tur(false), 10000);
    return () => clearInterval(id);
  }, [serverMode]);

  // ── LAN yoklaması: Tailscale adresiyle bağlıyken aynı ağda mıyız? ──
  // Sunucunun LAN adresine doğrudan ulaşabiliyorsak "Yerel Ağ" göster. Sadece Tailscale
  // adresiyle bağlıyken anlamlı (LAN adresiyle bağlıysak zaten yereliz).
  useEffect(() => {
    if (serverMode !== "active" || !serverViaTailscale || !window.appServer?.checkLan) { setSameLan(false); return; }
    let alive = true;
    const check = async () => { try { const r = await window.appServer.checkLan(); if (alive) setSameLan(!!r?.onLan); } catch { /* yoksay */ } };
    check();
    const id = setInterval(check, 60000);
    return () => { alive = false; clearInterval(id); };
  }, [serverMode, serverViaTailscale, serverOnline]);

  // ── Global bildirim (toast) ──
  const [toast, setToast] = useState(null); // { type: "ok"|"err", text }
  const showToast = (text, type = "ok") => {
    setToast({ type, text });
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => setToast(null), 3000);
  };

  // ── Tray "Çıkış Yap": native pencere yerine uygulamanın kendi onay penceresi ──
  const [confirmQuit, setConfirmQuit] = useState(false);
  useEffect(() => window.appControl?.onConfirmQuit?.(() => setConfirmQuit(true)), []);
  // Kısayola tekrar tıklanınca (zaten çalışıyor): native pencere yerine uygulama bildirimi
  useEffect(() => window.appControl?.onAlreadyRunning?.(() => showToast("Altunmak CRM zaten çalışıyor.")), []);

  // ── Evrak → CRM kaydı (spec 0006, plan E1–E16) ─────────────────────────────
  // Karar saf planda (lib/evrakUretim); burada yalnız mevcut ortak yollarla yazılır (C3, C4). Tek giriş:
  // Evrak ekranı ve Anasayfa teklif takip kartı aynı evrakKaydet'i çağırır; özet App'ten gösterilir (R16).
  const [evrakOzet, setEvrakOzet] = useState(null);
  const evrakBekleyenRef = useRef(null); // makina formu açıkken: { teklifId, makinaKalemId, kalipKalemIdleri, ozet, musteriBekleniyor }
  const evrakIzin = (id) => (id === "yedek_parca_add" ? makeCanDo(effectivePermissions, "stockActions")(id) : makeCanDo(effectivePermissions, "customerActions")(id));
  const evrakBaglam = (ek = {}) => ({
    parts: liveParts, customers: liveCustomers, dealers: liveDealers, factoryName: factory?.name || "Altuntaş Makina",
    canDo: evrakIzin, musterilerSekmesi: visibleTabs.some(v => v.id === "customers"), ...ek,
  });
  // AC-30: state güncellemesi gelmeden aynı belgeye art arda basılırsa ikinci tur aynı kalemleri görmesin.
  const evrakYerelUretilenRef = useRef(new Map());
  const uretilenEkle = (teklifId, ids) => {
    if (!ids.length) return;
    evrakYerelUretilenRef.current.set(teklifId, uretilenKalemBirlesimi(evrakYerelUretilenRef.current.get(teklifId), ids));
    setTeklifler(p => p.map(x => (x.id === teklifId ? { ...x, uretilenKalemler: uretilenKalemBirlesimi(x.uretilenKalemler, ids) || [] } : x)));
  };
  // Makina dışı adımlar ortak yollarla (lib/evrakUygula): ya hep ya hiç doğrulama orada.
  const evrakAdimlariYaz = (t, plan, musteriId) => {
    bumpId(customers, partSales, yedekParcaSatislar);
    return evrakAdimlariniYaz(t, plan, musteriId, {
      setYedekParcaSatislar, setPartStock, setPartStockLog, partStock, setPartSales, setCustomers,
      ayar: appSettings?.krediKartiKomisyonlari, kdvRates: appSettings.kdvRates, bugun: today(),
    });
  };
  const ozetKur = (t, plan, uretilen, ek = {}) => ({
    teklifNo: t.no, uretilen, atlananlar: plan.atlananlar, eksikIzinler: plan.eksikIzinler || [],
    silinmisUretilenler: plan.silinmisUretilenler || [], yuvarlamaFarki: plan.yuvarlamaFarki || 0, bilgi: [], ...ek,
  });
  const evrakKaydet = (t0) => {
    evrakBekleyenRef.current = null;
    const t = { ...t0, uretilenKalemler: uretilenKalemBirlesimi(t0.uretilenKalemler, evrakYerelUretilenRef.current.get(t0.id)) };
    const plan = teklifUretimPlani(t, evrakBaglam());
    // Bulgu 1: bağlı makina kaydıyla kanıtlanan (listeye yazılamamış) kalemleri kalıcı yaz; yeniden üretilmez.
    if (plan.kanitlaUretilen.length) uretilenEkle(t.id, plan.kanitlaUretilen);
    if (plan.bos) { setEvrakOzet(ozetKur(t, plan, [], { bilgi: ["Belgede kaydedilecek satır bulunmuyor."] })); return; }
    if (plan.eskiKaydedildi) { setEvrakOzet(ozetKur(t, plan, [], { bilgi: ["Bu belge daha önce CRM'e kaydedilmiş."] })); return; }
    if (plan.eksikIzinler.length) { setEvrakOzet(ozetKur(t, plan, [], { bilgi: ["Eksik izin olduğu için hiçbir kayıt üretilmedi, stok değişmedi."] })); return; }
    if (!plan.uretilecekVar) { setEvrakOzet(ozetKur(t, plan, [], { bilgi: ["Üretilecek kayıt yok."] })); return; }
    let satirlar = [];
    if (!plan.musteriBekleniyor) {
      const r = evrakAdimlariYaz(t, plan);
      if (r.hata) { setEvrakOzet(ozetKur(t, plan, [], { bilgi: [`Hiçbir kayıt üretilmedi: ${r.hata}`] })); return; }
      uretilenEkle(t.id, r.ids);
      satirlar = r.satirlar;
    }
    logAction({ serverPermissions: effectivePermissions, action: "crm_kaydedildi", entity: "teklif", entityId: t.id, entityName: t.no || t.firma, detail: { kayit: satirlar.length } });
    if (!plan.makina) { setEvrakOzet(ozetKur(t, plan, satirlar)); return; }
    // Makina: müşteri formu her zaman açılır (R2, E11); form kaydedilince handleCustomerLinked devam ettirir.
    const m = plan.makina;
    evrakBekleyenRef.current = { teklifId: t.id, makinaKalemId: m.kalemId, kalipKalemIdleri: m.kaliplar.map(k => k.kalemId), musteriBekleniyor: plan.musteriBekleniyor,
      ozet: ozetKur(t, plan, satirlar, { bilgi: m.kalanMakina ? [`Belgede ${m.kalanMakina} makina daha var: sıradaki için belgeyi tekrar kaydedin.`] : [] }), makinaAd: m.model, kalipAdlari: m.kaliplar.map(k => k.ad) };
    const ortakPrefill = {
      model: m.model, kaliplar: m.kaliplar.map(k => ({ ad: k.ad, olcu: "" })), fabrikaSatisBedeli: m.bedel > 0 ? String(m.bedel) : "",
      currency: plan.currency, faturali: plan.faturaTipi, fromTeklifId: t.id, satisYapan: m.satisYapan,
    };
    setCustNewPrefill(m.hedef.tip === "mevcut" ? { _addForFirmId: m.hedef.musteriId, ...ortakPrefill } : {
      name: t.firma || "", yetkili1Ad: t.yetkili || "", yetkili1Tel: t.tel || "", adres: t.adres || "", email: t.email || "",
      country: t.country || "", city: t.city || "", ...ortakPrefill,
    });
    setCustReturnTab(tab === "dashboard" ? "dashboard" : "evrak");
    setCustFilter("all");
    setCustDetailId(null);
    setTab("customers");
  };

  const handleDismissTeklif = (t) => {
    setTeklifler(p => p.map(x => x.id === t.id ? { ...x, satisTamam: true } : x));
  };

  // Makina formu kaydedildi (Customers.doAdd → onCustomerLinked): makina ve "makinayla" kalıplar üretildi sayılır;
  // müşteri henüz yokken bekletilen adımlar yeni müşteriye bağlanarak üretilir (R9, AC-10), sonra özet.
  const handleCustomerLinked = (customerId, teklifId) => {
    setCustNewPrefill(null);
    const b = evrakBekleyenRef.current;
    evrakBekleyenRef.current = null;
    const t = teklifler.find(x => x.id === teklifId);
    setTeklifler(p => p.map(x => (x.id === teklifId && x.aliciTipi !== "bayi" && !x.customerId ? { ...x, customerId } : x)));
    if (!t) return;
    if (!b || b.teklifId !== teklifId) {
      // Bulgu 1: bekleyen iş bellekte yok (uygulama form açıkken kapandı, taslak geri yüklenip kaydedildi). Yeni
      // makina kaydı henüz state'te değil; plandaki ilk bekleyen makina ve onunla forma giren kalıplar üretildi sayılır.
      uretilenEkle(teklifId, bekleyenIsYokkenMakinaKalemleri(t, evrakBaglam()));
      return;
    }
    const ids = [b.makinaKalemId, ...new Set(b.kalipKalemIdleri)];
    const uretilen = [...b.ozet.uretilen, { tur: "Makina kaydı", ad: b.makinaAd, not: "müşteri formundan" },
      ...b.kalipAdlari.map(ad => ({ tur: "Makinayla verilen kalıp", ad, not: "makinanın kalıp listesine" }))];
    let ozet = { ...b.ozet, uretilen };
    if (b.musteriBekleniyor) {
      const tGuncel = { ...t, customerId: t.aliciTipi !== "bayi" ? (t.customerId || customerId) : t.customerId, uretilenKalemler: uretilenKalemBirlesimi(t.uretilenKalemler, ids) };
      const plan = teklifUretimPlani(tGuncel, evrakBaglam({ musteriId: customerId }));
      const r = evrakAdimlariYaz(tGuncel, { ...plan, makina: null }, customerId);
      if (r.hata) ozet = { ...ozet, bilgi: [...ozet.bilgi, `Kalan kalemler üretilmedi: ${r.hata}`] };
      else { ids.push(...r.ids); ozet = { ...ozet, uretilen: [...ozet.uretilen, ...r.satirlar], atlananlar: plan.atlananlar }; }
    }
    uretilenEkle(teklifId, ids);
    setEvrakOzet(ozet);
  };

  // Sürümü kurulu uygulamadan oku (package.json'daki version otomatik yansır)
  useEffect(() => {
    if (window.appUpdater?.version) {
      window.appUpdater.version().then(v => { if (v) setAppVersion(v); }).catch(() => {});
    }
  }, []);

  // ── Uygulama güncellemesi: durum App seviyesinde TEK noktadan yönetilir ──
  // Güncelleme olayları (updater:available vb.) burada dinlenir; böylece hangi sekmede
  // olursak olalım (Ayarlar açık olmasa bile) yeni sürüm yakalanır ve tüm ekranda görünen
  // üst şerit gösterilir. Ayarlar paneli (SettingsApp) aynı state'i prop olarak alır — böylece
  // preload'ın removeAllListeners deseninin yol açtığı "tek dinleyici" çakışması da biter.
  // state: idle | checking | uptodate | available | downloading | downloaded | error | devmode
  const [appUpd, setAppUpd] = useState({ state: "idle", latest: null, progress: 0, error: null });
  const [updDismissed, setUpdDismissed] = useState(null); // "Daha Sonra" ile kapatılan sürüm

  useEffect(() => {
    if (!window.appUpdater) return;
    const offA = window.appUpdater.onAvailable((v) => setAppUpd(p => ({ ...p, state: "available", latest: v })));
    const offP = window.appUpdater.onProgress((pct) => setAppUpd(p => ({ ...p, state: "downloading", progress: pct })));
    const offD = window.appUpdater.onDownloaded(() => setAppUpd(p => ({ ...p, state: "downloaded" })));
    const offE = window.appUpdater.onError((m) => setAppUpd(p => ({ ...p, state: "error", error: guncellemeHataMetni(m) })));
    return () => { offA?.(); offP?.(); offD?.(); offE?.(); };
  }, []);

  // Açılışta + 6 saatte bir sessiz denetim. main.cjs zaten açılışta bir kez denetliyor, ama
  // sunucu PC günlerce/haftalarca açık kalabildiği için periyodik denetim şart — yoksa o oturumda
  // yayınlanan yeni sürüm hiç fark edilmezdi. Sonuç doğrudan burada state'e yazılır (bu yol
  // main.cjs'in manuel emit'ine bağlı değil).
  useEffect(() => {
    if (!window.appUpdater?.check) return;
    const tick = async () => {
      try {
        const res = await window.appUpdater.check();
        if (res?.latest && surumDahaYeni(res.latest, appVersion)) setAppUpd(p => ({ ...p, state: "available", latest: res.latest }));
      } catch { /* ağ hatası — yoksay, bir sonraki denetimde tekrar dener */ }
    };
    const t0 = setTimeout(tick, 8000); // açılış yoğunluğu geçsin
    const id = setInterval(tick, 6 * 60 * 60 * 1000);
    return () => { clearTimeout(t0); clearInterval(id); };
  }, [appVersion]);

  // İndirme tamamlanınca otomatik kur + yeniden başlat (veriler korunur)
  useEffect(() => {
    if (appUpd.state === "downloaded" && window.appUpdater) {
      const t = setTimeout(() => window.appUpdater.install(), 1500);
      return () => clearTimeout(t);
    }
  }, [appUpd.state]);

  const checkAppUpdate = async () => {
    if (!window.appUpdater) { setAppUpd({ state: "devmode", latest: null, progress: 0, error: null }); return; }
    setAppUpd({ state: "checking", latest: null, progress: 0, error: null });
    const res = await window.appUpdater.check();
    if (res?.error === "dev-mode") setAppUpd(p => ({ ...p, state: "devmode" }));
    else if (res?.error) setAppUpd(p => ({ ...p, state: "error", error: guncellemeHataMetni(res.error) }));
    else if (res?.latest && surumDahaYeni(res.latest, appVersion)) setAppUpd(p => ({ ...p, state: "available", latest: res.latest }));
    else setAppUpd(p => ({ ...p, state: "uptodate" }));
  };

  const startAppUpdate = async () => {
    if (!window.appUpdater) return;
    setAppUpd(p => ({ ...p, state: "downloading", progress: 0 }));
    await window.appUpdater.download();
  };

  // Üst şerit görünürlüğü saf yardımcıda (test edilebilir): daha yeni sürüm + kapatılmamış,
  // ya da indirme/indirildi süreci.
  const updBannerGorunur = guncellemeSeridiGorunur({
    hasUpdater: !!window.appUpdater, state: appUpd.state, latest: appUpd.latest, current: appVersion, dismissed: updDismissed,
  });
  const [customers, setCustomers] = useState(INIT_CUSTOMERS);
  const [dealers,   setDealers]   = useState(INIT_DEALERS);
  const [standardModels, setStandardModels] = useState(ALTUNMAK_MODELS); // düzenlenebilir standart modeller
  const [customModels, setCustomModels] = useState([]); // Ayarlar'dan eklenen modeller (nesne listesi)
  const liveCustomModels = useMemo(() => withoutDeleted(customModels), [customModels]);
  const allModels = [...standardModels, ...liveCustomModels];
  const [factory, setFactory] = useState({ name: "Altuntaş Makina", evrakFirmaAdi: "", contact: "", phone: "", email: "", adres: "", country: "Türkiye", city: "", note: "Ana üretici" });

  // ── Ülke & şehir verisi: tek noktadan çekilir, tüm formlara dağıtılır ──
  const [geoData, setGeoData] = useState(null);
  const [loadingGeo, setLoadingGeo] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setLoadingGeo(true);
    fetch("https://countriesnow.space/api/v0.1/countries")
      .then(r => r.json())
      .then(res => {
        if (cancelled) return;
        const map = {};
        (res?.data || []).forEach(item => {
          const name = item.country === "Turkey" ? "Türkiye" : item.country;
          map[name] = (item.cities || []).sort();
        });
        if (Object.keys(map).length > 0) setGeoData(map);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoadingGeo(false); });
    return () => { cancelled = true; };
  }, []);

  // ── Döviz kurları (ücretsiz API) — tek noktadan çekilir, Dashboard ve Finans'a props ile dağıtılır ──
  const [rates, setRates] = useState(null); // { usd, eur } → 1 birim kaç TL
  const [ratesErr, setRatesErr] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const fetchRates = async () => {
      try {
        const r = await fetch("https://open.er-api.com/v6/latest/USD");
        const j = await r.json();
        if (cancelled) return;
        if (j && j.rates && j.rates.TRY) {
          const usdTry = j.rates.TRY;
          const eurTry = j.rates.EUR ? (j.rates.TRY / j.rates.EUR) : null;
          setRates({ usd: usdTry, eur: eurTry });
          setRatesErr(false);
        } else { setRatesErr(true); }
      } catch { if (!cancelled) setRatesErr(true); }
    };
    fetchRates();
    const t = setInterval(fetchRates, 60 * 60 * 1000); // 1 saatte bir güncelle
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  const [services,  setServices]  = useState(INIT_SERVICES);
  const [stock,     setStock]     = useState(INIT_STOCK);
  const [notes,     setNotes]     = useState([]); // serbest notlar [{id, content, updatedAt}]
  const [parts,        setParts]        = useState([]); // yedek parça tanım kataloğu [{id, ad, fiyatTRY, fiyatUSD, fiyatEUR, models:[]}]
  const [partSales,    setPartSales]    = useState([]); // Extra Kalıp + yedek parça satışları [{id, customerId|dealerId, tur:"Kalıp"|"YedekParca", ...}]
  const [yedekParcaSatislar, setYedekParcaSatislar] = useState([]); // Bayiye kargo yedek parça satışı [{id, dealerId, partId, miktar, birimFiyat, currency, tarih, odendi, kargo*, tahsisler:[{miktar, customerId, serialNo, makinaSerbest, tarih}]}]
  const [payments,     setPayments]     = useState([]); // Kapora/Ödeme geçmişi [{id, customerId, tarih, tutar, currency, not}]
  const [gorusmeler,   setGorusmeler]   = useState([]); // müşteri görüşme kayıtları [{id, customerId, tarih, tur, not, takipTarihi, tamamlandi, kullanici}]
  const [dosyalar,     setDosyalar]     = useState([]); // dosya arşivi künyeleri [{id, customerId, ad, dosyaAdi, boyut, tur, tarih, ekleyen, aciklama, deletedAt}]
  const [kalipDefs,    setKalipDefs]    = useState(INIT_KALIPLAR);
  const [partTypeDefs, setPartTypeDefs] = useState(INIT_PART_TYPES); // kullanıcı-tanımlı parça tipleri [{id, ad, renk, makinaSecici, stokDus, raporGoster, sistem, rol?}]
  // Gider kaydı (spec 0001): kalemler (soft-delete), tekrarlayan tanımlar, türler ve tedarikçiler (spec 0082 ile
  // standart gider bölümü kalktı).
  const [giderler,         setGiderler]         = useState([]);
  const [giderTanimlari,   setGiderTanimlari]   = useState([]);
  const [giderTurleri,     setGiderTurleri]     = useState([]);
  const [tedarikciler,     setTedarikciler]     = useState([]);
  const [malzemeler,       setMalzemeler]       = useState([]); // spec 0132: malzeme kataloğu
  const [vergiDonemleri,   setVergiDonemleri]   = useState([]); // spec 0167: Kâr ve Vergi dönemleri
  // Spec 0170: satışa bağlı olmayan gelirler (kayıt çöpe gider) ve gelir türleri ({id, ad, karZararSatiri?}; kalıcı silinir).
  const [digerGelirler,    setDigerGelirler]    = useState([]);
  const [gelirTurleri,     setGelirTurleri]     = useState([]);
  const [iadeler,          setIadeler]          = useState([]); // spec 0171: satıştan iade
  // Spec 0022: üretim partileri (maliyet dağıtımının tabanı; Giderler > Üretim Partileri).
  const [uretimPartileri, setUretimPartileri] = useState([]);
  // Spec 0024: kasa/banka/kart hesapları ve hesap hareketleri (ödeme, virman). Ödeme durumu hareketten türer.
  const [kasaHesaplari, setKasaHesaplari] = useState([]);
  // Spec 0040: çek portföyü. Çek kaydı tahsilata bağlıdır; durumun tek kaynağıdır (C10).
  const [cekler, setCekler] = useState([]);
  // Spec 0058: kasa iş listesinden kapsam dışı bırakılan hesapsız kayıtlar ({id, tur, kaynak, kayitId, zaman}).
  const [kasaKapsamDisi, setKasaKapsamDisi] = useState([]);
  // Triyaj bulgu 2: başlangıç null; yükleme bölümü getirmezse (0024 öncesi sunucu) null kalır. null iken ödeme durumu
  // kalemdeki eski işaretten okunur (odemeleriUygula dizi olmayanda eskiye döner), ödeme girişi kapalıdır ve bölüm
  // kayda eklenmez; yoksa güncellenmemiş sunucuya bağlanan istemci ödenmiş her kalemi ödenmemiş gösterirdi.
  const [hesapHareketleri, setHesapHareketleri] = useState(null);
  const hareketBolumuVar = Array.isArray(hesapHareketleri);
  const hareketYazici = hareketBolumuVar ? setHesapHareketleri : null;
  const hareketListesi = hareketBolumuVar ? hesapHareketleri : [];
  const [ortaklar,     setOrtaklar]     = useState([]); // spec 0168: ortaklar [{id, ad, payOrani?}]; çöpe girmez
  const [calisanlar,   setCalisanlar]   = useState([]); // firma çalışanları [{id, ad, deletedAt?}] — servis panosu teknisyen seçici
  const [teklifler,    setTeklifler]    = useState([]);
  const [faturalar,    setFaturalar]    = useState([]); // yurt dışı faturalar [{id, no, tarih, firma, ...}]
  const [partStock,       setPartStock]       = useState([]); // yedek parça stok seviyeleri [{id, partId, miktar, notlar, sonGuncelleme}]
  const [partStockLog,    setPartStockLog]    = useState([]); // stok hareket log'u [{id, partId, miktar, tip, referansId, tarih, notlar}]
  const [uretimFormlari,  setUretimFormlari]  = useState([]); // kalıp üretim formları

  // ── Çöp Kutusu: her dizinin deletedAt'i olmayan ("canlı") kopyası — özellik bileşenleri
  // (Dashboard, Customers, SimpleDealers, Stock, Finance, Notes) hep bunları görür, soft-delete
  // edilmiş kayıtlar bu bileşenlere hiç ulaşmaz. Ayarlar'daki Çöp Kutusu bölümü ise ham (raw)
  // dizilerin kendisini kullanır — bkz. render'daki Settings çağrısı.
  // Spec 0040 R6 (Q3): tahsilatlar çek durumuyla okuma anında zenginleşir (gelir ve bekleyen çek tek kaynaktan); çek kaydı
  // olan müşterilerde saklı kalanBorc da okuma anında yeniden hesaplanır (ciro müşteri kaydına yazmaz). Diğer müşteriler aynı.
  const paymentsCekli = useMemo(() => cekleriUygula(payments, cekler), [payments, cekler]);
  // Yinelenen çek uyarısı yalnız tahsilatı duran çekleri sayar (otomatik temizlikte tahsilatı silinmiş çek yanlış uyarı vermesin).
  const ceklerBagli = useMemo(() => bagliCekler(cekler, payments), [cekler, payments]);
  // Spec 0078 R6, R7, R37 (C1): dört kasa/gider bölümünün canlı dizisi BURADA bir kez türetilir; ekranlar ve App'in kendi
  // hesapları bunları okur, ham dizi yalnız yükleme, kayıt, birleştirme ve Ayarlar'dadır. Hareketlerde null kapısı
  // korunur: canlı türetme normalleştirilmiş hareketListesi'nin üstüne oturur, hareketBolumuVar ham diziyi okur;
  // odemeHareketleri bölümü göndermeyen sunucuda null kalır (odemeleriUygula ve Giderler saklı durumu okur).
  // giderTurleri ve cekler bilinçli olarak HAM kalır (R11, R12, C2): davranış ve çek çözümü çöptekileri de görür.
  const canliHareketler    = useMemo(() => withoutDeleted(hareketListesi), [hareketListesi]);
  const odemeHareketleri   = hareketBolumuVar ? canliHareketler : null;
  const canliGiderTanimlari = useMemo(() => withoutDeleted(giderTanimlari), [giderTanimlari]);
  const canliKasaHesaplari = useMemo(() => withoutDeleted(kasaHesaplari), [kasaHesaplari]);
  const canliCekler        = useMemo(() => withoutDeleted(ceklerBagli), [ceklerBagli]); // spec 0078 R36: rapor özeti, bakiye
  // Spec 0171 Karar 40: iade geri ödemesi yalnız Kasa yetkisi ve `iade_odemesi` ile (hareket bölümü yüklenmişse).
  const iadeKasa = useMemo(() => (kasaYetki && hareketYazici && makeCanDo(effectivePermissions, "giderActions")("iade_odemesi")
    ? { hesaplar: canliKasaHesaplari, setHareketler: hareketYazici } : null), [kasaYetki, hareketYazici, effectivePermissions, canliKasaHesaplari]);
  const customersGorunen = useMemo(() => {
    const canliOdemeler = withoutDeleted(paymentsCekli);
    const cekli = new Set(canliOdemeler.filter(p => p._cek).map(p => String(p.customerId)));
    // Spec 0171 R14, Karar 45: iadesi olan makinada kayıtlı kalanBorc iadeden öncesine aittir; borç okuma anında iadeyle.
    const canliIade = withoutDeleted(iadeler);
    const iadeli = iadeliMusteriIdleri(canliIade);
    if (!cekli.size && !iadeli.size) return customers;
    return customers.map(c => (cekli.has(String(c.id)) || iadeli.has(String(c.id))
      ? { ...c, kalanBorc: calcKalanBorc(c, canliOdemeler, appSettings.kdvRates, iadeli.has(String(c.id)) ? canliIade : null) } : c));
  }, [customers, paymentsCekli, iadeler, appSettings.kdvRates]);
  const liveIadeler = useMemo(() => withoutDeleted(iadeler), [iadeler]); // spec 0171
  const liveCustomers  = useMemo(() => withoutDeleted(customersGorunen),  [customersGorunen]);
  const liveDealers    = useMemo(() => withoutDeleted(dealers),    [dealers]);
  const liveServices   = useMemo(() => withoutDeleted(services),   [services]);
  const liveStock      = useMemo(() => withoutDeleted(stock),      [stock]);
  const liveNotes      = useMemo(() => withoutDeleted(notes),      [notes]);
  const liveParts      = useMemo(() => withoutDeleted(parts),      [parts]);
  const livePartSales  = useMemo(() => withoutDeleted(partSales),  [partSales]);
  const liveYedekParcaSatislar = useMemo(() => withoutDeleted(yedekParcaSatislar), [yedekParcaSatislar]);
  const livePayments   = useMemo(() => withoutDeleted(paymentsCekli),   [paymentsCekli]);
  // Spec 0044 R2, Q8: tahsilatta ön seçili hesap = aynı para birimindeki son tahsilatın açık hesabı (makina tahsilatı dahil).
  const tahsilatHesapVarsayilan = useCallback(
    (pb) => sonTahsilatHesabi({ payments: livePayments, services: liveServices, partSales: livePartSales, yedekParcaSatislar: liveYedekParcaSatislar, factory, kdvRates: appSettings.kdvRates }, canliKasaHesaplari, pb),
    [livePayments, liveServices, livePartSales, liveYedekParcaSatislar, factory, appSettings.kdvRates, canliKasaHesaplari]);
  const liveKalipDefs      = useMemo(() => withoutDeleted(kalipDefs),      [kalipDefs]);
  const livePartTypeDefs   = useMemo(() => withoutDeleted(partTypeDefs),   [partTypeDefs]);
  const liveCalisanlar     = useMemo(() => withoutDeleted(calisanlar),     [calisanlar]);
  const liveGiderler       = useMemo(() => withoutDeleted(giderler),       [giderler]);
  // Spec 0068 C8: tedarikçi ve üretim partisi de çöp kutusuna gider; ekranlar canlı diziyi, Ayarlar (yedek, Çöp Kutusu) ham
  // diziyi alır. Setter'lar her zaman tam dizi üzerinde işlevsel güncelleyiciyle yazar (canlı listeyi geri yazmak çöptekileri siler).
  const liveTedarikciler   = useMemo(() => withoutDeleted(tedarikciler),   [tedarikciler]);
  const liveMalzemeler     = useMemo(() => withoutDeleted(malzemeler),     [malzemeler]);
  const liveVergiDonemleri = useMemo(() => withoutDeleted(vergiDonemleri), [vergiDonemleri]);
  const liveUretimPartileri = useMemo(() => withoutDeleted(uretimPartileri), [uretimPartileri]);
  // Spec 0024 R3 (Q2): kalemin ve taksidin ödeme durumu okuma anında hareketlerden türetilir. Ekranlar bu
  // zenginleştirilmiş kopyayı okur; yazma her zaman ham giderler dizisine yapılır.
  const giderTurMap = useMemo(() => turHaritasi(giderTurleri), [giderTurleri]);
  const giderlerOdemeli = useMemo(() => odemeleriUygula(giderler, odemeHareketleri, giderTurMap), [giderler, odemeHareketleri, giderTurMap]);
  const liveTeklifler      = useMemo(() => withoutDeleted(teklifler),      [teklifler]);
  const liveUretimFormlari = useMemo(() => withoutDeleted(uretimFormlari), [uretimFormlari]);
  // Giderler sekmesinin KDV karşılaştırması satış KDV'sini aylık rapor motorundan alır (spec 0001 C10):
  // Finans'ın aylık rapora verdiği dizilerin AYNISI verilir ki iki ekran aynı rakamı üretsin.
  const giderSatisVerisi = useMemo(() => ({ customers: liveCustomers, services: liveServices, partSales: livePartSales, payments: livePayments, teklifler: liveTeklifler, dealers: liveDealers, yedekParcaSatislar: liveYedekParcaSatislar }),
    [liveCustomers, liveServices, livePartSales, livePayments, liveTeklifler, liveDealers, liveYedekParcaSatislar]);
  // Spec 0058 R5, R16, R20: geçersiz kapsam dışı girişlerinin TEK temizliği. Kaydına geçerli hesap atanan (hangi ekrandan
  // atanırsa atansın) ya da kaydı kalıcı olarak silinen giriş durumdan düşer; efekt hesap değişikliğiyle aynı kayıt
  // penceresinde çalıştığı için aynı yazıma girer (sunucu bu silmeyi kasa_hesap istemeden kabul eder). Hareket bölümü
  // yüklenmemişken (0024 öncesi sunucu) çalışmaz, yoksa bütün hareket girişleri "bulunamadı" sayılırdı.
  useEffect(() => {
    if (!loaded || !hareketBolumuVar || !kasaKapsamDisi.length) return;
    // Spec 0078 R14: çöpteki hareket "silinmiş", çöpteki hesap "yok" sayılır (canlı girdiler).
    const t = kapsamDisiTemizle(kasaKapsamDisi, canliHareketler, { services, partSales, yedekParcaSatislar }, canliKasaHesaplari);
    if (t !== kasaKapsamDisi) setKasaKapsamDisi(t);
  }, [loaded, hareketBolumuVar, kasaKapsamDisi, canliHareketler, services, partSales, yedekParcaSatislar, canliKasaHesaplari]);
  // Spec 0047 Q4: Aylık Gider ve Kasa Raporu'nun TEK girdisi; Giderler, Kasa ve Finans aynı nesneyi alır (aynı ay aynı belge).
  // Yalnız kasa yetkisiyle dolar (Q3): kapı kapalıyken hiçbir ekrana gider/kasa verisi gitmez.
  const giderKasaRaporVerisi = useMemo(() => (kasaYetki ? {
    giderler, hareketler: canliHareketler, turler: giderTurleri, tedarikciler: liveTedarikciler, stock: liveStock, customers: liveCustomers,
    canliModeller: canliModelSeti(standardModels, liveCustomModels), yururlukAy: appSettings.giderAyarlari?.yururlukAy || null,
    esikGun: hatirlatmaEsigi(appSettings.giderAyarlari), satisVerisi: giderSatisVerisi,
    stopajBeyan: stopajBeyanAyari(appSettings.giderAyarlari), // spec 0084 R20, R21 (D3)
    kdvSecenek: { factoryName: factory?.name || "Altuntaş Makina", kdvRates: appSettings.kdvRates, factory, rates },
    hesaplar: canliKasaHesaplari, cekler: canliCekler, payments: livePayments, services: liveServices, partSales: livePartSales,
    yedekParcaSatislar: liveYedekParcaSatislar, dealers: liveDealers, factory, kdvRates: appSettings.kdvRates,
    kasaKapsamDisi, // spec 0058 R7: ekranla aynı kapsam
  } : null), [kasaKapsamDisi, kasaYetki, giderler, canliHareketler, giderTurleri, liveTedarikciler, liveStock, liveCustomers, standardModels, liveCustomModels, appSettings.giderAyarlari,
    giderSatisVerisi, factory, appSettings.kdvRates, rates, canliKasaHesaplari, canliCekler, livePayments, liveServices, livePartSales, liveYedekParcaSatislar, liveDealers]);
  // Makina maliyeti ve kârlılık (spec 0002 C9): dönemden bağımsız ağır hesap BİR KEZ yapılır, Giderler >
  // Makina Kârlılığı ve müşteri detayındaki kutu aynı sonucu gösterir. Yalnız gider yetkisiyle (R15).
  // Ham diziler verilir: motor canlı kayıtları kendisi süzer, çöpteki müşteri eski geri dönen stok satırının
  // üretim tarihini bulmak için gerekir (plan M3). Kur bu memo'ya girmez (saatlik değişir; TL çevrimi ucuz katmanda).
  // Spec 0003: Anasayfa'dan "Giderlerde Görüntüle" ile gelinince Giderler hatırlatma süzgeci açık başlar.
  const [giderOdemeFiltresi, setGiderOdemeFiltresi] = useState("");
  useEffect(() => { if (tab !== "gider" && giderOdemeFiltresi) setGiderOdemeFiltresi(""); }, [tab, giderOdemeFiltresi]);
  // Spec 0026 R3, R18, R24: genel aramadan Giderler / Kasa açılışı. Her tıklamada `no` artar, hedef ekran yeniden kurulur;
  // sekmeden çıkınca unutulur (Anasayfa'nın "Giderlerde Görüntüle" deseni).
  const [giderAcilis, setGiderAcilis] = useState(null);
  const [kasaAcilis, setKasaAcilis] = useState(null);
  useEffect(() => { if (tab !== "gider" && giderAcilis) setGiderAcilis(null); }, [tab, giderAcilis]);
  // Spec 0125 R5/2 (Karar 1, 19, 20): genel aramanın katalog sonucu Ayarlar'ın panelini açar ve süzgecini kaydın adıyla doldurur;
  // her tıklamada `no` artar (panel `key`'i), Ayarlar'dan çıkınca unutulur.
  const [katalogAcilis, setKatalogAcilis] = useState(null);
  useEffect(() => { if (tab !== "settings" && katalogAcilis) setKatalogAcilis(null); }, [tab, katalogAcilis]);
  useEffect(() => { if (tab !== "kasa" && kasaAcilis) setKasaAcilis(null); }, [tab, kasaAcilis]);
  // Spec 0088 R23/3: genel aramanın üretim partisi sonucu Makina Maliyeti'ni açar (giderAcilis / kasaAcilis deseni).
  const [maliyetAcilis, setMaliyetAcilis] = useState(null);
  // Spec 0178 R19: Giderler'deki vergi dönemi rozeti Kâr ve Vergi'yi o dönem seçili açar (genel arama deseni).
  const [karVergiAcilis, setKarVergiAcilis] = useState(null);
  useEffect(() => { if (tab !== "karvergi" && karVergiAcilis) setKarVergiAcilis(null); }, [tab, karVergiAcilis]);
  useEffect(() => { if (tab !== "maliyet" && maliyetAcilis) setMaliyetAcilis(null); }, [tab, maliyetAcilis]);
  const copMusteriler = useMemo(() => customers.filter(c => c.deletedAt), [customers]);
  // Spec 0090 R27: bugünkü maliyet motoru (makinaMaliyeti.js) uygulamada artık hiç çağrılmaz; dosyası ve testleri bir sürüm
  // boyunca geri dönüş yolu olarak yerinde (C10, X3). Üretim partisi payı Makina Maliyeti ekranında yeni motordan kurulur.

  // ── Uygulama geneli yeni-servis bildirimi ──────────────────────────────────
  // Servis ve Kargo Panosu DIŞINDAki bir sekmedeyken, uzaktan (başka bilgisayardan) yeni bir
  // "Bekliyor" servis düştüğünde: köşe bildirimi (toast) + panonunkinden FARKLI ses + sol menüde
  // "Servis ve Kargo Panosu" sekmesinde sayı rozeti. Panodayken (tab === "servis") bu genel bildirim
  // ÇIKMAZ — orada kartın kendi alarmı (yanıp sönme + ses + şerit) zaten devrede. Aç/kapa aynı ayar:
  // appSettings.servisAlarm.acik. İlk yükleme taban çizgisidir (mevcut servisler ötmez); kendi
  // eklediğimiz servisler (yerelServisMi) atlanır.
  const [yeniServisSayisi, setYeniServisSayisi] = useState(0);
  const bildirimBilinenRef = useRef(null);
  const tabRef = useRef(tab); tabRef.current = tab;
  const alarmAcikRef = useRef(false); alarmAcikRef.current = appSettings?.servisAlarm?.acik === true;
  const liveCustomersRef = useRef(liveCustomers); liveCustomersRef.current = liveCustomers;
  const liveDealersRef = useRef(liveDealers); liveDealersRef.current = liveDealers;
  const kargoYetkiRef = useRef(kargoYetki); kargoYetkiRef.current = kargoYetki;
  const liveYedekRef = useRef(liveYedekParcaSatislar); liveYedekRef.current = liveYedekParcaSatislar;
  const kalipYetkiRef = useRef(kalipYetki); kalipYetkiRef.current = kalipYetki;
  const livePartSalesRef = useRef(livePartSales); livePartSalesRef.current = livePartSales;
  // Planlanmış (ileri zamanlı) servisler zamanı gelince düşer; App'te 1 sn'lik saat yok, bu yüzden
  // ~15 sn'lik kaba bir saat ile efekti yeniden çalıştırıp düşüşü yakalarız (gecikme ≤ ~15 sn, kabul).
  const [bildirimSaat, setBildirimSaat] = useState(0);
  useEffect(() => { const id = setInterval(() => setBildirimSaat(n => n + 1), 15000); return () => clearInterval(id); }, []);

  useEffect(() => {
    if (!loaded) return;
    const nowIso = simdiYerel();
    // Servis + kargo AYNI app-geneli bildirimi paylaşır. Kargo yalnız kargoYetki olan kullanıcıya
    // (panoda kargoyu görebilen) bildirilir. Planlanmışlar zamanı gelince düşüşte yakalanır.
    const kargolar = kargoYetkiRef.current ? liveYedekRef.current : [];
    const kaliplar = kalipYetkiRef.current ? livePartSalesRef.current.filter(s => s.tur === "Kalıp") : [];
    const ids = [];
    for (const s of liveServices) if (s?.id != null && !servisPlanlandiMi(s, nowIso)) ids.push(s.id);
    for (const s of kargolar) if (s?.id != null && s.kargoDurum && s.deletedAt == null && !kargoPlanlandiMi(s, nowIso)) ids.push(s.id);
    for (const s of kaliplar) if (s?.id != null && s.kargoDurum && s.deletedAt == null && !kargoPlanlandiMi(s, nowIso)) ids.push(s.id);
    if (bildirimBilinenRef.current === null) { bildirimBilinenRef.current = new Set(ids); return; } // taban çizgisi
    const bilinen = bildirimBilinenRef.current;
    const yeniS = yeniBekleyenler(bilinen, liveServices, nowIso).filter(id => !yerelServisMi(id));
    const yeniK = yeniKargolar(bilinen, kargolar, nowIso).filter(id => !yerelServisMi(id));
    const yeniKl = yeniKargolar(bilinen, kaliplar, nowIso).filter(id => !yerelServisMi(id));
    const yeni = [...yeniS, ...yeniK, ...yeniKl];
    for (const id of ids) bilinen.add(id); // sonraki döngüde tekrar tetiklenmesin
    // Panodayken (tab === "servis") çıkmaz — orada kartın kendi alarmı devrede; alarm kapalıysa da çıkmaz.
    if (!panoDisiBildirimVerilsinMi(tabRef.current, alarmAcikRef.current, yeni.length)) return;
    const cmap = {}; for (const c of liveCustomersRef.current) cmap[c.id] = c;
    const kargoId = new Set(yeniK), kalipId = new Set(yeniKl);
    const adlar = yeni.map(id => {
      if (kargoId.has(id)) {
        const s = liveYedekRef.current.find(x => x.id === id);
        const ad = s?.aliciTipi === "musteri" ? cmap[Number(s.musteriId)]?.name : liveDealersRef.current.find(d => d.id === Number(s?.dealerId))?.name;
        return `📦 ${ad || "yedek parça"}`;
      }
      if (kalipId.has(id)) {
        const s = livePartSalesRef.current.find(x => x.id === id);
        return `📦 ${cmap[Number(s?.customerId)]?.name || "kalıp"}`;
      }
      return cmap[Number(liveServices.find(x => x.id === id)?.customerId)]?.name || "(müşteri yok)";
    });
    setYeniServisSayisi(n => n + yeni.length);
    bildirimCal();
    const kargoToplam = yeniK.length + yeniKl.length;
    const baslik = kargoToplam && !yeniS.length ? "Yeni Kargo Talebi"
      : yeniS.length && !kargoToplam ? "Yeni Servis Talebi"
      : "Yeni Servis / Kargo Talebi";
    showToast(`🔔 ${baslik}: ${adlar.slice(0, 3).join(", ")}${adlar.length > 3 ? ` +${adlar.length - 3}` : ""}`);
  }, [liveServices, liveYedekParcaSatislar, livePartSales, loaded, bildirimSaat]);

  // Panoyu açınca rozet sıfırlanır (yeni servisler görüldü).
  useEffect(() => { if (tab === "servis") setYeniServisSayisi(0); }, [tab]);

  // İlk kullanıcı etkileşiminde ses kilidini aç (tarayıcı autoplay politikası). Pano dışındaki
  // bildirim sesi de aynı paylaşılan AudioContext'i kullandığından tek dokunuş ikisini de açar.
  useEffect(() => {
    const ac = () => kilidiAc();
    window.addEventListener("pointerdown", ac, { passive: true });
    window.addEventListener("keydown", ac, { passive: true });
    return () => { window.removeEventListener("pointerdown", ac); window.removeEventListener("keydown", ac); };
  }, []);

  // ── Harita penceresine tek yönlü veri push'u (yalnız açıkken) ──
  // Harita salt-okunur; ikinci pencere App yüklemediği için veriyi buradan besliyoruz.
  // Effect liveCustomers/liveDealers/factory değişince yeniden çalışır (→ push); temayı
  // ayrıca data-theme özniteliğini izleyerek yakalar (kaynağı Ayarlar veya başka yer olabilir).
  // (Not: liveCustomers/liveDealers memo'larından SONRA tanımlı olmalı — TDZ.)
  useEffect(() => {
    if (!haritaAcik || !window.appHarita) return;
    const push = () => window.appHarita.veriPush({
      customers: liveCustomers,
      dealers: liveDealers,
      factory,
      tema: document.documentElement.getAttribute("data-theme") || "light",
    });
    push(); // açılışta / her değişimde hemen
    const gozlemci = new MutationObserver(push);
    gozlemci.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => gozlemci.disconnect();
  }, [haritaAcik, liveCustomers, liveDealers, factory]);

  // ── Servis ve Kargo Panosu ayrı penceresine veri push (açıkken, her değişimde + tema) ──
  // YAZILABİLİR diziler (services/yedekParcaSatislar/partSales/partStock/partStockLog/dosyalar) TAM
  // haliyle (silinmişler dahil) gider — pencere güncelleyiciyi (p => ...) bu TAM tabana uygular, geri
  // dönen değer setX'e verildiğinde soft-delete kayıtları KORUNUR (ana uygulamayla aynı semantik;
  // pencere gösterirken kendisi withoutDeleted uygular). Salt-okunur diziler live gider.
  useEffect(() => {
    if (!servisPanoAcik || !window.appServisPano) return;
    const push = () => window.appServisPano.veriPush({
      services, yedekParcaSatislar, partSales, partStock, partStockLog, dosyalar, // TAM (yazma tabanı)
      customers: liveCustomers, dealers: liveDealers, parts: liveParts, calisanlar: liveCalisanlar, // live (salt-okunur)
      uretimFormlari: liveUretimFormlari, partTypeDefs: livePartTypeDefs, // spec 0115 R32: salt okunur, YAZILABILIR'e girmez
      malzemeler: liveMalzemeler, // spec 0133 R10/4: salt okunur (türetilmiş fiyat için), YAZILABILIR'e girmez
      factory, appSettings, geoData, loadingGeo,
      serverPermissions: effectivePermissions, aktifKullanici: savedUsername,
      kargoYetki, kalipYetki, dosyaCevrimdisi: readOnly,
      tema: document.documentElement.getAttribute("data-theme") || "light",
    });
    push();
    const gozlemci = new MutationObserver(push);
    gozlemci.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => gozlemci.disconnect();
  }, [servisPanoAcik, services, yedekParcaSatislar, partSales, partStock, partStockLog, dosyalar,
      liveCustomers, liveDealers, liveParts, liveCalisanlar, liveUretimFormlari, livePartTypeDefs, liveMalzemeler, factory, appSettings, geoData, loadingGeo,
      effectivePermissions, savedUsername, kargoYetki, kalipYetki, readOnly]);

  // ── Ayrı pano penceresinden gelen yazmalar → App state'ine uygula (kayıt/DB burada) ──
  useEffect(() => {
    if (!window.appServisPano?.onMutate) return undefined;
    const setterMap = {
      services: setServices, yedekParcaSatislar: setYedekParcaSatislar, partSales: setPartSales,
      partStock: setPartStock, partStockLog: setPartStockLog, dosyalar: setDosyalar,
    };
    return window.appServisPano.onMutate(({ key, value }) => {
      const set = setterMap[key];
      if (set && Array.isArray(value)) set(value);
    });
  }, []);

  // loadFromStorageRef: her render'da güncellenir, hem ilk yükleme hem remote-update soft reload'da kullanılır
  loadFromStorageRef.current = async () => {
    suppressSaveRef.current = true; // yükleme sırasında debounced save tetiklenmesin
    try {
      if (!window.crmStorage) return null;
      const data = await window.crmStorage.load();
      if (!data) return null;
      // Sunucuya ulaşılamadı, veri yerel önbellekten geldi → hemen salt okunur moda geç
      // (10 sn'lik poll'u beklemeden); bağlantı dönünce poll serverOnline'ı geri açar
      if (data.__fromCache) { serverOnlineRef.current = false; setServerOnline(false); }
      // Çöp Kutusu: retention süresinden eski deletedAt'li kayıtlar yüklenirken kalıcı olarak süzülür
      // Spec 0040 triyajı: ciro edilmiş çeke bağlı tahsilat ve müşterisi otomatik temizlikte silinmez (önce ciro iptali).
      const ciroluOdemeler = ciroluTahsilatIdleri(data.cekler);
      const ciroluMusteriler = new Set((Array.isArray(data.payments) ? data.payments : []).filter(p => ciroluOdemeler.has(String(p.id))).map(p => String(p.customerId)));
      if (Array.isArray(data.customers)) data.customers = purgeOldTrash(data.customers, undefined, c => ciroluMusteriler.has(String(c.id)));
      if (Array.isArray(data.payments)) data.payments = purgeOldTrash(data.payments, undefined, p => ciroluOdemeler.has(String(p.id)));
      if (Array.isArray(data.dealers)) data.dealers = purgeOldTrash(data.dealers);
      if (Array.isArray(data.stock)) data.stock = purgeOldTrash(data.stock);
      if (Array.isArray(data.kalipDefs)) data.kalipDefs = purgeOldTrash(data.kalipDefs);
      if (Array.isArray(data.customModels)) data.customModels = purgeOldTrash(data.customModels);
      if (Array.isArray(data.services)) data.services = purgeOldTrash(data.services);
      if (Array.isArray(data.notes)) data.notes = purgeOldTrash(data.notes);
      // Spec 0123 R4, R4/4 (Karar 9): koruma SÜPÜRMEDEN ÖNCEKİ diziden; süresi dolmuş çöpteki setin bileşeni bir tur gecikmeyle gider.
      if (Array.isArray(data.parts)) { const setteKorunan = setteGecenParcalar(data.parts); data.parts = purgeOldTrash(data.parts, undefined, p => setteGecenParcaMi(p.id, setteKorunan)); }
      if (Array.isArray(data.partSales)) data.partSales = purgeOldTrash(data.partSales);
      if (Array.isArray(data.yedekParcaSatislar)) data.yedekParcaSatislar = purgeOldTrash(data.yedekParcaSatislar);
      if (Array.isArray(data.teklifler)) data.teklifler = purgeOldTrash(data.teklifler);
      if (Array.isArray(data.faturalar)) data.faturalar = purgeOldTrash(data.faturalar);
      if (Array.isArray(data.uretimFormlari)) data.uretimFormlari = purgeOldTrash(data.uretimFormlari);
      if (Array.isArray(data.gorusmeler)) data.gorusmeler = purgeOldTrash(data.gorusmeler);
      if (Array.isArray(data.dosyalar)) data.dosyalar = purgeOldTrash(data.dosyalar);
      if (Array.isArray(data.partTypeDefs)) data.partTypeDefs = purgeOldTrash(data.partTypeDefs);
      if (Array.isArray(data.calisanlar)) data.calisanlar = purgeOldTrash(data.calisanlar);
      if (Array.isArray(data.giderler)) data.giderler = purgeOldTrash(data.giderler);
      // Spec 0096 R13/2 (AC-37): parça hammadde kırılımında geçen tedarikçi otuz günlük temizlikte korunur (çek emsali).
      if (Array.isArray(data.tedarikciler)) { const korunan = kalemdeGecenTedarikciler(data.parts, data.malzemeler); const avansli = avansliTedarikciler(data.hesapHareketleri || []); data.tedarikciler = purgeOldTrash(data.tedarikciler, undefined, t => korunan.has(String(t.id)) || avansli.has(String(t.id))); } // spec 0155 AC-67 // spec 0068 R11
      if (Array.isArray(data.uretimPartileri)) data.uretimPartileri = purgeOldTrash(data.uretimPartileri);
      // Spec 0132 C7, AC-20: bir parçanın (çöpteki dahil) malzeme satırında geçen malzeme otuz günlük temizlikte korunur.
      if (Array.isArray(data.vergiDonemleri)) data.vergiDonemleri = purgeOldTrash(data.vergiDonemleri); // spec 0167 C7
      if (Array.isArray(data.digerGelirler)) data.digerGelirler = purgeOldTrash(data.digerGelirler); // spec 0170 R6, AC-20
      if (Array.isArray(data.iadeler)) data.iadeler = purgeOldTrash(data.iadeler); // spec 0171 C6
      if (Array.isArray(data.malzemeler)) { const korunan = kullanilanMalzemeler(data.parts); data.malzemeler = purgeOldTrash(data.malzemeler, undefined, m => korunan.has(String(m.id))); }
      // Spec 0078 R22: altı kasa/gider bölümü; çeke bağlı canlı hareketi olan çek temizlenmez (R21, aynı yardımcı).
      if (Array.isArray(data.hesapHareketleri)) data.hesapHareketleri = purgeOldTrash(data.hesapHareketleri);
      if (Array.isArray(data.cekler)) { const korunan = bagliHareketiOlanCekler(data.hesapHareketleri); data.cekler = purgeOldTrash(data.cekler, undefined, c => korunan.has(String(c.id))); }
      if (Array.isArray(data.giderTanimlari)) data.giderTanimlari = purgeOldTrash(data.giderTanimlari);
      if (Array.isArray(data.giderTurleri)) data.giderTurleri = purgeOldTrash(data.giderTurleri);
      if (Array.isArray(data.kasaHesaplari)) data.kasaHesaplari = purgeOldTrash(data.kasaHesaplari);
      // KDV oranı artık tek bir sayı değil, tarihe bağlı dönemler listesi — eski tekil
      // appSettings.kdvRate'den göç edilir. Aşağıdaki Kalan Borç hesapları (hem eski veri
      // göçü hem de normal yükleme) bu dönemlerle, kaydın KENDİ tarihine göre yapılır; bu
      // sayede oran değişikliği geçmiş kayıtlara da geriye dönük doğru şekilde yansır.
      const kdvRates = normalizeKdvRates(data.appSettings);
      // Kredi kartı komisyon tablosu yoksa (eski DB) varsayılan tabloyu kullan — spread undefined ile ezmesin.
      const kkK = data.appSettings?.krediKartiKomisyonlari;
      const krediKartiKomisyonlari = (kkK && typeof kkK === "object" && Array.isArray(kkK.satirlar)) ? kkK : DEFAULT_KK_KOMISYONLARI;
      // Eski konveyorSacId/bantSecimiId → genel tipSecimleri haritası (bir kez, kayıtta yoksa)
      if (Array.isArray(data.customers)) data.customers = data.customers.map(migrateTipSecimleri);
      if (Array.isArray(data.customers)) {
        if (Array.isArray(data.payments)) {
          // NOT: Burada artık TÜM müşterilerin Kalan Borç'unu calcKalanBorc ile yeniden
          // hesaplamıyoruz — bu, KDV dönemleri eklenmeden önce (eski sabit %20 oranıyla)
          // girilmiş ödeme kayıtlarıyla çakışıp, dokunulmamış (zaten "ödendi" sayılmış)
          // kayıtlarda her açılışta sürpriz negatif "fazla ödeme" bakiyeleri üretiyordu.
          // Kalan Borç artık sadece o müşteri elle düzenlenince veya ödeme eklenince/
          // silinince yeniden hesaplanır (bkz. Customers.jsx). Burada sadece kayıtlı
          // değerdeki kuruş artıkları temizlenir ve negatife düşmüşse 0'a çekilir.
          setCustomers(data.customers.map(c => ({ ...c, kalanBorc: Math.max(0, Math.round(parseMoney(c.kalanBorc))) })));
          setPayments(data.payments);
        } else {
          // Eski veri (payments alanı hiç yok) — önceki manuel "Kalan Borç" değerini referans
          // alıp, o değere göre "zaten ödenmiş" sayılan tutarı tek bir geçmiş ödeme kaydına
          // dönüştürür. (extraKalipFiyati'na göre migrate etmek eski kalanBorc'u görmezden
          // gelip herkesi "hiç ödenmemiş" sayardı — borcu yanlışlıkla tam Ciro'ya şişirirdi.)
          bumpId(data.customers);
          const migratedPayments = [];
          data.customers.forEach(c => {
            const ciro = calcCiro(c, kdvRates);
            const zatenOdenen = Math.max(ciro - parseMoney(c.kalanBorc), 0);
            if (zatenOdenen > 0) {
              migratedPayments.push({ id: uid(), customerId: c.id, tarih: c.installDate || today(), tutar: zatenOdenen, currency: c.currency || "TRY", not: "Geçmiş ödeme (otomatik migrasyon)" });
            }
          });
          setCustomers(data.customers.map(c => ({ ...c, kalanBorc: calcKalanBorc(c, migratedPayments, kdvRates) })));
          setPayments(migratedPayments);
        }
      } else if (Array.isArray(data.payments)) {
        setPayments(data.payments);
      }
      if (Array.isArray(data.dealers)) setDealers(data.dealers);
      if (Array.isArray(data.stock)) setStock(data.stock);
      if (Array.isArray(data.kalipDefs)) setKalipDefs(data.kalipDefs);
      if (Array.isArray(data.partTypeDefs) && data.partTypeDefs.length) setPartTypeDefs(data.partTypeDefs);
      if (Array.isArray(data.calisanlar)) setCalisanlar(data.calisanlar);
      if (Array.isArray(data.ortaklar)) setOrtaklar(data.ortaklar); // spec 0168
      setStandardModels(safeStandardModels(data.standardModels));
      if (Array.isArray(data.customModels)) setCustomModels(data.customModels);
      // Spec 0166 Karar 33: kimlik geçmişi açıkça alınır; başka bilgisayarın boşalttığı liste gövdede anahtarsız gelir ve yayılım
      // bellekteki eski listeyi korurdu (sonraki kayıt onu geri yazardı).
      if (data.factory) setFactory(f => ({ ...f, ...data.factory, kimlikGecmisi: data.factory.kimlikGecmisi }));
      if (Array.isArray(data.services)) setServices(data.services);
      if (Array.isArray(data.notes)) setNotes(data.notes);
      if (Array.isArray(data.parts)) setParts(data.parts);
      if (Array.isArray(data.partSales)) setPartSales(data.partSales);
      if (Array.isArray(data.yedekParcaSatislar)) setYedekParcaSatislar(data.yedekParcaSatislar);
      if (Array.isArray(data.giderler)) setGiderler(data.giderler);
      if (Array.isArray(data.giderTanimlari)) setGiderTanimlari(data.giderTanimlari);
      if (Array.isArray(data.giderTurleri)) setGiderTurleri(data.giderTurleri);
      if (Array.isArray(data.tedarikciler)) setTedarikciler(data.tedarikciler);
      if (Array.isArray(data.malzemeler)) setMalzemeler(data.malzemeler);
      if (Array.isArray(data.vergiDonemleri)) setVergiDonemleri(data.vergiDonemleri); // spec 0167
      if (Array.isArray(data.digerGelirler)) setDigerGelirler(data.digerGelirler); // spec 0170
      if (Array.isArray(data.gelirTurleri)) setGelirTurleri(data.gelirTurleri);
      if (Array.isArray(data.iadeler)) setIadeler(data.iadeler); // spec 0171
      if (Array.isArray(data.uretimPartileri)) setUretimPartileri(data.uretimPartileri);
      if (Array.isArray(data.kasaHesaplari)) setKasaHesaplari(data.kasaHesaplari);
      if (Array.isArray(data.cekler)) setCekler(data.cekler);
      if (Array.isArray(data.kasaKapsamDisi)) setKasaKapsamDisi(data.kasaKapsamDisi);
      if (Array.isArray(data.hesapHareketleri)) setHesapHareketleri(data.hesapHareketleri);
      if (Array.isArray(data.gorusmeler)) setGorusmeler(data.gorusmeler);
      if (Array.isArray(data.dosyalar)) setDosyalar(data.dosyalar);
      // satisTamam tek yönlüdür — yükleme sırasında yerel true değerini sunucunun false'u ezmesin
      if (Array.isArray(data.teklifler)) setTeklifler(prev => {
        const prevMap = new Map(prev.map(t => [t.id, t]));
        return data.teklifler.map(t => {
          const onceki = prevMap.get(t.id);
          let out = t;
          if (onceki?.satisTamam && !t.satisTamam) {
            postLoadNeedsSaveRef.current = true; // sunucudan farklıyız, yükleme sonrası kaydet
            out = { ...out, satisTamam: true };
          }
          // Spec 0006 R10: üretilmiş alt kalem listesi de yalnız büyür (yereldeki kimlikler kaybolmasın).
          const birlesim = uretilenKalemBirlesimi(out.uretilenKalemler, onceki?.uretilenKalemler);
          if (birlesim !== out.uretilenKalemler) { postLoadNeedsSaveRef.current = true; out = { ...out, uretilenKalemler: birlesim }; }
          return out;
        });
      });
      if (Array.isArray(data.faturalar)) setFaturalar(data.faturalar);
      if (Array.isArray(data.partStock)) setPartStock(data.partStock);
      // Spec 0077 R14 (S2): yüklenen sunucu hâli birleştirmenin yeni tabanıdır; eskisi bu yüklemeyi izleyen birleştirmeye kalır.
      oncekiTabanRef.current = tabanRef.current;
      tabanRef.current = birlesmeTabaniKur(data);
      if (Array.isArray(data.partStockLog)) {
        oncekiBilinenLogRef.current = bilinenLogRef.current;
        bilinenLogRef.current = new Set(data.partStockLog.map(l => l?.id));
        setPartStockLog(data.partStockLog);
      }
      if (Array.isArray(data.uretimFormlari)) setUretimFormlari(data.uretimFormlari);
      // Makinaya özgü alanlar (yedek klasörü/zamanlama) sunucudan gelirse YOK SAYILIR, yerel
      // değer korunur — bkz. disAppSettingsSuz. Yedekten geri yükleme yolu da aynı ayıklamayı yapar.
      // Spec 0091 triyajı (bulgu 1): boş listede okunan gövdede anahtar hiç yoktur (R24/2); spread yokluğu taşımadığı için
      // bellekteki eski liste kalır, sonraki kayıt onu geri yazar (Ayarlar sekmesi olmayan kullanıcıda her kayıt 403 alır).
      // Bu yüzden alan gövdeden AÇIKÇA alınır: yoksa undefined.
      setAppSettings(s => ({ ...s, ...disAppSettingsSuz(data.appSettings), ...(data.appSettings ? { [URETIM_ALANI]: data.appSettings[URETIM_ALANI], fiyatAyarlari: data.appSettings.fiyatAyarlari, cinsSirasi: data.appSettings.cinsSirasi, vergiAyarlari: data.appSettings.vergiAyarlari } : {}), kdvRates, krediKartiKomisyonlari }));
      if (typeof data.nextId === "number") setIdCounter(data.nextId);
      if (typeof data.dataVersion === "number") dataVersionRef.current = data.dataVersion;
      return data; // çakışma birleştirmesi (mergeLocalIntoReloaded) sunucu verisini buradan alır
    } catch (err) { console.error(err); return null; } finally {
      // debounce süresi (500ms) geçtikten sonra tekrar normal kaydetmeye izin ver.
      // saveTrigger SADECE yükleme sırasında sunucu verisi yerel değerle ezildiyse artar
      // (postLoadNeedsSaveRef) — her yüklemede koşulsuz kaydetmek, kayıt→versiyon artışı→
      // diğer PC yeniden yükler→o da kaydeder şeklinde iki PC arasında sonsuz döngü
      // yaratıyor ve kullanıcı kayıtlarını sürekli 409 çakışmasına sokuyordu
      setTimeout(() => {
        suppressSaveRef.current = false;
        if (postLoadNeedsSaveRef.current) { postLoadNeedsSaveRef.current = false; setSaveTrigger(n => n + 1); }
      }, 700);
    }
  };

  useEffect(() => {
    loadFromStorageRef.current().finally(() => setLoaded(true));
  }, []);

  const pendingSave = useRef(null);
  // Spec 0077 R8, R11, R13, R45: "şimdi veri yenilenebilir mi" tek kapıdan (iki yoklama ve sunucu PC itmesi bunu çağırır).
  const yenilemeSerbestMi = () => veriYenilenebilirMi({ bekleyen: pendingSave.current != null, yoldaSayisi: yoldaSayacRef.current,
    sonBitis: sonBitisRef.current, bastirma: suppressSaveRef.current, simdi: Date.now() });
  // Spec 0077 R7, R42: nedenli mesaj, neden başına bastırmayla. Mesajsız neden (çakışmanın kayıt yolu, oturum) sessizdir.
  // Spec 0129 R1, R3, C1: ayrı pano penceresine kayıt durumu (hafif kanal). Karar burada verilir, pencere yalnız çizer; pencere
  // kapalıyken hiçbir şey gönderilmez. Ana süreç değişimi son durumla birleştirip tam durumu pencereye iletir.
  const servisPanoAcikRef = useRef(false);
  servisPanoAcikRef.current = servisPanoAcik;
  const pencereMesajNoRef = useRef(0);
  const pencereyeKayit = (degisim) => { if (servisPanoAcikRef.current) window.appServisPano?.kayitPush?.(degisim); };
  const bildir = (mesaj, anahtar) => {
    if (!mesaj) return;
    const simdi = Date.now();
    if (!uyariGosterilsinMi(sonUyarilarRef.current, anahtar, simdi)) return;
    sonUyarilarRef.current = { ...sonUyarilarRef.current, [anahtar]: simdi };
    const tur = mesaj.tur === "ok" ? undefined : mesaj.tur;
    showToast(mesaj.metin, tur);
    // R1/3, R1/4, R8, Karar 17–18: gösterilmesine karar verilen her kayıt mesajı OLAY olarak, artan sayaçla ve çevrilmiş türüyle.
    pencereMesajNoRef.current += 1;
    pencereyeKayit({ mesaj: { metin: mesaj.metin, tur, no: pencereMesajNoRef.current } });
  };
  // R2/2, R5: perde DURUMU efektle; pencere açılınca güncel durum hemen gider (önbellek kapanışta boşaltıldı).
  useEffect(() => {
    if (servisPanoAcik) pencereyeKayit({ perdeAcik, durum: kayitDurumu });
  }, [servisPanoAcik, perdeAcik, kayitDurumu]);
  // Spec 0077 R19, R22, R23, R25, AC-25–AC-32, AC-57: perde "yolda" başlangıcından 600 ms sonra (tek kapı perdeGorunurMu),
  // 10 sn'de kaçar; kaçtıktan sonra aynı zincir için ikinci kez açılmaz ve kayıt bitince sonuç söylenir.
  const yoldaBasla = () => {
    yoldaSayacRef.current += 1;
    if (yoldaSayacRef.current !== 1) return;
    yoldaBaslangicRef.current = Date.now();
    perdeKacildiRef.current = false;
    kayitSonuRef.current = null;
    setKayitDurumu("yolda");
    perdeZamanlariRef.current.forEach(clearTimeout);
    perdeZamanlariRef.current = [
      setTimeout(() => {
        if (yoldaSayacRef.current > 0 && perdeGorunurMu({ yoldaBaslangic: yoldaBaslangicRef.current, simdi: Date.now(), loaded: true,
          bastirma: suppressSaveRef.current, cevrimdisi: serverOnlineRef.current === false, kacildi: perdeKacildiRef.current })) setPerdeAcik(true);
      }, PERDE_ESIK_MS),
      setTimeout(() => {
        if (yoldaSayacRef.current <= 0) return;
        perdeKacildiRef.current = true;
        setPerdeAcik(false);
        bildir(KACIS_MESAJI, "kacis");
      }, PERDE_KACIS_MS),
    ];
  };
  const yoldaBitir = () => {
    yoldaSayacRef.current = Math.max(0, yoldaSayacRef.current - 1);
    if (yoldaSayacRef.current > 0) return;
    perdeZamanlariRef.current.forEach(clearTimeout);
    perdeZamanlariRef.current = [];
    sonBitisRef.current = Date.now();
    yoldaBaslangicRef.current = null;
    setPerdeAcik(false);
    setKayitDurumu("bos");
    // Kaçıştan sonra sessiz kalınmaz (Ö-15): başarıda bilgi; başarısızlığın nedenli mesajı zaten basıldı.
    if (perdeKacildiRef.current && kayitSonuRef.current?.ok) bildir(KAYDEDILDI_MESAJI, "kaydedildi");
    perdeKacildiRef.current = false;
  };
  // Kayıtlar sıralı gider ve sürüm numarası gönderim anında okunur (bkz. lib/kayitSirasi.js):
  // önceki kayıt yoldayken gelen ikinci değişiklik eski sürümle gidip sahte çakışma üretmesin.
  const kaydetSirali = useMemo(() => kayitSirasiOlustur({
    save: (d) => window.crmStorage.save(d),
    getVersion: () => window.crmStorage.getVersion?.(),
    versionRef: dataVersionRef,
  }), []);
  useEffect(() => {
    if (!loaded || !window.crmStorage || suppressSaveRef.current) return;
    // Salt okunur mod: sunucuya ulaşılamıyorken hiçbir şey kaydedilmez/kuyruklanmaz
    // (önbellekten gösterilen veriyi sunucuya geri yazmaya çalışmak veri kaybettirir)
    if (serverMode === "active" && !serverOnlineRef.current) return;
    const data = { customers, dealers, stock, kalipDefs, partTypeDefs, calisanlar, ortaklar, standardModels, customModels, factory, services, notes, parts, partSales, yedekParcaSatislar, payments: odemeleriAyikla(payments), gorusmeler, dosyalar, teklifler, faturalar, partStock, partStockLog, uretimFormlari, giderler, giderTanimlari, giderTurleri, tedarikciler, malzemeler, uretimPartileri, kasaHesaplari, ...(Array.isArray(hesapHareketleri) ? { hesapHareketleri } : {}), cekler, kasaKapsamDisi, vergiDonemleri, digerGelirler, gelirTurleri, iadeler, appSettings, nextId: getIdCounter(), __dataVersion: dataVersionRef.current };
    pendingSave.current = data;
    clearTimeout(saveTimer.current);
    setKayitDurumu(d => (d === "yolda" ? d : "bekliyor")); // spec 0077 R19
    // Spec 0077 R24: debounce her hâlde 500 ms (perdeye bağlı değil).
    saveTimer.current = setTimeout(async () => {
      const saveData = pendingSave.current || data;
      pendingSave.current = null;
      const nesil = ++kayitNesilRef.current;
      yoldaBasla();
      try {
        for (let deneme = 0; ; deneme++) {
          lastAttemptedSaveRef.current = saveData;
          const { ok, sebep, veri } = await kaydetSirali(saveData);
          // Çakışma birleştirmesi (onConflict) son denenen gövdeyi okur — gönderilen sürümle tutarlı olsun
          if (lastAttemptedSaveRef.current === saveData) lastAttemptedSaveRef.current = veri;
          if (ok) {
            failedSaveRef.current = null; lastAttemptedSaveRef.current = null;
            clearMintedIds(); // bu oturumda üretilen ID'ler artık sunucuda — "yeni kayıt" sayılmasınlar
            if (Array.isArray(saveData.partStockLog)) bilinenLogRef.current = new Set(saveData.partStockLog.map(l => l?.id)); // spec 0065 triyaj
            tabanRef.current = birlesmeTabaniKur(saveData); // spec 0077 R14: sunucu artık bu gövdedir
            kayitSonuRef.current = { ok: true };
            break;
          }
          // Spec 0077 R6, R39 (S6), AC-6, AC-53: yazma sınırı ve geçici sunucu hatası 1 / 4 / 10 sn arayla yeniden denenir; beklerken
          // daha yeni bir gövde oluştuysa bu gövde düşer (yeni kayıt zaten gidecek).
          if (yenidenDenenirMi(sebep) && deneme < YENIDEN_DENEME_BEKLEMELERI.length) {
            bildir(kayitMesaji(sebep), sebep);
            await new Promise(res => setTimeout(res, YENIDEN_DENEME_BEKLEMELERI[deneme]));
            if (kayitNesilRef.current !== nesil || pendingSave.current) { kayitSonuRef.current = { ok: true, dustu: true }; break; }
            continue;
          }
          // Spec 0077 R1–R5, R41: kalıcı başarısızlık; mesaj nedene göre (çakışma ve oturumda kayıt yolu mesaj üretmez).
          if (serverMode === "active" && govdeSaklanirMi(sebep)) failedSaveRef.current = veri;
          // Tükenme mesajı kendi anahtarıyla: az önceki "yeniden denenecek" uyarısı aynı nedeni 20 sn bastırdığı için
          // sonuç hiç söylenmezdi.
          if (yenidenDenenirMi(sebep)) bildir(DENEME_TUKENDI_MESAJI, "tukendi");
          else bildir(kayitMesaji(sebep), sebep);
          kayitSonuRef.current = { ok: false, sebep };
          break;
        }
      } finally { yoldaBitir(); }
    }, 500);
    return () => clearTimeout(saveTimer.current);
  }, [customers, dealers, stock, kalipDefs, partTypeDefs, calisanlar, ortaklar, standardModels, customModels, factory, services, notes, parts, partSales, yedekParcaSatislar, payments, gorusmeler, dosyalar, teklifler, faturalar, partStock, partStockLog, uretimFormlari, giderler, giderTanimlari, giderTurleri, tedarikciler, malzemeler, uretimPartileri, kasaHesaplari, hesapHareketleri, cekler, kasaKapsamDisi, vergiDonemleri, digerGelirler, gelirTurleri, iadeler, appSettings, loaded, saveTrigger]);

  // Açılışta bir kez: künyesi kalmayan (30 gün sonra çöpten otomatik silinmiş) fiziksel dosyaları temizle.
  // Referans = hâlâ künyede geçen depo adları (soft-delete edilmişler dahil, onlar çöpte duruyor).
  useEffect(() => {
    if (!loaded) return;
    window.appFiles?.pruneOrphans?.(dosyalar.map(d => d.dosyaAdi).filter(Boolean));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  useEffect(() => {
    const flush = () => {
      // Salt okunur modda flush yok: flushSave versiyon kontrolü yapmadan yazar,
      // önbellekten gösterilen bayat verinin sunucuyu ezmesine izin verilmez
      if (serverOnlineRef.current === false) { window.crmLocks?.releaseAll?.().catch?.(() => {}); return; }
      const toFlush = pendingSave.current || lastAttemptedSaveRef.current;
      if (toFlush && window.crmStorage?.flushSave) {
        clearTimeout(saveTimer.current);
        window.crmStorage.flushSave({ ...toFlush, __dataVersion: dataVersionRef.current }); // sürüm gönderim anında
        pendingSave.current = null;
        lastAttemptedSaveRef.current = null;
      }
      window.crmLocks?.releaseAll?.().catch?.(() => {});
    };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, []);

  // Yerel yedek ayarları değişince bu PC'ye yaz (yükleme yolu bunları blob'dan almadığı için
  // tek kalıcı kaynak burası).
  useEffect(() => {
    yerelYedekAyariYaz(appSettings);
  }, [appSettings.autoBackup, appSettings.backupFolder, appSettings.frequency, appSettings.lastBackup]);

  // ── Otomatik yedekleme: açılışta ve ayar değişince vakti geldiyse yedek yaz ──
  useEffect(() => {
    const s = appSettings;
    // Ayarlar artık açılışta anında hazır (localStorage) — veri yüklenmeden yazılırsa yedek BOŞ
    // çıkar ve lastBackup damgalanıp gerçek yedek dönem boyunca atlanır; yüklemeyi bekle.
    if (!loaded) return;
    if (!s?.autoBackup || !s.backupFolder || !window.crmStorage?.writeBackup) return;
    const isDue = () => {
      if (!s.lastBackup) return true;
      const days = (new Date() - new Date(s.lastBackup)) / 86400000;
      if (s.frequency === "daily") return days >= 1;
      if (s.frequency === "weekly") return days >= 7;
      return days >= 30; // monthly
    };
    if (isDue()) {
      (async () => {
        // appLock yedeğe bilerek dahil edilmez — makinaya özgü, şifre özetleri dosyada gezmesin
        const [mailConfig, mailLog] = await Promise.all([
          window.appMail?.getConfigForBackup?.() ?? null,
          window.appMail?.getAllLog?.() ?? [],
        ]).catch(() => [null, []]);
        const ok = await window.crmStorage.writeBackup(s.backupFolder, { app: BACKUP_APP_TAG, schemaVersion: BACKUP_SCHEMA_VERSION, version: appVersion, exportDate: today(), customers, services, dealers, stock, customModels, standardModels, factory, kalipDefs, partTypeDefs, calisanlar, notes, parts, partSales, yedekParcaSatislar, payments: odemeleriAyikla(payments), teklifler, faturalar, partStock, partStockLog, uretimFormlari, gorusmeler, dosyalar, giderler, giderTanimlari, giderTurleri, tedarikciler, malzemeler, uretimPartileri, kasaHesaplari, hesapHareketleri, cekler, kasaKapsamDisi, vergiDonemleri, digerGelirler, gelirTurleri, iadeler, ortaklar, appSettings, mailConfig, mailLog }).catch(() => false);
        if (ok) setAppSettings(p => ({ ...p, lastBackup: today() }));
      })();
    }
  }, [loaded, appSettings.autoBackup, appSettings.backupFolder, appSettings.frequency]);

  // Yerel kilit her zaman önce kontrol edilir — server modu aktif olsa bile atlanmaz.
  if (unlocked === null) return null; // appLock.status() bekleniyor
  if (!unlocked) return <LockScreen onUnlock={() => setUnlocked(true)} />;

  if (serverMode === null) return null; // sunucu durumu kontrol edilirken bekle
  // Spec 0145 B-R1, B-R2 (Karar 2, AC-9–AC-11, AC-25): istemci kipinde izin yerleşene kadar aynı boş dal; kiosk kararı da yerleşmiş
  // izinden hesaplanır.
  if (serverMode === "active" && !izinYerlesti) return null;
  if (serverMode === "login") return <ServerLogin onLogin={() => window.location.reload()} initialUrl={savedServerUrl} initialUsername={savedUsername} />;

  // ── Tam kiosk (yalnız Servis Panosu görünür kullanıcı): kabuk yok, pano tam ekran ──
  if (kioskMode) return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif", background: "var(--n150, #f1f5f9)" }}>
      {toast && (
        <div style={{ position: "fixed", top: 20, left: "50%", transform: "translateX(-50%)", zIndex: 99999, background: toast.type === "err" ? "var(--red600, #dc2626)" : "var(--grn600, #16a34a)", color: "#fff", padding: "13px 26px", borderRadius: 10, fontSize: 14, fontWeight: 700, boxShadow: "0 6px 24px rgba(0,0,0,.22)" }}>{toast.text}</div>
      )}
      <KayitPerdesi acik={perdeAcik} durum={kayitDurumu} logo={LOGO} />
      <ServisPanosu kiosk malzemeler={liveMalzemeler} factory={factory} onKilitle={() => setUnlocked(false)}
        services={liveServices} setServices={setServices} customers={liveCustomers} calisanlar={liveCalisanlar}
        parts={liveParts} dealers={liveDealers} kdvRates={appSettings.kdvRates} geoData={geoData} loadingGeo={loadingGeo}
        setPartStock={setPartStock} setPartStockLog={setPartStockLog} partStock={partStock} partStockLog={partStockLog}
        dosyalar={dosyalar} setDosyalar={setDosyalar} dosyaCevrimdisi={serverMode === "active" && !serverOnline}
        yedekParcaSatislar={liveYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar} kargoYetki={kargoYetki}
        kasaHesaplari={tahsilatHesapYetki ? canliKasaHesaplari : null} tahsilatHesapVarsayilan={tahsilatHesapYetki ? tahsilatHesapVarsayilan : null}
        appSettings={appSettings} showToast={showToast} serverPermissions={effectivePermissions} aktifKullanici={savedUsername}
        uretimFormlari={liveUretimFormlari} partTypeDefs={livePartTypeDefs} />
    </div>
  );

  return (
    <div style={{ display: "flex", height: "100vh", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif", background: "var(--n150, #f1f5f9)" }}>
      {/* Evrak → CRM kayıt özeti (spec 0006 R16): Evrak'tan veya Anasayfa'dan başlatılsın, burada gösterilir. */}
      {evrakOzet && <UretimOzeti ozet={evrakOzet} onClose={() => setEvrakOzet(null)} />}
      {/* Spec 0077 D: kayıt perdesi (zIndex 2000; bildirimler 99999 ile üstünde kalır). */}
      <KayitPerdesi acik={perdeAcik} durum={kayitDurumu} logo={LOGO} />
      {/* Global bildirim (toast) */}
      {toast && (
        <div style={{
          position: "fixed", top: 20, left: "50%", transform: "translateX(-50%)", zIndex: 99999,
          background: toast.type === "err" ? "var(--red600, #dc2626)" : "var(--grn600, #16a34a)", color: "#fff",
          padding: "13px 26px", borderRadius: 10, fontSize: 14, fontWeight: 700,
          boxShadow: "0 6px 24px rgba(0,0,0,.22)", display: "flex", alignItems: "center", gap: 10,
          animation: "toastIn .25s ease",
        }}>
          <span style={{ fontSize: 16 }}>{toast.type === "err" ? "⚠" : "✓"}</span>
          {toast.text}
        </div>
      )}
      <style>{`@keyframes toastIn { from { opacity: 0; transform: translateX(-50%) translateY(-12px); } to { opacity: 1; transform: translateX(-50%) translateY(0); } }`}</style>

      {/* Tray "Çıkış Yap" onayı — uygulamanın kendi tasarımıyla */}
      {confirmQuit && (
        <ConfirmDialog
          title="Çıkış Yap"
          icon="close"
          message="Altunmak CRM'den çıkmak istediğinize emin misiniz? Sunucu modunda çalışıyorsanız diğer kullanıcılar bağlantıyı kaybeder."
          confirmLabel="Çıkış Yap" confirmIcon="close"
          onConfirm={() => window.appControl?.quit?.()}
          onCancel={() => setConfirmQuit(false)} />
      )}

      {/* Sidebar */}
      <style>{`
        .nav-btn { transition: all .18s ease; }
        .nav-btn:hover { background: rgba(232,93,26,.10) !important; color: #f0b690 !important; }
        .nav-btn:hover .nav-ico { background: rgba(232,93,26,.18) !important; color: #f0b690 !important; }
      `}</style>
      <div style={{
        width: sidebarDar ? 66 : 236,
        background: "var(--sbGrad, linear-gradient(180deg, #160900 0%, #1f0d02 55%, #281104 100%))",
        display: "flex", flexDirection: "column", flexShrink: 0,
        borderRight: "1px solid var(--sbBorder, rgba(232,93,26,.16))",
        boxShadow: "var(--sbShadow, 6px 0 28px rgba(0,0,0,.30))",
        position: "relative", transition: "width .22s ease", overflow: "hidden",
      }}>
        {/* Üst ışık çizgisi */}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: "linear-gradient(90deg, transparent, #e85d1a, transparent)", opacity: .7 }} />

        {/* Logo alanı (daralt modunda gizli; aç/kapat düğmesi artık altta versiyon yanında) */}
        {!sidebarDar && (
          <div style={{ padding: "26px 18px 20px", borderBottom: "1px solid rgba(232,93,26,.12)", display: "flex", justifyContent: "center" }}>
            <div style={{
              background: "linear-gradient(180deg, #ffffff, #f6f1ec)",
              borderRadius: 12, padding: "12px 16px", flex: 1, minWidth: 0,
              display: "flex", justifyContent: "center",
              boxShadow: "0 8px 28px rgba(0,0,0,.40), inset 0 1px 0 rgba(255,255,255,.95)",
            }}>
              <img src={LOGO} alt="Altuntaş Makina" style={{ width: "100%", maxHeight: 42, objectFit: "contain" }} />
            </div>
          </div>
        )}

        {/* Menü */}
        <div style={{ padding: "12px 12px 0", display: sidebarDar ? "none" : "block" }}>
          <GlobalSearch
            customers={liveCustomers} teklifler={liveTeklifler} dealers={liveDealers} stock={liveStock}
            yedekParcaSatislar={liveYedekParcaSatislar} parts={liveParts} partSales={livePartSales}
            services={liveServices} notes={liveNotes} uretimFormlari={liveUretimFormlari} dosyalar={dosyalar} calisanlar={liveCalisanlar}
            allowedTabs={visibleTabs.map(t => t.id)}
            onOpenCustomer={(id, servisId = null, kalipId = null) => { setCustReturnTab(null); setCustFilter("all"); setOdakServisId(servisId); setOdakKalipId(kalipId); setOdakGorusmeId(null); setOdakTaksitId(null); setOdakOdemeId(null); setOdakNonce(n => n + 1); setCustDetailId(id); setTab("customers"); }}
            onOpenDoc={(id) => { setDocOpenId(id); setTab("evrak"); }}
            onOpenDealer={(id) => { setDealerOpenId(id); setDealerFilter("all"); setTab("dealers"); }}
            onGoStock={() => { setStockDefaultSubTab("makina"); setTab("stock"); }}
            onGoYedekParca={(id) => { setStockDefaultSubTab("yedeksatis"); setYpOpenId(id); setTab("stock"); }}
            onGoNotes={() => setTab("notes")}
            onGoUretim={() => { setStockDefaultSubTab("uretim"); setTab("stock"); }}
            onGoCalisanlar={() => { setSettingsTab("calisanlar"); setTab("settings"); }}
            kalipDefs={liveKalipDefs}
            onGoKatalog={(a) => { setKatalogAcilis(o => ({ ...a, no: (o?.no || 0) + 1 })); setSettingsTab(a.panel); setTab("settings"); }}
            // Spec 0026 (C9, R22): gider ve kasa kapısı App'in giderYetki / kasaYetki değerleri; diziler yalnız yetkiyle,
            // ham (ödeme uygulanmamış, X7) ve canlı (R12).
            giderYetki={giderYetki} kasaYetki={kasaYetki}
            giderler={giderYetki ? liveGiderler : []} giderTurleri={giderYetki ? giderTurleri : []} tedarikciler={giderYetki ? liveTedarikciler : []}
            giderTanimlari={giderYetki ? canliGiderTanimlari : []} uretimPartileri={maliyetYetki ? liveUretimPartileri : []} maliyetYetki={maliyetYetki}
            kasaHesaplari={kasaYetki ? canliKasaHesaplari : []} cekler={kasaYetki ? cekler : []} yururlukAy={appSettings.giderAyarlari?.yururlukAy || null}
            onGoGider={giderYetki ? (a) => { setGiderOdemeFiltresi(""); setGiderAcilis(o => ({ ...a, no: (o?.no || 0) + 1 })); setTab("gider"); } : null}
            onGoGiderTanim={giderYetki ? () => { setSettingsTab("gidertanim"); setTab("settings"); } : null}
            onGoKasa={kasaYetki ? (a) => { setKasaAcilis(o => ({ ...a, no: (o?.no || 0) + 1 })); setTab("kasa"); } : null}
            onGoMaliyet={maliyetYetki ? (a) => { setMaliyetAcilis(o => ({ ...a, no: (o?.no || 0) + 1 })); setTab("maliyet"); } : null}
          />
        </div>
        <nav className="sb-scroll" style={{ padding: sidebarDar ? "16px 8px" : "16px 12px", flex: 1, overflowY: "auto" }}>
          {(() => {
            // Spec 0043: menü düğmesi tek tanım; grup çocukları da aynı tıklama yolunu (Notlar taslak koruması, R10) kullanır.
            const navDugmesi = (t, cocuk = false) => {
              const active = tab === t.id;
              const ikon = cocuk ? 26 : 30;
              return (
              <button key={t.id} className="nav-btn" title={sidebarDar ? t.label : undefined} aria-current={active ? "page" : undefined} onClick={() => {
                const go = () => { if (t.id === "customers") { setCustFilter("all"); setCustDetailId(null); } if (t.id === "dealers") setDealerFilter("all"); if (t.id === "stock") setStockDefaultSubTab("makina"); setTab(t.id); };
                if (tab === "notes" && t.id !== "notes" && notesRef.current) notesRef.current.guardNavigation(go);
                else go();
              }} style={{
                display: "flex", alignItems: "center", gap: sidebarDar ? 0 : (cocuk ? 10 : 12), width: "100%", padding: sidebarDar ? "10px 0" : (cocuk ? "8px 10px" : "10px 12px"),
                justifyContent: sidebarDar ? "center" : "flex-start",
                background: active ? "linear-gradient(90deg, rgba(232,93,26,.26), rgba(232,93,26,.04))" : "transparent",
                border: "none",
                borderLeft: active && !sidebarDar ? "3px solid #e85d1a" : "3px solid transparent",
                borderRadius: cocuk ? 9 : 10, cursor: "pointer",
                color: active ? "#ff9d5c" : "var(--sbTxt, #a3846f)",
                fontWeight: active ? 700 : 500, fontSize: cocuk ? 13 : 13.5, marginBottom: cocuk ? 4 : 5, textAlign: "left",
                boxShadow: active ? "inset 0 1px 0 rgba(255,255,255,.06)" : "none",
              }}>
                <span className="nav-ico" style={{
                  position: "relative",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  width: ikon, height: ikon, borderRadius: cocuk ? 7 : 8, transition: "all .18s ease", flexShrink: 0,
                  background: active ? "rgba(232,93,26,.24)" : "rgba(255,255,255,.045)",
                  color: active ? "#ff9d5c" : "var(--sbIco, #8d6f5c)",
                }}>
                  <Icon name={t.icon} size={cocuk ? 14 : 15} />
                  {/* Daraltılmış menüde etiket görünmez → rozet yerine küçük nokta */}
                  {t.id === "servis" && yeniServisSayisi > 0 && sidebarDar && (
                    <span style={{ position: "absolute", top: -2, right: -2, width: 9, height: 9, borderRadius: "50%", background: "#e85d1a", boxShadow: "0 0 0 2px #1a0f08" }} />
                  )}
                </span>
                {!sidebarDar && t.label}
                {t.id === "servis" && yeniServisSayisi > 0 && !sidebarDar && (
                  <span style={{ marginLeft: "auto", minWidth: 18, height: 18, padding: "0 5px", borderRadius: 999, background: "#e85d1a", color: "#fff", fontSize: 11, fontWeight: 800, display: "grid", placeItems: "center", fontVariantNumeric: "tabular-nums" }}>{yeniServisSayisi > 99 ? "99+" : yeniServisSayisi}</span>
                )}
              </button>
              );
            };
            return menuSatirlariListe.map(satir => {
              if (satir.tur === "sekme") return navDugmesi(satir.sekme);
              // Spec 0043: grup başlığı yalnız açar kapar (R5), ekran açmaz; kapalıyken içindeki ekran açıksa etkin görünür (R6).
              const g = satir.grup;
              const icerde = satir.cocuklar.some(c => c.id === tab);
              const etkin = !maliAcik && icerde;
              const vurgu = maliAcik && icerde;
              return (
                <div key={`grup-${g.id}`}>
                  <button type="button" className="nav-btn" data-testid={`menu-grup-${g.id}`} aria-expanded={maliAcik} aria-controls={`menu-grup-${g.id}-liste`}
                    onClick={() => maliAcikYaz(!maliAcik)} style={{
                      display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "10px 12px", justifyContent: "flex-start",
                      background: etkin ? "linear-gradient(90deg, rgba(232,93,26,.26), rgba(232,93,26,.04))" : "transparent",
                      border: "none", borderLeft: etkin ? "3px solid #e85d1a" : "3px solid transparent", borderRadius: 10, cursor: "pointer",
                      color: etkin ? "#ff9d5c" : vurgu ? "#e8a878" : "var(--sbTxt, #a3846f)",
                      fontWeight: etkin ? 700 : 600, fontSize: 13.5, marginBottom: 5, textAlign: "left",
                      boxShadow: etkin ? "inset 0 1px 0 rgba(255,255,255,.06)" : "none",
                    }}>
                    <span className="nav-ico" style={{
                      display: "flex", alignItems: "center", justifyContent: "center", width: 30, height: 30, borderRadius: 8, transition: "all .18s ease", flexShrink: 0,
                      background: etkin ? "rgba(232,93,26,.24)" : vurgu ? "rgba(232,93,26,.14)" : "rgba(255,255,255,.045)",
                      color: etkin ? "#ff9d5c" : vurgu ? "#e8a878" : "var(--sbIco, #8d6f5c)",
                    }}>
                      <Icon name={g.icon} size={15} />
                    </span>
                    <span style={{ flex: 1 }}>{g.label}</span>
                    <span aria-hidden="true" style={{ display: "flex", opacity: .8 }}><Icon name={maliAcik ? "chevronDown" : "chevronRight"} size={14} /></span>
                  </button>
                  {maliAcik && (
                    <div id={`menu-grup-${g.id}-liste`} role="group" aria-label={g.label}
                      style={{ marginLeft: 26, paddingLeft: 8, borderLeft: "1px solid rgba(232,93,26,.22)", marginBottom: 5 }}>
                      {satir.cocuklar.map(c => navDugmesi(c, true))}
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </nav>

        {/* Alt bilgi — daralt/genişlet düğmesi versiyon numarasının yanında */}
        {sidebarDar ? (
          <div style={{ padding: "14px 8px", borderTop: "1px solid rgba(232,93,26,.12)", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <button onClick={toggleSidebar} title="Menüyü genişlet"
              style={{ width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(232,93,26,.25)", background: "rgba(232,93,26,.13)", color: "#e8a878", cursor: "pointer", fontSize: 15, lineHeight: 1, display: "grid", placeItems: "center" }}>
              »
            </button>
            {serverMode === "active" && (
              <span title={serverOnline ? "Sunucu bağlı" : "Sunucu kapalı"} style={{ width: 9, height: 9, borderRadius: "50%", background: serverOnline ? "#34d399" : "#f87171", boxShadow: serverOnline ? "0 0 0 3px rgba(52,211,153,.20)" : "0 0 0 3px rgba(248,113,113,.20)" }} />
            )}
          </div>
        ) : (
        <div style={{ padding: "16px 12px", borderTop: "1px solid rgba(232,93,26,.12)", fontSize: 11, color: "#7d614e", textAlign: "center", letterSpacing: .6 }}>
          <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", minHeight: 30 }}>
            <button onClick={toggleSidebar} title="Menüyü daralt"
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(232,93,26,.25)", background: "rgba(232,93,26,.13)", color: "#e8a878", cursor: "pointer", fontSize: 15, lineHeight: 1, display: "grid", placeItems: "center" }}>
              «
            </button>
            {appVersion && <span>{`v${appVersion}`}</span>}
          </div>
          {serverMode === "active" && (
            <div style={{ marginTop: 10, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "5px 10px", borderRadius: 7, background: serverOnline ? "rgba(52,211,153,.13)" : "rgba(248,113,113,.13)", border: `1px solid ${serverOnline ? "rgba(52,211,153,.28)" : "rgba(248,113,113,.28)"}` }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: serverOnline ? "#34d399" : "#f87171", flexShrink: 0, boxShadow: serverOnline ? "0 0 0 2px rgba(52,211,153,.22)" : "0 0 0 2px rgba(248,113,113,.22)" }} />
              <span style={{ color: serverOnline ? "var(--grnBr2, #6ee7b7)" : "#fca5a5", fontWeight: 600 }}>
                {serverOnline ? "Sunucu bağlı" : "Sunucu kapalı"}
              </span>
              {serverOnline && (serverKonumEtiketi({ viaTailscale: serverViaTailscale, sameLan }) === "tailscale" ? (
                <span title="Sunucuya internet üzerinden (Tailscale) bağlısınız" style={{ fontSize: 10, fontWeight: 700, color: "#f0a36a", background: "rgba(232,93,26,.18)", border: "1px solid rgba(232,93,26,.35)", borderRadius: 5, padding: "1px 6px", whiteSpace: "nowrap" }}>Tailscale</span>
              ) : (
                <span title={serverViaTailscale ? "Aynı ağdasınız; Tailscale adresiyle bağlısınız ama trafik yerel ağdan gidiyor" : "Sunucuya fabrika içi yerel ağdan bağlısınız"} style={{ fontSize: 10, fontWeight: 700, color: "#c99a76", background: "rgba(232,93,26,.10)", border: "1px solid rgba(232,93,26,.22)", borderRadius: 5, padding: "1px 6px", whiteSpace: "nowrap" }}>Yerel Ağ</span>
              ))}
            </div>
          )}
          {serverMode === "active" && (
            <button onClick={async () => {
              await window.appServer?.logout();
              setServerMode("login");
            }} style={{ display: "block", width: "100%", marginTop: 8, padding: "7px 0", background: "rgba(232,93,26,.13)", border: "1px solid rgba(232,93,26,.25)", borderRadius: 7, color: "#bd8257", fontSize: 11, cursor: "pointer", letterSpacing: .5 }}>
              Çıkış Yap
            </button>
          )}
        </div>
        )}
      </div>

      {/* İçerik kolonu: güncelleme şeridi (yalnız içeriğin üstünde, sidebar tam yükseklikte kalır) + ana içerik */}
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
      {updBannerGorunur && (
        <div style={{
          display: "flex", alignItems: "center", gap: 14, flexShrink: 0,
          background: "linear-gradient(90deg, var(--brand, #e85d1a), #f59e0b)", color: "#fff",
          padding: "10px 20px", fontSize: 13.5, fontWeight: 600,
          boxShadow: "0 2px 10px rgba(0,0,0,.18)", zIndex: 50,
        }}>
          <Icon name="download" size={17} />
          {appUpd.state === "available" && (
            <>
              <span style={{ flex: 1 }}>
                Yeni sürüm <b>v{appUpd.latest}</b> yayınlandı{appVersion ? ` (kurulu: v${appVersion})` : ""}. Güncellemek için tıklayın, verileriniz korunur.
              </span>
              <button onClick={startAppUpdate} style={{ background: "var(--surface, #ffffff)", color: "var(--orTx, #c2410c)", border: "none", borderRadius: 8, padding: "7px 16px", fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
                Güncelle
              </button>
              <button onClick={() => setUpdDismissed(appUpd.latest)} title="Daha sonra" style={{ background: "rgba(255,255,255,.18)", color: "#fff", border: "1px solid rgba(255,255,255,.4)", borderRadius: 8, padding: "7px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                Daha Sonra
              </button>
            </>
          )}
          {appUpd.state === "downloading" && (
            <span style={{ flex: 1, display: "flex", alignItems: "center", gap: 12 }}>
              Yeni sürüm indiriliyor... %{appUpd.progress}
              <span style={{ flex: 1, maxWidth: 260, height: 7, background: "rgba(255,255,255,.3)", borderRadius: 6, overflow: "hidden" }}>
                <span style={{ display: "block", height: 7, width: `${appUpd.progress}%`, background: "var(--surface, #ffffff)", borderRadius: 6, transition: "width .3s" }} />
              </span>
            </span>
          )}
          {appUpd.state === "downloaded" && (
            <span style={{ flex: 1 }}>Güncelleme indirildi, uygulama birazdan yeniden başlatılacak...</span>
          )}
        </div>
      )}

      {/* Main */}
      <div style={{ flex: 1, overflow: "auto", padding: 28 }}>
        {readOnly && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--ambBg2, #fef3c7)", border: "1.5px solid #f59e0b", borderRadius: 10, padding: "12px 16px", marginBottom: 20 }}>
            <span style={{ fontSize: 18 }}>⚠️</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--amb800, #92400e)" }}>Sunucuya bağlanılamıyor, salt okunur mod</div>
              <div style={{ fontSize: 12, color: "#a16207", marginTop: 2 }}>Veriler son başarılı bağlantıdan gösteriliyor, değişiklik yapılamaz. Bağlantı kurulunca bu uyarı kendiliğinden kalkar.</div>
            </div>
          </div>
        )}
        {activeTab === "dashboard" && <Dashboard iadeler={liveIadeler} customers={liveCustomers} dealers={liveDealers} services={liveServices} stock={liveStock} uretimPartileri={liveUretimPartileri} partSales={livePartSales} yedekParcaSatislar={liveYedekParcaSatislar} parts={liveParts} payments={livePayments} rates={rates} ratesErr={ratesErr} factory={factory} onGoStock={() => setTab("stock")} onGoCustomers={() => { setCustFilter("all"); setCustDetailId(null); setTab("customers"); }} onGoDealers={() => { setDealerFilter("all"); setTab("dealers"); }} onGoDealerDebtors={() => { setDealerFilter("borclu"); setTab("dealers"); }} onGoExpired={() => { setCustFilter("warranty"); setCustDetailId(null); setTab("customers"); }} onGoDebtors={() => { setCustFilter("debt"); setCustDetailId(null); setTab("customers"); }} onGoCustomerDetail={(id, odak = {}) => { setCustReturnTab("dashboard"); setCustFilter("all"); setOdakServisId(odak.servisId ?? null); setOdakKalipId(odak.kalipId ?? null); setOdakGorusmeId(odak.gorusmeId ?? null); setOdakTaksitId(odak.taksitId ?? null); setOdakOdemeId(odak.odemeId ?? null); setOdakNonce(n => n + 1); setCustDetailId(id); setTab("customers"); }} onGoYedekParca={(id) => { setStockDefaultSubTab("yedeksatis"); setYpOpenId(id); setTab("stock"); }} onGoWarrantyActive={() => { setCustFilter("warranty-active"); setCustDetailId(null); setTab("customers"); }} onGoSerialPending={() => { setCustFilter("serial-pending"); setCustDetailId(null); setTab("customers"); }} teklifler={visibleTabs.some(t => t.id === "evrak") ? liveTeklifler : []} onEvrakKaydet={evrakKaydet} onDismissTeklif={handleDismissTeklif} serverPermissions={effectivePermissions} uretimFormlari={liveUretimFormlari} gorusmeler={gorusmeler} setGorusmeler={setGorusmeler} teklifTakipGun={appSettings.teklifTakipGun ?? 7} kdvRates={appSettings.kdvRates} onOpenTeklif={visibleTabs.some(t => t.id === "evrak") ? (id) => { setDocOpenId(id); setTab("evrak"); } : null} onDismissTakip={(t) => setTeklifler(p => p.map(x => x.id === t.id ? { ...x, takipKapali: true } : x))} onGoUretim={() => { setStockDefaultSubTab("uretim"); setTab("stock"); }}
          giderYetki={giderYetki} giderler={giderYetki ? giderlerOdemeli : []} giderTurleri={giderYetki ? giderTurleri : []}
          hesapHareketleri={giderYetki ? canliHareketler : []} setHesapHareketleri={giderYetki ? hareketYazici : null} kasaHesaplari={kasaYetki ? canliKasaHesaplari : []} kasaYetki={kasaYetki} cekler={kasaYetki ? ceklerBagli : []} setCekler={kasaYetki ? setCekler : null}
          tedarikciler={giderYetki ? liveTedarikciler : []} giderAyarlari={giderYetki ? appSettings.giderAyarlari : {}}
          vergiDonemleri={karVergiYetki ? liveVergiDonemleri : null}
          temettuStopajlari={kasaYetki ? canliHareketler : null} ortaklar={kasaYetki ? ortaklar : []}
          onGoGiderHatirlatma={giderYetki ? () => { setGiderAcilis(null); setGiderOdemeFiltresi("hatirlatma"); setTab("gider"); } : null} />}
        {activeTab === "customers" && <Customers malzemeler={liveMalzemeler} customers={liveCustomers} setCustomers={setCustomers} services={liveServices} setServices={setServices} dealers={liveDealers} models={allModels} factory={factory} geoData={geoData} loadingGeo={loadingGeo} stock={liveStock} setStock={setStock} partSales={livePartSales} setPartSales={setPartSales} yedekParcaSatislar={liveYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar} parts={liveParts} payments={livePayments} setPayments={setPayments} gorusmeler={gorusmeler} setGorusmeler={setGorusmeler} dosyalar={dosyalar} setDosyalar={setDosyalar} dosyaCevrimdisi={serverMode === "active" && !serverOnline} partStock={partStock} setPartStock={setPartStock} partStockLog={partStockLog} setPartStockLog={setPartStockLog} initialFilter={custFilter} initialDetailId={custDetailId} kalipDefs={liveKalipDefs} partTypeDefs={livePartTypeDefs} calisanlar={liveCalisanlar} showToast={showToast} kdvRates={appSettings.kdvRates} appSettings={appSettings} focusServiceId={odakServisId} focusKalipId={odakKalipId} focusGorusmeId={odakGorusmeId} focusTaksitId={odakTaksitId} focusOdemeId={odakOdemeId} focusNonce={odakNonce} onDetailClosed={() => { setCustDetailId(null); setOdakServisId(null); setOdakKalipId(null); setOdakGorusmeId(null); setOdakTaksitId(null); setOdakOdemeId(null); if (custReturnTab) { setTab(custReturnTab); setCustReturnTab(null); } }} openNewPrefill={custNewPrefill} onCustomerLinked={handleCustomerLinked} onPrefillConsumed={() => setCustNewPrefill(null)} serverPermissions={effectivePermissions} onGoYedekParca={(id) => { setStockDefaultSubTab("yedeksatis"); setYpOpenId(id); setTab("stock"); }} giderYetki={giderYetki} uretimPartileri={giderYetki ? liveUretimPartileri : []} uretimFormlari={liveUretimFormlari} rates={rates} ratesErr={ratesErr} kasaHesaplari={tahsilatHesapYetki ? canliKasaHesaplari : []} tahsilatHesapYetki={tahsilatHesapYetki} tahsilatHesapVarsayilan={tahsilatHesapYetki ? tahsilatHesapVarsayilan : null} cekler={ceklerBagli} setCekler={setCekler} aktifKullanici={savedUsername} iadeler={liveIadeler} setIadeler={setIadeler} iadeHareketleri={canliHareketler} iadeKasa={iadeKasa} />}
        {activeTab === "dealers" && <SimpleDealers aktifKullanici={savedUsername} malzemeler={liveMalzemeler} appSettings={appSettings} dealers={liveDealers} setDealers={setDealers} factory={factory} setFactory={setFactory} geoData={geoData} loadingGeo={loadingGeo} services={liveServices} customers={liveCustomers} setServices={setServices} setCustomers={setCustomers} dosyalar={dosyalar} setDosyalar={setDosyalar} dosyaCevrimdisi={serverMode === "active" && !serverOnline} kdvRates={appSettings.kdvRates} initialFilter={dealerFilter} onGoCustomerDetail={(id, odak = {}) => { setCustReturnTab("dealers"); setCustFilter("all"); setOdakServisId(odak.servisId ?? null); setOdakKalipId(odak.kalipId ?? null); setOdakGorusmeId(null); setOdakTaksitId(null); setOdakOdemeId(null); setOdakNonce(n => n + 1); setCustDetailId(id); setTab("customers"); }} showToast={showToast} serverPermissions={effectivePermissions} canEditFactory={serverMode !== "active"} openDetailId={dealerOpenId} onOpenDetailConsumed={() => setDealerOpenId(null)} yedekParcaSatislar={liveYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar} parts={liveParts} partStock={partStock} setPartStock={setPartStock} setPartStockLog={setPartStockLog} calisanlar={liveCalisanlar} onGoYedekParca={(id) => { setStockDefaultSubTab("yedeksatis"); setYpOpenId(id); setTab("stock"); }} partSales={livePartSales} setPartSales={setPartSales} krediKartiKomisyonlari={appSettings.krediKartiKomisyonlari} kalipDefs={liveKalipDefs} kasaHesaplari={tahsilatHesapYetki ? canliKasaHesaplari : null} tahsilatHesapVarsayilan={tahsilatHesapYetki ? tahsilatHesapVarsayilan : null} />}
        {activeTab === "stock"     && <Stock malzemeler={liveMalzemeler} factory={factory} iadeler={liveIadeler} stock={liveStock} setStock={setStock} models={allModels} aktifKullanici={savedUsername} showToast={showToast} parts={liveParts} rawParts={parts} partStock={partStock} setPartStock={setPartStock} partStockLog={partStockLog} setPartStockLog={setPartStockLog} appSettings={appSettings} setAppSettings={setAppSettings} customers={liveCustomers} setCustomers={setCustomers} kalipDefs={liveKalipDefs} uretimFormlari={liveUretimFormlari} setUretimFormlari={setUretimFormlari} services={liveServices} partSales={livePartSales} setPartSales={setPartSales} yedekParcaSatislar={liveYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar} dealers={liveDealers} kdvRates={appSettings.kdvRates} calisanlar={liveCalisanlar} geoData={geoData} loadingGeo={loadingGeo} serverPermissions={effectivePermissions} defaultSubTab={stockDefaultSubTab} yedekOdakId={ypOpenId} onYedekOdakConsumed={() => setYpOpenId(null)} copMusteriler={copMusteriler} uretimPartileri={liveUretimPartileri} giderYetki={giderYetki} tedarikciler={liveTedarikciler} rawTedarikciler={tedarikciler} standardModels={standardModels} customModels={liveCustomModels} kasaHesaplari={tahsilatHesapYetki ? canliKasaHesaplari : null} tahsilatHesapVarsayilan={tahsilatHesapYetki ? tahsilatHesapVarsayilan : null} />}
        {activeTab === "finance"   && <Finance   customers={liveCustomers} services={liveServices} dealers={liveDealers} partSales={livePartSales} yedekParcaSatislar={liveYedekParcaSatislar} factory={factory} kdvRates={appSettings.kdvRates} rates={rates} payments={livePayments} teklifler={liveTeklifler} serverPermissions={effectivePermissions} giderYetki={giderYetki} giderler={giderler} giderTurleri={giderTurleri} giderYururlukAy={appSettings.giderAyarlari?.yururlukAy || null}
          giderKasaRaporVerisi={giderKasaRaporVerisi} kasaYetki={kasaYetki} digerGelirler={digerGelirler} gelirTurleri={gelirTurleri} iadeler={iadeler} />}
        {activeTab === "gider"     && !giderYetki && <GiderPerdesi />}
        {activeTab === "gider"     && giderYetki && <Giderler aktifKullanici={savedUsername} giderler={giderler} setGiderler={setGiderler} giderTanimlari={canliGiderTanimlari} setGiderTanimlari={setGiderTanimlari}
          giderTurleri={giderTurleri} tedarikciler={liveTedarikciler} setTedarikciler={setTedarikciler} parts={parts} malzemeler={malzemeler}
          calisanlar={liveCalisanlar} stock={liveStock} customers={liveCustomers} standardModels={standardModels} customModels={liveCustomModels}
          appSettings={appSettings} kdvRates={appSettings.kdvRates} factory={factory} rates={rates} ratesErr={ratesErr} serverPermissions={effectivePermissions} showToast={showToast}
          satisVerisi={giderSatisVerisi} key={`gider-${giderOdemeFiltresi}-${giderAcilis?.no || 0}`} baslangicOdemeFiltresi={giderOdemeFiltresi}
          baslangicGorunum={giderAcilis?.gorunum || "rapor"} baslangicAy={giderAcilis?.ay || null} baslangicKalemFiltresi={giderAcilis?.kalemFiltresi || null}
          hesapHareketleri={odemeHareketleri} setHesapHareketleri={hareketYazici} hareketBolumuYok={!hareketBolumuVar} kasaHesaplari={kasaYetki ? canliKasaHesaplari : []} kasaYetki={kasaYetki}
          cekler={kasaYetki ? ceklerBagli : []} setCekler={kasaYetki ? setCekler : null} payments={kasaYetki ? livePayments : []}
          giderKasaRaporVerisi={giderKasaRaporVerisi}
          digerGelirler={digerGelirler} setDigerGelirler={setDigerGelirler} gelirTurleri={gelirTurleri}
          vergiDonemleri={liveVergiDonemleri} onGoKarVergi={karVergiYetki ? (donemId) => { setKarVergiAcilis(o => ({ donemId, no: (o?.no || 0) + 1 })); setTab("karvergi"); } : null} /* spec 0178 R19, Karar 40 */ />}
        {activeTab === "kasa"      && kasaYetki && <Kasa iadeler={liveIadeler} ortaklar={ortaklar} vergiAyarlari={appSettings.vergiAyarlari} aktifKullanici={savedUsername} rates={rates} ratesErr={ratesErr} kasaHesaplari={canliKasaHesaplari} hamKasaHesaplari={kasaHesaplari} setKasaHesaplari={setKasaHesaplari} hesapHareketleri={canliHareketler} setHesapHareketleri={hareketYazici}
          payments={livePayments} customers={liveCustomers} giderler={giderlerOdemeli} giderTurleri={giderTurleri} tedarikciler={liveTedarikciler} tumTedarikciler={tedarikciler} serverPermissions={effectivePermissions} showToast={showToast}
          calisanlar={calisanlar} yururlukAy={appSettings.giderAyarlari?.yururlukAy || null}
          cekler={cekler} setCekler={setCekler} giderAyarlari={appSettings.giderAyarlari || {}}
          services={liveServices} setServices={setServices} partSales={livePartSales} setPartSales={setPartSales} yedekParcaSatislar={liveYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar}
          dealers={liveDealers} factory={factory} kdvRates={appSettings.kdvRates} giderKasaRaporVerisi={giderKasaRaporVerisi}
          kasaKapsamDisi={kasaKapsamDisi} setKasaKapsamDisi={setKasaKapsamDisi} setPayments={setPayments}
          key={`kasa-${kasaAcilis?.no || 0}`} baslangicGorunum={kasaAcilis?.gorunum || "hesaplar"} baslangicHesapId={kasaAcilis?.hesapId ?? null} baslangicCekYon={kasaAcilis?.cekYon || null} />}
        {activeTab === "maliyet"   && maliyetYetki && <MakinaMaliyeti aktifKullanici={savedUsername} giderler={liveGiderler} giderTurleri={giderTurleri} setGiderTurleri={setGiderTurleri}
          tedarikciler={liveTedarikciler} stock={liveStock} customers={liveCustomers} partStockLog={partStockLog} parts={liveParts} malzemeler={liveMalzemeler}
          standardModels={standardModels} customModels={liveCustomModels} setStandardModels={setStandardModels} setCustomModels={setCustomModels}
          uretimPartileri={liveUretimPartileri} setUretimPartileri={setUretimPartileri} appSettings={appSettings} setAppSettings={setAppSettings} rates={rates}
          tumMusteriler={customers} serverPermissions={effectivePermissions} showToast={showToast} iadeler={liveIadeler}
          key={`maliyet-${maliyetAcilis?.no || 0}`} baslangicGorunum={maliyetAcilis?.gorunum || "modeller"} />}
        {activeTab === "karvergi"  && karVergiYetki && <KarVergi key={`karvergi-${karVergiAcilis?.no || 0}`} baslangicDonemId={karVergiAcilis?.donemId ?? null}
          setGiderler={setGiderler} setHesapHareketleri={hareketYazici} kasaHesaplari={kasaYetki ? canliKasaHesaplari : null} /* spec 0178 R7/2, Karar 39 */
          aktifKullanici={savedUsername} vergiDonemleri={liveVergiDonemleri} setVergiDonemleri={setVergiDonemleri}
          customers={liveCustomers} services={liveServices} partSales={livePartSales} payments={livePayments} teklifler={liveTeklifler} dealers={liveDealers} yedekParcaSatislar={liveYedekParcaSatislar}
          giderler={liveGiderler} giderTurleri={giderTurleri} tedarikciler={liveTedarikciler} stock={liveStock} hesapHareketleri={canliHareketler || []}
          digerGelirler={digerGelirler} gelirTurleri={gelirTurleri} iadeler={iadeler}
          factory={factory} appSettings={appSettings} serverPermissions={effectivePermissions} showToast={showToast} />}
        {activeTab === "analiz"    && <Analiz    customers={liveCustomers} services={liveServices} partSales={livePartSales} yedekParcaSatislar={liveYedekParcaSatislar} parts={liveParts} dealers={liveDealers} appSettings={appSettings} />}
        {activeTab === "notes"     && <Notes ref={notesRef} notes={liveNotes} setNotes={setNotes} showToast={showToast} serverPermissions={effectivePermissions} aktifKullanici={savedUsername} />}
        {activeTab === "evrak"     && <Documents aktifKullanici={savedUsername} malzemeler={liveMalzemeler} dealers={liveDealers} yedekParcaSatislar={liveYedekParcaSatislar} teklifler={teklifler} setTeklifler={setTeklifler} faturalar={faturalar} setFaturalar={setFaturalar} customers={liveCustomers} partSales={livePartSales} allModels={allModels} factory={factory} appSettings={appSettings} showToast={showToast} kalipDefs={liveKalipDefs} parts={liveParts} geoData={geoData} loadingGeo={loadingGeo} onEvrakKaydet={evrakKaydet} serverPermissions={effectivePermissions} openDocId={docOpenId} onDocOpenConsumed={() => setDocOpenId(null)} />}
        {activeTab === "servis"    && <ServisPanosu malzemeler={liveMalzemeler} kasaHesaplari={tahsilatHesapYetki ? canliKasaHesaplari : null} tahsilatHesapVarsayilan={tahsilatHesapYetki ? tahsilatHesapVarsayilan : null} services={liveServices} setServices={setServices} customers={liveCustomers} calisanlar={liveCalisanlar} parts={liveParts} dealers={liveDealers} factory={factory} kdvRates={appSettings.kdvRates} geoData={geoData} loadingGeo={loadingGeo} setPartStock={setPartStock} setPartStockLog={setPartStockLog} partStock={partStock} partStockLog={partStockLog} dosyalar={dosyalar} setDosyalar={setDosyalar} dosyaCevrimdisi={serverMode === "active" && !serverOnline} yedekParcaSatislar={liveYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar} kargoYetki={kargoYetki} partSales={livePartSales} setPartSales={setPartSales} kalipYetki={kalipYetki} appSettings={appSettings} showToast={showToast} serverPermissions={effectivePermissions} aktifKullanici={savedUsername} onAyriPencere={window.appServisPano ? () => window.appServisPano.ac() : null} uretimFormlari={liveUretimFormlari} setUretimFormlari={setUretimFormlari} uretimYetki={uretimYetki} partTypeDefs={livePartTypeDefs} />}
        {activeTab === "harita"    && <Harita customers={liveCustomers} dealers={liveDealers} factory={factory} onAyriPencere={window.appHarita ? () => window.appHarita.ac() : null} onFirmaSec={haritadanMusteriAc} baslangicUlke={haritaUlke} baslangicIl={haritaIl} onDurumChange={haritaDurumChange} onFabrikaKonum={serverMode !== "active" ? (konum) => { setFactory(prev => ({ ...prev, haritaKonum: konum })); showToast("Fabrika pin konumu kaydedildi."); } : null} />}
        {activeTab === "settings"  && <Settings  katalogAcilis={katalogAcilis} aktifKullanici={savedUsername} initialTab={settingsTab} onInitialTabConsumed={() => setSettingsTab(null)} customers={liveCustomers} services={liveServices} dealers={liveDealers} stock={liveStock} setStock={setStock} setCustomers={setCustomers} setServices={setServices} setDealers={setDealers} version={appVersion} appSettings={appSettings} setAppSettings={setAppSettings} customModels={liveCustomModels} setCustomModels={setCustomModels} standardModels={standardModels} setStandardModels={setStandardModels} factory={factory} setFactory={setFactory} kalipDefs={liveKalipDefs} setKalipDefs={setKalipDefs} partTypeDefs={livePartTypeDefs} setPartTypeDefs={setPartTypeDefs} rawPartTypeDefs={partTypeDefs} calisanlar={liveCalisanlar} setCalisanlar={setCalisanlar} rawCalisanlar={calisanlar} notes={liveNotes} setNotes={setNotes} parts={liveParts} setParts={setParts} partSales={livePartSales} setPartSales={setPartSales} payments={livePayments} setPayments={setPayments} partStock={partStock} setPartStock={setPartStock} partStockLog={partStockLog} setPartStockLog={setPartStockLog} showToast={showToast} rawCustomers={customers} rawServices={services} rawDealers={dealers} rawStock={stock} rawNotes={notes} rawParts={parts} rawPartSales={partSales} rawPayments={payments} rawKalipDefs={kalipDefs} rawCustomModels={customModels} rawTeklifler={teklifler} setTeklifler={setTeklifler} faturalar={faturalar} setFaturalar={setFaturalar} rawFaturalar={faturalar} rawUretimFormlari={uretimFormlari} setUretimFormlari={setUretimFormlari} rawGorusmeler={gorusmeler} setGorusmeler={setGorusmeler} rawDosyalar={dosyalar} setDosyalar={setDosyalar} yedekParcaSatislar={liveYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar} rawYedekParcaSatislar={yedekParcaSatislar} serverPermissions={effectivePermissions} giderYetki={giderYetki} giderVeriYetki={giderSekmesi} giderler={liveGiderler} setGiderler={setGiderler} rawGiderler={giderler} giderTanimlari={giderTanimlari} setGiderTanimlari={setGiderTanimlari} giderTurleri={giderTurleri} setGiderTurleri={setGiderTurleri} tedarikciler={tedarikciler} setTedarikciler={setTedarikciler} malzemeler={liveMalzemeler} setMalzemeler={setMalzemeler} rawMalzemeler={malzemeler} vergiDonemleri={vergiDonemleri} setVergiDonemleri={karVergiYetki ? setVergiDonemleri : null} digerGelirler={digerGelirler} setDigerGelirler={setDigerGelirler} gelirTurleri={gelirTurleri} setGelirTurleri={setGelirTurleri} ortaklar={ortaklar} setOrtaklar={setOrtaklar} iadeler={iadeler} setIadeler={setIadeler} rates={rates} ratesErr={ratesErr} uretimPartileri={uretimPartileri} setUretimPartileri={setUretimPartileri} kasaHesaplari={kasaHesaplari} setKasaHesaplari={kasaSekmesi ? setKasaHesaplari : null} kasaKapsamDisi={kasaKapsamDisi} setKasaKapsamDisi={kasaSekmesi ? setKasaKapsamDisi : null} kasaVeriYetki={kasaSekmesi} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri} cekler={cekler} setCekler={setCekler} appUpd={appUpd} onCheckUpdate={checkAppUpdate} onStartUpdate={startAppUpdate} />}
      </div>
      </div>
    </div>
  );
}
