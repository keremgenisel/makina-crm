import { useMemo, useState } from "react";
import { Btn, Icon, Field, Input, Modal, ConfirmDialog, AyInput, Select } from "../ui";
import { KartBolum, Segment, HataMetni, Ipucu, BosDurum, UyariSeridi, IslemDugmeleri } from "../tasarim";
import { useBugun } from "../../hooks/useBugun";
import { useLock } from "../../hooks/useLock";
import { useKilitListesi } from "../../hooks/useKilitListesi";
import { makeCanDo } from "../../lib/permissions";
import { logAction } from "../../lib/audit";
import { uid, fmtTR } from "../../lib/utils";
import {
  DONEM_TURU, DONEM_TURLERI, DONEM_TURU_ADLARI, KZ_METIN, donemAdi, GECICI_DONEM_ADLARI, DORDUNCU_DONEM_IPUCU, geciciYilSecenekleri, geciciCeyrekUyarisi, geciciSecimUygula, donemDogrula, yillikBagi, donemKaynaklari, donemHesabi,
  kapanisOf, kapanisGoruntusu, kapatmaNedeni, KAPATMA_ONAYI, vergisizKapatilabilirMi, ozetOf, karsilastirmaSec, trKurus,
} from "../../lib/karVergi";
import { KarZararTablosu } from "./KarZararTablosu";
import { VergiBlogu } from "./VergiBlogu";
import { KarVergiRaporuDugmesi } from "../rapor/KarVergiRaporuDugmesi";
import { VergiOdemePenceresi } from "./VergiOdemePenceresi";
import { taksitOdemeleri, taksitDurumu, donemOdemeliMi, vergiOdemePlani, VERGI_METIN } from "../../lib/vergiOdemesi";
import { odemeGirisiYaz } from "../../lib/formOdemesi";
import { turHaritasi } from "../../lib/gider";

// Spec 0167: Mali İşler › Kâr ve Vergi. Ekran yalnız çizer ve yazar; bütün hesap saf motorda (`karVergi.js`, C12). Dönem
// başına motor çağrıları tek memoda (R39, Karar 43). Yazımlar `gider_tanim` ile (Karar 41), dönemin kilidi `vergi_donemi`.
// Triyaj (bulgu 2): okumak kilit almaz. Kilit ilk girdi yazımında alınır (önce anlık liste, 0128 deseni); dönem formu, kapatma,
// yeniden açma, silme ve taksit işareti tıklama anında listeye bakar. Başkası düzenliyorsa detay salt okunur çizilir.
// Spec 0175 R14/3: geçici dönem önerisinin yılı (form içi, kayda yazılmaz; R14/2).
const bosForm = (bugun) => ({ tur: DONEM_TURU.YILLIK, baslangicAy: "", bitisAy: "", ad: "", geciciYil: Number(String(bugun).slice(0, 4)) || "" });

