// Spec 0177: geçici vergi oranının kendi alanı (motor) ve taramalar. Kıyas `ui/vergi-ayarlari-0177-kiyas`, ekran `ui/vergi-ayarlari-0177`.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import {
  vergiHesapla, tabloDogrula, donemHesabi, kapanisGoruntusu, kapatmaNedeni, vergisizKapatilabilirMi, geciciOranOf, geciciVergiOrani,
  sinirsizDilimYokMu, doluDilimler, KZ_METIN, DONEM_TURU, ORAN_HATASI, TEK_ORAN_KAYNAGI, tekOranIbaresi,
} from "../src/lib/karVergi";
import * as K from "../src/lib/karVergi";
import { VERGI_REJIMI } from "../src/lib/firmaKimligi";
import { kurus } from "../src/lib/gider";
import * as F from "./fixtures/0177-veri";

const GECICI = DONEM_TURU.GECICI, YILLIK = DONEM_TURU.YILLIK;
const T = F.AYAR_GECICI.tablolar[0];
const sahis = (m, tur, tablo = T) => vergiHesapla({ matrahK: kurus(m), rejim: VERGI_REJIMI.SAHIS, tablo, tur });
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1").replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "");
const srcDosyalari = (d = "src") => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? srcDosyalari(`${d}/${e.name}`) : /\.(jsx?|cjs|mjs)$/.test(e.name) ? [`${d}/${e.name}`] : []));

