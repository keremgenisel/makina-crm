// Spec 0168: ortaklar cari hesabı, temettü ve stopajı. Saf motor (ortakCari.js, kasa.js okuyucuları, temettü hatırlatıcısı,
// karVergi oranı) ve kaynak taramaları. Test adları AC-<n> taşır.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  ortakDogrula, payOraniDogrula, payOraniUyarisi, ortakSilinebilirMi, ortakCariDogrula, temettuOnerisi, temettuKirilimi, temettuPlani,
  temettuDagitimlari, stopajOdemeDogrula, stopajOdenmediYap, temettuAciklamasi, ORTAK_CARI_TUR, TEMETTU_STOPAJ_TUR, ORTAK_CARI_YON,
  ORTAK_AD_BOS, ORTAK_AD_UZUN, PAY_ORANI_HATASI, ORTAK_SECILMEDI, ORTAK_YON_HATASI, ORTAK_TARIH_HATASI, ORTAK_GELECEK_HATASI,
  ORTAK_ACIKLAMA_UZUN, ORTAK_KUR_HATASI, ORTAK_IKI_TARAF, ORTAK_CARI_METIN, TEMETTU_ORAN_YOK, TEMETTU_HESAP_HATASI, TEMETTU_BOS,
  temettuIslemKimlikleri, TEMETTU_KILITLI_NEDENI,
} from "../src/lib/ortakCari";
import { BELIRSIZ_HATASI } from "../src/lib/tutarGirdisi";
import { uid } from "../src/lib/utils";
import { hesaplaGiderRaporu } from "../src/lib/gider";
import {
  hesapBakiyeleri, hareketOzeti, hesapsizOdemeler, hesapsizOzeti, ortakCariBakiyeleri, ortakCariEkstresi, avansDogrula, avansBorclari,
  tedarikciAvanslari, hesapTasimaPlani, hesapKullanimDetayi, IKI_TARAF_HATASI, hareketDuzenlemeDurumu, STOPAJ_DUZENLENMEZ_NEDENI,
} from "../src/lib/kasa";
import { temettuStopajOrani, tabloDogrula, ORAN_HATASI } from "../src/lib/karVergi";
import { temettuStopajHatirlatmalari } from "../src/lib/temettuHatirlatma";
import { hareketCopEtiketi, HAREKET_COP_TUR } from "../src/lib/copKutusu";
import { buildMergePlan, MERGE_KEYS } from "../src/lib/merge";
import { YEDEK_PAKETLERI } from "../src/lib/yedekPaketleri";
import { BOLUM_ADLARI } from "../src/lib/bolumAdlari";
import { KASA_EYLEM_IDLERI, KASA_ETKISIZ_IDLERI, GIDER_ACTION_GROUPS } from "../src/components/settings/serverPermissionDefs";
import { KILIT_ALANLARI, AYAR_KILITLI } from "../src/lib/kilitAlanlari";

const ORTAKLAR = [{ id: 71, ad: "Ali Ortak", payOrani: 60 }, { id: 72, ad: "Veli Ortak", payOrani: 40 }];
const HESAPLAR = [{ id: 1, ad: "Ziraat", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: 100000, kapali: false },
  { id: 2, ad: "Dolar", tur: "banka", paraBirimi: "USD", acilisBakiyesi: 1000, kapali: false },
  { id: 3, ad: "Kapalı", tur: "kasa", paraBirimi: "TRY", acilisBakiyesi: 0, kapali: true }];
const BUGUN = "2026-12-03";
const form = (x) => ({ ortakCariId: 71, yon: "cikan", tarih: "2026-11-10", tutar: "5.000", hesapId: 1, aciklama: "Çekiş", ...x });
const dogrula = (x) => ortakCariDogrula(form(x), { ortaklar: ORTAKLAR, hesaplar: HESAPLAR, bugun: BUGUN });
const oc = (id, x) => ({ id, tur: ORTAK_CARI_TUR, tarih: "2026-11-01", tutar: 1000, yon: "giren", ortakCariId: 71, hesapId: 1, ...x });

