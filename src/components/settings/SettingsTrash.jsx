import { useState, useMemo } from "react";
import { DEFAULT_KDV_RATES } from "../../lib/constants";
import { fmtTR, fmtCur, calcKalanBorc, mergeAndUpdate, totalMiktar, uid, today, parcaAdi, yerelBugun, trLower } from "../../lib/utils";
import { yedekParcaDus } from "../../lib/yedekParcaStok";
import { servisParcalariYenidenDus } from "../../lib/servisStok";
import { IADE_TIPI } from "../../lib/stokHareketi";
import { yedekParcaAlicisiMi, geriDonenStokBul, iadeKaskadMi } from "../../lib/musteriKaskad";
import { yedekParcaBayininMi, bayiDosyasiMi } from "../../lib/bayiKaskad";
import { Icon, Btn, Pagination, ConfirmDialog } from "../ui";
import { useFilteredList } from "../../hooks/useFilteredList";
import { KartBolum } from "../tasarim";
import { ciroluTahsilatIdleri, bagliHareketiOlanCekler, BAGLI_HAREKETLI_CEK_NEDENI } from "../../lib/cek";
import { turHaritasi, kalemdeGecenTedarikciler, tedarikciKorumaCumlesi, tedarikciKorumaSatiri } from "../../lib/gider";
import { copHareketGeriAlmaNedeni, avansliTedarikciler, AVANSLI_TEDARIKCI_NEDENI } from "../../lib/kasa";
import { makeCanDo } from "../../lib/permissions";
import { ortakCariHareketiMi, temettuIslemKimlikleri } from "../../lib/ortakCari";
import { geriAlmaAdCakismasi, HAREKET_COP_TUR, hareketCopEtiketi, cekCopEtiketi, tanimCopEtiketi, hesapCopEtiketi, VERGI_DONEMI_COP_TURU, vergiDonemiCopEtiketi, DIGER_GELIR_COP_TURU, digerGelirCopEtiketi, IADE_COP_TURU, iadeCopEtiketi } from "../../lib/copKutusu";
import { IADE_METIN } from "../../lib/iade";
import { makinaDonusPlani } from "../../lib/makinaDonusu";
import { uretimFormDonemMetni } from "../stock/uretimFormPrint";
import { setteGecenParcalar, setteGecenParcaMi, setteBirakilanEki, SETTE_PARCA_NEDENI, SETTE_PARCA_RED_METNI } from "../../lib/urunAgaci";
import { donemAdi, donemDogrula } from "../../lib/karVergi";
import { kullanilanMalzemeler, malzemeCopEtiketi, KALEMDE_MALZEME_NEDENI, KALEMDE_MALZEME_RED } from "../../lib/malzeme";

