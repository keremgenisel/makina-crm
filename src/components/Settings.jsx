import { useState, useEffect } from "react";
import { parsePermissions, makeCanDo } from "../lib/permissions";
import { withoutDeleted } from "../lib/utils";
import { Icon, LockConflict } from "./ui";
import { ModelsManager } from "./ModelsManager";
import { KalipManager } from "./KalipManager";
import { PartManager } from "./PartManager";
import { CalisanManager } from "./CalisanManager";
import { PartTypeManager } from "./PartTypeManager";
import { KartBolum, Ipucu } from "./tasarim";
import { URETIM_ISARETI_IPUCU } from "../lib/uretimdekiModeller";
import { SettingsApp } from "./settings/SettingsApp";
import { SettingsMusteri } from "./settings/SettingsMusteri";
import { SettingsFiyat } from "./settings/SettingsFiyat";
import { SettingsCinsSira } from "./settings/SettingsCinsSira";
import { SettingsVergi } from "./settings/SettingsVergi";
import { OrtakManager } from "./settings/OrtakManager";
import { SettingsServisPanosu } from "./settings/SettingsServisPanosu";
import { SettingsBackup } from "./settings/SettingsBackup";
import { SettingsSecurity } from "./settings/SettingsSecurity";
import { SettingsServer } from "./settings/SettingsServer";
import { SettingsMail } from "./settings/SettingsMail";
import { SettingsMailTemplates } from "./settings/SettingsMailTemplates";
import { SettingsSentMail } from "./settings/SettingsSentMail";
import { SettingsExport } from "./settings/SettingsExport";
import { SettingsTakip } from "./settings/SettingsTakip";
import { SettingsImport } from "./settings/SettingsImport";
import { SettingsTrash } from "./settings/SettingsTrash";
import { MalzemeManager } from "./MalzemeManager";
import { SettingsMalzemeAktar } from "./settings/SettingsMalzemeAktar";
import { MALZEME_AKTAR_PANEL_ADI } from "../lib/malzemeListesiAktarma";
import { useBugun } from "../hooks/useBugun";
import { SettingsSahipsiz } from "./settings/SettingsSahipsiz";
import { SettingsOptimize } from "./settings/SettingsOptimize";
import { SettingsKdv } from "./settings/SettingsKdv";
import { SettingsKKKomisyon } from "./settings/SettingsKKKomisyon";
import { SettingsCompany } from "./settings/SettingsCompany";
import { SettingsTranslations } from "./settings/SettingsTranslations";
import { SettingsDanger } from "./settings/SettingsDanger";
import { SettingsDocuments } from "./settings/SettingsDocuments";
import { SettingsAuditLog } from "./settings/SettingsAuditLog";
import { SettingsSecurityLog } from "./settings/SettingsSecurityLog";
import { SettingsSecurityStatus } from "./settings/SettingsSecurityStatus";
import { GiderTurManager } from "./settings/GiderTurManager";
import { GelirTurManager } from "./settings/GelirTurManager"; // spec 0170
import { SettingsGiderTanimlari } from "./settings/SettingsGiderTanimlari";
import { useLock } from "../hooks/useLock";
import { useKilitListesi } from "../hooks/useKilitListesi";
import { AYAR_KILITLI, AYAR_SALT_OKUNUR } from "../lib/kilitAlanlari";
import { SettingsGider } from "./settings/SettingsGider";

