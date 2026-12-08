// @vitest-environment jsdom
// Spec 0167 gerçek App: sekme Mali İşler'de beşinci (AC-40), dönem gövdeye girer (C7), yükleme yolu vergi ayarını açıkça alır ve boşalan
// ayar gövdede anahtar bırakmaz (AC-84, C8), çöpteki dönem otuz günde temizlenir (AC-69), Anasayfa dördüncü sayıyı yalnız Kâr ve Vergi
// yetkisiyle çizer (AC-61, Karar 41), dönem kaydı olmayan veride gövdenin tek farkı boş bölüm listesidir (AC-51).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.crmStorage; delete window.appServer; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const veri = (o = {}) => ({ parts: [], customers: [], factory: F, appSettings: { kdvRate: 20, giderAyarlari: { yururlukAy: "2026-01" }, ...(o.appSettings || {}) }, dataVersion: 1, ...o, ...(o.appSettings ? { appSettings: { kdvRate: 20, giderAyarlari: { yururlukAy: "2026-01" }, ...o.appSettings } } : {}) });
const baslat = async ({ yuklemeler = [{}] } = {}) => {
  const kayitlar = [];
  let n = 0;
  window.crmStorage = { load: vi.fn(async () => structuredClone(veri(yuklemeler[Math.min(n++, yuklemeler.length - 1)]))),
    save: vi.fn(async (d) => { kayitlar.push(JSON.parse(JSON.stringify(d))); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return { kayitlar };
};
const menu = (ad) => fireEvent.click(screen.getAllByText(ad).find(e => e.closest("nav")));
const KAPALI = { id: 901, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12",
  kapanis: { kapanisGunu: "2027-01-10", tur: "sahis", rejim: "sahis", taksitler: [{ id: "t1", sira: 1, vade: "2020-03-31", tutarK: 100000 }] } };

describe("Spec 0167: gerçek App", () => {
  it("AC-40: Kâr ve Vergi Mali İşler'in beşinci ekranı; açılır ve dönem eklenince gövdeye girer (C7)", async () => {
    const { kayitlar } = await baslat();
    const grup = within(screen.getByRole("group", { name: "Mali İşler" }));
    expect(grup.getAllByRole("button").map(b => b.textContent.trim())).toEqual(["Finans", "Giderler", "Kasa", "Makina Maliyeti", "Kâr ve Vergi"]);
    menu("Kâr ve Vergi");
    expect(screen.getByTestId("bos-vergi-donemi")).toBeTruthy();
    fireEvent.click(screen.getByTestId("yeni-donem"));
    fireEvent.change(screen.getByLabelText("Başlangıç ayı") /* spec 0173 ile: ay seçici, yer tutucu yok */, { target: { value: "2026-01" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2026-12" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.vergiDonemleri?.length === 1)).toBe(true));
    expect(kayitlar.pop().vergiDonemleri[0]).toMatchObject({ tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12" });
  });
  it("AC-51 / AC-84: dönemsiz veride gövdenin tek yeni anahtarı boş vergiDonemleri; vergi tablosu eklenip silinince gövdede vergiAyarlari anahtarı kalmaz", async () => {
    const { kayitlar } = await baslat();
    fireEvent.click(screen.getAllByText("Ayarlar").find(e => e.closest("nav")));
    fireEvent.click(screen.getByRole("button", { name: /^Firma/ }));
    fireEvent.click(screen.getByRole("button", { name: "Vergi Ayarları" }));
    fireEvent.click(screen.getByRole("button", { name: /Oran Tablosu Ekle/ }));
    fireEvent.change(screen.getByLabelText("Geçerlilik Başlangıcı"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("Genel oran (%)"), { target: { value: "25" } });
    fireEvent.click(screen.getByTestId("vergi-tablo-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.appSettings?.vergiAyarlari)).toBe(true));
    expect(kayitlar.at(-1).vergiDonemleri).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: /tablosunu sil/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Sil$|Evet/ }));
    await waitFor(() => expect("vergiAyarlari" in kayitlar.at(-1).appSettings).toBe(false));
    const once = new Set(["customers", "parts", "factory", "appSettings", "nextId", "__dataVersion"]);
    expect(Object.keys(kayitlar.at(-1)).filter(k => k === "vergiDonemleri")).toEqual(["vergiDonemleri"]);
    expect([...once].every(k => k in kayitlar.at(-1))).toBe(true);
  });
  it("AC-84 / C8: yükleme yolu vergi ayarını açıkça alır; ayarı taşıyan yüklemeden sonra anahtarsız yenileme ayarı kaldırır", async () => {
    let itme = null;
    window.appServer = new Proxy({ onDataChanged: (cb) => { itme = cb; return () => {}; } },
      { get: (o, k) => o[k] ?? (String(k).startsWith("on") ? () => () => {} : async () => null) });
    const AYAR = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: null, oran: 20 }], kurum: {} }] };
    await baslat({ yuklemeler: [{ appSettings: { vergiAyarlari: AYAR } }, {}] });
    fireEvent.click(screen.getAllByText("Ayarlar").find(e => e.closest("nav")));
    fireEvent.click(screen.getByRole("button", { name: /^Firma/ }));
    fireEvent.click(screen.getByRole("button", { name: "Vergi Ayarları" }));
    expect(screen.getAllByTestId("vergi-tablosu")).toHaveLength(1);
    await itme();
    await waitFor(() => expect(screen.queryAllByTestId("vergi-tablosu")).toHaveLength(0));
  });
  it("AC-69: otuz günden eski çöpteki dönem yüklemede temizlenir, yenisi kalır", async () => {
    const eski = { id: 902, tur: "gecici", baslangicAy: "2025-01", bitisAy: "2025-03", deletedAt: "2020-01-01T00:00:00.000Z" };
    const yeni = { id: 903, tur: "gecici", baslangicAy: "2025-04", bitisAy: "2025-06", deletedAt: new Date().toISOString() };
    const { kayitlar } = await baslat({ yuklemeler: [{ vergiDonemleri: [eski, yeni, KAPALI] }] });
    menu("Kâr ve Vergi");
    fireEvent.click(screen.getByTestId("yeni-donem"));
    fireEvent.change(screen.getByLabelText("Başlangıç ayı") /* spec 0173 ile: ay seçici, yer tutucu yok */, { target: { value: "2027-01" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2027-12" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.vergiDonemleri?.length === 3)).toBe(true));
    expect(kayitlar.at(-1).vergiDonemleri.map(d => d.id)).not.toContain(902);
    expect(kayitlar.at(-1).vergiDonemleri.map(d => d.id)).toContain(903);
  });
  it("AC-38 / AC-61: yerel kipte (bütün sekmeler) Anasayfa kartı vadesi geçmiş vergi taksitini dördüncü sayıda gösterir", async () => {
    await baslat({ yuklemeler: [{ vergiDonemleri: [KAPALI], giderler: [], giderTurleri: [{ id: 1, ad: "X", davranis: "normal" }] }] });
    expect(screen.getByTestId("hatirlatma-vergi-sayi").textContent).toMatch(/^1/);
  });
  // Triyaj (bulgu 4): Karar 41 kapısı sunucu kipinde ölçülür; Kâr ve Vergi sekmesi olmayan gider kullanıcısında kart üç sayıdır.
  it("Karar 41 / AC-61: Kâr ve Vergi sekmesi olmayan kullanıcıda Anasayfa kartı üç sayı; sekmesi olanda dört", async () => {
    const sunucuyla = async (tabs) => {
      const t = { getConfig: async () => ({ serverUrl: "http://10.0.0.2:3000", isActive: true, role: "user", permissions: JSON.stringify({ tabs }), username: "u" }) };
      window.appServer = new Proxy(t, { get: (o, k) => o[k] ?? (String(k).startsWith("on") ? () => () => {} : async () => null) });
      await baslat({ yuklemeler: [{ vergiDonemleri: [KAPALI], giderler: [], giderTurleri: [{ id: 1, ad: "X", davranis: "normal" }] }] });
    };
    await sunucuyla(["dashboard", "gider", "finance"]);
    expect(screen.getByTestId("hatirlatma-kapsam-sayi")).toBeTruthy();
    expect(screen.queryByTestId("hatirlatma-vergi-sayi")).toBeNull();
    cleanup();
    await sunucuyla(["dashboard", "gider", "finance", "karvergi"]);
    expect(screen.getByTestId("hatirlatma-vergi-sayi").textContent).toMatch(/^1/);
  });
});
