import { auth, db } from "./firebase-config.js";
import { EmailAuthProvider, reauthenticateWithCredential } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ref, get, set, update, push } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

let prizesData = {};
let winnersData = {};
let isDrawing = false;

async function refreshDoorprizeData() {
  const [prizeSnap, winSnap] = await Promise.all([
    get(ref(db, "doorprize/prizes")),
    get(ref(db, "doorprize/winners"))
  ]);

  prizesData = prizeSnap.exists() ? prizeSnap.val() : {};
  winnersData = winSnap.exists() ? winSnap.val() : {};

  populatePrizeDropdown();
  renderWinnersTable();
}

window.refreshDoorprizeUI = () => renderWinnersTable(document.getElementById("dpSearchWinner")?.value.trim().toLowerCase() || "");

function populatePrizeDropdown() {
  const select = document.getElementById("admSelectPrize");
  if (!select) return;
  const keys = Object.keys(prizesData);
  select.innerHTML = keys.map(k => {
    const p = prizesData[k];
    const sisa = Number(p.stok) - Number(p.terpakai || 0);
    return `<option value="${k}" ${sisa <= 0 ? "disabled" : ""}>[${p.batch}] ${p.hadiah} (Sisa: ${sisa}/${p.stok})</option>`;
  }).join("") || `<option value="">Belum ada data hadiah</option>`;
}

