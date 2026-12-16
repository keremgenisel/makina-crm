// Spec 0179: Malzeme Listesinden Aktar kalkar (taramalar). Araç ve dosyaları yok; paylaşılan adlar yerinde; veri bölümleri değişmedi.
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { AYAR_KILITLI, AYAR_PANEL_DOSYALARI } from "../src/lib/kilitAlanlari";

const kok = path.resolve(__dirname, "..");
const oku = (f) => readFileSync(path.join(kok, f), "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const dosyalar = (dir, uzanti = /\.(jsx?|cjs|mjs)$/) => {
  const out = [];
  const gez = (d) => { for (const a of readdirSync(path.join(kok, d))) { const t = path.join(d, a); if (a === "node_modules" || a === ".map-cache") continue; const st = statSync(path.join(kok, t)); if (st.isDirectory()) gez(t); else if (uzanti.test(a)) out.push(t); } };
  gez(dir); return out;
};
const SILINEN = [
  "src/components/settings/SettingsMalzemeAktar.jsx", "src/lib/malzemeListesiAktarma.js",
  "tests/malzeme-aktarma-0139.test.js", "tests/ui/malzeme-aktarma-0139.test.jsx", "tests/ui/malzeme-aktarma-0139-app.test.jsx",
  "tests/fixtures/0139-kaynak.js", "scripts/olc/0139-kaynak-kiyas.mjs",
];
// AC-4 (Karar 18): dört ad; 0179'un iki test dosyası kaldırmayı sınadığı için adları taşır ve taranmaz.
const ADLAR = [/SettingsMalzemeAktar/, /malzemeListesiAktarma/, /\bmalzemeaktar\b/, /Malzeme Listesinden Aktar/];
const BU = "tests/malzeme-aktar-kalkar-0179.test.js";
const MUAF = new Set([BU, "tests/ui/malzeme-aktar-kalkar-0179.test.jsx"]);

describe("Spec 0179: kaldırma", () => {
  it("AC-2 / AC-3 / AC-8 / AC-9: yedi dosya yok; 0139'un A parçasının iki fikstürü yerinde", () => {
    for (const f of SILINEN) expect(existsSync(path.join(kok, f)), f).toBe(false);
    for (const f of ["tests/fixtures/0139-veri.js", "tests/fixtures/0139-ayikla.js"]) expect(existsSync(path.join(kok, f)), f).toBe(true);
  });
  it("AC-4 (Karar 18): dört ada src, tests ve scripts altında ve docs'un iki canlı dosyasında atıf yok", () => {
    const hedef = [...dosyalar("src"), ...dosyalar("tests"), ...dosyalar("scripts"), "docs/evidence/kanit-eslemesi.json", "docs/tasarim-sozlugu.md"].filter(f => !MUAF.has(f));
    const bulgu = hedef.flatMap(f => ADLAR.filter(a => a.test(oku(f))).map(a => `${f}: ${a}`));
    expect(bulgu).toEqual([]);
  });
  it("AC-4 öz denetim: tarama adı bir dosyada yakalar", () => {
    expect(ADLAR.some(a => a.test('import { X } from "../lib/malzemeListesiAktarma";'))).toBe(true);
    expect(ADLAR.some(a => a.test('{ id: "malzemeaktar" }'))).toBe(true);
  });
  it("AC-5: panelin kilit kaydı iki listede de yok; Ayarlar'da menü kimliği olarak geçmiyor", () => {
    expect(AYAR_KILITLI).not.toHaveProperty("malzemeaktar");
    expect(AYAR_PANEL_DOSYALARI.some(f => /MalzemeAktar/.test(f))).toBe(false);
    expect(oku("src/components/Settings.jsx")).not.toMatch(/malzemeaktar/);
  });
  it("AC-6: kanıt aracında beş ekran, yardımcı bileşen, türetilmiş fikstür ve iki içe alma yok", () => {
    const s = oku("scripts/evidence/0009-sayfa.jsx");
    expect(s).not.toMatch(/veri-0139|AktarEkrani|SAYFALAR_EKSIK_0139|\bK139\b|0139-kaynak/);
  });
  it("AC-7: kanıt eşlemesinde aracın anahtarı ve ekranı yok", () => {
    const { dosyalar: E } = JSON.parse(oku("docs/evidence/kanit-eslemesi.json"));
    expect(Object.keys(E).some(k => /MalzemeAktar/.test(k))).toBe(false);
    expect(Object.values(E).flat().some(k => /^veri-0139/.test(k.ekran))).toBe(false);
  });
  it("AC-22: Ayarlar'da kilitliIse bağı yok, baskasiKilitli yerinde", () => {
    const s = yorumsuz(oku("src/components/Settings.jsx"));
    expect(s).not.toMatch(/\bkilitliIse\b/);
    expect(s).toMatch(/const \{ baskasiKilitli \} = useKilitListesi\(aktifKullanici\)/);
  });
});

