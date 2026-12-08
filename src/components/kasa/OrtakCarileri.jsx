import { useState, useMemo } from "react";
import { uid, yerelBugun, fmtTR } from "../../lib/utils";
import { tl } from "../../lib/gider";
import { ortakCariBakiyeleri, ortakCariEkstresi, hesapAdiCoz } from "../../lib/kasa";
import { ortakCariDogrula, temettuDagitimlari, stopajOdemeDogrula, stopajOdenmediYap, ORTAK_CARI_METIN, ORTAK_CARI_YON, TEMETTU_STOPAJ_TUR,
  temettuHareketiMi, temettuIslemKimlikleri, TEMETTU_KILITLI_NEDENI, TEMETTU_ISLEM_SILME_NOTU } from "../../lib/ortakCari";
import { odemeGirisiYaz } from "../../lib/formOdemesi";
import { logAction } from "../../lib/audit";
import { paraMetni } from "../../lib/doviz";
import { Icon, Btn, Modal, Field, Input, Select, ConfirmDialog } from "../ui";
import { useKilitListesi } from "../../hooks/useKilitListesi";
import { KartBolum, BosDurum, HataMetni, Ipucu, Segment } from "../tasarim";
import { EkstrePenceresi } from "../gider/EkstrePenceresi";
import { TemettuPenceresi } from "./TemettuPenceresi";

// Kasa › Ortak carileri (spec 0168 R22–R23/2, R27). Bakiye tek okuyucudan (kasa.ortakCariBakiyeleri, C3); ekran toplama yazmaz.
// Bütün ortaklar listelenir (bakiyesi sıfır olan da, R23/2); bakiye para birimi başına ve iki yönlü (R9/2, R10/2). Hareket,
// temettü ve stopaj işareti `ortak_cari` ister (R25); yazım anında ortağın `ortak_cari` kilidine bakılır (C10, 0128 deseni).
const M = ORTAK_CARI_METIN;
const pbMetni = (k, pb) => paraMetni(tl(k), pb);
export const bakiyeIbaresi = (kv) => (kv.bakiyeK === 0 ? M.bakiyeYok : kv.bakiyeK > 0 ? `${M.alacak} ${pbMetni(kv.bakiyeK, kv.paraBirimi)}` : `${M.borc} ${pbMetni(-kv.bakiyeK, kv.paraBirimi)}`);
export const ortakCariIzi = (m, ad) => ({ ortak: ad || "", tutar: m.tutar, yon: m.yon, ...(m.paraBirimi ? { paraBirimi: m.paraBirimi, dovizTutar: m.dovizTutar, kur: m.kur } : {}) });

