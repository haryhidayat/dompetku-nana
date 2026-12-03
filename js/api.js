/**
 * API — penghubung frontend ↔ Google Apps Script
 * Semua permintaan memakai POST dengan Content-Type text/plain
 * (wajib, agar tidak memicu CORS preflight yang ditolak GAS).
 */
(function () {
  const URL_GAS = (window.DOMPETKU_CONFIG && window.DOMPETKU_CONFIG.GAS_URL) || '';
  const DEMO = !URL_GAS || /XXXX/.test(URL_GAS) || !/^https:\/\/script\.google\.com\//.test(URL_GAS);

  const TOKEN_KEY = 'dompetku_token';
  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } };
  const setToken = t => { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* abaikan */ } };
  const clearToken = () => { try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* abaikan */ } };

  async function call(action, data, opt) {
    if (DEMO) return Demo.handle(action, data || {});
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), (opt && opt.timeout) || 30000);
    try {
      const res = await fetch(URL_GAS, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, data: data || {}, token: getToken() }),
        signal: ctrl.signal,
        redirect: 'follow'
      });
      if (!res.ok) throw new Error('Server error ' + res.status);
      const json = await res.json();
      if (!json.success) {
        const err = new Error(json.message || 'Terjadi kesalahan');
        err.server = true; // ditolak server (bukan masalah koneksi)
        err.code = json.code || '';
        if (err.code === 'AUTH') window.dispatchEvent(new Event('dompetku:auth'));
        throw err;
      }
      return json;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Koneksi terlalu lama, coba lagi');
      if (e instanceof TypeError) throw new Error('Tidak ada koneksi internet');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ==========================================================
   * MODE DEMO — meniru backend di localStorage
   * ========================================================== */
  const DB_KEY = 'dompetku_demo_db';
  const Demo = {
    load() {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) { /* abaikan */ }
      const db = this.seed();
      this.save(db);
      return db;
    },
    save(db) { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* penuh */ } },
    seed() {
      const now = new Date();
      const ym = (d) => d.toISOString().slice(0, 7);
      const day = (offsetMonth, d) => {
        const x = new Date(now.getFullYear(), now.getMonth() + offsetMonth, Math.min(d, 28));
        return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
      };
      const today = Math.min(now.getDate(), 28);
      const trx = [];
      let n = 0;
      const add = (m, d, jenis, nominal, kat, dompet, ket, tujuan) => {
        const t = day(m, Math.min(d, m === 0 ? today : 28));
        trx.push({
          id_transaksi: 'TRX-DEMO-' + (++n), tanggal: t, bulan: t.slice(0, 7), jenis, nominal,
          id_kategori: kat || '', id_dompet: dompet, id_dompet_tujuan: tujuan || '', keterangan: ket || '',
          struk_file_id: '', status: 'Aktif', dihapus_pada: '', dibuat: new Date().toISOString(), diubah: ''
        });
      };
      for (let m = -5; m <= 0; m++) {
        add(m, 1, 'Masuk', 3200000 + (m + 5) * 50000, 'KAT-GAJISEKOLAH', 'DMP-BRI', 'Gaji bulanan');
        add(m, 3, 'Masuk', 1150000 + (m % 2 ? 100000 : 0), 'KAT-PKBM', 'DMP-BRI', 'Honor PKBM');
        add(m, 4, 'Pindah', 1000000, '', 'DMP-BRI', 'Tarik tunai ATM', 'DMP-TUNAI');
        add(m, 5, 'Keluar', 350000 + (m + 5) * 20000, 'KAT-LISTRIK', 'DMP-BRI', 'Token listrik & PDAM');
        add(m, 2, 'Pindah', 500000, '', 'DMP-BRI', 'Top up DANA', 'DMP-DANA');
        add(m, 6, 'Keluar', 120000, 'KAT-PULSA', 'DMP-DANA', 'Paket data');
        add(m, 7, 'Keluar', 1350000, 'KAT-PENDIDIKAN', 'DMP-BRI', 'Biaya sekolah anak');
        add(m, 9, 'Keluar', 750000, 'KAT-KELUARLAIN', 'DMP-BRI', 'Kiriman orang tua');
        add(m, 8, 'Keluar', 620000 + (m + 5) * 15000, 'KAT-MAKAN', 'DMP-TUNAI', 'Belanja dapur');
        add(m, 10, 'Keluar', 180000, 'KAT-TRANSPORT', 'DMP-TUNAI', 'Bensin');
        add(m, 12, 'Keluar', 275000 + (m + 5) * 30000, 'KAT-BELANJA', 'DMP-DANA', 'Kebutuhan rumah');
        if (m % 2 === 0) add(m, 14, 'Masuk', 400000, 'KAT-MASUKLAIN', 'DMP-DANA', 'Les privat');
        if (m === -2) add(m, 16, 'Keluar', 150000, 'KAT-KESEHATAN', 'DMP-TUNAI', 'Obat');
      }
      return {
        profil: { nama: '', foto_file_id: '' },
        pengaturan: { akumulasi_saldo: 'ON', tema: 'gelap' },
        dompet: [
          { id_dompet: 'DMP-TUNAI', nama: 'Tunai', jenis: 'Tunai', saldo_awal: 250000, warna: '#E50914', aktif: true, dibuat: '' },
          { id_dompet: 'DMP-BRI', nama: 'BRI', jenis: 'Bank', saldo_awal: 850000, warna: '#1E3A8A', aktif: true, dibuat: '' },
          { id_dompet: 'DMP-DANA', nama: 'DANA', jenis: 'E-Wallet', saldo_awal: 100000, warna: '#0EA5E9', aktif: true, dibuat: '' }
        ],
        kategori: [
          ['KAT-GAJISEKOLAH', 'Gaji Sekolah', 'Pemasukan', '🏫'], ['KAT-PKBM', 'PKBM', 'Pemasukan', '📚'],
          ['KAT-MASUKLAIN', 'Pemasukan Lain', 'Pemasukan', '💰'], ['KAT-MAKAN', 'Makan & Minum', 'Pengeluaran', '🍜'],
          ['KAT-TRANSPORT', 'Transport', 'Pengeluaran', '🛵'], ['KAT-LISTRIK', 'Listrik & Air', 'Pengeluaran', '💡'],
          ['KAT-PULSA', 'Pulsa & Internet', 'Pengeluaran', '📶'], ['KAT-BELANJA', 'Belanja', 'Pengeluaran', '🛒'],
          ['KAT-KESEHATAN', 'Kesehatan', 'Pengeluaran', '💊'], ['KAT-PENDIDIKAN', 'Pendidikan', 'Pengeluaran', '🎓'],
          ['KAT-KELUARLAIN', 'Lainnya', 'Pengeluaran', '📦']
        ].map(k => ({ id_kategori: k[0], nama: k[1], tipe: k[2], ikon: k[3], aktif: true })),
        transaksi: trx,
        files: {}
      };
    },
    upsert(list, key, obj) {
      const i = list.findIndex(x => x[key] === obj[key]);
      if (i >= 0) list[i] = Object.assign({}, list[i], obj); else list.push(obj);
      return i >= 0 ? list[i] : obj;
    },
    async handle(action, d) {
      await new Promise(r => setTimeout(r, 250)); // tiru jeda jaringan
      const db = this.load();
      const ok = (data, message) => { this.save(db); return { success: true, data, message: message || 'OK' }; };
      switch (action) {
        case 'init': {
          const c = JSON.parse(JSON.stringify(db)); delete c.files;
          return { success: true, data: c };
        }
        case 'saveTransaksi': {
          const lama = db.transaksi.find(t => t.id_transaksi === d.id_transaksi);
          let struk = lama ? lama.struk_file_id : '';
          if (d.hapusStruk) struk = '';
          if (d.strukBase64) { struk = 'demo-struk-' + d.id_transaksi; db.files[struk] = d.strukBase64; }
          const t = {
            id_transaksi: d.id_transaksi, tanggal: d.tanggal, bulan: d.tanggal.slice(0, 7), jenis: d.jenis,
            nominal: Number(d.nominal), id_kategori: d.jenis === 'Pindah' ? '' : d.id_kategori,
            id_dompet: d.id_dompet, id_dompet_tujuan: d.jenis === 'Pindah' ? d.id_dompet_tujuan : '',
            keterangan: d.keterangan || '', struk_file_id: struk,
            status: lama ? lama.status : 'Aktif', dihapus_pada: lama ? lama.dihapus_pada : '',
            dibuat: lama ? lama.dibuat : new Date().toISOString(), diubah: new Date().toISOString()
          };
          return ok(this.upsert(db.transaksi, 'id_transaksi', t));
        }
        case 'setStatus': {
          const now = new Date().toISOString();
          db.transaksi.forEach(t => {
            if (d.ids.indexOf(t.id_transaksi) >= 0) { t.status = d.status; t.dihapus_pada = d.status === 'Sampah' ? now : ''; }
          });
          return ok({ dihapus_pada: now });
        }
        case 'hapusPermanen':
          db.transaksi = db.transaksi.filter(t => !(d.ids.indexOf(t.id_transaksi) >= 0 && t.status === 'Sampah'));
          return ok({});
        case 'saveDompet':
          return ok(this.upsert(db.dompet, 'id_dompet', Object.assign({ aktif: true, dibuat: new Date().toISOString() }, d)));
        case 'saveKategori':
          return ok(this.upsert(db.kategori, 'id_kategori', Object.assign({ aktif: true }, d)));
        case 'saveProfil':
          if (d.fotoBase64) { db.profil.foto_file_id = 'demo-foto-' + Date.now(); db.files[db.profil.foto_file_id] = d.fotoBase64; }
          if (d.nama !== undefined) db.profil.nama = d.nama;
          return ok(db.profil);
        case 'savePengaturan':
          db.pengaturan[d.kunci] = String(d.nilai);
          return ok(d);
        case 'getFile':
          if (!db.files[d.fileId]) throw new Error('Berkas tidak ditemukan');
          return { success: true, data: { fileId: d.fileId, dataUrl: db.files[d.fileId] } };
        case 'buatPdf':
          return { success: true, data: { demoPrint: true } };
        default:
          throw new Error('Aksi tidak dikenal');
      }
    },
    reset() { localStorage.removeItem(DB_KEY); }
  };

  window.API = { call, DEMO, getToken, setToken, clearToken, resetDemo: () => Demo.reset() };
})();
