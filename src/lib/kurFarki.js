// Spec 0169 C2: satış tahsilatının kur farkının TEK hesabı. Ekranlar ve raporlar çarpım yazmaz; tahsilatın `kur` alanının tek
// yazıcısı da burada. Kur ilkelleri (ayrıştırıcı, öneri, kuruş çevrimi, sapma uyarısı) `kur.js` yaprak modülünden gelir (C1;
// bileşenler aynı adları `doviz.js` üzerinden alır). Alanın anlamı "1 birim = X TL" (birim tahsilatın `currency`'si).
//
// Yapısal asimetri (Context): gider ödemesinde `tutar` TL'dir ve `dovizTutar` dövizdir (0152); tahsilatta `tutar` kaydın kendi
// para birimindedir ve TL karşılığı hiç saklanmaz, burada türetilir.
import { kurCoz, KUR_KAYNAK, KUR_ONDALIK_ELLE, ondalikYuvarla, karsiKurusu, kurOnerisi, dovizMi, kurSapmaUyarisi, kurGirdisi } from "./kur";
import { kurus } from "./gider";
import { parseMoney, isPaymentReceived, odemeGelirTarihi, cekDurumuOf } from "./utils";
import { sahipsizHaric } from "./sahipsiz";

// ── Metinler (C8) ────────────────────────────────────────────────────────────────────────────────────────────────────────
export const kurAlanEtiketi = (pb) => `Kur (1 ${pb} = ? TL)`;
export const CEK_KUR_IPUCU = "Çekin kuru tahsil edildiği günün kurudur; çek tahsil edilince ödemeyi düzenleyip girin.";
export const KART_KUR_IPUCU = "Kartta kur, ödeme tarihinin kurudur (blokajın bittiği gün değil).";
export const KART_TABAN_IBARESI = "Kur farkı kaydın tutarından hesaplanır; kart komisyonu kesintisi tabandan düşülmez.";
export const KUR_BOS_IPUCU = "Kur girilmezse tahsilat kaydedilir ama kur farkı hesabına girmez.";
export const BUGUN_KURU_IBARESI = "Önerilen kur bugünün kurudur.";
export const GUNUN_KURU_DUGMESI = "Günün kurunu kullan";
export const KUR_GIRILMEDI_ROZETI = "kur girilmedi";
export const KUR_GIRILMEDI_IPUCU = "Bu döviz tahsilatın kuru girilmedi; kur farkı hesabına girmez. Düzenleyip tahsil gününün kurunu yazın.";
export const PARA_BIRIMI_UYARISI = "Bu makinanın tahsilatları var; para birimi değişirse satış kuru yenilenir ve kur farkı rakamları değişir.";

