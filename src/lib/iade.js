// Spec 0171: satıştan iade (yalnız makina, Karar 18). Saf motor: doğrulama, satıştan kayıt anında dondurulan tutarlar,
// dönem özeti, geri ödeme sınırı. React almaz, saat okumaz (`bugun` parametreden).
//
// Kayıt (C12): `{ id, satisTur: "makina", satisId, tarih, paraBirimi, kur?, neden?, aciklama?, donmus, deletedAt? }`.
// `donmus` (R6/2, Karar 34): satıştan kayıt anında okunan kural ve tutarlar; hesap bunlarla yapılır, satış sonradan düzeltilse
// de iadenin rakamı değişmez (dönemsellik). Tutar girilmez: makina tam iade edilir (R4) ve satış başına tek iade vardır (R5).
//   faturaTipi, matrah (faturaBedeliOf), netTutar (gercekSatisBedeli: raporun ve Kâr ve Vergi'nin saydığı ciro),
//   toplamKdv, bizKdv, tevkifat, tevkifatPay?, tevkifatPayda?, ihrac?, istisna?, ertelenenKdv?,
//   ciro (calcCiro: borcun tabanı, R14/2).
// KDV tek kapıdan (C5): `satisKdvBolumu`; ikinci bir KDV hesabı yazılmaz (AC-33 taraması).
import {
  satisKdvBolumu, calcCiro, gercekSatisBedeli, faturaBedeliOf, sumPayments, satisGelirTarihi,
  IADE_SATIS_MAKINA, iadeBorcPayi, iadeliMusteriIdleri, iadeEdildiMi,
} from "./utils";
import { gecerliGunMu } from "./gecerlilik";
import { kurCoz, KUR_KAYNAK, dovizMi } from "./kur";
import { tutarCoz, kurus, dovizdenLiraK } from "./gider";
import { BELIRSIZ_DESEN, BELIRSIZ_HATASI } from "./tutarGirdisi";

export { IADE_SATIS_MAKINA, iadeBorcPayi, iadeliMusteriIdleri, iadeEdildiMi };
export const IADE_ODEME_TUR = "iadeOdemesi"; // R23/2: sekizinci hareket türü
export const IADE_METIN_MAX = 200; // R7
export const IADE_TUR_ADI = "Satıştan iade";
export const IADE_ODEME_TUR_ADI = "İade geri ödemesi";

export const IADE_METIN = Object.freeze({
  baslik: "Satıştan İade",
  // C2: çöpe atma ile iade farkı ekranda yazılır.
  ayrim: "İade satışı kendi ayında bırakır, iadeyi kendi tarihinin ayında ciro ve KDV'den düşer ve makinayı stoğa döndürür. Çöpe atmak ise satışı geçmiş ayların raporlarından da siler; yanlış girilmiş kayıt için kullanılır.",
  tamIade: "Makina tam iade edilir; tutar satıştan alınır (kısmi bedel indirimi iade değildir).",
  finansAltYazi: "Dönemde iade edilen makinaların KDV hariç bedeli (KDV altında); ciro ve Ödenmesi Muhtemel KDV bundan düşer.",
  tarihYok: "İade tarihi geçerli bir gün olmalı.",
  gelecek: "İade tarihi gelecekte olamaz.",
  satistanOnce: "İade tarihi satış tarihinden önce olamaz.",
  satisYok: "Satış bulunamadı.",
  zatenVar: "Bu satışın iadesi zaten kayıtlı.",
  uzun: `En çok ${IADE_METIN_MAX} karakter.`,
  kurYok: "Döviz satışın iadesinde iade günü kuru gerekir.",
  tipDegisti: "Satışın fatura tipi ya da KDV kuralı iadeden sonra değişti; iadenin tutarı ve KDV'si iade günündeki kurala göre kaldı.",
  satisSilinmis: "satışı silinmiş",
  iadeEdildi: "İade edildi",
  // Karar 44: satış düzenlemesi kilitlenmez; iadenin rakamı satıştan dondurulduğu için değişmez.
  satisDuzenlemeUyarisi: "Bu makina iade edildi. Satışta yapılan değişiklik iadenin dondurulmuş tutarını değiştirmez; fatura tipi değişirse iade satırında uyarı görünür.",
  stokCakisma: "Stokta aynı model ve seriden canlı bir satır var; iade satırı yine yazılır, seriyi kontrol edin.",
  donusYok: "Dönen makina stokta yok (yeniden satıldı ya da silindi); iade silinemez.",
  // R25
  silSoru: "Bu iadenin geri ödemesi var. Geri ödemeye ne olsun?",
  silGeriOdemeyiSil: "Geri ödemeyi de sil",
  silGeriOdemeyiBirak: "Geri ödemeyi bırak",
  birakNotu: "İadesi silindi",
  // R23, Karar 40
  odemeBaslik: "Geri ödeme",
  odemeHesapYok: "Geri ödemenin çıkacağı hesabı seçin.",
  odemeHesapPb: "Hesap iadenin para biriminde olmalı.",
  odemeHesapKapali: "Hesap kapalı.",
  odemeTutar: "Tutar sıfırdan büyük olmalı.",
  odemeTahsilatYok: "Bu satıştan tahsil edilmiş tutar yok; geri ödeme girilemez.",
  odemeSinir: (s) => `Geri ödeme tahsil edilen tutarı aşamaz (en çok ${s}).`,
  odemeDuzenleme: "İade geri ödemesi müşteri detayındaki iadeden ya da Kasa'dan düzenlenir.",
  partiIbaresi: (n) => `${n} makina iade edildi, stokta.`,
  raporNot: "İade kendi ayında ciro ve KDV'den düşülür; satışın ayı ve fatura tipi kırılımları değişmez.",
  kdvDipnot: "Bu ay doğan KDV'den satıştan iadelerin KDV'si düşüldü.",
});

