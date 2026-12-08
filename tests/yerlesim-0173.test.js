// Spec 0173: tarih ve ay kutularının gerçek yerleşimi (Electron; jsdom yerleşim yapmaz). Kanıt aracının sayfası
// (scripts/evidence/0009-sayfa) derlenir ve ekran ekran ölçülür: scripts/tests/yerlesim-0173.cjs, denetim yerlesim-0173-denetim.cjs.
// Kriterler: AC-1, AC-2, AC-4, AC-5, AC-6, AC-9, AC-20, AC-28, AC-31, AC-32. Altın tests/fixtures/0173-genislik-once.json (spec öncesi).
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { build } from "vite";
import react from "@vitejs/plugin-react";

const require = createRequire(import.meta.url);
const root = path.join(__dirname, "..");

describe("Spec 0173: tarih ve ay girişleri (Electron altında gerçek yerleşim)", () => {
  it("AC-1, AC-2, AC-4, AC-5, AC-6, AC-9, AC-20, AC-28, AC-31, AC-32: kutular metin kutusuyla eşit, satır içi genişlik spec öncesiyle aynı, istisnalar korunur", async () => {
    const outDir = mkdtempSync(path.join(os.tmpdir(), "yerlesim-0173-"));
    await build({ configFile: false, logLevel: "error", root: path.join(root, "scripts", "evidence"), base: "./", plugins: [react()], mode: "development",
      build: { outDir, emptyOutDir: true, minify: false, rollupOptions: { input: path.join(root, "scripts", "evidence", "0009-sayfa.html") } } });
    const electronBin = require(path.join(root, "node_modules", "electron"));
    const r = spawnSync(electronBin, [path.join(root, "scripts", "tests", "yerlesim-0173.cjs"), path.join(outDir, "0009-sayfa.html"),
      "--altin", path.join(root, "tests", "fixtures", "0173-genislik-once.json")], { encoding: "utf-8", timeout: 400000 });
    if (r.status !== 0) { console.error("STDOUT:\n" + r.stdout); console.error("STDERR:\n" + r.stderr.split("\n").filter(l => !/mojo|Widget/.test(l)).join("\n")); }
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("TUM KONTROLLER GECTI");
  }, 500000);
});
