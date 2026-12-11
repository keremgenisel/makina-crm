// Spec 0184: faturalı satışta fatura tarihi. Kapı, tek yazıcı, doğrulama, iki yönlü uyarı ve ibare üreticisi (plan Karar 21).
// Okuma yolu `utils.satisGelirTarihi`'dir (R2/3); bu modül yalnız formların ve kayıt kurucularının kurallarını taşır. Saat
// okumaz: "bugün" çağırandan gelir.
import { gecerliGunMu } from "./gecerlilik";
import { satisTipiSecimi, IHRAC_SECENEK, ISTISNA_SECENEK } from "./satisTipi";

export const FATURA_TARIHI_ALANI = "faturaTarihi";
export const FATURA_TARIHI_ETIKETI = "Fatura Tarihi";
export const FATURA_TARIHI_IPUCU = "Boş bırakılırsa satışın tarihi esas alınır. Ciro, KDV ve borcun yaşı fatura tarihinden okunur; garanti başlangıçtan sayılır.";
export const FATURA_TARIHI_GECERSIZ = "Fatura tarihi takvimde var olan bir gün olmalı.";
export const FATURA_TARIHI_GELECEK = "Fatura tarihi bugünden sonra olamaz.";
// R23, R23/2: iki yönlü, engellemeyen uyarı (C3: uygulama vergi şartlarını denetlemez).
export const FATURA_UYARI_ILERI = "Fatura tarihi satıştan sonraki bir aya düşüyor: ciro ve KDV fatura ayına kayar. Mevzuat KDV'nin teslim ayında beyanını ister; uygulama girdiğiniz tarihi esas alır.";
export const FATURA_UYARI_GERI = "Fatura tarihi satıştan önceki bir aya düşüyor: geçmiş bir ayın raporu ve açık bir vergi döneminin matrahı değişir. Uygulama girdiğiniz tarihi esas alır.";

// R22, R22/3: alan yalnız faturalı satış tipinde (Faturalı Yurtiçi, Faturalı Yurtdışı, İhraç Kayıtlı, KDV İstisnalı). Kapı tek
// yerden: `satisTipiSecimi`. Uygulama Karar 31: tipi boş kayıt uygulamanın her yerinde (KDV dahil, `normalizeSaleType`) Faturalı
// Yurtiçi sayıldığı ve yeni servis formu tipi boş açtığı için kapı da öyle sayar (R22/3'ün "boş tipte çizilmez" cümlesi sapma).
export const FATURALI_SECIMLER = new Set(["Faturalı Yurtiçi", "Faturalı Yurtdışı", IHRAC_SECENEK, ISTISNA_SECENEK]);
export const faturaTarihiAcikMi = (kayit) => FATURALI_SECIMLER.has(satisTipiSecimi(kayit));

// R4: geçersiz ya da gelecekteki gün kaydı engeller; olay tarihinden önce olması engellenmez (md. 10/b).
export const faturaTarihiDogrula = (deger, bugun) => {
  const v = String(deger ?? "").trim();
  if (!v) return null;
  if (!gecerliGunMu(v)) return FATURA_TARIHI_GECERSIZ;
  if (bugun && v > bugun) return FATURA_TARIHI_GELECEK;
  return null;
};

// Formların kayıt düğmesinin ve kurucuların ortak denetimi: kapı açıkken alanın değeri doğrulanır, kapalıyken alan yok sayılır.
export const faturaTarihiFormHatasi = (form, bugun) => (faturaTarihiAcikMi(form) ? faturaTarihiDogrula(form?.[FATURA_TARIHI_ALANI], bugun) : null);

// R22/2: TEK yazıcı. Alanı her çağrıda siler; yalnız kapı açık ve değer geçerliyken yazar (0164 `kdvIstisnasiUygula` emsali).
export const faturaTarihiUygula = (kayit, form = kayit) => {
  const sonuc = { ...kayit };
  delete sonuc[FATURA_TARIHI_ALANI];
  const v = String(form?.[FATURA_TARIHI_ALANI] ?? "").trim();
  if (faturaTarihiAcikMi(sonuc) && gecerliGunMu(v)) sonuc[FATURA_TARIHI_ALANI] = v;
  return sonuc;
};

// R22/2: alan alan kurulan düzenleme formlarının taşıyıcısı.
export const faturaTarihiFormu = (kayit) => ({ [FATURA_TARIHI_ALANI]: kayit?.[FATURA_TARIHI_ALANI] || "" });

// R23, R23/2: ay farkının yönü. Aynı ayda, geçersizde ya da boşta null.
export const faturaAyYonu = (olayTarihi, faturaTarihi) => {
  if (!gecerliGunMu(faturaTarihi) || !gecerliGunMu(olayTarihi)) return null;
  const o = olayTarihi.slice(0, 7), f = faturaTarihi.slice(0, 7);
  return f > o ? "ileri" : f < o ? "geri" : null;
};
export const faturaAyUyarisi = (olayTarihi, faturaTarihi) => {
  const y = faturaAyYonu(olayTarihi, faturaTarihi);
  return y === "ileri" ? FATURA_UYARI_ILERI : y === "geri" ? FATURA_UYARI_GERI : null;
};

// R18, R20/2: raporun satış kutusundaki iki satır (yalnız para adedi ile teslim adedi farklıyken).
export const RAPOR_FATURALANAN = "Bu ay faturalanan makina";
export const RAPOR_TESLIM = "Bu ay teslim edilen makina";

// R19, R19/2, R25: ibarenin TEK üreticisi. Fatura tarihi olay tarihinden farklı değilse boş. Raporun para satırı uzun, zaman
// çizelgesi kısa hâli kullanır.
const gun = (t) => t.split("-").reverse().join(".");
const gunKisa = (t) => { const [, a, g] = t.split("-"); return `${g}.${a}`; };
export const faturaIbaresi = (olayTarihi, faturaTarihi, { kisa = false } = {}) => {
  if (!gecerliGunMu(faturaTarihi) || faturaTarihi === olayTarihi) return "";
  if (kisa) return `fatura ${gun(faturaTarihi)}`;
  return gecerliGunMu(olayTarihi) ? `teslim ${gunKisa(olayTarihi)} · fatura ${gunKisa(faturaTarihi)}` : `fatura ${gunKisa(faturaTarihi)}`;
};
