import { useState, useEffect, useMemo } from "react";
import { ALTUNMAK_MODELS, DEFAULT_KDV_RATES } from "../lib/constants";
import { logAction, snapshotOnceki } from "../lib/audit";
import { yedekParcaGeriAl } from "../lib/yedekParcaStok";
import { servisParcaGeriAl } from "../lib/servisStok";
import { musteriBagliSayilar, bagliKayitOzeti, iadeKaskadMi, yedekParcaKaskad, yedekParcaAlicisiMi, yedekParcaTahsisliMi, silinenMakinaEtiketi } from "../lib/musteriKaskad";
import { grupKimlikleri, today, yerelBugun, fmtTR, trLower, kelimelerEslesir, uid, bumpId, fmt, fmtKalipCapi, kalipCount, iadeEdildiMi, iadeliMusteriIdleri, tahsilKdvOrani, fmtCur, parseMoney, customerHasAnyDebt, benzerKayitBul, calcKalanBorc, withDeleted, resolveSatisYapan, taksitGecikmisMi, stokSecimDiff, girisNoHaritasi, isFaturali, faturaBedeliOf } from "../lib/utils";
import { fiyatBaglamiKur } from "../lib/parcaFiyati";
import { ilkSatisOdemeleri } from "../lib/makinaOdeme";
import { satirKurHatasi } from "../lib/kurFarki";
import { satisTevkifatUygula, satisTevkifatDogrula } from "../lib/satisTevkifat";
import { ihracKayitliUygula, ihracKayitliDogrula } from "../lib/ihracKayitli";
import { satisTipiSecimi, satisTipiPilStili, SATIS_TIPI_SUZGEC_DEGERLERI, SATIS_TIPI_SUZGEC_HEPSI, SATIS_TIPI_SUZGEC_HEPSI_ETIKETI, satisTipiSayilari } from "../lib/satisTipi";
import { kdvIstisnasiUygula, kdvIstisnasiDogrula } from "../lib/kdvIstisnasi";
import { faturaTarihiUygula, faturaTarihiFormHatasi, faturaTarihiEksikMi, esikAyiGecerliMi, ESIK_AYARI } from "../lib/faturaTarihi"; // spec 0184 R22/2: tek yazıcı; spec 0186: eksik ölçütü
import { cekDogrula, yeniCek, musterininCiroluTahsilatlari } from "../lib/cek";
import { satisKuruUygula, uretimTarihiDamgala, partiDamgala, makinaDurumuDamgala, MAKINA_DURUMU_KAYNAK } from "../lib/satisKaydi";
import { uretimFormHaritasi, extraKalipGrupla, satirDurumu, TESLIM_SUZGECI, FATURA_TARIHI_SUZGECI, DURUM_SUTUNU } from "../lib/musteriDurumu";
import { serisizDusulecek } from "../lib/stokDurumu";
import { makinaDonusPlani } from "../lib/makinaDonusu";
import { parsePermissions } from "../lib/permissions";
import { useFilteredList } from "../hooks/useFilteredList";
import { useFormDraft } from "../hooks/useFormDraft";
import { Icon, Btn, ConfirmDialog, Pagination, DraftRestoreBar } from "./ui";
import { Segment, KartBolum, BosDurum, UyariSeridi } from "./tasarim";
import { CustomerDetailModal } from "./customers/CustomerDetailModal";
import { CustomerAddEditForm } from "./customers/CustomerAddEditForm";
import { DurumPilleri } from "./customers/DurumPili";
import { tamirSatirHaritasi } from "../lib/kalipTamiri";
import { useKilitListesi } from "../hooks/useKilitListesi";

