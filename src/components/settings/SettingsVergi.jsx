import { useState } from "react";
import { Btn, Field, Input, Icon, ConfirmDialog } from "../ui";
import { KartBolum, HataMetni, Ipucu, BosDurum, UyariSeridi, IslemDugmeleri } from "../tasarim";
import { gunMetni } from "../../lib/gecerlilik";
import { vergiTablolari, vergiAyariYaz, tabloDogrula, KURUM_ALANLARI, TEMETTU_STOPAJ_ETIKETI, GECICI_ORAN_ETIKETI, GECICI_ORAN_IPUCU,
  SINIRSIZ_DILIM_UYARISI, sinirsizDilimYokMu } from "../../lib/karVergi";

// Spec 0167 R1–R7 (AC-1–AC-8): Ayarlar › Firma › Vergi Ayarları. Tarihli oran tabloları `appSettings.vergiAyarlari`'na yazılır;
// boşalınca `undefined` (anahtar silinmez, 0091 ve 0161 dersi). Uygulama hazır oran getirmez (R5). Şahıs tarifesi dilim üst sınırı
// ve oranı, kurum (Ltd ve A.Ş. aynı tablo, R3) kazanç türüne göre oranlar ve asgari vergi oranı. Eylem izni yok; kilit `ayar:vergi`.
// Spec 0180 R10 (Karar 17): şahıs tarifesi boşken başlığın altındaki engellemeyen ipucu.
export const BOS_TARIFE_IPUCU = "Şahıs tarifesi girilmedi; dilim eklemek için \"Dilim Ekle\" düğmesini kullanın.";
export const VERGI_AYAR_IPUCU = "Oranlar muhasebeden alınır ve buraya girilir; uygulama hazır oran getirmez. Bir dönem, bitiş ayının son gününde geçerli tabloyu kullanır. Limited ve Anonim şirket aynı kurum oranlarını okur.";
const bosForm = () => ({ haricFrom: null, from: "", sahis: [{ ustSinir: "", oran: "" }], kurum: { genel: "", ihracat: "", uretim: "", asgari: "" }, temettuStopaji: "", geciciOran: "" });
// Spec 0180 R1–R3/2: düzenleme formu yalnız kayıtlı dilimleri çizer (eskiden sona boş satır eklenirdi ve silinince geri geliyor
// sanılırdı); boş satırın tek kaynağı "Dilim Ekle". Yeni tablo formu (`bosForm`) tek boş satırla başlar.
const formOf = (t) => ({ haricFrom: t.from, from: t.from, sahis: t.sahis.map(d => ({ ustSinir: d.ustSinir ?? "", oran: d.oran ?? "" })),
  kurum: Object.fromEntries(KURUM_ALANLARI.map(a => [a.id, t.kurum?.[a.id] ?? ""])), temettuStopaji: t.temettuStopaji ?? "", geciciOran: t.geciciOran ?? "" });
const yuzde = (v) => (v == null || v === "" ? "—" : `%${String(v).replace(".", ",")}`);
const sayiMetni = (v) => (v == null ? "üstü" : new Intl.NumberFormat("tr-TR").format(v));

