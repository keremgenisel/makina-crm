// Spec 0166: tarihli firma kimliğinin okuma yolu (saf), doğrulama, vergi rejimi, dönem çevrimi, hesaplara etkisizlik ve kaynak taramaları.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  firmaKimligi, donemSonuGunu, vergiRejimi, kimlikListesi, kimlikListesiYeniUstte, kimlikSatiriDogrula, kimlikListesiYaz, mevcutUnvanEklenebilirMi,
  yururlugeGirmediMi, kimlikSilmeOnayMetni, SIRKET_TURU, SIRKET_TURLERI, SIRKET_TURU_ADLARI, VERGI_REJIMI, UNVAN_MAX, KIMLIK_TARIH_HATASI,
  KIMLIK_UNVAN_BOS_HATASI, KIMLIK_UNVAN_UZUN_HATASI, KIMLIK_TUR_HATASI, kimlikAyniTarihHatasi, KIMLIK_UNVANSIZ_IBARESI,
} from "../src/lib/firmaKimligi";
import { isAltuntasServisi, fabrikaSatisiMi, kalipBorcTarafi } from "../src/lib/utils";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { giderKasaRaporu } from "../src/lib/giderRaporu";
import { faaliyetVeri, faaliyetSecenek, girdi } from "./fixtures/0059-veri";
import { FIRMA_TAM, FIRMA_AD, SAHIS, LTD, kimlikli } from "./fixtures/0166-veri";

const KOK = path.resolve(__dirname, "..");
const oku = (d) => readFileSync(path.join(KOK, d), "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const dosyalar = (kok) => readdirSync(path.join(KOK, kok)).flatMap(ad => {
  const t = path.join(kok, ad);
  if (statSync(path.join(KOK, t)).isDirectory()) return ad === "map" ? [] : dosyalar(t);
  return /\.(js|jsx|cjs|mjs)$/.test(ad) ? [t] : [];
});
const SRC = dosyalar("src");

const F2 = kimlikli(FIRMA_TAM, [SAHIS, LTD]);
const F_LTD = kimlikli(FIRMA_TAM, [LTD]);

