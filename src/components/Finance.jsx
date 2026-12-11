import { useState, useMemo, useEffect } from "react";
import { CURRENCIES, DEFAULT_KDV_RATES } from "../lib/constants";
import { fmt, fmtCur, fmtTR, parseMoney, kalipCountAtSale, isFaturali, isYurtIci, isAltuntasServisi, isServisUcretliMi, isParcaUcretliMi, kalipBorcTarafi, satisTahsilEdildi, satisUcretsizMi, tahsilBeklemeNedeni, resolveSatisYapan, altuntasParcaBedeli, tahsilEdilecekKdv, tahsilKdvOrani } from "../lib/utils";
import { usePagination } from "../hooks/usePagination";
import { Modal, Pagination, Icon, Btn, DateInput } from "./ui";
import { buildAylikRaporHtml } from "../lib/printTemplates";
import { GiderKasaRaporuDugmesi } from "./rapor/GiderKasaRaporuDugmesi";
import { hesaplaAylikRapor, oncekiAyStr } from "../lib/aylikRapor";
import { sahipsizHaric } from "../lib/sahipsiz";
import { yansitilanKomisyon } from "../lib/krediKarti";
import { trLower, aramaKelimeleri, kelimelerEslesir } from "../lib/utils";
import { customerHasAnyDebt, isCekVadesiGecmis, taksitGecikmisMi, isYedekParcaBorcluMu, yedekParcaBedeli, faturaBedeliOf, gercekSatisBedeli, satisGelirTarihi, satisOlayTarihi } from "../lib/utils";
// Spec 0184 R8, R8/2: para kutuları ve kırılımlar faturanın tarihinden (tek okuma yolu), adet kartları olay tarihinden.
const mt = (k) => satisGelirTarihi(k, satisOlayTarihi(k));
import { makeCanDo } from "../lib/permissions";
import { hesaplaGiderRaporu, kdvKarsilastir, yururlukKapsami, ayinSonGunu, tevkifatOzeti, turHaritasi } from "../lib/gider";
import { satisKdvAylar } from "../lib/giderKdv";
import { digerGelirOzeti, GELIR_METIN } from "../lib/digerGelir"; // spec 0170 R8
import { iadeOzeti, IADE_METIN } from "../lib/iade"; // spec 0171 R11
import { KdvKarsilastirmaKarti } from "./gider/KdvKarsilastirmaKarti";
import { Segment, KartBolum, BosDurum } from "./tasarim";

const RANGE_LABELS = { all: "Tüm Zamanlar", thisMonth: "Bu Ay", thisYear: "Bu Yıl", lastYear: "Geçen Yıl", custom: "Özel Tarih" };
// Spec 0113 R16/2 (Karar 9): ödendi işareti olan dört bedel kutusu tahsil edileni sayar; adlar ve ortak ek tek yerde.
export const TAHSIL_KART_ADLARI = {
  servis: "Tahsil Edilen Servis Ücreti",
  parca: "Tahsil Edilen Parça Ücreti",
  anlasmali: "Tahsil Edilen Anlaşmalı Servis Parçası",
  kalip: "Tahsil Edilen Extra Kalıp Bedeli",
};
export const TAHSIL_EK = "tahsil edilen tutar; tahsil edilmeyen, tarih filtresinden bağımsız Toplam Alacak kartında";
// Spec 0113 R10 (Karar 2): büyük kart karışık esaslıdır ve bunu söyler.
export const TOPLAM_BEDEL_ALT_YAZI = "Fabrika Satış Bedeli (satış anında) + tahsil edilen Servis, Parça ve Extra Kalıp (KDV hariç)";
export const TAHSIL_ALT_TOPLAM_ETIKETI = "Tahsil edilen alt toplamı (KDV hariç)";

