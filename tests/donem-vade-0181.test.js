// Spec 0181: geçici dönem aralığı çeyreklik, vade ve taksit sayısı önerisi. Saf motor (karVergi.js), kapanış ve hatırlatıcı
// zinciri, kaynak taramaları. Ekran tarafı `tests/ui/donem-vade-0181.test.jsx`'te, kıyas `donem-vade-0181-kiyas.test.js`'te.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { createHash } from "node:crypto";
import {
  GECICI_DONEM_ADLARI, geciciDonemOnerisi, geciciSecimUygula, geciciCeyrekUyarisi, geciciMahsupKapsami, CEYREK_UYARISI, DONEM_TURU,
  taksitOnerisi, taksitDagit, donemHesabi, kapanisGoruntusu, donemKimligi, VADE_ONERI_NOTU,
} from "../src/lib/karVergi";
import { VERGI_REJIMI } from "../src/lib/firmaKimligi";
import { vergiTaksitHatirlatmalari } from "../src/lib/vergiHatirlatma";
import * as F from "./fixtures/0175-veri";

const GECICI = DONEM_TURU.GECICI, YILLIK = DONEM_TURU.YILLIK;
const { SAHIS: S, KURUM: K } = VERGI_REJIMI;
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
const vadeler = (h) => h.taksit.taksitler.map(t => t.vade);
// Triyaj (bulgu 1) ile: öneri yalnız ödenecek vergi varken; fikstür dönemlerine elle matrah verilir (ek.girdiler onun üstüne).
const G = (baslangicAy, bitisAy, ek = {}) => ({ id: 91, tur: GECICI, baslangicAy, bitisAy, ...ek, girdiler: { matrahElle: "100.000", ...(ek.girdiler || {}) } });
const Y = (baslangicAy, bitisAy, ek = {}) => ({ id: 92, tur: YILLIK, baslangicAy, bitisAy, ...ek });
const hesap = (d, ek = {}) => donemHesabi(d, F.ctx(d, ek));

describe("Spec 0181 A: dönem aralığı çeyreklik", () => {
  it("AC-1 / AC-2 / AC-3 / AC-4: dört dönemin önerisi çeyreğin kendisi", () => {
    expect([1, 2, 3, 4].map(n => geciciDonemOnerisi(2026, n))).toEqual([
      { baslangicAy: "2026-01", bitisAy: "2026-03" }, { baslangicAy: "2026-04", bitisAy: "2026-06" },
      { baslangicAy: "2026-07", bitisAy: "2026-09" }, { baslangicAy: "2026-10", bitisAy: "2026-12" }]);
    expect(geciciDonemOnerisi(2026, 0)).toBeNull();
    expect(geciciDonemOnerisi(2026, 5)).toBeNull();
  });
  it("AC-5: yıl değişince öneri o yılın çeyreğini verir", () => {
    const f = geciciSecimUygula({ tur: GECICI, geciciYil: 2026 }, { geciciNo: 3 });
    expect(geciciSecimUygula(f, { geciciYil: 2027 })).toMatchObject({ baslangicAy: "2027-07", bitisAy: "2027-09" });
  });
  it("AC-32: açılır listedeki dört adın parantezi çeyreklik aralığı yazar", () => {
    expect(GECICI_DONEM_ADLARI).toEqual(["1. dönem (Ocak-Mart)", "2. dönem (Nisan-Haziran)", "3. dönem (Temmuz-Eylül)", "4. dönem (Ekim-Aralık)"]);
  });
  it("AC-6 / AC-7: öneri bağlayıcı değil; kümülatif aralık elle girilebilir ve numarasız yıl aylara dokunmaz", () => {
    const f = geciciSecimUygula({ tur: GECICI, geciciYil: 2026 }, { geciciNo: 2 });
    const elle = { ...f, baslangicAy: "2026-01" };
    expect(elle).toMatchObject({ baslangicAy: "2026-01", bitisAy: "2026-06" });
    const { geciciNo: _n, ...numarasiz } = elle;
    expect(geciciSecimUygula(numarasiz, { geciciYil: 2025 })).toMatchObject({ baslangicAy: "2026-01", bitisAy: "2026-06" });
  });
  it("AC-8 / AC-51: uyarı yalnız bitiş ayına bakar; çeyrek ortasında başlayan aralık uyarı doğurmaz (R3/2)", () => {
    expect(geciciCeyrekUyarisi({ tur: GECICI, baslangicAy: "2026-01", bitisAy: "2026-05" })).toBe(CEYREK_UYARISI);
    expect(geciciCeyrekUyarisi({ tur: GECICI, baslangicAy: "2026-02", bitisAy: "2026-06" })).toBeNull();
  });
  it("AC-9: yıllık dönemin aralık önerisi değişmedi (yıllık türde seçim aylara dokunmaz, numara düşer)", () => {
    const y = geciciSecimUygula({ tur: YILLIK, baslangicAy: "2026-01", bitisAy: "2026-12", geciciYil: 2026 }, { geciciNo: 2 });
    expect(y).toMatchObject({ baslangicAy: "2026-01", bitisAy: "2026-12" });
    expect("geciciNo" in y).toBe(false);
  });
  it("AC-10 / AC-11: çeyreklik aralıkta önceki dönemin vergisi mahsup edilmez, kümülatif aralıkta edilir (0175 kuralı)", () => {
    const ceyrek = G("2026-04", "2026-06");
    expect(geciciMahsupKapsami(ceyrek, [F.G1, ceyrek]).oneriK).toBe(0);
    const kumulatif = G("2026-01", "2026-06");
    expect(geciciMahsupKapsami(kumulatif, [F.G1, kumulatif]).oneriK).toBe(F.G1.kapanis.odenecekK);
  });
});

