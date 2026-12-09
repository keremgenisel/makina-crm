// Spec 0178: vergi ödemesi; okuyucu, plan, mahsup, hatırlatıcı, matrah ve kaynak taramaları.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BLOB_SECTIONS } = require("../electron/serverAuth.cjs");
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const IZINLER = () => [...new Set([...oku("src/components/settings/serverPermissionDefs.js").matchAll(/id:\s*"([a-z0-9]+_[a-z0-9_]+)"/g)].map(m => m[1]))].sort();
const TARAMA = "tests/fixtures/0178-tarama-once.json";

describe("Spec 0178 taramalar", () => {
  it("AC-33: yeni veri bölümü, izin ya da sunucu kuralı eklenmedi", () => {
    const simdi = { bolumler: [...BLOB_SECTIONS].sort(), izinler: IZINLER() };
    if (process.env.YAZ_0178) fs.writeFileSync(TARAMA, JSON.stringify(simdi, null, 1));
    expect(simdi).toEqual(JSON.parse(fs.readFileSync(TARAMA, "utf-8")));
    for (const f of ["electron/serverAuth.cjs", "electron/server.cjs"]) expect(oku(f), f).not.toMatch(/vergiDonemId|vergiTaksitId|vergiOdemesi/);
  });
});

// ── Motor ──
import { taksitOdemeleri, taksitDurumu, TAKSIT_DURUMU, donemOdemeliMi } from "../src/lib/vergiTaksit";
import { vergiOdemePlani, vergiOdemeTurleri, onerilenTur, eslemeUyarisi, VERGI_METIN, ODEME_YONTEMLERI_VERGI } from "../src/lib/vergiOdemesi";
import { geciciMahsupKapsami, donemHesabi, donemKaynaklari, MAHSUP_IBARESI, DONEM_TURU, KZ_ESLEME } from "../src/lib/karVergi";
import { vergiTaksitHatirlatmalari } from "../src/lib/vergiHatirlatma";
import { borcOzeti, hesaplaGiderRaporu, turHaritasi } from "../src/lib/gider";
import { acikKalemler } from "../src/lib/acikKalemler";
import { odemeHatirlatmalari } from "../src/lib/odemeHatirlatma";
import { hesapBakiyeleri } from "../src/lib/kasa";
import { giderKasaRaporu } from "../src/lib/giderRaporu";
import { buildMergePlan } from "../src/lib/merge";
import { uid } from "../src/lib/utils";
import * as D from "./fixtures/0178-veri";

const { V, F } = D;
const TURLER = [...F.T, { id: 8, ad: "Vergi (tabloya girmez)", davranis: "normal", karZararSatiri: "yok" }, { id: 9, ad: "Eşlenmemiş", davranis: "normal" }];
const turMap = turHaritasi(TURLER);
const bag = (o = {}) => ({ donem: D.G1, taksitId: "t1", turler: TURLER, turMap, hesaplar: V.HESAPLAR, giderler: V.GIDERLER, hareketler: V.HAREKETLER, yururlukAy: "2026-01", ...o });
const form = (o = {}) => ({ tarih: "2026-05-10", tutar: "4.000", hesapId: 51, yontem: "Havale", turId: 5, aciklama: "", ...o });
const sec = { turler: V.turler, tedarikciler: V.tedarikciler, yururlukAy: "2026-01" };

