// Spec 0183: gider kaleminde kapatılan kutu kaydedilir. Motor, arındırıcı ve taramalar.
// Gerçek kaydetme yolunun kriterleri tests/ui/kapatilan-kutu-0183.test.jsx'te, kıyas
// tests/kapatilan-kutu-0183-kiyas.test.js'te.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { giderKalemDogrula, eskiKaydiArindir, turHaritasi, DOVIZ_KALEM_ALANLARI, TEVKIFAT_ALANLARI,
  KISIT_ALANLARI, ATAMA_ANAHTARLARI, KAPSAM_ANAHTARI, kalemKdv, kisitEtkiliMi, kalemTevkifat, kapsamAyOf,
  dovizKalemMi, DAVRANIS } from "../src/lib/gider";
import { DURUMLAR, KIRA_ATAMALI, NORMAL_ATAMALI, BOZUK_KAPSAM, TUR_DEGISEN, turler, tedarikciler } from "./fixtures/0183-veri";

const KOK = path.join(__dirname, "..");
const oku = (p) => fs.readFileSync(path.join(KOK, p), "utf8");
const turMap = turHaritasi(turler);
const sayacliUid = () => { let n = 0; return () => `t${++n}`; };
const dogrula = (ham) => giderKalemDogrula(ham, { turMap, tedarikciler, uid: sayacliUid() });
// Kaydetme yolunun formülü (Giderler.kaydet düzenleme kolu, R4).
const kaydedilen = (eski, ham) => {
  const { hatalar, kayit, silinenAlanlar } = dogrula(ham);
  expect(hatalar).toEqual([]);
  return { govde: { ...eskiKaydiArindir(eski, silinenAlanlar), ...kayit }, silinenAlanlar };
};
const kutusuz = (ham, ek = {}) => ({ ...ham, faturasiz: false, tevkifatli: false, tevkifatPay: "", tevkifatPayda: "",
  kisitliGider: false, indirilebilirOran: "", paraBirimi: "TRY", kur: "", ...ek });
const bul = (ad) => DURUMLAR.find(d => d.ad === ad);

describe("Spec 0183 silinenAlanlar", () => {
  it("AC-14: doğrulayıcının dönüşü silinenAlanlar taşır ve dört kutu kümesi kapıdan bağımsız girer", () => {
    const d = bul("sade");
    const { silinenAlanlar } = dogrula(kutusuz(d.ham));
    for (const a of ["faturasiz", ...DOVIZ_KALEM_ALANLARI, ...TEVKIFAT_ALANLARI, ...KISIT_ALANLARI]) expect(silinenAlanlar).toContain(a);
    // Kira (dört kümenin kapısı kapalı) ve SGK'da da girerler.
    for (const turId of [2, 4]) {
      const ham = turId === 2 ? kutusuz({ ...d.ham, turId, tedarikciId: null, tutar: "20.000", stopajOrani: "20", girisYonu: "brut" })
        : kutusuz({ ...d.ham, turId, tedarikciId: null });
      const r = dogrula(ham);
      expect(r.hatalar).toEqual([]);
      for (const a of ["faturasiz", ...DOVIZ_KALEM_ALANLARI, ...TEVKIFAT_ALANLARI, ...KISIT_ALANLARI]) expect(r.silinenAlanlar).toContain(a);
    }
  });
  it("AC-14: KAPSAM_ANAHTARI yalnız kapı açıkken listeye girer", () => {
    const normal = dogrula(kutusuz(bul("sade").ham));
    expect(normal.silinenAlanlar).toContain(KAPSAM_ANAHTARI);
    const personel = dogrula(bul("personel-kapsamli").ham);
    expect(personel.silinenAlanlar).not.toContain(KAPSAM_ANAHTARI);
    const sgk = dogrula(kutusuz({ ...bul("sade").ham, turId: 4, tedarikciId: null }));
    expect(sgk.silinenAlanlar).not.toContain(KAPSAM_ANAHTARI);
  });
  it("AC-14: kapsamı dolu kalemde anahtar listeye girmez", () => {
    expect(dogrula(bul("kapsamli").ham).silinenAlanlar).not.toContain(KAPSAM_ANAHTARI);
  });
  it("AC-15: ATAMA_ANAHTARLARI kapı açıkken listede yok, kapalıyken listede", () => {
    const normal = dogrula(NORMAL_ATAMALI.ham);
    for (const a of ATAMA_ANAHTARLARI) expect(normal.silinenAlanlar).not.toContain(a);
    const kira = dogrula(KIRA_ATAMALI.ham);
    for (const a of ATAMA_ANAHTARLARI) expect(kira.silinenAlanlar).toContain(a);
  });
  it("AC-14: işaretli kutunun alanları listeye girmez", () => {
    expect(dogrula(bul("faturasiz").ham).silinenAlanlar).not.toContain("faturasiz");
    expect(dogrula(bul("tevkifatli").ham).silinenAlanlar).not.toContain("tevkifatli");
    expect(dogrula(bul("kisitli").ham).silinenAlanlar).not.toContain("kisitliGider");
    const doviz = dogrula(bul("dovizli").ham).silinenAlanlar;
    for (const a of DOVIZ_KALEM_ALANLARI) expect(doviz).not.toContain(a);
  });
  it("R1/4: liste hatalı çağrıda da döner", () => {
    const r = giderKalemDogrula({ ...bul("sade").ham, tutar: "" }, { turMap, tedarikciler });
    expect(r.hatalar.length).toBeGreaterThan(0);
    expect(r.kayit).toBe(null);
    expect(Array.isArray(r.silinenAlanlar)).toBe(true);
  });
});

