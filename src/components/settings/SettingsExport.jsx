import { useState } from "react";
import { renderMailTemplate } from "../../lib/mailTemplates";
import { CURRENCIES, DEFAULT_KDV_RATES } from "../../lib/constants";
import { fmtTR, cekGelirMi, fmtKalipCapi, normalizeSaleType, isFaturali, parseMoney, kalipCount, faturaBedeliOf, isServisUcretliMi, isParcaUcretliMi, altuntasParcaBedeli, isAltuntasServisi, tahsilEdilecekKdv, yedekParcaBedeli, satisUcretsizMi , satisGelirTarihi } from "../../lib/utils";
import { yansitilanKomisyon } from "../../lib/krediKarti";
import { Icon, Btn } from "../ui";
import { KartBolum } from "../tasarim";
import { buildCSV, downloadCSV, utf8ToBase64, downloadXlsx, xlsxToBase64, IMPORT_HEADERS } from "./csvUtils";
import { aliciAd, aliciRozet } from "../stock/TahsisModal";
import { hareketTipAdi } from "../../lib/stokHareketi";
import { PARCA_AKTARMA_BASLIKLARI, parcaDisaAktarmaSatiri } from "../../lib/parcaAktarma";
import { setKatalogu } from "../../lib/urunAgaci";
import { malzemeKatalogu } from "../../lib/malzeme";
import { useMailSender, MailComposeModal } from "../MailCompose";
import { cekBilgisi, tahsilatHaritasi, yonOf, CEK_DURUM_AD, CEK_TUR_AD } from "../../lib/cek";
import { SATIS_TEVKIFAT_EXPORT_HEAD, satisTevkifatExportHucreleri } from "../../lib/satisTevkifat";
import { IHRAC_EXPORT_HEAD, ihracKayitliExportHucreleri } from "../../lib/ihracKayitli";
import { ISTISNA_EXPORT_HEAD, kdvIstisnasiExportHucreleri } from "../../lib/kdvIstisnasi";
import { IADE_EXPORT_HEAD, iadeExportHucreleri, iadeOzeti } from "../../lib/iade"; // spec 0171 R15
import { kalipListesiMetni, kalipDonusuParcalari } from "../../lib/kalipTamiri";
import { firmaKimligi } from "../../lib/firmaKimligi";
// Spec 0184 R24, R24/2: dört sayfanın sonunda "Fatura Tarihi" sütunu; müşteri sayfasının hesaplanan KDV, tevkifat ve ihraç hücreleri
// faturanın tarihinden. Sütun boş fatura tarihinde boş dizedir.
import { FATURA_TARIHI_ETIKETI } from "../../lib/faturaTarihi";
export const FATURA_TARIHI_EXPORT_HEAD = [FATURA_TARIHI_ETIKETI];
const faturaTarihiHucresi = (k) => [k?.faturaTarihi || ""];

// Kredi kartı taksit/komisyon export yardımcıları (payments/servis/Extra Kalıp/Yedek Parça'da ortak).
// taksit 1 = "Tek Çekim"; komisyon = kartKomisyonu.toplamKesinti (banka kesintisi). Kredi kartı değilse boş.
export const kartTaksitEtiket = (rec) => (rec?.yontem === "Kredi Kartı" && rec?.taksitSayisi) ? (parseInt(rec.taksitSayisi) === 1 ? "Tek Çekim" : `${rec.taksitSayisi} Taksit`) : "";
export const kartKomisyonTutar = (rec) => (rec?.yontem === "Kredi Kartı" && rec?.kartKomisyonu) ? (Number(rec.kartKomisyonu.toplamKesinti) || 0) : "";
// Komisyon müşteriye yansıtıldı mı? Evet = müşteri öder (ciroda değil), Hayır = biz üstlendik (giderimiz). KK değilse boş.
export const komisyonYansitildiEtiket = (rec) => (rec?.yontem === "Kredi Kartı" && rec?.kartKomisyonu) ? (rec.kartKomisyonu.yansitildi ? "Evet" : "Hayır") : "";
// Komisyon yansıtılmış satışta kayıtta saklanan bedel = KDV matrahı (ürün + komisyon). Salt ÜRÜN fiyatını
// döndürür: bedel − payına düşen komisyon. matrahTotal verilirse (servis: servis+parça) orantılı düşer.
// Yansıt yoksa bedel aynen döner.
export const urunBedeliKomisyonHaric = (bedel, rec, matrahTotal = null) => {
  const b = parseMoney(bedel);
  const kom = yansitilanKomisyon(rec);
  if (!(kom > 0)) return b;
  const total = matrahTotal != null ? parseMoney(matrahTotal) : b;
  return total > 0 ? Math.round((b - kom * (b / total)) * 100) / 100 : b;
};

// Yedek parça (kargo) satışları dışa aktarım başlığı + satırı (saf; test edilebilir).
// Alıcı adı/türü ortak yardımcılarla çözülür → bayi / müşteri / anlaşmasız dış firma doğru gösterilir.
export const YEDEK_PARCA_EXPORT_HEAD = ["Alıcı Tipi", "Alıcı", "Yedek Parça", "Miktar", "Birim Fiyat", "Para Birimi", "Toplam", "Ürün Bedeli (Komisyon Hariç)", "Ücretsiz mi?", "Tarih", "Ödendi", "Ödeme Yöntemi", "Çek Durumu", "Taksit Sayısı", "Kredi Kartı Komisyonu", "Komisyon Müşteriye Yansıtıldı", "Teslim Şekli", "Kargo Firma", "Kargo Takip No", "Kargo Durumu", "Farklı Teslimat Adresi", "Makina Tahsisleri", ...SATIS_TEVKIFAT_EXPORT_HEAD, ...IHRAC_EXPORT_HEAD, ...FATURA_TARIHI_EXPORT_HEAD];
// Spec 0079 R32: tevkifat sütunları satırın sonunda (tevkifatsızda boş).
export const yedekParcaExportRow = (s, { dealers = [], customers = [], parts = [], kdvRates = DEFAULT_KDV_RATES } = {}) => {
  const curName = { TRY: "TL", USD: "USD", EUR: "EUR" };
  const tur = { "MÜŞTERİ": "Müşteri", "ANLAŞMASIZ SERVİS": "Anlaşmasız Servis", "BAYİ": "Bayi" }[aliciRozet(s).label] || "Bayi";
  const part = parts.find(p => String(p.id) === String(s.partId)) || {};
  const tahsis = (s.tahsisler || []).map(t => `${t.miktar} → ${customers.find(c => c.id === t.customerId)?.name || t.makinaSerbest || "(makina)"}`).join("; ");
  const teslimSekli = s.fabrikaTeslim ? "Fabrika Teslim" : (s.kargoDurum ? "Kargo" : "—");
  const teslimatAdresi = s.teslimatFarkli
    ? [s.teslimatAd, s.teslimatAdres, [s.teslimatIlce, s.teslimatSehir].filter(Boolean).join(" / "), s.teslimatUlke, s.teslimatTel].filter(Boolean).join(" · ")
    : "";
  const cekDurum = s.yontem === "Çek" ? (s.tahsilEdildi ? "Tahsil edildi" : "Beklemede") : "";
  // Spec 0095 R19: ücretsizde Birim Fiyat ham (R12, saklı fiyat), türetilmiş para hücreleri ve ödeme hücreleri BOŞ (sıfır
  // değil: "sıfır liraya satıldı" okunmasın); "Ücretsiz mi?" Ürün Bedeli'nin ardında (Extra Kalıp satırının emsali).
  const ucretsiz = satisUcretsizMi(s), bedel = yedekParcaBedeli(s);
  return [tur, aliciAd(s, dealers, customers), part.ad || s.partId, parseInt(s.miktar) || 0,
    parseMoney(s.birimFiyat), curName[CURRENCIES.includes(s.currency) ? s.currency : "TRY"],
    ucretsiz ? "" : bedel, ucretsiz ? "" : urunBedeliKomisyonHaric(bedel, s), ucretsiz ? "Evet" : "Hayır", s.tarih || "", ucretsiz ? "" : s.odendi ? "Evet" : "Hayır",
    (s.odendi && !ucretsiz) ? (s.yontem || "Nakit") : "", cekDurum, kartTaksitEtiket(s), kartKomisyonTutar(s), komisyonYansitildiEtiket(s),
    teslimSekli, s.kargoFirma || "", s.kargoTakipNo || "", s.kargoDurum || "", teslimatAdresi, tahsis,
    ...(ucretsiz ? ["", ""] : satisTevkifatExportHucreleri(s.faturaTipi, bedel, satisGelirTarihi(s, s.tarih), kdvRates, s)),
    ...(ucretsiz ? ["", ""] : ihracKayitliExportHucreleri(s.faturaTipi, bedel, satisGelirTarihi(s, s.tarih), kdvRates, s)), // spec 0114 R34
    ...faturaTarihiHucresi(s)]; // spec 0184 R24
};