function renderWinnersTable(filter = "") {
  const tbody = document.getElementById("tbodyWinners");
  const isAdmin = !!auth.currentUser;
  const list = Object.keys(winnersData).map(k => ({ id: k, ...winnersData[k] }));

  const filtered = list.filter(w =>
    w.nik.toLowerCase().includes(filter) ||
    w.nama.toLowerCase().includes(filter) ||
    w.hadiah.toLowerCase().includes(filter)
  );

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center muted">Belum ada data pemenang doorprize.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((w, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong>${w.nik}</strong></td>
      <td>${w.nama}</td>
      <td>${w.divisi}</td>
      <td>${w.hadiah} <span class="small muted">(${w.batch})</span></td>
      <td>${w.gambar ? `<img src="${w.gambar}" class="winner-thumb" alt="Hadiah">` : "-"}</td>
      <td>
        ${w.claimed
          ? `<span class="badge badge-success">✓ Sudah Diklaim</span>`
          : `<span class="badge badge-warning">Menunggu Klaim</span>`}
        ${isAdmin ? `<button class="btn btn-danger btn-sm" style="margin-left:6px;" onclick="disqualifyWinner('${w.id}')">Gugurkan</button>` : ""}
      </td>
    </tr>
  `).join("");
}

document.getElementById("btnRefreshDoorprize").addEventListener("click", refreshDoorprizeData);
document.getElementById("dpSearchWinner").addEventListener("input", (e) => {
  renderWinnersTable(e.target.value.trim().toLowerCase());
});

// Admin: Upload Hadiah Excel
document.getElementById("btnDownloadTemplatePrize").addEventListener("click", () => {
  const ws = XLSX.utils.json_to_sheet([
    { BATCH: "BATCH 1", HADIAH: "Setrika Listrik", STOK: 5, GAMBAR_URL: "" },
    { BATCH: "GRAND PRIZE", HADIAH: "Sepeda Listrik", STOK: 1, GAMBAR_URL: "" }
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "DaftarHadiah");
  XLSX.writeFile(wb, "Template_Hadiah_Doorprize_RAT.xlsx");
});

document.getElementById("btnUploadPrizes").addEventListener("click", async () => {
  const file = document.getElementById("filePrizeExcel").files[0];
  if (!file) return alert("Pilih file Excel hadiah terlebih dahulu.");

  const data = await file.arrayBuffer();
  const wb = XLSX.read(data);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);

  const obj = {};
  rows.forEach((r, idx) => {
    const batch = String(r.BATCH || r.batch || "BATCH 1").trim();
    const hadiah = String(r.HADIAH || r.hadiah || "").trim();
    const stok = Number(r.STOK || r.stok || 1);
    const gambar = String(r.GAMBAR_URL || r.gambar_url || "").trim();
    if (hadiah) {
      obj[`prize_${idx + 1}`] = { batch, hadiah, stok, terpakai: 0, gambar };
    }
  });

  await set(ref(db, "doorprize/prizes"), obj);
  await refreshDoorprizeData();
  alert("Daftar hadiah doorprize berhasil diunggah!");
});

// Admin: Proses Pengundian (Jeda 3 Detik, Anti Menang Ganda)
document.getElementById("btnStartDraw").addEventListener("click", async () => {
  if (isDrawing) return;
  const prizeKey = document.getElementById("admSelectPrize").value;
  if (!prizeKey || !prizesData[prizeKey]) return alert("Pilih hadiah yang akan diundi.");

  const prize = prizesData[prizeKey];
  const sisaStok = Number(prize.stok) - Number(prize.terpakai || 0);
  const jumlahTarik = Math.min(Number(document.getElementById("admDrawCount").value) || 1, sisaStok);

  if (sisaStok <= 0) return alert("Stok hadiah ini sudah habis.");

  const [memSnap, winSnap] = await Promise.all([
    get(ref(db, "members")),
    get(ref(db, "doorprize/winners"))
  ]);

  if (!memSnap.exists()) return alert("Data anggota belum tersedia.");

  const existingWinners = winSnap.exists() ? winSnap.val() : {};
  const wonNiks = new Set(Object.values(existingWinners).map(w => w.nik));

  const eligiblePool = [];
  memSnap.forEach(c => {
    const m = c.val();
    if (m.hadir && !wonNiks.has(m.nik)) {
      eligiblePool.push(m);
    }
  });

  if (eligiblePool.length < jumlahTarik) {
    return alert(`Peserta hadir yang memenuhi syarat tidak mencukupi (Tersisa: ${eligiblePool.length} orang).`);
  }

  isDrawing = true;
  const btnDraw = document.getElementById("btnStartDraw");
  btnDraw.disabled = true;

  document.getElementById("dpCurrentBatchLabel").textContent = prize.batch;
  document.getElementById("dpCurrentPrizeName").textContent = prize.hadiah;
  const imgEl = document.getElementById("dpCurrentPrizeImg");
  if (prize.gambar) {
    imgEl.src = prize.gambar;
    imgEl.classList.remove("hidden");
  } else {
    imgEl.classList.add("hidden");
  }

  for (let i = 0; i < jumlahTarik; i++) {
    await runSingleRollAnimation(eligiblePool, 3000);
    const winIdx = Math.floor(Math.random() * eligiblePool.length);
    const chosen = eligiblePool.splice(winIdx, 1)[0];

    document.getElementById("dpRollNik").textContent = chosen.nik;
    document.getElementById("dpRollNama").textContent = chosen.nama;
    document.getElementById("dpRollDivisi").textContent = chosen.divisi;

    await push(ref(db, "doorprize/winners"), {
      nik: chosen.nik,
      nama: chosen.nama,
      divisi: chosen.divisi,
      batch: prize.batch,
      hadiah: prize.hadiah,
      gambar: prize.gambar || "",
      prizeKey,
      claimed: false
    });

    prize.terpakai = Number(prize.terpakai || 0) + 1;
    await update(ref(db, `doorprize/prizes/${prizeKey}`), { terpakai: prize.terpakai });
    await refreshDoorprizeData();
  }

  isDrawing = false;
  btnDraw.disabled = false;
});

function runSingleRollAnimation(pool, durationMs) {
  return new Promise((resolve) => {
    const interval = setInterval(() => {
      const rand = pool[Math.floor(Math.random() * pool.length)];
      document.getElementById("dpRollNik").textContent = rand.nik;
      document.getElementById("dpRollNama").textContent = rand.nama;
      document.getElementById("dpRollDivisi").textContent = rand.divisi;
    }, 75);

    setTimeout(() => {
      clearInterval(interval);
      resolve();
    }, durationMs);
  });
}

// Admin: Verifikasi Klaim (Mendukung Auto-Enter Scanner) & Gugurkan
async function handleVerifyClaim() {
  const inputEl = document.getElementById("admClaimNik");
  const nik = inputEl.value.trim().toUpperCase();
  if (!nik) return;

  const winKey = Object.keys(winnersData).find(k => winnersData[k].nik === nik);
  if (!winKey) {
    inputEl.value = "";
    return alert(`NIK ${nik} tidak terdaftar sebagai pemenang doorprize!`);
  }

  await update(ref(db, `doorprize/winners/${winKey}`), { claimed: true });
  inputEl.value = "";
  await refreshDoorprizeData();
  alert(`✓ Klaim hadiah terverifikasi untuk ${winnersData[winKey].nama} (${winnersData[winKey].hadiah})!`);
}

document.getElementById("btnVerifyClaim").addEventListener("click", handleVerifyClaim);
document.getElementById("admClaimNik").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    handleVerifyClaim();
  }
});

window.disqualifyWinner = async function(winId) {
  const w = winnersData[winId];
  if (!w || !confirm(`Gugurkan pemenang ${w.nama} (${w.hadiah})? Stok hadiah akan dikembalikan untuk diundi ulang.`)) return;

  if (w.prizeKey && prizesData[w.prizeKey]) {
    const newUsed = Math.max(0, Number(prizesData[w.prizeKey].terpakai || 1) - 1);
    await update(ref(db, `doorprize/prizes/${w.prizeKey}`), { terpakai: newUsed });
  }

  await set(ref(db, `doorprize/winners/${winId}`), null);
  await refreshDoorprizeData();
};

// Admin: Export & Reset Berproteksi
document.getElementById("btnExportWinnersExcel").addEventListener("click", () => {
  const list = Object.values(winnersData);
  if (!list.length) return alert("Belum ada data pemenang.");
  const rows = list.map((w, i) => ({
    NO: i + 1,
    NIK: w.nik,
    NAMA: w.nama,
    DIVISI: w.divisi,
    BATCH: w.batch,
    HADIAH: w.hadiah,
    STATUS_KLAIM: w.claimed ? "SUDAH DIKLAIM" : "BELUM DIKLAIM"
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "PemenangDoorprize");
  XLSX.writeFile(wb, "Pemenang_Doorprize_RAT_SAI.xlsx");
});

const resetModal = document.getElementById("resetModal");
document.getElementById("btnResetDoorprize").addEventListener("click", () => resetModal.classList.remove("hidden"));
document.getElementById("btnCloseResetModal").addEventListener("click", () => resetModal.classList.add("hidden"));

document.getElementById("formConfirmReset").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("resetEmail").value.trim();
  const pass = document.getElementById("resetPassword").value;

  try {
    const cred = EmailAuthProvider.credential(email, pass);
    await reauthenticateWithCredential(auth.currentUser, cred);

    await set(ref(db, "doorprize/winners"), null);
    for (const k of Object.keys(prizesData)) {
      await update(ref(db, `doorprize/prizes/${k}`), { terpakai: 0 });
    }

    resetModal.classList.add("hidden");
    document.getElementById("formConfirmReset").reset();
    await refreshDoorprizeData();
    alert("Seluruh data pemenang berhasil direset dan stok hadiah dikembalikan.");
  } catch (err) {
    alert("Verifikasi gagal! Email atau password admin salah.");
  }
});

refreshDoorprizeData();