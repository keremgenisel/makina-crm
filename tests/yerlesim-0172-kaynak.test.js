// Spec 0172: kaynak taramaları ve sözlüğün kendi örnek denetimi.
// C5 (AC-16, AC-32, AC-34): sözlüğün üç yeni bölümü var, atfettiği satırda kuralın anahtar dizgisi geçer.
// C7 (Karar 37; AC-30, AC-41): dokunulan altı ekran dosyasına yeni `src/lib` içe alması, veri bölümü adı, ayar alanı ya da izin kimliği
// eklenmedi; altın `tests/fixtures/0172-importlar-once.json` spec öncesi koddan (`YAZ_0172=1`).
// AC-31: metni kaldırılan her düğme hem `title` hem `aria-label` taşır.
import { ayikla0178 } from "./fixtures/0178-ayikla";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BLOB_SECTIONS, AYAR_ALAN_SEKMELERI } = require("../electron/serverAuth.cjs");
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const DOSYALAR = ["src/components/settings/SettingsCompany.jsx", "src/components/settings/GelirTurManager.jsx", "src/components/settings/SettingsVergi.jsx",
  "src/components/karvergi/VergiBlogu.jsx", "src/components/Analiz.jsx", "src/components/Dashboard.jsx"];
const IZINLER = [...new Set([...oku("src/components/settings/serverPermissionDefs.js").matchAll(/id:\s*"([a-z0-9]+_[a-z0-9_]+)"/g)].map(m => m[1]))]; // eylem kimlikleri (sekme adları ve düğme varyantı gibi tek sözcükler değil)
const AYARLAR = [...new Set([...Object.keys(AYAR_ALAN_SEKMELERI), ...[...oku("electron/db.cjs").matchAll(/appSettings\??\.(\w+)/g)].map(m => m[1])])];
const kumeler = (f) => {
  const s = yorumsuz(oku(f));
  const var_ = (ad) => new RegExp(`\\b${ad}\\b`).test(s);
  return {
    lib: [...s.matchAll(/from\s+"([./]+lib\/[^"]+)"/g)].map(m => m[1]).sort(),
    bolum: BLOB_SECTIONS.filter(var_).sort(), ayar: AYARLAR.filter(var_).sort(), izin: IZINLER.filter(var_).sort(),
  };
};
const ALTIN = "tests/fixtures/0172-importlar-once.json";

describe("Spec 0172 kaynak taramaları", () => {
  it("AC-30 / AC-41 / C7 (Karar 37): altı ekran dosyasına yeni lib içe alması, bölüm, ayar ya da izin kimliği eklenmedi", () => {
    const simdi = Object.fromEntries(DOSYALAR.map(f => [f, kumeler(f)]));
    if (process.env.YAZ_0172) fs.writeFileSync(ALTIN, JSON.stringify(simdi, null, 1));
    const altin = JSON.parse(fs.readFileSync(ALTIN, "utf-8"));
    const ayik = ayikla0178(simdi, altin); // spec 0178 ile: vergi ödemesinin bilinçli içe almaları ayıklanır
    for (const f of DOSYALAR) expect(ayik[f], f).toEqual(altin[f]);
    expect(IZINLER.length).toBeGreaterThan(50);
    expect(BLOB_SECTIONS).toContain("customers");
  });
});

