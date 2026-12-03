# 0166 Uygulama Planı: tarihli firma kimliği

Spec: `specs/done/0166-tarihli-firma-kimligi.md` (revizyon 3). Plan turu kararları spec'te Karar 30–40.
Takım Yöneticisi 2026-12-03'te planı ve bütün önerileri onayladı. Tamamlandı: commit `363b4e7a`.

## 1. Dosyalar

**Yeni**

- `src/lib/firmaKimligi.js`: `firmaKimligi(factory, tarih, yedek, bugun)`, `donemSonuGunu`, `vergiRejimi`, `SIRKET_TURU`, `SIRKET_TURU_ADLARI`, `VERGI_REJIMI`, `kimlikListesi`, `kimlikSatiriDogrula`, ekran metinleri.
- Testler: `tests/firma-kimligi-0166.test.js`, `tests/firma-kimligi-0166-cikti.test.js`, `tests/firma-kimligi-0166-kiyas.test.js`, `tests/ui/firma-kimligi-0166.test.jsx`, `tests/ui/firma-kimligi-0166-eposta.test.jsx`, `tests/ui/firma-kimligi-0166-app.test.jsx`.
- Fikstür: `tests/fixtures/0166-veri.js`, altın `tests/fixtures/0166-once.json` (spec öncesi kodla, `YAZ_0166=1`, sabit saat).

**Değişen**

| Dosya | Değişiklik |
|---|---|
| `electron/db.cjs` | `factory.kimlikGecmisi TEXT` dört nokta; okumada ayıklanır, yalnız dolu listede yayılır |
| `src/App.jsx` | `prevNames` normalizasyonu silinir; yükleme yolu `kimlikGecmisi`'ni açıkça alır (Karar 33) |
| `src/components/SimpleDealers.jsx` | `prevNames` üretimi silinir; fabrika penceresine R14 uyarısı |
| `src/lib/printTemplates.js` | `firmaBlok` çözülmüş `unvan`; teklif/proforma, fatura, servis formu, makina raporu, etiket gönderen, aylık rapor; `:507` `fabrikaSatisiMi`; `:538` istisna |
| `src/lib/raporSunumu.js` | `belgeAcilis` `factory.unvan` okur, tarih almaz |
| `src/lib/giderRaporu.js` | kimlik `donemSonuGunu(ay)` ile çözülür, projeksiyona `unvan` |
| `src/lib/siparisRaporu.js`, `src/lib/fiyatListesiRaporu.js` | kimlik `bugun` ile çözülür |
| `src/components/Documents.jsx`, `customers/CustomerDetailModal.jsx`, `settings/SettingsExport.jsx`, `stock/UretimFormu.jsx` | e-posta şablonu unvanı; sandık gönderen |
| `src/components/settings/SettingsCompany.jsx` | "Firma Kimliği" bölümü |
| `scripts/evidence/0009-sayfa.jsx`, `docs/evidence/*` | yeni ekranlar, kanıt raporu, eşleme kaydı |
| `scripts/tests/db-roundtrip.cjs`, `db-clean-install.cjs` | yeni sütun |
| `CLAUDE.md`, `docs/tasarim-sozlugu.md`, `specs/README.md` | kavram, atıflar, satır |

| Çıktı | Tarih | Yedek |
|---|---|---|
| Teklif ve proforma | `form.tarih` | `"ALTUNTAŞ MAKİNA SANAYİ"` |
| Yurt dışı faturası | `fatura.tarih` | `"Altuntaş Makina"` |
| Servis formu | `sv.date` | `""` |
| Makina geçmişi raporu | `detailView.installDate` | `""` |
| Kargo etiketi / sandık gönderen | bugün | `"Altuntaş Makina"` / `""` |
| Aylık faaliyet raporu | `donemSonuGunu(rapor.ay)` | `"Altuntaş Makina"` |
| Gider ve kasa raporu | `donemSonuGunu(ay)` | `"Altuntaş Makina"` |
| Sipariş belgesi, fiyat listesi | `bugun` | `"Altuntaş Makina"` |
| E-posta: teklif/proforma, fatura (ASCII), makina, servis, üretim formu | belgenin tarihi | `"Altuntaş Makina"` / `"Altuntas Makina"` |
| E-posta: dışa aktarma | bugün | `"Altuntaş Makina"` |

## 2. Adım sırası

0. Spec öncesi koddan altın.
1. Kitaplık ve saf testler.
2. Veritabanı dört nokta.
3. App ve Bayiler.
4. Yazdırma kurucuları ve rapor kabı.
5. E-posta şablonları.
6. Ayarlar › Firma ekranı.
7. Arayüz testleri, taramalar, kıyas.
8. Görsel kanıt ve eşleme.
9. Belgeler.
10. Tam test ve lint.

## 3. Riskler (kararlar spec'te)

1. `bugun` parametresi (Karar 30).
2. `:538` dokunulmaz, `:507` `fabrikaSatisiMi` (Karar 31).
3. `firmaBlok` ve `belgeAcilis` çözülmüş `unvan` (Karar 32); unvan kaçışlı girer.
4. Yükleme yolu bayat liste (Karar 33).
5. AC-35 taramasının kapsamı (Karar 34).
6. Düğmenin görünürlüğü (Karar 35).
7. `"as"` taraması (Karar 36).
8. Kıyasın sabit saati (Karar 40).
9. Sözlük atıfları kayabilir; `tasarim-kaynak` testiyle güncellenir.

## 4. Kriter ↔ test eşlemesi

| Kriter | Test |
|---|---|
| AC-1, 7, 8, 43 | `db-roundtrip.cjs`, `db-clean-install.cjs`, `firma-kimligi-0166` |
| AC-2–6, 29, 50 | `firma-kimligi-0166` |
| AC-38, 39, 45, 46, 47, 52 | `firma-kimligi-0166` |
| AC-9–13, 15–17, 34, 40 | `firma-kimligi-0166-cikti` |
| AC-14, 42 | `ui/firma-kimligi-0166-eposta` |
| AC-24, 36 | `firma-kimligi-0166-kiyas` |
| AC-18–23, 30, 31, 33, 48, 49, 51 | `ui/firma-kimligi-0166` |
| AC-28, 32 | `firma-kimligi-0166` |
| AC-25, 26, 27, 35, 37, 41, 44, 53 | `firma-kimligi-0166` taramaları |
| AC-44 (davranış), Karar 33 | `ui/firma-kimligi-0166-app` |

## 5. Sürüm notu

Önce sunucu bilgisayarı, sonra bütün istemciler (güncellenmemiş istemcide liste düşmez ama görünmez, o bilgisayar eski yoldan belge basar). Kimlik satırı girilmeden hiçbir çıktı değişmez. Geçiş satırı 01.01.2027 için şimdiden girilebilir; önce "Mevcut unvanı ilk kimlik satırı olarak ekle" ile bugünkü unvan geçmişin ilk satırı yapılmalı. Geçişte Ayarlar'daki "Firma Adı" ve Bayiler'deki fabrika adı DEĞİŞTİRİLMEZ (atıf anahtarı).
