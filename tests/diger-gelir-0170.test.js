// Spec 0170: satışa bağlı olmayan gelirler. Motor (doğrulama, dönem toplamı, tür kuralları), aylık rapor alanı ve kutusu, Kâr ve
// Vergi satırları, yalıtım ve ad tuzağı taramaları. Kıyas (AC-13–AC-17) tests/diger-gelir-0170-kiyas.test.js'te.
import { describe, it, expect } from "vitest";
import { kurus } from "../src/lib/gider";
import fs from "node:fs";
import path from "node:path";
import {
  gelirDogrula, gelirTurDogrula, gelirTurKullanimi, gelirTurSilinebilirMi, digerGelirOzeti, gelirSatirToplamlari, donemKayitlari,
  gelirEslemesiOf, GELIR_METIN, GELIR_ESLEME, aralikta,
} from "../src/lib/digerGelir";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { donemKaynaklari, donemHesabi, karZararTablosu, kapanisGoruntusu, KZ_SATIR, KZ_SATIRLARI, KZ_METIN } from "../src/lib/karVergi";
import { karVergiRaporuHtml } from "../src/lib/karVergiRaporu";
import { BELIRSIZ_HATASI } from "../src/lib/tutarGirdisi";
import { digerGelirCopEtiketi } from "../src/lib/copKutusu";
import { GELIRLER, GELIR_TURLERI, satisVeri, satisSecenek, kzVeri, GIDER_TURLERI } from "./fixtures/0170-veri";

const oku = (f) => fs.readFileSync(f, "utf8");
const kod = (f) => oku(f).split("\n").filter(l => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).join("\n");
const gez = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? gez(path.join(d, e.name)) : /\.(js|jsx|cjs|mjs)$/.test(e.name) ? [path.join(d, e.name)] : []));
const T = GELIR_TURLERI;
const SAHIS = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const YILLIK = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: {} };
const hesap = (d, gelir = true, o = {}) => donemHesabi(d, { kaynak: donemKaynaklari(d, kzVeri(gelir)), turler: GIDER_TURLERI, factory: SAHIS, vergiAyarlari: null, donemler: [d], bugun: "2027-01-10", ...o });

describe("Spec 0170 A: kayıt doğrulaması (R1, R1/2, R1/3, R5)", () => {
  it("AC-1 / AC-28 / AC-32: kayıt tarih, tür, tutar, açıklamadır; para birimi ve KDV anahtarı yazılmaz", () => {
    const v = gelirDogrula({ id: 5, tarih: "2026-09-01", turId: "901", tutar: "26.304,62", aciklama: "  Ağustos  ", paraBirimi: "USD", kdvOrani: 20, kdv: 1 }, { turler: T });
    expect(v.hata).toBeNull();
    expect(v.kayit).toEqual({ id: 5, tarih: "2026-09-01", turId: 901, tutar: 26304.62, aciklama: "Ağustos" });
  });
  it("AC-4: negatif, sıfır ve boş tutar reddedilir", () => {
    for (const t of ["-5", "0", "0,00", "", "abc"]) expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: t }, { turler: T }).hata.tutar, t).toBeTruthy();
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "-5" }, { turler: T }).hata.tutar).toBe(GELIR_METIN.tutarSifir);
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: 1500 }, { turler: T }).kayit.tutar).toBe(1500);
    // Triyaj bulgu 3: kuruşa yuvarlanınca sıfır olan tutar reddedilir; yuvarlama gider tarafının `kurus` kuralı.
    for (const t of ["0,001", "0,004", 0.004]) expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: t }, { turler: T }).hata.tutar, String(t)).toBe(GELIR_METIN.tutarSifir);
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "0,005" }, { turler: T }).kayit.tutar).toBe(0.01);
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "1,005" }, { turler: T }).kayit.tutar).toBe(kurus(1.005) / 100);
    expect(kod("src/lib/digerGelir.js")).not.toMatch(/Math\.round/);
  });
  it("AC-36: belirsiz sayı (tek nokta, noktadan sonra üç hane) reddedilir ve nedeni yazılır", () => {
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "2.955" }, { turler: T }).hata.tutar).toBe(BELIRSIZ_HATASI);
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "2,955" }, { turler: T }).kayit.tutar).toBe(2.96);
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "12.5" }, { turler: T }).kayit.tutar).toBe(12.5);
  });
  it("AC-35: tarihsiz ya da takvimde olmayan tarih reddedilir", () => {
    for (const t of ["", null, "2026-02-30", "01.09.2026"]) expect(gelirDogrula({ tarih: t, turId: 901, tutar: "1" }, { turler: T }).hata.tarih, String(t)).toBe(GELIR_METIN.tarihYok);
  });
  it("AC-37: açıklama boş bırakılabilir, kırpılır, iki yüz karakteri aşamaz", () => {
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "1", aciklama: "   " }, { turler: T }).kayit).not.toHaveProperty("aciklama");
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "1", aciklama: "a".repeat(200) }, { turler: T }).hata).toBeNull();
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "1", aciklama: "a".repeat(201) }, { turler: T }).hata.aciklama).toBe(GELIR_METIN.aciklamaUzun);
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 901, tutar: "1", aciklama: ` ${"a".repeat(200)} ` }, { turler: T }).hata).toBeNull();
  });
  it("tür zorunlu ve listede olmalı", () => {
    expect(gelirDogrula({ tarih: "2026-09-01", turId: "", tutar: "1" }, { turler: T }).hata.turId).toBe(GELIR_METIN.turYok);
    expect(gelirDogrula({ tarih: "2026-09-01", turId: 999, tutar: "1" }, { turler: T }).hata.turId).toBe(GELIR_METIN.turBulunamadi);
  });
});

