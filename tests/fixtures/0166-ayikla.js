// Spec 0166 R16 ile: gider ve kasa raporunun firma projeksiyonu artık çözülmüş `unvan` taşır, ham `evrakFirmaAdi` taşımaz
// (kimlik raporun ayında çözülür). Eski kıyaslar bu iki anahtarı iki taraftan da düşer; basılan HTML ayrıca birebir karşılaştırılır.
export const raporFirmaAyikla = (o) => {
  const f = o?.rapor?.firma;
  if (f && typeof f === "object") { delete f.unvan; delete f.evrakFirmaAdi; }
  return o;
};
