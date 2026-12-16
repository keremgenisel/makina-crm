// Spec 0185: kart blokajı bitince kalan borç kapanır. Saf testler (`gorunenMusteriler`, `kartOdemesiMi`), çıktı zinciri, çapraz
// ölçüm, performans ve taramalar. Ekran kriterleri `tests/ui/kart-borcu-0185.test.jsx`'te, altın kıyası `kart-borcu-0185-kiyas`'ta.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gorunenMusteriler, kartOdemesiMi, withoutDeleted, calcCiro, calcKalanBorc } from "../src/lib/utils.js";
import { cekleriUygula } from "../src/lib/cek.js";
import { hesapBakiyeleri } from "../src/lib/kasa.js";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor.js";
import { satisKdvAylar } from "../src/lib/giderKdv.js";
import { BLOB_SECTIONS, EYLEM_IDLERI, AYAR_ALAN_SEKMELERI, SECTION_GROUP } from "../electron/serverAuth.cjs";
import { MERGE_KEYS } from "../src/lib/merge.js";
import { KILIT_ALANLARI } from "../src/lib/kilitAlanlari.js";
import * as izinTanimlari from "../src/components/settings/serverPermissionDefs.js";
import { veri, SABIT_AN, kk, BITMIS, SUREN } from "./fixtures/0185-veri.js";
import { ciktilar, yeniGorunenCagri } from "./fixtures/0185-ciktilar.js";

const kok = path.join(__dirname, "..");
const oku = (f) => readFileSync(path.join(kok, f), "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const gez = (d) => readdirSync(d).flatMap(f => { const y = path.join(d, f); return statSync(y).isDirectory() ? gez(y) : [y]; });
const kaynaklar = (d) => gez(path.join(kok, d)).filter(f => /\.(jsx?|mjs|cjs)$/.test(f)).map(f => path.relative(kok, f));

beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(SABIT_AN)); });
afterAll(() => vi.useRealTimers());

// App'in zinciri: çek zenginleştirmesi + çöp süzmesi, sonra görünen dizi.
const gorunen = (v) => gorunenMusteriler(v.customers, withoutDeleted(cekleriUygula(v.payments, v.cekler)), v.iadeler, v.kdvRates);
const bul = (dizi, id) => dizi.find(c => c.id === id);
const yeni = (v) => ciktilar(v, yeniGorunenCagri(gorunenMusteriler));

describe("Spec 0185: yüklem", () => {
  it("R2 / AC-22: kartOdemesiMi yalnız blokajı olan kart ödemesinde doğru, tarihe bakmaz", () => {
    expect(kartOdemesiMi({ yontem: "Kredi Kartı", kartKomisyonu: kk(SUREN) })).toBe(true);
    expect(kartOdemesiMi({ yontem: "Kredi Kartı", kartKomisyonu: kk(BITMIS) })).toBe(true);
    expect(kartOdemesiMi({ yontem: "Kredi Kartı", kartKomisyonu: { ...kk(SUREN), blokajGun: "40" } })).toBe(true);
    expect(kartOdemesiMi({ yontem: "Kredi Kartı", kartKomisyonu: kk(null, 0) })).toBe(false);
    expect(kartOdemesiMi({ yontem: "Kredi Kartı" })).toBe(false);
    expect(kartOdemesiMi({ yontem: "Kredi Kartı", kartKomisyonu: "x" })).toBe(false);
    expect(kartOdemesiMi({ yontem: "Nakit", kartKomisyonu: kk(SUREN) })).toBe(false);
    expect(kartOdemesiMi(null)).toBe(false);
  });
});