describe("Spec 0170 B: gelir türü (R2, R2/2, R2/3, R2/4, R3)", () => {
  it("AC-40: aynı adlı ikinci tür (Türkçe küçük harfle) eklenemez; boş ad ve seksen karakteri aşan ad reddedilir", () => {
    expect(gelirTurDogrula({ ad: "sgk TEŞVİKİ" }, T).hata).toBe(GELIR_METIN.turAdVar);
    expect(gelirTurDogrula({ ad: "  " }, T).hata).toBe(GELIR_METIN.turAdYok);
    expect(gelirTurDogrula({ ad: "a".repeat(81) }, T).hata).toBe(GELIR_METIN.turAdUzun);
    expect(gelirTurDogrula({ ad: "a".repeat(80) }, T).hata).toBeNull();
    expect(gelirTurDogrula({ id: 901, ad: "SGK teşviki" }, T, 901).hata).toBeNull(); // kendisi hariç
  });
  it("AC-27 / R2/2: eşleme yalnız tanınan değerse yazılır; boş ya da tanınmayan eşlemesiz (Diğer gelirler)", () => {
    expect(gelirTurDogrula({ ad: "Hibe", karZararSatiri: "sgkTesvik" }, T).kayit).toEqual({ ad: "Hibe", karZararSatiri: "sgkTesvik" });
    expect(gelirTurDogrula({ ad: "Hibe", karZararSatiri: "alis" }, T).kayit).toEqual({ ad: "Hibe" });
    expect(gelirEslemesiOf({ karZararSatiri: "sgkTesvik" })).toBe(GELIR_ESLEME.SGK_TESVIK);
    expect(gelirEslemesiOf({})).toBeNull();
  });
  it("AC-3 / AC-30 (Karar 40): kullanımdaki tür (çöpteki kayıt dahil) silinemez ve nedeni yazılır", () => {
    expect(gelirTurKullanimi(901, GELIRLER)).toBe(3); // 911, 912 ve çöpteki 916
    expect(gelirTurSilinebilirMi(901, GELIRLER)).toEqual({ ok: false, neden: expect.stringMatching(/3 gelir kaydı var \(çöpteki dahil\)/) });
    expect(gelirTurSilinebilirMi(904, GELIRLER).ok).toBe(true);
    expect(gelirTurSilinebilirMi(901, [{ id: 1, turId: 901, deletedAt: "x" }]).ok).toBe(false);
  });
});

