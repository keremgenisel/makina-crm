// Spec 0166: çıktılar kendi tarihlerindeki unvanı basar (R3, R4, R15, R16, C11). Kimlik listesi: 2020 şahıs + 01.01.2027 Ltd, ya da
// yalnız Ltd satırı (dal 2). Etiket, sipariş ve fiyat listesi anlık çıktıdır; sistem saati sabitlenir.
import { describe, it, expect, afterEach, vi } from "vitest";
import { buildPrintHtml, buildFaturaHtml, buildServiceFormHtml, buildMachineReportHtml, buildKargoEtiketiHtml, yedekParcaEtiketVerisi,
  kalipEtiketVerisi, tamirEtiketVerisi, buildAylikRaporHtml } from "../src/lib/printTemplates";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { giderKasaRaporu, buildGiderKasaRaporuHtml } from "../src/lib/giderRaporu";
import { siparisRaporuHtml } from "../src/lib/siparisRaporu";
import * as S from "../src/lib/siparisIhtiyaci";
import { fiyatListesiHtml } from "../src/lib/fiyatListesiRaporu";
import { fiyatBaglamiKur } from "../src/lib/parcaFiyati";
import { faaliyetVeri, faaliyetSecenek, girdi } from "./fixtures/0059-veri";
import { veri as siparisVeri } from "./fixtures/0158-dolu.js";
import { FIRMA_TAM, FIRMA_AD, SAHIS, LTD, kimlikli, CUSTOMERS, KDV, teklif, proformaEN, fatura, servis, PART_SALES, YEDEK_SATIS, PARTS } from "./fixtures/0166-veri";

afterEach(() => vi.useRealTimers());
const saat = (t) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(`${t}T10:00:00`)); };
const F2 = kimlikli(FIRMA_TAM, [SAHIS, LTD]);
const F_LTD = kimlikli(FIRMA_TAM, [LTD]);
const LTD_IZ = "Ltd. Şti.";

describe("Spec 0166: belge tarihli çıktılar", () => {
  it("AC-9: 2026 tarihli teklif, 01.01.2027 Ltd satırı varken 2026 unvanıyla basılır", () => {
    for (const f of [F2, F_LTD]) {
      const h = buildPrintHtml(teklif("2026-05-04"), f);
      expect(h).not.toContain(LTD_IZ);
      expect(h).toContain("Altuntaş Makina Sanayi");
    }
  });
  it("AC-10: 2026 ve 2027 teklifleri birlikte basılınca her biri kendi tarihinin unvanını taşır (proforma da)", () => {
    expect(buildPrintHtml(teklif("2027-02-01"), F2)).toContain(LTD.unvan);
    expect(buildPrintHtml(teklif("2026-12-31"), F2)).not.toContain(LTD_IZ);
    expect(buildPrintHtml(proformaEN("2027-02-01"), F2)).toContain(LTD.unvan);
    expect(buildPrintHtml(proformaEN("2026-02-01"), F2)).not.toContain(LTD_IZ);
  });
  it("AC-11 / AC-39: yurt dışı faturası kendi tarihindeki kimliği kullanır, fatura unvanı önceliği korunur", () => {
    expect(buildFaturaHtml(fatura("2027-02-01"), F2, 1000, "")).toContain(FIRMA_TAM.faturaFirmaAdi);
    const adOnly = kimlikli(FIRMA_AD, [LTD]);
    expect(buildFaturaHtml(fatura("2027-02-01"), adOnly, 1000, "")).toContain(LTD.unvan);
    expect(buildFaturaHtml(fatura("2026-02-01"), adOnly, 1000, "")).not.toContain(LTD_IZ);
  });
  it("AC-12: servis formu servisin tarihindeki unvanı basar", () => {
    expect(buildServiceFormHtml(servis("2027-03-01"), CUSTOMERS, KDV, { factory: F2 })).toContain(LTD.unvan);
    expect(buildServiceFormHtml(servis("2026-03-01"), CUSTOMERS, KDV, { factory: F2 })).not.toContain(LTD_IZ);
  });
  it("AC-13: makina geçmişi raporu makinanın satış tarihindeki unvanı basar", () => {
    expect(buildMachineReportHtml(CUSTOMERS[1], [], [], {}, "", PARTS, F2)).toContain(LTD.unvan);
    expect(buildMachineReportHtml(CUSTOMERS[0], [servis("2027-05-01")], [], {}, "", PARTS, F2)).not.toContain(LTD_IZ);
  });
  it("AC-17 / R4: tarihi bulunamayan çıktı yine basılır ve bugünün unvanını taşır", () => {
    saat("2027-02-01");
    expect(buildPrintHtml(teklif(""), F_LTD)).toContain(LTD.unvan);
    expect(buildServiceFormHtml(servis("2026-02-30"), CUSTOMERS, KDV, { factory: F_LTD })).toContain(LTD.unvan);
    saat("2026-12-03");
    expect(buildPrintHtml(teklif(undefined), F_LTD)).not.toContain(LTD_IZ);
  });
  it("Karar 32: kimlik satırının unvanı kaçışlanarak basılır", () => {
    const f = kimlikli(FIRMA_TAM, [{ from: "2020-01-01", unvan: "A <b>&</b> Ltd", tur: "ltd" }]);
    for (const h of [buildPrintHtml(teklif("2026-05-04"), f), buildServiceFormHtml(servis("2026-05-04"), CUSTOMERS, KDV, { factory: f }),
      buildFaturaHtml(fatura("2026-05-04"), { ...f, faturaFirmaAdi: "" }, 1000, "")]) {
      expect(h).toContain("A &lt;b&gt;&amp;&lt;/b&gt; Ltd");
      expect(h).not.toContain("A <b>");
    }
  });
});

