// @vitest-environment jsdom
// Spec 0166 R17, AC-14, AC-42, AC-38: eki belge olan beş e-posta şablonu belgenin tarihindeki unvanı, dışa aktarma e-postası bugünkü
// unvanı kullanır; yedekler korunur (fatura ASCII). Şablonun konusu "[{firmaAdi}]" yapılır ve e-posta penceresinin Konu alanı okunur.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, act } from "@testing-library/react";

vi.mock("../../src/components/settings/csvUtils", async (orijinal) => ({ ...(await orijinal()), xlsxToBase64: async () => "eA==" }));

import { Documents } from "../../src/components/Documents";
import { Customers } from "../../src/components/Customers";
import { UretimFormu } from "../../src/components/stock/UretimFormu";
import { SettingsExport } from "../../src/components/settings/SettingsExport";
import { FIRMA_TAM, LTD, kimlikli, CUSTOMERS, KDV } from "../fixtures/0166-veri";

beforeEach(() => { window.appMail = { send: vi.fn() }; Element.prototype.scrollIntoView = vi.fn(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-03T10:00:00")); });
afterEach(() => { cleanup(); vi.useRealTimers(); delete window.appMail; });

const ANAHTARLAR = ["teklifProforma", "teklifProformaEN", "fatura", "makinaRaporu", "makinaRaporuEN", "servisFormu", "servisFormuEN", "uretimFormu", "disaAktarim"];
const SABLON = Object.fromEntries(ANAHTARLAR.map(k => [k, { konu: "[{firmaAdi}]", metin: "m" }]));
const AYAR = { mailTemplates: SABLON, kdvRates: KDV };
const F_LTD = kimlikli(FIRMA_TAM, [LTD]);
const konu = () => screen.getByLabelText("Konu").value;

const evrak = (factory, teklifler, faturalar = []) => render(<Documents teklifler={teklifler} setTeklifler={vi.fn()} faturalar={faturalar} setFaturalar={vi.fn()}
  customers={[]} partSales={[]} allModels={[]} factory={factory} appSettings={AYAR} showToast={vi.fn()} kalipDefs={[]} parts={[]} geoData={{}}
  loadingGeo={false} serverPermissions={null} dealers={[]} yedekParcaSatislar={[]} onEvrakKaydet={vi.fn()} />);
const teklif = (id, tarih) => ({ id, type: "teklif", dil: "TR", currency: "TRY", firma: `F${id}`, tarih, no: `T-${id}`, satirlar: [], kdvOrani: "20", durum: "taslak" });

describe("Spec 0166 R17: belge e-postaları belgenin tarihindeki unvanı kullanır", () => {
  it("AC-42 (teklif): 2026 teklifi eski, 2027 teklifi yeni unvanla", () => {
    evrak(F_LTD, [teklif(1, "2026-05-04"), teklif(2, "2027-02-01")]);
    const satir = (no) => screen.getByText(no).closest("tr");
    fireEvent.click(within(satir("T-1")).getByTitle("E-posta ile Gönder"));
    expect(konu()).toBe(`[${FIRMA_TAM.evrakFirmaAdi}]`);
    cleanup();
    evrak(F_LTD, [teklif(1, "2026-05-04"), teklif(2, "2027-02-01")]);
    fireEvent.click(within(screen.getByText("T-2").closest("tr")).getByTitle("E-posta ile Gönder"));
    expect(konu()).toBe(`[${LTD.unvan}]`);
  });
  it("AC-38 / AC-42 (fatura, Karar 39): evrak unvanı, firma yokken ASCII yedek", () => {
    const fat = { id: 5, no: "INV-1", tarih: "2027-02-01", currency: "USD", firma: "ACME", satirlar: [] };
    evrak(F_LTD, [], [fat]);
    fireEvent.click(screen.getByText("Yurt Dışı Fatura"));
    fireEvent.click(within(screen.getByText("INV-1").closest("tr")).getByTitle("E-posta ile Gönder"));
    expect(konu()).toBe(`[${LTD.unvan}]`);
    cleanup();
    evrak(null, [], [fat]);
    fireEvent.click(screen.getByText("Yurt Dışı Fatura"));
    fireEvent.click(within(screen.getByText("INV-1").closest("tr")).getByTitle("E-posta ile Gönder"));
    expect(konu()).toBe("[Altuntas Makina]");
  });
  it("AC-42 (makina raporu ve servis formu): makinanın satış tarihi ve servisin tarihi", () => {
    // Triyaj (bulgu 2): saat 2027'de, yani bugünün kimliği Ltd; 2026 satışının eski unvanı yalnız satış tarihinden gelebilir.
    vi.setSystemTime(new Date("2027-02-01T10:00:00"));
    const sv = [{ id: 400, customerId: 1, date: "2027-03-01", type: "Garanti Dışı", repairPlace: "Yerinde Onarım", faturaTipi: "Faturalı Yurtiçi" }];
    render(<Customers customers={CUSTOMERS} setCustomers={vi.fn()} services={sv} setServices={vi.fn()} partSales={[]} payments={[]} dealers={[]} parts={[]}
      kdvRates={KDV} setPayments={vi.fn()} gorusmeler={[]} dosyalar={[]} initialDetailId={1} calisanlar={[]} factory={F_LTD} appSettings={AYAR} />);
    fireEvent.click(screen.getByRole("button", { name: /E-posta Gönder/ }));
    fireEvent.click(screen.getByRole("button", { name: "TR" }));
    expect(konu()).toBe(`[${FIRMA_TAM.evrakFirmaAdi}]`); // makina 2026-06-10'da satıldı
    fireEvent.click(screen.getByRole("button", { name: "İptal" }));
    fireEvent.click(screen.getByTitle("Servis Formu E-posta Gönder"));
    fireEvent.click(screen.getByRole("button", { name: "TR" }));
    expect(konu()).toBe(`[${LTD.unvan}]`); // servis 2027-03-01
  });
  it("AC-14 / AC-42 (üretim formu): formun kendi başlangıç tarihi", () => {
    const formlar = [{ id: 31, baslangicTarihi: "2027-01-05", bitisTarihi: "2027-01-20", satirlar: [], createdAt: "2027-01-05" },
      { id: 32, baslangicTarihi: "2026-10-05", bitisTarihi: "2026-10-20", satirlar: [], createdAt: "2026-10-05" }];
    render(<UretimFormu uretimFormlari={formlar} setUretimFormlari={vi.fn()} customers={[]} kalipDefs={[]} partSales={[]} showToast={vi.fn()} factory={F_LTD} appSettings={AYAR} />);
    const dugmeler = screen.getAllByTitle("E-posta ile Gönder");
    const konular = [];
    for (let i = 0; i < dugmeler.length; i++) {
      fireEvent.click(screen.getAllByTitle("E-posta ile Gönder")[i]);
      konular.push(konu());
      fireEvent.click(screen.getByRole("button", { name: "İptal" }));
    }
    expect(konular.sort()).toEqual([`[${FIRMA_TAM.evrakFirmaAdi}]`, `[${LTD.unvan}]`].sort());
  });
});

describe("Spec 0166 R17: dışa aktarma e-postası bugünkü unvan", () => {
  const ciz = () => render(<SettingsExport customers={[]} services={[]} dealers={[]} stock={[]} partSales={[]} payments={[]} notes={[]} parts={[]}
    appSettings={AYAR} factory={F_LTD} flash={vi.fn()} yedekParcaSatislar={[]} />);
  it("AC-42: 2026'da eski, 2027'de yeni unvan", async () => {
    ciz();
    fireEvent.click(screen.getByText(/^Müşteri & Servis \(/));
    await act(async () => { fireEvent.click(screen.getAllByTitle("E-posta Gönder")[0]); });
    expect(konu()).toBe(`[${FIRMA_TAM.evrakFirmaAdi}]`);
    cleanup();
    vi.setSystemTime(new Date("2027-01-02T10:00:00"));
    ciz();
    fireEvent.click(screen.getByText(/^Müşteri & Servis \(/));
    await act(async () => { fireEvent.click(screen.getAllByTitle("E-posta Gönder")[0]); });
    expect(konu()).toBe(`[${LTD.unvan}]`);
  });
});
