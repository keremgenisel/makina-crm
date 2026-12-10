// Spec 0172: altı ekranın gerçek yerleşimi (jsdom yerleşim yapmaz). 1280 ve 1024 px pencerede ölçülür.
// AC-7, AC-8, AC-10, AC-12, AC-13, AC-14, AC-17, AC-18, AC-21, AC-23, AC-24, AC-26, AC-35, AC-36, AC-37, AC-38, AC-39.
// Kullanım: electron yerlesim-0172.cjs <html>
const { app, BrowserWindow } = require("electron");

let fail = 0;
const check = (name, ok, ek = "") => { console.log((ok ? "PASS" : "FAIL") + "  " + name + (ok || ek === "" ? "" : "  " + ek)); if (!ok) fail++; };
const ESIK = 0.5; // AC-12: kesirli yerleşimde yarım piksel
const bekle = async (win, js) => { let s = null; for (let i = 0; i < 60 && !s; i++) { s = await win.webContents.executeJavaScript(js); if (!s) await new Promise(r => setTimeout(r, 100)); } return s; };
const yukle = async (win, w, ekran) => { win.setContentSize(w, 900); await win.loadURL("about:blank"); await win.loadFile(process.argv.find(a => a.endsWith(".html")), { hash: ekran }); };
const OLC = {
  firma: `(() => {
    const t = document.querySelector('[data-testid="kimlik-listesi"]'); if (!t) return null;
    const th = [...t.querySelectorAll("thead th")], td = [...t.querySelector('[data-testid="kimlik-satiri"]').children];
    const [b1, b2] = [...t.querySelector('[data-testid="kimlik-islemleri"]').querySelectorAll("button")].map(b => b.getBoundingClientRect());
    const hucre = td[3].getBoundingClientRect();
    return { solFark: th.slice(0, 3).map((h, i) => Math.abs(h.getBoundingClientRect().left - td[i].getBoundingClientRect().left)),
      sutun: th[3].getBoundingClientRect().width, sutunStil: getComputedStyle(th[3]).width, aralik: b2.left - b1.right,
      icinde: b1.left >= hucre.left - ${ESIK} && b2.right <= hucre.right + ${ESIK} };
  })()`,
  gelirtur: `(() => {
    const ekle = document.querySelector('[data-testid="gelir-tur-ekle"] button'); if (!ekle) return null;
    const kutu = document.querySelector('[aria-label="Yeni gelir türü adı"]'), sec = document.querySelector('[aria-label="Yeni gelir türünün kâr zarar satırı"]');
    const [b1, b2] = [...document.querySelector('[data-testid="gelir-tur-islemleri"]').querySelectorAll("button")].map(b => b.getBoundingClientRect());
    return { ekleAlt: ekle.getBoundingClientRect().bottom, kutuAlt: kutu.getBoundingClientRect().bottom, secAlt: sec.getBoundingClientRect().bottom, aralik: b2.left - b1.right };
  })()`,
  izgara: (testId, kontrol) => `(() => {
    const iz = document.querySelector('[data-testid="${testId}"]'); if (!iz) return null;
    const alanlar = [...iz.children].filter(h => h.querySelector("label"));
    const kutular = alanlar.map(h => h.querySelector("input")), etiketler = alanlar.map(h => h.querySelector("label"));
    const o = iz.querySelector('[data-testid="kkeg-onerisi"]');
    return { ust: kutular.map(k => k.getBoundingClientRect().top), etiketKutu: alanlar.map((h, i) => kutular[i].getBoundingClientRect().top - etiketler[i].getBoundingClientRect().bottom), etiket: etiketler.map(e => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size; }), // satır sayısı (ızgara satırı etiketi gerer, kutu yüksekliği ölçüt değil)
      hata: alanlar.map(h => !!h.querySelector('[role="alert"]')), ${kontrol ? `oneri: o ? { top: o.getBoundingClientRect().top, left: o.getBoundingClientRect().left, bosluk: o.getBoundingClientRect().top - kutular[0].getBoundingClientRect().bottom } : null, kutuAlt: Math.max(...kutular.map(k => k.getBoundingClientRect().bottom)), kkegSol: kutular[0].getBoundingClientRect().left,` : ""}
      belgeKayma: document.documentElement.scrollWidth > innerWidth + 1 };
  })()`,
  yogunluk: (kapSecici) => `(() => {
    const kap = ${kapSecici}; if (!kap) return null;
    const ad = [...kap.querySelectorAll('[data-testid="yogunluk-model"]')].find(e => e.textContent.includes("UZUNMODEL")); if (!ad) return null;
    const hucre = ad.parentElement, satir = hucre.parentElement, cubuk = satir.children[1], alt = hucre.querySelector("small");
    const ar = ad.getBoundingClientRect(), cr = cubuk.getBoundingClientRect(), lr = alt.getBoundingClientRect();
    return { kirpik: ad.scrollWidth > ad.clientWidth, elips: getComputedStyle(ad).textOverflow, sag: ar.right, cubukSol: cr.left, hucreGen: hucre.getBoundingClientRect().width,
      altAltinda: lr.top >= ar.bottom - ${ESIK}, altKirpik: alt.scrollWidth > alt.clientWidth, altSag: lr.right, belgeKayma: document.documentElement.scrollWidth > innerWidth + 1 };
  })()`,
  anasayfa: `(() => {
    const ana = document.querySelector("[data-ana]");
    const olc = (id) => { const ad = [...document.querySelectorAll('[data-testid="' + id + '"]')].find(e => e.textContent.startsWith("ÇOK UZUN")); if (!ad) return null;
      const rozet = ad.previousElementSibling, satir = ad.closest("[title]"), r = rozet.getBoundingClientRect();
      return { kirpik: ad.scrollWidth > ad.clientWidth, elips: getComputedStyle(ad).textOverflow, rozetKirpik: rozet.scrollWidth > rozet.clientWidth, rozetGen: r.width,
        sag: ad.getBoundingClientRect().right, satirSag: satir.getBoundingClientRect().right }; };
    const satis = olc("son-satis-ad"), servis = olc("son-servis-ad"); if (!satis || !servis) return null;
    return { satis, servis, anaKayma: ana.scrollWidth > ana.clientWidth + 1, belgeKayma: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
  })()`,
};
// CodeQL js/bad-code-sanitization (#56, #57; #47 emsali): betik metnine gömülen değer JSON'la yazılır ve </>, ayraç karakterleri kaçışlanır.
// Spec 0177 AC-29, AC-30 (Karar 34, 35): dilimin kaldırma düğmesi giriş kutularıyla aynı hizada (dikey merkez), oran kutusundan
// ızgara aralığı (10 px) kadar uzakta; satırda hata metni çıksa da.
const OLC_DILIM = `(() => {
  const s = [...document.querySelectorAll('[data-testid="vergi-dilim"]')]; if (!s.length) return null;
  return s.map(r => { const [k1, k2] = [...r.querySelectorAll("input")].map(i => i.getBoundingClientRect()), b = r.querySelector('[data-testid="vergi-dilim-kaldir"] button').getBoundingClientRect();
    const m = (x) => x.top + x.height / 2;
    return { kutuFark: Math.abs(m(k1) - m(k2)), dugmeFark: Math.abs(m(b) - m(k2)), aralik: b.left - k2.right, hata: !!r.querySelector('[role="alert"]') }; });
})()`;
const jsGom = (x) => JSON.stringify(x).replace(/[<>/\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const tikla = (js) => `(() => { const b = ${js}; if (b) b.click(); return !!b; })()`;
const yaz = (secici, deger) => `(() => { const i = document.querySelector(${jsGom(secici)}); if (!i) return false;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, ${jsGom(deger)}); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { contextIsolation: true } });
  const rozetGen = {};
  try {
    for (const w of [1280, 1024]) {
      // Firma Kimliği (AC-7, AC-35)
      await yukle(win, w, "firma");
      const f = await bekle(win, OLC.firma);
      console.log(JSON.stringify({ w, f }));
      check(`${w} AC-7: ilk üç sütunda başlık ile içeriğin sol kenarı aynı`, f.solFark.every(d => d < ESIK), JSON.stringify(f.solFark));
      check(`${w} AC-7 / AC-35: işlem sütunu 90 px`, f.sutunStil === "90px" || Math.abs(f.sutun - 90) < 1, `${f.sutun} ${f.sutunStil}`);
      check(`${w} AC-35: iki simge düğme arası 6 px`, Math.abs(f.aralik - 6) < ESIK, String(f.aralik));
      check(`${w} AC-35: düğmeler işlem hücresinin içinde`, f.icinde);
      // Gelir Türleri (AC-8, AC-10)
      await yukle(win, w, "gelirtur");
      const g = await bekle(win, OLC.gelirtur);
      console.log(JSON.stringify({ w, g }));
      check(`${w} AC-8: Ekle'nin alt kenarı kutuların alt kenarıyla aynı`, Math.abs(g.ekleAlt - g.kutuAlt) < ESIK && Math.abs(g.ekleAlt - g.secAlt) < ESIK, `${g.ekleAlt} ${g.kutuAlt} ${g.secAlt}`);
      check(`${w} AC-9 / AC-10: düğme çifti arası 6 px`, Math.abs(g.aralik - 6) < ESIK, String(g.aralik));
      // Vergi Ayarları (AC-12, AC-14, AC-37)
      await yukle(win, w, "vergiayar");
      await bekle(win, tikla(`[...document.querySelectorAll("button")].find(b => /tablosunu düzenle/.test(b.getAttribute("aria-label") || ""))`));
      const v = await bekle(win, OLC.izgara("kurum-oranlari"));
      console.log(JSON.stringify({ w, v }));
      check(`${w} AC-14: dördüncü etiket iki satıra sarar, birincisi tek satır`, v.etiket[3] >= 2 && v.etiket[0] === 1, JSON.stringify(v.etiket));
      check(`${w} AC-12: dört kutunun üst kenarı aynı (< 0,5 px)`, Math.max(...v.ust) - Math.min(...v.ust) < ESIK, JSON.stringify(v.ust));
      check(`${w} (triyaj): etiket ile kutu arası Field'in kendi 5 px'i (satır aralığı sıfır)`, v.etiketKutu.every(x => Math.abs(x - 5) < ESIK), JSON.stringify(v.etiketKutu));
      const dl = await bekle(win, OLC_DILIM);
      console.log(JSON.stringify({ w, dl }));
      check(`${w} spec 0177 AC-30: kaldırma düğmesi her dilimde kutularla aynı hizada (< 0,5 px)`, !!dl && dl.every(x => x.dugmeFark < ESIK && x.kutuFark < ESIK), JSON.stringify(dl));
      check(`${w} spec 0177 AC-29: düğme ile oran kutusu arası ızgara aralığı (10 px)`, !!dl && dl.every(x => Math.abs(x.aralik - 10) < ESIK), JSON.stringify(dl?.map(x => x.aralik)));
      await win.webContents.executeJavaScript(`(() => { const i = document.querySelectorAll('[data-testid="vergi-dilim"]')[0].querySelectorAll("input")[1]; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "abc"); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
      await win.webContents.executeJavaScript(tikla(`[...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Kaydet")`));
      const dh = await bekle(win, `(() => { const r = ${OLC_DILIM}; return r && r[0].hata ? r : null; })()`);
      console.log(JSON.stringify({ w, dh }));
      check(`${w} spec 0177 AC-30: oran kutusunda hata metni varken düğme ve kutular aynı hizada`, !!dh && dh[0].dugmeFark < ESIK && dh[0].kutuFark < ESIK, JSON.stringify(dh?.[0]));
      await win.webContents.executeJavaScript(`(() => { const i = document.querySelectorAll('[data-testid="vergi-dilim"]')[0].querySelectorAll("input")[1]; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "15"); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
      await win.webContents.executeJavaScript(yaz('[data-testid="kurum-oranlari"] input', "abc"));
      await win.webContents.executeJavaScript(tikla(`[...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Kaydet")`));
      const vh = await bekle(win, `(() => { const r = ${OLC.izgara("kurum-oranlari")}; return r && r.hata.some(Boolean) ? r : null; })()`);
      console.log(JSON.stringify({ w, vh }));
      check(`${w} AC-37: Vergi Ayarları'nda bir alanda hata varken`, !!vh && vh.hata.filter(Boolean).length === 1, JSON.stringify(vh?.hata));
      check(`${w} AC-37: hata varken dört kutunun üst kenarı aynı`, !!vh && Math.max(...vh.ust) - Math.min(...vh.ust) < ESIK, JSON.stringify(vh?.ust));
      // Kâr ve Vergi (AC-13, AC-14, AC-36, AC-37)
      await yukle(win, w, "karvergi");
      const k = await bekle(win, OLC.izgara("mali-duzeltmeler", true));
      console.log(JSON.stringify({ w, k }));
      check(`${w} AC-14: KKEG etiketi iki satıra sarar, ötekiler tek satır`, k.etiket[0] >= 2 && k.etiket[1] === 1, JSON.stringify(k.etiket));
      check(`${w} AC-13: dört kutunun üst kenarı aynı`, Math.max(...k.ust) - Math.min(...k.ust) < ESIK, JSON.stringify(k.ust));
      check(`${w} AC-36: KKEG önerisi kutuların altında, KKEG sütununda`, !!k.oneri && k.oneri.top >= k.kutuAlt - ESIK && Math.abs(k.oneri.left - k.kkegSol) < 1, JSON.stringify(k.oneri));
      check(`${w} AC-36 (Karar 42): öneri ile KKEG kutusu arası 6 px`, !!k.oneri && Math.abs(k.oneri.bosluk - 6) < ESIK, String(k.oneri?.bosluk));
      check(`${w} (triyaj): Kâr ve Vergi'de etiket ile kutu arası 5 px`, k.etiketKutu.every(x => Math.abs(x - 5) < ESIK), JSON.stringify(k.etiketKutu));
      await yukle(win, w, "karvergiHata");
      const kh = await bekle(win, OLC.izgara("mali-duzeltmeler", true));
      check(`${w} AC-37: Kâr ve Vergi'de bir alanda (istisna) hata varken`, kh.hata.filter(Boolean).length === 1 && !kh.hata[0], JSON.stringify(kh.hata));
      check(`${w} AC-36 (Karar 42): öteki sütunda hata varken de öneri ile KKEG kutusu arası aynı`, !!kh.oneri && Math.abs(kh.oneri.bosluk - k.oneri.bosluk) < ESIK, `${kh.oneri?.bosluk} ≠ ${k.oneri?.bosluk}`);
      check(`${w} AC-37: hata varken dört kutunun üst kenarı aynı`, Math.max(...kh.ust) - Math.min(...kh.ust) < ESIK, JSON.stringify(kh.ust));
      // Spec 0181 (2026-12-11): taksit satırında önerilen vadenin ibaresi satırın öteki hücrelerini kaydırmaz; vade kutusu, tutar
      // kutusu, sıra metni ve Öde düğmesi aynı dikey merkezde; ibare vade kutusunun altında ve satırın içinde.
      for (const ekr of ["karvergiOneri", "karvergiKarisik"]) {
        await yukle(win, w, ekr);
        const ts = await bekle(win, `(() => { const r = [...document.querySelectorAll('[data-testid="taksit-satiri"]')]; if (r.length < 2) return null;
          const m = (e) => { const x = e.getBoundingClientRect(); return x.top + x.height / 2; };
          return r.map(tr => { const td = [...tr.children]; const vade = td[1].querySelector("input"), tutar = td[2].querySelector("input"), ode = tr.querySelector("button");
            const rg = document.createRange(); rg.selectNodeContents(td[0]); const sira = rg.getBoundingClientRect();
            const ib = tr.querySelector('[data-testid="vade-onerisi"]'), ibr = ib && ib.getBoundingClientRect(), trr = tr.getBoundingClientRect();
            return { oneri: !!ib, vade: m(vade), tutar: m(tutar), sira: sira.top + sira.height / 2, ode: ode ? m(ode) : null,
              ibAltta: ib ? ibr.top >= vade.getBoundingClientRect().bottom - ${ESIK} && ibr.bottom <= trr.bottom + ${ESIK} : true };
          }); })()`);
        console.log(JSON.stringify({ w, ekr, ts }));
        check(`${w} spec 0181 (${ekr}): öneri ibareli satır var`, !!ts && ts.some(x => x.oneri), JSON.stringify(ts));
        for (const [i, x] of (ts || []).entries()) {
          check(`${w} spec 0181 (${ekr}) ${i + 1}. satır: tutar kutusu vade kutusuyla aynı hizada (< 0,5 px)`, Math.abs(x.tutar - x.vade) < ESIK, `${x.vade} ${x.tutar}`);
          check(`${w} spec 0181 (${ekr}) ${i + 1}. satır: sıra metni ve Öde düğmesi kutularla aynı hizada (< 1 px)`, Math.abs(x.sira - x.vade) < 1 && (x.ode == null || Math.abs(x.ode - x.vade) < 1), JSON.stringify(x));
          check(`${w} spec 0181 (${ekr}) ${i + 1}. satır: ibare vade kutusunun altında, satırın içinde`, x.ibAltta, JSON.stringify(x));
        }
      }
      // Spec 0176 AC-18: Kâr ve Vergi'nin dönem başlığında düğmeler arası 6 px (yapı taşının eylem sınıfı).
      const ke = await bekle(win, `(() => { const k = document.querySelector('[data-testid="donem-eylemleri"]'); if (!k) return null;
        const b = [...k.querySelectorAll("button")].map(x => x.getBoundingClientRect()); return b.slice(1).map((x, i) => x.left - b[i].right); })()`);
      check(`${w} spec 0176 AC-18: Kâr ve Vergi dönem başlığında düğme arası 6 px`, !!ke && ke.length >= 2 && ke.every(x => Math.abs(x - 6) < ESIK), JSON.stringify(ke));
      // Spec 0176 AC-11, AC-27: Diğer Gelirler listesinde düzenle ile sil arası 6 px, işlem sütunu 90 px.
      await yukle(win, w, "digergelir");
      const dg = await bekle(win, `(() => { const k = document.querySelector('[data-testid="gelir-islemleri"]'); if (!k) return null;
        const [b1, b2] = [...k.querySelectorAll("button")].map(x => x.getBoundingClientRect()); const th = [...document.querySelectorAll("thead th")].at(-1).getBoundingClientRect();
        const thEl = [...document.querySelectorAll("thead th")].at(-1);
        return { aralik: b2.left - b1.right, sutun: th.width, sutunStil: getComputedStyle(thEl).width, icinde: b1.left >= th.left - ${ESIK} && b2.right <= th.right + ${ESIK} }; })()`);
      console.log(JSON.stringify({ w, dg }));
      check(`${w} spec 0176 AC-11: Diğer Gelirler düğme arası 6 px`, !!dg && Math.abs(dg.aralik - 6) < ESIK, JSON.stringify(dg));
      check(`${w} spec 0176 AC-27: Diğer Gelirler işlem sütunu 90 px (Firma Kimliği ölçütü: içerik genişliği) ve düğmeler sütunun içinde`, !!dg && (dg.sutunStil === "90px" || Math.abs(dg.sutun - 90) < 1) && dg.icinde, JSON.stringify(dg));
      // Analiz (AC-17, AC-18, AC-21, AC-22, AC-39)
      await yukle(win, w, "analiz");
      const a = await bekle(win, OLC.yogunluk(`[...document.querySelectorAll("section")].find(s => s.textContent.includes("Model Servis Yoğunluğu"))`));
      await win.webContents.executeJavaScript(tikla(`[...[...document.querySelectorAll("section")].find(s => s.textContent.includes("Model Servis Yoğunluğu")).querySelectorAll("button")].find(b => b.textContent.includes("Tümünü göster"))`));
      const ap = await bekle(win, OLC.yogunluk(`document.querySelector(".modal-backdrop")`));
      console.log(JSON.stringify({ w, a, ap }));
      for (const [ad, r] of [["kutu", a], ["pencere", ap]]) {
        if (!r) { check(`${w} ${ad}: ölçüldü`, false); continue; }
        check(`${w} AC-17 (${ad}): ad çubuğun alanına taşmaz`, r.sag <= r.cubukSol + ESIK, `${r.sag} > ${r.cubukSol}`);
        check(`${w} AC-18 (${ad}): ad kırpılır (scrollWidth > clientWidth) ve üç nokta`, r.kirpik && r.elips === "ellipsis", `${r.kirpik} ${r.elips}`);
        check(`${w} AC-22 (${ad}): ad sütunu 90 px`, Math.abs(r.hucreGen - 90) < 1, String(r.hucreGen));
        check(`${w} AC-39 (${ad}): alt satır adın altında, kırpılmaz ve sütunda kalır`, r.altAltinda && !r.altKirpik && r.altSag <= r.cubukSol + ESIK);
        check(`${w} (${ad}): belge yatay taşmaz`, !r.belgeKayma);
      }
      // Anasayfa (AC-23, AC-24, AC-26, AC-38)
      await yukle(win, w, "anasayfa");
      const d = await bekle(win, OLC.anasayfa);
      console.log(JSON.stringify({ w, d }));
      check(`${w} AC-23: ana alan ve belge yatay kaymaz`, !d.anaKayma && !d.belgeKayma, JSON.stringify(d));
      for (const [ad, r] of [["Son Satışlar", d.satis], ["Son Servis Talepleri", d.servis]]) {
        check(`${w} AC-24 / AC-38 (${ad}): ad kırpılır ve üç nokta`, r.kirpik && r.elips === "ellipsis", `${r.kirpik} ${r.elips}`);
        check(`${w} AC-16 / AC-38 (${ad}): ad satırın içinde kalır`, r.sag <= r.satirSag + ESIK, `${r.sag} ${r.satirSag}`);
        check(`${w} AC-26 (${ad}): rozet kırpılmaz`, !r.rozetKirpik);
        (rozetGen[ad] ||= []).push(r.rozetGen);
      }
    }
    for (const [ad, l] of Object.entries(rozetGen)) check(`AC-26 (${ad}): rozet iki genişlikte aynı boyutta`, Math.abs(l[0] - l[1]) < ESIK, JSON.stringify(l));
  } catch (e) { console.error(e); fail++; }
  if (fail) { console.log(`${fail} KONTROL BASARISIZ`); app.exit(1); return; }
  console.log("TUM KONTROLLER GECTI");
  app.exit(0);
});
