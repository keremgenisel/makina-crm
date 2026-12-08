// Spec 0167 R36, R37, R14/2–R14/4, R18, R18/2, R39: dönem okuyucuları ve gelir toplaması, çapraz eşitliklerle.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { hesaplaGiderRaporu, personelDonemKirilimi, personelHedefKurus, kurus, DAVRANIS, turHaritasi } from "../src/lib/gider";
import { kurFarkiToplami, tedarikciEkstresi } from "../src/lib/kasa";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { donemGeliri, donemKaynaklari, karZararTablosu, KZ_SATIR } from "../src/lib/karVergi";
import { satisVeri, satisSecenek, giderVeri, GIDERLER, HAREKETLER, turler, tedarikciler } from "./fixtures/0167-veri";

const oku = (f) => readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const YIL = { baslangic: "2026-01-01", bitis: "2026-12-31" };

describe("Spec 0167 R36: dönemin personel okuyucusu", () => {
  it("AC-18 / AC-55: resmi ve elden toplamı personelHedefKurus'un kalem kalem toplamı; tür kırılımının personel toplamına eşit", () => {
    const r = hesaplaGiderRaporu(giderVeri, YIL, { personelDonem: true });
    const turMap = turHaritasi(turler);
    const personel = GIDERLER.filter(k => turMap.get(String(k.turId))?.davranis === DAVRANIS.PERSONEL);
    const el = personel.reduce((a, k) => { const h = personelHedefKurus(k); return { r: a.r + h.resmiK, e: a.e + h.eldenK }; }, { r: 0, e: 0 });
    expect(r.personelDonem).toEqual({ resmiK: el.r, eldenK: el.e });
    expect(personelDonemKirilimi(personel)).toEqual(r.personelDonem);
    expect(r.personelDonem.resmiK + r.personelDonem.eldenK).toBe(kurus(r.turKirilimi.find(t => t.davranis === DAVRANIS.PERSONEL).toplam));
    expect(r.personelDonem.resmiK).toBe(kurus(31111 + 2345 + 28888));
  });
  it("R36: seçeneksiz çağrıda alan yok; yürürlük öncesi dönemde sıfır", () => {
    expect("personelDonem" in hesaplaGiderRaporu(giderVeri, YIL)).toBe(false);
    expect(hesaplaGiderRaporu(giderVeri, { baslangic: "2025-01-01", bitis: "2025-12-31" }, { personelDonem: true }).personelDonem).toEqual({ resmiK: 0, eldenK: 0 });
  });
});

describe("Spec 0167 R37: tedarikçi avansı kur farkının dönem toplamı", () => {
  it("AC-24 / AC-56: kâr ve zarar ekstrelerin satır kur farklarının toplamına eşit; pencere dışı düşer", () => {
    const k = kurFarkiToplami(HAREKETLER, GIDERLER, YIL);
    expect(k).toEqual({ karK: 20000, zararK: 10000 });
    // Ekstre mahsubu ancak kalemin kalanı varken satır olarak yazar; çaprazda K1'in tam ödemesi (101) çıkarılır.
    const H = HAREKETLER.filter(h => h.id !== 101);
    expect(kurFarkiToplami(H, GIDERLER, YIL)).toEqual(k);
    const ekstreFarki = [11, 13].flatMap(t => tedarikciEkstresi(t, { giderler: GIDERLER, hareketler: H, turler, yururlukAy: "2026-01" }).satirlar)
      .filter(s => s.kurFarkiK).map(s => s.kurFarkiK);
    const tum = kurFarkiToplami(H, GIDERLER);
    expect(ekstreFarki.reduce((a, b) => a + b, 0)).toBe(tum.zararK - tum.karK);
    expect(kurFarkiToplami(HAREKETLER, GIDERLER, { baslangic: "2027-01-01", bitis: "2027-12-31" })).toEqual({ karK: 2000, zararK: 0 });
  });
  it("AC-56: kova yürütmesi yeniden yazılmaz (okuyucu kovaYurut'u çağırır, kendi kova adımı yok)", () => {
    const k = yorumsuz(oku("src/lib/kasa.js"));
    const g = k.slice(k.indexOf("export const kurFarkiToplami"), k.indexOf("export const tedarikciAvanslari"));
    expect(g).toMatch(/kovaYurut\(hareketler, giderler\)/);
    expect(g).not.toMatch(/kovaAdimi|liraAcikK|dovizAcikK/);
  });
});

