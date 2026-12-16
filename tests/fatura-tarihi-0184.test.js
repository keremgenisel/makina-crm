// Spec 0184: faturalı satışta fatura tarihi. Motor ve taramalar: tek okuma yolu, kapı ve tek yazıcı, aylık rapor (para ve teslim
// kümeleri, KDV oranı, yaşlandırma, ibare), KDV karşılaştırması ve Kâr ve Vergi kaynağı, kalan borç, tahsilat kalemi, iade
// görüntüsü, dışa aktarma satırları, içe aktarma, kapsam kümeleri. Ekran kriterleri `tests/ui/fatura-tarihi-0184.test.jsx`'te.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { satisGelirTarihi, calcKalanBorc, calcCiro, tahsilKdvOrani } from "../src/lib/utils";
import {
  faturaTarihiAcikMi, faturaTarihiUygula, faturaTarihiDogrula, faturaTarihiFormu, faturaAyYonu, faturaAyUyarisi, faturaIbaresi,
  FATURA_TARIHI_GECERSIZ, FATURA_TARIHI_GELECEK, FATURA_UYARI_ILERI, FATURA_UYARI_GERI, RAPOR_FATURALANAN, RAPOR_TESLIM,
} from "../src/lib/faturaTarihi";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { satisKdvAylar } from "../src/lib/giderKdv";
import { satisTahsilatKalemleri } from "../src/lib/satisTahsilat";
import { iadeGoruntusu } from "../src/lib/iade";
import { yedekParcaRec, yedekParcaGuncelle } from "../src/lib/yedekParcaSatis";
import { kalipSatisOrtak, kalipGuncelle } from "../src/lib/kalipSatisi";
import { servisExportRow, yedekParcaExportRow, SERVIS_EXPORT_HEAD, YEDEK_PARCA_EXPORT_HEAD } from "../src/components/settings/SettingsExport";
import { iceAktarmaBirlestir } from "../src/components/settings/SettingsImport";
import { donemKaynaklari } from "../src/lib/karVergi";
import { makinaListesi } from "../src/lib/makinaMaliyeti";
import { hesaplaAnaliz } from "../src/lib/analiz";
import { IKI_DONEM } from "./fixtures/0184-veri";
import * as V171 from "./fixtures/0171-veri";

beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const FY = "Faturalı Yurtiçi";
const KDV20 = [{ from: "2000-01-01", rate: 20 }];
const FAB = { name: "Altuntaş Makina" };
const SEC = (kdvRates = KDV20) => ({ factoryName: FAB.name, kdvRates, factory: FAB, rates: {} });
// Ekim teslim, Kasım fatura (AC-6).
const MAKINA = { id: 1, name: "Geç Faturalı Gıda", model: "AK100", serialNo: "S1", installDate: "2026-10-20", warrantyEnd: "2028-10-20", currency: "TRY",
  faturali: FY, faturaBedeli: 100000, fabrikaSatisBedeli: 100000, satisYapan: "Altuntaş Makina", kalanBorc: 120000, faturaTarihi: "2026-11-05" };
