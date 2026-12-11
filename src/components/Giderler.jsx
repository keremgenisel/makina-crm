import { useState, useMemo } from "react";
import { uid, fmtTR, withDeleted, copuKoru } from "../lib/utils";
import { kalemFiltresiOf } from "../lib/aramaGider";
import { useBugun } from "../hooks/useBugun";
import { odemeHatirlatmalari, hatirlatmaEsigi } from "../lib/odemeHatirlatma";
import { makeCanDo } from "../lib/permissions";
import { logAction, snapshotOnceki, hareketDuzenlemeKaydi } from "../lib/audit";
import {
  hesaplaGiderRaporu, borcOzeti, tekrarlayanUret, kdvKarsilastir, tamAylar, yururlukKapsami, turHaritasi, canliModelSeti,
  ayOf, ayEkle, ayinSonGunu, odemeleriUygula, DAVRANIS,
  tevkifatOzeti,
  GIDER_TOPLAMI_CUMLESI, VERGI_MATRAHI_NOTU,
} from "../lib/gider";
import { odemeGirisiHazirla, odemeGirisiYaz } from "../lib/formOdemesi";
import { hedefAdi as hedefAdiOf, cokHedefliMi } from "./gider/GiderAlanlari";
import { satisKdvAylar } from "../lib/giderKdv";
import { Icon, Btn, ConfirmDialog, Modal, LockConflict } from "./ui";
import { useLock } from "../hooks/useLock";
import { GiderKasaRaporuDugmesi } from "./rapor/GiderKasaRaporuDugmesi";
import { GiderForm } from "./GiderForm";
import { tl2 } from "./gider/GiderAlanlari";
import { Segment, BosDurum, UyariSeridi } from "./tasarim";
import { StatKart, TurKirilimi, TedarikciKirilimi, BorcOzeti, KalemListesi, YontemKirilimi, VERGI_KALEM_KILIDI } from "./gider/DonemRaporu";
import { AcikKalemler } from "./gider/AcikKalemler";
import { yontemKirilimlari, donemYontemKirilimi } from "../lib/odemeYontemi";
import { DigerGelirler } from "./gider/DigerGelirler"; // spec 0170 R15
import { KdvKarsilastirmaKarti } from "./gider/KdvKarsilastirmaKarti";
import { Tedarikciler } from "./gider/Tedarikciler";
import { OdemePlaniPenceresi } from "./gider/OdemePlaniPenceresi";
import { OdemeKayitPenceresi } from "./gider/OdemeKayitPenceresi";
import { dovizIzAyrintisi } from "../lib/doviz"; // spec 0152 R14/4
import { dovizKalemMi, dovizKalemIzAyrintisi, eskiKaydiArindir } from "../lib/gider"; // spec 0153, 0183 R4
import { StopajDonemleri } from "./gider/StopajDonemleri";
import { stopajBeyanAyari, stopajOdemeTarihi, stopajDonemleri } from "../lib/stopajDonemi";
import { useKilitListesi } from "../hooks/useKilitListesi";

