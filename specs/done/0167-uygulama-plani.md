# 0167 Uygulama Planı: Kâr ve Vergi

Spec: `specs/done/0167-kar-ve-vergi.md` (revizyon 3). Takım Yöneticisi 2026-12-03'te planı ve bütün önerileri onayladı. Tamamlandı: commit `c8ca620d`. Plan turu kararları spec'te Karar 34–44. Taban: `0d549edb`.

## 1. Dosyalar

**Yeni**

| Dosya | İçerik |
|---|---|
| `src/lib/karVergi.js` | Saf motor: `DONEM_TURU`, `KZ_SATIR`, `KZ_ESLEME`, `oranTablosuSec`, `vergiAyariDogrula`, `donemDogrula`, `donemGeliri`, `karZararTablosu`, `matrahHesapla`, `vergiHesapla`, `taksitDagit`, `geciciMahsupOnerisi`, `kapanisGoruntusu`, `donemSapmasi`, `donemAdi`, metinler |
| `src/lib/karVergiRaporu.js` | Rapor kurucusu (`raporSunumu` dili, kendi kaçışı) |
| `src/lib/vergiHatirlatma.js` | Dördüncü hatırlatma kaynağı |
| `src/components/karvergi/*` | Ekran: `KarVergi.jsx`, `DonemFormu.jsx`, `KarZararTablosu.jsx`, `VergiBlogu.jsx` |
| `src/components/rapor/KarVergiRaporuDugmesi.jsx` | Yazdırma düğmesi |
| `src/components/settings/SettingsVergi.jsx` | Ayarlar › Firma › Vergi Ayarları |

**Değişen:** `gider.js` (`personelDonemKirilimi`, opt-in `personelDonem`), `kasa.js` (`kurFarkiToplami`), `db.cjs` (`vergi_donemleri`, `app_settings.vergiAyarlari`), `serverAuth.cjs`, `server.cjs`, `serverPermissionDefs.js`, `permissions.js`, `menuGruplari.js`, `bolumAdlari.js`, `yedekPaketleri.js`, `merge.js`, `copKutusu.js`, `kilitAlanlari.js`, `App.jsx`, `Settings.jsx`, `SettingsTrash.jsx`, `SettingsBackup.jsx`, `GiderTurManager.jsx`, `Dashboard.jsx`, `gider/OdemeHatirlatma.jsx`, kanıt aracı ve belgeler.

**Testler:** T1 `kar-vergi-0167` (motor, taramalar), T2 `kar-vergi-0167-kiyas` (spec öncesi altın), T3 `kar-vergi-0167-okuyucu` (R36/R37 ve çaprazlar), T4 `ui/kar-vergi-0167` (ekran), T5 `ui/kar-vergi-0167-ayar` (Vergi Ayarları, tür eşlemesi), T6 `ui/kar-vergi-0167-app` (gerçek App), T7 `gider-gizlilik` 0167 bloğu; ek bloklar `server-authz`, `server-security.cjs`, `db-roundtrip.cjs`, `db-clean-install.cjs`, `merge`.

## 2. Adım sırası

0. Spec öncesi altın. 1. Okuyucular. 2. Motor. 3. Veri, sunucu, birleştirme, yedek, çöp, kilit. 4. İzin ve menü. 5. Ayarlar ve tür eşlemesi. 6. Ekran. 7. Hatırlatıcı. 8. Rapor. 9. Gerçek App, kıyas, gizlilik testleri. 10. Kanıt, belgeler, tam takım, lint.

## 3. Riskler (kararlar spec'te)

1. KKEG türü çift sayımı (Karar 34). 2. Alışın kaynağı (Karar 35). 3. Personel türü eşlenmez (Karar 36). 4. Döviz satış tek elle satır (Karar 37). 5. Kambiyo iki satır (Karar 38). 6. Taksit işareti ayrı alan (Karar 39). 7. Geçici dönemde mahsup elle (Karar 40). 8. İzin ve Anasayfa kapısı (Karar 41). 9. Veri şekli (Karar 42). 10. Gelir motorunun maliyeti (Karar 43). 11. Kimlik yayılması uyarısı (Karar 44).

## 4. Kriter ↔ test

| Kriter | Test |
|---|---|
| AC-1–8, 64 | T1, T5 |
| AC-9, 65, 70–73 | T1, T4 |
| AC-10–12, 67, 68 | T1, T4, T6 |
| AC-13, 63 | T1 |
| AC-14, 69 | T6, T4 |
| AC-15–17, 52–54, 83 | T1, T3 |
| AC-18, 55 | T3, T1 |
| AC-19–23, 62 | T1, T5 |
| AC-24, 56 | T3 |
| AC-25–28, 74–76 | T1, T4 |
| AC-29–37, 77–80 | T1, T4 |
| AC-38, 39, 61 | T1, T6 |
| AC-40–42 | T6, `server-authz` |
| AC-43, 81 | T4 |
| AC-44, 82 | T1 |
| AC-45, 60 | T7, T1 |
| AC-46–49, 58, 71 | T1 |
| AC-50, 51 | T2, T6 |
| AC-57, 59, 66 | T1, T4 |
| AC-84 | `server-security.cjs`, T6 |

## 5. Sürüm notu

Önce sunucu bilgisayarı, sonra bütün istemciler; güncelleme bitene kadar dönem kaydı ve vergi ayarı girilmez. Bölümü göndermeyen eski istemcinin yazımı dönem listesini silmez; boşalan vergi ayarı gövdede anahtar bırakmaz. Oran tabloları boş gelir, muhasebeden girilir.
