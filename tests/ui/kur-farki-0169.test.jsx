// @vitest-environment jsdom
// Spec 0169: tahsilat kuru alanı (müşteri detayının tahsilat formu, yeni müşterinin ilk ödemesi, düzenleme), "kur girilmedi"
// rozeti, para birimi uyarısı ve Kâr ve Vergi tablosunun ibareleri. Customers izole düzenekle.
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { useState } from "react";
import { render, cleanup, waitFor, screen, fireEvent, within, act } from "@testing-library/react";
import { Customers } from "../../src/components/Customers";
import { KarZararTablosu } from "../../src/components/karvergi/KarZararTablosu";
import { donemKaynaklari, donemHesabi, KZ_METIN } from "../../src/lib/karVergi";
import { yerelBugun } from "../../src/lib/utils";
import { CEK_KUR_IPUCU, KART_TABAN_IBARESI, KUR_GIRILMEDI_ROZETI, PARA_BIRIMI_UYARISI, GUNUN_KURU_DUGMESI } from "../../src/lib/kurFarki";
import { KUR_CEVRIMDISI, kurOndalikHatasi } from "../../src/lib/kur";
import { satisVeri, satisSecenek, PAYMENTS } from "../fixtures/0169-veri";

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); localStorage.clear(); });

const BUGUN = yerelBugun();
const USD_MUSTERI = { id: 1, name: "DOLAR LTD", model: "AK100", serialNo: "S-1", installDate: "2027-01-05", currency: "USD", faturali: "Faturalı Yurtdışı", fabrikaSatisBedeli: 50000, satisKuru: 40, kalanBorc: 50000 };
const TL_MUSTERI = { id: 2, name: "LIRA GIDA", model: "AK100", serialNo: "S-2", installDate: "2027-01-05", currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 1000, fabrikaSatisBedeli: 1000, kalanBorc: 1200 };

const kur = ({ customers = [USD_MUSTERI, TL_MUSTERI], payments = [], detay = null, rates = { usd: 41.123456, eur: 47 }, ratesErr = false, cekler = [] } = {}) => {
  const durum = { customers, payments };
  const Harness = () => {
    const [c, setC] = useState(customers);
    const [p, setP] = useState(payments);
    const [kurlar, setKurlar] = useState(rates);
    durum.customers = c; durum.payments = p; durum.setKurlar = setKurlar;
    return <Customers customers={c} setCustomers={setC} payments={p} setPayments={setP} stock={[]} setStock={vi.fn()} services={[]} setServices={vi.fn()}
      partSales={[]} setPartSales={vi.fn()} partStock={[]} setPartStock={vi.fn()} partStockLog={[]} setPartStockLog={vi.fn()}
      initialDetailId={detay} rates={kurlar} ratesErr={ratesErr} cekler={cekler} setCekler={vi.fn()} />;
  };
  render(<Harness />);
  return durum;
};
const tutarAlani = (n) => screen.getByLabelText(`Ödeme yöntemi ${n}`).parentElement.querySelector("input");
const satirEkle = (tutar, yontem) => {
  fireEvent.click(screen.getByText("+ Ödeme Ekle"));
  const n = screen.getAllByLabelText(/^Ödeme yöntemi \d+$/).length;
  if (yontem) fireEvent.change(screen.getByLabelText(`Ödeme yöntemi ${n}`), { target: { value: yontem } });
  if (tutar != null) fireEvent.change(tutarAlani(n), { target: { value: tutar } });
  return n;
};
const odemeFormu = async () => {
  await waitFor(() => expect(screen.getAllByText("Ödeme Ekle").length).toBeGreaterThan(0));
  fireEvent.click(screen.getAllByText("Ödeme Ekle")[0]);
  await waitFor(() => expect(screen.getByText("Kapora/Ödeme Ekle")).toBeTruthy());
};
const kaydet = () => fireEvent.click(screen.getAllByText("Kaydet").pop());

