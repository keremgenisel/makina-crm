// @vitest-environment jsdom
// Spec 0176: işlem düğmelerinde biçim birliği; ekran ölçümleri (R16: dönüştürülen her kabın düğmeleri tek biçimde), Kâr ve Vergi'nin
// dönem başlığı, Diğer Gelirler, karışık satırlar (R21), Vergi Ayarları ve form satırları. Gerçek yerleşim `yerlesim-0172.cjs`.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { useState } from "react";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { DigerGelirler } from "../../src/components/gider/DigerGelirler";
import { MalzemeManager } from "../../src/components/MalzemeManager";
import { YedekParcaSatisTab } from "../../src/components/stock/YedekParcaSatisTab";
import { Kasa } from "../../src/components/Kasa";
import { SettingsSahipsiz } from "../../src/components/settings/SettingsSahipsiz";
import { KartBolum, IslemDugmeleri } from "../../src/components/tasarim";
import { Btn } from "../../src/components/ui";
import { donemKaynaklari, donemHesabi, kapanisGoruntusu } from "../../src/lib/karVergi";
import { KAR_VERGI_YAZDIR } from "../../src/components/rapor/KarVergiRaporuDugmesi";
import { FirmaKap, GelirKap, VergiAyarKap, KarVergiKap } from "./yerlesim-0172-ekranlar";
import * as V from "../fixtures/0167-veri";
import * as G from "../fixtures/0170-veri";
import { Notes } from "../../src/components/Notes";
import { PartTypeManager } from "../../src/components/PartTypeManager";
import { SettingsKdv } from "../../src/components/settings/SettingsKdv";
import { TAM } from "../fixtures/0148-veri.js";
import { KDV, CUSTOMERS, YEDEK, PARTS } from "../fixtures/0114-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });

// R16 / AC-20: kabın bütün düğmeleri ya metinli ya yalnız simge; aynı boyut; silme danger (R4/2).
const metin = (b) => b.textContent.replace(/\s+/g, " ").trim();
const silmeMi = (b) => /(^|\b)sil\b|kaldır/i.test(`${b.getAttribute("title") || ""} ${b.getAttribute("aria-label") || ""}`) && !/bağla/i.test(metin(b));
// Karar 35 (TY): düzenle ve sil düğmeleri her zaman yalnız simge; bu yüzden metin gerektiren bir işlemle aynı satırda
// karışık satır doğar (karisik: true ile ölçülür, tek biçim şartı aranmaz).
const tekBicim = (kap, { karisik = false } = {}) => {
  const d = [...kap.querySelectorAll("button")];
  expect(d.length, kap.outerHTML.slice(0, 120)).toBeGreaterThan(0);
  const dolu = d.map(b => metin(b) !== "");
  if (!karisik) expect(dolu.every(x => x) || dolu.every(x => !x), `karışık: ${d.map(metin).join(" | ")}`).toBe(true);
  const kucuk = d.map(b => /btn--sm/.test(b.className));
  expect(kucuk.every(x => x) || kucuk.every(x => !x), "boyut").toBe(true);
  for (const b of d.filter(silmeMi)) expect(b.className, metin(b) || b.getAttribute("aria-label")).toMatch(/btn--danger/);
  return { dolu: dolu.every(x => x), d };
};
const duzenleSilMi = (b) => /(^|\s)(düzenle|sil)$|^(Düzenle|Sil)$/i.test((b.getAttribute("aria-label") || b.getAttribute("title") || "").trim());
const simgeli = (d) => d.filter(duzenleSilMi).every(b => metin(b) === "" && b.querySelector("svg"));
const kaplar = (sinif) => [...document.querySelectorAll(sinif ? `[data-islem-sinif="${sinif}"]` : "[data-islem-sinif]")];