describe("Spec 0185: görünen müşteriler", () => {
  it("AC-1 / AC-2 / AC-4: blokajı bitmiş kartla tam kapatılan müşterinin kalan borcu 0, Anasayfa listesinde ve sayısında yok", () => {
    const g = gorunen(veri("bitmis"));
    expect(bul(g, 106).kalanBorc).toBe(0);
    const c = yeni(veri("bitmis"));
    expect(c.anasayfa.liste.map(x => x.id)).not.toContain(106);
    expect(c.anasayfa.sayi).toBe(4); // 101, 104, 105, 107
  });
  it("AC-3: Müşteriler süzgeci (customerHasAnyDebt) o müşteriyi borçlu saymaz", () => {
    expect(yeni(veri("bitmis")).suzgec).toEqual([101, 104, 105, 107]);
  });
  it("AC-5: Finans Toplam Alacak o müşterinin borcunu içermez", () => {
    expect(yeni(veri("bitmis")).finansAlacak.TRY).toBe(70000 + 615000 + 50000 + 60000);
  });
  it("AC-6: aylık raporun alacak bölümü, yaşlandırması ve borçlu firma sayısı o müşteriyi içermez", () => {
    const r = yeni(veri("bitmis")).rapor;
    expect(r.borcluFirma).toBe(4);
    expect(r.alacakDetay.map(x => x.firma)).not.toContain("Kart Tam AŞ");
    expect(r.acikBorc.TRY).toBe(795000);
    const yas = r.alacakYaslandirma.reduce((a, k) => a + (k.tutar.TRY || 0), 0);
    expect(yas).toBe(795000);
    expect(r.alacakYaslandirma.reduce((a, k) => a + k.firma, 0)).toBe(4);
  });
  it("AC-7: blokajı süren kartta müşteri borçlu kalır", () => {
    const g = gorunen(veri("suren"));
    expect(bul(g, 106).kalanBorc).toBe(120000);
    expect(yeni(veri("suren")).suzgec).toContain(106);
  });
  it("AC-8: kısmi kart tahsilatında kalan borç doğru tutarla (çöpteki tahsilat sayılmaz)", () => {
    expect(bul(gorunen(veri("bitmis")), 107).kalanBorc).toBe(60000);
    expect(bul(gorunen(veri("suren")), 107).kalanBorc).toBe(120000);
  });
  it("AC-9 / R8/2: kart ödemesi olan iadeli müşteride iade düşülür (iade argümanı korunur)", () => {
    const v = veri("bitmis");
    // İade olmasa kart 10.000 düşülür ve borç 110.000 kalırdı; iadeyle 0.
    expect(bul(gorunen({ ...v, iadeler: [] }), 103).kalanBorc).toBe(110000);
    expect(bul(gorunen(v), 103).kalanBorc).toBe(0);
    // Saklı değeri yüksek ama iadesiz bırakılsaydı ayırt edilsin: çağrının iade dalı ölçülür.
    const pay = v.payments.filter(p => p.id !== 9103);
    expect(bul(gorunen({ ...v, payments: pay }), 103).kalanBorc).toBe(0);
  });
  it("AC-10 / R8: çek kaydı olan müşterinin değeri eski çağrıyla birebir", () => {
    const v = veri("bitmis");
    const odemeler = withoutDeleted(cekleriUygula(v.payments, v.cekler));
    expect(bul(gorunen(v), 102).kalanBorc).toBe(calcKalanBorc(bul(v.customers, 102), odemeler, v.kdvRates, null));
    expect(bul(gorunen(v), 102).kalanBorc).toBe(0);
  });
  it("AC-11 / R4: kart, çek ve iade ölçütü yoksa aynı dizi referansı döner", () => {
    const v = veri("yok");
    const customers = v.customers;
    const odemeler = v.payments.filter(p => p.yontem === "Nakit");
    expect(gorunenMusteriler(customers, odemeler, [], v.kdvRates)).toBe(customers);
    expect(gorunenMusteriler(customers, [{ id: 1, customerId: 101, yontem: "Kredi Kartı", tutar: 5, kartKomisyonu: kk(null, 0) }], [], v.kdvRates)).toBe(customers);
  });
  it("AC-19 / R1/2: ciro alanları boş kayıtta kart kolu düzeltmez; saklı borç kaybolmaz, ciro tabanlı kayıtta düzeltme çalışır", () => {
    const v = veri("bitmis");
    const g = gorunen(v);
    expect(bul(g, 104)).toBe(bul(v.customers, 104)); // dokunulmadı, aynı nesne
    expect(bul(g, 104).kalanBorc).toBe(615000);
    expect(yeni(v).anasayfa.liste.find(x => x.id === 104).kalan).toBe(615000);
    expect(bul(g, 106).kalanBorc).toBe(0);
  });
  it("AC-22 / R2/3: blokajı olmayan kart ödemesi kümeye girmez, kayıt aynı nesne kalır", () => {
    const v = veri("bitmis");
    const yanlis = v.customers.map(c => (c.id === 108 ? { ...c, kalanBorc: 9999 } : c));
    const g = gorunen({ ...v, customers: yanlis });
    expect(bul(g, 108)).toBe(bul(yanlis, 108));
    expect(bul(g, 108).kalanBorc).toBe(9999);
  });
  it("R7: girdi dizisi ve kayıtları değişmez (yalnız görünüm)", () => {
    const v = veri("bitmis");
    const once = JSON.stringify(v.customers);
    gorunen(v);
    expect(JSON.stringify(v.customers)).toBe(once);
  });
  it("Karar 20: ham customerId anahtarı; tür uyuşmazlığı olan ödeme eskiden de sayılmıyordu, şimdi de sayılmaz", () => {
    const v = veri("bitmis");
    const pay = [...v.payments, { id: 9199, customerId: "107", tarih: "2026-11-07", tutar: 60000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk(BITMIS) }];
    const odemeler = withoutDeleted(cekleriUygula(pay, v.cekler));
    expect(bul(gorunen({ ...v, payments: pay }), 107).kalanBorc).toBe(calcKalanBorc(bul(v.customers, 107), odemeler, v.kdvRates));
    expect(bul(gorunen({ ...v, payments: pay }), 107).kalanBorc).toBe(60000);
  });
});

