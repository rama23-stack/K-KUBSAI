import { auth, db } from "./firebase-config.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ref, get, set, update, push, remove, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ==================== NAVIGASI TAB ====================
window.switchTab = function(targetId) {
  document.querySelectorAll(".nav-tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.target === targetId);
  });
  document.querySelectorAll(".tab-section").forEach(sec => {
    sec.classList.toggle("active", sec.id === targetId);
  });
};

document.querySelectorAll(".nav-tab").forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.target));
});

// ==================== GLOBAL ADMIN AUTH ====================
const loginModal = document.getElementById("loginModal");
const adminBanner = document.getElementById("adminBanner");
const btnOpenLoginModal = document.getElementById("btnOpenLoginModal");

btnOpenLoginModal.addEventListener("click", () => loginModal.classList.remove("hidden"));
document.getElementById("btnCloseLoginModal").addEventListener("click", () => loginModal.classList.add("hidden"));

document.getElementById("formAdminLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const pass = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginErrorMsg");
  errEl.classList.add("hidden");

  try {
    await signInWithEmailAndPassword(auth, email, pass);
    loginModal.classList.add("hidden");
    document.getElementById("formAdminLogin").reset();
  } catch (err) {
    errEl.textContent = "Login gagal: Email atau password salah.";
    errEl.classList.remove("hidden");
  }
});

document.getElementById("btnLogoutGlobal").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  const isAdmin = !!user;
  adminBanner.classList.toggle("hidden", !isAdmin);
  btnOpenLoginModal.classList.toggle("hidden", isAdmin);
  document.querySelectorAll(".admin-panel").forEach(el => {
    el.classList.toggle("hidden", !isAdmin);
  });
  if (isAdmin) {
    document.getElementById("adminEmailLabel").textContent = user.email;
    loadAllQaAdmin();
  }
  loadMateriList();
  if (window.refreshDoorprizeUI) window.refreshDoorprizeUI();
});

// ==================== 1. HALAMAN UTAMA (CONFIG) ====================
let appConfig = {
  judul: "Selamat Datang di Portal RAT Koperasi Konsumen Usaha Bersama SAI",
  sambutan: "Silakan lakukan registrasi kehadiran menggunakan NIK Anda untuk mencatat presensi kuorum, mengakses materi LPJ & RAPB, mengirimkan aspirasi, serta berpartisipasi dalam undian doorprize RAT.",
  rundown: "08.00 - Registrasi Peserta\n09.00 - Pembukaan & Laporan Kuorum\n09.30 - Penyampaian LPJ Pengurus & Pengawas\n11.00 - Tanya Jawab & Pengesahan\n12.00 - Pengundian Doorprize RAT",
  targetKuorum: 50,
  regOpen: true
};

async function loadHomeConfig() {
  const snap = await get(ref(db, "config"));
  if (snap.exists()) {
    appConfig = { ...appConfig, ...snap.val() };
  }
  document.getElementById("displayJudulAcara").textContent = appConfig.judul;
  document.getElementById("displaySambutan").textContent = appConfig.sambutan;
  document.getElementById("displayRundown").textContent = appConfig.rundown;
  document.getElementById("statTargetLabel").textContent = appConfig.targetKuorum;

  document.getElementById("admJudulAcara").value = appConfig.judul;
  document.getElementById("admSambutan").value = appConfig.sambutan;
  document.getElementById("admRundown").value = appConfig.rundown;
  document.getElementById("admTargetKuorum").value = appConfig.targetKuorum;

  updateRegStatusUI();
}

document.getElementById("btnSaveHomeConfig").addEventListener("click", async () => {
  const payload = {
    judul: document.getElementById("admJudulAcara").value.trim(),
    sambutan: document.getElementById("admSambutan").value.trim(),
    rundown: document.getElementById("admRundown").value.trim(),
    targetKuorum: Number(document.getElementById("admTargetKuorum").value) || 50,
    regOpen: appConfig.regOpen
  };
  await set(ref(db, "config"), payload);
  await loadHomeConfig();
  alert("Pengaturan halaman utama berhasil disimpan!");
});

