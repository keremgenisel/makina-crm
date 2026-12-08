// Spec 0169: tahsilat kuru ve satış kur farkı motoru (`src/lib/kurFarki.js`), Kâr ve Vergi tüketicisi ve kaynak taramaları.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  tahsilatKurCoz, tahsilatKurOnerisi, satirKurOnerisi, tahsilatKurYaz, tahsilatKurFarkiK, kurFarkiDurumu, kurGirilmediMi,
  satisKurFarki, kurFarkiSatirlari, kurFarkiEksikMetni, satirKurunuCoz, satirKurHatasi, tahsilatKurSapmasi, SATIR_KUR_KAYNAK,
  KUR_FARKI_DURUM, CEK_KUR_IPUCU,
} from "../src/lib/kurFarki";
import { karsiKurusu, KUR_ALINMADI, KUR_CEVRIMDISI, kurOndalikHatasi, KUR_POZITIF_HATASI, KUR_SAYI_HATASI } from "../src/lib/kur";
import { satisKuruUygula } from "../src/lib/satisKaydi";
import { hesaplaAylikRapor } from "../src/lib/aylikRapor";
import { kurFarkiToplami } from "../src/lib/kasa";
import { donemKaynaklari, karZararTablosu, donemHesabi, kapanisGoruntusu, KZ_SATIR, KZ_SATIRLARI, KZ_METIN } from "../src/lib/karVergi";
import { karVergiRaporuHtml } from "../src/lib/karVergiRaporu";
import { CUSTOMERS, PAYMENTS, KURLU_HEPSI, satisVeri, satisSecenek } from "./fixtures/0169-veri";

const kok = path.resolve(__dirname, "..");
const oku = (f) => fs.readFileSync(path.join(kok, f), "utf-8");
const yorumsuz = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const kaynaklar = () => {
  const l = [];
  const gez = (d) => { for (const f of fs.readdirSync(path.join(kok, d), { withFileTypes: true })) {
    const y = `${d}/${f.name}`;
    if (f.isDirectory()) { if (y !== "src/lib/map") gez(y); } else if (/\.(js|jsx)$/.test(f.name)) l.push(y);
  } };
  gez("src");
  return l;
};
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-04-15T10:00:00") }); });
afterAll(() => vi.useRealTimers());
const BUGUN = "2027-04-15";
const ARALIK = { baslangic: "2027-01-01", bitis: "2027-03-31" };
const USD = CUSTOMERS[0];

