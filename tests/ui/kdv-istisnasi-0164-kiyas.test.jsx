// @vitest-environment jsdom
// Spec 0164 AC-50, AC-60: istisnalı satışı olmayan veride Finans ekranı, müşteri listesi ve detayları, aylık rapor motoru ve
// HTML'i, KDV karşılaştırması, kapının dönüşleri ve dışa aktarma satırları spec öncesi kodla birebir aynıdır. "Önce" çıktıları
// spec 0164'ten ÖNCEKİ kodla üretildi (YAZ_0164=1), tests/fixtures/0164-once.json. Üç bilinçli istisna (altıncı seçenek, iki boş
// dışa aktarma sütunu, nötr kart etiketi) bu çıktılarda yalnız dışa aktarma kuyruğu olarak görünür ve öyle ayıklanır.
import { sayfaAyikla } from "../fixtures/0184-ayikla"; // spec 0184 R24
import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, act } from "@testing-library/react";
import fs from "node:fs";
import { tipCubuguAyikla, ayiklanan0165 } from "../fixtures/0165-ayikla";
import { ayikla0176Metin } from "../fixtures/0176-ayikla"; // spec 0176 Karar 35 ile: düğme metni "Düzenle"/"Sil" iki taraftan

const yakalanan = vi.hoisted(() => ({ satirlar: {} }));
vi.mock("../../src/components/settings/csvUtils", async (orijinal) => {
  const m = await orijinal();
  return { ...m, downloadXlsx: async (rows, ad) => { yakalanan.satirlar[ad] = JSON.parse(JSON.stringify(rows)); }, downloadCSV: () => {} };
});

import { Finance } from "../../src/components/Finance";
import { Customers } from "../../src/components/Customers";
import { SettingsExport } from "../../src/components/settings/SettingsExport";
import { hesaplaAylikRapor } from "../../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../../src/lib/printTemplates";
import { satisKdvAylar } from "../../src/lib/giderKdv";
import { kdvKarsilastir } from "../../src/lib/gider";
import { calcKalanBorc, satisKdvBolumu, tahsilKdvOrani } from "../../src/lib/utils";
import { KIYAS, veriOf, SECENEK } from "../fixtures/0164-veri";

const DOSYA = "tests/fixtures/0164-once.json";
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-09T10:00:00") }); });
afterAll(() => vi.useRealTimers());
afterEach(cleanup);
// Spec 0165 ile (Karar 2): müşteri listesinin satış tipi çubuğu ayıklanır (tests/fixtures/0165-ayikla.js).
const metin = (el) => tipCubuguAyikla(el).textContent.replace(/\s+/g, " ").trim();