const veri = (o = {}) => ({ customers: [MAKINA], services: [], partSales: [], payments: [], teklifler: [], dealers: [], yedekParcaSatislar: [], ...o });
const rapor = (ay, o, kdv) => hesaplaAylikRapor(veri(o), ay, SEC(kdv));
const oku = (f) => fs.readFileSync(f, "utf8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const tumDosyalar = (k) => fs.readdirSync(k, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? tumDosyalar(path.join(k, d.name)) : /\.(js|jsx)$/.test(d.name) ? [path.join(k, d.name).split(path.sep).join("/")] : []));

describe("Spec 0184: tek okuma yolu, kapı ve tek yazıcı", () => {
  it("R2: satisGelirTarihi geçerli fatura tarihini, yoksa ya da biçimsizse olay tarihini verir", () => {
    expect(satisGelirTarihi({ faturaTarihi: "2026-11-05" }, "2026-10-20")).toBe("2026-11-05");
    expect(satisGelirTarihi({}, "2026-10-20")).toBe("2026-10-20");
    expect(satisGelirTarihi({ faturaTarihi: "2026-02-30" }, "2026-10-20")).toBe("2026-10-20");
    expect(satisGelirTarihi({ faturaTarihi: "05.11.2026" }, "2026-10-20")).toBe("2026-10-20");
  });
  it("AC-1 (kapı): yalnız faturalı dört seçim; faturasız tiplerde kapalı", () => {
    expect([FY, "Faturalı Yurtdışı", "Faturasız Yurtiçi", "Faturasız Yurtdışı"].map(t => faturaTarihiAcikMi({ faturaTipi: t }))).toEqual([true, true, false, false]);
    expect(faturaTarihiAcikMi({ faturali: FY, ihracKayitli: true })).toBe(true);
    expect(faturaTarihiAcikMi({ faturali: FY, kdvIstisnali: true })).toBe(true);
  });
  it("AC-2 / AC-3: tek yazıcı faturasız tipte ve boş değerde anahtarı hiç yazmaz; faturalıda yazar", () => {
    expect(faturaTarihiUygula({ faturaTipi: FY }, { faturaTarihi: "2026-11-05" })).toEqual({ faturaTipi: FY, faturaTarihi: "2026-11-05" });
    expect("faturaTarihi" in faturaTarihiUygula({ faturaTipi: "Faturasız Yurtiçi", faturaTarihi: "2026-11-05" })).toBe(false);
    expect("faturaTarihi" in faturaTarihiUygula({ faturaTipi: FY, faturaTarihi: "2026-11-05" }, { faturaTarihi: "" })).toBe(false);
    expect(faturaTarihiFormu({ faturaTarihi: "2026-11-05" })).toEqual({ faturaTarihi: "2026-11-05" });
  });
  it("AC-4 / AC-5: takvimde olmayan ve gelecekteki gün reddedilir; olay tarihinden önceki gün kabul edilir", () => {
    expect(faturaTarihiDogrula("2026-02-30", "2026-12-11")).toBe(FATURA_TARIHI_GECERSIZ);
    expect(faturaTarihiDogrula("2026-12-12", "2026-12-11")).toBe(FATURA_TARIHI_GELECEK);
    expect(faturaTarihiDogrula("2026-10-01", "2026-12-11")).toBeNull();
    expect(faturaTarihiDogrula("", "2026-12-11")).toBeNull();
    // Kurucu da reddeder (yedek parça).
    const r = yedekParcaRec({ aliciTipi: "bayi", dealerId: 3, partId: 7, miktar: 1, birimFiyat: 100, tarih: "2026-10-20", faturaTipi: FY, faturaTarihi: "2027-01-01" });
    expect(r.ok).toBe(false);
    expect(r.hata).toBe(FATURA_TARIHI_GELECEK);
  });
  it("AC-15 (yazıcılar): yedek parça ve Extra Kalıp kurucuları alanı yazar; faturasıza çevrilen düzenlemede siler", () => {
    const yp = yedekParcaRec({ aliciTipi: "bayi", dealerId: 3, partId: 7, miktar: 1, birimFiyat: 100, tarih: "2026-10-20", faturaTipi: FY, faturaTarihi: "2026-10-01" });
    expect(yp.rec.faturaTarihi).toBe("2026-10-01");
    const k = kalipSatisOrtak({ kaliplar: [{ ad: "K", fiyat: 100 }], tarih: "2026-10-20", faturaTipi: FY, faturaTarihi: "2026-11-02", currency: "TRY" }, 1, "2026-10-20");
    expect(k.faturaTarihi).toBe("2026-11-02");
    const g = kalipGuncelle(k, { faturaTipi: "Faturasız Yurtiçi" }, { faturaTipi: "Faturasız Yurtiçi", faturaTarihi: "2026-11-02" });
    expect("faturaTarihi" in g).toBe(false);
  });
});

describe("Spec 0184 (triyaj bulgu 2): tek yazıcının çağrı yerleri", () => {
  // Yazıcının zorunlu olduğu yerler sayılıdır: kaldırılırsa (kimlik fonksiyonu) form durumunun tarihi faturasız kayda yazılır ya da
  // `{ ...eski, ...rec }` birleşimi eski tarihi geri getirir. Liste eskiyince (çağrı silinince ya da eklenince) tarama kırılır.
  const CAGRI_YERLERI = {
    "src/components/Customers.jsx": 2, // ekleme ve düzenleme kolu
    "src/lib/kalipSatisi.js": 2, // kalipSatisOrtak, kalipGuncelle
    "src/lib/yedekParcaSatis.js": 2, // yedekParcaRec, yedekParcaGuncelle (0111 toplu planı bunlardan geçer)
    "src/components/customers/CustomerDetailModal.jsx": 1, // saveService
    "src/components/ServisPanosu.jsx": 1, // kaydet
    "src/components/settings/SettingsImport.jsx": 1, // iceAktarmaBirlestir (triyaj bulgu 1)
  };
  it("faturaTarihiUygula yalnız sayılı yerlerde ve her birinde sayısı kadar çağrılır", () => {
    const bulunan = Object.fromEntries(tumDosyalar("src").filter(f => f !== "src/lib/faturaTarihi.js")
      .map(f => [f, (yorumsuz(oku(f)).match(/\bfaturaTarihiUygula\(/g) || []).length]).filter(([, n]) => n > 0));
    expect(bulunan).toEqual(CAGRI_YERLERI);
  });
  it("AC-2 / AC-3 (yedekParcaGuncelle): faturasıza çevrilen ve boşaltılan düzenlemede eski tarih birleşimden geri gelmez", () => {
    const eski = yedekParcaRec({ aliciTipi: "bayi", dealerId: 3, partId: 7, miktar: 1, birimFiyat: 100, tarih: "2026-10-20", faturaTipi: FY, faturaTarihi: "2026-11-01" }).rec;
    expect(eski.faturaTarihi).toBe("2026-11-01");
    const tip = { ...eski, faturaTipi: "Faturasız Yurtiçi" };
    expect("faturaTarihi" in yedekParcaGuncelle(eski, tip, tip)).toBe(false);
    const bos = { ...eski, faturaTarihi: "" };
    expect("faturaTarihi" in yedekParcaGuncelle(eski, { ...eski, faturaTarihi: undefined }, bos)).toBe(false);
    expect(yedekParcaGuncelle(eski, eski, eski).faturaTarihi).toBe("2026-11-01");
  });
});

describe("Spec 0184: aylık rapor (para ve teslim kümeleri)", () => {
  it("AC-6 / AC-7: Ekim teslimli Kasım faturalı satış Kasım'ın cirosuna ve KDV'sine girer; teslim adedi Ekim'de", () => {
    const e = rapor("2026-10"), k = rapor("2026-11");
    expect(e.satisAdet).toBe(0);
    expect(e.satisTutar.TRY).toBeUndefined();
    expect(e.satisKdv.TRY).toBeUndefined();
    expect(e.teslimAdet).toBe(1);
    expect(k.satisAdet).toBe(1);
    expect(k.satisTutar.TRY).toBe(100000);
    expect(k.satisKdv.TRY).toBe(20000);
    expect(k.teslimAdet).toBe(0);
  });
  it("AC-8: garanti başlangıcı ve bitişi değişmez (yazıcı ve okuyucu olay tarihine dokunmaz)", () => {
    const c = faturaTarihiUygula({ ...MAKINA }, MAKINA);
    expect([c.installDate, c.warrantyEnd]).toEqual(["2026-10-20", "2028-10-20"]);
  });
  it("AC-9: KDV oranı fatura tarihindeki orandan seçilir (oran sınırı iki tarihin arasında)", () => {
    expect(rapor("2026-11", {}, IKI_DONEM).satisKdv.TRY).toBe(18000);
    expect(rapor("2026-10", { customers: [{ ...MAKINA, faturaTarihi: undefined }] }, IKI_DONEM).satisKdv.TRY).toBe(20000);
  });
  it("AC-10: KDV karşılaştırmasının kaynağı Kasım'da o satışın KDV'sini taşır, Ekim'de taşımaz; kart dosyalarına kural yazılmadı", () => {
    const s = satisKdvAylar(veri(), ["2026-10", "2026-11"], SEC());
    expect(s.kdv.TRY).toBe(20000);
    const ekim = satisKdvAylar(veri(), ["2026-10"], SEC());
    expect(ekim.kdv.TRY || 0).toBe(0);
    for (const f of ["src/lib/giderKdv.js", "src/components/gider/KdvKarsilastirmaKarti.jsx"]) expect(oku(f), f).not.toMatch(/faturaTarihi|satisGelirTarihi/);
  });
  it("AC-11: Kâr ve Vergi'nin dönem geliri fatura tarihine göre; karVergi.js kural yazmaz", () => {
    const kv = V171.kzVeri({ customers: [MAKINA] });
    const ay = (a) => donemKaynaklari({ id: 1, tur: "gecici", baslangicAy: a, bitisAy: a, girdiler: {} }, kv);
    const gelir = (k) => k.aylik.reduce((t, r) => t + (r.satisTutar?.TRY || 0), 0);
    expect(gelir(ay("2026-10"))).toBe(0);
    expect(gelir(ay("2026-11"))).toBe(100000);
    expect(yorumsuz(oku("src/lib/karVergi.js"))).not.toMatch(/faturaTarihi|satisGelirTarihi/);
  });
  it("AC-13: kalan borcun KDV'si fatura tarihindeki oranla", () => {
    expect(calcCiro(MAKINA, IKI_DONEM, [])).toBe(118000);
    expect(calcCiro({ ...MAKINA, faturaTarihi: undefined }, IKI_DONEM, [])).toBe(120000);
    expect(calcKalanBorc(MAKINA, [], IKI_DONEM)).toBe(118000);
    expect(tahsilKdvOrani(MAKINA.faturali, satisGelirTarihi(MAKINA, MAKINA.installDate), IKI_DONEM, MAKINA)).toBe(18);
  });
  it("AC-14: yaşlandırmada borcun yaşı fatura tarihinden; toplam alacak değişmez", () => {
    // Yaş referansı rapor anıdır (saat 2026-12-11): teslimden 113 gün, faturadan 21 gün.
    const M2 = { ...MAKINA, installDate: "2026-08-20", faturaTarihi: "2026-11-20" };
    const simdi = rapor("2026-12", { customers: [M2] }), once = rapor("2026-12", { customers: [{ ...M2, faturaTarihi: undefined }] });
    expect(simdi.acikBorc).toEqual(once.acikBorc);
    const yasOf = (r) => r.alacakYaslandirma.map(y => y.aralik);
    expect(yasOf(once)).not.toEqual(yasOf(simdi));
    expect(yasOf(simdi)).toEqual(["0-30 gün"]);
  });
  it("AC-15: servis, Extra Kalıp ve yedek parça da fatura ayına kayar", () => {
    const sv = { id: 9, customerId: 1, type: "Garanti Dışı", servisUcreti: 1000, currency: "TRY", faturaTipi: FY, date: "2026-10-25", islemFirma: "Altuntaş Makina", faturaTarihi: "2026-11-02" };
    const ps = { id: 8, customerId: 1, tur: "Kalıp", ad: "K", ucret: 500, currency: "TRY", faturaTipi: FY, tarih: "2026-10-26", satisFirma: "Altuntaş Makina", faturaTarihi: "2026-11-03" };
    const yp = { id: 7, aliciTipi: "musteri", musteriId: 1, partId: 1, miktar: 1, birimFiyat: 300, currency: "TRY", faturaTipi: FY, tarih: "2026-10-27", faturaTarihi: "2026-11-04" };
    const o = { services: [sv], partSales: [ps], yedekParcaSatislar: [yp] };
    const e = rapor("2026-10", o), k = rapor("2026-11", o);
    expect([e.iscilikTutar?.TRY, e.extraKalipTutar.TRY, e.yedekKargoTutar.TRY]).toEqual([undefined, undefined, undefined]);
    expect([k.iscilikTutar.TRY, k.extraKalipTutar.TRY, k.yedekKargoTutar.TRY]).toEqual([1000, 500, 300]);
  });
  it("AC-18 / AC-19 / R19: para tablosunda ibare; teslim satırı yalnız fark varken; kırılımlar para kümesinden, ikinci el teslimden", () => {
    const k = rapor("2026-11");
    expect(k.satisDetay[0].faturaIbaresi).toBe(faturaIbaresi("2026-10-20", "2026-11-05"));
    expect(k.modelKirilimi).toEqual([{ model: "AK100", adet: 1, gelir: { TRY: 100000 } }]);
    expect(k.satisYapanKirilimi[0].adet).toBe(1);
    const html = buildAylikRaporHtml(k, FAB);
    expect(html).toContain("teslim 20.10 · fatura 05.11");
    expect(html).toContain(RAPOR_FATURALANAN);
    expect(html).toContain(RAPOR_TESLIM);
    // Farksız ay: fatura tarihi aynı ayda (teslim adedi = para adedi) → satır bugünkü "Satılan makina".
    const ayni = rapor("2026-10", { customers: [{ ...MAKINA, faturaTarihi: "2026-10-28" }] });
    const h2 = buildAylikRaporHtml(ayni, FAB);
    expect(h2).not.toContain(RAPOR_TESLIM);
    expect(h2).toContain("Satılan makina");
    // İkinci el devir sayısı olay tarihinden.
    const devir = rapor("2026-10", { customers: [MAKINA, { ...MAKINA, id: 2, isResale: true }] });
    expect(devir.ikinciElAdet).toBe(1);
    // Fatura tarihi girilmemiş veride alanlar yok (R20).
    const bos = rapor("2026-10", { customers: [{ ...MAKINA, faturaTarihi: undefined }] });
    expect("teslimAdet" in bos).toBe(false);
    expect("faturaIbaresi" in bos.satisDetay[0]).toBe(false);
  });
  it("R23 / R23/2: uyarı iki yönde ayrı metinle, aynı ayda yok; ibare üreticisi tek", () => {
    expect(faturaAyYonu("2026-10-20", "2026-11-05")).toBe("ileri");
    expect(faturaAyUyarisi("2026-10-20", "2026-11-05")).toBe(FATURA_UYARI_ILERI);
    expect(faturaAyUyarisi("2026-10-20", "2026-09-28")).toBe(FATURA_UYARI_GERI);
    expect(faturaAyUyarisi("2026-10-20", "2026-10-02")).toBeNull();
    expect(faturaIbaresi("2026-10-20", "2026-11-05", { kisa: true })).toBe("fatura 05.11.2026");
    expect(faturaIbaresi("2026-10-20", "2026-10-20")).toBe("");
  });
});

describe("Spec 0184: tahsilat, iade, dışa ve içe aktarma", () => {
  it("AC-29: tahsilat kaleminin KDV'si fatura tarihinden; ay gruplaması (tarih) değişmez", () => {
    const sv = { id: 9, customerId: 1, type: "Garanti Dışı", servisUcreti: 1000, currency: "TRY", faturaTipi: FY, date: "2026-10-25", islemFirma: "Altuntaş Makina",
      odendi: true, tahsilatTarihi: "2026-10-26", yontem: "Nakit", faturaTarihi: "2026-11-02" };
    const [k] = satisTahsilatKalemleri({ services: [sv] }, { factoryName: FAB.name, kdvRates: IKI_DONEM });
    expect(k.kdv).toBe(180);
    expect(k.tarih).toBe("2026-10-26");
    const [k0] = satisTahsilatKalemleri({ services: [{ ...sv, faturaTarihi: undefined }] }, { factoryName: FAB.name, kdvRates: IKI_DONEM });
    expect(k0.kdv).toBe(200);
    // Tek dönemli oranda kasa tutarı fatura tarihinden etkilenmez (C7/2).
    const [k1] = satisTahsilatKalemleri({ services: [sv] }, { factoryName: FAB.name, kdvRates: KDV20 });
    expect(k1.tutar).toBe(1200);
  });
  it("AC-33: iadenin donmuş görüntüsü fatura tarihinin oranından", () => {
    expect(iadeGoruntusu(MAKINA, { kdvRates: IKI_DONEM }).toplamKdv).toBe(18000);
    expect(iadeGoruntusu({ ...MAKINA, faturaTarihi: undefined }, { kdvRates: IKI_DONEM }).toplamKdv).toBe(20000);
  });
  it("AC-21: servis ve yedek parça dışa aktarmasının son sütunu Fatura Tarihi; tevkifat hücresi mali tarihten", () => {
    expect(SERVIS_EXPORT_HEAD.at(-1)).toBe("Fatura Tarihi");
    expect(YEDEK_PARCA_EXPORT_HEAD.at(-1)).toBe("Fatura Tarihi");
    const sv = { id: 9, customerId: 1, type: "Garanti Dışı", servisUcreti: 1000, currency: "TRY", faturaTipi: FY, date: "2026-10-25", faturaTarihi: "2026-11-02",
      tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 };
    const r = servisExportRow(sv, { customers: [MAKINA], kdvRates: IKI_DONEM });
    expect(r.at(-1)).toBe("2026-11-02");
    expect(r.at(-2)).toBe(90); // 1000 × %18 × 5/10
    const yp = yedekParcaExportRow({ aliciTipi: "bayi", dealerId: 3, partId: 7, miktar: 1, birimFiyat: 100, currency: "TRY", tarih: "2026-10-20", faturaTipi: FY }, {});
    expect(yp.at(-1)).toBe("");
  });
  it("AC-32: içe aktarma fatura tarihi sütununu okumaz ve var olan kaydınkine dokunmaz", () => {
    // Dosyada fatura tarihi yalnız tek yazıcının içe alması ve çağrısıyla geçer (sütun okunmaz, R24/3).
    expect(yorumsuz(oku("src/components/settings/SettingsImport.jsx")).match(/faturaTarihi\w*/g)).toEqual(["faturaTarihiUygula", "faturaTarihi", "faturaTarihiUygula"]);
    const b = iceAktarmaBirlestir(MAKINA, { name: "Geç Faturalı Gıda A.Ş.", faturali: FY });
    expect(b.faturaTarihi).toBe("2026-11-05");
  });
  it("R22 (triyaj bulgu 1): içe aktarma tipi faturasıza çevirince kalan fatura tarihi silinir; ciro teslim ayına döner", () => {
    const b = iceAktarmaBirlestir({ ...MAKINA, installDate: "2026-10-23" }, { faturali: "Faturasız Yurtiçi" });
    expect("faturaTarihi" in b).toBe(false);
    expect(rapor("2026-10", { customers: [b] }).satisAdet).toBe(1);
    expect(rapor("2026-11", { customers: [b] }).satisAdet).toBe(0);
  });
});

describe("Spec 0184: çapraz ölçümler", () => {
  it("AC-24: Analiz ve makina listesi (maliyet ve parti zinciri) fatura tarihinden etkilenmez", () => {
    const mv = { customers: [MAKINA], stock: [], partStockLog: [], uretimPartileri: [], giderler: [] };
    const mv0 = { ...mv, customers: [{ ...MAKINA, faturaTarihi: undefined }] };
    const temiz = (l) => l.map(({ kayit, ...m }) => m);
    expect(temiz(makinaListesi(mv))).toEqual(temiz(makinaListesi(mv0)));
    const an = (c) => hesaplaAnaliz({ customers: [c], services: [], partSales: [], yedekParcaSatislar: [], parts: [] }, {});
    expect(JSON.stringify(an(MAKINA))).toBe(JSON.stringify(an({ ...MAKINA, faturaTarihi: undefined })));
    for (const f of ["src/lib/analiz.js", "src/lib/makinaMaliyeti.js", "src/lib/makinaStandartMaliyet.js", "src/lib/uretimPartisi.js"]) expect(oku(f), f).not.toMatch(/faturaTarihi|satisGelirTarihi/);
  });
  it("AC-25: tahsilatın ay gruplaması, kasa hareketleri ve gider tarafı fatura tarihini okumaz", () => {
    for (const f of ["src/lib/kasa.js", "src/lib/gider.js", "src/lib/cek.js"]) expect(oku(f), f).not.toMatch(/faturaTarihi|satisGelirTarihi/);
    expect(oku("src/lib/utils.js")).toMatch(/export const tahsilatTarihiOf/);
    expect(yorumsuz(oku("src/lib/utils.js")).match(/export const tahsilatTarihiOf[^\n]*/)[0]).not.toMatch(/faturaTarihi/);
  });
});

// AC-23, C2, R3/3: (a) ve (b) kümesindeki dosyalarda KDV kapılarına kaydın kendi olay tarihi verilmez. (c) kümesi tam yollu ve sayılı:
// liste eskiyince (sayı değişince) tarama kırılır; yeni okuyucu hangi kümeye girdiğini yazmadan eklenemez.
const KAPI_OLAY = /(tahsilEdilecekKdv|satisKdvBolumu|tahsilKdvOrani|kdvBol)\([^;]*?\b(\w+)\.(installDate|date|tarih)\b(?:\s*\|\|\s*[^,]+)?,\s*(?:kdvRates|\2\b|[^,]*,\s*\2\b)/g;
const AB_KUMESI = ["src/lib/aylikRapor.js", "src/components/Finance.jsx", "src/lib/utils.js", "src/lib/satisTahsilat.js", "src/lib/iade.js",
  "src/components/Dashboard.jsx", "src/components/SimpleDealers.jsx", "src/components/customers/detail/deriveCustomerDetail.js",
  "src/components/customers/detail/MachineTimeline.jsx", "src/components/settings/SettingsExport.jsx"];
// (c) kümesi: kart komisyonu tabanı, formların canlı önizlemesi, yazdırma şablonları ve kayıt kartlarının KDV pili (olay tarihinde kalır).
export const C_KUMESI = {
  "src/components/PartSaleForm.jsx": "formun canlı önizlemesi",
  "src/components/YedekParcaSatisForm.jsx": "formun canlı önizlemesi",
  "src/components/ServiceForm.jsx": "formun canlı önizlemesi",
  "src/components/customers/CustomerAddEditForm.jsx": "formun canlı önizlemesi",
  "src/components/customers/CustomerDetailModal.jsx": "servis formunun kart tabanı (svForm)",
  "src/components/ServisPanosu.jsx": "servis formunun kart tabanı",
  "src/lib/kalipSatisi.js": "kart komisyonu tabanı",
  "src/lib/yedekParcaSatis.js": "kart komisyonu tabanı",
  "src/lib/printTemplates.js": "yazdırma şablonu",
  "src/lib/satisTevkifat.js": "kart tabanı ve form özeti",
  "src/components/stock/YedekParcaSatisTab.jsx": "kayıt kartının KDV pili",
};
describe("Spec 0184 taramalar", () => {
  it("AC-23: (a) ve (b) kümesinde KDV kapısına olay tarihi verilmez; (c) kümesi tam yollu ve gerekçeli", () => {
    for (const f of AB_KUMESI) {
      const s = yorumsuz(oku(f));
      const olay = [...s.matchAll(KAPI_OLAY)].filter(m => !(m[1] === "tahsilKdvOrani" && m[2] === "p" && m[3] === "tarih")); // makina ödemesinin kendi tarihi (C7)
      expect(olay.map(m => m[0].slice(0, 90)), f).toEqual([]);
    }
    // (c) kümesindeki her dosya gerçekten olay tarihinden okuyor (liste eskiyince kırılır) ve (a)/(b) ile kesişmiyor.
    for (const f of Object.keys(C_KUMESI)) {
      expect(AB_KUMESI.includes(f), f).toBe(false);
      expect(/(tahsilEdilecekKdv|satisKdvBolumu|tahsilKdvOrani|getKdvRateForDate)\(/.test(oku(f)), f).toBe(true);
    }
    // KDV kapısını çağıran her src dosyası iki listeden birinde ya da gider tarafında (bu spec'in kapsamı dışında).
    const KAPSAM_DISI = new Set(["src/lib/gider.js", "src/components/GiderForm.jsx", "src/components/settings/SettingsKdv.jsx", "src/lib/ihracKayitli.js",
      "src/components/Customers.jsx"]);
    const cagiran = tumDosyalar("src").filter(f => /(tahsilEdilecekKdv|satisKdvBolumu|tahsilKdvOrani|getKdvRateForDate)\(/.test(yorumsuz(oku(f))));
    for (const f of cagiran) expect(AB_KUMESI.includes(f) || f in C_KUMESI || KAPSAM_DISI.has(f) || f === "src/lib/utils.js", f).toBe(true);
  });
  it("C2: ekranlar ve motorlar kendi 'fatura tarihi varsa onu al' ifadesini yazmaz", () => {
    for (const f of tumDosyalar("src")) {
      if (f === "src/lib/utils.js" || f === "src/lib/faturaTarihi.js") continue;
      const k = yorumsuz(oku(f));
      expect(k, f).not.toMatch(/\.faturaTarihi\s*(\|\||\?\?)\s*[\w.?]*(installDate|\.date|\.tarih)/);
      expect(k, f).not.toMatch(/\.faturaTarihi\s*\?[^:;]+:\s*[\w.?]*(installDate|\.date|\.tarih)/);
    }
  });
  it("AC-27: yeni izin, veri bölümü, sunucu kuralı ve kilit alanı yok", () => {
    for (const f of ["electron/serverAuth.cjs", "electron/server.cjs", "src/lib/permissions.js", "src/components/settings/serverPermissionDefs.js", "src/lib/kilitAlanlari.js", "src/lib/merge.js", "src/lib/bolumAdlari.js"])
      // Spec 0186 ile: fatura tarihi takibinin ayar alanı (`faturaTarihiEsikAy`) serverAuth'ta eşlenir; o tek ad ayıklanır.
      expect(oku(f).replace(/faturaTarihiEsikAy/g, ""), f).not.toMatch(/faturaTarihi|satisGelirTarihi/);
  });
  it("AC-30 / C8: tek okuma yolunun adı satisGelirTarihi; maliTarih adı yok; Kâr ve Vergi'nin mali girdisi ve maliyet ailesi dokunulmadı", () => {
    for (const f of tumDosyalar("src")) expect(oku(f), f).not.toMatch(/\bmaliTarih/);
    expect(oku("src/lib/utils.js")).toMatch(/export const satisGelirTarihi = /);
    expect(oku("src/lib/karVergi.js")).toMatch(/MALI_ALANLAR/);
  });
});
