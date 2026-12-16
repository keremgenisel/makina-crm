// Spec 0186: fatura tarihi eksik testlerinin ortak verisi. Eşik "2026-06" ile: 201 eşikten sonra faturalı ve fatura tarihi boş
// (eksik), 202 fatura tarihi girili, 203 eşikten önce, 204 faturasız, 205 satış tarihi boş, 206 iadeli, 207 ikinci el devir,
// 208 ihraç kayıtlı (faturalı seçim, eksik), 209 tipi boş (Faturalı Yurtiçi sayılır, eksik), 210 fatura tarihi biçimsiz (eksik).
// Altın `0186-once.json` spec ÖNCESİ koddan bu veriyle üretildi; veriyi değiştirmek altını geçersiz kılar.
export const SABIT_AN = "2026-12-16T10:00:00";
export const ESIK = "2026-06";

const m = (id, name, o = {}) => ({ id, name, model: "AK 100", serialNo: `S-${id}`, installDate: "2026-09-01", warrantyEnd: "2028-09-01",
  currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 100000, fabrikaSatisBedeli: 100000, kalanBorc: 0, satisYapan: "Altuntaş Makina", ...o });

export const MUSTERILER = [
  m(201, "Eksik Gıda"),
  m(202, "Girili Gıda", { faturaTarihi: "2026-09-05" }),
  m(203, "Eski Gıda", { installDate: "2026-05-31" }),
  m(204, "Faturasız Gıda", { faturali: "Faturasız Yurtiçi", faturaBedeli: 0 }),
  m(205, "Tarihsiz Gıda", { installDate: "" }),
  m(206, "İadeli Gıda"),
  m(207, "Devir Gıda", { isResale: true }),
  m(208, "İhraç Gıda", { ihracKayitli: true }),
  m(209, "Tipsiz Gıda", { faturali: "" }),
  m(210, "Bozuk Tarihli Gıda", { faturaTarihi: "2026-13-40" }),
  m(211, "Eşik Günü Gıda", { installDate: "2026-06-01" }),
];
export const IADELER = [{ id: 9601, satisTur: "makina", satisId: 206, tarih: "2026-10-01", paraBirimi: "TRY",
  donmus: { netTutar: 100000, bizKdv: 20000, toplamKdv: 20000, tevkifat: 0, ciro: 120000, faturaTipi: "Faturalı Yurtiçi", matrah: 100000 } }];
// Eşikle eksik sayılanlar (iade ve devir hariç).
export const EKSIK_IDLER = [201, 208, 209, 210, 211];
