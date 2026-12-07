import { useState } from "react";
import { Field, Input, Select, Btn, Modal, Icon, DateInput, TutarInput } from "../../ui";
import { HataMetni, Ipucu, UyariSeridi } from "../../tasarim";
import { iadeDogrula, iadeGoruntusu, iadeTipUyarisi, iadeOdemeleri, iadeOdemeTutari, iadeOdemeSiniri, iadeTutarMetni, iadeOdemeDogrula, IADE_METIN, IADE_METIN_MAX } from "../../../lib/iade";
import { stoktaAyniMakinaVarMi } from "../../../lib/makinaDonusu";
import { kurOnerisi, KUR_KAYNAK, dovizMi, ONERI_BUGUN_IBARESI } from "../../../lib/doviz";
import { tutarMetni } from "../../../lib/tutarGirdisi";
import { fmtTR } from "../../../lib/utils";
import { iadeOdemeHesaplari } from "../../kasa/IadeOdemeFormu";

// Spec 0171 R1–R7, R16/3, R23, R30, C2, C14 (AC-1, AC-3, AC-5, AC-44, AC-45, AC-47, AC-50): makina iadesi formu. Adet alanı yok
// (makina tam iade edilir, R4); tutar girilmez, satıştan dondurulur (Karar 34) ve salt okunur gösterilir. Para birimi satıştan
// okunur; dövizde iade günü kuru istenir (günün kuruyla önerili, Karar 42). İsteğe bağlı geri ödeme bölümü yalnız Kasa yetkisi ve
// `iade_odemesi` ile çizilir (Karar 40). Doğrulama ve kayıt motorda (`iadeDogrula`, `iadeOdemeDogrula`).
export const IadeFormu = ({ musteri, iadeler = [], stock = [], kdvRates, payments = [], bugun = "", gununKurlari = null, kurAlinamadi = false,
  kasa = null, onKaydet, onClose }) => {
  const pb = musteri?.currency || "TRY";
  const doviz = dovizMi(pb);
  const oneri = doviz ? kurOnerisi(pb, gununKurlari, kurAlinamadi) : { deger: null, neden: null };
  const [form, setForm] = useState(() => ({ tarih: bugun, neden: "", aciklama: "", kur: oneri.deger ? String(oneri.deger).replace(".", ",") : "", _kurKaynak: oneri.deger ? KUR_KAYNAK.ONERI : KUR_KAYNAK.ELLE,
    geriOdeme: false, hesapId: "", tutar: "" }));
  const [hata, setHata] = useState({});
  const yaz = (alan) => (v) => { setForm(f => ({ ...f, [alan]: v, ...(alan === "kur" ? { _kurKaynak: KUR_KAYNAK.ELLE } : {}) })); setHata(h => ({ ...h, [alan]: undefined })); };
  const d = musteri ? iadeGoruntusu(musteri, { kdvRates, payments }) : null;
  const cakisma = musteri ? stoktaAyniMakinaVarMi(musteri, stock) : false;
  // Geri ödeme sınırı iade kaydı doğmadan da hesaplanır (satış ve tahsilatlar belli).
  const sinir = iadeOdemeSiniri({ satisId: musteri?.id, id: null }, { payments, hareketler: [] });
  const hesaplar = kasa ? iadeOdemeHesaplari(kasa.hesaplar, { paraBirimi: pb }) : [];
  const kaydet = () => {
    const v = iadeDogrula(form, { musteri, iadeler, bugun, kdvRates, payments });
    let odeme = null;
    if (!v.hata && kasa && form.geriOdeme) {
      const o = iadeOdemeDogrula({ tarih: form.tarih, hesapId: form.hesapId, tutar: form.tutar }, { iade: { ...v.kayit, id: "yeni" }, hesaplar: kasa.hesaplar, payments, hareketler: kasa.hareketler, bugun });
      if (o.hata) { setHata({ odemeHesap: o.hata.hesapId, odemeTutar: o.hata.tutar }); return; }
      odeme = o.hareket;
    }
    if (v.hata) { setHata(v.hata); return; }
    onKaydet(v.kayit, odeme);
  };
  return (
    <Modal title={IADE_METIN.baslik} onClose={onClose} wide
      footer={<><Btn variant="ghost" onClick={onClose}>İptal</Btn><Btn onClick={kaydet} testId="iade-kaydet"><Icon name="check" size={14} /> İadeyi Kaydet</Btn></>}>
      <div data-testid="iade-formu">
        <Ipucu>{IADE_METIN.ayrim}</Ipucu>
        <Ipucu>{IADE_METIN.tamIade}</Ipucu>
        {hata.satis && <HataMetni>{hata.satis}</HataMetni>}
        {cakisma && <UyariSeridi aile="uyari" testId="iade-stok-cakisma">{IADE_METIN.stokCakisma}</UyariSeridi>}
        {d && (
          <div data-testid="iade-tutarlari" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, margin: "10px 0", fontSize: 13 }}>
            <div>Satış: <b>{musteri.model}{musteri.serialNo ? ` · ${musteri.serialNo}` : ""}</b> · {fmtTR(musteri.installDate)}</div>
            <div>İade tutarı (KDV hariç): <b>{iadeTutarMetni(d.netTutar, pb)}</b></div>
            <div>İade KDV'si: <b>{iadeTutarMetni(d.bizKdv, pb)}</b>{d.tevkifat ? ` · alıcı payı ${iadeTutarMetni(d.tevkifat, pb)}` : ""}</div>
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 6 }}>
          <Field label="İade tarihi *"><DateInput aria-label="İade tarihi" value={form.tarih} onChange={e => yaz("tarih")(e.target.value)} /><HataMetni>{hata.tarih}</HataMetni></Field>
          <Field label="Para birimi"><Input aria-label="İade para birimi" value={pb} disabled readOnly /></Field>
          {doviz && (
            <Field label={`İade günü kuru (1 ${pb} = ? TL) *`}>
              <Input aria-label="İade kuru" value={form.kur} onChange={e => yaz("kur")(e.target.value)} />
              {oneri.neden ? <Ipucu>{oneri.neden}</Ipucu> : <Ipucu>{ONERI_BUGUN_IBARESI}</Ipucu>}
              <HataMetni>{hata.kur}</HataMetni>
            </Field>
          )}
          <Field label="İade nedeni"><Input aria-label="İade nedeni" maxLength={IADE_METIN_MAX + 50} value={form.neden} onChange={e => yaz("neden")(e.target.value)} /><HataMetni>{hata.neden}</HataMetni></Field>
          <Field label="Açıklama"><Input aria-label="İade açıklaması" maxLength={IADE_METIN_MAX + 50} value={form.aciklama} onChange={e => yaz("aciklama")(e.target.value)} /><HataMetni>{hata.aciklama}</HataMetni></Field>
        </div>
        {kasa && sinir.tahsil > 0 && (
          <div style={{ marginTop: 12 }} data-testid="iade-geri-odeme-bolumu">
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, fontWeight: 600 }}>
              <input type="checkbox" aria-label="Geri ödeme kaydet" checked={form.geriOdeme} onChange={e => setForm(f => ({ ...f, geriOdeme: e.target.checked, tutar: f.tutar || tutarMetni(sinir.kalan), hesapId: f.hesapId || (hesaplar.length === 1 ? String(hesaplar[0].id) : "") }))} />
              Tahsil edilen bedeli geri öde (kasadan çıkar)
            </label>
            <Ipucu>Tahsil edilen: {iadeTutarMetni(sinir.tahsil, pb)}. Geri ödeme girilmeden de iade geçerlidir (alacak mahsubu olabilir).</Ipucu>
            {form.geriOdeme && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 6 }}>
                <Field label="Hesap *">
                  <Select aria-label="Geri ödeme hesabı" value={form.hesapId} onChange={e => { setForm(f => ({ ...f, hesapId: e.target.value })); setHata(h => ({ ...h, odemeHesap: undefined })); }}>
                    <option value="">Seçin...</option>
                    {hesaplar.map(h => <option key={h.id} value={String(h.id)}>{h.ad}</option>)}
                  </Select>
                  <HataMetni>{hata.odemeHesap}</HataMetni>
                </Field>
                <Field label={`Tutar (${pb}) *`}><TutarInput ariaLabel="Geri ödeme tutarı" value={form.tutar} onChange={v => { setForm(f => ({ ...f, tutar: v })); setHata(h => ({ ...h, odemeTutar: undefined })); }} /><HataMetni>{hata.odemeTutar}</HataMetni></Field>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