describe("Spec 0185: Excel ve çapraz ölçüm", () => {
  it("AC-20: Finans Özeti alacağı ve müşteri raporunun Kalan Borç hücresi blokajı bitmiş kartla kapanan müşteride sıfır", () => {
    const c = yeni(veri("bitmis"));
    expect(c.excel.finansOzetiAlacak.TRY).toBe(795000);
    expect(Object.fromEntries(c.excel.musteriKalanBorc)[106]).toBe(0);
    expect(Object.fromEntries(c.excel.musteriKalanBorc)[107]).toBe(60000);
  });
  it("AC-17: kasa bakiyesi, tahsilat, ciro ve KDV ham ve görünen müşterilerle aynı", () => {
    const v = veri("bitmis");
    const odemeler = withoutDeleted(cekleriUygula(v.payments, v.cekler)).map(p => ({ ...p, hesapId: 1 }));
    const g = withoutDeleted(gorunen(v));
    const ham = withoutDeleted(v.customers);
    const hesaplar = [{ id: 1, ad: "Banka", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: 0 }];
    const kasa = (cs) => hesapBakiyeleri(hesaplar, [], { payments: odemeler, customers: cs, services: [], partSales: [], yedekParcaSatislar: [], dealers: [], kdvRates: v.kdvRates, bugun: "2026-12-16" });
    expect(JSON.stringify(kasa(g))).toBe(JSON.stringify(kasa(ham)));
    for (const c of ham) expect(calcCiro(bul(g, c.id), v.kdvRates, odemeler)).toBe(calcCiro(c, v.kdvRates, odemeler));
    const rapor = (cs) => { const r = hesaplaAylikRapor({ customers: cs, payments: odemeler, iadeler: v.iadeler }, "2026-11", { kdvRates: v.kdvRates });
      return { ciroNet: r.ciroNet, toplamKdv: r.toplamKdv, tahsilat: r.tahsilat, kdvKalemleri: r.kdvKalemleri }; };
    expect(rapor(g)).toEqual(rapor(ham));
    expect(satisKdvAylar({ customers: g, payments: odemeler, iadeler: v.iadeler }, ["2026-11"], { kdvRates: v.kdvRates }))
      .toEqual(satisKdvAylar({ customers: ham, payments: odemeler, iadeler: v.iadeler }, ["2026-11"], { kdvRates: v.kdvRates }));
  });
});

