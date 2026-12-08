// @vitest-environment jsdom
// Spec 0171 gerçek App: müşteri detayından girilen iade gövdeye `iadeler` bölümüyle, dönen stok satırı `iadeId` ile girer ve satış
// kaydına dokunmaz (AC-7, AC-16); Finans kartı ve liste pili aynı
// kayıtlardan (AC-54, Karar 43).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.crmStorage; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const F = { name: "Altuntaş Makina" };
const bugun = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const SATIS = { id: 811, name: "İade AŞ", model: "AK 100", serialNo: "S-811", installDate: "2026-04-02", warrantyEnd: "2028-04-02", currency: "TRY",
  faturali: "Faturalı Yurtiçi", faturaBedeli: 90000, fabrikaSatisBedeli: 100000, kalanBorc: 78000, satisYapan: "Altuntaş Makina" };
const veri = (o = {}) => ({ parts: [], customers: [SATIS], stock: [], payments: [], factory: F, appSettings: { kdvRate: 20 }, dataVersion: 1, ...o });
const baslat = async ({ yukleme = {} } = {}) => {
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone(veri(yukleme))),
    save: vi.fn(async (d) => { kayitlar.push(JSON.parse(JSON.stringify(d))); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return { kayitlar };
};
const menu = (ad) => fireEvent.click(screen.getAllByText(ad).find(e => e.closest("nav")));

describe("Spec 0171: gerçek App", () => {
  it("AC-7 / AC-16 / C6: iade gövdeye girer, dönen satır iadeId taşır, satış kaydı değişmez; liste pili İADE EDİLDİ", async () => {
    const { kayitlar } = await baslat();
    menu("Müşteriler");
    fireEvent.click(screen.getAllByText("İade AŞ")[0]);
    fireEvent.click(screen.getByTestId("iade-et"));
    const f = within(screen.getByTestId("iade-formu"));
    fireEvent.change(f.getByLabelText("İade tarihi"), { target: { value: bugun() } });
    fireEvent.click(screen.getByTestId("iade-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.iadeler?.length === 1)).toBe(true));
    const k = kayitlar.at(-1);
    const i = k.iadeler[0];
    expect(i).toMatchObject({ satisTur: "makina", satisId: 811, paraBirimi: "TRY" });
    expect(i.donmus.netTutar).toBe(100000);
    expect(k.stock.find(s => s.iadeId === i.id)).toMatchObject({ model: "AK 100", serialNo: "S-811" });
    expect(k.customers.find(c => c.id === 811)).toEqual(SATIS);
    expect(screen.getByTestId("iade-olayi")).toBeTruthy();
  });
  it("AC-54 / Karar 43: yüklenen iade listede pil, Finans'ta Satıştan İade kartı", async () => {
    const IADE = { id: 9001, satisTur: "makina", satisId: 811, tarih: bugun(), paraBirimi: "TRY", donmus: { netTutar: 100000, bizKdv: 18000, toplamKdv: 18000, tevkifat: 0, ciro: 118000, faturaTipi: "Faturalı Yurtiçi", matrah: 90000 } };
        const { kayitlar } = await baslat({ yukleme: { iadeler: [IADE] } });
    menu("Müşteriler");
    expect(screen.getByText("İADE EDİLDİ")).toBeTruthy();
    fireEvent.click(screen.getAllByText("İade AŞ")[0]);
    fireEvent.click(screen.getByTestId("iade-sil"));
    fireEvent.click(screen.getByText("Vazgeç"));
    menu("Finans");
    // Kart dönemin iadesini gösterir (tutarlar ekranın para gizleme kipinde gizlidir; değer motor testinde, iade-0171 AC-8).
    expect(screen.getByTestId("finans-iade").textContent).toContain("Satıştan İade");
    void kayitlar;
  });
});
