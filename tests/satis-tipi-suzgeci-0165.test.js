// Spec 0165: müşteri listesi satış tipi süzgeci. Saf liste ve sayım (AC-28), kaynak taramaları (AC-27, AC-29, C1, C2, C4).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { SALE_TYPES } from "../src/lib/constants";
import {
  SATIS_TIPI_SUZGEC_DEGERLERI, SATIS_TIPI_SUZGEC_HEPSI_ETIKETI, satisTipiSayilari, satisTipiSecimi, satisTipiSecenekleri,
  IHRAC_SECENEK, ISTISNA_SECENEK,
} from "../src/lib/satisTipi";
import { MUSTERILER } from "./fixtures/0165-veri";

const oku = (f) => readFileSync(f, "utf8");
const kodu = (f) => oku(f).replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map(l => l.replace(/(^|[^:"'`])\/\/.*$/, "$1")).join("\n");

describe("Spec 0165: süzgeç listesi (AC-2, AC-28, C4)", () => {
  // Okuma ızgarası: tip alanının iki adı, bütün bilinen ve bilinmeyen tip değerleri, iki işaretin bütün bileşimleri.
  const TIPLER = [...SALE_TYPES, "", undefined, null, "Faturalı", "Faturasız", "Faturalı Yurt İçi", "Faturalı İhracat", "bilinmeyen tip"];
  const ISARET = [{}, { ihracKayitli: true }, { kdvIstisnali: true }, { ihracKayitli: true, kdvIstisnali: true }];
  const izgara = TIPLER.flatMap(t => ISARET.flatMap(i => [{ faturali: t, ...i }, { faturaTipi: t, ...i }]));
  it("AC-28: okumanın dönebildiği her değer listede; listenin her değeri bir girdiden üretilebilir (iki yönlü)", () => {
    const uretilen = new Set(izgara.map(satisTipiSecimi));
    for (const t of uretilen) expect(SATIS_TIPI_SUZGEC_DEGERLERI, t).toContain(t);
    for (const t of SATIS_TIPI_SUZGEC_DEGERLERI) expect(uretilen.has(t), t).toBe(true);
  });
  it("AC-2 / C4: altı değer, pil sırasıyla; form seçicisinin varsayılan listesi değil (KDV İstisnalı'yı düşürürdü)", () => {
    expect(SATIS_TIPI_SUZGEC_DEGERLERI).toEqual([...SALE_TYPES, IHRAC_SECENEK, ISTISNA_SECENEK]);
    expect(satisTipiSecenekleri()).not.toContain(ISTISNA_SECENEK);
    expect(SATIS_TIPI_SUZGEC_HEPSI_ETIKETI).toBe("Tüm tipler");
  });
  it("Karar 4: sayım tek okuma yolundan, her değer sıfırla başlar; toplam kayıt sayısına eşit", () => {
    const m = satisTipiSayilari(MUSTERILER);
    expect([...m.keys()]).toEqual(SATIS_TIPI_SUZGEC_DEGERLERI);
    expect(Object.fromEntries(m)).toEqual({
      "Faturalı Yurtiçi": 5, "Faturalı Yurtdışı": 2, "Faturasız Yurtiçi": 5, "Faturasız Yurtdışı": 0, "İhraç Kayıtlı": 1, "KDV İstisnalı": 3,
    });
    expect([...m.values()].reduce((a, b) => a + b, 0)).toBe(MUSTERILER.length);
  });
});

describe("Spec 0165: kaynak taramaları (AC-27, AC-29, C1, C2)", () => {
  const c = kodu("src/components/Customers.jsx");
  it("AC-29 / C3: ekranda faturali dize karşılaştırması ve normalizeSaleType kopyası yok", () => {
    expect(c).not.toMatch(/faturali\s*===|===\s*c\.faturali|normalizeSaleType/);
    expect(c).toMatch(/ikinciFiltre:[^\n]*satisTipiSecimi\(c\) === tipSuzgeci/);
  });
  it("C1 / C2: süzme kancanın yuvasıyla, sayılar `oncesi`'nden; ekranda satış tipi için ikinci süzme turu yok", () => {
    expect(c).toMatch(/satisTipiSayilari\(oncesi\)/);
    expect(c).not.toMatch(/\.filter\([^)]*satisTipiSecimi/);
    expect(kodu("src/hooks/useFilteredList.js")).toMatch(/export const useFilteredList = \(data, \{ searchFields, searchFn, filterFn, ikinciFiltre, sortFn, perPage = 10, baslangicArama = "" \} = \{\}\) =>/);
  });
  it("AC-27 / C6: yeni izin, veri bölümü, ayar alanı ve sunucu kuralı yok", () => {
    for (const f of ["electron/serverAuth.cjs", "electron/server.cjs", "electron/db.cjs", "src/lib/merge.js", "src/lib/permissions.js",
      "src/components/settings/serverPermissionDefs.js", "src/lib/bolumAdlari.js", "src/lib/yedekPaketleri.js", "src/App.jsx"]) {
      expect(oku(f), f).not.toMatch(/tipSuzgeci|SATIS_TIPI_SUZGEC|satisTipiSayilari/);
    }
  });
});