describe("Spec 0166 A: okuma yolu (üç dal, C3, R5/2)", () => {
  it("AC-1 / AC-7: kimlik geçmişi { from, unvan, tur } satırlarıdır; tür üç değerden biri", () => {
    expect(SIRKET_TURLERI).toEqual([SIRKET_TURU.SAHIS, SIRKET_TURU.LTD, SIRKET_TURU.AS]);
    for (const tur of SIRKET_TURLERI) {
      const v = kimlikSatiriDogrula({ from: "2027-01-01", unvan: "X", tur }, FIRMA_TAM);
      expect(v.hata).toBeNull();
      expect(v.satir).toEqual({ from: "2027-01-01", unvan: "X", tur });
    }
  });
  it("AC-2 / AC-29 (dal 1): başlangıcı tarihe eşit ya da küçük en geç satır", () => {
    expect(firmaKimligi(F2, "2026-05-04").unvan).toBe(SAHIS.unvan);
    expect(firmaKimligi(F2, "2027-01-01").unvan).toBe(LTD.unvan);
    expect(firmaKimligi(F2, "2027-06-01").tur).toBe(SIRKET_TURU.LTD);
    expect(firmaKimligi(F2, "2026-12-31").tur).toBe(SIRKET_TURU.SAHIS);
  });
  it("AC-3: liste boşken her tarih için firma kaydının unvanı", () => {
    for (const t of ["2020-01-01", "2027-06-01", ""]) {
      const k = firmaKimligi(FIRMA_TAM, t, "", "2026-12-03");
      expect(k.evrakUnvani).toBe(FIRMA_TAM.evrakFirmaAdi);
      expect(k.tur).toBeNull();
    }
    expect(firmaKimligi({ ...FIRMA_TAM, kimlikGecmisi: [] }, "2027-06-01").evrakUnvani).toBe(FIRMA_TAM.evrakFirmaAdi);
  });
  it("AC-4 / AC-29 (dal 2): ilk satırdan önceki tarih firma kaydını verir (emsal ilk dönemi verirdi)", () => {
    const k = firmaKimligi(F_LTD, "2026-05-04");
    expect(k.evrakUnvani).toBe(FIRMA_TAM.evrakFirmaAdi);
    expect(k.satir).toBeNull();
  });
  it("AC-5 / AC-17 / AC-29 (dal 3): tarihsiz ve takvimde geçersiz tarih bugünün kimliğini verir", () => {
    for (const t of ["", undefined, null, "2026-02-30", "abc", "2027-13-01"]) {
      expect(firmaKimligi(F_LTD, t, "", "2027-03-01").unvan, String(t)).toBe(LTD.unvan);
      expect(firmaKimligi(F_LTD, t, "", "2026-11-01").unvan, String(t)).toBe(FIRMA_TAM.evrakFirmaAdi);
    }
  });
  it("AC-29: üç dal tek fonksiyonda; ikinci bir seçim kuralı yok (tarama)", () => {
    const m = yorumsuz(oku("src/lib/firmaKimligi.js"));
    expect(m.match(/\.from <= /g)).toHaveLength(1);
    // Spec 0167 ile: vergi oran tablosunun seçimi (karVergi.oranTablosuSec) aynı ifadeyle ama başka bir listede çalışır (0167 C3).
    for (const d of SRC.filter(x => x !== "src/lib/firmaKimligi.js" && x !== "src/lib/karVergi.js")) expect(yorumsuz(oku(d)), d).not.toMatch(/\.from\s*<=\s*(gun|tarih|d)\b/);
  });
  it("AC-6 / AC-50: kayıttaki sıra ne olursa olsun doğru satır; ekran listesi en yeni üstte", () => {
    const ters = kimlikli(FIRMA_TAM, [LTD, SAHIS]);
    expect(firmaKimligi(ters, "2026-05-04").unvan).toBe(SAHIS.unvan);
    expect(firmaKimligi(ters, "2027-05-04").unvan).toBe(LTD.unvan);
    expect(kimlikListesi(ters).map(s => s.from)).toEqual([SAHIS.from, LTD.from]);
    expect(kimlikListesiYeniUstte(ters).map(s => s.from)).toEqual([LTD.from, SAHIS.from]);
  });
  it("AC-9 (okuma yolu): 01.01.2027 Ltd satırı varken 2026 tarihi 2026 unvanını verir", () => {
    expect(firmaKimligi(F_LTD, "2026-12-31").evrakUnvani).toBe(FIRMA_TAM.evrakFirmaAdi);
    expect(firmaKimligi(F_LTD, "2027-01-01").evrakUnvani).toBe(LTD.unvan);
  });
  it("AC-22 / R9: geleceğe tarihli satır o tarih gelene kadar yürürlükte değil", () => {
    expect(firmaKimligi(F_LTD, "", "", "2026-12-03").evrakUnvani).toBe(FIRMA_TAM.evrakFirmaAdi);
    expect(firmaKimligi(F_LTD, "", "", "2027-01-01").evrakUnvani).toBe(LTD.unvan);
    expect(yururlugeGirmediMi(LTD, "2026-12-03")).toBe(true);
    expect(yururlugeGirmediMi(LTD, "2027-01-01")).toBe(false);
  });
  it("AC-23: satır silinince sonraki tarihler önceki satıra ya da firma kaydına döner", () => {
    const silinmis = { ...F2, kimlikGecmisi: kimlikListesiYaz(F2, { haricFrom: LTD.from }) };
    expect(firmaKimligi(silinmis, "2027-06-01").unvan).toBe(SAHIS.unvan);
    const bos = { ...F_LTD, kimlikGecmisi: kimlikListesiYaz(F_LTD, { haricFrom: LTD.from }) };
    expect(bos.kimlikGecmisi).toBeUndefined();
    expect(firmaKimligi(bos, "2027-06-01").evrakUnvani).toBe(FIRMA_TAM.evrakFirmaAdi);
  });
  it("AC-38: dört farklı yedek korunur (boş, ASCII, büyük harfli, varsayılan)", () => {
    for (const y of ["", "Altuntas Makina", "ALTUNTAŞ MAKİNA SANAYİ", "Altuntaş Makina"]) {
      expect(firmaKimligi(null, "2026-05-04", y).evrakUnvani).toBe(y);
      expect(firmaKimligi({}, "", y).faturaUnvani).toBe(y);
    }
    expect(firmaKimligi(FIRMA_AD, "2026-05-04", "X").evrakUnvani).toBe("Altuntaş Makina");
  });
  it("AC-39 / R10 / R10/2: fatura önceliği korunur; satır yürürlükteyken fatura unvanı doluysa o, boşsa satırın unvanı", () => {
    expect(firmaKimligi(FIRMA_TAM, "2026-05-04").faturaUnvani).toBe(FIRMA_TAM.faturaFirmaAdi);
    expect(firmaKimligi(FIRMA_AD, "2026-05-04").faturaUnvani).toBe("Altuntaş Makina");
    expect(firmaKimligi(F_LTD, "2027-05-04").faturaUnvani).toBe(FIRMA_TAM.faturaFirmaAdi);
    expect(firmaKimligi(kimlikli(FIRMA_AD, [LTD]), "2027-05-04").faturaUnvani).toBe(LTD.unvan);
    expect(firmaKimligi(F_LTD, "2027-05-04").evrakUnvani).toBe(LTD.unvan);
  });
});

