// Spec 0182: faturasız gider kalemi, motor ve taramalar. Kalemin bayrağı (tür davranışı değil), tek kapı, tek okuma yolu, KDV'nin
// tek hesap yeri, tek yazma yolu, tekrarlayan üretim, ekstre köprüsü, ödeme almış kalem. Ekran kriterleri
// `tests/ui/faturasiz-gider-0182.test.jsx`'te, kıyas `faturasiz-gider-0182-kiyas.test.js`'te.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  giderKalemDogrula, turHaritasi, DAVRANIS, kalemKdv, odenecekTutar, kisitHesabi, kalemVergiKirilimi, kisitliRozetMetni, hesaplaGiderRaporu,
  tekrarlayanUret, tevkifatDogrula, faturasizSecilebilirMi, faturasizMi, faturasizDogrula, odemeleriUygula, tutarGirilmediMi, kalemTevkifat,
  FATURASIZ_TEVKIFAT_HATASI, TEVKIFAT_KDV_SIFIR_HATASI, kalemGiderTutari,
} from "../src/lib/gider";
import { tedarikciEkstresi } from "../src/lib/kasa";
import { yontemKirilimi } from "../src/lib/odemeYontemi";

const turler = [{ id: 1, ad: "Hammadde", davranis: "normal" }, { id: 2, ad: "Kira", davranis: "kira" }, { id: 3, ad: "Personel", davranis: "personel" }, { id: 5, ad: "SGK", davranis: "sgk" }];
const turMap = turHaritasi(turler);
const TED = [{ id: 11, ad: "Pazar" }];
let n = 18200;
const uid = () => ++n;
const dogrula = (f) => giderKalemDogrula({ turId: 1, tarih: "2026-09-10", tedarikciId: 11, ...f }, { turMap, tedarikciler: TED, uid });
const kayit = (f) => { const r = dogrula(f); if (r.hatalar.length) throw new Error(JSON.stringify(r.hatalar)); return r.kayit; };
const N = DAVRANIS.NORMAL;
const oku = (f) => fs.readFileSync(f, "utf8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
// C2/2: satış tarafının kâr zarar metin anahtarı (KZ_METIN.faturasiz) gerekçeli istisnadır; kimlik taramasından önce düşülür.
const satisAnahtarsiz = (s) => yorumsuz(s).replace(/KZ_METIN\.faturasiz\b/g, "");
const tumDosyalar = (kok) => fs.readdirSync(kok, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? tumDosyalar(path.join(kok, d.name)) : /\.(js|jsx|cjs|mjs)$/.test(d.name) ? [path.join(kok, d.name)] : []));

