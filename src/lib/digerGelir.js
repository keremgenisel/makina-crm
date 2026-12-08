// Spec 0170: satışa bağlı olmayan gelirler (SGK teşviki, hibe, prim). Saf motor: React ve saat okumaz, para kuruşla (C6).
// Kayıt yalnız TL'dir ve KDV alanı hiç taşımaz (R1, R4): doğrulayıcı kaydı yeniden kurar, para birimi ya da KDV anahtarı
// yazılmaz; okumada yazılmış bir para birimi yok sayılır (TL kovası, AC-12). Gelir hiçbir kasa bakiyesine girmez (X7) ve
// KDV hesabına girmez (R10): kasa ve KDV motorları bu modülü içe almaz (tarama).
//
// Ad tuzağı (C1): `gider.js`'in `DAVRANIS.SGK`'sı SGK'ya ödenen PRİMDİR (gider); buradaki `sgkTesvik` SGK'dan gelen teşviktir
// (gelir). İki kavram hiçbir alanı paylaşmaz.
import { trLower } from "./utils";
import { tutarCoz, kurus } from "./gider";
import { BELIRSIZ_DESEN, BELIRSIZ_HATASI } from "./tutarGirdisi";
import { gecerliGunMu } from "./gecerlilik";

// R2/2: gelir türünün kâr zarar satırı eşlemesi (gider türünün `karZararSatiri` alanının kardeşi). Boş = Diğer gelirler satırı.
export const GELIR_ESLEME = Object.freeze({ SGK_TESVIK: "sgkTesvik", DIGER: "diger" });
export const GELIR_ESLEMELERI = Object.freeze([GELIR_ESLEME.SGK_TESVIK, GELIR_ESLEME.DIGER]);
export const GELIR_ESLEME_ADLARI = Object.freeze({ [GELIR_ESLEME.SGK_TESVIK]: "SGK teşviki", [GELIR_ESLEME.DIGER]: "Diğer gelirler" });
export const GELIR_ACIKLAMA_MAX = 200; // R1/3
export const GELIR_TUR_AD_MAX = 80; // R2/4

export const GELIR_METIN = Object.freeze({
  kdvKurali: "Bu bölüm KDV'siz gelirler içindir (SGK teşviki, hibe, prim). KDV doğuran bir gelir fatura kesilmesini gerektirir ve satış olarak girilir.",
  kasaIbaresi: "Gelir kaydı hiçbir kasa hesabına bağlanmaz ve hiçbir bakiyeye girmez.",
  turuSilinmis: "türü silinmiş",
  finansAltYazi: "Satışa bağlı olmayan gelirler (SGK teşviki, hibe). Tahsil edilmiş kabul edilir; KDV'sizdir.",
  tarihYok: "Tarih girilmeli (gün.ay.yıl).",
  turYok: "Gelir türü seçilmeli.",
  turBulunamadi: "Seçilen gelir türü bulunamadı.",
  tutarGecersiz: "Tutar sayıya çevrilemedi. Örnek: 5.000,00",
  tutarSifir: "Tutar sıfırdan büyük olmalı.",
  aciklamaUzun: `Açıklama en çok ${GELIR_ACIKLAMA_MAX} karakter olabilir.`,
  turAdYok: "Tür adı boş olamaz.",
  turAdUzun: `Tür adı en çok ${GELIR_TUR_AD_MAX} karakter olabilir.`,
  turAdVar: "Bu adda bir gelir türü zaten var.",
  eslemesizSecenek: "Eşlenmedi (Diğer gelirler)",
});
export const turKullanimdaMetni = (n) => `Bu türde ${n} gelir kaydı var (çöpteki dahil); tür silinemez. Önce kayıtların türünü değiştirin.`;
export const eslemesizGelirMetni = (n) => `${n} gelir türü kâr zarar satırına eşlenmemiş; tutarları "Diğer gelirler" satırına girdi (Ayarlar › Giderler › Gelir Türleri).`;

