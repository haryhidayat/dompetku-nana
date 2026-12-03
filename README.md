# Dompetku

Aplikasi catatan keuangan pribadi bergaya mobile banking.
Frontend: HTML/CSS/JS murni (GitHub Pages) · Backend: Google Apps Script + Google Sheets.

## Fitur
- Total saldo & saldo per dompet (Tunai, Bank, E-Wallet)
- Catat pemasukan / pengeluaran per kategori, pindah saldo antar-dompet
- Foto struk opsional (dikompres otomatis di HP)
- Riwayat per bulan dengan filter dompet, jenis, kategori, dan pencarian
- Laporan grafik + unduh PDF hitam-putih
- Akumulasi saldo ke bulan berikutnya (ON/OFF)
- Tempat sampah (pulihkan / hapus permanen)
- Kunci PIN 6 angka (diperiksa di server), ganti PIN, kunci aplikasi
- Tema gelap-merah & tema terang, profil dengan foto
- Cepat: data tersimpan di HP, perubahan langsung tampil, antrean kirim saat offline
- Bisa dipasang di layar utama HP (PWA)

## Struktur
```
index.html            halaman utama
manifest.webmanifest  info aplikasi untuk "Tambah ke layar utama"
sw.js                 service worker (cache tampilan)
css/style.css         tampilan
js/config.js          ← isi URL Apps Script di sini
js/api.js             penghubung ke backend + mode demo
js/app.js             logika aplikasi
icons/                ikon aplikasi
```

Panduan lengkap: lihat `PANDUAN-INSTALASI.md`.
