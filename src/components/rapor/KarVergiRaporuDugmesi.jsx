// Spec 0167 R34, C14: Kâr ve Vergi çıktısının yazdırma düğmesi (`src/components/gider/` dışında; o klasör yazdırma API'si
// çağıramaz). Salt okunur; hiçbir kayda yazmaz. Belge kurucusu `karVergiRaporu.js`.
import { Btn, Icon } from "../ui";
import { karVergiRaporuHtml } from "../../lib/karVergiRaporu";
import { donemAdi } from "../../lib/karVergi";

export const KAR_VERGI_YAZDIR = "Yazdır";
export const KarVergiRaporuDugmesi = ({ donem, hesap, factory = null, bugun = "" }) => {
  const yazdir = () => {
    const html = karVergiRaporuHtml(donem, hesap, { factory, bugun });
    const ad = donemAdi(donem).replace(/[^\p{L}\p{N}]+/gu, "-");
    if (window.appPrint?.printHtml) window.appPrint.printHtml(html, null, `Kar-ve-Vergi-${ad}.pdf`);
  };
  return <Btn small variant="ghost" onClick={yazdir} disabled={!donem || !hesap || hesap.turYok} testId="kar-vergi-yazdir"><Icon name="print" size={13} /> {KAR_VERGI_YAZDIR}</Btn>;
};