describe("Spec 0169 alan ve kur kuralları", () => {
  it("AC-11 / AC-35 / R2/3: geçersiz kur reddedilir, dört ondalıktan fazlası reddedilir, boş kur geçerlidir", () => {
    expect(tahsilatKurCoz("0").hata).toBe(KUR_POZITIF_HATASI);
    expect(tahsilatKurCoz("-3").hata).toBe(KUR_POZITIF_HATASI);
    expect(tahsilatKurCoz("abc").hata).toBe(KUR_SAYI_HATASI);
    expect(tahsilatKurCoz("41,12345").hata).toBe(kurOndalikHatasi(4));
    expect(tahsilatKurCoz("41,1234")).toEqual({ deger: 41.1234, hata: null });
    expect(tahsilatKurCoz("41.5")).toEqual({ deger: 41.5, hata: null });
    expect(tahsilatKurCoz("")).toEqual({ deger: null, hata: null });
    expect(satirKurHatasi("0", "USD")).toBe(KUR_POZITIF_HATASI);
    expect(satirKurHatasi("abc", "TRY")).toBeNull(); // TL'de kur yok sayılır (R5)
  });
  it("AC-3 / AC-4 / Karar 35: öneri günün kuru, dört ondalığa yuvarlanır; alınamazsa boş ve nedenli", () => {
    expect(tahsilatKurOnerisi("USD", { usd: 41.123456, eur: 47 }, false)).toEqual({ deger: 41.1235, neden: null });
    expect(tahsilatKurOnerisi("USD", null, false)).toEqual({ deger: null, neden: KUR_ALINMADI });
    expect(tahsilatKurOnerisi("EUR", null, true)).toEqual({ deger: null, neden: KUR_CEVRIMDISI });
    expect(tahsilatKurOnerisi("TRY", { usd: 40 }, false).deger).toBeNull();
  });
  it("AC-36 / Karar 35: öneri satisKuruUygula'nın yuvarlamasıyla aynı rakam (aynı gün fark sıfır)", () => {
    for (const v of [41.123456, 40.00005, 38.99995, 47.25]) {
      const rates = { usd: v, eur: v };
      expect(tahsilatKurOnerisi("USD", rates, false).deger).toBe(satisKuruUygula(null, { currency: "USD" }, rates, BUGUN).satisKuru);
    }
  });
  it("AC-9 / AC-43 / Karar 33: çek satırında öneri yok ve ipucu çekin tahsil gününü söyler", () => {
    expect(satirKurOnerisi("Çek", "USD", { usd: 41 }, false)).toEqual({ deger: null, neden: CEK_KUR_IPUCU });
    expect(satirKurOnerisi("Kredi Kartı", "USD", { usd: 41 }, false).deger).toBe(41);
  });
  it("AC-46: yüzde ellinin üzerinde sapan kur uyarı doğurur; günün kuru yoksa uyarı yok", () => {
    expect(tahsilatKurSapmasi("80", "USD", { usd: 41 })).toMatch(/sapıyor/);
    expect(tahsilatKurSapmasi("42", "USD", { usd: 41 })).toBeNull();
    expect(tahsilatKurSapmasi("80", "USD", null)).toBeNull();
  });
  it("AC-48 / AC-8 / R5: tek alanlık yazıcı alanı her çağrıda siler, yalnız döviz tahsilatta ve doluyken yazar", () => {
    expect(tahsilatKurYaz({ id: 1, currency: "USD", kur: 40 }, null)).toEqual({ id: 1, currency: "USD" });
    expect(tahsilatKurYaz({ id: 1, currency: "USD" }, 41.5)).toEqual({ id: 1, currency: "USD", kur: 41.5 });
    expect(tahsilatKurYaz({ id: 1, currency: "TRY", kur: 40 }, 41)).toEqual({ id: 1, currency: "TRY" });
    expect("kur" in tahsilatKurYaz({ id: 1, currency: "EUR" }, 0)).toBe(false);
  });
  it("AC-55 / Karar 36: satırın kuru, dokunulmamış öneride satış kuru, elle yazılmışta satırın metni; çekte satış kuru yazılmaz", () => {
    expect(satirKurunuCoz({ yontem: "Nakit", kur: "41,2", _kurKaynak: SATIR_KUR_KAYNAK.ONERI }, 41.1234)).toBe(41.1234);
    expect(satirKurunuCoz({ yontem: "Nakit", kur: "42", _kurKaynak: SATIR_KUR_KAYNAK.ELLE }, 41.1234)).toBe(42);
    expect(satirKurunuCoz({ yontem: "Nakit", kur: "", _kurKaynak: SATIR_KUR_KAYNAK.ELLE }, 41.1234)).toBeNull();
    expect(satirKurunuCoz({ yontem: "Çek", kur: undefined }, 41.1234)).toBeNull();
    expect(satirKurunuCoz({ yontem: "Nakit", kur: "41", _kurKaynak: SATIR_KUR_KAYNAK.ONERI })).toBe(41);
  });
});

