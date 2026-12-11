import { parseMoney, tahsilEdilecekKdv, tahsilKdvOrani, yerelBugun } from "./utils";
import { tahsilatGunuYaz, tahsilatGunuFormHatasi } from "./satisTahsilat";
import { faturaTarihiUygula } from "./faturaTarihi"; // spec 0184 R22/2: tek yazıcı
import { satisTevkifatUygula, satisTevkifatDogrula, kartTabanKaydi, kartTabanIsaretle } from "./satisTevkifat";
import { kartKomisyonuSnapshot, kartYansitmaAyrim } from "./krediKarti";
import { ihracKayitliUygula, ihracKayitliDogrula } from "./ihracKayitli";
import { kdvIstisnasiUygula, kdvIstisnasiDogrula } from "./kdvIstisnasi";
// Extra Kalıp satışı ortak kayıt yolu (spec 0006 C3). Müşteri detayındaki Extra Kalıp formu ve Evrak'tan
// üretim AYNI alanları üretir; iki yol ayrışmasın diye kayıt kuruluşu burada tek kaynaktır.

// Form → batch'teki bütün kalıplara uygulanan ortak alanlar (kalem fiyatı ve kredi kartı hariç).
// Spec 0079 R5, R6/1, R7: tevkifat bütün kalemlere aynı yazılır (bir fatura, bir tevkifat); kapı kapalıysa alanlar silinir.
// Spec 0114 R6/2: ihraç kayıtlı işaret tek yazıcıdan (ihracKayitliUygula), tevkifatın arkasından.
// Spec 0131 R1, R8: tahsilat günü tek yazıcıdan (yeni kayıt; düzenlemede kalipGuncelle eski kayda göre yeniden yazar).
// Spec 0164 C3, R19/2: KDV istisnası ve teşvik belgesi numarası tek yazıcıdan, ihracın arkasından; parti tek faturadır, bütün
// kalıp satırları aynı işareti ve numarayı alır.
export const kalipSatisOrtak = (f, customerId, bugun) => tahsilatGunuYaz(faturaTarihiUygula(kdvIstisnasiUygula(ihracKayitliUygula(satisTevkifatUygula(kalipSatisOrtakAlanlar(f, customerId, bugun), f, f.faturaTipi), f, f.faturaTipi), f, f.faturaTipi), f), // spec 0184 R22/2
  { bugun: yerelBugun(), gun: f.tahsilatTarihi });
