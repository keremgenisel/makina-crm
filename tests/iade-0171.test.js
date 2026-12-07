// Spec 0171: satıştan iade (makina). Motor, dönüş, borç, rapor, Kâr ve Vergi, kasa, maliyet, dışa aktarma ve kaynak taramaları.
// Kıyas (AC-31) `iade-0171-kiyas.test.js`'te; ekranlar `ui/iade-0171*.test.jsx`'te.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import {
  iadeDogrula, iadeGoruntusu, iadeTipUyarisi, iadeOzeti, iadeKzToplami, iadeOdemeDogrula, iadeOdemeSiniri, geriOdemeyiBirak,
  partiIadeSayisi, iadeExportHucreleri, IADE_EXPORT_HEAD, IADE_METIN, IADE_ODEME_TUR, satisIadesi,
} from "../src/lib/iade";
import { makinaDonusPlani, iadeDonusuGeriAlPlani, IADE_STOK_NOTU, stoktaAyniMakinaVarMi } from "../src/lib/makinaDonusu";
import { calcKalanBorc, calcCiro, customerHasAnyDebt, iadeBorcPayi, satisKdvBolumu } from "../src/lib/utils";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { donemKaynaklari, donemHesabi, ELLEDEN_OTOYA, KZ_SATIR } from "../src/lib/karVergi";
import { hesapBakiyeleri, hareketOzeti, hareketDuzenlemeDurumu, hesapTasimaPlani, IADE_BAGSIZ_NEDENI } from "../src/lib/kasa";
import { makinaListesi } from "../src/lib/makinaMaliyeti";
import { partiGenelPaylari, partiHesabi, partiMaliyetSapmalari } from "../src/lib/makinaStandartMaliyet";
import { partiUretimOzeti, satirDurumu as _x } from "../src/lib/stokDurumu";
import { satirDurumu, PILLER } from "../src/lib/musteriDurumu";
import { finansOzetiHesapla, finansOzetiSatirlari } from "../src/components/settings/SettingsExport";
import { HAREKET_COP_TUR, iadeCopEtiketi } from "../src/lib/copKutusu";
import { musteriBagliSayilar, bagliKayitOzeti, iadeKaskadMi } from "../src/lib/musteriKaskad";
import { IADE_TIPI } from "../src/lib/stokHareketi";
import * as V from "./fixtures/0171-veri";

void _x;
const oku = (f) => fs.readFileSync(f, "utf-8");
const yorumsuz = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const KDV = V.KDV;
const iadeOf = (c, o = {}) => { const v = iadeDogrula({ tarih: "2026-09-15", ...o }, { musteri: c, iadeler: [], bugun: "2027-01-10", kdvRates: KDV, payments: V.PAYMENTS }); return { id: 9001, ...v.kayit }; };

describe("Spec 0171 A: doğrulama ve dondurma (R1–R7, Karar 34)", () => {
  it("AC-1 / AC-4: tutar girilmez, satıştan dondurulur; satış başına tek iade", () => {
    const i = iadeOf(V.C_PARTI);
    expect(i.satisTur).toBe("makina");
    expect(i.satisId).toBe(11);
    expect(i.donmus.netTutar).toBe(100000); // gercekSatisBedeli: fabrika satış bedeli
    expect(i.donmus.ciro).toBeCloseTo(calcCiro(V.C_PARTI, KDV, V.PAYMENTS), 2);
    const b = satisKdvBolumu(V.C_PARTI.faturali, V.C_PARTI.faturaBedeli, V.C_PARTI.installDate, KDV, V.C_PARTI);
    expect(i.donmus.bizKdv).toBeCloseTo(b.bizKdv, 2);
    expect(iadeDogrula({ tarih: "2026-09-15" }, { musteri: V.C_PARTI, iadeler: [i], bugun: "2027-01-10", kdvRates: KDV }).hata.satis).toBe(IADE_METIN.zatenVar);
    // Çöpteki iade ikinci iadeyi engellemez (R8/2).
    expect(iadeDogrula({ tarih: "2026-09-15" }, { musteri: V.C_PARTI, iadeler: [{ ...i, deletedAt: "x" }], bugun: "2027-01-10", kdvRates: KDV }).hata).toBeNull();
  });
  it("AC-45 / AC-47: tarih takvimde, gelecek değil, satıştan önce değil; metin 200 karakter", () => {
    const h = (f) => iadeDogrula(f, { musteri: V.C_PARTI, iadeler: [], bugun: "2027-01-10", kdvRates: KDV }).hata;
    expect(h({ tarih: "2026-02-30" }).tarih).toBe(IADE_METIN.tarihYok);
    expect(h({ tarih: "2027-02-01" }).tarih).toBe(IADE_METIN.gelecek);
    expect(h({ tarih: "2026-03-01" }).tarih).toBe(IADE_METIN.satistanOnce);
    expect(h({ tarih: "2026-09-01", neden: "x".repeat(201) }).neden).toBe(IADE_METIN.uzun);
    expect(h({ tarih: "2026-09-01" })).toBeNull();
    expect(iadeDogrula({ tarih: "2026-09-01" }, { musteri: { ...V.C_PARTI, deletedAt: "x" } }).hata.satis).toBe(IADE_METIN.satisYok);
  });
  it("AC-50 / Karar 42: döviz satışta kur zorunlu, para birimi satıştan", () => {
    const usd = { ...V.C_PARTI, id: 77, currency: "USD" };
    const h = iadeDogrula({ tarih: "2026-09-01" }, { musteri: usd, iadeler: [], bugun: "2027-01-10", kdvRates: KDV });
    expect(h.hata.kur).toBe(IADE_METIN.kurYok);
    const k = iadeDogrula({ tarih: "2026-09-01", kur: "41,25" }, { musteri: usd, iadeler: [], bugun: "2027-01-10", kdvRates: KDV }).kayit;
    expect(k.paraBirimi).toBe("USD");
    expect(k.kur).toBe(41.25);
    expect(iadeDogrula({ tarih: "2026-09-01", kur: "40" }, { musteri: V.C_PARTI, iadeler: [], bugun: "2027-01-10", kdvRates: KDV }).kayit.kur).toBeUndefined();
  });
  it("AC-38 / Karar 44: satış sonradan değişirse iade rakamı aynı, uyarı yazılır", () => {
    const i = iadeOf(V.C_TEV);
    expect(i.donmus.tevkifatPay).toBe(5);
    expect(iadeTipUyarisi(i, V.C_TEV, KDV)).toBeNull();
    const degismis = { ...V.C_TEV, tevkifatli: false };
    expect(iadeTipUyarisi(i, degismis, KDV)).toBe(IADE_METIN.tipDegisti);
    expect(iadeGoruntusu(degismis, { kdvRates: KDV }).bizKdv).not.toBe(i.donmus.bizKdv);
  });
});

