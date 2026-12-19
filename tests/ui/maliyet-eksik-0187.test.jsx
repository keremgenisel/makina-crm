// @vitest-environment jsdom
// Spec 0187: ekranlar. Model Maliyetleri'nin özet ve döküm satırı (A, B), model formunun ölü kit satırı rozeti ve toplu kaldırma (C,
// gerçek Settings, App gibi bağlanır: panele canlı parça dizisi), parça kartının setin eksik ibaresi (R4/5) ve parça çöpe atılınca
// kitlerin değişmemesi (AC-21, R11).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { useState } from "react";
import { ModelMaliyetleri, URETIM_METIN } from "../../src/components/maliyet/ModelMaliyetleri";
import { Settings } from "../../src/components/Settings";
import { modelMaliyetleri } from "../../src/lib/makinaStandartMaliyet";
import { KIT_OLU_ROZETI, kitOluKaldirMetni } from "../../src/components/ModelsManager";
import { KATALOG, PARCALAR, CANLI, MALZEMELER, SILINMIS, MALIYETSIZ, KARISIK, TAM } from "../fixtures/0187-veri.js";

vi.mock("../../src/lib/audit", async (orig) => ({ ...(await orig()), logAction: () => {} }));
afterEach(() => { cleanup(); delete window.crmLocks; });

describe("Spec 0187 A/B: Model Maliyetleri", () => {
  const ciz = () => render(<ModelMaliyetleri pay={{ payK: 1000, durum: "ayarsiz" }} gercek={null} canDo={() => true} baskasiKilitli={() => false} showToast={vi.fn()}
    modeller={modelMaliyetleri(KATALOG, 1000)} />);
  const satir = (m) => screen.getByTestId(`model-satiri-${m}`);
  const ac = (m) => fireEvent.click(within(satir(m)).getAllByRole("button")[0]);
  it("AC-1 / AC-2 / AC-3 / R3: özet satırı nedeni ayırır; testid aynı, eksiksiz modelde yok", () => {
    ciz();
    expect(within(satir("AK_SIL")).getByTestId("eksik-isareti").textContent).toBe("eksik · 3 parça silinmiş ya da yok");
    expect(within(satir("AK_MAL")).getByTestId("eksik-isareti").textContent).toBe("eksik · 9 parçanın maliyeti yok");
    expect(within(satir("AK_KAR")).getByTestId("eksik-isareti").textContent).toBe("eksik · 2 parça silinmiş ya da yok · 2 parçanın maliyeti yok");
    expect(within(satir("AK_TAM")).queryByTestId("eksik-isareti")).toBeNull();
    expect(within(satir("AK_SIL")).getByTestId("eksik-isareti").style.color).toBe("var(--warnTx, #854d0e)");
  });
  it("AC-13 / AC-14 / AC-29: döküm satırları nedeni yazar; adsız ölü satırda kimlik", () => {
    ciz();
    ac("AK_MAL");
    const nedenler = within(screen.getByTestId("dokum-AK_MAL")).getAllByTestId("dokum-neden").map(e => e.textContent);
    expect(nedenler).toEqual(["maliyeti girilmedi", "malzeme: malzeme bulunamadı ya da çöpte", nedenler[2], "alım / işlem kalemi: kuru girilmemiş",
      "maliyet kalemi eski biçimde, yeniden girilmeli", "maliyet dövizde, kuru girilmemiş", "maliyeti girilmedi", "2 bileşeni silinmiş ya da yok", "2 bileşeninin maliyeti yok"]);
    expect(nedenler[2]).toMatch(/^malzeme: /);
    cleanup(); ciz(); ac("AK_SIL");
    const d = screen.getByTestId("dokum-AK_SIL");
    expect(within(d).getAllByTestId("dokum-neden").map(e => e.textContent)).toEqual(Array(3).fill(URETIM_METIN.parcaYok));
    expect(d.textContent).toContain("#889");
  });
  it("AC-15: nedenDetay taşımayan satır bugünkü metni yazar", () => {
    const m = modelMaliyetleri(KATALOG, 1000);
    const mal = m.find(x => x.model === "AK_MAL");
    mal.kit = mal.kit.map(({ nedenDetay, ...r }) => r);
    render(<ModelMaliyetleri pay={{ payK: 1000, durum: "ayarsiz" }} gercek={null} canDo={() => true} baskasiKilitli={() => false} showToast={vi.fn()} modeller={m} />);
    ac("AK_MAL");
    expect(within(screen.getByTestId("dokum-AK_MAL")).getAllByTestId("dokum-neden").every(e => e.textContent === "maliyeti girilmedi")).toBe(true);
  });
});

