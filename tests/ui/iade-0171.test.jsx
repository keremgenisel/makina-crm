// @vitest-environment jsdom
// Spec 0171: müşteri detayında satıştan iade (form, zaman çizelgesi, silme, geri ödeme), liste pili, Çöp Kutusu.
// Gerçek Customers (düzenek tests/ui/kalip-durumlari-0146.test.jsx'ten); güncelleyiciler hemen çalışır.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, fireEvent, screen, cleanup, within } from "@testing-library/react";
import { Customers } from "../../src/components/Customers";
import { SettingsTrash } from "../../src/components/settings/SettingsTrash";
import { Kasa } from "../../src/components/Kasa";
import { Finance } from "../../src/components/Finance";
import { IADE_BAGSIZ_NEDENI } from "../../src/lib/kasa";
import { ALTUNMAK_MODELS } from "../../src/lib/constants";
import { IADE_METIN, IADE_ODEME_TUR } from "../../src/lib/iade";
import { IADE_STOK_NOTU } from "../../src/lib/makinaDonusu";

afterEach(() => { cleanup(); delete window.crmLocks; vi.useRealTimers(); });

const M0 = ALTUNMAK_MODELS[0].model;
const SATIS = { id: 811, name: "İade AŞ", model: M0, serialNo: "S-811", installDate: "2026-04-02", warrantyEnd: "2028-04-02", currency: "TRY",
  faturali: "Faturalı Yurtiçi", faturaBedeli: 90000, fabrikaSatisBedeli: 100000, kalanBorc: 78000, satisYapan: "Altuntaş Makina", partiId: 801, sourceStockId: 702 };
const ODEME = { id: 7201, customerId: 811, tarih: "2026-04-05", tutar: 30000, currency: "TRY", yontem: "Havale", hesapId: 51 };
const HESAP = { id: 51, ad: "Banka", tur: "banka", paraBirimi: "TRY" };

function kur({ customers = [SATIS], iadeler = [], hareketler = [], serverPermissions, kasa = true, stock = [] } = {}) {
  const showToast = vi.fn();
  const durum = { customers, stock, partStockLog: [{ id: 1, partId: 50, miktar: -3, tip: "makina_uretimi", referansId: 702, tarih: "2026-02-10", notlar: M0 }],
    services: [], partSales: [], payments: [ODEME], partStock: [], iadeler, hareketler };
  const uygula = (k, u) => { durum[k] = typeof u === "function" ? u(durum[k]) : u; };
  const s = (k) => vi.fn((u) => uygula(k, u));
  const setters = { setCustomers: s("customers"), setStock: s("stock"), setPartStockLog: s("partStockLog"), setServices: s("services"),
    setPartSales: s("partSales"), setPayments: s("payments"), setPartStock: s("partStock"), setIadeler: s("iadeler") };
  const setHareketler = s("hareketler");
  const ek = serverPermissions !== undefined ? { serverPermissions } : {};
  const ciz = () => (
    <Customers customers={durum.customers.filter(c => !c.deletedAt)} stock={durum.stock.filter(x => !x.deletedAt)} partStockLog={durum.partStockLog}
      services={[]} partSales={[]} payments={durum.payments} partStock={[]} giderYetki={false} uretimPartileri={[]} rates={{ usd: 41.5, eur: 45.25 }}
      showToast={showToast} kalipDefs={[]} iadeler={durum.iadeler.filter(i => !i.deletedAt)} iadeHareketleri={durum.hareketler.filter(m => !m.deletedAt)}
      iadeKasa={kasa ? { hesaplar: [HESAP], setHareketler } : null} {...ek} {...setters} />
  );
  const u = render(ciz());
  return { durum, setters, showToast, rerender: () => u.rerender(ciz()) };
}
const detayAc = (ad) => fireEvent.click(screen.getAllByText(ad)[0]);
const izin = (ids) => ({ role: "user", permissions: JSON.stringify({ customerActions: ids }) });