describe("Spec 0168 A: ortak listesi", () => {
  it("AC-1 / AC-50: ad zorunlu, kırpılır, seksen karakteri aşamaz, aynı ad (Türkçe küçük harfle) ikinci kez eklenemez", () => {
    expect(ortakDogrula({ ad: "  " }, []).hata.ad).toBe(ORTAK_AD_BOS);
    expect(ortakDogrula({ ad: "x".repeat(81) }, []).hata.ad).toBe(ORTAK_AD_UZUN);
    expect(ortakDogrula({ ad: "  İsmail  " }, []).kayit).toEqual({ ad: "İsmail" });
    expect(ortakDogrula({ ad: "ali ortak" }, ORTAKLAR).hata.ad).toMatch(/zaten var/);
    expect(ortakDogrula({ ad: "Ali Ortak" }, ORTAKLAR, 71).hata).toBeNull(); // kendisini düzenlerken çakışma yok
  });
  it("AC-2 / AC-46: pay oranı yüzde; sıfır, negatif, yüzden büyük, üç ondalıklı ve belirsiz reddedilir, boş kabul edilir", () => {
    expect(ortakDogrula({ ad: "A", payOrani: "33,33" }, []).kayit).toEqual({ ad: "A", payOrani: 33.33 });
    for (const v of ["0", "-5", "100,01", "12,345"]) expect(payOraniDogrula(v).hata, v).toBe(PAY_ORANI_HATASI);
    expect(payOraniDogrula("1.500").hata).toBe(BELIRSIZ_HATASI);
    expect(payOraniDogrula("")).toEqual({ deger: null, hata: null });
    expect(ortakDogrula({ ad: "A", payOrani: "" }, []).kayit).not.toHaveProperty("payOrani");
  });
  it("AC-3: oranlar toplamı 100 değilse uyarı, engel değil; oransız listede uyarı yok", () => {
    expect(payOraniUyarisi(ORTAKLAR)).toBeNull();
    expect(payOraniUyarisi([{ id: 1, ad: "A", payOrani: 60 }, { id: 2, ad: "B", payOrani: 30 }])).toBe(ORTAK_CARI_METIN.oranToplami(90));
    expect(payOraniUyarisi([{ id: 1, ad: "A" }])).toBeNull();
  });
  it("AC-4 / AC-39: hareketi olan ortak (çöpteki dahil) silinemez", () => {
    expect(ortakSilinebilirMi(71, [])).toBe(true);
    expect(ortakSilinebilirMi(71, [oc(1, { deletedAt: "2026-11-02T00:00:00Z" })])).toBe(false);
    expect(ortakSilinebilirMi(72, [oc(1)])).toBe(true);
  });
});

