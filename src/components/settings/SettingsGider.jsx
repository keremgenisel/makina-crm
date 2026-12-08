import { useState } from "react";
import { Icon, Field, Btn, TutarInput, AyInput } from "../ui"; // spec 0173 R9/2: ay girişi ui'dan
import { KartBolum, Segment } from "../tasarim";
import { esikAltiKalemSayisi, tutarCoz, kisitOranCoz, varsayilanIndirilebilirOran, KISIT_ORAN_VARSAYILAN } from "../../lib/gider";
import { tutarMetni } from "../gider/GiderAlanlari";
import { HataMetni, Ipucu } from "../tasarim";
import { hatirlatmaEsikDogrula, hatirlatmaEsigi } from "../../lib/odemeHatirlatma";
import { kapsamBitisEsikDogrula, kapsamBitisEsigi, KAPSAM_BITIS_ESIK_ETIKETI, KAPSAM_BITIS_ESIK_VARSAYILAN } from "../../lib/giderKapsami";
import { hesapsizBaslangicDogrula, denemeDonemiBitisi } from "../../lib/kasa";
import { fmtTR, yerelBugun } from "../../lib/utils";
import { stopajBeyanAyari, stopajBeyanDogrula, BEYAN_DONEMI, BEYAN_DONEMI_AD } from "../../lib/stopajDonemi";

// Gider ayarları (spec 0001 R6, R10): varsayılan kira stopaj oranı ve gider takibinin yürürlük ayı.
// appSettings.giderAyarlari sunucu-paylaşımlıdır (disAppSettingsSuz'a girmez). Varsayılan resmi aylık
// işveren maliyeti de bu nesnede durur ama Firma Çalışanları ekranında düzenlenir (plan K20).
// Spec 0082 R2/2: makina maliyetinin tek ortak gider kaynağı gerçekleşen kayıtlar; eski seçicinin saklanan değeri
// (`ortakGiderKaynagi`) kayıtta yayılarak geri yazılmasın diye ilk kayıtta düşürülür. Hiçbir yerde okunmaz.
const ortakKaynaksiz = (g) => { const { ortakGiderKaynagi: _eski, ...kalan } = g || {}; return kalan; };