describe("Spec 0167 R39, R14/2, R14/3: dönem geliri", () => {
  const aylar = ["2026-03", "2026-09"].map(ay => hesaplaAylikRapor(satisVeri, ay, satisSecenek));
  it("AC-58: donemGeliri yalnız dört kırılımın kovalarını para birimi başına toplar", () => {
    const g = donemGeliri(aylar);
    expect(g.get("Faturalı Yurtiçi").get("TRY")).toBe(kurus(100000 + 60000 + 1000));
    expect(g.get("Faturalı Yurtdışı").get("USD")).toBe(kurus(20000 + 300));
    expect(g.get("Faturalı Yurtdışı").get("TRY")).toBe(kurus(30000));
    expect(g.get("İhraç Kayıtlı").get("TRY")).toBe(kurus(40000));
  });
  it("AC-15 / AC-16 / AC-52 / AC-54: Satışlar yurt içi TRY, Yurtdışı yalnız Faturalı Yurtdışı TRY; döviz ayrı listede; toplam faturalı TL ciroya eşit", () => {
    const t = karZararTablosu({ aylik: aylar, giderRapor: {}, kur: {} }, {}, turler);
    const s = (id) => t.satirlar.find(x => x.id === id).tutarK;
    expect(s(KZ_SATIR.SATISLAR)).toBe(kurus(100000 + 60000 + 1000 + 40000 + 50000));
    expect(s(KZ_SATIR.YURTDISI)).toBe(kurus(30000));
    expect(s(KZ_SATIR.SATISLAR) + s(KZ_SATIR.YURTDISI)).toBe(t.faturaliTlK);
    expect(t.bilgi.dovizSatislar).toEqual([{ faturaTipi: "Faturalı Yurtdışı", paraBirimi: "USD", netK: kurus(20300) }]);
    expect(s(KZ_SATIR.DOVIZ_TL)).toBe(0);
  });
  it("AC-17 / AC-83: faturasız satış bilgi satırı; devir satışı ve sahipsiz kayıt tabloya girmez, sahipsiz sayısı yazılır", () => {
    const t = karZararTablosu({ aylik: aylar, giderRapor: {}, kur: {} }, {}, turler);
    expect(t.bilgi.faturasizK).toBe(kurus(25000 + 500));
    expect(t.bilgi.faturasizDoviz).toEqual([{ faturaTipi: "Faturasız Yurtdışı", paraBirimi: "EUR", netK: kurus(9000) }]);
    expect(t.satirlar.find(x => x.id === KZ_SATIR.SATISLAR).tutarK).not.toBeGreaterThan(kurus(251000)); // 70.000 TL devir girmedi
    expect(t.bilgi.sahipsizAdet).toBe(1);
  });
  it("AC-53: günün kuru olmadan (çevrimdışı) gelir satırları aynı; motor `rates` iletmez", () => {
    const d = { tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12" };
    const veri = { satisVeri, satisSecenek: { ...satisSecenek, rates: { USD: 40, EUR: 45 } }, giderler: GIDERLER, turler, tedarikciler, yururlukAy: "2026-01", hareketler: HAREKETLER };
    const a = karZararTablosu(donemKaynaklari(d, veri), {}, turler);
    const b = karZararTablosu(donemKaynaklari(d, { ...veri, satisSecenek }), {}, turler);
    expect(a.satirlar).toEqual(b.satirlar);
    expect(donemKaynaklari(d, veri).aylik.every(r => r.ozet.ciroNetTL === null)).toBe(true);
  });
  it("AC-49 / AC-58 (tarama): gelir toplaması yalnız donemGeliri'nde; ekran bileşenleri motor çağırmaz", () => {
    const m = yorumsuz(oku("src/lib/karVergi.js"));
    expect(m.match(/hesaplaAylikRapor\(/g)).toHaveLength(1);
    expect(m.match(/hesaplaGiderRaporu\(/g)).toHaveLength(1);
    for (const f of ["KarVergi.jsx", "KarZararTablosu.jsx", "VergiBlogu.jsx"]) {
      const k = yorumsuz(oku(`src/components/karvergi/${f}`));
      expect(k, f).not.toMatch(/hesaplaAylikRapor|hesaplaGiderRaporu|kurFarkiToplami|personelDonemKirilimi|turKirilimi|calisanlar\b|resmiTutar|eldenTutar|\.reduce\(/);
    }
  });
});
