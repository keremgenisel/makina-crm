import { useState } from "react";
import { uid } from "../../lib/utils";
import { logAction } from "../../lib/audit";
import { GELIR_ESLEMELERI, GELIR_ESLEME_ADLARI, GELIR_METIN, gelirTurDogrula, gelirTurKullanimi, gelirTurSilinebilirMi, gelirEslemesiOf } from "../../lib/digerGelir";
import { Field, Input, Select, Btn, ConfirmDialog, Icon } from "../ui";
import { HataMetni, Ipucu, BosDurum } from "../tasarim";

// Spec 0170 R2, R2/2, R2/3, R2/4, R3 (Karar 40): gelir türleri Ayarlar › Giderler grubunda, gider türlerinin kardeşi. Tür listesi
// meta JSON'dur ve kalıcı silinir; kullanımdaki tür (çöpteki kayıt dahil) silinmez. Türün ikinci alanı kâr zarar satırı eşlemesidir
// (boş = Diğer gelirler). Yazma izni `gider_tanim` (C7).
const secenekler = [{ value: "", label: GELIR_METIN.eslemesizSecenek }, ...GELIR_ESLEMELERI.map(e => ({ value: e, label: GELIR_ESLEME_ADLARI[e] }))];
const eslemeAdi = (t) => (gelirEslemesiOf(t) ? GELIR_ESLEME_ADLARI[gelirEslemesiOf(t)] : GELIR_METIN.eslemesizSecenek);