describe("Spec 0178 A: ödeme planı", () => {
  it("AC-5 / AC-6 / AC-11 / AC-39: plan bir gider kalemi (bağlı, KDV'siz, tedarikçisiz, TL, açıklamalı) ve hesaptan çıkan bir ödeme hareketi üretir", () => {
    const p = vergiOdemePlani(form(), bag({ kalemId: 777 }));
    expect(p.hatalar).toEqual({});
    expect(p.kalem).toMatchObject({ id: 777, tarih: "2026-05-10", turId: 5, tutar: 4000, kdvOrani: 0, vergiDonemId: 11, vergiTaksitId: "t1" });
    expect(p.kalem.tedarikciId ?? null).toBeNull();
    for (const a of ["dovizTutar", "kur", "paraBirimi"]) expect(a in p.kalem, a).toBe(false);
    expect(p.kalem.aciklama).toMatch(/2026 Geçici \(01–03\) · 1\/2\. taksit/);
    expect(p.hareketler).toHaveLength(1);
    expect(p.hareketler[0]).toMatchObject({ tur: "odeme", tutar: 4000, hesapId: 51, yontem: "Havale", giderId: 777, tarih: "2026-05-10" });
    const cikan = (h) => hesapBakiyeleri(V.HESAPLAR, h, {}).get("51").cikanK;
    expect(cikan([...V.HAREKETLER, { ...p.hareketler[0], id: 1 }]) - cikan(V.HAREKETLER)).toBe(400000);
  });
  it("AC-7: doğrulama hatasında kalem de hareket de üretilmez", () => {
    for (const o of [{ hesapId: "" }, { turId: "" }, { tutar: "0" }, { tutar: "99.999" }]) {
      const p = vergiOdemePlani(form(o), bag());
      expect(p.kalem, JSON.stringify(o)).toBeNull();
      expect(p.hareketler).toBeNull();
    }
  });
  it("AC-8 / AC-9 / AC-10 / R4/2: kısmi ödeme; bir taksite birden çok ödeme; kalanı aşan tutar taksit düzeyinde reddedilir", () => {
    const o = D.odemeli(); // t1'e 4.000 ödenmiş (taksit 10.000)
    expect(vergiOdemePlani(form({ tutar: "6.000" }), bag(o)).kalem).not.toBeNull();
    const p = vergiOdemePlani(form({ tutar: "6.000,01" }), bag(o));
    expect(p.hatalar.tutar).toBe(VERGI_METIN.asim(600000));
  });
  it("AC-43: kasa hesabı zorunlu; yalnız açık TL hesap", () => {
    expect(vergiOdemePlani(form({ hesapId: "" }), bag()).hatalar.hesapId).toBe(VERGI_METIN.hesapSec);
    expect(vergiOdemePlani(form({ hesapId: 53 }), bag()).hatalar.hesapId).toBe(VERGI_METIN.hesapTl);
    expect(vergiOdemePlani(form({ hesapId: 54 }), bag()).hatalar.hesapId).toBe(VERGI_METIN.hesapTl);
  });
  it("AC-42 / R21/2: kapanmamış dönemde plan kurulmaz", () => {
    expect(vergiOdemePlani(form(), bag({ donem: { ...D.G1, kapanis: undefined } })).hatalar.genel).toBe(VERGI_METIN.kapanmadi);
    expect(vergiOdemePlani(form(), bag({ taksitId: "t9" })).hatalar.genel).toBe(VERGI_METIN.taksitYok);
  });
  it("AC-40 / R9/2: tür seçicisi yalnız normal davranışlı türler; öteki davranış reddedilir", () => {
    const l = vergiOdemeTurleri(TURLER);
    expect(l.every(t => (t.davranis || "normal") === "normal")).toBe(true);
    expect(l.some(t => t.davranis === "kira" || t.davranis === "personel")).toBe(false);
    expect(vergiOdemePlani(form({ turId: 2 }), bag()).hatalar.turId).toBe(VERGI_METIN.turNormal);
  });
  it("AC-12 / AC-36 / Karar 41: öneri son kullanılan tür, yoksa ilk KKEG eşlemeli tür", () => {
    expect(onerilenTur(TURLER, 9)).toBe(9);
    expect(String(onerilenTur(TURLER, null))).toBe("5");
    expect(onerilenTur([{ id: 1, ad: "X", davranis: "normal" }], null)).toBe("");
  });
  it("AC-13 / AC-14 / AC-15 / AC-36: dört gider satırında ve eşlenmemişte uyarı, KKEG ve tabloya girmezde yok; uyarı engellemez", () => {
    for (const e of [KZ_ESLEME.ALIS, KZ_ESLEME.GENEL_URETIM, KZ_ESLEME.GENEL_YONETIM, KZ_ESLEME.FINANSMAN]) expect(eslemeUyarisi({ karZararSatiri: e }), e).toBeTruthy();
    expect(eslemeUyarisi({})).toBe(VERGI_METIN.eslenmemis);
    expect(eslemeUyarisi({ karZararSatiri: KZ_ESLEME.KKEG })).toBeNull();
    expect(eslemeUyarisi({ karZararSatiri: KZ_ESLEME.YOK })).toBeNull();
    const p = vergiOdemePlani(form({ turId: 9 }), bag());
    expect(p.uyarilar).toContain(VERGI_METIN.eslenmemis);
    expect(p.kalem).not.toBeNull();
  });
  it("AC-41 / R3/3: yürürlük öncesi tarihte uyarı, kayıt engellenmez", () => {
    const p = vergiOdemePlani(form({ tarih: "2025-12-20" }), bag());
    expect(p.uyarilar).toContain(VERGI_METIN.yururluk);
    expect(p.kalem).not.toBeNull();
  });
  it("Karar 38: yöntem listesinde çek ciro ve kendi çek yok", () => {
    expect(ODEME_YONTEMLERI_VERGI.some(y => /ciro|kendi/i.test(y))).toBe(false);
  });
  it("AC-32 / C8: plan donmuş dönemi değiştirmez", () => {
    const once = JSON.stringify(D.G1);
    vergiOdemePlani(form(), bag());
    expect(JSON.stringify(D.G1)).toBe(once);
  });
});

