// Spec 0184 C1, AC-22: kıyas çıktılarının tek üreticisi (node). Aylık rapor nesnesi ve HTML'i, KDV karşılaştırması kaynağı, Kâr ve
// Vergi dönem geliri, kalan borç ve ciro, tahsilat kalemleri (kasa bakiyesini besler), iade görüntüsü, servis ve yedek parça dışa
// aktarma satırları, Finans Özeti. Altın `tests/fixtures/0184-once.json` spec ÖNCESİ koddan.
import { hesaplaAylikRapor } from "../../src/lib/aylikRapor";
import { buildAylikRaporHtml } from "../../src/lib/printTemplates";
import { satisKdvAylar } from "../../src/lib/giderKdv";
import { calcKalanBorc, calcCiro, satisKdvBolumu, tahsilKdvOrani } from "../../src/lib/utils";
import { satisTahsilatKalemleri } from "../../src/lib/satisTahsilat";
import { iadeGoruntusu } from "../../src/lib/iade";
import { servisExportRow, yedekParcaExportRow, finansOzetiHesapla, finansOzetiSatirlari } from "../../src/components/settings/SettingsExport";
import { donemKaynaklari } from "../../src/lib/karVergi";
import * as V from "./0184-veri";
import * as V171 from "./0171-veri";

const js = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)));

export const uret = (v = V.KIYAS) => {
  const o = {};
  const veri = V.veriOf(v);
  for (const ay of V.AYLAR) {
    const r = hesaplaAylikRapor(veri, ay, V.SECENEK);
    o[`aylik:${ay}`] = js(r);
    o[`aylikHtml:${ay}`] = buildAylikRaporHtml(r, V.FAB);
  }
  o.kdvAylar = js(satisKdvAylar(veri, V.AYLAR, V.SECENEK));
  o.borc = v.customers.map(c => [c.id, calcKalanBorc(c, v.payments, v.kdvRates), calcCiro(c, v.kdvRates, v.payments),
    satisKdvBolumu(c.faturali, c.faturaBedeli, c.installDate, v.kdvRates, c), tahsilKdvOrani(c.faturali, c.installDate, v.kdvRates, c)]);
  o.tahsilat = js(satisTahsilatKalemleri(veri, { factoryName: V.FAB.name, kdvRates: v.kdvRates }));
  o.iade = v.customers.map(c => js(iadeGoruntusu(c, { kdvRates: v.kdvRates, payments: v.payments })));
  o.servisExport = v.services.map(s => servisExportRow(s, { customers: v.customers, kdvRates: v.kdvRates }));
  o.yedekExport = v.yedekParcaSatislar.map(s => yedekParcaExportRow(s, { customers: v.customers, dealers: v.dealers, parts: v.parts, kdvRates: v.kdvRates }));
  const fo = finansOzetiHesapla({ customers: v.customers, services: v.services, partSales: v.partSales, kdvRates: v.kdvRates });
  o.finansOzeti = js(fo);
  o.finansOzetiSatirlari = js(finansOzetiSatirlari(fo, v.services, "01.01.2027"));
  // Kâr ve Vergi dönem geliri (0171 düzeneği, motorun ikinci tüketicisi).
  o.kzKaynak = js(donemKaynaklari({ id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: {} }, V171.kzVeri()));
  return js(o);
};
