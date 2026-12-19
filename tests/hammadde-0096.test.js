// Spec 0138 ile: spec 0137'nin bu dosyaya eklediği dış işlem iddiaları kaldırıldı, dosya 0136 hâline döndü (C7, AC-41, AC-42).
// Spec 0096: hammadde tedarikçisi ve parça maliyetinin tedarikçi kırılımı. Saf motor (tek okuma yolu, doğrulayıcı, kaynak,
// ad çözücü), tedarikçi kullanımı ve koruma yardımcısı, model maliyeti, aktarma, birleştirme ve kaynak taramaları.
// Ekran kriterleri tests/ui/hammadde-0096.test.jsx, gerçek App tests/ui/hammadde-0096-app.test.jsx, gidiş dönüş
// scripts/tests/db-roundtrip.cjs, kırılımsız parçada spec öncesiyle aynılık tests/hammadde-0096-kiyas.test.js.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import {
  parcaMaliyetKurus, parcaMaliyetiVar, maliyetGirildiMi, parcaMaliyetMetni, maliyetKaynagi,
  SILINMIS_TEDARIKCI, BULUNAMAYAN_TEDARIKCI, KALEM_EXCEL_HATASI, kalemlerDogrula, kalemleriFormu, tedarikciAdiCoz, islemTedarikciSecenekleri,
  ISLEM_TUTAR_SAYI_HATASI, ISLEM_TUTAR_NEGATIF_HATASI,
} from "../src/lib/urunAgaci";
// Spec 0135 ile (R23, R24, R32, R37/2): kırılım işlem kalemine dönüştü; koruma yardımcısı ve Excel metni kalem dilinde.
import { maliyetKalemleriOf, kalemVarMi } from "../src/lib/maliyetKalemleri";
import { tedarikciKullanim, kalemdeGecenTedarikciler } from "../src/lib/gider";
import { modelMaliyetleri } from "../src/lib/makinaStandartMaliyet";
import { parcaDisaAktarmaSatiri, parcaSatirlariniCoz, PARCA_AKTARMA_BASLIKLARI } from "../src/lib/parcaAktarma";
import { buildMergePlan } from "../src/lib/merge";
import { uid } from "../src/lib/utils";
import { BLOB_SECTIONS, EYLEM_IDLERI, AYAR_ALAN_SEKMELERI } from "../electron/serverAuth.cjs";
import { MERGE_KEYS } from "../src/lib/merge";
import { KILIT_ALANLARI } from "../src/lib/kilitAlanlari";
// Spec 0132 ile (C5): malzeme bölümü bilinçli yeni bölümdür; bekçi onu ayıklayıp aynı iddiayı sürdürür.
import { yeniAlanlariAyikla } from "./fixtures/0186-yeni-ayar"; /* spec 0186 ile: faturaTarihiEsikAy ayar alanı da ayıklanır */ // spec 0170 ile: digerGelirler ve gelirTurleri bölümleri de ayıklanır; spec 0168 ile: ortaklar bölümü de ayıklanır; spec 0167 ile: vergiDonemleri bölümü ve vergiAyarlari alanı da ayıklanır; spec 0133 ile: 0132 bölümü ve 0133 ayar alanı ayıklanır /* spec 0161 ile: 0161 ayar alanı da ayıklanır (AC-46) */
// Spec 0097 ile (R20/2, plan P11): içe aktarma yerel günü zorunlu parametre olarak alır.
const BUGUN = "2026-10-20";

const satir = (tedarikciId, tutar) => ({ tedarikciId, tutar });
const parca = (o = {}) => ({ id: 1, ad: "Ayna mahruti dişlisi", models: [], ...o });

