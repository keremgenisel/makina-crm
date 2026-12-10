// @vitest-environment jsdom
// Spec 0175: geçici vergi dönemi; gerçek KarVergi (durumlu kap), dönem formu ve vergi bloğu.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { useState } from "react";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { KZ_METIN, GECICI_DONEM_ADLARI, DORDUNCU_DONEM_IPUCU, CEYREK_UYARISI, tekOranIbaresi, mahsupIbaresi, DONEM_TURU, donemHesabi, donemKaynaklari, kapanisGoruntusu } from "../../src/lib/karVergi";
import * as V from "../fixtures/0167-veri";
import * as F from "../fixtures/0175-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-08T10:00:00") }); });
const son = {};
const Kap = ({ ilk = [], factory = F.SAHIS }) => {
  const [l, setL] = useState(ilk);
  son.l = l;
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
    giderler={V.GIDERLER} giderTurleri={F.T} tedarikciler={V.tedarikciler} hesapHareketleri={V.HAREKETLER} factory={factory}
    appSettings={{ kdvRates: V.KDV, vergiAyarlari: F.AYAR, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} showToast={vi.fn()} aktifKullanici="ben" />;
};
const yeni = () => fireEvent.click(screen.getByTestId("yeni-donem"));
const gecici = () => fireEvent.click(screen.getByRole("radio", { name: "Geçici vergi dönemi" }));
const ay = (ad) => screen.getByLabelText(ad).value;
const kaydet = () => fireEvent.click(screen.getByTestId("donem-kaydet"));
const dsec = (n) => fireEvent.change(screen.getByLabelText("Dönem"), { target: { value: String(n) } });

describe("Spec 0175 ekran: dönem formu", () => {
  it("AC-24 / AC-42: geçici seçilince dört dönem ve yıl (varsayılan bugünün yılı, ±5) listelenir", () => {
    render(<Kap />); yeni();
    expect(screen.queryByLabelText("Dönem")).toBeNull();
    gecici();
    const d = screen.getByLabelText("Dönem");
    expect([...d.options].slice(1).map(o => o.textContent)).toEqual([...GECICI_DONEM_ADLARI]);
    const y = screen.getByLabelText("Yıl");
    expect(y.value).toBe("2026");
    expect([...y.options].map(o => o.value)).toEqual(["2021", "2022", "2023", "2024", "2025", "2026", "2027", "2028", "2029", "2030", "2031"]);
  });
  // spec 0181 ile (R1; 0175 AC-25 ters çevrildi): seçilen dönem çeyreklik aralığı doldurur; kümülatif aralık elle girilir (R2).
  it("AC-25 / AC-26 / AC-43 / AC-35 / AC-41: dönem seçilince çeyreklik aralık dolar (spec 0181 ile), değiştirilebilir; gövde spec öncesi biçimde", () => {
    render(<Kap />); yeni(); gecici();
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2026-02" } });
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2025" } });
    expect(ay("Bitiş ayı")).toBe("2026-02"); // numarasız yıl aylara dokunmaz
    dsec(2);
    expect([ay("Başlangıç ayı"), ay("Bitiş ayı")]).toEqual(["2025-04", "2025-06"]);
    fireEvent.change(screen.getByLabelText("Yıl"), { target: { value: "2026" } });
    expect([ay("Başlangıç ayı"), ay("Bitiş ayı")]).toEqual(["2026-04", "2026-06"]);
    fireEvent.change(screen.getByLabelText("Başlangıç ayı"), { target: { value: "2026-01" } }); // kümülatif elle (spec 0181 R2)
    expect(ay("Başlangıç ayı")).toBe("2026-01");
    kaydet();
    expect(son.l).toHaveLength(1);
    expect(Object.keys(son.l[0]).sort()).toEqual(["baslangicAy", "bitisAy", "id", "tur"]);
    expect(son.l[0]).toMatchObject({ tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-06" });
  });
  it("AC-29 / AC-46: dördüncü dönem listede; ibare yalnız o seçiliyken", () => {
    render(<Kap />); yeni(); gecici();
    expect(screen.queryByTestId("dorduncu-donem-ipucu")).toBeNull();
    dsec(4);
    expect(screen.getByTestId("dorduncu-donem-ipucu").textContent).toBe(DORDUNCU_DONEM_IPUCU);
    expect(ay("Bitiş ayı")).toBe("2026-12");
    dsec(3);
    expect(screen.queryByTestId("dorduncu-donem-ipucu")).toBeNull();
  });
  it("AC-27 / AC-28 / AC-45: çeyrekle bitmeyen aralıkta uyarı, kayıt yine tamamlanır", () => {
    render(<Kap />); yeni(); gecici();
    fireEvent.change(screen.getByLabelText("Başlangıç ayı"), { target: { value: "2026-01" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2026-05" } });
    expect(screen.getByTestId("ceyrek-uyarisi").textContent).toBe(CEYREK_UYARISI);
    kaydet();
    expect(son.l).toHaveLength(1);
  });
  it("AC-30 / AC-44: yıllık türde seçiciler yok; yıllığa dönünce numara düşer, aylar değişmez", () => {
    render(<Kap />); yeni(); gecici(); dsec(3);
    fireEvent.click(screen.getByRole("radio", { name: "Yıllık" }));
    expect(screen.queryByLabelText("Dönem")).toBeNull();
    expect(screen.queryByTestId("ceyrek-uyarisi")).toBeNull();
    expect([ay("Başlangıç ayı"), ay("Bitiş ayı")]).toEqual(["2026-07", "2026-09"]); // spec 0181 ile: 3. dönem çeyreklik
    gecici();
    expect(screen.getByLabelText("Dönem").value).toBe("");
    expect(ay("Bitiş ayı")).toBe("2026-09");
  });
  it("AC-37 / AC-36 / AC-31: kümülatif dört dönem birlikte kaydedilir; aynı bitişli ikinci dönem çakışma metniyle reddedilir", () => {
    render(<Kap />);
    for (let n = 1; n <= 4; n++) { yeni(); gecici(); dsec(n); kaydet(); }
    expect(son.l.map(d => d.bitisAy).sort()).toEqual(["2026-03", "2026-06", "2026-09", "2026-12"]);
    yeni(); gecici();
    fireEvent.change(screen.getByLabelText("Başlangıç ayı"), { target: { value: "2026-04" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2026-06" } });
    kaydet();
    expect(screen.getByText(/çakışıyor/)).toBeTruthy();
    expect(son.l).toHaveLength(4);
  });
  it("Karar 36: düzenlemede numara boş, yıl kaydın bitiş yılı", () => {
    render(<Kap ilk={[{ id: 5, tur: "gecici", baslangicAy: "2025-04", bitisAy: "2025-06" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "Dönemi düzenle" }));
    expect(screen.getByLabelText("Dönem").value).toBe("");
    expect(screen.getByLabelText("Yıl").value).toBe("2025");
    expect([ay("Başlangıç ayı"), ay("Bitiş ayı")]).toEqual(["2025-04", "2025-06"]);
  });
});

describe("Spec 0175 ekran: vergi bloğu", () => {
  it("triyaj bulgu 1 / bulgu 3: ibare oneriVar işaretinden çizilir ve vergisiz kapanmış dönemi yazar", () => {
    const vergisiz = { ...F.G1, kapanis: { kapanisGunu: "2026-05-01", vergiNeden: KZ_METIN.oranYok, odenecekK: null, mahsupK: null, taksitler: [] } };
    render(<Kap ilk={[vergisiz, F.G2]} />);
    expect(screen.getByTestId("mahsup-ibaresi").textContent).toBe(mahsupIbaresi(DONEM_TURU.GECICI, 0, 1));
    expect(screen.getByTestId("mahsup-ibaresi").textContent).toMatch(/Vergisi hesaplanmadan kapanmış 1 dönem/);
  });
  it("AC-8 / AC-20 / AC-10: açık geçici şahıs döneminde tek oran ibaresi ve geçici mahsup ibaresi (öneriyle)", () => {
    render(<Kap ilk={[F.G1, F.G2]} />);
    expect(screen.getByTestId("donem-basligi").textContent).toMatch(/01–06/); // en geç bitişli dönem seçili gelir
    expect(screen.getByTestId("tek-oran-ibaresi").textContent).toBe(tekOranIbaresi(15));
    expect(screen.getByTestId("mahsup-ibaresi").textContent).toBe(mahsupIbaresi(DONEM_TURU.GECICI, 1234000));
    expect(within(screen.getByTestId("mahsup")).getByRole("textbox").getAttribute("placeholder")).toBe("12.340,00");
  });
  it("AC-18 / AC-19: elle mahsup kullanılır ve işaretlenir", () => {
    render(<Kap ilk={[F.G1, { ...F.G2, girdiler: { mahsup: "100" } }]} />);
    expect(screen.getByTestId("donem-basligi").textContent).toMatch(/01–06/); // en geç bitişli dönem seçili gelir
    expect(screen.getByTestId("mahsup-duzeltildi")).toBeTruthy();
  });
  it("AC-8 / Karar 34: yıllıkta, kurumda ve kapanmış geçicide tek oran ibaresi yok; yıllıkta yıllık mahsup ibaresi", () => {
    render(<Kap ilk={[F.YILLIK]} />);
    expect(screen.queryByTestId("tek-oran-ibaresi")).toBeNull();
    expect(screen.getByTestId("mahsup-ibaresi").textContent).toBe(mahsupIbaresi(DONEM_TURU.YILLIK, 0));
    cleanup();
    render(<Kap ilk={[{ ...F.G2, girdiler: F.KURUM_GIRDI }]} factory={F.LTD} />);
    expect(screen.queryByTestId("tek-oran-ibaresi")).toBeNull();
    cleanup();
    const h = donemHesabi(F.G2, { kaynak: donemKaynaklari(F.G2, F.VERI), turler: F.T, factory: F.SAHIS, vergiAyarlari: F.AYAR, donemler: [F.G2], bugun: "2026-08-01" });
    render(<Kap ilk={[{ ...F.G2, kapanis: kapanisGoruntusu(F.G2, h, "2026-08-01") }]} />);
    expect(screen.queryByTestId("tek-oran-ibaresi")).toBeNull();
    expect(screen.queryByTestId("mahsup-ibaresi")).toBeNull();
  });
});
