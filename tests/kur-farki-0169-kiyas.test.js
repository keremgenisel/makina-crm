// Spec 0169 AC-19, AC-20, AC-21, AC-22, AC-30, AC-54, AC-56 (kıyas): tahsilat kuru borç, ciro, KDV, alacak, tahsilat kovaları,
// Finans Özeti, kasa bakiyesi, satış kuru bilgisi ve Kâr ve Vergi tablosunun rakamlarını değiştirmez. Altın spec 0169'dan ÖNCEKİ
// kodla üretildi (YAZ_0169=1), tests/fixtures/0169-once.json; sistem saati sabit. Kursuz veri altınla birebir; aynı veri kurlu da
// birebir (yalnız spec'in bilinçli eklediği alanlar ayıklanır: `kur.satis`, `bilgi.satisKurSayac`).
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import { calcKalanBorc, calcCiro, sumPayments, sumBekleyenCek, isPaymentReceived, odemeGelirTarihi, tahsilEdilecekKdv } from "../src/lib/utils";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { satisKurBilgisi } from "../src/lib/makinaMaliyeti";
import { finansOzetiHesapla } from "../src/components/settings/SettingsExport";
import { hesapBakiyeleri } from "../src/lib/kasa";
import { donemKaynaklari, donemHesabi } from "../src/lib/karVergi";
import { karVergiRaporuHtml } from "../src/lib/karVergiRaporu";
import { ayikla0169Html } from "./fixtures/0169-ayikla";
// Spec 0170 ile: Kâr ve Vergi'nin SGK teşviki satırı otomatik, "Diğer gelirler" satırı eklendi; sıfır satırların biçimi ayıklanır.
import { ayikla0170, ayikla0170Html } from "./fixtures/0170-ayikla";
import { CUSTOMERS, PAYMENTS, KURLU_PAYMENTS, KURLU_HEPSI, KDV, HESAPLAR, satisVeri, satisSecenek } from "./fixtures/0169-veri";

const DOSYA = "tests/fixtures/0169-once.json";
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-04-15T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const js = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)));
const RATES = { usd: 41.5, eur: 47 };
const DONEM = { id: 1, tur: "yillik", baslangicAy: "2027-01", bitisAy: "2027-03", girdiler: {} };
// Spec 0169'un bilinçli eklediği alanlar: kur nesnesinin satış kolu ve tablonun eksik sayacı.
const ayikla = (o) => {
  const x = js(o);
  const sil = (n) => { if (!n || typeof n !== "object") return; if (n.kur && typeof n.kur === "object") delete n.kur.satis; if (n.bilgi) delete n.bilgi.satisKurSayac; Object.values(n).forEach(sil); };
  sil(x);
  return x;
};

// Kurlu veride çıktıların içine gömülü ham tahsilat kaydı `kur` alanını da taşır; rakam kıyası için o alan düşülür.
const kursuzKopya = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) && "customerId" in v && "kur" in v ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "kur")) : v)));
// Triyaj bulgu 4: kurlu veride Kâr ve Vergi'nin yalnız kambiyo önerisi değişebilir. Satış kolunun kâr ve zararı sıfırlanınca kalan
// bütün çıktı (tablo, matrah, vergi, rapor HTML'i) spec öncesi altınla birebir olmalı.
const uret = (payments, { satisKambiyoSifir = false } = {}) => {
  const o = {};
  for (const c of CUSTOMERS) {
    o[`borc:${c.id}`] = calcKalanBorc(c, payments, KDV);
    o[`ciro:${c.id}`] = js(calcCiro(c, KDV, payments));
    o[`tahsil:${c.id}`] = sumPayments(c.id, payments);
    o[`bekleyen:${c.id}`] = sumBekleyenCek(c.id, payments);
    o[`kdv:${c.id}`] = tahsilEdilecekKdv(c.faturali, c.faturaBedeli, c.installDate, KDV, c);
    o[`satisKur:${c.id}`] = js(satisKurBilgisi(c, RATES));
    o[`satisKurYok:${c.id}`] = js(satisKurBilgisi(c, null));
  }
  o.alinan = payments.map(p => [p.id, isPaymentReceived(p, "2027-04-15"), odemeGelirTarihi(p)]);
  for (const ay of ["2027-01", "2027-02", "2027-03"]) {
    const r = hesaplaAylikRapor(satisVeri(payments), ay, satisSecenek);
    o[`aylik:${ay}`] = js(r);
    o[`aylikHtml:${ay}`] = buildAylikRaporHtml(r, { name: "Altuntaş Makina" });
  }
  o.finansOzeti = js(finansOzetiHesapla({ customers: CUSTOMERS, services: [], partSales: [], kdvRates: KDV }));
  o.bakiye = js(hesapBakiyeleri(HESAPLAR, [], { payments, customers: CUSTOMERS, kdvRates: KDV, bugun: "2027-04-15" }));
  const kaynak = donemKaynaklari(DONEM, { satisVeri: satisVeri(payments), satisSecenek, giderler: [], turler: [], hareketler: [] });
  if (satisKambiyoSifir) kaynak.kur = { ...kaynak.kur, satis: { ...kaynak.kur.satis, karK: 0, zararK: 0 } };
  o.kaynak = ayikla(kaynak);
  const h = donemHesabi(DONEM, { kaynak, turler: [], factory: { name: "Altuntaş Makina" }, vergiAyarlari: null, donemler: [DONEM], bugun: "2027-04-15" });
  o.hesap = ayikla0170(ayikla(h));
  o.raporHtml = ayikla0170Html(ayikla0169Html(karVergiRaporuHtml(DONEM, h, { factory: { name: "Altuntaş Makina" }, bugun: "2027-04-15" })));
  return o;
};

