// Spec 0164 R1/2, C13: satış tipi seçicisinin paylaşılan dört fonksiyonu ve iki işaretin alan adları. Yaprak modüldür: yalnız
// constants ve utils'i içe alır; ihracKayitli.js (spec 0114) ile kdvIstisnasi.js (spec 0164) ikisi de buradan beslenir ve
// birbirini içe almaz (spec 0133'ün dairesel içe aktarma tuzağı: döngüde modül düzeyinde okunan ad undefined gelir).
// Satış tipi listesi dört değerde kalır (C1); ekrandaki beşinci ve altıncı seçenek "Faturalı Yurtiçi" + ayrı işarettir.
import { SALE_TYPES, SALE_TYPE_STYLE } from "./constants";
import { isFaturali, isYurtIci, normalizeSaleType } from "./utils";

const FY = "Faturalı Yurtiçi";
export const IHRAC_SECENEK = "İhraç Kayıtlı";
export const ISTISNA_SECENEK = "KDV İstisnalı";
export const IHRAC_ALANI = "ihracKayitli";
export const ISTISNA_ALANI = "kdvIstisnali";
export const BELGE_NO_ALANI = "tesvikBelgeNo";

// İki işaretin kapısı aynıdır: işaret ancak satış tipi faturalı yurtiçi iken anlamlıdır.
export const faturaliYurtIciMi = (saleType) => isFaturali(saleType) && isYurtIci(saleType);
const tipOf = (kayit) => kayit?.faturaTipi ?? kayit?.faturali;
const istisnaMi = (kayit) => kayit?.kdvIstisnali === true && faturaliYurtIciMi(tipOf(kayit));
const ihracMi = (kayit) => kayit?.ihracKayitli === true && faturaliYurtIciMi(tipOf(kayit));

// Spec 0114 R3/R4, spec 0164 R1: seçenekler. `ihracDahil` servis formunda false; `istisnaDahil` yalnız makina ve Extra Kalıp
// formunda true, varsayılanı kapalı (ileride eklenen bir form kazara açmasın).
export const satisTipiSecenekleri = (ihracDahil = true, istisnaDahil = false) => [
  ...SALE_TYPES, ...(ihracDahil ? [IHRAC_SECENEK] : []), ...(istisnaDahil ? [ISTISNA_SECENEK] : []),
];

// Kayıttan ya da form durumundan seçim. Spec 0164 R6/3: iki işaret bir arada bulunursa istisna kazanır (kapıyla aynı sıra).
export const satisTipiSecimi = (kayit) => (istisnaMi(kayit) ? ISTISNA_SECENEK : ihracMi(kayit) ? IHRAC_SECENEK : normalizeSaleType(tipOf(kayit)));

// Seçimden form anahtarları. İşaret seçenekleri birbirini ve tevkifatı temizler (spec 0164 R6, AC-21). Belge numarası form
// anahtarı burada temizlenmez (R7/2): yanlış tip seçip geri dönen kullanıcı numarayı yeniden yazmaz; kayda yalnız tek yazıcı karar verir.
const TEVKIFAT_TEMIZ = { tevkifatli: false, tevkifatPay: null, tevkifatPayda: null };
export const satisTipiUygula = (secim, alan = "faturaTipi") => {
  if (secim === ISTISNA_SECENEK) return { [alan]: FY, [ISTISNA_ALANI]: true, [IHRAC_ALANI]: false, ...TEVKIFAT_TEMIZ };
  if (secim === IHRAC_SECENEK) return { [alan]: FY, [IHRAC_ALANI]: true, [ISTISNA_ALANI]: false, ...TEVKIFAT_TEMIZ };
  return { [alan]: secim, [IHRAC_ALANI]: false, [ISTISNA_ALANI]: false };
};

// Satış tipi pilinin rengi (müşteri listesinin Fatura sütunu, Makina Geçmişi'nin satış olayı). İhraç kayıtlı teal (0114),
// KDV istisnalı mor (spec 0164 R9/2; token'lar theme.js'te tanımlı, yeni token yok), dört tip SALE_TYPE_STYLE, bilinmeyen gri.
const IHRAC_PIL_STILI = { bg: "var(--tealBg, #f0fdfa)", fg: "var(--teal2, #0f766e)" };
export const ISTISNA_PIL_STILI = { bg: "var(--purBg, #f5f3ff)", fg: "var(--pur700, #6d28d9)" };
const BILINMEYEN_PIL_STILI = { bg: "var(--n150, #f1f5f9)", fg: "var(--n600, #475569)" };
export const satisTipiPilStili = (secim) => (secim === ISTISNA_SECENEK ? ISTISNA_PIL_STILI
  : secim === IHRAC_SECENEK ? IHRAC_PIL_STILI : SALE_TYPE_STYLE[secim] || BILINMEYEN_PIL_STILI);

// Spec 0165 C4, R5: müşteri listesinin satış tipi süzgecinin seçenekleri. Form seçicisinin listesi DEĞİL (satisTipiSecenekleri'nin
// istisna kapısı varsayılan kapalı, "KDV İstisnalı"yı düşürür); okuma kümesinin (satisTipiSecimi'nin dönebildiği her değer) tamamı,
// pil sırasıyla. Yeni bir işaret eklenirse buraya da eklenir; tests/satis-tipi-suzgeci-0165.test.js kapsamayı zorlar (AC-28).
export const SATIS_TIPI_SUZGEC_DEGERLERI = [...SALE_TYPES, IHRAC_SECENEK, ISTISNA_SECENEK];
// Karar 1: ilk seçenek "Tüm tipler" (birinci çubuğun "Hepsi"siyle aynı erişilebilir adı taşımasın).
export const SATIS_TIPI_SUZGEC_HEPSI = "tum-tipler";
export const SATIS_TIPI_SUZGEC_HEPSI_ETIKETI = "Tüm tipler";
// Karar 4: rozet sayıları tek geçişte; kayıt başına bir kez okunur.
export const satisTipiSayilari = (kayitlar = []) => {
  const m = new Map(SATIS_TIPI_SUZGEC_DEGERLERI.map(t => [t, 0]));
  for (const k of kayitlar) { const t = satisTipiSecimi(k); m.set(t, (m.get(t) || 0) + 1); }
  return m;
};