// Düzenleme birleştirmesi eski döviz alanlarını taşımasın (0153 dersi): önce silinir, yeni kayıt yazar.
const dovizsiz = ({ dovizTutar: _d, kur: _k, paraBirimi: _p, ...r }) => r;
// Hareket formu: ekleme ve düzenleme (Kasa hareket listesinden de, C1 / 0073 tek editör). Düzenlemede ortak değişebilir (R6/4).
export const OrtakCariFormu = ({ ortaklar = [], hesaplar = [], hareket = null, ilkOrtakId = "", ilkYon = ORTAK_CARI_YON.CIKAN, bugun = yerelBugun(), onKaydet, onClose }) => {
  const [form, setForm] = useState(() => hareket ? { ortakCariId: String(hareket.ortakCariId ?? ""), yon: hareket.yon, tarih: hareket.tarih || bugun,
    tutar: String(hareket.dovizTutar ?? hareket.tutar ?? "").replace(".", ","), hesapId: hareket.hesapId == null ? "" : String(hareket.hesapId), kur: hareket.kur == null ? "" : String(hareket.kur).replace(".", ","), aciklama: hareket.aciklama || "", kaynak: hareket.kaynak }
    : { ortakCariId: String(ilkOrtakId ?? ""), yon: ilkYon, tarih: bugun, tutar: "", hesapId: "", kur: "", aciklama: "" });
  const [hata, setHata] = useState(null);
  const h = hesaplar.find(x => String(x.id) === String(form.hesapId));
  const doviz = h && (h.paraBirimi || "TRY") !== "TRY";
  const v = ortakCariDogrula(form, { ortaklar, hesaplar, bugun, eski: hareket });
  // Triyaj (bulgu 1b): temettü net hareketinde ortak ve yön kilitli (stopaj aynı ortakta kalsın).
  const temettu = temettuHareketiMi(hareket);
  const kaydet = () => { if (v.hata) { setHata(v.hata); return; } onKaydet(hareket ? { ...dovizsiz(hareket), ...v.kayit } : v.kayit); };
  return (
    <Modal wide title={hareket ? "Ortak Cari Hareketini Düzenle" : "Ortak Cari Hareketi"} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Vazgeç</Btn><Btn onClick={kaydet} testId="ortak-cari-kaydet"><Icon name="check" size={14} /> Kaydet</Btn></>}>
      <div data-testid="ortak-cari-formu">
        <Field label="Ortak">
          <Select aria-label="Ortak" disabled={temettu} value={form.ortakCariId} onChange={e => setForm(p => ({ ...p, ortakCariId: e.target.value }))}>
            <option value="">Ortak seçin</option>
            {ortaklar.map(o => <option key={o.id} value={o.id}>{o.ad}</option>)}
          </Select>
          <HataMetni>{hata?.ortakCariId || hata?.taraf}</HataMetni>
          {temettu && <div data-testid="temettu-kilitli"><Ipucu>{TEMETTU_KILITLI_NEDENI}</Ipucu></div>}
        </Field>
        <Field label="Yön">
          <Segment kip="radyo" ariaLabel="Hareketin yönü" disabled={temettu} value={form.yon} onChange={y => setForm(p => ({ ...p, yon: y }))}
            options={[{ value: ORTAK_CARI_YON.CIKAN, label: M.cekti }, { value: ORTAK_CARI_YON.GIREN, label: M.koydu }]} />
          <HataMetni>{hata?.yon}</HataMetni>
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <Field label="Tarih"><Input type="date" value={form.tarih} onChange={e => setForm(p => ({ ...p, tarih: e.target.value }))} /><HataMetni>{hata?.tarih}</HataMetni></Field>
          <Field label={doviz ? `Tutar (${h.paraBirimi})` : "Tutar"}><Input aria-label="Tutar" value={form.tutar} onChange={e => setForm(p => ({ ...p, tutar: e.target.value }))} /><HataMetni>{hata?.tutar}</HataMetni></Field>
          <Field label="Hesap">
            <Select aria-label="Hesap" value={form.hesapId} onChange={e => setForm(p => ({ ...p, hesapId: e.target.value }))}>
              <option value="">Hesapsız</option>
              {hesaplar.filter(x => !x.kapali || String(x.id) === String(form.hesapId)).map(x => <option key={x.id} value={x.id}>{x.ad} ({x.paraBirimi || "TRY"})</option>)}
            </Select>
            <HataMetni>{hata?.hesapId}</HataMetni>
          </Field>
        </div>
        {doviz && <Field label={`Kur (1 ${h.paraBirimi} = ? TL)`}><Input aria-label="Kur" value={form.kur} onChange={e => setForm(p => ({ ...p, kur: e.target.value }))} /><HataMetni>{hata?.kur}</HataMetni></Field>}
        <Field label="Açıklama"><Input aria-label="Açıklama" value={form.aciklama} onChange={e => setForm(p => ({ ...p, aciklama: e.target.value }))} /><HataMetni>{hata?.aciklama}</HataMetni></Field>
        {v.uyari && <div data-testid="ortak-aciklama-uyarisi"><Ipucu>{v.uyari}</Ipucu></div>}
      </div>
    </Modal>
  );
};

const StopajOdemeFormu = ({ hareket, hesaplar, bugun, onKaydet, onClose }) => {
  const [form, setForm] = useState({ hesapId: "", tarih: bugun });
  const [hata, setHata] = useState(null);
  const kaydet = () => { const v = stopajOdemeDogrula(hareket, { ...form, hesaplar, bugun }); if (v.hata) { setHata(v.hata); return; } onKaydet(v.kayit); };
  return (
    <Modal title="Temettü Stopajı Ödendi" onClose={onClose} footer={<><Btn variant="ghost" onClick={onClose}>Vazgeç</Btn><Btn onClick={kaydet} testId="stopaj-odeme-kaydet"><Icon name="check" size={14} /> Kaydet</Btn></>}>
      <Field label="Hesap"><Select aria-label="Ödeme hesabı" value={form.hesapId} onChange={e => setForm(p => ({ ...p, hesapId: e.target.value }))}>
        <option value="">Hesap seçin</option>{hesaplar.filter(x => !x.kapali).map(x => <option key={x.id} value={x.id}>{x.ad} ({x.paraBirimi || "TRY"})</option>)}
      </Select><HataMetni>{hata?.hesapId}</HataMetni></Field>
      <Field label="Ödeme tarihi"><Input type="date" value={form.tarih} onChange={e => setForm(p => ({ ...p, tarih: e.target.value }))} /><HataMetni>{hata?.tarih}</HataMetni></Field>
    </Modal>
  );
};