describe("Spec 0096: tek okuma yolu (C1, C2, C9)", () => {
  it("AC-7: tek satır 4.250 → 4.250,00 ₺", () => {
    const p = parca({ hammaddeler: [satir(31, 4250)] });
    expect(parcaMaliyetKurus(p)).toBe(425000);
    expect(parcaMaliyetMetni(p)).toBe("4.250,00 ₺");
  });
  it("AC-8: üç satır 7.000 / 9.000 / 1.000 → 17.000,00 ₺", () => {
    expect(parcaMaliyetMetni(parca({ hammaddeler: [satir(31, 7000), satir(32, 9000), satir(33, 1000)] }))).toBe("17.000,00 ₺");
  });
  it("AC-9 / AC-41: kuruşlu tutarlar kuruş kaybı olmadan 17.001,00 ₺; birim kuruş tamsayısı", () => {
    const k = parcaMaliyetKurus(parca({ hammaddeler: [satir(31, 8000.55), satir(32, 9000.45)] }));
    expect(k).toBe(1700100);
    expect(Number.isInteger(k)).toBe(true);
    // 0.1 + 0.2 türü float hatası: TL toplama değil kuruş toplama
    expect(parcaMaliyetKurus(parca({ hammaddeler: [satir(1, 0.1), satir(2, 0.2)] }))).toBe(30);
  });
  it("AC-10: hiçbir satırda tutar yoksa maliyet elle girilen değerdir, satırlar yalnız işarettir", () => {
    const p = parca({ maliyet: 1250, hammaddeler: [satir(31, null), satir(32, null)] });
    expect(parcaMaliyetKurus(p)).toBe(125000);
    expect(maliyetKaynagi(p)).toEqual({ tur: "elle" });
    expect(kalemVarMi(p)).toBe(false); // spec 0135 ile (plan turu Karar 32): tutarsız kırılım satırı kalem olmaz
  });
  it("AC-11 (motor): bir satırda tutar varken maliyet tutarlı satırların toplamı; elle değer okunmaz (R5)", () => {
    const p = parca({ maliyet: 99999, hammaddeler: [satir(31, 7000), satir(32, null)] });
    expect(parcaMaliyetKurus(p)).toBe(700000);
    // Spec 0135 ile (R39): kaynak kalem türüdür; tutarsız satır kalem olmadığı için bir işlem kalemi sayılır.
    expect(maliyetKaynagi(p)).toEqual({ tur: "kalem", malzeme: 0, islem: 1 });
  });
  it("AC-43: tutarı sıfır satır girilmiş sayılır: maliyet 0,00 ₺ ve tutarsız uyarısı yok", () => {
    const p = parca({ hammaddeler: [satir(31, 0)] });
    expect(parcaMaliyetMetni(p)).toBe("0,00 ₺");
    expect(parcaMaliyetiVar(p)).toBe(true);
    expect(kalemlerDogrula([{ tur: "islem", ad: "Hammadde alımı", tedarikciId: "31", tutar: "0" }]).uyarilar).toEqual({}); // spec 0135 ile
  });
  it("AC-16 (motor): kırılımsız ve maliyetsiz parça girilmedi; liste metni '—'", () => {
    expect(parcaMaliyetKurus(parca())).toBeNull();
    expect(parcaMaliyetMetni(parca({ hammaddeler: [] }))).toBe("—");
    expect(maliyetGirildiMi).toBe(parcaMaliyetiVar); // 0087'nin adı ikinci fonksiyonun üstüne indi (C1)
  });
});

describe("Spec 0096: doğrulayıcı (R11, R12, R23, R17/3); spec 0135 ile işlem kalemi doğrulayıcısı", () => {
  // Spec 0135 ile (R15/2, R18, R19, R19/2): tedarikçisi boş kalem geçerlidir (fabrikanın kendi işi), aynı tedarikçi iki kalemde
  // serbesttir; negatif ve sayıya çevrilemeyen tutar hata kalır. Kırılımın doğrulayıcısı ve form dönüştürücüsü kalktı.
  it("AC-42 (spec 0135 ile ters çevrildi): tedarikçisi boş işlem kalemi geçerli", () => {
    const r = kalemlerDogrula([{ tur: "islem", ad: "Büküm", tedarikciId: "", tutar: "500" }, { tur: "islem", ad: "Alım", tedarikciId: "31", tutar: "1.000,50" }]);
    expect(r.gecerli).toBe(true);
    expect(r.kayit).toEqual([{ tur: "islem", ad: "Büküm", tutar: 500 }, { tur: "islem", ad: "Alım", tedarikciId: 31, tutar: 1000.5 }]);
  });
  it("AC-14 (motor): negatif ve sayıya çevrilemeyen tutar satırında hata", () => {
    const r = kalemlerDogrula([{ tur: "islem", ad: "A", tedarikciId: "31", tutar: "-5" }, { tur: "islem", ad: "B", tedarikciId: "32", tutar: "abc" }]);
    expect(r.hatalar).toEqual({ 0: { tutar: ISLEM_TUTAR_NEGATIF_HATASI }, 1: { tutar: ISLEM_TUTAR_SAYI_HATASI } });
  });
  it("AC-15 (spec 0135 ile ters çevrildi): aynı tedarikçi iki işlem kaleminde serbest", () => {
    expect(kalemlerDogrula([{ tur: "islem", ad: "Lazer", tedarikciId: "31", tutar: "1" }, { tur: "islem", ad: "Büküm", tedarikciId: "31", tutar: "2" }]).hatalar).toEqual({});
  });
  it("R17/3 (AC-6 motor yarısı): kayıt → form → kayıt gidiş dönüşü birebir (kuruş, boş tutar, sıra)", () => {
    const kayit = maliyetKalemleriOf(parca({ hammaddeler: [satir(31, 8000.55), satir(32, 0), satir(34, 1234567.89)] }));
    expect(kalemlerDogrula(kalemleriFormu(kayit)).kayit).toEqual(kayit);
  });
});

