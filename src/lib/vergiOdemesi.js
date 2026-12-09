// Spec 0178: vergi taksidinin ödeme planı (R2–R11, R21/2, C2, C5). Okuyucu yaprak modülde (`vergiTaksit.js`), burada yeniden verilir.
// Saf: React ve saat okumaz.
import { giderKalemDogrula, odemeleriUygula, tutarCoz, DAVRANIS, HEDEF } from "./gider";
import { odemeGirisiHazirla } from "./formOdemesi";
import { kapanisOf, donemAdi, KZ_ESLEME, KZ_ESLEME_ADLARI } from "./karVergi";
import { taksitOdemeleri, taksitDurumu } from "./vergiTaksit";
export { taksitOdemeleri, taksitDurumu, TAKSIT_DURUMU, donemOdemeliMi } from "./vergiTaksit";

// ── Ödeme planı (R2–R11, R21/2, C2, C5; Karar 38, 41, 42) ──

export const VERGI_METIN = Object.freeze({
  kapanmadi: "Dönem kapanmadan taksit planı kesinleşmez; ödeme dönem kapandıktan sonra girilir.",
  taksitYok: "Taksit dönemin donmuş planında bulunamadı.",
  turSec: "Gider türü seçin.",
  turNormal: "Yalnız normal davranışlı gider türleri seçilebilir (kira, personel ve SGK türleri başka alanlar ister).",
  turListeIbaresi: "Kira, personel ve SGK türleri listelenmez: o türler başka alanlar ister.",
  hesapSec: "Kasa hesabı seçin; vergi ödemesi bir hesaptan çıkar.",
  hesapTl: "Vergi ödemesi yalnız açık TL hesaptan yapılır.",
  tutar: "Tutar sıfırdan büyük olmalı.",
  asim: (kalanK) => `Tutar taksidin kalanını aşıyor (kalan ${(kalanK / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺).`,
  esleme: (ad) => `Bu türün kâr zarar eşlemesi "${ad}": vergi ödemesi bu satıra girerse aynı vergi hem matrahı düşürür hem matrahtan hesaplanır. Önerilen eşleme: ${KZ_ESLEME_ADLARI[KZ_ESLEME.KKEG]}.`,
  eslenmemis: `Bu tür kâr zarar tablosuna eşlenmemiş; önerilen eşleme: ${KZ_ESLEME_ADLARI[KZ_ESLEME.KKEG]}.`,
  oneri: `Önerilen eşleme: ${KZ_ESLEME_ADLARI[KZ_ESLEME.KKEG]} (matrahta net etkisiz).`,
  yururluk: "Tarih gider takibinin yürürlük ayından önce: kalem o tarihte ne Giderler listesinde ne dönem raporunda görünür.",
  kasaYok: "Kasa hesabı seçmek için Kasa sekmesi gerekir; vergi ödemesi bir hesaptan çıkar.",
  izinYok: "Vergi ödemesi gider ekleme ve gider ödeme izinlerini ister.",
  yenidenAcmaYok: "Bu dönemin taksitlerine ödeme girilmiş; dönemi yeniden açmak için önce ödemeleri silin.",
});
const GUVENLI_ESLEMELER = new Set([KZ_ESLEME.YOK, KZ_ESLEME.KKEG]);
// R9/2: yalnız normal davranışlı, çöpte olmayan türler.
export const vergiOdemeTurleri = (turler = []) => (turler || []).filter(t => t && !t.deletedAt && (t.davranis || DAVRANIS.NORMAL) === DAVRANIS.NORMAL);
// Karar 41: son kullanılan tür, yoksa ilk KKEG eşlemeli normal tür, o da yoksa boş.
export const onerilenTur = (turler = [], sonTurId = null) => {
  const l = vergiOdemeTurleri(turler);
  if (sonTurId != null && l.some(t => String(t.id) === String(sonTurId))) return sonTurId;
  return l.find(t => t.karZararSatiri === KZ_ESLEME.KKEG)?.id ?? "";
};
// R10, R10/2: dört gerçek gider satırı ya da eşlenmemiş tür uyarır; KKEG ve "tabloya girmez" güvenli.
export const eslemeUyarisi = (tur) => {
  if (!tur) return null;
  const e = tur.karZararSatiri;
  if (!e) return VERGI_METIN.eslenmemis;
  return GUVENLI_ESLEMELER.has(e) ? null : VERGI_METIN.esleme(KZ_ESLEME_ADLARI[e] || e);
};
export const vergiKalemAciklamasi = (donem, taksit, adet) => `${donemAdi(donem)} · ${taksit?.sira ?? "?"}/${adet}. taksit vergi ödemesi`;
// Karar 38: "Çek (ciro)" ve "Çek (kendi)" listede yok (kendi çek kaydı ve doğrulama yolu ister).
export const ODEME_YONTEMLERI_VERGI = Object.freeze(["", "Nakit", "Havale", "Kredi Kartı"]);

