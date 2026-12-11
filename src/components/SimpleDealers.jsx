import { useState, useMemo, useEffect } from "react";
import { DEFAULT_KDV_RATES } from "../lib/constants";
import { logAction, snapshotOnceki } from "../lib/audit";
import { useMailSender, MailComposeModal } from "./MailCompose";
import { grupKimlikleri, uid, bumpId, today, simdiYerel, fmtTR, fmtCur, parseMoney, isParcaBorcluAnlasmaliFirmaya, kalipBorcTarafi, altuntasParcaBedeli, withDeleted, benzerKayitBul, yedekParcaBedeli, isYedekParcaBorcluMu, satisUcretsizMi, UCRETSIZ_IBARESI, parcaAdi, aramaKelimeleri, kelimelerEslesir, tahsilEdilecekKdv , satisGelirTarihi } from "../lib/utils";
import { fiyatBaglamiKur } from "../lib/parcaFiyati";
import { makeCanDo } from "../lib/permissions";
import { kartTahsilEdildiMi } from "../lib/krediKarti";
import { YedekParcaSatisForm } from "./YedekParcaSatisForm";
import { PartSaleForm } from "./PartSaleForm";
import { kalipSatisiEkle } from "../lib/kalipSatisi";
import { yeniYedekParcaSatisCoklu } from "../lib/yedekParcaSatis";
import { yedekParcaGeriAl } from "../lib/yedekParcaStok";
import { bayiBagliSayilar, bayiBagliOzeti, yedekParcaBayiKaskad, yedekParcaBayininMi, bayiDosyasiMi } from "../lib/bayiKaskad";
import { useFilteredList } from "../hooks/useFilteredList";
import { usePagination } from "../hooks/usePagination";
import { Icon, Field, Input, EMAIL_RE, PHONE_RE, Btn, Modal, ConfirmDialog, Pagination, CountryCityFields, LockConflict, AtesRozeti } from "./ui";
import { Segment, HataMetni, KartBolum, BosDurum, Ipucu } from "./tasarim";
import { FABRIKA_AD_UYARISI } from "../lib/firmaKimligi";
import { useLock } from "../hooks/useLock";
import { useKilitListesi } from "../hooks/useKilitListesi";
import { DealerFilesSection } from "./DealerFilesSection";