const T = V.turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const AYAR = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 100000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25 }, geciciOran: 15 }] };
const D = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: { taksit: { sayi: "2", vadeler: ["2027-03-31", "2027-07-31"] } } };
const KV = ({ ilk = [D], perms = null }) => {
  const [l, setL] = useState(ilk);
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
    giderler={V.GIDERLER} giderTurleri={T} tedarikciler={V.tedarikciler} hesapHareketleri={V.HAREKETLER} factory={F}
    appSettings={{ kdvRates: V.KDV, vergiAyarlari: AYAR, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={perms} showToast={vi.fn()} aktifKullanici="ben" />;
};
const kapali = () => {
  const veri = { satisVeri: V.satisVeri, satisSecenek: V.satisSecenek, giderler: V.GIDERLER, turler: T, tedarikciler: V.tedarikciler, yururlukAy: "2026-01", hareketler: V.HAREKETLER };
  const h = donemHesabi(D, { kaynak: donemKaynaklari(D, veri), turler: T, factory: F, vergiAyarlari: AYAR, donemler: [D], bugun: "2027-01-10" });
  return { ...D, kapanis: kapanisGoruntusu(D, h, "2027-01-10") };
};
const donemKabi = () => screen.getByTestId("donem-eylemleri");

describe("Spec 0176 B: Kâr ve Vergi'nin dönem başlığı", () => {
  // spec 0176 Karar 35 ile: düzenle ve sil yalnız simge (eskiden AC-4: silme metinli).
  it("AC-5 / AC-6 / AC-8 / Karar 35: düzenle ve sil simge, silme danger; sıra Yazdır, Düzenle, Dönemi Kapat, Sil", () => {
    render(<KV />);
    const { d } = tekBicim(donemKabi(), { karisik: true });
    expect(donemKabi().getAttribute("data-islem-sinif")).toBe("eylem");
    expect(d.map(metin)).toEqual([KAR_VERGI_YAZDIR, "", "Dönemi Kapat", ""]);
    expect(d[1].getAttribute("aria-label")).toBe("Dönemi düzenle");
    expect(simgeli(d)).toBe(true);
    const sil = screen.getByRole("button", { name: "Dönemi sil" });
    expect(metin(sil)).toBe("");
    expect(sil.className).toMatch(/btn--danger/);
    expect(sil.querySelector("svg")).toBeTruthy();
  });
  it("AC-7: silme onayı bugünkü metniyle açılır", () => {
    render(<KV />);
    fireEvent.click(screen.getByRole("button", { name: "Dönemi sil" }));
    expect(screen.getByText(/"2026 Yıllık" çöp kutusuna taşınacak\./)).toBeTruthy();
  });
  it("AC-8: yetki kapısı değişmedi (gider_tanim yoksa Düzenle, Kapat ve Sil yok; Yazdır kalır)", () => {
    render(<KV perms={{ role: "user", permissions: JSON.stringify({ giderActions: [] }) }} />);
    expect(tekBicim(donemKabi()).d.map(metin)).toEqual([KAR_VERGI_YAZDIR]);
  });
  it("AC-9: Dönemi Kapat'ın pasiflik nedeni ve ipucusu değişmedi", () => {
    vi.setSystemTime(new Date("2026-06-10T10:00:00"));
    render(<KV />);
    const k = screen.getByTestId("donem-kapat");
    expect(k.disabled).toBe(true);
    expect(k.getAttribute("title")).toBeTruthy();
    expect(screen.getByTestId("kapatma-nedeni").textContent).toBe(k.getAttribute("title"));
  });
  it("AC-10 / Karar 35: kapanmış dönemde küme Yazdır, Yeniden Aç (simgesiz), Sil (simge)", () => {
    render(<KV ilk={[kapali()]} />);
    const { d } = tekBicim(donemKabi(), { karisik: true });
    expect(d.map(metin)).toEqual([KAR_VERGI_YAZDIR, "Yeniden Aç", ""]);
    expect(screen.getByTestId("donem-ac").querySelector("svg")).toBeNull();
  });
});

describe("Spec 0176 C: Diğer Gelirler", () => {
  const DG = ({ canDo = () => true }) => <DigerGelirler digerGelirler={G.GELIRLER} setDigerGelirler={vi.fn()} gelirTurleri={G.GELIR_TURLERI} baslangic="2026-01-01" bitis="2026-12-31" canDo={canDo} bugun="2027-01-10" />;
  it("AC-11 / AC-12 / AC-13 / AC-27: tablo kabında yalnız simge, 6 px yapı taşından, adlar aynen; başlık hücresi 90 px", () => {
    render(<DG />);
    const kap = screen.getAllByTestId("gelir-islemleri")[0];
    expect(kap.getAttribute("data-islem-sinif")).toBe("tablo");
    expect(kap.style.gap).toBe("6px");
    expect(tekBicim(kap).dolu).toBe(false);
    expect(within(kap).getByRole("button", { name: /: düzenle$/ }).getAttribute("title")).toBe("Düzenle");
    expect(within(kap).getByRole("button", { name: /: sil$/ }).getAttribute("title")).toBe("Sil");
    const th = [...document.querySelectorAll("thead th")].at(-1);
    expect(th.style.width).toBe("90px");
  });
  it("AC-14: yetki kapıları değişmedi", () => {
    render(<DG canDo={(id) => id !== "gelir_edit"} />);
    const kap = screen.getAllByTestId("gelir-islemleri")[0];
    expect(within(kap).queryByRole("button", { name: /: düzenle$/ })).toBeNull();
    expect(within(kap).getByRole("button", { name: /: sil$/ })).toBeTruthy();
  });
});

describe("Spec 0176 A/E: yapı taşı", () => {
  it("AC-18 / AC-28: üç sınıf da 6 px; KartBolum'un eylem yuvası yapı taşını (eylem) çizer", () => {
    render(<div>
      <IslemDugmeleri sinif="tablo" testId="t"><Btn small>A</Btn></IslemDugmeleri>
      <IslemDugmeleri sinif="eylem" testId="e"><Btn small>B</Btn></IslemDugmeleri>
      <IslemDugmeleri sinif="form" testId="f"><Btn small>C</Btn></IslemDugmeleri>
      <KartBolum varyant="kart" title="Kart" eylemler={<Btn small>D</Btn>}>gövde</KartBolum>
    </div>);
    for (const id of ["t", "e", "f"]) expect(screen.getByTestId(id).style.gap, id).toBe("6px");
    expect(screen.getByTestId("e").style.flexWrap).toBe("wrap");
    expect(screen.getByTestId("t").style.display).toBe("inline-flex");
    const yuva = screen.getByText("D").closest("[data-islem-sinif]");
    expect(yuva.getAttribute("data-islem-sinif")).toBe("eylem");
    expect(yuva.style.cssText).toBe(screen.getByTestId("e").style.cssText);
  });
  it("AC-15 / AC-17 / AC-22: Firma Kimliği ve Gelir Türleri yapı taşının tablo sınıfıyla, yalnız simge", () => {
    render(<FirmaKap />);
    const k = screen.getAllByTestId("kimlik-islemleri")[0];
    expect(k.getAttribute("data-islem-sinif")).toBe("tablo");
    expect(tekBicim(k).dolu).toBe(false);
    cleanup();
    render(<GelirKap />);
    const g = screen.getAllByTestId("gelir-tur-islemleri")[0];
    expect(g.getAttribute("data-islem-sinif")).toBe("tablo");
    expect(tekBicim(g).dolu).toBe(false);
  });
});

describe("Spec 0176 D, F: Vergi Ayarları, karışık satırlar ve form satırları", () => {
  it("AC-21 / AC-32 / Karar 35: Vergi Ayarları kart başlığı eylem sınıfı, yalnız simge; silme danger", () => {
    render(<VergiAyarKap />);
    const k = screen.getAllByTestId("vergi-tablosu")[0].querySelector("[data-islem-sinif]");
    expect(k.getAttribute("data-islem-sinif")).toBe("eylem");
    const { dolu, d } = tekBicim(k);
    expect(dolu).toBe(false);
    expect(simgeli(d)).toBe(true);
    expect(d.map(b => b.getAttribute("title"))).toEqual(["Düzenle", "Sil"]);
    expect(screen.getByRole("button", { name: /tablosunu sil$/ }).className).toMatch(/btn--danger/);
  });
  it("AC-29: form satırı: dilim kaldırma simge ve form sınıfında; Kâr ve Vergi'nin 'Öneriye dön'ü metinli tek düğme (Karar 27)", () => {
    render(<VergiAyarKap />);
    fireEvent.click(screen.getByRole("button", { name: /tablosunu düzenle/ }));
    const f = kaplar("form");
    expect(f.length).toBeGreaterThan(0);
    for (const k of f) expect(tekBicim(k).dolu).toBe(false);
    cleanup();
    render(<KarVergiKap girdiler={{ duzeltmeler: { alis: "1" } }} />);
    const once = screen.getAllByRole("button", { name: /öneriye dön$/ })[0];
    const kap = once.closest("[data-islem-sinif]");
    expect(kap.getAttribute("data-islem-sinif")).toBe("form");
    expect(tekBicim(kap).dolu).toBe(true);
    for (const k of kaplar("form").filter(x => x.querySelector("button"))) tekBicim(k);
  });
  it("Karar 34 (TY): Kasa'nın hesap satırı spec öncesi hâlinde (simgeli düzenle ve sil, metinli Kapat; yapı taşı dışında)", () => {
    const H = [{ id: 1, ad: "Akbank", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: 0, acilisTarihi: "2026-01-01" }];
    const Kap = () => { const [h, setH] = useState(H); const [m, setM] = useState([]);
      return <Kasa aktifKullanici="ben" kasaHesaplari={h} setKasaHesaplari={setH} hesapHareketleri={m} setHesapHareketleri={setM} payments={[]} setPayments={vi.fn()}
        customers={[]} giderler={[]} giderTurleri={[]} tedarikciler={[]} calisanlar={[]} yururlukAy="2026-01" cekler={[]} setCekler={vi.fn()} serverPermissions={null}
        showToast={vi.fn()} giderAyarlari={{ denemeDonemiBitis: "" }} kasaKapsamDisi={[]} setKasaKapsamDisi={vi.fn()} />; };
    render(<Kap />);
    const satir = screen.getAllByTestId("hesap-satiri")[0];
    const duzenle = within(satir).getByTitle("Düzenle");
    expect(duzenle.closest("[data-islem-sinif]")).toBeNull();
    const d = [...duzenle.parentElement.querySelectorAll("button")];
    expect(d.map(metin)).toEqual(["", "Kapat", ""]);
    expect(within(satir).getByTitle("Sil").getAttribute("aria-label")).toBe("Hesabı sil: Akbank");
  });
  it("AC-31 / Karar 35: Malzemeler'in liste satırında Fiyatı Güncelle metinli, düzenle ve sil simge; adlar aynen", () => {
    render(<MalzemeManager malzemeler={[TAM]} setMalzemeler={vi.fn()} parts={[]} bugun="2026-11-16" />);
    const k = screen.getAllByTestId("satir-eylemleri")[0];
    const { d } = tekBicim(k, { karisik: true });
    expect(d.map(metin)).toEqual(["Fiyatı Güncelle", "", ""]);
    expect(simgeli(d)).toBe(true);
    expect(within(k).getByRole("button", { name: `${TAM.ad} sil` })).toBeTruthy();
  });
  it("AC-31 / Karar 35: yedek parça kart satırı Btn small, düzenle ve sil simge; tahsis düğmesi çıplak <button> değil", () => {
    render(<YedekParcaSatisTab yedekParcaSatislar={[YEDEK[0]]} setYedekParcaSatislar={vi.fn()} dealers={[]} parts={PARTS} customers={[CUSTOMERS[0], CUSTOMERS[1]]} kdvRates={KDV} setPartStock={vi.fn()} setPartStockLog={vi.fn()} />);
    const k = screen.getAllByTestId("yedek-parca-eylemleri")[0];
    expect(k.getAttribute("data-islem-sinif")).toBe("eylem");
    const { d } = tekBicim(k, { karisik: true });
    expect(simgeli(d)).toBe(true);
    expect(d.map(b => b.getAttribute("aria-label")).filter(Boolean)).toEqual(["Satışı düzenle", "Satışı sil"]);
    expect(d.every(b => /\bbtn\b/.test(b.className))).toBe(true);
    expect(within(k).getByTitle("Kargo Etiketi Yazdır")).toBeTruthy();
  });
  it("AC-20 / Karar 35: Sahipsiz Kayıtlar satırı yapı taşında; bağlama metinli, sil simge", () => {
    render(<SettingsSahipsiz rawCustomers={[]} rawServices={[{ id: 5, customerId: 99, date: "2026-01-01", type: "Bakım" }]} rawPartSales={[]} rawPayments={[]} rawYedekParcaSatislar={[]} rawDealers={[]}
      setServices={vi.fn()} setPartSales={vi.fn()} setPayments={vi.fn()} setYedekParcaSatislar={vi.fn()} showToast={vi.fn()} />);
    const k = kaplar("tablo")[0];
    expect(k).toBeTruthy();
    const { d } = tekBicim(k, { karisik: true });
    expect(d.map(metin)).toEqual(["Müşteriye Bağla", ""]);
    expect(simgeli(d)).toBe(true);
  });
});

// Karar 35 (TY): Notlar, Parça Tipleri ve KDV Oranları'nın silme (ve düzenleme) düğmeleri öteki düğmelerle aynı: Btn small, simge.
describe("Spec 0176 Karar 35: Notlar, Parça Tipleri ve KDV Oranları", () => {
  const btnSimge = (b, varyant) => { expect(b.className).toMatch(/btn--sm/); expect(b.className).toMatch(new RegExp(`btn--${varyant}`)); expect(metin(b)).toBe(""); expect(b.querySelector("svg")).toBeTruthy(); };
  it("Notlar: notu sil düğmesi Btn small danger, simge", () => {
    render(<Notes notes={[{ id: 1, content: "Deneme notu", createdAt: "2027-01-01T10:00:00" }]} setNotes={vi.fn()} aktifKullanici="" />);
    btnSimge(screen.getByRole("button", { name: "Notu sil" }), "danger");
  });
  it("Parça Tipleri: adı düzenle ghost, parça tipini sil danger; ikisi Btn small simge", () => {
    render(<PartTypeManager partTypeDefs={[{ id: "tip_1", ad: "Rulman", renk: "blu" }]} setPartTypeDefs={vi.fn()} />);
    btnSimge(screen.getByTitle("Adı düzenle"), "ghost");
    btnSimge(screen.getByTitle("Parça tipini sil"), "danger");
  });
  it("KDV Oranları: dönemi sil düğmesi Btn small danger, simge; tek dönemde pasif", () => {
    const { unmount } = render(<SettingsKdv appSettings={{ kdvRates: [{ from: "2020-01-01", rate: 18 }, { from: "2023-07-10", rate: 20 }] }} setAppSettings={vi.fn()} />);
    const d = screen.getAllByRole("button", { name: "Bu dönemi sil" });
    expect(d).toHaveLength(2);
    d.forEach(b => btnSimge(b, "danger"));
    unmount();
    render(<SettingsKdv appSettings={{ kdvRates: [{ from: "2020-01-01", rate: 18 }] }} setAppSettings={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Bu dönemi sil" }).disabled).toBe(true);
  });
});
