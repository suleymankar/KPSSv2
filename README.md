# KPSS 2709 Anayasa Soru Bankası & Rehberi

**2709 Sayılı Türkiye Cumhuriyeti Anayasası** (`mevzuat.gov.tr`, 6771 sayılı Kanun dâhil güncel metin) kaynaklı, **sıfır derleme (HTML, CSS, Vanilla JS, JSON + PWA)** mimarisiyle hazırlanmış, bilgisayar olmadan **tamamen Android telefondan çözülüp geliştirilebilen** KPSS Soru Bankası web uygulamasıdır.

- **Canlı Site (GitHub Pages):** https://suleymankar.github.io/KPSSv2/

## Özellikler

- **48 Güncel 5 Şıklı (A–E) KPSS Sorusu (`data/anayasa.json`):** Anayasanın 6 bölümünden (Genel Esaslar, Temel Haklar ve Ödevler, Yasama, Yürütme ve İdare, Yargı, Mali/Ekonomik ve Son Hükümler) her biri resmî madde metni dayanaklı ve açıklamalı sorular.
- **Konu Testleri & Süreli KPSS Deneme Modu:**
  - 6 bölüm bazlı anında geri bildirimli alıştırma modu.
  - Süreli KPSS Deneme Modu (15 / 30 / Tümü), **4 yanlış 1 doğruyu götürür** (`Net = Doğru − Yanlış / 4`) net karnesi ve bölüm bazlı analiz.
- **Çalışma Defterim:** Otomatik biriken **Yanlışlarım** (tekrar çözünce otomatik temizlenir), **Favorilerim**, istatistikler ve son deneme geçmişi.
- **2709 Anayasa Rehberi:** Madde & anahtar kelime arama (50 kritik KPSS maddesi), **TBMM Çoğunlukları** (600 milletvekili üzerinden), **Anayasal Süreler**, **Yüksek Yargı ve Kurul Üye Sayıları** ve **6771 Sayılı Kanun Değişiklik Özeti**.
- **Telefondan Soru Ekle & Doğrudan GitHub Commit:**
  - Android tarayıcıdan yeni 5 şıklı soru ekleme / mevcut soruları düzenleme ve silme.
  - GitHub Contents API ile doğrudan `suleymankar/KPSSv2` reposundaki `data/anayasa.json` dosyasına commit etme (Fine-grained PAT sadece cihazda saklanır).
  - JSON kopyala, `anayasa.json` indir ve JSON dosyası/metni içe aktar (birleştir veya değiştir).
- **Android PWA & Çevrimdışı Destek:** `manifest.webmanifest` ve `sw.js` ile Android Chrome'dan **"Ana Ekrana Ekle / Uygulamayı Yükle"** diyerek internetsiz kullanılabilir; çevrimiçiyken yeni GitHub commit'leri otomatik çekilir.
- **Karanlık / Aydınlık Mod:** Gece çalışması için göz yormayan karanlık tema.

## Dosya Yapısı

```text
├── index.html             # Uygulama iskeleti
├── styles.css             # Mobil öncelikli aydınlık/karanlık tema tasarımı
├── manifest.webmanifest   # Android PWA manifest
├── sw.js                  # Çevrimdışı çalışma için Service Worker
├── .nojekyll              # GitHub Pages hızlı statik sunum
├── data/
│   ├── anayasa.json       # 48 adet 5 şıklı (A-E) 2709 Anayasa sorusu
│   └── rehber.json        # Çoğunluklar, süreler, kurullar, 6771 özeti ve 50 madde
├── js/
│   ├── app.js             # Ana uygulama yöneticisi
│   ├── quiz.js            # Konu testi, süreli deneme ve 4Y=1D net hesabı
│   ├── guide.js           # 2709 Rehber ve Türkçe madde arama
│   ├── editor.js          # Telefondan soru ekleme/düzenleme ve JSON araçları
│   ├── github.js          # UTF-8 güvenli GitHub REST Contents API istemcisi
│   └── storage.js         # Cihaz içi localStorage yönetimi
└── icons/                 # PWA uygulama simgeleri (SVG, 192px, 512px)
```