// Spec 0164: test verisi. İstisnasız kıyas kümesi (AC-50) 0114'ün karışık verisidir (ihraç kayıtlı, tevkifatlı, normal, ücretsiz,
// döviz yedek parça) ve üstüne iki satırlı bir Extra Kalıp partisi; istisnalı küme aynı veriye KDV istisnalı makina ve parti ekler.
import { KDV, FAB, FY, CUSTOMERS, PAYMENTS, PART_SALES, YEDEK, DEALERS, PARTS } from "./0114-veri";

export { KDV, FAB, FY, PARTS };
export const KI = { kdvIstisnali: true };
const parti = (id, o) => ({ id, batchId: 70, customerId: 2, tur: "Kalıp", ad: "Lahmacun", olcu: "5", tarih: "2026-09-22", ucret: 10000, currency: "TRY",
  faturaTipi: FY, odendi: false, satisFirma: "Altuntaş Makina", ...o });

// İstisnasız kıyas verisi (spec öncesi koddan altın üretilir).
export const KIYAS = {
  customers: CUSTOMERS, payments: PAYMENTS, dealers: DEALERS, parts: PARTS, factory: FAB, kdvRates: KDV, services: [],
  partSales: [...PART_SALES, parti(71, {}), parti(72, { ad: "Pide", ucret: 15000 })],
  yedekParcaSatislar: YEDEK,
};

// İstisnalı küme.
export const IST_MAKINA = { id: 11, name: "Teşvikli Gıda", model: "AK100", serialNo: "T11", installDate: "2026-09-08", currency: "TRY", faturali: FY,
  faturaBedeli: 300000, fabrikaSatisBedeli: 280000, satisYapan: "Altuntaş Makina", kalanBorc: 300000, kaliplar: [], ...KI, tesvikBelgeNo: "TB-2026/123" };
export const IST_MAKINA_NO_SUZ = { id: 12, name: "Numarasız Teşvik", model: "AK100", serialNo: "T12", installDate: "2026-09-09", currency: "USD", faturali: FY,
  faturaBedeli: 20000, fabrikaSatisBedeli: 20000, satisYapan: "Altuntaş Makina", kalanBorc: 20000, kaliplar: [], ...KI };
export const IST_MAKINA_GBP = { id: 13, name: "Sterlin Teşvik", model: "AK100", serialNo: "T13", installDate: "2026-09-09", currency: "GBP", faturali: FY,
  faturaBedeli: 1000, fabrikaSatisBedeli: 1000, satisYapan: "Altuntaş Makina", kalanBorc: 1000, kaliplar: [], ...KI, tesvikBelgeNo: "TB-9" };
export const IST_PARTI = [
  parti(81, { batchId: 80, customerId: 11, ad: "Köfte", ucret: 20000, ...KI, tesvikBelgeNo: "TB-2026/123" }),
  parti(82, { batchId: 80, customerId: 11, ad: "Burger", ucret: 5000, ...KI, tesvikBelgeNo: "TB-2026/123" }),
];
export const ISTISNALI = {
  ...KIYAS,
  customers: [...KIYAS.customers, IST_MAKINA, IST_MAKINA_NO_SUZ, IST_MAKINA_GBP],
  partSales: [...KIYAS.partSales, ...IST_PARTI],
};
export const veriOf = (v) => ({ customers: v.customers, services: v.services, partSales: v.partSales, payments: v.payments, teklifler: [], dealers: v.dealers, yedekParcaSatislar: v.yedekParcaSatislar });
export const SECENEK = { factoryName: FAB.name, kdvRates: KDV, factory: FAB, rates: {} };
