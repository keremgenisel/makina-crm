# Spec 0187 uygulama planı: maliyet eksiğinin nedeni görünür olur

Spec: `specs/done/0187-maliyet-eksiginin-nedeni.md` (revizyon 2, plan turu Karar 16–23). Taban `3956b25a`.

## 1. Dosyalar

| Yol | Değişiklik |
|---|---|
| `src/lib/urunAgaci.js` | `maliyetCozumu` (tutar ve neden tek geçişte), `parcaMaliyetKurus` onun sarmalayıcısı (imza aynı), `maliyetEksikNedeni`, `MALIYET_EKSIK` (yedi kova), `maliyetEksikIbaresi`, `MALZEME_ADET_NEDENI`; `setOzeti`'nin bölünmüş sayacı (`eksikYok`, `eksikMaliyet`, yalnız > 0); `setEksikYokMetni` |
| `src/lib/makinaStandartMaliyet.js` | `KIT_EKSIK` sabitleri; kit satırında `maliyetCozumu` bir kez, `maliyetYok` satırında `nedenDetay`; dönüşte `eksikKirilim` yalnız eksik varken |
| `src/components/maliyet/ModelMaliyetleri.jsx` | `URETIM_METIN.eksikMetni`, `dokumNedeni`, `satirAdi`, `parcaYok`, `maliyetEksikIbaresi` (yeniden dışa verilir); iki satır içi şablon kalktı |
| `src/components/ModelsManager.jsx` | `kitCanliSatirlari` (tek çözücüden, satır nesnesiyle), `useMemo` katalog, `KIT_OLU_ROZETI` rozeti, `kitOluKaldirMetni` düğmesi (`IslemDugmeleri` eylem), kit bölümü kapısı (Karar 18) |
| `src/components/PartManager.jsx` | setin eksik ibaresi iki satır (`set-eksik-yok`, `set-eksik`) |
| `scripts/evidence/0009-sayfa.jsx` | `maliyet-0187-ozet`, `-dokum`, `-dokum-silinmis`, `katalog-model-0187-olu`, `katalog-parca-0187-set` |
| `docs/evidence/kanit-eslemesi.json` | yeni kayıtlar (`degisti` + onay; sıfır farklılar `ayni`) |
| `CLAUDE.md` | 0187 bölümü |
| testler | `maliyet-eksik-0187` (motor, ibareler, taramalar), `-kiyas` (`0187-once.json`, `0187-ayikla.js`), `-cagri`, `ui/maliyet-eksik-0187`; fikstür `0187-veri.js`, tarama altını `0187-tarama-once.json` |

## 2. Sıra

1. Altın kaynağa dokunmadan (`YAZ_0187=1`, spec öncesi kod).
2. lib (`urunAgaci`, sonra motor), sonra ekranlar.
3. Testler, mutasyon (tek tur casusu, ikinci çağrı eklenince kırılır), "spec 0187 ile" güncellemeler.
4. Kanıt (taban `git stash push -- src` ile aynı dizinde), eşleme, CLAUDE.md.

## 3. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1–3 | `maliyet-eksik-0187` (metin), `ui/maliyet-eksik-0187` (gerçek Model Maliyetleri) | node, jsdom |
| 4, 5 | `maliyet-eksik-0187-kiyas` | node |
| 6–11, 25, 26 | `maliyet-eksik-0187` (yedi kova, sıra, kapsama) | node |
| 12, 16, 22, 27 | `maliyet-eksik-0187` (taramalar) | node |
| 13–15, 29 | `ui/maliyet-eksik-0187` | jsdom |
| 17–20 | `ui/maliyet-eksik-0187` (gerçek Settings › Makina Modelleri) | jsdom |
| 21 | `ui/maliyet-eksik-0187` (gerçek Settings, parça çöpe; model yazıcıları çağrılmaz) | jsdom |
| 23 | `kit-yetim-0163` (tüketici listesi "spec 0187 ile"), `ui/kit-yetim-0163` dokunulmadan | node, jsdom |
| 24 | `maliyet-eksik-0187`, `ui/maliyet-eksik-0187` (parça kartı) | node, jsdom |
| 28 | `maliyet-eksik-0187-cagri` (harita okuma sayacı), `donan-maliyet-0136-cagri` (donmuş partide sıfır) | node, jsdom |

"Spec 0187 ile" güncellenenler: `donan-maliyet-0136-cagri` ve `maliyet-gecmisi-0097-cagri` (casus `maliyetCozumu`'nu da sayar), `kit-yetim-0163` (çözücü tüketicisi), `set-silme-0123` (sabit), `dis-islem-kalkar-0138`, `hammadde-0096`, `malzeme-0132` (imza desenleri), beş kıyas (`0187-ayikla.js`).

## 4. Sürüm notu

Göç yok, yayın sırası zorunlu değil. Makina Maliyeti'ndeki "eksik" uyarısı artık parçanın silinmiş mi olduğunu yoksa maliyetinin mi girilmediğini söylüyor, maliyet girilmemişse nedenini yazıyor; silinen parçanın kitte bıraktığı satırlar Ayarlar › Katalog › Makina Modelleri'nde modelin Düzenle penceresinde "Silinmiş parçaların satırlarını kaldır" ile temizlenir.

## 5. Kapanış

Uygulama commit `6b3f5a22`. Kanıt `docs/evidence/0187-piksel-raporu.json` (26 görüntü; Model Maliyetleri ekranları bilinçli değişti, katalog ekranları 0 piksel), taban `0187-taban-piksel-raporu.json` (commit'li kodla, değişen sekiz ekran, 0 fark); eşleme kayıtları `ayni`ye çevrildi. Triyaj: AC-23 metni daraltıldı (çözücü gövdesi özetle sınanır).
