import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Electron'u spawn eden test dosyaları (better-sqlite3 Electron ABI'siyle derli; gerçek sunucu/IPC).
// CI bunları ayrı işte koşturur: VITEST_ELECTRON=skip → hariç, VITEST_ELECTRON=only → yalnız bunlar.
// Değişken yoksa (yerel `npm test`) hepsi birlikte koşar. vitest'in --exclude/pozisyonel süzgeci
// çoklu kullanımda güvenilmez olduğu için ayrım burada, yapılandırmada yapılır.
const ELECTRON_TESTLERI = [
  "tests/db-electron.test.js", "tests/server-security.test.js", "tests/image-optimize.test.js",
  "tests/security-flush.test.js", "tests/setup-admin-lockout.test.js", "tests/bayi-modal-layout.test.js",
  "tests/suzgec-yerlesim.test.js", "tests/gider-tanim-yerlesim.test.js", "tests/form-pencere-yerlesim.test.js",
  "tests/donem-raporu-yerlesim.test.js", "tests/ensure-native.test.js", "tests/calisan-yerlesim.test.js", "tests/maliyet-yerlesim.test.js", "tests/siparis-belge-yerlesim-0158.test.js", "tests/parca-arama-yerlesim-0160.test.js",
  "tests/istemci-sunucu.test.js", "tests/yerlesim-0172.test.js", "tests/yerlesim-0173.test.js",
];
const electronModu = process.env.VITEST_ELECTRON || "";
const testAyari = {
  ...(electronModu === "only" ? { include: ELECTRON_TESTLERI } : {}),
  exclude: ["**/node_modules/**", "**/dist/**", "**/release/**", ...(electronModu === "skip" ? ELECTRON_TESTLERI : [])],
};

export default defineConfig({
  plugins: [react()],
  test: testAyari,
  base: "./", // Electron file:// protokolü için gerekli
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      // Çok sayfalı: ana uygulama + ayrı Faaliyet Haritası penceresi. Yollar kök dizine
      // göre çözülür. import.meta.glob harita chunk'ları iki entry arasında PAYLAŞILIR
      // (kopyalanmaz), harita verisi tek sefer bundle olur.
      input: { main: "index.html", harita: "harita.html", servis: "servis.html" },
    },
  },
});
