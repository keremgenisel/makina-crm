// Spec 0181 C8 (AC-48): eski kıyasların altınları yenilenmez; bu işin bilinçli değişikliği (taksit sayısı önerisi ve vade önerisi)
// iki taraftan düşülür. Dönem hesabının `taksit` nesnesi toplam tutar, elle işareti ve hata metnine indirgenir: vergi, mahsup ve
// ödenecek tutar karşılaştırmada aynen kalır. Yapı derinliğine yürünür (rapor nesneleri dönem hesabını iç içe taşır).
const indirge = (t) => ({ hata: t.hata ?? null, elle: !!t.elle, toplamK: (t.taksitler || []).reduce((a, x) => a + (x.tutarK || 0), 0) });
const yuru = (v) => {
  if (Array.isArray(v)) return v.map(yuru);
  if (!v || typeof v !== "object") return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "taksit" && x && typeof x === "object" && Array.isArray(x.taksitler) ? indirge(x) : yuru(x)]));
};
export const ayikla0181 = (o) => yuru(JSON.parse(JSON.stringify(o ?? null)));
// Kâr ve Vergi çıktısının "Ödeme planı" tablosu (karVergiRaporu.js) taksit sayısını ve vadeyi basar; çıktı kıyaslarında başlığıyla
// birlikte iki taraftan düşülür (0170 ve 0171 kıyasları; spec'in saydığı altı altının dışında, uygulamada bulundu).
export const ayikla0181Html = (html) => String(html ?? "").replace(/<div style="[^"]*">Ödeme planı<\/div><table>[\s\S]*?<\/table>/g, "");