// ==================== SESI PESERTA DI LOCALSTORAGE ====================
function renderMemberSession() {
  const saved = JSON.parse(localStorage.getItem("rat_sai_member") || "null");
  const card = document.getElementById("memberSessionCard");
  if (saved) {
    card.classList.remove("hidden");
    document.getElementById("sessNama").textContent = saved.nama;
    document.getElementById("sessNik").textContent = saved.nik;
    document.getElementById("sessDivisi").textContent = saved.divisi;
  } else {
    card.classList.add("hidden");
  }
}

document.getElementById("btnClearSession").addEventListener("click", () => {
  localStorage.removeItem("rat_sai_member");
  renderMemberSession();
});

// ==================== 2. REGISTRASI PESERTA ====================
let currentCandidate = null;

function updateRegStatusUI() {
  const badge = document.getElementById("regStatusBadge");
  const alertBox = document.getElementById("regClosedAlert");
  const step1 = document.getElementById("regStep1");
  if (appConfig.regOpen !== false) {
    badge.textContent = "Registrasi Dibuka";
    badge.className = "badge badge-success";
    alertBox.classList.add("hidden");
    step1.classList.remove("hidden");
  } else {
    badge.textContent = "Registrasi Ditutup";
    badge.className = "badge badge-warning";
    alertBox.classList.remove("hidden");
    step1.classList.add("hidden");
  }
}

document.getElementById("btnToggleRegOpen").addEventListener("click", async () => {
  appConfig.regOpen = !(appConfig.regOpen !== false);
  await update(ref(db, "config"), { regOpen: appConfig.regOpen });
  updateRegStatusUI();
  alert(appConfig.regOpen ? "Registrasi mandiri DIBUKA." : "Registrasi mandiri DITUTUP.");
});

async function handleCekNik() {
  const nik = document.getElementById("inputRegNik").value.trim().toUpperCase();
  if (!nik) return alert("Masukkan NIK terlebih dahulu.");

  const snap = await get(ref(db, `members/${nik}`));
  if (!snap.exists()) {
    return alert("NIK tidak ditemukan dalam daftar anggota aktif Koperasi SAI.");
  }

  currentCandidate = snap.val();
  document.getElementById("verNik").textContent = currentCandidate.nik;
  document.getElementById("verNama").textContent = currentCandidate.nama;
  document.getElementById("verDivisi").textContent = currentCandidate.divisi;

  const verStatus = document.getElementById("verStatus");
  const verFields = document.getElementById("verFormFields");
  const groupKode = document.getElementById("groupVerKode");

  if (currentCandidate.hadir) {
    verStatus.innerHTML = `<span class="badge badge-success">Sudah Tercatat Hadir (${currentCandidate.waktuHadir || "-"})</span>`;
    verFields.classList.add("hidden");
    localStorage.setItem("rat_sai_member", JSON.stringify(currentCandidate));
    renderMemberSession();
  } else {
    verStatus.innerHTML = `<span class="badge badge-warning">Belum Registrasi</span>`;
    verFields.classList.remove("hidden");
    groupKode.classList.toggle("hidden", !currentCandidate.kode);
  }

  document.getElementById("regStep2").classList.remove("hidden");
}

document.getElementById("btnCekNik").addEventListener("click", handleCekNik);
document.getElementById("inputRegNik").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    handleCekNik();
  }
});

document.getElementById("btnCancelReg").addEventListener("click", () => {
  currentCandidate = null;
  document.getElementById("regStep2").classList.add("hidden");
});

document.getElementById("btnConfirmHadir").addEventListener("click", async () => {
  if (!currentCandidate) return;

  if (currentCandidate.kode) {
    const inputKode = document.getElementById("inputVerKode").value.trim();
    if (inputKode !== String(currentCandidate.kode).trim()) {
      return alert("Kode verifikasi tidak sesuai dengan data keanggotaan.");
    }
  }

  const wa = document.getElementById("inputVerWa").value.trim();
  const waktu = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  const updatedData = {
    ...currentCandidate,
    hadir: true,
    wa: wa || "-",
    waktuHadir: waktu
  };

  await set(ref(db, `members/${currentCandidate.nik}`), updatedData);
  await runTransaction(ref(db, "stats/hadirCount"), (curr) => (curr || 0) + 1);

  localStorage.setItem("rat_sai_member", JSON.stringify(updatedData));
  renderMemberSession();
  alert(`Registrasi berhasil! Selamat mengikuti RAT, ${currentCandidate.nama}.`);
  document.getElementById("regStep2").classList.add("hidden");
  document.getElementById("inputRegNik").value = "";
});