describe("Spec 0169 kur farkı hesabı", () => {
  it("AC-12 / AC-39 / R7/2: tahsilat kuru satış kurundan büyükse kâr, küçükse zarar", () => {
    expect(tahsilatKurFarkiK({ tutar: 1000, kur: 42 }, { satisKuru: 40 })).toBe(200000);
    expect(tahsilatKurFarkiK({ tutar: 1000, kur: 38 }, { satisKuru: 40 })).toBe(-200000);
    const r = satisKurFarki({ customers: [USD], payments: [{ id: 1, customerId: 1, tarih: "2027-02-01", tutar: 1000, currency: "USD", yontem: "Nakit", kur: 42 },
      { id: 2, customerId: 1, tarih: "2027-02-02", tutar: 500, currency: "USD", yontem: "Nakit", kur: 39 }] }, ARALIK, BUGUN);
    expect(r).toMatchObject({ karK: 200000, zararK: 50000 });
  });
  it("AC-39 / R7/2: işaret kuralı gider tarafının (kurFarkiToplami) tersidir ve iki kaynak ayrı { karK, zararK } döner", () => {
    // Gider tarafı: avansın lira kalıntısı pozitifse ZARAR.
    const h = [{ id: 1, tur: "avans", tarih: "2027-01-02", tutar: 4000, dovizTutar: 100, kur: 40, paraBirimi: "USD", tedarikciId: 11, hesapId: 53 },
      { id: 2, tur: "mahsup", tarih: "2027-01-20", tutar: 4200, dovizTutar: 100, kur: 42, paraBirimi: "USD", tedarikciId: 11, giderId: 1, hesapId: null }];
    const gider = kurFarkiToplami(h, [{ id: 1, tarih: "2027-01-10", tedarikciId: 11, tutar: 5000 }], ARALIK);
    expect(Object.keys(gider).sort()).toEqual(["karK", "zararK"]);
    // Satış tarafı: tahsilat kuru yükselirse KÂR.
    const satis = satisKurFarki({ customers: [USD], payments: [{ id: 3, customerId: 1, tarih: "2027-02-01", tutar: 100, currency: "USD", yontem: "Nakit", kur: 42 }] }, ARALIK, BUGUN);
    expect(satis.karK).toBe(20000);
    expect(satis.zararK).toBe(0);
  });
  it("AC-50 / C5 / AC-18: fark iki TL karşılığının kuruş değerlerinin çıkarmasıdır (kurla tek çarpım değil)", () => {
    // 0,05 USD × (40,0001 − 40,0000): iki ayrı çevrimde 200 − 200 = 0 kuruş; tek çarpımda round(5 × 0,0001) = 0, ama
    // 12,345 USD gibi tutarlarda iki yol ayrışır. Uygulama her zaman iki ayrı karsiKurusu çağrısıdır.
    for (const [tutar, k1, k2] of [[12.35, 40.0055, 40.0001], [0.07, 41.4999, 41.4], [99999.99, 43.1234, 40.9876], [1.01, 40.5, 40.5]]) {
      const dK = Math.round(tutar * 100);
      expect(tahsilatKurFarkiK({ tutar, kur: k1 }, { satisKuru: k2 })).toBe(karsiKurusu(dK, k1) - karsiKurusu(dK, k2));
      expect(Number.isInteger(tahsilatKurFarkiK({ tutar, kur: k1 }, { satisKuru: k2 }))).toBe(true);
    }
    const kaynak = yorumsuz(oku("src/lib/kurFarki.js"));
    expect(kaynak).toMatch(/karsiKurusu\(dovizK, Number\(p\?\.kur\)\) - karsiKurusu\(dovizK, Number\(musteri\?\.satisKuru\)\)/);
  });
  it("AC-15 / AC-16 / AC-17 / AC-32 / AC-41 / AC-42 / AC-52 / AC-51: fikstür dönemi", () => {
    const r = satisKurFarki(satisVeri(KURLU_HEPSI), ARALIK, BUGUN);
    // Kâr: 102 (+30.000), 109 tahsil edilmiş çek (+12.000), 104 (+3.000). Zarar: 103 (−10.000), 105 kart (−2.400).
    expect(r.karK).toBe(4500000);
    expect(r.zararK).toBe(1240000);
    // 107 satış kursuz; 113 para birimi uyuşmuyor; 112 ciro; 114 sahipsiz, 115 çöpteki müşteri; 117 tarihsiz.
    // 106 blokajlı kart, 110 bekleyen çek, 111 karşılıksız çek ve 116 çöpteki tahsilat hiçbir sayaca girmez.
    expect(r.sayac).toEqual({ kursuz: 0, tarihsiz: 1, satisKurusuz: 1, uyusmayan: 1, ciro: 1, sahipsiz: 2 });
    expect(r.eksik).toBe(1);
  });
  it("AC-14 / AC-17: kuru girilmemiş tahsilat hesaba girmez ve sayılır", () => {
    const r = satisKurFarki(satisVeri(PAYMENTS), ARALIK, BUGUN);
    expect(r).toMatchObject({ karK: 0, zararK: 0 });
    // Kursuz uygun kayıtlar: 101, 102, 103, 104, 105, 109.
    expect(r.sayac.kursuz).toBe(6);
    expect(r.eksik).toBe(7);
  });
  it("AC-13 / Karar 40: satış kuru yoksa fark hesaplanmaz, kendi sayacında", () => {
    const r = satisKurFarki({ customers: [{ ...USD, satisKuru: null }], payments: [{ id: 1, customerId: 1, tarih: "2027-02-01", tutar: 100, currency: "USD", yontem: "Nakit", kur: 42 }] }, ARALIK, BUGUN);
    expect(r).toMatchObject({ karK: 0, zararK: 0, sayac: { satisKurusuz: 1, kursuz: 0 } });
  });
  it("AC-51 / R10/3: aralığın iki ucu dahil", () => {
    const veri = { customers: [USD], payments: [
      { id: 1, customerId: 1, tarih: "2027-01-01", tutar: 1, currency: "USD", yontem: "Nakit", kur: 41 },
      { id: 2, customerId: 1, tarih: "2027-03-31", tutar: 1, currency: "USD", yontem: "Nakit", kur: 41 },
      { id: 3, customerId: 1, tarih: "2026-12-31", tutar: 1, currency: "USD", yontem: "Nakit", kur: 41 },
      { id: 4, customerId: 1, tarih: "2027-04-01", tutar: 1, currency: "USD", yontem: "Nakit", kur: 41 },
    ] };
    expect(satisKurFarki(veri, ARALIK, BUGUN).karK).toBe(200);
  });
  it("AC-33 / R19: kart tahsilatında taban kaydın tutarıdır (komisyon kesintisi düşülmez)", () => {
    const kart = PAYMENTS.find(p => p.id === 105);
    expect(tahsilatKurFarkiK({ ...kart, kur: 44 }, CUSTOMERS[1])).toBe(karsiKurusu(240000, 44) - karsiKurusu(240000, 45));
  });
  it("AC-30 / R13/2: kurun dönem günü odemeGelirTarihi (çekte tahsil günü, kartta ödeme tarihi)", () => {
    const s = kurFarkiSatirlari(satisVeri(KURLU_HEPSI), BUGUN);
    expect(s.find(x => x.p.id === 109).gun).toBe("2027-02-10");
    expect(s.find(x => x.p.id === 105).gun).toBe("2027-02-15"); // blokaj bitişi 2027-03-17 değil
  });
  it("AC-40 / AC-52: küme aylık raporun makina tahsilatlarıyla aynı (çöp ve sahipsiz süzmesi)", () => {
    for (const ay of ["2027-01", "2027-02", "2027-03"]) {
      // Fikstürde yalnız makina tahsilatı var; rapor detayının tutarı { pb: tutar } biçiminde.
      const rapor = hesaplaAylikRapor(satisVeri(KURLU_HEPSI), ay, satisSecenek).tahsilatDetay;
      const bizim = kurFarkiSatirlari(satisVeri(KURLU_HEPSI)).filter(x => x.musteri && x.durum !== KUR_FARKI_DURUM.ALINMAMIS && x.gun.slice(0, 7) === ay);
      expect(rapor.length).toBeGreaterThan(0);
      expect(bizim.map(x => `${x.p.tutar}|${x.p.currency}|${x.p.tarih}`).sort()).toEqual(rapor.map(t => `${Object.values(t.tutar)[0]}|${Object.keys(t.tutar)[0]}|${t.tarih}`).sort());
    }
  });
  it("Karar 38: rozet ölçütü sayaçla aynı küme (kursuz, alınmış, uyuşan, ciro değil, satış kurlu)", () => {
    const m = new Map(CUSTOMERS.map(c => [c.id, c]));
    const rozetli = PAYMENTS.filter(p => kurGirilmediMi(p, m.get(p.customerId), BUGUN)).map(p => p.id).sort((a, b) => a - b);
    expect(rozetli).toEqual([101, 102, 103, 104, 105, 109, 117]);
    expect(kurFarkiDurumu(PAYMENTS.find(p => p.id === 113), USD, BUGUN)).toBe(KUR_FARKI_DURUM.UYUSMAYAN);
  });
  it("R6 / R12: eksik ibaresi sayaçları ayrı cümlelerle yazar, sayaç yoksa boş", () => {
    expect(kurFarkiEksikMetni({ kursuz: 0, tarihsiz: 0, satisKurusuz: 0, uyusmayan: 0, ciro: 0, sahipsiz: 0 })).toBe("");
    const t = kurFarkiEksikMetni({ kursuz: 2, tarihsiz: 1, satisKurusuz: 1, uyusmayan: 1, ciro: 1, sahipsiz: 1 });
    for (const p of ["2 döviz tahsilatın kuru girilmedi", "tarihi yok", "satış kuru yok", "uyuşmuyor", "ciro edildi", "müşterisi bulunamadı"]) expect(t).toContain(p);
  });
});

