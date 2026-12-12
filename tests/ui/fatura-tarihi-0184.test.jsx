// @vitest-environment jsdom
// Spec 0184: fatura tarihinin ekran kriterleri. Dört satış formunda alan ve kapı (AC-1), doğrulama (AC-4), iki yönlü uyarı (AC-16,
// AC-17), Finans'ın para ve adet kümeleri (AC-12), zaman çizelgesinin ibaresi (AC-20), müşteri dışa aktarması (AC-21), borç tutarı
// gösteren ekranların ortak KDV'si (AC-28, iki dönemli oran tablosuyla).
import React from "react";
import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, act } from "@testing-library/react";

const yakalanan = vi.hoisted(() => ({ satirlar: {} }));
vi.mock("../../src/components/settings/csvUtils", async (orijinal) => {
  const m = await orijinal();
  return { ...m, downloadXlsx: async (rows, ad) => { yakalanan.satirlar[ad] = JSON.parse(JSON.stringify(rows)); }, downloadCSV: () => {} };
});

import { Customers } from "../../src/components/Customers";
import { Finance } from "../../src/components/Finance";
import { Dashboard } from "../../src/components/Dashboard";
import { SimpleDealers } from "../../src/components/SimpleDealers";
import { SettingsExport } from "../../src/components/settings/SettingsExport";
import { hesaplaAylikRapor } from "../../src/lib/aylikRapor";
import { calcKalanBorc, fmtCur } from "../../src/lib/utils";
import { FATURA_TARIHI_GELECEK, FATURA_UYARI_ILERI, FATURA_UYARI_GERI, faturaIbaresi } from "../../src/lib/faturaTarihi";
import { ALTUNMAK_MODELS } from "../../src/lib/constants";
import { IKI_DONEM } from "../fixtures/0184-veri";

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-15T10:00:00") }); });
afterAll(() => vi.useRealTimers());
afterEach(cleanup);

const FY = "Faturalı Yurtiçi";
const FAB = { name: "Altuntaş Makina" };
const M0 = ALTUNMAK_MODELS[0].model;
const MAKINA = { id: 1, name: "Geç Faturalı Gıda", model: M0, serialNo: "S1", installDate: "2026-10-20", warrantyEnd: "2028-10-20", currency: "TRY",
  faturali: FY, faturaBedeli: 100000, fabrikaSatisBedeli: 100000, satisYapan: "Altuntaş Makina", kalanBorc: 0, kaliplar: [], faturaTarihi: "2026-11-05" };
const D = [{ id: 3, name: "Ege Bayi", bayiMi: true }];
const P = [{ id: 7, ad: "Rulman" }];
const L = (ad) => screen.getByLabelText(ad);
const tikla = (re) => fireEvent.click(screen.getAllByRole("button").filter(b => re.test(b.textContent.trim())).pop());
const sonPencere = () => { const m = document.querySelectorAll(".modal-backdrop"); return m[m.length - 1]; };
const detay = (o = {}) => render(<Customers customers={[MAKINA]} setCustomers={vi.fn()} partSales={[]} services={[]} payments={[]} dealers={D} parts={P}
  setServices={vi.fn()} setPartSales={vi.fn()} setYedekParcaSatislar={vi.fn()} initialDetailId={1} calisanlar={[]} kdvRates={IKI_DONEM} {...o} />);
const tipSec = (deger) => fireEvent.change(within(sonPencere()).getAllByRole("combobox").find(s => [...s.options].some(o => o.value === "Faturasız Yurtiçi")), { target: { value: deger } });

