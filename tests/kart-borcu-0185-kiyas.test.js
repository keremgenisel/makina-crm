// Spec 0185 C2, C2/2 (AC-15, AC-21): kart ödemesi olmayan veride ve blokajı SÜREN kart ödemesi olan veride müşteri dizisi ve yedi
// çıktı spec öncesiyle birebir. Altınlar spec ÖNCESİ memo'nun birebir kopyasıyla (`eskiGorunen`, Karar 22) `YAZ_0185=1` ile
// yazıldı; yazımda kopyanın satırlarının `c71fb689` App.jsx memo'sunda aynen geçtiği denetlendi ve memo metni altına kaydedildi.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { veri, SABIT_AN } from "./fixtures/0185-veri.js";
import { ciktilar, eskiGorunen, yeniGorunenCagri } from "./fixtures/0185-ciktilar.js";
import * as utils from "../src/lib/utils.js";

const YAZ = process.env.YAZ_0185 === "1";
const ALTIN = { yok: "tests/fixtures/0185-once.json", suren: "tests/fixtures/0185-blokajli-once.json" };

beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(SABIT_AN)); });
afterAll(() => vi.useRealTimers());

const memoMetni = () => {
  const s = execSync("git show c71fb689:src/App.jsx", { encoding: "utf8" });
  const bas = s.indexOf("  const customersGorunen = useMemo(");
  const son = s.indexOf("}, [customers, paymentsCekli, iadeler, appSettings.kdvRates]);", bas);
  return s.slice(bas, son + 70).split("\n")[0] === "" ? "" : s.slice(bas, s.indexOf("\n", son) + 1);
};

describe("Spec 0185 kıyas", () => {
  for (const kip of ["yok", "suren"]) {
    const ac = kip === "yok" ? "AC-15" : "AC-21";
    it(`${ac}: ${kip === "yok" ? "kart ödemesi olmayan" : "blokajı süren kart ödemesi olan"} veride yedi çıktı spec öncesiyle birebir`, () => {
      if (YAZ) {
        const metin = memoMetni();
        const kaynak = readFileSync("tests/fixtures/0185-ciktilar.js", "utf8");
        const govde = kaynak.slice(kaynak.indexOf("export const eskiGorunen"), kaynak.indexOf("\n};", kaynak.indexOf("export const eskiGorunen")));
        const kod = govde.split("\n").slice(1).map(l => l.trim()).filter(Boolean)
          .map(l => l.replace("iadeliMusteriIdleriYerel", "iadeliMusteriIdleri").replace("kdvRates, iadeli.has", "appSettings.kdvRates, iadeli.has"));
        const memo = metin.split("\n").map(l => l.trim());
        for (const l of kod) expect(memo, `kopya satırı memo'da yok: ${l}`).toContain(l);
        writeFileSync(ALTIN[kip], JSON.stringify({ memoMetni: metin, ciktilar: ciktilar(veri(kip), eskiGorunen) }, null, 2) + "\n");
      }
      expect(existsSync(ALTIN[kip])).toBe(true);
      const altin = JSON.parse(readFileSync(ALTIN[kip], "utf8"));
      expect(altin.memoMetni).toContain("const customersGorunen = useMemo(");
      if (utils.gorunenMusteriler) {
        const yeni = JSON.parse(JSON.stringify(ciktilar(veri(kip), yeniGorunenCagri(utils.gorunenMusteriler))));
        expect(yeni).toEqual(altin.ciktilar);
      } else {
        expect(JSON.parse(JSON.stringify(ciktilar(veri(kip), eskiGorunen)))).toEqual(altin.ciktilar);
      }
    });
  }
});
