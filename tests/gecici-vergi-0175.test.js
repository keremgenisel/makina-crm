// Spec 0175: geçici vergi dönemi; motor (oran, mahsup, çakışma, yardımcılar), tebliğ örneği ve kaynak taramaları.
import { ayikla0178 } from "./fixtures/0178-ayikla";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BLOB_SECTIONS, AYAR_ALAN_SEKMELERI } = require("../electron/serverAuth.cjs");
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
// C6 (Karar 37): değişen dosyalarda bölüm, ayar ve izin kimliği ile src/lib içe alma kümeleri spec öncesi altınla aynı.
const DOSYALAR = ["src/lib/karVergi.js", "src/components/karvergi/KarVergi.jsx", "src/components/karvergi/VergiBlogu.jsx", "src/components/settings/SettingsVergi.jsx"];
const IZINLER = [...new Set([...oku("src/components/settings/serverPermissionDefs.js").matchAll(/id:\s*"([a-z0-9]+_[a-z0-9_]+)"/g)].map(m => m[1]))];
const AYARLAR = [...new Set([...Object.keys(AYAR_ALAN_SEKMELERI), ...[...oku("electron/db.cjs").matchAll(/appSettings\??\.(\w+)/g)].map(m => m[1])])];
const kumeler = (f) => {
  const s = yorumsuz(oku(f));
  const var_ = (ad) => new RegExp(`\\b${ad}\\b`).test(s);
  return { lib: [...s.matchAll(/from\s+"([./]+(?:lib\/)?[^"]+)"/g)].map(m => m[1]).filter(x => /lib\//.test(x) || x.startsWith("./")).sort(),
    bolum: BLOB_SECTIONS.filter(var_).sort(), ayar: AYARLAR.filter(var_).sort(), izin: IZINLER.filter(var_).sort() };
};
const ALTIN = "tests/fixtures/0175-importlar-once.json";

describe("Spec 0175 taramalar", () => {
  it("AC-34 / C6 (Karar 37): yeni bölüm, ayar alanı, izin ya da motor içe alması eklenmedi", () => {
    const simdi = Object.fromEntries(DOSYALAR.map(f => [f, kumeler(f)]));
    if (process.env.YAZ_0175) fs.writeFileSync(ALTIN, JSON.stringify(simdi, null, 1));
    const altin = JSON.parse(fs.readFileSync(ALTIN, "utf-8"));
    const ayik = ayikla0178(simdi, altin); // spec 0178 ile: vergi ödemesinin bilinçli içe almaları ayıklanır
    for (const f of DOSYALAR) expect(ayik[f], f).toEqual(altin[f]);
  });
});

// ── Motor ──
import {
  vergiHesapla, geciciMahsupOnerisi, donemDogrula, donemHesabi, kapanisGoruntusu, donemAdi, taksitDagit,
  geciciDonemOnerisi, geciciYilSecenekleri, geciciCeyrekUyarisi, geciciSecimUygula, mahsupIbaresi, tekOranIbaresi,
  GECICI_DONEM_ADLARI, CEYREK_UYARISI, geciciMahsupKapsami, mahsupVergisizMetni, DONEM_TURU, KZ_METIN, AY_HATASI, AY_SIRA_HATASI, AY_UZUN_HATASI, cakismaHatasi,
} from "../src/lib/karVergi";
import { VERGI_REJIMI } from "../src/lib/firmaKimligi";
import { kurus } from "../src/lib/gider";
import * as F from "./fixtures/0175-veri";
import { taksitOdemeleri } from "../src/lib/vergiTaksit";
// spec 0178 ile: ödenmişlik dönem kaydındaki işaretten değil, bağlı gider kaleminin ödemesinden (tek okuyucu).
const vergiOdendi = (donemId, taksitId, tutar, tarih = "2026-05-17") => taksitOdemeleri(
  [{ id: `vk-${donemId}-${taksitId}`, tarih, turId: 5, tutar, vergiDonemId: donemId, vergiTaksitId: taksitId }],
  [{ id: `vh-${donemId}-${taksitId}`, tur: "odeme", tarih, tutar, giderId: `vk-${donemId}-${taksitId}`, hesapId: 51 }]);


