# Portal RAT Koperasi Konsumen Usaha Bersama SAI

Domain: `https://k-kubsai.my.id`  
Backend: Firebase Authentication & Realtime Database (`k-kubsai`)

## Modul Aplikasi
1. **Halaman Utama**: Informasi RAT, rundown acara, status sesi peserta, dan tombol Login Admin Global.
2. **Registrasi Peserta**: Verifikasi NIK anggota aktif, opsional kode PIN/tanggal lahir, input No. WhatsApp, serta panel upload master anggota `.xlsx` dan scan cepat panitia.
3. **Presensi & Kuorum**: Pemantauan kehadiran hemat kuota dengan tombol **Refresh Data Presensi**, indikator kuorum, rekap per divisi, dan export `.xlsx`.
4. **Materi RAT Digital**: Repositori dokumen LPJ Pengurus, Laporan Pengawas, dan RK/RAPB berbasis tautan Google Drive / PDF.
5. **Tanya & Jawab Aspirasi**: Kirim aspirasi khusus anggota hadir dengan moderasi dan ringkasan jawaban pengurus.
6. **Doorprize RAT**: Undian otomatis bagi peserta hadir dengan jeda 3 detik, anti menang ganda per NIK, verifikasi klaim scan/NIK, gugurkan pemenang, dan reset berproteksi re-autentikasi.