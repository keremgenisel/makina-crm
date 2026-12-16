// @vitest-environment jsdom
// Spec 0186 gerçek App: yüklenen eşik ekranda çalışır (pil ve süzgeç) ve kayıt gövdesinde aynen geri yazılır (AC-5, R1/2); müşteri
// bölümü yüklenenle birebir (AC-19, R15); eşiksiz yüklemede gövdede anahtar yok (AC-2).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { MUSTERILER, IADELER, ESIK } from "../fixtures/0186-veri.js";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.crmStorage; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const yukle = (ayar) => ({ customers: MUSTERILER, iadeler: IADELER, payments: [], parts: [], stock: [], factory: { name: "Altuntaş Makina" },
  appSettings: { kdvRate: 20, ...ayar }, dataVersion: 1 });
const baslat = async (data) => {
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone(data)),
    save: vi.fn(async (d) => { kayitlar.push(JSON.parse(JSON.stringify(d))); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return { kayitlar };
};
const menu = (ad) => fireEvent.click(screen.getAllByText(ad).find(e => e.closest("nav")));
const notKaydet = async (kayitlar) => {
  menu("Notlar");
  fireEvent.click(screen.getByText("Yeni Not"));
  fireEvent.change(screen.getByPlaceholderText(/Notunuzu yazın/), { target: { value: "Kayıt tetikleyici" } });
  fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ })[0]);
  await waitFor(() => expect(kayitlar.some(k => (k.notes || []).length > 0)).toBe(true));
  return kayitlar.at(-1);
};

describe("Spec 0186: gerçek App", () => {
  it("AC-5 / AC-19 / R1/2: yüklenen eşik listede çalışır, gövdede korunur; müşteri bölümü birebir", async () => {
    const data = yukle({ faturaTarihiEsikAy: ESIK });
    const { kayitlar } = await baslat(data);
    menu("Müşteriler");
    expect(screen.getAllByText("FATURA TARİHİ GİRİLMEDİ").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /^Fatura Tarihi Girilmemiş \(/ })).toBeTruthy();
    const k = await notKaydet(kayitlar);
    expect(k.appSettings.faturaTarihiEsikAy).toBe(ESIK);
    expect(k.customers).toEqual(data.customers);
  });
  it("AC-2 / AC-13: eşiksiz yüklemede pil ve seçenek yok, gövdede anahtar yok", async () => {
    const { kayitlar } = await baslat(yukle({}));
    menu("Müşteriler");
    expect(screen.queryByText("FATURA TARİHİ GİRİLMEDİ")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Fatura Tarihi Girilmemiş/ })).toBeNull();
    const k = await notKaydet(kayitlar);
    expect("faturaTarihiEsikAy" in k.appSettings).toBe(false);
  });
});