describe("Spec 0168 B: ortak cari hareketi", () => {
  it("AC-6 / AC-7 / AC-49: iki yön açıkça yazılır; yönsüz ya da tanınmayan yön reddedilir", () => {
    expect(dogrula({ yon: "giren" }).kayit).toMatchObject({ tur: ORTAK_CARI_TUR, yon: "giren", tutar: 5000, ortakCariId: 71, hesapId: 1 });
    expect(dogrula({}).kayit.yon).toBe("cikan");
    expect(dogrula({ yon: undefined }).hata.yon).toBe(ORTAK_YON_HATASI);
    expect(dogrula({ yon: "yan" }).hata.yon).toBe(ORTAK_YON_HATASI);
  });
  it("AC-8 / AC-9 (C2): ortaksız reddedilir; ortak ile çalışan ya da tedarikçi birlikte dolu olamaz (avans tarafında da)", () => {
    expect(dogrula({ ortakCariId: "" }).hata.ortakCariId).toBe(ORTAK_SECILMEDI);
    expect(dogrula({ ortakCariId: 999 }).hata.ortakCariId).toBe(ORTAK_SECILMEDI);
    expect(dogrula({ calisanId: 5 }).hata.taraf).toBe(ORTAK_IKI_TARAF);
    expect(dogrula({ tedarikciId: 5 }).hata.taraf).toBe(ORTAK_IKI_TARAF);
    expect(avansDogrula({ calisanId: 5, ortakCariId: 71, tutar: "10", tarih: "2026-11-01" }).hatalar.taraf).toBe(IKI_TARAF_HATASI);
    expect(IKI_TARAF_HATASI).toBe(ORTAK_IKI_TARAF);
  });
  it("AC-10 / AC-11: hesaplı hareket bakiyeyi yönüyle değiştirir; hesapsız hiçbir bakiyeye girmez, listede sayılır", () => {
    const h = [oc(1, { yon: "giren", tutar: 3000 }), oc(2, { yon: "cikan", tutar: 500 }), oc(3, { yon: "cikan", tutar: 700, hesapId: null })];
    const b = hesapBakiyeleri(HESAPLAR, h, {}).get("1");
    expect(b.bakiye).toBe(100000 + 3000 - 500);
    const hs = hesapsizOdemeler(h, { baslangic: "2026-01-01", bitis: "2026-12-31" });
    expect(hs.ortakCariAdet).toBe(1);
    expect(hs.liste.map(m => m.id)).toEqual([3]);
    expect(hesapsizOdemeler([], {})).not.toHaveProperty("ortakCariAdet"); // ortaksız veride anahtar yok
  });
  it("AC-40: hesapsız ortak hareketi kapsam dışı bırakılır ve geri alınır", () => {
    const h = [oc(3, { hesapId: null })];
    const kd = [{ id: 1, tur: "hareket", kaynak: null, kayitId: 3, zaman: "z" }];
    const o = hesapsizOzeti(h, {}, HESAPLAR, null, kd);
    expect(o.odeme.liste).toEqual([]);
    expect(o.kapsamDisi.ortakCari).toBe(1);
    expect(hesapsizOzeti(h, {}, HESAPLAR, null, []).odeme.liste.map(m => m.id)).toEqual([3]);
  });
  it("AC-12 / AC-43: döviz hesapta kur zorunlu, donar; bakiye para birimi başına, toplanmaz", () => {
    expect(dogrula({ hesapId: 2, tutar: "100" }).hata.kur).toBe(ORTAK_KUR_HATASI);
    const k = dogrula({ hesapId: 2, tutar: "100", kur: "40,5" }).kayit;
    expect(k).toMatchObject({ tutar: 4050, dovizTutar: 100, kur: 40.5, paraBirimi: "USD", hesapId: 2 });
    const bk = ortakCariBakiyeleri([oc(1, { tutar: 2000 }), { ...k, id: 2, yon: "giren" }]).get("71");
    expect(bk.map(x => [x.paraBirimi, x.bakiyeK])).toEqual([["TRY", 200000], ["USD", 10000]]);
    expect(hesapBakiyeleri(HESAPLAR, [{ ...k, id: 2 }], {}).get("2").bakiye).toBe(1000 - 100);
  });
  it("AC-15 / AC-34 / AC-35 / AC-17: bakiye koyduğu eksi çektiği, saklanmaz; çekiş fazla olabilir ve bakiye eksiye iner", () => {
    const b = ortakCariBakiyeleri([oc(1, { tutar: 1000 }), oc(2, { yon: "cikan", tutar: 4000 })]).get("71");
    expect(b).toEqual([{ paraBirimi: "TRY", girenK: 100000, cikanK: 400000, bakiyeK: -300000 }]);
    expect(dogrula({ tutar: "999.999" }).hata).toBeNull();
    expect(ortakCariBakiyeleri([oc(1, { deletedAt: "z" }), oc(2, { yon: undefined })]).size).toBe(0);
  });
  it("AC-51 / AC-52: açıklama boş olabilir (çekişte uyarı), 200'ü aşamaz; takvimde olmayan ve gelecek tarih reddedilir", () => {
    expect(dogrula({ aciklama: "" }).uyari).toBe(ORTAK_CARI_METIN.aciklamaUyarisi);
    expect(dogrula({ aciklama: "", yon: "giren" }).uyari).toBeNull();
    expect(dogrula({ aciklama: "x".repeat(201) }).hata.aciklama).toBe(ORTAK_ACIKLAMA_UZUN);
    expect(dogrula({ tarih: "2026-02-30" }).hata.tarih).toBe(ORTAK_TARIH_HATASI);
    expect(dogrula({ tarih: "2026-12-04" }).hata.tarih).toBe(ORTAK_GELECEK_HATASI);
    expect(dogrula({ tarih: "2019-01-01" }).hata).toBeNull();
    expect(dogrula({ hesapId: 3 }).hata.hesapId).toMatch(/Kapatılmış/);
  });
  it("AC-16 / AC-54 / AC-58: ekstre tarih sırasıyla yürüyen bakiye; aralıkta devir para birimi başına bir kez; temettü satırı kendi etiketiyle", () => {
    const h = [oc(3, { tarih: "2026-10-05", yon: "cikan", tutar: 300 }), oc(1, { tarih: "2026-09-01", tutar: 1000 }),
      oc(4, { tarih: "2026-11-20", yon: "cikan", tutar: 8500, kaynak: "temettu:9", aciklama: temettuAciklamasi("2025") }),
      { id: 5, tur: TEMETTU_STOPAJ_TUR, tarih: "2026-11-20", tutar: 1500, ortakCariId: 71, odendi: false, vade: "2026-12-26", kaynak: "temettu:9" }];
    const e = ortakCariEkstresi(71, { hareketler: h });
    expect(e.satirlar.map(s => [s.tarih, s.tur, s.bakiyeK])).toEqual([["2026-09-01", "ortakGiren", 100000], ["2026-10-05", "ortakCikan", 70000], ["2026-11-20", "temettu", -780000]]);
    expect(e.satirlar[2].temettu).toEqual({ netK: 850000, stopajK: 150000, brutK: 1000000 });
    expect(e.satirlar[2].hareket.aciklama).toBe("Temettü · 2025");
    const a = ortakCariEkstresi(71, { hareketler: h, aralik: { bas: "2026-10-01", bit: "2026-10-31" } });
    expect(a.devirler).toEqual([{ paraBirimi: "TRY", bakiyeK: 100000 }]);
    expect(a.satirlar.map(s => s.hareket.id)).toEqual([3]);
  });
  it("AC-55: ortak değişince iki ortağın bakiyesi birlikte düzelir (okuma anında)", () => {
    const h = [oc(1, { tutar: 1000 })];
    expect(ortakCariBakiyeleri(h).get("71")[0].bakiyeK).toBe(100000);
    const sonra = ortakCariBakiyeleri([{ ...h[0], ortakCariId: 72 }]);
    expect(sonra.has("71")).toBe(false);
    expect(sonra.get("72")[0].bakiyeK).toBe(100000);
  });
  it("AC-33 / AC-12 / C3: avans okuyucuları ortak hareketinden etkilenmez; hareket özeti ortak toplamını yalnız varken adsız yazar (AC-44)", () => {
    const h = [oc(1), oc(2, { yon: "cikan", tutar: 400 })];
    expect(avansBorclari(h, [])).toEqual(avansBorclari([], []));
    expect([...tedarikciAvanslari(h, [])]).toEqual([]);
    const o = hareketOzeti(h, { baslangic: "2026-11-01", bitis: "2026-11-30" });
    expect(o.ortakCari).toEqual({ adet: 2, girenK: 100000, cikanK: 40000 });
    expect(o.avans.adet).toBe(0);
    expect(hareketOzeti([], { baslangic: "2026-11-01", bitis: "2026-11-30" })).not.toHaveProperty("ortakCari");
  });
  it("AC-45: hesap silinirken ortak hareketi taşınır ya da hesapsız bırakılır; döviz ortak hareketi hesapsız kalamaz", () => {
    const h = [oc(1), oc(2, { hesapId: 2, dovizTutar: 10, kur: 40, paraBirimi: "USD", tutar: 400 })];
    const p = hesapTasimaPlani(HESAPLAR[0], h, {}, HESAPLAR);
    expect(p.nedenler.hesapsiz).toEqual([]);
    expect(p.guncelle(null).hesapHareketleri(h)[0].hesapId).toBeNull();
    expect(hesapKullanimDetayi(1, h, {}).ortakCari).toBe(1);
    const d = hesapTasimaPlani(HESAPLAR[1], h, {}, HESAPLAR);
    expect(d.nedenler.hesapsiz.join(" ")).toMatch(/döviz ortak cari hareketi/);
  });
  it("AC-60: ortak hareketi çek alanı taşımaz", () => {
    expect(dogrula({}).kayit).not.toHaveProperty("cekId");
  });
});

