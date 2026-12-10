// Spec 0175 C7 (AC-6, AC-7, AC-40, AC-48; Karar 33): kıyas. Altınlar spec ÖNCESİ koddan `YAZ_0175=1` ile üretildi.
// (1) Geçici dönemsiz veri (`0175-once.json`): ayıklamasız birebir; tek istisna R12/2'nin yeniden adlandırdığı `mahsup.otomatik`
//     (Karar 33: `oneriVar` adıyla aynı değer).
// (2) Geçici dönemli veri (`0175-gecici-once.json`): yeni davranışın alanları ayıklanır (şahısta vergi, kurumda mahsup ve onu izleyen
//     ödenecek tutar ve taksit), geri kalan alanlar birebir.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { donemHesabi, vergiHesapla } from "../src/lib/karVergi";
import { VERGI_REJIMI } from "../src/lib/firmaKimligi";
import { kurus } from "../src/lib/gider";
import * as F from "./fixtures/0175-veri";
import { ayikla0181 } from "./fixtures/0181-ayikla"; // spec 0181 ile (C8): taksit sayısı ve vade önerisi iki taraftan düşülür

const A1 = "tests/fixtures/0175-once.json", A2 = "tests/fixtures/0175-gecici-once.json";
// spec 0177 ile (Karar 39): veriye geçici oran (15, bugünkü ilk dilim oranı) girdi; seçilen tablonun yeni anahtarı ayıklanır.
const j = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === "geciciOran" ? undefined : v)));
const adEsle = (h) => { const x = j(h); if (x?.mahsup && "oneriVar" in x.mahsup) { x.mahsup.otomatik = x.mahsup.oneriVar; delete x.mahsup.oneriVar; } return x; };
const tablo = F.AYAR.tablolar[0];
const gecicisiz = () => ({
  yillikSahis: adEsle(donemHesabi(F.YILLIK, F.ctx(F.YILLIK))),
  yillikKurum: adEsle(donemHesabi(F.YILLIK_KURUM, F.ctx(F.YILLIK_KURUM, { factory: F.LTD }))),
  vergiSahis: j(vergiHesapla({ matrahK: kurus(350000), rejim: VERGI_REJIMI.SAHIS, tablo })),
  vergiKurum: j(vergiHesapla({ matrahK: kurus(100000), rejim: VERGI_REJIMI.KURUM, tablo, girdiler: F.KURUM_GIRDI })),
});
const gecili = () => {
  const l = [F.YILLIK, F.G1, F.G2, F.G3];
  const k = (d) => ({ ...d, girdiler: F.KURUM_GIRDI });
  const lk = l.map(k);
  return {
    sahisG2: adEsle(donemHesabi(F.G2, F.ctx(F.G2, { donemler: l }))), sahisG3: adEsle(donemHesabi(F.G3, F.ctx(F.G3, { donemler: l }))),
    kurumG2: adEsle(donemHesabi(k(F.G2), F.ctx(k(F.G2), { donemler: lk, factory: F.LTD }))), kurumG3: adEsle(donemHesabi(k(F.G3), F.ctx(k(F.G3), { donemler: lk, factory: F.LTD }))),
    yillikSahis: adEsle(donemHesabi(F.YILLIK, F.ctx(F.YILLIK, { donemler: l }))),
  };
};
// (2)'nin ayıklaması: şahıs geçicide vergi tek orana döndü (vergi, mahsup, ödenecek, taksit); kurum geçicide vergi aynı, mahsup yeni dal.
const ayikla = (ad, h) => { const x = j(h); if (ad.startsWith("sahisG")) { delete x.vergi; } if (ad.startsWith("sahisG") || ad.startsWith("kurumG")) { delete x.mahsup; delete x.odenecekK; delete x.taksit; } return x; };

describe("Spec 0175 kıyas", () => {
  it("AC-6 / AC-7 / AC-40 / AC-48: geçici dönemsiz veride yıllık şahıs, yıllık kurum ve parametresiz vergi hesabı spec öncesiyle birebir (Karar 33)", () => {
    const s = gecicisiz();
    if (process.env.YAZ_0175) fs.writeFileSync(A1, JSON.stringify(s, null, 1));
    expect(ayikla0181(s)).toEqual(ayikla0181(JSON.parse(fs.readFileSync(A1, "utf-8"))));
    expect(s.vergiSahis.detay.length).toBeGreaterThan(1); // AC-40: yıllıkta dilim dilim (sırasız tabloda bugünkü yürüme sırası)
    expect(s.vergiKurum.asgariK).not.toBeNull(); // AC-48: asgari karşılaştırma yapılıyor
  });
  it("C7 (2): geçici dönemli veride yeni alanlar ayıklanınca eski alanlar birebir; yıllık şahıs ayıklamasız", () => {
    const s = gecili();
    if (process.env.YAZ_0175) fs.writeFileSync(A2, JSON.stringify(s, null, 1));
    const a = JSON.parse(fs.readFileSync(A2, "utf-8"));
    for (const ad of Object.keys(a)) expect(ayikla0181(ayikla(ad, s[ad])), ad).toEqual(ayikla0181(ayikla(ad, a[ad])));
    expect(ayikla0181(s.yillikSahis)).toEqual(ayikla0181(a.yillikSahis));
    expect(s.kurumG2.vergi).toEqual(a.kurumG2.vergi); // AC-7: kurumda geçici dönemin vergi hesabı aynı
  });
});
