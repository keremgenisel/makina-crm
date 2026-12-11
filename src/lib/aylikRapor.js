// Aylık Faaliyet Raporu hesap motoru — saf fonksiyon, ekrandaki Finance hesaplarıyla
// AYNI gelir kurallarını kullanır (Altuntaş servisi / ücretli tip / Altuntaş parçası /
// çek ancak tahsil edilince tahsilattır). TL'ye çevirme yapılmaz: her tutar kendi para
// biriminde `{ TRY, USD, EUR }` nesnesi olarak döner (yalnızca geçen anahtarlar).
import {
  parseMoney, isServisUcretliMi, isParcaUcretliMi,
  altuntasParcaBedeli, isPaymentReceived, isCekVadesiGecmis, taksitGecikmisMi,
  kalipBorcTarafi, resolveSatisYapan, isAltuntasServisi, satisTahsilEdildi, faturaBedeliOf, gercekSatisBedeli,
  normalizeSaleType, cekBekliyorMu, odemeGelirTarihi, tahsilEdilecekKdv, tahsilKdvOrani, satisKdvBolumu, yedekParcaBedeli, satisUcretsizMi,
  iadeliMusteriIdleri, calcKalanBorc, satisGelirTarihi, satisOlayTarihi,
} from "./utils";
import { faturaIbaresi } from "./faturaTarihi"; // spec 0184 R19/2: ibarenin tek üreticisi
import { SALE_TYPES, CURRENCIES } from "./constants";
import { IHRAC_SECENEK, ISTISNA_SECENEK, satisTipiSecimi } from "./satisTipi"; // spec 0164 R1/2: paylaşılan yaprak modül
import { yansitilanKomisyon, kartTahsilEdildiMi } from "./krediKarti";
import { sahipsizHaric } from "./sahipsiz";
import { satisTahsilatKalemleri } from "./satisTahsilat";
import { yasKovaAdi, YAS_SIRA } from "./yaslandirma";
import { digerGelirOzeti } from "./digerGelir"; // spec 0170 C4: satışa bağlı olmayan gelir ayrı kova, ciroNet'e karışmaz
import { iadeOzeti } from "./iade"; // spec 0171 R9: satıştan iade ayrı kova, kendi ayında düşülür


// Spec 0184 R2, R5: satış kaydının para ve KDV tarihi (tek okuma yolu); olay tarihi kayıt türünden.
const mt = (k) => satisGelirTarihi(k, satisOlayTarihi(k));
// Spec 0184 R19, R20: ibare yalnız fatura tarihi olay tarihinden farklıyken anahtar olarak eklenir (nesne aksi hâlde birebir).
const ibareAlani = (k) => { const i = faturaIbaresi(satisOlayTarihi(k), k?.faturaTarihi); return i ? { faturaIbaresi: i } : {}; };
const paraEkle = (obj, cur, v) => { const k = cur || "TRY"; obj[k] = (obj[k] || 0) + (parseMoney(v) || 0); };
// Tek kayıt için tek para birimli tutar nesnesi ({TRY:...} gibi) — detay satırlarında kullanılır
const tekPara = (cur, v) => { const o = {}; paraEkle(o, cur, v); return o; };
// Teklif toplamı: satırlar → subItems birimFiyat × miktar (ekrandaki teklif hesabıyla aynı formül)
const teklifToplami = (t) => (t.satirlar || []).reduce((s, r) =>
  s + (r.subItems || []).reduce((s2, it) => s2 + (parseMoney(it.birimFiyat) || 0) * (parseFloat(it.miktar) || 0), 0), 0);
const TEKLIF_DURUM_ETIKET = { taslak: "Taslak", gonderildi: "Gönderildi", onaylandi: "Onaylandı", iptal: "İptal" };
// Tarihe göre eskiden yeniye sıralama (ISO "YYYY-MM-DD" string karşılaştırması; tarihsiz en sona).
const tariheGore = (a, b) => (a.tarih || "9999").localeCompare(b.tarih || "9999");
// Spec 0114 Karar 45: kutu detayının satırları (firma, tür, ilk tarih, para birimi başına tutarlar), eskiden yeniye.
// Spec 0164 R12/5: metin alanları (teşvik belgesi numarası) para sözlüğünden AYRI tutulur ve yalnız varken yayılır; tevkifat ve
// ihraç detaylarının satırları bu yüzden birebir aynı kalır (AC-63).
const detaySirali = (harita) => [...harita.values()].map(d => ({ firma: d.firma, tur: d.tur, tarih: d.tarih, ...d.tutarlar, ...(d.metinler || {}) })).sort(tariheGore);
// Fatura tipi kırılımı biriktirici: kaydı 4 SALE_TYPES'tan birine (net/KDV/adet) ekler.
// Spec 0114 Karar 44 (R33'ü ters çevirir): ihraç kayıtlı kayıt kendi satırına ("İhraç Kayıtlı") düşer; satış tipi kayıtta yine
// "Faturalı Yurtiçi"dir, ayrım yalnız rapordadır. Satır yalnız işaretli kayıt varken basılır.
const ftEkle = (map, faturaTipiRaw, cur, net, kdv, adetInc, kayit = null) => {
  const t = kayit ? satisTipiSecimi({ ...kayit, faturaTipi: faturaTipiRaw }) : normalizeSaleType(faturaTipiRaw);
  if (!map[t]) map[t] = { net: {}, kdv: {}, adet: 0 };
  if (net) paraEkle(map[t].net, cur, net);
  if (kdv) paraEkle(map[t].kdv, cur, kdv);
  map[t].adet += adetInc || 0;
};
// Spec 0164 R12/2: istisnalı kayıt da kendi satırına ("KDV İstisnalı"); listede olmayan tip ftSirali'nın süzmesinde düşerdi.
const FT_SIRA = [SALE_TYPES[0], IHRAC_SECENEK, ISTISNA_SECENEK, ...SALE_TYPES.slice(1)];
const ftSirali = (map) => FT_SIRA.filter(t => map[t]).map(t => ({ faturaTipi: t, ...map[t] }));
// Teslim şekli / genel anahtarlı kırılım biriktirici (kargo/fabrikaTeslim… → net/KDV/adet).
const kovaEkle = (map, key, cur, net, kdv) => {
  if (!map[key]) map[key] = { net: {}, kdv: {}, adet: 0 };
  if (net) paraEkle(map[key].net, cur, net);
  if (kdv) paraEkle(map[key].kdv, cur, kdv);
  map[key].adet += 1;
};