describe("Spec 0171 B: stoğa dönüş (R16–R19, C3, Karar 38, 39)", () => {
  it("AC-16 / AC-17 / AC-18 / AC-41 / AC-43: dönen satır iadeId, parti, üretim tarihi, kalıp çapı ve kiti taşır, satışa hazır döner; kütük yeni satıra bağlanır", () => {
    const p = makinaDonusPlani(V.C_TEV, { stock: V.STOCK, partStockLog: V.PART_STOCK_LOG, yeniId: 7999, bugun: "2026-09-15", iadeId: 9001 });
    expect(p.satir).toMatchObject({ id: 7999, model: "AK100", serialNo: "S-10", partiId: 801, iadeId: 9001, note: IADE_STOK_NOTU, addedDate: "2026-09-15" });
    expect(p.satir.kalipCapi).toEqual(V.C_TEV.kalipCapi);
    expect(p.satir.parcalar).toEqual([{ partId: "50", miktar: 2 }]);
    expect(p.satir.uretimTarihi).toBe("2026-02-01"); // AC-17: satış kaydının üretim tarihi
    expect(p.satir.partiId).toBe(801); // AC-18
    expect(p.satir.uretimDurumu).toBeUndefined(); // AC-43: satışa hazır (boş alan kuralı)
    const log = p.logBagla(V.PART_STOCK_LOG);
    expect(log.find(l => l.id === 7101).referansId).toBe(7999);
    expect(log.find(l => l.id === 7102).referansId).toBe(702);
  });
  it("AC-42 / R16/3: iade yolu stokta aynı makina olsa da satır yazar (uyarı); silme yolu yazmaz", () => {
    const stok = [...V.STOCK, { id: 800, model: "AK100", serialNo: "S-10" }];
    expect(stoktaAyniMakinaVarMi(V.C_TEV, stok)).toBe(true);
    expect(makinaDonusPlani(V.C_TEV, { stock: stok, yeniId: 1, bugun: "2026-09-15", iadeId: 1 }).cakisma).toBe(true);
    expect(makinaDonusPlani(V.C_TEV, { stock: stok, yeniId: 1, bugun: "2026-09-15" })).toBeNull();
  });
  it("AC-20 / Karar 38: iade silinince satır yeniden düşülür; satır stokta değilse iade silinemez", () => {
    const i = { id: 9001 };
    const stok = [...V.STOCK, { id: 7999, model: "AK100", serialNo: "S-10", iadeId: 9001 }];
    const g = iadeDonusuGeriAlPlani(i, V.C_TEV, stok);
    expect(g.satirId).toBe(7999);
    expect(g.logBagla([{ id: 1, tip: "makina_uretimi", referansId: 7999 }])[0].referansId).toBe(701);
    expect(iadeDonusuGeriAlPlani(i, V.C_TEV, V.STOCK)).toBeNull();
    expect(iadeDonusuGeriAlPlani(i, V.C_TEV, [{ ...stok[1], deletedAt: "x" }])).toBeNull();
  });
});

