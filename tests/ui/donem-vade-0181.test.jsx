// @vitest-environment jsdom
// Spec 0181: gerçek KarVergi (durumlu kap); dönem formunun çeyreklik önerisi, taksit tablosunda vade önerisi, yer tutucu ve not.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { VADE_ONERI_IBARESI } from "../../src/components/karvergi/VergiBlogu";
import { GECICI_DONEM_ADLARI, VADE_ONERI_NOTU, CEYREK_UYARISI } from "../../src/lib/karVergi";
import * as V from "../fixtures/0167-veri";
import * as F from "../fixtures/0175-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
const son = {};
const Kap = ({ ilk = [], factory = F.SAHIS, perms = null }) => {
  const [l, setL] = useState(ilk);
  son.l = l;
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
    giderler={V.GIDERLER} giderTurleri={F.T} tedarikciler={V.tedarikciler} hesapHareketleri={V.HAREKETLER} factory={factory}
    appSettings={{ kdvRates: V.KDV, vergiAyarlari: F.AYAR, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={perms} showToast={vi.fn()} aktifKullanici="ben" />;
};
const yeni = () => fireEvent.click(screen.getByTestId("yeni-donem"));
const gecici = () => fireEvent.click(screen.getByRole("radio", { name: "Geçici vergi dönemi" }));
const ay = (ad) => screen.getByLabelText(ad).value;
const kaydet = () => fireEvent.click(screen.getByTestId("donem-kaydet"));
const dsec = (n) => fireEvent.change(screen.getByLabelText("Dönem"), { target: { value: String(n) } });
const vade = (n) => screen.getByLabelText(`${n}. taksit vadesi`);
const G2 = { id: 31, tur: "gecici", baslangicAy: "2026-04", bitisAy: "2026-06", girdiler: { matrahElle: "100.000" } }; // triyaj (bulgu 1) ile: vergisi olan dönem
const Y = { id: 32, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12" };

describe("Spec 0181 ekran: dönem formu", () => {
  it("AC-1 / AC-2 / AC-3 / AC-4 / AC-32: dört dönemin seçimi çeyreği doldurur; liste adları çeyreklik", () => {
    render(<Kap />); yeni(); gecici();
    expect([...screen.getByLabelText("Dönem").options].slice(1).map(o => o.textContent)).toEqual([...GECICI_DONEM_ADLARI]);
    const beklenen = [["2026-01", "2026-03"], ["2026-04", "2026-06"], ["2026-07", "2026-09"], ["2026-10", "2026-12"]];
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2026" } });
    for (const n of [1, 2, 3, 4]) { dsec(n); expect([ay("Başlangıç ayı"), ay("Bitiş ayı")], String(n)).toEqual(beklenen[n - 1]); }
  });
  it("AC-5 / AC-6 / AC-7: yıl değişince o yılın çeyreği; aylar elle değişir, kümülatif aralık kaydedilir", () => {
    render(<Kap />); yeni(); gecici(); dsec(2);
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2025" } });
    expect([ay("Başlangıç ayı"), ay("Bitiş ayı")]).toEqual(["2025-04", "2025-06"]);
    fireEvent.change(screen.getByLabelText("Başlangıç ayı"), { target: { value: "2025-01" } });
    kaydet();
    expect(son.l[0]).toMatchObject({ tur: "gecici", baslangicAy: "2025-01", bitisAy: "2025-06" });
  });
  it("AC-8 / AC-51: çeyrekle bitmeyen aralıkta uyarı ve kayıt; çeyrek ortasında başlayan aralıkta uyarı yok", () => {
    render(<Kap />); yeni(); gecici();
    fireEvent.change(screen.getByLabelText("Başlangıç ayı"), { target: { value: "2026-02" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2026-06" } });
    expect(screen.queryByTestId("ceyrek-uyarisi")).toBeNull();
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2026-05" } });
    expect(screen.getByTestId("ceyrek-uyarisi").textContent).toBe(CEYREK_UYARISI);
    kaydet();
    expect(son.l).toHaveLength(1);
  });
});

describe("Spec 0181 ekran: taksit vadesi önerisi", () => {
  it("AC-12 / AC-36 / AC-26 / AC-27: geçici dönemde vade kutusu öneriyi gösterir, ibare ve not çizilir", () => {
    render(<Kap ilk={[G2]} />);
    expect(vade(1).value).toBe("2026-08-17");
    expect(screen.getByTestId("vade-onerisi").textContent).toBe(VADE_ONERI_IBARESI);
    expect(screen.getByTestId("vade-oneri-notu").textContent).toBe(VADE_ONERI_NOTU);
  });
  it("AC-35 / AC-16: öneri kayda yazılmaz; elle girilen vade yazılır ve öneri ibaresi kalkar", () => {
    render(<Kap ilk={[G2]} />);
    expect(son.l[0].girdiler.taksit).toBeUndefined();
    fireEvent.change(vade(1), { target: { value: "2026-08-18" } });
    expect(son.l[0].girdiler.taksit.vadeler).toEqual(["2026-08-18"]);
    expect(vade(1).value).toBe("2026-08-18");
    expect(screen.queryByTestId("vade-onerisi")).toBeNull();
  });
  it("AC-18 / AC-19 / AC-20 / AC-47: yıllık şahısta iki taksit, 31 Mart ve 31 Temmuz; yer tutucu önerilen sayı", () => {
    render(<Kap ilk={[Y]} />);
    expect(screen.getAllByTestId("taksit-satiri")).toHaveLength(2);
    expect([vade(1).value, vade(2).value]).toEqual(["2027-03-31", "2027-07-31"]);
    expect(screen.getByLabelText("Taksit sayısı").getAttribute("placeholder")).toBe("2");
    expect(son.l[0].girdiler).toBeUndefined();
  });
  it("AC-23 / AC-24 / AC-47: yıllık kurumda tek taksit, 30 Nisan; yer tutucu 1", () => {
    render(<Kap ilk={[{ ...Y, girdiler: F.KURUM_GIRDI }]} factory={F.LTD} />);
    expect(screen.getAllByTestId("taksit-satiri")).toHaveLength(1);
    expect(vade(1).value).toBe("2027-04-30");
    expect(screen.getByLabelText("Taksit sayısı").getAttribute("placeholder")).toBe("1");
  });
  it("AC-22 / AC-39 / AC-40: sayı değişince girilmiş vadeler korunur, fazladan taksidin vadesi boş, bire inince yalnız ilk", () => {
    render(<Kap ilk={[Y]} />);
    fireEvent.change(vade(2), { target: { value: "2027-07-20" } });
    fireEvent.change(screen.getByLabelText("Taksit sayısı"), { target: { value: "3" } });
    expect([vade(1).value, vade(2).value, vade(3).value]).toEqual(["2027-03-31", "2027-07-20", ""]);
    fireEvent.change(screen.getByLabelText("Taksit sayısı"), { target: { value: "1" } });
    expect(screen.getAllByTestId("taksit-satiri")).toHaveLength(1);
    expect(vade(1).value).toBe("2027-03-31");
    const kayit = son.l[0].girdiler.taksit.vadeler; // girilen vade kayıtta durduğu yerde (R13/2), öneri yazılmadı
    expect(kayit[0] || "").toBe("");
    expect(kayit[1]).toBe("2027-07-20");
  });
  it("triyaj bulgu 2: önerilen iki satırlı tabloda 2. satıra tutar yazınca tablo iki satır kalır, sayı kayda yazılır", () => {
    render(<Kap ilk={[Y]} />);
    fireEvent.change(screen.getByLabelText("2. taksit tutarı"), { target: { value: "500" } });
    expect(screen.getAllByTestId("taksit-satiri")).toHaveLength(2);
    expect(son.l[0].girdiler.taksit).toMatchObject({ sayi: "2", tutarlar: [undefined, "500"] });
    expect(screen.getByLabelText("2. taksit tutarı").value).toBe("500");
    expect([vade(1).value, vade(2).value]).toEqual(["2027-03-31", "2027-07-31"]); // vade önerisi sürer
  });
  it("triyaj bulgu 2: 1. satıra tutar yazınca 2. satır kaybolmaz, kullanıcı ikinci taksidi girebilir", () => {
    render(<Kap ilk={[Y]} />);
    fireEvent.change(screen.getByLabelText("1. taksit tutarı"), { target: { value: "1000" } });
    expect(screen.getAllByTestId("taksit-satiri")).toHaveLength(2);
    expect(son.l[0].girdiler.taksit.sayi).toBe("2");
    expect(screen.getByLabelText("2. taksit tutarı")).toBeTruthy();
  });
  it("triyaj bulgu 2: sayı elle girilmişse tutar yazımı sayıya dokunmaz; tek taksitli kurum önerisinde sayı yazılmaz", () => {
    render(<Kap ilk={[{ ...Y, girdiler: { taksit: { sayi: "3" } } }]} />);
    fireEvent.change(screen.getByLabelText("3. taksit tutarı"), { target: { value: "10" } });
    expect(son.l[0].girdiler.taksit.sayi).toBe("3");
    cleanup();
    render(<Kap ilk={[{ ...Y, girdiler: F.KURUM_GIRDI }]} factory={F.LTD} />);
    fireEvent.change(screen.getByLabelText("1. taksit tutarı"), { target: { value: "10" } });
    expect("sayi" in son.l[0].girdiler.taksit).toBe(false);
  });
  it("AC-25 / AC-43: şirket türü girilmemişse taksit tablosu hiç çizilmez", () => {
    render(<Kap ilk={[Y]} factory={{ name: "Altuntaş Makina" }} />);
    expect(screen.queryByTestId("taksit-tablosu")).toBeNull();
    expect(screen.queryByTestId("vade-oneri-notu")).toBeNull();
    expect(screen.getByTestId("tur-yok")).toBeTruthy(); // R11b/2: ekran uyarı şeridine düşer
  });
  it("AC-44: not ve önerilen vade yazma izni olmayan kullanıcıya da çizilir", () => {
    render(<Kap ilk={[G2]} perms={{ role: "user", permissions: JSON.stringify({ giderActions: [] }) }} />);
    expect(screen.queryByLabelText("1. taksit vadesi")).toBeNull();
    expect(screen.getByTestId("taksit-tablosu").textContent).toMatch(/17\/08\/2026/);
    expect(screen.getByTestId("vade-onerisi")).toBeTruthy();
    expect(screen.getByTestId("vade-oneri-notu").textContent).toBe(VADE_ONERI_NOTU);
  });
  it("AC-28: kapanmış dönemde donmuş vade aynen, öneri ve not yok", () => {
    render(<Kap ilk={[F.G1]} />);
    expect(screen.queryByTestId("vade-onerisi")).toBeNull();
    expect(screen.queryByTestId("vade-oneri-notu")).toBeNull();
    expect(screen.getByTestId("taksit-satiri").textContent).toMatch(/—/);
  });
});