describe("Spec 0182 A: alan, kapı ve tek yollar", () => {
  it("R2 / R3: kapı yalnız normal davranış; okuma yolu kapı ve bayrak", () => {
    expect([N, DAVRANIS.KIRA, DAVRANIS.PERSONEL, DAVRANIS.SGK].map(faturasizSecilebilirMi)).toEqual([true, false, false, false]);
    expect(faturasizMi({ faturasiz: true }, N)).toBe(true);
    expect(faturasizMi({ faturasiz: true }, DAVRANIS.KIRA)).toBe(false);
    expect(faturasizMi({}, N)).toBe(false);
  });
  it("AC-4: kutu işaretli kalemin doğrulayıcı çıktısında faturasiz doğru, kdvOrani sıfır, kdvYonu null", () => {
    const k = kayit({ tutar: "1.000", kdvOrani: "20", faturasiz: true });
    expect(k).toMatchObject({ faturasiz: true, kdvOrani: 0, kdvYonu: null, tutar: 1000 });
  });
  // Spec 0183 ile: bu kriter doğrulayıcıyı izole ölçer; gerçek kaydetme yolu (eski kaydın arındırılması) 0183 ile ölçülür.
  it("AC-5: kutu işaretsiz kaydedilen kalemde faturasiz anahtarı hiç yok (false da değil); kira kaleminde de yazılmaz", () => {
    expect("faturasiz" in kayit({ tutar: "1.000", kdvOrani: "20", faturasiz: false })).toBe(false);
    expect("faturasiz" in kayit({ tutar: "1.000", kdvOrani: "20" })).toBe(false);
    expect("faturasiz" in kayit({ turId: 2, girisYonu: "brut", tutar: "20.000", stopajOrani: "20", kdvOrani: "20", faturasiz: true })).toBe(false);
  });
  it("AC-6 / AC-7: KDV sıfır, tedarikçiye ödenecek matraha eşit; indirilecek KDV toplamına katkı yok", () => {
    const f = kayit({ id: 1, tutar: "1.000", kdvOrani: "20", faturasiz: true });
    const b = kayit({ id: 2, tutar: "500", kdvOrani: "20" });
    expect(kalemKdv(f, N)).toBe(0);
    expect(odenecekTutar(f, N)).toBe(1000);
    const r = hesaplaGiderRaporu({ giderler: [f, b], turler, tedarikciler: TED, yururlukAy: "2026-01" }, { baslangic: "2026-09-01", bitis: "2026-09-30" }, { bugun: "2026-10-01" });
    expect(r.indirilecekKdv).toBe(100);
  });
  it("AC-9: oranı %20 kalmış bayraklı kayıt da KDV'yi sıfır okur (motor emniyeti)", () => {
    const k = { id: 9, tarih: "2026-09-10", turId: 1, tutar: 1000, kdvOrani: 20, faturasiz: true };
    expect(kalemKdv(k, N)).toBe(0);
    expect(odenecekTutar(k, N)).toBe(1000);
    expect(kisitHesabi(k, N).indirilebilirK).toBe(0);
  });
  it("AC-10 / AC-36: faturasız kipte dâhil girişi yok; girilen rakam aynen matrah (dâhil seçili kalsa da ayrılmaz)", () => {
    const k = kayit({ tutar: "1.200", kdvOrani: "20", kdvYonu: "dahil", faturasiz: true });
    expect(k.kdvYonu).toBeNull();
    expect(k.tutar).toBe(1200);
    expect(odenecekTutar(k, N)).toBe(1200);
  });
  it("AC-12 / AC-31 (motor): faturasız artı tevkifatlı kayıt reddedilir, hata tevkifatli alanında, tevkifat alanları kayıtta yok", () => {
    const r = dogrula({ tutar: "1.000", kdvOrani: "20", faturasiz: true, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 });
    expect(r.hatalar).toEqual([{ alan: "tevkifatli", mesaj: FATURASIZ_TEVKIFAT_HATASI }]);
    expect(r.hatalar.some(h => h.mesaj === TEVKIFAT_KDV_SIFIR_HATASI)).toBe(false);
    expect(r.kayit).toBeNull(); // ret: kayıt üretilmez (sessiz temizlik yok, R5/2)
    // Doğrulayıcının tevkifat çözümü alan döndürmez: kayıt kurulsaydı üç alan silinirdi.
    expect(tevkifatDogrula({ tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10, kdvOrani: "20" }, N, { faturasiz: true }).alanlar).toBeNull();
    // Faturalı kalemde tevkifatın bugünkü yolu aynen.
    expect(tevkifatDogrula({ tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10, kdvOrani: "20" }, N).alanlar).toEqual({ tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 });
  });
  it("AC-32 (motor): KDV oranında geçersiz değer dururken faturasız kayıt geçer ve oran sıfır yazılır", () => {
    const r = dogrula({ tutar: "1.000", kdvOrani: "abc", faturasiz: true });
    expect(r.hatalar).toEqual([]);
    expect(r.kayit.kdvOrani).toBe(0);
    expect(dogrula({ tutar: "1.000", kdvOrani: "abc" }).hatalar.map(h => h.alan)).toEqual(["kdvOrani"]);
  });
  it("AC-13: faturasız kalem kısıtlı olabilir; indirilemeyen KDV sıfır, KKEG matrahı bugünkü kuralla", () => {
    const k = kayit({ tutar: "1.000", kdvOrani: "20", faturasiz: true, kisitliGider: true, indirilebilirOran: "70" });
    expect(k).toMatchObject({ faturasiz: true, kisitliGider: true, indirilebilirOran: 70 });
    const h = kisitHesabi(k, N);
    expect(h).toMatchObject({ kdvK: 0, indirilebilirK: 0, indirilemeyenK: 0, kkegMatrahK: 30000, giderK: 100000 });
    expect(kalemGiderTutari(k, N)).toBe(1000);
  });
  it("AC-14: döviz faturasız kalem; lira karşılığı döviz × kur, KDV sıfır", () => {
    const k = kayit({ tutar: "100", paraBirimi: "USD", kur: "40", kdvOrani: "20", faturasiz: true });
    expect(k).toMatchObject({ faturasiz: true, dovizTutar: 100, kur: 40, paraBirimi: "USD", tutar: 4000, kdvOrani: 0 });
    expect(kalemKdv(k, N)).toBe(0);
  });
  it("AC-38 (motor) / R16/2: faturasız ve kısıtlı kalemin rozeti yalnız oranı yazar", () => {
    const f = kayit({ tutar: "1.000", kdvOrani: "20", faturasiz: true, kisitliGider: true, indirilebilirOran: "70" });
    const b = kayit({ tutar: "1.000", kdvOrani: "20", kisitliGider: true, indirilebilirOran: "70" });
    expect(kisitliRozetMetni(f, N)).toBe("%70 indirilebilir");
    expect(kisitliRozetMetni(b, N)).toBe("%70 indirilebilir · indirilemeyen KDV 60,00");
  });
  it("AC-40: kalemVergiKirilimi'nin kdvOrani faturasız kalemde sıfır (oranı kalmış kayıtta da)", () => {
    expect(kalemVergiKirilimi({ tutar: 1000, kdvOrani: 20, faturasiz: true }, N)).toMatchObject({ kdvK: 0, kdvOrani: 0, odenecekK: 100000 });
    expect(kalemVergiKirilimi({ tutar: 1000, kdvOrani: 20 }, N).kdvOrani).toBe(20);
  });
  it("R5 / R18/3: ortak çözüm faturasizDogrula kapalıda null, açıkta üç alan", () => {
    expect(faturasizDogrula({ faturasiz: true }, N).alanlar).toEqual({ faturasiz: true, kdvOrani: 0, kdvYonu: null });
    expect(faturasizDogrula({ faturasiz: false }, N).alanlar).toBeNull();
    expect(faturasizDogrula({ faturasiz: true }, DAVRANIS.SGK).alanlar).toBeNull();
  });
  it("AC-37: ödeme almış kalemde bayrak işaretlenebilir; kayıtlı ödeme yeni tutarı aşınca kalem fazla ödenmiş görünür", () => {
    const eski = kayit({ id: 70, tutar: "1.000", kdvOrani: "20" });
    const hareketler = [{ id: 701, tur: "odeme", tarih: "2026-09-11", tutar: 1200, yontem: "Nakit", hesapId: null, giderId: 70, taksitId: null }];
    const r = giderKalemDogrula({ ...eski, faturasiz: true, kdvOrani: "20", tutar: "1.000" }, { turMap, tedarikciler: TED, uid });
    expect(r.hatalar).toEqual([]);
    const [z] = odemeleriUygula([r.kayit], hareketler, turMap);
    expect(z.odendi).toBe(true);
    expect(odenecekTutar(r.kayit, N)).toBe(1000);
    // Fazla ödeme: kayıtlı ödeme (1.200) yeni ödenecek tutarı (1.000) aşar; motor kapanan tutarı ödenecekle sınırlar.
    expect(hareketler.reduce((a, h) => a + h.tutar, 0)).toBeGreaterThan(odenecekTutar(r.kayit, N));
    expect(z._odenen.ana).toBe(100000);
    expect(yontemKirilimi(r.kayit, hareketler, turMap).karar).toBe("tek");
  });
});