// ── Kur: çözüm, öneri, tek yazıcı ────────────────────────────────────────────────────────────────────────────────────────
// R2/2, R2/3, Karar 35: kur her yolda elle kuralıyla (en çok dört ondalık) çözülür; boş kur geçerlidir (R3, AC-7).
export const tahsilatKurCoz = (ham) => {
  if (ham == null || String(ham).trim() === "") return { deger: null, hata: null };
  return kurCoz(typeof ham === "number" ? String(ham).replace(".", ",") : ham, { kaynak: KUR_KAYNAK.ELLE });
};
// R2, Karar 35: günün kuru, dört ondalığa yuvarlanmış (satisKuruUygula ile aynı rakam). Dönüş { deger, neden }.
export const tahsilatKurOnerisi = (pb, rates, ratesErr) => {
  const o = kurOnerisi(pb, rates, ratesErr);
  return o.deger > 0 ? { deger: ondalikYuvarla(o.deger, KUR_ONDALIK_ELLE), neden: null } : o;
};
export const kurMetinOf = (n) => kurGirdisi(n);
// Yeni satırın önerisi (R13, Karar 33): çekte öneri yok; öteki yöntemlerde günün kuru.
export const satirKurOnerisi = (yontem, pb, rates, ratesErr) => {
  if (!dovizMi(pb)) return { deger: null, neden: null };
  if (yontem === "Çek") return { deger: null, neden: CEK_KUR_IPUCU };
  return tahsilatKurOnerisi(pb, rates, ratesErr);
};
// Satırın geçici kur kaynağı (Karar 36): "oneri" = alana öneri yazıldı ve kullanıcı dokunmadı, "elle" = kullanıcı yazdı ya da sildi.
export const SATIR_KUR_KAYNAK = { ONERI: "oneri", ELLE: "elle" };
// İki kurucunun ortak kuralı (AC-55): satırın kayda yazılacak kuru. Dokunulmamış öneride `satisKuru` verilmişse o (ilk ödeme,
// Karar 36; çekte öneri yoktur), değilse satırın metni çözülür. Geçersiz metin null döner (kayıt öncesi `satirKurHatasi` durdurur).
export const satirKurunuCoz = (r, satisKuru = null) => {
  if (!r) return null;
  if (r._kurKaynak === SATIR_KUR_KAYNAK.ONERI && r.yontem !== "Çek" && Number(satisKuru) > 0) return Number(satisKuru);
  return tahsilatKurCoz(r.kur).deger;
};
// Kayıt öncesi doğrulama (AC-11, AC-35): döviz tahsilatta kur metni geçersizse hata metni, değilse null.
export const satirKurHatasi = (kurMetni, pb) => (dovizMi(pb) ? tahsilatKurCoz(kurMetni).hata : null);
// R2/3: engellemeyen sapma uyarısı (spec 0157 emsali).
export const tahsilatKurSapmasi = (ham, pb, rates) => {
  const k = tahsilatKurCoz(ham).deger;
  // Triyaj bulgu 5: uyarıdaki günün kuru alana önerilen kurla aynı biçimde (dört ondalığa yuvarlanmış); eşik değişmez.
  const g = tahsilatKurOnerisi(pb, rates, false).deger;
  return k > 0 && g > 0 ? kurSapmaUyarisi(k, g) : null;
};
// C1 muafiyeti, AC-48: tek alanlık yazıcı. Alanı her çağrıda siler, yalnız döviz tahsilatta ve doluyken yazar (R5).
export const tahsilatKurYaz = (kayit, kur) => {
  if (!kayit) return kayit;
  const { kur: _eski, ...r } = kayit;
  const n = Number(kur);
  return dovizMi(r.currency) && n > 0 ? { ...r, kur: n } : r;
};

// ── Kur farkının kapsamı (R18, R20, R20/2, Karar 38, 40) ────────────────────────────────────────────────────────────────
export const KUR_FARKI_DURUM = {
  UYGUN: "uygun", KURSUZ: "kursuz", SATIS_KURUSUZ: "satisKurusuz", UYUSMAYAN: "uyusmayan", CIRO: "ciro", ALINMAMIS: "alinmamis", TL: "tl", SAHIPSIZ: "sahipsiz",
};
const D = KUR_FARKI_DURUM;
const pbOf = (x) => x || "TRY";
// Bir tahsilatın kur farkı hesabına göre durumu. `musteri` tahsilatın makina kaydı (yoksa sahipsiz).
export const kurFarkiDurumu = (p, musteri, bugun) => {
  if (!p) return D.TL;
  const pb = pbOf(p.currency);
  if (!musteri) return dovizMi(pb) ? D.SAHIPSIZ : D.TL;
  const satisPb = pbOf(musteri.currency);
  if (!dovizMi(pb) && !dovizMi(satisPb)) return D.TL;
  if (pb !== satisPb) return D.UYUSMAYAN;
  if (cekDurumuOf(p) === "ciro") return D.CIRO;
  if (!isPaymentReceived(p, bugun)) return D.ALINMAMIS;
  if (!(Number(musteri.satisKuru) > 0)) return D.SATIS_KURUSUZ;
  if (!(Number(p.kur) > 0)) return D.KURSUZ;
  return D.UYGUN;
};
// Karar 38: rozet ve sayaç aynı kümeyi gösterir. Rozet yalnız "kur girilmedi" durumunda.
export const kurGirilmediMi = (p, musteri, bugun) => !!musteri && !musteri.deletedAt && !!p && !p.deletedAt && String(p.customerId) === String(musteri.id)
  && kurFarkiDurumu(p, musteri, bugun) === D.KURSUZ;

