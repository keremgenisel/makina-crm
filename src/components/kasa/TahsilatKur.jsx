// Spec 0169: tahsilatın kur alanı. İki parça: yeni tahsilat ve ilk ödeme satırlarının alanı (`OdemeSatiriKur`, PaymentRowsEditor'ın
// `satirEki` yuvasına verilir, 0063 deseni) ve tek tahsilatın düzenleme formundaki alan (`TahsilatKurAlani`). Kararlar saf modülde
// (`lib/kurFarki.js`); bileşen yalnız gösterir. Kur önerisi yalnız yeni satırda kendiliğinden gelir (R2); düzenleme formu hiçbir
// zaman kendiliğinden doldurmaz, öneriyi düğmeyle sunar (R4, Karar 34). TL tahsilatta alan çizilmez (R5).
import { useEffect } from "react";
import { Field, Input, Btn } from "../ui";
import { Ipucu, HataMetni } from "../tasarim";
import { dovizMi, ONERI_BUGUN_IBARESI } from "../../lib/doviz";
import { yerelBugun } from "../../lib/utils";
import {
  kurAlanEtiketi, CEK_KUR_IPUCU, KART_KUR_IPUCU, KART_TABAN_IBARESI, KUR_BOS_IPUCU, BUGUN_KURU_IBARESI, GUNUN_KURU_DUGMESI,
  SATIR_KUR_KAYNAK, satirKurOnerisi, tahsilatKurOnerisi, kurMetinOf, satirKurHatasi, tahsilatKurSapmasi,
} from "../../lib/kurFarki";

const ibareler = (yontem, gun) => [
  yontem === "Kredi Kartı" ? KART_KUR_IPUCU : null,
  yontem === "Kredi Kartı" ? KART_TABAN_IBARESI : null,
  gun && gun !== yerelBugun() ? ONERI_BUGUN_IBARESI : null,
].filter(Boolean);

// Yeni satırın kur alanı. `oneriKur` verilirse (ilk ödeme: kaydın satış kurunun önizlemesi, Karar 36) öneri odur.
// Günün kuru `gununKurlari` ({ usd, eur }), çevrimdışılık `kurAlinamadi`. `onChange(i, yama)` çağıranın İŞLEVSEL güncelleyicisiyle yazmalıdır (aynı anda öneri alan satırlar birbirini ezmesin, 0063).
export const OdemeSatiriKur = ({ satir, i, currency, gununKurlari: rates = null, kurAlinamadi: ratesErr = false, tarih, oneriKur = null, onChange }) => {
  const pb = currency || "TRY";
  const doviz = dovizMi(pb);
  const yontem = satir?.yontem || "Nakit";
  const oneri = oneriKur != null && yontem !== "Çek"
    ? { deger: Number(oneriKur) > 0 ? Number(oneriKur) : null, neden: null }
    : satirKurOnerisi(yontem, pb, rates, ratesErr);
  const oneriMetni = oneri.deger > 0 ? kurMetinOf(oneri.deger) : "";
  const kaynak = satir?._kurKaynak;
  // Önerinin bağlamı: para birimi ve çek olup olmaması. Öneri yalnız bu bağlam değişince yenilenir; günün kurunun saatlik tazelenmesi
  // dolmuş öneriyi değiştirmez (triyaj bulgu 1: önizleme o an gördüğünü tutar, ilk ödemenin kaydı yine satış kurunu yazar, Karar 36).
  const anahtar = `${pb}|${yontem === "Çek" ? "cek" : "diger"}`;
  useEffect(() => {
    if (!doviz || !satir) return;
    const yaz = (yama) => onChange(i, yama);
    if (satir.kur === undefined) {
      // Taze satır (kur hiç yazılmadı): öneri varsa yazılır; çevrimdışıyken kur sonra gelirse o zaman dolar.
      if (oneriMetni) yaz({ kur: oneriMetni, _kurKaynak: SATIR_KUR_KAYNAK.ONERI, _kurOneriAnahtari: anahtar });
    } else if (kaynak === SATIR_KUR_KAYNAK.ONERI && satir._kurOneriAnahtari !== anahtar) {
      // Dokunulmamış öneri ve bağlam değişti: yeni öneri; çekte öneri silinir (Karar 33).
      yaz(oneriMetni ? { kur: oneriMetni, _kurKaynak: SATIR_KUR_KAYNAK.ONERI, _kurOneriAnahtari: anahtar }
        : { kur: undefined, _kurKaynak: undefined, _kurOneriAnahtari: undefined });
    }
  }, [doviz, oneriMetni, satir?.kur, kaynak, satir?._kurOneriAnahtari, anahtar, i]); // onChange ve satir bilerek dışarıda: değer alanları yeterli
  if (!doviz || !satir) return null;
  const hata = satirKurHatasi(satir.kur, pb);
  const sapma = hata ? null : tahsilatKurSapmasi(satir.kur, pb, rates);
  return (
    <div style={{ marginTop: 6 }} data-testid={`odeme-satiri-kur-${i + 1}`}>
      <Field label={kurAlanEtiketi(pb)}>
        <Input aria-label={`Tahsilat kuru ${i + 1}`} value={satir.kur ?? ""} placeholder={yontem === "Çek" ? "Tahsil günü girilir" : "Örnek: 41,25"}
          onChange={e => onChange(i, { kur: e.target.value, _kurKaynak: SATIR_KUR_KAYNAK.ELLE })} />
      </Field>
      <HataMetni>{hata}</HataMetni>
      {sapma && <div role="status" data-testid="kur-sapma" style={{ fontSize: 11.5, color: "var(--amb800, #92400e)", marginTop: 4 }}>{sapma}</div>}
      {yontem === "Çek" ? <Ipucu>{CEK_KUR_IPUCU}</Ipucu> : <>
        {oneri.neden && <Ipucu>{oneri.neden}</Ipucu>}
        {kaynak === SATIR_KUR_KAYNAK.ONERI && oneriKur == null && oneriMetni && satir.kur === oneriMetni && ibareler(yontem, tarih).length === 0 && <Ipucu>{BUGUN_KURU_IBARESI}</Ipucu>}
        {ibareler(yontem, tarih).map(t => <Ipucu key={t}>{t}</Ipucu>)}
        {!satir.kur && !oneri.neden && <Ipucu>{KUR_BOS_IPUCU}</Ipucu>}
      </>}
    </div>
  );
};