describe("Spec 0096: tedarikçi adı çözücü (R14, R16, R16/2, R17/2)", () => {
  const ham = [{ id: 31, ad: "Demir Çelik", hammadde: true }, { id: 32, ad: "Eski Sac", hammadde: true, deletedAt: "2026-10-01" }, { id: 33, ad: "Yakıt A.Ş." }];
  it("AC-25: ad kimlikten çözülür (ad değişince yeni ad görünür, maliyet değişmez)", () => {
    expect(tedarikciAdiCoz(31, ham)).toBe("Demir Çelik");
    expect(tedarikciAdiCoz(31, [{ ...ham[0], ad: "Demir Çelik Sanayi" }])).toBe("Demir Çelik Sanayi");
  });
  it("AC-27 / AC-39 (motor): çöpteki tedarikçinin adı çözülür ve işaretlenir; seçilebilir değil; tutar maliyete girer", () => {
    expect(tedarikciAdiCoz(32, ham)).toBe(`Eski Sac (${SILINMIS_TEDARIKCI})`);
    expect(islemTedarikciSecenekleri(ham).map(t => t.id)).not.toContain(32);
    expect(parcaMaliyetKurus(parca({ hammaddeler: [satir(32, 500)] }))).toBe(50000);
  });
  it("AC-38 (motor): kaydı bulunamayan kimlik kendi metnini alır, tutar maliyete girer", () => {
    expect(tedarikciAdiCoz(999, ham)).toBe(BULUNAMAYAN_TEDARIKCI);
  });
  it("AC-26 (motor) / R4, spec 0135 R17/2 ile ters çevrildi: işaretsiz tedarikçi de seçilir, işaretliler başta", () => {
    expect(islemTedarikciSecenekleri(ham).map(t => t.id)).toEqual([31, 33]);
    expect(tedarikciAdiCoz(33, ham)).toBe("Yakıt A.Ş.");
  });
});

describe("Spec 0096: tedarikçi kullanımı ve koruma (R13, R13/2, R13/3, R13/5)", () => {
  const parts = [parca({ id: 1, hammaddeler: [satir(31, 100)] }), parca({ id: 2, hammaddeler: [satir(31, null), satir(32, 5)] }), parca({ id: 3, deletedAt: "x", hammaddeler: [satir(31, 1)] })];
  it("AC-24 / AC-48 / AC-50 (motor): kullanım parça sayısını ve çöptekini ayrıca sayar; dördüncü parametresiz çağrı eski", () => {
    // Spec 0135 ile (R32, plan turu Karar 32): ikinci parçada 31'in satırı tutarsız; kalem olmadığı için sayılmaz (3 → 2).
    expect(tedarikciKullanim(31, [], [], parts)).toMatchObject({ kalem: 0, tanim: 0, parca: 2, parcaCop: 1 });
    expect(tedarikciKullanim(32, [], [], parts)).toMatchObject({ parca: 1, parcaCop: 0 });
    expect(tedarikciKullanim(31, [], [])).toMatchObject({ kalem: 0, cop: 0, tanim: 0, parca: 0, parcaCop: 0 });
  });
  it("R13/2: dört kapının tek yardımcısı; çöpteki parça da korur, kalacak parçalar verilince korumaz (AC-50)", () => {
    expect([...kalemdeGecenTedarikciler(parts).keys()].sort()).toEqual(["31", "32"]);
    expect(kalemdeGecenTedarikciler([parca({ deletedAt: "x", hammaddeler: [satir(77, 1)] })]).has("77")).toBe(true);
    expect(kalemdeGecenTedarikciler([]).size).toBe(0);
  });
});

