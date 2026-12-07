// @vitest-environment jsdom
// Spec 0169 gerçek App: günün kuru App'ten müşteri detayının tahsilat formuna iner (R2), kaydedilen gövdede kur yalnız döviz
// tahsilatta ve doluyken (AC-8, AC-55), yeni müşterinin ilk ödemesinin kuru kaydın satış kurudur (AC-36), Kâr ve Vergi
// ekranının kambiyo satırı satış tahsilatı farkını içerir (AC-24, AC-38) ve eksik ibaresi görünür (AC-45).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.crmStorage; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const USD = { id: 700, name: "DOLAR LTD", model: "AK100", serialNo: "S-1", installDate: "2026-03-05", currency: "USD", faturali: "Faturalı Yurtdışı", fabrikaSatisBedeli: 50000, satisKuru: 40, kalanBorc: 50000 };
const veri = (o = {}) => ({ parts: [], customers: [USD], payments: [], factory: F, appSettings: { kdvRate: 20, giderAyarlari: { yururlukAy: "2026-01" } }, dataVersion: 1, ...o });
// open.er-api.com biçimi: 1 USD = 41,123456 TL; 1 EUR = 47 TL.
const KURLAR = { rates: { TRY: 41.123456, EUR: 41.123456 / 47 } };
const baslat = async (yuklenen = veri(), { kurVar = true } = {}) => {
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone(yuklenen)),
    save: vi.fn(async (d) => { kayitlar.push(JSON.parse(JSON.stringify(d))); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(async () => (kurVar ? { json: async () => KURLAR } : Promise.reject(new Error("ağ yok")))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return kayitlar;
};
const menu = (ad) => fireEvent.click(screen.getAllByText(ad).find(e => e.closest("nav")));
const satirEkle = (tutar) => {
  fireEvent.click(screen.getByText("+ Ödeme Ekle"));
  const n = screen.getAllByLabelText(/^Ödeme yöntemi \d+$/).length;
  fireEvent.change(screen.getByLabelText(`Ödeme yöntemi ${n}`).parentElement.querySelector("input"), { target: { value: tutar } });
  return n;
};

describe("Spec 0169: gerçek App", () => {
  it("R2 / AC-3 / AC-55 / AC-8: günün kuru tahsilat formuna iner; gövdede kur yalnız doluyken", async () => {
    const kayitlar = await baslat();
    menu("Müşteriler");
    await waitFor(() => expect(screen.getByText("DOLAR LTD")).toBeTruthy());
    fireEvent.click(screen.getByText("DOLAR LTD"));
    await waitFor(() => expect(screen.getAllByText("Ödeme Ekle").length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByText("Ödeme Ekle")[0]);
    satirEkle("1000");
    satirEkle("500");
    await waitFor(() => expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235"));
    fireEvent.change(screen.getByLabelText("Tahsilat kuru 2"), { target: { value: "" } });
    fireEvent.click(screen.getAllByText("Kaydet").pop());
    await waitFor(() => expect(kayitlar.some(k => (k.payments || []).length === 2)).toBe(true), { timeout: 3000 });
    const p = kayitlar.at(-1).payments;
    expect(p.find(x => x.tutar === 1000).kur).toBe(41.1235);
    expect("kur" in p.find(x => x.tutar === 500)).toBe(false);
    expect(p.some(x => "_kurKaynak" in x)).toBe(false);
  });
  it("AC-36: yeni müşterinin ilk ödemesinin kuru kaydın satış kuruyla aynı", async () => {
    const kayitlar = await baslat(veri({ customers: [] }));
    menu("Müşteriler");
    fireEvent.click(screen.getByText("Yeni Müşteri"));
    fireEvent.change(screen.getByPlaceholderText("Satın alan firma / kişi"), { target: { value: "İLK DÖVİZ" } });
    fireEvent.change(screen.getByText("₺ Türk Lirası").closest("select"), { target: { value: "USD" } });
    satirEkle("1000");
    await waitFor(() => expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235"));
    fireEvent.click(screen.getAllByText("Kaydet").pop());
    await waitFor(() => expect(kayitlar.some(k => (k.payments || []).length === 1)).toBe(true), { timeout: 3000 });
    const son = kayitlar.at(-1);
    expect(son.customers[0].satisKuru).toBe(41.1235);
    expect(son.payments[0].kur).toBe(son.customers[0].satisKuru);
  });
  it("AC-24 / AC-38 / AC-45: Kâr ve Vergi'nin kambiyo kârı satış tahsilatı farkını içerir; eksik ibaresi görünür", async () => {
    await baslat(veri({
      payments: [
        { id: 901, customerId: 700, tarih: "2026-06-01", tutar: 1000, currency: "USD", yontem: "Nakit", kur: 42 },
        { id: 902, customerId: 700, tarih: "2026-07-01", tutar: 500, currency: "USD", yontem: "Nakit", kur: 38 },
        { id: 903, customerId: 700, tarih: "2026-08-01", tutar: 300, currency: "USD", yontem: "Nakit" },
      ],
      vergiDonemleri: [{ id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12" }],
    }));
    menu("Kâr ve Vergi");
    await waitFor(() => expect(screen.getByTestId("kz-satir-kambiyoKar")).toBeTruthy());
    expect(screen.getByTestId("kz-satir-kambiyoKar").textContent).toMatch(/2\.000,00/);
    expect(screen.getByTestId("kz-satir-kambiyoZarar").textContent).toMatch(/1\.000,00/);
    expect(screen.getByTestId("kz-kur-eksik").textContent).toMatch(/1 döviz tahsilatın kuru girilmedi/);
  });
});
