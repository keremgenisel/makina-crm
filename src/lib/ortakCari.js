// Spec 0168: ortaklar cari hesabı ve temettü. Saf motor: ortak listesinin doğrulaması, ortak cari hareketinin doğrulaması,
// temettü önerisi ve planı (iki hareket tek işlemde), dağıtımın hareketlerden okunması, stopaj ödemesi. React almaz, veri
// yazmaz, saat okumaz. Kuruş tamsayısı (C8).
//
// AD TUZAĞI (C1): bu kod tabanında "ortak" PAYLAŞILAN demektir (ortak gider, kovalar.ortak, kapanisOrtaklari). Bu modülün
// adları ortak CARİyi açıkça söyler: `ortakCariId`, `ortakCariBakiyeleri`, `ORTAK_CARI_*`. Çıplak `ortakId` yazılmaz (tarama).
import { kurus, tl, tutarCoz, dovizdenLiraK } from "./gider";
import { kurCoz, KUR_BOS_HATASI as KUR_BOS } from "./kur";
import { trLower } from "./utils";
import { gecerliGunMu } from "./gecerlilik";
import { BELIRSIZ_DESEN, BELIRSIZ_HATASI } from "./tutarGirdisi";

// ── Sabitler (R6/2, R6/3, R13/2; plan turu Karar 32) ──
export const ORTAK_CARI_TUR = "ortakCari";
export const TEMETTU_STOPAJ_TUR = "temettuStopaji";
export const ORTAK_CARI_YON = Object.freeze({ GIREN: "giren", CIKAN: "cikan" });
export const ORTAK_CARI_YONLERI = Object.freeze([ORTAK_CARI_YON.GIREN, ORTAK_CARI_YON.CIKAN]);
export const TEMETTU_KAYNAK_ONEK = "temettu:";
export const ORTAK_AD_MAX = 80;
export const ORTAK_ACIKLAMA_MAX = 200;
export const ORTAK_CARI_METIN = Object.freeze({
  baslik: "Ortak carileri",
  altBaslik: "Ortağın şirkete koyduğu ve şirketten çektiği para; gider değildir. Bakiye para birimi başına ayrı izlenir, kur farkı muhasebede hesaplanır.",
  koydu: "Ortak para koydu", cekti: "Ortak para çekti", temettu: "Temettü Dağıt", ekstre: "Ekstre", bakiyeYok: "bakiye yok",
  alacak: "Ortağın şirketten alacağı", borc: "Ortağın şirkete borcu",
  bosBaslik: "Ortak tanımlanmamış", bosMetin: "Ortaklar Ayarlar › Firma › Ortaklar'dan eklenir.",
  turAdi: "Ortak cari hareketi", stopajTurAdi: "Temettü stopajı (vergi dairesi)",
  paraBirimiIbaresi: "Para birimleri ayrı izlenir; kur farkı muhasebede hesaplanır.",
  oranToplami: (t) => `Pay oranlarının toplamı %${String(t).replace(".", ",")}; 100 değil (kayıt engellenmez).`,
  aciklamaUyarisi: "Çekişin açıklaması boş; yıl sonunda adat faizinin dayanağı bu satırdır.",
  huzurHakkiIpucu: "Huzur hakkının brütü ve ödemesi personel kalemiyle girilir; gelir vergisi stopajı bu formda hesaplanmaz, muhasebe hesaplar.",
  stopajOdendi: "Ödendi işaretle", stopajOdenmedi: "Ödenmedi",
});
export const temettuAciklamasi = (yil) => `Temettü · ${yil}`;

