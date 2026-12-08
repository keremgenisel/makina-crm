// Spec 0164: yatırım teşvik belgeli satışta KDV istisnası. Saf motor (kapı, dönüş şekli, tahsil oranı, kart tabanı, tek yazıcı,
// doğrulama, alan alan form taşıyıcısı), rapor motoru ve çıktısı, KDV karşılaştırması ve kaynak taramaları. Ekranlar
// tests/ui/kdv-istisnasi-0164*.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { SALE_TYPES } from "../src/lib/constants";
import { calcKDV, satisKdvBolumu, tahsilEdilecekKdv, tahsilKdvOrani, calcKalanBorc, kdvIstisnaliEtkinMi } from "../src/lib/utils";
import * as ST from "../src/lib/satisTipi";
import * as IHR from "../src/lib/ihracKayitli";
import {
  kdvIstisnasiSecilebilirMi, kdvIstisnasiUygula, kdvIstisnasiFormu, kdvIstisnasiDogrula, ISTISNA_TEVKIFAT_HATASI, ISTISNA_IHRAC_HATASI,
  BELGE_NO_UZUN_HATASI, DAYANAK_IBARESI, ISTISNA_RAPOR_BASLIK, ISTISNA_RAPOR_DIPNOTU, ISTISNA_KDV_OZETI_DIPNOTU, istisnaNumarasizMetni,
  ISTISNA_DETAY_BASLIK, kdvIstisnaRozeti, kdvIstisnaRozetGosterilirMi, kdvIstisnasiExportHucreleri,
} from "../src/lib/kdvIstisnasi";
import { satisTevkifatDogrula, kartTabanKaydi, kartTabanIsaretle, kartTabaniEskiMi, makinaKartTabaniEskiMi, satisTevkifatOzeti, SATIS_TEVKIFAT_KART_UYARISI } from "../src/lib/satisTevkifat";
import { kalipKartHesabi, kalipSatisOrtak, kalipGuncelle, kalipSatisiEkle } from "../src/lib/kalipSatisi";
import { ilkSatisOdemeleri } from "../src/lib/makinaOdeme";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { satisKdvAylar } from "../src/lib/giderKdv";
import { kdvKarsilastir } from "../src/lib/gider";
import { iceAktarmaBirlestir } from "../src/components/settings/SettingsImport";
import { KDV, FAB, FY, KI, ISTISNALI, KIYAS, IST_MAKINA, IST_PARTI, veriOf, SECENEK } from "./fixtures/0164-veri";
import { KK_AYAR } from "./fixtures/0079-veri";

