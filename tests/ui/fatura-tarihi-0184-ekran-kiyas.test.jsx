// @vitest-environment jsdom
// Spec 0184 C1, AC-22 (plan Karar 3): fatura tarihi girilmemiş veride Finans ekranı, Anasayfa'nın iki borç penceresi, müşteri
// listesi ve detayları, bayi detayı ve dışa aktarmanın bütün sayfaları spec öncesiyle birebir. Altın spec 0184'ten ÖNCEKİ kodla
// `YAZ_0184=1` ile üretildi (tests/fixtures/0184-ekran-once.json).
import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, act } from "@testing-library/react";
import fs from "node:fs";

const yakalanan = vi.hoisted(() => ({ satirlar: {} }));
vi.mock("../../src/components/settings/csvUtils", async (orijinal) => {
  const m = await orijinal();
  return { ...m, downloadXlsx: async (rows, ad) => { yakalanan.satirlar[ad] = JSON.parse(JSON.stringify(rows)); }, downloadCSV: () => {} };
});

import { Finance } from "../../src/components/Finance";
import { Customers } from "../../src/components/Customers";
import { Dashboard } from "../../src/components/Dashboard";
import { SimpleDealers } from "../../src/components/SimpleDealers";
import { SettingsExport } from "../../src/components/settings/SettingsExport";
import { KIYAS as V } from "../fixtures/0184-veri";
import { disaAktarmaAyikla, FATURA_TARIHI_BASLIGI } from "../fixtures/0184-ayikla";

const DOSYA = "tests/fixtures/0184-ekran-once.json";
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-09T10:00:00") }); });
afterAll(() => vi.useRealTimers());
afterEach(cleanup);
const metin = (el) => el.textContent.replace(/\s+/g, " ").trim();
const DEALERS = [{ id: 3, name: "Ege Servis", bayiMi: true, anlasmaliServisMi: true }];

export const ekranCiktilari = async (v = V) => {
  const sonuc = {};
  const f = render(<Finance customers={v.customers} services={v.services} dealers={v.dealers} partSales={v.partSales} yedekParcaSatislar={v.yedekParcaSatislar}
    factory={v.factory} rates={{}} payments={v.payments} teklifler={[]} serverPermissions={null} kdvRates={v.kdvRates}
    giderYetki giderler={[]} giderTurleri={[]} giderYururlukAy="2026-01" />);
  fireEvent.click(screen.getByTitle("Tutarları göster"));
  sonuc.finans = metin(f.container);
  for (const r of ["Bu Yıl", "Tümü"]) { const b = screen.queryAllByText(r).find(x => x.closest("button")); if (b) { fireEvent.click(b); sonuc[`finans:${r}`] = metin(f.container); } }
  f.unmount();

  const d = render(<Dashboard customers={v.customers} dealers={DEALERS} services={v.services} partSales={v.partSales} yedekParcaSatislar={v.yedekParcaSatislar}
    payments={v.payments} rates={null} teklifler={[]} stock={[]} kdvRates={v.kdvRates} factory={v.factory} />);
  fireEvent.click(screen.getByText("Borçlu Firma"));
  sonuc.borcluFirmalar = metin(document.body);
  d.unmount();

  const c = render(<Customers customers={v.customers} setCustomers={vi.fn()} services={v.services} partSales={v.partSales} payments={v.payments} dealers={[]}
    parts={v.parts} kdvRates={v.kdvRates} setPayments={vi.fn()} gorusmeler={[]} dosyalar={[]} />);
  sonuc.liste = metin(c.container);
  c.unmount();
  for (const id of [1, 2, 3]) {
    const r = render(<Customers customers={v.customers} setCustomers={vi.fn()} services={v.services} setServices={vi.fn()} partSales={v.partSales} payments={v.payments}
      dealers={[]} parts={v.parts} kdvRates={v.kdvRates} setPayments={vi.fn()} gorusmeler={[]} dosyalar={[]} initialDetailId={id} calisanlar={[]} />);
    sonuc[`detay:${id}`] = metin(document.body);
    r.unmount();
  }
  const b = render(<SimpleDealers dealers={DEALERS} setDealers={vi.fn()} factory={v.factory} setFactory={vi.fn()} partSales={v.partSales} services={v.services}
    customers={v.customers} showToast={vi.fn()} openDetailId={3} yedekParcaSatislar={v.yedekParcaSatislar} parts={v.parts} kdvRates={v.kdvRates} />);
  sonuc.bayi = metin(document.body);
  b.unmount();

  yakalanan.satirlar = {};
  const e = render(<SettingsExport customers={v.customers} services={v.services} dealers={v.dealers} stock={[]} partSales={v.partSales} payments={v.payments}
    notes={[]} parts={v.parts} appSettings={{ kdvRates: v.kdvRates }} factory={v.factory} flash={vi.fn()} yedekParcaSatislar={v.yedekParcaSatislar} />);
  for (const grup of ["Müşteri & Servis", "Finans"]) fireEvent.click(within(e.container).getByText(new RegExp(`^${grup} \\(`)));
  for (const x of within(e.container).getAllByTitle("İndir")) await act(async () => { fireEvent.click(x); });
  sonuc.disaAktarma = { ...yakalanan.satirlar };
  e.unmount();
  return sonuc;
};

describe("Spec 0184 kıyas: ekranlar", () => {
  it("AC-22: fatura tarihi girilmemiş veride Finans, Anasayfa borç penceresi, müşteri listesi ve detayı, bayi detayı ve dışa aktarma birebir", async () => {
    const s = await ekranCiktilari();
    if (process.env.YAZ_0184 === "1") { fs.writeFileSync(DOSYA, JSON.stringify(s) + "\n"); return; }
    const a = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    expect(Object.keys(s).sort()).toEqual(Object.keys(a).sort());
    // Tek bilinçli fark (R24): dört sayfanın sonuna "Fatura Tarihi"; fatura tarihsiz veride sütun boş, öncesi birebir.
    const sayfalar = Object.entries(s.disaAktarma).filter(([, r]) => r[0].at(-1) === FATURA_TARIHI_BASLIGI).map(([ad]) => ad).sort();
    expect(sayfalar).toEqual(["extra-kalip-satislari.xlsx", "musteriler.xlsx", "servis-kayitlari.xlsx"]);
    for (const ad of sayfalar) expect(s.disaAktarma[ad].slice(1).every(r => r.at(-1) === ""), ad).toBe(true);
    s.disaAktarma = disaAktarmaAyikla(s.disaAktarma);
    for (const k of Object.keys(a)) expect(s[k], k).toEqual(a[k]);
    expect(Object.keys(a.disaAktarma).length).toBeGreaterThan(3);
    expect(a.borcluFirmalar).toMatch(/Borçlu Firmalar/);
  });
});
