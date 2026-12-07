// @vitest-environment jsdom
// Spec 0170: satışa bağlı olmayan gelirlerin ekranları. Gerçek Giderler (üçüncü görünüm, form, liste), Gelir Türleri paneli,
// Finans kartı, Kâr ve Vergi satırları, Çöp Kutusu satırı ve izin ekranının "Diğer gelir işlemleri" akordeonu.
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import { useState } from "react";
import { Giderler } from "../../src/components/Giderler";
import { GelirTurManager } from "../../src/components/settings/GelirTurManager";
import { Finance } from "../../src/components/Finance";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { SettingsTrash } from "../../src/components/settings/SettingsTrash";
import { UserManager } from "../../src/components/settings/UserManager";
import { GELIR_METIN, eslemesizGelirMetni } from "../../src/lib/digerGelir";
import { KZ_SATIR } from "../../src/lib/karVergi";
import { GELIRLER, GELIR_TURLERI } from "../fixtures/0170-veri";
import * as V from "../fixtures/0167-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); delete window.appServer; delete window.crmLocks; });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-09-30T10:00:00")); });

const SATIS = { customers: [], services: [], partSales: [], payments: [], teklifler: [], dealers: [], yedekParcaSatislar: [] };
const son = {};
function GH({ ilk = GELIRLER, turler = GELIR_TURLERI, perms = null, toast = vi.fn() }) {
  const [g, setG] = useState(ilk);
  son.g = g;
  return <Giderler giderler={[]} setGiderler={vi.fn()} hesapHareketleri={[]} setHesapHareketleri={vi.fn()} giderTanimlari={[]} setGiderTanimlari={vi.fn()}
    giderTurleri={[{ id: 1, ad: "Hammadde", davranis: "normal" }]} tedarikciler={[]} setTedarikciler={vi.fn()} calisanlar={[]} standardModels={[]} customModels={[]}
    baslangicGorunum="gelir" appSettings={{ giderAyarlari: { yururlukAy: "2026-01" } }} kasaHesaplari={[]} showToast={toast} serverPermissions={perms}
    satisVerisi={SATIS} digerGelirler={g} setDigerGelirler={setG} gelirTurleri={turler} />;
}
const satirlar = () => screen.queryAllByTestId("gelir-satiri");
const formAc = () => fireEvent.click(screen.getByTestId("yeni-gelir"));
const form = () => screen.getByTestId("gelir-formu");
const yaz = (ad, v) => fireEvent.change(within(form()).getByLabelText(ad), { target: { value: v } });
const kaydet = () => fireEvent.click(screen.getByTestId("gelir-kaydet"));

