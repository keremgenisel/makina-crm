// @vitest-environment jsdom
// Spec 0183: kapatılan kutu kaydedilir. Kriterler GERÇEK kaydetme yolunu ölçer: kalem listesinden
// düzenleme açılır, kutu kaldırılır, Kaydet'e basılır ve YAZILAN GÖVDE sınanır (doğrulayıcıyı izole
// çağırmak yetmez, 0182 AC-5 bu yüzden kusuru kaçırdı).
process.env.TZ = "Europe/Istanbul";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { useState } from "react";
import { Giderler } from "../../src/components/Giderler";
import { giderKalemDogrula, turHaritasi, FATURASIZ_KUTU_ETIKETI, KISIT_KUTU_ETIKETI, KAPSAM_ETIKETI,
  FATURASIZ_LISTE_IBARESI, kalemKdv, odenecekTutar, kisitEtkiliMi, kalemTevkifat, kapsamAyOf, dovizKalemMi,
  DAVRANIS } from "../../src/lib/gider";
import { VERGI_KALEM_KILIDI } from "../../src/components/gider/DonemRaporu";
import { snapshotOnceki } from "../../src/lib/audit";

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-11T10:00:00")); });

const TURLER = [{ id: 1, ad: "Nakliye", davranis: "normal" }, { id: 2, ad: "Kira", davranis: "kira" },
  { id: 3, ad: "Personel", davranis: "personel" }];
const turMap = turHaritasi(TURLER);
const TED = [{ id: 11, ad: "Aras Nakliyat" }];
const KDV = [{ from: "2000-01-01", rate: 20 }];
const HESAP = [{ id: 51, ad: "Kasa", tur: "kasa", paraBirimi: "TRY", acilisBakiyesi: 0, kapali: false }];
const AYAR = { giderAyarlari: { yururlukAy: "2026-01", stopajOrani: 20 } };
let m = 7700;
const k = (f) => {
  const r = giderKalemDogrula({ tedarikciId: 11, tarih: "2026-12-01", turId: 1, ...f }, { turMap, tedarikciler: TED, uid: () => ++m });
  if (r.hatalar.length) throw new Error(JSON.stringify(r.hatalar));
  return r.kayit;
};

function Harness({ g0 = [], h0 = [], onState }) {
  const [giderler, setGiderler] = useState(g0);
  const [hesapHareketleri, setHesapHareketleri] = useState(h0);
  onState?.({ giderler, hesapHareketleri });
  return <Giderler giderler={giderler} setGiderler={setGiderler} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri}
    giderTanimlari={[]} setGiderTanimlari={vi.fn()} giderTurleri={TURLER} tedarikciler={TED} setTedarikciler={vi.fn()}
    calisanlar={[{ id: 21, ad: "Ali Veli", resmiMaliyet: 30000 }]} standardModels={[]} customModels={[]} appSettings={AYAR}
    kasaHesaplari={HESAP} kdvRates={KDV} rates={null} showToast={vi.fn()}
    satisVerisi={{ customers: [], services: [], partSales: [], payments: [], teklifler: [], dealers: [], yedekParcaSatislar: [] }} />;
}

// Personel kalemleri grup satırının altında gizlidir (K21); açılınca satırın kendi düğmeleri çizilir.
const calisanlariGoster = () => { const d = screen.queryByText("▸ Çalışanları göster"); if (d) fireEvent.click(d); };
const duzenle = () => { calisanlariGoster(); fireEvent.click(screen.getAllByTitle("Düzenle")[0]); };
const kaydet = () => fireEvent.click(screen.getAllByText("Kaydet").filter(e => e.closest("button")).pop());
const degis = (ad, v) => fireEvent.change(screen.getByLabelText(ad), { target: { value: v } });
const kutu = (ad) => screen.getByRole("checkbox", { name: ad });
// Kalemi aç, verilen değişikliği yap, kaydet ve yazılan gövdeyi döndür.
const duzenleyipKaydet = (kalem, degisiklik = () => {}, h0 = []) => {
  let st;
  render(<Harness g0={[kalem]} h0={h0} onState={s => { st = s; }} />);
  duzenle();
  degisiklik();
  kaydet();
  return { govde: st.giderler.find(x => x.id === kalem.id), st };
};

