// @vitest-environment jsdom
// Spec 0173 (jsdom): DateInput'un varsayılan biçimi ve davranışı, AyInput'un yeni yeri ve sözleşmesi, Kâr ve Vergi'nin dönem formu.
// Görünüm eşitliği (yükseklik, kenarlık, dolgu) gerçek yerleşimde ölçülür: tests/yerlesim-0173.test.js (Electron).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { useState } from "react";
import { DateInput, AyInput, Field, Input } from "../../src/components/ui";
import { AyInput as GiderAyInput } from "../../src/components/gider/GiderAlanlari";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { AY_HATASI, AY_SIRA_HATASI, AY_UZUN_HATASI, donemHesabi, donemKaynaklari, kapanisGoruntusu } from "../../src/lib/karVergi";
import * as V from "../fixtures/0167-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Spec 0173 A: DateInput", () => {
  it("AC-1 / AC-10: çağıran görünüm vermeden paylaşılan sınıfla çizilir; tarih-saat de aynı", () => {
    render(<><DateInput aria-label="t" value="2026-05-14" onChange={() => {}} /><DateInput aria-label="ts" type="datetime-local" value="2026-05-14T10:00" onChange={() => {}} /></>);
    for (const ad of ["t", "ts"]) { const e = screen.getByLabelText(ad); expect(e.className).toBe("input"); expect(e.getAttribute("style")).toBeNull(); }
    expect(screen.getByLabelText("ts").type).toBe("datetime-local");
  });
  it("AC-9 / R1/3 (Karar 34): çağıranın sınıfı varsayılanı ezer (boş sınıf = sınıfsız); style iletilir", () => {
    render(<><DateInput aria-label="i" className="" style={{ padding: "7px 10px" }} value="" onChange={() => {}} /><DateInput aria-label="o" className="ozel" value="" onChange={() => {}} /></>);
    expect(screen.getByLabelText("i").hasAttribute("class")).toBe(false);
    expect(screen.getByLabelText("i").style.padding).toBe("7px 10px");
    expect(screen.getByLabelText("o").className).toBe("ozel");
  });
  it("AC-7: odaktayken dışarıdan gelen değer DOM'a yazılmaz, odak dışında yazılır (C5)", () => {
    const { rerender } = render(<DateInput aria-label="t" value="2024-01-15" onChange={() => {}} />);
    const e = screen.getByLabelText("t");
    e.focus();
    fireEvent.change(e, { target: { value: "2026-08-22" } });
    rerender(<DateInput aria-label="t" value="2024-01-15" onChange={() => {}} />);
    expect(e.value).toBe("2026-08-22");
    e.blur();
    rerender(<DateInput aria-label="t" value="2025-03-01" onChange={() => {}} />);
    expect(e.value).toBe("2025-03-01");
  });
  it("AC-8: girdi türleri ve dil aynen (takvim simgesi tarayıcının, tür değişmedi)", () => {
    render(<DateInput aria-label="t" value="" onChange={() => {}} />);
    expect(screen.getByLabelText("t").type).toBe("date");
    expect(screen.getByLabelText("t").getAttribute("lang")).toBe("tr");
  });
  it("AC-6 (öznitelik): devre dışı tarih kutusu disabled taşır ve satır içi zemin yok", () => {
    render(<DateInput aria-label="t" value="" onChange={() => {}} disabled />);
    expect(screen.getByLabelText("t").disabled).toBe(true);
    expect(screen.getByLabelText("t").getAttribute("style")).toBeNull();
  });
});

describe("Spec 0173 B: AyInput", () => {
  it("AC-29 / R9/2: ui.jsx'te tanımlı, gider dosyası aynı bileşeni yeniden verir", () => {
    expect(GiderAyInput).toBe(AyInput);
  });
  it("AC-13 / AC-31 / R9/5, R9/6: type month, paylaşılan sınıf, disabled iletilir; onChange değer verir, boş null", () => {
    const on = vi.fn();
    render(<><AyInput ariaLabel="a" value="2026-05" onChange={on} /><AyInput ariaLabel="b" value="" onChange={() => {}} disabled /></>);
    const a = screen.getByLabelText("a");
    expect(a.type).toBe("month");
    expect(a.className).toBe("input");
    expect(screen.getByLabelText("b").disabled).toBe(true);
    fireEvent.change(a, { target: { value: "2026-07" } });
    expect(on).toHaveBeenLastCalledWith("2026-07");
    fireEvent.change(a, { target: { value: "" } });
    expect(on).toHaveBeenLastCalledWith(null);
  });
  it("AC-30 / R9/3: Field etiketi AyInput'u girdiye bağlar (Input ile aynı)", () => {
    render(<><Field label="Ay etiketi"><AyInput value="" onChange={() => {}} /></Field><Field label="Metin"><Input value="" onChange={() => {}} /></Field></>);
    const ay = screen.getByLabelText("Ay etiketi");
    expect(ay.type).toBe("month");
    expect(document.querySelector(`label[for="${ay.id}"]`).textContent).toBe("Ay etiketi");
  });
});