describe("Spec 0179: veri korunur", () => {
  it("AC-11: kalan hiçbir kaynak silinen iki modülü içe almaz", () => {
    const hedef = [...dosyalar("src"), ...dosyalar("tests"), ...dosyalar("scripts")].filter(f => !MUAF.has(f));
    expect(hedef.filter(f => /from\s+["'][^"']*(malzemeListesiAktarma|SettingsMalzemeAktar)["']/.test(oku(f)))).toEqual([]);
  });
  it("AC-25 (Karar 20): motorun kullandığı yedi paylaşılan ad tanımlı ve silinen dosyalar dışında tüketicisi var", () => {
    const src = dosyalar("src").map(f => [f, yorumsuz(oku(f))]);
    const TANIM = { trLower: "src/lib/utils.js", kitleriGuncelle: "src/lib/urunAgaci.js", partiAdediCevir: "src/lib/urunAgaci.js",
      parcaMaliyetKurus: "src/lib/urunAgaci.js", setKatalogu: "src/lib/urunAgaci.js", PARTI_BUYUKLUGU_HATASI: "src/lib/urunAgaci.js",
      malzemeKatalogu: "src/lib/malzeme.js" };
    for (const [ad, yer] of Object.entries(TANIM)) {
      const t = src.find(([f]) => f === yer)[1];
      expect(t, ad).toMatch(new RegExp(`export\\s+(const|function)\\s+${ad}\\b`));
      // Tüketici: başka bir dosyada geçmesi ya da tanım dosyasında tanımı dışında kullanılması (parti hatası urunAgaci'nın içinde üretilir).
      const baska = src.filter(([f, s]) => f !== yer && new RegExp(`\\b${ad}\\b`).test(s)).length;
      const icte = (t.match(new RegExp(`\\b${ad}\\b`, "g")) || []).length - 1;
      expect(baska + icte, ad).toBeGreaterThan(0);
    }
  });
  it("AC-14 / AC-15: veri bölümleri, ayar alanları ve göç işaretleri değişmedi (araç hiçbirine dokunmuyordu)", () => {
    const db = oku("electron/db.cjs");
    expect(db).not.toMatch(/malzemeAktar|malzemeListesi/i);
    expect(oku("electron/serverAuth.cjs")).not.toMatch(/malzemeAktar|malzemeListesi/i);
    expect(oku("src/lib/merge.js")).not.toMatch(/malzemeAktar|malzemeListesi/i);
    // Bölüm sayısı spec öncesiyle aynı (göç ya da yeni bölüm yazılmadı).
    // Ölçüm a450e419: 38 veri bölümü, 14 ayar alanı; araç ikisine de bir şey eklememişti, kaldırma da bir şey çıkarmaz.
    const { BLOB_SECTIONS, AYAR_ALAN_SEKMELERI } = require("../electron/serverAuth.cjs");
    expect(BLOB_SECTIONS.length).toBe(38);
    expect(Object.keys(AYAR_ALAN_SEKMELERI).length).toBe(15); // spec 0186 ile: faturaTarihiEsikAy
    expect(BLOB_SECTIONS).toEqual(expect.arrayContaining(["parts", "malzemeler", "standardModels", "customModels"]));
  });
});
