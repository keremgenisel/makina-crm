// @vitest-environment jsdom
// Spec 0166: Ayarlar › Firma'nın "Firma Kimliği" bölümü (R6–R10/3) ve Bayiler'in fabrika düzenleme penceresi (R14, R18).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, act } from "@testing-library/react";
import { useState } from "react";
import { SettingsCompany } from "../../src/components/settings/SettingsCompany";
import { SimpleDealers } from "../../src/components/SimpleDealers";
import { MEVCUT_UNVAN_DUGMESI, KIMLIK_EKLE_DUGMESI, KIMLIK_FATURA_IPUCU, KIMLIK_EVRAK_NOTU, YURURLUGE_GIRMEDI, FABRIKA_AD_UYARISI,
  KIMLIK_UNVAN_BOS_HATASI, KIMLIK_TUR_HATASI, KIMLIK_TARIH_HATASI, kimlikAyniTarihHatasi, KIMLIK_UNVAN_UZUN_HATASI } from "../../src/lib/firmaKimligi";
import { FIRMA_TAM, SAHIS, LTD, kimlikli } from "../fixtures/0166-veri";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-03T10:00:00")); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const son = { factory: null };
const Kap = ({ ilk }) => {
  const [factory, setFactory] = useState(ilk);
  son.factory = factory;
  return <SettingsCompany factory={factory} setFactory={setFactory} appSettings={{}} setAppSettings={vi.fn()} flash={vi.fn()} />;
};
const ciz = (ilk = FIRMA_TAM) => render(<Kap ilk={ilk} />);
const bolum = () => screen.getByTestId("firma-kimligi");
const satirlar = () => screen.queryAllByTestId("kimlik-satiri").map(r => r.textContent);
const bugunGecerli = () => screen.getByTestId("bugun-gecerli-kimlik").textContent;
const formDoldur = ({ from, unvan, tur }) => {
  const b = bolum();
  if (from !== undefined) fireEvent.change(within(b).getByLabelText("Başlangıç Tarihi"), { target: { value: from } });
  if (unvan !== undefined) fireEvent.change(within(b).getByLabelText("Unvan"), { target: { value: unvan } });
  if (tur !== undefined) fireEvent.change(within(b).getByLabelText("Şirket Türü"), { target: { value: tur } });
};
const kaydet = () => fireEvent.click(screen.getByTestId("kimlik-kaydet"));
const ekle = (satir) => { fireEvent.click(screen.getByRole("button", { name: new RegExp(KIMLIK_EKLE_DUGMESI) })); formDoldur(satir); kaydet(); };