// Zaman çizelgesindeki iade olayının içeriği (R6/2 uyarısı, R8/2, R23, AC-21, AC-38).
export const IadeOlayi = ({ iade, musteri, kdvRates, hesaplar = [], iadeHareketleri = [], canIade = false, kasaYetkisi = false,
  onSil, onGeriOdemeEkle, onGeriOdemeDuzenle, onGeriOdemeSil }) => {
  const d = iade.donmus || {}, pb = iade.paraBirimi || "TRY";
  const uyari = iadeTipUyarisi(iade, musteri, kdvRates);
  const odemeler = iadeOdemeleri(iadeHareketleri, iade.id);
  const hesapAdi = (id) => (hesaplar || []).find(h => String(h.id) === String(id))?.ad || "—";
  return (
    <div data-testid="iade-olayi" style={{ marginTop: 4, fontSize: 12, color: "var(--n600, #475569)" }}>
      <div data-testid="iade-ozeti">{iadeTutarMetni(d.netTutar, pb)} (KDV hariç) · KDV {iadeTutarMetni(d.bizKdv, pb)}{d.faturaTipi ? ` · ${d.faturaTipi}` : ""}{iade.kur ? ` · kur ${String(iade.kur).replace(".", ",")}` : ""}</div>
      {(iade.neden || iade.aciklama) && <div>{[iade.neden, iade.aciklama].filter(Boolean).join(" · ")}</div>}
      {uyari && <div data-testid="iade-tip-uyarisi" style={{ color: "var(--amb800, #92400e)" }}>{uyari}</div>}
      {odemeler.map(m => (
        <div key={m.id} data-testid="iade-geri-odeme" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 3 }}>
          <span>Geri ödeme · {fmtTR(m.tarih)} · {iadeTutarMetni(iadeOdemeTutari(m), pb)} · {hesapAdi(m.hesapId)}</span>
          {kasaYetkisi && <Btn small variant="ghost" aria-label={`Geri ödeme ${fmtTR(m.tarih)}: düzenle`} onClick={() => onGeriOdemeDuzenle?.(m)}><Icon name="edit" size={12} /></Btn>}
          {kasaYetkisi && <Btn small variant="ghost" aria-label={`Geri ödeme ${fmtTR(m.tarih)}: sil`} onClick={() => onGeriOdemeSil?.(m)}><Icon name="trash" size={12} /></Btn>}
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginTop: 5 }}>
        {kasaYetkisi && <Btn small variant="ghost" testId="iade-geri-odeme-ekle" onClick={onGeriOdemeEkle}>Geri ödeme ekle</Btn>}
        {canIade && <Btn small variant="ghost" testId="iade-sil" onClick={onSil}><Icon name="trash" size={12} /> İadeyi sil</Btn>}
      </div>
    </div>
  );
};
