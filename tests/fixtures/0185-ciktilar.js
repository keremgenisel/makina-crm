// Spec 0185: yedi çıktı (C2). Müşteri dizisinin nasıl üretildiği dışarıdan verilir (`gorunenFn`); geri kalan zincir App'in kurduğu
// gibidir: çek zenginleştirmesi, çöp süzmesi, ekranların kendi okuma kuralları (Anasayfa `Math.max`, Müşteriler `customerHasAnyDebt`,
// Finans saklı alanın toplamı, aylık rapor, Excel'in iki alacak çıktısı).
import { withoutDeleted, calcKalanBorc, customerHasAnyDebt, parseMoney } from "../../src/lib/utils.js";
import { cekleriUygula } from "../../src/lib/cek.js";
import { hesaplaAylikRapor } from "../../src/lib/aylikRapor.js";
import { finansOzetiHesapla } from "../../src/components/settings/SettingsExport.jsx";

// Spec ÖNCESİ memo'nun gövdesi, `c71fb689` App.jsx'ten birebir (yalnız `appSettings.kdvRates` → `kdvRates`, Karar 22).
export const eskiGorunen = (customers, paymentsCekli, iadeler, kdvRates) => {
    const canliOdemeler = withoutDeleted(paymentsCekli);
    const cekli = new Set(canliOdemeler.filter(p => p._cek).map(p => String(p.customerId)));
    // Spec 0171 R14, Karar 45: iadesi olan makinada kayıtlı kalanBorc iadeden öncesine aittir; borç okuma anında iadeyle.
    const canliIade = withoutDeleted(iadeler);
    const iadeli = iadeliMusteriIdleriYerel(canliIade);
    if (!cekli.size && !iadeli.size) return customers;
    return customers.map(c => (cekli.has(String(c.id)) || iadeli.has(String(c.id))
      ? { ...c, kalanBorc: calcKalanBorc(c, canliOdemeler, kdvRates, iadeli.has(String(c.id)) ? canliIade : null) } : c));
};
// `iadeliMusteriIdleri` bu işte değişmez; kopyanın kütüphaneye bağımlılığı yalnız ad yüzünden yerelde.
import { iadeliMusteriIdleri as iadeliMusteriIdleriYerel } from "../../src/lib/utils.js";

// App'in yeni çağrısının şekli: livePayments (çek zenginleştirilmiş, çöpsüz) ve ham iade dizisi.
export const yeniGorunenCagri = (gorunenMusteriler) => (customers, paymentsCekli, iadeler, kdvRates) =>
  gorunenMusteriler(customers, withoutDeleted(paymentsCekli), iadeler, kdvRates);

export const ciktilar = (v, gorunenFn, ay = "2026-12") => {
  const paymentsCekli = cekleriUygula(v.payments, v.cekler);
  const gorunen = gorunenFn(v.customers, paymentsCekli, v.iadeler, v.kdvRates);
  const musteriler = withoutDeleted(gorunen);
  const payments = withoutDeleted(paymentsCekli);
  const iadeler = withoutDeleted(v.iadeler);
  const anasayfa = musteriler
    .map(c => ({ id: c.id, kalan: Math.max(parseMoney(c.kalanBorc), calcKalanBorc(c, payments, v.kdvRates, iadeler)) }))
    .filter(x => x.kalan > 0);
  const suzgec = musteriler.filter(c => customerHasAnyDebt(c, v.services, v.partSales, v.factoryName, v.yedekParcaSatislar,
    { payments, kdvRates: v.kdvRates, iadeler })).map(c => c.id);
  const finansAlacak = { TRY: 0, USD: 0, EUR: 0 };
  musteriler.forEach(c => { const k = ["USD", "EUR"].includes(c.currency) ? c.currency : "TRY"; finansAlacak[k] += Math.max(parseMoney(c.kalanBorc), 0); });
  const r = hesaplaAylikRapor({ customers: musteriler, services: v.services, partSales: v.partSales, payments, dealers: v.dealers,
    yedekParcaSatislar: v.yedekParcaSatislar, iadeler: v.iadeler }, ay, { kdvRates: v.kdvRates });
  const rapor = { acikBorc: r.acikBorc, alacakDetay: r.alacakDetay, alacakYaslandirma: r.alacakYaslandirma, borcluFirma: r.borcluFirma };
  const excel = {
    finansOzetiAlacak: finansOzetiHesapla({ customers: musteriler, services: v.services, partSales: v.partSales, kdvRates: v.kdvRates, iadeler }).alacak,
    musteriKalanBorc: musteriler.map(c => [c.id, parseMoney(c.kalanBorc)]),
  };
  return { musteriler, anasayfa: { sayi: anasayfa.length, liste: anasayfa }, suzgec, finansAlacak, rapor, excel };
};
