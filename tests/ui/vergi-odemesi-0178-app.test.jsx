// @vitest-environment jsdom
// Spec 0178 gerçek App: ödeme kalemi ve hareketi aynı kayıt gövdesine girer (AC-7), Giderler'deki rozet Kâr ve Vergi'yi o dönemle
// açar (AC-26), kasa bakiyesi düşer (AC-6).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { SettingsTrash } from "../../src/components/settings/SettingsTrash";
import * as D from "../fixtures/0178-veri";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.crmStorage; delete window.appServer; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const HESAP = { id: 51, ad: "Ziraat", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: 100000, acilisTarihi: "2026-01-01", kapali: false };
const veri = () => ({ parts: [], customers: [], factory: F, dataVersion: 1, appSettings: { kdvRate: 20, giderAyarlari: { yururlukAy: "2026-01" } },
  vergiDonemleri: [D.G1], giderTurleri: D.TURLER, giderler: [], hesapHareketleri: [], kasaHesaplari: [HESAP] });
const baslat = async () => {
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone(veri())), save: vi.fn(async (d) => { kayitlar.push(JSON.parse(JSON.stringify(d))); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return { kayitlar };
};
const menu = (ad) => fireEvent.click(screen.getAllByText(ad).find(e => e.closest("nav")));

describe("Spec 0178: gerçek App", () => {
  it("AC-5 / AC-6 / AC-7 / AC-24 / AC-25 / AC-26: ödeme tek gövdede kalem ve hareket yazar; Giderler'deki rozet Kâr ve Vergi'yi o dönemle açar", async () => {
    const { kayitlar } = await baslat();
    menu("Kâr ve Vergi");
    fireEvent.click(within(screen.getAllByTestId("taksit-satiri")[0]).getByTestId("taksit-ode"));
    fireEvent.change(screen.getByLabelText("Ödeme tutarı"), { target: { value: "2500" } });
    fireEvent.change(screen.getByLabelText("Kasa hesabı"), { target: { value: "51" } });
    fireEvent.click(screen.getByTestId("vergi-odeme-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.giderler?.length === 1 && k.hesapHareketleri?.length === 1)).toBe(true));
    const g = kayitlar.find(k => k.giderler?.length === 1 && k.hesapHareketleri?.length === 1);
    expect(kayitlar.filter(k => k.giderler?.length === 1).every(k => k.hesapHareketleri?.length === 1)).toBe(true); // tek yazım
    expect(g.giderler[0]).toMatchObject({ vergiDonemId: 11, vergiTaksitId: "t1", tutar: 2500, kdvOrani: 0 });
    expect(g.hesapHareketleri[0]).toMatchObject({ tur: "odeme", tutar: 2500, giderId: g.giderler[0].id });
    expect("taksitOdemeleri" in g.vergiDonemleri[0]).toBe(false);
    menu("Giderler");
    const rozet = await screen.findByTestId("vergi-donem-git");
    expect(rozet.textContent).toMatch(/2026 Geçici \(01–03\)/);
    fireEvent.click(rozet);
    await waitFor(() => expect(screen.getByTestId("donem-basligi").textContent).toMatch(/01–03/));
  });
});

describe("Spec 0178 Karar 34: Çöp Kutusu", () => {
  it("vergi kalemi geri alınınca aynı damgalı ödemesi de geri gelir; başka damgalı hareket dönmez", () => {
    const z = "2026-06-10T10:00:00.000Z";
    let g = [{ ...D.K_VO, deletedAt: z }], h = [{ ...D.H_VO, deletedAt: z }, { ...D.H_VO, id: 9102, deletedAt: "2026-06-01T00:00:00.000Z" }];
    const bos = [], noop = () => {};
    render(<SettingsTrash rawCustomers={bos} rawServices={bos} rawPartSales={bos} rawPayments={bos} rawDealers={bos} rawStock={bos} rawNotes={bos}
      rawKalipDefs={bos} rawParts={bos} rawCustomModels={bos} rawTeklifler={bos} rawFaturalar={bos} rawUretimFormlari={bos} rawGorusmeler={bos} rawDosyalar={bos}
      setCustomers={noop} setServices={noop} setPartSales={noop} setPayments={noop} setDealers={noop} setStock={noop} setNotes={noop} setKalipDefs={noop}
      setParts={noop} setCustomModels={noop} setTeklifler={noop} setFaturalar={noop} setUretimFormlari={noop} setGorusmeler={noop} setDosyalar={noop}
      appSettings={{}} rawGiderler={g} setGiderler={(f) => { g = f(g); }} giderTurleri={D.TURLER} giderYetki
      rawHesapHareketleri={[]} setHesapHareketleri={(f) => { h = f(h); }} serverPermissions={null} showToast={vi.fn()} />);
    fireEvent.click(within(screen.getByText(/Vergi ve Ceza/).closest("tr")).getByRole("button", { name: /Geri Al/ }));
    expect(g[0].deletedAt).toBeUndefined();
    expect(h.find(x => x.id === 9101).deletedAt).toBeUndefined();
    expect(h.find(x => x.id === 9102).deletedAt).toBeTruthy();
  });
});