describe("Spec 0171 C: borç (R14, R14/2, Karar 36, 45)", () => {
  it("AC-13 / AC-21: iade borçtan dondurulmuş ciroyu düşer; verilmezse eski hesap", () => {
    const i = iadeOf(V.C_PARTI);
    const once = calcKalanBorc(V.C_PARTI, V.PAYMENTS, KDV);
    expect(once).toBeGreaterThan(0);
    expect(calcKalanBorc(V.C_PARTI, V.PAYMENTS, KDV, [i])).toBe(0);
    expect(iadeBorcPayi([i], 11)).toBeCloseTo(i.donmus.ciro, 2);
    expect(iadeBorcPayi([{ ...i, deletedAt: "x" }], 11)).toBe(0);
    expect(customerHasAnyDebt({ ...V.C_PARTI, kalanBorc: once }, [], [], undefined, [], { payments: V.PAYMENTS, kdvRates: KDV, iadeler: [i] })).toBe(false);
    expect(customerHasAnyDebt({ ...V.C_PARTI, kalanBorc: once }, [], [], undefined, [], { payments: V.PAYMENTS, kdvRates: KDV })).toBe(true);
  });
});

describe("Spec 0171 D: aylık rapor (R9–R11, R13, Karar 45)", () => {
  const i = iadeOf(V.C_PARTI); // iade 2026-09; satış 2026-04
  const sv = (o) => V.satisVeri(o);
  it("AC-8 / AC-9 / AC-10: satışın ayı değişmez; iadenin ayında ciro ve KDV düşer", () => {
    const n = (r) => r.ozet.ciroNet.TRY;
    const nisan0 = hesaplaAylikRapor(sv(), "2026-04", V.satisSecenek), nisan1 = hesaplaAylikRapor(sv({ iadeler: [i] }), "2026-04", V.satisSecenek);
    expect(JSON.stringify(nisan1.ozet)).toBe(JSON.stringify(nisan0.ozet));
    const eyl0 = hesaplaAylikRapor(sv(), "2026-09", V.satisSecenek), eyl1 = hesaplaAylikRapor(sv({ iadeler: [i] }), "2026-09", V.satisSecenek);
    expect(eyl0.satistanIade).toBeUndefined();
    expect(eyl1.satistanIade.adet).toBe(1);
    expect(n(eyl0) - n(eyl1)).toBeCloseTo(100000, 2);
    expect((eyl0.toplamKdv?.TRY ?? 0) - (eyl1.toplamKdv?.TRY ?? 0)).toBeCloseTo(i.donmus.bizKdv, 2);
  });
  it("AC-10: faturasız satışın iadesinde KDV düşülmez (yalnız ciro)", () => {
    const fs0 = { ...V.C_PARTI, faturali: "Faturasız Yurtiçi" };
    const fi = { ...iadeOf(fs0), id: 9002 };
    expect(fi.donmus.bizKdv).toBe(0);
    expect(fi.donmus.toplamKdv).toBe(0);
    const customers = V.CUSTOMERS.map(c => (c.id === 11 ? fs0 : c));
    const r0 = hesaplaAylikRapor(sv({ customers }), "2026-09", V.satisSecenek), r1 = hesaplaAylikRapor(sv({ customers, iadeler: [fi] }), "2026-09", V.satisSecenek);
    expect(r1.toplamKdv?.TRY ?? 0).toBeCloseTo(r0.toplamKdv?.TRY ?? 0, 2);
    expect(r0.ozet.ciroNet.TRY - r1.ozet.ciroNet.TRY).toBeCloseTo(100000, 2);
  });
  it("AC-11: KDV istisnalı ve ihraç kayıtlı satışın iadesinde satışın kuralı uygulanır (KDV düşülmez, işaret donar)", () => {
    const ist = iadeOf({ ...V.C_PARTI, kdvIstisnali: true, tesvikBelgeNo: "T-1" });
    expect(ist.donmus).toMatchObject({ istisna: true, bizKdv: 0, toplamKdv: 0 });
    expect(ist.donmus.ihrac).toBeUndefined();
    const ih = iadeOf({ ...V.C_PARTI, ihracKayitli: true });
    expect(ih.donmus.ihrac).toBe(true);
    expect(ih.donmus.bizKdv).toBe(0);
    expect(ih.donmus.ertelenenKdv).toBeGreaterThan(0);
    expect(ih.donmus.istisna).toBeUndefined();
    // Satış sonradan sıradan faturalıya dönerse uyarı (işaretin dondurulduğu kanıtı).
    expect(iadeTipUyarisi(ist, V.C_PARTI, KDV)).toBe(IADE_METIN.tipDegisti);
    expect(iadeOzeti([{ ...ih, id: 1 }], {}).ertelenen.TRY).toBe(ih.donmus.ertelenenKdv);
  });
  it("AC-52: tevkifatlı satışın iadesinde alıcının beyan payı ters işaretle görünür", () => {
    const ti = { ...iadeOf(V.C_TEV), id: 9003 };
    expect(ti.donmus.tevkifat).toBeGreaterThan(0);
    const r = hesaplaAylikRapor(sv({ iadeler: [ti] }), "2026-09", V.satisSecenek);
    expect(r.satistanIade.aliciBeyan.TRY).toBeCloseTo(ti.donmus.tevkifat, 2);
    const h = buildAylikRaporHtml(r, { name: "X" });
    expect(h).toMatch(/Alıcının beyanından düşen KDV \(tevkifat\)[\s\S]{0,200}-/);
    expect(iadeOzeti([i], {}).aliciBeyan).toBeUndefined(); // tevkifatsız iadede alan yok
  });
  it("AC-12 / AC-51: çıktıda SATIŞTAN İADE kutusu ve KDV dipnotu; iade yokken yok", () => {
    const h1 = buildAylikRaporHtml(hesaplaAylikRapor(sv({ iadeler: [i] }), "2026-09", V.satisSecenek), { name: "X" });
    expect(h1).toMatch(/SATIŞTAN İADE/);
    expect(h1).toContain(IADE_METIN.kdvDipnot);
    const h0 = buildAylikRaporHtml(hesaplaAylikRapor(sv(), "2026-09", V.satisSecenek), { name: "X" });
    expect(h0).not.toMatch(/SATIŞTAN İADE/);
  });
  it("AC-13 / Karar 45: rapor alacağı iadeli borçla", () => {
    // Saklı kalanBorc iadeden öncesine aittir; iadesi olan müşteride okuma anında iadeli borç kullanılır.
    const customers = V.CUSTOMERS.map(c => (c.id === 11 ? { ...c, kalanBorc: 50000 } : c));
    const r0 = hesaplaAylikRapor(sv({ customers }), "2026-09", V.satisSecenek), r1 = hesaplaAylikRapor(sv({ customers, iadeler: [i] }), "2026-09", V.satisSecenek);
    expect((r0.ozet.alacak.TRY || 0) - (r1.ozet.alacak.TRY || 0)).toBeCloseTo(50000, 2);
  });
  it("AC-50 / Karar 42: döviz iade özeti lira karşılığını iadenin kuruyla verir; kursuz sayılır", () => {
    const o = iadeOzeti([{ id: 1, satisTur: "makina", satisId: 1, tarih: "2026-09-02", paraBirimi: "USD", kur: 40, donmus: { netTutar: 100, bizKdv: 20 } },
      { id: 2, satisTur: "makina", satisId: 2, tarih: "2026-09-03", paraBirimi: "EUR", donmus: { netTutar: 10, bizKdv: 0 } }], { baslangic: "2026-09-01", bitis: "2026-09-30" });
    expect(o.tlK).toBe(400000);
    expect(o.kursuz).toBe(1);
    expect(o.net).toEqual({ USD: 100, EUR: 10 });
  });
});

