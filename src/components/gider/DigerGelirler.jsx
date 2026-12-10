import { useMemo, useState } from "react";
import { Btn, Icon, Input, Modal, ConfirmDialog, LockConflict } from "../ui";
import { KartBolum, BosDurum, UyariSeridi, Ipucu, IslemDugmeleri } from "../tasarim";
import { useLock } from "../../hooks/useLock";
import { useKilitListesi } from "../../hooks/useKilitListesi";
import { logAction } from "../../lib/audit";
import { uid, fmtTR, aramaKelimeleri, kelimelerEslesir } from "../../lib/utils";
import { digerGelirOzeti, donemKayitlari, gelirTurAdi, gelirKurusMetni, GELIR_METIN } from "../../lib/digerGelir";
import { kurus } from "../../lib/gider";
import { DigerGelirForm } from "./DigerGelirForm";

// Spec 0170 R6, R15, C11 (Karar 39, 44): Giderler sekmesinin dördüncü görünümü "Diğer Gelirler". Liste Giderler'in dönem seçicisine
// bağlıdır, sayfalanmaz, dönem toplamı motordan gelir (C5). Kayıt formu kaydın `diger_gelir` kilidini tutar; listeden silme kayıt
// anında aynı alana bakar. Silinen kayıt çöp kutusuna gider (R6). Kayıtlar ham dizi üzerinde işlevsel güncelleyiciyle yazılır.
export const DigerGelirler = ({ digerGelirler = [], setDigerGelirler = null, gelirTurleri = [], baslangic, bitis, donemEtiketi = "", aralikGecerli = true,
  canDo = () => true, serverPermissions = null, showToast = () => {}, aktifKullanici = "", bugun = "" }) => {
  const [arama, setArama] = useState("");
  const [form, setForm] = useState(null); // { kayit } (yeni kayıtta kayit null)
  const [silinecek, setSilinecek] = useState(null);
  const aralik = useMemo(() => ({ baslangic, bitis }), [baslangic, bitis]);
  const ozet = useMemo(() => (aralikGecerli ? digerGelirOzeti(digerGelirler, gelirTurleri, aralik) : null), [aralikGecerli, digerGelirler, gelirTurleri, aralik]);
  const liste = useMemo(() => {
    if (!aralikGecerli) return [];
    const kelimeler = aramaKelimeleri(arama);
    return donemKayitlari(digerGelirler, aralik).filter(k => !kelimeler.length
      || kelimelerEslesir(kelimeler, [gelirTurAdi(k.turId, gelirTurleri) || GELIR_METIN.turuSilinmis, k.aciklama || "", fmtTR(k.tarih)]));
  }, [aralikGecerli, digerGelirler, gelirTurleri, aralik, arama]);

  const kilitId = form?.kayit?.id ?? null;
  const { lockConflict, forceAcquire } = useLock("diger_gelir", kilitId);
  const { kilitliIse } = useKilitListesi(aktifKullanici);
  const kayitAdi = (k) => `${gelirTurAdi(k.turId, gelirTurleri) || GELIR_METIN.turuSilinmis} · ${fmtTR(k.tarih)}`;
  const yazabilir = !!setDigerGelirler;

  const kaydet = (kayit) => {
    if (form?.kayit) {
      const id = form.kayit.id;
      // Spec 0170 R1, AC-28: kayıt motorun kurduğu nesneyle değiştirilir (eski para birimi ya da KDV anahtarı taşınmaz); çöp damgası korunur.
      setDigerGelirler(p => p.map(x => (String(x.id) === String(id) ? { ...kayit, id: x.id, ...(x.deletedAt ? { deletedAt: x.deletedAt } : {}) } : x)));
      logAction({ serverPermissions, action: "duzenlendi", entity: "diger_gelir", entityId: id, entityName: gelirTurAdi(kayit.turId, gelirTurleri) || "", detail: { tarih: kayit.tarih, tutar: kayit.tutar } });
      showToast("Gelir kaydı güncellendi.");
    } else {
      const id = uid();
      setDigerGelirler(p => [...p, { ...kayit, id }]);
      logAction({ serverPermissions, action: "olusturuldu", entity: "diger_gelir", entityId: id, entityName: gelirTurAdi(kayit.turId, gelirTurleri) || "", detail: { tarih: kayit.tarih, tutar: kayit.tutar } });
      showToast("Gelir kaydı eklendi.");
    }
    setForm(null);
  };
  const silOnayla = () => {
    const k = silinecek;
    setSilinecek(null);
    if (kilitliIse("diger_gelir", [k.id], kayitAdi(k), showToast)) return;
    const zaman = new Date().toISOString();
    setDigerGelirler(p => p.map(x => (String(x.id) === String(k.id) ? { ...x, deletedAt: zaman } : x)));
    logAction({ serverPermissions, action: "silindi", entity: "diger_gelir", entityId: k.id, entityName: gelirTurAdi(k.turId, gelirTurleri) || "" });
    showToast("Gelir kaydı Çöp Kutusu'na taşındı.");
  };

  return (
    <div data-testid="diger-gelirler">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10, flexWrap: "wrap" }}>
        <div style={{ display: "grid", gap: 2 }}>
          <Ipucu>{GELIR_METIN.kdvKurali}</Ipucu>
          <Ipucu>{GELIR_METIN.kasaIbaresi}</Ipucu>
        </div>
        {yazabilir && canDo("gelir_add") && (
          <Btn onClick={() => { if (!gelirTurleri.length) { showToast("Önce Ayarlar › Giderler › Gelir Türleri'nden bir tür ekleyin.", "err"); return; } setForm({ kayit: null }); }} testId="yeni-gelir">
            <Icon name="plus" size={14} /> Yeni Gelir
          </Btn>
        )}
      </div>
      {!aralikGecerli ? null : (
        <KartBolum varyant="kart" baslikStili="baslik" title={`Diğer gelirler · ${donemEtiketi}`} testId="gelir-listesi"
          eylemler={<span data-testid="gelir-donem-toplami" style={{ fontWeight: 800 }}>{gelirKurusMetni(ozet?.toplamK || 0)}</span>}>
          {!gelirTurleri.length && <UyariSeridi aile="bilgi" baslik="Gelir türü tanımlı değil." metin="Ayarlar › Giderler › Gelir Türleri'nden SGK teşviki, hibe gibi türleri ekleyin." testId="gelir-tur-yok" />}
          <div style={{ margin: "8px 0" }}><Input aria-label="Gelir ara" placeholder="Ara..." value={arama} onChange={e => setArama(e.target.value)} /></div>
          {liste.length === 0
            ? <BosDurum testId="bos-diger-gelir" baslik="Bu dönemde gelir kaydı yok" />
            : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ textAlign: "left", color: "var(--n500, #64748b)", fontSize: 12 }}>
                  <th style={{ padding: "6px 8px" }}>Tarih</th><th style={{ padding: "6px 8px" }}>Tür</th><th style={{ padding: "6px 8px" }}>Açıklama</th>
                  <th style={{ padding: "6px 8px", textAlign: "right" }}>Tutar</th><th style={{ padding: "6px 8px", width: 90 }} />
                </tr></thead>
                <tbody>
                  {liste.map(k => {
                    const turAd = gelirTurAdi(k.turId, gelirTurleri);
                    return (
                      <tr key={k.id} data-testid="gelir-satiri" style={{ borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                        <td style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>{fmtTR(k.tarih)}</td>
                        <td style={{ padding: "6px 8px" }}>{turAd ?? <span data-testid="turu-silinmis" style={{ fontSize: 11, fontWeight: 700, color: "var(--red600, #dc2626)", background: "var(--redBg, #fef2f2)", borderRadius: 6, padding: "2px 7px" }}>{GELIR_METIN.turuSilinmis}</span>}</td>
                        <td style={{ padding: "6px 8px", color: "var(--n600, #475569)" }}>{k.aciklama || ""}</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{gelirKurusMetni(kurus(k.tutar))}</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", whiteSpace: "nowrap" }}>
                          {/* Spec 0176 R9: tablo satırı, düğmeler arası 6 px yapı taşından. */}
                          <IslemDugmeleri sinif="tablo" testId="gelir-islemleri">
                          {yazabilir && canDo("gelir_edit") && <Btn small variant="ghost" title="Düzenle" aria-label={`${kayitAdi(k)}: düzenle`} onClick={() => setForm({ kayit: k })}><Icon name="edit" size={12} /></Btn>}
                          {yazabilir && canDo("gelir_delete") && <Btn small variant="danger" title="Sil" aria-label={`${kayitAdi(k)}: sil`} onClick={() => setSilinecek(k)}><Icon name="trash" size={12} /></Btn>}
                          </IslemDugmeleri>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
        </KartBolum>
      )}
      {form && lockConflict && kilitId != null ? (
        <Modal title="Geliri Düzenle" onClose={() => setForm(null)}>
          <LockConflict lockedBy={lockConflict.lockedBy} lockedAt={lockConflict.lockedAt} onForce={forceAcquire} onCancel={() => setForm(null)} />
        </Modal>
      ) : form && (
        <DigerGelirForm kayit={form.kayit} turler={gelirTurleri} bugun={bugun} onKaydet={kaydet} onClose={() => setForm(null)} />
      )}
      {silinecek && (
        <ConfirmDialog title="Gelir kaydı silinsin mi?" message={`“${kayitAdi(silinecek)}” gelir kaydı Çöp Kutusu'na taşınacak. 30 gün içinde geri alınabilir.`}
          confirmLabel="Çöp Kutusuna Taşı" onConfirm={silOnayla} onCancel={() => setSilinecek(null)} />
      )}
    </div>
  );
};
