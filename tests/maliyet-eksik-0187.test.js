// Spec 0187: maliyet eksiğinin nedeni (motor, ibareler, taramalar). Veri `tests/fixtures/0187-veri.js`.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import {
  maliyetEksikNedeni, maliyetCozumu, parcaMaliyetKurus, maliyetEksikIbaresi, MALIYET_EKSIK, MALZEME_ADET_NEDENI, setOzeti, setKatalogu,
  ISLEM_KUR_EKSIK, ISLEM_PB_TANINMAYAN, setEksikMetni, setEksikYokMetni,
} from "../src/lib/urunAgaci";
import { malzemeKatalogu, malzemeOzeti } from "../src/lib/malzeme";
import { modelMaliyetleri, KIT_EKSIK } from "../src/lib/makinaStandartMaliyet";
import { URETIM_METIN } from "../src/components/maliyet/ModelMaliyetleri";
import { PARCALAR, MALZEMELER, KATALOG } from "./fixtures/0187-veri.js";

const kat = setKatalogu(PARCALAR);
const mk = malzemeKatalogu(MALZEMELER);
const P = (id) => PARCALAR.find(p => p.id === id);
const neden = (id, tarih) => maliyetEksikNedeni(P(id), tarih, kat, mk);
const MODELLER = modelMaliyetleri(KATALOG, 1000);
const M = (ad) => MODELLER.find(m => m.model === ad);

describe("Spec 0187 B: yedi kova (R4)", () => {
  it("AC-6: maliyeti çözülen parçada null", () => {
    for (const id of [1, 4, 14, 15]) expect(neden(id), String(id)).toBeNull();
    expect(maliyetEksikNedeni(null)).toBeNull();
  });
  it("AC-7 / R4/5: bileşeni çöpte set bilesenYok (yalnız katalogda olmayanlar), bileşeni maliyetsiz set bilesenMaliyet", () => {
    expect(neden(11)).toEqual({ tur: MALIYET_EKSIK.BILESEN_YOK, n: 2 }); // 3 çöpte, 404 hiç yok; 1 çözülür
    expect(neden(12)).toEqual({ tur: MALIYET_EKSIK.BILESEN_MALIYET, n: 2 }); // 2 maliyetsiz, 11 kendisi set (0121 özyineleme yasağı)
    expect(neden(13)).toEqual({ tur: MALIYET_EKSIK.BILESEN_YOK, n: 1 }); // karışık: silme önce
  });
  it("AC-8 / R4/4: malzeme nedeni malzemeOzeti'nin ilk ifadesi; fiyatı girilmemiş malzeme kendi ifadesiyle (0148)", () => {
    expect(neden(5)).toEqual({ tur: MALIYET_EKSIK.MALZEME, neden: "malzeme bulunamadı ya da çöpte" });
    const ilk = malzemeOzeti(P(6).maliyetKalemleri[0], mk).eksik[0];
    expect(ilk).toBeTruthy();
    expect(neden(6)).toEqual({ tur: MALIYET_EKSIK.MALZEME, neden: ilk });
    // Plan turu Karar 21: adedi geçersiz malzeme kaleminde `eksik` boştur; adet nedeni taşınır.
    const adetsiz = { id: 90, ad: "Adetsiz", maliyetKalemleri: [{ ...P(4).maliyetKalemleri[0], adet: 0 }] };
    expect(maliyetEksikNedeni(adetsiz, undefined, kat, mk)).toEqual({ tur: MALIYET_EKSIK.MALZEME, neden: MALZEME_ADET_NEDENI });
  });
  it("AC-9 / AC-11: eski biçimli kalem; malzeme kaleminden önce gelir", () => {
    expect(neden(8)).toEqual({ tur: MALIYET_EKSIK.ESKI_KALEM });
  });
  it("AC-10: maliyeti hiç girilmemiş ve bütün kalemlerinin tutarı boş parça tutarYok", () => {
    expect(neden(2)).toEqual({ tur: MALIYET_EKSIK.TUTAR_YOK });
    expect(neden(10)).toEqual({ tur: MALIYET_EKSIK.TUTAR_YOK });
  });
  it("AC-25: döviz işlem kaleminin kuru yok islemKalemi; elle döviz kursuz elleDoviz", () => {
    expect(neden(7)).toEqual({ tur: MALIYET_EKSIK.ISLEM_KALEMI, neden: ISLEM_KUR_EKSIK });
    const tanimsiz = { id: 91, ad: "X", maliyetKalemleri: [{ tur: "islem", ad: "K", tutar: 5, paraBirimi: "GBP", kur: 40 }] };
    expect(maliyetEksikNedeni(tanimsiz, undefined, kat, mk)).toEqual({ tur: MALIYET_EKSIK.ISLEM_KALEMI, neden: ISLEM_PB_TANINMAYAN });
    expect(neden(9)).toEqual({ tur: MALIYET_EKSIK.ELLE_DOVIZ });
  });
  it("AC-11: set içeriği olan parça maliyet kalemi de taşısa set kovalarından birini döner", () => {
    const setKalemli = { ...P(11), id: 92, maliyetKalemleri: [{ tur: "islem", ad: "K", tutar: 5 }], maliyet: 9 };
    expect(maliyetEksikNedeni(setKalemli, undefined, kat, mk).tur).toBe(MALIYET_EKSIK.BILESEN_YOK);
    expect(maliyetEksikNedeni({ ...P(14), id: 93, maliyet: "" }, undefined, kat, mk)).toBeNull();
  });
  it("R4/3: tarihli dalda boşaltma kaydı tutarYok; bugün çözülür", () => {
    expect(neden(15, "2026-07-01")).toEqual({ tur: MALIYET_EKSIK.TUTAR_YOK });
    expect(neden(15, "2026-10-01")).toBeNull();
    expect(neden(15)).toBeNull();
  });
  it("AC-26: tek okuma yolunun null döndüğü her yol bir kovaya düşer (kapsama), çözülen yolda neden yok", () => {
    const ekler = [
      { id: 94, ad: "Boş katalog seti", setIcerigi: [{ partId: "1", miktar: 1 }] },
      { id: 95, ad: "Karma", maliyetKalemleri: [{ tur: "malzeme", malzemeId: 701, bicim: "mil", cap: 30, boy: 100, adet: 1 }, { tur: "islem", ad: "T", tutar: "" }] },
      { id: 96, ad: "Elle TL", maliyet: 0 },
      { id: 97, ad: "Elle EUR", maliyet: 2, maliyetParaBirimi: "EUR", maliyetKuru: 50 },
      { id: 98, ad: "Elle tanınmayan", maliyet: 2, maliyetParaBirimi: "GBP", maliyetKuru: 50 },
    ];
    const turler = new Set(Object.values(MALIYET_EKSIK));
    for (const p of [...PARCALAR, ...ekler]) for (const tarih of [undefined, "2026-07-01", "2026-10-01"]) for (const katalog of [kat, undefined]) {
      const k = parcaMaliyetKurus(p, tarih, katalog, mk);
      const n = maliyetEksikNedeni(p, tarih, katalog, mk);
      expect(maliyetCozumu(p, tarih, katalog, mk)).toEqual({ kurus: k, neden: n });
      if (k == null) expect(turler.has(n?.tur), `${p.ad} ${tarih}`).toBe(true);
      else expect(n, `${p.ad} ${tarih}`).toBeNull();
    }
  });
});