describe("Spec 0173 C: Kâr ve Vergi dönem formu", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
  const D = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12" };
  const son = {};
  // 0167 ile aynı: kapanış görüntüsü motordan (gerçek donmuş dönem).
  const kapanisOf = (d) => {
    const veri = { satisVeri: V.satisVeri, satisSecenek: V.satisSecenek, giderler: V.GIDERLER, turler: V.turler, tedarikciler: V.tedarikciler, yururlukAy: "2026-01", hareketler: V.HAREKETLER };
    const h = donemHesabi(d, { kaynak: donemKaynaklari(d, veri), turler: V.turler, factory: { name: "Altuntaş Makina" }, vergiAyarlari: {}, donemler: [d], bugun: "2027-01-10" });
    return kapanisGoruntusu(d, h, "2027-01-10");
  };
  const Kap = ({ ilk = [], kapanis = false }) => {
    const [l, setL] = useState(ilk.map(d => (kapanis ? { ...d, kapanis: kapanisOf(d) } : d)));
    son.l = l;
    return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
      giderler={V.GIDERLER} giderTurleri={V.turler} tedarikciler={V.tedarikciler} hesapHareketleri={V.HAREKETLER} factory={{ name: "Altuntaş Makina" }}
      appSettings={{ kdvRates: V.KDV, vergiAyarlari: {}, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} showToast={vi.fn()} aktifKullanici="ben" />;
  };
  const yeni = () => fireEvent.click(screen.getAllByRole("button", { name: /Yeni Dönem/ })[0]);
  const ay = (ad) => screen.getByLabelText(ad);
  it("AC-11 / AC-12 / AC-13 / AC-30: başlangıç ve bitiş ayı seçiciyle (type month), etiketleri girdiye bağlı, yer tutucu yok", () => {
    render(<Kap />);
    yeni();
    for (const ad of ["Başlangıç ayı", "Bitiş ayı"]) {
      const e = ay(ad);
      expect(e.type).toBe("month");
      expect(e.className).toBe("input");
      expect(e.getAttribute("placeholder")).toBeNull();
      expect(document.querySelector(`label[for="${e.id}"]`).textContent).toBe(ad);
      expect(e.getAttribute("aria-label")).toBe(ad); // R9/3: etiket bağına ek olarak erişilebilir ad (triyaj)
    }
  });
  it("AC-14: seçilen değer YYYY-AA biçiminde kaydedilir; boşaltılan alan boş görünür ve kaydı AY_HATASI ile durdurur (form durumunun tipi kaynak taramasında, R9/6)", () => {
    render(<Kap />);
    yeni();
    fireEvent.change(ay("Başlangıç ayı"), { target: { value: "2026-03" } });
    fireEvent.change(ay("Bitiş ayı"), { target: { value: "2026-05" } });
    fireEvent.change(ay("Bitiş ayı"), { target: { value: "" } });
    expect(ay("Bitiş ayı").value).toBe("");
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    expect(son.l).toHaveLength(0);
    expect(screen.getByText(AY_HATASI)).toBeTruthy();
    fireEvent.change(ay("Bitiş ayı"), { target: { value: "2026-05" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    expect(son.l[0]).toMatchObject({ baslangicAy: "2026-03", bitisAy: "2026-05" });
  });
  it("AC-15 / AC-16 / AC-17 / AC-23: hata metinleri motorun sabitleri (boş, ters sıra, on iki ayı aşan)", () => {
    render(<Kap />);
    yeni();
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    expect(screen.getAllByText(AY_HATASI)).toHaveLength(2);
    fireEvent.change(ay("Başlangıç ayı"), { target: { value: "2026-08" } });
    fireEvent.change(ay("Bitiş ayı"), { target: { value: "2026-02" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    expect(screen.getByText(AY_SIRA_HATASI)).toBeTruthy();
    fireEvent.change(ay("Bitiş ayı"), { target: { value: "2027-09" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    expect(screen.getByText(AY_UZUN_HATASI)).toBeTruthy();
    expect(son.l).toHaveLength(0);
  });
  it("AC-18: düzenleme kipinde kayıtlı aylar seçicide dolu", () => {
    render(<Kap ilk={[D]} />);
    fireEvent.click(screen.getByRole("button", { name: "Dönemi düzenle" }));
    expect(ay("Başlangıç ayı").value).toBe("2026-01");
    expect(ay("Bitiş ayı").value).toBe("2026-12");
  });
  it("AC-19: dönem türü değişimi ay alanlarına dokunmaz", () => {
    render(<Kap />);
    yeni();
    fireEvent.change(ay("Başlangıç ayı"), { target: { value: "2026-04" } });
    fireEvent.change(ay("Bitiş ayı"), { target: { value: "2026-06" } });
    fireEvent.click(screen.getByRole("radio", { name: "Geçici vergi dönemi" }));
    expect(ay("Başlangıç ayı").value).toBe("2026-04");
    expect(ay("Bitiş ayı").value).toBe("2026-06");
  });
  it("AC-22: kapanmış dönemde düzenleme formu açılmaz (düğme yok)", () => {
    render(<Kap ilk={[D]} kapanis />);
    expect(screen.queryByRole("button", { name: "Dönemi düzenle" })).toBeNull();
    expect(screen.queryByLabelText("Başlangıç ayı")).toBeNull();
  });
});