// R2/2: eşleme yalnız tanınan değerdir; tanınmayan ya da boş değer `null` (eşlemesiz, Diğer gelirler satırına düşer).
export const gelirEslemesiOf = (tur) => (GELIR_ESLEMELERI.includes(tur?.karZararSatiri) ? tur.karZararSatiri : null);

// ── Doğrulama ──
// R1, R1/2, R1/3, R5: tarih zorunlu ve takvimde geçerli; tür listede; tutar `tutarCoz` ile (belirsiz sayı reddedilir),
// sıfırdan büyük; açıklama kırpılır, en çok 200 karakter. Kayıt yeniden kurulur: para birimi ve KDV anahtarı yazılmaz (AC-28).
export const gelirDogrula = (form, { turler = [] } = {}) => {
  const hata = {};
  const tarih = String(form?.tarih ?? "");
  if (!gecerliGunMu(tarih)) hata.tarih = GELIR_METIN.tarihYok;
  const turId = form?.turId;
  if (turId == null || turId === "") hata.turId = GELIR_METIN.turYok;
  else if (!(turler || []).some(t => t && String(t.id) === String(turId))) hata.turId = GELIR_METIN.turBulunamadi;
  let tutar = 0;
  if (typeof form?.tutar === "string" && BELIRSIZ_DESEN.test(form.tutar)) hata.tutar = BELIRSIZ_HATASI;
  else {
    const c = tutarCoz(form?.tutar);
    if (c.bos || c.gecersiz) hata.tutar = GELIR_METIN.tutarGecersiz;
    // Triyaj bulgu 3: önce kuruşa (gider tarafının tek kuralı `kurus`), sonra sıfır denetimi; "0,001" sıfır tutarlı kayıt yazmasın.
    else if (!(kurus(c.deger) > 0)) hata.tutar = GELIR_METIN.tutarSifir;
    else tutar = kurus(c.deger) / 100;
  }
  const aciklama = String(form?.aciklama ?? "").trim();
  if (aciklama.length > GELIR_ACIKLAMA_MAX) hata.aciklama = GELIR_METIN.aciklamaUzun;
  if (Object.keys(hata).length) return { hata, kayit: null };
  const tur = turler.find(t => String(t.id) === String(turId));
  const kayit = { ...(form?.id != null ? { id: form.id } : {}), tarih, turId: tur.id, tutar, ...(aciklama ? { aciklama } : {}) };
  return { hata: null, kayit };
};

// R2/4: ad zorunlu, kırpılır, en çok 80 karakter, `trLower` ile tekil (kendisi hariç). Eşleme yalnız tanınan değerse yazılır.
export const gelirTurDogrula = (form, turler = [], haricId = null) => {
  const ad = String(form?.ad ?? "").trim();
  let hata = null;
  if (!ad) hata = GELIR_METIN.turAdYok;
  else if (ad.length > GELIR_TUR_AD_MAX) hata = GELIR_METIN.turAdUzun;
  else if ((turler || []).some(t => t && String(t.id) !== String(haricId) && trLower(String(t.ad || "").trim()) === trLower(ad))) hata = GELIR_METIN.turAdVar;
  if (hata) return { hata, kayit: null };
  const e = GELIR_ESLEMELERI.includes(form?.karZararSatiri) ? form.karZararSatiri : null;
  return { hata: null, kayit: { ...(form?.id != null ? { id: form.id } : {}), ad, ...(e ? { karZararSatiri: e } : {}) } };
};

// R3, Karar 40: kullanım sayımına çöpteki kayıtlar da girer (geri alınan kayıt türsüz kalmasın).
export const gelirTurKullanimi = (turId, kayitlar = []) => (kayitlar || []).filter(k => k && String(k.turId) === String(turId)).length;
export const gelirTurSilinebilirMi = (turId, kayitlar = []) => {
  const n = gelirTurKullanimi(turId, kayitlar);
  return n > 0 ? { ok: false, neden: turKullanimdaMetni(n) } : { ok: true, neden: null };
};

// Türün adı; tür listede yoksa `null` (R17: ekranda "türü silinmiş").
export const gelirTurAdi = (turId, turler = []) => (turler || []).find(t => t && String(t.id) === String(turId))?.ad ?? null;