export const OrtakCarileri = ({
  ortaklar = [], hesapHareketleri = [], setHesapHareketleri = null, kasaHesaplari = [], vergiAyarlari = undefined,
  bugun = yerelBugun(), canDo = () => true, serverPermissions = null, showToast = () => {}, aktifKullanici = "",
}) => {
  const { kilitliIse } = useKilitListesi(aktifKullanici);
  const [form, setForm] = useState(null); // { ortakCariId, yon }
  const [ekstreId, setEkstreId] = useState(null);
  const [temettuAcik, setTemettuAcik] = useState(false);
  const [stopajOde, setStopajOde] = useState(null);
  const [silinecek, setSilinecek] = useState(null); // triyaj (bulgu 1a): ödenmemiş stopajın işlemi
  const islemSil = () => {
    const m = silinecek;
    setSilinecek(null);
    if (!m || kilit(m.ortakCariId)) return;
    odemeGirisiYaz({ silinenler: temettuIslemKimlikleri(hesapHareketleri, m) }, { setHesapHareketleri, uid });
    logAction({ serverPermissions, action: "silindi", entity: "ortak_cari", entityId: m.id, entityName: ortakAdi(m.ortakCariId), detail: { tutar: m.tutar, kaynak: m.kaynak } });
    showToast("Temettü işlemi çöp kutusuna taşındı.");
  };
  const bakiyeler = useMemo(() => ortakCariBakiyeleri(hesapHareketleri), [hesapHareketleri]);
  const dagitimlar = useMemo(() => temettuDagitimlari(hesapHareketleri, ortaklar), [hesapHareketleri, ortaklar]);
  const stopajlar = (hesapHareketleri || []).filter(m => m && !m.deletedAt && m.tur === TEMETTU_STOPAJ_TUR);
  const yazabilir = canDo("ortak_cari") && !!setHesapHareketleri;
  const ortakAdi = (id) => ortaklar.find(o => String(o.id) === String(id))?.ad || "";
  const kilit = (id) => kilitliIse("ortak_cari", [id], ortakAdi(id), showToast);
  const kaydet = (kayit) => {
    if (kilit(kayit.ortakCariId)) return;
    const yeni = { ...kayit, id: uid() };
    setHesapHareketleri(p => [...(p || []), yeni]);
    logAction({ serverPermissions, action: "olusturuldu", entity: "ortak_cari", entityId: yeni.id, entityName: ortakAdi(kayit.ortakCariId), detail: ortakCariIzi(kayit, ortakAdi(kayit.ortakCariId)) });
    setForm(null);
    showToast("Ortak cari hareketi kaydedildi.");
  };
  const temettuKaydet = (hareketler) => {
    if (hareketler.some(h => kilit(h.ortakCariId))) return;
    const yeni = hareketler.map(h => ({ ...h, id: uid() }));
    setHesapHareketleri(p => [...(p || []), ...yeni]); // AC-36: tek işlem
    logAction({ serverPermissions, action: "olusturuldu", entity: "ortak_cari", entityId: yeni[0]?.id, entityName: yeni[0]?.aciklama || "Temettü", detail: { adet: yeni.length } });
    setTemettuAcik(false);
    showToast("Temettü kaydedildi.");
  };
  const stopajYaz = (g) => {
    if (kilit(g.ortakCariId)) return;
    odemeGirisiYaz({ guncellenenler: [g] }, { setHesapHareketleri, uid });
    logAction({ serverPermissions, action: g.odendi ? "odendi" : "odeme_iptal", entity: "ortak_cari", entityId: g.id, entityName: ortakAdi(g.ortakCariId), detail: { tutar: g.tutar } });
    setStopajOde(null);
    showToast(g.odendi ? "Stopaj ödendi olarak işaretlendi." : "Stopaj ödenmedi olarak işaretlendi.");
  };
  const ekstreOrtak = ekstreId == null ? null : ortaklar.find(o => String(o.id) === String(ekstreId));
  const izgara = { display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1.6fr) 260px", gap: 10, alignItems: "center" };
  return (
    <KartBolum varyant="kart" baslikStili="baslik" title={M.baslik} altBaslik={M.altBaslik} testId="ortak-carileri"
      eylemler={yazabilir && ortaklar.length ? <span style={{ display: "flex", gap: 6 }}>
        <Btn small onClick={() => setForm({ yon: ORTAK_CARI_YON.CIKAN })}><Icon name="plus" size={12} /> Hareket Gir</Btn>
        <Btn small variant="ghost" onClick={() => setTemettuAcik(true)}>{M.temettu}</Btn></span> : null}
      style={{ overflow: "auto" }}>
      {ortaklar.length === 0 ? <BosDurum testId="bos-ortak-cari" baslik={M.bosBaslik} metin={M.bosMetin} /> : (
        <div style={{ minWidth: 720 }}>
          {ortaklar.map(o => {
            const kv = bakiyeler.get(String(o.id)) || [];
            return (
              <div key={o.id} data-testid="ortak-cari-satiri" style={{ ...izgara, fontSize: 13, padding: "8px 0", borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                <b>{o.ad}</b>
                <span data-testid="ortak-cari-bakiye">{kv.length === 0 ? <span style={{ color: "var(--n500, #64748b)" }}>{M.bakiyeYok}</span>
                  : kv.map(x => <div key={x.paraBirimi} style={{ color: x.bakiyeK < 0 ? "var(--red700, #b91c1c)" : "var(--n900, #0f172a)" }}>{bakiyeIbaresi(x)}</div>)}</span>
                <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                  {yazabilir && <Btn small variant="ghost" onClick={() => setForm({ ortakCariId: o.id, yon: ORTAK_CARI_YON.CIKAN })} aria-label={`${o.ad} hareket gir`}>Hareket Gir</Btn>}
                  <Btn small variant="ghost" onClick={() => setEkstreId(o.id)} aria-label={`${o.ad} ekstre`}>{M.ekstre}</Btn>
                </span>
              </div>
            );
          })}
          {[...bakiyeler.values()].some(l => l.length > 1) && <div data-testid="ortak-pb-ibaresi"><Ipucu>{M.paraBirimiIbaresi}</Ipucu></div>}
        </div>
      )}
      {stopajlar.length > 0 && (
        <div data-testid="temettu-stopajlari" style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--n500, #64748b)", marginBottom: 4 }}>TEMETTÜ STOPAJLARI (vergi dairesi)</div>
          {stopajlar.map(m => (
            <div key={m.id} data-testid="temettu-stopaj-satiri" style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13, padding: "4px 0" }}>
              <span style={{ flex: 1 }}>{m.aciklama} · {ortakAdi(m.ortakCariId) || "Silinmiş ortak"}</span>
              <span>{paraMetni(m.tutar, "TRY")}</span>
              <span>Vade {m.vade ? fmtTR(m.vade) : "—"}</span>
              {m.odendi ? <span style={{ color: "var(--grn700, #15803d)" }}>Ödendi ({fmtTR(m.tarih)})</span> : <span style={{ color: "var(--amb700, #b45309)" }}>{M.stopajOdenmedi}</span>}
              {yazabilir && (m.odendi ? <Btn small variant="ghost" onClick={() => stopajYaz(stopajOdenmediYap(m, hesapHareketleri))}>Ödemeyi geri al</Btn>
                : <Btn small variant="ghost" onClick={() => setStopajOde(m)} aria-label={`${ortakAdi(m.ortakCariId)} stopajı ödendi`}>{M.stopajOdendi}</Btn>)}
              {yazabilir && <Btn small variant="danger" onClick={() => setSilinecek(m)} aria-label={`${ortakAdi(m.ortakCariId)} temettü işlemini sil`} title="Sil"><Icon name="trash" size={12} /></Btn>}
            </div>
          ))}
        </div>
      )}
      {dagitimlar.length > 0 && (
        <div data-testid="temettu-dagitimlari" style={{ marginTop: 12, fontSize: 12.5, color: "var(--n600, #475569)" }}>
          {dagitimlar.map(d => <div key={d.kaynak} data-testid="temettu-dagitimi">{d.aciklama} · {fmtTR(d.tarih)} · brüt {paraMetni(tl(d.brutK), "TRY")} · stopaj {paraMetni(tl(d.stopajK), "TRY")} · net {paraMetni(tl(d.netK), "TRY")}</div>)}
        </div>
      )}
      {form && <OrtakCariFormu ortaklar={ortaklar} hesaplar={kasaHesaplari} ilkOrtakId={form.ortakCariId ?? ""} ilkYon={form.yon} bugun={bugun} onKaydet={kaydet} onClose={() => setForm(null)} />}
      {temettuAcik && <TemettuPenceresi ortaklar={ortaklar} hesaplar={kasaHesaplari} vergiAyarlari={vergiAyarlari} bugun={bugun} onKaydet={temettuKaydet} onClose={() => setTemettuAcik(false)} />}
      {silinecek && <ConfirmDialog title="Temettü işlemi silinsin mi?" message={`${silinecek.aciklama || "Temettü"} · ${ortakAdi(silinecek.ortakCariId)}: ${TEMETTU_ISLEM_SILME_NOTU}`}
        confirmLabel="Sil" onConfirm={islemSil} onCancel={() => setSilinecek(null)} />}
      {stopajOde && <StopajOdemeFormu hareket={stopajOde} hesaplar={kasaHesaplari} bugun={bugun} onKaydet={stopajYaz} onClose={() => setStopajOde(null)} />}
      {ekstreOrtak && (
        <EkstrePenceresi tur="ortak" baslik={ekstreOrtak.ad} hesapAdi={(id) => hesapAdiCoz(kasaHesaplari, id)}
          hesapla={(aralik) => ortakCariEkstresi(ekstreOrtak.id, { hareketler: hesapHareketleri, aralik })} onClose={() => setEkstreId(null)} />
      )}
    </KartBolum>
  );
};
