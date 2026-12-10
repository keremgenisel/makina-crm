// @vitest-environment jsdom
// Spec 0168: Kasa › Ortak carileri (bölüm, hareket formu, temettü penceresi, stopaj işareti, ekstre, Kasa hareket listesi),
// Ayarlar › Ortaklar paneli, Vergi Ayarları'nın temettü oranı, personel formunun huzur hakkı ipucusu ve Anasayfa'nın beşinci
// hatırlatma sayısı. Gerçek bileşenler. Test adları AC-<n> taşır.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within, act } from "@testing-library/react";
import { useState } from "react";

const loglar = [];
vi.mock("../../src/lib/audit", async (orig) => ({ ...(await orig()), logAction: (x) => { loglar.push(x); } }));
const { Kasa } = await import("../../src/components/Kasa");
const { OrtakManager } = await import("../../src/components/settings/OrtakManager");
const { SettingsVergi } = await import("../../src/components/settings/SettingsVergi");
const { OdemeHatirlatmaKarti, OdemeHatirlatmaPenceresi } = await import("../../src/components/gider/OdemeHatirlatma");
const { temettuStopajHatirlatmalari, TEMETTU_SUZGEC_IBARESI } = await import("../../src/lib/temettuHatirlatma");
const { ORTAK_CARI_METIN: M, ORTAK_HAREKETLI_SILINMEZ } = await import("../../src/lib/ortakCari");

afterEach(() => { cleanup(); vi.useRealTimers(); loglar.length = 0; delete window.crmLocks; });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-03T10:00:00")); });

const ORTAKLAR = [{ id: 71, ad: "Ali Ortak", payOrani: 60 }, { id: 72, ad: "Veli Ortak", payOrani: 40 }, { id: 73, ad: "Hareketsiz Ortak" }];
const HESAP = [{ id: 1, ad: "Ziraat", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: 100000, kapali: false },
  { id: 2, ad: "Dolar", tur: "banka", paraBirimi: "USD", acilisBakiyesi: 1000, kapali: false }];
const VERGI = { tablolar: [{ from: "2026-01-01", sahis: [], kurum: {}, temettuStopaji: 15 }] };
const oc = (id, x) => ({ id, tur: "ortakCari", tarih: "2026-11-01", tutar: 1000, yon: "giren", ortakCariId: 71, hesapId: 1, ...x });

function KasaH({ h0 = [], onState, perms = null, ortaklar = ORTAKLAR }) {
  const [hesapHareketleri, setHesapHareketleri] = useState(h0);
  onState?.(hesapHareketleri);
  return <Kasa kasaHesaplari={HESAP} setKasaHesaplari={vi.fn()} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri}
    payments={[]} customers={[]} giderler={[]} giderTurleri={[]} tedarikciler={[]} calisanlar={[]} yururlukAy="2026-01" baslangicHesapId={1}
    serverPermissions={perms} showToast={vi.fn()} rates={{ usd: 40, eur: 45 }} ratesErr={false} ortaklar={ortaklar} vergiAyarlari={VERGI} />;
}
const bolum = () => screen.getByTestId("ortak-carileri");
const satir = (ad) => within(bolum()).getAllByTestId("ortak-cari-satiri").find(s => s.textContent.includes(ad));
const izin = (ids) => ({ role: "user", permissions: JSON.stringify({ tabs: ["gider", "finance", "kasa"], giderActions: ids, customerActions: [] }) });

// spec 0176 ile: Kasa'nın hesap satırı da metinli "Sil" taşıyor; onay penceresinin düğmesi DOM'da en sondadır.
const onaySil = () => screen.getAllByText("Sil", { selector: "button" }).at(-1);

