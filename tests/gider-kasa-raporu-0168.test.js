// Spec 0168 R24/2, Karar 36 (AC-26, AC-44, AC-57): Aylık Gider ve Kasa Raporu ortak cari hareketlerini tek toplu satırda ve
// ADSIZ basar; ödenmiş temettü stopajı ayrı adsız satırdır; ayda ortak hareketi yokken satırlar yoktur.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { giderKasaRaporu, buildGiderKasaRaporuHtml, ORTAK_RAPOR_SATIRI, TEMETTU_RAPOR_SATIRI } from "../src/lib/giderRaporu";
import { raporGirdisi, HAREKETLER } from "./fixtures/0167-veri";

beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-03T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const AD = "Zebercet Ortakoğlu";
const ORTAK = [
  { id: 990, tur: "ortakCari", tarih: "2026-09-05", tutar: 5000, yon: "cikan", ortakCariId: 71, hesapId: 51, aciklama: `${AD} çekişi` },
  { id: 991, tur: "ortakCari", tarih: "2026-09-06", tutar: 2000, yon: "giren", ortakCariId: 71, hesapId: null },
  { id: 992, tur: "ortakCari", tarih: "2026-09-20", tutar: 8500, yon: "cikan", ortakCariId: 72, hesapId: 51, kaynak: "temettu:900", aciklama: "Temettü · 2025" },
  { id: 993, tur: "temettuStopaji", tarih: "2026-09-25", tutar: 1500, ortakCariId: 72, hesapId: 51, odendi: true, vade: "2026-09-26", kaynak: "temettu:900" },
  { id: 994, tur: "temettuStopaji", tarih: "2026-09-20", tutar: 900, ortakCariId: 71, hesapId: null, odendi: false, vade: "2026-10-26", kaynak: "temettu:901" },
];
const uret = (h) => { const g = { ...raporGirdisi(), hareketler: h, ortaklar: [{ id: 71, ad: AD }, { id: 72, ad: "Kemal Ortak" }] }; const r = giderKasaRaporu(g, "2026-09"); return { r, html: buildGiderKasaRaporuHtml(r) }; };
const satir = (html, ad) => { const i = html.indexOf(ad); return i < 0 ? null : html.slice(i, html.indexOf("</tr>", i)); };

describe("Spec 0168: Aylık Gider ve Kasa Raporu", () => {
  it("AC-44: ortak cari hareketi tek toplu satırda, giren ve çıkan toplamıyla; ödenmiş stopaj ayrı satır", () => {
    const { html } = uret([...HAREKETLER, ...ORTAK]);
    const s = satir(html, ORTAK_RAPOR_SATIRI);
    expect(s).toMatch(/>3</);
    expect(s).toContain("₺2.000 giren · ₺13.500 çıkan");
    const t = satir(html, TEMETTU_RAPOR_SATIRI);
    expect(t).toMatch(/>1</); expect(t).toContain("₺1.500"); // ödenmemiş 900 girmez
  });
  it("AC-57 / AC-28 / C7: ortağın adı, açıklaması ve kişi kırılımı çıktıda yok", () => {
    const { html } = uret([...HAREKETLER, ...ORTAK]);
    for (const y of [AD, "Kemal Ortak", "çekişi"]) expect(html, y).not.toContain(y);
  });
  it("AC-31 / R24/2: ayda ortak hareketi yokken iki satır yok", () => {
    const { html } = uret(HAREKETLER);
    expect(html).not.toContain(ORTAK_RAPOR_SATIRI);
    expect(html).not.toContain(TEMETTU_RAPOR_SATIRI);
  });
  it("AC-27 / R12: ortak hareketi gider bölümünü değiştirmez (gider özeti aynı)", () => {
    expect(uret([...HAREKETLER, ...ORTAK]).r.gider).toEqual(uret(HAREKETLER).r.gider);
  });
});
