// @vitest-environment jsdom
// Spec 0165: müşteri listesi satış tipi süzgeci, gerçek Customers ekranı. Çubuk, kapı, süzme, sayılar, sayfa, sıra, gruplu görünüm,
// boş durum. Sekme dönüşü ve kayıt gövdesi tests/ui/satis-tipi-suzgeci-0165-app.test.jsx'te.
import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { Customers } from "../../src/components/Customers";
import { MUSTERILER, ODEMELER } from "../fixtures/0165-veri";

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-03T10:00:00") }); });
afterAll(() => vi.useRealTimers());
afterEach(cleanup);

const ciz = (ek = {}) => render(<Customers customers={MUSTERILER} setCustomers={vi.fn()} partSales={[]} services={[]} payments={ODEMELER} dealers={[]} {...ek} />);
const tipGrup = () => screen.queryByRole("group", { name: "Satış tipi süzgeci" });
const birinci = () => screen.getByRole("group", { name: "Müşteri süzgeci" });
const adlar = (g) => within(g).getAllByRole("button").map(b => b.getAttribute("aria-label"));
const tikla = (g, bas) => fireEvent.click(within(g).getAllByRole("button").find(b => b.getAttribute("aria-label").startsWith(bas + " (")));
const satirAdlari = () => [...document.querySelectorAll("tbody tr")].map(tr => tr.querySelector("td:nth-child(2)").textContent.replace(/\d+ makina$/, "").trim()); // "2 makina" firma rozeti ayıklanır
const tumSayfalar = () => {
  const ilk = satirAdlari();
  const iki = screen.queryByRole("button", { name: "2" });
  if (!iki) return ilk;
  fireEvent.click(iki); const ikinci = satirAdlari(); fireEvent.click(screen.getByRole("button", { name: "1" }));
  return [...ilk, ...ikinci];
};

