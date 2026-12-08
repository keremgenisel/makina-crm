// @vitest-environment jsdom
// Spec 0164: gerçek App. Kaydedilen gövde (`window.crmStorage.save` yükü) üzerinden KDV istisnası işaretinin ve teşvik belgesi
// numarasının makina (iki kol) ve Extra Kalıp (alan alan form) yollarında yazılması, korunması ve silinmesi (AC-6, AC-10, AC-21,
// AC-24, AC-25, AC-50 gövde yarısı, AC-77). Saf kurallar tests/kdv-istisnasi-0164.test.js'te.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { BELGE_NO_ETIKETI } from "../../src/lib/kdvIstisnasi";
const { default: App } = await import("../../src/App");

afterEach(() => { cleanup(); delete window.crmStorage; vi.unstubAllGlobals(); localStorage.clear(); });

const FY = "Faturalı Yurtiçi";
const ISTISNA = "KDV İstisnalı";
const KI = { kdvIstisnali: true, tesvikBelgeNo: "TB-2026/123" };
const veri = () => ({
  customers: [
    { id: 1, name: "Teşvikli AŞ", model: "AK100", serialNo: "S1", installDate: "2026-09-10", currency: "TRY", faturali: FY, faturaBedeli: 200000,
      fabrikaSatisBedeli: 200000, kalanBorc: 200000, satisYapan: "Altuntaş Makina", kaliplar: [], ...KI },
    { id: 3, name: "Tevkifatlı Yemek", model: "AK100", serialNo: "S3", installDate: "2026-09-14", currency: "TRY", faturali: FY, faturaBedeli: 100000,
      fabrikaSatisBedeli: 100000, kalanBorc: 110000, satisYapan: "Altuntaş Makina", kaliplar: [], tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 },
  ],
  payments: [],
  partSales: [{ id: 21, customerId: 1, tur: "Kalıp", ad: "Hamburger", olcu: "100", tarih: "2026-09-16", ucret: 50000, currency: "TRY", faturaTipi: FY,
    odendi: false, satisFirma: "Altuntaş Makina", ...KI }],
  standardModels: [{ model: "AK100", sogutma: "", kapasite: "", kalip: "" }],
  parts: [{ id: 81, ad: "Rulman" }],
  appSettings: {},
});
const ac = async () => {
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone(veri())), save: vi.fn(async (d) => { kayitlar.push(structuredClone(d)); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  fireEvent.click(screen.getAllByText("Müşteriler").find(e => e.closest("nav")));
  return kayitlar;
};
const secici = () => screen.getAllByRole("combobox").find(s => s.options && [...s.options].some(o => o.value === "Faturasız Yurtdışı"));
const makinaDuzenle = (ad) => {
  const tr = screen.getByText(ad).closest("tr");
  fireEvent.click(within(tr).getAllByRole("button").find(b => b.querySelector("svg") && b.className.includes("ghost")));
};
const musteri = (kayitlar, id) => kayitlar.at(-1).customers.find(c => c.id === id);
const para = (etiket) => screen.getByText(etiket).closest("div").parentElement.querySelector("input");
const yeni = async (kayitlar, ad, { tip, no } = {}) => {
  fireEvent.click(screen.getByText("Yeni Müşteri"));
  fireEvent.change(screen.getByPlaceholderText("Satın alan firma / kişi"), { target: { value: ad } });
  fireEvent.change(para("Fabrika Satış Bedeli"), { target: { value: "100000" } });
  if (tip) fireEvent.change(secici(), { target: { value: tip } });
  fireEvent.change(para("Fatura Bedeli (resmi faturada yazan)"), { target: { value: "100000" } });
  if (no != null) fireEvent.change(screen.getByLabelText(BELGE_NO_ETIKETI), { target: { value: no } });
  fireEvent.click(screen.getByText("Kaydet"));
  await waitFor(() => expect(kayitlar.some(d => d.customers?.some(c => c.name === ad))).toBe(true));
  return kayitlar.at(-1).customers.find(x => x.name === ad);
};

describe("Spec 0164: gerçek App, makina (Customers'ın iki kolu)", () => {
  it("AC-6 / AC-13 / AC-24: 'KDV İstisnalı' seçilip eklenen makina Faturalı Yurtiçi + işaret + kırpılmış numarayla, kalan borç KDV'siz", async () => {
    const kayitlar = await ac();
    const c = await yeni(kayitlar, "Yeni Teşvikli", { tip: ISTISNA, no: "  TB-9  " });
    expect(c).toMatchObject({ faturali: FY, kdvIstisnali: true, tesvikBelgeNo: "TB-9", kalanBorc: 100000 });
  });
  it("AC-25 / AC-23: numara boş bırakılan istisnalı satış kaydedilir; gövdede numara anahtarı yok", async () => {
    const kayitlar = await ac();
    const c = await yeni(kayitlar, "Numarasız", { tip: ISTISNA });
    expect(c.kdvIstisnali).toBe(true);
    expect("tesvikBelgeNo" in c).toBe(false);
  });
  it("AC-50 (gövde yarısı) / C5: istisnasız eklenen makinada iki anahtar da gövdede yok", async () => {
    const kayitlar = await ac();
    const c = await yeni(kayitlar, "Sıradan Firma");
    expect(c.faturali).toBe(FY);
    for (const a of ["kdvIstisnali", "tesvikBelgeNo"]) expect(a in c, a).toBe(false);
  });
  it("AC-7 / AC-10: istisnalı makina dokunulmadan kaydedilince korunur; tip faturasıza çevrilince işaret ve numara silinir", async () => {
    const kayitlar = await ac();
    makinaDuzenle("Teşvikli AŞ");
    expect(secici().value).toBe(ISTISNA);
    fireEvent.click(screen.getByText("Kaydet"));
    await waitFor(() => expect(kayitlar.length).toBeGreaterThan(0));
    expect(musteri(kayitlar, 1)).toMatchObject({ faturali: FY, ...KI, kalanBorc: 200000 });
    makinaDuzenle("Teşvikli AŞ");
    fireEvent.change(secici(), { target: { value: "Faturasız Yurtiçi" } });
    const once = kayitlar.length;
    fireEvent.click(screen.getByText("Kaydet"));
    await waitFor(() => expect(kayitlar.length).toBeGreaterThan(once));
    const c = musteri(kayitlar, 1);
    expect(c.faturali).toBe("Faturasız Yurtiçi");
    for (const a of ["kdvIstisnali", "tesvikBelgeNo"]) expect(a in c, a).toBe(false);
  });
  it("AC-21: tevkifatlı makinada 'KDV İstisnalı' seçilince gövdede tevkifat alanları yok, işaret var", async () => {
    const kayitlar = await ac();
    makinaDuzenle("Tevkifatlı Yemek");
    fireEvent.change(secici(), { target: { value: ISTISNA } });
    fireEvent.click(screen.getByText("Kaydet"));
    await waitFor(() => expect(kayitlar.some(d => d.customers?.some(c => c.id === 3 && c.kdvIstisnali))).toBe(true));
    const c = musteri(kayitlar, 3);
    for (const a of ["tevkifatli", "tevkifatPay", "tevkifatPayda"]) expect(a in c, a).toBe(false);
    expect(c.kalanBorc).toBe(100000);
  });
});

describe("Spec 0164: gerçek App, Extra Kalıp düzenlemesi (alan alan kurulan form)", () => {
  it("AC-77 / R24: Extra Kalıp dokunulmadan kaydedilince işaret ve numara korunur", async () => {
    const kayitlar = await ac();
    fireEvent.click(screen.getByText("Teşvikli AŞ"));
    fireEvent.click((await screen.findAllByTitle("Düzenlemek için tıklayın")).find(e => /Hamburger/.test(e.textContent) || /Kalıp/.test(e.textContent)));
    fireEvent.click(screen.getByRole("button", { name: /Kaydet/ }));
    await waitFor(() => expect(kayitlar.length).toBeGreaterThan(0));
    expect(kayitlar.at(-1).partSales.find(p => p.id === 21)).toMatchObject(KI);
  });
});
