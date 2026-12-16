// Spec 0185: kart blokajı testlerinin ortak verisi. Üç kip: "yok" (kart ödemesi olmayan veri, altın `0185-once.json`), "suren"
// (blokajı süren kart ödemeleri, altın `0185-blokajli-once.json`) ve "bitmis" (blokajı bitmiş kart ödemeleri, bu işin bilinçli farkı).
// Altınlar spec ÖNCESİ memo'nun birebir kopyasıyla üretildi; veriyi değiştirmek altınları geçersiz kılar.
// Saklı `kalanBorc` her kayıtta, kaydın yazıldığı andaki canlı hesaptır (kart blokajı sürerken ödeme sayılmaz, çek portföydeyken
// sayılmaz): gerçek veritabanının şekli budur.
export const SABIT_AN = "2026-12-16T09:00:00Z";
export const KDV = { "2020-01-01": 18, "2023-07-10": 20 };
export const SUREN = "2099-01-01";
export const BITMIS = "2026-06-01";

const satis = (id, name, o = {}) => ({ id, name, model: "AK 100", serialNo: `S-${id}`, installDate: "2026-11-02", warrantyEnd: "2028-11-02",
  currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 100000, fabrikaSatisBedeli: 100000, satisYapan: "Altuntaş Makina", ...o });
// Ciro 100.000 + %20 KDV = 120.000.
export const kk = (hesabaGecis, blokajGun = 40) => ({ blokajGun, hesabaGecis, toplamKesinti: 0, netTutar: 0, yansitildi: false, taksit: 1 });

export const veri = (kip = "yok") => {
  const gecis = kip === "bitmis" ? BITMIS : SUREN;
  const kartli = kip !== "yok";
  const customers = [
    satis(101, "Nakit AŞ", { kalanBorc: 70000 }),
    satis(102, "Çekli AŞ", { kalanBorc: 120000 }),
    satis(103, "İadeli AŞ", { kalanBorc: 120000 }),
    // İçe aktarılmış kayıt: ciro alanları yok, borç yalnız saklı alanda (R1/2).
    { id: 104, name: "İçe Aktarılmış AŞ", model: "AK 100", serialNo: "S-104", installDate: "2025-01-10", currency: "TRY", faturali: "Faturalı Yurtiçi", kalanBorc: 615000 },
    satis(105, "Faturasız AŞ", { faturali: "Faturasız Yurtiçi", faturaBedeli: 0, fabrikaSatisBedeli: 50000, kalanBorc: 50000 }),
    satis(109, "Çöpteki AŞ", { kalanBorc: 120000, deletedAt: "2026-12-01T10:00:00Z" }),
  ];
  const payments = [
    { id: 9101, customerId: 101, tarih: "2026-11-03", tutar: 50000, currency: "TRY", yontem: "Nakit" },
    { id: 9102, customerId: 102, tarih: "2026-11-03", tutar: 120000, currency: "TRY", yontem: "Çek" },
  ];
  const cekler = [{ id: 9301, paymentId: 9102, no: "C-1", banka: "Ziraat", kesideci: "Çekli AŞ", tur: "hamiline", durum: "tahsil",
    gecmis: [{ tarih: "2026-11-03", durum: "portfoy" }, { tarih: "2026-12-01", durum: "tahsil" }] }];
  const iadeler = [{ id: 9401, satisTur: "makina", satisId: 103, tarih: "2026-11-20", paraBirimi: "TRY",
    donmus: { netTutar: 100000, bizKdv: 20000, toplamKdv: 20000, tevkifat: 0, ciro: 120000, faturaTipi: "Faturalı Yurtiçi", matrah: 100000 } }];
  if (kartli) {
    customers.push(
      satis(106, "Kart Tam AŞ", { kalanBorc: 120000 }),
      satis(107, "Kart Kısmi AŞ", { kalanBorc: 120000 }),
      // Blokajsız kart: girildiği gün sayıldı, saklı değer doğru yazıldı (R2/3).
      satis(108, "Kart Blokajsız AŞ", { kalanBorc: 0 }),
    );
    payments.push(
      { id: 9106, customerId: 106, tarih: "2026-11-04", tutar: 120000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk(gecis) },
      { id: 9107, customerId: 107, tarih: "2026-11-04", tutar: 60000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk(gecis) },
      { id: 9108, customerId: 108, tarih: "2026-11-04", tutar: 120000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk(null, 0) },
      // R1/2: ciro alanları boş kayda kart tahsilatı.
      { id: 9104, customerId: 104, tarih: "2026-11-05", tutar: 100000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk(gecis) },
      // AC-9: iadeli müşterinin kart ödemesi (iade öncesi, blokajlı).
      { id: 9103, customerId: 103, tarih: "2026-11-04", tutar: 10000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk(gecis) },
      // Çöpteki tahsilat hiçbir hesaba girmez.
      { id: 9109, customerId: 107, tarih: "2026-11-06", tutar: 60000, currency: "TRY", yontem: "Kredi Kartı", kartKomisyonu: kk(gecis), deletedAt: "2026-12-02T10:00:00Z" },
    );
  }
  return { customers, payments, cekler, iadeler, services: [], partSales: [], yedekParcaSatislar: [], dealers: [], kdvRates: KDV, factoryName: "Altuntaş Makina" };
};
