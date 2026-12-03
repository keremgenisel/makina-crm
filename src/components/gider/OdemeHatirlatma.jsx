import { useState } from "react";
import { fmtTR } from "../../lib/utils";
import { gunFarkiMetni } from "../../lib/odemeHatirlatma";
import { Btn, Icon, Modal, Pagination } from "../ui";
import { usePagination } from "../../hooks/usePagination";
import { tl2, hedefAdi } from "./GiderAlanlari";
import { DAVRANIS, HEDEF, kalemDovizMetni } from "../../lib/gider";
import { VERGI_KART_ETIKETI } from "../../lib/vergiHatirlatma";
import { TEMETTU_KART_ETIKETI, TEMETTU_SUZGEC_IBARESI } from "../../lib/temettuHatirlatma";
import { trKurus, KZ_METIN } from "../../lib/karVergi";
import { KAPSAM_KART_ALT_METNI, kapsamSayiEtiketi, kapsamBolumBasligi, KAPSAM_SUZGEC_IBARESI, kapsamBosEki, KAPSAM_BITIS_ESIK_VARSAYILAN } from "../../lib/giderKapsami";

// Ödeme hatırlatıcısı arayüzü (spec 0003 R2–R4, R6, R9). Sessizdir: ses, açılışta pencere, bildirim yok.
// Rakamlar odemeHatirlatmalari'ndan gelir; bu dosya yalnız gösterir.

// Spec 0092 R25, R25/2, C10: kapsam bitişi ayrı saf fonksiyondan (giderKapsami.kapsamHatirlatmalari); kart iki sonucu birlikte alır.
const BOS_KAPSAM = { satirlar: [], sayi: 0, esikGun: KAPSAM_BITIS_ESIK_VARSAYILAN };

// Anasayfa kartı: StatCard görsel dili, üç ayrı sayı (R2, AC-25; plan H2; spec 0092 R25/2: üçüncüsü sıfırken de çizilir).
// Spec 0167 R29/2, Karar 41: dördüncü sayı yalnız `vergi` verilince (Kâr ve Vergi yetkisi); verilmezse kart bugünkü üç sayıdır.
export const OdemeHatirlatmaKarti = ({ sonuc, kapsam = BOS_KAPSAM, vergi = null, temettu = null, onClick }) => (
  <div onClick={onClick} data-testid="odeme-hatirlatma-karti" className="stat-card stat-card--clickable"
    style={{ borderLeft: "4px solid var(--red600, #dc2626)", display: "flex", alignItems: "center", gap: 28, flexWrap: "wrap" }}>
    <div style={{ minWidth: 180 }}>
      <div style={{ fontSize: 13, color: "var(--n500, #64748b)", fontWeight: 500 }}>Gider Ödemeleri</div>
      <div style={{ fontSize: 12, color: "var(--n400, #94a3b8)", marginTop: 4 }}>{KAPSAM_KART_ALT_METNI}</div>
    </div>
    <div data-testid="hatirlatma-gecmis-sayi">
      <div style={{ fontSize: 26, fontWeight: 700, color: sonuc.sayilar.gecmis ? "var(--red700, #b91c1c)" : "var(--n900, #0f172a)" }}>{sonuc.sayilar.gecmis}</div>
      <div style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>Vadesi geçmiş</div>
    </div>
    <div data-testid="hatirlatma-yaklasan-sayi">
      <div style={{ fontSize: 26, fontWeight: 700, color: sonuc.sayilar.yaklasan ? "var(--amb700, #b45309)" : "var(--n900, #0f172a)" }}>{sonuc.sayilar.yaklasan}</div>
      <div style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>Yaklaşan ({sonuc.esikGun} gün içinde)</div>
    </div>
    <div data-testid="hatirlatma-kapsam-sayi">
      <div style={{ fontSize: 26, fontWeight: 700, color: kapsam.sayi ? "var(--blu700)" : "var(--n900, #0f172a)" }}>{kapsam.sayi}</div>
      <div style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>{kapsamSayiEtiketi(kapsam.esikGun)}</div>
    </div>
    {vergi && <div data-testid="hatirlatma-vergi-sayi">
      <div style={{ fontSize: 26, fontWeight: 700, color: vergi.gecmis.length ? "var(--red700, #b91c1c)" : vergi.sayi ? "var(--amb700, #b45309)" : "var(--n900, #0f172a)" }}>{vergi.sayi}</div>
      <div style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>{VERGI_KART_ETIKETI}</div>
    </div>}
    {temettu && <div data-testid="hatirlatma-temettu-sayi">
      <div style={{ fontSize: 26, fontWeight: 700, color: temettu.gecmis.length ? "var(--red700, #b91c1c)" : temettu.sayi ? "var(--amb700, #b45309)" : "var(--n900, #0f172a)" }}>{temettu.sayi}</div>
      <div style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>{TEMETTU_KART_ETIKETI}</div>
    </div>}
  </div>
);