// ── Ortak listesi (R1–R4/2) ──
export const ORTAK_AD_BOS = "Ortak adı boş bırakılamaz.";
export const ORTAK_AD_UZUN = `Ortak adı en çok ${ORTAK_AD_MAX} karakter olabilir.`;
export const ortakAdVarHatasi = (ad) => `“${ad}” adında bir ortak zaten var.`;
export const PAY_ORANI_HATASI = "Pay oranı sıfırdan büyük, en çok 100 ve en çok iki ondalıklı olmalı.";
export const ORTAK_HAREKETLI_SILINMEZ = "Bu ortağın cari hareketi var (çöp kutusundakiler dahil); silinemez.";
export const payOraniDogrula = (ham) => {
  const s = String(ham ?? "").trim();
  if (!s) return { deger: null, hata: null };
  if (BELIRSIZ_DESEN.test(s)) return { deger: null, hata: BELIRSIZ_HATASI };
  if (!/^\d+([.,]\d{1,2})?$/.test(s)) return { deger: null, hata: PAY_ORANI_HATASI };
  const n = Number(s.replace(",", "."));
  return n > 0 && n <= 100 ? { deger: n, hata: null } : { deger: null, hata: PAY_ORANI_HATASI };
};
export const ortakDogrula = (form, ortaklar = [], haricId = null) => {
  const hata = {};
  const ad = String(form?.ad ?? "").trim();
  if (!ad) hata.ad = ORTAK_AD_BOS;
  else if (ad.length > ORTAK_AD_MAX) hata.ad = ORTAK_AD_UZUN;
  else if ((ortaklar || []).some(o => o && String(o.id) !== String(haricId) && trLower(String(o.ad || "").trim()) === trLower(ad))) hata.ad = ortakAdVarHatasi(ad);
  const p = payOraniDogrula(form?.payOrani);
  if (p.hata) hata.payOrani = p.hata;
  return Object.keys(hata).length ? { hata, kayit: null } : { hata: null, kayit: { ad, ...(p.deger != null ? { payOrani: p.deger } : {}) } };
};
// R4: oranlar toplamı 100 değilse uyarı (engel değil). Hiç oran yoksa uyarı yok.
export const payOraniUyarisi = (ortaklar = []) => {
  const l = (ortaklar || []).filter(o => o && o.payOrani != null);
  if (!l.length) return null;
  const t = Math.round(l.reduce((a, o) => a + Number(o.payOrani) * 100, 0)) / 100;
  return t === 100 ? null : ORTAK_CARI_METIN.oranToplami(t);
};
export const ortakCariHareketiMi = (m) => !!m && (m.tur === ORTAK_CARI_TUR || m.tur === TEMETTU_STOPAJ_TUR);
// R3, AC-4, AC-39 (Karar 43): hareketi olan (çöpteki dahil) ortak silinemez.
export const ortakSilinebilirMi = (ortakCariId, hareketler = []) => !(hareketler || []).some(m => ortakCariHareketiMi(m) && String(m.ortakCariId) === String(ortakCariId));

// ── Ortak cari hareketi (R6–R9, R7/2, R7/3) ──
export const ORTAK_SECILMEDI = "Ortak seçilmedi.";
export const ORTAK_YON_HATASI = "Hareketin yönü seçilmedi (ortak para koydu ya da çekti).";
export const ORTAK_TARIH_HATASI = "Tarih takvimde var olan bir gün olmalı.";
export const ORTAK_GELECEK_HATASI = "Gelecek tarihli hareket girilemez.";
export const ORTAK_ACIKLAMA_UZUN = `Açıklama en çok ${ORTAK_ACIKLAMA_MAX} karakter olabilir.`;
export const ORTAK_KUR_HATASI = "Döviz hesapta kur girilmedi.";
// form: { id?, ortakCariId, yon, tarih, tutar, hesapId?, kur?, aciklama?, calisanId?, tedarikciId? }
export const ortakCariDogrula = (form, { ortaklar = [], hesaplar = [], bugun = "", eski = null } = {}) => {
  const hata = {};
  // Triyaj (bulgu 1b): temettü net hareketinin ortağı ve yönü düzenlemede değişmez (stopaj eski ortakta kalırdı).
  if (temettuHareketiMi(eski) && (String(form?.ortakCariId) !== String(eski.ortakCariId) || form?.yon !== eski.yon)) hata.ortakCariId = TEMETTU_KILITLI_NEDENI;
  const dolu = (v) => v != null && v !== "";
  if (dolu(form?.calisanId) || dolu(form?.tedarikciId)) hata.taraf = ORTAK_IKI_TARAF;
  const o = (ortaklar || []).find(x => x && String(x.id) === String(form?.ortakCariId));
  if (!dolu(form?.ortakCariId) || !o) hata.ortakCariId = ORTAK_SECILMEDI;
  if (!ORTAK_CARI_YONLERI.includes(form?.yon)) hata.yon = ORTAK_YON_HATASI;
  const tarih = String(form?.tarih ?? "");
  if (!gecerliGunMu(tarih)) hata.tarih = ORTAK_TARIH_HATASI;
  else if (bugun && tarih > bugun) hata.tarih = ORTAK_GELECEK_HATASI;
  const c = tutarCoz(form?.tutar);
  if (c.bos || c.gecersiz) hata.tutar = "Tutar sayıya çevrilemedi. Örnek: 5.000,00";
  else if (!(c.deger > 0)) hata.tutar = "Tutar sıfırdan büyük olmalı.";
  const aciklama = String(form?.aciklama ?? "").trim();
  if (aciklama.length > ORTAK_ACIKLAMA_MAX) hata.aciklama = ORTAK_ACIKLAMA_UZUN;
  let h = null;
  if (dolu(form?.hesapId)) {
    h = (hesaplar || []).find(x => String(x.id) === String(form.hesapId));
    if (!h) hata.hesapId = "Hesap bulunamadı.";
    else if (h.kapali) hata.hesapId = "Kapatılmış hesaba hareket girilemez.";
  }
  const pb = h?.paraBirimi || "TRY";
  let doviz = {}, tutar = c.deger;
  if (h && pb !== "TRY" && !hata.tutar) {
    const k = kurCoz(form?.kur); // spec 0152: kur kendi ayrıştırıcısıyla; lira karşılığı tek çarpımdan
    if (k.hata) hata.kur = k.hata === KUR_BOS ? ORTAK_KUR_HATASI : k.hata;
    else { doviz = { dovizTutar: c.deger, kur: k.deger, paraBirimi: pb }; /* tutar ayrıştırıcısı iki ondalığı aşmaz */ tutar = tl(dovizdenLiraK(c.deger, k.deger)); }
  }
  if (Object.keys(hata).length) return { hata, kayit: null, uyari: null };
  const uyari = form.yon === ORTAK_CARI_YON.CIKAN && !aciklama ? ORTAK_CARI_METIN.aciklamaUyarisi : null;
  return { hata: null, uyari, kayit: { tur: ORTAK_CARI_TUR, tarih, tutar, yon: form.yon, ortakCariId: o.id, hesapId: h ? h.id : null, ...doviz,
    ...(aciklama ? { aciklama } : {}), ...(form.kaynak ? { kaynak: form.kaynak } : {}) } };
};
export const ORTAK_IKI_TARAF = "Hareket ya bir çalışana, ya bir tedarikçiye, ya bir ortağa bağlanır; birden çoğu seçilemez.";