describe("Spec 0170 C: dönem toplamı (R7, R12, R17, C5, C6)", () => {
  it("AC-35 / R1/2: aralığın iki ucu dahil; uçsuz aralık sınırsız", () => {
    expect(aralikta("2026-09-01", { baslangic: "2026-09-01", bitis: "2026-09-30" })).toBe(true);
    expect(aralikta("2026-09-30", { baslangic: "2026-09-01", bitis: "2026-09-30" })).toBe(true);
    expect(aralikta("2026-10-01", { baslangic: "2026-09-01", bitis: "2026-09-30" })).toBe(false);
    expect(aralikta("2026-09-15", {})).toBe(true);
    const o = digerGelirOzeti(GELIRLER, T, { baslangic: "2026-09-01", bitis: "2026-09-30" });
    expect(o.turler.find(t => t.turId === 901)).toMatchObject({ adet: 2, tutarK: 3830462 });
  });
  it("AC-41 / R17: türü silinmiş kayıt toplamda kalır, kendi satırında; çöpteki kayıt hiçbir toplama girmez", () => {
    const o = digerGelirOzeti(GELIRLER, T, { baslangic: "2026-09-01", bitis: "2026-09-30" });
    expect(o.adet).toBe(5);
    expect(o.toplamK).toBe(2630462 + 1200000 + 5000000 + 100000 + 30000);
    expect(o.turler.map(t => t.ad)).toEqual(["SGK teşviki", "KOSGEB hibesi", GELIR_METIN.turuSilinmis]);
    expect(o.turler.at(-1)).toMatchObject({ silinmis: true, turId: null, eslesme: null, tutarK: 100000 });
  });
  it("AC-12 / C6: yazılmış para birimi yok sayılır, kayıt TL kovasına düşer", () => {
    const o = digerGelirOzeti([{ id: 1, tarih: "2026-09-25", turId: 902, tutar: 300, paraBirimi: "USD" }], T, {});
    expect(o.toplamK).toBe(30000);
    expect(JSON.stringify(o)).not.toMatch(/USD|paraBirimi/);
  });
  it("R7/2: kayıt yoksa sonuç null (koşullu alan); açıklama sonuçta hiç yok (R16)", () => {
    expect(digerGelirOzeti([], T, {})).toBeNull();
    expect(digerGelirOzeti([{ id: 1, tarih: "2026-09-25", turId: 901, tutar: 1, deletedAt: "x" }], T, {})).toBeNull();
    expect(JSON.stringify(digerGelirOzeti(GELIRLER, T, {}))).not.toMatch(/aciklama|Gizlitepe|KOSGEB"/);
  });
  it("AC-42 / C11: dönem listesi tarih azalan ve sayfalanmaz (yirmi beş kayıt hepsi)", () => {
    const k = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, tarih: `2026-09-${String(i + 1).padStart(2, "0")}`, turId: 901, tutar: 1 }));
    const l = donemKayitlari(k, { baslangic: "2026-09-01", bitis: "2026-09-30" });
    expect(l).toHaveLength(25);
    expect(l[0].tarih).toBe("2026-09-25");
  });
  it("gelirSatirToplamlari: sgkTesvik SGK satırına, öteki türler (eşlemesiz, türü silinmiş dahil) Diğer gelirler satırına", () => {
    const o = digerGelirOzeti(GELIRLER, T, {});
    expect(gelirSatirToplamlari([o])).toEqual({ sgkK: 3830462, digerK: 5000000 + 30000 + 750050 + 100000, eslemesizSayisi: 2 });
  });
});

describe("Spec 0170 D: aylık rapor (R7, R7/2, R16, C4)", () => {
  it("AC-9 / AC-33: alan yalnız kayıt varken; tür kırılımı ve dönem toplamı; ciroNet ve KDV değişmez", () => {
    const r = hesaplaAylikRapor(satisVeri(true), "2026-09", satisSecenek);
    const once = hesaplaAylikRapor(satisVeri(false), "2026-09", satisSecenek);
    expect(once).not.toHaveProperty("digerGelir");
    expect(r.digerGelir.toplamK).toBe(8960462); // 917'nin yazılmış para birimi yok sayılır (TL)
    expect(r.digerGelir.turler.map(t => t.ad)).toEqual(["SGK teşviki", "KOSGEB hibesi", GELIR_METIN.turuSilinmis]);
    expect(r.ozet).toEqual(once.ozet);
    expect(r.toplamKdv).toEqual(once.toplamKdv);
    expect(r.acikBorc).toEqual(once.acikBorc);
    expect(r.tahsilatTutar).toEqual(once.tahsilatTutar);
  });
  it("AC-33 (Karar 43): kutu YEDEK PARÇA SATIŞLARI'ndan sonra, TAHSİLAT'tan önce; kayıt yokken kutu yok", () => {
    const html = buildAylikRaporHtml(hesaplaAylikRapor(satisVeri(true), "2026-09", satisSecenek), { name: "F" });
    const i = (s) => html.indexOf(s);
    expect(i("DİĞER GELİRLER")).toBeGreaterThan(i("YEDEK PARÇA SATIŞLARI"));
    expect(i("DİĞER GELİRLER")).toBeLessThan(i("TAHSİLAT — BU AY GİREN PARA"));
    expect(html).toMatch(/SGK teşviki/);
    expect(buildAylikRaporHtml(hesaplaAylikRapor(satisVeri(false), "2026-09", satisSecenek), { name: "F" })).not.toMatch(/DİĞER GELİRLER/);
  });
  it("AC-38 / R16: açıklama yazdırılan aylık raporda geçmez; tür adı kaçışlanır", () => {
    const veri = { ...satisVeri(true), gelirTurleri: [...T, { id: 905, ad: "<b>Hibe</b>" }], digerGelirler: [...GELIRLER, { id: 920, tarih: "2026-09-02", turId: 905, tutar: 5, aciklama: "Ayşe Gizlitepe" }] };
    const html = buildAylikRaporHtml(hesaplaAylikRapor(veri, "2026-09", satisSecenek), { name: "F" });
    expect(html).not.toMatch(/Gizlitepe|Ağustos teşviki/);
    expect(html).not.toContain("<b>Hibe</b>");
    expect(html).toContain("&lt;b&gt;Hibe&lt;/b&gt;");
  });
});