const GECICI = DONEM_TURU.GECICI, YILLIK = DONEM_TURU.YILLIK;
const tablo = F.AYAR.tablolar[0];
const sahis = (matrahTL, tur, t = tablo) => vergiHesapla({ matrahK: kurus(matrahTL), rejim: VERGI_REJIMI.SAHIS, tablo: t, tur });
const kapat = (d, donemler, bugun) => { const h = donemHesabi(d, F.ctx(d, { donemler, bugun })); return { ...d, kapanis: kapanisGoruntusu(d, h, bugun) }; };

describe("Spec 0175 A: oran", () => {
  // spec 0177 ile: oran tarifenin ilk diliminden değil geçici vergi oranı alanından (veride ikisi de 15; ayrım 0177 AC-15/AC-25'te).
  it("AC-1 / AC-2 / AC-39: geçicide matrahın tamamına geçici vergi oranı; dizi tek elemanlı, tekOran işareti", () => {
    const v = sahis(50000, GECICI);
    expect(v.tekOran).toBe(15);
    expect(v.detay).toEqual([{ dilimK: kurus(50000), oran: 15, vergiK: kurus(7500) }]);
    expect(v).toMatchObject({ neden: null, hesaplananK: kurus(7500), odenecekVergiK: kurus(7500), uygulanan: "hesaplanan" });
  });
  // spec 0177 ile (R8/3): "ilk dilim en küçük üst sınırlıdır" testi kalktı; oran tarifeden okunmaz, `ilkDilim` silindi.
  it("AC-3: matrah ilk dilimin üst sınırını aşsa da üst dilimler devreye girmez", () => {
    const v = sahis(500000, GECICI);
    expect(v.detay.length).toBe(1);
    expect(v.hesaplananK).toBe(kurus(75000));
  });
  it("AC-4 (spec 0177 ile): geçici vergi oranı girilmemişse vergi hesaplanmaz, geciciOranYok (tarife dolu olsa da)", () => {
    for (const geciciOran of [null, undefined, "", "abc"]) expect(sahis(1000, GECICI, { sahis: [{ ustSinir: 100, oran: 15 }, { ustSinir: null, oran: 27 }], geciciOran }).neden).toBe(KZ_METIN.geciciOranYok);
    expect(KZ_METIN.geciciOranYok).toBe("Geçici vergi oranı girilmemiş; geçici vergi hesaplanmadı. Oran Ayarlar › Firma › Vergi Ayarları'ndan girilir.");
  });
  it("AC-5: oran tablosu hiç yoksa bugünkü neden metni", () => {
    // spec 0177 ile (R8/2): geçicide kapı tarifeye bakmaz; tarifesiz ve geçici oransız tabloda geçici oranın nedeni.
    expect(sahis(1000, GECICI, { sahis: [] }).neden).toBe(KZ_METIN.geciciOranYok);
    const d = { ...F.G2 };
    expect(donemHesabi(d, F.ctx(d, { vergiAyarlari: undefined })).vergiNeden).toBe(KZ_METIN.oranYok);
  });
  it("AC-40: yıllıkta ve parametresiz çağrıda dizi dilim dilim", () => {
    const sirali = { sahis: [{ ustSinir: 100000, oran: 15 }, { ustSinir: 300000, oran: 20 }, { ustSinir: null, oran: 27 }] };
    expect(sahis(500000, YILLIK, sirali).detay.length).toBe(3);
    expect(vergiHesapla({ matrahK: kurus(500000), rejim: VERGI_REJIMI.SAHIS, tablo: sirali })).toEqual(sahis(500000, YILLIK, sirali));
    expect(sahis(500000, YILLIK, sirali).tekOran).toBeUndefined();
  });
  it("AC-7 / AC-48: kurumda geçici ve yıllık aynı hesap, asgari karşılaştırma geçicide de", () => {
    const k = (tur) => vergiHesapla({ matrahK: kurus(100000), rejim: VERGI_REJIMI.KURUM, tablo, girdiler: F.KURUM_GIRDI, tur });
    expect(k(GECICI)).toEqual(k(YILLIK));
    expect(k(GECICI).asgariK).not.toBeNull();
    expect(k(GECICI).tekOran).toBeUndefined();
  });
});

