// Spec 0166 AC-24, AC-36, Karar 40: kimlik geçmişi girilmemiş veride bütün çıktılar spec öncesi kodla birebir aynıdır. "Önce"
// çıktıları spec 0166'dan ÖNCEKİ kodla üretildi (YAZ_0166=1), tests/fixtures/0166-once.json; dört kurucu saat okuduğu için sistem
// saati sabittir. Firma üç biçimde: bütün unvanlar dolu, yalnız ad ve hiç firma yok (yedekler).
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import { buildPrintHtml, buildFaturaHtml, buildServiceFormHtml, buildMachineReportHtml, buildKargoEtiketiHtml, yedekParcaEtiketVerisi,
  kalipEtiketVerisi, tamirEtiketVerisi, buildAylikRaporHtml } from "../src/lib/printTemplates";
import { buildPrintHtml as uretimFormHtml } from "../src/components/stock/uretimFormPrint";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { giderKasaRaporu, buildGiderKasaRaporuHtml } from "../src/lib/giderRaporu";
import { siparisRaporuHtml } from "../src/lib/siparisRaporu";
import * as S from "../src/lib/siparisIhtiyaci";
import { fiyatListesiHtml } from "../src/lib/fiyatListesiRaporu";
import { fiyatBaglamiKur } from "../src/lib/parcaFiyati";
import { faaliyetVeri, faaliyetSecenek, girdi } from "./fixtures/0059-veri";
import { veri as siparisVeri } from "./fixtures/0158-dolu.js";
import { FIRMALAR, CUSTOMERS, KDV, teklif, proformaEN, fatura, servis, PART_SALES, YEDEK_SATIS, PARTS, URETIM_FORMU, SAAT } from "./fixtures/0166-veri";

const DOSYA = "tests/fixtures/0166-once.json";
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(SAAT) }); });
afterAll(() => vi.useRealTimers());

export const ciktilar = (factory) => {
  const o = {};
  o.teklif = buildPrintHtml(teklif("2026-05-04"), factory);
  o.proformaEN = buildPrintHtml(proformaEN("2026-05-04"), factory);
  o.faturaTR = buildFaturaHtml(fatura("2026-05-04"), factory, 1000, "");
  o.faturaEN = buildFaturaHtml(fatura("2026-05-04", { dil: "EN" }), factory, 1000, "");
  o.servis = buildServiceFormHtml(servis("2026-05-04"), CUSTOMERS, KDV, { factory });
  o.makina = buildMachineReportHtml(CUSTOMERS[0], [servis("2026-05-04")], PART_SALES, {}, "", PARTS, factory, [], [], []);
  for (const [ad, v] of [["kargo", yedekParcaEtiketVerisi(YEDEK_SATIS, { parts: PARTS, customers: CUSTOMERS, factory })],
    ["kalip", kalipEtiketVerisi([PART_SALES[0]], { customers: CUSTOMERS, factory })],
    ["tamir", tamirEtiketVerisi({ ...servis("2026-05-04"), atolyeKaliplari: [{ id: 1, ad: "K" }] }, { customers: CUSTOMERS, factory })]]) {
    o[`etiket:${ad}`] = buildKargoEtiketiHtml(v.gonderen, v.alici, v.icerik, v.opts);
  }
  const r = hesaplaAylikRapor(faaliyetVeri, "2026-06", faaliyetSecenek);
  o.aylik = buildAylikRaporHtml(r, factory);
  o.gider = buildGiderKasaRaporuHtml(giderKasaRaporu(girdi({ factory }), "2026-09"));
  o.siparis = siparisRaporuHtml(S.siparisIhtiyaci(siparisVeri(), { tedarikciOdakli: true }), { bugun: "2026-11-23", factory, partiAd: "Güz" });
  o.fiyat = fiyatListesiHtml(PARTS, fiyatBaglamiKur({ parts: PARTS }), { bugun: "2026-11-23", factory });
  o.uretim = uretimFormHtml(URETIM_FORMU);
  return o;
};

describe("Spec 0166: kimliksiz veride çıktılar spec öncesiyle aynı", () => {
  const sonuc = () => Object.fromEntries(Object.entries(FIRMALAR).map(([k, f]) => [k, ciktilar(f)]));
  if (process.env.YAZ_0166) {
    it("altın yazılır", () => { fs.writeFileSync(DOSYA, JSON.stringify(sonuc(), null, 1)); });
    return;
  }
  const once = JSON.parse(fs.readFileSync(DOSYA, "utf-8"));
  it("AC-24: on üç çıktı, üç firma biçimi, kimlik geçmişi yokken birebir aynı", () => {
    const s = sonuc();
    for (const k of Object.keys(once)) for (const c of Object.keys(once[k])) expect(s[k][c], `${k} · ${c}`).toBe(once[k][c]);
  });
  it("AC-24: kimlik geçmişi boş dizi olan firmada da aynı (boş liste yokluk gibi okunur)", () => {
    const s = ciktilar({ ...FIRMALAR.tam, kimlikGecmisi: [] });
    for (const c of Object.keys(once.tam)) expect(s[c], c).toBe(once.tam[c]);
  });
  it("AC-36: üretim formu çıktısı aynı ve firma adı basılmaz", () => {
    expect(once.tam.uretim).not.toContain("Altuntaş");
    expect(ciktilar({ ...FIRMALAR.tam, kimlikGecmisi: [{ from: "2020-01-01", unvan: "YENI UNVAN", tur: "ltd" }] }).uretim).toBe(once.tam.uretim);
  });
});
