// @vitest-environment jsdom
// Spec 0164 AC-44–AC-46, R15–R16: istisna matrahının bilgi satırı Giderler'in KDV Karşılaştırması kartında Finans'takiyle aynı
// rakamla. Ayrı dosyada: Giderler'i çizen test dosyalarında kutu içi yokluk iddiaları kutuAc ister (spec 0081 C7 taraması).
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import { useState } from "react";
import { kutuAc } from "./kutuAc";
import { Giderler } from "../../src/components/Giderler";
import { ISTISNA_KART_ETIKETI, ISTISNA_KART_NOTU, ISTISNA_IADE_NOTU } from "../../src/lib/kdvIstisnasi";
import { KDV, IST_MAKINA, IST_PARTI, KIYAS } from "../fixtures/0164-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });
const NORMAL = KIYAS.customers.find(c => c.id === 2);

const ciz = (customers) => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-10-09T10:00:00"));
  const GH = () => {
    const [g, setG] = useState([{ id: 1, tarih: "2026-09-15", turId: 4, tutar: 60000, kdvOrani: 20, odendi: false }]);
    const [h, setH] = useState([]);
    return <Giderler giderler={g} setGiderler={setG} hesapHareketleri={h} setHesapHareketleri={setH} giderTanimlari={[]} setGiderTanimlari={vi.fn()}
      giderTurleri={[{ id: 4, ad: "H", davranis: "normal" }]} tedarikciler={[]} setTedarikciler={vi.fn()} calisanlar={[]}
      standardModels={[]} customModels={[]} appSettings={{ giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} kasaHesaplari={[]} kasaYetki aktifKullanici="k"
      baslangicAy="2026-09" kdvRates={KDV} satisVerisi={{ customers, services: [], partSales: [IST_PARTI[0]], payments: [], teklifler: [], dealers: [], yedekParcaSatislar: [] }} showToast={vi.fn()} />;
  };
  render(<GH />);
};

describe("Spec 0164: Giderler'in KDV kartı", () => {
  it("AC-44 / AC-46: aynı satır Finans'takiyle aynı rakamla (320.000 ₺); indirilecek KDV varken fark eksi, iade notu çıkar", () => {
    ciz([IST_MAKINA]);
    kutuAc("KDV Karşılaştırması");
    const b = screen.getByTestId("kdv-istisnali-kart-bilgi");
    expect(b.textContent).toContain(`${ISTISNA_KART_ETIKETI}320.000 ₺${ISTISNA_KART_NOTU}`);
    expect(within(b).getByTestId("kdv-istisnali-iade").textContent).toBe(ISTISNA_IADE_NOTU);
  });
  it("AC-45 (Giderler): istisnalı teslim yoksa satır çizilmez (kutu açıkken)", () => {
    ciz([NORMAL]);
    kutuAc("KDV Karşılaştırması");
    expect(screen.getByTestId("kdv-karsilastirma")).toBeTruthy();
    expect(screen.queryByTestId("kdv-istisnali-kart-bilgi")).toBeNull();
  });
});