describe("Spec 0178 C: okuyucu ve durum", () => {
  const ode = (giderler, hareketler) => taksitOdemeleri(giderler, hareketler);
  it("AC-17 / AC-21 / AC-22: ödenen tutar bağlı kalemlerin ödemelerinden; kısmi durum, kalan ve tarihler", () => {
    const o = D.odemeli();
    const d = taksitDurumu(ode(o.giderler, o.hareketler), 11, D.G1.kapanis.taksitler[0]);
    expect(d).toMatchObject({ odenenK: 400000, kalanK: 600000, durum: TAKSIT_DURUMU.KISMEN, tarihler: ["2026-05-10"] });
    expect(taksitDurumu(ode(o.giderler, o.hareketler), 11, D.G1.kapanis.taksitler[1]).durum).toBe(TAKSIT_DURUMU.ODENMEDI);
    const tam = ode([...o.giderler, { ...D.K_VO, id: 9002 }], [...o.hareketler, { ...D.H_VO, id: 9102, giderId: 9002, tutar: 6000, tarih: "2026-05-20" }]);
    expect(taksitDurumu(tam, 11, D.G1.kapanis.taksitler[0])).toMatchObject({ durum: TAKSIT_DURUMU.ODENDI, kalanK: 0, tarihler: ["2026-05-10", "2026-05-20"] });
  });
  it("AC-19 / R14/2: çöpteki kalemin hareketi de sayılmaz", () => {
    const o = D.odemeli();
    const r = ode(o.giderler.map(k => (k.id === 9001 ? { ...k, deletedAt: "z" } : k)), o.hareketler);
    expect(taksitDurumu(r, 11, D.G1.kapanis.taksitler[0]).odenenK).toBe(0);
  });
  it("AC-20: ödeme hareketi silinince (çöpte ya da yok) kalan artar", () => {
    const o = D.odemeli();
    expect(taksitDurumu(ode(o.giderler, o.hareketler.map(h => (h.id === 9101 ? { ...h, deletedAt: "z" } : h))), 11, D.G1.kapanis.taksitler[0]).kalanK).toBe(1000000);
    expect(taksitDurumu(ode(o.giderler, V.HAREKETLER), 11, D.G1.kapanis.taksitler[0]).kalanK).toBe(1000000);
  });
  it("AC-37 / Karar 33: vergi bağlı kalem borç özetinde, açık kalemlerde ve gider hatırlatıcısında yok (ödemesi silinse de)", () => {
    const giderler = [...V.GIDERLER, { ...D.K_VO, tarih: "2026-09-20" }];
    const ids = (x) => JSON.stringify(x);
    for (const hareketler of [[...V.HAREKETLER, { ...D.H_VO, tarih: "2026-09-20" }], V.HAREKETLER]) {
      expect(ids(borcOzeti(giderler, sec, "2026-10-01"))).toBe(ids(borcOzeti(V.GIDERLER, sec, "2026-10-01")));
      expect(ids(acikKalemler(giderler, sec, "2026-10-01"))).toBe(ids(acikKalemler(V.GIDERLER, sec, "2026-10-01")));
      expect(ids(odemeHatirlatmalari(giderler, { ...sec, esikGun: 7 }, "2026-10-01"))).toBe(ids(odemeHatirlatmalari(V.GIDERLER, { ...sec, esikGun: 7 }, "2026-10-01")));
    }
  });
  it("AC-35 / Karar 36: hatırlatıcı aynı okuyucudan; tam ödenen düşer, kısmen ödenen kalanıyla kalır", () => {
    const o = D.odemeli();
    const r = vergiTaksitHatirlatmalari([D.G1], { esikGun: 7, odeme: ode(o.giderler, o.hareketler) }, "2026-06-10");
    expect(r.gecmis.find(x => x.taksitId === "t1").tutarK).toBe(600000);
    const tam = ode([...o.giderler, { ...D.K_VO, id: 9002 }], [...o.hareketler, { ...D.H_VO, id: 9102, giderId: 9002, tutar: 6000 }]);
    expect(vergiTaksitHatirlatmalari([D.G1], { esikGun: 7, odeme: tam }, "2026-06-10").gecmis.map(x => x.taksitId)).not.toContain("t1");
  });
  it("Karar 35: bağlı ödemesi olan dönem yeniden açılamaz (canlı kalem varken)", () => {
    expect(donemOdemeliMi([D.K_VO], 11)).toBe(true);
    expect(donemOdemeliMi([{ ...D.K_VO, deletedAt: "z" }], 11)).toBe(false);
  });
});