// İki geçişli yazımın tek planı (R7/2): kalem ve hareket birlikte; hata varsa ikisi de null.
// form: { tarih, tutar, hesapId, yontem, turId, aciklama }; ctx: { donem, taksitId, kalemId, turler, turMap, hesaplar, giderler, hareketler, yururlukAy }.
export const vergiOdemePlani = (form, { donem, taksitId, kalemId = "__gecici__", turler = [], turMap, hesaplar = [], giderler = [], hareketler = [], yururlukAy = null } = {}) => {
  const hatalar = {}, uyarilar = [];
  const sonuc = (kalem = null, hareketlerN = null) => ({ hatalar, uyarilar, kalem, hareketler: hareketlerN });
  const kap = kapanisOf(donem);
  if (!kap) { hatalar.genel = VERGI_METIN.kapanmadi; return sonuc(); }
  const taksitler = kap.taksitler || [];
  const t = taksitler.find(x => String(x.id) === String(taksitId));
  if (!t) { hatalar.genel = VERGI_METIN.taksitYok; return sonuc(); }
  const tur = form?.turId != null && form.turId !== "" ? (turler || []).find(x => String(x.id) === String(form.turId)) : null;
  if (!tur) hatalar.turId = VERGI_METIN.turSec;
  else if ((tur.davranis || DAVRANIS.NORMAL) !== DAVRANIS.NORMAL) hatalar.turId = VERGI_METIN.turNormal;
  const hesap = form?.hesapId != null && form.hesapId !== "" ? (hesaplar || []).find(h => String(h.id) === String(form.hesapId)) : null;
  if (!hesap) hatalar.hesapId = VERGI_METIN.hesapSec;
  else if (hesap.kapali || (hesap.paraBirimi || "TRY") !== "TRY") hatalar.hesapId = VERGI_METIN.hesapTl;
  const c = tutarCoz(form?.tutar);
  const tutarK = !c || c.bos || c.gecersiz || !Number.isFinite(c.deger) ? NaN : Math.round(c.deger * 100);
  const kalanK = taksitDurumu(taksitOdemeleri(giderler, hareketler), donem.id, t).kalanK;
  if (!(tutarK > 0)) hatalar.tutar = VERGI_METIN.tutar;
  else if (tutarK > kalanK) hatalar.tutar = VERGI_METIN.asim(kalanK); // R4/2: taksit düzeyinde sınır
  if (tur) { const u = eslemeUyarisi(tur); if (u) uyarilar.push(u); }
  if (yururlukAy && form?.tarih && form.tarih < `${yururlukAy}-01`) uyarilar.push(VERGI_METIN.yururluk);
  if (Object.keys(hatalar).length) return sonuc();
  // R2/2: ödenen tutar, KDV'siz, tedarikçisiz, TL; açıklama dönem adı ve taksit numarasından.
  const kalemForm = { id: kalemId, tarih: form.tarih, turId: tur.id, tutar: tutarK / 100, kdvOrani: 0, kdvYonu: "haric",
    aciklama: String(form.aciklama ?? "").trim() || vergiKalemAciklamasi(donem, t, taksitler.length), vergiDonemId: donem.id, vergiTaksitId: t.id };
  const kv = giderKalemDogrula(kalemForm, { turMap, tedarikciler: [] });
  if (!kv.kayit) { hatalar.genel = kv.hatalar.map(h => h.mesaj).join(" "); return sonuc(); }
  const zengin = odemeleriUygula([kv.kayit], [], turMap)[0];
  const od = odemeGirisiHazirla(zengin, { turMap, tarih: form.tarih, hesaplar,
    satirlar: [{ anahtar: "v", hedef: HEDEF.ANA, sira: 1, tutar: String(tutarK / 100).replace(".", ","), yontem: form.yontem || "", hesapId: form.hesapId, aciklama: "" }] });
  if (!od.hareketler) {
    const s = Object.values(od.hatalar.satirlar || {})[0] || {};
    if (s.tarih) hatalar.tarih = s.tarih;
    hatalar.genel = [...Object.values(s).filter(Boolean), ...(od.hatalar.hedefler || []), ...(od.hatalar.genel || [])].join(" ") || "Ödeme doğrulanamadı.";
    return sonuc();
  }
  return sonuc(kv.kayit, od.hareketler);
};
