// @vitest-environment jsdom
// Spec 0177 AC-16, AC-20, AC-21 (Karar 36): kıyas. Altınlar spec ÖNCESİ koddan `YAZ_0177=1` ile üretildi (HEAD worktree).
// (1) Geçici oransız veri (`0177-once.json`): yıllık dönem tablosu, kurum rejimi (yıllık ve geçici), doğrulayıcının kaydettiği tablo,
//     Vergi Ayarları'nın kaydettiği gövde ve kartın özet metni. Tek ayıklama: kartın yeni `vergi-gecici-orani` satırı (Karar 36).
// (2) Geçici oranlı veri (`0177-gecici-once.json`): yeni alan (`geciciOran`) ve onun satırı ayıklanarak eski alanlar birebir.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { useState } from "react";
import fs from "node:fs";
import { donemHesabi, vergiHesapla, tabloDogrula } from "../../src/lib/karVergi";
import { VERGI_REJIMI } from "../../src/lib/firmaKimligi";
import { kurus } from "../../src/lib/gider";
import { SettingsVergi } from "../../src/components/settings/SettingsVergi";
import * as F from "../fixtures/0177-veri";
import { ayikla0176Metin } from "../fixtures/0176-ayikla";
import { ayikla0181 } from "../fixtures/0181-ayikla"; // spec 0181 ile (C8): taksit sayısı ve vade önerisi iki taraftan düşülür
// spec 0176 Karar 35 ile: kartın düzenle ve sil düğmeleri simge; kart metni iki taraftan ayıklanır.
const kartAyikla = (o) => JSON.parse(JSON.stringify(o), (k, v) => (k === "kart" && Array.isArray(v) ? v.map(ayikla0176Metin) : v));

afterEach(cleanup);
const A1 = "tests/fixtures/0177-once.json", A2 = "tests/fixtures/0177-gecici-once.json";
const j = (x) => JSON.parse(JSON.stringify(x ?? null));
// Yeni alanı her derinlikte düşürür (ikinci veri için).
const alanSiz = (x) => JSON.parse(JSON.stringify(x ?? null, (k, v) => (k === "geciciOran" ? undefined : v)));

const ekran = (ayar) => {
  let son = null;
  const Kap = () => { const [a, setA] = useState({ vergiAyarlari: ayar }); son = a; return <SettingsVergi appSettings={a} setAppSettings={setA} flash={vi.fn()} />; };
  render(<Kap />);
  // Kartın özet metni; yeni satır (Karar 36) ayıklanır.
  const kart = screen.getAllByTestId("vergi-tablosu").map(el => { const c = el.cloneNode(true); c.querySelector('[data-testid="vergi-gecici-orani"]')?.remove(); return c.textContent; });
  fireEvent.click(screen.getAllByRole("button", { name: /tablosunu düzenle/ })[0]);
  fireEvent.click(screen.getByTestId("vergi-tablo-kaydet"));
  const govde = j(son.vergiAyarlari);
  cleanup();
  return { kart, govde };
};
const olcum = (ayar) => {
  const t = ayar.tablolar[0];
  return {
    yillikSahis: j(donemHesabi(F.YILLIK, F.ctx(F.YILLIK, ayar))),
    yillikKurum: j(donemHesabi(F.YILLIK_KURUM, F.ctx(F.YILLIK_KURUM, ayar, { factory: F.LTD }))),
    geciciKurum: j(donemHesabi(F.GECICI_KURUM, F.ctx(F.GECICI_KURUM, ayar, { factory: F.LTD }))),
    vergiSahis: [50000, 100000, 350000, 900000].map(m => j(vergiHesapla({ matrahK: kurus(m), rejim: VERGI_REJIMI.SAHIS, tablo: t }))),
    vergiKurum: j(vergiHesapla({ matrahK: kurus(100000), rejim: VERGI_REJIMI.KURUM, tablo: t, girdiler: F.KURUM_GIRDI })),
    dogrulama: F.FORMLAR.map(f => j(tabloDogrula(f, [], null))),
    dogrulamaGecici: F.FORMLAR.map(f => j(tabloDogrula({ ...f, geciciOran: "18" }, [], null))),
    ekran: ekran(ayar),
  };
};

describe("Spec 0177 kıyas", () => {
  it("AC-16 / AC-20 / AC-21: geçici oransız veride yıllık hesap, kurum, kaydedilen tablo, gövde ve kart spec öncesiyle birebir", () => {
    const s = olcum(F.AYAR);
    if (process.env.YAZ_0177) fs.writeFileSync(A1, JSON.stringify(s, null, 1));
    const a = JSON.parse(fs.readFileSync(A1, "utf-8"));
    const { dogrulamaGecici: _y, ...sDiger } = s; const { dogrulamaGecici: _e, ...aDiger } = a; // geçici oranlı form ikinci ölçümde
    expect(ayikla0181(kartAyikla(sDiger))).toEqual(ayikla0181(kartAyikla(aDiger)));
  });
  it("AC-21 (2): geçici oranlı veride yeni alan ayıklanınca eski alanlar birebir", () => {
    const s = olcum(F.AYAR_GECICI);
    if (process.env.YAZ_0177) fs.writeFileSync(A2, JSON.stringify(s, null, 1));
    expect(ayikla0181(kartAyikla(alanSiz(s)))).toEqual(ayikla0181(kartAyikla(alanSiz(JSON.parse(fs.readFileSync(A2, "utf-8"))))));
  });
});
