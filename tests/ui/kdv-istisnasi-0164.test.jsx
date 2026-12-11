// @vitest-environment jsdom
// Spec 0164: KDV istisnası, ekranlar. Dört formun seçicisi, dayanak ve belge numarası alanı, pasif tevkifat kutusu, KDV kutusu,
// zaman çizelgesi rozeti, satış tipi pili, KDV hücresi ve Kalan Borç satırı, 2. el devir, kart özeti etiketi, Finans ve Giderler'in
// KDV kartı (Finans; Giderler'inki tests/ui/kdv-istisnasi-0164-giderler.test.jsx'te) ve dışa aktarma sütunları. Kaydedilen gövde tests/ui/kdv-istisnasi-0164-app.test.jsx'te.
import { sayfaAyikla } from "../fixtures/0184-ayikla"; // spec 0184 R24
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, act } from "@testing-library/react";
import { useState } from "react";

const yakalanan = vi.hoisted(() => ({ satirlar: {} }));
vi.mock("../../src/components/settings/csvUtils", async (orijinal) => {
  const m = await orijinal();
  return { ...m, downloadXlsx: async (rows, ad) => { yakalanan.satirlar[ad] = JSON.parse(JSON.stringify(rows)); }, downloadCSV: () => {} };
});

import { ServiceForm } from "../../src/components/ServiceForm";
import { PartSaleForm } from "../../src/components/PartSaleForm";
import { YedekParcaSatisForm } from "../../src/components/YedekParcaSatisForm";
import { SatisTipiSecici } from "../../src/components/SatisTipiSecici";
import { KartYansitmaOzeti } from "../../src/components/KartTaksitAlani";
import { Customers } from "../../src/components/Customers";
import { Finance } from "../../src/components/Finance";
import { SettingsExport } from "../../src/components/settings/SettingsExport";
import {
  DAYANAK_IBARESI, BELGE_NO_ETIKETI, BELGE_NO_BOS_UYARISI, BELGE_NO_UZUN_HATASI, KALIP_LISTE_NOTU, ISTISNA_TEVKIFAT_NEDENI,
  ISTISNA_KDV_HUCRE_METNI, ISTISNA_BORC_METNI, ISTISNA_KART_ETIKETI, ISTISNA_KART_NOTU, ISTISNA_EXPORT_HEAD, kdvIstisnaRozeti,
  ISTISNA_OZET_ETIKETLERI,
} from "../../src/lib/kdvIstisnasi";
import { SATIS_TEVKIFAT_KART_UYARISI } from "../../src/lib/satisTevkifat";
import { fmtCur } from "../../src/lib/utils";
import { SALE_TYPES } from "../../src/lib/constants";
import { KK_AYAR } from "../fixtures/0079-veri";
import { KDV, FY, KI, PARTS, ISTISNALI, IST_MAKINA, IST_MAKINA_NO_SUZ, IST_PARTI, KIYAS } from "../fixtures/0164-veri";

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const ISTISNA = "KDV İstisnalı";
const T5 = { tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 };
const NORMAL = KIYAS.customers.find(c => c.id === 2);
const M = [IST_MAKINA, NORMAL, IST_MAKINA_NO_SUZ];
const son = { form: null };
const Kab = ({ Bilesen, ilk, ...rest }) => {
  const [form, setForm] = useState(ilk);
  son.form = form;
  return <Bilesen title="T" form={form} setForm={setForm} customers={M} dealers={[]} parts={PARTS} kdvRates={KDV} krediKartiKomisyonlari={KK_AYAR} onCancel={vi.fn()} {...rest} />;
};
const FORMLAR = {
  kalip: (ek = {}) => <Kab Bilesen={PartSaleForm} ilk={{ customerId: 2, tarih: "2026-09-10", currency: "TRY", faturaTipi: FY, kaliplar: [{ ad: "K", olcu: "1", fiyat: 100000 }], ...ek }} onSave={vi.fn()} />,
  yp: (ek = {}) => <Kab Bilesen={YedekParcaSatisForm} ilk={{ aliciTipi: "musteri", musteriId: 2, tarih: "2026-09-10", currency: "TRY", faturaTipi: FY, satirlar: [{ partId: "81", miktar: 1, birimFiyat: 100000 }], ...ek }} onSave={vi.fn()} />,
  servis: (ek = {}) => <Kab Bilesen={ServiceForm} ilk={{ customerId: 2, date: "2026-09-10", type: "Garanti Dışı", servisUcreti: 100000, currency: "TRY", faturaTipi: FY, degisenParcalar: [], ...ek }} onSave={vi.fn()} />,
};
const secici = () => screen.getAllByRole("combobox").find(s => s.options && [...s.options].some(o => o.value === "Faturasız Yurtdışı"));
const secenekler = () => [...secici().options].map(o => o.value);
const kutu = () => screen.queryByRole("checkbox", { name: "Bu fatura tevkifatlı" });
const belgeAlani = () => screen.queryByLabelText(BELGE_NO_ETIKETI);
const musteriler = (customers = M, ek = {}) => {
  const setCustomers = vi.fn();
  render(<Customers customers={customers} setCustomers={setCustomers} services={[]} setServices={vi.fn()} partSales={ek.partSales || []} setPartSales={vi.fn()} payments={[]} dealers={[]} parts={PARTS}
    kdvRates={KDV} setPayments={vi.fn()} gorusmeler={[]} dosyalar={[]} calisanlar={[]} {...ek} />);
  return setCustomers;
};