const FATURASIZ = k({ id: 1, tutar: "1.000", kdvOrani: "20", aciklama: "Nakliye", faturasiz: true });
// Taksitli faturasız kalem (AC-27): iki satır, ikisi de ödenmiş.
const FATURASIZ_TAKSITLI = k({ id: 6, tutar: "1.000", kdvOrani: "20", aciklama: "Nakliye taksit", faturasiz: true, taksitSayisi: "2", sonOdemeTarihi: "2026-12-20" });
const KISITLI = k({ id: 2, tutar: "1.000", kdvOrani: "20", aciklama: "Binek", kisitliGider: true, indirilebilirOran: "70" });
const TEVKIFATLI = k({ id: 3, tutar: "1.000", kdvOrani: "20", aciklama: "Tevkifat", tevkifatli: true, tevkifatPay: 5, tevkifatPayda: 10 });
const KAPSAMLI = k({ id: 4, tutar: "1.200", kdvOrani: "20", aciklama: "Sigorta", dagitimAy: "12" });
const DOVIZLI = k({ id: 5, tutar: "100", kdvOrani: "20", aciklama: "İthal", paraBirimi: "USD", kur: "34,5", kurKaynak: "elle" });
const KIRA = { ...k({ id: 7, turId: 2, tedarikciId: null, tutar: "20.000", kdvOrani: "20", stopajOrani: "20", girisYonu: "brut", aciklama: "Kira" }),
  atamaTur: "makina", makinaTur: "stok", makinaId: 9 };
// Personel kaleminde saklı kapsam (0092 R8/2): doğrulayıcı o davranışta anahtarı yazmadığı için kayda elle eklenir.
const PERSONEL = { ...k({ id: 8, turId: 3, tedarikciId: null, calisanId: 21, resmiTutar: "30.000", aciklama: "Maaş" }), dagitimAy: 6 };

