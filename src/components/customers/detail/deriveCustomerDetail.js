// Müşteri/makina detay görünümü türetilmiş değerleri (zaman çizelgesi + finans hesapları).
// CustomerDetailModal'daki büyük useMemo gövdesinden ayrıldı: SAF hesaplama (setState yok),
// böylece bağımsız birim-test edilebilir. Bileşen bunu useMemo içinde tek satırla çağırır.
import {
  normalizeSaleType, fmtCur, fmtTR, sumPayments, calcKalanBorc, calcCiro, isServisBorcluMu,
  isServisUcretliMi, isParcaUcretliMi, parseMoney, partSaleMusteriBorcuMu,
  sumBekleyenCek, isCekVadesiGecmis, cekBekliyorMu, parcaAdi, yedekParcaBedeli, isYedekParcaBorcluMu, tahsilEdilecekKdv, tahsilKdvOrani, UCRETSIZ_IBARESI, satisGelirTarihi,
} from "../../../lib/utils";
import { yansitilanKomisyon, kartTahsilEdildiMi } from "../../../lib/krediKarti";
import { satisTipiSecimi } from "../../../lib/ihracKayitli";
import { satisIadesi, iadeBorcPayi, IADE_METIN } from "../../../lib/iade";

export function deriveCustomerDetail({ detailView, services, partSales, payments, kdvRates, models, todayStr, factoryName, yedekParcaSatislar = [], dealers = [], parts = [], customers = [], iadeler = null }) {
    const detailHistory = detailView
      ? services.filter(s => s.customerId === detailView.id).sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      : [];
    const detailTimelineEvents = (() => {
      if (!detailView) return [];
      const ev = [];
      if (detailView.installDate || (detailView.isResale && detailView.prevOwners?.length > 0)) {
        const isDevir = detailView.isResale && detailView.prevOwners?.length > 0;
        const lastSoldDate = isDevir ? detailView.prevOwners[detailView.prevOwners.length - 1].soldDate : null;
        ev.push({
          kind: "sale", date: isDevir && lastSoldDate ? lastSoldDate : detailView.installDate, color: "var(--grn600, #16a34a)",
          title: isDevir ? "2. El Devir" : "Satış",
          tip: satisTipiSecimi(detailView), // spec 0114 ek düzeltme: ihraç kayıtlı makinada "İhraç Kayıtlı"
          desc: `${detailView.name}${detailView.fabrikaSatisBedeli ? " · " + fmtCur(detailView.fabrikaSatisBedeli, detailView.currency) : ""}${(detailView.kaliplar || []).length ? " · " + detailView.kaliplar.length + " kalıp" : ""}`,
        });
      }
      detailHistory.forEach(sv => {
        const tColor = { "İlk Çalıştırma": "var(--blu700, #1d4ed8)", "Garanti İçi": "var(--grn600, #16a34a)", "Garanti Dışı": "var(--red600, #dc2626)", "Periyodik Bakım": "var(--orTx, #c2410c)" }[sv.type] || "var(--n400, #94a3b8)";
        ev.push({ kind: "service", date: sv.date, color: tColor, title: sv.type, sv });
      });
      const kalipGroups = {};
      (partSales || []).filter(ps => ps.customerId === detailView.id && ps.tur === "Kalıp").forEach(ps => {
        const key = ps.batchId || ps.id;
        (kalipGroups[key] = kalipGroups[key] || []).push(ps);
      });
      Object.values(kalipGroups).forEach(psList => {
        // Not: eskiden a.id - b.id ile sıralanıyordu (sıralı ID = oluşturma sırası varsayımı).
        // uid() artık rastgele ID ürettiği için bu varsayım geçersiz; doğal dizi sırası
        // (partSales'e eklenme = oluşturma sırası) hem eski hem yeni veride doğru sonucu verir.
        // Teslim türü başlığa yansır (iconsuz). Açık teslimSekli varsa onu esas al (Kargo seçilip hiç
        // kargo bilgisi doldurulmasa da "(Kargo)" gösterilir). teslimSekli yoksa (eski kayıt) eski sezgiye
        // düş: Fabrika Teslim seçiliyse gösterilir; Kargo yalnız panodaysa VEYA kargo bilgisi
        // (firma/takip/tarih/kişi) doluysa gösterilir → teslim şekli hiç seçilmemiş eski düz "Kalıp
        // Verildi" kayıtları "(Kargo)" ile kirlenmez.
        const p0 = psList[0];
        const kargoBilgisiVar = !!(p0.kargoDurum || p0.kargoFirma || p0.kargoTakipNo || p0.kargoTarih || p0.kargoSorumlusu);
        const teslim = p0.teslimSekli === "fabrika" ? " (Fabrika Teslim)"
          : p0.teslimSekli === "kargo" ? " (Kargo)"
          : p0.fabrikaTeslim ? " (Fabrika Teslim)" : (kargoBilgisiVar ? " (Kargo)" : "");
        ev.push({ kind: "part", date: psList[0].tarih, color: "var(--orTx, #c2410c)", title: "Kalıp Verildi" + teslim, psList });
      });
      (partSales || []).filter(ps => ps.customerId === detailView.id && ps.tur !== "Kalıp").forEach(ps => {
        ev.push({
          kind: "part", date: ps.tarih, color: "var(--cyan, #0891b2)",
          title: "Yedek Parça Verildi",
          desc: `${ps.ad}${ps.olcu ? " (" + ps.olcu + ")" : ""}${ps.ucretsizMi ? " · " + UCRETSIZ_IBARESI : " · " + fmtCur(ps.ucret, ps.currency) + (ps.garantiDisiIslem ? " (garanti dışı işlem)" : "")}`,
          ps,
        });
      });
      // Yedek parça (kargo) satışları makina geçmişine düşer:
      // - Müşterinin KENDİ alımı (aliciTipi "musteri", bu makina) → düzenlenip silinebilir olay.
      //   TOPLU satış (aynı batchId) TEK olayda toplanır; `ypGrup` = gruptaki tüm kayıtlar, `yp` = birincil.
      // - Bayi alımından bu makinaya TAHSİS edilen parçalar → salt-okunur (borçlusu bayi).
      const parcaAdiOf = (s) => parcaAdi((parts || []).find(p => String(p.id) === String(s.partId))) || "yedek parça";
      // Teslim türü başlığa yansır: fabrika teslim → "Fabrika Teslim", aksi halde "Kargo".
      const ypBaslik = (s) => s.fabrikaTeslim ? "Yedek Parça (Fabrika Teslim)" : "Yedek Parça (Kargo)";
      const custYp = (yedekParcaSatislar || []).filter(s => !s.deletedAt && s.aliciTipi === "musteri" && Number(s.musteriId) === detailView.id);
      const ypGruplar = new Map(); // batchId (yoksa id) → kayıtlar
      for (const s of custYp) { const k = s.batchId != null ? "b:" + s.batchId : "s:" + s.id; if (!ypGruplar.has(k)) ypGruplar.set(k, []); ypGruplar.get(k).push(s); }
      for (const kayitlar of ypGruplar.values()) {
        const ilk = kayitlar[0];
        ev.push({
          kind: "part", date: ilk.tarih, color: "var(--cyan, #0891b2)",
          title: ypBaslik(ilk),
          desc: kayitlar.map(s => `${s.miktar} adet ${parcaAdiOf(s)}`).join(", "),
          yp: ilk, ypGrup: kayitlar,
        });
      }
      // Bayi/dış firma/müşteri alımından bu makinaya TAHSİS edilen parça (salt-okunur). Müşteri-alıcı
      // kendi makinasına satışlar yukarıda işlendi, atla. Başlıkta Kargo/Fabrika Teslim GÖSTERİLMEZ;
      // bunun yerine alıcı TÜRÜ parantez içinde (ör. "Yedek Parça (anlaşmasız servis)"), kim tahsis etti
      // (alıcı ADI) açıklamaya yazılır.
      const tahsisEdenTip = (s) => s.aliciTipi === "musteri" ? "Müşteri" : s.disFirma ? "Anlaşmasız Servis" : "Bayi";
      const tahsisEdenAd = (s) =>
        s.aliciTipi === "musteri" ? ((customers || []).find(c => c.id === Number(s.musteriId))?.name || "müşteri")
        : s.disFirma ? (s.disFirmaAd || "anlaşmasız servis")
        : ((dealers || []).find(d => d.id === s.dealerId)?.name || "bayi");
      // Tahsisleri BATCH (satın alma) bazında TEK olayda topla: bir batch birden çok parça satırı (kalem)
      // içerebilir; her kalemin bu makinaya tahsis edilen toplam adedi ayrı yazılır, kalem>1 ise "N kalem".
      const tahsisGruplari = new Map(); // batch anahtarı → { tip, ad, tarih, kalemler:[{miktar,parca}] }
      (yedekParcaSatislar || []).forEach(s => {
        if (s.deletedAt) return;
        if (s.aliciTipi === "musteri" && Number(s.musteriId) === detailView.id) return;
        const buMakina = (s.tahsisler || []).filter(t => t.customerId === detailView.id);
        if (!buMakina.length) return;
        const miktar = buMakina.reduce((sum, t) => sum + (parseInt(t.miktar) || 0), 0);
        // Olay tarihi = TAHSİS tarihi (satış tarihi DEĞİL). Başlangıç "" → ilk tahsisin tarihi kazanır;
        // birden çok tahsiste en geç tahsis tarihi. Eski (tarihsiz) tahsis kayıtları için s.tarih'e düşer.
        const sonTarih = buMakina.reduce((mx, t) => { const d = String(t.tarih || s.tarih || ""); return d > mx ? d : mx; }, "");
        const key = s.batchId != null ? "b:" + s.batchId : "s:" + s.id;
        // satisId: satıra tıklayınca Stok > Yedek Parça Satışı'nda bu satışa odaklanmak için (batch'te
        // ilk kayıt; Stok sekmesi id'yi batch'e göre bulup vurguluyor). Salt-okunur kalır, düzenleme değil.
        if (!tahsisGruplari.has(key)) tahsisGruplari.set(key, { tip: tahsisEdenTip(s), ad: tahsisEdenAd(s), tarih: sonTarih, kalemler: [], satisId: s.id });
        const g = tahsisGruplari.get(key);
        g.kalemler.push({ miktar, parca: parcaAdiOf(s) });
        if (sonTarih > g.tarih) g.tarih = sonTarih;
      });
      for (const g of tahsisGruplari.values()) {
        const kalemMetni = g.kalemler.map(k => `${k.miktar} adet ${k.parca}`).join(", ");
        const kalemEk = g.kalemler.length > 1 ? ` · ${g.kalemler.length} kalem` : "";
        ev.push({
          kind: "part", date: g.tarih, color: "var(--cyan, #0891b2)",
          title: `Yedek Parça (${g.tip})${kalemEk}`,
          desc: `${kalemMetni} · ${g.ad} tarafından tahsis edildi`,
          ypTahsisId: g.satisId, // tıklayınca Stok'taki satışa git (salt-okunur)
        });
      }
      (payments || []).filter(p => p.customerId === detailView.id).forEach(p => {
        // Ödeme yöntemi artık pil (badge) olarak gösteriliyor (kalıp/yedek parça ile tutarlı); desc'te
        // yalnız çek vadesi kalır (yöntemin kendisi pilde). Çekin tahsil durumu ayrı toggle butonunda.
        const yontemTxt = p.yontem === "Çek" ? ` · Vade: ${p.vadeTarihi ? fmtTR(p.vadeTarihi) : "—"}` : "";
        const cur = p.currency || detailView.currency;
        const not = p.not ? " · " + p.not : "";
        // Kredi kartı komisyonu müşteriye yansıtılmış makina ödemesinde ÜÇLÜ KIRILIM göster:
        // saklanan tutar = mal + KDV (borca sayılan); çekilen kart = tutar + komisyon. mal/KDV'yi ayır (Finance formülü).
        const km = yansitilanKomisyon(p);
        let tutarTxt;
        if (km > 0) {
          const oran = tahsilKdvOrani(normalizeSaleType(detailView.faturali), p.tarih, kdvRates, detailView) / 100; // spec 0079 revizyon 2
          const tutar = parseMoney(p.tutar);
          const mal = oran > 0 ? (tutar - km * oran) / (1 + oran) : tutar;
          const kdv = tutar - mal;
          tutarTxt = `Ödeme: ${fmtCur(mal, cur)} · Komisyon: ${fmtCur(km, cur)}${kdv > 0 ? ` · KDV: ${fmtCur(kdv, cur)}` : ""} · Çekilen kart: ${fmtCur(tutar + km, cur)}`;
        } else {
          tutarTxt = fmtCur(p.tutar, cur);
        }
        ev.push({
          kind: "payment", date: p.tarih, color: "var(--teal, #0d9488)",
          title: "Kapora/Ödeme",
          desc: `${tutarTxt}${yontemTxt}${not}`,
          payment: p,
        });
      });
      // Ödeme planı: yalnızca AÇIK taksitler gösterilir — tahsil edilince taksit eventi
      // kaybolur, yerine normal Kapora/Ödeme eventi gelir (çift gösterim olmaz)
      (detailView.odemePlani || []).filter(r => !r.odemeId).forEach(r => {
        const gecikti = r.vadeTarihi && r.vadeTarihi < todayStr;
        ev.push({
          kind: "taksit", date: r.vadeTarihi || todayStr, color: gecikti ? "var(--red600, #dc2626)" : "#f59e0b",
          title: "Taksit Vadesi",
          desc: `${fmtCur(r.tutar, detailView.currency)}${gecikti ? " · Vadesi geçti" : " · Bekliyor"}`,
          taksit: r, taksitGecikti: gecikti,
        });
      });
      if (detailView.warrantyEnd) {
        const dolmus = detailView.warrantyEnd < todayStr;
        ev.push({
          kind: "warranty", date: detailView.warrantyEnd, color: dolmus ? "var(--red600, #dc2626)" : "#f59e0b",
          title: dolmus ? "Garanti Süresi Doldu" : "Garanti Bitişi",
          desc: dolmus ? "Garanti süresi sona erdi" : "Garanti süresi bu tarihte sona erecek",
        });
      }
      // Spec 0171 R30 (AC-54): makina iadesi zaman çizelgesinde kendi olayıyla (iade tarihinde).
      const iade = iadeler ? satisIadesi(iadeler, detailView.id) : null;
      if (iade) ev.push({ kind: "iade", date: iade.tarih, color: "var(--red600, #dc2626)", title: IADE_METIN.baslik, iade });
      return ev.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    })();
    const detailModelInfo = detailView ? models.find(m => m.model === detailView.model) : null;
    const detailWarrantyOk = detailView?.warrantyEnd && detailView.warrantyEnd >= todayStr;
    const detailToplamOdeme = detailView ? sumPayments(detailView.id, payments) : 0;
    // Spec 0171 R14/2: iade borçtan düşer (verilmezse eski hesap).
    const detailIadePayi = detailView && iadeler ? iadeBorcPayi(iadeler, detailView.id) : 0;
    const detailKalanBorcSaf = detailView ? calcKalanBorc(detailView, payments, kdvRates, iadeler) : 0;
    const detailCiro = detailKalanBorcSaf + detailToplamOdeme + detailIadePayi; // ciro SAF kalır (komisyon ciro değil, çift sayım olmaz)
    // Yansıtılan kart komisyonu (henüz hesaba geçmemiş bloke ödemelerden): müşteriden çekilen kart tutarı
    // borca dahil → gösterilen Kalan Borç, Borçlu Firmalar / Beklenen Tahsilat ile tutarlı (çekilen kart = Bloke).
    const detailBlokeKomisyon = detailView ? payments
      .filter(p => p.customerId === detailView.id && !p.deletedAt && p.yontem === "Kredi Kartı" && p.kartKomisyonu && Number(p.kartKomisyonu.blokajGun) > 0 && !kartTahsilEdildiMi(p.kartKomisyonu, todayStr))
      .reduce((s, p) => s + yansitilanKomisyon(p), 0) : 0;
    // Gösterim: YUVARLANMAMIŞ kalan borç + komisyon → yalnız bir kez (fmtCur) yuvarlanır. calcKalanBorc'un
    // içindeki Math.round ile komisyonu toplamak çift yuvarlama yapıp Beklenen Tahsilat'la 1 TL saptırıyordu;
    // burada ham ciro − alınan ödeme kullanılır (matematiksel olarak kartın netTutar'ına eşit).
    const detailKalanBorcHam = detailView ? Math.max(0, calcCiro(detailView, kdvRates, payments) - detailIadePayi - detailToplamOdeme) : 0;
    const detailKalanBorc = detailKalanBorcHam + detailBlokeKomisyon; // gösterim: yansıtılan komisyon dahil (tek yuvarlama)

    const detailEkBorcByCur = {};
    if (detailView) {
      const ekle = (cur, tutar) => { if (tutar > 0) detailEkBorcByCur[cur] = (detailEkBorcByCur[cur] || 0) + tutar; };
      services.filter(s => s.customerId === detailView.id && isServisBorcluMu(s, factoryName)).forEach(s => {
        if (isServisUcretliMi(s, factoryName)) {
          const tutar = parseMoney(s.servisUcreti);
          ekle(s.currency || "TRY", tutar + tahsilEdilecekKdv(s.faturaTipi, tutar, satisGelirTarihi(s, s.date), kdvRates, s));
        }
        if (isParcaUcretliMi(s)) {
          const tutar = parseMoney(s.parcaUcreti);
          ekle(s.parcaCurrency || s.currency || "TRY", tutar + tahsilEdilecekKdv(s.faturaTipi, tutar, satisGelirTarihi(s, s.date), kdvRates, s));
        }
      });
      // Spec 0007 (K4): bayinin / dış firmanın sattığı kalıp müşterinin borcu değildir (kalipBorcTarafi).
      (partSales || []).filter(p => p.customerId === detailView.id && partSaleMusteriBorcuMu(p, factoryName)).forEach(p => {
        const tutar = parseMoney(p.ucret);
        ekle(p.currency || "TRY", tutar + tahsilEdilecekKdv(p.faturaTipi, tutar, satisGelirTarihi(p, p.tarih), kdvRates, p));
      });
      // Bu müşteriye yapılan ödenmemiş yedek parça (kargo) satışları da borç
      (yedekParcaSatislar || []).filter(s => s.aliciTipi === "musteri" && Number(s.musteriId) === detailView.id && isYedekParcaBorcluMu(s)).forEach(s => {
        const bedel = yedekParcaBedeli(s);
        ekle(s.currency || "TRY", bedel + tahsilEdilecekKdv(s.faturaTipi, bedel, satisGelirTarihi(s, s.tarih), kdvRates, s));
      });
    }
    const detailMainCur = detailView?.currency || "TRY";
    const detailEkBorcAyniPB = detailEkBorcByCur[detailMainCur] || 0;
    const detailEkBorcDigerPB = Object.entries(detailEkBorcByCur).filter(([cur]) => cur !== detailMainCur);
    const detailKalanBorcToplam = detailKalanBorc + detailEkBorcAyniPB;
    const detailBekleyenCek = detailView ? sumBekleyenCek(detailView.id, payments) : 0;
    // Açık taksitler: sarı şerit için toplam + en yakın vade + gecikme durumu
    const acikTaksitler = detailView ? (detailView.odemePlani || []).filter(r => !r.odemeId) : [];
    const detailBekleyenTaksit = acikTaksitler.reduce((t, r) => t + parseMoney(r.tutar), 0);
    const detailTaksitGecikmisVar = acikTaksitler.some(r => r.vadeTarihi && r.vadeTarihi < todayStr);
    const detailEnYakinTaksitVade = acikTaksitler.map(r => r.vadeTarihi).filter(Boolean).sort()[0] || "";
    const detailEnYakinCekVade = detailView ? (payments.filter(pm => pm.customerId === detailView.id && cekBekliyorMu(pm)).map(pm => pm.vadeTarihi).filter(Boolean).sort()[0] || "") : "";
    const detailBekleyenCekler = detailView ? payments.filter(p => p.customerId === detailView.id && cekBekliyorMu(p)) : [];
    const detailCekVadesiGecmisVar = detailBekleyenCekler.some(isCekVadesiGecmis);
    const detailKalipSatisAdedi = detailView ? (partSales || []).filter(p => p.customerId === detailView.id && p.tur === "Kalıp").length : 0;

    let detailServisNet = 0, detailServisKdv = 0;
    let detailExtraKalipNet = 0, detailExtraKalipKdv = 0;
    let detailYedekParcaNet = 0, detailYedekParcaKdv = 0;
    if (detailView) {
      services.filter(s => s.customerId === detailView.id).forEach(s => {
        if (isServisUcretliMi(s, factoryName) && (s.currency || "TRY") === detailMainCur) {
          const tutar = parseMoney(s.servisUcreti);
          detailServisNet += tutar;
          detailServisKdv += tahsilEdilecekKdv(s.faturaTipi, tutar, satisGelirTarihi(s, s.date), kdvRates, s);
        }
        if (isParcaUcretliMi(s) && (s.parcaCurrency || s.currency || "TRY") === detailMainCur) {
          const tutar = parseMoney(s.parcaUcreti);
          detailServisNet += tutar;
          detailServisKdv += tahsilEdilecekKdv(s.faturaTipi, tutar, satisGelirTarihi(s, s.date), kdvRates, s);
        }
      });
      (partSales || []).filter(p => p.customerId === detailView.id && p.tur === "Kalıp" && !p.ucretsizMi && (p.currency || "TRY") === detailMainCur).forEach(p => {
        const tutar = parseMoney(p.ucret);
        detailExtraKalipNet += tutar;
        detailExtraKalipKdv += tahsilEdilecekKdv(p.faturaTipi, tutar, satisGelirTarihi(p, p.tarih), kdvRates, p);
      });
      (yedekParcaSatislar || []).filter(s => !s.deletedAt && s.aliciTipi === "musteri" && Number(s.musteriId) === detailView.id && (s.currency || "TRY") === detailMainCur).forEach(s => {
        const tutar = yedekParcaBedeli(s);
        detailYedekParcaNet += tutar;
        detailYedekParcaKdv += tahsilEdilecekKdv(s.faturaTipi, tutar, satisGelirTarihi(s, s.tarih), kdvRates, s);
      });
    }

    const detailLastTransferDate = detailView?.prevOwners?.length > 0 ? detailView.prevOwners[detailView.prevOwners.length - 1].soldDate : null;
    const detailBorcFromPrevOwner = !!(detailView && detailLastTransferDate && (
      detailKalanBorc > 0 ||
      services.some(s => s.customerId === detailView.id && isServisBorcluMu(s, factoryName) && s.date && s.date < detailLastTransferDate) ||
      (partSales || []).some(p => p.customerId === detailView.id && partSaleMusteriBorcuMu(p, factoryName) && p.tarih && p.tarih < detailLastTransferDate)
    ));

    return {
      detailHistory, detailTimelineEvents, detailModelInfo, detailWarrantyOk,
      detailToplamOdeme, detailKalanBorc, detailCiro, detailEkBorcAyniPB, detailEkBorcDigerPB,
      detailKalanBorcToplam, detailBekleyenCek, detailEnYakinCekVade, detailBekleyenTaksit, detailTaksitGecikmisVar, detailEnYakinTaksitVade, detailCekVadesiGecmisVar, detailMainCur, detailKalipSatisAdedi,
      detailBorcFromPrevOwner, detailServisNet, detailServisKdv, detailExtraKalipNet, detailExtraKalipKdv,
      detailYedekParcaNet, detailYedekParcaKdv,
    };
}