describe("Spec 0178 E: mahsup ve matrah", () => {
  it("AC-28 / Karar 37 / R23/2: yıllık mahsup bağlı kalemin ödemesinden, taksit tutarıyla sınırlı; ibare gider kaleminden der", () => {
    const o = D.odemeli();
    expect(geciciMahsupKapsami(D.YILLIK, D.DONEMLER, taksitOdemeleri(o.giderler, o.hareketler)).oneriK).toBe(400000);
    expect(geciciMahsupKapsami(D.YILLIK, D.DONEMLER, null).oneriK).toBe(0);
    expect(MAHSUP_IBARESI[DONEM_TURU.YILLIK]).toMatch(/ödenmiş vergisi \(gider kaleminden\)/);
  });
  it("AC-29: geçici dönemler arası mahsup tahakkukla (ödeme olmasa da)", () => {
    const g2 = { id: 12, tur: DONEM_TURU.GECICI, baslangicAy: "2026-01", bitisAy: "2026-06" };
    expect(geciciMahsupKapsami(g2, [D.G1, g2], null).oneriK).toBe(1234000);
  });
  it("AC-16: KKEG ya da tabloya girmez eşlemesinde vergi ödemesi matrahı değiştirmez", () => {
    // Kullanıcı KKEG önerisini kullanır (spec 0167 Karar 34: KKEG eşlemeli türün tutarı öneriye akar, "Öneriyi kullan").
    const matrah = (giderler) => {
      const veri = { ...F.VERI, giderler };
      const c = (d) => F.ctx(d, { kaynak: donemKaynaklari(d, veri), turler: TURLER });
      const oneri = donemHesabi(D.YILLIK, c(D.YILLIK)).tablo.kkegOneriK;
      const d = { ...D.YILLIK, girdiler: { mali: { kkeg: String(oneri / 100).replace(".", ",") } } };
      return donemHesabi(d, c(d)).matrah.matrahK;
    };
    const veriTurlu = (turId) => [...V.GIDERLER, { ...D.K_VO, turId }];
    const once = matrah(V.GIDERLER);
    expect(matrah(veriTurlu(5))).toBe(once); // KKEG: gider tarafında düşer, KKEG düzeltmesiyle geri eklenir
    expect(matrah(veriTurlu(8))).toBe(once); // tabloya girmez
  });
  it("AC-27: kalem gider dönem raporunda ve aylık gider ve kasa raporunda bugünkü kurallarla", () => {
    const o = D.odemeli();
    const r = hesaplaGiderRaporu({ giderler: o.giderler, turler: V.turler, tedarikciler: V.tedarikciler, yururlukAy: "2026-01" }, { baslangic: "2026-05-01", bitis: "2026-05-31" });
    expect(r.kalemler.some(k => k.id === 9001)).toBe(true);
    const kr = giderKasaRaporu({ ...V.raporGirdisi(), giderler: o.giderler, hareketler: o.hareketler }, "2026-05");
    expect(JSON.stringify(kr)).toMatch(/2026 Geçici \(01–03\) · 1\/2\. taksit/);
  });
});

