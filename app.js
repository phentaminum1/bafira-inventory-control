/***************************
 * KONFIGURASI SUPABASE
 ***************************/
const SUPABASE_URL = "https://mqcldxsfpfwbwwuopvqd.supabase.co";
const SUPABASE_KEY = "sb_publishable_IL4PW6jnGgT2NrpFVWofqQ_y3MKnU_Y";

const supabaseClient = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

/***************************
 * PWA + NOTIFICATION
 ***************************/
async function requestNotificationPermission() {
  if (!("Notification" in window)) return;
  if (Notification.permission === "default") {
    await Notification.requestPermission();
  }
}
requestNotificationPermission();

/***************************
 * UTIL
 ***************************/
function generateUUID() {
  return crypto.randomUUID();
}

/***************************
 * SEARCshowbarang UTIL (TETAP ADA)
 ***************************/
function filterData(data, keyword, fields) {
  const key = keyword.toLowerCase();
  return data.filter(item =>
    fields.some(f =>
      String(item[f] ?? "")
        .toLowerCase()
        .includes(key)
    )
  );
}

/***************************
 * STATE
 ***************************/
let keranjang = [];
let keranjangMasuk = [];

let cacheBarang = [];
let cacheStok = [];
let cacheRiwayat = [];

/***************************
 * ROUTER (SPA)
 ***************************/
function go(menu) {
  const app = document.getElementById("app");
  app.innerHTML = "⏳ Memuat...";

  switch (menu) {
    case "barang": showBarang(); break;
    case "baku": showStok("BahanBaku"); break;
    case "penunjang": showStok("BahanPenunjang"); break;
    case "masuk": showStokMasuk(); break;
    case "pakai": showPakaiStok(); break;
    case "minimum": showNotifikasiStok(); break;
    case "riwayat-masuk": showRiwayatMasuk(); break;
    case "riwayat-produksi": showRiwayatProduksi(); break;
    case "export": showExportMenu(); break;

    default: app.innerHTML = "<p>Menu tidak ditemukan</p>";
  }
}

/***************************
 * VIEW STOK + SEARCH
 ***************************/