describe("Spec 0185: performans", () => {
  // Karar 21: bin müşteri, iki bin ödeme, müşterilerin yarısında blokajlı kart; beş koşunun en iyisi ve getter sayacı.
  const buyukVeri = (sayac) => {
    const customers = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: `M${i}`, installDate: "2026-11-02", currency: "TRY",
      faturali: "Faturalı Yurtiçi", faturaBedeli: 100000, fabrikaSatisBedeli: 100000, kalanBorc: 120000 }));
    const payments = Array.from({ length: 2000 }, (_, i) => {
      const cid = (i % 1000) + 1;
      const kart = cid % 2 === 0;
      const p = { id: 50000 + i, tarih: "2026-11-03", tutar: 1000, currency: "TRY", yontem: kart ? "Kredi Kartı" : "Nakit",
        ...(kart ? { kartKomisyonu: kk(i % 3 ? BITMIS : SUREN) } : {}) };
      Object.defineProperty(p, "customerId", { enumerable: true, get() { sayac.n++; return cid; } });
      return p;
    });
    return { customers, payments };
  };
  it("AC-18 / C6 / R3/2: tek koşu 50 ms altında ve ödemeler müşteri başına bir kez gruplanır", () => {
    const sayac = { n: 0 };
    const { customers, payments } = buyukVeri(sayac);
    let enIyi = Infinity;
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      gorunenMusteriler(customers, payments, [], undefined);
      enIyi = Math.min(enIyi, performance.now() - t);
    }
    expect(enIyi).toBeLessThan(50);
    sayac.n = 0;
    const g = gorunenMusteriler(customers, payments, [], undefined);
    // Grup geçişi 1, dilim içinde calcCiro + sumPayments birer okuma: ödeme başına en çok 4 (O(küme × ödeme) olsa milyon).
    expect(sayac.n).toBeLessThanOrEqual(payments.length * 4);
    expect(g.filter(c => c.id % 2 === 0 && c !== customers[c.id - 1]).length).toBe(500);
  });
});

