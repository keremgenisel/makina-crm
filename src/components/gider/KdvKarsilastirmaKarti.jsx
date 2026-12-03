import { tl2 } from "./GiderAlanlari";
import { KartBolum } from "../tasarim";
import { KKEG_ETIKETI, KKEG_KISA } from "../../lib/gider";
import { SATIS_TEVKIFAT_KART_ETIKETI, SATIS_TEVKIFAT_KART_NOTU } from "../../lib/satisTevkifat";
import { IHRAC_KART_ETIKETI, IHRAC_KART_NOTU } from "../../lib/ihracKayitli";
import { ISTISNA_KART_ETIKETI, ISTISNA_KART_NOTU, ISTISNA_IADE_NOTU } from "../../lib/kdvIstisnasi";

// Spec 0075 R28 (AC-31): KDV2 bilgi satırının açıklaması; farka eklenmediği ve nereden ödendiği yazılı (çift sayım okunmasın).
export const TEVKIFAT_KDV2_NOTU = "Bilgi: farka eklenmez. Bu tutar tevkifatlı gider kalemlerinin vergi dairesi bölümünden ödenir.";

// KDV Karşılaştırması kartı (spec 0001 R9, AC-14/15/29/38, plan K1/K10/K15). Sunumdan ibarettir:
// rakamlar kdvKarsilastir'dan gelir. Kart yalnız gider yetkisiyle çizilir (AC-30); tam ay olmayan
// aralıkta GİZLENMEZ, nedenini aralığı anarak yazar (AC-38). Mevcut "Ödenmesi Muhtemel KDV" kartı
// ayrı kalır, anlamı değişmez (K10).
// Spec 0076 R24, R25, R28 (plan Q6): kısıtlı (binek araç) kalemlerin bilgi rakamları. Yalnız Giderler `kisitli` verir; Finans
// vermez. Dönem toplamıdır, aya bağlı değildir: tam ay olmayan aralıkta da çizilir. KKEG gider toplamına eklenmez.
export const KISIT_KDV_KART_NOTU = "Bilgi: farka ve gider toplamına eklenmez. KKEG muhasebeciye verilir; indirilemeyen KDV gider tutarının içindedir.";
const KisitBilgi = ({ kisitli, para }) => (
  <div data-testid="kisit-kdv-bilgi" style={{ marginTop: 10 }}>
    {[["İndirilemeyen KDV (kısıtlı giderler)", kisitli.indirilemeyenKdv], [`${KKEG_ETIKETI} · matrah`, kisitli.kkegMatrah], [`${KKEG_KISA} · KDV`, kisitli.kkegKdv], [`${KKEG_KISA} · toplam`, kisitli.kkegToplam]].map(([a, b]) => (
      <div key={a} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, padding: "7px 0", borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
        <span style={{ color: "var(--n600, #475569)" }}>{a}</span><b style={{ fontVariantNumeric: "tabular-nums" }}>{para(b)}</b>
      </div>
    ))}
    <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 4 }}>{KISIT_KDV_KART_NOTU}</div>
  </div>
);
export const KdvKarsilastirmaKarti = ({ durum = "tamam", sonuc, aralikEtiketi = "", kaynak = "", style, gizle = false, kisitli = null, katlanir = false }) => {
  // Finans ekranı tutarları "Göster"e basılana kadar gizler; kart da aynı kurala uyar.
  const para = (v) => (gizle ? "———" : tl2(v));
  if (durum !== "tamam") {
    const metin = durum === "oncesi"
      ? `Seçili dönem (${aralikEtiketi}) gider takibinin yürürlük ayından önce. Gider verisi girilmemiş, karşılaştırma yapılamıyor.`
      : `KDV karşılaştırması ay bazlı yapılır. Seçili aralık (${aralikEtiketi}) tam ayları kapsamıyor. Tam bir ay seçin.`;
    // Spec 0081 R4/2: "karşılaştırma yapılamıyor" kartı `katlanir` gelse de katlanmaz (iki satırlık açıklama; katlama
    // bilgi değil engel olur). Katlama yalnız aşağıdaki normal dalda.
    return (
      <KartBolum varyant="kart" baslikStili="baslik" title="KDV Karşılaştırması" altBaslik={kaynak} style={style} testId="kdv-karsilastirma">
        <div style={{ border: "1.5px dashed var(--n300, #cbd5e1)", borderRadius: 10, padding: "18px 14px", textAlign: "center", fontSize: 13, color: "var(--n600, #475569)", lineHeight: 1.55, background: "var(--n100, #f8fafc)" }}>
          <div style={{ fontWeight: 700, color: "var(--n900, #0f172a)", marginBottom: 4 }}>Bu aralık için karşılaştırma yapılamıyor</div>
          {metin}
        </div>
        {kisitli && <KisitBilgi kisitli={kisitli} para={para} />}
      </KartBolum>
    );
  }
  const satir = (a, b) => (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "7px 0", borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
      <span style={{ color: "var(--n600, #475569)" }}>{a}</span><b style={{ fontVariantNumeric: "tabular-nums" }}>{b}</b>
    </div>
  );
  const devreden = sonuc.devreden > 0;
  return (
    <KartBolum varyant="kart" baslikStili="baslik" collapsible={katlanir} title="KDV Karşılaştırması" altBaslik={kaynak} style={style} testId="kdv-karsilastirma">
      {satir("Satışlardan hesaplanan KDV (TL)", para(sonuc.hesaplananTL))}
      {satir("Giderlerden indirilecek KDV", `− ${para(sonuc.indirilecek)}`)}
      <div style={{ marginTop: 10, background: devreden ? "var(--grnBg, #f0fdf4)" : "var(--ambBg3, #fff7ed)", border: `1px solid ${devreden ? "var(--grnBr, #bbf7d0)" : "var(--ambBr3, #fed7aa)"}`, borderRadius: 10, padding: "12px 14px" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: devreden ? "var(--grn700, #15803d)" : "var(--orTx, #c2410c)" }}>{devreden ? "Sonraki döneme devreden KDV" : "Ödenecek KDV farkı"}</div>
        <div style={{ fontSize: 24, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "var(--n900, #0f172a)" }}>{para(devreden ? sonuc.devreden : sonuc.odenecek)}</div>
      </div>
      {sonuc.tevkifatKdv2 > 0 && (
        <div data-testid="kdv2-bilgi" style={{ marginTop: 10 }}>
          {satir("Tevkifatla beyan edilecek KDV (KDV2)", para(sonuc.tevkifatKdv2))}
          <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 4 }}>{TEVKIFAT_KDV2_NOTU}</div>
        </div>
      )}
      {/* Spec 0079 R31: tevkifatlı SATIŞTA alıcının beyan edeceği KDV; gider tarafının KDV2 satırının tersidir, metni ayrıdır. */}
      {sonuc.satisTevkifatAlici > 0 && (
        <div data-testid="satis-tevkifat-bilgi" style={{ marginTop: 10 }}>
          {satir(SATIS_TEVKIFAT_KART_ETIKETI, para(sonuc.satisTevkifatAlici))}
          <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 4 }}>{SATIS_TEVKIFAT_KART_NOTU}</div>
        </div>
      )}
      {/* Spec 0114 R18, R18/2: ihraç kayıtlı teslimde ertelenen KDV (TL); 0079'un satırının komşusu, metni ayrı, farka girmez. */}
      {sonuc.ertelenenKdv > 0 && (
        <div data-testid="ihrac-kayitli-kart-bilgi" style={{ marginTop: 10 }}>
          {satir(IHRAC_KART_ETIKETI, para(sonuc.ertelenenKdv))}
          <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 4 }}>{IHRAC_KART_NOTU}</div>
        </div>
      )}
      {/* Spec 0164 R15, R15/2, R16: KDV istisnalı teslimlerin matrahı (TL, bilgi, farka girmez); fark eksiye düştüyse iade notu. */}
      {sonuc.istisnaMatrahi > 0 && (
        <div data-testid="kdv-istisnali-kart-bilgi" style={{ marginTop: 10 }}>
          {satir(ISTISNA_KART_ETIKETI, para(sonuc.istisnaMatrahi))}
          <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 4 }}>{ISTISNA_KART_NOTU}</div>
          {sonuc.devreden > 0 && <div data-testid="kdv-istisnali-iade" style={{ fontSize: 11.5, color: "var(--n600, #475569)", marginTop: 4 }}>{ISTISNA_IADE_NOTU}</div>}
        </div>
      )}
      {kisitli && <KisitBilgi kisitli={kisitli} para={para} />}
      {sonuc.haricTutarlar.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 12, color: "var(--n600, #475569)", background: "var(--n100, #f8fafc)", border: "1px dashed var(--n300, #cbd5e1)", borderRadius: 8, padding: "8px 10px" }}>
          Karşılaştırmaya dahil edilmeyen hesaplanan KDV: <b>{gizle ? "———" : sonuc.haricTutarlar.map(h => `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(h.tutar)} ${h.para}`).join(", ")}</b>
        </div>
      )}
      <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 8, lineHeight: 1.5 }}>İndirilecek KDV, kalemin ödenip ödenmediğinden bağımsız olarak gider tarihine göre sayılır.</div>
    </KartBolum>
  );
};
