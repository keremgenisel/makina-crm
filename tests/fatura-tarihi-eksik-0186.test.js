// Spec 0186: fatura tarihi girilmemiş satışlar. Saf testler (ölçüt, ay doğrulayıcısı, `satirDurumu` seçeneği, pil) ve taramalar.
// Ekran kriterleri `tests/ui/fatura-tarihi-eksik-0186.test.jsx`'te, gövde `-app`'te, altın kıyası `-kiyas`'ta.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { faturaTarihiEksikMi, esikAyDogrula, esikAyiGecerliMi, ESIK_AY_GECERSIZ, ESIK_AYARI } from "../src/lib/faturaTarihi.js";
import { satirDurumu, PILLER, FATURA_TARIHI_SUZGECI } from "../src/lib/musteriDurumu.js";
import { BLOB_SECTIONS, EYLEM_IDLERI, AYAR_ALAN_SEKMELERI, SECTION_GROUP } from "../electron/serverAuth.cjs";
import { MERGE_KEYS } from "../src/lib/merge.js";
import { KILIT_ALANLARI } from "../src/lib/kilitAlanlari.js";
import * as izinTanimlari from "../src/components/settings/serverPermissionDefs.js";
import { MUSTERILER, ESIK, EKSIK_IDLER } from "./fixtures/0186-veri.js";

