// Spec 0182: faturasız bayrağı olmayan kıyas verisi (C4, AC-25). 0156'nın bütün vergi biçimlerini taşıyan verisine KDV dâhil,
// oranı boş tanım, SGK ve döviz dâhil kalemleri ekler. Altın (`tests/fixtures/0182-once.json`) bu veriyle spec ÖNCESİ koddan
// üretildi; veriyi değiştirmek altını geçersiz kılar.
import { giderKalemDogrula, turHaritasi } from "../../src/lib/gider";
import * as V from "./0156-veri.js";

export const turler = [...V.turler, { id: 5, ad: "SGK", davranis: "sgk" }];
export const turMap = turHaritasi(turler);
let n = 18200;
export const uid = () => ++n;
export const sifirla = () => { n = 18200; };
const kayit = (form) => {
  const r = giderKalemDogrula({ turId: 1, tedarikciId: 11, ...form }, { turMap, tedarikciler: V.tedarikciler, uid });
  if (r.hatalar.length) throw new Error(JSON.stringify(r.hatalar));
  return r.kayit;
};
// Kayıt gövdesi kıyasının formları (giderKalemDogrula çıktısı).
export const FORMLAR = [
  { id: 31, tarih: "2026-09-03", tutar: "1.200", kdvOrani: "20", kdvYonu: "dahil", aciklama: "Dâhil girilmiş" },
  { id: 32, tarih: "2026-09-04", tutar: "500", kdvOrani: "0", aciklama: "Sıfır oranlı" },
  { id: 33, tarih: "2026-09-05", turId: 5, tedarikciId: null, tutar: "9000", kdvOrani: "20", aciklama: "SGK" },
  { id: 34, tarih: "2026-09-06", tutar: "120", paraBirimi: "EUR", kur: "45", kdvOrani: "20", kdvYonu: "dahil", aciklama: "Döviz dâhil" },
  { id: 35, tarih: "2026-09-07", turId: 4, tutar: "3000", kdvOrani: "20", kisitliGider: true, indirilebilirOran: "70", tevkifatli: true, tevkifatPay: 2, tevkifatPayda: 10 },
];
export const govdeler = () => FORMLAR.map(kayit);
export const TANIMLAR = [
  { id: 41, turId: 1, ad: "Hariç tanım", tutar: 1000, kdvOrani: 20, kdvYonu: "haric", tedarikciId: 11, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [] },
  { id: 42, turId: 1, ad: "Dâhil oransız", tutar: 1200, kdvOrani: null, kdvYonu: "dahil", tedarikciId: 11, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [] },
  { id: 43, turId: 1, ad: "Tevkifatlı", tutar: 5000, kdvOrani: 20, kdvYonu: "haric", tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [] },
  { id: 44, turId: 4, ad: "Kısıtlı", tutar: 2000, kdvOrani: 20, kdvYonu: "haric", kisitliGider: true, indirilebilirOran: 70, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [] },
  { id: 45, turId: 2, ad: "Kira", tutar: 20000, kdvOrani: 20, kdvYonu: "haric", girisYonu: "brut", baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [] },
  { id: 46, turId: 1, ad: "Tutarsız", tutar: 0, kdvOrani: 20, kdvYonu: "haric", baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [] },
];
export const kdvRates = [{ from: "2000-01-01", rate: 20 }];
export { V };