describe("Spec 0164 A: seçici dört formda (AC-1–AC-5, AC-69)", () => {
  it("AC-1: makina ekleme formunda altı seçenek, altıncısı 'KDV İstisnalı'", () => {
    musteriler();
    fireEvent.click(screen.getByText("Yeni Müşteri"));
    expect(secenekler()).toEqual([...SALE_TYPES, "İhraç Kayıtlı", ISTISNA]);
  });
  it("AC-2: Extra Kalıp formunda altı seçenek", () => {
    render(FORMLAR.kalip());
    expect(secenekler()).toEqual([...SALE_TYPES, "İhraç Kayıtlı", ISTISNA]);
  });
  it("AC-3: yedek parça formunda beş seçenek (ihraç dahil, istisna yok)", () => {
    render(FORMLAR.yp());
    expect(secenekler()).toEqual([...SALE_TYPES, "İhraç Kayıtlı"]);
  });
  it("AC-4: servis formunda dört seçenek", () => {
    render(FORMLAR.servis());
    expect(secenekler()).toEqual(SALE_TYPES);
  });
  it("AC-5: seçicinin istisna kapısı verilmezse seçenek çizilmez", () => {
    render(<SatisTipiSecici kayit={{ faturaTipi: FY }} onSec={vi.fn()} />);
    expect(secenekler()).not.toContain(ISTISNA);
  });
  it("AC-69 / AC-22: dayanak ibaresi ve belge alanı yalnız 'KDV İstisnalı' seçiliyken, seçicinin altında", () => {
    render(FORMLAR.kalip());
    expect(screen.queryByTestId("kdv-istisna-dayanak")).toBeNull();
    expect(belgeAlani()).toBeNull();
    fireEvent.change(secici(), { target: { value: ISTISNA } });
    expect(screen.getByTestId("kdv-istisna-dayanak").textContent).toBe(DAYANAK_IBARESI);
    expect(belgeAlani()).toBeTruthy();
    // Seçici ile alan aynı alan kutusunda: alan seçicinin DOM'da hemen arkasında.
    expect(secici().compareDocumentPosition(screen.getByTestId("kdv-istisnasi-alani")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(secici(), { target: { value: "Faturasız Yurtiçi" } });
    expect(belgeAlani()).toBeNull();
  });
});

describe("Spec 0164 A: istisna seçiliyken form (AC-20, AC-21, AC-23, AC-24, AC-33, AC-64, AC-70, AC-17)", () => {
  it("AC-20 / AC-21: tevkifatlı form 'KDV İstisnalı' seçilince tevkifat temizlenir; kutu pasif, işaretsiz, nedeni yanında", () => {
    render(FORMLAR.kalip({ ...T5 }));
    expect(kutu().checked).toBe(true);
    fireEvent.change(secici(), { target: { value: ISTISNA } });
    expect(son.form).toMatchObject({ tevkifatli: false, tevkifatPay: null, tevkifatPayda: null, kdvIstisnali: true, faturaTipi: FY });
    expect(kutu().disabled).toBe(true);
    expect(kutu().checked).toBe(false);
    expect(screen.getByTestId("satis-tevkifat-pasif-nedeni").textContent).toBe(ISTISNA_TEVKIFAT_NEDENI);
  });
  it("AC-23: numara boşken engellemeyen uyarı (Ipucu, alert değil)", () => {
    render(FORMLAR.kalip({ ...KI }));
    const u = screen.getByTestId("kdv-istisna-belge-uyari");
    expect(u.textContent).toBe(BELGE_NO_BOS_UYARISI);
    expect(u.querySelector("[role=alert]")).toBeNull();
    fireEvent.change(belgeAlani(), { target: { value: "TB-1" } });
    expect(screen.queryByTestId("kdv-istisna-belge-uyari")).toBeNull();
  });
  it("AC-24 (form yarısı): kayıtlı numara form açılışında alanda görünür", () => {
    render(FORMLAR.kalip({ ...KI, tesvikBelgeNo: "TB-2026/123" }));
    expect(belgeAlani().value).toBe("TB-2026/123");
  });
  it("AC-64 (ekran): 50 karakteri aşan numarada alanın altında hata (role=alert)", () => {
    render(FORMLAR.kalip({ ...KI }));
    fireEvent.change(belgeAlani(), { target: { value: "A".repeat(51) } });
    expect(screen.getByText(BELGE_NO_UZUN_HATASI).closest("[role=alert]") || screen.getByRole("alert")).toBeTruthy();
    expect(belgeAlani().value).toHaveLength(51); // maxLength yok, yapıştırılan metin kesilmez (Karar 32)
  });
  it("AC-70: numara yazılıp tip faturasıza çevrilip istisnalıya dönülürse formdaki numara korunur", () => {
    render(FORMLAR.kalip());
    fireEvent.change(secici(), { target: { value: ISTISNA } });
    fireEvent.change(belgeAlani(), { target: { value: "TB-5" } });
    fireEvent.change(secici(), { target: { value: "Faturasız Yurtiçi" } });
    expect(son.form.tesvikBelgeNo).toBe("TB-5");
    fireEvent.change(secici(), { target: { value: ISTISNA } });
    expect(belgeAlani().value).toBe("TB-5");
  });
  it("AC-33: Extra Kalıp formunda kalıp listesi notu çıkar; makina formunda çıkmaz", () => {
    render(FORMLAR.kalip({ ...KI }));
    expect(screen.getByTestId("kdv-istisna-kalip-notu").textContent).toBe(KALIP_LISTE_NOTU);
    cleanup();
    musteriler();
    fireEvent.click(screen.getByText("Yeni Müşteri"));
    fireEvent.change(secici(), { target: { value: ISTISNA } });
    expect(screen.getByTestId("kdv-istisna-dayanak")).toBeTruthy();
    expect(screen.queryByTestId("kdv-istisna-kalip-notu")).toBeNull();
  });
  it("R25 (KDV kutusu): istisnada üç satır, KDV sıfır, fatura toplamı matraha eşit", () => {
    render(FORMLAR.kalip({ ...KI }));
    const o = screen.getByTestId("kdv-istisnasi-ozet").textContent;
    expect(o).toBe(`${ISTISNA_OZET_ETIKETLERI.matrah}${fmtCur(100000)}${ISTISNA_OZET_ETIKETLERI.kdv}${fmtCur(0)}${ISTISNA_OZET_ETIKETLERI.faturaToplami}${fmtCur(100000)}`);
  });
  it("AC-17 (ekran): kayıtlı anlık görüntüsü KDV'li kartlı satışta istisna açılınca nötr uyarı ve 'yeni tabanla hesapla'", () => {
    render(FORMLAR.kalip({ ...KI, odendi: true, yontem: "Kredi Kartı", taksitSayisi: 1, kartKomisyonu: { toplamKesinti: 10, bazTarih: "2026-09-10" } }));
    expect(screen.getByTestId("satis-tevkifat-kart-uyarisi").textContent).toContain(SATIS_TEVKIFAT_KART_UYARISI);
    cleanup();
    render(FORMLAR.kalip({ ...KI, odendi: true, yontem: "Kredi Kartı", taksitSayisi: 1, kartKomisyonu: { toplamKesinti: 10, istisnaTaban: true } }));
    expect(screen.queryByTestId("satis-tevkifat-kart-uyarisi")).toBeNull();
  });
  it("AC-7 / AC-24: istisnalı makina düzenlemede 'KDV İstisnalı' ve numarasıyla açılır", () => {
    musteriler();
    const tr = screen.getByText(IST_MAKINA.name).closest("tr");
    fireEvent.click(within(tr).getAllByRole("button").find(b => b.querySelector("svg") && b.className.includes("ghost")));
    expect(secici().value).toBe(ISTISNA);
    expect(belgeAlani().value).toBe("TB-2026/123");
  });
});

describe("Spec 0164 B: liste, detay ve zaman çizelgesi (AC-26–AC-32, AC-76)", () => {
  const detay = (id, ek = {}) => musteriler(ek.customers || M, { initialDetailId: id, partSales: ek.partSales || [] });
  it("AC-26 / AC-27 / AC-28: satış olayında ve Extra Kalıp satırında mor rozet; numara varsa yazar", () => {
    detay(11, { partSales: [IST_PARTI[0]] });
    const rozetler = screen.getAllByTestId("kdv-istisnali-rozeti");
    expect(rozetler.map(r => r.textContent)).toEqual([kdvIstisnaRozeti("TB-2026/123"), kdvIstisnaRozeti("TB-2026/123")]);
    for (const r of rozetler) { expect(r.style.background).toContain("--purBg"); expect(r.style.color).toContain("--pur700"); }
    expect(screen.queryByTestId("ihrac-kayitli-rozeti")).toBeNull();
    expect(screen.queryByTestId("satis-tevkifat-rozeti")).toBeNull();
    cleanup();
    detay(12);
    expect(screen.getByTestId("kdv-istisnali-rozeti").textContent).toBe("KDV İSTİSNALI");
  });
  it("AC-29: ücretsiz Extra Kalıp istisna rozeti taşımaz", () => {
    detay(2, { partSales: [{ ...IST_PARTI[0], customerId: 2, ucretsizMi: true }] });
    expect(screen.queryByTestId("kdv-istisnali-rozeti")).toBeNull();
  });
  it("AC-30 / R10: müşteri listesinin Fatura sütunu 'KDV İstisnalı' mor pil; satış olayı pili de", () => {
    musteriler();
    const pil = (ad) => [...screen.getByText(ad).closest("tr").querySelectorAll("span")].find(s => SALE_TYPES.includes(s.textContent) || s.textContent === ISTISNA);
    expect(pil(IST_MAKINA.name).textContent).toBe(ISTISNA);
    expect(pil(IST_MAKINA.name).style.background).toContain("--purBg");
    expect(pil(IST_MAKINA.name).style.color).toContain("--pur700");
    expect(pil(NORMAL.name).textContent).toBe(FY);
    cleanup();
    detay(11);
    expect(screen.getByTestId("satis-tipi-pili").textContent).toBe(ISTISNA);
    expect(screen.getByTestId("satis-tipi-pili").style.background).toContain("--purBg");
  });
  it("AC-31: KDV Miktarı hücresi sıfırı nedeniyle yazar; istisnasız makinada değişmez", () => {
    const hucre = () => screen.getByText("KDV Miktarı").parentElement.textContent;
    detay(11);
    expect(hucre()).toBe(`KDV Miktarı${fmtCur(0)}${ISTISNA_KDV_HUCRE_METNI}`);
    cleanup();
    detay(2);
    expect(hucre()).toBe(`KDV Miktarı${fmtCur(20000)}`);
  });
  it("AC-32: Kalan Borç kartında satır yalnız istisnalı makinada", () => {
    detay(11);
    expect(screen.getByTestId("kdv-istisnali-borc").textContent).toBe(ISTISNA_BORC_METNI);
    cleanup();
    detay(2);
    expect(screen.queryByTestId("kdv-istisnali-borc")).toBeNull();
  });
  it("AC-76: 2. el devirde işaret ve belge numarası kayıtta korunur", () => {
    const set = detay(11);
    fireEvent.click(screen.getAllByRole("button").find(b => /^Yeni Sahip$/.test(b.textContent.trim())));
    const inp = screen.getByText("Yeni Sahip (Satın Alan)").closest("div").parentElement.querySelector("input");
    fireEvent.change(inp, { target: { value: "İkinci Sahip" } });
    fireEvent.click(screen.getByText(/Devri Tamamla/));
    const sonuc = set.mock.calls.map(c => (typeof c[0] === "function" ? c[0](M) : c[0])).pop().find(c => c.id === 11);
    expect(sonuc).toMatchObject({ name: "İkinci Sahip", isResale: true, kdvIstisnali: true, tesvikBelgeNo: "TB-2026/123" });
  });
});

describe("Spec 0164 C: kart özeti, Finans ve Giderler (AC-43–AC-46, AC-62)", () => {
  it("AC-62: tahsil oranı sıfırken kart özetinin KDV etiketi nötr (istisna ve ihraç); tevkifatlıda eski metin", () => {
    const ciz = (tahsil) => render(<KartYansitmaOzeti netTaban={100000} taksit={1} ayar={KK_AYAR} kdvOrani={20} tahsilKdvOrani={tahsil} tarih="2026-09-10" />);
    ciz(0);
    expect(screen.getByText("Tahsil edilen KDV")).toBeTruthy();
    expect(document.body.textContent).not.toContain("tevkifat düşülmüş");
    cleanup();
    ciz(10);
    expect(document.body.textContent).toContain("Tahsil edilen KDV (%20, tevkifat düşülmüş)");
    cleanup();
    ciz(20);
    expect(screen.getByText("KDV (%20)")).toBeTruthy();
  });
  const finans = (customers, partSales = []) => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-10-09T10:00:00"));
    render(<Finance customers={customers} services={[]} dealers={[]} partSales={partSales} yedekParcaSatislar={[]}
      factory={{ name: "Altuntaş Makina" }} rates={{}} payments={[]} teklifler={[]} serverPermissions={null} kdvRates={KDV}
      giderTurleri={[]} giderYururlukAy="2026-01" giderYetki giderler={[]} />);
    fireEvent.click(screen.getByTitle("Tutarları göster"));
    return screen.getByTestId("kdv-karsilastirma");
  };
  it("AC-43 / AC-46: Finans kartında istisna matrahı bilgi satırı; fark eksiyse iade notu", () => {
    const kart = finans([IST_MAKINA], [IST_PARTI[0]]);
    const b = within(kart).getByTestId("kdv-istisnali-kart-bilgi");
    expect(b.textContent).toContain(`${ISTISNA_KART_ETIKETI}320.000 ₺${ISTISNA_KART_NOTU}`);
    expect(kart.textContent).toMatch(/Satışlardan hesaplanan KDV \(TL\)0 ₺/);
    // Bu dönemde indirilecek KDV 0, hesaplanan 0: devreden yok, iade notu çıkmaz.
    expect(within(kart).queryByTestId("kdv-istisnali-iade")).toBeNull();
  });
  it("AC-45 / AC-66: istisnalı teslim yoksa ya da yalnız dövizse satır çizilmez", () => {
    finans([NORMAL]);
    expect(screen.queryByTestId("kdv-istisnali-kart-bilgi")).toBeNull();
    cleanup();
    finans([IST_MAKINA_NO_SUZ]);
    expect(screen.queryByTestId("kdv-istisnali-kart-bilgi")).toBeNull();
  });
});

describe("Spec 0164 D: dışa aktarma (AC-47–AC-49, AC-72)", () => {
  it("AC-47 / AC-48 / AC-49 / AC-72: müşteri ve Extra Kalıp raporunun sonunda iki sütun; mevcut sütunlar değişmez", async () => {
    yakalanan.satirlar = {};
    const e = render(<SettingsExport customers={M} services={[]} dealers={[]} stock={[]} partSales={[...IST_PARTI, KIYAS.partSales[2]]} payments={[]}
      notes={[]} parts={PARTS} appSettings={{ kdvRates: KDV }} factory={{ name: "Altuntaş Makina" }} flash={vi.fn()} yedekParcaSatislar={[]} />);
    fireEvent.click(within(e.container).getByText(/^Müşteri & Servis \(/));
    for (const b of within(e.container).getAllByTitle("İndir")) await act(async () => { fireEvent.click(b); });
    // Spec 0171 ile (R15): müşteri raporunun en sonuna iadenin iki sütunu eklendi; önce onlar ayıklanır.
    // Spec 0184 R24 ile: en sondaki "Fatura Tarihi" önce ayıklanır (tests/fixtures/0184-ayikla.js).
    const iadesiz = (r0) => { const r = sayfaAyikla(r0); return r[0]?.at(-1) === "İade Tarihi" ? r.map(x => x.slice(0, -2)) : r; };
    const sayfalar = Object.entries(yakalanan.satirlar).map(([ad, r]) => [ad, iadesiz(r)]).filter(([, r]) => r[0]?.slice(-2).join("|") === ISTISNA_EXPORT_HEAD.join("|"));
    expect(sayfalar.map(([ad]) => ad).sort()).toEqual(["extra-kalip-satislari.xlsx", "musteriler.xlsx"]);
    const mus = iadesiz(yakalanan.satirlar["musteriler.xlsx"]);
    const sut = (ad) => mus[0].indexOf(ad);
    const ist = mus.find(r => r[0] === IST_MAKINA.name);
    expect(ist.slice(-2)).toEqual(["Evet", "TB-2026/123"]);
    expect(ist[sut("Satış Tipi")]).toBe(FY); // AC-72
    expect(ist[sut("KDV")]).toBe(0);
    expect(mus.find(r => r[0] === IST_MAKINA_NO_SUZ.name).slice(-2)).toEqual(["Evet", ""]);
    expect(mus.find(r => r[0] === NORMAL.name).slice(-2)).toEqual(["", ""]); // AC-48
    const kal = sayfaAyikla(yakalanan.satirlar["extra-kalip-satislari.xlsx"]); // spec 0184 R24
    expect(kal.slice(1).filter(r => r.at(-2) === "Evet").map(r => r.at(-1))).toEqual(["TB-2026/123", "TB-2026/123"]);
    expect(kal.slice(1).filter(r => r.at(-2) !== "Evet").every(r => r.at(-2) === "" && r.at(-1) === "")).toBe(true);
  });
});
