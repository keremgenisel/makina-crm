import { useState, useMemo } from "react";
import { uid, fmtTR, fmtCur, today, withoutDeleted } from "../lib/utils";
import { makeCanDo } from "../lib/permissions";
import { logAction, snapshotOnceki, hareketDuzenlemeKaydi } from "../lib/audit";
import { bozdurmaKurOnerisi, bozdurmaYamasi, kurGirdisi, KUR_KAYNAK, ONERI_BUGUN_IBARESI, dovizAlanlariYaz, dovizAlanlariOf, dovizOdemeMi, bozdurmaMi,
  dovizOdemeIbaresi, bozdurmaIbaresi, dovizIzAyrintisi } from "../lib/doviz";
import { tl, turHaritasi, davranisOf, DAVRANIS } from "../lib/gider";
import { odemeGirisiYaz } from "../lib/formOdemesi";
import { hareketGruplari, hareketHedefPaylari } from "../lib/odemeYontemi";
import { hesabiSilinmisMi, HESAP_TURLERI, HESAP_TUR_AD, HESAPSIZ_NOTU, hesapDogrula, hesapBakiyeleri, hesapKullanimi, virmanDogrula, secilebilirHesaplar, hesapsizOzeti, kapsamAnahtari, kapsamGirisAnahtari, kapsamGirisi, denemeDonemiAcik, denemeDonemiBitisi, hesapTasimaPlani, hareketDuzenlemeDurumu, tahsilatSatiriIbaresi, VERILEN_CEK_IBARESI, KAPALI_HESAP_NEDENI, avansSilinebilirMi, tedarikciAvansSilinebilirMi, tedarikciAvansSinirMetni, AVANS_YON, DUZELTME_TUR, DUZELTME_TUR_ADI, DUZELTME_KAPALI_NEDENI, duzeltmePlani, duzeltmeYonAdi, duzeltmeIbaresi, hareketParaBirimi } from "../lib/kasa";
import { HesapSilPenceresi } from "./kasa/HesapSilPenceresi";
import { BakiyeDuzeltPenceresi } from "./kasa/BakiyeDuzeltPenceresi";
import { SATIS_KAYNAK, tahsilatGunuAta, tahsilatGunuSorulurMu, tahsilatGunuEksikMi, TAHSILAT_GUNU_EKSIK, TAHSILAT_GUNU_DUZELTILDI } from "../lib/satisTahsilat";
import { KasaTahsilatGunu } from "./kasa/TahsilatHesap";
import { useBugun } from "../hooks/useBugun";
import { Icon, Btn, Field, Input, Select, Modal, ConfirmDialog, LockConflict, Pagination, TutarInput } from "./ui";
import { usePagination } from "../hooks/usePagination";
import { useLock } from "../hooks/useLock";
import { useKilitListesi } from "../hooks/useKilitListesi";
import { kilitRedMesaji } from "../lib/kilitAlanlari";
import { KartBolum, BosDurum, UyariSeridi, HataMetni, Ipucu, Segment } from "./tasarim";
import { hedefEtiketi, cokHedefliMi, taksitAdi, tutarMetni } from "./gider/GiderAlanlari";
import { CalisanAvanslari, AvansFormu } from "./kasa/CalisanAvanslari";
import { TedarikciAvanslari, tedarikciAvansIzi } from "./kasa/TedarikciAvanslari";
import { OrtakCarileri, OrtakCariFormu, ortakCariIzi } from "./kasa/OrtakCarileri";
import { IadeOdemeFormu } from "./kasa/IadeOdemeFormu";
import { IADE_ODEME_TUR, IADE_ODEME_TUR_ADI } from "../lib/iade";
import { ORTAK_CARI_TUR, TEMETTU_STOPAJ_TUR, ORTAK_CARI_YON, ORTAK_CARI_METIN, temettuHareketiMi, temettuIslemKimlikleri, TEMETTU_ISLEM_SILME_NOTU } from "../lib/ortakCari";
import { OdemeKayitPenceresi } from "./gider/OdemeKayitPenceresi";
import { GiderKasaRaporuDugmesi } from "./rapor/GiderKasaRaporuDugmesi";
import { CekPortfoyu } from "./cek/CekPortfoyu";

// Kasa üst sekmesi (spec 0024 A; R1, R7, R8, R15, R16; C1, C5, C6). Hesaplar (kasa, banka, kredi kartı), yürüyen
// bakiyeli hareket listesi ve virman. Bakiye saklanmaz, hareketlerden türer (lib/kasa.js). Yalnız gider yetkisi +
// Finans sekmesi olan kullanıcıya görünür (App: kasaYetki). Hesap işlemleri `kasa_hesap`, virman `virman` ister.
const PARA_BIRIMLERI = [{ value: "TRY", label: "TL" }, { value: "USD", label: "USD" }, { value: "EUR", label: "EUR" }];
const SEMBOL = { TRY: "₺", USD: "$", EUR: "€" };
const para = (n, pb) => fmtCur(n, pb || "TRY");
// Spec 0058 R2, R8 (AC-28): ekranda birebir yazılan iki cümle.
export const KAPSAM_DISI_ACIKLAMA = "Kapsam dışı bırakmak kaydı silmez ve hiçbir tutarı değiştirmez; yalnız bu listeden çıkarır.";
export const KAPSAM_SUZGEC_FARKI = "Başlangıç tarihi geçici bir süzgeçtir, kapsam dışı bırakmak kalıcı bir karardır.";
// Spec 0056 R3, R13 (AC-31, AC-32): ekranda birebir yazılan iki metin.
export const denemeDonemiMetni = (bitis) => `Deneme dönemi ${bitis.split("-").reverse().join(".")}'de biter. O tarihten sonra hareketi olan hesap silinemez, yalnız kapatılabilir.`;
export const ACILIS_BAKIYE_IPUCU = "Bakiye hareketlerden hesaplanır, doğrudan yazılamaz; bir hesabın başlangıç rakamını açılış bakiyesiyle ayarlayın.";
const BOS_KAPSAM = []; // sabit kimlik: her çizimde yeni dizi bellekteki özeti boşa düşürürdü (0051 triyaj)
const bosHesap = () => ({ id: null, ad: "", tur: "banka", paraBirimi: "TRY", acilisBakiyesi: "", acilisTarihi: today(), kapali: false });