// Admin: Upload Master Anggota Excel
document.getElementById("btnDownloadTemplateMember").addEventListener("click", () => {
  const ws = XLSX.utils.json_to_sheet([
    { NIK: "100201", NAMA: "BUDI SANTOSO", DIVISI: "PRODUKSI", KODE: "15081995" },
    { NIK: "100202", NAMA: "SITI AMINAH", DIVISI: "ENGINEERING", KODE: "" }
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "MasterAnggota");
  XLSX.writeFile(wb, "Template_Master_Anggota_RAT.xlsx");
});

document.getElementById("btnUploadMaster").addEventListener("click", async () => {
  const file = document.getElementById("fileMasterExcel").files[0];
  if (!file) return alert("Pilih file Excel master anggota terlebih dahulu.");

  const data = await file.arrayBuffer();
  const wb = XLSX.read(data);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);

  if (!rows.length) return alert("File Excel kosong.");

  const membersObj = {};
  let count = 0;
  rows.forEach(r => {
    const nik = String(r.NIK || r.nik || "").trim().toUpperCase();
    const nama = String(r.NAMA || r.nama || "").trim();
    const divisi = String(r.DIVISI || r.divisi || "UMUM").trim();
    const kode = String(r.KODE || r.kode || "").trim();
    if (nik && nama) {
      membersObj[nik] = { nik, nama, divisi, kode, hadir: false };
      count++;
    }
  });

  await set(ref(db, "members"), membersObj);
  await set(ref(db, "stats"), { totalCount: count, hadirCount: 0 });
  alert(`Berhasil mengunggah ${count} data anggota koperasi!`);
});

// Admin: Scan RFID / Input Cepat Panitia (Mendukung Auto-Enter Scanner)
async function handleAdmQuickHadir() {
  const inputEl = document.getElementById("admQuickScanNik");
  const nik = inputEl.value.trim().toUpperCase();
  if (!nik) return;
  const snap = await get(ref(db, `members/${nik}`));
  if (!snap.exists()) {
    inputEl.value = "";
    return alert(`NIK ${nik} tidak terdaftar!`);
  }
  const m = snap.val();
  if (m.hadir) {
    inputEl.value = "";
    return alert(`${m.nama} (${nik}) SUDAH tercatat hadir sebelumnya.`);
  }
  const waktu = new Date().toLocaleTimeString("id-ID");
  await update(ref(db, `members/${nik}`), { hadir: true, waktuHadir: waktu });
  await runTransaction(ref(db, "stats/hadirCount"), (c) => (c || 0) + 1);
  inputEl.value = "";
  alert(`✓ Hadir dicatat: ${m.nama} (${m.divisi})`);
}

document.getElementById("btnAdmQuickHadir").addEventListener("click", handleAdmQuickHadir);
document.getElementById("admQuickScanNik").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    handleAdmQuickHadir();
  }
});

// ==================== 3. PRESENSI & KUORUM (REFRESH MANUAL) ====================
let cachedMembersList = [];

async function refreshPresensiData() {
  const btn = document.getElementById("btnRefreshPresensi");
  btn.disabled = true;
  btn.textContent = "Memuat...";

  try {
    const snap = await get(ref(db, "members"));
    cachedMembersList = [];
    let total = 0;
    let hadir = 0;
    const divMap = {};

    if (snap.exists()) {
      snap.forEach(child => {
        const m = child.val();
        cachedMembersList.push(m);
        total++;
        if (!divMap[m.divisi]) divMap[m.divisi] = { total: 0, hadir: 0 };
        divMap[m.divisi].total++;
        if (m.hadir) {
          hadir++;
          divMap[m.divisi].hadir++;
        }
      });
    }

    const persen = total > 0 ? ((hadir / total) * 100).toFixed(1) : 0;
    const target = Number(appConfig.targetKuorum || 50);
    const isKuorum = Number(persen) >= target && total > 0;

    document.getElementById("statTotalMember").textContent = total;
    document.getElementById("statTotalHadir").textContent = hadir;
    document.getElementById("statPersenHadir").textContent = `${persen}%`;
    const statusEl = document.getElementById("statStatusKuorum");
    statusEl.textContent = isKuorum ? "KUORUM TERCAPAI" : "BELUM KUORUM";
    statusEl.className = `stat-value ${isKuorum ? "text-success" : "text-danger"}`;

    const bar = document.getElementById("kuorumProgressBar");
    bar.style.width = `${Math.min(100, persen)}%`;
    bar.textContent = `${persen}%`;

    const tbody = document.getElementById("tbodyDivisiPresensi");
    tbody.innerHTML = Object.keys(divMap).sort().map(div => {
      const d = divMap[div];
      const p = d.total > 0 ? ((d.hadir / d.total) * 100).toFixed(1) : 0;
      return `<tr><td><strong>${div}</strong></td><td>${d.total}</td><td>${d.hadir}</td><td>${p}%</td></tr>`;
    }).join("") || `<tr><td colspan="4" class="text-center muted">Belum ada data anggota.</td></tr>`;

    renderAdminMemberTable(cachedMembersList);
    document.getElementById("presensiLastUpdate").textContent = `Terakhir diperbarui: ${new Date().toLocaleTimeString("id-ID")} WIB`;
  } finally {
    btn.disabled = false;
    btn.textContent = "🔄 Refresh Data Presensi";
  }
}