// Spec 0167 R29/2 (AC-61): dördüncü bölüm, vergi taksitleri (kapanmış dönemlerin donmuş taksitleri, Karar 45). İşaret Kâr ve
// Vergi ekranında konur; pencere yalnız listeler.
// Spec 0168 R16/2 (AC-37): beşinci bölüm, ödenmemiş temettü stopajları (Kasa yetkisiyle).
const TemettuBolumu = ({ temettu }) => {
  const satirlar = [...temettu.gecmis, ...temettu.yaklasan];
  if (!satirlar.length) return null;
  return (
    <div data-testid="hatirlatma-bolum-temettu" style={{ background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 10, marginBottom: 14, overflow: "hidden" }}>
      <div style={{ padding: "9px 12px 2px", fontSize: 12.5, fontWeight: 800, color: "var(--n700, #334155)", textTransform: "uppercase", letterSpacing: .5 }}>Temettü stopajı ({satirlar.length})</div>
      <div data-testid="temettu-suzgec-ibaresi" style={{ padding: "0 12px 6px", fontSize: 11.5, color: "var(--n600, #475569)" }}>{TEMETTU_SUZGEC_IBARESI}</div>
      <div style={{ background: "var(--surface, #ffffff)" }}>
        {satirlar.map(o => (
          <div key={o.id} data-testid="hatirlatma-temettu-satiri" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) 130px 120px 110px", gap: 10, padding: "8px 12px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
            <b>{o.aciklama}{o.ortakAd ? ` · ${o.ortakAd}` : ""}</b>
            <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{trKurus(o.tutarK)}</b>
            <span>Vade {fmtTR(o.vade)}</span>
            <span style={{ fontWeight: 700, color: o.gunFarki < 0 ? "var(--red700, #b91c1c)" : "var(--amb700, #b45309)" }}>{gunFarkiMetni(o.gunFarki)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
const VergiBolumu = ({ vergi }) => {
  const satirlar = [...vergi.gecmis, ...vergi.yaklasan];
  if (!satirlar.length) return null;
  return (
    <div data-testid="hatirlatma-bolum-vergi" style={{ background: "var(--n100, #f8fafc)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 10, marginBottom: 14, overflow: "hidden" }}>
      <div style={{ padding: "9px 12px 2px", fontSize: 12.5, fontWeight: 800, color: "var(--n700, #334155)", textTransform: "uppercase", letterSpacing: .5 }}>Vergi taksitleri ({satirlar.length})</div>
      <div data-testid="vergi-suzgec-ibaresi" style={{ padding: "0 12px 6px", fontSize: 11.5, color: "var(--n600, #475569)" }}>{KZ_METIN.hatirlatmaIbaresi}</div>
      <div style={{ background: "var(--surface, #ffffff)" }}>
        {satirlar.map(o => (
          <div key={`${o.donemId}-${o.taksitId}`} data-testid="hatirlatma-vergi-satiri" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) 130px 120px 110px", gap: 10, padding: "8px 12px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
            <b>{o.donemAd} · {o.sira}/{o.adet}. taksit</b>
            <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{trKurus(o.tutarK)}</b>
            <span>Vade {fmtTR(o.vade)}</span>
            <span style={{ fontWeight: 700, color: o.gunFarki < 0 ? "var(--red700, #b91c1c)" : "var(--amb700, #b45309)" }}>{gunFarkiMetni(o.gunFarki)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

// Spec 0092 R25, R30, R31, R33/2, R34: üçüncü bölüm. Satır: tür, açıklama ya da tedarikçi, kapsam aralığı, bitişe kalan (ya da
// geçen) gün ve gider tutarı (kalem listesinin "Tutar" sütunu). Eylem düğmesi yok; personel ve SGK hiç gelmez (R29).
const ayMetni = (ay) => `${ay.slice(5, 7)}.${ay.slice(0, 4)}`;
const kapsamIzgara = { display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) 130px 160px 110px", gap: 10, alignItems: "center" };
const KapsamBolumu = ({ kapsam }) => {
  const { page, setPage, paged, perPage } = usePagination(kapsam.satirlar, 5);
  if (!kapsam.satirlar.length) return null;
  return (
    <div data-testid="hatirlatma-bolum-kapsam" style={{ background: "var(--bluBg, #eff6ff)", border: "1px solid var(--bluBr, #bfdbfe)", borderRadius: 10, marginBottom: 14, overflow: "hidden" }}>
      <div style={{ padding: "9px 12px 2px", fontSize: 12.5, fontWeight: 800, color: "var(--blu700)", textTransform: "uppercase", letterSpacing: .5 }}>{kapsamBolumBasligi(kapsam.sayi, kapsam.esikGun)}</div>
      <div data-testid="kapsam-suzgec-ibaresi" style={{ padding: "0 12px 6px", fontSize: 11.5, color: "var(--n600, #475569)" }}>{KAPSAM_SUZGEC_IBARESI}</div>
      <div style={{ ...kapsamIzgara, padding: "0 12px 6px", fontSize: 11, color: "var(--n500, #64748b)", fontWeight: 700 }}>
        <span>Gider</span><span style={{ textAlign: "right" }}>Tutar</span><span>Kapsam</span><span>Gün</span>
      </div>
      <div style={{ background: "var(--surface, #ffffff)" }}>
        {paged.map(o => (
          <div key={o.anahtar} data-testid="hatirlatma-kapsam-satiri" style={{ ...kapsamIzgara, padding: "8px 12px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
            <div style={{ minWidth: 0 }}>
              <b>{o.turAd}</b>
              {(o.aciklama || o.tedarikci) && <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.aciklama || o.tedarikci}</div>}
            </div>
            <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{tl2(o.tutar)}</b>
            <span>{o.aySayisi} ay · {ayMetni(o.ilkAy)} – {ayMetni(o.sonAy)}<br /><span style={{ fontSize: 11, color: "var(--n500, #64748b)" }}>Bitiş {fmtTR(o.bitis)}</span></span>
            <span style={{ fontWeight: 700, color: "var(--blu700)" }}>{gunFarkiMetni(o.gunFarki)}</span>
          </div>
        ))}
      </div>
      <div style={{ background: "var(--surface, #ffffff)" }}><Pagination total={kapsam.satirlar.length} page={page} setPage={setPage} perPage={perPage} /></div>
    </div>
  );
};

const renk = { gecmis: ["var(--redBg, #fef2f2)", "var(--redBr, #fecaca)", "var(--red700, #b91c1c)"], yaklasan: ["var(--ambBg, #fffbeb)", "var(--ambBr, #fde68a)", "var(--amb700, #b45309)"] };
const izgara = { display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) 130px 140px 110px 90px", gap: 10, alignItems: "center" };

const KalemSatiri = ({ o, bolum, odendiYetkisi, onOdendi, girinti = false }) => (
  <div data-testid="hatirlatma-satiri" style={{ ...izgara, padding: "8px 12px", paddingLeft: girinti ? 28 : 12, fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
    <div style={{ minWidth: 0 }}>
      <b>{o.taraf}</b>
      {!o.personel && (o.kalem.aciklama || o.taksit) && <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {[o.kalem.aciklama, o.taksit && `Taksit ${o.taksit.odenen + 1}/${o.taksit.toplam}`].filter(Boolean).join(" · ")}</div>}
      {/* Spec 0042 R12: personelin hedef kırılımı yalnız personel satırı açılınca (alt satırda) görünür. */}
      {o.personel && (o.hedefler || []).length > 1 && <div data-testid="hatirlatma-hedef-kirilimi" style={{ fontSize: 11.5, color: "var(--n500, #64748b)" }}>
        {o.hedefler.map(h => `${hedefAdi(h.hedef, DAVRANIS.PERSONEL, true)} ${tl2(h.odenecek)}`).join(" · ")}</div>}
    </div>
    {/* Spec 0153 R8, R22/2 (AC-57): döviz kalemin ANA hedefi kalemin para biriminde, altında lira (toplamlar lira kalır). */}
    <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{!o.personel && o.hedef === HEDEF.ANA && kalemDovizMetni(o.kalem, o.odenecekK)
      ? <><span data-testid="hatirlatma-doviz-tutari">{kalemDovizMetni(o.kalem, o.odenecekK)}</span><div style={{ fontSize: 11, fontWeight: 400, color: "var(--n500, #64748b)" }}>{tl2(o.odenecek)}</div></> : tl2(o.odenecek)}</b>
    <span><span style={{ fontSize: 11, color: "var(--n500, #64748b)" }}>{o.vadeEtiketi}</span><br />{fmtTR(o.vade)}</span>
    <span style={{ fontWeight: 700, color: renk[bolum][2] }}>{gunFarkiMetni(o.gunFarki)}</span>
    <span style={{ textAlign: "right" }}>{odendiYetkisi && <Btn small variant="ghost" onClick={() => onOdendi(o.kalem, o.hedef)} title={o.taksit ? "Bu taksit için ödeme kaydet" : "Ödeme kaydet"}><Icon name="check" size={12} /> Ödendi</Btn>}</span>
  </div>
);

const Bolum = ({ baslik, bolum, satirlar, odendiYetkisi, onOdendi }) => {
  const [acik, setAcik] = useState({});
  // Spec 0062 R9, R24, R31, R32: bölüm başına ayrı sayfa (5); personel grup satırı tek satır, açılınca çalışan satırları
  // satır kümesine girer. Bölüm başlığındaki sayı bütün listeden. Aç/kapa sayfayı korur (grup satırı her sayfada olabilir, R28).
  // Spec 0084 R20 (P2): gruplanmış kira stopajı satırı personel emsaliyle açılır; alt satırlar bugünkü "Ödendi" düğmesini taşır.
  const cizim = satirlar.flatMap(s => (s.tur === "personel"
    ? [{ tip: "personel", s }, ...(acik.personel ? s.kalemler.map(o => ({ tip: "cocuk", o })) : [])]
    : s.tur === "stopaj"
      ? [{ tip: "stopaj", s }, ...(acik[s.anahtar] ? s.kalemler.map(o => ({ tip: "cocuk", o })) : [])]
      : [{ tip: "kalem", o: s }]));
  const { page, setPage, paged, perPage } = usePagination(cizim, 5);
  if (!satirlar.length) return null;
  return (
    <div data-testid={`hatirlatma-bolum-${bolum}`} style={{ background: renk[bolum][0], border: `1px solid ${renk[bolum][1]}`, borderRadius: 10, marginBottom: 14, overflow: "hidden" }}>
      <div style={{ padding: "9px 12px", fontSize: 12.5, fontWeight: 800, color: renk[bolum][2], textTransform: "uppercase", letterSpacing: .5 }}>{baslik}</div>
      <div style={{ ...izgara, padding: "0 12px 6px", fontSize: 11, color: "var(--n500, #64748b)", fontWeight: 700 }}>
        <span>Borcun tarafı</span><span style={{ textAlign: "right" }}>Ödenecek tutar</span><span>Vade</span><span>Gün</span><span />
      </div>
      <div style={{ background: "var(--surface, #ffffff)" }}>
        {paged.map(x => x.tip === "personel" ? (() => { const s = x.s; return (
          <div key="personel" data-testid="hatirlatma-personel" style={{ ...izgara, padding: "8px 12px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)", background: "var(--purBg3)" }}>
            <div>
              <b>Çalışanlar · {s.adet} kalem</b>
              <div><button type="button" aria-expanded={!!acik.personel} onClick={() => setAcik(a => ({ ...a, personel: !a.personel }))}
                style={{ background: "none", border: "none", padding: 0, color: "var(--orTx, #c2410c)", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                {acik.personel ? "▾ Çalışanları gizle" : "▸ Çalışanları göster"}</button></div>
            </div>
            <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{tl2(s.odenecek)}</b>
            <span>{fmtTR(s.vade)}</span><span style={{ fontWeight: 700, color: renk[bolum][2] }}>{gunFarkiMetni(s.kalemler[0].gunFarki)}</span><span />
          </div>
        ); })()
          : x.tip === "stopaj" ? (() => { const s = x.s; return (
          <div key={s.anahtar} data-testid="hatirlatma-stopaj" style={{ ...izgara, padding: "8px 12px", fontSize: 13, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
            <div>
              <b>{s.donemAdi} · {s.adet} kalem</b>
              <div style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>{s.taraf}</div>
              <div><button type="button" aria-expanded={!!acik[s.anahtar]} onClick={() => setAcik(a => ({ ...a, [s.anahtar]: !a[s.anahtar] }))}
                style={{ background: "none", border: "none", padding: 0, color: "var(--orTx, #c2410c)", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                {acik[s.anahtar] ? "▾ Kalemleri gizle" : "▸ Kalemleri göster"}</button></div>
            </div>
            <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{tl2(s.odenecek)}</b>
            <span>{fmtTR(s.vade)}</span><span style={{ fontWeight: 700, color: renk[bolum][2] }}>{gunFarkiMetni(s.gunFarki)}</span><span />
          </div>
        ); })()
          // Spec 0074 R20: SGK kalemi normal kalem satırıdır (0070'in toplu kurum satırı kalktı).
          : <KalemSatiri key={x.o.anahtar || x.o.id} o={x.o} bolum={bolum} odendiYetkisi={odendiYetkisi} onOdendi={onOdendi} girinti={x.tip === "cocuk"} />)}
      </div>
      <div style={{ background: "var(--surface, #ffffff)" }}><Pagination total={cizim.length} page={page} setPage={setPage} perPage={perPage} /></div>
    </div>
  );
};

// Liste penceresi (R2–R4, R6; AC-13 boş durum). "Giderlerde Görüntüle" süzgeç açık hâlde Giderler'e götürür.
export const OdemeHatirlatmaPenceresi = ({ sonuc, kapsam = BOS_KAPSAM, vergi = null, temettu = null, odendiYetkisi, onOdendi, onGiderlereGit, onClose }) => {
  // Spec 0092 R32/2: boş durum üç sayıya bakar (spec 0167: vergi verildiyse dördüncüsüne de).
  const bos = sonuc.sayilar.gecmis + sonuc.sayilar.yaklasan + kapsam.sayi + (vergi?.sayi || 0) + (temettu?.sayi || 0) === 0;
  return (
    <Modal wide title="Gider Ödemeleri" onClose={onClose}
      footer={<div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        {onGiderlereGit && <Btn variant="ghost" onClick={onGiderlereGit}>Giderlerde Görüntüle</Btn>}
        <Btn onClick={onClose}>Kapat</Btn>
      </div>}>
      <div style={{ maxHeight: 480, overflowY: "auto" }} data-testid="odeme-hatirlatma-listesi">
        {bos ? (
          <div data-testid="hatirlatma-bos" style={{ textAlign: "center", padding: "28px 12px", color: "var(--n600, #475569)", fontSize: 13 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Hatırlatılacak ödeme yok</div>
            Vadesi geçmiş veya {sonuc.esikGun} gün içinde vadesi gelecek ödenmemiş gider kalemi bulunmuyor.
            <div data-testid="hatirlatma-bos-kapsam">{kapsamBosEki(kapsam.esikGun)}</div>
          </div>
        ) : (
          <>
            <Bolum baslik={`Vadesi geçmiş (${sonuc.sayilar.gecmis})`} bolum="gecmis" satirlar={sonuc.gecmisSatirlar} odendiYetkisi={odendiYetkisi} onOdendi={onOdendi} />
            <Bolum baslik={`Yaklaşan (${sonuc.sayilar.yaklasan}) · ${sonuc.esikGun} gün içinde, bugün dahil`} bolum="yaklasan" satirlar={sonuc.yaklasanSatirlar} odendiYetkisi={odendiYetkisi} onOdendi={onOdendi} />
            <KapsamBolumu kapsam={kapsam} />
            {vergi && <VergiBolumu vergi={vergi} />}
            {temettu && <TemettuBolumu temettu={temettu} />}
          </>
        )}
      </div>
    </Modal>
  );
};
