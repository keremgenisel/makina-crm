// @vitest-environment jsdom
// Spec 0172 (jsdom): düğmelerin biçimi, erişilebilir adları ve davranışı, stillerin varlığı, yapı. Gerçek yerleşim (hiza, kırpma,
// taşma) Electron'da `tests/yerlesim-0172.test.js` ile ölçülür; jsdom yerleşim yapmaz.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { FirmaKap, GelirKap, VergiAyarKap, KarVergiKap, AnalizKap, AnasayfaKap } from "./yerlesim-0172-ekranlar";
import { kimlikSilmeOnayMetni } from "../../src/lib/firmaKimligi";
import { KURUM_ALANLARI, MALI_ALANLAR } from "../../src/lib/karVergi";
import * as V from "../fixtures/0172-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
const metinDugumu = (el) => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());

describe("Spec 0172 A: Firma Kimliği işlem düğmeleri", () => {
  const duzenle = () => screen.getByRole("button", { name: "01.06.2026 kimlik satırını düzenle" });
  const sil = () => screen.getByRole("button", { name: "01.06.2026 kimlik satırını sil" });
  it("AC-1 / AC-2: iki düğme metin taşımaz, yalnız simge gösterir", () => {
    render(<FirmaKap />);
    for (const b of [duzenle(), sil()]) { expect(metinDugumu(b)).toBe(false); expect(b.textContent.trim()).toBe(""); expect(b.querySelector("svg")).toBeTruthy(); }
  });
  it("AC-3 / AC-4: title kısa ('Düzenle', 'Sil'); erişilebilir ad spec öncesiyle aynı uzun metin ve title'dan farklı", () => {
    render(<FirmaKap />);
    expect(duzenle().getAttribute("title")).toBe("Düzenle");
    expect(sil().getAttribute("title")).toBe("Sil");
    expect(duzenle().getAttribute("aria-label")).not.toBe(duzenle().getAttribute("title"));
    expect(sil().getAttribute("aria-label")).not.toBe(sil().getAttribute("title"));
  });
  it("AC-5: düzenleme düğmesi satırı aynı değerlerle düzenleme kipinde açar", () => {
    render(<FirmaKap />);
    fireEvent.click(duzenle());
    const f = within(screen.getByTestId("kimlik-formu"));
    expect(f.getByDisplayValue("Altuntaş Ltd.")).toBeTruthy();
    expect(f.getByDisplayValue("2026-06-01")).toBeTruthy();
  });
  it("AC-6: silme düğmesi bugünkü onay penceresini aynı metinle açar", () => {
    render(<FirmaKap />);
    fireEvent.click(sil());
    expect(screen.getByText("Kimlik satırı silinsin mi?")).toBeTruthy();
    expect(screen.getByText(kimlikSilmeOnayMetni(V.FIRMA, V.FIRMA.kimlikGecmisi[1]))).toBeTruthy();
  });
  it("AC-7 / AC-35 (stil): işlem sütunu 90 piksel genişlik, düğmeler 6 piksellik gap sarmalayıcısında", () => {
    render(<FirmaKap />);
    const ths = screen.getByTestId("kimlik-listesi").querySelectorAll("thead th");
    expect(ths).toHaveLength(4);
    expect(ths[3].style.width).toBe("90px");
    for (const th of [...ths].slice(0, 3)) expect(th.style.width).toBe("");
    const s = screen.getAllByTestId("kimlik-islemleri")[0];
    expect(s.style.display).toBe("inline-flex");
    expect(s.style.gap).toBe("6px");
  });
  it("AC-40: simge boyutu 12, silme danger (iki tablo)", () => {
    render(<FirmaKap />);
    for (const b of [duzenle(), sil()]) expect(b.querySelector("svg").getAttribute("width")).toBe("12");
    expect(sil().className).toMatch(/danger/);
    cleanup();
    render(<GelirKap />);
    const g = screen.getAllByTestId("gelir-tur-islemleri")[0];
    for (const b of within(g).getAllByRole("button")) expect(b.querySelector("svg").getAttribute("width")).toBe("12");
    expect(within(g).getByRole("button", { name: "SGK teşviki: sil" }).className).toMatch(/danger/);
  });
});

