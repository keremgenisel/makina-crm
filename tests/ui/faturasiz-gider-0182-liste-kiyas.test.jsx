// @vitest-environment jsdom
// Spec 0182 AC-25 (C4): faturasız bayrağı olmayan veride Dönem Raporu'nun kalem listesi metni spec öncesiyle birebir.
// Altın `tests/fixtures/0182-liste-once.json` spec ÖNCESİ koddan `YAZ_0182=1` ile üretildi.
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import { render, cleanup } from "@testing-library/react";
import { KalemListesi } from "../../src/components/gider/DonemRaporu";
import * as F from "../fixtures/0182-veri";

afterEach(cleanup);
const DOSYA = "tests/fixtures/0182-liste-once.json";

describe("Spec 0182 kıyas: kalem listesi", () => {
  it("AC-25: faturasız kalemi olmayan kalem listesinin satır metinleri spec öncesiyle birebir", () => {
    F.sifirla();
    const kalemler = [...F.V.ZENGIN.filter(k => k.turId !== 3), ...F.govdeler()];
    const { container } = render(<KalemListesi kalemler={kalemler} giderTurleri={F.turler} tedarikciler={F.V.tedarikciler} bugun={F.V.BUGUN} canDo={() => true} onDuzenle={vi.fn()} onSil={vi.fn()} />);
    const satirlar = [...container.querySelectorAll("tr")].map(tr => [...tr.children].map(td => td.textContent));
    if (process.env.YAZ_0182 === "1") { fs.writeFileSync(DOSYA, JSON.stringify(satirlar) + "\n"); return; }
    expect(satirlar).toEqual(JSON.parse(fs.readFileSync(DOSYA, "utf8")));
    expect(satirlar.length).toBeGreaterThan(10);
  });
});