const BASE = { customers: [], services: [], dealers: [], stock: [], setStock: vi.fn(), setCustomers: vi.fn(), setServices: vi.fn(), setDealers: vi.fn(),
  version: "3.70.0", appSettings: {}, setAppSettings: vi.fn(), factory: { name: "Altuntaş" }, setFactory: vi.fn(), kalipDefs: [], setKalipDefs: vi.fn(),
  calisanlar: [], setCalisanlar: vi.fn(), partTypeDefs: [], setPartTypeDefs: vi.fn(), onInitialTabConsumed: vi.fn(), aktifKullanici: "kerem" };

describe("Spec 0187 C: model formunda ölü kit satırı (R8–R10)", () => {
  // Düşen satır (R9, Ölçüm I): ölü kimlik + adı canlı ve kitte kimlikle duran parçanın adı.
  const MODEL = { model: "AK_FORM", defaultParcalar: [
    { partId: "1", ad: "Elle parça", miktar: 2 }, { partId: "3", ad: "Çöpteki parça", miktar: 1 }, { partId: "777", ad: "Elle parça", miktar: 4 },
    { partId: "889", ad: "", miktar: 1 }, { partId: "4", ad: "Malzemeli", miktar: 3 }] };
  let kayit;
  const K = ({ parts = CANLI }) => {
    const [std, setStd] = useState([structuredClone(MODEL)]);
    kayit = std;
    return <Settings {...BASE} initialTab="models" parts={parts} setParts={vi.fn()} standardModels={std} setStandardModels={setStd} customModels={[]} setCustomModels={vi.fn()} rawParts={PARCALAR} rawCustomModels={[]} />;
  };
  const duzenle = () => fireEvent.click(within(screen.getByText("AK_FORM").closest("tr")).getByTitle("Düzenle"));
  it("AC-17: rozet iki hâlde (çözülemeyen ve düşen satır), canlı satırda yok; adsız satır kimliğiyle", () => {
    render(<K />); duzenle();
    const rozetli = screen.getAllByTestId("kit-olu-rozeti").map(e => e.parentElement.textContent.replace(KIT_OLU_ROZETI, ""));
    expect(rozetli).toEqual(["Çöpteki parça", "Elle parça", "#889"]);
    expect(screen.getAllByTestId("kit-olu-rozeti").every(e => e.textContent === "silinmiş ya da yok")).toBe(true);
  });
  it("AC-18 / AC-19: düğme iki hâli sayar, yalnız ölü satırları düşürür, canlıların adedi aynen; Kaydet yazar", () => {
    render(<K />); duzenle();
    fireEvent.click(screen.getByRole("button", { name: kitOluKaldirMetni(3) }));
    expect(screen.queryByTestId("kit-olu-rozeti")).toBeNull();
    expect(screen.queryByTestId("kit-olu-kaldir")).toBeNull();
    expect(kayit[0].defaultParcalar).toHaveLength(5); // form durumu, kayıt henüz değişmedi
    fireEvent.click(screen.getByRole("button", { name: /Kaydet/ }));
    expect(kayit[0].defaultParcalar.map(r => [r.partId, r.miktar])).toEqual([["1", 2], ["4", 3]]);
  });
  it("AC-20: düğmeden sonra Vazgeç kaydı değiştirmez", () => {
    render(<K />); duzenle();
    fireEvent.click(screen.getByTestId("kit-olu-kaldir"));
    fireEvent.click(screen.getByRole("button", { name: /Vazgeç|İptal/ }));
    expect(kayit[0]).toEqual(MODEL);
  });
  it("AC-18: ölü satır yokken düğme çizilmez; plan turu Karar 18: katalog boşken de kit bölümü ölü satırlarla görünür", () => {
    render(<Settings {...BASE} initialTab="models" parts={CANLI} setParts={vi.fn()} standardModels={[TAM]} setStandardModels={vi.fn()} customModels={[]} setCustomModels={vi.fn()} rawParts={PARCALAR} rawCustomModels={[]} />);
    fireEvent.click(within(screen.getByText("AK_TAM").closest("tr")).getByTitle("Düzenle"));
    expect(screen.queryByTestId("kit-olu-kaldir")).toBeNull();
    expect(screen.queryByTestId("kit-olu-rozeti")).toBeNull();
    cleanup();
    render(<K parts={[]} />); duzenle();
    expect(screen.getAllByTestId("kit-olu-rozeti")).toHaveLength(5);
    expect(screen.getByRole("button", { name: kitOluKaldirMetni(5) })).toBeTruthy();
  });
});