async function showStok(kategori) {
  const app = document.getElementById("app");
  app.innerHTML = "⏳ Memuat data...";

  const { data, error } = await supabaseClient
    .from("barang")
    .select("nama,satuan,stok,stok_min")
    .eq("kategori", kategori)
    .order("nama");

  if (error) {
    app.innerHTML = "❌ " + error.message;
    return;
  }

  cacheStok = data;

  app.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2>Stok ${kategori}</h2>
        <input type="text" placeholder="🔍 Cari..." oninput="filterStok(this.value)" style="padding:6px;width:200px">
      </div>

      <table>
        <thead>
          <tr><th>Nama</th><th>Stok</th><th>Satuan</th></tr>
        </thead>
        <tbody id="tabelStok"></tbody>
      </table>

      <small style="color:#B23A2E">🔴 Baris merah = stok di bawah minimum</small>
    </div>
  `;

  renderStok(cacheStok);
}

function filterStok(keyword) {
  renderStok(filterData(cacheStok, keyword, ["nama", "satuan"]));
}

function renderStok(data) {
  tabelStok.innerHTML = data.map(b => `
    <tr class="${b.stok < b.stok_min ? "tr-danger" : ""}">
      <td>${b.nama}</td>
      <td>${b.stok}</td>
      <td>${b.satuan}</td>
    </tr>
  `).join("");
}


/***************************
 * STOK MASUK (TANPA SEARCH)
 ***************************/
async function showStokMasuk() {
  keranjangMasuk = [];

  const { data } = await supabaseClient
    .from("barang")
    .select("id,nama")
    .order("nama");

  document.getElementById("app").innerHTML = `
    <div class="card">
      <h2>Stok Masuk</h2>

      <select id="barangMasuk">
        ${data.map(b => `<option value="${b.id}">${b.nama}</option>`).join("")}
      </select>

      <input type="number" id="jumlahMasuk" placeholder="Jumlah">
      <button onclick="tambahMasuk()">Tambah</button>

      <div id="listMasuk"></div>

      <input id="keteranganMasuk" placeholder="Contoh: Pembelian supplier">
      <button onclick="submitStokMasukBanyak()">Simpan Semua</button>
    </div>
  `;
}

function tambahMasuk() {
  const qty = Number(jumlahMasuk.value);

  if (qty <= 0) {
    alert("❌ Jumlah harus lebih dari 0");
    return;
  }

  keranjangMasuk.push({
    id: barangMasuk.value,
    nama: barangMasuk.selectedOptions[0].text,
    jumlah: qty
  });

  jumlahMasuk.value = "";
  renderKeranjangMasuk(); // ✅ SEKARANG JALAN
}

function renderKeranjangMasuk() {
  listMasuk.innerHTML =
    "<ul>" +
    keranjangMasuk.map((i, idx) => `
      <li>
        ${i.nama} — ${i.jumlah}
        <button onclick="hapusItemMasuk(${idx})"
          style="margin-left:8px;color:red">
          ❌
        </button>
      </li>
    `).join("") +
    "</ul>";
}

function hapusItemMasuk(index) {
  keranjangMasuk.splice(index, 1);
  renderKeranjangMasuk();
}

async function submitStokMasukBanyak() {
  if (keranjangMasuk.length === 0) {
    alert("❌ Keranjang masih kosong");
    return;
  }

  const batchId = generateUUID();
  const ket = keteranganMasuk.value;

  for (const i of keranjangMasuk) {
    await supabaseClient.rpc("stok_masuk", {
      p_id: i.id,
      p_jumlah: i.jumlah,
      p_keterangan: ket,
      p_batch_id: batchId
    });
  }

  alert("✅ Stok masuk tersimpan");

  // 🔄 RESET
  keranjangMasuk = [];
  renderKeranjangMasuk();

  cacheRiwayatMasuk = [];
  showRiwayatMasuk();
}


/***************************
 * PAKAI STOK (TANPA SEARCH)
 ***************************/
async function showPakaiStok() {
  keranjang = [];

  const { data } = await supabaseClient
    .from("barang")
    .select("id,nama,kategori")
    .order("kategori")
    .order("nama");

 document.getElementById("app").innerHTML = `
  <div class="card">
    <h2>Pakai Stok</h2>

    <select id="barang" onchange="cekStokDanToggle()">
      ${data.map(b => `<option value="${b.id}">[${b.kategori}] ${b.nama}</option>`).join("")}
    </select>

    <input
      type="number"
      id="jumlah"
      placeholder="Jumlah"
      oninput="cekStokDanToggle()"
    >

    <small id="infoStok" style="display:block; margin:6px 0;"></small>

    <button id="btnTambah" onclick="tambahKeKeranjang()">
      Tambah
    </button>

    <div id="list"></div>

    <input id="keterangan" placeholder="Contoh: Produksi tepung">
    <button onclick="submitPakaiStok()">Simpan Produksi</button>
  </div>
`;

}

async function tambahKeKeranjang() {
  const qty = Number(jumlah.value);

  if (qty <= 0) {
    alert("❌ Jumlah harus lebih dari 0");
    return;
  }

  // 🔎 Ambil stok terbaru
  const { data: barangDB, error } = await supabaseClient
    .from("barang")
    .select("stok")
    .eq("id", barang.value)
    .single();

  if (error) {
    alert("❌ Gagal cek stok");
    return;
  }

  if (barangDB.stok < qty) {
    alert(
      `⚠️ Stok tidak mencukupi!\n\n` +
      `${barang.selectedOptions[0].text}\n` +
      `Stok tersedia: ${barangDB.stok}\n` +
      `Diminta: ${qty}`
    );
    return; // 🚫 TIDAK MASUK KERANJANG
  }

  keranjang.push({
    id: barang.value,
    nama: barang.selectedOptions[0].text,
    jumlah: qty
  });

  renderKeranjangPakai();


  jumlah.value = "";
}

function renderKeranjangPakai() {
  list.innerHTML =
    "<ul>" +
    keranjang.map((i, idx) => `
      <li>
        ${i.nama} — ${i.jumlah}
        <button onclick="hapusItemPakai(${idx})"
          style="margin-left:8px;color:red">
          ❌
        </button>
      </li>
    `).join("") +
    "</ul>";
}

function hapusItemPakai(index) {
  keranjang.splice(index, 1);
  renderKeranjangPakai();
}


async function submitPakaiStok() {
  if (keranjang.length === 0) {
    alert("❌ Keranjang masih kosong");
    return;
  }

  const batchId = generateUUID();

  // 🔐 VALIDASI ULANG SEMUA ITEM
  for (const i of keranjang) {
    const { data: barangDB, error } = await supabaseClient
      .from("barang")
      .select("stok")
      .eq("id", i.id)
      .single();

    if (error) {
      alert("❌ Gagal validasi stok");
      return;
    }

    if (barangDB.stok < i.jumlah) {
      alert(
        `🚫 PRODUKSI DIBATALKAN!\n\n` +
        `${i.nama}\n` +
        `Stok tersedia: ${barangDB.stok}\n` +
        `Dibutuhkan: ${i.jumlah}`
      );
      return;
    }
  }

  // ✅ AMAN → PROSES
  for (const i of keranjang) {
    const { error } = await supabaseClient.rpc("pakai_stok", {
      p_id: i.id,
      p_jumlah: i.jumlah,
      p_keterangan: keterangan.value,
      p_batch_id: batchId
    });

    if (error) {
      alert("❌ Gagal menyimpan produksi");
      return;
    }
  }

  alert("✅ Produksi berhasil disimpan");

// PAKSA RENDER RIWAYAT PRODUKSI TERBARU
cacheRiwayatProduksi = [];
await showRiwayatProduksi();
}


/***************************
 * STOK MINIMUM + PUSH
 ***************************/
async function cekStokMinimumDanPush() {
  const { data } = await supabaseClient.rpc("stok_di_bawah_minimum");
  if (!data || data.length === 0) return;

  if (Notification.permission === "granted") {
    new Notification("⚠ Stok Minimum", {
      body: data.map(b => b.nama).join(", "),
      icon: "icon-192.png"
    });
  }
}
cekStokMinimumDanPush();

/************************************
 * RIWAYAT MASUK & PRODUKSI + SEARCH
 ************************************/

let cacheRiwayatMasuk = [];
let cacheRiwayatProduksi = [];

async function showRiwayatMasuk() {
  await renderRiwayat("MASUK");
}

async function showRiwayatProduksi() {
  await renderRiwayat("KELUAR");
}

async function renderRiwayat(tipe, keyword = "") {
  const app = document.getElementById("app");

  const judul =
    tipe === "MASUK"
      ? "Riwayat Stok Masuk"
      : "Riwayat Produksi (Pakai Bahan)";

  let cache =
    tipe === "MASUK" ? cacheRiwayatMasuk : cacheRiwayatProduksi;

  // 🔹 LOAD DATA SEKALI
  if (cache.length === 0) {
    const { data, error } = await supabaseClient
      .from("stok_log")
      .select("batch_id,keterangan,tanggal")
      .eq("tipe", tipe)
      .order("tanggal", { ascending: false });

    if (error) {
      app.innerHTML = "❌ " + error.message;
      return;
    }

    const uniq = {};
    data.forEach(r => uniq[r.batch_id] ??= r);
    cache = Object.values(uniq);

    if (tipe === "MASUK") cacheRiwayatMasuk = cache;
    else cacheRiwayatProduksi = cache;
  }

  // 🔍 SEARCH
  const hasil = cache.filter(r => {
    const key = keyword.toLowerCase();
    return (
      (r.keterangan || "").toLowerCase().includes(key) ||
      new Date(r.tanggal).toLocaleString().toLowerCase().includes(key)
    );
  });

  app.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h2>${judul}</h2>
        <input
          type="text"
          placeholder="🔍 Cari riwayat..."
          value="${keyword}"
          oninput="filterRiwayat('${tipe}', this.value)"
          style="padding:6px;width:200px"
        >
      </div>

      ${hasil.length === 0
        ? "<p style='margin-top:12px'>❌ Data tidak ditemukan</p>"
        : hasil.map(r => `
          <div class="batch-card">
            <div onclick="toggleDetailRiwayat('${r.batch_id}')">
              <strong>${r.keterangan || "(Tanpa keterangan)"}</strong><br>
              <small>${new Date(r.tanggal).toLocaleString()}</small>
            </div>

            <button class="danger"
              onclick="hapusBatch('${r.batch_id}','${tipe}')">
              🗑 Hapus
            </button>
          </div>

          <div id="detail-${r.batch_id}" class="batch-detail" style="display:none"></div>
        `).join("")}
    </div>
  `;
}