describe("Spec 0183 kaydedilen gövde", () => {
  it("AC-1, AC-2: faturasız kutusu kaldırılınca bayrak gövdede yok ve KDV hesaplanır", () => {
    const d = bul("faturasiz");
    const { govde } = kaydedilen(d.eski, { ...d.ham, faturasiz: false });
    expect("faturasiz" in govde).toBe(false);
    expect(govde.kdvOrani).toBe(20);
    expect(kalemKdv(govde, DAVRANIS.NORMAL)).toBe(200);
  });
  it("AC-4: kısıt kutusu kaldırılınca iki alan gövdede yok", () => {
    const d = bul("kisitli");
    const { govde } = kaydedilen(d.eski, { ...d.ham, kisitliGider: false, indirilebilirOran: "" });
    for (const a of KISIT_ALANLARI) expect(a in govde).toBe(false);
    expect(kisitEtkiliMi(govde, DAVRANIS.NORMAL)).toBe(false);
  });
  it("AC-5: tevkifat kutusu kaldırılınca üç alan gövdede yok ve tevkifat sıfır", () => {
    const d = bul("tevkifatli");
    const { govde } = kaydedilen(d.eski, { ...d.ham, tevkifatli: false, tevkifatPay: "", tevkifatPayda: "" });
    for (const a of TEVKIFAT_ALANLARI) expect(a in govde).toBe(false);
    expect(kalemTevkifat(govde, DAVRANIS.NORMAL)).toBe(0);
  });
  it("AC-6: kapsam alanı boşaltılınca anahtar gövdede yok", () => {
    const d = bul("kapsamli");
    const { govde } = kaydedilen(d.eski, { ...d.ham, dagitimAy: "" });
    expect(KAPSAM_ANAHTARI in govde).toBe(false);
    expect(kapsamAyOf(govde, DAVRANIS.NORMAL)).toBe(1);
  });
  it("AC-8: döviz kalem TL'ye çevrilince üç alan gövdede yok", () => {
    const d = bul("dovizli");
    const { govde } = kaydedilen(d.eski, { ...d.ham, paraBirimi: "TRY", kur: "", tutar: "3.450" });
    for (const a of DOVIZ_KALEM_ALANLARI) expect(a in govde).toBe(false);
    expect(dovizKalemMi(govde)).toBe(false);
  });
  it("AC-9: döviz kipi açıkken üç alan bugünkü değerleriyle yazılır", () => {
    const d = bul("dovizli");
    const { govde } = kaydedilen(d.eski, d.ham);
    expect(govde.paraBirimi).toBe("USD");
    expect(govde.dovizTutar).toBe(100);
    expect(govde.kur).toBe(34.5);
  });
  it("AC-10: normal davranışta atama verisi kaydedildikten sonra da durur", () => {
    const { govde } = kaydedilen(NORMAL_ATAMALI.eski, NORMAL_ATAMALI.ham);
    expect(govde.atamaTur).toBe("makina");
    expect(govde.makinaId).toBe(7);
    // Triyaj (bulgu 2), R12: kapı açıkken kardeş anahtar kalıntısı (eski model satırları) da gövdede durur.
    expect(govde.modelSatirlari).toEqual([{ modelAd: "AK100", birimMaliyet: 250, adet: 4 }]);
  });
  it("AC-11: personel kaleminde saklı dagitimAy durur", () => {
    const d = bul("personel-kapsamli");
    const { govde } = kaydedilen(d.eski, d.ham);
    expect(govde[KAPSAM_ANAHTARI]).toBe(6);
  });
  it("AC-24: kira kaleminde atama anahtarları gövdede yok", () => {
    const { govde } = kaydedilen(KIRA_ATAMALI.eski, KIRA_ATAMALI.ham);
    for (const a of ATAMA_ANAHTARLARI) expect(a in govde).toBe(false);
  });
  it("AC-23 / AC-26: kutusu olmayan davranışa çevrilen kalemde bayrak ve döviz kalıntısı düşer", () => {
    const { govde } = kaydedilen(TUR_DEGISEN.eski, TUR_DEGISEN.ham);
    for (const a of ["faturasiz", ...TEVKIFAT_ALANLARI, ...KISIT_ALANLARI, ...DOVIZ_KALEM_ALANLARI]) expect(a in govde).toBe(false);
    expect(dovizKalemMi(govde)).toBe(false);
  });
  it("AC-29: geçersiz saklı kapsam değeri gövdeden düşer", () => {
    const { govde } = kaydedilen(BOZUK_KAPSAM.eski, BOZUK_KAPSAM.ham);
    expect(KAPSAM_ANAHTARI in govde).toBe(false);
    expect(kapsamAyOf(govde, DAVRANIS.NORMAL)).toBe(1);
  });
  it("AC-28: faturasız ve tevkifatlı bayrağı birlikte taşıyan kayıt kaydedilemez", () => {
    const d = bul("faturasiz");
    const ham = { ...d.ham, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 };
    const r = dogrula(ham);
    expect(r.kayit).toBe(null);
    expect(r.hatalar.some(h => h.alan === "tevkifatli")).toBe(true);
    // Kutu kaldırılınca kayıt geçer.
    const temiz = dogrula({ ...ham, faturasiz: false });
    expect(temiz.hatalar).toEqual([]);
  });
});

