// Spec 0178: vergi ödemesi testlerinin ortak verisi (0167 + 0175 düzeneği). Altınlar `0178-once.json` (vergi ödemesi olmayan
// veri) ve `0178-odemeli-once.json` (vergi ödemeli veri) bu veriyle spec ÖNCESİ koddan üretildi; veriyi değiştirmek altınları
// geçersiz kılar.
import { giderKalemDogrula } from "../../src/lib/gider";
import { DONEM_TURU } from "../../src/lib/karVergi";
import * as V from "./0167-veri";
import * as F from "./0175-veri";

export { V, F };
export const TURLER = F.T; // 5: "Vergi ve Ceza" (eşlemesi KKEG), 2: kira, 3: personel
export const turMap = V.turMap;
// Kapanmış 1. geçici dönem: iki taksit (10.000 + 2.340 ₺). Yıllık dönem açık.
export const G1 = { id: 11, tur: DONEM_TURU.GECICI, baslangicAy: "2026-01", bitisAy: "2026-03",
  kapanis: { kapanisGunu: "2026-05-01", odenecekK: 1234000, mahsupK: 0, taksitler: [{ id: "t1", sira: 1, vade: "2026-05-17", tutarK: 1000000 }, { id: "t2", sira: 2, vade: "2026-06-17", tutarK: 234000 }] } };
export const YILLIK = F.YILLIK;
export const DONEMLER = [YILLIK, G1];
// Vergi ödemesi: t1'e 4.000 ₺ (kısmi), Ziraat'ten.
export const K_VO = giderKalemDogrula({ id: 9001, tarih: "2026-05-10", turId: 5, tutar: 4000, kdvOrani: 0, kdvYonu: "haric", aciklama: "2026 Geçici (01–03) · 1/2. taksit", vergiDonemId: 11, vergiTaksitId: "t1" },
  { turMap: V.turMap, tedarikciler: V.tedarikciler }).kayit;
export const H_VO = { id: 9101, tur: "odeme", tarih: "2026-05-10", tutar: 4000, giderId: 9001, hesapId: 51, yontem: "Havale" };
export const odemesiz = () => ({ giderler: V.GIDERLER, hareketler: V.HAREKETLER });
export const odemeli = () => ({ giderler: [...V.GIDERLER, K_VO], hareketler: [...V.HAREKETLER, H_VO] });