describe("Spec 0183: kaydetme yolu", () => {
  it("AC-1 / AC-2: faturasız kutusu kaldırılınca bayrak gövdede yok, KDV hesaplanır, ödenecek matrah artı KDV", () => {
    const { govde } = duzenleyipKaydet(FATURASIZ, () => fireEvent.click(kutu(FATURASIZ_KUTU_ETIKETI)));
    expect("faturasiz" in govde).toBe(false);
    expect(govde.kdvOrani).toBe(20);
    expect(kalemKdv(govde, DAVRANIS.NORMAL)).toBe(200);
    expect(odenecekTutar(govde, DAVRANIS.NORMAL)).toBe(1200);
  });
  it("AC-3: aynı kalem listede KDV tutarını ve oranını gösterir, 'faturasız' ibaresi çizilmez", () => {
    duzenleyipKaydet(FATURASIZ, () => fireEvent.click(kutu(FATURASIZ_KUTU_ETIKETI)));
    const liste = screen.getByTestId("kalem-listesi");
    expect(within(liste).queryByTestId("kdv-faturasiz")).toBeNull();
    expect(within(liste).queryByText(FATURASIZ_LISTE_IBARESI)).toBeNull();
    expect(within(liste).getAllByText("200 ₺").length).toBeGreaterThan(0);
    expect(within(liste).getByText("%20")).toBeTruthy();
  });
  it("AC-4: kısıt kutusu kaldırılınca iki alan gövdede yok, rozet ve özet satırları çizilmez", () => {
    const { govde } = duzenleyipKaydet(KISITLI, () => fireEvent.click(kutu(KISIT_KUTU_ETIKETI)));
    expect("kisitliGider" in govde).toBe(false);
    expect("indirilebilirOran" in govde).toBe(false);
    expect(kisitEtkiliMi(govde, DAVRANIS.NORMAL)).toBe(false);
    expect(screen.queryByTestId("kisitli-rozeti")).toBeNull();
  });
  it("AC-5: tevkifat kutusu kaldırılınca üç alan gövdede yok ve tevkifat sıfır", () => {
    const { govde } = duzenleyipKaydet(TEVKIFATLI, () => fireEvent.click(kutu("Bu fatura tevkifatlı")));
    for (const a of ["tevkifatli", "tevkifatPay", "tevkifatPayda"]) expect(a in govde).toBe(false);
    expect(kalemTevkifat(govde, DAVRANIS.NORMAL)).toBe(0);
    expect(govde.taksitler.some(t => t.hedef === "tevkifat")).toBe(false);
  });
  it("AC-6: kapsadığı ay sayısı boşaltılınca anahtar gövdede yok ve rozet çizilmez", () => {
    const { govde } = duzenleyipKaydet(KAPSAMLI, () => degis(KAPSAM_ETIKETI, ""));
    expect("dagitimAy" in govde).toBe(false);
    expect(kapsamAyOf(govde, DAVRANIS.NORMAL)).toBe(1);
    expect(screen.queryByTestId("kapsam-rozeti")).toBeNull();
  });
  it("AC-7: faturasız kaldırılıp aynı kayıtta tevkifat işaretlenince kayıt faturalı ve tevkifatlı olur", () => {
    const { govde } = duzenleyipKaydet(FATURASIZ, () => {
      fireEvent.click(kutu(FATURASIZ_KUTU_ETIKETI));
      fireEvent.click(kutu("Bu fatura tevkifatlı"));
      fireEvent.change(screen.getByLabelText("Tevkifat oranı"), { target: { value: "5/10" } });
    });
    expect("faturasiz" in govde).toBe(false);
    expect(govde.tevkifatli).toBe(true);
    expect(kalemTevkifat(govde, DAVRANIS.NORMAL)).toBe(100);
  });
  it("AC-8: döviz kalem TL'ye çevrilince üç alan gövdede yok", () => {
    const { govde } = duzenleyipKaydet(DOVIZLI, () => {
      fireEvent.change(screen.getByLabelText("Para birimi"), { target: { value: "TRY" } });
      degis("Tutar", "3.450");
    });
    for (const a of ["dovizTutar", "kur", "paraBirimi"]) expect(a in govde).toBe(false);
    expect(dovizKalemMi(govde)).toBe(false);
  });
  it("AC-9: döviz kipi açıkken üç alan bugünkü değerleriyle yazılır", () => {
    const { govde } = duzenleyipKaydet(DOVIZLI);
    expect(govde.paraBirimi).toBe("USD");
    expect(govde.dovizTutar).toBe(100);
    expect(govde.kur).toBe(34.5);
  });
  it("AC-11 / AC-24: personelde saklı kapsam durur, kirada atama kalıntısı düşer", () => {
    expect(duzenleyipKaydet(PERSONEL).govde.dagitimAy).toBe(6);
    cleanup();
    const { govde } = duzenleyipKaydet(KIRA);
    for (const a of ["atamaTur", "makinaTur", "makinaId"]) expect(a in govde).toBe(false);
  });
  it("AC-26: türü kutusu olmayan davranışa çevrilince bayrak kalıntısı düşer", () => {
    const { govde } = duzenleyipKaydet(FATURASIZ, () => {
      degis("Gider türü *", "2");
      degis("Brüt kira", "20.000");
    });
    expect("faturasiz" in govde).toBe(false);
  });
  it("AC-29: geçersiz saklı kapsam değeri düzeltmeden sonra düşer", () => {
    const { govde } = duzenleyipKaydet({ ...KAPSAMLI, dagitimAy: 99 });
    expect("dagitimAy" in govde).toBe(false);
    expect(kapsamAyOf(govde, DAVRANIS.NORMAL)).toBe(1);
  });
  it("AC-13: yeni kalem kolu değişmez (eski kayıt yok, birleştirme yok)", () => {
    let st;
    render(<Harness onState={s => { st = s; }} />);
    fireEvent.click(screen.getAllByText("Yeni Gider")[0]);
    degis("Gider türü *", "1");
    degis("Tutar", "750");
    kaydet();
    expect(st.giderler).toHaveLength(1);
    expect("faturasiz" in st.giderler[0]).toBe(false);
    expect(st.giderler[0]).toMatchObject({ tutar: 750, kdvOrani: 20, turId: 1 });
  });
});