describe("Spec 0096: model maliyeti ve eksik ölçütü (R18, R19, C1)", () => {
  const parts = [parca({ id: 1, hammaddeler: [satir(31, 7000), satir(32, 9000), satir(33, 1000)] }), parca({ id: 2, ad: "Pul", maliyet: 2.5 }), parca({ id: 3, ad: "Maliyetsiz" })];
  const modeller = { standardModels: [{ model: "AK100", defaultParcalar: [{ partId: "1", miktar: 2 }, { partId: "2", miktar: 4 }, { partId: "3", miktar: 1 }] }], customModels: [], parts };
  it("AC-19: kırılımlı parça eksik sayılmaz; kit satırının birim maliyeti kırılımın toplamı, direkt maliyet buna göre", () => {
    const [m] = modelMaliyetleri(modeller);
    const kit = Object.fromEntries(m.kit.map(r => [r.partId, r]));
    expect(kit["1"]).toMatchObject({ eksik: false, birimK: 1700000, satirK: 3400000 });
    expect(kit["3"]).toMatchObject({ eksik: true, neden: "maliyetYok" });
    expect(m.direktK).toBe(3400000 + 1000);
    expect(m.eksikSayisi).toBe(1);
  });
  it("AC-33 / AC-18 (çapraz): 'maliyeti girilmemiş' sayısı ile motorun eksik ölçütü aynı parçaları sayar", () => {
    const [m] = modelMaliyetleri(modeller);
    const motorEksik = new Set(m.kit.filter(r => r.eksik).map(r => r.partId));
    const panelEksik = new Set(parts.filter(p => !maliyetGirildiMi(p)).map(p => String(p.id)));
    expect(panelEksik).toEqual(motorEksik);
  });
});

describe("Spec 0096: aktarma (R24, C9)", () => {
  it("AC-30 / AC-30/2: sütun sayısı aynı; kırılımlı parçada hücre kırılımın toplamı (ham iki haneli sayı)", () => {
    const s = parcaDisaAktarmaSatiri(parca({ maliyet: 5, hammaddeler: [satir(31, 8000.55), satir(32, 9000.45)] }));
    expect(s).toHaveLength(PARCA_AKTARMA_BASLIKLARI.length);
    expect(s[9]).toBe(17001);
    expect(parcaDisaAktarmaSatiri(parca({ hammaddeler: [satir(31, 0.1), satir(32, 0.2)] }))[9]).toBe(0.3);
  });
  it("AC-40: kırılımı tutarlı parçaya Excel'den maliyet yazılmaz; neden satır numarasıyla bildirilir", () => {
    const mevcut = [parca({ id: 5, ad: "Ayna", hammaddeler: [satir(31, 100)] }), parca({ id: 6, ad: "Pul" }), parca({ id: 7, ad: "İşaretli", hammaddeler: [satir(31, null)] })];
    const rows = [PARCA_AKTARMA_BASLIKLARI, ["Ayna", "", "", "", "", "", "", "", "", "250"], ["Pul", "", "", "", "", "", "", "", "", "7,5"], ["İşaretli", "", "", "", "", "", "", "", "", "9"]];
    const r = parcaSatirlariniCoz(rows, mevcut, 100, BUGUN);
    expect("maliyet" in r.parts.find(p => p.ad === "Ayna")).toBe(false);
    expect(r.parts.find(p => p.ad === "Pul").maliyet).toBe(7.5);
    expect(r.parts.find(p => p.ad === "İşaretli").maliyet).toBe(9); // tutarsız kırılım: maliyet bugünkü gibi elle (R6)
    expect(r.errors).toEqual([`Satır 2: ${KALEM_EXCEL_HATASI}`]);
  });
});

