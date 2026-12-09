# 0175 Uygulama Planı: Geçici vergi dönemi

Spec: `specs/done/0175-gecici-vergi-donemi.md` (revizyon 3). Takım Yöneticisi 2026-12-08'de planı ve bütün önerileri onayladı. Plan turu kararları spec'te Karar 33–38. Taban: `83d8272b`.

## 1. Dosyalar

**Motor:** `src/lib/karVergi.js`: `vergiHesapla({ …, tur = DONEM_TURU.YILLIK })` (geçici şahısta en küçük üst sınırlı dilimin oranı tek oran, `tekOran`, `geciciOranYok`), `geciciMahsupOnerisi` (tür kapısı kalkar, kimlik denetimi, geçicide donmuş `odenecekK`, yıllıkta ödenmiş taksit), `donemDogrula` çakışma kolu (geçicide yalnız aynı bitiş), `donemHesabi` (`tur` geçer, `oneriVar`), yardımcılar `GECICI_DONEM_ADLARI`, `geciciDonemOnerisi`, `geciciYilSecenekleri`, `geciciCeyrekUyarisi`, `mahsupIbaresi`, `tekOranIbaresi`, sabitler.

**Ekran:** `src/components/karvergi/KarVergi.jsx` (dönem formu: yıl ve dönem seçicileri, dördüncü dönem ipucu, çeyrek uyarısı), `src/components/karvergi/VergiBlogu.jsx` (tek oran ibaresi, mahsup ibaresi).

**Kanıt:** `scripts/evidence/0009-sayfa.jsx` yeni ekranlar; `docs/evidence/0175-piksel-raporu.json`, eşleme yalnız ekleme, kapanışta taban.

**Testler:** `tests/gecici-vergi-0175.test.js` (motor, tebliğ örneği, taramalar), `tests/gecici-vergi-0175-kiyas.test.js` (altınlar `tests/fixtures/0175-once.json`, `0175-gecici-once.json`), `tests/ui/gecici-vergi-0175.test.jsx`; C6 altını `0175-importlar-once.json`. Hepsi spec öncesi koddan.

## 2. Adım sırası

1. Altınlar ve kanıt tabanı (koddan önce).
2. Motor ve motor testleri.
3. Ekranlar.
4. UI testleri, taramalar, etkilenen 0167 testleri ("spec 0175 ile").
5. Kanıt, eşleme, CLAUDE.md, tam takım, lint.

## 3. Kararlar

Spec Karar 33–38.

## 4. Kriter ↔ test

| AC | Test | Koşucu |
|---|---|---|
| 1, 2, 3, 4, 5, 39 | `gecici-vergi-0175` oran bloğu | Node |
| 6, 7, 40, 48 | `gecici-vergi-0175-kiyas` | Node |
| 8, 20 | `ui/gecici-vergi-0175` vergi bloğu; eski cümle taramada | jsdom + Node |
| 9, 32, 33, 34 | `gecici-vergi-0175` taramalar | Node |
| 10–17, 21, 22, 23, 38, 47 | `gecici-vergi-0175` mahsup bloğu | Node |
| 18, 19 | motor + `ui/gecici-vergi-0175` | Node + jsdom |
| 24–30, 35, 41–46 | `ui/gecici-vergi-0175` form bloğu | jsdom |
| 31, 36, 37 | motor + UI | Node + jsdom |

## 5. Sürüm notu

Geçici dönemin vergisi bu sürümden sonra farklı hesaplanır: şahıs işletmesinde geçici dönemde tarifenin ilk diliminin oranı matrahın tamamına uygulanır ve geçici dönemde mahsup önerisi kapanmış önceki dönemlerin ödenecek vergisinden otomatik gelir. **Açık (kapanmamış) geçici dönemlerin rakamı güncellemeden sonra kendiliğinden değişir** (canlı hesap); kapanmış dönemler değişmez. **Elle girilmiş mahsup tutarları korunur**, otomatik öneri onları ezmez. Kümülatif geçici dönemler (Ocak-Mart, Ocak-Haziran, …) artık birlikte kaydedilebilir. Veri, ayar, izin ve sunucu değişmez.
