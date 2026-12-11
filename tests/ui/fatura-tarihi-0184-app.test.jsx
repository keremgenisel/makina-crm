// @vitest-environment jsdom
// Spec 0184 AC-31 (R22/2): alan alan kurulan iki düzenleme formu fatura tarihini taşır. Gerçek Customers + müşteri detayı: toplu
// yedek parça düzenlemesi ve Extra Kalıp düzenlemesi maliyet ve tutar alanlarına dokunulmadan kaydedilince fatura tarihi kayıtta
// durur. Ayrıca servis formunun kurucusu (saveService) alanı yazar.
import React from "react";
import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";

vi.mock("../../src/lib/audit", async (orig) => ({ ...(await orig()), logAction: vi.fn() }));

import { Customers } from "../../src/components/Customers";
import { ALTUNMAK_MODELS } from "../../src/lib/constants";

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T10:00:00") }); });
afterAll(() => vi.useRealTimers());
afterEach(() => { cleanup(); delete window.crmLocks; });

const FY = "Faturalı Yurtiçi";
const KDV = [{ from: "2000-01-01", rate: 20 }];
const FAB = { name: "Altuntaş Makina" };
const M0 = ALTUNMAK_MODELS[0].model;
const MUSTERI = { id: 1001, name: "Anadolu Gıda", model: M0, serialNo: "S1", installDate: "2026-01-05", currency: "TRY", faturali: FY, warrantyEnd: "2028-01-05", kaliplar: [] };
const yp = (id, partId) => ({ id, batchId: 50, aliciTipi: "musteri", musteriId: 1001, dealerId: null, partId, miktar: 1, birimFiyat: 100, currency: "TRY",
  tarih: "2026-10-01", faturaTipi: FY, odendi: false, yontem: "Nakit", kargoDurum: "", olusturmaZamani: `2026-10-01T10:00:0${id % 10}`, faturaTarihi: "2026-11-03",
  tahsisler: [{ miktar: 1, customerId: 1001, serialNo: "", makinaSerbest: "", tarih: "2026-10-01" }] });
const EXTRA = { id: 710, customerId: 1001, tur: "Kalıp", ad: "Y45", olcu: "45x110", ucret: 1000, currency: "TRY", tarih: "2026-10-10", odendi: false,
  faturaTipi: FY, satisFirma: "Altuntaş Makina", faturaTarihi: "2026-11-04" };

let durum;
const Duzenek = ({ ypler = [], partSales = [] }) => {
  const [y, setY] = React.useState(ypler);
  const [ps, setPs] = React.useState(partSales);
  const [sv, setSv] = React.useState([]);
  durum = { y, ps, sv };
  return <Customers customers={[MUSTERI]} setCustomers={vi.fn()} services={sv} setServices={setSv} partSales={ps.filter(p => !p.deletedAt)} setPartSales={setPs} payments={[]}
    yedekParcaSatislar={y.filter(s => !s.deletedAt)} setYedekParcaSatislar={setY} partStock={[{ id: 1, partId: "81", miktar: 10 }, { id: 2, partId: "82", miktar: 10 }]}
    setPartStock={vi.fn()} partStockLog={[]} setPartStockLog={vi.fn()} dealers={[]} parts={[{ id: 81, ad: "Rulman" }, { id: 82, ad: "Kayış" }]} factory={FAB} kdvRates={KDV}
    gorusmeler={[]} dosyalar={[]} setDosyalar={vi.fn()} initialDetailId={1001} showToast={vi.fn()} aktifKullanici="kerem" calisanlar={[]}
    kalipDefs={[{ id: 1, ad: "Y45" }]} />;
};
const bekle = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
// Triyaj bulgu 2: müşteri ve servis düzenlemesinin gerçek kayıt yolu (Customers düzenleme kolu, saveService).
const MAKINA_F = { ...MUSTERI, faturaBedeli: 100000, fabrikaSatisBedeli: 100000, faturaTarihi: "2026-11-03" };
const SV_F = { id: 900, customerId: 1001, type: "Garanti Dışı", repairPlace: "Yerinde Onarım", islemFirma: "Altuntaş Makina", servisUcreti: 1000, currency: "TRY",
  faturaTipi: FY, date: "2026-10-20", degisenParcalar: [], faturaTarihi: "2026-11-02" };
