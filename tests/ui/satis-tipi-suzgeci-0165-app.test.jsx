// @vitest-environment jsdom
// Spec 0165: gerçek App. Sekmeden çıkıp dönünce süzgeç "Tüm tipler"e döner (AC-24, R10); süzgeçle oynamak kayıt tetiklemez ve
// gövdeyi değiştirmez (AC-26, C7); Bayiler sekmesinde çubuk yok (AC-3, Karar 5).
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { MUSTERILER, ODEMELER } from "../fixtures/0165-veri";
const { default: App } = await import("../../src/App");

afterEach(() => { cleanup(); delete window.crmStorage; vi.unstubAllGlobals(); localStorage.clear(); });

const ac = async () => {
  const kayitlar = [];
  window.crmStorage = {
    load: vi.fn(async () => structuredClone({ customers: MUSTERILER, payments: ODEMELER, dealers: [{ id: 50, name: "Bayi A" }], appSettings: {} })),
    save: vi.fn(async (d) => { kayitlar.push(structuredClone(d)); return true; }), getVersion: vi.fn(async () => 1),
  };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return kayitlar;
};
const menu = (ad) => fireEvent.click(screen.getAllByText(ad).find(e => e.closest("nav")));
const tipGrup = () => screen.queryByRole("group", { name: "Satış tipi süzgeci" });
const secili = () => within(tipGrup()).getAllByRole("button").find(b => b.getAttribute("aria-pressed") === "true").getAttribute("aria-label");

describe("Spec 0165: gerçek App", () => {
  it("AC-24 / AC-26: seçim sekme dönüşünde sıfırlanır; süzgeç kayıt tetiklemez", async () => {
    const kayitlar = await ac();
    const once = kayitlar.length;
    menu("Müşteriler");
    fireEvent.click(within(tipGrup()).getByRole("button", { name: "KDV İstisnalı (3)" }));
    expect(secili()).toBe("KDV İstisnalı (3)");
    fireEvent.click(within(tipGrup()).getByRole("button", { name: "Faturasız Yurtiçi (5)" }));
    menu("Anasayfa");
    menu("Müşteriler");
    expect(secili()).toBe("Tüm tipler (16)");
    await new Promise(r => setTimeout(r, 900)); // kayıt erteleme süresi (500 ms) geçsin
    expect(kayitlar.length).toBe(once);
  });
  it("AC-3: Bayiler sekmesinde satış tipi çubuğu çizilmez", async () => {
    await ac();
    menu("Bayiler");
    await waitFor(() => expect(screen.getAllByText("Bayi A").length).toBeGreaterThan(0));
    expect(tipGrup()).toBeNull();
  });
});
