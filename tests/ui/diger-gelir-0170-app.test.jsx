// @vitest-environment jsdom
// Spec 0170 gerçek App: gelir kaydı Giderler'in üçüncü görünümünden girilir ve gövdeye beş alanla yazılır (AC-1, AC-25, C3);
// kayıtsız veride gövdenin tek farkı iki boş bölümdür (AC-17); otuz günden eski çöpteki kayıt yüklemede temizlenir (AC-20); Finans
// kartı ve Kâr ve Vergi satırı aynı kayıtlardan (AC-10, AC-26); yedekten geri yükleme iki bölümü yazar (AC-18).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { SettingsBackup } from "../../src/components/settings/SettingsBackup";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.crmStorage; delete window.appServer; delete window.appMail; localStorage.clear(); });
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
const { default: App } = await import("../../src/App");

const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const TURLER = [{ id: 901, ad: "SGK teşviki", karZararSatiri: "sgkTesvik" }, { id: 902, ad: "KOSGEB hibesi" }];
const bugunAy = () => new Date().toISOString().slice(0, 7);
const veri = (o = {}) => ({ parts: [], customers: [], factory: F, appSettings: { kdvRate: 20, giderAyarlari: { yururlukAy: "2026-01" } }, dataVersion: 1, ...o });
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

