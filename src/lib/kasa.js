// Kasa, banka ve kredi kartı hesapları (spec 0024 A; R1, R2, R6–R8, R15, R16; C1, C3, C5): saf motor. React'sız.
// Bakiye saklanmaz, hareketlerden türetilir (C1). Bir para hareketi ya gideri doğurur ya bir borcu kapatır: ödeme,
// virman ve tahsilat hiçbir gider üretmez (C3). Çift kayıt defteri değildir (C2).
// Hareket (bölüm `hesapHareketleri`): {id, tur: "odeme"|"virman", tarih, tutar, yontem, hesapId, karsiHesapId, giderId,
// taksitId, tamKapatir, kaynak, gocKaynak, aciklama}. Müşteri tahsilatı `payments[].hesapId` ile bakiyeye girer (R6).
import { cekDurumuOf, tahsilatTarihiOf, yerelBugun, fmtCur } from "./utils";
import { gecerliGunMu } from "./gecerlilik";
import { cevrimOku, dovizAlanlariYaz, dovizHareketMi, CEK_DOVIZ_NEDENI, YALNIZ_TL_NEDENI, dovizKurusu, karsiKurusu, paraMetni as dovizParaMetni } from "./doviz";
import { kartTahsilEdildiMi } from "./krediKarti";
import { satisTahsilatKalemleri, paraBirimiUyumluMu, SATIS_KAYNAK, SATIS_KAYNAK_AD } from "./satisTahsilat";
import { aliciAd } from "./yedekParcaSatis";
import { hareketPaylari, hareketHedefPaylari } from "./odemeYontemi";
import { tutarCoz, kurus, tl, satirliMi, odemeHedefKalaniK, davranisOf, odemeHedefleri, turHaritasi, maasKurus, ekOdemeKurus, sgkDavranisiMi, DAVRANIS, HEDEF, odemeleriUygula, hedefDovizKipi, dovizKalemMi, DOVIZ_LIRA_SIFIR_HATASI, kalemVergiKirilimi, kalemParaBirimi } from "./gider";
import { kurCoz, KUR_KAYNAK } from "./kur";
import { IADE_ODEME_TUR, IADE_ODEME_TUR_ADI } from "./iade"; // spec 0171 R23/2: sekizinci hareket türü
import { ORTAK_CARI_TUR, TEMETTU_STOPAJ_TUR, ORTAK_CARI_YON, ORTAK_IKI_TARAF, TEMETTU_KAYNAK_ONEK, ortakHareketPb, ortakHareketK } from "./ortakCari";
// Spec 0070 R28, 0074 R22: SGK kalemine avans mahsubu yapılamaz (tek metin; avans çalışanın borcu, SGK kurumun alacağı).
export const SGK_MAHSUP_HATASI = "SGK kalemine avans mahsubu yapılamaz; SGK kuruma ödenir.";

export const HESAP_TURLERI = [{ value: "kasa", label: "Kasa" }, { value: "banka", label: "Banka" }, { value: "kart", label: "Kredi kartı" }];
export const HESAP_TUR_AD = Object.fromEntries(HESAP_TURLERI.map(t => [t.value, t.label]));
export const HESAPSIZ_NOTU = "Bakiye, hesabı belirtilmiş hareket ve tahsilatları sayar. Hesabı belirtilmemiş kayıtlar aşağıda ayrıca listelenir.";

const PARA = ["TRY", "USD", "EUR"];
// Spec 0155 R11: geri ödeme avans türünün giren yönüdür (0151'in yön adları; yeni tür yok).
export const AVANS_YON = Object.freeze({ GIREN: "giren", CIKAN: "cikan" });

// ── Spec 0151: bakiye düzeltme hareketi (R1–R12) ─────────────────────────────────────────────────────────────────────────
// Kayıt `{ tur: "duzeltme", tarih, tutar (pozitif), yon: "giren"|"cikan", hesapId, aciklama? }`; yöntem taşımaz (R9/3). Yön
// bakiyenin işaretine göredir (P1): `giren` bakiyeyi artırır, kartta borcu azaltır. Tür adı TEK sabit (C2/2, AC-52).
export const DUZELTME_TUR = "duzeltme";
export const DUZELTME_TUR_ADI = "Bakiye düzeltmesi";
export const DUZELTME_YON = Object.freeze({ GIREN: "giren", CIKAN: "cikan" });
export const HEDEF_BAKIYE_ETIKETI = "Hedef bakiye";
export const HEDEF_BORC_ETIKETI = "Hedef borç";
export const DUZELTME_ESIT_NEDENI = "Hedef bugünkü bakiyeyle aynı; düzeltme gerekmiyor.";
export const DUZELTME_HEDEF_NEDENI = "Hedef sayıya çevrilemedi. Örnek: 12.500,00";
export const DUZELTME_HEDEF_BOS = "Hedef girilmedi; kaydetmek için hedef rakamı yazın."; // triyaj (bulgu 2), AC-14
export const DUZELTME_TARIH_NEDENI = "Tarih girilmedi ya da takvimde olmayan bir gün.";
export const DUZELTME_GELECEK_NEDENI = "Gelecek tarihli düzeltme yazılamaz.";
export const DUZELTME_KAPALI_NEDENI = "Kapalı hesabın bakiyesi düzeltilemez; önce hesabı açın.";
export const DUZELTME_NEGATIF_UYARISI = "Kasa bakiyesi eksiye düşecek; doğruysa kaydedebilirsiniz.";
export const DUZELTME_DUZENLENMEZ_NEDENI = "Bakiye düzeltmesi düzenlenmez; silip yeniden düzeltin.";
export const duzeltmeIbaresi = (n) => `Giren ve çıkan, ${n} bakiye düzeltmesini içerir.`;
// Yönün ekrandaki adı: kartta borcun yönü, öteki hesaplarda bakiyenin (P1).
export const duzeltmeYonAdi = (yon, kart = false) => (kart ? (yon === DUZELTME_YON.GIREN ? "borç azalır" : "borç artar") : (yon === DUZELTME_YON.GIREN ? "hesaba giren" : "hesaptan çıkan"));
export const duzeltmeMi = (m) => m?.tur === DUZELTME_TUR;