// Spec 0131 R3, Karar 19: formdaki gün geçersizse kayıt yapılmaz (güvenlik ağı; form da engeller).
export const kalipTahsilatGunuHatasi = (f) => tahsilatGunuFormHatasi(f, yerelBugun());
const kalipSatisOrtakAlanlar = (f, customerId, bugun) => ({
  customerId, tur: "Kalıp", tarih: f.tarih || bugun,
  currency: f.currency || "TRY", ucretsizMi: false,
  odendi: !!f.odendi, faturaTipi: f.faturaTipi,
  // Ödeme yöntemi (makina satışıyla aynı). Çek ise vade + tahsil; çek tahsil edilene kadar borçlu.
  yontem: f.yontem || "Nakit", vadeTarihi: f.yontem === "Çek" ? (f.vadeTarihi || "") : "",
  tahsilEdildi: f.yontem === "Çek" ? !!f.tahsilEdildi : false,
  // Kredi kartı: taksit sayısı (batch geneli). kartKomisyonu snapshot'ı her kalem kaydına ayrı yazılır.
  taksitSayisi: f.yontem === "Kredi Kartı" ? (f.taksitSayisi ?? null) : null,
  // Satış yapan firma bilgisi YALNIZ partSale kaydına yazılır (müşteri kaydına değil)
  satisFirma: f.satisFirma ?? null, satisFirmaAd: f.satisFirmaAd ?? "", satisFirmaYetkili: f.satisFirmaYetkili ?? "",
  satisFirmaTel: f.satisFirmaTel ?? "", satisFirmaUlke: f.satisFirmaUlke ?? "", satisFirmaSehir: f.satisFirmaSehir ?? "",
  // Servis ve Kargo Panosu (kargo takibi) alanları — form-seviyesi, batch'teki tüm kalıplara uygulanır.
  kargoDurum: f.kargoDurum || "", kargoFirma: f.kargoFirma ?? "", kargoTakipNo: f.kargoTakipNo ?? "",
  kargoTarih: f.kargoTarih ?? "", kargoSorumlusu: f.kargoSorumlusu ?? "", panoDusmeZamani: f.panoDusmeZamani ?? "",
  fabrikaTeslim: !!f.fabrikaTeslim, // panoda kargo yerine "Fabrika Teslim"
  // Teslim şekli açık işaret: form her zaman bir seçim yapar (Kargo varsayılan).
  teslimSekli: f.fabrikaTeslim ? "fabrika" : "kargo",
  // Farklı teslimat (sevk) adresi — yalnız Kargo'da. teslimatFarkli false ise diğer alanlar boşlanır.
  ...(() => {
    const farkli = !f.fabrikaTeslim && !!f.teslimatFarkli;
    return {
      teslimatFarkli: farkli,
      teslimatAd: farkli ? (f.teslimatAd ?? "") : "", teslimatTel: farkli ? (f.teslimatTel ?? "") : "",
      teslimatAdres: farkli ? (f.teslimatAdres ?? "") : "", teslimatUlke: farkli ? (f.teslimatUlke ?? "") : "",
      teslimatSehir: farkli ? (f.teslimatSehir ?? "") : "", teslimatIlce: farkli ? (f.teslimatIlce ?? "") : "",
    };
  })(),
  // Evrak'tan üretildiyse kaynak belge (R15); alt kalem kimliği kalem başına (kalemler[].teklifKalemId).
  teklifId: f.teklifId ?? null,
  // Spec 0044 R1: tahsilatın girdiği hesap; formda alan hiç yoksa (kasa yetkisi yok, Evrak) kayda dokunulmaz.
  ...(f.hesapId !== undefined ? { hesapId: f.hesapId ?? null } : {}),
});

// Yeni kalıp satışları: kayıtlar + müşterinin kalıp listesine extra olarak ekleme. kalemler:
// [{ ad, olcu, ucret, uretimFormGonder, kartKomisyonu, teklifKalemId }]. Dönüş: oluşan kayıtlar.
export const yeniKalipSatislari = (ortak, kalemler, { setPartSales, setCustomers, uid, simdi }) => {
  const batchId = uid();
  // olusturmaZamani: panoda "en son eklenen üstte" sıralaması için tam zaman damgası.
  const olusturmaZamani = simdi();
  const yeniKayitlar = kalemler.map(k => ({
    id: uid(), batchId, olusturmaZamani, ...ortak, ad: k.ad, olcu: k.olcu || "", ucret: k.ucret,
    uretimFormGonder: !!k.uretimFormGonder, kartKomisyonu: k.kartKomisyonu ?? null, teklifKalemId: k.teklifKalemId ?? null,
  }));
  setPartSales(p => [...p, ...yeniKayitlar]);
  setCustomers(p => p.map(c => c.id === ortak.customerId
    ? { ...c, kaliplar: [...(c.kaliplar || []), ...yeniKayitlar.map(r => ({ ad: r.ad, olcu: r.olcu, partSaleId: r.id }))], kalipSayisi: (c.kaliplar || []).length + yeniKayitlar.length }
    : c));
  return yeniKayitlar;
};