describe("Spec 0096 triyaj", () => {
  it("bulgu 1: dışa aktarılan dosya aynen geri yüklenince kırılımlı parça bildirim üretmez; farklı rakamda üretir; ikisinde de maliyet alınmaz", () => {
    const mevcut = [parca({ id: 5, ad: "Ayna", hammaddeler: [satir(31, 8000.55), satir(32, 9000.45)] })];
    const ayni = parcaSatirlariniCoz([PARCA_AKTARMA_BASLIKLARI, parcaDisaAktarmaSatiri(mevcut[0])], mevcut, 100, BUGUN);
    expect(ayni.errors).toEqual([]);
    expect("maliyet" in ayni.parts[0]).toBe(false);
    const metin = parcaSatirlariniCoz([PARCA_AKTARMA_BASLIKLARI, ["Ayna", "", "", "", "", "", "", "", "", "17.001,00"]], mevcut, 100, BUGUN);
    expect(metin.errors).toEqual([]); // Türkçe biçimli aynı toplam da aynı sayılır
    const farkli = parcaSatirlariniCoz([PARCA_AKTARMA_BASLIKLARI, ["Ayna", "", "", "", "", "", "", "", "", "17000"]], mevcut, 100, BUGUN);
    expect(farkli.errors).toEqual([`Satır 2: ${KALEM_EXCEL_HATASI}`]);
    expect("maliyet" in farkli.parts[0]).toBe(false);
  });
  it("bulgu 1: parça içe aktarma özeti bildirimleri 'uyarı' diye sayar, 'satır atlandı' demez", () => {
    const k = kod("src/components/settings/SettingsImport.jsx");
    expect(k).toMatch(/\{partsImportPreview\.errors\.length\} uyarı\./);
    expect(k).not.toMatch(/partsImportPreview\.errors\.length\} satır atlandı/);
  });
  it("bulgu 3: hazır haritayla kullanım sayımı aynı sonucu verir; liste haritayı bir kez kurar ve iki çağrıya geçirir", () => {
    const parts = [parca({ id: 1, hammaddeler: [satir(31, 1)] }), parca({ id: 2, deletedAt: "x", hammaddeler: [satir(31, 4)] })];
    const harita = kalemdeGecenTedarikciler(parts);
    expect(tedarikciKullanim(31, [], [], [], harita)).toEqual(tedarikciKullanim(31, [], [], parts));
    const t = kod("src/components/gider/Tedarikciler.jsx");
    expect(t.match(/kalemdeGecenTedarikciler\(/g)).toHaveLength(1);
    expect(t).toMatch(/useMemo\(\(\) => kalemdeGecenTedarikciler\(parts, malzemeler\), \[parts, malzemeler\]\)/); // spec 0140 ile: malzemeler de (A-R5/2)
    expect(t.match(/tedarikciKullanim\(t\.id, giderler, giderTanimlari, parts, kirilimHaritasi\)/g)).toHaveLength(2);
  });
});

describe("Spec 0096: birleştirme (R26, plan P2)", () => {
  it("AC-49: yeniden kimlik alan tedarikçiye bakan yeni parçanın kırılım satırı yeni kimliği taşır", () => {
    // Yerelde bu oturumda doğan (uid) tedarikçi ve onu kullanan yeni parça; sunucuda aynı kimlik BAŞKA bir tedarikçiye ait.
    const tedId = uid(), parcaId = uid();
    const yerel = { tedarikciler: [{ id: tedId, ad: "Yerel Sac" }], parts: [parca({ id: parcaId, ad: "Yeni parça", hammaddeler: [satir(tedId, 120), satir(31, 5)] })] };
    const sunucu = { tedarikciler: [{ id: tedId, ad: "Başka firma" }, { id: 31, ad: "Demir" }], parts: [] };
    const plan = buildMergePlan(yerel, sunucu);
    const yeniTed = plan.adds.tedarikciler.find(t => t.ad === "Yerel Sac");
    expect(yeniTed.id).not.toBe(tedId);
    const yeniParca = plan.adds.parts.find(p => p.ad === "Yeni parça");
    expect(yeniParca.hammaddeler).toEqual([satir(yeniTed.id, 120), satir(31, 5)]);
  });
});