describe("Spec 0166: Firma Kimliği bölümü", () => {
  it("AC-18 (ekle) / AC-1: kimlik satırı eklenir ve firma kaydına yazılır", () => {
    ciz();
    ekle({ from: "2020-01-01", unvan: "  Altuntaş Makina Sanayi  ", tur: "sahis" });
    expect(son.factory.kimlikGecmisi).toEqual([{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }]);
    expect(satirlar()[0]).toContain("01.01.2020");
    expect(satirlar()[0]).toContain("Şahıs işletmesi");
  });
  it("AC-18 (düzenle): satır düzenlenir; tarih değişince eski satır kalkar", () => {
    ciz(kimlikli(FIRMA_TAM, [SAHIS, LTD]));
    fireEvent.click(screen.getByRole("button", { name: "01.01.2027 kimlik satırını düzenle" }));
    formDoldur({ from: "2027-02-01", unvan: "Altuntaş A.Ş.", tur: "as" });
    kaydet();
    expect(son.factory.kimlikGecmisi).toEqual([SAHIS, { from: "2027-02-01", unvan: "Altuntaş A.Ş.", tur: "as" }]);
  });
  it("AC-18 (sil) / AC-23 / AC-48: silme onay sorar, metin etkilenen tarihi yazar; liste boşalınca alan undefined", () => {
    ciz(kimlikli(FIRMA_TAM, [LTD]));
    fireEvent.click(screen.getByRole("button", { name: "01.01.2027 kimlik satırını sil" }));
    const onay = screen.getByText(/01\.01\.2027 ve sonrasında tarihli çıktılar/);
    expect(onay.textContent).toContain(FIRMA_TAM.evrakFirmaAdi);
    expect(son.factory.kimlikGecmisi).toEqual([LTD]);
    fireEvent.click(screen.getByRole("button", { name: /Evet, Sil/ }));
    expect(son.factory.kimlikGecmisi).toBeUndefined();
    expect("kimlikGecmisi" in son.factory).toBe(true); // Karar 33: anahtar undefined, JSON'da yok
    expect(screen.getByTestId("kimlik-yok")).toBeTruthy();
  });
  it("AC-48: onaydan vazgeçilirse satır kalır", () => {
    ciz(kimlikli(FIRMA_TAM, [LTD]));
    fireEvent.click(screen.getByRole("button", { name: "01.01.2027 kimlik satırını sil" }));
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(son.factory.kimlikGecmisi).toEqual([LTD]);
  });
  it("AC-19 / AC-22 / AC-49: bugün geçerli kimlik ayrıca gösterilir; geleceğe tarihli satır kabul edilir, 'yürürlüğe girmedi' taşır", () => {
    ciz(kimlikli(FIRMA_TAM, [SAHIS]));
    expect(bugunGecerli()).toContain("Altuntaş Makina Sanayi");
    expect(bugunGecerli()).toContain("Şahıs işletmesi");
    ekle({ from: "2027-01-01", unvan: LTD.unvan, tur: "ltd" });
    expect(son.factory.kimlikGecmisi).toEqual([SAHIS, LTD]);
    expect(bugunGecerli()).not.toContain("Ltd. Şti.");
    expect(screen.getAllByTestId("yururluge-girmedi").map(x => x.textContent)).toEqual([YURURLUGE_GIRMEDI]);
    expect(satirlar()[0]).toContain(YURURLUGE_GIRMEDI);
    expect(satirlar()[1]).not.toContain(YURURLUGE_GIRMEDI);
  });
  it("AC-19 / R9: tarih gelince bugünkü kimlik yeni satıra geçer", () => {
    vi.setSystemTime(new Date("2027-01-02T10:00:00"));
    ciz(kimlikli(FIRMA_TAM, [SAHIS, LTD]));
    expect(bugunGecerli()).toContain(LTD.unvan);
    expect(bugunGecerli()).toContain("Limited Şirket");
    expect(screen.queryByTestId("yururluge-girmedi")).toBeNull();
  });
  it("AC-19: liste boşken firma kaydının unvanı ve 'şirket türü girilmedi' yazar", () => {
    ciz();
    expect(bugunGecerli()).toContain(FIRMA_TAM.evrakFirmaAdi);
    expect(bugunGecerli()).toContain("Şirket türü girilmedi");
  });
  it("AC-20 / AC-21 / AC-46 / AC-47: hatalar alanın altında, kayıt yazılmaz", () => {
    ciz(kimlikli(FIRMA_TAM, [LTD]));
    ekle({ from: "2027-01-01", unvan: "   ", tur: "" });
    const b = bolum();
    expect(within(b).getByText(kimlikAyniTarihHatasi("2027-01-01"))).toBeTruthy();
    expect(within(b).getByText(KIMLIK_UNVAN_BOS_HATASI)).toBeTruthy();
    expect(within(b).getByText(KIMLIK_TUR_HATASI)).toBeTruthy();
    formDoldur({ from: "2026-02-30", unvan: "x".repeat(121), tur: "ltd" });
    kaydet();
    expect(within(b).getByText(KIMLIK_TARIH_HATASI)).toBeTruthy();
    expect(within(b).getByText(KIMLIK_UNVAN_UZUN_HATASI)).toBeTruthy();
    expect(son.factory.kimlikGecmisi).toEqual([LTD]);
  });
  it("AC-30: 'Mevcut unvanı ilk kimlik satırı olarak ekle' evrak unvanıyla doldurur, tarih ve tür kullanıcıdan", () => {
    ciz(kimlikli(FIRMA_TAM, [LTD]));
    fireEvent.click(screen.getByRole("button", { name: MEVCUT_UNVAN_DUGMESI }));
    expect(within(bolum()).getByLabelText("Unvan").value).toBe(FIRMA_TAM.evrakFirmaAdi);
    expect(within(bolum()).getByLabelText("Şirket Türü").value).toBe("");
    formDoldur({ from: "2020-01-01", tur: "sahis" });
    kaydet();
    expect(son.factory.kimlikGecmisi).toEqual([{ from: "2020-01-01", unvan: FIRMA_TAM.evrakFirmaAdi, tur: "sahis" }, LTD]);
    expect(screen.queryByRole("button", { name: MEVCUT_UNVAN_DUGMESI })).toBeNull(); // Karar 35
  });
  it("AC-31: liste doluyken 'Evrak'ta Görünen Firma Adı'nın ilk satırdan önceki belgelerin unvanı olduğu yazar", () => {
    ciz();
    expect(screen.queryByTestId("kimlik-evrak-notu")).toBeNull();
    cleanup();
    ciz(kimlikli(FIRMA_TAM, [LTD]));
    expect(screen.getByTestId("kimlik-evrak-notu").textContent).toBe(KIMLIK_EVRAK_NOTU);
  });
  it("AC-50: liste en yeni üstte", () => {
    ciz(kimlikli(FIRMA_TAM, [LTD, SAHIS, { from: "2025-06-01", unvan: "Ara", tur: "sahis" }]));
    expect(satirlar().map(t => t.slice(0, 10))).toEqual(["01.01.2027", "01.06.2025", "01.01.2020"]);
  });
  it("AC-51 / R10/3: formda tek unvan alanı ve fatura unvanının Firma Bilgileri'nde kaldığını söyleyen ipucu", () => {
    ciz();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(KIMLIK_EKLE_DUGMESI) }));
    const form = screen.getByTestId("kimlik-formu");
    expect(within(form).getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByTestId("kimlik-fatura-ipucu").textContent).toBe(KIMLIK_FATURA_IPUCU);
  });
  it("Karar 38: kimlik satırı eklemek kaydedilmemiş Firma Bilgileri formunu sıfırlamaz; Firma Bilgileri kaydı listeyi korur", () => {
    ciz(kimlikli(FIRMA_TAM, [LTD]));
    fireEvent.click(screen.getByRole("button", { name: /^Firma Bilgileri/ }));
    const telefon = screen.getByPlaceholderText("0212 493 35 86");
    fireEvent.change(telefon, { target: { value: "0332 111" } });
    ekle({ from: "2020-01-01", unvan: "Eski", tur: "sahis" });
    expect(screen.getByPlaceholderText("0212 493 35 86").value).toBe("0332 111");
    fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ }).at(-1));
    expect(son.factory.phone).toBe("0332 111");
    expect(son.factory.kimlikGecmisi).toHaveLength(2);
  });
});

