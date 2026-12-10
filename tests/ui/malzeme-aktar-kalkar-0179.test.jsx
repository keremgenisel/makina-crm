// @vitest-environment jsdom
// Spec 0179: gerçek Ayarlar. Veri Yönetimi menüsünde kalan altı giriş ve sırası (AC-1, AC-21); parça kartı ve model kartı kayıt
// gövdesini değiştirmeden çalışır (AC-13: araç kalktı, ürettiği parça, malzeme kalemi ve kit satırları dokunulmadan durur).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { useState } from "react";
import { Settings } from "../../src/components/Settings";
import { MALZEMELER } from "../fixtures/0135-veri.js";

vi.mock("../../src/lib/audit", async (orig) => ({ ...(await orig()), logAction: () => {} }));
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-10T10:00:00")); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

// Araçla üretilmiş parçanın biçimi: tek malzeme kalemi, model işareti ve kit satırı (spec 0139 B-R2).
const PARCALAR = [
  { id: 90, ad: "Kesme mili (AK100)", models: ["AK100"], maliyetKalemleri: [{ tur: "malzeme", malzemeId: 501, bicim: "mil", cap: 30, boy: 120, adet: 2 }] },
  { id: 91, ad: "Pim", models: ["AK100"], maliyet: 12 },
];
const MODELLER = [{ model: "AK100", defaultParcalar: [{ partId: 90, ad: "Kesme mili (AK100)", miktar: 1.5 }, { partId: 91, ad: "Pim", miktar: 4 }] }];
const BASE = {
  customers: [], services: [], dealers: [], stock: [], setStock: vi.fn(), setCustomers: vi.fn(), setServices: vi.fn(), setDealers: vi.fn(),
  version: "3.65.0", setAppSettings: vi.fn(), factory: { name: "Altuntaş" }, setFactory: vi.fn(), kalipDefs: [], setKalipDefs: vi.fn(),
  calisanlar: [], setCalisanlar: vi.fn(), partTypeDefs: [], setPartTypeDefs: vi.fn(), onInitialTabConsumed: vi.fn(), aktifKullanici: "kerem",
  customModels: [], setCustomModels: vi.fn(), rawCustomModels: [], setTedarikciler: vi.fn(), tedarikciler: [], giderYetki: true,
};
let durum;
function Ayar({ tab }) {
  const [parts, setParts] = useState(structuredClone(PARCALAR));
  const [std, setStd] = useState(structuredClone(MODELLER));
  durum = { parts, std };
  return <Settings {...BASE} appSettings={{}} initialTab={tab} parts={parts} setParts={setParts} rawParts={parts}
    standardModels={std} setStandardModels={setStd} malzemeler={MALZEMELER} />;
}

describe("Spec 0179: Veri Yönetimi menüsü", () => {
  it("AC-1 / AC-21: Veri Yönetimi'nde 'Malzeme Listesinden Aktar' yok; altı giriş bugünkü sırasıyla", () => {
    render(<Ayar tab="backup" />);
    const baslik = screen.getByText("Veri Yönetimi").closest("button");
    const girisler = [...baslik.parentElement.querySelectorAll(":scope > button")].slice(1).map(b => b.textContent.trim());
    expect(girisler).toEqual(["Yedekleme", "Dışa Aktar", "İçe Aktar", "Resim Optimize", "Çöp Kutusu", "Sahipsiz Kayıtlar"]);
    expect(screen.queryByText(/Malzeme Listesinden/)).toBeNull();
  });
});

describe("Spec 0179: veri korunur (AC-13)", () => {
  it("AC-13: araçla üretilmiş parçanın kartı açılıp dokunulmadan kaydedilince kayıt ve kit değişmez", () => {
    render(<Ayar tab="yedekparca" />);
    const satir = screen.getAllByText("Kesme mili (AK100)").map(e => e.closest("tr")).find(Boolean);
    fireEvent.click(within(satir).getByTitle("Düzenle"));
    fireEvent.click(screen.getByRole("button", { name: /^Kaydet$/ }));
    expect(durum.parts.find(p => p.id === 90)).toEqual(PARCALAR[0]);
    expect(durum.parts.find(p => p.id === 91)).toEqual(PARCALAR[1]);
    expect(durum.std).toEqual(MODELLER);
  });
  it("AC-13 / AC-19: model kartı açılıp dokunulmadan kaydedilince kit satırları (ondalık adet dahil) değişmez", () => {
    render(<Ayar tab="models" />);
    const satir = screen.getAllByText("AK100").map(e => e.closest("tr")).find(Boolean);
    fireEvent.click(within(satir).getByTitle("Düzenle"));
    fireEvent.click(screen.getByRole("button", { name: /Kaydet/ }));
    expect(durum.std[0].defaultParcalar).toEqual(MODELLER[0].defaultParcalar);
    expect(durum.parts).toEqual(PARCALAR);
  });
});