const HesapFormu = ({ hesap, hesaplar, hareketVar, onKaydet, onClose }) => {
  const [form, setForm] = useState(() => (hesap
    ? { ...hesap, acilisBakiyesi: tutarMetni(hesap.tur === "kart" ? Math.abs(Number(hesap.acilisBakiyesi) || 0) : hesap.acilisBakiyesi) }
    : bosHesap()));
  const [hatalar, setHatalar] = useState({});
  const set = (patch) => setForm(f => ({ ...f, ...patch }));
  const kaydet = () => {
    const r = hesapDogrula(form, hesaplar, { hareketVar });
    if (!r.kayit) { setHatalar(r.hatalar); return; }
    onKaydet(r.kayit);
  };
  const kart = form.tur === "kart";
  return (
    <Modal title={form.id == null ? "Yeni Hesap" : "Hesabı Düzenle"} onClose={onClose} wide
      footer={<div style={{ display: "flex", gap: 8 }}><Btn variant="ghost" onClick={onClose}>İptal</Btn><Btn onClick={kaydet}><Icon name="check" size={14} /> Kaydet</Btn></div>}>
      <div data-testid="hesap-formu" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Hesap adı *"><Input value={form.ad} onChange={e => set({ ad: e.target.value })} placeholder="Örn. Merkez Kasa, Ziraat Bankası" /></Field>
          <HataMetni>{hatalar.ad}</HataMetni>
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Hesap türü">
            <Segment ariaLabel="Hesap türü" kip="dugme" options={HESAP_TURLERI} value={form.tur} onChange={v => set({ tur: v })} />
          </Field>
          <HataMetni>{hatalar.tur}</HataMetni>
        </div>
        <div>
          <Field label="Para birimi">
            <Select value={form.paraBirimi} disabled={hareketVar} onChange={e => set({ paraBirimi: e.target.value })}>
              {PARA_BIRIMLERI.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </Select>
          </Field>
          {hatalar.paraBirimi ? <HataMetni>{hatalar.paraBirimi}</HataMetni> : hareketVar ? <Ipucu>Hareketi olan hesabın para birimi değiştirilemez.</Ipucu> : null}
        </div>
        <div>
          <Field label={kart ? "Açılış borcu" : "Açılış bakiyesi"}>
            <TutarInput ariaLabel={kart ? "Açılış borcu" : "Açılış bakiyesi"} value={form.acilisBakiyesi} onChange={v => set({ acilisBakiyesi: v })} sym={SEMBOL[form.paraBirimi] || "₺"} />
          </Field>
          <Ipucu>{kart ? "Kredi kartında açılış tutarı borç olarak girilir." : "Hesabın takibe başladığı günkü bakiyesi."}</Ipucu>
          <div data-testid="acilis-bakiye-ipucu"><Ipucu>{ACILIS_BAKIYE_IPUCU}</Ipucu></div>
        </div>
        <div>
          <Field label="Açılış tarihi"><Input type="date" value={form.acilisTarihi || ""} onChange={e => set({ acilisTarihi: e.target.value })} /></Field>
        </div>
      </div>
    </Modal>
  );
};

// Spec 0073 C1, R2 (AC-2): aynı form düzenleme kipinde (`hareket` verilir) açılır; iki hesap da düzenlenir, kimlik korunur.
// Spec 0152 R9–R11, R14/2 (Karar 22, AC-14–AC-17, AC-35, AC-36, AC-51): pencerenin adı "Virman / Bozdurma"; giren hesap
// bütün açık hesaplardır, farklı para birimi seçilince kur bölümü açılır (öneri bozdurmaKurOnerisi'nden, iki döviz arasında
// yok). Kayıt `virman` türüyle; alanlar tek yazıcıdan (aynı para birimine dönen düzenlemede karşı bacak silinir).
export const VIRMAN_PENCERE_BASLIGI = "Virman / Bozdurma";
const VirmanFormu = ({ hesaplar, onKaydet, onClose, hareket = null, rates = null, ratesErr = false }) => {
  const duzenle = !!hareket;
  // Düzenlemede hareketin kapalı hesapları da listede görünür (seçili değer boş kalmasın); doğrulama onları reddeder (R27).
  const acik = hesaplar.filter(h => !h.kapali || (duzenle && [hareket.hesapId, hareket.karsiHesapId].some(id => String(id) === String(h.id))));
  const [form, setForm] = useState(() => (duzenle
    ? { hesapId: hareket.hesapId ?? "", karsiHesapId: hareket.karsiHesapId ?? "", tarih: hareket.tarih || "", tutar: hareket.tutar == null ? "" : String(hareket.tutar).replace(".", ","), aciklama: hareket.aciklama || "",
      ...(bozdurmaMi(hareket) ? { kur: kurGirdisi(hareket.kur), kurKaynak: KUR_KAYNAK.TURETILEN, karsiTutar: String(hareket.karsiTutar).replace(".", ",") } : {}) }
    : { hesapId: acik[0]?.id ?? "", karsiHesapId: "", tarih: today(), tutar: "", aciklama: "" }));
  const [hatalar, setHatalar] = useState({});
  const kapaliHesap = duzenle && hesaplar.some(h => h.kapali && [hareket.hesapId, hareket.karsiHesapId].some(id => String(id) === String(h.id)));
  // Spec 0064 R6, R26 (AC-8, AC-27): yalnız KAYNAK hesap kilitlenir; kimlik formda seçildiği için kilit burada, seçim
  // değişince yenisi alınır. Hedef hesap kilitlenmez. Spec 0073 R14 (Q7, AC-45): düzenlemede pencere boyunca ESKİ kaynak
  // hesabın kilidi tutulur; yeni kaynak hesap kayıt anında anlık denetimle sınanır (Kasa.virmanDuzenle).
  const kilitId = duzenle ? hareket.hesapId : form.hesapId;
  const { lockConflict: kaynakKilidi, forceAcquire: kaynakKilidiDevral } = useLock("kasa_hesap", kilitId === "" || kilitId == null ? null : kilitId);
  const set = (patch) => setForm(f => ({ ...f, ...patch }));
  const cikan = acik.find(h => String(h.id) === String(form.hesapId));
  const girenler = cikan ? acik.filter(h => String(h.id) !== String(cikan.id)) : [];
  const idBul = (v) => acik.find(h => String(h.id) === v)?.id ?? "";
  const giren = acik.find(h => String(h.id) === String(form.karsiHesapId));
  const cpb = cikan?.paraBirimi || "TRY", gpb = giren?.paraBirimi || "TRY";
  const bozdurma = !!(cikan && giren && cpb !== gpb);
  const oneri = bozdurma ? bozdurmaKurOnerisi(cpb, gpb, rates, ratesErr) : { deger: null, neden: null };
  // Hesap değişince kur bölümü yeniden kurulur: bozdurmada öneri (varsa) gelir, aynı para biriminde alanlar boşalır.
  // Triyaj (R14, AC-41): çıkan ve giren para birimi çifti değişmediyse (yalnız aynı cinsten başka hesap seçildi) kur ve karşı
  // tutar korunur, yalnız hesap kimliği değişir.
  const pbCifti = (f) => {
    const c = acik.find(h => String(h.id) === String(f.hesapId)), g = acik.find(h => String(h.id) === String(f.karsiHesapId));
    return c && g ? `${c.paraBirimi || "TRY"}>${g.paraBirimi || "TRY"}` : null;
  };
  const hesapYamasi = (f, onceki) => {
    const c = acik.find(h => String(h.id) === String(f.hesapId)), g = acik.find(h => String(h.id) === String(f.karsiHesapId));
    if (!c || !g || (c.paraBirimi || "TRY") === (g.paraBirimi || "TRY")) return { ...f, kur: "", kurKaynak: null, karsiTutar: "" };
    if (onceki && pbCifti(onceki) === pbCifti(f) && String(f.kur ?? "").trim() !== "") return f;
    const o = bozdurmaKurOnerisi(c.paraBirimi || "TRY", g.paraBirimi || "TRY", rates, ratesErr);
    const t = { ...f, kur: o.deger ? kurGirdisi(o.deger) : "", kurKaynak: o.deger ? KUR_KAYNAK.ONERI : null };
    return { ...t, ...bozdurmaYamasi(t, "tutar", t.tutar) };
  };
  const kaydet = () => {
    if (kaynakKilidi) return;
    const r = virmanDogrula(form, hesaplar);
    if (!r.kayit) { setHatalar(r.hatalar); return; }
    onKaydet(duzenle ? dovizAlanlariYaz({ ...hareket, ...r.kayit, id: hareket.id }, dovizAlanlariOf(r.kayit)) : r.kayit);
  };
  return (
    <Modal title={duzenle ? `${VIRMAN_PENCERE_BASLIGI} · Düzenle` : VIRMAN_PENCERE_BASLIGI} onClose={onClose} wide
      footer={<div style={{ display: "flex", gap: 8 }}><Btn variant="ghost" onClick={onClose}>İptal</Btn><Btn onClick={kaydet} disabled={!!kaynakKilidi}><Icon name="check" size={14} /> {duzenle ? "Değişiklikleri Kaydet" : "Virmanı Kaydet"}</Btn></div>}>
      {kaynakKilidi && <LockConflict lockedBy={kaynakKilidi.lockedBy} lockedAt={kaynakKilidi.lockedAt} onForce={kaynakKilidiDevral} onCancel={onClose} />}
      {kapaliHesap && <div style={{ marginBottom: 12 }}><UyariSeridi aile="uyari" testId="kapali-hesap-notu" metin={KAPALI_HESAP_NEDENI} /></div>}
      <div data-testid="virman-formu" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <div>
          <Field label="Çıkan hesap">
            <Select aria-label="Çıkan hesap" value={form.hesapId} onChange={e => setForm(f => hesapYamasi({ ...f, hesapId: idBul(e.target.value), karsiHesapId: "" }, f))}>
              {acik.map(h => <option key={h.id} value={h.id}>{h.ad} ({h.paraBirimi})</option>)}
            </Select>
          </Field>
          <HataMetni>{hatalar.hesapId}</HataMetni>
        </div>
        <div>
          <Field label="Giren hesap">
            <Select aria-label="Giren hesap" value={form.karsiHesapId} onChange={e => setForm(f => hesapYamasi({ ...f, karsiHesapId: idBul(e.target.value) }, f))}>
              <option value="">Hesap seçin</option>
              {girenler.map(h => <option key={h.id} value={h.id}>{h.ad} ({h.paraBirimi})</option>)}
            </Select>
          </Field>
          {hatalar.karsiHesapId ? <HataMetni>{hatalar.karsiHesapId}</HataMetni> : cikan && !girenler.length ? <Ipucu>Başka açık hesap yok.</Ipucu> : <Ipucu>Farklı para birimindeki hesap seçilirse bozdurma olur ve kur sorulur.</Ipucu>}
        </div>
        <div>
          <Field label="Tarih"><Input type="date" value={form.tarih} onChange={e => set({ tarih: e.target.value })} /></Field>
          <HataMetni>{hatalar.tarih}</HataMetni>
        </div>
        <div>
          <Field label={bozdurma ? `Çıkan tutar (${cpb})` : "Tutar"}><TutarInput ariaLabel="Virman tutarı" value={form.tutar} onChange={v => set(bozdurma ? bozdurmaYamasi(form, "tutar", v) : { tutar: v })} invalid={!!hatalar.tutar} sym={SEMBOL[cikan?.paraBirimi] || "₺"} /></Field>
          <HataMetni>{hatalar.tutar}</HataMetni>
        </div>
        {bozdurma && (
          <>
            <div data-testid="bozdurma-kur">
              <Field label={`Kur (1 ${cpb} = ? ${gpb})`}><Input aria-label="Bozdurma kuru" inputMode="decimal" value={form.kur ?? ""} onChange={e => set(bozdurmaYamasi(form, "kur", e.target.value))} /></Field>
              {hatalar.kur ? <HataMetni>{hatalar.kur}</HataMetni>
                : !String(form.kur ?? "").trim() && oneri.neden ? <Ipucu><span data-testid="bozdurma-kur-nedeni">{oneri.neden}</span></Ipucu> : null}
            </div>
            <div data-testid="bozdurma-karsi">
              <Field label={`Giren hesaba eklenecek (${gpb})`}><TutarInput ariaLabel="Giren tutar" value={form.karsiTutar ?? ""} onChange={v => set(bozdurmaYamasi(form, "karsiTutar", v))} invalid={!!hatalar.karsiTutar} sym={SEMBOL[gpb] || gpb} /></Field>
              <HataMetni>{hatalar.karsiTutar}</HataMetni>
            </div>
            <div style={{ gridColumn: "1 / -1" }}><Ipucu>{ONERI_BUGUN_IBARESI}</Ipucu></div>
          </>
        )}
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Açıklama"><Input value={form.aciklama} onChange={e => set({ aciklama: e.target.value })} placeholder="İsteğe bağlı" /></Field>
          <Ipucu>Virman ve bozdurma gider ya da gelir değildir; yalnız iki hesabın bakiyesini değiştirir (kur farkı kâr zarara yazılmaz).</Ipucu>
        </div>
      </div>
    </Modal>
  );
};

export const Kasa = ({
  kasaHesaplari = [], setKasaHesaplari, hesapHareketleri = [], setHesapHareketleri, payments = [], customers = [],
  // Spec 0151 triyaj (bulgu 3): çöpteki hesapların para birimi (hesabı silinmiş düzeltmenin tutarı kendi para biriminde yazılsın).
  hamKasaHesaplari = null,
  // Spec 0152 R4/2, P8 (AC-32): günün kuru; bozdurma penceresi ve ödeme düzenleme penceresi önerisi buradan.
  rates = null, ratesErr = false,
  giderler = [], giderTurleri = [], tedarikciler = [], tumTedarikciler = null, serverPermissions = null, showToast = () => {},
  // Spec 0024 B: çalışan avansları (silinmişler dahil, C8) ve ekstre kapsamı için yürürlük ayı.
  calisanlar = [], yururlukAy = null,
  // Spec 0168: ortaklar listesi ve vergi ayarı (temettü stopaj oranı).
  ortaklar = [], vergiAyarlari = undefined,
  iadeler = [], // spec 0171 R23/2: iade geri ödemesinin satırı ve düzenlemesi (canlı iadeler)
  // Spec 0064 R14, R15: anlık işlemlerde "başkasının kilidinde mi" denetimi için oturumdaki kullanıcı.
  aktifKullanici = "",
  // Spec 0040: çek portföyü görünümü.
  cekler = [], setCekler = null, giderAyarlari = {},
  // Spec 0044: servis, Extra Kalıp ve yedek parça tahsilatları (bakiye, hesapsız liste ve hesap ataması).
  services = [], setServices = null, partSales = [], setPartSales = null, yedekParcaSatislar = [], setYedekParcaSatislar = null,
  dealers = [], factory = null, kdvRates = undefined,
  // Spec 0047: Aylık Gider ve Kasa Raporu (Kasa yalnız kasa yetkisiyle çizilir).
  giderKasaRaporVerisi = null,
  // Spec 0058: kasa iş listesinden kapsam dışı bırakılan hesapsız kayıtlar (setter yoksa salt okunur).
  kasaKapsamDisi = BOS_KAPSAM, setKasaKapsamDisi = null,
  // Spec 0056: hesap taşımada makina tahsilatlarının hesap bağı da değişir.
  setPayments = null,
  // Spec 0026 R3: genel aramadan gelinirse görünüm, seçili hesap ve çek portföyünün yönü (vurgu/odak yok, X8).
  baslangicGorunum = "hesaplar", baslangicHesapId = null, baslangicCekYon = null,
}) => {
  const [gorunum, setGorunum] = useState(baslangicGorunum || "hesaplar");
  const canDo = makeCanDo(serverPermissions, "giderActions");
  const [secili, setSecili] = useState(baslangicHesapId);
  const [hesapFormu, setHesapFormu] = useState(null); // null | {hesap}
  const [virmanAcik, setVirmanAcik] = useState(false);
  const [silinecek, setSilinecek] = useState(null);
  const bugun = useBugun();
  // Spec 0044 R15: motorun tek veri nesnesi (ad çözümü motorda, R10).
  // Spec 0078 R36: bakiye ve hesap kullanımı canlı çekleri sayar (çöpteki verilen çek R35 yüzünden canlı hareket taşımaz).
  const veri = useMemo(() => ({ payments, services, partSales, yedekParcaSatislar, customers, dealers, factory, kdvRates, bugun, cekler: withoutDeleted(cekler) }),
    [payments, services, partSales, yedekParcaSatislar, customers, dealers, factory, kdvRates, bugun, cekler]);
  const bakiyeler = useMemo(() => hesapBakiyeleri(kasaHesaplari, hesapHareketleri, veri), [kasaHesaplari, hesapHareketleri, veri]);
  // Spec 0051 A (R1–R7): hesapsız iş listesi başlangıç tarihinden (Gider Ayarları) sonrasını gösterir; tarihsiz kayıt her
  // zaman görünür. "Hepsini göster" ekran içi geçici anahtardır (ayarı değiştirmez, hatırlanmaz, R7). Bakiye eşiği görmez.
  const esik = giderAyarlari?.hesapsizBaslangic || "";
  const [hepsiniGoster, setHepsiniGoster] = useState(false);
  // Spec 0058 R13: önce kapsam dışı ayıklanır, sonra eşik; sayılar ve listeler yalnız kapsamdakileri gösterir.
  const kapsamListesi = Array.isArray(kasaKapsamDisi) ? kasaKapsamDisi : BOS_KAPSAM;
  const hesapsizO = useMemo(() => hesapsizOzeti(hesapHareketleri, veri, kasaHesaplari, hepsiniGoster ? null : esik || null, kapsamListesi),
    [hesapHareketleri, veri, kasaHesaplari, hepsiniGoster, esik, kapsamListesi]);
  // Triyaj: eşik bilgisi bellekte; anahtar kapalıyken süzülmüş özetin kendisidir (aynı hesap ikinci kez yapılmaz).
  const esikBilgisi = useMemo(() => (!esik ? null : hepsiniGoster ? hesapsizOzeti(hesapHareketleri, veri, kasaHesaplari, esik, kapsamListesi) : hesapsizO),
    [esik, hepsiniGoster, hesapsizO, hesapHareketleri, veri, kasaHesaplari, kapsamListesi]);
  const hesapsiz = hesapsizO.odeme, hesapsizTahsilat = hesapsizO.tahsilat, kapsamDisiO = hesapsizO.kapsamDisi;
  const [tahsilatListesiAcik, setTahsilatListesiAcik] = useState(false);
  const [odemeListesiAcik, setOdemeListesiAcik] = useState(false);
  const [kapsamDisiAcik, setKapsamDisiAcik] = useState(false);
  const [topluOnay, setTopluOnay] = useState(null); // null | { tur: "odeme"|"tahsilat", satirlar }
  const siraliHesaplar = useMemo(() => [...kasaHesaplari].sort((a, b) => (a.kapali ? 1 : 0) - (b.kapali ? 1 : 0) || String(a.ad).localeCompare(String(b.ad), "tr")), [kasaHesaplari]);
  const seciliHesap = kasaHesaplari.find(h => String(h.id) === String(secili)) || siraliHesaplar[0] || null;
  const seciliBakiye = seciliHesap ? bakiyeler.get(String(seciliHesap.id)) : null;
  // Spec 0151 R6/2, P8 (AC-38): giren ve çıkan düzeltmeyi içerir; kart başlığı bunu tek ibareyle söyler.
  const seciliDuzeltmeSayisi = seciliBakiye ? seciliBakiye.satirlar.filter(x => x.tur === "duzeltme").length : 0;
  const giderById = useMemo(() => new Map(giderler.map(k => [String(k.id), k])), [giderler]);
  const turById = useMemo(() => new Map(giderTurleri.map(t => [String(t.id), t])), [giderTurleri]);
  const tedById = useMemo(() => new Map(tedarikciler.map(t => [String(t.id), t])), [tedarikciler]);
  // Spec 0155 R1/3: tedarikçi avansının adı çöpteki tedarikçide de çözülür (silinmiş ibaresiyle).
  const tumTedById = useMemo(() => new Map((tumTedarikciler || tedarikciler).map(t => [String(t.id), t])), [tumTedarikciler, tedarikciler]);
  const tedAdi = (id) => { const t = tumTedById.get(String(id)); return t ? `${t.ad}${t.deletedAt ? " (silinmiş)" : ""}` : "Silinmiş tedarikçi"; };
  const hesapById = useMemo(() => new Map(kasaHesaplari.map(h => [String(h.id), h])), [kasaHesaplari]);
  // Spec 0051 B (R8, Q1): her gider ödemesinin kapattığı hedef(ler); yalnız birden çok hedefli kalemler için hesaplanır.
  const turMap = useMemo(() => turHaritasi(giderTurleri), [giderTurleri]);
  const hedefPaylari = useMemo(() => {
    const m = new Map();
    for (const gid of hareketGruplari(hesapHareketleri).keys()) {
      const k = giderById.get(gid);
      if (!k || !cokHedefliMi(k, davranisOf(k, turMap))) continue;
      for (const [hid, p] of hareketHedefPaylari(k, hesapHareketleri, turMap)) m.set(hid, p);
    }
    return m;
  }, [hesapHareketleri, giderById, turMap]);

  // Spec 0171: iade geri ödemesinin iadesi ve müşterisi (satır metni, kilit, iz adı).
  const iadeById = useMemo(() => new Map((iadeler || []).map(i => [String(i.id), i])), [iadeler]);
  // Spec 0171 triyaj: iadesi bulunmayan geri ödeme "Silinmiş iade", iadesi duran ama müşterisi (satışı) canlı listede olmayan "Satışı silinmiş".
  const iadeFirmaAdi = (m) => { const i = iadeById.get(String(m?.iadeId)); if (!i) return "Silinmiş iade"; const c = customers.find(x => String(x.id) === String(i.satisId)); return c ? c.name || "—" : "Satışı silinmiş"; };
  // Spec 0171 triyaj: geri ödemenin kilidi iadenin müşterisidir; bağı düşmüşse (["customer", undefined] olmasın) hesabın kilidi.
  const iadeKilidi = (m) => { const sid = iadeById.get(String(m?.iadeId))?.satisId; return sid != null ? ["customer", sid] : ["kasa_hesap", m?.hesapId]; };
  const satirAciklamasi = (s) => {
    // Spec 0044 R10, AC-14: tahsilat satırlarının türü ve firma adı motordan gelir.
    if (s.tahsilat) return { tur: s.turAdi, metin: [s.firma, s.tahsilat.yontem || "Nakit"].filter(Boolean).join(" · ") };
    // Spec 0049 B (AC-14): bankanın ödediği kendi çekimiz.
    if (s.cek) return { tur: s.turAdi, metin: [`Çek ${s.cek.no}`, s.cek.alacakliAd].filter(Boolean).join(" · ") };
    const m = s.hareket;
    // Spec 0151 R7/2, P7: tür adı tek sabitten; yön ve açıklama.
    if (s.tur === DUZELTME_TUR || m?.tur === DUZELTME_TUR) {
      const h = hesapById.get(String(m.hesapId));
      return { tur: DUZELTME_TUR_ADI, metin: [duzeltmeYonAdi(m.yon, h?.tur === "kart"), m.aciklama].filter(Boolean).join(" · ") };
    }
    // Spec 0155 R1/3, R22/2 (AC-47, AC-64): tedarikçi avansı tedarikçinin adını ve döviz ibaresini yazar.
    if (s.tur === "avans" && m?.tedarikciId != null) return { tur: m.yon === AVANS_YON.GIREN ? "Avans geri ödemesi" : "Tedarikçi avansı", metin: [tedAdi(m.tedarikciId), dovizOdemeIbaresi(m), m.aciklama].filter(Boolean).join(" · ") };
    // Spec 0171 R23/2 (AC-24): iade geri ödemesi müşterinin adıyla.
    if (m?.tur === IADE_ODEME_TUR) return { tur: IADE_ODEME_TUR_ADI, metin: [iadeFirmaAdi(m), dovizOdemeIbaresi(m), m.aciklama].filter(Boolean).join(" · ") };
    // Spec 0168 R24 (AC-14): ortak cari hareketi ortağın adıyla.
    if (m?.tur === ORTAK_CARI_TUR || m?.tur === TEMETTU_STOPAJ_TUR) {
      const o = ortaklar.find(x => String(x.id) === String(m.ortakCariId));
      return { tur: m.tur === TEMETTU_STOPAJ_TUR ? ORTAK_CARI_METIN.stopajTurAdi : m.yon === ORTAK_CARI_YON.GIREN ? ORTAK_CARI_METIN.koydu : ORTAK_CARI_METIN.cekti,
        metin: [o ? o.ad : "Silinmiş ortak", dovizOdemeIbaresi(m), m.aciklama].filter(Boolean).join(" · ") };
    }
    if (s.tur === "avans") {
      const c = calisanlar.find(x => String(x.id) === String(m.calisanId));
      return { tur: "Avans", metin: [c ? `${c.ad}${c.deletedAt ? " (silinmiş)" : ""}` : "Silinmiş çalışan", m.aciklama].filter(Boolean).join(" · ") };
    }
    if (s.tur === "virman") {
      const karsi = hesapById.get(String(s.girenK > 0 ? m.hesapId : m.karsiHesapId));
      // Spec 0152 R9/2, R15/3 (AC-49, AC-51): bozdurmada tür "Bozdurma", Açıklama'da iki bacak ve kur tek ibarede.
      return { tur: bozdurmaMi(m) ? "Bozdurma" : "Virman", metin: [`${s.girenK > 0 ? "Gelen" : "Giden"}: ${karsi?.ad || "Silinmiş hesap"}`, bozdurmaIbaresi(m), m.aciklama].filter(Boolean).join(" · ") };
    }
    const k = giderById.get(String(m.giderId));
    const taraf = k ? (k.calisanAd || tedById.get(String(k.tedarikciId))?.ad || turById.get(String(k.turId))?.ad || "Gider") : "Silinmiş gider";
    // Spec 0051 R8, R9: ödemenin kapattığı hedef (kira stopajında vergi dairesi, personelde resmi/elden); çözülemezse yok (R11).
    // Spec 0060 R4, R35 (AC-7, AC-29): taksite bağlı ödemede ödeme penceresiyle aynı taksit adı ("… 2/6. taksit") önce gelir.
    const kDav = k ? davranisOf(k, turMap) : null;
    const hedef = k ? (taksitAdi(k, m.taksitId, kDav) || hedefEtiketi(k, kDav, hedefPaylari.get(String(m.id)))) : null;
    // Spec 0152 R15/3 (AC-21, AC-49): döviz ödemede Çıkan sütunu hesabın para biriminde; döviz tutar, kur ve TL karşılığı burada.
    return { tur: "Gider ödemesi", metin: [taraf, hedef, k?.aciklama, dovizOdemeIbaresi(m), m.aciklama].filter(Boolean).join(" · ") };
  };

  const hesapKaydet = (kayit) => {
    if (kayit.id == null) {
      const yeni = { ...kayit, id: uid() };
      setKasaHesaplari(p => [...p, yeni]);
      logAction({ serverPermissions, action: "olusturuldu", entity: "kasa_hesap", entityId: yeni.id, entityName: yeni.ad });
      setSecili(yeni.id);
      showToast("Hesap eklendi.");
    } else {
      const eski = kasaHesaplari.find(h => h.id === kayit.id);
      setKasaHesaplari(p => p.map(h => (h.id === kayit.id ? { ...h, ...kayit } : h)));
      logAction({ serverPermissions, action: "duzenlendi", entity: "kasa_hesap", entityId: kayit.id, entityName: kayit.ad, detail: { onceki: snapshotOnceki(eski) } });
      showToast("Hesap güncellendi.");
    }
    setHesapFormu(null);
  };
  // Spec 0064 R14, R28, R29 (AC-17, AC-18): pencere açmayan anlık işlemler kilit TUTMAZ; kayıt başka kullanıcının
  // kilidindeyse işlem reddedilir (Servis Panosu emsali). Kendi kilidi engel değildir.
  const { baskasiKilitli } = useKilitListesi(aktifKullanici);
  const kilitReddet = (k) => { showToast(kilitRedMesaji(k), "err"); return true; };
  const kilitliMi = (alan, id) => { const k = id == null ? null : baskasiKilitli(alan, id); return k ? kilitReddet(k) : false; };
  // R29: kapsam dışı satırı kendi kaydının kilidine bakar (servis → müşteri, Extra Kalıp, yedek parça, gider kalemi, çalışan).
  const kapsamKilidi = (sat) => {
    if (sat?.kaynak && sat?.kayit) {
      if (sat.kaynak === SATIS_KAYNAK.SERVIS) return ["customer", sat.kayit.customerId];
      if (sat.kaynak === SATIS_KAYNAK.KALIP) return ["part_sale", sat.kayit.id];
      return ["yedek_parca", sat.kayit.id];
    }
    if (sat?.tur === ORTAK_CARI_TUR || sat?.tur === TEMETTU_STOPAJ_TUR) return ["ortak_cari", sat.ortakCariId]; // spec 0168 C10
    if (sat?.tur === IADE_ODEME_TUR) return iadeKilidi(sat); // spec 0171
    return sat?.tur === "avans" ? (sat.tedarikciId != null ? ["tedarikci", sat.tedarikciId] : ["calisan", sat.calisanId]) : ["gider", sat?.giderId];
  };
  // R16, AC-24: kapatılan hesap yeni harekette seçilemez, geçmişi durur; yeniden açılabilir.
  const kapatAc = (h) => {
    if (kilitliMi("kasa_hesap", h.id)) return;
    setKasaHesaplari(p => p.map(x => (x.id === h.id ? { ...x, kapali: !x.kapali } : x)));
    logAction({ serverPermissions, action: h.kapali ? "acildi" : "kapatildi", entity: "kasa_hesap", entityId: h.id, entityName: h.ad });
    showToast(h.kapali ? "Hesap yeniden açıldı." : "Hesap kapatıldı.");
  };
  const sil = () => {
    const h = silinecek;
    if (kilitliMi("kasa_hesap", h.id)) { setSilinecek(null); return; }
    const zaman = new Date().toISOString(); // spec 0078 R2: hesap çöp kutusuna gider
    setKasaHesaplari(p => p.map(x => (x.id === h.id ? { ...x, deletedAt: zaman } : x)));
    logAction({ serverPermissions, action: "silindi", entity: "kasa_hesap", entityId: h.id, entityName: h.ad });
    setSilinecek(null);
    if (String(secili) === String(h.id)) setSecili(null);
    showToast("Hesap çöp kutusuna taşındı.");
  };
  // ── Spec 0056: deneme döneminde hareketi olan hesabın silinmesi (R1–R11, R16–R27) ──
  const denemeBitis = denemeDonemiBitisi(giderAyarlari);
  const deneme = denemeDonemiAcik(giderAyarlari, bugun);
  const [tasinacak, setTasinacak] = useState(null); // silinecek hareketli hesap
  const [duzeltHesap, setDuzeltHesap] = useState(null); // spec 0151: bakiyesi düzeltilen hesap
  // Spec 0064 R3, R25 (AC-6): hesap formu ve hesap silme / taşıma penceresi aynı hesabın TEK kilidini paylaşır.
  // Spec 0151 R10/3 (AC-43): bakiye düzeltme penceresi de aynı kilit.
  const kilitHesapId = hesapFormu?.hesap?.id ?? tasinacak?.id ?? duzeltHesap?.id ?? null;
  const { lockConflict: hesapKilidi, forceAcquire: hesapKilidiDevral } = useLock("kasa_hesap", kilitHesapId);
  const tasimaPlani = useMemo(() => (tasinacak ? hesapTasimaPlani(tasinacak, hesapHareketleri, veri, kasaHesaplari,
    { hesapAdi: (id) => hesapById.get(String(id))?.ad || "Silinmiş hesap", tarihYaz: (t) => (t ? fmtTR(t) : "Tarihsiz") }) : null),
  [tasinacak, hesapHareketleri, veri, kasaHesaplari, hesapById]);
  // R23: hesabın silinmesi ve altı bağın değişmesi aynı işleyicide (React tek güncellemede toplar → tek kayıt).
  const tasiVeSil = (hedefId) => {
    const h = tasinacak, plan = tasimaPlani;
    if (!h || !plan) return;
    const d = plan.detay;
    const eksik = [[d.odeme + d.virman + d.avans + d.diger, setHesapHareketleri], [d.payments, setPayments], [d.servis, setServices], [d.kalip, setPartSales],
      [d.yedekParca, setYedekParcaSatislar], [d.verilenCek, setCekler]].some(([n, f]) => n > 0 && !f);
    if (eksik) { showToast("Bu hesabın bağlı kayıtları bu ekrandan değiştirilemiyor; hesap silinmedi.", "error"); return; }
    const g = plan.guncelle(hedefId);
    setHesapHareketleri?.(g.hesapHareketleri); setPayments?.(g.payments); setServices?.(g.services); setPartSales?.(g.partSales);
    setYedekParcaSatislar?.(g.yedekParcaSatislar); setCekler?.(g.cekler);
    const zaman = new Date().toISOString(); // spec 0078 R2, R26: taşınan hesap çöp kutusuna gider
    setKasaHesaplari(p => p.map(x => (x.id === h.id ? { ...x, deletedAt: zaman } : x)));
    const hedefAd = hedefId == null ? null : hesapById.get(String(hedefId))?.ad || null;
    logAction({ serverPermissions, action: "hareket_tasindi", entity: "kasa_hesap", entityId: h.id, entityName: h.ad,
      detail: { kaynak: h.ad, hedef: hedefAd || "Hesapsız", adet: d.toplam } });
    logAction({ serverPermissions, action: "silindi", entity: "kasa_hesap", entityId: h.id, entityName: h.ad });
    setTasinacak(null);
    if (String(secili) === String(h.id)) setSecili(null);
    showToast(hedefAd ? `Hesap çöp kutusuna taşındı; ${d.toplam} kayıt “${hedefAd}” hesabına taşındı.` : `Hesap çöp kutusuna taşındı; ${d.toplam} kayıt hesapsız bırakıldı.`);
  };
  const virmanKaydet = (kayit) => {
    const yeni = { ...kayit, id: uid() };
    setHesapHareketleri(p => [...p, yeni]);
    const a = hesapById.get(String(kayit.hesapId)), b = hesapById.get(String(kayit.karsiHesapId));
    logAction({ serverPermissions, action: "olusturuldu", entity: "virman", entityId: yeni.id, entityName: `${a?.ad || ""} → ${b?.ad || ""}`, detail: { tutar: kayit.tutar, ...dovizIzAyrintisi(kayit) } });
    setVirmanAcik(false);
    showToast("Virman kaydedildi.");
  };
  // Spec 0044 R7, AC-8: hesapsız tahsilata hesap atanır; yalnız hesapId yazılır (sunucu: tahsilatHesabiYalnizMi).
  const TAHSILAT_YAZICI = { [SATIS_KAYNAK.SERVIS]: [setServices, "servis"], [SATIS_KAYNAK.KALIP]: [setPartSales, "kalip_satisi"], [SATIS_KAYNAK.YEDEK]: [setYedekParcaSatislar, "yedek_parca_satis"] };
  const hesapAta = (k, hesapId) => {
    const [yaz, entity] = TAHSILAT_YAZICI[k.kaynak] || [];
    if (!yaz || hesapId == null) return;
    if (kilitliMi(...kapsamKilidi(k))) return; // spec 0064 R14: satış kaydı başkasındaysa hesap atanmaz
    yaz(p => p.map(r => (r.id === k.kayit.id ? { ...r, hesapId } : r)));
    logAction({ serverPermissions, action: "duzenlendi", entity, entityId: k.kayit.id, entityName: k.firma, detail: { hesap: hesapById.get(String(hesapId))?.ad } });
    showToast("Tahsilat hesaba bağlandı.");
  };
  // Spec 0131 R10, R11, R11/4: tahsilat gününün Kasa'dan düzeltilmesi. Satır düzeyinde yazar (parti yazmaz), kayıt anında
  // kilide bakar, iz bugünkü "duzenlendi" kaydının detail'ine tarihi ekler; hesap ve ödeme işareti değişmez.
  const gunAta = (k, gun) => {
    const [yaz, entity] = TAHSILAT_YAZICI[k.kaynak] || [];
    if (!yaz || !gun) return;
    if (kilitliMi(...kapsamKilidi(k))) return;
    yaz(p => p.map(r => (r.id === k.kayit.id ? tahsilatGunuAta(r, gun) : r)));
    logAction({ serverPermissions, action: "duzenlendi", entity, entityId: k.kayit.id, entityName: k.firma, detail: { tahsilatGunu: gun } });
    showToast(TAHSILAT_GUNU_DUZELTILDI);
  };
  // ── Spec 0058: kapsam dışı bırakma ve geri alma (R1–R5, R9, R10, R17, R21) ──
  const kapsamYetkisi = !!setKasaKapsamDisi && canDo("kasa_hesap");
  // R21 (Q6): işlem geçmişinde tahsilatta "tür · firma", ödemede tedarikçi ya da tür; avansta çalışan adı yazılmaz.
  const kapsamAdi = (sat) => {
    if (sat.kaynak && sat.kayit) return [sat.turAdi, sat.firma].filter(Boolean).join(" · ");
    if (sat.tur === ORTAK_CARI_TUR || sat.tur === TEMETTU_STOPAJ_TUR) return ORTAK_CARI_METIN.turAdi; // spec 0168 (adsız iz)
    if (sat.tur === IADE_ODEME_TUR) return `${IADE_ODEME_TUR_ADI} · ${iadeFirmaAdi(sat)}`; // spec 0171
    if (sat.tur === "avans") return sat.tedarikciId != null ? `Tedarikçi avansı · ${tedAdi(sat.tedarikciId)}` : "Avans";
    const k = giderById.get(String(sat.giderId));
    return k ? (tedById.get(String(k.tedarikciId))?.ad || turById.get(String(k.turId))?.ad || "Gider ödemesi") : "Gider ödemesi";
  };
  const kapsamDisiBirak = (satirlar, toplu = false) => {
    if (!kapsamYetkisi || !satirlar.length) return;
    // R29: toplu işlemde tek satır başkasının kilidindeyse işlem bütünüyle reddedilir.
    for (const sat of satirlar) { const [alan, id] = kapsamKilidi(sat); if (kilitliMi(alan, id)) return; }
    const zaman = new Date().toISOString();
    setKasaKapsamDisi(p => {
      const var_ = new Set((p || []).map(kapsamGirisAnahtari));
      return [...(p || []), ...satirlar.filter(sat => !var_.has(kapsamAnahtari(sat))).map(sat => ({ id: uid(), ...kapsamGirisi(sat), zaman }))];
    });
    if (toplu) logAction({ serverPermissions, action: "kapsam_disi", entity: "kasa_kapsam", entityName: `${satirlar.length} kayıt (toplu)`, detail: { adet: satirlar.length } });
    else logAction({ serverPermissions, action: "kapsam_disi", entity: "kasa_kapsam", entityId: kapsamGirisi(satirlar[0]).kayitId, entityName: kapsamAdi(satirlar[0]) });
    showToast(`${satirlar.length} kayıt kapsam dışı bırakıldı.`);
  };
  const kapsamaAl = (sat) => {
    if (!kapsamYetkisi) return;
    if (kilitliMi(...kapsamKilidi(sat))) return;
    const anahtar = kapsamAnahtari(sat);
    setKasaKapsamDisi(p => (p || []).filter(g => kapsamGirisAnahtari(g) !== anahtar));
    logAction({ serverPermissions, action: "kapsama_alindi", entity: "kasa_kapsam", entityId: kapsamGirisi(sat).kayitId, entityName: kapsamAdi(sat) });
    showToast("Kayıt listeye geri alındı.");
  };
  const virmanSil = (m) => {
    if (kilitliMi("kasa_hesap", m.hesapId)) return; // spec 0064 R14: kaynak hesap başkasındaysa silinmez
    odemeGirisiYaz({ silinenler: [m.id] }, { setHesapHareketleri, setCekler, uid }); // spec 0073 R20: ortak yazma yolu
    logAction({ serverPermissions, action: "silindi", entity: "virman", entityId: m.id, entityName: `${hesapById.get(String(m.hesapId))?.ad || ""} → ${hesapById.get(String(m.karsiHesapId))?.ad || ""}`, detail: { tutar: m.tutar, ...dovizIzAyrintisi(m) } });
    showToast("Virman silindi.");
  };
  // ── Spec 0151: bakiye düzeltmesi (R1, R1/5, C7, R10/4) ──
  // Plan en son çizimin hareket ve tahsilat verisiyle yeniden kurulur (pencere yalnız önizler); yazım ortak yoldan.
  const duzeltmeKaydet = (form) => {
    const h = duzeltHesap && (kasaHesaplari.find(x => String(x.id) === String(duzeltHesap.id)) || duzeltHesap);
    const p = duzeltmePlani(h, hesapHareketleri, veri, { ...form, bugun });
    if (!p.ok) return { hatalar: p.hatalar };
    const [yeni] = odemeGirisiYaz({ hareketler: [p.hareket] }, { setHesapHareketleri, setCekler, uid });
    logAction({ serverPermissions, action: "bakiye_duzeltildi", entity: "kasa_hareketi", entityId: yeni?.id, entityName: h.ad,
      detail: { tutar: p.hareket.tutar, yon: p.hareket.yon, tarih: p.hareket.tarih, paraBirimi: h.paraBirimi || "TRY" } });
    setDuzeltHesap(null);
    showToast(`${DUZELTME_TUR_ADI} kaydedildi.`);
    return null;
  };
  // ── Spec 0073: hareketlerin düzenlenmesi ve silinmesi (R1, R2, R10–R15, R20–R22) ──
  // R13: dört türün bugünkü izni (mahsup ödemeyle aynı); Kasa ekranının kendisi sekme ve önkoşul kapısıdır (App).
  // Spec 0151 R10/2: bakiye düzeltmesi `kasa_hesap` ile (varsayılan ödeme dalına düşmez).
  const hareketYetkisi = (m) => !!setHesapHareketleri && (m.tur === "virman" ? canDo("virman") : m.tur === "avans" ? canDo("avans") : m.tur === DUZELTME_TUR ? canDo("kasa_hesap")
    : m.tur === ORTAK_CARI_TUR || m.tur === TEMETTU_STOPAJ_TUR ? canDo("ortak_cari") : m.tur === IADE_ODEME_TUR ? canDo("iade_odemesi") : canDo("gider_odeme")); // spec 0168 R25, 0171 R23/2
  // R14: anlık silmenin kilit alanı (pencerenin aldığı kilitle aynı kayıt).
  const hareketKilidi = (m) => (m.tur === IADE_ODEME_TUR ? iadeKilidi(m) : m.tur === "virman" || m.tur === DUZELTME_TUR ? ["kasa_hesap", m.hesapId] : m.tur === ORTAK_CARI_TUR || m.tur === TEMETTU_STOPAJ_TUR ? ["ortak_cari", m.ortakCariId] : m.tur === "avans" ? (m.tedarikciId != null ? ["tedarikci", m.tedarikciId] : ["calisan", m.calisanId]) : ["gider", m.giderId]);
  const hareketDurumu = (m) => hareketDuzenlemeDurumu(m, { giderVar: (id) => giderById.has(String(id)), iadeVar: (id) => iadeById.has(String(id)) });
  const [duzenlenecek, setDuzenlenecek] = useState(null); // düzenleme penceresi açık hareket
  const [silinecekHareket, setSilinecekHareket] = useState(null); // onay bekleyen ödeme / avans
  // R14: ödeme ve mahsup penceresi açıkken kalemin `gider` kilidi (Giderler'in ödeme penceresiyle aynı alan).
  const duzenKalemi = duzenlenecek && (duzenlenecek.tur === "odeme" || duzenlenecek.tur === "mahsup") ? giderById.get(String(duzenlenecek.giderId)) || null : null;
  const { lockConflict: odemeKilidi, forceAcquire: odemeKilidiDevral } = useLock("gider", duzenKalemi?.id ?? null);
  const hareketAdi = (m) => (m.tur === IADE_ODEME_TUR ? iadeFirmaAdi(m) : m.tur === ORTAK_CARI_TUR || m.tur === TEMETTU_STOPAJ_TUR ? ortaklar.find(x => String(x.id) === String(m.ortakCariId))?.ad || "Silinmiş ortak" : m.tur === DUZELTME_TUR ? hesapById.get(String(m.hesapId))?.ad || "Silinmiş hesap" : m.tur === "virman" ? `${hesapById.get(String(m.hesapId))?.ad || ""} → ${hesapById.get(String(m.karsiHesapId))?.ad || ""}`
    : m.tur === "avans" ? (m.tedarikciId != null ? tumTedById.get(String(m.tedarikciId))?.ad || "" : calisanlar.find(c => String(c.id) === String(m.calisanId))?.ad || "")
      : (() => { const k = giderById.get(String(m.giderId)); return k ? k.aciklama || k.calisanAd || "" : ""; })());
  // R21: hesabı (virmanda kaynak hesabı) değişen satır seçili listeden çıkar; bildirim nereye gittiğini söyler.
  const duzenlemeBildirimi = (g, onceki) => {
    const temel = g.tur === IADE_ODEME_TUR ? "Geri ödeme güncellendi." : g.tur === ORTAK_CARI_TUR ? "Ortak cari hareketi güncellendi." : g.tur === "virman" ? "Virman güncellendi." : g.tur === "avans" ? "Avans güncellendi." : g.tur === "mahsup" ? "Mahsup güncellendi." : "Ödeme güncellendi.";
    if (String(g.hesapId ?? "") === String(onceki.hesapId ?? "")) return temel;
    return g.hesapId == null ? `${temel} Hareket hesapsız kaldı.` : `${temel} Hareket “${hesapById.get(String(g.hesapId))?.ad || ""}” hesabına taşındı.`;
  };
  const hareketGuncelle = (g, onceki) => {
    // R14 (Q7, AC-45): virmanın yeni kaynak hesabı başkasının kilidindeyse kayıt reddedilir (eski kaynak pencerede kilitli).
    if (g.tur === "virman" && String(g.hesapId) !== String(onceki.hesapId) && kilitliMi("kasa_hesap", g.hesapId)) return;
    // Spec 0168 triyaj (bulgu 6, AC-56): ortak cari hareketi yazımı eski ve (değiştiyse) yeni ortağın kilidine bakar.
    if (g.tur === IADE_ODEME_TUR && kilitliMi(...hareketKilidi(onceki))) return; // spec 0171: iadenin müşterisinin kilidi
    if (g.tur === ORTAK_CARI_TUR && (kilitliMi("ortak_cari", onceki.ortakCariId) || (String(g.ortakCariId) !== String(onceki.ortakCariId) && kilitliMi("ortak_cari", g.ortakCariId)))) return;
    odemeGirisiYaz({ guncellenenler: [g] }, { setHesapHareketleri, setCekler, uid });
    hareketDuzenlemeKaydi({ serverPermissions, guncellenen: g, onceki, ad: hareketAdi(g) });
    setDuzenlenecek(null);
    showToast(duzenlemeBildirimi(g, onceki));
  };
  // R20: Kasa listesinden silme, bugünkü kapılarla aynı ortak yazma yolu ve aynı işlem geçmişi kaydı.
  const hareketSil = (m) => {
    setSilinecekHareket(null);
    if (!m || !hareketYetkisi(m) || !hareketDurumu(m).silinebilir) return;
    if (m.tur === "virman") { virmanSil(m); return; }
    if (kilitliMi(...hareketKilidi(m))) return;
    if (m.tur === "avans" && m.tedarikciId != null) {
      const d = tedarikciAvansSilinebilirMi(m, hesapHareketleri, giderler); // spec 0155 R1/2 (AC-64)
      if (!d.ok) { showToast(tedarikciAvansSinirMetni(d), "err"); return; }
    } else if (m.tur === "avans") {
      const d = avansSilinebilirMi(m, hesapHareketleri, giderler);
      if (!d.ok) { showToast("Bu avansa mahsup yapılmış; önce mahsupları silin.", "err"); return; }
    }
    // Spec 0168 triyaj (bulgu 1a): temettü işleminin net ve stopaj hareketleri birlikte çöpe gider.
    odemeGirisiYaz({ silinenler: temettuIslemKimlikleri(hesapHareketleri, m) }, { setHesapHareketleri, setCekler, uid });
    // Spec 0151 R10/4 (AC-39, AC-48): düzeltmenin kendi iz adı, bildirimi ve para birimi.
    if (m.tur === DUZELTME_TUR) {
      const h = hesapById.get(String(m.hesapId));
      logAction({ serverPermissions, action: "silindi", entity: "kasa_hareketi", entityId: m.id, entityName: hareketAdi(m), detail: { tutar: m.tutar, yon: m.yon, tarih: m.tarih, paraBirimi: h?.paraBirimi || "TRY" } });
      showToast(`${DUZELTME_TUR_ADI} silindi.`);
      return;
    }
    if (m.tur === IADE_ODEME_TUR) { // spec 0171 R23/2
      logAction({ serverPermissions, action: "silindi", entity: "kasa_hareketi", entityId: m.id, entityName: hareketAdi(m), detail: { tur: IADE_ODEME_TUR, tutar: m.tutar, tarih: m.tarih } });
      showToast("Geri ödeme silindi.");
      return;
    }
    if (m.tur === ORTAK_CARI_TUR || m.tur === TEMETTU_STOPAJ_TUR) { // spec 0168 R26
      logAction({ serverPermissions, action: "silindi", entity: "ortak_cari", entityId: m.id, entityName: hareketAdi(m), detail: ortakCariIzi(m, hareketAdi(m)) });
      showToast("Ortak cari hareketi silindi.");
      return;
    }
    const k = m.tur === "avans" ? null : giderById.get(String(m.giderId));
    if (m.tur === "avans") logAction({ serverPermissions, action: "silindi", entity: "avans", entityId: m.id, entityName: hareketAdi(m), detail: m.tedarikciId != null ? tedarikciAvansIzi(m, hareketAdi(m)) : { tutar: m.tutar } });
    else if (k) logAction({ serverPermissions, action: "odeme_iptal", entity: "gider", entityId: k.id, entityName: k.aciklama || k.calisanAd || "", detail: { tutar: m.tutar ?? null, tarih: m.tarih, ...dovizIzAyrintisi(m) } });
    else logAction({ serverPermissions, action: "silindi", entity: "kasa_hareketi", entityId: m.id, entityName: "Silinmiş gider", detail: { tutar: m.tutar ?? null, tarih: m.tarih } });
    showToast(m.tur === "avans" ? "Avans silindi." : "Ödeme silindi.");
  };
  // R1, R10–R12, R22: satırın eylemleri; virman silme bugünkü anlık işlem, ödeme ve avans silme onaylı.
  const hareketEylemleri = (m) => {
    if (!m || !hareketYetkisi(m)) return null;
    const d = hareketDurumu(m);
    const ad = hareketAdi(m);
    return (
      <span style={{ display: "flex", gap: 4, justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap" }}>
        {!d.duzenlenebilir && d.neden && <span data-testid="hareket-duzenlenemez" style={{ fontSize: 11, color: "var(--n500, #64748b)", textAlign: "right" }}>{d.neden}</span>}
        {d.duzenlenebilir && <Btn small variant="ghost" onClick={() => setDuzenlenecek(m)} title="Düzenle" aria-label={`Hareketi düzenle: ${ad}`}><Icon name="edit" size={12} /></Btn>}
        {d.silinebilir && (m.tur === "virman"
          ? <Btn small variant="danger" onClick={() => virmanSil(m)} title="Virmanı sil"><Icon name="trash" size={12} /></Btn>
          : <Btn small variant="danger" onClick={() => setSilinecekHareket(m)} title="Sil" aria-label={`Hareketi sil: ${ad}`}><Icon name="trash" size={12} /></Btn>)}
      </span>
    );
  };
  // R11, X8: tahsilat ve verilen çek satırı hareket değildir; kendi ekranını adıyla söyleyen, tıklanamayan ibare.
  const satirEylemleri = (s) => {
    // Spec 0131 R11, R11/2, R11/3: günü girilmemiş satış tahsilatında ibarenin yerine işaret ve gün girdisi (yalnız gün gevşer).
    if (s.tahsilat && tahsilatGunuEksikMi(s)) {
      const yazabilir = !!TAHSILAT_YAZICI[s.kaynak]?.[0];
      return (
        <span data-testid="tahsilat-gunu-eksik" style={{ display: "grid", gap: 4, justifyItems: "end" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--amb800, #92400e)" }}>{TAHSILAT_GUNU_EKSIK}</span>
          {yazabilir ? <KasaTahsilatGunu key={s.tarih} deger={s.tarih} testId="hareket-tahsilat-gunu" onYaz={g => gunAta({ kaynak: s.kaynak, kayit: s.tahsilat, firma: s.firma }, g)} />
            : <span data-testid="hareket-ibaresi" style={{ fontSize: 11, color: "var(--n500, #64748b)", textAlign: "right" }}>{tahsilatSatiriIbaresi(s)}</span>}
        </span>
      );
    }
    if (s.tahsilat) return <span data-testid="hareket-ibaresi" style={{ fontSize: 11, color: "var(--n500, #64748b)", textAlign: "right" }}>{tahsilatSatiriIbaresi(s)}</span>;
    if (s.cek) return <span data-testid="hareket-ibaresi" style={{ fontSize: 11, color: "var(--n500, #64748b)", textAlign: "right" }}>{VERILEN_CEK_IBARESI}</span>;
    return hareketEylemleri(s.hareket);
  };

  const bakiyeMetni = (b) => (b.hesap.tur === "kart"
    ? <span>Borç <b>{para(b.borc, b.hesap.paraBirimi)}</b></span>
    : <b style={{ color: b.bakiyeK < 0 ? "var(--red700, #b91c1c)" : "var(--n900, #0f172a)" }}>{para(b.bakiye, b.hesap.paraBirimi)}</b>);
  const acikHesapSayisi = kasaHesaplari.filter(h => !h.kapali).length;
  // Spec 0056: işlem sütunu deneme dönemindeki "Sil" düğmesine yer açar ("N hareket" kırılmasın).
  const izgara = { display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) 110px 70px 150px 230px", gap: 10, alignItems: "center" };
  const tIzgara = { display: "grid", gridTemplateColumns: "90px 150px minmax(0, 1.6fr) 120px 200px 130px", gap: 10, alignItems: "center" };
  const oIzgara = { display: "grid", gridTemplateColumns: "90px 110px minmax(0, 1.6fr) 120px 130px", gap: 10, alignItems: "center" };
  // Spec 0073 R1 (b): hesapsız ödeme ve avans listesinde düzenle / sil sütunu.
  const hoIzgara = { display: "grid", gridTemplateColumns: "90px 110px minmax(0, 1.6fr) 120px 130px 170px", gap: 10, alignItems: "center" };
  const odemeSatirlari = [...(hesapsiz.liste || [])];
  const odemeTutari = (m) => (m.tutar == null ? "Tam kapatma (aktarılan)" : para(m.tutar, "TRY"));
  // Spec 0151 R5; spec 0152 P7 (R14/3): kayıttaki para birimi önce, sonra hesap (çöptekiler dahil), sonra TL.
  // Spec 0152 P7: para birimi okuma sırası (kayıt, hesap, TL) tek yerde, kasa.hareketParaBirimi; burada yalnız hesap çözülür.
  const hareketPb = (m) => hareketParaBirimi(m, hesapById.get(String(m?.hesapId)) || (hamKasaHesaplari || []).find(h => String(h.id) === String(m?.hesapId)));
  // Spec 0062 R1, R2, R19, R24, R29, R34: dört liste ayrı sayfa durumu (10). Hareketler en yeni üstte: motor sırasının tam
  // tersi, bakiye motorun satır değeri (yeniden hesap yok, R18); hesap seçimi değişince 1. sayfa. Hesapsız listeler motorun
  // sırasında (en yeni üstte), "Hepsini göster" değişince 1. sayfa. Toplu işlem sayfaya değil listenin tamamına (R17).
  const hareketlerTers = useMemo(() => (seciliBakiye ? [...seciliBakiye.satirlar].reverse() : []), [seciliBakiye]);
  const hareketSayfasi = usePagination(hareketlerTers, 10, String(seciliHesap?.id ?? ""));
  const odemeSayfasi = usePagination(odemeSatirlari, 10, String(hepsiniGoster));
  const tahsilatListesi = hesapsizTahsilat.liste || [];
  const tahsilatSayfasi = usePagination(tahsilatListesi, 10, String(hepsiniGoster));
  const kapsamDisiSatirlari = kapsamDisiO ? [
    ...kapsamDisiO.tahsilatListe.map(k => ({ anahtar: kapsamAnahtari(k), sat: k, tarih: k.tarih, tur: k.turAdi, metin: k.firma, tutar: para(k.tutar, k.currency) })),
    ...kapsamDisiO.odemeListe.map(m => { const a = satirAciklamasi({ hareket: m, tur: m.tur }); return { anahtar: kapsamAnahtari(m), sat: m, tarih: m.tarih, tur: a.tur, metin: a.metin, tutar: odemeTutari(m) }; }),
  ] : [];
  const kapsamSayfasi = usePagination(kapsamDisiSatirlari, 10);
  const topluDugme = (tur, satirlar) => (kapsamYetkisi ? (
    <Btn small variant="ghost" disabled={!satirlar.length} onClick={() => setTopluOnay({ tur, satirlar })}
      aria-label={tur === "odeme" ? "Listedeki ödemeleri kapsam dışı bırak" : "Listedeki tahsilatları kapsam dışı bırak"}>
      Listedeki {satirlar.length} kaydı kapsam dışı bırak
    </Btn>
  ) : null);
  // Spec 0073 R1, R11: işlem sütunu düzenle / sil düğmelerine ve tahsilat ibaresine yer açar.
  const hIzgara = { display: "grid", gridTemplateColumns: "90px 120px minmax(0, 1.6fr) 120px 120px 130px 150px", gap: 10, alignItems: "center" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--n900, #0f172a)" }}>Kasa</h2>
          <div style={{ fontSize: 13, color: "var(--n500, #64748b)", marginTop: 2 }}>Kasa, banka ve kredi kartı hesapları. Bakiye hareketlerden hesaplanır.</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <GiderKasaRaporuDugmesi veri={giderKasaRaporVerisi} kasaYetki />
          {gorunum === "hesaplar" && canDo("virman") && setHesapHareketleri && acikHesapSayisi >= 2 && <Btn variant="ghost" onClick={() => setVirmanAcik(true)}><Icon name="refresh" size={14} /> Virman</Btn>}
          {gorunum === "hesaplar" && canDo("kasa_hesap") && <Btn onClick={() => setHesapFormu({ hesap: null })}><Icon name="plus" size={14} /> Yeni Hesap</Btn>}
        </div>
      </div>
      {/* Spec 0040 Q5: çek portföyü Kasa'nın bir görünümüdür (görünürlük kuralı aynı). */}
      <div style={{ maxWidth: 360 }}><Segment ariaLabel="Kasa görünümü" kip="sekme" options={[{ value: "hesaplar", label: "Hesaplar" }, { value: "cek", label: "Çek Portföyü" }]} value={gorunum} onChange={setGorunum} /></div>
      {gorunum === "cek" ? (
        <CekPortfoyu cekler={cekler} setCekler={setCekler} payments={payments} customers={customers} giderler={giderler} giderTurleri={giderTurleri}
          tedarikciler={tedarikciler} calisanlar={calisanlar} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri}
          giderAyarlari={giderAyarlari} serverPermissions={serverPermissions} showToast={showToast} hesaplar={kasaHesaplari} aktifKullanici={aktifKullanici}
          baslangicYon={baslangicCekYon} />
      ) : (<>
      {kasaHesaplari.length === 0 ? (
        <BosDurum testId="bos-kasa" baslik="Henüz hesap yok" metin="Kasa, banka ve kredi kartı hesaplarınızı ekleyin; gider ödemeleri ve müşteri tahsilatları bu hesaplara bağlanır." />
      ) : (
        <>
          <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }} testId="hesap-listesi">
            <div style={{ minWidth: 640 }}>
              <div style={{ ...izgara, padding: "10px 14px", fontSize: 11.5, fontWeight: 700, color: "var(--n500, #64748b)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>
                <span>Hesap</span><span>Tür</span><span>Birim</span><span style={{ textAlign: "right" }}>Bakiye</span><span />
              </div>
              {siraliHesaplar.map(h => {
                const b = bakiyeler.get(String(h.id));
                const secik = seciliHesap && String(seciliHesap.id) === String(h.id);
                const kullanim = hesapKullanimi(h.id, hesapHareketleri, veri);
                return (
                  <div key={h.id} data-testid="hesap-satiri" onClick={() => setSecili(h.id)}
                    style={{ ...izgara, padding: "10px 14px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)", cursor: "pointer", background: secik ? "var(--ambBg3, #fff7ed)" : "transparent", opacity: h.kapali ? 0.65 : 1 }}>
                    <span style={{ minWidth: 0 }}><b>{h.ad}</b>{h.kapali && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", border: "1px solid var(--n300, #cbd5e1)", borderRadius: 999, padding: "1px 7px" }}>Kapalı</span>}</span>
                    <span>{HESAP_TUR_AD[h.tur] || h.tur}</span>
                    <span>{h.paraBirimi}</span>
                    <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{b && bakiyeMetni(b)}</span>
                    {/* Spec 0176 Karar 34 (TY): metinli düğmeler bakiye sütununa taşıyordu; satır spec öncesi hâlinde, R21'in istisnası. */}
                    <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }} onClick={e => e.stopPropagation()}>
                      {canDo("kasa_hesap") && <Btn small variant="ghost" onClick={() => setHesapFormu({ hesap: h })} title="Düzenle"><Icon name="edit" size={12} /></Btn>}
                      {canDo("kasa_hesap") && <Btn small variant="ghost" onClick={() => kapatAc(h)}>{h.kapali ? "Aç" : "Kapat"}</Btn>}
                      {canDo("kasa_hesap") && kullanim > 0 && (
                        <span title={deneme ? "Deneme döneminde hareketi olan hesap da silinebilir." : "Hareketi olan hesap silinemez; kapatılabilir."} style={{ fontSize: 11, color: "var(--n500, #64748b)", alignSelf: "center" }}>{kullanim} hareket</span>
                      )}
                      {/* Spec 0056 R4, R6: deneme döneminde hareketli hesapta da silme (taşıma penceresiyle); dönem bitince kendiliğinden kalkar. */}
                      {canDo("kasa_hesap") && (kullanim === 0 || deneme) && (
                        <Btn small variant="danger" onClick={() => (kullanim === 0 ? setSilinecek(h) : setTasinacak(h))} title="Sil" aria-label={`Hesabı sil: ${h.ad}`}><Icon name="trash" size={12} /></Btn>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </KartBolum>

          {seciliHesap && seciliBakiye && (
            <KartBolum varyant="kart" baslikStili="baslik" title={`${seciliHesap.ad} · hareketler`}
              eylemler={setHesapHareketleri && canDo("kasa_hesap") ? (
                <>
                  {seciliHesap.kapali && <span data-testid="duzelt-kapali-nedeni" style={{ fontSize: 11, color: "var(--n500, #64748b)" }}>{DUZELTME_KAPALI_NEDENI}</span>}
                  <Btn small variant="ghost" disabled={!!seciliHesap.kapali} onClick={() => setDuzeltHesap(seciliHesap)} testId="bakiye-duzelt-dugmesi">Bakiyeyi Düzelt</Btn>
                </>) : null}
              altBaslik={`Açılış ${para(tl(seciliBakiye.acilisK), seciliHesap.paraBirimi)}${seciliHesap.acilisTarihi ? ` (${fmtTR(seciliHesap.acilisTarihi)})` : ""} · giren ${para(seciliBakiye.giren, seciliHesap.paraBirimi)} · çıkan ${para(seciliBakiye.cikan, seciliHesap.paraBirimi)}${
                seciliDuzeltmeSayisi ? ` · ${duzeltmeIbaresi(seciliDuzeltmeSayisi)}` : ""}`}
              style={{ overflow: "auto" }} testId="hesap-hareketleri">
              {seciliBakiye.satirlar.length === 0 ? (
                <BosDurum testId="bos-hesap-hareketi" baslik="Bu hesapta hareket yok" />
              ) : (
                <div style={{ minWidth: 870 }}>
                  <div style={{ ...hIzgara, padding: "8px 0", fontSize: 11.5, fontWeight: 700, color: "var(--n500, #64748b)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>
                    <span>Tarih</span><span>Tür</span><span>Açıklama</span><span style={{ textAlign: "right" }}>Giren</span><span style={{ textAlign: "right" }}>Çıkan</span><span style={{ textAlign: "right" }}>{seciliHesap.tur === "kart" ? "Bakiye (borç −)" : "Bakiye"}</span><span />
                  </div>
                  {hareketSayfasi.paged.map((s, i) => {
                    const a = satirAciklamasi(s);
                    return (
                      <div key={`${s.tur}-${s.hareket?.id ?? s.tahsilat?.id ?? s.cek?.id}-${i}`} data-testid="hareket-satiri" style={{ ...hIzgara, padding: "8px 0", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                        <span>{fmtTR(s.tarih)}</span>
                        <span>{a.tur}</span>
                        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.metin}>{a.metin}</span>
                        <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--grn700, #15803d)" }}>{s.girenK ? para(tl(s.girenK), seciliHesap.paraBirimi) : ""}</span>
                        <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--red700, #b91c1c)" }}>{s.cikanK ? para(tl(s.cikanK), seciliHesap.paraBirimi) : ""}</span>
                        <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{para(tl(s.bakiyeK), seciliHesap.paraBirimi)}</b>
                        <span style={{ textAlign: "right" }}>{satirEylemleri(s)}</span>
                      </div>
                    );
                  })}
                  <Pagination total={hareketlerTers.length} page={hareketSayfasi.page} setPage={hareketSayfasi.setPage} perPage={hareketSayfasi.perPage} />
                </div>
              )}
            </KartBolum>
          )}
        </>
      )}

      <CalisanAvanslari bugun={bugun} aktifKullanici={aktifKullanici} calisanlar={calisanlar} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri} kasaHesaplari={kasaHesaplari}
        giderler={giderler} giderTurleri={giderTurleri} yururlukAy={yururlukAy} canDo={canDo} serverPermissions={serverPermissions} showToast={showToast} />
      {/* Spec 0155 R14, R14/2 (AC-70): Tedarikçi avansları Çalışan avanslarından sonra, hesapsız bloğun önünde. */}
      <TedarikciAvanslari bugun={bugun} aktifKullanici={aktifKullanici} tedarikciler={tedarikciler} tumTedarikciler={tumTedarikciler} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri}
        kasaHesaplari={kasaHesaplari} giderler={giderler} giderTurleri={giderTurleri} yururlukAy={yururlukAy} canDo={canDo} serverPermissions={serverPermissions} showToast={showToast} rates={rates} ratesErr={ratesErr} />

      {/* Spec 0168 R22: Ortak carileri avans bölümlerinin kardeşi. */}
      <OrtakCarileri bugun={bugun} aktifKullanici={aktifKullanici} ortaklar={ortaklar} hesapHareketleri={hesapHareketleri} setHesapHareketleri={setHesapHareketleri}
        kasaHesaplari={kasaHesaplari} vergiAyarlari={vergiAyarlari} canDo={canDo} serverPermissions={serverPermissions} showToast={showToast} />

      {/* Spec 0083 R6, R7: hesabı belirtilmemiş kayıtlar bloğu (deneme şeridi dahil, sekiz parça, iç sırası aynen) sayfanın
          sonunda, Çalışan avanslarından sonra. Kullanıcı Kasa'ya bakiyeler için gelir; blok bakiye tablosunun önüne geçmez. */}
      {/* Spec 0056 R3 (AC-2, AC-31): deneme dönemi geçici bir hâldir; bitiş ayardan. */}
      {deneme && <UyariSeridi aile="uyari" testId="deneme-donemi">{denemeDonemiMetni(denemeBitis)}</UyariSeridi>}
      <UyariSeridi aile="bilgi" testId="hesapsiz-notu">
        {HESAPSIZ_NOTU}
        {hesapsiz.avansAdet > 0 && <> <b>{hesapsiz.avansAdet}</b> avans hesapsız.</>}
        {hesapsiz.ortakCariAdet > 0 && <span data-testid="hesapsiz-ortak-sayisi"> <b>{hesapsiz.ortakCariAdet}</b> ortak cari hareketi hesapsız.</span>}
      </UyariSeridi>
      {/* Spec 0051 R7, AC-6, AC-18, AC-25: eşik altında kalanlar nedene göre; tarihsiz kayıtlar listede kalır. */}
      {esik && esikBilgisi && (esikBilgisi.gizli.toplam > 0 || esikBilgisi.tarihsiz > 0 || hepsiniGoster) && (
        <div data-testid="hesapsiz-esik-satiri" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12.5, color: "var(--n600, #475569)" }}>
          {hepsiniGoster ? <span>Bütün kayıtlar gösteriliyor; başlangıç tarihi ({fmtTR(esik)}) bu ekranda yok sayıldı.</span> : (
            <span>
              Başlangıç tarihi ({fmtTR(esik)}) öncesi <b>{esikBilgisi.gizli.toplam}</b> kayıt listede gösterilmiyor
              {esikBilgisi.gizli.toplam > 0 && ` (${[
                esikBilgisi.gizli.odeme && `${esikBilgisi.gizli.odeme} ödeme`, esikBilgisi.gizli.avans && `${esikBilgisi.gizli.avans} avans`,
                // Spec 0151 triyaj (bulgu 1): gizlenen bakiye düzeltmesi de türüyle yazılır (parantez boş kalmasın).
                esikBilgisi.gizli.duzeltme && `${esikBilgisi.gizli.duzeltme} ${DUZELTME_TUR_ADI.toLocaleLowerCase("tr-TR")}`,
                esikBilgisi.gizli.tahsilat.hesapsiz && `${esikBilgisi.gizli.tahsilat.hesapsiz} hesapsız tahsilat`,
                esikBilgisi.gizli.tahsilat.hesapYok && `${esikBilgisi.gizli.tahsilat.hesapYok} hesabı silinmiş tahsilat`,
                esikBilgisi.gizli.tahsilat.paraBirimi && `${esikBilgisi.gizli.tahsilat.paraBirimi} para birimi uyuşmayan tahsilat`,
              ].filter(Boolean).join(", ")})`}.
              {esikBilgisi.tarihsiz > 0 && <> Tarihi olmayan <b>{esikBilgisi.tarihsiz}</b> kayıt listede kalır.</>}
            </span>
          )}
          <Btn small variant="ghost" onClick={() => setHepsiniGoster(h => !h)}>{hepsiniGoster ? "Başlangıç tarihine göre süz" : "Hepsini göster"}</Btn>
        </div>
      )}
      {/* Spec 0044 R6, AC-24: gider tarafının hesapsız ödemeleri ile satış tahsilatları iki ayrı satır. */}
      <div data-testid="hesapsiz-sayilar" style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--n700)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span data-testid="hesapsiz-odeme-satiri">Hesabı belirtilmemiş ödemeler: <b>{hesapsiz.adet}</b>{hesapsiz.gocAdet > 0 ? ` (${hesapsiz.gocAdet} tanesi eski kayıtlardan aktarıldı)` : ""}
            {/* Spec 0151 R4/3 (AC-46): hesabı bulunamayan bakiye düzeltmesi ayrıca sayılır. */}
            {hesapsiz.duzeltmeAdet > 0 && <span data-testid="hesapsiz-duzeltme-sayisi"> · hesabı silinmiş <b>{hesapsiz.duzeltmeAdet}</b> {DUZELTME_TUR_ADI.toLocaleLowerCase("tr-TR")}</span>}</span>
          {/* Spec 0058 R19: ödeme (ve hesapsız avans) listesi; tahsilat listesinin eşi. */}
          {(hesapsiz.adet + hesapsiz.avansAdet + (hesapsiz.duzeltmeAdet || 0) + (hesapsiz.ortakCariAdet || 0) > 0 || odemeListesiAcik) && <Btn small variant="ghost" onClick={() => setOdemeListesiAcik(a => !a)}>{odemeListesiAcik ? "Ödemeleri gizle" : "Ödemeleri göster"}</Btn>}
        </div>
        <div data-testid="hesapsiz-tahsilat-satiri" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span>Hesabı belirtilmemiş tahsilatlar: <b>{hesapsizTahsilat.adet}</b></span>
          {(hesapsizTahsilat.adet > 0 || tahsilatListesiAcik) && <Btn small variant="ghost" onClick={() => setTahsilatListesiAcik(a => !a)}>{tahsilatListesiAcik ? "Listeyi gizle" : "Listeyi göster"}</Btn>}
        </div>
        {kapsamDisiO && kapsamDisiO.toplam > 0 && (
          <div data-testid="kapsam-disi-satiri" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span>Kapsam dışı bırakılanlar: <b>{kapsamDisiO.toplam}</b></span>
            <Btn small variant="ghost" onClick={() => setKapsamDisiAcik(a => !a)}>{kapsamDisiAcik ? "Gizle" : "Göster"}</Btn>
          </div>
        )}
      </div>
      {/* Spec 0058 R2, R8 (AC-11, AC-28): iki aracın farkı ve kararın etkisi ekranda yazılı. */}
      {kapsamYetkisi && (tahsilatListesiAcik || odemeListesiAcik || (kapsamDisiO && kapsamDisiO.toplam > 0)) && (
        <div data-testid="kapsam-disi-aciklama"><Ipucu>{KAPSAM_DISI_ACIKLAMA} {KAPSAM_SUZGEC_FARKI}</Ipucu></div>
      )}
      {odemeListesiAcik && (
        <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }} testId="hesapsiz-odemeler">
          {!odemeSatirlari.length ? (
            <div style={{ padding: 14 }}>
              <BosDurum testId="bos-hesapsiz-odeme" baslik="Hesabı belirtilmemiş ödeme yok" />
              <div style={{ marginTop: 8 }}>{topluDugme("odeme", [])}</div>
            </div>
          ) : (
          <div style={{ minWidth: 820 }}>
            <div style={{ display: "flex", justifyContent: "flex-end", padding: "8px 14px 0" }}>{topluDugme("odeme", odemeSatirlari.filter(m => m.tur !== DUZELTME_TUR))}</div>
            <div style={{ ...hoIzgara, padding: "10px 14px", fontSize: 11.5, fontWeight: 700, color: "var(--n500, #64748b)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>
              <span>Tarih</span><span>Tür</span><span>Açıklama</span><span style={{ textAlign: "right" }}>Tutar</span><span /><span />
            </div>
            {odemeSayfasi.paged.map(m => {
              const a = satirAciklamasi({ hareket: m, tur: m.tur });
              return (
                <div key={m.id} data-testid="hesapsiz-odeme" style={{ ...hoIzgara, padding: "8px 14px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                  <span>{m.tarih ? fmtTR(m.tarih) : "Tarihsiz"}</span>
                  <span>{a.tur}</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.metin}>{a.metin}{hesabiSilinmisMi(m, kasaHesaplari) ? " · hesabı silinmiş" : ""}</span>
                  <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{m.tur === DUZELTME_TUR ? para(m.tutar, hareketPb(m)) : dovizOdemeMi(m) ? para(m.dovizTutar, hareketPb(m)) : odemeTutari(m)}</span>
                  {/* Spec 0151 P3: düzeltme kapsam dışı bırakılmaz, yalnız silinir. */}
                  <span>{kapsamYetkisi && m.tur !== DUZELTME_TUR && <Btn small variant="ghost" onClick={() => kapsamDisiBirak([m])} aria-label={`Kapsam dışı bırak: ${a.metin}`}>Kapsam dışı bırak</Btn>}</span>
                  {hareketEylemleri(m) || <span />}
                </div>
              );
            })}
            <Pagination total={odemeSatirlari.length} page={odemeSayfasi.page} setPage={odemeSayfasi.setPage} perPage={odemeSayfasi.perPage} />
          </div>
          )}
        </KartBolum>
      )}
      {tahsilatListesiAcik && !hesapsizTahsilat.adet && (
        <KartBolum varyant="kart" style={{ padding: 14 }} testId="hesapsiz-tahsilatlar">
          <BosDurum testId="bos-hesapsiz-tahsilat" baslik="Hesabı belirtilmemiş tahsilat yok" />
          <div style={{ marginTop: 8 }}>{topluDugme("tahsilat", [])}</div>
        </KartBolum>
      )}
      {tahsilatListesiAcik && hesapsizTahsilat.adet > 0 && (
        <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }} testId="hesapsiz-tahsilatlar">
          <div style={{ minWidth: 850 }}>
            <div style={{ display: "flex", justifyContent: "flex-end", padding: "8px 14px 0" }}>{topluDugme("tahsilat", hesapsizTahsilat.liste)}</div>
            <div style={{ ...tIzgara, padding: "10px 14px", fontSize: 11.5, fontWeight: 700, color: "var(--n500, #64748b)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>
              <span>Tarih</span><span>Tür</span><span>Firma</span><span style={{ textAlign: "right" }}>Tutar</span><span>Hesap ata</span><span />
            </div>
            {tahsilatSayfasi.paged.map(k => {
              const uygun = secilebilirHesaplar(kasaHesaplari, k.currency || "TRY");
              const yazabilir = !!TAHSILAT_YAZICI[k.kaynak]?.[0];
              return (
                <div key={`${k.kaynak}-${k.kayit.id}`} data-testid="hesapsiz-tahsilat" style={{ ...tIzgara, padding: "8px 14px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                  <span>{fmtTR(k.tarih)}</span>
                  <span>{k.turAdi}</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={k.firma}>{[k.firma, k.yontem].filter(Boolean).join(" · ")}{k.neden === "paraBirimi" ? " · hesabın para birimi uyuşmuyor" : k.neden === "hesapYok" ? " · hesabı bulunamadı" : ""}</span>
                  <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{para(k.tutar, k.currency)}</span>
                  <span style={{ display: "grid", gap: 4 }}>
                    {!yazabilir ? null : uygun.length ? (
                      <Select aria-label={`Hesap ata: ${k.firma}`} value="" onChange={e => hesapAta(k, uygun.find(h => String(h.id) === e.target.value)?.id)}>
                        <option value="">Hesap seçin</option>
                        {uygun.map(h => <option key={h.id} value={h.id}>{h.ad} ({HESAP_TUR_AD[h.tur] || h.tur})</option>)}
                      </Select>
                    ) : <span style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>{k.currency || "TRY"} hesabı yok</span>}
                    {/* Spec 0131 R10, R10/3: hesabın yanında tahsilat günü (hesap seçmeden de); çek ve kartta sorulmaz (R12). */}
                    {yazabilir && tahsilatGunuSorulurMu(k.kayit) && <KasaTahsilatGunu key={k.tarih} deger={k.tarih} testId="hesapsiz-tahsilat-gunu" onYaz={g => gunAta(k, g)} />}
                  </span>
                  <span>{kapsamYetkisi && <Btn small variant="ghost" onClick={() => kapsamDisiBirak([k])} aria-label={`Kapsam dışı bırak: ${k.firma}`}>Kapsam dışı bırak</Btn>}</span>
                </div>
              );
            })}
            <Pagination total={tahsilatListesi.length} page={tahsilatSayfasi.page} setPage={tahsilatSayfasi.setPage} perPage={tahsilatSayfasi.perPage} />
          </div>
        </KartBolum>
      )}
      {/* Spec 0058 R3, R18: kapsam dışı bırakılanlar ayrı bölümde, sayısıyla; sıfırken hiç çizilmez. */}
      {kapsamDisiAcik && kapsamDisiO && kapsamDisiO.toplam > 0 && (
        <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto" }} testId="kapsam-disi-listesi">
          <div style={{ minWidth: 640 }}>
            <div style={{ ...oIzgara, padding: "10px 14px", fontSize: 11.5, fontWeight: 700, color: "var(--n500, #64748b)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>
              <span>Tarih</span><span>Tür</span><span>Açıklama</span><span style={{ textAlign: "right" }}>Tutar</span><span />
            </div>
            {kapsamSayfasi.paged.map(x => (
                <div key={x.anahtar} data-testid="kapsam-disi-kayit" style={{ ...oIzgara, padding: "8px 14px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                  <span>{x.tarih ? fmtTR(x.tarih) : "Tarihsiz"}</span>
                  <span>{x.tur}</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={x.metin}>{x.metin}</span>
                  <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{x.tutar}</span>
                  <span>{kapsamYetkisi && <Btn small variant="ghost" onClick={() => kapsamaAl(x.sat)} aria-label={`Kapsama al: ${x.metin}`}>Kapsama al</Btn>}</span>
                </div>
              ))}
            <Pagination total={kapsamDisiSatirlari.length} page={kapsamSayfasi.page} setPage={kapsamSayfasi.setPage} perPage={kapsamSayfasi.perPage} />
          </div>
        </KartBolum>
      )}
      </>)}

      {kilitHesapId != null && hesapKilidi && (
        <Modal title={hesapFormu ? "Hesabı Düzenle" : tasinacak ? `Hesabı Sil: ${tasinacak?.ad || ""}` : `Bakiyeyi Düzelt: ${duzeltHesap?.ad || ""}`} onClose={() => { setHesapFormu(null); setTasinacak(null); setDuzeltHesap(null); }}>
          <LockConflict lockedBy={hesapKilidi.lockedBy} lockedAt={hesapKilidi.lockedAt} onForce={hesapKilidiDevral} onCancel={() => { setHesapFormu(null); setTasinacak(null); setDuzeltHesap(null); }} />
        </Modal>
      )}
      {hesapFormu && !(kilitHesapId != null && hesapKilidi) && (
        <HesapFormu hesap={hesapFormu.hesap} hesaplar={kasaHesaplari} hareketVar={!!hesapFormu.hesap && hesapKullanimi(hesapFormu.hesap.id, hesapHareketleri, veri) > 0}
          onKaydet={hesapKaydet} onClose={() => setHesapFormu(null)} />
      )}
      {/* Spec 0151 R1/7, R10/3: pencere hesabın kilidi altında. */}
      {duzeltHesap && !hesapKilidi && (
        <BakiyeDuzeltPenceresi hesap={kasaHesaplari.find(x => String(x.id) === String(duzeltHesap.id)) || duzeltHesap} hareketler={hesapHareketleri} veri={veri} bugun={bugun}
          onKaydet={duzeltmeKaydet} onClose={() => setDuzeltHesap(null)} />
      )}
      {virmanAcik && <VirmanFormu rates={rates} ratesErr={ratesErr} hesaplar={kasaHesaplari} onKaydet={virmanKaydet} onClose={() => setVirmanAcik(false)} />}
      {/* Spec 0073 C1: düzenleme, o türü ekleyen pencerenin kendisidir (yeni kipi). */}
      {duzenlenecek?.tur === "virman" && <VirmanFormu rates={rates} ratesErr={ratesErr} hesaplar={kasaHesaplari} hareket={duzenlenecek} onKaydet={g => hareketGuncelle(g, duzenlenecek)} onClose={() => setDuzenlenecek(null)} />}
      {duzenlenecek?.tur === IADE_ODEME_TUR && iadeById.get(String(duzenlenecek.iadeId)) && (
        <IadeOdemeFormu iade={iadeById.get(String(duzenlenecek.iadeId))} hareket={duzenlenecek} hesaplar={kasaHesaplari} payments={payments}
          hareketler={hesapHareketleri} bugun={bugun} onKaydet={g => hareketGuncelle(g, duzenlenecek)} onClose={() => setDuzenlenecek(null)} />
      )}
      {duzenlenecek?.tur === ORTAK_CARI_TUR && <OrtakCariFormu ortaklar={ortaklar} hesaplar={kasaHesaplari} hareket={duzenlenecek} bugun={bugun}
        onKaydet={g => hareketGuncelle(g, duzenlenecek)} onClose={() => setDuzenlenecek(null)} />}
      {duzenlenecek?.tur === "avans" && <AvansFormu calisanlar={calisanlar} hesaplar={kasaHesaplari} hareket={duzenlenecek} hareketler={hesapHareketleri} giderler={giderler}
        taraf={duzenlenecek.tedarikciId != null ? "tedarikci" : "calisan"} tedarikciler={tumTedarikciler || tedarikciler} rates={rates} ratesErr={ratesErr}
        onKaydet={g => hareketGuncelle(g, duzenlenecek)} onClose={() => setDuzenlenecek(null)} />}
      {duzenKalemi && odemeKilidi && (
        <Modal title="Ödemeyi Düzenle" onClose={() => setDuzenlenecek(null)}>
          <LockConflict lockedBy={odemeKilidi.lockedBy} lockedAt={odemeKilidi.lockedAt} onForce={odemeKilidiDevral} onCancel={() => setDuzenlenecek(null)} />
        </Modal>
      )}
      {duzenKalemi && !odemeKilidi && (
        <OdemeKayitPenceresi rates={rates} ratesErr={ratesErr} kalem={duzenKalemi} davranis={turMap.get(String(duzenKalemi.turId))?.davranis || DAVRANIS.NORMAL} turAd={turMap.get(String(duzenKalemi.turId))?.ad || "Gider"}
          turMap={turMap} hareketler={hesapHareketleri} hesaplar={kasaHesaplari} hesapSecimi odemeYetkisi={canDo("gider_odeme") && !!setHesapHareketleri} bugun={bugun}
          giderler={giderler} yururlukAy={yururlukAy} cekler={cekler} payments={payments} tedarikciler={tedarikciler}
          duzenlenen={duzenlenecek} onDuzenle={hareketGuncelle} onKaydet={() => {}} onSil={() => {}} onClose={() => setDuzenlenecek(null)} />
      )}
      {silinecekHareket && (
        silinecekHareket.tur === DUZELTME_TUR ? (
          <ConfirmDialog title={`${DUZELTME_TUR_ADI} silinsin mi?`}
            message={`${silinecekHareket.tarih ? fmtTR(silinecekHareket.tarih) : "Tarihsiz"} tarihli ${para(silinecekHareket.tutar, hareketPb(silinecekHareket))} ${DUZELTME_TUR_ADI.toLocaleLowerCase("tr-TR")} çöp kutusuna taşınacak; hesabın bakiyesi düzeltmeden önceki hâline döner.`}
            confirmLabel="Sil" onConfirm={() => hareketSil(silinecekHareket)} onCancel={() => setSilinecekHareket(null)} />
        ) :
        (silinecekHareket.tur === ORTAK_CARI_TUR || silinecekHareket.tur === TEMETTU_STOPAJ_TUR) ? (
          <ConfirmDialog title="Ortak cari hareketi silinsin mi?"
            message={`${silinecekHareket.tarih ? fmtTR(silinecekHareket.tarih) : "Tarihsiz"} tarihli ${para(silinecekHareket.dovizTutar ?? silinecekHareket.tutar, hareketPb(silinecekHareket))} hareket çöp kutusuna taşınacak; ortağın bakiyesi buna göre yeniden hesaplanır.${temettuHareketiMi(silinecekHareket) ? ` ${TEMETTU_ISLEM_SILME_NOTU}` : ""}`}
            confirmLabel="Sil" onConfirm={() => hareketSil(silinecekHareket)} onCancel={() => setSilinecekHareket(null)} />
        ) :
        <ConfirmDialog title={silinecekHareket.tur === "avans" ? "Avans silinsin mi?" : "Ödeme silinsin mi?"}
          message={`${silinecekHareket.tarih ? fmtTR(silinecekHareket.tarih) : "Tarihsiz"} tarihli ${silinecekHareket.tutar == null ? "tutarsız (aktarılan)" : para(silinecekHareket.tutar, "TRY")} ${silinecekHareket.tur === "avans" ? "avans" : "ödeme"} çöp kutusuna taşınacak; ${silinecekHareket.tur === "avans" ? (silinecekHareket.tedarikciId != null ? "tedarikçinin açık avansı" : "çalışanın açık avansı") : "kalemin kalanı"} buna göre yeniden hesaplanır.`}
          confirmLabel="Sil" onConfirm={() => hareketSil(silinecekHareket)} onCancel={() => setSilinecekHareket(null)} />
      )}
      {tasinacak && tasimaPlani && !hesapKilidi && (
        <HesapSilPenceresi hesap={tasinacak} plan={tasimaPlani} onTasi={tasiVeSil} onHesapsiz={() => tasiVeSil(null)} onClose={() => setTasinacak(null)} />
      )}
      {silinecek && (
        <ConfirmDialog title="Hesap silinsin mi?" message={`“${silinecek.ad}” hesabının hiç hareketi yok.`}
          confirmLabel="Hesabı Sil" onConfirm={sil} onCancel={() => setSilinecek(null)} />
      )}
      {/* Spec 0058 R4, Q5 (AC-6): toplu işlem listenin tamamını etkiler (sayfayı değil, spec 0062 R17); onay sayıyı ve eşiğin durumunu söyler. */}
      {topluOnay && (
        <ConfirmDialog title="Listedeki kayıtlar kapsam dışı bırakılsın mı?" icon="check" confirmIcon="check" confirmLabel="Kapsam Dışı Bırak"
          message={[`${topluOnay.satirlar.length} ${topluOnay.tur === "odeme" ? "ödeme" : "tahsilat"} kaydı kapsam dışı bırakılacak.`,
            esik && !hepsiniGoster ? `Başlangıç tarihi süzgeci açık (${fmtTR(esik)}); yalnız başlangıç tarihinden sonraki kayıtlar etkilenir; listenin bütün sayfaları dahil.` : "Başlangıç tarihi süzgeci kapalı; listedeki bütün kayıtlar, bütün sayfalarıyla etkilenir.",
            KAPSAM_DISI_ACIKLAMA].join(" ")}
          onConfirm={() => { kapsamDisiBirak(topluOnay.satirlar, true); setTopluOnay(null); }} onCancel={() => setTopluOnay(null)} />
      )}
    </div>
  );
};
