// @vitest-environment jsdom
// Spec 0186 ekran kriterleri: gerçek `Customers` (pil, birinci çubuktaki süzgeç, sayı, sayfa, satış tipiyle kesişim, gruplu görünüm,
// eşik temizlenince "Hepsi") ve Ayarlar › Müşteri Görünümü'nün gerçek paneli (`SettingsMusteri`: kart, ay alanı, kayıt, doğrulama).
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { Customers } from "../../src/components/Customers";
import { SettingsMusteri } from "../../src/components/settings/SettingsMusteri";
import { ESIK_AY_GECERSIZ, ESIK_KART_BASLIGI, ESIK_ALAN_ETIKETI, ESIK_KAPALI_IPUCU } from "../../src/lib/faturaTarihi";
import { MUSTERILER, IADELER, ESIK, SABIT_AN, EKSIK_IDLER } from "../fixtures/0186-veri";

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const PIL = "FATURA TARİHİ GİRİLMEDİ";
const ETIKET = "Fatura Tarihi Girilmemiş";
const ad = (id) => MUSTERILER.find(c => c.id === id).name;
const EKSIK_ADLAR = EKSIK_IDLER.map(ad);

const ciz = (o = {}) => {
  const { customers = MUSTERILER, isCustomer = true } = o;
  const appSettings = "appSettings" in o ? o.appSettings : { faturaTarihiEsikAy: ESIK };
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(SABIT_AN) });
  const props = { customers, setCustomers: vi.fn(), partSales: [], services: [], payments: [], dealers: [], iadeler: IADELER, isCustomer };
  const r = render(<Customers {...props} appSettings={appSettings} />);
  return { ...r, yeniden: (o) => r.rerender(<Customers {...props} appSettings={o} />) };
};
const cubuk = () => screen.getByRole("group", { name: "Müşteri süzgeci" });
const secenek = () => within(cubuk()).queryAllByRole("button").find(b => (b.getAttribute("aria-label") || "").startsWith(ETIKET));
const satirlar = () => [...document.querySelectorAll("tbody tr")];
const satir = (isim) => satirlar().find(tr => tr.textContent.includes(isim));
const gorunenAdlar = () => satirlar().map(tr => MUSTERILER.find(c => tr.textContent.includes(c.name))?.name).filter(Boolean);

describe("Spec 0186: Müşteriler listesi", () => {
  it("AC-6: eşikten sonra satılmış, faturalı ve fatura tarihi boş müşterinin satırında pil var", () => {
    ciz();
    expect(satir("Eksik Gıda").textContent).toContain(PIL);
  });
  it("AC-7: birinci çubuktaki yeni seçenek o müşteriyi süzer, sayısı onu içerir", () => {
    ciz();
    expect(secenek().getAttribute("aria-label")).toBe(`${ETIKET} (${EKSIK_IDLER.length})`);
    fireEvent.click(secenek());
    expect(gorunenAdlar().sort()).toEqual([...EKSIK_ADLAR].sort());
  });
  it("AC-8 / AC-9 / AC-10 / AC-11 / AC-12 / AC-23: girili, eşikten önce, faturasız, tarihsiz, iadeli ve devir satırlarında pil yok, süzgece girmez", () => {
    ciz();
    for (const id of [202, 203, 204, 205, 206, 207]) expect(satir(ad(id))?.textContent || "", ad(id)).not.toContain(PIL);
    expect(satir(ad(206)).textContent).toContain("İADE EDİLDİ");
    fireEvent.click(secenek());
    for (const id of [202, 203, 204, 205, 206, 207]) expect(gorunenAdlar(), ad(id)).not.toContain(ad(id));
  });
  it("AC-13: eşik boşken (ya da geçersizken) pil çizilmez, seçenek yok", () => {
    for (const appSettings of [{}, undefined, { faturaTarihiEsikAy: "" }, { faturaTarihiEsikAy: "2026-13" }]) {
      ciz({ appSettings });
      expect(secenek(), JSON.stringify(appSettings)).toBeUndefined();
      expect(document.body.textContent).not.toContain(PIL);
      cleanup();
    }
  });
  it("AC-14: Bayiler kipinde (isCustomer=false) seçenek yok", () => {
    ciz({ isCustomer: false });
    expect(secenek()).toBeUndefined();
    expect(document.body.textContent).not.toContain(PIL);
  });
  it("AC-15: seçilince sayfa 1'e döner; satış tipi süzgeciyle birlikte çalışır", () => {
    const ek = Array.from({ length: 14 }, (_, i) => ({ ...MUSTERILER[1], id: 300 + i, name: `Dolgu ${i}`, serialNo: `D-${i}` }));
    ciz({ customers: [...MUSTERILER, ...ek] });
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(gorunenAdlar().length).toBeGreaterThan(0);
    fireEvent.click(secenek());
    expect(gorunenAdlar().sort()).toEqual([...EKSIK_ADLAR].sort());
    fireEvent.click(within(screen.getByRole("group", { name: "Satış tipi süzgeci" })).getAllByRole("button").find(b => (b.getAttribute("aria-label") || b.textContent).startsWith("İhraç Kayıtlı")));
    expect(gorunenAdlar()).toEqual(["İhraç Gıda"]);
  });
  it("AC-16: sayı aramadan ve öteki süzgeçlerden etkilenmez", () => {
    ciz();
    const ilk = secenek().getAttribute("aria-label");
    fireEvent.change(screen.getByPlaceholderText(/ara/i), { target: { value: "Girili" } });
    expect(secenek().getAttribute("aria-label")).toBe(ilk);
    fireEvent.click(within(cubuk()).getAllByRole("button").find(b => (b.getAttribute("aria-label") || "").startsWith("Garantisi Devam Eden")));
    expect(secenek().getAttribute("aria-label")).toBe(ilk);
  });
  it("AC-24 / R12/2: seçiliyken eşik temizlenirse süzgeç Hepsi'ne döner, liste boş kalmaz", () => {
    const { yeniden } = ciz();
    fireEvent.click(secenek());
    expect(secenek().getAttribute("aria-pressed")).toBe("true");
    yeniden({});
    expect(secenek()).toBeUndefined();
    const hepsi = within(cubuk()).getAllByRole("button").find(b => (b.getAttribute("aria-label") || "").startsWith("Hepsi"));
    expect(hepsi.getAttribute("aria-pressed")).toBe("true");
    expect(gorunenAdlar().length).toBe(10); // ilk sayfa dolu
  });
  it("AC-25 / R11/2: gruplu görünümde sayı makina kaydı sayar, satır sayısı daha az olabilir", () => {
    const ikinci = { ...MUSTERILER[0], id: 250, serialNo: "S-250" }; // aynı firma, ikinci makina, eksik
    ciz({ customers: [...MUSTERILER, ikinci] });
    expect(secenek().getAttribute("aria-label")).toBe(`${ETIKET} (${EKSIK_IDLER.length + 1})`);
    fireEvent.click(secenek());
    fireEvent.click(screen.getByText("Firmaya Göre Grupla"));
    expect(satirlar().filter(tr => tr.textContent.includes("Eksik Gıda")).length).toBe(1);
  });
});

