// Gider kaydı ve dönemsel gider takibi: saf hesap motoru (spec 0001, plan K1–K38).
// React'sız; tüm tutarlar TL (C2), gider toplamlarına KDV hariç tutar girer (C1); spec 0076 R14: kısıtlı (binek araç)
// kalemde indirilemeyen KDV de eklenir (gider tutarı = matrah + indirilemeyen KDV). Tarihler projenin
// konvansiyonuyla düz string ("YYYY-MM-DD", ay "YYYY-MM") karşılaştırılır, Date'e çevrilmez.
// Para hesabı kuruş tamsayısıyla yapılır (K32): kayan noktada 3 × 33.333,33 gibi toplamlar sahte
// "aşım" üretirdi. Dışarı TL (kuruş / 100) döner.
import { kalemTedarikciIdleri } from "./maliyetKalemleri";
import { trLower, getKdvRateForDate, uid as varsayilanUid } from "./utils";
import { kurCoz, KUR_KAYNAK, dovizKurusu, karsiKurusu, paraMetni, kurSatiriMetni } from "./kur"; // spec 0153 C9/2: yaprak modül

// Spec 0074 R1: SGK, kira ve personel gibi kilitli bir davranıştır (tek ANA hedefli kalem; KDV, tedarikçi ve atama yok).
export const DAVRANIS = { NORMAL: "normal", KIRA: "kira", PERSONEL: "personel", SGK: "sgk" };
export const ATAMA = { ORTAK: "", MAKINA: "makina", MODEL: "model", DAGITMA: "dagitma" };

export const kurus = (x) => Math.round((Number(x) || 0) * 100);
export const tl = (k) => k / 100;
export const ayOf = (tarih) => String(tarih || "").slice(0, 7);

