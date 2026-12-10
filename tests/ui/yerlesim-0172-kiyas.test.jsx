// @vitest-environment jsdom
// Spec 0172 AC-29 (Karar 36): dokunulan altı ekranın metin içeriği spec öncesiyle birebir aynı. Altın `tests/fixtures/0172-metin-once.json`
// spec öncesi koddan `YAZ_0172=1` ile üretildi. Firma Kimliği'nde iki düğme metni, Kâr ve Vergi'de KKEG öneri bloğu ayıklanır (öneri ayrı).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import fs from "node:fs";
import { ayikla0177Metin } from "../fixtures/0177-ayikla";
import { ayikla0180Metin } from "../fixtures/0180-ayikla";
import { ayikla0176Metin } from "../fixtures/0176-ayikla";
import * as V from "../fixtures/0172-veri";
import { FirmaKap, GelirKap, VergiAyarKap, KarVergiKap, AnalizKap, AnasayfaKap, metinAyikla } from "./yerlesim-0172-ekranlar";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
const ALTIN = "tests/fixtures/0172-metin-once.json";
const EKRANLAR = {
  firma: () => render(<FirmaKap />),
  gelirtur: () => render(<GelirKap />),
  vergiayar: () => render(<VergiAyarKap />),
  vergiayarForm: () => { render(<VergiAyarKap />); fireEvent.click(screen.getByRole("button", { name: /tablosunu düzenle/ })); },
  karvergi: () => render(<KarVergiKap />),
  analiz: () => render(<AnalizKap />),
  analizTumu: () => { render(<AnalizKap />); fireEvent.click(screen.getAllByText(/Tümünü göster/).find(b => b.closest("section")?.textContent.includes("Model Servis Yoğunluğu"))); },
  anasayfa: () => render(<AnasayfaKap />),
};
const olc = () => Object.fromEntries(Object.entries(EKRANLAR).map(([ad, ciz]) => { const u = ciz(); const r = metinAyikla(ad, u?.container?.ownerDocument?.body || document.body); cleanup(); return [ad, r]; }));

describe("Spec 0172 kıyas", () => {
  it("AC-29: altı ekranın metin içeriği spec öncesiyle birebir aynı (Karar 36 ayıklamalarıyla)", () => {
    const simdi = olc();
    if (process.env.YAZ_0172) fs.writeFileSync(ALTIN, JSON.stringify(simdi, null, 1));
    const altin = JSON.parse(fs.readFileSync(ALTIN, "utf-8"));
    expect(Object.keys(simdi)).toEqual(Object.keys(altin));
    // spec 0177 ile (Karar 41): kayıtlı tablo kartının yeni "Geçici vergi oranı" satırı ayıklanır.
    const ayik0177 = (ad, x) => (ad.startsWith("vergiayar") && x?.metin != null ? { ...x, metin: ayikla0177Metin(x.metin) } : x);
    // spec 0176 ile (Karar 26, Karar 35): düğme metni "Düzenle"/"Sil" iki taraftan ayıklanır (düzenle ve sil artık yalnız simge).
    const a76 = (x) => (x?.metin != null ? { ...x, metin: ayikla0176Metin(x.metin) } : x);
    const ayik = (ad, x) => a76(ayik0177(ad, x));
    // spec 0180 ile (Karar 19): düzenleme formunun eski boş satırı (veride iki dilim) altından çıkarılır.
    const altin180 = (ad, x) => (ad === "vergiayarForm" ? { ...x, metin: ayikla0180Metin(x.metin, V.VERGI_AYAR.tablolar[0].sahis.length) } : x);
    for (const ad of Object.keys(altin)) expect(ayik(ad, simdi[ad]), ad).toEqual(a76(altin180(ad, altin[ad])));
    expect(altin.karvergi.oneri).toMatch(/^Öneri:/);
    expect(altin.anasayfa.metin).toContain("ÇOK UZUN ADLI GIDA");
    expect(altin.analiz.metin).toContain("AKF3703_DS180_UZUNMODEL");
  });
});