describe("Spec 0168 C: temettü", () => {
  const ayar = { tablolar: [{ from: "2026-01-01", sahis: [], kurum: {}, temettuStopaji: 15 }] };
  it("AC-20 / AC-38: oran tarihli vergi ayarından okunur; ilk tablodan önce oran yok; tablo doğrulaması alanı korur", () => {
    expect(temettuStopajOrani(ayar, "2026-06-01")).toBe(15);
    expect(temettuStopajOrani(ayar, "2025-12-31")).toBeNull();
    expect(temettuStopajOrani({ tablolar: [{ from: "2026-01-01", sahis: [], kurum: {} }] }, "2026-06-01")).toBeNull();
    const t = tabloDogrula({ from: "2026-01-01", sahis: [], kurum: {}, temettuStopaji: "12,5" }, []);
    expect(t.tablo?.temettuStopaji).toBe(12.5);
    expect(tabloDogrula({ from: "2026-01-01", sahis: [], kurum: {}, temettuStopaji: "150" }, []).hata.temettuStopaji).toBe(ORAN_HATASI);
  });
  it("AC-23 / R17: pay oranına göre öneri, kuruş artığı son oranlı ortağa; oransız ortak öneriye girmez", () => {
    const o = temettuOnerisi("100.000,01", [...ORTAKLAR, { id: 73, ad: "Oransız" }]);
    expect([...o.paylar]).toEqual([["71", 6000000], ["72", 4000001]]);
    expect(o.oransiz).toEqual(["Oransız: pay oranı girilmemiş; öneriye girmez."]);
  });
  it("AC-19 / AC-21 / AC-36 / AC-58: iki hareket tek planda; brüt ve oran saklanmaz; açıklama tek sabitten", () => {
    expect(temettuKirilimi(1000000, 15)).toEqual({ brutK: 1000000, stopajK: 150000, netK: 850000 });
    const p = temettuPlani({ yil: "2025", tarih: "2026-11-20", vade: "2026-12-26", hesapId: 1, brutler: { 71: "60.000", 72: "40.000" } },
      { ortaklar: ORTAKLAR, hesaplar: HESAPLAR, oran: 15, bugun: BUGUN, islemId: 9 });
    expect(p.hata).toBeNull();
    expect(p.hareketler).toEqual([
      { tur: ORTAK_CARI_TUR, tarih: "2026-11-20", tutar: 51000, yon: "cikan", ortakCariId: 71, hesapId: 1, aciklama: "Temettü · 2025", kaynak: "temettu:9" },
      { tur: TEMETTU_STOPAJ_TUR, tarih: "2026-11-20", tutar: 9000, ortakCariId: 71, hesapId: null, odendi: false, vade: "2026-12-26", aciklama: "Temettü · 2025", kaynak: "temettu:9" },
      { tur: ORTAK_CARI_TUR, tarih: "2026-11-20", tutar: 34000, yon: "cikan", ortakCariId: 72, hesapId: 1, aciklama: "Temettü · 2025", kaynak: "temettu:9" },
      { tur: TEMETTU_STOPAJ_TUR, tarih: "2026-11-20", tutar: 6000, ortakCariId: 72, hesapId: null, odendi: false, vade: "2026-12-26", aciklama: "Temettü · 2025", kaynak: "temettu:9" },
    ]);
    for (const h of p.hareketler) { expect(h).not.toHaveProperty("brut"); expect(h).not.toHaveProperty("oran"); }
  });
  it("AC-36: biri reddedilirse hiçbiri yazılmaz (ya hep ya hiç); oran yoksa, döviz hesapta, boşta ret", () => {
    const temel = { yil: "2025", tarih: "2026-11-20", vade: "2026-12-26", hesapId: 1, brutler: { 71: "60.000", 72: "abc" } };
    const ctx = { ortaklar: ORTAKLAR, hesaplar: HESAPLAR, oran: 15, bugun: BUGUN, islemId: 9 };
    expect(temettuPlani(temel, ctx).hareketler).toEqual([]);
    expect(temettuPlani({ ...temel, brutler: { 71: "1" } }, { ...ctx, oran: null }).hata.oran).toBe(TEMETTU_ORAN_YOK);
    expect(temettuPlani({ ...temel, hesapId: 2, brutler: { 71: "1" } }, ctx).hata.hesapId).toBe(TEMETTU_HESAP_HATASI);
    expect(temettuPlani({ ...temel, brutler: {} }, ctx).hata.brut).toBe(TEMETTU_BOS);
    expect(temettuPlani({ ...temel, yil: "25", brutler: { 71: "1" } }, ctx).hata.yil).toBeTruthy();
  });
  it("AC-47 / R17: dağıtım hareketlerden okunur (brüt = net + stopaj), tarih net hareketinden", () => {
    const p = temettuPlani({ yil: "2025", tarih: "2026-11-20", vade: "2026-12-26", hesapId: 1, brutler: { 71: "60.000" } },
      { ortaklar: ORTAKLAR, hesaplar: HESAPLAR, oran: 15, bugun: BUGUN, islemId: 9 });
    const odendi = stopajOdemeDogrula(p.hareketler[1], { hesapId: 1, tarih: "2026-12-01", hesaplar: HESAPLAR, bugun: BUGUN }).kayit;
    const d = temettuDagitimlari([p.hareketler[0], odendi], ORTAKLAR);
    expect(d).toEqual([expect.objectContaining({ kaynak: "temettu:9", tarih: "2026-11-20", brutK: 6000000, stopajK: 900000, netK: 5100000 })]);
  });
  it("Karar 32: stopaj ödendi işareti hesap ve tarih ister; ödenince bakiyeden düşer ve rapora girer, geri alınınca hesapsız döner", () => {
    const s = { id: 5, tur: TEMETTU_STOPAJ_TUR, tarih: "2026-11-20", tutar: 1500, ortakCariId: 71, hesapId: null, odendi: false, vade: "2026-12-26", kaynak: "temettu:9" };
    expect(stopajOdemeDogrula(s, { hesapId: "", tarih: "2026-12-01", hesaplar: HESAPLAR, bugun: BUGUN }).hata.hesapId).toBeTruthy();
    expect(stopajOdemeDogrula(s, { hesapId: 1, tarih: "2026-12-09", hesaplar: HESAPLAR, bugun: BUGUN }).hata.tarih).toBeTruthy();
    expect(hesapBakiyeleri(HESAPLAR, [s], {}).get("1").bakiye).toBe(100000); // ödenmemiş
    const o = stopajOdemeDogrula(s, { hesapId: 1, tarih: "2026-12-01", hesaplar: HESAPLAR, bugun: BUGUN }).kayit;
    expect(hesapBakiyeleri(HESAPLAR, [o], {}).get("1").bakiye).toBe(98500);
    expect(hareketOzeti([o], { baslangic: "2026-12-01", bitis: "2026-12-31" }).temettuStopaji).toEqual({ adet: 1, tutarK: 150000 });
    expect(stopajOdenmediYap(o)).toMatchObject({ odendi: false, hesapId: null });
    expect(ortakCariBakiyeleri([o]).size).toBe(0); // Karar 38: stopaj ortak bakiyesine girmez
  });
  it("AC-22 / AC-37: ödenmemiş stopaj beşinci kaynakta vadesine göre; ödenmiş, vadesiz ve çöptekiler girmez", () => {
    const s = (id, x) => ({ id, tur: TEMETTU_STOPAJ_TUR, tarih: "2026-11-20", tutar: 1500, ortakCariId: 71, odendi: false, vade: "2026-12-05", ...x });
    const r = temettuStopajHatirlatmalari([s(1), s(2, { vade: "2026-11-30" }), s(3, { odendi: true }), s(4, { vade: "" }), s(5, { deletedAt: "z" }), s(6, { vade: "2027-02-01" })], ORTAKLAR, { esikGun: 7 }, BUGUN);
    expect(r.gecmis.map(x => x.id)).toEqual([2]);
    expect(r.yaklasan.map(x => [x.id, x.ortakAd, x.tutarK])).toEqual([[1, "Ali Ortak", 150000]]);
    expect(r.sayi).toBe(2);
  });
});

