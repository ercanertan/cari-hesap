# 📒 Cari Hesap Defteri

Çevrimdışı çalışan, ücretsiz **cari hesap** (müşteri / kiracı / şahıs) **borç-alacak** takip uygulaması.
Hem **iPhone**'da hem **bilgisayar/dizüstü**'nde çalışır. Verileriniz **yalnızca kendi cihazınızda**
saklanır — internete, hesaba veya buluta gerek yoktur.

Klasik muhasebe **"Cari Hesap Kartı"** mantığıyla çalışır: her cari için **Borç** ve **Alacak**
hareketleri tutulur, **Aylık** dökümü ve güncel bakiye otomatik hesaplanır.

## Mantık

- **Cari**: borç-alacak ilişkiniz olan kişi/kurum (müşteri, kiracı, tedarikçi, şahıs).
- **Borç (B)**: carinin size olan borcunu **artıran** hareket — kira tahakkuku, **verdiğiniz borç para**, fatura, mal/hizmet.
- **Alacak (A)**: carinin size **ödeme** yapması — tahsilat, geri ödeme. Borcu **azaltır**.
- **Bakiye = Toplam Borç − Toplam Alacak**
  - Pozitifse **BB** (Borç Bakiyesi): **cari size borçlu** (sizin alacağınız).
  - Negatifse **AB** (Alacak Bakiyesi): **siz cariye borçlusunuz**.

> Örnek: Kiracıya Ocak kirası 550 ₺ **borç**, ay içinde 500 ₺ **tahsilat** → bakiye **50 ₺ BB**
> (kiracı size 50 ₺ borçlu).

## Özellikler

- 👥 **Cari kartları**: kod (otomatik `C-001`, düzenlenebilir), ad, grup, telefon, adres, anlaşma notu
- ➕ Borç / alacak **hareketi** ekleme · düzenleme · silme (tutar, kategori, tarih, **vade**, açıklama)
- 🤝 **Borç para** verme senaryosu: kategori "Verilen Borç" + **vade** girin; geri ödeme "Tahsilat/Geri Ödeme" alacağıdır
- ⚠️ **Vade takibi**: vadesi geçen borçlar özet ve hareket listesinde işaretlenir
- 🗓️ **Aylık tablo**: görseldeki gibi 12 ay × Borç / Alacak / Bakiye + **TOPLAM** (yıl seçilebilir)
- 📊 **Özet**: toplam alacağınız, toplam borcunuz, cari sayısı, vadesi geçen borç, en borçlu cariler
- 📈 **Raporlar**: dönemsel (gün/hafta/ay/yıl) borç-alacak ve kategori kırılımı + grafik
- 💾 **Yedekleme**: CSV (Excel) ve JSON dışa/içe aktarma
- 🇹🇷 Tamamen Türkçe arayüz, ₺ (TRY) para birimi
- 📶 İnternet olmadan da çalışır

## Bilgisayarda kullanım (en kolay)

1. Bu klasördeki **`index.html`** dosyasına çift tıklayın — tarayıcıda açılır.
2. Hepsi bu kadar; çevrimdışı çalışır, verileriniz tarayıcıda saklanır.

> İsterseniz Chrome/Edge'de adres çubuğundaki **"Yükle"** simgesine basarak masaüstüne uygulama gibi de kurabilirsiniz.

## iPhone'da kullanım (çevrimdışı kurulum)

iPhone'da ana ekrana eklenip **çevrimdışı** çalışması için uygulamanın bir kez `https://` adresinden
açılması gerekir (Safari'nin kuralı budur). En kolay ücretsiz yol **GitHub Pages**:

1. Ücretsiz bir [GitHub](https://github.com) hesabı açın.
2. Yeni bir depo (repository) oluşturun ve bu klasördeki tüm dosyaları yükleyin
   (`index.html`, `app.js`, `manifest.json`, `service-worker.js`, `icon.svg`).
3. Depo **Settings → Pages** bölümünden `main` dalını seçip yayınlayın.
   Size `https://kullaniciadi.github.io/depo-adi/` gibi bir adres verilir.
4. Bu adresi iPhone'da **Safari** ile açın.
5. Alttaki **Paylaş** simgesine → **"Ana Ekrana Ekle"** deyin.
6. Artık ana ekrandaki simgeden açabilirsiniz. İlk açılıştan sonra **uçak modunda bile** çalışır.

## Telefon ↔ bilgisayar arasında veri taşıma

Veriler her cihazda ayrı saklanır. Aktarmak için:

1. **Ayarlar → "Yedek dosyası (JSON) indir"** ile yedeği alın.
2. Dosyayı diğer cihaza gönderin (AirDrop, e-posta, Dosyalar vb.).
3. Diğer cihazda **Ayarlar → "Yedekten geri yükle"** ile içeri aktarın.
   - **Birleştir**: mevcut verilere ekler.
   - **Değiştir**: mevcut verileri siler, yedektekiyle değiştirir.

## Excel / muhasebe için

**Ayarlar → "Excel / CSV dışa aktar"** ile `cari-hareketler-...csv` dosyası iner.
UTF-8 + BOM ve `;` ayraçlı olduğundan Türkçe Excel'de karakterler (ç, ş, ğ, ı, ö, ü) doğru görünür.

## Dosyalar

| Dosya | Açıklama |
|------|----------|
| `index.html` | Arayüz ve stiller |
| `app.js` | Tüm uygulama mantığı |
| `manifest.json` | PWA tanımı (ana ekrana ekleme) |
| `service-worker.js` | Çevrimdışı önbellek |
| `icon.svg` | Uygulama simgesi |

## Gizlilik

Hiçbir veri sunucuya gönderilmez. Her şey cihazınızın tarayıcısında (`localStorage`) tutulur.
Tarayıcı verilerini/uygulamayı silerseniz cari kayıtlarınız da silinir — bu yüzden ara ara
**JSON yedeği** almanız önerilir.