describe("Spec 0169 kıyas", () => {
  if (process.env.YAZ_0169) {
    it("altın yazılır", () => { fs.writeFileSync(DOSYA, JSON.stringify(uret(PAYMENTS), null, 1)); });
    return;
  }
  const a = () => JSON.parse(fs.readFileSync(DOSYA, "utf-8"));
  it("AC-22 / AC-56 / AC-30: kursuz veride borç, ciro, KDV, tahsilat, aylık rapor, Finans Özeti, bakiye, satış kuru ve Kâr ve Vergi birebir", () => {
    const s = uret(PAYMENTS), g = a();
    expect(Object.keys(s)).toEqual(Object.keys(g));
    for (const k of Object.keys(g)) expect(s[k], k).toEqual(g[k]);
  });
  it("AC-19 / AC-20 / AC-21 / AC-54 / AC-49: aynı veri kurlu olsa da bütün çıktılar aynı (kur yalnız raporlama kalemi)", () => {
    for (const liste of [KURLU_PAYMENTS, KURLU_HEPSI]) {
      const s = uret(liste, { satisKambiyoSifir: true }), g = a();
      for (const k of Object.keys(g)) expect(kursuzKopya(s[k]), k).toEqual(g[k]);
      // Ayıklanan tek şey satış kolunun iki rakamıdır: kurlu veride gerçekten sıfırdan farklıdırlar.
      const k = donemKaynaklari(DONEM, { satisVeri: satisVeri(liste), satisSecenek, giderler: [], turler: [], hareketler: [] });
      expect(k.kur.satis.karK + k.kur.satis.zararK).toBeGreaterThan(0);
    }
  });
  it("AC-54: borç zinciri tahsilatın para birimini okumaz (uyuşmayan EUR tahsilat USD borçtan düşer), bu işten sonra da", () => {
    const g = a();
    expect(g["tahsil:1"]).toBe(sumPayments(1, PAYMENTS));
    // 113 numaralı EUR tahsilat USD makinanın tahsilatına sayılıyor: önceden var olan boşluk (X8).
    expect(sumPayments(1, PAYMENTS.filter(p => p.id !== 113))).toBe(g["tahsil:1"] - 900);
  });
  it("C10 / AC-49: kasa bakiyesi kurlu ve kursuz veride aynı", () => {
    const b1 = js(hesapBakiyeleri(HESAPLAR, [], { payments: PAYMENTS, customers: CUSTOMERS, kdvRates: KDV, bugun: "2027-04-15" }));
    const b2 = js(hesapBakiyeleri(HESAPLAR, [], { payments: KURLU_HEPSI, customers: CUSTOMERS, kdvRates: KDV, bugun: "2027-04-15" }));
    expect(kursuzKopya(b2)).toEqual(b1);
  });
});