export const Customers = ({
  customers, setCustomers, services = [], setServices = null, dealers = null, models = ALTUNMAK_MODELS,
  factory = null, geoData = null, loadingGeo = false, stock = null, setStock = null,
  partSales = [], setPartSales = null, parts = [], malzemeler = [], payments = [], setPayments = null,
  yedekParcaSatislar = [], setYedekParcaSatislar = null,
  // Spec 0171: satıştan iade kayıtları (ham dizi, çöptekiler dahil) ve yazıcısı; verilmezse iade yolu çizilmez.
  iadeler = [], setIadeler = null, iadeHareketleri = [], iadeKasa = null,
  // Gider kaydı (spec 0001 R7): giderYetki formdaki maliyet alanlarını açar; spec 0090 R39 ile silme onayında bağlı gider sayısı yok.
  // rates satış kuru içindir (spec 0002 R12). Spec 0067 R8: makina maliyeti müşteri ekranına artık gelmez.
  giderYetki = false, rates = null, ratesErr = false, // spec 0169: ratesErr tahsilat kurunun önerisi için
  // Spec 0100 R7/2, R7/2a, C13: satış formunun üretim partisi seçicisi; App yalnız gider yetkisiyle dolu verir.
  uretimPartileri = [],
  // Spec 0106 R31–R33: kalıp durumunun türetildiği üretim formları; App kapısız verir, varsayılan "form yok".
  uretimFormlari = [],
  // Spec 0098 R1, R8/2: tahsilata hesap seçimi tahsilat hesabı yetkisiyle (`tahsilat_hesap`, perde kalkık); Kasa sekmesine bağlı değil.
  kasaHesaplari = [], tahsilatHesapYetki = false, tahsilatHesapVarsayilan = null,
  // Spec 0040: çek kaydı tahsilatla (ilk satış ödemesi dahil) doğar.
  cekler = [], setCekler = null,
  aktifKullanici = null, // spec 0111 R21: detay penceresinin toplu düzenleme kilit denetimi
  gorusmeler = [], setGorusmeler = null,
  dosyalar = [], setDosyalar = null, dosyaCevrimdisi = false,
  partStock = [], setPartStock = null, partStockLog = [], setPartStockLog = null,
  title = "Müşteriler", addLabel = "Yeni Müşteri", entity = "Müşteri",
  searchPlaceholder = "Müşteri ara...", emptyLabel = "Müşteri bulunamadı.", delWord = "müşterisi",
  isCustomer = true, initialFilter = "all", initialDetailId = null, kalipDefs = [], partTypeDefs = [], calisanlar = [], showToast = () => {}, kdvRates = DEFAULT_KDV_RATES,
  appSettings = {}, onDetailClosed = null, openNewPrefill = null, onCustomerLinked = null, onPrefillConsumed = null,
  serverPermissions = null, onGoYedekParca = null, focusServiceId = null, focusKalipId = null, focusGorusmeId = null, focusTaksitId = null, focusOdemeId = null, focusNonce = 0,
}) => {
  // Spec 0133 R10/3, Karar 32: satış fiyatının bağlamı ekranda bir kez kurulur, formlara yalnız bağlam iner.
  const fiyatBaglami = useMemo(() => fiyatBaglamiKur({ parts, malzemeler, fiyatAyarlari: appSettings?.fiyatAyarlari }), [parts, malzemeler, appSettings?.fiyatAyarlari]);
  const [sortBy, setSortBy] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  // Elektrik kesintisine karşı form taslağı — anahtar kayıt bazlı (bkz. useFormDraft)
  const draftKey = modal === "add" ? "customer:new" : modal?.edit ? `customer:${modal.edit.id}` : null;
  const { draft, restoreDraft, discardDraft, clearDraft } = useFormDraft(draftKey, modal ? form : null, setForm);
  const [listFilter, setListFilter] = useState(initialFilter || "all");
  // Spec 0165 R1, R10: satış tipi süzgeci ekranın geçici durumu (kaydedilmez; sekmeden dönünce sıfırlanır).
  const [tipSuzgeci, setTipSuzgeci] = useState(SATIS_TIPI_SUZGEC_HEPSI);
  useEffect(() => { setListFilter(initialFilter || "all"); }, [initialFilter]);
  const [groupByFirm, setGroupByFirm] = useState(false);
  const [detailViewId, setDetailViewId] = useState(null);
  // Detaydan açılan ekle/düzenle formu iptal edilirse aynı müşterinin detayına geri dönülür
  const [returnDetailId, setReturnDetailId] = useState(null);
  useEffect(() => { if (initialDetailId != null) setDetailViewId(initialDetailId); }, [initialDetailId]);
  const [confirmId, setConfirmId] = useState(null);
  const [dupWarn, setDupWarn] = useState(null); // benzer kayıt uyarısı: [{ kayit, sebep }]
  // Spec 0128 R1–R3: liste silmesi onay anında müşterinin ve kaskadın kendi kilit alanı olan çocuklarının (yedek parça,
  // Extra Kalıp; partileriyle) kilidine anlık bakar. Servis, tahsilat, görüşme, dosya müşterinin kilidi altında yazılır.
  const { kilitliIse } = useKilitListesi(aktifKullanici);

  const detailView = detailViewId != null ? customers.find(c => c.id === detailViewId) || null : null;
  const factoryName = factory?.name || "Altuntaş Makina";

  const _perms = parsePermissions(serverPermissions);
  const canDo = action => {
    if (!_perms) return true;
    const group = action.startsWith("dealer_") ? _perms.dealerActions : _perms.customerActions;
    return !group || group.includes(action);
  };

  const firmCount = useMemo(() => {
    const fc = {};
    customers.forEach(c => { const k = trLower(c.name); fc[k] = (fc[k] || 0) + 1; });
    return fc;
  }, [customers]);

  // Makina giriş sıra numarası: satılmış makinalar (Garanti Başlangıç girili), Garanti Başlangıç'a
  // göre artan → en eski = 1, en yeni = toplam. Canlı; silme/tarih değişince yeniden numaralanır.
  const girisNo = useMemo(() => girisNoHaritasi(customers), [customers]);

  // Ayarlar > Uygulama > Müşteri Görünümü'nden açılan fiyat sütunları (yalnız Müşteriler sekmesinde).
  const sut = (isCustomer && appSettings?.musteriSutunlari) || {};
  // Her makinaya (customerId) satılan Extra Kalıpların fiyat toplamı — satır başı tarama yerine tek Map.
  // Fiyat part_sales'te `ucret` alanında (form UI'da "fiyat" görünür, kayıtta `ucret`); ücretsiz (garanti
  // kapsamı) kalıplar hariç — detay modal "Extra Kalıp" satırıyla (deriveCustomerDetail) tutarlı.
  const extraKalipMap = useMemo(() => {
    const m = new Map();
    if (!sut.extraKalip) return m;
    (partSales || []).forEach(p => {
      if (p.deletedAt || p.tur !== "Kalıp" || p.ucretsizMi || p.customerId == null) return;
      m.set(p.customerId, (m.get(p.customerId) || 0) + parseMoney(p.ucret));
    });
    return m;
  }, [partSales, sut.extraKalip]);
  // Fiyat sütunu hücresi: sağa hizalı, hafif turuncu zeminli, tabular; 0/boş → "—".
  const paraTd = (val, cur) => (
    <td style={{ padding: "13px 16px", textAlign: "right", fontSize: 13, fontVariantNumeric: "tabular-nums", color: "var(--n700, #334155)", background: "var(--ambBg3, #fff7ed)", whiteSpace: "nowrap" }}>
      {val > 0 ? fmtCur(val, cur) : <span style={{ color: "var(--n300, #cbd5e1)" }}>—</span>}
    </td>
  );

  const debtorIds = useMemo(() => {
    const ids = new Set();
    // Kalan borç CANLI hesaplanır (payments+kdvRates) → blokajlı kredi kartı / tahsil edilmemiş çek borçta
    // görünsün, blokaj dolunca düşsün; Anasayfa "Borçlu Firmalar" kutusuyla tutarlı.
    customers.forEach(c => { if (customerHasAnyDebt(c, services, partSales, factoryName, yedekParcaSatislar, { payments, kdvRates, iadeler })) ids.add(c.id); });
    return ids;
  }, [customers, services, partSales, factoryName, yedekParcaSatislar, payments, kdvRates, iadeler]);
  // Spec 0106 R26/2, Karar 36, C7: üretim formu haritası ve Extra Kalıp grubu bir kez kurulur; aynı bağlam forma ve detaya iletilir.
  // Satır başına durum tek haritada: hücre, süzgeç ölçütü ve süzgeç sayısı onu okur. Bayilerde hesaplanmaz (R13).
  const durumBaglami = useMemo(() => ({ harita: uretimFormHaritasi(uretimFormlari), grup: extraKalipGrupla(partSales) }), [uretimFormlari, partSales]);
  // Spec 0115 R34: Makina Geçmişi'nin tamir rozeti pano ile aynı haritadan; kalıp durumu bağlamına girmez (C1).
  const tamirHarita = useMemo(() => tamirSatirHaritasi(uretimFormlari), [uretimFormlari]);
  const iadeliIdler = useMemo(() => iadeliMusteriIdleri(iadeler), [iadeler]); // spec 0171 R30
  // Spec 0186 R9/2, R12: fatura tarihi eksikliği aynı haritada; eşik boş ya da geçersizken ölçüt hiç çağrılmaz.
  const esikAy = appSettings?.[ESIK_AYARI];
  const faturaTakibi = isCustomer && esikAyiGecerliMi(esikAy);
  const satirDurumlari = useMemo(() => (isCustomer
    ? new Map(customers.map(c => [c.id, satirDurumu(c, { ...durumBaglami, borclu: debtorIds.has(c.id), iadeEdildi: iadeliIdler.has(String(c.id)),
      ...(faturaTakibi ? { faturaTarihiEksik: faturaTarihiEksikMi(c, esikAy) } : {}) })]))
    : new Map()), [isCustomer, customers, durumBaglami, debtorIds, iadeliIdler, faturaTakibi, esikAy]);

  const { search, setSearch, page, setPage, filtered: searched, perPage: PER_PAGE, oncesi } = useFilteredList(customers, {
    // Menüdeki genel arama gibi, makinanın eski sahiplerinin adıyla da eşleşsin.
    // Spec 0149 R8/3: kelimeler bu alanların herhangi birinde geçer (R2); alan kümesi aynı (C3).
    searchFn: (c, sorgu) => {
      const alanlar = ["name", "city", "satisYapan", "contact", "country", "serialNo", "model", "phone", "yetkili1Ad", "yetkili1Tel", "yetkili2Ad", "yetkili2Tel"];
      return kelimelerEslesir(sorgu.kelimeler, [...alanlar.map(f => c[f]), ...(c.prevOwners || []).map(o => o.name)]);
    },
    filterFn: c => {
      if (listFilter === "warranty") return c.warrantyEnd && c.warrantyEnd < today();
      if (listFilter === "warranty-active") return c.warrantyEnd && c.warrantyEnd >= today();
      if (listFilter === "debt") return debtorIds.has(c.id);
      if (listFilter === "serial-pending") return c.seriNoBekliyor && !c.serialNo;
      if (listFilter === TESLIM_SUZGECI.deger) return !!satirDurumlari.get(c.id)?.teslimBekliyor;
      if (listFilter === FATURA_TARIHI_SUZGECI.deger) return !!satirDurumlari.get(c.id)?.faturaTarihiEksik; // spec 0186 R9/2
      return true;
    },
    // Spec 0165 C1, C3, R2, R13: ikinci boyut kancanın yuvasıyla; tip tek okuma yolundan. "Tüm tipler"de yuva verilmez (birebir eski).
    // Triyaj (bulgu 2): `isCustomer` kapısı savunmadır; çubuk yalnız müşteride çizilir, Bayiler'de seçim hep "Tüm tipler" kalır.
    ikinciFiltre: isCustomer && tipSuzgeci !== SATIS_TIPI_SUZGEC_HEPSI ? (c => satisTipiSecimi(c) === tipSuzgeci) : undefined,
  });
  // Spec 0186 R12/2 (Karar 18): eşik başka bilgisayardan ya da Ayarlar'dan temizlenince seçili süzgeç "Hepsi"ye döner.
  useEffect(() => {
    if (!faturaTakibi && listFilter === FATURA_TARIHI_SUZGECI.deger) { setListFilter("all"); setPage(1); }
  }, [faturaTakibi, listFilter, setPage]);
  // Spec 0165 C2, R4, Karar 4: rozet sayıları kancanın `oncesi` kümesinden (arama + birinci süzgeç), tek geçişte. Triyaj (bulgu 1):
  // memo yok; elle yazılmış bağımlılık listesi `oncesi`'nin bütün girdilerini (arama, birinci süzgeç, borç, teslim durumu ve
  // garanti süzgeçlerinin okuduğu bugünün tarihi) taşımak zorunda kalıyordu ve kararlı prop'larla bayat sayı veriyordu. Sayım
  // tek geçiştir, kancanın her çizimdeki süzme turuyla aynı ölçekte.
  const tipSayilari = isCustomer ? satisTipiSayilari(oncesi) : null;
  const filtered = groupByFirm
    ? (() => {
        const seen = new Set();
        return searched.filter(c => {
          const k = trLower(c.name);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      })()
    : searched;
  const sorted = sortBy ? [...filtered].sort((a, b) => {
    let av, bv;
    if (sortBy === "sira") { av = girisNo[a.id] ?? 0; bv = girisNo[b.id] ?? 0; } // "Sıra" numarasına göre
    else if (sortBy === "name") { av = trLower(a.name); bv = trLower(b.name); }
    else if (sortBy === "model") { av = trLower(a.model); bv = trLower(b.model); }
    else if (sortBy === "warranty") { av = a.warrantyEnd || ""; bv = b.warrantyEnd || ""; }
    else if (sortBy === "date") { av = a.installDate || ""; bv = b.installDate || ""; }
    else return 0;
    if (av < bv) return sortDir === "asc" ? -1 : 1;
    if (av > bv) return sortDir === "asc" ? 1 : -1;
    return b.id - a.id; // eşitlikte id ile stabil (aynı tarihli kayıtlar karışmasın; girisNo id-artan verildiği için ters)
    // Varsayılan (sortBy yok): satış tarihine göre yeniden eskiye; aynı tarihte id azalan → "Sıra" temiz azalır.
  }) : [...filtered].sort((a, b) => (b.installDate || "").localeCompare(a.installDate || "") || (b.id - a.id));
  const toggleSort = (col) => {
    if (sortBy === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortBy(col); setSortDir("asc"); }
    setPage(1);
  };
  const paged = sorted.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const openAdd = () => {
    const start = today();
    const end = `${parseInt(start.slice(0,4)) + 2}${start.slice(4)}`;
    setForm({
      kalipSayisi: 0, satisYapan: factory?.name || "Altuntaş Makina", name: "", phone: "", email: "",
      yetkili1Ad: "", yetkili1Tel: "", yetkili2Ad: "", yetkili2Tel: "",
      adres: "", city: "", country: "Türkiye", model: "",
      kaliplar: [], bantlar: [],
      installDate: start, warrantyEnd: end,
      faturali: "Faturalı Yurtiçi", faturaBedeli: "",
      fabrikaSatisBedeli: "", komisyon: "", _ilkOdemeSatirlari: [],
      serialNo: "",
    });
    setModal("add");
  };
  const openAddWithPrefill = (prefill) => {
    const start = today();
    const end = `${parseInt(start.slice(0,4)) + 2}${start.slice(4)}`;
    if (prefill._addForFirmId) {
      const base = customers.find(c => c.id === prefill._addForFirmId);
      if (!base) return;
      setForm({
        kalipSayisi: prefill.kaliplar?.length || 0,
        satisYapan: prefill.satisYapan || factory?.name || "Altuntaş Makina", // spec 0006 R14: bayi satışında bayi adı
        name: base.name || "", phone: base.phone || "", email: base.email || "",
        yetkili1Ad: base.yetkili1Ad || "", yetkili1Tel: base.yetkili1Tel || "",
        yetkili2Ad: base.yetkili2Ad || "", yetkili2Tel: base.yetkili2Tel || "",
        adres: base.adres || "", city: base.city || "", country: base.country || "Türkiye",
        model: prefill.model || "",
        kaliplar: prefill.kaliplar?.length > 0 ? prefill.kaliplar : [],
        bantlar: [],
        installDate: start, warrantyEnd: end,
        faturali: prefill.faturali || base.faturali || "Faturalı Yurtiçi",
        faturaBedeli: "",
        fabrikaSatisBedeli: prefill.fabrikaSatisBedeli || "", komisyon: "", _ilkOdemeSatirlari: [],
        serialNo: "", currency: prefill.currency || base.currency || "TRY",
        fromTeklifId: prefill.fromTeklifId || null,
      });
      setModal("add");
      return;
    }
    setForm({
      kalipSayisi: prefill.kaliplar?.length || 0,
      satisYapan: prefill.satisYapan || factory?.name || "Altuntaş Makina", // spec 0006 R14: bayi satışında bayi adı
      name: prefill.name || "",
      phone: "",
      email: prefill.email || "",
      yetkili1Ad: prefill.yetkili1Ad || "",
      yetkili1Tel: prefill.yetkili1Tel || "",
      yetkili2Ad: "", yetkili2Tel: "",
      adres: prefill.adres || "",
      city: prefill.city || "",
      country: prefill.country || "Türkiye",
      model: prefill.model || "",
      kaliplar: prefill.kaliplar?.length > 0 ? prefill.kaliplar : [],
      bantlar: [],
      installDate: start, warrantyEnd: end,
      faturali: prefill.faturali || "Faturalı Yurtiçi",
      faturaBedeli: "",
      fabrikaSatisBedeli: prefill.fabrikaSatisBedeli || "", komisyon: "", _ilkOdemeSatirlari: [],
      serialNo: "",
      currency: prefill.currency || "TRY",
      fromTeklifId: prefill.fromTeklifId || null,
    });
    setModal("add");
  };

  useEffect(() => {
    if (openNewPrefill) {
      openAddWithPrefill(openNewPrefill);
      onPrefillConsumed?.();
    }
  }, [openNewPrefill]);  

  const openAddForFirm = (base) => {
    setReturnDetailId(base.id);
    setDetailViewId(null); // onDetailClosed tetiklenmeden kapat (dashboard'a dönme olmasın)
    const start = today();
    const end = `${parseInt(start.slice(0,4)) + 2}${start.slice(4)}`;
    setForm({
      kalipSayisi: 0, satisYapan: base.satisYapan || (factory?.name || "Altuntaş Makina"),
      name: base.name || "", phone: base.phone || "", email: base.email || "",
      yetkili1Ad: base.yetkili1Ad || "", yetkili1Tel: base.yetkili1Tel || "",
      yetkili2Ad: base.yetkili2Ad || "", yetkili2Tel: base.yetkili2Tel || "",
      adres: base.adres || "", city: base.city || "", country: base.country || "Türkiye",
      model: "", kaliplar: [], bantlar: [],
      installDate: start, warrantyEnd: end,
      faturali: "Faturalı Yurtiçi", faturaBedeli: "",
      fabrikaSatisBedeli: "", komisyon: "", _ilkOdemeSatirlari: [], kalanBorc: "", serialNo: "", aciklama: "",
    });
    setModal("add");
  };
  const openEdit = c => {
    const kaliplar = Array.isArray(c.kaliplar) && c.kaliplar.length
      ? c.kaliplar
      : (c.kalip ? [{ olcu: "", ad: c.kalip }] : [{ olcu: "", ad: "" }]);
    setForm({ ...c, kaliplar, kalipSayisi: c.kalipSayisi ?? kaliplar.length });
    setModal({ edit: c });
    if (detailViewId != null) setReturnDetailId(detailViewId);
    setDetailViewId(null); // detay modalı onDetailClosed tetiklemeden kapat — hem çift kilit sorununu çözer, hem dashboard'a geri dönme olmaz
  };
  // Makina stoğu düşümü — ekleme ve "seri no sonradan atandı" düzenlemesi aynı mantığı
  // paylaşır: seçilen (veya serisiz) stok satırını düşer ve kaynağı müşteriye
  // (sourceStockId) yazar; clean üzerinde yerinde değişiklik yapar. Stok satırı silindiği için
  // üretim tarihi ve üretim partisi de burada satış kaydına yazılır (spec 0002 R1b, spec 0022 R2), yoksa kaybolurdu.
  const deductMachineStock = (clean, { _stokSerisiz, _manualSerial, _makinaDurumuKaynak }) => {
    // Spec 0109 R9/2, R17, Karar 7, 9: kapı burada. Ön doldurulan değer bir öngörüdür: düşürülür, damga gerçekten düşülen satırdan
    // yazar (satır bulunamazsa alan hiç yazılmaz). Elle değer (ya da formun temizlediği alan) hiç damgalanmaz. İşaret yoksa
    // (değer kayıttan) bugünkü kural: damga yalnız alan boşsa yazar. Damgalayıcının imzası değişmez.
    if (_makinaDurumuKaynak === MAKINA_DURUMU_KAYNAK.ONDOLDU) delete clean.makinaDurumu;
    const durumDamgasi = _makinaDurumuKaynak === MAKINA_DURUMU_KAYNAK.ELLE ? (k => k) : makinaDurumuDamgala;
    // Spec 0100 R7/2b, Karar 14: stoktan bir satır seçildiyse parti YALNIZ o satırdan gelir; formda önceden seçilmiş parti kayda
    // girmez (`partiDamgala` formdakini koruduğu için önce silinir; satırın partisi yoksa anahtar hiç yazılmaz).
    const stoktanDamgala = (srcEntry) => {
      clean.sourceStockId = srcEntry.id;
      delete clean.partiId;
      Object.assign(clean, durumDamgasi(partiDamgala(uretimTarihiDamgala(clean, srcEntry), srcEntry), srcEntry)); // spec 0106 Karar 39, 0109
    };
    // Triyaj (bulgu 3): serisiz stok seçildiyse formdaki parti, satır yarışta bulunamasa bile kayda girmez (R7/2b). Serili dalda
    // koşulsuz silinmez: stok hiç yokken seri no elle yazılır ve `_manualSerial` false kalır, o satışın seçilmiş partisi korunmalı.
    if (_stokSerisiz) {
      delete clean.partiId;
      // Spec 0100 R6/3, plan P3–P4: serisiz düşüm motorun seçtiği satırı KİMLİKLE düşer (önce satışa hazırın en eskisi). Eskiden
      // güncelleyici tam dizide (çöp dahil) ilk serisiz satırı arıyordu ve çöpteki satırı düşebiliyordu.
      const srcEntry = serisizDusulecek(stock, clean.model);
      if (srcEntry) { stoktanDamgala(srcEntry); setStock(p => p.filter(s => s.id !== srcEntry.id)); } else showToast("Stoktan düşülecek satır bulunamadı, satış stok bağı olmadan kaydedildi", "warn"); // spec 0104 R17/b: kaydın şekli aynı
    } else if (clean.serialNo && !_manualSerial) {
      // Triyaj (bulgu 4): serili düşüm de kimlikle; tam dizide aynı model ve seriyle duran çöpteki satır silinmez.
      const srcEntry = stock.find(s => s.model === clean.model && s.serialNo === clean.serialNo);
      if (srcEntry) { stoktanDamgala(srcEntry); setStock(p => p.filter(s => s.id !== srcEntry.id)); }
    }
  };

  // Yeni müşteri ekleme gövdesi: save() mükerrer kontrolünden veya uyarı diyaloğundaki
  // "Yine de Kaydet"ten çağrılır.
  const doAdd = () => {
    // Spec 0040 R1, R14: ilk ödemedeki her çek satırı numara ve banka ister.
    for (const r of (form._ilkOdemeSatirlari || []).filter(x => parseMoney(x.tutar) > 0 && x.yontem === "Çek")) {
      const d = cekDogrula(r.cek || {}, { cekler, tutar: r.tutar });
      if (!d.kayit) { showToast(`İlk ödeme çeki: ${Object.values(d.hatalar)[0]}`); return; }
    }
    // Spec 0169 AC-11, AC-35: ilk ödeme satırının geçersiz kuru kaydı durdurur (boş kur geçerlidir, R3).
    const ilkKurHata = (form._ilkOdemeSatirlari || []).filter(x => parseMoney(x.tutar) > 0).map(x => satirKurHatasi(x.kur, form.currency)).find(Boolean);
    if (ilkKurHata) { showToast(`İlk ödeme kuru: ${ilkKurHata}`, "err"); return; }
    // Spec 0079 R6: oran seçilmemiş ya da geçersiz tevkifat kaydedilmez (formda HataMetni de yazar).
    const tevkifatHata = kdvIstisnasiDogrula(form, form.faturali) || satisTevkifatDogrula(form, form.faturali) || ihracKayitliDogrula(form, form.faturali) || faturaTarihiFormHatasi(form, yerelBugun()); // spec 0164 R6/2: en dar kural önce; // spec 0114 R12; spec 0184 R4
    if (tevkifatHata) { showToast(tevkifatHata, "err"); return; }
    {
      // fromTeklifId kayıtta kalır: teklifin kullanıldığının kalıcı kanıtı (satisTamam kaybolsa bile)
      const { _manualSerial, _stokSerisiz, _ilkOdemeSatirlari, _kitTipler, _makinaDurumuKaynak, ...temiz } = form; // spec 0109 R12, R18
      const clean = faturaTarihiUygula(kdvIstisnasiUygula(ihracKayitliUygula(satisTevkifatUygula(temiz, form, temiz.faturali), form, temiz.faturali), form, temiz.faturali), form); /* spec 0184 R22/2 */ // spec 0164 C3; // spec 0079 R5, spec 0114 R6/2: ekleme kolu
      // Faturasız satışta fatura bedeli kavramı yok → hayalet değer kalmasın (kaynak temizliği).
      if (!isFaturali(clean.faturali)) clean.faturaBedeli = "";
      bumpId(customers, services, partSales, payments);
      const newId = uid();
      if (!clean.serialNo) clean.seriNoBekliyor = true;
      // Satış kuru snapshot'ı (spec 0002 R12): TL dışı satışta o günün kuru; çevrimdışıysa boş kalır.
      Object.assign(clean, satisKuruUygula(null, clean, rates, today()));
      // Spec 0079 R13 (revizyon 2): kart tutarı müşterinin ödediği (tevkifat düşülmüş) KDV oranıyla; faturasız/yurtdışı → 0.
      const odemeKdvOran = tahsilKdvOrani(clean.faturali, clean.installDate || today(), kdvRates, clean);
      const odemeTarih = clean.installDate || today();
      // Ödeme kayıtlarını (kredi kartında kartKomisyonu snapshot'ı ile) kurup borçtan düşülecek tutarı ONLARDAN
      // süz — blokajlı kredi kartı (tek çekim/taksit) henüz hesaba geçmediğinden borçta kalmalı. Bkz. ilkSatisOdemeleri.
      const { kayitlar: yeniOdemeler, alinanTutar: ilkOdemeAlinanTutar } = ilkSatisOdemeleri(tahsilatHesapYetki ? _ilkOdemeSatirlari : (_ilkOdemeSatirlari || []).map(({ hesapId, ...r }) => r), { // spec 0063 R2: yetkisiz kayıtta hesap yazılmaz
        customerId: newId, currency: clean.currency, tarih: odemeTarih, ayar: appSettings?.krediKartiKomisyonlari, kdvOran: odemeKdvOran, yeniId: uid, kartTaban: clean,
        satisKuru: clean.satisKuru, // spec 0169 Karar 36: dokunulmamış öneri satırının kuru satış kuru
      });
      clean.kalanBorc = Math.max(0, calcKalanBorc({ ...clean, id: newId }, payments, kdvRates) - ilkOdemeAlinanTutar);
      if (setStock) deductMachineStock(clean, { _stokSerisiz, _manualSerial, _makinaDurumuKaynak }); // spec 0104 Karar 36: damgalar kayıt yazılmadan ÖNCE (React güncelleyiciyi hemen çalıştırıp kopyayı damgasız alıyordu)
      setCustomers(p => p.some(c => c.id === newId) ? p : [{ ...clean, id: newId }, ...p]);
      if (yeniOdemeler.length > 0 && setPayments) {
        setPayments(p => [...yeniOdemeler, ...p]);
        // Spec 0040 R2: çek satırları çek kaydını da doğurur (ilkSatisOdemeleri tutarı sıfır olmayan satırları sırayla kaydeder).
        const cekSatirlari = (_ilkOdemeSatirlari || []).filter(r => parseMoney(r.tutar) > 0);
        const yeniCekler = cekSatirlari.map((r, i) => (r.yontem === "Çek" ? yeniCek(cekDogrula(r.cek || {}, { cekler }).kayit, yeniOdemeler[i].id, odemeTarih, uid()) : null)).filter(Boolean);
        if (yeniCekler.length && setCekler) setCekler(p => [...p, ...yeniCekler]);
      }
      // "Stoktan düş" tipli seçimler partStock'tan 1 adet düşülür (kit'ten gelenleri atlat — makina stoka eklenirken zaten düşülmüştür)
      const { toDeduct } = stokSecimDiff({ yeni: clean.tipSecimleri, kitTipler: _kitTipler || [], partTypeDefs });
      if (toDeduct.length > 0 && setPartStock) {
        setPartStock(p => p.map(s => toDeduct.includes(String(s.partId))
          ? { ...s, miktar: Math.max(0, (s.miktar || 0) - 1), sonGuncelleme: today() }
          : s
        ));
      }
      if (clean.fromTeklifId && onCustomerLinked) onCustomerLinked(newId, clean.fromTeklifId);
      logAction({ serverPermissions, action: "olusturuldu", entity: "musteri", entityId: newId, entityName: clean.name, detail: { model: clean.model, serialNo: clean.serialNo } });
      showToast(!clean.serialNo ? "Müşteri kaydedildi (seri no sonra atanacak)." : "Müşteri kaydedildi.");
    }
    clearDraft();
    setModal(null);
    setReturnDetailId(null);
  };
  const save = () => {
    if (modal === "add") {
      // Mükerrer kontrol: seri no / telefon / aynı firma+model eşleşmesi varsa önce uyar
      const benzerler = benzerKayitBul(customers, form);
      if (benzerler.length > 0) { setDupWarn(benzerler.slice(0, 3)); return; }
      doAdd();
      return;
    } else {
      const tevkifatHata = kdvIstisnasiDogrula(form, form.faturali) || satisTevkifatDogrula(form, form.faturali) || ihracKayitliDogrula(form, form.faturali) || faturaTarihiFormHatasi(form, yerelBugun()); // spec 0164 R6/2: en dar kural önce; // spec 0079 R6, spec 0114 R12; spec 0184 R4
      if (tevkifatHata) { showToast(tevkifatHata, "err"); return; }
      const { _manualSerial, _stokSerisiz, _ilkOdemeSatirlari, _kitTipler, _makinaDurumuKaynak, ...temiz } = form; // spec 0109 R12, R18
      const clean = faturaTarihiUygula(kdvIstisnasiUygula(ihracKayitliUygula(satisTevkifatUygula(temiz, form, temiz.faturali), form, temiz.faturali), form, temiz.faturali), form); /* spec 0184 R22/2 */ // spec 0164 C3; // spec 0079 R5, spec 0114 R6/2: düzenleme kolu
      // Faturalı → Faturasız çevrilince eski fatura bedeli kayıtta kalmasın (kaynak temizliği).
      if (!isFaturali(clean.faturali)) clean.faturaBedeli = "";
      const wasSerialPending = modal?.edit?.seriNoBekliyor && !modal.edit.serialNo;
      if (clean.serialNo && clean.seriNoBekliyor) clean.seriNoBekliyor = false;
      // Kur para birimine bağlı (spec 0002 R12, plan M2): para birimi değişince yenilenir, TL'de boşalır.
      Object.assign(clean, satisKuruUygula(modal.edit, clean, rates, today()));
      clean.kalanBorc = calcKalanBorc(clean, payments, kdvRates, iadeler); // spec 0171 R14/2
      setCustomers(p => p.map(c => c.id === clean.id ? clean : c));
      if (wasSerialPending && setStock) deductMachineStock(clean, { _stokSerisiz, _manualSerial, _makinaDurumuKaynak });
      // Tip seçimleri değişmişse eski stoğu geri al, yeni seçimi düş (yalnız "stoktan düş" tipler, kit'ten gelenleri atlat)
      if (setPartStock) {
        const { toRestore, toDeduct } = stokSecimDiff({
          onceki: modal?.edit?.tipSecimleri, yeni: clean.tipSecimleri, kitTipler: _kitTipler || [], partTypeDefs,
        });
        if (toRestore.length > 0 || toDeduct.length > 0) {
          setPartStock(p => p.map(s => {
            const sid = String(s.partId);
            if (toRestore.includes(sid)) return { ...s, miktar: (s.miktar || 0) + 1, sonGuncelleme: today() };
            if (toDeduct.includes(sid))  return { ...s, miktar: Math.max(0, (s.miktar || 0) - 1), sonGuncelleme: today() };
            return s;
          }));
        }
      }
      logAction({ serverPermissions, action: "duzenlendi", entity: "musteri", entityId: clean.id, entityName: clean.name, detail: { onceki: snapshotOnceki(modal?.edit) } });
      showToast("Müşteri bilgileri düzenlendi.");
    }
    clearDraft();
    setModal(null);
    setReturnDetailId(null);
  };
  // Spec 0040 triyajı (Q7): ciro edilmiş çeke bağlı tahsilatı olan müşteri silinmez; tahsilat çöpe gitseydi gelirden
  // düşer ama çekle kapatılan gider kalemleri kapalı kalırdı. Önce ciro iptal edilir.
  const ciroEngeli = (id) => {
    if (!musterininCiroluTahsilatlari(id, payments, cekler).length) return false;
    showToast("Bu müşterinin ciro edilmiş çekle yapılmış tahsilatı var. Önce Kasa › Çek Portföyü'nden ciroyu iptal edin.");
    return true;
  };
  const del = id => { if (!ciroEngeli(id)) setConfirmId(id); };
  const confirmDel = () => {
    if (ciroEngeli(confirmId)) { setConfirmId(null); return; }
    const c = customers.find(x => x.id === confirmId);
    // Triyaj: kaskad tahsisini serbest metne çevirdiği (başkasının alıcı olduğu) satışları da yazar, onlar da sorulur.
    const ypIdleri = [...new Set((yedekParcaSatislar || []).filter(s => !s.deletedAt && (yedekParcaAlicisiMi(s, confirmId) || yedekParcaTahsisliMi(s, confirmId))).flatMap(s => grupKimlikleri(yedekParcaSatislar, s.id)))];
    const psIdleri = [...new Set((partSales || []).filter(x => !x.deletedAt && x.customerId === confirmId).flatMap(x => grupKimlikleri(partSales, x.id)))];
    if (kilitliIse("customer", confirmId, c?.name, showToast) || kilitliIse("yedek_parca", ypIdleri, c?.name, showToast)
      || kilitliIse("part_sale", psIdleri, c?.name, showToast)) { setConfirmId(null); return; }
    const ts = new Date().toISOString();
    setCustomers(p => withDeleted(p, x => x.id === confirmId, ts));
    if (setServices) setServices(p => withDeleted(p, s => s.customerId === confirmId, ts));
    if (setPartSales) setPartSales(p => withDeleted(p, x => x.customerId === confirmId, ts));
    if (setPayments) setPayments(p => withDeleted(p, x => x.customerId === confirmId, ts));
    // Spec 0171 C13, AC-49: satışın iadesi müşteriyle aynı damgayla çöpe gider; yoksa raporlardan düşen satışın iadesi
    // kendi ayında ciro ve KDV'den düşmeye devam ederdi. Stoğa dönen makina stokta kalır (Karar 39).
    if (setIadeler) setIadeler(p => withDeleted(p, i => iadeKaskadMi(i, confirmId) && !i.deletedAt, ts));
    // Yedek parça satışları (alıcı bu müşteri): aynı damgayla çöpe + parçaları stoğa iade (Stok
    // sekmesindeki tekil silmeyle aynı; çöpten geri alınca yeniden düşer). Bayinin alıp bu makinaya
    // tahsis ettiği satış kalır, tahsis serbest metne çevrilir — bkz. lib/musteriKaskad.js.
    if (setYedekParcaSatislar) {
      yedekParcaSatislar.filter(s => !s.deletedAt && yedekParcaAlicisiMi(s, confirmId))
        .forEach(s => yedekParcaGeriAl(s.id, setPartStock, setPartStockLog));
      setYedekParcaSatislar(p => yedekParcaKaskad(p, confirmId, ts, silinenMakinaEtiketi(c)));
    }
    // Görüşme ve dosyalar da müşteriyle birlikte çöpe (eskiden yalnız kalıcı silmede temizleniyordu)
    if (setGorusmeler) setGorusmeler(p => withDeleted(p, g => g.customerId === confirmId && !g.deletedAt, ts));
    if (setDosyalar) setDosyalar(p => withDeleted(p, d => d.customerId === confirmId && !d.deletedAt, ts));

    // Servislerde kullanılan parçaları stoka geri al. Spec 0065 R6, R12: tekil servis silmesiyle aynı yardımcı; log satırı
    // silinmez, karşı hareket yazılır (çöpten geri alınınca yeniden düşülür, R17).
    if (c && setPartStock && setPartStockLog) {
      services.filter(s => s.customerId === c.id && !s.deletedAt).forEach(s => servisParcaGeriAl(s.id, setPartStock, setPartStockLog));
    }

    // Makinayı stoğa geri al: spec 0171 C3 ile tek planlayıcı (`lib/makinaDonusu.js`); kit varsa parcalar korunur, parçalar
    // stoğa iade edilmez ve makina üretimi kütüğü yeni stok kimliğine bağlanır. Spec 0171 Karar 39: iadesi olan makina zaten
    // iadeyle stoğa dönmüştür, silme ikinci kez döndürmez.
    const kitRestoredIds = new Set();
    if (c && setStock && !iadeEdildiMi(c, iadeler)) {
      bumpId(stock);
      const plan = makinaDonusPlani(c, { stock, partStockLog, kitTasi: !!setPartStockLog, yeniId: uid(), bugun: today() });
      if (plan) {
        setStock(p => [plan.satir, ...p]); // Spec 0101 R19, R20: müşterinin çapı taşınır, boşsa anahtar yok
        if (plan.logBagla && setPartStockLog) {
          plan.kitParcaIdleri.forEach(id => kitRestoredIds.add(id));
          setPartStockLog(plan.logBagla);
        }
      }
    }

    // "Stoktan düş" tipli seçimlerin stoğunu geri al (kit'te olmayan, manuel seçilenler)
    if (c && setPartStock) {
      const { toRestore } = stokSecimDiff({ onceki: c.tipSecimleri, partTypeDefs });
      const restoreIds = toRestore.filter(id => !kitRestoredIds.has(id));
      if (restoreIds.length > 0) {
        setPartStock(p => p.map(s => restoreIds.includes(String(s.partId))
          ? { ...s, miktar: (s.miktar || 0) + 1, sonGuncelleme: today() }
          : s
        ));
      }
    }
    setConfirmId(null);
    logAction({ serverPermissions, action: "silindi", entity: "musteri", entityId: confirmId, entityName: c?.name });
    showToast("Müşteri silindi.");
  };


  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--n900, #0f172a)" }}>{title}</h2>
        {canDo(isCustomer ? "cust_add" : "dealer_add") && <Btn onClick={openAdd}><Icon name="plus" size={14} /> {addLabel}</Btn>}
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
        {/* Spec 0014: sözlükteki segmentli seçici (düğme kipi, içerik genişliği, sayı rozeti). "Firmaya Göre Grupla" süzgeç
            değil, bağımsız aç/kapa: segmentin dışında kendi düğmesi (R1; sözlükte bilinen borç). */}
        <Segment kip="dugme" genislik="icerik" ariaLabel="Müşteri süzgeci" value={listFilter} onChange={v => { setListFilter(v); setPage(1); }}
          options={[
            { value: "all", label: "Hepsi", sayi: customers.length },
            { value: "warranty-active", label: "Garantisi Devam Eden", sayi: customers.filter(c => c.warrantyEnd && c.warrantyEnd >= today()).length },
            { value: "warranty", label: "Garantisi Bitenler", sayi: customers.filter(c => c.warrantyEnd && c.warrantyEnd < today()).length },
            ...(isCustomer ? [{ value: "debt", label: "Borçlu Firmalar", sayi: debtorIds.size }] : []),
            ...(isCustomer ? [{ value: "serial-pending", label: "Seri No Bekleyen", sayi: customers.filter(c => c.seriNoBekliyor && !c.serialNo).length }] : []),
            ...(isCustomer ? [{ value: TESLIM_SUZGECI.deger, label: TESLIM_SUZGECI.etiket, sayi: customers.filter(c => satirDurumlari.get(c.id)?.teslimBekliyor).length }] : []),
            // Spec 0186 R11, R12: yalnız müşterilerde ve eşik doluyken; sayı aynı haritadan, canlı diziden.
            ...(faturaTakibi ? [{ value: FATURA_TARIHI_SUZGECI.deger, label: FATURA_TARIHI_SUZGECI.etiket, sayi: customers.filter(c => satirDurumlari.get(c.id)?.faturaTarihiEksik).length }] : []),
          ]} />
        {/* Spec 0165 R1, R3, R7, R8, R9, C5: ikinci boyut; yalnız müşterilerde, sıfırlı seçenek de çizilir, değişince sayfa 1. */}
        {isCustomer && (
          <Segment kip="dugme" genislik="icerik" ariaLabel="Satış tipi süzgeci" value={tipSuzgeci} onChange={v => { setTipSuzgeci(v); setPage(1); }}
            options={[
              { value: SATIS_TIPI_SUZGEC_HEPSI, label: SATIS_TIPI_SUZGEC_HEPSI_ETIKETI, sayi: oncesi.length },
              ...SATIS_TIPI_SUZGEC_DEGERLERI.map(t => ({ value: t, label: t, sayi: tipSayilari.get(t) || 0 })),
            ]} />
        )}
        {isCustomer && (
          <button onClick={() => { setGroupByFirm(g => !g); setPage(1); }}
            style={{
              padding: "7px 16px", borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: "pointer",
              border: "1px solid", borderColor: groupByFirm ? "var(--blu500, #3b82f6)" : "var(--n200, #e2e8f0)",
              background: groupByFirm ? "var(--blu500, #3b82f6)" : "var(--surface, #ffffff)",
              color: groupByFirm ? "#fff" : "var(--n500, #64748b)",
            }}>
            {groupByFirm ? "Firmaya Göre Gruplu" : "Firmaya Göre Grupla"}
          </button>
        )}
      </div>
      {groupByFirm && (
        <div style={{ marginBottom: 12 }}>
          <UyariSeridi aile="bilgi" testId="gruplu-gorunum">
            Firmaya göre gruplu görünüm: <b>{filtered.length} firma</b> ({customers.length} makina kaydı). Birden fazla makinası olan firmaya tıklayınca tüm makinaları listelenir.
          </UyariSeridi>
        </div>
      )}
      <div style={{ position: "relative", marginBottom: 16 }}>
        <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={15} /></span>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder={searchPlaceholder}
          style={{ paddingLeft: 36, padding: "9px 12px 9px 36px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, width: "100%", boxSizing: "border-box", fontSize: 14, background: "var(--n100, #f8fafc)" }} />
      </div>
      {filtered.length === 0 ? (
        customers.length === 0
          ? <BosDurum testId="bos-musteriler" baslik="Henüz müşteri kaydı yok" metin="Yeni müşteri eklemek için “Yeni Müşteri” düğmesini kullanın." />
          : <BosDurum testId="bos-musteriler" baslik={emptyLabel} metin="Arama ölçütünü değiştirmeyi deneyin." />
      ) : (
      <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--n100, #f8fafc)" }}>
              {[
                ...(isCustomer ? [{ h: "Sıra", key: "sira" }] : []),
                { h: "Satın Alan", key: "name" },
                { h: "Satış Yapan", key: null },
                { h: "Ülke / Şehir", key: null },
                { h: "Model", key: "model" },
                ...(isCustomer ? [{ h: DURUM_SUTUNU, key: null }] : []),
                { h: "Seri No", key: null },
                { h: "Kalıp Sayısı", key: null },
                { h: "Makina Kalıp Çapı", key: null },
                { h: "Garanti Bitiş", key: "warranty" },
                { h: "Fatura", key: null },
                ...(sut.faturaBedeli ? [{ h: "Fatura Bedeli", key: null, num: true, yeni: true }] : []),
                ...(sut.fabrikaSatis ? [{ h: "Fabrika Satış", key: null, num: true, yeni: true }] : []),
                ...(sut.komisyon ? [{ h: "Komisyon", key: null, num: true, yeni: true }] : []),
                ...(sut.extraKalip ? [{ h: "Extra Kalıp", key: null, num: true, yeni: true }] : []),
                { h: "", key: null },
              ].map(({ h, key, num, yeni }) => (
                <th key={h || "actions"} onClick={key ? () => toggleSort(key) : undefined}
                  style={{ padding: "12px 16px", textAlign: num ? "right" : "left", fontSize: 12, fontWeight: 700, color: yeni ? "var(--orTx, #c2410c)" : (sortBy === key ? "var(--brand, #e85d1a)" : "var(--n600, #475569)"), background: yeni ? "var(--ambBg3, #fff7ed)" : undefined, borderBottom: "1px solid var(--n200, #e2e8f0)", cursor: key ? "pointer" : "default", userSelect: "none", whiteSpace: "nowrap" }}>
                  {h}{key && sortBy === key && <span style={{ fontSize: 10, marginLeft: 4 }}>{sortDir === "asc" ? "▲" : "▼"}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.map(c => {
              const warrantyOk = c.warrantyEnd && c.warrantyEnd >= today();
              const warrantySoon = warrantyOk && c.warrantyEnd <= new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
              const warrantyColor = !c.warrantyEnd ? "var(--n300, #cbd5e1)" : !warrantyOk ? "var(--red600, #dc2626)" : warrantySoon ? "#f59e0b" : "var(--grn600, #16a34a)";
              const hasKalanBorc = parseMoney(c.kalanBorc) > 0;
              const hasDebt = isCustomer && debtorIds.has(c.id);
              return (
                <tr key={c.id} style={{ borderBottom: "1px solid var(--n150, #f1f5f9)", background: hasDebt ? "var(--redBg, #fef2f2)" : undefined }}
                  title={hasDebt ? (hasKalanBorc ? `Kalan borç: ${fmt(parseMoney(c.kalanBorc))}` : "Servis, parça veya Extra Kalıp borcu var") : undefined}
                  onMouseEnter={e => e.currentTarget.style.background = hasDebt ? "var(--redBg2, #fee2e2)" : "var(--n100, #f8fafc)"}
                  onMouseLeave={e => e.currentTarget.style.background = hasDebt ? "var(--redBg, #fef2f2)" : ""}>
                  {isCustomer && (
                    <td style={{ padding: "13px 16px", fontSize: 13, fontWeight: 700, color: "var(--n400, #94a3b8)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {(!groupByFirm && girisNo[c.id] != null) ? `${girisNo[c.id]}.` : "—"}
                    </td>
                  )}
                  <td style={{ padding: "13px 16px", cursor: "pointer" }}
                    onClick={() => setDetailViewId(c.id)}
                    title="Tüm bilgileri görüntüle">
                    {c.prevOwners?.length > 0 ? (
                      <>
                        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--red600, #dc2626)", textDecoration: "line-through", opacity: .85 }}>{c.prevOwners[0].name}</div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontWeight: 700, fontSize: 14, color: "var(--emerald, #059669)", textDecoration: "underline", textDecorationColor: "var(--grnBr2, #6ee7b7)" }}>{c.name}</span>
                          {isCustomer && firmCount[trLower(c.name)] > 1 && (
                            <span style={{ fontSize: 10, fontWeight: 800, background: "var(--bluBg2, #dbeafe)", color: "var(--blu700, #1d4ed8)", borderRadius: 6, padding: "2px 8px" }}>{firmCount[trLower(c.name)]} makina</span>
                          )}
                        </div>
                      </>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontWeight: 600, fontSize: 14, textDecoration: "underline", textDecorationColor: "var(--n200, #e2e8f0)" }}>{c.name}</span>
                        {isCustomer && firmCount[trLower(c.name)] > 1 && (
                          <span style={{ fontSize: 10, fontWeight: 800, background: "var(--bluBg2, #dbeafe)", color: "var(--blu700, #1d4ed8)", borderRadius: 6, padding: "2px 8px" }}>{firmCount[trLower(c.name)]} makina</span>
                        )}
                        {isCustomer && taksitGecikmisMi(c) && (
                          <span style={{ fontSize: 10, fontWeight: 800, background: "var(--redBg2, #fee2e2)", color: "var(--red700, #b91c1c)", borderRadius: 6, padding: "2px 8px", whiteSpace: "nowrap" }}>⚠ Taksit Gecikti</span>
                        )}
                      </div>
                    )}
                    {c.adres && <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)", marginTop: 2, maxWidth: 260, wordBreak: "break-word", overflowWrap: "break-word" }}>{c.adres}</div>}
                  </td>
                  <td style={{ padding: "13px 16px", fontSize: 13, color: "var(--n600, #475569)" }}>{resolveSatisYapan(c.satisYapan, factory) || "—"}</td>
                  <td style={{ padding: "13px 16px", fontSize: 13 }}>{c.country && c.city ? `${c.country} / ${c.city}` : c.city || c.country || "—"}</td>
                  <td style={{ padding: "13px 16px" }}>{c.model ? <span style={{ fontSize: 12, background: "var(--ambBg3, #fff7ed)", color: "var(--orTx, #c2410c)", borderRadius: 6, padding: "2px 8px", fontWeight: 600 }}>{c.model}</span> : <span style={{ color: "var(--n300, #cbd5e1)" }}>—</span>}</td>
                  {isCustomer && <td data-testid="durum-hucresi" style={{ padding: "9px 16px" }}><DurumPilleri piller={satirDurumlari.get(c.id)?.piller || []} /></td>}
                  <td style={{ padding: "13px 16px", fontSize: 12, color: "var(--n600, #475569)", fontFamily: "monospace" }}>
                    {c.serialNo
                      ? c.serialNo
                      : c.seriNoBekliyor
                        ? <span style={{ fontFamily: "inherit", fontSize: 10, fontWeight: 800, background: "var(--ambBg2, #fef3c7)", color: "var(--amb700, #b45309)", borderRadius: 6, padding: "2px 8px", whiteSpace: "nowrap" }}>seri no bekliyor</span>
                        : "—"}
                  </td>
                  <td style={{ padding: "13px 16px", fontSize: 13, color: "var(--n600, #475569)", textAlign: "center" }}>{kalipCount(c) || "—"}</td>
                  <td style={{ padding: "13px 16px", fontSize: 12, color: "var(--n600, #475569)" }}>{fmtKalipCapi(c.kalipCapi) || "—"}</td>
                  <td style={{ padding: "13px 16px" }}>
                    {c.warrantyEnd
                      ? <span style={{ fontSize: 11, fontWeight: 600, color: warrantyOk ? (warrantySoon ? "var(--amb600, #d97706)" : "var(--emerald, #059669)") : "var(--red600, #dc2626)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <span style={{ width: 9, height: 9, borderRadius: "50%", background: warrantyColor, flexShrink: 0 }}></span>
                          {fmtTR(c.warrantyEnd)}
                        </span>
                      : <span style={{ color: "var(--n300, #cbd5e1)" }}>—</span>}
                  </td>
                  <td style={{ padding: "13px 16px" }}>
                    {c.faturali ? (() => {
                      // Spec 0114 ek düzeltme: ihraç kayıtlı makina "İhraç Kayıtlı" pili taşır (seçim ve renk ihracKayitli.js'ten).
                      const tip = satisTipiSecimi(c);
                      const stil = satisTipiPilStili(tip);
                      return (
                        <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 8, background: stil.bg, color: stil.fg }}>
                          {tip}
                        </span>
                      );
                    })() : <span style={{ color: "var(--n300, #cbd5e1)" }}>—</span>}
                  </td>
                  {sut.faturaBedeli && paraTd(faturaBedeliOf(c), c.currency)}
                  {sut.fabrikaSatis && paraTd(parseMoney(c.fabrikaSatisBedeli), c.currency)}
                  {sut.komisyon && paraTd(parseMoney(c.komisyon), c.currency)}
                  {sut.extraKalip && paraTd(extraKalipMap.get(c.id) || 0, c.currency)}
                  <td style={{ padding: "13px 16px" }}>
                    <div style={{ display: "flex", gap: 6 }}>
                      {canDo(isCustomer ? "cust_edit" : "dealer_edit") && <Btn small variant="ghost" onClick={() => openEdit(c)}><Icon name="edit" size={12} /></Btn>}
                      {canDo(isCustomer ? "cust_delete" : "dealer_delete") && <Btn small variant="danger" onClick={() => del(c.id)}><Icon name="trash" size={12} /></Btn>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Pagination total={filtered.length} page={page} setPage={setPage} perPage={PER_PAGE} />
      </KartBolum>
      )}

      {detailView && (
        <CustomerDetailModal fiyatBaglami={fiyatBaglami}
          gorusmeler={gorusmeler} setGorusmeler={setGorusmeler}
          dosyalar={dosyalar} setDosyalar={setDosyalar} dosyaCevrimdisi={dosyaCevrimdisi}
          detailView={detailView} durumBaglami={durumBaglami} tamirHarita={tamirHarita}
          odakServisId={focusServiceId}
          odakKalipId={focusKalipId}
          odakGorusmeId={focusGorusmeId}
          odakTaksitId={focusTaksitId}
          odakOdemeId={focusOdemeId}
          odakNonce={focusNonce}
          onClose={() => { setDetailViewId(null); onDetailClosed?.(); }}
          onGoYedekParca={onGoYedekParca ? (id) => { setDetailViewId(null); onGoYedekParca(id); } : null}
          onSwitchMachine={setDetailViewId}
          onOpenEdit={openEdit}
          canDo={canDo}
          kasaHesaplari={kasaHesaplari} tahsilatHesapYetki={tahsilatHesapYetki} tahsilatHesapVarsayilan={tahsilatHesapVarsayilan} cekler={cekler} setCekler={setCekler} aktifKullanici={aktifKullanici} gununKurlari={rates} kurAlinamadi={ratesErr}
          onOpenAddForFirm={openAddForFirm}
          isCustomer={isCustomer}
          customers={customers} setCustomers={setCustomers}
          services={services} setServices={setServices}
          partSales={partSales} setPartSales={setPartSales}
          yedekParcaSatislar={yedekParcaSatislar} setYedekParcaSatislar={setYedekParcaSatislar}
          payments={payments} setPayments={setPayments}
          setStock={setStock} stock={stock || []}
          iadeler={iadeler} setIadeler={setIadeler} iadeHareketleri={iadeHareketleri} iadeKasa={iadeKasa}
          setPartStock={setPartStock} setPartStockLog={setPartStockLog} partStock={partStock} partStockLog={partStockLog}
          parts={parts} models={models} dealers={dealers} factory={factory}
          geoData={geoData} loadingGeo={loadingGeo}
          kdvRates={kdvRates} appSettings={appSettings}
          showToast={showToast}
          kalipDefs={kalipDefs} partTypeDefs={partTypeDefs} calisanlar={calisanlar}
          serverPermissions={serverPermissions}
        />
      )}

      {confirmId && (() => {
        const silinecek = customers.find(c => c.id === confirmId);
        const sayilar = musteriBagliSayilar(confirmId, { services, partSales, payments, yedekParcaSatislar, gorusmeler, dosyalar, iadeler });
        const ozet = bagliKayitOzeti(sayilar);
        const makinaVar = !!(silinecek?.model && (silinecek.serialNo || silinecek.seriNoBekliyor));
        return (
          <ConfirmDialog
            message={
              `"${silinecek?.name || ""}" ${delWord} Çöp Kutusu'na taşınacak. ` +
              (ozet ? `Birlikte taşınacak: ${ozet}. ` : "Bağlı kayıt yok. ") +
              (sayilar.tahsis > 0 ? `Bayinin bu makinaya tahsis ettiği ${sayilar.tahsis} yedek parça satışı silinmez, tahsis notu olarak kalır. ` : "") +
              (makinaVar ? "Makina, Makina Stoğu'na geri döner. " : "") +
              "Ayarlar'dan 30 gün içinde geri alabilirsiniz."
            }
            onConfirm={confirmDel}
            onCancel={() => setConfirmId(null)}
          />
        );
      })()}

      {dupWarn && (
        <ConfirmDialog
          confirmLabel="Yine de Kaydet" confirmIcon="check"
          message={<span style={{ display: "block", textAlign: "left", whiteSpace: "pre-line" }}>{
            `Benzer kayıt bulundu:\n${dupWarn.map(b => `• ${b.kayit.name}${b.kayit.model ? " · " + b.kayit.model : ""} — ${b.sebep}`).join("\n")}\n\nYine de yeni kayıt olarak kaydedilsin mi?`
          }</span>}
          onConfirm={() => { setDupWarn(null); doAdd(); }}
          onCancel={() => setDupWarn(null)}
        />
      )}

      {modal && (
        <CustomerAddEditForm
          modal={modal} form={form} setForm={setForm} save={save} cekler={cekler} iadeler={iadeler}
          onClose={() => { clearDraft(); setModal(null); if (returnDetailId != null) { setDetailViewId(returnDetailId); setReturnDetailId(null); } }}
          draftBar={<DraftRestoreBar draft={draft} onRestore={restoreDraft} onDiscard={discardDraft} />}
          stock={stock} models={models} kalipDefs={kalipDefs} parts={parts} partTypeDefs={partTypeDefs}
          dealers={dealers} factory={factory} kdvRates={kdvRates} payments={payments}
          krediKartiKomisyonlari={appSettings?.krediKartiKomisyonlari} appSettings={appSettings}
          geoData={geoData} loadingGeo={loadingGeo}
          addLabel={addLabel} entity={entity}
          giderYetki={giderYetki} uretimPartileri={uretimPartileri} durumBaglami={durumBaglami}
          kasaHesaplari={tahsilatHesapYetki ? kasaHesaplari : null} tahsilatHesapVarsayilan={tahsilatHesapYetki ? tahsilatHesapVarsayilan : null}
          gununKurlari={rates} kurAlinamadi={ratesErr}
        />
      )}
    </div>
  );
};
