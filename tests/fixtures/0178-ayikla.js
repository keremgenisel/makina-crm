// Spec 0178: önceki spec'lerin "yeni içe alma, bölüm, ayar ya da izin eklenmedi" bekçileri (0172, 0173, 0175) bu spec'in
// bilinçli eklemelerini ayıklar: vergi ödemesinin modülleri (okuyucu, plan, ortak ödeme yazıcısı, tür haritası, dönem adı) ve
// ekranın artık andığı var olan bölüm adları (yeni bölüm değil; AC-33 kendi taramasıyla sabitler).
// Spec 0184 ile: fatura tarihinin yaprak modülü (tek yazıcı) aynı listeye eklendi; bilinçli içe almadır (R22/2).
const LIB = new Set(["../../lib/faturaTarihi", "../lib/faturaTarihi", "../../lib/vergiOdemesi", "../../lib/vergiTaksit", "../../lib/formOdemesi", "../../lib/gider", "../../lib/karVergi", "../lib/vergiTaksit", "./vergiTaksit", "./VergiOdemePenceresi"]);
const BOLUM = new Set(["kasaHesaplari", "hesapHareketleri", "giderler", "vergiDonemleri"]);
const IZIN = new Set(["gider_add", "gider_odeme"]); // var olan izinler (C6: düğme ikisini ister)
export const ayikla0178 = (simdi, altin) => Object.fromEntries(Object.entries(simdi).map(([f, k]) => {
  const a = altin?.[f];
  if (!a || !k) return [f, k];
  return [f, { ...k, lib: k.lib.filter(x => a.lib.includes(x) || !LIB.has(x)), bolum: k.bolum.filter(x => a.bolum.includes(x) || !BOLUM.has(x)),
    izin: (k.izin || []).filter(x => (a.izin || []).includes(x) || !IZIN.has(x)) }];
}));
