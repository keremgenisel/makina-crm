// Spec 0187: eski altınlarla karşılaştırırken yeni anahtarları düşürür (motor `eksikKirilim`, kit satırının `nedenDetay`'ı, setin
// bölünmüş sayaçları `eksikYok` / `eksikMaliyet`). Sayısal alanlara dokunmaz; yeni anahtarı olmayan girdi aynen döner.
const YENI = new Set(["eksikKirilim", "nedenDetay", "eksikYok", "eksikMaliyet"]);
export const ayikla0187 = (x) => {
  if (Array.isArray(x)) return x.map(ayikla0187);
  if (!x || typeof x !== "object") return x;
  return Object.fromEntries(Object.entries(x).filter(([k]) => !YENI.has(k)).map(([k, v]) => [k, ayikla0187(v)]));
};
