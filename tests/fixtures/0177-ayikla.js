// Spec 0177 (Karar 41): önceki spec'lerin metin kıyasları bu spec'in bilinçli eklediği metni ayıklar; altınlar yenilenmez.
// Kayıtlı tablo kartının yeni satırı "Geçici vergi oranı: <değer>" (R13), formun yeni alanının etiketi (R7) ve ipucusu (R7/4).
import { GECICI_ORAN_ETIKETI, GECICI_ORAN_IPUCU } from "../../src/lib/karVergi";
const kac = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const ayikla0177Metin = (metin) => String(metin ?? "")
  .replace(new RegExp(`${kac(GECICI_ORAN_ETIKETI)}: (—|%[0-9,]+)`, "g"), "")
  .replace(`${GECICI_ORAN_ETIKETI} (%)`, "").replace(GECICI_ORAN_IPUCU, "");