describe("Spec 0172 B: Gelir Türleri", () => {
  it("AC-8 (stil): Ekle düğmesi Field'in 14 piksellik alt boşluğunu taşıyan sarmalayıcıda", () => {
    render(<GelirKap />);
    const s = screen.getByTestId("gelir-tur-ekle");
    expect(s.style.marginBottom).toBe("14px");
    expect(within(s).getByRole("button", { name: /Ekle/ })).toBeTruthy();
  });
  it("AC-9 / AC-10: düğme çifti 6 piksellik gap sarmalayıcısında; aralarında boşluk karakteri ya da kenar boşluğu yok (iki kip, Karar 39)", () => {
    render(<GelirKap />);
    const g = screen.getAllByTestId("gelir-tur-islemleri")[0];
    expect(g.style.display).toBe("inline-flex");
    expect(g.style.gap).toBe("6px");
    expect([...g.childNodes].every(n => n.nodeType === 1)).toBe(true);
    for (const b of within(g).getAllByRole("button")) expect(b.style.marginLeft).toBe("");
    fireEvent.click(within(g).getByRole("button", { name: "SGK teşviki: düzenle" }));
    const kayit = screen.getByRole("button", { name: /Kaydet/ }).parentElement;
    expect(kayit.style.gap).toBe("6px");
    expect([...kayit.childNodes].every(n => n.nodeType === 1)).toBe(true);
  });
  it("AC-11: düğmelerin işlevi ve erişilebilir adları değişmedi", () => {
    const set = vi.fn();
    render(<GelirKap setGelirTurleri={set} />);
    expect(screen.getByRole("button", { name: "Hibe: düzenle" }).getAttribute("title")).toBe("Düzenle");
    fireEvent.click(screen.getByRole("button", { name: "Hibe: düzenle" }));
    expect(screen.getByLabelText("Gelir türü adı").value).toBe("Hibe");
    fireEvent.click(screen.getByRole("button", { name: /Vazgeç/ }));
    fireEvent.click(screen.getByRole("button", { name: "Hibe: sil" }));
    expect(document.body.textContent).toMatch(/Hibe/);
  });
});

describe("Spec 0172 C: değişken yükseklikli etiketler", () => {
  it("AC-15 / R8/2 (stil): Vergi Ayarları kurum ızgarası; etiketler ve sıra aynı, alanlar satır paylaşımıyla, sütunlar repeat(4, 1fr)", () => {
    render(<VergiAyarKap />);
    fireEvent.click(screen.getByRole("button", { name: /tablosunu düzenle/ }));
    const iz = screen.getByTestId("kurum-oranlari");
    expect(iz.style.gridTemplateColumns).toBe("repeat(4, 1fr)");
    const hucreler = [...iz.children];
    expect(hucreler.map(h => h.querySelector("label").textContent)).toEqual(KURUM_ALANLARI.map(a => `${a.ad} (%)`));
    for (const h of hucreler) { expect(h.style.gridTemplateRows).toBe("subgrid"); expect(h.style.gridRow).toBe("span 3"); }
    expect(iz.style.rowGap).toBe("0px"); // sözlük: satır aralığı sıfır, etiket ile kutu arası Field'in kendi boşluğu (triyaj)
    expect(iz.style.columnGap).toBe("10px");
  });
  it("AC-15 / AC-36 (Karar 42): Kâr ve Vergi düzeltme ızgarası satır paylaşımıyla, satır aralığı sıfır; KKEG önerisi KKEG alanının üçüncü öğesinde (hata metniyle aynı sarmalayıcı), metni ve test kimliği aynı", () => {
    render(<KarVergiKap girdiler={{ mali: { kkeg: "abc" } }} />);
    const iz = screen.getByTestId("mali-duzeltmeler");
    expect(iz.style.gridTemplateColumns).toBe("repeat(4, 1fr)");
    expect(iz.style.rowGap).toBe("0px");
    expect(iz.style.columnGap).toBe("10px");
    const alanlar = [...iz.children];
    expect(alanlar).toHaveLength(MALI_ALANLAR.length);
    expect(alanlar.map(h => h.querySelector("label").textContent)).toEqual(MALI_ALANLAR.map(a => a.ad));
    for (const h of alanlar) expect(h.style.gridTemplateRows).toBe("subgrid");
    const kkeg = alanlar[MALI_ALANLAR.findIndex(a => a.id === "kkeg")];
    const o = screen.getByTestId("kkeg-onerisi");
    const alti = o.parentElement;
    expect(alti.parentElement).toBe(kkeg);
    expect([...kkeg.children]).toHaveLength(3); // etiket, kutu, kutunun altı (üç satır)
    expect(alti.firstElementChild.getAttribute("role")).toBe("alert"); // hata metni önerinin üstünde, aynı sarmalayıcıda
    expect(o.textContent).toMatch(/^Öneri: .*Öneriyi kullan$/);
  });
});

