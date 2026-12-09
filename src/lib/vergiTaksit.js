// Spec 0178 (yaprak modül, yalnız gider'i alır; karVergi ve vergiHatirlatma bunu içe alır, döngü olmasın): vergi taksidi ödemesi gerçek kayıttır. Taksit Kâr ve Vergi'den ödenir; ödeme bir gider kalemi (vergi dönemi ve taksit
// bağıyla) ve ona bağlı bir ödeme hareketi üretir. Taksidin ödenmişliği saklanmaz, okuma anında bağlı kalemlerin ödemelerinden
// türer (spec 0024'ün dersi). Saf: React ve saat okumaz.
import { kurus } from "./gider";

// ── Tek okuyucu (C3, R13, R13/2, R14/2) ──
// Yalnız canlı kalemler ve canlı ödeme hareketleri sayılır (çöpteki kalemin hareketi de sayılmaz).
// Dönüş: Map(`${donemId}|${taksitId}` → { odenenK, tarihler, kalemIdleri }).
const anahtar = (donemId, taksitId) => `${donemId}|${taksitId}`;
export const taksitOdemeleri = (giderler = [], hareketler = []) => {
  const kalemler = new Map();
  for (const k of giderler || []) if (k && !k.deletedAt && k.vergiDonemId != null && k.vergiTaksitId) kalemler.set(String(k.id), k);
  const m = new Map();
  for (const h of hareketler || []) {
    if (!h || h.deletedAt || h.tur !== "odeme" || h.giderId == null) continue;
    const k = kalemler.get(String(h.giderId));
    if (!k) continue;
    const a = anahtar(k.vergiDonemId, k.vergiTaksitId);
    const x = m.get(a) || { odenenK: 0, tarihler: [], kalemIdleri: [] };
    x.odenenK += kurus(h.tutar);
    if (h.tarih) x.tarihler.push(h.tarih);
    if (!x.kalemIdleri.includes(k.id)) x.kalemIdleri.push(k.id);
    m.set(a, x);
  }
  for (const x of m.values()) x.tarihler.sort();
  return m;
};
export const TAKSIT_DURUMU = Object.freeze({ ODENMEDI: "odenmedi", KISMEN: "kismen", ODENDI: "odendi" });
// Bir taksidin durumu: ödenen tutar taksit tutarıyla sınırlı (Karar 37), kalan, tarihler.
export const taksitDurumu = (odeme, donemId, taksit) => {
  const x = odeme?.get?.(anahtar(donemId, taksit?.id)) || null;
  const tutarK = Number(taksit?.tutarK) || 0;
  const odenenK = Math.min(tutarK, Math.max(0, x?.odenenK || 0));
  const kalanK = Math.max(0, tutarK - odenenK);
  const durum = odenenK <= 0 ? TAKSIT_DURUMU.ODENMEDI : kalanK > 0 ? TAKSIT_DURUMU.KISMEN : TAKSIT_DURUMU.ODENDI;
  return { odenenK, kalanK, durum, tarihler: x?.tarihler || [], kalemIdleri: x?.kalemIdleri || [] };
};
// Karar 35: bağlı ödemesi olan dönem (canlı kalem) yeniden açılamaz.
export const donemOdemeliMi = (giderler = [], donemId) => (giderler || []).some(k => k && !k.deletedAt && k.vergiDonemId != null && String(k.vergiDonemId) === String(donemId));

