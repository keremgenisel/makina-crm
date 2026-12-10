# 0179 uygulama planı — Malzeme Listesinden Aktar kalkar

Spec: `specs/done/0179-malzeme-listesinden-aktar-kalkar.md` (revizyon 3, plan turu Karar 16–21). Ölçümler `a450e419` üzerinde.

## 1. Dosyalar

**Silinir:** `src/components/settings/SettingsMalzemeAktar.jsx`, `src/lib/malzemeListesiAktarma.js`, `tests/malzeme-aktarma-0139.test.js`, `tests/ui/malzeme-aktarma-0139.test.jsx`, `tests/ui/malzeme-aktarma-0139-app.test.jsx`, `tests/fixtures/0139-kaynak.js`, `scripts/olc/0139-kaynak-kiyas.mjs`. `0139-veri.js` ve `0139-ayikla.js` kalır (A parçası).

**Değişir:**
- `src/components/Settings.jsx`: iki içe alma, Veri Yönetimi'nin son girişi, panel dalı ve yorumu, `kilitliIse` bağı (tek değişiklikte; imza aynı).
- `src/lib/kilitAlanlari.js`: `AYAR_KILITLI.malzemeaktar` ve `AYAR_PANEL_DOSYALARI` girdisi.
- `scripts/evidence/0009-sayfa.jsx`: iki içe alma, `AktarEkrani`, `SAYFALAR_EKSIK_0139`, beş `veri-0139-*` ekranı.
- `tests/urun-agaci-0087.test.js` (liste girdisi, iki iddia), `tests/siparis-0142.test.js` (sözlük anahtarı), `tests/kit-yetim-0163.test.js` (iddia); gerekçe yorumları "spec 0179 ile".
- `docs/evidence/kanit-eslemesi.json`: araç anahtarı ve `Settings.jsx`'teki `veri-0139-aktar-bos` kaydı çıkar; 0179 raporuna yeni kayıtlar eklenir.
- Kapanışta `CLAUDE.md` (0139 bölümü), `specs/README.md` (yalnız index).

**Yeni:** `tests/malzeme-aktar-kalkar-0179.test.js` (taramalar), `tests/ui/malzeme-aktar-kalkar-0179.test.jsx` (gerçek Ayarlar).

## 2. Sıra

1. Kanıt tabanı (kaynak spec öncesindeyken; aynı dizin).
2. Kaynak tek adımda (Settings + kilit listeleri + iki dosya); ara durum derlenmez.
3. Testler: silinenler, üç atıf, yeni taramalar ve ekran testi.
4. Kanıt aracı ve ölçüm betiği.
5. Kanıt: sonraki çekim, rapor, JPEG, eşleme.
6. Tam takım, Electron, lint.

## 3. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 21 | `ui/malzeme-aktar-kalkar-0179`: Veri Yönetimi'nde altı giriş ve sırası | jsdom |
| 2, 3, 8, 9 | `malzeme-aktar-kalkar-0179`: yedi dosya yok, A parçasının iki fikstürü var | node |
| 4 | ad taraması (dört ad, Karar 18 kapsamı) | node |
| 5 | `kilit-alanlari` + iki listede `malzemeaktar` yok | node |
| 6 | kanıt aracı taraması | node |
| 7 | `tasarim-kaynak` tam küme eşitliği + eşlemede anahtar ve ekran yok | node |
| 10 | `urun-agaci-0087`, `siparis-0142`, `kit-yetim-0163` | node |
| 11, 25 | içe alma taraması; yedi ad tanımlı ve tüketicili | node |
| 12 | 0132, 0135, 0157, 0158, 0163 kıyasları dokunulmadan | node / jsdom |
| 13 | parça kartı ve model kartı kaydı gövdesi | jsdom |
| 14, 15 | bölüm listeleri ve göç taraması | node |
| 16, 17 | `fire-kg-0139`, `ui/fire-kg-0139` | node / jsdom |
| 18 | `parca-aktarma-0087` | node |
| 19, 20 | `ui/parca-maliyeti-0087` | jsdom |
| 22 | lint 0 hata + `Settings.jsx`'te `kilitliIse` yok, `baskasiKilitli` var | node |
| 23, 24 | kanıt raporu ve eşleme (`kanit-eslemesi`, `tasarim-kaynak`) | node + Electron kanıt aracı |

## 4. Sürüm notu

Ayarlar › Veri Yönetimi'ndeki "Malzeme Listesinden Aktar" aracı kaldırıldı. Daha önce bu araçla aktarılan parçalar, model kitleri ve malzeme bağları olduğu gibi duruyor; parçaları Excel ile içe aktarma (Ayarlar › Veri Yönetimi › İçe Aktar) değişmedi. İşlem Geçmişi'nde bu araçla yapılmış eski aktarma kayıtlarının türü ham anahtarla (`parca_tanimi`) görünür.
