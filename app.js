/* Cari Hesap Defteri — çevrimdışı cari (müşteri/kiracı) borç-alacak takibi
   Her cari için Borç (cari borçlanır: kira, verilen borç, fatura) ve Alacak
   (tahsilat / geri ödeme) hareketleri tutulur.
   Bakiye = Σ Borç − Σ Alacak.  Pozitif → BB (cari size borçlu),
   negatif → AB (siz cariye borçlusunuz).
   Tüm veriler tarayıcının localStorage'ında, yalnızca bu cihazda saklanır. */

(function () {
  "use strict";

  const LS_CARI = "cariler";
  const LS_HAREKET = "hareketler";
  const LS_GRUP = "gruplar";
  const LS_KATEGORI = "kategoriler";

  const VARSAYILAN_GRUP = ["Müşteri", "Kiracı", "Tedarikçi", "Şahıs"];
  const VARSAYILAN_KATEGORI = {
    borc: ["Kira", "Verilen Borç", "Fatura", "Mal/Hizmet", "Diğer"],
    alacak: ["Tahsilat", "Geri Ödeme", "Diğer"]
  };

  const GRUP_IKON = {
    "Müşteri": "🧾", "Kiracı": "🏠", "Tedarikçi": "🚚", "Şahıs": "👤"
  };
  const KATEGORI_IKON = {
    "Kira": "🏠", "Verilen Borç": "🤝", "Fatura": "🧾", "Mal/Hizmet": "📦",
    "Tahsilat": "💵", "Geri Ödeme": "↩️", "Diğer": "•"
  };

  const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
    "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

  let periyotTip = "ay";   // rapor periyodu: gun | hafta | ay | yil
  let seciliCari = null;   // açık cari kartının id'si
  let detaySekme = "genel"; // genel | aylik

  const fmt = new Intl.NumberFormat("tr-TR", {
    style: "currency", currency: "TRY", minimumFractionDigits: 2
  });

  // ---- Depolama yardımcıları ----
  function load(key, def) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; }
    catch { return def; }
  }
  let depoUyarildi = false;
  // Veri kaydedilemediğinde (gizli sekme / dolu depo) kullanıcıyı bir kez uyar.
  function depoHatasi() {
    if (depoUyarildi) return;
    depoUyarildi = true;
    toast("⚠️ Veriler kaydedilemedi!");
    alert(
      "⚠️ Veriler bu cihaza kaydedilemiyor!\n\n" +
      "Olası nedenler:\n" +
      "• Gizli (Private) sekmedesiniz — sekmeyi kapatınca tüm veriler silinir.\n" +
      "• Cihazın depolama alanı dolu.\n\n" +
      "Kalıcı çözüm: Uygulamayı NORMAL bir sekmede açın, sonra\n" +
      "Paylaş → \"Ana Ekrana Ekle\" ile ana ekrana ekleyin ve her zaman\n" +
      "o simgeden açın. Böylece verileriniz silinmez.\n\n" +
      "Şimdilik kaybolmaması için Ayarlar → \"Yedek dosyası (JSON) indir\" yapın."
    );
  }

  function save(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      depoHatasi();
      return false;
    }
  }

  // Tarayıcının depolamayı kalıcı (7 günde / yer açılınca silinmeyen) işaretlemesini iste.
  async function kaliciDepoIste() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const zaten = await navigator.storage.persisted();
        if (!zaten) await navigator.storage.persist();
      }
    } catch (e) { /* desteklenmiyorsa sorun değil */ }
  }

  // Depoya yazma çalışıyor mu? (Gizli sekmede genelde başarısız olur.)
  function depoCalisiyorMu() {
    try {
      const k = "__cari_depo_testi__";
      localStorage.setItem(k, "1");
      localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }

  function getCariler() { return load(LS_CARI, []); }
  function setCariler(arr) { save(LS_CARI, arr); }
  function getHareketler() { return load(LS_HAREKET, []); }
  function setHareketler(arr) { save(LS_HAREKET, arr); }

  function getGruplar() {
    const g = load(LS_GRUP, null);
    if (Array.isArray(g) && g.length) return g;
    save(LS_GRUP, VARSAYILAN_GRUP.slice());
    return VARSAYILAN_GRUP.slice();
  }
  function setGruplar(arr) { save(LS_GRUP, arr); }

  function getKategoriler() {
    const k = load(LS_KATEGORI, null);
    const res = {
      borc: (k && Array.isArray(k.borc) && k.borc.length) ? k.borc.slice() : VARSAYILAN_KATEGORI.borc.slice(),
      alacak: (k && Array.isArray(k.alacak) && k.alacak.length) ? k.alacak.slice() : VARSAYILAN_KATEGORI.alacak.slice()
    };
    if (!k || !Array.isArray(k.borc) || !Array.isArray(k.alacak)) save(LS_KATEGORI, res);
    return res;
  }
  function setKategoriler(obj) { save(LS_KATEGORI, obj); }
  function katAdlari(tip) { return getKategoriler()[tip] || []; }

  // ---- Genel yardımcılar ----
  const $ = (id) => document.getElementById(id);
  const grupIkon = (g) => GRUP_IKON[g] || "👥";
  const katIkon = (k) => KATEGORI_IKON[k] || "•";
  function ayKey(d) { return d.slice(0, 7); } // "YYYY-MM"
  function ayEtiket(key) { const [y, m] = key.split("-"); return AYLAR[parseInt(m, 10) - 1] + " " + y; }
  function yereTarih(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function bugun() { return yereTarih(new Date()); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function tarihUzun(tarih) { const [y, m, g] = tarih.split("-"); return `${parseInt(g, 10)} ${AYLAR[parseInt(m, 10) - 1]} ${y}`; }

  // Sıradaki otomatik cari kodu: C-001, C-002...
  function sonrakiKod() {
    const cariler = getCariler();
    let max = 0;
    cariler.forEach((c) => {
      const m = /^C-(\d+)$/i.exec((c.kod || "").trim());
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return "C-" + String(max + 1).padStart(3, "0");
  }

  // ---- Periyot (gün / hafta / ay / yıl) yardımcıları ----
  function haftaBasi(tarih) {
    const d = new Date(tarih + "T00:00:00");
    const gun = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - gun);
    return yereTarih(d);
  }
  function tarihEkle(tarih, gun) {
    const d = new Date(tarih + "T00:00:00");
    d.setDate(d.getDate() + gun);
    return yereTarih(d);
  }
  function ayKeyOf(y, m0) { const d = new Date(y, m0, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  function tarihKisa(tarih) { const [, m, g] = tarih.split("-"); return `${parseInt(g, 10)} ${AYLAR[parseInt(m, 10) - 1].slice(0, 3)}`; }

  function periyotKey(tip, tarih) {
    if (tip === "gun") return tarih;
    if (tip === "ay") return tarih.slice(0, 7);
    if (tip === "yil") return tarih.slice(0, 4);
    return haftaBasi(tarih);
  }
  function periyotEtiket(tip, key) {
    if (tip === "gun") return tarihUzun(key);
    if (tip === "ay") return ayEtiket(key);
    if (tip === "yil") return key + " yılı";
    return tarihKisa(key) + " – " + tarihUzun(tarihEkle(key, 6));
  }
  function trendEtiket(tip, key) {
    if (tip === "gun") return String(parseInt(key.split("-")[2], 10));
    if (tip === "ay") return AYLAR[parseInt(key.split("-")[1], 10) - 1].slice(0, 3);
    if (tip === "yil") return key;
    return tarihKisa(key);
  }
  function periyotListesi(tip, adet) {
    const arr = [];
    const now = new Date();
    const buY = now.getFullYear(), buM = now.getMonth();
    for (let i = adet - 1; i >= 0; i--) {
      if (tip === "gun") { const d = new Date(now); d.setDate(now.getDate() - i); arr.push(yereTarih(d)); }
      else if (tip === "hafta") { const d = new Date(now); d.setDate(now.getDate() - i * 7); arr.push(haftaBasi(yereTarih(d))); }
      else if (tip === "ay") { arr.push(ayKeyOf(buY, buM - i)); }
      else { arr.push(String(buY - i)); }
    }
    return arr;
  }
  function doldurPeriyotFiltre(sel, all, tip) {
    const keys = [...new Set(all.map((h) => periyotKey(tip, h.tarih)))];
    const buKey = periyotKey(tip, bugun());
    if (!keys.includes(buKey)) keys.push(buKey);
    keys.sort().reverse();
    const onceki = sel.value;
    sel.innerHTML = keys.map((k) => `<option value="${k}">${escapeHtml(periyotEtiket(tip, k))}</option>`).join("");
    sel.value = (onceki && keys.includes(onceki)) ? onceki : keys[0];
  }

  // ---- Bakiye matematiği ----
  function isaretli(h) { return h.tip === "borc" ? h.tutar : -h.tutar; }
  function cariHareketleri(cariId) { return getHareketler().filter((h) => h.cariId === cariId); }
  function cariBakiye(cariId) { return cariHareketleri(cariId).reduce((s, h) => s + isaretli(h), 0); }
  function toplamTip(arr, tip) { return arr.filter((h) => h.tip === tip).reduce((s, h) => s + h.tutar, 0); }

  // Bakiye metni + renk sınıfı. Pozitif = BB (cari borçlu = bizim alacağımız = pos/yeşil)
  function bakiyeMetni(bak, suffix) {
    const yuvarli = Math.round(bak * 100) / 100;
    let txt = fmt.format(Math.abs(yuvarli));
    if (suffix) {
      if (yuvarli > 0) txt += " BB";
      else if (yuvarli < 0) txt += " AB";
    } else if (yuvarli < 0) {
      txt = "−" + txt;
    }
    const cls = yuvarli > 0 ? "pos" : (yuvarli < 0 ? "neg" : "");
    return { txt, cls };
  }

  function vadesiGecti(h) {
    return h.tip === "borc" && h.vade && h.vade < bugun();
  }

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 1900);
  }

  // ---- Görünüm yönetimi ----
  function showView(name) {
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    $("view-" + name).classList.add("active");
    document.querySelectorAll("nav.tabs button").forEach((b) =>
      b.classList.toggle("active", b.dataset.view === name));
    $("btn-back").classList.toggle("show", name === "detay");
    $("fab").classList.toggle("hidden", name === "rapor" || name === "ayar");
    window.scrollTo(0, 0);
    if (name === "ozet") { setBaslik("📒 Cari Hesap Defteri", "Müşteri · kiracı · borç-alacak takibi"); renderOzet(); }
    if (name === "cari") { setBaslik("👥 Cariler", "Tüm cari hesaplar"); renderCariListe(); }
    if (name === "detay") renderDetay();
    if (name === "rapor") { setBaslik("📈 Raporlar", "Dönemsel borç & alacak"); renderRapor(); }
    if (name === "ayar") { setBaslik("⚙️ Ayarlar", "Yedekleme · grup · kategori"); renderAyar(); }
  }
  function setBaslik(t, s) { $("header-title").textContent = t; $("header-sub").textContent = s; }

  // ---- ÖZET ----
  function renderOzet() {
    const cariler = getCariler();
    const bakiyeler = cariler.map((c) => ({ c, bak: cariBakiye(c.id) }));
    const toplamAlacak = bakiyeler.reduce((s, x) => s + (x.bak > 0 ? x.bak : 0), 0);
    const toplamBorc = bakiyeler.reduce((s, x) => s + (x.bak < 0 ? -x.bak : 0), 0);

    $("ozet-alacak").textContent = fmt.format(toplamAlacak);
    $("ozet-borc").textContent = fmt.format(toplamBorc);
    $("ozet-cari-adet").textContent = String(cariler.length);

    // Vadesi geçmiş borcu olan ve hâlâ bize borçlu cariler
    let vadeTutar = 0;
    bakiyeler.forEach((x) => {
      if (x.bak > 0 && cariHareketleri(x.c.id).some(vadesiGecti)) vadeTutar += x.bak;
    });
    $("ozet-vade").textContent = fmt.format(vadeTutar);

    const sirali = bakiyeler.filter((x) => x.bak > 0).sort((a, b) => b.bak - a.bak).slice(0, 8);
    const maxBak = sirali.length ? sirali[0].bak : 0;
    $("ozet-bars").innerHTML = sirali.length ? sirali.map((x) => {
      const yuzde = maxBak > 0 ? Math.round((x.bak / maxBak) * 100) : 0;
      return `<div class="bar-item">
        <div class="bar-head"><span class="b-cat">${grupIkon(x.c.grup)} ${escapeHtml(x.c.ad)}</span>
        <span class="b-val">${fmt.format(x.bak)} BB</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${yuzde}%"></div></div>
      </div>`;
    }).join("") : '<div class="empty">Bakiyesi olan cari yok.</div>';
  }

  // ---- CARİLER ----
  function renderCariListe() {
    const cariler = getCariler();
    const fGrup = $("f-grup");
    const gruplar = getGruplar();
    const oncekiGrup = fGrup.value;
    fGrup.innerHTML = '<option value="">Tüm gruplar</option>' +
      gruplar.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join("");
    if (oncekiGrup) fGrup.value = oncekiGrup;

    const ara = ($("cari-ara").value || "").trim().toLocaleLowerCase("tr");
    let liste = cariler.slice();
    if (fGrup.value) liste = liste.filter((c) => c.grup === fGrup.value);
    if (ara) liste = liste.filter((c) =>
      [c.ad, c.kod, c.grup, c.telefon].some((v) => (v || "").toLocaleLowerCase("tr").includes(ara)));

    liste.sort((a, b) => Math.abs(cariBakiye(b.id)) - Math.abs(cariBakiye(a.id)));

    $("cari-baslik").textContent = liste.length + " cari";
    $("cari-liste").innerHTML = liste.length ? liste.map(cariRowHTML).join("") :
      '<div class="empty">' + (cariler.length ? "Eşleşen cari yok." : "Henüz cari yok. Sağ alttaki + ile ekleyin.") + "</div>";

    $("cari-liste").querySelectorAll("[data-cari]").forEach((el) =>
      el.onclick = () => { seciliCari = el.dataset.cari; detaySekme = "genel"; showView("detay"); });
  }

  function cariRowHTML(c) {
    const bak = cariBakiye(c.id);
    const bm = bakiyeMetni(bak, true);
    const altlar = [c.kod, c.grup].filter(Boolean).join(" · ");
    const vadeli = bak > 0 && cariHareketleri(c.id).some(vadesiGecti);
    return `<div class="row tap" data-cari="${c.id}">
      <div class="dot">${grupIkon(c.grup)}</div>
      <div class="mid">
        <div class="t">${escapeHtml(c.ad)}${vadeli ? ' <span class="badge uyari">vade geçti</span>' : ""}</div>
        <div class="s">${escapeHtml(altlar) || "&nbsp;"}</div>
      </div>
      <div class="amt ${bm.cls}">${bm.txt}</div>
    </div>`;
  }

  // ---- CARİ DETAY ----
  function renderDetay() {
    const c = getCariler().find((x) => x.id === seciliCari);
    if (!c) { showView("cari"); return; }
    setBaslik("📇 Cari Hesap Kartı", c.kod ? c.kod + " · " + c.grup : c.grup || "Cari");

    $("detay-ikon").textContent = grupIkon(c.grup);
    $("detay-ad").textContent = c.ad;
    $("detay-meta").innerHTML = [c.kod, c.grup].filter(Boolean).map(escapeHtml).join(" · ");
    const iletisim = [];
    if (c.telefon) iletisim.push("📞 " + escapeHtml(c.telefon));
    if (c.adres) iletisim.push("📍 " + escapeHtml(c.adres));
    if (c.aciklama) iletisim.push("📝 " + escapeHtml(c.aciklama));
    $("detay-iletisim").innerHTML = iletisim.join("<br>");

    const bak = cariBakiye(c.id);
    const bm = bakiyeMetni(bak, true);
    const elB = $("detay-bakiye");
    elB.textContent = bm.txt;
    elB.className = "val " + bm.cls;

    const hareketler = cariHareketleri(c.id);
    $("detay-t-borc").textContent = fmt.format(toplamTip(hareketler, "borc"));
    $("detay-t-alacak").textContent = fmt.format(toplamTip(hareketler, "alacak"));

    // alt sekme görünürlüğü
    $("detay-genel").classList.toggle("hidden", detaySekme !== "genel");
    $("detay-aylik").classList.toggle("hidden", detaySekme !== "aylik");
    document.querySelectorAll("#detay-seg button").forEach((b) =>
      b.classList.toggle("active", b.dataset.sub === detaySekme));

    if (detaySekme === "genel") renderHareketListe(hareketler);
    else renderAylik(hareketler);
  }

  function renderHareketListe(hareketler) {
    const liste = hareketler.slice().sort((a, b) =>
      (b.tarih === a.tarih ? (b._o || 0) - (a._o || 0) : b.tarih < a.tarih ? -1 : 1));
    $("detay-hareket-adet").textContent = liste.length + " hareket";
    $("detay-hareketler").innerHTML = liste.length ? liste.map(hareketRowHTML).join("") :
      '<div class="empty">Henüz hareket yok. Sağ alttaki + ile ekleyin.</div>';

    $("detay-hareketler").querySelectorAll("[data-edit]").forEach((b) =>
      b.onclick = () => openIslemModal(b.dataset.edit));
    $("detay-hareketler").querySelectorAll("[data-del]").forEach((b) =>
      b.onclick = () => silHareket(b.dataset.del));
  }

  function hareketRowHTML(h) {
    const isBorc = h.tip === "borc";
    const sign = isBorc ? "+" : "−"; // borç bakiyeyi artırır
    let alt = tarihUzun(h.tarih);
    if (h.aciklama) alt += " · " + escapeHtml(h.aciklama);
    let vadeRozet = "";
    if (h.vade) {
      const gecti = vadesiGecti(h);
      vadeRozet = ` <span class="badge ${gecti ? "uyari" : ""}">${gecti ? "⚠️ vade " : "vade "}${tarihUzun(h.vade)}</span>`;
    }
    return `<div class="row">
      <div class="dot ${isBorc ? "borc" : "alacak"}">${katIkon(h.kategori)}</div>
      <div class="mid">
        <div class="t">${escapeHtml(h.kategori)}${vadeRozet}</div>
        <div class="s">${alt}</div>
      </div>
      <div class="amt ${isBorc ? "borc" : "alacak"}">${sign}${fmt.format(h.tutar)}</div>
      <div class="acts">
        <button class="icon-btn" data-edit="${h.id}" aria-label="Düzenle">✏️</button>
        <button class="icon-btn" data-del="${h.id}" aria-label="Sil">🗑️</button>
      </div>
    </div>`;
  }

  function silHareket(id) {
    if (!confirm("Bu hareketi silmek istediğinize emin misiniz?")) return;
    setHareketler(getHareketler().filter((x) => x.id !== id));
    toast("Hareket silindi");
    renderDetay();
  }

  // ---- AYLIK tablo (görseldeki Cari Hesap Kartı) ----
  function renderAylik(hareketler) {
    const sel = $("detay-yil");
    const yillar = [...new Set(hareketler.map((h) => h.tarih.slice(0, 4)))];
    const buYil = String(new Date().getFullYear());
    if (!yillar.includes(buYil)) yillar.push(buYil);
    yillar.sort().reverse();
    const onceki = sel.value;
    sel.innerHTML = yillar.map((y) => `<option value="${y}">${y}</option>`).join("");
    sel.value = (onceki && yillar.includes(onceki)) ? onceki : yillar[0];

    const yil = sel.value;
    let tB = 0, tA = 0;
    let satirlar = "";
    for (let m = 0; m < 12; m++) {
      const key = yil + "-" + String(m + 1).padStart(2, "0");
      const ayHar = hareketler.filter((h) => h.tarih.slice(0, 7) === key);
      const borc = toplamTip(ayHar, "borc");
      const alacak = toplamTip(ayHar, "alacak");
      const bak = borc - alacak;
      tB += borc; tA += alacak;
      const dolu = ayHar.length > 0;
      const bm = bakiyeMetni(bak, false);
      satirlar += `<tr class="${dolu ? "dolu" : ""}">
        <td class="ay">${AYLAR[m]}</td>
        <td class="num borc ${borc ? "" : "bos"}">${fmt.format(borc)}</td>
        <td class="num alacak ${alacak ? "" : "bos"}">${fmt.format(alacak)}</td>
        <td class="num ${bm.cls} ${bak ? "" : "bos"}">${bm.txt}</td>
      </tr>`;
    }
    $("aylik-govde").innerHTML = satirlar;

    const tBak = tB - tA;
    const tbm = bakiyeMetni(tBak, true);
    $("aylik-toplam").innerHTML = `<tr>
      <td class="ay">Toplam</td>
      <td class="num borc">${fmt.format(tB)}</td>
      <td class="num alacak">${fmt.format(tA)}</td>
      <td class="num ${tbm.cls}">${tbm.txt}</td>
    </tr>`;
  }

  // ---- RAPORLAR ----
  function renderRapor() {
    const all = getHareketler();
    const rAy = $("r-ay");
    doldurPeriyotFiltre(rAy, all, periyotTip);

    const key = rAy.value;
    const secili = all.filter((h) => periyotKey(periyotTip, h.tarih) === key);
    const borcToplam = toplamTip(secili, "borc");
    $("r-borc").textContent = fmt.format(borcToplam);
    $("r-alacak").textContent = fmt.format(toplamTip(secili, "alacak"));

    // Borç hareketlerinin kategori kırılımı
    const borcKayit = secili.filter((h) => h.tip === "borc");
    const grup = {};
    borcKayit.forEach((h) => { grup[h.kategori] = (grup[h.kategori] || 0) + h.tutar; });
    const sirali = Object.entries(grup).sort((a, b) => b[1] - a[1]);
    $("r-bars").innerHTML = sirali.length ? sirali.map(([kat, val]) => {
      const yuzde = borcToplam > 0 ? Math.round((val / borcToplam) * 100) : 0;
      return `<div class="bar-item">
        <div class="bar-head"><span class="b-cat">${katIkon(kat)} ${escapeHtml(kat)}</span>
        <span class="b-val">${fmt.format(val)} · %${yuzde}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${yuzde}%"></div></div>
      </div>`;
    }).join("") : '<div class="empty">Bu dönemde borç hareketi yok.</div>';

    renderTrend(all, periyotTip);
  }

  function renderTrend(all, tip) {
    const adet = tip === "gun" ? 7 : tip === "hafta" ? 8 : tip === "ay" ? 6 : 5;
    const keys = periyotListesi(tip, adet);
    const borc = keys.map((k) => toplamTip(all.filter((h) => periyotKey(tip, h.tarih) === k), "borc"));
    const alacak = keys.map((k) => toplamTip(all.filter((h) => periyotKey(tip, h.tarih) === k), "alacak"));
    const max = Math.max(...borc, ...alacak, 1);

    const basliklar = {
      gun: "Günlük değişim (son 7 gün)", hafta: "Haftalık değişim (son 8 hafta)",
      ay: "Aylık değişim (son 6 ay)", yil: "Yıllık değişim (son 5 yıl)"
    };
    $("r-trend-baslik").textContent = basliklar[tip];

    if (borc.every((x) => x === 0) && alacak.every((x) => x === 0)) {
      $("r-trend").innerHTML = '<div class="empty">Bu aralıkta hareket yok.</div>';
      return;
    }

    const W = 320, H = 172, pad = 8, gw = (W - pad * 2) / keys.length, base = H - 26;
    let bars = "";
    keys.forEach((k, i) => {
      const cx = pad + i * gw;
      const bw = gw * 0.32;
      const bx = cx + gw * 0.12;
      const ax = bx + bw + gw * 0.06;
      const bh = (borc[i] / max) * (base - 22);
      const ah = (alacak[i] / max) * (base - 22);
      bars += `<rect x="${bx.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(bh, 0).toFixed(1)}" rx="3" fill="#dc2626"/>`;
      bars += `<rect x="${ax.toFixed(1)}" y="${(base - ah).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(ah, 0).toFixed(1)}" rx="3" fill="#16a34a"/>`;
      bars += `<text x="${(cx + gw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="9" fill="#64748b">${escapeHtml(trendEtiket(tip, k))}</text>`;
    });
    const legend =
      `<rect x="${pad}" y="2" width="10" height="10" rx="2" fill="#dc2626"/><text x="${pad + 14}" y="11" font-size="10" fill="#64748b">Borç</text>` +
      `<rect x="${pad + 56}" y="2" width="10" height="10" rx="2" fill="#16a34a"/><text x="${pad + 70}" y="11" font-size="10" fill="#64748b">Alacak</text>`;
    $("r-trend").innerHTML =
      `<svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet" role="img">${legend}${bars}</svg>`;
  }

  // ---- AYARLAR ----
  function renderAyar() {
    // Gruplar
    const gruplar = getGruplar();
    const cariler = getCariler();
    $("grup-liste").innerHTML = gruplar.map((g) => {
      const adet = cariler.filter((c) => c.grup === g).length;
      return `<div class="row">
        <div class="dot">${grupIkon(g)}</div>
        <div class="mid"><div class="t">${escapeHtml(g)}</div><div class="s">${adet} cari</div></div>
        <div class="acts"><button class="icon-btn" data-grupdel="${escapeHtml(g)}" aria-label="Sil">🗑️</button></div>
      </div>`;
    }).join("");
    $("grup-liste").querySelectorAll("[data-grupdel]").forEach((b) =>
      b.onclick = () => silGrup(b.dataset.grupdel));

    // Kategoriler
    const k = getKategoriler();
    const all = getHareketler();
    const grupHtml = (tip) => k[tip].map((kat) => {
      const adet = all.filter((h) => h.kategori === kat && h.tip === tip).length;
      return `<div class="row">
        <div class="dot ${tip === "borc" ? "borc" : "alacak"}">${katIkon(kat)}</div>
        <div class="mid"><div class="t">${escapeHtml(kat)}</div><div class="s">${adet} hareket</div></div>
        <div class="acts"><button class="icon-btn" data-katdel-tip="${tip}" data-katdel="${escapeHtml(kat)}" aria-label="Sil">🗑️</button></div>
      </div>`;
    }).join("");
    $("kat-liste").innerHTML =
      `<div class="kat-grup">Borç kategorileri</div>${grupHtml("borc")}` +
      `<div class="kat-grup">Alacak kategorileri</div>${grupHtml("alacak")}`;
    $("kat-liste").querySelectorAll("[data-katdel]").forEach((b) =>
      b.onclick = () => silKategori(b.dataset.katdelTip, b.dataset.katdel));
  }

  function grupEkle() {
    const inp = $("grup-yeni");
    const ad = inp.value.trim();
    if (!ad) return;
    const gruplar = getGruplar();
    if (gruplar.some((g) => g.toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr"))) { toast("Bu grup zaten var"); return; }
    gruplar.push(ad);
    setGruplar(gruplar);
    inp.value = "";
    toast("Grup eklendi");
    renderAyar();
  }
  function silGrup(ad) {
    const kullanim = getCariler().filter((c) => c.grup === ad).length;
    if (!confirm(kullanim ? `"${ad}" grubunda ${kullanim} cari var. Grup silinsin mi? (Cariler silinmez.)` : `"${ad}" grubu silinsin mi?`)) return;
    setGruplar(getGruplar().filter((g) => g !== ad));
    toast("Grup silindi");
    renderAyar();
  }

  function katEkle() {
    const tip = $("kat-tip").value;
    const inp = $("kat-yeni");
    const ad = inp.value.trim();
    if (!ad) return;
    const k = getKategoriler();
    if (k[tip].some((x) => x.toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr"))) { toast("Bu kategori zaten var"); return; }
    k[tip].push(ad);
    setKategoriler(k);
    inp.value = "";
    toast("Kategori eklendi");
    renderAyar();
  }
  function silKategori(tip, ad) {
    const kullanim = getHareketler().filter((h) => h.kategori === ad && h.tip === tip).length;
    if (!confirm(kullanim ? `"${ad}" kategorisinde ${kullanim} hareket var. Silinsin mi? (Hareketler silinmez.)` : `"${ad}" kategorisi silinsin mi?`)) return;
    const k = getKategoriler();
    k[tip] = k[tip].filter((x) => x !== ad);
    setKategoriler(k);
    toast("Kategori silindi");
    renderAyar();
  }

  // ---- Cari modal ----
  function openCariModal(id) {
    $("form-cari").reset();
    const grupSel = $("c-grup");
    grupSel.innerHTML = getGruplar().map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join("");
    if (id) {
      const c = getCariler().find((x) => x.id === id);
      if (!c) return;
      $("modal-cari-baslik").textContent = "Cariyi Düzenle";
      $("c-id").value = c.id;
      $("c-ad").value = c.ad;
      $("c-kod").value = c.kod || "";
      if (c.grup) grupSel.value = c.grup;
      $("c-telefon").value = c.telefon || "";
      $("c-adres").value = c.adres || "";
      $("c-aciklama").value = c.aciklama || "";
    } else {
      $("modal-cari-baslik").textContent = "Yeni Cari";
      $("c-id").value = "";
      $("c-kod").value = sonrakiKod();
    }
    $("modal-cari-back").classList.add("open");
    setTimeout(() => $("c-ad").focus(), 100);
  }
  function closeCariModal() { $("modal-cari-back").classList.remove("open"); }

  function kaydetCari(e) {
    e.preventDefault();
    const ad = $("c-ad").value.trim();
    if (!ad) { toast("Cari adı gerekli"); return; }
    const id = $("c-id").value;
    const cariler = getCariler();
    const rec = {
      id: id || uid(),
      kod: $("c-kod").value.trim(),
      ad: ad,
      grup: $("c-grup").value,
      telefon: $("c-telefon").value.trim(),
      adres: $("c-adres").value.trim(),
      aciklama: $("c-aciklama").value.trim(),
      _o: Date.now()
    };
    if (id) {
      const i = cariler.findIndex((c) => c.id === id);
      if (i >= 0) { rec._o = cariler[i]._o || Date.now(); cariler[i] = rec; }
    } else {
      cariler.push(rec);
      seciliCari = rec.id;
    }
    setCariler(cariler);
    closeCariModal();
    toast(id ? "Cari güncellendi" : "Cari eklendi");
    if (id || document.querySelector(".view.active").id === "view-detay") { showView("detay"); }
    else { detaySekme = "genel"; showView("detay"); }
  }

  function silCari(id) {
    const c = getCariler().find((x) => x.id === id);
    if (!c) return;
    const adet = cariHareketleri(id).length;
    if (!confirm(`"${c.ad}" carisi${adet ? " ve " + adet + " hareketi" : ""} kalıcı olarak silinecek. Emin misiniz?`)) return;
    setCariler(getCariler().filter((x) => x.id !== id));
    setHareketler(getHareketler().filter((h) => h.cariId !== id));
    toast("Cari silindi");
    showView("cari");
  }

  // ---- İşlem modal ----
  function setTip(tip) {
    $("i-tip").value = tip;
    document.querySelectorAll("#tip-seg button").forEach((b) =>
      b.classList.toggle("active", b.dataset.tip === tip));
    doldurKategori(tip, $("i-kategori").value);
    $("i-vade-wrap").classList.toggle("hidden", tip !== "borc");
  }
  function doldurKategori(tip, secili) {
    const sel = $("i-kategori");
    const kats = katAdlari(tip);
    sel.innerHTML = kats.map((k) => `<option value="${escapeHtml(k)}">${katIkon(k)} ${escapeHtml(k)}</option>`).join("");
    if (secili && kats.includes(secili)) sel.value = secili;
  }
  function doldurCariSecimi(seciliId) {
    const sel = $("i-cari");
    const cariler = getCariler();
    sel.innerHTML = cariler.map((c) =>
      `<option value="${c.id}">${escapeHtml(c.ad)}${c.kod ? " (" + escapeHtml(c.kod) + ")" : ""}</option>`).join("");
    if (seciliId && cariler.some((c) => c.id === seciliId)) sel.value = seciliId;
  }

  function openIslemModal(id) {
    if (!getCariler().length) { toast("Önce bir cari ekleyin"); openCariModal(null); return; }
    $("form-islem").reset();
    doldurCariSecimi(seciliCari);
    // Cari detayındayken cari sabit; Özet'ten eklerken seçici görünür
    const detaydan = document.querySelector(".view.active").id === "view-detay";
    $("i-cari-wrap").classList.toggle("hidden", detaydan && !!seciliCari);

    if (id) {
      const h = getHareketler().find((x) => x.id === id);
      if (!h) return;
      $("modal-islem-baslik").textContent = "İşlemi Düzenle";
      $("i-id").value = h.id;
      doldurCariSecimi(h.cariId);
      setTip(h.tip);
      doldurKategori(h.tip, h.kategori);
      $("i-tutar").value = h.tutar;
      $("i-tarih").value = h.tarih;
      $("i-vade").value = h.vade || "";
      $("i-aciklama").value = h.aciklama || "";
    } else {
      $("modal-islem-baslik").textContent = "İşlem Ekle";
      $("i-id").value = "";
      setTip("borc");
      $("i-tarih").value = bugun();
    }
    $("modal-islem-back").classList.add("open");
    setTimeout(() => $("i-tutar").focus(), 100);
  }
  function closeIslemModal() { $("modal-islem-back").classList.remove("open"); }

  function kaydetIslem(e) {
    e.preventDefault();
    const tutar = parseFloat(String($("i-tutar").value).replace(",", "."));
    if (!(tutar > 0)) { toast("Geçerli bir tutar girin"); return; }
    const cariId = $("i-cari").value;
    if (!cariId) { toast("Cari seçin"); return; }
    const id = $("i-id").value;
    const tip = $("i-tip").value;
    const all = getHareketler();
    const rec = {
      id: id || uid(),
      cariId: cariId,
      tip: tip,
      kategori: $("i-kategori").value,
      tutar: Math.round(tutar * 100) / 100,
      tarih: $("i-tarih").value || bugun(),
      vade: tip === "borc" ? ($("i-vade").value || "") : "",
      aciklama: $("i-aciklama").value.trim(),
      _o: Date.now()
    };
    if (id) {
      const i = all.findIndex((h) => h.id === id);
      if (i >= 0) { rec._o = all[i]._o || Date.now(); all[i] = rec; }
    } else {
      all.push(rec);
    }
    setHareketler(all);
    seciliCari = cariId;
    closeIslemModal();
    toast(id ? "İşlem güncellendi" : (tip === "borc" ? "Borç eklendi" : "Alacak (tahsilat) eklendi"));
    const aktif = document.querySelector(".view.active").id.replace("view-", "");
    showView(aktif === "ozet" || aktif === "cari" ? "detay" : aktif);
  }

  // ---- Dışa / içe aktarma ----
  function indir(adi, icerik, tip) {
    const blob = new Blob([icerik], { type: tip });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = adi;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function csvHucre(s) {
    s = String(s == null ? "" : s);
    if (/[";\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function disaCSV() {
    const all = getHareketler().slice().sort((a, b) => (a.tarih < b.tarih ? -1 : 1));
    if (!all.length) { toast("Dışa aktarılacak veri yok"); return; }
    const cariMap = {};
    getCariler().forEach((c) => { cariMap[c.id] = c; });
    const head = ["Tarih", "Cari Kodu", "Cari Adı", "Grup", "Tür", "Kategori", "Tutar", "Vade", "Açıklama"];
    const satirlar = all.map((h) => {
      const c = cariMap[h.cariId] || {};
      return [
        h.tarih, c.kod || "", c.ad || "", c.grup || "",
        h.tip === "borc" ? "Borç" : "Alacak", h.kategori,
        h.tutar.toFixed(2).replace(".", ","), h.vade || "", h.aciklama || ""
      ];
    });
    const csv = [head, ...satirlar].map((r) => r.map(csvHucre).join(";")).join("\r\n");
    indir(`cari-hareketler-${bugun()}.csv`, "﻿" + csv, "text/csv;charset=utf-8");
    toast("CSV indirildi");
  }
  function disaJSON() {
    const veri = {
      uygulama: "Cari Hesap Defteri",
      surum: 1,
      tarih: new Date().toISOString(),
      gruplar: getGruplar(),
      kategoriler: getKategoriler(),
      cariler: getCariler(),
      hareketler: getHareketler()
    };
    indir(`cari-yedek-${bugun()}.json`, JSON.stringify(veri, null, 2), "application/json");
    toast("Yedek indirildi");
  }
  function iceJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const veri = JSON.parse(reader.result);
        if (!Array.isArray(veri.cariler) || !Array.isArray(veri.hareketler)) throw new Error("biçim");
        const birlestir = confirm(
          "Geri yükleme:\n\n[Tamam] = Mevcut verilerle birleştir\n[İptal] = Mevcut verileri tamamen değiştir"
        );
        let cariler = birlestir ? getCariler() : [];
        let hareketler = birlestir ? getHareketler() : [];
        const cariIdler = new Set(cariler.map((c) => c.id));
        const idEsle = {}; // eski id -> yeni id
        veri.cariler.forEach((c) => {
          if (!c || !c.ad) return;
          let yeniId = c.id;
          if (!yeniId || cariIdler.has(yeniId)) yeniId = uid();
          idEsle[c.id] = yeniId;
          cariIdler.add(yeniId);
          cariler.push({
            id: yeniId, kod: c.kod || "", ad: c.ad, grup: c.grup || "",
            telefon: c.telefon || "", adres: c.adres || "", aciklama: c.aciklama || "",
            _o: c._o || Date.now()
          });
        });
        const harIdler = new Set(hareketler.map((h) => h.id));
        let eklenen = 0;
        veri.hareketler.forEach((h) => {
          if (!h || h.tutar == null || !h.tarih) return;
          const cariId = idEsle[h.cariId] || h.cariId;
          if (!cariIdler.has(cariId)) return; // sahipsiz hareketi atla
          let hid = h.id;
          if (!hid || harIdler.has(hid)) hid = uid();
          harIdler.add(hid);
          hareketler.push({
            id: hid, cariId: cariId,
            tip: h.tip === "alacak" ? "alacak" : "borc",
            kategori: h.kategori || "Diğer",
            tutar: Number(h.tutar) || 0,
            tarih: String(h.tarih).slice(0, 10),
            vade: h.vade ? String(h.vade).slice(0, 10) : "",
            aciklama: h.aciklama || "",
            _o: h._o || Date.now()
          });
          eklenen++;
        });
        setCariler(cariler);
        setHareketler(hareketler);
        // grup ve kategorileri birleştir
        if (Array.isArray(veri.gruplar)) setGruplar([...new Set([...getGruplar(), ...veri.gruplar])]);
        if (veri.kategoriler) {
          const k = getKategoriler();
          ["borc", "alacak"].forEach((t) => {
            if (Array.isArray(veri.kategoriler[t])) k[t] = [...new Set([...k[t], ...veri.kategoriler[t]])];
          });
          setKategoriler(k);
        }
        toast(eklenen + " hareket geri yüklendi");
        showView("ozet");
      } catch (err) {
        alert("Dosya okunamadı. Geçerli bir yedek (JSON) dosyası seçtiğinizden emin olun.");
      }
    };
    reader.readAsText(file);
  }

  function tumunuSil() {
    if (!confirm("TÜM cariler, hareketler, grup ve kategoriler kalıcı olarak silinecek. Emin misiniz?")) return;
    if (!confirm("Bu işlem geri alınamaz. Devam edilsin mi?")) return;
    [LS_CARI, LS_HAREKET, LS_GRUP, LS_KATEGORI].forEach((k) => localStorage.removeItem(k));
    toast("Tüm veriler silindi");
    showView("ozet");
  }

  // ---- Güvenlik: HTML kaçışı ----
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---- Olay bağlama ----
  function bind() {
    document.querySelectorAll("nav.tabs button").forEach((b) =>
      b.onclick = () => showView(b.dataset.view));
    $("btn-back").onclick = () => showView("cari");

    $("fab").onclick = () => {
      const aktif = document.querySelector(".view.active").id;
      if (aktif === "view-detay") openIslemModal(null);
      else if (aktif === "view-cari") openCariModal(null);
      else if (aktif === "view-ozet") openCariModal(null);
      else openCariModal(null);
    };
    $("btn-cari-ekle").onclick = () => openCariModal(null);
    $("btn-islem-ekle").onclick = () => { seciliCari = null; openIslemModal(null); };

    // Cari detay
    $("detay-duzenle").onclick = () => openCariModal(seciliCari);
    $("detay-sil").onclick = () => silCari(seciliCari);
    document.querySelectorAll("#detay-seg button").forEach((b) =>
      b.onclick = () => { detaySekme = b.dataset.sub; renderDetay(); });
    $("detay-yil").onchange = () => renderAylik(cariHareketleri(seciliCari));

    // Cari liste filtre
    $("cari-ara").oninput = renderCariListe;
    $("f-grup").onchange = renderCariListe;

    // Cari modal
    $("btn-cari-iptal").onclick = closeCariModal;
    $("modal-cari-back").onclick = (e) => { if (e.target === $("modal-cari-back")) closeCariModal(); };
    $("form-cari").onsubmit = kaydetCari;

    // İşlem modal
    document.querySelectorAll("#tip-seg button").forEach((b) =>
      b.onclick = () => setTip(b.dataset.tip));
    $("btn-islem-iptal").onclick = closeIslemModal;
    $("modal-islem-back").onclick = (e) => { if (e.target === $("modal-islem-back")) closeIslemModal(); };
    $("form-islem").onsubmit = kaydetIslem;

    // Rapor
    $("r-ay").onchange = renderRapor;
    document.querySelectorAll("#periyot-seg button").forEach((b) =>
      b.onclick = () => {
        periyotTip = b.dataset.p;
        document.querySelectorAll("#periyot-seg button").forEach((x) => x.classList.toggle("active", x === b));
        renderRapor();
      });

    // Ayarlar
    $("btn-csv").onclick = disaCSV;
    $("btn-json-out").onclick = disaJSON;
    $("btn-json-in").onclick = () => $("file-json").click();
    $("file-json").onchange = (e) => { if (e.target.files[0]) iceJSON(e.target.files[0]); e.target.value = ""; };
    $("btn-grup-ekle").onclick = grupEkle;
    $("grup-yeni").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); grupEkle(); } };
    $("btn-kat-ekle").onclick = katEkle;
    $("kat-yeni").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); katEkle(); } };
    $("btn-temizle").onclick = tumunuSil;
  }

  // ---- Başlat ----
  function init() {
    kaliciDepoIste(); // depolamayı kalıcı işaretlemeyi dene (beklemeden)
    getGruplar();
    getKategoriler();
    bind();
    showView("ozet");
    // Gizli sekme vb. durumda baştan uyar (kullanıcı veri girmeden önce).
    if (!depoCalisiyorMu()) setTimeout(depoHatasi, 400);
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () =>
        navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
