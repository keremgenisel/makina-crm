// Spec 0173: kaynak taramaları ve sözlüğün kendi örnek denetimi.
// C7 (AC-25): değişen dosyalara yeni `src/lib` içe alması, veri bölümü adı, ayar alanı ya da izin kimliği eklenmedi; altın
// `tests/fixtures/0173-importlar-once.json` spec öncesi koddan (`YAZ_0173=1`; yöntem spec 0172 ile aynı).
import { ayikla0178 } from "./fixtures/0178-ayikla";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BLOB_SECTIONS, AYAR_ALAN_SEKMELERI } = require("../electron/serverAuth.cjs");
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const DOSYALAR = ["src/components/ui.jsx", "src/components/gider/GiderAlanlari.jsx", "src/components/karvergi/KarVergi.jsx", "src/components/rapor/GiderKasaRaporuDugmesi.jsx",
  "src/components/settings/SettingsGider.jsx", "src/components/settings/SettingsGiderTanimlari.jsx", "src/components/maliyet/HesapAyarlari.jsx",
  "src/components/customers/CustomerDetailModal.jsx", "src/components/customers/CustomerAddEditForm.jsx", "src/components/settings/SettingsSecurityLog.jsx",
  "src/components/settings/SettingsAuditLog.jsx", "src/components/settings/SettingsKdv.jsx", "src/components/stock/UretimFormu.jsx",
  "src/components/Documents.jsx", "src/components/documents/FaturaFormModal.jsx", "src/components/Finance.jsx"];
const IZINLER = [...new Set([...oku("src/components/settings/serverPermissionDefs.js").matchAll(/id:\s*"([a-z0-9]+_[a-z0-9_]+)"/g)].map(m => m[1]))];
const AYARLAR = [...new Set([...Object.keys(AYAR_ALAN_SEKMELERI), ...[...oku("electron/db.cjs").matchAll(/appSettings\??\.(\w+)/g)].map(m => m[1])])];
const kumeler = (f) => {
  const s = yorumsuz(oku(f));
  const var_ = (ad) => new RegExp(`\\b${ad}\\b`).test(s);
  return { lib: [...s.matchAll(/from\s+"([./]+lib\/[^"]+)"/g)].map(m => m[1]).sort(), bolum: BLOB_SECTIONS.filter(var_).sort(), ayar: AYARLAR.filter(var_).sort(), izin: IZINLER.filter(var_).sort() };
};
const ALTIN = "tests/fixtures/0173-importlar-once.json";

describe("Spec 0173 kaynak taramaları", () => {
  it("AC-25 / C7 (Karar 37 yöntemi, 0172): değişen dosyalara yeni lib içe alması, bölüm, ayar ya da izin kimliği eklenmedi", () => {
    const simdi = Object.fromEntries(DOSYALAR.map(f => [f, kumeler(f)]));
    if (process.env.YAZ_0173) fs.writeFileSync(ALTIN, JSON.stringify(simdi, null, 1));
    const altin = JSON.parse(fs.readFileSync(ALTIN, "utf-8"));
    const ayik = ayikla0178(simdi, altin); // spec 0178 ile: vergi ödemesinin bilinçli içe almaları ayıklanır
    for (const f of DOSYALAR) expect(ayik[f], f).toEqual(altin[f]);
  });
});

const tumJsx = (k = "src/components") => fs.readdirSync(k, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? tumJsx(`${k}/${d.name}`) : /\.jsx?$/.test(d.name) ? [`${k}/${d.name}`] : []));
// DateInput çağrılarını (açılış etiketi, çok satırlı) tam metinleriyle çıkarır.
const dateInputCagrilari = (s) => {
  const out = []; let i = 0;
  while ((i = s.indexOf("<DateInput", i)) >= 0) { let d = 0, j = i; for (; j < s.length; j++) { const c = s[j]; if (c === "{") d++; else if (c === "}") d--; else if (c === ">" && d === 0) break; } out.push(s.slice(i, j + 1)); i = j; }
  return out;
};
// Spec 0173 R3, R4, C1, C3 (Karar 34): gerekçeli istisnalar tam yollu ve sayılı.
const TARIH_ISTISNALARI = { "src/components/Documents.jsx": 2, "src/components/documents/FaturaFormModal.jsx": 1, "src/components/Finance.jsx": 2 }; // belge ortak biçimi (R3), Finans tarih aralığı çubuğu (R4)
const AY_ISTISNALARI = { "src/components/Giderler.jsx": 1, "src/components/Finance.jsx": 1 }; // dönem ayı başlığı, rapor ayı çubuğu (R4)

