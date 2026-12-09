// Spec 0167: Kâr ve Vergi saf motoru (karVergi.js), hatırlatıcı (vergiHatirlatma.js), rapor kurucusu ve kaynak taramaları.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  oranTablosuSec, tabloDogrula, vergiAyariYaz, vergiTablolari, donemDogrula, donemAdi, donemAylari, yillikBagi, donemKaynaklari, donemHesabi,
  karZararTablosu, matrahHesapla, vergiHesapla, sahisVergisi, taksitDagit, geciciMahsupOnerisi, kapanisGoruntusu, kapatmaNedeni, kapatilabilirMi,
  serbestSatirDogrula, karsilastirmaSec, ozetOf, eslemeOnerisi, eslenebilirMi, KZ_SATIR, KZ_ESLEME, DONEM_TURU, TARAF, ORAN_HATASI, AY_HATASI,
  AY_SIRA_HATASI, AY_UZUN_HATASI, DONEM_AD_HATASI, SERBEST_AD_HATASI, SERBEST_AD_UZUN, SERBEST_SAYI_HATASI, TAKSIT_SAYI_HATASI, KZ_METIN, KARSILASTIRMA_MAX,
  DONEM_TUR_HATASI, TABLO_TARIH_HATASI, GECERSIZ_GIRDI_NEDENI, KAPATMA_ONAYI, girdiHatasiVar,
} from "../src/lib/karVergi";
import { vergiTaksitHatirlatmalari } from "../src/lib/vergiHatirlatma";
import { karVergiRaporuHtml } from "../src/lib/karVergiRaporu";
import { taksitOdemeleri } from "../src/lib/vergiTaksit";
// spec 0178 ile: ödenmişlik dönem kaydındaki işaretten değil, bağlı gider kaleminin ödemesinden (tek okuyucu).
const vergiOdendi = (donemId, taksitId, tutar, tarih = "2026-05-17") => taksitOdemeleri(
  [{ id: `vk-${donemId}-${taksitId}`, tarih, turId: 5, tutar, vergiDonemId: donemId, vergiTaksitId: taksitId }],
  [{ id: `vh-${donemId}-${taksitId}`, tur: "odeme", tarih, tutar, giderId: `vk-${donemId}-${taksitId}`, hesapId: 51 }]);

import { kurus, hesaplaGiderRaporu } from "../src/lib/gider";
import { VERGI_REJIMI } from "../src/lib/firmaKimligi";
import { satisVeri, satisSecenek, GIDERLER, HAREKETLER, turler, tedarikciler, AD } from "./fixtures/0167-veri";

const KOK = path.resolve(__dirname, "..");
const oku = (d) => readFileSync(path.join(KOK, d), "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const dosyalar = (kok) => readdirSync(path.join(KOK, kok)).flatMap(ad => {
  const t = path.join(kok, ad);
  if (statSync(path.join(KOK, t)).isDirectory()) return ad === "map" ? [] : dosyalar(t);
  return /\.(js|jsx|cjs|mjs)$/.test(ad) ? [t] : [];
});
const SRC = dosyalar("src");

