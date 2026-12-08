// Spec 0167 R34, R34/2, C6, C14: Kâr ve Vergi çıktısı. Ortak sunum dili (raporSunumu, 0059 emsali); kurucu kendi kaçışını
// yapar (raporSunumu kaçışlamaz). Muhasebenin tablosunun düzeni: üstte kâr zarar, altta vergi hesabı ve ödeme planı. Çalışan
// adı ve çalışan bazlı tutar bu dosyaya hiç ulaşmaz: işçi ücretleri tek toplam satırdır (R35, kaynak dönem okuyucusu R36).
import { belgeAcilis, bolum, detayTablo, st, not, gun } from "./raporSunumu";
import { unvanliFirma, firmaKimligi, donemSonuGunu, VERGI_REJIMI } from "./firmaKimligi";
import { kurFarkiEksikMetni } from "./kurFarki";
import { maliKurus, kazancKurus, KAZANC_TURLERI, donemAdi, trKurus, DONEM_TURU_ADLARI, KZ_METIN, MALI_ALANLAR, TARAF } from "./karVergi";

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kacisliFirma = (f) => (f ? Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === "string" ? esc(v) : v])) : f);
const para = (k) => esc(trKurus(k));

// h: donemHesabi sonucu; donmuşta rakamlar kapanış görüntüsünden.
export const karVergiRaporuHtml = (d, h, { factory = null, bugun = "" } = {}) => {
  const kap = h?.donmus ? h.kapanis : null;
  const satirlar = kap ? Object.entries(kap.satirlar || {}).map(([id, v]) => ({ id, ...v, ...(h.canli.satirlar.find(s => s.id === id) || {}), tutarK: v.tutarK })) : h.tablo.satirlar;
  const serbest = kap ? kap.serbest || [] : h.tablo.serbest;
  const gelirToplamK = kap ? kap.gelirToplamK : h.tablo.gelirToplamK;
  const giderToplamK = kap ? kap.giderToplamK : h.tablo.giderToplamK;
  const karK = kap ? kap.karK : h.tablo.karK;
  const bilgi = kap ? kap.bilgi : h.tablo.bilgi;
  const kapsam = kap ? kap.kapsam : h.tablo.kapsam;
  const taraf = (t) => [...satirlar.filter(s => s.taraf === t), ...serbest.filter(s => s.taraf === t)].map(s => [esc(s.ad), para(s.tutarK)]);
  const kz = detayTablo("Gelirler", ["Satır", "Tutar"], taraf(TARAF.GELIR), ["left", "right"])
    + detayTablo("Giderler", ["Satır", "Tutar"], taraf(TARAF.GIDER), ["left", "right"])
    + `<table style="margin-top:8px">${st("Toplam gelir", para(gelirToplamK))}${st("Toplam gider", para(giderToplamK))}${st(karK < 0 ? "Zarar" : "Kâr", para(karK))}</table>`
    + not(`${esc(KZ_METIN.faturasiz)}: ${para(bilgi?.faturasizK || 0)} · ${esc(KZ_METIN.elden)}: ${para(bilgi?.eldenK || 0)}`)
    + (bilgi?.sahipsizAdet ? not(esc(KZ_METIN.sahipsiz(bilgi.sahipsizAdet))) : "")
    // Spec 0169 R16, AC-29 ve R6: döviz satış satırının anlamı ve kur farkına girmeyen tahsilatlar. Bölüm adları (`data-bolum`,
    // 0060 emsali) notları tanımlar; spec öncesi kıyas onlarla ayıklar.
    + `<div data-bolum="doviz-tl" style="font-size:9.5px;color:#94a3b8;margin-top:6px;">${esc(KZ_METIN.dovizTlIbaresi)} ${esc(KZ_METIN.dovizTlUyarisi)}</div>`
    + (kurFarkiEksikMetni(bilgi?.satisKurSayac) ? `<div data-bolum="kur-eksik" style="font-size:9.5px;color:#94a3b8;margin-top:6px;">${esc(kurFarkiEksikMetni(bilgi.satisKurSayac))}</div>` : "")
    + (kapsam?.durum === "kismi" ? not(esc(KZ_METIN.kapsamDisi(kapsam.baslangic, kapsam.bitis))) : "");
  let vergi;
  const neden = kap ? kap.vergiNeden : h.vergiNeden;
  if (neden) vergi = not(esc(neden));
  else {
    const matrahK = kap ? kap.matrahK : h.matrah.matrahK;
    const hesaplananK = kap ? kap.hesaplananK : h.vergi.hesaplananK;
    const asgariK = kap ? kap.asgariK : h.vergi.asgariK;
    const uygulanan = kap ? kap.uygulanan : h.vergi.uygulanan;
    const mahsupK = kap ? kap.mahsupK : h.mahsup.mahsupK;
    const odenecekK = kap ? kap.odenecekK : h.odenecekK;
    const taksitler = kap ? kap.taksitler : h.taksit.taksitler;
    // Triyaj (bulgu 6): donmuş dönemde düzeltmeler ve kazanç ayrımı kapanış görüntüsünden basılır.
    const mali = MALI_ALANLAR.map(a => [esc(a.ad), para(kap ? (kap.mali?.[a.id] ?? 0) : maliKurus(d?.girdiler, a.id))]);
    const kazancK = kap ? kap.kazanc : (h?.kimlik?.rejim === VERGI_REJIMI.KURUM ? Object.fromEntries(KAZANC_TURLERI.map(t => [t.id, kazancKurus(d?.girdiler, t.id)])) : null);
    const kazanc = kazancK ? detayTablo("Kazanç ayrımı", ["Kazanç türü", "Matrah"], KAZANC_TURLERI.map(t => [esc(t.ad), para(kazancK[t.id] ?? 0)]), ["left", "right"]) : "";
    vergi = detayTablo("Mali kâr düzeltmeleri", ["Düzeltme", "Tutar"], mali, ["left", "right"]) + kazanc
      + `<table>${st("Matrah", para(matrahK))}${st("Hesaplanan vergi", para(hesaplananK))}${asgariK != null ? st("Asgari vergi", para(asgariK)) : ""}${st("Uygulanan", uygulanan === "asgari" ? "Asgari vergi" : "Hesaplanan vergi")}${st("Mahsup edilen geçici vergi", para(mahsupK))}${st("Ödenecek vergi", para(odenecekK))}</table>`
      + detayTablo("Ödeme planı", ["Taksit", "Vade", "Tutar"], taksitler.map(t => [`${t.sira}/${taksitler.length}`, t.vade ? gun(t.vade) : "—", para(t.tutarK)]), ["left", "left", "right"]);
  }
  const ad = esc(donemAdi(d));
  return `${belgeAcilis({ title: `Kâr ve Vergi ${ad}`, baslik: "KÂR VE VERGİ", ust: `${ad} · ${esc(DONEM_TURU_ADLARI[d?.tur] || "")}`, donem: `${gun(`${d?.baslangicAy}-01`)} – ${gun(donemSonuGunu(d?.bitisAy))}`, factory: kacisliFirma(unvanliFirma(factory, firmaKimligi(factory, h?.kimlik?.gun || "", "Altuntaş Makina", bugun || undefined).evrakUnvani)), sonSatir: bugun ? `Oluşturma: ${gun(bugun)}` : null })}
  ${bolum("KÂR ZARAR", kap ? `Kapanış: ${gun(kap.kapanisGunu)}` : "", kz)}
  ${bolum("VERGİ HESABI VE ÖDEME PLANI", esc(h?.kimlik?.turAdi || ""), vergi)}
</body></html>`;
};