describe("Spec 0166 B: doğrulama (R1/2, R1/3, R2, R7)", () => {
  it("AC-20: aynı başlangıçta ikinci satır reddedilir; düzenlenen satır kendisiyle çakışmaz", () => {
    expect(kimlikSatiriDogrula({ from: LTD.from, unvan: "Y", tur: "as" }, F2).hata.from).toBe(kimlikAyniTarihHatasi(LTD.from));
    expect(kimlikSatiriDogrula({ from: LTD.from, unvan: "Y", tur: "as" }, F2, LTD.from).hata).toBeNull();
  });
  it("AC-21 / AC-52: takvimde olmayan tarih ortak gecerliGunMu ile reddedilir; ikinci doğrulayıcı yok (tarama)", () => {
    for (const t of ["2026-02-30", "", "01.01.2027", "2027-1-1"]) expect(kimlikSatiriDogrula({ from: t, unvan: "Y", tur: "ltd" }, F2).hata.from, t).toBe(KIMLIK_TARIH_HATASI);
    const m = oku("src/lib/firmaKimligi.js");
    expect(m).toMatch(/import \{ gecerliGunMu, gunMetni \} from "\.\/gecerlilik"/);
    for (const d of ["src/lib/firmaKimligi.js", "src/components/settings/SettingsCompany.jsx"]) {
      expect(yorumsuz(oku(d)), d).not.toMatch(/\\d\{4\}-\\d\{2\}-\\d\{2\}/);
      expect(yorumsuz(oku(d)), d).not.toMatch(/getUTCDate\(\) === /);
    }
  });
  it("AC-46: şirket türü seçilmemiş satır reddedilir, varsayılan tür atanmaz", () => {
    for (const tur of [null, undefined, "", "kooperatif"]) {
      const v = kimlikSatiriDogrula({ from: "2027-01-01", unvan: "X", tur }, FIRMA_TAM);
      expect(v.hata.tur).toBe(KIMLIK_TUR_HATASI);
      expect(v.satir).toBeNull();
    }
  });
  it("AC-47: unvan kırpılır; boş ve 120 karakteri aşan reddedilir, nedeni yazılır", () => {
    expect(kimlikSatiriDogrula({ from: "2027-01-01", unvan: "  Ltd  ", tur: "ltd" }, FIRMA_TAM).satir.unvan).toBe("Ltd");
    expect(kimlikSatiriDogrula({ from: "2027-01-01", unvan: "   ", tur: "ltd" }, FIRMA_TAM).hata.unvan).toBe(KIMLIK_UNVAN_BOS_HATASI);
    expect(kimlikSatiriDogrula({ from: "2027-01-01", unvan: "a".repeat(UNVAN_MAX), tur: "ltd" }, FIRMA_TAM).hata).toBeNull();
    expect(kimlikSatiriDogrula({ from: "2027-01-01", unvan: ` ${"a".repeat(UNVAN_MAX + 1)} `, tur: "ltd" }, FIRMA_TAM).hata.unvan).toBe(KIMLIK_UNVAN_UZUN_HATASI);
    expect(UNVAN_MAX).toBe(120);
  });
  it("AC-48 (metin): silme onayı etkilenen tarihi ve yeni unvanı yazar", () => {
    const m = kimlikSilmeOnayMetni(F2, LTD);
    expect(m).toContain("01.01.2027");
    expect(m).toContain(SAHIS.unvan);
    expect(kimlikSilmeOnayMetni(F_LTD, LTD)).toContain(FIRMA_TAM.evrakFirmaAdi);
  });
  it("AC-48 (triyaj bulgu 4): ara ibare yalnız sonraki satır varken; firma kaydında ad yoksa boş unvan yazılmaz", () => {
    expect(kimlikSilmeOnayMetni(F2, LTD)).not.toContain("bir sonraki satırın");
    expect(kimlikSilmeOnayMetni(F2, SAHIS)).toContain("(bir sonraki satırın başlangıcına kadar)");
    const adsiz = kimlikli({ name: "", evrakFirmaAdi: "" }, [LTD]);
    const m = kimlikSilmeOnayMetni(adsiz, LTD);
    expect(m).not.toContain('""');
    expect(m).toContain(KIMLIK_UNVANSIZ_IBARESI);
  });
  it("AC-30 (kural, Karar 35): mevcut unvan düğmesi listede firma kaydının unvanını taşıyan satır yokken", () => {
    expect(mevcutUnvanEklenebilirMi(FIRMA_TAM)).toBe(true);
    expect(mevcutUnvanEklenebilirMi(F_LTD)).toBe(true);
    expect(mevcutUnvanEklenebilirMi(F2)).toBe(false);
    expect(mevcutUnvanEklenebilirMi({})).toBe(false);
  });
});

