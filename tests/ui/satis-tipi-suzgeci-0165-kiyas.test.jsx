// @vitest-environment jsdom
// Spec 0165 AC-25 (R13, Karar 2): satış tipi süzgeci "Tüm tipler" iken listenin içeriği, sırası, sayfalaması, birinci süzgecin
// sayıları ve gruplu görünüm şeridi spec öncesi kodla birebir aynıdır. "Önce" çıktısı spec 0165'ten ÖNCEKİ kodla üretildi
// (YAZ_0165=1), tests/fixtures/0165-once.json. Altı birinci süzgeç × gruplu/grupsuz × arama boş/dolu × iki sayfa.
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import fs from "node:fs";
import { Customers } from "../../src/components/Customers";
import { MUSTERILER, ODEMELER } from "../fixtures/0165-veri";

const DOSYA = "tests/fixtures/0165-once.json";
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-03T10:00:00") }); });
afterEach(cleanup);
const metin = (el) => el.textContent.replace(/\s+/g, " ").trim();

const ciktilar = () => {
  const sonuc = {};
  render(<Customers customers={MUSTERILER} setCustomers={vi.fn()} partSales={[]} services={[]} payments={ODEMELER} dealers={[]} />);
  const grup = () => screen.getByRole("group", { name: "Müşteri süzgeci" });
  const secenekler = within(grup()).getAllByRole("button").map(b => b.getAttribute("aria-label") || metin(b));
  sonuc.birinciCubuk = secenekler;
  const ara = (q) => fireEvent.change(screen.getByPlaceholderText(/ara/i), { target: { value: q } });
  for (const gruplu of [false, true]) {
    if (gruplu) fireEvent.click(screen.getByText("Firmaya Göre Grupla"));
    for (const q of ["", "Gıda"]) {
      ara(q);
      for (const s of secenekler) {
        fireEvent.click(within(grup()).getAllByRole("button").find(b => (b.getAttribute("aria-label") || metin(b)) === s));
        const anahtar = `${gruplu ? "gruplu" : "duz"}|${q}|${s}`;
        const satir = () => [...document.querySelectorAll("tbody tr")].map(metin);
        const bos = screen.queryByTestId("bos-musteriler");
        const sayfa = { s1: satir(), bos: bos ? metin(bos) : null, serit: screen.queryByTestId("gruplu-gorunum") ? metin(screen.getByTestId("gruplu-gorunum")) : null,
          cubuk: within(grup()).getAllByRole("button").map(b => b.getAttribute("aria-label") || metin(b)) };
        const iki = screen.queryByRole("button", { name: "2" });
        if (iki) { fireEvent.click(iki); sayfa.s2 = satir(); fireEvent.click(screen.getByRole("button", { name: "1" })); }
        sonuc[anahtar] = sayfa;
      }
    }
  }
  return sonuc;
};

describe("Spec 0165 AC-25: Tüm tipler iken liste spec öncesiyle aynı", () => {
  it("AC-25: içerik, sıra, iki sayfa, birinci süzgecin sayıları, boş durum ve gruplu şerit birebir", () => {
    const simdi = ciktilar();
    if (process.env.YAZ_0165 === "1") { fs.writeFileSync(DOSYA, JSON.stringify(simdi, null, 1) + "\n"); return; }
    const once = JSON.parse(fs.readFileSync(DOSYA, "utf8"));
    expect(Object.keys(simdi).sort()).toEqual(Object.keys(once).sort());
    for (const k of Object.keys(once)) expect(simdi[k], k).toEqual(once[k]);
    expect(once["duz||Hepsi (16)"].s2.length).toBeGreaterThan(0); // ikinci sayfa gerçekten var
    expect(once["gruplu||Hepsi (16)"].serit).toContain("makina kaydı");
  });
});
