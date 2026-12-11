// @vitest-environment jsdom
// Spec 0182: faturasız gider kalemi, ekran kriterleri. Gider formu (kutu, alanlar, etiket, tevkifat, özet, ödeme bölümü,
// kaldırınca oran), tekrarlayan tanım formu ve listesi, Dönem Raporu'nun kalem listesi, Giderler ve Finans'ın KDV kartı,
// tedarikçi ekstresinin borç ayrıntısı.
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { useState } from "react";
import { kutuAc } from "./kutuAc";
import { GiderForm } from "../../src/components/GiderForm";
import { Giderler } from "../../src/components/Giderler";
import { Finance } from "../../src/components/Finance";
import { SettingsGiderTanimlari } from "../../src/components/settings/SettingsGiderTanimlari";
import { KalemListesi } from "../../src/components/gider/DonemRaporu";
import { EkstrePenceresi } from "../../src/components/gider/EkstrePenceresi";
import { giderKalemDogrula, turHaritasi, FATURASIZ_KUTU_ETIKETI, FATURASIZ_OZET_IBARESI, FATURASIZ_LISTE_IBARESI, FATURASIZ_TANIM_IBARESI,
  FATURASIZ_TEVKIFAT_NEDENI, FATURASIZ_TEVKIFAT_HATASI } from "../../src/lib/gider";
import { tedarikciEkstresi } from "../../src/lib/kasa";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-10-08T10:00:00")); });

const TURLER = [{ id: 1, ad: "Kira", davranis: "kira" }, { id: 3, ad: "Personel", davranis: "personel" }, { id: 4, ad: "Market", davranis: "normal" }, { id: 5, ad: "SGK", davranis: "sgk" }];
const turMap = turHaritasi(TURLER);
const TED = [{ id: 11, ad: "Pazar Esnafı" }];
const KDV = [{ from: "2000-01-01", rate: 20 }];
const HESAP = [{ id: 51, ad: "Kasa", tur: "kasa", paraBirimi: "TRY", acilisBakiyesi: 0, kapali: false }];
let m = 18300;
const k = (f) => { const r = giderKalemDogrula({ tedarikciId: 11, ...f }, { turMap, tedarikciler: TED, uid: () => ++m }); if (r.hatalar.length) throw new Error(JSON.stringify(r.hatalar)); return r.kayit; };
const FAT = k({ id: 90, tarih: "2026-09-10", turId: 4, tutar: "1.000", kdvOrani: "20", aciklama: "Pazar alımı", faturasiz: true });
const FATKIS = k({ id: 92, tarih: "2026-09-11", turId: 4, tutar: "2.000", kdvOrani: "20", aciklama: "Binek pazar", faturasiz: true, kisitliGider: true, indirilebilirOran: "70" });
const NORMAL = k({ id: 91, tarih: "2026-09-12", turId: 4, tutar: "500", kdvOrani: "20", aciklama: "Faturalı market" });

const degis = (el, value) => fireEvent.change(el, { target: { value } });
const L = (ad) => screen.getByLabelText(ad);
const kutu = () => screen.getByRole("checkbox", { name: FATURASIZ_KUTU_ETIKETI });
const formAc = (props = {}) => {
  const onSave = vi.fn();
  render(<GiderForm giderTurleri={TURLER} tedarikciler={TED} calisanlar={[]} giderAyarlari={{}} kdvRates={KDV} onSave={onSave} onCancel={vi.fn()} {...props} />);
  return onSave;
};
const tur = (id) => degis(L("Gider türü *"), String(id));
const kaydet = () => fireEvent.click(screen.getAllByText("Kaydet").filter(e => e.closest("button")).pop());

