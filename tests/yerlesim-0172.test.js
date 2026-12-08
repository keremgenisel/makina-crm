// Spec 0172: hizalama, kırpma ve taşma gerçek yerleşimde (Electron) ölçülür; jsdom yerleşim yapmaz. Düzenek
// scripts/tests/layout/yerlesim-0172.*, ölçüm scripts/tests/yerlesim-0172.cjs (1280 ve 1024 px). Kriterler: AC-7, AC-8, AC-10, AC-12,
// AC-13, AC-14, AC-17, AC-18, AC-21, AC-22, AC-23, AC-24, AC-26, AC-35, AC-36, AC-37, AC-38, AC-39.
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

describe("Spec 0172: yerleşim ve düğme tutarlılığı (Electron altında gerçek yerleşim)", () => {
  it("AC-7, AC-8, AC-10, AC-12, AC-13, AC-14, AC-17, AC-18, AC-21, AC-22, AC-23, AC-24, AC-26, AC-35, AC-36, AC-37, AC-38, AC-39: altı ekran 1280 ve 1024 px'te", async () => {
    const outDir = mkdtempSync(path.join(os.tmpdir(), "yerlesim-0172-"));
    await build({
      configFile: false, logLevel: "error", root: path.join(root, "scripts", "tests", "layout"), base: "./", plugins: [react()],
      build: { outDir, emptyOutDir: true, rollupOptions: { input: path.join(root, "scripts", "tests", "layout", "yerlesim-0172.html") } },
    });
    const electronBin = require(path.join(root, "node_modules", "electron"));
    const r = spawnSync(electronBin, [path.join(root, "scripts", "tests", "yerlesim-0172.cjs"), path.join(outDir, "yerlesim-0172.html")], { encoding: "utf-8", timeout: 240000 });
    if (r.status !== 0) { console.error("STDOUT:\n" + r.stdout); console.error("STDERR:\n" + r.stderr.split("\n").filter(l => !/mojo|Widget/.test(l)).join("\n")); }
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("TUM KONTROLLER GECTI");
  }, 300000);
});
