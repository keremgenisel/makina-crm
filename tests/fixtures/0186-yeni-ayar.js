// Spec 0186 Karar 23: fatura tarihi takibi bilinçli olarak bir yeni uygulama ayarı alanı (`faturaTarihiEsikAy`) ve onun sunucu
// eşlemesini açar. Önceki spec'lerin "yeni bölüm, birleştirme anahtarı, izin ya da ayar alanı yok" bekçileri 0171 zincirine bunu da
// ekleyip aynı iddiayı sürdürür: başka hiçbir değişiklik bu listelere girmemiştir.
import { yeniAlanlariAyikla as ayikla0171 } from "./0171-yeni-bolum";

export const YENI_AYAR_0186 = "faturaTarihiEsikAy";
export const yeniAlanlariAyikla = (o) => {
  const a = ayikla0171(o);
  const r = { ...a };
  if (a.AYAR_ALAN_SEKMELERI) { const { [YENI_AYAR_0186]: _a, ...s } = a.AYAR_ALAN_SEKMELERI; r.AYAR_ALAN_SEKMELERI = s; }
  return r;
};