describe("Spec 0169 Kâr ve Vergi tüketicisi", () => {
  const DONEM = { id: 1, tur: "yillik", baslangicAy: "2027-01", bitisAy: "2027-03", girdiler: {} };
  const kaynak = () => donemKaynaklari(DONEM, { satisVeri: satisVeri(KURLU_HEPSI), satisSecenek, giderler: [], turler: [], hareketler: [] });
  it("AC-24 / AC-38: satış kur farkı kambiyo satırlarına ayrı ayrı girer; gider tarafıyla toplanır", () => {
    const k = kaynak();
    expect(k.kur.satis).toMatchObject({ karK: 4500000, zararK: 1240000 });
    const t = karZararTablosu(k, {}, []);
    expect(t.satirlar.find(s => s.id === KZ_SATIR.KAMBIYO_KAR).oneriK).toBe(4500000);
    expect(t.satirlar.find(s => s.id === KZ_SATIR.KAMBIYO_ZARAR).oneriK).toBe(1240000);
    const iki = karZararTablosu({ ...k, kur: { karK: 100, zararK: 7, satis: k.kur.satis } }, {}, []);
    expect(iki.satirlar.find(s => s.id === KZ_SATIR.KAMBIYO_KAR).oneriK).toBe(4500100);
    expect(iki.satirlar.find(s => s.id === KZ_SATIR.KAMBIYO_ZARAR).oneriK).toBe(1240007);
  });
  it("AC-45 / AC-17: eksik sayaçları tablonun bilgisinde ve kapanış görüntüsünde donar", () => {
    const k = donemKaynaklari(DONEM, { satisVeri: satisVeri(PAYMENTS), satisSecenek, giderler: [], turler: [], hareketler: [] });
    const h = donemHesabi(DONEM, { kaynak: k, turler: [], factory: { name: "F" }, donemler: [DONEM], bugun: BUGUN });
    expect(h.tablo.bilgi.satisKurSayac).toMatchObject({ kursuz: 6, eksik: 7 });
    expect(kapanisGoruntusu(DONEM, h, BUGUN).bilgi.satisKurSayac.kursuz).toBe(6);
  });
  it("AC-29 / R16: döviz TL satırının anlamı ve uyarısı çıktıda yazılır; satır adı değişmedi (Karar 44)", () => {
    const k = kaynak();
    const h = donemHesabi(DONEM, { kaynak: k, turler: [], factory: { name: "F" }, donemler: [DONEM], bugun: BUGUN });
    const html = karVergiRaporuHtml(DONEM, h, { factory: { name: "F" }, bugun: BUGUN });
    expect(html).toContain(KZ_METIN.dovizTlIbaresi);
    expect(html).toContain(KZ_METIN.dovizTlUyarisi);
    expect(KZ_SATIRLARI.find(s => s.id === KZ_SATIR.DOVIZ_TL).ad).toBe("Döviz satışların TL karşılığı");
    expect(KZ_METIN.dovizTlUyarisi).toBe("Bu satır satış kurlarıyla girilmelidir; kambiyo farkı ayrı satırda hesaplanıyor.");
  });
  it("AC-45 / R6 (triyaj bulgu 3): kursuz veriyle üretilen çıktı kur farkına girmeyen kayıtların notunu taşır; sayaçsız veride not yok", () => {
    const k = donemKaynaklari(DONEM, { satisVeri: satisVeri(PAYMENTS), satisSecenek, giderler: [], turler: [], hareketler: [] });
    const h = donemHesabi(DONEM, { kaynak: k, turler: [], factory: { name: "F" }, donemler: [DONEM], bugun: BUGUN });
    const html = karVergiRaporuHtml(DONEM, h, { factory: { name: "F" }, bugun: BUGUN });
    const metin = kurFarkiEksikMetni(h.tablo.bilgi.satisKurSayac);
    expect(metin).toMatch(/6 döviz tahsilatın kuru girilmedi/);
    expect(html).toContain(`<div data-bolum="kur-eksik"`);
    expect(html).toContain(metin);
    const bos = donemKaynaklari(DONEM, { satisVeri: { customers: [], payments: [] }, satisSecenek, giderler: [], turler: [], hareketler: [] });
    const hb = donemHesabi(DONEM, { kaynak: bos, turler: [], factory: { name: "F" }, donemler: [DONEM], bugun: BUGUN });
    expect(karVergiRaporuHtml(DONEM, hb, { factory: { name: "F" }, bugun: BUGUN })).not.toContain('data-bolum="kur-eksik"');
  });
});

