import { useState, useEffect, useMemo } from "react";
import { Icon, Field, Input, Btn, Select, ImageUpload, ConfirmDialog } from "../ui";
import { COUNTRIES, staticCities, CALISMA_SAATLERI_VARSAYILAN, HAFTA_GUNLERI } from "../../lib/constants";
import { ILCELER } from "../../lib/map/ilceler";
import { KartBolum, HataMetni, Ipucu, IslemDugmeleri } from "../tasarim";
import { useBugun } from "../../hooks/useBugun";
import { gunMetni } from "../../lib/gecerlilik";
import {
  firmaKimligi, kimlikListesi, kimlikListesiYeniUstte, kimlikSatiriDogrula, kimlikListesiYaz, kimlikSilmeOnayMetni, mevcutUnvanEklenebilirMi,
  kayitEvrakUnvani, yururlugeGirmediMi, sirketTuruAdi, SIRKET_TURLERI, KIMLIK_BASLIGI, KIMLIK_ACIKLAMA, BUGUN_GECERLI_ETIKETI, KIMLIK_YOK_IBARESI,
  YURURLUGE_GIRMEDI, MEVCUT_UNVAN_DUGMESI, KIMLIK_EKLE_DUGMESI, KIMLIK_FATURA_IPUCU, KIMLIK_EVRAK_NOTU, KIMLIK_TUR_YOK,
} from "../../lib/firmaKimligi";

const emptyBank = () => ({
  id: String(Date.now() + Math.random()),
  bankaAdi: "", hesapAdi: "", swift: "", ibanTL: "", ibanEUR: "", ibanUSD: "",
});

const migrateBankalar = (factory) => {
  if (Array.isArray(factory?.bankalar) && factory.bankalar.length > 0) return factory.bankalar;
  const b = {
    id: String(Date.now()),
    bankaAdi: factory?.bankaAdi || "",
    hesapAdi: factory?.hesapAdi || "",
    swift: factory?.swift || "",
    ibanTL: factory?.ibanTL || "",
    ibanEUR: factory?.ibanEUR || "",
    ibanUSD: factory?.ibanUSD || "",
  };
  return (b.bankaAdi || b.hesapAdi || b.swift || b.ibanTL || b.ibanEUR || b.ibanUSD) ? [b] : [emptyBank()];
};