describe("Spec 0182 B: tekrarlayan üretim", () => {
  const tanim = (o) => ({ id: 61, turId: 1, ad: "Pazar", tutar: 800, kdvOrani: null, kdvYonu: null, tedarikciId: 11, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [], faturasiz: true, ...o });
  const uret = (t) => tekrarlayanUret([t], [], "2026-09", { turMap, giderAyarlari: {}, kdvRates: [{ from: "2000-01-01", rate: 20 }], uid }).yeniKalemler[0];
  it("AC-21: faturasız tanımın kalemi bayrağı taşır, oran sıfır, yön null; üretim ayının oranı yazılmaz; tevkifat taşınmaz", () => {
    const k = uret(tanim({ tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 }));
    expect(k).toMatchObject({ faturasiz: true, kdvOrani: 0, kdvYonu: null, tutar: 800 });
    expect("tevkifatli" in k).toBe(false);
    expect(kalemTevkifat(k, N)).toBe(0);
    const f = uret(tanim({ faturasiz: undefined }));
    expect(f.kdvOrani).toBe(20);
    expect("faturasiz" in f).toBe(false);
  });
  it("AC-22: faturasız tanım tutarsız kalem üretir ve 'Tutar girilmedi' ölçütüne girer (0071 kuralı)", () => {
    const k = uret(tanim({ tutar: 0 }));
    expect(k).toMatchObject({ tutar: 0, faturasiz: true });
    expect(tutarGirilmediMi(k, N)).toBe(true);
  });
});