describe("Spec 0187: parça kartında setin ibaresi (AC-24) ve çöpe atma (AC-21)", () => {
  let durum, stdSet, ozelSet;
  function Katalog() {
    const [parts, setParts] = useState(structuredClone(PARCALAR));
    durum = { parts };
    stdSet = vi.fn(); ozelSet = vi.fn();
    return <Settings {...BASE} initialTab="yedekparca" parts={parts.filter(p => !p.deletedAt)} setParts={setParts} rawParts={parts}
      standardModels={[SILINMIS, MALIYETSIZ]} setStandardModels={stdSet} customModels={[KARISIK]} setCustomModels={ozelSet} rawCustomModels={[KARISIK]}
      tedarikciler={[]} setTedarikciler={vi.fn()} malzemeler={MALZEMELER} giderYetki />;
  }
  const kartAc = (ad) => {
    fireEvent.change(screen.getByPlaceholderText("Yedek parça ara..."), { target: { value: ad } }); // liste sayfalı
    fireEvent.click(within(screen.getAllByText(ad).map(e => e.closest("tr")).find(Boolean)).getByTitle("Düzenle"));
  };
  it("AC-24: bileşeni silinmiş set ve bileşeni maliyetsiz set ayrı ibareyle; karışık sette ikisi", () => {
    render(<Katalog />);
    kartAc("Bileşeni çöpte set");
    expect(screen.getByTestId("set-eksik-yok").textContent).toBe('2 bileşeni silinmiş ya da yok; setin maliyeti "girilmedi" sayılır.');
    expect(screen.queryByTestId("set-eksik")).toBeNull();
    cleanup(); render(<Katalog />); kartAc("Karışık set");
    expect(screen.getByTestId("set-eksik-yok").textContent).toMatch(/^1 bileşeni silinmiş/);
    expect(screen.getByTestId("set-eksik").textContent).toMatch(/^1 bileşenin maliyeti yok/);
    cleanup(); render(<Katalog />); kartAc("Bileşeni maliyetsiz set");
    expect(screen.queryByTestId("set-eksik-yok")).toBeNull();
    expect(screen.getByTestId("set-eksik").textContent).toMatch(/^2 bileşenin maliyeti yok/);
  });
  it("AC-21 / R11: kitte geçen parça çöpe atılınca hiçbir modelin kiti yazılmaz", () => {
    render(<Katalog />);
    const satir = screen.getAllByText("Elle parça").map(e => e.closest("tr")).find(Boolean);
    fireEvent.click(within(satir).getAllByRole("button").at(-1));
    fireEvent.click(screen.getByRole("button", { name: /Evet, Sil/ }));
    expect(durum.parts.find(p => p.id === 1).deletedAt).toBeTruthy();
    expect(stdSet).not.toHaveBeenCalled();
    expect(ozelSet).not.toHaveBeenCalled();
  });
});
