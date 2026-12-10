// Spec 0170 AC-17 (kıyas) ve AC-13–AC-16 (yalıtım): gelir kaydı yokken bütün çıktılar spec öncesiyle birebir; kayıt varken
// KDV, borç, hatırlatıcı, kasa bakiyesi, gider raporu ve Finans Özeti değişmez. Altın spec 0170'ten ÖNCEKİ kodla üretildi
// (YAZ_0170=1), tests/fixtures/0170-once.json; kurucular saat okuduğu için sistem saati sabittir.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { hesaplaGiderRaporu, borcOzeti, kdvKarsilastir } from "../src/lib/gider";
import { satisKdvAylar } from "../src/lib/giderKdv";
import { odemeHatirlatmalari } from "../src/lib/odemeHatirlatma";
import { giderKasaRaporu, buildGiderKasaRaporuHtml } from "../src/lib/giderRaporu";
import { hesapBakiyeleri } from "../src/lib/kasa";
import { finansOzetiHesapla, finansOzetiSatirlari } from "../src/components/settings/SettingsExport";
import { donemKaynaklari, donemHesabi } from "../src/lib/karVergi";
import { karVergiRaporuHtml } from "../src/lib/karVergiRaporu";
import { ayikla0170, ayikla0170Html } from "./fixtures/0170-ayikla";
import { ayikla0171 } from "./fixtures/0171-ayikla";
import { satisVeri, satisSecenek, giderVeri, raporGirdisi, kzVeri, GIDERLER, HAREKETLER, turler, tedarikciler, HESAPLAR, KDV, CUSTOMERS } from "./fixtures/0170-veri";
import { ayikla0181, ayikla0181Html } from "./fixtures/0181-ayikla"; // spec 0181 ile (C8): dönem hesabının taksit sayısı ve vade önerisi iki taraftan düşülür

const DOSYA = "tests/fixtures/0170-once.json";
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const js = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)));
const SAHIS = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const AYAR = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 100000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25, ihracat: 20, uretim: 24, asgari: 10 } }] };
const DONEM = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: {} };

export const uret = (gelir = false) => {
  const o = {};
  const sv = satisVeri(gelir);
  for (const ay of ["2026-03", "2026-09"]) {
    const r = hesaplaAylikRapor(sv, ay, satisSecenek);
    o[`aylik:${ay}`] = js(r);
    o[`aylikHtml:${ay}`] = buildAylikRaporHtml(r, { name: "Altuntaş Makina" });
  }
  o.kdvAylar = js(satisKdvAylar(sv, ["2026-03", "2026-09"], satisSecenek));
  const gr = hesaplaGiderRaporu(giderVeri, { baslangic: "2026-09-01", bitis: "2026-09-30" });
  o.kdvKarsilastir = js(kdvKarsilastir(o.kdvAylar.kdv, gr.indirilecekKdv));
  o.gider = js(gr);
  o.borc = js(borcOzeti(GIDERLER, { turler, tedarikciler, yururlukAy: "2026-01" }, "2027-01-10"));
  o.hatirlatma = js(odemeHatirlatmalari(GIDERLER, { turler, tedarikciler, yururlukAy: "2026-01", esikGun: 7 }, "2027-01-10"));
  const fo = finansOzetiHesapla({ customers: sv.customers, services: sv.services, partSales: sv.partSales, kdvRates: KDV });
  o.finansOzeti = js(fo);
  o.finansOzetiSatirlari = js(finansOzetiSatirlari(fo));
  o.bakiye = js(hesapBakiyeleri(HESAPLAR, HAREKETLER, { payments: [], customers: CUSTOMERS, services: sv.services, partSales: sv.partSales, kdvRates: KDV, bugun: "2027-01-10" }));
  const kr = giderKasaRaporu(raporGirdisi(gelir), "2026-09");
  o.kasaRaporu = js(kr);
  o.kasaRaporuHtml = buildGiderKasaRaporuHtml(kr);
  const kaynak = donemKaynaklari(DONEM, kzVeri(gelir));
  o.kaynak = js(kaynak);
  const h = donemHesabi(DONEM, { kaynak, turler: kzVeri().turler, factory: SAHIS, vergiAyarlari: AYAR, donemler: [DONEM], bugun: "2027-01-10" });
  o.hesap = js(h);
  o.raporHtml = karVergiRaporuHtml(DONEM, h, { factory: SAHIS, bugun: "2027-01-10" });
  return o;
};

