// Spec 0170 R9/2 (Karar 34): Kâr ve Vergi tablosunda SGK teşviki satırı elle girişten otomatiğe döndü ve "Diğer gelirler" satırı
// eklendi. Gelir kaydı olmayan veride iki satır da sıfırdır; rakamlar (toplamlar, kâr, matrah, vergi) spec öncesiyle birebir.
// Önceki spec'lerin kıyasları bu iki satırın biçim farkını ayıklar; başka hiçbir alan ayıklanmaz.
import { ayikla0171 } from "./0171-ayikla";
const satirMi = (x) => x && typeof x === "object" && !Array.isArray(x) && typeof x.id === "string" && x.taraf === "gelir";
const yuru = (n) => {
  if (Array.isArray(n)) {
    const r = n.filter(x => !(satirMi(x) && x.id === "digerGelir" && x.tutarK === 0));
    return r.map(x => (satirMi(x) && x.id === "sgkTesvik" && x.kaynak === "oto" && x.oneriK === 0 && !x.duzeltildi
      ? { ...x, kaynak: "elle", oneriK: null } : yuru(x)));
  }
  if (n && typeof n === "object") return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, yuru(v)]));
  return n;
};
// Spec 0171 ile: "Satıştan iade" satırının otomatiğe dönüşü de ayıklanır (zincir).
export const ayikla0170 = (o) => yuru(ayikla0171(o));
// Kâr ve Vergi çıktısında sıfır tutarlı "Diğer gelirler" satırı.
export const ayikla0170Html = (h) => String(h).replace(/<tr><td style="[^"]*">Diğer gelirler<\/td><td style="[^"]*">0,00 ₺<\/td><\/tr>/g, "");