const tl = (k) => k / 100;
const metinOf = (v) => String(v ?? "").trim();

// ── Dondurma (R6/2, Karar 34) ─────────────────────────────────────────────────────────────────────────
export const iadeGoruntusu = (c, { kdvRates, payments = [] } = {}) => {
  // Spec 0184 R11/3: iade faturayı ters çevirir; KDV oranı faturanın tarihinden. İadenin kendi ayı (`iade.tarih`) değişmez.
  const b = satisKdvBolumu(c.faturali, c.faturaBedeli, satisGelirTarihi(c, c.installDate), kdvRates, c);
  const yuvarla = (x) => tl(kurus(x));
  return {
    faturaTipi: c.faturali || "",
    matrah: yuvarla(faturaBedeliOf(c)),
    netTutar: yuvarla(gercekSatisBedeli(c)),
    toplamKdv: yuvarla(b.toplamKdv), bizKdv: yuvarla(b.bizKdv), tevkifat: yuvarla(b.tevkifat),
    ...(b.tevkifatli ? { tevkifatPay: b.pay, tevkifatPayda: b.payda } : {}),
    // İşaretlerin kendi alan adları (`ihracKayitli`, `kdvIstisnali`) yalnız kendi modüllerinde yazılır (0114 C12, 0164 C3).
    ...(b.ihracKayitli ? { ihrac: true, ertelenenKdv: yuvarla(b.ertelenenKdv) } : {}),
    ...(b.kdvIstisnali ? { istisna: true } : {}),
    ciro: yuvarla(calcCiro(c, kdvRates, payments)),
  };
};

// R6/2, AC-38: satışın kuralı iadeden sonra değişti mi (uyarı; rakam değişmez).
export const iadeTipUyarisi = (iade, c, kdvRates) => {
  if (!iade?.donmus || !c) return null;
  const d = iade.donmus;
  const b = satisKdvBolumu(c.faturali, c.faturaBedeli, satisGelirTarihi(c, c.installDate), kdvRates, c); // spec 0184 R11/3
  const degisti = (c.faturali || "") !== d.faturaTipi || !!b.ihracKayitli !== !!d.ihrac || !!b.kdvIstisnali !== !!d.istisna
    || (b.tevkifatli ? b.pay : null) !== (d.tevkifatPay ?? null) || (b.tevkifatli ? b.payda : null) !== (d.tevkifatPayda ?? null);
  return degisti ? IADE_METIN.tipDegisti : null;
};

export const canliIadeler = (iadeler = []) => (iadeler || []).filter(i => i && !i.deletedAt);
export const satisIadesi = (iadeler = [], musteriId) => canliIadeler(iadeler).find(i => i.satisTur === IADE_SATIS_MAKINA && String(i.satisId) === String(musteriId)) || null;