describe("Spec 0181 B: geçici vergi vadesi", () => {
  it("AC-12 / AC-13 / AC-14 / AC-15: dönem sonunu izleyen ikinci ayın 17'si; Aralık'ta izleyen yılın Şubat'ı", () => {
    expect(["2026-03", "2026-06", "2026-09", "2026-12"].map(b => taksitOnerisi({ tur: GECICI, rejim: S, bitisAy: b }).vadeler))
      .toEqual([["2026-05-17"], ["2026-08-17"], ["2026-11-17"], ["2027-02-17"]]);
    expect(vadeler(hesap(G("2026-10", "2026-12")))).toEqual(["2027-02-17"]);
  });
  it("AC-33: öneri bitiş ayından türer; numara taşımayan kaydedilmiş dönemde de çalışır", () => {
    const d = G("2026-07", "2026-09"); // kayıtta dönem numarası yok (0175 R14/2)
    expect("geciciNo" in d).toBe(false);
    expect(vadeler(hesap(d))).toEqual(["2026-11-17"]);
    expect(vadeler(hesap(G("2026-01", "2026-09")))).toEqual(["2026-11-17"]); // kümülatif aralıkta da bitiş ayı belirler
  });
  it("AC-34: kurum rejiminde geçici dönemin vade önerisi şahısla aynı (R6/3)", () => {
    const d = G("2026-04", "2026-06", { girdiler: F.KURUM_GIRDI });
    expect(vadeler(hesap(d, { factory: F.LTD }))).toEqual(["2026-08-17"]);
    expect(taksitOnerisi({ tur: GECICI, rejim: K, bitisAy: "2026-06" })).toEqual(taksitOnerisi({ tur: GECICI, rejim: S, bitisAy: "2026-06" }));
    expect(taksitOnerisi({ tur: GECICI, rejim: null, bitisAy: "2026-06" })).toEqual({ sayi: 1, vadeler: ["2026-08-17"] });
  });
  it("AC-16 / AC-36: dolu vade öneriyle ezilmez; öneri yalnız boş konuma, işaretiyle", () => {
    const d = G("2026-04", "2026-06", { girdiler: { taksit: { vadeler: ["2026-08-20"] } } });
    const t = hesap(d).taksit.taksitler[0];
    expect(t.vade).toBe("2026-08-20");
    expect(t.vadeOnerildi).toBeUndefined();
    const o = hesap(G("2026-04", "2026-06")).taksit.taksitler[0];
    expect(o).toMatchObject({ vade: "2026-08-17", vadeOnerildi: true });
  });
  it("AC-17 / AC-39: taksit sayısı birden çoksa yalnız ilk taksidin vadesi önerilir, öteki konumlar boş (konumsal öneri)", () => {
    expect(vadeler(hesap(G("2026-04", "2026-06", { girdiler: { taksit: { sayi: "3" } } })))).toEqual(["2026-08-17", "", ""]);
    expect(vadeler(hesap(Y("2026-01", "2026-12", { girdiler: { taksit: { sayi: "3" } } })))).toEqual(["2027-03-31", "2027-07-31", ""]);
  });
  it("AC-35 / R8/2: öneri kayda yazılmaz; motor dönem kaydını değiştirmez", () => {
    const d = G("2026-04", "2026-06");
    const once = JSON.stringify(d);
    hesap(d);
    expect(JSON.stringify(d)).toBe(once);
    expect(d.girdiler.taksit).toBeUndefined();
  });
});