describe("Spec 0170 E: Kâr ve Vergi (R9, R9/2, Karar 33–35)", () => {
  it("AC-26 / AC-11 (Karar 33): SGK teşviki satırı otomatik, ikinci satır Diğer gelirler; tür başına satır yok", () => {
    const h = hesap(YILLIK);
    const sgk = h.tablo.satirlar.find(s => s.id === KZ_SATIR.SGK_TESVIK);
    const diger = h.tablo.satirlar.find(s => s.id === KZ_SATIR.DIGER_GELIR);
    expect(sgk).toMatchObject({ kaynak: "oto", oneriK: 3830462, tutarK: 3830462 });
    expect(diger).toMatchObject({ kaynak: "oto", ad: "Diğer gelirler", oneriK: 5000000 + 30000 + 750050 + 100000 });
    expect(h.tablo.satirlar.filter(s => /SGK|KOSGEB|Fuar/i.test(s.ad))).toHaveLength(1);
    expect(h.tablo.gelirToplamK - hesap(YILLIK, false).tablo.gelirToplamK).toBe(3830462 + 5880050);
  });
  it("AC-27: eşlemesiz tür sayısı tabloda ve ekran metninde; kayıt yokken alan hiç yok", () => {
    const t = hesap(YILLIK).tablo;
    expect(t.eslemesizGelirTurSayisi).toBe(2); // Fuar desteği ve türü silinmiş kayıt
    expect(KZ_METIN.eslesmemisGelir(2)).toMatch(/2 gelir türü kâr zarar satırına eşlenmemiş/);
    expect(hesap(YILLIK, false).tablo).not.toHaveProperty("eslemesizGelirTurSayisi");
  });
  it("satır değeri öneri artı elle düzeltme (0167 satirDegeri); düzeltme öneriyi ezer", () => {
    const d = { ...YILLIK, girdiler: { duzeltmeler: { [KZ_SATIR.SGK_TESVIK]: "100,00" } } };
    expect(hesap(d).tablo.satirlar.find(s => s.id === KZ_SATIR.SGK_TESVIK)).toMatchObject({ oneriK: 3830462, tutarK: 10000, duzeltildi: true });
  });
  it("Karar 34: açık dönemde eski elle SGK değeri düzeltme sayılır; düzeltme varsa o kazanır", () => {
    const eski = { ...YILLIK, girdiler: { elleSatirlar: { [KZ_SATIR.SGK_TESVIK]: "263.046,15" } } };
    expect(hesap(eski, false).tablo.satirlar.find(s => s.id === KZ_SATIR.SGK_TESVIK)).toMatchObject({ tutarK: 26304615, duzeltildi: true });
    const iki = { ...YILLIK, girdiler: { elleSatirlar: { [KZ_SATIR.SGK_TESVIK]: "263.046,15" }, duzeltmeler: { [KZ_SATIR.SGK_TESVIK]: "5" } } };
    expect(hesap(iki, false).tablo.satirlar.find(s => s.id === KZ_SATIR.SGK_TESVIK).tutarK).toBe(500);
  });
  it("Karar 35: spec öncesi kapanmış dönem yalnız kapanıştaki satırları basar (Diğer gelirler satırı yok)", () => {
    const h = hesap(YILLIK, false);
    const kap = kapanisGoruntusu(YILLIK, h, "2027-01-10");
    delete kap.satirlar[KZ_SATIR.DIGER_GELIR];
    const d = { ...YILLIK, kapanis: kap };
    const html = karVergiRaporuHtml(d, hesap(d), { factory: SAHIS, bugun: "2027-01-10" });
    expect(html).not.toMatch(/Diğer gelirler/);
    expect(html).toMatch(/SGK teşviki/);
    expect(kod("src/components/karvergi/KarZararTablosu.jsx")).toMatch(/KZ_SATIRLARI\.filter\(s => kap\.satirlar\?\.\[s\.id\]\)/);
  });
  it("AC-26: satır listesi sabit ve donmuş; dinamik satır üretilmez", () => {
    expect(Object.isFrozen(KZ_SATIRLARI)).toBe(true);
    expect(KZ_SATIRLARI.filter(s => s.taraf === "gelir").map(s => s.id)).toEqual(["satislar", "yurtdisi", "dovizSatisTl", "kambiyoKar", "sgkTesvik", "digerGelir", "stokFarki"]);
    expect(karZararTablosu(donemKaynaklari(YILLIK, kzVeri(true)), {}, GIDER_TURLERI).satirlar).toHaveLength(KZ_SATIRLARI.length);
  });
});

