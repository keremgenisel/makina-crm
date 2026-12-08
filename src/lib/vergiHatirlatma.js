// Spec 0167 R29, R29/2: vergi taksitleri ödeme hatırlatıcısının DÖRDÜNCÜ ve ayrı kaynağıdır (spec 0092 emsali). Gider kalemi
// motoruna girmez (borç özeti, açık kalemler, ekstreler etkilenmez). Yalnız kapanmış dönemlerin donmuş taksitleri okunur
// (plan turu Karar 45: vergi dönem kapanınca kesinleşir; açık dönemin taksit tutarı canlı veriyle değişir). Ödenmiş taksit
// (dönem kaydındaki işaret) ve vadesiz taksit düşer. Saf; saat okumaz.
import { gunFarki } from "./odemeHatirlatma";
import { kapanisOf, donemAdi } from "./karVergi";

export const vergiTaksitHatirlatmalari = (donemler = [], { esikGun = 7 } = {}, bugun) => {
  const gecmis = [], yaklasan = [];
  for (const d of donemler || []) {
    if (!d || d.deletedAt) continue;
    const k = kapanisOf(d);
    if (!k) continue;
    const n = (k.taksitler || []).length;
    for (const t of k.taksitler || []) {
      if (!t.vade || d.taksitOdemeleri?.[t.id]) continue;
      const fark = gunFarki(bugun, t.vade);
      const satir = { donemId: d.id, donemAd: donemAdi(d), taksitId: t.id, sira: t.sira, adet: n, vade: t.vade, tutarK: t.tutarK, gunFarki: fark };
      if (fark < 0) gecmis.push(satir);
      else if (fark <= esikGun) yaklasan.push(satir);
    }
  }
  const sira = (a, b) => (a.vade < b.vade ? -1 : a.vade > b.vade ? 1 : 0);
  return { gecmis: gecmis.sort(sira), yaklasan: yaklasan.sort(sira), sayi: gecmis.length + yaklasan.length, esikGun };
};
export const VERGI_KART_ETIKETI = "Vergi taksiti";
