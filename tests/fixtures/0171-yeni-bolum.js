// Spec 0171 C6, C9, C15: satıştan iade bilinçli olarak bir yeni veri bölümü (`iadeler`), bir birleştirme anahtarı ve eylem
// eşlemesi açar. Önceki spec'lerin "yeni bölüm, birleştirme anahtarı, izin ya da ayar alanı yok" bekçileri 0170 zincirine bunu da
// ekleyip aynı iddiayı sürdürür: başka hiçbir değişiklik bu listelere girmemiştir.
import { yeniAlanlariAyikla as ayikla0170 } from "./0170-yeni-bolum";

const YENI = new Set(["iadeler"]);
export const yeniAlanlariAyikla = (o) => {
  const a = ayikla0170(o);
  const r = { ...a };
  if (Array.isArray(a.BLOB_SECTIONS)) r.BLOB_SECTIONS = a.BLOB_SECTIONS.filter(b => !YENI.has(b));
  if (Array.isArray(a.MERGE_KEYS)) r.MERGE_KEYS = a.MERGE_KEYS.filter(b => !YENI.has(b));
  if (a.EYLEM_IDLERI) r.EYLEM_IDLERI = Object.fromEntries(Object.entries(a.EYLEM_IDLERI).filter(([k]) => !YENI.has(k)));
  return r;
};
