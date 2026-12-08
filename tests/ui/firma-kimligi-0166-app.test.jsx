// @vitest-environment jsdom
// Spec 0166: gerçek App. Kaydedilen gövdede kimlik geçmişi (AC-1, AC-8, Karar 33), ölü ad geçmişinin yükleme yolunda saklı adları
// yeniden yazmaması (AC-44, R18) ve sandık etiketinin göndereni (AC-15).
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { KIMLIK_EKLE_DUGMESI } from "../../src/lib/firmaKimligi";
const { default: App } = await import("../../src/App");

afterEach(() => { cleanup(); delete window.crmStorage; delete window.appServer; vi.unstubAllGlobals(); localStorage.clear(); });

const LTD = { from: "2027-01-01", unvan: "Altuntaş Makina Sanayi Ltd. Şti.", tur: "ltd" };
const veri = (factory) => ({
  customers: [{ id: 1, name: "Kutu Gıda", model: "AK100", serialNo: "S1", installDate: "2026-06-10", currency: "TRY", faturali: "Faturalı Yurtiçi",
    satisYapan: "Eski Ad", prevOwners: [{ satisYapan: "Eski Ad" }], kaliplar: [] }],
  services: [{ id: 5, customerId: 1, date: "2026-07-01", type: "Garanti Dışı", islemFirma: "Eski Ad" }],
  standardModels: [{ model: "AK100" }],
  factory,
  appSettings: {},
});
const ac = async (factory) => {
  const kayitlar = [];
  window.crmStorage = { load: vi.fn(async () => structuredClone(veri(factory))), save: vi.fn(async (d) => { kayitlar.push(structuredClone(d)); return true; }), getVersion: vi.fn(async () => 1) };
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
  render(<App />);
  await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
  await new Promise(r => setTimeout(r, 800));
  return kayitlar;
};
const firmaAc = () => {
  fireEvent.click(screen.getAllByText("Ayarlar").find(e => e.closest("nav")));
  fireEvent.click(screen.getAllByText("Firma").filter(e => !e.closest("nav"))[0]);
  fireEvent.click(screen.getAllByText("Firma Bilgileri").filter(e => !e.closest("nav"))[0]);
};
const sonGovde = (k) => JSON.parse(JSON.stringify(k.at(-1)));