describe("Spec 0169 taramalar", () => {
  const dosyalar = kaynaklar();
  it("AC-40 / R10/2: okuyucu aylık raporun kümesiyle çağrılır (veri.satisVeri), ikinci müşteri dizisi kullanılmaz", () => {
    const kv = yorumsuz(oku("src/lib/karVergi.js"));
    expect(kv).toMatch(/satisKurFarki\(veri\.satisVeri \|\| \{\}, \{ baslangic: bas, bitis: bit \}\)/);
    expect(kv).not.toMatch(/satisKurFarki\([^)]*veri\.customers/);
  });
  it("AC-26 / C2: kur farkı çarpımı (tahsilatın kuru ya da satış kuru ile) yalnız kurFarki.js'te", () => {
    const desen = /(karsiKurusu|\*)[^;\n]{0,40}\b(satisKuru)\b|\bsatisKuru\b[^;\n]{0,20}\*/;
    const izinli = new Set(["src/lib/kurFarki.js", "src/lib/makinaMaliyeti.js", "src/lib/makinaStandartMaliyet.js"]);
    const bulunan = dosyalar.filter(f => !izinli.has(f) && desen.test(yorumsuz(oku(f))));
    expect(bulunan).toEqual([]);
    expect(dosyalar.filter(f => f !== "src/lib/kurFarki.js" && /tahsilatKurFarkiK\(|karsiKurusu\([^)]*\.kur\b/.test(yorumsuz(oku(f))))).toEqual([]);
  });
  it("AC-25 / C1: ikinci kur ayrıştırıcı yok; kurFarki.js kur ilkellerini kur.js'ten alır, bileşenler doviz.js'ten", () => {
    const kf = oku("src/lib/kurFarki.js");
    expect(kf).toMatch(/from "\.\/kur"/);
    expect(kf).not.toMatch(/\/\^\(\\d\+\)/); // kendi düzenli ifadesiyle kur ayrıştırmaz
    const tk = oku("src/components/kasa/TahsilatKur.jsx");
    expect(tk).not.toMatch(/lib\/kur"/);
    expect(tk).toMatch(/lib\/doviz"/);
  });
  it("AC-23 / C6: satış kuru bu işte hiçbir yolda yazılmaz (satisKuru ataması yalnız satisKaydi.js'te)", () => {
    // İstisnalar: ilk ödeme kurucusuna seçenek olarak geçiş (kayda yazmaz) ve içe aktarmanın var olan temizliği (null).
    const desen = /satisKuru\s*:\s*(?!null\b|clean\.satisKuru\b)\S|\.satisKuru\s*=[^=]/;
    const bulunan = dosyalar.filter(f => desen.test(yorumsuz(oku(f))));
    expect(bulunan.sort()).toEqual(["src/lib/satisKaydi.js"]);
    // satisKuruUygula dokunulmadı: dört ondalık kendi aritmetiğiyle.
    expect(oku("src/lib/satisKaydi.js")).toMatch(/Math\.round\(guncel \* 10000\) \/ 10000/);
  });
  it("AC-28 / AC-34 / AC-27 / C7: yeni eylem izni, veri bölümü ve sunucu alanı yok", () => {
    const sa = oku("electron/serverAuth.cjs");
    expect(sa).toMatch(/payments:\s*\["hesapId"\]/);
    expect(sa).not.toMatch(/tahsilat_kur|kurFarki/);
    expect(oku("src/components/settings/serverPermissionDefs.js")).not.toMatch(/tahsilat_kur|kur_farki/);
    expect(oku("electron/server.cjs")).not.toMatch(/kurFarki/);
  });
  it("Triyaj bulgu 6: üretim kodunda spec numaralı test işareti yok; notlar anlamlı bölüm adı taşır", () => {
    expect(dosyalar.filter(f => /data-0\d{3}\b/.test(oku(f)))).toEqual([]);
    expect(oku("src/lib/karVergiRaporu.js")).toMatch(/data-bolum="doviz-tl"/);
  });
  it("AC-47 / C4: alan adı `kur`, anlamı yorumda, dört nokta", () => {
    const db = oku("electron/db.cjs");
    expect(db).toMatch(/hesapId INTEGER, kur REAL\n\);\nCREATE INDEX IF NOT EXISTS idx_payments_customer/);
    expect(db).toMatch(/PAYMENTS_KUR_COLUMN = \[\["kur", "REAL"\]\]/);
    expect(db).toMatch(/"1 birim = X TL"/);
    expect(db).toMatch(/ensureColumns\(conn, "payments", PAYMENTS_KUR_COLUMN\)/);
    expect(db).toMatch(/INSERT INTO payments \([^)]*hesapId, kur\)/);
    expect(db).toMatch(/const \{ customer_id, note, tahsilEdildi, kartKomisyonu, kur, \.\.\.rest \} = row;/);
  });
  it("AC-53: sürüm notu güncellenmemiş istemcinin kur alanını düşüreceğini söyler", () => {
    const plan = fs.existsSync(path.join(kok, "specs/0169-uygulama-plani.md")) ? oku("specs/0169-uygulama-plani.md") : oku("specs/done/0169-uygulama-plani.md");
    expect(plan).toMatch(/Güncellenmemiş bilgisayarın tahsilat düzenlemesi `kur` alanını düşürür/);
    expect(plan).toMatch(/eksik sayacına düşer/);
  });
});