const ciktilar = async (v) => {
  const sonuc = {};
  const f = render(<Finance customers={v.customers} services={v.services} dealers={v.dealers} partSales={v.partSales} yedekParcaSatislar={v.yedekParcaSatislar}
    factory={v.factory} rates={{}} payments={v.payments} teklifler={[]} serverPermissions={null} kdvRates={v.kdvRates}
    giderYetki giderler={[]} giderTurleri={[]} giderYururlukAy="2026-01" />);
  fireEvent.click(screen.getByTitle("Tutarları göster"));
  sonuc.finans = metin(f.container);
  f.unmount();

  const c = render(<Customers customers={v.customers} setCustomers={vi.fn()} services={[]} partSales={v.partSales} payments={v.payments} dealers={[]}
    parts={v.parts} kdvRates={v.kdvRates} setPayments={vi.fn()} gorusmeler={[]} dosyalar={[]} />);
  sonuc.liste = metin(c.container);
  c.unmount();
  for (const id of [1, 2, 3]) {
    const d = render(<Customers customers={v.customers} setCustomers={vi.fn()} services={[]} setServices={vi.fn()} partSales={v.partSales} payments={v.payments}
      dealers={[]} parts={v.parts} kdvRates={v.kdvRates} setPayments={vi.fn()} gorusmeler={[]} dosyalar={[]} initialDetailId={id} calisanlar={[]} />);
    sonuc[`detay:${id}`] = metin(document.body);
    d.unmount();
  }

  const veri = veriOf(v);
  for (const ay of ["2026-09", "2026-10"]) {
    const r = hesaplaAylikRapor(veri, ay, SECENEK);
    sonuc[`rapor:${ay}`] = JSON.parse(JSON.stringify(r));
    sonuc[`raporHtml:${ay}`] = buildAylikRaporHtml(r, v.factory);
    const s = satisKdvAylar(veri, [ay], SECENEK);
    sonuc[`satisKdv:${ay}`] = JSON.parse(JSON.stringify(s));
    sonuc[`kart:${ay}`] = kdvKarsilastir(s.kdv, 1000, 250, s.aliciBeyan.TRY || 0, { ertelenenKdvTL: s.ertelenen?.TRY || 0 });
  }
  sonuc.kalanBorc = v.customers.map(x => [x.id, calcKalanBorc(x, v.payments, v.kdvRates), tahsilKdvOrani(x.faturali, x.installDate, v.kdvRates, x)]);
  sonuc.bolum = [
    ...v.customers.map(x => satisKdvBolumu(x.faturali, x.faturaBedeli, x.installDate, v.kdvRates, x)),
    ...v.partSales.map(p => satisKdvBolumu(p.faturaTipi, p.ucret, p.tarih, v.kdvRates, p)),
  ];

  yakalanan.satirlar = {};
  const e = render(<SettingsExport customers={v.customers} services={v.services} dealers={v.dealers} stock={[]} partSales={v.partSales} payments={v.payments}
    notes={[]} parts={v.parts} appSettings={{ kdvRates: v.kdvRates }} factory={v.factory} flash={vi.fn()} yedekParcaSatislar={v.yedekParcaSatislar} />);
  for (const grup of ["Müşteri & Servis", "Finans"]) fireEvent.click(within(e.container).getByText(new RegExp(`^${grup} \\(`)));
  for (const b of within(e.container).getAllByTitle("İndir")) await act(async () => { fireEvent.click(b); });
  sonuc.disaAktarma = { ...yakalanan.satirlar };
  e.unmount();
  return sonuc;
};

describe("Spec 0164 AC-50 / AC-60: istisnasız veride bütün çıktılar spec öncesiyle aynı", () => {
  it("AC-50 / AC-60: Finans, müşteri listesi ve detayları, aylık rapor ve HTML'i, KDV kartı, kapı ve dışa aktarma birebir", async () => {
    const simdi = await ciktilar(KIYAS);
    if (process.env.YAZ_0164 === "1") { fs.writeFileSync(DOSYA, JSON.stringify(simdi, null, 1) + "\n"); return; }
    const once = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    expect(Object.keys(simdi).sort()).toEqual(Object.keys(once).sort());
    const a76 = (x) => (typeof x === "string" ? ayikla0176Metin(x) : x);
    for (const k of Object.keys(once)) if (k !== "disaAktarma") expect(a76(simdi[k]), k).toEqual(a76(once[k]));
    expect(once.finans).toContain("KDV Karşılaştırması");
    expect(once["raporHtml:2026-09"]).toContain("İHRAÇ KAYITLI TESLİMLER"); // komşu kavramlar veride gerçekten var
    expect(once["detay:1"]).toContain("İHRAÇ KAYITLI");
    // AC-60: dışa aktarma eski uzunluğa kadar birebir, ek sütunlar boş; ek sütun yalnız müşteri ve Extra Kalıp raporunda.
    expect(Object.keys(simdi.disaAktarma).sort()).toEqual(Object.keys(once.disaAktarma).sort());
    let ekli = 0;
    for (const [ad, satirlar] of Object.entries(once.disaAktarma)) {
      const yeni = sayfaAyikla(simdi.disaAktarma[ad]); // spec 0184 R24 ile: en sondaki "Fatura Tarihi" iki taraftan düşülür
      expect(yeni.length, ad).toBe(satirlar.length);
      if (yeni[0].length > satirlar[0].length) ekli++;
      satirlar.forEach((s, i) => {
        expect(yeni[i].slice(0, s.length), `${ad} satır ${i}`).toEqual(s);
        if (i > 0) expect(yeni[i].slice(s.length).every(x => x === "" || x == null), `${ad} satır ${i} ek sütun`).toBe(true);
      });
    }
    if (process.env.YAZ_0164 !== "1") expect(ekli).toBe(2);
    expect(ayiklanan0165()).toBeGreaterThan(0); // spec 0165 ile: satış tipi çubuğu ayıklaması iş yapıyor
  });
});