describe("Spec 0166: Bayiler'in fabrika düzenleme penceresi (R14, R18)", () => {
  const SD = ({ ilk }) => {
    const [factory, setFactory] = useState(ilk);
    son.factory = factory;
    son.setFactory = setFactory;
    return <SimpleDealers dealers={[{ id: 1, name: "Ege Bayi", bayiMi: true }]} setDealers={vi.fn()} factory={factory} setFactory={setFactory} geoData={null} loadingGeo={false} showToast={vi.fn()}
      setCustomers={vi.fn()} setServices={vi.fn()} />;
  };
  const pencereyiAc = () => {
    const satir = screen.getByText("FABRİKA").closest("tr");
    fireEvent.click(within(satir).getByRole("button"));
  };
  it("AC-33: ad alanının yanında unvan değişikliğinin kimlik satırından girildiğini söyleyen uyarı", () => {
    render(<SD ilk={kimlikli(FIRMA_TAM, [LTD])} />);
    pencereyiAc();
    expect(screen.getByTestId("fabrika-ad-uyarisi").textContent).toBe(FABRIKA_AD_UYARISI);
    expect(screen.getByDisplayValue("Altuntaş Makina")).toBeTruthy(); // ad alanı düzenlenebilir kalır
  });
  it("AC-44 / R18: kayıt prevNames yazmaz ve kimlik geçmişini korur", () => {
    render(<SD ilk={kimlikli(FIRMA_TAM, [LTD])} />);
    pencereyiAc();
    fireEvent.change(screen.getByDisplayValue("Altuntaş Makina"), { target: { value: "Altuntaş Makina Yeni" } });
    fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ }).at(-1));
    expect(son.factory.name).toBe("Altuntaş Makina Yeni");
    expect(son.factory.kimlikGecmisi).toEqual([LTD]);
    expect("prevNames" in son.factory).toBe(false);
  });
  // Triyaj (bulgu 3): pencere açıkken kimlik listesi başka yerden değişirse kayıt, açılıştaki eski listeyi geri yazmaz.
  it("C2 / Karar 33: pencere açıkken eklenen ve silinen kimlik satırı kayıttan sonra yerinde kalır", () => {
    render(<SD ilk={kimlikli(FIRMA_TAM, [LTD])} />);
    pencereyiAc();
    act(() => son.setFactory(p => ({ ...p, kimlikGecmisi: [SAHIS] })));
    fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ }).at(-1));
    expect(son.factory.kimlikGecmisi).toEqual([SAHIS]);
    pencereyiAc();
    act(() => son.setFactory(p => ({ ...p, kimlikGecmisi: undefined })));
    fireEvent.click(screen.getAllByRole("button", { name: /Kaydet/ }).at(-1));
    expect(son.factory.kimlikGecmisi).toBeUndefined();
  });
});
