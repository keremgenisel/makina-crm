// Spec 0183: doğrulayıcının dönüşüne `silinenAlanlar` eklendi (R1). Eski kıyas altınları yenilenmedi;
// doğrulayıcının dönüşünü bütün olarak karşılaştıran testler yeni alanı bu yardımcıyla düşer.
export const ayikla0183 = (deger) => {
  if (Array.isArray(deger)) return deger.map(ayikla0183);
  if (!deger || typeof deger !== "object") return deger;
  if (!("silinenAlanlar" in deger)) return deger;
  const { silinenAlanlar, ...kalan } = deger; // eslint-disable-line no-unused-vars
  return kalan;
};