// Spec 0172 R6, R7 (Karar 39): satır içi düğme çiftleri arasında 6 px, sarmalayıcının gap değeriyle (iki kipte).
const ISLEM_DUGMELERI = { display: "inline-flex", gap: 6 };
export const GelirTurManager = ({ gelirTurleri = [], setGelirTurleri, digerGelirler = [], canDo = () => true, serverPermissions = null, showToast = () => {} }) => {
  const yonetebilir = canDo("gider_tanim") && !!setGelirTurleri;
  const [yeni, setYeni] = useState({ ad: "", karZararSatiri: "" });
  const [hata, setHata] = useState("");
  const [duzenle, setDuzenle] = useState(null); // { id, ad, karZararSatiri, hata }
  const [silinecek, setSilinecek] = useState(null);

  const ekle = () => {
    const id = uid();
    const v = gelirTurDogrula({ ...yeni, id }, gelirTurleri);
    if (v.hata) { setHata(v.hata); return; }
    setGelirTurleri(p => [...p, v.kayit]);
    logAction({ serverPermissions, action: "olusturuldu", entity: "gelir_tur", entityId: id, entityName: v.kayit.ad });
    setYeni({ ad: "", karZararSatiri: "" }); setHata("");
    showToast("Gelir türü eklendi.");
  };
  const duzenleKaydet = () => {
    const v = gelirTurDogrula(duzenle, gelirTurleri, duzenle.id);
    if (v.hata) { setDuzenle(d => ({ ...d, hata: v.hata })); return; }
    setGelirTurleri(p => p.map(t => (String(t.id) === String(duzenle.id) ? v.kayit : t)));
    logAction({ serverPermissions, action: "duzenlendi", entity: "gelir_tur", entityId: duzenle.id, entityName: v.kayit.ad });
    setDuzenle(null);
    showToast("Gelir türü güncellendi.");
  };
  const silAc = (t) => {
    const s = gelirTurSilinebilirMi(t.id, digerGelirler);
    if (!s.ok) { showToast(s.neden, "err"); return; }
    setSilinecek(t);
  };
  const silOnayla = () => {
    const t = silinecek;
    // Triyaj güvencesi: onay anında kullanım yeniden sayılır (pencere açıkken başka bilgisayarda kayıt eklenmiş olabilir).
    const s = gelirTurSilinebilirMi(t.id, digerGelirler);
    setSilinecek(null);
    if (!s.ok) { showToast(s.neden, "err"); return; }
    setGelirTurleri(p => p.filter(x => String(x.id) !== String(t.id)));
    logAction({ serverPermissions, action: "silindi", entity: "gelir_tur", entityId: t.id, entityName: t.ad });
    showToast("Gelir türü silindi.");
  };

  return (
    <div data-testid="gelir-tur-paneli">
      <Ipucu>{GELIR_METIN.kdvKurali}</Ipucu>
      {yonetebilir && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 220px auto", gap: 10, alignItems: "end", margin: "10px 0 14px" }}>
          <Field label="Yeni gelir türü"><Input aria-label="Yeni gelir türü adı" value={yeni.ad} onChange={e => { setYeni(p => ({ ...p, ad: e.target.value })); setHata(""); }} placeholder="Ör. SGK teşviki" /></Field>
          <Field label="Kâr zarar satırı"><Select aria-label="Yeni gelir türünün kâr zarar satırı" value={yeni.karZararSatiri} onChange={e => setYeni(p => ({ ...p, karZararSatiri: e.target.value }))}>
            {secenekler.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select></Field>
          {/* Spec 0172 R5: Field'in 14 px alt boşluğunu taklit eder; ızgara kalemin kenar boşluğu kutusunu hizaladığı için kutularla aynı alt kenar. */}
          <div data-testid="gelir-tur-ekle" style={{ marginBottom: 14 }}><Btn onClick={ekle}><Icon name="plus" size={14} /> Ekle</Btn></div>
          <div style={{ gridColumn: "1 / -1" }}><HataMetni>{hata}</HataMetni></div>
        </div>
      )}
      {gelirTurleri.length === 0
        ? <BosDurum testId="bos-gelir-turu" baslik="Gelir türü yok" metin="SGK teşviki, hibe gibi satışa bağlı olmayan gelirlerin türlerini buradan ekleyin." />
        : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr style={{ textAlign: "left", color: "var(--n500, #64748b)", fontSize: 12 }}>
              <th style={{ padding: "6px 8px" }}>Tür</th><th style={{ padding: "6px 8px" }}>Kâr zarar satırı</th><th style={{ padding: "6px 8px" }}>Kayıt</th><th />
            </tr></thead>
            <tbody>
              {gelirTurleri.map(t => {
                const d = duzenle && String(duzenle.id) === String(t.id);
                return (
                  <tr key={t.id} data-testid="gelir-tur-satiri" style={{ borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                    {d ? (<>
                      <td style={{ padding: "6px 8px" }}><Input aria-label="Gelir türü adı" value={duzenle.ad} onChange={e => setDuzenle(x => ({ ...x, ad: e.target.value, hata: "" }))} /><HataMetni>{duzenle.hata}</HataMetni></td>
                      <td style={{ padding: "6px 8px" }}><Select aria-label="Gelir türünün kâr zarar satırı" value={duzenle.karZararSatiri || ""} onChange={e => setDuzenle(x => ({ ...x, karZararSatiri: e.target.value }))}>
                        {secenekler.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </Select></td>
                      <td style={{ padding: "6px 8px" }}>{gelirTurKullanimi(t.id, digerGelirler)}</td>
                      <td style={{ padding: "6px 8px", whiteSpace: "nowrap", textAlign: "right" }}>
                        <span style={ISLEM_DUGMELERI}><Btn small variant="ghost" onClick={() => setDuzenle(null)}>Vazgeç</Btn><Btn small onClick={duzenleKaydet}><Icon name="check" size={12} /> Kaydet</Btn></span>
                      </td>
                    </>) : (<>
                      <td style={{ padding: "6px 8px", fontWeight: 600 }}>{t.ad}</td>
                      <td style={{ padding: "6px 8px" }} data-testid="gelir-tur-eslemesi">{eslemeAdi(t)}</td>
                      <td style={{ padding: "6px 8px" }}>{gelirTurKullanimi(t.id, digerGelirler)}</td>
                      <td style={{ padding: "6px 8px", whiteSpace: "nowrap", textAlign: "right" }}>
                        {yonetebilir && <span data-testid="gelir-tur-islemleri" style={ISLEM_DUGMELERI}>
                          <Btn small variant="ghost" title="Düzenle" aria-label={`${t.ad}: düzenle`} onClick={() => setDuzenle({ id: t.id, ad: t.ad, karZararSatiri: gelirEslemesiOf(t) || "", hata: "" })}><Icon name="edit" size={12} /></Btn>
                          <Btn small variant="danger" title="Sil" aria-label={`${t.ad}: sil`} onClick={() => silAc(t)}><Icon name="trash" size={12} /></Btn>
                        </span>}
                      </td>
                    </>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      {silinecek && (
        <ConfirmDialog title="Gelir türü silinsin mi?" message={`“${silinecek.ad}” türü kalıcı olarak silinecek; çöp kutusuna gitmez.`}
          confirmLabel="Sil" onConfirm={silOnayla} onCancel={() => setSilinecek(null)} />
      )}
    </div>
  );
};