function renderAdminMemberTable(list) {
  const tbody = document.getElementById("tbodyAdminMembers");
  if (!tbody) return;
  tbody.innerHTML = list.slice(0, 300).map(m => `
    <tr>
      <td>${m.nik}</td>
      <td>${m.nama}</td>
      <td>${m.divisi}</td>
      <td>${m.wa || "-"}</td>
      <td>${m.hadir ? '<span class="badge badge-success">Hadir</span>' : '<span class="badge badge-warning">Belum</span>'}</td>
      <td>${m.waktuHadir || "-"}</td>
    </tr>
  `).join("");
}

document.getElementById("btnRefreshPresensi").addEventListener("click", refreshPresensiData);
document.getElementById("admSearchMember").addEventListener("input", (e) => {
  const q = e.target.value.toLowerCase();
  const filtered = cachedMembersList.filter(m =>
    m.nik.toLowerCase().includes(q) || m.nama.toLowerCase().includes(q) || m.divisi.toLowerCase().includes(q)
  );
  renderAdminMemberTable(filtered);
});

document.getElementById("btnExportPresensiExcel").addEventListener("click", () => {
  if (!cachedMembersList.length) return alert("Klik Refresh Data Presensi terlebih dahulu.");
  const exportData = cachedMembersList.map((m, i) => ({
    NO: i + 1,
    NIK: m.nik,
    NAMA: m.nama,
    DIVISI: m.divisi,
    NO_WA: m.wa || "-",
    STATUS: m.hadir ? "HADIR" : "TIDAK HADIR",
    WAKTU_HADIR: m.waktuHadir || "-"
  }));
  const ws = XLSX.utils.json_to_sheet(exportData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "RekapPresensi");
  XLSX.writeFile(wb, "Rekap_Presensi_RAT_SAI.xlsx");
});

// ==================== 4. REPOSITORY MATERI RAT ====================
async function loadMateriList() {
  const container = document.getElementById("materiListContainer");
  const snap = await get(ref(db, "materials"));
  if (!snap.exists()) {
    container.innerHTML = `<p class="muted">Belum ada dokumen materi RAT yang diunggah panitia.</p>`;
    return;
  }

  const isAdmin = !!auth.currentUser;
  const items = [];
  snap.forEach(c => items.push({ id: c.key, ...c.val() }));

  container.innerHTML = items.map(item => `
    <div class="materi-item">
      <div>
        <span class="badge badge-primary">${item.kategori}</span>
        <h4 class="mt-1">${item.judul}</h4>
      </div>
      <div class="btn-group">
        <a href="${item.url}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">📄 Baca / Unduh</a>
        ${isAdmin ? `<button class="btn btn-danger btn-sm" onclick="deleteMateri('${item.id}')">Hapus</button>` : ""}
      </div>
    </div>
  `).join("");
}

window.deleteMateri = async function(id) {
  if (!confirm("Hapus dokumen materi ini?")) return;
  await remove(ref(db, `materials/${id}`));
  loadMateriList();
};