describe("Spec 0177 B: geçici vergi oranı", () => {
  it("AC-11 / AC-12: geçici dönemde şahıs hesabı alanın oranını matrahın tamamına tek oran olarak uygular", () => {
    const v = sahis(500000, GECICI);
    expect(v).toMatchObject({ neden: null, tekOran: 18, hesaplananK: kurus(90000), odenecekVergiK: kurus(90000) });
    expect(v.detay).toEqual([{ dilimK: kurus(500000), oran: 18, vergiK: kurus(90000) }]);
  });
  it("AC-13 / AC-14: alan boşsa (tarifenin ilk dilimi dolu olsa da) geçici vergi hesaplanmaz; yeni neden metni tarifeyi anmaz", () => {
    for (const geciciOran of [undefined, null, ""]) expect(sahis(1000, GECICI, { ...T, geciciOran }).neden).toBe(KZ_METIN.geciciOranYok);
    expect(KZ_METIN.geciciOranYok).toBe("Geçici vergi oranı girilmemiş; geçici vergi hesaplanmadı. Oran Ayarlar › Firma › Vergi Ayarları'ndan girilir.");
    expect(KZ_METIN.geciciOranYok).not.toMatch(/tarife|dilim/i);
    const d = F.GECICI;
    expect(donemHesabi(d, F.ctx(d, F.AYAR)).vergiNeden).toBe(KZ_METIN.geciciOranYok);
  });
  it("AC-15 / AC-25: geçici oran ilk dilimden farklıysa geçici oran kullanılır; ilk dilim değişince geçici vergi değişmez", () => {
    expect(T.sahis.find(x => x.ustSinir === 100000).oran).toBe(15);
    const once = sahis(200000, GECICI);
    expect(once.tekOran).toBe(18);
    const ilkDegisti = { ...T, sahis: T.sahis.map(x => (x.ustSinir === 100000 ? { ...x, oran: 5 } : x)) };
    expect(sahis(200000, GECICI, ilkDegisti)).toEqual(once);
    const d = F.GECICI;
    const h1 = donemHesabi(d, F.ctx(d, F.AYAR_GECICI));
    const h2 = donemHesabi(d, F.ctx(d, { tablolar: [ilkDegisti] }));
    expect(h2.vergi).toEqual(h1.vergi);
    expect(h2.odenecekK).toBe(h1.odenecekK);
  });
  it("AC-16 / R10: yıllıkta kademeli tarife; geçici oran alanı yıllık hesabı etkilemez", () => {
    const sirali = tabloDogrula({ ...F.FORMLAR[0], geciciOran: "18" }).tablo; // kaydedilen tablo sıralıdır
    const y = sahis(500000, YILLIK, sirali);
    expect(y.detay.length).toBe(3);
    expect(y.tekOran).toBeUndefined();
    expect(sahis(500000, YILLIK, { ...sirali, geciciOran: 99 })).toEqual(y);
    const { geciciOran: _g, ...alanSiz } = sirali;
    expect(sahis(500000, YILLIK, alanSiz)).toEqual(y);
  });
  it("AC-17 / R11: tarihli tablo seçimi geçici oran için de geçerli", () => {
    expect(geciciVergiOrani(F.AYAR_IKI, "2026-06-30")).toBe(18);
    expect(geciciVergiOrani(F.AYAR_IKI, "2027-03-31")).toBe(21);
    expect(geciciVergiOrani(F.AYAR_IKI, "2025-12-31")).toBeNull();
    expect(geciciVergiOrani(F.AYAR, "2026-06-30")).toBeNull();
    const d27 = { ...F.GECICI, id: 30, baslangicAy: "2027-01", bitisAy: "2027-03" };
    expect(donemHesabi(d27, F.ctx(d27, F.AYAR_IKI, { bugun: "2027-05-01" })).vergi.tekOran).toBe(21);
    expect(donemHesabi(F.GECICI, F.ctx(F.GECICI, F.AYAR_IKI)).vergi.tekOran).toBe(18);
  });
  it("AC-18 / R12: negatif, yüzden büyük ve belirsiz değer bugünkü oran kuralıyla reddedilir; sıfır geçerli ve sıfır vergi verir", () => {
    const f = F.FORMLAR[0];
    for (const v of ["-1", "100,01", "abc"]) expect(tabloDogrula({ ...f, geciciOran: v }).hata?.geciciOran, v).toBe(ORAN_HATASI);
    expect(tabloDogrula({ ...f, geciciOran: "17,25" }).tablo.geciciOran).toBe(17.25); // ondalık sınırı yok
    const sifir = tabloDogrula({ ...f, geciciOran: "0" });
    expect(sifir.hata).toBeNull();
    expect(sifir.tablo.geciciOran).toBe(0);
    expect(geciciOranOf(sifir.tablo)).toBe(0);
    expect(sahis(500000, GECICI, sifir.tablo)).toMatchObject({ neden: null, hesaplananK: 0, odenecekVergiK: 0 });
  });
  it("AC-20 / C4: alanı olmayan eski tablo okunur; geçici oran yok, yıllık hesap aynı", () => {
    expect(geciciOranOf(F.AYAR.tablolar[0])).toBeNull();
    expect(sahis(500000, YILLIK, F.AYAR.tablolar[0])).toEqual(sahis(500000, YILLIK));
  });
  it("AC-26 / R8/2: tarifesi boş, geçici oranı dolu tabloda geçici dönem hesaplanır, yıllık dönem bugünkü neden metnini verir", () => {
    const bos = { ...T, sahis: [] };
    expect(sahis(100000, GECICI, bos)).toMatchObject({ neden: null, tekOran: 18, hesaplananK: kurus(18000) });
    expect(sahis(100000, YILLIK, bos).neden).toBe(KZ_METIN.oranYok);
  });
  it("AC-7 / R3: tarifesi boş tabloda yıllık dönem KZ_METIN.oranYok verir (dönem hesabında da)", () => {
    const ayar = { tablolar: [{ ...F.AYAR.tablolar[0], sahis: [] }] };
    expect(donemHesabi(F.YILLIK, F.ctx(F.YILLIK, ayar)).vergiNeden).toBe(KZ_METIN.oranYok);
  });
  it("AC-22 / R15: kapanmış geçici dönemin donmuş vergisi ve mahsubu geçici oran değişse de aynı", () => {
    const d = F.GECICI;
    const h = donemHesabi(d, F.ctx(d, F.AYAR_GECICI, { bugun: "2026-08-01" }));
    const kap = { ...d, kapanis: kapanisGoruntusu(d, h, "2026-08-01") };
    expect(kap.kapanis.oranTablosu.geciciOran).toBe(18);
    const sonra = donemHesabi(kap, F.ctx(kap, { tablolar: [{ ...T, geciciOran: 30 }] }, { bugun: "2026-09-01" }));
    expect(sonra.donmus).toBe(true);
    expect(sonra.kapanis.odenecekVergiK).toBe(h.vergi.odenecekVergiK);
    expect(sonra.kapanis.mahsupK).toBe(h.mahsup.mahsupK);
    expect(sonra.kapanis.odenecekK).toBe(h.odenecekK);
  });
  it("Karar 33 (R14/2): geçici oran eksikken geçici dönem kapatılmaz", () => {
    const d = F.GECICI;
    const h = donemHesabi(d, F.ctx(d, F.AYAR, { bugun: "2026-08-01" }));
    expect(vergisizKapatilabilirMi(h)).toBe(false);
    expect(kapatmaNedeni(d, h, "2026-08-01")).toBe(KZ_METIN.geciciOranYok);
  });
  it("R8/4: tek oran ibaresi oranın yeni adresini yazar", () => {
    expect(TEK_ORAN_KAYNAGI).toBe("vergi ayarlarındaki geçici vergi oranı");
    expect(tekOranIbaresi(18)).toBe("Geçici dönemde tek oran: %18 (vergi ayarlarındaki geçici vergi oranı)");
  });
  it("R16 / X1: kurum hesabı geçici oranı okumaz", () => {
    const k = (t) => vergiHesapla({ matrahK: kurus(100000), rejim: VERGI_REJIMI.KURUM, tablo: t, girdiler: F.KURUM_GIRDI, tur: GECICI });
    expect(k({ ...T, geciciOran: 99 })).toEqual(k(F.AYAR.tablolar[0]));
  });
});

