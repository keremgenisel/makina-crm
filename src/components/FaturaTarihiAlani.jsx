// Spec 0184 R21–R23/2: dört satış formunun ortak "Fatura Tarihi" alanı. Yalnız faturalı satış tipinde çizilir (kapı tek yerden,
// `faturaTarihiAcikMi`); boş bırakılabilir. Geçersiz ya da gelecekteki gün alanın altında yazılır ve kaydı engeller (formun kayıt
// düğmesi aynı denetimi `faturaTarihiFormHatasi` ile çağırır). Ay atlayan fatura iki yönde ayrı metinle, engellemeden uyarılır.
import { Field, DateInput } from "./ui";
import { HataMetni, Ipucu, UyariSeridi } from "./tasarim";
import { yerelBugun } from "../lib/utils";
import { FATURA_TARIHI_ALANI, FATURA_TARIHI_ETIKETI, FATURA_TARIHI_IPUCU, faturaTarihiAcikMi, faturaTarihiDogrula, faturaAyUyarisi } from "../lib/faturaTarihi";

export const FaturaTarihiAlani = ({ form, setForm, olayTarihi, kapiKaydi = form }) => {
  if (!faturaTarihiAcikMi(kapiKaydi)) return null;
  const deger = form?.[FATURA_TARIHI_ALANI] || "";
  const hata = faturaTarihiDogrula(deger, yerelBugun());
  const uyari = hata ? null : faturaAyUyarisi(olayTarihi, deger);
  return (
    <div data-testid="fatura-tarihi-alani">
      <Field label={FATURA_TARIHI_ETIKETI}>
        <DateInput aria-label={FATURA_TARIHI_ETIKETI} value={deger} max={yerelBugun()} onChange={e => setForm(p => ({ ...p, [FATURA_TARIHI_ALANI]: e.target.value }))} />
        <HataMetni>{hata}</HataMetni>
        <Ipucu>{FATURA_TARIHI_IPUCU}</Ipucu>
      </Field>
      {uyari && <div style={{ marginBottom: 10 }}><UyariSeridi aile="uyari" testId="fatura-tarihi-uyari">{uyari}</UyariSeridi></div>}
    </div>
  );
};