describe("Spec 0186: Ayarlar › Müşteri Görünümü", () => {
  const panel = (appSettings = {}) => {
    let sonuc = null;
    const setAppSettings = vi.fn((u) => { sonuc = u({ foo: 1 }); });
    const flash = vi.fn();
    render(<SettingsMusteri appSettings={appSettings} setAppSettings={setAppSettings} flash={flash} />);
    const kart = screen.getByTestId("fatura-tarihi-takibi");
    return { kart, setAppSettings, flash, sonuc: () => sonuc, kaydet: () => fireEvent.click(within(kart).getByText("Kaydet")) };
  };
  it("AC-1 / R2 / R2/2: ikinci kart 'Fatura Tarihi Takibi' ve ay alanı; birinci kart yerinde", () => {
    const { kart } = panel();
    expect(within(kart).getByText(ESIK_KART_BASLIGI)).toBeTruthy();
    expect(within(kart).getByLabelText(ESIK_ALAN_ETIKETI).getAttribute("type")).toBe("month");
    expect(screen.getByText("Müşteri Liste Sütunları")).toBeTruthy();
    expect(within(kart).getByText(ESIK_KAPALI_IPUCU)).toBeTruthy();
  });
  it("AC-2 / R1: boş kaydedilince değer undefined (anahtar silinmez, JSON'da yok)", () => {
    const p = panel({ faturaTarihiEsikAy: "2026-06" });
    fireEvent.change(within(p.kart).getByLabelText(ESIK_ALAN_ETIKETI), { target: { value: "" } });
    p.kaydet();
    expect("faturaTarihiEsikAy" in p.sonuc()).toBe(true);
    expect(p.sonuc().faturaTarihiEsikAy).toBeUndefined();
    expect(JSON.parse(JSON.stringify(p.sonuc()))).toEqual({ foo: 1 });
  });
  it("AC-3 (Karar 17): kayıtlı bozuk değer Kaydet'i engeller ve neden alanın altında yazılır", () => {
    const p = panel({ faturaTarihiEsikAy: "2026-13" });
    p.kaydet();
    expect(p.setAppSettings).not.toHaveBeenCalled();
    expect(within(p.kart).getByRole("alert").textContent).toBe(ESIK_AY_GECERSIZ);
  });
  it("AC-4: gelecek ay kaydedilir", () => {
    const p = panel();
    fireEvent.change(within(p.kart).getByLabelText(ESIK_ALAN_ETIKETI), { target: { value: "2030-01" } });
    p.kaydet();
    expect(p.sonuc()).toEqual({ foo: 1, faturaTarihiEsikAy: "2030-01" });
    expect(p.flash).toHaveBeenCalled();
  });
});