describe("Spec 0185: taramalar", () => {
  it("AC-13 / C1/3 (Karar 17): `blokajGun … > 0` karşılaştırması yalnız sayılı ve gerekçeli yerlerde; App'te yok", () => {
    const desen = /blokajGun[^;\n]{0,25}>\s*0\b/g;
    const sayim = {};
    for (const f of [...kaynaklar("src/components"), "src/App.jsx"]) {
      const n = (yorumsuz(oku(f)).match(desen) || []).length;
      if (n) sayim[f] = n;
    }
    // Hepsi bekleyen kart tahsilatı gösterimi ya da kart formunun alanı; kalan borç ölçütü değil (X8).
    expect(sayim).toEqual({
      "src/components/SimpleDealers.jsx": 1,               // bayi detayında bekleyen kart rozeti
      "src/components/Dashboard.jsx": 3,                   // bekleyen tahsilatlar ve kart vadesi (:276 yorum, sayılmaz)
      "src/components/KartTaksitAlani.jsx": 2,             // kart taksit formunun blokaj gösterimi
      "src/components/customers/CustomerAddEditForm.jsx": 1, // satış formunun bekleyen kart özeti
      "src/components/customers/detail/deriveCustomerDetail.js": 1, // müşteri detayının bekleyen kart listesi
    });
    const lib = {};
    for (const f of kaynaklar("src/lib")) { const n = (yorumsuz(oku(f)).match(desen) || []).length; if (n) lib[f] = n; }
    expect(lib).toEqual({ "src/lib/utils.js": 1 }); // yalnız kartOdemesiMi
    expect(yorumsuz(oku("src/App.jsx"))).toMatch(/gorunenMusteriler\(customers, livePayments, iadeler, appSettings\.kdvRates\)/);
  });
  it("AC-12 / R5/2: App'in tetikleyicisi UTC günü okur ve memo'nun bağımlılığındadır", () => {
    const s = yorumsuz(oku("src/App.jsx"));
    expect(s).toMatch(/const utcGun = useBugun\(today\);/);
    expect(s).toMatch(/const customersGorunen = useMemo\([^\n]*\[customers, livePayments, iadeler, appSettings\.kdvRates, utcGun\]\)/);
    expect(yorumsuz(oku("src/hooks/useBugun.js"))).toMatch(/useBugun = \(okuyucu = yerelBugun\)/);
  });
  it("R3/3: canlı ödeme dizisi App'te bir kez kopyalanır", () => {
    expect((yorumsuz(oku("src/App.jsx")).match(/withoutDeleted\(paymentsCekli\)/g) || []).length).toBe(1);
  });
  // AC-14 ve AC-16: tarama tabanı `0185-tarama-once.json`; `YAZ_0185=1` ile yazılır, yazımda saklı alan yazıcı satırları
  // c71fb689 ile karşılaştırılır (tek fark kaldırılan memo satırı).
  const YAZICI = /\bkalanBorc\s*(:|=(?!=))/; // nesne alanı ya da atama
  const kalanBorcYazicilari = () => {
    const r = {};
    for (const f of kaynaklar("src")) {
      if (f === "src/lib/utils.js") continue;
      const satirlar = yorumsuz(oku(f)).split("\n").filter(l => YAZICI.test(l)).map(l => l.trim());
      if (satirlar.length) r[f] = satirlar;
    }
    return r;
  };
  const listeler = () => JSON.parse(JSON.stringify({
    BLOB_SECTIONS, MERGE_KEYS, EYLEM_IDLERI, AYAR_ALAN_SEKMELERI, SECTION_GROUP, KILIT_ALANLARI: Object.keys(KILIT_ALANLARI),
    izinler: Object.entries(izinTanimlari).filter(([k, v]) => /_ACTION_GROUPS$/.test(k) && Array.isArray(v))
      .flatMap(([, v]) => v.flatMap(g => (g.items || g.actions || []).map(a => a.id))).sort(),
  }));
  it("AC-14: saklı kalanBorc'un yazıcıları değişmedi", () => {
    const yol = path.join(kok, "tests/fixtures/0185-tarama-once.json");
    if (process.env.YAZ_0185 === "1") {
      const { execSync } = require("node:child_process");
      const once = execSync("git show c71fb689:src/App.jsx", { encoding: "utf8" }).split("\n").filter(l => YAZICI.test(l)).map(l => l.trim());
      expect(once.filter(l => !l.includes("canliOdemeler"))).toEqual(kalanBorcYazicilari()["src/App.jsx"]);
      writeFileSync(yol, JSON.stringify({ yazicilar: kalanBorcYazicilari(), listeler: listeler() }, null, 2) + "\n");
    }
    expect(kalanBorcYazicilari()).toEqual(JSON.parse(readFileSync(yol, "utf8")).yazicilar);
  });
  it("AC-16 / C3: yeni bölüm, birleştirme anahtarı, izin, ayar alanı ve kilit alanı yok; sunucu ve veritabanı bu işin adlarını bilmez", () => {
    const l = listeler();
    delete l.AYAR_ALAN_SEKMELERI.faturaTarihiEsikAy; // spec 0186 ile: fatura tarihi takibinin ayar alanı (Karar 23)
    expect(l.izinler.length).toBeGreaterThan(50);
    expect(l).toEqual(JSON.parse(oku("tests/fixtures/0185-tarama-once.json")).listeler);
    for (const f of ["electron/db.cjs", "electron/serverAuth.cjs", "electron/server.cjs", "src/lib/merge.js", "src/lib/permissions.js", "src/lib/kilitAlanlari.js"]) {
      expect(oku(f), f).not.toMatch(/kartOdemesiMi|gorunenMusteriler/);
    }
  });
});