describe("Spec 0170 ekran: Giderler › Diğer Gelirler (R6, R15, C11)", () => {
  it("AC-25: üçüncü görünüm; seçilince liste, dönem toplamı ve iki ibare", () => {
    render(<GH />);
    expect(screen.getByRole("radio", { name: "Diğer Gelirler" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("diger-gelirler")).toBeTruthy();
    // Eylül 2026: 911, 912, 913, 915 (türü silinmiş), 917; çöpteki 916 ve Mart'taki 914 dışarıda.
    expect(satirlar()).toHaveLength(5);
    expect(screen.getByTestId("gelir-donem-toplami").textContent).toBe("89.604,62 ₺");
  });
  it("AC-8 / AC-6 (Karar 33) / AC-7: KDV kuralı ve kasa ibaresi ekranda yazılı", () => {
    render(<GH />);
    expect(screen.getByTestId("diger-gelirler").textContent).toContain(GELIR_METIN.kdvKurali);
    expect(screen.getByTestId("diger-gelirler").textContent).toContain(GELIR_METIN.kasaIbaresi);
  });
  it("AC-1 / AC-28 / AC-32: kayıt eklenir; formda para birimi, KDV ya da hesap alanı yok, kayıt beş alan", () => {
    render(<GH ilk={[]} />);
    formAc();
    expect(within(form()).queryByLabelText(/para birimi|kdv|hesap/i)).toBeNull();
    expect(within(form()).queryByText(/Para Birimi|KDV Oranı|Hesap/)).toBeNull();
    yaz("Gelir tarihi", "2026-09-12");
    fireEvent.change(within(form()).getByLabelText("Gelir türü"), { target: { value: "901" } });
    yaz("Gelir tutarı", "26304,62");
    yaz("Gelir açıklaması", "Ağustos teşviki");
    kaydet();
    expect(son.g).toHaveLength(1);
    expect(Object.keys(son.g[0]).sort()).toEqual(["aciklama", "id", "tarih", "turId", "tutar"]);
    expect(son.g[0]).toMatchObject({ tarih: "2026-09-12", turId: 901, tutar: 26304.62, aciklama: "Ağustos teşviki" });
    expect(screen.queryByTestId("gelir-formu")).toBeNull();
  });
  it("AC-4 / AC-35 / AC-37: sıfır tutar, tarihsiz kayıt ve iki yüz karakteri aşan açıklama reddedilir, neden alanın altında", () => {
    render(<GH ilk={[]} />);
    formAc();
    yaz("Gelir tarihi", "");
    fireEvent.change(within(form()).getByLabelText("Gelir türü"), { target: { value: "901" } });
    yaz("Gelir tutarı", "0");
    yaz("Gelir açıklaması", "a".repeat(201));
    kaydet();
    expect(son.g).toHaveLength(0);
    const t = form().textContent;
    expect(t).toContain(GELIR_METIN.tarihYok);
    expect(t).toContain(GELIR_METIN.tutarSifir);
    expect(t).toContain(GELIR_METIN.aciklamaUzun);
  });
  it("AC-5: kayıt düzenlenir (yeniden kurulur, eski anahtarlar taşınmaz) ve silinen çöp kutusuna gider", () => {
    render(<GH ilk={[{ id: 1, tarih: "2026-09-05", turId: 901, tutar: 100, paraBirimi: "USD" }]} />);
    fireEvent.click(screen.getByRole("button", { name: /SGK teşviki · 05\/09\/2026: düzenle/ }));
    yaz("Gelir tutarı", "250");
    kaydet();
    expect(son.g[0]).toEqual({ id: 1, tarih: "2026-09-05", turId: 901, tutar: 250 });
    fireEvent.click(screen.getByRole("button", { name: /: sil$/ }));
    fireEvent.click(screen.getByText("Çöp Kutusuna Taşı"));
    expect(son.g[0].deletedAt).toBeTruthy();
    expect(satirlar()).toHaveLength(0);
    expect(screen.getByTestId("bos-diger-gelir")).toBeTruthy();
  });
  it("AC-41: türü silinmiş kayıt listede nedeniyle görünür ve toplamda kalır", () => {
    render(<GH ilk={[{ id: 1, tarih: "2026-09-05", turId: 999, tutar: 100 }]} />);
    expect(screen.getByTestId("turu-silinmis").textContent).toBe(GELIR_METIN.turuSilinmis);
    expect(screen.getByTestId("gelir-donem-toplami").textContent).toBe("100,00 ₺");
  });
  it("AC-42 / C11: yirmi beş kayıt tek sayfada, sayfalama düğmesi yok", () => {
    const k = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, tarih: `2026-09-${String(i + 1).padStart(2, "0")}`, turId: 902, tutar: 10 }));
    render(<GH ilk={k} />);
    expect(satirlar()).toHaveLength(25);
    expect(screen.queryByText(/Sonraki/)).toBeNull();
  });
  it("arama kelimeleri ayrı ayrı (spec 0149 kuralı): tür adı ve açıklama", () => {
    render(<GH />);
    fireEvent.change(screen.getByLabelText("Gelir ara"), { target: { value: "kosgeb hibe" } });
    expect(satirlar()).toHaveLength(2); // 913 ve 917 (ikisi de KOSGEB hibesi)
  });
  it("AC-43: ekleme, düzenleme ve silme kendi izinleriyle", () => {
    render(<GH perms={{ role: "user", permissions: JSON.stringify({ tabs: ["gider"], giderActions: ["gelir_edit"] }) }} />);
    expect(screen.queryByTestId("yeni-gelir")).toBeNull();
    expect(screen.getAllByRole("button", { name: /: düzenle$/ }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("button", { name: /: sil$/ })).toHaveLength(0);
  });
  it("Karar 44: başkasının düzenlediği kayıt silinmez; bildirimle reddedilir", async () => {
    window.crmLocks = { list: vi.fn(() => Promise.resolve([{ entity_type: "diger_gelir", entity_id: "911", locked_by: "veli" }])), acquire: vi.fn(async () => ({ ok: true })), release: vi.fn(async () => ({})) };
    const toast = vi.fn();
    render(<GH toast={toast} />);
    await waitFor(() => expect(window.crmLocks.list).toHaveBeenCalled());
    await Promise.resolve(); await Promise.resolve();
    fireEvent.click(screen.getByRole("button", { name: /SGK teşviki · 01\/09\/2026: sil/ }));
    fireEvent.click(screen.getByText("Çöp Kutusuna Taşı"));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringMatching(/veli/), "err"));
    expect(son.g.find(x => x.id === 911).deletedAt).toBeUndefined();
  });
});