// Eşlenmiş türler (Karar 35, 36): hammadde alış, kira ve akaryakıt genel yönetim, vergi KKEG, banka finansman; muhtelif eşlenmez.
const T = turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
const VERI = { satisVeri, satisSecenek, giderler: GIDERLER, turler: T, tedarikciler, yururlukAy: "2026-01", hareketler: HAREKETLER };
const SAHIS = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }, { from: "2027-01-01", unvan: "Altuntaş Ltd. Şti.", tur: "ltd" }] };
const AYAR = { tablolar: [
  // spec 0177 ile: geçici dönem oranını kendi alanından okur (bugünkü ilk dilim oranı 15 girildi).
  { from: "2026-01-01", sahis: [{ ustSinir: 100000, oran: 15 }, { ustSinir: 300000, oran: 20 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25, ihracat: 20, uretim: 24, asgari: 10 }, geciciOran: 15 },
] };
const YILLIK = { id: 1, tur: DONEM_TURU.YILLIK, baslangicAy: "2026-01", bitisAy: "2026-12" };
const ctx = (d, o = {}) => ({ kaynak: donemKaynaklari(d, VERI), turler: T, factory: SAHIS, vergiAyarlari: AYAR, donemler: [d], bugun: "2027-01-10", ...o });

describe("Spec 0167 A: vergi ayarları (R1–R7)", () => {
  it("AC-1 / AC-2 / AC-6: şahıs dilimleri ve kurum oranları girilir; dilimler üst sınıra göre sıralanır, son dilim boş", () => {
    const v = tabloDogrula({ from: "2026-01-01", sahis: [{ ustSinir: "", oran: "27" }, { ustSinir: "100.000", oran: "15" }, { ustSinir: "300000", oran: "20" }], kurum: { genel: "25", ihracat: "20", uretim: "24", asgari: "10" } });
    expect(v.hata).toBeNull();
    expect(v.tablo.sahis).toEqual([{ ustSinir: 100000, oran: 15 }, { ustSinir: 300000, oran: 20 }, { ustSinir: null, oran: 27 }]);
    expect(v.tablo.kurum).toEqual({ genel: 25, ihracat: 20, uretim: 24, asgari: 10 });
  });
  it("AC-3: aynı başlangıçta iki tablo bulunamaz; geçersiz tarih reddedilir", () => {
    expect(tabloDogrula({ from: "2026-01-01", sahis: [], kurum: {} }, AYAR.tablolar).hata.from).toMatch(/zaten var/);
    expect(tabloDogrula({ from: "2026-01-01", sahis: [], kurum: {} }, AYAR.tablolar, "2026-01-01").hata).toBeNull();
    expect(tabloDogrula({ from: "2026-02-30", sahis: [], kurum: {} }).hata.from).toBe(TABLO_TARIH_HATASI);
  });
  it("AC-4 / AC-8: hiç tablo yoksa vergi hesaplanmaz ve nedeni yazılır; ayar boşalınca undefined", () => {
    expect(oranTablosuSec(undefined, "2026-12-31")).toEqual({ tablo: null, neden: KZ_METIN.oranYok });
    expect(vergiAyariYaz(AYAR, { haricFrom: "2026-01-01" })).toBeUndefined();
    const h = donemHesabi(YILLIK, ctx(YILLIK, { vergiAyarlari: undefined }));
    expect(h.vergi).toBeNull();
    expect(h.vergiNeden).toBe(KZ_METIN.oranYok);
  });
  it("AC-5: 0–100 dışındaki oran reddedilir", () => {
    for (const o of ["-1", "100,5", "abc"]) expect(tabloDogrula({ from: "2026-01-01", sahis: [{ ustSinir: "", oran: o }], kurum: {} }).hata["sahis.0.oran"], o).toBe(ORAN_HATASI);
    expect(tabloDogrula({ from: "2026-01-01", sahis: [], kurum: { genel: "101" } }).hata["kurum.genel"]).toBe(ORAN_HATASI);
    expect(tabloDogrula({ from: "2026-01-01", sahis: [{ ustSinir: "", oran: "0" }], kurum: { genel: "100" } }).hata).toBeNull();
  });
  it("AC-64 / R4/2: üç dal: en geç uygun tablo; ilk tablodan önceki tarih tablo vermez (emsalin 'ilk dönem' dalı yok)", () => {
    const a = { tablolar: [{ from: "2027-01-01", sahis: [], kurum: { genel: 25 } }, { from: "2026-01-01", sahis: [], kurum: { genel: 20 } }] };
    expect(oranTablosuSec(a, "2026-12-31").tablo.kurum.genel).toBe(20);
    expect(oranTablosuSec(a, "2027-12-31").tablo.kurum.genel).toBe(25);
    const once = oranTablosuSec(a, "2025-12-31");
    expect(once.tablo).toBeNull();
    expect(once.neden).toBe(KZ_METIN.oranOnce("2025-12-31"));
    expect(vergiTablolari(a).map(t => t.from)).toEqual(["2026-01-01", "2027-01-01"]);
  });
  it("AC-7 / AC-13 / AC-63: tür bitiş ayının son günüyle; 2026 şahıs, 2027 kurum (Ltd ile A.Ş. aynı kurum tablosu); iki türe yayılan dönem uyarılır", () => {
    const d26 = YILLIK, d27 = { id: 2, tur: DONEM_TURU.YILLIK, baslangicAy: "2027-01", bitisAy: "2027-12" };
    expect(donemHesabi(d26, ctx(d26)).kimlik.rejim).toBe(VERGI_REJIMI.SAHIS);
    expect(donemHesabi(d27, ctx(d27)).kimlik.rejim).toBe(VERGI_REJIMI.KURUM);
    const as = { ...SAHIS, kimlikGecmisi: [...SAHIS.kimlikGecmisi.slice(0, 1), { from: "2027-01-01", unvan: "A.Ş.", tur: "as" }] };
    expect(donemHesabi(d27, ctx(d27, { factory: as })).kimlik.rejim).toBe(VERGI_REJIMI.KURUM);
    const yayilan = { id: 3, tur: DONEM_TURU.GECICI, baslangicAy: "2026-11", bitisAy: "2027-01" };
    const h = donemHesabi(yayilan, ctx(yayilan));
    expect(h.kimlik.ikiKimlik).toBe(true);
    expect(h.kimlik.rejim).toBe(VERGI_REJIMI.KURUM);
    expect(donemHesabi(d26, ctx(d26)).kimlik.ikiKimlik).toBe(false);
  });
  it("AC-42 / R32: şirket türü girilmemişse tablo yok ve Vergi Ayarları adreslenir", () => {
    const h = donemHesabi(YILLIK, ctx(YILLIK, { factory: { name: "X" } }));
    expect(h.turYok).toBe(true);
    expect(h.vergiNeden).toBe(KZ_METIN.turYok);
    expect(KZ_METIN.turYok).toMatch(/Vergi Ayarları/);
  });
});

describe("Spec 0167 B: dönem kaydı (R8–R12)", () => {
  it("AC-9 / AC-70: dönem eklenir; ad boşsa türden üretilir, 60 karakteri aşamaz", () => {
    const v = donemDogrula({ tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", ad: "  " }, []);
    expect(v.kayit).toEqual({ tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12" });
    expect(donemAdi(v.kayit)).toBe("2026 Yıllık");
    expect(donemAdi({ tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03" })).toBe("2026 Geçici (01–03)");
    expect(donemDogrula({ tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", ad: "a".repeat(61) }, []).hata.ad).toBe(DONEM_AD_HATASI);
    expect(donemDogrula({ tur: "x", baslangicAy: "2026-01", bitisAy: "2026-12" }, []).hata.tur).toBe(DONEM_TUR_HATASI);
  });
  it("AC-72: başlangıç bitişten sonra, on iki ayı aşan ya da takvimde olmayan ay reddedilir", () => {
    expect(donemDogrula({ tur: "yillik", baslangicAy: "2026-13", bitisAy: "2026-12" }, []).hata.baslangicAy).toBe(AY_HATASI);
    expect(donemDogrula({ tur: "yillik", baslangicAy: "2026-06", bitisAy: "2026-05" }, []).hata.bitisAy).toBe(AY_SIRA_HATASI);
    expect(donemDogrula({ tur: "yillik", baslangicAy: "2026-01", bitisAy: "2027-01" }, []).hata.bitisAy).toBe(AY_UZUN_HATASI);
    expect(donemAylari({ baslangicAy: "2026-11", bitisAy: "2027-02" })).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
  it("AC-72: taksit vadesi ortak doğrulayıcıdan; geçmiş tarihli vade kabul edilir", () => {
    const t = taksitDagit(100000, { sayi: 2, vadeler: ["2020-03-31", "2026-02-30"] });
    expect(t.taksitler[0].vadeHata).toBeNull();
    expect(t.taksitler[1].vadeHata).toMatch(/takvimde/);
  });
  it("AC-65: aynı türden iki dönem aynı ayı paylaşamaz; geçici ile yıllık çakışabilir ve bağ kurulur", () => {
    const l = [YILLIK, { id: 9, tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03" }];
    expect(donemDogrula({ tur: "yillik", baslangicAy: "2026-06", bitisAy: "2027-05" }, l).hata.bitisAy).toMatch(/çakışıyor/);
    // spec 0175 ile (R22): geçicide yalnız aynı bitiş ayı reddedilir; örtüşen farklı bitişli geçici dönem kaydedilir.
    expect(donemDogrula({ tur: "gecici", baslangicAy: "2026-02", bitisAy: "2026-03" }, l).hata.bitisAy).toMatch(/çakışıyor/);
    expect(donemDogrula({ tur: "gecici", baslangicAy: "2026-03", bitisAy: "2026-05" }, l).hata).toBeNull();
    expect(donemDogrula({ tur: "gecici", baslangicAy: "2026-04", bitisAy: "2026-06" }, l).hata).toBeNull();
    expect(yillikBagi(l[1], l)).toBe(YILLIK);
  });
  it("AC-73: bitiş ayı bitmeden dönem kapatılamaz ve nedeni yazılır", () => {
    expect(kapatilabilirMi(YILLIK, "2026-12-31")).toBe(KZ_METIN.kapanmadi("2026-12-31"));
    expect(kapatilabilirMi(YILLIK, "2027-01-01")).toBeNull();
  });
  it("AC-10 / AC-11 / AC-67 / AC-68: kapanışta tür, oran tablosu ve bütün rakamlar donar; canlı veri değişse de rakamlar aynı, sapma uyarılır", () => {
    const d = { ...YILLIK, girdiler: { taksit: { sayi: 2, vadeler: ["2027-03-31", "2027-07-31"] } } };
    const h = donemHesabi(d, ctx(d));
    const kap = kapanisGoruntusu(d, h, "2027-01-10");
    expect(kap).toMatchObject({ kapanisGunu: "2027-01-10", tur: "sahis", rejim: "sahis", karK: h.tablo.karK, matrahK: h.matrah.matrahK, odenecekK: h.odenecekK });
    expect(kap.oranTablosu).toEqual(AYAR.tablolar[0]);
    expect(kap.taksitler).toHaveLength(2);
    const donmus = { ...d, kapanis: JSON.parse(JSON.stringify(kap)) };
    // Canlı veri değişir: bir gider kalemi daha ve oran tablosu silinir.
    const veri2 = { ...VERI, giderler: [...GIDERLER, { id: 999, tarih: "2026-06-01", turId: 1, tutar: 50000, kdvOrani: 0, taksitler: [], modelSatirlari: [] }] };
    const h2 = donemHesabi(donmus, { ...ctx(donmus), kaynak: donemKaynaklari(donmus, veri2), vergiAyarlari: undefined });
    expect(h2.donmus).toBe(true);
    expect(ozetOf(h2)).toEqual({ karK: kap.karK, matrahK: kap.matrahK, odenecekK: kap.odenecekK });
    expect(h2.sapma.map(s => s.id)).toEqual([KZ_SATIR.ALIS]);
    expect(h2.sapma[0].canliK - h2.sapma[0].donmusK).toBe(kurus(50000));
  });
  it("AC-12: yeniden açılınca (kapanış alanı yok) güncel ayar ve veriyle hesaplanır", () => {
    const d = { ...YILLIK };
    const a = donemHesabi(d, ctx(d));
    const b = donemHesabi(d, ctx(d, { vergiAyarlari: { tablolar: [{ ...AYAR.tablolar[0], sahis: [{ ustSinir: null, oran: 10 }] }] } }));
    expect(b.donmus).toBe(false);
    expect(b.vergi.hesaplananK).not.toBe(a.vergi.hesaplananK);
  });
});

describe("Spec 0167 C: kâr zarar tablosu (R13–R19)", () => {
  const h = donemHesabi(YILLIK, ctx(YILLIK));
  const s = (id, hh = h) => hh.tablo.satirlar.find(x => x.id === id);
  it("AC-19 / AC-20 / AC-21: gider satırları eşlemeye göre toplanır", () => {
    expect(s(KZ_SATIR.ALIS).tutarK).toBe(kurus(10000 + 1000 + 999 + 2000 + 3000 + 4000)); // hammadde 2026: K1, K3, K5, K6, K7, K8
    expect(s(KZ_SATIR.FINANSMAN).tutarK).toBe(kurus(350));
    expect(s(KZ_SATIR.GENEL_URETIM).tutarK).toBe(0);
    const T2 = T.map(t => (t.id === 6 ? { ...t, karZararSatiri: "genelUretim" } : t));
    const h2 = donemHesabi(YILLIK, { ...ctx(YILLIK), turler: T2 });
    expect(s(KZ_SATIR.GENEL_URETIM, h2).tutarK).toBe(kurus(350));
    expect(s(KZ_SATIR.FINANSMAN, h2).tutarK).toBe(0);
  });
  it("AC-22: eşlenmemiş tür hiçbir satıra girmez ve sayısı yazılır", () => {
    expect(h.tablo.eslesmemisTurSayisi).toBe(1);
    const toplamGider = h.tablo.satirlar.filter(x => x.taraf === TARAF.GIDER).reduce((a, x) => a + x.tutarK, 0);
    expect(toplamGider).toBe(h.tablo.giderToplamK);
  });
  it("AC-23 / Karar 35: eşleme rolden bağımsız; rol değişince tablo satırı değişmez, rol yalnız öneri", () => {
    const T2 = T.map(t => (t.id === 1 ? { ...t, maliyetRolu: "genel" } : t));
    const h2 = donemHesabi(YILLIK, { ...ctx(YILLIK), turler: T2 });
    expect(s(KZ_SATIR.ALIS, h2).tutarK).toBe(s(KZ_SATIR.ALIS).tutarK);
    expect(eslemeOnerisi({ maliyetRolu: "urunAgaci" })).toBe(KZ_ESLEME.ALIS);
    expect(eslemeOnerisi({ maliyetRolu: "urunAgaci", karZararSatiri: "genelUretim" })).toBeNull();
    expect(eslemeOnerisi({ maliyetRolu: "genel" })).toBeNull();
    const rolluEsmesiz = T.map(t => (t.id === 1 ? { id: 1, ad: "Hammadde", davranis: "normal", maliyetRolu: "urunAgaci" } : t));
    expect(s(KZ_SATIR.ALIS, donemHesabi(YILLIK, { ...ctx(YILLIK), turler: rolluEsmesiz })).tutarK).toBe(0);
  });
  it("Karar 36: personel türü eşlenmez; işçi ücretleri satırı yalnız resmi kısım (elden bilgi satırı)", () => {
    expect(eslenebilirMi({ davranis: "personel" })).toBe(false);
    expect(eslenebilirMi({ davranis: "sgk" })).toBe(true);
    expect(s(KZ_SATIR.ISCI).tutarK).toBe(kurus(31111 + 2345 + 28888));
    expect(h.tablo.bilgi.eldenK).toBe(kurus(17777 + 4444 + 1111 + 999));
  });
  it("AC-24 / Karar 38: kambiyo iki otomatik satırda, tarafı sabit", () => {
    expect(s(KZ_SATIR.KAMBIYO_KAR)).toMatchObject({ taraf: TARAF.GELIR, tutarK: 20000 });
    expect(s(KZ_SATIR.KAMBIYO_ZARAR)).toMatchObject({ taraf: TARAF.GIDER, tutarK: 10000 });
  });
  it("AC-62 / Karar 34: KKEG türü gider tarafında kendi satırında; aynı tutar KKEG önerisine (kısıtlı kalem KKEG'iyle) akar", () => {
    expect(s(KZ_SATIR.KKEG_GIDER)).toMatchObject({ taraf: TARAF.GIDER, tutarK: kurus(7500) });
    const gr = hesaplaGiderRaporu({ giderler: GIDERLER, turler: T, tedarikciler, yururlukAy: "2026-01" }, { baslangic: "2026-01-01", bitis: "2026-12-31" });
    expect(h.tablo.kkegOneriK).toBe(kurus(7500) + kurus(gr.kisitli.kkegToplam));
    expect(s(KZ_SATIR.GENEL_YONETIM).tutarK).toBe(kurus(20000) + kurus(5000 + gr.kisitli.indirilemeyenKdv)); // kira + binek (indirilemeyen KDV dahil)
  });
  it("AC-59: KKEG ipucusu çift sayımı söyler", () => {
    expect(KZ_METIN.kkegIpucu).toMatch(/ikinci kez yazılmaz/);
  });
  it("AC-25 / AC-26 / AC-27 / AC-75: elle satır kâra girer; düzeltilen otomatik satır işaretlenir, öneri kalır; öneriye dönünce eski değer", () => {
    const g = { elleSatirlar: { [KZ_SATIR.AMORTISMAN]: "12.000", [KZ_SATIR.SGK_TESVIK]: "1.500,50" }, duzeltmeler: { [KZ_SATIR.SATISLAR]: "300.000" } };
    const h2 = donemHesabi({ ...YILLIK, girdiler: g }, ctx({ ...YILLIK, girdiler: g }));
    expect(s(KZ_SATIR.AMORTISMAN, h2).tutarK).toBe(kurus(12000));
    expect(s(KZ_SATIR.SATISLAR, h2)).toMatchObject({ tutarK: kurus(300000), duzeltildi: true, oneriK: s(KZ_SATIR.SATISLAR).oneriK });
    expect(h2.tablo.karK).toBe(h2.tablo.gelirToplamK - h2.tablo.giderToplamK);
    expect(h2.tablo.karK - h.tablo.karK).toBe(kurus(300000) - s(KZ_SATIR.SATISLAR).oneriK + kurus(1500.5) - kurus(12000));
    expect(s(KZ_SATIR.SATISLAR, donemHesabi(YILLIK, ctx(YILLIK))).duzeltildi).toBe(false);
  });
  it("AC-70 / AC-74: serbest satır adı zorunlu, 80 karakter, dönem başına 30; tarafı kullanıcıdan", () => {
    expect(serbestSatirDogrula({ ad: " ", tutar: "1" }).hata.ad).toBe(SERBEST_AD_HATASI);
    expect(serbestSatirDogrula({ ad: "a".repeat(81), tutar: "1" }).hata.ad).toBe(SERBEST_AD_UZUN);
    expect(serbestSatirDogrula({ ad: "x", tutar: "1" }, 30).hata.ad).toBe(SERBEST_SAYI_HATASI);
    expect(serbestSatirDogrula({ ad: " Kira geliri ", taraf: "gider", tutar: "5" }).satir).toEqual({ ad: "Kira geliri", taraf: "gider", tutar: 5 });
    const g = { serbestSatirlar: [{ id: "s1", ad: "Faiz geliri", taraf: "gelir", tutar: "1.000" }] };
    const h2 = donemHesabi({ ...YILLIK, girdiler: g }, ctx({ ...YILLIK, girdiler: g }));
    expect(h2.tablo.gelirToplamK - h.tablo.gelirToplamK).toBe(kurus(1000));
    // AC-74: otomatik satırın tarafı girdilerden değiştirilemez (girdilerde taraf alanı yok).
    const g3 = { duzeltmeler: { [KZ_SATIR.SATISLAR]: "1" }, taraf: { [KZ_SATIR.SATISLAR]: "gider" } };
    expect(s(KZ_SATIR.SATISLAR, donemHesabi({ ...YILLIK, girdiler: g3 }, ctx({ ...YILLIK, girdiler: g3 }))).taraf).toBe(TARAF.GELIR);
  });
  it("AC-28 / AC-76: kayıtsız dönemde tablo sıfırlarla çizilir; sıfır tutarlı otomatik satır da listede", () => {
    const bos = { id: 5, tur: "yillik", baslangicAy: "2025-01", bitisAy: "2025-12" };
    const t = karZararTablosu(donemKaynaklari(bos, { ...VERI, giderler: [], hareketler: [] }), {}, T);
    // Spec 0170 R9/2 ile: SGK teşviki satırı otomatiğe döndü ve "Diğer gelirler" satırı eklendi (10 → 12).
    expect(t.satirlar.filter(x => x.kaynak === "oto")).toHaveLength(13); // spec 0171 ile: "Satıştan iade" otomatik (R12)
    expect(t.karK).toBe(0);
  });
  it("AC-57 / R38: yürürlük ayından önce başlayan dönem kapsam dışı aralığı yazar; bütünüyle öncesindeyse vergi bloğu yok", () => {
    const veri2 = { ...VERI, yururlukAy: "2026-09" };
    const k = donemHesabi(YILLIK, { ...ctx(YILLIK), kaynak: donemKaynaklari(YILLIK, veri2) });
    expect(k.tablo.kapsam).toMatchObject({ durum: "kismi", baslangic: "2026-01-01", bitis: "2026-08-31" });
    expect(KZ_METIN.kapsamDisi("2026-01-01", "2026-08-31")).toMatch(/gider kaydı yok/);
    const once = { id: 6, tur: "yillik", baslangicAy: "2025-01", bitisAy: "2025-12" };
    const o = donemHesabi(once, { ...ctx(once), kaynak: donemKaynaklari(once, veri2) });
    expect(o.tablo.kapsam.durum).toBe("oncesi");
    expect(o.vergi).toBeNull();
    expect(o.vergiNeden).toBe(KZ_METIN.yururlukOncesi);
  });
});

describe("Spec 0167 D: matrah, vergi, mahsup, taksit (R21–R28)", () => {
  it("AC-29 / AC-30 / AC-78: matrah düzeltmelerden türer; elle girilince onun yerine geçer, silinince düzeltmeler döner", () => {
    const g = { mali: { kkeg: "10.000", istisna: "2.000", indirim: "1.000", gecmisZarar: "500" } };
    expect(matrahHesapla(kurus(100000), g)).toEqual({ turetilenK: kurus(106500), matrahK: kurus(106500), elle: false });
    expect(matrahHesapla(kurus(100000), { ...g, matrahElle: "90.000" })).toEqual({ turetilenK: kurus(106500), matrahK: kurus(90000), elle: true });
    expect(matrahHesapla(kurus(100000), { ...g, matrahElle: "" }).elle).toBe(false);
  });
  it("AC-31 / AC-36: şahısta kademeli tarife, kuruş tamsayısıyla", () => {
    const v = sahisVergisi(kurus(350000), AYAR.tablolar[0].sahis);
    expect(v.vergiK).toBe(kurus(100000 * 0.15) + kurus(200000 * 0.2) + kurus(50000 * 0.27));
    expect(v.detay.map(d => d.dilimK)).toEqual([kurus(100000), kurus(200000), kurus(50000)]);
    expect(sahisVergisi(-500, AYAR.tablolar[0].sahis).vergiK).toBe(0);
  });
  it("AC-32 / AC-33 / AC-79 / AC-80: kurumda kazanç türlerine göre; asgari matrahla büyüğü; asgari matrah boşsa hesaplanmaz; toplam matraha eşit değilse neden", () => {
    const m = kurus(100000);
    const g = { kazanc: { genel: "60.000", ihracat: "40.000" }, asgariMatrah: "300.000" };
    const v = vergiHesapla({ matrahK: m, rejim: VERGI_REJIMI.KURUM, tablo: AYAR.tablolar[0], girdiler: g });
    expect(v.hesaplananK).toBe(kurus(15000) + kurus(8000));
    expect(v.asgariK).toBe(kurus(30000));
    expect(v).toMatchObject({ uygulanan: "asgari", odenecekVergiK: kurus(30000) });
    const v2 = vergiHesapla({ matrahK: m, rejim: VERGI_REJIMI.KURUM, tablo: AYAR.tablolar[0], girdiler: { kazanc: g.kazanc } });
    expect(v2).toMatchObject({ asgariK: null, asgariNeden: KZ_METIN.asgariYok, uygulanan: "hesaplanan" });
    expect(vergiHesapla({ matrahK: m, rejim: VERGI_REJIMI.KURUM, tablo: AYAR.tablolar[0], girdiler: { kazanc: { genel: "50.000" } } }).neden).toMatch(/farklı/);
    expect(vergiHesapla({ matrahK: m, rejim: VERGI_REJIMI.KURUM, tablo: AYAR.tablolar[0], girdiler: {} }).neden).toBe(KZ_METIN.kazancYok);
  });
  it("AC-34 / AC-66 / Karar 40: yıllık dönemde aynı yılın kapanmış geçici dönemlerinin ödenmiş taksitleri önerilir; düzeltilince işaretlenir", () => {
    const g1 = { id: 11, tur: "gecici", baslangicAy: "2026-01", bitisAy: "2026-03", kapanis: { kapanisGunu: "2026-05-01", taksitler: [{ id: "t1", tutarK: 50000 }, { id: "t2", tutarK: 30000 }] } };
    const g2 = { id: 12, tur: "gecici", baslangicAy: "2026-04", bitisAy: "2026-06" }; // kapanmamış
    const od = vergiOdendi(11, "t1", 500); // spec 0178 ile: ödeme gider kaleminden
    const l = [YILLIK, g1, g2];
    expect(geciciMahsupOnerisi(YILLIK, l, od)).toBe(50000);
    expect(geciciMahsupOnerisi(g1, l)).toBe(0); // spec 0175: kendini kimlikle saymaz
    const h = donemHesabi(YILLIK, { ...ctx(YILLIK), donemler: l, vergiOdeme: od });
    expect(h.mahsup).toMatchObject({ oneriK: 50000, mahsupK: 50000, duzeltildi: false, oneriVar: true }); // spec 0175 R12/2: `otomatik` → `oneriVar`
    const d = { ...YILLIK, girdiler: { mahsup: "100" } };
    expect(donemHesabi(d, { ...ctx(d), donemler: l, vergiOdeme: od }).mahsup).toMatchObject({ mahsupK: 10000, duzeltildi: true });
    // spec 0175 ile (R7, R12/2): geçicide de öneri hesaplanır; g2 (Nisan-Haziran) g1'i kapsamadığı için 0.
    expect(donemHesabi(g2, { ...ctx(g2), donemler: l }).mahsup).toMatchObject({ oneriK: 0, oneriVar: true });
  });
  it("AC-35 / AC-36 / AC-77: taksit 1–24; eşit bölmede artık son taksite; elle tutar toplamı ödenecek vergiye eşit değilse fark", () => {
    expect(taksitDagit(1001, { sayi: 2 }).taksitler.map(t => t.tutarK)).toEqual([500, 501]);
    expect(taksitDagit(1001, { sayi: 25 }).hata).toBe(TAKSIT_SAYI_HATASI);
    expect(taksitDagit(1001, { sayi: 0 }).hata).toBe(TAKSIT_SAYI_HATASI);
    expect(taksitDagit(100000, { sayi: 2, tutarlar: ["600", "300"] }).hata).toMatch(/100,00 ₺ farklı/);
    expect(taksitDagit(100000, { sayi: 2, tutarlar: ["600", "400"] }).hata).toBeNull();
    expect(taksitDagit(100000, {}).taksitler).toHaveLength(1);
  });
  it("AC-37: oran tablosu eksikken kâr zarar tablosu yine kurulur", () => {
    const h = donemHesabi(YILLIK, ctx(YILLIK, { vergiAyarlari: undefined }));
    expect(h.tablo.satirlar.length).toBeGreaterThan(0);
    expect(h.vergiNeden).toBe(KZ_METIN.oranYok);
  });
  it("kapatmaNedeni: bitmemiş dönem ya da hatalı taksit planı kapatmayı engeller", () => {
    const d = { ...YILLIK, girdiler: { taksit: { sayi: 2, tutarlar: ["1", "1"] } } };
    expect(kapatmaNedeni(d, donemHesabi(d, ctx(d)), "2027-01-10")).toMatch(/farklı/);
    expect(kapatmaNedeni(YILLIK, donemHesabi(YILLIK, ctx(YILLIK)), "2026-12-01")).toMatch(/bitmeden/);
  });
});

describe("Spec 0167 E: hatırlatıcı ve karşılaştırma", () => {
  const kapali = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", kapanis: { kapanisGunu: "2027-01-10", taksitler: [{ id: "t1", sira: 1, vade: "2027-03-31", tutarK: 100 }, { id: "t2", sira: 2, vade: "2027-07-31", tutarK: 100 }] } };
  it("AC-38 / AC-39 / Karar 45: kapanmış dönemin taksitleri geçmiş ve yaklaşan; ödenen düşer; açık dönem girmez", () => {
    const r = vergiTaksitHatirlatmalari([kapali, { ...YILLIK, id: 2, girdiler: { taksit: { sayi: 1, vadeler: ["2027-04-01"] } } }], { esikGun: 7 }, "2027-04-02");
    expect(r.gecmis.map(x => x.taksitId)).toEqual(["t1"]);
    expect(r.yaklasan).toEqual([]);
    expect(vergiTaksitHatirlatmalari([kapali], { esikGun: 7 }, "2027-03-25").yaklasan.map(x => x.taksitId)).toEqual(["t1"]);
    // spec 0178 ile: ödenen taksit bağlı gider kaleminin ödemesinden düşer.
    expect(vergiTaksitHatirlatmalari([kapali], { esikGun: 7, odeme: vergiOdendi(kapali.id, "t1", kapali.kapanis.taksitler[0].tutarK / 100, "2027-03-30") }, "2027-04-02").sayi).toBe(0);
    expect(vergiTaksitHatirlatmalari([{ ...kapali, deletedAt: "x" }], {}, "2027-04-02").sayi).toBe(0);
  });
  it("AC-43 / AC-81: karşılaştırmada en çok iki dönem; üçüncüsü en eskiyi düşürür", () => {
    expect(KARSILASTIRMA_MAX).toBe(2);
    let k = karsilastirmaSec([], 1); k = karsilastirmaSec(k, 2); k = karsilastirmaSec(k, 3);
    expect(k).toEqual(["2", "3"]);
    expect(karsilastirmaSec(k, 2)).toEqual(["3"]);
  });
});

describe("Spec 0167 F: rapor ve gizlilik (R34, R35, C6, C14)", () => {
  const d = { ...YILLIK, ad: "2026 <Yıllık>", girdiler: { taksit: { sayi: 2, vadeler: ["2027-03-31", "2027-07-31"] } } };
  const h = donemHesabi(d, ctx(d));
  const html = karVergiRaporuHtml(d, h, { factory: SAHIS, bugun: "2027-01-10" });
  it("AC-44 / AC-82: çıktı ortak sunum dilinde, üstte kâr zarar, altta vergi ve ödeme planı; ad kaçışlanır", () => {
    expect(html.indexOf("KÂR ZARAR")).toBeLessThan(html.indexOf("VERGİ HESABI VE ÖDEME PLANI"));
    expect(html).toContain("Ödeme planı");
    expect(html).toContain("2026 &lt;Yıllık&gt;");
    expect(html).toContain("Altuntaş Makina Sanayi");
    expect(oku("src/lib/karVergiRaporu.js")).toMatch(/from "\.\/raporSunumu"/);
  });
  it("AC-45 / AC-60: ayırt edici çalışan adı ve çalışan bazlı tutar çıktıda yok; işçi ücretleri tek toplam", () => {
    for (const y of [AD, "Ayşe Gizlitepe", "31.111", "17.777", "28.888", "4.444"]) expect(html, y).not.toContain(y);
    expect(html).toContain("İşçi ücretleri");
  });
  it("AC-60 / C14: yerleşim: motor ve kurucu lib'de, ekran karvergi/, düğme rapor/; gider/ altında yok", () => {
    for (const f of ["src/lib/karVergi.js", "src/lib/karVergiRaporu.js", "src/components/karvergi/KarVergi.jsx", "src/components/rapor/KarVergiRaporuDugmesi.jsx"]) expect(() => oku(f), f).not.toThrow();
    expect(SRC.filter(f => f.startsWith("src/components/gider/") && /karvergi|vergi/i.test(path.basename(f)))).toEqual([]);
    expect(yorumsuz(oku("src/components/gider/OdemeHatirlatma.jsx"))).not.toMatch(/appPrint|printHtml/);
    for (const f of ["KarVergi.jsx", "KarZararTablosu.jsx", "VergiBlogu.jsx"]) expect(yorumsuz(oku(`src/components/karvergi/${f}`)), f).not.toMatch(/appPrint|printHtml/);
    expect(yorumsuz(oku("src/components/rapor/KarVergiRaporuDugmesi.jsx"))).toMatch(/printHtml/);
    for (const f of ["src/lib/printTemplates.js", "src/lib/raporSunumu.js"]) expect(oku(f), f).not.toMatch(/karVergi|vergiDonemleri/);
  });
});

describe("Spec 0167 G: kaynak taramaları", () => {
  it("AC-46 / C2: kaynakta vergi oranı sabiti yok (oran ayardan)", () => {
    const m = yorumsuz(oku("src/lib/karVergi.js"));
    expect(m).not.toMatch(/\b(0\.15|0\.2|0\.25|0\.27|0\.35|0\.4|0\.1)\b/);
    expect(m).not.toMatch(/oran:\s*\d/);
  });
  it("AC-47 / C1: matrah yalnız kârdan ve kullanıcının düzeltmelerinden; satış, gider ve kovadan matrah türetilmez", () => {
    const m = yorumsuz(oku("src/lib/karVergi.js"));
    const g = m.slice(m.indexOf("export const matrahHesapla"), m.indexOf("const oranUygula"));
    expect(g.length).toBeGreaterThan(50);
    expect(g).not.toMatch(/gelir|gider|kova|aylik|turKirilimi/);
  });
  it("AC-48 / C12: ekran hesap yazmaz (toplama, çarpma ve kuruş çevrimi yok)", () => {
    for (const f of ["KarVergi.jsx", "KarZararTablosu.jsx", "VergiBlogu.jsx"]) {
      const k = yorumsuz(oku(`src/components/karvergi/${f}`));
      expect(k, f).not.toMatch(/\.reduce\(|Math\.round|\bkurus\(|esitBol|sahisVergisi/);
    }
  });
  it("AC-71 / R8/5: dönem türü dizeleri yalnız motorda", () => {
    const bulunan = SRC.filter(f => f !== "src/lib/karVergi.js" && /["'](gecici|yillik)["']/.test(yorumsuz(oku(f))));
    expect(bulunan).toEqual([]);
  });
  it("AC-41 (istemci) / C9: sekme kapısı istemcide Giderler önkoşullu, varsayılan kapalı, menüde beşinci", async () => {
    const { gorunurSekmeler } = await import("../src/lib/permissions");
    const { ALL_TABS, VARSAYILAN_KAPALI_SEKMELER, DEFAULT_USER_TABS } = await import("../src/components/settings/serverPermissionDefs");
    const { MENU_GRUPLARI } = await import("../src/lib/menuGruplari");
    const kullanici = (tabs) => ({ role: "user", permissions: JSON.stringify({ tabs }) });
    expect(gorunurSekmeler(ALL_TABS, "active", kullanici(["karvergi"])).map(t => t.id)).not.toContain("karvergi");
    expect(gorunurSekmeler(ALL_TABS, "active", kullanici(["karvergi", "gider"])).map(t => t.id)).toContain("karvergi");
    expect(VARSAYILAN_KAPALI_SEKMELER.has("karvergi")).toBe(true);
    expect(DEFAULT_USER_TABS).not.toContain("karvergi");
    expect(MENU_GRUPLARI[0].cocuklar[4]).toBe("karvergi");
  });
  it("AC-27 benzeri (C7, C8): bölüm ve ayar zinciri yazılı", () => {
    const db = oku("electron/db.cjs");
    expect(db).toMatch(/CREATE TABLE IF NOT EXISTS vergi_donemleri/);
    expect(db).toMatch(/"vergi_donemleri"[,\]]/); // spec 0170 ile: liste diger_gelirler ile devam ediyor
    expect(db).toMatch(/APP_SETTINGS_VERGI_COLUMN/);
    expect(oku("src/App.jsx")).toMatch(/vergiAyarlari: data\.appSettings\.vergiAyarlari/);
    expect(oku("src/App.jsx")).toMatch(/data\.vergiDonemleri = purgeOldTrash\(data\.vergiDonemleri\)/);
  });
});

describe("Spec 0167 triyaj (bulgu 1): kapatma girdilerin geçerliliğine ve vergiye bakar", () => {
  const ltd = { name: "X", kimlikGecmisi: [{ from: "2020-01-01", unvan: "X Ltd", tur: "ltd" }] };
  it("AC-80 / R25/2: kurumda kazanç toplamı matrahtan farklıysa kapatılmaz, neden kazanç farkı", () => {
    const d = { ...YILLIK, girdiler: { matrahElle: "1.000", kazanc: { genel: "500" } } };
    const h = donemHesabi(d, ctx(d, { factory: ltd }));
    expect(h.vergiNeden).toMatch(/farklı/);
    expect(kapatmaNedeni(d, h, "2027-01-10")).toBe(h.vergiNeden);
    const tam = { ...d, girdiler: { ...d.girdiler, kazanc: { genel: "1.000" } } };
    expect(kapatmaNedeni(tam, donemHesabi(tam, ctx(tam, { factory: ltd })), "2027-01-10")).toBeNull();
  });
  it("geçersiz tutar (elle satır, mali alan, serbest satır, taksit) varken kapatılmaz", () => {
    for (const g of [{ elleSatirlar: { amortisman: "abc" } }, { mali: { kkeg: "x1" } }, { serbestSatirlar: [{ id: "s1", ad: "A", taraf: "gelir", tutar: "?" }] }, { mahsup: "1a" }]) {
      const d = { ...YILLIK, girdiler: g };
      expect(girdiHatasiVar(g), JSON.stringify(g)).toBe(true);
      expect(kapatmaNedeni(d, donemHesabi(d, ctx(d)), "2027-01-10")).toBe(GECERSIZ_GIRDI_NEDENI);
    }
    expect(girdiHatasiVar({ elleSatirlar: { amortisman: "1.500,50" } })).toBe(false);
  });
  it("bilinçli boş nedenler (oran tablosu yok) kapatmayı engellemez; onay metni nedeni söyler", () => {
    const h = donemHesabi(YILLIK, ctx(YILLIK, { vergiAyarlari: undefined }));
    expect(kapatmaNedeni(YILLIK, h, "2027-01-10")).toBeNull();
    expect(KAPATMA_ONAYI(h.tablo.kapsam, h.vergiNeden)).toContain(KZ_METIN.oranYok);
    expect(KAPATMA_ONAYI(h.tablo.kapsam)).not.toMatch(/Vergi hesaplanmadan/);
  });
});

describe("Spec 0167 triyaj (bulgu 6): kapanış matrahın türeyişini dondurur ve çıktı basar", () => {
  it("mali düzeltmeler, türetilen matrah ve kurumda kazanç ayrımı kapanışta; çıktıda tablo olarak", () => {
    const ltd = { name: "X", kimlikGecmisi: [{ from: "2020-01-01", unvan: "X Ltd", tur: "ltd" }] };
    const d = { ...YILLIK, girdiler: { mali: { kkeg: "7.500", istisna: "1.000" }, matrahElle: "100.000", kazanc: { genel: "60.000", uretim: "40.000" }, asgariMatrah: "300.000" } };
    const h = donemHesabi(d, ctx(d, { factory: ltd }));
    const k = kapanisGoruntusu(d, h, "2027-01-10");
    expect(k.mali).toEqual({ kkeg: 750000, istisna: 100000, indirim: 0, gecmisZarar: 0 });
    expect(k.matrahTuretilenK).toBe(h.matrah.turetilenK);
    expect(k.kazanc).toEqual({ genel: 6000000, ihracat: 0, uretim: 4000000 });
    expect(k.asgariMatrahK).toBe(30000000);
    const donmus = { ...d, kapanis: k };
    const html = karVergiRaporuHtml(donmus, donemHesabi(donmus, ctx(donmus, { factory: ltd })), { factory: ltd });
    expect(html).toContain("Mali kâr düzeltmeleri");
    expect(html).toContain("7.500,00 ₺");
    expect(html).toContain("Kazanç ayrımı");
    expect(html).toContain("60.000,00 ₺");
    expect(kapanisGoruntusu(YILLIK, donemHesabi(YILLIK, ctx(YILLIK)), "2027-01-10").kazanc).toBeUndefined(); // şahısta kazanç yok
  });
});

describe("Spec 0167 triyaj (bulgu 7)", () => {
  it("çıktının dönem satırı bitiş ayının son gününü biçimli yazar; çöp sabiti copKutusu'nda", async () => {
    const h = donemHesabi(YILLIK, ctx(YILLIK));
    expect(karVergiRaporuHtml(YILLIK, h, { factory: SAHIS })).toContain("01.01.2026 – 31.12.2026");
    const c = await import("../src/lib/copKutusu");
    expect(c.VERGI_DONEMI_COP_TURU).toBe("Vergi Dönemi");
    expect(c.vergiDonemiCopEtiketi(YILLIK, "2026 Yıllık")).toBe("2026 Yıllık · 01.2026 – 12.2026");
    expect(oku("src/components/settings/SettingsTrash.jsx")).not.toMatch(/export const VERGI_DONEMI_COP_TURU/);
  });
});
