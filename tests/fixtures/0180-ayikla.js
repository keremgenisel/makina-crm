// Spec 0180 (Karar 19): düzenleme formu artık kayıtlı dilimlerin sonuna boş satır eklemiyor; önceki spec'lerin metin altınları
// o satırın iki etiketini taşır. Altın yenilenmez, altından son boş satırın etiketleri çıkarılır (kayıtlı dilim sayısı + 1).
export const ayikla0180Metin = (altinMetin, kayitliDilimSayisi) => {
  const n = kayitliDilimSayisi + 1;
  return String(altinMetin ?? "").replace(`${n}. dilim üst sınırı (TL)${n}. dilim oranı (%)`, "");
};