describe("Spec 0171 E: Kâr ve Vergi (R12, Karar 41, 42, 46)", () => {
  it("AC-14 / AC-37: İade satırı otomatik; elle değer düzeltme sayılır", () => {
    expect(ELLEDEN_OTOYA).toContain(KZ_SATIR.IADE);
    const D = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: {} };
    const i = iadeOf(V.C_PARTI);
    const k = donemKaynaklari(D, V.kzVeri({ iadeler: [i] }));
    const h = (iadeler) => donemHesabi(D, { kaynak: donemKaynaklari(D, V.kzVeri({ iadeler })), turler: V.kzVeri().turler, factory: { name: "X" }, vergiAyarlari: {}, donemler: [D], bugun: "2027-01-10" });
    void k;
    const satir = h([i]).tablo.satirlar.find(s => s.id === KZ_SATIR.IADE);
    expect(satir.kaynak).toBe("oto");
    expect(satir.oneriK).toBe(10000000);
    expect(h([]).tablo.satirlar.find(s => s.id === KZ_SATIR.IADE).oneriK).toBe(0);
    expect(iadeKzToplami([{ tlK: 5 }, null, { tlK: 7 }])).toBe(12);
  });
});

describe("Spec 0171 F: kasa ve geri ödeme (R23, R23/2, R25, Karar 40)", () => {
  const i = { ...iadeOf(V.C_PARTI), id: 9001 };
  const H = [{ id: 51, ad: "Banka", tur: "banka", paraBirimi: "TRY" }, { id: 52, ad: "USD", tur: "banka", paraBirimi: "USD" }, { id: 53, ad: "Kapalı", tur: "kasa", paraBirimi: "TRY", kapali: true }];
  it("AC-24: hesap zorunlu, aynı para birimi, açık; sınır tahsil edilen eksi öteki geri ödemeler", () => {
    const d = (f, hareketler = []) => iadeOdemeDogrula({ tarih: "2026-09-16", ...f }, { iade: i, hesaplar: H, payments: V.PAYMENTS, hareketler, bugun: "2027-01-10" });
    expect(d({ tutar: "100" }).hata.hesapId).toBe(IADE_METIN.odemeHesapYok);
    expect(d({ hesapId: 52, tutar: "100" }).hata.hesapId).toBe(IADE_METIN.odemeHesapPb);
    expect(d({ hesapId: 53, tutar: "100" }).hata.hesapId).toBe(IADE_METIN.odemeHesapKapali);
    expect(iadeOdemeSiniri(i, { payments: V.PAYMENTS })).toEqual({ tahsil: 30000, kalan: 30000 });
    expect(d({ hesapId: 51, tutar: "30.000,01" }).hata.tutar).toMatch(/30\.000/);
    const ok = d({ hesapId: 51, tutar: "20000" });
    expect(ok.hareket).toMatchObject({ tur: IADE_ODEME_TUR, iadeId: 9001, hesapId: 51, tutar: 20000 });
    expect(d({ hesapId: 51, tutar: "15000" }, [{ id: 1, ...ok.hareket }]).hata.tutar).toBeTruthy();
    expect(d({ hesapId: 51, tutar: "2.400" }).hata.tutar).toBeTruthy(); // belirsiz sayı
  });
  it("AC-25: geri ödeme girilmeden de iade geçerlidir (kayıt doğar, borç düşer)", () => {
    const v = iadeDogrula({ tarih: "2026-09-15" }, { musteri: V.C_PARTI, iadeler: [], bugun: "2027-01-10", kdvRates: KDV, payments: V.PAYMENTS });
    expect(v.hata).toBeNull();
    expect(v.kayit).toBeTruthy();
    expect(calcKalanBorc(V.C_PARTI, V.PAYMENTS, KDV, [{ id: 1, ...v.kayit }])).toBe(0);
  });
  it("Triyaj M25 / R23/2: iade geri ödemesi olan hesap silinirken hesapsız bırakılamaz", () => {
    const m = { id: 1, tur: IADE_ODEME_TUR, tarih: "2026-09-16", tutar: 5000, hesapId: 51, iadeId: 9001 };
    const plan = hesapTasimaPlani(H[0], [m], {}, H);
    expect(plan.nedenler.hesapsiz.some(n => n.includes("hesapsız bırakılamaz") && n.toLocaleLowerCase("tr-TR").includes("geri ödeme"))).toBe(true);
    expect(hesapTasimaPlani(H[0], [], {}, H).nedenler.hesapsiz).toEqual([]);
  });
  it("Triyaj bulgu 4 / R25: bağı düşmüş ya da iadesi bulunmayan geri ödeme düzenlenmez, yalnız silinir", () => {
    const m = { id: 1, tur: IADE_ODEME_TUR, tarih: "2026-09-16", tutar: 5000, hesapId: 51, iadeId: 9001 };
    expect(hareketDuzenlemeDurumu(geriOdemeyiBirak(m))).toEqual({ duzenlenebilir: false, silinebilir: true, neden: IADE_BAGSIZ_NEDENI });
    expect(hareketDuzenlemeDurumu(m, { iadeVar: () => false }).duzenlenebilir).toBe(false);
    expect(hareketDuzenlemeDurumu(m, { iadeVar: (id) => String(id) === "9001" }).duzenlenebilir).toBe(true);
  });
  it("AC-24: geri ödeme hesaptan çıkar; özet yalnız varken alan taşır", () => {
    const m = { id: 1, tur: IADE_ODEME_TUR, tarih: "2026-09-16", tutar: 5000, hesapId: 51, iadeId: 9001 };
    const b0 = hesapBakiyeleri(V.HESAPLAR, V.HAREKETLER, { payments: V.PAYMENTS, bugun: "2027-01-10" });
    const b1 = hesapBakiyeleri(V.HESAPLAR, [...V.HAREKETLER, m], { payments: V.PAYMENTS, bugun: "2027-01-10" });
    const bak = (b) => (b instanceof Map ? b.get(51) ?? b.get("51") : b[51]);
    expect(bak(b0).bakiyeK - bak(b1).bakiyeK).toBe(500000);
    const ar = { baslangic: "2026-09-01", bitis: "2026-09-30" };
    expect(hareketOzeti(V.HAREKETLER, ar, b0).iadeOdemesi).toBeUndefined();
    expect(hareketOzeti([...V.HAREKETLER, m], ar, b1).iadeOdemesi).toBeTruthy();
    expect(hareketDuzenlemeDurumu(m).duzenlenebilir).toBe(true);
    expect(HAREKET_COP_TUR[IADE_ODEME_TUR]).toBeTruthy();
  });
  it("AC-26 / R25: geri ödemeyi bırakmak bağı düşürür, açıklamaya not yazar", () => {
    const b = geriOdemeyiBirak({ id: 1, tur: IADE_ODEME_TUR, iadeId: 9, aciklama: "ilk" });
    expect(b.iadeId).toBeUndefined();
    expect(b.aciklama).toBe(`ilk · ${IADE_METIN.birakNotu}`);
  });
});