describe("Spec 0187: setin bölünmüş sayacı (AC-24, R4/5)", () => {
  it("anahtarlar yalnız sıfırdan büyükken, eksik toplam", () => {
    expect(setOzeti(P(11).setIcerigi, kat, undefined, mk)).toMatchObject({ eksik: 2, eksikYok: 2 });
    expect("eksikMaliyet" in setOzeti(P(11).setIcerigi, kat, undefined, mk)).toBe(false);
    expect(setOzeti(P(12).setIcerigi, kat, undefined, mk)).toMatchObject({ eksik: 2, eksikMaliyet: 2 });
    expect(setOzeti(P(13).setIcerigi, kat, undefined, mk)).toMatchObject({ eksik: 2, eksikYok: 1, eksikMaliyet: 1 });
    const tam = setOzeti(P(14).setIcerigi, kat, undefined, mk);
    expect(["eksikYok" in tam, "eksikMaliyet" in tam]).toEqual([false, false]);
  });
  it("parça kartının iki ibaresi ayrışır", () => {
    expect(setEksikYokMetni(2)).toBe('2 bileşeni silinmiş ya da yok; setin maliyeti "girilmedi" sayılır.');
    expect(setEksikMetni(2)).toBe('2 bileşenin maliyeti yok; setin maliyeti "girilmedi" sayılır.');
  });
});