export const SettingsGider = ({ appSettings, setAppSettings, giderler = [], flash = () => {}, canDo = () => true }) => {
  const mevcut = appSettings?.giderAyarlari || {};
  const [form, setForm] = useState({ stopajOrani: tutarMetni(mevcut.stopajOrani ?? 20), yururlukAy: mevcut.yururlukAy || "",
    hatirlatmaEsikGun: String(hatirlatmaEsigi(mevcut)), hesapsizBaslangic: mevcut.hesapsizBaslangic || "",
    kapsamBitisEsikGun: String(kapsamBitisEsigi(mevcut)), // spec 0092 R35, C12: ilk durum VE kaydet listesi birlikte
    indirilebilirOran: String(varsayilanIndirilebilirOran(mevcut)), // spec 0076 R34
    // Spec 0056 R1, R2 (Q5): alan hiç yoksa varsayılan tarih gösterilir ve kaydedilir; boş = deneme dönemi kapalı.
    denemeDonemiBitis: denemeDonemiBitisi(mevcut) || "",
    // Spec 0084 R1, C9 (Ö-8): iki alan formun ilk durumunda VE kaydet'in alan listesinde birlikte (0076 triyajının dersi).
    stopajBeyanDonemi: stopajBeyanAyari(mevcut).donem, stopajOdemeGunu: String(stopajBeyanAyari(mevcut).gun) });
  const [hata, setHata] = useState("");
  const yonetebilir = canDo("gider_tanim");
  const esikAlti = esikAltiKalemSayisi(giderler, form.yururlukAy || null);

  const kaydet = () => {
    const s = tutarCoz(form.stopajOrani);
    if (s.gecersiz || s.deger < 0 || s.deger >= 100) { setHata("Stopaj oranı 0 ile 100 arasında olmalı."); return; }
    // Spec 0003 R5, AC-23: 0–365 tam sayı; geçersizse hiçbir alan kaydedilmez, neden yazılır.
    const e = hatirlatmaEsikDogrula(form.hatirlatmaEsikGun);
    if (e.hata) { setHata(e.hata); return; }
    // Spec 0092 R36: kapsam bitişi eşiği ödeme eşiğinden ayrı alan; geçersizse hiçbir alan kaydedilmez.
    const ke = kapsamBitisEsikDogrula(form.kapsamBitisEsikGun);
    if (ke.hata) { setHata(ke.hata); return; }
    // Spec 0076 R34, AC-8, AC-41: 0–100 tam sayı; geçersizse kayıt yok ve neden yazılır. Boş = varsayılana (70) dönüş.
    const io = kisitOranCoz(form.indirilebilirOran);
    if (io.hata) { setHata(io.hata); return; }
    // Spec 0051 R14, R15 (AC-9): biçimsiz ya da gelecek tarih kaydedilmez; boş = eşik yok.
    const b = hesapsizBaslangicDogrula(form.hesapsizBaslangic, yerelBugun());
    if (b.hata) { setHata(b.hata); return; }
    // Spec 0056 Q5: biçimsiz tarih kaydedilmez; geçmiş tarih serbest (dönemi kapatmanın bir yolu).
    const deneme = String(form.denemeDonemiBitis || "").trim();
    if (deneme && !/^\d{4}-\d{2}-\d{2}$/.test(deneme)) { setHata("Deneme dönemi bitiş tarihi geçerli bir tarih değil."); return; }
    // Spec 0084 R2, AC-2: dönem iki değerden biri, gün 1–31 tam sayı; geçersizse hiçbir alan kaydedilmez.
    const by = stopajBeyanDogrula({ donem: form.stopajBeyanDonemi, gun: form.stopajOdemeGunu });
    if (by.hata) { setHata(by.hata); return; }
    setHata("");
    setAppSettings(p => ({ ...p, giderAyarlari: { ...ortakKaynaksiz(p?.giderAyarlari), stopajOrani: s.deger, yururlukAy: form.yururlukAy || null, hatirlatmaEsikGun: e.deger, kapsamBitisEsikGun: ke.deger, indirilebilirOran: io.bos ? null : io.deger, hesapsizBaslangic: b.deger, denemeDonemiBitis: deneme,
      stopajBeyanDonemi: by.deger.donem, stopajOdemeGunu: by.deger.gun } }));
    flash("ok", "Gider ayarları kaydedildi.");
  };

  return (
    <KartBolum title="Gider Ayarları" icon="gider">
      <div className="section-desc">Sunucudaki tüm kullanıcılar için ortaktır.</div>
      <div style={{ maxWidth: 520 }}>
        <div style={{ maxWidth: 260 }}>
          <Field label="Varsayılan kira stopaj oranı">
            <TutarInput sym="%" ariaLabel="Varsayılan kira stopaj oranı" value={form.stopajOrani} disabled={!yonetebilir} onChange={v => setForm(p => ({ ...p, stopajOrani: v }))} />
            <Ipucu>Yeni kira kaleminde ön doldurulur; kalem bazında değiştirilebilir. Üretilmiş kalemler bu ayar değişince değişmez.</Ipucu>
          </Field>
          {/* Spec 0084 R1: kira stopajının beyan dönemi ve ödeme günü; yeni kira kaleminin stopaj vadesini ön doldurur. */}
          <Field label="Kira stopajı beyan dönemi">
            <Segment kip="dugme" genislik="icerik" ariaLabel="Kira stopajı beyan dönemi" disabled={!yonetebilir} value={form.stopajBeyanDonemi}
              options={[BEYAN_DONEMI.AYLIK, BEYAN_DONEMI.UC_AYLIK].map(v => ({ value: v, label: BEYAN_DONEMI_AD[v] }))}
              onChange={v => setForm(p => ({ ...p, stopajBeyanDonemi: v }))} />
          </Field>
          <Field label="Stopaj ödeme günü">
            <input aria-label="Stopaj ödeme günü" className="input" inputMode="numeric" value={form.stopajOdemeGunu} disabled={!yonetebilir}
              onChange={e => setForm(p => ({ ...p, stopajOdemeGunu: e.target.value }))} style={{ width: 100 }} />
            <Ipucu>Beyan dönemini izleyen ayın bu günü; ayda yoksa ay sonu. Yeni kira kaleminde stopaj vadesi buna göre ön doldurulur, üretilmiş kalemler ayar değişince değişmez. Varsayılan üç aylık, 26.</Ipucu>
          </Field>
          <Field label="Binek araç giderlerinde indirilebilir oran">
            <TutarInput sym="%" ariaLabel="Binek araç giderlerinde indirilebilir oran" value={form.indirilebilirOran} disabled={!yonetebilir} onChange={v => setForm(p => ({ ...p, indirilebilirOran: v }))} />
            <Ipucu>"Gider kısıtlaması uygulanıyor (binek araç)" işaretlenen kalemde ön doldurulur; kalem bazında değiştirilebilir. 0 ile 100 arası tam sayı; boş bırakılırsa %{KISIT_ORAN_VARSAYILAN} kullanılır.</Ipucu>
          </Field>
          <Field label="Gider takibi yürürlük ayı">
            <AyInput ariaLabel="Gider takibi yürürlük ayı" value={form.yururlukAy} onChange={v => setForm(p => ({ ...p, yururlukAy: v }))} />
            <Ipucu>Seçilen ay dahildir. Bu aydan önceki dönemler için rapor rakam üretmez, “gider verisi girilmemiş” gösterir. Boş bırakılırsa eşik uygulanmaz.</Ipucu>
          </Field>
        </div>
        {/* Spec 0003 R5: ödeme hatırlatıcısının eşik günü (Anasayfa kartı ve Giderler süzgeci). */}
        <div style={{ maxWidth: 260 }}>
          <Field label="Ödeme hatırlatma eşiği (gün)">
            <input aria-label="Ödeme hatırlatma eşiği (gün)" className="input" inputMode="numeric" value={form.hatirlatmaEsikGun} disabled={!yonetebilir}
              onChange={e => setForm(p => ({ ...p, hatirlatmaEsikGun: e.target.value }))} style={{ width: 100 }} />
            <Ipucu>Vadesine bu kadar gün (bugün dahil) kalan ödenmemiş kalemler Anasayfa'da "yaklaşan" sayılır. 0 ile 365 arası; varsayılan 7.</Ipucu>
          </Field>
        </div>
        {/* Spec 0092 R35–R37: peşin ödenen giderin kapsam bitişi hatırlatması (Anasayfa kartının üçüncü sayısı). */}
        <div style={{ maxWidth: 260 }}>
          <Field label={KAPSAM_BITIS_ESIK_ETIKETI}>
            <input aria-label={KAPSAM_BITIS_ESIK_ETIKETI} className="input" inputMode="numeric" value={form.kapsamBitisEsikGun} disabled={!yonetebilir}
              onChange={e => setForm(p => ({ ...p, kapsamBitisEsikGun: e.target.value }))} style={{ width: 100 }} />
            <Ipucu>{`Kapsadığı süre bu kadar gün içinde dolacak ya da bu kadar gün önce dolmuş peşin ödenmiş kalemler Anasayfa'da gösterilir. 0 ile 365 arası; varsayılan ${KAPSAM_BITIS_ESIK_VARSAYILAN}.`}</Ipucu>
          </Field>
        </div>
        {/* Spec 0056 R1–R4: deneme döneminde kasa hesabı (hareketi olsa da) silinebilir, hareketleri taşınabilir. */}
        <div style={{ maxWidth: 360 }}>
          <Field label="Deneme dönemi bitiş tarihi">
            <input aria-label="Deneme dönemi bitiş tarihi" type="date" className="input" value={form.denemeDonemiBitis} disabled={!yonetebilir}
              onChange={e => setForm(p => ({ ...p, denemeDonemiBitis: e.target.value }))} style={{ width: 170 }} />
            <Ipucu>Bu tarihe kadar (o gün hariç) Kasa'da hareketi olan hesap da silinebilir ve hareketleri başka hesaba taşınabilir. Tarih gelince hareketi olan hesap yine yalnız kapatılabilir. Boş bırakılırsa deneme dönemi hemen biter.</Ipucu>
          </Field>
        </div>
        {/* Spec 0051 R3, R4 (Q7): Kasa'nın hesapsız iş listesi bu günden sonrasını gösterir; bakiye ve raporlar etkilenmez. */}
        <div style={{ maxWidth: 360 }}>
          <Field label="Hesapsız kayıt başlangıç tarihi">
            <input aria-label="Hesapsız kayıt başlangıç tarihi" type="date" className="input" value={form.hesapsizBaslangic} disabled={!yonetebilir}
              onChange={e => setForm(p => ({ ...p, hesapsizBaslangic: e.target.value }))} style={{ width: 170 }} />
            <Ipucu>Kasa'daki hesabı belirtilmemiş ödeme ve tahsilat listesi bu tarihten önceki kayıtları göstermez; kayıtlar silinmez, bakiye ve raporlar değişmez. Boş bırakılırsa bütün kayıtlar görünür.</Ipucu>
            {!form.hesapsizBaslangic && form.yururlukAy && yonetebilir && (
              <div data-testid="hesapsiz-baslangic-oneri" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginTop: 4 }}>
                <span style={{ color: "var(--n600, #475569)" }}>Öneri: {fmtTR(`${form.yururlukAy}-01`)} (gider takibi yürürlük ayının başı)</span>
                <Btn small variant="ghost" onClick={() => setForm(p => ({ ...p, hesapsizBaslangic: `${p.yururlukAy}-01` }))}>Öneriyi kullan</Btn>
              </div>
            )}
          </Field>
        </div>
        {esikAlti > 0 && (
          <div role="alert" style={{ background: "var(--ambBg, #fffbeb)", border: "1px solid var(--ambBr, #fde68a)", borderRadius: 10, padding: "10px 14px", fontSize: 13, marginBottom: 14 }}>
            <b style={{ color: "var(--amb700, #b45309)" }}>Eşiğin altında {esikAlti} gider kalemi kaldı.</b>
            <div style={{ marginTop: 2, color: "var(--n700, #334155)" }}>Kalemler silinmez; yalnız raporlarda görünmez. Eşiği geri alırsanız tekrar görünürler.</div>
          </div>
        )}
        <HataMetni>{hata}</HataMetni>
        <div style={{ fontSize: 12, color: "var(--n500, #64748b)", marginBottom: 12 }}>Varsayılan resmi aylık işveren maliyeti Firma › Firma Çalışanları ekranındadır.</div>
        {yonetebilir && <Btn onClick={kaydet}><Icon name="check" size={14} /> Kaydet</Btn>}
      </div>
    </KartBolum>
  );
};