describe("Spec 0181 C: yıllık taksit ve vade", () => {
  it("AC-18 / AC-19 / AC-20 / AC-21: şahısta iki taksit, 31 Mart ve 31 Temmuz", () => {
    const h = hesap(Y("2026-01", "2026-12"));
    expect(h.taksit.taksitler).toHaveLength(2);
    expect(vadeler(h)).toEqual(["2027-03-31", "2027-07-31"]);
    expect(h.taksit.taksitler.reduce((a, t) => a + t.tutarK, 0)).toBe(h.odenecekK);
    expect(h.taksit.oneriSayi).toBe(2);
  });
  it("AC-18a / AC-23 / AC-24: öneri Firma Kimliği'nin türüne göre; kurumda tek taksit, izleyen yılın 30 Nisan'ı", () => {
    const h = hesap(F.YILLIK_KURUM, { factory: F.LTD });
    expect(h.kimlik.rejim).toBe(K);
    expect(h.taksit.taksitler).toHaveLength(1);
    expect(vadeler(h)).toEqual(["2027-04-30"]);
    expect(hesap(F.YILLIK).kimlik.rejim).toBe(S);
  });
  it("AC-41: yıllık vadeler bitiş ayından türer (takvim yılından kısa dönemde de)", () => {
    expect(taksitOnerisi({ tur: YILLIK, rejim: S, bitisAy: "2026-06" }).vadeler).toEqual(["2026-09-30", "2027-01-31"]);
    expect(taksitOnerisi({ tur: YILLIK, rejim: K, bitisAy: "2026-06" }).vadeler).toEqual(["2026-10-31"]);
    expect(taksitOnerisi({ tur: YILLIK, rejim: K, bitisAy: "2026-12" }).vadeler).toEqual(["2027-04-30"]);
    // Triyaj (bulgu 3): Ocak-Haziran kurum dönemi, dönem hesabı üzerinden.
    const kisa = Y("2026-01", "2026-06", { girdiler: F.KURUM_GIRDI });
    expect(vadeler(hesap(kisa, { factory: F.LTD }))).toEqual(["2026-10-31"]);
  });
  it("AC-22 / AC-40 / R13/2: sayı değişince girilmiş vadeler yerinde kalır; bire inince yalnız ilk vade önerilir", () => {
    const girdi = { taksit: { sayi: "3", vadeler: ["", "2027-06-15", "2027-09-01"] } };
    expect(vadeler(hesap(Y("2026-01", "2026-12", { girdiler: girdi })))).toEqual(["2027-03-31", "2027-06-15", "2027-09-01"]);
    const bir = { taksit: { ...girdi.taksit, sayi: "1" } };
    expect(vadeler(hesap(Y("2026-01", "2026-12", { girdiler: bir })))).toEqual(["2027-03-31"]);
    expect(vadeler(hesap(Y("2026-01", "2026-12", { girdiler: { taksit: { sayi: "1" } } })))).toEqual(["2027-03-31"]);
  });
  it("AC-38: elle tutarlı yıllık şahısta sayı önerisi uygulanmaz, sıfır tutarlı ikinci taksit doğmaz", () => {
    const h = hesap(Y("2026-01", "2026-12", { girdiler: { taksit: { tutarlar: [(hesap(F.YILLIK).odenecekK / 100).toFixed(2).replace(".", ",")] } } }));
    expect(h.taksit.taksitler).toHaveLength(1);
    expect(h.taksit.hata).toBeNull();
    expect(h.taksit.oneriSayi).toBe(1);
    expect(h.taksit.taksitler.every(t => t.tutarK > 0)).toBe(true);
    expect(vadeler(h)).toEqual(["2027-03-31"]); // vade önerisi yine konumsal
  });
  it("AC-42: dönem içinde tür değişmişse öneri bitiş ayının türünü izler (R10/2)", () => {
    const iki = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }, { from: "2026-07-01", unvan: "Altuntaş Ltd.", tur: "ltd" }] };
    const d = { ...F.YILLIK_KURUM };
    expect(donemKimligi(d, iki, "2027-01-10")).toMatchObject({ rejim: K, ikiKimlik: true });
    const h = hesap(d, { factory: iki });
    expect(vadeler(h)).toEqual(["2027-04-30"]);
    expect(h.taksit.taksitler).toHaveLength(1);
  });
  it("AC-25 / AC-43: şirket türü girilmemişse öneri yapılmaz; motor taksit kurmadan döner", () => {
    expect(taksitOnerisi({ tur: YILLIK, rejim: null, bitisAy: "2026-12" })).toBeNull();
    const h = hesap(F.YILLIK, { factory: { name: "Altuntaş Makina" } });
    expect(h.turYok).toBe(true);
    expect(h.taksit).toBeNull();
  });
});