function filterRiwayat(tipe, keyword) {
  renderRiwayat(tipe, keyword);
}

/************************************
 * DETAIL BATCH
 ************************************/
async function toggleDetailRiwayat(batchId) {
  const el = document.getElementById("detail-" + batchId);
  el.style.display = el.style.display === "block" ? "none" : "block";

  const { data } = await supabaseClient
    .from("stok_log")
    .select("qty, barang:barang_id(nama,satuan)")
    .eq("batch_id", batchId);

  el.innerHTML =
    "<ul>" +
    data.map(d =>
      `<li>${d.barang.nama} — ${d.qty} ${d.barang.satuan}</li>`
    ).join("") +
    "</ul>";
}

/************************************
 * HAPUS BATCH + ROLLBACK STOK
 ************************************/
async function hapusBatch(batchId, tipe) {
  const ok = confirm(
    tipe === "MASUK"
      ? "Hapus stok masuk?\nStok akan dikurangi kembali."
      : "Hapus produksi?\nStok bahan akan dikembalikan."
  );
  if (!ok) return;

  const { data } = await supabaseClient
    .from("stok_log")
    .select("barang_id,qty")
    .eq("batch_id", batchId);

  for (const r of data) {
    const delta = tipe === "MASUK" ? -r.qty : r.qty;

    await supabaseClient.rpc("update_stok_barang", {
      p_barang_id: r.barang_id,
      p_qty: delta
    });
  }

  await supabaseClient
    .from("stok_log")
    .delete()
    .eq("batch_id", batchId);

  alert("✅ Riwayat berhasil dihapus");

  // 🔄 RESET CACHE & REFRESH
  if (tipe === "MASUK") {
    cacheRiwayatMasuk = [];
    showRiwayatMasuk();
  } else {
    cacheRiwayatProduksi = [];
    showRiwayatProduksi();
  }
}