describe("Spec 0169 tahsilat formu (yeni tahsilat)", () => {
  it("AC-1 / AC-3: döviz formun her satırında kur alanı, günün kuruyla (dört ondalık) önerilir", async () => {
    kur({ detay: 1 });
    await odemeFormu();
    satirEkle("1000");
    satirEkle("500");
    expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235");
    expect(screen.getByLabelText("Tahsilat kuru 2").value).toBe("41,1235");
  });
  it("AC-2: TL tahsilatta kur alanı çizilmez ve kayda yazılmaz", async () => {
    const d = kur({ detay: 2 });
    await odemeFormu();
    satirEkle("100");
    expect(screen.queryByLabelText("Tahsilat kuru 1")).toBeNull();
    kaydet();
    await waitFor(() => expect(d.payments.length).toBe(1));
    expect("kur" in d.payments[0]).toBe(false);
  });
  it("AC-5 / AC-37 / AC-55: kullanıcı kuru değiştirir; iki satıra iki ayrı kur, her biri kendi kaydına", async () => {
    const d = kur({ detay: 1 });
    await odemeFormu();
    satirEkle("1000");
    satirEkle("500");
    fireEvent.change(screen.getByLabelText("Tahsilat kuru 2"), { target: { value: "42,5" } });
    kaydet();
    await waitFor(() => expect(d.payments.length).toBe(2));
    const k = Object.fromEntries(d.payments.map(p => [p.tutar, p.kur]));
    expect(k).toEqual({ 1000: 41.1235, 500: 42.5 });
  });
  it("AC-4 / AC-7 / AC-8: günün kuru alınamadıysa alan boş, neden yazılı; kayıt yapılır ve gövdede kur anahtarı yok", async () => {
    const d = kur({ detay: 1, rates: null, ratesErr: true });
    await odemeFormu();
    satirEkle("1000");
    expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("");
    expect(screen.getByText(KUR_CEVRIMDISI)).toBeTruthy();
    kaydet();
    await waitFor(() => expect(d.payments.length).toBe(1));
    expect("kur" in d.payments[0]).toBe(false);
  });
  it("AC-11 / AC-35: geçersiz kur (dört ondalıktan fazla, sıfır) kaydı durdurur ve neden yazılır", async () => {
    const d = kur({ detay: 1 });
    await odemeFormu();
    satirEkle("1000");
    fireEvent.change(screen.getByLabelText("Tahsilat kuru 1"), { target: { value: "41,12345" } });
    expect(screen.getAllByText(kurOndalikHatasi(4)).length).toBeGreaterThan(0);
    kaydet();
    expect(d.payments.length).toBe(0);
    fireEvent.change(screen.getByLabelText("Tahsilat kuru 1"), { target: { value: "0" } });
    kaydet();
    expect(d.payments.length).toBe(0);
  });
  it("AC-9 / AC-43 / Karar 33: çek satırında öneri yok, ipucu; öneri dolmuş satır Çek'e dönünce öneri silinir", async () => {
    kur({ detay: 1 });
    await odemeFormu();
    satirEkle("1000");
    expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235");
    fireEvent.change(screen.getByLabelText("Ödeme yöntemi 1"), { target: { value: "Çek" } });
    await waitFor(() => expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe(""));
    expect(within(screen.getByTestId("odeme-satiri-kur-1")).getByText(CEK_KUR_IPUCU)).toBeTruthy();
  });
  it("AC-10 / AC-33: kart satırında kur ödeme tarihinin kuruyla önerilir, taban ibaresi yazılır", async () => {
    kur({ detay: 1 });
    await odemeFormu();
    satirEkle("1000", "Kredi Kartı");
    expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235");
    expect(within(screen.getByTestId("odeme-satiri-kur-1")).getByText(KART_TABAN_IBARESI)).toBeTruthy();
  });
  it("AC-46: yüzde ellinin üzerinde sapan kur uyarı doğurur ama kaydı engellemez", async () => {
    const d = kur({ detay: 1 });
    await odemeFormu();
    satirEkle("1000");
    fireEvent.change(screen.getByLabelText("Tahsilat kuru 1"), { target: { value: "90" } });
    expect(screen.getByTestId("kur-sapma").textContent).toMatch(/sapıyor/);
    // Triyaj bulgu 5: uyarıdaki günün kuru alana önerilenle aynı biçimde (41,1235; yuvarlanmamış 41,123456 değil).
    expect(screen.getByTestId("kur-sapma").textContent).toContain("(41,1235)");
    kaydet();
    await waitFor(() => expect(d.payments[0]?.kur).toBe(90));
  });
});

