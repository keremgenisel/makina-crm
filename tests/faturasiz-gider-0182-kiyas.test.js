// Spec 0182 C4, AC-25: faturasız bayrağı olmayan veride bütün çıktılar spec öncesiyle birebir aynıdır: dönem raporu nesnesi,
// kayıt gövdeleri, tekrarlayan üretim, vergi kırılımı ve rozet, tedarikçi ekstresi, Aylık Gider ve Kasa Raporu (nesne ve HTML),
// KDV karşılaştırması. Altın `tests/fixtures/0182-once.json` spec ÖNCESİ koddan `YAZ_0182=1` ile üretildi. Kalem listesinin
// metni `tests/ui/faturasiz-gider-0182.test.jsx`'te (`0182-liste-once.json`).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { hesaplaGiderRaporu, kdvKarsilastir, tekrarlayanUret, kalemVergiKirilimi, kisitliRozetMetni, kalemKdv, odenecekTutar, davranisOf } from "../src/lib/gider";
import { tedarikciEkstresi } from "../src/lib/kasa";
import { giderKasaRaporu, buildGiderKasaRaporuHtml } from "../src/lib/giderRaporu";
import { girdi } from "./fixtures/0059-veri";
import * as F from "./fixtures/0182-veri";

const DOSYA = "tests/fixtures/0182-once.json";
const js = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Map ? [...v.entries()] : v instanceof Set ? [...v] : v)));
export const uret = () => {
  F.sifirla();
  const V = F.V;
  const rapor = hesaplaGiderRaporu({ giderler: V.ZENGIN, turler: F.turler, tedarikciler: V.tedarikciler, yururlukAy: "2026-01" }, { baslangic: "2026-09-01", bitis: "2026-09-30" }, { bugun: V.BUGUN });
  const govde = F.govdeler();
  const kalemler = [...V.GIDERLER, ...govde];
  const uretim = tekrarlayanUret(F.TANIMLAR, [], "2026-09", { turMap: F.turMap, giderAyarlari: { stopajOrani: 20 }, kdvRates: F.kdvRates, uid: F.uid });
  const gk = giderKasaRaporu(girdi(), "2026-09");
  return js({
    rapor, govde, uretim,
    kirilim: kalemler.map(k => kalemVergiKirilimi(k, davranisOf(k, F.turMap))),
    rozet: kalemler.map(k => kisitliRozetMetni(k, davranisOf(k, F.turMap))),
    kdv: kalemler.map(k => [kalemKdv(k, davranisOf(k, F.turMap)), odenecekTutar(k, davranisOf(k, F.turMap))]),
    ekstre: tedarikciEkstresi(11, V.secenek()),
    giderKasa: gk, giderKasaHtml: buildGiderKasaRaporuHtml(gk),
    kdvKars: kdvKarsilastir({ "2026-09": { TRY: 5000 } }, rapor.indirilecekKdv),
  });
};

describe("Spec 0182 kıyas", () => {
  it("AC-25: faturasız kalemi olmayan veride bütün çıktılar spec öncesiyle birebir", () => {
    const s = uret();
    if (process.env.YAZ_0182 === "1") { fs.writeFileSync(DOSYA, JSON.stringify(s) + "\n"); return; }
    const a = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    for (const k of Object.keys(a)) expect(s[k], k).toEqual(a[k]);
    expect(a.rapor.indirilecekKdv).toBeGreaterThan(0);
    expect(a.uretim.yeniKalemler.length).toBe(6);
    expect(a.giderKasaHtml.length).toBeGreaterThan(1000);
  });
});
