// Spec 0169: Kâr ve Vergi raporunun bu spec'le gelen bilinçli eklemeleri (R6 eksik ibaresi, R16 döviz TL satırı ibaresi). Spec
// öncesi altınla karşılaştırmadan önce iki taraftan da düşülür; spec öncesi HTML'de bu notlar yoktur, ayıklama ona dokunmaz.
// Notlar bölüm adlarıyla (`data-bolum`) tanınır.
export const ayikla0169Html = (html) => String(html).replace(/<div data-bolum="(doviz-tl|kur-eksik)"[^<>]*>[\s\S]*?<\/div>/g, "");