describe("Spec 0171 G: maliyet ve parti (R26, R29, Karar 35)", () => {
  it("AC-27 / AC-36: makina listesinden müşteri kolu düşer, dönen stok satırı sayılır; parti adedi aynı, satıldı azalır", () => {
    const i = { ...iadeOf(V.C_PARTI), id: 9001 };
    const p = makinaDonusPlani(V.C_PARTI, { stock: V.STOCK, partStockLog: V.PART_STOCK_LOG, yeniId: 7998, bugun: "2026-09-15", iadeId: 9001 });
    const mv0 = V.maliyetVeri(), mv1 = V.maliyetVeri({ stock: [p.satir, ...V.STOCK], partStockLog: p.logBagla(V.PART_STOCK_LOG), iadeler: [i] });
    const l0 = makinaListesi(mv0), l1 = makinaListesi(mv1);
    expect(l1.length).toBe(l0.length);
    const pp0 = partiGenelPaylari(mv0, "2027-01-10").partiler.find(x => x.id === 801), pp1 = partiGenelPaylari(mv1, "2027-01-10").partiler.find(x => x.id === 801);
    expect(pp1.adet).toBe(pp0.adet);
    expect(pp1.makinaBasiK).toBe(pp0.makinaBasiK);
    const pu0 = partiUretimOzeti({ stock: V.STOCK, customers: V.CUSTOMERS, uretimPartileri: [V.PARTI] }, 801);
    const pu1 = partiUretimOzeti({ stock: [p.satir, ...V.STOCK], customers: V.CUSTOMERS, uretimPartileri: [V.PARTI], iadeler: [i] }, 801);
    expect(pu1.toplam.satildi).toBe(pu0.toplam.satildi - 1);
    const ph = partiHesabi(V.PARTI, mv1, { bugun: "2027-01-10", partiPay: pp1, modeller: V.MODELLER });
    expect(ph).toBeTruthy();
  });
  it("AC-19: dönen makina dönüş ayının üretimi sayılmaz (üretim tarihi satışın kaydından)", () => {
    const p = makinaDonusPlani(V.C_PARTI, { stock: V.STOCK, partStockLog: V.PART_STOCK_LOG, yeniId: 7998, bugun: "2026-09-15", iadeId: 9001 });
    const m = makinaListesi(V.maliyetVeri({ stock: [p.satir, ...V.STOCK], partStockLog: p.logBagla(V.PART_STOCK_LOG), iadeler: [{ id: 9001, satisTur: "makina", satisId: 11 }] }))
      .find(x => x.anahtar === "stok:7998");
    expect(m.uretimTarihi).toBe("2026-02-10");
    expect(m.uretimTarihi.slice(0, 7)).not.toBe("2026-09");
  });
  const kapali = (makinalar) => ({ ...V.PARTI, planlananAdetler: undefined, bitisAy: "2026-06",
    kapanisMaliyeti: { kapanisGunu: "2026-07-01", makinalar, planlar: {}, havuzK: 3000, makinaBasiK: 1000, adet: 3, durum: "tamam", neden: null } });
  const GORUNTU = { "musteri:11": { direktK: 1234500, eksikSayisi: 0, payK: 1000, tarihsiz: false }, "musteri:10": { direktK: 100, eksikSayisi: 0, payK: 1000, tarihsiz: false },
    "stok:703": { direktK: 200, eksikSayisi: 0, payK: 1000, tarihsiz: false } };
  const iadeli = () => {
    const p = makinaDonusPlani(V.C_PARTI, { stock: V.STOCK, partStockLog: V.PART_STOCK_LOG, yeniId: 7998, bugun: "2026-09-15", iadeId: 9001 });
    const parti = kapali(GORUNTU);
    return { parti, mv: V.maliyetVeri({ stock: [p.satir, ...V.STOCK], partStockLog: p.logBagla(V.PART_STOCK_LOG), uretimPartileri: [parti],
      iadeler: [{ id: 9001, satisTur: "makina", satisId: 11, tarih: "2026-09-15" }] }) };
  };
  it("AC-28: kapanmış partinin donmuş maliyeti iadeden sonra değişmez (dönen satır satışın görüntü kaydıyla bulunur)", () => {
    const { parti, mv } = iadeli();
    const ph = partiHesabi(parti, mv, { bugun: "2027-01-10", modeller: V.MODELLER });
    expect(ph.dondurma.dondurulmamis).toBe(0);
    expect(ph.satirlar.find(r => r.model === "AK120").direktK).toBe(1234500);
    const once = partiHesabi(parti, V.maliyetVeri({ uretimPartileri: [parti] }), { bugun: "2027-01-10", modeller: V.MODELLER });
    expect(ph.satirlar.map(r => r.direktK).sort()).toEqual(once.satirlar.map(r => r.direktK).sort());
  });
  it("AC-29: kapanmış partide iade sapma kutusunu konuşturmaz (direkt toplamı iadeden önceyle aynı)", () => {
    const { parti, mv } = iadeli();
    const opt = { modeller: V.MODELLER };
    expect(JSON.stringify(partiMaliyetSapmalari(mv, opt))).toBe(JSON.stringify(partiMaliyetSapmalari(V.maliyetVeri({ uretimPartileri: [parti] }), opt)));
  });
  it("AC-30: parti ibaresi iade edilen stok satırlarını sayar", () => {
    expect(partiIadeSayisi([{ id: 1, partiId: 801, iadeId: 5 }, { id: 2, partiId: 801 }, { id: 3, partiId: 801, iadeId: 6, deletedAt: "x" }], 801)).toBe(1);
    expect(IADE_METIN.partiIbaresi(2)).toBe("2 makina iade edildi, stokta.");
  });
});