// Finans Özeti (Dışa Aktar) toplamları — saf; Finance.jsx ile AYNI gelir kuralları:
// servis ücreti yalnız Altuntaş'ın yaptığı ücretli-tip servislerde gelirdir (isServisUcretliMi) ve
// KDV HARİÇ girilir → KDV üstüne eklenir (calcKDV: yalnız Faturalı Yurtiçi). Eskiden burada ücret KDV
// dahil varsayılıp içinden ayrıştırılıyordu (extractKDV) ve dış firma servisleri de sayılıyordu; aynı
// servis için Excel ile aylık rapor farklı KDV gösteriyordu (Derya Yemek: 2.270 vs 1.892).
export const finansOzetiHesapla = ({ customers = [], services = [], partSales = [], kdvRates = DEFAULT_KDV_RATES, factoryName = "Altuntaş Makina", iadeler = null } = {}) => {
  // 2. el devir olsa bile orijinal satışın bedeli sayılır (Finance.jsx ile tutarlı)
  const real = customers;
  const cur = (x) => (CURRENCIES.includes(x) ? x : "TRY");
  const e3 = () => ({ TRY: 0, USD: 0, EUR: 0 });
  const gercekCiro = e3(), toplamCiro = e3(), faturaliTutar = e3(), kdv = e3(), komisyon = e3(), extra = e3(), alacak = e3(), servisUc = e3();
  real.forEach(c => {
    const k = cur(c.currency);
    const tip = normalizeSaleType(c.faturali);
    const kdvTutar = tahsilEdilecekKdv(tip, c.faturaBedeli, satisGelirTarihi(c, c.installDate), kdvRates, c); // spec 0079 R32: düşülmüş tutar; spec 0184 R24/2
    gercekCiro[k] += parseMoney(c.fabrikaSatisBedeli) || faturaBedeliOf(c);
    // Komisyon GİDER olarak çıkarılır (eklenmez) — Finance.jsx'teki Toplam Bedel ile tutarlı
    toplamCiro[k] += parseMoney(c.fabrikaSatisBedeli) + kdvTutar - parseMoney(c.komisyon);
    if (isFaturali(tip)) faturaliTutar[k] += faturaBedeliOf(c);
    kdv[k] += kdvTutar;
    komisyon[k] += parseMoney(c.komisyon);
    alacak[k] += parseMoney(c.kalanBorc);
  });
  // Servis: işçilik (Altuntaş, ücretli tip) + Altuntaş parçası (kendi servisimizde) + anlaşmalı servise
  // satılan Altuntaş parçası (dış firma servisinde). Hepsi KDV hariç girilir; KDV üstüne, kaydın kendi
  // fatura tipine göre (aylık rapor "BAKIM ONARIM GELİRLERİ" bölümüyle birebir).
  const servisParca = e3(), anlasmaliParca = e3();
  services.filter(s => !s.deletedAt).forEach(s => {
    const iscilik = isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0;
    const parca = isParcaUcretliMi(s) ? altuntasParcaBedeli(s) : 0;
    if (iscilik > 0) {
      const k = cur(s.currency);
      servisUc[k] += iscilik;
      kdv[k] += tahsilEdilecekKdv(s.faturaTipi, iscilik, satisGelirTarihi(s, s.date), kdvRates, s);
    }
    if (parca > 0) {
      const k = cur(s.parcaCurrency || s.currency);
      (isAltuntasServisi(s, factoryName) ? servisParca : anlasmaliParca)[k] += parca;
      kdv[k] += tahsilEdilecekKdv(s.faturaTipi, parca, satisGelirTarihi(s, s.date), kdvRates, s);
    }
  });
  // Toplam Extra Kalıp Satışı — donmuş extraKalipFiyati yerine canlı Extra Kalıp sekmesi verisi
  partSales.forEach(p => { extra[cur(p.currency)] += parseMoney(p.ucret); });
  const net = e3();
  // Spec 0171 R15: satıştan iade (KDV hariç) ayrı satır ve net toplamdan düşer; iade yoksa alan yok (çıktı spec öncesiyle aynı).
  const iadeOz = iadeler ? iadeOzeti(iadeler) : null;
  const iade = iadeOz ? CURRENCIES.reduce((a, k) => ({ ...a, [k]: iadeOz.net[k] || 0 }), {}) : null;
  CURRENCIES.forEach(k => { net[k] = gercekCiro[k] + extra[k] + servisUc[k] + servisParca[k] + anlasmaliParca[k] - komisyon[k] - (iade ? iade[k] : 0); });
  const kalipAdet = real.reduce((t, c) => t + (Array.isArray(c.kaliplar) ? c.kaliplar.length : (parseInt(c.kalipSayisi, 10) || 0)), 0);
  // Satış tipi kırılımı
  const tipAdet = { "Faturalı Yurtiçi": 0, "Faturalı Yurtdışı": 0, "Faturasız Yurtiçi": 0, "Faturasız Yurtdışı": 0 };
  real.forEach(c => { const t = normalizeSaleType(c.faturali); if (tipAdet[t] != null) tipAdet[t]++; });
  return { real, gercekCiro, toplamCiro, faturaliTutar, kdv, komisyon, extra, alacak, servisUc, servisParca, anlasmaliParca, net, kalipAdet, tipAdet, ...(iade ? { iade } : {}) };
};