// ay: "YYYY-MM". Dönem etiketi için ayın ilk/son günü gg.aa.yyyy biçiminde üretilir.
export const hesaplaAylikRapor = ({ customers = [], services = [], partSales = [], payments = [], teklifler = [], dealers = [], yedekParcaSatislar = [], digerGelirler = [], gelirTurleri = [], iadeler = null }, ay, { factoryName = "Altuntaş Makina", kdvRates, factory = null, rates = null } = {}) => {
  const [yil, ayNo] = String(ay).split("-").map(Number);
  const ayIci = (t) => !!t && String(t).slice(0, 7) === ay;
  const gunSayisi = new Date(yil, ayNo, 0).getDate();
  const fmtD = (g) => `${String(g).padStart(2, "0")}.${String(ayNo).padStart(2, "0")}.${yil}`;

  // deletedAt her koleksiyonda burada filtrelenir (prop ön-filtresine güvenilmez)
  const canliMusteriler = customers.filter(c => !c.deletedAt);
  // Sahipsiz kayıtlar (müşterisi canlı müşteriler arasında olmayan servis/kalıp/yedek parça/ödeme)
  // rapora HİÇ girmez — kullanıcı kararı ("—" satırı olmasın). Adedi raporun altına not düşülür;
  // temizlik Ayarlar > Veri Yönetimi > Sahipsiz Kayıtlar'dan. Finans ekranı aynı süzgeci uygular.
  const sahipsiz = sahipsizHaric(canliMusteriler, {
    services: services.filter(s => !s.deletedAt),
    partSales: partSales.filter(p => !p.deletedAt),
    yedekParcaSatislar: yedekParcaSatislar.filter(s => !s.deletedAt),
    payments: payments.filter(p => !p.deletedAt),
  }, dealers.filter(d => !d.deletedAt));
  const canliServisler = sahipsiz.services;
  const canliKalipSatislari = sahipsiz.partSales;
  const canliOdemeler = sahipsiz.payments;
  const canliTeklifler = teklifler.filter(t => !t.deletedAt);
  const canliYedekKargo = sahipsiz.yedekParcaSatislar;
  // Spec 0184 R20: fatura tarihi girilmiş (geçerli) kayıt var mı; yoksa rapor nesnesi spec öncesiyle birebir.
  const faturaTarihliVar = [canliMusteriler, canliServisler, canliKalipSatislari, canliYedekKargo].some(d => d.some(k => mt(k) !== satisOlayTarihi(k)));
  const sahipsizAdet = sahipsiz.sahipsizAdet;

  // Müşteri adı çözümleme (servis/parça/ödeme kayıtları customerId tutar, adı bulundur) —
  // müşteri sonradan silinse bile ham customers dizisinden adı yakalanır, bulunamazsa "—".
  const custAdMap = new Map(customers.map(c => [String(c.id), c.name]));
  const custAdi = (id) => custAdMap.get(String(id)) || "—";
  // Yedek parça (kargo ve fabrika teslim) alıcısının adı — müşteri / bayi / anlaşmasız dış firma (ekrandaki aliciAd ile aynı).
  const dealerAdi = (id) => dealers.find(d => d.id === Number(id))?.name || "—";
  const kargoAlici = (s) => s.aliciTipi === "musteri" ? custAdi(s.musteriId) : s.disFirma ? (s.disFirmaAd || "Dış firma") : dealerAdi(s.dealerId);
  const kargoBedeli = yedekParcaBedeli; // spec 0095 C1: tek okuma yolu (ücretsizde sıfır)

  // Spec 0079 R22, R16: tevkifatlı satışların bilgi nesnesi. Toplam KDV'ye giren beş kaynak (makina, Extra Kalıp, yedek parça,
  // anlaşmalı servise parça, servis) KDV'yi buradan alır; böylece bilgi rakamı ile beyan edilen KDV aynı tabandan gelir ve kayıt
  // iki kez sayılmaz. Para birimi başına tutulur; tevkifatlı satış yoksa alan raporda hiç bulunmaz (R22/2).
  const tevkifatKayitlari = new Set(), tevMatrah = {}, tevToplamKdv = {}, tevAlici = {}, tevBiz = {};
  // Spec 0114 R29, R32, R14/2: ihraç kayıtlı teslimlerin bilgi nesnesi aynı turdan (makina, Extra Kalıp, yedek parça; servis
  // işaretlenemez). Para birimi başına; parti bir teslimdir. Teslim yoksa alan raporda hiç bulunmaz (R31).
  const ihracKayitlari = new Set(), ihrMatrah = {}, ihrToplamKdv = {}, ihrErtelenen = {};
  // Spec 0114 Karar 45: iki kutunun firma firma detayı (kime, ne kadar). Satır kutunun sayım anahtarıyla birikir: bir parti ya da
  // bir servis tek satırdır (aynı servisin işçilik ve anlaşmalı parça payı birleşir). Tutarlar kutunun kendi kuralıyla.
  const tevDetay = new Map(), ihrDetay = new Map();
  // Spec 0164 R12–R14: istisnalı teslimler aynı turdan; sayım anahtarı 0114 ile aynı (bir fatura bir teslim). Matrah makinada
  // faturaBedeli, Extra Kalıp'ta ucret (kdvBol'un `bedel`'i). Numaralı anahtarlar kümesi numarasız sayısını ikinci geçişsiz verir.
  const istisnaKayitlari = new Set(), istisnaNumarali = new Set(), istMatrah = {}, istDetay = new Map();
  const detayEkle = (harita, anahtar, etiket, tarih, cur, alanlar, metinler = null) => {
    if (!harita.has(anahtar)) harita.set(anahtar, { firma: etiket?.firma || "—", tur: etiket?.tur || "", tarih: tarih || "", tutarlar: {} });
    const d = harita.get(anahtar);
    if (tarih && (!d.tarih || tarih < d.tarih)) d.tarih = tarih;
    for (const [ad, v] of Object.entries(alanlar)) { d.tutarlar[ad] = d.tutarlar[ad] || {}; paraEkle(d.tutarlar[ad], cur, v); }
    // Spec 0164 R12/5: metin alanı; anahtar başına ilk dolu değer kazanır.
    if (metinler) { d.metinler = d.metinler || {}; for (const [ad, v] of Object.entries(metinler)) if (!d.metinler[ad]) d.metinler[ad] = v || ""; }
  };
  const kdvBol = (tip, bedel, tarih, kayit, cur, anahtar, etiket = null) => {
    const b = satisKdvBolumu(tip, bedel, tarih, kdvRates, kayit);
    if (b.kdvIstisnali) {
      // AC-42: tanınmayan para birimi Finans'ın kuralıyla TL kovasına düşer (ihraç kutusu emsali).
      const k = CURRENCIES.includes(cur) ? cur : "TRY";
      const no = String(kayit?.tesvikBelgeNo ?? "").trim();
      istisnaKayitlari.add(anahtar);
      if (no) istisnaNumarali.add(anahtar);
      detayEkle(istDetay, anahtar, etiket, tarih, k, { matrah: parseMoney(bedel) }, { belgeNo: no });
      paraEkle(istMatrah, k, parseMoney(bedel));
    }
    if (b.ihracKayitli) {
      ihracKayitlari.add(anahtar);
      detayEkle(ihrDetay, anahtar, etiket, tarih, CURRENCIES.includes(cur) ? cur : "TRY", { matrah: parseMoney(bedel), ertelenenKdv: b.ertelenenKdv });
      // AC-20 (plan Karar 33): tanınmayan para birimi Finans'ın kuralıyla TL kovasına düşer (kart TRY rakamını okur).
      const k = CURRENCIES.includes(cur) ? cur : "TRY";
      paraEkle(ihrMatrah, k, parseMoney(bedel)); paraEkle(ihrToplamKdv, k, b.toplamKdv); paraEkle(ihrErtelenen, k, b.ertelenenKdv);
    }
    if (b.tevkifatli) {
      tevkifatKayitlari.add(anahtar);
      detayEkle(tevDetay, anahtar, etiket, tarih, cur, { matrah: parseMoney(bedel), toplamKdv: b.toplamKdv, aliciBeyan: b.tevkifat });
      paraEkle(tevMatrah, cur, parseMoney(bedel)); paraEkle(tevToplamKdv, cur, b.toplamKdv);
      paraEkle(tevAlici, cur, b.tevkifat); paraEkle(tevBiz, cur, b.bizKdv);
    }
    return b.bizKdv;
  };

  // ── SATIŞLAR ────────────────────────────────────────────────────────────────
  // Spec 0184 R5/2: iki küme. Para (`satislar`) fatura tarihinden, teslim adedi (`teslimSatislar`) olay tarihinden.
  const satislar = canliMusteriler.filter(c => !c.isResale && ayIci(mt(c)));
  const teslimSatislar = canliMusteriler.filter(c => !c.isResale && ayIci(c.installDate));
  const gercekBedel = gercekSatisBedeli; // tek kural (utils), Finans ile aynı
  const satisTutar = {}, faturaTutar = {}, satisKdv = {}, komisyonTutar = {}, makinaFatura = {};
  satislar.forEach(c => {
    const kdv = kdvBol(c.faturali, c.faturaBedeli, mt(c), c, c.currency, "m" + c.id, { firma: c.name || "—", tur: "Makina" });
    paraEkle(satisTutar, c.currency, gercekBedel(c));
    paraEkle(faturaTutar, c.currency, faturaBedeliOf(c));
    paraEkle(satisKdv, c.currency, kdv);
    paraEkle(komisyonTutar, c.currency, c.komisyon);
    ftEkle(makinaFatura, c.faturali, c.currency, gercekBedel(c), kdv, 1, c);
  });
  const ikinciElAdet = canliMusteriler.filter(c => c.isResale && ayIci(c.installDate)).length;

  const modelMap = {};
  satislar.forEach(c => {
    const k = c.model || "Belirtilmemiş";
    if (!modelMap[k]) modelMap[k] = { adet: 0, gelir: {} };
    modelMap[k].adet += 1;
    paraEkle(modelMap[k].gelir, c.currency, gercekBedel(c));
  });
  const modelKirilimi = Object.entries(modelMap).sort((a, b) => b[1].adet - a[1].adet)
    .map(([model, v]) => ({ model, adet: v.adet, gelir: v.gelir }));

  // Satış yapan kırılımı: kullanıcı kararı gereği yalnızca ADET (gelir kolonu bilinçli yok)
  const saticiMap = {};
  satislar.forEach(c => {
    const k = resolveSatisYapan(c.satisYapan, factory) || factoryName;
    saticiMap[k] = (saticiMap[k] || 0) + 1;
  });
  const satisYapanKirilimi = Object.entries(saticiMap).sort((a, b) => b[1] - a[1]).map(([ad, adet]) => ({ ad, adet }));

  // Firma firma satış detayı — o ay makina satılan her müşteri (eskiden yeniye)
  const satisDetay = satislar.map(c => ({
    firma: c.name || "—",
    tarih: mt(c) || "",
    ...ibareAlani(c),
    model: c.model || "—",
    tutar: tekPara(c.currency, gercekBedel(c)),
    faturaTipi: satisTipiSecimi(c), // spec 0114 Karar 44: ihraç kayıtlı makina kendi tipiyle
  })).sort(tariheGore);

  // ── EXTRA KALIP SATIŞLARI ────────────────────────────────────────────────────
  // Not: Eski partSales tur "YedekParca" yolu kaldırıldı (artık hiçbir formda üretilmiyor); tüm
  // partSales Extra Kalıp'tır. Gerçek yedek parça satışı ayrı `yedekParcaSatislar` (kargo) dizisidir.
  const ayKalipSatislari = canliKalipSatislari.filter(p => ayIci(mt(p)));
  const extraKalip = ayKalipSatislari;
  const extraKalipTutar = {}, extraKalipKdv = {}, kalipFatura = {};
  const extraKalipTeslim = {}; // kargo / fabrikaTeslim → {net,kdv,adet}
  const kalipTeslimKey = (p) => p.fabrikaTeslim ? "fabrikaTeslim" : "kargo";
  // Yansıtılan komisyon KDV matrahında (p.ucret grossed) ama gelirde değil → tutardan düş, KDV'den düşme.
  extraKalip.forEach(p => {
    if (p.ucretsizMi) return;
    const net = parseMoney(p.ucret) - yansitilanKomisyon(p);
    const kdv = kdvBol(p.faturaTipi, p.ucret, mt(p), p, p.currency, "k" + (p.batchId ?? p.id), { firma: custAdi(p.customerId), tur: "Extra Kalıp" }); // R7: bir fatura (batch) bir adet
    paraEkle(extraKalipTutar, p.currency, net);
    paraEkle(extraKalipKdv, p.currency, kdv);
    ftEkle(kalipFatura, p.faturaTipi, p.currency, net, kdv, 1, p);
    kovaEkle(extraKalipTeslim, kalipTeslimKey(p), p.currency, net, kdv);
  });
  // Firma firma detay (eskiden yeniye)
  const extraKalipDetay = extraKalip.map(p => ({
    firma: custAdi(p.customerId), tarih: mt(p) || "", ...ibareAlani(p), adet: parseInt(p.miktar) || 1,
    teslimSekli: p.fabrikaTeslim ? "Fabrika Teslim" : "Kargo",
    tutar: p.ucretsizMi ? {} : tekPara(p.currency, p.ucret),
  })).sort(tariheGore);

  // ── YEDEK PARÇA (KARGO) SATIŞLARI — ayrı dizi (partSales'ten bağımsız; alıcı bayi/dış firma VEYA müşteri) ──
  // Ekrandaki Finance ile AYNI kural: müşteriye satış "Toplam Parça Ücreti", bayi/dış firmaya satış
  // "Anlaşmalı/Bayi Parça" tarafında sayılır. Rapora net bedel (ciroNet) + KDV (toplamKdv) olarak katılır.
  // Tutar girilmemiş (bedeli 0) satışlar da listede görünür (kullanıcı isteği): adet/detayda yer alır,
  // para toplamlarına 0 ekler. Yalnız tahsilat/alacak para akışında >0 koşulu ayrıca uygulanır.
  const ayYedekKargo = canliYedekKargo.filter(s => ayIci(mt(s)));
  // Teslim şekli: fabrikaTeslim bayrağı → "Fabrika Teslim"; panoya kargo olarak düşmüşse "Kargo";
  // hiç panoya gönderilmemiş satış "Panoya gönderilmedi" (yine de gelir/alacak sayılır).
  const teslimSekli = (s) => s.fabrikaTeslim ? "Fabrika Teslim" : (s.kargoDurum ? "Kargo" : "Panoya gönderilmedi");
  const aliciTuru = (s) => s.aliciTipi === "musteri" ? "Müşteri" : s.disFirma ? "Anlaşmasız Servis" : "Bayi";
  const yedekKargoTutar = {}, yedekKargoKdv = {}, yedekKargoMusteriTutar = {}, yedekKargoBayiTutar = {}, kargoFatura = {};
  const yedekKargoTeslim = { kargo: 0, fabrikaTeslim: 0, gonderilmedi: 0 };
  const yedekKargoTeslimTutar = {}; // kargo / fabrikaTeslim / gonderilmedi → {net,kdv,adet}
  const kargoTeslimKey = (s) => s.fabrikaTeslim ? "fabrikaTeslim" : (s.kargoDurum ? "kargo" : "gonderilmedi");
  let yedekKargoMiktar = 0;
  // Spec 0095 R20: adet sayaçları (satış sayısı, miktar, teslim şekli) ücretsiz satışı SAYAR; para kovaları ve fatura tipi
  // kırılımı (vergi tablosu) saymaz. Extra Kalıp'tan bilinçli sapmadır: orada ücretsiz kayıt adetten de düşülür (ölçüm 5).
  ayYedekKargo.forEach(s => {
    const bedel = kargoBedeli(s), c = s.currency;
    yedekKargoMiktar += parseInt(s.miktar) || 0;
    if (s.fabrikaTeslim) yedekKargoTeslim.fabrikaTeslim++;
    else if (s.kargoDurum) yedekKargoTeslim.kargo++;
    else yedekKargoTeslim.gonderilmedi++;
    if (satisUcretsizMi(s)) return;
    const yk = yansitilanKomisyon(s); // gelirde değil, KDV matrahında → tutardan düş
    const net = bedel - yk;
    const kdv = kdvBol(s.faturaTipi, bedel, mt(s), s, c, "y" + (s.batchId ?? s.id), { firma: kargoAlici(s), tur: "Yedek parça" }); // R7: bir fatura (batch) bir adet
    paraEkle(yedekKargoTutar, c, net);
    paraEkle(s.aliciTipi === "musteri" ? yedekKargoMusteriTutar : yedekKargoBayiTutar, c, net);
    paraEkle(yedekKargoKdv, c, kdv);
    ftEkle(kargoFatura, s.faturaTipi, c, net, kdv, 1, s);
    kovaEkle(yedekKargoTeslimTutar, kargoTeslimKey(s), c, net, kdv);
  });
  const yedekKargoDetay = ayYedekKargo.map(s => ({
    firma: kargoAlici(s),
    tarih: mt(s) || "",
    ...ibareAlani(s),
    aliciTuru: aliciTuru(s),
    teslimSekli: teslimSekli(s),
    miktar: parseInt(s.miktar) || 0,
    // Spec 0095 R20, AC-38: ücretsizde Tutar ve KDV boş (Extra Kalıp detayının `{}` emsali), Durum ibare.
    tutar: satisUcretsizMi(s) ? {} : tekPara(s.currency, kargoBedeli(s)),
    kdv: satisUcretsizMi(s) ? {} : tekPara(s.currency, tahsilEdilecekKdv(s.faturaTipi, kargoBedeli(s), mt(s), kdvRates, s)),
    odendi: s.odendi === true,
    ...(satisUcretsizMi(s) ? { ucretsiz: true } : {}),
  })).sort(tariheGore);

  // Detay satırında ödeme yöntemi: kredi kartıyla ödenen kayıt "Ödendi" görünür ama para blokaj
  // süresince hesaba geçmemiştir; rapor bunu Durum sütununda belirtir (yöntem + hesaba geçiş günü).
  const odemeBilgisi = (s) => ({
    yontem: s.yontem || "",
    kkBlokajda: s.odendi === true && s.yontem === "Kredi Kartı" && !kartTahsilEdildiMi(s.kartKomisyonu),
    kkHesabaGecis: s.yontem === "Kredi Kartı" ? (s.kartKomisyonu?.hesabaGecis || "") : "",
  });

  // Anlaşmalı servis firmalarına satılan parçalar (Altuntaş dışı servislerdeki Altuntaş parçaları)
  const anlasmaliParcaTutar = {}, anlasmaliParcaKdv = {};
  const anlasmaliServisler = canliServisler.filter(s => ayIci(mt(s)) && isParcaUcretliMi(s) && !isAltuntasServisi(s, factoryName));
  anlasmaliServisler.forEach(s => {
    const cur = s.parcaCurrency || s.currency;
    const bedel = altuntasParcaBedeli(s);
    paraEkle(anlasmaliParcaTutar, cur, bedel);
    paraEkle(anlasmaliParcaKdv, cur, kdvBol(s.faturaTipi, bedel, mt(s), s, cur, "s" + s.id, { firma: custAdi(s.customerId), tur: "Servis" }));
  });
  // Firma firma detay: hangi müşterinin makinasına, hangi anlaşmalı servis firması üzerinden parça satıldı (eskiden yeniye)
  const anlasmaliParcaDetay = anlasmaliServisler.map(s => {
    const bedel = altuntasParcaBedeli(s);
    const cur = s.parcaCurrency || s.currency;
    return {
      firma: custAdi(s.customerId), tarih: mt(s) || "", ...ibareAlani(s), servisFirma: s.islemFirma || "—",
      tutar: tekPara(cur, bedel), kdv: tekPara(cur, tahsilEdilecekKdv(s.faturaTipi, bedel, mt(s), kdvRates, s)),
      odendi: s.odendi === true,
      ...odemeBilgisi(s),
    };
  }).sort(tariheGore);

  // ── BAKIM ONARIM (SERVİS) ────────────────────────────────────────────────────
  // Bölüm geliri = işçilik (Altuntaş, ücretli) + Altuntaş parça + anlaşmalı servis parçası.
  // Fatura tipi ve onarım yeri kırılımları bölüm net toplamıyla birebir tutar (yansıtılan komisyon
  // düzeltmesi aşağıdaki ikinci turda hepsinden orantılı düşülür).
  const ayServisler = canliServisler.filter(s => ayIci(mt(s)));
  const iscilikTutar = {}, servisParcaTutar = {}, servisKdv = {}, servisFatura = {}, onarimYeriMap = {};
  ayServisler.forEach(s => {
    const iscilik = isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0;
    const parcaAlt = (isParcaUcretliMi(s) && isAltuntasServisi(s, factoryName)) ? altuntasParcaBedeli(s) : 0;
    const parcaTum = isParcaUcretliMi(s) ? altuntasParcaBedeli(s) : 0; // Altuntaş + anlaşmalı (bölüm geliri)
    const parcaCur = s.parcaCurrency || s.currency;
    if (iscilik) paraEkle(iscilikTutar, s.currency, iscilik);
    if (parcaAlt) paraEkle(servisParcaTutar, parcaCur, parcaAlt);
    if (iscilik + parcaAlt > 0) paraEkle(servisKdv, s.currency, kdvBol(s.faturaTipi, iscilik + parcaAlt, mt(s), s, s.currency, "s" + s.id, { firma: custAdi(s.customerId), tur: "Servis" }));
    // Fatura tipi kırılımı (işçilik + tüm parça): net + KDV, her servis 1 adet
    // Spec 0079 (triyaj bulgu 4): tevkifat her çağrıda ayrı yuvarlandığı için işçilik ve parça ayrı bölünürse toplamları KDV
    // özetinin birleşik bölmesinden 1 kuruş sapabilir. Tevkifatlı serviste bize kalan KDV birleşik bedelde bulunur, parçalara
    // bedel oranıyla dağıtılır (artık kuruş parçada). Tevkifatsız serviste hesap bugünküyle birebir aynıdır.
    const ftBol = satisKdvBolumu(s.faturaTipi, iscilik + parcaTum, mt(s), kdvRates, s);
    const iscKdv = ftBol.tevkifatli && iscilik > 0 && parcaTum > 0 ? Math.round(ftBol.bizKdv * iscilik / (iscilik + parcaTum) * 100) / 100
      : tahsilEdilecekKdv(s.faturaTipi, iscilik, mt(s), kdvRates, s);
    const parKdv = ftBol.tevkifatli && iscilik > 0 && parcaTum > 0 ? Math.round((ftBol.bizKdv - iscKdv) * 100) / 100
      : tahsilEdilecekKdv(s.faturaTipi, parcaTum, mt(s), kdvRates, s);
    if (iscilik > 0) ftEkle(servisFatura, s.faturaTipi, s.currency, iscilik, iscKdv, 0);
    if (parcaTum > 0) ftEkle(servisFatura, s.faturaTipi, parcaCur, parcaTum, parKdv, 0);
    ftEkle(servisFatura, s.faturaTipi, s.currency, 0, 0, 1);
    // Onarım yeri kırılımı: adet + net gelir (işçilik + tüm parça)
    const yer = s.repairPlace || "Belirtilmemiş";
    if (!onarimYeriMap[yer]) onarimYeriMap[yer] = { adet: 0, net: {} };
    onarimYeriMap[yer].adet += 1;
    if (iscilik > 0) paraEkle(onarimYeriMap[yer].net, s.currency, iscilik);
    if (parcaTum > 0) paraEkle(onarimYeriMap[yer].net, parcaCur, parcaTum);
  });
  // Yansıtılan komisyon (servis+parça matrahına gömülü) gelire girmemeli → işçilik/parça oranında düş.
  // Altuntaş dışı serviste parça payı anlasmaliParcaTutar'dan düşülür (o dizide toplandığı için).
  ayServisler.forEach(s => {
    const yk = yansitilanKomisyon(s);
    if (yk <= 0) return;
    const isc = isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0;
    const par = isParcaUcretliMi(s) ? altuntasParcaBedeli(s) : 0;
    const tot = isc + par;
    if (tot <= 0) return;
    if (isc > 0) { paraEkle(iscilikTutar, s.currency, -yk * isc / tot); ftEkle(servisFatura, s.faturaTipi, s.currency, -yk * isc / tot, 0, 0); }
    if (par > 0) {
      const parCur = s.parcaCurrency || s.currency;
      paraEkle(isAltuntasServisi(s, factoryName) ? servisParcaTutar : anlasmaliParcaTutar, parCur, -yk * par / tot);
      ftEkle(servisFatura, s.faturaTipi, parCur, -yk * par / tot, 0, 0);
    }
  });
  // Onarım yeri kırılımı sabit sıra (Yerinde / Fabrikada / Fabrika Teslim) + kalanlar
  const onarimYeriSirasi = ["Yerinde Onarım", "Fabrikada Onarım", "Fabrika Teslim"];
  const onarimYeriKirilimi = Object.keys(onarimYeriMap)
    .sort((a, b) => (onarimYeriSirasi.indexOf(a) + 1 || 99) - (onarimYeriSirasi.indexOf(b) + 1 || 99))
    .map(yer => ({ yer, adet: onarimYeriMap[yer].adet, net: onarimYeriMap[yer].net }));
  const servisTipMap = {};
  ayServisler.forEach(s => { const k = s.type || "Diğer"; servisTipMap[k] = (servisTipMap[k] || 0) + 1; });
  const servisKirilimi = Object.entries(servisTipMap).sort((a, b) => b[1] - a[1]).map(([tip, adet]) => ({ tip, adet }));

  // Firma firma servis detayı — hangi firmaya BİZ servis verdik; işçilik, parça ücreti ve KDV ayrı ayrı.
  // Anlaşmalı/dış firmanın yaptığı servisler bu listede YOK (kullanıcı kararı: "bizim tarafımızdan
  // yapılmadı, iki kere yazmasın") — onlar yalnız "Anlaşmalı servislere parça" tablosunda görünür.
  // Kayıt adedi (servisAdet) ve kırılımlar yine tüm servisleri sayar.
  const servisDetay = ayServisler.filter(s => isAltuntasServisi(s, factoryName)).map(s => {
    const iscilik = isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0;
    const parca = (isParcaUcretliMi(s) && isAltuntasServisi(s, factoryName)) ? altuntasParcaBedeli(s) : 0;
    return {
      firma: custAdi(s.customerId), tarih: mt(s) || "", ...ibareAlani(s), tip: s.type || "Diğer", islemFirma: s.islemFirma || "—",
      iscilik: tekPara(s.currency, iscilik),
      parca: tekPara(s.parcaCurrency || s.currency, parca),
      kdv: tekPara(s.currency, iscilik + parca > 0 ? tahsilEdilecekKdv(s.faturaTipi, iscilik + parca, mt(s), kdvRates, s) : 0),
      odendi: s.odendi === true,
      // Ücretsiz verilen servis: ne işçilik ne ücretli parça var (fiyat girilmemiş; "ödendi" işareti
      // kullanıcı için "kapatıldı" anlamına gelir). Raporda "Ödendi" yerine "Ücretsiz" etiketlenir.
      ucretsiz: !(isServisUcretliMi(s, factoryName) || isParcaUcretliMi(s)),
      ...odemeBilgisi(s),
    };
  }).sort(tariheGore);
  // Ücretli / ücretsiz servis sayıları — özet ve bölümde "12 servis · 9 ücretli · 3 ücretsiz" için.
  const servisUcretliAdet = ayServisler.filter(s => isServisUcretliMi(s, factoryName) || isParcaUcretliMi(s)).length;
  const servisUcretsizAdet = ayServisler.length - servisUcretliAdet;

  // ── TAHSİLAT (gerçekleşen) ──────────────────────────────────────────────────
  const ayOdemeler = canliOdemeler.filter(p => ayIci(p.tarih));
  // Spec 0040 R6, R17: çek kaydına bağlı tahsilat tahsil ya da ciro ayında gelire girer (odemeGelirTarihi); bağlı olmayan
  // tahsilatta ay bugünkü gibi tahsilat tarihidir. Bekleyen çek tek kaynaktan (cekBekliyorMu).
  const gerceklesen = canliOdemeler.filter(p => isPaymentReceived(p) && ayIci(odemeGelirTarihi(p)));
  const bekleyenCekler = ayOdemeler.filter(cekBekliyorMu);
  const tahsilatTutar = {}, bekleyenCekTutar = {};
  bekleyenCekler.forEach(p => paraEkle(bekleyenCekTutar, p.currency, p.tutar));
  // Extra Kalıp + yedek parça (kargo) satışlarının bu ay TAHSİL EDİLEN (satisTahsilEdildi) tutarları da
  // tahsilata katılır (kullanıcı kararı). Tutar KDV DAHİLdir (müşteri KDV dahil öder). Satışlarda ayrı
  // bir tahsilat tarihi yok → ay ölçütü satış tarihidir. Çek ancak tahsil edilince buraya girer.
  // Bir makina ödemesindeki (payment) KDV: fatura tipine göre KDV DAHİL tutardan ayrılır (KK yansıtmada
  // komisyon payı hariç tutulur — ekrandaki Finance ile aynı). Faturasız/yurtdışı müşteride 0.
  const odemeKdv = (p) => {
    const c = customers.find(x => String(x.id) === String(p.customerId));
    // Spec 0079 revizyon 2 (R9/2): ödemedeki KDV müşterinin gerçekten ödediği (tevkifat düşülmüş) orandan ayrılır.
    const oran = c ? tahsilKdvOrani(c.faturali, p.tarih, kdvRates, c) : 0;
    if (oran <= 0) return 0;
    const tutar = parseMoney(p.tutar);
    const kom = (p.yontem === "Kredi Kartı" && p.kartKomisyonu && p.kartKomisyonu.yansitildi) ? Number(p.kartKomisyonu.toplamKesinti) || 0 : 0;
    const mal = (tutar - kom * oran / 100) / (1 + oran / 100);
    return tutar - mal;
  };
  // Satış/servis tahsilatları — ay ölçütü TAHSİLAT TARİHİ (tahsilatTarihiOf: tahsilatTarihi / KK hesabaGecis /
  // yoksa satış-servis tarihi). Bu yüzden yalnız o ayın satışları değil, tahsilat tarihi o ayda olan TÜM
  // tahsil edilmiş (satisTahsilEdildi) kayıtlar taranır. Böylece ağustos işi ekimde ödenince ekime düşer.
  // Tutar/KDV yine satış tarihinin KDV oranıyla hesaplanır; yalnız ay grubu tahsilat tarihine göredir.
  // Spec 0044 (Q2, C2): tahsilat kalemi (bize ait bedel + KDV, tahsilat tarihi, yöntem) lib/satisTahsilat.js'ten; kasa
  // bakiyesi aynı fonksiyonu çağırır.
  const NOT = { servis: "Bakım onarım", kalip: "Extra kalıp", yedekParca: "Yedek parça (kargo ve fabrika teslim)" };
  const satisTahsilatlari = satisTahsilatKalemleri({ services: canliServisler, partSales: canliKalipSatislari, yedekParcaSatislar: canliYedekKargo }, { factoryName, kdvRates })
    .filter(k => satisTahsilEdildi(k.kayit) && ayIci(k.tarih))
    .map(k => ({
      firma: k.kaynak === "yedekParca" ? kargoAlici(k.kayit) : custAdi(k.kayit.customerId), currency: k.currency, tutar: k.tutar, kdv: k.kdv,
      yontem: k.yontem, tarih: k.tarih, not: NOT[k.kaynak], kaynak: NOT[k.kaynak],
    }));
  // Birleşik tahsilat listesi: ödeme defteri (makina) + satış tahsilatları (bakım onarım/kalıp/yedek parça).
  const tumTahsilatlar = [
    ...gerceklesen.map(p => ({ firma: custAdi(p.customerId), currency: p.currency, tutar: parseMoney(p.tutar), kdv: odemeKdv(p), yontem: p.yontem || "Nakit", tarih: p.tarih || "", not: p.not || "", kaynak: "Makina ödemesi" })),
    ...satisTahsilatlari,
  ];
  // tahsilatTutar = KDV DAHİL giren para; tahsilatKdv = içindeki KDV; tahsilatNet = KDV hariç kısım.
  const tahsilatKdv = {};
  tumTahsilatlar.forEach(t => { paraEkle(tahsilatTutar, t.currency, t.tutar); paraEkle(tahsilatKdv, t.currency, t.kdv || 0); });
  const subObj2 = (a, b) => { const r = { ...a }; for (const k in b) r[k] = (r[k] || 0) - b[k]; return r; };
  const tahsilatNet = subObj2(tahsilatTutar, tahsilatKdv);
  // Kaynak kırılımı — giren para nereden geldi; her kaynak KDV hariç (net) + içindeki KDV.
  const tahsilatKaynakMap = {};
  tumTahsilatlar.forEach(t => {
    const k = t.kaynak || "Makina ödemesi";
    if (!tahsilatKaynakMap[k]) tahsilatKaynakMap[k] = { tutar: {}, net: {}, kdv: {}, adet: 0 };
    paraEkle(tahsilatKaynakMap[k].tutar, t.currency, t.tutar);
    paraEkle(tahsilatKaynakMap[k].kdv, t.currency, t.kdv || 0);
    paraEkle(tahsilatKaynakMap[k].net, t.currency, t.tutar - (t.kdv || 0));
    tahsilatKaynakMap[k].adet++;
  });
  const TAHSILAT_KAYNAK_SIRA = ["Makina ödemesi", "Bakım onarım", "Extra kalıp", "Yedek parça (kargo ve fabrika teslim)"];
  const tahsilatKaynakKirilimi = TAHSILAT_KAYNAK_SIRA.filter(k => tahsilatKaynakMap[k]).map(k => ({ kaynak: k, tutar: tahsilatKaynakMap[k].tutar, net: tahsilatKaynakMap[k].net, kdv: tahsilatKaynakMap[k].kdv, adet: tahsilatKaynakMap[k].adet }));
  // Firma firma tahsilat detayı — kimden, ne kadar, hangi yöntemle tahsil edildi.
  // Tarihe göre en eskiden en yeniye sıralı (tarih ISO "YYYY-MM-DD" → string karşılaştırması;
  // tarihsiz kayıtlar en sona). Ödeme defteri + satış tahsilatları karışık geldiği için burada sıralanır.
  const tahsilatDetay = tumTahsilatlar
    .slice()
    .sort((a, b) => (a.tarih || "9999").localeCompare(b.tarih || "9999"))
    .map(t => ({
      firma: t.firma, tutar: tekPara(t.currency, t.tutar), yontem: t.yontem, tarih: t.tarih, not: t.not,
    }));
  const bekleyenCekDetay = bekleyenCekler.map(p => ({
    firma: custAdi(p.customerId), tutar: tekPara(p.currency, p.tutar), vadeTarihi: p.vadeTarihi || "",
  }));
  // Yöntem kırılımı — gerçekleşen tahsilatın Nakit / Kredi Kartı / Çek vb. dağılımı (para birimi başına).
  const tahsilatYontemMap = {};
  tumTahsilatlar.forEach(t => { const y = t.yontem || "Nakit"; if (!tahsilatYontemMap[y]) tahsilatYontemMap[y] = {}; paraEkle(tahsilatYontemMap[y], t.currency, t.tutar); });
  const tahsilatYontemKirilimi = Object.entries(tahsilatYontemMap)
    .map(([yontem, tutar]) => ({ yontem, tutar, adet: tumTahsilatlar.filter(t => (t.yontem || "Nakit") === yontem).length }))
    .sort((a, b) => b.adet - a.adet);

  // ── ALACAK DURUMU (rapor tarihi itibarıyla) ─────────────────────────────────
  const alacak = {};
  // Firma firma alacak detayı — her müşterinin toplam açık borcu ve borcun kaynak(lar)ı
  const alacakMap = new Map(); // id -> { firma, tutar:{}, kaynaklar:Set }
  const alacakKaynakMap = {}; // kaynak -> {cur: tutar} (özet kutusundaki "ne için" kırılımı)
  const ekleAlacak = (id, cur, v, kaynak) => ekleAlacakAd(String(id), custAdi(id), cur, v, kaynak);
  // Ad-anahtarlı ekleme — müşteri olmayan borçlular (bayi / dış firma yedek parça kargosu) için.
  const ekleAlacakAd = (key, firma, cur, v, kaynak) => {
    if (!alacakMap.has(key)) alacakMap.set(key, { firma, tutar: {}, kaynaklar: new Set() });
    const rec = alacakMap.get(key);
    paraEkle(rec.tutar, cur, v);
    rec.kaynaklar.add(kaynak);
    if (!alacakKaynakMap[kaynak]) alacakKaynakMap[kaynak] = {};
    paraEkle(alacakKaynakMap[kaynak], cur, v);
  };
  // Yaşlandırma (aging): her açık borç kalemini yaşına (bugün − ilgili tarih) göre 0-30/31-60/61-90/90+
  // kovasına dağıt; kova başına toplam tutar + kaç ayrı firma. Referans tarih rapor anı (bugün).
  const bugunMs = Date.now();
  const yasGunu = (iso) => { if (!iso) return null; const d = new Date(iso); return isNaN(d.getTime()) ? null : Math.floor((bugunMs - d.getTime()) / 86400000); };
  // Spec 0061 R8, C8: kova adı ve sırası ortak yardımcıdan (yaslandirma.js); yaş referansı burada rapor anıdır (R14).
  const yasMap = {};
  const yasEkle = (firmKey, date, cur, v) => {
    const ad = yasKovaAdi(yasGunu(date));
    if (!yasMap[ad]) yasMap[ad] = { tutar: {}, firmalar: new Set() };
    paraEkle(yasMap[ad].tutar, cur, v);
    yasMap[ad].firmalar.add(String(firmKey));
  };
  // Spec 0171 Karar 45: iadesi olan makinada kayıtlı kalanBorc iadeden öncesine aittir; borç iadeyle canlı hesaplanır.
  const iadeliIdler = iadeler ? iadeliMusteriIdleri(iadeler) : null;
  const kalanOf = (c) => (iadeliIdler?.has(String(c.id)) ? calcKalanBorc(c, canliOdemeler, kdvRates, iadeler) : c.kalanBorc);
  canliMusteriler.forEach(c => { const kb = kalanOf(c); if (parseMoney(kb) > 0) { paraEkle(alacak, c.currency, kb); ekleAlacak(c.id, c.currency, kb, "Makina bakiyesi"); yasEkle(c.id, mt(c), c.currency, parseMoney(kb)); /* spec 0184 R12 */ } });
  // Çek tahsil edilmemiş / kredi kartı bloke (tek çekim, hesaba geçmemiş) servisler de alacak (satisTahsilEdildi false).
  canliServisler.filter(s => (isServisUcretliMi(s, factoryName) || isParcaUcretliMi(s)) && !satisTahsilEdildi(s)).forEach(s => {
    const toplam = (isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0) + (isParcaUcretliMi(s) ? altuntasParcaBedeli(s) : 0);
    const kdvli = toplam + tahsilEdilecekKdv(s.faturaTipi, toplam, mt(s), kdvRates, s);
    paraEkle(alacak, s.currency, kdvli);
    ekleAlacak(s.customerId, s.currency, kdvli, "Servis");
    yasEkle(s.customerId, mt(s), s.currency, kdvli);
  });
  // Spec 0007: borçlu tarafı tek kaynaktan (kalipBorcTarafi). Bayi → yedek parça bayi borcuyla aynı "b:" satırı (adla
  // bulunursa); "Diğer" veya bulunamayan ad → "x:" satırı (yedek parça dış firma anahtarıyla aynı). Toplam alacak değişmez.
  canliKalipSatislari.forEach(p => {
    const taraf = kalipBorcTarafi(p, factoryName);
    if (!taraf) return;
    const kdvli = parseMoney(p.ucret) + tahsilEdilecekKdv(p.faturaTipi, p.ucret, mt(p), kdvRates, p);
    paraEkle(alacak, p.currency, kdvli);
    if (taraf.tip === "musteri") { ekleAlacak(p.customerId, p.currency, kdvli, "Extra kalıp"); yasEkle(p.customerId, mt(p), p.currency, kdvli); return; }
    const bayi = taraf.tip === "bayi" ? (dealers || []).find(d => !d.deletedAt && d.name === taraf.ad) : null;
    const key = bayi ? "b:" + bayi.id : "x:" + taraf.ad;
    ekleAlacakAd(key, bayi ? bayi.name : taraf.ad, p.currency, kdvli, "Extra kalıp");
    yasEkle(key, mt(p), p.currency, kdvli);
  });
  // Ödenmemiş yedek parça (kargo) satışları — müşteri alıcı kendi firma satırına birleşir; bayi/dış firma ayrı satır.
  // Çek ile ödenip henüz tahsil edilmemiş olanlar da borç (satisTahsilEdildi false).
  canliYedekKargo.filter(s => !satisTahsilEdildi(s) && kargoBedeli(s) > 0).forEach(s => {
    const kdvli = kargoBedeli(s) + tahsilEdilecekKdv(s.faturaTipi, kargoBedeli(s), mt(s), kdvRates, s);
    paraEkle(alacak, s.currency, kdvli);
    const firmKey = s.aliciTipi === "musteri" ? "m:" + s.musteriId : (s.disFirma ? "x:" + (s.disFirmaAd || "") : "b:" + s.dealerId);
    if (s.aliciTipi === "musteri") ekleAlacak(s.musteriId, s.currency, kdvli, "Yedek parça (kargo ve fabrika teslim)");
    else ekleAlacakAd(s.disFirma ? "x:" + (s.disFirmaAd || "") : "b:" + s.dealerId, kargoAlici(s), s.currency, kdvli, "Yedek parça (kargo ve fabrika teslim)");
    yasEkle(firmKey, mt(s), s.currency, kdvli);
  });
  const alacakDetay = [...alacakMap.values()].map(x => ({ firma: x.firma, tutar: x.tutar, kaynaklar: [...x.kaynaklar] }));
  const alacakYaslandirma = YAS_SIRA.filter(a => yasMap[a]).map(a => ({ aralik: a, firma: yasMap[a].firmalar.size, tutar: yasMap[a].tutar }));
  const ALACAK_KAYNAK_SIRA = ["Makina bakiyesi", "Servis", "Extra kalıp", "Yedek parça (kargo ve fabrika teslim)"];
  const alacakKaynakKirilimi = ALACAK_KAYNAK_SIRA.filter(k => alacakKaynakMap[k]).map(k => ({ kaynak: k, tutar: alacakKaynakMap[k] }));

  // ── Kredi kartı blokajında bekleyenler (rapor anı) ──────────────────────────
  // "Ödendi" işaretli ama bloke para henüz hesaba geçmemiş kredi kartı tahsilatları: servis, extra kalıp,
  // yedek parça ve makina ödemesi. Açık alacağın bir ALT KÜMESİdir (satisTahsilEdildi/isPaymentReceived
  // false) ve hesabaGecis gününde kendiliğinden tahsilata düşer — "ne zaman geçecek" diye ayrı gösterilir.
  const kkBlokajda = [];
  const kkEkle = (firma, kaynak, tarih, kk, cur, tutar) => kkBlokajda.push({ firma, kaynak, tarih: tarih || "", hesabaGecis: kk?.hesabaGecis || "", tutar: tekPara(cur, tutar) });
  const kkBloke = (r) => r?.yontem === "Kredi Kartı" && !kartTahsilEdildiMi(r.kartKomisyonu);
  canliServisler.filter(s => s.odendi && kkBloke(s) && (isServisUcretliMi(s, factoryName) || isParcaUcretliMi(s))).forEach(s => {
    const toplam = (isServisUcretliMi(s, factoryName) ? parseMoney(s.servisUcreti) : 0) + (isParcaUcretliMi(s) ? altuntasParcaBedeli(s) : 0);
    kkEkle(custAdi(s.customerId), "Servis", s.date, s.kartKomisyonu, s.currency, toplam + tahsilEdilecekKdv(s.faturaTipi, toplam, mt(s), kdvRates, s));
  });
  canliKalipSatislari.filter(p => p.odendi && !p.ucretsizMi && kkBloke(p)).forEach(p =>
    kkEkle(custAdi(p.customerId), "Extra kalıp", p.tarih, p.kartKomisyonu, p.currency, parseMoney(p.ucret) + tahsilEdilecekKdv(p.faturaTipi, p.ucret, mt(p), kdvRates, p)));
  canliYedekKargo.filter(s => s.odendi && kkBloke(s) && kargoBedeli(s) > 0).forEach(s =>
    kkEkle(kargoAlici(s), "Yedek parça (kargo ve fabrika teslim)", s.tarih, s.kartKomisyonu, s.currency, kargoBedeli(s) + tahsilEdilecekKdv(s.faturaTipi, kargoBedeli(s), mt(s), kdvRates, s)));
  canliOdemeler.filter(p => kkBloke(p)).forEach(p => kkEkle(custAdi(p.customerId), "Makina ödemesi", p.tarih, p.kartKomisyonu, p.currency, parseMoney(p.tutar)));
  kkBlokajda.sort((a, b) => (a.hesabaGecis || "9999").localeCompare(b.hesabaGecis || "9999"));
  const kkBlokajdaTutar = {};
  kkBlokajda.forEach(x => { for (const c in x.tutar) paraEkle(kkBlokajdaTutar, c, x.tutar[c]); });

  // ── TEKLİFLER ───────────────────────────────────────────────────────────────
  const ayTeklifler = canliTeklifler.filter(t => t.type === "teklif" && ayIci(t.tarih));
  const onaylanan = ayTeklifler.filter(t => t.durum === "onaylandi" || t.satisTamam === true).length;
  // Firma firma teklif detayı — tutar (teklif para biriminde), durum, satışa dönüp dönmediği (eskiden yeniye)
  const teklifDetay = ayTeklifler.map(t => ({
    firma: t.firma || custAdi(t.customerId),
    tutar: tekPara(t.currency, teklifToplami(t)),
    durum: (t.satisTamam === true && t.durum !== "onaylandi") ? "Satışa döndü" : (TEKLIF_DURUM_ETIKET[t.durum] || t.durum || "—"),
    tarih: t.tarih || "",
  })).sort(tariheGore);

  // ── YÖNETİCİ ÖZETİ + KDV BEYANNAME ÖZETİ ────────────────────────────────────
  // Her tutar kendi para biriminde tutulur; rates ({usd,eur}) verilirse yaklaşık TL toplamı
  // da eklenir (yalnızca bilgi amaçlı, kur App.jsx'te tek noktadan çekilir).
  const toTL = (obj) => {
    let s = obj.TRY || 0;
    if (rates?.usd) s += (obj.USD || 0) * rates.usd;
    if (rates?.eur) s += (obj.EUR || 0) * rates.eur;
    return s;
  };
  const topla = (...objs) => { const r = {}; objs.forEach(o => { for (const k in (o || {})) r[k] = (r[k] || 0) + o[k]; }); return r; };
  // Toplam gelir (KDV hariç net) — RAPORDA GÖSTERİLMEZ (kullanıcı kararı: "ciro" kaldırıldı, her başlık
  // kendi toplamıyla durur), yalnız iç hesap/karşılaştırma için tutulur: makina + işçilik + Altuntaş
  // servis parçası + extra kalıp + anlaşmalı parça + yedek parça (kargo).
  // Spec 0171 R9, R10, R11/2: satıştan iade ayrı kova; kendi ayında ciroNet ve toplam KDV'den düşülür, kırılımlar ve adetler
  // değişmez. Kayıt yokken alan hiç yok ve düşüm boş nesnedir (çıktı birebir eski, AC-31, AC-51).
  const satistanIade = iadeler ? iadeOzeti(iadeler, { baslangic: `${ay}-01`, bitis: `${ay}-${String(gunSayisi).padStart(2, "0")}` }, { customers }) : null;
  const eksi = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, -v]));
  const ciroNet = topla(satisTutar, iscilikTutar, servisParcaTutar, extraKalipTutar, anlasmaliParcaTutar, yedekKargoTutar, eksi(satistanIade?.net));
  // Bu ay doğan toplam KDV (beyanname özeti): satış + servis/parça + extra kalıp + anlaşmalı parça + yedek parça (kargo)
  const toplamKdv = topla(satisKdv, servisKdv, extraKalipKdv, anlasmaliParcaKdv, yedekKargoKdv, eksi(satistanIade?.kdv));
  // Bölüm başlık toplamları (net + KDV) — her gelir başlığında gösterilir.
  const servisNet = topla(iscilikTutar, servisParcaTutar, anlasmaliParcaTutar);
  const servisBolumKdv = topla(servisKdv, anlasmaliParcaKdv);
  // ── Toplam Ödenen Banka Komisyonu — bu ayki TÜM kredi kartlı ödeme + kalıp/yedek parça satışlarının
  // komisyon snapshot'ı (müşteriye yansıtılan dahil; banka her durumda keser). Gider olarak gösterilir.
  const bankaKomisyonuTutar = {};
  const komisyonEkle = (rec) => {
    const kk = rec && rec.kartKomisyonu;
    if (rec?.yontem === "Kredi Kartı" && kk && Number(kk.toplamKesinti) > 0) paraEkle(bankaKomisyonuTutar, rec.currency, Number(kk.toplamKesinti));
  };
  ayOdemeler.forEach(komisyonEkle);
  ayKalipSatislari.forEach(komisyonEkle);
  ayYedekKargo.forEach(komisyonEkle);
  ayServisler.forEach(komisyonEkle);
  // ── Kredi kartı ile satış — ödeme yöntemi Kredi Kartı olan satış/tahsilatların toplamı (KDV dahil,
  // kartla çekilen tutar). Makina ödemeleri (payment) + Extra Kalıp + Yedek Parça + Servis. Para birimi başına.
  const krediKartiSatisTutar = {};
  const kartSatisEkle = (bedel, currency, faturaTipi, tarih, kayit) => { if (bedel > 0) paraEkle(krediKartiSatisTutar, currency, bedel + tahsilEdilecekKdv(faturaTipi, bedel, tarih, kdvRates, kayit)); };
  ayKalipSatislari.forEach(p => { if (p.yontem === "Kredi Kartı") kartSatisEkle(parseMoney(p.ucret), p.currency, p.faturaTipi, mt(p), p); });
  ayYedekKargo.forEach(s => { if (s.yontem === "Kredi Kartı") kartSatisEkle(kargoBedeli(s), s.currency, s.faturaTipi, mt(s), s); });
  ayServisler.forEach(s => { if (s.yontem === "Kredi Kartı") kartSatisEkle(parseMoney(s.servisUcreti) + (s.parcaUcretsizMi ? 0 : parseMoney(s.parcaUcreti)), s.currency, s.faturaTipi, mt(s), s); });
  ayOdemeler.forEach(p => { if (p.yontem === "Kredi Kartı") paraEkle(krediKartiSatisTutar, p.currency, parseMoney(p.tutar)); }); // ödeme zaten KDV dahil kart tutarı
  const digerGelir = digerGelirOzeti(digerGelirler, gelirTurleri, { baslangic: `${ay}-01`, bitis: `${ay}-${String(gunSayisi).padStart(2, "0")}` });
  const ozet = {
    ciroNet, tahsilat: tahsilatTutar, alacak,
    ciroNetTL: rates ? toTL(ciroNet) : null,
    tahsilatTL: rates ? toTL(tahsilatTutar) : null,
    alacakTL: rates ? toTL(alacak) : null,
    toplamKdv, toplamKdvTL: rates ? toTL(toplamKdv) : null,
    krediKartiSatis: krediKartiSatisTutar, krediKartiSatisTL: rates ? toTL(krediKartiSatisTutar) : null,
    bankaKomisyonu: bankaKomisyonuTutar, bankaKomisyonuTL: rates ? toTL(bankaKomisyonuTutar) : null,
  };

  return {
    ay,
    ayEtiketi: new Date(yil, ayNo - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" }),
    donem: `${fmtD(1)} - ${fmtD(gunSayisi)}`,
    olusturmaTarihi: new Date().toLocaleDateString("tr-TR"),
    // Makina satışları
    satisAdet: satislar.length, satisTutar, faturaTutar, satisKdv, komisyonTutar, ikinciElAdet,
    // Spec 0184 R18, R20: teslim adedi (olay tarihi) yalnız fatura tarihi girilmiş kayıt varken; satisAdet para kümesidir.
    ...(faturaTarihliVar ? { teslimAdet: teslimSatislar.length } : {}),
    modelKirilimi, satisYapanKirilimi, satisDetay, makinaFaturaKirilimi: ftSirali(makinaFatura),
    // Extra kalıp
    extraKalipAdet: extraKalip.filter(p => !p.ucretsizMi).length, extraKalipTutar, extraKalipKdv, extraKalipDetay,
    extraKalipTeslim, extraKalipFaturaKirilimi: ftSirali(kalipFatura),
    // Anlaşmalı servis parçası (Bakım Onarım bölümünde gösterilir)
    anlasmaliParcaTutar, anlasmaliParcaDetay,
    // Yedek parça (kargo ve fabrika teslim) satışları
    yedekKargoAdet: ayYedekKargo.length, yedekKargoMiktar, yedekKargoTutar, yedekKargoKdv,
    yedekKargoMusteriTutar, yedekKargoBayiTutar, yedekKargoTeslim, yedekKargoTeslimTutar, yedekKargoDetay,
    yedekKargoFaturaKirilimi: ftSirali(kargoFatura),
    // Bakım onarım (servis) — bölüm net/KDV toplamı + onarım yeri + fatura tipi kırılımları
    servisAdet: ayServisler.length, servisUcretliAdet, servisUcretsizAdet, iscilikTutar, servisParcaTutar, servisKdv, servisKirilimi, servisDetay,
    servisNet, servisBolumKdv, onarimYeriKirilimi, servisFaturaKirilimi: ftSirali(servisFatura),
    // Tahsilat
    tahsilatAdet: tumTahsilatlar.length, tahsilatTutar, tahsilatNet, tahsilatKdv, tahsilatDetay, tahsilatYontemKirilimi, tahsilatKaynakKirilimi,
    bekleyenCekAdet: bekleyenCekler.length, bekleyenCekTutar, bekleyenCekDetay,
    cekTahsilAdet: gerceklesen.filter(p => p.yontem === "Çek").length,
    // Alacak (rapor anı) — borçlu firma sayısı tüm kaynakları (bakiye/servis/kalıp/kargo) kapsar
    borcluFirma: alacakMap.size, acikBorc: alacak, alacakDetay, alacakYaslandirma, alacakKaynakKirilimi,
    kkBlokajda, kkBlokajdaTutar,
    gecikenCek: canliOdemeler.filter(isCekVadesiGecmis).length,
    gecikenTaksit: canliMusteriler.filter(taksitGecikmisMi).length,
    // Teklifler
    teklifAdet: ayTeklifler.length, onaylananTeklif: onaylanan, teklifDetay,
    bekleyenTeklif: canliTeklifler.filter(t => t.type === "teklif" && t.durum === "gonderildi").length,
    // Kredi kartı ile satış (KDV dahil) + toplam ödenen banka komisyonu (gider)
    krediKartiSatisTutar, bankaKomisyonuTutar,
    // Yönetici özeti + KDV beyanname özeti
    ozet, toplamKdv, anlasmaliParcaKdv, sahipsizAdet,
    kdvKalemleri: { satis: satisKdv, servis: servisKdv, extraKalip: extraKalipKdv, anlasmaliParca: anlasmaliParcaKdv, yedekKargo: yedekKargoKdv },
    // Spec 0079 R22: alıcının beyan edeceği KDV bilgi rakamıdır, toplamKdv'ye girmez (C3).
    ...(tevkifatKayitlari.size ? { tevkifatliSatis: { adet: tevkifatKayitlari.size, matrah: tevMatrah, toplamKdv: tevToplamKdv, aliciBeyan: tevAlici, bizBeyan: tevBiz,
      detay: detaySirali(tevDetay) } } : {}),
    // R29/2: tahsil edilecek fatura toplamı matraha eşittir (KDV tahsil edilmez); kutu tahakkuk esaslıdır.
    ...(ihracKayitlari.size ? { ihracKayitliTeslim: { adet: ihracKayitlari.size, matrah: ihrMatrah, toplamKdv: ihrToplamKdv, ertelenenKdv: ihrErtelenen, faturaToplami: { ...ihrMatrah },
      detay: detaySirali(ihrDetay) } } : {}),
    // Spec 0164 R12–R14: istisnalı teslim yoksa anahtar hiç yok (kıyas testleri buna dayanır).
    // Spec 0170 R7/2, C4: satışa bağlı olmayan gelirler kendi alanında, yalnız ayda kayıt varken (yoksa anahtar hiç yok, AC-17).
    // ciroNet, toplamKdv, alacak ve tahsilat bu alanı okumaz; açıklama taşınmaz (R16).
    ...(digerGelir ? { digerGelir } : {}),
    // Spec 0171 R11/2 (AC-51): satıştan iade yalnız ayda kayıt varken.
    ...(satistanIade ? { satistanIade } : {}),
    ...(istisnaKayitlari.size ? { kdvIstisnaliTeslim: { adet: istisnaKayitlari.size, matrah: istMatrah,
      numarasiz: istisnaKayitlari.size - istisnaNumarali.size, detay: detaySirali(istDetay) } } : {}),
  };
};

// "YYYY-MM" bir ay geri
export const oncekiAyStr = (ay) => {
  const [y, m] = String(ay).split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