describe("Spec 0184: dört satış formu", () => {
  const formlar = [
    ["servis", /Yeni Servis Talebi/],
    ["Extra Kalıp", /Extra Kalıp Satışı/],
    ["yedek parça", /^Yedek Parça Satışı$/],
  ];
  for (const [ad, re] of formlar) {
    it(`AC-1 (${ad}): faturalı tipte "Fatura Tarihi" çizilir, faturasız tipte çizilmez`, () => {
      detay();
      tikla(re);
      expect(within(sonPencere()).getByLabelText("Fatura Tarihi")).toBeTruthy();
      tipSec("Faturasız Yurtiçi");
      expect(within(sonPencere()).queryByLabelText("Fatura Tarihi")).toBeNull();
      tipSec("Faturalı Yurtdışı");
      expect(within(sonPencere()).getByLabelText("Fatura Tarihi")).toBeTruthy();
    });
  }
  it("AC-1 (makina): müşteri formunda alan para birimi satırında, satış tipinin yanında (üç sütun); faturasız tipte yok, satır iki sütun", () => {
    // Takım Yöneticisi 2026-12-12: alan Garanti Başlangıç'ın altından para birimi ve satış tipi satırına taşındı.
    detay();
    fireEvent.click(screen.getAllByTitle("Düzenle")[0]);
    const alan = L("Fatura Tarihi");
    expect(alan.value).toBe("2026-11-05");
    const satir = el => el.closest('[style*="grid-template-columns"]');
    const pb = within(sonPencere()).getByText("Para Birimi"), tip = within(sonPencere()).getByText("Satış Tipi");
    const kap = satir(alan.closest('[data-testid="fatura-tarihi-alani"]'));
    expect(kap).toBe(satir(pb));
    expect(kap.contains(tip)).toBe(true);
    expect(kap.style.gridTemplateColumns).toBe("1fr 1fr 1fr");
    expect(tip.compareDocumentPosition(alan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    tipSec("Faturasız Yurtiçi");
    expect(within(sonPencere()).queryByLabelText("Fatura Tarihi")).toBeNull();
    expect(satir(within(sonPencere()).getByText("Para Birimi")).style.gridTemplateColumns).toBe("1fr 1fr");
  });
  it("AC-4: gelecekteki fatura tarihi alanın altında yazılır ve servis kaydı yapılmaz", () => {
    const setServices = vi.fn();
    detay({ setServices });
    tikla(/Yeni Servis Talebi/);
    fireEvent.change(L("Fatura Tarihi"), { target: { value: "2026-12-01" } });
    expect(within(sonPencere()).getByText(FATURA_TARIHI_GELECEK)).toBeTruthy();
    tikla(/Kaydet/);
    expect(setServices).not.toHaveBeenCalled();
  });
  it("AC-16 / AC-17: ay atlayan fatura ileri ve geri ayrı metinle uyarılır (engellemez); aynı ayda uyarı yok", () => {
    detay();
    tikla(/Extra Kalıp Satışı/);
    const tarih = within(sonPencere()).getAllByDisplayValue("2026-11-15")[0];
    fireEvent.change(tarih, { target: { value: "2026-10-20" } });
    fireEvent.change(L("Fatura Tarihi"), { target: { value: "2026-11-05" } });
    expect(screen.getByTestId("fatura-tarihi-uyari").textContent).toBe(FATURA_UYARI_ILERI);
    fireEvent.change(L("Fatura Tarihi"), { target: { value: "2026-09-28" } });
    expect(screen.getByTestId("fatura-tarihi-uyari").textContent).toBe(FATURA_UYARI_GERI);
    fireEvent.change(L("Fatura Tarihi"), { target: { value: "2026-10-02" } });
    expect(screen.queryByTestId("fatura-tarihi-uyari")).toBeNull();
  });
});

describe("Spec 0184: Finans, zaman çizelgesi, dışa aktarma", () => {
  it("AC-12: Finans'ın para kutusu raporun para bloğuyla, adet kartı raporun teslim adediyle aynı ayı gösterir", () => {
    const veri = { customers: [MAKINA], services: [], partSales: [], payments: [], teklifler: [], dealers: [], yedekParcaSatislar: [] };
    const sec = { factoryName: FAB.name, kdvRates: IKI_DONEM, factory: FAB, rates: {} };
    const kasim = hesaplaAylikRapor(veri, "2026-11", sec);
    render(<Finance customers={[MAKINA]} services={[]} dealers={[]} partSales={[]} yedekParcaSatislar={[]} factory={FAB} rates={{}} payments={[]} teklifler={[]}
      serverPermissions={null} kdvRates={IKI_DONEM} />);
    fireEvent.click(screen.getByTitle("Tutarları göster"));
    fireEvent.click(screen.getAllByRole("button").find(b => b.textContent.trim() === "Bu Ay"));
    const kart = (ad) => screen.getByText(ad).parentElement.textContent;
    expect(kart("Toplam Fabrika Satış Bedeli")).toContain(fmtCur(kasim.satisTutar.TRY, "TRY").replace(/\s/g, " "));
    expect(kart("Toplam Satılan Makina")).toContain(String(kasim.teslimAdet)); // Kasım'da teslim yok: 0
    expect(kasim.teslimAdet).toBe(0);
  });
  it("AC-20: zaman çizelgesinin satış olayında ibare raporla aynı üreticiden (kısa hâli)", () => {
    detay();
    expect(document.body.textContent).toContain(faturaIbaresi(MAKINA.installDate, MAKINA.faturaTarihi, { kisa: true }));
  });
  it("AC-21: müşteri dışa aktarmasının son sütunu Fatura Tarihi; hesaplanan KDV mali tarihin oranından", async () => {
    yakalanan.satirlar = {};
    const e = render(<SettingsExport customers={[MAKINA]} services={[]} dealers={[]} stock={[]} partSales={[]} payments={[]} notes={[]} parts={P}
      appSettings={{ kdvRates: IKI_DONEM }} factory={FAB} flash={vi.fn()} yedekParcaSatislar={[]} />);
    fireEvent.click(within(e.container).getByText(/^Müşteri & Servis \(/));
    for (const b of within(e.container).getAllByTitle("İndir")) await act(async () => { fireEvent.click(b); });
    const m = yakalanan.satirlar["musteriler.xlsx"];
    expect(m[0].at(-1)).toBe("Fatura Tarihi");
    expect(m[1].at(-1)).toBe("2026-11-05");
    expect(m[1][m[0].indexOf("KDV")]).toBe(18000);
  });
});

describe("Spec 0184 AC-28: borç ekranları aynı KDV'yi taşır", () => {
  const BORCLU = { ...MAKINA, kalanBorc: 0 };
  it("AC-28 (Anasayfa ve müşteri detayı): makinanın kalan borcu calcKalanBorc ile aynı (mali tarihin oranı)", () => {
    const beklenen = calcKalanBorc(BORCLU, [], IKI_DONEM);
    expect(beklenen).toBe(118000);
    render(<Dashboard customers={[BORCLU]} dealers={[]} services={[]} partSales={[]} yedekParcaSatislar={[]} payments={[]} rates={null} teklifler={[]} stock={[]} kdvRates={IKI_DONEM} factory={FAB} />);
    fireEvent.click(screen.getByText("Borçlu Firma"));
    expect(document.body.textContent).toContain(fmtCur(beklenen, "TRY"));
    cleanup();
    render(<Customers customers={[BORCLU]} setCustomers={vi.fn()} partSales={[]} services={[]} payments={[]} dealers={D} parts={P} initialDetailId={1} calisanlar={[]} kdvRates={IKI_DONEM} />);
    expect(document.body.textContent).toContain(fmtCur(beklenen, "TRY"));
    expect(document.body.textContent).not.toContain(fmtCur(120000, "TRY"));
  });
  it("AC-28 (Bayiler ve makina geçmişi): yedek parça ve servis borcunun KDV'si fatura tarihinin oranından", () => {
    const yp = { id: 31, aliciTipi: "bayi", dealerId: 3, partId: 7, miktar: 1, birimFiyat: 1000, currency: "TRY", tarih: "2026-10-20", faturaTipi: FY, odendi: false, faturaTarihi: "2026-11-05" };
    render(<SimpleDealers dealers={D} setDealers={vi.fn()} factory={FAB} setFactory={vi.fn()} partSales={[]} services={[]} customers={[MAKINA]} showToast={vi.fn()}
      openDetailId={3} yedekParcaSatislar={[yp]} parts={P} kdvRates={IKI_DONEM} />);
    expect(document.body.textContent).toContain(fmtCur(1180, "TRY"));
    expect(document.body.textContent).not.toContain(fmtCur(1200, "TRY"));
    cleanup();
    const sv = { id: 9, customerId: 1, type: "Garanti Dışı", servisUcreti: 1000, currency: "TRY", faturaTipi: FY, date: "2026-10-25", islemFirma: "Altuntaş Makina", odendi: false, faturaTarihi: "2026-11-02" };
    detay({ services: [sv] });
    expect(document.body.textContent).toContain(fmtCur(1180, "TRY"));
  });
});
