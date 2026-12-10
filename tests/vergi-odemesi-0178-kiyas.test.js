// Spec 0178 AC-30 (C7 deseni): kıyas. Altınlar spec ÖNCESİ koddan `YAZ_0178=1` ile üretildi.
// (1) Vergi ödemesi olmayan veri (`0178-once.json`): ayıklamasız birebir (gider dönem raporu, kasa bakiyesi, borç özeti, açık
//     kalemler, gider hatırlatıcısı, aylık gider ve kasa raporu, Kâr ve Vergi tablosu ve hesabı, mahsup önerisi, vergi hatırlatıcısı).
// (2) Vergi ödemeli veri (`0178-odemeli-once.json`): yeni davranışın alanları ayıklanır (mahsup ve vergi hatırlatıcısı yeni kaynaktan;
//     borç kapsamı Karar 33), geri kalan alanlar birebir.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { hesaplaGiderRaporu, borcOzeti } from "../src/lib/gider";
import { acikKalemler } from "../src/lib/acikKalemler";
import { odemeHatirlatmalari } from "../src/lib/odemeHatirlatma";
import { hesapBakiyeleri } from "../src/lib/kasa";
import { giderKasaRaporu } from "../src/lib/giderRaporu";
import { donemHesabi, geciciMahsupKapsami } from "../src/lib/karVergi";
import { vergiTaksitHatirlatmalari } from "../src/lib/vergiHatirlatma";
import { taksitOdemeleri } from "../src/lib/vergiTaksit";
import * as D from "./fixtures/0178-veri";
import { ayikla0181 } from "./fixtures/0181-ayikla"; // spec 0181 ile (C8): taksit sayısı ve vade önerisi iki taraftan düşülür

const { V, F } = D;
const A1 = "tests/fixtures/0178-once.json", A2 = "tests/fixtures/0178-odemeli-once.json";
// spec 0177 ile: 0175 verisinin ayarına geçici oran girdi; seçilen tablonun yeni anahtarı ayıklanır.
const j = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === "geciciOran" ? undefined : v)));
const uret = ({ giderler, hareketler }) => {
  const sec = { turler: V.turler, tedarikciler: V.tedarikciler, yururlukAy: "2026-01" };
  const odeme = taksitOdemeleri(giderler, hareketler);
  return j({
    rapor: hesaplaGiderRaporu({ giderler, turler: V.turler, tedarikciler: V.tedarikciler, yururlukAy: "2026-01" }, { baslangic: "2026-05-01", bitis: "2026-09-30" }),
    borc: borcOzeti(giderler, sec, "2026-10-01"),
    acik: acikKalemler(giderler, sec, "2026-10-01"),
    hatirlatma: odemeHatirlatmalari(giderler, { ...sec, esikGun: 7 }, "2026-10-01"),
    bakiye: (b => (b instanceof Map ? [...b.entries()] : b))(hesapBakiyeleri(V.HESAPLAR, hareketler, {})),
    kasaRaporu: giderKasaRaporu({ ...V.raporGirdisi(), giderler, hareketler }, "2026-05"),
    yillik: donemHesabi(D.YILLIK, F.ctx(D.YILLIK, { donemler: D.DONEMLER, vergiOdeme: odeme })),
    mahsup: geciciMahsupKapsami(D.YILLIK, D.DONEMLER, odeme),
    vergiHatirlatma: vergiTaksitHatirlatmalari(D.DONEMLER, { esikGun: 7, odeme }, "2026-06-10"),
  });
};
const ayikla = (x) => { const y = j(x); delete y.mahsup; delete y.vergiHatirlatma; delete y.borc; delete y.acik; delete y.hatirlatma;
  if (y.yillik) { delete y.yillik.mahsup; delete y.yillik.odenecekK; delete y.yillik.taksit; }
  delete y.kasaRaporu; return y; };

describe("Spec 0178 kıyas", () => {
  it("AC-30: vergi ödemesi olmayan veride bütün çıktılar spec öncesiyle birebir (ayıklamasız)", () => {
    const s = uret(D.odemesiz());
    if (process.env.YAZ_0178) fs.writeFileSync(A1, JSON.stringify(s, null, 1));
    expect(ayikla0181(s)).toEqual(ayikla0181(JSON.parse(fs.readFileSync(A1, "utf-8"))));
  });
  it("AC-30: vergi ödemeli veride yeni alanlar ayıklanınca eski alanlar birebir", () => {
    const s = uret(D.odemeli());
    if (process.env.YAZ_0178) fs.writeFileSync(A2, JSON.stringify(s, null, 1));
    const a = JSON.parse(fs.readFileSync(A2, "utf-8"));
    expect(ayikla0181(ayikla(s))).toEqual(ayikla0181(ayikla(a)));
  });
});