describe("Spec 0187 A: özet satırı (R1, R2)", () => {
  it("AC-1 / AC-2 / AC-3 / AC-4: kırılım ve metin; eksikSayisi toplam", () => {
    expect(M("AK_SIL").eksikKirilim).toEqual({ parcaYok: 3, maliyetYok: 0 });
    expect(URETIM_METIN.eksikMetni(M("AK_SIL").eksikKirilim)).toBe("eksik · 3 parça silinmiş ya da yok");
    expect(URETIM_METIN.eksikMetni(M("AK_MAL").eksikKirilim)).toBe("eksik · 9 parçanın maliyeti yok");
    expect(URETIM_METIN.eksikMetni(M("AK_KAR").eksikKirilim)).toBe("eksik · 2 parça silinmiş ya da yok · 2 parçanın maliyeti yok");
    for (const m of MODELLER.filter(x => x.eksikSayisi)) expect(m.eksikKirilim.parcaYok + m.eksikKirilim.maliyetYok).toBe(m.eksikSayisi);
    expect(URETIM_METIN.eksikMetni(M("AK_SIL").eksikKirilim)).not.toMatch(/maliyeti yok/);
  });
  it("AC-5: eksiksiz modelde anahtar yok", () => {
    expect("eksikKirilim" in M("AK_TAM")).toBe(false);
    expect(M("AK_TAM").kit.some(r => "nedenDetay" in r)).toBe(false);
  });
  it("R6: nedenDetay yalnız maliyetYok satırında; parcaYok satırında yazılmaz", () => {
    for (const r of [...M("AK_MAL").kit, ...M("AK_KAR").kit, ...M("AK_SIL").kit]) {
      if (r.neden === KIT_EKSIK.MALIYET_YOK) expect(r.nedenDetay, r.ad).toBeTruthy();
      else expect("nedenDetay" in r, r.ad).toBe(false);
    }
  });
});

describe("Spec 0187 R7: döküm ibareleri", () => {
  const ib = (ad) => URETIM_METIN.dokumNedeni(M("AK_MAL").kit.find(r => r.ad === ad));
  it("AC-13 / AC-14 / AC-15 / AC-29: tabloyla birebir", () => {
    expect(ib("Bileşeni çöpte set")).toBe("2 bileşeni silinmiş ya da yok");
    expect(ib("Bileşeni maliyetsiz set")).toBe("2 bileşeninin maliyeti yok");
    expect(ib("Çöpteki malzemeli")).toBe("malzeme: malzeme bulunamadı ya da çöpte");
    expect(ib("Kursuz işlem")).toBe("alım / işlem kalemi: kuru girilmemiş");
    expect(ib("Eski kalemli")).toBe("maliyet kalemi eski biçimde, yeniden girilmeli");
    expect(ib("Kursuz elle döviz")).toBe("maliyet dövizde, kuru girilmemiş");
    expect(ib("Maliyetsiz")).toBe("maliyeti girilmedi");
    expect(maliyetEksikIbaresi({ tur: MALIYET_EKSIK.ISLEM_KALEMI, neden: ISLEM_PB_TANINMAYAN })).toBe("alım / işlem kalemi: para birimi tanınmıyor");
    const sil = M("AK_SIL").kit;
    expect(URETIM_METIN.dokumNedeni(sil[0])).toBe("parça silinmiş ya da yok");
    expect(URETIM_METIN.dokumNedeni({ eksik: true, neden: KIT_EKSIK.MALIYET_YOK })).toBe("maliyeti girilmedi");
    expect(URETIM_METIN.satirAdi(sil.find(r => r.partId === "889"))).toBe("#889");
    expect(URETIM_METIN.satirAdi(sil[0])).toBe("Çöpteki parça");
  });
});