// ── Ay yardımcıları ───────────────────────────────────────────────────────────
export const ayEkle = (ay, n) => {
  const [y, m] = String(ay).split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
export const ayinSonGunu = (ay) => {
  const [y, m] = String(ay).split("-").map(Number);
  return `${ay}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
};
// Aralık tam aylardan oluşuyorsa ay listesini, değilse null döner (K1: KDV karşılaştırması ay bazlı).
export const tamAylar = (baslangic, bitis) => {
  if (!baslangic || !bitis || baslangic > bitis) return null;
  if (baslangic.slice(8) !== "01" || bitis !== ayinSonGunu(ayOf(bitis))) return null;
  const aylar = [];
  for (let a = ayOf(baslangic); a <= ayOf(bitis); a = ayEkle(a, 1)) aylar.push(a);
  return aylar;
};

// ── Tutar girişi ──────────────────────────────────────────────────────────────
// Serbest metin tutarı çözer. parseMoney'den farkı: harf içeren metni "geçersiz" sayar (AC-2: sayıya
// çevrilemeyen metin sıfır gibi sessizce kabul edilmez) ve eksi işaretini korur (negatif tutar reddi).
// Türkçe biçimde tek istisna: virgülsüz "12.5" / "1234.56" gibi tek nokta ve ardından 1–2 hane ondalıktır
// (yapıştırılan İngilizce biçim); "12.500" binliktir. tutarCoz ve tutar girdisinin yapıştırma kolu paylaşır (0045 C2).
export const noktaOndalikMi = (t) => !String(t).includes(",") && /^\d+\.\d{1,2}$/.test(String(t));
export const tutarCoz = (raw) => {
  if (raw == null || raw === "") return { bos: true, deger: 0, gecersiz: false };
  if (typeof raw === "number") return Number.isFinite(raw) ? { bos: false, deger: raw, gecersiz: false } : { bos: false, deger: 0, gecersiz: true };
  let t = String(raw).replace(/₺|TL|tl/g, "").replace(/\s/g, "");
  if (!t) return { bos: true, deger: 0, gecersiz: false };
  const eksi = t.startsWith("-");
  if (eksi) t = t.slice(1);
  if (!/^[0-9.,]+$/.test(t)) return { bos: false, deger: 0, gecersiz: true };
  // Türkçe biçim: nokta binlik, virgül ondalık. Yalnız noktalı "12.5" gibi girişte tek nokta ve ardından
  // 1–2 hane ondalık kabul edilir; "12.500" binliktir.
  if (noktaOndalikMi(t)) t = t.replace(".", ",");
  const n = parseFloat(t.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n)) return { bos: false, deger: 0, gecersiz: true };
  return { bos: false, deger: eksi ? -n : n, gecersiz: false };
};

// ── Kalem hesapları ───────────────────────────────────────────────────────────
export const turHaritasi = (turler = []) => new Map((turler || []).map(t => [String(t.id), t]));
export const davranisOf = (kalem, turMap) => turMap?.get(String(kalem?.turId))?.davranis || DAVRANIS.NORMAL;
// Atama kuralı (spec 0020 R1, R5): kira ortağa zorlanır; personel normal kalemle aynı atamaları alır.
// Spec 0074 R9: SGK da atanamaz (bütün çalışanların toplamı); ortak kovaya kovaKurus'un bu kapısından düşer.
export const atanabilirMi = (davranis) => davranis !== DAVRANIS.KIRA && davranis !== DAVRANIS.SGK;
// Spec 0074 R33 (S3), C1: davranış kuralları tek kapılardan geçer; ekranlar bu fonksiyonları çağırır, `dav === "sgk"` dalı yazmaz.
// KDV'si olan davranış (personel ve SGK KDV'siz) ve tedarikçi seçilen davranış (personelin alacaklısı çalışan, SGK'nınki kurum).
export const kdvliMi = (dav) => dav !== DAVRANIS.PERSONEL && dav !== DAVRANIS.SGK;

// ── Döviz kalem (spec 0153) ─────────────────────────────────────────────────────────────────────────────────────────────
// R1/2, C1: `tutar` TL kalır ve kalemin DONMUŞ lira karşılığıdır (bütün kuruş hesaplarının tek tabanı); kalemin kendi rakamı
// `dovizTutar` (KDV hariç), kuru `kur` ("1 birim = X TL"), para birimi `paraBirimi`. TL kalemde üçü hiç yazılmaz.
export const DOVIZ_KALEM_ALANLARI = ["dovizTutar", "kur", "paraBirimi"];
export const KALEM_PARA_BIRIMLERI = ["TRY", "USD", "EUR"];
// R1, R10, R11, X4: para birimi yalnız normal davranışlı kalemde seçilir.
export const dovizSecilebilirMi = (dav) => dav === DAVRANIS.NORMAL;
// C9/3 (Karar 26): kalemin para birimini okuyan TEK yardımcı. C6/2 (Karar 24, P4): tanınmayan değer, kuru ya da döviz tutarı
// olmayan kayıt lira sayılır, neden yazılmaz. Ekranlar `k.paraBirimi`'ni doğrudan okumaz (tarama).
export const kalemParaBirimi = (k) => ((k?.paraBirimi === "USD" || k?.paraBirimi === "EUR") && Number(k.kur) > 0 && k.dovizTutar != null ? k.paraBirimi : "TRY");
export const dovizKalemMi = (k) => kalemParaBirimi(k) !== "TRY";
// R4/2, C4/2 (Karar 8): lira karşılığının TEK çarpımı; döviz kuruşu × kur, bir kez kuruşa yuvarlanır.
export const dovizdenLiraK = (dovizTutar, kur) => karsiKurusu(kurus(dovizTutar), Number(kur));
// Okuma anında lira kuruşundan kalemin para birimine (kalan, taksit, ödenecek): donmuş kurla bölüm (C2). TL kalemde aynen.
export const kalemDovizKurusu = (k, liraK) => (dovizKalemMi(k) ? dovizKurusu(liraK, Number(k.kur)) : liraK);
// Kalemin para birimindeki metin (R8). TL kalemde boş döner: TL kalemin bugünkü metinleri değişmez (C7).
export const kalemDovizMetni = (k, liraK) => (dovizKalemMi(k) ? paraMetni(tl(kalemDovizKurusu(k, liraK)), kalemParaBirimi(k)) : "");
export const kalemKurMetni = (k) => (dovizKalemMi(k) ? kurSatiriMetni(kalemParaBirimi(k), k.kur) : "");
// Kalemin kendi döviz tutarı (KDV hariç, R1/2) metni; TL kalemde boş.
export const kalemDovizTutarMetni = (k) => (dovizKalemMi(k) ? paraMetni(k.dovizTutar, kalemParaBirimi(k)) : "");
// R7/2 (Karar 15): "ödeme almış kalem" ölçütü tektir: zenginleştirilmiş kalemde kapanan tutar sıfırdan büyükse (kaleme bağlı
// canlı ödeme ya da mahsup). Çöpteki hareket odemeleriUygula'ya hiç girmediği için saymaz.
export const kalemOdemeAlmisMi = (k) => {
  if (!k) return false;
  if (Array.isArray(k.taksitler) && k.taksitler.length) return k.taksitler.some(r => (r._odenenK || 0) > 0);
  return Object.values(k._odenen || {}).some(v => (Number(v) || 0) > 0);
};
// R13/2, R14/4 (plan P1): döviz kipi yalnız ANA hedefe uygulanır. Satırlı kalemde hedef taksidin satırından okunur (tevkifat
// hedefi vergi dairesine lira ödenir); satırsız normal kalemin tek hedefi ANA'dır. Dönüş { paraBirimi, kur } ya da null.
export const hedefDovizKipi = (k, taksitId = null) => {
  if (!dovizKalemMi(k)) return null;
  if (Array.isArray(k.taksitler) && k.taksitler.length) {
    const r = k.taksitler.find(x => String(x.id) === String(taksitId));
    if (r && (r.hedef || HEDEF.ANA) !== HEDEF.ANA) return null;
  }
  return { paraBirimi: kalemParaBirimi(k), kur: Number(k.kur) };
};
export const DOVIZ_KILIT_NEDENI = "Bu kalem ödeme almış; para birimi ve kur değiştirilemez. Değiştirmek için önce ödemelerini silin.";
export const DOVIZ_TUTAR_SIFIR_HATASI = "Döviz tutar sıfırdan büyük olmalı.";
export const DOVIZ_LIRA_SIFIR_HATASI = "Lira karşılığı kuruşta sıfıra iniyor; tutarı ya da kuru düzeltin.";
// İz ayrıntısı (R24/2, AC-58): yalnız döviz kalemde; TL kalemde boş nesne (iz gövdesi değişmez).
export const dovizKalemIzAyrintisi = (k) => (dovizKalemMi(k) ? { paraBirimi: k.paraBirimi, dovizTutar: k.dovizTutar, kur: k.kur } : {});
export const tedarikciSecilirMi = (dav) => dav !== DAVRANIS.PERSONEL && dav !== DAVRANIS.SGK;
export const sgkDavranisiMi = (dav) => dav === DAVRANIS.SGK;
// Spec 0075 R9, C1 (Ö-8): KDV tevkifatı yalnız normal davranışta olur (personel ve SGK KDV'siz, kiralama tevkifata tabi
// değil). Davranış kapısıdır; tutar kapısı tevkifatKurus'tur (sıfırsa hedef doğmaz). İkisi tek ada yüklenmez.
export const tevkifatliMi = (dav) => dav === DAVRANIS.NORMAL;
// Spec 0075 R3, R44 (K-23): oran faturadaki kesirdir; liste tek sabit, etiket yalnız kesir (işlem cinsi yazılmaz).
// Spec 0079 R4: sabit constants.js'te (satış tarafı da aynı listeyi kullanır, gelir motorları gider.js'i içe almaz).
export { TEVKIFAT_ORANLARI } from "./constants";
export const tevkifatOranEtiketi = (o) => (o && o.pay && o.payda ? `${o.pay}/${o.payda}` : "");
// Makina bazlı çıktılarda kalemin görünen adı (spec 0020 R8): personel kaleminin açıklaması çoğunlukla çalışanın
// adıdır (tekrarlayan üretim `t.ad || c.ad`), bu yüzden her zaman sabit etiket basılır.
export const PERSONEL_ETIKETI = "Personel gideri";
export const kalemGorunenAd = (k, davranis) => (davranis === DAVRANIS.PERSONEL ? PERSONEL_ETIKETI : (k?.aciklama || ""));

// Kira (R6): stopaj ve KDV her zaman KDV hariç BRÜT üzerinden; nakit = brüt − stopaj + KDV.
export const kiraHesapla = ({ girisYonu = "brut", tutar, netTutar, stopajOrani = 0, kdvOrani = 0 }) => {
  const s = Number(stopajOrani) || 0;
  let brut, net;
  if (girisYonu === "net") {
    net = kurus(netTutar);
    brut = s >= 100 ? net : Math.round(net / (1 - s / 100));
  } else {
    brut = kurus(tutar);
    net = brut - Math.round(brut * s / 100);
  }
  const stopaj = brut - net;
  const kdv = Math.round(brut * (Number(kdvOrani) || 0) / 100);
  return { brut: tl(brut), stopaj: tl(stopaj), net: tl(net), kdv: tl(kdv), nakit: tl(net + kdv) };
};

// Personel ek ödemeleri (spec 0023): fazla mesai, prim, ikramiye; her satır resmi + elden. Kimliksiz alt satır (C7).
// Adlandırma bilinçli: "mesai" sözcüğü kodda servis işçilik süresi içindir (utils.mesaiDk, calismaSaatleri); bordro
// fazla mesaisi `fazlaCalisma` koduyla tutulur, iki kavram hiçbir alanı paylaşmaz (R10).
export const EK_ODEME_TURLERI = [
  { value: "fazlaCalisma", label: "Fazla mesai" }, { value: "prim", label: "Prim" }, { value: "ikramiye", label: "İkramiye" },
];
export const EK_ODEME_TUR_AD = Object.fromEntries(EK_ODEME_TURLERI.map(t => [t.value, t.label]));
const ekSatirKurus = (e) => kurus(e?.resmiTutar) + kurus(e?.eldenTutar);
export const maasKurus = (k) => kurus(k?.resmiTutar) + kurus(k?.eldenTutar);
export const ekOdemeKurus = (k) => (Array.isArray(k?.ekOdemeler) ? k.ekOdemeler : []).reduce((a, e) => a + ekSatirKurus(e), 0);
// Tek toplam (C5): personel kalemi = maaş + ek ödemeler. Ödenecek tutar, borç, hatırlatıcı, ödeme hedefleri ve makina
// maliyeti bu fonksiyondan okur; ikinci bir toplama yazılmaz.
// Spec 0070 R6: yol parası çalışana ödenir (elden tarafı, R8); alanı olmayan eski kalemde sıfırdır (R7, göç yok).
// Spec 0074 R16, C2: SGK personel kaleminin bileşeni değildir (kendi SGK davranışlı kalemi vardır); kalemdeki eski
// `sgkTutar` hiçbir hesapta okunmaz (R26).
const yolKurus = (k) => kurus(k?.yolParasi);
const kalemKurus = (k, dav) => {
  if (dav === DAVRANIS.PERSONEL) return maasKurus(k) + ekOdemeKurus(k) + yolKurus(k);
  return kurus(k.tutar);
};
// Spec 0042 R2: personel kaleminin iki ödeme hedefi. resmi = resmiTutar + ek ödemelerin resmi kısmı, elden = eldenTutar
// + ek ödemelerin elden kısmı; toplamları kalemKurus'un personel dalına tam eşittir (C1, AC-6). İkisi de sıfırdan büyükse
// kalem iki hedeflidir (R4); biri sıfırsa tek hedef, kalem bugünkü gibi satırsız kalır (R3).
export const personelHedefKurus = (k) => {
  const ek = Array.isArray(k?.ekOdemeler) ? k.ekOdemeler : [];
  return {
    resmiK: kurus(k?.resmiTutar) + ek.reduce((a, e) => a + kurus(e?.resmiTutar), 0),
    eldenK: kurus(k?.eldenTutar) + yolKurus(k) + ek.reduce((a, e) => a + kurus(e?.eldenTutar), 0), // 0070 R8: yol parası elden tarafında
  };
};
// Spec 0054 R1, R18 (0048 R13'ü genişletir): personelin dört ödeme hedefi (maaş resmi = ANA, maaş elden = ELDEN, ek ödeme
// resmi = EK_RESMI, ek ödeme elden = EK_ELDEN) ve her hedefin maaş/ek ödeme kırılımı. TEK kaynak: hedef tutarı bu
// fonksiyondan okunur (C2). ayrim: hangi bileşenin kendi hedefi olduğu ({ elden, ekResmi, ekElden }; true = ayrı hedef).
// Ayrılmayan bileşen kendi tarafının maaş hedefine katılır (R21, Q2): ek resmi → ANA, ek elden → ELDEN (elden ayrı değilse
// ANA), maaş elden → ANA. ayrim true = hepsi ayrı (TAM), false = hepsi ANA'da (tek hedef; 0048'in eski boolean çağrısı).
// Spec 0167 R36, C5: dönemin personel kırılımının TEK okuyucusu. Kalemleri gezer, her kalemi personelHedefKurus ile okur; çalışan
// bazlı hiçbir şey döndürmez (gizlilik sınırı veride). Personel davranışı çağıranın süzmesidir. Dönüş { resmiK, eldenK }.
export const personelDonemKirilimi = (kalemler = []) => {
  let resmiK = 0, eldenK = 0;
  for (const k of kalemler || []) { const h = personelHedefKurus(k); resmiK += h.resmiK; eldenK += h.eldenK; }
  return { resmiK, eldenK };
};
export const PERSONEL_TAM_AYRIM = { elden: true, ekResmi: true, ekElden: true };
const PERSONEL_TEK = { elden: false, ekResmi: false, ekElden: false };
const ayrimOf = (a) => (a === true || a == null ? PERSONEL_TAM_AYRIM : a === false ? PERSONEL_TEK : a);
export const personelHedefKirilimi = (k, hedef, ayrim = true) => {
  const a = ayrimOf(ayrim);
  const ek = Array.isArray(k?.ekOdemeler) ? k.ekOdemeler : [];
  const maasR = kurus(k?.resmiTutar), maasE = kurus(k?.eldenTutar) + yolKurus(k); // 0070 R8: yol parası elden maaşıyla aynı hedefte
  const ekR = ek.reduce((t, e) => t + kurus(e?.resmiTutar), 0), ekE = ek.reduce((t, e) => t + kurus(e?.eldenTutar), 0);
  const eldenTarafi = a.elden ? HEDEF.ELDEN : HEDEF.ANA;
  const r = { [HEDEF.ANA]: { maasK: maasR, ekOdemeK: 0 }, [HEDEF.ELDEN]: { maasK: 0, ekOdemeK: 0 }, [HEDEF.EK_RESMI]: { maasK: 0, ekOdemeK: 0 }, [HEDEF.EK_ELDEN]: { maasK: 0, ekOdemeK: 0 } };
  r[eldenTarafi].maasK += maasE;
  r[a.ekResmi ? HEDEF.EK_RESMI : HEDEF.ANA].ekOdemeK += ekR;
  r[a.ekElden ? HEDEF.EK_ELDEN : eldenTarafi].ekOdemeK += ekE;
  return r[hedef] || { maasK: 0, ekOdemeK: 0 };
};
// Hedef tutarları (kuruş), PERSONEL_HEDEFLERI sırasıyla; personelHedefKirilimi'nden (R18).
export const personelHedefTutarlari = (k, ayrim = true) => Object.fromEntries(PERSONEL_HEDEFLERI.map(h => {
  const x = personelHedefKirilimi(k, h, ayrim);
  return [h, x.maasK + x.ekOdemeK];
}));
// Spec 0054 R15: satırlı doğmanın kapısı sıfırdan büyük hedef sayısıdır (yalnız resmi maaş + resmi prim de iki hedeftir).
// personelIkiHedef anlamı değişmeden kalır (resmi ve elden toplamları ikisi de > 0).
export const personelCokHedef = (k, dav) => dav === DAVRANIS.PERSONEL && Object.values(personelHedefTutarlari(k)).filter(t => t > 0).length >= 2;
export const personelIkiHedef = (k, dav) => {
  if (dav !== DAVRANIS.PERSONEL) return false;
  const p = personelHedefKurus(k);
  return p.resmiK > 0 && p.eldenK > 0;
};
// Spec 0182 R4: faturasız kalemde KDV sıfırdır; tek hesap yeri olduğu için ödenecek, kısıt, kırılım, indirilecek KDV, borç ve
// ekstre tek noktadan düzelir (ikinci emniyet: oranı kalmış bayraklı kayıt da sıfır okunur, AC-9).
const kdvKurus = (k, dav) => (!kdvliMi(dav) || faturasizMi(k, dav) ? 0 : Math.round(kurus(k.tutar) * (Number(k.kdvOrani) || 0) / 100)); // spec 0074 R6
// Spec 0071 R3, C1: kdvKurus'un TERSİ (KDV dâhil tutardan hariç tutar ve KDV). Tek ayırma yeri; utils.extractKDV
// gider yolunda kullanılmaz (oranı satış tablosundan okur, float döner). KDV ileri formülle hesaplanır, yani ekranda
// gösterilen KDV motorun kaydedeceğinin aynısıdır; yuvarlama sapması farkK'dır (R2: gizlenmez, yazılır).
export const kdvAyir = (dahilTutar, kdvOrani) => {
  const dahilK = kurus(dahilTutar);
  const oran = Number(kdvOrani) || 0;
  const tutarK = Math.round(dahilK * 100 / (100 + oran));
  const kdvK = kdvKurus({ tutar: tl(tutarK), kdvOrani: oran }, DAVRANIS.NORMAL);
  return { tutarK, kdvK, farkK: dahilK - tutarK - kdvK };
};
// Spec 0075 R5, R6, R7, C5: TEK tevkifat hesabı. Tevkifat = toplam KDV × pay / payda, yuvarlanır; artık kuruş kalan KDV'de
// (tedarikçi tarafında) kalır, yani tedarikçiye + vergi dairesine = tutar + tam KDV kuruşu kuruşuna. Tevkifatsız,
// davranışı uymayan ya da oranı bozuk kalemde 0 (hedef doğmaz, R17).
export const tevkifatKurus = (k, dav) => {
  if (!tevkifatliMi(dav) || !k?.tevkifatli) return 0;
  const pay = Number(k.tevkifatPay), payda = Number(k.tevkifatPayda);
  if (!(pay > 0) || !(payda > 0) || pay > payda) return 0;
  return Math.round(kdvKurus(k, dav) * pay / payda);
};
export const kalemTevkifat = (k, dav = DAVRANIS.NORMAL) => tl(tevkifatKurus(k, dav));
// Spec 0075 R10, R39 (S5, S6): kalem ve tanım formunun ortak doğrulaması. Dönen: { hatalar, alanlar } ; alanlar null ise
// kutu kapalıdır (ya da davranış tevkifatsızdır) ve çağıran üç alanı kayıttan SİLER. kdvBosSerbest: tanımda boş KDV oranı
// "tarihe göre"dir, reddedilmez; yalnız açıkça sıfır yazılmış oran reddedilir.
export const TEVKIFAT_ALANLARI = ["tevkifatli", "tevkifatPay", "tevkifatPayda"];
export const TEVKIFAT_KDV_SIFIR_HATASI = "KDV'si olmayan faturada tevkifat olmaz; KDV oranını girin ya da tevkifat kutusunu kapatın.";
export const tevkifatDogrula = (form, dav, { kdvBosSerbest = false, faturasiz = false } = {}) => {
  if (!tevkifatliMi(dav) || !form?.tevkifatli) return { hatalar: [], alanlar: null };
  // Spec 0182 R5/2, R13/2: faturasız artı tevkifatlı kayıt sessizce temizlenmez, reddedilir; hata görünen alana (tevkifatli)
  // yazılır, KDV oranı alanı faturasız kipte çizilmediği için TEVKIFAT_KDV_SIFIR_HATASI üretilmez.
  if (faturasiz) return { hatalar: [{ alan: "tevkifatli", mesaj: FATURASIZ_TEVKIFAT_HATASI }], alanlar: null };
  const hatalar = [];
  const pay = Number(form.tevkifatPay), payda = Number(form.tevkifatPayda);
  const sayi = (v) => v !== "" && v != null && Number.isInteger(Number(v));
  if (!sayi(form.tevkifatPay) || !sayi(form.tevkifatPayda) || !(payda > 0)) hatalar.push({ alan: "tevkifatPay", mesaj: "Tevkifat oranı seçilmedi." });
  else if (!(pay > 0) || pay > payda) hatalar.push({ alan: "tevkifatPay", mesaj: "Tevkifat oranı geçersiz: pay sıfırdan büyük, paydadan büyük olmamalı." });
  const k = tutarCoz(form.kdvOrani);
  if (!k.gecersiz && k.deger === 0 && !(k.bos && kdvBosSerbest)) hatalar.push({ alan: "kdvOrani", mesaj: TEVKIFAT_KDV_SIFIR_HATASI });
  return { hatalar, alanlar: { tevkifatli: true, tevkifatPay: pay, tevkifatPayda: payda } };
};
// ── Kısmen indirilebilen gider (spec 0076, binek araç) ──────────────────────────
// R4, R5: kalemin bayrağıdır, tür davranışı değil; yalnız normal davranışta açılır (tek kapı). R8, C1: oran kalemde saklanır
// ve okuma anında kalemden çözülür; motor ayar okumaz. Bayrak kapalı, davranış uymuyor ya da oran boş/bozuksa %100 sayılır
// (kısıtlama yok, bütün türev rakamlar bugünkü değerini verir).
export const KISIT_ORAN_VARSAYILAN = 70;
export const KISIT_ALANLARI = ["kisitliGider", "indirilebilirOran"];
export const KISIT_KUTU_ETIKETI = "Gider kısıtlaması uygulanıyor (binek araç)";
export const KISIT_ORAN_HATASI = "İndirilebilir oran 0 ile 100 arasında tam sayı olmalı.";
export const KISIT_ORAN_BOS_HATASI = "İndirilebilir oran girilmedi.";
// R28, C6: kısaltma ilk geçtiği yerde açık adıyla; bütün etiketler bu iki sabitten okur.
export const KKEG_KISA = "KKEG";
export const KKEG_ETIKETI = "Kanunen kabul edilmeyen gider (KKEG)";
// R22/4, R26: Giderler başlığının cümlesi ve tek vergi matrahı notu (ekran ve 0047 aynı sabit).
export const GIDER_TOPLAMI_CUMLESI = "Gider toplamlarına KDV hariç tutar girer; kısıtlı kalemlerde indirilemeyen KDV de eklenir.";
export const VERGI_MATRAHI_NOTU = "Uygulamanın gider toplamı vergi matrahı değildir: uygulama harcanan parayı ölçer; kanunen kabul edilmeyen gider (KKEG), amortisman ve benzeri vergi kavramları matrahı ayrıca belirler.";
// R30: formdaki kalıcı bilgi notu (R26'nın kalem düzeyindeki yüzü).
export const KISIT_FORM_NOTU = "İndirilemeyen KDV giderin tutarına ve makina maliyetine katılır; vergi açısından ise kanunen kabul edilmeyen giderdir (KKEG). Bu yüzden uygulamanın gider toplamı muhasebenin matrahından farklıdır.";
export const kisitliGiderMi = (dav) => dav === DAVRANIS.NORMAL;
const kisitOranGecerli = (v) => v !== "" && v != null && !Number.isNaN(Number(v)) && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100;
// R9: varsayılan oranın TEK okuma yolu; ayar yok, boş ya da bozuksa 70 (boşaltmak 70'e dönmektir, kısıtlamayı kapatmaz).
export const varsayilanIndirilebilirOran = (giderAyarlari) => {
  const v = giderAyarlari?.indirilebilirOran;
  return kisitOranGecerli(v) ? Number(v) : KISIT_ORAN_VARSAYILAN;
};
export const kisitOranOf = (k, dav) => (kisitliGiderMi(dav) && k?.kisitliGider && kisitOranGecerli(k.indirilebilirOran) ? Number(k.indirilebilirOran) : 100);
// R6, AC-39: oran 100 bayraksıza birebir eşittir; rozet ve özet satırları yalnız etkili kısıtlamada çizilir.
export const kisitEtkiliMi = (k, dav) => kisitOranOf(k, dav) < 100;
// R10, R11, R12, C4: TEK hesap (kuruş). İndirilebilir KDV ve indirilebilir gider kısmı yuvarlanır (beyan edilen tutar),
// artık kuruş indirilemeyen ve KKEG tarafında kalır; parçaların toplamı bütüne kuruşu kuruşuna eşittir.
export const kisitHesabi = (k, dav = DAVRANIS.NORMAL) => {
  const matrahK = kalemKurus(k, dav), kdvK = kdvKurus(k, dav), oran = kisitOranOf(k, dav);
  const indirilebilirK = Math.round(kdvK * oran / 100);
  const indirilemeyenK = kdvK - indirilebilirK;
  const kkegMatrahK = matrahK - Math.round(matrahK * oran / 100);
  return { oran, etkili: oran < 100, matrahK, kdvK, indirilebilirK, indirilemeyenK, kkegMatrahK, kkegKdvK: indirilemeyenK, kkegToplamK: kkegMatrahK + indirilemeyenK, giderK: matrahK + indirilemeyenK };
};
// R14: kalemin maliyet tarafı (gider tutarı). Bayraksız kalemde kalemKurus'a birebir eşittir (C3).
const giderKurus = (k, dav) => kisitHesabi(k, dav).giderK;
const tr2 = (k) => (k / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// R19: kalem listesinin rozeti (0072 dagitimRozetMetni emsali); etkisiz kısıtlamada boş.
export const kisitliRozetMetni = (k, dav = DAVRANIS.NORMAL) => {
  const h = kisitHesabi(k, dav);
  if (!h.etkili) return "";
  // Spec 0182 R16/2: faturasız kalemde sıfır tutarlı "indirilemeyen KDV" eki yazılmaz, yalnız oran.
  return faturasizMi(k, dav) ? `%${h.oran} indirilebilir` : `%${h.oran} indirilebilir · indirilemeyen KDV ${tr2(h.indirilemeyenK)}`;
};
// R6, R35: kalem ve tanım formunun ortak doğrulaması (0075 tevkifatDogrula şekli). alanlar null ise kutu kapalıdır (ya da
// davranış uymaz) ve çağıran iki alanı kayıttan SİLER. oranBosSerbest: tanımda boş oran "ayardaki oran"dır (R8/3).
// Oran alanının tek çözümü (kalem, tanım ve Ayarlar): { bos } | { deger } | { hata }.
export const kisitOranCoz = (v) => {
  const o = tutarCoz(v);
  if (o.bos) return { bos: true, deger: null };
  if (o.gecersiz || !kisitOranGecerli(o.deger)) return { hata: KISIT_ORAN_HATASI };
  return { deger: o.deger };
};
export const kisitDogrula = (form, dav, { oranBosSerbest = false } = {}) => {
  if (!kisitliGiderMi(dav) || !form?.kisitliGider) return { hatalar: [], alanlar: null };
  const o = kisitOranCoz(form.indirilebilirOran);
  if (o.bos) return oranBosSerbest ? { hatalar: [], alanlar: { kisitliGider: true } } : { hatalar: [{ alan: "indirilebilirOran", mesaj: KISIT_ORAN_BOS_HATASI }], alanlar: { kisitliGider: true } };
  if (o.hata) return { hatalar: [{ alan: "indirilebilirOran", mesaj: o.hata }], alanlar: { kisitliGider: true } };
  return { hatalar: [], alanlar: { kisitliGider: true, indirilebilirOran: o.deger } };
};
// ── Faturasız gider kalemi (spec 0182) ──────────────────────────────────────
// R1–R3: kalemin bayrağıdır, tür davranışı değil (0076 kısıt bayrağının ikizi); tek kapı yalnız normal davranış, tek okuma
// yolu faturasizMi. C1: faturasız olmak KKEG üretmez; Kâr ve Vergi bu alanı okumaz. C2: satış tarafının "Faturasız Yurtiçi"
// satış tipiyle (FATURASIZ_TIPLER) ilgisi yoktur.
export const FATURASIZ_KUTU_ETIKETI = "Faturasız alım (KDV yok)";
export const FATURASIZ_OZET_IBARESI = "Faturasız alım, KDV hesaplanmaz";
export const FATURASIZ_LISTE_IBARESI = "faturasız";
export const FATURASIZ_TANIM_IBARESI = "Faturasız";
export const FATURASIZ_TEVKIFAT_NEDENI = "Faturasız alımda KDV olmadığı için tevkifat da olmaz.";
export const FATURASIZ_TEVKIFAT_HATASI = "Faturasız alımda tevkifat olmaz; faturasız kutusunu ya da tevkifat kutusunu kapatın.";
export const faturasizSecilebilirMi = (dav) => dav === DAVRANIS.NORMAL;
export const faturasizMi = (k, dav) => faturasizSecilebilirMi(dav) && k?.faturasiz === true;
// R5, R18/3 (plan Karar 22): kalem ve tanım kaydının ortak çözümü (kisitDogrula şekli). alanlar null ise kutu kapalıdır ya da
// davranış uymaz ve çağıran `faturasiz` anahtarını hiç yazmaz; açıkken oran sıfır, yön null aynı çağrıda yazılır.
export const faturasizDogrula = (form, dav) => (faturasizMi(form, dav) ? { hatalar: [], alanlar: { faturasiz: true, kdvOrani: 0, kdvYonu: null } } : { hatalar: [], alanlar: null });
// R17, R27: giriş yönü; alanı olmayan eski kayıt hariç sayılır.
export const KDV_YONU = { HARIC: "haric", DAHIL: "dahil" };
export const kdvYonuOf = (k) => (k?.kdvYonu === KDV_YONU.DAHIL ? KDV_YONU.DAHIL : KDV_YONU.HARIC);
// R6 (plan Q1): kirada KDV dâhil seçimi yalnız brüt girişte vardır; net girişte yön her zaman hariç.
export const kdvYonuSecilebilirMi = (dav, girisYonu) => dav === DAVRANIS.NORMAL || (dav === DAVRANIS.KIRA && girisYonu !== "net");
// Formun ve tanımın ortak çözümü: girilen tutar (yön "dahil" ise KDV dâhil) → KDV hariç tutar (TL).
// R9, R14 (B-6): sıfır tutarın serbest olduğu TEK davranış (tanım ve tanımdan üretilmiş kalem); kira ve personel
// "sıfırdan büyük" kuralını korur.
// Spec 0074 R10: SGK tanımı da ayın kalemini sıfırla üretir (bildirge gelince tutar girilir); kapı tanimKalemi'dir.
export const sifirTutarSerbestMi = (dav) => dav === DAVRANIS.NORMAL || dav === DAVRANIS.SGK;
export const girilenHaric = (deger, kdvYonu, kdvOrani) => (kdvYonu === KDV_YONU.DAHIL ? tl(kdvAyir(deger, kdvOrani).tutarK) : deger);
const stopajKurus = (k, dav) => (dav === DAVRANIS.KIRA ? Math.round(kurus(k.tutar) * (Number(k.stopajOrani) || 0) / 100) : 0);

// Matrah / fatura tutarı (KDV hariç; kira brüt; personel resmi + elden) — K19. Spec 0076 R14, R21: fatura tarafı ve genel
// arama bunu okur; maliyet tarafının tüketicileri kalemGiderTutari'nı okur.
export const kalemTutari = (k, dav = DAVRANIS.NORMAL) => tl(kalemKurus(k, dav));
// Spec 0076 R14, R15: gider tutarı = matrah + indirilemeyen KDV (toplam, tür, tedarikçi, kova ve makina maliyeti tabanı).
export const kalemGiderTutari = (k, dav = DAVRANIS.NORMAL) => tl(giderKurus(k, dav));
export const kalemIndirilebilirKdv = (k, dav = DAVRANIS.NORMAL) => tl(kisitHesabi(k, dav).indirilebilirK);
export const kalemKdv = (k, dav = DAVRANIS.NORMAL) => tl(kdvKurus(k, dav));
export const kalemStopaj = (k, dav = DAVRANIS.NORMAL) => tl(stopajKurus(k, dav));
// "Ödenecek tutar" (R14, K18): normal tutar + KDV; kira brüt − stopaj + KDV; personel resmi + elden.
// Stopaj vergi dairesine gider, tedarikçiye ödenecek tutara hiç girmez. Spec 0075 R8: KDV tevkifatı da öyle (vergi
// dairesi hedefi); ikisi bağımsız hesaplanır, ANA hedef ve bütün tüketiciler bu satırdan beslenir.
const odenecekKurus = (k, dav) => kalemKurus(k, dav) - stopajKurus(k, dav) - tevkifatKurus(k, dav) + kdvKurus(k, dav);
export const odenecekTutar = (k, dav = DAVRANIS.NORMAL) => tl(odenecekKurus(k, dav));
// Spec 0156 C1/2, R2: ekstre ayrıntısının TEK vergi okuyucusu. Kuruş alanları ve oranlar birlikte; içi bu modülün bugünkü
// fonksiyonlarını çağırır, kendi çarpımını yazmaz (modül içi kuruş fonksiyonları dışa verilmez, TL sarmalayıcıları kuruş
// yürüyen ekstreye çevrim gerektirirdi). Oran yalnız tutarı sıfırdan büyükse anlamlıdır; satır çizme ölçütü tutardır (R3/2).
export const kalemVergiKirilimi = (k, dav = DAVRANIS.NORMAL) => {
  const tevkifatK = tevkifatKurus(k, dav), stopajK = stopajKurus(k, dav);
  return {
    kira: dav === DAVRANIS.KIRA,
    matrahK: kalemKurus(k, dav), kdvK: kdvKurus(k, dav), kdvOrani: kdvliMi(dav) && !faturasizMi(k, dav) ? Number(k?.kdvOrani) || 0 : 0, // spec 0182 R4/4
    tevkifatK, tevkifatPay: tevkifatK > 0 ? Number(k.tevkifatPay) : null, tevkifatPayda: tevkifatK > 0 ? Number(k.tevkifatPayda) : null,
    stopajK, stopajOrani: stopajK > 0 ? Number(k.stopajOrani) || 0 : null, netK: kalemKurus(k, dav) - stopajK, // kira köprüsünün "Net" ara satırı
    indirilemeyenK: kisitHesabi(k, dav).indirilemeyenK, odenecekK: odenecekKurus(k, dav),
  };
};

export const vadesiGectiMi = (k, bugun) => !k?.odendi && !!k?.sonOdemeTarihi && k.sonOdemeTarihi < bugun;
// ── Taksit ve ödeme hedefleri (spec 0021, plan T1–T12) ────────────────────────
// Taksit bir ÖDEME kavramıdır (R5): gider tarihi, dönem raporu, KDV, kova ve makina maliyeti taksitten etkilenmez.
// Ödeme satırları `taksitler` dizisinde durur: {id, hedef, sira, vade, tutar, odendi, odemeTarihi}. Satır yalnız
// taksitli kalemde (ana hedefte ≥ 2) ve stopajı olan kira kaleminde (iki hedef, taksitsiz hedef tek satır) vardır.
// Satırı olan kalemde `odendi`, `odemeTarihi`, `sonOdemeTarihi` satırlardan türetilip yazılır (R3): vadesiGectiMi,
// sunucunun `odendi` alan denetimi ve dönem raporu süzgeci değişmeden çalışır.
// Spec 0042 C9: personelin elden kısmı ayrı hedef (ELDEN); resmi kısım ANA olarak kalır (kimlik değişmez, ad görünümde).
// Spec 0054 R14: ek ödeme maaştan ayrı iki hedef (resmi, elden). Sıra R9'un doğruluk kaynağıdır: satırsız kalemde ödeme bu
// sırayla dolar, maaş önce kapanır, sonradan çıkan ek ödeme en sona düşer.
// Spec 0074 R16, R27: 0070'in SGK hedefi kalktı; hedefi "sgk" olan eski taksit satırı bu listede olmadığı için okuma anında
// dışarıda kalır ve kalemin ilk kaydında (odemeSatirlariKur) temizlenir.
// Spec 0075 R15 (Ö-18): KDV tevkifatı ayrı hedeftir (stopaj gelir vergisidir, aynı hedefe konsa "stopaj" iki anlama gelirdi);
// sıra stopajın hemen önü.
export const HEDEF = { ANA: "ana", ELDEN: "elden", EK_RESMI: "ekResmi", EK_ELDEN: "ekElden", TEVKIFAT: "tevkifat", STOPAJ: "stopaj" };
export const HEDEF_SIRASI = [HEDEF.ANA, HEDEF.ELDEN, HEDEF.EK_RESMI, HEDEF.EK_ELDEN, HEDEF.TEVKIFAT, HEDEF.STOPAJ];
export const PERSONEL_HEDEFLERI = [HEDEF.ANA, HEDEF.ELDEN, HEDEF.EK_RESMI, HEDEF.EK_ELDEN];
export const VERGI_DAIRESI = "Vergi dairesi";
// Spec 0070 R13, 0074 R19: borç özetindeki SGK TARAF adı (hedef adı odemeYontemi.HEDEF_ADLARI'ndadır; 0060 R24 ayrımı).
export const SGK = "SGK";
// Spec 0074 R19 (S4): kalemin kurum tarafı (tedarikçi hücresinde "Tedarikçi seçilmemiş" yerine). SGK davranışında SGK, değilse null.
// Spec 0075 triyaj (2026-10-07): borç özetinin vergi dairesi satırının rozeti satırın içeriğinden; eskiden sabit "Kira stopajı"
// yazıyordu ve yalnız KDV tevkifatı taşıyan satırda yanıltıyordu. İkisi birlikteyse satır tek kalır (R21), rozetler ayrı ayrı
// yazılır (TY kararı). Alanı olmayan eski satır stopajdır.
export const vergiRozetleri = (satir) => {
  const k = satir?.kaynaklar || [HEDEF.STOPAJ];
  return [k.includes(HEDEF.STOPAJ) && "Kira stopajı", k.includes(HEDEF.TEVKIFAT) && "KDV tevkifatı"].filter(Boolean);
};
export const kurumTarafAdi = (dav) => (sgkDavranisiMi(dav) ? SGK : null);
export const satirliMi = (k) => Array.isArray(k?.taksitler) && k.taksitler.length > 0;
const gunSayisi = (y, m) => new Date(y, m, 0).getDate();
// R12 (T4): ilk vadenin gününden n ay sonrası; ay o güne yetmiyorsa ay sonuna kırpılır. Zincirleme eklenmez.
export const ayEkleGun = (tarih, n) => {
  if (!tarih) return null;
  const [y, m, d] = String(tarih).split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  const yy = Math.floor(t / 12), mm = (t % 12) + 1;
  return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(d, gunSayisi(yy, mm))).padStart(2, "0")}`;
};
// Eşit bölüm, kuruş artığı SON taksite (R1, AC-2). Toplam kuruşu kuruşuna korunur (C1).
export const esitBol = (toplamKurus, adet) => {
  if (adet <= 0) return [];
  const taban = Math.floor(toplamKurus / adet);
  return Array.from({ length: adet }, (_, i) => (i === adet - 1 ? toplamKurus - taban * (adet - 1) : taban));
};
export const taksitPlaniOlustur = (toplamKurus, sayi, ilkVade, { hedef = HEDEF.ANA, uid = varsayilanUid } = {}) =>
  esitBol(toplamKurus, sayi).map((t, i) => ({ id: uid(), hedef, sira: i + 1, vade: ayEkleGun(ilkVade, i), tutar: tl(t), odendi: false, odemeTarihi: null }));

// Spec 0054: personelde çok hedefli kalem hedeflerini personelHedefKirilimi'nden (ayrim ile) okur; tek hedefte hepsi ANA.
const hedefToplamKurus = (k, dav, hedef, { ayrim = true } = {}) => {
  if (hedef === HEDEF.STOPAJ) return stopajKurus(k, dav);
  if (hedef === HEDEF.TEVKIFAT) return tevkifatKurus(k, dav); // spec 0075 R18
  if (dav === DAVRANIS.PERSONEL && personelCokHedef(k, dav)) return personelHedefTutarlari(k, ayrim)[hedef] || 0;
  return hedef === HEDEF.ANA ? odenecekKurus(k, dav) : 0;
};
// Satırsız kalemin hedefleri (okuma anı, R13 / 0042 Q1): ana (vadesi kalemin vadesi) + personelde elden (Q5: vadesi
// resmi vadesi; yoksa eski kalemin elden kısmı hatırlatıcıdan düşerdi) + kirada stopaj (vadesi bilinmez, eski).
// Spec 0054 R9 (satırsız dal): çok hedefli personel okuma anında dört hedefle (tutarı sıfır olan yok), HEDEF_SIRASI ile.
const satirsizHedefler = (k, dav) => {
  const l = [];
  if (personelCokHedef(k, dav)) {
    const t = personelHedefTutarlari(k);
    for (const h of PERSONEL_HEDEFLERI) if (t[h] > 0) l.push({ hedef: h, toplamK: t[h], vade: k.sonOdemeTarihi || null, eski: false });
  } else l.push({ hedef: HEDEF.ANA, toplamK: odenecekKurus(k, dav), vade: k.sonOdemeTarihi || null, eski: false });
  const stK = stopajKurus(k, dav);
  if (stK > 0) l.push({ hedef: HEDEF.STOPAJ, toplamK: stK, vade: null, eski: true });
  return l;
};
const siraliSatirlar = (satirlar) => [...satirlar].sort((a, b) => (Number(a.sira) || 0) - (Number(b.sira) || 0));

// R10 (T11): planı yeniden kurar. Ödenmiş satırlar olduğu gibi kalır; ödenmemişler kalan tutara yeniden bölünür.
// Dönen: { satirlar } ya da { hata }. eski: aynı hedefin mevcut satırları.
export const planYenidenBol = (eski = [], toplamKurus, sayi, ilkVade, { hedef = HEDEF.ANA, uid = varsayilanUid } = {}) => {
  const sirali = siraliSatirlar(eski);
  // Spec 0024 R18: ödeme almış taksit (kısmen de olsa) korunur; ödeme hareketten türetilmiş `_odenenK` taşır.
  const odemeAlmis = (r) => r.odendi || (r._odenenK || 0) > 0;
  const odenmis = sirali.filter(odemeAlmis);
  const odenmemisEski = sirali.filter(r => !odemeAlmis(r));
  const n = Math.max(1, Math.floor(Number(sayi) || 1));
  if (n < odenmis.length) return { hata: `Taksit sayısı ödenmiş taksit sayısının (${odenmis.length}) altına indirilemez.` };
  const odenmisK = odenmis.reduce((a, r) => a + kurus(r.tutar), 0);
  const kalanK = toplamKurus - odenmisK;
  if (kalanK < 0) return { hata: `Ödenmiş taksitlerin toplamı (${tl(odenmisK).toLocaleString("tr-TR")} ₺) yeni ödenecek tutarı aşıyor.` };
  let u = n - odenmis.length;
  if (kalanK > 0 && u === 0) u = 1; // kalan var, ödenmemiş taksit yok: bir taksit eklenir
  if (kalanK === 0) u = 0;          // kalan yok: ödenmemiş taksitler düşer
  const tutarlar = esitBol(kalanK, u);
  const yeni = tutarlar.map((t, j) => {
    const idx = odenmis.length + j;
    const vade = ilkVade ? ayEkleGun(ilkVade, idx)
      : (odenmemisEski[j]?.vade ?? (odenmis.length ? ayEkleGun(odenmis[odenmis.length - 1].vade, j + 1) : null));
    return { id: odenmemisEski[j]?.id ?? uid(), hedef, sira: idx + 1, vade, tutar: tl(t), odendi: false, odemeTarihi: null };
  });
  return { satirlar: [...odenmis.map((r, i) => ({ ...r, hedef, sira: i + 1 })), ...yeni] };
};

// Tek saf hedef hesabı (DoD): borç özeti, tedarikçi borcu, hatırlatıcı ve liste aynı fonksiyonu kullanır.
// Her hedef: { hedef, toplamK, kalanK, vade (en yakın ödenmemiş), odendi, odenenAdet, toplamAdet, taksitli, eski }.
// Satırsız eski kira kaleminde stopaj hedefi okuma anında kalemi izler (R13, T5); vadesi bilinmez.
export const odemeHedefleri = (k, dav = DAVRANIS.NORMAL) => {
  if (satirliMi(k)) {
    const hedefler = [];
    for (const h of HEDEF_SIRASI) {
      const sat = siraliSatirlar(k.taksitler.filter(r => (r.hedef || HEDEF.ANA) === h));
      if (!sat.length) continue;
      const acik = sat.filter(r => !r.odendi);
      // Spec 0024: kısmen ödenmiş taksitin kalanı (hareketlerden türetilen `_odenenK`).
      hedefler.push({
        hedef: h, toplamK: sat.reduce((a, r) => a + kurus(r.tutar), 0), kalanK: acik.reduce((a, r) => a + Math.max(0, kurus(r.tutar) - (r._odenenK || 0)), 0),
        vade: acik.map(r => r.vade).filter(Boolean).sort()[0] || null, odendi: acik.length === 0,
        odenenAdet: sat.length - acik.length, toplamAdet: sat.length, taksitli: sat.length > 1, eski: false,
      });
    }
    return hedefler;
  }
  // Spec 0024 R3, R14: satırsız kalemde kısmi ödeme; ödenen tutar hareketlerden türetilen `_odenen` (kuruş, hedef başına).
  const od = k._odenen || {};
  return satirsizHedefler(k, dav).map(h => {
    const kalanK = k.odendi ? 0 : Math.max(0, h.toplamK - (od[h.hedef] || 0));
    return { ...h, kalanK, odendi: kalanK === 0, odenenAdet: kalanK === 0 ? 1 : 0, toplamAdet: 1, taksitli: false };
  });
};
// Spec 0060 R11, R16, C2 (AC-13, AC-35): ek ödemelerin TÜR bazında toplamı (resmi + elden tek tutar; kişi, açıklama ve
// resmi/elden ayrımı yok). Kalem listesinin satırı ([k]) ve Aylık Gider ve Kasa Raporu (dönemin kalemleri) bu fonksiyonu
// çağırır; ikinci bir toplama yazılmaz. Sıra EK_ODEME_TURLERI'nin sırasıdır (deterministik), toplamı 0 olan tür dönmez.
// Triyaj (bulgu 1): `bilesen` ("resmi" | "elden") verilirse yalnız o bileşen toplanır; ek ödeme hedeflerinin rozeti (resmi /
// elden) kendi kapattığı türleri böyle gösterir. Verilmezse resmi + elden (rapor ve kalem satırı).
export const ekOdemeTurToplamlari = (kalemler, { bilesen = null } = {}) => {
  const t = new Map();
  const tutarOf = (e) => (bilesen === "resmi" ? kurus(e?.resmiTutar) : bilesen === "elden" ? kurus(e?.eldenTutar) : ekSatirKurus(e));
  for (const k of kalemler || []) for (const e of Array.isArray(k?.ekOdemeler) ? k.ekOdemeler : []) {
    if (!EK_ODEME_TUR_AD[e?.tur]) continue;
    t.set(e.tur, (t.get(e.tur) || 0) + tutarOf(e));
  }
  return EK_ODEME_TURLERI.filter(x => (t.get(x.value) || 0) > 0).map(x => ({ tur: x.value, ad: x.label, toplamK: t.get(x.value) }));
};
// Spec 0060 R12, R31, C2 (AC-14, AC-30, AC-41): kira kalemlerinin stopajı; kesilen = ödenen + açık. Kapsam verilen kalemlerdir
// (rapor ayın kalemlerini ay sonu ödeme durumuyla verir). Açık, stopaj hedefinin kalanıdır (odemeHedefleri).
// Spec 0074 R23 (Ö-13), C2: SGK davranışlı kalemlerin toplamı (toplam = ödenen + açık), stopajOzeti'nin emsali; açık,
// kalemin ödeme hedeflerinin kalanıdır (odemeDurumu ile aynı kaynak). İmza 0070'teki gibi.
// Spec 0075 R25 (B-6, Ö-16), C2: tevkifatlı kalemlerin KDV tevkifatı; stopajOzeti'nin birebir eşi (kesilen = ödenen + açık,
// açık tevkifat hedefinin kalanı). 0047 raporu ay sonu ödeme durumuyla verir; Finans ve Giderler KDV kartı kesileni okur.
export const tevkifatOzeti = (kalemler, turMap) => {
  let kesilenK = 0, acikK = 0;
  for (const k of kalemler || []) {
    const dav = davranisOf(k, turMap);
    const kes = tevkifatKurus(k, dav);
    if (!(kes > 0)) continue;
    kesilenK += kes;
    const h = odemeHedefleri(k, dav).find(x => x.hedef === HEDEF.TEVKIFAT);
    acikK += Math.min(kes, h ? h.kalanK : kes);
  }
  return { kesilenK, odenenK: kesilenK - acikK, acikK };
};
export const sgkOzeti = (kalemler, turMap) => {
  let toplamK = 0, acikK = 0;
  for (const k of kalemler || []) {
    const dav = davranisOf(k, turMap);
    if (!sgkDavranisiMi(dav)) continue;
    const t = kalemKurus(k, dav);
    if (t <= 0) continue;
    toplamK += t;
    acikK += odemeHedefleri(k, dav).reduce((a, h) => a + h.kalanK, 0);
  }
  return { toplamK, odenenK: toplamK - acikK, acikK };
};
// Spec 0074 R14 (Ö-15), C1: "Çalışanların SGK toplamını kullan" önerisi. Yalnız canlı çalışanların dolu `sgkMaliyet`
// değerleri; boş değer sayılmaz. Dönen: { toplam (TL), kisi }. Formda satır içi toplama yazılmaz.
export const calisanSgkToplami = (calisanlar = []) => {
  let toplamK = 0, kisi = 0;
  for (const c of calisanlar || []) {
    if (!c || c.deletedAt) continue;
    const t = tutarCoz(c.sgkMaliyet);
    if (t.bos || t.gecersiz || !(t.deger > 0)) continue;
    toplamK += kurus(t.deger); kisi++;
  }
  return { toplam: tl(toplamK), kisi };
};
export const SGK_TOPLAM_YOK_NEDENI = "Çalışan kartlarında SGK tutarı girilmemiş; tutarı bildirgeden girin.";
// Spec 0071 R11 (0070 R27 ile): "Tutar girilmedi" ölçütü kalem tutarının sıfır olmasıdır.
export const tutarGirilmediMi = (k, dav) => kalemKurus(k, dav) === 0;
export const stopajOzeti = (kalemler, turMap) => {
  let kesilenK = 0, acikK = 0;
  for (const k of kalemler || []) {
    const dav = davranisOf(k, turMap);
    if (dav !== DAVRANIS.KIRA) continue;
    const kes = stopajKurus(k, dav);
    if (!(kes > 0)) continue;
    kesilenK += kes;
    const h = odemeHedefleri(k, dav).find(x => x.hedef === HEDEF.STOPAJ);
    acikK += Math.min(kes, h ? h.kalanK : kes);
  }
  return { kesilenK, odenenK: kesilenK - acikK, acikK };
};
export const hedefGecti = (h, bugun) => !h.odendi && !!h.vade && !!bugun && h.vade < bugun;
// R3: "odendi" | "kismen" | "odenmedi". Satırsız kalemde ikili.
export const odemeDurumu = (k) => {
  if (!satirliMi(k)) return k?.odendi ? "odendi" : Object.values(k?._odenen || {}).reduce((a, v) => a + (v || 0), 0) > 0 ? "kismen" : "odenmedi";
  const odenen = k.taksitler.filter(r => r.odendi).length;
  return odenen === k.taksitler.length ? "odendi" : odenen > 0 || k.taksitler.some(r => (r._odenenK || 0) > 0) ? "kismen" : "odenmedi";
};
// R3, AC-25: kalem alanları satırlardan tek yönlü türetilir.
export const taksitDurumuTuret = (k) => {
  if (!satirliMi(k)) return k;
  const sat = k.taksitler;
  const odendi = sat.every(r => r.odendi);
  const acikVadeler = sat.filter(r => !r.odendi).map(r => r.vade).filter(Boolean).sort();
  const tumVadeler = sat.map(r => r.vade).filter(Boolean).sort();
  const odemeTarihleri = sat.map(r => r.odemeTarihi).filter(Boolean).sort();
  return { ...k, odendi, odemeTarihi: odendi ? (odemeTarihleri[odemeTarihleri.length - 1] || null) : null,
    sonOdemeTarihi: acikVadeler[0] || (odendi ? tumVadeler[tumVadeler.length - 1] || null : null) };
};
// Spec 0024 triyaj bulgu 3: ödeme işaretleyen eski yardımcılar (odemeDurumuDegistir, odendiIsaretle, taksitIsaretle,
// hedefIsaretle, hedefDurumuDegistir) kaldırıldı; ödeme bir hareket kaydıdır, durum odemeleriUygula ile türer.
// Kalemin ödeme satırlarını kurar (kayıt anı ve tekrarlayan üretim). plan: { taksitSayisi, ilkVade, stopajTaksitSayisi,
// stopajVade }. Satırsız eski kalemde ödenmiş durum yeni satırlara taşınır (R13). Dönen: { satirlar } | { hata, alan }.
// Taksit sayısı 1–60 arası tam sayıdır (triyaj bulgu 3): boş = 1 (taksitsiz). Formdaki üst sınır yalnız ipucudur;
// kural burada, önizleme ve kayıt aynı yerden geçer.
export const TAKSIT_SAYISI_MAX = 60;
export const taksitSayisiCoz = (v) => {
  const t = String(v ?? "").trim();
  if (t === "") return { deger: 1 };
  const n = Number(t);
  if (!Number.isInteger(n) || n < 1 || n > TAKSIT_SAYISI_MAX) return { hata: `Taksit sayısı 1 ile ${TAKSIT_SAYISI_MAX} arasında tam sayı olmalı.` };
  return { deger: n };
};
const satirOdemeAlmis = (x) => x.odendi || (x._odenenK || 0) > 0;
// Spec 0042 Q4: elden satırı olmayan eski satırlı personel kaleminin ana satırı ödeme almışsa kalem ikiye bölünmez.
// Spec 0048 R7: nedeni formda iki yerde (vade alanları, ödeme kutusu) aynı sabitten yazılır.
export const PERSONEL_BOLUNMEZ_NEDENI = "Bu kalem eski planla ödendiği için resmi ve elden olarak ayrılmaz.";
export const personelBolunmezMi = (eskiSatirlar, dav) => dav === DAVRANIS.PERSONEL && Array.isArray(eskiSatirlar) && eskiSatirlar.length > 0
  && !eskiSatirlar.some(x => x.hedef === HEDEF.ELDEN) && eskiSatirlar.some(x => (x.hedef || HEDEF.ANA) === HEDEF.ANA && satirOdemeAlmis(x));
// Spec 0054 R10, R21 (Q1): ek ödeme taraf başına ayrılır; bir tarafın (resmi = ANA, elden = ELDEN) ödeme almış satırlarının
// tutarları yeni maaş hedefini aşıyorsa o satırlar ek ödemeyi zaten içeriyordur (eski plan) ve ayrılmaz: ayırmak satırı
// ödenenin altına düşürür (planYenidenBol hatası). Ek hedef satırı zaten varsa (ayrılmış kalem) ayrım korunur.
export const PERSONEL_EK_BOLUNMEZ_NEDENI = "Bu kalemin ödenmiş maaş satırı ek ödemeyi de içeriyor; ek ödeme ayrı bir bölüm olarak ödenmez.";
export const personelAyrimi = (kayit, eskiSatirlar, dav) => {
  if (dav !== DAVRANIS.PERSONEL) return PERSONEL_TAM_AYRIM;
  const eski = Array.isArray(eskiSatirlar) ? eskiSatirlar : [];
  const elden = !personelBolunmezMi(eski, dav);
  const maasR = kurus(kayit?.resmiTutar), maasE = kurus(kayit?.eldenTutar) + yolKurus(kayit); // 0070 R8
  const odenmisK = (h) => eski.filter(x => (x.hedef || HEDEF.ANA) === h && satirOdemeAlmis(x)).reduce((t, x) => t + kurus(x.tutar), 0);
  const varMi = (h) => eski.some(x => x.hedef === h);
  const anaAsar = odenmisK(HEDEF.ANA) > maasR + (elden ? 0 : maasE);
  const ekResmi = varMi(HEDEF.EK_RESMI) || !anaAsar;
  const ekElden = varMi(HEDEF.EK_ELDEN) || (elden ? odenmisK(HEDEF.ELDEN) <= maasE : !anaAsar);
  return { elden, ekResmi, ekElden };
};
// Kayıtlı (ya da önizleme) kalemin bugünkü yapısı: satırlı kalemde hangi hedeflerin satırı varsa onlar ayrıdır; satırsız
// kalemde çok hedefliyse hepsi ayrı (okuma anı, R9), tek hedefliyse hepsi ANA'da. Kırılım (0048 R13) bununla okunur.
export const kalemPersonelAyrimi = (k, dav) => {
  if (dav !== DAVRANIS.PERSONEL) return PERSONEL_TAM_AYRIM;
  if (satirliMi(k)) { const v = (h) => k.taksitler.some(x => x.hedef === h); return { elden: v(HEDEF.ELDEN), ekResmi: v(HEDEF.EK_RESMI), ekElden: v(HEDEF.EK_ELDEN) }; }
  return personelCokHedef(k, dav) ? PERSONEL_TAM_AYRIM : PERSONEL_TEK;
};
// Formun ve ödeme kutusunun nedeni: kalemin ek ödemesi olan bir taraf R21 gereği ayrılamıyor mu.
export const personelEkBolunmezMi = (kayit, eskiSatirlar, dav) => {
  if (dav !== DAVRANIS.PERSONEL) return false;
  const a = personelAyrimi(kayit, eskiSatirlar, dav);
  const ek = Array.isArray(kayit?.ekOdemeler) ? kayit.ekOdemeler : [];
  const ekR = ek.reduce((t, e) => t + kurus(e?.resmiTutar), 0), ekE = ek.reduce((t, e) => t + kurus(e?.eldenTutar), 0);
  return (ekR > 0 && !a.ekResmi) || (ekE > 0 && !a.ekElden);
};
export const odemeSatirlariKur = (kayit, dav, plan = {}, { uid = varsayilanUid, eskiSatirlar = null, eskiOdendi = false, eskiOdemeTarihi = null } = {}) => {
  const anaCoz = taksitSayisiCoz(plan.taksitSayisi);
  if (anaCoz.hata) return { hata: anaCoz.hata, alan: "taksitSayisi" };
  const anaSayi = anaCoz.deger;
  const stK = stopajKurus(kayit, dav);
  const kiraIkiHedef = dav === DAVRANIS.KIRA && stK > 0;
  // Spec 0075 R18 (B-1): tevkifatı sıfırdan büyük kalem HER ZAMAN satırlı doğar (kira emsali); satirsizHedefler'de dal yok.
  const tvK = tevkifatKurus(kayit, dav);
  const tevkifatIkiHedef = tvK > 0;
  const eski = Array.isArray(eskiSatirlar) ? eskiSatirlar : [];
  // Spec 0042 R4, Q4 + 0054 R15, R21: çok hedefli personel kalemi maaş resmi (ANA, taksitlenebilir), maaş elden ve iki ek
  // ödeme hedefiyle (üçü tek satır) doğar; taraf başına ayrılamayan bileşen maaş hedefinin içinde kalır (personelAyrimi).
  const odemeAlmis = satirOdemeAlmis;
  const personelCok = personelCokHedef(kayit, dav);
  const ayrim = personelCok ? personelAyrimi(kayit, eski, dav) : PERSONEL_TEK;
  const hedefTop = (h) => hedefToplamKurus(kayit, dav, h, { ayrim });
  // R17: ek ödeme hedeflerinin vadesi kalemin ilk vadesidir (ayrı vade alanı yok, X2).
  // Spec 0075 R18 (S3): tevkifat vadesi boşsa ana vadeyi alır; ikisi de boşsa null (ana hedef de null, tutarlı).
  const vadeOf = (h) => (h === HEDEF.STOPAJ ? plan.stopajVade : h === HEDEF.TEVKIFAT ? (plan.tevkifatVade || plan.ilkVade) : h === HEDEF.ELDEN ? (plan.eldenVade || plan.ilkVade)
    : h === HEDEF.EK_RESMI || h === HEDEF.EK_ELDEN ? plan.ilkVade : plan.ilkVade) || null;
  const eskiHedef = (h) => {
    // Satırsız eski kalem ödenmişse (R13) yeni hedef satırları ödenmiş doğar; vade kalemin eski vadesidir
    // (triyaj bulgu 1: silinmesin).
    if (!eski.length && eskiOdendi) return [{ id: uid(), hedef: h, sira: 1, vade: vadeOf(h), tutar: tl(hedefTop(h)), odendi: true, odemeTarihi: eskiOdemeTarihi }];
    return eski.filter(x => (x.hedef || HEDEF.ANA) === h);
  };
  // Ana hedefte satır gerekir: kira iki hedefliyse, taksit istenmişse ya da daha önce ödenmiş bir ana satırı varsa
  // (triyaj bulgu 2: stopaj sıfıra çekilince kiraya verene yapılmış ödeme kaybolmasın).
  const anaOdenmisVar = eski.some(x => (x.hedef || HEDEF.ANA) === HEDEF.ANA && x.odendi);
  const anaGerekli = kiraIkiHedef || tevkifatIkiHedef || personelCok || anaSayi >= 2 || anaOdenmisVar;
  const satirlar = [];
  if (anaGerekli) {
    const r = planYenidenBol(eskiHedef(HEDEF.ANA), hedefTop(HEDEF.ANA), anaSayi, vadeOf(HEDEF.ANA), { hedef: HEDEF.ANA, uid });
    if (r.hata) return { hata: r.hata, alan: "taksitSayisi" };
    satirlar.push(...r.satirlar);
  }
  // X7 + 0054 R6: elden ve ek ödeme hedefleri taksitlendirilmez, tek satırdır; ödeme almış eski satır korunur (tutar sıfıra
  // çekilse de). planYenidenBol her hedefi kendi satırlarıyla böler, yani resmi maaşın taksitleri ek ödemeyi etkilemez.
  for (const h of [HEDEF.ELDEN, HEDEF.EK_RESMI, HEDEF.EK_ELDEN]) {
    if (!((personelCok && hedefTop(h) > 0) || eski.some(x => x.hedef === h && odemeAlmis(x)))) continue;
    const r = planYenidenBol(eskiHedef(h), hedefTop(h), 1, vadeOf(h), { hedef: h, uid });
    if (r.hata) return { hata: r.hata, alan: h === HEDEF.ELDEN ? "eldenTutar" : "ekOdemeler" };
    satirlar.push(...r.satirlar);
  }
  // Spec 0075 R18, R40 (S7): tevkifat hedefi taksitlenebilir; ödeme almış satır elden deseniyle korunur. Kutu kapatılır ya
  // da oran düşürülür ve tutar ödenenin altına inerse planYenidenBol hatası `tevkifatli` alanında görünür.
  if (tevkifatIkiHedef || eski.some(x => x.hedef === HEDEF.TEVKIFAT && odemeAlmis(x))) {
    const tvCoz = taksitSayisiCoz(plan.tevkifatTaksitSayisi);
    if (tvCoz.hata) return { hata: tvCoz.hata, alan: "tevkifatTaksitSayisi" };
    const r = planYenidenBol(eskiHedef(HEDEF.TEVKIFAT), tvK, tevkifatIkiHedef ? tvCoz.deger : 1, vadeOf(HEDEF.TEVKIFAT), { hedef: HEDEF.TEVKIFAT, uid });
    if (r.hata) return { hata: r.hata, alan: tevkifatIkiHedef && /Taksit sayısı/.test(r.hata) ? "tevkifatTaksitSayisi" : "tevkifatli" };
    satirlar.push(...r.satirlar);
  }
  if (kiraIkiHedef) {
    const stCoz = taksitSayisiCoz(plan.stopajTaksitSayisi);
    if (stCoz.hata) return { hata: stCoz.hata, alan: "stopajTaksitSayisi" };
    const r = planYenidenBol(eskiHedef(HEDEF.STOPAJ), stK, stCoz.deger, vadeOf(HEDEF.STOPAJ), { hedef: HEDEF.STOPAJ, uid });
    if (r.hata) return { hata: r.hata, alan: "stopajTaksitSayisi" };
    satirlar.push(...r.satirlar);
  }
  return { satirlar };
};

// ── Model satırları (R21) ── spec 0090 triyajı (bulgu 4): formdaki satırları doğrulayan `modelSatirlariDogrula` alanla birlikte silindi.
export const modelSatirTutari = (s) => tl(kurus(tutarCoz(s?.birimMaliyet).deger) * (Number(s?.adet) || 0));

// ── Kalem doğrulama ve normalleştirme ─────────────────────────────────────────
// form: formdaki ham değerler (tutarlar metin olabilir). Dönen `kayit` saklanacak biçimdir; hata varsa null.
// Spec 0090 R4, R5/2, R5/3 (TEK kural; kalem doğrulayıcısı ve tanım formunun kayıt kurucusu çağırır): atama verisi yalnız kayıt
// onu TAŞIYORSA (atama türü boş değil) birebir geri yazılır; sayı biçimi çözülür (formdaki metin → sayı), hata ve uyarı
// üretilmez. Atanamayan davranışta atama düşer. Taşımıyorsa dönen nesne boştur: anahtarlar boş değerle de yazılmaz.
// Spec 0092 R8/2: kapsam anahtarı bu listeden çıktı, kendi koruyucusu var (kapsamVerisiKoru; iki bağımsız kapı).
export const ATAMA_ANAHTARLARI = ["atamaTur", "makinaTur", "makinaId", "modelSatirlari"];
export const atamaVerisiKoru = (form, atamaAcik) => {
  const r = {};
  const at = atamaAcik ? (form?.atamaTur || "") : "";
  if (at) {
    r.atamaTur = at;
    if (at === ATAMA.MAKINA) { r.makinaTur = form.makinaTur ?? null; r.makinaId = form.makinaId ?? null; }
    if (at === ATAMA.MODEL) {
      r.modelSatirlari = (form.modelSatirlari || []).map(s => ({ modelAd: String(s.modelAd || "").trim(), birimMaliyet: tutarCoz(s.birimMaliyet).deger, adet: Number(s.adet) }));
    }
  }
  return r;
};

// ── Kapsadığı ay sayısı (spec 0092) ──────────────────────────────────────────
// Kalemin kaç aylık hizmeti karşıladığı (yıllık peşin internet, sigorta, aidat). Ödemeyi bölmez (R38); yalnız Makina Maliyeti'nin
// genel gider havuzunda kalemin gider tutarı kapsadığı aylara eşit yayılır ve kapsam bitişi Anasayfa'da hatırlatılır.
// Kalıcı alanın ve form durumunun anahtarı 0072'den kalma `dagitimAy`'dır (göç yok, X10). Değer 1–60 tam sayı; boş ya da 1
// tek ay demektir ve gövdeye yazılmaz (C9). Yalnız normal ve kira davranışında etkilidir (R2, R5/2); kalemin atamasına bakmaz (R7).
export const KAPSAM_ANAHTARI = "dagitimAy";
export const KAPSAM_AY_MAX = 60;
export const KAPSAM_AY_HATASI = `Kapsadığı ay sayısı 1 ile ${KAPSAM_AY_MAX} arasında tam sayı olmalı.`;
export const KAPSAM_ETIKETI = "Kapsadığı ay sayısı";
export const KAPSAM_IPUCU = "Yılda bir peşin ödenen giderde 12 yazın; boş ya da 1 tek ayı kapsar.";
export const kapsamAySayisiCoz = (v) => {
  const t = String(v ?? "").trim();
  if (t === "") return { deger: 1 };
  const n = Number(t);
  if (!Number.isInteger(n) || n < 1 || n > KAPSAM_AY_MAX) return { hata: KAPSAM_AY_HATASI };
  return { deger: n };
};
export const kapsamSecilebilirMi = (dav) => dav === DAVRANIS.NORMAL || dav === DAVRANIS.KIRA;
// Saklı değerin geçerli ay sayısı (bozuk değer ya da başka davranış 1 sayılır, R4/2, R5/2).
export const kapsamAyOf = (k, dav = DAVRANIS.NORMAL) => {
  if (!kapsamSecilebilirMi(dav)) return 1;
  const n = Number(k?.[KAPSAM_ANAHTARI]);
  return Number.isInteger(n) && n > 1 && n <= KAPSAM_AY_MAX ? n : 1;
};
export const kapsamliMi = (k, dav = DAVRANIS.NORMAL) => kapsamAyOf(k, dav) > 1;
// R6: kapsam gider tarihinin ayından başlar; "kaçıncı ay" tutulmaz. Kapsamsız ya da tarihsiz kalemde null.
export const kapsamAraligi = (k, dav = DAVRANIS.NORMAL) => {
  const n = kapsamAyOf(k, dav);
  if (n <= 1 || !k?.tarih) return null;
  const ilkAy = ayOf(k.tarih);
  return { aySayisi: n, ilkAy, sonAy: ayEkle(ilkAy, n - 1) };
};
const ayMetni = (ay) => `${ay.slice(5, 7)}.${ay.slice(0, 4)}`;
// R19/2: "12 ayı kapsıyor · 01.2026 – 12.2026"; kapsamsız kalemde boş.
export const kapsamRozetMetni = (k, dav = DAVRANIS.NORMAL) => {
  const a = kapsamAraligi(k, dav);
  return a ? `${a.aySayisi} ayı kapsıyor · ${ayMetni(a.ilkAy)} – ${ayMetni(a.sonAy)}` : "";
};
// R8, R8/2: kayıt koruyucusu. Kapı kapalıysa (personel, SGK) anahtar yazılmaz; açıkken geçerli ve 1'den büyük değer birebir.
export const kapsamVerisiKoru = (form, kapsamAcik) => {
  if (!kapsamAcik) return {};
  const c = kapsamAySayisiCoz(form?.[KAPSAM_ANAHTARI]);
  return !c.hata && c.deger > 1 ? { [KAPSAM_ANAHTARI]: c.deger } : {};
};

export const giderKalemDogrula = (form, { turMap, tedarikciler = [], uid = varsayilanUid, kilit = null } = {}) => {
  const hatalar = [];
  const uyarilar = [];
  const hata = (alan, mesaj) => hatalar.push({ alan, mesaj });
  const tur = form?.turId != null && form.turId !== "" ? turMap?.get(String(form.turId)) : null;
  if (!tur) hata("turId", "Gider türü seçilmedi.");
  if (!form?.tarih) hata("tarih", "Tarih girilmedi.");
  const dav = tur?.davranis || DAVRANIS.NORMAL;
  const kayit = { ...form };
  delete kayit._manual;
  // Spec 0182 R5: bayrak her çağrıda silinir, yalnız kapı açık ve kutu işaretliyken yazılır (kapalıda anahtar hiç yok).
  delete kayit.faturasiz;
  const fz = faturasizDogrula(form, dav);
  // Spec 0153 R1/3 (Karar 14): döviz alanlarının TEK yazıcısı; üç alan her çağrıda silinir, yalnız döviz kipinde geçerli değerle
  // yazılır (form yayılımı `{ ...form }` eski değeri taşımasın). Formun geçici alanları kayda girmez.
  for (const a of DOVIZ_KALEM_ALANLARI) delete kayit[a];
  delete kayit.kurKaynak; delete kayit._kurDokunuldu;
  const dovizKipi = dovizSecilebilirMi(dav) && (form?.paraBirimi === "USD" || form?.paraBirimi === "EUR");
  // R7 (Karar 15): ödeme almış kalemde para birimi ve kur kilitlidir; çağıran kayıtlı değerleri `kilit` ile verir.
  if (kilit) {
    const yeniPb = dovizKipi ? form.paraBirimi : "TRY", eskiPb = kilit.paraBirimi || "TRY";
    if (yeniPb !== eskiPb) hata("paraBirimi", DOVIZ_KILIT_NEDENI);
    else if (yeniPb !== "TRY" && kurCoz(form.kur, { kaynak: KUR_KAYNAK.TURETILEN }).deger !== Number(kilit.kur)) hata("kur", DOVIZ_KILIT_NEDENI);
  }
  // Spec 0071 R1, R17, R18: giriş yönü. Personelde null; kirada net girişte hariç (R6 Q1). Dâhil tutar ayrılır (R3, R4);
  // oran geçersizse ayırma yapılmaz (hata zaten kdvOrani alanında).
  // Spec 0182 R6: faturasız kipte yön kavramı yok; yön null, girilen tutar doğrudan matrah (ayırma yapılmaz).
  const kdvYonu = !kdvliMi(dav) || fz.alanlar ? null : (kdvYonuSecilebilirMi(dav, form.girisYonu) ? kdvYonuOf(form) : KDV_YONU.HARIC); // spec 0074 R6
  kayit.kdvYonu = kdvYonu;
  const oranCoz = tutarCoz(form.kdvOrani);
  const haricOf = (deger) => (kdvYonu === KDV_YONU.DAHIL && !oranCoz.gecersiz ? girilenHaric(deger, kdvYonu, oranCoz.deger) : deger);
  // R14, R24: sıfır (ve boş) tutar yalnız tekrarlayan tanımdan üretilmiş NORMAL kalemde serbest; giriş kolaylığıdır, sınır değil (C6).
  const tanimKalemi = form?.tanimId != null && form.tanimId !== "";

  if (dav === DAVRANIS.PERSONEL) {
    if (!form.calisanId) hata("calisanId", "Çalışan seçilmedi.");
    const r = tutarCoz(form.resmiTutar), e = tutarCoz(form.eldenTutar);
    // Spec 0070 R5, R6: yol parası; boş alan sıfırdır, negatif ya da sayıya çevrilemeyen değer reddedilir. Spec 0074 R16, R34:
    // SGK personel bileşeni değildir; kalemdeki eski `sgkTutar` ne okunur ne yazılır (R26, temizlenmez).
    const yp = tutarCoz(form.yolParasi);
    for (const [alan, v] of [["yolParasi", yp]]) {
      if (v.gecersiz) hata(alan, "Tutar sayıya çevrilemedi. Örnek: 9.000,00");
      else if (v.deger < 0) hata(alan, "Tutar negatif olamaz.");
    }
    if (r.gecersiz) hata("resmiTutar", "Tutar sayıya çevrilemedi. Örnek: 39.223,13");
    if (e.gecersiz) hata("eldenTutar", "Tutar sayıya çevrilemedi. Örnek: 15.000,00");
    if (!r.gecersiz && r.deger < 0) hata("resmiTutar", "Tutar negatif olamaz.");
    if (!e.gecersiz && e.deger < 0) hata("eldenTutar", "Tutar negatif olamaz.");
    // Ek ödeme satırları (spec 0023 R9, P3): tamamen boş satır (iki tutar ve açıklama boş) atılır; negatif, sayıya
    // çevrilemeyen ya da toplamı sıfır olan satır hata verir. Hata satır numarasını taşır.
    const ekler = [];
    let ekHata = false;
    (Array.isArray(form.ekOdemeler) ? form.ekOdemeler : []).forEach((x, i) => {
      const er = tutarCoz(x?.resmiTutar), ee = tutarCoz(x?.eldenTutar);
      const aciklama = String(x?.aciklama || "").trim();
      if (er.bos && ee.bos && !aciklama) return;
      const sat = (mesaj) => { hatalar.push({ alan: "ekOdemeler", satir: i, mesaj }); ekHata = true; };
      if (er.gecersiz || ee.gecersiz) return sat(`Ek ödeme satırında tutar sayıya çevrilemedi (${i + 1}. satır).`);
      if (er.deger < 0 || ee.deger < 0) return sat(`Ek ödeme satırında tutar negatif olamaz (${i + 1}. satır).`);
      if (kurus(er.deger) + kurus(ee.deger) <= 0) return sat(`Ek ödeme satırında tutar sıfırdan büyük olmalı (${i + 1}. satır).`);
      const tur = EK_ODEME_TUR_AD[x?.tur] ? x.tur : "prim";
      ekler.push({ tur, aciklama, resmiTutar: er.bos ? null : er.deger, eldenTutar: ee.bos ? null : ee.deger });
    });
    // R11: "sıfırdan büyük" şartı kalemin genel toplamına (maaş + ek ödemeler) uygulanır; hata maaş alanında (P4).
    // Spec 0070 R16: bileşenlerin (ve ek ödemelerin) toplamı sıfırsa kalem yazılamaz.
    const bilesenK = kurus(r.deger) + kurus(e.deger) + (yp.gecersiz ? 0 : kurus(yp.deger));
    if (!r.gecersiz && !e.gecersiz && r.deger >= 0 && e.deger >= 0 && !ekHata && bilesenK + ekler.reduce((a, x) => a + ekSatirKurus(x), 0) <= 0) hata("resmiTutar", "Tutar sıfırdan büyük olmalı.");
    kayit.resmiTutar = r.bos ? null : r.deger;
    kayit.eldenTutar = e.bos ? null : e.deger;
    kayit.yolParasi = yp.bos || yp.gecersiz ? null : yp.deger;
    kayit.ekOdemeler = ekler;
    kayit.tutar = null;
    kayit.kdvOrani = 0;
    kayit.tedarikciId = null;
    kayit.stopajOrani = null; kayit.girisYonu = null; kayit.netTutar = null;
  } else if (dav === DAVRANIS.KIRA) {
    const yon = form.girisYonu === "net" ? "net" : "brut";
    const raw = tutarCoz(yon === "net" ? form.netTutar : form.tutar);
    const alan = yon === "net" ? "netTutar" : "tutar";
    if (raw.gecersiz) hata(alan, "Tutar sayıya çevrilemedi. Örnek: 20.000,00");
    else if (raw.bos || raw.deger <= 0) hata(alan, "Tutar sıfırdan büyük olmalı.");
    const s = tutarCoz(form.stopajOrani);
    if (s.gecersiz || s.deger < 0 || s.deger >= 100) hata("stopajOrani", "Stopaj oranı 0 ile 100 arasında olmalı.");
    if (!raw.gecersiz && raw.deger > 0 && !s.gecersiz && s.deger >= 0 && s.deger < 100) {
      // R6: önce KDV ayrılır (yalnız brüt girişte), sonra bugünkü kiraHesapla hariç tutarla brüt/net dönüşümünü yapar.
      const girdi = yon === "net" ? raw.deger : haricOf(raw.deger);
      const h = kiraHesapla({ girisYonu: yon, tutar: girdi, netTutar: girdi, stopajOrani: s.deger });
      kayit.tutar = h.brut; kayit.netTutar = h.net;
    }
    kayit.girisYonu = yon;
    kayit.stopajOrani = s.gecersiz ? form.stopajOrani : s.deger;
    kayit.resmiTutar = null; kayit.eldenTutar = null; kayit.sgkTutar = null; kayit.yolParasi = null; kayit.calisanId = null; kayit.calisanAd = null; kayit.ekOdemeler = [];
  } else {
    const t = tutarCoz(form.tutar);
    if (dovizKipi) {
      // Spec 0153 R2, R2/3, R4, R6/2: döviz kipinde sıfır ve boş reddedilir (tanım kapısı açılmaz); KDV döviz tutarın üzerinde
      // ayrılır, KDV hariç döviz tek çarpımla liraya çevrilir; KDV motorun bugünkü yolundan lira tabandan hesaplanır.
      const kc = kurCoz(form.kur, { kaynak: form.kurKaynak || KUR_KAYNAK.ELLE });
      if (t.gecersiz) hata("tutar", "Tutar sayıya çevrilemedi. Örnek: 1.200,00");
      else if (t.bos || t.deger <= 0) hata("tutar", DOVIZ_TUTAR_SIFIR_HATASI);
      if (kc.hata) hata("kur", kc.hata);
      if (!t.gecersiz && t.deger > 0 && !kc.hata) {
        const dovizHaricK = kurus(haricOf(t.deger));
        const liraK = dovizdenLiraK(tl(dovizHaricK), kc.deger);
        if (dovizHaricK <= 0) hata("tutar", DOVIZ_TUTAR_SIFIR_HATASI);
        else if (liraK <= 0) hata("tutar", DOVIZ_LIRA_SIFIR_HATASI);
        else { kayit.tutar = tl(liraK); kayit.dovizTutar = tl(dovizHaricK); kayit.kur = kc.deger; kayit.paraBirimi = form.paraBirimi; }
      }
    } else if (t.gecersiz) hata("tutar", "Tutar sayıya çevrilemedi. Örnek: 14.800,00");
    else if (tanimKalemi && sifirTutarSerbestMi(dav) && (t.bos || t.deger === 0)) kayit.tutar = 0; // R10: 0 saklanır, null değil
    else if (t.bos || t.deger <= 0) hata("tutar", "Tutar sıfırdan büyük olmalı.");
    else kayit.tutar = haricOf(t.deger);
    kayit.stopajOrani = null; kayit.girisYonu = null; kayit.netTutar = null;
    kayit.resmiTutar = null; kayit.eldenTutar = null; kayit.sgkTutar = null; kayit.yolParasi = null; kayit.calisanId = null; kayit.calisanAd = null; kayit.ekOdemeler = [];
  }

  // Spec 0074 R6, R8, R33: KDV ve tedarikçi kendi kapılarından; SGK'da KDV oranı sıfır, tedarikçi yok (formda tarih bazlı ön
  // doldurulan oran kalemde kalmasın).
  // Spec 0182 R5/3: faturasız kipte oran doğrulaması çalışmaz (alan çizilmez), oran sıfır yazılır.
  if (fz.alanlar) Object.assign(kayit, fz.alanlar);
  else if (kdvliMi(dav)) {
    const k = tutarCoz(form.kdvOrani);
    if (k.gecersiz || k.deger < 0 || k.deger > 100) hata("kdvOrani", "KDV oranı 0 ile 100 arasında olmalı.");
    else kayit.kdvOrani = k.deger;
  } else kayit.kdvOrani = 0;
  if (tedarikciSecilirMi(dav)) {
    if (form.tedarikciId && !tedarikciler.some(t => String(t.id) === String(form.tedarikciId))) hata("tedarikciId", "Seçilen tedarikçi bulunamadı.");
  } else kayit.tedarikciId = null;
  // Spec 0075 R10, R39 (S5, S6): tevkifat alanları tek doğrulayıcıdan; kutu kapalıyken (ya da davranış tevkifatsızken) silinir.
  const tv = tevkifatDogrula(form, dav, { faturasiz: !!fz.alanlar }); // spec 0182 R5/2
  hatalar.push(...tv.hatalar);
  if (tv.alanlar) Object.assign(kayit, tv.alanlar);
  else for (const a of TEVKIFAT_ALANLARI) delete kayit[a];
  // Spec 0076 R6: kısıtlama alanları tek doğrulayıcıdan; kutu kapalıyken (ya da davranış normal değilken) silinir.
  const ks = kisitDogrula(form, dav);
  hatalar.push(...ks.hatalar);
  for (const a of KISIT_ALANLARI) delete kayit[a];
  if (ks.alanlar && !ks.hatalar.length) Object.assign(kayit, ks.alanlar);

  // Vade (R18, AC-71): tek alan; Çek'te etiket değişir.
  if (form.sonOdemeTarihi && form.tarih && form.sonOdemeTarihi < form.tarih) {
    hata("sonOdemeTarihi", "Son ödeme tarihi gider tarihinden önce olamaz."); // spec 0053 R31: vade kalemin borç vadesidir, yöntemden türemez
  }
  // Spec 0024 R3 (Q2): kalemin ödeme durumu saklanmaz, hareketten okunur (odemeleriUygula). Formdaki türetilmiş
  // durum yalnız satırsız eski kalemin tek satırını tohumlar (aşağıda eskiOdendi), kayda yazılmaz.
  delete kayit._odenen;
  kayit.odendi = false;
  kayit.odemeTarihi = null;

  // Ödeme planı (spec 0021 R1, R6, R10): form alanları kayda yazılmaz, satırlara çevrilir. Satırı olan kalemde
  // ödeme durumu satırlardan türetilir (R3); formdaki durum yalnız satırsız eski kalemin satırlarını tohumlar (R13).
  const plan = { taksitSayisi: form.taksitSayisi, ilkVade: form.sonOdemeTarihi || null, stopajTaksitSayisi: form.stopajTaksitSayisi, stopajVade: form.stopajVade || null, eldenVade: form.eldenVade || null,
    tevkifatTaksitSayisi: form.tevkifatTaksitSayisi, tevkifatVade: form.tevkifatVade || null }; // spec 0075 R18 (S7)
  delete kayit.taksitSayisi; delete kayit.stopajTaksitSayisi; delete kayit.stopajVade; delete kayit.eldenVade; // spec 0074 R17: SGK vadesi form alanı kalktı
  delete kayit.tevkifatTaksitSayisi; delete kayit.tevkifatVade; // spec 0075 R18: vade satırın vadesidir, sütun yok
  // Spec 0042 R14: elden vadesi yeni sütun değil, elden satırının vadesidir.
  if (dav === DAVRANIS.PERSONEL && form.eldenVade && form.tarih && form.eldenVade < form.tarih) hata("eldenVade", "Elden vadesi gider tarihinden önce olamaz.");
  if (Number(form.taksitSayisi) >= 2 && !form.sonOdemeTarihi) hata("sonOdemeTarihi", "İlk taksitin vadesi girilmedi.");
  if (dav === DAVRANIS.KIRA && Number(form.stopajTaksitSayisi) >= 2 && !form.stopajVade) hata("stopajVade", "İlk stopaj taksitinin vadesi girilmedi.");
  if (dav === DAVRANIS.KIRA && form.stopajVade && form.tarih && form.stopajVade < form.tarih) hata("stopajVade", "Stopaj vadesi gider tarihinden önce olamaz.");
  // Spec 0075 R18: tevkifat vadesinin iki doğrulaması (stopaj emsali); boş vade ana vadeye düşer (S3), bu yüzden taksitli
  // tevkifatta yalnız ikisi de boşsa ilk taksit vadesi sorulur.
  if (tv.alanlar && Number(form.tevkifatTaksitSayisi) >= 2 && !form.tevkifatVade && !form.sonOdemeTarihi) hata("tevkifatVade", "İlk tevkifat taksitinin vadesi girilmedi.");
  if (tv.alanlar && form.tevkifatVade && form.tarih && form.tevkifatVade < form.tarih) hata("tevkifatVade", "Tevkifat vadesi gider tarihinden önce olamaz.");
  if (!hatalar.length) {
    const eskiSatirlar = Array.isArray(form.taksitler) ? form.taksitler : [];
    const r = odemeSatirlariKur(kayit, dav, plan, { uid, eskiSatirlar, eskiOdendi: !eskiSatirlar.length && !!form.odendi, eskiOdemeTarihi: form.odemeTarihi || null });
    if (r.hata) hata(r.alan, r.hata);
    else {
      // Spec 0024 R3 (Q2): ödeme durumu satıra yazılmaz, hareketten okunur; saklanan satır yalnız planı taşır.
      kayit.taksitler = r.satirlar.map(({ _odenenK, ...x }) => ({ ...x, odendi: false, odemeTarihi: null }));
      if (kayit.taksitler.length) Object.assign(kayit, taksitDurumuTuret(kayit));
    }
  }

  // Spec 0090 R4, R5, R5/2, R5/3: atama ve aylara dağıtım formda çizilmez (tek maliyet modeli, tür rolü). Kalem bunları
  // TAŞIYORSA (atama türü boş değil ya da dağıtım ayı birden büyük) değer birebir geri yazılır: yalnız sayı biçimi çözülür
  // (formdaki metin → sayı), hata ve uyarı ÜRETİLMEZ (kullanıcının düzeltecek alanı yok) ve bugünkü iki tutarlılık kuralı kalır:
  // atanamayan davranışta (kira, SGK) atama düşer; makina ya da "dağıtılmasın" atamasında dağıtım düşer. Taşımıyorsa anahtarlar
  // hiç yazılmaz (boş değerle de). Kova motoru (kalemKovalariKurus) değişmedi ve kayıtlı alanları okumaya devam eder (C9).
  for (const a of ATAMA_ANAHTARLARI) delete kayit[a];
  Object.assign(kayit, atamaVerisiKoru(form, atanabilirMi(dav)));
  // Spec 0092 R4, R8/2: kapsam yalnız normal ve kirada; kullanıcının yazdığı geçersiz değer kaydı engeller (saklı geçersiz
  // değeri form açılışta boşaltır, R4/2). Kapı kapalıyken anahtar yazılmaz.
  delete kayit[KAPSAM_ANAHTARI];
  if (kapsamSecilebilirMi(dav)) {
    const c = kapsamAySayisiCoz(form?.[KAPSAM_ANAHTARI]);
    if (c.hata) hata(KAPSAM_ANAHTARI, c.hata);
    else Object.assign(kayit, kapsamVerisiKoru(form, true));
  }
  // Spec 0183 R1, R2: kaydetme yolunun arındıracağı anahtarlar. Ölçüt kaydın KENDİSİDİR: bu çağrıda silinmiş
  // ve geri yazılmamış (kayıt nesnesinde olmayan) anahtar listeye girer, yani "sil, sonra geri yaz" yolları
  // ikinci bir muhasebe gerektirmez. Kutu kümeleri kapıya BAĞLANMAZ (R2, R11/2): kapalı kapıda kalan bayrak tür
  // değişiminde sessizce canlanır (R2/2) ve döviz alanları 0153 R1/3'ün koşulsuz silmesini kaybederdi. İki
  // istisna: atama yalnız kapı KAPALIYKEN girer (R3, R12/2; 0090 R5/3 "kira ve SGK'da atama düşer", açık kapıda
  // formdan geri yazılır), kapsam yalnız kapı AÇIKKEN girer (R13; 0092 R8/2 saklı değeri korur). Liste hatalı
  // çağrıda da döner, çağıran yalnız başarılı kayıtta kullanır (R1/4). Ad tuzağı (C6): `silinenler` bu kod
  // tabanında silinen ÖDEME hareketlerinin kimlikleridir, bu liste değil.
  const silinenAlanlar = ["faturasiz", ...DOVIZ_KALEM_ALANLARI, ...TEVKIFAT_ALANLARI, ...KISIT_ALANLARI,
    ...(atanabilirMi(dav) ? [] : ATAMA_ANAHTARLARI), ...(kapsamSecilebilirMi(dav) ? [KAPSAM_ANAHTARI] : [])]
    .filter(a => !(a in kayit));
  return { hatalar, uyarilar, kayit: hatalar.length ? null : kayit, silinenAlanlar };
};

// Spec 0183 R4, R4/2: eski kaydı doğrulayıcının silinen alanlarından arındıran TEK yardımcı; kopya döner, yani
// durumdaki nesne değişmez. Düzenlemede gövde `{ ...eskiKaydiArindir(eski, silinenAlanlar), ...kayit }` olur:
// doğrulayıcının sildiği anahtar eski kayıttan geri gelmez (C2: ikinci bir arındırıcı bileşende yazılmaz).
export const eskiKaydiArindir = (eski, silinenAlanlar = []) => {
  const r = { ...eski };
  for (const a of silinenAlanlar) delete r[a];
  return r;
};

// ── Makina ve model çözümü (K3, K26, K35) ─────────────────────────────────────
// Makina bağı okuma anında çözülür: stok satırı satıldıysa (stoktan fiziken silinir) müşteri kaydının
// sourceStockId'si üzerinden takip edilir. Çöpteki veya bulunamayan makina → null (kalem ortak).
export const makinaGideriCoz = (k, { stock = [], customers = [] } = {}) => {
  if (!k?.makinaId) return null;
  const id = String(k.makinaId);
  if (k.makinaTur === "stok") {
    const s = stock.find(x => String(x.id) === id);
    if (s && !s.deletedAt) return { tur: "stok", id: s.id, model: s.model, seri: s.serialNo || s.seriNo || "", ad: "Makina Stoğu" };
    const c = customers.find(x => x.sourceStockId != null && String(x.sourceStockId) === id);
    if (c && !c.deletedAt) return { tur: "musteri", id: c.id, model: c.model, seri: c.serialNo || "", ad: c.name || c.firma || "", stoktanTakip: true };
    return null;
  }
  const c = customers.find(x => String(x.id) === id);
  if (c && !c.deletedAt) return { tur: "musteri", id: c.id, model: c.model, seri: c.serialNo || "", ad: c.name || c.firma || "" };
  return null;
};
// Rapor gibi çok kalemli hesaplar için: stok ve müşteriler BİR KEZ haritaya alınır, her kalem sabit
// zamanda çözülür (makinaGideriCoz her çağrıda diziyi doğrusal tarar). Sonuç makinaGideriCoz ile aynıdır.
export const makinaCozucuOlustur = ({ stock = [], customers = [] } = {}) => {
  const stokMap = new Map(stock.map(x => [String(x.id), x]));
  const musteriMap = new Map(customers.map(x => [String(x.id), x]));
  const kaynakMap = new Map();
  customers.forEach(x => { if (x.sourceStockId != null && !kaynakMap.has(String(x.sourceStockId))) kaynakMap.set(String(x.sourceStockId), x); });
  const musteriOzet = (c, ek) => ({ tur: "musteri", id: c.id, model: c.model, seri: c.serialNo || "", ad: c.name || c.firma || "", ...ek });
  return (k) => {
    if (!k?.makinaId) return null;
    const id = String(k.makinaId);
    if (k.makinaTur === "stok") {
      const st = stokMap.get(id);
      if (st && !st.deletedAt) return { tur: "stok", id: st.id, model: st.model, seri: st.serialNo || st.seriNo || "", ad: "Makina Stoğu" };
      const c = kaynakMap.get(id);
      return c && !c.deletedAt ? musteriOzet(c, { stoktanTakip: true }) : null;
    }
    const c = musteriMap.get(id);
    return c && !c.deletedAt ? musteriOzet(c) : null;
  };
};
export const canliModelSeti = (standardModels = [], customModels = []) =>
  new Set([...(standardModels || []), ...(customModels || []).filter(m => !m.deletedAt)].map(m => trLower(m.model)));

// Tutar bazlı kova bölmesi (K33, AC-82). Dönen değerler TL; toplamları kalem tutarına kuruşu kuruşuna eşittir.
// İç hesap: kuruş cinsinden kovalar. makinaCozuldu = kalemin makinası çözülebildi mi (çağıran bir kez çözer).
// Spec 0076 R15, R18: taban gider tutarıdır (toplamla aynı taban, dört kova = genel toplam); indirilemeyen KDV kalemin
// kovasını izler. Model kovasının üst sınırı MATRAHTIR (plan Q2): model satırları faturadan, fark ortak kovaya düşer.
const kovaKurus = (k, davranis, makinaCozuldu, canliModeller) => {
  const top = giderKurus(k, davranis);
  const r = { makina: 0, model: 0, dagitma: 0, ortak: 0 };
  if (!atanabilirMi(davranis)) r.ortak = top;
  else if (k.atamaTur === ATAMA.DAGITMA) r.dagitma = top;
  else if (k.atamaTur === ATAMA.MAKINA && makinaCozuldu) r.makina = top;
  else if (k.atamaTur === ATAMA.MODEL) {
    let m = 0;
    (k.modelSatirlari || []).forEach(s => {
      if (canliModeller.has(trLower(s.modelAd))) m += kurus(s.birimMaliyet) * (Number(s.adet) || 0);
    });
    r.model = Math.min(m, kalemKurus(k, davranis));
    r.ortak = top - r.model;
  } else r.ortak = top;
  return r;
};
// Makina maliyeti motoru (spec 0002 R2) için kuruş cinsinden aynı kova bölmesi: 0001'in kuralı burada tek
// kaynaktır, 0002 yeniden türetmez. makinaCoz = makinaCozucuOlustur(...) çıktısı; dönen `makina` çözülen makina.
export const kalemKovalariKurus = (k, { davranis = DAVRANIS.NORMAL, makinaCoz, canliModeller = new Set() } = {}) => {
  const makina = atanabilirMi(davranis) && k.atamaTur === ATAMA.MAKINA && makinaCoz ? makinaCoz(k) : null;
  return { ...kovaKurus(k, davranis, !!makina, canliModeller), makinaCozum: makina };
};
// ── Maliyete dağıtım (spec 0072; spec 0092 X9/2 ile yalnız eski maliyet motoru için) ─────────────────────────────
// Eski motor (makinaMaliyeti.js, bir sürüm daha yerinde) ortak kovayı bu üç yardımcıyla aylara böler; atama şartlı semantikleri
// AYNEN kalır. Yeni yol (havuz, ekranlar, hatırlatma) yalnız yukarıdaki kapsam ailesini çağırır.
// Makinaya atanmış ve "dağıtılmasın" kalem dağıtılmaz (0072 R17).
export const dagitimSecilebilirMi = (atamaTur) => atamaTur !== ATAMA.MAKINA && atamaTur !== ATAMA.DAGITMA;
export const dagitimAyOf = (k) => {
  const n = Number(k?.dagitimAy);
  return Number.isInteger(n) && n > 1 && n <= KAPSAM_AY_MAX && dagitimSecilebilirMi(k?.atamaTur) ? n : 1;
};
export const dagitimAraligi = (k) => {
  const n = dagitimAyOf(k);
  if (n <= 1 || !k?.tarih) return null;
  const ilkAy = ayOf(k.tarih);
  return { aySayisi: n, ilkAy, sonAy: ayEkle(ilkAy, n - 1) };
};
// 0072 R20 (S5), C1, C2: yalnız ortak kova bölünür; bölme esitBol ile, artık kuruş son aya. Dönen: [{ ay, payK }].
export const dagitimPaylari = (k, davranis = DAVRANIS.NORMAL, { makinaCoz, canliModeller = new Set() } = {}) => {
  if (!k?.tarih) return [];
  const { ortak } = kalemKovalariKurus(k, { davranis, makinaCoz, canliModeller });
  if (!(ortak > 0)) return [];
  const ilkAy = ayOf(k.tarih);
  return esitBol(ortak, dagitimAyOf(k)).map((payK, i) => ({ ay: ayEkle(ilkAy, i), payK }));
};

export const kovaDagilimi = (k, { davranis = DAVRANIS.NORMAL, stock = [], customers = [], canliModeller = new Set() } = {}) => {
  const cozuldu = atanabilirMi(davranis) && k.atamaTur === ATAMA.MAKINA && !!makinaGideriCoz(k, { stock, customers });
  const r = kovaKurus(k, davranis, cozuldu, canliModeller);
  return { makina: tl(r.makina), model: tl(r.model), dagitma: tl(r.dagitma), ortak: tl(r.ortak) };
};

// ── Yürürlük ayı (R10) ────────────────────────────────────────────────────────
export const yururlukKapsami = ({ baslangic, bitis }, yururlukAy) => {
  if (!yururlukAy) return { durum: "tam", etkinBaslangic: baslangic, kapsamDisi: null };
  const esik = `${yururlukAy}-01`;
  if (bitis < esik) return { durum: "oncesi", etkinBaslangic: null, kapsamDisi: { baslangic, bitis } };
  if (baslangic < esik) {
    const gun = new Date(`${esik}T00:00:00`); gun.setDate(gun.getDate() - 1);
    const onceki = `${gun.getFullYear()}-${String(gun.getMonth() + 1).padStart(2, "0")}-${String(gun.getDate()).padStart(2, "0")}`;
    return { durum: "kismi", etkinBaslangic: esik, kapsamDisi: { baslangic, bitis: onceki } };
  }
  return { durum: "tam", etkinBaslangic: baslangic, kapsamDisi: null };
};
export const esikAltiKalemSayisi = (giderler = [], yururlukAy) =>
  yururlukAy ? giderler.filter(k => !k.deletedAt && k.tarih && k.tarih < `${yururlukAy}-01`).length : 0;

// ── Tekrarlayan kalem üretimi (R3, R4, K2, K8, K9, K17, K36) ──────────────────
export const tanimAyaUyarMi = (t, ay) => !!t?.baslangicAy && t.baslangicAy <= ay && (!t.bitisAy || ay <= t.bitisAy);

// Spec 0084 R7/2, R9 (revizyon 3, P1): stopajVadeOf(tarih) verilirse üretilen kira kaleminin stopaj vadesi ondan gelir (çağıran
// stopajDonemi.js'ten verir; motor dönem kavramını bilmez, döngüsel içe aktarma olmaz). Verilmezse bugünkü davranış (vadesiz).
export const tekrarlayanUret = (tanimlar = [], giderler = [], ay, { turMap, calisanlar = [], giderAyarlari = {}, kdvRates, uid, stopajVadeOf = null } = {}) => {
  const yeniKalemler = [];
  const guncelTanimlar = [];
  let eklenen = 0, zatenVardi = 0;
  const aralikDisi = [];
  const atlanan = [];
  const tarih = `${ay}-01`;
  for (const t of tanimlar) {
    if (!tanimAyaUyarMi(t, ay)) { aralikDisi.push(t); guncelTanimlar.push(t); continue; }
    const uretilen = Array.isArray(t.uretilenAylar) ? t.uretilenAylar : [];
    const kalemVar = giderler.some(k => !k.deletedAt && String(k.tanimId) === String(t.id) && k.donem === ay);
    if (uretilen.includes(ay) || kalemVar) {
      zatenVardi++;
      guncelTanimlar.push(uretilen.includes(ay) ? t : { ...t, uretilenAylar: [...uretilen, ay].sort() });
      continue;
    }
    const dav = turMap?.get(String(t.turId))?.davranis || DAVRANIS.NORMAL;
    const kalem = {
      id: uid ? uid() : undefined, tarih, turId: t.turId, aciklama: t.ad || "", tanimId: t.id, donem: ay,
      // Spec 0053 R26: yöntem ödemenin alanıdır; tanımdaki eski değer kopyalanmaz (veride kalır, okunmaz).
      odendi: false, odemeTarihi: null, odemeYontemi: "", sonOdemeTarihi: null,
      tedarikciId: tedarikciSecilirMi(dav) ? (t.tedarikciId ?? null) : null, // spec 0074 R8
      // Spec 0090 R5, R6: atama anahtarları yalnız tanım onları taşıyorsa yazılır (aşağıda); boş değerle yazılmaz.
    };
    if (dav === DAVRANIS.PERSONEL) {
      const c = calisanlar.find(x => String(x.id) === String(t.calisanId) && !x.deletedAt);
      const r = tutarCoz(c?.resmiMaliyet), e = tutarCoz(c?.eldenMaliyet);
      // Spec 0070 R5: bileşenler çalışan kartından (tanımın kendi alanı yok, X7). Spec 0074 R34: SGK kopyalanmaz (personel
      // bileşeni değil; kartın SGK alanı yalnız SGK kaleminin önerisidir).
      const yp = tutarCoz(c?.yolParasiMaliyet);
      if (!c) { atlanan.push({ tanim: t, neden: "Çalışan bulunamadı." }); guncelTanimlar.push(t); continue; }
      if (kurus(r.deger) + kurus(e.deger) + kurus(yp.deger) <= 0) { atlanan.push({ tanim: t, neden: `${c.ad} için aylık maliyet girilmemiş.` }); guncelTanimlar.push(t); continue; }
      // Spec 0023 R4: ek ödemeler her ay elle girilir; üretim boş başlatır, önceki ayın tutarı taşınmaz.
      Object.assign(kalem, { calisanId: c.id, calisanAd: c.ad, aciklama: t.ad || c.ad, resmiTutar: r.bos ? null : r.deger, eldenTutar: e.bos ? null : e.deger,
        yolParasi: yp.bos ? null : yp.deger, tutar: null, kdvOrani: 0, kdvYonu: null, ekOdemeler: [] });
    } else if (dav === DAVRANIS.KIRA) {
      const stopaj = Number(giderAyarlari?.stopajOrani) || 0;
      const yon = t.girisYonu === "net" ? "net" : "brut";
      // Spec 0071 R6, R7: dâhil tanım (yalnız brüt) üretim ayının oranıyla önce KDV'den ayrılır, sonra brüt/net.
      const oran = t.kdvOrani ?? getKdvRateForDate(tarih, kdvRates);
      const kdvYonu = yon === "net" ? KDV_YONU.HARIC : kdvYonuOf(t);
      const girdi = yon === "net" ? t.tutar : girilenHaric(Number(t.tutar) || 0, kdvYonu, oran);
      const h = kiraHesapla({ girisYonu: yon, tutar: girdi, netTutar: girdi, stopajOrani: stopaj });
      Object.assign(kalem, { girisYonu: yon, tutar: h.brut, netTutar: h.net, stopajOrani: stopaj, kdvOrani: oran, kdvYonu });
    } else {
      // Spec 0071 R7, R10: tanım dâhil tutarı saklar, ayırma burada (oran "tarihe göre" olabilir); sıfır tanım 0 tutarla doğar.
      // Spec 0074 R6, R34: KDV'siz davranışta (SGK) oran sıfır, yön null; tarih oranı alınmaz.
      // Spec 0182 R19: faturasız tanımın kalemi bayrağı taşır; oran sıfır, yön null, tarih oranı alınmaz, tevkifat taşınmaz.
      const fatsiz = faturasizMi(t, dav);
      const kdvli = kdvliMi(dav) && !fatsiz;
      const oran = kdvli ? (t.kdvOrani ?? getKdvRateForDate(tarih, kdvRates)) : 0;
      const kdvYonu = kdvli ? kdvYonuOf(t) : null;
      Object.assign(kalem, { tutar: girilenHaric(Number(t.tutar) || 0, kdvYonu, oran), kdvOrani: oran, kdvYonu });
      if (fatsiz) kalem.faturasiz = true;
      // Spec 0075 R26 (Ö-14): tevkifat yalnız normal dalda ve kapıdan kopyalanır; başka davranışın tanımında kalmış değer taşınmaz.
      if (tevkifatliMi(dav) && t.tevkifatli && !fatsiz) Object.assign(kalem, { tevkifatli: true, tevkifatPay: Number(t.tevkifatPay), tevkifatPayda: Number(t.tevkifatPayda) });
      // Spec 0076 R8/3, R35: üretilen kalem SOMUT oran taşır (tanımın oranı, yoksa o anki ayar oranı).
      if (kisitliGiderMi(dav) && t.kisitliGider) Object.assign(kalem, { kisitliGider: true, indirilebilirOran: kisitOranGecerli(t.indirilebilirOran) ? Number(t.indirilebilirOran) : varsayilanIndirilebilirOran(giderAyarlari) });
      // Spec 0074 R8: atanamayan davranışın (SGK) tanımındaki eski atama kaleme taşınmaz.
      if (!atanabilirMi(dav)) { /* atama yok, kova ortak */ }
      else if (t.atamaTur === ATAMA.MAKINA) Object.assign(kalem, { atamaTur: t.atamaTur, makinaTur: t.makinaTur, makinaId: t.makinaId });
      else if (t.atamaTur === ATAMA.DAGITMA) kalem.atamaTur = t.atamaTur;
      else if (t.atamaTur === ATAMA.MODEL) Object.assign(kalem, { atamaTur: t.atamaTur, modelSatirlari: (t.modelSatirlari || []).map(s => ({ ...s })) });
    }
    // Spec 0092 R3, R7: tanımdaki kapsam üretilen kaleme taşınır (normal ve kirada; atamaya bakılmaz).
    if (kapsamliMi(t, dav)) kalem[KAPSAM_ANAHTARI] = kapsamAyOf(t, dav);
    // Stopajlı kira iki ödeme hedefiyle doğar (spec 0021 R6); satırlar kalemle birlikte kurulur.
    const stopajVade = dav === DAVRANIS.KIRA && typeof stopajVadeOf === "function" ? stopajVadeOf(kalem.tarih) || null : null;
    const odeme = odemeSatirlariKur(kalem, dav, stopajVade ? { stopajVade } : {}, uid ? { uid } : {});
    kalem.taksitler = odeme.satirlar || [];
    if (kalem.taksitler.length) Object.assign(kalem, taksitDurumuTuret(kalem));
    yeniKalemler.push(kalem);
    guncelTanimlar.push({ ...t, uretilenAylar: [...uretilen, ay].sort() });
    eklenen++;
  }
  return { yeniKalemler, guncelTanimlar, eklenen, zatenVardi, aralikDisi, atlanan };
};

// Çalışan silinince açık tanım kapatılır (R5, K28): bitiş = son üretilen ay; hiç üretilmemişse boş aralık.
export const tanimKapat = (t) => {
  const u = (t.uretilenAylar || []).slice().sort();
  return { ...t, bitisAy: u.length ? u[u.length - 1] : ayEkle(t.baslangicAy, -1), kapatildi: true };
};
export const acikTanimMi = (t, buAy) => !t.bitisAy || t.bitisAy >= buAy;

// ── Mükerrer ve kullanım kontrolleri ──────────────────────────────────────────
export const personelMukerrer = (giderler = [], { calisanId, tarih, id }) =>
  calisanId && tarih ? giderler.filter(k => !k.deletedAt && String(k.calisanId) === String(calisanId) && ayOf(k.tarih) === ayOf(tarih) && String(k.id) !== String(id)) : [];

export const turKullanim = (turId, giderler = [], tanimlar = []) => ({
  kalem: giderler.filter(k => String(k.turId) === String(turId)).length,
  cop: giderler.filter(k => String(k.turId) === String(turId) && k.deletedAt).length,
  tanim: tanimlar.filter(t => String(t.turId) === String(turId)).length,
});
// Spec 0096 R13/2: parçada geçen tedarikçiler, tedarikçi kimliği (metin) → { parca, cop }. Tedarikçiyi kalıcı silen dört kapının
// (silme düğmesi, Kalıcı Sil, çöpü boşalt, otuz günlük temizlik) TEK yardımcısı. R13/5: canlı ve çöpteki parçalar sayılır (çöpten
// geri alınan parçanın bağı kopmasın); "çöpü boşalt" kalacak parçaları verir.
// Spec 0135 R32, R32/2, C5, C5/2: türetilmiş kalem listesinin işlem kalemleri okunur (eski kırılım dahil, tek türetme yolundan);
// aynı tedarikçi bir parçanın birden çok işlem kaleminde geçebildiği için (R15/2) parça bir kez sayılır.
// Spec 0140 A-R5, A-R5/2 (AC-7–AC-9, AC-57–AC-59): ikinci parametre malzemeler. Değer { parca, cop (maliyet kalemi), ana, anaCop
// (parçanın Ana tedarikçisi, kök alan), malzeme, malzemeCop (malzemenin Ana tedarikçisi), kalemAdlari, anaAdlari, malzemeAdlari }.
// Kalıcı silme kapıları `.has()` ile okur (her bağ korur); Tedarikler'in çöpe atma penceresi yalnız `parca`'ya bakar (AC-57).
// Malzemesiz çağrıda kalem dışı alanlar sıfır ve yalnız kalemde geçen tedarikçi haritada (eski çıktı + yeni sıfır alanlar).
export const kalemdeGecenTedarikciler = (parts = [], malzemeler = []) => {
  const m = new Map();
  const al = (k) => { if (!m.has(k)) m.set(k, { parca: 0, cop: 0, ana: 0, anaCop: 0, malzeme: 0, malzemeCop: 0, kalemAdlari: [], anaAdlari: [], malzemeAdlari: [] }); return m.get(k); };
  const adOf = (x) => ({ ad: x?.ad || "", cop: !!x?.deletedAt });
  for (const p of parts || []) {
    for (const k of kalemTedarikciIdleri(p)) { const x = al(k); x.parca += 1; if (p?.deletedAt) x.cop += 1; x.kalemAdlari.push(adOf(p)); }
    if (p?.tedarikciId != null && p.tedarikciId !== "") { const x = al(String(p.tedarikciId)); x.ana += 1; if (p.deletedAt) x.anaCop += 1; x.anaAdlari.push(adOf(p)); }
  }
  for (const mz of malzemeler || []) {
    if (mz?.tedarikciId == null || mz.tedarikciId === "") continue;
    const x = al(String(mz.tedarikciId)); x.malzeme += 1; if (mz.deletedAt) x.malzemeCop += 1; x.malzemeAdlari.push(adOf(mz));
  }
  return m;
};
// A-R5/3, karar 35 (AC-61): en çok üç ad + "ve n parça daha"; çöpteki kayıt "(silinmiş parça)" / "(silinmiş malzeme)" ekiyle.
export const korumaAdListesi = (adlar = [], tur = "parça") => {
  const yaz = adlar.map(a => (a.cop ? `${a.ad} (silinmiş ${tur})` : a.ad));
  return yaz.length > 3 ? `${yaz.slice(0, 3).join(", ")} ve ${yaz.length - 3} ${tur} daha` : yaz.join(", ");
};
// Çöp Kutusu satırının korunma nedeni (R13/2, AC-37); spec 0135 R32/2 ile kalem dilinde.
export const KALEMDE_TEDARIKCI_NEDENI = "Bir parçanın maliyet kaleminde geçiyor; önce Ayarlar › Katalog › Parça/Yedek Parça'da kalemden çıkarın.";
// Spec 0140 A-R5/3, karar 35 (AC-60): kalem bağı yoksa iki yeni sabit cümle; seçici kalem > Ana > malzeme. Bildirimde ad yazılmaz.
export const ANA_TEDARIKCI_NEDENI = "Bir parçanın Ana tedarikçisi; önce Ayarlar › Katalog › Parça/Yedek Parça'da parça kartından çıkarın.";
export const MALZEME_TEDARIKCI_NEDENI = "Bir malzemenin Ana tedarikçisi; önce Ayarlar › Katalog › Malzemeler'de malzeme kartından çıkarın.";
export const tedarikciKorumaCumlesi = (x) => (!x ? null : x.parca > 0 ? KALEMDE_TEDARIKCI_NEDENI : x.ana > 0 ? ANA_TEDARIKCI_NEDENI : x.malzeme > 0 ? MALZEME_TEDARIKCI_NEDENI : null);
// Çöp Kutusu satırının nedeni (AC-61): sabit cümle + bütün koruyan parçaların (kalem ve Ana) ve malzemelerin adları.
export const tedarikciKorumaSatiri = (x) => {
  const neden = tedarikciKorumaCumlesi(x);
  if (!neden) return null;
  const parcalar = [...x.kalemAdlari, ...x.anaAdlari.filter(a => !x.kalemAdlari.some(b => b.ad === a.ad && b.cop === a.cop))];
  const ekler = [parcalar.length ? `Parçalar: ${korumaAdListesi(parcalar, "parça")}.` : "", x.malzemeAdlari.length ? `Malzemeler: ${korumaAdListesi(x.malzemeAdlari, "malzeme")}.` : ""].filter(Boolean);
  return [neden, ...ekler].join(" ");
};
// Spec 0096 R13, R13/3: parça kırılımı da kullanımdır (`parca`, `parcaCop`); dördüncü parametre verilmezse eski çıktı + sıfırlar.
// Triyaj (bulgu 3): beşinci parametre hazır harita (`kalemdeGecenTedarikciler`); liste onu bir kez kurar, satır başına parça taranmaz.
export const tedarikciKullanim = (tedId, giderler = [], tanimlar = [], parts = [], harita = null) => {
  const p = (harita || kalemdeGecenTedarikciler(parts)).get(String(tedId)) || { parca: 0, cop: 0 };
  return {
    kalem: giderler.filter(k => String(k.tedarikciId) === String(tedId)).length,
    cop: giderler.filter(k => String(k.tedarikciId) === String(tedId) && k.deletedAt).length,
    tanim: tanimlar.filter(t => String(t.tedarikciId) === String(tedId)).length,
    parca: p.parca, parcaCop: p.cop,
    // Spec 0140 (AC-57, AC-58): Ana tedarikçi sayıları yalnız gösterim için; "silinemez" kararı yukarıdaki üç sayıya bakar.
    ana: p.ana || 0, anaCop: p.anaCop || 0, malzeme: p.malzeme || 0, malzemeCop: p.malzemeCop || 0, kalemAdlari: p.kalemAdlari || [],
  };
};
export const tedarikciAdHatasi = (ad, tedarikciler = [], haricId = null) => {
  const a = String(ad || "").trim();
  if (!a) return "Tedarikçi adı boş olamaz.";
  const var_ = tedarikciler.find(t => String(t.id) !== String(haricId) && trLower(String(t.ad).trim()) === trLower(a));
  return var_ ? `Bu adda bir tedarikçi zaten var: “${var_.ad}”.` : null;
};
// Spec 0090 triyajı (bulgu 4): silme onaylarının sayımları (`modelKullanim`, `makinaGiderSayisi`) cümleleriyle birlikte silindi;
// model adı taşıma zinciri kalır (C7).
export const modelAdiTasi = (liste = [], eski, yeni) =>
  liste.map(x => ((x.modelSatirlari || []).some(s => s.modelAd === eski)
    ? { ...x, modelSatirlari: x.modelSatirlari.map(s => (s.modelAd === eski ? { ...s, modelAd: yeni } : s)) } : x));

// ── Dönem raporu (R8, R12–R17, R20, R21) ──────────────────────────────────────
const tedAdi = (tedMap, id) => tedMap.get(String(id))?.ad || "";

export const hesaplaGiderRaporu = (
  { giderler = [], turler = [], tedarikciler = [], stock = [], customers = [], canliModeller = new Set(), yururlukAy = null },
  { baslangic, bitis },
  { bugun, aylikPay = false, personelDonem = false } = {},
) => {
  const turMap = turHaritasi(turler);
  const tedMap = new Map(tedarikciler.map(t => [String(t.id), t]));
  const makinaCoz = makinaCozucuOlustur({ stock, customers });
  const kapsam = yururlukKapsami({ baslangic, bitis }, yururlukAy);
  const bos = { yururlukOncesi: kapsam.durum === "oncesi", kapsamDisi: kapsam.kapsamDisi, bos: true };
  if (kapsam.durum === "oncesi") return { ...bos, kalemler: [], ...(aylikPay ? { aylikPaylar: [] } : {}), ...(personelDonem ? { personelDonem: { resmiK: 0, eldenK: 0 } } : {}) };
  const bas = kapsam.etkinBaslangic;
  const canli = giderler.filter(k => !k.deletedAt);
  const kalemler = canli.filter(k => k.tarih >= bas && k.tarih <= bitis);
  // Spec 0092 R9/2 (opt-in, 0059 deseni): kalem başına aylık pay. Pencere yayma penceresidir: kapsamı pencereye uzanan kalem de
  // girer (tarihi yürürlükten önce olan hiçbir zaman, R15/2, C19). Kapsamsız kalem bugünkü tarih süzgeciyle birebir (R10).
  // Tutar tabanı bugünkü tür kırılımının aynısı (kisitHesabi().giderK, R11, C2); bölme esitBol, artık kuruş son aya (R9, C7);
  // pencere dışındaki aylar yazılmaz (R14). Dönen: [{ kalemId, turId, ay, payK, kapsamli }].
  const aylikPaylar = aylikPay ? [] : null;
  if (aylikPay) {
    const esikTarih = yururlukAy ? `${yururlukAy}-01` : "";
    const ilkAy = ayOf(bas), sonAy = ayOf(bitis);
    for (const k of canli) {
      if (!k.tarih || k.tarih < esikTarih || k.tarih > bitis) continue;
      const dav = davranisOf(k, turMap);
      const aralik = kapsamAraligi(k, dav);
      if (!aralik) {
        if (k.tarih >= bas) aylikPaylar.push({ kalemId: k.id, turId: k.turId, ay: ayOf(k.tarih), payK: kisitHesabi(k, dav).giderK, kapsamli: false });
        continue;
      }
      if (aralik.sonAy < ilkAy) continue;
      esitBol(kisitHesabi(k, dav).giderK, aralik.aySayisi).forEach((payK, i) => {
        const ay = ayEkle(aralik.ilkAy, i);
        if (ay >= ilkAy && ay <= sonAy) aylikPaylar.push({ kalemId: k.id, turId: k.turId, ay, payK, kapsamli: true });
      });
    }
  }

  const turKir = new Map();
  let toplam = 0, odenen = 0, odenmeyen = 0, odenmeyenAdet = 0, stopaj = 0, indKdv = 0;
  const kisit = { adet: 0, indirilebilirKdv: 0, indirilemeyenKdv: 0, kkegMatrah: 0, kkegKdv: 0, kkegToplam: 0 }; // spec 0076 R24
  const kova = { makina: 0, model: 0, dagitma: 0, ortak: 0 };
  const kovaKatki = { makina: 0, model: 0, dagitma: 0, ortak: 0 };
  const stopajSatirlari = [];
  const makinaMap = new Map();
  const modelMap = new Map();
  const dagitmaKalemleri = [];
  const kismiOrtak = [];
  const dusenAtamalar = [];
  const tedHarcama = new Map();
  let secilmemisHarcama = 0, secilmemisAdet = 0;
  const mukerrer = new Map();

  for (const k of kalemler) {
    const dav = davranisOf(k, turMap);
    // Spec 0076 R15: toplam, ödenen/ödenmeyen, tür ve tedarikçi gider tutarından; R23: indirilecek KDV oranla.
    const kh = kisitHesabi(k, dav);
    const tut = kh.giderK;
    toplam += tut;
    // Spec 0071 R20, AC-29: tutarı girilmemiş (sıfır) kalem "ödenmemiş gider" kartında sayılmaz; tutarlı kalemde değişiklik yok.
    if (k.odendi) odenen += tut; else if (tut > 0) { odenmeyen += tut; odenmeyenAdet++; }
    indKdv += kh.indirilebilirK;
    if (kh.etkili) {
      kisit.adet++; kisit.indirilebilirKdv += kh.indirilebilirK; kisit.indirilemeyenKdv += kh.indirilemeyenK;
      kisit.kkegMatrah += kh.kkegMatrahK; kisit.kkegKdv += kh.kkegKdvK; kisit.kkegToplam += kh.kkegToplamK;
    }
    if (dav === DAVRANIS.KIRA) {
      const s = stopajKurus(k, dav);
      stopaj += s;
      stopajSatirlari.push({ kalemId: k.id, tarih: k.tarih, aciklama: k.aciklama, brut: tl(kh.matrahK), stopajOrani: Number(k.stopajOrani) || 0, stopaj: tl(s), girisYonu: k.girisYonu });
    }
    const tur = turMap.get(String(k.turId));
    const tk = String(k.turId);
    if (!turKir.has(tk)) turKir.set(tk, { turId: k.turId, ad: tur?.ad || "(türsüz)", davranis: dav, toplam: 0, adet: 0, calisanlar: dav === DAVRANIS.PERSONEL ? new Map() : null });
    const tr = turKir.get(tk);
    tr.toplam += tut; tr.adet++;
    if (tr.calisanlar) {
      const ck = String(k.calisanId);
      if (!tr.calisanlar.has(ck)) tr.calisanlar.set(ck, { calisanId: k.calisanId, ad: k.calisanAd || "", resmi: 0, elden: 0, yol: 0, ek: 0, toplam: 0, ekSatirlari: [] });
      const c = tr.calisanlar.get(ck);
      // Spec 0023 R7 (P2): resmi ve elden yalnız maaş; ek ödemeler ayrı sütun ve satır satır. Spec 0070 R29: yol parası ayrı
      // sütun; satır toplamı sütunların toplamıdır (spec 0074 R16: SGK sütunu kalktı).
      c.resmi += kurus(k.resmiTutar); c.elden += kurus(k.eldenTutar); c.yol += yolKurus(k); c.ek += ekOdemeKurus(k); c.toplam += tut;
      for (const e of (k.ekOdemeler || [])) c.ekSatirlari.push({ kalemId: k.id, tarih: k.tarih, tur: e.tur, aciklama: e.aciklama || "", tutar: tl(ekSatirKurus(e)) });
    }

    const cz = atanabilirMi(dav) && k.atamaTur === ATAMA.MAKINA ? makinaCoz(k) : null;
    const kv = kovaKurus(k, dav, !!cz, canliModeller);
    for (const key of Object.keys(kova)) { kova[key] += kv[key]; if (kv[key] > 0) kovaKatki[key]++; }
    if (kv.makina > 0) {
      const key = `${cz.tur}:${cz.id}`;
      if (!makinaMap.has(key)) makinaMap.set(key, { anahtar: key, makina: cz, toplam: 0, kalemler: [] });
      const m = makinaMap.get(key); m.toplam += kv.makina; m.kalemler.push(k);
    }
    if (atanabilirMi(dav) && k.atamaTur === ATAMA.MAKINA && kv.makina === 0) dusenAtamalar.push({ kalem: k, neden: "makina" });
    if (atanabilirMi(dav) && k.atamaTur === ATAMA.MODEL) {
      (k.modelSatirlari || []).forEach(s => {
        const st = kurus(s.birimMaliyet) * (Number(s.adet) || 0);
        if (!canliModeller.has(trLower(s.modelAd))) { dusenAtamalar.push({ kalem: k, neden: "model", modelAd: s.modelAd, tutar: tl(st) }); return; }
        const mk = trLower(s.modelAd);
        if (!modelMap.has(mk)) modelMap.set(mk, { model: s.modelAd, toplam: 0, satirlar: [] });
        const mm = modelMap.get(mk);
        mm.toplam += st;
        mm.satirlar.push({ kalemId: k.id, tarih: k.tarih, aciklama: kalemGorunenAd(k, dav), birimMaliyet: Number(s.birimMaliyet) || 0, adet: Number(s.adet) || 0, tutar: tl(st) });
      });
      if (kv.ortak > 0) kismiOrtak.push({ kalem: k, tutar: tl(kv.ortak) });
    }
    if (kv.dagitma > 0) dagitmaKalemleri.push(k);

    // Spec 0074 R19 (S4): tedarikçi kırılımı tedarikçisi olan davranışlarla (personel ve SGK kurum değil, tedarikçi değil).
    if (tedarikciSecilirMi(dav)) {
      if (k.tedarikciId && tedMap.has(String(k.tedarikciId))) tedHarcama.set(String(k.tedarikciId), (tedHarcama.get(String(k.tedarikciId)) || 0) + tut);
      else { secilmemisHarcama += tut; secilmemisAdet++; }
    }
    if (k.tanimId != null && k.donem) {
      const mk = `${k.tanimId}|${k.donem}`;
      mukerrer.set(mk, [...(mukerrer.get(mk) || []), k]);
    }
  }

  // Açık borç dönemden bağımsızdır (R14, AC-59): yürürlük ayından bugüne kadarki ödenmemiş kalemler.
  const esik = yururlukAy ? `${yururlukAy}-01` : "";
  const borcKalemleri = canli.filter(k => !k.odendi && k.tarih >= esik && (!bugun || k.tarih <= bugun));
  const tedBorc = new Map();
  const tedVade = new Set();
  let secilmemisBorc = 0;
  for (const k of borcKalemleri) {
    const dav = davranisOf(k, turMap);
    if (!tedarikciSecilirMi(dav)) continue; // spec 0074 R19 (S4): SGK da tedarikçi borcu değildir
    // Spec 0021 R4: yalnız ana hedefin kalanı (stopaj vergi dairesine gider, tedarikçi borcu değildir).
    const ana = odemeHedefleri(k, dav).find(h => h.hedef === HEDEF.ANA);
    const o = ana ? ana.kalanK : 0;
    if (k.tedarikciId && tedMap.has(String(k.tedarikciId))) {
      tedBorc.set(String(k.tedarikciId), (tedBorc.get(String(k.tedarikciId)) || 0) + o);
      if (bugun && ana && hedefGecti(ana, bugun)) tedVade.add(String(k.tedarikciId));
    } else secilmemisBorc += o;
  }
  const tedIds = new Set([...tedHarcama.keys(), ...tedBorc.keys()]);
  const tedSatirlari = [...tedIds].map(id => ({
    tedarikciId: id, ad: tedAdi(tedMap, id), harcama: tl(tedHarcama.get(id) || 0), acikBorc: tl(tedBorc.get(id) || 0), vadesiGecti: tedVade.has(id),
  })).sort((a, b) => (b.harcama - a.harcama) || a.ad.localeCompare(b.ad, "tr"));

  const turKirilimi = [...turKir.values()].map(t => ({
    ...t, toplam: tl(t.toplam),
    calisanlar: t.calisanlar ? [...t.calisanlar.values()].map(c => ({ ...c, resmi: tl(c.resmi), elden: tl(c.elden), yol: tl(c.yol), ek: tl(c.ek), toplam: tl(c.toplam) })).sort((a, b) => a.ad.localeCompare(b.ad, "tr")) : null,
  })).sort((a, b) => b.toplam - a.toplam);

  return {
    yururlukOncesi: false,
    kapsamDisi: kapsam.kapsamDisi,
    bos: kalemler.length === 0,
    kalemler,
    toplam: tl(toplam), odenen: tl(odenen), odenmeyen: tl(odenmeyen), odenmeyenAdet,
    stopajToplam: tl(stopaj), stopajSatirlari, indirilecekKdv: tl(indKdv),
    // Spec 0167 R36 (opt-in, 0059 ve 0092 deseni): dönemin personel resmi ve elden toplamı; seçeneksiz çıktı birebir eski.
    ...(personelDonem ? { personelDonem: personelDonemKirilimi(kalemler.filter(k => davranisOf(k, turMap) === DAVRANIS.PERSONEL)) } : {}),
    // Spec 0076 R24/2: tek alan, kısıtlı kalem yoksa hiç eklenmez.
    ...(kisit.adet ? { kisitli: { adet: kisit.adet, indirilebilirKdv: tl(kisit.indirilebilirKdv), indirilemeyenKdv: tl(kisit.indirilemeyenKdv), kkegMatrah: tl(kisit.kkegMatrah), kkegKdv: tl(kisit.kkegKdv), kkegToplam: tl(kisit.kkegToplam) } } : {}),
    kovalar: { makina: tl(kova.makina), model: tl(kova.model), dagitma: tl(kova.dagitma), ortak: tl(kova.ortak) },
    kovaKatki,
    makinaBazli: [...makinaMap.values()].map(m => ({ ...m, toplam: tl(m.toplam) })).sort((a, b) => b.toplam - a.toplam),
    modelBazli: [...modelMap.values()].map(m => ({ ...m, toplam: tl(m.toplam) })).sort((a, b) => b.toplam - a.toplam),
    dagitmaKalemleri, kismiOrtak, dusenAtamalar,
    turKirilimi,
    tedarikciKirilimi: {
      satirlar: tedSatirlari,
      secilmemis: { harcama: tl(secilmemisHarcama), adet: secilmemisAdet, acikBorc: tl(secilmemisBorc) },
      toplamHarcama: tl([...tedHarcama.values()].reduce((a, b) => a + b, 0) + secilmemisHarcama),
      // tedarikciBorcu: yalnız tedarikçisi seçilmiş kalemler ("Tedarikçilere açık borç" kartı). toplamBorc:
      // "tedarikçi seçilmemiş" grubu dahil (kırılım tablosunun alt toplamı, satırlarla tutarlı).
      tedarikciBorcu: tl([...tedBorc.values()].reduce((a, b) => a + b, 0)),
      toplamBorc: tl([...tedBorc.values()].reduce((a, b) => a + b, 0) + secilmemisBorc),
    },
    mukerrerUyari: [...mukerrer.values()].filter(v => v.length > 1).map(v => ({ tanimId: v[0].tanimId, donem: v[0].donem, aciklama: v[0].aciklama, kalemler: v })),
    ...(aylikPay ? { aylikPaylar } : {}),
  };
};

// "Kime ne kadar borçluyuz" (R19, K30): dönemden bağımsız, tutara göre çoktan aza.
// Spec 0061 R2, R17 (AC-27): borç kapsamının TEK tanımı. borcOzeti ve açık kalemler motoru bunu çağırır; çöpteki, ödenmiş,
// tarihsiz, yürürlük öncesi ve gider tarihi `bugun`den sonra olan kalem kapsam dışıdır (ödenecek 0 hedef düzeyinde düşer).
// Spec 0178 Karar 33: vergi ödemesinden doğan kalem (vergi dönemi bağı taşır) borç kapsamına girmez; vergi borcunun tek takipçisi
// Kâr ve Vergi'nin hatırlatıcısıdır (X4). Bağsız kalemde kural değişmez.
export const borcKapsamindaMi = (k, { esik = "", bugun = null } = {}) => !(k.deletedAt || k.odendi || !k.tarih || k.tarih < esik || (bugun && k.tarih > bugun) || k.vergiDonemId != null);
// Spec 0153 R22/2, R22/3 (Karar 13, plan P2): satır tedarikçi bazındadır ve lira toplar; döviz kalemin ANA hedefi satırın
// `dovizKalemleri`ne kalem başına (kalan, kalemin para biriminde) yazılır. Anahtar yalnız döviz kalem varken doğar (C7).
const dovizKalemEkle = (satir, k, h, kalanK) => {
  if (h.hedef !== HEDEF.ANA || !dovizKalemMi(k)) return;
  (satir.dovizKalemleri ||= []).push({ kalemId: k.id, aciklama: k.aciklama || "", kalanK, dovizKalanK: kalemDovizKurusu(k, kalanK), paraBirimi: kalemParaBirimi(k),
    metin: kalemDovizMetni(k, kalanK) });
};
export const borcOzeti = (giderler = [], { turler = [], tedarikciler = [], yururlukAy = null } = {}, bugun) => {
  const turMap = turHaritasi(turler);
  const tedMap = new Map(tedarikciler.map(t => [String(t.id), t]));
  const esik = yururlukAy ? `${yururlukAy}-01` : "";
  const ted = new Map();
  const cal = new Map();
  const secilmemis = { tutar: 0, adet: 0, vadesiGecti: false, kalemler: [] };
  const vergi = { tutar: 0, adet: 0, vadesiGecti: false, kalemler: [], kaynaklar: [] };
  const sgk = { tutar: 0, adet: 0, vadesiGecti: false, kalemler: [] };
  for (const k of giderler) {
    if (!borcKapsamindaMi(k, { esik, bugun })) continue;
    const dav = davranisOf(k, turMap);
    // Spec 0021 R4, R8: ödeme hedefi başına kalan tutar; stopaj vergi dairesi satırına gider.
    for (const h of odemeHedefleri(k, dav)) {
      const o = h.kalanK;
      if (o <= 0) continue;
      const gecti = bugun ? hedefGecti(h, bugun) : false;
      if (h.hedef === HEDEF.STOPAJ || h.hedef === HEDEF.TEVKIFAT) { vergi.tutar += o; // spec 0075 R21 (B-4): aynı vergi dairesi satırı
        if (!vergi.kaynaklar.includes(h.hedef)) vergi.kaynaklar.push(h.hedef); // triyaj: rozet satırın içeriğini söyler
        vergi.adet++; vergi.vadesiGecti = vergi.vadesiGecti || gecti; vergi.kalemler.push(k); continue; }
      // Spec 0074 R19: SGK davranışlı kalemin açık hedefi tek kurum satırına gider (sentetik; tedarikçi kartına girmez).
      if (sgkDavranisiMi(dav)) { sgk.tutar += o; sgk.adet++; sgk.vadesiGecti = sgk.vadesiGecti || gecti; sgk.kalemler.push(k); continue; }
      if (dav === DAVRANIS.PERSONEL) {
        const ck = String(k.calisanId);
        if (!cal.has(ck)) cal.set(ck, { calisanId: k.calisanId, ad: k.calisanAd || "", tutar: 0, resmi: 0, elden: 0, hedefler: {}, vadesiGecti: false, kalemler: [] });
        // Spec 0042 R6, Q6: iki hedef aynı kalemi iki kez listelemez; resmi/elden kırılımı yalnız ayrıntıda gösterilir.
        const c = cal.get(ck); c.tutar += o; c.vadesiGecti = c.vadesiGecti || gecti;
        if (h.hedef === HEDEF.ELDEN || h.hedef === HEDEF.EK_ELDEN) c.elden += o; else c.resmi += o;
        c.hedefler[h.hedef] = (c.hedefler[h.hedef] || 0) + o; // spec 0054 R20: dört hedefin kırılımı (ayrıntı açıkken)
        if (!c.kalemler.includes(k)) c.kalemler.push(k);
      } else if (k.tedarikciId && tedMap.has(String(k.tedarikciId))) {
        const tk = String(k.tedarikciId);
        if (!ted.has(tk)) ted.set(tk, { tedarikciId: k.tedarikciId, ad: tedMap.get(tk).ad, tutar: 0, vadesiGecti: false, kalemler: [] });
        const t = ted.get(tk); t.tutar += o; t.vadesiGecti = t.vadesiGecti || gecti; t.kalemler.push(k);
        dovizKalemEkle(t, k, h, o);
      } else { secilmemis.tutar += o; secilmemis.adet++; secilmemis.vadesiGecti = secilmemis.vadesiGecti || gecti; secilmemis.kalemler.push(k); dovizKalemEkle(secilmemis, k, h, o); }
    }
  }
  const satirlar = [...ted.values()].map(t => ({ tur: "tedarikci", ...t, tutar: tl(t.tutar) }));
  if (secilmemis.tutar > 0) satirlar.push({ tur: "secilmemis", ad: "Tedarikçi seçilmemiş", ...secilmemis, tutar: tl(secilmemis.tutar) });
  // Sentetik satır (R8): tedarikçi kaydı açtırmaz; genel toplama girer, tedarikçi kartına girmez.
  if (vergi.tutar > 0) satirlar.push({ tur: "vergiDairesi", ad: VERGI_DAIRESI, ...vergi, tutar: tl(vergi.tutar) });
  if (sgk.tutar > 0) satirlar.push({ tur: "sgk", ad: SGK, ...sgk, tutar: tl(sgk.tutar) });
  if (cal.size) {
    const ayrinti = [...cal.values()].map(c => ({ ...c, tutar: tl(c.tutar), resmi: tl(c.resmi), elden: tl(c.elden), hedefler: Object.fromEntries(Object.entries(c.hedefler).map(([h, v]) => [h, tl(v)])) })).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
    satirlar.push({ tur: "calisanlar", ad: `Çalışanlar · ${cal.size} kişi`, kisi: cal.size, tutar: tl([...cal.values()].reduce((a, c) => a + c.tutar, 0)), vadesiGecti: ayrinti.some(c => c.vadesiGecti), ayrinti });
  }
  satirlar.sort((a, b) => b.tutar - a.tutar);
  return { satirlar, toplam: tl(satirlar.reduce((a, s) => a + kurus(s.tutar), 0)) };
};

// ── KDV karşılaştırması (R9, C10, K1) ─────────────────────────────────────────
// hesaplananKdvObj: aylık rapor motorunun toplamKdv'si ({TRY, USD, EUR}); satış KDV'si burada YENİDEN
// HESAPLANMAZ. Yalnız TL karşılaştırılır, diğer para birimleri ayrıca listelenir (AC-15).
// Spec 0075 R27, R28 (B-5): üçüncü parametre (dönemin kesilen KDV tevkifatı, TL) yalnız BİLGİ alanı `tevkifatKdv2` üretir;
// farka, ödeneceğe ve devredene girmez (alıcı KDV'nin tamamını indirir, tevkifat kalemin vergi dairesi hedefinden ödenir).
// Parametresiz çağrı birebir eski çıktıdır (0047 raporu geçirmez).
// Spec 0079 R22/3, R31: dördüncü parametre tevkifatlı satışta ALICININ beyan edeceği KDV'dir (TL); bilgi satırıdır, farka
// eklenmez. Verilmezse çıktı birebir eskidir (0075'in üçüncü parametre deseni).
// Spec 0114 C11, R18: ihraç kayıtlı teslimde ertelenen KDV (TL) beşinci KONUMLU parametre değil adlandırılmış seçenektir;
// bilgi alanı `ertelenenKdv` üretir, farka girmez. Seçenek verilmeyen çağrının çıktısı birebir eskidir.
// Spec 0164 R15/2: KDV istisnalı teslimlerin matrahı (TL) aynı seçenek nesnesinde `istisnaMatrahiTL`; bilgi alanı `istisnaMatrahi`
// üretir, farka girmez (tam istisna: indirilecek KDV azalmaz, fark eksiye dönerse devreden büyür, R16).
export const kdvKarsilastir = (hesaplananKdvObj = {}, indirilecekTL = 0, tevkifatTL, satisTevkifatTL, { ertelenenKdvTL, istisnaMatrahiTL } = {}) => {
  const hesaplanan = kurus(hesaplananKdvObj?.TRY);
  const ind = kurus(indirilecekTL);
  const fark = hesaplanan - ind;
  const haricTutarlar = Object.entries(hesaplananKdvObj || {})
    .filter(([cur, v]) => cur !== "TRY" && Math.abs(Number(v) || 0) > 0.004)
    .map(([cur, v]) => ({ para: cur, tutar: Math.round((Number(v) || 0) * 100) / 100 }));
  const sonuc = { hesaplananTL: tl(hesaplanan), indirilecek: tl(ind), fark: tl(fark), odenecek: tl(Math.max(0, fark)), devreden: tl(Math.max(0, -fark)), haricTutarlar };
  if (tevkifatTL !== undefined) sonuc.tevkifatKdv2 = tl(kurus(tevkifatTL));
  if (satisTevkifatTL !== undefined) sonuc.satisTevkifatAlici = tl(kurus(satisTevkifatTL));
  if (ertelenenKdvTL !== undefined) sonuc.ertelenenKdv = tl(kurus(ertelenenKdvTL));
  if (istisnaMatrahiTL !== undefined) sonuc.istisnaMatrahi = tl(kurus(istisnaMatrahiTL));
  return sonuc;
};
export const kdvObjTopla = (...objs) => {
  const r = {};
  objs.forEach(o => { for (const k in (o || {})) r[k] = (r[k] || 0) + (Number(o[k]) || 0); });
  return r;
};

// ── Ödeme hareketleri (spec 0024 A; R2, R3, R18; plan Q1, Q2, Q3) ─────────────
// Ödeme hareketi TEK doğruluk kaynağıdır. Kalemin ve taksidin ödeme durumu okuma anında türetilir; saklanan
// `odendi`/`odemeTarihi` ve 0021 satır bayrakları göçten sonra okunmaz. App bu fonksiyonu bir kez çağırır, gider
// ekranları, borç özeti ve hatırlatıcı zenginleştirilmiş kalemleri okur. Hareket: {tur: "odeme", giderId, taksitId?,
// tutar, tarih, tamKapatir?}. Taksitli/kira kalemde ödeme taksite bağlıdır; kaleme bağlı eski (göç) hareket satırlı
// kalemde taksitlere vadesi en yakından başlayarak dağılır, `tamKapatir` hepsini kapatır.
const satirSirasi = (a, b) => ((a.vade || "9999") < (b.vade || "9999") ? -1 : (a.vade || "9999") > (b.vade || "9999") ? 1 : (a.sira || 0) - (b.sira || 0));
export const KALEM_KAPATAN_TURLER = new Set(["odeme", "mahsup"]);
export const odemeleriUygula = (giderler = [], hareketler = null, turMap = new Map()) => {
  if (!Array.isArray(hareketler)) return giderler;
  const byGider = new Map();
  for (const h of hareketler) {
    // Spec 0024 B (R10): mahsup da kalemin kalanını düşer (kalan = ödenecek − ödemeler − mahsuplar); para hareketi değildir.
    if (!h || !KALEM_KAPATAN_TURLER.has(h.tur) || h.giderId == null) continue;
    const key = String(h.giderId);
    if (!byGider.has(key)) byGider.set(key, []);
    byGider.get(key).push(h);
  }
  return giderler.map(k => {
    const hs = (byGider.get(String(k.id)) || []).slice().sort((a, b) => (a.tarih || "").localeCompare(b.tarih || ""));
    const sonTarih = (liste) => liste.map(h => h.tarih).filter(Boolean).sort().pop() || null;
    const dav = davranisOf(k, turMap);
    if (satirliMi(k)) {
      const rows = k.taksitler.map(r => ({ ...r, _odenenK: 0, _tarihler: [] }));
      // Spec 0042 Q3: personelde kaleme bağlı hareket önce resmi, sonra elden hedefine (okuma anındaki satırsız dağıtımla
      // aynı sıra); kirada vade sırası değişmez.
      const hedefSira = (r) => HEDEF_SIRASI.indexOf(r.hedef || HEDEF.ANA);
      const dagitimSirasi = dav === DAVRANIS.PERSONEL ? (a, b) => hedefSira(a) - hedefSira(b) || satirSirasi(a, b) : satirSirasi;
      const byId = new Map(rows.map(r => [String(r.id), r]));
      for (const h of hs) {
        if (h.taksitId != null && byId.has(String(h.taksitId))) {
          const r = byId.get(String(h.taksitId));
          r._odenenK += h.tamKapatir ? kurus(r.tutar) : kurus(h.tutar); r._tarihler.push(h.tarih);
        } else {
          // kaleme bağlı hareket: tamKapatir hepsini, tutarlı olan vadesi en yakından başlayarak dağılır
          let kalan = h.tamKapatir ? Infinity : kurus(h.tutar);
          for (const r of rows.slice().sort(dagitimSirasi)) {
            if (kalan <= 0) break;
            const acik = Math.max(0, kurus(r.tutar) - r._odenenK);
            if (!acik) continue;
            const pay = Math.min(acik, kalan);
            r._odenenK += pay; r._tarihler.push(h.tarih); kalan -= pay;
          }
        }
      }
      const taksitler = rows.map(({ _tarihler, ...r }) => {
        const odendi = kurus(r.tutar) > 0 && r._odenenK >= kurus(r.tutar);
        return { ...r, odendi, odemeTarihi: odendi ? (_tarihler.filter(Boolean).sort().pop() || null) : null };
      });
      return taksitDurumuTuret({ ...k, taksitler });
    }
    // Satırsız kalem: ödenen tutar hedef sırasıyla dağılır (ana; personelde resmi → elden; kirada → stopaj; C9).
    const hedefler = satirsizHedefler(k, dav);
    const odenen = Object.fromEntries(hedefler.map(h => [h.hedef, 0]));
    let tam = false;
    for (const h of hs) {
      if (h.tamKapatir) { tam = true; continue; }
      let t = kurus(h.tutar);
      for (const hd of hedefler) {
        if (t <= 0) break;
        const a = Math.min(t, Math.max(0, hd.toplamK - odenen[hd.hedef])); odenen[hd.hedef] += a; t -= a;
      }
    }
    if (tam) for (const hd of hedefler) odenen[hd.hedef] = hd.toplamK;
    const topK = hedefler.reduce((a, hd) => a + hd.toplamK, 0);
    const odendi = tam || (topK > 0 && hedefler.every(hd => odenen[hd.hedef] >= hd.toplamK));
    return { ...k, odendi, odemeTarihi: odendi ? sonTarih(hs) : null, _odenen: odenen };
  });
};
// Bir ödeme hedefinin kalanı (kuruş): taksitli kalemde taksit, taksitsiz kalemde kalem. Kalem zenginleştirilmiş olmalı.
export const odemeHedefKalaniK = (k, dav, taksitId = null) => {
  if (!k) return 0;
  if (satirliMi(k)) {
    const r = k.taksitler.find(x => String(x.id) === String(taksitId));
    return r ? Math.max(0, kurus(r.tutar) - (r._odenenK || 0)) : 0;
  }
  return odemeHedefleri(k, dav).reduce((a, h) => a + h.kalanK, 0);
};
// Bir hedefin kayıtlı ödemeleri (pencere listesi): taksitte o taksite bağlı olanlar, kalemde kaleme bağlı hepsi.
export const hedefOdemeleri = (hareketler = [], giderId, taksitId = null) => (hareketler || [])
  .filter(h => h && KALEM_KAPATAN_TURLER.has(h.tur) && String(h.giderId) === String(giderId) && (taksitId == null || String(h.taksitId) === String(taksitId)))
  .sort((a, b) => (a.tarih || "").localeCompare(b.tarih || ""));
