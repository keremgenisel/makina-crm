// @vitest-environment jsdom
// Spec 0186 C1, AC-20 (Karar 19): eşik girilmemiş veride satır pilleri (gerçek `Customers`'ın Durum sütunu ve `satirDurumu`), birinci
// süzgeç çubuğunun seçenekleri ve sayıları ve gerçek App'in kaydettiği gövde spec öncesiyle birebir. Altın `0186-once.json` spec
// ÖNCESİ koddan `YAZ_0186=1` ile üretildi.
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, waitFor } from "@testing-library/react";
import fs from "node:fs";
import { createElement as h } from "react";
import { Customers } from "../src/components/Customers";
import { satirDurumu } from "../src/lib/musteriDurumu";
import { MUSTERILER, IADELER, SABIT_AN } from "./fixtures/0186-veri";

const DOSYA = "tests/fixtures/0186-once.json";
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); delete window.crmStorage; localStorage.clear(); });
const metin = (el) => el.textContent.replace(/\s+/g, " ").trim();

const listeCiktilari = (appSettings) => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(SABIT_AN) });
  const sonuc = { satirDurumu: MUSTERILER.map(c => [c.id, satirDurumu(c, { iadeEdildi: c.id === 206 })]) };
  render(h(Customers, { customers: MUSTERILER, setCustomers: vi.fn(), partSales: [], services: [], payments: [], dealers: [], iadeler: IADELER, appSettings }));
  const grup = screen.getByRole("group", { name: "Müşteri süzgeci" });
  sonuc.birinciCubuk = within(grup).getAllByRole("button").map(b => b.getAttribute("aria-label") || metin(b));
  sonuc.satirlar = [...document.querySelectorAll("tbody tr")].map(metin);
  cleanup();
  vi.useRealTimers();
  return sonuc;
};

const govde = async () => {
  const { default: App } = await import("../src/App");
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone({ customers: MUSTERILER, iadeler: IADELER, payments: [], parts: [], stock: [],
    factory: { name: "Altuntaş Makina" }, appSettings: { kdvRate: 20 }, dataVersion: 1 })),
    save: vi.fn(async (d) => { kayitlar.push(JSON.parse(JSON.stringify(d))); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(h(App));
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  fireEvent.click(screen.getAllByText("Notlar").find(e => e.closest("nav")));
  fireEvent.click(screen.getByText("Yeni Not"));
  fireEvent.change(screen.getByPlaceholderText(/Notunuzu yazın/), { target: { value: "Kayıt tetikleyici" } });
  fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ })[0]);
  await waitFor(() => expect(kayitlar.some(k => (k.notes || []).length > 0)).toBe(true));
  const k = kayitlar.at(-1);
  return { customers: k.customers, appSettingsAnahtarlari: Object.keys(k.appSettings || {}).sort() };
};

describe("Spec 0186 kıyas", () => {
  it("AC-20 / C1: eşik girilmemiş veride satır pilleri, birinci çubuk, liste ve gövde spec öncesiyle birebir", async () => {
    const simdi = { bos: listeCiktilari({}), ayarsiz: listeCiktilari(undefined), govde: await govde() };
    if (process.env.YAZ_0186 === "1") fs.writeFileSync(DOSYA, JSON.stringify(simdi, null, 2) + "\n");
    const once = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    expect(JSON.parse(JSON.stringify(simdi))).toEqual(once);
    expect(once.govde.appSettingsAnahtarlari).not.toContain("faturaTarihiEsikAy");
  }, 20000);
});
