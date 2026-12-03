// Spec 0164: KDV istisnası (yatırım teşvik belgesi, KDV Kanunu 13/d) için form alanı, formun KDV kutusu satırları ve liste rozeti.
// Kapı, doğrulama ve bütün metinler lib/kdvIstisnasi.js'ten (C8); bu dosya yalnız çizer. Alan yalnız "KDV İstisnalı" seçiliyken
// çizilir (AC-22). Belge numarası zorunlu değildir: boşken engellemeyen uyarı `Ipucu` ile (R5/3), 50 karakteri aşınca gerçek hata
// `HataMetni` ile (Karar 32; girdiye maxLength konmaz, yapıştırılan numara sessizce kesilmesin).
import { HataMetni, Ipucu } from "./tasarim";
import { fmtCur, kdvIstisnaliEtkinMi } from "../lib/utils";
import {
  DAYANAK_IBARESI, BELGE_NO_ETIKETI, BELGE_NO_BOS_UYARISI, KALIP_LISTE_NOTU, ISTISNA_OZET_ETIKETLERI,
  belgeNoKirp, belgeNoHatasi, kdvIstisnaRozeti,
} from "../lib/kdvIstisnasi";

// `kalip`: Extra Kalıp formu R19'un notunu da çizer.
export const KdvIstisnasiAlani = ({ form, setForm, saleType, kalip = false }) => {
  if (!kdvIstisnaliEtkinMi(form, saleType)) return null;
  const hata = belgeNoHatasi(form?.tesvikBelgeNo);
  return (
    <div data-testid="kdv-istisnasi-alani" style={{ marginTop: 8, display: "grid", gap: 6 }}>
      <div data-testid="kdv-istisna-dayanak"><Ipucu>{DAYANAK_IBARESI}</Ipucu></div>
      <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 600, color: "var(--n700, #334155)" }}>
        {BELGE_NO_ETIKETI}
        <input className="input" aria-label={BELGE_NO_ETIKETI} value={form?.tesvikBelgeNo ?? ""} style={{ maxWidth: 260 }}
          onChange={e => setForm(p => ({ ...p, tesvikBelgeNo: e.target.value }))} />
      </label>
      {hata && <HataMetni>{hata}</HataMetni>}
      {!hata && !belgeNoKirp(form?.tesvikBelgeNo) && <div data-testid="kdv-istisna-belge-uyari"><Ipucu>{BELGE_NO_BOS_UYARISI}</Ipucu></div>}
      {kalip && <div data-testid="kdv-istisna-kalip-notu"><Ipucu>{KALIP_LISTE_NOTU}</Ipucu></div>}
    </div>
  );
};

// Formun MEVCUT KDV kutusunun içindeki üç satır (yeni kutu açılmaz). `ozet` satisTevkifatOzeti'nin dönüşüdür; KDV her zaman sıfır.
export const KdvIstisnasiOzetSatirlari = ({ ozet, currency = "TRY" }) => {
  if (!ozet?.kdvIstisnali) return null;
  const E = ISTISNA_OZET_ETIKETLERI;
  const satir = (a, b, kalin = false) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, fontWeight: kalin ? 700 : 500, color: "var(--grn800, #065f46)", padding: "2px 0" }}>
      <span>{a}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{b}</span>
    </div>
  );
  return (
    <div data-testid="kdv-istisnasi-ozet" style={{ marginTop: 6, borderTop: "1px dashed var(--grnBr, #bbf7d0)", paddingTop: 6 }}>
      {satir(E.matrah, fmtCur(ozet.matrah, currency))}
      {satir(E.kdv, fmtCur(0, currency))}
      {satir(E.faturaToplami, fmtCur(ozet.faturaToplami, currency), true)}
    </div>
  );
};

// R9, R9/2: liste rozeti (zaman çizelgesinde makina satışı ve Extra Kalıp). Mor aile (pur700 / purBg; yeni token yok).
export const KdvIstisnasiRozeti = ({ belgeNo, blok = false, solBosluk = false }) => {
  const rozet = (
    <span data-testid="kdv-istisnali-rozeti" style={{ marginLeft: solBosluk ? 6 : 0, fontSize: 10.5, fontWeight: 700, borderRadius: 5, padding: "2px 7px", background: "var(--purBg, #f5f3ff)", color: "var(--pur700, #6d28d9)" }}>
      {kdvIstisnaRozeti(belgeNo)}
    </span>
  );
  return blok ? <div style={{ marginTop: 4 }}>{rozet}</div> : rozet;
};
