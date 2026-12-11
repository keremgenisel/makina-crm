// Spec 0173: yerlesim-0173.cjs ölçümlerinin denetimi (AC-2, AC-4, AC-5, AC-6, AC-9, AC-20, AC-28, AC-31, AC-32).
// `sonuc`: ekran → kutu ölçümleri; `altin`: spec öncesi ölçüm (tests/fixtures/0173-genislik-once.json).
const STIL = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderTopColor", "borderTopLeftRadius", "fontSize", "backgroundColor", "opacity"];
const ISTISNA_AD = new Set(["Dönem ayı"]); // Giderler başlığının dönem ayı (R4), Diğer Gelirler ekranında görünür
module.exports = (sonuc, altin, EKRANLAR, check, ESIK) => {
  const ayni = (a, b) => STIL.filter(p => a[p] !== b[p]);
  for (const [ekran, rol] of Object.entries(EKRANLAR)) {
    const l = sonuc[ekran] || [], o = altin[ekran] || [];
    // Spec 0184 ile (R21): faturalı satış formlarına "Fatura Tarihi" kutusu geldi. Altında olmayan bu kutu sayıdan ve konum
    // eşlemesinden ayrılır (genişlik kıyası yalnız spec öncesi kutulara); yükseklik ve biçim denetimi ona da uygulanır.
    const YENI_KUTU = new Set(["Fatura Tarihi"]);
    const eski = l.filter(x => !YENI_KUTU.has(x.ad));
    check(`${ekran}: kutular ölçüldü`, l.length > 0 && (rol === "alan" || eski.length === o.length), `${eski.length} / ${o.length}`);
    l.forEach((x) => {
      const i = eski.indexOf(x);
      const ad = `${ekran} ${x.ad}`;
      const istisna = rol === "istisna" || ISTISNA_AD.has(x.ad);
      if (istisna) { // AC-9: bugünkü görünüm aynen. Hesaplanmış biçim altınla birebir ve sınıfsız; genişlik ve yükseklik karşılaştırılmaz:
        // istisnaların boyu içerikten ya da yazı tipinden türer ve altın macOS'ta ölçüldü, CI Linux'ta yazı tipi farklı (piksel eşitliği kanıt
        // raporunda 0 fark olarak durur).
        const e = o[i];
        check(`AC-9 ${ad}: istisna görünümü spec öncesiyle aynı`, !!e && !ayni(x.stil, e.stil).length && x.sinif === "", JSON.stringify(e && ayni(x.stil, e.stil)));
        return;
      }
      // AC-2, AC-4, AC-5, AC-10, AC-20: aynı kaba konan paylaşılan biçimli metin kutusuyla eşit; AC-6: devre dışıda referans da devre dışı.
      check(`AC-2 ${ad}: metin kutusuyla aynı yükseklik (< 0,5 px)`, Math.abs(x.yukseklik - x.ref.yukseklik) < ESIK, `${x.yukseklik} ≠ ${x.ref.yukseklik}`);
      check(`AC-2 ${ad}: kenarlık, köşe, yazı, dolgu, zemin${x.disabled ? ", saydamlık (AC-6)" : ""} eşit`, !ayni(x.stil, x.ref.stil).length, JSON.stringify(ayni(x.stil, x.ref.stil)));
      check(`AC-1 ${ad}: paylaşılan sınıf`, x.sinif === "input", x.sinif);
      if (x.disabled) check(`AC-6 ${ad}: devre dışı saydamlık 0,6 kuraldan`, x.stil.opacity === "0.6", x.stil.opacity);
      if (rol === "satir" && i >= 0) { // AC-28, Karar 35: genişlik spec öncesiyle aynı (saran kaptan), satır taşması kötüleşmedi
        const e = o[i];
        check(`AC-28 ${ad}: genişlik spec öncesiyle aynı`, !!e && Math.abs(x.genislik - e.genislik) < 1, `${x.genislik} ≠ ${e?.genislik}`);
        check(`AC-28 ${ad}: satır taşması kötüleşmedi`, !x.tasma || !!e?.tasma);
        check(`AC-28 ${ad}: kutuda satır içi genişlik yok`, !/width/.test(x.satirStil), x.satirStil);
      }
    });
  }
  for (const x of (sonuc["uretim-formu-0115-tamir"] || [])) // AC-32
    check(`AC-32 üretim formu ${x.ad}: kenarlık 1 px, köşe 8 px`, x.stil.borderTopWidth === "1px" && x.stil.borderTopLeftRadius === "8px", `${x.stil.borderTopWidth} ${x.stil.borderTopLeftRadius}`);
  const dd = sonuc["tarih-ay-0173-devre-disi"] || []; // AC-31, Karar 38
  const ay = dd.find(x => x.ad === "Devre dışı ay"), tarih = dd.find(x => x.ad === "Devre dışı tarih");
  check("AC-31: devre dışı ay ve tarih kutusu ölçüldü", !!ay && !!tarih && ay.disabled && tarih.disabled);
  if (ay && tarih) {
    check("AC-31: devre dışı ay kutusu devre dışı tarih kutusuyla aynı görünür", !ayni(ay.stil, tarih.stil).length && Math.abs(ay.yukseklik - tarih.yukseklik) < ESIK, JSON.stringify(ayni(ay.stil, tarih.stil)));
    check("AC-6 / AC-31: ikisi de devre dışı metin kutusuyla aynı", !ayni(ay.stil, ay.ref.stil).length && !ayni(tarih.stil, tarih.ref.stil).length);
  }
};