const kok = path.join(__dirname, "..");
const oku = (f) => readFileSync(path.join(kok, f), "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const gez = (d) => readdirSync(d).flatMap(f => { const y = path.join(d, f); return statSync(y).isDirectory() ? gez(y) : [y]; });
const kaynaklar = (d) => gez(path.join(kok, d)).filter(f => /\.(jsx?|mjs|cjs)$/.test(f)).map(f => path.relative(kok, f));
const bul = (id) => MUSTERILER.find(c => c.id === id);
const eksik = (id, esik = ESIK) => faturaTarihiEksikMi(bul(id), esik);

describe("Spec 0186: ay doğrulayıcısı (R3, R3/2)", () => {
  it("AC-3: takvimde olmayan ay ve klavye ara değerleri reddedilir, hata adlı sabitten", () => {
    for (const v of ["2026-13", "2026-00", "0202-05", "2026-1", "2026/05", "abcd-ef", "1999-12", "2101-01"]) expect(esikAyDogrula(v), v).toBe(ESIK_AY_GECERSIZ);
    expect(esikAyDogrula("")).toBeNull();
    expect(esikAyDogrula(null)).toBeNull();
    expect(esikAyiGecerliMi("")).toBe(false);
  });
  it("AC-4: gelecek ay kabul edilir (Karar 16: yıl penceresi 2000–2100)", () => {
    for (const v of ["2026-06", "2027-12", "2099-01", "2000-01", "2100-12"]) expect(esikAyDogrula(v), v).toBeNull();
  });
  it("AC-3: kayda sızmış bozuk eşikte ölçüt false döner", () => {
    for (const v of ["2026-13", "0202-05", "x", 2026]) expect(faturaTarihiEksikMi(bul(201), v), String(v)).toBe(false);
  });
});

describe("Spec 0186: ölçüt (R5)", () => {
  it("AC-6: eşikten sonra satılmış, faturalı ve fatura tarihi boş müşteri eksiktir (eşik günü dahil)", () => {
    expect(eksik(201)).toBe(true);
    expect(eksik(211)).toBe(true); // satış 2026-06-01, eşik ayının ilk günü
  });
  it("AC-8: fatura tarihi girilmişse eksik değil; biçimsiz fatura tarihi girilmemiş sayılır", () => {
    expect(eksik(202)).toBe(false);
    expect(eksik(210)).toBe(true);
  });
  it("AC-9: eşik ayından önce satılmış müşteri eksik değil", () => {
    expect(eksik(203)).toBe(false);
    expect(eksik(203, "2026-05")).toBe(true);
  });
  it("AC-10 / R8: faturasız satış hiçbir zaman eksik değil", () => {
    expect(eksik(204)).toBe(false);
    expect(faturaTarihiEksikMi({ ...bul(204), faturali: "Faturasız Yurtdışı" }, ESIK)).toBe(false);
  });
  it("AC-11 / R5/2: satış tarihi boş ya da biçimsiz müşteri eksik değil", () => {
    expect(eksik(205)).toBe(false);
    expect(faturaTarihiEksikMi({ ...bul(201), installDate: "2026-02-30" }, ESIK)).toBe(false);
    // Triyaj: anahtarı hiç olmayan kayıt ve eşikten SONRAYA düşen biçimsiz tarihler (dize karşılaştırması onları geçirirdi).
    const anahtarsiz = { ...bul(201) };
    delete anahtarsiz.installDate;
    expect(faturaTarihiEksikMi(anahtarsiz, ESIK)).toBe(false);
    for (const v of ["2026-07-32", "31.12.2026", "2026-09-31"]) expect(faturaTarihiEksikMi({ ...bul(201), installDate: v }, ESIK), v).toBe(false);
  });
  it("AC-23 / R5/4: ikinci el devir kaydı eksik değil", () => {
    expect(eksik(207)).toBe(false);
    expect(faturaTarihiEksikMi({ ...bul(207), isResale: false }, ESIK)).toBe(true);
  });
  it("R5: faturalı seçimler (ihraç kayıtlı, boş tip) eksik sayılır; eşik boşken kimse", () => {
    expect(eksik(208)).toBe(true);
    expect(eksik(209)).toBe(true);
    expect(MUSTERILER.filter(c => faturaTarihiEksikMi(c, "")).length).toBe(0);
    expect(MUSTERILER.filter(c => c.id !== 206 && faturaTarihiEksikMi(c, ESIK)).map(c => c.id)).toEqual(EKSIK_IDLER);
  });
});

describe("Spec 0186: satır durumu ve pil (R9, R10)", () => {
  it("AC-13 / R9 / C1: seçeneksiz ve seçenek false iken çıktı birebir eski (anahtar yok)", () => {
    for (const c of MUSTERILER) {
      const once = satirDurumu(c, {});
      expect(satirDurumu(c, { faturaTarihiEksik: false })).toEqual(once);
      expect("faturaTarihiEksik" in once).toBe(false);
    }
  });
  it("AC-6 / R9 (Karar 15): seçenek doğruyken pil listenin sonunda ve anahtar yazılır", () => {
    const d = satirDurumu(bul(201), { borclu: true, faturaTarihiEksik: true });
    expect(d.piller.at(-1)).toBe(PILLER.faturaTarihiEksik);
    expect(d.piller[0]).toBe(PILLER.odeme);
    expect(d.faturaTarihiEksik).toBe(true);
    expect(PILLER.faturaTarihiEksik.metin).toBe("FATURA TARİHİ GİRİLMEDİ");
  });
  it("AC-12 / R7: iadeli makina yalnız iade pilini taşır, anahtar yok", () => {
    const d = satirDurumu(bul(206), { iadeEdildi: true, faturaTarihiEksik: true });
    expect(d).toEqual({ piller: [PILLER.iade], teslimBekliyor: false });
  });
  it("R10/2: token üçlüsü n700 / n200 / n400; süzgeç değeri ve etiketi tek sabit", () => {
    expect(PILLER.faturaTarihiEksik).toMatchObject({ renk: "var(--n700, #334155)", zemin: "var(--n200, #e2e8f0)", kenar: "var(--n400, #94a3b8)" });
    expect(FATURA_TARIHI_SUZGECI).toEqual({ deger: "fatura-tarihi-eksik", etiket: "Fatura Tarihi Girilmemiş" });
  });
});

describe("Spec 0186: taramalar", () => {
  it("AC-17 / R5/3 / R6: ölçüt tek yerde; src/components'te fatura tarihi boşluk karşılaştırması yok; musteriDurumu.js hiçbir modül almaz", () => {
    const tanim = kaynaklar("src").filter(f => /export const faturaTarihiEksikMi\b/.test(oku(f)));
    expect(tanim).toEqual(["src/lib/faturaTarihi.js"]);
    const desen = /!\s*[\w.?]*\.faturaTarihi\b|gecerliGunMu\([\w.?]*\.faturaTarihi|\.faturaTarihi\s*(===|!==|==|!=)/;
    for (const f of [...kaynaklar("src/components"), "src/App.jsx"]) expect(yorumsuz(oku(f)), f).not.toMatch(desen);
    expect(oku("src/lib/musteriDurumu.js")).not.toMatch(/^\s*import\b/m);
    // Müşteriler ekranı ölçütü yalnız satır durumu haritasında çağırır (R9/2).
    expect((yorumsuz(oku("src/components/Customers.jsx")).match(/faturaTarihiEksikMi\(/g) || []).length).toBe(1);
  });
  it("AC-18 / C4: rapor, Finans, dışa aktarma ve yazdırma dosyaları yeni adları içe almaz", () => {
    for (const f of ["src/lib/printTemplates.js", "src/lib/giderRaporu.js", "src/lib/aylikRapor.js", "src/components/settings/SettingsExport.jsx", "src/components/Finance.jsx", "src/lib/karVergi.js"]) {
      expect(oku(f), f).not.toMatch(/faturaTarihiEksikMi|esikAyDogrula|faturaTarihiEsikAy|ESIK_AYARI|FATURA_TARIHI_SUZGECI|faturaTarihiEksik/);
    }
  });
  it("AC-22 / C3 (Karar 23): yeni bölüm, birleştirme anahtarı, izin ve kilit alanı yok; tek yeni ayar alanı", () => {
    const listeler = JSON.parse(JSON.stringify({
      BLOB_SECTIONS, MERGE_KEYS, EYLEM_IDLERI, AYAR_ALAN_SEKMELERI, SECTION_GROUP, KILIT_ALANLARI: Object.keys(KILIT_ALANLARI),
      izinler: Object.entries(izinTanimlari).filter(([k, v]) => /_ACTION_GROUPS$/.test(k) && Array.isArray(v))
        .flatMap(([, v]) => v.flatMap(g => (g.items || g.actions || []).map(a => a.id))).sort(),
    }));
    expect(AYAR_ALAN_SEKMELERI[ESIK_AYARI]).toEqual(["settings"]);
    delete listeler.AYAR_ALAN_SEKMELERI[ESIK_AYARI];
    // Spec 0185'in tarama tabanı bu işten hemen önceki listelerdir.
    expect(listeler).toEqual(JSON.parse(oku("tests/fixtures/0185-tarama-once.json")).listeler);
    for (const f of ["electron/server.cjs", "src/lib/merge.js", "src/lib/permissions.js", "src/lib/kilitAlanlari.js"]) expect(oku(f), f).not.toMatch(/faturaTarihiEsikAy/);
  });
  it("R1, R1/3, R1/4: db.cjs düz metin yazar ve açıkça ayıklar; App yükleme yolu alanı açıkça alır", () => {
    const db = oku("electron/db.cjs");
    expect(db).toMatch(/cinsSirasi, vergiAyarlari, faturaTarihiEsikAy, \.\.\.rest \} = settingsRow;/);
    expect(db).toMatch(/\.\.\.\(faturaTarihiEsikAy \? \{ faturaTarihiEsikAy \} : \{\}\)/);
    expect(db).not.toMatch(/json\(s\.faturaTarihiEsikAy\)|parseJsonCol\(faturaTarihiEsikAy/);
    expect(oku("src/App.jsx")).toMatch(/faturaTarihiEsikAy: data\.appSettings\.faturaTarihiEsikAy/);
  });
});