describe("Spec 0178 birleştirme ve taramalar", () => {
  it("C10: birleştirmede kalemin dönem bağı yeniden atanan dönem kimliğini izler", () => {
    const did = uid(); // bu oturumda üretilmiş kimlik (birleştirme yalnız onu yeniden atar)
    const server = { vergiDonemleri: [{ id: did, tur: "gecici", baslangicAy: "2025-01", bitisAy: "2025-03" }], giderler: [] };
    const yerel = { vergiDonemleri: [{ id: did, tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03" }], giderler: [{ ...D.K_VO, vergiDonemId: did }] };
    const plan = buildMergePlan(yerel, server);
    const d = plan.adds.vergiDonemleri[0], k = plan.adds.giderler[0];
    expect(d.id).not.toBe(did);
    expect(String(k.vergiDonemId)).toBe(String(d.id));
    expect(k.vergiTaksitId).toBe("t1");
  });
  it("AC-18 / AC-23 / C3: ekranlarda `taksitOdemeleri` alanı ve taksit ödemesi toplayan kod yok; tek okuyucu adıyla", () => {
    const ekran = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? ekran(`${d}/${e.name}`) : /\.jsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
    for (const f of ekran("src/components")) {
      const s = yorumsuz(oku(f));
      expect(s, f).not.toMatch(/\.taksitOdemeleri\b|taksitOdemeleri:/);
      expect(s, f).not.toMatch(/\.vergiTaksitId\b/);
    }
    expect(yorumsuz(oku("src/lib/vergiTaksit.js"))).toMatch(/export const taksitOdemeleri/);
    for (const f of ["src/lib/karVergi.js", "src/lib/vergiHatirlatma.js"]) expect(yorumsuz(oku(f)), f).not.toMatch(/\.taksitOdemeleri\b/);
    expect(oku("electron/db.cjs")).not.toMatch(/doluNesne\(d\.taksitOdemeleri\)/);
  });
  it("C2 / R7/2: tek yazma ve doğrulama yolu (odemeGirisiHazirla, odemeGirisiYaz); ikinci ödeme mekanizması yok", () => {
    expect(yorumsuz(oku("src/lib/vergiOdemesi.js"))).toMatch(/odemeGirisiHazirla\(/);
    const kv = yorumsuz(oku("src/components/karvergi/KarVergi.jsx"));
    expect(kv).toMatch(/odemeGirisiYaz\(/);
    expect(kv).not.toMatch(/setHesapHareketleri\(\s*p\s*=>/);
  });
});

describe("Spec 0178 triyaj (bulgu 4): taksidi aşan ödeme kırpılır", () => {
  it("Karar 37: taksit tutarını aşan ödeme mahsubu ve hatırlatıcıyı şişirmez", () => {
    const o = D.odemeli(); // t1'e 4.000 ödenmiş
    const fazla = taksitOdemeleri([...o.giderler, { ...D.K_VO, id: 9003, tutar: 8000 }], [...o.hareketler, { ...D.H_VO, id: 9103, giderId: 9003, tutar: 8000 }]);
    expect(taksitDurumu(fazla, 11, D.G1.kapanis.taksitler[0])).toMatchObject({ odenenK: 1000000, kalanK: 0, durum: TAKSIT_DURUMU.ODENDI });
    expect(geciciMahsupKapsami(D.YILLIK, D.DONEMLER, fazla).oneriK).toBe(1000000); // 12.000 değil, taksidin 10.000'i
    const r = vergiTaksitHatirlatmalari([D.G1], { esikGun: 7, odeme: fazla }, "2026-06-10");
    expect([...r.gecmis, ...r.yaklasan].map(x => x.taksitId)).toEqual(["t2"]);
    expect([...r.gecmis, ...r.yaklasan].reduce((a, x) => a + x.tutarK, 0)).toBe(234000);
  });
});
