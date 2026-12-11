import { useState, useMemo, useEffect, useRef } from "react";
import { logAction, getAuditUsername, snapshotOnceki } from "../../lib/audit";
import { useMailSender, MailComposeModal } from "../MailCompose";
import { CUR_SYM, ODEME_YONTEMLERI } from "../../lib/constants";
import { servisParcaDus, servisParcaGeriAl, servisParcaYenile } from "../../lib/servisStok";
import { grupKimlikleri,
  today, fmtTR, trLower, uid, bumpId, normalizeSaleType, calcKDV, fmtCur, parseMoney, tahsilEdilecekKdv, tahsilKdvOrani, satisKdvBolumu,
  calcKalanBorc, stripAutoPrint, simdiYerel, yerelBugun,
  withDeleted, mergeAndUpdate, totalMiktar, resolveSatisYapan, fmtKalipCapi, dosyaBuKayitYerinde, parcaAdi, servisParcaSatirTutari, faturaBedeliOf, getKdvRateForDate,
  satisUcretsizMi, satisGelirTarihi,
} from "../../lib/utils";
import { kartKomisyonuSnapshot, kartYansitmaAyrim, yansitilanKomisyon, makinaKartOdemesi } from "../../lib/krediKarti";
import {
  printServiceForm as printServiceFormTemplate,
  printMachineReport as printMachineReportTemplate,
  buildServiceFormHtml,
  buildMachineReportHtml,
  buildSandikEtiketiHtml,
  DEFAULT_SANDIK_TRANSLATIONS,
  kalipEtiketYazdir, tamirEtiketYazdir,
  yedekParcaEtiketYazdir,
} from "../../lib/printTemplates";
import { Icon, Field, Input, EMAIL_RE, PHONE_RE, Select, MoneyInput, Btn, SoftBtn, DangerBtn, Modal, ConfirmDialog, CountryCityFields, PickOrType, PaymentRowsEditor, LockConflict, DraftRestoreBar, DateInput } from "../ui";
import { HataMetni, KartBolum, BosDurum, BolumBasligi, UyariSeridi } from "../tasarim";
import { tahsilatHesapDurumu, paraBirimiUyumluMu, SATIS_KAYNAK, tahsilatGunuYaz, tahsilatGunuNedeni, tahsilatGunuFormHatasi, tahsilatGunuFormu, topluTahsilatGunuFormu } from "../../lib/satisTahsilat";
import { satisTevkifatUygula, satisTevkifatDogrula, kartTabanKaydi, kartTabanIsaretle, satisTevkifatBorcMetni } from "../../lib/satisTevkifat";
import { faturaTarihiUygula, faturaTarihiFormu, faturaTarihiFormHatasi } from "../../lib/faturaTarihi"; // spec 0184
import { ihracKayitliFormu, ihracKayitliBorcMetni, ihracKdvHucreMetni, ihracKayitliDogrula } from "../../lib/ihracKayitli";
import { kdvIstisnasiFormu, kdvIstisnasiDogrula, ISTISNA_BORC_METNI, ISTISNA_KDV_HUCRE_METNI } from "../../lib/kdvIstisnasi";
import { TahsilatHesapPenceresi, TahsilatHesapAlani, OdemeSatiriHesap, makinaTahsilatDurumu, uyumluHesapId } from "../kasa/TahsilatHesap";
import { OdemeSatiriKur, TahsilatKurAlani } from "../kasa/TahsilatKur";
import { tahsilatKurYaz, satirKurunuCoz, satirKurHatasi, kurMetinOf } from "../../lib/kurFarki";
import { cekDogrula, yeniCek, tahsilatSilinebilirMi, CEK_TURLERI, CEK_DURUM_AD } from "../../lib/cek";
import { CustomerFilesSection } from "./detail/CustomerFilesSection";
import { deriveCustomerDetail } from "./detail/deriveCustomerDetail";
import { ServiceForm } from "../ServiceForm";
import { PartSaleForm } from "../PartSaleForm";
import { YedekParcaSatisForm } from "../YedekParcaSatisForm";
import { yeniYedekParcaSatisCoklu, yedekParcaRec, satisPartisi, yedekParcaGuncelle, topluDuzenlemePlani, kargoPlanlandiMi, topluBildirimi } from "../../lib/yedekParcaSatis";
import { yedekParcaGeriAl, yedekParcaDus } from "../../lib/yedekParcaStok";
import { netDusum, netDusumAyni } from "../../lib/stokHareketi";
import { useLock } from "../../hooks/useLock";
import { useKilitListesi } from "../../hooks/useKilitListesi";
import { IadeFormu, IadeOlayi } from "./detail/IadeBolumu";
import { IadeSilPenceresi } from "./detail/IadeSilPenceresi";
import { IadeOdemeFormu } from "../kasa/IadeOdemeFormu";
import { satisIadesi, iadeOdemeleri, geriOdemeyiBirak, IADE_ODEME_TUR, IADE_METIN } from "../../lib/iade";
import { makinaDonusPlani, iadeDonusuGeriAlPlani } from "../../lib/makinaDonusu";
import { kilitRedMesaji } from "../../lib/kilitAlanlari";
import { useFormDraft } from "../../hooks/useFormDraft";
import { renderMailTemplate } from "../../lib/mailTemplates";
import { yerelServisEkle } from "../../lib/yerelServis";
import { servisPlanlandiMi } from "../../lib/servisAlarm";
import { PaymentSection } from "./detail/PaymentSection";
import { OwnershipSection } from "./detail/OwnershipSection";
import { MachineTimeline } from "./detail/MachineTimeline";
import { kalipSatisOrtak, kalipKartHesabi, kalipSatisiEkle, kalipGuncelle } from "../../lib/kalipSatisi";
import { durumYaz, makinaDurumuOf, MAKINA_DURUM_ADLARI, MAKINA_DURUMU_ETIKETI, extraSatistanMi, makinaKaliplari, kalipOzetMetni, teslimToplamaPlani } from "../../lib/musteriDurumu";
import { MakinaDurumuSecici } from "./DurumSecici";
import { KalipDurumuSatiri, KalipDurumlariPenceresi, TeslimOnayi } from "./detail/KalipDurumlari";
import { tamirDogrula, tamirListesiKur, tamirYaz, tamirSevkKur, tamirListesi } from "../../lib/kalipTamiri";
import { DilSecPenceresi } from "../DilSecPenceresi";
import { firmaKimligi } from "../../lib/firmaKimligi";
// Spec 0146 A-R10/2: üstteki pencere açıkken detayın iki kapanma yolu (Modal onClose ve "Kapat") bu sabiti alır.
const KAPANMAZ = () => {};