// Giderler üst sekmesi (spec 0001, C14). Yalnız gider yetkisi olan kullanıcıya görünür (C6 kural 3).
// Hesaplar saf motorda (lib/gider.js); bu bileşen yalnız gösterir ve kayıtları yazar. Satış KDV'si
// aylık rapor motorundan alınır, yeniden hesaplanmaz (C10, lib/giderKdv.js).
const ayAdi = (ay) => { const [y, m] = ay.split("-").map(Number); const s = new Date(y, m - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" }); return s.charAt(0).toLocaleUpperCase("tr") + s.slice(1); };
const GORUNUMLER = [{ value: "rapor", label: "Dönem Raporu" }, { value: "tedarikci", label: "Tedarikler ve Ekstre" }, { value: "gelir", label: "Diğer Gelirler" }];

// Spec 0082 R1, R12: "Tedarikler ve Ekstre" görünümün adıdır, kayıt türü "Tedarikçi" kalır (R14). Spec 0088 R23/2: Üretim
// Partileri Makina Maliyeti ekranına taşındı, dönem seçicisi olmayan görünüm kalmadı. Spec 0089 R1: iki görünüm; Makina
// Kârlılığı ve Makina ve Model kalktı (maliyet sorusunun cevabı Makina Maliyeti sekmesinde).
const DONEMSIZ = new Set();
// Spec 0082 R10: bilinmeyen başlangıç görünümü (ör. kaldırılan "standart") sessizce Dönem Raporu açar.
const gecerliGorunum = (g) => (GORUNUMLER.some(x => x.value === g) ? g : "rapor");

// Spec 0178 Karar 34: vergi bağlı kalemin çöp onayındaki seçeneklerin anlamı.
export const VERGI_KALEM_SIL_METNI = "Bağlı ödeme hareketi ne olsun? \"Ödemeyi de çöpe at\" kasa bakiyesini geri getirir ve Çöp Kutusu'ndan kalemle birlikte geri alınır; \"Ödemeyi bırak\" hareketi kasada bırakır.";

export const Giderler = ({
  giderler: giderlerHam = [], setGiderler, giderTanimlari = [], setGiderTanimlari, giderTurleri = [], tedarikciler = [], setTedarikciler,
  calisanlar = [], stock = [], customers = [], standardModels = [], customModels = [], parts = [], malzemeler = [], // spec 0096 R13/5: ham parça dizisi (tedarikçi kullanımı); spec 0140: ham malzemeler (Ana tedarikçi)
  appSettings = {}, kdvRates, factory = null, rates = null, ratesErr = false, satisVerisi = {}, serverPermissions = null, showToast = () => {},
  // Spec 0003: Anasayfa'daki "Giderlerde Görüntüle" ile gelinirse ödeme süzgeci "hatirlatma" açık başlar.
  baslangicOdemeFiltresi = "",
  // Spec 0026 R3, R18: genel aramadan gelinirse görünüm, dönem ayı ve kalem süzgecinin ilk değeri (vurgu/odak yok, X8).
  baslangicGorunum = "rapor", baslangicAy = null, baslangicKalemFiltresi = null,
  // Spec 0024: ödeme bir harekettir; kalemin durumu burada hareketlerden türetilir (odemeleriUygula), yazma ham
  // diziye yapılır. hesapHareketleri verilmezse (dizi değil) saklı durum okunur. Hesap seçimi yalnız kasa yetkisiyle (C6).
  hesapHareketleri = null, setHesapHareketleri = null, kasaHesaplari = [], kasaYetki = false,
  // Spec 0047: Aylık Gider ve Kasa Raporu (App'in tek memosu; düğme ve yazdırma gider/ klasörünün dışında, R36).
  giderKasaRaporVerisi = null,
  // Spec 0046 (R24, Q8): çek cirosu için; App yalnız kasa yetkisiyle verir.
  cekler = [], setCekler = null, payments = [],
  // Triyaj bulgu 2: sunucu hareket bölümünü göndermedi (0024 öncesi sunucu); durum eski işaretten, ödeme girişi kapalı.
  hareketBolumuYok = false,
  // Spec 0084 R19 (AC-29): toplu stopaj ödemesi kalemlerin gider kilidine anlık bakar; kendi kilidini ayırt etmek için.
  aktifKullanici = "",
  // Spec 0170 R15: satışa bağlı olmayan gelirler (ham dizi, işlevsel güncelleyiciyle yazılır) ve gelir türleri.
  digerGelirler = [], setDigerGelirler = null, gelirTurleri = [],
  vergiDonemleri = null, onGoKarVergi = null, // spec 0178 R18, R19
}) => {
  const canDo = makeCanDo(serverPermissions, "giderActions");
  // Canlı yerel gün (spec 0003 C3, H1): hatırlatma kapsamı Anasayfa kartıyla aynı "bugün"e bakmalı (AC-14).
  const bugun = useBugun();
  const [gorunum, setGorunum] = useState(() => gecerliGorunum(baslangicGorunum));
  const [odemeFiltre, setOdemeFiltre] = useState(baslangicOdemeFiltresi || "");
  const [mod, setMod] = useState("ay");
  const [ay, setAy] = useState(baslangicAy || ayOf(bugun));
  const [aralik, setAralik] = useState({ bas: `${ayOf(bugun)}-01`, bit: bugun });
  const [form, setForm] = useState(null);       // null | {kalem}
  const [silinecek, setSilinecek] = useState(null);
  const [uretimSonucu, setUretimSonucu] = useState(null);
  const giderAyarlari = appSettings?.giderAyarlari || {};
  const yururlukAy = giderAyarlari.yururlukAy || null;
  // Spec 0084 R2: beyan ayarının tek okuma yolu.
  const beyan = useMemo(() => stopajBeyanAyari(giderAyarlari), [giderAyarlari]);
  const { baskasiKilitli } = useKilitListesi(aktifKullanici);
  const turMap = useMemo(() => turHaritasi(giderTurleri), [giderTurleri]);
  const giderler = useMemo(() => odemeleriUygula(giderlerHam, hesapHareketleri, turMap), [giderlerHam, hesapHareketleri, turMap]);
  // Spec 0041 R3, R4: kalemin yöntemi ödemelerden türetilir (bir kez; hareket bölümü yoksa boş, yöntem yazılmaz).
  const kirilimlar = useMemo(() => yontemKirilimlari(giderlerHam.filter(k => !k.deletedAt), hesapHareketleri, turMap), [giderlerHam, hesapHareketleri, turMap]);
  const canliModeller = useMemo(() => canliModelSeti(standardModels, customModels), [standardModels, customModels]);

  // Ödeme hatırlatıcısı (spec 0003 R8, C2): Anasayfa kartıyla AYNI saf hesap, aynı bugün ve eşik.
  const hatirlatma = useMemo(() => odemeHatirlatmalari(giderler, { turler: giderTurleri, tedarikciler, yururlukAy, esikGun: hatirlatmaEsigi(giderAyarlari), beyanAyari: beyan }, bugun),
    [giderler, giderTurleri, tedarikciler, yururlukAy, giderAyarlari, bugun, beyan]);
  // Spec 0084 R12 (AC-15): başlık düğmesinin sayısı açık DÖNEM sayar; pencere dönem seçicisinden bağımsızdır.
  const stopajSonuc = useMemo(() => stopajDonemleri(giderler, { turler: giderTurleri, yururlukAy, ayar: beyan }, bugun), [giderler, giderTurleri, yururlukAy, beyan, bugun]);
  const [stopajPenceresi, setStopajPenceresi] = useState(false);
  const hatirlatmaModu = gorunum === "rapor" && odemeFiltre === "hatirlatma";
  // Spec 0061 R1, R20, R30 (C9): açık kalemler kipi ödeme süzgecinin değeri DEĞİL, ayrı bir durumdur; yalnız Dönem Raporu'nda,
  // hatırlatma kipiyle birbirini dışlar, kaydedilmez.
  const [acikKalemlerSecili, setAcikKalemlerSecili] = useState(false);
  // Spec 0156 R14/2, C6/2: ekstrenin "Kalemde göster"i süzgeci Giderler'in kendi durumuna yazar ve beş durumu birlikte kurar
  // (görünüm, dönem kipi, ay, açık kalemler ve hatırlatma kipleri kapalı); kalem listesi yalnız rapor görünümünde çizildiği
  // için Tedarikler'den dönüşte taze kurulur ve süzgeci ilk değer olarak alır (App'e prop ya da key bumpı yok).
  const [yerelKalemFiltresi, setYerelKalemFiltresi] = useState(null);
  const kalemdeGoster = (k, tedarikciAdi) => {
    setYerelKalemFiltresi(kalemFiltresiOf(k, tedarikciAdi));
    setMod("ay"); setAy(ayOf(k.tarih)); setAcikKalemlerSecili(false); setOdemeFiltre(""); setGorunum("rapor");
  };
  const acikKalemlerModu = gorunum === "rapor" && acikKalemlerSecili && !hatirlatmaModu;
  const donemsizKip = hatirlatmaModu || acikKalemlerModu;
  const hatirlatmaKalemleri = useMemo(() => giderler.filter(k => hatirlatma.kalemIdleri.has(String(k.id))), [giderler, hatirlatma]);
  const baslangic = mod === "ay" ? `${ay}-01` : aralik.bas;
  const bitis = mod === "ay" ? ayinSonGunu(ay) : aralik.bit;
  const aralikGecerli = !!baslangic && !!bitis && baslangic <= bitis;
  const donemEtiketi = mod === "ay" ? ayAdi(ay) : `${fmtTR(aralik.bas)} – ${fmtTR(aralik.bit)}`;

  const rapor = useMemo(() => (aralikGecerli ? hesaplaGiderRaporu(
    { giderler, turler: giderTurleri, tedarikciler, stock, customers, canliModeller, yururlukAy },
    { baslangic, bitis }, { bugun },
  ) : null), [aralikGecerli, giderler, giderTurleri, tedarikciler, stock, customers, canliModeller, yururlukAy, baslangic, bitis, bugun]);
  const borc = useMemo(() => borcOzeti(giderler, { turler: giderTurleri, tedarikciler, yururlukAy }, bugun), [giderler, giderTurleri, tedarikciler, yururlukAy, bugun]);
  // Spec 0041 R10 (triyaj bulgu 2): dönem yöntem kırılımı render başına değil, rapor ya da hareketler değişince hesaplanır.
  const donemKirilimi = useMemo(() => (rapor && Array.isArray(hesapHareketleri) ? donemYontemKirilimi(rapor.kalemler, hesapHareketleri, turMap) : null), [rapor, hesapHareketleri, turMap]);

  // KDV karşılaştırması (R9, K1, K15): ay bazlı; kapsam içindeki aralık tam aylardan oluşmalı.
  // Satış KDV'si aylık rapor motorunu ay başına çalıştırır (pahalı); yalnız satış verisine ve ay listesine
  // bağlı ayrı memo'da tutulur, gider kalemi düzenlemek onu yeniden hesaplatmaz (triyaj bulgu 8a).
  const kdvAylar = useMemo(() => {
    if (!aralikGecerli) return null;
    const kapsam = yururlukKapsami({ baslangic, bitis }, yururlukAy);
    if (kapsam.durum === "oncesi") return { durum: "oncesi" };
    const aylar = tamAylar(kapsam.etkinBaslangic, bitis);
    return aylar ? { durum: "tamam", aylar } : { durum: "kismi" };
  }, [aralikGecerli, baslangic, bitis, yururlukAy]);
  const hesaplananKdv = useMemo(() => (kdvAylar?.durum === "tamam"
    ? satisKdvAylar(satisVerisi, kdvAylar.aylar, { factoryName: factory?.name || "Altuntaş Makina", kdvRates, factory, rates })
    : null), [kdvAylar, satisVerisi, factory, kdvRates, rates]);
  const kdv = useMemo(() => {
    if (!rapor || !kdvAylar) return null;
    if (kdvAylar.durum !== "tamam") return { durum: kdvAylar.durum };
    // Spec 0075 R28 (S9): KDV2 bilgi satırı; Finans kartıyla aynı kaynak (dönem kalemlerinin kesilen tevkifatı).
    // Spec 0079 R31/2: alıcının beyan edeceği satış KDV'si Finans'taki kartla aynı kaynaktan (bilgi satırı).
    return { durum: "tamam", sonuc: kdvKarsilastir(hesaplananKdv.kdv, rapor.indirilecekKdv, tevkifatOzeti(rapor.kalemler, turMap).kesilenK / 100, hesaplananKdv.aliciBeyan.TRY || 0, { ertelenenKdvTL: hesaplananKdv.ertelenen.TRY || 0, istisnaMatrahiTL: hesaplananKdv.istisnaMatrahi?.TRY || 0 }) }; // spec 0114 R18/2, spec 0164 R15/2
  }, [rapor, kdvAylar, hesaplananKdv, turMap]);

  const uretimAyi = mod === "ay" ? ay : ayOf(bugun);
  const uret = () => {
    // Spec 0084 R7/2, R9 (P1): üretilen kira kaleminin stopaj vadesi beyan döneminin ödeme tarihi.
    const u = tekrarlayanUret(giderTanimlari, giderler, uretimAyi, { turMap, calisanlar, giderAyarlari, kdvRates, uid, stopajVadeOf: (t) => stopajOdemeTarihi(t, beyan) });
    if (u.yeniKalemler.length) setGiderler(p => [...p, ...u.yeniKalemler]);
    setGiderTanimlari(p => copuKoru(u.guncelTanimlar, p)); // spec 0078 R9: tanımlar canlı gelir
    logAction({ serverPermissions, action: "tekrar_uretildi", entity: "gider", entityName: uretimAyi, detail: { ay: uretimAyi, eklenen: u.eklenen, zatenVardi: u.zatenVardi } });
    setUretimSonucu({ ay: uretimAyi, ...u });
    showToast(`${ayAdi(uretimAyi)}: ${u.eklenen} kalem eklendi, ${u.zatenVardi} kalem zaten vardı.`);
  };

  // Spec 0046 R17 + 0053 R15, R18, R24: kalem, yeni ödemeler, silinen ödemeler ve çek AYNI işleyicide yazılır (tek POST;
  // 0040 "ciro aynı yazımda hareket ister"). Form geçici kimlikle doğruladı; aynı saf fonksiyon gerçek kalemle (yeni kalemde
  // gerçek kimlik, düzenlemede kaydın taksit kimlikleri) yeniden çağrılır. Hata olursa (beklenmez) hiçbir şey yazılmaz (C3).
  // odemePlani: { tarih, kip, satirlar, mahsup, alacakliAd, silinenler }.
  const odemeHazirla = (kalemKayit, plan) => {
    const sil = new Set((plan.silinenler || []).map(String));
    const kalanHareketler = (hesapHareketleri || []).filter(h => !sil.has(String(h.id)));
    const zengin = odemeleriUygula([kalemKayit], kalanHareketler, turMap)[0];
    const dav = turMap.get(String(kalemKayit.turId))?.davranis || DAVRANIS.NORMAL;
    const iki = cokHedefliMi(zengin, dav); // spec 0054 R16
    return odemeGirisiHazirla(zengin, { turMap, hesaplar: kasaHesaplari || [], cekler, payments, hareketler: kalanHareketler, giderler: giderlerHam, bugun, yururlukAy,
      ...plan, yeniCekId: uid(), hedefAdi: (h) => hedefAdiOf(h, dav, iki), tedarikciler });
  };
  const odemeleriYaz = (k, od, silinenler = []) => {
    const yazilan = odemeGirisiYaz({ hareketler: od?.hareketler || [], cek: od?.cek || null, silinenler }, { setHesapHareketleri, setCekler, uid });
    const ad = k.aciklama || k.calisanAd || "";
    for (const h of yazilan) logAction({ serverPermissions, action: h.tur === "mahsup" ? "mahsup_edildi" : "odendi", entity: "gider", entityId: k.id, entityName: ad, detail: { tutar: h.tutar, yontem: h.yontem || null, ...dovizIzAyrintisi(h) } });
    for (const id of silinenler) {
      const h = (hesapHareketleri || []).find(x => String(x.id) === String(id));
      logAction({ serverPermissions, action: "odeme_iptal", entity: "gider", entityId: k.id, entityName: ad, detail: { tutar: h?.tutar ?? null, tarih: h?.tarih ?? null, ...dovizIzAyrintisi(h) } });
    }
    if (od?.cek) {
      const yeniCek = od.cek.yon === "verilen";
      logAction({ serverPermissions, action: yeniCek ? "olusturuldu" : "ciro_edildi", entity: "cek", entityId: od.cek.id, entityName: `${od.cek.no} · ${od.cek.banka}`, detail: { gider: k.id, hareket: yazilan.filter(h => h.cekId != null).length } });
    }
    return yazilan;
  };
  // Spec 0183 R5, R5/2: `silinenAlanlar` doğrulayıcının dönüşünden gelir (varsayılan boş dizi, boş listede
  // hiçbir alan arındırılmaz); tek çağıran gider formudur.
  const kaydet = (kayit, odemePlani = null, silinenAlanlar = []) => {
    // Spec 0178 triyaj (bulgu 1): vergi bağlı kalem gider formundan yazılmaz (taksit sınırı ve eşleme uyarısı atlanırdı).
    if (kayit.id != null && giderler.find(k => k.id === kayit.id)?.vergiDonemId != null) { showToast(VERGI_KALEM_KILIDI, "err"); setForm(null); return; }
    const plan = odemePlani && setHesapHareketleri ? odemePlani : null;
    if (kayit.id == null) {
      const yeni = { ...kayit, id: uid() };
      const od = plan ? odemeHazirla(yeni, plan) : null;
      if (od && (!od.hareketler || (od.cek && !setCekler))) { showToast("Ödeme doğrulanamadı; gider kaydedilmedi.", "err"); return; }
      setGiderler(p => [...p, yeni]);
      logAction({ serverPermissions, action: "olusturuldu", entity: "gider", entityId: yeni.id, entityName: yeni.aciklama || yeni.calisanAd || "",
        ...(dovizKalemMi(yeni) ? { detail: dovizKalemIzAyrintisi(yeni) } : {}) }); // spec 0153 R24/2 (P9: TL kalemin iz gövdesi değişmez)
      const yazilan = od ? odemeleriYaz(yeni, od) : [];
      showToast(yazilan.length ? "Gider ve ödemesi kaydedildi." : "Gider kaydedildi.");
    } else {
      const eski = giderler.find(k => k.id === kayit.id);
      const od = plan ? odemeHazirla(kayit, plan) : null;
      if (od && (!od.hareketler || (od.cek && !setCekler))) { showToast("Ödeme doğrulanamadı; gider kaydedilmedi.", "err"); return; }
      // Spec 0183 R4, R4/2: `{ ...eski, ...yeni }` doğrulayıcının sildiği anahtarı geri getirmesin; arındırma tek
      // yardımcıdan ve eski kaydın kopyası üzerinden. 0153 R1/3'ün döviz yaması bu listenin içinde (R11/2).
      setGiderler(p => p.map(k => (k.id === kayit.id ? { ...eskiKaydiArindir(k, silinenAlanlar), ...kayit } : k)));
      logAction({ serverPermissions, action: "duzenlendi", entity: "gider", entityId: kayit.id, entityName: kayit.aciklama || kayit.calisanAd || "", detail: { onceki: snapshotOnceki(eski) } });
      const yazilan = od ? odemeleriYaz(kayit, od, plan.silinenler || []) : [];
      showToast(yazilan.length || plan?.silinenler?.length ? "Gider ve ödemeleri güncellendi." : "Gider güncellendi.");
    }
    setForm(null);
  };
  // Spec 0024 R17/R18: ödeme anahtarı, kira anahtarları ve Ödeme Planı satırları aynı ödeme penceresini açar.
  // Spec 0084 R15, R16 (P5): toplu stopaj ödemesi tek yazma yolundan (0073 R20); satır başına bir hareket, tek yazım.
  const stopajOdemeKaydet = (hareketler, donem) => {
    const yazilan = odemeGirisiYaz({ hareketler }, { setHesapHareketleri, setCekler, uid });
    for (const h of yazilan) {
      const k = giderler.find(x => String(x.id) === String(h.giderId));
      logAction({ serverPermissions, action: "odendi", entity: "gider", entityId: h.giderId, entityName: k?.aciklama || "", detail: { tutar: h.tutar, yontem: h.yontem || null, donem: donem.donemAdi } });
    }
    showToast(`${donem.donemAdi}: ${yazilan.length} stopaj ödemesi kaydedildi.`);
  };
  const [odemeHedefi, setOdemeHedefi] = useState(null); // null | {kalemId, hedef: {taksitId}|{hedef}|null}
  const odemeKalemi = odemeHedefi == null ? null : giderler.find(k => k.id === odemeHedefi.kalemId) || null;
  // Hareket yazıcısı yoksa (bölümü tanımayan eski sunucu, triyaj bulgu 2) ödeme penceresi açılmaz.
  const odemeGirisi = !!setHesapHareketleri;
  const odendiDegistir = (k) => (k.vergiDonemId != null ? showToast(VERGI_KALEM_KILIDI, "err") : setOdemeHedefi({ kalemId: k.id, hedef: null }));
  const [planKalemId, setPlanKalemId] = useState(null);
  // Spec 0074 R18: 0070'in SGK toplu ödeme penceresi kalktı; SGK kendi kaleminden, bu ödeme penceresiyle ödenir.
  const planKalemi = planKalemId == null ? null : giderler.find(k => k.id === planKalemId) || null;
  const satirIsaretle = (k, r) => { setPlanKalemId(null); setOdemeHedefi({ kalemId: k.id, hedef: { taksitId: r.id } }); };
  // Spec 0064 R1, R25: gider formu, ödeme penceresi ve ödeme planı (ödendi ve hedef anahtarları pencere açar) aynı kalemin
  // TEK kilidini paylaşır; kilit burada, pencereleri açan ebeveynde alınır ki iç pencere kapanınca dıştaki kilitsiz kalmasın.
  // Yeni kalemde kimlik yok, kilit alınmaz (R17).
  const hedefDegistir = (k, hedef) => (k.vergiDonemId != null ? showToast(VERGI_KALEM_KILIDI, "err") : setOdemeHedefi({ kalemId: k.id, hedef: { hedef } }));
  // Spec 0041 R5, R13 + 0053 R17: pencere doğrulanmış girişi ({hareketler, cek}) verir; hepsi tek güncellemeyle yazılır.
  // Triyaj (bulgu 3): çöpe taşıma onayı da aynı kilidi alır; yoksa başkasının ödeme penceresi açıkken kalem çöpe gider,
  // o kullanıcı çöpteki kaleme ödeme yazardı (Kasa hesap, tedarikçi ve parti silmesiyle aynı kural).
  const kilitKalemId = odemeHedefi?.kalemId ?? form?.kalemId ?? planKalemId ?? silinecek?.id ?? null;
  const { lockConflict: giderKilidi, forceAcquire: giderKilidiDevral } = useLock("gider", kilitKalemId);
  const kilitKapat = () => { setOdemeHedefi(null); setForm(null); setPlanKalemId(null); setSilinecek(null); };
  // Spec 0073 R5, R20: düzenleme ortak yazma kapısından (kimlik korunur) ve işlem geçmişine önceki değerle.
  const odemeDuzenle = (k) => (guncellenen, onceki) => {
    odemeGirisiYaz({ guncellenenler: [guncellenen] }, { setHesapHareketleri, setCekler, uid });
    hareketDuzenlemeKaydi({ serverPermissions, guncellenen, onceki, ad: k.aciklama || k.calisanAd || "" });
    setOdemeHedefi(null);
    showToast(guncellenen.tur === "mahsup" ? "Mahsup güncellendi." : "Ödeme güncellendi.");
  };
  const odemeKaydet = (sonuc) => {
    const yazilan = odemeleriYaz(odemeKalemi, sonuc);
    showToast(yazilan[0]?.tur === "mahsup" ? "Avans mahsup edildi." : sonuc.cek ? (sonuc.cek.yon === "verilen" ? "Çek yazıldı; borç kapandı." : "Çek ciro edildi.") : yazilan.length > 1 ? `${yazilan.length} ödeme kaydedildi.` : "Ödeme kaydedildi.");
    setOdemeHedefi(null);
  };
  const odemeSil = (h) => {
    const k = odemeKalemi;
    if (setHesapHareketleri) odemeGirisiYaz({ silinenler: [h.id] }, { setHesapHareketleri, setCekler, uid }); // spec 0073 R20
    logAction({ serverPermissions, action: "odeme_iptal", entity: "gider", entityId: k.id, entityName: k.aciklama || k.calisanAd || "", detail: { tutar: h.tutar ?? null, tarih: h.tarih, ...dovizIzAyrintisi(h) } });
    showToast("Ödeme silindi.");
  };
  // Spec 0178 R14/2 (Karar 34): vergi bağı taşıyan kalemde bağlı ödemenin ne olacağı sorulur. "Ödemeyi de çöpe at" hareketleri
  // kalemle AYNI damgayla çöpe atar (Çöp Kutusu kalemi geri alınca birlikte döner, bakiye geri gelir); "Ödemeyi bırak" hareketi
  // kasada bırakır. Tek yazma yolu `odemeGirisiYaz` (damga parametresiyle).
  const sil = (odemeyiDeAt = false) => {
    if (giderKilidi) return;
    const k = silinecek;
    const zaman = new Date().toISOString();
    setGiderler(p => p.map(x => (x.id === k.id ? { ...x, deletedAt: zaman } : x)));
    if (odemeyiDeAt && setHesapHareketleri) {
      const bagli = (hesapHareketleri || []).filter(h => !h.deletedAt && String(h.giderId) === String(k.id) && h.cekId == null).map(h => h.id);
      if (bagli.length) odemeGirisiYaz({ silinenler: bagli, zaman }, { setHesapHareketleri, setCekler, uid });
    }
    logAction({ serverPermissions, action: "silindi", entity: "gider", entityId: k.id, entityName: k.aciklama || k.calisanAd || "" });
    setSilinecek(null);
    showToast("Gider çöp kutusuna taşındı.");
  };
  const liveGiderler = giderler.filter(k => !k.deletedAt);

  const ayKaydir = (n) => setAy(a => ayEkle(a, n));
  const donemSecici = (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ width: 220 }}><Segment ariaLabel="Dönem türü" options={[{ value: "ay", label: "Ay" }, { value: "aralik", label: "Tarih Aralığı" }]} value={mod} onChange={setMod} /></div>
      {mod === "ay" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 4, border: "1px solid var(--n300, #cbd5e1)", borderRadius: 8, padding: 3, background: "var(--surface, #ffffff)" }}>
          <button type="button" aria-label="Önceki ay" onClick={() => ayKaydir(-1)} style={{ border: "none", background: "none", cursor: "pointer", padding: "4px 8px" }}>‹</button>
          <input type="month" aria-label="Dönem ayı" value={ay} onChange={e => e.target.value && setAy(e.target.value)} style={{ border: "none", fontWeight: 700, fontSize: 13, background: "transparent", color: "var(--n900, #0f172a)" }} />
          <button type="button" aria-label="Sonraki ay" onClick={() => ayKaydir(1)} style={{ border: "none", background: "none", cursor: "pointer", padding: "4px 8px" }}>›</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="date" aria-label="Başlangıç tarihi" className="input" style={{ width: 150 }} value={aralik.bas} onChange={e => setAralik(a => ({ ...a, bas: e.target.value }))} />
          <span>–</span>
          <input type="date" aria-label="Bitiş tarihi" className="input" style={{ width: 150 }} value={aralik.bit} onChange={e => setAralik(a => ({ ...a, bit: e.target.value }))} />
        </div>
      )}
    </div>
  );

  const eylemDugmeleri = (
    <>
      {canDo("gider_tekrar_uret") && giderTanimlari.length > 0 && <Btn variant="ghost" onClick={uret}><Icon name="refresh" size={14} /> {ayAdi(uretimAyi)} tekrarlayan kalemlerini oluştur</Btn>}
      {canDo("gider_add") && <Btn onClick={() => setForm({ kalemId: null })}><Icon name="plus" size={14} /> Yeni Gider</Btn>}
    </>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--n900, #0f172a)" }}>Giderler</h2>
          <div style={{ fontSize: 13, color: "var(--n500, #64748b)", marginTop: 2 }}>Tüm tutarlar TL. {GIDER_TOPLAMI_CUMLESI} <span data-testid="vergi-matrahi-notu">{VERGI_MATRAHI_NOTU}</span></div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {/* Spec 0047: rapor düğmesi yalnız başlıkta (boş durum kutusunun eylemlerine girmez). */}
          <GiderKasaRaporuDugmesi veri={giderKasaRaporVerisi} kasaYetki={kasaYetki} baslangicAy={mod === "ay" ? ay : null} />
          {eylemDugmeleri}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        {/* Spec 0061 (TY kararı 2026-10-02): sekme çubuğu sıkışıp iki satıra bölünmez; sağ grup (hatırlatma, açık kalemler,
            dönem seçici) sığmazsa bütün olarak alt satıra iner. Dar pencerede sekmeler yine en çok pencere genişliğinde kalır. */}
        <div style={{ minWidth: 0, flex: "0 0 auto", maxWidth: "100%" }}><Segment ariaLabel="Görünüm" options={GORUNUMLER} value={gorunum} onChange={setGorunum} /></div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {/* Spec 0003 R8, triyaj bulgu 1: süzgeç listenin DIŞINDA da erişilebilir; seçili ay boşken (her ayın başı)
              veya yürürlük öncesiyken liste hiç çizilmediği için yalnız liste içindeki seçenek yetmez. */}
          {gorunum === "rapor" && (
            <button type="button" aria-pressed={hatirlatmaModu} data-testid="hatirlatma-dugmesi"
              onClick={() => { setAcikKalemlerSecili(false); setOdemeFiltre(hatirlatmaModu ? "" : "hatirlatma"); }}
              style={{ border: `1px solid ${hatirlatmaModu ? "var(--amb600, #d97706)" : "var(--n300, #cbd5e1)"}`, background: hatirlatmaModu ? "var(--ambBg, #fffbeb)" : "var(--surface, #ffffff)",
                color: "var(--n900, #0f172a)", borderRadius: 8, padding: "7px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              {hatirlatmaModu ? "Hatırlatma kapsamını kapat" : "Hatırlatma kapsamı"} ({hatirlatma.kalemIdleri.size})
            </button>
          )}
          {gorunum === "rapor" && (
            <button type="button" aria-pressed={acikKalemlerModu} data-testid="acik-kalemler-dugmesi"
              onClick={() => { if (!acikKalemlerModu && hatirlatmaModu) setOdemeFiltre(""); setAcikKalemlerSecili(!acikKalemlerModu); }}
              style={{ border: `1px solid ${acikKalemlerModu ? "var(--amb600, #d97706)" : "var(--n300, #cbd5e1)"}`, background: acikKalemlerModu ? "var(--ambBg, #fffbeb)" : "var(--surface, #ffffff)",
                color: "var(--n900, #0f172a)", borderRadius: 8, padding: "7px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              {acikKalemlerModu ? "Açık kalemleri kapat" : "Açık kalemler (tüm dönemler)"}
            </button>
          )}
          {/* Spec 0084 R12 (AC-15): yalnız Dönem Raporu'nda ve yalnız açık dönem varken; sayı dönem sayar. */}
          {gorunum === "rapor" && stopajSonuc.acikDonemSayisi > 0 && (
            <button type="button" data-testid="stopaj-donemleri-dugmesi" onClick={() => setStopajPenceresi(true)}
              style={{ border: "1px solid var(--n300, #cbd5e1)", background: "var(--surface, #ffffff)", color: "var(--n900, #0f172a)", borderRadius: 8, padding: "7px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              Kira stopajı ({stopajSonuc.acikDonemSayisi} dönem açık)
            </button>
          )}
          {!DONEMSIZ.has(gorunum) && (donemsizKip
            ? <fieldset disabled aria-label={`Dönem seçici (${hatirlatmaModu ? "hatırlatma kapsamında" : "açık kalemlerde"} devre dışı)`} style={{ border: 0, padding: 0, margin: 0, opacity: 0.45 }}>{donemSecici}</fieldset>
            : donemSecici)}
        </div>
      </div>
      {hareketBolumuYok && <UyariSeridi aile="uyari" testId="hareket-bolumu-yok" baslik="Ödeme kaydı şu an girilemiyor."
        metin="Sunucu bilgisayar bu sürüme güncellenmemiş; ödeme kayıtlarını tanımıyor. Ödeme durumu eski kayıttan gösteriliyor. Sunucu güncellenince ödemeler girilebilir." />}
      {giderTurleri.length === 0 && <UyariSeridi aile="bilgi" baslik="Henüz gider türü tanımlı değil." metin="Ayarlar › Giderler › Gider Türleri'nden türleri tanımlayın (önerilen türler tek tıkla eklenebilir)." />}
      {uretimSonucu && <UyariSeridi aile={uretimSonucu.eklenen ? "basari" : "bilgi"} baslik={`${ayAdi(uretimSonucu.ay)}: ${uretimSonucu.eklenen} kalem eklendi, ${uretimSonucu.zatenVardi} kalem zaten vardı.`} metin={[uretimSonucu.eklenen ? "Oluşturulan kalemler tek tek düzenlenebilir; tanım ve diğer aylar değişmez." : "Bir tanımdan bu ay için üretilip sonradan silinen kalemler yeniden oluşturulmaz.",
          ...uretimSonucu.atlanan.map(a => `${a.tanim.ad}: ${a.neden}`)].join(" ")} testId="uretim-sonucu" />}
      {!aralikGecerli && !DONEMSIZ.has(gorunum) && <UyariSeridi aile="uyari" baslik="Başlangıç tarihi bitişten sonra olamaz." />}

      {hatirlatmaModu && (
        <>
          <UyariSeridi aile="uyari" baslik={`Hatırlatma kapsamı: ${hatirlatma.kalemIdleri.size} kalem (${hatirlatma.sayilar.gecmis} vadesi geçmiş, ${hatirlatma.sayilar.yaklasan} yaklaşan)`} metin={`Hatırlatma kapsamı dönemden bağımsızdır: dönem filtresi devre dışı, tüm zamanlardaki kalemler gösteriliyor. Eşik ${hatirlatma.esikGun} gün.`} testId="hatirlatma-modu" />
          <KalemListesi kalemler={hatirlatmaKalemleri} giderTurleri={giderTurleri} tedarikciler={tedarikciler} bugun={bugun} canDo={canDo}
            onDuzenle={(k) => setForm({ kalemId: k.id })} onSil={setSilinecek} onOdendi={odemeGirisi ? odendiDegistir : null} onOdemePlani={(k) => setPlanKalemId(k.id)} onHedefDegistir={odemeGirisi ? hedefDegistir : null}
            odemeFiltre={odemeFiltre} onOdemeFiltre={setOdemeFiltre} hatirlatma={hatirlatma} yontemKirilimlari={kirilimlar} vergiDonemleri={vergiDonemleri} onGoKarVergi={onGoKarVergi} />
        </>
      )}
      {/* Spec 0061 R1, R21, R22: kip açıkken kapsam ibaresi, açık kalemler tablosu ve dönemden bağımsız borç kartı; dönem kartları gizli. */}
      {acikKalemlerModu && (
        <>
          <UyariSeridi aile="bilgi" testId="acik-kalemler-modu" baslik="Açık kalemler (tüm dönemler)"
            metin="Dönem filtresi devre dışı: yürürlük ayından bugüne kadarki bütün ödenmemiş kalemler, ödeme hedefi başına. Yaş gider tarihinden sayılır; vade ayrı sütundadır." />
          <AcikKalemler giderler={giderler} giderTurleri={giderTurleri} tedarikciler={tedarikciler} yururlukAy={yururlukAy} bugun={bugun} canDo={canDo}
            onHedefOde={odemeGirisi ? (kalemId, hedef) => setOdemeHedefi({ kalemId, hedef: { hedef } }) : null} />
          <BorcOzeti ozet={borc} />
        </>
      )}
      {gorunum === "rapor" && rapor && !donemsizKip && (
        rapor.yururlukOncesi ? (
          <>
            <BosDurum testId="gider-bos-durum" baslik="Gider verisi girilmemiş" metin={`Gider takibi ${yururlukAy ? ayAdi(yururlukAy) : "yürürlük ayından"} itibaren geçerli. Seçili dönem (${donemEtiketi}) için rakam üretilmez.`} />
            <BorcOzeti ozet={borc} />
          </>
        ) : (
          <>
            {rapor.kapsamDisi && <UyariSeridi aile="uyari" baslik={`${fmtTR(rapor.kapsamDisi.baslangic)} – ${fmtTR(rapor.kapsamDisi.bitis)} arası kapsam dışı.`} metin={`Gider takibi ${ayAdi(yururlukAy)} itibaren geçerli. Rapor ${fmtTR(yururlukKapsami({ baslangic, bitis }, yururlukAy).etkinBaslangic)} – ${fmtTR(bitis)} için üretildi.`} testId="kapsam-disi" />}
            {rapor.mukerrerUyari.length > 0 && <UyariSeridi aile="uyari" baslik="Aynı tanımdan bu dönemde birden fazla kalem var." metin={rapor.mukerrerUyari.map(m => `${m.aciklama || "Tanım"} (${m.donem}): ${m.kalemler.length} kalem`).join(", ") + ". İki kullanıcı aynı ayı aynı anda oluşturmuş olabilir; fazla olanı silin."} testId="mukerrer-uyari" />}
            {rapor.bos ? <BosDurum testId="gider-bos-durum" baslik="Bu dönemde gider kaydı yok" metin="Sıfır tutarlı bir tablo yerine bu mesaj gösterilir." eylemler={eylemDugmeleri} /> : (
              <>
                {/* Spec 0081 R1: dört özet kartı; kira stopajı kartı kaldırıldı, rakam Aylık Gider ve Kasa Raporu'nda (R2). */}
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <StatKart etiket="Toplam gider" deger={tl2(rapor.toplam)} alt={`${rapor.kalemler.length} kalem · ödenmemiş dahil`} renk="#e85d1a" />
                  <StatKart etiket="Ödenmemiş gider" deger={tl2(rapor.odenmeyen)} alt={`${rapor.odenmeyenAdet} kalem · seçili dönem`} renk="#dc2626" />
                  <StatKart etiket="Tedarikçilere açık borç (KDV dâhil)" deger={tl2(rapor.tedarikciKirilimi.tedarikciBorcu)} alt="Tüm dönemler, bugüne kadar" renk="#b91c1c" />
                  <StatKart etiket="İndirilecek KDV" deger={tl2(rapor.indirilecekKdv)} alt="Ödeme durumundan bağımsız" renk="#16a34a" />
                </div>
                {/* Spec 0067 R1, R2: kalem listesi özet kartlarının hemen altında, borç özeti onun altında tam genişlik; kovalar
                    ve kırılım kartları sonra (açık kalemler kipinin sırası). KalemListesi props'u değişmedi (R16). */}
                <KalemListesi kalemler={rapor.kalemler} giderTurleri={giderTurleri} tedarikciler={tedarikciler} bugun={bugun} canDo={canDo}
                  onDuzenle={(k) => setForm({ kalemId: k.id })} onSil={setSilinecek} onOdendi={odemeGirisi ? odendiDegistir : null} onOdemePlani={(k) => setPlanKalemId(k.id)} onHedefDegistir={odemeGirisi ? hedefDegistir : null}
                  odemeFiltre={odemeFiltre} onOdemeFiltre={setOdemeFiltre} hatirlatma={hatirlatma} yontemKirilimlari={kirilimlar} baslangicFiltre={yerelKalemFiltresi ?? baslangicKalemFiltresi} vergiDonemleri={vergiDonemleri} onGoKarVergi={onGoKarVergi} />
                <BorcOzeti ozet={borc} />
                {/* Spec 0081 R4, R15: yan kutular kapalı başlar (katlanir; durum kartın kendi iç durumu, saklanmaz); spec 0090 R7, R9 ile
                    Makina Maliyeti Kovaları kalktı, dört kutu kaldı. Tür ve KDV
                    satırı flex-start: biri açık biri kapalıyken kapalı kart açığın boyuna uzamaz (R4/3). */}
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <TurKirilimi rapor={rapor} katlanir />
                  {kdv && <KdvKarsilastirmaKarti katlanir durum={kdv.durum} sonuc={kdv.sonuc} aralikEtiketi={donemEtiketi} kaynak="Satış KDV'si Aylık Faaliyet Raporu motorundan" kisitli={rapor.kisitli || null} style={{ flex: "2 1 300px", minWidth: 0 }} />}
                </div>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <TedarikciKirilimi rapor={rapor} katlanir />
                  {donemKirilimi && <YontemKirilimi kirilim={donemKirilimi} katlanir />}
                </div>
              </>
            )}
            {rapor.bos && <BorcOzeti ozet={borc} />}
          </>
        )
      )}
      {gorunum === "gelir" && (
        <DigerGelirler digerGelirler={digerGelirler} setDigerGelirler={setDigerGelirler} gelirTurleri={gelirTurleri} baslangic={baslangic} bitis={bitis}
          donemEtiketi={donemEtiketi} aralikGecerli={aralikGecerli} canDo={canDo} serverPermissions={serverPermissions} showToast={showToast}
          aktifKullanici={aktifKullanici} bugun={bugun} />
      )}
      {gorunum === "tedarikci" && (
        <Tedarikciler tedarikciler={tedarikciler} setTedarikciler={setTedarikciler} giderler={giderler} giderTanimlari={giderTanimlari}
          hesapHareketleri={hesapHareketleri} giderTurleri={giderTurleri} yururlukAy={yururlukAy} bugun={bugun} kasaHesaplari={kasaHesaplari}
          rapor={rapor && !rapor.yururlukOncesi ? rapor : null} canDo={canDo} showToast={showToast} serverPermissions={serverPermissions} parts={parts} malzemeler={malzemeler} onKalemdeGoster={kalemdeGoster}
          setHesapHareketleri={setHesapHareketleri} avansSilebilir={kasaYetki && canDo("avans")} aktifKullanici={aktifKullanici} />
      )}

      {giderKilidi && kilitKalemId != null ? (
        <Modal title={odemeHedefi ? "Ödeme Kaydet" : form ? "Gideri Düzenle" : planKalemId != null ? "Ödeme Planı" : "Gideri Sil"} onClose={kilitKapat}>
          <LockConflict lockedBy={giderKilidi.lockedBy} lockedAt={giderKilidi.lockedAt} onForce={giderKilidiDevral} onCancel={kilitKapat} />
        </Modal>
      ) : (<>
      {planKalemi && (
        <OdemePlaniPenceresi kalem={planKalemi} davranis={turMap.get(String(planKalemi.turId))?.davranis || DAVRANIS.NORMAL} turAd={turMap.get(String(planKalemi.turId))?.ad || "Gider"}
          odemeYetkisi={canDo("gider_odeme")} onIsaretle={satirIsaretle} onClose={() => setPlanKalemId(null)} />
      )}
      {form && (
        <GiderForm rates={rates} ratesErr={ratesErr} kalem={form.kalemId != null ? giderler.find(k => k.id === form.kalemId) || null : null} giderTurleri={giderTurleri} tedarikciler={tedarikciler} calisanlar={calisanlar}
          giderler={liveGiderler} giderAyarlari={giderAyarlari} kdvRates={kdvRates} odemeDegistirebilir={canDo("gider_odeme") && !!setHesapHareketleri}
          hesaplar={kasaHesaplari} hareketler={hesapHareketleri || []} hareketBolumu={Array.isArray(hesapHareketleri)} hesapSecimi={kasaYetki}
          cekler={cekler} payments={payments} ciroYetkisi={kasaYetki && !!setCekler}
          onSave={kaydet} onCancel={() => setForm(null)} />
      )}
      {/* Spec 0046 Q7: ödeme penceresi formdan SONRA çizilir; düzenleme formunun üstünde açılır. */}
      {odemeKalemi && (
        <OdemeKayitPenceresi rates={rates} ratesErr={ratesErr} kalem={odemeKalemi} davranis={turMap.get(String(odemeKalemi.turId))?.davranis || DAVRANIS.NORMAL} turAd={turMap.get(String(odemeKalemi.turId))?.ad || "Gider"}
          turMap={turMap} hedef={odemeHedefi.hedef} hareketler={hesapHareketleri || []} hesaplar={kasaHesaplari} hesapSecimi={kasaYetki}
          odemeYetkisi={canDo("gider_odeme") && !!setHesapHareketleri} bugun={bugun} onKaydet={odemeKaydet} onSil={odemeSil} onClose={() => setOdemeHedefi(null)} giderler={giderlerHam} yururlukAy={yururlukAy}
          onDuzenle={odemeDuzenle(odemeKalemi)}
          cekler={cekler} payments={payments} ciroYetkisi={kasaYetki && !!setCekler} tedarikciler={tedarikciler} />
      )}
      {stopajPenceresi && (
        <StopajDonemleri giderler={giderler} turler={giderTurleri} turMap={turMap} yururlukAy={yururlukAy} ayar={beyan} bugun={bugun}
          hesaplar={kasaHesaplari} hesapSecimi={kasaYetki} hareketler={hesapHareketleri || []} baskasiKilitli={baskasiKilitli}
          odemeYetkisi={canDo("gider_odeme") && !!setHesapHareketleri && !hareketBolumuYok} onKaydet={stopajOdemeKaydet} onClose={() => setStopajPenceresi(false)} />
      )}
      {silinecek && silinecek.vergiDonemId != null && (
        <Modal title="Vergi ödemesi kalemi silinsin mi?" onClose={() => setSilinecek(null)} maxWidth={520}
          footer={<><Btn variant="ghost" onClick={() => setSilinecek(null)}>Vazgeç</Btn>
            <Btn variant="ghost" testId="vergi-kalem-odemeyi-birak" onClick={() => sil(false)}>Ödemeyi bırak</Btn>
            <Btn variant="danger" testId="vergi-kalem-odemeyi-de-at" onClick={() => sil(true)}><Icon name="trash" size={14} /> Ödemeyi de çöpe at</Btn></>}>
          <div data-testid="vergi-kalem-sil-onayi" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
            {`${fmtTR(silinecek.tarih)} tarihli “${silinecek.aciklama || "vergi ödemesi"}” kalemi Çöp Kutusu'na taşınacak ve taksit ödenmemiş duruma döner. `}
            {VERGI_KALEM_SIL_METNI}
          </div>
        </Modal>
      )}
      {silinecek && silinecek.vergiDonemId == null && (
        <ConfirmDialog title="Gider silinsin mi?" message={`${fmtTR(silinecek.tarih)} tarihli “${silinecek.aciklama || silinecek.calisanAd || "gider"}” kalemi Çöp Kutusu'na taşınacak. 30 gün içinde geri alınabilir.${silinecek.tanimId != null ? " Tekrarlayan tanımdan geldiği için o ay yeniden üretilmez." : ""}`}
          confirmLabel="Çöp Kutusuna Taşı" onConfirm={() => sil(false)} onCancel={() => setSilinecek(null)} />
      )}
      </>)}
    </div>
  );
};