// Tek tahsilatın düzenleme formundaki alan (R4, AC-44, Karar 33–34): kayıtlı kur gösterilir, öneri yalnız düğmeyle yazılır.
// `cekGelirTarihi` çekin tahsil günü (tahsil edilmemiş çekte boş).
export const TahsilatKurAlani = ({ value, onChange, currency, gununKurlari: rates = null, kurAlinamadi: ratesErr = false, yontem = "Nakit", tarih, cekGelirTarihi = null }) => {
  const pb = currency || "TRY";
  if (!dovizMi(pb)) return null;
  const oneri = tahsilatKurOnerisi(pb, rates, ratesErr);
  const hata = satirKurHatasi(value, pb);
  const sapma = hata ? null : tahsilatKurSapmasi(value, pb, rates);
  const cekBekliyor = yontem === "Çek" && !cekGelirTarihi;
  const hedefGun = yontem === "Çek" ? cekGelirTarihi : tarih;
  return (
    <div data-testid="tahsilat-kur-alani" style={{ marginBottom: 14 }}>
      <Field label={kurAlanEtiketi(pb)}>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Input aria-label="Tahsilat kuru" value={value ?? ""} placeholder="Örnek: 41,25" onChange={e => onChange(e.target.value)} />
          {oneri.deger > 0 && !cekBekliyor && (
            <Btn small variant="ghost" aria-label={GUNUN_KURU_DUGMESI} onClick={() => onChange(kurMetinOf(oneri.deger))}>{GUNUN_KURU_DUGMESI} ({kurMetinOf(oneri.deger)})</Btn>
          )}
        </div>
      </Field>
      <HataMetni>{hata}</HataMetni>
      {sapma && <div role="status" data-testid="kur-sapma" style={{ fontSize: 11.5, color: "var(--amb800, #92400e)", marginTop: 4 }}>{sapma}</div>}
      {cekBekliyor ? <Ipucu>{CEK_KUR_IPUCU}</Ipucu> : <>
        {oneri.neden && <Ipucu>{oneri.neden}</Ipucu>}
        {oneri.deger > 0 && <Ipucu>{hedefGun && hedefGun !== yerelBugun() ? ONERI_BUGUN_IBARESI : BUGUN_KURU_IBARESI}</Ipucu>}
        {yontem === "Kredi Kartı" && <><Ipucu>{KART_KUR_IPUCU}</Ipucu><Ipucu>{KART_TABAN_IBARESI}</Ipucu></>}
        {!value && <Ipucu>{KUR_BOS_IPUCU}</Ipucu>}
      </>}
    </div>
  );
};