document.getElementById("btnRefreshMateri").addEventListener("click", loadMateriList);
document.getElementById("btnAddMateri").addEventListener("click", async () => {
  const judul = document.getElementById("admMateriJudul").value.trim();
  const kategori = document.getElementById("admMateriKategori").value;
  const url = document.getElementById("admMateriUrl").value.trim();
  if (!judul || !url) return alert("Judul dan tautan dokumen wajib diisi.");

  await push(ref(db, "materials"), { judul, kategori, url });
  document.getElementById("admMateriJudul").value = "";
  document.getElementById("admMateriUrl").value = "";
  loadMateriList();
  alert("Materi RAT berhasil ditambahkan!");
});

// ==================== 5. TANYA & JAWAB ASPIRASI ====================
document.getElementById("formKirimQa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const member = JSON.parse(localStorage.getItem("rat_sai_member") || "null");
  if (!member || !member.hadir) {
    alert("Anda harus melakukan registrasi kehadiran terlebih dahulu sebelum mengirim pertanyaan.");
    return switchTab("sec-register");
  }

  const topik = document.getElementById("qaTopik").value;
  const isi = document.getElementById("qaIsi").value.trim();
  if (!isi) return;

  await push(ref(db, "qa"), {
    nik: member.nik,
    nama: member.nama,
    divisi: member.divisi,
    topik,
    isi,
    jawaban: "",
    status: "pending",
    waktu: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
  });

  document.getElementById("qaIsi").value = "";
  alert("Pertanyaan Anda terkirim ke meja moderator panitia!");
  if (auth.currentUser) loadAllQaAdmin();
});

async function loadPublicQa() {
  const container = document.getElementById("qaPublicList");
  const snap = await get(ref(db, "qa"));
  const approved = [];
  if (snap.exists()) {
    snap.forEach(c => {
      const val = c.val();
      if (val.status === "approved") approved.push(val);
    });
  }

  if (!approved.length) {
    container.innerHTML = `<p class="muted">Belum ada pertanyaan yang ditampilkan moderator.</p>`;
    return;
  }

  container.innerHTML = approved.map(q => `
    <div class="qa-item">
      <div class="flex-between">
        <span class="badge badge-primary">${q.topik}</span>
        <span class="small muted">${q.nama} (${q.divisi}) &bull; ${q.waktu}</span>
      </div>
      <p class="mt-1"><strong>Q:</strong> ${q.isi}</p>
      ${q.jawaban ? `<div class="qa-answer"><strong>Jawaban Pengurus:</strong> ${q.jawaban}</div>` : ""}
    </div>
  `).join("");
}

async function loadAllQaAdmin() {
  if (!auth.currentUser) return;
  const container = document.getElementById("qaAdminList");
  const snap = await get(ref(db, "qa"));
  if (!snap.exists()) {
    container.innerHTML = `<p class="muted">Belum ada pertanyaan masuk.</p>`;
    return;
  }

  const list = [];
  snap.forEach(c => list.push({ id: c.key, ...c.val() }));

  container.innerHTML = list.reverse().map(q => `
    <div class="qa-item">
      <div class="flex-between">
        <span><strong>${q.nama}</strong> (${q.nik} - ${q.divisi}) | <em>${q.topik}</em></span>
        <span class="badge ${q.status === 'approved' ? 'badge-success' : 'badge-warning'}">${q.status}</span>
      </div>
      <p class="mt-1">${q.isi}</p>
      <div class="input-row mt-1">
        <input type="text" id="ans-${q.id}" class="form-control" value="${q.jawaban || ''}" placeholder="Ketik ringkasan jawaban pengurus..." />
        <button class="btn btn-success btn-sm" onclick="approveQa('${q.id}')">Tampilkan & Simpan Jawaban</button>
        <button class="btn btn-danger btn-sm" onclick="deleteQa('${q.id}')">Hapus</button>
      </div>
    </div>
  `).join("");
}

window.approveQa = async function(id) {
  const jawaban = document.getElementById(`ans-${id}`).value.trim();
  await update(ref(db, `qa/${id}`), { status: "approved", jawaban });
  loadAllQaAdmin();
  loadPublicQa();
};

window.deleteQa = async function(id) {
  if (!confirm("Hapus pertanyaan ini?")) return;
  await remove(ref(db, `qa/${id}`));
  loadAllQaAdmin();
  loadPublicQa();
};

document.getElementById("btnRefreshQa").addEventListener("click", loadPublicQa);
document.getElementById("btnAdminLoadAllQa").addEventListener("click", loadAllQaAdmin);

// Inisialisasi Awal
loadHomeConfig();
renderMemberSession();
loadMateriList();
loadPublicQa();