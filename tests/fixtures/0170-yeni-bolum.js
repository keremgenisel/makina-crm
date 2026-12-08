// Spec 0170 C3, C7: satışa bağlı olmayan gelirler bilinçli olarak iki yeni veri bölümü (`digerGelirler`, `gelirTurleri`), iki
// birleştirme anahtarı ve eylem eşlemesi açar. Önceki spec'lerin "yeni bölüm, birleştirme anahtarı, izin ya da ayar alanı yok"
// bekçileri 0168 zincirine bunları da ekleyip aynı iddiayı sürdürür: başka hiçbir değişiklik bu listelere girmemiştir.
import { yeniAlanlariAyikla as ayikla0168 } from "./0168-yeni-bolum";

const YENI = new Set(["digerGelirler", "gelirTurleri"]);
export const yeniAlanlariAyikla = (o) => {
  const a = ayikla0168(o);
  const r = { ...a };
  if (Array.isArray(a.BLOB_SECTIONS)) r.BLOB_SECTIONS = a.BLOB_SECTIONS.filter(b => !YENI.has(b));
  if (Array.isArray(a.MERGE_KEYS)) r.MERGE_KEYS = a.MERGE_KEYS.filter(b => !YENI.has(b));
  if (a.EYLEM_IDLERI) r.EYLEM_IDLERI = Object.fromEntries(Object.entries(a.EYLEM_IDLERI).filter(([k]) => !YENI.has(k)));
  return r;
};