describe("Spec 0171 H: liste, dışa aktarma, çöp kutusu (R15, R30)", () => {
  const i = { ...iadeOf(V.C_PARTI), id: 9001 };
  it("AC-15: müşteri raporunun sonunda iki sütun; Finans Özeti iade satırı yalnız varken", () => {
    expect(IADE_EXPORT_HEAD).toEqual(["İade Tutarı", "İade Tarihi"]);
    expect(iadeExportHucreleri(V.C_PARTI, [i])).toEqual([100000, "2026-09-15"]);
    expect(iadeExportHucreleri(V.C_TEV, [i])).toEqual(["", ""]);
    const fo0 = finansOzetiHesapla({ customers: V.CUSTOMERS, kdvRates: KDV });
    const fo1 = finansOzetiHesapla({ customers: V.CUSTOMERS, kdvRates: KDV, iadeler: [i] });
    expect(fo0.iade).toBeUndefined();
    expect(fo1.net.TRY).toBeCloseTo(fo0.net.TRY - 100000, 2);
    expect(finansOzetiSatirlari(fo1).some(r => r[0] === "Satıştan İade (KDV hariç)")).toBe(true);
    expect(finansOzetiSatirlari(fo0).some(r => r[0] === "Satıştan İade (KDV hariç)")).toBe(false);
  });
  it("AC-54: liste pili iade edildi; teslim bekleyenlere girmez", () => {
    const d = satirDurumu({ id: 1, makinaDurumu: "hazir" }, { iadeEdildi: true, borclu: true });
    expect(d.piller).toEqual([PILLER.iade]);
    expect(d.teslimBekliyor).toBe(false);
  });
  it("AC-49: iade müşteri silme kaskadının bağlı kaydıdır; onay sayısı ve özet iadeyi yazar", () => {
    expect(iadeKaskadMi(i, 11)).toBe(true);
    expect(iadeKaskadMi(i, "11")).toBe(true);
    expect(iadeKaskadMi(i, 10)).toBe(false);
    expect(iadeKaskadMi({ ...i, satisTur: "kalip" }, 11)).toBe(false);
    const n = musteriBagliSayilar(11, { iadeler: [i, { ...i, id: 2, deletedAt: "x" }] });
    expect(n.iade).toBe(1);
    expect(bagliKayitOzeti(n)).toBe("1 satıştan iade kaydı");
    expect(musteriBagliSayilar(11, {}).iade).toBe(0);
  });
  it("AC-6 / AC-48: çöp kutusu satırı firma, model, seri ve iade tarihini yazar", () => {
    const e = iadeCopEtiketi(i, V.CUSTOMERS);
    expect(e).toContain("Partili Lokanta");
    expect(satisIadesi([i], 11)).toBe(i);
  });
});