// ── Doğrulama (R1, R2, R2/2, R4, R5, R7, C14; AC-1, AC-4, AC-45, AC-47, AC-50) ───────────────────────────
export const iadeDogrula = (form = {}, { musteri, iadeler = [], bugun, kdvRates, payments = [] } = {}) => {
  const hata = {};
  if (!musteri || musteri.deletedAt) return { hata: { satis: IADE_METIN.satisYok }, kayit: null };
  if (satisIadesi(iadeler, musteri.id)) return { hata: { satis: IADE_METIN.zatenVar }, kayit: null };
  const tarih = String(form.tarih ?? "");
  if (!gecerliGunMu(tarih)) hata.tarih = IADE_METIN.tarihYok;
  else if (bugun && tarih > bugun) hata.tarih = IADE_METIN.gelecek;
  else if (musteri.installDate && tarih < musteri.installDate) hata.tarih = IADE_METIN.satistanOnce;
  const neden = metinOf(form.neden), aciklama = metinOf(form.aciklama);
  if (neden.length > IADE_METIN_MAX) hata.neden = IADE_METIN.uzun;
  if (aciklama.length > IADE_METIN_MAX) hata.aciklama = IADE_METIN.uzun;
  const paraBirimi = musteri.currency || "TRY"; // C14: satıştan okunur, değiştirilemez
  let kur = null;
  if (dovizMi(paraBirimi)) {
    const k = kurCoz(form.kur, { kaynak: form._kurKaynak === KUR_KAYNAK.ONERI ? KUR_KAYNAK.ONERI : KUR_KAYNAK.ELLE });
    if (k.hata) hata.kur = String(form.kur ?? "").trim() ? k.hata : IADE_METIN.kurYok; else kur = k.deger;
  }
  if (Object.keys(hata).length) return { hata, kayit: null };
  const kayit = { satisTur: IADE_SATIS_MAKINA, satisId: musteri.id, tarih, paraBirimi, ...(kur != null ? { kur } : {}),
    ...(neden ? { neden } : {}), ...(aciklama ? { aciklama } : {}), donmus: iadeGoruntusu(musteri, { kdvRates, payments }) };
  return { hata: null, kayit };
};

// ── Dönem özeti (R9–R11, R8/2; aylık rapor alanı `satistanIade`) ─────────────────────────────────────────
const ekle = (o, pb, v) => { if (v) o[pb] = tl(kurus((o[pb] || 0) + v)); };
export const iadeOzeti = (iadeler = [], aralik = {}, { customers = [] } = {}) => {
  const { baslangic, bitis } = aralik || {};
  const l = canliIadeler(iadeler).filter(i => i.tarih && (!baslangic || i.tarih >= baslangic) && (!bitis || i.tarih <= bitis))
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || String(a.id).localeCompare(String(b.id)));
  if (!l.length) return null;
  const musteri = new Map((customers || []).map(c => [String(c.id), c]));
  const net = {}, kdv = {}, toplamKdv = {}, aliciBeyan = {}, ertelenen = {};
  let tlK = 0;
  const detay = l.map(i => {
    const d = i.donmus || {}, pb = i.paraBirimi || "TRY", c = musteri.get(String(i.satisId));
    ekle(net, pb, d.netTutar); ekle(kdv, pb, d.bizKdv); ekle(toplamKdv, pb, d.toplamKdv);
    if (d.tevkifat) ekle(aliciBeyan, pb, d.tevkifat);
    if (d.ertelenenKdv) ekle(ertelenen, pb, d.ertelenenKdv);
    tlK += pb === "TRY" ? kurus(d.netTutar) : (i.kur > 0 ? dovizdenLiraK(d.netTutar, i.kur) : 0);
    return { id: i.id, tarih: i.tarih, firma: c ? (c.name || c.firma || "—") : "—", model: c?.model || "", seri: c?.serialNo || "", paraBirimi: pb,
      faturaTipi: d.faturaTipi, net: d.netTutar || 0, kdv: d.bizKdv || 0, ...(c?.deletedAt || !c ? { satisSilinmis: true } : {}) };
  });
  const kursuz = l.filter(i => (i.paraBirimi || "TRY") !== "TRY" && !(i.kur > 0)).length;
  return { adet: l.length, net, kdv, toplamKdv, ...(Object.keys(aliciBeyan).length ? { aliciBeyan } : {}),
    ...(Object.keys(ertelenen).length ? { ertelenen } : {}), tlK, ...(kursuz ? { kursuz } : {}), detay };
};
// Kâr ve Vergi (R12, Karar 42): ayların özetlerinden lira kuruşu (TRY artı döviz × iadenin kuru).
export const iadeKzToplami = (ozetler = []) => (ozetler || []).reduce((a, o) => a + (o?.tlK || 0), 0);

// ── Parti ibaresi (Karar 35, AC-29, AC-30) ───────────────────────────────────────────────────────────────
export const partiIadeSayisi = (stock = [], partiId) =>
  (stock || []).filter(s => s && !s.deletedAt && s.iadeId != null && s.partiId != null && String(s.partiId) === String(partiId)).length;

// ── Geri ödeme (R23, R23/2, Karar 40) ───────────────────────────────────────────────────────────────────
export const iadeOdemeleri = (hareketler = [], iadeId) =>
  (hareketler || []).filter(m => m && !m.deletedAt && m.tur === IADE_ODEME_TUR && String(m.iadeId) === String(iadeId));
