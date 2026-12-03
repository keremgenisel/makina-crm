import { useState } from "react";
import { Btn, Field, Input, Icon, ConfirmDialog } from "../ui";
import { KartBolum, HataMetni, Ipucu, BosDurum, UyariSeridi } from "../tasarim";
import { uid } from "../../lib/utils";
import { logAction } from "../../lib/audit";
import { ortakDogrula, payOraniUyarisi, ortakSilinebilirMi, ORTAK_HAREKETLI_SILINMEZ } from "../../lib/ortakCari";

// Spec 0168 R1–R5, R3 (AC-1–AC-5, AC-39, AC-46, AC-50): Ayarlar › Firma › Ortaklar. Küçük tanım listesi (ad, pay oranı);
// çalışan listesinden bağımsız. Çöp kutusuna girmez, kalıcı silinir; hareketi olan (çöpteki dahil) ortak silinemez.
// Kilit `ayar:ortaklar` (Settings). Eylem izni yok: Ayarlar sekmesi (Karar 40).
export const ORTAK_IPUCU = "Ortaklar Kasa › Ortak carileri'nde ve temettü dağıtımında kullanılır. Pay oranı temettü önerisinin tabanıdır; boş bırakılabilir.";
export const OrtakManager = ({ ortaklar = [], setOrtaklar, hesapHareketleri = [], serverPermissions = null, showToast = () => {} }) => {
  const [form, setForm] = useState(null); // { id?, ad, payOrani }
  const [hata, setHata] = useState(null);
  const [silinecek, setSilinecek] = useState(null);
  const payUyarisi = payOraniUyarisi(ortaklar);
  const kaydet = () => {
    const v = ortakDogrula(form, ortaklar, form.id ?? null);
    if (v.hata) { setHata(v.hata); return; }
    if (form.id == null) {
      const id = uid();
      setOrtaklar(p => [...(p || []), { id, ...v.kayit }]);
      logAction({ serverPermissions, action: "olusturuldu", entity: "ortak", entityId: id, entityName: v.kayit.ad });
    } else {
      setOrtaklar(p => (p || []).map(o => (String(o.id) === String(form.id) ? { id: o.id, ...v.kayit } : o)));
      logAction({ serverPermissions, action: "duzenlendi", entity: "ortak", entityId: form.id, entityName: v.kayit.ad });
    }
    setForm(null); setHata(null);
    showToast("Ortak kaydedildi.");
  };
  const silAc = (o) => {
    if (!ortakSilinebilirMi(o.id, hesapHareketleri)) { showToast(ORTAK_HAREKETLI_SILINMEZ, "err"); return; }
    setSilinecek(o);
  };
  const sil = () => {
    setOrtaklar(p => (p || []).filter(o => String(o.id) !== String(silinecek.id)));
    logAction({ serverPermissions, action: "silindi", entity: "ortak", entityId: silinecek.id, entityName: silinecek.ad });
    setSilinecek(null);
    showToast("Ortak silindi.");
  };
  return (
    <KartBolum title="Ortaklar" icon="customers" testId="ortaklar-paneli">
      <Ipucu>{ORTAK_IPUCU}</Ipucu>
      {payUyarisi && <UyariSeridi aile="uyari" testId="pay-orani-uyarisi">{payUyarisi}</UyariSeridi>}
      {ortaklar.length === 0 && !form && <BosDurum testId="bos-ortaklar" baslik="Ortak tanımlanmamış." metin="Ortak cari hareketi ve temettü için önce ortakları ekleyin." />}
      {ortaklar.map(o => (
        <div key={o.id} data-testid="ortak-satiri" style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
          <b style={{ flex: 1 }}>{o.ad}</b>
          <span style={{ width: 110, color: "var(--n600, #475569)" }}>{o.payOrani == null ? "Pay oranı yok" : `%${String(o.payOrani).replace(".", ",")}`}</span>
          <Btn small variant="ghost" aria-label={`${o.ad} düzenle`} onClick={() => { setForm({ id: o.id, ad: o.ad, payOrani: o.payOrani == null ? "" : String(o.payOrani).replace(".", ",") }); setHata(null); }}><Icon name="edit" size={12} /></Btn>
          <Btn small variant="danger" aria-label={`${o.ad} sil`} onClick={() => silAc(o)}><Icon name="trash" size={12} /></Btn>
        </div>
      ))}
      {form ? (
        <div data-testid="ortak-formu" style={{ display: "grid", gridTemplateColumns: "1fr 140px auto", gap: 10, alignItems: "end", marginTop: 12 }}>
          <Field label="Ortak adı"><Input value={form.ad} onChange={e => setForm(p => ({ ...p, ad: e.target.value }))} /><HataMetni>{hata?.ad}</HataMetni></Field>
          <Field label="Pay oranı (%)"><Input value={form.payOrani} onChange={e => setForm(p => ({ ...p, payOrani: e.target.value }))} placeholder="Boş bırakılabilir" /><HataMetni>{hata?.payOrani}</HataMetni></Field>
          <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
            <Btn variant="ghost" onClick={() => { setForm(null); setHata(null); }}>Vazgeç</Btn>
            <Btn onClick={kaydet} testId="ortak-kaydet"><Icon name="check" size={14} /> Kaydet</Btn>
          </div>
        </div>
      ) : <div style={{ marginTop: 12 }}><Btn variant="ghost" onClick={() => { setForm({ ad: "", payOrani: "" }); setHata(null); }}><Icon name="plus" size={14} /> Ortak Ekle</Btn></div>}
      {silinecek && <ConfirmDialog title="Ortak silinsin mi?" message={`"${silinecek.ad}" kalıcı olarak silinecek (çöp kutusuna gitmez).`} confirmLabel="Sil" onConfirm={sil} onCancel={() => setSilinecek(null)} />}
    </KartBolum>
  );
};