describe("Spec 0175 B: mahsup", () => {
  it("AC-10 / AC-11 / AC-14 / AC-15 / AC-38: geçicide kapsanan kapanmış dönemin donmuş ödenecek vergisi (ödenmemiş, plan elle değişmiş olsa da)", () => {
    expect(geciciMahsupOnerisi(F.G2, [F.G1, F.G2])).toBe(1234000);
    expect(F.G1.kapanis.taksitler[0].tutarK).not.toBe(F.G1.kapanis.odenecekK);
    const h = donemHesabi(F.G2, F.ctx(F.G2, { donemler: [F.G1, F.G2] }));
    expect(h.mahsup).toMatchObject({ oneriK: 1234000, mahsupK: 1234000, duzeltildi: false, oneriVar: true });
    expect(h.odenecekK).toBe(Math.max(0, h.vergi.odenecekVergiK - 1234000));
  });
  it("AC-12: dönem kendini mahsup etmez (kimlik), aynı aralıklı başka kimlik sayılır", () => {
    const kendi = { ...F.G1, id: 99 };
    expect(geciciMahsupOnerisi(F.G1, [F.G1])).toBe(0);
    expect(geciciMahsupOnerisi({ ...F.G1, id: "11" }, [F.G1])).toBe(0);
    expect(geciciMahsupOnerisi(kendi, [F.G1, kendi])).toBe(1234000);
  });
  it("AC-13: çeyreklik aralıkta önceki çeyrek mahsup edilmez", () => {
    const q2 = { id: 20, tur: GECICI, baslangicAy: "2026-04", bitisAy: "2026-06" };
    expect(geciciMahsupOnerisi(q2, [F.G1, q2])).toBe(0);
  });
  it("AC-16: yıllıkta yalnız ödenmiş taksitler", () => {
    expect(geciciMahsupOnerisi(F.YILLIK, [F.YILLIK, F.G1])).toBe(0);
    expect(geciciMahsupOnerisi(F.YILLIK, [F.YILLIK, F.G1], vergiOdendi(F.G1.id, "t1", 10000))).toBe(1000000); // spec 0178 ile
  });
  it("AC-17: açık dönem mahsuba girmez; çöpteki de girmez", () => {
    const g3 = { id: 30, tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-09" };
    expect(geciciMahsupOnerisi(g3, [F.G2, g3])).toBe(0);
    expect(geciciMahsupOnerisi(g3, [{ ...F.G1, deletedAt: "2026-06-01" }, g3])).toBe(0);
  });
  it("AC-18 / AC-19: elle mahsup kullanılır ve işaretlenir, öneri onu ezmez", () => {
    const d = { ...F.G2, girdiler: { mahsup: "100" } };
    expect(donemHesabi(d, F.ctx(d, { donemler: [F.G1, d] })).mahsup).toMatchObject({ oneriK: 1234000, mahsupK: 10000, duzeltildi: true });
  });
  it("AC-21 / AC-22 / AC-47: kapanınca mahsup donar; donmuş görüntüde oneriVar yok ve yeniden hesaplanmaz", () => {
    const k = kapat(F.G2, [F.G1, F.G2], "2026-08-01");
    expect(k.kapanis.mahsupK).toBe(1234000);
    expect("oneriVar" in k.kapanis).toBe(false);
    expect(JSON.stringify(k.kapanis)).not.toMatch(/otomatik|oneriVar|tekOran/);
    const h = donemHesabi(k, F.ctx(k, { donemler: [k] }));
    expect(h.donmus).toBe(true);
    expect(h.kapanis.mahsupK).toBe(1234000);
    expect(donemHesabi(F.YILLIK, F.ctx(F.YILLIK)).mahsup.oneriVar).toBe(true);
  });
  it("triyaj bulgu 1: vergisi hesaplanmadan kapanmış dönem öneriye girmez, sayısı döner ve ibarede yazılır", () => {
    const vergisiz = { ...F.G1, kapanis: { kapanisGunu: "2026-05-01", vergiNeden: KZ_METIN.oranYok, odenecekK: null, mahsupK: null, taksitler: [] } };
    expect(geciciMahsupKapsami(F.G2, [vergisiz, F.G2])).toEqual({ oneriK: 0, vergisizSayi: 1 });
    expect(geciciMahsupKapsami(F.YILLIK, [vergisiz, F.YILLIK])).toEqual({ oneriK: 0, vergisizSayi: 1 });
    expect(geciciMahsupKapsami(F.G2, [F.G1, F.G2])).toEqual({ oneriK: 1234000, vergisizSayi: 0 });
    const h = donemHesabi(F.G2, F.ctx(F.G2, { donemler: [vergisiz, F.G2] }));
    expect(h.mahsup).toMatchObject({ oneriK: 0, vergisizSayi: 1, oneriVar: true });
    expect("vergisizSayi" in donemHesabi(F.G2, F.ctx(F.G2, { donemler: [F.G1, F.G2] })).mahsup).toBe(false);
    expect(mahsupIbaresi(GECICI, 0, 1)).toContain(mahsupVergisizMetni(1));
    expect(mahsupIbaresi(GECICI, 0)).not.toMatch(/Vergisi hesaplanmadan/);
  });
  it("Karar 38: zararla kapanan dönemin donmuş ödenecek vergisi 0 toplanır", () => {
    const z = { ...F.G1, kapanis: { ...F.G1.kapanis, odenecekK: 0 } };
    expect(geciciMahsupOnerisi(F.G2, [z, F.G2])).toBe(0);
  });
  it("AC-23: tebliğ örneği — %15, kümülatif 100 / 300 / 800 → 15 / 30 / 75", () => {
    const AYAR15 = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 1000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: {}, geciciOran: 15 }] }; // spec 0177 ile
    const ctx = (d, l, bugun) => F.ctx(d, { donemler: l, vergiAyarlari: AYAR15, bugun });
    const d = (id, bit, m) => ({ id, tur: GECICI, baslangicAy: "2026-01", bitisAy: bit, girdiler: { matrahElle: String(m) } });
    let l = [];
    const sonuc = [];
    for (const [id, bit, m, gun] of [[1, "2026-03", 100, "2026-05-01"], [2, "2026-06", 300, "2026-08-01"], [3, "2026-09", 800, "2026-11-01"]]) {
      const x = d(id, bit, m);
      const h = donemHesabi(x, ctx(x, [...l, x], gun));
      sonuc.push(h.odenecekK);
      l = [...l, { ...x, kapanis: kapanisGoruntusu(x, h, gun) }];
    }
    expect(sonuc).toEqual([1500, 3000, 7500]);
  });
  it("AC-20 / R12: iki adlı ibare; geçici olan ödenmemişleri de saydığını yazar", () => {
    expect(mahsupIbaresi(GECICI, 1234000)).toMatch(/ödenmemiş olanlar da sayılır/);
    expect(mahsupIbaresi(YILLIK, 0)).toMatch(/ödenmiş vergisi \(gider kaleminden\)/); // spec 0178 R23/2 ile
    expect(mahsupIbaresi(GECICI, 1234000)).toMatch(/12\.340,00 ₺/);
  });
  it("R9/2 çift sayım: taksitler ödenecek tutardan dağıtılır", () => {
    expect(taksitDagit(1234000, { sayi: 2 }).taksitler.reduce((a, t) => a + t.tutarK, 0)).toBe(1234000);
  });
});

