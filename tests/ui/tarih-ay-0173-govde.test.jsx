// @vitest-environment jsdom
// Spec 0173 AC-24 (Karar 37): Kâr ve Vergi'nin dönem formundan kaydedilen gövde spec öncesiyle birebir aynı. Altın
// `tests/fixtures/0173-govde-once.json` spec öncesi koddan (düz metin kutusuna "2026-01" ve "2026-12" yazılarak) `YAZ_0173=1` ile üretildi;
// bugünkü kodda aynı aylar ay seçicisine verilir. Alanlar etiketleriyle bulunur (etiket bağı, AC-30).
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import fs from "node:fs";
import { useState } from "react";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import * as V from "../fixtures/0167-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T10:00:00") }); });
const ALTIN = "tests/fixtures/0173-govde-once.json";
const son = {};
const Kap = ({ ilk = [] }) => {
  const [l, setL] = useState(ilk);
  son.l = l;
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
    giderler={V.GIDERLER} giderTurleri={V.turler} tedarikciler={V.tedarikciler} hesapHareketleri={V.HAREKETLER} factory={{ name: "Altuntaş Makina" }}
    appSettings={{ kdvRates: V.KDV, vergiAyarlari: {}, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} showToast={vi.fn()} aktifKullanici="ben" />;
};
const yeniDonem = (bas, bit, ad = "") => {
  fireEvent.click(screen.getAllByRole("button", { name: /Yeni Dönem/ })[0]);
  fireEvent.change(screen.getByLabelText("Başlangıç ayı"), { target: { value: bas } });
  fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: bit } });
  if (ad) fireEvent.change(screen.getByLabelText("Dönem adı (isteğe bağlı)"), { target: { value: ad } });
  fireEvent.click(screen.getByTestId("donem-kaydet"));
};

describe("Spec 0173 dönem gövdesi", () => {
  it("AC-24: kaydedilen dönem gövdesi spec öncesiyle birebir aynı (yıllık ve geçici, adlı ve adsız)", () => {
    render(<Kap />);
    yeniDonem("2026-01", "2026-12");
    fireEvent.click(screen.getAllByRole("button", { name: /Yeni Dönem/ })[0]);
    fireEvent.click(screen.getByRole("radio", { name: "Geçici vergi dönemi" }));
    fireEvent.change(screen.getByLabelText("Başlangıç ayı"), { target: { value: "2027-01" } });
    fireEvent.change(screen.getByLabelText("Bitiş ayı"), { target: { value: "2027-03" } });
    fireEvent.change(screen.getByLabelText("Dönem adı (isteğe bağlı)"), { target: { value: "İlk çeyrek" } });
    fireEvent.click(screen.getByTestId("donem-kaydet"));
    const simdi = son.l.map(({ id, ...r }) => { expect(typeof id).toBe("number"); return r; }); // uid() rastgele: kimlik ayıklanır
    if (process.env.YAZ_0173) fs.writeFileSync(ALTIN, JSON.stringify(simdi, null, 1));
    expect(simdi).toEqual(JSON.parse(fs.readFileSync(ALTIN, "utf-8")));
    expect(simdi).toHaveLength(2);
  });
});
