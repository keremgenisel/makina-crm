// Spec 0176: işlem düğmelerinde biçim birliği; taramalar (C1, C7, AC-15, AC-16, AC-19, AC-23, AC-24, AC-26, AC-30).
// Ekran ölçümleri `ui/islem-dugmeleri-0176`, gerçek yerleşim `yerlesim-0172.cjs` (Electron).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BLOB_SECTIONS, AYAR_ALAN_SEKMELERI } = require("../electron/serverAuth.cjs");
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const dosyalar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? dosyalar(`${d}/${e.name}`) : /\.jsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));

// C1 / AC-19 (Karar 28): `inline-flex` artı aralık 6 ya da 8 taşıyan ve kapanış etiketine kadar içinde düğme geçen kap.
export const duzmeKaplari = (s) => {
  const bulunan = [];
  const re = /style=\{\{([^{}]*)\}\}/g;
  let m;
  while ((m = re.exec(s))) {
    const stil = m[1];
    if (!/display:\s*"inline-flex"/.test(stil) || !/\bgap:\s*[68]\b/.test(stil)) continue;
    const bas = s.lastIndexOf("<", m.index);
    const etiket = (s.slice(bas + 1).match(/^([A-Za-z][\w.]*)/) || [])[1];
    if (!etiket) continue;
    // Aynı adlı iç içe etiketleri sayarak eşleşen kapanışı bul (açılış etiketi kendini kapatıyorsa gövde yok).
    const acilisSonu = s.indexOf(">", m.index + m[0].length);
    if (s[acilisSonu - 1] === "/") continue;
    const tag = new RegExp(`<${etiket.replace(".", "\\.")}\\b[^>]*?(/?)>|</${etiket.replace(".", "\\.")}>`, "g");
    tag.lastIndex = acilisSonu + 1;
    let derinlik = 1, t, kapanis = -1;
    while ((t = tag.exec(s))) {
      if (t[0].startsWith("</")) { if (--derinlik === 0) { kapanis = t.index; break; } } else if (t[1] !== "/") derinlik++;
    }
    const govde = s.slice(acilisSonu, kapanis < 0 ? acilisSonu + 400 : kapanis);
    if (/<Btn\b|<button\b/.test(govde)) bulunan.push(s.slice(0, m.index).split("\n").length);
  }
  return bulunan;
};
const ISTISNALAR = {
  "src/components/rapor/SiparisRaporuDugmesi.jsx": 1, // neden metni ve tek düğme; düğme kümesi değil (Karar 28)
  "src/components/stock/MakinaStokTab.jsx": 1,        // model süzgeci çipi ve kapatma düğmesi; işlem düğmesi kümesi değil
};