// Finans Özeti satırları (saf; Excel/CSV'ye bu haliyle yazılır).
export const finansOzetiSatirlari = (oz, services = [], tarih = new Date().toLocaleDateString("tr-TR")) => {
  const { real, gercekCiro, toplamCiro, faturaliTutar, kdv, komisyon, extra, alacak, servisUc, servisParca, anlasmaliParca, net, kalipAdet, tipAdet, iade } = oz;
  const line = (label, obj) => [label, obj.TRY, obj.USD, obj.EUR];
  return [
    ["FİNANS ÖZETİ", tarih, "", ""],
    [],
    ["Toplam Satılan Makina", real.length],
    ["Toplam Satılan Kalıp", kalipAdet],
    ["Faturalı Yurtiçi", tipAdet["Faturalı Yurtiçi"]],
    ["Faturalı Yurtdışı", tipAdet["Faturalı Yurtdışı"]],
    ["Faturasız Yurtiçi", tipAdet["Faturasız Yurtiçi"]],
    ["Faturasız Yurtdışı", tipAdet["Faturasız Yurtdışı"]],
    ["Garanti Dışı Servis Sayısı", services.filter(s => !s.deletedAt && s.type === "Garanti Dışı").length],
    [],
    ["TUTARLAR", "₺ (TL)", "$ (USD)", "€ (EUR)"],
    line("Gerçek Ciro (fiili satış)", gercekCiro),
    line("Toplam Bedel (Fabrika Bedeli + KDV - Komisyon)", toplamCiro),
    line("Faturalı Tutar (resmi)", faturaliTutar),
    line("Toplam KDV (makina + servis + parça)", kdv),
    line("Toplam Extra Kalıp Satışı", extra),
    line("Toplam Servis İşçilik Ücreti (KDV hariç)", servisUc),
    line("Toplam Servis Parça Ücreti — Altuntaş servisi (KDV hariç)", servisParca),
    line("Toplam Anlaşmalı Servise Parça Ücreti (KDV hariç)", anlasmaliParca),
    line("Toplam Ödenen Komisyon", komisyon),
    ...(iade ? [line("Satıştan İade (KDV hariç)", iade)] : []), // spec 0171 R15
    line("NET GENEL TOPLAM", net),
    line("Kalan Alacak / Tahsil Edilecek", alacak),
  ];
};

// Servis Kayıtları raporu (spec 0127 Karar 20: saf satır, yedekParcaExportRow emsali). Kalıp tamirinin altı sütunu tevkifat
// bloğunun ÖNÜNDE (R7, 0079 R32); ihraç kayıtlı servise uygulanmaz, sütunu yok. Kalıp hücresi çıktının kalıp satırıyla, sevk
// hücreleri çıktının kapısıyla aynı yoldan okunur (C1, R6/5); tarih fmtTR, teslim şekli ham Türkçe (R6/3, R6/4); boş hücre "" (R8).
export const SERVIS_KALIP_EXPORT_HEAD = ["Servis Gören Kalıplar", "Kalıp Teslim Şekli", "Kalıp Kargo Firması", "Kalıp Takip No", "Kalıp Kargo Tarihi", "Kalıbı Veren Kişi"];
export const SERVIS_EXPORT_HEAD = ["Müşteri", "Model", "Seri No", "Servis Türü", "Durum", "Yapılan İşlem", "Tarih", "Teknisyen", "İşlemi Yapan Firma", "Dış Firma Yetkili", "Dış Firma Telefon", "Dış Firma Ülke", "Dış Firma Şehir", "Para Birimi", "Servis Ücreti", "Servis Ücreti (Komisyon Hariç)", "Ödendi mi?", "Ödeme Yöntemi", "Çek Vade Tarihi", "Çek Durumu", "Taksit Sayısı", "Kredi Kartı Komisyonu", "Komisyon Müşteriye Yansıtıldı", "Yapılan İşler", "Müşteri Talimatı", ...SERVIS_KALIP_EXPORT_HEAD, ...SATIS_TEVKIFAT_EXPORT_HEAD, ...FATURA_TARIHI_EXPORT_HEAD];
export const servisKalipExportHucreleri = (s) => {
  const p = kalipDonusuParcalari(s);
  return [kalipListesiMetni(s), p ? p.teslim : "", p ? p.firma : "", p ? p.takip : "", p && p.tarih ? fmtTR(p.tarih) : "", p ? p.kisi : ""];
};
const SERVIS_PARA_ADI = { TRY: "TL", USD: "USD", EUR: "EUR" };
export const servisExportRow = (s, { customers = [], kdvRates = DEFAULT_KDV_RATES } = {}) => {
  const c = customers.find(x => x.id === s.customerId) || {};
  const cekDurum = s.yontem === "Çek" ? (s.tahsilEdildi ? "Tahsil edildi" : "Beklemede") : "";
  return [c.name, c.model, c.serialNo, s.type, s.durum || "", s.repairPlace, s.date, s.tech,
    s.islemFirma === "Diğer" ? (s.islemFirmaAd || "Diğer") : s.islemFirma, s.islemFirmaYetkili, s.islemFirmaTel, s.islemFirmaUlke, s.islemFirmaSehir,
    SERVIS_PARA_ADI[CURRENCIES.includes(s.currency) ? s.currency : "TRY"], parseMoney(s.servisUcreti),
    urunBedeliKomisyonHaric(s.servisUcreti, s, parseMoney(s.servisUcreti) + (s.parcaUcretsizMi ? 0 : parseMoney(s.parcaUcreti))),
    s.odendi ? "Evet" : "Hayır", s.odendi ? (s.yontem || "Nakit") : "",
    (s.yontem === "Çek" && s.vadeTarihi) ? fmtTR(s.vadeTarihi) : "", cekDurum, kartTaksitEtiket(s), kartKomisyonTutar(s), komisyonYansitildiEtiket(s),
    s.yapilanIsler, s.musteriTalimati,
    ...servisKalipExportHucreleri(s),
    ...satisTevkifatExportHucreleri(s.faturaTipi, parseMoney(s.servisUcreti) + (s.parcaUcretsizMi ? 0 : parseMoney(s.parcaUcreti)), satisGelirTarihi(s, s.date), kdvRates, s), // spec 0079 R32
    ...faturaTarihiHucresi(s)]; // spec 0184 R24
};
// Spec 0068 R3–R5 (AC-5, AC-6): çek portföyü satırı. Çek bilgisi tek okuma yoluyla (cekBilgisi: bağlı çekte tutar, vade ve
// alınma tarihi tahsilattan, bağsızda çekin kendi alanlarından). İki taraf sütunu ayrıdır; verilen çekin alacaklısı çekin
// kendi alacakliAd alanından okunur (gider/kasa bölümleri bu dosyaya girmez, gizlilik taraması). Alacaklısı çalışan olan çek
// (çalışana ciro ya da kendi çekimizle çalışana ödeme) HİÇ listelenmez: tek kişiye yapılmış ödemedir ve 0047 gizlilik sınırı
// çalışan adını da kişi bazlı ödemeyi de (tutar, tarih) çıktıdan dışlar (R27, TY kararı 2026-10-02: tamamen çıkar). Tahsilatı
// çöpte olan bağlı çek listelenmez (portföyle aynı kural).
// Spec 0101 R10, Karar 25: stok dışa aktarmasının başlığı ve satırı (Excel ve CSV aynı diziden). Çap Model'in hemen sağında,
// çapsızda boş dize (fmtKalipCapi).
export const STOK_EXPORT_HEAD = ["Model", "Makina Kalıp Çapı", "Seri No", "Stoğa Giriş Tarihi", "Not"];
export const stokExportRow = (s) => [s.model, fmtKalipCapi(s.kalipCapi), s.serialNo, s.addedDate, s.note];
export const CEK_EXPORT_HEAD = ["Yön", "Çek No", "Banka", "Keşideci", "Tür", "Tutar", "Para Birimi", "Vade", "Alınma / Yazılma Tarihi", "Durum", "Müşteri / Kimden", "Alacaklı", "Tahsilata Bağlı"];
export const cekExportRow = (c, pById, customers = []) => {
  if (c?.alacakliTur === "calisan") return null;
  const b = cekBilgisi(c, pById);
  if (!b) return null;
  const verilen = yonOf(c) === "verilen";
  const musteri = b.customerId != null ? (customers.find(x => String(x.id) === String(b.customerId))?.name || "") : "";
  return [verilen ? "Verilen" : "Alınan", c.no || "", c.banka || "", c.kesideci || "", CEK_TUR_AD[c.tur] || c.tur || "", b.tutarK / 100, b.currency, b.vade, b.tarih,
    CEK_DURUM_AD[c.durum] || c.durum || "", verilen ? "" : (musteri || b.kimden || ""), c.alacakliAd || "", b.bagli ? "Evet" : "Hayır"];
};

