# 0173 Uygulama Planı: Tarih ve ay girişleri tek biçimden

Spec: `specs/done/0173-tarih-ve-ay-girisleri.md` (revizyon 3). Takım Yöneticisi 2026-12-08'de planı ve bütün önerileri onayladı. Plan turu kararları spec'te Karar 33–38. Taban: `d6b1ad5d`.

## 1. Dosyalar

**Paylaşılan:** `src/ui.css` (tarih kutusunun iç dolguları, Karar 39), `src/components/ui.jsx` (`DateInput` varsayılan `className="input"`, `style` iletilir; `AyInput` buraya taşınır, `disabled` alır; `Field` etiketi `AyInput`'a da bağlar).

**Ay girişi:** `gider/GiderAlanlari.jsx` (`AyInput`'u yeniden dışa verir), `karvergi/KarVergi.jsx` (dönem formunun iki ayı `AyInput`, boş `""`), `rapor/GiderKasaRaporuDugmesi.jsx` (ham ay girdisi `AyInput`, genişlik kaptan), `settings/SettingsGider.jsx`, `settings/SettingsGiderTanimlari.jsx`, `maliyet/HesapAyarlari.jsx` (yalnız içe alma, Karar 33).

**Tarih kutuları:** satır içi görünüm kalkar, genişlik kaptan (Karar 35): `customers/CustomerDetailModal.jsx` (iki), `customers/CustomerAddEditForm.jsx`, `settings/SettingsSecurityLog.jsx` (iki), `settings/SettingsAuditLog.jsx` (iki), `settings/SettingsKdv.jsx`, `stock/UretimFormu.jsx` (iki). Bileşenden biçim alanlar: `gider/DigerGelirForm.jsx`, `customers/detail/IadeBolumu.jsx`, `kasa/IadeOdemeFormu.jsx`. İstisnalar `className=""` (Karar 34): `Documents.jsx` (iki), `documents/FaturaFormModal.jsx`, `Finance.jsx` (iki tarih); ay istisnaları `Giderler.jsx`, `Finance.jsx` dokunulmaz.

**Kural ve kanıt:** `docs/tasarim-sozlugu.md` iki bölüm; `scripts/evidence/0009-sayfa.jsx` eksik kanıt ekranları; `docs/evidence/kanit-eslemesi.json` (yalnız ekleme); `docs/evidence/0173-piksel-raporu.json`, kapanışta taban.

**Testler:** `tests/yerlesim-0173.test.js` (Electron; ölçüm `scripts/tests/yerlesim-0173.cjs`, `vite.config.js` listesi), `tests/ui/tarih-ay-0173.test.jsx`, `tests/ui/tarih-ay-0173-govde.test.jsx` (AC-24), `tests/tarih-ay-0173-kaynak.test.js`; Electron ölçümü kanıt aracının sayfasını kullanır (denetim `scripts/tests/yerlesim-0173-denetim.cjs`); altınlar `tests/fixtures/0173-govde-once.json`, `0173-importlar-once.json`, `0173-genislik-once.json` (spec öncesi koddan).

## 2. Adım sırası

1. Spec öncesi altınlar (gövde, içe alma, Electron genişlikleri) ve kanıt tabanı.
2. `ui.jsx`; tam takım.
3. Çağıranlar: istisnalar, satır içi kutular, Kâr ve Vergi ve rapor düğmesi.
4. jsdom testleri ve taramalar.
5. Electron yerleşim testi, listeye eklenir.
6. Sözlük ve kendi örnek denetimi.
7. Kanıt, eşleme, tam takım, Electron, lint.

## 3. Kararlar

Spec Karar 33–38 (plan turu) ve 39 (uygulama).

## 4. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 7, 8, 10 | `ui/tarih-ay-0173` bileşen bloğu | jsdom |
| 2, 4, 5, 20 | `yerlesim-0173` metin kutusuyla eşitlik | Electron |
| 3, 9, 21, 29 | `tarih-ay-0173-kaynak` taramaları | jsdom |
| 6 | `yerlesim-0173` devre dışı; `tarih-ay-0173-kaynak` koşullu zemin | Electron + jsdom |
| 11–19, 22, 30 | `ui/tarih-ay-0173` Kâr ve Vergi bloğu | jsdom |
| 23 | `tarih-ay-0173-kaynak` (motor değişmedi) + `ui/tarih-ay-0173` (hata metinleri) | jsdom |
| 24 | `ui/tarih-ay-0173-govde` gövde altını | jsdom |
| 25 | `tarih-ay-0173-kaynak` içe alma ve kimlik kümeleri | jsdom |
| 26 | `tarih-ay-0173-kaynak` sözlük denetimi | jsdom |
| 27 | Kanıt raporu iki tema | Kanıt |
| 28 | `yerlesim-0173` genişlik altını, taşma; kaynak taraması | Electron + jsdom |
| 31 | `yerlesim-0173` düzenek; `ui/tarih-ay-0173` öznitelik | Electron + jsdom |
| 32 | `yerlesim-0173` hesaplanmış kenarlık ve köşe | Electron |

## 5. Sürüm notu

Yalnız görünüm ve ay girişinin yöntemi değişir; veri, ayar, izin ve sunucu değişmez. Güncelleme sırası serbesttir.
