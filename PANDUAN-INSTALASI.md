# 📋 Panduan Instalasi — Dompetku

Ada dua bagian yang perlu dipasang:

| Bagian | Isinya | Dipasang di |
|---|---|---|
| **Backend** | `Kode.gs` | Google Apps Script (akun Google Anda) |
| **Frontend** | folder `dompetku` (berisi `index.html`, `css/`, `js/`, `icons/`) | GitHub Pages |

> 💡 **Mau coba dulu?** Buka `index.html` setelah frontend online. Selama `js/config.js` masih berisi `XXXX`, aplikasi berjalan dalam **Mode Demo** dengan data contoh yang hanya tersimpan di HP.

---

## BAGIAN A — Backend (Google Apps Script)

### A1. Buat proyek Apps Script
1. Buka **https://script.google.com** → klik **Proyek baru**.
2. Ganti nama proyek (pojok kiri atas) menjadi `Dompetku API`.
3. Hapus semua isi `Code.gs`, lalu **tempel seluruh isi `Kode.gs`**. Klik ikon 💾 Simpan.

### A2. Jalankan setup (SEKALI saja)
1. Di menu dropdown fungsi (sebelah tombol ▶ Jalankan), pilih **`setupAppEnvironment`**.
2. Klik **▶ Jalankan**.
3. Muncul "Otorisasi diperlukan" → **Tinjau izin** → pilih akun Google Anda.
4. Kalau muncul "Google belum memverifikasi aplikasi ini" → klik **Lanjutan** → **Buka Dompetku API (tidak aman)** → **Izinkan**. Ini normal karena skrip buatan sendiri.
5. Buka **Log eksekusi** di bawah. Pastikan muncul **✅ Setup selesai!**
6. Cek Google Drive Anda: sudah ada folder **📁 Dompetku** berisi spreadsheet database dan folder `Profil`, `Struk`, `Exports`.

> ⚠️ Kalau tidak sengaja dijalankan dua kali, aman: skrip mendeteksi setup lama dan tidak membuat ulang.

### A3. Deploy sebagai Web App
1. Klik **Terapkan (Deploy)** → **Deployment baru**.
2. Klik ikon ⚙️ di samping "Pilih jenis" → pilih **Aplikasi web**.
3. Isi:
   - **Jalankan sebagai:** `Saya (email Anda)`
   - **Yang memiliki akses:** `Siapa saja`
4. Klik **Terapkan** → **salin URL Aplikasi web** (berakhiran `/exec`).

### A4. Uji URL
Tempel URL tadi di browser. Kalau muncul tulisan seperti
`{"success":true,"message":"Dompetku API aktif",...}` berarti backend sudah jalan. ✅

---

## BAGIAN B — Hubungkan frontend ke backend

1. Ekstrak `dompetku.zip`. Akan muncul folder **`dompetku`**.
2. Buka `dompetku/js/config.js` dengan Notepad.
3. Ganti `https://script.google.com/macros/s/XXXX/exec` dengan URL `/exec` milik Anda (tetap di dalam tanda kutip). Simpan.

```js
window.DOMPETKU_CONFIG = {
  GAS_URL: 'https://script.google.com/macros/s/AKfycb.../exec'
};
```

---

## BAGIAN C — Online-kan di GitHub Pages

> 📂 **Folder kerja = folder `dompetku` hasil ekstrak ZIP** (yang di dalamnya langsung terlihat `index.html`). Semua perintah `git` di bawah dijalankan **di folder ini**, bukan di folder di atasnya.

### C1. Pasang Git (sekali saja)
- Windows: unduh di **https://git-scm.com/download/win**, pasang dengan pilihan bawaan (klik Next terus).
- Cek di PowerShell: `git --version` → harus muncul nomor versi.

### C2. Kenalkan identitas (sekali saja)
```bash
git config --global user.name "Nama Anda"
git config --global user.email "email-akun-github@contoh.com"
```

### C3. Buat repository di GitHub
1. Masuk **https://github.com** → tombol **+** → **New repository**.
2. Nama: misalnya `dompetku` · pilih **Public** · **jangan** centang README/.gitignore/license.
3. Klik **Create repository**. Biarkan halaman itu terbuka.

### C4. Masuk ke folder & cek isinya
Buka folder `dompetku` di File Explorer → klik address bar → ketik `powershell` → Enter. Lalu:
```powershell
dir
```
✅ Yang harus terlihat: `index.html`, `manifest.webmanifest`, `sw.js`, folder `css`, `js`, `icons`.
❌ Kalau yang terlihat hanya folder `dompetku`, berarti Anda satu tingkat terlalu atas → jalankan `cd dompetku` dulu.