export const SettingsExport = ({ customers, services, dealers, stock, partSales, payments, notes, parts, faturalar = [], appSettings, factory = null, flash, teklifler = [], uretimFormlari = [], partStock = [], partStockLog = [], gorusmeler = [], calisanlar = [], yedekParcaSatislar = [], malzemeler = [], serverPermissions = null, cekler = null, iadeler = [] }) => {
  const [exportTooltip, setExportTooltip] = useState(null); // tablodaki üzerine gelinen rapor başlığı (native title yerine elle çizilen tooltip)

  // ── Dışa aktarımları e-posta ile gönder (CSV/XLSX, içerik otomatik ek olarak eklenir) ──
  // Ortak e-posta hook'u (exportMail* adlarıyla aliaslanır — açılış/gönderim kodu değişmesin).
  const { mailDraft: exportMailDraft, setMailDraft: setExportMailDraft, mailSendState: exportMailSendState, setMailSendState: setExportMailSendState, sendMail: sendExportMailDraft } = useMailSender(serverPermissions);
  const [acikGruplar, setAcikGruplar] = useState(() => new Set()); // rapor grupları akordeon
  const exportSablon = (label) => renderMailTemplate(appSettings?.mailTemplates, "disaAktarim", {
    belge: label, firmaAdi: firmaKimligi(factory, "", "Altuntaş Makina").evrakUnvani, // spec 0166 R17: dışa aktarma bugün
  });
  const openExportMailCSV = (rows, filename, label) => {
    const sablon = exportSablon(label);
    setExportMailDraft({
      to: "", subject: sablon.konu, text: sablon.metin,
      attachmentBase64: utf8ToBase64(buildCSV(rows)), attachmentFilename: filename, mimeType: "text/csv;charset=utf-8",
    });
    setExportMailSendState({ state: "idle", error: null });
  };
  const openExportMailXLSXBase64 = (base64, filename, label) => {
    const sablon = exportSablon(label);
    setExportMailDraft({
      to: "", subject: sablon.konu, text: sablon.metin,
      attachmentBase64: base64, attachmentFilename: filename, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    setExportMailSendState({ state: "idle", error: null });
  };
  const sendExportMail = async () => {
    const res = await sendExportMailDraft({
      to: exportMailDraft.to, subject: exportMailDraft.subject, text: exportMailDraft.text,
      attachments: [{ filename: exportMailDraft.attachmentFilename, contentBase64: exportMailDraft.attachmentBase64, mimeType: exportMailDraft.mimeType }],
      type: "disaaktarim",
    });
    if (res?.ok) flash("ok", "E-posta gönderildi.");
  };
  const exportFinance = async (mode = "download") => {
    const oz = finansOzetiHesapla({ customers, services, partSales, kdvRates: appSettings?.kdvRates ?? DEFAULT_KDV_RATES, factoryName: factory?.name, iadeler });
    const rows = finansOzetiSatirlari(oz, services);
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Finans"); openExportMailXLSXBase64(b64, "finans-ozeti.xlsx", "Finans Özeti"); return; }
      await downloadXlsx(rows, "finans-ozeti.xlsx", "Finans"); flash("ok", "Finans özeti Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "finans-ozeti.csv", "Finans Özeti"); return; }
      downloadCSV(rows, "finans-ozeti.csv"); flash("ok", "Finans özeti Excel (CSV) olarak indirildi.");
    }
  };
  const exportCustomers = async (mode = "download") => {
    const head = ["Firma", "Telefon", "E-posta", "Ülke", "Şehir", "Adres", "Model", "Makina Kalıp Çapı", "Seri No", "Kalıplar", "Satış Tarihi", "Garanti Bitiş", "Satış Yapan", "Satış Tipi", "Para Birimi", "Fabrika Satış Bedeli", "Fatura Bedeli", "KDV", "Komisyon", "Extra Kalıp", "Kalan Borç", "2. El mi?", "Yetkili1 Ad", "Yetkili1 Telefon", "Yetkili2 Ad", "Yetkili2 Telefon", "Ödeme Planı", "Kaynak Teklif No", "Brüt Kg", ...SATIS_TEVKIFAT_EXPORT_HEAD, ...IHRAC_EXPORT_HEAD, ...ISTISNA_EXPORT_HEAD, ...IADE_EXPORT_HEAD, ...FATURA_TARIHI_EXPORT_HEAD]; // spec 0164 R18: sona; spec 0171 R15: iade; spec 0184 R24: fatura tarihi en sonda
    const curName = { TRY: "TL", USD: "USD", EUR: "EUR" };
    const kdvRates = appSettings?.kdvRates ?? DEFAULT_KDV_RATES;
    const rows = [head, ...customers.map(c => [
      c.name, c.phone, c.email, c.country, c.city, c.adres, c.model, fmtKalipCapi(c.kalipCapi), c.serialNo,
      (c.kaliplar || []).map(k => `${k.ad}${k.olcu ? " (" + k.olcu + ")" : ""}`).join(", "),
      c.installDate, c.warrantyEnd, c.satisYapan, normalizeSaleType(c.faturali),
      curName[CURRENCIES.includes(c.currency) ? c.currency : "TRY"],
      parseMoney(c.fabrikaSatisBedeli), faturaBedeliOf(c), tahsilEdilecekKdv(c.faturali, c.faturaBedeli, satisGelirTarihi(c, c.installDate), kdvRates, c), // spec 0184 R24/2
      parseMoney(c.komisyon), parseMoney(c.extraKalipFiyati), parseMoney(c.kalanBorc),
      c.isResale ? "Evet" : "Hayır",
      c.yetkili1Ad, c.yetkili1Tel, c.yetkili2Ad, c.yetkili2Tel,
      (c.odemePlani || []).map(r => `${r.vadeTarihi || "-"}: ${parseMoney(r.tutar)} (${r.odemeId ? "Ödendi" : "Bekliyor"})`).join("; "),
      c.fromTeklifId ? (teklifler.find(t => t.id === c.fromTeklifId)?.no || c.fromTeklifId) : "",
      c.brutKg ?? "",
      ...satisTevkifatExportHucreleri(c.faturali, c.faturaBedeli, satisGelirTarihi(c, c.installDate), kdvRates, c), // spec 0079 R32
      ...ihracKayitliExportHucreleri(c.faturali, c.faturaBedeli, satisGelirTarihi(c, c.installDate), kdvRates, c), // spec 0114 R34
      ...kdvIstisnasiExportHucreleri(c.faturali, c), // spec 0164 R18
      ...iadeExportHucreleri(c, iadeler), // spec 0171 R15
      ...faturaTarihiHucresi(c), // spec 0184 R24
    ])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Müşteriler"); openExportMailXLSXBase64(b64, "musteriler.xlsx", "Müşteri Listesi"); return; }
      await downloadXlsx(rows, "musteriler.xlsx", "Müşteriler"); flash("ok", "Müşteri listesi Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "musteriler.csv", "Müşteri Listesi"); return; }
      downloadCSV(rows, "musteriler.csv"); flash("ok", "Müşteri listesi Excel (CSV) olarak indirildi.");
    }
  };
  const exportServices = async (mode = "download") => {
    const kdvRates = appSettings?.kdvRates ?? DEFAULT_KDV_RATES;
    const rows = [SERVIS_EXPORT_HEAD, ...services.map(s => servisExportRow(s, { customers, kdvRates }))];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Servis"); openExportMailXLSXBase64(b64, "servis-kayitlari.xlsx", "Servis Kayıtları"); return; }
      await downloadXlsx(rows, "servis-kayitlari.xlsx", "Servis"); flash("ok", "Servis kayıtları Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "servis-kayitlari.csv", "Servis Kayıtları"); return; }
      downloadCSV(rows, "servis-kayitlari.csv"); flash("ok", "Servis kayıtları Excel (CSV) olarak indirildi.");
    }
  };
  const exportDealers = async (mode = "download") => {
    const head = ["Bayi/Firma Adı", "Yetkili", "Telefon", "E-posta", "Adres", "Ülke", "Şehir", "Bayi mi", "Anlaşmalı Servis mi", "Not"];
    const rows = [head, ...dealers.map(d => [d.name, d.contact, d.phone, d.email, d.adres, d.country, d.city, d.bayiMi !== false ? "Evet" : "Hayır", d.anlasmaliServisMi ? "Evet" : "Hayır", d.note])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Bayiler"); openExportMailXLSXBase64(b64, "bayiler.xlsx", "Bayi Listesi"); return; }
      await downloadXlsx(rows, "bayiler.xlsx", "Bayiler"); flash("ok", "Bayi listesi Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "bayiler.csv", "Bayi Listesi"); return; }
      downloadCSV(rows, "bayiler.csv"); flash("ok", "Bayi listesi Excel (CSV) olarak indirildi.");
    }
  };
  const exportStock = async (mode = "download") => {
    const rows = [STOK_EXPORT_HEAD, ...stock.map(stokExportRow)];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Stok"); openExportMailXLSXBase64(b64, "stok.xlsx", "Stok Listesi"); return; }
      await downloadXlsx(rows, "stok.xlsx", "Stok"); flash("ok", "Stok listesi Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "stok.csv", "Stok Listesi"); return; }
      downloadCSV(rows, "stok.csv"); flash("ok", "Stok listesi Excel (CSV) olarak indirildi.");
    }
  };
  const exportPartSales = async (mode = "download") => {
    const head = ["Müşteri", "Tür", "Kalıp/Parça Adı", "Ölçü", "Tarih", "Satış Yapan Firma", "Dış Firma Yetkili", "Dış Firma Telefon", "Dış Firma Ülke", "Dış Firma Şehir", "Para Birimi", "Ücret", "Ürün Fiyatı (Komisyon Hariç)", "Ücretsiz mi?", "Fatura Tipi", "Ödendi mi?", "Ödeme Yöntemi", "Çek Durumu", "Taksit Sayısı", "Kredi Kartı Komisyonu", "Komisyon Müşteriye Yansıtıldı", "Kaynak Teklif No", "Üretim Formuna Gönder", "Kargo Durumu", "Kargo Firma", "Kargo Takip No", "Farklı Teslimat Adresi", ...SATIS_TEVKIFAT_EXPORT_HEAD, ...IHRAC_EXPORT_HEAD, ...ISTISNA_EXPORT_HEAD, ...FATURA_TARIHI_EXPORT_HEAD]; // spec 0164 R18, spec 0184 R24
    const kdvRates = appSettings?.kdvRates ?? DEFAULT_KDV_RATES;
    const curName = { TRY: "TL", USD: "USD", EUR: "EUR" };
    const rows = [head, ...partSales.map(p => {
      const c = customers.find(x => x.id === p.customerId) || {};
      const cekDurum = p.yontem === "Çek" ? (p.tahsilEdildi ? "Tahsil edildi" : "Beklemede") : "";
      const teslimatAdresi = p.teslimatFarkli
        ? [p.teslimatAd, p.teslimatAdres, [p.teslimatIlce, p.teslimatSehir].filter(Boolean).join(" / "), p.teslimatUlke, p.teslimatTel].filter(Boolean).join(" · ")
        : "";
      return [c.name, p.tur, p.ad, p.olcu, p.tarih,
        p.satisFirma === "Diğer" ? (p.satisFirmaAd || "Diğer") : p.satisFirma, p.satisFirmaYetkili, p.satisFirmaTel, p.satisFirmaUlke, p.satisFirmaSehir,
        curName[CURRENCIES.includes(p.currency) ? p.currency : "TRY"],
        parseMoney(p.ucret), p.ucretsizMi ? "" : urunBedeliKomisyonHaric(p.ucret, p), p.ucretsizMi ? "Evet" : "Hayır", p.faturaTipi, p.odendi ? "Evet" : "Hayır",
        (p.odendi && !p.ucretsizMi) ? (p.yontem || "Nakit") : "", cekDurum, kartTaksitEtiket(p), kartKomisyonTutar(p), komisyonYansitildiEtiket(p),
        p.teklifId ? (teklifler.find(t => t.id === p.teklifId)?.no || p.teklifId) : "",
        p.uretimFormGonder ? "Evet" : "Hayır",
        p.kargoDurum || "", p.kargoFirma || "", p.kargoTakipNo || "", teslimatAdresi,
        ...(p.ucretsizMi ? ["", ""] : satisTevkifatExportHucreleri(p.faturaTipi, p.ucret, satisGelirTarihi(p, p.tarih), kdvRates, p)), // spec 0079 R32
        ...(p.ucretsizMi ? ["", ""] : ihracKayitliExportHucreleri(p.faturaTipi, p.ucret, satisGelirTarihi(p, p.tarih), kdvRates, p)), // spec 0114 R34
        ...kdvIstisnasiExportHucreleri(p.faturaTipi, p), // spec 0164 R18 (ücretsizde boş)
        ...faturaTarihiHucresi(p)]; // spec 0184 R24
    })];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Kalıp Satışları"); openExportMailXLSXBase64(b64, "extra-kalip-satislari.xlsx", "Extra Kalıp Satışları"); return; }
      await downloadXlsx(rows, "extra-kalip-satislari.xlsx", "Kalıp Satışları"); flash("ok", "Extra Kalıp satışları Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "extra-kalip-satislari.csv", "Extra Kalıp Satışları"); return; }
      downloadCSV(rows, "extra-kalip-satislari.csv"); flash("ok", "Extra Kalıp satışları Excel (CSV) olarak indirildi.");
    }
  };
  const exportPayments = async (mode = "download") => {
    const head = ["Müşteri", "Tarih", "Para Birimi", "Tutar", "Yöntem", "Vade Tarihi", "Tahsil Edildi", "Taksit Sayısı", "Kredi Kartı Komisyonu", "Komisyon Müşteriye Yansıtıldı", "Not"];
    const curName = { TRY: "TL", USD: "USD", EUR: "EUR" };
    const rows = [head, ...payments.map(p => {
      const c = customers.find(x => x.id === p.customerId) || {};
      const yontem = p.yontem || "Nakit";
      const cekMi = yontem === "Çek";
      return [
        c.name, p.tarih, curName[CURRENCIES.includes(p.currency) ? p.currency : "TRY"], parseMoney(p.tutar), yontem,
        cekMi && p.vadeTarihi ? fmtTR(p.vadeTarihi) : "",
        cekMi ? (cekGelirMi(p) ? "Evet" : "Hayır") : "", // spec 0040: çek kaydına bağlıysa çekin durumu (tahsil/ciro)
        kartTaksitEtiket(p), kartKomisyonTutar(p), komisyonYansitildiEtiket(p),
        p.not,
      ];
    })];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Ödemeler"); openExportMailXLSXBase64(b64, "odemeler.xlsx", "Ödemeler / Kapora"); return; }
      await downloadXlsx(rows, "odemeler.xlsx", "Ödemeler"); flash("ok", "Ödeme/kapora geçmişi Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "odemeler.csv", "Ödemeler / Kapora"); return; }
      downloadCSV(rows, "odemeler.csv"); flash("ok", "Ödeme/kapora geçmişi Excel (CSV) olarak indirildi.");
    }
  };
  const exportNotes = async (mode = "download") => {
    const head = ["İçerik", "Güncellenme Tarihi"];
    const rows = [head, ...notes.map(n => [n.content, n.updatedAt])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Notlar"); openExportMailXLSXBase64(b64, "notlar.xlsx", "Notlar"); return; }
      await downloadXlsx(rows, "notlar.xlsx", "Notlar"); flash("ok", "Notlar Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "notlar.csv", "Notlar"); return; }
      downloadCSV(rows, "notlar.csv"); flash("ok", "Notlar Excel (CSV) olarak indirildi.");
    }
  };
  const exportParts = async (mode = "download") => {
    // Spec 0087 R11: başlık ve satır içe aktarmayla tek kaynaktan; maliyet son sütun.
    // Spec 0121 R12/2 (AC-50): setin maliyet hücresi çözülmüş maliyeti taşır; katalog bir kez kurulur.
    const katalog = setKatalogu(parts);
    const malzemeKat = malzemeKatalogu(malzemeler); // spec 0132 R21 (AC-72): malzeme kaynaklı parçanın çözülmüş maliyeti
    const rows = [PARCA_AKTARMA_BASLIKLARI, ...parts.map(p => parcaDisaAktarmaSatiri(p, katalog, malzemeKat, appSettings?.fiyatAyarlari))];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Yedek Parça"); openExportMailXLSXBase64(b64, "yedek-parca-tanimlari.xlsx", "Yedek Parça Tanımları"); return; }
      await downloadXlsx(rows, "yedek-parca-tanimlari.xlsx", "Yedek Parça"); flash("ok", "Yedek parça tanımları Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "yedek-parca-tanimlari.csv", "Yedek Parça Tanımları"); return; }
      downloadCSV(rows, "yedek-parca-tanimlari.csv"); flash("ok", "Yedek parça tanımları Excel (CSV) olarak indirildi.");
    }
  };
  const exportFaturalar = async (mode = "download") => {
    const head = ["Fatura No", "Tarih", "Firma", "Ülke", "Şehir", "Para Birimi", "Ödeme Şekli", "Teslim Şekli", "Not"];
    const rows = [head, ...faturalar.map(f => [f.no, f.tarih, f.firma, f.ulke, f.sehir, f.currency, f.payment, f.delivery, f.not])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Faturalar"); openExportMailXLSXBase64(b64, "faturalar.xlsx", "Yurt Dışı Faturalar"); return; }
      await downloadXlsx(rows, "faturalar.xlsx", "Faturalar"); flash("ok", "Fatura listesi Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "faturalar.csv", "Yurt Dışı Faturalar"); return; }
      downloadCSV(rows, "faturalar.csv"); flash("ok", "Fatura listesi Excel (CSV) olarak indirildi.");
    }
  };
  const exportTeklifler = async (mode = "download") => {
    const head = ["Teklif No", "Tarih", "Durum", "Tür", "Firma", "Ülke", "Şehir", "Para Birimi", "Not", "Satışa Dönüştü", "Takipten Kaldırıldı"];
    const rows = [head, ...teklifler.map(t => [
      t.no || "", t.tarih || "", t.durum || "", t.tur || "",
      t.firma || "", t.country || "", t.city || "", t.currency || "", t.not || "",
      t.satisTamam ? "Evet" : "Hayır", t.takipKapali ? "Evet" : "Hayır",
    ])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Teklifler"); openExportMailXLSXBase64(b64, "teklifler.xlsx", "Teklifler"); return; }
      await downloadXlsx(rows, "teklifler.xlsx", "Teklifler"); flash("ok", "Teklif listesi Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "teklifler.csv", "Teklifler"); return; }
      downloadCSV(rows, "teklifler.csv"); flash("ok", "Teklif listesi CSV olarak indirildi.");
    }
  };
  const exportUretimFormlari = async (mode = "download") => {
    const head = ["Form No", "Tarih", "Ürün", "Model", "Miktar", "Durum", "Not"];
    const rows = [head, ...uretimFormlari.map(f => [
      f.no || f.id || "", f.tarih || f.date || "", f.urun || f.product || "",
      f.model || "", f.miktar || f.quantity || "", f.durum || f.status || "", f.not || f.note || "",
    ])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Üretim Formları"); openExportMailXLSXBase64(b64, "uretim-formlari.xlsx", "Üretim Formları"); return; }
      await downloadXlsx(rows, "uretim-formlari.xlsx", "Üretim Formları"); flash("ok", "Üretim formları Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "uretim-formlari.csv", "Üretim Formları"); return; }
      downloadCSV(rows, "uretim-formlari.csv"); flash("ok", "Üretim formları CSV olarak indirildi.");
    }
  };
  const exportGorusmeler = async (mode = "download") => {
    const head = ["Tarih", "Müşteri", "Tür", "Not", "Takip Tarihi", "Tamamlandı", "Kullanıcı"];
    const custName = (id) => customers.find(c => c.id === id)?.name || "";
    const rows = [head, ...gorusmeler.filter(g => !g.deletedAt).map(g => [
      g.tarih || "", custName(g.customerId), g.tur || "", g.not || "",
      g.takipTarihi || "", g.tamamlandi ? "Evet" : "Hayır", g.kullanici || "",
    ])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Görüşmeler"); openExportMailXLSXBase64(b64, "gorusmeler.xlsx", "Görüşmeler"); return; }
      await downloadXlsx(rows, "gorusmeler.xlsx", "Görüşmeler"); flash("ok", "Görüşmeler Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "gorusmeler.csv", "Görüşmeler"); return; }
      downloadCSV(rows, "gorusmeler.csv"); flash("ok", "Görüşmeler CSV olarak indirildi.");
    }
  };
  const exportPartStock = async (mode = "download") => {
    const head = ["Yedek Parça", "Stok Miktarı (adet)", "Son Güncelleme"];
    const rows = [head, ...partStock.map(s => {
      const part = parts.find(p => String(p.id) === String(s.partId)) || {};
      return [part.ad || s.partId, s.miktar ?? 0, s.sonGuncelleme || ""];
    })];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Parça Stoğu"); openExportMailXLSXBase64(b64, "parca-stogu.xlsx", "Parça Stoğu"); return; }
      await downloadXlsx(rows, "parca-stogu.xlsx", "Parça Stoğu"); flash("ok", "Parça stoğu Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "parca-stogu.csv", "Parça Stoğu"); return; }
      downloadCSV(rows, "parca-stogu.csv"); flash("ok", "Parça stoğu CSV olarak indirildi.");
    }
  };
  const exportPartStockLog = async (mode = "download") => {
    const head = ["Yedek Parça", "Tarih", "İşlem Tipi", "Miktar", "Not"];
    const rows = [head, ...partStockLog.map(l => {
      const part = parts.find(p => String(p.id) === String(l.partId)) || {};
      const tip = hareketTipAdi(l.tip); // spec 0065 R8: karşı hareketler dahil okunur ad (tek liste)
      return [part.ad || l.partId, l.tarih || "", tip, l.miktar ?? "", l.notlar || ""];
    })];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Stok Hareketleri"); openExportMailXLSXBase64(b64, "stok-hareketleri.xlsx", "Stok Hareketleri"); return; }
      await downloadXlsx(rows, "stok-hareketleri.xlsx", "Stok Hareketleri"); flash("ok", "Stok hareketleri Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "stok-hareketleri.csv", "Stok Hareketleri"); return; }
      downloadCSV(rows, "stok-hareketleri.csv"); flash("ok", "Stok hareketleri CSV olarak indirildi.");
    }
  };
  const exportCalisanlar = async (mode = "download") => {
    const head = ["Çalışan Adı"];
    const rows = [head, ...calisanlar.filter(c => !c.deletedAt).map(c => [c.ad || ""])];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Çalışanlar"); openExportMailXLSXBase64(b64, "firma-calisanlari.xlsx", "Firma Çalışanları"); return; }
      await downloadXlsx(rows, "firma-calisanlari.xlsx", "Çalışanlar"); flash("ok", "Firma çalışanları Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "firma-calisanlari.csv", "Firma Çalışanları"); return; }
      downloadCSV(rows, "firma-calisanlari.csv"); flash("ok", "Firma çalışanları CSV olarak indirildi.");
    }
  };
  const exportYedekParcaSatislar = async (mode = "download") => {
    const rows = [YEDEK_PARCA_EXPORT_HEAD, ...yedekParcaSatislar.filter(s => !s.deletedAt).map(s => yedekParcaExportRow(s, { dealers, customers, parts, kdvRates: appSettings?.kdvRates ?? DEFAULT_KDV_RATES }))];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Yedek Parça Satışları"); openExportMailXLSXBase64(b64, "yedek-parca-satislari.xlsx", "Yedek Parça (Kargo) Satışları"); return; }
      await downloadXlsx(rows, "yedek-parca-satislari.xlsx", "Yedek Parça Satışları"); flash("ok", "Yedek parça satışları Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "yedek-parca-satislari.csv", "Yedek Parça (Kargo) Satışları"); return; }
      downloadCSV(rows, "yedek-parca-satislari.csv"); flash("ok", "Yedek parça satışları CSV olarak indirildi.");
    }
  };
  // Spec 0068 R3, R24: çek portföyü (yalnız kasa yetkisiyle cekler gelir; null ise rapor listelenmez).
  const cekSatirlari = () => { const pById = tahsilatHaritasi(payments); return (cekler || []).map(c => cekExportRow(c, pById, customers)).filter(Boolean); };
  const exportCekler = async (mode = "download") => {
    const rows = [CEK_EXPORT_HEAD, ...cekSatirlari()];
    try {
      if (mode === "email") { const b64 = await xlsxToBase64(rows, "Çekler"); openExportMailXLSXBase64(b64, "cek-portfoyu.xlsx", "Çek Portföyü"); return; }
      await downloadXlsx(rows, "cek-portfoyu.xlsx", "Çekler"); flash("ok", "Çek portföyü Excel olarak indirildi.");
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "cek-portfoyu.csv", "Çek Portföyü"); return; }
      downloadCSV(rows, "cek-portfoyu.csv"); flash("ok", "Çek portföyü CSV olarak indirildi.");
    }
  };
  // Tüm kayıtları İÇE AKTARMA ŞABLONU formatında tek Excel'de dışa aktar (geri yüklenebilir)
  const exportAllTemplate = async (mode = "download") => {
    const curName = { TRY: "TL", USD: "USD", EUR: "EUR" };
    const fmtD = (iso) => { if (!iso) return ""; const p = String(iso).split("-"); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : ""; };
    const rows = [IMPORT_HEADERS];
    customers.forEach(c => {
      // Bu müşterinin servisleri (tarihe göre), ilk 3'ü şablona sığar
      const svc = services.filter(s => s.customerId === c.id)
        .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
        .slice(0, 3);
      const svcCells = [];
      for (let i = 0; i < 3; i++) {
        svcCells.push(svc[i] ? fmtD(svc[i].date) : "");
        svcCells.push(svc[i] ? (svc[i].yapilanIsler || "") : "");
      }
      rows.push([
        kalipCount(c) || c.kalipSayisi || "",
        c.satisYapan || "",
        c.name || "",
        c.phone || "",
        c.adres || "",
        c.country || "",
        c.city || "",
        c.model || "",
        fmtKalipCapi(c.kalipCapi),
        curName[CURRENCIES.includes(c.currency) ? c.currency : "TRY"],
        normalizeSaleType(c.faturali),
        (c.kaliplar || []).map(k => k.ad).filter(Boolean).join("; "),
        fmtD(c.installDate),
        fmtD(c.warrantyEnd),
        parseMoney(c.fabrikaSatisBedeli) || "",
        faturaBedeliOf(c) || "",
        parseMoney(c.komisyon) || "",
        parseMoney(c.extraKalipFiyati) || "",
        parseMoney(c.kalanBorc) || "",
        c.serialNo || "",
        c.aciklama || "",
        ...svcCells,
        c.yetkili1Ad || "", c.yetkili1Tel || "", c.yetkili2Ad || "", c.yetkili2Tel || "",
        c.email || "",
        (c.odemePlani || []).map(r => `${fmtD(r.vadeTarihi) || "-"}:${parseMoney(r.tutar) || 0}`).join("; "),
        c.brutKg ?? "",
      ]);
    });
    try {
      const XLSX = await import("xlsx");
      const ws = XLSX.utils.aoa_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Tüm Kayıtlar");
      if (mode === "email") {
        const base64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" });
        openExportMailXLSXBase64(base64, "tum-kayitlar.xlsx", "Tüm Kayıtlar (Şablon Formatı)");
        return;
      }
      XLSX.writeFile(wb, "tum-kayitlar.xlsx");
      flash("ok", `${customers.length} müşteri kaydı şablon formatında indirildi (geri yüklenebilir).`);
    } catch {
      if (mode === "email") { openExportMailCSV(rows, "tum-kayitlar.csv", "Tüm Kayıtlar (Şablon Formatı)"); return; }
      downloadCSV(rows, "tum-kayitlar.csv");
      flash("ok", "Tüm kayıtlar (CSV) indirildi.");
    }
  };

  return (
    <>
      <KartBolum title="Dışa Aktar (Excel / CSV)" icon="download">
        <div style={{ fontSize: 13, color: "var(--n500, #64748b)", marginBottom: 12, lineHeight: 1.6 }}>
          Verilerinizi Excel'de açılabilen dosya olarak indirin. Türkçe karakterler korunur; dosyayı Excel'de çift tıklayarak açabilirsiniz.
        </div>
        <div style={{ fontSize: 12, color: "var(--amb800, #92400e)", background: "var(--ambBg, #fffbeb)", border: "1px solid var(--ambBr, #fde68a)", borderRadius: 8, padding: "8px 12px", marginBottom: 18, lineHeight: 1.5, display: "flex", alignItems: "flex-start", gap: 8 }}>
          <span style={{ flexShrink: 0, marginTop: 1, display: "flex" }}><Icon name="lock" size={13} /></span>
          <span>Dışa aktarılan dosyalar müşteri ve finansal bilgileri <b>düz metin</b> içerir. Yalnızca güvenli yerlerde saklayın ve gerekmedikçe paylaşmayın. (Dosyanın açılınca komut çalıştırmasına karşı hücreler zararsızlaştırılır.)</span>
        </div>

        {/* Tümünü indir — içe aktarma şablonu formatında (geri yüklenebilir) */}
        <div style={{ background: "linear-gradient(135deg, var(--brand, #e85d1a), #f59e0b)", borderRadius: 12, padding: "20px 22px", marginBottom: 18, color: "#fff" }}>
          <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 6 }}>Tüm Kayıtları İndir (Şablon Formatı)</div>
          <div style={{ fontSize: 12.5, marginBottom: 14, lineHeight: 1.5, opacity: .95 }}>
            Tüm müşteriler ve servis geçmişleri tek Excel dosyasında, <b>içe aktarma şablonuyla aynı sütun düzeninde</b>. Bu dosyayı düzenleyip tekrar İçe Aktar'dan yükleyebilirsiniz. ({customers.length} müşteri)
            <div data-testid="tum-kayitlar-kapsam" style={{ marginTop: 6 }}>Yalnız müşteri (makina) ve servis kayıtlarını içerir; gider, kasa, çek, stok ve belgeler bu dosyada yoktur, onların yolu yedeklemedir.</div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button onClick={() => exportAllTemplate("download")}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 18px", borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: "pointer", background: "var(--surface, #ffffff)", color: "var(--brand, #e85d1a)", border: "none" }}>
              <Icon name="download" size={14} /> Tümünü İndir
            </button>
            <button onClick={() => exportAllTemplate("email")}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 18px", borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: "pointer", background: "rgba(255,255,255,.15)", color: "#fff", border: "1px solid rgba(255,255,255,.5)" }}>
              <Icon name="mail" size={14} /> E-posta Gönder
            </button>
          </div>
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--n600, #475569)", marginBottom: 14, textTransform: "uppercase", letterSpacing: .5 }}>Ayrı Raporlar</div>
        {[
          { group: "Müşteri & Servis", items: [
            { title: "Müşteri Listesi", desc: `Tüm müşteriler, makina ve fatura bilgileriyle (${customers.length} kayıt).`, onClick: exportCustomers },
            { title: "Servis Kayıtları", desc: `Tüm servis talepleri (${services.length} kayıt).`, onClick: exportServices },
            { title: "Extra Kalıp Satışları", desc: `Sonradan verilen/satılan kalıplar (${partSales.length} kayıt).`, onClick: exportPartSales },
            { title: "Ödemeler / Kapora", desc: `Tüm kapora/ödeme geçmişi (${payments.length} kayıt).`, onClick: exportPayments },
            ...(Array.isArray(cekler) ? [{ title: "Çek Portföyü", desc: `Alınan ve verilen çekler; numara, banka, tutar, vade, durum (${cekSatirlari().length} kayıt).`, onClick: exportCekler }] : []),
          ] },
          { group: "Finans", items: [
            { title: "Finans Özeti", desc: "Toplam satış, komisyon, servis geliri, net toplam ve kalan alacak.", onClick: exportFinance },
          ] },
          { group: "Diğer", items: [
            { title: "Bayiler", desc: `Tüm bayi/firma kayıtları (${dealers.length} kayıt).`, onClick: exportDealers },
            { title: "Stok", desc: `Satışı beklenen stoktaki makinalar (${stock.length} kayıt).`, onClick: exportStock },
            { title: "Notlar", desc: `Serbest notlar (${notes.length} kayıt).`, onClick: exportNotes },
            { title: "Yedek Parça Tanımları", desc: `Tanımlı yedek parça kataloğu (${parts.length} kayıt).`, onClick: exportParts },
            { title: "Yedek Parça (Kargo) Satışları", desc: `Bayi/müşteriye kargo yedek parça satışları ve makina tahsisleri (${yedekParcaSatislar.filter(s => !s.deletedAt).length} kayıt).`, onClick: exportYedekParcaSatislar },
            { title: "Parça Stoğu", desc: `Güncel parça stok miktarları (${partStock.length} parça).`, onClick: exportPartStock },
            { title: "Stok Hareketleri", desc: `Parça stok giriş ve düzeltme geçmişi (${partStockLog.length} kayıt).`, onClick: exportPartStockLog },
            { title: "Teklifler", desc: `Oluşturulan teklif kayıtları (${teklifler.length} kayıt).`, onClick: exportTeklifler },
            { title: "Üretim Formları", desc: `Kalıp üretim formları (${uretimFormlari.length} kayıt).`, onClick: exportUretimFormlari },
            { title: "Yurt Dışı Faturalar", desc: `Düzenlenen yurt dışı faturalar (${faturalar.length} kayıt).`, onClick: exportFaturalar },
            { title: "Görüşmeler", desc: `Müşteri görüşme kayıtları (${gorusmeler.length} kayıt).`, onClick: exportGorusmeler },
            { title: "Firma Çalışanları", desc: `Servis panosunda teknisyen olarak seçilen çalışanlar (${calisanlar.filter(c => !c.deletedAt).length} kayıt).`, onClick: exportCalisanlar },
          ] },
        ].map(g => {
          const acik = acikGruplar.has(g.group);
          return (
          <div key={g.group} style={{ marginBottom: 14 }}>
            <div onClick={() => setAcikGruplar(prev => { const n = new Set(prev); if (n.has(g.group)) n.delete(g.group); else n.add(g.group); return n; })}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", userSelect: "none", background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 10, padding: "10px 14px", marginBottom: acik ? 10 : 0 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: "var(--n600, #475569)", textTransform: "uppercase", letterSpacing: .5 }}>{g.group} ({g.items.length})</span>
              <span style={{ fontSize: 12, color: "var(--n400, #94a3b8)" }}>{acik ? "▾" : "▸"}</span>
            </div>
            {acik && <div style={{ background: "var(--surface, #ffffff)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 12 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  {g.items.map((card, i) => (
                    <tr key={card.title} style={{ borderBottom: i < g.items.length - 1 ? "1px solid var(--n150, #f1f5f9)" : "none" }}>
                      <td style={{ padding: "13px 16px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                          <span style={{ fontWeight: 600, fontSize: 14, color: "var(--n900, #0f172a)" }}>{card.title}</span>
                          <span
                            onMouseEnter={() => setExportTooltip(card.title)}
                            onMouseLeave={() => setExportTooltip(null)}
                            style={{ cursor: "default", color: "var(--n400, #94a3b8)", fontSize: 11, fontWeight: 700, border: "1px solid var(--n300, #cbd5e1)", borderRadius: "50%", width: 15, height: 15, display: "inline-flex", alignItems: "center", justifyContent: "center", lineHeight: 1, flexShrink: 0, position: "relative" }}>
                            i
                            {exportTooltip === card.title && (
                              <div style={{ position: "absolute", top: "130%", left: 0, background: "var(--inkBg, #0f172a)", color: "#fff", fontSize: 11.5, fontWeight: 500, padding: "7px 11px", borderRadius: 7, width: 220, whiteSpace: "normal", lineHeight: 1.4, zIndex: 20, boxShadow: "0 4px 12px rgba(0,0,0,.25)" }}>
                                {card.desc}
                              </div>
                            )}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: "13px 16px", width: 1 }}>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <Btn small variant="ghost" onClick={() => card.onClick("download")} title="İndir"><Icon name="download" size={13} /></Btn>
                          <Btn small variant="ghost" onClick={() => card.onClick("email")} title="E-posta Gönder"><Icon name="mail" size={13} /></Btn>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>}
          </div>
          );
        })}
      </KartBolum>

      {/* Dışa aktarımı e-posta ile gönder — CSV/XLSX içerik otomatik ek olarak eklenir */}
      {exportMailDraft && (
        <MailComposeModal draft={exportMailDraft} setDraft={setExportMailDraft} sendState={exportMailSendState} onSend={sendExportMail}
          ekAlani={<div style={{ fontSize: 11.5, color: "var(--n400, #94a3b8)", marginBottom: 16 }}>📎 {exportMailDraft.attachmentFilename} otomatik ek olarak gönderilecek.</div>} />
      )}
    </>
  );
};