describe("Spec 0183: ödeme ve iz", () => {
  const odeme = (kalem, tutar) => [{ id: "h1", tur: "odeme", tarih: "2026-12-05", tutar, hesapId: 51, giderId: kalem.id, yontem: "Nakit" }];
  it("AC-18: faturasız kutusu kaldırılan ödemeli kalemde ödeme hareketleri değişmez", () => {
    const h0 = odeme(FATURASIZ, 400);
    const { st } = duzenleyipKaydet(FATURASIZ, () => fireEvent.click(kutu(FATURASIZ_KUTU_ETIKETI)), h0);
    expect(st.hesapHareketleri).toEqual(h0);
  });
  it("AC-27: tam ödenmiş taksitli kalemde faturasız kutusu kaldırılınca KDV kadar yeni taksit doğar", () => {
    const h0 = FATURASIZ_TAKSITLI.taksitler.map((t, i) => ({ id: `ht${i}`, tur: "odeme", tarih: "2026-12-05", tutar: t.tutar, hesapId: 51, giderId: FATURASIZ_TAKSITLI.id, taksitId: t.id, yontem: "Nakit" }));
    const { govde, st } = duzenleyipKaydet(FATURASIZ_TAKSITLI, () => fireEvent.click(kutu(FATURASIZ_KUTU_ETIKETI)), h0);
    expect(st.hesapHareketleri).toEqual(h0); // ödeme hareketleri değişmez
    expect(govde.taksitler.length).toBe(3); // ödenmiş iki satır korunur, KDV kadar üçüncü satır doğar
    expect(govde.taksitler.map(t => t.tutar)).toEqual([500, 500, 200]);
    expect(odenecekTutar(govde, DAVRANIS.NORMAL)).toBe(1200);
  });
  it("AC-27: satırsız tam ödenmiş kalemde yeni satır doğmaz, kalan KDV kadar açılır", () => {
    const h0 = odeme(FATURASIZ, 1000);
    const { govde, st } = duzenleyipKaydet(FATURASIZ, () => fireEvent.click(kutu(FATURASIZ_KUTU_ETIKETI)), h0);
    expect(st.hesapHareketleri).toEqual(h0);
    expect(govde.taksitler).toEqual([]);
    expect(odenecekTutar(govde, DAVRANIS.NORMAL)).toBe(1200);
  });
  it("AC-18/2: ödenmiş tevkifat taksidi olan kalemde kutuyu kaldırmak reddedilir", () => {
    const tvTaksit = TEVKIFATLI.taksitler.find(t => t.hedef === "tevkifat");
    const h0 = [{ id: "h2", tur: "odeme", tarih: "2026-12-05", tutar: tvTaksit.tutar, hesapId: 51, giderId: TEVKIFATLI.id, taksitId: tvTaksit.id, yontem: "Nakit" }];
    let st;
    render(<Harness g0={[TEVKIFATLI]} h0={h0} onState={s => { st = s; }} />);
    duzenle();
    fireEvent.click(kutu("Bu fatura tevkifatlı"));
    kaydet();
    expect(st.giderler[0].tevkifatli).toBe(true); // kayıt yazılmadı
    expect(screen.getAllByText(/Ödenmiş taksitlerin toplamı/).length).toBeGreaterThan(0);
  });
  it("AC-19: iz kaydının onceki anlık görüntüsü zenginleştirilmiş kalemi taşır", () => {
    // snapshotOnceki kaydın tamamını kopyalar; zenginleştirilmiş kalemde türetilmiş alan da içindedir.
    const zengin = { ...FATURASIZ, _odenen: { ana: 400 } };
    expect(snapshotOnceki(zengin)).toEqual(zengin);
    expect(snapshotOnceki(zengin)).not.toBe(zengin);
  });
  it("AC-21: vergi dönemine bağlı kalemin kilidi bugünkü metinle çalışır", () => {
    const vergili = { ...FATURASIZ, id: 20, vergiDonemId: 3 };
    let st;
    render(<Harness g0={[vergili, FATURASIZ]} onState={s => { st = s; }} />);
    // Vergi bağlı kalemde düzenle düğmesi çizilmez (0178 triyaj bulgu 1); metin sabiti yerinde.
    expect(typeof VERGI_KALEM_KILIDI).toBe("string");
    expect(VERGI_KALEM_KILIDI.length).toBeGreaterThan(10);
    expect(screen.getAllByTitle("Düzenle").length).toBe(1);
    expect(st.giderler.length).toBe(2);
  });
});