describe("Spec 0166 triyaj (bulgu 1): firma bloğu her belgede kaçışlanır", () => {
  it("Karar 32: sipariş belgesi ve fiyat listesi unvanı, adresi ve telefonu kaçışlı basar", () => {
    const f = kimlikli({ ...FIRMA_TAM, adres: "Cad. <b>5</b>", phone: "0332 & 1" }, [{ from: "2020-01-01", unvan: "A&B <i>Ltd</i>", tur: "ltd" }]);
    const sip = siparisRaporuHtml(S.siparisIhtiyaci(siparisVeri(), { tedarikciOdakli: true }), { bugun: "2026-11-23", factory: f, partiAd: "Güz" });
    const fiy = fiyatListesiHtml(PARTS, fiyatBaglamiKur({ parts: PARTS }), { bugun: "2026-11-23", factory: f });
    for (const h of [sip, fiy]) {
      expect(h).toContain("A&amp;B &lt;i&gt;Ltd&lt;/i&gt;");
      expect(h).not.toContain("<i>Ltd</i>");
      expect(h).toContain("Cad. &lt;b&gt;5&lt;/b&gt;");
      expect(h).toContain("0332 &amp; 1");
    }
  });
});

describe("Spec 0166: anlık ve döneme bağlı çıktılar", () => {
  it("AC-15: sandık ve kargo etiketinin göndereni bugünün unvanı (üç etiket adaptörü)", () => {
    const etiketler = () => [yedekParcaEtiketVerisi(YEDEK_SATIS, { parts: PARTS, customers: CUSTOMERS, factory: F_LTD }),
      kalipEtiketVerisi([PART_SALES[0]], { customers: CUSTOMERS, factory: F_LTD }), tamirEtiketVerisi(servis("2026-05-04"), { customers: CUSTOMERS, factory: F_LTD })];
    saat("2027-02-01");
    for (const v of etiketler()) { expect(v.gonderen.ad).toBe(LTD.unvan); expect(buildKargoEtiketiHtml(v.gonderen, v.alici, v.icerik, v.opts)).toContain(LTD.unvan); }
    saat("2026-12-03");
    for (const v of etiketler()) expect(v.gonderen.ad).toBe(FIRMA_TAM.evrakFirmaAdi);
  });
  it("AC-16 / AC-34: Ocak 2027 aylık raporu ve gider/kasa raporu 01.01.2027 kimliğiyle; Aralık 2026 eskisiyle", () => {
    const aylik = (ay) => buildAylikRaporHtml(hesaplaAylikRapor(faaliyetVeri, ay, faaliyetSecenek), F_LTD);
    expect(aylik("2027-01")).toContain(LTD.unvan);
    expect(aylik("2026-12")).not.toContain(LTD_IZ);
    const gider = (ay) => buildGiderKasaRaporuHtml(giderKasaRaporu(girdi({ factory: F_LTD }), ay));
    expect(gider("2027-01")).toContain(LTD.unvan);
    expect(gider("2026-12")).not.toContain(LTD_IZ);
  });
  it("AC-41 / R16: sipariş belgesi ve fiyat listesi kimliği kendi bugününden çözer", () => {
    const sip = (bugun) => siparisRaporuHtml(S.siparisIhtiyaci(siparisVeri(), { tedarikciOdakli: true }), { bugun, factory: F_LTD, partiAd: "Güz" });
    expect(sip("2027-02-01")).toContain(LTD.unvan);
    expect(sip("2026-11-23")).not.toContain(LTD_IZ);
    const fiy = (bugun) => fiyatListesiHtml(PARTS, fiyatBaglamiKur({ parts: PARTS }), { bugun, factory: F_LTD });
    expect(fiy("2027-02-01")).toContain(LTD.unvan);
    expect(fiy("2026-11-23")).not.toContain(LTD_IZ);
  });
});

describe("Spec 0166 C11: makina raporunun \"Satış Yapan\" satırı", () => {
  const satisYapanSayisi = (h) => (h.match(/Satış Yapan: /g) || []).length;
  it("AC-40: yalnız gerçekten fabrika dışı satışta basılır; kimlik satırı eklemek eski satırlarda ibare doğurmaz", () => {
    const once = buildMachineReportHtml(CUSTOMERS[0], [], PART_SALES, {}, "", PARTS, FIRMA_TAM);
    const sonra = buildMachineReportHtml(CUSTOMERS[0], [], PART_SALES, {}, "", PARTS, F2);
    expect(satisYapanSayisi(once)).toBe(1);
    expect(satisYapanSayisi(sonra)).toBe(1);
    expect(sonra).toMatch(/Satış Yapan: Ege Bayi/);
  });
  it("AC-40 (Karar 31): eski varsayılan \"Altuntaş Makina\" saklı adı da fabrika sayılır", () => {
    const h = buildMachineReportHtml(CUSTOMERS[0], [], PART_SALES, {}, "", PARTS, { ...FIRMA_TAM, name: "Altuntaş Makina Sanayi" });
    expect(satisYapanSayisi(h)).toBe(1);
  });
});
