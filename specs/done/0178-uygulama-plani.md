# 0178 Uygulama Planı: Vergi ödemesi gerçek kayıttır

Spec: `specs/done/0178-vergi-odemesi-giderlere-yansir.md` (revizyon 3). Takım Yöneticisi 2026-12-09'da planı ve bütün önerileri onayladı; plan turu kararları spec'te Karar 33–42. Taban: `809e93e5`.

## 1. Dosyalar

- **Motor:** yeni `src/lib/vergiOdemesi.js` (tek okuyucu `taksitOdemeleri`, plan `vergiOdemePlani`, tür listesi ve önerisi, metinler); `src/lib/karVergi.js` (`geciciMahsupKapsami(d, donemler, odeme)`, yıllık ibare); `src/lib/vergiHatirlatma.js` (okuyucu parametresi); `src/lib/gider.js` (`borcKapsamindaMi`, Karar 33).
- **Veri:** `electron/db.cjs` (`giderler.vergiDonemId`, `vergiTaksitId`; `vergi_donemleri.taksitOdemeleri` ölü sütun); `src/lib/merge.js` (dönem bağı remap).
- **Ekran:** `karvergi/VergiBlogu.jsx` (taksit tablosu), yeni `karvergi/VergiOdemePenceresi.jsx`, `karvergi/KarVergi.jsx` (iki geçişli yazım, yeniden açma kapısı), `App.jsx` (proplar, açılış sayacı), `Giderler.jsx` ve `gider/DonemRaporu.jsx` (rozet, çöp onayı), `Dashboard.jsx` (hatırlatıcı), `settings/SettingsTrash.jsx` (birlikte geri alma).
- **Kanıt ve belgeler:** `scripts/evidence/0009-sayfa.jsx`, `docs/evidence/0178-*`, CLAUDE.md.
- **Testler:** `vergi-odemesi-0178`, `-kiyas` (altınlar `tests/fixtures/0178-*`), `ui/vergi-odemesi-0178`, `ui/vergi-odemesi-0178-app`, ek bloklar `server-authz`, `db-roundtrip.cjs`, `db-clean-install.cjs`, `merge`.

## 2. Adım sırası

1. Altınlar ve kanıt tabanı (koddan önce). 2. Veri ve birleştirme. 3. Motor ve motor testleri. 4. Ekranlar ve prop zinciri. 5. Eski testler ("spec 0178 ile"). 6. Kanıt, CLAUDE.md, tam takım, Electron, lint.

## 3. Kararlar

Spec Karar 33–42.

## 4. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 2, 4, 42, 43 | `ui/vergi-odemesi-0178` | jsdom |
| 3, 12 | `ui/vergi-odemesi-0178` + motor | jsdom, Node |
| 5, 6, 7, 11, 39 | `ui/vergi-odemesi-0178-app` + motor | jsdom, Node |
| 8, 9, 10 | motor + UI | Node, jsdom |
| 13, 14, 15, 16, 36 | motor + UI | Node, jsdom |
| 17, 19, 20, 21, 22 | motor + UI | Node, jsdom |
| 18, 23, 33 | motor taramaları | Node |
| 24, 25, 26 | `ui/vergi-odemesi-0178` + `-app` | jsdom |
| 27, 28, 29, 32, 35, 37, 40, 41 | motor | Node |
| 30, 31 | `-kiyas` + `db-roundtrip.cjs` | Node, Electron |
| 34 | UI + `server-authz` | jsdom, Node |
| 38 | `ui/vergi-odemesi-0178` | jsdom |

## 5. Sürüm notu

Kâr ve Vergi'de taksit artık işaret kutusuyla değil, ödeme girişiyle ödenir: ödeme bir gider kalemi ve kasa hareketi üretir, kasa bakiyesi düşer, kalem Giderler'de dönem rozetiyle görünür. Önerilen gider türü eşlemesi KKEG'dir. Önce sunucu bilgisayarı güncellenir; güncelleme bitene kadar vergi taksidi ödemesi girilmez ve **güncellenmemiş bir bilgisayarda işaretlenen taksit yeni sürümde okunmaz** (alan ölü sütuna düştü). Yeni izin yok: ödeme gider ekleme ve ödeme izinlerini ister.