// ── Spec 0166: tarihli firma kimliği (R6–R10/3). Liste Firma Bilgileri'nin "Kaydet"inden bağımsız, anında yazılır (Karar 38). ──
// Spec 0172 R4/2, R7: işlem sütunu sabit genişlik (iki simge düğme), düğmeler arası 6 px (gap; boşluk karakteri ya da kenar boşluğu değil).
const ISLEM_SUTUNU = 90;
export const FirmaKimligiBolumu = ({ factory, setFactory, flash }) => {
  const bugun = useBugun();
  const [duzen, setDuzen] = useState(null); // null | { haricFrom, from, unvan, tur }
  const [hata, setHata] = useState(null);
  const [silinecek, setSilinecek] = useState(null);
  const liste = kimlikListesiYeniUstte(factory);
  const dolu = kimlikListesi(factory).length > 0;
  const guncel = firmaKimligi(factory, bugun, "", bugun);
  const ac = (giris) => { setDuzen(giris); setHata(null); };
  const kaydet = () => {
    const v = kimlikSatiriDogrula(duzen, factory, duzen.haricFrom);
    if (v.hata) { setHata(v.hata); return; }
    setFactory(p => ({ ...p, kimlikGecmisi: kimlikListesiYaz(p, { haricFrom: duzen.haricFrom, satir: v.satir }) }));
    setDuzen(null); setHata(null);
    flash?.("ok", "Kimlik satırı kaydedildi.");
  };
  const sil = () => {
    const from = silinecek.from;
    setFactory(p => ({ ...p, kimlikGecmisi: kimlikListesiYaz(p, { haricFrom: from }) }));
    setSilinecek(null);
    flash?.("ok", "Kimlik satırı silindi.");
  };
  const td = { padding: "6px 8px", borderBottom: "1px solid var(--n200, #e2e8f0)", fontSize: 13, verticalAlign: "top" };
  const th = { ...td, fontWeight: 700, fontSize: 11.5, color: "var(--n500, #64748b)", textAlign: "left" };
  return (
    <KartBolum title={KIMLIK_BASLIGI} icon="settings" collapsible defaultOpen testId="firma-kimligi">
      <div className="section-desc">{KIMLIK_ACIKLAMA}</div>
      <div data-testid="bugun-gecerli-kimlik" style={{ fontSize: 13, marginBottom: 10 }}>
        <span style={{ color: "var(--n500, #64748b)" }}>{BUGUN_GECERLI_ETIKETI}: </span>
        <strong>{guncel.evrakUnvani || "—"}</strong>
        <span style={{ color: "var(--n500, #64748b)" }}> · {guncel.tur ? sirketTuruAdi(guncel.tur) : KIMLIK_TUR_YOK}</span>
      </div>
      {dolu
        ? <div data-testid="kimlik-evrak-notu"><Ipucu>{KIMLIK_EVRAK_NOTU}</Ipucu></div>
        : <div data-testid="kimlik-yok"><Ipucu>{KIMLIK_YOK_IBARESI}</Ipucu></div>}
      {dolu && (
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 10 }} data-testid="kimlik-listesi">
          <thead><tr><th style={th}>Başlangıç</th><th style={th}>Unvan</th><th style={th}>Şirket türü</th><th style={{ ...th, width: ISLEM_SUTUNU }} /></tr></thead>
          <tbody>
            {liste.map(s => (
              <tr key={s.from} data-testid="kimlik-satiri">
                <td style={td}>{gunMetni(s.from)}</td>
                <td style={td}>{s.unvan}{yururlugeGirmediMi(s, bugun) && (
                  <span data-testid="yururluge-girmedi" style={{ marginLeft: 8, fontSize: 11.5, color: "var(--n400, #94a3b8)" }}>{YURURLUGE_GIRMEDI}</span>)}</td>
                <td style={td}>{sirketTuruAdi(s.tur) || KIMLIK_TUR_YOK}</td>
                {/* Spec 0172 R1–R7: satır içi işlem düğmeleri simge (12), `title` kısa, erişilebilir ad uzun; silme danger; aralık 6 px gap. */}
                <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                  <IslemDugmeleri sinif="tablo" testId="kimlik-islemleri">
                    <Btn small variant="ghost" title="Düzenle" aria-label={`${gunMetni(s.from)} kimlik satırını düzenle`}
                      onClick={() => ac({ haricFrom: s.from, from: s.from, unvan: s.unvan, tur: s.tur })}><Icon name="edit" size={12} /></Btn>
                    <Btn small variant="danger" title="Sil" aria-label={`${gunMetni(s.from)} kimlik satırını sil`} onClick={() => setSilinecek(s)}><Icon name="trash" size={12} /></Btn>
                  </IslemDugmeleri>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {duzen ? (
        <div data-testid="kimlik-formu" style={{ marginTop: 12, padding: 12, border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "160px 1fr 200px", gap: 12 }}>
            <Field label="Başlangıç Tarihi">
              <Input type="date" value={duzen.from} onChange={e => setDuzen(p => ({ ...p, from: e.target.value }))} />
              <HataMetni>{hata?.from}</HataMetni>
            </Field>
            <Field label="Unvan">
              <Input value={duzen.unvan} onChange={e => setDuzen(p => ({ ...p, unvan: e.target.value }))} placeholder="Altuntaş Makina Sanayi Ltd. Şti." />
              <HataMetni>{hata?.unvan}</HataMetni>
            </Field>
            <Field label="Şirket Türü">
              <Select value={duzen.tur || ""} onChange={e => setDuzen(p => ({ ...p, tur: e.target.value || null }))}>
                <option value="">— Seçin —</option>
                {SIRKET_TURLERI.map(t => <option key={t} value={t}>{sirketTuruAdi(t)}</option>)}
              </Select>
              <HataMetni>{hata?.tur}</HataMetni>
            </Field>
          </div>
          <div data-testid="kimlik-fatura-ipucu"><Ipucu>{KIMLIK_FATURA_IPUCU}</Ipucu></div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
            <Btn variant="ghost" onClick={() => { setDuzen(null); setHata(null); }}>Vazgeç</Btn>
            <Btn onClick={kaydet} testId="kimlik-kaydet"><Icon name="check" size={14} /> Kaydet</Btn>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <Btn variant="ghost" onClick={() => ac({ haricFrom: null, from: "", unvan: "", tur: null })}><Icon name="plus" size={14} /> {KIMLIK_EKLE_DUGMESI}</Btn>
          {mevcutUnvanEklenebilirMi(factory) && (
            <Btn variant="ghost" testId="mevcut-unvan-ekle" onClick={() => ac({ haricFrom: null, from: "", unvan: kayitEvrakUnvani(factory), tur: null })}>
              {MEVCUT_UNVAN_DUGMESI}</Btn>)}
        </div>
      )}
      {silinecek && (
        <ConfirmDialog title="Kimlik satırı silinsin mi?" message={kimlikSilmeOnayMetni(factory, silinecek)}
          onConfirm={sil} onCancel={() => setSilinecek(null)} />
      )}
    </KartBolum>
  );
};

export const SettingsCompany = ({ factory, setFactory, appSettings, setAppSettings, setCustomers, setServices, flash }) => {
  const [form, setForm] = useState({
    evrakFirmaAdi: "", faturaFirmaAdi: "", contact: "", phone: "", email: "", web: "", adres: "", country: "", city: "", ilce: "",
    gtipNo: "",
    bankalar: [emptyBank()],
  });
  const [confirmRemoveBankId, setConfirmRemoveBankId] = useState(null);
  // Firma çalışma saatleri (servis işçilik süresi hesabı — bkz. mesaiDk). appSettings.calismaSaatleri.
  const [cs, setCs] = useState(CALISMA_SAATLERI_VARSAYILAN);

  useEffect(() => {
    const v = appSettings?.calismaSaatleri;
    setCs({
      baslangic: v?.baslangic || CALISMA_SAATLERI_VARSAYILAN.baslangic,
      bitis: v?.bitis || CALISMA_SAATLERI_VARSAYILAN.bitis,
      gunler: Array.isArray(v?.gunler) ? v.gunler : CALISMA_SAATLERI_VARSAYILAN.gunler,
      molalar: Array.isArray(v?.molalar) ? v.molalar : CALISMA_SAATLERI_VARSAYILAN.molalar,
    });
  }, [appSettings?.calismaSaatleri]);

  // Spec 0166: kimlik satırı eklemek kaydedilmemiş Firma Bilgileri formunu sıfırlamasın; form yalnız öteki alanlar değişince yenilenir.
  const firmaAlanlari = useMemo(() => (factory ? JSON.stringify({ ...factory, kimlikGecmisi: undefined }) : ""), [factory]);
  useEffect(() => {
    if (!factory) return;
    setForm({
      evrakFirmaAdi: factory.evrakFirmaAdi ?? factory.name ?? "",
      faturaFirmaAdi: factory.faturaFirmaAdi || "",
      contact: factory.contact || "",
      phone: factory.phone || "",
      email: factory.email || "",
      web: factory.web || "",
      adres: factory.adres || "",
      country: factory.country || "",
      city: factory.city || "",
      ilce: factory.ilce || "",
      gtipNo: factory.gtipNo || "",
      bankalar: migrateBankalar(factory),
    });
  }, [firmaAlanlari]);

  const save = () => {
    setFactory(prev => ({
      ...prev,
      evrakFirmaAdi: (form.evrakFirmaAdi || "").trim(),
      faturaFirmaAdi: (form.faturaFirmaAdi || "").trim(),
      contact: form.contact,
      phone: form.phone,
      email: form.email,
      web: (form.web || "").trim(),
      adres: form.adres,
      country: form.country,
      city: form.city,
      ilce: form.ilce,
      gtipNo: form.gtipNo,
      bankalar: form.bankalar,
    }));
    setAppSettings?.(p => ({ ...p, calismaSaatleri: cs }));
    flash("ok", "Firma bilgileri kaydedildi.");
  };

  const toggleGun = (g) =>
    setCs(p => ({ ...p, gunler: p.gunler.includes(g) ? p.gunler.filter(x => x !== g) : [...p.gunler, g].sort((a, b) => a - b) }));
  const setMola = (i, key, val) =>
    setCs(p => ({ ...p, molalar: p.molalar.map((m, idx) => idx === i ? { ...m, [key]: val } : m) }));
  const addMola = () => setCs(p => ({ ...p, molalar: [...p.molalar, { baslangic: "12:30", bitis: "13:30" }] }));
  const removeMola = (i) => setCs(p => ({ ...p, molalar: p.molalar.filter((_, idx) => idx !== i) }));

  const f = (key) => ({
    value: form[key] || "",
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value })),
  });

  const updateBank = (id, key, val) =>
    setForm(p => ({ ...p, bankalar: p.bankalar.map(b => b.id === id ? { ...b, [key]: val } : b) }));
  const addBank = () =>
    setForm(p => ({ ...p, bankalar: [...p.bankalar, emptyBank()] }));
  const removeBank = (id) => {
    setForm(p => ({ ...p, bankalar: p.bankalar.filter(b => b.id !== id) }));
    setConfirmRemoveBankId(null);
  };

  const inputStyle = { fontFamily: "monospace" };

  return (
    <>
      <KartBolum title="Firma Bilgileri" icon="settings" collapsible>
        <div className="section-desc">
          Teklif, proforma ve yurt dışı fatura belgelerinde gönderen / FROM alanında görünecek bilgiler. Fabrika adı için Bayiler sekmesini kullanın.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Evrak'ta Görünen Firma Adı"><Input {...f("evrakFirmaAdi")} placeholder="Altuntaş Makina Sanayi" /></Field>
          <Field label="Yurt Dışı Fatura Firma Adı"><Input {...f("faturaFirmaAdi")} placeholder="Boş ise Evrak firma adı kullanılır" /></Field>
          <Field label="Yetkili / Sorumlu"><Input {...f("contact")} placeholder="Mehmet Altuntaş" /></Field>
          <Field label="Telefon"><Input {...f("phone")} placeholder="0212 493 35 86" /></Field>
          <Field label="E-posta"><Input {...f("email")} placeholder="info@altunmak.com" /></Field>
          <Field label="Web Sitesi"><Input {...f("web")} placeholder="www.altunmak.com" /></Field>
        </div>
        <Field label="Adres">
          <textarea {...f("adres")} placeholder="Topçular mah. Keresteciler sit. İşgören sok. No:33/2-3 Eyüp - İSTANBUL"
            className="input" style={{ fontSize: 13, resize: "vertical", minHeight: 60 }} />
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Ülke">
            <Select value={form.country} onChange={e => setForm(p => ({ ...p, country: e.target.value, city: "", ilce: "" }))}>
              <option value="">— Seçin —</option>
              {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Şehir">
            {staticCities(form.country).length > 0 ? (
              <Select value={form.city} onChange={e => setForm(p => ({ ...p, city: e.target.value, ilce: "" }))}>
                <option value="">— Seçin —</option>
                {staticCities(form.country).map(c => <option key={c} value={c}>{c}</option>)}
              </Select>
            ) : (
              <Input value={form.city} onChange={e => setForm(p => ({ ...p, city: e.target.value, ilce: "" }))} placeholder="Şehir" />
            )}
          </Field>
        </div>
        {/* İlçe: yalnız ilçe kırılımı olan illerde. Fabrikanın ilçesi Faaliyet Haritası'nda
            pinin hangi ilçeye konacağını belirler. */}
        {form.country === "Türkiye" && ILCELER[form.city] && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="İlçe">
              <Select value={form.ilce || ""} onChange={e => setForm(p => ({ ...p, ilce: e.target.value }))}>
                <option value="">— Seçin —</option>
                {ILCELER[form.city].map(i => <option key={i} value={i}>{i}</option>)}
              </Select>
            </Field>
            <div />
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="GTIP No (Gümrük Tarife)"><Input {...f("gtipNo")} placeholder="8438 50 00 00 00" /></Field>
        </div>
      </KartBolum>

      <FirmaKimligiBolumu factory={factory} setFactory={setFactory} flash={flash} />

      <KartBolum title="Çalışma Saatleri" icon="service" collapsible>
        <div className="section-desc">
          Servis işçilik süresi (bakım başlangıcı → bitiş) yalnız bu mesai saatleri içinde sayılır;
          gece, çalışılmayan günler ve molalar süreden düşülür. Bekleme ve toplam süre bundan etkilenmez.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="Mesai Başlangıcı">
            <Input type="time" value={cs.baslangic} onChange={e => setCs(p => ({ ...p, baslangic: e.target.value }))} />
          </Field>
          <Field label="Mesai Bitişi">
            <Input type="time" value={cs.bitis} onChange={e => setCs(p => ({ ...p, bitis: e.target.value }))} />
          </Field>
        </div>
        <Field label="Çalışılan Günler">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {HAFTA_GUNLERI.map(g => {
              const secili = cs.gunler.includes(g.deger);
              return (
                <button key={g.deger} type="button" onClick={() => toggleGun(g.deger)}
                  style={{ padding: "6px 14px", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer",
                    border: `1.5px solid ${secili ? "var(--blu600, #2563eb)" : "var(--n300, #cbd5e1)"}`,
                    background: secili ? "var(--bluBg, #eff6ff)" : "transparent",
                    color: secili ? "var(--blu700, #1d4ed8)" : "var(--n500, #64748b)" }}>
                  {g.kisa}
                </button>
              );
            })}
          </div>
        </Field>
        <Field label="Molalar (opsiyonel)">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {cs.molalar.length === 0 && (
              <div style={{ fontSize: 12.5, color: "var(--n400, #94a3b8)" }}>Mola yok — tüm mesai süreye sayılır.</div>
            )}
            {cs.molalar.map((m, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 130 }}><Input type="time" value={m.baslangic || ""} onChange={e => setMola(i, "baslangic", e.target.value)} /></div>
                <span style={{ color: "var(--n400, #94a3b8)" }}>–</span>
                <div style={{ width: 130 }}><Input type="time" value={m.bitis || ""} onChange={e => setMola(i, "bitis", e.target.value)} /></div>
                <Btn small variant="danger" onClick={() => removeMola(i)} title="Sil" aria-label={`${i + 1}. molayı sil`}><Icon name="trash" size={11} /></Btn>
              </div>
            ))}
          </div>
        </Field>
        <button onClick={addMola}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 16px", borderRadius: 8, border: "1.5px dashed var(--n400, #94a3b8)", background: "transparent", color: "var(--n600, #475569)", fontSize: 13, fontWeight: 700, cursor: "pointer", width: "100%" }}>
          <Icon name="add" size={14} /> Mola Ekle
        </button>
      </KartBolum>

      <KartBolum title="Banka ve Ödeme Bilgileri" icon="finance" collapsible>
        <div className="section-desc">
          Teklif, proforma ve yurt dışı fatura belgelerinde ödeme bölümüne otomatik eklenir.
        </div>

        {form.bankalar.map((bank, idx) => (
          <div key={bank.id} style={{ border: "1px solid var(--n200, #e2e8f0)", borderRadius: 10, padding: "14px 16px", marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--n500, #64748b)", textTransform: "uppercase", letterSpacing: 0.5 }}>
                Banka {idx + 1}
              </span>
              {form.bankalar.length > 1 && (
                <Btn small variant="danger" onClick={() => setConfirmRemoveBankId(bank.id)} title="Sil" aria-label={`Banka ${idx + 1} sil`}>
                  <Icon name="trash" size={11} />
                </Btn>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Field label="Banka Adı / Şubesi">
                <Input value={bank.bankaAdi} onChange={e => updateBank(bank.id, "bankaAdi", e.target.value)} placeholder="Yapı Kredi Eyüp-Topçular Şubesi" />
              </Field>
              <Field label="Hesap Adı">
                <Input value={bank.hesapAdi} onChange={e => updateBank(bank.id, "hesapAdi", e.target.value)} placeholder="Huriye Altuntaş" />
              </Field>
              <Field label="SWIFT Kodu">
                <Input value={bank.swift} onChange={e => updateBank(bank.id, "swift", e.target.value.toUpperCase())} placeholder="YAPITRISXXX" style={inputStyle} />
              </Field>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 8 }}>
              <Field label="İBAN ₺ (TL)">
                <Input value={bank.ibanTL} onChange={e => updateBank(bank.id, "ibanTL", e.target.value)} placeholder="TR53 0006 7010 ..." style={inputStyle} />
              </Field>
              <Field label="İBAN € (EUR)">
                <Input value={bank.ibanEUR} onChange={e => updateBank(bank.id, "ibanEUR", e.target.value)} placeholder="TR85 0006 7010 ..." style={inputStyle} />
              </Field>
              <Field label="İBAN $ (USD)">
                <Input value={bank.ibanUSD} onChange={e => updateBank(bank.id, "ibanUSD", e.target.value)} placeholder="TR61 0006 7010 ..." style={inputStyle} />
              </Field>
            </div>
          </div>
        ))}

        <button onClick={addBank}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 16px", borderRadius: 8, border: "1.5px dashed var(--n400, #94a3b8)", background: "transparent", color: "var(--n600, #475569)", fontSize: 13, fontWeight: 700, cursor: "pointer", marginBottom: 16, width: "100%" }}>
          <Icon name="add" size={14} /> Yeni Banka Ekle
        </button>

      </KartBolum>

      <KartBolum title="Kaşe / İmza" icon="stamp" collapsible>
        <div style={{ fontSize: 12, color: "var(--n500, #64748b)", marginBottom: 12 }}>
          Teklif, proforma ve yurt dışı fatura çıktılarında görünür. Şeffaf arka planlı PNG önerilir.
        </div>
        <Field label="Kaşe / İmza Resmi">
          <ImageUpload
            value={appSettings?.kaseResmi || ""}
            onChange={v => setAppSettings?.(p => ({ ...p, kaseResmi: v }))}
            maxPx={300}
            label="kaşe"
            preserveFormat
          />
        </Field>
      </KartBolum>

      <div className="form-footer-bar" style={{ marginTop: 4, gap: 0 }}>
        <Btn onClick={save}><Icon name="check" size={14} /> Kaydet</Btn>
      </div>

      {confirmRemoveBankId && (() => {
        const bank = form.bankalar.find(b => b.id === confirmRemoveBankId);
        const label = bank?.bankaAdi || bank?.hesapAdi || "Bu banka kaydı";
        return (
          <ConfirmDialog
            message={`"${label}" silinecek. Kaydet'e basmadıkça geri alınabilir.`}
            onConfirm={() => removeBank(confirmRemoveBankId)}
            onCancel={() => setConfirmRemoveBankId(null)}
          />
        );
      })()}

    </>
  );
};