describe("Spec 0172 D: Analiz yoğunluk satırı", () => {
  const satirAdi = () => screen.getAllByTestId("yogunluk-model").find(e => e.textContent === V.UZUN_MODEL);
  it("AC-19 / AC-39: ad kendi öğesinde; ipucu ad öğesinde (satırda değil); alt satır kardeşi, kırpma kutusunun dışında", () => {
    render(<AnalizKap />);
    const ad = satirAdi();
    expect(ad.getAttribute("title")).toBe(V.UZUN_MODEL);
    expect(ad.style.overflow).toBe("hidden");
    expect(ad.style.textOverflow).toBe("ellipsis");
    expect(ad.style.whiteSpace).toBe("nowrap");
    expect(ad.style.minWidth).toBe("0px");
    const hucre = ad.parentElement;
    expect(hucre.style.flexDirection).toBe("column");
    expect(hucre.style.minWidth).toBe("0px");
    expect(hucre.querySelector("small").textContent).toMatch(/makina$/);
    expect(ad.contains(hucre.querySelector("small"))).toBe(false);
    expect(hucre.parentElement.getAttribute("title")).toBeNull();
  });
  it("AC-20 / AC-22: ad sütunu 90px; oran metni çubuğun altında aynı yerde", () => {
    render(<AnalizKap />);
    const satir = satirAdi().parentElement.parentElement;
    expect(satir.style.gridTemplateColumns).toBe("90px 1fr");
    expect(satir.children[1].textContent).toMatch(/servis.*\/ makina$/);
  });
  it("AC-21: Tümünü göster penceresinde aynı yapı ve ipucu", () => {
    render(<AnalizKap />);
    const kutu = [...document.querySelectorAll("section")].find(s => s.textContent.includes("Model Servis Yoğunluğu"));
    fireEvent.click(within(kutu).getByText(/Tümünü göster/));
    const pencere = document.querySelector(".modal-backdrop");
    const ad = within(pencere).getAllByTestId("yogunluk-model").find(e => e.textContent === V.UZUN_MODEL);
    expect(ad.getAttribute("title")).toBe(V.UZUN_MODEL);
    expect(ad.style.textOverflow).toBe("ellipsis");
    expect(within(pencere).getAllByTestId("yogunluk-model")).toHaveLength(8);
  });
});

describe("Spec 0172 E: Anasayfa", () => {
  it("AC-24 / AC-38 (stil): ad öğesinin kendisi küçülebilir ve kırpılır; aynısı Son Servis Talepleri'nde", () => {
    render(<AnasayfaKap />);
    for (const id of ["son-satis-ad", "son-servis-ad"]) {
      const ad = screen.getAllByTestId(id).find(e => e.textContent === V.UZUN_FIRMA);
      expect(ad, id).toBeTruthy();
      expect(ad.style.minWidth).toBe("0px");
      expect(ad.style.overflow).toBe("hidden");
      expect(ad.style.textOverflow).toBe("ellipsis");
      expect(ad.style.whiteSpace).toBe("nowrap");
    }
  });
  it("AC-38 / Karar 41 (stil): iki kart (ızgara kalemi) de küçülebilir", () => {
    render(<AnasayfaKap />);
    for (const id of ["son-satis-ad", "son-servis-ad"]) {
      const ad = screen.getAllByTestId(id).find(e => e.textContent === V.UZUN_FIRMA);
      const kart = [...document.querySelectorAll("div")].find(d => d.parentElement?.style.gridTemplateColumns === "1fr 1fr" && d.contains(ad));
      expect(kart, id).toBeTruthy();
      expect(kart.style.minWidth).toBe("0px");
    }
  });
  it("AC-25 / AC-28: ad öğesi tam adı title'da taşır; satırın title'ı değişmedi", () => {
    render(<AnasayfaKap />);
    const ad = screen.getAllByTestId("son-satis-ad").find(e => e.textContent === V.UZUN_FIRMA);
    expect(ad.getAttribute("title")).toBe(V.UZUN_FIRMA);
    expect(ad.closest("[title='Müşteri detayını aç']")).toBeTruthy();
    const sv = screen.getAllByTestId("son-servis-ad").find(e => e.textContent === V.UZUN_FIRMA);
    expect(sv.getAttribute("title")).toBe(V.UZUN_FIRMA);
    expect(sv.closest("[title='Müşteri detayını aç']")).toBeTruthy();
  });
  it("AC-26 (stil): rozet daralmaz (flexShrink 0), kırpma stili almaz", () => {
    render(<AnasayfaKap />);
    const rozet = screen.getAllByTestId("son-satis-ad").find(e => e.textContent === V.UZUN_FIRMA).previousElementSibling;
    expect(rozet.textContent).toBe("Makina");
    expect(rozet.style.flexShrink).toBe("0");
    expect(rozet.style.textOverflow).toBe("");
  });
  it("AC-27: satırın tıklaması aynı yere gider", () => {
    const git = vi.fn();
    render(<AnasayfaKap onGoCustomerDetail={git} />);
    fireEvent.click(screen.getAllByTestId("son-satis-ad").find(e => e.textContent === V.UZUN_FIRMA));
    expect(git).toHaveBeenCalledWith(1, undefined);
    fireEvent.click(screen.getAllByTestId("son-servis-ad").find(e => e.textContent === V.UZUN_FIRMA));
    expect(git).toHaveBeenLastCalledWith(1, { servisId: 10 });
  });
});
