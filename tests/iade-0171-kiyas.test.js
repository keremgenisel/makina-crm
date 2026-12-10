// Spec 0171 AC-31 (kıyas): iade kaydı yokken bütün çıktılar spec öncesiyle birebir; kapsam aylık rapor nesnesi ve HTML'i, Finans Özeti,
// ciroNet, KDV özeti, borç, kasa bakiyesi, Kâr ve Vergi tablosu, makinaListesi, parti payları, parti panosu ve stok hareketi netleri.
// Altın spec 0171'den ÖNCEKİ kodla üretildi (YAZ_0171=1), tests/fixtures/0171-once.json; kurucular saat okuduğu için saat sabittir.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../src/lib/printTemplates";
import { satisKdvAylar } from "../src/lib/giderKdv";
import { giderKasaRaporu, buildGiderKasaRaporuHtml } from "../src/lib/giderRaporu";
import { hesapBakiyeleri } from "../src/lib/kasa";
import { calcKalanBorc, calcCiro, customerHasAnyDebt } from "../src/lib/utils";
import { finansOzetiHesapla, finansOzetiSatirlari } from "../src/components/settings/SettingsExport";
import { donemKaynaklari, donemHesabi } from "../src/lib/karVergi";
import { karVergiRaporuHtml } from "../src/lib/karVergiRaporu";
import { makinaListesi } from "../src/lib/makinaMaliyeti";
import { partiGenelPaylari, partiHesabi, gercekUretim } from "../src/lib/makinaStandartMaliyet";
import { partiUretimOzeti, stokDurumOzeti } from "../src/lib/stokDurumu";
import { stokEtkisi, netDusumleri } from "../src/lib/stokHareketi";
import * as V from "./fixtures/0171-veri";
import { ayikla0171 } from "./fixtures/0171-ayikla";
import { ayikla0181, ayikla0181Html } from "./fixtures/0181-ayikla"; // spec 0181 ile (C8): dönem hesabının taksit sayısı ve vade önerisi iki taraftan düşülür

const DOSYA = "tests/fixtures/0171-once.json";
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const js = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)));
const SAHIS = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const AYAR = { tablolar: [{ from: "2026-01-01", sahis: [{ ustSinir: 100000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25, ihracat: 20, uretim: 24, asgari: 10 } }] };
const DONEM = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: {} };
const AYLAR = ["2026-03", "2026-04", "2026-09", "2026-11"];

// `ek` spec sonrası koda iade dizisini verir (iadeler: []): boş dizi, hiç verilmemesiyle birebir aynı çıktıyı vermeli (C10).
export const uret = (ek = {}) => {
  const o = {};
  const sv = V.satisVeri(ek);
  for (const ay of AYLAR) {
    const r = hesaplaAylikRapor(sv, ay, V.satisSecenek);
    o[`aylik:${ay}`] = js(r);
    o[`aylikHtml:${ay}`] = buildAylikRaporHtml(r, { name: "Altuntaş Makina" });
  }
  o.kdvAylar = js(satisKdvAylar(sv, AYLAR, V.satisSecenek));
  const fo = finansOzetiHesapla({ customers: sv.customers, services: sv.services, partSales: sv.partSales, kdvRates: V.KDV, ...ek });
  o.finansOzeti = js(fo);
  o.finansOzetiSatirlari = js(finansOzetiSatirlari(fo));
  o.borc = V.CUSTOMERS.map(c => [c.id, calcKalanBorc(c, V.PAYMENTS, V.KDV, ...(ek.iadeler ? [ek.iadeler] : [])), calcCiro(c, V.KDV, V.PAYMENTS),
    customerHasAnyDebt({ ...c, kalanBorc: 1 }, [], [], { payments: V.PAYMENTS, kdvRates: V.KDV, ...ek })]);
  o.bakiye = js(hesapBakiyeleri(V.HESAPLAR, V.HAREKETLER, { payments: V.PAYMENTS, customers: V.CUSTOMERS, services: sv.services, partSales: sv.partSales, kdvRates: V.KDV, bugun: "2027-01-10" }));
  const kr = giderKasaRaporu(V.raporGirdisi(ek), "2026-09");
  o.kasaRaporu = js(kr);
  o.kasaRaporuHtml = buildGiderKasaRaporuHtml(kr);
  const kaynak = donemKaynaklari(DONEM, V.kzVeri(ek));
  o.kaynak = js(kaynak);
  const h = donemHesabi(DONEM, { kaynak, turler: V.kzVeri().turler, factory: SAHIS, vergiAyarlari: AYAR, donemler: [DONEM], bugun: "2027-01-10" });
  o.hesap = js(h);
  o.raporHtml = karVergiRaporuHtml(DONEM, h, { factory: SAHIS, bugun: "2027-01-10" });
  const mv = V.maliyetVeri(ek);
  o.makinaListesi = js(makinaListesi(mv).map(({ kayit, ...m }) => m));
  const pay = partiGenelPaylari(mv, "2027-01-10");
  o.partiPaylari = js(pay);
  const partiPay = pay.partiler.find(p => p.id === V.PARTI.id);
  o.partiHesabi = js(partiHesabi(V.PARTI, mv, { bugun: "2027-01-10", partiPay, modeller: V.MODELLER }));
  o.gercekUretim = js(gercekUretim(mv, { baslangicAy: "2026-01", bitisAy: "2026-12", varsayilanAdet: 4 }, 100000));
  o.partiPanosu = js(partiUretimOzeti(mv, V.PARTI.id));
  o.stokOzeti = js(stokDurumOzeti(mv));
  o.stokEtkisi = js(stokEtkisi(V.PART_STOCK_LOG));
  o.netDusum = js([701, 702, 703].map(id => [id, [...netDusumleri(V.PART_STOCK_LOG, id, "makina_uretimi")]]));
  return o;
};

describe("Spec 0171 kıyas", () => {
  if (process.env.YAZ_0171) {
    it("altın yazılır", () => { fs.writeFileSync(DOSYA, JSON.stringify(uret(), null, 1)); });
    return;
  }
  const once = JSON.parse(fs.readFileSync(DOSYA, "utf-8"));
  it("AC-31 / C10: iade dizisi verilmeden bütün çıktılar spec öncesiyle birebir", () => {
    const s = uret();
    // R12 ile "Satıştan iade" satırı otomatik (kaynak ve öneri); yalnız bu biçim farkı ayıklanır.
    for (const k of Object.keys(once)) expect(k === "hesap" ? ayikla0181(ayikla0171(s[k])) : k === "raporHtml" ? ayikla0181Html(s[k]) : s[k], k).toEqual(k === "hesap" ? ayikla0181(once[k]) : k === "raporHtml" ? ayikla0181Html(once[k]) : once[k]);
  });
  it("AC-31 / C10: boş iade dizisi verildiğinde de birebir", () => {
    const s = uret({ iadeler: [] });
    for (const k of Object.keys(once)) expect(k === "hesap" ? ayikla0181(ayikla0171(s[k])) : k === "raporHtml" ? ayikla0181Html(s[k]) : s[k], k).toEqual(k === "hesap" ? ayikla0181(once[k]) : k === "raporHtml" ? ayikla0181Html(once[k]) : once[k]);
  });
});
