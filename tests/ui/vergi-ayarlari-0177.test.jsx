// @vitest-environment jsdom
// Spec 0177 ekran: Vergi Ayarları'nda dilim kaldırma (A) ve geçici vergi oranının kendi alanı (B). Gerçek SettingsVergi, kaydedilen gövde.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { useState } from "react";
import { SettingsVergi } from "../../src/components/settings/SettingsVergi";
import { GECICI_ORAN_ETIKETI, GECICI_ORAN_IPUCU, SINIRSIZ_DILIM_UYARISI, ORAN_HATASI, TEMETTU_STOPAJ_ETIKETI } from "../../src/lib/karVergi";
import * as F from "../fixtures/0177-veri";

afterEach(cleanup);
const son = {};
const Kap = ({ ayar }) => { const [a, setA] = useState({ vergiAyarlari: ayar }); son.ayar = a.vergiAyarlari; return <SettingsVergi appSettings={a} setAppSettings={setA} flash={vi.fn()} />; };
const duzenle = () => fireEvent.click(screen.getAllByRole("button", { name: /tablosunu düzenle/ })[0]);
const kaydet = () => fireEvent.click(screen.getByTestId("vergi-tablo-kaydet"));
const satirlar = () => screen.getAllByTestId("vergi-dilim");
const degerler = () => satirlar().map(s => within(s).getAllByRole("textbox").map(i => i.value));
const kaldir = (n) => fireEvent.click(screen.getByRole("button", { name: `${n}. dilimi kaldır` }));
const geciciKutu = () => screen.getByLabelText(`${GECICI_ORAN_ETIKETI} (%)`);
const yaz = (el, v) => fireEvent.change(el, { target: { value: v } });

describe("Spec 0177 A: dilim kaldırma", () => {
  it("AC-1 / AC-8 / AC-29: her dilimin yanında yalnız simgeli kaldırma düğmesi; ipucu 'Kaldır', erişilebilir ad '<n>. dilimi kaldır'", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    expect(satirlar().length).toBe(4); // üç dilim + düzenlemenin eklediği boş satır
    satirlar().forEach((s, i) => {
      const b = within(s).getByRole("button", { name: `${i + 1}. dilimi kaldır` });
      expect(b.getAttribute("title")).toBe("Kaldır");
      expect(b.textContent.trim()).toBe("");
      expect(b.querySelector("svg")).toBeTruthy();
      expect(b.className).toMatch(/btn--danger/);
      expect(b.className).toMatch(/btn--sm/);
      const kap = b.parentElement;
      expect(kap.style.display).toBe("inline-flex");
      expect(kap.style.gap).toBe("6px");
    });
  });
  it("AC-2 / AC-3 / AC-4 / R4 / R6: kaldırma satırı düşürür, kalanların değeri ve formdaki sırası korunur, etiketler yeniden numaralanır; kayıt sıralar", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    expect(degerler()).toEqual([["300000", "20"], ["100000", "15"], ["", "27"], ["", ""]]); // kayıttaki sıra (veri bilerek sırasız)
    kaldir(2);
    expect(degerler()).toEqual([["300000", "20"], ["", "27"], ["", ""]]);
    expect(within(satirlar()[1]).getByText("2. dilim oranı (%)")).toBeTruthy();
    yaz(within(satirlar()[2]).getAllByRole("textbox")[0], "50000");
    yaz(within(satirlar()[2]).getAllByRole("textbox")[1], "10");
    kaydet();
    expect(son.ayar.tablolar[0].sahis).toEqual([{ ustSinir: 50000, oran: 10 }, { ustSinir: 300000, oran: 20 }, { ustSinir: null, oran: 27 }]);
  });
  it("AC-5: Vazgeç kaldırmayı geri alır; kayıtlı tablo değişmez", () => {
    render(<Kap ayar={F.AYAR} />);
    const once = JSON.stringify(son.ayar);
    duzenle();
    kaldir(1); kaldir(1);
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(JSON.stringify(son.ayar)).toBe(once);
    duzenle();
    expect(degerler().length).toBe(4);
  });
  it("AC-6: bütün dilimler kaldırılıp kaydedilebilir, tarife boş kalır", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    for (let i = 0; i < 4; i++) kaldir(1);
    expect(screen.queryAllByTestId("vergi-dilim")).toEqual([]);
    expect(screen.queryByTestId("vergi-sinirsiz-uyari")).toBeNull(); // boş tarifede uyarı yok (Karar 37)
    kaydet();
    expect(son.ayar.tablolar[0].sahis).toEqual([]);
    expect(screen.getByTestId("vergi-tablosu").textContent).toMatch(/Şahıs tarifesi: girilmedi/);
  });
  it("AC-9 / R5: Dilim Ekle satırı iki alanı boş ekler ve boş satır kaydedilmez", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    fireEvent.click(screen.getByRole("button", { name: /Dilim Ekle/ }));
    expect(degerler().slice(-1)).toEqual([["", ""]]);
    expect(degerler().length).toBe(5);
    kaydet();
    expect(son.ayar.tablolar[0].sahis.length).toBe(3);
  });
  it("AC-31 / R3/2: sınırsız dilim kalmayınca uyarı görünür ve kayıt engellenmez", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    expect(screen.queryByTestId("vergi-sinirsiz-uyari")).toBeNull();
    kaldir(3);
    expect(screen.getByTestId("vergi-sinirsiz-uyari").textContent).toBe(SINIRSIZ_DILIM_UYARISI);
    kaydet();
    expect(screen.queryByTestId("vergi-tablo-formu")).toBeNull();
    expect(son.ayar.tablolar[0].sahis).toEqual([{ ustSinir: 100000, oran: 15 }, { ustSinir: 300000, oran: 20 }]); // kaldırılan sınırsız dilim yok
  });
});