describe("Spec 0170 F: kaynak taramaları", () => {
  const SRC = gez("src");
  it("AC-29 / AC-6 (Karar 33) / AC-31 / X7: kasa motoru bu bölümü hiç okumaz", () => {
    expect(kod("src/lib/kasa.js")).not.toMatch(/digerGelir|gelirTur|diger_gelir/);
    expect(kod("src/lib/satisTahsilat.js")).not.toMatch(/digerGelir/);
  });
  it("AC-34 / X8: Aylık Gider ve Kasa Raporu bu geliri okumaz", () => {
    expect(kod("src/lib/giderRaporu.js")).not.toMatch(/digerGelir|gelirTur/);
  });
  it("AC-13 / AC-10 (R4, R10): KDV zinciri bu bölümü okumaz; kayıt KDV alanı taşımaz; Finans kartı KDV nesnesi almaz", () => {
    for (const f of ["src/lib/giderKdv.js", "src/lib/gider.js", "src/lib/satisTevkifat.js"]) expect(kod(f), f).not.toMatch(/digerGelir|gelirTur/);
    expect(kod("src/lib/utils.js")).not.toMatch(/digerGelir/);
    expect(oku("electron/db.cjs")).toMatch(/CREATE TABLE IF NOT EXISTS diger_gelirler \(\n  id INTEGER PRIMARY KEY,\n  tarih TEXT, turId INTEGER, tutar REAL, aciklama TEXT, deletedAt TEXT\n\);/);
    expect(kod("src/components/Finance.jsx")).toMatch(/<MultiCard label="Diğer Gelirler" obj=\{\{ TRY: digerGelir\.toplamK \/ 100 \}\} color="#0f766e" sub=\{GELIR_METIN\.finansAltYazi\} \/>/);
  });
  it("AC-14 / AC-15: maliyet, parti payı, borç özeti ve hatırlatıcı motorları bu bölümü okumaz", () => {
    for (const f of ["src/lib/makinaMaliyeti.js", "src/lib/makinaStandartMaliyet.js", "src/lib/odemeHatirlatma.js", "src/lib/acikKalemler.js"]) expect(kod(f), f).not.toMatch(/digerGelir|gelirTur/);
    expect(kod("src/lib/utils.js")).not.toMatch(/gelirTur/); // müşteri borcu (calcKalanBorc, customerHasAnyDebt)
  });
  it("AC-16 / C4: ciroNet'in altı bileşeni aynı; gelir onlara karışmaz", () => {
    const a = kod("src/lib/aylikRapor.js");
    // Spec 0171 ile: satıştan iade ayrı kova olarak düşülür; altı bileşen aynı, diğer gelir yine karışmaz.
    expect(a).toMatch(/const ciroNet = topla\(satisTutar, iscilikTutar, servisParcaTutar, extraKalipTutar, anlasmaliParcaTutar, yedekKargoTutar, eksi\(satistanIade\?\.net\)\);/);
    expect(kod("src/components/settings/SettingsExport.jsx")).not.toMatch(/digerGelir/);
  });
  it("AC-22 / C2: gider motorunun tutar kuralları değişmedi", () => {
    const g = oku("src/lib/gider.js");
    expect(g).toMatch(/export const sifirTutarSerbestMi = \(dav\) => dav === DAVRANIS\.NORMAL \|\| dav === DAVRANIS\.SGK;/);
    expect((g.match(/"Tutar sıfırdan büyük olmalı\."/g) || []).length).toBeGreaterThanOrEqual(3);
    expect((g.match(/Tutar negatif olamaz\./g) || []).length).toBeGreaterThanOrEqual(3);
  });
  it("AC-23 / AC-39 / C1, C9 (kimlik bazlı): SGK gider davranışı gelir dosyalarında, gelir adları gider motorunda geçmez", () => {
    const GELIR = ["src/lib/digerGelir.js", "src/components/gider/DigerGelirler.jsx", "src/components/gider/DigerGelirForm.jsx", "src/components/settings/GelirTurManager.jsx"];
    for (const f of GELIR) expect(kod(f), f).not.toMatch(/DAVRANIS\.SGK|sgkOzeti|SGK_TOPLAM|calisanSgkToplami/);
    const GIDER = ["src/lib/gider.js", "src/lib/giderRaporu.js", "src/lib/odemeHatirlatma.js", "src/lib/acikKalemler.js", "src/lib/kasa.js", "src/lib/giderKdv.js"];
    for (const f of GIDER) expect(kod(f), f).not.toMatch(/sgkTesvik|GELIR_ESLEME|digerGelirler|gelirTurleri|diger_gelirler/);
  });
  it("AC-24 / C5: ekranlar toplama yazmaz; dönem toplamı motordan", () => {
    for (const f of ["src/components/gider/DigerGelirler.jsx", "src/components/Finance.jsx", "src/components/settings/GelirTurManager.jsx"]) {
      expect(kod(f).split("\n").filter(l => /digerGelir|gelirTur|\btoplamK\b/.test(l) && /\.reduce\(|\+=/.test(l)), f).toEqual([]);
    }
    expect(kod("src/components/gider/DigerGelirler.jsx")).toMatch(/digerGelirOzeti\(digerGelirler, gelirTurleri, aralik\)/);
  });
  it("AC-38 / R16: çıktı kurucuları gelir açıklamasını okumaz (rapor alanı açıklama taşımaz)", () => {
    expect(kod("src/lib/digerGelir.js").slice(kod("src/lib/digerGelir.js").indexOf("export const digerGelirOzeti"))).not.toMatch(/aciklama/);
    expect(digerGelirCopEtiketi({ turId: 901, tarih: "2026-09-01", aciklama: "Ayşe Gizlitepe" }, T)).toBe("SGK teşviki · 01/09/2026");
    expect(digerGelirCopEtiketi({ turId: 999, tarih: "2026-09-01" }, T)).toBe("türü silinmiş · 01/09/2026");
  });
  it("AC-25 / R15: kayıt ekranı Giderler'in üçüncü görünümü, tür listesi Ayarlar › Giderler; Finans yalnız kart (yazma yok)", () => {
    expect(oku("src/components/Giderler.jsx")).toMatch(/\{ value: "gelir", label: "Diğer Gelirler" \}\];/);
    expect(oku("src/components/Settings.jsx")).toMatch(/\{ id: "gelirtur", label: "Gelir Türleri", icon: "gider" \}\] \},/);
    expect(kod("src/components/Finance.jsx")).not.toMatch(/setDigerGelirler|setGelirTurleri/);
  });
  it("AC-43 / C7, C12: izinler giderActions'ta; sunucu eşlemesi yazılı", () => {
    const sa = oku("electron/serverAuth.cjs");
    expect(sa).toMatch(/digerGelirler: "giderActions", gelirTurleri: "giderActions"/);
    expect(sa).toMatch(/digerGelirler:\s+\["gider"\],\n  gelirTurleri:\s+\["settings", "gider"\],/);
    expect(sa).toMatch(/digerGelirler:\s+\{ ekle: "gelir_add", sil: "gelir_delete" \}/);
    expect(sa).toMatch(/digerGelirler: \(\) => "gelir_edit", gelirTurleri: \(\) => "gider_tanim"/);
  });
  it("C3: yeni veri bölümü zinciri (dokuz adres) yazılı", () => {
    const db = oku("electron/db.cjs");
    // Spec 0171 ile: zincirin sonuna iadeler eklendi (listelerin kuyruğu isteğe bağlı).
    expect(db).toMatch(/"diger_gelirler",[\s\S]{0,80}?\];|"diger_gelirler"\];/);
    expect(db).toMatch(/data\.digerGelirler, data\.gelirTurleri(, data\.iadeler)?\]\) \+ 1;/);
    expect(db).toMatch(/malzemeler, vergiDonemleri, digerGelirler, gelirTurleri,( iadeler,)?\n  \};/);
    const app = oku("src/App.jsx");
    for (const r of [/apply\(setDigerGelirler, "digerGelirler"\)/, /apply\(setGelirTurleri, "gelirTurleri"\)/, /silmeUygula\(setDigerGelirler, "digerGelirler"\)/,
      /data\.digerGelirler = purgeOldTrash\(data\.digerGelirler\)/, /setDigerGelirler\(data\.digerGelirler\)/, /setGelirTurleri\(data\.gelirTurleri\)/]) expect(app).toMatch(r);
    expect(oku("src/lib/merge.js")).toMatch(/"digerGelirler", "gelirTurleri",[\s\S]{0,400}?"iadeler"\];/); // spec 0171 ile: iadeler kuyrukta
    expect(oku("src/lib/yedekPaketleri.js")).toMatch(/"vergiDonemleri", "digerGelirler", "gelirTurleri"\]/);
    expect(oku("src/lib/bolumAdlari.js")).toMatch(/digerGelirler: "Diğer Gelirler", gelirTurleri: "Gelir Türleri"/);
    expect(oku("electron/server.cjs")).toMatch(/digerGelirler: "Diğer Gelirler", gelirTurleri: "Gelir Türleri"/);
    expect(oku("src/components/settings/SettingsBackup.jsx")).toMatch(/"ortaklar", "digerGelirler", "gelirTurleri"(, "iadeler")?\]/);
  });
  it("AC-45: sürüm notu güncellenmemiş sunucunun bölümü düşüreceğini söyler", () => {
    const p = oku(fs.existsSync("specs/0170-uygulama-plani.md") ? "specs/0170-uygulama-plani.md" : "specs/done/0170-uygulama-plani.md");
    expect(p).toMatch(/Önce sunucu bilgisayarı/);
    expect(p).toMatch(/\*\*düşürür\*\*/);
    expect(p).toMatch(/girilen ya da düzenlenen gelir kaybolur/);
    // Triyaj bulgu 8: özelleştirilmiş gider izinli kullanıcı yeni kutular işaretlenene kadar gelir giremez.
    expect(p).toMatch(/Gider işlemleri daha önce özelleştirilmiş .* kutuları işaretleyene kadar gelir ekleyemez/);
  });
  it("tarama kapsamı: gelir adları yalnız beklenen dosyalarda", () => {
    const izinli = new Set(["src/lib/digerGelir.js", "src/lib/aylikRapor.js", "src/lib/printTemplates.js", "src/lib/karVergi.js", "src/lib/merge.js", "src/lib/yedekPaketleri.js",
      "src/lib/bolumAdlari.js", "src/lib/copKutusu.js", "src/lib/kilitAlanlari.js", "src/App.jsx", "src/components/Finance.jsx", "src/components/Giderler.jsx",
      "src/components/Settings.jsx", "src/components/gider/DigerGelirler.jsx", "src/components/gider/DigerGelirForm.jsx", "src/components/settings/GelirTurManager.jsx",
      "src/components/settings/SettingsBackup.jsx", "src/components/settings/SettingsTrash.jsx", "src/components/karvergi/KarVergi.jsx", "src/components/karvergi/KarZararTablosu.jsx", "src/components/settings/SettingsAuditLog.jsx",
      "src/components/settings/serverPermissionDefs.js", "src/components/settings/UserManager.jsx"]);
    const bulunan = SRC.filter(f => /digerGelir|gelirTur|diger_gelir|gelir_tur|DigerGelir|GelirTur|\bGELIR_/.test(kod(f))).map(f => f.split(path.sep).join("/"));
    expect(bulunan.filter(f => !izinli.has(f))).toEqual([]);
    for (const f of izinli) expect(bulunan, `eskimiş: ${f}`).toContain(f);
  });
});
