// Spec 0165 Karar 2: müşteri listesine ikinci süzgeç çubuğu (satış tipi) eklendi. Ekran metni kıyasları (0079, 0095, 0115, 0164)
// spec öncesi altınla karşılaştırırken bu çubuğu DOM kopyasından ayıklar; öteki her metin birebir karşılaştırılmaya devam eder.
// Sayaç, ayıklamanın gerçekten iş yaptığını iddia etmek içindir. Dönen öğe bir kopyadır (React'in DOM'una dokunulmaz).
let sayac = 0;
export const ayiklanan0165 = () => sayac;
export const tipCubuguAyikla = (el) => {
  const kopya = el.cloneNode(true);
  const bul = kopya.querySelectorAll('[role="group"][aria-label="Satış tipi süzgeci"]');
  sayac += bul.length;
  bul.forEach(e => e.remove());
  return kopya;
};
