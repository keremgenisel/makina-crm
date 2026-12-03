import { useState } from "react";
import { tl } from "../../lib/gider";
import { uid } from "../../lib/utils";
import { temettuOnerisi, temettuPlani, temettuSatirOnizleme, TEMETTU_ORAN_YOK } from "../../lib/ortakCari";
import { temettuStopajOrani } from "../../lib/karVergi";
import { paraMetni } from "../../lib/doviz";
import { Icon, Btn, Modal, Field, Input, Select } from "../ui";
import { HataMetni, Ipucu } from "../tasarim";

// Spec 0168 R13–R17 (AC-19, AC-21, AC-23, AC-36): temettü dağıtımı. Pencere öneriyi hesaplar (pay oranına göre), kullanıcı ortak
// başına brütü düzeltir; kayıt ortak başına iki hareket (net ortak cariye çıkan, stopaj vergi dairesine) ve tek işlemde. Oran
// temettü tarihindeki vergi ayarından (Karar 34); temettü yalnız TL (Karar 35). Hesap ve çarpım motorda (ortakCari.js).
export const TemettuPenceresi = ({ ortaklar = [], hesaplar = [], vergiAyarlari, bugun, onKaydet, onClose }) => {
  const [form, setForm] = useState({ yil: String(Number(String(bugun).slice(0, 4)) - 1), tarih: bugun, vade: "", hesapId: "", toplam: "", brutler: {} });
  const [hata, setHata] = useState(null);
  const oran = temettuStopajOrani(vergiAyarlari, form.tarih);
  const [oransiz, setOransiz] = useState([]);
  const oner = () => {
    const o = temettuOnerisi(form.toplam, ortaklar);
    setForm(p => ({ ...p, brutler: Object.fromEntries([...o.paylar].map(([id, k]) => [id, tl(k).toLocaleString("tr-TR", { minimumFractionDigits: 2 })])) }));
    setOransiz(o.oransiz);
  };
  const kaydet = () => {
    const p = temettuPlani(form, { ortaklar, hesaplar, oran, bugun, islemId: uid() });
    if (p.hata) { setHata(p.hata); return; }
    onKaydet(p.hareketler);
  };
  return (
    <Modal wide title="Temettü Dağıt" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Vazgeç</Btn><Btn onClick={kaydet} testId="temettu-kaydet"><Icon name="check" size={14} /> Kaydet</Btn></>}>
      <div data-testid="temettu-penceresi">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          <Field label="Dönem (yıl)"><Input aria-label="Dönem (yıl)" value={form.yil} onChange={e => setForm(p => ({ ...p, yil: e.target.value }))} /><HataMetni>{hata?.yil}</HataMetni></Field>
          <Field label="Dağıtım tarihi"><Input type="date" aria-label="Dağıtım tarihi" value={form.tarih} onChange={e => setForm(p => ({ ...p, tarih: e.target.value }))} /><HataMetni>{hata?.tarih}</HataMetni></Field>
          <Field label="Stopajın vadesi"><Input type="date" aria-label="Stopajın vadesi" value={form.vade} onChange={e => setForm(p => ({ ...p, vade: e.target.value }))} /><HataMetni>{hata?.vade}</HataMetni></Field>
          <Field label="Ödeme hesabı (TL)"><Select aria-label="Ödeme hesabı" value={form.hesapId} onChange={e => setForm(p => ({ ...p, hesapId: e.target.value }))}>
            <option value="">Hesapsız</option>{hesaplar.filter(h => !h.kapali && (h.paraBirimi || "TRY") === "TRY").map(h => <option key={h.id} value={h.id}>{h.ad}</option>)}
          </Select><HataMetni>{hata?.hesapId}</HataMetni></Field>
        </div>
        <div data-testid="temettu-oran" style={{ fontSize: 13, margin: "4px 0 10px" }}>{oran == null ? <HataMetni>{TEMETTU_ORAN_YOK}</HataMetni> : `Stopaj oranı: %${String(oran).replace(".", ",")} (vergi ayarlarından)`}</div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div style={{ width: 220 }}><Field label="Dağıtılacak toplam brüt"><Input aria-label="Dağıtılacak toplam brüt" value={form.toplam} onChange={e => setForm(p => ({ ...p, toplam: e.target.value }))} /></Field></div>
          <div style={{ marginBottom: 14 }}><Btn variant="ghost" onClick={oner} testId="temettu-oner">Pay oranına göre öner</Btn></div>
        </div>
        {oransiz.map(m => <div key={m} data-testid="temettu-oransiz"><Ipucu>{m}</Ipucu></div>)}
        {ortaklar.map(o => {
          const s = temettuSatirOnizleme(form.brutler[o.id], oran);
          return (
            <div key={o.id} data-testid="temettu-satiri" style={{ display: "grid", gridTemplateColumns: "1fr 180px 1.4fr", gap: 10, alignItems: "end" }}>
              <b style={{ paddingBottom: 14 }}>{o.ad}</b>
              <Field label="Brüt"><Input aria-label={`${o.ad} brüt`} value={form.brutler[o.id] ?? ""} onChange={e => setForm(p => ({ ...p, brutler: { ...p.brutler, [o.id]: e.target.value } }))} /><HataMetni>{hata?.[`brut.${o.id}`]}</HataMetni></Field>
              <span style={{ paddingBottom: 14, fontSize: 12.5, color: "var(--n600, #475569)" }}>{s ? `Stopaj ${paraMetni(tl(s.stopajK), "TRY")} · Net ${paraMetni(tl(s.netK), "TRY")}` : ""}</span>
            </div>
          );
        })}
        <HataMetni>{hata?.brut || hata?.oran}</HataMetni>
        <Ipucu>Temettü kârdan dağıtılır, gider değildir. Net tutar ortağın cari hesabına çıkan olarak, stopaj vergi dairesine ödenecek yükümlülük olarak yazılır.</Ipucu>
      </div>
    </Modal>
  );
};
