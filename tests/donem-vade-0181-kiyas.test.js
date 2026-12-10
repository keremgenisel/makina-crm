// Spec 0181 AC-29, AC-46 (C8): kıyas. Altın (`0181-once.json`) spec ÖNCESİ koddan `YAZ_0181=1` ile üretildi.
// Aynı aralık girildiğinde vergi tutarları ve mahsup rakamları birebir aynıdır; taksit sayısı ve vadeleri bilinçli değişti ve
// `0181-ayikla.js` ile iki taraftan düşülür (taksit nesnesi toplam tutar, elle işareti ve hata metnine indirgenir).
// Seçeneksiz `taksitDagit` çağrısı (AC-46) ayıklamasız birebir.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { donemHesabi, taksitDagit } from "../src/lib/karVergi";
import * as F from "./fixtures/0175-veri";
import { ayikla0181 } from "./fixtures/0181-ayikla";

const A = "tests/fixtures/0181-once.json";
const j = (x) => JSON.parse(JSON.stringify(x));
const k = (d) => ({ ...d, girdiler: F.KURUM_GIRDI });
const uret = () => {
  const l = [F.YILLIK, F.G1, F.G2, F.G3];
  const lk = l.map(k);
  // Elle tutarlı yıllık şahıs planı (R10a/2): tek taksite ödenecek vergi yazılmış.
  const yOdenecek = donemHesabi(F.YILLIK, F.ctx(F.YILLIK, { donemler: l })).odenecekK;
  const elle = { ...F.YILLIK, girdiler: { taksit: { tutarlar: [(yOdenecek / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 })] } } };
  return j({
    gecici: {
      sahisKumulatif: donemHesabi(F.G2, F.ctx(F.G2, { donemler: l })),
      sahisCeyreklik: donemHesabi(F.G3, F.ctx(F.G3, { donemler: l })),
      kurumKumulatif: donemHesabi(k(F.G2), F.ctx(k(F.G2), { donemler: lk, factory: F.LTD })),
      kurumCeyreklik: donemHesabi(k(F.G3), F.ctx(k(F.G3), { donemler: lk, factory: F.LTD })),
    },
    yillik: {
      sahis: donemHesabi(F.YILLIK, F.ctx(F.YILLIK, { donemler: l })),
      kurum: donemHesabi(F.YILLIK_KURUM, F.ctx(F.YILLIK_KURUM, { donemler: lk, factory: F.LTD })),
      sahisElle: donemHesabi(elle, F.ctx(elle, { donemler: l })),
    },
    secenksiz: {
      bos: taksitDagit(1234567),
      iki: taksitDagit(1234567, { sayi: "2", vadeler: ["2026-05-17"] }),
      elle: taksitDagit(1000, { sayi: "2", tutarlar: ["4,00"] }),
      hata: taksitDagit(1000, { sayi: "0" }),
    },
  });
};

describe("Spec 0181 kıyas", () => {
  it("AC-29: aynı aralıkta vergi tutarları ve mahsup rakamları spec öncesiyle birebir; taksit sayısı ve vadeleri ayıklanır", () => {
    const s = uret();
    if (process.env.YAZ_0181) fs.writeFileSync(A, JSON.stringify(s, null, 1));
    const a = JSON.parse(fs.readFileSync(A, "utf-8"));
    for (const grup of ["gecici", "yillik"]) for (const ad of Object.keys(a[grup])) expect(ayikla0181(s[grup][ad]), `${grup}.${ad}`).toEqual(ayikla0181(a[grup][ad]));
    // Bilinçli değişen tek kısım taksit planıdır; vergi ve mahsup ayıklamasız aynıdır.
    for (const grup of ["gecici", "yillik"]) for (const ad of Object.keys(a[grup])) {
      expect(s[grup][ad].vergi, `${grup}.${ad}`).toEqual(a[grup][ad].vergi);
      expect(s[grup][ad].mahsup, `${grup}.${ad}`).toEqual(a[grup][ad].mahsup);
      expect(s[grup][ad].odenecekK, `${grup}.${ad}`).toEqual(a[grup][ad].odenecekK);
    }
  });
  it("AC-46: seçeneksiz taksitDagit çağrısı spec öncesi çıktıyı birebir verir (ayıklamasız)", () => {
    expect(uret().secenksiz).toEqual(JSON.parse(fs.readFileSync(A, "utf-8")).secenksiz);
  });
  it("AC-38: elle tutarlı yıllık şahıs planı ayıklamasız aynı kalır (sayı önerisi uygulanmaz, sıfır tutarlı taksit doğmaz)", () => {
    const s = uret(), a = JSON.parse(fs.readFileSync(A, "utf-8"));
    expect(s.yillik.sahisElle.taksit.taksitler.map(t => t.tutarK)).toEqual(a.yillik.sahisElle.taksit.taksitler.map(t => t.tutarK));
    expect(s.yillik.sahisElle.taksit.taksitler).toHaveLength(1);
  });
});