export const KarVergi = ({
  vergiDonemleri = [], setVergiDonemleri, aktifKullanici = null,
  customers = [], services = [], partSales = [], payments = [], teklifler = [], dealers = [], yedekParcaSatislar = [],
  giderler = [], giderTurleri = [], tedarikciler = [], stock = [], hesapHareketleri = [],
  digerGelirler = [], gelirTurleri = [], iadeler = [], /* spec 0171 R12 */ // spec 0170 R9/2: satışa bağlı olmayan gelirler (aylık rapor motorundan okunur)
  factory = null, appSettings = {}, serverPermissions = null, showToast = () => {},
  // Spec 0178 R7/2: vergi ödemesinin yazıcıları ve hesaplar (kasaHesaplari App'te Kasa yetkisiyle, Karar 39); R19 açılış.
  setGiderler = null, setHesapHareketleri = null, kasaHesaplari = null, baslangicDonemId = null,
}) => {
  const bugun = useBugun();
  const yazabilir = makeCanDo(serverPermissions, "giderActions")("gider_tanim") && !!setVergiDonemleri;
  const donemler = useMemo(() => [...vergiDonemleri].filter(d => !d.deletedAt).sort((a, b) => (a.bitisAy < b.bitisAy ? 1 : a.bitisAy > b.bitisAy ? -1 : a.tur === DONEM_TURU.YILLIK ? -1 : 1)), [vergiDonemleri]);
  const [seciliId, setSeciliId] = useState(baslangicDonemId);
  const secili = donemler.find(d => String(d.id) === String(seciliId)) || donemler[0] || null;
  const [form, setForm] = useState(null);
  const [formHata, setFormHata] = useState(null);
  const [kapatOnay, setKapatOnay] = useState(false);
  const [acOnay, setAcOnay] = useState(false);
  const [silOnay, setSilOnay] = useState(false);
  const [karsilastir, setKarsilastir] = useState([]);
  const [yaziyorId, setYaziyorId] = useState(null);
  const yaziyor = !!secili && yaziyorId != null && String(yaziyorId) === String(secili.id);
  const { lockConflict } = useLock("vergi_donemi", yazabilir && yaziyor ? secili.id : null);
  const { kilitliIse } = useKilitListesi(aktifKullanici);
  const kilitBak = (d = secili) => !!d && kilitliIse("vergi_donemi", [d.id], donemAdi(d), showToast);

  const veri = useMemo(() => ({
    satisVeri: { customers, services, partSales, payments, teklifler, dealers, yedekParcaSatislar, digerGelirler, gelirTurleri, iadeler },
    satisSecenek: { factoryName: factory?.name || "Altuntaş Makina", kdvRates: appSettings?.kdvRates, factory },
    giderler, turler: giderTurleri, tedarikciler, stock, customers, yururlukAy: appSettings?.giderAyarlari?.yururlukAy || null, hareketler: hesapHareketleri,
  }), [customers, services, partSales, payments, teklifler, dealers, yedekParcaSatislar, digerGelirler, gelirTurleri, iadeler, factory, appSettings?.kdvRates, appSettings?.giderAyarlari?.yururlukAy, giderler, giderTurleri, tedarikciler, stock, hesapHareketleri]);
  // R39, R33/2: hesap yalnız seçili dönem ve en çok iki karşılaştırılan dönem için (dönem başına tek motor turu).
  const hesaplanacak = useMemo(() => {
    const ids = new Set([secili?.id, ...karsilastir].filter(x => x != null).map(String));
    return donemler.filter(d => ids.has(String(d.id)));
  }, [donemler, secili?.id, karsilastir]);
  const kaynaklar = useMemo(() => new Map(hesaplanacak.map(d => [String(d.id), donemKaynaklari(d, veri)])), [hesaplanacak, veri]);
  // Spec 0178 R13, R23, C3: taksit durumu tek okuyucudan (App canlı kalemleri ve hareketleri verir); mahsup da onu okur.
  const vergiOdeme = useMemo(() => taksitOdemeleri(giderler, hesapHareketleri), [giderler, hesapHareketleri]);
  const hesap = (d) => (d ? donemHesabi(d, { kaynak: kaynaklar.get(String(d.id)), turler: giderTurleri, factory, vergiAyarlari: appSettings?.vergiAyarlari, donemler, bugun, vergiOdeme }) : null);
  const h = hesap(secili);

  const yaz = (id, f) => setVergiDonemleri(p => p.map(x => (String(x.id) === String(id) ? f(x) : x)));
  const girdiYaz = (yama) => {
    if (!secili || kapanisOf(secili) || lockConflict) return;
    if (!yaziyor) { if (kilitBak()) return; setYaziyorId(secili.id); }
    yaz(secili.id, x => ({ ...x, girdiler: { ...(x.girdiler || {}), ...yama(x.girdiler || {}) } })); };

  const formKaydet = () => {
    const v = donemDogrula(form, vergiDonemleri, form.id ?? null);
    if (v.hata) { setFormHata(v.hata); return; }
    if (form.id != null && kilitBak(donemler.find(d => String(d.id) === String(form.id)))) { setForm(null); return; }
    if (form.id == null) {
      const id = uid();
      setVergiDonemleri(p => [...p, { id, ...v.kayit }]);
      logAction({ serverPermissions, action: "olusturuldu", entity: "vergi_donemi", entityId: id, entityName: donemAdi(v.kayit) });
      setSeciliId(id);
    } else {
      yaz(form.id, x => { const { ad: _a, ...r } = x; return { ...r, ...v.kayit }; });
      logAction({ serverPermissions, action: "duzenlendi", entity: "vergi_donemi", entityId: form.id, entityName: donemAdi(v.kayit) });
    }
    setForm(null); setFormHata(null);
    showToast("Vergi dönemi kaydedildi.");
  };
  const kapat = () => {
    if (kilitBak()) { setKapatOnay(false); return; }
    yaz(secili.id, x => ({ ...x, kapanis: kapanisGoruntusu(x, h, bugun) }));
    logAction({ serverPermissions, action: "kapatildi", entity: "vergi_donemi", entityId: secili.id, entityName: donemAdi(secili) });
    setKapatOnay(false); showToast("Dönem kapatıldı; rakamlar dondu.");
  };
  const yenidenAc = () => {
    if (kilitBak()) { setAcOnay(false); return; }
    if (donemOdemeliMi(giderler, secili.id)) { setAcOnay(false); showToast(VERGI_METIN.yenidenAcmaYok, "err"); return; } // Karar 35
    yaz(secili.id, x => { const { kapanis: _k, ...r } = x; return r; });
    logAction({ serverPermissions, action: "acildi", entity: "vergi_donemi", entityId: secili.id, entityName: donemAdi(secili) });
    setAcOnay(false); showToast("Dönem yeniden açıldı; güncel ayar ve veriyle hesaplanıyor.");
  };
  const sil = () => {
    if (kilitBak()) { setSilOnay(false); return; }
    const zaman = new Date().toISOString();
    yaz(secili.id, x => ({ ...x, deletedAt: zaman }));
    logAction({ serverPermissions, action: "silindi", entity: "vergi_donemi", entityId: secili.id, entityName: donemAdi(secili) });
    setSilOnay(false); setSeciliId(null); showToast("Vergi dönemi çöp kutusuna taşındı.");
  };
  // ── Spec 0178: vergi taksidi ödemesi ──
  // R13, C3: taksit durumu tek okuyucudan; App canlı kalemleri ve hareketleri verir.
  const turMap = useMemo(() => turHaritasi(giderTurleri), [giderTurleri]);
  const giderCanDo = makeCanDo(serverPermissions, "giderActions");
  const [odemeTaksit, setOdemeTaksit] = useState(null);
  const [sonTurId, setSonTurId] = useState(null); // R9/2: son kullanılan tür ekranın yerel durumunda
  // C6, Karar 39: iki izin ve kasa hesabı; biri yoksa düğme pasif ve nedenli.
  const odemePasifNeden = !(giderCanDo("gider_add") && giderCanDo("gider_odeme") && setGiderler && setHesapHareketleri) ? VERGI_METIN.izinYok
    : !kasaHesaplari ? VERGI_METIN.kasaYok : null;
  // R7/2: iki geçişli yazım. Geçici kimlikle doğrulanır; geçerse gerçek kimlikle yeniden doğrulanır ve kalem ile hareket tek
  // işleyicide yazılır. Karar 42: dönem kilidi alınmaz; kayıt anında dönemin kapalı olduğu ve taksidin donmuş planda bulunduğu
  // en son veriyle (plan içinde) yeniden sınanır.
  const vergiOdemeKaydet = (form) => {
    const d = donemler.find(x => String(x.id) === String(secili?.id));
    const bag = { donem: d, taksitId: odemeTaksit?.id, turler: giderTurleri, turMap, hesaplar: kasaHesaplari || [], giderler, hareketler: hesapHareketleri,
      yururlukAy: appSettings?.giderAyarlari?.yururlukAy || null };
    const deneme = vergiOdemePlani(form, bag);
    if (!deneme.kalem) return deneme.hatalar;
    const p = vergiOdemePlani(form, { ...bag, kalemId: uid() });
    if (!p.kalem) return p.hatalar;
    setGiderler(x => [...x, p.kalem]);
    const yazilan = odemeGirisiYaz({ hareketler: p.hareketler }, { setHesapHareketleri, setCekler: null, uid });
    logAction({ serverPermissions, action: "olusturuldu", entity: "gider", entityId: p.kalem.id, entityName: p.kalem.aciklama });
    for (const hr of yazilan) logAction({ serverPermissions, action: "odendi", entity: "gider", entityId: p.kalem.id, entityName: p.kalem.aciklama, detail: { tutar: hr.tutar, yontem: hr.yontem || null } });
    setSonTurId(form.turId);
    setOdemeTaksit(null);
    showToast("Vergi ödemesi kaydedildi; gider kalemi ve kasa hareketi oluştu.");
    return null;
  };

  const kap = kapanisOf(secili);
  const kilitli = !!lockConflict;
  const duzenlenebilir = yazabilir && !kap && !kilitli;
  const kapatNedeni = secili && !kap ? kapatmaNedeni(secili, h, bugun) : null;
  const bag = secili ? yillikBagi(secili, donemler) : null;

  return (
    <div data-testid="kar-vergi">
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 20, flex: 1 }}>{KZ_METIN.sekme}</h2>
        {yazabilir && <Btn onClick={() => { setForm(bosForm(bugun)); setFormHata(null); }} testId="yeni-donem"><Icon name="plus" size={14} /> Yeni Dönem</Btn>}
      </div>

      <KartBolum varyant="kart" style={{ padding: 0, overflow: "auto", marginBottom: 14 }}>
        {donemler.length === 0 ? <BosDurum testId="bos-vergi-donemi" baslik="Henüz vergi dönemi yok." metin="Geçici vergi dönemi ya da yıllık dönem ekleyin." /> : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }} data-testid="donem-listesi">
            <thead><tr style={{ background: "var(--n100, #f8fafc)", textAlign: "left", fontSize: 11, color: "var(--n500, #64748b)" }}>
              <th style={{ padding: "8px 12px" }}>Dönem</th><th style={{ padding: "8px 12px" }}>Tür</th><th style={{ padding: "8px 12px" }}>Aylar</th><th style={{ padding: "8px 12px" }}>Durum</th><th style={{ padding: "8px 12px" }}>Karşılaştır</th>
            </tr></thead>
            <tbody>{donemler.map(d => (
              <tr key={d.id} data-testid="donem-satiri" onClick={() => setSeciliId(d.id)} style={{ cursor: "pointer", borderTop: "1px solid var(--n150, #f1f5f9)", background: secili && String(secili.id) === String(d.id) ? "var(--bluBg, #eff6ff)" : undefined }}>
                <td style={{ padding: "8px 12px", fontWeight: 600 }}>{donemAdi(d)}</td>
                <td style={{ padding: "8px 12px" }}>{DONEM_TURU_ADLARI[d.tur]}</td>
                <td style={{ padding: "8px 12px" }}>{d.baslangicAy} – {d.bitisAy}</td>
                <td style={{ padding: "8px 12px" }}>{kapanisOf(d) ? `Kapandı (${fmtTR(kapanisOf(d).kapanisGunu)})` : "Açık"}</td>
                <td style={{ padding: "8px 12px" }} onClick={e => e.stopPropagation()}>
                  <input type="checkbox" aria-label={`${donemAdi(d)} karşılaştır`} checked={karsilastir.includes(String(d.id))} onChange={() => setKarsilastir(k => karsilastirmaSec(k, d.id))} />
                </td>
              </tr>))}
            </tbody>
          </table>)}
      </KartBolum>

      {karsilastir.length > 0 && (
        <KartBolum title="Karşılaştırma" testId="karsilastirma">
          <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr><th />{karsilastir.map(id => { const d = donemler.find(x => String(x.id) === id); return <th key={id} style={{ padding: "4px 14px", textAlign: "right" }}>{d ? donemAdi(d) : "—"}</th>; })}</tr></thead>
            <tbody>{[["karK", "Kâr"], ["matrahK", "Matrah"], ["odenecekK", "Ödenecek vergi"]].map(([k, ad]) => (
              <tr key={k} data-testid={`karsilastirma-${k}`}><td style={{ padding: "4px 14px 4px 0", color: "var(--n500, #64748b)" }}>{ad}</td>
                {karsilastir.map(id => { const d = donemler.find(x => String(x.id) === id); const o = ozetOf(hesap(d)); return <td key={id} style={{ padding: "4px 14px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{trKurus(o[k])}</td>; })}
              </tr>))}</tbody>
          </table>
        </KartBolum>
      )}

      {secili && (
        <div data-testid="donem-detayi">
          {lockConflict && <UyariSeridi aile="uyari" testId="donem-kilitli">{`${lockConflict.lockedBy || "Başka bir kullanıcı"} bu dönemi düzenliyor; dönem salt okunur gösteriliyor.`}</UyariSeridi>}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            <h3 style={{ margin: 0, fontSize: 16, flex: 1 }} data-testid="donem-basligi">{donemAdi(secili)} · {DONEM_TURU_ADLARI[secili.tur]}</h3>
            <span data-testid="donem-kimligi" style={{ fontSize: 12.5, color: "var(--n600, #475569)" }}>{h.kimlik.turAdi ? `Şirket türü: ${h.kimlik.turAdi}` : ""}</span>
            {/* Spec 0176 R6, R14 (Karar 26): başlık kabı yerinde; düğme kümesi eylem satırıdır; düzenle ve sil simge (Karar 35, TY). */}
            <IslemDugmeleri sinif="eylem" testId="donem-eylemleri">
            <KarVergiRaporuDugmesi donem={secili} hesap={h} factory={factory} bugun={bugun} />
            {yazabilir && !kap && <Btn small variant="ghost" title="Düzenle" aria-label="Dönemi düzenle" onClick={() => { setForm({ id: secili.id, tur: secili.tur, baslangicAy: secili.baslangicAy, bitisAy: secili.bitisAy, ad: secili.ad || "", geciciYil: Number(String(secili.bitisAy).slice(0, 4)) || Number(String(bugun).slice(0, 4)) }); /* Karar 36: numara boş açılır */ setFormHata(null); }}><Icon name="edit" size={13} /></Btn>}
            {yazabilir && !kap && <Btn small testId="donem-kapat" disabled={!!kapatNedeni} title={kapatNedeni || ""} onClick={() => setKapatOnay(true)}><Icon name="lock" size={13} /> Dönemi Kapat</Btn>}
            {yazabilir && kap && <Btn small variant="ghost" testId="donem-ac" disabled={donemOdemeliMi(giderler, secili.id)} title={donemOdemeliMi(giderler, secili.id) ? VERGI_METIN.yenidenAcmaYok : undefined} onClick={() => setAcOnay(true)}>Yeniden Aç</Btn>}
            {yazabilir && <Btn small variant="danger" aria-label="Dönemi sil" title="Sil" onClick={() => setSilOnay(true)}><Icon name="trash" size={13} /></Btn>}
            </IslemDugmeleri>
          </div>
          {kapatNedeni && yazabilir && <div data-testid="kapatma-nedeni"><Ipucu>{kapatNedeni}</Ipucu></div>}
          {yazabilir && kap && donemOdemeliMi(giderler, secili.id) && <div data-testid="yeniden-acma-nedeni"><Ipucu>{VERGI_METIN.yenidenAcmaYok}</Ipucu></div>}
          {bag && <div data-testid="yillik-bagi"><Ipucu>{`Bu geçici dönem "${donemAdi(bag)}" yıllık dönemine aittir.`}</Ipucu></div>}
          {secili.tur === DONEM_TURU.GECICI && !bag && <div data-testid="yillik-bagi-yok"><Ipucu>Bu geçici dönemi kapsayan yıllık dönem yok.</Ipucu></div>}
          {h.kimlik.ikiKimlik && <UyariSeridi aile="uyari" testId="iki-kimlik">{KZ_METIN.ikiKimlik}</UyariSeridi>}
          {h.turYok ? (
            <UyariSeridi aile="uyari" testId="tur-yok">{KZ_METIN.turYok}</UyariSeridi>
          ) : (
            <>
              {kap && <UyariSeridi aile="bilgi" testId="donmus-serit">{`Dönem ${fmtTR(kap.kapanisGunu)} tarihinde kapandı; rakamlar donmuş.`}</UyariSeridi>}
              {kap && h.sapma.length > 0 && <UyariSeridi aile="uyari" testId="sapma-uyarisi">{KZ_METIN.sapma} {h.sapma.map(s => `${s.ad}: ${trKurus(s.donmusK)} → ${trKurus(s.canliK)}`).join(" · ")}</UyariSeridi>}
              <KarZararTablosu donem={secili} hesap={h} duzenlenebilir={duzenlenebilir} girdiYaz={girdiYaz} />
              <VergiBlogu donem={secili} hesap={h} duzenlenebilir={duzenlenebilir} girdiYaz={girdiYaz} odeme={vergiOdeme} odemePasifNeden={odemePasifNeden} onOde={setOdemeTaksit} />
            </>
          )}
        </div>
      )}

      {form && (
        <Modal title={form.id == null ? "Yeni Vergi Dönemi" : "Dönemi Düzenle"} onClose={() => setForm(null)}
          footer={<><Btn variant="ghost" onClick={() => setForm(null)}>Vazgeç</Btn><Btn onClick={formKaydet} testId="donem-kaydet"><Icon name="check" size={14} /> Kaydet</Btn></>}>
          <Field label="Dönem türü">
            <Segment kip="radyo" ariaLabel="Dönem türü" value={form.tur} onChange={v => setForm(p => geciciSecimUygula(p, { tur: v }))}
              options={DONEM_TURLERI.map(t => ({ value: t, label: DONEM_TURU_ADLARI[t] }))} />
            <HataMetni>{formHata?.tur}</HataMetni>
          </Field>
          {form.tur === DONEM_TURU.GECICI && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} data-testid="gecici-oneri">
              {/* Spec 0175 R14–R18: yıl ve dönem numarası aralığı önerir; ikisi de kayda yazılmaz (R14/2). */}
              <Field label="Yıl">
                <Select aria-label="Yıl" value={form.geciciYil ?? ""} onChange={e => { const y = Number(e.target.value); setForm(p => geciciSecimUygula(p, { geciciYil: y })); }}>
                  {geciciYilSecenekleri(bugun).map(y => <option key={y} value={y}>{y}</option>)}
                </Select>
              </Field>
              <Field label="Dönem">
                <Select aria-label="Dönem" value={form.geciciNo ?? ""} onChange={e => { const n = e.target.value ? Number(e.target.value) : undefined; setForm(p => (n ? geciciSecimUygula(p, { geciciNo: n }) : (({ geciciNo: _n, ...r }) => r)(p))); }}>
                  <option value="">Seçin…</option>
                  {GECICI_DONEM_ADLARI.map((ad, i) => <option key={ad} value={i + 1}>{ad}</option>)}
                </Select>
                {form.geciciNo === 4 && <div data-testid="dorduncu-donem-ipucu"><Ipucu>{DORDUNCU_DONEM_IPUCU}</Ipucu></div>}
              </Field>
            </div>)}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {/* Spec 0173 R10, R9/3, R9/6: ay seçiciyle; etiket bağlı ve erişilebilir ad; bileşenin `null`'u form durumunda "" (bosForm tipi). */}
            <Field label="Başlangıç ayı"><AyInput ariaLabel="Başlangıç ayı" value={form.baslangicAy} onChange={v => setForm(p => ({ ...p, baslangicAy: v || "" }))} /><HataMetni>{formHata?.baslangicAy}</HataMetni></Field>
            <Field label="Bitiş ayı"><AyInput ariaLabel="Bitiş ayı" value={form.bitisAy} onChange={v => setForm(p => ({ ...p, bitisAy: v || "" }))} /><HataMetni>{formHata?.bitisAy}</HataMetni>
              {geciciCeyrekUyarisi(form) && <div data-testid="ceyrek-uyarisi"><Ipucu>{geciciCeyrekUyarisi(form)}</Ipucu></div>}</Field>
          </div>
          <Field label="Dönem adı (isteğe bağlı)"><Input value={form.ad} onChange={e => setForm(p => ({ ...p, ad: e.target.value }))} placeholder={donemAdi({ ...form, ad: "" })} /><HataMetni>{formHata?.ad}</HataMetni></Field>
        </Modal>
      )}
      {kapatOnay && <ConfirmDialog title="Dönem kapatılsın mı?" icon="lock" confirmIcon="lock" confirmLabel="Evet, Kapat" confirmVariant="primary"
        message={KAPATMA_ONAYI(h?.tablo?.kapsam, vergisizKapatilabilirMi(h) ? h?.vergiNeden : null)} onConfirm={kapat} onCancel={() => setKapatOnay(false)} />}
      {odemeTaksit && secili && kapanisOf(secili) && (
        <VergiOdemePenceresi donem={secili} taksit={odemeTaksit} adet={kapanisOf(secili).taksitler.length} kalanK={taksitDurumu(vergiOdeme, secili.id, odemeTaksit).kalanK}
          turler={giderTurleri} turMap={turMap} hesaplar={kasaHesaplari || []} hareketler={hesapHareketleri} giderler={giderler} sonTurId={sonTurId} bugun={bugun}
          yururlukAy={appSettings?.giderAyarlari?.yururlukAy || null} onKaydet={vergiOdemeKaydet} onClose={() => setOdemeTaksit(null)} />)}
      {acOnay && <ConfirmDialog title="Dönem yeniden açılsın mı?" icon="lock" confirmIcon="check" confirmLabel="Evet, Aç" confirmVariant="primary"
        message="Donmuş rakamlar düşer; dönem güncel ayar ve veriyle yeniden hesaplanır." onConfirm={yenidenAc} onCancel={() => setAcOnay(false)} />}
      {silOnay && <ConfirmDialog message={`"${donemAdi(secili)}" çöp kutusuna taşınacak.`} onConfirm={sil} onCancel={() => setSilOnay(false)} />}
    </div>
  );
};