describe("Spec 0169 düzenleme formu", () => {
  const P = { id: 900, customerId: 1, tarih: "2027-02-01", tutar: 1000, currency: "USD", yontem: "Nakit" };
  const ac = async () => {
    await waitFor(() => expect(screen.getAllByText("Kapora/Ödeme").length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByText("Kapora/Ödeme")[0]);
    await waitFor(() => expect(screen.getByText("Ödemeyi Düzenle")).toBeTruthy());
  };
  it("AC-6 / AC-44 / Karar 34: kayıtlı kur gösterilir, günün kuruyla ezilmez, tutar değişince yeniden önerilmez", async () => {
    const d = kur({ detay: 1, payments: [{ ...P, kur: 40.5 }], rates: { usd: 45, eur: 50 } });
    await ac();
    const alan = screen.getByLabelText("Tahsilat kuru");
    expect(alan.value).toBe("40,5");
    fireEvent.change(screen.getByDisplayValue("1.000"), { target: { value: "2000" } });
    expect(screen.getByLabelText("Tahsilat kuru").value).toBe("40,5");
    kaydet();
    await waitFor(() => expect(d.payments[0].tutar).toBe(2000));
    expect(d.payments[0].kur).toBe(40.5);
  });
  it("Karar 34 / R14: kursuz kaydın düzenlemesi kendiliğinden doldurmaz; düğmeyle önerilir; boşaltılan kur silinir", async () => {
    const d = kur({ detay: 1, payments: [P] });
    await ac();
    expect(screen.getByLabelText("Tahsilat kuru").value).toBe("");
    kaydet();
    await waitFor(() => expect(screen.queryByText("Ödemeyi Düzenle")).toBeNull());
    expect("kur" in d.payments[0]).toBe(false);
    await ac();
    fireEvent.click(screen.getByLabelText(GUNUN_KURU_DUGMESI));
    expect(screen.getByLabelText("Tahsilat kuru").value).toBe("41,1235");
    kaydet();
    await waitFor(() => expect(d.payments[0].kur).toBe(41.1235));
    await ac();
    fireEvent.change(screen.getByLabelText("Tahsilat kuru"), { target: { value: "" } });
    kaydet();
    await waitFor(() => expect("kur" in d.payments[0]).toBe(false));
  });
  it("AC-43 / Karar 33: tahsil edilmemiş çekte düğme yok, ipucu; tahsil edilmiş çekte düğme var", async () => {
    kur({ detay: 1, payments: [{ ...P, yontem: "Çek", tahsilEdildi: false, vadeTarihi: "2027-03-01" }] });
    await ac();
    expect(screen.queryByLabelText(GUNUN_KURU_DUGMESI)).toBeNull();
    expect(within(screen.getByTestId("tahsilat-kur-alani")).getByText(CEK_KUR_IPUCU)).toBeTruthy();
    cleanup();
    kur({ detay: 1, payments: [{ ...P, yontem: "Çek", vadeTarihi: "2027-03-01", _cek: { id: 1, no: "C", banka: "B", durum: "tahsil", gelirTarihi: BUGUN } }] });
    await ac();
    expect(screen.getByLabelText(GUNUN_KURU_DUGMESI)).toBeTruthy();
  });
});

describe("Spec 0169 rozet ve para birimi uyarısı", () => {
  it("AC-45 / R6 / Karar 38: kuru girilmemiş alınmış döviz tahsilatta rozet; kurlu ve bekleyen çekte yok", async () => {
    kur({ detay: 1, payments: [
      { id: 901, customerId: 1, tarih: "2027-02-01", tutar: 1000, currency: "USD", yontem: "Nakit" },
      { id: 902, customerId: 1, tarih: "2027-02-02", tutar: 500, currency: "USD", yontem: "Nakit", kur: 41 },
      { id: 903, customerId: 1, tarih: "2027-02-03", tutar: 700, currency: "USD", yontem: "Çek", tahsilEdildi: false },
    ] });
    await waitFor(() => expect(screen.getAllByText("Kapora/Ödeme").length).toBe(3));
    const rozetler = screen.getAllByTestId("kur-girilmedi-rozeti");
    expect(rozetler).toHaveLength(1);
    expect(rozetler[0].textContent).toBe(KUR_GIRILMEDI_ROZETI);
  });
  it("AC-31 / R17: tahsilatı olan makinanın para birimi değişir, uyarı çıkar ve kayıt engellenmez", async () => {
    const d = kur({ detay: 1, payments: [{ id: 901, customerId: 1, tarih: "2027-02-01", tutar: 1000, currency: "USD", yontem: "Nakit" }] });
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Makina kaydını düzenle" }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole("button", { name: "Makina kaydını düzenle" })[0]);
    await waitFor(() => expect(screen.getByText("₺ Türk Lirası")).toBeTruthy());
    const pb = screen.getByText("₺ Türk Lirası").closest("select");
    expect(screen.queryByTestId("para-birimi-uyarisi")).toBeNull();
    fireEvent.change(pb, { target: { value: "EUR" } });
    expect(screen.getByTestId("para-birimi-uyarisi").textContent).toBe(PARA_BIRIMI_UYARISI);
    fireEvent.click(screen.getAllByText("Kaydet").pop());
    await waitFor(() => expect(d.customers.find(c => c.id === 1).currency).toBe("EUR"));
    // Triyaj bulgu 2: tahsilatı olmayan makinada para birimi değişse de uyarı çıkmaz.
    cleanup();
    kur({ detay: 1, payments: [] });
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Makina kaydını düzenle" }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole("button", { name: "Makina kaydını düzenle" })[0]);
    await waitFor(() => expect(screen.getByText("₺ Türk Lirası")).toBeTruthy());
    fireEvent.change(screen.getByText("₺ Türk Lirası").closest("select"), { target: { value: "EUR" } });
    expect(screen.queryByTestId("para-birimi-uyarisi")).toBeNull();
  });
});

describe("Spec 0169 yeni müşterinin ilk ödemesi", () => {
  it("AC-36 / AC-55: ilk ödeme satırının önerisi satış kuruyla aynı, kayıtta kaydın satış kuru yazılır (fark sıfır)", async () => {
    const d = kur({ customers: [] });
    fireEvent.click(screen.getByText("Yeni Müşteri"));
    fireEvent.change(screen.getByPlaceholderText("Satın alan firma / kişi"), { target: { value: "İLK DÖVİZ" } });
    fireEvent.change(screen.getByText("₺ Türk Lirası").closest("select"), { target: { value: "USD" } });
    satirEkle("1000");
    expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235");
    fireEvent.click(screen.getAllByText("Kaydet").pop());
    await waitFor(() => expect(d.payments.length).toBe(1));
    const c = d.customers[0];
    expect(c.satisKuru).toBe(41.1235);
    expect(d.payments[0].kur).toBe(c.satisKuru);
    expect(Object.keys(d.payments[0]).filter(k => k.startsWith("_"))).toEqual([]);
  });
  it("AC-36 (triyaj bulgu 1): form açıkken günün kuru yenilenirse dolmuş öneri değişmez, kayıt yine kaydın satış kurunu yazar", async () => {
    const d = kur({ customers: [] });
    fireEvent.click(screen.getByText("Yeni Müşteri"));
    fireEvent.change(screen.getByPlaceholderText("Satın alan firma / kişi"), { target: { value: "İLK DÖVİZ" } });
    fireEvent.change(screen.getByText("₺ Türk Lirası").closest("select"), { target: { value: "USD" } });
    satirEkle("1000");
    expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235");
    act(() => d.setKurlar({ usd: 42.5, eur: 48 }));
    expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("41,1235"); // önizleme o an gördüğünü tutar
    fireEvent.click(screen.getAllByText("Kaydet").pop());
    await waitFor(() => expect(d.payments.length).toBe(1));
    expect(d.customers[0].satisKuru).toBe(42.5);
    expect(d.payments[0].kur).toBe(d.customers[0].satisKuru); // aynı gün kur farkı sıfır
  });
  it("Triyaj bulgu 1: para birimi değişince dokunulmamış öneri yeni para biriminin kuruna geçer; elle yazılan kur kalır", async () => {
    kur({ customers: [] });
    fireEvent.click(screen.getByText("Yeni Müşteri"));
    const pb = () => screen.getByText("₺ Türk Lirası").closest("select");
    fireEvent.change(pb(), { target: { value: "USD" } });
    satirEkle("1000");
    satirEkle("500");
    fireEvent.change(screen.getByLabelText("Tahsilat kuru 2"), { target: { value: "40" } });
    fireEvent.change(pb(), { target: { value: "EUR" } });
    await waitFor(() => expect(screen.getByLabelText("Tahsilat kuru 1").value).toBe("47"));
    expect(screen.getByLabelText("Tahsilat kuru 2").value).toBe("40");
  });
  it("AC-35: ilk ödeme satırının geçersiz kuru kaydı durdurur", async () => {
    const d = kur({ customers: [] });
    fireEvent.click(screen.getByText("Yeni Müşteri"));
    fireEvent.change(screen.getByPlaceholderText("Satın alan firma / kişi"), { target: { value: "İLK DÖVİZ" } });
    fireEvent.change(screen.getByText("₺ Türk Lirası").closest("select"), { target: { value: "USD" } });
    satirEkle("1000");
    fireEvent.change(screen.getByLabelText("Tahsilat kuru 1"), { target: { value: "41,12345" } });
    fireEvent.click(screen.getAllByText("Kaydet").pop());
    await new Promise(r => setTimeout(r, 50));
    expect(d.customers).toHaveLength(0);
    expect(d.payments).toHaveLength(0);
  });
});

describe("Spec 0169 Kâr ve Vergi tablosu", () => {
  const DONEM = { id: 1, tur: "yillik", baslangicAy: "2027-01", bitisAy: "2027-03", girdiler: {} };
  it("AC-29 / AC-45: döviz TL satırının ibaresi ve uyarısı; kambiyo altında eksik ibaresi", () => {
    const kaynak = donemKaynaklari(DONEM, { satisVeri: satisVeri(PAYMENTS), satisSecenek, giderler: [], turler: [], hareketler: [] });
    const h = donemHesabi(DONEM, { kaynak, turler: [], factory: { name: "F" }, donemler: [DONEM], bugun: "2027-04-15" });
    render(<KarZararTablosu donem={DONEM} hesap={h} duzenlenebilir={false} girdiYaz={vi.fn()} />);
    expect(screen.getByTestId("kz-doviz-tl-ibare").textContent).toBe(KZ_METIN.dovizTlIbaresi);
    expect(screen.getByTestId("kz-doviz-tl-uyari").textContent).toBe(KZ_METIN.dovizTlUyarisi);
    expect(screen.getByTestId("kz-kur-eksik").textContent).toMatch(/\d döviz tahsilatın kuru girilmedi/);
  });
});