describe("Spec 0171 I: kaynak taramaları (C3, C5, C12; AC-2, AC-3, AC-7, AC-22, AC-32, AC-33, AC-39, AC-40, AC-44, AC-46)", () => {
  it("AC-32 / C3: stoğa dönüş tek planlayıcıda; Customers ve çöp kutusu kendi satırını kurmaz", () => {
    for (const f of ["src/components/Customers.jsx", "src/components/customers/CustomerDetailModal.jsx", "src/components/settings/SettingsTrash.jsx"]) {
      const s = yorumsuz(oku(f));
      expect(s, f).not.toMatch(/GERI_DONEN_STOK_NOTU|IADE_STOK_NOTU/);
    }
    expect(yorumsuz(oku("src/components/Customers.jsx"))).toMatch(/makinaDonusPlani\(/);
  });
  it("AC-33 / C5: iade KDV'si tek kapıdan (satisKdvBolumu); iade.js'te calcKDV yok", () => {
    const s = yorumsuz(oku("src/lib/iade.js"));
    expect(s).not.toMatch(/calcKDV\(|tahsilEdilecekKdv\(/);
    expect(s).toMatch(/satisKdvBolumu\(/);
  });
  it("AC-3 / AC-44: iade tutar alanı yok; formda adet ya da tutar girdisi çizilmez", () => {
    const f = yorumsuz(oku("src/components/customers/detail/IadeBolumu.jsx"));
    expect(f).not.toMatch(/aria-label="İade tutarı"|aria-label="İade adedi"/);
  });
  it("AC-39 / C12: iadeEdildi saklanmaz (türetilir)", () => {
    for (const f of ["electron/db.cjs", "src/lib/iade.js", "src/components/customers/CustomerDetailModal.jsx"]) expect(yorumsuz(oku(f)), f).not.toMatch(/iadeEdildi\s*:\s*(true|false|!|\w+\()/);
    expect(oku("electron/db.cjs")).not.toMatch(/iadeEdildi/);
  });
  it("AC-7: iade kaydı satış kaydına yazmaz (müşteri setter'ı iade akışında çağrılmaz)", () => {
    const s = oku("src/components/customers/CustomerDetailModal.jsx");
    const blok = s.slice(s.indexOf("const iadeKaydet"), s.indexOf("const openEditPayment"));
    expect(blok).not.toMatch(/setCustomers\(/);
    expect(blok).toMatch(/kilitliIse\("customer"/);
  });
  it("AC-2 / AC-22: Extra Kalıp, yedek parça ve servis ekranlarında iade yolu yok; iade parça stoğuna dokunmaz", () => {
    for (const f of ["src/components/PartSaleForm.jsx", "src/components/YedekParcaSatisForm.jsx", "src/components/ServiceForm.jsx", "src/components/stock/YedekParcaSatisTab.jsx"])
      expect(yorumsuz(oku(f)), f).not.toMatch(/iadeDogrula|setIadeler|iade-et|IadeFormu/);
    const tl = yorumsuz(oku("src/components/customers/detail/MachineTimeline.jsx"));
    expect((tl.match(/iade-et/g) || []).length).toBe(1);
    for (const f of ["src/lib/iade.js", "src/lib/makinaDonusu.js"]) expect(yorumsuz(oku(f)), f).not.toMatch(/setPartStock\b|yedekParcaGeriAl|servisParcaGeriAl|stokuUygula/);
  });
  it("AC-39: geri ödeme kendi hareket türüyle yazılır; odeme ve duzeltme türleri bu yolda yok", () => {
    for (const f of ["src/lib/iade.js", "src/components/kasa/IadeOdemeFormu.jsx", "src/components/customers/detail/IadeBolumu.jsx"]) {
      const s = yorumsuz(oku(f));
      expect(s, f).not.toMatch(/tur:\s*"(odeme|duzeltme)"|DUZELTME_TUR\b/);
    }
    expect(yorumsuz(oku("src/lib/iade.js"))).toMatch(/tur:\s*IADE_ODEME_TUR/);
  });
  it("AC-40: iade IADE_TIPI haritasına yazılmaz", () => {
    expect(Object.keys(IADE_TIPI).some(k => /iade|makina_iade/.test(k) && !k.startsWith("set_") && k !== "makina_uretimi")).toBe(false);
    expect(Object.values(IADE_TIPI)).not.toContain(IADE_ODEME_TUR);
    expect(yorumsuz(oku("src/lib/stokHareketi.js"))).not.toMatch(/iadeOdemesi|satistan_iade|satisIade/);
  });
  it("AC-46: bölüm, tablo ve bağ adları sabit; stok hareketi tiplerinden ayrı", () => {
    expect(oku("electron/db.cjs")).toMatch(/CREATE TABLE IF NOT EXISTS iadeler \(/);
    expect(IADE_ODEME_TUR).toBe("iadeOdemesi");
    const tipler = new Set([...Object.keys(IADE_TIPI), ...Object.values(IADE_TIPI)]);
    for (const ad of ["iadeler", "iadeId", IADE_ODEME_TUR]) expect(tipler.has(ad)).toBe(false);
    expect(yorumsuz(oku("src/lib/makinaDonusu.js"))).toMatch(/iadeId/);
  });
  it("AC-23: (ikinci spec) karşı hareket ve ikinci geri almanın etkisizliği R21 ve R21/2'de kayıtlı", () => {
    const sp = oku(fs.existsSync("specs/0171-satistan-iade.md") ? "specs/0171-satistan-iade.md" : "specs/done/0171-satistan-iade.md");
    expect(sp).toMatch(/\*\*R21\.\*\*/);
    expect(sp).toMatch(/\*\*R21\/2\.\*\*/);
  });
  it("Plan §5: sürüm notu", () => {
    const p = oku(fs.existsSync("specs/0171-uygulama-plani.md") ? "specs/0171-uygulama-plani.md" : "specs/done/0171-uygulama-plani.md");
    expect(p).toMatch(/Önce sunucu bilgisayarı/);
    expect(p).toMatch(/\*\*düşürür\*\*/);
    expect(p).toMatch(/cust_iade/);
    expect(p).toMatch(/iade_odemesi/);
  });
});