describe("Spec 0170 ekran: düzenle düğmesinin izin kapısı (triyaj bulgu 4)", () => {
  it("AC-43: yalnız gelir_add izni olan kullanıcıda satırda düzenle ve sil düğmesi çizilmez; ekleme düğmesi var", () => {
    render(<GH perms={{ role: "user", permissions: JSON.stringify({ tabs: ["gider"], giderActions: ["gelir_add"] }) }} />);
    expect(satirlar()).toHaveLength(5);
    expect(screen.queryAllByRole("button", { name: /: düzenle$/ })).toHaveLength(0);
    expect(screen.queryAllByRole("button", { name: /: sil$/ })).toHaveLength(0);
    expect(screen.getByTestId("yeni-gelir")).toBeTruthy();
  });
  it("AC-43: gelir_edit izniyle düzenle düğmesi her satırda", () => {
    render(<GH perms={{ role: "user", permissions: JSON.stringify({ tabs: ["gider"], giderActions: ["gelir_edit"] }) }} />);
    expect(screen.getAllByRole("button", { name: /: düzenle$/ })).toHaveLength(5);
  });
});

describe("Spec 0170 ekran: Gelir Türleri paneli (R2, R2/2, R3)", () => {
  const Kap = ({ ilk = GELIR_TURLERI, kayitlar = GELIRLER, toast = vi.fn() }) => {
    const [t, setT] = useState(ilk);
    son.t = t;
    return <GelirTurManager gelirTurleri={t} setGelirTurleri={setT} digerGelirler={kayitlar} showToast={toast} />;
  };
  it("AC-2 / AC-27: tür eşlemesiyle eklenir ve düzenlenir; eşleme sütunu adıyla", () => {
    render(<Kap ilk={[]} kayitlar={[]} />);
    expect(screen.getByTestId("bos-gelir-turu")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Yeni gelir türü adı"), { target: { value: "SGK teşviki" } });
    fireEvent.change(screen.getByLabelText("Yeni gelir türünün kâr zarar satırı"), { target: { value: "sgkTesvik" } });
    fireEvent.click(screen.getByText("Ekle"));
    expect(son.t).toEqual([{ id: expect.anything(), ad: "SGK teşviki", karZararSatiri: "sgkTesvik" }]);
    expect(screen.getByTestId("gelir-tur-eslemesi").textContent).toBe("SGK teşviki");
    fireEvent.click(screen.getByRole("button", { name: "SGK teşviki: düzenle" }));
    fireEvent.change(screen.getByLabelText("Gelir türünün kâr zarar satırı"), { target: { value: "" } });
    fireEvent.click(screen.getByText("Kaydet"));
    expect(son.t[0]).not.toHaveProperty("karZararSatiri");
    expect(screen.getByTestId("gelir-tur-eslemesi").textContent).toBe(GELIR_METIN.eslemesizSecenek);
  });
  it("AC-40: aynı adlı ikinci tür eklenemez", () => {
    render(<Kap />);
    fireEvent.change(screen.getByLabelText("Yeni gelir türü adı"), { target: { value: "sgk teşviki" } });
    fireEvent.click(screen.getByText("Ekle"));
    expect(screen.getByText(GELIR_METIN.turAdVar)).toBeTruthy();
    expect(son.t).toHaveLength(3);
  });
  it("AC-3 / AC-30: kullanımdaki tür silinmez ve nedeni yazılır; kullanılmayan tür kalıcı silinir (çöpe gitmez)", () => {
    const toast = vi.fn();
    render(<Kap toast={toast} ilk={[...GELIR_TURLERI, { id: 904, ad: "Boş tür" }]} />);
    fireEvent.click(screen.getByRole("button", { name: "SGK teşviki: sil" }));
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/çöpteki dahil.*silinemez/), "err");
    expect(son.t).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Boş tür: sil" }));
    fireEvent.click(screen.getByText("Sil", { selector: "button" }));
    expect(son.t.map(t => t.id)).toEqual([901, 902, 903]);
    expect(son.t.some(t => t.deletedAt)).toBe(false);
  });
  it("triyaj bulgu 6: onay penceresi açıkken türe kayıt eklenirse onay anındaki yeniden sayım silmeyi reddeder", () => {
    const toast = vi.fn();
    const ilk = [...GELIR_TURLERI, { id: 904, ad: "Boş tür" }];
    const { rerender } = render(<Kap toast={toast} ilk={ilk} />);
    fireEvent.click(screen.getByRole("button", { name: "Boş tür: sil" }));
    rerender(<Kap toast={toast} ilk={ilk} kayitlar={[...GELIRLER, { id: 990, tarih: "2026-09-29", turId: 904, tutar: 5 }]} />);
    fireEvent.click(screen.getByText("Sil", { selector: "button" }));
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/çöpteki dahil.*silinemez/), "err");
    expect(son.t.map(t => t.id)).toContain(904);
  });
  it("izinsiz kullanıcı ekleyemez ve düzenleyemez", () => {
    render(<GelirTurManager gelirTurleri={GELIR_TURLERI} setGelirTurleri={vi.fn()} digerGelirler={[]} canDo={() => false} />);
    expect(screen.queryByLabelText("Yeni gelir türü adı")).toBeNull();
    expect(screen.queryAllByRole("button", { name: /düzenle|sil/ })).toHaveLength(0);
  });
});

