// Spec 0178 R1–R5, R9–R11, R3/2, R3/3 (Karar 38, 41): vergi taksidinin ödeme girişi. Pencere hesap yapmaz: tür listesi, öneri,
// uyarılar ve doğrulama `vergiOdemesi.js`'ten; kayıt çağıranın `onKaydet(form)` işleyicisinde (iki geçişli yazım, R7/2).
import { useState } from "react";
import { Btn, Icon, Field, Modal, Select, DateInput, TutarInput, Input } from "../ui";
import { HataMetni, Ipucu, UyariSeridi } from "../tasarim";
import { trKurus } from "../../lib/karVergi";
import { sonKullanilanHesap, sonKullanilanYontem } from "../../lib/kasa";
import { vergiOdemeTurleri, onerilenTur, vergiOdemePlani, vergiKalemAciklamasi, ODEME_YONTEMLERI_VERGI, VERGI_METIN } from "../../lib/vergiOdemesi";

export const VergiOdemePenceresi = ({ donem, taksit, adet, kalanK, turler = [], hesaplar = [], hareketler = [], giderler = [], turMap, sonTurId = null, bugun, yururlukAy = null, onKaydet, onClose }) => {
  const tlHesaplar = (hesaplar || []).filter(h => !h.deletedAt && !h.kapali && (h.paraBirimi || "TRY") === "TRY");
  const sonYontem = sonKullanilanYontem(hareketler);
  const [form, setForm] = useState(() => ({
    tarih: bugun, tutar: String(kalanK / 100).replace(".", ","), hesapId: sonKullanilanHesap(hareketler, tlHesaplar) ?? "",
    yontem: ODEME_YONTEMLERI_VERGI.includes(sonYontem) ? sonYontem : "", turId: onerilenTur(turler, sonTurId), aciklama: "",
  }));
  const [hatalar, setHatalar] = useState({});
  const yaz = (a, v) => setForm(p => ({ ...p, [a]: v }));
  const plan = vergiOdemePlani(form, { donem, taksitId: taksit.id, turler, turMap, hesaplar, giderler, hareketler, yururlukAy });
  const kaydet = () => {
    const h = onKaydet(form);
    if (h) setHatalar(h);
  };
  return (
    <Modal title={`Vergi Taksidi Öde · ${taksit.sira}/${adet}`} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Vazgeç</Btn><Btn onClick={kaydet} testId="vergi-odeme-kaydet"><Icon name="check" size={14} /> Ödemeyi Kaydet</Btn></>}>
      <div data-testid="vergi-odeme-penceresi">
        <Ipucu>Kalan: {trKurus(kalanK)}. {VERGI_METIN.oneri}</Ipucu>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 8 }}>
          <Field label="Ödeme tarihi"><DateInput aria-label="Ödeme tarihi" value={form.tarih} onChange={e => yaz("tarih", e.target.value)} /><HataMetni>{hatalar.tarih}</HataMetni></Field>
          <Field label="Tutar"><TutarInput ariaLabel="Ödeme tutarı" value={form.tutar} onChange={v => yaz("tutar", v)} /><HataMetni>{hatalar.tutar}</HataMetni></Field>
          <Field label="Kasa hesabı">
            <Select aria-label="Kasa hesabı" value={form.hesapId ?? ""} onChange={e => yaz("hesapId", e.target.value)}>
              <option value="">Seçin…</option>
              {tlHesaplar.map(h => <option key={h.id} value={h.id}>{h.ad}</option>)}
            </Select>
            <HataMetni>{hatalar.hesapId}</HataMetni>
          </Field>
          <Field label="Ödeme yöntemi">
            <Select aria-label="Ödeme yöntemi" value={form.yontem} onChange={e => yaz("yontem", e.target.value)}>
              {ODEME_YONTEMLERI_VERGI.map(y => <option key={y} value={y}>{y || "Belirtilmemiş"}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Gider türü">
          <Select aria-label="Gider türü" value={form.turId ?? ""} onChange={e => yaz("turId", e.target.value)}>
            <option value="">Seçin…</option>
            {vergiOdemeTurleri(turler).map(t => <option key={t.id} value={t.id}>{t.ad}</option>)}
          </Select>
          <Ipucu>{VERGI_METIN.turListeIbaresi}</Ipucu>
          <HataMetni>{hatalar.turId}</HataMetni>
        </Field>
        <Field label="Açıklama"><Input aria-label="Açıklama" value={form.aciklama} placeholder={vergiKalemAciklamasi(donem, taksit, adet)} onChange={e => yaz("aciklama", e.target.value)} /></Field>
        {plan.uyarilar.map(u => <UyariSeridi key={u} aile="uyari" testId="vergi-odeme-uyarisi">{u}</UyariSeridi>)}
        {hatalar.genel && <HataMetni>{hatalar.genel}</HataMetni>}
      </div>
    </Modal>
  );
};
