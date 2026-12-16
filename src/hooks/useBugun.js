import { useEffect, useState } from "react";
import { yerelBugun } from "../lib/utils";

// Canlı yerel gün (spec 0003 C3, plan H1/H9). Uygulama günlerce açık kalabildiği için "bugün" sabit
// tutulmaz: dakikada bir ve pencere odaklanınca/görünür olunca yalnız tarih metni karşılaştırılır, gün
// değişince yeniden çizilir. Yerel tarih kullanılır; today() UTC olduğu için gece yarısından sonra dünü verirdi.
// Spec 0185 R5/2 (Karar 19): isteğe bağlı okuyucu. Varsayılan yerel gün (bugünkü bütün çağıranlar); App kalan borç görünümü
// için `today` (UTC) verir, çünkü kart blokajının okunduğu `kartTahsilEdildiMi` UTC günüyle karşılaştırır ve tetikleyici ile
// okuma aynı takvimde olmalıdır.
export const useBugun = (okuyucu = yerelBugun) => {
  const [bugun, setBugun] = useState(okuyucu);
  useEffect(() => {
    const kontrol = () => setBugun(onceki => { const y = okuyucu(); return y === onceki ? onceki : y; });
    const t = setInterval(kontrol, 60 * 1000);
    const gorunur = () => { if (document.visibilityState !== "hidden") kontrol(); };
    window.addEventListener("focus", kontrol);
    document.addEventListener("visibilitychange", gorunur);
    return () => { clearInterval(t); window.removeEventListener("focus", kontrol); document.removeEventListener("visibilitychange", gorunur); };
  }, [okuyucu]);
  return bugun;
};