export const CustomerDetailModal = ({ fiyatBaglami = null,
  detailView,
  odakServisId = null,
  odakKalipId = null,
  odakGorusmeId = null,
  odakTaksitId = null,
  odakOdemeId = null,
  odakNonce = 0,
  onClose,
  onSwitchMachine,
  onOpenEdit,
  onOpenAddForFirm,
  isCustomer,
  canDo = () => true,
  serverPermissions = null,
  // Spec 0111 R21: toplu düzenlemenin kayıt anında kilit denetimi kendi kilidimizi başkasınınki saymasın.
  aktifKullanici = null,
  // Spec 0106 R26/2: Customers'ın kurduğu üretim formu haritası ve Extra Kalıp grubu.
  durumBaglami = null, tamirHarita = null, // spec 0115 R34
  customers, setCustomers,
  services, setServices,
  partSales, setPartSales,
  payments, setPayments,
  gorusmeler = [], setGorusmeler = null,
  dosyalar = [], setDosyalar = null, dosyaCevrimdisi = false,
  setStock,
  setPartStock, setPartStockLog, partStock = [], partStockLog = [],
  parts = [], models = [], dealers, factory, calisanlar = [],
  geoData, loadingGeo,
  kdvRates, appSettings,
  showToast,
  kalipDefs = [], partTypeDefs = [], yedekParcaSatislar = [], setYedekParcaSatislar = null,
  onGoYedekParca = null,
  // Spec 0067 R6, R8, R22: "Maliyet ve Kâr" kutusu müşteri detayından kaldırıldı (maliyet Giderler › Makina Kârlılığı'nda);
  // maliyet verisi, kurlar ve onları kapılayan gider yetkisi bu bileşene artık gelmez.
  // Spec 0024 R6, spec 0098 R1, R8: tahsilatın hangi hesaba girdiği; yalnız tahsilat hesabı yetkisiyle seçilir (yoksa alan hiç çizilmez).
  kasaHesaplari = [], tahsilatHesapYetki = false, tahsilatHesapVarsayilan = null,
  // Spec 0040 R1, R2, C10, C12: çek kaydı tahsilatla birlikte doğar (perde inikken de); çeke bağlı tahsilatın "tahsil
  // edildi" durumu çek portföyünden yönetilir.
  cekler = [], setCekler = null,
  // Spec 0169 R2, R3: tahsilat kurunun önerisi için günün kuru ve çevrimdışılık (yalnız öneri; maliyet bu bileşene gelmez, 0067).
  gununKurlari = null, kurAlinamadi = false,
  // Spec 0171 R30: satıştan iade (zaman çizelgesinden). `stock` dönüşün çakışma uyarısı ve iade silmenin yeniden düşümü için;
  // `iadeHareketleri` canlı geri ödemeler (salt okunur liste ve sınır); `iadeKasa` { hesaplar, setHareketler } yalnız Kasa yetkisi
  // ve `iade_odemesi` ile dolu (Karar 40).
  stock = [], iadeler = [], setIadeler = null, iadeHareketleri = [], iadeKasa = null,
}) => {
  const [svModal, setSvModal] = useState(null);
  const [svForm, setSvForm] = useState({});
  const [pkForm, setPkForm] = useState(null);
  const [ypForm, setYpForm] = useState(null); // yedek parça satışı formu (bu müşteri alıcı seçili)
  // Elektrik kesintisine karşı form taslakları (bkz. useFormDraft)
  const svDraftKey = svModal ? (svModal === "add" ? `servis:${detailView?.id}:new` : `servis:${svForm.id}`) : null;
  const svDraft = useFormDraft(svDraftKey, svModal ? svForm : null, setSvForm);
  const pkDraftKey = pkForm ? (pkForm.id ? `kalipsatis:${pkForm.id}` : `kalipsatis:${detailView?.id}:new`) : null;
  const pkDraft = useFormDraft(pkDraftKey, pkForm, setPkForm);
  const [paymentForm, setPaymentForm] = useState(null);
  const [paymentHata, setPaymentHata] = useState("");
  const odemeCeki = (paymentId) => (cekler || []).find(c => String(c.paymentId) === String(paymentId)) || null;
  const [newOwnerForm, setNewOwnerForm] = useState(null);
  const [editPrevOwnerForm, setEditPrevOwnerForm] = useState(null);
  const [confirmUndoOwnerId, setConfirmUndoOwnerId] = useState(null);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState(null);
  const [confirmDeleteServiceId, setConfirmDeleteServiceId] = useState(null);
  const [confirmDeletePartSaleId, setConfirmDeletePartSaleId] = useState(null);
  const [confirmDeleteYedekParca, setConfirmDeleteYedekParca] = useState(null);
  const [printLangModal, setPrintLangModal] = useState(null);
  const [sandikModal, setSandikModal] = useState(null);
  // Spec 0146 B-R7/2: kalıp durumları penceresi ve teslim onayı tek durumda: null | "liste" | { onay: n } (ikisi aynı anda açılamaz).
  const [kalipPenceresi, setKalipPenceresi] = useState(null);
  // Spec 0171: iade formu, silme onayı ve geri ödeme formu.
  const [iadeFormu, setIadeFormu] = useState(false);
  const [iadeSilinecek, setIadeSilinecek] = useState(null);
  const [iadeOdemeFormu, setIadeOdemeFormu] = useState(null); // { iade, hareket? }
  useEffect(() => { setKalipPenceresi(null); }, [detailView?.id]);
  const { mailDraft, setMailDraft, mailSendState, setMailSendState, sendMail } = useMailSender(serverPermissions);

  const { lockConflict: detailLock, forceAcquire: forceDetailLock } = useLock("customer", detailView?.id ?? null);
  // Triyaj bulgu 2: kayıt kilidi başka kullanıcıya geçince (gövde LockConflict'e döner) pencere ve onay kapanır, yazım sürmez.
  useEffect(() => { if (detailLock) setKalipPenceresi(null); }, [detailLock]);
  // Yedek parça (kargo) satışı DÜZENLERKEN "yedek_parca" kilidi al — Stok sekmesi ve Servis/Kargo
  // Panosu ile aynı alanı paylaşır, aynı satış aynı anda iki yerden düzenlenemez.
  // Spec 0111 R21: toplu düzenleme partinin birincil kaydının kilidini alır (`_kilitId`).
  const { lockConflict: ypLock, forceAcquire: forceYpLock } = useLock("yedek_parca", ypForm?.id ?? ypForm?._kilitId ?? null);
  const { baskasiKilitli, kilitliIse } = useKilitListesi(aktifKullanici);
  // Spec 0128 R9, R9/2: Extra Kalıp satışını DÜZENLERKEN pano ile aynı "part_sale" alanı (kaydın kendi kimliği); müşteri kilidi
  // aynen durur. R9/3, R9/4: anlık işlemler ve kayıt anı grubun (batchId) BÜTÜN kimliklerine bakar; pano kilidi birincil kayıtta.
  const { lockConflict: pkLock, forceAcquire: forcePkLock } = useLock("part_sale", pkForm?.id ?? null);
  const kalipGrupKilitli = (id) => kilitliIse("part_sale", grupKimlikleri(partSales, id), detailView?.name, showToast);
  // Triyaj: tahsilat hesabı penceresi geri çağırımı açılış anındaki kapanışı saklar; yazım anındaki denetim GÜNCEL listeyi okusun.
  const kalipGrupKilitliRef = useRef(kalipGrupKilitli);
  kalipGrupKilitliRef.current = kalipGrupKilitli;

  const todayStr = today();
  const factoryName = factory?.name || "Altuntaş Makina";

  const {
    detailHistory, detailTimelineEvents, detailModelInfo, detailWarrantyOk,
    detailToplamOdeme, detailKalanBorc, detailCiro, detailEkBorcAyniPB, detailEkBorcDigerPB,
    detailKalanBorcToplam, detailBekleyenCek, detailEnYakinCekVade, detailBekleyenTaksit, detailTaksitGecikmisVar, detailEnYakinTaksitVade, detailCekVadesiGecmisVar, detailMainCur, detailKalipSatisAdedi,
    detailBorcFromPrevOwner, detailServisNet, detailServisKdv, detailExtraKalipNet, detailExtraKalipKdv,
    detailYedekParcaNet, detailYedekParcaKdv,
  } = useMemo(
    () => deriveCustomerDetail({ detailView, services, partSales, payments, kdvRates, models, todayStr, factoryName, yedekParcaSatislar, dealers, parts, customers, iadeler: setIadeler ? iadeler : null }),
    [detailView, services, partSales, payments, kdvRates, models, todayStr, factoryName, yedekParcaSatislar, dealers, parts, customers, iadeler, setIadeler]
  );
  // Spec 0079: makina faturasının KDV bölümü (tahsil edilecek / toplam / alıcının beyanı); tek kapıdan.
  const makinaKdv = detailView ? satisKdvBolumu(detailView.faturali, detailView.faturaBedeli, satisGelirTarihi(detailView, detailView.installDate), kdvRates, detailView) /* spec 0184 plan Karar 1 */ : { bizKdv: 0 };

  // ── Servis parça stok ──
  // Servis parça düşümü/geri-alması TEK kaynakta (lib/servisStok) — Servis Panosu ile aynı; stok
  // hiçbir zaman eksiye düşmez (kırparak düşer). Düzenlemede sıra: geri al → yeniden düş (kırpma tabanı
  // geri-alma sonrası stok; servisParcaDus partStock+partStockLog snapshot'larından hesaplar).
  const deductServiceParts = (degisenParcalar, serviceId) =>
    servisParcaDus(degisenParcalar, serviceId, setPartStock, setPartStockLog, partStock, partStockLog);
  const restoreServiceParts = (serviceId) =>
    servisParcaGeriAl(serviceId, setPartStock, setPartStockLog);

  // ── Servis kayıtları ──
  const openAddService = () => {
    setSvForm({ customerId: detailView.id, type: "Periyodik Bakım", repairPlace: "Yerinde Onarım", yapilanIsler: "", musteriTalimati: "", fabrikaNotu: "", servisUcreti: "", date: today(), tech: "", islemFirma: factoryName, islemFirmaAd: "", islemFirmaYetkili: "", islemFirmaTel: "", islemFirmaUlke: "", islemFirmaSehir: "", odendi: false, degisenParcalar: [], parcaUcreti: "", currency: "TRY", parcaGarantiDisi: false, durum: "Bekliyor", faturaTipi: normalizeSaleType(detailView.faturali) });
    setSvModal("add");
  };
  const openEditService = sv => {
    const eski = (sv.degisenParcalar || []).some(p => typeof p === "string");
    const degisenParcalar = eski
      ? sv.degisenParcalar.map(ad => ({ ad, fiyat: sv.degisenParcalar.length ? parseMoney(sv.parcaUcreti) / sv.degisenParcalar.length : 0 }))
      : (sv.degisenParcalar || []);
    const cust = customers.find(c => c.id === sv.customerId);
    // Komisyon müşteriye yansıtıldıysa kayıtta servisUcreti/parça fiyatları KDV matrahına (kalem+komisyon)
    // ölçeklenmiş tutulur; formda kalem gösterilmeli → aynı oranda geri küçült (drift'siz, orantı tutarlı).
    const komisyon = yansitilanKomisyon(sv);
    let servisUcretiKalem = sv.servisUcreti;
    let degisenParcalar2 = degisenParcalar;
    if (komisyon > 0) {
      const storedParca = degisenParcalar.reduce((s, p) => s + (typeof p === "string" ? 0 : servisParcaSatirTutari(p)), 0);
      const storedBillable = parseMoney(sv.servisUcreti) + (sv.parcaUcretsizMi ? 0 : storedParca);
      const rf = storedBillable > 0 ? (storedBillable - komisyon) / storedBillable : 1;
      servisUcretiKalem = parseMoney(sv.servisUcreti) * rf;
      if (!sv.parcaUcretsizMi) degisenParcalar2 = degisenParcalar.map(p => typeof p === "string" ? p : { ...p, fiyat: parseMoney(p.fiyat) * rf });
    }
    setSvForm({ parcaUcreti: "", parcaGarantiDisi: false, faturaTipi: normalizeSaleType(cust?.faturali), ...sv,
      degisenParcalar: degisenParcalar2, servisUcreti: servisUcretiKalem, kkYansit: !!(sv.kartKomisyonu && sv.kartKomisyonu.yansitildi),
      kartTarihi: sv.kartKomisyonu?.bazTarih || "" });
    setSvModal({ edit: sv });
  };
  // Servis formunda eklenen dosya taslaklarını (fiziksel dosya zaten yüklendi) servise bağla.
  const bindServisDosyalari = (servisId, taslaklar) => {
    if (!setDosyalar || !servisId || !taslaklar?.length) return;
    bumpId(dosyalar);
    const yeni = taslaklar.map(f => ({ id: uid(), customerId: Number(svForm.customerId) || detailView?.id, refType: "servis", refId: servisId, ad: f.ad, dosyaAdi: f.dosyaAdi, boyut: f.boyut, tur: f.tur, tarih: today(), ekleyen: getAuditUsername() }));
    setDosyalar(p => [...yeni, ...p]);
    yeni.forEach(d => logAction({ serverPermissions, action: "olusturuldu", entity: "dosya", entityId: d.id, entityName: detailView?.name, detail: { ad: d.ad } }));
  };
  const saveService = (parcaUcretsizMi, dosyaTaslaklari = []) => {
    if (!setServices) return;
    // Spec 0079 R6/3: servisin ortak kurucusu yok; bu kurucu ile ServisPanosu.kaydet aynı üç adımı yazar (doğrulama, kart
    // tabanı, alan yazımı). Kaynak taraması ikisini birlikte arar.
    const tevkifatHata = satisTevkifatDogrula(svForm, svForm.faturaTipi);
    if (tevkifatHata) { showToast(tevkifatHata, "err"); return; }
    // Spec 0115 R14, Karar 52: kalıp listesi doğrulaması; hatalar geçici form alanına (satırın altında görünür).
    // Spec 0131 R3, Karar 19: geçersiz tahsilat günü kaydedilmez (form da engeller; güvenlik ağı).
    const svGunHata = tahsilatGunuFormHatasi(svForm, yerelBugun()) || faturaTarihiFormHatasi(svForm, yerelBugun()); // spec 0184 R4
    if (svGunHata) { showToast(svGunHata, "err"); return; }
    const tamirD = tamirDogrula(svForm);
    if (!tamirD.gecerli) { setSvForm(f => ({ ...f, _tamirHatalari: tamirD })); showToast(tamirD.hata, "err"); return; }
    const kartTaban = kartTabanKaydi(svForm);
    // Kalem (yansıtma öncesi) billable = servis + ücretli parça. Komisyon müşteriye yansıtılıyorsa
    // servisUcreti ve parça fiyatları KDV matrahına (kalem+komisyon) ölçeklenerek saklanır (Extra Kalıp deseni,
    // servis tek kayıt olduğu için orantılı); komisyon KDV matrahına girer ama ciroya girmez (Finance düşer).
    const kalemServis = parseMoney(svForm.servisUcreti);
    const kalemParca = (svForm.degisenParcalar || []).reduce((s, p) => s + servisParcaSatirTutari(p), 0);
    const kalemBillable = kalemServis + (parcaUcretsizMi ? 0 : kalemParca);
    const kkAyar = appSettings?.krediKartiKomisyonlari;
    const kkKdvOran = tahsilKdvOrani(svForm.faturaTipi, svForm.date, kdvRates, kartTaban); // uygulanan (tahsil edilen) KDV oranı (Yurtdışı/Faturasız → 0)
    const kkTarih = svForm.kartTarihi || svForm.date; // blokaj kart işlem tarihinden (boşsa servis tarihi)
    let factor = 1, yansitSnap = null;
    if (svForm.yontem === "Kredi Kartı" && svForm.kkYansit && svForm.taksitSayisi && kalemBillable > 0) {
      const a = kartYansitmaAyrim(kalemBillable, svForm.taksitSayisi, kkAyar, kkKdvOran, kkTarih);
      if (a) { factor = a.kdvMatrah / kalemBillable; yansitSnap = kartKomisyonuSnapshot(a.kartTutari, svForm.taksitSayisi, kkAyar, kkTarih, true); }
    }
    const olcek = (v) => factor === 1 ? parseMoney(v) : parseMoney(v) * factor;
    const servisUcretiSave = olcek(svForm.servisUcreti);
    // Parça fiyatları yalnız ücretli (parcaUcretsizMi=false) iken ölçeklenir; ücretsizde matraha girmez.
    const degisenParcalarSave = (parcaUcretsizMi || factor === 1)
      ? (svForm.degisenParcalar || [])
      : (svForm.degisenParcalar || []).map(p => typeof p === "string" ? p : { ...p, fiyat: olcek(p.fiyat) });
    const parcaUcreti = degisenParcalarSave.reduce((s, p) => s + servisParcaSatirTutari(p), 0);
    // Yalnızca Altuntaş'tan alınan parçaların toplamı — dış tedarik parçalar Altuntaş'a gelir/borç olarak yazılmaz
    const parcaUcretiAltuntastan = degisenParcalarSave.filter(p => typeof p !== "string" && !p.disTedarik).reduce((s, p) => s + servisParcaSatirTutari(p), 0);
    const svBillable = servisUcretiSave + (parcaUcretsizMi ? 0 : parcaUcreti);
    const svKdvDahil = svBillable + tahsilEdilecekKdv(svForm.faturaTipi, svBillable, svForm.date, kdvRates, kartTaban);
    const recTevkifat = satisTevkifatUygula({ ...svForm, servisUcreti: servisUcretiSave, degisenParcalar: degisenParcalarSave,
      customerId: svForm.customerId ? Number(svForm.customerId) : null, parcaUcretsizMi, parcaUcreti, parcaUcretiAltuntastan, parcaCurrency: svForm.currency,
      vadeTarihi: svForm.yontem === "Çek" ? (svForm.vadeTarihi || "") : "",
      tahsilEdildi: svForm.yontem === "Çek" ? !!svForm.tahsilEdildi : false,
      taksitSayisi: svForm.yontem === "Kredi Kartı" ? (svForm.taksitSayisi ?? null) : null,
      kartKomisyonu: svForm.yontem === "Kredi Kartı" ? kartTabanIsaretle(yansitSnap || kartKomisyonuSnapshot(svKdvDahil, svForm.taksitSayisi, kkAyar, kkTarih, false), kartTaban) : null }, svForm, svForm.faturaTipi);
    // Spec 0115 R7/3, C3: kimlikler burada (kurucu) verilir, tek yazıcı tamirYaz; kutu kapalıysa alan kayıtta yok (R9).
    if (svModal === "add" || tamirListesi(svForm).some(g => g.id == null)) bumpId(customers, services);
    // Spec 0131 R1, R7, R8: tahsilat günü tek yazıcıdan, eski kayda göre (yerel gün, C3).
    const svEski = svModal === "add" ? null : (services.find(x => x.id === svForm.id) || null);
    const rec = tahsilatGunuYaz(faturaTarihiUygula(tamirYaz(recTevkifat, tamirListesiKur(svForm, uid), tamirSevkKur(svForm)), svForm), { eski: svEski, bugun: yerelBugun(), gun: svForm.tahsilatTarihi }); // spec 0184 R22/2
    if (svModal === "add") {
      const newId = uid();
      // Yeni servis "Bekliyor" ile açılır → Servis Panosu zaman takibi için fabrikaya giriş anını damgala.
      const yeniRec = { ...rec, id: newId };
      if (yeniRec.durum === "Bekliyor" && !yeniRec.fabrikaGirisZamani) yeniRec.fabrikaGirisZamani = simdiYerel();
      // Hemen düşen servisi "kendi ekledik" işaretle (oluşturmada bildirim/ses çıkmasın). Planlanmış
      // (ileri zamanlı) servis ise İŞARETLENMEZ: düştüğünde oluşturan dahil herkese bildirim gelsin.
      if (!servisPlanlandiMi(yeniRec, simdiYerel())) yerelServisEkle(newId);
      setServices(p => p.some(s => s.id === newId) ? p : [yeniRec, ...p]);
      deductServiceParts(rec.degisenParcalar, newId);
      bindServisDosyalari(newId, dosyaTaslaklari);
      logAction({ serverPermissions, action: "olusturuldu", entity: "servis", entityId: newId, entityName: detailView?.name, detail: { type: rec.type } });
      showToast(dosyaTaslaklari.length ? `Servis talebi kaydedildi (${dosyaTaslaklari.length} dosya eklendi).` : "Servis talebi kaydedildi.");
    } else {
      setServices(p => p.map(s => s.id === svForm.id ? rec : s));
      servisParcaYenile(rec.degisenParcalar, svForm.id, setPartStock, setPartStockLog, partStock, partStockLog);
      bindServisDosyalari(svForm.id, dosyaTaslaklari);
      logAction({ serverPermissions, action: "duzenlendi", entity: "servis", entityId: svForm.id, entityName: detailView?.name, detail: { onceki: snapshotOnceki(services.find(x => x.id === svForm.id)) } });
      showToast("Servis talebi düzenlendi.");
    }
    svDraft.clearDraft();
    setSvModal(null);
  };
  const svUcretliMi = (sv) => (sv.type === "Garanti Dışı" || sv.type === "Periyodik Bakım") && parseMoney(sv.servisUcreti) > 0;
  const svParcaUcretliMi = (sv) => !sv.parcaUcretsizMi && parseMoney(sv.parcaUcreti) > 0;
  // Spec 0044 R2 (Q6, Q8): "Ödendi" işaretlenirken, kasa yetkisi varsa ve bize ait tutar varsa hesap penceresi açılır.
  // uygula(hesapId, gun): undefined = hesap alanına dokunma (pencere açılmadı), null = hesapsız, sayı = hesap. Spec 0131: gun
  // pencerenin günüdür; pencere açılmadıysa undefined ve yazıcı yerel bugünü yazar (R5).
  // Geri alma pencere açmaz ve hesabı temizlemez (R9).
  const [tahsilatPencere, setTahsilatPencere] = useState(null);
  const tahsilatSor = (kaynak, kayitlar, uygula) => {
    if (!tahsilatHesapYetki) return uygula(undefined);
    const durumlar = kayitlar.map(r => tahsilatHesapDurumu(kaynak, r, { factoryName, kdvRates }));
    const sorulanlar = durumlar.filter(d => d.sor);
    if (!sorulanlar.length) {
      // AC-27: para birimi uyuşmayan eski kayıt hesapsız işaretlenir, nedeni söylenir.
      const neden = durumlar.find(d => d.neden && !paraBirimiUyumluMu(kaynak, kayitlar[durumlar.indexOf(d)]))?.neden;
      if (neden) showToast(neden, "info");
      return uygula(undefined);
    }
    const pb = sorulanlar[0].currency;
    const kendi = uyumluHesapId(kasaHesaplari, kayitlar.find(r => r.hesapId != null)?.hesapId, pb); // uyumsuz hesap ön seçilmez
    // Spec 0131 R2, R12/3: pencere günü de sorar; çek ve kartta sormaz, nedenini yazar.
    setTahsilatPencere({ currency: pb, tutar: sorulanlar.reduce((a, d) => a + d.tutar, 0), varsayilan: kendi ?? tahsilatHesapVarsayilan?.(pb) ?? null, gunNedeni: tahsilatGunuNedeni(kayitlar[0]), uygula });
  };
  const hesapAlani = (h) => (h !== undefined ? { hesapId: h } : {});
  const toggleServisOdendi = (sv) => {
    if (!setServices) return;
    const yeniDurum = !sv.odendi;
    // Spec 0131 R1, R5, R6, R12: gün tek yazıcıdan (çek/kartta yazıcı yönteme kendisi bakar).
    const uygula = (h, gun) => {
      setServices(p => p.map(s => s.id === sv.id ? tahsilatGunuYaz({ ...s, odendi: yeniDurum, ...hesapAlani(h) }, { eski: s, bugun: yerelBugun(), gun }) : s));
      logAction({ serverPermissions, action: yeniDurum ? "servis_odendi" : "servis_odeme_iptal", entity: "servis", entityId: sv.id, entityName: detailView?.name });
    };
    if (yeniDurum) tahsilatSor(SATIS_KAYNAK.SERVIS, [sv], uygula); else uygula(undefined);
  };
  const deleteService = (id) => {
    if (!setServices) return;
    restoreServiceParts(id);
    setServices(p => withDeleted(p, s => s.id === id));
    logAction({ serverPermissions, action: "silindi", entity: "servis", entityId: id, entityName: detailView?.name });
    showToast("Servis kaydı silindi.");
  };

  // ── Yedek parça (kargo) satışı — bu müşteri alıcı olarak seçili gelir ──
  const openAddYedekParca = () => {
    if (!canDo("cust_yedek_parca_add")) return;
    setYpForm({ aliciTipi: "musteri", musteriId: detailView.id, dealerId: "", satirlar: [{ partId: "", miktar: "", birimFiyat: "" }], currency: "TRY", tarih: today(), faturaTipi: normalizeSaleType(detailView.faturali) || "Faturalı Yurtiçi", odendi: false });
  };
  // Komisyon müşteriye yansıtıldıysa kayıtta birimFiyat = KDV matrahı/miktar (kalem+komisyon dahil) tutulur;
  // formda KALEM birim fiyatı gösterilmeli (Extra Kalıp ile aynı davranış) → komisyonu satır toplamından geri çıkar.
  const ypKalemBirim = (s) => {
    const miktar = parseInt(s.miktar) || 0;
    const matrahToplam = miktar * parseMoney(s.birimFiyat);
    const kalemToplam = matrahToplam - yansitilanKomisyon(s);
    return miktar > 0 ? kalemToplam / miktar : parseMoney(s.birimFiyat);
  };
  const openEditYedekParca = (rec) => {
    if (!canDo("cust_yedek_parca_edit")) return;
    // Komisyon yansıtıldıysa düzenlemede kutu seçili + taksit dolu gelsin (Extra Kalıp ile birebir).
    const kkYansit = !!(rec.kartKomisyonu && rec.kartKomisyonu.yansitildi);
    if (rec.batchId != null) {
      // Toplu satış → çoklu-satır formu; kayıtlar satır satır, ortak alanlar üstte.
      const grup = (yedekParcaSatislar || []).filter(s => s.batchId === rec.batchId && !s.deletedAt);
      setYpForm({
        batchEdit: true, batchId: rec.batchId,
        aliciTipi: rec.aliciTipi, musteriId: rec.musteriId, dealerId: rec.dealerId,
        currency: rec.currency, tarih: rec.tarih, faturaTipi: rec.faturaTipi, odendi: rec.odendi, hesapId: rec.hesapId ?? null,
        // Spec 0111 R6: formun gösterdiği ortak alanlar birincil kayıttan (teslim şekli, farklı adres, tevkifat); R21 kilit anahtarı.
        _kilitId: rec.id, _acilisIdleri: grup.map(s => s.id), _odendiAcilis: !!rec.odendi,
        // Spec 0131 R9, R13/2: form düzeyindeki gün ücretli ödenmiş satırların ortak günüdür (farklıysa boş); dokunulmazsa
        // her satır kendi gününü korur (_tahsilatGunuAcilis ile karşılaştırılır).
        ...topluTahsilatGunuFormu(grup),
        fabrikaTeslim: !!rec.fabrikaTeslim, teslimatFarkli: !!rec.teslimatFarkli,
        teslimatAd: rec.teslimatAd || "", teslimatTel: rec.teslimatTel || "", teslimatAdres: rec.teslimatAdres || "",
        teslimatUlke: rec.teslimatUlke || "", teslimatSehir: rec.teslimatSehir || "", teslimatIlce: rec.teslimatIlce || "",
        ...(rec.tevkifatli ? { tevkifatli: true, tevkifatPay: rec.tevkifatPay, tevkifatPayda: rec.tevkifatPayda } : {}),
        ...ihracKayitliFormu(rec), // spec 0114 AC-64: toplu düzenleme işareti korur
        ...faturaTarihiFormu(rec), // spec 0184 R22/2, AC-31: alan alan kurulan form fatura tarihini taşır
        yontem: rec.yontem || "Nakit", vadeTarihi: rec.vadeTarihi || "", tahsilEdildi: !!rec.tahsilEdildi,
        taksitSayisi: rec.taksitSayisi || "", kkYansit, kartTarihi: rec.kartKomisyonu?.bazTarih || "",
        kargoFirma: rec.kargoFirma, kargoTakipNo: rec.kargoTakipNo, kargoTarih: rec.kargoTarih, kargoDurum: rec.kargoDurum,
        kargoSorumlusu: rec.kargoSorumlusu, panoDusmeZamani: rec.panoDusmeZamani, notlar: rec.notlar,
        satirlar: grup.map(s => ({ _kayitId: s.id, partId: s.partId, miktar: String(s.miktar), birimFiyat: ypKalemBirim(s) })),
        // Spec 0095 R13, R23: işaret form düzeyindedir. Karışık partide (düzenlemeyle oluşur) işaret yalnız bütün satırlar
        // ücretsizse gelir: yeniden kayıt ücretli bir satırın borcunu sessizce silmesin, tersine ücretsiz satır görünür borç olur.
        ...(grup.length > 0 && grup.every(satisUcretsizMi) ? { ucretsizMi: true } : {}),
        // Karışık partide formda uyarı şeridi (yalnız gösterim; kayda yazılmaz, yedekParcaRec alanları tek tek kurar).
        ...(grup.some(satisUcretsizMi) && !grup.every(satisUcretsizMi) ? { _karisikUcretsiz: true } : {}),
      });
      return;
    }
    setYpForm({ ...rec, miktar: String(rec.miktar ?? ""), birimFiyat: ypKalemBirim(rec), taksitSayisi: rec.taksitSayisi || "", kkYansit, kartTarihi: rec.kartKomisyonu?.bazTarih || "" });
  };
  const saveYedekParca = () => {
    if (ypForm.batchEdit) {
      // Spec 0111: toplu düzenleme yerinde güncellenir. Karar saf fonksiyonda (R17); burada yalnız uygulanır. Satır çıkarılmadıkça
      // hiçbir kayıt silinmez, kimlik, parti kimliği ve oluşturma zamanı durur.
      const eskiler = (yedekParcaSatislar || []).filter(s => s.batchId === ypForm.batchId && !s.deletedAt);
      const kilit = baskasiKilitli("yedek_parca", eskiler.map(s => s.id)); // R21: kayıt anında partinin bütün kayıtları
      if (kilit) { showToast(kilitRedMesaji(kilit), "err"); return; }
      const plan = topluDuzenlemePlani(eskiler, ypForm, {
        partStock, partStockLog, ayar: appSettings?.krediKartiKomisyonlari, kdvRates,
        yeniId: () => uid(), olusturmaZamani: simdiYerel(), silmeDamgasi: new Date().toISOString(), bugun: yerelBugun(), // spec 0131 C3/2
      });
      if (!plan.ok) {
        if (plan.satirHatalari) setYpForm(p => ({ ...p, _satirHatalari: plan.satirHatalari }));
        showToast(plan.hata, "err");
        return;
      }
      plan.stok.forEach(o => (o.islem === "geriAl"
        ? yedekParcaGeriAl(o.kayitId, setPartStock, setPartStockLog)
        : yedekParcaDus(o.partId, o.miktar, o.kayitId, setPartStock, setPartStockLog)));
      const guncel = new Map(plan.guncellenen.map(k => [k.id, k]));
      const sil = new Set(plan.silinen);
      // Eklenen kayıt dizinin SONUNA: birincil kayıt (dizideki ilk canlı) ve partinin dosya bağı yerinde kalsın (X8).
      setYedekParcaSatislar(p => [...p.map(s => guncel.has(s.id) ? guncel.get(s.id) : sil.has(s.id) ? { ...s, deletedAt: plan.silmeDamgasi } : s), ...plan.eklenen]);
      // R20/2: eklenen satır yeni kargodur; ekleyen bilgisayarda bastırılır, diğerlerinde alarm çalar (yeniYedekParcaSatis emsali).
      plan.eklenen.forEach(k => { if (!kargoPlanlandiMi(k, simdiYerel())) yerelServisEkle(k.id); });
      plan.guncellenen.forEach(k => logAction({ serverPermissions, action: "duzenlendi", entity: "yedek_parca_satis", entityId: k.id, entityName: detailView?.name }));
      plan.eklenen.forEach(k => logAction({ serverPermissions, action: "olusturuldu", entity: "yedek_parca_satis", entityId: k.id, entityName: detailView?.name }));
      plan.silinen.forEach(id => logAction({ serverPermissions, action: "silindi", entity: "yedek_parca_satis", entityId: id, entityName: detailView?.name }));
      showToast(topluBildirimi(ypForm, detailView?.id)); // R9/2
      setYpForm(null);
      return;
    }
    if (ypForm.id) {
      // Düzenleme: Stok alt-sekmesindeki mantığın aynısı — eski stok hareketini geri al, yeniyi düş
      // (parça/miktar değişmiş olabilir), stok eksiye düşmesin, kayıt aynı id ile güncellensin.
      const sonuc = yedekParcaRec(ypForm, appSettings?.krediKartiKomisyonlari, kdvRates);
      if (!sonuc.ok) { showToast(sonuc.hata, "err"); return; }
      const rec = sonuc.rec, eskiId = ypForm.id;
      // Spec 0065: parça ve miktar değişmemiş, tam düşülmüşse stoğa dokunulmaz (karşı hareketle log iki satır büyürdü).
      if (!netDusumAyni(partStockLog, eskiId, "bayi_satis", [rec])) {
        yedekParcaGeriAl(eskiId, setPartStock, setPartStockLog);
        const eskiDusum = netDusum(partStockLog, eskiId, "bayi_satis", rec.partId); // spec 0065 R7
        const kullanilabilir = totalMiktar(partStock, rec.partId) + eskiDusum;
        const dusulen = Math.min(rec.miktar, Math.max(0, kullanilabilir));
        yedekParcaDus(rec.partId, dusulen, eskiId, setPartStock, setPartStockLog);
      }
      setYedekParcaSatislar(p => p.map(s => s.id === eskiId ? yedekParcaGuncelle(s, rec, ypForm) : s));
      logAction({ serverPermissions, action: "duzenlendi", entity: "yedek_parca_satis", entityId: eskiId, entityName: detailView?.name });
      showToast("Yedek parça satışı güncellendi.");
      setYpForm(null);
      return;
    }
    // Ekleme (çoklu satır): alıcı bu müşteri (makina) olduğundan her parça satırı otomatik bu makinaya tahsis edilir.
    const r = yeniYedekParcaSatisCoklu(ypForm, { setYedekParcaSatislar, setPartStock, setPartStockLog, partStock, ayar: appSettings?.krediKartiKomisyonlari, kdvRates });
    if (!r.ok) { showToast(r.hata, "err"); return; }
    r.ids.forEach(id => logAction({ serverPermissions, action: "olusturuldu", entity: "yedek_parca_satis", entityId: id, entityName: detailView?.name }));
    showToast(r.n > 1 ? `${r.n} yedek parça satışı kaydedildi, stoktan düşüldü.` : "Yedek parça satışı kaydedildi, stoktan düşüldü.");
    setYpForm(null);
  };
  // Toplu satış (aynı batchId) tek olay → sil/ödeme TÜM gruba uygulanır (batchId yoksa yalnız o kayıt).
  const ypGrupIdleri = (rec) => (rec.batchId != null ? (yedekParcaSatislar || []).filter(s => s.batchId === rec.batchId && !s.deletedAt).map(s => s.id) : [rec.id]);
  // Spec 0095 R23: ödeme işlemleri partinin yalnız ÜCRETLİ satırlarına yazar (ücretsiz satırda ödeme durumu yoktur, R7/2).
  const ypOdemeIdleri = (rec) => { const idler = new Set(ypGrupIdleri(rec)); return (yedekParcaSatislar || []).filter(s => idler.has(s.id) && !satisUcretsizMi(s)).map(s => s.id); };
  const deleteYedekParca = (rec) => {
    if (!canDo("cust_yedek_parca_delete") || !setYedekParcaSatislar) return;
    const idler = ypGrupIdleri(rec);
    idler.forEach(id => yedekParcaGeriAl(id, setPartStock, setPartStockLog));
    const damga = new Date().toISOString();
    setYedekParcaSatislar(p => p.map(s => idler.includes(s.id) ? { ...s, deletedAt: damga } : s));
    idler.forEach(id => logAction({ serverPermissions, action: "silindi", entity: "yedek_parca_satis", entityId: id, entityName: detailView?.name }));
    showToast(idler.length > 1 ? `${idler.length} yedek parça satışı silindi, stok geri alındı.` : "Yedek parça satışı silindi, stok geri alındı.");
    setConfirmDeleteYedekParca(null);
  };
  const toggleYedekParcaOdendi = (rec) => {
    if (!canDo("cust_yedek_parca_payment") || !setYedekParcaSatislar) return;
    const yeni = !rec.odendi;
    const idler = new Set(ypOdemeIdleri(rec));
    if (!idler.size) return;
    const uygula = (h, gun) => {
      setYedekParcaSatislar(p => p.map(s => idler.has(s.id) ? tahsilatGunuYaz({ ...s, odendi: yeni, ...hesapAlani(h) }, { eski: s, bugun: yerelBugun(), gun }) : s));
      [...idler].forEach(id => logAction({ serverPermissions, action: yeni ? "odendi" : "odeme_iptal", entity: "yedek_parca_satis", entityId: id, entityName: detailView?.name }));
    };
    if (yeni) tahsilatSor(SATIS_KAYNAK.YEDEK, (yedekParcaSatislar || []).filter(s => idler.has(s.id)), uygula); else uygula(undefined);
  };
  // Yedek parça çeki tahsil edildi/beklemede — çek tahsil edilene kadar borçlu sayılır (satisTahsilEdildi).
  const toggleYedekParcaCekTahsil = (rec) => {
    if (!canDo("cust_yedek_parca_payment") || !setYedekParcaSatislar) return;
    const yeni = !rec.tahsilEdildi;
    const idler = new Set(ypOdemeIdleri(rec));
    if (!idler.size) return;
    setYedekParcaSatislar(p => p.map(s => idler.has(s.id) ? tahsilatGunuYaz({ ...s, tahsilEdildi: yeni }, { eski: s, bugun: yerelBugun() }) : s)); // spec 0131 R12/2
    [...idler].forEach(id => logAction({ serverPermissions, action: yeni ? "cek_tahsil_edildi" : "cek_tahsil_iptal", entity: "yedek_parca_satis", entityId: id, entityName: detailView?.name }));
  };
  // ── Extra Kalıp satışları ──
  const openAddPartSale = () => {
    setPkForm({ customerId: detailView.id, kaliplar: [], currency: "TRY", tarih: today(), odendi: false, faturaTipi: normalizeSaleType(detailView.faturali), satisFirma: factoryName, satisFirmaAd: "", satisFirmaYetkili: "", satisFirmaTel: "", satisFirmaUlke: "", satisFirmaSehir: "" });
  };
  const openEditPartSale = (ps) => {
    const cust = customers.find(c => c.id === ps.customerId);
    // Komisyon müşteriye yansıtıldıysa kayıtta ucret=KDV matrahı (kalem+komisyon) tutulur; formda kalem
    // gösterilmeli → komisyonu geri çıkar (yansitilanKomisyon). Yansıtılmadıysa ucret zaten kalem.
    const kalemFiyat = (parseMoney(ps.ucret) - yansitilanKomisyon(ps)) || (ps.ucret || "");
    setPkForm({
      id: ps.id, customerId: ps.customerId,
      // Spec 0107 R1, R2: kayıt yolunun kalıp satırından okuduğu her alan burada taşınır (yoksa kayıt işareti silerdi).
      kaliplar: [{ ad: ps.ad || "", olcu: ps.olcu || "", fiyat: kalemFiyat, uretimFormGonder: !!ps.uretimFormGonder }],
      tarih: ps.tarih || today(), currency: ps.currency || "TRY", odendi: !!ps.odendi, hesapId: ps.hesapId ?? null,
      ...tahsilatGunuFormu(ps), // spec 0131 R1/2: alan kayıtlı günle (yoksa boş) açılır
      yontem: ps.yontem || "Nakit", vadeTarihi: ps.vadeTarihi || "", tahsilEdildi: !!ps.tahsilEdildi,
      taksitSayisi: ps.taksitSayisi || "", kkYansit: !!(ps.kartKomisyonu && ps.kartKomisyonu.yansitildi),
      kartTarihi: ps.kartKomisyonu?.bazTarih || "",
      faturaTipi: ps.faturaTipi || normalizeSaleType(cust?.faturali),
      ...ihracKayitliFormu({ ...ps, faturaTipi: ps.faturaTipi || normalizeSaleType(cust?.faturali) }), // spec 0114 AC-7
      ...kdvIstisnasiFormu({ ...ps, faturaTipi: ps.faturaTipi || normalizeSaleType(cust?.faturali) }), // spec 0164 R24, AC-77: işaret ve belge numarası
      ...faturaTarihiFormu(ps), // spec 0184 R22/2, AC-31
      satisFirma: ps.satisFirma || factoryName, satisFirmaAd: ps.satisFirmaAd || "", satisFirmaYetkili: ps.satisFirmaYetkili || "",
      satisFirmaTel: ps.satisFirmaTel || "", satisFirmaUlke: ps.satisFirmaUlke || "", satisFirmaSehir: ps.satisFirmaSehir || "",
      // Servis ve Kargo Panosu (kargo takibi) alanları — düzenlemede "panoya gönder" toggle'ı seçili
      // gelsin diye kargoDurum'u da taşı (yoksa panoyaGonder=!!form.kargoDurum false döner).
      kargoDurum: ps.kargoDurum || "", kargoFirma: ps.kargoFirma || "", kargoTakipNo: ps.kargoTakipNo || "",
      kargoTarih: ps.kargoTarih || "", kargoSorumlusu: ps.kargoSorumlusu || "", panoDusmeZamani: ps.panoDusmeZamani || "",
      fabrikaTeslim: !!ps.fabrikaTeslim,
      // Farklı teslimat (sevk) adresi — düzenlemede alanlar dolu gelsin.
      teslimatFarkli: !!ps.teslimatFarkli, teslimatAd: ps.teslimatAd || "", teslimatTel: ps.teslimatTel || "",
      teslimatAdres: ps.teslimatAdres || "", teslimatUlke: ps.teslimatUlke || "", teslimatSehir: ps.teslimatSehir || "", teslimatIlce: ps.teslimatIlce || "",
    });
  };
  const savePartSale = () => {
    if (!setPartSales) return;
    const kkAyar = appSettings?.krediKartiKomisyonlari;
    if (!pkForm.id) {
      // Ekleme ortak yoldan (spec 0006 C3 / 0007 C2): bayi modalındaki "Bayi Aracılığıyla Kalıp Satışı" ile aynı.
      const r = kalipSatisiEkle(pkForm, { customers, setPartSales, setCustomers, uid, simdi: simdiYerel, bugun: today(), kkAyar, kdvRates });
      if (r.hata) { showToast(r.hata, "err"); return; }
      logAction({ serverPermissions, action: "olusturuldu", entity: "kalip_satisi", entityId: r.kayitlar[0]?.id, entityName: r.musteri.name, detail: { adet: r.kayitlar.length } });
      showToast(r.kayitlar.length > 1 ? `${r.kayitlar.length} kalıp verildi (ücretli).` : "Kalıp verildi (ücretli).");
      pkDraft.clearDraft();
      setPkForm(null);
      return;
    }
    if (kalipGrupKilitli(pkForm.id)) return; // spec 0128 R9/4: kayıt anında grubun kilidi
    const selectedCust = customers.find(c => c.id === Number(pkForm.customerId));
    const satirlar = (pkForm.kaliplar || []).filter(k => k.ad);
    if (!selectedCust || satirlar.length === 0) return;
    // Spec 0164 R6/2: dört yazıcıda aynı zincir, en dar kural (istisna) başta.
    const tevkifatHata = kdvIstisnasiDogrula(pkForm, pkForm.faturaTipi) || satisTevkifatDogrula(pkForm, pkForm.faturaTipi) || ihracKayitliDogrula(pkForm, pkForm.faturaTipi)
      || tahsilatGunuFormHatasi(pkForm, yerelBugun()) || faturaTarihiFormHatasi(pkForm, yerelBugun()); // spec 0079 R6, spec 0131 Karar 19, spec 0184 R4
    if (tevkifatHata) { showToast(tevkifatHata, "err"); return; }
    // Ortak alanlar tek kaynaktan (spec 0006 C3): Evrak'tan üretilen Extra Kalıp ile aynı kayıt.
    const ortak = kalipSatisOrtak(pkForm, selectedCust.id, today());
    const kalipKart = kalipKartHesabi(pkForm, ortak.tarih, kkAyar, kdvRates);
    const k = satirlar[0];
    const kk0 = kalipKart(k.fiyat);
    const fields = { ...ortak, ad: k.ad, olcu: k.olcu || "", ucret: kk0.ucret, uretimFormGonder: !!k.uretimFormGonder, kartKomisyonu: kk0.kartKomisyonu };
    // Panoya sonradan gönderilen (veya eski) kalıpta olusturmaZamani olmayabilir; eksikse şimdi damgala
    // ki pano sıralamasında "en son eklenen üstte" doğru çalışsın (yoksa T00:00'a düşüp altta kalır).
    setPartSales(p => p.map(x => x.id === pkForm.id ? kalipGuncelle(x, { ...fields, olusturmaZamani: x.olusturmaZamani || simdiYerel() }, pkForm) : x));
    setCustomers(p => p.map(c => c.id === selectedCust.id
      ? { ...c, kaliplar: (c.kaliplar || []).map(b => b.partSaleId === pkForm.id ? { ...b, ad: k.ad, olcu: k.olcu || "" } : b) }
      : c));
    logAction({ serverPermissions, action: "duzenlendi", entity: "kalip_satisi", entityId: pkForm.id, entityName: selectedCust.name, detail: { ad: k.ad, onceki: snapshotOnceki(partSales.find(x => x.id === pkForm.id)) } });
    showToast("Kayıt güncellendi.");
    pkDraft.clearDraft();
    setPkForm(null);
  };
  const togglePartSaleOdendi = (ps) => {
    if (!setPartSales) return;
    if (kalipGrupKilitli(ps.id)) return;
    const yeniDurum = !ps.odendi;
    const uygula = (h, gun) => {
      // Triyaj: tahsilat hesabı penceresi açıkken kilit başkasına geçmiş olabilir; yazım anında da bakılır.
      if (kalipGrupKilitliRef.current(ps.id)) return;
      setPartSales(p => p.map(x => x.id === ps.id ? tahsilatGunuYaz({ ...x, odendi: yeniDurum, ...hesapAlani(h) }, { eski: x, bugun: yerelBugun(), gun }) : x)); // spec 0131
      logAction({ serverPermissions, action: yeniDurum ? "kalip_odendi" : "kalip_odeme_iptal", entity: "kalip_satisi", entityId: ps.id, entityName: detailView?.name });
    };
    if (yeniDurum) tahsilatSor(SATIS_KAYNAK.KALIP, [ps], uygula); else uygula(undefined);
  };
  // Extra Kalıp çeki tahsil edildi/beklemede — çek tahsil edilene kadar borçlu sayılır.
  const togglePartSaleCekTahsil = (ps) => {
    if (!setPartSales) return;
    if (kalipGrupKilitli(ps.id)) return;
    const yeni = !ps.tahsilEdildi;
    setPartSales(p => p.map(x => x.id === ps.id ? tahsilatGunuYaz({ ...x, tahsilEdildi: yeni }, { eski: x, bugun: yerelBugun() }) : x)); // spec 0131 R12/2
    logAction({ serverPermissions, action: yeni ? "kalip_cek_tahsil_edildi" : "kalip_cek_tahsil_iptal", entity: "kalip_satisi", entityId: ps.id, entityName: detailView?.name });
  };
  const deletePartSale = (id) => {
    if (!setPartSales) return;
    if (kalipGrupKilitli(id)) return;
    const ps = partSales.find(x => x.id === id);
    setPartSales(p => withDeleted(p, x => x.id === id));
    if (ps?.tur === "Kalıp") {
      setCustomers(p => p.map(c => {
        if (c.id !== ps.customerId) return c;
        const kaliplar = (c.kaliplar || []).filter(k => k.partSaleId !== id);
        return { ...c, kaliplar, kalipSayisi: kaliplar.length };
      }));
    }
    logAction({ serverPermissions, action: "silindi", entity: "kalip_satisi", entityId: id, entityName: detailView?.name });
    showToast("Extra Kalıp kaydı silindi.");
  };

  // ── Ödemeler ──
  // ── Görüşme kayıtları: telefon/ziyaret notları + takip tarihi ("aranacaklar") ──
  const [gorusmeForm, setGorusmeForm] = useState(null);
  const [gorusmelerAcik, setGorusmelerAcik] = useState(false); // akordeon: varsayılan kapalı
  // Genel arama / anasayfa "Aranacaklar": bu görüşmeye odaklan → akordeonu aç + satıra kaydır + vurgula.
  const gorusmeOdakRef = useRef(null);
  useEffect(() => {
    if (odakGorusmeId == null) return;
    setGorusmelerAcik(true);
    const t = setTimeout(() => gorusmeOdakRef.current?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 120);
    return () => clearTimeout(t);
  }, [odakGorusmeId, odakNonce]);
  const [confirmDeleteGorusmeId, setConfirmDeleteGorusmeId] = useState(null);
  const detailGorusmeler = useMemo(
    () => gorusmeler.filter(g => !g.deletedAt && g.customerId === detailView?.id).sort((a, b) => (b.tarih || "").localeCompare(a.tarih || "")),
    [gorusmeler, detailView?.id]
  );
  const saveGorusme = () => {
    if (!setGorusmeler || !gorusmeForm?.not?.trim()) { showToast("Görüşme notu boş olamaz.", "err"); return; }
    bumpId(gorusmeler, customers, services, partSales, payments);
    const rec = {
      id: uid(), customerId: detailView.id, tarih: gorusmeForm.tarih || today(),
      tur: gorusmeForm.tur || "Gelen Arama", not: gorusmeForm.not.trim(),
      takipTarihi: gorusmeForm.takipTarihi || "", tamamlandi: false, kullanici: getAuditUsername(),
    };
    setGorusmeler(p => [rec, ...p]);
    logAction({ serverPermissions, action: "olusturuldu", entity: "gorusme", entityId: rec.id, entityName: detailView?.name, detail: { tur: rec.tur } });
    showToast("Görüşme kaydedildi.");
    setGorusmeForm(null);
  };
  const toggleGorusmeTamam = (g) => {
    if (!setGorusmeler) return;
    setGorusmeler(p => p.map(x => x.id === g.id ? { ...x, tamamlandi: !x.tamamlandi } : x));
  };
  const deleteGorusme = (id) => {
    if (!setGorusmeler) return;
    setGorusmeler(p => withDeleted(p, x => x.id === id));
    logAction({ serverPermissions, action: "silindi", entity: "gorusme", entityId: id, entityName: detailView?.name });
    showToast("Görüşme silindi.");
  };

  // ── Dosya arşivi (makina bazlı) — render/işlem CustomerFilesSection'da. Burada yalnız
  // çizelgeyle paylaşılan filtre durumu ve dosya adedi (ataş rozetleri için) tutulur. ──
  const [dosyaFiltre, setDosyaFiltre] = useState(null);     // { refType, refId } — rozete tıklayınca o kayda filtrele
  const detailServices = useMemo(
    () => services.filter(s => !s.deletedAt && s.customerId === detailView?.id).sort((a, b) => (b.date || "").localeCompare(a.date || "")),
    [services, detailView?.id]
  );
  // Bu müşterinin servis kimlikleri — bayi tarafında bu servislere bağlanan dosyalar da burada görünsün.
  const detailServisIdKumesi = useMemo(() => new Set(detailServices.map(s => s.id)), [detailServices]);
  const detailDosyalar = useMemo(
    () => dosyalar.filter(d => dosyaBuKayitYerinde(d, "customerId", detailView?.id, detailServisIdKumesi))
      .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || "")),
    [dosyalar, detailView?.id, detailServisIdKumesi]
  );
  // Dosya hedefleri: toplu satış (aynı batchId) TEK seçenek olsun → batchId'ye göre grupla (id = birincil kayıt).
  const batchGrupla = (kayitlar, adFn) => {
    const m = new Map();
    for (const s of kayitlar) { const k = s.batchId != null ? "b:" + s.batchId : "s:" + s.id; if (!m.has(k)) m.set(k, []); m.get(k).push(s); }
    return [...m.values()].map(g => ({ id: g[0].id, ad: adFn(g) }));
  };
  const detailKalipSatislari = useMemo(
    () => batchGrupla(
      (partSales || []).filter(p => !p.deletedAt && p.customerId === detailView?.id && p.tur === "Kalıp"),
      (g) => g.length > 1
        ? `${[...new Set(g.map(p => p.ad).filter(Boolean))].join(", ") || "Kalıp"} · ${g.length} kalıp`
        : `${g[0].ad || ""}${g[0].olcu ? ` (${g[0].olcu})` : ""}`
    ),
    [partSales, detailView?.id]
  );
  const detailYedekParcalar = useMemo(
    () => (partSales || []).filter(p => !p.deletedAt && p.customerId === detailView?.id && p.tur !== "Kalıp"),
    [partSales, detailView?.id]
  );
  // Bu müşteriye yapılan yedek parça (kargo) satışları — dosya bağlanabilecek hedefler ({id, ad}); toplu satış tek seçenek.
  const detailYedekKargolar = useMemo(
    () => batchGrupla(
      (yedekParcaSatislar || []).filter(s => !s.deletedAt && s.aliciTipi === "musteri" && Number(s.musteriId) === detailView?.id),
      (g) => g.map(s => `${parcaAdi((parts || []).find(p => String(p.id) === String(s.partId))) || "yedek parça"} ×${s.miktar}`).join(", ")
    ),
    [yedekParcaSatislar, parts, detailView?.id]
  );
  const detailOdemeler = useMemo(
    () => (payments || []).filter(p => !p.deletedAt && p.customerId === detailView?.id).sort((a, b) => (b.tarih || "").localeCompare(a.tarih || "")),
    [payments, detailView?.id]
  );
  const dosyaAdet = (refType, refId) => detailDosyalar.filter(d => d.refType === refType && d.refId === refId).length;
  // Zaman çizelgesi ataş rozetine tıklama → o kayda filtrele. CustomerFilesSection filtre değişince
  // kendini açıp görünüme kaydırır. dosyaFiltre burada tutulur çünkü çizelgeyle paylaşımlı.
  const openDosyalarFiltreli = (refType, refId) => setDosyaFiltre({ refType, refId });
  // Makina değişince dosya filtresi sıfırlanır (diğer makinanın kayıtlarına işaret etmesin);
  // bölümün bağ seçimi/akordeon durumu CustomerFilesSection'ın key=detailView.id remount'uyla sıfırlanır.
  useEffect(() => { setDosyaFiltre(null); }, [detailView?.id]);

  const openAddPayment = () => {
    setPaymentHata("");
    setPaymentForm({ customerId: detailView.id, tarih: today(), satirlar: [], currency: detailView.currency || "TRY", not: "" });
  };
  // Taksit tahsilatı: ödeme formu taksit tutarıyla önceden doldurulur; kaydedilince
  // savePayment içinde taksit oluşan ödeme kaydına bağlanır (odemeId) ve kapanır
  const tahsilTaksit = (taksit) => {
    setPaymentForm({
      customerId: detailView.id, tarih: today(), currency: detailView.currency || "TRY",
      not: `Taksit tahsilatı (vade ${taksit.vadeTarihi ? fmtTR(taksit.vadeTarihi) : "-"})`,
      satirlar: [{ id: 1, tutar: String(taksit.tutar ?? ""), yontem: "Nakit" }],
      _taksitId: taksit.id,
    });
  };
  // ── Spec 0171: satıştan iade (R1–R8, R16–R20, R23–R25, C3, C13) ──
  const iadeKaydet = (kayit, odeme) => {
    const c = detailView;
    if (!c || !setIadeler || kilitliIse("customer", c.id, c.name, showToast)) return;
    bumpId(iadeler, iadeHareketleri);
    const id = uid();
    setIadeler(p => [...p, { id, ...kayit }]);
    // C3, R16–R17: stoğa dönüş tek planlayıcıdan; iade yolu kapıyı uygulamaz, satır `iadeId` taşır (R16/2, R16/3).
    if (setStock) {
      bumpId(stock);
      const plan = makinaDonusPlani(c, { stock, partStockLog, kitTasi: !!setPartStockLog, yeniId: uid(), bugun: kayit.tarih, iadeId: id });
      if (plan) {
        setStock(p => [plan.satir, ...p]);
        if (plan.logBagla && setPartStockLog) setPartStockLog(plan.logBagla);
      }
    }
    if (odeme && iadeKasa?.setHareketler) iadeKasa.setHareketler(p => [...(p || []), { id: uid(), ...odeme, iadeId: id }]);
    logAction({ serverPermissions, action: "olusturuldu", entity: "iade", entityId: id, entityName: c.name, detail: { model: c.model, seri: c.serialNo, tarih: kayit.tarih } });
    setIadeFormu(false);
    showToast("İade kaydedildi; makina stoğa döndü.");
  };
  const iadeSilAc = (iade) => {
    if (iadeOdemeleri(iadeHareketleri, iade.id).length && !iadeKasa) { showToast("Bu iadenin geri ödemesi var; silmek için Kasa yetkisi ve geri ödeme izni gerekir.", "err"); return; }
    setIadeSilinecek(iade);
  };
  const iadeSilOnayla = (secim) => {
    const iade = iadeSilinecek, c = detailView;
    setIadeSilinecek(null);
    if (!iade || !c || kilitliIse("customer", c.id, c.name, showToast)) return;
    // R19, Karar 38: dönen makina stoktan yeniden düşülür; stokta değilse (satıldı, silindi) iade silinmez.
    const plan = iadeDonusuGeriAlPlani(iade, c, stock);
    if (!plan) { showToast(IADE_METIN.donusYok, "err"); return; }
    const ts = new Date().toISOString();
    setIadeler(p => p.map(x => (x.id === iade.id ? { ...x, deletedAt: ts } : x)));
    setStock?.(p => p.filter(x => x.id !== plan.satirId));
    if (plan.logBagla && setPartStockLog) setPartStockLog(plan.logBagla);
    // R25: geri ödeme ya iadeyle çöpe gider ya da bağı düşerek kalır.
    if (iadeKasa?.setHareketler && iadeOdemeleri(iadeHareketleri, iade.id).length) {
      iadeKasa.setHareketler(p => (p || []).map(m => (m && !m.deletedAt && m.tur === IADE_ODEME_TUR && String(m.iadeId) === String(iade.id)
        ? (secim === "birak" ? geriOdemeyiBirak(m) : { ...m, deletedAt: ts }) : m)));
    }
    logAction({ serverPermissions, action: "silindi", entity: "iade", entityId: iade.id, entityName: c.name });
    showToast("İade çöp kutusuna taşındı; makina stoktan yeniden düşüldü.");
  };
  const iadeOdemeKaydet = (hareket) => {
    const f = iadeOdemeFormu;
    setIadeOdemeFormu(null);
    if (!f || !iadeKasa?.setHareketler) return;
    if (f.hareket) iadeKasa.setHareketler(p => (p || []).map(m => (m.id === f.hareket.id ? hareket : m)));
    else { bumpId(iadeHareketleri); iadeKasa.setHareketler(p => [...(p || []), { id: uid(), ...hareket }]); }
    logAction({ serverPermissions, action: f.hareket ? "duzenlendi" : "olusturuldu", entity: "kasa_hareketi", entityId: f.hareket?.id, entityName: detailView?.name, detail: { tur: IADE_ODEME_TUR } });
    showToast(f.hareket ? "Geri ödeme düzenlendi." : "Geri ödeme kaydedildi.");
  };
  const iadeOdemeSil = (m) => {
    if (!iadeKasa?.setHareketler) return;
    const ts = new Date().toISOString();
    iadeKasa.setHareketler(p => (p || []).map(x => (x.id === m.id ? { ...x, deletedAt: ts } : x)));
    logAction({ serverPermissions, action: "silindi", entity: "kasa_hareketi", entityId: m.id, entityName: detailView?.name, detail: { tur: IADE_ODEME_TUR } });
    showToast("Geri ödeme çöp kutusuna taşındı.");
  };
  const detailIade = detailView && setIadeler ? satisIadesi(iadeler, detailView.id) : null;
  const iadeEdilebilir = !!(isCustomer && setIadeler && detailView && !detailView.isResale && canDo("cust_iade") && !detailIade);

  const openEditPayment = (p) => {
    setPaymentForm({
      id: p.id, customerId: p.customerId, tarih: p.tarih || today(), tutar: p.tutar || "", currency: p.currency || "TRY", not: p.not || "",
      yontem: p.yontem || "Nakit", vadeTarihi: p.vadeTarihi || "", tahsilEdildi: !!p.tahsilEdildi, hesapId: p.hesapId ?? null,
      kur: Number(p.kur) > 0 ? kurMetinOf(p.kur) : "", // spec 0169 R4: kayıtlı kur gösterilir, öneriyle ezilmez
      cek: (() => { const c = odemeCeki(p.id); return c ? { no: c.no, banka: c.banka, kesideci: c.kesideci, tur: c.tur } : { no: "", banka: "", kesideci: "", tur: "hamiline" }; })(),
    });
    setPaymentHata("");
  };
  const syncKalanBorc = (customerId, newPayments) => {
    setCustomers(p => p.map(c => c.id === customerId ? { ...c, kalanBorc: calcKalanBorc(c, newPayments, kdvRates) } : c));
  };
  const savePayment = () => {
    if (!setPayments || !paymentForm) return;
    const customerId = Number(paymentForm.customerId);
    // `payments` yalnız canlı (çöpte olmayan) tahsilatlardır: kalan borç onunla hesaplanır, ama state'e yazım tam dizi
    // üzerinde yapılır (triyaj: canlı diziyi geri yazmak bütün müşterilerin çöpteki tahsilatlarını kalıcı siliyordu).
    let newPayments, guncelle;
    // Spec 0040 R2: çek kayıtları (yeni ve sonradan bağlanan) ile güncellenen çek alanları.
    const yeniCekler = [];
    let cekGuncelle = null;
    // Spec 0169 AC-11, AC-35: geçersiz kur kaydı durdurur (boş kur geçerlidir, R3).
    const kurHata = paymentForm.id ? satirKurHatasi(paymentForm.kur, paymentForm.currency)
      : (paymentForm.satirlar || []).filter(r => parseMoney(r.tutar) > 0).map(r => satirKurHatasi(r.kur, paymentForm.currency)).find(Boolean);
    if (kurHata) { setPaymentHata(kurHata); return; }
    if (paymentForm.id) {
      if (parseMoney(paymentForm.tutar) <= 0) return;
      const yontem = paymentForm.yontem || "Nakit";
      const bagli = odemeCeki(paymentForm.id);
      if (yontem === "Çek" && bagli) {
        const d = cekDogrula(paymentForm.cek || {}, { cekler, tutar: paymentForm.tutar });
        if (!d.kayit) { setPaymentHata(Object.values(d.hatalar)[0]); return; }
        cekGuncelle = { ...bagli, ...d.kayit };
      } else if (yontem === "Çek" && (String(paymentForm.cek?.no || "").trim() || String(paymentForm.cek?.banka || "").trim())) {
        // R2: mevcut tahsilata sonradan çek bağlama.
        const d = cekDogrula(paymentForm.cek || {}, { cekler, tutar: paymentForm.tutar });
        if (!d.kayit) { setPaymentHata(Object.values(d.hatalar)[0]); return; }
        yeniCekler.push(yeniCek(d.kayit, paymentForm.id, paymentForm.tarih || today(), uid()));
      }
      const fields = {
        customerId, tarih: paymentForm.tarih || today(), tutar: parseMoney(paymentForm.tutar),
        currency: paymentForm.currency || "TRY", not: paymentForm.not || "", yontem,
        vadeTarihi: yontem === "Çek" ? (paymentForm.vadeTarihi || "") : undefined,
        // C10: çeke bağlı tahsilatta durum çek kaydındadır; bayrağa formdan dokunulmaz.
        tahsilEdildi: yontem === "Çek" ? (bagli ? !!payments.find(x => x.id === paymentForm.id)?.tahsilEdildi : !!paymentForm.tahsilEdildi) : undefined,
        // Hesap alanı yalnız tahsilat hesabı yetkisiyle çizilir (spec 0098); yetkisiz düzenleme mevcut hesabı korur (AC-16).
        ...(tahsilatHesapYetki ? { hesapId: paymentForm.hesapId === "" || paymentForm.hesapId == null ? null : paymentForm.hesapId } : {}),
      };
      // Spec 0169 AC-48: kur birleşimin SONUCUNA tek yazıcıyla uygulanır; `{ ...x, ...fields }` boşaltılan kuru silmezdi (0114 dersi).
      const yaz = (x) => tahsilatKurYaz({ ...x, ...fields }, satirKurunuCoz({ kur: paymentForm.kur }));
      newPayments = payments.map(x => x.id === paymentForm.id ? yaz(x) : x);
      guncelle = (p) => p.map(x => x.id === paymentForm.id ? yaz(x) : x);
      logAction({ serverPermissions, action: "duzenlendi", entity: "odeme", entityId: paymentForm.id, entityName: detailView?.name, detail: { onceki: snapshotOnceki(payments.find(x => x.id === paymentForm.id)) } });
      showToast("Ödeme güncellendi.");
    } else {
      const satirlar = (paymentForm.satirlar || []).filter(r => parseMoney(r.tutar) > 0);
      if (satirlar.length === 0) return;
      // Spec 0040 R1, R14, AC-32: her çek satırı numara ve banka ister.
      for (const r of satirlar) if (r.yontem === "Çek") {
        const d = cekDogrula(r.cek || {}, { cekler, tutar: r.tutar });
        if (!d.kayit) { setPaymentHata(Object.values(d.hatalar)[0]); return; }
      }
      const ortak = { customerId, tarih: paymentForm.tarih || today(), currency: paymentForm.currency || "TRY", not: paymentForm.not || "" };
      bumpId(customers, services, partSales, payments);
      // Kredi kartı ödemesi: girilen tutar KDV hariç mal → karta KDV + komisyon eklenir, borçtan KDV dahil düşer.
      // Spec 0079 R13 (revizyon 2): müşterinin ödediği (tevkifat düşülmüş) KDV oranı; faturasız/yurtdışı → 0.
      const odemeKdvOran = tahsilKdvOrani(detailView?.faturali, ortak.tarih, kdvRates, detailView);
      const yeniKayitlar = satirlar.map(r => tahsilatKurYaz((() => {
        // Spec 0063 R13, R4: hesap satırın alanıdır; boş satırda alan hiç yazılmaz.
        const base = { id: uid(), ...ortak, yontem: r.yontem || "Nakit", ...(tahsilatHesapYetki && r.hesapId != null && r.hesapId !== "" ? { hesapId: r.hesapId } : {}) };
        if (r.yontem === "Kredi Kartı" && r.taksitSayisi) {
          const mk = makinaKartOdemesi(parseMoney(r.tutar), r.taksitSayisi, appSettings?.krediKartiKomisyonlari, r.kartTarihi || ortak.tarih, !!r.kkYansit, odemeKdvOran);
          return { ...base, tutar: mk.tutar, taksitSayisi: r.taksitSayisi, kartKomisyonu: kartTabanIsaretle(mk.kartKomisyonu, detailView) };
        }
        return { ...base, tutar: parseMoney(r.tutar), ...(r.yontem === "Çek" ? { vadeTarihi: r.vadeTarihi || "", tahsilEdildi: false } : {}) };
      })(), satirKurunuCoz(r))); // spec 0169 R1, AC-37, AC-55: satırın kuru kendi kaydına
      satirlar.forEach((r, i) => { if (r.yontem === "Çek") yeniCekler.push(yeniCek(cekDogrula(r.cek || {}, { cekler }).kayit, yeniKayitlar[i].id, ortak.tarih, uid())); });
      newPayments = [...yeniKayitlar, ...payments];
      guncelle = (p) => [...yeniKayitlar, ...p];
      // Taksit tahsilatıysa taksiti oluşan ödeme kaydına bağla (plan satırı kapanır)
      if (paymentForm._taksitId != null && yeniKayitlar[0]) {
        setCustomers(p => p.map(c => c.id === customerId
          ? { ...c, odemePlani: (c.odemePlani || []).map(r => r.id === paymentForm._taksitId ? { ...r, odemeId: yeniKayitlar[0].id } : r) }
          : c));
      }
      logAction({ serverPermissions, action: "olusturuldu", entity: "odeme", entityId: yeniKayitlar[0]?.id, entityName: detailView?.name, detail: { adet: yeniKayitlar.length } });
      showToast(yeniKayitlar.length > 1 ? `${yeniKayitlar.length} ödeme kaydedildi.` : "Ödeme kaydedildi.");
    }
    setPayments(guncelle);
    syncKalanBorc(customerId, newPayments);
    if (setCekler && (yeniCekler.length || cekGuncelle)) {
      setCekler(p => [...p.map(c => (cekGuncelle && c.id === cekGuncelle.id ? cekGuncelle : c)), ...yeniCekler]);
      if (yeniCekler.length) logAction({ serverPermissions, action: "olusturuldu", entity: "cek", entityId: yeniCekler[0].id, entityName: detailView?.name, detail: { adet: yeniCekler.length } });
    }
    setPaymentHata("");
    setPaymentForm(null);
  };
  const deletePayment = (id) => {
    if (!setPayments) return;
    const payment = payments.find(x => x.id === id);
    // Spec 0040 Q7: ciro edilmiş çekin tahsilatı silinemez; önce ciro iptal edilir.
    if (payment && !tahsilatSilinebilirMi(payment, cekler)) { showToast("Bu tahsilatın çeki ciro edilmiş. Önce Kasa › Çek Portföyü'nden ciroyu iptal edin."); return; }
    const newPayments = payments.filter(x => x.id !== id);
    setPayments(p => withDeleted(p, x => x.id === id));
    if (payment) syncKalanBorc(payment.customerId, newPayments);
    // Ödeme bir taksite bağlıysa taksit tekrar "bekliyor" durumuna döner
    if (payment) setCustomers(p => p.map(c => c.id === payment.customerId
      ? { ...c, odemePlani: (c.odemePlani || []).map(r => r.odemeId === id ? { ...r, odemeId: null } : r) }
      : c));
    logAction({ serverPermissions, action: "silindi", entity: "odeme", entityId: id, entityName: detailView?.name });
    showToast("Ödeme silindi.");
  };
  const toggleCekTahsil = (payment) => {
    if (!setPayments) return;
    // Spec 0040 C10, AC-25: çeke bağlı tahsilatta durum çek portföyünden yönetilir.
    if (odemeCeki(payment.id)) { showToast("Bu çekin durumu Kasa › Çek Portföyü'nden değiştirilir."); return; }
    const cevir = (x) => x.id === payment.id ? { ...x, tahsilEdildi: !x.tahsilEdildi } : x;
    const newPayments = payments.map(cevir);
    setPayments(p => p.map(cevir)); // tam dizi üzerinde: çöpteki tahsilatlar korunur
    syncKalanBorc(payment.customerId, newPayments);
  };

  // ── 2. el devir ──
  const saveNewOwner = () => {
    setCustomers(p => p.map(c => {
      if (c.id !== newOwnerForm._machineId) return c;
      const prev = {
        name: c.name, satisYapan: c.satisYapan, adres: c.adres, phone: c.phone || "", aciklama: c.aciklama || "",
        email: c.email || "", yetkili1Ad: c.yetkili1Ad || "", yetkili1Tel: c.yetkili1Tel || "",
        yetkili2Ad: c.yetkili2Ad || "", yetkili2Tel: c.yetkili2Tel || "",
        city: c.city, country: c.country, soldDate: newOwnerForm.saleDate || today(),
      };
      return {
        ...c, prevOwners: [...(c.prevOwners || []), prev],
        name: newOwnerForm.name, phone: newOwnerForm.phone || "",
        email: newOwnerForm.email || "",
        yetkili1Ad: newOwnerForm.yetkili1Ad || "", yetkili1Tel: newOwnerForm.yetkili1Tel || "",
        yetkili2Ad: newOwnerForm.yetkili2Ad || "", yetkili2Tel: newOwnerForm.yetkili2Tel || "",
        adres: newOwnerForm.adres || "", city: newOwnerForm.city || "", country: newOwnerForm.country || "",
        aciklama: newOwnerForm.aciklama || "",
        isResale: true,
        satisYapan: newOwnerForm.satanFirma?.trim() || "2. El Devir",
      };
    }));
    logAction({ serverPermissions, action: "yeni_sahip", entity: "musteri", entityId: newOwnerForm._machineId, entityName: newOwnerForm.name, detail: { eskiSahip: detailView?.name } });
    showToast("Devir tamamlandı. Yeni sahip kaydedildi.");
    setNewOwnerForm(null);
  };
  const openEditPrevOwner = (machineId, index, owner) => {
    setEditPrevOwnerForm({
      _machineId: machineId, _index: index,
      name: owner.name || "", satisYapan: owner.satisYapan || "", phone: owner.phone || "",
      email: owner.email || "", yetkili1Ad: owner.yetkili1Ad || "", yetkili1Tel: owner.yetkili1Tel || "",
      yetkili2Ad: owner.yetkili2Ad || "", yetkili2Tel: owner.yetkili2Tel || "",
      adres: owner.adres || "", city: owner.city || "", country: owner.country || "",
      aciklama: owner.aciklama || "", soldDate: owner.soldDate || "",
    });
  };
  const saveEditPrevOwner = () => {
    setCustomers(p => p.map(c => {
      if (c.id !== editPrevOwnerForm._machineId) return c;
      const prevOwners = c.prevOwners.map((o, i) => i !== editPrevOwnerForm._index ? o : {
        name: editPrevOwnerForm.name, satisYapan: editPrevOwnerForm.satisYapan, phone: editPrevOwnerForm.phone || "",
        email: editPrevOwnerForm.email || "", yetkili1Ad: editPrevOwnerForm.yetkili1Ad || "", yetkili1Tel: editPrevOwnerForm.yetkili1Tel || "",
        yetkili2Ad: editPrevOwnerForm.yetkili2Ad || "", yetkili2Tel: editPrevOwnerForm.yetkili2Tel || "",
        adres: editPrevOwnerForm.adres || "", city: editPrevOwnerForm.city || "", country: editPrevOwnerForm.country || "",
        aciklama: editPrevOwnerForm.aciklama || "", soldDate: editPrevOwnerForm.soldDate || "",
      });
      return { ...c, prevOwners };
    }));
    showToast("Sahiplik geçmişi kaydı güncellendi.");
    setEditPrevOwnerForm(null);
  };
  const undoLastOwnerTransfer = (machineId) => {
    setCustomers(p => p.map(c => {
      if (c.id !== machineId || !c.prevOwners?.length) return c;
      const last = c.prevOwners[c.prevOwners.length - 1];
      const prevOwners = c.prevOwners.slice(0, -1);
      return {
        ...c, prevOwners,
        name: last.name, satisYapan: last.satisYapan, phone: last.phone || "",
        email: last.email || "", yetkili1Ad: last.yetkili1Ad || "", yetkili1Tel: last.yetkili1Tel || "",
        yetkili2Ad: last.yetkili2Ad || "", yetkili2Tel: last.yetkili2Tel || "",
        adres: last.adres || "", city: last.city || "", country: last.country || "",
        aciklama: last.aciklama || "",
        isResale: prevOwners.length > 0,
      };
    }));
    showToast("Son devir geri alındı.");
    setConfirmUndoOwnerId(null);
  };

  // ── Yazdırma / e-posta ──
  const servisT = (lang = "TR") => ({ ...((appSettings?.translations?.servis) || {}), _lang: lang });
  const makinaT = (lang = "TR") => ({ ...((appSettings?.translations?.makina) || {}), _lang: lang });
  const openPrintOrPick = (type, sv) => {
    setPrintLangModal({ type, sv });
  };
  const kaseResmi = appSettings?.kaseResmi || "";

  const openSandikEtiket = () => setSandikModal({
    gonderen: { ad: firmaKimligi(factory, "", "").evrakUnvani, tel: factory?.phone || "", email: factory?.email || "", web: factory?.web || "", adres: factory?.adres || "", city: factory?.city || "", country: factory?.country || "" },
    alici: {
      firmaAdi: detailView.name || "",
      adres: detailView.adres || "",
      city: detailView.city || "",
      country: detailView.country || "",
      tel: detailView.phone || "",
      yetkili1Ad: detailView.yetkili1Ad || "",
      yetkili1Tel: detailView.yetkili1Tel || "",
      yetkili2Ad: detailView.yetkili2Ad || "",
      yetkili2Tel: detailView.yetkili2Tel || "",
      model: detailView.model || "",
      serialNo: detailView.serialNo || "",
      brutKg: detailView.brutKg || "",
    },
  });

  const printSandikEtiket = () => {
    const sandikT = appSettings?.translations?.sandik || {};
    // Brüt kg makina kaydına yazılır: bir sonraki etikette ve dışa aktarımda dolu gelir.
    const kg = parseMoney(sandikModal.alici.brutKg) || null;
    if ((detailView?.brutKg ?? null) !== kg) setCustomers(p => p.map(c => c.id === detailView.id ? { ...c, brutKg: kg } : c));
    const html = buildSandikEtiketiHtml(sandikModal.gonderen, { ...sandikModal.alici, brutKg: kg }, sandikT);
    if (window.appPrint) { window.appPrint.printHtml(html, null, "sandik-etiketi.pdf"); return; }
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  // Servis formu çıktısına o servise eklenmiş resimler de girer (fabrika notunun altında).
  // Resimler diskte (istemci modunda sunucuda) durduğu için içerikleri okunup HTML'e gömülür;
  // yazdırma ayrı bir pencerede açıldığı için dosya yolu vermek işe yaramaz.
  const servisResimleri = async (sv) => {
    if (!window.appFiles?.dataUrl) return [];
    const RESIM = /\.(jpg|jpeg|png|gif|webp)$/i;
    const ekler = (dosyalar || []).filter(d => !d.deletedAt && d.refType === "servis" && d.refId === sv.id && RESIM.test(d.dosyaAdi || ""));
    const sonuc = [];
    for (const d of ekler) {
      try {
        const r = await window.appFiles.dataUrl(d.dosyaAdi);
        if (r?.ok && r.dataUrl) sonuc.push({ dataUrl: r.dataUrl, ad: d.ad || d.dosyaAdi });
      } catch { /* okunamayan resim çıktıyı engellemesin */ }
    }
    return sonuc;
  };
  const printServiceForm = async (sv, lang = "TR") =>
    printServiceFormTemplate(sv, customers, kdvRates, servisT(lang), kaseResmi, factory, await servisResimleri(sv));
  const printMachineReport = (lang = "TR") => {
    if (!detailView) return;
    printMachineReportTemplate(detailView, detailHistory, partSales, makinaT(lang), kaseResmi, parts, factory, partTypeDefs, yedekParcaSatislar, dealers);
  };
  const openMailMachineReport = (lang = "TR") => {
    if (!detailView) return;
    const html = stripAutoPrint(buildMachineReportHtml(detailView, detailHistory, partSales, makinaT(lang), kaseResmi, parts, factory, partTypeDefs, yedekParcaSatislar, dealers));
    const sablon = renderMailTemplate(appSettings?.mailTemplates, lang === "EN" ? "makinaRaporuEN" : "makinaRaporu", {
      firma: detailView.name || "", firmaAdi: firmaKimligi(factory, detailView.installDate, "Altuntaş Makina").evrakUnvani, // spec 0166 R17
    });
    setMailDraft({
      to: detailView.email || "",
      subject: sablon.konu,
      text: sablon.metin,
      pdfHtml: html,
      pdfFileName: `makina-raporu-${(detailView.serialNo || detailView.name || "kayit").replace(/\s+/g, "-")}.pdf`,
    });
    setMailSendState({ state: "idle", error: null });
  };
  const openMailServiceForm = (sv, lang = "TR") => {
    const cust = customers.find(c => c.id === sv.customerId);
    const html = stripAutoPrint(buildServiceFormHtml(sv, customers, kdvRates, { forEmail: true, translations: servisT(lang), kaseResmi, factory }));
    const sablon = renderMailTemplate(appSettings?.mailTemplates, lang === "EN" ? "servisFormuEN" : "servisFormu", {
      firma: cust?.name || "", firmaAdi: firmaKimligi(factory, sv.date, "Altuntaş Makina").evrakUnvani, // spec 0166 R17
    });
    setMailDraft({
      to: cust?.email || "",
      subject: sablon.konu,
      text: sablon.metin,
      pdfHtml: html,
      pdfFileName: `servis-formu-${(cust?.serialNo || cust?.name || "kayit").replace(/\s+/g, "-")}.pdf`,
    });
    setMailSendState({ state: "idle", error: null });
  };
  const previewMailAttachment = () => {
    if (!mailDraft?.pdfHtml) return;
    if (window.appPrint) { window.appPrint.printHtml(mailDraft.pdfHtml); return; }
    const blob = new Blob([mailDraft.pdfHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const sendMailDraft = async () => {
    const res = await sendMail({ to: mailDraft.to, subject: mailDraft.subject, text: mailDraft.text, pdfHtml: mailDraft.pdfHtml, pdfFileName: mailDraft.pdfFileName, type: "musteri" });
    if (res?.ok) showToast("E-posta gönderildi.");
  };

  // ── Render ──
  const firmMachines = isCustomer ? customers.filter(c => trLower(c.name) === trLower(detailView.name)) : [];
  const hasMultiple = firmMachines.length > 1;

  // Spec 0146: makinayla verilen kalıplar, özet ve toplu teslim aynı yardımcılardan (A-R8, Tuzak T5); harita durumBaglami'ndan.
  const kalipBaglami = { satisAdedi: detailKalipSatisAdedi, harita: durumBaglami?.harita };
  const detayMakinaKaliplari = makinaKaliplari(detailView, kalipBaglami);
  const detayKalipOzeti = kalipOzetMetni(detayMakinaKaliplari);
  const detayKapat = kalipPenceresi || iadeFormu || iadeSilinecek || iadeOdemeFormu ? KAPANMAZ : onClose; // spec 0171: iade pencereleri de (0126 deseni)
  const kaydaYaz = (donustur) => setCustomers(p => p.map(c => (c.id === detailView.id ? donustur(c) : c)));
  // B-R2: makina durumu seçim anında yazılır, sonra (gerekirse) onay açılır; onay yalnız sayıyı taşır.
  const makinaDurumuDegis = (v) => {
    kaydaYaz(c => durumYaz(c, "makinaDurumu", v));
    const plan = teslimToplamaPlani(detailView, v, kalipBaglami);
    if (plan) setKalipPenceresi({ onay: plan.sayi });
  };
  // B-R2, AC-30, AC-32: kabulde plan o anın kaydıyla yeniden hesaplanır, kalıplar tek setCustomers çağrısında yazılır.
  const teslimKabul = () => {
    kaydaYaz(c => { const plan = teslimToplamaPlani(c, makinaDurumuOf(c), kalipBaglami); return plan ? { ...c, kaliplar: plan.kaliplar } : c; });
    setKalipPenceresi(null);
  };
  const kalipDurumuDegis = (i, v) => kaydaYaz(c => ({ ...c, kaliplar: c.kaliplar.map((k, j) => (j === i ? durumYaz(k, "kalipDurumu", v) : k)) }));

  return (
    <>
      <Modal wide maxWidth={1080} title={detailView.name} onClose={detayKapat} footer={detailLock ? null : (<Btn variant="ghost" onClick={detayKapat}>Kapat</Btn>)}>
        {detailLock ? (
          <LockConflict lockedBy={detailLock.lockedBy} lockedAt={detailLock.lockedAt}
            onForce={forceDetailLock} onCancel={onClose} />
        ) : (
        <div style={{ display: "grid", gridTemplateColumns: hasMultiple ? "220px 1fr" : "1fr", gap: 20, alignItems: "start" }}>
          {hasMultiple && (
            <div>
              <BolumBasligi bosluk={10}>Bu Firmanın Makinaları ({firmMachines.length})</BolumBasligi>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {firmMachines.map(m => {
                  const ok = m.warrantyEnd && m.warrantyEnd >= today();
                  const isCurrent = m.id === detailView.id;
                  return (
                    <div key={m.id}
                      onClick={() => onSwitchMachine(m.id)}
                      style={{ padding: "10px 12px", borderRadius: 10, cursor: "pointer",
                        border: "1px solid", borderColor: isCurrent ? "var(--brand, #e85d1a)" : "var(--n200, #e2e8f0)", background: isCurrent ? "var(--ambBg3, #fff7ed)" : "var(--surface, #ffffff)" }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--n900, #0f172a)" }}>
                        {m.model || "Model yok"} {isCurrent && <span style={{ fontSize: 10, color: "var(--brand, #e85d1a)", fontWeight: 800 }}>· GÖRÜNTÜLENEN</span>}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)", fontFamily: "monospace" }}>{m.serialNo || "Seri no yok"}</div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: ok ? "var(--emerald, #059669)" : "var(--red600, #dc2626)", marginTop: 3 }}>
                        {m.warrantyEnd ? `${fmtTR(m.warrantyEnd)} ${ok ? "✓" : "⚠"}` : "—"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <PaymentSection
              detailView={detailView}
              detailCiro={detailCiro}
              detailToplamOdeme={detailToplamOdeme}
              detailKalanBorcToplam={detailKalanBorcToplam}
              detailKalanBorc={detailKalanBorc}
              detailEkBorcAyniPB={detailEkBorcAyniPB}
              detailEkBorcDigerPB={detailEkBorcDigerPB}
              detailBekleyenCek={detailBekleyenCek}
              detailCekVadesiGecmisVar={detailCekVadesiGecmisVar}
              detailEnYakinCekVade={detailEnYakinCekVade}
              detailBekleyenTaksit={detailBekleyenTaksit}
              detailTaksitGecikmisVar={detailTaksitGecikmisVar}
              detailEnYakinTaksitVade={detailEnYakinTaksitVade}
              detailMainCur={detailMainCur}
              detailBorcFromPrevOwner={detailBorcFromPrevOwner}
              tevkifatBorcMetni={makinaKdv.tevkifatli ? satisTevkifatBorcMetni(detailView, fmtCur(makinaKdv.tevkifat, detailView.currency)) : ""}
              ihracBorcMetni={makinaKdv.ihracKayitli ? ihracKayitliBorcMetni(fmtCur(makinaKdv.ertelenenKdv, detailView.currency)) : ""}
              istisnaBorcMetni={makinaKdv.kdvIstisnali ? ISTISNA_BORC_METNI : ""}
            />


            {/* Görüşme kayıtları: telefon/ziyaret notları; takip tarihi verilenler Dashboard "Aranacaklar"a düşer */}
            {isCustomer && setGorusmeler && (
              <KartBolum varyant="kart" baslikStili="baslik" collapsible style={{ marginBottom: 16 }}
                acik={gorusmelerAcik || !!gorusmeForm} onAcikDegis={() => setGorusmelerAcik(a => !a)}
                title={<>Görüşmeler ({detailGorusmeler.length})
                  {detailGorusmeler.some(g => g.takipTarihi && !g.tamamlandi && g.takipTarihi <= todayStr) && (
                    <> <span style={{ fontSize: 10, fontWeight: 800, background: "var(--redBg2, #fee2e2)", color: "var(--red700, #b91c1c)", borderRadius: 6, padding: "2px 8px" }}>takip bekliyor</span></>
                  )}</>}
                eylemler={canDo("cust_gorusme_add") && !gorusmeForm ? (
                  <SoftBtn onClick={() => { setGorusmelerAcik(true); setGorusmeForm({ tarih: today(), tur: "Gelen Arama", not: "", takipTarihi: "" }); }}>
                    <Icon name="plus" size={12} /> Yeni Görüşme
                  </SoftBtn>
                ) : undefined}>
                {gorusmeForm && (
                  <div style={{ background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, padding: 10, marginBottom: 10 }}>
                    <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                      <Select value={gorusmeForm.tur} onChange={e => setGorusmeForm(p => ({ ...p, tur: e.target.value }))}>
                        {["Gelen Arama", "Giden Arama", "Ziyaret", "E-posta", "Diğer"].map(t => <option key={t} value={t}>{t}</option>)}
                      </Select>
                      {/* Spec 0173 R1, R1/2 (Karar 35): biçim bileşenden, genişlik saran kaptan (spec öncesi ölçülen genişlik). */}
                      <div style={{ width: 139 }}><DateInput aria-label="Görüşme tarihi" value={gorusmeForm.tarih} onChange={e => setGorusmeForm(p => ({ ...p, tarih: e.target.value }))} /></div>
                    </div>
                    <Input value={gorusmeForm.not} onChange={e => setGorusmeForm(p => ({ ...p, not: e.target.value }))} placeholder="Görüşme notu (ne konuşuldu, ne bekleniyor)" />
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>Takip tarihi (opsiyonel):</span>
                      <div style={{ width: 139 }}><DateInput aria-label="Takip tarihi" value={gorusmeForm.takipTarihi} onChange={e => setGorusmeForm(p => ({ ...p, takipTarihi: e.target.value }))} /></div>
                      <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                        <Btn small variant="ghost" onClick={() => setGorusmeForm(null)}>Vazgeç</Btn>
                        <Btn small onClick={saveGorusme}>Kaydet</Btn>
                      </div>
                    </div>
                  </div>
                )}
                {detailGorusmeler.length === 0 && !gorusmeForm && (
                  <BosDurum testId="bos-gorusmeler" baslik="Henüz görüşme kaydı yok." />
                )}
                {detailGorusmeler.map(g => {
                  const takipGecikti = g.takipTarihi && !g.tamamlandi && g.takipTarihi <= todayStr;
                  const odakli = g.id === odakGorusmeId;
                  return (
                    <div key={g.id} ref={odakli ? gorusmeOdakRef : null} data-odak-gorusme={odakli ? "1" : undefined}
                      style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "7px 0", borderBottom: "1px solid var(--n150, #f1f5f9)", fontSize: 13, ...(odakli ? { background: "var(--ambBg3, #fff7ed)", boxShadow: "0 0 0 2px var(--ambBr3, #fed7aa)", borderRadius: 8 } : null) }}>
                      <span style={{ fontSize: 11, color: "var(--n500, #64748b)", whiteSpace: "nowrap", paddingTop: 2 }}>{fmtTR(g.tarih)}</span>
                      <span style={{ fontSize: 10, fontWeight: 700, background: "var(--n150, #f1f5f9)", color: "var(--n600, #475569)", borderRadius: 6, padding: "2px 6px", whiteSpace: "nowrap" }}>{g.tur}</span>
                      <div style={{ flex: 1 }}>
                        <div>{g.not}</div>
                        {g.takipTarihi && (
                          <div style={{ fontSize: 11, marginTop: 2, fontWeight: 600, color: g.tamamlandi ? "var(--grn600, #16a34a)" : takipGecikti ? "var(--red700, #b91c1c)" : "var(--amb800, #92400e)" }}>
                            {g.tamamlandi ? "✓ Takip tamamlandı" : `${takipGecikti ? "⚠ " : ""}Takip: ${fmtTR(g.takipTarihi)}`}
                          </div>
                        )}
                        {g.kullanici && <div style={{ fontSize: 10, color: "var(--n300, #cbd5e1)", marginTop: 2 }}>{g.kullanici}</div>}
                      </div>
                      {g.takipTarihi && canDo("cust_gorusme_add") && (
                        <SoftBtn onClick={() => toggleGorusmeTamam(g)} title={g.tamamlandi ? "Takibi yeniden aç" : "Takibi tamamlandı işaretle"}>
                          <Icon name={g.tamamlandi ? "refresh" : "check"} size={11} />
                        </SoftBtn>
                      )}
                      {canDo("cust_gorusme_del") && (
                        <DangerBtn onClick={() => setConfirmDeleteGorusmeId(g.id)} title="Görüşmeyi sil"><Icon name="trash" size={11} /></DangerBtn>
                      )}
                    </div>
                  );
                })}
              </KartBolum>
            )}

            {/* Dosya arşivi (makina bazlı) — ayrı bileşen (DealerFilesSection deseni). Filtre üstte
                tutulur (çizelge ataş rozetiyle paylaşımlı); makina değişince key ile remount olup sıfırlanır. */}
            {isCustomer && setDosyalar && (
              <CustomerFilesSection
                key={detailView.id}
                detailView={detailView} dosyalar={dosyalar} setDosyalar={setDosyalar} detailDosyalar={detailDosyalar}
                detailServices={detailServices} detailKalipSatislari={detailKalipSatislari} detailYedekParcalar={detailYedekParcalar} detailYedekKargolar={detailYedekKargolar} detailOdemeler={detailOdemeler}
                services={services} partSales={partSales} payments={payments} customers={customers}
                dosyaFiltre={dosyaFiltre} setDosyaFiltre={setDosyaFiltre}
                canDo={canDo} dosyaCevrimdisi={dosyaCevrimdisi} showToast={showToast} serverPermissions={serverPermissions}
              />
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, marginBottom: 16 }}>
              {[
                ["Fatura Durumu", detailView.faturali ? `${detailView.faturali}${detailView.faturali === "Faturasız" ? " (KDV HARİÇ)" : ""}` : ""],
                ["Fabrika Satış Bedeli (KDV'siz)", detailView.fabrikaSatisBedeli ? fmtCur(detailView.fabrikaSatisBedeli, detailView.currency) : ""],
                ["Fatura Bedeli", faturaBedeliOf(detailView) ? fmtCur(faturaBedeliOf(detailView), detailView.currency) : ""],
                // Spec 0079 R18, R27: tahsil edilecek KDV; tevkifatlı satışta toplam ve alıcının beyan edeceği kısım da yazılır.
                // Spec 0114 triyaj 2 (Karar 42): ihraç kayıtlı makinada tahsil edilecek KDV sıfır yazılır, faturadaki ham KDV alt satırda.
                // Spec 0164 R11/2: istisnalı makinada iki rakam da sıfırdır; hücre sıfırı nedeniyle yazar ("veri yok" ile "KDV yok" ayrı).
                ["KDV Miktarı", makinaKdv.bizKdv > 0 || makinaKdv.kdvIstisnali || (makinaKdv.ihracKayitli && makinaKdv.toplamKdv > 0) ? fmtCur(makinaKdv.bizKdv, detailView.currency) : "",
                  makinaKdv.kdvIstisnali ? ISTISNA_KDV_HUCRE_METNI
                  : makinaKdv.tevkifatli ? `Toplam ${fmtCur(makinaKdv.toplamKdv, detailView.currency)} · alıcı beyan eder ${fmtCur(makinaKdv.tevkifat, detailView.currency)}`
                    : makinaKdv.ihracKayitli && makinaKdv.toplamKdv > 0 ? ihracKdvHucreMetni(fmtCur(makinaKdv.toplamKdv, detailView.currency)) : ""],
                ["Komisyon", detailView.komisyon ? fmtCur(detailView.komisyon, detailView.currency) : ""],
                ["Toplam Servis", detailServisNet > 0 ? fmtCur(detailServisNet, detailMainCur) : "", detailServisKdv > 0 ? `KDV: ${fmtCur(detailServisKdv, detailMainCur)}` : ""],
                ["Extra Kalıp", detailExtraKalipNet > 0 ? fmtCur(detailExtraKalipNet, detailMainCur) : "", detailExtraKalipKdv > 0 ? `KDV: ${fmtCur(detailExtraKalipKdv, detailMainCur)}` : ""],
                ["Yedek Parça", detailYedekParcaNet > 0 ? fmtCur(detailYedekParcaNet, detailMainCur) : "", detailYedekParcaKdv > 0 ? `KDV: ${fmtCur(detailYedekParcaKdv, detailMainCur)}` : ""],
                ["Satış Yapan", resolveSatisYapan(detailView.satisYapan, factory)],
                ["Şirket Telefonu", detailView.phone],
                ["E-posta", detailView.email],
                ["Yetkili 1 - Ad Soyad", detailView.yetkili1Ad],
                ["Yetkili 1 - Telefon", detailView.yetkili1Tel],
                ["Adres", detailView.adres],
                ["Şehir / Ülke", [detailView.city, detailView.country].filter(Boolean).join(" / ")],
                ["Model", detailView.model],
                ["Makina Kalıp Çapı", fmtKalipCapi(detailView.kalipCapi)],
                ...partTypeDefs.filter(t => t.makinaSecici).map(t => {
                  const pid = (detailView.tipSecimleri || {})[t.id];
                  return [t.ad, pid ? (parts.find(p => String(p.id) === String(pid))?.ad || "") : ""];
                }),
                ...(Array.isArray(detailView.bantlar) ? detailView.bantlar.map((b, i) => {
                  const olcu = b.en && b.boy ? `${b.en}×${b.boy}` : (b.en || b.boy || "");
                  return [`__bant_${i}`, [b.ad, olcu].filter(Boolean).join(" "), b.miktar > 1 ? `×${b.miktar} adet` : ""];
                }) : []),
                ["Seri Numarası", detailView.serialNo],
                ["Garanti Başlangıç", detailView.installDate ? fmtTR(detailView.installDate) : ""],
                ["Garanti Bitiş", detailView.warrantyEnd ? fmtTR(detailView.warrantyEnd) : ""],
                ["Para Birimi", detailView.currency && detailView.currency !== "TRY" ? ({USD:"Dolar ($)",EUR:"Euro (€)"}[detailView.currency]) : ""],
                ["Açıklama", detailView.aciklama],
              ].filter(([, v]) => v && v !== "—").map(([k, v, sub]) => {
                const isBant = k.startsWith("__bant_");
                const bantIdx = isBant ? parseInt(k.replace("__bant_", ""), 10) : -1;
                return (
                  <div key={k} style={{ background: "var(--n100, #f8fafc)", borderRadius: 10, padding: "10px 14px", position: "relative" }}>
                    <div style={{ fontSize: 10, color: "var(--n400, #94a3b8)", fontWeight: 700, letterSpacing: .5, marginBottom: 3, textTransform: "uppercase" }}>{isBant ? "Bant" : k}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--n900, #0f172a)" }}>{v}</div>
                    {sub && <div style={{ fontSize: 10.5, color: "var(--teal, #0d9488)", fontWeight: 700, marginTop: 3 }}>{sub}</div>}
                    {isBant && canDo("cust_detail_edit") && (
                      <button
                        onClick={() => setCustomers(p => p.map(c => c.id === detailView.id ? { ...c, bantlar: (c.bantlar || []).filter((_, i) => i !== bantIdx) } : c))}
                        title="Eski bant verisini kaldır"
                        style={{ position: "absolute", top: 6, right: 8, border: "none", background: "transparent", color: "var(--n400, #94a3b8)", cursor: "pointer", lineHeight: 1, padding: 2 }}><Icon name="close" size={15} /></button>
                    )}
                  </div>
                );
              })}
            </div>
            {/* Spec 0106 R5, Karar 32: makina durumu kalıp kartının hemen üstünde; pencere kapanmadan yazılır (cust_detail_edit). */}
            {isCustomer && (
              <div data-testid="detay-makina-durumu" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--n700, #334155)" }}>{MAKINA_DURUMU_ETIKETI}</span>
                {canDo("cust_detail_edit")
                  ? <div style={{ minWidth: 200 }}><MakinaDurumuSecici value={detailView.makinaDurumu} onChange={makinaDurumuDegis} /></div>
                  : <span style={{ fontSize: 13, color: "var(--n600, #475569)" }}>{MAKINA_DURUM_ADLARI[makinaDurumuOf(detailView)] || "—"}</span>}
              </div>
            )}
            {/* Spec 0146 A-R1–A-R4: kalıp durumu özeti ve penceresi makina durumunun altında; kart (aşağıda) değişmez (A-R2). */}
            {isCustomer && (
              <KalipDurumuSatiri ozet={detayKalipOzeti} duzenleyebilir={canDo("cust_detail_edit")} onAc={() => setKalipPenceresi("liste")} />
            )}
            {Array.isArray(detailView.kaliplar) && detailView.kaliplar.length > 0 && (
              <KartBolum varyant="kart" baslikStili="baslik" baslikBosluk={10} style={{ marginBottom: 16 }} title={`Kalıplar (${detailView.kaliplar.length})`}>
                {/* Spec 0110 R13, R19: 0106 öncesi sade kart; kalıp durumu detayda gösterilmez (yazma yolu form ve zaman çizelgesi). */}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {detailView.kaliplar.map((k, i) => {
                    const extraSatistan = extraSatistanMi(k, i, detailView.kaliplar.length, detailKalipSatisAdedi);
                    return (
                      <span key={i} title={extraSatistan ? "Extra Kalıp Satışı'ndan" : ""}
                        style={{ fontSize: 12, fontWeight: 700, background: extraSatistan ? "var(--redBg2, #fee2e2)" : "var(--ambBg3, #fff7ed)", color: extraSatistan ? "var(--red800, #991b1b)" : "var(--orTx, #c2410c)", border: `1px solid ${extraSatistan ? "#fca5a5" : "var(--ambBr3, #fed7aa)"}`, borderRadius: 8, padding: "6px 12px" }}>
                        {[k.olcu, k.ad].filter(Boolean).join(" — ")}
                      </span>
                    );
                  })}
                </div>
              </KartBolum>
            )}

            <KartBolum varyant="kart" baslikStili="baslik" baslikBosluk={10} style={{ marginTop: 16, marginBottom: 16 }} title="İşlemler">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {canDo("cust_payment_add") && <Btn small variant="ghost" onClick={openAddPayment}><Icon name="plus" size={12} /> Ödeme Ekle</Btn>}
                  {canDo("cust_service_add") && <Btn small variant="ghost" onClick={openAddService}><Icon name="plus" size={12} /> Yeni Servis Talebi</Btn>}
                  {canDo("cust_kalip_add") && <Btn small variant="ghost" onClick={openAddPartSale}><Icon name="parts" size={12} /> Extra Kalıp Satışı</Btn>}
                  {canDo("cust_yedek_parca_add") && setYedekParcaSatislar && <Btn small variant="ghost" onClick={openAddYedekParca}><Icon name="parts" size={12} /> Yedek Parça Satışı</Btn>}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {canDo("cust_detail_new_owner") && (
                    <Btn small variant="ghost" onClick={() => setNewOwnerForm({ _machineId: detailView.id, name: "", satanFirma: detailView.name, adres: "", city: "", country: "Türkiye", saleDate: today(), aciklama: "" })}>
                      <Icon name="customers" size={12} /> Yeni Sahip
                    </Btn>
                  )}
                  {isCustomer && canDo("cust_detail_add_machine") && (
                    <Btn small variant="ghost" onClick={() => onOpenAddForFirm(detailView)}>
                      <Icon name="plus" size={12} /> Bu Firmaya Makina Ekle
                    </Btn>
                  )}
                  {canDo("cust_detail_print") && <Btn small variant="ghost" onClick={openSandikEtiket}><Icon name="print" size={12} /> Sandık Etiketi</Btn>}
                  {canDo("cust_detail_edit") && <Btn small onClick={() => onOpenEdit(detailView)} title="Düzenle" aria-label="Makina kaydını düzenle"><Icon name="edit" size={12} /></Btn>}
                </div>
              </div>
            </KartBolum>

            <OwnershipSection
              detailView={detailView}
              factory={factory}
              canDo={canDo}
              onEditPrevOwner={openEditPrevOwner}
              onRequestUndoOwner={setConfirmUndoOwnerId}
            />

            <MachineTimeline
              detailView={detailView}
              odakServisId={odakServisId}
              odakKalipId={odakKalipId}
              odakTaksitId={odakTaksitId}
              odakOdemeId={odakOdemeId}
              odakNonce={odakNonce}
              detailTimelineEvents={detailTimelineEvents}
              factoryName={factoryName}
              kdvRates={kdvRates}
              calismaSaatleri={appSettings?.calismaSaatleri}
              canDo={canDo}
              onEditService={openEditService}
              onPrintOrPick={openPrintOrPick}
              onDeleteService={setConfirmDeleteServiceId}
              onEditPartSale={openEditPartSale}
              onDeletePartSale={setConfirmDeletePartSaleId}
              onPrintKalipEtiket={(psList) => kalipEtiketYazdir(psList, { customers, factory })}
              onPrintTamirEtiket={(sv) => tamirEtiketYazdir(sv, { customers, factory })}
              onEditYedekParca={setYedekParcaSatislar ? openEditYedekParca : null}
              onDeleteYedekParca={setYedekParcaSatislar ? setConfirmDeleteYedekParca : null}
              onToggleYedekParcaOdendi={setYedekParcaSatislar ? toggleYedekParcaOdendi : null}
              onToggleYedekParcaCekTahsil={setYedekParcaSatislar ? toggleYedekParcaCekTahsil : null}
              onTogglePartSaleCekTahsil={setPartSales ? togglePartSaleCekTahsil : null}
              onGoYedekParca={onGoYedekParca}
              onPrintYedekParcaEtiket={(grup) => yedekParcaEtiketYazdir(grup, { parts, dealers, customers, factory })}
              onPrintTahsisEtiket={(satisId) => { const grup = satisPartisi(yedekParcaSatislar, satisId); if (grup.length) yedekParcaEtiketYazdir(grup, { parts, dealers, customers, factory }); }}
              onEditPayment={openEditPayment}
              onToggleCekTahsil={toggleCekTahsil}
              onDeletePayment={setConfirmDeletePaymentId}
              onToggleServisOdendi={toggleServisOdendi}
              onTogglePartSaleOdendi={togglePartSaleOdendi}
              durumBaglami={durumBaglami} tamirHarita={tamirHarita}
              onPartSaleKalipDurumu={(ps, v) => { if (kalipGrupKilitli(ps.id)) return; setPartSales(p => p.map(x => (x.id === ps.id ? durumYaz(x, "kalipDurumu", v) : x))); }}
              onTahsilTaksit={tahsilTaksit}
              dosyaAdet={setDosyalar ? dosyaAdet : null}
              onDosyaBadge={setDosyalar ? openDosyalarFiltreli : null}
              onIade={iadeEdilebilir ? () => setIadeFormu(true) : null}
              iadeOlayi={(ev) => (
                <IadeOlayi iade={ev.iade} musteri={detailView} kdvRates={kdvRates} hesaplar={iadeKasa?.hesaplar || []} iadeHareketleri={iadeHareketleri}
                  canIade={canDo("cust_iade") && !!setIadeler} kasaYetkisi={!!iadeKasa}
                  onSil={() => iadeSilAc(ev.iade)} onGeriOdemeEkle={() => setIadeOdemeFormu({ iade: ev.iade })}
                  onGeriOdemeDuzenle={(m) => setIadeOdemeFormu({ iade: ev.iade, hareket: m })} onGeriOdemeSil={iadeOdemeSil} />
              )}
            />
          </div>
        </div>
        )}

      </Modal>

      {/* Spec 0171: iade formu, silme onayı ve geri ödeme formu detay Modal'ından sonra (üstte). */}
      {iadeFormu && detailView && (
        <IadeFormu musteri={detailView} iadeler={iadeler} stock={stock} kdvRates={kdvRates} payments={payments} bugun={yerelBugun()}
          gununKurlari={gununKurlari} kurAlinamadi={kurAlinamadi} kasa={iadeKasa ? { hesaplar: iadeKasa.hesaplar, hareketler: iadeHareketleri } : null}
          onKaydet={iadeKaydet} onClose={() => setIadeFormu(false)} />
      )}
      {iadeSilinecek && <IadeSilPenceresi geriOdemeSayisi={iadeOdemeleri(iadeHareketleri, iadeSilinecek.id).length} onOnayla={iadeSilOnayla} onClose={() => setIadeSilinecek(null)} />}
      {iadeOdemeFormu && iadeKasa && (
        <IadeOdemeFormu iade={iadeOdemeFormu.iade} hareket={iadeOdemeFormu.hareket || null} hesaplar={iadeKasa.hesaplar} payments={payments}
          hareketler={iadeHareketleri} bugun={yerelBugun()} onKaydet={iadeOdemeKaydet} onClose={() => setIadeOdemeFormu(null)} />
      )}
      {/* Spec 0146 T9: detay Modal'ından sonra kardeş, yani üstte; Escape yalnız bunu kapatır (A-R10). */}
      {kalipPenceresi === "liste" && (
        <KalipDurumlariPenceresi liste={detayMakinaKaliplari} extraSayisi={detailKalipSatisAdedi}
          onDegis={kalipDurumuDegis} onClose={() => setKalipPenceresi(null)} />
      )}
      {kalipPenceresi?.onay != null && (
        <TeslimOnayi sayi={kalipPenceresi.onay} onKabul={teslimKabul} onRet={() => setKalipPenceresi(null)} />
      )}

      {newOwnerForm && (
        <Modal wide title="Yeni Sahip Ekle (2. El Devir)" onClose={() => setNewOwnerForm(null)}>
          <div style={{ marginBottom: 16 }}>
            <UyariSeridi aile="bilgi" testId="yeni-sahip-bilgi">
              Mevcut sahip <b>sahiplik geçmişine</b> taşınacak, makina kaydı yeni sahibin bilgileriyle güncellenecek.
              Servis geçmişi, makina bilgileri ve <b>orijinal satış bedeli</b> korunur.
            </UyariSeridi>
          </div>
          {(detailKalanBorcToplam > 0 || detailEkBorcDigerPB.length > 0) && (
            <div style={{ marginBottom: 16 }}>
              <UyariSeridi aile="hata" testId="yeni-sahip-borc">
                Bu makinenin devredilmeden önce{detailKalanBorcToplam > 0 && <> <b>{fmtCur(detailKalanBorcToplam, detailView.currency)}</b></>} ödenmemiş bakiyesi var.
                {detailEkBorcDigerPB.length > 0 && <> Ayrıca farklı para biriminden: {detailEkBorcDigerPB.map(([cur, tutar]) => fmtCur(tutar, cur)).join(" + ")}.</>}
                {" "}Devam edersen bu borç yeni sahibin kaydına geçecek.
              </UyariSeridi>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Yeni Sahip (Satın Alan)">
            <Input value={newOwnerForm.name || ""} onChange={e => setNewOwnerForm(p => ({ ...p, name: e.target.value }))} placeholder="Firma / kişi adı" />
            <HataMetni>{!newOwnerForm.name?.trim() ? "Yeni sahip adı girilmedi" : ""}</HataMetni>
          </Field>
          <Field label="Satan Firma">
            <PickOrType
              value={newOwnerForm.satanFirma}
              onChange={v => setNewOwnerForm(p => ({ ...p, satanFirma: v }))}
              placeholder="Satıcı adı"
              options={[
                { value: detailView?.name, label: `${detailView?.name} (Mevcut Sahip)` },
                { value: factory?.name || "Altuntaş Makina", label: `${factory?.name || "Altuntaş Makina"} (Fabrika)` },
                ...(dealers || []).filter(d => d.bayiMi !== false).map(d => ({ value: d.name, label: d.name })),
              ]}
            />
          </Field>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <Field label="Telefon">
              <Input value={newOwnerForm.phone || ""} onChange={e => setNewOwnerForm(p => ({ ...p, phone: e.target.value }))} placeholder="Telefon" />
              <HataMetni>{newOwnerForm.phone && !PHONE_RE.test(newOwnerForm.phone) ? "Geçersiz telefon formatı" : ""}</HataMetni>
            </Field>
            <Field label="Devir Tarihi"><Input type="date" value={newOwnerForm.saleDate || ""} onChange={e => setNewOwnerForm(p => ({ ...p, saleDate: e.target.value }))} /></Field>
            <Field label="E-posta">
              <Input value={newOwnerForm.email || ""} onChange={e => setNewOwnerForm(p => ({ ...p, email: e.target.value }))} placeholder="ornek@firma.com" />
              <HataMetni>{newOwnerForm.email && !EMAIL_RE.test(newOwnerForm.email) ? "Geçersiz e-posta formatı" : ""}</HataMetni>
            </Field>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12 }}>
            <Field label="Yetkili 1 - Ad Soyad"><Input value={newOwnerForm.yetkili1Ad || ""} onChange={e => setNewOwnerForm(p => ({ ...p, yetkili1Ad: e.target.value }))} placeholder="Ad Soyad" /></Field>
            <Field label="Yetkili 1 - Telefon">
              <Input value={newOwnerForm.yetkili1Tel || ""} onChange={e => setNewOwnerForm(p => ({ ...p, yetkili1Tel: e.target.value }))} placeholder="0xxx xxx xx xx" />
              <HataMetni>{newOwnerForm.yetkili1Tel && !PHONE_RE.test(newOwnerForm.yetkili1Tel) ? "Geçersiz telefon formatı" : ""}</HataMetni>
            </Field>
            <Field label="Yetkili 2 - Ad Soyad"><Input value={newOwnerForm.yetkili2Ad || ""} onChange={e => setNewOwnerForm(p => ({ ...p, yetkili2Ad: e.target.value }))} placeholder="Ad Soyad" /></Field>
            <Field label="Yetkili 2 - Telefon">
              <Input value={newOwnerForm.yetkili2Tel || ""} onChange={e => setNewOwnerForm(p => ({ ...p, yetkili2Tel: e.target.value }))} placeholder="0xxx xxx xx xx" />
              <HataMetni>{newOwnerForm.yetkili2Tel && !PHONE_RE.test(newOwnerForm.yetkili2Tel) ? "Geçersiz telefon formatı" : ""}</HataMetni>
            </Field>
          </div>
          <Field label="Adres Satırı"><Input value={newOwnerForm.adres || ""} onChange={e => setNewOwnerForm(p => ({ ...p, adres: e.target.value }))} /></Field>
          <CountryCityFields country={newOwnerForm.country} city={newOwnerForm.city}
            onCountry={v => setNewOwnerForm(p => ({ ...p, country: v }))}
            onCity={v => setNewOwnerForm(p => ({ ...p, city: v }))}
            geoData={geoData} loadingGeo={loadingGeo} />
          <Field label="Açıklama / Not">
            <textarea value={newOwnerForm.aciklama || ""} onChange={e => setNewOwnerForm(p => ({ ...p, aciklama: e.target.value }))}
              placeholder="Devir ile ilgili not (isteğe bağlı)..."
              className="input" style={{ resize: "vertical", minHeight: 50 }} />
          </Field>
      <div className="form-footer-bar" style={{ marginTop: 12 }}>
            <Btn variant="ghost" onClick={() => setNewOwnerForm(null)}>İptal</Btn>
            <Btn onClick={saveNewOwner}><Icon name="check" size={14} /> Devri Tamamla</Btn>
      </div>
        </Modal>
      )}

      {editPrevOwnerForm && (
        <Modal title="Sahiplik Geçmişi Kaydını Düzelt" onClose={() => setEditPrevOwnerForm(null)}>
          <Field label="Sahip Adı">
            <Input value={editPrevOwnerForm.name || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, name: e.target.value }))} placeholder="Firma / kişi adı" />
          </Field>
          <Field label="Satan Firma">
            <PickOrType
              value={editPrevOwnerForm.satisYapan}
              onChange={v => setEditPrevOwnerForm(p => ({ ...p, satisYapan: v }))}
              placeholder="Satıcı adı"
              options={[
                { value: factory?.name || "Altuntaş Makina", label: `${factory?.name || "Altuntaş Makina"} (Fabrika)` },
                ...(dealers || []).filter(d => d.bayiMi !== false).map(d => ({ value: d.name, label: d.name })),
              ]}
            />
          </Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Telefon">
              <Input value={editPrevOwnerForm.phone || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, phone: e.target.value }))} placeholder="Telefon" />
              <HataMetni>{editPrevOwnerForm.phone && !PHONE_RE.test(editPrevOwnerForm.phone) ? "Geçersiz telefon formatı" : ""}</HataMetni>
            </Field>
            <Field label="Devir Tarihi"><Input type="date" value={editPrevOwnerForm.soldDate || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, soldDate: e.target.value }))} /></Field>
          </div>
          <Field label="E-posta">
            <Input value={editPrevOwnerForm.email || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, email: e.target.value }))} placeholder="ornek@firma.com" />
            <HataMetni>{editPrevOwnerForm.email && !EMAIL_RE.test(editPrevOwnerForm.email) ? "Geçersiz e-posta formatı" : ""}</HataMetni>
          </Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Yetkili 1 - Ad Soyad"><Input value={editPrevOwnerForm.yetkili1Ad || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, yetkili1Ad: e.target.value }))} placeholder="Ad Soyad" /></Field>
            <Field label="Yetkili 1 - Telefon">
              <Input value={editPrevOwnerForm.yetkili1Tel || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, yetkili1Tel: e.target.value }))} placeholder="0xxx xxx xx xx" />
              <HataMetni>{editPrevOwnerForm.yetkili1Tel && !PHONE_RE.test(editPrevOwnerForm.yetkili1Tel) ? "Geçersiz telefon formatı" : ""}</HataMetni>
            </Field>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Yetkili 2 - Ad Soyad"><Input value={editPrevOwnerForm.yetkili2Ad || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, yetkili2Ad: e.target.value }))} placeholder="Ad Soyad" /></Field>
            <Field label="Yetkili 2 - Telefon">
              <Input value={editPrevOwnerForm.yetkili2Tel || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, yetkili2Tel: e.target.value }))} placeholder="0xxx xxx xx xx" />
              <HataMetni>{editPrevOwnerForm.yetkili2Tel && !PHONE_RE.test(editPrevOwnerForm.yetkili2Tel) ? "Geçersiz telefon formatı" : ""}</HataMetni>
            </Field>
          </div>
          <Field label="Adres Satırı"><Input value={editPrevOwnerForm.adres || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, adres: e.target.value }))} /></Field>
          <CountryCityFields country={editPrevOwnerForm.country} city={editPrevOwnerForm.city}
            onCountry={v => setEditPrevOwnerForm(p => ({ ...p, country: v }))}
            onCity={v => setEditPrevOwnerForm(p => ({ ...p, city: v }))}
            geoData={geoData} loadingGeo={loadingGeo} />
          <Field label="Açıklama / Not">
            <textarea value={editPrevOwnerForm.aciklama || ""} onChange={e => setEditPrevOwnerForm(p => ({ ...p, aciklama: e.target.value }))}
              placeholder="Bu sahiplik dönemiyle ilgili not (isteğe bağlı)..."
              className="input" style={{ resize: "vertical", minHeight: 50 }} />
          </Field>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 20 }}>
            <Btn variant="ghost" onClick={() => setEditPrevOwnerForm(null)}>İptal</Btn>
            <Btn onClick={saveEditPrevOwner}><Icon name="check" size={14} /> Kaydet</Btn>
          </div>
        </Modal>
      )}

      {confirmUndoOwnerId && (
        <ConfirmDialog
          message="Son devir geri alınacak: mevcut sahip, devirden önceki sahibin bilgileriyle değiştirilecek ve bu sahiplik geçmişi kaydı silinecek."
          onConfirm={() => undoLastOwnerTransfer(confirmUndoOwnerId)}
          onCancel={() => setConfirmUndoOwnerId(null)}
        />
      )}

      {printLangModal && (
        <DilSecPenceresi onClose={() => setPrintLangModal(null)} onSec={(l) => {
          const { type, sv } = printLangModal;
          setPrintLangModal(null);
          if (type === "makina") printMachineReport(l);
          else if (type === "servis") printServiceForm(sv, l);
          else if (type === "mail_makina") openMailMachineReport(l);
          else if (type === "mail_servis") openMailServiceForm(sv, l);
        }} />
      )}

      {mailDraft && (
        <MailComposeModal draft={mailDraft} setDraft={setMailDraft} sendState={mailSendState} onSend={sendMailDraft}
          ekAlani={
            <div style={{ fontSize: 11.5, color: "var(--n400, #94a3b8)", marginBottom: 4, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {mailDraft.pdfFileName} otomatik ek olarak gönderilecek.
              <button onClick={previewMailAttachment} type="button"
                style={{ fontSize: 11, fontWeight: 700, color: "var(--blu700, #1d4ed8)", background: "var(--bluBg, #eff6ff)", border: "1px solid var(--bluBr, #bfdbfe)", borderRadius: 6, padding: "2px 9px", cursor: "pointer" }}>
                Eki Önizle
              </button>
            </div>
          } />
      )}

      {paymentForm && (
        <Modal title={paymentForm.id ? "Ödemeyi Düzenle" : "Kapora/Ödeme Ekle"} onClose={() => setPaymentForm(null)}>
          <Field label="Tarih">
            <Input type="date" value={paymentForm.tarih || ""} onChange={e => setPaymentForm(p => ({ ...p, tarih: e.target.value }))} />
          </Field>
          {paymentForm.id ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: paymentForm.yontem === "Çek" ? "1fr 1fr 1fr" : "1fr 1fr", gap: 12 }}>
                <Field label="Yöntem">
                  <Select value={paymentForm.yontem || "Nakit"} disabled={!!odemeCeki(paymentForm.id)} onChange={e => setPaymentForm(p => ({ ...p, yontem: e.target.value }))}>
                    {ODEME_YONTEMLERI.map(y => <option key={y}>{y}</option>)}
                  </Select>
                </Field>
                <Field label="Tutar">
                  <MoneyInput value={paymentForm.tutar} sym={CUR_SYM[paymentForm.currency || "TRY"]} onChange={v => setPaymentForm(p => ({ ...p, tutar: v }))} />
                  <HataMetni>{parseMoney(paymentForm.tutar) <= 0 ? "Tutar girilmedi" : ""}</HataMetni>
                </Field>
                {paymentForm.yontem === "Çek" && (
                  <Field label="Vade Tarihi">
                    <Input type="date" value={paymentForm.vadeTarihi || ""} onChange={e => setPaymentForm(p => ({ ...p, vadeTarihi: e.target.value }))} />
                  </Field>
                )}
              </div>
              {paymentForm.yontem === "Çek" && (
                <div data-testid="cek-bilgisi" style={{ marginBottom: 12 }}>
                  <BolumBasligi bosluk={8}>{odemeCeki(paymentForm.id) ? "Çek bilgisi" : "Çek bilgisi ekle (isteğe bağlı)"}</BolumBasligi>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 130px", gap: 8 }}>
                    {[["no", "Çek numarası"], ["banka", "Banka"], ["kesideci", "Keşideci"]].map(([k, ad]) => (
                      <input key={k} aria-label={ad} placeholder={ad} value={paymentForm.cek?.[k] || ""} className="input"
                        onChange={e => setPaymentForm(p => ({ ...p, cek: { ...(p.cek || {}), [k]: e.target.value } }))} />
                    ))}
                    <select aria-label="Çek türü" className="select" value={paymentForm.cek?.tur || "hamiline"} onChange={e => setPaymentForm(p => ({ ...p, cek: { ...(p.cek || {}), tur: e.target.value } }))}>
                      {CEK_TURLERI.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                  {!odemeCeki(paymentForm.id) && <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 4 }}>Numara ve banka girilirse bu tahsilat çek portföyüne bağlanır.</div>}
                </div>
              )}
              {paymentForm.yontem === "Çek" && odemeCeki(paymentForm.id) && (
                // C10, AC-25: durumun tek kaynağı çek kaydıdır.
                <div data-testid="cek-durum-salt-okunur" style={{ background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, padding: "10px 12px", marginBottom: 14, fontSize: 13 }}>
                  <b>Çek durumu: {CEK_DURUM_AD[odemeCeki(paymentForm.id).durum]}</b>
                  <div style={{ fontSize: 12, color: "var(--n600, #475569)", marginTop: 2 }}>Çek portföyünden yönetilir (Kasa › Çek Portföyü).</div>
                </div>
              )}
              {paymentForm.yontem === "Çek" && !odemeCeki(paymentForm.id) && (
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", background: paymentForm.tahsilEdildi ? "var(--grnBg, #f0fdf4)" : "var(--ambBg, #fffbeb)", border: `1px solid ${paymentForm.tahsilEdildi ? "var(--grnBr, #bbf7d0)" : "var(--ambBr, #fde68a)"}`, borderRadius: 8, padding: "10px 12px", marginBottom: 14 }}>
                  <input type="checkbox" checked={!!paymentForm.tahsilEdildi} onChange={e => setPaymentForm(p => ({ ...p, tahsilEdildi: e.target.checked }))} style={{ width: 16, height: 16, cursor: "pointer", accentColor: "var(--grn600, #16a34a)" }} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: paymentForm.tahsilEdildi ? "var(--grn700, #15803d)" : "var(--amb800, #92400e)" }}>
                    {paymentForm.tahsilEdildi ? "Çek tahsil edildi" : "Çek henüz tahsil edilmedi (Kalan Borç'tan düşülmez)"}
                  </span>
                </label>
              )}
            </>
          ) : (
            <Field label="Ödeme Satırları">
              <PaymentRowsEditor cekler={cekler} rows={paymentForm.satirlar} onChange={rows => setPaymentForm(p => ({ ...p, satirlar: rows }))} sym={CUR_SYM[paymentForm.currency || "TRY"]}
                krediKartiKomisyonlari={appSettings?.krediKartiKomisyonlari} currency={paymentForm.currency || "TRY"} kdvOrani={calcKDV(detailView?.faturali, 100, paymentForm.tarih || today(), kdvRates)} tahsilKdvOrani={tahsilKdvOrani(detailView?.faturali, paymentForm.tarih || today(), kdvRates, detailView)} tarih={paymentForm.tarih || today()}
                satirEki={(r, i) => <>
                  {tahsilatHesapYetki && <OdemeSatiriHesap satir={r} i={i} currency={paymentForm.currency || "TRY"} hesaplar={kasaHesaplari} varsayilan={tahsilatHesapVarsayilan}
                    onChange={(idx, v) => setPaymentForm(p => ({ ...p, satirlar: (p.satirlar || []).map((x, j) => j === idx ? { ...x, hesapId: v } : x) }))} />}
                  {/* Spec 0169 R1, R1/2: kur satır başına, işlevsel güncelleyiciyle (0063) */}
                  <OdemeSatiriKur satir={r} i={i} currency={paymentForm.currency || "TRY"} gununKurlari={gununKurlari} kurAlinamadi={kurAlinamadi} tarih={paymentForm.tarih || today()}
                    onChange={(idx, yama) => setPaymentForm(p => ({ ...p, satirlar: (p.satirlar || []).map((x, j) => j === idx ? { ...x, ...yama } : x) }))} />
                </>} />
            </Field>
          )}
          <HataMetni>{paymentHata}</HataMetni>
          {paymentForm.id && (
            // Spec 0169 R4, Karar 33–34: düzenleme kayıtlı kuru gösterir, kendiliğinden doldurmaz; çekte tahsil günü okunur.
            <TahsilatKurAlani value={paymentForm.kur} onChange={v => setPaymentForm(p => ({ ...p, kur: v }))} currency={paymentForm.currency}
              gununKurlari={gununKurlari} kurAlinamadi={kurAlinamadi} yontem={paymentForm.yontem || "Nakit"} tarih={paymentForm.tarih}
              cekGelirTarihi={payments.find(x => x.id === paymentForm.id)?._cek?.gelirTarihi || null} />
          )}
          {tahsilatHesapYetki && paymentForm.id && (
            // Spec 0063 R13, Q5: düzenleme kipi tek kayıttır, hesap form düzeyinde ve paylaşılan alandan (R11); tutar sıfırken de sorulur.
            <TahsilatHesapAlani durum={{ ...makinaTahsilatDurumu(paymentForm.tutar, paymentForm.currency), sor: true }} hesaplar={kasaHesaplari}
              value={paymentForm.hesapId ?? null} onChange={v => setPaymentForm(p => ({ ...p, hesapId: v }))} />
          )}
          <Field label="Not (isteğe bağlı)">
            <Input value={paymentForm.not || ""} onChange={e => setPaymentForm(p => ({ ...p, not: e.target.value }))} placeholder="Örn. banka havalesi..." />
          </Field>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 20 }}>
            <Btn variant="ghost" onClick={() => setPaymentForm(null)}>İptal</Btn>
            <Btn onClick={savePayment}><Icon name="check" size={14} /> Kaydet</Btn>
          </div>
        </Modal>
      )}

      {confirmDeletePaymentId && (
        <ConfirmDialog
          message="Bu Kapora/Ödeme kaydı Çöp Kutusu'na taşınacak ve Kalan Borç yeniden hesaplanacak. Ayarlar'dan 30 gün içinde geri alabilirsiniz."
          onConfirm={() => { deletePayment(confirmDeletePaymentId); setConfirmDeletePaymentId(null); }}
          onCancel={() => setConfirmDeletePaymentId(null)}
        />
      )}

      {confirmDeleteServiceId && (
        <ConfirmDialog
          message="Bu servis kaydı Çöp Kutusu'na taşınacak. Ayarlar'dan 30 gün içinde geri alabilirsiniz."
          onConfirm={() => { deleteService(confirmDeleteServiceId); setConfirmDeleteServiceId(null); }}
          onCancel={() => setConfirmDeleteServiceId(null)}
        />
      )}

      {confirmDeletePartSaleId && (
        <ConfirmDialog
          message="Bu Extra Kalıp kaydı Çöp Kutusu'na taşınacak. Ayarlar'dan 30 gün içinde geri alabilirsiniz."
          onConfirm={() => { deletePartSale(confirmDeletePartSaleId); setConfirmDeletePartSaleId(null); }}
          onCancel={() => setConfirmDeletePartSaleId(null)}
        />
      )}

      {confirmDeleteGorusmeId != null && (
        <ConfirmDialog
          message="Bu görüşme kaydı Çöp Kutusu'na taşınacak. Ayarlar'dan 30 gün içinde geri alabilirsiniz."
          onConfirm={() => { deleteGorusme(confirmDeleteGorusmeId); setConfirmDeleteGorusmeId(null); }}
          onCancel={() => setConfirmDeleteGorusmeId(null)}
        />
      )}

      {confirmDeleteYedekParca && (
        <ConfirmDialog
          title="Yedek parça satışını sil"
          message={`Bu yedek parça (kargo) satışı Çöp Kutusu'na taşınacak ve düşülen ${confirmDeleteYedekParca.miktar} adet stoğa geri eklenecek. Makina tahsisleri de kaldırılır.`}
          onConfirm={() => deleteYedekParca(confirmDeleteYedekParca)}
          onCancel={() => setConfirmDeleteYedekParca(null)}
        />
      )}


      {svModal && (
        <ServiceForm fiyatBaglami={fiyatBaglami}
          title={svModal === "add" ? "Yeni Servis Talebi" : "Servis Talebini Düzenle"}
          form={svForm} setForm={setSvForm} customers={customers} parts={parts} dealers={dealers} factory={factory} kdvRates={kdvRates}
          krediKartiKomisyonlari={appSettings?.krediKartiKomisyonlari}
          geoData={geoData} loadingGeo={loadingGeo} calisanlar={calisanlar} partTypeDefs={partTypeDefs}
          kasaHesaplari={tahsilatHesapYetki ? kasaHesaplari : null} hesapVarsayilan={tahsilatHesapVarsayilan}
          onSave={saveService} onCancel={() => { svDraft.clearDraft(); setSvModal(null); }}
          dosyalar={dosyalar} dosyaEkleyebilir={!!setDosyalar && canDo("cust_dosya_add")} dosyaCevrimdisi={dosyaCevrimdisi} showToast={showToast}
          draftBar={<DraftRestoreBar draft={svDraft.draft} onRestore={svDraft.restoreDraft} onDiscard={svDraft.discardDraft} />}
        />
      )}

      {pkForm && ((pkLock && pkForm.id) ? (
        <Modal title="Kaydı Düzenle" onClose={() => setPkForm(null)}>
          <LockConflict lockedBy={pkLock.lockedBy} lockedAt={pkLock.lockedAt} onForce={forcePkLock} onCancel={() => setPkForm(null)} />
        </Modal>
      ) : (
        <PartSaleForm
          title={pkForm.id ? "Kaydı Düzenle" : "Extra Kalıp Satışı / Çıkışı"}
          form={pkForm} setForm={setPkForm} customers={customers} kalipDefs={kalipDefs} kdvRates={kdvRates}
          krediKartiKomisyonlari={appSettings?.krediKartiKomisyonlari}
          dealers={dealers} calisanlar={calisanlar} factory={factory} geoData={geoData} loadingGeo={loadingGeo}
          kasaHesaplari={tahsilatHesapYetki ? kasaHesaplari : null} hesapVarsayilan={tahsilatHesapVarsayilan}
          onSave={savePartSale} onCancel={() => { pkDraft.clearDraft(); setPkForm(null); }}
          draftBar={<DraftRestoreBar draft={pkDraft.draft} onRestore={pkDraft.restoreDraft} onDiscard={pkDraft.discardDraft} />}
        />
      ))}

      {ypForm && ((ypLock && (ypForm.id || ypForm._kilitId)) ? (
        <Modal title="Yedek Parça Satışını Düzenle" onClose={() => setYpForm(null)}>
          <LockConflict lockedBy={ypLock.lockedBy} lockedAt={ypLock.lockedAt} onForce={forceYpLock} onCancel={() => setYpForm(null)} />
        </Modal>
      ) : (
        <YedekParcaSatisForm fiyatBaglami={fiyatBaglami} title={(ypForm.id || ypForm.batchEdit) ? "Yedek Parça Satışını Düzenle" : "Yedek Parça Satışı"} form={ypForm} setForm={setYpForm}
          dealers={dealers} customers={customers} parts={parts} partStock={partStock} calisanlar={calisanlar} kdvRates={kdvRates}
          krediKartiKomisyonlari={appSettings?.krediKartiKomisyonlari}
          geoData={geoData} loadingGeo={loadingGeo}
          kasaHesaplari={tahsilatHesapYetki ? kasaHesaplari : null} hesapVarsayilan={tahsilatHesapVarsayilan}
          onSave={saveYedekParca} onCancel={() => setYpForm(null)} />
      ))}

      {tahsilatPencere && (
        <TahsilatHesapPenceresi currency={tahsilatPencere.currency} tutar={tahsilatPencere.tutar} hesaplar={kasaHesaplari} varsayilan={tahsilatPencere.varsayilan}
          gunNedeni={tahsilatPencere.gunNedeni}
          onVazgec={() => setTahsilatPencere(null)}
          onKaydet={(h, gun) => { const u = tahsilatPencere.uygula; setTahsilatPencere(null); u(h, gun); }} />
      )}

      {sandikModal && (
        <Modal title="Sandık Etiketi" wide onClose={() => setSandikModal(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--n600, #475569)", textTransform: "uppercase", letterSpacing: .5, marginBottom: 10 }}>Gönderen</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 2fr", gap: 8 }}>
                <Field label="Şirket Adı"><Input value={sandikModal.gonderen.ad} onChange={e => setSandikModal(p => ({ ...p, gonderen: { ...p.gonderen, ad: e.target.value } }))} /></Field>
                <Field label="Telefon"><Input value={sandikModal.gonderen.tel} onChange={e => setSandikModal(p => ({ ...p, gonderen: { ...p.gonderen, tel: e.target.value } }))} /></Field>
                <Field label="Adres"><Input value={sandikModal.gonderen.adres} onChange={e => setSandikModal(p => ({ ...p, gonderen: { ...p.gonderen, adres: e.target.value } }))} /></Field>
              </div>
            </div>
            <div style={{ borderTop: "1px solid var(--n200, #e2e8f0)", paddingTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--n600, #475569)", textTransform: "uppercase", letterSpacing: .5, marginBottom: 10 }}>Alıcı</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <Field label="Firma Adı"><Input value={sandikModal.alici.firmaAdi} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, firmaAdi: e.target.value } }))} /></Field>
                <Field label="Adres"><Input value={sandikModal.alici.adres} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, adres: e.target.value } }))} /></Field>
                <Field label="Telefon"><Input value={sandikModal.alici.tel} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, tel: e.target.value } }))} /></Field>
                <Field label="Ülke"><Input value={sandikModal.alici.country} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, country: e.target.value } }))} /></Field>
                <Field label="Şehir"><Input value={sandikModal.alici.city} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, city: e.target.value } }))} /></Field>
                <div />
                <Field label="Yetkili 1 - Ad Soyad"><Input value={sandikModal.alici.yetkili1Ad} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, yetkili1Ad: e.target.value } }))} /></Field>
                <Field label="Yetkili 1 - Telefon"><Input value={sandikModal.alici.yetkili1Tel} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, yetkili1Tel: e.target.value } }))} /></Field>
                <div />
                <Field label="Yetkili 2 - Ad Soyad"><Input value={sandikModal.alici.yetkili2Ad} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, yetkili2Ad: e.target.value } }))} /></Field>
                <Field label="Yetkili 2 - Telefon"><Input value={sandikModal.alici.yetkili2Tel} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, yetkili2Tel: e.target.value } }))} /></Field>
              </div>
            </div>
            <div style={{ borderTop: "1px solid var(--n200, #e2e8f0)", paddingTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--n600, #475569)", textTransform: "uppercase", letterSpacing: .5, marginBottom: 10 }}>Makina</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <Field label="Model"><Input value={sandikModal.alici.model} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, model: e.target.value } }))} /></Field>
                <Field label="Seri No"><Input value={sandikModal.alici.serialNo} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, serialNo: e.target.value } }))} /></Field>
                <Field label="Brüt Ağırlık (kg)"><Input value={sandikModal.alici.brutKg} onChange={e => setSandikModal(p => ({ ...p, alici: { ...p.alici, brutKg: e.target.value } }))} /></Field>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <Btn variant="ghost" onClick={() => setSandikModal(null)}>İptal</Btn>
              <Btn onClick={printSandikEtiket}><Icon name="print" size={14} /> Yazdır</Btn>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};