const oku = (f) => readFileSync(f, "utf8");
const kodu = (f) => oku(f).replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map(l => l.replace(/(^|[^:"'`])\/\/.*$/, "$1")).join("\n");
const dosyalar = (kok) => readdirSync(kok).flatMap(a => { const p = path.join(kok, a); return statSync(p).isDirectory() ? dosyalar(p) : /\.(jsx?|cjs|mjs)$/.test(a) ? [p] : []; });
const T5 = { tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 };
const IK = { ihracKayitli: true };
const M = { faturali: FY, ...KI };

describe("Spec 0164: seçici yaprak modülü ve satış tipi (AC-6, AC-58, C1, C13)", () => {
  it("AC-58: dört paylaşılan fonksiyon lib/satisTipi.js'ten; ihracKayitli.js aynı nesneleri yeniden dışa verir", () => {
    for (const ad of ["satisTipiSecenekleri", "satisTipiSecimi", "satisTipiUygula", "satisTipiPilStili"]) {
      expect(typeof ST[ad], ad).toBe("function");
      expect(IHR[ad], ad).toBe(ST[ad]);
    }
    expect(IHR.IHRAC_SECENEK).toBe(ST.IHRAC_SECENEK);
  });
  it("AC-58 / C13: kdvIstisnasi.js ile ihracKayitli.js birbirini içe almaz; satisTipi.js ikisini de almaz", () => {
    expect(kodu("src/lib/kdvIstisnasi.js")).not.toMatch(/from "\.\/ihracKayitli"/);
    expect(kodu("src/lib/ihracKayitli.js")).not.toMatch(/from "\.\/kdvIstisnasi"/);
    expect(kodu("src/lib/satisTipi.js")).not.toMatch(/from "\.\/(ihracKayitli|kdvIstisnasi|satisTevkifat)"/);
    expect(kodu("src/lib/utils.js")).not.toMatch(/from "\.\/(kdvIstisnasi|satisTipi)"/);
    expect(kodu("src/lib/satisTevkifat.js")).not.toMatch(/from "\.\/(kdvIstisnasi|satisTipi)"/);
  });
  it("AC-6 / C1: 'KDV İstisnalı' seçimi satış tipini 'Faturalı Yurtiçi' yazar; SALE_TYPES dört değerdedir", () => {
    expect(SALE_TYPES).toHaveLength(4);
    expect(SALE_TYPES).not.toContain(ST.ISTISNA_SECENEK);
    expect(ST.satisTipiUygula(ST.ISTISNA_SECENEK, "faturali")).toEqual({ faturali: FY, kdvIstisnali: true, ihracKayitli: false, tevkifatli: false, tevkifatPay: null, tevkifatPayda: null });
    expect(ST.satisTipiSecimi({ faturali: FY, ...KI })).toBe(ST.ISTISNA_SECENEK);
    expect(ST.satisTipiSecimi({ faturaTipi: "Faturasız Yurtiçi", ...KI })).toBe("Faturasız Yurtiçi");
  });
  it("AC-1–AC-5 (saf yarısı): seçenek listeleri; istisna kapısı varsayılan kapalı", () => {
    expect(ST.satisTipiSecenekleri()).toEqual([...SALE_TYPES, "İhraç Kayıtlı"]);
    expect(ST.satisTipiSecenekleri(true, true)).toEqual([...SALE_TYPES, "İhraç Kayıtlı", "KDV İstisnalı"]);
    expect(ST.satisTipiSecenekleri(false)).toEqual(SALE_TYPES);
  });
  it("AC-21 (saf yarısı) / R7/2: istisna seçimi tevkifatı ve ihraç işaretini temizler, belge numarası form anahtarına dokunmaz", () => {
    const a = ST.satisTipiUygula(ST.ISTISNA_SECENEK);
    expect(a).toMatchObject({ tevkifatli: false, tevkifatPay: null, tevkifatPayda: null, ihracKayitli: false });
    expect("tesvikBelgeNo" in a).toBe(false);
    expect("tesvikBelgeNo" in ST.satisTipiUygula("Faturasız Yurtiçi")).toBe(false);
    expect(ST.satisTipiUygula(ST.IHRAC_SECENEK).kdvIstisnali).toBe(false);
  });
});

describe("Spec 0164: kapı ve hesap (AC-12–AC-15, AC-59, AC-71, R3/2)", () => {
  it("AC-59: istisna dalının dönüş kümesi sabit; calcKDV'nin ham değeri değişmez", () => {
    expect(satisKdvBolumu(FY, 100000, "2026-09-10", KDV, M)).toEqual({ toplamKdv: 0, tevkifat: 0, bizKdv: 0, tevkifatli: false, kdvIstisnali: true });
    expect(calcKDV(FY, 100000, "2026-09-10", KDV)).toBe(20000);
  });
  it("Karar 31: utils kapısı ile modül kapısı eşdeğerdir (dört tip, işaretli ve işaretsiz)", () => {
    for (const tip of [...SALE_TYPES, "", undefined, "Faturalı Yurt İçi"]) for (const kayit of [M, {}, { kdvIstisnali: "true" }]) {
      expect(kdvIstisnaliEtkinMi(kayit, tip), `${tip}`).toBe(kayit.kdvIstisnali === true && kdvIstisnasiSecilebilirMi(tip));
    }
  });
  it("AC-12 / AC-14: faturanın KDV'si ve tahsil edilecek KDV sıfır", () => {
    const b = satisKdvBolumu(FY, 300000, "2026-09-08", KDV, IST_MAKINA);
    expect(b.toplamKdv).toBe(0);
    expect(tahsilEdilecekKdv(FY, 300000, "2026-09-08", KDV, IST_MAKINA)).toBe(0);
  });
  it("AC-13: kalan borç yalnız mal bedelidir", () => {
    const c = { ...IST_MAKINA, id: 99 };
    expect(calcKalanBorc(c, [], KDV)).toBe(calcKalanBorc({ ...c, faturali: "Faturalı Yurtdışı", kdvIstisnali: undefined }, [], KDV));
    expect(calcKalanBorc({ ...c, kdvIstisnali: undefined }, [], KDV) - calcKalanBorc(c, [], KDV)).toBe(60000);
  });
  it("AC-15: ödeme ayrıştırmasında KDV payı sıfır (tahsil oranı 0)", () => {
    expect(tahsilKdvOrani(FY, "2026-09-08", KDV, IST_MAKINA)).toBe(0);
    expect(tahsilKdvOrani(FY, "2026-09-08", KDV, { faturali: FY })).toBe(20);
  });
  it("AC-71 / R6/3: iki işaret bir aradaysa istisna dalı uygulanır (seçim, kapı, rozet)", () => {
    const iki = { faturali: FY, ...KI, ...IK };
    expect(satisKdvBolumu(FY, 100, "2026-09-10", KDV, iki).kdvIstisnali).toBe(true);
    expect(satisKdvBolumu(FY, 100, "2026-09-10", KDV, iki).ihracKayitli).toBeUndefined();
    expect(ST.satisTipiSecimi(iki)).toBe(ST.ISTISNA_SECENEK);
    expect(kdvIstisnaRozetGosterilirMi(iki, FY)).toBe(true);
  });
});

describe("Spec 0164: kart tabanı (AC-16, AC-17, AC-61, R17/2)", () => {
  const f = (o = {}) => ({ faturaTipi: FY, tarih: "2026-09-16", yontem: "Kredi Kartı", taksitSayisi: 1, ...KI, ...o });
  it("AC-16 / AC-61: anlık görüntü KDV'siz tabandan ve `istisnaTaban: true` taşır; geri okununca KDV'siz taban", () => {
    const ist = kalipKartHesabi(f(), "2026-09-16", KK_AYAR, KDV)(50000);
    const kdvsiz = kalipKartHesabi(f({ faturaTipi: "Faturasız Yurtiçi" }), "2026-09-16", KK_AYAR, KDV)(50000);
    expect(ist.kartKomisyonu.istisnaTaban).toBe(true);
    const { istisnaTaban: _t, ...gerisi } = ist.kartKomisyonu;
    expect(gerisi).toEqual(kdvsiz.kartKomisyonu);
    expect(tahsilKdvOrani(FY, "2026-09-16", KDV, kartTabanKaydi({ ...f({ kdvIstisnali: false }), kartKomisyonu: { istisnaTaban: true } }))).toBe(0);
    const { kayitlar } = ilkSatisOdemeleri([{ tutar: 100000, yontem: "Kredi Kartı", taksitSayisi: 1 }], {
      customerId: 9, currency: "TRY", tarih: "2026-09-10", ayar: KK_AYAR, kdvOran: 0, yeniId: () => 1, kartTaban: { faturali: FY, ...KI } });
    expect(kayitlar[0].kartKomisyonu.istisnaTaban).toBe(true);
    expect(kartTabanIsaretle({ a: 1 }, { faturaTipi: FY, ...KI, ...IK })).toEqual({ a: 1, istisnaTaban: true }); // istisna önce
  });
  it("AC-17: işaret sonradan açılınca eski anlık görüntü değişmez ve eskime uyarısı çıkar; uyarı kavram adı taşımaz", () => {
    expect(kartTabaniEskiMi({ ...f(), kartKomisyonu: { toplamKesinti: 10 } }, FY)).toBe(true);
    expect(kartTabaniEskiMi({ ...f(), kartKomisyonu: { toplamKesinti: 10, istisnaTaban: true } }, FY)).toBe(false);
    expect(kartTabaniEskiMi({ ...f({ kdvIstisnali: false, ...IK }), kartKomisyonu: { toplamKesinti: 10, istisnaTaban: true } }, FY)).toBe(true);
    const pay = (kartKomisyonu) => [{ id: 1, customerId: 7, yontem: "Kredi Kartı", kartKomisyonu }];
    expect(makinaKartTabaniEskiMi({ id: 7, ...M }, pay({ toplamKesinti: 1 }))).toBe(true);
    expect(makinaKartTabaniEskiMi({ id: 7, ...M }, pay({ toplamKesinti: 1, istisnaTaban: true }))).toBe(false);
    expect(SATIS_TEVKIFAT_KART_UYARISI).not.toMatch(/tevkifat|ihraç|istisna/i);
  });
});

describe("Spec 0164: tek yazıcı ve doğrulama (AC-8–AC-11, AC-18, AC-19, AC-64, AC-65, AC-75, AC-77)", () => {
  it("C3 / C5: iki alan her çağrıda silinir; yalnız kapı açık ve işaretliyken yazılır, boş numara yazılmaz", () => {
    expect(kdvIstisnasiUygula({ a: 1, kdvIstisnali: true, tesvikBelgeNo: "X" }, {}, FY)).toEqual({ a: 1 });
    expect(kdvIstisnasiUygula({ a: 1 }, { ...KI, tesvikBelgeNo: "  " }, FY)).toEqual({ a: 1, kdvIstisnali: true });
    expect(kdvIstisnasiUygula({ a: 1 }, { ...KI, tesvikBelgeNo: " TB-1 " }, FY)).toEqual({ a: 1, kdvIstisnali: true, tesvikBelgeNo: "TB-1" });
  });
  it("AC-8 / AC-9: faturasız yurtiçi ve faturalı yurtdışı kayda işaret yazılmaz", () => {
    expect(kdvIstisnasiUygula({ a: 1 }, { ...KI, tesvikBelgeNo: "TB" }, "Faturasız Yurtiçi")).toEqual({ a: 1 });
    expect(kdvIstisnasiUygula({ a: 1 }, { ...KI, tesvikBelgeNo: "TB" }, "Faturalı Yurtdışı")).toEqual({ a: 1 });
  });
  it("AC-10 (saf yarısı): istisnalı kayıt faturasıza çevrilince işaret ve numara kayıttan silinir", () => {
    const eski = { id: 1, faturaTipi: FY, ...KI, tesvikBelgeNo: "TB" };
    const f = { ...eski, ...ST.satisTipiUygula("Faturasız Yurtiçi"), ...kdvIstisnasiFormu(eski) };
    const k = kalipGuncelle(eski, { faturaTipi: f.faturaTipi }, f);
    expect("kdvIstisnali" in k).toBe(false);
    expect("tesvikBelgeNo" in k).toBe(false);
  });
  it("AC-11 / R8: ücretsiz satışta işaret yazılmaz", () => {
    expect(kdvIstisnasiUygula({ a: 1 }, { ...KI, ucretsizMi: true }, FY)).toEqual({ a: 1 });
  });
  it("R6: istisna açıkken tevkifat ve ihraç alanları kayıttan silinir", () => {
    expect(kdvIstisnasiUygula({ a: 1, ...T5, ...IK }, KI, FY)).toEqual({ a: 1, kdvIstisnali: true });
  });
  it("AC-18 / AC-19 / R6/2: tevkifatla ve ihraçla birliktelik iki ayrı metinle reddedilir; zincirin başında", () => {
    expect(kdvIstisnasiDogrula({ ...KI, ...T5 }, FY)).toBe(ISTISNA_TEVKIFAT_HATASI);
    expect(kdvIstisnasiDogrula({ ...KI, ...IK }, FY)).toBe(ISTISNA_IHRAC_HATASI);
    expect(ISTISNA_TEVKIFAT_HATASI).not.toBe(ISTISNA_IHRAC_HATASI);
    expect(kdvIstisnasiDogrula(KI, FY)).toBeNull();
    expect(kdvIstisnasiDogrula({ ...KI, ...T5 }, "Faturasız Yurtiçi")).toBeNull();
    const ek = (f) => kalipSatisiEkle({ customerId: 1, faturaTipi: FY, kaliplar: [{ ad: "K", fiyat: 10 }], ...f },
      { customers: [{ id: 1 }], setPartSales: () => {}, setCustomers: () => {}, uid: () => 1, simdi: () => "x", bugun: "2026-09-10", kdvRates: KDV });
    expect(ek({ ...KI, ...T5 })).toEqual({ hata: ISTISNA_TEVKIFAT_HATASI });
    expect(ek({ ...KI, ...IK })).toEqual({ hata: ISTISNA_IHRAC_HATASI });
    // Zincir dört yazıcıda istisnayla başlar (makina iki kolu, Extra Kalıp ekleme ve düzenleme).
    const zincir = /kdvIstisnasiDogrula\([^)]*\)\s*\|\|\s*satisTevkifatDogrula\([^)]*\)\s*\|\|\s*ihracKayitliDogrula\(/g;
    expect(kodu("src/components/Customers.jsx").match(zincir)).toHaveLength(2);
    expect(kodu("src/lib/kalipSatisi.js").match(zincir)).toHaveLength(1);
    expect(kodu("src/components/customers/CustomerDetailModal.jsx").match(zincir)).toHaveLength(1);
    expect(satisTevkifatDogrula).toBeTypeOf("function");
  });
  it("AC-64: numara kırpılır; 50 karakteri aşan numara reddedilir ve nedeni söylenir", () => {
    expect(kdvIstisnasiDogrula({ ...KI, tesvikBelgeNo: ` ${"A".repeat(50)} ` }, FY)).toBeNull();
    expect(kdvIstisnasiDogrula({ ...KI, tesvikBelgeNo: "A".repeat(51) }, FY)).toBe(BELGE_NO_UZUN_HATASI);
    expect(BELGE_NO_UZUN_HATASI).toContain("50");
  });
  it("AC-65: aynı numara iki ayrı satışta serbest (doğrulama yalnız formun kendisine bakar)", () => {
    expect(kdvIstisnasiDogrula({ ...KI, tesvikBelgeNo: "TB-1" }, FY)).toBeNull();
    expect(kdvIstisnasiUygula({}, { ...KI, tesvikBelgeNo: "TB-1" }, FY).tesvikBelgeNo).toBe("TB-1");
  });
  it("AC-75 / R19/2: çok satırlı Extra Kalıp partisinde bütün satırlar aynı işareti ve numarayı taşır", () => {
    let yazilan = [];
    const r = kalipSatisiEkle({ customerId: 1, faturaTipi: FY, tarih: "2026-09-10", kaliplar: [{ ad: "A", fiyat: 10 }, { ad: "B", fiyat: 20 }], ...KI, tesvikBelgeNo: "TB-7" },
      { customers: [{ id: 1 }], setPartSales: (g) => { yazilan = g([]); }, setCustomers: () => {}, uid: (() => { let i = 0; return () => ++i; })(), simdi: () => "x", bugun: "2026-09-10", kdvRates: KDV });
    expect(r.ok).toBe(true);
    expect(yazilan).toHaveLength(2);
    for (const k of yazilan) expect(k).toMatchObject({ kdvIstisnali: true, tesvikBelgeNo: "TB-7", faturaTipi: FY });
    expect(kalipSatisOrtak({ faturaTipi: FY, ...KI }, 1, "2026-09-10").kdvIstisnali).toBe(true);
  });
  it("AC-77 (saf yarısı) / R24: alan alan form işareti ve numarayı taşır, dokunulmadan kayıt ikisini korur", () => {
    const eski = IST_PARTI[0];
    expect(kdvIstisnasiFormu(eski)).toEqual({ kdvIstisnali: true, tesvikBelgeNo: "TB-2026/123" });
    const f = { faturaTipi: eski.faturaTipi, ...kdvIstisnasiFormu(eski) };
    expect(kalipGuncelle(eski, { ad: eski.ad }, f)).toMatchObject({ kdvIstisnali: true, tesvikBelgeNo: "TB-2026/123" });
    expect(kdvIstisnasiFormu({ faturaTipi: "Faturasız Yurtiçi", ...KI })).toEqual({});
  });
  it("R25 (özet): formun KDV kutusu istisna dalında tek anahtar taşır, fatura toplamı matraha eşit", () => {
    const o = satisTevkifatOzeti(FY, 1000, "2026-09-10", KDV, M);
    expect(o).toMatchObject({ matrah: 1000, toplamKdv: 0, bizKdv: 0, faturaToplami: 1000, kdvIstisnali: true });
    expect("kdvIstisnali" in satisTevkifatOzeti(FY, 1000, "2026-09-10", KDV, {})).toBe(false);
  });
});

describe("Spec 0164: aylık rapor (AC-34–AC-42, AC-55–AC-57, AC-63, AC-68, AC-73, AC-74)", () => {
  const r = hesaplaAylikRapor(veriOf(ISTISNALI), "2026-09", SECENEK);
  const once = hesaplaAylikRapor(veriOf(KIYAS), "2026-09", SECENEK);
  const html = buildAylikRaporHtml(r, FAB);
  const istisnasizHtml = buildAylikRaporHtml(once, FAB);
  it("AC-34 / AC-73: kutu adet ve matrah; iki satırlı parti tek teslim", () => {
    expect(r.kdvIstisnaliTeslim.adet).toBe(4); // m11, m12, m13, k80
    expect(r.kdvIstisnaliTeslim.detay.filter(d => d.tur === "Extra Kalıp")).toHaveLength(1);
    expect(html).toContain(ISTISNA_RAPOR_BASLIK);
    expect(html).toContain("4 teslim");
  });
  it("AC-35: istisnalı teslim yoksa kutu, anahtar ve dipnot yok", () => {
    expect("kdvIstisnaliTeslim" in once).toBe(false);
    expect(istisnasizHtml).not.toContain(ISTISNA_RAPOR_BASLIK);
    expect(istisnasizHtml).not.toContain(ISTISNA_KDV_OZETI_DIPNOTU);
  });
  it("AC-36 / AC-63: detay firma, tür, tarih, matrah ve metin alanından belge numarası; ihraç detayı değişmez", () => {
    expect(r.kdvIstisnaliTeslim.detay[0]).toEqual({ firma: "Teşvikli Gıda", tur: "Makina", tarih: "2026-09-08", matrah: { TRY: 300000 }, belgeNo: "TB-2026/123" });
    expect(html).toContain(ISTISNA_DETAY_BASLIK);
    expect(html).toContain("TB-2026/123");
    expect(r.ihracKayitliTeslim).toEqual(once.ihracKayitliTeslim);
    expect(r.tevkifatliSatis).toEqual(once.tevkifatliSatis);
    for (const d of r.kdvIstisnaliTeslim.detay) expect(typeof d.belgeNo).toBe("string");
    for (const d of r.ihracKayitliTeslim.detay) expect("belgeNo" in d).toBe(false);
  });
  it("AC-37: detay matrahlarının toplamı kutunun matrahına eşit", () => {
    const top = {};
    for (const d of r.kdvIstisnaliTeslim.detay) for (const [k, v] of Object.entries(d.matrah)) top[k] = (top[k] || 0) + v;
    expect(top).toEqual(r.kdvIstisnaliTeslim.matrah);
  });
  it("AC-38: tam istisna notu basılır", () => { expect(html).toContain(ISTISNA_RAPOR_DIPNOTU); });
  it("AC-39: numarasız teslim sayısı yazar; hepsi numaralıysa satır yok", () => {
    expect(r.kdvIstisnaliTeslim.numarasiz).toBe(1);
    expect(html).toContain(istisnaNumarasizMetni(1));
    const hepsi = hesaplaAylikRapor(veriOf({ ...ISTISNALI, customers: ISTISNALI.customers.map(c => (c.id === 12 ? { ...c, tesvikBelgeNo: "TB-X" } : c)) }), "2026-09", SECENEK);
    expect(hepsi.kdvIstisnaliTeslim.numarasiz).toBe(0);
    expect(buildAylikRaporHtml(hepsi, FAB)).not.toContain("data-istisna-numarasiz");
  });
  it("AC-40 / AC-55: KDV toplama girmez; matrah ciroya, açık alacağa ve fatura tipi kırılımına girer", () => {
    expect(r.toplamKdv.TRY).toBe(once.toplamKdv.TRY);
    expect(r.satisTutar.TRY - once.satisTutar.TRY).toBe(280000); // gerçek satış bedeli (fabrika) ciroda
    const ac = (x) => JSON.stringify(x.alacakDetay);
    expect(ac(r)).toContain("Teşvikli Gıda");
    expect(r.alacakDetay.find(a => a.firma === "Teşvikli Gıda")).toBeTruthy();
  });
  it("AC-41 / AC-42: USD ve EUR kendi kovasında, tanınmayan para birimi (GBP) TL kovasında", () => {
    expect(r.kdvIstisnaliTeslim.matrah).toEqual({ TRY: 326000, USD: 20000 });
    expect(r.kdvIstisnaliTeslim.detay.find(d => d.firma === "Sterlin Teşvik").matrah).toEqual({ TRY: 1000 });
  });
  it("AC-56: fatura tipi kırılımında kendi satırı; net ve adet kaybolmaz; istisnasızda satır yok", () => {
    const sat = r.makinaFaturaKirilimi.find(x => x.faturaTipi === "KDV İstisnalı");
    expect(sat.adet).toBe(3);
    expect(sat.net).toEqual({ TRY: 280000, USD: 20000, GBP: 1000 });
    expect(r.extraKalipFaturaKirilimi.find(x => x.faturaTipi === "KDV İstisnalı").adet).toBe(2);
    expect(once.makinaFaturaKirilimi.some(x => x.faturaTipi === "KDV İstisnalı")).toBe(false);
    const sira = r.makinaFaturaKirilimi.map(x => x.faturaTipi);
    expect(sira.indexOf("KDV İstisnalı")).toBeGreaterThan(sira.indexOf("İhraç Kayıtlı"));
  });
  it("AC-57: Satılan makinalar detayında fatura tipi 'KDV İstisnalı'", () => {
    expect(r.satisDetay.find(d => d.firma === "Teşvikli Gıda").faturaTipi).toBe("KDV İstisnalı");
  });
  it("AC-68: KDV ÖZETİ'nde koşullu dipnot; genel cümle değişmez", () => {
    expect(html).toContain(ISTISNA_KDV_OZETI_DIPNOTU);
    const genel = "Yalnızca Faturalı Yurtiçi işlemler KDV doğurur; faturasız ve yurtdışı işlemler bu toplama girmez.";
    expect(html).toContain(genel);
    expect(istisnasizHtml).toContain(genel);
  });
  it("AC-74: fabrika bedeli ile fatura bedeli farklıysa kutunun matrahı fatura bedelidir", () => {
    expect(IST_MAKINA.fabrikaSatisBedeli).not.toBe(IST_MAKINA.faturaBedeli);
    expect(r.kdvIstisnaliTeslim.detay.find(d => d.firma === "Teşvikli Gıda" && d.tur === "Makina").matrah.TRY).toBe(300000);
  });
  it("AC-76 (motor yarısı) / X12: devredilen (isResale) makina o ayın kutusuna girmez", () => {
    const dev = hesaplaAylikRapor(veriOf({ ...ISTISNALI, customers: ISTISNALI.customers.map(c => (c.id === 11 ? { ...c, isResale: true } : c)) }), "2026-09", SECENEK);
    expect(dev.kdvIstisnaliTeslim.detay.some(d => d.firma === "Teşvikli Gıda" && d.tur === "Makina")).toBe(false);
  });
});

describe("Spec 0164: KDV karşılaştırması (AC-43–AC-46, AC-66, R15/2, R16)", () => {
  const s = satisKdvAylar(veriOf(ISTISNALI), ["2026-09"], SECENEK);
  it("AC-43 / AC-44 (motor yarısı): istisna matrahı aynı motor çağrısından; bilgi alanı farka girmez", () => {
    expect(s.istisnaMatrahi).toEqual({ TRY: 326000, USD: 20000 });
    const k = kdvKarsilastir(s.kdv, 1000, 0, 0, { istisnaMatrahiTL: s.istisnaMatrahi.TRY });
    expect(k.istisnaMatrahi).toBe(326000);
    expect(k.fark).toBe(kdvKarsilastir(s.kdv, 1000).fark);
  });
  it("AC-45: istisnalı teslim yoksa satisKdvAylar anahtar döndürmez ve seçeneksiz çıktı eski", () => {
    const yok = satisKdvAylar(veriOf(KIYAS), ["2026-09"], SECENEK);
    expect("istisnaMatrahi" in yok).toBe(false);
    expect("istisnaMatrahi" in kdvKarsilastir(yok.kdv, 1000)).toBe(false);
  });
  it("AC-46 / Karar 35: fark eksiye düşünce devreden büyür (tam istisna: indirilecek KDV azalmaz)", () => {
    const k = kdvKarsilastir(s.kdv, 1e7, 0, 0, { istisnaMatrahiTL: 326000 });
    expect(k.devreden).toBeGreaterThan(0);
  });
  it("AC-66: yalnız döviz istisnası olan dönemde TL bilgi değeri sıfırdır (kart `> 0` koşuluyla çizmez)", () => {
    const yalnizUsd = { ...KIYAS, customers: [...KIYAS.customers, ISTISNALI.customers.find(c => c.id === 12)] };
    const d = satisKdvAylar(veriOf(yalnizUsd), ["2026-09"], SECENEK);
    expect(d.istisnaMatrahi).toEqual({ USD: 20000 });
    expect(kdvKarsilastir(d.kdv, 0, 0, 0, { istisnaMatrahiTL: d.istisnaMatrahi.TRY || 0 }).istisnaMatrahi).toBe(0);
  });
});

describe("Spec 0164: dışa aktarma hücreleri ve rozet metni (AC-27, AC-47–AC-49 saf yarısı)", () => {
  it("hücreler: istisnalıda 'Evet' + numara, istisnasız ve ücretsizde boş", () => {
    expect(kdvIstisnasiExportHucreleri(FY, IST_MAKINA)).toEqual(["Evet", "TB-2026/123"]);
    expect(kdvIstisnasiExportHucreleri(FY, { ...KI })).toEqual(["Evet", ""]);
    expect(kdvIstisnasiExportHucreleri(FY, {})).toEqual(["", ""]);
    expect(kdvIstisnasiExportHucreleri(FY, { ...KI, ucretsizMi: true })).toEqual(["", ""]);
  });
  it("AC-27 (metin): rozet numarayı yazar, yoksa yalnız ibare", () => {
    expect(kdvIstisnaRozeti("TB-1")).toBe("KDV İSTİSNALI · Belge TB-1");
    expect(kdvIstisnaRozeti("")).toBe("KDV İSTİSNALI");
  });
});

describe("Spec 0164: kaynak taramaları (AC-54, AC-67, AC-69, C3, C8, C12, X3)", () => {
  const src = dosyalar("src");
  it("AC-54: sunucu, izin, birleştirme ve veri bölümü tanımları yeni alanları bilmez", () => {
    for (const f of ["electron/serverAuth.cjs", "electron/server.cjs", "src/lib/merge.js", "src/lib/permissions.js", "src/components/settings/serverPermissionDefs.js", "src/lib/bolumAdlari.js", "src/lib/yedekPaketleri.js"]) {
      expect(oku(f), f).not.toMatch(/kdvIstisnali|tesvikBelgeNo|kdvIstisnasi/);
    }
  });
  it("C3: iki alan kayda yalnız kdvIstisnasi.js'te yazılır; istisnalar dönüş şekilleri ve seçim nesnesi", () => {
    // İstisnalar kayıt değil: kapının dönüş şekli (utils.js), kart tabanının geri okunan nesnesi ve formun KDV kutusu özeti
    // (satisTevkifat.js), alanın form durumuna yazdığı ham girdi (KdvIstisnasiAlani.jsx; kayda tek yazıcı karar verir).
    const ISTISNA = { "src/lib/utils.js": 1, "src/lib/satisTevkifat.js": 2, "src/components/KdvIstisnasiAlani.jsx": 1 };
    const bulunan = {};
    for (const f of src) {
      if (f === "src/lib/kdvIstisnasi.js") continue;
      const n = (kodu(f).match(/\.(kdvIstisnali|tesvikBelgeNo)\s*=(?!=)|delete\s+[\w.[\]"]+\.(kdvIstisnali|tesvikBelgeNo)|[{,]\s*(kdvIstisnali|tesvikBelgeNo)\s*:/g) || []).length;
      if (n) bulunan[f] = n;
    }
    expect(bulunan).toEqual(ISTISNA);
  });
  it("AC-69 / C8: dayanak ibaresi ve metinler tek sabitten; '13/d' kaynakta yalnız kdvIstisnasi.js'te", () => {
    expect(DAYANAK_IBARESI).toMatch(/yatırım teşvik belgesi, KDV Kanunu 13\/d/);
    for (const f of src) if (f !== "src/lib/kdvIstisnasi.js") expect(kodu(f).includes("13/d"), f).toBe(false);
    for (const m of ["KDV İSTİSNALI", "Teşvik belgesi numarası", "KDV istisnalı"]) for (const f of src) {
      if (f === "src/lib/kdvIstisnasi.js") continue;
      expect(kodu(f).includes(m), `${f}: ${m}`).toBe(false);
    }
  });
  it("AC-67 / R9/2: rozet ve pil pur700 ile purBg; ikisi de temada tanımlı", () => {
    const tema = oku("src/lib/theme.js");
    expect(tema).toMatch(/\["purBg",/);
    expect(tema).toMatch(/\["pur700",/);
    expect(ST.satisTipiPilStili(ST.ISTISNA_SECENEK)).toEqual({ bg: "var(--purBg, #f5f3ff)", fg: "var(--pur700, #6d28d9)" });
    expect(kodu("src/components/KdvIstisnasiAlani.jsx")).toMatch(/var\(--purBg[\s\S]*var\(--pur700/);
  });
  it("C12: modül React almaz, gider motoruna bağlanmaz", () => {
    expect(oku("src/lib/kdvIstisnasi.js")).not.toMatch(/from "react"|from "\.\/gider"|giderKdv|kdvYonu/);
  });
  it("X3: teklif ve proforma çıktısı istisna metni basmaz (buildPrintHtml kaynağında istisna adı yok)", () => {
    const pt = kodu("src/lib/printTemplates.js");
    const bas = pt.indexOf("export function buildPrintHtml");
    const govde = pt.slice(bas, pt.indexOf("\nexport ", bas + 10));
    expect(bas).toBeGreaterThan(-1);
    expect(govde).not.toMatch(/ISTISNA|istisna|kdvIstisnali|tesvikBelgeNo/i);
  });
});

describe("Spec 0164 triyaj", () => {
  // Kapanışta (spec done) iki kayıt 'ayni'ye çevrildi ve taban raporuna bağlandı (spec 0011 AC-11c); fark önce/sonra raporunda kalır.
  it("bulgu 1 / C14: R17/2'nin nötr uyarısı SatisTevkifatAlani.jsx altında taban raporuna 'ayni' bağlı; önce/sonra raporunda fark var", () => {
    const es = JSON.parse(oku("docs/evidence/kanit-eslemesi.json")).dosyalar["src/components/SatisTevkifatAlani.jsx"];
    const rapor = JSON.parse(oku("docs/evidence/0164-piksel-raporu.json"));
    for (const e of ["kalip-formu-0079-kart-uyari", "kalip-formu-0114-kart-uyari"]) {
      expect(es.find(k => k.ekran === e && k.rapor === "docs/evidence/0164-taban-piksel-raporu.json"), e).toMatchObject({ beklenen: "ayni" });
      for (const t of ["aydinlik", "karanlik"]) expect(rapor.find(r => r.ad === `${e}-${t}.png`).piksel, `${e} ${t}`).toBeGreaterThan(0);
    }
    expect(rapor.find(r => r.ad === "kalip-formu-0164-kart-ihrac-aydinlik.png").piksel).toBeGreaterThan(0); // R17/3, eşleme dışı
  });
  it("bulgu 2 / R7: Excel içe aktarması tipi faturasıza çevirince işaret ve numara silinir; geri çevrilince istisna geri gelmez", () => {
    const mevcut = { id: 1, name: "A", faturali: FY, faturaBedeli: 100, ...KI, tesvikBelgeNo: "TB-1" };
    const satir = { id: 1, name: "A", faturali: "Faturasız Yurtiçi", faturaBedeli: "" };
    const ilk = iceAktarmaBirlestir(mevcut, satir);
    expect("kdvIstisnali" in ilk).toBe(false);
    expect("tesvikBelgeNo" in ilk).toBe(false);
    const ikinci = iceAktarmaBirlestir(ilk, { ...satir, faturali: FY, faturaBedeli: 100 });
    expect("kdvIstisnali" in ikinci).toBe(false);
    expect(satisKdvBolumu(FY, 100, "2026-09-10", KDV, ikinci).kdvIstisnali).toBeUndefined();
    // Tip faturalı yurtiçi kalırsa işaret ve numara korunur.
    expect(iceAktarmaBirlestir(mevcut, { ...satir, faturali: FY, faturaBedeli: 100 })).toMatchObject({ kdvIstisnali: true, tesvikBelgeNo: "TB-1" });
    expect(kodu("src/components/settings/SettingsImport.jsx")).toMatch(/guncelMap\.has\(c\.id\) \? iceAktarmaBirlestir\(c, guncelMap\.get\(c\.id\)\)/);
  });
  it("bulgu 3 / R12/5: aynı sayım anahtarında ilk DOLU numara kazanır (boş satır onu silmez, sonraki dolu satır ezmez)", () => {
    const k = (id, no) => ({ id, batchId: 90, customerId: 11, tur: "Kalıp", ad: `K${id}`, tarih: "2026-09-23", ucret: 1000, currency: "TRY", faturaTipi: FY,
      odendi: false, satisFirma: "Altuntaş Makina", ...KI, ...(no ? { tesvikBelgeNo: no } : {}) });
    const v = { ...ISTISNALI, partSales: [...ISTISNALI.partSales, k(91), k(92, "TB-A"), k(93, "TB-B"), k(94)] };
    const r = hesaplaAylikRapor(veriOf(v), "2026-09", SECENEK);
    const satir = r.kdvIstisnaliTeslim.detay.filter(d => d.tarih === "2026-09-23");
    expect(satir).toHaveLength(1);
    expect(satir[0].belgeNo).toBe("TB-A");
    expect(satir[0].matrah).toEqual({ TRY: 4000 });
    expect(r.kdvIstisnaliTeslim.numarasiz).toBe(1); // yalnız m12; parti numaralı sayılır
  });
});