// ── Taramalar ────────────────────────────────────────────────────────────────────────────────────────────────────────
const oku = (f) => fs.readFileSync(f, "utf8");
const kodsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map(l => l.replace(/(^|[^:"'`])\/\/.*$/, "$1")).join("\n");
const src = (d) => fs.readdirSync(d, { recursive: true }).filter(f => /\.(js|jsx)$/.test(f)).map(f => `${d}/${f}`);

describe("Spec 0187: taramalar", () => {
  it("AC-12: tek okuma yolu, parcaMaliyetiVar ve maliyetKaynagi imzası değişmedi", () => {
    const u = oku("src/lib/urunAgaci.js");
    expect(u).toMatch(/export const parcaMaliyetKurus = \(p, tarih, katalog, malzemeKat\) => maliyetCozumu\(p, tarih, katalog, malzemeKat\)\.kurus;/);
    expect(u).toMatch(/export const parcaMaliyetiVar = \(p, tarih, katalog, malzemeKat\) => parcaMaliyetKurus\(p, tarih, katalog, malzemeKat\) != null;/);
    expect(u).toMatch(/export const maliyetKaynagi = \(p, tarih, katalog, malzemeKat\) => \{/);
  });
  it("AC-16: ModelMaliyetleri'nde eksik ve döküm metni yalnız URETIM_METIN'de; kalması gereken altı metin yerinde", () => {
    const s = kodsuz(oku("src/components/maliyet/ModelMaliyetleri.jsx"));
    const bas = s.indexOf("export const URETIM_METIN = {");
    const son = s.indexOf("\n};", bas);
    const disi = s.slice(0, bas) + s.slice(son);
    expect(disi).not.toMatch(/parçanın maliyeti yok|parça silinmiş ya da yok|maliyeti girilmedi|"parcaYok"/);
    expect(disi).toMatch(/URETIM_METIN\.eksikMetni\(m\.eksikKirilim\)/);
    expect(disi).toMatch(/URETIM_METIN\.dokumNedeni\(r\)/);
    for (const kalan of ["ürün ağacı girilmemiş", "Birim maliyet", "(ek maliyet)", "Genel gider payı"]) expect(disi).toContain(kalan);
  });
  it("AC-27 / R4/6: components altında neden türü karşılaştırılmaz ve kova değerleri yazılmaz", () => {
    // "malzeme" aynı zamanda kalem türünün değeridir (`KALEM_TUR.MALZEME`); dize taraması onu ayırt edemez, karşılaştırma desenini yukarıdaki satır arar.
    const kovalar = Object.values(MALIYET_EKSIK).filter(v => v !== MALIYET_EKSIK.MALZEME).map(v => `"${v}"`);
    for (const f of src("src/components")) {
      const s = kodsuz(oku(f));
      expect(s, f).not.toMatch(/nedenDetay\??\.tur|MALIYET_EKSIK\./);
      for (const k of kovalar) expect(s.includes(k), `${f} ${k}`).toBe(false);
    }
  });
  it("R11 / X3: parça silme yolu kit satırlarına dokunmaz (PartManager defaultParcalar yazmaz)", () => {
    const s = kodsuz(oku("src/components/PartManager.jsx"));
    expect(s).not.toMatch(/defaultParcalar\s*:\s*\(?[a-z]*\.?defaultParcalar[^)]*\)?\.filter/);
  });
  it("AC-23: 0163'ün kit çözücüsü dokunulmadı (gövdesi spec öncesi 3956b25a ile birebir); 0163 testinde yalnız tüketici listesi değişti", async () => {
    const { createHash } = await import("node:crypto");
    const u = oku("src/lib/urunAgaci.js");
    const a = u.indexOf("export const kitCozucuKur");
    expect(createHash("sha256").update(u.slice(a, u.indexOf("\n};", a) + 3)).digest("hex")).toBe("1eef547f5f93d859e31a2b331a3a43b7204536f1e0d54b3fd0c8e6c853f2765e");
    expect(oku("tests/kit-yetim-0163.test.js")).toMatch(/Spec 0187 ile \(R8\): model formunun ölü satır rozeti de aynı çözücüyü çağırır\./);
    expect(oku("specs/done/0187-maliyet-eksiginin-nedeni.md")).toMatch(/\*\*AC-23\.\*\* 0163'ün kit çözücüsü \(`kitCozucuKur`\) dokunulmadan kalır/);
  });
  it("AC-22: yeni veri alanı, bölüm, izin, sunucu eşlemesi ve kilit alanı yok (spec öncesi listelerle birebir)", async () => {
    const olc = await taramaOlc();
    if (process.env.YAZ_0187 === "1") { fs.writeFileSync("tests/fixtures/0187-tarama-once.json", JSON.stringify(olc, null, 1) + "\n"); return; }
    expect(olc).toEqual(JSON.parse(oku("tests/fixtures/0187-tarama-once.json")));
    expect(olc.izin.flatMap(([, ids]) => ids).length).toBeGreaterThan(20); // ölçüm gerçekten izin buldu
  });
});

const taramaOlc = async () => {
  const sa = await import("../electron/serverAuth.cjs");
  const kil = await import("../src/lib/kilitAlanlari.js");
  const izin = await import("../src/components/settings/serverPermissionDefs.js");
  const db = oku("electron/db.cjs");
  return {
    bloklar: [...(sa.BLOB_SECTIONS || sa.default?.BLOB_SECTIONS)].sort(),
    kilit: Object.keys(kil.KILIT_ALANLARI).sort(),
    izin: Object.entries(izin).filter(([k, v]) => /ACTION_GROUPS$/.test(k) && Array.isArray(v)).map(([k, v]) => [k, v.flatMap(g => (g.items || []).map(a => a.id))]).sort(),
    sutunlar: (db.match(/ensureColumns\([^)]*\)/g) || []).length,
    tablolar: (db.match(/CREATE TABLE IF NOT EXISTS \w+/g) || []).sort(),
  };
};
