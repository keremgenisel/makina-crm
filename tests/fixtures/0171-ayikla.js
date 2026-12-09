import { ayikla0175 } from "./0175-ayikla";
// Spec 0171 R12 (AC-14): Kâr ve Vergi tablosunda "Satıştan iade" satırı elle girişten otomatiğe döndü. İade kaydı olmayan veride
// satır sıfırdır; rakamlar (toplamlar, kâr, matrah, vergi) ve çıktı HTML'i spec öncesiyle birebir. Önceki spec'lerin kıyasları
// yalnız bu satırın biçim farkını (kaynak, öneri) ayıklar; başka hiçbir alan ayıklanmaz.
const yuru = (n) => {
  if (Array.isArray(n)) return n.map(x => (x && typeof x === "object" && x.id === "satistanIade" && x.taraf === "gider" && x.kaynak === "oto" && x.oneriK === 0 && !x.duzeltildi
    ? { ...x, kaynak: "elle", oneriK: null } : yuru(x)));
  if (n && typeof n === "object") return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, yuru(v)]));
  return n;
};
// spec 0175 ile: `mahsup.oneriVar` eski adına (`otomatik`) çevrilir.
export const ayikla0171 = (o) => ayikla0175(yuru(JSON.parse(JSON.stringify(o))));
