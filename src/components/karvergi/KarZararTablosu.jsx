import { useState } from "react";
import { Btn, Icon, Field, Input } from "../ui";
import { KartBolum, Segment, HataMetni, Ipucu, UyariSeridi, IslemDugmeleri } from "../tasarim";
import { KZ_SATIRLARI, KZ_SATIR, KZ_METIN, ELLEDEN_OTOYA, TARAF, trKurus, serbestSatirDogrula, tutarGecersizMi } from "../../lib/karVergi";
import { uid } from "../../lib/utils";
import { kurFarkiEksikMetni } from "../../lib/kurFarki";

// Spec 0167 R13–R19, R38: kâr zarar tablosu. Bileşen yalnız çizer; tutar, toplam ve kâr motordan (C12). Otomatik satırın tarafı
// sabit (R17/2); elle düzeltilen satır işaretlenir, öneri yanında ve "Öneriye dön" düğmesi (R16/2). Donmuş dönemde salt okunur.
const hucre = { padding: "6px 10px", borderTop: "1px solid var(--n150, #f1f5f9)", fontSize: 13, verticalAlign: "top" };
const sag = { ...hucre, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

export const KarZararTablosu = ({ donem, hesap: h, duzenlenebilir, girdiYaz }) => {
  const kap = h.donmus ? h.kapanis : null;
  const t = kap ? null : h.tablo;
  const g = donem?.girdiler || {};
  const [yeni, setYeni] = useState({ ad: "", taraf: TARAF.GELIR, tutar: "" });
  const [yeniHata, setYeniHata] = useState(null);
  const satirlar = kap
    // Spec 0170 Karar 35: donmuş dönem yalnız kapanış görüntüsündeki satırları çizer (sonradan eklenen satır kapanmış dönemde yok).
    ? KZ_SATIRLARI.filter(s => kap.satirlar?.[s.id]).map(s => ({ ...s, tutarK: kap.satirlar?.[s.id]?.tutarK ?? 0, oneriK: kap.satirlar?.[s.id]?.oneriK ?? null, duzeltildi: !!kap.satirlar?.[s.id]?.duzeltildi }))
    : t.satirlar;
  const serbest = kap ? (kap.serbest || []).map((s, i) => ({ ...s, id: `k${i}` })) : t.serbest;
  const toplam = kap ? { gelir: kap.gelirToplamK, gider: kap.giderToplamK, kar: kap.karK } : { gelir: t.gelirToplamK, gider: t.giderToplamK, kar: t.karK };
  const bilgi = kap ? kap.bilgi : t.bilgi;
  const kapsam = kap ? kap.kapsam : t.kapsam;

  // Spec 0170 Karar 34, spec 0171 Karar 41 (triyaj bulgu 2): elleden otomatiğe dönen satıra (SGK teşviki, satıştan iade) dokunulunca eski elle değer silinir; yoksa düzeltme boşaltıldığında
  // motor eski değeri yeniden düzeltme sayar ve satır öneriye dönemezdi.
  const duzeltme = (id, v) => girdiYaz(x => {
    const d = { ...(x.duzeltmeler || {}) }; if (v === undefined) delete d[id]; else d[id] = v;
    if (!ELLEDEN_OTOYA.includes(id) || x.elleSatirlar?.[id] == null) return { duzeltmeler: d };
    const e = { ...x.elleSatirlar }; delete e[id];
    return { duzeltmeler: d, elleSatirlar: e };
  });
  const elle = (id, v) => girdiYaz(x => ({ elleSatirlar: { ...(x.elleSatirlar || {}), [id]: v } }));
  const serbestYaz = (f) => girdiYaz(x => ({ serbestSatirlar: f(x.serbestSatirlar || []) }));
  const serbestEkle = () => {
    const v = serbestSatirDogrula(yeni, (g.serbestSatirlar || []).length);
    if (v.hata) { setYeniHata(v.hata); return; }
    serbestYaz(l => [...l, { id: `s${uid()}`, ad: v.satir.ad, taraf: v.satir.taraf, tutar: yeni.tutar }]);
    setYeni({ ad: "", taraf: TARAF.GELIR, tutar: "" }); setYeniHata(null);
  };

  const satirCiz = (s) => {
    const oto = s.kaynak === "oto";
    // Spec 0170 Karar 34: düzeltmesi boş SGK satırında eski elle değer kutuda görünür (motorun saydığı düzeltme budur).
    const deger = oto ? (g.duzeltmeler?.[s.id] || (ELLEDEN_OTOYA.includes(s.id) ? g.elleSatirlar?.[s.id] : "") || "") : (g.elleSatirlar?.[s.id] ?? "");
    return (
      <tr key={s.id} data-testid={`kz-satir-${s.id}`}>
        <td style={hucre}>{s.ad}{s.duzeltildi && <span data-testid="kz-duzeltildi" style={{ marginLeft: 6, fontSize: 11, color: "var(--amb700, #b45309)" }}>elle düzeltildi</span>}
          {s.id === KZ_SATIR.DOVIZ_TL && bilgi?.dovizSatislar?.length > 0 && <div data-testid="kz-doviz-satislar" style={{ fontSize: 11.5, color: "var(--n500, #64748b)" }}>
            {bilgi.dovizSatislar.map(d => `${d.faturaTipi}: ${(d.netK / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} ${d.paraBirimi}`).join(" · ")}</div>}
          {/* Spec 0169 R16, C9, AC-29: satırın anlamı ve engellemeyen uyarı (satır adı değişmez, Karar 44). */}
          {s.id === KZ_SATIR.DOVIZ_TL && <>
            <div data-testid="kz-doviz-tl-ibare" style={{ fontSize: 11.5, color: "var(--n500, #64748b)" }}>{KZ_METIN.dovizTlIbaresi}</div>
            <div role="status" data-testid="kz-doviz-tl-uyari" style={{ fontSize: 11.5, color: "var(--amb800, #92400e)" }}>{KZ_METIN.dovizTlUyarisi}</div>
          </>}
          {/* Spec 0169 R6, R12, AC-45: kur farkına girmeyen satış tahsilatları (kambiyo zararı satırının altında, iki satır için tek ibare). */}
          {s.id === KZ_SATIR.KAMBIYO_ZARAR && kurFarkiEksikMetni(bilgi?.satisKurSayac) && (
            <div data-testid="kz-kur-eksik" style={{ fontSize: 11.5, color: "var(--amb800, #92400e)" }}>{kurFarkiEksikMetni(bilgi.satisKurSayac)}</div>
          )}
        </td>
        <td style={sag}>{oto ? trKurus(s.oneriK) : ""}</td>
        <td style={sag}>
          {duzenlenebilir ? (
            // Spec 0176 R1/2 (Karar 27): form satırı; "Öneriye dön" metin ister, tek düğmeli satır metinli kalır (R4).
            <IslemDugmeleri sinif="form">
              <Input aria-label={`${s.ad} tutarı`} value={deger} placeholder={oto ? (s.oneriK / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) : "0,00"}
                onChange={e => (oto ? duzeltme(s.id, e.target.value === "" ? undefined : e.target.value) : elle(s.id, e.target.value))} />
              {oto && s.duzeltildi && <Btn small variant="ghost" aria-label={`${s.ad} öneriye dön`} onClick={() => duzeltme(s.id, undefined)}>Öneriye dön</Btn>}
            </IslemDugmeleri>
          ) : trKurus(s.tutarK)}
          {duzenlenebilir && tutarGecersizMi(deger) && <HataMetni>Tutar sayı olmalı.</HataMetni>}
        </td>
      </tr>
    );
  };
  const taraf = (tr, baslik) => (
    <>
      <tr><td colSpan={3} style={{ ...hucre, fontWeight: 800, fontSize: 11.5, color: "var(--n500, #64748b)", textTransform: "uppercase", background: "var(--n100, #f8fafc)" }}>{baslik}</td></tr>
      {satirlar.filter(s => s.taraf === tr).map(satirCiz)}
      {serbest.filter(s => s.taraf === tr).map(s => (
        <tr key={s.id} data-testid="kz-serbest-satir">
          <td style={hucre}>{s.ad}</td><td style={sag} />
          <td style={sag}>{duzenlenebilir ? (
            <IslemDugmeleri sinif="form">
              <Input aria-label={`${s.ad} tutarı`} value={(g.serbestSatirlar || []).find(x => x.id === s.id)?.tutar ?? ""} onChange={e => serbestYaz(l => l.map(x => (x.id === s.id ? { ...x, tutar: e.target.value } : x)))} />
              <Btn small variant="danger" aria-label={`${s.ad} satırını kaldır`} onClick={() => serbestYaz(l => l.filter(x => x.id !== s.id))}><Icon name="trash" size={12} /></Btn>
            </IslemDugmeleri>) : trKurus(s.tutarK)}
            {duzenlenebilir && tutarGecersizMi((g.serbestSatirlar || []).find(x => x.id === s.id)?.tutar) && <HataMetni>Tutar sayı olmalı.</HataMetni>}</td>
        </tr>))}
    </>
  );
  return (
    <KartBolum title="Kâr Zarar" testId="kar-zarar">
      {kapsam?.durum === "kismi" && <UyariSeridi aile="uyari" testId="kapsam-disi">{KZ_METIN.kapsamDisi(kapsam.baslangic, kapsam.bitis)}</UyariSeridi>}
      {kapsam?.durum === "oncesi" && <UyariSeridi aile="uyari" testId="yururluk-oncesi">{KZ_METIN.yururlukOncesi}</UyariSeridi>}
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr style={{ fontSize: 11, color: "var(--n500, #64748b)", textAlign: "left" }}><th style={{ padding: "4px 10px" }}>Satır</th><th style={{ padding: "4px 10px", textAlign: "right" }}>Uygulamanın önerisi</th><th style={{ padding: "4px 10px", textAlign: "right" }}>Tutar</th></tr></thead>
        <tbody>
          {taraf(TARAF.GELIR, "Gelirler")}
          {taraf(TARAF.GIDER, "Giderler")}
          <tr data-testid="kz-gelir-toplami"><td style={{ ...hucre, fontWeight: 700 }}>Toplam gelir</td><td style={sag} /><td style={{ ...sag, fontWeight: 700 }}>{trKurus(toplam.gelir)}</td></tr>
          <tr data-testid="kz-gider-toplami"><td style={{ ...hucre, fontWeight: 700 }}>Toplam gider</td><td style={sag} /><td style={{ ...sag, fontWeight: 700 }}>{trKurus(toplam.gider)}</td></tr>
          <tr data-testid="kz-kar"><td style={{ ...hucre, fontWeight: 800 }}>{toplam.kar < 0 ? "Zarar" : "Kâr"}</td><td style={sag} /><td style={{ ...sag, fontWeight: 800 }}>{trKurus(toplam.kar)}</td></tr>
        </tbody>
      </table>
      {t && <div data-testid="kz-esitlik"><Ipucu>{KZ_METIN.esitlik(trKurus(t.faturaliTlK))}</Ipucu></div>}
      <div data-testid="kz-bilgi" style={{ marginTop: 8, fontSize: 12.5, color: "var(--n600, #475569)", display: "grid", gap: 2 }}>
        <span data-testid="kz-faturasiz">{KZ_METIN.faturasiz}: {trKurus(bilgi?.faturasizK || 0)}{bilgi?.faturasizDoviz?.length ? ` + ${bilgi.faturasizDoviz.map(d => `${(d.netK / 100).toLocaleString("tr-TR")} ${d.paraBirimi}`).join(" + ")}` : ""}</span>
        <span data-testid="kz-elden">{KZ_METIN.elden}: {trKurus(bilgi?.eldenK || 0)}</span>
        <span>{KZ_METIN.devir}</span>
        {bilgi?.sahipsizAdet > 0 && <span data-testid="kz-sahipsiz">{KZ_METIN.sahipsiz(bilgi.sahipsizAdet)}</span>}
        {t && t.eslesmemisTurSayisi > 0 && <span data-testid="kz-eslesmemis">{KZ_METIN.eslesmemis(t.eslesmemisTurSayisi)}</span>}
        {t && t.eslemesizGelirTurSayisi > 0 && <span data-testid="kz-eslesmemis-gelir">{KZ_METIN.eslesmemisGelir(t.eslemesizGelirTurSayisi)}</span>}
      </div>
      {duzenlenebilir && (g.serbestSatirlar || []).length < 30 && (
        <div data-testid="serbest-satir-formu" style={{ display: "grid", gridTemplateColumns: "1fr 200px 160px auto", gap: 10, alignItems: "end", marginTop: 10 }}>
          <Field label="Serbest satır adı"><Input value={yeni.ad} onChange={e => setYeni(p => ({ ...p, ad: e.target.value }))} /><HataMetni>{yeniHata?.ad}</HataMetni></Field>
          <Field label="Taraf"><Segment kip="dugme" ariaLabel="Serbest satırın tarafı" value={yeni.taraf} onChange={v => setYeni(p => ({ ...p, taraf: v }))}
            options={[{ value: TARAF.GELIR, label: "Gelir" }, { value: TARAF.GIDER, label: "Gider" }]} /></Field>
          <Field label="Tutar"><Input value={yeni.tutar} onChange={e => setYeni(p => ({ ...p, tutar: e.target.value }))} /><HataMetni>{yeniHata?.tutar}</HataMetni></Field>
          <div style={{ marginBottom: 14 }}><Btn variant="ghost" onClick={serbestEkle} testId="serbest-ekle"><Icon name="plus" size={13} /> Satır Ekle</Btn></div>
        </div>
      )}
    </KartBolum>
  );
};
