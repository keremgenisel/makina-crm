// Spec 0187 AC-4, AC-5, AC-12: motor çıktıları spec öncesi koddan üretilmiş altınla karşılaştırılır (`YAZ_0187=1`). Eksiksiz modelde
// çıktı birebir; eksikli modelde yalnız yeni anahtarlar (`eksikKirilim`, `nedenDetay`, setin bölünmüş sayaçları) ayıklanınca birebir.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { modelMaliyetleri } from "../src/lib/makinaStandartMaliyet";
import { parcaMaliyetKurus, setOzeti, setKatalogu } from "../src/lib/urunAgaci";
import { malzemeKatalogu } from "../src/lib/malzeme";
import { KATALOG, PARCALAR, MALZEMELER } from "./fixtures/0187-veri.js";
import { ayikla0187 } from "./fixtures/0187-ayikla.js";

const DOSYA = "tests/fixtures/0187-once.json";
const uret = () => {
  const kat = setKatalogu(PARCALAR);
  const mk = malzemeKatalogu(MALZEMELER);
  return {
    modeller: modelMaliyetleri(KATALOG, 1000),
    parcalar: PARCALAR.map(p => [p.id, parcaMaliyetKurus(p, undefined, kat, mk), parcaMaliyetKurus(p, "2026-07-01", kat, mk), parcaMaliyetKurus(p, "2026-10-01", kat, mk)]),
    setler: PARCALAR.filter(p => p.setIcerigi).map(p => [p.id, setOzeti(p.setIcerigi, kat, undefined, mk)]),
  };
};

describe("Spec 0187 kıyas", () => {
  it("altın (AC-5: eksiksiz model birebir, eksikli modelde yalnız yeni anahtarlar)", () => {
    const s = JSON.parse(JSON.stringify(uret()));
    if (process.env.YAZ_0187 === "1") { fs.writeFileSync(DOSYA, JSON.stringify(s, null, 1) + "\n"); return; }
    const a = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    expect(s.modeller[0]).toEqual(a.modeller[0]);
    expect("eksikKirilim" in s.modeller[0]).toBe(false);
    expect(ayikla0187(s)).toEqual(a);
    expect(ayikla0187(a)).toEqual(a);
  });
  it("AC-4: eksikSayisi iki nedenin toplamı olarak aynı kalır", () => {
    const s = uret();
    const a = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    expect(s.modeller.map(m => m.eksikSayisi)).toEqual(a.modeller.map(m => m.eksikSayisi));
    for (const m of s.modeller.filter(x => x.eksikSayisi > 0)) expect(m.eksikKirilim.parcaYok + m.eksikKirilim.maliyetYok).toBe(m.eksikSayisi);
  });
});
