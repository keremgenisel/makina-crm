// Spec 0184: fatura tarihi testlerinin ortak verisi.
// (1) KIYAS: fatura tarihi girilmemiş, geniş kapsamlı veri (0164 kıyas kümesi + servisler + iade). Altınlar (`0184-once.json`,
// `0184-ekran-once.json`) bu veriyle spec ÖNCESİ koddan üretildi; veriyi değiştirmek altınları geçersiz kılar.
// (2) IKI_DONEM: iki dönemli KDV oran tablosu (2026-11-01'den itibaren %18): teslim ve fatura tarihi sınırın iki yanında olunca
// (b) kümesinin oranı değişir (plan Karar 9).
import { KIYAS as K164, FAB, FY, PARTS } from "./0164-veri";

export { FAB, FY, PARTS };
export const SERVICES = [
  { id: 400, customerId: 2, type: "Garanti Dışı", servisUcreti: 1000, parcaUcreti: 500, currency: "TRY", faturaTipi: FY, date: "2026-09-16", islemFirma: "Altuntaş Makina" },
  { id: 401, customerId: 3, type: "Periyodik Bakım", servisUcreti: 2000, currency: "TRY", faturaTipi: FY, date: "2026-10-05", islemFirma: "Altuntaş Makina", odendi: true, tahsilatTarihi: "2026-10-06", yontem: "Nakit" },
  { id: 402, customerId: 2, type: "Garanti Dışı", servisUcreti: 700, currency: "TRY", faturaTipi: "Faturasız Yurtiçi", date: "2026-09-20", islemFirma: "Altuntaş Makina" },
];
export const KIYAS = { ...K164, services: SERVICES };
export const veriOf = (v) => ({ customers: v.customers, services: v.services, partSales: v.partSales, payments: v.payments, teklifler: [], dealers: v.dealers, yedekParcaSatislar: v.yedekParcaSatislar });
export const SECENEK = { factoryName: FAB.name, kdvRates: K164.kdvRates, factory: FAB, rates: {} };
export const AYLAR = ["2026-09", "2026-10", "2026-11"];

export const IKI_DONEM = [{ from: "2000-01-01", rate: 20 }, { from: "2026-11-01", rate: 18 }];