export const SettingsTrash = ({
  rawCustomers, rawServices, rawPartSales, rawPayments, rawDealers, rawStock, rawNotes, rawKalipDefs, rawParts, rawCustomModels,
  rawTeklifler = [], rawFaturalar = [], rawUretimFormlari = [], rawGorusmeler = [], rawDosyalar = [],
  setCustomers, setServices, setPartSales, setPayments, setDealers, setStock, setNotes, setKalipDefs, setParts, setCustomModels,
  setTeklifler, setFaturalar, setUretimFormlari = null, setGorusmeler = null, setDosyalar = null,
  rawPartTypeDefs = [], setPartTypeDefs = null, rawCalisanlar = [], setCalisanlar = null,
  // Spec 0040 Q7: tahsilat kalıcı silinince bağlı çek kaydı da silinir.
  cekler = [], setCekler = null,
  rawYedekParcaSatislar = [], setYedekParcaSatislar = null,
  // Gider kaydı (spec 0001 R12, AC-19): gider satırları yalnız gider yetkisiyle görünür ve yazılır (K7).
  // Yetkisiz kullanıcının "çöpü boşalt"ı giderlere dokunmaz; yoksa göremediği kaydı siler ve sunucu
  // gider bölümü yazımını reddettiği için tüm kayıt 403 alırdı.
  rawGiderler = [], setGiderler = null, giderTurleri = [], giderYetki = false,
  // Spec 0068 R8, R9, R11, R21: tedarikçi ve üretim partisi de çöp kutusuna gider. Satırlar gider satırlarıyla aynı kapıda
  // (gider yetkisi); geri alma ve kalıcı silme silme izniyle (tedarikçide tedarikci_delete, partide gider_tanim).
  rawTedarikciler = [], setTedarikciler = null, rawUretimPartileri = [], setUretimPartileri = null, serverPermissions = null,
  // Spec 0132 C7: malzeme kartı (katalog yetkisiyle; gider yetkisi istemez).
  rawMalzemeler = [], setMalzemeler = null,
  // Spec 0170 R6, AC-20: satışa bağlı olmayan gelir kaydı (gider yetkisi ve gelir_delete). Tür listesi çöpe girmez.
  rawDigerGelirler = [], setDigerGelirler = null, gelirTurleri = [],
  // Spec 0171 R8: satıştan iade (cust_iade). Geri alma makinayı yeniden stoğa döndürür; aynı satışın canlı iadesi varsa reddedilir.
  rawIadeler = [], setIadeler = null,
  // Spec 0167 C7: vergi dönemleri (gider yetkisi + gider_tanim + Kâr ve Vergi; yazıcı App'ten yalnız o yetkiyle gelir).
  rawVergiDonemleri = [], setVergiDonemleri = null,
  ortaklar = [], // spec 0168 C7: çöp satırında ortak adı
  // Spec 0078 R1, R23 (0082 R8 ile beş): kasa/gider bölümleri. Hareket, tanım ve tür gider yetkisiyle; kasa hesabı ve çek kasa
  // yetkisiyle görünür ve boşaltılır. rawHesapHareketleri null ise (bölümü göndermeyen sunucu) hareket satırı yoktur.
  rawHesapHareketleri = null, setHesapHareketleri = null, rawGiderTanimlari = [], setGiderTanimlari = null, setGiderTurleri = null,
  rawKasaHesaplari = [], setKasaHesaplari = null, kasaVeriYetki = false,
  partStock = [], setPartStock = null, partStockLog = [], setPartStockLog = null,
  appSettings, showToast,
}) => {
  // ── Çöp Kutusu: tüm dizilerdeki deletedAt'li (soft-delete edilmiş) kayıtlar tek bir listede ──
  const trashCustomerName = (id) => rawCustomers.find(c => c.id === id)?.name || "—";
  const [confirmPurge, setConfirmPurge] = useState(null); // kalıcı silme onayı bekleyen trash item
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  // Yedek parça satışı çöpten dönünce stoğu yeniden düş (silinirken iade edilmişti; eksiye düşmeden).
  const yedekParcaStokYenidenDus = (s) => {
    if (s.partId && parseInt(s.miktar) > 0 && setPartStock && setPartStockLog) {
      const pid = String(s.partId);
      const dus = Math.min(parseInt(s.miktar), Math.max(0, totalMiktar(partStock, pid)));
      if (dus > 0) yedekParcaDus(pid, dus, s.id, setPartStock, setPartStockLog);
    }
  };
  // Müşteriyle aynı damgayla çöpe giden çocuk kayıt (kaskad) — bkz. lib/musteriKaskad.js
  const kaskadCocuk = (c) => (x) => x.customerId === c.id && x.deletedAt === c.deletedAt;
  const kaskadYedekParca = (c) => (x) => yedekParcaAlicisiMi(x, c.id) && x.deletedAt === c.deletedAt;
  const kaskadIade = (c) => (x) => iadeKaskadMi(x, c.id) && x.deletedAt === c.deletedAt; // spec 0171 C13, AC-49
  const restoreCustomer = (c) => {
    setCustomers(p => p.map(x => x.id === c.id ? { ...x, deletedAt: undefined } : x));
    setServices(p => p.map(s => kaskadCocuk(c)(s) ? { ...s, deletedAt: undefined } : s));
    // Spec 0065 R17: silinirken stoğa iade edilen servis parçaları yeniden düşülür.
    servisParcalariYenidenDus(rawServices.filter(kaskadCocuk(c)), setPartStock, setPartStockLog, partStock, partStockLog);
    setPartSales?.(p => p.map(x => kaskadCocuk(c)(x) ? { ...x, deletedAt: undefined } : x));
    setPayments?.(p => p.map(x => kaskadCocuk(c)(x) ? { ...x, deletedAt: undefined } : x));
    rawYedekParcaSatislar.filter(kaskadYedekParca(c)).forEach(yedekParcaStokYenidenDus);
    setYedekParcaSatislar?.(p => p.map(x => kaskadYedekParca(c)(x) ? { ...x, deletedAt: undefined } : x));
    setGorusmeler?.(p => p.map(x => kaskadCocuk(c)(x) ? { ...x, deletedAt: undefined } : x));
    setDosyalar?.(p => p.map(x => kaskadCocuk(c)(x) ? { ...x, deletedAt: undefined } : x));
    setIadeler?.(p => p.map(x => kaskadIade(c)(x) ? { ...x, deletedAt: undefined } : x));
    // Silinirken Makina Stoğu'na "geri dönen" makina, müşteri geri alınınca stoktan çıkar (yoksa aynı
    // makina hem müşteride hem stokta görünür, stok sayısı şişer); kit parça logu eski kaynağa bağlanır.
    const donen = geriDonenStokBul(rawStock, c);
    if (donen) {
      setStock?.(p => p.filter(x => x.id !== donen.id));
      if (c.sourceStockId != null) setPartStockLog?.(lg => lg.map(l => ((l.tip === "makina_uretimi" || l.tip === IADE_TIPI.makina_uretimi) && String(l.referansId) === String(donen.id)) ? { ...l, referansId: c.sourceStockId } : l));
    }
    showToast("Müşteri geri alındı.");
  };
  const purgeCustomer = (c) => {
    if (rawPayments.some(x => x.customerId === c.id && ciroluMu(x))) {
      showToast(`Müşteri kalıcı silinemez: tahsilatlarından biri ${CIRO_KALICI_NOTU}`); return;
    }
    setCustomers(p => p.filter(x => x.id !== c.id));
    setServices(p => p.filter(s => !kaskadCocuk(c)(s)));
    setPartSales?.(p => p.filter(x => !kaskadCocuk(c)(x)));
    setPayments?.(p => p.filter(x => !kaskadCocuk(c)(x)));
    cekleriSil(rawPayments.filter(kaskadCocuk(c)));
    setYedekParcaSatislar?.(p => p.filter(x => !kaskadYedekParca(c)(x)));
    setIadeler?.(p => p.filter(x => !kaskadIade(c)(x)));
    // Müşteri gidince ona bağlı görüşme/dosyalar da silinmeli — yoksa customerId artık olmayan bir
    // müşteriye işaret eder (yetim FK) ve TÜM save transaction'ı "FOREIGN KEY constraint failed" ile
    // çöker (uygulamada hiçbir alan kaydedilemez). Dosyaların fiziksel kopyalarını da temizle.
    rawDosyalar.filter(d => d.customerId === c.id).forEach(d => window.appFiles?.remove?.(d.dosyaAdi));
    setDosyalar?.(p => p.filter(x => x.customerId !== c.id));
    setGorusmeler?.(p => p.filter(g => g.customerId !== c.id));
    showToast("Müşteri kalıcı olarak silindi.");
  };
  const restoreService = (s) => {
    setServices(p => p.map(x => x.id === s.id ? { ...x, deletedAt: undefined } : x));
    servisParcalariYenidenDus([s], setPartStock, setPartStockLog, partStock, partStockLog); // spec 0065 R17
    showToast("Servis kaydı geri alındı.");
  };
  const purgeService = (s) => { setServices(p => p.filter(x => x.id !== s.id)); showToast("Servis kaydı kalıcı olarak silindi."); };
  const restorePartSale = (ps) => {
    setPartSales?.(p => p.map(x => x.id === ps.id ? { ...x, deletedAt: undefined } : x));
    if (ps.tur === "Kalıp") {
      setCustomers(p => p.map(c => c.id === ps.customerId
        ? { ...c, kaliplar: [...(c.kaliplar || []), { ad: ps.ad, olcu: ps.olcu, partSaleId: ps.id }], kalipSayisi: (c.kaliplar || []).length + 1 }
        : c));
      showToast("Extra Kalıp kaydı geri alındı.");
    } else if (ps.tur === "YedekParca") {
      // Satış soft-silinince stok restore edilmişti — geri alınca tekrar düşmeli (stok eksiye düşmeden;
      // mevcut kadarı düşülür, log da o kadar → tutarlı).
      if (ps.partId && parseInt(ps.miktar) > 0 && setPartStock && setPartStockLog) {
        const pid = String(ps.partId);
        const dus = Math.min(parseInt(ps.miktar), Math.max(0, totalMiktar(partStock, pid)));
        if (dus > 0) {
          setPartStock(ps2 => mergeAndUpdate(ps2, pid, totalMiktar(ps2, pid) - dus));
          setPartStockLog(lg => [...lg, { id: uid(), partId: pid, miktar: -dus, tip: "satis", referansId: ps.id, tarih: today(), notlar: "Çöp kutusundan geri alındı" }]);
        }
      }
      showToast("Yedek Parça satışı geri alındı.");
    } else {
      showToast("Kayıt geri alındı.");
    }
  };
  const purgePartSale = (ps) => {
    setPartSales?.(p => p.filter(x => x.id !== ps.id));
    const label = ps.tur === "YedekParca" ? "Yedek Parça satışı" : "Extra Kalıp kaydı";
    showToast(`${label} kalıcı olarak silindi.`);
  };
  const restorePayment = (pay) => {
    // kalanBorc'u doğru hesaplamak için ham (raw) listeden, bu kayıt da dahil olmak üzere canlı set türetilir
    const liveCustomerPayments = rawPayments
      .filter(x => x.customerId === pay.customerId && (x.id === pay.id || !x.deletedAt))
      .map(x => x.id === pay.id ? { ...x, deletedAt: undefined } : x);
    setPayments?.(p => p.map(x => x.id === pay.id ? { ...x, deletedAt: undefined } : x));
    setCustomers(p => p.map(c => c.id === pay.customerId ? { ...c, kalanBorc: calcKalanBorc(c, liveCustomerPayments, appSettings?.kdvRates ?? DEFAULT_KDV_RATES, (rawIadeler || []).filter(i => !i.deletedAt)) } : c));
    showToast("Ödeme kaydı geri alındı.");
  };
  // Spec 0040 Q7: kalıcı silinen tahsilatların çek kayıtları.
  // Triyaj: ciro edilmiş çek kaydı hiçbir kalıcı silmede gitmez (cekId'li hareketler yetim kalır, ciro iptal edilemezdi).
  function cekleriSil(silinen) {
    const ids = new Set((silinen || []).map(p => String(p.id)));
    if (ids.size) setCekler?.(p => p.filter(c => !ids.has(String(c.paymentId)) || c.durum === "ciro"));
  }
  const CIRO_KALICI_NOTU = "ciro edilmiş çeke bağlı; önce Kasa › Çek Portföyü'nden ciroyu iptal edin.";
  const ciroluOdemeler = ciroluTahsilatIdleri(cekler);
  const ciroluMu = (pay) => ciroluOdemeler.has(String(pay.id));
  const purgePayment = (pay) => {
    if (ciroluMu(pay)) { showToast(`Ödeme kalıcı silinemez: ${CIRO_KALICI_NOTU}`); return; }
    setPayments?.(p => p.filter(x => x.id !== pay.id)); cekleriSil([pay]); showToast("Ödeme kaydı kalıcı olarak silindi.");
  };
  // Bayi kaskadı simetrisi (lib/bayiKaskad.js): aynı damgalı satışlar + bayi dosyaları birlikte döner/gider.
  const kaskadBayiSatis = (d) => (x) => yedekParcaBayininMi(x, d.id) && x.deletedAt === d.deletedAt;
  const kaskadBayiDosya = (d) => (x) => bayiDosyasiMi(x, d.id) && x.deletedAt === d.deletedAt;
  const restoreDealer = (d) => {
    setDealers(p => p.map(x => x.id === d.id ? { ...x, deletedAt: undefined } : x));
    rawYedekParcaSatislar.filter(kaskadBayiSatis(d)).forEach(yedekParcaStokYenidenDus);
    setYedekParcaSatislar?.(p => p.map(x => kaskadBayiSatis(d)(x) ? { ...x, deletedAt: undefined } : x));
    setDosyalar?.(p => p.map(x => kaskadBayiDosya(d)(x) ? { ...x, deletedAt: undefined } : x));
    showToast("Bayi geri alındı.");
  };
  const purgeDealer = (d) => {
    setDealers(p => p.filter(x => x.id !== d.id));
    setYedekParcaSatislar?.(p => p.filter(x => !kaskadBayiSatis(d)(x)));
    // Bayi dosyaları (bu bayiye ait tüm künyeler) fiziksel kopyalarıyla birlikte gider — sahipsiz künye kalmasın
    rawDosyalar.filter(x => bayiDosyasiMi(x, d.id)).forEach(x => window.appFiles?.remove?.(x.dosyaAdi));
    setDosyalar?.(p => p.filter(x => !bayiDosyasiMi(x, d.id)));
    showToast("Bayi kalıcı olarak silindi.");
  };
  const restoreStockItem = (s) => { setStock?.(p => p.map(x => x.id === s.id ? { ...x, deletedAt: undefined } : x)); showToast("Stok kaydı geri alındı."); };
  const purgeStockItem = (s) => { setStock?.(p => p.filter(x => x.id !== s.id)); showToast("Stok kaydı kalıcı olarak silindi."); };
  const restoreNote = (n) => { setNotes?.(p => p.map(x => x.id === n.id ? { ...x, deletedAt: undefined } : x)); showToast("Not geri alındı."); };
  const purgeNote = (n) => { setNotes?.(p => p.filter(x => x.id !== n.id)); showToast("Not kalıcı olarak silindi."); };
  const restoreKalipDef = (k) => { setKalipDefs(p => p.map(x => x.id === k.id ? { ...x, deletedAt: undefined } : x)); showToast("Kalıp tanımı geri alındı."); };
  const purgeKalipDef = (k) => { setKalipDefs(p => p.filter(x => x.id !== k.id)); showToast("Kalıp tanımı kalıcı olarak silindi."); };
  const restorePart = (pt) => { setParts?.(p => p.map(x => x.id === pt.id ? { ...x, deletedAt: undefined } : x)); showToast("Yedek parça tanımı geri alındı."); };
  const purgePart = (pt) => {
    // Spec 0123 R4, R4/3, R4/5: sette bileşen olan parça kalıcı silinemez; ret hata bildirimiyle, iz ve kilit yok.
    if (setteGecenParcaMi(pt.id, setteKorunanParcalar)) { showToast(SETTE_PARCA_RED_METNI, "err"); return; }
    setParts?.(p => p.filter(x => x.id !== pt.id)); showToast("Yedek parça tanımı kalıcı olarak silindi.");
  };
  const restoreCustomModel = (m) => { setCustomModels(p => p.map(x => x.model === m.model ? { ...x, deletedAt: undefined } : x)); showToast("Model geri alındı."); };
  const purgeCustomModel = (m) => { setCustomModels(p => p.filter(x => x.model !== m.model)); showToast("Model kalıcı olarak silindi."); };
  const restoreTeklif = (t) => { setTeklifler?.(p => p.map(x => x.id === t.id ? { ...x, deletedAt: undefined } : x)); showToast("Belge geri alındı."); };
  const purgeTeklif = (t) => { setTeklifler?.(p => p.filter(x => x.id !== t.id)); showToast("Belge kalıcı olarak silindi."); };
  const restoreFatura = (f) => { setFaturalar?.(p => p.map(x => x.id === f.id ? { ...x, deletedAt: undefined } : x)); showToast("Fatura geri alındı."); };
  const purgeFatura = (f) => { setFaturalar?.(p => p.filter(x => x.id !== f.id)); showToast("Fatura kalıcı olarak silindi."); };
  const restoreUretimFormu = (u) => { setUretimFormlari?.(p => p.map(x => x.id === u.id ? { ...x, deletedAt: undefined } : x)); showToast("Üretim formu geri alındı."); };
  const purgeUretimFormu = (u) => { setUretimFormlari?.(p => p.filter(x => x.id !== u.id)); showToast("Üretim formu kalıcı olarak silindi."); };
  const restoreGorusme = (g) => { setGorusmeler?.(p => p.map(x => x.id === g.id ? { ...x, deletedAt: undefined } : x)); showToast("Görüşme kaydı geri alındı."); };
  const purgeGorusme = (g) => { setGorusmeler?.(p => p.filter(x => x.id !== g.id)); showToast("Görüşme kaydı kalıcı olarak silindi."); };
  const restoreDosya = (d) => { setDosyalar?.(p => p.map(x => x.id === d.id ? { ...x, deletedAt: undefined } : x)); showToast("Dosya geri alındı."); };
  const purgeDosya = (d) => { setDosyalar?.(p => p.filter(x => x.id !== d.id)); window.appFiles?.remove?.(d.dosyaAdi); showToast("Dosya kalıcı olarak silindi."); };
  const restorePartTypeDef = (t) => { setPartTypeDefs?.(p => p.map(x => x.id === t.id ? { ...x, deletedAt: undefined } : x)); showToast("Parça tipi geri alındı."); };
  const purgePartTypeDef = (t) => { setPartTypeDefs?.(p => p.filter(x => x.id !== t.id)); showToast("Parça tipi kalıcı olarak silindi."); };
  const restoreCalisan = (c) => { setCalisanlar?.(p => p.map(x => x.id === c.id ? { ...x, deletedAt: undefined } : x)); showToast("Çalışan geri alındı."); };
  const purgeCalisan = (c) => { setCalisanlar?.(p => p.filter(x => x.id !== c.id)); showToast("Çalışan kalıcı olarak silindi."); };
  const restoreYedekParca = (s) => {
    setYedekParcaSatislar?.(p => p.map(x => x.id === s.id ? { ...x, deletedAt: undefined } : x));
    // Satış silinince stok geri verilmişti (yedekParcaGeriAl) → geri alınca tekrar düş (eksiye düşmeden).
    yedekParcaStokYenidenDus(s);
    showToast("Yedek parça satışı geri alındı.");
  };
  // Spec 0178 Karar 34: vergi ödemesi kaleminin aynı damgayla çöpe atılmış ödeme hareketleri kalemle birlikte geri gelir.
  const restoreGider = (g) => {
    setGiderler?.(p => p.map(x => x.id === g.id ? { ...x, deletedAt: undefined } : x));
    if (g.vergiDonemId != null && g.deletedAt && setHesapHareketleri) {
      setHesapHareketleri(p => (Array.isArray(p) ? p.map(x => (String(x.giderId) === String(g.id) && x.deletedAt === g.deletedAt ? { ...x, deletedAt: undefined } : x)) : p));
    }
    showToast("Gider kalemi geri alındı; raporlara aynı tutarla döner.");
  };
  const purgeGider = (g) => { setGiderler?.(p => p.filter(x => x.id !== g.id)); showToast("Gider kalemi kalıcı olarak silindi."); };
  const giderCanDo = makeCanDo(serverPermissions, "giderActions");
  const tedarikciYetki = giderYetki && !!setTedarikciler && giderCanDo("tedarikci_delete");
  const partiYetki = giderYetki && !!setUretimPartileri && giderCanDo("gider_tanim");
  const vergiDonemYetki = giderYetki && !!setVergiDonemleri && giderCanDo("gider_tanim"); // spec 0167 Karar 41
  const gelirYetki = giderYetki && !!setDigerGelirler && giderCanDo("gelir_delete"); // spec 0170 C7
  const iadeYetki = !!setIadeler && makeCanDo(serverPermissions, "customerActions")("cust_iade"); // spec 0171 R8
  const restoreIade = (i) => {
    if ((rawIadeler || []).some(x => !x.deletedAt && x.id !== i.id && String(x.satisId) === String(i.satisId))) { showToast(IADE_METIN.zatenVar, "err"); return; }
    const c = rawCustomers.find(x => String(x.id) === String(i.satisId));
    if (!c || c.deletedAt) { showToast(IADE_METIN.satisSilinmis, "err"); return; }
    setIadeler(p => p.map(x => (x.id === i.id ? { ...x, deletedAt: undefined } : x)));
    const plan = makinaDonusPlani(c, { stock: rawStock, partStockLog, kitTasi: !!setPartStockLog, yeniId: uid(), bugun: i.tarih, iadeId: i.id });
    if (plan && setStock) { setStock(p => [plan.satir, ...p]); if (plan.logBagla && setPartStockLog) setPartStockLog(plan.logBagla); }
    showToast("İade geri alındı; makina yeniden stoğa döndü.");
  };
  // R20: aynı adda canlı kayıt varsa geri alma yapılmaz, nedeni söylenir.
  const restoreTedarikci = (t) => {
    const h = geriAlmaAdCakismasi(t, rawTedarikciler, "tedarikçi");
    if (h) { showToast(h, "err"); return; }
    setTedarikciler(p => p.map(x => (x.id === t.id ? { ...x, deletedAt: undefined } : x)));
    showToast("Tedarikçi geri alındı.");
  };
  // Spec 0096 R13/2, R13/5 (AC-37, AC-50): parça hammadde kırılımında geçen tedarikçi kalıcı silinmez (ham parça dizisi: çöpteki
  // parça geri alınırsa bağ kopmasın). "Çöpü boşalt" çöpteki parçaları da kalıcı sildiği için orada kalacak parçalar sayılır.
  // Spec 0140 A-R5, A-R5/2 (AC-7–AC-9, AC-59): parçanın Ana tedarikçisi ve malzemenin Ana tedarikçisi de korur.
  const korunanTedarikciler = kalemdeGecenTedarikciler(rawParts || [], rawMalzemeler || []);
  // Spec 0155 C10/2, P8 (AC-67): avans ya da mahsup hareketi olan tedarikçi kalıcı silinmez (çöpteki hareket dahil; "çöpü
  // boşalt" çöpteki hareketleri de sildiği için orada kalacak hareketlerden).
  const avansliTed = avansliTedarikciler(Array.isArray(rawHesapHareketleri) ? rawHesapHareketleri : []);
  const bosaltmadaAvansliTed = avansliTedarikciler((Array.isArray(rawHesapHareketleri) ? rawHesapHareketleri : []).filter(h => !h.deletedAt));
  const bosaltmadaKorunanTedarikciler = kalemdeGecenTedarikciler((rawParts || []).filter(x => !x.deletedAt), (rawMalzemeler || []).filter(x => !x.deletedAt));
  // Spec 0123 R1/2, R3/6, C2 (Karar 5, 27): iki harita, çizim başına. Kalıcı Sil bütün parçalardan, "çöpü boşalt" kalacaklardan.
  const setteKorunanParcalar = setteGecenParcalar(rawParts || []);
  const bosaltmadaSetteKorunanParcalar = setteGecenParcalar((rawParts || []).filter(x => !x.deletedAt));
  // Spec 0132 C7, AC-18–AC-20, AC-93: malzeme. Geri almada ad çakışması trLower ile (tek yardımcı); bir parçanın (çöpteki dahil)
  // malzeme satırında geçen malzeme kalıcı silinmez, düğme kalır ve nedeni satırda (0123 emsali). "Çöpü boşalt" kalacak parçalardan.
  const korunanMalzemeler = kullanilanMalzemeler(rawParts || []);
  const bosaltmadaKorunanMalzemeler = kullanilanMalzemeler((rawParts || []).filter(x => !x.deletedAt));
  const restoreMalzeme = (m) => {
    const h = geriAlmaAdCakismasi(m, rawMalzemeler, "malzeme");
    if (h) { showToast(h, "err"); return; }
    setMalzemeler?.(p => p.map(x => (x.id === m.id ? { ...x, deletedAt: undefined } : x)));
    showToast("Malzeme geri alındı; bağlı parçaların maliyeti yeniden hesaplanır.");
  };
  const purgeMalzeme = (m) => {
    if (korunanMalzemeler.has(String(m.id))) { showToast(KALEMDE_MALZEME_RED, "err"); return; }
    setMalzemeler?.(p => p.filter(x => x.id !== m.id)); showToast("Malzeme kalıcı olarak silindi.");
  };
  const purgeTedarikci = (t) => {
    // Spec 0140 A-R5/3 (AC-60): bildirimde sabit cümle, ad yok.
    if (korunanTedarikciler.has(String(t.id))) { showToast(`Tedarikçi kalıcı silinemez: ${tedarikciKorumaCumlesi(korunanTedarikciler.get(String(t.id)))}`, "err"); return; }
    if (avansliTed.has(String(t.id))) { showToast(AVANSLI_TEDARIKCI_NEDENI, "err"); return; }
    setTedarikciler(p => p.filter(x => x.id !== t.id)); showToast("Tedarikçi kalıcı olarak silindi.");
  };
  const restoreParti = (u) => {
    const h = geriAlmaAdCakismasi(u, rawUretimPartileri, "parti");
    if (h) { showToast(h, "err"); return; }
    setUretimPartileri(p => p.map(x => (x.id === u.id ? { ...x, deletedAt: undefined } : x)));
    showToast("Üretim partisi geri alındı; makinaların parti dağıtımı geri geldi.");
  };
  // Spec 0167 AC-69: geri almada aynı adda canlı dönem varken geri alınmaz (ad boşsa türden üretilen adla).
  const restoreDonem = (d) => {
    const ad = trLower(donemAdi(d));
    const var_ = (rawVergiDonemleri || []).find(x => x && !x.deletedAt && String(x.id) !== String(d.id) && trLower(donemAdi(x)) === ad);
    if (var_) { showToast(`Geri alınamadı: “${donemAdi(var_)}” adında bir vergi dönemi zaten var. Önce onu yeniden adlandırın.`, "err"); return; }
    // Triyaj (bulgu 5): tür içi ay çakışması (R8/3) geri almada da denetlenir.
    const cakisma = donemDogrula(d, rawVergiDonemleri || [], d.id).hata?.bitisAy;
    if (cakisma) { showToast(`Geri alınamadı: ${cakisma}`, "err"); return; }
    setVergiDonemleri(p => p.map(x => (x.id === d.id ? { ...x, deletedAt: undefined } : x)));
    showToast("Vergi dönemi geri alındı.");
  };
  const purgeDonem = (d) => { setVergiDonemleri(p => p.filter(x => x.id !== d.id)); showToast("Vergi dönemi kalıcı olarak silindi."); };
  const purgeParti = (u) => { setUretimPartileri(p => p.filter(x => x.id !== u.id)); showToast("Üretim partisi kalıcı olarak silindi."); };
  // ── Spec 0078: kasa ve gider kayıtları ──
  const hareketler = Array.isArray(rawHesapHareketleri) ? rawHesapHareketleri : [];
  // R27: hareketin geri alınması ve kalıcı silinmesi türünün iznini ister; virman ve avans ayrıca Kasa ister.
  // Spec 0151 R10/2 (AC-42): bakiye düzeltmesi `kasa_hesap` ve kasa veri yetkisi ister.
  const hareketIzinli = (h) => !!setHesapHareketleri && giderYetki && (h.tur === "virman" ? giderCanDo("virman") && kasaVeriYetki
    : h.tur === "avans" ? giderCanDo("avans") && kasaVeriYetki : h.tur === "duzeltme" ? giderCanDo("kasa_hesap") && kasaVeriYetki
      : ortakCariHareketiMi(h) ? giderCanDo("ortak_cari") && kasaVeriYetki : giderCanDo("gider_odeme")); // spec 0168 R25
  const tanimYetki = giderYetki && giderCanDo("gider_tanim");
  const kasaHesapYetki = kasaVeriYetki && giderYetki && !!setKasaHesaplari && giderCanDo("kasa_hesap");
  const cekYetki = kasaVeriYetki && giderYetki && !!setCekler && giderCanDo("gider_odeme");
  // R21: çeke bağlı canlı hareketi olan çek kalıcı silinemez (satır, boşaltma ve 30 günlük temizlik aynı yardımcıdan).
  const korunanCekler = bagliHareketiOlanCekler(hareketler);
  const geriAl = (setter, id) => setter?.(p => (p || []).map(x => (String(x.id) === String(id) ? { ...x, deletedAt: undefined } : x)));
  const kaldir = (setter, id) => setter?.(p => (p || []).filter(x => String(x.id) !== String(id)));
  // R19, R20: hareket geri alınınca bakiye ve ödeme durumu okuma anında döner; ebeveyn (çek, hesap) denetlenmez.
  // Triyaj (bulgu 1): ödeme ve mahsup bugünkü canlı hareketlerle aynı doğrulayıcılardan geçer; aşım varsa geri alınmaz.
  const restoreHareket = (h) => {
    const neden = copHareketGeriAlmaNedeni(h, { giderler: rawGiderler, hareketler, turMap: turHaritasi(giderTurleri), bugun: yerelBugun(),
      yururlukAy: appSettings?.giderAyarlari?.yururlukAy || null, tedarikciler: rawTedarikciler || [] });
    if (neden) { showToast(neden, "err"); return; }
    // Spec 0168 triyaj (bulgu 1): temettü işleminin aynı damgalı bütün hareketleri birlikte geri alınır ve birlikte silinir.
    const idler = new Set(temettuIslemKimlikleri(hareketler, h).map(String));
    setHesapHareketleri(p => (p || []).map(x => (idler.has(String(x.id)) ? { ...x, deletedAt: undefined } : x)));
    showToast(idler.size > 1 ? "Temettü işlemi geri alındı." : `${HAREKET_COP_TUR[h.tur] || "Hareket"} geri alındı.`);
  };
  const purgeHareket = (h) => {
    const idler = new Set(temettuIslemKimlikleri(hareketler, h).map(String));
    setHesapHareketleri(p => (p || []).filter(x => !idler.has(String(x.id))));
    showToast(idler.size > 1 ? "Temettü işlemi kalıcı olarak silindi." : `${HAREKET_COP_TUR[h.tur] || "Hareket"} kalıcı olarak silindi.`);
  };
  const restoreCek = (c) => { geriAl(setCekler, c.id); showToast("Çek geri alındı."); };
  const purgeCek = (c) => {
    if (korunanCekler.has(String(c.id))) { showToast(`Çek kalıcı silinemez: ${BAGLI_HAREKETLI_CEK_NEDENI}`, "err"); return; }
    kaldir(setCekler, c.id); showToast("Çek kalıcı olarak silindi.");
  };
  const restoreTanim = (t) => { geriAl(setGiderTanimlari, t.id); showToast("Tekrarlayan tanım geri alındı."); };
  const purgeTanim = (t) => { kaldir(setGiderTanimlari, t.id); showToast("Tekrarlayan tanım kalıcı olarak silindi."); };
  const restoreTur = (t) => {
    const h = geriAlmaAdCakismasi(t, giderTurleri, "gider türü");
    if (h) { showToast(h, "err"); return; }
    geriAl(setGiderTurleri, t.id); showToast("Gider türü geri alındı.");
  };
  const purgeTur = (t) => { kaldir(setGiderTurleri, t.id); showToast("Gider türü kalıcı olarak silindi."); };
  const restoreKasaHesap = (h) => {
    const c = geriAlmaAdCakismasi(h, rawKasaHesaplari, "kasa hesabı");
    if (c) { showToast(c, "err"); return; }
    geriAl(setKasaHesaplari, h.id); showToast("Kasa hesabı geri alındı.");
  };
  const purgeKasaHesap = (h) => { kaldir(setKasaHesaplari, h.id); showToast("Kasa hesabı kalıcı olarak silindi."); };
  const purgeYedekParca = (s) => { setYedekParcaSatislar?.(p => p.filter(x => x.id !== s.id)); showToast("Yedek parça satışı kalıcı olarak silindi."); };
  const emptyTrash = () => {
    // Çöpten kalıcı silinecek müşterilerin id'leri — bunlara bağlı görüşme/dosyalar kendileri
    // soft-delete edilmemiş olsa bile silinmeli (yoksa yetim FK → save çöker, bkz. purgeCustomer).
    // Ciro edilmiş çeke bağlı tahsilat ve onun müşterisi çöpte kalır (triyaj, Q7).
    const korunanOdeme = (x) => x.deletedAt && ciroluMu(x);
    const korunanMusteriIdler = new Set(rawPayments.filter(korunanOdeme).map(x => x.customerId));
    const musteriSilinir = (x) => x.deletedAt && !korunanMusteriIdler.has(x.id);
    const silinenMusteriIdler = new Set(rawCustomers.filter(musteriSilinir).map(x => x.id));
    const silinenBayiIdler = new Set(rawDealers.filter(x => x.deletedAt).map(x => x.id));
    const gorusmeSil = (g) => g.deletedAt || silinenMusteriIdler.has(g.customerId);
    const dosyaSil = (d) => d.deletedAt || silinenMusteriIdler.has(d.customerId) || (d.customerId == null && silinenBayiIdler.has(d.dealerId));
    setCustomers(p => p.filter(x => !musteriSilinir(x)));
    setServices(p => p.filter(x => !x.deletedAt));
    setPartSales?.(p => p.filter(x => !x.deletedAt));
    setPayments?.(p => p.filter(x => !x.deletedAt || korunanOdeme(x)));
    cekleriSil(rawPayments.filter(x => x.deletedAt && !korunanOdeme(x)));
    setDealers(p => p.filter(x => !x.deletedAt));
    setStock?.(p => p.filter(x => !x.deletedAt));
    setNotes?.(p => p.filter(x => !x.deletedAt));
    setKalipDefs(p => p.filter(x => !x.deletedAt));
    setParts?.(p => p.filter(x => !x.deletedAt || setteGecenParcaMi(x.id, bosaltmadaSetteKorunanParcalar))); // spec 0123 R4, AC-7
    setCustomModels(p => p.filter(x => !x.deletedAt));
    setMalzemeler?.(p => p.filter(x => !x.deletedAt || bosaltmadaKorunanMalzemeler.has(String(x.id)))); // spec 0132 AC-20
    setTeklifler?.(p => p.filter(x => !x.deletedAt));
    setFaturalar?.(p => p.filter(x => !x.deletedAt));
    setUretimFormlari?.(p => p.filter(x => !x.deletedAt));
    setGorusmeler?.(p => p.filter(x => !gorusmeSil(x)));
    rawDosyalar.filter(dosyaSil).forEach(d => window.appFiles?.remove?.(d.dosyaAdi)); // fiziksel dosyaları da sil
    setDosyalar?.(p => p.filter(x => !dosyaSil(x)));
    setPartTypeDefs?.(p => p.filter(x => !x.deletedAt));
    setCalisanlar?.(p => p.filter(x => !x.deletedAt));
    setYedekParcaSatislar?.(p => p.filter(x => !x.deletedAt));
    if (giderYetki && rawGiderler.some(x => x.deletedAt)) setGiderler?.(p => p.filter(x => !x.deletedAt));
    // Spec 0068 R11 (AC-15, AC-33): yalnız görebildiği ve silme izni olan kullanıcının boşaltması dokunur (gider satırlarıyla aynı ilke).
    const tedKorunur = (x) => bosaltmadaKorunanTedarikciler.has(String(x.id)) || bosaltmadaAvansliTed.has(String(x.id)); // spec 0155 AC-67
    if (tedarikciYetki && rawTedarikciler.some(x => x.deletedAt && !tedKorunur(x))) setTedarikciler(p => p.filter(x => !x.deletedAt || tedKorunur(x)));
    if (partiYetki && rawUretimPartileri.some(x => x.deletedAt)) setUretimPartileri(p => p.filter(x => !x.deletedAt));
    if (vergiDonemYetki && (rawVergiDonemleri || []).some(x => x.deletedAt)) setVergiDonemleri(p => p.filter(x => !x.deletedAt)); // spec 0167 C7
    if (gelirYetki && (rawDigerGelirler || []).some(x => x.deletedAt)) setDigerGelirler(p => p.filter(x => !x.deletedAt)); // spec 0170 AC-20
    if (iadeYetki && (rawIadeler || []).some(x => x.deletedAt)) setIadeler(p => p.filter(x => !x.deletedAt)); // spec 0171 R8
    // Spec 0078 R23, AC-45: altı kasa/gider bölümü; yalnız görebildiği ve izni olan kullanıcının boşaltması dokunur.
    // Hareket satırı türüne göre izinli olanlar silinir; çeke bağlı canlı hareketi olan çek kalır (R21).
    if (hareketler.some(x => x.deletedAt && hareketIzinli(x))) setHesapHareketleri(p => (Array.isArray(p) ? p.filter(x => !(x.deletedAt && hareketIzinli(x))) : p));
    if (cekYetki && cekler.some(x => x.deletedAt && !korunanCekler.has(String(x.id)))) setCekler(p => p.filter(x => !x.deletedAt || korunanCekler.has(String(x.id))));
    if (tanimYetki && rawGiderTanimlari.some(x => x.deletedAt)) setGiderTanimlari?.(p => p.filter(x => !x.deletedAt));
    if (tanimYetki && giderTurleri.some(x => x.deletedAt)) setGiderTurleri?.(p => p.filter(x => !x.deletedAt));
    if (kasaHesapYetki && rawKasaHesaplari.some(x => x.deletedAt)) setKasaHesaplari(p => p.filter(x => !x.deletedAt));
    // Spec 0123 triyaj bulgu 1 (Karar 46): sette bileşen olduğu için bırakılan parçalar bildirimde sayılır.
    const birakilanParca = (rawParts || []).filter(x => x.deletedAt && setteGecenParcaMi(x.id, bosaltmadaSetteKorunanParcalar)).length;
    showToast((korunanMusteriIdler.size || rawPayments.some(korunanOdeme)
      ? `Çöp kutusu boşaltıldı; ciro edilmiş çeke bağlı ${rawPayments.filter(korunanOdeme).length} tahsilat (ve müşterisi) çöpte bırakıldı. Önce ciroyu iptal edin.`
      : "Çöp kutusu boşaltıldı.") + setteBirakilanEki(birakilanParca));
  };

  const trashItems = useMemo(() => {
    const items = [];
    rawCustomers.filter(c => c.deletedAt).forEach(c => items.push({ key: `cust-${c.id}`, type: "Müşteri", label: c.name || "—", deletedAt: c.deletedAt, restore: () => restoreCustomer(c), purge: () => purgeCustomer(c) }));
    rawServices.filter(s => s.deletedAt).forEach(s => items.push({ key: `svc-${s.id}`, type: "Servis", label: `${trashCustomerName(s.customerId)} · ${s.type || ""}${s.date ? " · " + fmtTR(s.date) : ""}`, deletedAt: s.deletedAt, restore: () => restoreService(s), purge: () => purgeService(s) }));
    rawPartSales.filter(p => p.deletedAt).forEach(p => {
      const entityName = p.customerId ? trashCustomerName(p.customerId) : (rawDealers.find(d => d.id === p.dealerId)?.name || "—");
      const turLabel = p.tur === "YedekParca" ? "Yedek Parça Satışı" : "Extra Kalıp";
      items.push({ key: `ps-${p.id}`, type: turLabel, label: `${entityName} · ${p.ad || ""}`, deletedAt: p.deletedAt, restore: () => restorePartSale(p), purge: () => purgePartSale(p) });
    });
    rawPayments.filter(p => p.deletedAt).forEach(p => items.push({ key: `pay-${p.id}`, type: "Ödeme", label: `${trashCustomerName(p.customerId)} · ${fmtCur(p.tutar, p.currency)}`, deletedAt: p.deletedAt, restore: () => restorePayment(p), purge: () => purgePayment(p) }));
    rawDealers.filter(d => d.deletedAt).forEach(d => items.push({ key: `dealer-${d.id}`, type: "Bayi", label: d.name || "—", deletedAt: d.deletedAt, restore: () => restoreDealer(d), purge: () => purgeDealer(d) }));
    rawStock.filter(s => s.deletedAt).forEach(s => items.push({ key: `stock-${s.id}`, type: "Stok", label: `${s.model || "—"}${s.serialNo ? " · " + s.serialNo : ""}`, deletedAt: s.deletedAt, restore: () => restoreStockItem(s), purge: () => purgeStockItem(s) }));
    rawNotes.filter(n => n.deletedAt).forEach(n => items.push({ key: `note-${n.id}`, type: "Not", label: (n.content || "").slice(0, 50) || "(boş not)", deletedAt: n.deletedAt, restore: () => restoreNote(n), purge: () => purgeNote(n) }));
    rawKalipDefs.filter(k => k.deletedAt).forEach(k => items.push({ key: `kalip-${k.id}`, type: "Kalıp Tanımı", label: k.ad || "—", deletedAt: k.deletedAt, restore: () => restoreKalipDef(k), purge: () => purgeKalipDef(k) }));
    rawParts.filter(p => p.deletedAt).forEach(p => items.push({ key: `part-${p.id}`, type: "Yedek Parça Tanımı", label: p.ad || "—", deletedAt: p.deletedAt, restore: () => restorePart(p), purge: () => purgePart(p),
      neden: setteGecenParcaMi(p.id, setteKorunanParcalar) ? SETTE_PARCA_NEDENI : null })); // spec 0123 R4/3: düğme kalır, neden satırda
    (rawMalzemeler || []).filter(m => m.deletedAt).forEach(m => items.push({ key: `malzeme-${m.id}`, type: "Malzeme", label: malzemeCopEtiketi(m) || "—", deletedAt: m.deletedAt,
      restore: () => restoreMalzeme(m), purge: () => purgeMalzeme(m), neden: korunanMalzemeler.has(String(m.id)) ? KALEMDE_MALZEME_NEDENI : null })); // spec 0132 AC-19
    rawCustomModels.filter(m => m.deletedAt).forEach(m => items.push({ key: `model-${m.model}`, type: "Model", label: m.model || "—", deletedAt: m.deletedAt, restore: () => restoreCustomModel(m), purge: () => purgeCustomModel(m) }));
    rawTeklifler.filter(t => t.deletedAt).forEach(t => items.push({ key: `teklif-${t.id}`, type: t.type === "proforma" ? "Proforma" : "Teklif", label: `${t.no || "—"} · ${t.firma || "—"}`, deletedAt: t.deletedAt, restore: () => restoreTeklif(t), purge: () => purgeTeklif(t) }));
    rawFaturalar.filter(f => f.deletedAt).forEach(f => items.push({ key: `fatura-${f.id}`, type: "Fatura", label: `${f.no || "—"} · ${f.firma || "—"}`, deletedAt: f.deletedAt, restore: () => restoreFatura(f), purge: () => purgeFatura(f) }));
    rawGorusmeler.filter(g => g.deletedAt).forEach(g => items.push({ key: `gorusme-${g.id}`, type: "Görüşme", label: `${trashCustomerName(g.customerId)} · ${(g.not || "").slice(0, 50)}`, deletedAt: g.deletedAt, restore: () => restoreGorusme(g), purge: () => purgeGorusme(g) }));
    rawDosyalar.filter(d => d.deletedAt).forEach(d => {
      const sahip = d.dealerId ? (rawDealers.find(x => x.id === d.dealerId)?.name || "—") : trashCustomerName(d.customerId);
      items.push({ key: `dosya-${d.id}`, type: "Dosya", label: `${sahip} · ${d.ad || ""}`, deletedAt: d.deletedAt, restore: () => restoreDosya(d), purge: () => purgeDosya(d) });
    });
    rawUretimFormlari.filter(u => u.deletedAt).forEach(u => items.push({ key: `uretim-${u.id}`, type: "Üretim Formu", label: `${uretimFormDonemMetni(u)}${u.not ? " · " + u.not : ""}`, deletedAt: u.deletedAt, restore: () => restoreUretimFormu(u), purge: () => purgeUretimFormu(u) }));
    rawPartTypeDefs.filter(t => t.deletedAt).forEach(t => items.push({ key: `parttype-${t.id}`, type: "Parça Tipi", label: t.ad || "—", deletedAt: t.deletedAt, restore: () => restorePartTypeDef(t), purge: () => purgePartTypeDef(t) }));
    rawCalisanlar.filter(c => c.deletedAt).forEach(c => items.push({ key: `calisan-${c.id}`, type: "Çalışan", label: c.ad || "—", deletedAt: c.deletedAt, restore: () => restoreCalisan(c), purge: () => purgeCalisan(c) }));
    rawYedekParcaSatislar.filter(s => s.deletedAt).forEach(s => {
      const alici = s.aliciTipi === "musteri" ? trashCustomerName(s.musteriId) : (rawDealers.find(d => d.id === s.dealerId)?.name || "—");
      const parcaAd = parcaAdi(rawParts.find(p => String(p.id) === String(s.partId))) || "(parça)";
      items.push({ key: `ypsatis-${s.id}`, type: "Yedek Parça Satışı", label: `${alici} · ${parcaAd} · ${s.miktar || 0} adet`, deletedAt: s.deletedAt, restore: () => restoreYedekParca(s), purge: () => purgeYedekParca(s) });
    });
    // Spec 0171 R8: iade satırı (firma, model, seri, iade tarihi).
    (rawIadeler || []).filter(i => i.deletedAt).forEach(i => items.push({ key: `iade-${i.id}`, type: IADE_COP_TURU, label: iadeCopEtiketi(i, rawCustomers), deletedAt: i.deletedAt,
      restore: iadeYetki ? () => restoreIade(i) : null,
      purge: iadeYetki ? () => { setIadeler(p => p.filter(x => x.id !== i.id)); showToast("İade kalıcı olarak silindi."); } : null }));
    if (giderYetki) {
      const turAd = new Map(giderTurleri.map(t => [String(t.id), t]));
      rawGiderler.filter(g => g.deletedAt).forEach(g => {
        const tur = turAd.get(String(g.turId));
        // Personel kaleminde tutar listelenmez (R17 gizliliği); tanıma yetecek kadar bilgi gösterilir.
        const ozet = tur?.davranis === "personel" ? (g.calisanAd || "Personel") : `${g.aciklama || "—"} · ${fmtCur(g.tutar || 0, "TRY")}`;
        items.push({ key: `gider-${g.id}`, type: "Gider", label: `${tur?.ad || "Gider"} · ${ozet} · ${fmtTR(g.tarih)}`, deletedAt: g.deletedAt, restore: () => restoreGider(g), purge: () => purgeGider(g) });
      });
      // Spec 0068 R11, R21: tedarikçi ve üretim partisi; düğmeler silme izniyle (izinsizde satır görünür, düğme yok).
      rawTedarikciler.filter(t => t.deletedAt).forEach(t => items.push({ key: `tedarikci-${t.id}`, type: "Tedarikçi", label: t.ad || "—", deletedAt: t.deletedAt,
        restore: tedarikciYetki ? () => restoreTedarikci(t) : null, purge: tedarikciYetki && !korunanTedarikciler.has(String(t.id)) && !avansliTed.has(String(t.id)) ? () => purgeTedarikci(t) : null,
        neden: tedarikciKorumaSatiri(korunanTedarikciler.get(String(t.id))) || (avansliTed.has(String(t.id)) ? AVANSLI_TEDARIKCI_NEDENI : undefined) })); // spec 0140 AC-61, 0155 AC-67
      rawUretimPartileri.filter(u => u.deletedAt).forEach(u => items.push({ key: `parti-${u.id}`, type: "Üretim Partisi", label: `${u.ad || "—"} · ${u.baslangicAy || ""}${u.bitisAy ? " – " + u.bitisAy : " (açık)"}`, deletedAt: u.deletedAt,
        restore: partiYetki ? () => restoreParti(u) : null, purge: partiYetki ? () => purgeParti(u) : null }));
      // Spec 0167 C7, AC-69: vergi dönemi.
      if (vergiDonemYetki) (rawVergiDonemleri || []).filter(d => d.deletedAt).forEach(d => items.push({ key: `vergidonem-${d.id}`, type: VERGI_DONEMI_COP_TURU,
        label: vergiDonemiCopEtiketi(d, donemAdi(d)), deletedAt: d.deletedAt, restore: () => restoreDonem(d), purge: () => purgeDonem(d) }));
      // Spec 0170 R6, R17: gelir kaydı; türü silinmiş olsa da geri alınır (toplamda kalır, ekranda nedeni yazılır).
      if (gelirYetki) (rawDigerGelirler || []).filter(k => k.deletedAt).forEach(k => items.push({ key: `digergelir-${k.id}`, type: DIGER_GELIR_COP_TURU,
        label: digerGelirCopEtiketi(k, gelirTurleri), deletedAt: k.deletedAt,
        restore: () => { setDigerGelirler(p => p.map(x => (x.id === k.id ? { ...x, deletedAt: undefined } : x))); showToast("Gelir kaydı geri alındı."); },
        purge: () => { setDigerGelirler(p => p.filter(x => x.id !== k.id)); showToast("Gelir kaydı kalıcı olarak silindi."); } }));
      // Spec 0078 R23, R24: hareket, tekrarlayan tanım ve gider türü (gider yetkisi). Çeke bağlı hareket
      // çöp kutusuna girmez (R34). Etiketler sabit eşlemeden; kalem, tedarikçi ve çalışan adı yazılmaz.
      hareketler.filter(h => h.deletedAt).forEach(h => {
        const izin = hareketIzinli(h);
        // Spec 0151 R8/2 (AC-49): düzeltmenin tutarı hesabın para biriminde.
        const pb = h.tur === "duzeltme" ? rawKasaHesaplari.find(x => String(x.id) === String(h.hesapId))?.paraBirimi : undefined;
        // Spec 0155 R20 (AC-36): tedarikçi avansı tedarikçinin adını yazar (0078 R24'ün ters çevrildiği yer).
        const tedAd = h.tur === "avans" && h.tedarikciId != null ? rawTedarikciler.find(x => String(x.id) === String(h.tedarikciId))?.ad || "Silinmiş tedarikçi" : null;
        const ortakAd = h.ortakCariId != null ? (ortaklar || []).find(x => String(x.id) === String(h.ortakCariId))?.ad || "Silinmiş ortak" : null; // spec 0168 C7
        items.push({ key: `hareket-${h.id}`, type: HAREKET_COP_TUR[h.tur] || "Kasa Hareketi", label: hareketCopEtiketi(h, pb, { tedarikciAdi: tedAd, ortakAdi: ortakAd }), deletedAt: h.deletedAt,
          restore: izin ? () => restoreHareket(h) : null, purge: izin ? () => purgeHareket(h) : null });
      });
      const turMapCop = turHaritasi(giderTurleri);
      rawGiderTanimlari.filter(t => t.deletedAt).forEach(t => items.push({ key: `tanim-${t.id}`, type: "Tekrarlayan Tanım", label: tanimCopEtiketi(t, turMapCop), deletedAt: t.deletedAt,
        restore: tanimYetki ? () => restoreTanim(t) : null, purge: tanimYetki ? () => purgeTanim(t) : null }));
      giderTurleri.filter(t => t.deletedAt).forEach(t => items.push({ key: `tur-${t.id}`, type: "Gider Türü", label: t.ad || "—", deletedAt: t.deletedAt,
        restore: tanimYetki ? () => restoreTur(t) : null, purge: tanimYetki ? () => purgeTur(t) : null }));
    }
    // Spec 0078 R23: kasa hesabı ve çek kasa yetkisiyle görünür.
    if (kasaVeriYetki && giderYetki) {
      rawKasaHesaplari.filter(h => h.deletedAt).forEach(h => items.push({ key: `kasahesap-${h.id}`, type: "Kasa Hesabı", label: hesapCopEtiketi(h), deletedAt: h.deletedAt,
        restore: kasaHesapYetki ? () => restoreKasaHesap(h) : null, purge: kasaHesapYetki ? () => purgeKasaHesap(h) : null }));
      cekler.filter(c => c.deletedAt).forEach(c => items.push({ key: `cek-${c.id}`, type: "Çek", label: cekCopEtiketi(c), deletedAt: c.deletedAt,
        restore: cekYetki ? () => restoreCek(c) : null, purge: cekYetki && !korunanCekler.has(String(c.id)) ? () => purgeCek(c) : null,
        neden: korunanCekler.has(String(c.id)) ? BAGLI_HAREKETLI_CEK_NEDENI : null }));
    }
    return items.sort((a, b) => (b.deletedAt || "").localeCompare(a.deletedAt || ""));
  }, [rawHesapHareketleri, rawGiderTanimlari, rawKasaHesaplari, cekler, kasaVeriYetki, setHesapHareketleri, setKasaHesaplari, setCekler, rawGiderler, giderTurleri, giderYetki, rawTedarikciler, rawUretimPartileri, rawMalzemeler, rawVergiDonemleri, ortaklar, vergiDonemYetki, rawDigerGelirler, gelirTurleri, gelirYetki, rawIadeler, iadeYetki, tedarikciYetki, partiYetki, rawCustomers, rawServices, rawPartSales, rawPayments, rawDealers, rawStock, rawNotes, rawKalipDefs, rawParts, rawCustomModels, rawTeklifler, rawFaturalar, rawUretimFormlari, rawGorusmeler, rawDosyalar, rawPartTypeDefs, rawCalisanlar, rawYedekParcaSatislar, partStock, partStockLog]); // spec 0065: geri alma kapanışları güncel stok ve log'u görsün

  const { search: trashSearch, setSearch: setTrashSearch, page: trashPage, setPage: setTrashPage, filtered: trashItemsFiltered, paged: trashItemsPaged, perPage: TRASH_PER_PAGE } =
    useFilteredList(trashItems, { searchFields: ["type", "label"], perPage: 10 });

  return (
    <>
      <KartBolum title="Çöp Kutusu" icon="trash">
        <div className="section-desc">
          Silinen kayıtlar buraya taşınır ve <b>30 gün</b> sonra otomatik olarak kalıcı silinir. Bu süre içinde geri alabilirsiniz.
        </div>
        {trashItems.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <Btn variant="danger" onClick={() => setConfirmEmptyTrash(true)}>
              <Icon name="trash" size={14} /> Çöp Kutusunu Boşalt
            </Btn>
          </div>
        )}
        {trashItems.length === 0 ? (
          <div style={{ padding: "24px 0", textAlign: "center", color: "var(--n400, #94a3b8)", fontSize: 13 }}>Çöp kutusu boş.</div>
        ) : (
          <>
            <div style={{ position: "relative", marginBottom: 14 }}>
              <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={15} /></span>
              <input value={trashSearch} onChange={e => setTrashSearch(e.target.value)} placeholder="Tür veya kayıt ara..."
                style={{ padding: "9px 12px 9px 36px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, width: "100%", boxSizing: "border-box", fontSize: 14, background: "var(--n100, #f8fafc)", outline: "none" }} />
            </div>
            {trashItemsFiltered.length === 0 ? (
              <div style={{ padding: "24px 0", textAlign: "center", color: "var(--n400, #94a3b8)", fontSize: 13 }}>Arama sonucu bulunamadı.</div>
            ) : (
              <div style={{ border: "1px solid var(--n200, #e2e8f0)", borderRadius: 12, overflow: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr style={{ background: "var(--n100, #f8fafc)" }}>
                    {["Tür", "Kayıt", "Silinme Tarihi", ""].map(h => <th key={h} style={{ padding: "8px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)" }}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {trashItemsPaged.map(item => (
                      <tr key={item.key} style={{ borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
                        <td style={{ padding: "10px 16px", fontSize: 11, fontWeight: 800, color: "var(--amb800, #92400e)" }}>
                          <span style={{ background: "var(--ambBg2, #fef3c7)", borderRadius: 6, padding: "2px 8px" }}>{item.type}</span>
                        </td>
                        <td style={{ padding: "10px 16px", fontSize: 13, fontWeight: 600, color: "var(--n900, #0f172a)" }}>{item.label}
                          {item.neden && <div data-testid="cop-neden" style={{ fontSize: 11, fontWeight: 500, color: "var(--n500, #64748b)", marginTop: 2 }}>{item.neden}</div>}</td>
                        <td style={{ padding: "10px 16px", fontSize: 12, color: "var(--n500, #64748b)" }}>{item.deletedAt ? fmtTR(item.deletedAt.slice(0, 10)) : "—"}</td>
                        <td style={{ padding: "10px 16px", whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "nowrap" }}>
                            {item.restore && <Btn small variant="ghost" onClick={item.restore}><Icon name="refresh" size={12} /> Geri Al</Btn>}
                            {item.purge && <Btn small variant="danger" onClick={() => setConfirmPurge(item)}><Icon name="trash" size={12} /> Kalıcı Sil</Btn>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination total={trashItemsFiltered.length} page={trashPage} setPage={setTrashPage} perPage={TRASH_PER_PAGE} />
          </>
        )}
      </KartBolum>

      {confirmPurge && (
        <ConfirmDialog
          message={`"${confirmPurge.label}" kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
          onConfirm={() => { confirmPurge.purge(); setConfirmPurge(null); }}
          onCancel={() => setConfirmPurge(null)}
        />
      )}
      {confirmEmptyTrash && (
        <ConfirmDialog
          message={`Çöp kutusundaki ${trashItems.length} kayıt kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
          onConfirm={() => { emptyTrash(); setConfirmEmptyTrash(false); }}
          onCancel={() => setConfirmEmptyTrash(false)}
        />
      )}
    </>
  );
};
