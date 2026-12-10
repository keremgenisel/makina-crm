// Spec 0176: önceki ekran metni kıyasları spec öncesi altınla karşılaştırırken düğme metni olarak duran "Düzenle" ve "Sil"
// sözcüklerini iki taraftan ayıklar; altınlar yenilenmez. Karar 26 Kâr ve Vergi'nin silme düğmesine metin ekledi, Karar 35 (TY)
// bütün düzenle ve sil düğmelerini yalnız simge yaptı; ikisi de yalnız bu iki sözcüğü etkiler. Sözcük sınırı harfe bakar:
// "Silinecek", "Düzenlemek" gibi sözcükler ve "Sil" ile başlayan adlar dokunulmaz. Öteki her metin birebir karşılaştırılır.
export const ayikla0176Metin = (metin) => String(metin ?? "").replace(/\s*(?<!\p{L})(?:Düzenle|Sil)(?!\p{Ll})/gu, "");
