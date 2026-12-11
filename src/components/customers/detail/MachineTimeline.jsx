import { useEffect, useRef } from "react";
import { topluTahsilatGunu, TAHSILAT_GUNU_ETIKETI } from "../../../lib/satisTahsilat";
import { CEK_DURUM_AD } from "../../../lib/cek";
import {
  fmtTR, fmtCur, parseMoney, normalizeSaleType, parcaAdi, parcaGruplari, isAltuntasServisi,
  disServisMi, islemFirmaGoster, partSaleDisFirmaMi, satisFirmaGoster, sureBicim, yedekParcaBedeli, tahsilEdilecekKdv, satisKdvBolumu, satisUcretsizMi, UCRETSIZ_IBARESI, satisGelirTarihi,
} from "../../../lib/utils";
import { servisSureleri } from "../../../lib/servisAnaliz";
import { yansitilanKomisyon } from "../../../lib/krediKarti";
import { satisTevkifatRozeti } from "../../../lib/satisTevkifat";
import { faturaIbaresi } from "../../../lib/faturaTarihi"; // spec 0184 R25
import { ihracRozetGosterilirMi, satisTipiPilStili } from "../../../lib/ihracKayitli";
import { IhracKayitliRozeti } from "../../IhracKayitliOzet";
import { KdvIstisnasiRozeti } from "../../KdvIstisnasiAlani";
import { kdvIstisnaRozetGosterilirMi } from "../../../lib/kdvIstisnasi";
import { Icon, Btn, AtesRozeti } from "../../ui";
import { KartBolum, BosDurum } from "../../tasarim";
import { kalipDurumuTuret, extraKalipAnahtari, KALIP_DURUMU_ETIKETI } from "../../../lib/musteriDurumu";
import { kurGirilmediMi, KUR_GIRILMEDI_ROZETI, KUR_GIRILMEDI_IPUCU } from "../../../lib/kurFarki";
import { KalipDurumuSecici } from "../DurumSecici";
import { kalipAtolyedeMi, tamirOzeti, tamirEtiketIcerigi, SERVIS_KALIPLARI_ETIKETI as KAYIT_ETIKETI } from "../../../lib/kalipTamiri";
import { TamirRozeti } from "../../TamirRozeti";

const svUcretliMi = (sv) => (sv.type === "Garanti Dışı" || sv.type === "Periyodik Bakım") && parseMoney(sv.servisUcreti) > 0;
const svParcaUcretliMi = (sv) => !sv.parcaUcretsizMi && parseMoney(sv.parcaUcreti) > 0;

// Kredi kartı komisyonu müşteriye yansıtılmış satışta üçlü kırılım gösterimi:
// kayıtta saklanan tutar (matrah) = ürün(kalem) + komisyon; müşterinin ödediği = matrah + KDV (çekilen kart).
// Ürün fiyatını, komisyonu ve KDV'yi AYRI göster (yoksa matrah "ürün fiyatı" sanılıyordu). Yansıt yoksa null → çağıran normal gösterir.
const kkUcgenMetin = (matrah, komisyon, kdv, currency, bedelLabel = "Ürün") => {
  if (!(komisyon > 0)) return null;
  const kalem = matrah - komisyon;
  return `${bedelLabel}: ${fmtCur(kalem, currency)} · Komisyon: ${fmtCur(komisyon, currency)}${kdv > 0 ? ` · KDV: ${fmtCur(kdv, currency)}` : ""} · Çekilen kart: ${fmtCur(matrah + kdv, currency)}`;
};