describe("Spec 0170 kıyas", () => {
  if (process.env.YAZ_0170) {
    it("altın yazılır", () => { fs.writeFileSync(DOSYA, JSON.stringify(uret(false), null, 1)); });
    return;
  }
  const a = () => JSON.parse(fs.readFileSync(DOSYA, "utf-8"));
  it("AC-17: kayıt yokken bütün çıktılar spec öncesiyle birebir", () => {
    const s = uret(false), g = a();
    expect(Object.keys(s)).toEqual(Object.keys(g));
    // Kâr ve Vergi'nin iki gelir satırı (R9/2) bilinçli biçim farkıdır; sıfır tutarlıdır ve ayıklanır (Karar 34).
    for (const k of Object.keys(g)) expect(k === "hesap" ? ayikla0181(ayikla0170(s[k])) : k === "raporHtml" ? ayikla0181Html(ayikla0170Html(s[k])) : s[k], k).toEqual(k === "hesap" ? ayikla0181(g[k]) : k === "raporHtml" ? ayikla0181Html(g[k]) : g[k]);
    // Ayıklama yalnız iki satırın biçimidir: rakamlar ayıklamasız da aynı.
    for (const alan of ["gelirToplamK", "giderToplamK", "karK"]) expect(s.hesap.tablo[alan]).toBe(g.hesap.tablo[alan]);
    expect(s.hesap.matrah).toEqual(g.hesap.matrah);
    expect(s.hesap.vergi).toEqual(g.hesap.vergi);
  });
  it("AC-13 / AC-14 / AC-15 / AC-16 / AC-34: gelir kaydı varken KDV, KDV karşılaştırması, gider raporu, borç özeti, hatırlatıcı, Finans Özeti, kasa bakiyesi ve Gider ve Kasa Raporu birebir", () => {
    const s = uret(true), g = a();
    for (const k of ["kdvAylar", "kdvKarsilastir", "gider", "borc", "hatirlatma", "finansOzeti", "finansOzetiSatirlari", "bakiye", "kasaRaporu", "kasaRaporuHtml"]) expect(s[k], k).toEqual(g[k]);
    // Aylık rapor: bilinçli tek ekleme `digerGelir` alanı ve kutusu; ciroNet, KDV, alacak, tahsilat ve öteki her alan aynı (C4).
    for (const ay of ["2026-03", "2026-09"]) {
      const { digerGelir, ...r } = s[`aylik:${ay}`];
      expect(digerGelir, ay).toBeTruthy();
      expect(r, ay).toEqual(g[`aylik:${ay}`]);
      const kutusuz = s[`aylikHtml:${ay}`].replace(/\n    <div style="border:1px solid #e2e8f0;border-radius:8px;margin-bottom:12px;overflow:hidden;">\n      <div[^>]*>\n        <span[^>]*>DİĞER GELİRLER<\/span>[\s\S]*?<\/table><\/div>\n    <\/div>/, "");
      expect(s[`aylikHtml:${ay}`]).toContain("DİĞER GELİRLER");
      expect(kutusuz, ay).toBe(g[`aylikHtml:${ay}`]);
    }
    // Kâr ve Vergi: gider tarafı, kambiyo ve satış satırları aynı; gelir toplamı yalnız iki gelir satırı kadar artar (R9/2).
    const satir = (h, id) => h.tablo.satirlar.find(x => x.id === id);
    const sa = ayikla0171(s.hesap); // spec 0171 ile: "Satıştan iade" satırı otomatik (biçim farkı ayıklanır)
    for (const x of g.hesap.tablo.satirlar.filter(x => x.id !== "sgkTesvik")) expect(satir(sa, x.id), x.id).toEqual(x);
    expect(s.hesap.tablo.giderToplamK).toBe(g.hesap.tablo.giderToplamK);
    expect(s.hesap.tablo.gelirToplamK - g.hesap.tablo.gelirToplamK).toBe(satir(s.hesap, "sgkTesvik").tutarK + satir(s.hesap, "digerGelir").tutarK);
    expect(satir(s.hesap, "sgkTesvik").tutarK).toBeGreaterThan(0);
  });
});