describe("Spec 0166: gerçek App", () => {
  it("AC-1 / AC-18: Ayarlar'dan eklenen kimlik satırı kayıt gövdesine yazılır; silinince gövdede anahtar yok (AC-8)", async () => {
    const kayitlar = await ac({ name: "Altuntaş Makina", evrakFirmaAdi: "Altuntaş Makina Sanayi" });
    firmaAc();
    const b = screen.getByTestId("firma-kimligi");
    fireEvent.click(within(b).getByRole("button", { name: new RegExp(KIMLIK_EKLE_DUGMESI) }));
    fireEvent.change(within(b).getByLabelText("Başlangıç Tarihi"), { target: { value: LTD.from } });
    fireEvent.change(within(b).getByLabelText("Unvan"), { target: { value: LTD.unvan } });
    fireEvent.change(within(b).getByLabelText("Şirket Türü"), { target: { value: LTD.tur } });
    fireEvent.click(screen.getByTestId("kimlik-kaydet"));
    await waitFor(() => expect(kayitlar.some(d => d.factory?.kimlikGecmisi?.length === 1)).toBe(true));
    expect(sonGovde(kayitlar).factory.kimlikGecmisi).toEqual([LTD]);
    expect(sonGovde(kayitlar).factory.name).toBe("Altuntaş Makina"); // C9: atıf anahtarı değişmez
    const n = kayitlar.length;
    fireEvent.click(screen.getByRole("button", { name: "01.01.2027 kimlik satırını sil" }));
    fireEvent.click(screen.getByRole("button", { name: /Evet, Sil/ }));
    await waitFor(() => expect(kayitlar.length).toBeGreaterThan(n));
    expect("kimlikGecmisi" in sonGovde(kayitlar).factory).toBe(false);
  });
  it("AC-44 / R18: yüklenen firmada eski bir prevNames dizisi olsa da saklı adlar yeniden yazılmaz", async () => {
    const kayitlar = await ac({ name: "Yeni Ad", prevNames: ["Eski Ad"] });
    firmaAc();
    fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ }).at(-1));
    await waitFor(() => expect(kayitlar.length).toBeGreaterThan(0));
    const g = sonGovde(kayitlar);
    expect(g.customers[0].satisYapan).toBe("Eski Ad");
    expect(g.customers[0].prevOwners[0].satisYapan).toBe("Eski Ad");
    expect(g.services[0].islemFirma).toBe("Eski Ad");
  });
  // Karar 33: başka bilgisayar listeyi boşaltınca okunan gövdede anahtar yoktur; yayılım bellekteki eski listeyi korursa sonraki
  // kayıt onu geri yazardı. Sunucu PC'nin veri değişti itmesiyle yeniden yükleme ölçülür (0091 triyaj emsali).
  it("Karar 33 / AC-43: listeyi taşıyan yüklemeden sonra anahtarsız yenileme listeyi kaldırır; sonraki kayıtta anahtar yok", async () => {
    let itme = null;
    window.appServer = new Proxy({ onDataChanged: (cb) => { itme = cb; return () => {}; } },
      { get: (o, k) => o[k] ?? (String(k).startsWith("on") ? () => () => {} : async () => null) });
    const kayitlar = [];
    const yuklemeler = [{ name: "Altuntaş Makina", kimlikGecmisi: [LTD] }, { name: "Altuntaş Makina" }];
    let i = 0;
    window.crmStorage = { load: vi.fn(async () => structuredClone(veri(yuklemeler[Math.min(i++, 1)]))), save: vi.fn(async (d) => { kayitlar.push(structuredClone(d)); return true; }),
      getVersion: vi.fn(async () => 1) };
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("test: ağ yok"))));
    render(<App />);
    await waitFor(() => expect(screen.getAllByText("Anasayfa").length).toBeGreaterThan(0));
    await new Promise(r => setTimeout(r, 800));
    firmaAc();
    expect(screen.getAllByTestId("kimlik-satiri")).toHaveLength(1);
    expect(typeof itme).toBe("function");
    await itme();
    await waitFor(() => expect(screen.queryAllByTestId("kimlik-satiri")).toHaveLength(0));
    await new Promise(r => setTimeout(r, 800));
    fireEvent.click(screen.getAllByRole("button", { name: /^Firma Bilgileri/ }).find(b => b.hasAttribute("aria-expanded")));
    fireEvent.change(screen.getByPlaceholderText("0212 493 35 86"), { target: { value: "0332" } });
    fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ }).at(-1));
    await waitFor(() => expect(kayitlar.some(k => k.factory?.phone === "0332")).toBe(true));
    expect("kimlikGecmisi" in sonGovde(kayitlar.filter(k => k.factory?.phone === "0332")).factory).toBe(false);
  });
  it("AC-15: sandık etiketinin göndereni bugünün kimliği", async () => {
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2027-02-01T10:00:00"));
    try {
      await ac({ name: "Altuntaş Makina", evrakFirmaAdi: "Altuntaş Makina Sanayi", kimlikGecmisi: [LTD] });
      fireEvent.click(screen.getAllByText("Müşteriler").find(e => e.closest("nav")));
      fireEvent.click(screen.getByText("Kutu Gıda"));
      fireEvent.click(await screen.findByRole("button", { name: /Sandık Etiket/ }));
      expect(screen.getAllByDisplayValue(LTD.unvan).length).toBeGreaterThan(0);
      expect(screen.queryByDisplayValue("Altuntaş Makina Sanayi")).toBeNull();
    } finally { vi.useRealTimers(); }
  });
});
