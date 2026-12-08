// Spec 0166: tarihli firma kimliği testlerinin ortak verisi. Firma üç biçimde: bütün unvanlar dolu, yalnız ad, hiç firma yok
// (yedeklerin ölçümü, AC-38). Belgeler 2026 ve 2027 tarihli; kimlik satırları ayrı sabitlerde.
export const FIRMA_TAM = {
  name: "Altuntaş Makina", evrakFirmaAdi: "Altuntaş Makina Sanayi", faturaFirmaAdi: "ALTUNTAS MACHINERY INDUSTRY",
  adres: "Organize Sanayi 5. Cad.", city: "Konya", country: "Türkiye", phone: "+90 332 000", email: "info@altunmak.com", web: "www.altunmak.com",
};
export const FIRMA_AD = { name: "Altuntaş Makina", evrakFirmaAdi: "", faturaFirmaAdi: "", adres: "OSB", city: "Konya", country: "Türkiye", phone: "0332", email: "a@b.c", web: "" };
export const FIRMALAR = { tam: FIRMA_TAM, ad: FIRMA_AD, yok: null };

// Kimlik satırları (Karar 37: { from, unvan, tur }).
export const SAHIS = { from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" };
export const LTD = { from: "2027-01-01", unvan: "Altuntaş Makina Sanayi Ltd. Şti.", tur: "ltd" };
export const kimlikli = (f, liste) => ({ ...f, kimlikGecmisi: liste });

export const BUGUN = "2026-12-03";
export const SAAT = "2026-12-03T10:00:00";

export const CUSTOMERS = [
  { id: 1, name: "Kutu Gıda", model: "AK100", serialNo: "S-1", installDate: "2026-06-10", warrantyEnd: "2028-06-10", adres: "Kazım Karabekir", city: "Bursa", country: "Türkiye",
    phone: "0224", yetkili1Ad: "Ali", currency: "TRY", faturali: "Faturalı Yurtiçi", satisYapan: "Altuntaş Makina", kaliplar: [{ ad: "Kalıp A", olcu: "80" }] },
  { id: 2, name: "Yeni Fırın", model: "AK120", serialNo: "S-2", installDate: "2027-02-05", warrantyEnd: "2029-02-05", city: "İzmir", country: "Türkiye", currency: "TRY",
    faturali: "Faturalı Yurtiçi", satisYapan: "Altuntaş Makina", kaliplar: [] },
];
export const KDV = [{ from: "2000-01-01", rate: 20 }];

export const teklif = (tarih, o = {}) => ({ type: "teklif", dil: "TR", currency: "TRY", firma: "Kutu Gıda", tarih, no: "2026-00007", satirlar: [], kdvOrani: "20", ...o });
export const proformaEN = (tarih, o = {}) => ({ type: "proforma", dil: "EN", currency: "EUR", firma: "ACME GmbH", tarih, no: "2026-00042", satirlar: [], kdvOrani: "0", ...o });
export const fatura = (tarih, o = {}) => ({ no: "INV-1", tarih, currency: "USD", firma: "ACME GmbH", satirlar: [], ...o });
export const servis = (date, o = {}) => ({ id: 400, customerId: 1, date, type: "Garanti Dışı", repairPlace: "Yerinde Onarım", tech: "Veli", description: "Bakım", faturaTipi: "Faturalı Yurtiçi", ...o });
export const PART_SALES = [
  { id: 410, customerId: 1, tur: "Kalıp", ad: "Kalıp B", olcu: "60", tarih: "2026-07-01", ucret: 500, currency: "TRY", satisFirma: "Altuntaş Makina" },
  { id: 411, customerId: 1, tur: "Kalıp", ad: "Kalıp C", tarih: "2026-08-01", ucret: 500, currency: "TRY", satisFirma: "Ege Bayi" },
];
export const YEDEK_SATIS = [{ id: 500, aliciTipi: "musteri", musteriId: 1, partId: 9, miktar: 2, tarih: "2026-09-01", fabrikaTeslim: false, kargoFirma: "Aras" }];
export const PARTS = [{ id: 9, ad: "Rulman", kod: "R-1", fiyatTRY: 100 }];
export const URETIM_FORMU = { id: 700, baslangicTarihi: "2026-11-02", bitisTarihi: "2026-11-30", satirlar: [] };