/***************************
 * BARANG (EDIT BARANG + SEARCH)
 ***************************/
async function showBarang() {
  const app = document.getElementById("app");
  app.innerHTML = "⏳ Memuat data...";

  const { data, error } = await supabaseClient
    .from("barang")
    .select("id,nama,kategori,satuan,stok_min")
    .order("nama");

  if (error) {
    app.innerHTML = "❌ " + error.message;
    return;
  }

  cacheBarang = data;

  app.innerHTML = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h2>Data Barang</h2>
        <input
          id="searchBarang"
          type="text"
          placeholder="🔍 Cari barang..."
          style="padding:6px; width:200px;"
        >
      </div>

      <button onclick="formTambahBarang()">➕ Tambah Barang</button>

      <table>
        <thead>
          <tr>
            <th>Nama</th>
            <th>Kategori</th>
            <th>Satuan</th>
            <th>Stok Min</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody id="tabelBarang"></tbody>
      </table>
    </div>
  `;

  document
    .getElementById("searchBarang")
    .addEventListener("input", e => {
      filterBarang(e.target.value);
    });

  renderBarisBarang(cacheBarang);
}

function formTambahBarang() {
  const app = document.getElementById("app");

  app.innerHTML = `
    <div class="card">
      <h2>Tambah Barang</h2>

      <input id="nama" placeholder="Nama Barang">
      <select id="kategori">
        <option>BahanBaku</option>
        <option>BahanPenunjang</option>
      </select>
      <input id="satuan" placeholder="Satuan (kg, pcs, dll)">
      <input id="stok_min" type="number" placeholder="Stok Minimum">

      <button onclick="simpanBarang()">💾 Simpan</button>
      <button onclick="go('barang')">❌ Batal</button>
    </div>
  `;
}

async function simpanBarang() {
  const nama = document.getElementById("nama").value;
  const kategori = document.getElementById("kategori").value;
  const satuan = document.getElementById("satuan").value;
  const stok_min = Number(document.getElementById("stok_min").value);

  if (!nama || !satuan) {
    alert("❌ Data belum lengkap");
    return;
  }

  const ok = confirm(
    `Simpan barang baru?\n\nNama: ${nama}`
  );
  if (!ok) return;

  const { error } = await supabaseClient
    .from("barang")
    .insert([{
      id: crypto.randomUUID(),
      nama,
      kategori,
      satuan,
      stok: 0,
      stok_min
    }]);

  if (error) {
    alert("❌ " + error.message);
    return;
  }

  alert("✅ Barang berhasil ditambahkan");
  showBarang();
}

async function formEditBarang(id) {
  const { data, error } = await supabaseClient
    .from("barang")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    alert(error.message);
    return;
  }

  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="card">
      <h2>Edit Barang</h2>

      <input id="nama" value="${data.nama}">
      <input id="satuan" value="${data.satuan}">
      <input id="stok_min" type="number" value="${data.stok_min}">

      <button onclick="updateBarang('${id}')">💾 Simpan</button>
      <button onclick="showBarang()">❌ Batal</button>
    </div>
  `;
}

