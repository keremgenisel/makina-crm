// Spec 0172: altı ekranın GERÇEK bileşenleri, uygulamanın kabuğuyla (kenar çubuğu 236 px, ana alan dolgusu 28 px; Ayarlar ekranlarında
// 220 px'lik sol menü). Ekran `#<ad>` ile seçilir; ölçüm scripts/tests/yerlesim-0172.cjs. Veri tests/fixtures/0172-veri.js ve 0167-veri.js.
import { createRoot } from "react-dom/client";
import { useState } from "react";
import "../../../src/ui.css";
import { SettingsCompany } from "../../../src/components/settings/SettingsCompany";
import { GelirTurManager } from "../../../src/components/settings/GelirTurManager";
import { SettingsVergi } from "../../../src/components/settings/SettingsVergi";
import { KarVergi } from "../../../src/components/karvergi/KarVergi";
import { Analiz } from "../../../src/components/Analiz";
import { Dashboard } from "../../../src/components/Dashboard";
import { DigerGelirler } from "../../../src/components/gider/DigerGelirler";
import * as G from "../../../tests/fixtures/0170-veri.js";
import * as V7 from "../../../tests/fixtures/0167-veri.js";
import * as V from "../../../tests/fixtures/0172-veri.js";

const bos = () => {};
const Firma = () => { const [f, setF] = useState(V.FIRMA); return <SettingsCompany factory={f} setFactory={setF} appSettings={{}} setAppSettings={bos} flash={bos} />; };
const Vergi = () => { const [a, setA] = useState({ vergiAyarlari: V.VERGI_AYAR }); return <SettingsVergi appSettings={a} setAppSettings={setA} flash={bos} />; };
const T = V7.turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
// Spec 0181: `taksit` verilirse taksit planı onunla (yoksa iki vadesi dolu plan); vade önerisi olan satırların yerleşimi için.
const SAHIS = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
const KV = ({ mali, taksit = { sayi: "2", vadeler: ["2027-03-31", "2027-07-31"] }, factory = V.FIRMA }) => {
  const [l, setL] = useState([{ id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: { ...(mali ? { mali } : {}), ...(taksit ? { taksit } : {}) } }]);
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V7.CUSTOMERS} services={V7.SERVICES} partSales={V7.PART_SALES}
    giderler={V7.GIDERLER} giderTurleri={T} tedarikciler={V7.tedarikciler} hesapHareketleri={V7.HAREKETLER} factory={factory}
    appSettings={{ kdvRates: V7.KDV, vergiAyarlari: V.VERGI_AYAR, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} showToast={bos} aktifKullanici="ben" />;
};
const EKRANLAR = {
  firma: [true, <Firma />],
  gelirtur: [true, <GelirTurManager gelirTurleri={V.GELIR_TURLERI} setGelirTurleri={bos} digerGelirler={[]} canDo={() => true} />],
  vergiayar: [true, <Vergi />],
  karvergi: [false, <KV />],
  karvergiHata: [false, <KV mali={{ istisna: "abc" }} />],
  // Spec 0181 (2026-12-11 kullanıcı bulgusu): önerilen vadenin altındaki ibare satırı uzatıyor, tutar kutusu aşağı kayıyordu.
  karvergiOneri: [false, <KV taksit={null} factory={SAHIS} />],
  karvergiKarisik: [false, <KV taksit={{ sayi: "2", vadeler: ["2026-12-09"] }} factory={SAHIS} />],
  // Spec 0176: Diğer Gelirler listesi (tablo satırı: düğme arası 6 px, işlem sütunu 90 px).
  digergelir: [false, <DigerGelirler digerGelirler={G.GELIRLER} setDigerGelirler={bos} gelirTurleri={G.GELIR_TURLERI} baslangic="2026-01-01" bitis="2026-12-31" canDo={() => true} bugun="2027-01-10" />],
  analiz: [false, <Analiz customers={V.ANALIZ_MUSTERI} services={V.ANALIZ_SERVIS} parts={[]} dealers={[]} appSettings={{}} />],
  anasayfa: [false, <Dashboard customers={V.ANASAYFA_MUSTERI} services={V.ANASAYFA_SERVIS} dealers={[]} payments={[]} rates={null} teklifler={[]} onGoCustomerDetail={bos} />],
};
const [ayar, ekran] = EKRANLAR[location.hash.slice(1)] || [false, <div>ekran yok</div>];
createRoot(document.getElementById("root")).render(
  <div style={{ display: "flex", height: "100vh" }}>
    <div style={{ width: 236, flexShrink: 0, background: "#1f0d02" }} />
    <div data-ana="1" style={{ flex: 1, minWidth: 0, overflow: "auto", padding: 28 }}>
      {ayar ? <div style={{ display: "flex", gap: 20 }}><div style={{ width: 220, flexShrink: 0 }} /><div style={{ flex: 1, minWidth: 0 }}>{ekran}</div></div> : ekran}
    </div>
  </div>
);
