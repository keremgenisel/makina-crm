// Spec 0167 AC-50: bu spec'ten önceki çıktılar (aylık faaliyet raporu motoru ve HTML'i, gider raporu motoru seçeneksiz ve aylık
// paylı, Aylık Gider ve Kasa Raporu ve HTML'i, tedarikçi avansı okuyucusu ve ekstresi) birebir aynıdır. Altın spec 0167'den
// ÖNCEKİ kodla üretildi (YAZ_0167=1), tests/fixtures/0167-once.json; dört kurucu saat okuduğu için sistem saati sabittir.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { hesaplaGiderRaporu } from "../src/lib/gider";
import { giderKasaRaporu, buildGiderKasaRaporuHtml } from "../src/lib/giderRaporu";
import { tedarikciAvanslari, tedarikciEkstresi } from "../src/lib/kasa";
import { satisVeri, satisSecenek, giderVeri, raporGirdisi, GIDERLER, HAREKETLER, turler } from "./fixtures/0167-veri";

const DOSYA = "tests/fixtures/0167-once.json";
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-03T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const js = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)));

const uret = () => {
  const o = {};
  for (const ay of ["2026-03", "2026-09"]) {
    const r = hesaplaAylikRapor(satisVeri, ay, satisSecenek);
    o[`aylik:${ay}`] = js(r);
    o[`aylikHtml:${ay}`] = buildAylikRaporHtml(r, { name: "Altuntaş Makina" });
  }
  o.gider = js(hesaplaGiderRaporu(giderVeri, { baslangic: "2026-01-01", bitis: "2026-12-31" }));
  o.giderPayli = js(hesaplaGiderRaporu(giderVeri, { baslangic: "2026-09-01", bitis: "2026-09-30" }, { bugun: "2026-12-03", aylikPay: true }));
  const r = giderKasaRaporu(raporGirdisi(), "2026-09");
  o.kasaRaporu = js(r);
  o.kasaRaporuHtml = buildGiderKasaRaporuHtml(r);
  o.avanslar = js(tedarikciAvanslari(HAREKETLER, GIDERLER));
  for (const t of [11, 13]) o[`ekstre:${t}`] = js(tedarikciEkstresi(t, { giderler: GIDERLER, hareketler: HAREKETLER, turler, yururlukAy: "2026-01", bugun: "2026-12-03" }));
  return o;
};

describe("Spec 0167 AC-50: spec öncesi çıktılar", () => {
  if (process.env.YAZ_0167) {
    it("altın yazılır", () => { fs.writeFileSync(DOSYA, JSON.stringify(uret(), null, 1)); });
    return;
  }
  it("AC-50: aylık rapor, gider raporu, gider ve kasa raporu, tedarikçi avansı ve ekstresi birebir aynı", () => {
    const a = JSON.parse(fs.readFileSync(DOSYA, "utf-8"));
    const s = uret();
    expect(Object.keys(s)).toEqual(Object.keys(a));
    for (const k of Object.keys(a)) expect(s[k], k).toEqual(a[k]);
  });
});
