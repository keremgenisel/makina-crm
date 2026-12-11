// Spec 0184 R24 (bilinçli fark): dışa aktarmanın dört sayfasının sonuna "Fatura Tarihi" sütunu eklendi. Eski testler satırın
// SON sütunlarını (tevkifat, ihraç, istisna, iade) konumla okuduğu için yeni sütun iki taraftan düşülür; sütun sırası değişmez.
export const FATURA_TARIHI_BASLIGI = "Fatura Tarihi";
// Tek satırın son hücresi (satır kurucusunun dönüşü: servisExportRow, yedekParcaExportRow).
export const sonSutunsuz = (satir) => (Array.isArray(satir) ? satir.slice(0, -1) : satir);
// Başlığı "Fatura Tarihi" ile biten sayfanın bütün satırlarından son sütun.
export const sayfaAyikla = (rows) => (Array.isArray(rows) && Array.isArray(rows[0]) && rows[0][rows[0].length - 1] === FATURA_TARIHI_BASLIGI
  ? rows.map(sonSutunsuz) : rows);
export const disaAktarmaAyikla = (sayfalar = {}) => Object.fromEntries(Object.entries(sayfalar).map(([ad, rows]) => [ad, sayfaAyikla(rows)]));
