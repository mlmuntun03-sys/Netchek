(() => {
  const $ = (id) => document.getElementById(id);
  const STORE = "netcheck-last-result";
  const readResult = () => { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch { return null; } };
  const saveResult = (data) => localStorage.setItem(STORE, JSON.stringify(data));
  const fmt = (n) => Number.isFinite(Number(n)) ? Number(n).toFixed(1) : "—";

  async function getPublicIP() {
    try { const r = await fetch("https://api.ipify.org?format=json"); if (!r.ok) throw Error(); return (await r.json()).ip; }
    catch { return "Tidak tersedia"; }
  }
  function initHome() {
    const result = readResult();
    if (result) {
      $("home-down").innerHTML = `${fmt(result.download)} <small>Mbps</small>`;
      $("home-up").innerHTML = `${fmt(result.upload)} <small>Mbps</small>`;
      $("home-ping").innerHTML = `${Math.round(result.ping)} <small>ms</small>`;
      $("home-updated").textContent = new Date(result.date).toLocaleString("id-ID");
    }
    getPublicIP().then(ip => { if ($("home-ip")) $("home-ip").textContent = ip; });
  }
  function initAnalysis() {
    const range = $("users"), output = $("users-value");
    if (!range) return;
    range.addEventListener("input", () => output.textContent = `${range.value} perangkat`);
    $("analyze-btn").addEventListener("click", () => {
      const base = {video:5, "4k":25, game:5, meeting:8, browse:2, download:20};
      const labels = {video:"Streaming video HD", "4k":"Streaming video 4K", game:"Online gaming", meeting:"Video conference", browse:"Browsing & media sosial", download:"Download file besar"};
      const users = Number(range.value), activity = $("activity").value, total = base[activity] * users * 1.25;
      const min = Math.ceil(total), ideal = Math.ceil(total * 1.5);
      $("analysis-output").innerHTML = `<div class="recommendation"><p>ESTIMASI UNTUK ${users} PERANGKAT · ${labels[activity].toUpperCase()}</p><strong>${min}–${ideal} Mbps</strong><p>Disarankan tersedia minimal ${min} Mbps. Target nyaman sekitar ${ideal} Mbps untuk memberi ruang bagi aktivitas lain dan fluktuasi jaringan.</p></div>`;
    });
  }
  async function measureDownload() {
    const sizes = [1, 5, 10], samples = [];
    for (const mb of sizes) {
      const url = `https://speed.cloudflare.com/__down?bytes=${mb * 1024 * 1024}&_=${Date.now()}`;
      const start = performance.now(), response = await fetch(url, {cache:"no-store"});
      if (!response.ok) throw Error("Download test gagal");
      await response.arrayBuffer();
      const seconds = (performance.now() - start) / 1000;
      samples.push((mb * 8) / seconds);
    }
    return samples.sort((a,b)=>a-b)[Math.floor(samples.length/2)];
  }
  async function measureUpload() {
    const payload = new Blob([new Uint8Array(2 * 1024 * 1024)]);
    const start = performance.now();
    const response = await fetch("https://speed.cloudflare.com/__up", {method:"POST",body:payload,cache:"no-store"});
    if (!response.ok) throw Error("Upload test gagal");
    await response.arrayBuffer();
    return (2 * 8) / ((performance.now() - start) / 1000);
  }
  // Ping browser-based: gunakan fetch bila CORS tersedia, lalu fallback ke
  // pemuatan resource gambar (tetap mengukur waktu respons, bukan ICMP ping).
  async function pingFetch() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const start = performance.now();
    try {
      const response = await fetch(`https://speed.cloudflare.com/__down?bytes=0&_=${Date.now()}-${Math.random()}`, {
        cache: "no-store", mode: "cors", signal: controller.signal
      });
      if (!response.ok) throw new Error("Endpoint ping tidak merespons");
      return performance.now() - start;
    } finally { clearTimeout(timer); }
  }
  function pingImage() {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const start = performance.now();
      const timer = setTimeout(() => { image.src = ""; reject(new Error("Waktu respons habis")); }, 8000);
      image.onload = () => { clearTimeout(timer); resolve(performance.now() - start); };
      image.onerror = () => { clearTimeout(timer); reject(new Error("Endpoint latency tidak dapat dijangkau")); };
      image.src = `https://www.cloudflare.com/favicon.ico?_=${Date.now()}-${Math.random()}`;
    });
  }
  async function measurePing() {
    const times = [];
    for (let i = 0; i < 5; i++) {
      try { times.push(await pingFetch()); }
      catch { times.push(await pingImage()); }
    }
    times.sort((a,b) => a-b);
    return times[2];
  }
  function initSpeedtest() {
    const button = $("start-test"); if (!button) return;
    button.addEventListener("click", async () => {
      button.disabled = true; button.textContent = "Sedang menguji…";
      const status = $("test-status"), dial = $("dial-number"), label = $("dial-label");
      button.classList.add("is-testing");
      try {
        status.textContent = "Mengukur latency…"; label.textContent = "PING";
        const ping = await measurePing(); $("ping-value").textContent = Math.round(ping); dial.textContent = Math.round(ping);
        status.textContent = "Mengukur download…"; label.textContent = "DOWNLOAD";
        const download = await measureDownload(); $("download-value").textContent = fmt(download); dial.textContent = fmt(download);
        status.textContent = "Mengukur upload…"; label.textContent = "UPLOAD";
        const upload = await measureUpload(); $("upload-value").textContent = fmt(upload); dial.textContent = fmt(upload);
        const result = {download,upload,ping,date:new Date().toISOString()};
        saveResult(result); status.textContent = "Pengujian selesai. Hasil tersimpan di halaman Result.";
        label.textContent = "DONE";
      } catch (e) {
        status.textContent = "Pengujian gagal. Periksa koneksi internet atau coba lagi. (" + e.message + ")";
        label.textContent = "ERROR"; dial.textContent = "!";
      } finally {
        button.disabled = false;
        button.classList.remove("is-testing");
        button.innerHTML = 'Ulangi pengujian <span>↗</span>';
      }
    });
  }
  function initResult() {
    const result = readResult(), target = $("result-content"); if (!target) return;
    if (!result) return;
    target.innerHTML = `<div class="panel-head"><div><h2>Ringkasan speed test</h2><p class="muted small">Pengujian tersimpan pada perangkat ini.</p></div><span class="status-pill"><i></i> Tersimpan</span></div>
      <div class="result-grid"><div class="result-metric"><span>↓ DOWNLOAD</span><strong>${fmt(result.download)} <small>Mbps</small></strong></div><div class="result-metric"><span>↑ UPLOAD</span><strong>${fmt(result.upload)} <small>Mbps</small></strong></div><div class="result-metric"><span>◉ LATENCY</span><strong>${Math.round(result.ping)} <small>ms</small></strong></div></div>
      <p class="result-meta">Waktu pengujian: ${new Date(result.date).toLocaleString("id-ID")}</p>`;
    $("copy-result").addEventListener("click", async () => {
      const text = `NetCheck Speed Test\nDownload: ${fmt(result.download)} Mbps\nUpload: ${fmt(result.upload)} Mbps\nLatency: ${Math.round(result.ping)} ms\nTanggal: ${new Date(result.date).toLocaleString("id-ID")}`;
      try { await navigator.clipboard.writeText(text); $("copy-result").textContent = "Tersalin ✓"; } catch { $("copy-result").textContent = "Tidak dapat menyalin"; }
    });
    $("clear-result").addEventListener("click", () => { localStorage.removeItem(STORE); location.reload(); });
  }
  const issues = {
    slow:{title:"Internet terasa lambat",intro:"Periksa apakah masalah terjadi pada satu perangkat atau seluruh jaringan.",steps:["Jalankan speed test dan bandingkan hasilnya dengan paket internet yang digunakan.","Dekatkan perangkat ke router atau coba sambungkan melalui kabel LAN.","Hentikan sementara unduhan dan streaming pada perangkat lain.","Restart modem/router: matikan selama 30 detik, lalu nyalakan kembali.","Jika tetap lambat, hubungi penyedia layanan internet dan sertakan hasil pengujian."],note:"Kecepatan Wi-Fi dapat turun karena jarak, penghalang, interferensi, dan banyaknya perangkat."},
    disconnect:{title:"Koneksi sering terputus",intro:"Pemutusan koneksi bisa berasal dari router, sinyal, kabel, atau jaringan penyedia.",steps:["Periksa lampu indikator modem/router apakah menunjukkan gangguan.","Pastikan kabel daya, fiber/coax, dan LAN terpasang kuat.","Restart modem/router dan tunggu sampai indikator stabil.","Uji koneksi dengan perangkat lain untuk membandingkan gejalanya.","Catat waktu terputus dan hubungi ISP bila masalah berulang."],note:"Jangan melakukan reset pabrik sebelum menyimpan konfigurasi dari penyedia layanan."},
    wifi:{title:"Perangkat tidak bisa terhubung ke Wi-Fi",intro:"Mulai dari pemeriksaan sederhana pada perangkat dan router.",steps:["Pastikan Wi-Fi perangkat aktif dan mode pesawat nonaktif.","Periksa nama jaringan (SSID) dan masukkan kata sandi dengan benar.","Lupakan jaringan Wi-Fi lalu sambungkan kembali.","Restart Wi-Fi pada perangkat dan router.","Jika hanya satu perangkat yang gagal, periksa pengaturan jaringan perangkat tersebut."],note:"Pastikan router tidak membatasi jumlah perangkat atau memblokir perangkat melalui MAC filtering."},
    gaming:{title:"Ping tinggi saat bermain game",intro:"Ping dipengaruhi rute jaringan, kestabilan koneksi, dan beban jaringan.",steps:["Pilih server game yang paling dekat secara geografis.","Gunakan kabel LAN jika memungkinkan.","Hentikan sinkronisasi cloud, streaming, atau unduhan di jaringan.","Hindari VPN/proxy saat menguji, kecuali memang dibutuhkan.","Lakukan pengujian pada waktu berbeda untuk melihat pola kepadatan jaringan."],note:"Bandwidth besar tidak selalu berarti ping rendah. Stabilitas dan rute koneksi juga penting."},
    dns:{title:"Website tidak bisa dibuka",intro:"Jika koneksi internet aktif tetapi situs tertentu gagal dibuka, periksa DNS dan browser.",steps:["Coba buka beberapa website lain untuk memastikan masalahnya tidak hanya pada satu situs.","Muat ulang halaman dan coba jendela privat atau browser lain.","Restart router dan perangkat.","Periksa pengaturan DNS perangkat; gunakan DNS tepercaya jika memahami cara mengubahnya.","Jika hanya satu domain yang bermasalah, mungkin ada gangguan pada situs tersebut."],note:"Hindari mengunduh aplikasi atau sertifikat yang tidak dikenal untuk memperbaiki masalah DNS."}
  };
  function initTroubleshooting() {
    const detail = $("trouble-detail"); if (!detail) return;
    function show(key) {
      const item = issues[key];
      detail.innerHTML = `<h2>${item.title}</h2><p>${item.intro}</p><ol class="steps">${item.steps.map(s=>`<li>${s}</li>`).join("")}</ol><div class="note">${item.note}</div>`;
      document.querySelectorAll(".issue").forEach(b=>b.classList.toggle("active",b.dataset.issue===key));
    }
    document.querySelectorAll(".issue").forEach(b=>b.addEventListener("click",()=>show(b.dataset.issue)));
    show("slow");
  }
  document.addEventListener("DOMContentLoaded", () => {
    initHome(); initAnalysis(); initSpeedtest(); initResult(); initTroubleshooting();
  });
})();