describe("Spec 0183 arındırıcı", () => {
  it("AC-30: eski kaydın kopyası döner, nesne değişmez", () => {
    const eski = { id: 1, faturasiz: true, tutar: 100 };
    const r = eskiKaydiArindir(eski, ["faturasiz"]);
    expect(r).toEqual({ id: 1, tutar: 100 });
    expect(eski.faturasiz).toBe(true);
    expect(r).not.toBe(eski);
  });
  it("AC-25: boş listede hiçbir alan arındırılmaz", () => {
    const eski = { id: 1, faturasiz: true };
    expect(eskiKaydiArindir(eski, [])).toEqual(eski);
    expect(eskiKaydiArindir(eski)).toEqual(eski);
  });
});

describe("Spec 0183 taramalar", () => {
  const giderler = oku("src/components/Giderler.jsx");
  const form = oku("src/components/GiderForm.jsx");
  it("AC-16: dovizAlanlariSiz kaynakta yok", () => {
    for (const f of ["src/components/Giderler.jsx", "src/components/GiderForm.jsx", "src/lib/gider.js"]) {
      expect(oku(f)).not.toContain("dovizAlanlariSiz");
    }
  });
  it("AC-16, C2/2: gider kaydını eski kayıtla birleştiren tek satır kaydet'in düzenleme kolu ve listeyi kullanır", () => {
    const satirlar = giderler.split("\n").filter(l => /setGiderler\(p => p\.map/.test(l));
    expect(satirlar.length).toBe(2); // düzenleme kolu + çöpe atma damgası
    const birlestiren = satirlar.filter(l => /\.\.\.kayit/.test(l));
    expect(birlestiren.length).toBe(1);
    expect(birlestiren[0]).toContain("eskiKaydiArindir(k, silinenAlanlar)");
    // Çöpe atma yalnız damga yazar.
    expect(satirlar.find(l => !/\.\.\.kayit/.test(l))).toContain("deletedAt: zaman");
  });
  it("AC-16, C2: silinen alanların listesi ve arındırıcı yalnız gider.js'te", () => {
    const yorumsuz = (t) => t.split("\n").filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    // Bileşenler kümeleri döngüyle silmez; tek meşru silme formun geçici `_kdvElle` alanıdır (C2/2).
    const silmeler = (t) => yorumsuz(t).match(/delete [A-Za-z_$][\w$.[\]]*/g) || [];
    expect(silmeler(giderler)).toEqual([]);
    expect(silmeler(form)).toEqual(["delete kayit._kdvElle"]);
    expect(yorumsuz(oku("src/lib/gider.js")).match(/export const eskiKaydiArindir/g).length).toBe(1);
  });
  it("AC-22, C6: silinenler adı yalnız ödeme hareketleri için kullanılır", () => {
    // Doğrulayıcının alanı silinenAlanlar; ödeme planının alanı silinenler. İkisi karışmaz.
    const yorumsuz = (t) => t.split("\n").map(l => l.replace(/\/\/.*$/, "")).join("\n");
    expect(oku("src/lib/gider.js")).toContain("silinenAlanlar");
    expect(/silinenler\b(?!Alanlar)/.test(yorumsuz(oku("src/lib/gider.js")))).toBe(false);
    expect(form).toContain("const [silinenler, setSilinenler]");
    expect(form).toContain("silinenAlanlar");
    expect(giderler).toContain("plan.silinenler");
    expect(giderler).toContain("silinenAlanlar = []");
  });
  it("AC-25: onSave ve kaydet listeyi üçüncü parametreyle taşır (tek çağıran)", () => {
    expect((form.match(/onSave\(kayit, odemeVar \? odemePlani : null, silinenAlanlar\)/g) || []).length).toBe(1);
    expect((form.match(/onSave\(/g) || []).length).toBe(1);
    expect(giderler).toContain("const kaydet = (kayit, odemePlani = null, silinenAlanlar = []) =>");
    expect((giderler.match(/onSave=\{kaydet\}/g) || []).length).toBe(1);
  });
  it("AC-17: tekrarlayan tanım formunun kayıt yolu değişmedi", () => {
    const tanim = oku("src/components/settings/SettingsGiderTanimlari.jsx");
    expect(tanim).toContain("p.map(t => (t.id === kayit.id ? kayit : t))");
    expect(tanim).not.toContain("silinenAlanlar");
  });
  it("AC-20: yeni veri alanı, izin, sunucu kuralı ve kilit alanı yok", () => {
    expect(oku("electron/db.cjs")).not.toContain("silinenAlanlar");
    expect(oku("electron/serverAuth.cjs")).not.toContain("silinenAlanlar");
    expect(oku("src/components/settings/serverPermissionDefs.js")).not.toContain("silinenAlanlar");
    expect(oku("src/lib/kilitAlanlari.js")).not.toContain("silinenAlanlar");
    expect(oku("src/lib/merge.js")).not.toContain("silinenAlanlar");
  });
});
