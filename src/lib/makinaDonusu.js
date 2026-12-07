// Spec 0171 C3: satılmış makinanın stoğa dönüşünün TEK planlayıcısı. Müşteri silme kaskadı (Customers.confirmDel) ve satıştan
// iade aynı fonksiyonu çağırır; ikinci bir dönüş yolu yazılmaz (AC-32 taraması). Saf: setter çağırmaz, kimlik ve gün parametreden.
//
// İki yolun farkı yalnız seçeneklerdedir:
//  - silme (iadeId yok): bugünkü davranış birebir; aynı model ve seriden canlı satır varsa (serisiz satışta o modelden serisiz
//    satır varsa) satır yazılmaz (`alreadyInStock` kapısı), seri numarası yoksa ve seri beklenmiyorsa satır yazılmaz.
//  - iade (iadeId var): satır HER ZAMAN yazılır (R16/3; çakışma yalnız uyarıdır), satır `iadeId` taşır (R16/2) ve notu
//    `IADE_STOK_NOTU`'dur (yalnız ekran metni; dönüşün tanınması `iadeId`'ye bakar, nota değil).
// Her iki yolda satır üretim tarihini, parti bağını, kalıp çapını ve kit parçalarını taşır; makina üretimi kütük satırları yeni
// stok kimliğine bağlanır (R17). Satır `uretimDurumu` taşımaz: satışa hazır döner (spec 0100'ün boş alan kuralı).
import { GERI_DONEN_STOK_NOTU } from "./musteriKaskad";
import { netDusumleri, IADE_TIPI } from "./stokHareketi";
import { donenStokUretimTarihi } from "./makinaMaliyeti";
import { kalipCapiYaz } from "./utils";

export const IADE_STOK_NOTU = "Satıştan iade edildi";

// Makinanın kit kaynağı: satışın stok bağı (`sourceStockId`), yoksa modeli aynı ve stok satırı artık olmayan makina üretimi
// kütüğü (bugünkü zincirin yedek yolu). Spec 0065 R14, R16: NET düşüm (karşı hareketi yazılmış tüketim kitte sayılmaz).
const kitKaynagi = (c, stock, partStockLog) => {
  const netKit = (refId) => [...netDusumleri(partStockLog, refId, "makina_uretimi")].map(([partId, adet]) => ({ partId, adet }));
  if (c.sourceStockId) { const id = String(c.sourceStockId); return { kitLog: netKit(id), refId: id }; }
  if (!c.model) return { kitLog: [], refId: null };
  const liveIds = new Set((stock || []).map(s => String(s.id)));
  const orphan = partStockLog.filter(l => l.tip === "makina_uretimi" && l.notlar === c.model && !liveIds.has(String(l.referansId)));
  if (!orphan.length) return { kitLog: [], refId: null };
  const gruplar = new Set(orphan.map(l => String(l.referansId)));
  const enIyi = [...gruplar].filter(k => netKit(k).length > 0).sort((a, b) => Number(b) - Number(a))[0];
  return enIyi != null ? { kitLog: netKit(enIyi), refId: enIyi } : { kitLog: [], refId: null };
};

// Kütükte `refId`'ye bağlı makina üretimi satırlarını (karşı hareketleriyle) `yeniRef`'e bağlayan güncelleyici.
export const kitKutuguBagla = (refId, yeniRef) => (log) => (log || []).map(l =>
  (l.tip === "makina_uretimi" || l.tip === IADE_TIPI.makina_uretimi) && String(l.referansId) === String(refId) ? { ...l, referansId: yeniRef } : l);

// Aynı makinanın stokta canlı satırı var mı (silme yolunun kapısı; iadede uyarı).
export const stoktaAyniMakinaVarMi = (c, stock = []) => (c?.serialNo
  ? (stock || []).some(s => s && !s.deletedAt && s.model === c.model && s.serialNo === c.serialNo)
  : (stock || []).some(s => s && !s.deletedAt && s.model === c?.model && !s.serialNo));

/**
 * @param c satılmış müşteri kaydı
 * @param o.stock stok satırları; o.partStockLog kütük; o.kitTasi false ise kit taşınmaz ve kütük bağlanmaz (bugünkü setter'sız davranış)
 * @param o.yeniId yeni stok satırının kimliği; o.bugun stoğa giriş günü; o.iadeId iade yolu
 * @returns null (satır yazılmaz) ya da { satir, logBagla, kitParcaIdleri, cakisma }
 */
export const makinaDonusPlani = (c, { stock = [], partStockLog = [], kitTasi = true, yeniId, bugun, iadeId = null } = {}) => {
  if (!c || !c.model) return null;
  const iade = iadeId != null;
  if (!iade && !(c.serialNo || c.seriNoBekliyor)) return null;
  // Silme yolu bugün yalnız aynı model ve seri ararken çöpteki satırı da sayıyordu; davranış korunur (stok dizisi bileşene
  // canlı gelir). İade yolu kapıyı uygulamaz (R16/3).
  const cakisma = c.serialNo
    ? (stock || []).some(s => s.model === c.model && s.serialNo === c.serialNo)
    : (stock || []).some(s => s.model === c.model && !s.serialNo);
  if (!iade && cakisma) return null;
  const { kitLog, refId } = kitTasi ? kitKaynagi(c, stock, partStockLog || []) : { kitLog: [], refId: null };
  const satir = kalipCapiYaz({ id: yeniId, model: c.model, serialNo: c.serialNo || "", addedDate: bugun,
    uretimTarihi: donenStokUretimTarihi(c, partStockLog || []), ...(c.partiId != null ? { partiId: c.partiId } : {}),
    note: iade ? IADE_STOK_NOTU : GERI_DONEN_STOK_NOTU, ...(iade ? { iadeId } : {}),
    parcalar: kitLog.map(l => ({ partId: String(l.partId), miktar: l.adet })) }, c.kalipCapi);
  return { satir, logBagla: kitLog.length ? kitKutuguBagla(refId, yeniId) : null, kitParcaIdleri: new Set(kitLog.map(l => String(l.partId))), cakisma };
};

// R19, Karar 38: iade silinince dönen satır yeniden düşülür; kit kütüğü satışın stok bağına döner. Satır stokta (canlı) değilse
// (yeniden satıldı ya da silindi) iade silinemez: null döner, çağıran nedeni yazar.
export const iadeDonusuGeriAlPlani = (iade, c, stock = []) => {
  const satir = (stock || []).find(s => s && !s.deletedAt && s.iadeId != null && String(s.iadeId) === String(iade?.id));
  if (!satir) return null;
  return { satirId: satir.id, logBagla: c?.sourceStockId != null ? kitKutuguBagla(satir.id, c.sourceStockId) : null };
};
