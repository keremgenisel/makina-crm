import { useState, useMemo } from "react";
import { CUR_SYM, ODEME_YONTEMLERI, tipRenk } from "../../lib/constants";
import { fmtCur, calcKDV, parseMoney, sumPayments, calcCiro, isFaturali, isYurtIci, normalizeSaleType, getKdvRateForDate, isPaymentReceived, tahsilEdilecekKdv, tahsilKdvOrani, kalipCapiOnDoldur, trLower } from "../../lib/utils";
import { Icon, Field, Input, EMAIL_RE, PHONE_RE, Select, MoneyInput, Btn, Modal, CountryCityFields, KalipCapiFields, PickOrType, PaymentRowsEditor, LockConflict, SearchSelect, DateInput } from "../ui";
import { HataMetni, Ipucu, BolumBasligi, BosDurum, UyariSeridi } from "../tasarim";
import { satisIadesi, iadeBorcPayi, IADE_METIN } from "../../lib/iade"; // spec 0171
import { serisizDusulecek, serisizSecenekMetni, seriliSecenekMetni, partiSecenekAdi, PANO_SEKME_ADI, modelStokSayaci, modelStokOku, modelStokMetni } from "../../lib/stokDurumu";
import { uretimdeSuzulmusModeller, URETIM_DEGIL_IBARESI } from "../../lib/uretimdekiModeller";
import { makinaDurumuOnDoldur, MAKINA_DURUMU_KAYNAK, satisKuruUygula } from "../../lib/satisKaydi";
import { durumYaz, kalipDurumuTuret, aynaSatirMi, aynaDurumu, aynaUretimFormuMetni, musteriKalipAnahtari, KALIP_DURUM_ADLARI, AYNA_SATIR_IBARESI, MAKINA_DURUMU_ETIKETI } from "../../lib/musteriDurumu";
import { MakinaDurumuSecici, KalipDurumuSecici } from "./DurumSecici";
import { useLock } from "../../hooks/useLock";
import { OdemeSatiriHesap } from "../kasa/TahsilatHesap";
import { OdemeSatiriKur } from "../kasa/TahsilatKur";
import { PARA_BIRIMI_UYARISI } from "../../lib/kurFarki";
import { kartYansitmaAyrim, makinaKartOdemesi, kartTahsilEdildiMi } from "../../lib/krediKarti";
import { SatisTevkifatAlani, SatisTevkifatOzetSatirlari } from "../SatisTevkifatAlani";
import { SatisTipiSecici } from "../SatisTipiSecici";
import { FaturaTarihiAlani } from "../FaturaTarihiAlani"; // spec 0184 R21
import { faturaTarihiAcikMi } from "../../lib/faturaTarihi";
import { IhracKayitliOzetSatirlari } from "../IhracKayitliOzet";
import { KdvIstisnasiAlani, KdvIstisnasiOzetSatirlari } from "../KdvIstisnasiAlani";
import { satisTevkifatOzeti, makinaKartTabaniEskiMi } from "../../lib/satisTevkifat";

// Spec 0109 R1, R1/2, R5–R7, R17: makina durumunun ön doldurması ve temizliği. Ön doldurma koşulsuz ezer ve işareti ONDOLDU yapar.
// Temizlik (triyaj bulgu 1, Karar 21) YALNIZ değer bir stok satırından geldiyse (ONDOLDU) alanı siler ve işareti ELLE yapar
// (kayıtta damgalanmaz, stok dışı satışta alan doğmaz, 0106 R3); kayıttan gelen ya da elle seçilen değere dokunmaz (R9/3).
const makinaDurumuOndoldu = (stokSatiri) => ({ ...makinaDurumuOnDoldur(stokSatiri), [MAKINA_DURUMU_KAYNAK.ALAN]: MAKINA_DURUMU_KAYNAK.ONDOLDU });
const makinaDurumuTemizle = (p) => (p[MAKINA_DURUMU_KAYNAK.ALAN] === MAKINA_DURUMU_KAYNAK.ONDOLDU
  ? { ...durumYaz(p, "makinaDurumu", ""), [MAKINA_DURUMU_KAYNAK.ALAN]: MAKINA_DURUMU_KAYNAK.ELLE }
  : p);

