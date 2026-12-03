// Spec 0164: yatırım teşvik belgeli satışta KDV istisnası (KDV Kanunu 13/d). Teşvik belgesi sahibi mükellefe belge kapsamındaki
// makina ve teçhizat teslimi KDV'den müstesnadır; fatura KDV'siz kesilir ve bu tam istisnadır (32. madde): yüklenilen KDV
// indirilmeye devam eder, indirim yetmezse iade hakkı doğar. Satış tipi "Faturalı Yurtiçi" kalır, işaret ayrı alandır (C1:
// SALE_TYPES dört değerde). Kapı, tek yazıcı, alan alan formların taşıyıcısı, doğrulama ve bütün metinler burada (C3, C8);
// hesabın kendisi utils.js `satisKdvBolumu`'ndadır (C2, tek kapı). React almaz, gider motoruna bağlanmaz (C12).
// Üç kavram ayrıdır (C4): tevkifatta KDV'nin bir kısmını alıcı beyan eder, ihraç kayıtlıda KDV tecil edilir, burada KDV hiç
// hesaplanmaz. Bu modül ihracKayitli.js'i içe ALMAZ ve o da bunu almaz (C13); paylaşılanlar lib/satisTipi.js'te.
// Uygulama istisnanın şartlarını denetlemez (C11): belgenin varlığı, eki liste ve miktar kullanıcının ve muhasebenin işidir.
import { satisUcretsizMi } from "./utils";
import { faturaliYurtIciMi, ISTISNA_SECENEK } from "./satisTipi";
import { TEVKIFAT_ALANLARI } from "./satisTevkifat";

export { ISTISNA_SECENEK };
export const ISTISNA_ALANLARI = ["kdvIstisnali", "tesvikBelgeNo"];

// R2: işaret ancak faturalı yurtiçi satışta anlamlıdır (utils.js `kdvIstisnaliEtkinMi` ile aynı ifade, test sabitler).
export const kdvIstisnasiSecilebilirMi = (saleType) => faturaliYurtIciMi(saleType);
const tipOf = (kayit) => kayit?.faturaTipi ?? kayit?.faturali;
const etkinMi = (kayit, saleType = tipOf(kayit)) => kayit?.kdvIstisnali === true && kdvIstisnasiSecilebilirMi(saleType);

// R5/2: belge numarası kırpılır, en çok 50 karakter, biçim denetimi yok, yinelenme serbest.
export const BELGE_NO_MAX = 50;
export const belgeNoKirp = (v) => (v == null ? "" : String(v).trim());

// C3, C5: alanların TEK yazıcısı. İki alan her çağrıda silinir; yalnız kapı açık, form işaretli ve satış ücretsiz değilken
// (R8) `kdvIstisnali: true` ve dolu belge numarası yazılır. İşaret açıkken tevkifat ve ihraç işareti de silinir (R6). Makina ve
// Extra Kalıp yazıcılarında tevkifat ve ihraç yazıcılarından SONRA çağrılır.
export const kdvIstisnasiUygula = (rec, form, saleType) => {
  const r = { ...rec };
  for (const a of ISTISNA_ALANLARI) delete r[a];
  if (!form?.kdvIstisnali || form?.ucretsizMi || !kdvIstisnasiSecilebilirMi(saleType)) return r;
  for (const a of TEVKIFAT_ALANLARI) delete r[a];
  delete r.ihracKayitli;
  const no = belgeNoKirp(form.tesvikBelgeNo);
  return { ...r, kdvIstisnali: true, ...(no ? { tesvikBelgeNo: no } : {}) };
};

// R24: alan alan kurulan düzenleme formu (müşteri detayının Extra Kalıp formu) işareti ve belge numarasını kayıttan taşır;
// taşınmazsa tek yazıcı ikisini de siler (spec 0114 AC-7'nin dersi).
export const kdvIstisnasiFormu = (kayit) => (etkinMi(kayit)
  ? { kdvIstisnali: true, ...(belgeNoKirp(kayit.tesvikBelgeNo) ? { tesvikBelgeNo: belgeNoKirp(kayit.tesvikBelgeNo) } : {}) } : {});

// R6/2, Karar 32: tek doğrulayıcı; dört yazıcıda zincirin başında (`kdvIstisnasiDogrula || satisTevkifatDogrula ||
// ihracKayitliDogrula`). Dönüş: hata metni | null.
export const ISTISNA_TEVKIFAT_HATASI = "KDV istisnalı satışta tevkifat uygulanmaz; kayıtta ikisi birlikte bulunamaz.";
export const ISTISNA_IHRAC_HATASI = "KDV istisnası ile ihraç kayıtlı teslim aynı kayıtta birlikte bulunamaz.";
export const BELGE_NO_UZUN_HATASI = `Teşvik belgesi numarası en çok ${BELGE_NO_MAX} karakter olabilir.`;
export const belgeNoHatasi = (v) => (belgeNoKirp(v).length > BELGE_NO_MAX ? BELGE_NO_UZUN_HATASI : null);
export const kdvIstisnasiDogrula = (form, saleType) => {
  if (form?.kdvIstisnali !== true || !kdvIstisnasiSecilebilirMi(saleType)) return null;
  if (form.tevkifatli) return ISTISNA_TEVKIFAT_HATASI;
  if (form.ihracKayitli === true) return ISTISNA_IHRAC_HATASI;
  return belgeNoHatasi(form.tesvikBelgeNo);
};