// C5: sözlüğün üç yeni bölümü, örnek atfının satırında kuralın anahtar dizgisi.
const sozluk = oku("docs/tasarim-sozlugu.md");
const bolum = (baslik) => {
  const i = sozluk.indexOf(`## ${baslik}`);
  if (i < 0) return null;
  const j = sozluk.indexOf("\n## ", i + 3);
  return sozluk.slice(i, j < 0 ? undefined : j);
};
const ornekSatiri = (b) => {
  const m = /\*\*Örnek:\*\* `([^`:]+):(\d+)`/.exec(b);
  return m ? oku(m[1]).split("\n")[Number(m[2]) - 1] : null;
};
describe("Spec 0172 sözlük (C5)", () => {
  for (const [ac, baslik, anahtar] of [["AC-32", "Satır içi işlem düğmesi (spec 0172)", "title="], ["AC-16", "Izgarada alan hizalama (spec 0172)", "subgrid"],
    ["AC-34", "Metin kırpma zinciri (spec 0172)", "minWidth: 0"]]) {
    it(`${ac}: sözlükte "${baslik}" yazılı ve örneğinin satırında "${anahtar}" geçiyor`, () => {
      const b = bolum(baslik);
      expect(b, baslik).toBeTruthy();
      const satir = ornekSatiri(b);
      expect(satir, `${baslik} örnek satırı`).toBeTruthy();
      expect(satir).toContain(anahtar);
    });
  }
  it("C5: sözlük bölümleri kuralın sayılarını yazar (12 punto simge, 6 piksel, 14 piksel, 90 piksel)", () => {
    expect(bolum("Satır içi işlem düğmesi (spec 0172)")).toMatch(/\*\*12\*\*[\s\S]*\*\*6 piksel\*\*[\s\S]*90 piksel/);
    expect(bolum("Izgarada alan hizalama (spec 0172)")).toMatch(/\*\*14 piksel\*\*/);
  });
});

describe("Spec 0172 simge düğmeler (C2)", () => {
  it("AC-31: metni kaldırılan (yalnız simge taşıyan) her satır içi düğme hem title hem aria-label taşır", () => {
    for (const f of ["src/components/settings/SettingsCompany.jsx", "src/components/settings/GelirTurManager.jsx"]) {
      const s = yorumsuz(oku(f));
      const dugmeler = [...s.matchAll(/<Btn\b((?:(?!<Btn\b)[\s\S])*?)>\s*<Icon\b[^>]*\/>\s*<\/Btn>/g)].map(m => m[1]);
      expect(dugmeler.length, f).toBeGreaterThanOrEqual(2);
      for (const a of dugmeler) { expect(a, f).toMatch(/\btitle="/); expect(a, f).toMatch(/aria-label=/); }
    }
    // Firma Kimliği'nin iki işlem düğmesi artık metin taşımaz.
    expect(yorumsuz(oku("src/components/settings/SettingsCompany.jsx"))).not.toMatch(/<Icon name="(edit|trash)" size=\{13\} \/> (Düzenle|Sil)<\/Btn>/);
  });
});

// Triyaj bulgu 1: kanıt eşlemesine 0172 kayıtları yalnız EKLENİR (CLAUDE.md "kaydını bu JSON'a ekleyin"; 0166–0171 emsali); eski
// raporlara bağlı kayıtlar silinmez, aynı (rapor, ekran) çifti tekrar etmez.
describe("Spec 0172 kanıt eşlemesi", () => {
  it("Triyaj: 0172 kayıtları eklendi, eski taban bağları duruyor, dokunulan dosyalarda tekrar eden kayıt yok", () => {
    const d = JSON.parse(oku("docs/evidence/kanit-eslemesi.json")).dosyalar;
    const R = "docs/evidence/0172-taban-piksel-raporu.json"; // kapanışta 0172 kayıtları taban raporuna bağlandı ve `ayni`ye çevrildi (AC-11c)
    const BEKLENEN = {
      "src/components/settings/SettingsCompany.jsx": ["0009", "0166-taban"], "src/components/settings/GelirTurManager.jsx": ["0170-taban"],
      "src/components/settings/SettingsVergi.jsx": ["0167-taban"], "src/components/karvergi/VergiBlogu.jsx": ["0167-taban"], "src/components/Analiz.jsx": [],
    };
    for (const [f, eskiler] of Object.entries(BEKLENEN)) {
      const L = d[f];
      const ciftler = L.map(e => `${e.rapor}|${e.ekran}`);
      expect(new Set(ciftler).size, `${f}: tekrar eden kayıt`).toBe(ciftler.length);
      const yeni = L.filter(e => e.rapor === R);
      expect(yeni.length, f).toBeGreaterThan(0);
      for (const e of yeni) { expect(e.beklenen).toBeUndefined(); expect(e.onay).toBeUndefined(); }
      for (const onek of eskiler) expect(L.some(e => e.rapor === `docs/evidence/${onek}-piksel-raporu.json`), `${f}: ${onek} bağı`).toBe(true);
      // Eski ekranın kaydı silinip 0172'ye çevrilmedi: 0172 kaydı olan her eski ekranın başka rapora bağlı kaydı da duruyor.
      for (const e of yeni.filter(x => !x.ekran.includes("0172"))) expect(L.some(x => x.ekran === e.ekran && x.rapor !== R), `${f}: ${e.ekran}`).toBe(true);
    }
  });
});