describe("Spec 0168 D: huzur hakkı", () => {
  it("AC-25 / AC-26 / R21: huzur hakkı personel kalemidir; gider raporunun personel satırında görünür, ortak cari bakiyesine girmez", () => {
    const turler = [{ id: 3, ad: "Maaşlar", davranis: "personel" }];
    const huzur = { id: 1, tarih: "2026-11-30", turId: 3, calisanId: 9, calisanAd: "Ali Ortak", resmiTutar: 20000, eldenTutar: 0, aciklama: "Huzur hakkı" };
    const r = hesaplaGiderRaporu({ giderler: [huzur], turler, yururlukAy: "2026-01" }, { baslangic: "2026-11-01", bitis: "2026-11-30" });
    expect(r.turKirilimi.find(t => t.turId === 3 || t.ad === "Maaşlar")).toBeTruthy();
    expect(ortakCariBakiyeleri([huzur]).size).toBe(0);
  });
});

describe("Spec 0168: çöp kutusu, birleştirme, bölüm ve izin zinciri", () => {
  it("AC-13 / R26: hareket çöp etiketi türüyle, ortak adı isteğe bağlı", () => {
    expect(HAREKET_COP_TUR.ortakCari).toBe("Ortak cari hareketi");
    expect(HAREKET_COP_TUR.temettuStopaji).toBe("Temettü stopajı");
    expect(hareketCopEtiketi(oc(1), "TRY", { ortakAdi: "Ali Ortak" })).toMatch(/Ali Ortak/);
  });
  it("C9 / Karar 44: ortaklar birleştirme anahtarı; yeniden kimliklendirilen ortağın hareketi izlenir", () => {
    expect(MERGE_KEYS).toContain("ortaklar");
    const oid = uid(), hid = uid(); // bu oturumda üretilmiş kimlikler (merge.test emsali)
    const plan = buildMergePlan({ ortaklar: [{ id: oid, ad: "Yerel" }], hesapHareketleri: [oc(hid, { ortakCariId: oid })] },
      { ortaklar: [{ id: oid, ad: "Sunucu" }], hesapHareketleri: [] });
    const yeni = plan.maps.ortaklar.get(oid);
    expect(yeni).toBeDefined(); expect(yeni).not.toBe(oid);
    expect(plan.adds.ortaklar[0].id).toBe(yeni);
    expect(plan.adds.hesapHareketleri[0].ortakCariId).toBe(yeni);
  });
  it("C9: yedek Tanımlar paketinde ve bölüm adı iki sözlükte", () => {
    expect(YEDEK_PAKETLERI.find(p => p.id === "tanim").bolumler).toContain("ortaklar");
    expect(BOLUM_ADLARI.ortaklar).toBe("Ortaklar");
  });
  it("AC-30 / AC-41 / AC-42 / R25: izin beş yerde; avans etiketi iki tarafı söyler", () => {
    expect(KASA_EYLEM_IDLERI.has("ortak_cari")).toBe(true);
    expect(KASA_ETKISIZ_IDLERI.has("ortak_cari")).toBe(true);
    const items = GIDER_ACTION_GROUPS.flatMap(g => g.items);
    expect(items.find(i => i.id === "avans").label).toBe("Avans ver ve sil (çalışan ve tedarikçi)");
    expect(items.find(i => i.id === "ortak_cari")).toBeTruthy();
    const sa = fs.readFileSync("electron/serverAuth.cjs", "utf8");
    expect(sa).toMatch(/ortakCari[^\n]*ortak_cari/);
    expect(sa).toMatch(/KASA_SEKMELI_HAREKETLER = new Set\(\[[^\]]*"ortakCari", "temettuStopaji"/);
    expect(yorumsuz("src/components/settings/SettingsTrash.jsx")).toMatch(/ortak_cari/);
  });
  it("AC-56 / C10: kilit alanları (ortak_cari, ayar:ortaklar)", () => {
    expect(KILIT_ALANLARI.ortak_cari.pencereler).toEqual(expect.arrayContaining(["src/components/kasa/OrtakCarileri.jsx"]));
    expect(AYAR_KILITLI.ortaklar).toBe("Ortaklar");
  });
});

const yorumsuz = (f) => fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
const dosyalar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? dosyalar(path.join(d, e.name)) : /\.(jsx?|cjs|mjs)$/.test(e.name) ? [path.join(d, e.name)] : []));
describe("Spec 0168 triyaj", () => {
  const net = oc(21, { kaynak: "temettu:9", yon: "cikan", tutar: 850, tarih: "2026-11-20", ortakCariId: 72, aciklama: "Temettü · 2025" });
  const st = { id: 22, tur: TEMETTU_STOPAJ_TUR, tarih: "2026-11-20", tutar: 150, ortakCariId: 72, hesapId: null, odendi: false, vade: "2026-12-26", kaynak: "temettu:9" };
  it("bulgu 1a: temettü işleminin kimlikleri birlikte bulunur; çöpte aynı damgalılar; temettü dışı tek", () => {
    expect(temettuIslemKimlikleri([net, st, oc(23)], st)).toEqual([21, 22]);
    expect(temettuIslemKimlikleri([net, st], net)).toEqual([21, 22]);
    const z = "2026-12-01T00:00:00Z";
    expect(temettuIslemKimlikleri([{ ...net, deletedAt: z }, { ...st, deletedAt: z }, { ...st, id: 24, deletedAt: "baska" }], { ...st, deletedAt: z })).toEqual([21, 22]);
    expect(temettuIslemKimlikleri([oc(23)], oc(23))).toEqual([23]);
  });
  it("bulgu 1b: temettü net hareketinin ortağı ve yönü düzenlemede değişmez; tutar ve tarih değişir", () => {
    const f = (x) => ortakCariDogrula({ ortakCariId: 72, yon: "cikan", tarih: "2026-11-20", tutar: "900", hesapId: 1, kaynak: net.kaynak, ...x }, { ortaklar: ORTAKLAR, hesaplar: HESAPLAR, bugun: BUGUN, eski: net });
    expect(f({ ortakCariId: 71 }).hata.ortakCariId).toBe(TEMETTU_KILITLI_NEDENI);
    expect(f({ yon: "giren" }).hata.ortakCariId).toBe(TEMETTU_KILITLI_NEDENI);
    expect(f({}).kayit).toMatchObject({ tutar: 900, ortakCariId: 72, yon: "cikan", kaynak: net.kaynak });
    expect(ortakCariDogrula(form({ ortakCariId: 72 }), { ortaklar: ORTAKLAR, hesaplar: HESAPLAR, bugun: BUGUN, eski: oc(23) }).hata).toBeNull();
  });
  it("bulgu 2: stopaj Kasa'dan formla düzenlenmez (nedenli); silinebilir", () => {
    expect(hareketDuzenlemeDurumu({ ...st, odendi: true, hesapId: 1 })).toEqual({ duzenlenebilir: false, silinebilir: true, neden: STOPAJ_DUZENLENMEZ_NEDENI });
  });
  it("bulgu 3: ödendi işareti kaldırılınca tarih temettünün kendi tarihine döner", () => {
    const o = stopajOdemeDogrula(st, { hesapId: 1, tarih: "2026-12-01", hesaplar: HESAPLAR, bugun: BUGUN }).kayit;
    expect(o.tarih).toBe("2026-12-01");
    expect(stopajOdenmediYap(o, [net, o])).toMatchObject({ tarih: "2026-11-20", odendi: false, hesapId: null });
  });
  it("bulgu 5 / Karar 32: ödenmemiş stopaj hesapsız iş listesinde değil (borçtur); hesabı silinmiş ödenmiş stopaj listede", () => {
    const a = { baslangic: "2026-01-01", bitis: "2026-12-31" };
    expect(hesapsizOdemeler([st], a).liste).toEqual([]);
    expect(hesapsizOdemeler([st], a)).not.toHaveProperty("ortakCariAdet");
    expect(hesapsizOdemeler([{ ...st, odendi: true }], a).liste.map(m => m.id)).toEqual([22]);
  });
  it("bulgu 7: aralıklı ekstrede son bakiye aralık sonrasını saymaz (yürüyen haritadan)", () => {
    const h = [oc(1, { tarih: "2026-09-01", tutar: 1000 }), oc(2, { tarih: "2026-12-01", tutar: 500 })];
    expect(ortakCariEkstresi(71, { hareketler: h, aralik: { bas: "", bit: "2026-10-31" } }).bakiyeler).toEqual([{ paraBirimi: "TRY", bakiyeK: 100000 }]);
    expect(ortakCariEkstresi(71, { hareketler: h }).bakiyeler).toEqual([{ paraBirimi: "TRY", bakiyeK: 150000 }]);
  });
  it("bulgu 7: tür adları ve kaynak öneki sabitten (çıplak dize yok)", () => {
    expect(yorumsuz("src/lib/kasa.js")).not.toMatch(/"temettu:"/);
    for (const f of ["src/lib/copKutusu.js", "src/components/settings/SettingsTrash.jsx"]) expect(yorumsuz(f), f).not.toMatch(/"ortakCari"|"temettuStopaji"/);
  });
});

