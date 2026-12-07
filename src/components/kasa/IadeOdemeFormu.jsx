import { useState } from "react";
import { Field, Input, Select, Btn, Modal, Icon, DateInput, TutarInput } from "../ui";
import { HataMetni, Ipucu } from "../tasarim";
import { iadeOdemeDogrula, iadeOdemeSiniri, iadeOdemeTutari, iadeTutarMetni, IADE_METIN, IADE_METIN_MAX } from "../../lib/iade";
import { tutarMetni } from "../../lib/tutarGirdisi";

// Spec 0171 R23, R23/2, Karar 40 (AC-24): satıştan iadenin geri ödemesi. Hesap zorunlu ve iadenin para biriminde; tutar en çok
// tahsil edilen eksi öteki geri ödemeler. Ekleme müşteri detayındaki iadeden, düzenleme oradan ya da Kasa'dan (tek editör).
// Doğrulama ve hareketin kurulması motorda (`iadeOdemeDogrula`).
export const iadeOdemeHesaplari = (hesaplar = [], iade, mevcut = null) => (hesaplar || []).filter(h => h && !h.deletedAt
  && (h.paraBirimi || "TRY") === (iade?.paraBirimi || "TRY") && (!h.kapali || (mevcut && String(mevcut.hesapId) === String(h.id))));

export const IadeOdemeFormu = ({ iade, hareket = null, hesaplar = [], payments = [], hareketler = [], bugun = "", onKaydet, onClose }) => {
  const sinir = iadeOdemeSiniri(iade, { payments, hareketler, haricId: hareket?.id });
  const secenekler = iadeOdemeHesaplari(hesaplar, iade, hareket);
  const [form, setForm] = useState(() => (hareket
    ? { tarih: hareket.tarih || "", hesapId: hareket.hesapId != null ? String(hareket.hesapId) : "", tutar: tutarMetni(iadeOdemeTutari(hareket)), aciklama: hareket.aciklama || "" }
    : { tarih: bugun, hesapId: secenekler.length === 1 ? String(secenekler[0].id) : "", tutar: sinir.kalan > 0 ? tutarMetni(sinir.kalan) : "", aciklama: "" }));
  const [hata, setHata] = useState({});
  const yaz = (alan) => (v) => { setForm(f => ({ ...f, [alan]: v })); setHata(h => ({ ...h, [alan]: undefined })); };
  const kaydet = () => {
    const v = iadeOdemeDogrula(form, { iade, hesaplar, payments, hareketler, bugun, haricId: hareket?.id });
    if (v.hata) { setHata(v.hata); return; }
    onKaydet(hareket ? { ...hareket, ...v.hareket, ...(v.hareket.aciklama ? {} : { aciklama: undefined }) } : v.hareket);
  };
  const pb = iade?.paraBirimi || "TRY";
  return (
    <Modal title={hareket ? "Geri Ödemeyi Düzenle" : "Geri Ödeme"} onClose={onClose} wide
      footer={<><Btn variant="ghost" onClick={onClose}>İptal</Btn><Btn onClick={kaydet} testId="iade-odeme-kaydet"><Icon name="check" size={14} /> Kaydet</Btn></>}>
      <div data-testid="iade-odeme-formu">
        <Ipucu>Tahsil edilen: {iadeTutarMetni(sinir.tahsil, pb)} · geri ödenebilecek: {iadeTutarMetni(sinir.kalan, pb)}</Ipucu>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 10 }}>
          <Field label="Tarih *"><DateInput aria-label="Geri ödeme tarihi" value={form.tarih} onChange={e => yaz("tarih")(e.target.value)} /><HataMetni>{hata.tarih}</HataMetni></Field>
          <Field label="Hesap *">
            <Select aria-label="Geri ödeme hesabı" value={form.hesapId} onChange={e => yaz("hesapId")(e.target.value)}>
              <option value="">Seçin...</option>
              {secenekler.map(h => <option key={h.id} value={String(h.id)}>{h.ad}</option>)}
            </Select>
            {!secenekler.length && <Ipucu>{pb} para biriminde açık hesap yok.</Ipucu>}
            <HataMetni>{hata.hesapId}</HataMetni>
          </Field>
          <Field label={`Tutar (${pb}) *`}><TutarInput ariaLabel="Geri ödeme tutarı" value={form.tutar} onChange={yaz("tutar")} invalid={!!hata.tutar} /><HataMetni>{hata.tutar}</HataMetni></Field>
          <Field label="Açıklama"><Input aria-label="Geri ödeme açıklaması" maxLength={IADE_METIN_MAX + 50} value={form.aciklama} onChange={e => yaz("aciklama")(e.target.value)} /><HataMetni>{hata.aciklama}</HataMetni></Field>
        </div>
        {sinir.tahsil <= 0 && <HataMetni>{IADE_METIN.odemeTahsilatYok}</HataMetni>}
      </div>
    </Modal>
  );
};