describe("Spec 0182: gider formu", () => {
  it("AC-1 / AC-2: normal davranışta kutu çizilir ve varsayılan işaretsiz; kira, personel ve SGK'da çizilmez", () => {
    formAc();
    tur(4);
    expect(kutu().checked).toBe(false);
    for (const id of [1, 3, 5]) { tur(id); expect(screen.queryByRole("checkbox", { name: FATURASIZ_KUTU_ETIKETI }), String(id)).toBeNull(); }
  });
  it("AC-3 / AC-33 / R12: işaretlenince KDV oranı ve yön kalkar, etiket 'Tutar *', iki KDV ipucusu da yok", () => {
    formAc();
    tur(4);
    degis(L("KDV oranı"), "0");
    expect(screen.getByText("KDV oranı sıfır olduğu için dâhil ve hariç aynı tutarı verir.")).toBeTruthy();
    fireEvent.click(kutu());
    expect(screen.queryByLabelText("KDV oranı")).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: "KDV yönü" })).toBeNull();
    expect(screen.queryByText("Tutar KDV hariç mi, dâhil mi?")).toBeNull();
    expect(screen.getByText("Tutar *")).toBeTruthy();
    expect(screen.queryByText("Tutar (KDV hariç) *")).toBeNull();
    expect(screen.queryByText("KDV oranı sıfır olduğu için dâhil ve hariç aynı tutarı verir.")).toBeNull();
    expect(screen.queryByText("KDV oranı gider tarihine göre ön doldurulur, değiştirilebilir.")).toBeNull();
  });
  it("AC-41 / R11: kutu tutar ve KDV satırının üstünde", () => {
    formAc();
    tur(4);
    expect(kutu().compareDocumentPosition(L("Tutar")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kutu().compareDocumentPosition(screen.getByText("Tutar KDV hariç mi, dâhil mi?")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("AC-4 / AC-15: kayıt doğrulayıcıdan faturasız, oran 0, yön null; özet KDV satırı yerine ibare, ödenecek matraha eşit", () => {
    const onSave = formAc();
    tur(4);
    degis(L("Tutar"), "1000");
    fireEvent.click(kutu());
    const ozet = screen.getByTestId("normal-ozet");
    expect(within(ozet).getByTestId("ozet-faturasiz").textContent).toBe(FATURASIZ_OZET_IBARESI);
    expect(within(ozet).queryByTestId("ozet-kdv")).toBeNull();
    expect(within(ozet).getByTestId("ozet-odenecek").textContent).toBe("1.000 ₺");
    expect(ozet.textContent).toMatch(/Gider toplamına 1\.000 ₺ girer/);
    kaydet();
    const kayit = onSave.mock.calls[0][0];
    expect(kayit).toMatchObject({ faturasiz: true, kdvOrani: 0, kdvYonu: null, tutar: 1000 });
  });
  it("AC-5: kutu işaretsiz kaydedilen kalemde faturasiz anahtarı yok", () => {
    const onSave = formAc();
    tur(4);
    degis(L("Tutar"), "1000");
    kaydet();
    expect("faturasiz" in onSave.mock.calls[0][0]).toBe(false);
  });
  it("AC-11: işaretliyken tevkifat kutusu pasif ve nedenli; işaretlenirken tevkifat seçimi temizlenir", () => {
    formAc();
    tur(4);
    fireEvent.click(L("Bu fatura tevkifatlı"));
    degis(L("Tevkifat oranı"), "5/10");
    fireEvent.click(kutu());
    const tv = L("Bu fatura tevkifatlı");
    expect(tv.checked).toBe(false);
    expect(tv.disabled).toBe(true);
    expect(screen.getByTestId("tevkifat-faturasiz-nedeni").textContent).toBe(FATURASIZ_TEVKIFAT_NEDENI);
    expect(screen.queryByLabelText("Tevkifat oranı")).toBeNull();
  });
  it("AC-31: faturasız artı tevkifatlı form durumu (eski kayıttan) adlı hatayla reddedilir, hata tevkifat alanında görünür", () => {
    const onSave = formAc({ kalem: { ...NORMAL, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 } });
    // Kutu kodla değil kullanıcıyla işaretlenince seçim temizlenir; bu yüzden form durumu doğrudan kurulur: kutu işaretli kalem
    // tevkifatı geri açamaz (pasif), hata yalnız ikinci emniyettir. Eski kayıttan gelen çelişkili durum aynı yolu sınar.
    fireEvent.click(kutu());
    expect(L("Bu fatura tevkifatlı").checked).toBe(false);
    kaydet();
    expect(onSave).toHaveBeenCalled();
    cleanup();
    const onSave2 = formAc({ kalem: { ...FAT, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 } });
    kaydet();
    expect(onSave2).not.toHaveBeenCalled();
    expect(screen.getByTestId("tevkifat-alani").textContent).toContain(FATURASIZ_TEVKIFAT_HATASI);
  });
  it("AC-32: KDV oranında geçersiz değer dururken kutu işaretlenip kaydedilen kalem geçer, oran sıfır", () => {
    const onSave = formAc();
    tur(4);
    degis(L("Tutar"), "1000");
    degis(L("KDV oranı"), "abc");
    fireEvent.click(kutu());
    kaydet();
    expect(onSave.mock.calls[0][0]).toMatchObject({ faturasiz: true, kdvOrani: 0 });
  });
  it("AC-16: kutu kaldırılınca KDV oranı alanı tarihin oranıyla geri gelir (yeni kalemde ve kayıtlı faturasız kalemde)", () => {
    formAc();
    tur(4);
    fireEvent.click(kutu());
    fireEvent.click(kutu());
    expect(L("KDV oranı").value).toBe("20");
    cleanup();
    formAc({ kalem: FAT });
    expect(kutu().checked).toBe(true);
    fireEvent.click(kutu());
    expect(L("KDV oranı").value).toBe("20");
    expect(screen.getByText("Tutar (KDV hariç) *")).toBeTruthy();
  });
  it("AC-16 (triyaj bulgu 2): kutu açıkken gider tarihi başka KDV dönemine çekilirse kutu kaldırılınca oran yeni tarihin oranı", () => {
    formAc({ kalem: FAT, kdvRates: [{ from: "2000-01-01", rate: 18 }, { from: "2023-07-10", rate: 20 }] });
    degis(L("Tarih *"), "2022-05-10");
    fireEvent.click(kutu());
    expect(L("KDV oranı").value).toBe("18");
  });
  it("AC-36 / R15/2: dâhil girilmiş kalemde kutu işaretlenince rakam değişmez ve matrah olur; kaldırılınca yön hariç", () => {
    const dahil = k({ id: 95, tarih: "2026-09-10", turId: 4, tutar: "1.200", kdvOrani: "20", kdvYonu: "dahil" });
    const onSave = formAc({ kalem: dahil });
    expect(L("Tutar").value).toBe("1.200");
    fireEvent.click(kutu());
    expect(L("Tutar").value).toBe("1.200");
    expect(within(screen.getByTestId("normal-ozet")).getByTestId("ozet-odenecek").textContent).toBe("1.200 ₺");
    fireEvent.click(kutu());
    expect(screen.getByText("Tutar (KDV hariç) *")).toBeTruthy();
    fireEvent.click(kutu());
    kaydet();
    expect(onSave.mock.calls[0][0]).toMatchObject({ tutar: 1200, kdvYonu: null, faturasiz: true });
  });
  it("AC-39: faturasız ve kısıtlı kalemin özetinde iki KDV satırı yok; gider tutarı ve KKEG satırları durur", () => {
    formAc({ kalem: FATKIS });
    const ozet = screen.getByTestId("normal-ozet");
    expect(within(ozet).queryByTestId("ozet-indirilebilir-kdv")).toBeNull();
    expect(within(ozet).queryByTestId("ozet-indirilemeyen-kdv")).toBeNull();
    expect(within(ozet).getByTestId("ozet-gider-tutari").textContent).toBe("2.000 ₺");
    expect(within(ozet).getByTestId("ozet-kkeg").textContent).toBe("600 ₺");
  });
  it("AC-30: ödeme planı önizlemesi ve ödeme hedefi KDV'siz; 'Hepsini ödendi işaretle' matrahı doldurur ve kayıt geçer", () => {
    const onSave = formAc({ kasaHesaplari: HESAP, hesapSecimi: true, hareketler: [], hareketBolumu: true });
    tur(4);
    degis(L("Tutar"), "1000");
    degis(L("Tedarikçi"), "11");
    fireEvent.click(kutu());
    fireEvent.click(L("Hepsini ödendi işaretle"));
    expect(screen.getAllByLabelText(/ödeme tutarı$/i)[0].value).toBe("1.000");
    kaydet();
    expect(onSave).toHaveBeenCalled();
    const [kayit, plan] = onSave.mock.calls[0];
    expect(kayit.faturasiz).toBe(true);
    expect(plan).not.toBeNull();
    expect(screen.queryByText(/kalan.*aş/i)).toBeNull();
  });
});

describe("Spec 0182: kalem listesi", () => {
  const liste = (kalemler) => render(<KalemListesi kalemler={kalemler} giderTurleri={TURLER} tedarikciler={TED} bugun="2026-10-08" canDo={() => true} onDuzenle={vi.fn()} onSil={vi.fn()} />);
  const satir = (aciklama) => screen.getByText(aciklama).closest("tr");
  it("AC-17: faturasız kalemin KDV hücresi '—' ve 'faturasız'; '0,00' ve '%0' yazmaz", () => {
    liste([FAT, NORMAL]);
    const hucre = satir("Pazar alımı").children[4];
    expect(within(hucre).getByTestId("kdv-faturasiz").textContent).toBe(FATURASIZ_LISTE_IBARESI);
    expect(hucre.textContent).toBe(`—${FATURASIZ_LISTE_IBARESI}`);
    expect(hucre.textContent).not.toMatch(/%0|0 ₺/);
  });
  it("AC-18: KDV alt toplamı faturasız kalemi saymaz; öteki kalemin KDV'si aynen", () => {
    const { container } = liste([FAT, NORMAL]);
    expect(satir("Faturalı market").children[4].textContent).toMatch(/^100 ₺%20/);
    expect(container.querySelector("tfoot").textContent).toMatch(/100 ₺/);
    cleanup();
    const t2 = liste([NORMAL]).container.querySelector("tfoot").textContent;
    expect(t2).toMatch(/100 ₺/);
  });
  it("AC-38: faturasız ve kısıtlı kalemde 'indirilebilir' satırı yok; rozet yalnız oran", () => {
    liste([FATKIS]);
    const tr = satir("Binek pazar");
    expect(within(tr).queryByTestId("kdv-indirilebilir")).toBeNull();
    expect(within(tr).getByTestId("kisitli-rozeti").textContent).toBe("%70 indirilebilir");
  });
});

describe("Spec 0182: KDV karşılaştırması", () => {
  it("AC-8 (Giderler): İndirilecek KDV kartı ve KDV karşılaştırması faturasız kalemi saymaz", () => {
    function GH() {
      const [giderler, setGiderler] = useState([FAT, NORMAL]);
      const [h, setH] = useState([]);
      return <Giderler giderler={giderler} setGiderler={setGiderler} hesapHareketleri={h} setHesapHareketleri={setH} giderTanimlari={[]} setGiderTanimlari={vi.fn()}
        giderTurleri={TURLER} tedarikciler={TED} setTedarikciler={vi.fn()} calisanlar={[]} standardModels={[]} customModels={[]}
        appSettings={{ giderAyarlari: { yururlukAy: "2026-01" } }} serverPermissions={null} kasaHesaplari={[]} kasaYetki aktifKullanici="ben" baslangicAy="2026-09"
        satisVerisi={{ customers: [], services: [], partSales: [], payments: [], teklifler: [], dealers: [], yedekParcaSatislar: [] }} showToast={vi.fn()} />;
    }
    render(<GH />);
    expect(screen.getByText("İndirilecek KDV").parentElement.textContent).toMatch(/100 ₺/);
    const kart = kutuAc("KDV Karşılaştırması");
    expect(kart.textContent).toMatch(/− 100 ₺/);
  });
  it("AC-8 (Finans): Finans'ın KDV kartının indirilecek rakamı faturasız kalemi saymaz", () => {
    const customers = [{ id: 1, name: "TL Firma", model: "A", currency: "TRY", faturali: "Faturalı Yurtiçi", faturaBedeli: 250000, installDate: "2026-09-10", kalanBorc: 0 }];
    render(<Finance customers={customers} services={[]} dealers={[]} partSales={[]} yedekParcaSatislar={[]} factory={{ name: "Altuntaş Makina" }} rates={{}} payments={[]} teklifler={[]}
      serverPermissions={null} giderTurleri={TURLER} giderYururlukAy="2026-06" giderYetki giderler={[FAT, NORMAL]} />);
    vi.setSystemTime(new Date("2026-10-08T10:00:00"));
    fireEvent.click(screen.getByText("Göster"));
    const kart = screen.getByTestId("kdv-karsilastirma");
    expect(kart.textContent).toMatch(/− 100 ₺/);
    expect(kart.textContent).not.toMatch(/− 300 ₺/);
  });
});

describe("Spec 0182: tekrarlayan tanım", () => {
  function TH({ t0 = [], onState }) {
    const [tanimlar, setTanimlar] = useState(t0);
    onState?.(tanimlar);
    return <SettingsGiderTanimlari giderTanimlari={tanimlar} setGiderTanimlari={setTanimlar} giderTurleri={TURLER} tedarikciler={TED} calisanlar={[]}
      giderAyarlari={{}} serverPermissions={null} showToast={vi.fn()} />;
  }
  const yeniTanim = () => fireEvent.click(screen.getAllByRole("button", { name: /Yeni Tanım|Tanım Ekle/ })[0]);
  const tanimKaydet = () => fireEvent.click(screen.getAllByText("Kaydet").filter(e => e.closest("button")).pop());
  it("AC-19 / AC-34 / AC-41: tanım formunda kutu tutarın üstünde; işaretliyken etiket 'Tutar', yön ve oran yok, tevkifat pasif, seçimi temizlenir", () => {
    render(<TH />);
    yeniTanim();
    degis(L("Gider türü *"), "4");
    expect(kutu().compareDocumentPosition(L("Tutar")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(L("Bu fatura tevkifatlı"));
    degis(L("Tevkifat oranı"), "5/10");
    fireEvent.click(kutu());
    expect(screen.queryByLabelText("KDV oranı")).toBeNull();
    expect(screen.queryByText("Tutar KDV hariç mi, dâhil mi?")).toBeNull();
    expect(screen.getByText("Tutar")).toBeTruthy();
    expect(screen.queryByText(/Tutar \(KDV hariç\)/)).toBeNull();
    expect(L("Bu fatura tevkifatlı").checked).toBe(false);
    expect(L("Bu fatura tevkifatlı").disabled).toBe(true);
    expect(screen.getByTestId("tevkifat-faturasiz-nedeni").textContent).toBe(FATURASIZ_TEVKIFAT_NEDENI);
  });
  it("AC-35 / AC-20: faturasız tanımın kaydında oran 0, yön null; listede 'Faturasız', 'KDV %0' / 'KDV tarihe göre' / yön satırı yok", () => {
    let st;
    render(<TH onState={s => { st = s; }} />);
    yeniTanim();
    degis(L("Gider türü *"), "4");
    degis(screen.getByPlaceholderText("Örn. Fabrika binası kirası"), "Pazar");
    degis(L("Tutar"), "800");
    fireEvent.click(kutu());
    tanimKaydet();
    expect(st).toHaveLength(1);
    expect(st[0]).toMatchObject({ faturasiz: true, kdvOrani: 0, kdvYonu: null, tutar: 800 });
    expect(screen.getByTestId("tanim-faturasiz").textContent).toBe(FATURASIZ_TANIM_IBARESI);
    expect(screen.queryByTestId("tanim-kdv-yonu")).toBeNull();
    expect(document.body.textContent).not.toMatch(/KDV %0|KDV tarihe göre|KDV hariç girildi/);
  });
  it("AC-34: faturasız artı tevkifatlı tanım (eski kayıttan) reddedilir, hata tevkifat alanında", () => {
    let st;
    const T = { id: 61, turId: 4, ad: "Çelişkili", tutar: 800, kdvOrani: 0, kdvYonu: null, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [], faturasiz: true, tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 };
    render(<TH t0={[T]} onState={s => { st = s; }} />);
    fireEvent.click(screen.getAllByTitle("Düzenle")[0]);
    tanimKaydet();
    expect(st[0]).toBe(T);
    expect(screen.getByTestId("tanim-tevkifat-alani").textContent).toContain(FATURASIZ_TEVKIFAT_HATASI);
  });
  it("R18/5 (triyaj bulgu 1): faturasız tanımda kutu kaldırılınca oran boş ('tarihe göre') gelir ve tanım öyle kaydedilir", () => {
    let st;
    const T = { id: 63, turId: 4, ad: "Pazar", tutar: 800, kdvOrani: 0, kdvYonu: null, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [], faturasiz: true };
    render(<TH t0={[T]} onState={s => { st = s; }} />);
    fireEvent.click(screen.getAllByTitle("Düzenle")[0]);
    fireEvent.click(kutu());
    expect(L("KDV oranı").value).toBe("");
    expect(L("KDV oranı").getAttribute("placeholder")).toBe("tarihe göre");
    tanimKaydet();
    expect(st[0].kdvOrani).toBeNull();
    expect("faturasiz" in st[0]).toBe(false);
  });
  it("AC-42: faturasız tanım dokunulmadan düzenlenip kaydedilince işaret düşmez", () => {
    let st;
    const T = { id: 62, turId: 4, ad: "Pazar", tutar: 800, kdvOrani: 0, kdvYonu: null, baslangicAy: "2026-01", bitisAy: null, uretilenAylar: [], faturasiz: true };
    render(<TH t0={[T]} onState={s => { st = s; }} />);
    fireEvent.click(screen.getAllByTitle("Düzenle")[0]);
    expect(kutu().checked).toBe(true);
    tanimKaydet();
    expect(st[0]).toMatchObject({ faturasiz: true, kdvOrani: 0, kdvYonu: null });
  });
});

describe("Spec 0182: tedarikçi ekstresi", () => {
  it("AC-23: faturasız kalemin borç ayrıntısında KDV ve tevkifat satırı yok; kapanış matraha eşit", () => {
    render(<EkstrePenceresi baslik="Pazar Esnafı" tur="tedarikci" hesapla={(a) => tedarikciEkstresi(11, { giderler: [FAT], hareketler: [], turler: TURLER, yururlukAy: "2026-01", bugun: "2026-10-08", aralik: a })}
      hesapAdi={() => ""} onKalemdeGoster={vi.fn()} onClose={vi.fn()} />);
    const s = screen.getAllByTestId("ekstre-satiri").find(x => x.textContent.includes("Pazar alımı"));
    fireEvent.click(s);
    const a = s.closest('[data-testid="ekstre-kayit"]').querySelector('[data-testid="ekstre-ayrinti"]');
    const metin = within(a).queryAllByTestId(/ayrinti-(satir|kapanis)/).map(x => x.textContent);
    expect(metin.some(x => /KDV/.test(x))).toBe(false);
    expect(within(a).getByTestId("ayrinti-kapanis").textContent).toMatch(/1\.000/);
  });
});