// Hareketin bakiyedeki para birimi ve tutarı (döviz hesapta hesabın para birimi).
export const ortakHareketPb = (m) => (m?.dovizTutar != null && m.paraBirimi && m.paraBirimi !== "TRY" ? m.paraBirimi : "TRY");
export const ortakHareketK = (m) => kurus(ortakHareketPb(m) === "TRY" ? m.tutar : m.dovizTutar);

// ── Temettü (R13–R17, Karar 32–35, 38, 39) ──
// Triyaj (bulgu 1): temettü tek işlemdir ve tek işlem olarak yönetilir. İşlemin hareketleri `kaynak` bağıyla bulunur;
// silme ve çöpten geri alma işlemin bütün hareketlerine birlikte uygulanır, düzenlemede net hareketin ortağı ve yönü kilitli.
export const temettuHareketiMi = (m) => !!m && ortakCariHareketiMi(m) && String(m.kaynak || "").startsWith(TEMETTU_KAYNAK_ONEK);
export const TEMETTU_KILITLI_NEDENI = "Temettü hareketinin ortağı ve yönü değişmez; yalnız tarih, hesap, tutar ve açıklama düzenlenir.";
export const TEMETTU_ISLEM_SILME_NOTU = "Temettü tek işlemdir: net ödeme ve stopaj birlikte çöp kutusuna taşınır, birlikte geri alınır.";
// Canlı işlemde silinecek kimlikler (silinmemiş kardeşler); çöpte geri alma ve kalıcı silme için aynı damgalı kardeşler.
export const temettuIslemKimlikleri = (hareketler = [], m) => {
  if (!temettuHareketiMi(m)) return m ? [m.id] : [];
  const l = (hareketler || []).filter(x => ortakCariHareketiMi(x) && x.kaynak === m.kaynak && (m.deletedAt ? x.deletedAt === m.deletedAt : !x.deletedAt));
  return l.length ? l.map(x => x.id) : [m.id];
};
export const TEMETTU_YIL_HATASI = "Dönem dört haneli yıl olmalı.";
export const TEMETTU_ORAN_YOK = "Temettü tarihinde geçerli vergi oranı tablosunda temettü stopaj oranı girilmemiş; Ayarlar › Firma › Vergi Ayarları.";
export const TEMETTU_VADE_HATASI = "Stopajın vadesi takvimde var olan bir gün olmalı.";
export const TEMETTU_HESAP_HATASI = "Temettü TL hesaptan ödenir.";
export const TEMETTU_BOS = "Dağıtılacak tutar girilmedi.";
export const TEMETTU_ORANSIZ = (ad) => `${ad}: pay oranı girilmemiş; öneriye girmez.`;
// R17: pay oranına göre brüt önerisi; kuruş artığı son payı olan ortağa. Oransız ortak öneriye girmez (nedeni ayrı).
export const temettuOnerisi = (toplamBrut, ortaklar = []) => {
  const brutK = kurus(tutarCoz(toplamBrut).deger || 0);
  const l = (ortaklar || []).filter(o => o && o.payOrani != null);
  const top = l.reduce((a, o) => a + Math.round(Number(o.payOrani) * 100), 0);
  const r = new Map();
  if (!top || brutK <= 0) return { paylar: r, oransiz: (ortaklar || []).filter(o => o && o.payOrani == null).map(o => TEMETTU_ORANSIZ(o.ad)) };
  let kalan = brutK;
  l.forEach((o, i) => {
    const k = i === l.length - 1 ? kalan : Math.floor(brutK * Math.round(Number(o.payOrani) * 100) / top);
    kalan -= k; r.set(String(o.id), k);
  });
  return { paylar: r, oransiz: (ortaklar || []).filter(o => o && o.payOrani == null).map(o => TEMETTU_ORANSIZ(o.ad)) };
};
// Brüt → stopaj (yuvarlanır) ve net.
export const temettuKirilimi = (brutK, oran) => { const s = Math.round(brutK * Number(oran) / 100); return { brutK, stopajK: s, netK: brutK - s }; };
// Pencere önizlemesi: tek satırın brüt metninden stopaj ve net (öteki alanlar eksikken de çizilir). Oran ya da tutar yoksa null.
export const temettuSatirOnizleme = (ham, oran) => {
  const c = tutarCoz(ham);
  if (oran == null || c.bos || c.gecersiz || !(c.deger > 0)) return null;
  return temettuKirilimi(kurus(c.deger), oran);
};
// AC-19, AC-36: tek işlem, ya hep ya hiç. form: { yil, tarih, vade, hesapId, brutler: { [ortakCariId]: metin } }.
// Dönüş { hata, hareketler } (her ortak için net ortakCari çıkan + stopaj; aynı kaynak bağı).
// `oran`: temettü tarihindeki stopaj oranı (çağıran karVergi.temettuStopajOrani ile okur; bu modül karVergi'yi içe almaz: döngü).
export const temettuPlani = (form, { ortaklar = [], hesaplar = [], oran = null, bugun = "", islemId } = {}) => {
  const hata = {};
  const yil = String(form?.yil ?? "").trim();
  if (!/^\d{4}$/.test(yil)) hata.yil = TEMETTU_YIL_HATASI;
  const tarih = String(form?.tarih ?? "");
  if (!gecerliGunMu(tarih)) hata.tarih = ORTAK_TARIH_HATASI;
  else if (bugun && tarih > bugun) hata.tarih = ORTAK_GELECEK_HATASI;
  if (!gecerliGunMu(String(form?.vade ?? ""))) hata.vade = TEMETTU_VADE_HATASI;
  if (!hata.tarih && (oran == null || !Number.isFinite(Number(oran)))) hata.oran = TEMETTU_ORAN_YOK;
  let h = null;
  if (form?.hesapId != null && form.hesapId !== "") {
    h = (hesaplar || []).find(x => String(x.id) === String(form.hesapId));
    if (!h) hata.hesapId = "Hesap bulunamadı.";
    else if (h.kapali) hata.hesapId = "Kapatılmış hesaba hareket girilemez.";
    else if ((h.paraBirimi || "TRY") !== "TRY") hata.hesapId = TEMETTU_HESAP_HATASI;
  }
  const satirlar = [];
  for (const [id, ham] of Object.entries(form?.brutler || {})) {
    if (String(ham ?? "").trim() === "") continue;
    const c = tutarCoz(ham);
    const o = (ortaklar || []).find(x => String(x.id) === String(id));
    if (!o) continue;
    if (c.gecersiz || !(c.deger > 0)) { hata[`brut.${id}`] = "Tutar sıfırdan büyük bir sayı olmalı."; continue; }
    satirlar.push({ ortak: o, brutK: kurus(c.deger) });
  }
  if (!satirlar.length && !Object.keys(hata).some(k => k.startsWith("brut."))) hata.brut = TEMETTU_BOS;
  if (Object.keys(hata).length) return { hata, hareketler: [], satirlar: [] };
  const kaynak = `${TEMETTU_KAYNAK_ONEK}${islemId}`;
  const aciklama = temettuAciklamasi(yil);
  const hareketler = [], ozet = [];
  for (const s of satirlar) {
    const k = temettuKirilimi(s.brutK, oran);
    ozet.push({ ortakCariId: s.ortak.id, ad: s.ortak.ad, ...k, oran });
    if (k.netK > 0) hareketler.push({ tur: ORTAK_CARI_TUR, tarih, tutar: tl(k.netK), yon: ORTAK_CARI_YON.CIKAN, ortakCariId: s.ortak.id, hesapId: h ? h.id : null, aciklama, kaynak });
    if (k.stopajK > 0) hareketler.push({ tur: TEMETTU_STOPAJ_TUR, tarih, tutar: tl(k.stopajK), ortakCariId: s.ortak.id, hesapId: null, odendi: false, vade: form.vade, aciklama, kaynak });
  }
  return { hata: null, hareketler, satirlar: ozet, oran };
};
// R17 (AC-47): dağıtım kayıt değildir; hareketlerden (kaynak bağıyla) okunur.
export const temettuDagitimlari = (hareketler = [], ortaklar = []) => {
  const g = new Map();
  for (const m of hareketler || []) {
    if (!m || m.deletedAt || !ortakCariHareketiMi(m) || !String(m.kaynak || "").startsWith(TEMETTU_KAYNAK_ONEK)) continue;
    if (!g.has(m.kaynak)) g.set(m.kaynak, { kaynak: m.kaynak, tarih: m.tarih, aciklama: m.aciklama || "", ortaklar: new Map() });
    const d = g.get(m.kaynak);
    if (m.tur === ORTAK_CARI_TUR) d.tarih = m.tarih; // stopajın tarihi ödeme günüdür; dağıtımın tarihi net hareketten
    const o = d.ortaklar.get(String(m.ortakCariId)) || { ortakCariId: m.ortakCariId, ad: (ortaklar || []).find(x => String(x.id) === String(m.ortakCariId))?.ad || "", netK: 0, stopajK: 0 };
    if (m.tur === ORTAK_CARI_TUR) o.netK += kurus(m.tutar); else o.stopajK += kurus(m.tutar);
    d.ortaklar.set(String(m.ortakCariId), o);
  }
  return [...g.values()].map(d => {
    const l = [...d.ortaklar.values()].map(o => ({ ...o, brutK: o.netK + o.stopajK }));
    return { ...d, ortaklar: l, brutK: l.reduce((a, o) => a + o.brutK, 0), stopajK: l.reduce((a, o) => a + o.stopajK, 0), netK: l.reduce((a, o) => a + o.netK, 0) };
  }).sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)));
};
// Karar 32: stopajın ödeme işareti hesap ve ödeme tarihi ister; işaret kaldırılınca hesapsız ve ödenmemiş döner.
export const STOPAJ_ODEME_TARIH_HATASI = "Ödeme tarihi takvimde var olan bir gün olmalı ve gelecekte olamaz.";
export const stopajOdemeDogrula = (m, { hesapId, tarih, hesaplar = [], bugun = "" } = {}) => {
  const hata = {};
  if (!gecerliGunMu(String(tarih ?? "")) || (bugun && tarih > bugun)) hata.tarih = STOPAJ_ODEME_TARIH_HATASI;
  const h = (hesaplar || []).find(x => String(x.id) === String(hesapId));
  if (!h) hata.hesapId = "Ödemenin çıktığı hesabı seçin.";
  else if (h.kapali) hata.hesapId = "Kapatılmış hesaba hareket girilemez.";
  else if ((h.paraBirimi || "TRY") !== "TRY") hata.hesapId = TEMETTU_HESAP_HATASI;
  if (Object.keys(hata).length) return { hata, kayit: null };
  return { hata: null, kayit: { ...m, odendi: true, hesapId: h.id, tarih } };
};
// Triyaj (bulgu 3): işaret kaldırılınca tarih, ödeme gününden temettünün kendi tarihine (net hareketin tarihi) döner.
export const stopajOdenmediYap = (m, hareketler = []) => {
  const net = (hareketler || []).find(x => x && !x.deletedAt && x.tur === ORTAK_CARI_TUR && m.kaynak && x.kaynak === m.kaynak);
  return { ...m, odendi: false, hesapId: null, ...(net ? { tarih: net.tarih } : {}) };
};