### C5. Kirim ke GitHub (jalankan satu per satu)
```bash
git init
git add .
git commit -m "Upload pertama Dompetku"
git branch -M main
git remote add origin https://github.com/USERNAME/dompetku.git
git push -u origin main
```
- Ganti `USERNAME` dengan username GitHub Anda.
- Saat diminta **Password**, tempel **Personal Access Token**, bukan sandi GitHub. Layar memang **tidak menampilkan apa pun** saat menempel — itu normal, langsung tekan Enter.
- Belum punya token? Buka **https://github.com/settings/tokens** → *Generate new token (classic)* → centang **repo** → *Generate* → salin token `ghp_...` (hanya tampil sekali).

Berhasil bila muncul `Writing objects: 100%` dan `* [new branch] main -> main`.

### C6. Aktifkan GitHub Pages
Di repository: **Settings** → **Pages** →
- Source: **Deploy from a branch**
- Branch: **main** · **/ (root)** → **Save**
- Centang **Enforce HTTPS**

Tunggu 1–2 menit, muat ulang halaman. Muncul: *Your site is live at* `https://USERNAME.github.io/dompetku/` 🎉

### C7. Pasang di layar utama HP
Buka link tadi di HP:
- **Android (Chrome):** menu ⋮ → **Tambahkan ke layar utama / Instal aplikasi**
- **iPhone (Safari):** tombol Bagikan → **Tambah ke Layar Utama**

Dompetku akan terbuka seperti aplikasi biasa, tanpa bilah browser.

### C8. Buat PIN (langsung setelah situs online) 🔐
1. Buka link situs Anda. Muncul layar **Buat PIN Baru**.
2. Ketik **6 angka**, lalu ulangi sekali lagi.
3. Selesai. HP ini akan diingat; PIN hanya diminta lagi kalau Anda menekan **Kunci aplikasi**, mengganti PIN, atau membuka dari HP/browser lain.

> ⚠️ Lakukan langkah ini **segera** setelah situs online. Selama PIN belum dibuat, orang pertama yang membuka aplikasi bisa membuatnya.

**Lupa PIN?** Buka editor Apps Script → pilih fungsi **`resetPin`** → **▶ Jalankan**. Lalu buka aplikasi lagi dan buat PIN baru. Data keuangan tidak ikut terhapus.

---

## Memperbarui aplikasi nanti

**Ubah frontend** (mis. `config.js`): dari folder `dompetku` jalankan
```bash
git add .
git commit -m "Perbarui aplikasi"
git push
```
Tunggu 1–2 menit. Kalau HP masih menampilkan versi lama, tutup aplikasinya lalu buka lagi (atau Ctrl+Shift+R di laptop).

**Ubah `Kode.gs`**: simpan, lalu **Terapkan → Kelola deployment → ✏️ Edit → Versi: Versi baru → Terapkan**. URL tetap sama, tidak perlu mengubah `config.js`.

---

## 🔒 Catatan keamanan (penting dibaca)

- Aplikasi dikunci dengan **PIN 6 angka** yang diperiksa di server Google Apps Script. Orang yang menemukan URL backend di GitHub tetap ditolak tanpa PIN.
- PIN tidak disimpan sebagai angka asli dan tidak pernah masuk ke GitHub — hanya bentuk acaknya (hash) di Script Properties.
- Salah PIN 5 kali → semua percobaan dikunci 15 menit.
- Ganti PIN dari menu **Profil → Ganti PIN**. Semua HP lain otomatis harus memasukkan PIN baru.
- Tetap jangan bagikan link situs/repository ke orang lain.
- Foto profil dan struk tetap **privat** di Google Drive Anda; aplikasi mengambilnya lewat backend, tidak pernah dibuat publik.
- Kalau suatu saat link bocor: buat **deployment baru** di Apps Script (URL baru), ganti `config.js`, lalu push ulang. Arsipkan deployment lama di *Kelola deployment*.

---

## Masalah yang sering muncul

| Gejala | Penyebab & solusi |
|---|---|
| Masih tertulis **Mode Demo** | `config.js` belum diisi URL `/exec`, atau belum di-push. Isi, lalu `git add . && git commit -m "config" && git push` |
| "Belum di-setup. Jalankan setupAppEnvironment()" | Langkah A2 belum dijalankan / gagal. Ulangi A2 dan cek log |
| "Gagal memuat data" / tidak ada koneksi | Akses deploy bukan **Siapa saja**, atau URL salah (harus berakhiran `/exec`, bukan `/dev`) |
| Situs 404 | `index.html` tidak berada di root repository → lihat langkah C4 |
| Perubahan `Kode.gs` tidak berpengaruh | Lupa membuat **Versi baru** di Kelola deployment |
| PDF tidak terunduh di iPhone | Buka dari Safari (bukan dari aplikasi lain), lalu coba lagi |
| Data berbeda antara HP dan laptop | Buka Profil → **Muat ulang data** |
| Lupa PIN | Jalankan fungsi **`resetPin`** di editor Apps Script, lalu buat PIN baru dari aplikasi |
| "Terlalu banyak salah PIN" | Tunggu 15 menit, lalu coba lagi |
| Layar PIN tampil "Butuh koneksi internet" | Membuka kunci perlu internet. Sambungkan lalu ketuk **Coba lagi** |