describe("Spec 0176 taramalar", () => {
  const src = dosyalar("src/components").map(f => [f, yorumsuz(oku(f))]);
  it("AC-15 / AC-18: yapı taşı tasarim.jsx'te tanımlı ve KartBolum'un eylem yuvası onu çizer", () => {
    const t = oku("src/components/tasarim.jsx");
    expect(t).toMatch(/export const IslemDugmeleri\b/);
    expect(t).toMatch(/eylemler && <IslemDugmeleri sinif="eylem"/);
    for (const [f, s] of src) if (f !== "src/components/tasarim.jsx") expect(s, f).not.toMatch(/(const|function)\s+IslemDugmeleri\b/);
  });
  it("AC-16: kaynakta yerel ISLEM_DUGMELERI tanımı yok", () => {
    for (const [f, s] of src) expect(s, f).not.toMatch(/\bISLEM_DUGMELERI\b/);
  });
  it("AC-19 / C1 (Karar 28): düğme saran inline-flex + aralık 6/8 kabı yalnız yapı taşında; istisnalar tam yollu ve sayılı", () => {
    const bulgu = Object.fromEntries(src.filter(([f]) => f !== "src/components/tasarim.jsx").map(([f, s]) => [f, duzmeKaplari(s).length]).filter(([, n]) => n > 0));
    expect(bulgu).toEqual(ISTISNALAR);
  });
  it("AC-19: tarama düğme saran kabı yakalar, düğmesiz açıklama kabını yakalamaz (öz denetim)", () => {
    expect(duzmeKaplari('<span style={{ display: "inline-flex", gap: 6 }}><Btn small /></span>').length).toBe(1);
    expect(duzmeKaplari('<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><button /></span>').length).toBe(1);
    expect(duzmeKaplari('<span style={{ display: "inline-flex", gap: 6 }}><Rozet /></span><Btn />').length).toBe(0);
    expect(duzmeKaplari('<span style={{ display: "flex", gap: 6 }}><Btn /></span>').length).toBe(0);
  });
  it("AC-26 / X1: zaman çizelgesinin düğme ailesi yapı taşını almadı", () => {
    expect(oku("src/components/customers/detail/MachineTimeline.jsx")).not.toMatch(/IslemDugmeleri/);
  });
  // Karar 35 (TY): düzenle ve sil düğmeleri her yerde yalnız simgedir; metinli "Düzenle"/"Sil" yazılmaz. Tek gerekçeli istisna
  // onay penceresinin kendi onay düğmesi (Üretim Formu'nun "Formu Sil" penceresi; ConfirmDialog etiketi prop'tan gelir).
  // Farklı adlı düğmeler ("Kalıcı Sil", "Hesabı Sil", "Zorla Düzenle") ve durum anahtarı (izin "Düzenle"/"Kapat") kapsam dışı.
  it("Karar 35: metinli Düzenle/Sil düğmesi yok (yalnız onay penceresi istisnası)", () => {
    const desen = /(?:>|\/>)\s*(?:Düzenle|Sil)\s*<\/(?:Btn|button|SoftBtn|DangerBtn)>/g;
    const bulgu = Object.fromEntries(src.map(([f, s]) => [f, (yorumsuz(s).match(desen) || []).length]).filter(([, n]) => n > 0));
    expect(bulgu).toEqual({ "src/components/stock/UretimFormu.jsx": 1 });
    expect(oku("src/components/stock/UretimFormu.jsx")).toMatch(/onClick=\{\(\) => deleteForm\(delConfirm\)\}>Sil</);
  });
  it("Karar 35: tarama öz denetimi (çok satırlı yazım da yakalanır)", () => {
    const desen = /(?:>|\/>)\s*(?:Düzenle|Sil)\s*<\/(?:Btn|button|SoftBtn|DangerBtn)>/g;
    expect('<Btn><Icon name="trash" /> Sil</Btn>'.match(desen)).toHaveLength(1);
    expect('<button>\n  <Icon name="trash" size={11} /> Sil\n</button>'.match(desen)).toHaveLength(1);
    expect('<Btn><Icon name="trash" /> Kalıcı Sil</Btn>'.match(desen)).toBeNull();
    expect('<Btn title="Sil"><Icon name="trash" /></Btn>'.match(desen)).toBeNull();
  });
});

// AC-23 / AC-24 / C7 (Karar 31): değişen dosyalarda bölüm, ayar, izin ve src/lib içe alma kümeleri spec öncesi altınla aynı.
const DOSYALAR = ["src/components/karvergi/KarVergi.jsx", "src/components/gider/DigerGelirler.jsx", "src/components/settings/SettingsCompany.jsx",
  "src/components/settings/GelirTurManager.jsx", "src/components/settings/SettingsSahipsiz.jsx", "src/components/settings/SettingsVergi.jsx",
  "src/components/karvergi/KarZararTablosu.jsx", "src/components/Kasa.jsx", "src/components/MalzemeManager.jsx", "src/components/stock/YedekParcaSatisTab.jsx",
  "src/components/rapor/KarVergiRaporuDugmesi.jsx", "src/components/tasarim.jsx"];
const IZINLER = [...new Set([...oku("src/components/settings/serverPermissionDefs.js").matchAll(/id:\s*"([a-z0-9]+_[a-z0-9_]+)"/g)].map(m => m[1]))];
const AYARLAR = [...new Set([...Object.keys(AYAR_ALAN_SEKMELERI), ...[...oku("electron/db.cjs").matchAll(/appSettings\??\.(\w+)/g)].map(m => m[1])])];
const kumeler = (f) => {
  const s = yorumsuz(oku(f));
  const var_ = (ad) => new RegExp(`\\b${ad}\\b`).test(s);
  return { lib: [...s.matchAll(/from\s+"([./]+(?:lib\/)?[^"]+)"/g)].map(m => m[1]).filter(x => /lib\//.test(x)).sort(),
    bolum: BLOB_SECTIONS.filter(var_).sort(), ayar: AYARLAR.filter(var_).sort(), izin: IZINLER.filter(var_).sort() };
};
const ALTIN = "tests/fixtures/0176-importlar-once.json";
describe("Spec 0176 koruma taraması", () => {
  it("AC-23 / AC-24: yeni bölüm, ayar, izin ya da src/lib içe alması yok (koruma taraması: bilinçli değişiklikte altını güncelleyin)", () => {
    const simdi = Object.fromEntries(DOSYALAR.map(f => [f, kumeler(f)]));
    if (process.env.YAZ_0176) fs.writeFileSync(ALTIN, JSON.stringify(simdi, null, 1));
    const altin = JSON.parse(fs.readFileSync(ALTIN, "utf-8"));
    for (const f of DOSYALAR) expect(simdi[f], f).toEqual(altin[f]);
  });
});