// Hareketin iadenin para birimindeki tutarı (dövizde `dovizTutar`, TL'de `tutar`).
export const iadeOdemeTutari = (m) => (m?.dovizTutar != null ? Number(m.dovizTutar) : Number(m?.tutar)) || 0;
// Sınır: bu satıştan tahsil edilmiş tutar eksi öteki geri ödemeler (iadenin para biriminde).
export const iadeOdemeSiniri = (iade, { payments = [], hareketler = [], haricId = null } = {}) => {
  const tahsil = sumPayments(iade?.satisId, payments || []);
  const odenen = iadeOdemeleri(hareketler, iade?.id).filter(m => haricId == null || String(m.id) !== String(haricId)).reduce((a, m) => a + iadeOdemeTutari(m), 0);
  return { tahsil: tl(kurus(tahsil)), kalan: Math.max(0, tl(kurus(tahsil) - kurus(odenen))) };
};
export const iadeOdemeDogrula = (form = {}, { iade, hesaplar = [], payments = [], hareketler = [], bugun, haricId = null } = {}) => {
  const hata = {};
  const tarih = String(form.tarih ?? "");
  if (!gecerliGunMu(tarih)) hata.tarih = IADE_METIN.tarihYok;
  else if (bugun && tarih > bugun) hata.tarih = IADE_METIN.gelecek;
  const pb = iade?.paraBirimi || "TRY";
  const hesap = (hesaplar || []).find(h => h && !h.deletedAt && String(h.id) === String(form.hesapId));
  if (!hesap) hata.hesapId = IADE_METIN.odemeHesapYok;
  else if (hesap.kapali) hata.hesapId = IADE_METIN.odemeHesapKapali;
  else if ((hesap.paraBirimi || "TRY") !== pb) hata.hesapId = IADE_METIN.odemeHesapPb;
  const s = iadeOdemeSiniri(iade, { payments, hareketler, haricId });
  let tutar = 0;
  if (typeof form.tutar === "string" && BELIRSIZ_DESEN.test(form.tutar)) hata.tutar = BELIRSIZ_HATASI;
  else {
    const c = tutarCoz(form.tutar);
    tutar = c.bos || c.gecersiz ? 0 : tl(kurus(c.deger));
    if (!(tutar > 0)) hata.tutar = IADE_METIN.odemeTutar;
    else if (!(s.tahsil > 0)) hata.tutar = IADE_METIN.odemeTahsilatYok;
    else if (kurus(tutar) > kurus(s.kalan)) hata.tutar = IADE_METIN.odemeSinir(s.kalan.toLocaleString("tr-TR", { minimumFractionDigits: 2 }));
  }
  const aciklama = metinOf(form.aciklama);
  if (aciklama.length > IADE_METIN_MAX) hata.aciklama = IADE_METIN.uzun;
  if (Object.keys(hata).length) return { hata, hareket: null };
  // Kasa hareketlerinde `tutar` TL'dir (spec 0152); döviz geri ödemede hesaptan çıkan `dovizTutar`, lira karşılığı iadenin kuruyla.
  const doviz = dovizMi(pb);
  const hareket = { tur: IADE_ODEME_TUR, tarih, hesapId: hesap.id, iadeId: iade.id,
    tutar: doviz ? tl(dovizdenLiraK(tutar, iade.kur)) : tutar, ...(doviz ? { dovizTutar: tutar, kur: iade.kur, paraBirimi: pb } : {}),
    ...(aciklama ? { aciklama } : {}) };
  return { hata: null, hareket };
};

// R25: iade silinirken geri ödemenin bırakılması (bağ düşer, açıklamaya iadenin silindiği yazılır).
export const geriOdemeyiBirak = (m) => {
  const { iadeId: _iadeId, ...r } = m;
  return { ...r, aciklama: [m.aciklama, IADE_METIN.birakNotu].filter(Boolean).join(" · ") };
};

// Para metni (ekranlar için).
export const iadeTutarMetni = (n, pb = "TRY") => `${Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${pb === "TRY" ? "₺" : pb}`;

// ── Dışa aktarma (R15, AC-15): müşteri raporunun sonuna iki sütun (0114 deseni); kayıt yoksa boş. ─────────────
export const IADE_EXPORT_HEAD = ["İade Tutarı", "İade Tarihi"];
export const iadeExportHucreleri = (c, iadeler = []) => {
  const i = c ? satisIadesi(iadeler, c.id) : null;
  return i ? [i.donmus?.netTutar ?? "", i.tarih || ""] : ["", ""];
};