describe("Spec 0182 C: tüketiciler", () => {
  it("AC-23 (motor): tedarikçi ekstresinde faturasız kalemin köprüsü KDV ve tevkifat taşımaz, kapanış matraha eşit", () => {
    const k = kayit({ id: 81, tutar: "1.000", kdvOrani: "20", faturasiz: true });
    const e = tedarikciEkstresi(11, { giderler: [k], hareketler: [], turler, yururlukAy: "2026-01", bugun: "2026-10-01" });
    const borc = e.satirlar.find(s => s.tur === "borc");
    expect(borc.vergi).toMatchObject({ matrahK: 100000, kdvK: 0, tevkifatK: 0, odenecekK: 100000 });
    expect(borc.tutarK).toBe(100000);
  });
});

describe("Spec 0182 taramalar", () => {
  it("AC-26 / C1: Kâr ve Vergi bayrağı okumaz", () => {
    for (const f of ["src/lib/karVergi.js", "src/lib/karVergiRaporu.js"]) expect(satisAnahtarsiz(oku(f)), f).not.toMatch(/\.faturasiz\b|faturasizMi\(/);
  });
  it("AC-27 / C6: yeni izin, veri bölümü, sunucu kuralı ve kilit alanı yok", () => {
    for (const f of ["electron/serverAuth.cjs", "electron/server.cjs", "src/lib/permissions.js", "src/components/settings/serverPermissionDefs.js", "src/lib/kilitAlanlari.js", "src/lib/merge.js", "src/lib/bolumAdlari.js"])
      expect(oku(f), f).not.toMatch(/faturasiz/i);
  });
  it("AC-28 / C3: src/components altında .faturasiz okuması yalnız iki formun kendi form durumunda; KDV sıfırlama kuralı ekranda yok", () => {
    const IZINLI = new Set(["src/components/GiderForm.jsx", "src/components/settings/SettingsGiderTanimlari.jsx"]);
    const okuyan = tumDosyalar("src/components").filter(f => /\.faturasiz\b/.test(satisAnahtarsiz(oku(f)))).map(f => f.split(path.sep).join("/"));
    expect(okuyan.sort()).toEqual([...IZINLI].sort());
    // İki formda okuma yalnız `form.faturasiz` (form durumu) ve kaydın forma açılışında (`k.faturasiz` / `t.faturasiz`).
    for (const f of IZINLI) for (const m of yorumsuz(oku(f)).matchAll(/(\w+)\.faturasiz\b/g)) expect(["form", "k", "t"], `${f}: ${m[0]}`).toContain(m[1]);
    // Dönem Raporu ve tanım listesi bayrağı tek okuma yolundan alır.
    expect(oku("src/components/gider/DonemRaporu.jsx")).toMatch(/faturasizMi\(k, d\)/);
  });
  // C2/2: satış tarafının dört adı; liste eskiyince tarama kırılır (her istisna gerçekten var olmalı).
  const SATIS_ISTISNALARI = {
    "src/lib/karVergi.js": ["FATURASIZ_TIPLER", "faturasizK", "faturasizDoviz", "faturasiz:"],
    "src/lib/karVergiRaporu.js": ["KZ_METIN.faturasiz", "faturasizK"],
    "src/components/karvergi/KarZararTablosu.jsx": ["kz-faturasiz", "KZ_METIN.faturasiz"],
  };
  it("AC-29 / C2/2: gider bayrağı ile satış tipi kümesi birbirini okumaz; satış tarafının adları tam yollu istisna listesinde", () => {
    for (const [f, adlar] of Object.entries(SATIS_ISTISNALARI)) for (const a of adlar) expect(oku(f), `${f}: ${a}`).toContain(a);
    // Gider tarafı satış kümesini okumaz.
    for (const f of ["src/lib/gider.js", "src/components/GiderForm.jsx", "src/components/settings/SettingsGiderTanimlari.jsx", "src/components/gider/DonemRaporu.jsx", "src/components/gider/GiderAlanlari.jsx"])
      expect(yorumsuz(oku(f)), f).not.toMatch(/FATURASIZ_TIPLER|faturasizK\b|faturasizDoviz/);
    // Kalem ya da tanım okuması (kimlik bazlı) satış dosyalarında yok.
    const satis = tumDosyalar("src").filter(f => !/gider\.js$|GiderForm\.jsx$|SettingsGiderTanimlari\.jsx$|DonemRaporu\.jsx$|GiderAlanlari\.jsx$/.test(f));
    const okuyan = satis.filter(f => /faturasizMi\(|faturasizSecilebilirMi\(|faturasizDogrula\(/.test(yorumsuz(oku(f))));
    expect(okuyan).toEqual([]);
  });
});