// R1, C5: ad zorunlu ve benzersiz; tür ve para birimi sabit listeden; hareketi olan hesabın para birimi değişmez.
export const hesapDogrula = (form, hesaplar = [], { hareketVar = false } = {}) => {
  const hatalar = {};
  const ad = String(form?.ad || "").trim();
  if (!ad) hatalar.ad = "Hesap adı girilmedi.";
  else if (hesaplar.some(h => String(h.id) !== String(form?.id) && String(h.ad || "").trim().toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr"))) hatalar.ad = `“${ad}” adında bir hesap zaten var.`;
  if (!HESAP_TUR_AD[form?.tur]) hatalar.tur = "Hesap türü seçilmedi.";
  if (!PARA.includes(form?.paraBirimi)) hatalar.paraBirimi = "Para birimi seçilmedi.";
  const eski = hesaplar.find(h => String(h.id) === String(form?.id));
  if (eski && hareketVar && eski.paraBirimi !== form?.paraBirimi) hatalar.paraBirimi = "Hareketi olan hesabın para birimi değiştirilemez.";
  const acilis = Number(String(form?.acilisBakiyesi ?? "").replace(/\./g, "").replace(",", ".")) || 0;
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  // C5: kredi kartında açılış tutarı BORÇ olarak girilir, bakiye negatif saklanır.
  const acilisBakiyesi = form.tur === "kart" ? -Math.abs(acilis) : acilis;
  return { hatalar, kayit: { ...form, ad, acilisBakiyesi, kapali: !!form.kapali } };
};

// Spec 0040 R6 (AC-22) + 0044 R5, C9: para bir hesaba girdi mi. TEK KURAL, bakiyenin bütün tahsilat kaynakları için:
// çekte yalnız "tahsil edildi" (ciro edilen çek gelire girer ama bankaya girmez), kredi kartında blokaj bitip para hesaba
// geçince, nakit ve havalede hemen. Servis, Extra Kalıp ve yedek parçada ayrıca "ödendi" işaretli olmalı.
const tahsilatSayilirMi = (r, bugun, { odendiGerekli = false } = {}) => !r.deletedAt && r.hesapId != null && (!odendiGerekli || r.odendi === true)
  && (r.yontem !== "Çek" || cekDurumuOf(r) === "tahsil")
  && (r.yontem !== "Kredi Kartı" || kartTahsilEdildiMi(r.kartKomisyonu, bugun));

// Spec 0044 R15: bakiyenin girdileri tek veri nesnesinde. Ad çözümü motorda (R10), ekran yalnız çizer.
const veriOf = (v = {}) => ({ payments: [], services: [], partSales: [], yedekParcaSatislar: [], customers: [], dealers: [], factory: null, kdvRates: undefined, bugun: null, cekler: [], ...v });
// Spec 0049 B (R10, Q4; AC-14): verilen çekin ödendiği gün (geçmişin son "odendi" satırı). Tek tanım; cek.js yeniden dışa verir.
export const verilenCekOdemeTarihi = (cek) => {
  if (!cek || cek.durum !== "odendi") return null;
  const g = (cek.gecmis || []).filter(x => x?.durum === "odendi").map(x => x.tarih).filter(Boolean).sort();
  return g[g.length - 1] || null;
};
const odenmisVerilenCek = (c) => !!c && c.yon === "verilen" && c.durum === "odendi" && c.hesapId != null;
const satisOps = (v) => ({ factoryName: v.factory?.name || "Altuntaş Makina", kdvRates: v.kdvRates });
const firmaAdi = (kaynak, r, v) => {
  if (kaynak === SATIS_KAYNAK.YEDEK) return aliciAd(r, v.dealers, v.customers);
  return v.customers.find(c => String(c.id) === String(r.customerId))?.name || "Silinmiş müşteri";
};
// Servis / Extra Kalıp / yedek parça tahsilat kalemleri (lib/satisTahsilat.js, aylık raporla aynı; Q2). Para birimi
// uyuşmayan servis (R3) bir hesaba yazılamaz.
const satisKalemleri = (v) => satisTahsilatKalemleri({
  services: v.services.filter(r => !r.deletedAt), partSales: v.partSales.filter(r => !r.deletedAt), yedekParcaSatislar: v.yedekParcaSatislar.filter(r => !r.deletedAt),
}, satisOps(v)).filter(k => paraBirimiUyumluMu(k.kaynak, k.kayit));

// R7: hesap başına açılış, giren, çıkan, bakiye ve yürüyen bakiyeli hareket satırları (tarih sırası).
// Spec 0047 R37: aralık { baslangic, bitis } verilince her hesaba ayrıca `aralik` eklenir: aralık öncesi satırlar
// devredene katlanır (ekstre deseni), aralık içi giren/çıkan olur, sonrası sayılmaz. Açılış tarihi aralık içindeyse
// açılış bakiyesi ayrı "açılış" satırıdır ve devreden sıfırdır (R41); açılış aralıktan sonraysa `sonra: true`.
// Aralıksız çağrı bugünkü çıktıyı birebir verir (AC-46).
// Spec 0152 C1, R2/2, R10/2 (AC-25, AC-29): bakiyenin iki TEK okuyucusu. Gider tarafı (kalemin kalanı, borç, ekstre)
// `tutar` (TL) okur ve bunlara dokunmaz; hesabın bakiyesi ödemede hesaptan çıkan döviz tutarı, bozdurmada giren bacağın
// tutarını okur. Alan yoksa `tutar` (TL kayıtta iki okuma birebir aynı, C2).
export const hesaptanCikanK = (m) => kurus(m?.dovizTutar != null ? m.dovizTutar : m?.tutar);
export const girenBacakK = (m) => kurus(m?.karsiTutar != null ? m.karsiTutar : m?.tutar);
// P7 (R14/3): hareketin para birimi; kayıttaki, yoksa hesabın, yoksa TL. Bozdurmada giren bacak `karsiParaBirimi`.
export const hareketParaBirimi = (m, hesap = null) => m?.paraBirimi || hesap?.paraBirimi || "TRY";
export const hesapBakiyeleri = (hesaplar = [], hareketler = [], veri = {}, { aralik = null } = {}) => {
  const v = veriOf(veri);
  const bugun = v.bugun || yerelBugun();
  const r = new Map();
  for (const h of hesaplar) r.set(String(h.id), { hesap: h, acilisK: kurus(h.acilisBakiyesi), girenK: 0, cikanK: 0, satirlar: [] });
  const ekle = (hesapId, satir) => { const x = r.get(String(hesapId)); if (x) x.satirlar.push(satir); };
  for (const m of hareketler) {
    if (!m || m.hesapId == null) continue; // R8: hesapsız hareket hiçbir bakiyeye girmez
    const t = kurus(m.tutar);
    if (m.tur === "odeme") ekle(m.hesapId, { tarih: m.tarih, tur: "odeme", hareket: m, girenK: 0, cikanK: hesaptanCikanK(m) });
    // Spec 0024 B (R9): avans hesaptan çıkar; mahsup para hareketi değildir, hiçbir bakiyeye girmez (R10).
    // Spec 0155 R3/2 (AC-46): tutar hesaptan çıkan okuyucusundan (döviz avansta hesabın para birimi), yön `yon`'dan; yönü
    // yazılmamış ya da tanınmayan avans çıkan sayılır (eski kayıtların hepsi; 0151'in düzeltme kolundan bilinçli sapma).
    else if (m.tur === "avans") ekle(m.hesapId, m.yon === AVANS_YON.GIREN ? { tarih: m.tarih, tur: "avans", hareket: m, girenK: hesaptanCikanK(m), cikanK: 0 }
      : { tarih: m.tarih, tur: "avans", hareket: m, girenK: 0, cikanK: hesaptanCikanK(m) });
    else if (m.tur === "virman") {
      ekle(m.hesapId, { tarih: m.tarih, tur: "virman", hareket: m, girenK: 0, cikanK: t });
      ekle(m.karsiHesapId, { tarih: m.tarih, tur: "virman", hareket: m, girenK: girenBacakK(m), cikanK: 0 });
    }
    // Spec 0151 R2, R3, R6/2: düzeltme dördüncü koldur; yönü `yon` alanından (tutar pozitif). Tanınmayan yön bakiyeye girmez.
    // Spec 0168 C4, R6/3, Karar 32: ortak cari hareketi yönü açıkça yazılı (tanınmayan yön bakiyeye girmez); temettü stopajı
    // yalnız ödendi işaretliyken hesaptan çıkar.
    else if (m.tur === ORTAK_CARI_TUR && (m.yon === ORTAK_CARI_YON.GIREN || m.yon === ORTAK_CARI_YON.CIKAN))
      ekle(m.hesapId, { tarih: m.tarih, tur: ORTAK_CARI_TUR, hareket: m, girenK: m.yon === ORTAK_CARI_YON.GIREN ? hesaptanCikanK(m) : 0, cikanK: m.yon === ORTAK_CARI_YON.CIKAN ? hesaptanCikanK(m) : 0 });
    else if (m.tur === TEMETTU_STOPAJ_TUR && m.odendi) ekle(m.hesapId, { tarih: m.tarih, tur: TEMETTU_STOPAJ_TUR, hareket: m, girenK: 0, cikanK: t });
    // Spec 0171 R23/2 (AC-24): satıştan iadenin geri ödemesi hesaptan çıkar (dövizde hesabın para birimiyle).
    else if (m.tur === IADE_ODEME_TUR) ekle(m.hesapId, { tarih: m.tarih, tur: IADE_ODEME_TUR, turAdi: IADE_ODEME_TUR_ADI, hareket: m, girenK: 0, cikanK: hesaptanCikanK(m) });
    else if (m.tur === DUZELTME_TUR && (m.yon === DUZELTME_YON.GIREN || m.yon === DUZELTME_YON.CIKAN))
      ekle(m.hesapId, { tarih: m.tarih, tur: DUZELTME_TUR, turAdi: DUZELTME_TUR_ADI, hareket: m, girenK: m.yon === DUZELTME_YON.GIREN ? t : 0, cikanK: m.yon === DUZELTME_YON.GIREN ? 0 : t });
  }
  // Makina tahsilatı: satır tarihi tahsilatTarihiOf (çekte tahsil/ciro günü, kartta hesaba geçiş; 0044 R5).
  for (const p of v.payments) if (tahsilatSayilirMi(p, bugun)) ekle(p.hesapId, { tarih: tahsilatTarihiOf(p, p.tarih), tur: "tahsilat", turAdi: "Tahsilat", tahsilat: p, firma: firmaAdi(SATIS_KAYNAK.SERVIS, p, v), girenK: kurus(p.tutar), cikanK: 0 });
  // Spec 0049 B (R10, Q4; AC-13, AC-14): verilen çek yazılınca bakiye değişmez (ödeme hareketleri hesapsız); banka ödediği
  // gün, yazımda seçilen hesaptan, çekin TAM tutarıyla düşer (fark dahil). Bakiye çek kaydından okunur, çift sayım olmaz.
  for (const c of v.cekler || []) if (odenmisVerilenCek(c)) ekle(c.hesapId, { tarih: verilenCekOdemeTarihi(c), tur: "verilenCek", turAdi: "Verilen çek", cek: c, girenK: 0, cikanK: kurus(c.tutar) });
  // Spec 0044 R4, R10, R13: servis, Extra Kalıp ve yedek parça tahsilatları; tutar brüt (bize ait bedel + KDV).
  for (const k of satisKalemleri(v)) {
    if (!tahsilatSayilirMi(k.kayit, bugun, { odendiGerekli: true })) continue;
    const h = hesaplar.find(x => String(x.id) === String(k.kayit.hesapId));
    if (!h || (h.paraBirimi || "TRY") !== (k.currency || "TRY")) continue; // farklı para biriminde hesaba yazılmaz (R3)
    ekle(k.kayit.hesapId, { tarih: k.tarih, tur: `${k.kaynak}Tahsilati`, turAdi: SATIS_KAYNAK_AD[k.kaynak], kaynak: k.kaynak, tahsilat: k.kayit, firma: firmaAdi(k.kaynak, k.kayit, v), yontem: k.yontem, girenK: kurus(k.tutar), cikanK: 0 });
  }
  for (const x of r.values()) {
    x.satirlar.sort((a, b) => (a.tarih || "").localeCompare(b.tarih || ""));
    let b = x.acilisK;
    for (const s of x.satirlar) { x.girenK += s.girenK; x.cikanK += s.cikanK; b += s.girenK - s.cikanK; s.bakiyeK = b; }
    x.bakiyeK = b;
    x.acilis = tl(x.acilisK); x.giren = tl(x.girenK); x.cikan = tl(x.cikanK); x.bakiye = tl(b);
    // C5: kredi kartında bakiye borç yönlüdür; ekranda "borç" etiketi.
    x.borc = x.hesap.tur === "kart" ? tl(Math.max(0, -b)) : null;
    if (aralik) x.aralik = aralikBakiyesi(x, aralik);
  }
  return r;
};
const aralikBakiyesi = (x, { baslangic, bitis }) => {
  const acilisTarihi = x.hesap.acilisTarihi || "";
  if (acilisTarihi && acilisTarihi > bitis) return { sonra: true, devredenK: 0, acilisSatiriK: 0, girenK: 0, cikanK: 0, kapanisK: 0, satirlar: [] };
  const acilisIcinde = !!acilisTarihi && acilisTarihi >= baslangic;
  let devredenK = acilisIcinde ? 0 : x.acilisK, girenK = 0, cikanK = 0;
  const satirlar = [];
  for (const s of x.satirlar) {
    const t = s.tarih || "";
    if (t > bitis) continue;
    if (t < baslangic) { devredenK += s.girenK - s.cikanK; continue; }
    girenK += s.girenK; cikanK += s.cikanK; satirlar.push(s);
  }
  const acilisSatiriK = acilisIcinde ? x.acilisK : 0;
  return { sonra: false, devredenK, acilisSatiriK, girenK, cikanK, kapanisK: devredenK + acilisSatiriK + girenK - cikanK, satirlar };
};
// ── Spec 0151 R1–R1/6, R2/2, R9–R9/3, AC-1–AC-4, AC-13, AC-14, AC-25–AC-30, AC-35: düzeltmenin planı (saf). Fark hesabın TOPLAM
// bakiyesinden (tarih yalnız satırın etiketi, R1/4), kuruşla (R1/6). Pencere önizlemede, kayıt anında en son veriyle yeniden
// çağrılır (R1/5, P2). Kartta hedef borçtur: girilen değerin mutlak değeri negatif bakiye olarak okunur (R1/3, P4).
export const duzeltmePlani = (hesap, hareketler = [], veri = {}, { hedef, tarih, aciklama = "", bugun = yerelBugun() } = {}) => {
  const hatalar = {};
  if (!hesap) return { ok: false, hatalar: { hesap: "Hesap bulunamadı." } };
  const kart = hesap.tur === "kart";
  if (hesap.kapali) hatalar.hesap = DUZELTME_KAPALI_NEDENI;
  if (!tarih || !gecerliGunMu(tarih)) hatalar.tarih = DUZELTME_TARIH_NEDENI;
  else if (bugun && tarih > bugun) hatalar.tarih = DUZELTME_GELECEK_NEDENI;
  const c = tutarCoz(hedef);
  const b = hesapBakiyeleri([hesap], hareketler, veri).get(String(hesap.id));
  const mevcutK = b ? b.bakiyeK : kurus(hesap.acilisBakiyesi);
  let hedefK = null, farkK = null, yon = null;
  if (c.bos) hatalar.hedef = DUZELTME_HEDEF_BOS;
  else if (c.gecersiz) hatalar.hedef = DUZELTME_HEDEF_NEDENI;
  else {
    hedefK = kart ? -Math.abs(kurus(c.deger)) : kurus(c.deger);
    farkK = hedefK - mevcutK;
    if (farkK === 0) hatalar.hedef = DUZELTME_ESIT_NEDENI;
    else yon = farkK > 0 ? DUZELTME_YON.GIREN : DUZELTME_YON.CIKAN;
  }
  const uyari = !kart && hesap.tur === "kasa" && hedefK != null && hedefK < 0 ? DUZELTME_NEGATIF_UYARISI : null;
  const ok = !Object.keys(hatalar).length;
  const not = String(aciklama ?? "").trim();
  const hareket = ok ? { tur: DUZELTME_TUR, tarih, tutar: tl(Math.abs(farkK)), yon, hesapId: hesap.id, ...(not ? { aciklama: not } : {}) } : null;
  return { ok, hatalar, kart, mevcutK, hedefK, farkK, yon, uyari, hareket };
};

// Spec 0051 R12, R13 (Q3): üst sınır isteğe bağlı (tek eşik tarihi); tarihsiz kayıt yalnız açık `tarihsizDahil` bayrağıyla
// dahil edilir. 0047'nin ay aralıklı çağrısı (iki sınır, bayraksız) bugünkü gibi çalışır (AC-19, AC-20).
const aralikta = (tarih, aralik) => !aralik
  || (!tarih ? !!aralik.tarihsizDahil : tarih >= (aralik.baslangic || "") && (!aralik.bitis || tarih <= aralik.bitis));

// Spec 0047 R13, R14 (Kasa bölümü): aralıktaki hareketlerin türe göre sayısı ve tutarı; tahsilatlar aralıklı bakiye
// satırlarından (bakiyeye giren para, dört kaynak; 0044), ödeme yöntemi kırılımı aralıkta yapılan ödeme hareketlerinden.
// Mahsup para hareketi değildir (0024 R10) ama sayılır. Tutarsız göç hareketinin tutarı 0 sayılır.
// Spec 0059 R21 (AC-25): `{ liste: true }` verilince dört hareket türü ayın hareketlerini (tarih, sonra giriş sırası) ve
// tahsilat hesap satırlarını (`tahsilat.liste`: tarih, hesap, kaynak, tür adı, firma, giren, para birimi) döndürür; listeler
// rapor tablolarının tek kaynağıdır. Parametresiz çağrı bugünkü çıktıyı birebir verir. Triyaj: satır ham kaydı ve hesap
// nesnesini taşımaz (ham müşteri/servis kaydı rapor nesnesine sızmasın); yalnız hesabın kimliği ve adı.
export const hareketOzeti = (hareketler = [], aralik, bakiyeler = null, { liste = false } = {}) => {
  const tur = (t) => { const l = hareketler.filter(m => m && m.tur === t && aralikta(m.tarih, aralik)); return { adet: l.length, tutarK: l.reduce((a, m) => a + kurus(m.tutar), 0), liste: l }; };
  const odeme = tur("odeme"), virman = tur("virman"), avans = tur("avans"), mahsup = tur("mahsup");
  const tahsilat = { adet: 0, tutarK: 0, kaynaklar: {} };
  const tahsilatListe = [];
  for (const x of bakiyeler ? bakiyeler.values() : []) {
    for (const s of x.aralik?.satirlar || []) {
      if (!s.tahsilat) continue;
      const kaynak = s.kaynak || "makina";
      tahsilat.adet++; tahsilat.tutarK += s.girenK;
      const k = tahsilat.kaynaklar[kaynak] || (tahsilat.kaynaklar[kaynak] = { adet: 0, tutarK: 0 });
      k.adet++; k.tutarK += s.girenK;
      if (liste) tahsilatListe.push({ tarih: s.tarih, hesapId: x.hesap.id, hesapAd: x.hesap.ad, kaynak, turAdi: s.turAdi, firma: s.firma, tutarK: s.girenK, paraBirimi: x.hesap.paraBirimi || "TRY" });
    }
  }
  const yontem = new Map();
  for (const m of odeme.liste) { const y = m.yontem || "Belirtilmemiş"; yontem.set(y, (yontem.get(y) || 0) + kurus(m.tutar)); }
  const sirali = (l) => l.map((m, i) => [m, i]).sort((a, b) => String(a[0].tarih || "").localeCompare(String(b[0].tarih || "")) || a[1] - b[1]).map(x => x[0]);
  const strip = liste ? ({ liste: l, ...r }) => ({ ...r, liste: sirali(l) }) : ({ liste: _l, ...r }) => r;
  if (liste) tahsilat.liste = tahsilatListe.map((t, i) => [t, i])
    .sort((a, b) => String(a[0].tarih || "").localeCompare(String(b[0].tarih || "")) || String(a[0].hesapAd).localeCompare(String(b[0].hesapAd), "tr") || a[1] - b[1]).map(x => x[0]);
  // Spec 0151 R11, R11/2: düzeltme yalnız varsa döner (yön başına toplamla); düzeltmesiz çıktı birebir eski (AC-22).
  const duzeltme = tur(DUZELTME_TUR);
  const dz = duzeltme.adet ? { duzeltme: { ...strip(duzeltme),
    girenK: duzeltme.liste.filter(m => m.yon === DUZELTME_YON.GIREN).reduce((a, m) => a + kurus(m.tutar), 0),
    cikanK: duzeltme.liste.filter(m => m.yon === DUZELTME_YON.CIKAN).reduce((a, m) => a + kurus(m.tutar), 0) } } : {};
  // Spec 0155 R19/2, P7 (AC-49): avans ve mahsup taraf (çalışan / tedarikçi) ve yön (giren) kırılımı; yalnız tedarikçi avansı
  // ya da giren yönlü avans varken yazılır (çalışan avansı olan veride çıktı birebir eski).
  const topla = (l) => ({ adet: l.length, tutarK: l.reduce((a, m) => a + kurus(m.tutar), 0) });
  const kirilim = avans.liste.some(m => m.tedarikciId != null || m.yon === AVANS_YON.GIREN) || mahsup.liste.some(m => m.tedarikciId != null) ? {
    avansKirilimi: {
      calisan: topla(avans.liste.filter(m => m.tedarikciId == null && m.yon !== AVANS_YON.GIREN)),
      tedarikci: topla(avans.liste.filter(m => m.tedarikciId != null && m.yon !== AVANS_YON.GIREN)),
      giren: topla(avans.liste.filter(m => m.yon === AVANS_YON.GIREN)),
      mahsupCalisan: topla(mahsup.liste.filter(m => m.tedarikciId == null)),
      mahsupTedarikci: topla(mahsup.liste.filter(m => m.tedarikciId != null)),
    } } : {};
  // Spec 0168 R24/2, Karar 36 (AC-44): ortak cari ve ödenmiş temettü stopajı, yalnız varsa (ortaksız çıktı birebir eski); adsız.
  const oc = tur(ORTAK_CARI_TUR), st = hareketler.filter(m => m && m.tur === TEMETTU_STOPAJ_TUR && m.odendi && aralikta(m.tarih, aralik));
  const ortak = oc.adet || st.length ? { ortakCari: { adet: oc.adet, girenK: oc.liste.filter(m => m.yon === ORTAK_CARI_YON.GIREN).reduce((a, m) => a + kurus(m.tutar), 0),
    cikanK: oc.liste.filter(m => m.yon === ORTAK_CARI_YON.CIKAN).reduce((a, m) => a + kurus(m.tutar), 0) },
    temettuStopaji: { adet: st.length, tutarK: st.reduce((a, m) => a + kurus(m.tutar), 0) } } : {};
  // Spec 0171 R23/2: iade geri ödemesi yalnız varken (iadesiz çıktı birebir eski).
  const io = tur(IADE_ODEME_TUR);
  const iade = io.adet ? { iadeOdemesi: { adet: io.adet, tutarK: io.liste.reduce((a, m) => a + kurus(m.tutar), 0) } } : {};
  return { odeme: strip(odeme), virman: strip(virman), avans: strip(avans), mahsup: strip(mahsup), tahsilat, ...ortak, ...iade,
    yontemKirilimi: [...yontem.entries()].map(([ad, tutarK]) => ({ ad, tutarK })).sort((a, b) => b.tutarK - a.tutarK), ...dz, ...kirilim };
};

// R8, AC-32: hesabı belirtilmemiş ödemeler (göç dahil) ayrıca sayılır.
// Spec 0047 R16, R31: aralık verilince yalnız aralıktaki hareketler sayılır ve `liste` (tarih sırası) döner.
// Spec 0058 R11, C2: kapsam dışı kaydı tek listede `{id, tur, kaynak, kayitId, zaman}`. Anahtar iki satır şeklini birden
// adresler: tahsilat satırı `{kaynak, kayit}` → "tahsilat:<kaynak>:<id>", ödeme/avans satırı hareketin kendisi →
// "hareket::<id>". Bölümlere (servis, Extra Kalıp, yedek parça, hareket) ayrı bayrak alanı yoktur.
export const KAPSAM_TUR = { TAHSILAT: "tahsilat", HAREKET: "hareket" };
export const kapsamAnahtari = (satir) => (satir?.kaynak && satir?.kayit
  ? `${KAPSAM_TUR.TAHSILAT}:${satir.kaynak}:${satir.kayit.id}` : `${KAPSAM_TUR.HAREKET}::${satir?.id}`);
export const kapsamGirisAnahtari = (g) => `${g?.tur}:${g?.tur === KAPSAM_TUR.TAHSILAT ? g?.kaynak || "" : ""}:${g?.kayitId}`;
export const kapsamGirisi = (satir) => (satir?.kaynak && satir?.kayit
  ? { tur: KAPSAM_TUR.TAHSILAT, kaynak: satir.kaynak, kayitId: satir.kayit.id } : { tur: KAPSAM_TUR.HAREKET, kaynak: null, kayitId: satir?.id });
const kapsamKumesi = (kapsamDisi) => (Array.isArray(kapsamDisi) ? new Set(kapsamDisi.map(kapsamGirisAnahtari)) : null);
// R15: kapsamDisi verilmezse (null) bugünkü çıktı birebir; verilirse kapsam dışı satırlar listeden ve sayılardan düşer.
// Spec 0078 R13, AC-18: hesaplar (canlı) verilince hesabı bulunamayan (çöpteki ya da silinmiş hesaba bağlı) ödeme ve avans da
// listelenir; o hareket hiçbir bakiyeye girmiyor. Kayıt nesnesi değişmez (hesapId'si dolu olan satır "hesabı silinmiş"tir,
// ekran `hesabiSilinmisMi` ile yazar). Parametresiz çağrı birebir eski çıktı.
export const hesabiSilinmisMi = (m, hesaplar) => !!m && m.hesapId != null && Array.isArray(hesaplar) && !hesaplar.some(h => h && String(h.id) === String(m.hesapId));
export const hesapsizOdemeler = (hareketler = [], aralik = null, kapsamDisi = null, hesaplar = null) => {
  const kd = kapsamKumesi(kapsamDisi);
  const kapsamda = (m) => !kd || !kd.has(kapsamAnahtari(m));
  const hesapsiz = (m) => m.hesapId == null || hesabiSilinmisMi(m, hesaplar);
  // Spec 0040 R18: ciro hareketleri kasıtlı olarak hesapsızdır (çek portföyden çıkar); eksik veri listesine girmez.
  const l = hareketler.filter(m => m && m.tur === "odeme" && hesapsiz(m) && m.cekId == null && aralikta(m.tarih, aralik) && kapsamda(m));
  // Spec 0024 B4: hesapsız avans da hiçbir bakiyeye girmez ve ayrıca sayılır.
  const av = hareketler.filter(m => m && m.tur === "avans" && hesapsiz(m) && aralikta(m.tarih, aralik) && kapsamda(m));
  // Spec 0151 R4/3, P3 (AC-46): hesabı bulunamayan düzeltme listelenir ve ayrıca sayılır; kapsam dışı bırakılamaz (yalnız silinir).
  // Düzeltmesiz veride anahtar hiç yok (parametresiz çıktı birebir eski).
  const dz = hareketler.filter(m => m && m.tur === DUZELTME_TUR && hesapsiz(m) && aralikta(m.tarih, aralik));
  // Spec 0168 R8/2, Karar 32 (AC-11, AC-40): hesapsız ortak cari hareketi ve ödenmiş ama hesapsız temettü stopajı listelenir,
  // kapsam dışı bırakılabilir; ödenmemiş stopaj borçtur, eksik veri değil. Ortaksız veride anahtar yok.
  const oc = hareketler.filter(m => m && (m.tur === ORTAK_CARI_TUR || (m.tur === TEMETTU_STOPAJ_TUR && m.odendi)) && hesapsiz(m) && aralikta(m.tarih, aralik) && kapsamda(m));
  const r = { adet: l.length, gocAdet: l.filter(m => m.kaynak === "goc").length, avansAdet: av.length, ...(dz.length ? { duzeltmeAdet: dz.length } : {}), ...(oc.length ? { ortakCariAdet: oc.length } : {}) };
  return aralik ? { ...r, liste: [...l, ...av, ...dz, ...oc].sort((a, b) => (a.tarih || "").localeCompare(b.tarih || "")) } : r;
};

// R16, AC-24 + 0044 R11, AC-26: hareketi (ödeme, virman, tahsilat; servis, Extra Kalıp ve yedek parça tahsilatı dahil)
// olan hesap silinemez.
export const hesapKullanimi = (hesapId, hareketler = [], veri = {}) => {
  const v = veriOf(veri);
  const bagli = (r) => r && !r.deletedAt && String(r.hesapId) === String(hesapId);
  return hareketler.filter(m => m && (String(m.hesapId) === String(hesapId) || String(m.karsiHesapId) === String(hesapId))).length
    + v.payments.filter(bagli).length + v.services.filter(bagli).length + v.partSales.filter(bagli).length + v.yedekParcaSatislar.filter(bagli).length
    // Spec 0049 B: verilen çekin yazıldığı hesap da kullanımdadır (silinmez, para birimi değişmez).
    + (v.cekler || []).filter(c => c && c.yon === "verilen" && String(c.hesapId) === String(hesapId)).length;
};

// ── Spec 0056: deneme dönemi ve hesabın silinip hareketlerinin taşınması ──────────────────────────────────────
// R1, R2 (Q5, Q7): tek kapı. Alan HİÇ yoksa varsayılan 2027-01-01 (mevcut kurulumlar kendiliğinden dönemde, o gün
// kendiliğinden çıkar); boş dize = dönem kapalı. bugun yerel tarihtir (yerelBugun / useBugun); bitiş günü dahil değil.
export const DENEME_DONEMI_VARSAYILAN = "2027-01-01";
export const denemeDonemiBitisi = (ayar) => {
  const v = ayar?.denemeDonemiBitis;
  if (v === undefined) return DENEME_DONEMI_VARSAYILAN;
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
export const denemeDonemiAcik = (ayar, bugun = yerelBugun()) => {
  const b = denemeDonemiBitisi(ayar);
  return !!b && !!bugun && bugun < b;
};
// R7, AC-29: hesapKullanimi'nin türe göre kırılımı (aynı kapsam: hareketler her durumda, tahsilat ve satış kayıtları
// canlıysa, verilen çek). Toplam hesapKullanimi ile eşittir; `diger` başka türden hesaplı hareketler içindir.
export const hesapKullanimDetayi = (hesapId, hareketler = [], veri = {}) => {
  const v = veriOf(veri);
  const es = (x) => x != null && String(x) === String(hesapId);
  const bagli = (r) => r && !r.deletedAt && es(r.hesapId);
  const d = { odeme: 0, virman: 0, avans: 0, diger: 0, payments: 0, servis: 0, kalip: 0, yedekParca: 0, verilenCek: 0 };
  for (const m of hareketler || []) {
    if (!m || !(es(m.hesapId) || es(m.karsiHesapId))) continue;
    if (m.tur === "virman") d.virman++; else if (m.tur === "odeme") d.odeme++; else if (m.tur === "avans") d.avans++;
    else if (m.tur === DUZELTME_TUR) d.duzeltme = (d.duzeltme || 0) + 1; // spec 0151 R4/2: kendi kovası (yalnız varsa)
    else if (m.tur === ORTAK_CARI_TUR || m.tur === TEMETTU_STOPAJ_TUR) d.ortakCari = (d.ortakCari || 0) + 1; // spec 0168 R8/3 (yalnız varsa)
    else if (m.tur === IADE_ODEME_TUR) d.iadeOdemesi = (d.iadeOdemesi || 0) + 1; // spec 0171 (yalnız varsa)
    else d.diger++;
  }
  d.payments = v.payments.filter(bagli).length; d.servis = v.services.filter(bagli).length;
  d.kalip = v.partSales.filter(bagli).length; d.yedekParca = v.yedekParcaSatislar.filter(bagli).length;
  d.verilenCek = (v.cekler || []).filter(c => c && c.yon === "verilen" && es(c.hesapId)).length;
  d.toplam = Object.entries(d).reduce((a, [k, n]) => (k === "toplam" ? a : a + n), 0);
  return d;
};
// R8, R17–R19, R22, R26, R27: silinecek hesabın bağlarının taşıma planı. Saf; çağıran güncelleyicileri TEK işleyicide
// uygular (R23). uygunHedefler: açık, aynı para biriminde, virmanların karşı bacağı olmayan; verilen çek varsa yalnız TL
// banka. nedenler.tasi / nedenler.hesapsiz: o yolu engelleyen kayıtlar (adıyla). Hesapsız bırakma virman (tek bacaklı
// virman bakiyeyi sessizce değiştirirdi, R18) ve verilen çek (ödenince hiçbir bakiyeye ve hiçbir hesapsız listeye
// girmezdi, R9/C6) varken engellenir. guncelle(hedefId|null): bölüm başına tam dizi güncelleyicileri (çöptekiler dahil).
// Mahsup ve ciro hareketleri hesapsızdır, plana girmez (R22).
export const hesapTasimaPlani = (hesap, hareketler = [], veri = {}, hesaplar = [], { hesapAdi = (id) => String(id), tarihYaz = (t) => t || "tarihsiz" } = {}) => {
  const v = veriOf(veri);
  const id = hesap?.id;
  const es = (x) => x != null && String(x) === String(id);
  const detay = hesapKullanimDetayi(id, hareketler, v);
  const virmanlar = (hareketler || []).filter(m => m && m.tur === "virman" && (es(m.hesapId) || es(m.karsiHesapId)));
  const karsiBacaklar = new Set(virmanlar.map(m => String(es(m.hesapId) ? m.karsiHesapId : m.hesapId)));
  const verilenCekler = (v.cekler || []).filter(c => c && c.yon === "verilen" && es(c.hesapId));
  const pb = hesap?.paraBirimi || "TRY";
  const adaylar = (hesaplar || []).filter(h => h && !es(h.id) && !h.kapali);
  const uygunHedefler = adaylar.filter(h => (h.paraBirimi || "TRY") === pb && !karsiBacaklar.has(String(h.id))
    && (!verilenCekler.length || (h.tur === "banka" && (h.paraBirimi || "TRY") === "TRY")));
  const virmanAdi = (m) => `${tarihYaz(m.tarih)} virmanı (${hesapAdi(m.hesapId)} ↔ ${hesapAdi(m.karsiHesapId)})`;
  const tasi = [];
  if (!uygunHedefler.length) {
    if (!adaylar.some(h => (h.paraBirimi || "TRY") === pb)) tasi.push(`${pb} para biriminde açık başka hesap yok.`);
    else if (verilenCekler.length && !adaylar.some(h => h.tur === "banka" && (h.paraBirimi || "TRY") === "TRY" && !karsiBacaklar.has(String(h.id))))
      tasi.push(...verilenCekler.map(c => `Verilen çek ${c.no || ""}: yalnız açık bir TL banka hesabına taşınabilir.`.replace("  ", " ")));
    else tasi.push(...virmanlar.map(m => `${virmanAdi(m)}: hedef virmanın karşı hesabı olamaz; önce bu virmanı silin.`));
  }
  // Spec 0168 R8/3 (AC-45): ortak cari hareketi ve temettü stopajı taşınır (genel hesap alanı) ya da hesapsız bırakılır (TL
  // olanlar; döviz ortak hareketi aşağıdaki döviz kuralına girer). Hesapsız kalan, hesapsız iş listesinde görünür.
  // Spec 0151 R4/2 (AC-45): düzeltme hesapsız bırakılamaz; taşıma yolu onu hedef hesaba taşır (guncelle genel hesap alanı).
  const duzeltmeler = (hareketler || []).filter(m => m && !m.deletedAt && m.tur === DUZELTME_TUR && es(m.hesapId));
  // Spec 0152 R7/2 (Karar 11, AC-40): döviz ödeme hesapsız kalırsa bakiyeye girmez ve TL'ymiş gibi görünürdü. Spec 0155
  // R22/2, R27/2 (AC-48): yüklem türden bağımsız, döviz avans da hesapsız bırakılamaz (kendi adıyla).
  const dovizOdemeler = (hareketler || []).filter(m => m && !m.deletedAt && dovizHareketMi(m) && es(m.hesapId));
  const hesapsiz = [...virmanlar.map(m => `${virmanAdi(m)}: virman hesapsız bırakılamaz; önce bu virmanı silin.`),
    ...duzeltmeler.map(m => `${tarihYaz(m.tarih)} ${DUZELTME_TUR_ADI.toLocaleLowerCase("tr-TR")} (${fmtCur(Number(m.tutar) || 0, pb)}): hesapsız bırakılamaz; başka hesaba taşıyın ya da silin.`),
    ...dovizOdemeler.map(m => `${tarihYaz(m.tarih)} döviz ${m.tur === "avans" ? "avans" : m.tur === ORTAK_CARI_TUR ? "ortak cari hareketi" : "ödeme"} (${fmtCur(Number(m.dovizTutar) || 0, m.paraBirimi || pb)}): hesapsız bırakılamaz; aynı para birimindeki hesaba taşıyın ya da silin.`),
    ...verilenCekler.map(c => `Verilen çek ${c.no || ""}: hesapsız bırakılamaz; bir TL banka hesabına taşıyın.`.replace("  ", " ")),
    // Spec 0171 R23/2: iade geri ödemesi kasadan çıkan paradır; hesapsız kalırsa hiçbir listede görünmeden bakiyeden çıkardı.
    ...(hareketler || []).filter(m => m && !m.deletedAt && m.tur === IADE_ODEME_TUR && es(m.hesapId))
      .map(m => `${tarihYaz(m.tarih)} ${IADE_ODEME_TUR_ADI.toLocaleLowerCase("tr-TR")} (${fmtCur(Number(m.dovizTutar ?? m.tutar) || 0, m.paraBirimi || pb)}): hesapsız bırakılamaz; başka hesaba taşıyın ya da silin.`)];
  const guncelle = (hedefId) => {
    const yeni = hedefId == null ? null : hedefId;
    const hesapAlani = (r) => (r && es(r.hesapId) ? { ...r, hesapId: yeni } : r);
    return {
      hesapHareketleri: (p) => (p || []).map(m => {
        if (!m) return m;
        const a = es(m.hesapId), b = es(m.karsiHesapId);
        if (!a && !b) return m;
        const n = { ...m, ...(a ? { hesapId: yeni } : {}), ...(b ? { karsiHesapId: yeni } : {}) };
        // Spec 0078 triyaj (bulgu 4): hedef seçimi yalnız canlı virmanların karşı bacağını dışlar; çöpteki virman taşımada
        // kendine virmana (B↔B) dönecekse yerinde bırakılır ("hesabı silinmiş" olarak geri alınır, R20).
        if (m.deletedAt && m.tur === "virman" && n.hesapId != null && String(n.hesapId) === String(n.karsiHesapId)) return m;
        return n;
      }),
      payments: (p) => (p || []).map(hesapAlani),
      services: (p) => (p || []).map(hesapAlani),
      partSales: (p) => (p || []).map(hesapAlani),
      yedekParcaSatislar: (p) => (p || []).map(hesapAlani),
      cekler: (p) => (p || []).map(c => (c && c.yon === "verilen" ? hesapAlani(c) : c)),
    };
  };
  return { detay, uygunHedefler, nedenler: { tasi, hesapsiz }, guncelle };
};

// Spec 0044 R6, R7, R14, AC-23, AC-24: hesabı belirtilmemiş tahsilatlar (gider tarafındaki hesapsizOdemeler'den ayrı).
// Kapsam: ödendi işaretli, bize ait tutarı olan, para birimi uyumlu, hesabı boş kayıt; tahsil edilmemiş çek ve blokajı
// süren kart da listede kalır (hesap önceden atanır, Q10). Bize ait tutarı olmayan kayıt kapsam dışıdır (eksik veri değil).
// Triyaj: hesaplar verilince, bağlı hesabı bulunmayan ya da para birimi kaydınkiyle uyuşmayan kayıt da listelenir (neden
// "hesapYok" / "paraBirimi"); o kayıt hesapBakiyeleri'nde hiçbir bakiyeye girmez, yoksa hiçbir yerde görünmezdi.
export const hesapsizTahsilatlar = (veri = {}, hesaplar = null, aralik = null, kapsamDisi = null) => {
  const v = veriOf(veri);
  const kd = kapsamKumesi(kapsamDisi);
  const hesapById = hesaplar ? new Map(hesaplar.map(h => [String(h.id), h])) : null;
  const neden = (k) => {
    if (k.kayit.hesapId == null) return "hesapsiz";
    if (!hesapById) return null;
    const h = hesapById.get(String(k.kayit.hesapId));
    if (!h) return "hesapYok";
    return (h.paraBirimi || "TRY") !== (k.currency || "TRY") ? "paraBirimi" : null;
  };
  const liste = satisKalemleri(v).filter(k => k.kayit.odendi === true && k.tutar > 0 && aralikta(k.tarih, aralik) && (!kd || !kd.has(kapsamAnahtari(k))))
    .map(k => ({ ...k, neden: neden(k) })).filter(k => k.neden)
    .map(k => ({ ...k, turAdi: SATIS_KAYNAK_AD[k.kaynak], firma: firmaAdi(k.kaynak, k.kayit, v) }))
    .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || ""));
  return { adet: liste.length, liste };
};

// ── Spec 0051 A: hesapsız kayıtlarda başlangıç tarihi (R1–R7, R12–R15) ──────────────────
// Kasa ekranının iş listesi: sayılar ve tahsilat listesi eşikten geçer (tek eşik, tarihsiz kayıt her zaman görünür); eşik
// altında kalanlar nedene göre sayılır. Bakiye, 0047 raporu ve diğer tüketiciler eşiği hiç görmez (R6, C6, X6).
// Yeni süzme yolu yok: hesapsizOdemeler / hesapsizTahsilatlar iki kez (hepsi ve süzülmüş) çağrılır (C2).
const HEPSI = { baslangic: "", tarihsizDahil: true };
// Spec 0058 R13: kapsamDisi verilince ÖNCE kapsam dışı ayıklanır (kalıcı karar), SONRA eşik uygulanır; `gizli` yalnız
// kapsamdaki kayıtları sayar ve kapsam dışı kendi sayısıyla ve listesiyle ayrı döner (eşikten bağımsız). Okuma anında
// çözülür: bugün hesapsız listede olmayan (çöpteki, hesap atanmış, silinmiş) kaydın girişi hiçbir yerde sayılmaz (R16).
// kapsamDisi verilmezse çıktı birebir 0051'deki gibidir (AC-20).
export const hesapsizOzeti = (hareketler = [], veri = {}, hesaplar = null, esik = null, kapsamDisi = null) => {
  const aralik = esik ? { baslangic: esik, tarihsizDahil: true } : HEPSI;
  const hepsiO = hesapsizOdemeler(hareketler, HEPSI, kapsamDisi, hesaplar), hepsiT = hesapsizTahsilatlar(veri, hesaplar, HEPSI, kapsamDisi);
  const odeme = esik ? hesapsizOdemeler(hareketler, aralik, kapsamDisi, hesaplar) : hepsiO;
  const tahsilat = esik ? hesapsizTahsilatlar(veri, hesaplar, aralik, kapsamDisi) : hepsiT;
  const nedenSay = (l) => l.reduce((a, k) => ({ ...a, [k.neden]: (a[k.neden] || 0) + 1 }), { hesapsiz: 0, hesapYok: 0, paraBirimi: 0 });
  const tH = nedenSay(hepsiT.liste), tS = nedenSay(tahsilat.liste);
  const gizli = { odeme: hepsiO.adet - odeme.adet, avans: hepsiO.avansAdet - odeme.avansAdet,
    tahsilat: { hesapsiz: tH.hesapsiz - tS.hesapsiz, hesapYok: tH.hesapYok - tS.hesapYok, paraBirimi: tH.paraBirimi - tS.paraBirimi } };
  if (hepsiO.duzeltmeAdet) gizli.duzeltme = hepsiO.duzeltmeAdet - (odeme.duzeltmeAdet || 0); // spec 0151 R4/3
  if (hepsiO.ortakCariAdet) gizli.ortakCari = hepsiO.ortakCariAdet - (odeme.ortakCariAdet || 0); // spec 0168 (yalnız varsa)
  gizli.toplam = gizli.odeme + gizli.avans + (gizli.duzeltme || 0) + (gizli.ortakCari || 0) + gizli.tahsilat.hesapsiz + gizli.tahsilat.hesapYok + gizli.tahsilat.paraBirimi;
  const tarihsiz = odeme.liste.filter(m => !m.tarih).length + tahsilat.liste.filter(k => !k.tarih).length;
  if (!Array.isArray(kapsamDisi)) return { esik: esik || null, odeme, tahsilat, gizli, tarihsiz };
  const kd = kapsamKumesi(kapsamDisi);
  const tumO = hesapsizOdemeler(hareketler, HEPSI, null, hesaplar).liste.filter(m => kd.has(kapsamAnahtari(m)));
  const tumT = hesapsizTahsilatlar(veri, hesaplar, HEPSI).liste.filter(k => kd.has(kapsamAnahtari(k)));
  const kapsamDisiOzet = { odeme: tumO.filter(m => m.tur === "odeme").length, avans: tumO.filter(m => m.tur === "avans").length, tahsilat: tumT.length,
    odemeListe: tumO, tahsilatListe: tumT };
  // Spec 0168 R8/2 (AC-40): kapsam dışı ortak cari hareketi (yalnız varsa; ortaksız çıktı birebir eski).
  const ocKd = tumO.filter(m => m.tur === ORTAK_CARI_TUR || m.tur === TEMETTU_STOPAJ_TUR).length;
  if (ocKd) kapsamDisiOzet.ortakCari = ocKd;
  kapsamDisiOzet.toplam = kapsamDisiOzet.odeme + kapsamDisiOzet.avans + kapsamDisiOzet.tahsilat + ocKd;
  return { esik: esik || null, odeme, tahsilat, gizli, tarihsiz, kapsamDisi: kapsamDisiOzet };
};

// Spec 0058 R5, R16, R20: geçersiz girişlerin temizliği (App'teki tek efekt; aynı kayıt penceresinde yazılır). Düşer: kaydı
// kalıcı olarak silinmiş (hiç bulunmayan) giriş; kaydına geçerli bir hesap atanmış tahsilat (hesap var ve para birimi
// uyuyor, yani artık hesapsız değil; silinmiş/uyuşmayan hesap hâlâ hesapsızdır, giriş kalır); hesaplı ya da çeke bağlı
// hareket. Çöpteki kaydın girişi KALIR (okuma anında yok sayılır, çöpten dönünce karar döner). Değişiklik yoksa aynı dizi.
// Sunucu (serverAuth.kapsamGirisiGecersizMi) aynı kuralın daha gevşek hâlini (para birimine bakmadan) kabul eder.
const KAPSAM_KAYNAK_BOLUM = { [SATIS_KAYNAK.SERVIS]: "services", [SATIS_KAYNAK.KALIP]: "partSales", [SATIS_KAYNAK.YEDEK]: "yedekParcaSatislar" };
export const kapsamGirisiGecersizMi = (g, hareketler = [], veri = {}, hesaplar = []) => {
  if (g?.tur === KAPSAM_TUR.HAREKET) {
    const h = (hareketler || []).find(m => m && String(m.id) === String(g.kayitId));
    return !h || h.hesapId != null || h.cekId != null;
  }
  const v = veriOf(veri);
  const bolum = KAPSAM_KAYNAK_BOLUM[g?.kaynak];
  if (!bolum) return true;
  const r = (v[bolum] || []).find(x => x && String(x.id) === String(g.kayitId));
  if (!r) return true;
  if (r.deletedAt || r.hesapId == null) return false;
  const hesap = (hesaplar || []).find(x => String(x.id) === String(r.hesapId));
  if (!hesap) return false;
  const kalem = satisKalemleri(v).find(k => k.kaynak === g.kaynak && String(k.kayit.id) === String(r.id));
  return !kalem || (hesap.paraBirimi || "TRY") === (kalem.currency || "TRY");
};
export const kapsamDisiTemizle = (girisler = [], hareketler = [], veri = {}, hesaplar = []) => {
  const kalan = (girisler || []).filter(g => !kapsamGirisiGecersizMi(g, hareketler, veri, hesaplar));
  return kalan.length === (girisler || []).length ? girisler : kalan;
};
// R15 (Q8): boş = eşik yok; biçimsiz ya da takvimde olmayan tarih ve gelecek tarih reddedilir. Yürürlük ayından önce serbest.
export const hesapsizBaslangicDogrula = (ham, bugun = yerelBugun()) => {
  const t = String(ham ?? "").trim();
  if (!t) return { deger: "" };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  if (!d || d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return { hata: "Başlangıç tarihi geçersiz; takvimden bir gün seçin." };
  if (t > bugun) return { hata: "Başlangıç tarihi gelecekte olamaz: sistemin kullanılmaya başladığı günü girin." };
  return { deger: t };
};

// Spec 0044 R2, Q8: tahsilatta ön seçili hesap = aynı para birimindeki son tahsilatın (makina tahsilatı dahil) açık hesabı.
// Gider tarafındaki sonKullanilanHesap kullanılmaz (çıkan ve giren paranın hesabı genelde farklıdır).
export const sonTahsilatHesabi = (veri = {}, hesaplar = [], paraBirimi = "TRY") => {
  const v = veriOf(veri);
  const acik = new Set(secilebilirHesaplar(hesaplar, paraBirimi).map(h => String(h.id)));
  const adaylar = [
    ...v.payments.filter(p => p && !p.deletedAt && p.hesapId != null).map(p => ({ hesapId: p.hesapId, tarih: tahsilatTarihiOf(p, p.tarih), id: p.id })),
    ...satisKalemleri(v).filter(k => k.kayit.hesapId != null).map(k => ({ hesapId: k.kayit.hesapId, tarih: k.tarih, id: k.kayit.id })),
  ].filter(a => acik.has(String(a.hesapId)))
    .sort((a, b) => (b.tarih || "").localeCompare(a.tarih || "") || Number(b.id) - Number(a.id));
  return adaylar[0]?.hesapId ?? null;
};

// C5 (1): harekete yalnız aynı para biriminde ve açık hesap seçilebilir.
// Spec 0152 R1/2 (Karar 3, AC-1, AC-30): gider ödemesinin hesap listesi bütün açık hesaplar (para birimi süzülmez).
export const acikHesaplar = (hesaplar = []) => (hesaplar || []).filter(h => h && !h.kapali);
export const secilebilirHesaplar = (hesaplar = [], paraBirimi = "TRY") => hesaplar.filter(h => !h.kapali && h.paraBirimi === (paraBirimi || "TRY"));

const tutarOku = (v) => {
  if (typeof v === "number") return v;
  const t = String(v ?? "").trim();
  if (!t) return NaN;
  return Number(t.replace(/\./g, "").replace(",", "."));
};

// R2, R3, R18, AC-7, AC-28: ödeme tek hedefi kapatır (bir kalem ya da taksitli kalemde bir taksit); kalandan fazla
// olamaz; hesap açık ve TL olmalı (gider TL'dir). kalem: odemeleriUygula'dan geçmiş (zenginleştirilmiş) kalem.
// Spec 0152 R1, R2/2, R2/3, R5, R8/2 (Karar 1, 5, 10, 20): hesap TL değilse satır kur ister; döviz tutar kurdan ya da
// kullanıcının yazdığından gelir, kayda `dovizAlanlariYaz` ile yazılır. Hesapsız ödemede döviz alanı yok (R1/3). yalnizTl:
// stopaj dönem ödemesi ve çek dağıtımı (P5) döviz hesabı kabul etmez.
export const odemeDogrula = (form, { kalem, turMap, hesaplar = [], ciro = false, kendiCek = false, yalnizTl = false } = {}) => {
  const hatalar = {};
  // Spec 0040 R19, AC-37: "Çek (ciro)" yöntemi elle seçilemez; yalnız portföyden çek ciro edilirken atanır.
  if (!ciro && form?.yontem === "Çek (ciro)") hatalar.yontem = "“Çek (ciro)” elle seçilemez; müşteri çekiyle ödemek için Kasa › Çek Portföyü'nden ciro edin.";
  // Spec 0049 R9: "Çek (kendi)" yalnız kendi çekimizi yazma işlemiyle atanır (cek.kendiCekPlani).
  if (!kendiCek && form?.yontem === "Çek (kendi)") hatalar.yontem = "“Çek (kendi)” elle seçilemez; kendi çekimizle ödemek için çek yazın (Kasa › Çek Portföyü ya da gider formu).";
  if (!kalem) return { hatalar: { hedef: "Ödenecek kalem bulunamadı." }, kayit: null };
  const satirli = satirliMi(kalem);
  if (Array.isArray(form?.giderIdler) && form.giderIdler.length > 1) hatalar.hedef = "Bir ödeme yalnız bir kalemi kapatır; her kalem için ayrı ödeme girin.";
  if (satirli && form?.taksitId == null) hatalar.hedef = "Taksitli kalemde ödeme bir taksite bağlanır.";
  if (!form?.tarih) hatalar.tarih = "Ödeme tarihi girilmedi.";
  const t = tutarOku(form?.tutar);
  const kalanK = odemeHedefKalaniK(kalem, davranisOf(kalem, turMap), satirli ? form?.taksitId : null);
  // Spec 0153 R13/2, R14, R15, R16/2 (Karar 3, 4, 5): döviz kalemin ANA hedefinde çevrimin yönü tersine döner. Satırın tutarı
  // kalemin para birimindedir, lira tutarı kalemin DONMUŞ kurundan türer; hesap yalnız aynı para biriminde ya da boş; üç alan
  // hesapsız kayıtta da yazılır. Kırpma: yazılan döviz kalemin döviz kalanına eşitse lira tutar lira kalanına eşitlenir.
  const dk = hedefDovizKipi(kalem, satirli ? form?.taksitId : null);
  if (dk) return dovizKalemOdemesi(form, { kalem, satirli, t, kalanK, dk, hesaplar, hatalar, ciro, kendiCek, yalnizTl });
  if (!Number.isFinite(t)) hatalar.tutar = "Tutar sayıya çevrilemedi. Örnek: 12.500,00";
  else if (t <= 0) hatalar.tutar = "Tutar sıfırdan büyük olmalı.";
  else if (kurus(t) > kalanK) hatalar.tutar = `Kalandan fazla ödeme kaydedilemez (kalan ${tl(kalanK).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺).`;
  let doviz = null;
  if (form?.hesapId != null && form.hesapId !== "") {
    const h = hesaplar.find(x => String(x.id) === String(form.hesapId));
    if (!h) hatalar.hesapId = "Hesap bulunamadı.";
    else if (h.kapali) hatalar.hesapId = "Kapatılmış hesaba hareket girilemez.";
    else if ((h.paraBirimi || "TRY") !== "TRY") {
      if (yalnizTl) hatalar.hesapId = YALNIZ_TL_NEDENI;
      else if (form?.yontem === "Çek (ciro)" || form?.yontem === "Çek (kendi)") hatalar.yontem = CEK_DOVIZ_NEDENI;
      else if (!hatalar.tutar) {
        const c = cevrimOku({ kur: form?.kur, kurKaynak: form?.kurKaynak, ham: form?.dovizTutar }, kurus(t), "bol");
        if (c.hata) Object.assign(hatalar, c.hata);
        else doviz = { dovizTutar: tl(c.sonucK), kur: c.kur, paraBirimi: h.paraBirimi };
      }
    }
  }
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  return {
    hatalar,
    kayit: dovizAlanlariYaz({
      tur: "odeme", tarih: form.tarih, tutar: t, yontem: form.yontem || "", hesapId: form.hesapId == null || form.hesapId === "" ? null : form.hesapId,
      giderId: kalem.id, taksitId: satirli ? form.taksitId : null, aciklama: String(form.aciklama || "").trim(),
    }, doviz),
  };
};

// Spec 0153: döviz kalemin ANA hedef ödemesi (odemeDogrula'nın döviz dalı; tek doğrulayıcı korunur, TL yolu değişmez).
export const DOVIZ_KALEM_HESAP_NEDENI = "Döviz kalem yalnız kendi para birimindeki hesaptan ya da hesapsız ödenir; lirayla ödemek için önce Kasa'dan bozdurma yapın.";
export const DOVIZ_KALEM_CEK_NEDENI = "Döviz kalem çekle ödenmez (ciro ve kendi çekimiz yalnız TL kaleme).";
const dovizKalemOdemesi = (form, { kalem, satirli, t, kalanK, dk, hesaplar, hatalar, ciro, kendiCek, yalnizTl }) => {
  const kalanDovizK = dovizKurusu(kalanK, dk.kur);
  let liraK = 0;
  if (ciro || kendiCek || yalnizTl || form?.yontem === "Çek (ciro)" || form?.yontem === "Çek (kendi)") hatalar.yontem = DOVIZ_KALEM_CEK_NEDENI; // R18, R18/2
  if (!Number.isFinite(t)) hatalar.tutar = "Tutar sayıya çevrilemedi. Örnek: 1.200,00";
  else if (t <= 0) hatalar.tutar = "Tutar sıfırdan büyük olmalı.";
  else if (kurus(t) > kalanDovizK) hatalar.tutar = `Kalandan fazla ödeme kaydedilemez (kalan ${dovizParaMetni(tl(kalanDovizK), dk.paraBirimi)}).`;
  else {
    liraK = kurus(t) === kalanDovizK ? kalanK : Math.min(kalanK, karsiKurusu(kurus(t), dk.kur));
    // Triyaj (R16, C2): ödemeden sonra kalan lira dövizde sıfıra iniyorsa (yarım kurun altında artık) kalanın tamamı kapanır;
    // yoksa döviz kalanı 0 görünen ama lirada açık kalan ve hiçbir ödemeyle kapatılamayan kalem doğardı.
    if (dovizKurusu(kalanK - liraK, dk.kur) === 0) liraK = kalanK;
    if (liraK <= 0) hatalar.tutar = DOVIZ_LIRA_SIFIR_HATASI;
  }
  const hesapli = form?.hesapId != null && form.hesapId !== "";
  if (hesapli) {
    const h = hesaplar.find(x => String(x.id) === String(form.hesapId));
    if (!h) hatalar.hesapId = "Hesap bulunamadı.";
    else if (h.kapali) hatalar.hesapId = "Kapatılmış hesaba hareket girilemez.";
    else if ((h.paraBirimi || "TRY") !== dk.paraBirimi) hatalar.hesapId = DOVIZ_KALEM_HESAP_NEDENI;
  }
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  return {
    hatalar,
    kayit: dovizAlanlariYaz({
      tur: "odeme", tarih: form.tarih, tutar: tl(liraK), yontem: form.yontem || "", hesapId: hesapli ? form.hesapId : null,
      giderId: kalem.id, taksitId: satirli ? form.taksitId : null, aciklama: String(form.aciklama || "").trim(),
    }, { dovizTutar: tl(kurus(t)), kur: dk.kur, paraBirimi: dk.paraBirimi }),
  };
};

// Spec 0084 R15/1 (revizyon 3, P4): çok kaleme dağıtım çekirdeği (eski cek.js dagitimHareketleri, taşındı ve parametreleşti).
// Her dağıtım satırı bugünkü odemeDogrula'dan geçer (tek hedef, kalan sınırı, hesap); 0024'ün "bir ödeme bir kalemi kapatır"
// kuralı değişmez: satır başına bir hareket. satirlar: [{anahtar, tutarK}] (seçili); adaylar: [{anahtar, kalem, taksitId}];
// bayrak: odemeDogrula'nın ciro/kendiCek seçenekleri; ek: her harekete eklenecek alanlar (ör. cekId). Ya hep ya hiç: bir
// satır bile geçmezse hareket yoktur; `satirHatalari` satır başına bütün hataları, `hatalar` ilk hatalı satırınkileri taşır.
export const cokKalemOdemeleri = ({ satirlar = [], adaylar = [], tarih, hesapId = null, hesaplar = [], yontem, aciklama, turMap, bayrak = {}, ek = {} } = {}) => {
  const hareketler = [];
  const satirHatalari = {};
  let ilk = null;
  for (const d of satirlar) {
    const a = adaylar.find(x => x.anahtar === d.anahtar);
    if (!a) { const h = ["Seçilen gider kalemi bulunamadı."]; satirHatalari[d.anahtar] = h; ilk ??= h; continue; }
    if (dovizKalemMi(a.kalem)) { const h = [DOVIZ_KALEM_CEK_NEDENI]; satirHatalari[d.anahtar] = h; ilk ??= h; continue; } // spec 0153 R18/2
    const r = odemeDogrula({ tarih, tutar: tl(d.tutarK), yontem, hesapId, taksitId: a.taksitId, aciklama }, { kalem: a.kalem, turMap, hesaplar, yalnizTl: true, ...bayrak });
    if (!r.kayit) { const h = Object.values(r.hatalar); satirHatalari[d.anahtar] = h; ilk ??= h; continue; }
    hareketler.push({ ...r.kayit, ...ek });
  }
  if (ilk) return { hatalar: ilk, satirHatalari };
  return { hareketler };
};

// Spec 0041 R5, R6, R12–R14: tek pencerede çok satırlı ödeme. Tarih pencere başına, açıklama satır başına. Her dolu satır
// bugünkü odemeDogrula'dan geçer (ciro reddi, hesap, satırın hedef kalanı; Q8); üstüne iki katman: taksitli kalemde aynı
// taksite giden satırların toplamı o taksidin kalanını, bütün satırların toplamı kalemin kalanını aşamaz. Ya hep ya hiç
// (R13): bir satır bile geçersizse kayit yoktur. hedefAdi(taksitId): hata metnindeki hedef adı (pencereden, Q7).
export const COKLU_ODEME_MAX_SATIR = 10;
const tlMetni = (k) => tl(k).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Spec 0053 R6: satırlı kalemde her hedef taksitlerinden oluşur, bu yüzden "aynı hedefe giden satırların toplamı" katmanı
// taksit katmanının sonucudur (her taksidin toplamı kendi kalanını aşamazsa hedefin toplamı da aşamaz); hata metnindeki
// hedef adı çağıranın hedefAdi(taksitId)'sinden gelir (tek satırlı hedefte "Elden", taksitli hedefte "Resmi 2/3. taksit").
export const cokluOdemeDogrula = (form, { kalem, turMap, hesaplar = [], hedefAdi = (id) => (id == null ? "Kalem" : "Taksit") } = {}) => {
  const hatalar = { satirlar: {}, hedefler: [] };
  const satirlar = Array.isArray(form?.satirlar) ? form.satirlar : [];
  if (!kalem) return { hatalar: { ...hatalar, genel: "Ödenecek kalem bulunamadı." }, kayitlar: null };
  if (!form?.tarih) hatalar.tarih = "Ödeme tarihi girilmedi.";
  if (satirlar.length > COKLU_ODEME_MAX_SATIR) hatalar.genel = `En çok ${COKLU_ODEME_MAX_SATIR} satır girilebilir; fazlası için ayrı ödeme girin.`;
  // R12: tutarı boş bırakılmış satır sessizce atılır.
  const dolu = satirlar.map((r, i) => ({ r, i })).filter(({ r }) => String(r?.tutar ?? "").trim() !== "");
  if (!dolu.length && !hatalar.genel) hatalar.genel = "En az bir satırın tutarını girin.";
  const satirli = satirliMi(kalem);
  const dav = davranisOf(kalem, turMap);
  const gecerli = [];
  for (const { r, i } of dolu) {
    const v = odemeDogrula({ ...r, tarih: form?.tarih || "2000-01-01" }, { kalem, turMap, hesaplar });
    if (v.kayit) gecerli.push({ i, kayit: { ...v.kayit, tarih: form?.tarih } });
    else hatalar.satirlar[i] = v.hatalar;
  }
  // Spec 0153 R16/3 (plan P3): döviz kalemin ANA hedefinde satırlar hedef (taksitli kalemde taksit) başına gruplanır; grubun
  // döviz toplamı o hedefin döviz kalanını aşamaz, toplam kalana EŞİTSE son satırın lira tutarı "lira kalan eksi öteki
  // satırlar" olur (tek satırlık R16/2 kırpmasının grup hâli). Lira katmanları aşağıda aynen çalışır.
  if (!Object.keys(hatalar.satirlar).length) {
    const gruplar = new Map();
    for (const g of gecerli) {
      if (g.kayit.dovizTutar == null || !hedefDovizKipi(kalem, satirli ? g.kayit.taksitId : null)) continue;
      const key = String(satirli ? g.kayit.taksitId : "");
      gruplar.set(key, [...(gruplar.get(key) || []), g]);
    }
    for (const [, liste] of gruplar) {
      if (liste.length < 2) continue;
      const taksitId = satirli ? liste[0].kayit.taksitId : null;
      const dk = hedefDovizKipi(kalem, taksitId);
      const kalanK = odemeHedefKalaniK(kalem, dav, taksitId);
      const kalanDovizK = dovizKurusu(kalanK, dk.kur);
      const dovizTopK = liste.reduce((a, g) => a + kurus(g.kayit.dovizTutar), 0);
      if (dovizTopK > kalanDovizK) { hatalar.hedefler.push(`${hedefAdi(taksitId)} için girilen toplam kalanı aşıyor (kalan ${dovizParaMetni(tl(kalanDovizK), dk.paraBirimi)}).`); continue; }
      const son = liste[liste.length - 1];
      const otekiK = liste.slice(0, -1).reduce((a, g) => a + kurus(g.kayit.tutar), 0);
      let sonK = dovizTopK === kalanDovizK ? kalanK - otekiK : Math.min(kurus(son.kayit.tutar), kalanK - otekiK);
      if (dovizKurusu(kalanK - otekiK - sonK, dk.kur) === 0) sonK = kalanK - otekiK; // triyaj: dövizde sıfıra inen lira artığı kalmaz
      if (sonK > 0) son.kayit = { ...son.kayit, tutar: tl(sonK) };
    }
  }
  // R6 katman 2: aynı taksite giden satırların toplamı.
  if (satirli && !Object.keys(hatalar.satirlar).length) {
    const gruplar = new Map();
    for (const g of gecerli) { const key = String(g.kayit.taksitId); gruplar.set(key, [...(gruplar.get(key) || []), g]); }
    for (const [, liste] of gruplar) {
      if (liste.length < 2) continue;
      const taksitId = liste[0].kayit.taksitId;
      const kalanK = odemeHedefKalaniK(kalem, dav, taksitId);
      const topK = liste.reduce((a, g) => a + kurus(g.kayit.tutar), 0);
      if (topK > kalanK) hatalar.hedefler.push(`${hedefAdi(taksitId)} için girilen toplam kalanı aşıyor (kalan ${tlMetni(kalanK)} ₺).`);
    }
  }
  // R6 katman 3: bütün satırların toplamı kalemin kalanını aşamaz. Taksitli kalemde 1. ve 2. katman her taksidin toplamını
  // o taksidin kalanıyla sınırladığı için toplam zaten aşamaz (triyaj bulgu 4); katman 3 yalnız taksitsiz kalemde çalışır.
  if (!satirli && !Object.keys(hatalar.satirlar).length && gecerli.length > 1) {
    const kalemKalanK = odemeHedefKalaniK(kalem, dav, null);
    const topK = gecerli.reduce((a, g) => a + kurus(g.kayit.tutar), 0);
    if (topK > kalemKalanK) hatalar.hedefler.push(`Satırların toplamı kalemin kalanını aşıyor (kalan ${tlMetni(kalemKalanK)} ₺).`);
  }
  const hataVar = hatalar.tarih || hatalar.genel || hatalar.hedefler.length || Object.keys(hatalar.satirlar).length;
  return hataVar ? { hatalar, kayitlar: null } : { hatalar, kayitlar: gecerli.map(g => g.kayit) };
};

// R15, AC-12, AC-30: virman iki farklı, açık hesap arasında; gider ya da gelir değildir (spec 0152 ile farklı para birimi de).
export const virmanDogrula = (form, hesaplar = []) => {
  const hatalar = {};
  const a = hesaplar.find(x => String(x.id) === String(form?.hesapId));
  const b = hesaplar.find(x => String(x.id) === String(form?.karsiHesapId));
  if (!a) hatalar.hesapId = "Çıkan hesap seçilmedi.";
  if (!b) hatalar.karsiHesapId = "Giren hesap seçilmedi.";
  if (a && b && String(a.id) === String(b.id)) hatalar.karsiHesapId = "Aynı hesaba virman yapılamaz.";
  if ((a && a.kapali) || (b && b.kapali)) hatalar.hesapId = "Kapatılmış hesaba hareket girilemez.";
  if (!form?.tarih) hatalar.tarih = "Tarih girilmedi.";
  const t = tutarOku(form?.tutar);
  if (!Number.isFinite(t)) hatalar.tutar = "Tutar sayıya çevrilemedi.";
  else if (t <= 0) hatalar.tutar = "Tutar sıfırdan büyük olmalı.";
  // Spec 0152 R9, R10/2, R10/3 (Karar 2, 7, 22): farklı para biriminde bozdurma; tür `virman` kalır, giren bacak `karsiTutar`.
  let doviz = null;
  const apb = a?.paraBirimi || "TRY", bpb = b?.paraBirimi || "TRY";
  if (a && b && apb !== bpb && !hatalar.tutar) {
    const c = cevrimOku({ kur: form?.kur, kurKaynak: form?.kurKaynak, ham: form?.karsiTutar }, kurus(t), "carp");
    if (c.hata) Object.assign(hatalar, c.hata.dovizTutar ? { karsiTutar: c.hata.dovizTutar } : c.hata);
    else doviz = { karsiTutar: tl(c.sonucK), kur: c.kur, paraBirimi: apb, karsiParaBirimi: bpb };
  }
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  return { hatalar, kayit: dovizAlanlariYaz({ tur: "virman", tarih: form.tarih, tutar: t, hesapId: a.id, karsiHesapId: b.id, aciklama: String(form.aciklama || "").trim() }, doviz) };
};

// Son kullanılan hesap (R17): en son tarihli ödeme hareketinin açık hesabı.
// Spec 0053 R2, R23: yeni ödeme satırının ön yöntemi, en son tarihli ödemenin yöntemi. Ciro ve kendi çek elle seçilemediği
// (yalnız çek işlemiyle atandığı) ve boş yöntem bir seçim olmadığı için atlanır; hiç yoksa boş ("Belirtilmemiş").
const ELLE_SECILEMEYEN_YONTEMLER = new Set(["Çek (ciro)", "Çek (kendi)"]);
// Triyaj bulgu 3: aynı tarihte kimlik sırası giriş sırası değildir (uid rastgele); yeni hareketler diziye sona eklendiği için
// eşit tarihte dizideki son eleman en yenidir (0051'in kimlik sıralaması dersi).
export const sonKullanilanYontem = (hareketler = []) => {
  let son = null;
  for (const m of hareketler || []) {
    if (!m || m.tur !== "odeme" || !m.yontem || ELLE_SECILEMEYEN_YONTEMLER.has(m.yontem)) continue;
    if (!son || (m.tarih || "") >= (son.tarih || "")) son = m;
  }
  return son ? son.yontem : "";
};

// Spec 0153 P6: isteğe bağlı para birimi; döviz kalemde o para birimindeki son kullanılan açık hesap (yoksa null = hesapsız).
// Parametresiz çağrı bugünkü TL davranışıdır (0152 P1).
export const sonKullanilanHesap = (hareketler = [], hesaplar = [], paraBirimi = "TRY") => {
  const uygun = (id) => hesaplar.find(x => String(x.id) === String(id) && !x.kapali && x.paraBirimi === paraBirimi);
  const son = hareketler.filter(m => m && m.tur === "odeme" && m.hesapId != null && (paraBirimi === "TRY" || uygun(m.hesapId))).sort((a, b) => (b.tarih || "").localeCompare(a.tarih || "") || Number(b.id) - Number(a.id))[0];
  const h = son && uygun(son.hesapId);
  return h ? h.id : null;
};

// ── Avans, mahsup ve ekstre (spec 0024 B; R9–R13, C8; plan B1–B11) ─────────────
const idEsit = (a, b) => a != null && b != null && String(a) === String(b);
const hesapHatasi = (hesapId, hesaplar) => {
  if (hesapId == null || hesapId === "") return null;
  const h = hesaplar.find(x => String(x.id) === String(hesapId));
  if (!h) return "Hesap bulunamadı.";
  if (h.kapali) return "Kapatılmış hesaba hareket girilemez.";
  if (h.paraBirimi !== "TRY") return "Avans yalnız TL hesaptan verilir.";
  return null;
};
const paraMetni = (k) => tl(k).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// B1, B5: çalışan başına avans borcu = verilen avanslar − mahsuplar. Mahsubun bağlı olduğu maaş kalemi canlı değilse
// (çöpte ya da yok) mahsup sayılmaz; kalem geri alınınca döner. giderler: ham dizi.
export const avansBorclari = (hareketler = [], giderler = []) => {
  const canli = new Set(giderler.filter(k => k && !k.deletedAt).map(k => String(k.id)));
  const r = new Map();
  const al = (id) => { const k = String(id); if (!r.has(k)) r.set(k, { calisanId: id, verilenK: 0, mahsupK: 0, borcK: 0 }); return r.get(k); };
  for (const m of hareketler || []) {
    if (!m || m.calisanId == null) continue;
    if (m.tur === "avans") al(m.calisanId).verilenK += kurus(m.tutar);
    else if (m.tur === "mahsup" && canli.has(String(m.giderId))) al(m.calisanId).mahsupK += kurus(m.tutar);
  }
  for (const x of r.values()) x.borcK = Math.max(0, x.verilenK - x.mahsupK);
  return r;
};
export const avansBorcuK = (calisanId, hareketler, giderler) => avansBorclari(hareketler, giderler).get(String(calisanId))?.borcK || 0;

// Triyaj bulgu 1: avans silinince kalan avans toplamı mahsup edilmiş tutarın altına inerse silme engellenir; yoksa mahsup
// arkasında avans olmadan maaşın bir kısmını kapatmış sayılır (açık avans, borç özeti ve ekstre üç ayrı rakam verir).
// Dönüş: { ok, eksikK, mahsuplar: [canlı kaleme bağlı mahsup hareketleri] }.
export const avansSilinebilirMi = (avans, hareketler = [], giderler = []) => {
  const b = avansBorclari(hareketler, giderler).get(String(avans?.calisanId)) || { verilenK: 0, mahsupK: 0 };
  const eksikK = b.mahsupK - (b.verilenK - kurus(avans?.tutar));
  const canli = new Set(giderler.filter(k => k && !k.deletedAt).map(k => String(k.id)));
  const mahsuplar = (hareketler || []).filter(m => m && m.tur === "mahsup" && idEsit(m.calisanId, avans?.calisanId) && canli.has(String(m.giderId)));
  return { ok: eksikK <= 0, eksikK: Math.max(0, eksikK), mahsuplar };
};

// Spec 0073 R6, R28 (Q6): avans düzenlemesinin tutar sınırı, silme kuralının tutar duyarlı karşılığı. Yeni tutarla çalışanın
// avans toplamı mahsup toplamının altına düşemez (silme, yeni tutarın sıfır olduğu özel durumdur; aynı kapsam).
// Dönüş: { ok, eksikK, enAzK, mahsupK }.
export const avansDuzenlenebilirMi = (avans, yeniTutar, hareketler = [], giderler = []) => {
  const b = avansBorclari(hareketler, giderler).get(String(avans?.calisanId)) || { verilenK: 0, mahsupK: 0 };
  const digerK = b.verilenK - kurus(avans?.tutar);
  const enAzK = Math.max(0, b.mahsupK - digerK);
  const eksikK = enAzK - kurus(yeniTutar);
  return { ok: eksikK <= 0, eksikK: Math.max(0, eksikK), enAzK, mahsupK: b.mahsupK };
};

// ── Spec 0155: tedarikçi avansı, geri ödeme ve mahsup (R1–R28; plan P1–P10) ─────────────────────────────────────────────
// Kayıt: `avans` hareketi `tedarikciId` taşır (çalışan yerine, R4); geri ödeme aynı türün `yon: "giren"` hâlidir (R11, P3:
// çıkan avans `yon` yazmaz). Döviz hesaptan avans 0152'nin alanlarını taşır: `tutar` lira karşılığı, `dovizTutar` hesabın
// para birimindeki tutar, `kur`, `paraBirimi` (R22). Mahsup `tedarikciId` taşır; dövizli mahsupta `dovizTutar` avansın para
// biriminden düşen tutardır, `tutar` kalemi kapatan lira (R24, R25).
export const avansParaBirimi = (m) => (m && m.dovizTutar != null && m.paraBirimi && m.paraBirimi !== "TRY" ? m.paraBirimi : "TRY");
const avansMiktarK = (m) => kurus(avansParaBirimi(m) === "TRY" ? m.tutar : m.dovizTutar);
export const tedarikciAvansMi = (m) => !!m && m.tur === "avans" && m.tedarikciId != null;
export const geriOdemeMi = (m) => !!m && m.tur === "avans" && m.yon === AVANS_YON.GIREN;
const PB_SIRA = ["TRY", "USD", "EUR"];
const pbSira = (pb) => { const i = PB_SIRA.indexOf(pb); return i < 0 ? PB_SIRA.length : i; };
// Bir kova adımının sırası: aynı günde çıkan avans mahsup ve geri ödemeden önce işlenir (triyaj bulgu 2: tersi döviz
// kovasını geçici olarak eksiye indirip kur farkını yanlış tetikliyordu). Ekranın satır sırasından bağımsızdır.
const kovaSira = (m) => (m.tur === "avans" && m.yon !== AVANS_YON.GIREN ? 0 : 1);
// P1: kovanın yürütülmesi, tek tanım (okuyucu ve ekstre aynı kuralı izler). Döviz kovası açığı bu adımla sıfıra inince
// (adımdan önce açık sıfırdan büyükken) lira eksenindeki kalıntı (kur farkı) sıfırlanır ve kaydın `kurFarkiK`'sı olarak döner;
// hiçbir yere yazılmaz (R26).
const kovaAdimi = (kova, m) => {
  const d = avansMiktarK(m), l = kurus(m.tutar), onceK = kova.dovizAcikK;
  if (m.tur === "mahsup") { kova.mahsupK += d; kova.liraMahsupK += l; kova.dovizAcikK -= d; kova.liraAcikK -= l; }
  else if (m.yon === AVANS_YON.GIREN) { kova.geriK += d; kova.liraGeriK += l; kova.dovizAcikK -= d; kova.liraAcikK -= l; }
  else { kova.verilenK += d; kova.liraVerilenK += l; kova.dovizAcikK += d; kova.liraAcikK += l; }
  let kurFarkiK = 0;
  if (kova.paraBirimi !== "TRY" && onceK > 0 && kova.dovizAcikK <= 0 && kova.liraAcikK !== 0 && (m.tur === "mahsup" || m.yon === AVANS_YON.GIREN)) {
    kurFarkiK = kova.liraAcikK; kova.liraAcikK = 0;
  }
  return kurFarkiK;
};
const yeniKova = (paraBirimi) => ({ paraBirimi, verilenK: 0, mahsupK: 0, geriK: 0, acikK: 0, liraK: 0,
  liraVerilenK: 0, liraMahsupK: 0, liraGeriK: 0, dovizAcikK: 0, liraAcikK: 0 });
// R23/2, C2, C2/2, P1 (AC-57): açık avansın TEK okuyucusu. Tedarikçi başına, para birimi başına verilen, mahsup edilen, geri
// ödenen ve açık kalan (avansın para biriminde) ile bilgi amaçlı lira karşılığı (`liraK`; kapanmış kovada 0). Mahsubun kalemi
// canlı değilse (çöpte ya da yok) mahsup sayılmaz (R10). hareketler: canlı hareketler; giderler: ham dizi.
// Dönüş: Map(tedarikciId → [kova], para birimi sırasıyla).
// Kova yürütmesinin tek yeri: okuyucu kovaları, ekstre her hareketin kur farkını (`farklar`, hareket kimliği → kuruş) okur.
const kovaYurut = (hareketler = [], giderler = []) => {
  const canli = new Set((giderler || []).filter(k => k && !k.deletedAt).map(k => String(k.id)));
  const adimlar = (hareketler || []).map((m, i) => [m, i]).filter(([m]) => m && !m.deletedAt && m.tedarikciId != null
    && (m.tur === "avans" || (m.tur === "mahsup" && canli.has(String(m.giderId)))))
    .sort(([a, i], [b, j]) => String(a.tarih || "").localeCompare(String(b.tarih || "")) || kovaSira(a) - kovaSira(b) || i - j).map(([m]) => m);
  const r = new Map(), farklar = new Map();
  for (const m of adimlar) {
    const tid = String(m.tedarikciId), pb = avansParaBirimi(m);
    if (!r.has(tid)) r.set(tid, new Map());
    const kovalar = r.get(tid);
    if (!kovalar.has(pb)) kovalar.set(pb, yeniKova(pb));
    const fark = kovaAdimi(kovalar.get(pb), m);
    if (fark) farklar.set(String(m.id), fark);
  }
  return { r, farklar };
};
// ── Spec 0168: ortak cari bakiyesi ve ekstresi (C3, R9/2, R10, R10/2, R11) ──
// TEK okuyucu. Bakiye işaretsiz ve iki yönlü: koyduğu − çektiği (artı ortağın şirketten alacağı, eksi şirkete borcu); para
// birimi başına, kur farkı yok. Temettü stopajı ortak bakiyesine girmez (Karar 38). Dönüş: Map(ortakCariId → [kova]).
const PB_SIRA_OC = ["TRY", "USD", "EUR"];
export const ortakCariBakiyeleri = (hareketler = []) => {
  const r = new Map();
  for (const m of hareketler || []) {
    if (!m || m.deletedAt || m.tur !== ORTAK_CARI_TUR || m.ortakCariId == null) continue;
    if (m.yon !== ORTAK_CARI_YON.GIREN && m.yon !== ORTAK_CARI_YON.CIKAN) continue;
    const id = String(m.ortakCariId), pb = ortakHareketPb(m), k = ortakHareketK(m);
    if (!r.has(id)) r.set(id, new Map());
    const kv = r.get(id).get(pb) || { paraBirimi: pb, girenK: 0, cikanK: 0, bakiyeK: 0 };
    if (m.yon === ORTAK_CARI_YON.GIREN) kv.girenK += k; else kv.cikanK += k;
    kv.bakiyeK = kv.girenK - kv.cikanK;
    r.get(id).set(pb, kv);
  }
  const sonuc = new Map();
  for (const [id, m] of r) sonuc.set(id, [...m.values()].sort((a, b) => PB_SIRA_OC.indexOf(a.paraBirimi) - PB_SIRA_OC.indexOf(b.paraBirimi)));
  return sonuc;
};
// R11, R11/2: satırlar tarih sırasıyla, her satır kendi para biriminde, yürüyen bakiye para birimi başına; aralıkta devreden
// bakiye para birimi başına bir kez. Temettü net çıkanı kendi türüyle ("temettu"), ayrıntısında brüt ve stopaj (Karar 38).
export const ortakCariEkstresi = (ortakCariId, { hareketler = [], aralik = null } = {}) => {
  const l = (hareketler || []).map((m, i) => [m, i]).filter(([m]) => m && !m.deletedAt && m.tur === ORTAK_CARI_TUR && String(m.ortakCariId) === String(ortakCariId)
    && (m.yon === ORTAK_CARI_YON.GIREN || m.yon === ORTAK_CARI_YON.CIKAN))
    .sort(([a, i], [b, j]) => String(a.tarih || "").localeCompare(String(b.tarih || "")) || i - j).map(([m]) => m);
  const stopajlar = new Map();
  for (const m of hareketler || []) if (m && !m.deletedAt && m.tur === TEMETTU_STOPAJ_TUR && String(m.ortakCariId) === String(ortakCariId) && m.kaynak)
    stopajlar.set(m.kaynak, (stopajlar.get(m.kaynak) || 0) + kurus(m.tutar));
  const bas = aralik?.bas || "", bit = aralik?.bit || "";
  const bak = new Map(), devir = new Map(), satirlar = [];
  for (const m of l) {
    const pb = ortakHareketPb(m), k = ortakHareketK(m), etkiK = m.yon === ORTAK_CARI_YON.GIREN ? k : -k;
    const t = m.tarih || "";
    if (bit && t > bit) continue; // aralığın sonrası bakiyeye girmez (son bakiye yürüyen haritadan okunur)
    bak.set(pb, (bak.get(pb) || 0) + etkiK);
    if (bas && t < bas) { devir.set(pb, bak.get(pb)); continue; }
    const temettu = String(m.kaynak || "").startsWith(TEMETTU_KAYNAK_ONEK);
    const stopajK = temettu ? stopajlar.get(m.kaynak) || 0 : 0;
    satirlar.push({ anahtar: `ortak::${m.id ?? satirlar.length}`, tarih: m.tarih, tur: temettu ? "temettu" : m.yon === ORTAK_CARI_YON.GIREN ? "ortakGiren" : "ortakCikan",
      hareket: m, paraBirimi: pb, etkiK, tutarK: k, bakiyeK: bak.get(pb), ...(temettu ? { temettu: { netK: k, stopajK, brutK: k + stopajK } } : {}) });
  }
  const sirala = (mp) => [...mp.entries()].map(([paraBirimi, bakiyeK]) => ({ paraBirimi, bakiyeK })).sort((a, b) => PB_SIRA_OC.indexOf(a.paraBirimi) - PB_SIRA_OC.indexOf(b.paraBirimi));
  return { satirlar, bakiyeler: sirala(bak), devirler: bas ? sirala(devir) : null };
};

// Spec 0167 R37, C4: tedarikçi avansı kur farkının dönem toplamının TEK okuyucusu. Kova yürütmesi yeniden yazılmaz, var olan
// `kovaYurut`'un hareket başına kur farkı okunur ve hareketin günü pencereye düşüyorsa toplanır. Pozitif kalıntı (avansa verilen
// lira geri alınandan fazla) zarar, negatif kâr (plan turu Karar 38). Dönüş { karK, zararK } (ikisi de sıfır ya da pozitif).
export const kurFarkiToplami = (hareketler = [], giderler = [], { baslangic = "", bitis = "" } = {}) => {
  const { farklar } = kovaYurut(hareketler, giderler);
  const gun = new Map((hareketler || []).filter(Boolean).map(m => [String(m.id), String(m.tarih || "")]));
  let karK = 0, zararK = 0;
  for (const [id, fark] of farklar) {
    const t = gun.get(id) || "";
    if ((baslangic && t < baslangic) || (bitis && t > bitis)) continue;
    if (fark > 0) zararK += fark; else karK += -fark;
  }
  return { karK, zararK };
};
export const tedarikciAvanslari = (hareketler = [], giderler = []) => {
  const { r } = kovaYurut(hareketler, giderler);
  const sonuc = new Map();
  for (const [tid, kovalar] of r) {
    const l = [...kovalar.values()].sort((a, b) => pbSira(a.paraBirimi) - pbSira(b.paraBirimi)).map(k => {
      const acikK = Math.max(0, k.dovizAcikK);
      const { dovizAcikK: _d, liraAcikK, ...x } = k;
      return { ...x, acikK, liraK: acikK > 0 ? liraAcikK : 0 };
    });
    sonuc.set(tid, l);
  }
  return sonuc;
};
export const tedarikciAvansKovasi = (tedarikciId, paraBirimi, hareketler, giderler) =>
  (tedarikciAvanslari(hareketler, giderler).get(String(tedarikciId)) || []).find(k => k.paraBirimi === (paraBirimi || "TRY")) || yeniKova(paraBirimi || "TRY");
// P8 (C10/2, AC-67): avans ya da mahsup hareketi olan (çöpteki hareket dahil) tedarikçiler; kalıcı silme kapıları okur.
export const avansliTedarikciler = (hareketler = []) => new Set((hareketler || []).filter(m => m && m.tedarikciId != null && (m.tur === "avans" || m.tur === "mahsup")).map(m => String(m.tedarikciId)));
export const AVANSLI_TEDARIKCI_NEDENI = "Bu tedarikçinin avans ya da mahsup kaydı var; kalıcı silinemez (alacak izlenemez olurdu). Önce kayıtları silin.";
// Metin biçimi: tutar avansın para biriminde (R8/2).
const pbMetni = (k, pb) => dovizParaMetni(tl(k), pb || "TRY");

// R1/2 (AC-38, AC-66): tedarikçi avansının düzenleme ve silme sınırı, kova içinde ve geri ödemeler dahil. Çıkan avans açık
// avansı (verilen − mahsup − geri) eksiye düşürecek kadar küçültülemez; giren avans (geri ödeme) açık avansı aşacak kadar
// büyütülemez, silinmesi serbesttir. yeniTutar avansın para biriminde (silme = 0). Dönüş { ok, enAzK?, enCokK?, paraBirimi }.
export const tedarikciAvansDuzenlenebilirMi = (avans, yeniTutar, hareketler = [], giderler = []) => {
  const pb = avansParaBirimi(avans);
  const digerleri = (hareketler || []).filter(m => m && String(m.id) !== String(avans?.id));
  const k = tedarikciAvansKovasi(avans?.tedarikciId, pb, digerleri, giderler);
  const yeniK = kurus(yeniTutar);
  const net = k.verilenK - k.mahsupK - k.geriK; // bu avans hariç
  if (avans?.yon === AVANS_YON.GIREN) {
    const enCokK = Math.max(0, net);
    return { ok: yeniK <= enCokK, enCokK, paraBirimi: pb };
  }
  const enAzK = Math.max(0, -net);
  return { ok: yeniK >= enAzK, enAzK, paraBirimi: pb };
};
export const tedarikciAvansSilinebilirMi = (avans, hareketler = [], giderler = []) => tedarikciAvansDuzenlenebilirMi(avans, 0, hareketler, giderler);
export const tedarikciAvansSinirMetni = (d) => (d.enCokK != null
  ? `Geri ödeme en çok ${pbMetni(d.enCokK, d.paraBirimi)} olabilir (açık avans).`
  : `Bu avans en az ${pbMetni(d.enAzK, d.paraBirimi)} olmalı; o kadarı mahsup edildi ya da geri ödendi.`);
export const avansEnAzMetni = (d) => `Bu avans en az ${paraMetni(d.enAzK)} ₺ olmalı; ${paraMetni(d.mahsupK)} ₺ tutarında mahsup edilmiş.`;

// Spec 0073 R10, R12, R22, R27: bir hareketin düzenleme ve silme durumu (tek kural; listeler ve pencere bunu okur).
// giderVar: ödeme/mahsup hareketinin kalemi canlı ya da çöpte duruyor mu (kalıcı silinmişse düzenlenemez, silinebilir).
export const CEK_HAREKETI_NEDENI = "Çeke bağlı hareket buradan değiştirilemez; çek işleminden (ciro iptali, çek iptali) değiştirin.";
export const SILINMIS_KALEM_NEDENI = "Kalemi kalıcı silinmiş ödeme düzenlenemez, yalnız silinebilir (kalan hesaplanamaz).";
export const KAPALI_HESAP_NEDENI = "Hesap kapalı; düzeltmek için hesabı geçici olarak açın.";
// R11, X8: hareket olmayan satırların (tahsilat, verilen çek) kendi ekranı; ibare tıklanabilir değildir. Makina tahsilatı,
// servis ve Extra Kalıp müşteri detayında, yedek parça Stok'ta.
export const tahsilatSatiriIbaresi = (satir) => (satir?.kaynak === SATIS_KAYNAK.YEDEK ? "Stok › Yedek Parça Satışı'ndan değiştirilir" : "Müşteri detayından değiştirilir");
export const VERILEN_CEK_IBARESI = "Kasa › Çek Portföyü'nden değiştirilir";
// Spec 0171 R25: bağı düşmüş (iadesi silinmiş ya da çöpteki) geri ödeme düzenlenmez; sınırı iadeden okunur.
export const IADE_BAGSIZ_NEDENI = "İadesi silinmiş geri ödeme düzenlenemez, yalnız silinebilir (sınır hesaplanamaz).";
export const STOPAJ_DUZENLENMEZ_NEDENI = "Temettü stopajı Ortak carileri'nden ödendi işaretiyle değişir.";
export const hareketDuzenlemeDurumu = (m, { giderVar = () => true, iadeVar = () => true } = {}) => {
  if (!m) return { duzenlenebilir: false, silinebilir: false, neden: null };
  if (m.cekId != null) return { duzenlenebilir: false, silinebilir: false, neden: CEK_HAREKETI_NEDENI };
  if (m.tur === DUZELTME_TUR) return { duzenlenebilir: false, silinebilir: true, neden: DUZELTME_DUZENLENMEZ_NEDENI }; // spec 0151 R7/2
  // Spec 0168 triyaj (bulgu 2): stopaj formla düzenlenmez; ödendi işareti Ortak carileri'nden değişir.
  if (m.tur === TEMETTU_STOPAJ_TUR) return { duzenlenebilir: false, silinebilir: true, neden: STOPAJ_DUZENLENMEZ_NEDENI };
  if (m.tur === IADE_ODEME_TUR && (m.iadeId == null || !iadeVar(m.iadeId))) return { duzenlenebilir: false, silinebilir: true, neden: IADE_BAGSIZ_NEDENI };
  if ((m.tur === "odeme" || m.tur === "mahsup") && !giderVar(m.giderId)) return { duzenlenebilir: false, silinebilir: true, neden: SILINMIS_KALEM_NEDENI };
  return { duzenlenebilir: true, silinebilir: true, neden: null, goc: !!m.tamKapatir };
};

// R9, B4: avans bir çalışana verilir; hesap isteğe bağlı (verilirse açık ve TL). Gider üretmez (R11, C3).
// Spec 0168 C2: üç taraf (çalışan, tedarikçi, ortak cari) tekildir; metin tek sabit (ortakCari.ORTAK_IKI_TARAF).
export const IKI_TARAF_HATASI = ORTAK_IKI_TARAF;
export const avansDogrula = (form, { calisanlar = [], hesaplar = [], tedarikciler = [], hareketler = [], giderler = [] } = {}) => {
  // Spec 0155 R4 (AC-7): iki taraf birlikte taşınmaz; tedarikçi dalı kendi doğrulayıcısında (çalışan dalı aynen, C8).
  const doluMu = (v) => v != null && v !== "";
  if ([form?.tedarikciId, form?.calisanId, form?.ortakCariId].filter(doluMu).length > 1) return { hatalar: { taraf: IKI_TARAF_HATASI }, kayit: null };
  if (form?.taraf === "tedarikci" || (form?.tedarikciId != null && form.tedarikciId !== "")) return tedarikciAvansDogrula(form, { tedarikciler, hesaplar, hareketler, giderler });
  const hatalar = {};
  const c = calisanlar.find(x => idEsit(x.id, form?.calisanId));
  if (!c) hatalar.calisanId = "Çalışan seçilmedi.";
  else if (c.deletedAt) hatalar.calisanId = "Silinmiş çalışana avans verilemez.";
  if (!form?.tarih) hatalar.tarih = "Tarih girilmedi.";
  const t = tutarOku(form?.tutar);
  if (!Number.isFinite(t)) hatalar.tutar = "Tutar sayıya çevrilemedi. Örnek: 5.000,00";
  else if (t <= 0) hatalar.tutar = "Tutar sıfırdan büyük olmalı.";
  const hh = hesapHatasi(form?.hesapId, hesaplar);
  if (hh) hatalar.hesapId = hh;
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  return { hatalar, kayit: { tur: "avans", tarih: form.tarih, tutar: t, calisanId: c.id, hesapId: form.hesapId == null || form.hesapId === "" ? null : form.hesapId,
    yontem: form.yontem || "", aciklama: String(form.aciklama || "").trim() } };
};

// Spec 0155 R1, R2, R3, R5, R11, R11/2, R12, R22, R27 (AC-2–AC-10, AC-21, AC-22, AC-45): tedarikçi avansı ve geri ödemesi.
// Hesap TL de döviz de olabilir; döviz hesapta tutar hesabın para birimindedir, kur zorunlu, lira karşılığı kurdan (karşı
// kuruş) ve kayıtta donar. Geri ödemede (yon: giren) hesap zorunlu ve tutar o para birimindeki açık avansı aşamaz.
export const TEDARIKCI_SECILMEDI = "Tedarikçi seçilmedi.";
export const SILINMIS_TEDARIKCI_AVANS = "Silinmiş tedarikçiye avans verilemez.";
export const GERI_ODEME_HESAP_HATASI = "Geri ödeme bir hesaba girer; hesap seçin.";
export const KUR_GIRILMEDI_HATASI = "Döviz hesapta kur girilmedi.";
const tedarikciAvansDogrula = (form, { tedarikciler, hesaplar, hareketler, giderler }) => {
  const hatalar = {};
  const t0 = tedarikciler.find(x => idEsit(x.id, form?.tedarikciId));
  if (!t0) hatalar.tedarikciId = TEDARIKCI_SECILMEDI;
  else if (t0.deletedAt) hatalar.tedarikciId = SILINMIS_TEDARIKCI_AVANS;
  if (!form?.tarih) hatalar.tarih = "Tarih girilmedi.";
  const giren = form?.yon === AVANS_YON.GIREN;
  const t = tutarOku(form?.tutar);
  if (!Number.isFinite(t)) hatalar.tutar = "Tutar sayıya çevrilemedi. Örnek: 5.000,00";
  else if (t <= 0) hatalar.tutar = "Tutar sıfırdan büyük olmalı.";
  const hesapli = form?.hesapId != null && form.hesapId !== "";
  let h = null;
  if (hesapli) {
    h = hesaplar.find(x => String(x.id) === String(form.hesapId));
    if (!h) hatalar.hesapId = "Hesap bulunamadı.";
    else if (h.kapali) hatalar.hesapId = "Kapatılmış hesaba hareket girilemez.";
  } else if (giren) hatalar.hesapId = GERI_ODEME_HESAP_HATASI;
  const pb = h?.paraBirimi || "TRY";
  let doviz = null, liraK = Number.isFinite(t) ? kurus(t) : 0;
  if (h && pb !== "TRY" && !hatalar.tutar) {
    const k = kurCoz(form?.kur, { kaynak: form?.kurKaynak || KUR_KAYNAK.ELLE });
    if (String(form?.kur ?? "").trim() === "") hatalar.kur = KUR_GIRILMEDI_HATASI;
    else if (k.hata) hatalar.kur = k.hata;
    else {
      liraK = karsiKurusu(kurus(t), k.deger);
      if (!(liraK > 0)) hatalar.tutar = DOVIZ_LIRA_SIFIR_HATASI;
      doviz = { dovizTutar: tl(kurus(t)), kur: k.deger, paraBirimi: pb };
    }
  }
  if (giren && t0 && !hatalar.tutar && !hatalar.hesapId) {
    const kova = tedarikciAvansKovasi(t0.id, pb, (hareketler || []).filter(m => m && String(m.id) !== String(form?.id)), giderler);
    if (kurus(t) > kova.acikK) hatalar.tutar = `Geri ödeme açık avanstan fazla olamaz (açık avans ${pbMetni(kova.acikK, pb)}).`;
  }
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  return { hatalar, kayit: dovizAlanlariYaz({ tur: "avans", tarih: form.tarih, tutar: tl(liraK), tedarikciId: t0.id, hesapId: hesapli ? form.hesapId : null,
    yontem: form.yontem || "", aciklama: String(form.aciklama || "").trim(), ...(giren ? { yon: AVANS_YON.GIREN } : {}) }, doviz) };
};

// R10, B2: mahsup aynı çalışanın personel kalemine yapılır; sınır kalem (taksitliyse taksit) kalanı ile açık avans
// borcunun küçüğüdür. kalem: odemeleriUygula'dan geçmiş kalem; giderler: ham dizi (avans borcu için).
// Triyaj bulgu 2: mahsup yalnız ekstre ve borç özetinin kapsamındaki kaleme yapılır (gider tarihi bugün veya öncesi,
// yürürlük ayı veya sonrası); yoksa açık avans düşer ama ekstre o kalemi görmez ve iki rakam ayrışır.
export const mahsupKapsamda = (kalem, { bugun = null, yururlukAy = null } = {}) => kapsamda(kalem, yururlukAy ? `${yururlukAy}-01` : "", bugun);
export const mahsupDogrula = (form, { kalem, turMap, hareketler = [], giderler = [], bugun = null, yururlukAy = null, tedarikciler = [] } = {}) => {
  const hatalar = {};
  if (!kalem) return { hatalar: { hedef: "Mahsup edilecek kalem bulunamadı." }, kayit: null };
  // Spec 0074 R22 (S6): kural davranışa bakar ve personel denetiminden ÖNCE durur (yoksa SGK metni hiç görünmezdi).
  if (sgkDavranisiMi(davranisOf(kalem, turMap))) return { hatalar: { hedef: SGK_MAHSUP_HATASI }, kayit: null };
  // Spec 0155: personel dışı kalemde tedarikçi avansından mahsup (çalışan yolu aynen, C8). Personel kalemine tedarikçi avansı
  // açıkça istenirse reddedilir (AC-14).
  if (form?.taraf === "tedarikci" && davranisOf(kalem, turMap) === DAVRANIS.PERSONEL) return { hatalar: { hedef: PERSONEL_TEDARIKCI_MAHSUP_HATASI }, kayit: null };
  if (davranisOf(kalem, turMap) !== DAVRANIS.PERSONEL) return tedarikciMahsupDogrula(form, { kalem, turMap, hareketler, giderler, bugun, yururlukAy, tedarikciler });
  if (kalem.calisanId == null) return { hatalar: { hedef: "Avans yalnız personel kalemine mahsup edilir." }, kayit: null };
  if (!mahsupKapsamda(kalem, { bugun, yururlukAy })) return { hatalar: { hedef: "Gelecek tarihli ya da yürürlük öncesi maaş kalemine mahsup yapılamaz." }, kayit: null };
  const satirli = satirliMi(kalem);
  if (satirli && form?.taksitId == null) hatalar.hedef = "Taksitli kalemde mahsup bir taksite bağlanır.";
  if (!form?.tarih) hatalar.tarih = "Tarih girilmedi.";
  const t = tutarOku(form?.tutar);
  // Spec 0074 R22, AC-43: SGK personel kaleminde değil; mahsup sınırı 0070 öncesine döndü (SGK kalanı çıkarılmaz).
  const kalanK = odemeHedefKalaniK(kalem, DAVRANIS.PERSONEL, satirli ? form?.taksitId : null);
  const borcK = avansBorcuK(kalem.calisanId, hareketler, giderler);
  if (!Number.isFinite(t)) hatalar.tutar = "Tutar sayıya çevrilemedi.";
  else if (t <= 0) hatalar.tutar = "Tutar sıfırdan büyük olmalı.";
  else if (kurus(t) > borcK) hatalar.tutar = `Açık avans borcundan fazla mahsup edilemez (açık avans ${paraMetni(borcK)} ₺).`;
  else if (kurus(t) > kalanK) hatalar.tutar = `Kalandan fazla mahsup edilemez (kalan ${paraMetni(kalanK)} ₺).`;
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  return { hatalar, kayit: { tur: "mahsup", tarih: form.tarih, tutar: t, calisanId: kalem.calisanId, giderId: kalem.id, taksitId: satirli ? form.taksitId : null,
    hesapId: null, aciklama: String(form.aciklama || "").trim() } };
};

// Spec 0155 R6–R9, R24, R25, R28, P2, P10 (AC-11–AC-18, AC-24–AC-27, AC-58, AC-61, AC-62): tedarikçi avansından mahsup.
// Kalemin yalnız ANA hedefini kapatır (stopaj ve tevkifat vergi dairesinindir). Kova (avansın para birimi) form.avansPb ya da
// varsayılan (kalemin para birimi). Döviz kalemde tutar kalemin para birimindedir, lira kalemin donmuş kurundan (R24); döviz
// avanstan lira kaleme tutar avansın para birimindedir ve kur hareketin kendisidir (R25). Avansın kuru hiçbir yerde okunmaz.
export const PERSONEL_TEDARIKCI_MAHSUP_HATASI = "Tedarikçi avansı personel kalemine mahsup edilmez.";
export const TEDARIKCISIZ_MAHSUP_HATASI = "Tedarikçisi seçilmemiş kaleme avans mahsubu yapılamaz.";
export const baskaTedarikciMahsupHatasi = (ad) => `Bu kalem ${ad || "başka bir tedarikçiye"} ait; avans başka bir tedarikçinin.`;
export const SILINMIS_TEDARIKCI_MAHSUP_HATASI = "Tedarikçisi silinmiş kaleme mahsup yapılamaz.";
export const KAPSAM_DISI_MAHSUP_HATASI = "Gelecek tarihli ya da yürürlük öncesi kaleme mahsup yapılamaz.";
export const YALNIZ_ANA_MAHSUP_HATASI = "Mahsup yalnız tedarikçiye giden kısmı kapatır; stopaj ve tevkifat vergi dairesine ödenir.";
export const IKI_DOVIZ_MAHSUP_HATASI = "Bir döviz avans başka bir dövizdeki kaleme mahsup edilmez.";
export const TL_AVANS_DOVIZ_KALEM_HATASI = "TL avans yalnız lira kaleme mahsup edilir.";
// P2: kalem için uygun kovalar (R28). Lira kalemde TL ve döviz kovaları, döviz kalemde yalnız kendi dövizi; açığı olanlar.
// P2, R8/2: mahsup tutarının varsayılanı (kuruş, alanın biriminde): yerin kalanı ile açık avansın küçüğü; döviz avanstan lira
// kaleme kalan mahsubun kuruyla avansın para birimine çevrilir (kur yoksa açık avans). Ekran çevrim yazmaz (C3).
export const mahsupVarsayilanK = ({ kalanK = 0, acikK = 0, kurluMu = false, kur = null }) => (kurluMu ? (kur > 0 ? Math.min(acikK, dovizKurusu(kalanK, kur)) : acikK) : Math.min(kalanK, acikK));
export const mahsupKovalari = (kalem, kovalar = []) => {
  const kpb = kalemParaBirimi(kalem);
  return (kovalar || []).filter(k => k.acikK > 0 && (kpb === "TRY" || k.paraBirimi === kpb));
};
export const varsayilanMahsupKovasi = (kalem, kovalar = []) => {
  const l = mahsupKovalari(kalem, kovalar);
  return l.find(k => k.paraBirimi === kalemParaBirimi(kalem)) || l[0] || null;
};
const tedarikciMahsupDogrula = (form, { kalem, turMap, hareketler, giderler, bugun, yururlukAy, tedarikciler }) => {
  const hatalar = {};
  const dav = davranisOf(kalem, turMap);
  if (kalem.tedarikciId == null) return { hatalar: { hedef: TEDARIKCISIZ_MAHSUP_HATASI }, kayit: null };
  const tedAdi = (id) => (tedarikciler || []).find(x => idEsit(x.id, id))?.ad;
  if (form?.tedarikciId != null && form.tedarikciId !== "" && !idEsit(form.tedarikciId, kalem.tedarikciId)) return { hatalar: { hedef: baskaTedarikciMahsupHatasi(tedAdi(kalem.tedarikciId)) }, kayit: null };
  if ((tedarikciler || []).find(x => idEsit(x.id, kalem.tedarikciId))?.deletedAt) return { hatalar: { hedef: SILINMIS_TEDARIKCI_MAHSUP_HATASI }, kayit: null };
  if (!mahsupKapsamda(kalem, { bugun, yururlukAy })) return { hatalar: { hedef: KAPSAM_DISI_MAHSUP_HATASI }, kayit: null };
  const satirli = satirliMi(kalem);
  if (satirli && form?.taksitId == null) hatalar.hedef = "Taksitli kalemde mahsup bir taksite bağlanır.";
  if (satirli && form?.taksitId != null) {
    const sat = kalem.taksitler.find(x => String(x.id) === String(form.taksitId));
    if (sat && (sat.hedef || HEDEF.ANA) !== HEDEF.ANA) return { hatalar: { hedef: YALNIZ_ANA_MAHSUP_HATASI }, kayit: null };
  }
  if (!form?.tarih) hatalar.tarih = "Tarih girilmedi.";
  const kpb = kalemParaBirimi(kalem);
  const avansPb = form?.avansPb || kpb;
  if (kpb !== "TRY" && avansPb !== kpb) return { hatalar: { avansPb: avansPb === "TRY" ? TL_AVANS_DOVIZ_KALEM_HATASI : IKI_DOVIZ_MAHSUP_HATASI }, kayit: null };
  const kova = tedarikciAvansKovasi(kalem.tedarikciId, avansPb, (hareketler || []).filter(m => m && String(m.id) !== String(form?.id)), giderler);
  // Ana hedefin kalanı (lira): satırlıda taksidin, satırsızda ANA hedefin.
  const kalanK = satirli ? odemeHedefKalaniK(kalem, dav, form?.taksitId) : (odemeHedefleri(kalem, dav).find(h => h.hedef === HEDEF.ANA)?.kalanK || 0);
  const t = tutarOku(form?.tutar);
  let liraK = 0, doviz = null;
  if (!Number.isFinite(t)) hatalar.tutar = "Tutar sayıya çevrilemedi.";
  else if (t <= 0) hatalar.tutar = "Tutar sıfırdan büyük olmalı.";
  else if (kurus(t) > kova.acikK) hatalar.tutar = `Açık avanstan fazla mahsup edilemez (açık avans ${pbMetni(kova.acikK, avansPb)}).`;
  else if (kpb !== "TRY") {
    // R24: döviz kalem; kur kalemin donmuş kuru, kırpma 0153'teki gibi.
    const kur = Number(kalem.kur), kalanDovizK = dovizKurusu(kalanK, kur);
    if (kurus(t) > kalanDovizK) hatalar.tutar = `Kalandan fazla mahsup edilemez (kalan ${pbMetni(kalanDovizK, kpb)}).`;
    else {
      liraK = kurus(t) === kalanDovizK ? kalanK : Math.min(kalanK, karsiKurusu(kurus(t), kur));
      if (dovizKurusu(kalanK - liraK, kur) === 0) liraK = kalanK;
      if (liraK <= 0) hatalar.tutar = DOVIZ_LIRA_SIFIR_HATASI;
      doviz = { dovizTutar: tl(kurus(t)), kur, paraBirimi: kpb };
    }
  } else if (avansPb !== "TRY") {
    // R25: döviz avanstan lira kaleme; kur bu hareketin kendisi (öneri günün kuru, elle değişir, kayıtta donar).
    const k = kurCoz(form?.kur, { kaynak: form?.kurKaynak || KUR_KAYNAK.ELLE });
    if (String(form?.kur ?? "").trim() === "") hatalar.kur = KUR_GIRILMEDI_HATASI;
    else if (k.hata) hatalar.kur = k.hata;
    else {
      liraK = karsiKurusu(kurus(t), k.deger);
      if (liraK <= 0) hatalar.tutar = DOVIZ_LIRA_SIFIR_HATASI;
      else if (liraK > kalanK) hatalar.tutar = `Kalandan fazla mahsup edilemez (kalan ${pbMetni(kalanK, "TRY")}; ${pbMetni(kurus(t), avansPb)} bu kurla ${pbMetni(liraK, "TRY")}).`;
      doviz = { dovizTutar: tl(kurus(t)), kur: k.deger, paraBirimi: avansPb };
    }
  } else {
    liraK = kurus(t);
    if (liraK > kalanK) hatalar.tutar = `Kalandan fazla mahsup edilemez (kalan ${pbMetni(kalanK, "TRY")}).`;
  }
  if (Object.keys(hatalar).length) return { hatalar, kayit: null };
  return { hatalar, kayit: dovizAlanlariYaz({ tur: "mahsup", tarih: form.tarih, tutar: tl(liraK), tedarikciId: kalem.tedarikciId, giderId: kalem.id,
    taksitId: satirli ? form.taksitId : null, hesapId: null, aciklama: String(form.aciklama || "").trim() }, doviz) };
};

// Spec 0078 triyaj (bulgu 1): çöpten geri alınan ödeme ve mahsup, bugünkü CANLI hareketlerle aynı doğrulayıcılardan geçer
// (odemeDogrula, mahsupDogrula). Silinen ödeme yeniden girildiyse çöpteki kopyası geri alınınca kalem iki kez ödenmiş, hesap
// iki kez düşmüş görünürdü; mahsupta avans borcu eksiye düşerdi. Ebeveyn (hesap, çek) denetlenmez (R20): hesap alanı
// doğrulamaya verilmez. Kalemi bulunmayan (kalıcı silinmiş) ya da tutarsız göç hareketi engellenmez. Dönüş: neden ya da null.
export const copHareketGeriAlmaNedeni = (h, { giderler = [], hareketler = [], turMap = new Map(), bugun = null, yururlukAy = null, tedarikciler = [] } = {}) => {
  // Spec 0155 triyaj (bulgu 3, R12): tedarikçinin geri ödemesi açık avansı aşacak biçimde geri alınamaz (sınır kova içinde).
  if (geriOdemeMi(h) && h.tedarikciId != null) {
    const canliH = (hareketler || []).filter(m => m && !m.deletedAt && String(m.id) !== String(h.id));
    const d = tedarikciAvansDuzenlenebilirMi(h, tl(avansMiktarK(h)), canliH, giderler);
    return d.ok ? null : `Geri alınamadı: ${tedarikciAvansSinirMetni(d)}`;
  }
  if (!h || (h.tur !== "odeme" && h.tur !== "mahsup") || h.tutar == null) return null;
  const kalem = (giderler || []).find(k => k && String(k.id) === String(h.giderId));
  if (!kalem) return null;
  const canli = (hareketler || []).filter(m => m && !m.deletedAt && String(m.id) !== String(h.id));
  const zengin = odemeleriUygula([kalem], canli, turMap)[0];
  // Spec 0153 R13/2: döviz kalemin ANA hedefine giden ödeme doğrulayıcıya kendi döviz tutarıyla verilir (satır tutarı orada döviz).
  const tutar = h.tur === "odeme" && h.dovizTutar != null && hedefDovizKipi(zengin, h.taksitId) ? h.dovizTutar : h.tutar;
  // Spec 0155: tedarikçi mahsubu kendi kovası ve kuruyla yeniden doğrulanır (döviz miktarı avansın para biriminde).
  const ted = h.tur === "mahsup" && h.tedarikciId != null
    ? { tutar: h.dovizTutar != null ? h.dovizTutar : h.tutar, avansPb: avansParaBirimi(h), kur: h.kur, kurKaynak: KUR_KAYNAK.TURETILEN, tedarikciId: h.tedarikciId, taraf: "tedarikci" } : {};
  const form = { tutar, tarih: h.tarih, taksitId: h.taksitId, yontem: h.cekId != null ? "" : h.yontem, ...ted };
  const r = h.tur === "mahsup"
    ? mahsupDogrula(form, { kalem: zengin, turMap, hareketler: canli, giderler, bugun, yururlukAy, tedarikciler })
    : odemeDogrula(form, { kalem: zengin, turMap });
  const ilk = Object.values(r.hatalar || {})[0];
  return ilk ? `Geri alınamadı: ${ilk}` : null;
};

// B6: ekstre borç özetiyle aynı kapsam: canlı, tarihli, yürürlük ayından sonra ve bugünden önce doğan kalemler.
function kapsamda(k, esik, bugun) { return !!k && !k.deletedAt && !!k.tarih && !(esik && k.tarih < esik) && !(bugun && k.tarih > bugun); }
const anaHedef = (k, dav) => odemeHedefleri(k, dav).find(h => h.hedef === HEDEF.ANA) || { toplamK: 0, kalanK: 0 };
// Kalemin ana hedefine (kiraya veren / tedarikçi / çalışan) giden ödeme ve mahsuplar, tarih sırasıyla ve her birinin ana
// hedefe düşen payı: hareketler sırayla eklenip motor yeniden çalıştırılır, kalan farkı o hareketin payıdır (B7: tutarsız
// göç hareketi o anki kalanı kapatır). Stopaja giden pay tedarikçi ekstresine girmez.
const anaPaylari = (k, hareketler, turMap) => hareketPaylari(k, hareketler, turMap, { yalnizAna: true }); // spec 0041 Q1: tek hesap
const sirala = (satirlar) => satirlar.sort((a, b) => (a.tarih || "").localeCompare(b.tarih || "") || a.sira - b.sira);
const yuru = (satirlar, baslangicK = 0) => { let b = baslangicK; for (const s of satirlar) { b += s.etkiK; s.bakiyeK = b; } return b; };
// Tarih aralığı: aralıktan önceki satırlar "Devreden bakiye" olur, sonrası çıkar.
const araliga = (satirlar, aralik) => {
  const bas = aralik?.bas || "", bit = aralik?.bit || "";
  const once = bas ? satirlar.filter(s => (s.tarih || "") < bas) : [];
  const ic = satirlar.filter(s => (!bas || (s.tarih || "") >= bas) && (!bit || (s.tarih || "") <= bit));
  const devirK = once.reduce((a, s) => a + s.etkiK, 0);
  const son = yuru(ic, devirK);
  return { devirK: bas ? devirK : null, satirlar: ic, bakiyeK: son, bakiye: tl(son) };
};

// Spec 0156 R1/2: satırın deterministik kimliği (açık ayrıntı aralık süzgecinde yerinde kalır; çizim anahtarı da budur).
const satirAnahtari = (s) => `${s.tur}:${s.kalem?.id ?? ""}:${s.hareket?.id ?? ""}`;
const anahtarla = (satirlar) => { for (const s of satirlar) s.anahtar = satirAnahtari(s); return satirlar; };
// Spec 0156 R5/3 (P3): ekstre ayrıntısının hesap adı. Hesap listesi boşsa (Kasa yetkisi yok) boş dize: ayrıntı satırı çizmez,
// gerçek hesaba "Silinmiş hesap" denmez. İki bileşendeki kopyanın tek yeri.
export const HESAP_BELIRTILMEDI = "Hesap belirtilmedi";
export const SILINMIS_HESAP = "Silinmiş hesap";
export const hesapAdiCoz = (hesaplar, id) => {
  const liste = Array.isArray(hesaplar) ? hesaplar : [];
  if (!liste.length) return "";
  if (id == null || id === "") return HESAP_BELIRTILMEDI;
  const h = liste.find(x => String(x.id) === String(id));
  return h ? h.ad : SILINMIS_HESAP;
};

// R12, AC-16: tedarikçi ekstresi. Borç = kalemin ana hedef tutarı (KDV dâhil; kirada kiraya verene giden kısım).
export const tedarikciEkstresi = (tedarikciId, { giderler = [], hareketler = [], turler = [], yururlukAy = null, bugun = null, aralik = null } = {}) => {
  const turMap = turHaritasi(turler);
  const esik = yururlukAy ? `${yururlukAy}-01` : "";
  const satirlar = [];
  for (const k of giderler) {
    if (!kapsamda(k, esik, bugun) || !idEsit(k.tedarikciId, tedarikciId)) continue;
    const dav = davranisOf(k, turMap);
    if (dav === DAVRANIS.PERSONEL) continue;
    const toplamK = anaHedef(k, dav).toplamK;
    if (toplamK <= 0) continue;
    // Spec 0156 R2, R4/2 (C2/2): ayrıntının vergi kırılımı, kalemin BÜTÜN ana hedef ödemeleri ve kalanı aralık süzmesinden önce
    // ve koşulsuz yazılır; ödeme payları döngüde zaten hesaplanıyor (ek hesap yok).
    const paylar = anaPaylari(k, hareketler, turMap);
    // P8: satırın davranışı (kapanış etiketi ve taksit adı kalemin kendi hedef adıyla; pencere tür listesi almaz, R4/2).
    satirlar.push({ tarih: k.tarih, sira: 0, tur: "borc", kalem: k, etkiK: toplamK, tutarK: toplamK,
      vergi: kalemVergiKirilimi(k, dav), odemeler: paylar, kalanK: anaHedef(k, dav).kalanK, davranis: dav });
    // Spec 0155 R15/2 (AC-50): mahsup kendi satır türüyle ve net etkisi sıfır (borcu ve alacağı birlikte kapatır; çalışan
    // ekstresinin ikizi). Ödeme satırı yalnız ödemedir; aksi hâlde avans satırı alacağı, mahsup borcu bir kez daha düşürürdü.
    for (const p of paylar) satirlar.push(p.hareket.tur === "mahsup"
      ? { tarih: p.hareket.tarih || k.tarih, sira: 1, tur: "mahsup", kalem: k, hareket: p.hareket, etkiK: 0, tutarK: p.payK, davranis: dav }
      : { tarih: p.hareket.tarih || k.tarih, sira: 1, tur: "odeme", kalem: k, hareket: p.hareket, etkiK: -p.payK, tutarK: p.payK, goc: p.hareket.kaynak === "goc", davranis: dav });
  }
  // Spec 0155 R15, R15/4 (AC-29, AC-52): tedarikçi avansı alacak doğurur (bakiye eksiye), geri ödeme alacağı azaltır; tutar
  // lira karşılığıdır (bakiye lira yürür, X8).
  const avanslar = (hareketler || []).filter(m => m && !m.deletedAt && m.tur === "avans" && idEsit(m.tedarikciId, tedarikciId));
  for (const m of avanslar) {
    const giren = m.yon === AVANS_YON.GIREN;
    satirlar.push({ tarih: m.tarih, sira: 2, tur: giren ? "geriOdeme" : "avans", hareket: m, etkiK: giren ? kurus(m.tutar) : -kurus(m.tutar), tutarK: kurus(m.tutar) });
  }
  const sirali = anahtarla(sirala(satirlar));
  if (!avanslar.length) return araliga(sirali, aralik);
  // P1 (R15/3, R26): kovalar tarih sırasıyla yürütülür (okuyucuyla aynı adım); döviz kovasını kapatan satır lira kalıntısını
  // (kur farkı) kendi etkisine katar, ayrıntısı bunu söyler. Son bakiye = borç özeti satırı − açık avansın lira karşılığı.
  // Triyaj bulgu 2: yürütme okuyucunun kendisidir (kova sırası ekranın satır sırasına bağlı değil).
  const { farklar } = kovaYurut(hareketler, giderler);
  for (const x of sirali) {
    if (!(x.tur === "avans" || x.tur === "geriOdeme" || (x.tur === "mahsup" && x.hareket?.tedarikciId != null))) continue;
    const fark = farklar.get(String(x.hareket.id));
    if (fark) { x.etkiK += fark; x.kurFarkiK = fark; }
  }
  const r = araliga(sirali, aralik);
  const acikAvans = tedarikciAvanslari(hareketler, giderler).get(String(tedarikciId)) || [];
  return { ...r, acikAvans, avansLiraK: acikAvans.reduce((a, k) => a + k.liraK, 0) };
};

// R13, AC-17, B8: çalışan ekstresi, tek net sütun: + çalışana borcumuz, − çalışandan alacağımız. Maaş kalemi borç doğurur,
// ödeme borcu düşer, avans alacak doğurur (net −), mahsup borcu ve alacağı birlikte kapatır (net 0; tutar ayrıca yazar).
export const calisanEkstresi = (calisanId, { giderler = [], hareketler = [], turler = [], yururlukAy = null, bugun = null, aralik = null } = {}) => {
  const turMap = turHaritasi(turler);
  const esik = yururlukAy ? `${yururlukAy}-01` : "";
  const satirlar = [];
  for (const k of giderler) {
    if (!kapsamda(k, esik, bugun) || !idEsit(k.calisanId, calisanId) || davranisOf(k, turMap) !== DAVRANIS.PERSONEL) continue;
    // Spec 0042 R6, AC-10: çalışanın alacağı kalemin bütün hedefleridir (resmi ve elden); her ödeme hangi hedefi
    // kapattığını taşır (satırlı kalemde bağlı satırın hedefi).
    // Spec 0074 R21: SGK personel kaleminin hedefi değildir; ekstre 0070 öncesindeki sade hâlinde.
    const toplamK = odemeHedefleri(k, DAVRANIS.PERSONEL).reduce((a, h) => a + h.toplamK, 0);
    satirlar.push({ tarih: k.tarih, sira: 0, tur: "maas", kalem: k, etkiK: toplamK, tutarK: toplamK,
      // Spec 0156 triyaj (bulgu 1): yol parası (0070 R8, elden tarafında) satırın tutarında; ayrıntı onu kendi satırıyla yazar.
      // Yalnız doluyken yazılır (yol parasız kalemin kırılımı spec öncesiyle aynı).
      kirilim: { resmiK: kurus(k.resmiTutar), eldenK: kurus(k.eldenTutar), ekK: ekOdemeKurus(k), maasK: maasKurus(k), ...(kurus(k.yolParasi) > 0 ? { yolK: kurus(k.yolParasi) } : {}) } });
    const hedefMap = hareketHedefPaylari(k, hareketler, turMap);
    for (const p of hareketPaylari(k, hareketler, turMap)) {
      const mahsup = p.hareket.tur === "mahsup";
      const hedef = (k.taksitler || []).find(r => idEsit(r.id, p.hareket.taksitId))?.hedef || null;
      // Spec 0051 R8, R10 (Q1): hedef payları (satırsız kalemde de; bölünmüş hareket iki hedef taşır).
      const hedefPaylari = hedefMap.get(String(p.hareket.id)) || [];
      satirlar.push({ tarih: p.hareket.tarih || k.tarih, sira: 1, tur: mahsup ? "mahsup" : "odeme", kalem: k, hareket: p.hareket, hedef, hedefPaylari,
        etkiK: mahsup ? 0 : -p.payK, tutarK: p.payK, goc: p.hareket.kaynak === "goc" });
    }
  }
  for (const m of hareketler || []) if (m && m.tur === "avans" && idEsit(m.calisanId, calisanId)) {
    satirlar.push({ tarih: m.tarih, sira: 2, tur: "avans", hareket: m, etkiK: -kurus(m.tutar), tutarK: kurus(m.tutar) });
  }
  const r = araliga(anahtarla(sirala(satirlar)), aralik);
  return { ...r, avansBorcK: avansBorcuK(calisanId, hareketler, giderler) };
};