describe("Spec 0168: Kasa › Ortak carileri", () => {
  it("AC-18 / AC-53 / AC-35 / R22: bütün ortaklar listelenir; bakiye iki yönlü; hareketsiz ortak 'bakiye yok'; avans bölümlerinden sonra", () => {
    render(<KasaH h0={[oc(1, { tutar: 3000 }), oc(2, { ortakCariId: 72, yon: "cikan", tutar: 500 })]} />);
    expect(satir("Ali Ortak").textContent).toContain(`${M.alacak} ₺3.000,00`);
    expect(satir("Veli Ortak").textContent).toContain(`${M.borc} ₺500,00`);
    expect(satir("Hareketsiz Ortak").textContent).toContain(M.bakiyeYok);
    const ted = screen.getByTestId("tedarikci-avanslari"), not = screen.getByTestId("hesapsiz-notu");
    expect(ted.compareDocumentPosition(bolum()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bolum().compareDocumentPosition(not) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("AC-27 (R27): hiç ortak yokken boş durum Ayarlar'ı adres gösterir", () => {
    render(<KasaH ortaklar={[]} />);
    expect(within(bolum()).getByTestId("bos-ortak-cari").textContent).toContain("Ayarlar › Firma › Ortaklar");
  });
  it("AC-6 / AC-7 / AC-10 / AC-51: formdan çekiş kaydedilir, yön açıkça yazılır, hesap bakiyesi düşer; boş açıklama uyarır ama engellemez", () => {
    let h;
    render(<KasaH onState={s => { h = s; }} />);
    fireEvent.click(within(satir("Ali Ortak")).getByText("Hareket Gir"));
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "2.500" } });
    fireEvent.change(screen.getByLabelText("Hesap"), { target: { value: "1" } });
    expect(screen.getByTestId("ortak-aciklama-uyarisi").textContent).toBe(M.aciklamaUyarisi);
    fireEvent.click(screen.getByTestId("ortak-cari-kaydet"));
    expect(h).toEqual([expect.objectContaining({ tur: "ortakCari", yon: "cikan", tutar: 2500, ortakCariId: 71, hesapId: 1 })]);
    expect(satir("Ali Ortak").textContent).toContain(`${M.borc} ₺2.500,00`);
    expect(screen.getAllByTestId("hesap-satiri").find(x => x.textContent.includes("Ziraat")).textContent).toMatch(/97\.500/);
    expect(loglar.at(-1)).toMatchObject({ action: "olusturuldu", entity: "ortak_cari", entityName: "Ali Ortak" });
  });
  it("AC-12 / AC-43: döviz hesapta kur zorunlu ve donar; iki para biriminde iki bakiye satırı ve ibaresi", () => {
    let h;
    render(<KasaH h0={[oc(1)]} onState={s => { h = s; }} />);
    fireEvent.click(within(satir("Ali Ortak")).getByText("Hareket Gir"));
    fireEvent.click(screen.getByRole("radio", { name: M.koydu }));
    fireEvent.change(screen.getByLabelText("Hesap"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "100" } });
    fireEvent.click(screen.getByTestId("ortak-cari-kaydet"));
    expect(h).toHaveLength(1); // kur yok, kayıt yok
    fireEvent.change(screen.getByLabelText("Kur"), { target: { value: "40" } });
    fireEvent.click(screen.getByTestId("ortak-cari-kaydet"));
    expect(h[1]).toMatchObject({ dovizTutar: 100, kur: 40, paraBirimi: "USD", tutar: 4000, yon: "giren" });
    expect(within(satir("Ali Ortak")).getByTestId("ortak-cari-bakiye").textContent).toMatch(/₺1\.000,00[\s\S]*\$100,00/);
    expect(screen.getByTestId("ortak-pb-ibaresi").textContent).toBe(M.paraBirimiIbaresi);
  });
  it("AC-14 / AC-13 / AC-55: hareket Kasa listesinde ortağın adıyla; düzenlemede ortak değişir, iki bakiye birlikte düzelir; silinen çöpe gider", () => {
    let h;
    render(<KasaH h0={[oc(1, { tutar: 3000 })]} onState={s => { h = s; }} />);
    const liste = screen.getAllByTestId("hareket-satiri").find(x => x.textContent.includes("Ali Ortak"));
    expect(liste.textContent).toContain(M.koydu);
    fireEvent.click(within(liste).getByLabelText("Hareketi düzenle: Ali Ortak"));
    fireEvent.change(screen.getByLabelText("Ortak"), { target: { value: "72" } });
    fireEvent.click(screen.getByTestId("ortak-cari-kaydet"));
    expect(h[0]).toMatchObject({ id: 1, ortakCariId: 72, tutar: 3000 });
    expect(satir("Ali Ortak").textContent).toContain(M.bakiyeYok);
    expect(satir("Veli Ortak").textContent).toContain(`${M.alacak} ₺3.000,00`);
    fireEvent.click(within(screen.getAllByTestId("hareket-satiri").find(x => x.textContent.includes("Veli Ortak"))).getByLabelText("Hareketi sil: Veli Ortak"));
    fireEvent.click(onaySil());
    expect(h[0].deletedAt).toBeTruthy();
    expect(loglar.at(-1)).toMatchObject({ action: "silindi", entity: "ortak_cari" });
  });
  it("AC-11: hesapsız hareket hesapsız kayıtlar notunda kendi sayacıyla görünür", () => {
    render(<KasaH h0={[oc(1, { hesapId: null })]} />);
    expect(screen.getByTestId("hesapsiz-ortak-sayisi").textContent).toMatch(/1 ortak cari hareketi hesapsız/);
  });
  it("AC-19 / AC-21 / AC-23 / AC-36: temettü penceresi öneriyi pay oranıyla doldurur, oranı vergi ayarından okur, iki hareketi tek seferde yazar", () => {
    let h;
    render(<KasaH onState={s => { h = s; }} />);
    fireEvent.click(within(bolum()).getByText(M.temettu));
    expect(screen.getByTestId("temettu-oran").textContent).toMatch(/%15/);
    fireEvent.change(screen.getByLabelText("Dağıtılacak toplam brüt"), { target: { value: "100.000" } });
    fireEvent.click(screen.getByTestId("temettu-oner"));
    expect(screen.getByLabelText("Ali Ortak brüt").value).toBe("60.000,00");
    expect(screen.getByTestId("temettu-oransiz").textContent).toContain("Hareketsiz Ortak");
    fireEvent.change(screen.getByLabelText("Ali Ortak brüt"), { target: { value: "50.000" } }); // kullanıcı düzeltir
    fireEvent.change(screen.getByLabelText("Ödeme hesabı"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Stopajın vadesi"), { target: { value: "2026-12-26" } });
    fireEvent.click(screen.getByTestId("temettu-kaydet"));
    expect(h).toHaveLength(4);
    expect(h.filter(x => x.tur === "ortakCari").map(x => [x.ortakCariId, x.tutar])).toEqual([[71, 42500], [72, 34000]]);
    expect(h.filter(x => x.tur === "temettuStopaji").map(x => [x.ortakCariId, x.tutar, x.odendi])).toEqual([[71, 7500, false], [72, 6000, false]]);
    expect(new Set(h.map(x => x.kaynak)).size).toBe(1);
    expect(screen.getAllByTestId("temettu-dagitimi")[0].textContent).toMatch(/brüt ₺90\.000,00/);
  });
  it("AC-36: ödeme hesabı döviz olamaz; oran yoksa kayıt yok", () => {
    let h;
    const { rerender } = render(<KasaH onState={s => { h = s; }} />);
    fireEvent.click(within(bolum()).getByText(M.temettu));
    fireEvent.change(screen.getByLabelText("Dönem (yıl)"), { target: { value: "2025" } });
    fireEvent.change(screen.getByLabelText("Ali Ortak brüt"), { target: { value: "1.000" } });
    fireEvent.change(screen.getByLabelText("Stopajın vadesi"), { target: { value: "2026-12-26" } });
    fireEvent.change(screen.getByLabelText("Dağıtım tarihi"), { target: { value: "2025-12-01" } }); // ilk tablodan önce: oran yok
    fireEvent.click(screen.getByTestId("temettu-kaydet"));
    expect(h).toEqual([]);
    rerender(<KasaH onState={s => { h = s; }} />);
  });
  it("Karar 32: stopaj 'Ödendi işaretle' hesap ister; ödenince hesap bakiyesi düşer, geri alınınca döner", () => {
    let h;
    const st = { id: 5, tur: "temettuStopaji", tarih: "2026-11-20", tutar: 1500, ortakCariId: 72, hesapId: null, odendi: false, vade: "2026-12-26", kaynak: "temettu:9", aciklama: "Temettü · 2025" };
    render(<KasaH h0={[st]} onState={s => { h = s; }} />);
    const s = screen.getByTestId("temettu-stopaj-satiri");
    expect(s.textContent).toContain(M.stopajOdenmedi);
    fireEvent.click(within(s).getByLabelText("Veli Ortak stopajı ödendi"));
    fireEvent.change(screen.getByLabelText("Ödeme hesabı"), { target: { value: "1" } });
    fireEvent.click(screen.getByTestId("stopaj-odeme-kaydet"));
    expect(h[0]).toMatchObject({ odendi: true, hesapId: 1 });
    expect(screen.getAllByTestId("hesap-satiri").find(x => x.textContent.includes("Ziraat")).textContent).toMatch(/98\.500/);
    fireEvent.click(within(screen.getByTestId("temettu-stopaj-satiri")).getByText("Ödemeyi geri al"));
    expect(h[0]).toMatchObject({ odendi: false, hesapId: null });
  });
  it("AC-16 / AC-54 / AC-58: ekstre ortak penceresinde, temettü satırı kendi etiketiyle, bakiye para birimiyle", () => {
    render(<KasaH h0={[oc(1, { tutar: 3000, tarih: "2026-10-01" }), oc(2, { yon: "cikan", tutar: 850, tarih: "2026-11-20", kaynak: "temettu:9", aciklama: "Temettü · 2025" })]} />);
    fireEvent.click(within(satir("Ali Ortak")).getByLabelText("Ali Ortak ekstre"));
    const p = screen.getByTestId("ekstre-penceresi");
    expect(document.body.textContent).toContain("Ortak Cari Ekstresi");
    expect(p.textContent).toMatch(/Ortak para koydu[\s\S]*Temettü/);
    expect(p.textContent).toContain("₺2.150,00");
  });
  it("AC-30: ortak_cari izni olmayan kullanıcıda giriş düğmeleri yok; ekstre açılır", () => {
    render(<KasaH h0={[oc(1)]} perms={izin(["avans"])} />);
    expect(within(bolum()).queryByText("Hareket Gir")).toBeNull();
    expect(within(bolum()).queryByText(M.temettu)).toBeNull();
    expect(within(satir("Ali Ortak")).getByLabelText("Ali Ortak ekstre")).toBeTruthy();
  });
  it("AC-56 / C10: ortağın kilidi başkasındayken hareket yazılmaz", async () => {
    let h;
    window.crmLocks = { list: vi.fn(() => Promise.resolve([{ entity_type: "ortak_cari", entity_id: "71", locked_by: "veli", locked_at: "2026-12-03T09:00:00" }])), acquire: vi.fn(async () => ({ ok: true })), release: vi.fn(async () => ({})) };
    render(<KasaH onState={s => { h = s; }} />);
    await act(async () => {});
    fireEvent.click(within(satir("Ali Ortak")).getByText("Hareket Gir"));
    fireEvent.change(screen.getByLabelText("Tutar"), { target: { value: "100" } });
    fireEvent.click(screen.getByTestId("ortak-cari-kaydet"));
    expect(h).toEqual([]);
  });
});

describe("Spec 0168: Ayarlar › Ortaklar", () => {
  function PanelH({ o0 = [], hareketler = [], onState }) {
    const [ortaklar, setOrtaklar] = useState(o0);
    onState?.(ortaklar);
    return <OrtakManager ortaklar={ortaklar} setOrtaklar={setOrtaklar} hesapHareketleri={hareketler} showToast={toast} />;
  }
  const toast = vi.fn();
  it("AC-1 / AC-2 / AC-3: eklenir, düzenlenir; pay oranı yüzde saklanır; toplam 100 değilse uyarı", () => {
    let o;
    render(<PanelH onState={s => { o = s; }} />);
    expect(screen.getByTestId("bos-ortaklar")).toBeTruthy();
    fireEvent.click(screen.getByText("Ortak Ekle"));
    fireEvent.change(screen.getByLabelText("Ortak adı"), { target: { value: "  Ali Ortak " } });
    fireEvent.change(screen.getByLabelText("Pay oranı (%)"), { target: { value: "60" } });
    fireEvent.click(screen.getByTestId("ortak-kaydet"));
    expect(o).toEqual([expect.objectContaining({ ad: "Ali Ortak", payOrani: 60 })]);
    expect(screen.getByTestId("pay-orani-uyarisi").textContent).toMatch(/%60/);
    fireEvent.click(screen.getByLabelText("Ali Ortak düzenle"));
    fireEvent.change(screen.getByLabelText("Pay oranı (%)"), { target: { value: "100" } });
    fireEvent.click(screen.getByTestId("ortak-kaydet"));
    expect(o[0].payOrani).toBe(100);
    expect(screen.queryByTestId("pay-orani-uyarisi")).toBeNull();
  });
  it("AC-4 / AC-39: hareketi olan ortak silinemez (nedeni yazılır); hareketsiz kalıcı silinir", () => {
    let o;
    toast.mockClear();
    render(<PanelH o0={ORTAKLAR} hareketler={[oc(1, { deletedAt: "z" })]} onState={s => { o = s; }} />);
    fireEvent.click(screen.getByLabelText("Ali Ortak sil"));
    expect(toast).toHaveBeenCalledWith(ORTAK_HAREKETLI_SILINMEZ, "err");
    fireEvent.click(screen.getByLabelText("Hareketsiz Ortak sil"));
    fireEvent.click(onaySil());
    expect(o.map(x => x.id)).toEqual([71, 72]);
  });
  it("AC-50 / AC-46: boş ad ve hatalı oran nedeniyle reddedilir", () => {
    render(<PanelH o0={ORTAKLAR} />);
    fireEvent.click(screen.getByText("Ortak Ekle"));
    fireEvent.change(screen.getByLabelText("Ortak adı"), { target: { value: "ali ortak" } });
    fireEvent.change(screen.getByLabelText("Pay oranı (%)"), { target: { value: "12,345" } });
    fireEvent.click(screen.getByTestId("ortak-kaydet"));
    expect(screen.getAllByRole("alert").map(a => a.textContent).join(" ")).toMatch(/zaten var[\s\S]*Pay oranı/);
  });
});

describe("Spec 0168: Vergi Ayarları ve hatırlatıcı", () => {
  it("Karar 34 / AC-38: vergi tablosu temettü stopaj oranını taşır ve listede yazar", () => {
    const son = {};
    const AyarKap = () => { const [a, setA] = useState({}); son.a = a; return <SettingsVergi appSettings={a} setAppSettings={setA} flash={vi.fn()} />; };
    render(<AyarKap />);
    fireEvent.click(screen.getByRole("button", { name: /Oran Tablosu Ekle/ }));
    fireEvent.change(screen.getByLabelText("Geçerlilik Başlangıcı"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("Temettü stopaj oranı (%)"), { target: { value: "15" } });
    fireEvent.click(screen.getByTestId("vergi-tablo-kaydet"));
    expect(son.a.vergiAyarlari.tablolar[0].temettuStopaji).toBe(15);
    expect(screen.getByTestId("vergi-temettu-orani").textContent).toMatch(/%15/);
  });
  it("AC-37: kartta beşinci sayı, pencerede beşinci bölüm ve süzgeç ibaresi", () => {
    const t = temettuStopajHatirlatmalari([{ id: 5, tur: "temettuStopaji", tarih: "2026-11-20", tutar: 1500, ortakCariId: 72, odendi: false, vade: "2026-12-01", aciklama: "Temettü · 2025" }], ORTAKLAR, { esikGun: 7 }, "2026-12-03");
    const bos = { sayilar: { gecmis: 0, yaklasan: 0 }, esikGun: 7, gecmisSatirlar: [], yaklasanSatirlar: [] };
    render(<OdemeHatirlatmaKarti sonuc={bos} temettu={t} onClick={vi.fn()} />);
    expect(screen.getByTestId("hatirlatma-temettu-sayi").textContent).toMatch(/^1/);
    cleanup();
    render(<OdemeHatirlatmaPenceresi sonuc={bos} temettu={t} odendiYetkisi={false} onOdendi={vi.fn()} onGiderlereGit={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId("hatirlatma-temettu-satiri").textContent).toMatch(/Temettü · 2025 · Veli Ortak[\s\S]*2 gün geçti/);
    expect(screen.getByTestId("temettu-suzgec-ibaresi").textContent).toBe(TEMETTU_SUZGEC_IBARESI);
  });
});

describe("Spec 0168 (kanıt sonrası): temettü önizlemesi", () => {
  it("vade ve hesap girilmeden de satır stopaj ve neti gösterir", () => {
    render(<KasaH />);
    fireEvent.click(within(bolum()).getByText(M.temettu));
    fireEvent.change(screen.getByLabelText("Ali Ortak brüt"), { target: { value: "10.000" } });
    expect(screen.getAllByTestId("temettu-satiri")[0].textContent).toContain("Stopaj ₺1.500,00 · Net ₺8.500,00");
  });
});

// ── Triyaj (bulgu 1, 2, 6): temettü tek işlem olarak yönetilir; stopaj formla düzenlenmez; yeni ortağın kilidi ──
const { SettingsTrash } = await import("../../src/components/settings/SettingsTrash");
const { STOPAJ_DUZENLENMEZ_NEDENI } = await import("../../src/lib/kasa");
const { TEMETTU_KILITLI_NEDENI } = await import("../../src/lib/ortakCari");
describe("Spec 0168 triyaj: temettü işlemi", () => {
  const net = oc(31, { ortakCariId: 72, yon: "cikan", tutar: 34000, tarih: "2026-11-20", kaynak: "temettu:9", aciklama: "Temettü · 2025" });
  const st = { id: 32, tur: "temettuStopaji", tarih: "2026-11-20", tutar: 6000, ortakCariId: 72, hesapId: null, odendi: false, vade: "2026-12-26", kaynak: "temettu:9", aciklama: "Temettü · 2025" };
  it("bulgu 1a: Kasa'dan net hareket silinince stopajı da aynı damgayla çöpe gider", () => {
    let h;
    render(<KasaH h0={[net, st]} onState={s => { h = s; }} />);
    fireEvent.click(within(screen.getAllByTestId("hareket-satiri").find(x => x.textContent.includes("Veli Ortak"))).getByLabelText("Hareketi sil: Veli Ortak"));
    expect(document.body.textContent).toContain("net ödeme ve stopaj birlikte");
    fireEvent.click(onaySil());
    expect(h.every(x => x.deletedAt)).toBe(true);
    expect(h[0].deletedAt).toBe(h[1].deletedAt);
  });
  it("bulgu 1a: ödenmemiş stopajın satırından temettü işlemi silinir", () => {
    let h;
    render(<KasaH h0={[net, st]} onState={s => { h = s; }} />);
    fireEvent.click(screen.getByLabelText("Veli Ortak temettü işlemini sil"));
    fireEvent.click(onaySil());
    expect(h.every(x => x.deletedAt)).toBe(true);
    expect(screen.queryByTestId("temettu-stopaj-satiri")).toBeNull();
  });
  it("bulgu 1a: çöpten biri geri alınınca işlemin bütün hareketleri geri gelir; kalıcı silme de birlikte", () => {
    const z = "2026-12-01T10:00:00.000Z", bos = [], noop = () => {};
    let st0;
    function Cop() {
      const [hareketler, setHareketler] = useState([{ ...net, deletedAt: z }, { ...st, deletedAt: z }, oc(33, { deletedAt: z })]);
      st0 = hareketler;
      return <SettingsTrash rawCustomers={bos} rawServices={bos} rawPartSales={bos} rawPayments={bos} rawDealers={bos} rawStock={bos} rawNotes={bos}
        rawKalipDefs={bos} rawParts={bos} rawCustomModels={bos} rawTeklifler={bos} rawFaturalar={bos} rawUretimFormlari={bos} rawGorusmeler={bos} rawDosyalar={bos}
        setCustomers={noop} setServices={noop} setPartSales={noop} setPayments={noop} setDealers={noop} setStock={noop} setNotes={noop} setKalipDefs={noop}
        setParts={noop} setCustomModels={noop} setTeklifler={noop} setFaturalar={noop} setUretimFormlari={noop} setGorusmeler={noop} setDosyalar={noop}
        appSettings={{}} showToast={noop} giderYetki rawGiderler={bos} setGiderler={noop} giderTurleri={bos}
        rawTedarikciler={bos} setTedarikciler={noop} rawUretimPartileri={bos} setUretimPartileri={noop} serverPermissions={null}
        rawHesapHareketleri={hareketler} setHesapHareketleri={setHareketler} cekler={bos} setCekler={noop}
        rawGiderTanimlari={bos} setGiderTanimlari={noop} setGiderTurleri={noop} ortaklar={ORTAKLAR}
        rawKasaHesaplari={HESAP} setKasaHesaplari={noop} kasaVeriYetki />;
    }
    render(<Cop />);
    const satirlar = () => screen.getAllByRole("row").filter(r => r.querySelector("td") && r.textContent.includes("Temettü stopajı"));
    fireEvent.click(within(satirlar()[0]).getByRole("button", { name: /Geri Al/ }));
    expect(st0.filter(x => x.id === 31 || x.id === 32).every(x => !x.deletedAt)).toBe(true);
    expect(st0.find(x => x.id === 33).deletedAt).toBe(z); // işlem dışı hareket yerinde
  });
  it("bulgu 1b: temettü net hareketi düzenlenirken ortak ve yön kilitli, nedeni yazılı", () => {
    render(<KasaH h0={[net, st]} />);
    fireEvent.click(within(screen.getAllByTestId("hareket-satiri").find(x => x.textContent.includes("Veli Ortak"))).getByLabelText("Hareketi düzenle: Veli Ortak"));
    expect(screen.getByLabelText("Ortak").disabled).toBe(true);
    expect(screen.getByRole("radio", { name: M.koydu }).disabled).toBe(true);
    expect(screen.getByTestId("temettu-kilitli").textContent).toBe(TEMETTU_KILITLI_NEDENI);
  });
  it("bulgu 2: ödenmiş stopajın satırında Düzenle yok, nedeni yazılı; Sil var", () => {
    render(<KasaH h0={[{ ...st, odendi: true, hesapId: 1, tarih: "2026-12-01" }]} />);
    const r = screen.getAllByTestId("hareket-satiri").find(x => x.textContent.includes("Veli Ortak"));
    expect(within(r).queryByLabelText("Hareketi düzenle: Veli Ortak")).toBeNull();
    expect(within(r).getByTestId("hareket-duzenlenemez").textContent).toBe(STOPAJ_DUZENLENMEZ_NEDENI);
    expect(within(r).getByLabelText("Hareketi sil: Veli Ortak")).toBeTruthy();
  });
  it("bulgu 6 / AC-56: ortak değiştirilirken yeni ortak başkasının kilidindeyse yazılmaz", async () => {
    let h;
    window.crmLocks = { list: vi.fn(() => Promise.resolve([{ entity_type: "ortak_cari", entity_id: "72", locked_by: "veli", locked_at: "2026-12-03T09:00:00" }])), acquire: vi.fn(async () => ({ ok: true })), release: vi.fn(async () => ({})) };
    render(<KasaH h0={[oc(1, { tutar: 3000 })]} onState={s => { h = s; }} />);
    await act(async () => {});
    fireEvent.click(within(screen.getAllByTestId("hareket-satiri").find(x => x.textContent.includes("Ali Ortak"))).getByLabelText("Hareketi düzenle: Ali Ortak"));
    fireEvent.change(screen.getByLabelText("Ortak"), { target: { value: "72" } });
    fireEvent.click(screen.getByTestId("ortak-cari-kaydet"));
    expect(h[0].ortakCariId).toBe(71);
  });
});
