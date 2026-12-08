// Spec 0068, 0078: Çöp Kutusu'na ilişkin ortak kurallar ve satır etiketleri. Saf, React'sız.
// Spec 0078 R3: 0068'in KALICI_SILME_NOTU ve KALICI_SILINEN_BOLUMLER sabitleri kaldırıldı; kasa ve gider bölümleri artık
// çöp kutusuna gidiyor ve kullanıcıya görünen kalıcı silme penceresi kalmadı (0068 AC-39 serbest metin yasağı yerinde).
import { trLower, fmtTR, fmtCur } from "./utils";
import { davranisOf, DAVRANIS } from "./gider";
import { DUZELTME_TUR, DUZELTME_TUR_ADI, hareketParaBirimi } from "./kasa";
import { dovizOdemeMi, bozdurmaMi } from "./doviz";
import { ORTAK_CARI_TUR, TEMETTU_STOPAJ_TUR } from "./ortakCari";
import { gelirTurAdi, GELIR_METIN } from "./digerGelir";
import { IADE_ODEME_TUR, IADE_ODEME_TUR_ADI } from "./iade";

// R20: geri alınacak kayıtla aynı adda (Türkçe harf duyarsız) canlı bir kayıt varsa geri alma yapılmaz; neden döner.
export const geriAlmaAdCakismasi = (kayit, liste = [], tur = "kayıt") => {
  const ad = trLower(String(kayit?.ad || "").trim());
  if (!ad) return null;
  const var_ = (liste || []).find(x => x && !x.deletedAt && String(x.id) !== String(kayit.id) && trLower(String(x.ad || "").trim()) === ad);
  return var_ ? `Geri alınamadı: “${var_.ad}” adında bir ${tur} zaten var. Önce onu yeniden adlandırın.` : null;
};

// ── Spec 0078 R24: satır etiketleri sabit eşlemeden. Kalem adı, tedarikçi adı, çalışan adı ve çekte keşideci YAZILMAZ
// (0058 R21 işlem geçmişi kuralı ve 0001 K21 gizliliği). ──
export const HAREKET_COP_TUR = { odeme: "Ödeme", virman: "Virman", avans: "Avans", mahsup: "Avanstan mahsup", [DUZELTME_TUR]: DUZELTME_TUR_ADI,
  [ORTAK_CARI_TUR]: "Ortak cari hareketi", [TEMETTU_STOPAJ_TUR]: "Temettü stopajı", // spec 0168
  [IADE_ODEME_TUR]: IADE_ODEME_TUR_ADI }; // spec 0171 R23/2
// Spec 0151 R8/2 (AC-49): tutar isteğe bağlı para biriminde (döviz hesabın düzeltmesi); parametresiz çağrı bugünkü çıktı (TL).
// Spec 0152 R15/2 (Karar 14, AC-48): döviz ödemede hesaptan çıkan döviz tutar, bozdurmada çıkan bacak; ikisi de kayıttaki para
// birimiyle (hesap kalıcı silinmiş olsa da). Öteki hareketlerde çıktı birebir eski.
// Spec 0155 R20, R20/2 (AC-36): bu madde 0078 R24'ü ve 0058 R21'i tedarikçi AVANSI için açıkça ters çevirir; tedarikçi adı
// gizlilik kuralı değildir, avans satırı onu yazar (`tedarikciAdi`). Çalışan adı yasağı yerinde; ödeme satırı adsız kalır.
// R22/2 (AC-47): döviz yüklemi türden bağımsız, döviz avans kendi para biriminde.
// Spec 0168 C7: ortak cari hareketi ve temettü stopajı çöp satırında ortağın adını yazar (0155'in tedarikçi istisnası emsali;
// yazdırma ve dışa aktarma çıktısına girmez).
export const hareketCopEtiketi = (h, paraBirimi = "TRY", { tedarikciAdi = null, ortakAdi = null } = {}) => {
  const doviz = dovizOdemeMi(h);
  const tutar = doviz ? h.dovizTutar : h?.tutar;
  const pb = doviz || bozdurmaMi(h) ? hareketParaBirimi(h, { paraBirimi }) : paraBirimi || "TRY";
  const ad = h?.tur === "avans" && h.tedarikciId != null && tedarikciAdi ? [tedarikciAdi]
    : (h?.tur === ORTAK_CARI_TUR || h?.tur === TEMETTU_STOPAJ_TUR) && ortakAdi ? [ortakAdi] : [];
  return [...ad, h?.tarih ? fmtTR(h.tarih) : "Tarihsiz", fmtCur(Number(tutar) || 0, pb)].join(" · ");
};
export const cekCopEtiketi = (c) => `${c?.banka || "—"} · ${c?.no || "—"}`;
// Tanımın adı personel tanımında çalışanın adıdır; o yüzden personel tanımında yalnız tür adı yazılır.
export const tanimCopEtiketi = (t, turMap) => {
  const tur = turMap?.get(String(t?.turId))?.ad || "Gider";
  return davranisOf(t, turMap) === DAVRANIS.PERSONEL || t?.calisanId != null ? tur : `${tur} · ${t?.ad || "—"}`;
};
const HESAP_TUR_COP = { kasa: "Kasa", banka: "Banka", kart: "Kredi kartı" };
export const hesapCopEtiketi = (h) => `${h?.ad || "—"} · ${HESAP_TUR_COP[h?.tur] || h?.tur || "Hesap"}`;


// Spec 0167 C7 (triyaj bulgu 7): vergi döneminin çöp kutusu satırı; tür adı sabiti burada (bileşen dosyası sabit dışa vermez),
// aralık ay biçiminde ("01.2026 – 12.2026"). Ad çağırandan (karVergi.donemAdi; bu modül karVergi'yi içe almaz).
export const VERGI_DONEMI_COP_TURU = "Vergi Dönemi";
const ayMetni = (a) => (/^\d{4}-\d{2}$/.test(a || "") ? `${a.slice(5)}.${a.slice(0, 4)}` : (a || "—"));
export const vergiDonemiCopEtiketi = (d, ad) => `${ad} · ${ayMetni(d?.baslangicAy)} – ${ayMetni(d?.bitisAy)}`;

// Spec 0170 R6, R16: satışa bağlı olmayan gelir kaydının çöp kutusu satırı; tür adı ve tarih, açıklama yazılmaz (çalışan adı
// taşıyabilir). Türü silinmiş kayıtta "türü silinmiş".
export const DIGER_GELIR_COP_TURU = "Diğer Gelir";
// Triyaj bulgu 7: tarih uygulamanın tek biçimleyicisiyle (`fmtTR`), metin ve ad çözümü gelir motorundan (tek tanım).
export const digerGelirCopEtiketi = (k, turler = []) => `${gelirTurAdi(k?.turId, turler) || GELIR_METIN.turuSilinmis} · ${fmtTR(k?.tarih)}`;

// Spec 0171 R8 (AC-6): satıştan iadenin çöp kutusu satırı; firma, model ve iade tarihi (neden ve açıklama yazılmaz).
export const IADE_COP_TURU = "Satıştan İade";
export const iadeCopEtiketi = (i, customers = []) => {
  const c = (customers || []).find(x => String(x.id) === String(i?.satisId));
  return `${c ? (c.name || c.firma || "—") : "—"}${c?.model ? ` · ${c.model}` : ""} · ${fmtTR(i?.tarih)}`;
};