describe("Spec 0171 ekran A: iade formu ve kayıt", () => {
  it("AC-1 / AC-5 / AC-7 / AC-16 / AC-44: İade Et formu tutarı salt okunur gösterir, adet alanı yok; kayıt nedeni ve açıklamayı, dönen stok satırını ve bağlı kütüğü yazar, satışa dokunmaz", () => {
    const k = kur();
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-et"));
    const f = screen.getByTestId("iade-formu");
    expect(within(f).getByTestId("iade-tutarlari").textContent).toMatch(/100\.000,00 ₺/);
    expect(within(f).queryByLabelText("İade tutarı")).toBeNull();
    expect(within(f).queryByLabelText(/adet/i)).toBeNull(); // AC-44
    fireEvent.change(within(f).getByLabelText("İade tarihi"), { target: { value: "2026-09-15" } });
    fireEvent.change(within(f).getByLabelText("İade nedeni"), { target: { value: "Arızalı teslim" } });
    fireEvent.change(within(f).getByLabelText("İade açıklaması"), { target: { value: "  Müşteri geri gönderdi  " } });
    fireEvent.click(screen.getByTestId("iade-kaydet"));
    expect(k.durum.iadeler).toHaveLength(1);
    const i = k.durum.iadeler[0];
    expect(i).toMatchObject({ satisTur: "makina", satisId: 811, tarih: "2026-09-15", neden: "Arızalı teslim", aciklama: "Müşteri geri gönderdi", paraBirimi: "TRY" });
    expect(i.donmus.netTutar).toBe(100000);
    expect(k.durum.stock[0]).toMatchObject({ model: M0, serialNo: "S-811", iadeId: i.id, note: IADE_STOK_NOTU, partiId: 801 });
    expect(k.durum.partStockLog[0].referansId).toBe(k.durum.stock[0].id);
    expect(k.setters.setCustomers).not.toHaveBeenCalled();
  });
  it("AC-45: gelecek tarihli iade kaydedilmez; neden alanın altında", () => {
    const k = kur();
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-et"));
    fireEvent.change(screen.getByLabelText("İade tarihi"), { target: { value: "2099-01-01" } });
    fireEvent.click(screen.getByTestId("iade-kaydet"));
    expect(k.durum.iadeler).toHaveLength(0);
    expect(screen.getByText(IADE_METIN.gelecek)).toBeTruthy();
  });
  it("AC-53 / AC-4: iade izni yoksa ya da satışın iadesi varsa düğme yok", () => {
    kur({ serverPermissions: izin(["cust_edit"]) });
    detayAc("İade AŞ");
    expect(screen.queryByTestId("iade-et")).toBeNull();
    cleanup();
    kur({ iadeler: [{ id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", paraBirimi: "TRY", donmus: { netTutar: 100000, bizKdv: 18000, ciro: 108000 } }] });
    detayAc("İade AŞ");
    expect(screen.queryByTestId("iade-et")).toBeNull();
    expect(screen.getByTestId("iade-olayi")).toBeTruthy();
  });
  it("AC-24: geri ödeme formdan; hesap ve sınırla, hareket iadeye bağlı yazılır", () => {
    const k = kur();
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-et"));
    fireEvent.change(screen.getByLabelText("İade tarihi"), { target: { value: "2026-09-15" } });
    fireEvent.click(screen.getByLabelText("Geri ödeme kaydet"));
    fireEvent.change(screen.getByLabelText("Geri ödeme hesabı"), { target: { value: "51" } });
    fireEvent.click(screen.getByTestId("iade-kaydet"));
    expect(k.durum.hareketler).toHaveLength(1);
    expect(k.durum.hareketler[0]).toMatchObject({ tur: IADE_ODEME_TUR, hesapId: 51, tutar: 30000, iadeId: k.durum.iadeler[0].id });
  });
  it("Karar 40: Kasa yetkisi yoksa geri ödeme bölümü çizilmez", () => {
    kur({ kasa: false });
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-et"));
    expect(screen.queryByTestId("iade-geri-odeme-bolumu")).toBeNull();
  });
});

describe("Spec 0171 ekran B: silme (R19, R25, Karar 38)", () => {
  const IADE = { id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", paraBirimi: "TRY", donmus: { netTutar: 100000, bizKdv: 18000, ciro: 108000 } };
  const DONEN = { id: 7998, model: M0, serialNo: "S-811", iadeId: 9001 };
  const GERI = { id: 1, tur: IADE_ODEME_TUR, iadeId: 9001, hesapId: 51, tutar: 5000, tarih: "2026-09-16" };
  it("AC-20 / AC-26: geri ödemeyi bırak seçilirse hareket kalır, bağı düşer; iade çöpe, stok satırı çıkar", () => {
    const k = kur({ iadeler: [IADE], stock: [DONEN], hareketler: [GERI] });
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-sil"));
    fireEvent.click(screen.getByLabelText(new RegExp(IADE_METIN.silGeriOdemeyiBirak)));
    fireEvent.click(screen.getByTestId("iade-sil-onayla"));
    expect(k.durum.iadeler[0].deletedAt).toBeTruthy();
    expect(k.durum.stock.find(s => s.id === 7998)).toBeUndefined();
    expect(k.durum.hareketler[0].deletedAt).toBeUndefined();
    expect(k.durum.hareketler[0].iadeId).toBeUndefined();
    expect(k.durum.hareketler[0].aciklama).toContain(IADE_METIN.birakNotu);
  });
  it("R25 varsayılan: geri ödeme de çöpe gider", () => {
    const k = kur({ iadeler: [IADE], stock: [DONEN], hareketler: [GERI] });
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-sil"));
    fireEvent.click(screen.getByTestId("iade-sil-onayla"));
    expect(k.durum.hareketler[0].deletedAt).toBeTruthy();
  });
  it("Karar 38: dönen satır stokta değilse iade silinmez", () => {
    const k = kur({ iadeler: [IADE], stock: [] });
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-sil"));
    fireEvent.click(screen.getByTestId("iade-sil-onayla"));
    expect(k.durum.iadeler[0].deletedAt).toBeUndefined();
    expect(k.showToast).toHaveBeenCalledWith(IADE_METIN.donusYok, "err");
  });
  it("R25 (triyaj M16): geri ödemesi olan iade Kasa yetkisi olmadan silinmez; pencere açılmaz, neden söylenir", () => {
    const k = kur({ iadeler: [IADE], stock: [DONEN], hareketler: [GERI], kasa: false });
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-sil"));
    expect(screen.queryByTestId("iade-sil-onayla")).toBeNull();
    expect(k.showToast).toHaveBeenCalledWith(expect.stringMatching(/geri ödemesi var/), "err");
    expect(k.durum.iadeler[0].deletedAt).toBeUndefined();
    cleanup();
    // Geri ödemesi olmayan iade Kasa'sız da silinir.
    const k2 = kur({ iadeler: [IADE], stock: [DONEN], kasa: false });
    detayAc("İade AŞ");
    fireEvent.click(screen.getByTestId("iade-sil"));
    fireEvent.click(screen.getByTestId("iade-sil-onayla"));
    expect(k2.durum.iadeler[0].deletedAt).toBeTruthy();
  });
});

describe("Spec 0171 ekran D: müşteri silme kaskadı (C13, AC-49, Karar 39)", () => {
  const IADE = { id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", paraBirimi: "TRY", donmus: { netTutar: 100000, bizKdv: 18000, ciro: 108000 } };
  const DONEN = { id: 7998, model: M0, serialNo: "S-811", iadeId: 9001 };
  const sil = () => {
    const satir = screen.getAllByText("İade AŞ")[0].closest("tr");
    const d = within(satir).getAllByRole("button");
    fireEvent.click(d[d.length - 1]);
  };
  it("AC-49: müşteri silinince iadesi aynı damgayla çöpe gider; onay iadeyi sayar; makina ikinci kez stoğa dönmez (Karar 39)", () => {
    const k = kur({ iadeler: [IADE, { ...IADE, id: 9002, satisId: 999 }], stock: [DONEN] });
    sil();
    expect(screen.getByText(/Çöp Kutusu'na taşınacak/).textContent).toContain("1 satıştan iade kaydı");
    fireEvent.click(screen.getByText("Evet, Sil"));
    const ts = k.durum.customers[0].deletedAt;
    expect(ts).toBeTruthy();
    expect(k.durum.iadeler.find(i => i.id === 9001).deletedAt).toBe(ts);
    expect(k.durum.iadeler.find(i => i.id === 9002).deletedAt).toBeUndefined();
    expect(k.durum.stock).toEqual([DONEN]);
  });
  it("Karar 39 (triyaj M19): iadeli makinanın dönen satırı stokta olmasa da (yeniden satıldı) silme makinayı ikinci kez döndürmez", () => {
    const k = kur({ iadeler: [IADE], stock: [] });
    sil();
    fireEvent.click(screen.getByText("Evet, Sil"));
    expect(k.durum.customers[0].deletedAt).toBeTruthy();
    expect(k.durum.stock).toEqual([]);
  });
  it("Karar 39 karşı durum: iadesiz müşteri silinince makina stoğa döner", () => {
    const k = kur();
    sil();
    fireEvent.click(screen.getByText("Evet, Sil"));
    expect(k.durum.stock).toHaveLength(1);
    expect(k.durum.iadeler).toEqual([]);
  });
});

describe("Spec 0171 ekran C: liste ve Çöp Kutusu", () => {
  it("AC-54 / AC-21: liste İADE EDİLDİ pili; borç iadeyle", () => {
    kur({ iadeler: [{ id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", paraBirimi: "TRY", donmus: { netTutar: 100000, ciro: 108000 } }] });
    expect(screen.getByText("İADE EDİLDİ")).toBeTruthy();
    expect(screen.queryByText("ÖDEME BEKLİYOR")).toBeNull();
  });
  it("AC-6 / AC-48: çöpteki iade satırı geri alınınca makina yeniden stoğa döner; aynı satışın canlı iadesi varsa reddedilir", () => {
    const d = { iadeler: [{ id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", deletedAt: "2026-09-20T00:00:00Z", donmus: {} }], stock: [] };
    const setIadeler = vi.fn(u => { d.iadeler = u(d.iadeler); }), setStock = vi.fn(u => { d.stock = u(d.stock); });
    const bos = [], noop = () => {};
    render(<SettingsTrash rawCustomers={[SATIS]} rawServices={bos} rawPartSales={bos} rawPayments={bos} rawDealers={bos} rawStock={bos} rawNotes={bos}
      rawKalipDefs={bos} rawParts={bos} rawCustomModels={bos} rawTeklifler={bos} rawFaturalar={bos} rawUretimFormlari={bos} rawGorusmeler={bos} rawDosyalar={bos}
      setCustomers={noop} setServices={noop} setPartSales={noop} setPayments={noop} setDealers={noop} setStock={setStock} setNotes={noop} setKalipDefs={noop}
      setParts={noop} setCustomModels={noop} setTeklifler={noop} setFaturalar={noop} setUretimFormlari={noop} setGorusmeler={noop} setDosyalar={noop}
      appSettings={{}} showToast={noop} serverPermissions={null} rawIadeler={d.iadeler} setIadeler={setIadeler} setPartStockLog={noop} partStockLog={bos} />);
    expect(document.body.textContent).toMatch(/İade AŞ · .* · 15\/09\/2026/);
    fireEvent.click(screen.getAllByRole("button", { name: /Geri Al/ })[0]);
    expect(d.iadeler[0].deletedAt).toBeUndefined();
    expect(d.stock[0]).toMatchObject({ iadeId: 9001, serialNo: "S-811" });
  });
  const cop = (o) => {
    const d = { customers: [SATIS], stock: [], ...o };
    const setIadeler = vi.fn(u => { d.iadeler = u(d.iadeler); }), setStock = vi.fn(u => { d.stock = u(d.stock); });
    const setCustomers = vi.fn(u => { d.customers = u(d.customers); });
    const showToast = vi.fn();
    const bos = [], noop = () => {};
    render(<SettingsTrash rawCustomers={d.customers} rawServices={bos} rawPartSales={bos} rawPayments={bos} rawDealers={bos} rawStock={d.stock} rawNotes={bos}
      rawKalipDefs={bos} rawParts={bos} rawCustomModels={bos} rawTeklifler={bos} rawFaturalar={bos} rawUretimFormlari={bos} rawGorusmeler={bos} rawDosyalar={bos}
      setCustomers={setCustomers} setServices={noop} setPartSales={noop} setPayments={noop} setDealers={noop} setStock={setStock} setNotes={noop} setKalipDefs={noop}
      setParts={noop} setCustomModels={noop} setTeklifler={noop} setFaturalar={noop} setUretimFormlari={noop} setGorusmeler={noop} setDosyalar={noop}
      appSettings={{}} showToast={showToast} serverPermissions={null} rawIadeler={d.iadeler} setIadeler={setIadeler} setPartStockLog={noop} partStockLog={[]} />);
    return { d, showToast, setStock };
  };
  it("AC-6 / AC-48 / AC-4 (triyaj M17): aynı satışın canlı iadesi varken çöpteki ikinci iade geri alınmaz", () => {
    const { d, showToast, setStock } = cop({ iadeler: [
      { id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", deletedAt: "2026-09-20T00:00:00Z", donmus: {} },
      { id: 9002, satisTur: "makina", satisId: 811, tarih: "2026-10-01", donmus: {} }] });
    fireEvent.click(screen.getAllByRole("button", { name: /Geri Al/ })[0]);
    expect(showToast).toHaveBeenCalledWith(IADE_METIN.zatenVar, "err");
    expect(d.iadeler.find(i => i.id === 9001).deletedAt).toBeTruthy();
    expect(setStock).not.toHaveBeenCalled();
  });
  it("AC-49: çöpteki müşteri geri alınınca aynı damgalı iadesi de döner; kalıcı silinince o da silinir", () => {
    const TS = "2026-11-01T00:00:00.000Z";
    const veri = () => ({ customers: [{ ...SATIS, deletedAt: TS }], iadeler: [
      { id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", deletedAt: TS, donmus: {} },
      { id: 9002, satisTur: "makina", satisId: 811, tarih: "2026-08-15", deletedAt: "2026-10-01T00:00:00.000Z", donmus: {} }] });
    const a = cop(veri());
    const satir = screen.getAllByText("İade AŞ").map(e => e.closest("tr")).find(tr => tr && /Müşteri/.test(tr.textContent));
    fireEvent.click(within(satir).getByRole("button", { name: /Geri Al/ }));
    expect(a.d.customers[0].deletedAt).toBeUndefined();
    expect(a.d.iadeler.find(i => i.id === 9001).deletedAt).toBeUndefined();
    expect(a.d.iadeler.find(i => i.id === 9002).deletedAt).toBeTruthy(); // ayrı silinmiş iade dönmez
    cleanup();
    const b = cop(veri());
    const satir2 = screen.getAllByText("İade AŞ").map(e => e.closest("tr")).find(tr => tr && /Müşteri/.test(tr.textContent));
    fireEvent.click(within(satir2).getByRole("button", { name: /Kalıcı Sil/ }));
    const onay = screen.queryByText(/Evet|Kalıcı olarak sil/);
    if (onay && onay.tagName === "BUTTON") fireEvent.click(onay);
    expect(b.d.iadeler.map(i => i.id)).toEqual([9002]);
  });
});

describe("Spec 0171 ekran E: Kasa'da geri ödeme satırı (triyaj bulgu 4, 6)", () => {
  it("R25: bağı düşmüş geri ödemede Düzenle yok, neden yazılır; iadesi duran ama satışı silinmiş satır 'Satışı silinmiş' der", () => {
    const iadeler = [{ id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-09-15", paraBirimi: "TRY", donmus: { netTutar: 100000, ciro: 108000 } },
      { id: 9002, satisTur: "makina", satisId: 999, tarih: "2026-09-15", paraBirimi: "TRY", donmus: { netTutar: 1, ciro: 1 } }];
    const hareketler = [
      { id: 1, tur: IADE_ODEME_TUR, iadeId: 9001, hesapId: 51, tutar: 100, tarih: "2026-09-16" },
      { id: 2, tur: IADE_ODEME_TUR, hesapId: 51, tutar: 200, tarih: "2026-09-17", aciklama: IADE_METIN.birakNotu },
      { id: 3, tur: IADE_ODEME_TUR, iadeId: 9002, hesapId: 51, tutar: 300, tarih: "2026-09-18" }];
    render(<Kasa kasaHesaplari={[{ ...HESAP, acilisBakiyesi: 0, kapali: false }]} setKasaHesaplari={vi.fn()} hesapHareketleri={hareketler} setHesapHareketleri={vi.fn()}
      payments={[]} customers={[SATIS]} giderler={[]} giderTurleri={[]} tedarikciler={[]} calisanlar={[]} cekler={[]} setCekler={vi.fn()} iadeler={iadeler}
      giderAyarlari={{ hatirlatmaEsikGun: 7, denemeDonemiBitis: "" }} showToast={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Hareketi düzenle: İade AŞ/ })).toBeTruthy();
    expect(screen.getAllByText(IADE_BAGSIZ_NEDENI).length).toBe(1);
    expect(document.body.textContent).toContain("Satışı silinmiş");
    expect(document.body.textContent).toContain("Silinmiş iade");
    expect(screen.queryByRole("button", { name: /Hareketi düzenle: Silinmiş iade/ })).toBeNull();
  });
});

describe("Spec 0171 ekran F: Finans (Karar 43)", () => {
  it("Karar 43 (triyaj M13): Ödenmesi Muhtemel KDV dönemdeki iadenin KDV'sini düşer", () => {
    const c = { ...SATIS, installDate: "2026-11-02" };
    const kart = (iadeler) => {
      render(<Finance customers={[c]} services={[]} dealers={[]} partSales={[]} yedekParcaSatislar={[]} factory={{ name: "Altuntaş Makina" }} rates={{}}
        payments={[]} teklifler={[]} serverPermissions={null} iadeler={iadeler} />);
      const gizli = screen.queryByTitle("Tutarları göster");
      if (gizli) fireEvent.click(gizli);
      const t = screen.getByText("Ödenmesi Muhtemel KDV").parentElement.textContent;
      cleanup();
      return t;
    };
    const once = kart([]);
    const sonra = kart([{ id: 9001, satisTur: "makina", satisId: 811, tarih: "2026-12-01", paraBirimi: "TRY", donmus: { netTutar: 100000, bizKdv: 18000, toplamKdv: 18000, ciro: 108000 } }]);
    expect(once).toMatch(/Ödenmesi Muhtemel KDV₺18\.000/);
    expect(sonra).toMatch(/Ödenmesi Muhtemel KDV₺0/);
  });
});
