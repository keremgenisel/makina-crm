// Spec 0184 C1, AC-22: fatura tarihi girilmemiş veride motor çıktıları spec öncesiyle birebir. Altın spec 0184'ten ÖNCEKİ kodla
// `YAZ_0184=1` ile üretildi (tests/fixtures/0184-once.json). Ekran çıktılarının kıyası `tests/ui/fatura-tarihi-0184-ekran-kiyas.test.jsx`.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import { uret } from "./fixtures/0184-uret";
import { sonSutunsuz } from "./fixtures/0184-ayikla";

const DOSYA = "tests/fixtures/0184-once.json";
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
afterAll(() => vi.useRealTimers());

describe("Spec 0184 kıyas", () => {
  it("AC-22: fatura tarihi girilmemiş veride aylık rapor, HTML, KDV kaynağı, Kâr ve Vergi geliri, borç, tahsilat, iade ve dışa aktarma birebir", () => {
    const s = uret();
    if (process.env.YAZ_0184 === "1") { fs.writeFileSync(DOSYA, JSON.stringify(s) + "\n"); return; }
    const a = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    expect(Object.keys(s).sort()).toEqual(Object.keys(a).sort());
    // Tek bilinçli fark (R24): dışa aktarma satırlarının sonuna "Fatura Tarihi" sütunu; fatura tarihsiz kayıtta boş, öncesi birebir.
    for (const k of ["servisExport", "yedekExport"]) {
      expect(s[k].map(r => r.at(-1)), k).toEqual(s[k].map(() => ""));
      s[k] = s[k].map(sonSutunsuz);
    }
    for (const k of Object.keys(a)) expect(s[k], k).toEqual(a[k]);
    expect(a["aylik:2026-09"].satisAdet).toBeGreaterThan(0);
    expect(a.tahsilat.length).toBeGreaterThan(0);
  });
});