describe("Spec 0168: kaynak taramaları", () => {
  const kaynak = [...dosyalar("src"), ...dosyalar("electron")];
  it("AC-32 / C1: çıplak ortakId ve ortakBakiyeleri adları yok", () => {
    const bul = kaynak.filter(f => /\bortakId\b|\bortakBakiyeleri\b/.test(yorumsuz(f)));
    expect(bul).toEqual([]);
  });
  it("AC-20 / AC-38: kaynakta sabit temettü oranı yok (oran yalnız vergi ayarından)", () => {
    for (const f of ["src/lib/ortakCari.js", "src/components/kasa/TemettuPenceresi.jsx", "src/lib/karVergi.js"]) {
      expect(yorumsuz(f), f).not.toMatch(/temettuStopaji\s*[:=]\s*\d/);
      expect(yorumsuz(f), f).not.toMatch(/\boran\s*=\s*(10|15)\b/);
    }
  });
  it("AC-29: ortak bakiyesi tek okuyucudan; ekranda ikinci toplama yok", () => {
    const s = yorumsuz("src/components/kasa/OrtakCarileri.jsx");
    expect(s).toMatch(/ortakCariBakiyeleri\(/);
    expect(s).not.toMatch(/\.reduce\(/);
    expect(kaynak.filter(f => /girenK\s*-\s*\w*\.?cikanK/.test(yorumsuz(f)))).toEqual([path.join("src", "lib", "kasa.js")]);
  });
  it("AC-47: temettü dağıtımı için veri bölümü yok", () => {
    expect(yorumsuz("electron/serverAuth.cjs")).not.toMatch(/"temettu(ler|Dagitimlari)"/);
    expect(yorumsuz("electron/db.cjs")).not.toMatch(/CREATE TABLE IF NOT EXISTS temettu/);
  });
  it("AC-24 / AC-27 / R12: gider motoru ve kâr zarar motoru ortak türlerini okumaz", () => {
    for (const f of ["src/lib/gider.js", "src/lib/makinaStandartMaliyet.js", "src/lib/karVergi.js", "src/lib/acikKalemler.js"]) expect(yorumsuz(f), f).not.toMatch(/ortakCari|temettuStopaji"/);
  });
  it("AC-48: personel formu huzur hakkı ipucusunu yazar; stopaj hedefi açılmaz", () => {
    expect(fs.readFileSync("src/components/GiderForm.jsx", "utf8")).toMatch(/huzur-hakki-ipucu/);
    expect(yorumsuz("src/lib/gider.js")).not.toMatch(/huzur/i);
  });
});