describe("Spec 0181 D: not, kapanış ve seçenek", () => {
  it("AC-26 / AC-27 / AC-45: not metni ve görünürlüğü motordan; öneri olan iki türde dolu", () => {
    expect(VADE_ONERI_NOTU).toMatch(/hafta sonu ve resmî tatil kaydırması uygulanmaz/);
    expect(hesap(G("2026-04", "2026-06")).taksit.vadeNotu).toBe(VADE_ONERI_NOTU);
    expect(hesap(F.YILLIK).taksit.vadeNotu).toBe(VADE_ONERI_NOTU);
    expect(taksitDagit(100, {}, { tur: "bilinmeyen", rejim: S, bitisAy: "2026-06" }).vadeNotu).toBeUndefined();
    expect(taksitDagit(100, {}, { tur: GECICI, rejim: S, bitisAy: "" }).vadeNotu).toBeUndefined();
  });
  it("AC-28: kapanmış dönemin taksit planı ve vadeleri değişmez (vadesiz donmuş taksit öneri almaz)", () => {
    const h = hesap(F.G1, { donemler: [F.G1] });
    expect(h.donmus).toBe(true);
    expect(h.taksit).toBeUndefined();
    expect(h.kapanis.taksitler).toEqual(F.G1.kapanis.taksitler);
  });
  it("AC-37 / R16/2: dokunulmadan kapatılan dönemde donan vade öneridir ve hatırlatıcıda görünür", () => {
    const d = G("2026-07", "2026-09");
    const kap = kapanisGoruntusu(d, hesap(d), "2026-10-05");
    expect(kap.taksitler.map(t => t.vade)).toEqual(["2026-11-17"]);
    const r = vergiTaksitHatirlatmalari([{ ...d, kapanis: kap }], { esikGun: 7 }, "2026-11-12");
    expect(r.yaklasan.map(x => x.vade)).toEqual(["2026-11-17"]);
  });
  it("AC-37 (triyaj bulgu 1): ödenecek vergi sıfırsa sayı ve vade önerilmez; kapatılan zararlı dönem hatırlatıcıya girmez", () => {
    const g = taksitDagit(0, {}, { tur: GECICI, rejim: S, bitisAy: "2026-03" });
    expect(g.taksitler.map(t => t.vade)).toEqual([""]);
    expect(g.vadeNotu).toBeUndefined();
    const y = taksitDagit(0, {}, { tur: YILLIK, rejim: S, bitisAy: "2026-12" });
    expect(y.taksitler).toHaveLength(1);
    expect(y.taksitler[0].vade).toBe("");
    const d = G("2026-01", "2026-03", { girdiler: { matrahElle: "0" } });
    const h = hesap(d);
    expect(h.odenecekK).toBe(0);
    const kap = kapanisGoruntusu(d, h, "2026-04-05");
    expect(kap.taksitler.map(t => t.vade)).toEqual([""]);
    expect(vergiTaksitHatirlatmalari([{ ...d, kapanis: kap }], { esikGun: 7 }, "2026-05-20").sayi).toBe(0);
  });
  it("AC-37 (triyaj bulgu 1): hatırlatıcı vadesi girilmiş sıfır tutarlı donmuş taksiti de atlar", () => {
    const d = { ...G("2026-01", "2026-03"), kapanis: { kapanisGunu: "2026-04-05", odenecekK: 0, taksitler: [{ id: "t1", sira: 1, vade: "2026-05-17", tutarK: 0 }] } };
    expect(vergiTaksitHatirlatmalari([d], { esikGun: 7 }, "2026-05-20")).toMatchObject({ sayi: 0, gecmis: [], yaklasan: [] });
  });
  it("AC-46: seçenek nesnesi verilmezse öneri yok; donemHesabi seçenekle çağırır", () => {
    expect(taksitDagit(1000)).toEqual({ hata: null, taksitler: [{ id: "t1", sira: 1, vade: "", tutarK: 1000, vadeHata: null }], elle: false });
    const m = yorumsuz(oku("src/lib/karVergi.js"));
    expect(m).toMatch(/taksitDagit\(sonuc\.odenecekK, girdiler\.taksit, \{ tur: d\?\.tur, rejim: kimlik\.rejim, bitisAy: d\?\.bitisAy \}\)/);
  });
});