describe("Spec 0165: çubuk ve kapı (AC-1–AC-5, AC-13, AC-17)", () => {
  it("AC-1 / AC-2 / AC-4 / AC-5 / AC-13: ayrı grup, ilk seçenek 'Tüm tipler' ve seçili, altı tip rozetli", () => {
    ciz();
    expect(tipGrup()).not.toBe(birinci());
    expect(adlar(tipGrup())).toEqual(["Tüm tipler (16)", "Faturalı Yurtiçi (5)", "Faturalı Yurtdışı (2)", "Faturasız Yurtiçi (5)",
      "Faturasız Yurtdışı (0)", "İhraç Kayıtlı (1)", "KDV İstisnalı (3)"]);
    expect(within(tipGrup()).getAllByRole("button")[0].getAttribute("aria-pressed")).toBe("true");
    // Karar 1: iki çubukta aynı erişilebilir ad yok.
    const hepsi = [...adlar(birinci()), ...adlar(tipGrup())];
    expect(new Set(hepsi).size).toBe(hepsi.length);
  });
  it("AC-3: Bayiler (isCustomer=false) listesinde çubuk çizilmez", () => {
    ciz({ isCustomer: false });
    expect(tipGrup()).toBeNull();
  });
  it("AC-17: sıfırlı seçenek çizilir ve tıklanabilir; tıklanınca boş durum (AC-23)", () => {
    ciz();
    tikla(tipGrup(), "Faturasız Yurtdışı");
    expect(within(tipGrup()).getByRole("button", { name: "Faturasız Yurtdışı (0)" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("bos-musteriler")).toBeTruthy();
    expect(document.querySelector("table")).toBeNull();
  });
});

describe("Spec 0165: süzme (AC-6–AC-12)", () => {
  it("AC-6: Faturasız Yurtiçi yalnız o tipteki kayıtlar (eski 'Faturasız' değeri de)", () => {
    ciz(); tikla(tipGrup(), "Faturasız Yurtiçi");
    expect(tumSayfalar().sort()).toEqual(["Alfa Gıda", "Beta Gıda", "Gama Makine", "Lambda Et", "Omikron Gıda"]);
  });
  it("AC-7: İhraç Kayıtlı yalnız ihraç işaretli (iki işaretli kayıt istisnadır, girmez)", () => {
    ciz(); tikla(tipGrup(), "İhraç Kayıtlı");
    expect(tumSayfalar()).toEqual(["Epsilon Gıda"]);
  });
  it("AC-8: KDV İstisnalı yalnız istisna işaretli; ihraç ve sıradan faturalı yurtiçi düşer", () => {
    ciz(); tikla(tipGrup(), "KDV İstisnalı");
    expect(tumSayfalar().sort()).toEqual(["Iota Kasap", "Xi Kebap", "Zeta Lokanta"]);
  });
  it("AC-9: tipi girilmemiş ve tanınmayan tipli eski kayıt Faturalı Yurtiçi'de", () => {
    ciz(); tikla(tipGrup(), "Faturalı Yurtiçi");
    expect(tumSayfalar().sort()).toEqual(["Alfa Gıda", "Eta Döner", "Kappa Köfte", "Mu Pide", "Teta Gıda"]);
  });
  it("AC-10: Tüm tipler süzmez", () => {
    ciz(); tikla(tipGrup(), "KDV İstisnalı"); tikla(tipGrup(), "Tüm tipler");
    expect(tumSayfalar()).toHaveLength(16);
  });
  it("AC-11: birinci süzgeçle birlikte (Garantisi Bitenler + Faturasız Yurtiçi)", () => {
    ciz(); tikla(birinci(), "Garantisi Bitenler"); tikla(tipGrup(), "Faturasız Yurtiçi");
    expect(tumSayfalar().sort()).toEqual(["Gama Makine", "Lambda Et"]);
  });
  it("AC-12: aramayla birlikte", () => {
    ciz();
    fireEvent.change(screen.getByPlaceholderText(/ara/i), { target: { value: "Gıda" } });
    tikla(tipGrup(), "Faturasız Yurtiçi");
    expect(tumSayfalar().sort()).toEqual(["Alfa Gıda", "Beta Gıda", "Omikron Gıda"]);
  });
});

describe("Spec 0165: sayılar (AC-14–AC-18)", () => {
  it("AC-14 / AC-15: Tüm tipler sayısı birinci süzgeçten geçenler; Garantisi Bitenler iken tip sayıları yalnız onları sayar", () => {
    ciz(); tikla(birinci(), "Garantisi Bitenler");
    expect(adlar(tipGrup())).toEqual(["Tüm tipler (5)", "Faturalı Yurtiçi (0)", "Faturalı Yurtdışı (0)", "Faturasız Yurtiçi (2)",
      "Faturasız Yurtdışı (0)", "İhraç Kayıtlı (0)", "KDV İstisnalı (3)"]);
  });
  it("AC-16: tip seçimi birinci süzgecin sayılarını değiştirmez", () => {
    ciz(); const once = adlar(birinci());
    tikla(tipGrup(), "KDV İstisnalı");
    expect(adlar(birinci())).toEqual(once);
  });
  it("AC-18: arama doluyken tip sayıları aranan kümeden", () => {
    ciz();
    fireEvent.change(screen.getByPlaceholderText(/ara/i), { target: { value: "Gıda" } });
    expect(adlar(tipGrup())).toEqual(["Tüm tipler (6)", "Faturalı Yurtiçi (2)", "Faturalı Yurtdışı (0)", "Faturasız Yurtiçi (3)",
      "Faturasız Yurtdışı (0)", "İhraç Kayıtlı (1)", "KDV İstisnalı (0)"]);
  });
});

describe("Spec 0165: liste davranışı (AC-19–AC-23)", () => {
  it("AC-19: ikinci sayfadayken süzgeç değişince ilk sayfa", () => {
    ciz(); fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(document.querySelector(".page-num--active")?.textContent).toBe("2");
    tikla(tipGrup(), "Faturalı Yurtiçi");
    tikla(tipGrup(), "Tüm tipler");
    expect(document.querySelector(".page-num--active")?.textContent).toBe("1");
  });
  it("AC-20: sıralama süzgeçten sonra bugünkü kuralla (Satın Alan başlığı)", () => {
    ciz(); fireEvent.click(screen.getByText("Satın Alan"));
    tikla(tipGrup(), "Faturasız Yurtiçi");
    const s = satirAdlari();
    expect(s).toHaveLength(5);
    // Ad sütununa göre sıralı (yön ilk tıklamanın kuralıyla; ikisinden biri).
    const artan = [...s].sort((a, b) => a.localeCompare(b, "tr")).join("|"), azalan = [...s].sort((a, b) => b.localeCompare(a, "tr")).join("|");
    expect([artan, azalan]).toContain(s.join("|"));
  });
  it("AC-21 / AC-22: gruplu görünümde seçilen tipte makinası olan firma tek satır; detayda firmanın bütün makinaları", () => {
    ciz(); fireEvent.click(screen.getByText("Firmaya Göre Grupla"));
    tikla(tipGrup(), "Faturasız Yurtiçi");
    expect(satirAdlari().filter(a => a === "Alfa Gıda")).toHaveLength(1);
    tikla(tipGrup(), "Faturalı Yurtiçi");
    expect(satirAdlari().filter(a => a === "Alfa Gıda")).toHaveLength(1);
    fireEvent.click(screen.getAllByTitle("Tüm bilgileri görüntüle").find(td => td.textContent.startsWith("Alfa Gıda")));
    expect(screen.getByText("Bu Firmanın Makinaları (2)")).toBeTruthy();
  });
});

describe("Spec 0165 triyaj", () => {
  // Bulgu 1: gerçek App'teki gibi KARARLI prop'lar (her çizimde yeni `[]` verilmez); sayılar arama, birinci süzgeç ve gün
  // dönümüyle güncellenir. Elle bağımlılık listeli bir memo bunlardan birini kaçırırsa bayat sayı verirdi.
  const KARARLI = { partSales: [], services: [], dealers: [], uretimFormlari: [], yedekParcaSatislar: [], payments: ODEMELER, setCustomers: () => {} };
  const tipAdlari = () => adlar(tipGrup());
  it("bulgu 1: kararlı prop'larla arama ve birinci süzgeç değişince tip sayıları güncellenir", () => {
    render(<Customers customers={MUSTERILER} {...KARARLI} />);
    fireEvent.change(screen.getByPlaceholderText(/ara/i), { target: { value: "Gıda" } });
    expect(tipAdlari()).toEqual(["Tüm tipler (6)", "Faturalı Yurtiçi (2)", "Faturalı Yurtdışı (0)", "Faturasız Yurtiçi (3)",
      "Faturasız Yurtdışı (0)", "İhraç Kayıtlı (1)", "KDV İstisnalı (0)"]);
    fireEvent.change(screen.getByPlaceholderText(/ara/i), { target: { value: "" } });
    tikla(birinci(), "Garantisi Bitenler");
    // "Tüm tipler" sayısı `oncesi.length`'tir; bayatlığı yalnız tip sayıları gösterir, o yüzden hepsi iddia edilir.
    expect(tipAdlari()).toEqual(["Tüm tipler (5)", "Faturalı Yurtiçi (0)", "Faturalı Yurtdışı (0)", "Faturasız Yurtiçi (2)",
      "Faturasız Yurtdışı (0)", "İhraç Kayıtlı (0)", "KDV İstisnalı (3)"]);
  });
  it("bulgu 1: gün dönümünde (prop'lar aynı) garanti süzgecinin tip sayıları yeni günle sayılır", () => {
    const veri = [...MUSTERILER, { id: 30, name: "Yarın Biten", model: "AK100", serialNo: "S30", currency: "TRY", installDate: "2025-01-01",
      faturali: "Faturasız Yurtiçi", warrantyEnd: "2026-12-04" }];
    const odeme = [...ODEMELER, { id: 930, customerId: 30, tarih: "2026-01-10", tutar: 999999, currency: "TRY", yontem: "Nakit" }];
    const props = { ...KARARLI, customers: veri, payments: odeme };
    const { rerender } = render(<Customers {...props} />);
    tikla(birinci(), "Garantisi Bitenler");
    expect(tipAdlari()[0]).toBe("Tüm tipler (5)");
    vi.setSystemTime(new Date("2026-12-05T10:00:00"));
    rerender(<Customers {...props} />);
    expect(tipAdlari()).toEqual(["Tüm tipler (6)", "Faturalı Yurtiçi (0)", "Faturalı Yurtdışı (0)", "Faturasız Yurtiçi (3)",
      "Faturasız Yurtdışı (0)", "İhraç Kayıtlı (0)", "KDV İstisnalı (3)"]);
    expect(adlar(birinci())).toContain("Garantisi Bitenler (6)");
    vi.setSystemTime(new Date("2026-12-03T10:00:00"));
  });
  it("bulgu 2: Bayiler'de (isCustomer=false) çubuk yok ve süzme uygulanmaz; bütün kayıtlar listede", () => {
    ciz({ isCustomer: false });
    expect(tipGrup()).toBeNull();
    expect(tumSayfalar()).toHaveLength(16);
  });
});