// Spec 0172 R8/2, R10: eşit sütunlu ızgarada alanın üç öğesi (etiket, kutu, hata) ızgaranın satırlarını paylaşır.
const SATIR_PAYLASIMI = { display: "grid", gridTemplateRows: "subgrid", gridRow: "span 3" };
export const SettingsVergi = ({ appSettings, setAppSettings, flash }) => {
  const tablolar = vergiTablolari(appSettings?.vergiAyarlari);
  const [form, setForm] = useState(null);
  const [hata, setHata] = useState(null);
  const [silinecek, setSilinecek] = useState(null);
  const kaydet = () => {
    const v = tabloDogrula(form, tablolar, form.haricFrom);
    if (v.hata) { setHata(v.hata); return; }
    const yeni = vergiAyariYaz(appSettings?.vergiAyarlari, { haricFrom: form.haricFrom, tablo: v.tablo });
    setAppSettings?.(p => ({ ...(p || {}), vergiAyarlari: yeni }));
    setForm(null); setHata(null);
    flash?.("ok", "Vergi oranı tablosu kaydedildi.");
  };
  const sil = () => {
    const yeni = vergiAyariYaz(appSettings?.vergiAyarlari, { haricFrom: silinecek.from });
    setAppSettings?.(p => ({ ...(p || {}), vergiAyarlari: yeni }));
    setSilinecek(null);
    flash?.("ok", "Vergi oranı tablosu silindi.");
  };
  // Spec 0177 R2, R4, R6: kaldırma yalnız formdaki satırı düşürür; kalan satırların değeri ve formdaki sırası korunur.
  // Triyaj (bulgu 1): hata metinleri satır sırasıyla tutulur; kaldırma sıraları kaydırdığı için eski hatalar temizlenir (yoksa yanlış
  // satırın altında kalırdı). Kayıt yeniden doğrular.
  const dilimKaldir = (i) => { setForm(p => ({ ...p, sahis: p.sahis.filter((_, j) => j !== i) })); setHata(null); };
  const dilim = (i, k, v) => setForm(p => ({ ...p, sahis: p.sahis.map((d, j) => (j === i ? { ...d, [k]: v } : d)) }));
  return (
    <KartBolum title="Vergi Ayarları" icon="vergi" testId="vergi-ayarlari">
      <div data-testid="vergi-ayar-ipucu"><Ipucu>{VERGI_AYAR_IPUCU}</Ipucu></div>
      {tablolar.length === 0 && !form && <BosDurum testId="bos-vergi-tablo" baslik="Oran tablosu girilmedi." metin="Tablo girilmeden vergi hesaplanmaz." />}
      {tablolar.slice().reverse().map(t => (
        <div key={t.from} data-testid="vergi-tablosu" style={{ border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, padding: 12, marginTop: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <strong style={{ flex: 1 }}>{gunMetni(t.from)} tarihinden itibaren</strong>
            {/* Spec 0176 R11, R4/2: kart başlığı eylem satırıdır, metinli kalır; silme tehlike varyantında. */}
            <IslemDugmeleri sinif="eylem">
            <Btn small variant="ghost" aria-label={`${gunMetni(t.from)} tablosunu düzenle`} onClick={() => { setForm(formOf(t)); setHata(null); }} title="Düzenle"><Icon name="edit" size={13} /></Btn>
            <Btn small variant="danger" aria-label={`${gunMetni(t.from)} tablosunu sil`} onClick={() => setSilinecek(t)} title="Sil"><Icon name="trash" size={13} /></Btn>
            </IslemDugmeleri>
          </div>
          <div style={{ fontSize: 12.5, marginTop: 6, color: "var(--n600, #475569)" }}>
            Şahıs tarifesi: {t.sahis.length ? t.sahis.map(d => `${sayiMetni(d.ustSinir)} → ${yuzde(d.oran)}`).join(" · ") : "girilmedi"}
          </div>
          <div style={{ fontSize: 12.5, color: "var(--n600, #475569)" }}>
            Kurum: {KURUM_ALANLARI.map(a => `${a.ad} ${yuzde(t.kurum?.[a.id])}`).join(" · ")}
          </div>
          <div data-testid="vergi-gecici-orani" style={{ fontSize: 12.5, color: "var(--n600, #475569)" }}>{GECICI_ORAN_ETIKETI}: {yuzde(t.geciciOran)}</div>
          <div data-testid="vergi-temettu-orani" style={{ fontSize: 12.5, color: "var(--n600, #475569)" }}>{TEMETTU_STOPAJ_ETIKETI}: {yuzde(t.temettuStopaji)}</div>
        </div>
      ))}
      {form ? (
        <div data-testid="vergi-tablo-formu" style={{ marginTop: 12, padding: 12, border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8 }}>
          <div style={{ maxWidth: 200 }}>
            <Field label="Geçerlilik Başlangıcı">
              <Input type="date" value={form.from} onChange={e => setForm(p => ({ ...p, from: e.target.value }))} />
              <HataMetni>{hata?.from}</HataMetni>
            </Field>
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--n500, #64748b)", margin: "10px 0 6px" }}>ŞAHIS TARİFESİ (gelir vergisi)</div>
          {form.sahis.length === 0 && <div data-testid="vergi-bos-tarife-ipucu"><Ipucu>{BOS_TARIFE_IPUCU}</Ipucu></div>}
          {form.sahis.map((d, i) => (
            // Spec 0177 R1/2 (Karar 34): satır paylaşımı (spec 0172); etiket, kutu ve hata üç satırı paylaşır, kaldırma düğmesi kutunun
            // satırında durur, hata metni çıksa da kutuyla hizası bozulmaz. Düğme sözlüğün satır içi işlem kuralından (Karar 35).
            <div key={i} data-testid="vergi-dilim" style={{ display: "grid", gridTemplateColumns: "200px 140px auto", gridTemplateRows: "auto auto auto", columnGap: 10, rowGap: 0, justifyContent: "start" }}>
              <Field label={`${i + 1}. dilim üst sınırı (TL)`} style={SATIR_PAYLASIMI}>
                <Input value={d.ustSinir} onChange={e => dilim(i, "ustSinir", e.target.value)} placeholder="Son dilimde boş" />
                <HataMetni>{hata?.[`sahis.${i}.ustSinir`]}</HataMetni>
              </Field>
              <Field label={`${i + 1}. dilim oranı (%)`} style={SATIR_PAYLASIMI}>
                <Input value={d.oran} onChange={e => dilim(i, "oran", e.target.value)} />
                <HataMetni>{hata?.[`sahis.${i}.oran`]}</HataMetni>
              </Field>
              <div data-testid="vergi-dilim-kaldir" style={{ gridColumn: 3, gridRow: 2, alignSelf: "center" }}>
                <IslemDugmeleri sinif="form"><Btn small variant="danger" title="Kaldır" aria-label={`${i + 1}. dilimi kaldır`} onClick={() => dilimKaldir(i)}><Icon name="trash" size={12} /></Btn></IslemDugmeleri>
              </div>
            </div>
          ))}
          <HataMetni>{hata?.sahis}</HataMetni>
          {sinirsizDilimYokMu(form.sahis) && <div style={{ margin: "4px 0 8px" }}><UyariSeridi aile="uyari" testId="vergi-sinirsiz-uyari">{SINIRSIZ_DILIM_UYARISI}</UyariSeridi></div>}
          <Btn small variant="ghost" onClick={() => setForm(p => ({ ...p, sahis: [...p.sahis, { ustSinir: "", oran: "" }] }))}><Icon name="plus" size={13} /> Dilim Ekle</Btn>
          {/* Spec 0177 R7–R7/4: geçici vergi oranı kendi alanında; tarifeden türetilmez, hazır oran yok. */}
          <div style={{ width: 240, marginTop: 10 }}>
            <Field label={`${GECICI_ORAN_ETIKETI} (%)`}>
              <Input aria-label={`${GECICI_ORAN_ETIKETI} (%)`} value={form.geciciOran} onChange={e => setForm(p => ({ ...p, geciciOran: e.target.value }))} />
              <HataMetni>{hata?.geciciOran}</HataMetni>
              <div data-testid="vergi-gecici-ipucu"><Ipucu>{GECICI_ORAN_IPUCU}</Ipucu></div>
            </Field>
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--n500, #64748b)", margin: "12px 0 6px" }}>KURUM (Limited ve Anonim şirket)</div>
          {/* Spec 0172 R8, R8/2: satır paylaşımı (subgrid); etiket, kutu ve hata metni ızgaranın üç satırını paylaşır, uzun etiket ya da
              tek alandaki hata kutuyu kaydırmaz. Satır aralığı sıfır: etiket ile kutu arası Field'in kendi boşluğu kalır. */}
          <div data-testid="kurum-oranlari" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", columnGap: 10, rowGap: 0 }}>
            {KURUM_ALANLARI.map(a => (
              <Field key={a.id} label={`${a.ad} (%)`} style={SATIR_PAYLASIMI}>
                <Input value={form.kurum[a.id]} onChange={e => setForm(p => ({ ...p, kurum: { ...p.kurum, [a.id]: e.target.value } }))} />
                <HataMetni>{hata?.[`kurum.${a.id}`]}</HataMetni>
              </Field>
            ))}
          </div>
          {/* Spec 0168 Karar 34: temettü stopajı oranı aynı tarihli tabloda (hazır oran yok). */}
          <div style={{ width: 240, marginTop: 10 }}>
            <Field label={`${TEMETTU_STOPAJ_ETIKETI} (%)`}>
              <Input aria-label={`${TEMETTU_STOPAJ_ETIKETI} (%)`} value={form.temettuStopaji} onChange={e => setForm(p => ({ ...p, temettuStopaji: e.target.value }))} />
              <HataMetni>{hata?.temettuStopaji}</HataMetni>
            </Field>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
            <Btn variant="ghost" onClick={() => { setForm(null); setHata(null); }}>Vazgeç</Btn>
            <Btn onClick={kaydet} testId="vergi-tablo-kaydet"><Icon name="check" size={14} /> Kaydet</Btn>
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 12 }}><Btn variant="ghost" onClick={() => { setForm(bosForm()); setHata(null); }}><Icon name="plus" size={14} /> Oran Tablosu Ekle</Btn></div>
      )}
      {silinecek && <ConfirmDialog title="Oran tablosu silinsin mi?" message={`${gunMetni(silinecek.from)} tablosu silinecek; açık dönemler bir önceki tabloyla (yoksa tablosuz) hesaplanır. Kapanmış dönemlerin donmuş rakamları değişmez.`}
        onConfirm={sil} onCancel={() => setSilinecek(null)} />}
    </KartBolum>
  );
};
