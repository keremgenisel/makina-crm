// Spec 0168 AC-27, AC-31, AC-59 (kıyas): ortak cari hareketi gider tarafını hiç etkilemez ve ortak kaydı olmayan veride kasa
// motorunun ve Aylık Gider ve Kasa Raporu'nun çıktısı spec öncesiyle birebir. Altın spec 0168'den ÖNCEKİ kodla üretildi
// (YAZ_0168=1), tests/fixtures/0168-once.json; sistem saati sabit.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import { hesaplaGiderRaporu, borcOzeti, odemeleriUygula } from "../src/lib/gider";
import { hesapBakiyeleri, hareketOzeti, hesapsizOdemeler, avansBorclari, tedarikciAvanslari } from "../src/lib/kasa";
import { giderKasaRaporu, buildGiderKasaRaporuHtml } from "../src/lib/giderRaporu";
import { partiGenelPaylari } from "../src/lib/makinaStandartMaliyet";
import { GIDERLER, HAREKETLER, HESAPLAR, turler, tedarikciler, turMap, raporGirdisi, CUSTOMERS } from "./fixtures/0167-veri";

const DOSYA = "tests/fixtures/0168-once.json";
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-03T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const js = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)));
const ARALIK = { baslangic: "2026-09-01", bitis: "2026-09-30" };
// Ortak cari hareketleri (spec sonrası veri): hesaplı ve hesapsız, iki yön, temettü ve stopajı.
export const ORTAK_HAREKETLERI = [
  { id: 990, tur: "ortakCari", tarih: "2026-09-05", tutar: 5000, yon: "cikan", ortakCariId: 71, hesapId: 51, aciklama: "Çekiş" },
  { id: 991, tur: "ortakCari", tarih: "2026-09-06", tutar: 2000, yon: "giren", ortakCariId: 71, hesapId: null },
  { id: 992, tur: "ortakCari", tarih: "2026-09-20", tutar: 8500, yon: "cikan", ortakCariId: 72, hesapId: 51, kaynak: "temettu:900", aciklama: "Temettü · 2026" },
  { id: 993, tur: "temettuStopaji", tarih: "2026-09-20", tutar: 1500, ortakCariId: 72, hesapId: null, odendi: false, vade: "2026-10-26", kaynak: "temettu:900" },
];
const uret = (hareketler) => {
  const o = {};
  o.giderRapor = js(hesaplaGiderRaporu({ giderler: GIDERLER, turler, tedarikciler, yururlukAy: "2026-01" }, { baslangic: "2026-01-01", bitis: "2026-12-31" }));
  o.borc = js(borcOzeti(odemeleriUygula(GIDERLER, hareketler, turMap), { turler, tedarikciler, yururlukAy: "2026-01" }, "2026-12-03"));
  o.zengin = js(odemeleriUygula(GIDERLER, hareketler, turMap));
  o.parti = js(partiGenelPaylari({ giderler: GIDERLER, giderTurleri: turler, stock: [], customers: CUSTOMERS, uretimPartileri: [], yururlukAy: "2026-01" }, "2026-12-03"));
  o.avans = js({ c: avansBorclari(hareketler, GIDERLER), t: tedarikciAvanslari(hareketler, GIDERLER) });
  o.avansKirilimi = js(hareketOzeti(hareketler, ARALIK).avansKirilimi ?? null);
  return o;
};
const uretKasa = () => {
  const o = {};
  const b = hesapBakiyeleri(HESAPLAR, HAREKETLER, {}, { aralik: ARALIK });
  o.bakiye = js(b);
  o.ozet = js(hareketOzeti(HAREKETLER, ARALIK, b, { liste: true }));
  o.hesapsiz = js(hesapsizOdemeler(HAREKETLER, ARALIK, [], HESAPLAR));
  const r = giderKasaRaporu(raporGirdisi(), "2026-09");
  o.rapor = js(r);
  o.raporHtml = buildGiderKasaRaporuHtml(r);
  return o;
};

describe("Spec 0168 kıyas", () => {
  if (process.env.YAZ_0168) {
    it("altın yazılır", () => { fs.writeFileSync(DOSYA, JSON.stringify({ gider: uret(HAREKETLER), kasa: uretKasa() }, null, 1)); });
    return;
  }
  const a = () => JSON.parse(fs.readFileSync(DOSYA, "utf-8"));
  it("AC-31 / AC-59: ortak kaydı olmayan veride kasa motoru ve Aylık Gider ve Kasa Raporu spec öncesiyle birebir", () => {
    const s = uretKasa(), g = a().kasa;
    for (const k of Object.keys(g)) expect(s[k], k).toEqual(g[k]);
  });
  it("AC-27 / AC-33 / C5: ortak hareketi olan veride gider raporu, borç özeti, kalem zenginleştirme, parti payı ve avans okuyucuları aynı", () => {
    const s = uret([...HAREKETLER, ...ORTAK_HAREKETLERI]), g = a().gider;
    for (const k of Object.keys(g)) expect(s[k], k).toEqual(g[k]);
  });
});
