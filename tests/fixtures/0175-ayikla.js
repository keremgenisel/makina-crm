// Spec 0175 R12/2 (Karar 33): Kâr ve Vergi hesabının `mahsup.otomatik` alanı `oneriVar` adını aldı. Yıllık dönemde değeri aynı
// (`true`); önceki spec'lerin kıyasları yalnız bu ad farkını eski ada çevirir, başka hiçbir alan ayıklanmaz.
export const ayikla0175 = (o) => {
  const x = JSON.parse(JSON.stringify(o));
  if (x?.mahsup && "oneriVar" in x.mahsup) { x.mahsup.otomatik = x.mahsup.oneriVar; delete x.mahsup.oneriVar; }
  return x;
};
