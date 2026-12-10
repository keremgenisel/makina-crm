import { Btn, Field, Input } from "../ui";
import { KartBolum, HataMetni, Ipucu, UyariSeridi } from "../tasarim";
import { fmtTR } from "../../lib/utils";
import { taksitDurumu, TAKSIT_DURUMU } from "../../lib/vergiTaksit";
import { VERGI_METIN } from "../../lib/vergiOdemesi";
import { MALI_ALANLAR, KAZANC_TURLERI, KZ_METIN, trKurus, tutarGecersizMi, mahsupIbaresi, tekOranIbaresi } from "../../lib/karVergi";
import { VERGI_REJIMI } from "../../lib/firmaKimligi";

// Spec 0167 R21–R30: vergi hesabı ve ödeme planı. Rakamlar motordan (C12); bileşen girdileri ham metin olarak yazar. Matrah elle
// girilince düzeltmeler salt okunur ve ibare (R22/2). KKEG yanında öneri ve çift sayım ipucusu (R15/2). Mahsup önerisi yalnız yıllık
// dönemde (Karar 40). Taksit işareti dönem kaydında ayrı alanda (Karar 39); gider kaydıyla bağ yoktur (R30/2).
const satir = (ad, deger, testId) => (
  <div data-testid={testId} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0", borderBottom: "1px solid var(--n150, #f1f5f9)", fontSize: 13 }}>
    <span style={{ color: "var(--n600, #475569)" }}>{ad}</span><b style={{ fontVariantNumeric: "tabular-nums" }}>{deger}</b>
  </div>
);
// Spec 0172 triyaj: `ek` verilirse hata metniyle birlikte alanın üçüncü öğesindeki tek sarmalayıcıda durur (satır paylaşımında
// üçüncü satır); KKEG önerisi böylece kendi kutusunun altında kalır, öteki sütundaki hata onu aşağı itmez.
const Alan = ({ ad, deger, onChange, disabled, testId, placeholder, style, ek }) => (
  <Field label={ad} style={style}>
    <Input aria-label={ad} value={deger ?? ""} disabled={disabled} placeholder={placeholder} onChange={e => onChange(e.target.value)} data-testid={testId} />
    {ek
      ? <div data-testid="alan-alti">{tutarGecersizMi(deger) && <HataMetni>Tutar sayı olmalı.</HataMetni>}{ek}</div>
      : tutarGecersizMi(deger) && <HataMetni>Tutar sayı olmalı.</HataMetni>}
  </Field>
);

// Spec 0172 R8/2, R10: eşit sütunlu ızgarada alanın üç öğesi (etiket, kutu, hata) ızgaranın satırlarını paylaşır.
const TAKSIT_DURUMU_ADLARI = { [TAKSIT_DURUMU.KISMEN]: "Kısmen ödendi", [TAKSIT_DURUMU.ODENDI]: "Ödendi" };
// Spec 0181 R8/2, AC-36: vade kutusu dolu değeri, yoksa motorun türettiği öneriyi gösterir (öneri kayda yazılmaz; kutu boşaltılınca
// öneri geri gelir, plan turu Karar 2). Önerilen vadenin altında soluk ibare; not (R14, R15/2) metniyle ve görünürlüğüyle motordan,
// salt okunur kullanıcıya da çizilir (R14/2). Ekran tarih aritmetiği ve dönem türü karşılaştırması yazmaz (C2, AC-30, AC-45).
export const VADE_ONERI_IBARESI = "önerilen";
// 2026-12-11 kullanıcı bulgusu: ibare akışta duruyordu, vade hücresini uzatıp kutuyu öteki hücrelerden yukarı itiyordu. İbare artık
// vade öğesinin altına mutlak konumlanır; yeri satırın bütün hücrelerine verilen eşit alt boşluktur (`IBARE_PAYI`), yani her hücre
// aynı yükseklikte ortalanır (ölçüm: scripts/tests/yerlesim-0172.cjs, Electron).
const IBARE_PAYI = 16;
const oneriIbaresi = (t) => t.vadeOnerildi
  ? <div data-testid="vade-onerisi" style={{ position: "absolute", left: 0, top: "100%", marginTop: 1, fontSize: 11, lineHeight: "14px", whiteSpace: "nowrap", color: "var(--n500, #64748b)" }}>{VADE_ONERI_IBARESI}</div>
  : null;
const ibareYeri = (t, taban = 0) => (t.vadeOnerildi ? { paddingBottom: taban + IBARE_PAYI } : null); // taban: hücrenin kendi alt boşluğu
const SATIR_PAYLASIMI = { display: "grid", gridTemplateRows: "subgrid", gridRow: "span 3" };
// Spec 0178 R1, R15, R16, R20: taksit satırında ödenen, kalan ve ödeme tarihleri (tek okuyucudan, `odeme`) ve "Öde" düğmesi;
// düğme açık dönemde ve izin ya da hesap eksikken pasif, nedeni `odemePasifNeden`'de.
export const VergiBlogu = ({ donem, hesap: h, duzenlenebilir, girdiYaz, odeme = null, odemePasifNeden = null, onOde = null }) => {
  const g = donem?.girdiler || {};
  const kap = h.donmus ? h.kapanis : null;
  const yaz = (anahtar, v) => girdiYaz(() => ({ [anahtar]: v }));
  const maliYaz = (id, v) => girdiYaz(x => ({ mali: { ...(x.mali || {}), [id]: v } }));
  const kazancYaz = (id, v) => girdiYaz(x => ({ kazanc: { ...(x.kazanc || {}), [id]: v } }));
  const taksitYaz = (yama) => girdiYaz(x => ({ taksit: { ...(x.taksit || {}), ...yama(x.taksit || {}) } }));
  const rejim = kap ? kap.rejim : h.kimlik.rejim;
  const neden = kap ? kap.vergiNeden : h.vergiNeden;
  const matrahElle = !kap && h.matrah?.elle;
  const taksitler = kap ? kap.taksitler : h.taksit?.taksitler || [];
  const sayi = g.taksit?.sayi ?? "";
  // Spec 0181 triyaj (bulgu 2): sayı alanı boşken önerilen sayıyla çizilen tabloya tutar yazılınca sayı önerisi kapanır (R10a/2);
  // ekranın gördüğü satır sayısı tutarla birlikte kayda yazılır ki tablo tek satıra inip yazılan tutar kaybolmasın.
  const sayiSabitle = (x) => ((x.sayi == null || x.sayi === "") && h.taksit?.oneriSayi > 1 ? { sayi: String(h.taksit.oneriSayi) } : {});

  return (
    <KartBolum title="Vergi Hesabı ve Ödeme Planı" testId="vergi-blogu">
      {!kap && (
        <>
          {/* Spec 0172 R9, R9/2: satır paylaşımı (subgrid); dört alan ızgaranın üç satırını paylaşır (etiket, kutu, kutunun altı). KKEG
              önerisi KKEG alanının üçüncü öğesinde hata metniyle aynı sarmalayıcıda (triyaj: ızgaranın ayrı satırında öteki sütunun hatası
              onu kutusundan uzaklaştırıyordu). Uzun etiket ya da hata metni kutuyu kaydırmaz. */}
          <div data-testid="mali-duzeltmeler" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", columnGap: 10, rowGap: 0 }}>
            {MALI_ALANLAR.map(a => (
              <Alan key={a.id} ad={a.ad} deger={g.mali?.[a.id]} disabled={!duzenlenebilir || matrahElle} onChange={v => maliYaz(a.id, v)} style={SATIR_PAYLASIMI}
                ek={a.id === "kkeg" ? (
                  <div data-testid="kkeg-onerisi" style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 6 }}>
                    Öneri: {trKurus(h.tablo.kkegOneriK)}
                    {duzenlenebilir && !matrahElle && <Btn small variant="ghost" onClick={() => maliYaz("kkeg", (h.tablo.kkegOneriK / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 }))}>Öneriyi kullan</Btn>}
                  </div>) : null} />))}
          </div>
          <div data-testid="kkeg-ipucu"><Ipucu>{KZ_METIN.kkegIpucu}</Ipucu></div>
          {satir("Kârdan türetilen matrah", trKurus(h.matrah.turetilenK), "matrah-turetilen")}
          <div style={{ maxWidth: 260, marginTop: 8 }}>
            <Alan ad="Matrah (elle, muhasebeden)" deger={g.matrahElle} disabled={!duzenlenebilir} onChange={v => yaz("matrahElle", v === "" ? undefined : v)} placeholder="Boşsa türetilen" />
          </div>
          {matrahElle && <div data-testid="matrah-elle-ibaresi"><Ipucu>{KZ_METIN.matrahElle}</Ipucu></div>}
          {rejim === VERGI_REJIMI.KURUM && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 8 }} data-testid="kurum-girdileri">
              {KAZANC_TURLERI.map(t => <Alan key={t.id} ad={`${t.ad} matrahı`} deger={g.kazanc?.[t.id]} disabled={!duzenlenebilir} onChange={v => kazancYaz(t.id, v)} />)}
              <Alan ad="Asgari vergi matrahı" deger={g.asgariMatrah} disabled={!duzenlenebilir} onChange={v => yaz("asgariMatrah", v)} />
            </div>)}
        </>
      )}
      {kap && (
        // Triyaj (bulgu 6): donmuş dönemde matrahın türeyişi salt okunur (kapanış görüntüsünden).
        <div data-testid="donmus-duzeltmeler">
          {MALI_ALANLAR.map(m => satir(m.ad, trKurus(kap.mali?.[m.id] ?? 0), `donmus-mali-${m.id}`))}
          {kap.matrahTuretilenK != null && satir("Kârdan türetilen matrah", trKurus(kap.matrahTuretilenK), "donmus-matrah-turetilen")}
          {kap.matrahElle && <Ipucu>{KZ_METIN.matrahElle}</Ipucu>}
          {kap.kazanc && KAZANC_TURLERI.map(t => satir(`${t.ad} matrahı`, trKurus(kap.kazanc[t.id] ?? 0), `donmus-kazanc-${t.id}`))}
          {kap.kazanc && kap.asgariMatrahK != null && satir("Asgari vergi matrahı", trKurus(kap.asgariMatrahK), "donmus-asgari-matrah")}
        </div>)}
      {satir("Matrah", trKurus(kap ? kap.matrahK : h.matrah.matrahK), "matrah")}
      {neden ? <UyariSeridi aile="uyari" testId="vergi-nedeni">{neden}</UyariSeridi> : (
        <>
          {satir("Hesaplanan vergi", trKurus(kap ? kap.hesaplananK : h.vergi.hesaplananK), "vergi-hesaplanan")}
          {rejim === VERGI_REJIMI.KURUM && ((kap ? kap.asgariK : h.vergi.asgariK) != null
            ? satir("Asgari vergi", trKurus(kap ? kap.asgariK : h.vergi.asgariK), "vergi-asgari")
            : !kap && <div data-testid="asgari-nedeni"><Ipucu>{h.vergi.asgariNeden}</Ipucu></div>)}
          {satir("Uygulanan", (kap ? kap.uygulanan : h.vergi.uygulanan) === "asgari" ? "Asgari vergi" : "Hesaplanan vergi", "vergi-uygulanan")}
          {!kap && h.vergi.tekOran != null && <div data-testid="tek-oran-ibaresi"><Ipucu>{tekOranIbaresi(h.vergi.tekOran)}</Ipucu></div>}
          {!kap && (
            <div style={{ maxWidth: 300, marginTop: 8 }} data-testid="mahsup">
              <Alan ad="Mahsup edilen geçici vergi" deger={g.mahsup} disabled={!duzenlenebilir} onChange={v => yaz("mahsup", v === "" ? undefined : v)}
                placeholder={(h.mahsup.oneriK / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} />
              <div style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: -8 }}>
                {h.mahsup.oneriVar && <span data-testid="mahsup-ibaresi">{mahsupIbaresi(donem?.tur, h.mahsup.oneriK, h.mahsup.vergisizSayi)}</span>}
                {h.mahsup.duzeltildi && <span data-testid="mahsup-duzeltildi" style={{ marginLeft: 6, color: "var(--amb700, #b45309)" }}>elle düzeltildi</span>}
              </div>
            </div>)}
          {kap && satir("Mahsup edilen geçici vergi", trKurus(kap.mahsupK), "mahsup-donmus")}
          {satir("Ödenecek vergi", trKurus(kap ? kap.odenecekK : h.odenecekK), "odenecek")}
          {!kap && duzenlenebilir && (
            <div style={{ maxWidth: 160, marginTop: 8 }}>
              <Field label="Taksit sayısı"><Input aria-label="Taksit sayısı" value={sayi} placeholder={String(h.taksit?.oneriSayi ?? 1)} onChange={e => taksitYaz(() => ({ sayi: e.target.value }))} /></Field>
            </div>)}
          {!kap && h.taksit?.hata && <HataMetni>{h.taksit.hata}</HataMetni>}
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8, fontSize: 13 }} data-testid="taksit-tablosu">
            <thead><tr style={{ fontSize: 11, color: "var(--n500, #64748b)", textAlign: "left" }}><th>Taksit</th><th>Vade</th><th style={{ textAlign: "right" }}>Tutar</th><th style={{ textAlign: "right" }}>Ödenen</th><th style={{ textAlign: "right" }}>Kalan</th><th style={{ paddingLeft: 8 }}>Ödeme</th></tr></thead>
            <tbody>{taksitler.map((t, i) => (
              <tr key={t.id} data-testid="taksit-satiri" style={{ borderTop: "1px solid var(--n150, #f1f5f9)" }}>
                <td style={{ padding: "4px 0", ...ibareYeri(t, 4) }}>{t.sira}/{taksitler.length}</td>
                <td style={ibareYeri(t) || undefined}>{!kap && duzenlenebilir ? (
                  <><div style={{ position: "relative" }}><Input type="date" aria-label={`${t.sira}. taksit vadesi`} value={t.vade || ""} onChange={e => taksitYaz(x => { const v = [...(x.vadeler || [])]; v[i] = e.target.value; return { vadeler: v }; })} />
                    {oneriIbaresi(t)}</div>{t.vadeHata && <HataMetni>{t.vadeHata}</HataMetni>}</>
                ) : <div style={{ position: "relative" }}>{t.vade ? fmtTR(t.vade) : "—"}{oneriIbaresi(t)}</div>}</td>
                <td style={{ textAlign: "right", ...ibareYeri(t) }}>{!kap && duzenlenebilir ? (
                  <Input aria-label={`${t.sira}. taksit tutarı`} value={g.taksit?.tutarlar?.[i] ?? ""} placeholder={(t.tutarK / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}
                    onChange={e => taksitYaz(x => { const v = [...(x.tutarlar || [])]; v[i] = e.target.value; return { tutarlar: v, ...sayiSabitle(x) }; })} />
                ) : trKurus(t.tutarK)}</td>
                {(() => {
                  const ds = taksitDurumu(odeme, donem?.id, t);
                  const pasif = !kap ? VERGI_METIN.kapanmadi : odemePasifNeden;
                  return (<>
                    <td style={{ textAlign: "right", ...ibareYeri(t) }} data-testid="taksit-odenen">{trKurus(ds.odenenK)}</td>
                    <td style={{ textAlign: "right", ...ibareYeri(t) }} data-testid="taksit-kalan">{trKurus(ds.kalanK)}
                      {ds.durum !== TAKSIT_DURUMU.ODENMEDI && <div data-testid="taksit-durumu" style={{ fontSize: 11, color: ds.durum === TAKSIT_DURUMU.ODENDI ? "var(--grn700, #15803d)" : "var(--amb700, #b45309)" }}>{TAKSIT_DURUMU_ADLARI[ds.durum]}</div>}</td>
                    <td style={{ paddingLeft: 8, ...ibareYeri(t) }}>
                      {ds.kalanK > 0 && <Btn small variant="ghost" disabled={!!pasif || !onOde} title={pasif || undefined} aria-label={`${t.sira}. taksidi öde`} onClick={() => onOde?.(t)} testId="taksit-ode">Öde</Btn>}
                      {ds.tarihler.length > 0 && <div data-testid="taksit-odeme-tarihleri" style={{ fontSize: 11, color: "var(--n500, #64748b)" }}>{ds.tarihler.map(fmtTR).join(", ")}</div>}
                    </td>
                  </>);
                })()}
              </tr>))}</tbody>
          </table>
          {h.taksit?.vadeNotu && <div data-testid="vade-oneri-notu"><Ipucu>{h.taksit.vadeNotu}</Ipucu></div>}
          {(!kap ? VERGI_METIN.kapanmadi : odemePasifNeden) && <div data-testid="taksit-ode-nedeni"><Ipucu>{!kap ? VERGI_METIN.kapanmadi : odemePasifNeden}</Ipucu></div>}
          <div data-testid="odeme-bag-ibaresi"><Ipucu>{KZ_METIN.odemeBag}</Ipucu></div>
        </>
      )}
    </KartBolum>
  );
};
