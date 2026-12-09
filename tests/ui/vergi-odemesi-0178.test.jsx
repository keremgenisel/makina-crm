// @vitest-environment jsdom
// Spec 0178: Kâr ve Vergi'de taksit ödemesi (gerçek KarVergi, durumlu kap), Giderler'de rozet ve çöp onayı, Çöp Kutusu'nda birlikte geri alma.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { useState } from "react";
import { KarVergi } from "../../src/components/karvergi/KarVergi";
import { KalemListesi, VERGI_DONEMI_YOK, VERGI_KALEM_KILIDI } from "../../src/components/gider/DonemRaporu";
import { SettingsTrash } from "../../src/components/settings/SettingsTrash";
import { Dashboard } from "../../src/components/Dashboard";
import { odemeleriUygula } from "../../src/lib/gider";
import { Giderler } from "../../src/components/Giderler";
import { VERGI_METIN } from "../../src/lib/vergiOdemesi";
import { donemAdi } from "../../src/lib/karVergi";
import { turHaritasi } from "../../src/lib/gider";
import * as V from "../fixtures/0167-veri";
import * as D from "../fixtures/0178-veri";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-06-10T10:00:00") }); });
const TURLER = [...D.TURLER, { id: 9, ad: "Eşlenmemiş", davranis: "normal" }];
const son = {};
const Kap = ({ donemler = [D.G1], giderler0 = V.GIDERLER, hareketler0 = V.HAREKETLER, perms = null, kasa = true }) => {
  const [l, setL] = useState(donemler);
  const [g, setG] = useState(giderler0);
  const [h, setH] = useState(hareketler0);
  Object.assign(son, { l, g, h });
  return <KarVergi vergiDonemleri={l} setVergiDonemleri={setL} customers={V.CUSTOMERS} services={V.SERVICES} partSales={V.PART_SALES}
    giderler={g.filter(x => !x.deletedAt)} giderTurleri={TURLER} tedarikciler={V.tedarikciler} hesapHareketleri={h.filter(x => !x.deletedAt)} factory={D.F.SAHIS}
    appSettings={{ kdvRates: V.KDV, vergiAyarlari: D.F.AYAR, giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={perms} showToast={vi.fn()} aktifKullanici="ben"
    setGiderler={setG} setHesapHareketleri={setH} kasaHesaplari={kasa ? V.HESAPLAR : null} />;
};
const satir = (i) => screen.getAllByTestId("taksit-satiri")[i];
const ac = (i = 0) => fireEvent.click(within(satir(i)).getByTestId("taksit-ode"));
const kaydet = () => fireEvent.click(screen.getByTestId("vergi-odeme-kaydet"));

describe("Spec 0178 ekran: taksit ödemesi", () => {
  it("AC-1 / AC-2 / AC-3 / AC-4: işaret kutusu yok; Öde penceresi tarih, tutar, hesap, yöntem ve tür sorar; tutar kalan, tarih bugün", () => {
    render(<Kap hareketler0={[...V.HAREKETLER, { id: 7777, tur: "odeme", tarih: "2026-12-01", tutar: 1, giderId: 1, hesapId: 52, yontem: "Nakit" }]} />);
    expect(screen.queryByLabelText(/taksit ödendi/)).toBeNull();
    ac();
    const p = within(screen.getByTestId("vergi-odeme-penceresi"));
    expect(p.getByLabelText("Ödeme tarihi").value).toBe("2026-06-10");
    expect(p.getByLabelText("Ödeme tutarı").value).toBe("10.000");
    expect(p.getByLabelText("Kasa hesabı").value).toBe("52"); // son kullanılan hesap
    expect(p.getByLabelText("Ödeme yöntemi").value).toBe("Nakit"); // son kullanılan yöntem
    expect(p.getByLabelText("Gider türü").value).toBe("5"); // Karar 41: ilk KKEG eşlemeli tür
  });
  it("AC-5 / AC-6 / AC-7 / AC-11 / AC-17 / AC-21 / AC-22: kayıt kalemi ve hareketi birlikte yazar; dönem kaydına bayrak yazılmaz; satır kısmen ödendi", () => {
    render(<Kap />);
    ac();
    fireEvent.change(screen.getByLabelText("Ödeme tutarı"), { target: { value: "4000" } });
    fireEvent.change(screen.getByLabelText("Kasa hesabı"), { target: { value: "51" } });
    kaydet();
    const k = son.g.find(x => x.vergiDonemId != null);
    expect(k).toMatchObject({ tutar: 4000, kdvOrani: 0, vergiDonemId: 11, vergiTaksitId: "t1", tarih: "2026-06-10" });
    const h = son.h.find(x => String(x.giderId) === String(k.id));
    expect(h).toMatchObject({ tur: "odeme", tutar: 4000, hesapId: "51" });
    expect("taksitOdemeleri" in son.l[0]).toBe(false);
    expect(within(satir(0)).getByTestId("taksit-odenen").textContent).toMatch(/4\.000,00/);
    expect(within(satir(0)).getByTestId("taksit-kalan").textContent).toMatch(/6\.000,00/);
    expect(within(satir(0)).getByTestId("taksit-durumu").textContent).toBe("Kısmen ödendi");
    expect(within(satir(0)).getByTestId("taksit-odeme-tarihleri").textContent).toBe("10/06/2026");
  });
  it("AC-7 / AC-43 / AC-10: hesapsız kayıt ve kalanı aşan tutar hiçbir şey yazmaz", () => {
    render(<Kap />);
    ac();
    fireEvent.change(screen.getByLabelText("Kasa hesabı"), { target: { value: "" } });
    kaydet();
    expect(screen.getByText(VERGI_METIN.hesapSec)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Kasa hesabı"), { target: { value: "51" } });
    fireEvent.change(screen.getByLabelText("Ödeme tutarı"), { target: { value: "10001" } });
    kaydet();
    expect(screen.getByText(VERGI_METIN.asim(1000000))).toBeTruthy();
    expect(son.g.length).toBe(V.GIDERLER.length);
    expect(son.h.length).toBe(V.HAREKETLER.length);
  });
  it("AC-8 / AC-9 / AC-12: bir taksite iki ödeme; son kullanılan tür önerilir; tam ödenince Öde düğmesi kalkar", () => {
    render(<Kap />);
    ac();
    fireEvent.change(screen.getByLabelText("Ödeme tutarı"), { target: { value: "3000" } });
    fireEvent.change(screen.getByLabelText("Kasa hesabı"), { target: { value: "51" } });
    fireEvent.change(screen.getByLabelText("Gider türü"), { target: { value: "9" } });
    kaydet();
    ac();
    expect(screen.getByLabelText("Gider türü").value).toBe("9");
    expect(screen.getByLabelText("Ödeme tutarı").value).toBe("7.000");
    fireEvent.change(screen.getByLabelText("Kasa hesabı"), { target: { value: "51" } });
    kaydet();
    expect(son.g.filter(x => x.vergiTaksitId === "t1")).toHaveLength(2);
    expect(within(satir(0)).getByTestId("taksit-durumu").textContent).toBe("Ödendi");
    expect(within(satir(0)).queryByTestId("taksit-ode")).toBeNull();
  });
  it("AC-13 / AC-14 / AC-15 / AC-36 / AC-40 / AC-41: eşleme uyarısı engellemez; KKEG'de uyarı yok; yalnız normal türler; yürürlük öncesi uyarı", () => {
    render(<Kap />);
    ac();
    const tur = screen.getByLabelText("Gider türü");
    expect([...tur.options].map(o => o.textContent)).not.toContain("Kira");
    expect([...tur.options].map(o => o.textContent)).not.toContain("Maaşlar");
    expect(screen.queryAllByTestId("vergi-odeme-uyarisi")).toHaveLength(0); // KKEG
    expect(screen.getByText(VERGI_METIN.oneri, { exact: false })).toBeTruthy();
    fireEvent.change(tur, { target: { value: "9" } });
    expect(screen.getByText(VERGI_METIN.eslenmemis)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Ödeme tarihi"), { target: { value: "2025-12-20" } });
    expect(screen.getByText(VERGI_METIN.yururluk)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Kasa hesabı"), { target: { value: "51" } });
    kaydet();
    expect(son.g.some(x => x.vergiDonemId != null)).toBe(true);
  });
  it("AC-42 / AC-34 / Karar 39: açık dönemde, izin eksikken ve Kasa'sız kullanıcıda Öde pasif ve nedenli", () => {
    render(<Kap donemler={[{ ...D.G1, kapanis: undefined, girdiler: { taksit: { sayi: "1" } } }]} />);
    expect(screen.getAllByTestId("taksit-ode").every(b => b.disabled)).toBe(true);
    expect(screen.getByTestId("taksit-ode-nedeni").textContent).toBe(VERGI_METIN.kapanmadi);
    cleanup();
    render(<Kap perms={{ role: "user", permissions: JSON.stringify({ giderActions: ["gider_tanim", "gider_add"] }) }} />);
    expect(screen.getAllByTestId("taksit-ode").every(b => b.disabled)).toBe(true);
    expect(screen.getByTestId("taksit-ode-nedeni").textContent).toBe(VERGI_METIN.izinYok);
    cleanup();
    render(<Kap kasa={false} />);
    expect(screen.getByTestId("taksit-ode-nedeni").textContent).toBe(VERGI_METIN.kasaYok);
    cleanup();
    render(<Kap perms={{ role: "user", permissions: JSON.stringify({ giderActions: ["gider_tanim", "gider_add", "gider_odeme"] }) }} />);
    expect(screen.getAllByTestId("taksit-ode").some(b => !b.disabled)).toBe(true);
  });
  it("Karar 35: bağlı ödemesi olan dönem yeniden açılamaz", () => {
    render(<Kap giderler0={D.odemeli().giderler} hareketler0={D.odemeli().hareketler} />);
    expect(screen.getByTestId("donem-ac").disabled).toBe(true);
    expect(screen.getByTestId("yeniden-acma-nedeni").textContent).toBe(VERGI_METIN.yenidenAcmaYok);
  });
  it("AC-19 / AC-20: kalem çöpteyse ya da hareket silinmişse taksit ödenmemiş görünür", () => {
    const o = D.odemeli();
    render(<Kap giderler0={o.giderler.map(k => (k.id === 9001 ? { ...k, deletedAt: "z" } : k))} hareketler0={o.hareketler} />);
    expect(within(satir(0)).getByTestId("taksit-kalan").textContent).toMatch(/10\.000,00/);
    cleanup();
    render(<Kap giderler0={o.giderler} hareketler0={V.HAREKETLER} />);
    expect(within(satir(0)).getByTestId("taksit-kalan").textContent).toMatch(/10\.000,00/);
  });
});

describe("Spec 0178 ekran: Giderler", () => {
  const turMap = turHaritasi(V.turler);
  const liste = (o = {}) => <KalemListesi kalemler={[{ ...D.K_VO }]} giderTurleri={V.turler} tedarikciler={[]} bugun="2026-06-10" canDo={() => true}
    onDuzenle={vi.fn()} onSil={vi.fn()} onOdendi={null} odemeFiltre="" onOdemeFiltre={vi.fn()} vergiDonemleri={[D.G1]} {...o} />;
  it("AC-24 / AC-25 / AC-26 / Karar 40: kalem listede, rozet dönem adını okuma anında yazar; tıklanınca döneme gider; yetkisizde düz metin", () => {
    const git = vi.fn();
    render(liste({ onGoKarVergi: git }));
    expect(screen.getByTestId("vergi-donem-git").textContent).toBe(`Vergi: ${donemAdi(D.G1)}`);
    fireEvent.click(screen.getByTestId("vergi-donem-git"));
    expect(git).toHaveBeenCalledWith(11);
    cleanup();
    render(liste({ vergiDonemleri: [{ ...D.G1, ad: "İlk çeyrek" }] }));
    expect(screen.getByTestId("vergi-donem-rozeti").textContent).toMatch(/^Vergi: İlk çeyrek/);
    expect(screen.queryByTestId("vergi-donem-git")).toBeNull();
    cleanup();
    render(liste({ vergiDonemleri: [] }));
    expect(screen.getByTestId("vergi-donem-rozeti").textContent).toMatch(new RegExp(`^Vergi: ${VERGI_DONEMI_YOK}`));
    expect(turMap.size).toBeGreaterThan(0);
  });
  const GKap = ({ ilkG, ilkH }) => {
    const [g, setG] = useState(ilkG);
    const [h, setH] = useState(ilkH);
    Object.assign(son, { g, h });
    return <Giderler giderler={g} setGiderler={setG} giderTanimlari={[]} setGiderTanimlari={vi.fn()} giderTurleri={V.turler} tedarikciler={V.tedarikciler}
      calisanlar={[]} stock={[]} customers={[]} appSettings={{ giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} showToast={vi.fn()}
      hesapHareketleri={h.filter(x => !x.deletedAt)} setHesapHareketleri={setH} kasaHesaplari={V.HESAPLAR} vergiDonemleri={[D.G1]} baslangicAy="2026-05" />;
  };
  it("AC-38 / Karar 34: vergi kaleminin çöp onayı ödemeyi sorar; 'ödemeyi de çöpe at' aynı damgayı basar, 'bırak' hareketi bırakır", () => {
    const o = D.odemeli();
    render(<GKap ilkG={o.giderler} ilkH={o.hareketler} />);
    fireEvent.click(within(screen.getByText(/1\/2\. taksit/).closest("tr")).getByRole("button", { name: /Sil|Çöp/ }));
    expect(screen.getByTestId("vergi-kalem-sil-onayi")).toBeTruthy();
    fireEvent.click(screen.getByTestId("vergi-kalem-odemeyi-de-at"));
    const k = son.g.find(x => x.id === 9001), h = son.h.find(x => x.id === 9101);
    expect(k.deletedAt).toBeTruthy();
    expect(h.deletedAt).toBe(k.deletedAt);
    cleanup();
    render(<GKap ilkG={o.giderler} ilkH={o.hareketler} />);
    fireEvent.click(within(screen.getByText(/1\/2\. taksit/).closest("tr")).getByRole("button", { name: /Sil|Çöp/ }));
    fireEvent.click(screen.getByTestId("vergi-kalem-odemeyi-birak"));
    expect(son.g.find(x => x.id === 9001).deletedAt).toBeTruthy();
    expect(son.h.find(x => x.id === 9101).deletedAt).toBeUndefined();
  });
});

describe("Spec 0178 triyaj", () => {
  const GKap2 = ({ ilkG, ilkH }) => {
    const [g, setG] = useState(ilkG);
    const [h, setH] = useState(ilkH);
    Object.assign(son, { g, h });
    return <Giderler giderler={g} setGiderler={setG} giderTanimlari={[]} setGiderTanimlari={vi.fn()} giderTurleri={V.turler} tedarikciler={V.tedarikciler}
      calisanlar={[]} stock={[]} customers={[]} appSettings={{ giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} showToast={vi.fn()}
      hesapHareketleri={h.filter(x => !x.deletedAt)} setHesapHareketleri={setH} kasaHesaplari={V.HESAPLAR} vergiDonemleri={[D.G1]} baslangicAy="2026-05" />;
  };
  const vergiSatiri = () => screen.getByText(/1\/2\. taksit/).closest("tr");
  it("bulgu 1: vergi kalemi Giderler'de düzenlenmez ve ödenmez (taksit sınırı ve eşleme uyarısı atlanmasın); nedeni yazılı", () => {
    const o = D.odemeli();
    render(<GKap2 ilkG={o.giderler} ilkH={o.hareketler} />);
    const tr = vergiSatiri();
    expect(within(tr).queryByTitle("Düzenle")).toBeNull();
    expect(within(tr).queryByTitle(/Ödemeleri görüntüle|Ödeme kaydet/)).toBeNull();
    expect(within(tr).getByTestId("vergi-kalem-kilidi").textContent).toBe(VERGI_KALEM_KILIDI);
    expect(within(tr).getByTitle("Sil")).toBeTruthy(); // silme açık (R14/2)
    cleanup(); // vergi dışı kalem düzenlenmeye ve ödenmeye devam eder
    render(<KalemListesi kalemler={[{ ...D.K_VO, vergiDonemId: undefined, vergiTaksitId: undefined }]} giderTurleri={V.turler} tedarikciler={[]} bugun="2026-06-10" canDo={() => true}
      onDuzenle={vi.fn()} onSil={vi.fn()} onOdendi={vi.fn()} odemeFiltre="" onOdemeFiltre={vi.fn()} />);
    expect(screen.getByTitle("Düzenle")).toBeTruthy();
  });
  it("bulgu 3: Giderler'de 'Ödemeyi de çöpe at' aynı damgayı basar; Çöp Kutusu'ndan geri alınınca ödeme de döner", () => {
    const o = D.odemeli();
    render(<GKap2 ilkG={o.giderler} ilkH={o.hareketler} />);
    fireEvent.click(within(vergiSatiri()).getByTitle("Sil"));
    fireEvent.click(screen.getByTestId("vergi-kalem-odemeyi-de-at"));
    let g = son.g, h = son.h;
    const kd = g.find(x => x.id === 9001).deletedAt, hd = h.find(x => x.id === 9101).deletedAt;
    expect(kd).toBeTruthy();
    expect(hd).toBe(kd);
    cleanup();
    const bos = [], noop = () => {};
    render(<SettingsTrash rawCustomers={bos} rawServices={bos} rawPartSales={bos} rawPayments={bos} rawDealers={bos} rawStock={bos} rawNotes={bos}
      rawKalipDefs={bos} rawParts={bos} rawCustomModels={bos} rawTeklifler={bos} rawFaturalar={bos} rawUretimFormlari={bos} rawGorusmeler={bos} rawDosyalar={bos}
      setCustomers={noop} setServices={noop} setPartSales={noop} setPayments={noop} setDealers={noop} setStock={noop} setNotes={noop} setKalipDefs={noop}
      setParts={noop} setCustomModels={noop} setTeklifler={noop} setFaturalar={noop} setUretimFormlari={noop} setGorusmeler={noop} setDosyalar={noop}
      appSettings={{}} rawGiderler={g} setGiderler={(f) => { g = f(g); }} giderTurleri={V.turler} giderYetki
      rawHesapHareketleri={[]} setHesapHareketleri={(f) => { h = f(h); }} serverPermissions={null} showToast={vi.fn()} />);
    fireEvent.click(within(screen.getByText(/Vergi ve Ceza/).closest("tr")).getByRole("button", { name: /Geri Al/ }));
    expect(g.find(x => x.id === 9001).deletedAt).toBeUndefined();
    expect(h.find(x => x.id === 9101).deletedAt).toBeUndefined();
  });
  it("bulgu 2: gerçek Anasayfa vergi hatırlatıcısı ödemeyi okur; tam ödenen taksit düşer, kısmen ödenen kalan tutarla", () => {
    const HAR = ({ g, h }) => <Dashboard customers={[]} dealers={[]} services={[]} stock={[]} payments={[]} partSales={[]} yedekParcaSatislar={[]} rates={null} teklifler={[]}
      serverPermissions={null} giderYetki giderler={odemeleriUygula(g, h, turHaritasi(V.turler))} hesapHareketleri={h} setHesapHareketleri={vi.fn()}
      giderTurleri={V.turler} tedarikciler={V.tedarikciler} giderAyarlari={{ yururlukAy: "2026-01", hatirlatmaEsikGun: 7 }} vergiDonemleri={[D.G1]} onGoGiderHatirlatma={vi.fn()} />;
    const vergiSayi = () => Number(screen.getByTestId("hatirlatma-vergi-sayi").firstChild.textContent);
    const tam = { g: [{ ...D.K_VO, tutar: 10000 }], h: [{ ...D.H_VO, tutar: 10000 }] };
    render(<HAR g={[]} h={[]} />);
    expect(vergiSayi()).toBe(2);
    cleanup();
    render(<HAR {...tam} />);
    expect(vergiSayi()).toBe(1);
    fireEvent.click(screen.getByTestId("odeme-hatirlatma-karti"));
    expect(screen.getAllByTestId("hatirlatma-vergi-satiri").map(x => x.textContent).join(" ")).not.toMatch(/1\/2\. taksit/);
    cleanup();
    render(<HAR g={[D.K_VO]} h={[D.H_VO]} />);
    expect(vergiSayi()).toBe(2);
    fireEvent.click(screen.getByTestId("odeme-hatirlatma-karti"));
    expect(screen.getAllByTestId("hatirlatma-vergi-satiri").find(x => /1\/2\. taksit/.test(x.textContent)).textContent).toMatch(/6\.000,00/);
  });
});