describe("Spec 0166 C: vergi rejimi ve dönem çevrimi (R15, R19, C10)", () => {
  it("AC-45: üç tür iki rejime eşlenir; tanınmayan tür null", () => {
    expect(vergiRejimi(SIRKET_TURU.SAHIS)).toBe(VERGI_REJIMI.SAHIS);
    expect(vergiRejimi(SIRKET_TURU.LTD)).toBe(VERGI_REJIMI.KURUM);
    expect(vergiRejimi(SIRKET_TURU.AS)).toBe(VERGI_REJIMI.KURUM);
    expect(vergiRejimi(undefined)).toBeNull();
    expect(vergiRejimi("")).toBeNull();
    expect(Object.values(SIRKET_TURU_ADLARI)).toEqual(["Şahıs işletmesi", "Limited Şirket", "Anonim Şirket"]);
  });
  it("AC-34 (çevrim): dönemin son günü; düz \"2027-01\" karşılaştırması bir ay kayardı", () => {
    expect(donemSonuGunu("2027-01")).toBe("2027-01-31");
    expect(donemSonuGunu("2028-02")).toBe("2028-02-29");
    expect(donemSonuGunu("2026-02")).toBe("2026-02-28");
    expect(donemSonuGunu("2027")).toBe("2027-12-31");
    expect(donemSonuGunu("2027-05-04")).toBe("2027-05-04");
    for (const x of ["", null, "2027-13", "abc"]) expect(donemSonuGunu(x)).toBe("");
    expect("2027-01-01" <= "2027-01").toBe(false); // R15'in tuzağı
    expect(firmaKimligi(F_LTD, donemSonuGunu("2027-01")).unvan).toBe(LTD.unvan);
    expect(firmaKimligi(F_LTD, donemSonuGunu("2026-12")).evrakUnvani).toBe(FIRMA_TAM.evrakFirmaAdi);
  });
});

describe("Spec 0166 D: hesaplara etkisizlik (R11, C9)", () => {
  it("AC-28: tür girilmiş ve girilmemiş veride aylık rapor ve gider/kasa raporu motorları aynı (firma projeksiyonunun unvanı hariç)", () => {
    const sec2 = { ...faaliyetSecenek, factory: kimlikli(faaliyetSecenek.factory, [{ ...LTD, from: "2020-01-01" }]) };
    expect(JSON.stringify(hesaplaAylikRapor(faaliyetVeri, "2026-06", sec2))).toBe(JSON.stringify(hesaplaAylikRapor(faaliyetVeri, "2026-06", faaliyetSecenek)));
    const a = giderKasaRaporu(girdi(), "2026-09");
    const b = giderKasaRaporu(girdi({ factory: kimlikli(girdi().factory, [{ ...LTD, from: "2020-01-01" }]) }), "2026-09");
    const { firma: fa, ...ra } = a; const { firma: fb, ...rb } = b;
    expect(JSON.stringify(rb)).toBe(JSON.stringify(ra));
    expect(fa.unvan).toBe("Altuntaş Makina");
    expect(fb.unvan).toBe(LTD.unvan);
  });
  it("AC-32: factory.name değişmeden kimlik satırı eklenince atıf kuralları aynı", () => {
    const sv = { islemFirma: "Altuntaş Makina" };
    for (const f of [FIRMA_TAM, F2]) {
      expect(isAltuntasServisi(sv, f.name)).toBe(true);
      expect(fabrikaSatisiMi("Altuntaş Makina", f.name)).toBe(true);
      expect(fabrikaSatisiMi("Ege Bayi", f.name)).toBe(false);
      expect(kalipBorcTarafi({ tur: "Kalıp", customerId: 1, ucret: 100, satisFirma: "Ege Bayi" }, f.name)).toEqual({ tip: "bayi", ad: "Ege Bayi" });
    }
    expect(F2.name).toBe(FIRMA_TAM.name);
  });
});

