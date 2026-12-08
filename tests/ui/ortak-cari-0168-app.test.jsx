// @vitest-environment jsdom
// Spec 0168 gerçek App: ortaklar yükleme yolundan Kasa'ya iner ve gövdeye girer (C9), Ayarlar › Firma › Ortaklar paneli listeyi
// yazar, ortak kaydı olmayan veride gövdenin tek yeni anahtarı boş `ortaklar` listesidir (AC-31, Karar 37), Anasayfa beşinci
// hatırlatma sayısını Kasa yetkisiyle çizer (AC-37, Karar 41), ortak cari hareketi gider tarafını değiştirmez (AC-59).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.crmStorage; delete window.appServer; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const HESAP = [{ id: 1, ad: "Ziraat", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: 100000, kapali: false }];
const veri = (o = {}) => ({ parts: [], customers: [], factory: F, kasaHesaplari: HESAP, hesapHareketleri: [], ...o,
  appSettings: { kdvRate: 20, giderAyarlari: { yururlukAy: "2026-01" }, ...(o.appSettings || {}) }, dataVersion: 1 });
const baslat = async (o = {}) => {
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone(veri(o))),
    save: vi.fn(async (d) => { kayitlar.push(JSON.parse(JSON.stringify(d))); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return { kayitlar };
};
const menu = (ad) => fireEvent.click(screen.getAllByText(ad).find(e => e.closest("nav")));
const ORTAKLAR = [{ id: 71, ad: "Ali Ortak", payOrani: 100 }];

describe("Spec 0168: gerçek App", () => {
  it("C9 / AC-6: ortaklar yüklemeden Kasa'ya iner; hareket gövdeye girer, ortak listesi gövdede", async () => {
    const { kayitlar } = await baslat({ ortaklar: ORTAKLAR });
    menu("Kasa");
    const b = screen.getByTestId("ortak-carileri");
    expect(within(b).getByTestId("ortak-cari-satiri").textContent).toContain("Ali Ortak");
    fireEvent.click(within(b).getByLabelText("Ali Ortak hareket gir"));
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "1.500" } });
    fireEvent.change(screen.getByLabelText("Hesap"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Açıklama"), { target: { value: "Çekiş" } });
    fireEvent.click(screen.getByTestId("ortak-cari-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.hesapHareketleri?.some(m => m.tur === "ortakCari"))).toBe(true));
    const son = kayitlar.at(-1);
    expect(son.hesapHareketleri.find(m => m.tur === "ortakCari")).toMatchObject({ yon: "cikan", tutar: 1500, ortakCariId: 71, hesapId: 1 });
    expect(son.ortaklar).toEqual(ORTAKLAR);
  });
  it("AC-31 / Karar 37: ortaksız veride gövdenin ortaklar anahtarı boş liste; panelden eklenen ortak gövdeye girer", async () => {
    const { kayitlar } = await baslat();
    fireEvent.click(screen.getAllByText("Ayarlar").find(e => e.closest("nav")));
    fireEvent.click(screen.getByRole("button", { name: /^Firma/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ortaklar" }));
    fireEvent.click(screen.getByText("Ortak Ekle"));
    fireEvent.change(screen.getByLabelText("Ortak adı"), { target: { value: "Yeni Ortak" } });
    fireEvent.click(screen.getByTestId("ortak-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.ortaklar?.length === 1)).toBe(true));
    expect(kayitlar.at(-1).ortaklar[0]).toMatchObject({ ad: "Yeni Ortak" });
    expect(kayitlar.at(-1)).not.toHaveProperty("temettuler");
  });
  it("AC-37 / Karar 41: Anasayfa kartında beşinci sayı ödenmemiş temettü stopajını sayar", async () => {
    const st = { id: 5, tur: "temettuStopaji", tarih: "2026-11-20", tutar: 1500, ortakCariId: 71, hesapId: null, odendi: false, vade: "2020-01-01", kaynak: "temettu:9", aciklama: "Temettü · 2025" };
    await baslat({ ortaklar: ORTAKLAR, hesapHareketleri: [st] });
    expect(screen.getByTestId("hatirlatma-temettu-sayi").textContent).toMatch(/^1/);
  });
  it("triyaj (bulgu 4) / Karar 41: Kasa sekmesi olmayan kullanıcıda beşinci sayı yok; Kasa'lı kullanıcıda var", async () => {
    const st = { id: 5, tur: "temettuStopaji", tarih: "2026-11-20", tutar: 1500, ortakCariId: 71, hesapId: null, odendi: false, vade: "2020-01-01", kaynak: "temettu:9" };
    const sunucuyla = async (tabs) => {
      const t = { getConfig: async () => ({ serverUrl: "http://10.0.0.2:3000", isActive: true, role: "user", permissions: JSON.stringify({ tabs }), username: "u" }) };
      window.appServer = new Proxy(t, { get: (o, k) => o[k] ?? (String(k).startsWith("on") ? () => () => {} : async () => null) });
      await baslat({ ortaklar: ORTAKLAR, hesapHareketleri: [st], giderler: [], giderTurleri: [{ id: 1, ad: "X", davranis: "normal" }] });
    };
    await sunucuyla(["dashboard", "gider", "finance"]);
    expect(screen.getByTestId("hatirlatma-kapsam-sayi")).toBeTruthy();
    expect(screen.queryByTestId("hatirlatma-temettu-sayi")).toBeNull();
    cleanup();
    await sunucuyla(["dashboard", "gider", "finance", "kasa"]);
    expect(screen.getByTestId("hatirlatma-temettu-sayi").textContent).toMatch(/^1/);
  });
});