// ── Kaynak taramaları ────────────────────────────────────────────────────────────────────────────────────────────────
const kod = (f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map(l => l.replace(/(^|[^:"'`])\/\/.*$/, "$1")).join("\n");
const tara = (d) => readdirSync(d).flatMap(e => { const p = `${d}/${e}`; return statSync(p).isDirectory() ? (p === "src/lib/map" ? [] : tara(p)) : /\.(jsx?|cjs|mjs)$/.test(e) ? [p] : []; });
const say = (desen, kokler = ["src"]) => Object.fromEntries(kokler.flatMap(tara).map(f => [f, kod(f).split("\n").filter(l => desen.test(l)).length]).filter(([, n]) => n > 0));

describe("Spec 0096: kaynak taramaları", () => {
  it("AC-32: parçanın maliyet alanını doğrudan okuyan yer yalnız tek okuma yolu; motorun satır içi ölçütü kalktı (istisnalar tam yollu, sayılı)", () => {
    expect(say(/\.maliyet\b/)).toEqual({
      // Spec 0157 ile (P3): elle maliyetin modül içi tek okuyucusu (`elleTutarVar`, `bugunkuKurus`, kardeş okuyucu) aynı dosyada; dört satır.
      // Spec 0159 ile (C3/2): kip geçişinin saf kuralı FORMUN elle alanını okur (`form?.maliyet`), kayıt değil; beş satır.
      "src/lib/urunAgaci.js": 5, // tek okuma yolu (parcaMaliyetKurus) ve elle maliyetin form metni (elleMaliyetMetni)
      // FORM durumunun okunması (f.maliyet, form.maliyet, editForm.maliyet), kayıt değil. Spec 0135 ile 6: kip onayının doluluk
      // denetimi ve dokunulmamış kopyanın yerel nesnesindeki anahtar (maliyetAlanlari.maliyet) eklendi.
      // Spec 0157 ile: dokunulmamış kopyadaki `maliyetAlanlari.maliyet` silmesi elle alan listesiyle döngüye girdi (5).
      // Spec 0159 ile (C3/2): kip onayının doluluk denetimi saf kurala taşındı (4).
      "src/components/PartManager.jsx": 4,
      "src/lib/makinaMaliyeti.js": 2, // stok partisi toplayıcısının yerel alanı (x.maliyet), parça kaydı değil
    });
    expect(kod("src/lib/makinaStandartMaliyet.js")).not.toMatch(/p\.maliyet|maliyet == null/);
    // Spec 0097 ile (C1/2, AC-56): tarihli okuma aynı fonksiyonun ikinci parametresidir; desen yeni imzayı arar (gevşetilmedi).
    // Spec 0121 ile (R9/2, AC-38): üçüncü parametre katalogdur (setin maliyeti); desen yeni imzayı arar, iddia aynı.
    // Spec 0132 ile (C1/2, R16/4): dördüncü parametre malzeme haritasıdır; desen yeni imzayı arar, iddia aynı.
    // Spec 0187 ile (R6/2): motor tek okuma yolunun neden taşıyan kardeşini aynı dört parametreyle çağırır.
    expect(kod("src/lib/makinaStandartMaliyet.js")).toMatch(/maliyetCozumu\(p, tarih, partMap, malzemeKat\)/);
  });
  it("AC-41: satır tutarlarını TL olarak toplayan ikinci yer yok (kalem toplamı yalnız urunAgaci'nde, kuruşla)", () => {
    // Spec 0135 ile (R23/2, C1, C1/2): kırılımı doğrudan okuyan yer yalnız türetme modülü (ve gerekçeli db/merge istisnaları);
    // kalemlerin kuruş toplamı tek yerde, urunAgaci'nin maliyetKalemleriOzeti'nde.
    expect(Object.keys(say(/hammaddeler/)).sort()).toEqual(["src/lib/maliyetKalemleri.js", "src/lib/merge.js"]);
    const kalemOkuyanlar = new Set(Object.keys(say(/maliyetKalemleri|maliyetKalemleriOf/)));
    // Gerekçeli istisnalar: gider.js (gider kaleminin taksit satırları) ve siparisIhtiyaci.js (tedarikçi gruplarının sipariş tutarı)
    // kalem okur ama oradaki tutar toplamları kalem tutarı değildir.
    const ISTISNA = ["src/lib/gider.js", "src/lib/siparisIhtiyaci.js"];
    const toplayan = Object.keys(say(/reduce\([^\n]*tutar/)).filter(f => kalemOkuyanlar.has(f) && !ISTISNA.includes(f));
    expect(toplayan).toEqual(["src/lib/urunAgaci.js"]);
    expect(kod("src/lib/urunAgaci.js")).toMatch(/katkili\.reduce\(\(a, r\) => a \+ r\.tutarK, 0\)/);
  });
  it("AC-31: yeni eylem izni, veri bölümü ve kilit alanı yok; birleştirme anahtarları aynı", () => {
    const simdi = yeniAlanlariAyikla(JSON.parse(JSON.stringify({ BLOB_SECTIONS, MERGE_KEYS, EYLEM_IDLERI, AYAR_ALAN_SEKMELERI })));
    expect(simdi).toEqual(JSON.parse(readFileSync("tests/fixtures/0093-tarama-once.json", "utf8")));
    expect(Object.keys(KILIT_ALANLARI)).not.toContain("hammadde");
    expect(kod("electron/serverAuth.cjs")).not.toMatch(/hammadde/);
  });
  it("AC-44 (kaynak): parça paneli süzgeci Select; yerel pil ya da segment çubuğu yok; sözlükte adıyla istisna", () => {
    const pm = kod("src/components/PartManager.jsx");
    expect(pm).toMatch(/<Select aria-label="Tedarikçi süzgeci"/); // spec 0135 ile (R46): süzgecin adı
    // Spec 0133 ile (R4/3, AC-84): panele iki Segment geldi (fiyat kipi süzgeci ve kartın kip seçicisi). 0096'nın iddiası, tedarikçi
    // süzgecinin Select olması ve başka segment çubuğu olmaması, bu iki adla sınırlanarak korunur. Spec 0135'in maliyet kipi seçicisi
    // kendi bileşenindedir (MaliyetKalemleriAlani.jsx), panelin sayısını değiştirmez.
    const segmentler = pm.match(/<Segment[^>]*ariaLabel=\{?"?([^"}\s]+)/g) || [];
    expect(segmentler.length).toBe(2);
    expect(pm).toMatch(/<Segment kip="dugme" genislik="icerik" ariaLabel="Fiyat kipi süzgeci"/);
    expect(pm).toMatch(/<Segment kip="radyo" genislik="icerik" ariaLabel=\{FIYAT_KIPI_ETIKETI\}/);
    expect(readFileSync("docs/tasarim-sozlugu.md", "utf8")).toMatch(/İstisna \(spec 0096 C14\):\*\* Ayarlar › Katalog › Parça\/Yedek Parça'nın \*\*tedarikçi süzgeci\*\* `Select`/);
  });
  it("AC-22 (kaynak): useFilteredList imzası değişmedi; sayfa sıfırlaması süzgeci yazan fonksiyonda", () => {
    // Spec 0100 ile (plan P2): kanca isteğe bağlı `ikinciFiltre` aldı (parametresiz çağrı birebir eski); 0096'nın iddiası olan "parça
    // listesi kancayı değiştirmeden sıfırlar" korunur: PartManager ikinci süzgeci kullanmaz.
    // Spec 0125 ile (Karar 29): isteğe bağlı `baslangicArama` eklendi (verilmezse "", davranış birebir eski); öteki parametreler aynı.
    expect(kod("src/hooks/useFilteredList.js")).toMatch(/export const useFilteredList = \(data, \{ searchFields, searchFn, filterFn, ikinciFiltre, sortFn, perPage = 10, baslangicArama = "" \} = \{\}\) =>/);
    expect(kod("src/components/PartManager.jsx")).not.toMatch(/ikinciFiltre/);
    expect(kod("src/components/PartManager.jsx")).toMatch(/const setSuzgec = \(v\) => \{ setSuzgecRaw\(v\); setPage\(1\); \};/);
  });
  it("C11 (plan P1): tedarikçi listesi parça paneline kapılı, App'ten Ayarlar'a ve yedeğe ham gider", () => {
    expect(kod("src/components/Settings.jsx")).toMatch(/tedarikciler=\{giderYetki \? tedarikciler : \[\]\} giderYetki=\{giderYetki\}/);
    expect(kod("src/App.jsx")).not.toMatch(/<Settings[^\n]*tedarikciler=\{giderYetki/);
  });
  it("C7: parça paneli tedarikçi kaydına yazmaz", () => {
    expect(kod("src/components/PartManager.jsx")).not.toMatch(/setTedarikciler/);
  });
});