// ── Ekran metinleri (R4, R5, R9–R11, R19; Karar 34) ──────────────────────────────────────────────────────────────────
export const DAYANAK_IBARESI = "Dayanak: yatırım teşvik belgesi, KDV Kanunu 13/d. Fatura KDV'siz kesilir; yüklenilen KDV indirilmeye devam eder.";
export const BELGE_NO_ETIKETI = "Teşvik belgesi numarası";
export const BELGE_NO_BOS_UYARISI = "Teşvik belgesi numarası girilmedi. Kayıt engellenmez; bir incelemede hangi belgeye dayanıldığı bu alandan okunur.";
export const KALIP_LISTE_NOTU = "Kalıbın teşvik belgesinin eki makine ve teçhizat listesinde yer alması gerekir; uygulama bunu denetlemez.";
export const ISTISNA_TEVKIFAT_NEDENI = "KDV istisnalı satışta tevkifat uygulanmaz.";
export const ISTISNA_OZET_ETIKETLERI = { matrah: "Matrah", kdv: "KDV (istisna, 13/d)", faturaToplami: "Tahsil edilecek fatura toplamı" };
export const kdvIstisnaRozeti = (belgeNo) => (belgeNoKirp(belgeNo) ? `KDV İSTİSNALI · Belge ${belgeNoKirp(belgeNo)}` : "KDV İSTİSNALI");
export const ISTISNA_KDV_HUCRE_METNI = "KDV istisnası (13/d)";
export const ISTISNA_BORC_METNI = "KDV istisnalı fatura: KDV borca girmez.";
// R8, AC-29: ücretsiz Extra Kalıp rozet taşımaz.
export const kdvIstisnaRozetGosterilirMi = (kayit, saleType) => etkinMi(kayit, saleType) && !satisUcretsizMi(kayit);

// ── KDV Karşılaştırması kartı (R15, R16; Finans ve Giderler) ─────────────────────────────────────────────────────────
export const ISTISNA_KART_ETIKETI = "KDV istisnalı teslimlerin matrahı";
export const ISTISNA_KART_NOTU = "Bilgi: farka eklenmez. Bu matrah için KDV hesaplanmaz, yüklenilen KDV indirilmeye devam eder.";
export const ISTISNA_IADE_NOTU = "Devreden KDV, KDV istisnalı teslimlerden kaynaklanabilir: tam istisnada indirilemeyen KDV için iade hakkı doğar.";

// ── Aylık Faaliyet Raporu (R12–R14, R23) ─────────────────────────────────────────────────────────────────────────────
export const ISTISNA_RAPOR_BASLIK = "KDV İSTİSNALI TESLİMLER";
export const istisnaRaporAdet = (adet) => `${adet} teslim`;
export const ISTISNA_RAPOR_MATRAH = "İstisna matrahı (KDV hariç)";
export const ISTISNA_RAPOR_DIPNOTU = "Tam istisna (KDV Kanunu 13/d ve 32. madde): bu teslimler için yüklenilen KDV indirilmeye devam eder, indirim yetmezse iade hakkı doğar. Rapor iade tutarı hesaplamaz.";
export const istisnaNumarasizMetni = (n) => `${n} teslimde teşvik belgesi numarası girilmemiş.`;
export const ISTISNA_DETAY_BASLIK = "KDV İSTİSNALI TESLİMLER (firma firma · eskiden yeniye)";
export const ISTISNA_DETAY_SUTUNLARI = ["Firma", "Tür", "Tarih", "Matrah", "Teşvik Belgesi No"];
export const ISTISNA_KDV_OZETI_DIPNOTU = "KDV istisnalı teslim var: bu teslimlerin matrahı yukarıdaki toplama KDV katmaz; tutarı için \"KDV İstisnalı Teslimler\" kutusuna bakın.";

// ── Dışa aktarma (R18) ───────────────────────────────────────────────────────────────────────────────────────────────
export const ISTISNA_EXPORT_HEAD = ["KDV İstisnası", "Teşvik Belgesi No"];
export const kdvIstisnasiExportHucreleri = (saleType, kayit) => (kdvIstisnaRozetGosterilirMi(kayit, saleType)
  ? ["Evet", belgeNoKirp(kayit.tesvikBelgeNo)] : ["", ""]);