describe("Spec 0170: gerçek App", () => {
  it("AC-25 / AC-1 / C3: Giderler › Diğer Gelirler'den eklenen kayıt gövdeye beş alanla girer; tür listesi de gövdede", async () => {
    const { kayitlar } = await baslat({ yukleme: { gelirTurleri: TURLER, digerGelirler: [] } });
    menu("Giderler");
    fireEvent.click(screen.getByRole("radio", { name: "Diğer Gelirler" }));
    fireEvent.click(screen.getByTestId("yeni-gelir"));
    const f = within(screen.getByTestId("gelir-formu"));
    fireEvent.change(f.getByLabelText("Gelir tarihi"), { target: { value: `${bugunAy()}-01` } });
    fireEvent.change(f.getByLabelText("Gelir türü"), { target: { value: "901" } });
    fireEvent.change(f.getByLabelText("Gelir tutarı"), { target: { value: "1500" } });
    fireEvent.click(screen.getByTestId("gelir-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.digerGelirler?.length === 1)).toBe(true));
    const k = kayitlar.at(-1);
    expect(Object.keys(k.digerGelirler[0]).sort()).toEqual(["id", "tarih", "turId", "tutar"]);
    expect(k.gelirTurleri).toEqual(TURLER);
    expect(screen.getAllByTestId("gelir-satiri")).toHaveLength(1);
  });
  it("AC-17 / AC-25 / C3: kayıtsız veride gelir bölümü boş dizi; tür Ayarlar › Giderler › Gelir Türleri'nden eklenir ve gövdeye girer", async () => {
    const { kayitlar } = await baslat();
    menu("Giderler");
    fireEvent.click(screen.getByRole("radio", { name: "Diğer Gelirler" }));
    expect(screen.getByTestId("gelir-tur-yok")).toBeTruthy();
    menu("Ayarlar");
    if (!screen.queryByRole("button", { name: "Gelir Türleri" })) fireEvent.click(screen.getAllByRole("button", { name: /^Giderler/ }).find(b => !b.closest("nav")));
    fireEvent.click(screen.getByRole("button", { name: "Gelir Türleri" }));
    fireEvent.change(screen.getByLabelText("Yeni gelir türü adı"), { target: { value: "SGK teşviki" } });
    fireEvent.change(screen.getByLabelText("Yeni gelir türünün kâr zarar satırı"), { target: { value: "sgkTesvik" } });
    fireEvent.click(screen.getByText("Ekle"));
    await waitFor(() => expect(kayitlar.some(k => k.gelirTurleri?.length === 1)).toBe(true));
    const k = kayitlar.at(-1);
    expect(k.digerGelirler).toEqual([]);
    expect(k.gelirTurleri[0]).toMatchObject({ ad: "SGK teşviki", karZararSatiri: "sgkTesvik" });
  });
  it("AC-20: otuz günden eski çöpteki gelir kaydı yüklemede temizlenir, yenisi kalır", async () => {
    const eski = { id: 921, tarih: "2026-01-01", turId: 901, tutar: 1, deletedAt: "2020-01-01T00:00:00.000Z" };
    const yeni = { id: 922, tarih: "2026-01-02", turId: 901, tutar: 1, deletedAt: new Date().toISOString() };
    const { kayitlar } = await baslat({ yukleme: { gelirTurleri: TURLER, digerGelirler: [eski, yeni] } });
    menu("Giderler");
    fireEvent.click(screen.getByRole("radio", { name: "Diğer Gelirler" }));
    fireEvent.click(screen.getByTestId("yeni-gelir"));
    const f = within(screen.getByTestId("gelir-formu"));
    fireEvent.change(f.getByLabelText("Gelir türü"), { target: { value: "902" } });
    fireEvent.change(f.getByLabelText("Gelir tutarı"), { target: { value: "10" } });
    fireEvent.click(screen.getByTestId("gelir-kaydet"));
    await waitFor(() => expect(kayitlar.some(k => k.digerGelirler?.length === 2)).toBe(true));
    expect(kayitlar.at(-1).digerGelirler.map(x => x.id)).not.toContain(921);
    expect(kayitlar.at(-1).digerGelirler.map(x => x.id)).toContain(922);
  });
  it("AC-10 / AC-26: Finans kartı ve Kâr ve Vergi'nin SGK teşviki satırı aynı kayıtlardan", async () => {
    const ay = bugunAy();
    await baslat({ yukleme: { gelirTurleri: TURLER, digerGelirler: [{ id: 930, tarih: `${ay}-01`, turId: 901, tutar: 2500 }],
      vergiDonemleri: [{ id: 940, tur: "yillik", baslangicAy: `${ay.slice(0, 4)}-01`, bitisAy: `${ay.slice(0, 4)}-12` }] } });
    menu("Finans");
    fireEvent.click(screen.getByTitle("Tutarları göster"));
    expect(screen.getByTestId("finans-diger-gelir").textContent).toMatch(/2\.500/);
    menu("Kâr ve Vergi");
    await waitFor(() => expect(screen.getByTestId("kz-satir-sgkTesvik").textContent).toMatch(/2\.500/));
  });
});

describe("Spec 0170: yedek (AC-18)", () => {
  it("AC-18: yedek iki bölümü taşır; Giderler paketiyle geri yüklenince iki bölüm yazılır", async () => {
    window.appMail = { getConfigForBackup: () => Promise.resolve(null), getAllLog: () => Promise.resolve([]) };
    let yazilan = null;
    window.crmStorage = { backup: vi.fn((d) => { yazilan = d; return Promise.resolve(true); }), autoBackupPasswordStatus: () => Promise.resolve({ set: false, canEncrypt: true }) };
    const GELIR = [{ id: 950, tarih: "2026-09-01", turId: 901, tutar: 10 }];
    const p = { customers: [], services: [], dealers: [], stock: [], customModels: [], standardModels: [], factory: {}, kalipDefs: [], notes: [], parts: [],
      partSales: [], payments: [], teklifler: [], faturalar: [], partStock: [], partStockLog: [], uretimFormlari: [], gorusmeler: [],
      setCustomers: vi.fn(), setServices: vi.fn(), setDealers: vi.fn(), setStock: vi.fn(), setCustomModels: vi.fn(), setStandardModels: vi.fn(),
      setFactory: vi.fn(), setKalipDefs: vi.fn(), setNotes: vi.fn(), setParts: vi.fn(), setPartSales: vi.fn(), setPayments: vi.fn(),
      giderler: [], setGiderler: vi.fn(), giderTurleri: [], setGiderTurleri: vi.fn(), hesapHareketleri: [], setHesapHareketleri: vi.fn(), cekler: [], setCekler: vi.fn(),
      digerGelirler: GELIR, setDigerGelirler: vi.fn(), gelirTurleri: TURLER, setGelirTurleri: vi.fn(),
      version: "3.41.0", appSettings: {}, setAppSettings: vi.fn(), flash: vi.fn() };
    render(<SettingsBackup {...p} giderYetki giderVeriYetki />);
    fireEvent.click(screen.getByRole("button", { name: /Yedek Al/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Şifresiz Kaydet/ }));
    await waitFor(() => expect(yazilan).toBeTruthy());
    expect(yazilan.digerGelirler).toEqual(GELIR);
    expect(yazilan.gelirTurleri).toEqual(TURLER);
    window.crmStorage.restore = () => Promise.resolve(structuredClone({ ...yazilan, digerGelirler: [{ ...GELIR[0], tutar: 99 }] }));
    fireEvent.click(screen.getByRole("button", { name: /Yedekten Geri Yükle/ }));
    await screen.findByText(/Geri yüklenecek bölümler/);
    fireEvent.click(screen.getByRole("button", { name: /Evet, Geri Yükle/ }));
    await waitFor(() => expect(p.setDigerGelirler).toHaveBeenCalledWith([{ ...GELIR[0], tutar: 99 }]));
    expect(p.setGelirTurleri).toHaveBeenCalledWith(TURLER);
  });
});