describe("Spec 0175 C: dönem önerisi ve çakışma", () => {
  // spec 0181 ile (R1, R1/2; 0175 R15 ve AC-25 ters çevrildi): öneri ve adlar çeyreklik.
  it("AC-24 / AC-25 / AC-29: dört dönem ve adları (spec 0181 ile çeyreklik)", () => {
    expect(GECICI_DONEM_ADLARI).toEqual(["1. dönem (Ocak-Mart)", "2. dönem (Nisan-Haziran)", "3. dönem (Temmuz-Eylül)", "4. dönem (Ekim-Aralık)"]);
    expect([1, 2, 3, 4].map(n => geciciDonemOnerisi(2026, n))).toEqual([
      { baslangicAy: "2026-01", bitisAy: "2026-03" }, { baslangicAy: "2026-04", bitisAy: "2026-06" },
      { baslangicAy: "2026-07", bitisAy: "2026-09" }, { baslangicAy: "2026-10", bitisAy: "2026-12" }]);
    expect(geciciDonemOnerisi(2026, 5)).toBeNull();
  });
  it("AC-42: yıl seçenekleri bugünün yılı ±5", () => {
    expect(geciciYilSecenekleri("2026-12-08")).toEqual([2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031]);
  });
  it("AC-43 / AC-44 / Karar 35: numara doldurur, numara varken yıl yeniden doldurur, numarasız yıl ve tür değişimi aylara dokunmaz", () => {
    const f = { tur: GECICI, baslangicAy: "2025-04", bitisAy: "2025-05", geciciYil: 2026 };
    expect(geciciSecimUygula(f, { geciciYil: 2025 })).toMatchObject({ baslangicAy: "2025-04", bitisAy: "2025-05" });
    const n = geciciSecimUygula(f, { geciciNo: 2 });
    // spec 0181 ile: 2. dönem çeyreklik (Nisan-Haziran).
    expect(n).toMatchObject({ baslangicAy: "2026-04", bitisAy: "2026-06" });
    expect(geciciSecimUygula(n, { geciciYil: 2025 })).toMatchObject({ baslangicAy: "2025-04", bitisAy: "2025-06" });
    const y = geciciSecimUygula(n, { tur: YILLIK });
    expect(y).toMatchObject({ baslangicAy: "2026-04", bitisAy: "2026-06" });
    expect("geciciNo" in y).toBe(false);
  });
  it("AC-27 / AC-28 / AC-45: çeyrekle bitmeyen aralıkta uyarı; doğrulayıcının hata nesnesine girmez", () => {
    const f = { tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-05" };
    expect(geciciCeyrekUyarisi(f)).toBe(CEYREK_UYARISI);
    for (const ay of ["03", "06", "09", "12"]) expect(geciciCeyrekUyarisi({ ...f, bitisAy: `2026-${ay}` }), ay).toBeNull(); // triyaj bulgu 2: dört çeyrek sonu
    expect(geciciCeyrekUyarisi({ ...f, tur: YILLIK })).toBeNull();
    expect(donemDogrula(f, []).hata).toBeNull();
  });
  it("AC-31: ay geçerliliği, sıra ve 12 ay sınırı aynen", () => {
    expect(donemDogrula({ tur: GECICI, baslangicAy: "2026-13", bitisAy: "2026-03" }).hata.baslangicAy).toBe(AY_HATASI);
    expect(donemDogrula({ tur: GECICI, baslangicAy: "2026-06", bitisAy: "2026-03" }).hata.bitisAy).toBe(AY_SIRA_HATASI);
    expect(donemDogrula({ tur: GECICI, baslangicAy: "2026-01", bitisAy: "2027-01" }).hata.bitisAy).toBe(AY_UZUN_HATASI);
    expect(donemDogrula({ tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-12" }).hata).toBeNull();
  });
  it("AC-36: aynı bitiş ayına sahip ikinci geçici dönem bugünkü çakışma metniyle reddedilir", () => {
    const l = [F.G2];
    expect(donemDogrula({ tur: GECICI, baslangicAy: "2026-04", bitisAy: "2026-06" }, l).hata.bitisAy).toBe(cakismaHatasi(F.G2));
    expect(donemDogrula({ tur: GECICI, baslangicAy: "2026-04", bitisAy: "2026-06" }, l, F.G2.id).hata).toBeNull();
  });
  it("AC-37: kümülatif dört geçici dönem aynı yılda birlikte kaydedilir; yıllıkta örtüşme yine reddedilir", () => {
    const l = [];
    for (let n = 1; n <= 4; n++) {
      const v = donemDogrula({ tur: GECICI, ...geciciDonemOnerisi(2026, n) }, l);
      expect(v.hata).toBeNull();
      l.push({ id: n, ...v.kayit });
    }
    expect(donemDogrula({ tur: YILLIK, baslangicAy: "2026-01", bitisAy: "2026-12" }, l).hata).toBeNull();
    expect(donemDogrula({ tur: YILLIK, baslangicAy: "2026-06", bitisAy: "2027-05" }, [F.YILLIK]).hata.bitisAy).toMatch(/çakışıyor/);
  });
  it("AC-41: numara ve yıl kayda yazılmaz, ad aralıktan türer", () => {
    const v = donemDogrula({ tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-06", geciciYil: 2026, geciciNo: 2, ad: "" });
    expect(v.kayit).toEqual({ tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-06" });
    expect(donemAdi(v.kayit)).toBe(donemAdi({ tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-06" }));
  });
  it("AC-8 / R6: tek oran ibaresi değeri ve kaynağı yazar (ayarın ondalığı, virgülle)", () => {
    expect(tekOranIbaresi(15)).toBe("Geçici dönemde tek oran: %15 (vergi ayarlarındaki geçici vergi oranı)"); // spec 0177 ile (R8/4)
    expect(tekOranIbaresi(15.5)).toMatch(/%15,5 /);
  });
});

describe("Spec 0175 taramalar (AC-9, AC-20, AC-32, AC-33)", () => {
  const ekran = ["src/components/karvergi/KarVergi.jsx", "src/components/karvergi/VergiBlogu.jsx"].map(f => yorumsuz(oku(f))).join("\n");
  it("AC-32: tek oran kaynakta sabit değil; motor oranı tablodan okur", () => {
    const m = yorumsuz(oku("src/lib/karVergi.js"));
    expect(m).not.toMatch(/tekOran\s*[:=]\s*\d/);
    expect(m).not.toMatch(/oran\s*[:=]\s*(15|20|25|27|40)\b/);
    expect(ekran).not.toMatch(/%\s*15\b|\b15\s*\/\s*100\b/);
  });
  it("AC-33: ekranlar oran yapısına göre dallanmaz, çarpım ve mahsup toplaması yazmaz", () => {
    expect(ekran).not.toMatch(/geciciMahsupOnerisi|ilkDilim|sahisVergisi|kapanis\.odenecekK|taksitOdemeleri\?\.\[ts\.id\]/);
    expect(yorumsuz(oku("src/components/karvergi/VergiBlogu.jsx"))).not.toMatch(/DONEM_TURU|\.oran\s*\*|\*\s*\w*\.oran/);
  });
  it("AC-20 / R12: eski cümle ve eski işaret kaynakta yok", () => {
    const src = ["src/lib/karVergi.js", "src/components/karvergi/VergiBlogu.jsx", "src/components/karvergi/KarVergi.jsx"].map(f => yorumsuz(oku(f))).join("\n");
    expect(src).not.toMatch(/Geçici dönemde mahsup elle girilir/);
    expect(src).not.toMatch(/\.otomatik\b|otomatik:/);
  });
  // spec 0177 ile (C7): 0175'in "Vergi Ayarları'na alan eklenmez" kısıtı kalktı; geçici oran kendi alanında, tek oran işareti ekranda yok.
  it("AC-9 (spec 0177 ile): Vergi Ayarları geçici oranı kendi alanından yazar, tek oran işaretini ve ilk dilimi bilmez", () => {
    const v = yorumsuz(oku("src/components/settings/SettingsVergi.jsx"));
    expect(v).toMatch(/GECICI_ORAN_ETIKETI/);
    expect(v).not.toMatch(/tekOran|ilkDilim/);
  });
});

describe("Spec 0175 triyaj bulgu 1: gerçek vergisiz kapanış", () => {
  it("oran tablosu 1 Nisan'dan başlıyorsa 1. dönem vergisiz kapanır ve 2. dönemin mahsubunda sayılır", () => {
    const AYAR_NISAN = { tablolar: [{ ...F.AYAR.tablolar[0], from: "2026-04-01" }] };
    const g1 = { id: 41, tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-03" };
    const h1 = donemHesabi(g1, F.ctx(g1, { vergiAyarlari: AYAR_NISAN, bugun: "2026-05-01" }));
    expect(h1.vergiNeden).toBeTruthy();
    const k1 = { ...g1, kapanis: kapanisGoruntusu(g1, h1, "2026-05-01") };
    const g2 = { id: 42, tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-06" };
    expect(donemHesabi(g2, F.ctx(g2, { vergiAyarlari: AYAR_NISAN, donemler: [k1, g2] })).mahsup).toMatchObject({ oneriK: 0, vergisizSayi: 1 });
  });
});
