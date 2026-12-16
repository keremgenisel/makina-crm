// @vitest-environment jsdom
// Spec 0185 gerçek App: blokajı bitmiş kart tahsilatıyla kapatılan müşteri Anasayfa'nın Borçlu Firmalar kartında ve penceresinde,
// Müşteriler süzgecinde ve satır vurgusunda, Finans'ın Toplam Alacak kartında görünmez (AC-1–AC-5); borç blokajın bittiği UTC günü
// başlayınca uygulama açıkken kapanır (AC-12); kaydedilen gövdenin müşteri bölümü yüklenenle birebir (AC-14).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within, act } from "@testing-library/react";
import { veri as veri0185, KDV, kk } from "../fixtures/0185-veri.js";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); delete window.crmStorage; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const F = { name: "Altuntaş Makina" };
const yukle = (v) => ({ customers: v.customers, payments: v.payments, cekler: v.cekler, iadeler: v.iadeler, parts: [], stock: [],
  factory: F, appSettings: { kdvRates: KDV }, dataVersion: 1 });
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
const borcluSayisi = () => screen.getByText("Borçlu Firma").parentElement.textContent;
const borcluPenceresi = () => { fireEvent.click(screen.getByText("Borçlu Firma")); return within(screen.getAllByText("Borçlu Firmalar").map(e => e.closest(".modal-backdrop")).find(Boolean)); };
const satir = (ad) => screen.getAllByText(ad).map(e => e.closest("tr")).find(Boolean);

describe("Spec 0185: gerçek App", () => {
  it("AC-1 / AC-2: blokajı bitmiş kartla kapanan müşteri Anasayfa'nın kartında ve penceresinde yok, süren kartlı müşteri var", async () => {
    await baslat(yukle(veri0185("bitmis")));
    expect(borcluSayisi()).toContain("4"); // Nakit, İçe Aktarılmış, Faturasız, Kart Kısmi
    const p = borcluPenceresi();
    expect(p.queryByText("Kart Tam AŞ")).toBeNull();
    expect(p.getByText("Kart Kısmi AŞ")).toBeTruthy();
    expect(p.getByText("İçe Aktarılmış AŞ")).toBeTruthy(); // AC-19: ciro tabanı olmayan kaydın borcu kaybolmaz
  });
  it("AC-7: blokajı süren kartta aynı müşteri Anasayfa'da borçlu kalır", async () => {
    await baslat(yukle(veri0185("suren")));
    expect(borcluSayisi()).toContain("5");
    expect(borcluPenceresi().getByText("Kart Tam AŞ")).toBeTruthy();
  });
  it("AC-3 / AC-4: Müşteriler süzgecinde yok, satırı vurgulanmaz; kısmi kapatılanın satırı kalan borcu yazar", async () => {
    await baslat(yukle(veri0185("bitmis")));
    menu("Müşteriler");
    const tam = satir("Kart Tam AŞ");
    expect(tam.getAttribute("title")).toBeNull();
    expect(satir("Kart Kısmi AŞ").getAttribute("title")).toBe("Kalan borç: ₺60.000");
    fireEvent.click(screen.getByRole("button", { name: /^Borçlu Firmalar/ }));
    expect(screen.queryByText("Kart Tam AŞ")).toBeNull();
    expect(screen.getAllByText("Kart Kısmi AŞ").length).toBeGreaterThan(0);
  });
  it("AC-5: Finans'ın Toplam Alacak kartı o müşterinin borcunu içermez", async () => {
    await baslat(yukle(veri0185("bitmis")));
    menu("Finans");
    fireEvent.click(screen.getByTitle("Tutarları göster"));
    const kart = screen.getByText("Toplam Alacak").parentElement;
    expect(kart.textContent).toContain("795.000");
  });
  it("AC-12 / R5/2: borç blokajın bittiği UTC günü başlayınca kapanır; yerel gece yarısı tek başına kapatmaz", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T21:30:00Z")); // yerel 17.12 00:30, UTC hâlâ 16.12
    const v = veri0185("yok");
    v.customers.push({ id: 120, name: "Gece AŞ", model: "AK 100", serialNo: "S-120", installDate: "2026-11-02", currency: "TRY",
      faturali: "Faturalı Yurtiçi", faturaBedeli: 100000, fabrikaSatisBedeli: 100000, kalanBorc: 120000 });
    v.payments.push({ id: 9120, customerId: 120, tarih: "2026-11-07", tutar: 120000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk("2026-12-17") });
    await baslat(yukle(v));
    expect(borcluSayisi()).toContain("4");
    // Triyaj: arada yerel günde bir tik (yerel 01:00, UTC hâlâ 16.12). Kanca yerel günü okusaydı durum burada "17"ye geçer,
    // 03:05'teki tik değişiklik görmez ve borç kapanmazdı.
    vi.setSystemTime(new Date("2026-12-16T22:00:00Z"));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(borcluSayisi()).toContain("4");
    vi.setSystemTime(new Date("2026-12-17T00:05:00Z")); // yerel 03:05, UTC günü döndü; yerel gün aynı kaldı
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(borcluSayisi()).toContain("3"));
  });
  it("AC-14 / R7: kaydedilen gövdenin müşteri bölümü yüklenen saklı değerlerle birebir (görünüm kayda yazılmaz)", async () => {
    const data = yukle(veri0185("bitmis"));
    const { kayitlar } = await baslat(data);
    menu("Notlar");
    fireEvent.click(screen.getByText("Yeni Not"));
    fireEvent.change(screen.getByPlaceholderText(/Notunuzu yazın/), { target: { value: "Kayıt tetikleyici" } });
    fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ })[0]);
    await waitFor(() => expect(kayitlar.some(k => (k.notes || []).length > 0)).toBe(true));
    const k = kayitlar.at(-1);
    expect(k.customers).toEqual(data.customers);
    expect(k.customers.find(c => c.id === 106).kalanBorc).toBe(120000);
  });
});