async function updateBarang(id) {
  const nama = document.getElementById("nama").value;
  const satuan = document.getElementById("satuan").value;
  const stok_min = Number(document.getElementById("stok_min").value);

  const ok = confirm("Simpan perubahan barang?");
  if (!ok) return;

  const { error } = await supabaseClient
    .from("barang")
    .update({
      nama,
      satuan,
      stok_min
    })
    .eq("id", id);

  if (error) {
    alert("❌ " + error.message);
    return;
  }

  alert("✅ Barang berhasil diperbarui");
  showBarang();
}

async function hapusBarang(id, nama) {
  const ok = confirm(
    `⚠️ HAPUS BARANG\n\n${nama}\n\nData tidak bisa dikembalikan`
  );
  if (!ok) return;

  const { error } = await supabaseClient
    .from("barang")
    .delete()
    .eq("id", id);

  if (error) {
    alert("❌ " + error.message);
    return;
  }

  alert("✅ Barang dihapus");
  showBarang();
}

function renderTabelBarang(data) {
  const app = document.getElementById("app");

  let html = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h2>Data Barang</h2>

        <input 
          type="text"
          placeholder="🔍 Cari barang..."
          oninput="filterBarang(this.value)"
          style="padding:6px; width:200px;"
        >
      </div>

      <button onclick="formTambahBarang()">➕ Tambah Barang</button>

      <table>
        <tr>
          <th>Nama</th>
          <th>Kategori</th>
          <th>Satuan</th>
          <th>Stok Min</th>
          <th>Aksi</th>
        </tr>
  `;

  data.forEach(b => {
    html += `
      <tr>
        <td>${b.nama}</td>
        <td>${b.kategori}</td>
        <td>${b.satuan}</td>
        <td>${b.stok_min}</td>
        <td>
          <button onclick="formEditBarang('${b.id}')">✏</button>
          <button onclick="hapusBarang('${b.id}','${b.nama}')">🗑</button>
        </td>
      </tr>
    `;
  });

  html += `
      </table>
    </div>
  `;

  app.innerHTML = html;
}

function filterBarang(keyword) {
  const key = keyword.toLowerCase();

  const hasil = cacheBarang.filter(b =>
    b.nama.toLowerCase().includes(key) ||
    b.kategori.toLowerCase().includes(key) ||
    b.satuan.toLowerCase().includes(key)
  );

  renderBarisBarang(hasil);
}

function renderBarisBarang(data) {
  const tbody = document.getElementById("tabelBarang");

  tbody.innerHTML = data.map(b => `
    <tr>
      <td>${b.nama}</td>
      <td>${b.kategori}</td>
      <td>${b.satuan}</td>
      <td>${b.stok_min}</td>
      <td>
        <button onclick="formEditBarang('${b.id}')">✏</button>
        <button onclick="hapusBarang('${b.id}','${b.nama}')">🗑</button>
      </td>
    </tr>
  `).join("");
}


async function cekStokDanToggle() {
  const btn = document.getElementById("btnTambah");
  const info = document.getElementById("infoStok");

  if (!barang.value || !jumlah.value || Number(jumlah.value) <= 0) {
    btn.disabled = true;
    info.innerHTML = "";
    return;
  }

  const qty = Number(jumlah.value);

  const { data, error } = await supabaseClient
    .from("barang")
    .select("stok")
    .eq("id", barang.value)
    .single();

  if (error || !data) {
    btn.disabled = true;
    info.innerHTML = "❌ Gagal cek stok";
    info.style.color = "red";
    return;
  }

  if (data.stok < qty) {
    btn.disabled = true;
    btn.style.opacity = "0.6";

    info.innerHTML =
      `⚠️ Stok tersedia: <b>${data.stok}</b> — tidak cukup`;
    info.style.color = "#B23A2E";
  } else {
    btn.disabled = false;
    btn.style.opacity = "1";

    info.innerHTML =
      `✅ Stok tersedia: <b>${data.stok}</b>`;
    info.style.color = "green";
  }
}

async function showRiwayatStokMasuk() {
  const app = document.getElementById("app");

  const { data, error } = await supabaseClient
    .from("stok_log")
    .select("batch_id,keterangan,tanggal")
    .eq("tipe", "MASUK")
    .order("tanggal", { ascending: false });

  if (error) {
    app.innerHTML = "❌ " + error.message;
    return;
  }

  const uniq = {};
  data.forEach(r => uniq[r.batch_id] ??= r);

  app.innerHTML = `
    <div class="card">
      <h2>Riwayat Stok Masuk</h2>

      ${Object.values(uniq).map(r => `
        <div class="batch-card">
          <div onclick="toggleDetailMasuk('${r.batch_id}')">
            <strong>${r.keterangan || "(Tanpa keterangan)"}</strong><br>
            <small>${new Date(r.tanggal).toLocaleDateString()}</small>
          </div>

          <button onclick="formEditBatchMasuk('${r.batch_id}','${r.keterangan || ""}')">
            ✏ Edit Keterangan
          </button>
        </div>

        <div id="detail-masuk-${r.batch_id}" class="batch-detail" style="display:none"></div>
      `).join("")}
    </div>
  `;
}

/***************************
 * EXPORT STOK (FILTER KATEGORI VALID)
 ***************************/
async function exportStokExcel(kategori) {
  const { data, error } = await supabaseClient
    .from("barang")
    .select("nama,kategori,satuan,stok,stok_min")
    .eq("kategori", kategori)
    .order("nama");

  if (error || !data || data.length === 0) {
    alert("❌ Tidak ada data stok");
    return;
  }

  const rows = data.map((b, i) => ({
  No: i + 1,
  Nama: b.nama,
  Kategori: b.kategori,
  Stok: b.stok,
  Satuan: b.satuan,
  "Stok Minimum": b.stok_min,
  Status: b.stok < b.stok_min
    ? "Segera Restok"
    : "Stok Aman"
}));


  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);

  /***************************
   * LEBAR KOLOM (B DIPLEBARKAN)
   ***************************/
    ws["!cols"] = [
  { wch: 5 },   // A No
  { wch: 40 },  // B Nama
  { wch: 20 },  // C Kategori
  { wch: 12 },  // D Stok
  { wch: 10 },  // E Satuan
  { wch: 14 },  // F Stok Minimum
  { wch: 22 }   // G Status
];


  /***************************
   * PRINT SETUP (SIAP CETAK)
   ***************************/
  ws["!pageSetup"] = {
    orientation: "landscape",
    fitToHeight: 0,
    fitToWidth: 1,
    paper: 9 // A4
  };

  ws["!margins"] = {
    left: 0.3,
    right: 0.3,
    top: 0.5,
    bottom: 0.5,
    header: 0.3,
    footer: 0.3
  };

  // Freeze header
  ws["!freeze"] = { xSplit: 0, ySplit: 1 };

  /***************************
   * STYLE
   ***************************/
  const headerStyle = {
    font: { bold: true },
    alignment: { horizontal: "center", vertical: "center" },
    border: {
      top: { style: "thin" },
      bottom: { style: "thin" },
      left: { style: "thin" },
      right: { style: "thin" }
    }
  };

  const border = {
    top: { style: "thin" },
    bottom: { style: "thin" },
    left: { style: "thin" },
    right: { style: "thin" }
  };

  Object.keys(ws).forEach(cell => {
    if (cell.startsWith("!")) return;

    const row = parseInt(cell.match(/\d+/)?.[0] || 0);
    const col = cell[0];

    // HEADER
    if (row === 1) {
      ws[cell].s = headerStyle;
      return;
    }

    ws[cell].s = {
      border,
      alignment: {
        horizontal:
          col === "A" ? "center" :
          col === "E" || col === "F" ? "right" :
          "left"
      }
    };

    // 🔴 STOK DI BAWAH MINIMUM
    if (col === "G") {
  const stok = ws["D" + row]?.v; 
  const min  = ws["F" + row]?.v; 

  if (Number(stok) < Number(min)) {
    ws[cell].s = {
      ...ws[cell].s,
      font: { bold: true, color: { rgb: "9C0006" } },
      fill: { fgColor: { rgb: "FFD6D6" } }
    };
  }
}

  });

  XLSX.utils.book_append_sheet(
    wb,
    ws,
    kategori === "BahanBaku"
      ? "Stok Bahan Baku"
      : "Stok Bahan Penunjang"
  );

  XLSX.writeFile(
    wb,
    `Stok_${kategori}_${new Date().toISOString().slice(0,10)}.xlsx`
  );
}

/***************************
 * MENU EXPORT DATA (DEBUG AMAN)
 ***************************/
function showExportMenu() {
  const app = document.getElementById("app");

  app.innerHTML = `
    <div class="card">
      <h2>📊 Export Data</h2>

      <button id="exportBaku">📦 Export Stok Bahan Baku</button>
      <button id="exportPenunjang">🧰 Export Stok Bahan Penunjang</button>
    </div>
  `;

  console.log("✅ Export menu rendered");

  document.getElementById("exportBaku").onclick = () => {
    console.log("Klik export baku");
    exportStokExcel("BahanBaku");
  };

  document.getElementById("exportPenunjang").onclick = () => {
    console.log("Klik export penunjang");
    exportStokExcel("BahanPenunjang");
  };
}