// Sol menü grupları gen-crm yapısı örnek alınarak düzenlendi: Sunucu artık Güvenlik'ten ayrı kendi
// grubunda (server + kullanıcı/işlem geçmişi); Güvenlik yalnız şifre + güvenlik durumu; firma
// kimliği (bilgiler/çalışanlar/çeviriler) "Firma"da; tanımlar "Katalog" (modeller/parçalar) ve
// "Evrak & Süreçler" (KDV/evrak/takip) olarak bölündü. Görünürlük öğe id'sine göre süzülür
// (visibleGroups), grup adından bağımsız — öğeleri taşımak izinleri etkilemez.
const SETTINGS_GROUPS = [
  { grup: "Uygulama", items: [{ id: "app", label: "Uygulama", icon: "settings" }, { id: "musteri", label: "Müşteri Görünümü", icon: "customers" }, { id: "servispano", label: "Servis ve Kargo Panosu", icon: "service" }] },
  { grup: "Firma", items: [{ id: "company", label: "Firma Bilgileri", icon: "machine" }, { id: "calisanlar", label: "Firma Çalışanları", icon: "customers" }, { id: "ortaklar", label: "Ortaklar", icon: "customers" }, { id: "vergi", label: "Vergi Ayarları", icon: "vergi" }] },
  { grup: "Güvenlik", items: [{ id: "security", label: "Uygulama Şifresi", icon: "lock" }, { id: "securitystatus", label: "Güvenlik Durumu", icon: "lock" }] },
  { grup: "Sunucu", items: [{ id: "server", label: "Sunucu Bağlantısı", icon: "settings" }, { id: "securitylog", label: "Kullanıcı Geçmişi", icon: "lock" }, { id: "auditlog", label: "İşlem Geçmişi", icon: "notes" }] },
  { grup: "Entegrasyonlar", items: [{ id: "eposta", label: "E-posta Ayarları", icon: "mail" }, { id: "mailsablon", label: "E-posta Şablonları", icon: "mail" }, { id: "sentmail", label: "Gönderilen E-postalar", icon: "mail" }] },
  { grup: "Katalog", items: [{ id: "models", label: "Makina Modelleri", icon: "machine" }, { id: "kaliplar", label: "Kalıp Modelleri", icon: "box" }, { id: "yedekparca", label: "Parça/Yedek Parça", icon: "parts" }, { id: "parcatipi", label: "Parça Tipleri", icon: "parts" }, { id: "malzemeler", label: "Malzemeler", icon: "box" }, { id: "cinssira", label: "Cins Sıralaması", icon: "parts" }, { id: "fiyat", label: "Fiyat Ayarları", icon: "parts" }] }, // 2026-11-24 kullanıcı isteği: Uygulama grubundan Katalog'a
  // Gider kaydı (spec 0001): grup yalnız gider yetkisi (Giderler sekmesi görünen kullanıcı) olanlara
  // görünür (plan K7). Tedarikçi Ayarlar'da DEĞİL, Giderler sekmesinde yaşar (R13).
  { grup: "Giderler", items: [{ id: "gidertur", label: "Gider Türleri", icon: "gider" }, { id: "gidertanim", label: "Tekrarlayan Giderler", icon: "gider" }, { id: "giderayar", label: "Gider Ayarları", icon: "gider" }, { id: "gelirtur", label: "Gelir Türleri", icon: "gider" }] },
  { grup: "Evrak & Süreçler", items: [{ id: "kdv", label: "KDV Oranı", icon: "settings" }, { id: "kkkomisyon", label: "Kredi Kartı Komisyonları", icon: "settings" }, { id: "evrak", label: "Teklif/Proforma/Yurt Dışı Fatura", icon: "settings" }, { id: "ceviri", label: "Çeviriler", icon: "settings" }, { id: "takip", label: "Takip Süreleri", icon: "notes" }] },
  { grup: "Veri Yönetimi", items: [{ id: "backup", label: "Yedekleme", icon: "download" }, { id: "export", label: "Dışa Aktar", icon: "download" }, { id: "import", label: "İçe Aktar", icon: "box" }, { id: "optimize", label: "Resim Optimize", icon: "settings" }, { id: "trash", label: "Çöp Kutusu", icon: "trash" }, { id: "sahipsiz", label: "Sahipsiz Kayıtlar", icon: "search" }, { id: "malzemeaktar", label: MALZEME_AKTAR_PANEL_ADI, icon: "box" }] },
];