describe("Spec 0173 taramalar", () => {
  it("AC-3 / AC-9 / C1: DateInput'a satır içi görünüm yalnız sayılı istisnalarda; istisnalar boş sınıfla (Karar 34), ötekiler sınıf vermez", () => {
    const bulunan = {};
    for (const f of tumJsx()) {
      if (f === "src/components/ui.jsx") continue;
      for (const c of dateInputCagrilari(yorumsuz(oku(f)))) {
        const stil = /\bstyle=/.test(c), sinif = /\bclassName=/.test(c);
        if (stil || sinif) { bulunan[f] = (bulunan[f] || 0) + 1; expect(c, f).toMatch(/className=""/); expect(c, f).toMatch(/\bstyle=/); }
      }
    }
    expect(bulunan).toEqual(TARIH_ISTISNALARI);
  });
  it("AC-21 / C3: ham type=\"month\" yalnız ui.jsx'teki AyInput'ta ve iki sayılı istisnada", () => {
    const bulunan = {};
    for (const f of tumJsx()) { const n = (yorumsuz(oku(f)).match(/type="month"/g) || []).length; if (n) bulunan[f] = n; }
    expect(bulunan).toEqual({ "src/components/ui.jsx": 1, ...AY_ISTISNALARI });
    const ui = yorumsuz(oku("src/components/ui.jsx"));
    expect(ui.slice(ui.indexOf("export const AyInput"), ui.indexOf("export const Input"))).toMatch(/type="month"/);
  });
  it("AC-29 / R9/2: AyInput ui.jsx'te tanımlı; gider dosyası yeniden verir; gider/ dışındaki dosyalar onu ui'dan alır", () => {
    expect(yorumsuz(oku("src/components/ui.jsx"))).toMatch(/export const AyInput = /);
    const g = yorumsuz(oku("src/components/gider/GiderAlanlari.jsx"));
    expect(g).not.toMatch(/export const AyInput/);
    expect(g).toMatch(/export \{ AyInput \}/);
    const kullananlar = tumJsx().filter(f => /\bAyInput\b/.test(yorumsuz(oku(f))) && !f.startsWith("src/components/gider/") && f !== "src/components/ui.jsx");
    expect(kullananlar.length).toBeGreaterThanOrEqual(5);
    for (const f of kullananlar) {
      const s = yorumsuz(oku(f));
      expect(s, f).toMatch(/import \{[^}]*\bAyInput\b[^}]*\} from "[./]+ui"/);
      expect(s, f).not.toMatch(/import \{[^}]*\bAyInput\b[^}]*\} from "[^"]*GiderAlanlari"/);
    }
    expect(kullananlar).toContain("src/components/karvergi/KarVergi.jsx");
    expect(kullananlar).toContain("src/components/rapor/GiderKasaRaporuDugmesi.jsx");
  });
  it("AC-14 / R9/6 (triyaj): Kâr ve Vergi'nin iki ay alanı bileşenin null'unu form durumunda \"\"'ye çevirir (bosForm tipi)", () => {
    const s = yorumsuz(oku("src/components/karvergi/KarVergi.jsx"));
    expect(s).toMatch(/<AyInput ariaLabel="Başlangıç ayı"[^>]*onChange=\{v => setForm\(p => \(\{ \.\.\.p, baslangicAy: v \|\| "" \}\)\)\}/);
    expect(s).toMatch(/<AyInput ariaLabel="Bitiş ayı"[^>]*onChange=\{v => setForm\(p => \(\{ \.\.\.p, bitisAy: v \|\| "" \}\)\)\}/);
    expect(s).toMatch(/const bosForm = \((bugun)?\) => \(\{[^}]*baslangicAy: "", bitisAy: ""/); // spec 0175 ile: bosForm geçici dönem yılı için bugünü alır
  });
  it("C8 (triyaj): denetim kaydı süzgeç satırının yerel biçimi bilinen borç olarak sözlükte; borç ödenene kadar iki ekranda metin kutuları yerel nesneyi kullanır", () => {
    const borc = oku("docs/tasarim-sozlugu.md");
    const i = borc.indexOf("**Denetim kaydı süzgeç satırı, spec 0173 (C8):**");
    expect(i).toBeGreaterThan(borc.indexOf("## Bilinen borç"));
    expect(i).toBeLessThan(borc.indexOf("### Ödenen borç (spec 0014)"));
    for (const f of ["src/components/settings/SettingsSecurityLog.jsx", "src/components/settings/SettingsAuditLog.jsx"]) {
      // Birleştirme yapılınca bu iddia kırılır: borç sözlükten "Ödenen borç"a taşınmalı.
      expect((yorumsuz(oku(f)).match(/style=\{\{ \.\.\.inp, width: "100%"/g) || []).length, f).toBe(3);
      expect(borc.slice(i, borc.indexOf("\n", i))).toContain(f);
    }
  });
  it("AC-27 (triyaj): karanlık tema kanıtla karşılanır; plan eşlemesi \"Kanıt\" der, rapor değişen her ekranı iki temada taşır, DoD buna izin verir", () => {
    const plan = oku(fs.existsSync("specs/0173-uygulama-plani.md") ? "specs/0173-uygulama-plani.md" : "specs/done/0173-uygulama-plani.md");
    expect(plan).toMatch(/\| 27 \| Kanıt raporu iki tema \| Kanıt \|/);
    const sp = oku(fs.existsSync("specs/0173-tarih-ve-ay-girisleri.md") ? "specs/0173-tarih-ve-ay-girisleri.md" : "specs/done/0173-tarih-ve-ay-girisleri.md");
    expect(sp).toMatch(/Her kriterin testi ya da kanıt kaydı var/);
    const rapor = JSON.parse(oku(fs.existsSync("docs/evidence/0173-taban-piksel-raporu.json") ? "docs/evidence/0173-taban-piksel-raporu.json" : "docs/evidence/0173-piksel-raporu.json"));
    const adlar = new Set(rapor.map(r => r.ad));
    const ekranlar = [...new Set(rapor.map(r => r.ad.replace(/-(aydinlik|karanlik)\.png$/, "")))];
    expect(ekranlar.length).toBeGreaterThan(10);
    for (const e of ekranlar) { expect(adlar.has(`${e}-aydinlik.png`), e).toBe(true); expect(adlar.has(`${e}-karanlik.png`), e).toBe(true); }
  });
  it("AC-6 / R5: ödeme planındaki tarih kutusunda satır içi koşullu zemin yok", () => {
    const s = yorumsuz(oku("src/components/customers/CustomerAddEditForm.jsx"));
    expect(s).not.toMatch(/background: r\.odemeId/);
  });
  it("AC-28 / R1/2 (Karar 35): satır içi tarih kutularının genişliği saran kaptan (kutuya genişlik yazılmaz)", () => {
    for (const f of ["src/components/customers/CustomerDetailModal.jsx", "src/components/customers/CustomerAddEditForm.jsx", "src/components/settings/SettingsSecurityLog.jsx",
      "src/components/settings/SettingsAuditLog.jsx", "src/components/settings/SettingsKdv.jsx", "src/components/stock/UretimFormu.jsx"]) {
      const s = yorumsuz(oku(f));
      const n = (s.match(/<div style=\{\{ width: \d+ \}\}><DateInput /g) || []).length;
      expect(n, f).toBeGreaterThanOrEqual(1);
      expect(n, f).toBe(dateInputCagrilari(s).length);
    }
    expect(yorumsuz(oku("src/components/rapor/GiderKasaRaporuDugmesi.jsx"))).toMatch(/<div style=\{\{ width: 150 \}\}><AyInput /);
  });
  it("AC-23 / C4: karVergi motoru değişmedi (dönem doğrulayıcısı ve hata metinleri spec öncesi koddaki gibi)", () => {
    const s = oku("src/lib/karVergi.js");
    expect(s).toContain('export const AY_HATASI = "Ay takvimde var olan bir ay olmalı (YYYY-AA).";');
    expect(s).toContain('export const AY_SIRA_HATASI = "Başlangıç ayı bitiş ayından sonra olamaz.";');
    expect(s).toMatch(/const bas = String\(form\?\.baslangicAy \?\? ""\)\.trim\(\), bit = String\(form\?\.bitisAy \?\? ""\)\.trim\(\);/);
    expect(s).not.toMatch(/spec 0173/i);
  });
  it("C2: ui.css'te yeni tarih sınıfı yok; tarih kuralları paylaşılan .input sınıfının iç öğeleri (Karar 39)", () => {
    const css = oku("src/ui.css");
    expect(css).not.toMatch(/\.(tarih|date|ay|month)[\w-]*\s*[,{]/i);
    expect(css).toMatch(/\.input::-webkit-datetime-edit/);
    expect(css).toMatch(/\.input::-webkit-calendar-picker-indicator/);
  });
});

// C5 (AC-26): sözlüğün iki yeni bölümü, örnek atfının satırında kuralın anahtar dizgisi.
const sozluk = oku("docs/tasarim-sozlugu.md");
const bolum = (baslik) => { const i = sozluk.indexOf(`## ${baslik}`); if (i < 0) return null; const j = sozluk.indexOf("\n## ", i + 3); return sozluk.slice(i, j < 0 ? undefined : j); };
const ornekSatiri = (b) => { const m = /\*\*Örnek:\*\* `([^`:]+):(\d+)`/.exec(b); return m ? oku(m[1]).split("\n")[Number(m[2]) - 1] : null; };
describe("Spec 0173 sözlük", () => {
  for (const [baslik, anahtar] of [["Tarih girişi (spec 0173)", 'className = "input"'], ["Ay girişi (spec 0173)", "AyInput"]]) {
    it(`AC-26: sözlükte "${baslik}" yazılı ve örneğinin satırında "${anahtar}" geçiyor`, () => {
      const b = bolum(baslik);
      expect(b, baslik).toBeTruthy();
      expect(ornekSatiri(b)).toContain(anahtar);
    });
  }
  it("R18: tarih bölümü R1/2'nin genişlik cümlesini içerir", () => {
    expect(bolum("Tarih girişi (spec 0173)")).toMatch(/genişliğini saran kap verir/);
  });
});