export const SimpleDealers = ({ dealers, setDealers, factory, setFactory, geoData, loadingGeo, services = [], customers = [], setServices = null, setCustomers = null, dosyalar = [], setDosyalar = null, dosyaCevrimdisi = false, kdvRates = DEFAULT_KDV_RATES, initialFilter = "all", onGoCustomerDetail = null, showToast = () => {}, serverPermissions = null, canEditFactory = true, openDetailId = null, onOpenDetailConsumed = null, aktifKullanici = null,
  yedekParcaSatislar = [], setYedekParcaSatislar = null, parts = [], partStock = [], setPartStock = null, setPartStockLog = null, calisanlar = [], onGoYedekParca = null, partSales = [], setPartSales = null, krediKartiKomisyonlari = null, kalipDefs = [],
  // Spec 0063 R7, R8, R16: iki satış formunun tahsilat hesabı; App yalnız Kasa yetkisiyle doldurur, yoksa null (boş dizi değil).
  kasaHesaplari = null, tahsilatHesapVarsayilan = null,
  // Spec 0133 Karar 31: bayi detayının yedek parça formu da satış fiyatının tek yolundan okur.
  malzemeler = [], appSettings = null }) => {
  // Spec 0133 R10/3, Karar 32: satış fiyatının bağlamı ekranda bir kez kurulur, formlara yalnız bağlam iner.
  const fiyatBaglami = useMemo(() => fiyatBaglamiKur({ parts, malzemeler, fiyatAyarlari: appSettings?.fiyatAyarlari }), [parts, malzemeler, appSettings?.fiyatAyarlari]);
  const canDo = makeCanDo(serverPermissions, "dealerActions");
  // Spec 0007 R1/R11: "Bayi Aracılığıyla Kalıp Satışı" mevcut Extra Kalıp ekleme iznine bağlı (yeni izin yok).
  const canCust = makeCanDo(serverPermissions, "customerActions");
  const [kalipForm, setKalipForm] = useState(null);
  // Aynı Extra Kalıp formu; satış yapan firma bu bayi ön seçili, müşteri/makina formda seçilir (bayi alıcı değil, aracı).
  const openBayiKalipSatisi = (dealer) => setKalipForm({ customerId: "", kaliplar: [], currency: "TRY", tarih: today(), odendi: false,
    faturaTipi: "Faturalı Yurtiçi", satisFirma: dealer.name, satisFirmaAd: "", satisFirmaYetkili: "", satisFirmaTel: "", satisFirmaUlke: "", satisFirmaSehir: "" });
  const saveBayiKalipSatisi = () => {
    // Tek kayıt yolu (spec 0007 C2): müşteri detayındaki formla aynı kalipSatisiEkle.
    const r = kalipSatisiEkle(kalipForm, { customers, setPartSales, setCustomers, uid, simdi: simdiYerel, bugun: today(), kkAyar: krediKartiKomisyonlari, kdvRates });
    if (r.hata) { showToast(r.hata, "err"); return; }
    logAction({ serverPermissions, action: "olusturuldu", entity: "kalip_satisi", entityId: r.kayitlar[0]?.id, entityName: r.musteri.name, detail: { adet: r.kayitlar.length, satisFirma: kalipForm.satisFirma } });
    showToast(`${r.kayitlar.length > 1 ? `${r.kayitlar.length} kalıp` : "Kalıp"} ${kalipForm.satisFirma} aracılığıyla ${r.musteri.name} müşterisine kaydedildi.`);
    setKalipForm(null);
  };
  const [ypForm, setYpForm] = useState(null); // yedek parça satışı formu (bu bayi alıcı seçili)
  const openAddYedekParca = (dealer) => {
    if (!canDo("dealer_yedek_parca_add")) return;
    setYpForm({ aliciTipi: "bayi", dealerId: dealer.id, musteriId: "", satirlar: [{ partId: "", miktar: "", birimFiyat: "" }], currency: "TRY", tarih: today(), faturaTipi: "Faturalı Yurtiçi", odendi: false });
  };
  const saveYedekParca = () => {
    const r = yeniYedekParcaSatisCoklu(ypForm, { setYedekParcaSatislar, setPartStock, setPartStockLog, partStock, ayar: krediKartiKomisyonlari, kdvRates });
    if (!r.ok) { showToast(r.hata, "err"); return; }
    const bayiAd = dealers.find(d => d.id === Number(ypForm.dealerId))?.name;
    r.ids.forEach(id => logAction({ serverPermissions, action: "olusturuldu", entity: "yedek_parca_satis", entityId: id, entityName: bayiAd }));
    showToast(r.n > 1 ? `${r.n} yedek parça satışı kaydedildi, stoktan düşüldü.` : "Yedek parça satışı kaydedildi, stoktan düşüldü.");
    setYpForm(null);
  };

  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [confirmId, setConfirmId] = useState(null);
  const [dupWarn, setDupWarn] = useState(null); // benzer bayi uyarısı: [{ kayit, sebep }]
  // Spec 0128 R1–R3: silme onay anında bayinin ve alıcısı bu bayi olan yedek parça satışlarının (partileriyle) kilidine bakar.
  const { kilitliIse } = useKilitListesi(aktifKullanici);
  const [detailView, setDetailView] = useState(null); // tıklanan bayinin tüm bilgileri
  const { lockLoading: dealerLockLoading, lockConflict: dealerLock, forceAcquire: forceDealerLock } = useLock("dealer", modal?.edit?.id ?? null);
  // Bayi DETAY görünümü de kilitlenir (dosya ekleme burada) — müşteri detayıyla aynı davranış:
  // biri açıkken başkası aynı bayiyi açamaz (dolayısıyla eş zamanlı dosya eklenemez).
  const { lockConflict: dealerDetailLock, forceAcquire: forceDealerDetailLock } = useLock("dealer", detailView?._isFactory ? null : (detailView?.id ?? null));
  const [dealerFilter, setDealerFilter] = useState(initialFilter); // all | bayi | anlasmali | borclu
  // Genel aramadan gelen derin bağlantı: belirli bayinin detayını doğrudan aç
  useEffect(() => {
    if (openDetailId == null) return;
    const d = dealers.find(x => x.id === openDetailId);
    if (d) setDetailView(d);
    onOpenDetailConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openDetailId, dealers]);
  useEffect(() => { setDealerFilter(initialFilter); }, [initialFilter]);
  const factoryName = factory?.name || "Altuntaş Makina";

  // Anlaşmalı servis firmalarının üstlendiği ödenmemiş parça borcu — firma adına göre gruplanır
  // (Karar: Seçenek A — parça ücreti gerçek bir Altuntaş satışı ama borçlusu müşteri değil bu firma)
  const borcMap = useMemo(() => {
    const map = {};
    const ensure = (name) => (map[name] = map[name] || { byCur: {}, kdvByCur: {}, records: [], ypRecords: [], kalipRecords: [] });
    services.forEach(s => {
      if (!isParcaBorcluAnlasmaliFirmaya(s, factoryName)) return;
      const name = s.islemFirma;
      const m = ensure(name);
      const curK = s.parcaCurrency || s.currency || "TRY";
      const tutar = altuntasParcaBedeli(s);
      const kdv = tahsilEdilecekKdv(s.faturaTipi, tutar, satisGelirTarihi(s, s.date), kdvRates, s);
      m.byCur[curK] = (m.byCur[curK] || 0) + tutar;
      m.kdvByCur[curK] = (m.kdvByCur[curK] || 0) + kdv;
      m.records.push(s);
    });
    // Bayiye yapılan ödenmemiş yedek parça (kargo) satışları da bayinin borcu (bayi adına göre gruplanır)
    (yedekParcaSatislar || []).forEach(s => {
      if (s.aliciTipi === "musteri" || !isYedekParcaBorcluMu(s)) return;
      const bayi = (dealers || []).find(d => d.id === Number(s.dealerId));
      if (!bayi?.name) return;
      const m = ensure(bayi.name);
      const curK = s.currency || "TRY";
      const bedel = yedekParcaBedeli(s);
      const kdv = tahsilEdilecekKdv(s.faturaTipi, bedel, satisGelirTarihi(s, s.tarih), kdvRates, s);
      m.byCur[curK] = (m.byCur[curK] || 0) + bedel;
      m.kdvByCur[curK] = (m.kdvByCur[curK] || 0) + kdv;
      m.ypRecords.push(s);
    });
    // Bayinin/firmanın sattığı (satisFirma) ödenmemiş Extra Kalıp bedeli de o firmanın borcu.
    // Spec 0007: tek kaynak kalipBorcTarafi. Yalnız bayi tarafı buraya düşer; "Diğer" dış firma bayi değildir (Anasayfa
    // Borçlu Bayi/Servis ve aylık raporda görünür), fabrika/boş satış müşterinin borcudur, ücretsiz kalıp borç değildir.
    (partSales || []).forEach(p => {
      const taraf = kalipBorcTarafi(p, factoryName);
      if (taraf?.tip !== "bayi") return;
      const m = ensure(taraf.ad);
      const curK = p.currency || "TRY";
      const tutar = parseMoney(p.ucret);
      const kdv = p.ucretsizMi ? 0 : tahsilEdilecekKdv(p.faturaTipi, tutar, satisGelirTarihi(p, p.tarih), kdvRates, p);
      m.byCur[curK] = (m.byCur[curK] || 0) + tutar;
      m.kdvByCur[curK] = (m.kdvByCur[curK] || 0) + kdv;
      m.kalipRecords.push(p);
    });
    return map;
  }, [services, factoryName, kdvRates, yedekParcaSatislar, dealers, partSales]);
  const dealerHasDebt = (d) => !!(borcMap[d.name] && Object.values(borcMap[d.name].byCur).some(v => v > 0));

  // Detay modalı için TEK genel arama: servis + yedek parça + kalıp geçmişini birlikte filtreler
  // (eski bölüm-içi ayrı arama kutuları kaldırıldı).
  const [dealerDetaySearch, setDealerDetaySearch] = useState("");
  const [dosyaOdak, setDosyaOdak] = useState(null); // { refType:"servis", refId } — servis kartındaki ataş rozetine tıklayınca
  useEffect(() => { setDealerDetaySearch(""); setDosyaOdak(null); }, [detailView]);
  // Servis kartındaki ataş rozeti adedi: servise bağlı dosyalar (sahibi bayi VEYA müşteri olabilir;
  // servis kimliği benzersiz olduğu için sahipten bağımsız sayılır).
  const dosyaAdet = (refType, refId) => dosyalar.filter(d => !d.deletedAt && d.refType === refType && d.refId === refId).length;

  const dealerServices = useMemo(() => {
    if (!detailView?.anlasmaliServisMi) return [];
    return services
      .filter(s => !s.deletedAt && s.islemFirma === detailView.name)
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [services, detailView]);

  const dealerSvcFiltered = useMemo(() => {
    const kelimeler = aramaKelimeleri(dealerDetaySearch); // spec 0149
    if (!kelimeler.length) return dealerServices;
    return dealerServices.filter(s => {
      const cust = customers.find(c => c.id === s.customerId);
      return kelimelerEslesir(kelimeler, [cust?.name, s.type, s.repairPlace, s.tech, s.date]);
    });
  }, [dealerServices, dealerDetaySearch, customers]);

  const { page: svcPage, setPage: setSvcPage, paged: svcPaged } = usePagination(dealerSvcFiltered, 5);

  // Bu bayiye yapılan yedek parça (kargo) satışları — "Yedek Parça Geçmişi" bölümü (servis geçmişi gibi)
  const dealerYedekParca = useMemo(() => {
    if (!detailView || detailView._isFactory) return [];
    return (yedekParcaSatislar || [])
      .filter(s => !s.deletedAt && s.aliciTipi !== "musteri" && Number(s.dealerId) === detailView.id)
      .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || ""));
  }, [yedekParcaSatislar, detailView]);
  // Dosya bağlama hedefleri: toplu satış (aynı batchId) TEK seçenek (id = birincil kayıt).
  const dealerYedekKargoDosyaHedefleri = useMemo(() => {
    const m = new Map();
    for (const s of dealerYedekParca) { const k = s.batchId != null ? "b:" + s.batchId : "s:" + s.id; if (!m.has(k)) m.set(k, []); m.get(k).push(s); }
    return [...m.values()].map(g => ({ id: g[0].id, ad: g.map(s => `${parcaAdi((parts || []).find(p => String(p.id) === String(s.partId))) || "yedek parça"} ×${s.miktar}`).join(", ") }));
  }, [dealerYedekParca, parts]);
  const dealerYpFiltered = useMemo(() => {
    const kelimeler = aramaKelimeleri(dealerDetaySearch); // spec 0149
    if (!kelimeler.length) return dealerYedekParca;
    return dealerYedekParca.filter(s => {
      const part = (parts || []).find(p => String(p.id) === String(s.partId));
      return kelimelerEslesir(kelimeler, [parcaAdi(part), s.kargoTakipNo, s.kargoFirma, s.kargoDurum, s.tarih]);
    });
  }, [dealerYedekParca, dealerDetaySearch, parts]);
  const { page: ypPage, setPage: setYpPage, paged: ypPaged } = usePagination(dealerYpFiltered, 5);

  // Bu bayinin/anlaşmalı servisin SATTIĞI Extra Kalıplar (satisFirma = bu firma adı) — "Sattığı Kalıplar" bölümü
  const dealerKaliplar = useMemo(() => {
    if (!detailView || detailView._isFactory) return [];
    return (partSales || [])
      .filter(p => !p.deletedAt && p.tur === "Kalıp" && p.satisFirma === detailView.name)
      .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || ""));
  }, [partSales, detailView]);
  const dealerKalipFiltered = useMemo(() => {
    const kelimeler = aramaKelimeleri(dealerDetaySearch); // spec 0149
    if (!kelimeler.length) return dealerKaliplar;
    return dealerKaliplar.filter(p => {
      const cust = customers.find(c => c.id === p.customerId);
      return kelimelerEslesir(kelimeler, [cust?.name, p.ad, p.olcu, p.tarih]);
    });
  }, [dealerKaliplar, dealerDetaySearch, customers]);
  const { page: kalipPage, setPage: setKalipPage, paged: kalipPaged } = usePagination(dealerKalipFiltered, 5);

  const { search, setSearch, page, setPage, filtered, paged, perPage: PER_PAGE } = useFilteredList(dealers, {
    searchFields: ["name", "city", "contact", "country"],
    filterFn: d => {
      if (dealerFilter === "bayi") return d.bayiMi !== false;
      if (dealerFilter === "anlasmali") return !!d.anlasmaliServisMi;
      if (dealerFilter === "borclu") return dealerHasDebt(d);
      return true;
    },
  });

  const openAdd  = () => { setForm({ name: "", contact: "", phone: "", email: "", adres: "", country: "Türkiye", city: "", note: "", bayiMi: true, anlasmaliServisMi: false }); setModal("add"); };
  const openEdit = d => { setForm({ bayiMi: true, anlasmaliServisMi: false, ...d }); setModal({ edit: d }); };
  const openFactoryEdit = () => { setForm({ ...factory }); setModal("factory"); };
  // Yeni bayi ekleme gövdesi: save() mükerrer kontrolünden veya uyarı diyaloğundan çağrılır
  const doAddDealer = () => {
    bumpId(dealers); const nid = uid(); setDealers(p => p.some(d => d.id === nid) ? p : [{ ...form, id: nid }, ...p]);
    logAction({ serverPermissions, action: "olusturuldu", entity: "bayi", entityId: nid, entityName: form.name });
    showToast("Bayi kaydedildi.");
    setModal(null);
  };
  const save = () => {
    if (modal === "factory") {
      const oldName = factory?.name;
      const newName = (form.name || "").trim() || oldName;
      // Spec 0166 R18: ölü ad geçmişi kalktı (sütunu yoktu, hiç kaydedilmiyordu). Kimlik geçmişi bu formda düzenlenmez; açılıştan
      // sonra Ayarlar'da değişmiş olabileceği için güncel değer korunur.
      setFactory(p => ({ ...form, kimlikGecmisi: p?.kimlikGecmisi, name: newName }));
      if (oldName && newName && oldName !== newName) {
        setCustomers?.(p => p.map(c => {
          const satisYapanEsleser = c.satisYapan === oldName;
          const prevOwnerEsleser = c.prevOwners?.some(o => o.satisYapan === oldName);
          if (!satisYapanEsleser && !prevOwnerEsleser) return c;
          return {
            ...c,
            satisYapan: satisYapanEsleser ? newName : c.satisYapan,
            prevOwners: prevOwnerEsleser ? c.prevOwners.map(o => o.satisYapan === oldName ? { ...o, satisYapan: newName } : o) : c.prevOwners,
          };
        }));
        setServices?.(p => p.map(s => s.islemFirma === oldName ? { ...s, islemFirma: newName } : s));
        showToast(`Fabrika adı güncellendi. "${oldName}" geçmiş kayıtlarda da değiştirildi.`);
      } else {
        showToast("Fabrika bilgileri düzenlendi.");
      }
    }
    else {
      if (modal !== "factory" && !form.bayiMi && !form.anlasmaliServisMi) { showToast("En az biri seçili olmalı: Bayi veya Anlaşmalı Servis.", "err"); return; }
      if (modal === "add") {
        // Mükerrer kontrol: aynı isim veya aynı telefon varsa önce uyar
        const benzerler = benzerKayitBul(dealers, { name: form.name, phone: form.phone });
        if (benzerler.length > 0) { setDupWarn(benzerler.slice(0, 3)); return; }
        doAddDealer();
        return;
      } else {
        const oldName = modal.edit?.name;
        const newName = form.name;
        setDealers(p => p.map(d => d.id === form.id ? form : d));
        logAction({ serverPermissions, action: "duzenlendi", entity: "bayi", entityId: form.id, entityName: newName, detail: { onceki: snapshotOnceki(modal?.edit) } });
        // Firma adı düzeltildiyse (yazım hatası vb.), bu adı referans alan eski servis/müşteri kayıtlarını
        // da güncelle — yoksa borç takibi, zaman çizelgesi ve "Satış Yapan" kırılımları eski/yeni isim
        // arasında bölünür (örn. bayi borçluyken adı düzeltilince borcu kaybolmuş gibi görünür).
        if (oldName && newName && oldName !== newName) {
          setServices?.(p => p.map(s => s.islemFirma === oldName ? { ...s, islemFirma: newName } : s));
          // Spec 0006 R19: bayiyi satış yapan firma olarak taşıyan Extra Kalıp satışları (bayi alacağı adla eşleşir).
          setPartSales?.(p => p.map(ps => ps.satisFirma === oldName ? { ...ps, satisFirma: newName } : ps));
          setCustomers?.(p => p.map(c => {
            const satisYapanEsleser = c.satisYapan === oldName;
            const prevOwnerEsleser = c.prevOwners?.some(o => o.satisYapan === oldName);
            if (!satisYapanEsleser && !prevOwnerEsleser) return c;
            return {
              ...c,
              satisYapan: satisYapanEsleser ? newName : c.satisYapan,
              prevOwners: prevOwnerEsleser ? c.prevOwners.map(o => o.satisYapan === oldName ? { ...o, satisYapan: newName } : o) : c.prevOwners,
            };
          }));
          showToast(`Bayi bilgileri düzenlendi. "${oldName}" adı geçmiş kayıtlarda da güncellendi.`);
        } else {
          showToast("Bayi bilgileri düzenlendi.");
        }
      }
    }
    setModal(null);
  };
  const confirmDel = () => {
    const d = dealers.find(x => x.id === confirmId);
    const ypIdleri = [...new Set((yedekParcaSatislar || []).filter(s => !s.deletedAt && yedekParcaBayininMi(s, confirmId)).flatMap(s => grupKimlikleri(yedekParcaSatislar, s.id)))];
    if (kilitliIse("dealer", confirmId, d?.name, showToast) || kilitliIse("yedek_parca", ypIdleri, d?.name, showToast)) { setConfirmId(null); return; }
    // Bayi silme kaskadı (lib/bayiKaskad.js): alıcısı bu bayi olan yedek parça satışları (parçalar
    // stoğa iade, tahsisleri satışla birlikte) ve bayi dosyaları AYNI damgayla çöpe — Çöp Kutusu
    // "geri al / kalıcı sil" aynı damgayla birlikte işler. Adla bağlı tarihçe (servis işlem firması) kalır.
    const ts = new Date().toISOString();
    setDealers(p => withDeleted(p, x => x.id === confirmId, ts));
    if (setYedekParcaSatislar) {
      yedekParcaSatislar.filter(s => !s.deletedAt && yedekParcaBayininMi(s, confirmId))
        .forEach(s => yedekParcaGeriAl(s.id, setPartStock, setPartStockLog));
      setYedekParcaSatislar(p => yedekParcaBayiKaskad(p, confirmId, ts));
    }
    if (setDosyalar) setDosyalar(p => withDeleted(p, x => bayiDosyasiMi(x, confirmId) && !x.deletedAt, ts));
    setConfirmId(null);
    logAction({ serverPermissions, action: "silindi", entity: "bayi", entityId: confirmId, entityName: d?.name });
    showToast("Bayi silindi.");
  };

  // ── E-posta gönder (bayiye) — içerik tamamen serbest, birden fazla ek dosya isteğe bağlı manuel seçilir ──
  // Ortak e-posta hook'u (durum + gönderim). Bayi maili ek dosya taşıyabilir (attachments).
  const { mailDraft, setMailDraft, mailSendState, setMailSendState, sendMail } = useMailSender(serverPermissions);
  const MAX_ATTACHMENT_MB = 15; // her dosya için ayrı ayrı geçerli sınır
  const MAX_TOTAL_ATTACHMENT_MB = 20; // tüm eklerin toplamı için sınır — SMTP sunucuları genelde toplam mesaj boyutuna da sınır koyar
  const openMailDealer = (d) => {
    setMailDraft({ to: d.email || "", subject: "", text: "", attachments: [] });
    setMailSendState({ state: "idle", error: null });
  };
  const onPickAttachment = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    const tooBig = files.find(f => f.size > MAX_ATTACHMENT_MB * 1024 * 1024);
    if (tooBig) {
      setMailSendState({ state: "error", error: `"${tooBig.name}" çok büyük (her dosya için en fazla ${MAX_ATTACHMENT_MB} MB).` });
      return;
    }
    const existingTotal = (mailDraft?.attachments || []).reduce((s, a) => s + (a.size || 0), 0);
    const newTotal = files.reduce((s, f) => s + f.size, 0);
    if (existingTotal + newTotal > MAX_TOTAL_ATTACHMENT_MB * 1024 * 1024) {
      setMailSendState({ state: "error", error: `Tüm eklerin toplamı ${MAX_TOTAL_ATTACHMENT_MB} MB'ı aşamaz.` });
      return;
    }
    const picked = await Promise.all(files.map(async (file) => {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return { name: file.name, base64: window.btoa(binary), mime: file.type || "application/octet-stream", size: file.size };
    }));
    setMailDraft(p => ({ ...p, attachments: [...(p.attachments || []), ...picked] }));
  };
  const removeAttachment = (idx) => setMailDraft(p => ({ ...p, attachments: p.attachments.filter((_, i) => i !== idx) }));
  // Tarayıcı/Electron sekmesinde doğrudan açılabilen türler (resim, PDF, metin) için önizleme — diğerleri
  // (Word/Excel gibi) zaten yeni pencerede görüntülenemiyor, o yüzden buton sadece bunlarda gösterilir.
  const isPreviewableMime = (mime) => /^(image\/|application\/pdf|text\/)/.test(mime || "");
  const previewAttachment = (att) => {
    if (!att?.base64) return;
    const byteChars = window.atob(att.base64);
    const bytes = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
    const blob = new Blob([bytes], { type: att.mime || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const sendMailDraft = async () => {
    const res = await sendMail({
      to: mailDraft.to, subject: mailDraft.subject, text: mailDraft.text,
      attachments: (mailDraft.attachments || []).map(a => ({ filename: a.name, contentBase64: a.base64, mimeType: a.mime })),
      type: "bayi",
    });
    if (res?.ok) showToast("E-posta gönderildi.");
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--n900, #0f172a)" }}>Bayiler</h2>
        {canDo("dealer_add") && <Btn onClick={openAdd}><Icon name="plus" size={14} /> Bayi/Servis Ekle</Btn>}
      </div>
      <div style={{ marginBottom: 12 }}>
        {/* Spec 0014: sözlükteki segmentli seçici (düğme kipi, içerik genişliği, sayı rozeti). */}
        <Segment kip="dugme" genislik="icerik" ariaLabel="Bayi süzgeci" value={dealerFilter} onChange={v => { setDealerFilter(v); setPage(1); }}
          options={[
            { value: "all", label: "Tümü", sayi: dealers.length },
            { value: "bayi", label: "Bayiler", sayi: dealers.filter(d => d.bayiMi !== false).length },
            { value: "anlasmali", label: "Anlaşmalı Servisler", sayi: dealers.filter(d => d.anlasmaliServisMi).length },
            { value: "borclu", label: "Borçlu", sayi: dealers.filter(dealerHasDebt).length },
          ]} />
      </div>
      <div style={{ position: "relative", marginBottom: 16 }}>
        <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={15} /></span>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Bayi ara..."
          style={{ padding: "9px 12px 9px 36px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, width: "100%", boxSizing: "border-box", fontSize: 14, background: "var(--n100, #f8fafc)", outline: "none" }} />
      </div>
      {filtered.length === 0 ? <BosDurum testId="bos-bayiler" baslik="Bayi bulunamadı." /> : (
      <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--n100, #f8fafc)" }}>
              {["Firma", "İletişim", "Telefon", "Ülke / Şehir", ""].map(h => (
                <th key={h} style={{ padding: "12px 16px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "var(--n600, #475569)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Fabrika — her zaman en üstte, sadece sunucu PC'de düzenlenebilir, silinemez */}
            <tr style={{ borderBottom: "2px solid var(--grnBg3, #d1fae5)", background: "var(--grnBg, #f0fdf4)" }}>
              <td style={{ padding: "13px 16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontWeight: 800, fontSize: 14, color: "var(--grn800, #065f46)", cursor: "pointer", textDecoration: "underline", textDecorationColor: "var(--grnBr2, #6ee7b7)" }}
                    onClick={() => setDetailView({ ...(factory || {}), name: factory?.name || "Altuntaş Makina", _isFactory: true })} title="Fabrika bilgilerini görüntüle">
                    {factory?.name || "Altuntaş Makina"}
                  </span>
                  <span style={{ fontSize: 10, fontWeight: 800, background: "#10b981", color: "#fff", borderRadius: 6, padding: "2px 8px", letterSpacing: .5 }}>FABRİKA</span>
                </div>
                {factory?.adres && <div style={{ fontSize: 11, color: "var(--emerald2, #047857)", marginTop: 3 }}>{factory.adres}</div>}
              </td>
              <td style={{ padding: "13px 16px", fontSize: 13, color: "var(--grn800, #065f46)" }}>{factory?.contact || "—"}</td>
              <td style={{ padding: "13px 16px", fontSize: 13, color: "var(--grn800, #065f46)" }}>{factory?.phone || "—"}</td>
              <td style={{ padding: "13px 16px", fontSize: 13, color: "var(--grn800, #065f46)" }}>{factory?.country && factory?.city ? `${factory.country} / ${factory.city}` : factory?.country || "Türkiye"}</td>
              <td style={{ padding: "13px 16px" }}>
                {canEditFactory && <Btn small variant="ghost" onClick={openFactoryEdit}><Icon name="edit" size={12} /></Btn>}
              </td>
            </tr>
            {paged.map(d => (
              <tr key={d.id} style={{ borderBottom: "1px solid var(--n150, #f1f5f9)", cursor: "pointer" }}
                onClick={() => setDetailView(d)} title="Tüm bilgileri görüntüle"
                onMouseEnter={e => e.currentTarget.style.background = "var(--n100, #f8fafc)"}
                onMouseLeave={e => e.currentTarget.style.background = ""}>
                <td style={{ padding: "13px 16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 14, textDecoration: "underline", textDecorationColor: "var(--n200, #e2e8f0)" }}>{d.name}</span>
                    {d.bayiMi !== false && <span style={{ fontSize: 9, fontWeight: 800, background: "var(--blu500, #3b82f6)", color: "#fff", borderRadius: 6, padding: "2px 7px", letterSpacing: .3 }}>BAYİ</span>}
                    {d.anlasmaliServisMi && <span style={{ fontSize: 9, fontWeight: 800, background: "#f59e0b", color: "#fff", borderRadius: 6, padding: "2px 7px", letterSpacing: .3 }}>ANLAŞMALI SERVİS</span>}
                    {dealerHasDebt(d) && (
                      <span style={{ fontSize: 9, fontWeight: 800, background: "var(--red600, #dc2626)", color: "#fff", borderRadius: 6, padding: "2px 7px", letterSpacing: .3 }}>
                        BORÇLU: {Object.entries(borcMap[d.name].byCur).filter(([, v]) => v > 0).map(([k, v]) => fmtCur(v, k)).join(" + ")}
                      </span>
                    )}
                  </div>
                  {d.adres && <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)", marginTop: 3, maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.adres}</div>}
                </td>
                <td style={{ padding: "13px 16px", fontSize: 13, color: "var(--n600, #475569)" }}>{d.contact || "—"}</td>
                <td style={{ padding: "13px 16px", fontSize: 13, color: "var(--n600, #475569)" }}>{d.phone || "—"}</td>
                <td style={{ padding: "13px 16px", fontSize: 13 }}>{d.country && d.city ? `${d.country} / ${d.city}` : d.city || d.country || "—"}</td>
                <td style={{ padding: "13px 16px" }} onClick={e => e.stopPropagation()}>
                  <div style={{ display: "flex", gap: 6 }}>
                    {canDo("dealer_edit") && <Btn small variant="ghost" onClick={() => openEdit(d)}><Icon name="edit" size={12} /></Btn>}
                    {canDo("dealer_delete") && <Btn small variant="danger" onClick={() => setConfirmId(d.id)}><Icon name="trash" size={12} /></Btn>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination total={filtered.length} page={page} setPage={setPage} perPage={PER_PAGE} />
      </KartBolum>
      )}

      {/* Bayi detay görüntüleme */}
      {detailView && (
        <Modal title={detailView.name || "Bayi"} onClose={() => setDetailView(null)}
          // Spec 0007 R16 (AC-19/20): dar varyant dört eylem butonunu (etiketler kısaltılmadan) tek satırda taşıyacak genişlikte.
          maxWidth={(!detailView._isFactory && (detailView.anlasmaliServisMi || dealerYedekParca.length > 0 || dealerKaliplar.length > 0)) ? 1040 : 760}>
          {dealerDetailLock ? (
            <LockConflict lockedBy={dealerDetailLock.lockedBy} lockedAt={dealerDetailLock.lockedAt}
              onForce={forceDealerDetailLock} onCancel={() => setDetailView(null)} />
          ) : (<>
          {detailView._isFactory && (
            <div style={{ background: "var(--grnBg, #f0fdf4)", border: "1px solid var(--grnBr, #bbf7d0)", borderRadius: 10, padding: "8px 14px", marginBottom: 14, fontSize: 12, fontWeight: 700, color: "var(--grn800, #065f46)" }}>
              🏭 FABRİKA — Ana üretici
            </div>
          )}
          {!detailView._isFactory && detailView.anlasmaliServisMi && (
            <div style={{ background: "var(--ambBg, #fffbeb)", border: "1px solid var(--ambBr, #fde68a)", borderRadius: 10, padding: "8px 14px", marginBottom: 14, fontSize: 12, fontWeight: 700, color: "var(--amb800, #92400e)" }}>
              {detailView.bayiMi !== false ? "BAYİ (Aynı zamanda Anlaşmalı Servis)" : "ANLAŞMALI SERVİS"}
            </div>
          )}
          {(() => {
          const isServisli = !detailView._isFactory && detailView.anlasmaliServisMi;
          // İki-kolonlu düzen: sağ kolonda içerik (servis / yedek parça / kalıp geçmişi) olan HER durumda.
          // Böylece servis kaydı olmayan saf bayi de aynı düzende görünür (tek-kolon "karışık" görünüm kalkar).
          const saginIcerigi = isServisli || (!detailView._isFactory && (dealerYedekParca.length > 0 || dealerKaliplar.length > 0));
          const debtBox = (!detailView._isFactory && dealerHasDebt(detailView)) ? (
            <div style={{ background: "var(--redBg, #fef2f2)", border: "1px solid var(--redBr, #fecaca)", borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
              <div style={{ fontSize: 11, color: "var(--red800, #991b1b)", fontWeight: 800, letterSpacing: .5, marginBottom: 4, textTransform: "uppercase" }}>Ödenmemiş Parça Borcu</div>
              {Object.entries(borcMap[detailView.name].byCur).filter(([, v]) => v > 0).map(([k, v]) => (
                <div key={k} style={{ fontSize: 20, fontWeight: 800, color: "var(--red600, #dc2626)" }}>{fmtCur(v, k)}</div>
              ))}
              {Object.entries(borcMap[detailView.name].kdvByCur).filter(([, v]) => v > 0).map(([k, v]) => (
                <div key={k} style={{ fontSize: 11.5, color: "var(--teal, #0d9488)", fontWeight: 700, marginTop: 3 }}>KDV: {fmtCur(v, k)}</div>
              ))}
              {Object.entries(borcMap[detailView.name].byCur).filter(([k, v]) => v > 0 && (borcMap[detailView.name].kdvByCur[k] || 0) > 0).map(([k, v]) => (
                <div key={"kdvd" + k} style={{ fontSize: 12.5, color: "var(--red700, #b91c1c)", fontWeight: 800, marginTop: 4 }}>
                  KDV dahil toplam: {fmtCur(v + (borcMap[detailView.name].kdvByCur[k] || 0), k)}
                </div>
              ))}
              <div style={{ marginTop: 8 }}>
                {borcMap[detailView.name].records.map(s => {
                  const cur = s.parcaCurrency || s.currency;
                  const tutar = altuntasParcaBedeli(s);
                  const kdv = tahsilEdilecekKdv(s.faturaTipi, tutar, satisGelirTarihi(s, s.date), kdvRates, s);
                  return (
                    <div key={s.id} style={{ borderTop: "1px solid var(--redBg2, #fee2e2)", padding: "6px 0" }}>
                      <div
                        onClick={() => { if (onGoCustomerDetail) { setDetailView(null); onGoCustomerDetail(s.customerId, { servisId: s.id }); } }}
                        title={onGoCustomerDetail ? "Bu servis olayına git" : undefined}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, cursor: onGoCustomerDetail ? "pointer" : "default" }}>
                        <span style={{ color: "var(--red900, #7f1d1d)", fontWeight: 600, textDecoration: onGoCustomerDetail ? "underline" : "none", textDecorationColor: "var(--redBr, #fecaca)" }}>
                          {customers.find(c => c.id === s.customerId)?.name || "—"} · {fmtTR(s.date)}
                        </span>
                        <span style={{ fontWeight: 700, color: "var(--red600, #dc2626)" }}>{fmtCur(tutar, cur)}</span>
                      </div>
                      {kdv > 0 && <div style={{ textAlign: "right", fontSize: 11, color: "var(--n500, #64748b)", marginTop: 1 }}>KDV dahil: {fmtCur(tutar + kdv, cur)}</div>}
                    </div>
                  );
                })}
                {(borcMap[detailView.name].ypRecords || []).map(s => {
                  const bedel = yedekParcaBedeli(s);
                  const kdv = tahsilEdilecekKdv(s.faturaTipi, bedel, satisGelirTarihi(s, s.tarih), kdvRates, s);
                  return (
                    <div key={"yp" + s.id} style={{ borderTop: "1px solid var(--redBg2, #fee2e2)", padding: "6px 0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
                        <span style={{ color: "var(--red900, #7f1d1d)", fontWeight: 600 }}>
                          📦 {parcaAdi((parts || []).find(p => String(p.id) === String(s.partId))) || "Yedek parça"} ×{s.miktar} · {fmtTR(s.tarih)}
                        </span>
                        <span style={{ fontWeight: 700, color: "var(--red600, #dc2626)" }}>{fmtCur(bedel, s.currency)}</span>
                      </div>
                      {kdv > 0 && <div style={{ textAlign: "right", fontSize: 11, color: "var(--n500, #64748b)", marginTop: 1 }}>KDV dahil: {fmtCur(bedel + kdv, s.currency)}</div>}
                    </div>
                  );
                })}
                {(borcMap[detailView.name].kalipRecords || []).map(p => {
                  const tutar = parseMoney(p.ucret);
                  const kdv = p.ucretsizMi ? 0 : tahsilEdilecekKdv(p.faturaTipi, tutar, satisGelirTarihi(p, p.tarih), kdvRates, p);
                  return (
                    <div key={"kl" + p.id} style={{ borderTop: "1px solid var(--redBg2, #fee2e2)", padding: "6px 0" }}>
                      <div
                        onClick={() => { if (onGoCustomerDetail) { setDetailView(null); onGoCustomerDetail(p.customerId, { kalipId: p.id }); } }}
                        title={onGoCustomerDetail ? "Bu Extra Kalıp olayına git" : undefined}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, cursor: onGoCustomerDetail ? "pointer" : "default" }}>
                        <span style={{ color: "var(--red900, #7f1d1d)", fontWeight: 600, textDecoration: onGoCustomerDetail ? "underline" : "none", textDecorationColor: "var(--redBr, #fecaca)" }}>
                          {p.ad || "Kalıp"}{p.olcu ? ` (${p.olcu})` : ""} · {customers.find(c => c.id === p.customerId)?.name || "—"} · {fmtTR(p.tarih)}
                        </span>
                        <span style={{ fontWeight: 700, color: "var(--red600, #dc2626)" }}>{fmtCur(tutar, p.currency)}</span>
                      </div>
                      {kdv > 0 && <div style={{ textAlign: "right", fontSize: 11, color: "var(--n500, #64748b)", marginTop: 1 }}>KDV dahil: {fmtCur(tutar + kdv, p.currency)}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null;
          const infoGrid = (
            <div style={{ display: "grid", gridTemplateColumns: saginIcerigi ? "1fr" : "1fr 1fr", gap: 12, marginBottom: saginIcerigi ? 0 : 16 }}>
              {[
                ["İletişim Kişisi", detailView.contact],
                ["Telefon", detailView.phone],
                ["E-posta", detailView.email],
                ["Adres", detailView.adres],
                ["Şehir / Ülke", [detailView.city, detailView.country].filter(Boolean).join(" / ")],
                ["Not", detailView.note],
              ].filter(([, v]) => v).map(([k, v]) => (
                <div key={k} style={{ background: "var(--n100, #f8fafc)", borderRadius: 10, padding: "10px 14px" }}>
                  <div style={{ fontSize: 10, color: "var(--n400, #94a3b8)", fontWeight: 700, letterSpacing: .5, marginBottom: 3, textTransform: "uppercase" }}>{k}</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--n900, #0f172a)" }}>{v}</div>
                </div>
              ))}
            </div>
          );
          // Sağ kolonun tepesinde tek genel arama — servis + yedek parça + kalıp geçmişini birlikte süzer.
          const genelArama = (
            <div style={{ position: "relative", marginBottom: 14 }}>
              <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={15} /></span>
              <input value={dealerDetaySearch}
                onChange={e => { setDealerDetaySearch(e.target.value); setSvcPage(1); setYpPage(1); setKalipPage(1); }}
                placeholder="Servis, yedek parça veya kalıp ara..."
                style={{ width: "100%", padding: "9px 12px 9px 36px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 14, boxSizing: "border-box", background: "var(--n100, #f8fafc)", outline: "none" }} />
            </div>
          );
          const servisBlok = isServisli ? (
            <KartBolum varyant="kart" baslikStili="baslik" title={`Servis Geçmişi (${dealerServices.length})`}>
              {svcPaged.length === 0 && <BosDurum testId="bos-bayi-servis" baslik="Kayıt bulunamadı." />}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 10 }}>
                {svcPaged.map(s => {
                  const cust = customers.find(c => c.id === s.customerId);
                  const parcaUcret = altuntasParcaBedeli(s);
                  const disTedarikUcret = parseMoney(s.parcaUcreti) - parcaUcret;
                  const servisUcret = parseMoney(s.servisUcreti);
                  const parcaBizden = parcaUcret > 0 && !s.parcaUcretsizMi;
                  const kdvToplam = parcaBizden ? tahsilEdilecekKdv(s.faturaTipi, parcaUcret, satisGelirTarihi(s, s.date), kdvRates, s) : 0;
                  return (
                    <div key={s.id}
                      onClick={() => { if (onGoCustomerDetail && s.customerId) { setDetailView(null); onGoCustomerDetail(s.customerId, { servisId: s.id }); } }}
                      title={onGoCustomerDetail && s.customerId ? "Bu servis olayına git" : undefined}
                      style={{ background: "var(--n100, #f8fafc)", borderRadius: 10, padding: "12px 14px", borderLeft: "3px solid #f59e0b", cursor: onGoCustomerDetail && s.customerId ? "pointer" : "default" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                        <span style={{ fontSize: 11, color: "var(--n400, #94a3b8)", fontWeight: 600 }}>{fmtTR(s.date) || "—"}</span>
                        <span style={{ fontSize: 13, fontWeight: 800, color: "var(--n900, #0f172a)" }}>{s.type || "—"}</span>
                        {cust && (
                          <span
                            onClick={(e) => { e.stopPropagation(); if (onGoCustomerDetail) { setDetailView(null); onGoCustomerDetail(s.customerId, { servisId: s.id }); } }}
                            style={{ fontSize: 11, fontWeight: 700, background: "var(--bluBg2, #dbeafe)", color: "var(--blu700, #1d4ed8)", borderRadius: 6, padding: "2px 8px", cursor: onGoCustomerDetail ? "pointer" : "default", textDecoration: onGoCustomerDetail ? "underline" : "none" }}>
                            {cust.name}
                          </span>
                        )}
                        {s.repairPlace && <span style={{ fontSize: 11, color: "var(--n500, #64748b)" }}>· {s.repairPlace}</span>}
                        {s.tech && <span style={{ fontSize: 11, color: "var(--n500, #64748b)" }}>· {s.tech}</span>}
                        {setDosyalar && <span style={{ marginLeft: "auto" }} onClick={e => e.stopPropagation()}><AtesRozeti n={dosyaAdet("servis", s.id)} onClick={() => setDosyaOdak({ refType: "servis", refId: s.id })} /></span>}
                      </div>
                      {Array.isArray(s.degisenParcalar) && s.degisenParcalar.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
                          {s.degisenParcalar.map((p, i) => {
                            const isDisTedarik = typeof p === "object" && !!p.disTedarik;
                            const adet = typeof p === "object" ? (parseInt(p.miktar) || 1) : 1;
                            const satirTutar = typeof p === "object" ? parseMoney(p.fiyat || p.ucret) * adet : 0; // birim × adet
                            return (
                              <span key={i} style={{ fontSize: 11, fontWeight: 700, background: isDisTedarik ? "var(--ambBg3, #fff7ed)" : "var(--bluBg2, #dbeafe)", color: isDisTedarik ? "var(--brand, #e85d1a)" : "var(--blue2, #0369a1)", border: isDisTedarik ? "1px solid var(--ambBr3, #fed7aa)" : "none", borderRadius: 20, padding: "3px 10px" }}>
                                {p.ad || p.name || "—"}{adet > 1 ? ` x${adet}` : ""}{isDisTedarik ? " · Dış Tedarik" : ""}{satirTutar > 0 ? ` · ${fmtCur(satirTutar, s.parcaCurrency || "TRY")}` : ""}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {servisUcret > 0 && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--n500, #64748b)" }}>
                              {fmtCur(servisUcret, s.currency || "TRY")}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 600, color: "var(--n400, #94a3b8)", background: "var(--n150, #f1f5f9)", borderRadius: 6, padding: "1px 6px" }}>Bayi Geliri</span>
                          </div>
                        )}
                        {parcaBizden && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--red600, #dc2626)" }}>
                              {fmtCur(parcaUcret, s.parcaCurrency || s.currency || "TRY")}
                              {kdvToplam > 0 && <span style={{ color: "var(--n500, #64748b)", fontWeight: 400 }}> · KDV dahil: {fmtCur(parcaUcret + kdvToplam, s.parcaCurrency || s.currency || "TRY")}</span>}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 600, color: "var(--n400, #94a3b8)", background: "var(--n150, #f1f5f9)", borderRadius: 6, padding: "1px 6px" }}>Parça</span>
                            <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 10, padding: "2px 8px", background: s.odendi ? "var(--grnBg2, #dcfce7)" : "var(--redBg2, #fee2e2)", color: s.odendi ? "var(--grn600, #16a34a)" : "var(--red600, #dc2626)" }}>
                              {s.odendi ? "Ödendi" : "Ödenmedi"}
                            </span>
                          </div>
                        )}
                        {disTedarikUcret > 0 && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--brand, #e85d1a)" }}>
                              {fmtCur(disTedarikUcret, s.parcaCurrency || s.currency || "TRY")}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 600, color: "var(--brand, #e85d1a)", background: "var(--ambBg3, #fff7ed)", borderRadius: 6, padding: "1px 6px" }}>Dış Tedarik Parça</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <Pagination total={dealerSvcFiltered.length} page={svcPage} setPage={setSvcPage} perPage={5} />
            </KartBolum>
          ) : null;
          const yedekBlok = (!detailView._isFactory && dealerYedekParca.length > 0) ? (
            <KartBolum varyant="kart" baslikStili="baslik" style={{ marginTop: isServisli ? 16 : 0 }} title={`Yedek Parça Geçmişi (${dealerYedekParca.length})`}>
              {ypPaged.length === 0 && <BosDurum testId="bos-bayi-yedek" baslik="Kayıt bulunamadı." />}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 10 }}>
                {ypPaged.map(s => {
                  const part = (parts || []).find(p => String(p.id) === String(s.partId));
                  const bedel = yedekParcaBedeli(s);
                  const kdv = tahsilEdilecekKdv(s.faturaTipi, bedel, satisGelirTarihi(s, s.tarih), kdvRates, s);
                  return (
                    <div key={s.id}
                      onClick={() => { if (onGoYedekParca) { setDetailView(null); onGoYedekParca(s.id); } }}
                      title={onGoYedekParca ? "Yedek parça satışına git" : undefined}
                      style={{ background: "var(--n100, #f8fafc)", borderRadius: 10, padding: "12px 14px", borderLeft: "3px solid var(--cyan, #0891b2)", cursor: onGoYedekParca ? "pointer" : "default" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                        <span style={{ fontSize: 11, color: "var(--n400, #94a3b8)", fontWeight: 600 }}>{fmtTR(s.tarih) || "—"}</span>
                        <span style={{ fontSize: 13, fontWeight: 800, color: "var(--n900, #0f172a)" }}>📦 {parcaAdi(part) || "Yedek parça"} <span style={{ color: "var(--n500, #64748b)", fontWeight: 600 }}>×{s.miktar}</span></span>
                        {s.kargoDurum && <span style={{ fontSize: 10, fontWeight: 700, borderRadius: 6, padding: "2px 7px", background: "var(--bluBg, #eff6ff)", color: "var(--blu700, #1d4ed8)" }}>{s.kargoDurum}</span>}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        {/* Spec 0095 R10, R11, AC-22/23: ücretsiz satırda tutar yerine ibare, ödeme rozeti yok (Extra Kalıp emsali). */}
                        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--n600, #475569)" }}>
                          {satisUcretsizMi(s) ? UCRETSIZ_IBARESI : <>{fmtCur(bedel, s.currency)}{kdv > 0 && <span style={{ color: "var(--n500, #64748b)", fontWeight: 400 }}> · KDV dahil: {fmtCur(bedel + kdv, s.currency)}</span>}</>}
                        </span>
                        {!satisUcretsizMi(s) && (
                          <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 10, padding: "2px 8px", background: s.odendi ? "var(--grnBg2, #dcfce7)" : "var(--redBg2, #fee2e2)", color: s.odendi ? "var(--grn600, #16a34a)" : "var(--red600, #dc2626)" }}>
                            {s.odendi ? "Ödendi" : "Ödenmedi"}
                          </span>
                        )}
                        {s.yontem === "Kredi Kartı" && s.kartKomisyonu && Number(s.kartKomisyonu.blokajGun) > 0 && !kartTahsilEdildiMi(s.kartKomisyonu) && (
                          <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 10, padding: "2px 8px", background: "var(--ambBg2, #fef3c7)", color: "var(--amb800, #92400e)" }}>
                            Bloke → {fmtTR(s.kartKomisyonu.hesabaGecis)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <Pagination total={dealerYpFiltered.length} page={ypPage} setPage={setYpPage} perPage={5} />
            </KartBolum>
          ) : null;
          const kalipBlok = (!detailView._isFactory && dealerKaliplar.length > 0) ? (
            <KartBolum varyant="kart" baslikStili="baslik" style={{ marginTop: 16 }} title={`Sattığı Extra Kalıplar (${dealerKaliplar.length})`}>
              {kalipPaged.length === 0 && <BosDurum testId="bos-bayi-kalip" baslik="Kayıt bulunamadı." />}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 10 }}>
                {kalipPaged.map(p => {
                  const cust = customers.find(c => c.id === p.customerId);
                  const tutar = parseMoney(p.ucret);
                  const kdv = p.ucretsizMi ? 0 : tahsilEdilecekKdv(p.faturaTipi, tutar, satisGelirTarihi(p, p.tarih), kdvRates, p);
                  return (
                    <div key={p.id}
                      onClick={() => { if (onGoCustomerDetail) { setDetailView(null); onGoCustomerDetail(p.customerId, { kalipId: p.id }); } }}
                      title={onGoCustomerDetail ? "Bu Extra Kalıp olayına git" : undefined}
                      style={{ background: "var(--n100, #f8fafc)", borderRadius: 10, padding: "12px 14px", borderLeft: "3px solid var(--orTx, #c2410c)", cursor: onGoCustomerDetail ? "pointer" : "default" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                        <span style={{ fontSize: 11, color: "var(--n400, #94a3b8)", fontWeight: 600 }}>{fmtTR(p.tarih) || "—"}</span>
                        <span style={{ fontSize: 13, fontWeight: 800, color: "var(--n900, #0f172a)" }}>{p.ad || "Kalıp"}{p.olcu ? ` (${p.olcu})` : ""}</span>
                        {cust && <span style={{ fontSize: 11, fontWeight: 700, background: "var(--bluBg2, #dbeafe)", color: "var(--blu700, #1d4ed8)", borderRadius: 6, padding: "2px 8px", textDecoration: onGoCustomerDetail ? "underline" : "none" }}>{cust.name}</span>}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--n600, #475569)" }}>
                          {p.ucretsizMi ? UCRETSIZ_IBARESI : <>{fmtCur(tutar, p.currency)}{kdv > 0 && <span style={{ color: "var(--n500, #64748b)", fontWeight: 400 }}> · KDV dahil: {fmtCur(tutar + kdv, p.currency)}</span>}</>}
                        </span>
                        {!p.ucretsizMi && (
                          <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 10, padding: "2px 8px", background: p.odendi ? "var(--grnBg2, #dcfce7)" : "var(--redBg2, #fee2e2)", color: p.odendi ? "var(--grn600, #16a34a)" : "var(--red600, #dc2626)" }}>
                            {p.odendi ? "Ödendi" : "Ödenmedi"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <Pagination total={dealerKalipFiltered.length} page={kalipPage} setPage={setKalipPage} perPage={5} />
            </KartBolum>
          ) : null;
          return saginIcerigi ? (
            <div style={{ display: "flex", gap: 18, alignItems: "flex-start" }}>
              <div style={{ width: 340, flexShrink: 0 }}>
                {debtBox}
                {infoGrid}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                {genelArama}
                {servisBlok}
                {yedekBlok}
                {kalipBlok}
              </div>
            </div>
          ) : (
            <>
              {debtBox}
              {infoGrid}
            </>
          );
          })()}
          {!detailView._isFactory && (
            <DealerFilesSection key={detailView.id} dealer={detailView} dosyalar={dosyalar} setDosyalar={setDosyalar}
              services={dealerServices} customers={customers} canDo={canDo} showToast={showToast} serverPermissions={serverPermissions} cevrimdisi={dosyaCevrimdisi}
              yedekKargolar={dealerYedekKargoDosyaHedefleri}
              odak={dosyaOdak} onOdakChange={setDosyaOdak} />
          )}
          {/* Pencere modaldan darsa modal da daralır: satır taşıp ilk butonu kırpmak yerine alta kayar, hiza sağda kalır. */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
            {!detailView._isFactory && canDo("dealer_yedek_parca_add") && setYedekParcaSatislar && (
              <Btn variant="ghost" onClick={() => openAddYedekParca(detailView)} title="Bayi ALICI: yedek parçayı bu bayiye satarsınız"><Icon name="parts" size={14} /> Yedek Parça Satışı</Btn>
            )}
            {!detailView._isFactory && canCust("cust_kalip_add") && setPartSales && setCustomers && (
              <Btn variant="ghost" onClick={() => openBayiKalipSatisi(detailView)} title="Bayi ARACI: kalıp müşterinin makinasına yazılır, fatura ve borç bayide"><Icon name="plus" size={14} /> Bayi Aracılığıyla Kalıp Satışı</Btn>
            )}
            {!detailView._isFactory && (
              <Btn variant="ghost" onClick={() => openMailDealer(detailView)}><Icon name="mail" size={14} /> E-posta Gönder</Btn>
            )}
            <Btn variant="ghost" onClick={() => setDetailView(null)}>Kapat</Btn>
          </div>
          </>)}
        </Modal>
      )}

      {kalipForm && (
        <PartSaleForm title={`Bayi Aracılığıyla Kalıp Satışı · ${kalipForm.satisFirma}`} form={kalipForm} setForm={setKalipForm} customers={customers}
          kalipDefs={kalipDefs} kdvRates={kdvRates} krediKartiKomisyonlari={krediKartiKomisyonlari} dealers={dealers} calisanlar={calisanlar}
          factory={factory} geoData={geoData} loadingGeo={loadingGeo} onSave={saveBayiKalipSatisi} onCancel={() => setKalipForm(null)}
          kasaHesaplari={kasaHesaplari} hesapVarsayilan={tahsilatHesapVarsayilan} />
      )}

      {ypForm && (
        <YedekParcaSatisForm fiyatBaglami={fiyatBaglami} title="Yedek Parça Satışı" form={ypForm} setForm={setYpForm}
          dealers={dealers} customers={customers} parts={parts} partStock={partStock} calisanlar={calisanlar} kdvRates={kdvRates}
          krediKartiKomisyonlari={krediKartiKomisyonlari}
          geoData={geoData} loadingGeo={loadingGeo}
          onSave={saveYedekParca} onCancel={() => setYpForm(null)}
          kasaHesaplari={kasaHesaplari} hesapVarsayilan={tahsilatHesapVarsayilan} />
      )}

      {/* Bayiye e-posta gönder — içerik serbest, ek dosya isteğe bağlı manuel seçilir */}
      {mailDraft && (
        <MailComposeModal draft={mailDraft} setDraft={setMailDraft} sendState={mailSendState} onSend={sendMailDraft}
          ekAlani={
            <Field label={`Ekler (isteğe bağlı, dosya başına en fazla ${MAX_ATTACHMENT_MB} MB, toplam en fazla ${MAX_TOTAL_ATTACHMENT_MB} MB)`}>
              <input type="file" multiple onChange={onPickAttachment} style={{ fontSize: 13, color: "var(--n600, #475569)" }} />
              {(mailDraft.attachments || []).map((att, idx) => (
                <div key={idx} style={{ fontSize: 12, color: "var(--n900, #0f172a)", marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
                  📎 {att.name}
                  {isPreviewableMime(att.mime) && (
                    <button onClick={() => previewAttachment(att)}
                      style={{ border: "none", background: "transparent", color: "var(--blu700, #1d4ed8)", cursor: "pointer", fontSize: 12, fontWeight: 700 }}>Önizle</button>
                  )}
                  <button onClick={() => removeAttachment(idx)}
                    style={{ border: "none", background: "transparent", color: "var(--red600, #dc2626)", cursor: "pointer", fontSize: 12, fontWeight: 700 }}>Kaldır</button>
                </div>
              ))}
            </Field>
          } />
      )}

      {dupWarn && (
        <ConfirmDialog
          confirmLabel="Yine de Kaydet" confirmIcon="check"
          message={<span style={{ display: "block", textAlign: "left", whiteSpace: "pre-line" }}>{
            `Benzer bayi bulundu:\n${dupWarn.map(b => `• ${b.kayit.name} — ${b.sebep}`).join("\n")}\n\nYine de yeni kayıt olarak kaydedilsin mi?`
          }</span>}
          onConfirm={() => { setDupWarn(null); doAddDealer(); }}
          onCancel={() => setDupWarn(null)}
        />
      )}

      {confirmId && (() => {
        const silinecek = dealers.find(d => d.id === confirmId);
        const sayilar = bayiBagliSayilar(confirmId, { yedekParcaSatislar, dosyalar });
        const ozet = bayiBagliOzeti(sayilar);
        const alacak = Object.entries(sayilar.acikAlacak).filter(([, v]) => v > 0).map(([c, v]) => fmtCur(v, c)).join(" + ");
        return (
          <ConfirmDialog
            message={
              `"${silinecek?.name || ""}" bayisi Çöp Kutusu'na taşınacak. ` +
              (ozet ? `Birlikte taşınacak: ${ozet}. ` : "Bağlı kayıt yok. ") +
              (sayilar.odenmemis > 0 ? `Dikkat: ${sayilar.odenmemis} ödenmemiş satışın ${alacak} tutarındaki alacağı da listeden düşer. ` : "") +
              "Ayarlar'dan 30 gün içinde geri alabilirsiniz."
            }
            onConfirm={confirmDel}
            onCancel={() => setConfirmId(null)}
          />
        );
      })()}

      {modal && (
        <Modal title={modal === "factory" ? "Fabrika Bilgilerini Düzenle" : modal === "add" ? "Bayi Ekle" : "Bayi Düzenle"} onClose={() => setModal(null)}
          footer={(dealerLock && modal?.edit) ? undefined : <div style={{ display: "flex", gap: 8 }}>
            <Btn variant="ghost" onClick={() => setModal(null)}>İptal</Btn>
            <Btn onClick={save}><Icon name="check" size={14} /> Kaydet</Btn>
          </div>}>
          {(dealerLock && modal?.edit) ? (
            <LockConflict lockedBy={dealerLock.lockedBy} lockedAt={dealerLock.lockedAt}
              onForce={forceDealerLock} onCancel={() => setModal(null)} />
          ) : (<>
          <Field label="Firma Adı">
            <Input value={form.name || ""} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Bayi firma adı" />
            {modal !== "factory" && <HataMetni>{!form.name?.trim() ? "Firma adı girilmedi" : ""}</HataMetni>}
            {modal === "factory" && <div data-testid="fabrika-ad-uyarisi"><Ipucu>{FABRIKA_AD_UYARISI}</Ipucu></div>}
          </Field>
          {modal !== "factory" && (
            <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, padding: "10px 12px", flex: 1 }}>
                <input type="checkbox" checked={!!form.bayiMi} onChange={e => setForm(p => ({ ...p, bayiMi: e.target.checked }))} style={{ width: 16, height: 16, cursor: "pointer", accentColor: "var(--grn600, #16a34a)" }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--n600, #475569)" }}>Bayi</span>
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, padding: "10px 12px", flex: 1 }}>
                <input type="checkbox" checked={!!form.anlasmaliServisMi} onChange={e => setForm(p => ({ ...p, anlasmaliServisMi: e.target.checked }))} style={{ width: 16, height: 16, cursor: "pointer", accentColor: "#f59e0b" }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--n600, #475569)" }}>Anlaşmalı Servis</span>
              </label>
            </div>
          )}
          {modal !== "factory" && <HataMetni>{!form.bayiMi && !form.anlasmaliServisMi ? "En az biri seçili olmalı: Bayi veya Anlaşmalı Servis" : ""}</HataMetni>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="İletişim Kişisi"><Input value={form.contact || ""} onChange={e => setForm(p => ({ ...p, contact: e.target.value }))} placeholder="Ad Soyad" /></Field>
            <Field label="Telefon">
              <Input value={form.phone || ""} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
              <HataMetni>{form.phone && !PHONE_RE.test(form.phone) ? "Geçersiz telefon formatı" : ""}</HataMetni>
            </Field>
          </div>
          <Field label="E-posta">
            <Input value={form.email || ""} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="ornek@firma.com" />
            <HataMetni>{form.email && !EMAIL_RE.test(form.email) ? "Geçersiz e-posta formatı" : ""}</HataMetni>
          </Field>
          <Field label="Adres Satırı"><Input value={form.adres || ""} onChange={e => setForm(p => ({ ...p, adres: e.target.value }))} placeholder="Mahalle, cadde, no..." /></Field>
          <CountryCityFields country={form.country} city={form.city} ilce={form.ilce}
            onCountry={v => setForm(p => ({ ...p, country: v }))}
            onCity={v => setForm(p => ({ ...p, city: v }))}
        onIlce={v => setForm(p => ({ ...p, ilce: v }))}
            geoData={geoData} loadingGeo={loadingGeo} />
          <Field label="Not">
            <textarea value={form.note || ""} onChange={e => setForm(p => ({ ...p, note: e.target.value }))}
              placeholder="Bayi hakkında notlar..."
              className="input" style={{ resize: "vertical", minHeight: 70 }} />
          </Field>
          </>)}
        </Modal>
      )}
    </div>
  );
};