export const CustomerAddEditForm = ({
  modal, form, setForm, save, onClose,
  iadeler = null, // spec 0171 R14/2, Karar 44: iadesi olan makinanın borcu iadeyle; düzenleme kilitlenmez, uyarı yazılır
  stock, models, kalipDefs = [], dealers, factory,
  kdvRates, payments, geoData, loadingGeo,
  addLabel, entity, parts = [], partTypeDefs = [], krediKartiKomisyonlari = null,
  draftBar = null,
  cekler = [], // spec 0040: ilk ödemedeki çek satırında çek alanları
  // Spec 0063 R1, R2, R16: ilk ödeme satırlarının tahsilat hesabı; kapı null (boş dizi değil), yalnız Kasa yetkisiyle dolu.
  kasaHesaplari = null, tahsilatHesapVarsayilan = null,
  // Spec 0002 (R15, plan M8): üretim tarihi ve satış kuru satırı yalnız gider yetkisiyle çizilir.
  giderYetki = false,
  // Spec 0100 R7/2, R7/2a, C13: stoktan seçilmeden yapılan satışın üretim partisi (yalnız gider yetkisiyle dolu gelir).
  uretimPartileri = [],
  // Spec 0105 R24, C2: ayar bütün olarak gelir ve yalnız süzme yardımcısına verilir; varsayılan "hepsi üretimde".
  appSettings = {},
  // Spec 0106 R26/2: Customers'ın bir kez kurduğu üretim formu haritası ve Extra Kalıp grubu (kalıp seçicisinin "Otomatik" etiketi).
  durumBaglami = null,
  // Spec 0169 R2/2, Karar 36: ilk ödeme satırının kur önerisi (kaydın satış kuruyla aynı kaynaktan) için günün kuru.
  gununKurlari = null, kurAlinamadi = false,
}) => {
  const [modelPicker, setModelPicker] = useState(false);
  // Spec 0105 R9/2, C4, Karar 23: stok sayacı çizim başına bir kez, yalnız `{ stock }` ile; kart modelini anahtarla okur.
  const stokSayaci = useMemo(() => modelStokSayaci({ stock }), [stock]);
  // Spec 0103 R1/2, R4 (0100 R7/2a'nın kip yarısını ters çevirir): parti seçicisi gider yetkisiyle ekleme ve BÜTÜN düzenleme
  // kiplerinde çizilir; stoktan seçim ölçütü (0100 R7/2b) yalnız stok seçicisinin çizildiği iki kipte uygulanır, öteki
  // düzenlemede stokta duran aynı seriyle bir satır seçiciyi gizlemesin.
  const stokSatirlari = (stock && form.model) ? stock.filter(s => s.model === form.model) : [];
  const seriBekleyenDuzenleme = !!(modal?.edit && form.seriNoBekliyor && !modal.edit.serialNo);
  const stoktanSecildi = !!form._stokSerisiz || (!form._manualSerial && !!form.serialNo && stokSatirlari.some(s => s.serialNo === form.serialNo));
  const stokSecicisiKipi = modal === "add" || seriBekleyenDuzenleme;
  const partiSecicisi = giderYetki && !(stokSecicisiKipi && stoktanSecildi);
  const { lockLoading, lockConflict, forceAcquire } = useLock("customer", modal?.edit?.id ?? null);

  // Seri no yarışı önleyici kilit: stoktan bir seri seçildiği anda o seri kilitlenir,
  // başka kullanıcı aynı seriyi seçerse uyarı görür ve kaydedemez. Kilit fail-open
  // olduğu için tek başına garanti değildir — asıl güvence App.jsx'teki çakışma
  // birleştirmesinin seri no kontrolü; bu katman çakışmayı daha oluşmadan engeller.
  const isStockSerialPick = !form._manualSerial && !form._stokSerisiz && !!form.serialNo && !!form.model
    && (modal === "add" || (modal?.edit && form.seriNoBekliyor && !modal.edit.serialNo));
  const { lockConflict: serialLock, forceAcquire: forceSerialLock } =
    useLock("stok-seri", isStockSerialPick ? `${form.model}::${form.serialNo}` : null);

  // Kredi kartı + "komisyonu yansıt" (option B): komisyon da KDV matrahında. Bu makinada müşteriye yansıtılan
  // toplam kart komisyonu (İlk Ödeme satırları + mevcut ödemeler) → hem üstteki Fatura Bedeli KDV kutusu hem
  // Kalan Borç, KDV'yi (fatura + komisyon) üzerinden gösterir; alttaki kart kutusuyla birebir aynı olur.
  // Spec 0079 revizyon 2 (R9/2): kart kırılımı müşterinin ödediği (tevkifat düşülmüş) KDV oranıyla; 0 = faturasız/yurtdışı.
  const kkOran = tahsilKdvOrani(form.faturali, form.installDate, kdvRates, form);
  const ilkKom = (form._ilkOdemeSatirlari || []).reduce((s, r) => {
    if (r.yontem !== "Kredi Kartı" || !r.taksitSayisi || !r.kkYansit) return s;
    const a = kartYansitmaAyrim(parseMoney(r.tutar), r.taksitSayisi, krediKartiKomisyonlari, kkOran, form.installDate);
    return s + (a ? a.komisyon : 0);
  }, 0);
  const mevcutKom = (payments || []).reduce((s, p) =>
    s + (form.id && p.customerId === form.id && p.yontem === "Kredi Kartı" && p.kartKomisyonu && p.kartKomisyonu.yansitildi ? Number(p.kartKomisyonu.toplamKesinti) || 0 : 0), 0);
  const faturaKdvEfektif = tahsilEdilecekKdv(form.faturali, parseMoney(form.faturaBedeli) + ilkKom + mevcutKom, form.installDate, kdvRates, form);
  // Spec 0079 R23: tevkifatlı faturada KDV kutusunun içinde beş satır (aynı matrah: fatura bedeli + yansıtılan komisyon).
  const tevOzet = satisTevkifatOzeti(form.faturali, parseMoney(form.faturaBedeli) + ilkKom + mevcutKom, form.installDate, kdvRates, form);
  // İlk ödeme satırlarını (kredi kartında kartKomisyonu snapshot'ı ile) kur → borçtan yalnız GERÇEKTEN
  // tahsil edilenler düşer; blokajlı kredi kartı (tek çekim/taksit) henüz hesaba geçmedi → düşmez, komisyonu
  // gösterime eklenir (çekilen kart tutarı = borç). Snapshot'sız ham satırda isPaymentReceived kartı yanlış
  // "tahsil edildi" sayıyordu (bkz. ilkSatisOdemeleri / doAdd).
  const ilkKayitlar = (form._ilkOdemeSatirlari || []).filter(r => parseMoney(r.tutar) > 0).map(r => {
    if (r.yontem === "Kredi Kartı" && r.taksitSayisi) {
      const mk = makinaKartOdemesi(parseMoney(r.tutar), r.taksitSayisi, krediKartiKomisyonlari, r.kartTarihi || form.installDate, !!r.kkYansit, kkOran);
      return { yontem: "Kredi Kartı", tutar: mk.tutar, kartKomisyonu: mk.kartKomisyonu };
    }
    return { yontem: r.yontem || "Nakit", tutar: parseMoney(r.tutar), ...(r.yontem === "Çek" ? { tahsilEdildi: false } : {}) };
  });
  const ilkBorcDusen = ilkKayitlar.filter(isPaymentReceived).reduce((s, p) => s + parseMoney(p.tutar), 0);
  // Yansıtılan + blokajlı (henüz hesaba geçmemiş) kredi kartı komisyonu — hem ilk ödemeler hem mevcut ödemeler.
  const blokeKom = (kk) => kk && kk.yansitildi && Number(kk.blokajGun) > 0 && !kartTahsilEdildiMi(kk) ? Number(kk.toplamKesinti) || 0 : 0;
  const ilkKomBloke = ilkKayitlar.reduce((s, p) => s + blokeKom(p.kartKomisyonu), 0);
  const mevcutKomBloke = (payments || []).reduce((s, p) => s + (form.id && p.customerId === form.id && !p.deletedAt && p.yontem === "Kredi Kartı" ? blokeKom(p.kartKomisyonu) : 0), 0);
  // Gösterilen Kalan Borç, Borçlu Firmalar / Beklenen Tahsilat / müşteri detayıyla birebir aynı: yuvarlanmamış
  // ciro − alınan ödeme + yansıtılan (bloke) komisyon; tek yuvarlama fmtCur'da (çift yuvarlama 1 TL saptırıyordu).
  const kalanBorcGoster = modal === "add"
    ? Math.max(0, parseMoney(form.fabrikaSatisBedeli) + faturaKdvEfektif + parseMoney(form.komisyon) - ilkBorcDusen) + ilkKomBloke
    : Math.max(0, calcCiro({ ...form, id: form.id ?? -1 }, kdvRates, payments) - (iadeler ? iadeBorcPayi(iadeler, form.id ?? -1) : 0) - sumPayments(form.id ?? -1, payments)) + mevcutKomBloke;
  const iadesi = modal !== "add" && iadeler && form.id != null ? satisIadesi(iadeler, form.id) : null;

  // Seçilen stok makinanın kit parçalarından, "makinada seç" tipli her tip için bir parça
  // eşleştirir ve tipSecimleri haritasına doldurur. Kit'ten gelen tipler _kitTipler'e yazılır
  // (o seçimler stoka zaten girmediği için makina atanınca tekrar düşülmez).
  const getKitAutoFill = (stockEntry) => {
    if (!stockEntry?.parcalar?.length) return {};
    const tipSecimleri = {};
    const kitTipler = [];
    for (const tip of partTypeDefs) {
      if (!tip.makinaSecici) continue;
      const row = stockEntry.parcalar.find(r => {
        const part = parts.find(p => String(p.id) === String(r.partId));
        return part && (part.tip || "Standart") === tip.ad;
      });
      if (row) { tipSecimleri[tip.id] = String(row.partId); kitTipler.push(tip.id); }
    }
    return Object.keys(tipSecimleri).length ? { tipSecimleri, _kitTipler: kitTipler } : {};
  };

  if (modal?.edit && lockConflict) {
    return (
      <Modal wide maxWidth={600} title={`${entity} Düzenle`} onClose={onClose}>
        <LockConflict lockedBy={lockConflict.lockedBy} lockedAt={lockConflict.lockedAt}
          onForce={forceAcquire} onCancel={onClose} />
      </Modal>
    );
  }

  return (
    <Modal wide maxWidth={1180} maxHeight="88vh" title={modal === "add" ? addLabel : `${entity} Düzenle`} onClose={onClose}
      footer={<div style={{ display: "flex", gap: 8 }}>
        <Btn variant="ghost" onClick={onClose}>İptal</Btn>
        <Btn onClick={save} disabled={!!serialLock} title={serialLock ? "Seçilen seri no başka kullanıcı tarafından işleniyor" : undefined}><Icon name="check" size={14} /> Kaydet</Btn>
      </div>}>
      {draftBar}
      {iadesi && <UyariSeridi aile="uyari" testId="iade-duzenleme-uyarisi">{IADE_METIN.satisDuzenlemeUyarisi}</UyariSeridi>}
      <BolumBasligi>Firma Bilgileri</BolumBasligi>

      <Field label="Satın Alan">
        <div style={{ maxWidth: "50%" }}>
          <Input value={form.name || ""} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Satın alan firma / kişi" />
          <HataMetni>{!form.name?.trim() ? "Satın alan adı girilmedi" : ""}</HataMetni>
        </div>
      </Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Yetkili 1 - Ad Soyad"><Input value={form.yetkili1Ad || ""} onChange={e => setForm(p => ({ ...p, yetkili1Ad: e.target.value }))} placeholder="Ad Soyad" /></Field>
        <Field label="Yetkili 1 - Telefon">
          <Input value={form.yetkili1Tel || ""} onChange={e => setForm(p => ({ ...p, yetkili1Tel: e.target.value }))} placeholder="0xxx xxx xx xx" />
          <HataMetni>{form.yetkili1Tel && !PHONE_RE.test(form.yetkili1Tel) ? "Geçersiz telefon formatı" : ""}</HataMetni>
        </Field>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Yetkili 2 - Ad Soyad"><Input value={form.yetkili2Ad || ""} onChange={e => setForm(p => ({ ...p, yetkili2Ad: e.target.value }))} placeholder="Ad Soyad" /></Field>
        <Field label="Yetkili 2 - Telefon">
          <Input value={form.yetkili2Tel || ""} onChange={e => setForm(p => ({ ...p, yetkili2Tel: e.target.value }))} placeholder="0xxx xxx xx xx" />
          <HataMetni>{form.yetkili2Tel && !PHONE_RE.test(form.yetkili2Tel) ? "Geçersiz telefon formatı" : ""}</HataMetni>
        </Field>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Şirket Telefonu">
          <Input value={form.phone || ""} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} placeholder="0xxx xxx xx xx" />
          <HataMetni>{form.phone && !PHONE_RE.test(form.phone) ? "Geçersiz telefon formatı" : ""}</HataMetni>
        </Field>
        <Field label="E-posta">
          <Input value={form.email || ""} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="ornek@firma.com" />
          <HataMetni>{form.email && !EMAIL_RE.test(form.email) ? "Geçersiz e-posta formatı" : ""}</HataMetni>
        </Field>
      </div>

      <Field label="Adres Satırı"><Input value={form.adres || ""} onChange={e => setForm(p => ({ ...p, adres: e.target.value }))} placeholder="Mahalle, cadde, no..." /></Field>
      <CountryCityFields country={form.country} city={form.city} ilce={form.ilce}
        onCountry={v => setForm(p => ({ ...p, country: v }))}
        onCity={v => setForm(p => ({ ...p, city: v }))}
        onIlce={v => setForm(p => ({ ...p, ilce: v }))}
        geoData={geoData} loadingGeo={loadingGeo} />

      <BolumBasligi ust={28}>Makina Bilgileri</BolumBasligi>

      <Field label="Kalıp Sayısı (otomatik)">
        <div style={{ maxWidth: 220, padding: "8px 12px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 14, background: "var(--n150, #f1f5f9)", color: "var(--n500, #64748b)", display: "flex", alignItems: "center", gap: 8 }}>
          <b style={{ color: "var(--n900, #0f172a)", fontSize: 16 }}>{(form.kaliplar || []).length}</b>
          <span style={{ fontSize: 12 }}>kalıp · aşağıdaki listeden eklenir/silinir</span>
        </div>
      </Field>

      <Field label="Model">
        <div
          onClick={() => setModelPicker(p => !p)}
          style={{ padding: "8px 12px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 14, background: "var(--n100, #f8fafc)", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", userSelect: "none" }}
        >
          <span style={{ color: form.model ? "var(--n900, #0f172a)" : "var(--n400, #94a3b8)" }}>{form.model || "Model seçin..."}</span>
          <span style={{ color: "var(--n400, #94a3b8)", fontSize: 12 }}>{modelPicker ? "▲" : "▼"}</span>
        </div>
        {modelPicker && (() => {
          // Spec 0105 R1–R8/2, Karar 31, 32: ızgara süzülmüş listeyi katalog sırasıyla çizer; özgün ve formdaki model korunur,
          // stokta canlı satırı olan model kalır. Boş liste iki ayrı durumla anlatılır.
          const kartlar = uretimdeSuzulmusModeller(appSettings, models, {
            korunan: [modal?.edit?.model, form.model],
            stoktaMi: ad => modelStokOku(stokSayaci, ad).toplam > 0,
          });
          if (!(models || []).length) return <div style={{ marginTop: 8 }}><BosDurum testId="bos-model-secici" baslik={MODEL_BOS_KATALOG.baslik} metin={MODEL_BOS_KATALOG.metin} /></div>;
          if (!kartlar.length) return <div style={{ marginTop: 8 }}><BosDurum testId="bos-model-secici-uretimde" baslik={MODEL_BOS_URETIMDE.baslik} metin={MODEL_BOS_URETIMDE.metin} /></div>;
          return (
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {kartlar.map(({ m, uretimde }) => (
              <div
                key={m.model}
                onClick={() => { setForm(p => ({ ...(p.model !== m.model ? makinaDurumuTemizle(p) : p), model: m.model, ...(p._stokSerisiz && p.model !== m.model ? { _stokSerisiz: false, serialNo: "" } : {}) })); setModelPicker(false); }}
                style={{ padding: "10px 12px", borderRadius: 8, cursor: "pointer", border: "2px solid", borderColor: form.model === m.model ? "var(--brand, #e85d1a)" : "var(--n200, #e2e8f0)", background: form.model === m.model ? "var(--ambBg3, #fff7ed)" : "var(--surface, #ffffff)" }}
              >
                <div style={{ fontWeight: 700, fontSize: 13, color: "var(--n900, #0f172a)" }}>{m.model}{!uretimde && <span style={{ fontWeight: 400, color: "var(--n500, #64748b)" }}> · {URETIM_DEGIL_IBARESI}</span>}</div>
                <div style={{ fontSize: 11, color: "var(--n500, #64748b)", marginTop: 2 }}>{m.sogutma}</div>
                <div style={{ fontSize: 11, color: "var(--brand, #e85d1a)", fontWeight: 600 }}>{m.kapasite}</div>
                <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)" }}>Ø {m.kalip}</div>
                <div data-testid={`model-stok-${m.model}`} style={{ fontSize: 11, color: "var(--n500, #64748b)", marginTop: 2 }}>{modelStokMetni(modelStokOku(stokSayaci, m.model))}</div>
              </div>
            ))}
          </div>
          );
        })()}
      </Field>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, alignItems: "start" }}>
      <Field label="Seri Numarası" style={{ gridColumn: 1 }}>
        {(() => {
          const stockForModel = (stock && form.model) ? stock.filter(s => s.model === form.model) : [];
          const serili = stockForModel.filter(s => s.serialNo);
          const serisiz = stockForModel.filter(s => !s.serialNo);
          const isSerialPendingEdit = modal?.edit && form.seriNoBekliyor && !modal.edit.serialNo;
          // Spec 0104 R16, Karar 10, 27: stoktan zaten düşülmüş (sourceStockId'li) seri bekleyen kayıtta stok seçicisi çizilmez;
          // düz giriş yazılınca _manualSerial işaretlenir, böylece kayıt yolu ikinci bir satır düşmez.
          const stokBagliBekleyen = !!(isSerialPendingEdit && modal.edit.sourceStockId);
          // Spec 0104 R18, Karar 29: serisiz dalda girilen numara bu modelin bir stok satırında duruyor mu (kırpılmış, Türkçe küçük).
          const seriAnahtari = (v) => trLower(String(v || "").trim());
          const stoktaDuranSeri = !!form._stokSerisiz && !!seriAnahtari(form.serialNo)
            && stockForModel.some(s => s.serialNo && seriAnahtari(s.serialNo) === seriAnahtari(form.serialNo));
          if ((modal === "add" || isSerialPendingEdit) && !stokBagliBekleyen && stock && form.model && stockForModel.length > 0 && !form._manualSerial) {
            return (
              <>
                {/* Triyaj (bulgu 1): spec 0104 Karar 36'dan önce stoktan serisiz eklenen satışların stoğu düşülmüş ama kayda
                    sourceStockId yazılmamıştı; veri bu kaydı ayırt etmiyor, bu yüzden yalnız uyarı (engel değil). */}
                {isSerialPendingEdit && <Ipucu>{SERI_BEKLEYEN_CIFT_DUSUM_IPUCU}</Ipucu>}
                <Select value={form._stokSerisiz ? "__serisiz__" : (form.serialNo || "")} onChange={e => {
                  if (e.target.value === "__manual__") {
                    setForm(p => ({ ...makinaDurumuTemizle(p), _manualSerial: true, _stokSerisiz: false, serialNo: "", _kitTipler: [] })); // spec 0109 R6
                  } else if (e.target.value === "__serisiz__") {
                    // Spec 0100 R6/3, plan P3: kit ön doldurması düşülecek makinanın kendisinden (motorun seçimi).
                    // Spec 0101 R13: kalıp çapı da aynı satırdan.
                    const firstSerisiz = serisizDusulecek(stockForModel, form.model);
                    // Spec 0109 R3: makina durumu da aynı satırdan (ön doldurma; kayıt anında gerçek satırdan yeniden yazılır).
                    setForm(p => ({ ...p, _stokSerisiz: true, serialNo: "", ...getKitAutoFill(firstSerisiz), ...kalipCapiOnDoldur(firstSerisiz), ...makinaDurumuOndoldu(firstSerisiz) }));
                  } else if (e.target.value === "") {
                    // Spec 0101 R11/2, Karar 10: boş seçenek bir makina seçimi değildir. Serisiz satırların seri no'su tam
                    // olarak "" olduğu için eskiden ilk serisiz satır bulunuyor, kit (ve çap) sessizce ondan doluyordu.
                    setForm(p => ({ ...makinaDurumuTemizle(p), _stokSerisiz: false, serialNo: "" })); // spec 0109 R5
                  } else {
                    // Spec 0101 R11, R12, R12/2: çapı doluysa formdakini bütün olarak ezer, boşsa forma dokunmaz.
                    const stockEntry = stockForModel.find(s => s.serialNo === e.target.value);
                    setForm(p => ({ ...p, _stokSerisiz: false, serialNo: e.target.value, ...getKitAutoFill(stockEntry), ...kalipCapiOnDoldur(stockEntry), ...makinaDurumuOndoldu(stockEntry) })); // spec 0109 R1, R1/2
                  }
                }}>
                  <option value="">Stoktan seçin... ({stockForModel.length} adet)</option>
                  {/* Spec 0100 R6, R6/2: durum yalnız serili seçenekte; serisiz tek seçenek durum kırılımını yazar. */}
                  {serili.map(s => <option key={s.id} value={s.serialNo}>{seriliSecenekMetni(s)}</option>)}
                  {serisiz.length > 0 && <option value="__serisiz__">{serisizSecenekMetni(stockForModel, form.model)}</option>}
                  <option value="__manual__">Manuel gir (stok dışı / eski müşteri)</option>
                </Select>
                {form._stokSerisiz ? (
                  <>
                    {/* Spec 0104 R1–R5, Karar 1, 8, 30: numara serisiz düşümle aynı ekranda; yalnız satış kaydına yazılır, kayıt yolu değişmez. */}
                    <div style={{ marginTop: 6 }}>
                      <Input aria-label="Seri numarası" value={form.serialNo || ""} onChange={e => setForm(p => ({ ...p, serialNo: e.target.value }))} placeholder="AK140-2026-001" />
                    </div>
                    <div style={{ fontSize: 11, color: "var(--amb600, #d97706)", marginTop: 5, fontWeight: 600 }}>
                      Stoktan 1 adet düşülecek. Seri numarasını şimdi girebilir ya da boş bırakıp sonra 'Müşteriyi Düzenle' bölümünden girebilirsiniz.
                    </div>
                    {/* Triyaj (bulgu 4): engellemeyen ipucu sözlüğün Ipucu'su (hata dili değil). */}
                    {stoktaDuranSeri && <Ipucu>Bu seri numarası stokta duruyor; o makinayı satmak için listeden serili satırı seçin.</Ipucu>}
                  </>
                ) : serialLock ? (
                  <div style={{ fontSize: 11, color: "var(--red600, #dc2626)", marginTop: 5, fontWeight: 700 }}>
                    ⚠ Bu seri no şu anda {serialLock.lockedBy || "başka bir kullanıcı"} tarafından işleniyor. Kaydetmek için farklı bir seri seçin
                    <button onClick={forceSerialLock}
                      style={{ marginLeft: 6, fontSize: 11, color: "var(--red600, #dc2626)", background: "none", border: "1px solid #fca5a5", borderRadius: 6, cursor: "pointer", padding: "1px 8px", fontWeight: 700 }}>
                      veya devral
                    </button>
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: "var(--emerald, #059669)", marginTop: 5, fontWeight: 600 }}>
                    Stoktan seçilen seri no satış kaydedilince stoktan otomatik düşülür
                  </div>
                )}
              </>
            );
          }
          return (
            <>
              <Input value={form.serialNo || ""} onChange={e => setForm(p => ({ ...p, serialNo: e.target.value, ...(stokBagliBekleyen ? { _manualSerial: true } : {}) }))} placeholder="AK140-2026-001" autoFocus={form._manualSerial && !stokBagliBekleyen} />
              {(modal === "add" || isSerialPendingEdit) && !stokBagliBekleyen && form._manualSerial && stockForModel.length > 0 && (
                <button onClick={() => setForm(p => ({ ...p, _manualSerial: false, serialNo: "" }))}
                  style={{ marginTop: 5, fontSize: 11, color: "var(--brand, #e85d1a)", background: "none", border: "none", cursor: "pointer", padding: 0, fontWeight: 600 }}>
                  Stoktan seçime dön
                </button>
              )}
              {(modal === "add" || isSerialPendingEdit) && !stokBagliBekleyen && form._manualSerial && (
                <Ipucu>
                  {/* Spec 0104 R12, R12/2, Karar 5, 12: son cümle yalnız dönülecek stok varken (düğmenin koşulu). */}
                  Manuel girilen seri no stoktan düşülmez; stok dışı makina ve eski müşteri kaydı için uygundur.
                  {stockForModel.length > 0 && " Stoktaki bir makinayı satıyorsanız 'Stoktan seçime dön' düğmesine basın."}
                </Ipucu>
              )}
              {(modal === "add" || isSerialPendingEdit) && stock && form.model && stockForModel.length === 0 && (
                <div style={{ fontSize: 11, color: "var(--red600, #dc2626)", marginTop: 5 }}>
                  Bu modelden stokta makina yok, seri no elle girilecek.
                </div>
              )}
              {(modal === "add" || isSerialPendingEdit) && stock && !form.model && (
                <Ipucu>
                  Stoktan seri no seçebilmek için önce yukarıdan <b>Model</b> seçin.
                </Ipucu>
              )}
            </>
          );
        })()}
      </Field>
      {/* Spec 0101 R7: paylaşılan alan (ui.jsx); stok formu da aynı bileşeni çağırır. */}
      <KalipCapiFields value={form.kalipCapi} onChange={kc => setForm(p => ({ ...p, kalipCapi: kc }))} />
      </div>

      <Field label={`Kalıp Ölçüleri (${(form.kaliplar || []).length} kalıp)`}>
        {(form.kaliplar || []).map((k, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "auto 1fr 1fr auto auto 36px", gap: 8, alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--n400, #94a3b8)", whiteSpace: "nowrap" }}>{i + 1}.</span>
            <SearchSelect value={k.ad || ""} placeholder="Kalıp seçin..." searchPlaceholder="Kalıp ara..."
              options={kalipDefs.map(d => ({ value: d.ad, label: d.ad }))}
              onChange={val => setForm(p => {
                const arr = [...(p.kaliplar || [])];
                arr[i] = { ...arr[i], ad: val };
                return { ...p, kaliplar: arr, kalipSayisi: arr.length };
              })} />
            <Input value={k.olcu || ""} placeholder="Ölçü (örn: 55x125 mm)"
              onChange={e => setForm(p => {
                const arr = [...(p.kaliplar || [])];
                arr[i] = { ...arr[i], olcu: e.target.value };
                return { ...p, kaliplar: arr, kalipSayisi: arr.length };
              })} />
            {/* Spec 0107 R5, R6/4: ayna satırda kutu yok; Extra Kalıp'ın işareti salt okunur, kendi öğesinde. */}
            {aynaSatirMi(k) ? (
              <span data-testid="ayna-uretim-formu" style={{ fontSize: 12, color: "var(--n600, #475569)", whiteSpace: "nowrap" }}>
                {aynaUretimFormuMetni(k, form, durumBaglami?.grup)}
              </span>
            ) : (
            <label style={{ display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", fontSize: 12, color: "var(--n600, #475569)", cursor: "pointer" }}>
              <input type="checkbox" checked={!!k.uretimFormGonder}
                onChange={e => setForm(p => {
                  const arr = [...(p.kaliplar || [])];
                  arr[i] = { ...arr[i], uretimFormGonder: e.target.checked };
                  return { ...p, kaliplar: arr };
                })}
                style={{ width: 15, height: 15, accentColor: "var(--brand, #e85d1a)", cursor: "pointer" }} />
              Üretim formuna gönder
            </label>
            )}
            {/* Spec 0106 R11, R11/2, R7/2: kalıp durumu seçicisi; ayna satırda (Extra Kalıp satışının kopyası) seçici yok, durum
                satıştan okunur ve salt okunur yazılır. */}
            {aynaSatirMi(k) ? (
              <span data-testid="ayna-kalip-durumu" style={{ width: 210, fontSize: 12, color: "var(--n600, #475569)", whiteSpace: "nowrap" }}>
                {KALIP_DURUM_ADLARI[aynaDurumu(k, form, durumBaglami?.grup, durumBaglami?.harita)] || "—"} <span style={{ color: "var(--n400, #94a3b8)" }}>· {AYNA_SATIR_IBARESI}</span>
              </span>
            ) : (
              <div style={{ width: 210 }}>
              <KalipDurumuSecici value={k.kalipDurumu} ariaLabel={`${i + 1}. kalıp durumu`}
                turetilen={kalipDurumuTuret(k, musteriKalipAnahtari(form.id, i), durumBaglami?.harita)}
                onChange={v => setForm(p => {
                  const arr = [...(p.kaliplar || [])];
                  arr[i] = durumYaz(arr[i], "kalipDurumu", v);
                  return { ...p, kaliplar: arr };
                })} />
              </div>
            )}
            <button type="button" title="Bu kalıbı sil"
              onClick={() => setForm(p => {
                const arr = (p.kaliplar || []).filter((_, idx) => idx !== i);
                return { ...p, kaliplar: arr, kalipSayisi: arr.length };
              })}
              style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid var(--redBr, #fecaca)", background: "var(--redBg, #fef2f2)", color: "var(--red600, #dc2626)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}><Icon name="trash" size={15} /></button>
          </div>
        ))}
        <button type="button"
          onClick={() => setForm(p => {
            const arr = [...(p.kaliplar || []), { ad: "", olcu: "", uretimFormGonder: false }];
            return { ...p, kaliplar: arr, kalipSayisi: arr.length };
          })}
          style={{ marginTop: 4, padding: "8px 16px", borderRadius: 8, border: "1px dashed var(--brand, #e85d1a)", background: "var(--ambBg3, #fff7ed)", color: "var(--brand, #e85d1a)", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
          + Kalıp Ekle
        </button>
      </Field>

      {/* "Müşteri formunda seç" (makinaSecici) işaretli her parça tipi için otomatik seçici. Seçim form.tipSecimleri[tipId]'de tutulur. */}
      {partTypeDefs.filter(t => t.makinaSecici).map(tip => {
        const uygunParts = parts.filter(p => (p.tip || "Standart") === tip.ad && (!p.models?.length || !form.model || p.models.includes(form.model)));
        if (!uygunParts.length) return null;
        const secili = (form.tipSecimleri || {})[tip.id];
        const c = tipRenk(tip.ad, partTypeDefs);
        return (
          <Field key={tip.id} label={tip.ad}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {uygunParts.map(p => {
                const active = secili === String(p.id);
                return (
                  <button key={p.id} type="button"
                    onClick={() => setForm(prev => {
                      const cur = { ...(prev.tipSecimleri || {}) };
                      const val = String(p.id);
                      if (cur[tip.id] === val) delete cur[tip.id]; else cur[tip.id] = val;
                      return { ...prev, tipSecimleri: cur, _kitTipler: (prev._kitTipler || []).filter(id => id !== tip.id) };
                    })}
                    style={{ padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: "pointer", border: "1px solid",
                      borderColor: active ? c.border : "var(--n200, #e2e8f0)",
                      background: active ? c.bg : "var(--n100, #f8fafc)",
                      color: active ? c.color : "var(--n500, #64748b)" }}>
                    {p.ad}
                  </button>
                );
              })}
            </div>
          </Field>
        );
      })}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Garanti Başlangıç">
          <Input type="date" value={form.installDate || ""} onChange={e => {
            const d = e.target.value;
            const end = d ? `${parseInt(d.slice(0,4))+2}${d.slice(4)}` : "";
            setForm(p => ({ ...p, installDate: d, warrantyEnd: end }));
          }} />
        </Field>
        <Field label="Garanti Bitiş (otomatik)">
          <Input type="date" value={form.warrantyEnd || ""} onChange={e => setForm(p => ({ ...p, warrantyEnd: e.target.value }))} />
        </Field>
      </div>
      {/* Spec 0106 R4, R4/2, Karar 19: makina durumu Garanti Bitiş ile gider yetkisi bloğu arasında, hiçbir yetki perdesinde değil. */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label={MAKINA_DURUMU_ETIKETI}>
          <MakinaDurumuSecici value={form.makinaDurumu} onChange={v => setForm(p => ({ ...durumYaz(p, "makinaDurumu", v), [MAKINA_DURUMU_KAYNAK.ALAN]: MAKINA_DURUMU_KAYNAK.ELLE }))} />
        </Field>
      </div>
      {giderYetki && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Üretim Tarihi (maliyet için)">
            <Input type="date" aria-label="Üretim tarihi" value={form.uretimTarihi || ""} onChange={e => setForm(p => ({ ...p, uretimTarihi: e.target.value }))} />
          </Field>
          <div style={{ alignSelf: "center" }}><Ipucu>
            Stoktan satışta stoğa giriş tarihi otomatik yazılır. Boşsa stok hareketinden veya satış tarihinden tahmin edilir. Ortak gider payı bu tarihin ayından hesaplanır.
          </Ipucu></div>
        </div>
      )}
      {/* Spec 0100 R7/2–R7/2b, spec 0103 R1–R8/2: satışın üretim partisi. Yalnız gider yetkisiyle; ekleme ve bütün düzenleme
          kiplerinde (satılmış kaydın partisi buradan düzeltilir). Stok seçicisinin kiplerinde stoktan bir satır seçilince çizilmez
          (parti o satırdan gelir). Boş seçim alanı kayıttan siler. */}
      {partiSecicisi && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Üretim partisi">
            <Select aria-label="Üretim partisi" value={form.partiId != null ? String(form.partiId) : ""}
              onChange={e => { const v = e.target.value; const p0 = uretimPartileri.find(x => String(x.id) === v); setForm(p => { const { partiId: _e, ...k } = p; return p0 ? { ...k, partiId: p0.id } : k; }); }}>
              <option value="">Partisiz</option>
              {uretimPartileri.map(x => <option key={x.id} value={String(x.id)}>{partiSecenekAdi(x)}</option>)}
              {form.partiId != null && !uretimPartileri.some(x => String(x.id) === String(form.partiId)) && <option value={String(form.partiId)}>Silinmiş parti</option>}
            </Select>
          </Field>
          <div style={{ alignSelf: "center" }}><Ipucu>{`Stoktan makina seçilmeden yapılan satış partiye buradan bağlanır. Kaydedilmiş bir satışın partisi de buradan düzeltilir; seçilmezse satış partisiz kalır ve ${PANO_SEKME_ADI}'nun satılan adedinde görünmez.`}</Ipucu></div>
        </div>
      )}

      <BolumBasligi ust={28}>Satış / Finans</BolumBasligi>

      <Field label="Satış Yapan">
        <div style={{ maxWidth: "50%" }}>
        {modal === "add" ? (
          <Select value={form.satisYapan || factory?.name || "Altuntaş Makina"} onChange={e => setForm(p => ({ ...p, satisYapan: e.target.value }))}>
            <option value={factory?.name || "Altuntaş Makina"}>{factory?.name || "Altuntaş Makina"} (Fabrika)</option>
            {(dealers || []).filter(d => d.bayiMi !== false).map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
          </Select>
        ) : (
          <PickOrType
            value={form.satisYapan}
            onChange={v => setForm(p => ({ ...p, satisYapan: v }))}
            placeholder="Satıcı adı (müşteri, bayi, fabrika...)"
            options={[
              { value: factory?.name || "Altuntaş Makina", label: `${factory?.name || "Altuntaş Makina"} (Fabrika)` },
              ...(dealers || []).filter(d => d.bayiMi !== false).map(d => ({ value: d.name, label: d.name })),
              ...(form.prevOwners?.length > 0
                ? [{ value: form.prevOwners[form.prevOwners.length - 1].name, label: `${form.prevOwners[form.prevOwners.length - 1].name} (Önceki Sahip)` }]
                : []),
            ]}
          />
        )}
        </div>
      </Field>

      {/* Spec 0184 R21 (Takım Yöneticisi 2026-12-12): fatura tarihi para birimi satırında, satış tipinin yanında; kapı kapalıyken iki sütun. */}
      <div style={{ display: "grid", gridTemplateColumns: faturaTarihiAcikMi(form) ? "1fr 1fr 1fr" : "1fr 1fr", gap: 12, alignItems: "start" }}>
        <Field label="Para Birimi">
          <Select value={form.currency || "TRY"} onChange={e => setForm(p => ({ ...p, currency: e.target.value }))}>
            <option value="TRY">₺ Türk Lirası</option>
            <option value="USD">$ Dolar (USD)</option>
            <option value="EUR">€ Euro (EUR)</option>
          </Select>
          {/* Spec 0169 R17, AC-31: tahsilatı olan makinanın para birimi değişebilir; engellemeyen uyarı. */}
          {modal !== "add" && modal?.edit && (modal.edit.currency || "TRY") !== (form.currency || "TRY") && (payments || []).some(p => p.customerId === form.id) && (
            <div role="status" data-testid="para-birimi-uyarisi" style={{ fontSize: 11.5, color: "var(--amb800, #92400e)", marginTop: 4 }}>{PARA_BIRIMI_UYARISI}</div>
          )}
        </Field>
        {giderYetki && (form.currency || "TRY") !== "TRY" && (
          <div data-testid="satis-kuru" style={{ gridColumn: "1 / -1", order: 3, fontSize: 12, color: "var(--n600, #475569)", background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, padding: "7px 10px" }}>
            {modal !== "add" && modal?.edit?.currency === form.currency && Number(form.satisKuru) > 0
              ? <>Satış kuru: <b>1 {form.currency} = {Number(form.satisKuru).toLocaleString("tr-TR", { maximumFractionDigits: 4 })} TL</b> (satış anında kaydedildi, değişmez)</>
              : modal === "add" || modal?.edit?.currency !== form.currency
                ? <>Kaydedilince o günün {form.currency} kuru satış kaydına yazılır. Kur alınamazsa kâr güncel kurla yaklaşık hesaplanır.</>
                : <>Bu satışın kuru kayıtlı değil; kâr güncel kurla yaklaşık hesaplanır.</>}
          </div>
        )}
        <Field label="Satış Tipi">
          {/* Spec 0114 R3, R5, R22/2: beş seçenek ortak seçiciden; faturaBedeli temizliği formun kendi yan etkisi olarak burada. */}
          <SatisTipiSecici kayit={form} alan="faturali" istisnaDahil onSec={a => setForm(p => ({ ...p, ...a, ...(isFaturali(a.faturali) ? {} : { faturaBedeli: "" }) }))} />
          {/* Spec 0164 R4, R5: dayanak ibaresi ve teşvik belgesi numarası yalnız "KDV İstisnalı" seçiliyken. */}
          <KdvIstisnasiAlani form={form} setForm={setForm} saleType={form.faturali} />
        </Field>
        <FaturaTarihiAlani form={form} setForm={setForm} olayTarihi={form.installDate} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: isFaturali(form.faturali) ? "1fr 1fr 1fr" : "1fr 1fr", gap: 12 }}>
        <Field label="Fabrika Satış Bedeli">
          <div style={{ maxWidth: 220 }}><MoneyInput value={form.fabrikaSatisBedeli} sym={CUR_SYM[form.currency || "TRY"]} onChange={v => setForm(p => ({ ...p, fabrikaSatisBedeli: v }))} /></div>
          <Ipucu>Makinenin fabrikadan satıldığı tutar (Ciro ve Kalan Borç hesaplamasının temelini oluşturur).</Ipucu>
        </Field>

        {isFaturali(form.faturali) && (
          <Field label="Fatura Bedeli (resmi faturada yazan)">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ maxWidth: 220 }}><MoneyInput value={form.faturaBedeli} sym={CUR_SYM[form.currency || "TRY"]} onChange={v => setForm(p => ({ ...p, faturaBedeli: v }))} /></div>
              {normalizeSaleType(form.faturali) === "Faturalı Yurtdışı" && (
                <span style={{ fontSize: 11, fontWeight: 800, color: "var(--blu700, #1d4ed8)", background: "var(--bluBg2, #dbeafe)", padding: "5px 10px", borderRadius: 8, whiteSpace: "nowrap" }}>YURTDIŞI, KDV YOK</span>
              )}
            </div>
            {isYurtIci(form.faturali) && (
              <div style={{ fontSize: 12, color: "var(--grn800, #065f46)", background: "var(--grnBg3, #d1fae5)", padding: "7px 12px", borderRadius: 8, marginTop: 8, fontWeight: 600 }}>
                {!tevOzet.tevkifatli && !tevOzet.ihracKayitli && !tevOzet.kdvIstisnali && <>
                KDV (%{getKdvRateForDate(form.installDate, kdvRates)}): <b>{fmtCur(faturaKdvEfektif, form.currency)}</b>
                {"  ·  "}KDV dahil toplam: <b>{fmtCur(parseMoney(form.faturaBedeli) + faturaKdvEfektif, form.currency)}</b>
                </>}
                {(ilkKom + mevcutKom) > 0 && <span style={{ fontWeight: 400, color: "var(--grn700, #15803d)" }}> · komisyon dahil matrah</span>}
                <SatisTevkifatOzetSatirlari ozet={tevOzet} currency={form.currency || "TRY"} />
                <IhracKayitliOzetSatirlari ozet={tevOzet} currency={form.currency || "TRY"} />
                <KdvIstisnasiOzetSatirlari ozet={tevOzet} currency={form.currency || "TRY"} />
              </div>
            )}
            <Ipucu>
              Gerçek bedelden farklı olabilir (düşük fatura). KDV bu tutar üzerinden hesaplanır.
            </Ipucu>
          </Field>
        )}

        <Field label="Komisyon">
          <div style={{ maxWidth: 220 }}><MoneyInput value={form.komisyon} sym={CUR_SYM[form.currency || "TRY"]} onChange={v => setForm(p => ({ ...p, komisyon: v }))} /></div>
        </Field>
      </div>
      {/* Spec 0079 R1, R2: tevkifat kutusu (yalnız faturalı yurtiçi); R13/2: eski tabanlı kartlı tahsilat varsa uyarı. */}
      <SatisTevkifatAlani form={form} setForm={setForm} saleType={form.faturali} kartUyarisi={!!form.id && makinaKartTabaniEskiMi(form, payments)} />

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
      {modal === "add" ? (
        <Field label="İlk Ödeme (Kapora/Ödeme)">
          <PaymentRowsEditor cekler={cekler} rows={form._ilkOdemeSatirlari} onChange={rows => setForm(p => ({ ...p, _ilkOdemeSatirlari: rows }))} sym={CUR_SYM[form.currency || "TRY"]}
            krediKartiKomisyonlari={krediKartiKomisyonlari} currency={form.currency || "TRY"} kdvOrani={calcKDV(form.faturali, 100, form.installDate, kdvRates)} tahsilKdvOrani={kkOran} tarih={form.installDate}
            satirEki={(r, i) => <>
              {kasaHesaplari && <OdemeSatiriHesap satir={r} i={i} currency={form.currency || "TRY"} hesaplar={kasaHesaplari} varsayilan={tahsilatHesapVarsayilan}
                onChange={(idx, v) => setForm(p => ({ ...p, _ilkOdemeSatirlari: (p._ilkOdemeSatirlari || []).map((x, j) => j === idx ? { ...x, hesapId: v } : x) }))} />}
              {/* Spec 0169 Karar 36: öneri satış kurunun salt okunur önizlemesi (satisKuruUygula değişmez, C6); kayıtta dokunulmamış
                  satıra kaydın satış kuru yazılır, aynı gün fark sıfır (AC-36). */}
              <OdemeSatiriKur satir={r} i={i} currency={form.currency || "TRY"} gununKurlari={gununKurlari} kurAlinamadi={kurAlinamadi} tarih={form.installDate}
                oneriKur={satisKuruUygula(null, form, gununKurlari, form.installDate || "").satisKuru ?? null}
                onChange={(idx, yama) => setForm(p => ({ ...p, _ilkOdemeSatirlari: (p._ilkOdemeSatirlari || []).map((x, j) => j === idx ? { ...x, ...yama } : x) }))} />
            </>} />
          <Ipucu>Satış anında alınan kapora varsa girin. Sonraki ödemeler detay görünümünden ("Ödeme Ekle") eklenir.</Ipucu>
        </Field>
      ) : (
        <Field label="Kapora/Ödeme">
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--n900, #0f172a)", padding: "9px 0" }}>{fmtCur(sumPayments(form.id, payments), form.currency)}</div>
          <Ipucu>Ödemeler detay görünümünden ("Ödeme Ekle") yönetilir.</Ipucu>
        </Field>
      )}

      <Field label="Kalan Borç">
        <div style={{ fontSize: 16, fontWeight: 800, color: "var(--red600, #dc2626)", padding: "9px 0" }}>
          {fmtCur(kalanBorcGoster, form.currency)}
        </div>
        <Ipucu>Otomatik hesaplanır, elle değiştirilemez. (Çek satırları tahsil edilene kadar düşülmez.)</Ipucu>
      </Field>
      </div>

      {/* Ödeme planı: taksit vadeleri. Muhasebeye dokunmaz (kalan borç ödemelerden hesaplanır),
          sadece zamanlama katmanıdır — vadesi geçen açık taksit rozet ve Dashboard uyarısı üretir */}
      <Field label="Ödeme Planı (isteğe bağlı taksit vadeleri)">
        {(form.odemePlani || []).map((r, i) => (
          <div key={r.id ?? i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
            {/* Spec 0173 R1/2, R5 (Karar 35): genişlik saran kaptan; devre dışı görünüm paylaşılan `.input:disabled` kuralından. */}
            <div style={{ width: 139 }}><DateInput aria-label={`${i + 1}. taksit vade tarihi`} value={r.vadeTarihi || ""} disabled={!!r.odemeId}
              onChange={e => setForm(p => ({ ...p, odemePlani: p.odemePlani.map((x, xi) => xi === i ? { ...x, vadeTarihi: e.target.value } : x) }))} /></div>
            <div style={{ width: 160 }}>
              {r.odemeId
                ? <div style={{ padding: "8px 10px", fontSize: 13, fontWeight: 600, color: "var(--n500, #64748b)" }}>{fmtCur(r.tutar, form.currency)}</div>
                : <MoneyInput value={r.tutar} sym={CUR_SYM[form.currency || "TRY"]} onChange={v => setForm(p => ({ ...p, odemePlani: p.odemePlani.map((x, xi) => xi === i ? { ...x, tutar: v } : x) }))} />}
            </div>
            {r.odemeId
              ? <span style={{ fontSize: 11, fontWeight: 700, color: "var(--grn800, #065f46)", background: "var(--grnBg3, #d1fae5)", padding: "3px 8px", borderRadius: 6 }}>✓ Ödendi</span>
              : <button type="button" onClick={() => setForm(p => ({ ...p, odemePlani: p.odemePlani.filter((_, xi) => xi !== i) }))}
                  style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid var(--redBr, #fecaca)", background: "var(--redBg, #fef2f2)", color: "var(--red600, #dc2626)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }} title="Taksiti sil"><Icon name="trash" size={15} /></button>}
          </div>
        ))}
        <Btn small variant="ghost" onClick={() => setForm(p => ({ ...p, odemePlani: [...(p.odemePlani || []), { id: Date.now() + Math.random(), vadeTarihi: "", tutar: "", odemeId: null }] }))}>
          <Icon name="plus" size={12} /> Taksit Ekle
        </Btn>
        {(form.odemePlani || []).length > 0 && (
          <div style={{ fontSize: 11, color: "var(--n500, #64748b)", marginTop: 6 }}>
            Plan toplamı: <b>{fmtCur((form.odemePlani || []).reduce((s, r) => s + parseMoney(r.tutar), 0), form.currency)}</b>.
            Taksitler kalan borcu değiştirmez; tahsilat, detay görünümündeki "Tahsil Et" ile ödeme kaydına dönüşür.
          </div>
        )}
      </Field>

      <Field label="Açıklama">
        <textarea value={form.aciklama || ""} onChange={e => setForm(p => ({ ...p, aciklama: e.target.value }))}
          placeholder="Bu satış / makina ile ilgili açıklama, notlar..."
          className="input" style={{ resize: "vertical", minHeight: 60 }} />
      </Field>

    </Modal>
  );
};

// Spec 0104 triyaj (bulgu 1): seri bekleyen düzenlemenin stok seçicisinin üstündeki uyarı.
export const SERI_BEKLEYEN_CIFT_DUSUM_IPUCU = "Bu kayıt stoktan seri no'suz satıldıysa stok zaten düşülmüştür; numarayı 'Manuel gir' ile yazın, stoktan yeniden düşmeyin.";
// Spec 0105 R8/2, Karar 37: model ızgarasının iki boş durumu (katalog boş; katalog dolu, hepsi üretimde değil).
export const MODEL_BOS_KATALOG = { baslik: "Tanımlı makina modeli yok", metin: "Modeller Ayarlar › Katalog › Makina Modelleri'nde tanımlanır." };
export const MODEL_BOS_URETIMDE = { baslik: "Üretimde işaretli model yok", metin: "Bütün modeller üretimde değil olarak işaretli. İşaret Ayarlar › Katalog › Makina Modelleri'ndeki \"Üretimde\" kutusundan değiştirilir." };
