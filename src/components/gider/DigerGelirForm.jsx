import { useState } from "react";
import { Field, Input, Select, Btn, Modal, Icon, DateInput, TutarInput } from "../ui";
import { HataMetni, Ipucu } from "../tasarim";
import { gelirDogrula, GELIR_METIN, GELIR_ACIKLAMA_MAX } from "../../lib/digerGelir";
import { tutarMetni } from "../../lib/tutarGirdisi";

// Spec 0170 R1, R1/2, R1/3, R5 (AC-1, AC-4, AC-28, AC-32, AC-35–AC-37): gelir kaydı formu. Yalnız tarih, tür, tutar ve açıklama;
// para birimi ve KDV alanı çizilmez (kayıt yalnız TL, KDV'siz). Doğrulama ve kaydın kurulması motorda (`gelirDogrula`).
export const DigerGelirForm = ({ kayit = null, turler = [], bugun = "", onKaydet, onClose }) => {
  const [form, setForm] = useState(() => (kayit
    ? { id: kayit.id, tarih: kayit.tarih || "", turId: kayit.turId != null && turler.some(t => String(t.id) === String(kayit.turId)) ? String(kayit.turId) : "", tutar: tutarMetni(kayit.tutar), aciklama: kayit.aciklama || "" }
    : { tarih: bugun, turId: turler.length === 1 ? String(turler[0].id) : "", tutar: "", aciklama: "" }));
  const [hata, setHata] = useState({});
  const yaz = (alan) => (v) => { setForm(f => ({ ...f, [alan]: v })); setHata(h => ({ ...h, [alan]: undefined })); };
  const kaydet = () => {
    const v = gelirDogrula(form, { turler });
    if (v.hata) { setHata(v.hata); return; }
    onKaydet(v.kayit);
  };
  const turuSilinmis = kayit && kayit.turId != null && !turler.some(t => String(t.id) === String(kayit.turId));
  return (
    <Modal title={kayit ? "Geliri Düzenle" : "Yeni Gelir"} onClose={onClose} wide
      footer={<><Btn variant="ghost" onClick={onClose}>İptal</Btn><Btn onClick={kaydet} testId="gelir-kaydet"><Icon name="check" size={14} /> Kaydet</Btn></>}>
      <div data-testid="gelir-formu">
        <Ipucu>{GELIR_METIN.kdvKurali}</Ipucu>
        <Ipucu>{GELIR_METIN.kasaIbaresi}</Ipucu>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 10 }}>
          <Field label="Tarih *"><DateInput aria-label="Gelir tarihi" value={form.tarih} onChange={e => yaz("tarih")(e.target.value)} /><HataMetni>{hata.tarih}</HataMetni></Field>
          <Field label="Gelir türü *">
            <Select aria-label="Gelir türü" value={form.turId} onChange={e => yaz("turId")(e.target.value)}>
              <option value="">Seçin...</option>
              {turler.map(t => <option key={t.id} value={String(t.id)}>{t.ad}</option>)}
            </Select>
            {turuSilinmis && !form.turId && <Ipucu>Kaydın türü silinmiş; bir tür seçin.</Ipucu>}
            <HataMetni>{hata.turId}</HataMetni>
          </Field>
          <Field label="Tutar (TL) *"><TutarInput ariaLabel="Gelir tutarı" value={form.tutar} onChange={yaz("tutar")} invalid={!!hata.tutar} /><HataMetni>{hata.tutar}</HataMetni></Field>
          <Field label="Açıklama"><Input aria-label="Gelir açıklaması" maxLength={GELIR_ACIKLAMA_MAX + 50} value={form.aciklama} onChange={e => yaz("aciklama")(e.target.value)} placeholder="Ör. Ağustos 2026 teşviki" /><HataMetni>{hata.aciklama}</HataMetni></Field>
        </div>
      </div>
    </Modal>
  );
};
