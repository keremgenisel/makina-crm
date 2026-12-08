// Spec 0167 C7, C8: Kâr ve Vergi bilinçli olarak yeni bir veri bölümü (`vergiDonemleri`, birleştirme anahtarı ve eylem eşlemesi)
// ve yeni bir uygulama ayarı alanı (`vergiAyarlari`) açar. Önceki spec'lerin "yeni bölüm, birleştirme anahtarı, izin ya da ayar
// alanı yok" bekçileri 0132, 0133 ve 0161'in eklemelerini ayıklayan zincire bunları da ekleyip aynı iddiayı sürdürür: başka hiçbir
// değişiklik bu listelere girmemiştir.
import { yeniAlanlariAyikla as ayikla0161 } from "./0161-yeni-ayar";

export const yeniAlanlariAyikla = (o) => {
  const a = ayikla0161(o);
  const r = { ...a };
  if (Array.isArray(a.BLOB_SECTIONS)) r.BLOB_SECTIONS = a.BLOB_SECTIONS.filter(b => b !== "vergiDonemleri");
  if (Array.isArray(a.MERGE_KEYS)) r.MERGE_KEYS = a.MERGE_KEYS.filter(b => b !== "vergiDonemleri");
  if (a.EYLEM_IDLERI) { const { vergiDonemleri: _v, ...e } = a.EYLEM_IDLERI; r.EYLEM_IDLERI = e; }
  if (a.AYAR_ALAN_SEKMELERI) { const { vergiAyarlari: _a, ...s } = a.AYAR_ALAN_SEKMELERI; r.AYAR_ALAN_SEKMELERI = s; }
  return r;
};