describe("Spec 0181 taramalar", () => {
  const ekran = ["src/components/karvergi/KarVergi.jsx", "src/components/karvergi/VergiBlogu.jsx"].map(f => yorumsuz(oku(f))).join("\n");
  it("AC-30 / C2: ekranlarda tarih aritmetiği ve öneri hesabı yok", () => {
    expect(ekran).not.toMatch(/ayEkleGun|donemSonuGunu|taksitOnerisi|getMonth|setMonth|getFullYear|-17`|padStart/); // KarVergi.jsx'in `new Date().toISOString()` damgası tarih aritmetiği değildir
    expect(yorumsuz(oku("src/components/karvergi/VergiBlogu.jsx"))).not.toMatch(/\.slice\(\s*0\s*,\s*7\s*\)|\.slice\(\s*5/);
  });
  it("AC-45: VergiBlogu dönem türü karşılaştırması yazmaz; not motorun alanından", () => {
    const v = yorumsuz(oku("src/components/karvergi/VergiBlogu.jsx"));
    expect(v).not.toMatch(/DONEM_TURU|"gecici"|"yillik"/);
    expect(v).toMatch(/h\.taksit\?\.vadeNotu/);
  });
  it("AC-31 / C6: yeni alan, izin ve sunucu kuralı yok (yeni adlar yalnız motor ve ekranda)", () => {
    const disari = ["electron/db.cjs", "electron/serverAuth.cjs", "electron/server.cjs", "src/components/settings/serverPermissionDefs.js", "src/lib/permissions.js", "src/lib/merge.js"].map(oku).join("\n");
    expect(disari).not.toMatch(/taksitOnerisi|vadeOnerildi|vadeNotu|oneriSayi|VADE_ONERI/);
    expect(yorumsuz(oku("src/lib/karVergi.js"))).not.toMatch(/vadeler\s*:\s*\[\.\.\.|girdiYaz|setVergiDonemleri/);
  });
  // Plan turu Karar 32: spec altı altın saymıştı; uygulamada 0170 ve 0171'in altınları da dönem hesabını ve Kâr ve Vergi çıktısını
  // taşıdığı için kırıldı. Sekizi de yenilenmedi, ayıklandı.
  it("AC-48: sekiz eski kıyas altını yenilenmedi (içerik özeti sabit) ve ayıklamayı çağırıyor", () => {
    const ozet = (f) => createHash("sha256").update(fs.readFileSync(`tests/fixtures/${f}.json`)).digest("hex").slice(0, 16);
    expect(["0175-once", "0175-gecici-once", "0177-once", "0177-gecici-once", "0178-once", "0178-odemeli-once", "0170-once", "0171-once"].map(ozet)).toEqual([
      "6fef2b3c9129d673", "ec85e699866a2432", "eb5fe21b97ba5001", "ae838d565c853cfb", "07ec80203e92b823", "e42851b2fada2abc", "9280720f8ffceee4", "6f47ee5b9d343e7b"]);
    for (const f of ["tests/gecici-vergi-0175-kiyas.test.js", "tests/ui/vergi-ayarlari-0177-kiyas.test.jsx", "tests/vergi-odemesi-0178-kiyas.test.js", "tests/diger-gelir-0170-kiyas.test.js", "tests/iade-0171-kiyas.test.js"]) expect(oku(f), f).toMatch(/ayikla0181\(/);
  });
  it("AC-49 / C9: ad listesi tek satırda; çeyrek aritmetiği dönem numarasından (0084 deseni yok)", () => {
    const m = oku("src/lib/karVergi.js");
    expect(m).toMatch(/export const GECICI_DONEM_ADLARI = Object\.freeze\(\[[^\n]*\]\);\n/);
    expect(m.replace(/export const GECICI_DONEM_ADLARI = [^\n]*/, "")).not.toMatch(/Math\.floor\(\(m - 1\) \/ 3\)/);
    expect(m).toMatch(/\(n - 1\) \* 3 \+ 1/);
  });
});
