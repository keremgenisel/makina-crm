// Spec 0177: vergi ayarları testlerinin ortak verisi. Altınlar `0177-once.json` (geçici oransız) ve `0177-gecici-once.json`
// (geçici oranlı) bu veriyle spec ÖNCESİ koddan üretildi; veriyi değiştirmek altınları geçersiz kılar.
import { DONEM_TURU } from "../../src/lib/karVergi";
import * as F from "./0175-veri";

export { VERI, SAHIS, LTD, KURUM_GIRDI } from "./0175-veri";
// Bilerek SIRASIZ dilimler; ilk dilim (en küçük üst sınırlı) %15.
const TABLO = { from: "2026-01-01", sahis: [{ ustSinir: 300000, oran: 20 }, { ustSinir: 100000, oran: 15 }, { ustSinir: null, oran: 27 }], kurum: { genel: 25, ihracat: 20, uretim: 24, asgari: 10 }, temettuStopaji: 10 };
export const AYAR = { tablolar: [TABLO] };
// Aynı tablo, geçici oran ilk dilimden FARKLI (AC-15, AC-25).
export const AYAR_GECICI = { tablolar: [{ ...TABLO, geciciOran: 18 }] };
// Tarihli seçim (AC-17): 2026'da %18, 2027'den itibaren %21.
export const AYAR_IKI = { tablolar: [{ ...TABLO, geciciOran: 18 }, { ...TABLO, from: "2027-01-01", geciciOran: 21 }] };
export const YILLIK = { id: 1, tur: DONEM_TURU.YILLIK, baslangicAy: "2026-01", bitisAy: "2026-12" };
export const YILLIK_KURUM = { ...YILLIK, id: 2, girdiler: F.KURUM_GIRDI };
export const GECICI = { id: 12, tur: DONEM_TURU.GECICI, baslangicAy: "2026-01", bitisAy: "2026-06" };
export const GECICI_KURUM = { ...GECICI, id: 22, girdiler: F.KURUM_GIRDI };
export const ctx = (d, ayar, o = {}) => F.ctx(d, { vergiAyarlari: ayar, donemler: [d], ...o });
// Doğrulayıcıya giden form örnekleri (sıralama, boş satır, temettü).
export const FORMLAR = [
  { from: "2026-01-01", sahis: [{ ustSinir: "300000", oran: "20" }, { ustSinir: "", oran: "" }, { ustSinir: "100000", oran: "15" }, { ustSinir: "", oran: "27" }], kurum: { genel: "25", ihracat: "", uretim: "24", asgari: "10" }, temettuStopaji: "10" },
  { from: "2027-01-01", sahis: [{ ustSinir: "", oran: "" }], kurum: { genel: "", ihracat: "", uretim: "", asgari: "" }, temettuStopaji: "" },
  { from: "2028-01-01", sahis: [{ ustSinir: "50000", oran: "0" }, { ustSinir: "", oran: "35,5" }], kurum: { genel: "0", ihracat: "", uretim: "", asgari: "" }, temettuStopaji: "" },
];