// Kredi kartı: kalem fiyatından {ucret, kartKomisyonu} üret. Komisyon müşteriye YANSITILDIYSA (kkYansit)
// ucret = KDV matrahı (kalem+komisyon); komisyon KDV matrahına girer ama ciroya girmez (Finance düşer).
// Yansıtılmadıysa ucret = kalem, snapshot KDV dahil kalem üzerinden (yansitildi=false, komisyonu biz üstlendik).
// Spec 0079 R13 (revizyon 2): kart tutarı müşterinin GERÇEKTEN ödediği KDV ile (tahsil oranı); taban düzenlemede kayıtlı anlık
// görüntünün tabanında kalır (kartTabanKaydi), yeni tabanla hesaplanan anlık görüntü tabanını taşır (kartTabanIsaretle).
export const kalipKartHesabi = (f, tarih, kkAyar, kdvRates) => {
  const taban = kartTabanKaydi(f);
  const kkKdvOran = tahsilKdvOrani(f.faturaTipi, tarih, kdvRates, taban); // uygulanan (tahsil edilen) KDV oranı; Yurtdışı/Faturasız → 0
  const kkBazTarih = f.kartTarihi || tarih; // blokaj kart işlem tarihinden (boşsa satış tarihi); KDV oranı satış tarihinde kalır
  const snap = (tutar, yansit) => kartTabanIsaretle(kartKomisyonuSnapshot(tutar, f.taksitSayisi, kkAyar, kkBazTarih, yansit), taban);
  return (kalemFiyat) => {
    const kalem = parseMoney(kalemFiyat);
    if (f.yontem !== "Kredi Kartı" || !f.taksitSayisi) return { ucret: kalem, kartKomisyonu: null };
    if (f.kkYansit) {
      const a = kartYansitmaAyrim(kalem, f.taksitSayisi, kkAyar, kkKdvOran, kkBazTarih);
      if (a) return { ucret: a.kdvMatrah, kartKomisyonu: snap(a.kartTutari, true) };
    }
    return { ucret: kalem, kartKomisyonu: snap(kalem + tahsilEdilecekKdv(f.faturaTipi, kalem, tarih, kdvRates, taban), false) };
  };
};
// Düzenleme kolu (R5/1): birleştirilen kayıttan tevkifat alanları formun durumuna göre yazılır ya da silinir.
export const kalipGuncelle = (eski, alanlar, f) => tahsilatGunuYaz(faturaTarihiUygula(kdvIstisnasiUygula(ihracKayitliUygula(satisTevkifatUygula({ ...eski, ...alanlar }, f, f.faturaTipi), f, f.faturaTipi), f, f.faturaTipi), f), // spec 0184 R22/2
  { eski, bugun: yerelBugun(), gun: f.tahsilatTarihi });

export const KALIP_MUSTERI_SECILMEDI = "Kalıbın gideceği müşteriyi ve makinayı seçin.";

// Extra Kalıp EKLEME (spec 0007 C2, plan K6): müşteri detayındaki form ve bayi modalı aynı yolu çağırır.
// Doğrulama (müşteri, en az bir kalıp) + kredi kartı + ortak alanlar + kayıt ve müşterinin kalıp listesi.
// Dönüş: { ok, kayitlar, musteri } | { hata }.
export const kalipSatisiEkle = (f, { customers = [], setPartSales, setCustomers, uid, simdi, bugun, kkAyar = null, kdvRates }) => {
  const musteri = customers.find(c => c.id === Number(f.customerId));
  if (!musteri) return { hata: KALIP_MUSTERI_SECILMEDI };
  const satirlar = (f.kaliplar || []).filter(k => k.ad);
  if (!satirlar.length) return { hata: "En az bir kalıp ekleyin." };
  // Spec 0164 R6/2: en dar kural (istisna) zincirin başında.
  const tevkifatHata = kdvIstisnasiDogrula(f, f.faturaTipi) || satisTevkifatDogrula(f, f.faturaTipi) || ihracKayitliDogrula(f, f.faturaTipi); // spec 0079 R6, spec 0114 R12
  if (tevkifatHata) return { hata: tevkifatHata };
  const gunHata = kalipTahsilatGunuHatasi(f);
  if (gunHata) return { hata: gunHata };
  const ortak = kalipSatisOrtak(f, musteri.id, bugun);
  const kalipKart = kalipKartHesabi(f, ortak.tarih, kkAyar, kdvRates);
  const kayitlar = yeniKalipSatislari(ortak, satirlar.map(k => { const kk = kalipKart(k.fiyat); return { ad: k.ad, olcu: k.olcu, ucret: kk.ucret, uretimFormGonder: k.uretimFormGonder, kartKomisyonu: kk.kartKomisyonu }; }),
    { setPartSales, setCustomers, uid, simdi });
  return { ok: true, kayitlar, musteri };
};