let kayit;
const Kayit = ({ musteri = MAKINA_F, servisler = [] }) => {
  const [cs, setCs] = React.useState([musteri]);
  const [sv, setSv] = React.useState(servisler);
  kayit = { cs, sv };
  return <Customers customers={cs} setCustomers={setCs} services={sv} setServices={setSv} partSales={[]} setPartSales={vi.fn()} payments={[]} setPayments={vi.fn()}
    yedekParcaSatislar={[]} setYedekParcaSatislar={vi.fn()} partStock={[]} setPartStock={vi.fn()} partStockLog={[]} setPartStockLog={vi.fn()} stock={[]} setStock={vi.fn()}
    dealers={[]} parts={[]} factory={FAB} kdvRates={KDV} gorusmeler={[]} dosyalar={[]} setDosyalar={vi.fn()} initialDetailId={1001} showToast={vi.fn()} aktifKullanici="kerem" calisanlar={[]} />;
};
const sonPencere = () => { const m = document.querySelectorAll(".modal-backdrop"); return m[m.length - 1]; };
const tipSec = (deger) => fireEvent.change([...sonPencere().querySelectorAll("select")].find(x => [...x.options].some(o => o.value === "Faturasız Yurtiçi")), { target: { value: deger } });
const sonKaydet = () => fireEvent.click([...sonPencere().querySelectorAll("button")].filter(b => /Kaydet/.test(b.textContent)).pop());


describe("Spec 0184 AC-2 / AC-3 (triyaj bulgu 2): gerçek kayıt yolları", () => {
  const musteriDuzenle = () => fireEvent.click(screen.getAllByTitle("Düzenle")[0]);
  const servisDuzenle = () => fireEvent.click(screen.getAllByTitle("Düzenlemek için tıklayın").find(e => /Garanti Dışı|Servis/.test(e.textContent)));
  it("AC-2 (makina, düzenleme kolu): satış tipi faturasıza çevrilip kaydedilince fatura tarihi kayıtta yok", async () => {
    render(<Kayit />);
    musteriDuzenle();
    tipSec("Faturasız Yurtiçi");
    sonKaydet();
    await bekle();
    expect(kayit.cs[0].faturali).toBe("Faturasız Yurtiçi");
    expect("faturaTarihi" in kayit.cs[0]).toBe(false);
  });
  it("AC-3 (makina, düzenleme kolu): tarih boşaltılıp kaydedilince alan kayıtta yok (boş dize de değil)", async () => {
    render(<Kayit />);
    musteriDuzenle();
    fireEvent.change(screen.getByLabelText("Fatura Tarihi"), { target: { value: "" } });
    sonKaydet();
    await bekle();
    expect("faturaTarihi" in kayit.cs[0]).toBe(false);
  });
  it("AC-2 / AC-3 (servis, saveService): faturasıza çevrilen ve boşaltılan servis kaydında alan yok", async () => {
    render(<Kayit servisler={[SV_F]} />);
    servisDuzenle();
    tipSec("Faturasız Yurtiçi");
    sonKaydet();
    await bekle();
    expect(kayit.sv[0].faturaTipi).toBe("Faturasız Yurtiçi");
    expect("faturaTarihi" in kayit.sv[0]).toBe(false);
    cleanup();
    render(<Kayit servisler={[SV_F]} />);
    servisDuzenle();
    fireEvent.change(screen.getByLabelText("Fatura Tarihi"), { target: { value: "" } });
    sonKaydet();
    await bekle();
    expect("faturaTarihi" in kayit.sv[0]).toBe(false);
  });
});

describe("Spec 0184 AC-31: alan alan kurulan düzenleme formları fatura tarihini taşır", () => {
  it("AC-31 (toplu yedek parça): dokunmadan kaydedilen partide fatura tarihi iki kayıtta da durur", async () => {
    render(<Duzenek ypler={[yp(201, 81), yp(202, 82)]} />);
    fireEvent.click(screen.getByText(/Yedek Parça \((Kargo|Fabrika Teslim)\) \(2 kalem\)/));
    expect(screen.getByLabelText("Fatura Tarihi").value).toBe("2026-11-03");
    fireEvent.click(screen.getByRole("button", { name: /Kaydet/ }));
    await bekle();
    expect(durum.y.filter(s => !s.deletedAt).map(s => s.faturaTarihi)).toEqual(["2026-11-03", "2026-11-03"]);
  });
  it("AC-31 (Extra Kalıp): dokunmadan kaydedilen düzenlemede fatura tarihi durur", async () => {
    render(<Duzenek partSales={[EXTRA]} />);
    const baslik = screen.getAllByTitle("Düzenlemek için tıklayın").find(e => /Kalıp/.test(e.textContent));
    fireEvent.click(baslik);
    expect(screen.getByLabelText("Fatura Tarihi").value).toBe("2026-11-04");
    fireEvent.click(screen.getByText("Kaydet"));
    await bekle();
    expect(durum.ps.filter(p => !p.deletedAt)[0].faturaTarihi).toBe("2026-11-04");
  });
  it("AC-15 (servis kurucusu): yeni servis formunda girilen fatura tarihi kayda yazılır", async () => {
    render(<Duzenek />);
    fireEvent.click(screen.getAllByRole("button").filter(b => /Yeni Servis Talebi/.test(b.textContent)).pop());
    fireEvent.change(screen.getByLabelText("Fatura Tarihi"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getAllByRole("button").filter(b => /Kaydet/.test(b.textContent)).pop());
    await bekle();
    expect(durum.sv.at(-1)?.faturaTarihi).toBe("2026-12-01");
  });
});