// C5, AC-50: tek tahsilatın farkı. İki TL karşılığı AYRI AYRI kuruşa çevrilir, fark iki kuruş değerinin çıkarmasıdır.
// R7/2: (tahsilat kuru − satış kuru) × döviz tutar sıfırdan büyükse kâr (gider tarafının, kasa.kurFarkiToplami'nın tersi).
// R19: taban kaydın `tutar` alanıdır (kart komisyonu kesintisi düşülmez).
export const tahsilatKurFarkiK = (p, musteri) => {
  const dovizK = kurus(parseMoney(p?.tutar));
  return karsiKurusu(dovizK, Number(p?.kur)) - karsiKurusu(dovizK, Number(musteri?.satisKuru));
};

// R10/2, R20/3, Karar 41: kümenin tek kurucusu. Aylık raporla aynı iki adım (deletedAt, sahipsizHaric); satır başına durum ve
// dönem günü (`odemeGelirTarihi`, R13/2). Çöpteki tahsilat listede yoktur; müşterisi çözülemeyen `sahipsiz` durumuyla gelir.
export const kurFarkiSatirlari = (veri = {}, bugun) => {
  const canliMusteriler = (veri.customers || []).filter(c => c && !c.deletedAt);
  const canliOdemeler = (veri.payments || []).filter(p => p && !p.deletedAt);
  const { payments: sahipli } = sahipsizHaric(canliMusteriler, { payments: canliOdemeler });
  const sahipliIdler = new Set(sahipli.map(p => p.id));
  const musteri = new Map(canliMusteriler.map(c => [String(c.id), c]));
  return canliOdemeler.map(p => {
    const c = sahipliIdler.has(p.id) ? musteri.get(String(p.customerId)) : null;
    const durum = kurFarkiDurumu(p, c, bugun);
    return { p, musteri: c, durum, gun: odemeGelirTarihi(p), farkK: durum === D.UYGUN ? tahsilatKurFarkiK(p, c) : null };
  });
};
// R10, R10/3, R12: dönem toplamı. Aralığın iki ucu dahil; tarihsiz tahsilat hesaba girmez ve eksik sayacına girer.
// Dönüş { karK, zararK, sayac: { kursuz, tarihsiz, satisKurusuz, uyusmayan, ciro, sahipsiz }, eksik } (karK ve zararK ≥ 0).
export const satisKurFarki = (veri = {}, { baslangic = "", bitis = "" } = {}, bugun) => {
  const sayac = { kursuz: 0, tarihsiz: 0, satisKurusuz: 0, uyusmayan: 0, ciro: 0, sahipsiz: 0 };
  let karK = 0, zararK = 0;
  const aralikta = (t) => !((baslangic && t < baslangic) || (bitis && t > bitis));
  for (const { durum, gun, farkK } of kurFarkiSatirlari(veri, bugun)) {
    if (durum === D.TL || durum === D.ALINMAMIS) continue;
    if (!gun) { if (durum === D.UYGUN || durum === D.KURSUZ) sayac.tarihsiz += 1; continue; }
    if (!aralikta(gun)) continue;
    if (durum !== D.UYGUN) { sayac[durum] += 1; continue; }
    if (farkK > 0) karK += farkK; else zararK += -farkK;
  }
  return { karK, zararK, sayac, eksik: sayac.kursuz + sayac.tarihsiz };
};

// R6, R12, Karar 40, 44: Kâr ve Vergi'nin kambiyo satırları altındaki ibare. Sayaçların hiçbiri yoksa boş.
export const kurFarkiEksikMetni = (sayac) => {
  if (!sayac) return "";
  const p = [];
  if (sayac.kursuz) p.push(`${sayac.kursuz} döviz tahsilatın kuru girilmedi`);
  if (sayac.tarihsiz) p.push(`${sayac.tarihsiz} döviz tahsilatın tarihi yok (her dönemde sayılır)`);
  if (sayac.satisKurusuz) p.push(`${sayac.satisKurusuz} tahsilatın satışında satış kuru yok`);
  if (sayac.uyusmayan) p.push(`${sayac.uyusmayan} tahsilatın para birimi satışla uyuşmuyor`);
  if (sayac.ciro) p.push(`${sayac.ciro} tahsilat ciro edildi`);
  if (sayac.sahipsiz) p.push(`${sayac.sahipsiz} tahsilatın müşterisi bulunamadı`);
  return p.length ? `Satış tahsilatı kur farkına girmeyen kayıtlar: ${p.join("; ")}.` : "";
};