describe("Spec 0170 ekran: Finans kartı (R8, Karar 38)", () => {
  const FIN = (o = {}) => render(<Finance customers={[]} services={[]} dealers={[]} partSales={[]} yedekParcaSatislar={[]}
    factory={{ name: "Altuntaş Makina" }} rates={{}} payments={[]} teklifler={[]} serverPermissions={null} {...o} />);
  it("AC-10 / AC-44: kart dönemin kayıtlarının toplamı; KDV satırı yok, alt yazı esası söyler", () => {
    FIN({ digerGelirler: GELIRLER, gelirTurleri: GELIR_TURLERI });
    fireEvent.click(screen.getByTitle("Tutarları göster"));
    const kart = screen.getByTestId("finans-diger-gelir");
    // "Tümü" aralığı: çöpteki kayıt hariç altı kayıt.
    expect(kart.textContent).toContain("Diğer Gelirler");
    expect(kart.textContent).toMatch(/97\.105/); // 26.304,62 + 12.000 + 50.000 + 7.500,50 + 1.000 + 300
    expect(kart.textContent).toContain(GELIR_METIN.finansAltYazi);
    expect(kart.textContent).not.toMatch(/KDV:/);
  });
  it("triyaj bulgu 5: kart seçili aralığı toplar; Bu Yıl ve Geçen Yıl aralık dışındaki kaydı saymaz", () => {
    // Sistem günü 30.09.2026; 2025 kaydı yalnız Geçen Yıl'da ve Tüm Zamanlar'da.
    FIN({ digerGelirler: [...GELIRLER, { id: 980, tarih: "2025-06-10", turId: 902, tutar: 4444 }], gelirTurleri: GELIR_TURLERI });
    fireEvent.click(screen.getByTitle("Tutarları göster"));
    const kart = () => screen.getByTestId("finans-diger-gelir").textContent;
    expect(kart()).toMatch(/101\.549/);
    fireEvent.click(within(screen.getByRole("group", { name: "Tarih aralığı" })).getByRole("button", { name: "Bu Yıl" }));
    expect(kart()).toMatch(/97\.105/);
    expect(kart()).not.toMatch(/4\.444|101\.549/);
    fireEvent.click(within(screen.getByRole("group", { name: "Tarih aralığı" })).getByRole("button", { name: "Geçen Yıl" }));
    expect(kart()).toMatch(/4\.444/);
    expect(kart()).not.toMatch(/97\.105/);
  });
  it("R14: kayıt yokken kart çizilmez", () => {
    FIN({ digerGelirler: [], gelirTurleri: GELIR_TURLERI });
    expect(screen.queryByTestId("finans-diger-gelir")).toBeNull();
  });
});

