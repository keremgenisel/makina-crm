// @vitest-environment jsdom
// Spec 0167: Kâr ve Vergi ekranı (gerçek KarVergi, durumlu kap), Vergi Ayarları paneli ve Gider Türleri eşlemesi.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, act } from "@testing-library/react";
import { useState } from "react";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { SettingsVergi } from "../../src/components/settings/SettingsVergi";
import { GiderTurManager } from "../../src/components/settings/GiderTurManager";
import { SettingsTrash } from "../../src/components/settings/SettingsTrash";
import { OdemeHatirlatmaKarti, OdemeHatirlatmaPenceresi } from "../../src/components/gider/OdemeHatirlatma";
import { vergiTaksitHatirlatmalari } from "../../src/lib/vergiHatirlatma";
import { donemKaynaklari, donemHesabi, kapanisGoruntusu, KZ_METIN, KZ_SATIR } from "../../src/lib/karVergi";
import * as V from "../fixtures/0167-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); delete window.crmLocks; });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });

const T = V.turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }, { from: "2027-01-01", unvan: "Altuntaş Ltd.", tur: "ltd" }] };
// spec 0177 ile: geçici dönem oranını kendi alanından okur (bugünkü ilk dilim oranı 15 girildi).
const AYAR = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 100000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25, ihracat: 20, uretim: 24, asgari: 10 }, geciciOran: 15 }] };
const D = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: { taksit: { sayi: "2", vadeler: ["2027-03-31", "2027-07-31"] } } };
const son = {};
const Kap = ({ ilk = [D], factory = F, vergiAyarlari = AYAR, perms = null, setVar = true, toast = vi.fn() }) => {
  const [l, setL] = useState(ilk);
  son.l = l;
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setVar ? setL : null} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
    giderler={V.GIDERLER} giderTurleri={T} tedarikciler={V.tedarikciler} hesapHareketleri={V.HAREKETLER} factory={factory}
    appSettings={{ kdvRates: V.KDV, vergiAyarlari, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={perms} showToast={toast} aktifKullanici="ben" />;
};
const tutar = (id) => within(screen.getByTestId(`kz-satir-${id}`)).getByLabelText(/tutarı$/);

describe("Spec 0167 ekran: dönem", () => {
  it("AC-28 / AC-76: dönem yokken boş durum; dönem varken otomatik satırlar sıfır olsa da çizilir, toplamlar ve kâr yazılır", () => {
    render(<Kap ilk={[]} />);
    expect(screen.getByTestId("bos-vergi-donemi")).toBeTruthy();
    cleanup();
    render(<Kap />);
    expect(screen.getByTestId(`kz-satir-${KZ_SATIR.GENEL_URETIM}`)).toBeTruthy();
    expect(screen.getByTestId("kz-gelir-toplami")).toBeTruthy();
    expect(screen.getByTestId("kz-kar").textContent).toMatch(/Kâr|Zarar/);
    expect(screen.getByTestId("donem-kimligi").textContent).toMatch(/Şahıs/);
  });
  it("AC-9 / AC-70: yeni dönem formu; ad boşken türden üretilir ve dönem listeye girer", () => {
    render(<Kap ilk={[]} />);
    fireEvent.click(screen.getByTestId("yeni-donem"));
    fireEvent.change(screen.getByLabelText("Başlangıç ayı") /* spec 0173 ile: ay seçici, yer tutucu yok */, { target: { value: "2027-01" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2027-12" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    expect(son.l).toHaveLength(1);
    expect(son.l[0]).toMatchObject({ tur: "yillik", baslangicAy: "2027-01", bitisAy: "2027-12" });
    expect("ad" in son.l[0]).toBe(false);
    expect(screen.getByTestId("donem-basligi").textContent).toMatch(/2027 Yıllık/);
  });
  it("AC-65: aynı türde çakışan dönem formda reddedilir", () => {
    render(<Kap />);
    fireEvent.click(screen.getByTestId("yeni-donem"));
    fireEvent.change(screen.getByLabelText("Başlangıç ayı") /* spec 0173 ile: ay seçici, yer tutucu yok */, { target: { value: "2026-06" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2026-12" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    expect(screen.getByText(/çakışıyor/)).toBeTruthy();
    expect(son.l).toHaveLength(1);
  });
  it("AC-26 / AC-75: otomatik satır elle düzeltilince işaretlenir, öneri sütunda kalır; öneriye dön ile döner", () => {
    render(<Kap />);
    fireEvent.change(tutar(KZ_SATIR.SATISLAR), { target: { value: "1.000" } });
    expect(son.l[0].girdiler.duzeltmeler[KZ_SATIR.SATISLAR]).toBe("1.000");
    const satir = screen.getByTestId(`kz-satir-${KZ_SATIR.SATISLAR}`);
    expect(within(satir).getByTestId("kz-duzeltildi")).toBeTruthy();
    fireEvent.click(within(satir).getByRole("button", { name: /öneriye dön/ }));
    expect(son.l[0].girdiler.duzeltmeler[KZ_SATIR.SATISLAR]).toBeUndefined();
    expect(within(screen.getByTestId(`kz-satir-${KZ_SATIR.SATISLAR}`)).queryByTestId("kz-duzeltildi")).toBeNull();
  });
  it("AC-25 / AC-74: serbest satır eklenir, tarafı seçilir ve kâra girer; otomatik satırın taraf seçicisi yok", () => {
    render(<Kap />);
    const once = screen.getByTestId("kz-kar").textContent;
    fireEvent.change(screen.getByLabelText("Serbest satır adı"), { target: { value: "Faiz geliri" } });
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "1.000" } });
    fireEvent.click(screen.getByTestId("serbest-ekle"));
    expect(son.l[0].girdiler.serbestSatirlar).toHaveLength(1);
    expect(screen.getByTestId("kz-kar").textContent).not.toBe(once);
    expect(within(screen.getByTestId(`kz-satir-${KZ_SATIR.SATISLAR}`)).queryByRole("group")).toBeNull();
    fireEvent.change(screen.getByLabelText("Serbest satır adı"), { target: { value: " " } });
    fireEvent.click(screen.getByTestId("serbest-ekle"));
    expect(screen.getByText("Satır adı boş bırakılamaz.")).toBeTruthy();
  });
  it("AC-17 / AC-18 / AC-22 / AC-54 / AC-83: bilgi satırları (faturasız, elden, sahipsiz, eşlenmemiş tür) ve eşitlik ibaresi", () => {
    render(<Kap />);
    expect(screen.getByTestId("kz-faturasiz").textContent).toMatch(/25\.500,00 ₺/);
    expect(screen.getByTestId("kz-elden").textContent).toMatch(/Elden ödenen/);
    expect(screen.getByTestId("kz-sahipsiz").textContent).toBe(KZ_METIN.sahipsiz(1));
    expect(screen.getByTestId("kz-eslesmemis").textContent).toBe(KZ_METIN.eslesmemis(1));
    expect(screen.getByTestId("kz-esitlik").textContent).toMatch(/faturalı TL ciro/);
    expect(screen.getByTestId("kz-doviz-satislar").textContent).toMatch(/20\.300,00 USD/);
  });
  it("AC-59 / AC-29 / AC-30 / AC-78: KKEG önerisi ve ipucu; matrah elle girilince düzeltmeler salt okunur ve ibare, silinince döner", () => {
    render(<Kap />);
    expect(screen.getByTestId("kkeg-onerisi").textContent).toMatch(/Öneri/);
    expect(screen.getByTestId("kkeg-ipucu").textContent).toBe(KZ_METIN.kkegIpucu);
    fireEvent.change(screen.getByLabelText("Matrah (elle, muhasebeden)"), { target: { value: "50.000" } });
    expect(screen.getByTestId("matrah-elle-ibaresi").textContent).toBe(KZ_METIN.matrahElle);
    expect(screen.getByLabelText(/^KKEG/).disabled).toBe(true);
    expect(screen.getByTestId("matrah").textContent).toMatch(/50\.000,00 ₺/);
    fireEvent.change(screen.getByLabelText("Matrah (elle, muhasebeden)"), { target: { value: "" } });
    expect(screen.queryByTestId("matrah-elle-ibaresi")).toBeNull();
    expect(screen.getByLabelText(/^KKEG/).disabled).toBe(false);
  });
  it("AC-8 / AC-37: oran tablosu yokken tablo çizilir, vergi nedeni yazılır", () => {
    render(<Kap vergiAyarlari={{}} />);
    expect(screen.getByTestId("kar-zarar")).toBeTruthy();
    expect(screen.getByTestId("vergi-nedeni").textContent).toBe(KZ_METIN.oranYok);
  });
  it("AC-42: şirket türü girilmemişse tablo yok ve adres gösterilir", () => {
    render(<Kap factory={{ name: "X" }} />);
    expect(screen.queryByTestId("kar-zarar")).toBeNull();
    expect(screen.getByTestId("tur-yok").textContent).toMatch(/Vergi Ayarları/);
  });
  it("AC-32 / AC-33 / AC-79 / AC-80: kurum döneminde kazanç ve asgari matrah alanları; fark ve asgari nedenleri", () => {
    const as = { ...F, kimlikGecmisi: [{ from: "2020-01-01", unvan: "X A.Ş.", tur: "as" }] };
    render(<Kap factory={as} ilk={[{ ...D, girdiler: { matrahElle: "100.000" } }]} />);
    expect(screen.getByTestId("kurum-girdileri")).toBeTruthy();
    expect(screen.getByTestId("vergi-nedeni").textContent).toBe(KZ_METIN.kazancYok);
    fireEvent.change(screen.getByLabelText("Genel matrahı"), { target: { value: "60.000" } });
    expect(screen.getByTestId("vergi-nedeni").textContent).toMatch(/farklı/);
    fireEvent.change(screen.getByLabelText("Üretim kazancı matrahı"), { target: { value: "40.000" } });
    expect(screen.getByTestId("asgari-nedeni").textContent).toBe(KZ_METIN.asgariYok);
    fireEvent.change(screen.getByLabelText("Asgari vergi matrahı"), { target: { value: "500.000" } });
    expect(screen.getByTestId("vergi-uygulanan").textContent).toMatch(/Asgari vergi/);
  });
  it("AC-35 / AC-77: taksit sayısı ve tutarları; toplam ödenecekten farklıysa hata ve kapatma engellenir", () => {
    render(<Kap />);
    expect(screen.getAllByTestId("taksit-satiri")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("1. taksit tutarı"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("2. taksit tutarı"), { target: { value: "1" } });
    expect(screen.getAllByText(/ödenecek vergiden .* farklı/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("donem-kapat").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Taksit sayısı"), { target: { value: "25" } });
    expect(screen.getAllByText(/1 ile 24/).length).toBeGreaterThan(0);
  });
  it("AC-73: bitiş ayı bitmeden Kapat pasif ve nedenli", () => {
    vi.setSystemTime(new Date("2026-12-15T10:00:00"));
    render(<Kap />);
    expect(screen.getByTestId("donem-kapat").disabled).toBe(true);
    expect(screen.getByTestId("kapatma-nedeni").textContent).toBe(KZ_METIN.kapanmadi("2026-12-31"));
  });
  it("AC-10 / AC-67 / AC-12 / AC-39: kapatma rakamları dondurur; taksit işareti ayrı alanda; yeniden açınca kapanış düşer, işaret kalır", () => {
    render(<Kap />);
    fireEvent.click(screen.getByTestId("donem-kapat"));
    fireEvent.click(screen.getByRole("button", { name: /Evet, Kapat/ }));
    expect(son.l[0].kapanis).toMatchObject({ kapanisGunu: "2027-01-10", tur: "sahis", rejim: "sahis" });
    expect(screen.getByTestId("donmus-serit")).toBeTruthy();
    expect(screen.queryByLabelText("Matrah (elle, muhasebeden)")).toBeNull();
    // spec 0178 ile (R1, R17): işaret kutusu yok; ödeme girişi kapanmış dönemde açılır ve dönem kaydına bayrak yazılmaz.
    expect(screen.queryByLabelText("1. taksit ödendi")).toBeNull();
    expect(screen.getAllByTestId("taksit-ode").length).toBeGreaterThan(0);
    expect(son.l[0].kapanis.taksitler).toHaveLength(2);
    fireEvent.click(screen.getByTestId("donem-ac"));
    fireEvent.click(screen.getByRole("button", { name: /Evet, Aç/ }));
    expect("kapanis" in son.l[0]).toBe(false);
    expect("taksitOdemeleri" in son.l[0]).toBe(false);
  });
  it("AC-68: donmuş dönemde canlı veri değişirse sapma uyarısı; rakam değişmez", () => {
    const veri = { satisVeri: V.satisVeri, satisSecenek: V.satisSecenek, giderler: V.GIDERLER, turler: T, tedarikciler: V.tedarikciler, yururlukAy: "2026-01", hareketler: V.HAREKETLER };
    const h = donemHesabi(D, { kaynak: donemKaynaklari(D, veri), turler: T, factory: F, vergiAyarlari: AYAR, donemler: [D], bugun: "2027-01-10" });
    const kap = { ...kapanisGoruntusu(D, h, "2027-01-10"), satirlar: { ...kapanisGoruntusu(D, h, "2027-01-10").satirlar, [KZ_SATIR.ALIS]: { oneriK: 1, tutarK: 1 } } };
    render(<Kap ilk={[{ ...D, kapanis: kap }]} />);
    expect(screen.getByTestId("sapma-uyarisi").textContent).toMatch(/Alış/);
    expect(screen.getByTestId("kz-kar").textContent).toMatch(new RegExp(String(kap.karK / 100).slice(0, 3)));
  });
  it("AC-43 / AC-81: en çok iki dönem karşılaştırılır; üçüncü seçilince en eskisi düşer", () => {
    const l = [D, { id: 2, tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03" }, { id: 3, tur: "gecici", baslangicAy: "2026-04", bitisAy: "2026-06" }];
    render(<Kap ilk={l} />);
    const kutu = (ad) => screen.getByLabelText(`${ad} karşılaştır`);
    fireEvent.click(kutu("2026 Yıllık")); fireEvent.click(kutu("2026 Geçici (01–03)")); fireEvent.click(kutu("2026 Geçici (04–06)"));
    expect(kutu("2026 Yıllık").checked).toBe(false);
    const k = screen.getByTestId("karsilastirma");
    expect(within(k).getAllByRole("columnheader").map(c => c.textContent)).toEqual(["", "2026 Geçici (01–03)", "2026 Geçici (04–06)"]);
    expect(within(k).getByTestId("karsilastirma-karK")).toBeTruthy();
  });
  it("AC-65 (bağ): geçici dönem yıllık dönemi adıyla yazar", () => {
    render(<Kap ilk={[{ id: 2, tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03" }, D]} />);
    fireEvent.click(screen.getAllByTestId("donem-satiri").find(r => /Geçici/.test(r.textContent)));
    expect(screen.getByTestId("yillik-bagi").textContent).toMatch(/2026 Yıllık/);
  });
  it("AC-14: dönem silinince çöp kutusuna (deletedAt) gider ve listeden çıkar", () => {
    render(<Kap />);
    fireEvent.click(screen.getByRole("button", { name: "Dönemi sil" }));
    fireEvent.click(screen.getByRole("button", { name: /Sil|Evet/ }));
    expect(son.l[0].deletedAt).toBeTruthy();
    expect(screen.getByTestId("bos-vergi-donemi")).toBeTruthy();
  });
  it("Karar 41: gider_tanim izni yoksa ekran salt okunur (düğme ve alan yok)", () => {
    render(<Kap perms={{ role: "user", permissions: JSON.stringify({ giderActions: [] }) }} />);
    expect(screen.queryByTestId("yeni-donem")).toBeNull();
    expect(screen.queryByTestId("donem-kapat")).toBeNull();
    expect(screen.getByLabelText("Matrah (elle, muhasebeden)").disabled).toBe(true);
    // spec 0178 ile: işaret kutusu yok; açık dönemde ödeme düğmesi pasif (dönem kapanmadan plan kesinleşmez).
    expect(screen.queryByLabelText("1. taksit ödendi")).toBeNull();
    expect(screen.getAllByTestId("taksit-ode").every(b => b.disabled)).toBe(true);
  });
  it("AC-44: yazdır düğmesi çıktıyı Kâr ve Vergi adıyla gönderir", () => {
    const printHtml = vi.fn();
    window.appPrint = { printHtml };
    render(<Kap />);
    fireEvent.click(screen.getByTestId("kar-vergi-yazdir"));
    expect(printHtml.mock.calls[0][0]).toContain("KÂR VE VERGİ");
    expect(printHtml.mock.calls[0][2]).toMatch(/^Kar-ve-Vergi-2026-Yıllık\.pdf$/);
    delete window.appPrint;
  });
});

describe("Spec 0167 Vergi Ayarları ve Gider Türleri", () => {
  const AyarKap = ({ ilk }) => { const [a, setA] = useState(ilk); son.ayar = a; return <SettingsVergi appSettings={a} setAppSettings={setA} flash={vi.fn()} />; };
  it("AC-1 / AC-2 / AC-4: boş başlar; şahıs dilimi ve kurum oranları girilir ve kaydedilir", () => {
    render(<AyarKap ilk={{}} />);
    expect(screen.getByTestId("bos-vergi-tablo")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Oran Tablosu Ekle/ }));
    fireEvent.change(screen.getByLabelText("Geçerlilik Başlangıcı"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("1. dilim üst sınırı (TL)"), { target: { value: "158000" } });
    fireEvent.change(screen.getByLabelText("1. dilim oranı (%)"), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: /Dilim Ekle/ }));
    fireEvent.change(screen.getByLabelText("2. dilim oranı (%)"), { target: { value: "27" } });
    fireEvent.change(screen.getByLabelText("Genel oran (%)"), { target: { value: "25" } });
    fireEvent.click(screen.getByTestId("vergi-tablo-kaydet"));
    expect(son.ayar.vergiAyarlari.tablolar).toEqual([{ from: "2026-01-01", sahis: [{ ustSinir: 158000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25 } }]);
    expect(screen.getAllByTestId("vergi-tablosu")).toHaveLength(1);
  });
  it("AC-5 / AC-3: geçersiz oran ve aynı tarih reddedilir; silinince ayar undefined", () => {
    render(<AyarKap ilk={{ vergiAyarlari: AYAR }} />);
    fireEvent.click(screen.getByRole("button", { name: /Oran Tablosu Ekle/ }));
    fireEvent.change(screen.getByLabelText("Geçerlilik Başlangıcı"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("Genel oran (%)"), { target: { value: "150" } });
    fireEvent.click(screen.getByTestId("vergi-tablo-kaydet"));
    expect(screen.getByText(/zaten var/)).toBeTruthy();
    expect(screen.getByText("Oran 0 ile 100 arasında olmalı.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    fireEvent.click(screen.getByRole("button", { name: /tablosunu sil/ }));
    fireEvent.click(screen.getByRole("button", { name: /Sil|Evet/ }));
    expect("vergiAyarlari" in son.ayar).toBe(true);
    expect(son.ayar.vergiAyarlari).toBeUndefined();
  });
  it("AC-19 / AC-23 / Karar 35, 36: tür satırında kâr zarar seçicisi; rol önerisi gösterilir ama kaydedilmez; personel eşlenmez", () => {
    const Tk = () => { const [t, setT] = useState([{ id: 1, ad: "Hammadde", davranis: "normal", maliyetRolu: "urunAgaci" }, { id: 2, ad: "Maaş", davranis: "personel" }]); son.turler = t;
      return <GiderTurManager giderTurleri={t} setGiderTurleri={setT} />; };
    render(<Tk />);
    const sec = screen.getByLabelText("Hammadde kâr zarar satırı");
    expect(sec.value).toBe("");
    expect(within(sec).getAllByRole("option")[0].textContent).toMatch(/öneri: Alış/);
    expect(son.turler[0].karZararSatiri).toBeUndefined();
    fireEvent.change(sec, { target: { value: "genelUretim" } });
    expect(son.turler[0].karZararSatiri).toBe("genelUretim");
    expect(son.turler[0].maliyetRolu).toBe("urunAgaci");
    expect(screen.queryByLabelText("Maaş kâr zarar satırı")).toBeNull();
    expect(screen.getByText("İşçi ücretleri (otomatik)")).toBeTruthy();
  });
});

describe("Spec 0167 hatırlatıcı (R29/2)", () => {
  const kapali = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", kapanis: { kapanisGunu: "2027-01-10", taksitler: [{ id: "t1", sira: 1, vade: "2027-03-31", tutarK: 500000 }, { id: "t2", sira: 2, vade: "2027-07-31", tutarK: 500000 }] } };
  const sonuc = { sayilar: { gecmis: 0, yaklasan: 0 }, esikGun: 7, gecmisSatirlar: [], yaklasanSatirlar: [] };
  it("AC-61: kart vergi verilince dört sayı, verilmezse üç; pencerede dördüncü bölüm ve süzgeç ibaresi", () => {
    const vergi = vergiTaksitHatirlatmalari([kapali], { esikGun: 7 }, "2027-04-02");
    render(<OdemeHatirlatmaKarti sonuc={sonuc} vergi={vergi} onClick={vi.fn()} />);
    expect(screen.getByTestId("hatirlatma-vergi-sayi").textContent).toMatch(/^1/);
    cleanup();
    render(<OdemeHatirlatmaKarti sonuc={sonuc} onClick={vi.fn()} />);
    expect(screen.queryByTestId("hatirlatma-vergi-sayi")).toBeNull();
    cleanup();
    render(<OdemeHatirlatmaPenceresi sonuc={sonuc} vergi={vergi} onClose={vi.fn()} />);
    expect(screen.getAllByTestId("hatirlatma-vergi-satiri")[0].textContent).toMatch(/2026 Yıllık · 1\/2\. taksit/);
    expect(screen.getByTestId("vergi-suzgec-ibaresi").textContent).toBe(KZ_METIN.hatirlatmaIbaresi);
    expect(screen.queryByTestId("hatirlatma-bos")).toBeNull();
  });
  act;
});

// ── Triyaj 2026-12-03 ──
const kilitler = (rows) => { window.crmLocks = { list: vi.fn(() => Promise.resolve(rows)), acquire: vi.fn(async () => ({ ok: true })), release: vi.fn(async () => ({})) }; };
const L = (id, locked_by = "ofis") => ({ entity_type: "vergi_donemi", entity_id: String(id), locked_by, locked_at: "2027-01-10T10:00:00" });

describe("Spec 0167 triyaj (bulgu 1): ekranda kapatma kuralı", () => {
  it("geçersiz tutar yazılınca Kapat pasif ve nedenli; düzeltilince açılır", () => {
    render(<Kap />);
    fireEvent.change(tutar(KZ_SATIR.AMORTISMAN), { target: { value: "abc" } });
    expect(screen.getByTestId("donem-kapat").disabled).toBe(true);
    expect(screen.getByTestId("kapatma-nedeni").textContent).toMatch(/Geçersiz tutar/);
    fireEvent.change(tutar(KZ_SATIR.AMORTISMAN), { target: { value: "1.000" } });
    expect(screen.getByTestId("donem-kapat").disabled).toBe(false);
  });
  it("oran tablosu yokken kapatılabilir; onay metni vergisiz kapanacağını söyler", () => {
    render(<Kap vergiAyarlari={{}} />);
    fireEvent.click(screen.getByTestId("donem-kapat"));
    expect(screen.getByText(/Vergi hesaplanmadan kapanacak/)).toBeTruthy();
  });
});

describe("Spec 0167 triyaj (bulgu 2): okumak kilit almaz", () => {
  it("ekranı açmak kilit almaz; ilk girdi yazımında alınır", async () => {
    kilitler([]);
    render(<Kap />);
    await act(async () => {});
    expect(window.crmLocks.acquire).not.toHaveBeenCalled();
    expect(screen.getByTestId("kar-zarar")).toBeTruthy();
    fireEvent.change(tutar(KZ_SATIR.AMORTISMAN), { target: { value: "1" } });
    await act(async () => {});
    expect(window.crmLocks.acquire).toHaveBeenCalledWith("vergi_donemi", "1", false);
  });
  it("dönem başkasında açıkken detay yine çizilir; yazım, kapatma ve taksit işareti reddedilir", async () => {
    kilitler([L(1)]);
    const toast = vi.fn();
    render(<Kap toast={toast} />);
    await act(async () => {});
    expect(screen.getByTestId("kar-zarar")).toBeTruthy();
    fireEvent.change(tutar(KZ_SATIR.AMORTISMAN), { target: { value: "1" } });
    expect(son.l[0].girdiler.elleSatirlar).toBeUndefined();
    expect(toast).toHaveBeenCalled();
    expect(screen.queryByLabelText("1. taksit ödendi")).toBeNull(); // spec 0178 ile: işaret kutusu kalktı
    fireEvent.click(screen.getByTestId("donem-kapat"));
    fireEvent.click(screen.getByRole("button", { name: /Evet, Kapat/ }));
    expect(son.l[0].kapanis).toBeUndefined();
  });
});

describe("Spec 0167 triyaj (bulgu 6, 7): donmuş düzeltmeler ve serbest satır hatası", () => {
  it("donmuş dönemde mali düzeltmeler salt okunur çizilir", () => {
    render(<Kap ilk={[{ ...D, girdiler: { ...D.girdiler, mali: { kkeg: "7.500" } } }]} />);
    fireEvent.click(screen.getByTestId("donem-kapat"));
    fireEvent.click(screen.getByRole("button", { name: /Evet, Kapat/ }));
    expect(screen.getByTestId("donmus-mali-kkeg").textContent).toMatch(/7\.500,00 ₺/);
    expect(screen.getByTestId("donmus-matrah-turetilen")).toBeTruthy();
  });
  it("serbest satırın geçersiz tutarı hata yazar", () => {
    render(<Kap ilk={[{ ...D, girdiler: { serbestSatirlar: [{ id: "s1", ad: "Faiz", taraf: "gelir", tutar: "x" }] } }]} />);
    expect(within(screen.getByTestId("kz-serbest-satir")).getByText("Tutar sayı olmalı.")).toBeTruthy();
  });
});

describe("Spec 0167 triyaj (bulgu 4, 5): Çöp Kutusu", () => {
  const Cop = ({ ilk, perms = null, toast = vi.fn() }) => {
    const [l, setL] = useState(ilk); son.cop = l;
    return <SettingsTrash rawVergiDonemleri={l} setVergiDonemleri={setL} giderYetki serverPermissions={perms} showToast={toast}
      rawCustomers={[]} rawServices={[]} rawPartSales={[]} rawPayments={[]} rawDealers={[]} rawStock={[]} rawNotes={[]} rawKalipDefs={[]} rawCustomModels={[]} rawParts={[]}
      rawTeklifler={[]} rawFaturalar={[]} rawUretimFormlari={[]} setCustomers={vi.fn()} setServices={vi.fn()} setPartSales={vi.fn()} setPayments={vi.fn()}
      setDealers={vi.fn()} setStock={vi.fn()} setNotes={vi.fn()} setKalipDefs={vi.fn()} setParts={vi.fn()} setCustomModels={vi.fn()} appSettings={{}} />;
  };
  const z = new Date().toISOString();
  it("AC-69: aynı adda canlı dönem varken geri alınmaz", () => {
    const toast = vi.fn();
    render(<Cop toast={toast} ilk={[{ id: 1, ad: "Ç1", tur: "gecici", baslangicAy: "2025-01", bitisAy: "2025-03", deletedAt: z }, { id: 2, ad: "Ç1", tur: "gecici", baslangicAy: "2025-07", bitisAy: "2025-09" }]} />);
    fireEvent.click(screen.getByRole("button", { name: /Geri Al/ }));
    expect(son.cop[0].deletedAt).toBe(z);
    expect(toast.mock.calls[0][0]).toMatch(/adında bir vergi dönemi zaten var/);
  });
  it("bulgu 5: tür içi ay çakışması varken geri alınmaz; çakışma yoksa geri alınır", () => {
    const toast = vi.fn();
    render(<Cop toast={toast} ilk={[{ id: 1, ad: "Ç1", tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03", deletedAt: z }, { id: 2, tur: "gecici", baslangicAy: "2026-02", bitisAy: "2026-03" }]} />); // spec 0175 ile (R22): geçicide çakışma aynı bitiş ayıdır
    fireEvent.click(screen.getByRole("button", { name: /Geri Al/ }));
    expect(son.cop[0].deletedAt).toBe(z);
    expect(toast.mock.calls[0][0]).toMatch(/çakışıyor/);
    cleanup();
    render(<Cop ilk={[{ id: 1, ad: "Ç1", tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03", deletedAt: z }, { id: 3, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12" }]} />);
    fireEvent.click(screen.getByRole("button", { name: /Geri Al/ }));
    expect(son.cop[0].deletedAt).toBeUndefined();
  });
  it("bulgu 4: gider_tanim izni olmayan kullanıcıda vergi dönemi satırı yok", () => {
    render(<Cop perms={{ role: "user", permissions: JSON.stringify({ giderActions: ["gider_add"] }) }} ilk={[{ id: 1, ad: "Ç1", tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03", deletedAt: z }]} />);
    expect(screen.queryByText(/Ç1 · 01\.2026/)).toBeNull();
    cleanup();
    render(<Cop ilk={[{ id: 1, ad: "Ç1", tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03", deletedAt: z }]} />);
    expect(screen.getByText("Ç1 · 01.2026 – 03.2026")).toBeTruthy();
  });
});
