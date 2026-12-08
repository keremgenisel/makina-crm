// CodeQL js/bad-code-sanitization (#47, #56, #57): Electron betikleri sayfada koşacak kodu metin olarak kurar (executeJavaScript);
// metne gömülen değer düz JSON.stringify ile değil, `</>` ve satır ayracı karakterlerini de kaçışlayan `jsGom` ile yazılır.
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const dosyalar = ["scripts/tests", "scripts/evidence"].flatMap(k => fs.readdirSync(k).filter(f => f.endsWith(".cjs")).map(f => `${k}/${f}`));

describe("Electron betiklerinde koda gömülen değer kaçışlanır", () => {
  it("hiçbir betik şablon metnine ${JSON.stringify(...)} gömmez; gömen betik jsGom tanımlar", () => {
    const ihlal = dosyalar.filter(f => /\$\{JSON\.stringify\(/.test(fs.readFileSync(f, "utf-8")));
    expect(ihlal).toEqual([]);
    for (const f of dosyalar) {
      const s = fs.readFileSync(f, "utf-8");
      if (/\$\{jsGom\(/.test(s)) expect(s, f).toMatch(/const jsGom = \(x\) => JSON\.stringify\(x\)\.replace\(\/\[<>\/\\u2028\\u2029\]\/g/);
    }
    expect(dosyalar.filter(f => /\$\{jsGom\(/.test(fs.readFileSync(f, "utf-8"))).length).toBeGreaterThanOrEqual(5);
  });
});
