// Spec 0173: tarih ve ay kutularının gerçek yerleşimi (jsdom yerleşim yapmaz). Kanıt aracının sayfası (scripts/evidence/0009-sayfa)
// ekran ekran yüklenir; her tarih/ay kutusu ölçülür ve aynı kaba geçici olarak konan paylaşılan biçimli metin kutusuyla (`.input`)
// karşılaştırılır. Kullanım: electron yerlesim-0173.cjs <html> [--yaz <altin.json>]
// Altın (`tests/fixtures/0173-genislik-once.json`) spec öncesi koddan `--yaz` ile üretildi: satır içi kutuların genişliği (Karar 35)
// ve istisnaların hesaplanmış görünümü (Karar 34).
const { app, BrowserWindow } = require("electron");
const fs = require("fs");

const html = process.argv.find(a => a.endsWith(".html"));
const yi = process.argv.indexOf("--yaz"), yaz = yi > 0 ? process.argv[yi + 1] : null;
const ai = process.argv.indexOf("--altin"), altinYol = ai > 0 ? process.argv[ai + 1] : null;
const ESIK = 0.5;
let fail = 0;
const check = (name, ok, ek = "") => { console.log((ok ? "PASS" : "FAIL") + "  " + name + (ok || ek === "" ? "" : "  " + ek)); if (!ok) fail++; };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));

// Ekran → ölçülecek kutuların rolü. "satir": satır içinde, genişliği kaptan (R1/2, Karar 35); "alan": form alanı; "istisna": R3/R4.
const EKRANLAR = {
  "musteri-detay-0173-gorusme": "satir", "musteri-formu-0173-odeme-plani": "satir", "ayarlar-guvenlik-gecmisi": "satir",
  "ayarlar-0068-auditlog": "satir", "ayarlar-kdv-0173": "satir", "uretim-formu-0115-tamir": "satir",
  "giderler-0170-gelir-form": "alan", "musteri-detay-0171-iade-form": "alan", "musteri-detay-0171-geri-odeme": "alan",
  "karvergi-0167-yeni": "alan", "rapor-dugmesi-0173": "satir",
  "finans-0173-ozel": "istisna", "evrak-musteri": "istisna",
};
// Yalnız spec sonrası çizilebilen düzenek (Karar 38; ay bileşeninin devre dışı kipi yeni): altında kaydı yok, ayrıca denetlenir.
const EK = ["tarih-ay-0173-devre-disi"];
// CodeQL js/bad-code-sanitization (#56, #57; #47 emsali): betik metnine gömülen değer JSON'la yazılır ve </>, ayraç karakterleri kaçışlanır.
const jsGom = (x) => JSON.stringify(x).replace(/[<>/\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const PROPS = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderTopColor", "borderTopLeftRadius", "fontSize", "backgroundColor", "opacity"];
const OLC = `(() => {
  const P = ${jsGom(PROPS)};
  const st = (e) => { const c = getComputedStyle(e); return Object.fromEntries(P.map(p => [p, c[p]])); };
  const kutular = [...document.querySelectorAll('input[type="date"], input[type="month"], input[type="datetime-local"], input[aria-label="Başlangıç ayı"], input[aria-label="Bitiş ayı"], input[placeholder="2026-01"], input[placeholder="2026-12"], input[aria-label="Devre dışı metin"]')].filter(e => e.getAttribute("aria-label") !== "Devre dışı metin");
  return kutular.map((e, i) => {
    const r = e.getBoundingClientRect();
    const ref = document.createElement("input"); ref.className = "input"; ref.type = "text"; if (e.disabled) ref.disabled = true;
    e.parentElement.insertBefore(ref, e.nextSibling);
    const rr = ref.getBoundingClientRect(), rs = st(ref); ref.remove();
    const satir = e.closest("div[style*='flex']") || e.parentElement;
    return { ad: e.getAttribute("aria-label") || e.title || (e.placeholder ? "ph:" + e.placeholder : "#" + i), tur: e.type, disabled: e.disabled,
      genislik: r.width, yukseklik: r.height, stil: st(e), sinif: e.className, satirStil: e.getAttribute("style") || "",
      ref: { yukseklik: rr.height, stil: rs }, tasma: satir.scrollWidth > satir.clientWidth + 1 };
  });
})()`;

app.commandLine.appendSwitch("hide-scrollbars");
app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { contextIsolation: true } });
  const sonuc = {};
  try {
    for (const ekran of [...Object.keys(EKRANLAR), ...(yaz ? [] : EK)]) {
      await win.loadURL("about:blank");
      await win.loadFile(html, { hash: `ekran=${ekran}&tema=light` });
      for (let i = 0; i < 100; i++) { if (await win.webContents.executeJavaScript("document.body.getAttribute('data-hazir')")) break; await bekle(50); }
      await bekle(300);
      sonuc[ekran] = await win.webContents.executeJavaScript(OLC);
    }
  } catch (e) { console.error(e); fail++; }
  if (yaz) {
    fs.writeFileSync(yaz, JSON.stringify(sonuc, null, 1));
    console.log(JSON.stringify(Object.fromEntries(Object.entries(sonuc).map(([k, v]) => [k, v.map(x => `${x.ad}:${x.tur}:${Math.round(x.genislik)}`)]))));
    console.log("YAZILDI"); app.exit(0); return;
  }
  require("./yerlesim-0173-denetim.cjs")(sonuc, JSON.parse(fs.readFileSync(altinYol, "utf-8")), EKRANLAR, check, ESIK);
  if (fail) { console.log(`${fail} KONTROL BASARISIZ`); app.exit(1); return; }
  console.log("TUM KONTROLLER GECTI");
  app.exit(0);
});
