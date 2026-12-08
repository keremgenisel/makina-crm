// Spec 0168 C9: ortaklar cari hesabı bilinçli olarak yeni bir veri bölümü (`ortaklar`, birleştirme anahtarı) açar. Önceki
// spec'lerin "yeni bölüm, birleştirme anahtarı, izin ya da ayar alanı yok" bekçileri 0167 zincirine bunu da ekleyip aynı
// iddiayı sürdürür: başka hiçbir değişiklik bu listelere girmemiştir. (`ortaklar` eylem eşlemesine girmez: Ayarlar bölümü.)
import { yeniAlanlariAyikla as ayikla0167 } from "./0167-yeni-bolum";

export const yeniAlanlariAyikla = (o) => {
  const a = ayikla0167(o);
  const r = { ...a };
  if (Array.isArray(a.BLOB_SECTIONS)) r.BLOB_SECTIONS = a.BLOB_SECTIONS.filter(b => b !== "ortaklar");
  if (Array.isArray(a.MERGE_KEYS)) r.MERGE_KEYS = a.MERGE_KEYS.filter(b => b !== "ortaklar");
  return r;
};