// ── Dönem toplamı (C5: ekranlar toplama yazmaz) ──
// aralik: { baslangic, bitis } "YYYY-AA-GG"; iki uç dahil (R1/2), uçlardan biri boşsa o yönde sınır yok. Çöpteki kayıt girmez,
// türü silinmiş kayıt kendi satırında kalır (R17). Kayıt yoksa `null` (R7/2: koşullu alan). Açıklama taşınmaz (R16, Karar 37).
export const aralikta = (tarih, aralik = {}) => {
  const t = String(tarih || "");
  if (!gecerliGunMu(t)) return false;
  if (aralik?.baslangic && t < aralik.baslangic) return false;
  if (aralik?.bitis && t > aralik.bitis) return false;
  return true;
};
export const digerGelirOzeti = (kayitlar = [], turler = [], aralik = {}) => {
  const canli = (kayitlar || []).filter(k => k && !k.deletedAt && aralikta(k.tarih, aralik));
  if (!canli.length) return null;
  const turMap = new Map((turler || []).filter(Boolean).map(t => [String(t.id), t]));
  const satirlar = new Map();
  let toplamK = 0;
  for (const k of canli) {
    const c = tutarCoz(k.tutar);
    const tutarK = c.bos || c.gecersiz ? 0 : kurus(c.deger);
    const tur = turMap.get(String(k.turId));
    const anahtar = tur ? `t:${tur.id}` : "silinmis";
    if (!satirlar.has(anahtar)) {
      satirlar.set(anahtar, tur
        ? { turId: tur.id, ad: tur.ad, eslesme: gelirEslemesiOf(tur), tutarK: 0, adet: 0, silinmis: false }
        : { turId: null, ad: GELIR_METIN.turuSilinmis, eslesme: null, tutarK: 0, adet: 0, silinmis: true });
    }
    const s = satirlar.get(anahtar);
    s.tutarK += tutarK; s.adet += 1; toplamK += tutarK;
  }
  // Sıra: tür listesinin sırası, türü silinmiş satır en sonda.
  const sira = new Map((turler || []).filter(Boolean).map((t, i) => [`t:${t.id}`, i]));
  const turSatirlari = [...satirlar.entries()].sort((a, b) => (sira.get(a[0]) ?? Infinity) - (sira.get(b[0]) ?? Infinity)).map(([, v]) => v);
  return { adet: canli.length, toplamK, turler: turSatirlari };
};

// R9/2: dönem özetlerinin (ay ay) kâr zarar satırlarına yönlendirilmesi. Eşlemesi `sgkTesvik` olan tür SGK teşviki satırına,
// öteki bütün türler (eşlemesiz, türü silinmiş dahil) Diğer gelirler satırına. Eşlemesiz tür sayısı ayrı (AC-27).
export const gelirSatirToplamlari = (ozetler = []) => {
  let sgkK = 0, digerK = 0;
  const eslemesiz = new Set();
  for (const o of ozetler || []) for (const t of o?.turler || []) {
    if (t.eslesme === GELIR_ESLEME.SGK_TESVIK) sgkK += t.tutarK;
    else digerK += t.tutarK;
    if (!t.eslesme) eslemesiz.add(t.silinmis ? "silinmis" : String(t.turId));
  }
  return { sgkK, digerK, eslemesizSayisi: eslemesiz.size };
};

// Kuruştan ekran metni (iki ondalık, "₺").
const ikiHane = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const gelirKurusMetni = (k) => `${ikiHane.format((Number(k) || 0) / 100)} ₺`;
// Kayıt listesi (R6, C11, Karar 39): dönem içindeki canlı kayıtlar, tarih azalan; sayfalama yok. Arama çağıranda (0149 kuralı).
export const donemKayitlari = (kayitlar = [], aralik = {}) => (kayitlar || []).filter(k => k && !k.deletedAt && aralikta(k.tarih, aralik))
  .sort((a, b) => (a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : (Number(b.id) || 0) - (Number(a.id) || 0)));