describe("Spec 0177 triyaj", () => {
  it("bulgu 1: dilim kaldırılınca eski hata metni yanlış satırda kalmaz; kayıt yeniden doğrular", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    yaz(within(satirlar()[1]).getAllByRole("textbox")[1], "abc");
    kaydet();
    expect(within(satirlar()[1]).getByRole("alert").textContent).toBe(ORAN_HATASI);
    kaldir(1);
    expect(degerler()[0]).toEqual(["100000", "abc"]);
    expect(screen.queryAllByRole("alert")).toEqual([]);
    kaydet();
    expect(within(satirlar()[0]).getByRole("alert").textContent).toBe(ORAN_HATASI);
    expect(screen.getAllByRole("alert").length).toBe(1);
  });
});

describe("Spec 0177 B: geçici vergi oranı alanı", () => {
  it("AC-10 / AC-32 / R7/3: alan ve ipucu var; yeri Dilim Ekle'den sonra, kurum bloğundan önce", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    const kutu = geciciKutu();
    expect(screen.getByTestId("vergi-gecici-ipucu").textContent).toBe(GECICI_ORAN_IPUCU);
    const ekle = screen.getByRole("button", { name: /Dilim Ekle/ });
    expect(ekle.compareDocumentPosition(kutu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kutu.compareDocumentPosition(screen.getByTestId("kurum-oranlari")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("AC-28 / R7/2: girilen oran kaydedilir ve düzenlemede geri gelir; boş bırakılınca anahtar oluşmaz", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    expect(geciciKutu().value).toBe("");
    kaydet();
    expect("geciciOran" in son.ayar.tablolar[0]).toBe(false);
    duzenle();
    yaz(geciciKutu(), "17,5");
    kaydet();
    expect(son.ayar.tablolar[0].geciciOran).toBe(17.5);
    duzenle();
    expect(geciciKutu().value).toBe("17.5");
    yaz(geciciKutu(), "");
    kaydet();
    expect("geciciOran" in son.ayar.tablolar[0]).toBe(false);
  });
  it("AC-18: geçersiz değer formda hata verir ve kaydedilmez; sıfır kaydedilir", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    yaz(geciciKutu(), "-1");
    kaydet();
    expect(screen.getByTestId("vergi-tablo-formu").textContent).toContain(ORAN_HATASI);
    expect("geciciOran" in son.ayar.tablolar[0]).toBe(false);
    yaz(geciciKutu(), "0");
    kaydet();
    expect(son.ayar.tablolar[0].geciciOran).toBe(0);
  });
  it("AC-19 / R13: kayıtlı tablo kartı geçici oranı temettü satırının hemen üstünde yazar; boşken '—'", () => {
    render(<Kap ayar={F.AYAR_GECICI} />);
    const s = screen.getByTestId("vergi-gecici-orani");
    expect(s.textContent).toBe(`${GECICI_ORAN_ETIKETI}: %18`);
    expect(s.nextElementSibling.getAttribute("data-testid")).toBe("vergi-temettu-orani");
    expect(s.nextElementSibling.textContent).toMatch(new RegExp(`^${TEMETTU_STOPAJ_ETIKETI}`));
    cleanup();
    render(<Kap ayar={F.AYAR} />);
    expect(screen.getByTestId("vergi-gecici-orani").textContent).toBe(`${GECICI_ORAN_ETIKETI}: —`);
  });
});