export const Settings = ({ katalogAcilis = null, aktifKullanici = "", customers, services, dealers, stock = [], setStock, setCustomers, setServices, setDealers, version, appSettings, setAppSettings, customModels, setCustomModels, standardModels, setStandardModels, factory, setFactory, kalipDefs, setKalipDefs, notes = [], setNotes = null, parts = [], setParts = null, partSales = [], setPartSales = null, payments = [], setPayments = null, showToast = () => {},
  partStock = [], setPartStock = null, partStockLog = [], setPartStockLog = null,
  partTypeDefs = [], setPartTypeDefs = null, rawPartTypeDefs = [],
  calisanlar = [], setCalisanlar = null, rawCalisanlar = [],
  rawCustomers = [], rawServices = [], rawDealers = [], rawStock = [], rawNotes = [], rawParts = [], rawPartSales = [], rawPayments = [], rawKalipDefs = [], rawCustomModels = [],
  rawTeklifler = [], setTeklifler = null,
  faturalar = [], setFaturalar = null, rawFaturalar = [],
  rawGorusmeler, setGorusmeler, rawDosyalar = [], setDosyalar = null, rawUretimFormlari = [], setUretimFormlari = null,
  yedekParcaSatislar = [], setYedekParcaSatislar = null, rawYedekParcaSatislar = [],
  serverPermissions = null,
  // Gider kaydı (spec 0001)
  giderYetki = false, giderVeriYetki = giderYetki, kasaVeriYetki = true, giderler = [], setGiderler = null, rawGiderler = [], giderTanimlari = [], setGiderTanimlari = null,
  giderTurleri = [], setGiderTurleri = null, tedarikciler = [], setTedarikciler = null, uretimPartileri = [], setUretimPartileri = null, kasaHesaplari = [], setKasaHesaplari = null, hesapHareketleri = [], setHesapHareketleri = null, cekler = [], setCekler = null, kasaKapsamDisi = [], setKasaKapsamDisi = null,
  // Spec 0132 C5, R5/2 (Ölçüm M): malzeme kataloğu ve günün kuru (öneri; `rates` null + `!ratesErr` = henüz alınmadı).
  malzemeler = [], setMalzemeler = null, rawMalzemeler = null, rates = null, ratesErr = false,
  // Spec 0167: vergi dönemleri (yedek ve çöp kutusu; yazıcı yalnız Kâr ve Vergi yetkisiyle).
  vergiDonemleri = [], setVergiDonemleri = null,
  ortaklar = [], setOrtaklar = null, // spec 0168
  // Spec 0170: satışa bağlı olmayan gelirler (ham dizi: yedek, çöp kutusu, tür kullanımı) ve gelir türleri.
  digerGelirler = [], setDigerGelirler = null, gelirTurleri = [], setGelirTurleri = null,
  iadeler = [], setIadeler = null, // spec 0171: yedek ve çöp kutusu (ham dizi)
  appUpd = null, onCheckUpdate = null, onStartUpdate = null,
  initialTab = null, onInitialTabConsumed = null, // genel arama: doğrudan bir bölümü aç (ör. Firma Çalışanları)
}) => {
  const flash = (type, text) => { setMsg({ type, text }); setTimeout(() => setMsg(null), 4000); };
  const [msg, setMsg] = useState(null);
  const [settingsTab, setSettingsTab] = useState("app"); // "app" | "models" | ...
  const bugun = useBugun(); // spec 0132: malzeme fiyatının geçerlilik tarihi (yerel gün)

  const _perms = parsePermissions(serverPermissions);
  const isAdmin = !_perms;
  const clientVisible = isAdmin ? null : (_perms?.settings ?? null);

  const GIDER_AYAR_IDLERI = new Set(["gidertur", "gidertanim", "giderayar", "gelirtur"]); // spec 0170 R15
  const visibleGroups = SETTINGS_GROUPS.map(g => ({
    ...g,
    items: g.items.filter(item => (giderYetki || !GIDER_AYAR_IDLERI.has(item.id)) && (isAdmin || !clientVisible || clientVisible.includes(item.id))),
  })).filter(g => g.items.length > 0);
  const giderCanDo = makeCanDo(serverPermissions, "giderActions");
  const canSeeDanger = isAdmin || !clientVisible || clientVisible.includes("danger");
  // Spec 0064 R7, R9, R11, R12, R13, R31 (AC-10…AC-15, AC-28…AC-30): veri yazan panel açılınca `ayar` + panel kimliğiyle
  // kilitlenir, sekme değişince bırakılır; salt okunur paneller kilit almaz. Katalog panelinde de kilit panel düzeyindedir
  // (ekleme kaybı ve düzenleme yarışı birlikte kapanır). "Geri Dön" ilk görünen salt okunur panele geçer.
  const { lockConflict: ayarKilidi, forceAcquire: ayarKilidiDevral } = useLock("ayar", AYAR_KILITLI[settingsTab] ? settingsTab : null);
  // Spec 0087 R16: Makina Modelleri ile Parça/Yedek Parça panelleri birbirinin bölümünü yazdığı için kayıt anında karşı
  // panelin kilidine anlık bakarlar (tek canlı liste, kendi kilidi engellemez).
  const { baskasiKilitli, kilitliIse } = useKilitListesi(aktifKullanici);
  const ayarKilitli = !!(ayarKilidi && AYAR_KILITLI[settingsTab]);
  const ayarKilidiGeriDon = () => {
    const gorunen = visibleGroups.flatMap(g => g.items.map(it => it.id));
    const hedef = AYAR_SALT_OKUNUR.find(id => gorunen.includes(id));
    if (hedef) setSettingsTab(hedef);
  };

  // Sol menü grupları açılır-kapanır akordeon: aynı anda tek grup açık; aktif sekmenin grubu başta açık.
  const grupAdi = (tabId) => SETTINGS_GROUPS.find(g => g.items.some(i => i.id === tabId))?.grup ?? null;
  const [openGroup, setOpenGroup] = useState(() => grupAdi("app"));
  const toggleGroup = (grup) => setOpenGroup(cur => (cur === grup ? null : grup));

  // Genel aramadan gelen deep-link: istenen bölümü aç, grubunu genişlet, sonra parent'ta tüket (tekrar tıklama çalışsın).
  useEffect(() => {
    if (!initialTab) return;
    setSettingsTab(initialTab);
    setOpenGroup(grupAdi(initialTab));
    onInitialTabConsumed?.();
  }, [initialTab]);

  return (
    <div>
      <div style={{ margin: "0 0 20px" }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .8 }}>{factory?.name || "Altunmak CRM"} · CRM Uygulaması</div>
        <h2 style={{ margin: "2px 0 0", fontSize: 20, fontWeight: 700, color: "var(--n900, #0f172a)" }}>Uygulama Ayarları</h2>
      </div>

      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* SOL DİKEY MENÜ — gruplu */}
        <div style={{ width: 220, flexShrink: 0, minWidth: 200 }}>
          {visibleGroups.map(g => {
            const groupOpen = openGroup === g.grup;
            return (
              <div key={g.grup} style={{ marginBottom: 8 }}>
                <button onClick={() => toggleGroup(g.grup)}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                    background: "transparent", border: "none", cursor: "pointer", padding: "6px 6px", marginBottom: 4,
                  }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .6 }}>{g.grup}</span>
                  <span style={{ fontSize: 10, color: "var(--n400, #94a3b8)" }}>{groupOpen ? "▾" : "▸"}</span>
                </button>
                {groupOpen && g.items.map(st => {
                  const active = settingsTab === st.id;
                  return (
                    <button key={st.id} onClick={() => setSettingsTab(st.id)}
                      style={{
                        display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
                        padding: "10px 14px", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: "pointer",
                        border: "none", marginBottom: 4,
                        background: active ? "var(--brand, #e85d1a)" : "transparent",
                        color: active ? "#fff" : "var(--n600, #475569)",
                        boxShadow: active ? "0 2px 8px rgba(232,93,26,.3)" : "none",
                        transition: "background .15s",
                      }}>
                      <Icon name={st.icon} size={16} />
                      {st.label}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Tehlikeli Bölge — akordeon içinde, en altta, kırmızı */}
          {canSeeDanger && <div style={{ marginTop: 8, borderTop: "1.5px solid var(--redBr, #fecaca)", paddingTop: 8 }}>
            <button onClick={() => toggleGroup("Tehlikeli Bölge")}
              style={{
                display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                background: "transparent", border: "none", cursor: "pointer", padding: "6px 6px", marginBottom: 4,
              }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#f87171", textTransform: "uppercase", letterSpacing: .6 }}>Tehlikeli Bölge</span>
              <span style={{ fontSize: 10, color: "#f87171" }}>{openGroup === "Tehlikeli Bölge" ? "▾" : "▸"}</span>
            </button>
            {openGroup === "Tehlikeli Bölge" && (
              <button onClick={() => setSettingsTab("danger")}
                style={{
                  display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
                  padding: "10px 14px", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: "pointer",
                  border: "none", marginBottom: 4,
                  background: settingsTab === "danger" ? "var(--redBg, #fef2f2)" : "transparent",
                  color: settingsTab === "danger" ? "var(--red700, #b91c1c)" : "var(--red500, #ef4444)",
                  boxShadow: settingsTab === "danger" ? "0 2px 8px rgba(239,68,68,.2)" : "none",
                  transition: "background .15s",
                }}>
                <Icon name="trash" size={16} />
                Uygulamayı Kaldır
              </button>
            )}
          </div>}
        </div>

        {/* SAĞ İÇERİK — İşlem Geçmişi ve Parça/Yedek Parça tabloları geniş, tam görünsün */}
        <div style={{ flex: 1, minWidth: 320, maxWidth: (settingsTab === "auditlog" || settingsTab === "securitylog" || settingsTab === "yedekparca" || settingsTab === "malzemeler" || settingsTab === "calisanlar" || settingsTab === "gidertanim") ? 1200 : 760 }}>
      {msg && (
        <div style={{ maxWidth: 720, marginBottom: 16, padding: "12px 16px", borderRadius: 10, fontSize: 13, fontWeight: 600,
          background: msg.type === "ok" ? "var(--grnBg3, #d1fae5)" : "var(--redBg2, #fee2e2)", color: msg.type === "ok" ? "var(--grn800, #065f46)" : "var(--red800, #991b1b)" }}>
          {msg.text}
        </div>
      )}

      {ayarKilitli ? (
        <div data-testid="ayar-kilitli" style={{ maxWidth: 720 }}>
          <LockConflict lockedBy={ayarKilidi.lockedBy} lockedAt={ayarKilidi.lockedAt} onForce={ayarKilidiDevral} onCancel={ayarKilidiGeriDon} />
        </div>
      ) : (<>
      {settingsTab === "app" && <SettingsApp version={version} flash={flash} appUpd={appUpd} onCheckUpdate={onCheckUpdate} onStartUpdate={onStartUpdate} />}
      {settingsTab === "musteri" && <SettingsMusteri appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}
      {settingsTab === "fiyat" && <SettingsFiyat appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}
      {settingsTab === "ortaklar" && <OrtakManager ortaklar={ortaklar} setOrtaklar={setOrtaklar} hesapHareketleri={hesapHareketleri || []} serverPermissions={serverPermissions} showToast={showToast} /> /* spec 0168 R2 */}
      {settingsTab === "vergi" && <SettingsVergi appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} /> /* spec 0167 R1 */}
      {settingsTab === "cinssira" && <SettingsCinsSira appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} /> /* spec 0161 R3/7 */}
      {settingsTab === "servispano" && <SettingsServisPanosu appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}

      {settingsTab === "company" && <SettingsCompany factory={factory} setFactory={setFactory} appSettings={appSettings} setAppSettings={setAppSettings} setCustomers={setCustomers} setServices={setServices} flash={flash} />}

      {settingsTab === "backup" && (
        <SettingsBackup aktifKullanici={aktifKullanici}
          customers={customers} services={services} dealers={dealers} stock={stock} customModels={customModels} standardModels={standardModels}
          factory={factory} kalipDefs={kalipDefs} partTypeDefs={partTypeDefs} calisanlar={calisanlar} notes={notes} parts={parts} partSales={partSales} payments={payments}
          teklifler={rawTeklifler} faturalar={rawFaturalar} partStock={partStock} partStockLog={partStockLog}
          uretimFormlari={rawUretimFormlari} gorusmeler={rawGorusmeler} setGorusmeler={setGorusmeler}
          yedekParcaSatislar={yedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar}
          setCustomers={setCustomers} setServices={setServices} setDealers={setDealers} setStock={setStock} setCustomModels={setCustomModels}
          setStandardModels={setStandardModels} setFactory={setFactory} setKalipDefs={setKalipDefs} setPartTypeDefs={setPartTypeDefs} setCalisanlar={setCalisanlar} setNotes={setNotes} setParts={setParts}
          setPartSales={setPartSales} setPayments={setPayments} setTeklifler={setTeklifler} setFaturalar={setFaturalar} setPartStock={setPartStock} setPartStockLog={setPartStockLog}
          setUretimFormlari={setUretimFormlari}
          giderYetki={giderYetki} giderVeriYetki={giderVeriYetki} kasaVeriYetki={kasaVeriYetki} giderler={rawGiderler} setGiderler={setGiderler} giderTanimlari={giderTanimlari} setGiderTanimlari={setGiderTanimlari}
          giderTurleri={giderTurleri} setGiderTurleri={setGiderTurleri} tedarikciler={tedarikciler} setTedarikciler={setTedarikciler}
          uretimPartileri={uretimPartileri} setUretimPartileri={setUretimPartileri}
          kasaHesaplari={kasaHesaplari} setKasaHesaplari={setKasaHesaplari} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri}
          kasaKapsamDisi={kasaKapsamDisi} setKasaKapsamDisi={setKasaKapsamDisi}
          cekler={cekler} setCekler={setCekler}
          malzemeler={rawMalzemeler ?? malzemeler} setMalzemeler={setMalzemeler}
          vergiDonemleri={vergiDonemleri} setVergiDonemleri={setVergiDonemleri}
          digerGelirler={digerGelirler} setDigerGelirler={setDigerGelirler} gelirTurleri={gelirTurleri} setGelirTurleri={setGelirTurleri}
          ortaklar={ortaklar} setOrtaklar={setOrtaklar} iadeler={iadeler} setIadeler={setIadeler}
          version={version} appSettings={appSettings} setAppSettings={setAppSettings} flash={flash}
        />
      )}

      {settingsTab === "securitystatus" && <SettingsSecurityStatus />}
      {settingsTab === "security" && <SettingsSecurity flash={flash} appSettings={appSettings} setAppSettings={setAppSettings} />}
      {settingsTab === "server" && <SettingsServer flash={flash} settingsGroups={SETTINGS_GROUPS} version={version} />}
      {settingsTab === "securitylog" && isAdmin && <SettingsSecurityLog serverPermissions={serverPermissions} flash={flash} />}
      {settingsTab === "auditlog" && isAdmin && <SettingsAuditLog serverPermissions={serverPermissions} flash={flash} geriAl={{
        musteri: [rawCustomers, setCustomers], bayi: [rawDealers, setDealers], servis: [rawServices, setServices],
        kalip_satisi: [rawPartSales, setPartSales], odeme: [rawPayments, setPayments], not: [rawNotes, setNotes],
        stok_makina: [rawStock, setStock], teklif: [rawTeklifler, setTeklifler], proforma: [rawTeklifler, setTeklifler],
        fatura: [rawFaturalar, setFaturalar], uretim_formu: [rawUretimFormlari, setUretimFormlari],
      }} />}

      {settingsTab === "models" && (
        <KartBolum title="Makina Modelleri" icon="machine">
          <div className="section-desc">
            Buradaki modeller, Yeni Müşteri ve Makina Geçmişi ekranlarındaki model seçiminde görünür.
            Standart modeller düzenlenebilir ama silinemez; özel modeller hem düzenlenip hem silinebilir.
          </div>
          {/* Spec 0091 R28: "Üretimde" işaretinin neyi etkilediği. */}
          <Ipucu><span data-testid="uretim-isareti-ipucu">{URETIM_ISARETI_IPUCU}</span></Ipucu>
          <ModelsManager showToast={showToast} standardModels={standardModels} setStandardModels={setStandardModels}
            customModels={customModels} setCustomModels={setCustomModels} setCustomers={setCustomers} setStock={setStock} parts={parts} setParts={setParts}
            baskasiKilitli={baskasiKilitli} appSettings={appSettings} setAppSettings={setAppSettings}
            giderler={rawGiderler} setGiderler={setGiderler} giderTanimlari={giderTanimlari} setGiderTanimlari={setGiderTanimlari} />
        </KartBolum>
      )}

      {settingsTab === "kaliplar" && (
        <KartBolum title="Kalıp Modelleri" icon="box">
          <div className="section-desc">
            Buraya eklediğiniz kalıplar, Yeni Müşteri ekranındaki <b>Kalıp</b> seçiminde listelenir. Ölçü, müşteri eklerken elle girilir.
          </div>
          {/* Spec 0125 R5/2 (Karar 1, 19, 20): genel aramadan gelince panel sayaçtan kurulan `key` ile yeniden kurulur ve süzgeç kaydın adıyla dolar. */}
          <KalipManager key={`kaliplar-${katalogAcilis?.no || 0}`} baslangicArama={katalogAcilis?.panel === "kaliplar" ? katalogAcilis.ara : ""}
            kalipDefs={kalipDefs} setKalipDefs={setKalipDefs} showToast={showToast} setCustomers={setCustomers} setPartSales={setPartSales} />
        </KartBolum>
      )}

      {settingsTab === "yedekparca" && (
        <KartBolum title="Parça/Yedek Parça Tanımları" icon="parts" wide>
          <div className="section-desc">
            Verdiğiniz/sattığınız yedek parçaları buraya tanımlayın. Bunlar, Müşteriler'de bir müşterinin detayını açtığınızda "Değişen Parçalar" seçilirken listelenir. Fiyat ve para birimi seçim sırasında girilir. Kalıplar buraya eklenmez; onlar <b>Kalıp Modelleri</b>'nden gelir ve müşteri detayındaki "Extra Kalıp Satışı" ile satılır.
          </div>
          <PartManager key={`yedekparca-${katalogAcilis?.no || 0}`} baslangicArama={katalogAcilis?.panel === "yedekparca" ? katalogAcilis.ara : ""}
            parts={parts} rawParts={rawParts} setParts={setParts} showToast={showToast} setServices={setServices}
            standardModels={standardModels} customModels={customModels} setStandardModels={setStandardModels} setCustomModels={setCustomModels}
            partTypeDefs={partTypeDefs} baskasiKilitli={baskasiKilitli}
            rawCustomModels={rawCustomModels.length >= customModels.length ? rawCustomModels : customModels}
            // Spec 0096 C11 (plan P1): tedarikçi listesi parça paneline gider yetkisiyle kapatılarak verilir; App'ten gelen dizi
            // ham ve kapısız kalır çünkü aynı dizi yedeğe gidiyor (App'te kapatılsa yetkisiz kullanıcının yedeği boş liste taşırdı).
            tedarikciler={giderYetki ? tedarikciler : []} giderYetki={giderYetki} malzemeler={malzemeler} rawMalzemeler={rawMalzemeler ?? malzemeler} fiyatAyarlari={appSettings?.fiyatAyarlari} serverPermissions={serverPermissions} factory={factory}
            // Spec 0157 R2/3 (AC-49): günün kuru parça paneline de iner (öneri, çevrimdışı nedeni, sapma uyarısı).
            rates={rates} ratesErr={ratesErr}
            // Spec 0140 B-R1, B-R4/2 (AC-71): sipariş penceresi; tedarikçi dizisi KAPISIZ (para sütunları pencerede gider yetkisiyle kapanır).
            siparisVeri={{ parts, hamParts: rawParts, partStock, malzemeler, tedarikciler, hamTedarikciler: tedarikciler, standardModels, customModels, uretimPartileri, appSettings, factory }} />
        </KartBolum>
      )}

      {/* Spec 0132: malzeme kataloğu. Panel `ayar:malzemeler` kilidi altında (AYAR_KILITLI, C6). Ana tedarikçi listesi gider
          yetkisiyle kapılı (R20/2, 0096 C11 emsali). */}
      {settingsTab === "malzemeler" && (
        <KartBolum title="Malzemeler" icon="box" wide>
          <MalzemeManager malzemeler={malzemeler} setMalzemeler={setMalzemeler} parts={rawParts.length ? rawParts : parts} rates={rates} ratesErr={ratesErr}
            tedarikciler={giderYetki ? tedarikciler : []} giderYetki={giderYetki} bugun={bugun} showToast={showToast} serverPermissions={serverPermissions} fiyatAyarlari={appSettings?.fiyatAyarlari} />
        </KartBolum>
      )}

      {settingsTab === "parcatipi" && (
        <KartBolum title="Parça Tipleri" icon="parts" wide>
          <div className="section-desc">
            Yedek parçalarınızı gruplamak için tipler tanımlayın. Bir tipe <b>Müşteri formunda seç</b> derseniz, yeni müşteri/makina eklerken o tipteki parça için bir seçici çıkar; <b>Stoktan düş</b> ile seçilen parça makinaya atanınca stoktan otomatik azalır. <b>Konveyör Saç</b> ve <b>Bant</b> sistem tipleridir, kilitlidir.
          </div>
          <PartTypeManager partTypeDefs={partTypeDefs} setPartTypeDefs={setPartTypeDefs} parts={parts} setParts={setParts} showToast={showToast} />
        </KartBolum>
      )}

      {settingsTab === "calisanlar" && (
        <KartBolum title="Firma Çalışanları" icon="customers" wide>{/* kullanıcı isteği 2026-10-09: ekleme satırı tek sıra, kart 1200'e kadar */}
          <div className="section-desc">
            Servis yapan çalışanların ad soyadını girin. Bu liste <b>Servis Panosu</b> kartlarındaki ve servis formundaki <b>teknisyen</b> seçicisini besler.
          </div>
          <CalisanManager calisanlar={calisanlar} setCalisanlar={setCalisanlar} setServices={setServices} showToast={showToast}
            giderYetki={giderYetki} maliyetDuzenleyebilir={giderCanDo("gider_tanim")} appSettings={appSettings} setAppSettings={setAppSettings}
            giderTanimlari={giderTanimlari} setGiderTanimlari={setGiderTanimlari} serverPermissions={serverPermissions}
            hesapHareketleri={withoutDeleted(hesapHareketleri)} giderler={rawGiderler} /> {/* spec 0078 R37: açık avans canlı hareketlerden */}
        </KartBolum>
      )}

      {giderYetki && settingsTab === "gidertur" && (
        <KartBolum title="Gider Türleri" icon="gider">
          <div className="section-desc">Gider kalemleri türe kimlikle bağlanır; ad değişikliği tüm kalemlere yansır.</div>
          <GiderTurManager giderTurleri={giderTurleri} setGiderTurleri={setGiderTurleri} giderler={rawGiderler} setGiderler={setGiderler}
            giderTanimlari={giderTanimlari} setGiderTanimlari={setGiderTanimlari} showToast={showToast} canDo={giderCanDo} serverPermissions={serverPermissions} />
        </KartBolum>
      )}
      {giderYetki && settingsTab === "gelirtur" && (
        <KartBolum title="Gelir Türleri" icon="gider">
          <div className="section-desc">Satışa bağlı olmayan gelirlerin (SGK teşviki, hibe, prim) türleri. Kayıtlar Giderler › Diğer Gelirler'den girilir.</div>
          <GelirTurManager gelirTurleri={gelirTurleri} setGelirTurleri={setGelirTurleri} digerGelirler={digerGelirler} canDo={giderCanDo} serverPermissions={serverPermissions} showToast={showToast} />
        </KartBolum>
      )}
      {giderYetki && settingsTab === "gidertanim" && (
        <SettingsGiderTanimlari giderTanimlari={withoutDeleted(giderTanimlari)} setGiderTanimlari={setGiderTanimlari} giderTurleri={giderTurleri}
          tedarikciler={withoutDeleted(tedarikciler)} calisanlar={calisanlar}
          showToast={showToast} canDo={giderCanDo} serverPermissions={serverPermissions} giderAyarlari={appSettings?.giderAyarlari} />
      )}
      {giderYetki && settingsTab === "giderayar" && (
        <SettingsGider appSettings={appSettings} setAppSettings={setAppSettings} giderler={rawGiderler} flash={flash} canDo={giderCanDo} />
      )}

      {settingsTab === "kdv" && <SettingsKdv appSettings={appSettings} setAppSettings={setAppSettings} />}
      {settingsTab === "kkkomisyon" && <SettingsKKKomisyon appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}
      {settingsTab === "takip" && <SettingsTakip appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}

      {settingsTab === "evrak" && <SettingsDocuments appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}

      {settingsTab === "ceviri" && <SettingsTranslations appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}

      {settingsTab === "danger" && <SettingsDanger flash={flash} />}

      {settingsTab === "eposta" && <SettingsMail flash={flash} />}
      {settingsTab === "mailsablon" && <SettingsMailTemplates appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />}

      {settingsTab === "sentmail" && <SettingsSentMail />}

      {settingsTab === "export" && (
        <SettingsExport
          customers={customers} services={services} dealers={dealers} stock={stock} partSales={partSales} payments={payments}
          notes={notes} parts={parts} faturalar={faturalar} appSettings={appSettings} factory={factory} flash={flash} iadeler={(iadeler || []).filter(i => !i.deletedAt)}
          teklifler={rawTeklifler} uretimFormlari={rawUretimFormlari} partStock={partStock} partStockLog={partStockLog}
         gorusmeler={rawGorusmeler} calisanlar={calisanlar} yedekParcaSatislar={yedekParcaSatislar} serverPermissions={serverPermissions}
         cekler={kasaVeriYetki && giderYetki ? withoutDeleted(cekler) : null} malzemeler={malzemeler} />
      )}

      {settingsTab === "import" && (
        <SettingsImport customers={customers} setCustomers={setCustomers} setServices={setServices} flash={flash}
          parts={parts} setParts={setParts} partTypeDefs={partTypeDefs} setPartTypeDefs={setPartTypeDefs} malzemeler={malzemeler} fiyatAyarlari={appSettings?.fiyatAyarlari} />
      )}

      {settingsTab === "optimize" && (
        <SettingsOptimize
          customModels={customModels} setCustomModels={setCustomModels}
          standardModels={standardModels} setStandardModels={setStandardModels}
          kalipDefs={kalipDefs} setKalipDefs={setKalipDefs}
          parts={parts} setParts={setParts}
          appSettings={appSettings} setAppSettings={setAppSettings}
          flash={flash}
        />
      )}

      {/* Spec 0139 B: malzeme listesinden parça içe aktarma. Kendi paneli, `ayar:malzemeaktar` kilidi altında; kayıt anında parça ve
          model panellerinin kilidine anlık bakar (B-R1/2). Yalnız parça kataloğu ve model kitleri yazılır (B-R2). */}
      {settingsTab === "malzemeaktar" && (
        <KartBolum title={MALZEME_AKTAR_PANEL_ADI} icon="box">
          <SettingsMalzemeAktar parts={rawParts.length ? rawParts : parts} setParts={setParts} malzemeler={malzemeler}
            standardModels={standardModels} setStandardModels={setStandardModels} customModels={customModels} setCustomModels={setCustomModels}
            kilitliIse={kilitliIse} showToast={showToast} serverPermissions={serverPermissions} />
        </KartBolum>
      )}

      {settingsTab === "sahipsiz" && (
        <SettingsSahipsiz
          rawCustomers={rawCustomers} rawDealers={rawDealers} rawServices={rawServices} rawPartSales={rawPartSales} rawYedekParcaSatislar={rawYedekParcaSatislar} rawPayments={rawPayments} rawParts={rawParts}
          setServices={setServices} setPartSales={setPartSales} setYedekParcaSatislar={setYedekParcaSatislar} setPayments={setPayments}
          setPartStock={setPartStock} setPartStockLog={setPartStockLog}
          serverPermissions={serverPermissions} showToast={showToast} />
      )}
      {settingsTab === "trash" && (
        <SettingsTrash
          rawCustomers={rawCustomers} rawServices={rawServices} rawPartSales={rawPartSales} rawPayments={rawPayments} cekler={cekler} setCekler={setCekler}
          rawDealers={rawDealers} rawStock={rawStock} rawNotes={rawNotes} rawKalipDefs={rawKalipDefs} rawParts={rawParts} rawCustomModels={rawCustomModels}
          rawTeklifler={rawTeklifler} rawFaturalar={rawFaturalar}
          rawUretimFormlari={rawUretimFormlari}
          setCustomers={setCustomers} setServices={setServices} setPartSales={setPartSales} setPayments={setPayments}
          setDealers={setDealers} setStock={setStock} setNotes={setNotes} setKalipDefs={setKalipDefs} setParts={setParts} setCustomModels={setCustomModels}
          setTeklifler={setTeklifler} setFaturalar={setFaturalar} setUretimFormlari={setUretimFormlari}
          partStock={partStock} setPartStock={setPartStock} partStockLog={partStockLog} setPartStockLog={setPartStockLog}
          appSettings={appSettings} showToast={showToast}
         rawGorusmeler={rawGorusmeler} setGorusmeler={setGorusmeler}
         rawDosyalar={rawDosyalar} setDosyalar={setDosyalar}
         rawPartTypeDefs={rawPartTypeDefs} setPartTypeDefs={setPartTypeDefs}
         rawCalisanlar={rawCalisanlar} setCalisanlar={setCalisanlar}
         rawYedekParcaSatislar={rawYedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar}
         rawGiderler={rawGiderler} setGiderler={setGiderler} giderTurleri={giderTurleri} giderYetki={giderYetki}
         rawTedarikciler={tedarikciler} setTedarikciler={setTedarikciler} rawUretimPartileri={uretimPartileri}
         rawHesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri} rawGiderTanimlari={giderTanimlari} setGiderTanimlari={setGiderTanimlari}
         setGiderTurleri={setGiderTurleri}
         rawKasaHesaplari={kasaHesaplari} setKasaHesaplari={setKasaHesaplari} kasaVeriYetki={kasaVeriYetki} setUretimPartileri={setUretimPartileri}
         rawMalzemeler={rawMalzemeler ?? malzemeler} setMalzemeler={setMalzemeler}
         rawVergiDonemleri={vergiDonemleri} setVergiDonemleri={setVergiDonemleri} ortaklar={ortaklar}
         rawDigerGelirler={digerGelirler} setDigerGelirler={setDigerGelirler} gelirTurleri={gelirTurleri}
         rawIadeler={iadeler} setIadeler={setIadeler}
         serverPermissions={serverPermissions}/>
      )}
      </>)}
        </div>{/* /sağ içerik */}
      </div>{/* /flex kapsayıcı */}
    </div>
  );
};
