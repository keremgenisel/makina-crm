// Spec 0172: altı ekranın jsdom düzenekleri (kıyas ve ekran testleri ortak kullanır). Veri `tests/fixtures/0172-veri.js`.
import { useState } from "react";
import { vi } from "vitest";
import { SettingsCompany } from "../../src/components/settings/SettingsCompany";
import { GelirTurManager } from "../../src/components/settings/GelirTurManager";
import { SettingsVergi } from "../../src/components/settings/SettingsVergi";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { Analiz } from "../../src/components/Analiz";
import { Dashboard } from "../../src/components/Dashboard";
import * as V7 from "../fixtures/0167-veri";
import * as V from "../fixtures/0172-veri";

export const son = {};
export const FirmaKap = () => {
  const [factory, setFactory] = useState(V.FIRMA);
  son.factory = factory;
  return <SettingsCompany factory={factory} setFactory={setFactory} appSettings={{}} setAppSettings={vi.fn()} flash={vi.fn()} />;
};
export const GelirKap = ({ setGelirTurleri = vi.fn() }) => <GelirTurManager gelirTurleri={V.GELIR_TURLERI} setGelirTurleri={setGelirTurleri} digerGelirler={[]} canDo={() => true} />;
export const VergiAyarKap = () => { const [a, setA] = useState({ vergiAyarlari: V.VERGI_AYAR }); son.ayar = a; return <SettingsVergi appSettings={a} setAppSettings={setA} flash={vi.fn()} />; };
const T = V7.turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
const D = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: { taksit: { sayi: "2", vadeler: ["2027-03-31", "2027-07-31"] } } };
export const KarVergiKap = ({ girdiler }) => {
  const [l, setL] = useState([girdiler ? { ...D, girdiler: { ...D.girdiler, ...girdiler } } : D]);
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V7.CUSTOMERS} services={V7.SERVICES} partSales={V7.PART_SALES}
    giderler={V7.GIDERLER} giderTurleri={T} tedarikciler={V7.tedarikciler} hesapHareketleri={V7.HAREKETLER} factory={V.FIRMA}
    appSettings={{ kdvRates: V7.KDV, vergiAyarlari: V.VERGI_AYAR, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} showToast={vi.fn()} aktifKullanici="ben" />;
};
export const AnalizKap = () => <Analiz customers={V.ANALIZ_MUSTERI} services={V.ANALIZ_SERVIS} parts={[]} appSettings={{}} />;
export const AnasayfaKap = ({ onGoCustomerDetail = vi.fn() }) => (
  <Dashboard dealers={[]} stock={[]} payments={[]} rates={null} teklifler={[]} customers={V.ANASAYFA_MUSTERI} services={V.ANASAYFA_SERVIS}
    partSales={[]} yedekParcaSatislar={[]} onGoCustomerDetail={onGoCustomerDetail} />
);
// Spec 0172 Karar 36: kıyasın ayıklamaları. Firma Kimliği'nde kimlik satırının iki düğmesinin metni, Kâr ve Vergi'de KKEG öneri
// bloğu (ayrı karşılaştırılır). Aynı fonksiyon altını üreten spec öncesi koda ve bugünkü koda uygulanır.
export const metinAyikla = (ad, kok) => {
  const k = kok.cloneNode(true);
  const ek = {};
  if (ad === "firma") k.querySelectorAll('[data-testid="kimlik-satiri"] button').forEach(b => b.remove());
  if (ad === "karvergi") { const o = k.querySelector('[data-testid="kkeg-onerisi"]'); ek.oneri = o ? o.textContent : null; o?.remove(); }
  return { metin: k.textContent, ...ek };
};