describe("Spec 0177 A: dilim doğrulaması", () => {
  it("AC-3 / R6: kalan dilimlerin değerleri korunur, kayıt üst sınıra göre sıralar (sınırsız sonda), boş satır elenir", () => {
    const r = tabloDogrula(F.FORMLAR[0]);
    expect(r.hata).toBeNull();
    expect(r.tablo.sahis).toEqual([{ ustSinir: 100000, oran: 15 }, { ustSinir: 300000, oran: 20 }, { ustSinir: null, oran: 27 }]);
  });
  it("AC-6: bütün dilimler kaldırılınca tarife boş kaydedilir", () => {
    expect(tabloDogrula({ ...F.FORMLAR[0], sahis: [] }).tablo.sahis).toEqual([]);
  });
  it("R3/2 / AC-31 (Karar 37): sınırsız dilim uyarısı dolu dilimlerden; boş tarifede ve boş satırda uyarı yok", () => {
    expect(sinirsizDilimYokMu([{ ustSinir: "100000", oran: "15" }, { ustSinir: "300000", oran: "20" }])).toBe(true);
    expect(sinirsizDilimYokMu([{ ustSinir: "100000", oran: "15" }, { ustSinir: "", oran: "" }])).toBe(true);
    expect(sinirsizDilimYokMu([{ ustSinir: "100000", oran: "15" }, { ustSinir: "", oran: "27" }])).toBe(false);
    expect(sinirsizDilimYokMu([{ ustSinir: "", oran: "" }])).toBe(false);
    expect(sinirsizDilimYokMu([])).toBe(false);
    expect(doluDilimler(F.FORMLAR[0].sahis).length).toBe(3);
    // Uyarı engellemez: doğrulayıcı sınırsız dilimsiz tabloyu kabul eder (bugünkü kural).
    expect(tabloDogrula({ ...F.FORMLAR[0], sahis: [{ ustSinir: "100000", oran: "15" }] }).hata).toBeNull();
  });
});

describe("Spec 0177 taramalar", () => {
  const src = srcDosyalari().map(f => [f, yorumsuz(oku(f))]);
  it("AC-27 / R8/3: tarifenin ilk dilimini seçen fonksiyon kalmadı", () => {
    expect(K.ilkDilim).toBeUndefined();
    for (const [f, s] of src) expect(s, f).not.toMatch(/\bilkDilim\b/);
  });
  it("AC-23 / C1 / C2: geçici oran sabiti yok, tarifeden türetilmiyor; `.geciciOran` yalnız karVergi.js ve Vergi Ayarları'nda", () => {
    for (const [f, s] of src) {
      expect(s, f).not.toMatch(/geciciOran\s*[:=]\s*\d/);
      expect(s, f).not.toMatch(/sahis\??\.?\[\s*0\s*\]/);
      if (/\.geciciOran\b/.test(s)) expect(["src/lib/karVergi.js", "src/components/settings/SettingsVergi.jsx"], f).toContain(f);
    }
  });
  it("AC-24 / C5: yeni bölüm, izin ya da sunucu kuralı yok", () => {
    for (const f of ["electron/serverAuth.cjs", "electron/server.cjs", "electron/db.cjs", "src/components/settings/serverPermissionDefs.js", "src/lib/permissions.js", "src/lib/merge.js"])
      expect(oku(f), f).not.toMatch(/geciciOran|gecici_oran/);
  });
});