export const Finance = ({ customers, services: servicesHam = [], dealers = [], partSales: partSalesHam = [], yedekParcaSatislar: yedekParcaHam = [], factory = null, kdvRates = DEFAULT_KDV_RATES, rates, payments: paymentsHam = [], teklifler = [], serverPermissions = null, giderYetki = false, giderler = [], giderTurleri = [], giderYururlukAy = null,
  // Spec 0047 R2: Aylık Gider ve Kasa Raporu düğmesi; veri App'in tek memosundan, yalnız kasa yetkisiyle.
  giderKasaRaporVerisi = null, kasaYetki = false,
  // Spec 0170 R8 (Karar 38): satışa bağlı olmayan gelirler; dönem kartı ve aylık rapor kutusu. Bütün Finans kullanıcılarına.
  digerGelirler = [], gelirTurleri = [],
  // Spec 0171 R11, Karar 43: satıştan iade; dönem kartı ve Ödenmesi Muhtemel KDV'den düşüm.
  iadeler = [] }) => {
  const canDoFin = makeCanDo(serverPermissions, "financeActions");
  // Sahipsiz kayıtlar (müşterisi artık olmayan servis/kalıp/yedek parça/ödeme) ekran hesaplarına
  // ve aylık rapora girmez — ikisi aynı süzgeci (lib/sahipsiz.js) kullanır ki rakamlar ayrışmasın.
  const { services, partSales, yedekParcaSatislar, payments } = useMemo(
    () => sahipsizHaric(customers, { services: servicesHam, partSales: partSalesHam, yedekParcaSatislar: yedekParcaHam, payments: paymentsHam }, dealers),
    [customers, dealers, servicesHam, partSalesHam, yedekParcaHam, paymentsHam]);
  // Tarih aralığı pilleri kullanıcı iznine bağlı — izinli aralık listesi
  const izinliAraliklar = Object.keys(RANGE_LABELS).filter(k => canDoFin("fin_range_" + k));
  const factoryName = factory?.name || "Altuntaş Makina";
  const [range, setRange] = useState("all"); // all | thisMonth | thisYear | lastYear | custom
  // Aktif aralık izinli değilse ilk izinli aralığa düş (hiç izin yoksa Bu Ay'a)
  useEffect(() => {
    if (izinliAraliklar.includes(range)) return;
    setRange(izinliAraliklar[0] || "thisMonth");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [izinliAraliklar.join(","), range]);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [moneyVisible, setMoneyVisible] = useState(false);
  // ── Aylık Faaliyet Raporu (yazdırma önizlemesi / PDF) ──
  const oncekiAy = (() => { const d = new Date(); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const [raporAy, setRaporAy] = useState(oncekiAy);
  const aylikRapor = () => {
    // Hesap motoru saf ve testli (src/lib/aylikRapor.js); seçilen ay + önceki ay birlikte
    // HAM dizilerle çağrılır: motor sahipsizleri kendisi ayıklar (sahipsizHaric) ve adedini
    // raporun altına not düşer; ekran için süzülmüş dizileri verirsek not hiç görünmez (görüldü).
    const veri = { customers, services: servicesHam, partSales: partSalesHam, payments: paymentsHam, teklifler, dealers, yedekParcaSatislar: yedekParcaHam, digerGelirler, gelirTurleri, iadeler };
    const secenekler = { factoryName, kdvRates, factory, rates };
    const rapor = hesaplaAylikRapor(veri, raporAy, secenekler);
    rapor.onceki = hesaplaAylikRapor(veri, oncekiAyStr(raporAy), secenekler);
    const html = buildAylikRaporHtml(rapor, factory);
    if (window.appPrint?.printHtml) window.appPrint.printHtml(html, null, `Aylik-Rapor-${raporAy}.pdf`);
  };
  const M = v => moneyVisible ? v : "———";
  // Spec 0170 R8, C5 (AC-10, AC-44): dönem toplamı motordan, ekranın tarih aralığıyla (iki uç dahil). Kayıt yoksa kart çizilmez (R14).
  const { gelir: digerGelir, iade: iadeDonem } = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const ay = `${y}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const aralik = range === "thisMonth" ? { baslangic: `${ay}-01`, bitis: ayinSonGunu(ay) }
      : range === "thisYear" ? { baslangic: `${y}-01-01`, bitis: `${y}-12-31` }
      : range === "lastYear" ? { baslangic: `${y - 1}-01-01`, bitis: `${y - 1}-12-31` }
      : range === "custom" ? { baslangic: customStart || null, bitis: customEnd || null } : {};
    return { gelir: digerGelirOzeti(digerGelirler, gelirTurleri, aralik), iade: iadeOzeti(iadeler, aralik, { customers }) };
  }, [digerGelirler, gelirTurleri, iadeler, customers, range, customStart, customEnd]);
  // KDV Karşılaştırması (spec 0001 R9, AC-14/15/29/30, plan K1/K10): Aylık Rapor seçicisiyle AYNI aya bağlı.
  // Satış KDV'si aylık rapor motorundan (aylikRapor ile aynı ham diziler), indirilecek KDV gider motorundan.
  // Yalnız gider yetkisiyle hesaplanır ve çizilir; mevcut "Ödenmesi Muhtemel KDV" kartı değişmez.
  const kdvKarsilastirma = useMemo(() => {
    if (!giderYetki || !raporAy) return null;
    const aralik = { baslangic: `${raporAy}-01`, bitis: ayinSonGunu(raporAy) };
    if (yururlukKapsami(aralik, giderYururlukAy).durum === "oncesi") return { durum: "oncesi" };
    const gr = hesaplaGiderRaporu({ giderler, turler: giderTurleri, yururlukAy: giderYururlukAy }, aralik);
    const veri = { customers, services: servicesHam, partSales: partSalesHam, payments: paymentsHam, teklifler, dealers, yedekParcaSatislar: yedekParcaHam };
    const { kdv: hesaplanan, aliciBeyan, ertelenen, istisnaMatrahi } = satisKdvAylar(veri, [raporAy], { factoryName, kdvRates, factory, rates });
    // Spec 0075 R28 (B-5, S9): KDV2 yalnız bilgi satırıdır; değer motordan, Giderler'deki kartla aynı kaynak.
    // Spec 0079 R31: tevkifatlı satışta alıcının beyan edeceği KDV de bilgi satırıdır (farka eklenmez), iki ekranda aynı kaynak.
    return { durum: "tamam", sonuc: kdvKarsilastir(hesaplanan, gr.indirilecekKdv, tevkifatOzeti(gr.kalemler, turHaritasi(giderTurleri)).kesilenK / 100, aliciBeyan.TRY || 0, { ertelenenKdvTL: ertelenen.TRY || 0, istisnaMatrahiTL: istisnaMatrahi?.TRY || 0 }) }; // spec 0114 R18, C11; spec 0164 R15/2
  }, [giderYetki, raporAy, giderler, giderTurleri, giderYururlukAy, customers, servicesHam, partSalesHam, paymentsHam, teklifler, dealers, yedekParcaHam, factoryName, kdvRates, factory, rates]);

  // Yaklaşık TL karşılığı — döviz kurları App.jsx'te tek noktadan çekilip prop olarak gelir,
  // bir {TRY,USD,EUR} nesnesini TL'ye çevirip toplar. Hesaplama dışında render'da da (MultiCard) kullanılıyor.
  const toTL = (obj) => {
    let sum = obj.TRY || 0;
    if (rates) {
      if (rates.usd) sum += (obj.USD || 0) * rates.usd;
      if (rates.eur) sum += (obj.EUR || 0) * rates.eur;
    }
    return sum;
  };

  // Tüm ağır hesaplamalar burada toplanıp memoize ediliyor — customers/services/partSales
  // büyüdükçe (binlerce kayıt) her render'da yeniden hesaplanmasın diye. İç mantık değişmedi,
  // sadece bir useMemo içine taşındı.
  const {
    totalMakina, totalKalip, satilanExtraKalipSayisi, satilanYedekParcaSayisi,
    gercekCiro, komisyon, toplamBedelKdv,
    odenmesiMuhtemel, alacak, modelRows, sellerRows, monthly, maxMonthly,
    toplamCiromuzNet, servisUcretiNet, parcaUcretiNet, toplamExtraKalipNet, faturaBedeliToplam,
    anlasmaliParcaSatisiNet, kdvAnlasmaliParca,
    kdvMakina, kdvServis, kdvParca, kdvKalip,
    bankaKomisyonu, krediKartiSatisNet, krediKartiSatisKdv,
  } = useMemo(() => {
    // Tarih aralığı sınırlarını hesapla — tarihler "YYYY-MM-DD" string olarak saklanıyor
    // (<DateInput> formatı); bunu new Date(iso) ile parse edip getFullYear()/getMonth()
    // kullanmak, tarihsiz-saat ISO string'lerinin UTC olarak yorumlanması yüzünden yerel saat dilimine
    // göre (özellikle UTC'nin gerisindeki dilimlerde) bir gün kayma riski taşıyordu — ay/yıl sınırındaki
    // bir kayıt yanlış aya/yıla sayılabilirdi. Bunun yerine string'in kendisi üzerinde (saat dilimine
    // bağlı olmayan) doğrudan karşılaştırma yapılıyor.
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth(); // 0-indeksli (yerel tarih — Date nesnesinin kendisi UTC'ye çevrilmiyor)
    const thisMonthKey = `${y}-${String(m + 1).padStart(2, "0")}`;
    const inRange = (iso) => {
      if (!iso) return range === "all";
      const s = String(iso);
      if (range === "all") return true;
      if (range === "thisMonth") return s.slice(0, 7) === thisMonthKey;
      if (range === "thisYear") return s.slice(0, 4) === String(y);
      if (range === "lastYear") return s.slice(0, 4) === String(y - 1);
      if (range === "custom") {
        if (customStart && s < customStart) return false;
        if (customEnd && s > customEnd) return false;
        return true;
      }
      return true;
    };

    // Satışları tarihe göre filtrele (installDate baz alınır) — 2. el devir olsa bile orijinal
    // satışın bedeli/adedi sayılmaya devam eder (isResale finans hesaplarını etkilemiyor)
    const sales = customers.filter(c => inRange(mt(c))); // spec 0184 R8: para kümesi
    const svcInRange = services.filter(s => inRange(mt(s)));
    const kalipSatisInRange = partSales.filter(p => p.tur === "Kalıp" && inRange(mt(p))); // Extra Kalıp sekmesindeki satışlar
    const yedekParcaSatisInRange = partSales.filter(p => p.tur === "YedekParca" && inRange(mt(p))); // Bağımsız yedek parça satışları
    // Yeni yedek parça (kargo ve fabrika teslim) satışları — alıcı bayi VEYA müşteri (ayrı dizi, partSales'ten bağımsız).
    const yedekParcaKargoInRange = (yedekParcaSatislar || []).filter(s => !s.deletedAt && inRange(mt(s)));
    // Spec 0184 R8/2, R14/2: adet kartlarının kümeleri olay tarihinden (raporun teslim adediyle aynı ay).
    const teslimSales = customers.filter(c => inRange(c.installDate));
    const svcAdet = services.filter(s => inRange(s.date));
    const kalipAdet = partSales.filter(p => p.tur === "Kalıp" && inRange(p.tarih));
    const yedekParcaSatisAdet = partSales.filter(p => p.tur === "YedekParca" && inRange(p.tarih));
    const yedekParcaKargoAdet = (yedekParcaSatislar || []).filter(s => !s.deletedAt && inRange(s.tarih));
    const kargoBedel = yedekParcaBedeli; // spec 0095 C1: tek okuma yolu (ücretsizde sıfır)

    // ── ADETLER ──
    const totalMakina = teslimSales.length;
    // Satıştaki ilk kaliplar listesi extra sayılmaz (kalipCountAtSale partSaleId'li satırları hariç tutar) —
    // yoksa Extra Kalıp Satışı'ndan eklenen kalıp hem burada hem satilanExtraKalipSayisi'de çift sayılırdı.
    const totalKalip = teslimSales.reduce((sum, c) => sum + kalipCountAtSale(c), 0);
    const satilanExtraKalipSayisi = kalipAdet.length;
    // Servis kayıtlarındaki değişen parçalar + bağımsız yedek parça satışları (miktar toplamı)
    const satilanYedekParcaSayisi = svcAdet.reduce((sum, s) => sum + (s.degisenParcalar?.length || 0), 0)
      + yedekParcaSatisAdet.reduce((sum, p) => sum + (parseInt(p.miktar) || 1), 0)
      + yedekParcaKargoAdet.reduce((sum, s) => sum + (parseInt(s.miktar) || 1), 0);

    // ── PARA (TUTAR) — para birimi başına ayrı topla ──
    const empty3 = () => ({ TRY: 0, USD: 0, EUR: 0 });
    const cur = (x) => (CURRENCIES.includes(x) ? x : "TRY"); // eski kayıtlar TRY
    const gercekCiro = empty3();   // gerçek satış bedelleri (fiili ciro)
    const komisyon = empty3(), toplamCiro = empty3();
    const faturaBedeliToplam = empty3(); // resmi faturada yazan tutar (KDV hariç — KDV'si kdvMakina'da)
    // Spec 0113 R14/2: iki paralel birikim kümesi. TAHSİL kümesi (servisUcreti, parcaUcreti, anlasmaliParcaSatisi,
    // kalipSatisi ve kdvServis/kdvParca/kdvAnlasmaliParca/kdvKalip) dört bedel kutusunu, kendi KDV satırlarını ve "Toplam
    // Bedel" kartının dört bileşenini besler: yalnız tahsil edilmiş kayıt (satisTahsilEdildi, `bugun` geçilmez, R2/4).
    // TAHAKKUK kümesi (*Tahakkuk) yalnız "Ödenmesi Muhtemel KDV" kartını besler (KDV fatura kesilince doğar, R13).
    const kdvMakina = empty3(), kdvServis = empty3(), kdvParca = empty3(), kdvKalip = empty3();
    const kdvServisTahakkuk = empty3(), kdvParcaTahakkuk = empty3(), kdvAnlasmaliTahakkuk = empty3(), kdvKalipTahakkuk = empty3();
    const tahsil = (r) => satisTahsilEdildi(r); // tek tanım (C1); bugün argümanı yok, alacak tarafıyla aynı varsayılan
    // Faturasız satışlarda fatura bedeli kasıtlı olarak gerçek satış bedelinden daha düşük tutulabiliyor
    // (bkz. müşteri formundaki "Gerçek bedelden farklı olabilir" notu) — bu yüzden "gelir" sayılırken
    // her zaman gerçek bedel (Fabrika Satış Bedeli, yoksa faturaya düş) kullanılmalı, ham faturaBedeli değil.
    const gercekBedel = gercekSatisBedeli; // tek kural (utils), aylık rapor ve makina kârlılığıyla aynı
    // Kredi kartı komisyonu müşteriye yansıtıldıysa (option B) komisyon da KDV matrahında → o makinaya ait
    // yansıtılan komisyonların KDV'si fatura KDV'sine eklenir (üstteki KDV kutusu / Kalan Borç ile aynı).
    const kartKomisyonKdv = (c) => {
      if (!(isFaturali(c.faturali) && isYurtIci(c.faturali))) return 0;
      const kom = (payments || []).reduce((s, p) => s + (p.customerId === c.id && p.yontem === "Kredi Kartı" && p.kartKomisyonu && p.kartKomisyonu.yansitildi ? Number(p.kartKomisyonu.toplamKesinti) || 0 : 0), 0);
      return tahsilEdilecekKdv(c.faturali, kom, mt(c), kdvRates, c); // spec 0079 R12: komisyon KDV'si de tevkifata tabi
    };
    sales.forEach(c => {
      const k = cur(c.currency);
      const gercek = gercekBedel(c);
      const kdvTutar = tahsilEdilecekKdv(c.faturali, c.faturaBedeli, mt(c), kdvRates, c) + kartKomisyonKdv(c);
      gercekCiro[k] += gercek;
      // Komisyon principal'i Toplam Bedel'e girmez (bankaya gider); yalnız KDV'si (option B) matrahta.
      toplamCiro[k] += parseMoney(c.fabrikaSatisBedeli) + kdvTutar;
      komisyon[k] += parseMoney(c.komisyon);
      faturaBedeliToplam[k] += faturaBedeliOf(c);
      kdvMakina[k] += kdvTutar;
    });
    // Anlaşmalı bir firma yaptıysa servis ücretini müşteri o firmaya öder, Altuntaş'a değil —
    // bu yüzden bu ciroya hiç dahil edilmez (ücret yine de geçmişte/kayıtta bilgi amaçlı görünür).
    const servisUcreti = empty3();
    svcInRange.filter(s => (s.type === "Garanti Dışı" || s.type === "Periyodik Bakım") && isAltuntasServisi(s, factoryName)).forEach(s => {
      const kdv = tahsilEdilecekKdv(s.faturaTipi, s.servisUcreti, mt(s), kdvRates, s);
      kdvServisTahakkuk[cur(s.currency)] += kdv;
      if (!tahsil(s)) return; // spec 0113 R1, R5: servisin tek ödeme işareti işçiliği ve parçayı birlikte düşürür
      servisUcreti[cur(s.currency)] += parseMoney(s.servisUcreti) + kdv;
      kdvServis[cur(s.currency)] += kdv;
    });
    // isParcaUcretliMi kullanılıyor (ham !parcaUcretsizMi yerine) — anlaşmalı serviste dışarıdan
    // tedarik edilen parçalara girilen ücret (geçmişte görünsün diye serbestçe girilebilir) burada
    // hiç sayılmamalı, parça gerçekten Altuntaş'tan alınmadıysa Altuntaş'ın geliri değildir.
    // Ayrıca isAltuntasServisi kontrolü de var: anlaşmalı firmaya satılan parçalar (Altuntaş'tan
    // alınmış olsalar da) burada değil, ayrı "Anlaşmalı Servislere Satılan Parça Bedeli" kartında
    // sayılır — aksi halde aynı satış iki karta birden girip toplamı şişirirdi.
    const parcaUcreti = empty3();
    // Anlaşmalı servis firmalarına satılan parça bedeli — Tahsil Edilen Parça Ücreti kartından ayrı,
    // çift sayılmayan bir kırılım (anlaşmalı firma Altuntaş'tan gerçekten parça satın aldıysa, bkz. isAltuntasServisi).
    const anlasmaliParcaSatisi = empty3();
    const kdvAnlasmaliParca = empty3();
    svcInRange.forEach(s => {
      if (isParcaUcretliMi(s)) {
        const bedel = altuntasParcaBedeli(s);
        const kdv = tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s);
        (isAltuntasServisi(s, factoryName) ? kdvParcaTahakkuk : kdvAnlasmaliTahakkuk)[cur(s.parcaCurrency)] += kdv;
        if (!tahsil(s)) return;
        if (isAltuntasServisi(s, factoryName)) {
          parcaUcreti[cur(s.parcaCurrency)] += bedel + kdv;
          kdvParca[cur(s.parcaCurrency)] += kdv;
        } else {
          anlasmaliParcaSatisi[cur(s.parcaCurrency)] += bedel + kdv;
          kdvAnlasmaliParca[cur(s.parcaCurrency)] += kdv;
        }
      }
    });
    // Kredi kartı komisyonu müşteriye yansıtıldıysa (servis+parça matrahına gömülü, yansitildi=true),
    // komisyon banka gideridir; servis cirosuna girmemeli. İşçilik/parça oranında düşülür (KDV değişmez).
    svcInRange.forEach(s => {
      if (!tahsil(s)) return; // spec 0113 R7: komisyon yalnız kutuda sayılan (tahsil edilmiş) kayıttan düşülür
      const yk = yansitilanKomisyon(s);
      if (yk <= 0) return;
      const isc = isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0;
      const par = isParcaUcretliMi(s) ? altuntasParcaBedeli(s) : 0;
      const tot = isc + par;
      if (tot <= 0) return;
      if (isc > 0) servisUcreti[cur(s.currency)] -= yk * isc / tot;
      if (par > 0) (isAltuntasServisi(s, factoryName) ? parcaUcreti : anlasmaliParcaSatisi)[cur(s.parcaCurrency)] -= yk * par / tot;
    });
    // Yedek parça (kargo) satışları: müşteriye satış → Toplam Parça Ücreti; bayiye satış → Anlaşmalı/Bayi Parça.
    yedekParcaKargoInRange.forEach(s => {
      const bedel = kargoBedel(s);
      if (bedel <= 0) return;
      const k = cur(s.currency), kdv = tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s), yk = yansitilanKomisyon(s);
      (s.aliciTipi === "musteri" ? kdvParcaTahakkuk : kdvAnlasmaliTahakkuk)[k] += kdv;
      if (!tahsil(s)) return; // spec 0113 R6
      if (s.aliciTipi === "musteri") { parcaUcreti[k] += bedel + kdv - yk; kdvParca[k] += kdv; }
      else { anlasmaliParcaSatisi[k] += bedel + kdv - yk; kdvAnlasmaliParca[k] += kdv; }
    });
    const kalipSatisi = empty3(); // Extra Kalıp sekmesinde sonradan verilen kalıplar
    kalipSatisInRange.forEach(p => {
      const kdv = tahsilEdilecekKdv(p.faturaTipi, p.ucret, mt(p), kdvRates, p);
      kdvKalipTahakkuk[cur(p.currency)] += kdv; // plan turu Karar 20: tahakkuk KDV kartı ücretsiz kalıpta da değişmez
      // Spec 0113 R8/2: ücretsiz işaretli kalıp bedeli tahsil edilmiş bir satış değildir; ödendi işaretli olsa da kutuya girmez.
      if (satisUcretsizMi(p) || !tahsil(p)) return;
      // Yansıtılan komisyon KDV matrahına dahil (p.ucret grossed) ama ciro değil → banka gideri, düş.
      kalipSatisi[cur(p.currency)] += parseMoney(p.ucret) + kdv - yansitilanKomisyon(p);
      kdvKalip[cur(p.currency)] += kdv;
    });


    // ── 3 büyük özet kartı ──
    const sumObj = (...objs) => {
      const r = empty3();
      objs.forEach(o => CURRENCIES.forEach(k => { r[k] += o[k] || 0; }));
      return r;
    };
    const subObj = (a, b) => {
      const r = empty3();
      CURRENCIES.forEach(k => { r[k] = (a[k] || 0) - (b[k] || 0); });
      return r;
    };
    // anlasmaliParcaSatisi/kdvAnlasmaliParca de dahil — Tahsil Edilen Parça Ücreti kartında ayrı
    // gösteriliyor olması bu satışın Altuntaş cirosu olmadığı anlamına gelmiyor, sadece tahsilatın
    // müşteriden değil anlaşmalı firmadan yapıldığı anlamına geliyor (bkz. isAltuntasServisi).
    // Spec 0113 R10, R10/2: makina bileşeni tahakkuk, dört bileşen tahsil kümesinden; kartın KDV satırı kendi bileşenlerinin KDV'si.
    const toplamCiromuz = sumObj(toplamCiro, servisUcreti, parcaUcreti, anlasmaliParcaSatisi, kalipSatisi);
    const toplamBedelKdv = sumObj(kdvMakina, kdvServis, kdvParca, kdvAnlasmaliParca, kdvKalip);
    const odenmesiMuhtemel = sumObj(kdvMakina, kdvServisTahakkuk, kdvParcaTahakkuk, kdvAnlasmaliTahakkuk, kdvKalipTahakkuk);

    // KDV'siz görünüm: kartların ana rakamı KDV hariç, KDV kartın altında ayrıca gösterilir
    // (Ödenmesi Muhtemel KDV ve Toplam Alacak hariç — ikisi de kapsam dışı, ayrı sebeplerle:
    // ilki zaten KDV'nin kendisi, ikincisi müşterinin kendi kalanBorc'undaki KDV payı ödemeler
    // ana para/KDV ayrımı yapmadan düşüldüğü için tam doğru ayrıştırılamıyor).
    const toplamCiromuzNet = subObj(toplamCiromuz, toplamBedelKdv);
    const servisUcretiNet = subObj(servisUcreti, kdvServis);
    const parcaUcretiNet = subObj(parcaUcreti, kdvParca);
    const toplamExtraKalipNet = subObj(kalipSatisi, kdvKalip);
    const anlasmaliParcaSatisiNet = subObj(anlasmaliParcaSatisi, kdvAnlasmaliParca);

    // ── Toplam Ödenen Banka Komisyonu — dönemdeki TÜM kredi kartlı ödeme/satışların komisyon snapshot'ı
    // (müşteriye yansıtılan dahil; banka her durumda keser). Bir gider kalemi olarak gösterilir. Para birimi başına.
    const bankaKomisyonu = empty3();
    const komisyonTopla = (rec) => {
      const kk = rec && rec.kartKomisyonu;
      if (rec?.yontem === "Kredi Kartı" && kk) {
        const t = Number(kk.toplamKesinti) || 0;
        if (t > 0) bankaKomisyonu[cur(rec.currency)] += t;
      }
    };
    kalipSatisInRange.forEach(komisyonTopla);
    yedekParcaSatisInRange.forEach(komisyonTopla);
    yedekParcaKargoInRange.forEach(komisyonTopla);
    svcInRange.forEach(komisyonTopla);   // kredi kartlı servisler
    (payments || []).filter(p => inRange(p.tarih)).forEach(komisyonTopla);

    // ── Toplam Kredi Kartı ile Satış — yalnızca ödeme yöntemi Kredi Kartı olan satış/tahsilatların toplamı.
    // Kart, KDV DAHİL tutardan çekilir; ama kart (Tahsil Edilen Parça Ücreti gibi) KDV HARİÇ gösterilir:
    // ana rakam = matrah (KDV hariç), KDV altta ayrıca. krediKartiSatisKdv o KDV'yi toplar. Makina ödemesinde
    // (payment) fatura tipi olmadığından KDV, müşterinin efektif KDV oranıyla (KDV/(KDV dahil satış tabanı)) ayrılır.
    const krediKartiSatis = empty3(), krediKartiSatisKdv = empty3();
    const kartEkle = (k, bedel, kdv) => { krediKartiSatis[k] += bedel + kdv; krediKartiSatisKdv[k] += kdv; };
    [...kalipSatisInRange, ...yedekParcaSatisInRange].forEach(p => {
      if (p.yontem === "Kredi Kartı") kartEkle(cur(p.currency), parseMoney(p.ucret), tahsilEdilecekKdv(p.faturaTipi, p.ucret, mt(p), kdvRates, p));
    });
    yedekParcaKargoInRange.forEach(s => {
      if (s.yontem === "Kredi Kartı") { const bedel = kargoBedel(s); kartEkle(cur(s.currency), bedel, tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s)); }
    });
    svcInRange.forEach(s => {
      if (s.yontem !== "Kredi Kartı") return;
      const bedel = parseMoney(s.servisUcreti) + (s.parcaUcretsizMi ? 0 : parseMoney(s.parcaUcreti)); // servis + ücretli parça
      if (bedel > 0) kartEkle(cur(s.currency), bedel, tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s));
    });
    (payments || []).filter(p => inRange(p.tarih)).forEach(p => {
      if (p.yontem !== "Kredi Kartı") return;
      const tutar = parseMoney(p.tutar);
      const c = customers.find(x => x.id === p.customerId);
      // Makina kredi kartı ödemesi faturalı yurtiçide KDV DAHİL saklanır (yansıtmada mal + komisyon dahil KDV).
      // İçindeki KDV: tutar = mal + (mal+komisyon)×oran → mal = (tutar − komisyon×oran)/(1+oran), KDV = tutar − mal.
      const oran = c ? tahsilKdvOrani(c.faturali, p.tarih, kdvRates, c) : 0; // % (spec 0079 revizyon 2: müşterinin ödediği KDV oranı)
      const kom = (p.kartKomisyonu && p.kartKomisyonu.yansitildi) ? Number(p.kartKomisyonu.toplamKesinti) || 0 : 0;
      const mal = oran > 0 ? (tutar - kom * oran / 100) / (1 + oran / 100) : tutar;
      kartEkle(cur(p.currency), mal, tutar - mal);
    });
    const krediKartiSatisNet = subObj(krediKartiSatis, krediKartiSatisKdv); // KDV hariç (kart KDV dahilinden KDV düşülmüş)

    // Toplam Alacağımız — tarih filtresinden bağımsız, her zaman güncel/anlık bakiye
    const alacak = empty3();
    customers.forEach(c => { alacak[cur(c.currency)] += Math.max(parseMoney(c.kalanBorc), 0); });
    // Toplam Alacak — kime borçlu olunduğundan bağımsız, Altuntaş'a ödenmemiş her tutar (işçilik
    // sadece Altuntaş'ın kendi serviysiyse, parça ücreti ise kim yaptıysa yapsın — bkz. isServisBorcluMu'nun
    // müşteri-odaklı tanımından farklı olarak burada anlaşmalı firmanın üstlendiği parça borcu da dahildir).
    services.filter(s => (isServisUcretliMi(s, factoryName) || isParcaUcretliMi(s)) && !satisTahsilEdildi(s)).forEach(s => {
      const servisVar = isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0;
      const parcaVar = isParcaUcretliMi(s) ? altuntasParcaBedeli(s) : 0;
      const toplam = servisVar + parcaVar;
      alacak[cur(s.currency)] += toplam + tahsilEdilecekKdv(s.faturaTipi, toplam, mt(s), kdvRates, s);
    });
    // Spec 0007 (K2): ücretsiz kalıp hiçbir yerde borç değildir; toplam, borçlu tarafından bağımsız (atıf tutarı değiştirmez).
    partSales.filter(p => kalipBorcTarafi(p, factoryName)).forEach(p => {
      alacak[cur(p.currency)] += parseMoney(p.ucret) + tahsilEdilecekKdv(p.faturaTipi, p.ucret, mt(p), kdvRates, p);
    });
    // Ödenmemiş yedek parça (kargo ve fabrika teslim) satışları — bayi + müşteri (alacak anlık bakiye: tarih filtresiz).
    // Çek ile ödenip henüz tahsil edilmemiş olanlar da borç (isYedekParcaBorcluMu → satisTahsilEdildi).
    (yedekParcaSatislar || []).filter(s => isYedekParcaBorcluMu(s)).forEach(s => {
      const bedel = kargoBedel(s);
      if (bedel <= 0) return;
      alacak[cur(s.currency)] += bedel + tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s);
    });

    // ── MODEL BAZLI KIRILIM (gelir ≈ TL karşılığı) ──
    const byModel = {};
    sales.forEach(c => {
      const k = c.model || "Belirtilmemiş";
      if (!byModel[k]) byModel[k] = { adet: 0, gelir: 0 };
      byModel[k].adet += 1;
      const o = empty3(); o[cur(c.currency)] = gercekBedel(c);
      byModel[k].gelir += toTL(o);
    });
    // Adet bazlı sıralama: en çok satılan model en üstte (eşitlikte gelire göre).
    const modelRows = Object.entries(byModel).sort((a, b) => b[1].adet - a[1].adet || b[1].gelir - a[1].gelir);

    // ── SATICI/BAYİ BAZLI KIRILIM (gelir ≈ TL karşılığı) ──
    const bySeller = {};
    sales.forEach(c => {
      const k = resolveSatisYapan(c.satisYapan, factory) || "Belirtilmemiş";
      if (!bySeller[k]) bySeller[k] = { adet: 0, gelir: 0 };
      bySeller[k].adet += 1;
      const g = empty3(); g[cur(c.currency)] = gercekBedel(c);
      bySeller[k].gelir += toTL(g);
    });
    // Adet bazlı sıralama: en çok satış yapan en üstte (eşitlikte gelire göre).
    const sellerRows = Object.entries(bySeller).sort((a, b) => b[1].adet - a[1].adet || b[1].gelir - a[1].gelir);

    // ── AYLIK TREND (son 12 ay, satış geliri ≈ TL karşılığı) ──
    const monthly = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(y, m - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("tr-TR", { month: "short", year: "2-digit" });
      let gelir = 0;
      customers.forEach(c => {
        if (mt(c) && mt(c).slice(0, 7) === key) { // spec 0184 plan Karar 2: gelir trendi para tarafıdır
          const o = empty3(); o[cur(c.currency)] = gercekBedel(c);
          gelir += toTL(o);
        }
      });
      monthly.push({ label, gelir });
    }
    const maxMonthly = Math.max(...monthly.map(x => x.gelir), 1);

    return {
      totalMakina, totalKalip, satilanExtraKalipSayisi, satilanYedekParcaSayisi,
      gercekCiro, komisyon, toplamBedelKdv,
      odenmesiMuhtemel, alacak, modelRows, sellerRows, monthly, maxMonthly,
      toplamCiromuzNet, servisUcretiNet, parcaUcretiNet, toplamExtraKalipNet, faturaBedeliToplam,
      anlasmaliParcaSatisiNet, kdvAnlasmaliParca,
      kdvMakina, kdvServis, kdvParca, kdvKalip,
      bankaKomisyonu, krediKartiSatisNet, krediKartiSatisKdv,
    };
     
  }, [customers, services, partSales, yedekParcaSatislar, payments, range, customStart, customEnd, kdvRates, rates, factoryName]);

  const { page: modelPage, setPage: setModelPage, paged: modelRowsPaged, perPage: MODEL_PER_PAGE } = usePagination(modelRows, 10);
  const { page: sellerPage, setPage: setSellerPage, paged: sellerRowsPaged, perPage: SELLER_PER_PAGE } = usePagination(sellerRows, 10);

  const [showAnlasmaliModal, setShowAnlasmaliModal] = useState(false);
  const [anlasmaliSearch, setAnlasmaliSearch] = useState("");
  const [showKartModal, setShowKartModal] = useState(false);
  const [kartSearch, setKartSearch] = useState("");

  const anlasmaliServisDetay = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const thisMonthKey = `${y}-${String(m + 1).padStart(2, "0")}`;
    const inR = (iso) => {
      if (!iso) return range === "all";
      const s = String(iso);
      if (range === "all") return true;
      if (range === "thisMonth") return s.slice(0, 7) === thisMonthKey;
      if (range === "thisYear") return s.slice(0, 4) === String(y);
      if (range === "lastYear") return s.slice(0, 4) === String(y - 1);
      if (range === "custom") {
        if (customStart && s < customStart) return false;
        if (customEnd && s > customEnd) return false;
        return true;
      }
      return true;
    };
    return services
      .filter(s => !s.deletedAt && inR(mt(s)) && isParcaUcretliMi(s) && !isAltuntasServisi(s, factoryName))
      .map(s => {
        const cust = customers.find(c => String(c.id) === String(s.customerId));
        const ucret = altuntasParcaBedeli(s);
        const kdv = tahsilEdilecekKdv(s.faturaTipi, ucret, mt(s), kdvRates, s);
        return {
          id: s.id,
          tarih: mt(s) || "",
          firmaAdi: cust?.name || "—",
          islemFirma: s.islemFirma || "—",
          parcaUcreti: ucret,
          kdv,
          currency: s.parcaCurrency || "TRY",
          // Spec 0113 R18/2: sütun türetilmiş ölçütten (kartla aynı), ödendi işaretli ama beklemedeyse nedeniyle; satır süzülmez.
          tahsilEdildi: satisTahsilEdildi(s),
          neden: tahsilBeklemeNedeni(s),
        };
      })
      .sort((a, b) => b.tarih.localeCompare(a.tarih));
  }, [services, customers, range, customStart, customEnd, factoryName, kdvRates]);

  // Spec 0113 R18 (Karar 6): pencerenin kendi kapsamı için tahsil edilen alt toplamı (arama süzgecinden bağımsız, para birimi başına).
  const anlasmaliTahsilToplami = useMemo(() => {
    const r = {};
    // Kartla aynı para birimi kuralı: tanınmayan birim TL kovasına (Finans'ın cur() kuralı; triyaj, AC-25 ile AC-26 birlikte).
    anlasmaliServisDetay.filter(x => x.tahsilEdildi).forEach(x => { const k = CURRENCIES.includes(x.currency) ? x.currency : "TRY"; r[k] = (r[k] || 0) + x.parcaUcreti; });
    return r;
  }, [anlasmaliServisDetay]);

  const anlasmaliFiltered = useMemo(() => {
    if (!anlasmaliSearch.trim()) return anlasmaliServisDetay;
    // Spec 0149 R5/2: kelime kuralı, normalleştirici bugünkü Türkçe küçültme (harf sadeleştirmesi yok, X9).
    const kelimeler = aramaKelimeleri(anlasmaliSearch, trLower);
    return anlasmaliServisDetay.filter(r => kelimelerEslesir(kelimeler, [r.firmaAdi, r.islemFirma], trLower));
  }, [anlasmaliServisDetay, anlasmaliSearch]);

  const { page: anlasmaliPage, setPage: setAnlasmaliPage, paged: anlasmaliPaged, perPage: ANLASMALI_PER_PAGE } = usePagination(anlasmaliFiltered, 10);

  // Kredi kartı ile satış detayı — "Toplam Kredi Kartı ile Satış" kartına tıklayınca açılır (anlaşmalı
  // detay ile aynı desen). Kartın toplamını oluşturan tüm kaynaklar: makina ödemesi (payment) + Extra
  // Kalıp / yedek parça (partSales) + yedek parça (kargo) + servis — yalnız ödeme yöntemi Kredi Kartı.
  // Satır tutarı KDV DAHİL karttan çekilen tutardır; KDV ayrı kolon.
  const krediKartiDetay = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const thisMonthKey = `${y}-${String(m + 1).padStart(2, "0")}`;
    const inR = (iso) => {
      if (!iso) return range === "all";
      const s = String(iso);
      if (range === "all") return true;
      if (range === "thisMonth") return s.slice(0, 7) === thisMonthKey;
      if (range === "thisYear") return s.slice(0, 4) === String(y);
      if (range === "lastYear") return s.slice(0, 4) === String(y - 1);
      if (range === "custom") { if (customStart && s < customStart) return false; if (customEnd && s > customEnd) return false; return true; }
      return true;
    };
    const custAd = (id) => customers.find(c => String(c.id) === String(id))?.name || "—";
    const dealerAd = (id) => dealers.find(d => String(d.id) === String(id))?.name || "—";
    const kargoBedel = yedekParcaBedeli; // spec 0095 C1
    const rows = [];
    (partSales || []).filter(p => !p.deletedAt && p.yontem === "Kredi Kartı" && !p.ucretsizMi && inR(mt(p))).forEach(p => {
      const kdv = tahsilEdilecekKdv(p.faturaTipi, p.ucret, mt(p), kdvRates, p);
      rows.push({ id: "ps" + p.id, tarih: mt(p) || "", firma: custAd(p.customerId), kaynak: p.tur === "YedekParca" ? "Yedek parça" : "Extra kalıp", tutar: parseMoney(p.ucret) + kdv, kdv, currency: p.currency || "TRY" });
    });
    (yedekParcaSatislar || []).filter(s => !s.deletedAt && s.yontem === "Kredi Kartı" && inR(mt(s))).forEach(s => {
      const bedel = kargoBedel(s); const kdv = tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s);
      const firma = s.aliciTipi === "musteri" ? custAd(s.musteriId) : s.disFirma ? (s.disFirmaAd || "Dış firma") : dealerAd(s.dealerId);
      rows.push({ id: "yk" + s.id, tarih: mt(s) || "", firma, kaynak: "Yedek parça (kargo ve fabrika teslim)", tutar: bedel + kdv, kdv, currency: s.currency || "TRY" });
    });
    (services || []).filter(s => !s.deletedAt && s.yontem === "Kredi Kartı" && inR(mt(s))).forEach(s => {
      const bedel = parseMoney(s.servisUcreti) + (s.parcaUcretsizMi ? 0 : parseMoney(s.parcaUcreti));
      if (bedel <= 0) return;
      const kdv = tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s);
      rows.push({ id: "sv" + s.id, tarih: mt(s) || "", firma: custAd(s.customerId), kaynak: "Servis", tutar: bedel + kdv, kdv, currency: s.currency || "TRY" });
    });
    (payments || []).filter(p => !p.deletedAt && p.yontem === "Kredi Kartı" && inR(p.tarih)).forEach(p => {
      const tutar = parseMoney(p.tutar);
      const c = customers.find(x => x.id === p.customerId);
      const oran = c ? tahsilKdvOrani(c.faturali, p.tarih, kdvRates, c) : 0;
      const kom = (p.kartKomisyonu && p.kartKomisyonu.yansitildi) ? Number(p.kartKomisyonu.toplamKesinti) || 0 : 0;
      const mal = oran > 0 ? (tutar - kom * oran / 100) / (1 + oran / 100) : tutar;
      rows.push({ id: "pm" + p.id, tarih: p.tarih || "", firma: custAd(p.customerId), kaynak: "Makina ödemesi", tutar, kdv: tutar - mal, currency: p.currency || "TRY" });
    });
    return rows.sort((a, b) => (b.tarih || "").localeCompare(a.tarih || ""));
  }, [services, customers, partSales, yedekParcaSatislar, payments, dealers, range, customStart, customEnd, kdvRates]);

  const kartFiltered = useMemo(() => {
    if (!kartSearch.trim()) return krediKartiDetay;
    const kelimeler = aramaKelimeleri(kartSearch, trLower); // spec 0149 R5/2
    return krediKartiDetay.filter(r => kelimelerEslesir(kelimeler, [r.firma, r.kaynak], trLower));
  }, [krediKartiDetay, kartSearch]);

  const { page: kartPage, setPage: setKartPage, paged: kartPaged, perPage: KART_PER_PAGE } = usePagination(kartFiltered, 10);

  // Tarih aralığı değişince listeler yeniden hesaplanıp kısalabilir — sayfa numarası eski/yüksek
  // kalmasın diye aralık değiştiğinde her ikisi de baştan başlar.
  // Spec 0171 Karar 43: Ödenmesi Muhtemel KDV dönemdeki iadelerin KDV'sini düşer (para birimi başına).
  const odenmesiMuhtemelNet = useMemo(() => {
    if (!iadeDonem) return odenmesiMuhtemel;
    const r = { ...odenmesiMuhtemel };
    Object.entries(iadeDonem.kdv || {}).forEach(([pb, v]) => { const k = r[pb] != null ? pb : "TRY"; r[k] = (r[k] || 0) - (v || 0); });
    return r;
  }, [odenmesiMuhtemel, iadeDonem]);
  useEffect(() => { setModelPage(1); setSellerPage(1); setAnlasmaliPage(1); setKartPage(1); }, [range, customStart, customEnd]);

  // KDV artık tek bir sayı değil, tarihe bağlı dönemler listesi — bu yüzden kartlarda sabit bir
  // "%20" göstermek yerine, seçili tarih aralığında geçerli olan dönem(ler) burada listelenir.
  // Sadece başlangıç tarihleri gösterilir (bir dönem, bir sonraki dönem başlayana kadar geçerlidir).
  const kdvDonemleri = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const thisMonthKey = `${y}-${String(m + 1).padStart(2, "0")}`;
    let rangeStart = "0000-01-01", rangeEnd = "9999-12-31";
    if (range === "thisMonth") { rangeStart = `${thisMonthKey}-01`; rangeEnd = `${thisMonthKey}-31`; }
    else if (range === "thisYear") { rangeStart = `${y}-01-01`; rangeEnd = `${y}-12-31`; }
    else if (range === "lastYear") { rangeStart = `${y - 1}-01-01`; rangeEnd = `${y - 1}-12-31`; }
    else if (range === "custom") { rangeStart = customStart || "0000-01-01"; rangeEnd = customEnd || "9999-12-31"; }
    const sorted = [...(kdvRates || [])].sort((a, b) => (a.from || "").localeCompare(b.from || ""));
    return sorted
      .map((p, i) => ({ from: p.from, rate: p.rate, nextFrom: sorted[i + 1]?.from || "9999-12-31" }))
      .filter(p => p.from <= rangeEnd && p.nextFrom > rangeStart);
  }, [kdvRates, range, customStart, customEnd]);

  // Excel'e aktar (CSV)
  const AdetCard = ({ label, value, color, icon }) => (
    <div style={{ background: "var(--surface, #ffffff)", borderRadius: 12, padding: "18px 20px", boxShadow: "0 1px 4px rgba(0,0,0,.08)", borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: 12, color: "var(--n500, #64748b)", fontWeight: 600, marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 30, fontWeight: 800, color }}>{value}</div>
    </div>
  );
  // Çok-dövizli kart: her dövizi ayrı satır + yaklaşık TL karşılığı.
  // size="large" → sayfanın en üstündeki 3 özet kartı için daha büyük/öne çıkan görünüm.
  // kdvObj verilirse: obj artık KDV HARİÇ ana rakamı temsil eder, kdvObj kartın altında ayrıca
  // gösterilir (örn. "100.000" ana rakam, altında "KDV (%20): 20.000"). KDV toplamı 0 ise satır
  // hiç gösterilmez (uygulamanın genelinde sıfır değerli alanlar gizlenir, aynı desen).
  const MultiCard = ({ label, obj, kdvObj, color, sub, size = "normal" }) => {
    const large = size === "large";
    const nonzero = CURRENCIES.filter(k => (obj[k] || 0) !== 0);
    const showCur = nonzero.length ? nonzero : ["TRY"];
    const hasFx = nonzero.some(k => k !== "TRY");
    const kdvCur = kdvObj ? CURRENCIES.filter(k => (kdvObj[k] || 0) > 0) : [];
    return (
      <div style={{
        background: large ? "linear-gradient(135deg,var(--surface, #ffffff),var(--ambBg3, #fff7ed))" : "var(--surface, #ffffff)",
        borderRadius: 12, padding: large ? "22px 24px" : "16px 20px",
        boxShadow: large ? "0 4px 14px rgba(0,0,0,.10)" : "0 1px 4px rgba(0,0,0,.08)",
        borderTop: large ? `4px solid ${color || "var(--brand, #e85d1a)"}` : undefined,
      }}>
        <div style={{ fontSize: large ? 14 : 12, color: "var(--n500, #64748b)", fontWeight: 700, marginBottom: large ? 8 : 6 }}>{label}</div>
        {showCur.map(k => (
          <div key={k} style={{ fontSize: large ? 34 : 20, fontWeight: 800, color: moneyVisible ? (color || "var(--n900, #0f172a)") : "var(--n400, #94a3b8)", lineHeight: 1.25 }}>{M(fmtCur(obj[k] || 0, k))}</div>
        ))}
        {hasFx && rates && moneyVisible && (
          <div style={{ fontSize: large ? 12 : 11, color: "var(--n400, #94a3b8)", marginTop: 4 }}>≈ {fmt(toTL(obj))} (yaklaşık)</div>
        )}
        {kdvCur.length > 0 && (
          <div style={{ fontSize: large ? 13 : 11.5, color: moneyVisible ? "var(--teal, #0d9488)" : "var(--n400, #94a3b8)", fontWeight: 700, marginTop: large ? 8 : 5, paddingTop: large ? 8 : 5, borderTop: "1px solid var(--n150, #f1f5f9)" }}>
            KDV: {M(kdvCur.map(k => fmtCur(kdvObj[k], k)).join(" + "))}
          </div>
        )}
        {sub && <div style={{ fontSize: large ? 12 : 11, color: "var(--n400, #94a3b8)", marginTop: large ? 6 : 3 }}>{sub}</div>}
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--n900, #0f172a)" }}>Finans</h2>
        {canDoFin("fin_rapor") && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginLeft: "auto" }}>
          <input type="month" value={raporAy} onChange={e => setRaporAy(e.target.value)}
            style={{ padding: "7px 10px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 13, background: "var(--n100, #f8fafc)" }} />
          <Btn small variant="ghost" onClick={aylikRapor} title="Seçili ayın faaliyet raporunu yazdır/PDF kaydet"><Icon name="print" size={13} /> Aylık Rapor</Btn>
          <GiderKasaRaporuDugmesi veri={giderKasaRaporVerisi} kasaYetki={kasaYetki} ay={raporAy} />
        </div>
        )}
        {!canDoFin("fin_rapor") && <GiderKasaRaporuDugmesi veri={giderKasaRaporVerisi} kasaYetki={kasaYetki} />}
        <button onClick={() => setMoneyVisible(v => !v)} title={moneyVisible ? "Tutarları gizle" : "Tutarları göster"}
          style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 20, border: "1px solid var(--n200, #e2e8f0)", background: moneyVisible ? "var(--grnBg, #f0fdf4)" : "var(--n100, #f8fafc)", color: moneyVisible ? "var(--grn600, #16a34a)" : "var(--n400, #94a3b8)", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
          <Icon name={moneyVisible ? "eye" : "eyeOff"} size={15} />
          {moneyVisible ? "Gizle" : "Göster"}
        </button>
      </div>

      {/* Tarih aralığı filtresi */}
      <div style={{ marginBottom: 8 }}>
        {/* Spec 0014: sözlükteki segmentli seçici (düğme kipi, içerik genişliği); izin süzmesi ve düşme kuralı yukarıda. */}
        <Segment kip="dugme" genislik="icerik" ariaLabel="Tarih aralığı" value={range} onChange={setRange}
          options={Object.entries(RANGE_LABELS).filter(([k]) => izinliAraliklar.includes(k)).map(([k, l]) => ({ value: k, label: l }))} />
      </div>
      {range === "custom" && (
        <div style={{ display: "flex", gap: 12, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, color: "var(--n500, #64748b)" }}>Başlangıç:</span>
          {/* Spec 0173 R4 (Karar 34): çubuk içi istisna, bugünkü görünüm (sınıfsız). */}
          <DateInput value={customStart} onChange={e => setCustomStart(e.target.value)} className=""
            style={{ padding: "7px 10px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 13 }} />
          <span style={{ fontSize: 13, color: "var(--n500, #64748b)" }}>Bitiş:</span>
          <DateInput value={customEnd} onChange={e => setCustomEnd(e.target.value)} className=""
            style={{ padding: "7px 10px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 13 }} />
        </div>
      )}
      <div style={{ fontSize: 13, color: "var(--n400, #94a3b8)", marginBottom: 8 }}>
        Gösterilen dönem: <b style={{ color: "var(--brand, #e85d1a)" }}>{RANGE_LABELS[range]}</b> · {totalMakina} satış kaydı
      </div>
      {/* KDV Dönemleri: seçili aralıkta birden fazla dönem varsa hangi tarihten itibaren hangi oranın geçerli olduğu gösterilir */}
      <div style={{ fontSize: 12, color: "var(--teal, #0d9488)", fontWeight: 600, marginBottom: 20 }}>
        {kdvDonemleri.length > 1 ? (
          <>KDV dönemleri: {kdvDonemleri.map((p, i) => `${fmtTR(p.from)}'ten itibaren %${p.rate}`).join(" · ")}</>
        ) : kdvDonemleri.length === 1 ? (
          <>Geçerli KDV oranı: %{kdvDonemleri[0].rate} ({fmtTR(kdvDonemleri[0].from)}'ten itibaren)</>
        ) : null}
      </div>

      {/* ÖZET KARTLARI — diğer kartlardan daha büyük, her zaman yan yana 3'lü */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16, marginBottom: 28 }}>
        <MultiCard label="Toplam Bedel" obj={toplamCiromuzNet} kdvObj={toplamBedelKdv} color="var(--brand, #e85d1a)" sub={TOPLAM_BEDEL_ALT_YAZI} size="large" />
        <MultiCard label="Toplam Alacak" obj={alacak} color="var(--red600, #dc2626)" sub="Tarih filtresinden bağımsız, her zaman güncel bakiye" size="large" />
        <MultiCard label="Ödenmesi Muhtemel KDV" obj={odenmesiMuhtemelNet} color="var(--teal, #0d9488)" sub="Faturalı Yurtiçi satışlardan doğan KDV toplamı" size="large" />
      </div>

      {kdvKarsilastirma && (
        <div style={{ marginBottom: 28, maxWidth: 520 }}>
          <KdvKarsilastirmaKarti durum={kdvKarsilastirma.durum} sonuc={kdvKarsilastirma.sonuc} aralikEtiketi={raporAy} gizle={!moneyVisible}
            kaynak={`Rapor ayı ${raporAy} · Giderler sekmesiyle aynı kaynak`} />
        </div>
      )}

      {/* ADET KARTLARI */}
      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--n600, #475569)", marginBottom: 10, textTransform: "uppercase", letterSpacing: .5 }}>Adetler</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 14, marginBottom: 28 }}>
        <AdetCard label="Toplam Satılan Makina" value={totalMakina} color="var(--brand, #e85d1a)" />
        <AdetCard label="Toplam Satılan Kalıp" value={totalKalip + satilanExtraKalipSayisi} color="var(--blu500, #3b82f6)" />
        <AdetCard label="İlk Satışta Verilen Toplam Kalıp" value={totalKalip} color="#60a5fa" />
        <AdetCard label="Satılan Extra Kalıp" value={satilanExtraKalipSayisi} color="#db2777" />
        <AdetCard label="Satılan Yedek Parça" value={satilanYedekParcaSayisi} color="#0ea5e9" />
      </div>

      {/* PARA KARTLARI */}
      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--n600, #475569)", marginBottom: 10, textTransform: "uppercase", letterSpacing: .5 }}>Gelir & Tahsilat</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 14, marginBottom: 20 }}>
        <MultiCard label="Toplam Fabrika Satış Bedeli" obj={gercekCiro} color="var(--grn600, #16a34a)" sub="Müşterilerden gelen gerçek satış bedeli" />
        <MultiCard label="Toplam Fatura Bedeli" obj={faturaBedeliToplam} kdvObj={kdvMakina} color="#6366f1" sub="Resmi faturada yazan tutar (KDV hariç)" />
        <MultiCard label={TAHSIL_KART_ADLARI.servis} obj={servisUcretiNet} kdvObj={kdvServis} color="#f59e0b" sub={`Garanti dışı servisler (KDV hariç) · ${TAHSIL_EK}`} />
        <MultiCard label={TAHSIL_KART_ADLARI.parca} obj={parcaUcretiNet} kdvObj={kdvParca} color="#0ea5e9" sub={`Servis kayıtlarındaki Altuntaş Makina tarafından değişen parça ücretleri + müşterilere satılan yedek parça (kargo ve fabrika teslim) satışları (KDV hariç) · ${TAHSIL_EK}`} />
        <div onClick={canDoFin("fin_anlasmali_detay") ? () => setShowAnlasmaliModal(true) : undefined} style={{ cursor: "pointer" }} title="Detay için tıklayın">
          <MultiCard label={TAHSIL_KART_ADLARI.anlasmali} obj={anlasmaliParcaSatisiNet} kdvObj={kdvAnlasmaliParca} color="#a855f7" sub={`Anlaşmalı servis firmalarına satılan parçalar + bayilere satılan yedek parça (kargo ve fabrika teslim) satışları (KDV hariç) · ${TAHSIL_EK} · detay için tıklayın`} />
        </div>
        <MultiCard label={TAHSIL_KART_ADLARI.kalip} obj={toplamExtraKalipNet} kdvObj={kdvKalip} color="#db2777" sub={`Extra Kalıp sekmesi satışları (KDV hariç) · ${TAHSIL_EK}`} />
        <MultiCard label="Toplam Ödenen Komisyon" obj={komisyon} color="var(--red600, #dc2626)" sub="Gider (düşülür)" />
        <div onClick={canDoFin("fin_kart_detay") ? () => setShowKartModal(true) : undefined} style={{ cursor: canDoFin("fin_kart_detay") ? "pointer" : undefined }} title={canDoFin("fin_kart_detay") ? "Detay için tıklayın" : undefined}>
          <MultiCard label="Toplam Kredi Kartı ile Satış" obj={krediKartiSatisNet} kdvObj={krediKartiSatisKdv} color="#8b5cf6" sub={"Ödeme yöntemi kredi kartı olan satış/tahsilat toplamı (KDV hariç)" + (canDoFin("fin_kart_detay") ? " · detay için tıklayın" : "")} />
        </div>
        <MultiCard label="Toplam Ödenen Banka Komisyonu" obj={bankaKomisyonu} color="var(--red600, #dc2626)" sub="Kredi kartı satışlarında bankaya ödenen komisyon (gider)" />
        {iadeDonem && <div data-testid="finans-iade"><MultiCard label="Satıştan İade" obj={iadeDonem.net} kdvObj={iadeDonem.kdv} color="var(--red600, #dc2626)" sub={IADE_METIN.finansAltYazi} /></div>}
        {digerGelir && <div data-testid="finans-diger-gelir"><MultiCard label="Diğer Gelirler" obj={{ TRY: digerGelir.toplamK / 100 }} color="#0f766e" sub={GELIR_METIN.finansAltYazi} /></div>}
      </div>

      {/* AYLIK TREND */}
      <KartBolum varyant="kart" style={{ marginBottom: 24 }} title={<>Son 12 Ay Satış Geliri Trendi <span style={{ fontWeight: 400, textTransform: "none" }}>(≈ TL karşılığı)</span></>}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 140 }}>
          {monthly.map((mo, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <div style={{ fontSize: 9, color: "var(--n400, #94a3b8)", fontWeight: 600 }}>{mo.gelir > 0 && moneyVisible ? Math.round(mo.gelir / 1000) + "k" : ""}</div>
              <div style={{ width: "100%", height: `${(mo.gelir / maxMonthly) * 100}px`, minHeight: mo.gelir > 0 ? 4 : 0, background: "linear-gradient(180deg, var(--brand, #e85d1a), #f59e0b)", borderRadius: "4px 4px 0 0" }} />
              <div style={{ fontSize: 9, color: "var(--n500, #64748b)" }}>{mo.label}</div>
            </div>
          ))}
        </div>
      </KartBolum>

      {/* MODEL & BAYİ KIRILIMI */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <KartBolum varyant="kart" style={{ overflow: "auto" }} title={<>Model Bazlı Satış <span style={{ fontWeight: 400, textTransform: "none" }}>(gelir ≈ TL)</span></>}>
          {modelRows.length === 0 ? <BosDurum testId="bos-finans-model" baslik="Veri yok" /> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "var(--n100, #f8fafc)" }}>
              {["Model", "Adet", "Gelir"].map(h => <th key={h} style={{ padding: "8px 16px", textAlign: h === "Model" ? "left" : "right", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)" }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {modelRowsPaged.map(([k, v]) => (
                <tr key={k} style={{ borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
                  <td style={{ padding: "10px 16px", fontSize: 13, fontWeight: 600 }}>{k}</td>
                  <td style={{ padding: "10px 16px", fontSize: 13, textAlign: "right" }}>{v.adet}</td>
                  <td style={{ padding: "10px 16px", fontSize: 13, textAlign: "right", fontWeight: 600, color: moneyVisible ? "var(--grn600, #16a34a)" : "var(--n400, #94a3b8)" }}>{M(fmt(v.gelir))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
          <Pagination total={modelRows.length} page={modelPage} setPage={setModelPage} perPage={MODEL_PER_PAGE} />
        </KartBolum>
        <KartBolum varyant="kart" style={{ overflow: "auto" }} title="Satış Yapan Bazlı">
          {/* Gelir kolonu BİLEREK yok (kullanıcı kararı): satıcı bazında ciro gösterilmek
              istenmiyor, yalnızca adet. Satırlar adet bazlı sıralanır (bySeller.gelir yalnız
              adet eşitliğinde tie-break olarak kullanılır) — gelir kolonunu geri ekleme. */}
          {sellerRows.length === 0 ? <BosDurum testId="bos-finans-satici" baslik="Veri yok" /> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "var(--n100, #f8fafc)" }}>
              {["Satış Yapan", "Adet"].map(h => <th key={h} style={{ padding: "8px 16px", textAlign: h === "Satış Yapan" ? "left" : "right", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)" }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {sellerRowsPaged.map(([k, v]) => (
                <tr key={k} style={{ borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
                  <td style={{ padding: "10px 16px", fontSize: 13, fontWeight: 600 }}>{k}</td>
                  <td style={{ padding: "10px 16px", fontSize: 13, textAlign: "right" }}>{v.adet}</td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
          <Pagination total={sellerRows.length} page={sellerPage} setPage={setSellerPage} perPage={SELLER_PER_PAGE} />
        </KartBolum>
      </div>

      {showAnlasmaliModal && (
        <Modal title="Anlaşmalı Servislere Satılan Parça Detayı" onClose={() => { setShowAnlasmaliModal(false); setAnlasmaliSearch(""); }}>
          <div style={{ position: "relative", marginBottom: 12 }}>
            <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={14} /></span>
            <input
              value={anlasmaliSearch}
              onChange={e => { setAnlasmaliSearch(e.target.value); setAnlasmaliPage(1); }}
              placeholder="Müşteri firma veya servis firması ara..."
              style={{ width: "100%", padding: "8px 12px 8px 32px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 13, boxSizing: "border-box", background: "var(--n100, #f8fafc)" }}
            />
          </div>
          {anlasmaliFiltered.length === 0 ? <BosDurum testId="bos-anlasmali" baslik="Kayıt bulunamadı" /> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--n100, #f8fafc)" }}>
                {["Tarih", "Müşteri Firma", "Servis Firması", "Parça Ücreti", "KDV", "Tahsil edildi"].map(h => (
                  <th key={h} style={{ padding: "8px 12px", textAlign: ["Parça Ücreti", "KDV"].includes(h) ? "right" : "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {anlasmaliPaged.map(r => (
                <tr key={r.id} style={{ borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
                  <td style={{ padding: "9px 12px", fontSize: 13, color: "var(--n500, #64748b)" }}>{fmtTR(r.tarih) || "—"}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, fontWeight: 600 }}>{r.firmaAdi}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, color: "var(--n500, #64748b)" }}>{r.islemFirma}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, textAlign: "right", fontWeight: 700, color: moneyVisible ? "#a855f7" : "var(--n400, #94a3b8)" }}>{M(fmtCur(r.parcaUcreti, r.currency))}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, textAlign: "right", color: moneyVisible ? "var(--teal, #0d9488)" : "var(--n400, #94a3b8)" }}>{r.kdv > 0 ? M(fmtCur(r.kdv, r.currency)) : "—"}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13 }}>
                    <span data-testid="anlasmali-tahsil" style={{ padding: "2px 8px", borderRadius: 10, fontSize: 11, fontWeight: 700, background: r.tahsilEdildi ? "var(--grnBg2, #dcfce7)" : "var(--redBg2, #fee2e2)", color: r.tahsilEdildi ? "var(--grn600, #16a34a)" : "var(--red600, #dc2626)" }}>
                      {r.tahsilEdildi ? "Tahsil edildi" : "Tahsil edilmedi"}
                    </span>
                    {r.neden && <div data-testid="anlasmali-tahsil-neden" style={{ fontSize: 11, color: "var(--n500, #64748b)", marginTop: 3 }}>{r.neden}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
          <Pagination total={anlasmaliFiltered.length} page={anlasmaliPage} setPage={setAnlasmaliPage} perPage={ANLASMALI_PER_PAGE} />
          <div data-testid="anlasmali-tahsil-alt-toplam" style={{ marginTop: 12, fontSize: 13, fontWeight: 700, textAlign: "right" }}>
            {TAHSIL_ALT_TOPLAM_ETIKETI}: {Object.keys(anlasmaliTahsilToplami).length
              ? Object.entries(anlasmaliTahsilToplami).map(([pb, t]) => M(fmtCur(t, pb))).join(" · ")
              : M(fmtCur(0, "TRY"))}
          </div>
        </Modal>
      )}

      {showKartModal && (
        <Modal title="Kredi Kartı ile Satış Detayı" onClose={() => { setShowKartModal(false); setKartSearch(""); }}>
          <div style={{ position: "relative", marginBottom: 12 }}>
            <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--n400, #94a3b8)" }}><Icon name="search" size={14} /></span>
            <input
              value={kartSearch}
              onChange={e => { setKartSearch(e.target.value); setKartPage(1); }}
              placeholder="Firma veya kaynak ara..."
              style={{ width: "100%", padding: "8px 12px 8px 32px", border: "1px solid var(--n200, #e2e8f0)", borderRadius: 8, fontSize: 13, boxSizing: "border-box", background: "var(--n100, #f8fafc)" }}
            />
          </div>
          {kartFiltered.length === 0 ? <BosDurum testId="bos-kredi-karti" baslik="Kayıt bulunamadı" /> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--n100, #f8fafc)" }}>
                {["Tarih", "Firma", "Kaynak", "Kart Tutarı", "KDV"].map(h => (
                  <th key={h} style={{ padding: "8px 12px", textAlign: ["Kart Tutarı", "KDV"].includes(h) ? "right" : "left", fontSize: 11, fontWeight: 700, color: "var(--n600, #475569)", borderBottom: "1px solid var(--n200, #e2e8f0)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {kartPaged.map(r => (
                <tr key={r.id} style={{ borderBottom: "1px solid var(--n150, #f1f5f9)" }}>
                  <td style={{ padding: "9px 12px", fontSize: 13, color: "var(--n500, #64748b)" }}>{fmtTR(r.tarih) || "—"}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, fontWeight: 600 }}>{r.firma}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, color: "var(--n500, #64748b)" }}>{r.kaynak}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, textAlign: "right", fontWeight: 700, color: moneyVisible ? "#8b5cf6" : "var(--n400, #94a3b8)" }}>{M(fmtCur(r.tutar, r.currency))}</td>
                  <td style={{ padding: "9px 12px", fontSize: 13, textAlign: "right", color: moneyVisible ? "var(--teal, #0d9488)" : "var(--n400, #94a3b8)" }}>{r.kdv > 0 ? M(fmtCur(r.kdv, r.currency)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
          <Pagination total={kartFiltered.length} page={kartPage} setPage={setKartPage} perPage={KART_PER_PAGE} />
        </Modal>
      )}
    </div>
  );
};

