// Spec 0168 R16, R16/2 (AC-22, AC-37): temettü stopajı ödeme hatırlatıcısının BEŞİNCİ ve ayrı kaynağıdır (0092 ve 0167 emsali).
// Gider kalemi değildir; ödenmemiş (`odendi` değil) temettü stopajı hareketleri vadesine göre vadesi geçmiş ve yaklaşan
// olarak gelir. Giderler'in hatırlatma kapsamı süzgeci bu bölümü kapsamaz. Saf; saat okumaz.
import { gunFarki } from "./odemeHatirlatma";
import { TEMETTU_STOPAJ_TUR } from "./ortakCari";
import { kurus } from "./gider";

export const TEMETTU_KART_ETIKETI = "Temettü stopajı";
export const TEMETTU_SUZGEC_IBARESI = "Temettü stopajı Kasa › Ortak carileri'nden ödenir; Giderler'in hatırlatma süzgeci bu bölümü kapsamaz.";
export const temettuStopajHatirlatmalari = (hareketler = [], ortaklar = [], { esikGun = 7 } = {}, bugun) => {
  const gecmis = [], yaklasan = [];
  for (const m of hareketler || []) {
    if (!m || m.deletedAt || m.tur !== TEMETTU_STOPAJ_TUR || m.odendi || !m.vade) continue;
    const fark = gunFarki(bugun, m.vade);
    const s = { id: m.id, ortakAd: (ortaklar || []).find(o => String(o.id) === String(m.ortakCariId))?.ad || "", aciklama: m.aciklama || "", vade: m.vade, tutarK: kurus(m.tutar), gunFarki: fark };
    if (fark < 0) gecmis.push(s); else if (fark <= esikGun) yaklasan.push(s);
  }
  const sira = (a, b) => (a.vade < b.vade ? -1 : a.vade > b.vade ? 1 : 0);
  return { gecmis: gecmis.sort(sira), yaklasan: yaklasan.sort(sira), sayi: gecmis.length + yaklasan.length, esikGun };
};
