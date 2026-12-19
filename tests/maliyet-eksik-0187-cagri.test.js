// Spec 0187 AC-28, R6/2: neden tek turda hesaplanır. Eksik kit satırı için setin ve kalemlerin özeti İKİNCİ kez koşmaz; ölçüm
// katalog ve malzeme haritalarının `get` çağrılarını sayar (özet her bileşen ve her malzeme kalemi için bir kez okur). Donmuş partide
// tek okuma yolu ve kardeşi hiç çağrılmaz: `donan-maliyet-0136-cagri` (spec 0187 ile `maliyetCozumu` da sayılır).
import { describe, it, expect } from "vitest";
import { modelMaliyeti } from "../src/lib/makinaStandartMaliyet";
import { parcaMaliyetKurus } from "../src/lib/urunAgaci";
import { PARCALAR, MALZEMELER } from "./fixtures/0187-veri.js";

class SayanHarita extends Map { constructor(g) { super(g); this.n = 0; } get(k) { this.n++; return super.get(k); } }
const katalog = () => new SayanHarita(PARCALAR.filter(p => !p.deletedAt).map(p => [String(p.id), p]));
const malzemeler = () => new SayanHarita(MALZEMELER.filter(m => !m.deletedAt).map(m => [String(m.id), m]));
const P = (id) => PARCALAR.find(p => p.id === id);

describe("Spec 0187: tek okuma turu (AC-28)", () => {
  it("malzeme kalemli eksik satır: malzeme haritası tek okuma yolunun bir çağrısı kadar okunur", () => {
    const mk1 = malzemeler(); parcaMaliyetKurus(P(5), undefined, katalog(), mk1);
    const mk2 = malzemeler();
    const m = modelMaliyeti({ model: "X", defaultParcalar: [{ partId: "5", ad: "Çöpteki malzemeli", miktar: 1 }] }, katalog(), 0, undefined, mk2);
    expect(m.kit[0].nedenDetay).toBeTruthy();
    expect(mk2.n).toBe(mk1.n);
    expect(mk1.n).toBe(1);
  });
  it("set satırı: katalog çözücü (1) + bileşen başına bir okuma (3); özet ikinci kez koşsa 7 olurdu", () => {
    const k = katalog();
    const m = modelMaliyeti({ model: "X", defaultParcalar: [{ partId: "11", ad: "Bileşeni çöpte set", miktar: 1 }] }, k, 0, undefined, malzemeler());
    expect(m.kit[0].nedenDetay).toEqual({ tur: "bilesenYok", n: 2 });
    expect(k.n).toBe(4);
  });
});