describe("Spec 0170 ekran: Kâr ve Vergi (R9/2, AC-26, AC-27)", () => {
  const T = V.turler.map(t => ({ ...t, ...({ 1: { karZararSatiri: "alis" }, 2: { karZararSatiri: "genelYonetim" }, 4: { karZararSatiri: "genelYonetim" }, 5: { karZararSatiri: "kkeg" }, 6: { karZararSatiri: "finansman" } }[t.id] || {}) }));
  const F = { name: "Altuntaş Makina", kimlikGecmisi: [{ from: "2020-01-01", unvan: "Altuntaş Makina Sanayi", tur: "sahis" }] };
  const D = { id: 1, tur: "yillik", baslangicAy: "2026-01", bitisAy: "2026-12", girdiler: {} };
  const Kap = ({ gelir = true, donem = D }) => {
    const [l, setL] = useState([donem]);
    son.d = l[0];
    return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
      giderler={V.GIDERLER} giderTurleri={T} tedarikciler={V.tedarikciler} hesapHareketleri={V.HAREKETLER} factory={F}
      digerGelirler={gelir ? GELIRLER : []} gelirTurleri={GELIR_TURLERI}
      appSettings={{ kdvRates: V.KDV, giderAyarlari: { yururlukAy: "2026-01" } }} showToast={vi.fn()} aktifKullanici="ben" />;
  };
  it("AC-26 / AC-27: SGK teşviki satırı otomatik önerili, Diğer gelirler satırı var, eşlemesiz tür sayısı yazılı", () => {
    vi.setSystemTime(new Date("2027-01-10T10:00:00"));
    render(<Kap />);
    expect(screen.getByTestId(`kz-satir-${KZ_SATIR.SGK_TESVIK}`).textContent).toMatch(/38\.304/);
    expect(screen.getByTestId(`kz-satir-${KZ_SATIR.DIGER_GELIR}`).textContent).toMatch(/Diğer gelirler/);
    expect(screen.getByTestId("kz-eslesmemis-gelir").textContent).toBe(eslemesizGelirMetni(2));
  });
  it("triyaj bulgu 2 / Karar 34: eski elle SGK değeri kutuda görünür; öneriye dönülünce eski değer silinir ve satır öneriyi gösterir", () => {
    vi.setSystemTime(new Date("2027-01-10T10:00:00"));
    render(<Kap donem={{ ...D, girdiler: { elleSatirlar: { [KZ_SATIR.SGK_TESVIK]: "500" } } }} />);
    const satir = () => screen.getByTestId(`kz-satir-${KZ_SATIR.SGK_TESVIK}`);
    expect(within(satir()).getByLabelText("SGK teşviki tutarı").value).toBe("500");
    expect(within(satir()).queryByTestId("kz-duzeltildi")).toBeTruthy();
    fireEvent.click(within(satir()).getByRole("button", { name: "SGK teşviki öneriye dön" }));
    expect(within(satir()).queryByTestId("kz-duzeltildi")).toBeNull();
    expect(within(satir()).getByLabelText("SGK teşviki tutarı").value).toBe("");
    expect(son.d.girdiler.elleSatirlar).not.toHaveProperty(KZ_SATIR.SGK_TESVIK);
  });
  it("triyaj bulgu 2: kutu elle boşaltılınca da öneriye döner", () => {
    vi.setSystemTime(new Date("2027-01-10T10:00:00"));
    render(<Kap donem={{ ...D, girdiler: { elleSatirlar: { [KZ_SATIR.SGK_TESVIK]: "500" } } }} />);
    const satir = () => screen.getByTestId(`kz-satir-${KZ_SATIR.SGK_TESVIK}`);
    fireEvent.change(within(satir()).getByLabelText("SGK teşviki tutarı"), { target: { value: "" } });
    expect(within(satir()).queryByTestId("kz-duzeltildi")).toBeNull();
    expect(son.d.girdiler.elleSatirlar).not.toHaveProperty(KZ_SATIR.SGK_TESVIK);
    expect(son.d.girdiler.duzeltmeler).not.toHaveProperty(KZ_SATIR.SGK_TESVIK);
  });
  it("kayıt yokken eşlemesiz gelir satırı çizilmez", () => {
    vi.setSystemTime(new Date("2027-01-10T10:00:00"));
    render(<Kap gelir={false} />);
    expect(screen.queryByTestId("kz-eslesmemis-gelir")).toBeNull();
  });
});