// Tutarlı ödeme-yöntemi pili (başlığın hemen yanında, kapora ile aynı yer) ve "Yazdır" buton stili (servisteki gibi).
const PIL = { fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 7px", background: "var(--n150, #f1f5f9)", color: "var(--n600, #475569)", border: "1px solid var(--n200, #e2e8f0)" };
const YAZDIR_BTN = { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "var(--n500, #64748b)", background: "var(--n150, #f1f5f9)", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 6, padding: "2px 8px", cursor: "pointer" };
const SIL_BTN = { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "var(--red600, #dc2626)", background: "var(--redBg, #fef2f2)", border: "1px solid var(--redBr, #fecaca)", borderRadius: 6, padding: "2px 8px", cursor: "pointer" };

// Spec 0079 R26: tevkifatlı satışın rozeti (oran ve alıcının beyan edeceği KDV); borç neden fatura toplamından küçük sorusunun
// cevabı kaydın yanında durur. Tevkifatsız kayıtta hiçbir şey çizilmez.
// Spec 0114 R26, R26/2: aynı yerde ihraç kayıtlı rozeti (teal, ayrı renk); servis satırı `servis` ile hiç çizmez (AC-63).
// Spec 0131 R13, R13/2, Karar 25: ödeme anahtarının yanında kayıtlı tahsilat günü (soluk düz metin, başlığı "Tahsilat
// tarihi"). Gün topluTahsilatGunu'ndan: ödenmiş, ücretli, çek/kart olmayan satırlar ve partide hepsi aynı gündeyse.
const TahsilatGunuMetni = ({ kayitlar }) => {
  const gun = topluTahsilatGunu(kayitlar);
  if (!gun) return null;
  return <span title={TAHSILAT_GUNU_ETIKETI} data-testid="tahsilat-gunu-metni" style={{ fontSize: 11, color: "var(--n400, #94a3b8)", fontWeight: 600 }}>{fmtTR(gun)}</span>;
};

const TevkifatRozeti = ({ kayit, tip, bedel, tarih, kdvRates, currency, blok = false, servis = false }) => {
  const b = satisKdvBolumu(tip, bedel, tarih, kdvRates, kayit);
  // Spec 0164 R9, AC-26–AC-29: istisna dalı önce (kapının sırası); ücretsiz kayıtta rozet yok.
  if (b.kdvIstisnali) return servis || !kdvIstisnaRozetGosterilirMi(kayit, tip) ? null : <KdvIstisnasiRozeti blok={blok} belgeNo={kayit?.tesvikBelgeNo} />;
  if (b.ihracKayitli) return servis || !ihracRozetGosterilirMi(kayit, tip) ? null : <IhracKayitliRozeti blok={blok} ertelenenMetni={fmtCur(b.ertelenenKdv, currency)} />;
  if (!b.tevkifatli) return null;
  const rozet = (
    <span data-testid="satis-tevkifat-rozeti" style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 5, padding: "2px 7px", background: "var(--bluBg2, #dbeafe)", color: "var(--blu700, #1d4ed8)" }}>
      {satisTevkifatRozeti(kayit, fmtCur(b.tevkifat, currency))}
    </span>
  );
  return blok ? <div style={{ marginTop: 4 }}>{rozet}</div> : rozet;
};
export const MachineTimeline = ({
  detailView,
  odakServisId = null, // genel aramadan gelen: bu servis kaydını vurgula + görünür alana kaydır
  odakKalipId = null,  // genel aramadan gelen: bu Extra Kalıp satışını (psList içinde) vurgula + kaydır
  odakTaksitId = null, // anasayfa Beklenen Tahsilat: bu taksit (ödeme planı) olayını vurgula + kaydır
  odakOdemeId = null,  // anasayfa Borçlu Firmalar: bu ödeme (kapora/çek/kredi kartı) olayını vurgula + kaydır
  odakNonce = 0,       // her navigasyonda artar → aynı kayda tekrar tıklamada da kaydırma/flaş yeniden tetiklenir
  onIade = null, iadeOlayi = null, // spec 0171 R30: satış olayındaki "İade Et" ve iade olayının içeriği (müşteri detayı çizer)
  detailTimelineEvents,
  factoryName,
  kdvRates,
  calismaSaatleri = undefined,
  canDo,
  onEditService,
  onPrintOrPick,
  onDeleteService,
  onEditPartSale,
  onDeletePartSale,
  onPrintKalipEtiket = null,
  onEditYedekParca = null,
  onDeleteYedekParca = null,
  onToggleYedekParcaOdendi = null,
  onToggleYedekParcaCekTahsil = null, // yedek parça çeki tahsil edildi/beklemede toggle
  onTogglePartSaleCekTahsil = null,   // Extra Kalıp çeki tahsil edildi/beklemede toggle
  onGoYedekParca = null, // bayiden tahsis edilen (salt-okunur) satıra tıklayınca Stok'taki satışa git
  onPrintYedekParcaEtiket = null, // müşterinin kendi yedek parça satışı için kargo etiketi yazdır
  onPrintTahsisEtiket = null, // spec 0030: bayi/dış firma alımından bu makinaya tahsis edilen parçanın kargo etiketi (satış kimliğiyle)
  onEditPayment,
  onToggleCekTahsil,
  onDeletePayment,
  onToggleServisOdendi,
  onTogglePartSaleOdendi,
  onTahsilTaksit = null,
  dosyaAdet = null,
  onDosyaBadge = null,
  durumBaglami = null, onPartSaleKalipDurumu = null, // spec 0106 R12, R12/2: Extra Kalıp satırının kalıp durumu seçicisi
  onPrintTamirEtiket = null, tamirHarita = null, // spec 0115 R34, R38: tamir edilen kalıbın dönüş etiketi (servis satırında)
}) => {
  // Odaklı satıra kaydır (genel aramadan "servis" veya "Extra Kalıp" sonucuna tıklanınca)
  const odakRef = useRef(null);
  useEffect(() => {
    if (odakServisId == null && odakKalipId == null && odakTaksitId == null && odakOdemeId == null) return;
    // Uzun geçmişte olay çok aşağıda olabilir → görünür alana kaydır (kalıcı vurgu; yanıp sönme yok, Son Satışlar gibi).
    // odakNonce sayesinde aynı kayda tekrar tıklanınca da (odak değeri değişmese bile) yeniden kaydırır.
    const t = setTimeout(() => odakRef.current?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 120);
    return () => clearTimeout(t);
  }, [odakServisId, odakKalipId, odakTaksitId, odakOdemeId, odakNonce, detailTimelineEvents]);
  return (
  <KartBolum varyant="kart" baslikStili="baslik" baslikBosluk={14} title="Makina Geçmişi" altBaslik={`${detailTimelineEvents.length} olay`}
    eylemler={(canDo("cust_detail_print") || canDo("cust_detail_mail")) ? (<>
      {canDo("cust_detail_print") && <Btn small variant="ghost" onClick={() => onPrintOrPick("makina")}><Icon name="print" size={12} /> Yazdır</Btn>}
      {canDo("cust_detail_mail") && <Btn small variant="ghost" onClick={() => onPrintOrPick("mail_makina")}><Icon name="mail" size={12} /> E-posta Gönder</Btn>}
    </>) : undefined}>
    {detailTimelineEvents.length === 0 ? (
      <BosDurum testId="bos-makina-gecmisi" baslik="Bu makinaya ait kayıt bulunmuyor." />
    ) : (
      detailTimelineEvents.map((ev, i) => {
        const last = i === detailTimelineEvents.length - 1;
        const sv = ev.sv;
        const ps = ev.ps;
        const psList = ev.psList;
        const payment = ev.payment;
        // Id karşılaştırması tip-güvenli (ödeme/taksit id'leri number iken odak state'e string dönebilir).
        const esit = (a, b) => a != null && b != null && String(a) === String(b);
        const odakServisEsles = ev.kind === "service" && esit(sv?.id, odakServisId);
        const odakKalipEsles = ev.kind === "part" && Array.isArray(psList) && odakKalipId != null && psList.some(x => esit(x?.id, odakKalipId));
        const odakTaksitEsles = ev.kind === "taksit" && esit(ev.taksit?.id, odakTaksitId);
        const odakOdemeEsles = ev.kind === "payment" && esit(payment?.id, odakOdemeId);
        const odakli = odakServisEsles || odakKalipEsles || odakTaksitEsles || odakOdemeEsles;
        return (
          <div key={i} ref={odakli ? odakRef : null} data-odak-servis={odakServisEsles ? "1" : undefined} data-odak-kalip={odakKalipEsles ? "1" : undefined} data-odak-taksit={odakTaksitEsles ? "1" : undefined} data-odak-odeme={odakOdemeEsles ? "1" : undefined}
            style={{ display: "flex", gap: 14, position: "relative", paddingBottom: last ? 0 : 18, ...(odakli ? { background: "var(--ambBg3, #fff7ed)", boxShadow: "0 0 0 2px var(--ambBr3, #fed7aa)", borderRadius: 10 } : null) }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ width: 14, height: 14, borderRadius: "50%", background: ev.color, flexShrink: 0, marginTop: 3, border: "3px solid #fff", boxShadow: `0 0 0 2px ${ev.color}33` }} />
              {!last && <div style={{ width: 2, flex: 1, background: "var(--n200, #e2e8f0)", marginTop: 4 }} />}
            </div>
            <div style={{ flex: 1, paddingBottom: 4 }}>
              <div style={{ fontSize: 11, color: "var(--n400, #94a3b8)", fontWeight: 600 }}>{ev.date ? fmtTR(ev.date) : "tarih yok"}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 1 }}>
                {ev.kind === "service" && sv ? (
                  <>
                    <span onClick={canDo("cust_service_edit") ? () => onEditService(sv) : undefined} title={canDo("cust_service_edit") ? "Düzenlemek için tıklayın" : undefined}
                      style={{ fontWeight: 700, fontSize: 14, color: ev.color, cursor: canDo("cust_service_edit") ? "pointer" : "default", textDecoration: canDo("cust_service_edit") ? "underline" : "none", textDecorationColor: "var(--n200, #e2e8f0)" }}>{ev.title}</span>
                    {sv.odendi && sv.yontem && <span style={PIL}>{sv.yontem}</span>}
                    {dosyaAdet && <AtesRozeti n={dosyaAdet("servis", sv.id)} onClick={() => onDosyaBadge("servis", sv.id)} />}
                    {canDo("cust_detail_print") && (
                      <button onClick={() => onPrintOrPick("servis", sv)} title="Servis Formu Yazdır"
                        style={YAZDIR_BTN}>
                        <Icon name="print" size={11} /> Yazdır
                      </button>
                    )}
                    {canDo("cust_detail_mail") && (
                      <button onClick={() => onPrintOrPick("mail_servis", sv)} title="Servis Formu E-posta Gönder"
                        style={YAZDIR_BTN}>
                        <Icon name="mail" size={11} /> E-posta
                      </button>
                    )}
                    {onPrintTamirEtiket && kalipAtolyedeMi(sv) && (
                      <button onClick={() => onPrintTamirEtiket(sv)} title="Kargo Etiketi Yazdır" style={YAZDIR_BTN}><Icon name="print" size={11} /> Etiket</button>
                    )}
                    <TamirRozeti ozet={tamirOzeti(sv, tamirHarita)} />
                    {canDo("cust_service_delete") && (
                      <button onClick={() => onDeleteService(sv.id)} title="Servis kaydını sil"
                        style={SIL_BTN}>
                        <Icon name="trash" size={11} />
                      </button>
                    )}
                  </>
                ) : ev.kind === "part" && psList ? (
                  psList.length === 1 ? (
                    <>
                      <span onClick={canDo("cust_kalip_edit") ? () => onEditPartSale(psList[0]) : undefined} title={canDo("cust_kalip_edit") ? "Düzenlemek için tıklayın" : undefined}
                        style={{ fontWeight: 700, fontSize: 14, color: ev.color, cursor: canDo("cust_kalip_edit") ? "pointer" : "default", textDecoration: canDo("cust_kalip_edit") ? "underline" : "none", textDecorationColor: "var(--n200, #e2e8f0)" }}>{ev.title}</span>
                      {psList[0].odendi && psList[0].yontem && !psList[0].ucretsizMi && <span style={PIL}>{psList[0].yontem}</span>}
                      {dosyaAdet && <AtesRozeti n={dosyaAdet("kalip", psList[0].id)} onClick={() => onDosyaBadge("kalip", psList[0].id)} />}
                      {onPrintKalipEtiket && <button onClick={() => onPrintKalipEtiket(psList)} title="Kargo Etiketi Yazdır" style={YAZDIR_BTN}><Icon name="print" size={11} /> Etiket</button>}
                      {canDo("cust_kalip_delete") && (
                        <button onClick={() => onDeletePartSale(psList[0].id)} title="Extra Kalıp kaydını sil"
                          style={SIL_BTN}>
                          <Icon name="trash" size={11} />
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <span style={{ fontWeight: 700, fontSize: 14, color: ev.color }}>
                        {ev.title} <span style={{ fontSize: 11, color: "var(--n400, #94a3b8)", fontWeight: 600 }}>({psList.length} kalıp)</span>
                      </span>
                      {psList[0].odendi && psList[0].yontem && !psList[0].ucretsizMi && <span style={PIL}>{psList[0].yontem}</span>}
                      {onPrintKalipEtiket && <button onClick={() => onPrintKalipEtiket(psList)} title="Kargo Etiketi Yazdır" style={YAZDIR_BTN}><Icon name="print" size={11} /> Etiket</button>}
                    </>
                  )
                ) : ev.kind === "part" && ev.yp ? (() => {
                  // Toplu satış (birden çok kalem) tek olay → başlığa tıklayınca TÜM grup çoklu-satır
                  // formunda düzenlenir; Sil TÜM grubu kaldırır.
                  const tekli = !ev.ypGrup || ev.ypGrup.length === 1;
                  const duzenlenebilir = canDo("cust_yedek_parca_edit") && onEditYedekParca;
                  return (
                  <>
                    <span onClick={duzenlenebilir ? () => onEditYedekParca(ev.yp) : undefined} title={duzenlenebilir ? "Düzenlemek için tıklayın" : undefined}
                      style={{ fontWeight: 700, fontSize: 14, color: ev.color, cursor: duzenlenebilir ? "pointer" : "default", textDecoration: duzenlenebilir ? "underline" : "none", textDecorationColor: "var(--n200, #e2e8f0)" }}>{ev.title}{!tekli ? ` (${ev.ypGrup.length} kalem)` : ""}</span>
                    {ev.yp.odendi && ev.yp.yontem && <span style={PIL}>{ev.yp.yontem}</span>}
                    {onPrintYedekParcaEtiket && <button onClick={() => onPrintYedekParcaEtiket(ev.ypGrup && ev.ypGrup.length ? ev.ypGrup : [ev.yp])} title="Kargo Etiketi Yazdır" style={YAZDIR_BTN}><Icon name="print" size={11} /> Etiket</button>}
                    {canDo("cust_yedek_parca_delete") && onDeleteYedekParca && (
                      <button onClick={() => onDeleteYedekParca(ev.yp)} title={tekli ? "Yedek parça (kargo) satışını sil" : "Toplu satışın tümünü sil"}
                        style={SIL_BTN}>
                        <Icon name="trash" size={11} />
                      </button>
                    )}
                  </>
                  );
                })() : ev.kind === "part" && ev.ypTahsisId ? (
                  // Bayi/dış firma alımından bu makinaya TAHSİS edilen parça (salt-okunur). Tıklayınca
                  // Stok > Yedek Parça Satışı'nda o satışa gidilir (burada düzenlenmez; borçlusu bayi).
                  // Etiket düğmesi (spec 0030): satış kimliğiyle; parti pencerede çözülür, etiket partinin tamamı.
                  <>
                  <span onClick={onGoYedekParca ? () => onGoYedekParca(ev.ypTahsisId) : undefined}
                    title={onGoYedekParca ? "Yedek parça satışına git" : undefined}
                    style={{ fontWeight: 700, fontSize: 14, color: ev.color, cursor: onGoYedekParca ? "pointer" : "default", textDecoration: onGoYedekParca ? "underline" : "none", textDecorationColor: "var(--n200, #e2e8f0)" }}>{ev.title}</span>
                  {onPrintTahsisEtiket && (
                    <button onClick={() => onPrintTahsisEtiket(ev.ypTahsisId)} style={YAZDIR_BTN}
                      title="Kargo Etiketi Yazdır: alıcı parçayı satın alan bayi/firmadır; etiket bu kargonun bütün kalemlerini kapsar.">
                      <Icon name="print" size={11} /> Etiket
                    </button>
                  )}
                  </>
                ) : ev.kind === "payment" && payment ? (
                  <>
                    <span onClick={canDo("cust_payment_edit") ? () => onEditPayment(payment) : undefined} title={canDo("cust_payment_edit") ? "Düzenlemek için tıklayın" : undefined}
                      style={{ fontWeight: 700, fontSize: 14, color: ev.color, cursor: canDo("cust_payment_edit") ? "pointer" : "default", textDecoration: canDo("cust_payment_edit") ? "underline" : "none", textDecorationColor: "var(--n200, #e2e8f0)" }}>{ev.title}</span>
                    {payment.yontem && <span style={PIL}>{payment.yontem}</span>}
                    {/* Spec 0169 R6, Karar 38: kur farkına girebilecek ama kuru girilmemiş döviz tahsilat (sayaçla aynı küme). */}
                    {kurGirilmediMi(payment, detailView) && (
                      <span data-testid="kur-girilmedi-rozeti" title={KUR_GIRILMEDI_IPUCU} style={{ ...PIL, color: "var(--amb800, #92400e)", background: "var(--ambBg, #fffbeb)", borderColor: "var(--ambBr, #fde68a)" }}>{KUR_GIRILMEDI_ROZETI}</span>
                    )}
                    {dosyaAdet && <AtesRozeti n={dosyaAdet("odeme", payment.id)} onClick={() => onDosyaBadge("odeme", payment.id)} />}
                    {payment.yontem === "Çek" && payment._cek && (
                      // Spec 0040 C10, AC-25: çeke bağlı tahsilatta durum çek kaydından okunur; buradan değiştirilmez.
                      <span data-testid="cek-durum-rozeti" onClick={() => onToggleCekTahsil(payment)} title="Çek portföyünden yönetilir (Kasa › Çek Portföyü)"
                        style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", cursor: "help", border: "1px solid var(--n200, #e2e8f0)", background: "var(--n100, #f8fafc)", color: "var(--n700, #334155)" }}>
                        Çek {payment._cek.no}: {CEK_DURUM_AD[payment._cek.durum] || payment._cek.durum}
                      </span>
                    )}
                    {payment.yontem === "Çek" && !payment._cek && canDo("cust_payment_edit") && (
                      <button onClick={() => onToggleCekTahsil(payment)}
                        style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", cursor: "pointer", border: "1px solid", borderColor: payment.tahsilEdildi ? "var(--grnBr, #bbf7d0)" : "var(--ambBr, #fde68a)", background: payment.tahsilEdildi ? "var(--grnBg, #f0fdf4)" : "var(--ambBg, #fffbeb)", color: payment.tahsilEdildi ? "var(--grn700, #15803d)" : "var(--amb800, #92400e)" }}>
                        {payment.tahsilEdildi ? "Tahsil Edildi" : "Beklemede · işaretle: Tahsil Edildi"}
                      </button>
                    )}
                    {canDo("cust_payment_edit") && (
                      <button onClick={() => onDeletePayment(payment.id)} title="Ödemeyi sil"
                        style={SIL_BTN}>
                        <Icon name="trash" size={11} />
                      </button>
                    )}
                  </>
                ) : ev.kind === "taksit" && ev.taksit ? (
                  <>
                    <span style={{ fontWeight: 700, fontSize: 14, color: ev.color }}>{ev.title}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", border: "1px solid", borderColor: ev.taksitGecikti ? "var(--redBr, #fecaca)" : "var(--ambBr, #fde68a)", background: ev.taksitGecikti ? "var(--redBg, #fef2f2)" : "var(--ambBg, #fffbeb)", color: ev.taksitGecikti ? "var(--red700, #b91c1c)" : "var(--amb800, #92400e)" }}>
                      {ev.taksitGecikti ? "⚠ Gecikti" : "Bekliyor"}
                    </span>
                    {onTahsilTaksit && canDo("cust_taksit_tahsil") && (
                      <button onClick={() => onTahsilTaksit(ev.taksit)} title="Taksiti tahsil et (ödeme kaydı oluşturur)"
                        style={{ fontSize: 11, fontWeight: 700, color: "var(--grn700, #15803d)", background: "var(--grnBg, #f0fdf4)", border: "1px solid var(--grnBr, #bbf7d0)", borderRadius: 6, padding: "2px 10px", cursor: "pointer" }}>
                        Tahsil Et
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <span style={{ fontWeight: 700, fontSize: 14, color: ev.color }}>{ev.title}</span>
                    {ev.kind === "part" && ev.ps && dosyaAdet && <AtesRozeti n={dosyaAdet("parca", ev.ps.id)} onClick={() => onDosyaBadge("parca", ev.ps.id)} />}
                  </>
                )}
                {ev.tip && <span data-testid="satis-tipi-pili" style={{ fontSize: 10, fontWeight: 800, borderRadius: 6, padding: "2px 8px", background: satisTipiPilStili(ev.tip).bg, color: satisTipiPilStili(ev.tip).fg }}>{ev.tip}</span>}
                {sv?.durum && (() => { const st = { "Bekliyor": ["var(--ambBg2, #fef3c7)", "var(--amb800, #92400e)"], "Yapılıyor": ["var(--bluBg2, #dbeafe)", "var(--blu700, #1d4ed8)"], "Tamamlandı": ["var(--grnBg2, #dcfce7)", "var(--grn700, #15803d)"] }[sv.durum] || ["var(--n150, #f1f5f9)", "var(--n600, #475569)"]; return <span style={{ fontSize: 10, fontWeight: 800, borderRadius: 6, padding: "2px 8px", background: st[0], color: st[1] }}>{sv.durum}</span>; })()}
                {sv?.bitisZamani && (() => { const s = servisSureleri(sv, null, calismaSaatleri); return s.isclikDk != null ? <span title="Bakım-onarım işçilik süresi" style={{ fontSize: 10, fontWeight: 700, borderRadius: 6, padding: "2px 8px", background: "var(--n150, #f1f5f9)", color: "var(--n600, #475569)" }}>⏱ {sureBicim(s.isclikDk)}</span> : null; })()}
                {sv && disServisMi(sv) && (
                  <span style={{ fontSize: 10, fontWeight: 800, borderRadius: 6, padding: "2px 8px", background: "var(--redBg2, #fee2e2)", color: "var(--red700, #b91c1c)" }}>
                    Dış Servis (Anlaşmasız): {islemFirmaGoster(sv)}
                  </span>
                )}
                {sv?.islemFirma && !disServisMi(sv) && !isAltuntasServisi(sv, factoryName) && (
                  <span style={{ fontSize: 10, fontWeight: 800, borderRadius: 6, padding: "2px 8px", background: "var(--ambBg2, #fef3c7)", color: "var(--amb800, #92400e)" }}>
                    Anlaşmalı Servis: {sv.islemFirma}
                  </span>
                )}
                {sv?.tech && <span style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>· {sv.tech}</span>}
                {sv?.repairPlace && <span style={{ fontSize: 11, color: "var(--n400, #94a3b8)" }}>· {sv.repairPlace}</span>}
              </div>
              {sv && disServisMi(sv) && (sv.islemFirmaYetkili || sv.islemFirmaTel || sv.islemFirmaAdres || sv.islemFirmaUlke || sv.islemFirmaSehir) && (
                <div style={{ fontSize: 11, color: "var(--n500, #64748b)", marginTop: 3 }}>
                  {[sv.islemFirmaYetkili, sv.islemFirmaTel, [sv.islemFirmaAdres, [sv.islemFirmaSehir, sv.islemFirmaUlke].filter(Boolean).join(", ")].filter(Boolean).join(" · ")].filter(Boolean).join(" · ")}
                </div>
              )}
              {ev.kind === "service" && sv && kalipAtolyedeMi(sv) && (
                // Spec 0115 R34: atölyeye alınan kalıpların adları (etiketle aynı biçim).
                <div data-testid="gecmis-atolye-kaliplari" style={{ fontSize: 12, color: "var(--amb800, #92400e)", marginTop: 3 }}>
                  {KAYIT_ETIKETI}: {tamirEtiketIcerigi(sv).map(x => x.ad).join(", ")}
                </div>
              )}
              {ev.desc && <div style={{ fontSize: 12, color: "var(--n500, #64748b)", marginTop: 3, lineHeight: 1.5 }}>{ev.desc}</div>}
              {/* Spec 0184 R25, R19/2: fatura tarihi farklıysa satış olayında kısa ibare (raporla tek üretici). */}
              {ev.kind === "sale" && faturaIbaresi(detailView?.installDate, detailView?.faturaTarihi, { kisa: true }) && (
                <div data-testid="zaman-fatura-ibaresi" style={{ fontSize: 11.5, color: "var(--n500, #64748b)", marginTop: 3 }}>{faturaIbaresi(detailView.installDate, detailView.faturaTarihi, { kisa: true })}</div>
              )}
              {ev.kind === "sale" && <TevkifatRozeti blok kayit={detailView} tip={detailView?.faturali} bedel={detailView?.faturaBedeli} tarih={detailView?.installDate} kdvRates={kdvRates} currency={detailView?.currency} />}
              {/* Spec 0171 R30 (AC-54): makina iadesi satışın kendi yerinden, zaman çizelgesinden girilir. */}
              {ev.kind === "sale" && onIade && (
                <button type="button" data-testid="iade-et" onClick={onIade} title="Makina iade edildi: satışı kendi ayında bırakır, iadeyi kendi ayında düşer"
                  style={{ ...SIL_BTN, marginTop: 5 }}>İade Et</button>
              )}
              {ev.kind === "iade" && iadeOlayi?.(ev)}
              {ev.yp && (() => {
                // Toplu satış → grubun toplam bedeli + KDV (tek satır); tek satışta grup = [yp].
                const grup = ev.ypGrup && ev.ypGrup.length ? ev.ypGrup : [ev.yp];
                const bedel = grup.reduce((t, s) => t + yedekParcaBedeli(s), 0);
                const kom = grup.reduce((t, s) => t + yansitilanKomisyon(s), 0);
                const kdv = grup.reduce((t, s) => t + tahsilEdilecekKdv(s.faturaTipi, yedekParcaBedeli(s), satisGelirTarihi(s, s.tarih), kdvRates, s), 0);
                // Spec 0095 R10, R11, R23: bütün satırları ücretsiz partide tutar ve ödeme düğmeleri yerine ibare; karışık partide
                // düğmeler partinin ücretli satırını temsilci alır (ödeme yalnız ücretli satırlara yazılır).
                if (grup.every(satisUcretsizMi)) return (
                  <div style={{ marginTop: 5, fontSize: 12, color: "var(--n500, #64748b)" }} data-testid="ucretsiz-ibaresi">Yedek Parça: {UCRETSIZ_IBARESI}</div>
                );
                const odemeYp = grup.find(s => !satisUcretsizMi(s)) || ev.yp;
                return (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>
                      {kkUcgenMetin(bedel, kom, kdv, ev.yp.currency, "Yedek parça")
                        || <>Yedek Parça Ücreti: {fmtCur(bedel, ev.yp.currency)}{kdv > 0 && <> · KDV dahil: {fmtCur(bedel + kdv, ev.yp.currency)}</>}</>}
                    </span>
                    <TevkifatRozeti kayit={odemeYp} tip={odemeYp.faturaTipi} bedel={bedel} tarih={odemeYp.tarih} kdvRates={kdvRates} currency={odemeYp.currency} />
                    {canDo("cust_yedek_parca_payment") && onToggleYedekParcaOdendi && (
                      <button onClick={() => onToggleYedekParcaOdendi(odemeYp)}
                        style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", cursor: "pointer", border: "1px solid", borderColor: odemeYp.odendi === false ? "var(--redBr, #fecaca)" : "var(--grnBr, #bbf7d0)", background: odemeYp.odendi === false ? "var(--redBg, #fef2f2)" : "var(--grnBg, #f0fdf4)", color: odemeYp.odendi === false ? "var(--red600, #dc2626)" : "var(--grn700, #15803d)" }}>
                        {odemeYp.odendi === false ? "Ödenmedi · işaretle: Ödendi" : "Ödendi"}
                      </button>
                    )}
                    <TahsilatGunuMetni kayitlar={grup} />
                    {odemeYp.odendi && odemeYp.yontem === "Çek" && canDo("cust_yedek_parca_payment") && onToggleYedekParcaCekTahsil && (
                      <button onClick={() => onToggleYedekParcaCekTahsil(odemeYp)}
                        style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", cursor: "pointer", border: "1px solid", borderColor: odemeYp.tahsilEdildi ? "var(--grnBr, #bbf7d0)" : "var(--ambBr, #fde68a)", background: odemeYp.tahsilEdildi ? "var(--grnBg, #f0fdf4)" : "var(--ambBg, #fffbeb)", color: odemeYp.tahsilEdildi ? "var(--grn700, #15803d)" : "var(--amb800, #92400e)" }}>
                        {odemeYp.tahsilEdildi ? "Çek tahsil edildi" : "Çek beklemede · işaretle: tahsil edildi"}
                      </button>
                    )}
                  </div>
                );
              })()}
              {psList && (
                <div style={{ marginTop: 4 }}>
                  {psList[0]?.satisFirma && psList[0].satisFirma !== factoryName && (
                    <div style={{ fontSize: 11, marginBottom: 3 }}>
                      <span style={{ fontWeight: 700, color: partSaleDisFirmaMi(psList[0]) ? "var(--red700, #b91c1c)" : "var(--n600, #475569)" }}>
                        Satış yapan: {satisFirmaGoster(psList[0])}{partSaleDisFirmaMi(psList[0]) ? " (anlaşmasız)" : ""}
                      </span>
                      {partSaleDisFirmaMi(psList[0]) && (psList[0].satisFirmaYetkili || psList[0].satisFirmaTel || psList[0].satisFirmaUlke || psList[0].satisFirmaSehir) && (
                        <span style={{ color: "var(--n500, #64748b)" }}>
                          {" · "}{[psList[0].satisFirmaYetkili, psList[0].satisFirmaTel, [psList[0].satisFirmaSehir, psList[0].satisFirmaUlke].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </div>
                  )}
                  {psList.map(p => {
                    const kdv = p.ucretsizMi ? 0 : tahsilEdilecekKdv(p.faturaTipi || normalizeSaleType(detailView.faturali), p.ucret, satisGelirTarihi(p, p.tarih), kdvRates, p);
                    return (
                      <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: psList.length > 1 ? 3 : 5, flexWrap: "wrap" }}>
                        {psList.length > 1 && (
                          <>
                            <span onClick={canDo("cust_kalip_edit") ? () => onEditPartSale(p) : undefined} title={canDo("cust_kalip_edit") ? "Düzenlemek için tıklayın" : undefined}
                              style={{ fontSize: 13, fontWeight: 600, color: "var(--orTx, #c2410c)", cursor: canDo("cust_kalip_edit") ? "pointer" : "default", textDecoration: canDo("cust_kalip_edit") ? "underline" : "none", textDecorationColor: "var(--ambBr3, #fed7aa)" }}>
                              {p.ad}{p.olcu ? ` (${p.olcu})` : ""}
                            </span>
                            <span style={{ fontSize: 11, color: "var(--n400, #94a3b8)" }}>· {p.tarih ? fmtTR(p.tarih) : "tarih yok"}</span>
                            {dosyaAdet && <AtesRozeti n={dosyaAdet("kalip", p.id)} onClick={() => onDosyaBadge("kalip", p.id)} />}
                          </>
                        )}
                        <span style={{ fontSize: 12, color: "var(--n500, #64748b)" }}>
                          {psList.length === 1 ? `${p.ad}${p.olcu ? " (" + p.olcu + ")" : ""} · ` : ""}
                          {p.ucretsizMi ? UCRETSIZ_IBARESI
                            : (kkUcgenMetin(parseMoney(p.ucret), yansitilanKomisyon(p), kdv, p.currency)
                              || (fmtCur(p.ucret, p.currency) + (kdv > 0 ? ` · KDV dahil: ${fmtCur(p.ucret + kdv, p.currency)}` : "")))}
                        </span>
                        {!p.ucretsizMi && <TevkifatRozeti kayit={p} tip={p.faturaTipi || normalizeSaleType(detailView.faturali)} bedel={p.ucret} tarih={p.tarih} kdvRates={kdvRates} currency={p.currency} />}
                        {canDo("cust_kalip_payment") && (
                          <button onClick={() => onTogglePartSaleOdendi(p)}
                            style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", cursor: "pointer", border: "1px solid", borderColor: p.odendi === false ? "var(--redBr, #fecaca)" : "var(--grnBr, #bbf7d0)", background: p.odendi === false ? "var(--redBg, #fef2f2)" : "var(--grnBg, #f0fdf4)", color: p.odendi === false ? "var(--red600, #dc2626)" : "var(--grn700, #15803d)" }}>
                            {p.odendi === false ? "Ödenmedi · işaretle: Ödendi" : "Ödendi"}
                          </button>
                        )}
                        <TahsilatGunuMetni kayitlar={[p]} />
                        {/* Spec 0106 R12/2, AC-39: Extra Kalıp satışının kalıp durumu, ödeme anahtarının komşusu, cust_kalip_edit ile. */}
                        {canDo("cust_kalip_edit") && onPartSaleKalipDurumu && (
                          <span data-testid={`extra-kalip-durumu-${p.id}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--n600, #475569)", fontWeight: 600, whiteSpace: "nowrap" }}>
                            {KALIP_DURUMU_ETIKETI}
                            <KalipDurumuSecici value={p.kalipDurumu} ariaLabel={`${p.ad || "Extra Kalıp"} kalıp durumu`}
                              turetilen={kalipDurumuTuret(p, extraKalipAnahtari(p.id), durumBaglami?.harita)}
                              onChange={v => onPartSaleKalipDurumu(p, v)} />
                          </span>
                        )}
                        {p.odendi && p.yontem === "Çek" && !p.ucretsizMi && canDo("cust_kalip_payment") && onTogglePartSaleCekTahsil && (
                          <button onClick={() => onTogglePartSaleCekTahsil(p)}
                            style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", cursor: "pointer", border: "1px solid", borderColor: p.tahsilEdildi ? "var(--grnBr, #bbf7d0)" : "var(--ambBr, #fde68a)", background: p.tahsilEdildi ? "var(--grnBg, #f0fdf4)" : "var(--ambBg, #fffbeb)", color: p.tahsilEdildi ? "var(--grn700, #15803d)" : "var(--amb800, #92400e)" }}>
                            {p.tahsilEdildi ? "Çek tahsil edildi" : "Çek beklemede · işaretle: tahsil edildi"}
                          </button>
                        )}
                        {psList.length > 1 && canDo("cust_kalip_delete") && (
                          <button onClick={() => onDeletePartSale(p.id)} title="Bu kalıp kaydını sil" style={SIL_BTN}>
                            <Icon name="trash" size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {psList.length > 1 && (() => {
                    const toplam = psList.reduce((s, p) => s + (p.ucretsizMi ? 0 : parseMoney(p.ucret)), 0);
                    const komToplam = psList.reduce((s, p) => s + (p.ucretsizMi ? 0 : yansitilanKomisyon(p)), 0);
                    const kdvToplam = psList.reduce((s, p) => s + (p.ucretsizMi ? 0 : tahsilEdilecekKdv(p.faturaTipi || normalizeSaleType(detailView.faturali), p.ucret, satisGelirTarihi(p, p.tarih), kdvRates, p)), 0);
                    return (
                      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--blu700, #1d4ed8)", marginTop: 5 }}>
                        {kkUcgenMetin(toplam, komToplam, kdvToplam, psList[0].currency, "Ürün toplam")
                          || `Toplam: ${fmtCur(toplam, psList[0].currency)}${kdvToplam > 0 ? ` · KDV dahil: ${fmtCur(toplam + kdvToplam, psList[0].currency)}` : ""}`}
                      </div>
                    );
                  })()}
                </div>
              )}
              {sv?.yapilanIsler && (
                <div style={{ marginTop: 5 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .3 }}>Yapılan İşler / Parça Değişimleri</div>
                  <div style={{ fontSize: 13, color: "var(--n600, #475569)", marginTop: 2, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{sv.yapilanIsler}</div>
                </div>
              )}
              {sv?.degisenParcalar?.length > 0 && (
                <div style={{ marginTop: 5 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .3 }}>Değişen Parçalar</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 4 }}>
                    {parcaGruplari(sv.degisenParcalar).map(({ p, adet }, i) => {
                      const ad = parcaAdi(p);
                      const birim = typeof p === "object" ? parseMoney(p.fiyat) : 0;
                      const satirTutar = birim * (adet || 1); // birim × adet = satır toplamı
                      const isDisTedarik = typeof p === "object" && !!p.disTedarik;
                      return (
                        <span key={i} style={{ fontSize: 11, fontWeight: 600, color: isDisTedarik ? "var(--brand, #e85d1a)" : "var(--blu700, #1d4ed8)", background: isDisTedarik ? "var(--ambBg3, #fff7ed)" : "var(--bluBg, #eff6ff)", border: `1px solid ${isDisTedarik ? "var(--ambBr3, #fed7aa)" : "var(--bluBr, #bfdbfe)"}`, borderRadius: 12, padding: "2px 9px" }}>
                          {ad}{adet > 1 ? ` x${adet}` : ""}{isDisTedarik ? " · Dış Tedarik" : ""}{satirTutar > 0 ? ` · ${fmtCur(satirTutar, sv.parcaCurrency)}` : ""}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              {sv?.musteriTalimati && (
                <div style={{ marginTop: 5 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .3 }}>Müşteri Talimatı</div>
                  <div style={{ fontSize: 12, color: "var(--n500, #64748b)", marginTop: 2, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{sv.musteriTalimati}</div>
                </div>
              )}
              {sv?.fabrikaNotu && (
                <div style={{ marginTop: 5 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--n400, #94a3b8)", textTransform: "uppercase", letterSpacing: .3 }}>Fabrika Notu</div>
                  <div style={{ fontSize: 12, color: "var(--n500, #64748b)", marginTop: 2, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{sv.fabrikaNotu}</div>
                </div>
              )}
              {sv && (svUcretliMi(sv) || svParcaUcretliMi(sv)) && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5, flexWrap: "wrap" }}>
                  {(() => {
                    const servisVar = svUcretliMi(sv);
                    const parcaVar = svParcaUcretliMi(sv);
                    const sameCurrency = !servisVar || !parcaVar || sv.currency === (sv.parcaCurrency || sv.currency);
                    if (sameCurrency) {
                      const toplam = (servisVar ? parseMoney(sv.servisUcreti) : 0) + (parcaVar ? parseMoney(sv.parcaUcreti) : 0);
                      const kdv = tahsilEdilecekKdv(sv.faturaTipi, toplam, satisGelirTarihi(sv, sv.date), kdvRates, sv);
                      const label = servisVar && parcaVar ? "Servis ve Yedek Parça Ücreti" : servisVar ? "Servis Ücreti" : "Yedek Parça Ücreti";
                      const ucgen = kkUcgenMetin(toplam, yansitilanKomisyon(sv), kdv, sv.currency, label);
                      return (
                        <>
                          <span style={{ fontSize: 12, color: "var(--red600, #dc2626)", fontWeight: 700 }}>
                            {ucgen || <>{label}: {fmtCur(toplam, sv.currency)}{kdv > 0 && <> · KDV dahil: {fmtCur(toplam + kdv, sv.currency)}</>}</>}
                          </span>
                          <TevkifatRozeti servis kayit={sv} tip={sv.faturaTipi} bedel={toplam} tarih={sv.date} kdvRates={kdvRates} currency={sv.currency} />
                        </>
                      );
                    }
                    return (
                      <>
                        {servisVar && <span style={{ fontSize: 12, color: "var(--red600, #dc2626)", fontWeight: 700 }}>Servis Ücreti: {fmtCur(sv.servisUcreti, sv.currency)}</span>}
                        {parcaVar && <span style={{ fontSize: 12, color: "var(--red600, #dc2626)", fontWeight: 700 }}>Parça Ücreti: {fmtCur(sv.parcaUcreti, sv.parcaCurrency)}</span>}
                      </>
                    );
                  })()}
                  {canDo("cust_service_payment") && (
                    <button onClick={() => onToggleServisOdendi(sv)}
                      style={{ fontSize: 10, fontWeight: 700, borderRadius: 5, padding: "2px 8px", cursor: "pointer", border: "1px solid", borderColor: sv.odendi === false ? "var(--redBr, #fecaca)" : "var(--grnBr, #bbf7d0)", background: sv.odendi === false ? "var(--redBg, #fef2f2)" : "var(--grnBg, #f0fdf4)", color: sv.odendi === false ? "var(--red600, #dc2626)" : "var(--grn700, #15803d)" }}>
                      {sv.odendi === false ? "Ödenmedi · işaretle: Ödendi" : "Ödendi"}
                    </button>
                  )}
                  <TahsilatGunuMetni kayitlar={[sv]} />
                </div>
              )}
            </div>
          </div>
        );
      })
    )}
  </KartBolum>
  );
};
