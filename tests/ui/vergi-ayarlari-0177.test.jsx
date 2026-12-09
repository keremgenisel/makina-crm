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
    expect(satirlar().length).toBe(3); // spec 0180 ile: düzenleme formu boş satır eklemez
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
    expect(degerler()).toEqual([["300000", "20"], ["100000", "15"], ["", "27"]]); // kayıttaki sıra (veri bilerek sırasız); spec 0180 ile boş satır yok
    kaldir(2);
    expect(degerler()).toEqual([["300000", "20"], ["", "27"]]);
    expect(within(satirlar()[1]).getByText("2. dilim oranı (%)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Dilim Ekle/ })); // spec 0180 ile: yeni satır düğmeden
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
    expect(degerler().length).toBe(3); // spec 0180 ile
  });
  it("AC-6: bütün dilimler kaldırılıp kaydedilebilir, tarife boş kalır", () => {
    render(<Kap ayar={F.AYAR} />);
    duzenle();
    for (let i = 0; i < 3; i++) kaldir(1); // spec 0180 ile: üç kayıtlı dilim, boş satır yok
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
    expect(degerler().length).toBe(4); // spec 0180 ile: üç kayıtlı dilim + eklenen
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

// ── Spec 0180: düzenleme formu kayıtlı dilimlerin sonuna boş satır eklemez (bu dosyaya eklendi, C5 / Karar 18) ──
import fs from "node:fs";
import { createRequire } from "node:module";
import { tabloDogrula, sinirsizDilimYokMu } from "../../src/lib/karVergi";
import { BOS_TARIFE_IPUCU } from "../../src/components/settings/SettingsVergi";

const require0180 = createRequire(import.meta.url);
const { BLOB_SECTIONS, AYAR_ALAN_SEKMELERI } = require0180("../../electron/serverAuth.cjs");
const oku0180 = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz0180 = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const DOSYALAR_0180 = ["src/components/settings/SettingsVergi.jsx", "src/lib/karVergi.js"];
const ALTIN_0180 = "tests/fixtures/0180-importlar-once.json";
const IZINLER_0180 = [...new Set([...oku0180("src/components/settings/serverPermissionDefs.js").matchAll(/id:\s*"([a-z0-9]+_[a-z0-9_]+)"/g)].map(m => m[1]))];
const AYARLAR_0180 = [...new Set([...Object.keys(AYAR_ALAN_SEKMELERI), ...[...oku0180("electron/db.cjs").matchAll(/appSettings\??\.(\w+)/g)].map(m => m[1])])];
const kumeler0180 = (f) => {
  const s = yorumsuz0180(oku0180(f));
  const var_ = (ad) => new RegExp(`\\b${ad}\\b`).test(s);
  return { lib: [...s.matchAll(/from\s+"([./]+(?:lib\/)?[^"]+)"/g)].map(m => m[1]).filter(x => /lib\//.test(x) || x.startsWith("./")).sort(),
    bolum: BLOB_SECTIONS.filter(var_).sort(), ayar: AYARLAR_0180.filter(var_).sort(), izin: IZINLER_0180.filter(var_).sort() };
};

describe("Spec 0180: boş dilim satırı", () => {
  // Kaydedilen tablo sıralıdır (doğrulayıcıdan); sınırsız dilim, geçici oran, kurum ve temettü dolu.
  const KAYITLI = tabloDogrula({ ...F.FORMLAR[0], geciciOran: "18" }).tablo;
  const AY = { tablolar: [KAYITLI] };
  const BOS = { tablolar: [{ ...KAYITLI, sahis: [] }] };
  const ipucu = () => screen.queryByTestId("vergi-bos-tarife-ipucu");
  const yenidenAc = () => { kaydet(); duzenle(); };
  it("AC-1: düzenlemede çizilen dilim satırı sayısı kayıttaki dilim sayısına eşit (satırın test kimliğiyle)", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    expect(screen.getAllByTestId("vergi-dilim").length).toBe(KAYITLI.sahis.length);
  });
  it("AC-2: açılışta iki alanı da boş satır yok", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    expect(degerler().filter(([u, o]) => u === "" && o === "")).toEqual([]);
  });
  it("AC-3 / AC-4: değerler ve sıra aynen; sınırsız dilim boş görünür ve dokunmadan kaydedilince sınırsız kalır", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    expect(degerler()).toEqual(KAYITLI.sahis.map(d => [d.ustSinir == null ? "" : String(d.ustSinir), String(d.oran)]));
    kaydet();
    expect(son.ayar.tablolar[0].sahis.at(-1)).toEqual({ ustSinir: null, oran: 27 });
  });
  it("AC-5: Dilim Ekle ile eklenip silinen boş satır kaydedip yeniden açınca yok", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    fireEvent.click(screen.getByRole("button", { name: /Dilim Ekle/ }));
    expect(satirlar().length).toBe(4);
    kaldir(4);
    yenidenAc();
    expect(satirlar().length).toBe(3);
    expect(degerler().filter(([u, o]) => u === "" && o === "")).toEqual([]);
  });
  it("AC-6: silinen dolu dilim kaydedip yeniden açınca yok", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    kaldir(1);
    yenidenAc();
    expect(degerler()).toEqual([["300000", "20"], ["", "27"]]);
  });
  it("AC-7: Dilim Ekle iki alanı boş bir satır ekler", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    fireEvent.click(screen.getByRole("button", { name: /Dilim Ekle/ }));
    expect(degerler()).toEqual([...KAYITLI.sahis.map(d => [d.ustSinir == null ? "" : String(d.ustSinir), String(d.oran)]), ["", ""]]);
  });
  it("AC-8: yeni oran tablosu formu tek boş dilimle açılır", () => {
    render(<Kap ayar={AY} />);
    fireEvent.click(screen.getByRole("button", { name: /Oran Tablosu Ekle/ }));
    expect(degerler()).toEqual([["", ""]]);
    expect(ipucu()).toBeNull();
  });
  it("AC-9 / AC-14: tarifesi boş tabloda dilim satırı çizilmez, başlığın altında ipucu görünür", () => {
    render(<Kap ayar={BOS} />);
    duzenle();
    expect(screen.queryAllByTestId("vergi-dilim")).toEqual([]);
    expect(ipucu().textContent).toBe(BOS_TARIFE_IPUCU);
    expect(BOS_TARIFE_IPUCU).toBe("Şahıs tarifesi girilmedi; dilim eklemek için \"Dilim Ekle\" düğmesini kullanın.");
    const baslik = screen.getByText("ŞAHIS TARİFESİ (gelir vergisi)");
    expect(baslik.nextElementSibling).toBe(ipucu());
  });
  it("AC-15: dolu tarifede ipucu yok; son dilim de kaldırılınca görünür", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    expect(ipucu()).toBeNull();
    kaldir(1); kaldir(1);
    expect(ipucu()).toBeNull();
    kaldir(1);
    expect(ipucu().textContent).toBe(BOS_TARIFE_IPUCU);
  });
  it("AC-10: doğrulayıcı tamamen boş dilimleri bugünkü gibi eler (formun ortasındaki eklenen satır dahil)", () => {
    expect(tabloDogrula(F.FORMLAR[0]).tablo.sahis.length).toBe(3);
    render(<Kap ayar={AY} />);
    duzenle();
    fireEvent.click(screen.getByRole("button", { name: /Dilim Ekle/ }));
    kaydet();
    expect(son.ayar.tablolar[0].sahis).toEqual(KAYITLI.sahis);
  });
  // Triyaj: kaynak özeti (SHA) kaldırıldı, ilgisiz meşru değişiklikte kırılırdı; güvence davranıştır (gövde birebir aynı kalır).
  it("AC-11: aç, dokunma, kaydet açılış kaydıyla birebir aynı gövdeyi yazar (doğrulayıcı ve kayıt yazıcısı davranışça değişmedi)", () => {
    for (const ayar of [AY, BOS, { tablolar: [{ ...KAYITLI, sahis: KAYITLI.sahis.slice(0, 2) }] }]) {
      render(<Kap ayar={ayar} />);
      const once = JSON.stringify(son.ayar);
      duzenle();
      kaydet();
      expect(JSON.stringify(son.ayar)).toBe(once);
      cleanup();
    }
  });
  it("AC-12: geçici vergi oranı, kurum alanları ve temettü stopajı açılışta dolu", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    expect(screen.getByLabelText("Geçici vergi oranı (%)").value).toBe("18");
    expect(screen.getByLabelText("Genel oran (%)").value).toBe("25");
    expect(screen.getByLabelText("Üretim kazancı oranı (%)").value).toBe("24");
    expect(screen.getByLabelText("Temettü stopaj oranı (%)").value).toBe("10");
  });
  // Triyaj: 0172–0175'in "yeni eklenmez" yöntemi; değişen dosyada bölüm, ayar ve izin kimliği ile src/lib içe alma kümeleri spec öncesi
  // altınla aynı (tests/fixtures/0180-importlar-once.json, `YAZ_0180=1` ile spec öncesi koddan). Bilinçli değişiklikte altın güncellenir.
  it("AC-13: yeni alan, izin ya da sunucu kuralı yok (bölüm, ayar, izin ve içe alma kümeleri spec öncesiyle aynı)", () => {
    const simdi = Object.fromEntries(DOSYALAR_0180.map(f => [f, kumeler0180(f)]));
    if (process.env.YAZ_0180) fs.writeFileSync(ALTIN_0180, JSON.stringify(simdi, null, 1));
    const altin = JSON.parse(fs.readFileSync(ALTIN_0180, "utf-8"));
    for (const f of DOSYALAR_0180) expect(simdi[f], `${f} (koruma taraması: bilinçli değişiklikte altını güncelleyin)`).toEqual(altin[f]);
  });
  it("AC-16: sınırsız dilim uyarısı yalnız dolu ve sınırsız dilimi olmayan tarifede; boş tarifede uyarı yok, ipucu var", () => {
    render(<Kap ayar={AY} />);
    duzenle();
    expect(screen.queryByTestId("vergi-sinirsiz-uyari")).toBeNull();
    kaldir(3);
    expect(screen.getByTestId("vergi-sinirsiz-uyari")).toBeTruthy();
    kaldir(1); kaldir(1);
    expect(screen.queryByTestId("vergi-sinirsiz-uyari")).toBeNull();
    expect(ipucu()).toBeTruthy();
    expect(sinirsizDilimYokMu([])).toBe(false);
  });
});