describe("Spec 0166 E: kaynak taramaları", () => {
  it("AC-25 / C1: \"evrakFirmaAdi || name\" ve fatura zinciri yalnız okuma yolunda; C11'in tek istisnası adıyla", () => {
    const DESEN = [/evrakFirmaAdi\s*\|\|\s*[\w?.]*\bname\b/, /faturaFirmaAdi\s*\|\|\s*[\w?.]*evrakFirmaAdi/];
    for (const d of SRC.filter(x => x !== "src/lib/firmaKimligi.js")) for (const r of DESEN) expect(yorumsuz(oku(d)), `${d} ${r}`).not.toMatch(r);
    const ters = SRC.flatMap(d => yorumsuz(oku(d)).split("\n").filter(l => /\bname\s*\|\|\s*[\w?.]*evrakFirmaAdi/.test(l)).map(l => `${d}: ${l.trim()}`));
    expect(ters).toEqual(["src/lib/printTemplates.js: const fabrikaKaynakAd = factory?.name || factory?.evrakFirmaAdi || L.kaynakDogrudan;"]);
  });
  it("C1: ölçülen okumalar tek okuma yoluna çevrildi (dosya başına çağrı sayısı)", () => {
    const say = (d) => (yorumsuz(oku(d)).match(/\bfirmaKimligi\(/g) || []).length;
    expect({
      printTemplates: say("src/lib/printTemplates.js"), giderRaporu: say("src/lib/giderRaporu.js"), siparis: say("src/lib/siparisRaporu.js"),
      fiyat: say("src/lib/fiyatListesiRaporu.js"), documents: say("src/components/Documents.jsx"), cdm: say("src/components/customers/CustomerDetailModal.jsx"),
      export: say("src/components/settings/SettingsExport.jsx"), uretim: say("src/components/stock/UretimFormu.jsx"),
    }).toEqual({ printTemplates: 6, giderRaporu: 1, siparis: 1, fiyat: 1, documents: 2, cdm: 3, export: 1, uretim: 1 });
  });
  it("C11 / AC-40 (kaynak): makina raporunun \"Satış Yapan\" karşılaştırması fabrikaSatisiMi ile", () => {
    const k = yorumsuz(oku("src/lib/printTemplates.js"));
    expect(k).toMatch(/!fabrikaSatisiMi\(ps\.satisFirma, factory\?\.name\)/);
    expect(k).not.toMatch(/raporFactoryName/);
  });
  it("AC-26 / AC-37: kurucular kimlik seçimi için saat okumaz; dört mevcut okuma gerekçeli istisna", () => {
    const KURUCULAR = ["src/lib/printTemplates.js", "src/lib/raporSunumu.js", "src/lib/giderRaporu.js", "src/lib/siparisRaporu.js", "src/lib/fiyatListesiRaporu.js"];
    const SAAT = /\btoday\(\)|todayTR\(\)|new Date\(\)|yerelBugun\(\)|Date\.now\(\)/;
    const okumalar = KURUCULAR.flatMap(d => yorumsuz(oku(d)).split("\n").filter(l => SAAT.test(l)).map(l => `${d}: ${l.trim()}`));
    expect(okumalar).toEqual([
      "src/lib/printTemplates.js: <div>${esc(L.raporTarihiLabel)} ${todayTR()}</div>",
      "src/lib/printTemplates.js: const detailWarrantyOk = detailView?.warrantyEnd && detailView.warrantyEnd >= today();",
      "src/lib/printTemplates.js: <div>${esc(L.raporTarihiLabel)} ${todayTR()}</div>",
      "src/lib/printTemplates.js: newUnused: `${new Date().getFullYear()} — ${base.modelYiliSuffix}`,",
    ]);
    for (const d of KURUCULAR) for (const c of yorumsuz(oku(d)).match(/firmaKimligi\([^)]*\)/g) || []) expect(c, d).not.toMatch(SAAT);
  });
  it("AC-35 (Karar 34): donemSonuGunu tek tanım; ay taşıyan her kimlik çağrısı ondan geçer", () => {
    const tanim = SRC.filter(d => /(const|function)\s+donemSonuGunu\b/.test(yorumsuz(oku(d))));
    expect(tanim).toEqual(["src/lib/firmaKimligi.js"]);
    for (const d of SRC) for (const c of yorumsuz(oku(d)).match(/firmaKimligi\([^\n]*\)/g) || []) {
      if (/\bay\b|rapor\.ay|donem/.test(c)) expect(c, d).toMatch(/donemSonuGunu\(/);
    }
  });
  it("AC-41: belgeAcilis tarih almaz ve çözülmüş unvanı okur; dört çağıran unvan verir", () => {
    const r = yorumsuz(oku("src/lib/raporSunumu.js"));
    const imza = r.match(/export const belgeAcilis = \(\{([^}]*)\}\)/)[1];
    expect(imza).not.toMatch(/tarih|bugun|gun\b/);
    expect(r).toMatch(/factory\?\.unvan/);
    expect(r).not.toMatch(/evrakFirmaAdi|firmaKimligi/);
    // Triyaj (bulgu 1): sipariş ve fiyat listesi çözülmüş firmayı kaçışlayarak verir.
    for (const d of ["src/lib/siparisRaporu.js", "src/lib/fiyatListesiRaporu.js"]) expect(yorumsuz(oku(d)), d).toMatch(/factory: kacisliFirma\(unvanliFirma\(factory, firmaKimligi\(/);
    expect(yorumsuz(oku("src/lib/printTemplates.js"))).toMatch(/factory: unvanliFirma\(factory, firmaKimligi\(/);
    expect(yorumsuz(oku("src/lib/giderRaporu.js"))).toMatch(/unvan: firmaKimligi\(f, donemSonuGunu\(ay\)/);
  });
  it("AC-44 / R18: prevNames kaynakta hiç geçmez; yükleme saklı adları yeniden yazmaz", () => {
    for (const d of [...SRC, ...dosyalar("electron")]) expect(oku(d), d).not.toMatch(/prevNames/);
    expect(yorumsuz(oku("src/App.jsx"))).not.toMatch(/satisYapan:\s*norm\(/);
  });
  it("AC-27 / C6: yeni eylem izni, veri bölümü ve sunucu kuralı yok", () => {
    for (const d of ["electron/serverAuth.cjs", "electron/server.cjs", "src/lib/merge.js", "src/lib/permissions.js", "src/components/settings/serverPermissionDefs.js", "src/lib/kilitAlanlari.js"]) {
      expect(oku(d), d).not.toMatch(/kimlikGecmisi|firmaKimligi|sirketTuru/i);
    }
  });
  it("AC-53 / R11/2: şirket türü sabitleri yalnız okuma yolu modülünde ve Ayarlar ekranında; tek gerekçeli istisna utils'in benzer kayıt ekleri", () => {
    const DESEN = /"(ltd|sahis|as)"|'(ltd|sahis|as)'|Limited Şirket|Anonim Şirket|Şahıs işletmesi|SIRKET_TURU\b|vergiRejimi\(/;
    // Spec 0167 ile (R19, 0166 Bağımlı spec'ler): Kâr ve Vergi motoru şirket türünün vergi rejimini okuyan tek tüketicidir.
    const IZINLI = new Set(["src/lib/firmaKimligi.js", "src/components/settings/SettingsCompany.jsx", "src/lib/karVergi.js"]);
    const bulunan = SRC.filter(d => !IZINLI.has(d)).flatMap(d => yorumsuz(oku(d)).split("\n").filter(l => DESEN.test(l)).map(() => d));
    // utils.js FIRMA_EKLERI: mükerrer firma araması için ad eklerinin listesi ("ltd", "as"); şirket türü değil.
    expect(bulunan).toEqual(["src/lib/utils.js"]);
    expect(oku("src/lib/utils.js")).toMatch(/const FIRMA_EKLERI = new Set\(\["as", "aş", "ltd"/);
  });
  it("C2 / Karar 33: kimlik geçmişi yalnız okuma yolunda, Ayarlar'da, yükleme yolunda ve Bayiler'in koruyucu satırında anılır", () => {
    const anan = SRC.filter(d => /kimlikGecmisi/.test(yorumsuz(oku(d))));
    expect(anan.sort()).toEqual(["src/App.jsx", "src/components/SimpleDealers.jsx", "src/components/settings/SettingsCompany.jsx", "src/lib/firmaKimligi.js"]);
    expect(yorumsuz(oku("src/App.jsx"))).toMatch(/\.\.\.data\.factory, kimlikGecmisi: data\.factory\.kimlikGecmisi/);
  });
});
