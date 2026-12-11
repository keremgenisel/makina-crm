// Spec 0183 C3, C3/2, AC-12, AC-13: hiçbir kutuya dokunulmayan düzenleme ve yeni kalem kolu spec
// öncesiyle BİREBİR aynı gövdeyi yazar. Altın `tests/fixtures/0183-once.json` spec öncesi koddan
// `YAZ_0183=1 npx vitest run tests/kapatilan-kutu-0183-kiyas.test.js` ile üretildi (bugünkü
// birleştirme formülüyle); iddia yeni yoldan (doğrulayıcının listesi + eskiKaydiArindir) ölçer.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as G from "../src/lib/gider";
import { DURUMLAR, YENI_HAM, turler, tedarikciler } from "./fixtures/0183-veri";

const ALTIN = path.join(__dirname, "fixtures", "0183-once.json");
const turMap = G.turHaritasi(turler);
const sayacliUid = () => { let n = 0; return () => `t${++n}`; };

// Spec öncesi birleştirme (Giderler.jsx:33 + :210): yalnız üç döviz alanı arındırılırdı.
const ESKI_BIRLESTIRME = (eski, kayit) => {
  const r = { ...eski };
  for (const a of G.DOVIZ_KALEM_ALANLARI) delete r[a];
  return { ...r, ...kayit };
};

const dogrula = (ham) => G.giderKalemDogrula(ham, { turMap, tedarikciler, uid: sayacliUid() });

const uretim = () => {
  const o = { duzenleme: {}, yeni: null };
  for (const d of DURUMLAR) {
    const { hatalar, kayit } = dogrula(d.ham);
    if (hatalar.length) throw new Error(`${d.ad}: ${JSON.stringify(hatalar)}`);
    o.duzenleme[d.ad] = ESKI_BIRLESTIRME(d.eski, kayit);
  }
  const y = dogrula(YENI_HAM);
  if (y.hatalar.length) throw new Error(`yeni: ${JSON.stringify(y.hatalar)}`);
  o.yeni = y.kayit;
  return o;
};

if (process.env.YAZ_0183) {
  describe("Spec 0183 kıyas altını", () => {
    it("altın dosyayı yazar", () => {
      fs.writeFileSync(ALTIN, JSON.stringify(uretim(), null, 2) + "\n", "utf8");
      expect(fs.existsSync(ALTIN)).toBe(true);
    });
  });
} else {
  const altin = JSON.parse(fs.readFileSync(ALTIN, "utf8"));
  describe("Spec 0183 kıyas", () => {
    for (const d of DURUMLAR) {
      it(`AC-12: dokunulmayan düzenleme spec öncesiyle birebir aynı gövdeyi yazar (${d.ad})`, () => {
        const { hatalar, kayit, silinenAlanlar } = dogrula(d.ham);
        expect(hatalar).toEqual([]);
        expect(Array.isArray(silinenAlanlar)).toBe(true);
        const govde = { ...G.eskiKaydiArindir(d.eski, silinenAlanlar), ...kayit };
        expect(govde).toEqual(altin.duzenleme[d.ad]);
      });
    }
    it("AC-13: yeni kalem kolu değişmemiştir", () => {
      const { hatalar, kayit } = dogrula(YENI_HAM);
      expect(hatalar).toEqual([]);
      expect(kayit).toEqual(altin.yeni);
    });
  });
}