describe("Spec 0170 ekran: Çöp Kutusu (R6, AC-20, AC-38)", () => {
  const Kap = ({ ilk, perms = null }) => {
    const [l, setL] = useState(ilk);
    son.cop = l;
    return <SettingsTrash rawDigerGelirler={l} setDigerGelirler={setL} gelirTurleri={GELIR_TURLERI} giderYetki serverPermissions={perms} showToast={vi.fn()}
      rawCustomers={[]} rawServices={[]} rawPartSales={[]} rawPayments={[]} rawDealers={[]} rawStock={[]} rawNotes={[]} rawKalipDefs={[]} rawCustomModels={[]} rawParts={[]}
      rawTeklifler={[]} rawFaturalar={[]} rawUretimFormlari={[]} setCustomers={vi.fn()} setServices={vi.fn()} setPartSales={vi.fn()} setPayments={vi.fn()}
      setDealers={vi.fn()} setStock={vi.fn()} setNotes={vi.fn()} setKalipDefs={vi.fn()} setParts={vi.fn()} setCustomModels={vi.fn()} appSettings={{}} />;
  };
  const z = "2026-09-22T00:00:00Z";
  it("AC-20: silinmiş gelir satırı tür ve tarihle (açıklamasız) görünür; geri alınır ve kalıcı silinir", () => {
    render(<Kap ilk={[{ id: 1, tarih: "2026-09-01", turId: 901, tutar: 5, aciklama: "Ayşe Gizlitepe", deletedAt: z }, { id: 2, tarih: "2026-09-02", turId: 902, tutar: 5, deletedAt: z }]} />);
    const govde = document.body.textContent;
    expect(govde).toContain("SGK teşviki · 01/09/2026");
    expect(govde).not.toContain("Gizlitepe");
    fireEvent.click(within(screen.getByText("SGK teşviki · 01/09/2026").closest("tr")).getByText("Geri Al"));
    expect(son.cop.find(x => x.id === 1).deletedAt).toBeUndefined();
    fireEvent.click(within(screen.getByText("KOSGEB hibesi · 02/09/2026").closest("tr")).getByText("Kalıcı Sil"));
    const onay = screen.queryByText(/Evet|Kalıcı olarak sil/, { selector: "button" });
    if (onay) fireEvent.click(onay);
    expect(son.cop.map(x => x.id)).toEqual([1]);
  });
  it("gelir_delete izni yoksa satır çizilmez", () => {
    render(<Kap ilk={[{ id: 1, tarih: "2026-09-01", turId: 901, tutar: 5, deletedAt: z }]} perms={{ role: "user", permissions: JSON.stringify({ tabs: ["gider", "settings"], giderActions: ["gelir_add"] }) }} />);
    expect(document.body.textContent).not.toContain("SGK teşviki · 01/09/2026");
  });
});

describe("Spec 0170 ekran: izin akordeonu (C7)", () => {
  it("AC-43: 'Diğer gelir işlemleri' kendi akordeonunda, Gider'den sonra Kasa'dan önce; üç kimlik aynı giderActions dizisine yazılır", async () => {
    const istekler = [];
    window.appServer = { apiRequest: vi.fn(async (r) => { istekler.push(r); return r.method === "GET" ? { ok: true, data: [{ id: 1, username: "ali", role: "user", is_active: 1, permissions: JSON.stringify({ tabs: ["gider"] }) }] } : { ok: true, data: {} }; }) };
    render(<UserManager flash={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("ali")).toBeTruthy());
    fireEvent.click(within(screen.getByText("ali").closest("tr")).getByText("Düzenle"));
    const g = screen.getByText("Gider işlemleri"), d = screen.getByText("Diğer gelir işlemleri"), k = screen.getByText("Kasa işlemleri");
    expect(g.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(d.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(d);
    const akordeon = d.parentElement.parentElement;
    fireEvent.click(within(akordeon).getByText("Bu kullanıcı için özelleştir"));
    fireEvent.click(within(akordeon).getByLabelText("Gelir kaydı sil (çöp kutusuna)"));
    fireEvent.click(screen.getByText("Kaydet"));
    await waitFor(() => expect(istekler.filter(r => r.method === "PATCH")).toHaveLength(1));
    const p = JSON.parse(istekler.find(r => r.method === "PATCH").body.permissions);
    expect(p.giderActions).toContain("gelir_add");
    expect(p.giderActions).toContain("gelir_edit");
    expect(p.giderActions).not.toContain("gelir_delete");
    expect(p.giderActions).toContain("gider_add"); // aynı dizi: gider kimlikleri de yazılır
  });
});
