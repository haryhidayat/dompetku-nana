/**
 * DOMPETKU — Logika aplikasi (vanilla JS, tanpa framework)
 * ------------------------------------------------------------
 * Pola kecepatan:
 *  1. Data terakhir disimpan di HP (localStorage) → tampil instan saat dibuka.
 *  2. Optimistic UI: perubahan langsung tampil, dikirim ke server di latar belakang.
 *  3. Antrean kirim (outbox): kalau sinyal putus, perubahan disimpan dan dikirim ulang otomatis.
 *  4. Semua hitungan (saldo, filter, laporan) dilakukan di HP — server hanya menyimpan.
 */
(function () {
  'use strict';

  /* ==========================================================
   * KONSTANTA & STATE
   * ========================================================== */
  const LS_DATA = 'dompetku_cache_v1';
  const LS_OUTBOX = 'dompetku_outbox_v1';
  const LS_FOTO = 'dompetku_foto_v1';
  const LS_TEMA = 'dompetku_tema';
  const LS_HIDE = 'dompetku_hide';
  const LS_LASTW = 'dompetku_last_wallet';

  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const PALET = ['#E50914', '#F59E0B', '#22C55E', '#0EA5E9', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316', '#94A3B8'];
  const WARNA_DOMPET = ['#E50914', '#B91C1C', '#F97316', '#CA8A04', '#16A34A', '#0D9488', '#0EA5E9', '#1E3A8A', '#7C3AED', '#DB2777', '#334155', '#111111'];
  const JENIS_DOMPET = { 'Tunai': '💵', 'Bank': '🏦', 'E-Wallet': '📱', 'Lainnya': '👛' };
  const EMOJI = ['💰', '🏫', '📚', '💼', '🎁', '📈', '🧾', '🍜', '☕', '🛵', '🚗', '⛽', '💡', '💧', '📶', '📱', '🛒', '👕', '💊', '🏥', '🎓', '✏️', '🏠', '🔧', '🎉', '🎮', '✈️', '🕌', '❤️', '👶', '🐱', '📦'];

  const S = {
    data: { profil: { nama: '', foto_file_id: '' }, pengaturan: { akumulasi_saldo: 'ON', tema: 'gelap' }, dompet: [], kategori: [], transaksi: [] },
    loaded: false,
    loadError: '',
    offline: false,
    outbox: [],
    foto: null,          // { id, dataUrl }
    fileCache: {},       // fileId → dataUrl
    route: 'home',
    locked: false,
    shownTotal: null,
    ui: {
      hide: lsGet(LS_HIDE) === '1',
      rBulan: ymNow(), rDompet: '', rJenis: '', rKat: '', rQ: '',
      lBulan: ymNow(), lDompet: '',
      katTab: 'Pengeluaran'
    }
  };

  /* ==========================================================
   * UTILITAS
   * ========================================================== */
  const $ = (s, el) => (el || document).querySelector(s);
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function rp(n) { return 'Rp ' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('id-ID'); }
  function rpSigned(n) { return (n < 0 ? '−' : '') + rp(n); }
  function rpShort(n) {
    n = Math.abs(n);
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace('.0', '').replace('.', ',') + ' M';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' jt';
    if (n >= 1e3) return Math.round(n / 1e3) + ' rb';
    return String(Math.round(n));
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ymNow() { return todayStr().slice(0, 7); }
  function ymAdd(ym, k) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function ymLabel(ym) { const [y, m] = ym.split('-').map(Number); return BULAN[m - 1] + ' ' + y; }
  function ymShort(ym) { return BLN[Number(ym.split('-')[1]) - 1]; }
  function parseDate(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); }
  function dateLong(s) { const d = parseDate(s); return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear(); }
  function dateShort(s) { const d = parseDate(s); return d.getDate() + ' ' + BLN[d.getMonth()]; }
  function dayHead(s) {
    const t = todayStr();
    const y = new Date(); y.setDate(y.getDate() - 1);
    const ys = y.getFullYear() + '-' + pad(y.getMonth() + 1) + '-' + pad(y.getDate());
    if (s === t) return 'Hari ini';
    if (s === ys) return 'Kemarin';
    return dateLong(s);
  }
  function uid(p) { return p + '-' + todayStr().replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 10); }
  function num(str) { return Number(String(str || '').replace(/\D/g, '')) || 0; }
  function fmtNum(n) { return n ? Number(n).toLocaleString('id-ID') : ''; }
  function initial(nama) { return (String(nama || '?').trim()[0] || '?').toUpperCase(); }
  function greet() { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; }
  function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms || 8); } catch (e) { /* abaikan */ } }

  const ICON = {
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.3-.5 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7 7 7-7"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12l7-7 7 7"/></svg>',
    swap: '<svg viewBox="0 0 24 24"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
    chart: '<svg viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>',
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1.3"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
    layers: '<svg viewBox="0 0 24 24"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>',
    restore: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 1 2.3 5.7M4 20v-6h6"/></svg>',
    image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5L5 20"/></svg>'
  };

  /* ==========================================================
   * DATA: SIMPAN LOKAL & PERHITUNGAN
   * ========================================================== */
  function saveCache() { lsSet(LS_DATA, JSON.stringify(S.data)); }
  function saveOutbox() {
    if (!lsSet(LS_OUTBOX, JSON.stringify(S.outbox))) {
      // memori HP penuh: buang foto struk di antrean, data tetap aman
      S.outbox.forEach(j => { if (j.data && j.data.strukBase64) delete j.data.strukBase64; });
      lsSet(LS_OUTBOX, JSON.stringify(S.outbox));
    }
  }
  const dompetById = id => S.data.dompet.find(d => d.id_dompet === id);
  const katById = id => S.data.kategori.find(k => k.id_kategori === id);
  const activeTx = () => S.data.transaksi.filter(t => t.status !== 'Sampah');
  const trashTx = () => S.data.transaksi.filter(t => t.status === 'Sampah');
  const aktifDompet = () => S.data.dompet.filter(d => d.aktif !== false);
  const akumulasiOn = () => S.data.pengaturan.akumulasi_saldo !== 'OFF';
  const pendingIds = () => { const s = new Set(); S.outbox.forEach(j => (j.ids || []).forEach(id => s.add(id))); return s; };

  // Pengaruh satu transaksi terhadap saldo sebuah dompet
  function effect(t, did) {
    const n = Number(t.nominal) || 0;
    if (t.jenis === 'Masuk') return t.id_dompet === did ? n : 0;
    if (t.jenis === 'Keluar') return t.id_dompet === did ? -n : 0;
    if (t.jenis === 'Pindah') return (t.id_dompet_tujuan === did ? n : 0) - (t.id_dompet === did ? n : 0);
    return 0;
  }
  // Saldo dompet (ids) sampai akhir bulan endYm (null = semua waktu)
  function saldoAt(ids, endYm) {
    let s = 0;
    ids.forEach(id => { const d = dompetById(id); if (d) s += Number(d.saldo_awal) || 0; });
    activeTx().forEach(t => {
      if (endYm && t.bulan > endYm) return;
      ids.forEach(id => { s += effect(t, id); });
    });
    return s;
  }
  const saldoDompet = id => saldoAt([id], null);
  const totalSaldo = () => aktifDompet().reduce((a, d) => a + saldoDompet(d.id_dompet), 0);

  function report(ym, did) {
    const ids = did ? [did] : S.data.dompet.map(d => d.id_dompet);
    let masuk = 0, keluar = 0, pindah = 0;
    const km = {}, kk = {};
    activeTx().forEach(t => {
      if (t.bulan !== ym) return;
      const n = Number(t.nominal) || 0;
      if (t.jenis === 'Masuk' && (!did || t.id_dompet === did)) { masuk += n; km[t.id_kategori] = (km[t.id_kategori] || 0) + n; }
      else if (t.jenis === 'Keluar' && (!did || t.id_dompet === did)) { keluar += n; kk[t.id_kategori] = (kk[t.id_kategori] || 0) + n; }
      else if (t.jenis === 'Pindah' && did) { pindah += effect(t, did); }
    });
    const akum = akumulasiOn();
    const saldoAwal = akum ? saldoAt(ids, ymAdd(ym, -1)) : 0;
    const toList = (m, tot) => Object.keys(m).map(id => {
      const k = katById(id) || { nama: 'Tanpa kategori', ikon: '❔' };
      return { id, nama: k.nama, ikon: k.ikon, total: m[id], persen: tot ? m[id] / tot * 100 : 0 };
    }).sort((a, b) => b.total - a.total);
    return {
      ym, did, akum, masuk, keluar, pindah, saldoAwal,
      saldoAkhir: saldoAwal + masuk - keluar + pindah,
      katMasuk: toList(km, masuk), katKeluar: toList(kk, keluar)
    };
  }

  function txSort(a, b) {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
    return String(b.dibuat || '').localeCompare(String(a.dibuat || ''));
  }

  /* ==========================================================
   * SINKRONISASI DENGAN SERVER
   * ========================================================== */
  function normalizeData(d) {
    d = d || {};
    return {
      profil: d.profil || { nama: '', foto_file_id: '' },
      pengaturan: Object.assign({ akumulasi_saldo: 'ON', tema: 'gelap' }, d.pengaturan || {}),
      dompet: (d.dompet || []).map(x => Object.assign({}, x, { saldo_awal: Number(x.saldo_awal) || 0, aktif: x.aktif !== false && x.aktif !== 'FALSE' })),
      kategori: (d.kategori || []).map(x => Object.assign({}, x, { aktif: x.aktif !== false && x.aktif !== 'FALSE' })),
      transaksi: (d.transaksi || []).map(x => Object.assign({}, x, {
        nominal: Number(x.nominal) || 0,
        tanggal: String(x.tanggal).slice(0, 10),
        bulan: String(x.bulan || x.tanggal).slice(0, 7),
        status: x.status || 'Aktif'
      }))
    };
  }

  let syncing = false;
  async function sync(opts) {
    if (syncing || S.locked) return;
    syncing = true;
    try {
      await flushOutbox();
      if (S.outbox.length) return; // masih ada antrean (offline) — jangan timpa data lokal
      const r = await API.call('init');
      const fresh = normalizeData(r.data);
      const changed = JSON.stringify(fresh) !== JSON.stringify(S.data);
      S.data = fresh;
      S.loaded = true;
      S.loadError = '';
      setOffline(false);
      saveCache();
      if (!lsGet(LS_TEMA) && fresh.pengaturan.tema) applyTheme(fresh.pengaturan.tema, false);
      if (changed || (opts && opts.force)) renderCurrent({ soft: true });
      loadFoto();
      if (opts && opts.toast) toast('Data diperbarui');
    } catch (e) {
      if (e.code === 'AUTH') return; // layar PIN tampil lewat event dompetku:auth
      if (!S.loaded) { S.loadError = e.message; renderCurrent(); }
      else { setOffline(true); if (opts && opts.toast) toast(e.message, 'error'); }
    } finally {
      syncing = false;
    }
  }

  function enqueue(action, data, ids) {
    S.outbox.push({ jid: uid('JOB'), action, data, ids: ids || [] });
    saveOutbox();
    updateTopbar();
    flushOutbox();
  }

  let flushing = null;
  function flushOutbox() {
    if (S.locked) return Promise.resolve();
    if (flushing) return flushing;
    flushing = (async () => {
      await Promise.resolve(); // pastikan `flushing` sudah terisi sebelum selesai
      let resync = false;
      while (S.outbox.length) {
        const job = S.outbox[0];
        try {
          const r = await API.call(job.action, job.data);
          S.outbox.shift();
          saveOutbox();
          applyResult(job, r.data);
          setOffline(false);
        } catch (e) {
          if (e.code === 'AUTH') {
            break; // perlu PIN dulu — antrean tetap disimpan
          } else if (e.server) {
            // ditolak server (data tidak valid) → buang dari antrean, ambil ulang data asli
            S.outbox.shift();
            saveOutbox();
            toast('Gagal disimpan: ' + e.message, 'error');
            resync = true;
          } else {
            setOffline(true);
            break;
          }
        }
      }
      flushing = null;
      updateTopbar();
      renderCurrent({ soft: true });
      if (resync && !S.outbox.length) setTimeout(() => sync(), 300);
    })();
    return flushing;
  }

  function applyResult(job, data) {
    if (!data) return;
    if (job.action === 'saveTransaksi') {
      const i = S.data.transaksi.findIndex(t => t.id_transaksi === data.id_transaksi);
      if (i >= 0) {
        const localStruk = S.data.transaksi[i].struk_file_id;
        if (localStruk && /^local-/.test(localStruk) && data.struk_file_id) {
          S.fileCache[data.struk_file_id] = S.fileCache[localStruk];
        }
        S.data.transaksi[i] = normalizeData({ transaksi: [data] }).transaksi[0];
      }
    } else if (job.action === 'saveProfil') {
      if (data.foto_file_id && job.data.fotoBase64) {
        S.foto = { id: data.foto_file_id, dataUrl: job.data.fotoBase64 };
        lsSet(LS_FOTO, JSON.stringify(S.foto));
      }
      S.data.profil = Object.assign({}, S.data.profil, data);
    }
    saveCache();
  }

  async function loadFoto() {
    const id = S.data.profil.foto_file_id;
    if (!id || /^local-/.test(id)) return;
    if (S.foto && S.foto.id === id) return;
    try {
      const r = await API.call('getFile', { fileId: id });
      S.foto = { id, dataUrl: r.data.dataUrl };
      lsSet(LS_FOTO, JSON.stringify(S.foto));
      renderCurrent({ soft: true });
    } catch (e) { /* tampilkan inisial saja */ }
  }

  function setOffline(v) {
    if (S.offline === v) return;
    S.offline = v;
    updateTopbar();
  }

  function updateTopbar() {
    const el = $('#topbar');
    const n = S.outbox.length;
    if (S.offline && n) {
      el.className = 'topbar offline';
      el.textContent = 'Offline · ' + n + ' perubahan menunggu dikirim';
      el.hidden = false;
    } else if (S.offline) {
      el.className = 'topbar offline';
      el.textContent = 'Offline · menampilkan data terakhir';
      el.hidden = false;
    } else if (API.DEMO) {
      el.className = 'topbar';
      el.textContent = 'Mode Demo · data contoh, belum terhubung ke Google Sheets';
      el.hidden = false;
    } else {
      el.hidden = true;
    }
  }

  /* ==========================================================
   * NAVIGASI (hash) & TEMA
   * ========================================================== */
  const MAIN = ['home', 'riwayat', 'laporan', 'profil'];
  const SUB = ['dompet', 'kategori', 'sampah'];
  let inAppNav = false;

  function go(r) {
    inAppNav = true;
    if (location.hash === '#' + r) route(); else location.hash = r;
  }

  function route() {
    let r = (location.hash || '#home').slice(1);
    if (MAIN.indexOf(r) < 0 && SUB.indexOf(r) < 0) r = 'home';
    if (S.loaded && !S.data.profil.nama) r = 'onboarding';
    S.route = r;
    const pageId = SUB.indexOf(r) >= 0 ? 'sub' : r;
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.dataset.page === pageId));
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.go === r));
    $('#nav').hidden = !(MAIN.indexOf(r) >= 0);
    window.scrollTo(0, 0);
    renderCurrent();
  }

  function renderCurrent(opt) {
    const r = S.route;
    if (!S.loaded) { renderLoading(); return; }
    if (!S.data.profil.nama && r !== 'onboarding') { route(); return; }
    if (r === 'onboarding') { if (!(opt && opt.soft)) renderOnboarding(); return; }
    if (r === 'home') renderHome();
    else if (r === 'riwayat') {
      const f = document.activeElement;
      if (opt && opt.soft && f && f.id === 'rSearch') renderRiwayatList(); else renderRiwayat();
    }
    else if (r === 'laporan') renderLaporan();
    else if (r === 'profil') renderProfil();
    else if (r === 'dompet') renderKelolaDompet();
    else if (r === 'kategori') renderKelolaKategori();
    else if (r === 'sampah') renderSampah();
  }

  function applyTheme(t, persist) {
    const set = () => {
      document.documentElement.setAttribute('data-theme', t);
      const m = $('meta[name=theme-color]');
      if (m) m.setAttribute('content', t === 'terang' ? '#F4F4F6' : '#0B0B0D');
    };
    if (persist && document.startViewTransition) document.startViewTransition(set); else set();
    if (persist) {
      lsSet(LS_TEMA, t);
      S.data.pengaturan.tema = t;
      saveCache();
      enqueue('savePengaturan', { kunci: 'tema', nilai: t });
    }
  }
  const curTheme = () => document.documentElement.getAttribute('data-theme') || 'gelap';

  /* ==========================================================
   * KOMPONEN KECIL
   * ========================================================== */
  function avatarHtml(cls) {
    const p = S.data.profil;
    const src = S.foto && S.foto.id === p.foto_file_id ? S.foto.dataUrl : (S.fileCache[p.foto_file_id] || '');
    return '<div class="avatar ' + (cls || '') + '">' + (src ? '<img src="' + src + '" alt="Foto profil">' : esc(initial(p.nama))) + '</div>';
  }

  function txRow(t, ctx) {
    const pend = ctx.pending.has(t.id_transaksi);
    const k = katById(t.id_kategori);
    const d = dompetById(t.id_dompet);
    const d2 = dompetById(t.id_dompet_tujuan);
    let icon, title, sub, amt, cls;
    if (t.jenis === 'Pindah') {
      icon = '🔁';
      title = t.keterangan || 'Pindah Saldo';
      sub = (d ? d.nama : '?') + ' → ' + (d2 ? d2.nama : '?');
      if (ctx.did) {
        const e = effect(t, ctx.did);
        amt = (e > 0 ? '+' : '−') + rp(e); cls = e > 0 ? 'amt-in' : 'amt-out';
      } else { amt = rp(t.nominal); cls = 'amt-move'; }
    } else {
      icon = k ? k.ikon : '❔';
      title = t.keterangan || (k ? k.nama : 'Transaksi');
      sub = (k ? k.nama : 'Tanpa kategori') + ' · ' + (d ? d.nama : '?');
      const masuk = t.jenis === 'Masuk';
      amt = (masuk ? '+' : '−') + rp(t.nominal); cls = masuk ? 'amt-in' : 'amt-out';
    }
    return '<button class="tx' + (pend ? ' pending' : '') + '" data-act="detail" data-id="' + esc(t.id_transaksi) + '">' +
      '<div class="t-ic">' + esc(icon) + '</div>' +
      '<div class="t-mid"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></div>' +
      '<div class="t-amt ' + cls + '">' + amt + '<small>' + (ctx.showDate ? esc(dateShort(t.tanggal)) : (t.struk_file_id ? '🧾 struk' : '')) + '</small></div>' +
      '</button>';
  }

  function monthSwitch(key, ym) {
    const next = ymAdd(ym, 1);
    return '<div class="month">' +
      '<button data-act="month" data-key="' + key + '" data-k="-1" aria-label="Bulan sebelumnya">' + ICON.left + '</button>' +
      '<b>' + ymLabel(ym) + '</b>' +
      '<button data-act="month" data-key="' + key + '" data-k="1" aria-label="Bulan berikutnya"' + (next > ymNow() ? ' disabled' : '') + '>' + ICON.right + '</button>' +
      '</div>';
  }

  function dompetChips(key, cur) {
    return '<div class="chips">' +
      '<button class="chip' + (!cur ? ' on' : '') + '" data-act="fdompet" data-key="' + key + '" data-id="">Semua dompet</button>' +
      S.data.dompet.filter(d => d.aktif !== false || d.id_dompet === cur).map(d =>
        '<button class="chip' + (cur === d.id_dompet ? ' on' : '') + '" data-act="fdompet" data-key="' + key + '" data-id="' + esc(d.id_dompet) + '">' +
        '<span class="dot" style="background:' + esc(d.warna) + '"></span>' + esc(d.nama) + '</button>').join('') +
      '</div>';
  }

  /* ==========================================================
   * HALAMAN: MEMUAT
   * ========================================================== */
  function renderLoading() {
    const el = $('#page-' + (SUB.indexOf(S.route) >= 0 ? 'sub' : S.route === 'onboarding' ? 'home' : S.route)) || $('#page-home');
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p === el));
    if (S.loadError) {
      el.innerHTML = '<div class="empty" style="padding-top:30vh"><div class="e-ic">📡</div><b>Gagal memuat data</b><p style="margin:6px 0 18px">' + esc(S.loadError) + '</p>' +
        '<button class="btn" data-act="retry" style="max-width:220px;margin:0 auto">' + ICON.refresh + 'Coba lagi</button></div>';
      return;
    }
    el.innerHTML =
      '<div class="head"><div class="sk" style="width:46px;height:46px;border-radius:50%"></div><div style="flex:1"><div class="sk" style="height:12px;width:40%;margin-bottom:8px"></div><div class="sk" style="height:16px;width:60%"></div></div></div>' +
      '<div class="sk" style="height:170px;border-radius:26px"></div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:20px 0"><div class="sk" style="height:56px"></div><div class="sk" style="height:56px"></div><div class="sk" style="height:56px"></div><div class="sk" style="height:56px"></div></div>' +
      '<div class="sk" style="height:104px;margin-bottom:22px"></div><div class="sk" style="height:220px"></div>';
  }

  /* ==========================================================
   * HALAMAN: BERANDA
   * ========================================================== */
  function renderHome() {
    const el = $('#page-home');
    const p = S.data.profil;
    const ym = ymNow();
    const rep = report(ym, '');
    const total = totalSaldo();
    const pend = pendingIds();
    const recent = activeTx().sort(txSort).slice(0, 5);
    const hide = S.ui.hide;
    const fromTotal = S.shownTotal == null ? 0 : S.shownTotal;

    el.innerHTML =
      '<div class="head">' +
        '<button data-act="go" data-r="profil" aria-label="Profil">' + avatarHtml() + '</button>' +
        '<div class="greet"><small>' + greet() + ',</small><b>' + esc(p.nama || 'Pemilik') + '</b></div>' +
        '<button class="icon-btn" data-act="theme" aria-label="Ganti tema">' + (curTheme() === 'gelap' ? ICON.sun : ICON.moon) + '</button>' +
      '</div>' +
      '<div class="card-saldo">' +
        '<div class="row1"><span>Total Saldo</span><span class="brand">Dompetku</span></div>' +
        '<div class="amount"><b id="totalSaldo">' + (hide ? 'Rp ••••••' : rpSigned(fromTotal)) + '</b>' +
          '<button class="eye" data-act="hide" aria-label="Sembunyikan saldo">' + (hide ? ICON.eyeOff : ICON.eye) + '</button></div>' +
        '<div class="flow">' +
          '<div><small>↓ Pemasukan ' + BLN[Number(ym.slice(5)) - 1] + '</small><b>' + (hide ? '•••' : rp(rep.masuk)) + '</b></div>' +
          '<div><small>↑ Pengeluaran ' + BLN[Number(ym.slice(5)) - 1] + '</small><b>' + (hide ? '•••' : rp(rep.keluar)) + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="quick">' +
        '<button data-act="new" data-jenis="Masuk"><span class="q-ic in">' + ICON.down + '</span>Pemasukan</button>' +
        '<button data-act="new" data-jenis="Keluar"><span class="q-ic out">' + ICON.up + '</span>Pengeluaran</button>' +
        '<button data-act="new" data-jenis="Pindah"><span class="q-ic">' + ICON.swap + '</span>Pindah</button>' +
        '<button data-act="go" data-r="laporan"><span class="q-ic">' + ICON.chart + '</span>Laporan</button>' +
      '</div>' +
      '<div class="sec-h"><h2>Dompet Saya</h2><button data-act="go" data-r="dompet">Kelola</button></div>' +
      '<div class="wallets">' +
        aktifDompet().map(d =>
          '<button class="wallet" style="background:' + esc(d.warna) + '" data-act="walletRiwayat" data-id="' + esc(d.id_dompet) + '">' +
            '<small>' + (JENIS_DOMPET[d.jenis] || '👛') + ' ' + esc(d.jenis) + '</small>' +
            '<div><b>' + esc(d.nama) + '</b><span class="w-saldo">' + (hide ? 'Rp •••' : rpSigned(saldoDompet(d.id_dompet))) + '</span></div>' +
          '</button>').join('') +
        '<button class="wallet add" data-act="formDompet">' + ICON.plus + 'Tambah</button>' +
      '</div>' +
      '<div class="sec-h"><h2>Transaksi Terakhir</h2><button data-act="go" data-r="riwayat">Lihat semua</button></div>' +
      (recent.length
        ? '<div class="list stagger">' + recent.map(t => txRow(t, { pending: pend, showDate: true })).join('') + '</div>'
        : '<div class="list"><div class="empty"><div class="e-ic">🧾</div>Belum ada transaksi.<br>Ketuk tombol <b>+</b> untuk mencatat.</div></div>');

    // animasi angka total saldo
    if (!hide && fromTotal !== total) countUp($('#totalSaldo'), fromTotal, total);
    S.shownTotal = total;
  }

  function countUp(el, from, to) {
    if (!el || from === to) return;
    const t0 = performance.now(), dur = 700;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = rpSigned(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ==========================================================
   * HALAMAN: RIWAYAT
   * ========================================================== */
  function renderRiwayat() {
    const el = $('#page-riwayat');
    const u = S.ui;
    const kats = S.data.kategori.filter(k => !u.rJenis || u.rJenis === 'Pindah' ? true : (u.rJenis === 'Masuk' ? k.tipe === 'Pemasukan' : k.tipe === 'Pengeluaran'));
    el.innerHTML =
      '<div class="page-title"><h1>Riwayat</h1></div>' +
      monthSwitch('r', u.rBulan) +
      '<label class="search">' + ICON.search + '<input id="rSearch" type="search" placeholder="Cari keterangan…" value="' + esc(u.rQ) + '" autocomplete="off"></label>' +
      dompetChips('r', u.rDompet) +
      '<div class="chips">' + [['', 'Semua'], ['Masuk', 'Pemasukan'], ['Keluar', 'Pengeluaran'], ['Pindah', 'Pindah saldo']].map(j =>
        '<button class="chip' + (u.rJenis === j[0] ? ' on' : '') + '" data-act="fjenis" data-v="' + j[0] + '">' + j[1] + '</button>').join('') + '</div>' +
      (u.rJenis !== 'Pindah'
        ? '<div class="field" style="margin-bottom:12px"><select class="input" id="rKat" style="height:44px"><option value="">Semua kategori</option>' +
          kats.map(k => '<option value="' + esc(k.id_kategori) + '"' + (u.rKat === k.id_kategori ? ' selected' : '') + '>' + esc(k.ikon + ' ' + k.nama) + '</option>').join('') +
          '</select></div>' : '') +
      '<div id="rList"></div>';
    renderRiwayatList(true);
  }

  function renderRiwayatList(animate) {
    const box = $('#rList');
    if (!box) return;
    const u = S.ui;
    const q = u.rQ.trim().toLowerCase();
    const list = activeTx().filter(t => {
      if (t.bulan !== u.rBulan) return false;
      if (u.rDompet && t.id_dompet !== u.rDompet && t.id_dompet_tujuan !== u.rDompet) return false;
      if (u.rJenis && t.jenis !== u.rJenis) return false;
      if (u.rKat && t.id_kategori !== u.rKat) return false;
      if (q) {
        const k = katById(t.id_kategori);
        const hay = (t.keterangan + ' ' + (k ? k.nama : '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(txSort);

    let masuk = 0, keluar = 0;
    list.forEach(t => {
      const e = u.rDompet ? effect(t, u.rDompet) : (t.jenis === 'Masuk' ? t.nominal : t.jenis === 'Keluar' ? -t.nominal : 0);
      if (e > 0) masuk += e; else keluar -= e;
    });

    const pend = pendingIds();
    let html = '<div class="sum-row"><div class="sum-box"><small>Masuk</small><b class="amt-in">' + rp(masuk) + '</b></div>' +
      '<div class="sum-box"><small>Keluar</small><b class="amt-out">' + rp(keluar) + '</b></div></div>';
    if (!list.length) {
      html += '<div class="empty"><div class="e-ic">🔍</div>Tidak ada transaksi' + (q || u.rDompet || u.rJenis || u.rKat ? ' yang cocok dengan filter.' : ' di bulan ini.') + '</div>';
    } else {
      const groups = [];
      list.forEach(t => {
        const g = groups[groups.length - 1];
        if (g && g.tanggal === t.tanggal) g.items.push(t); else groups.push({ tanggal: t.tanggal, items: [t] });
      });
      html += groups.map(g => {
        const net = g.items.reduce((a, t) => a + (u.rDompet ? effect(t, u.rDompet) : t.jenis === 'Masuk' ? t.nominal : t.jenis === 'Keluar' ? -t.nominal : 0), 0);
        return '<div class="day-h"><span>' + esc(dayHead(g.tanggal)) + '</span><span>' + (net ? (net > 0 ? '+' : '−') + rp(net) : '') + '</span></div>' +
          '<div class="list' + (animate ? ' stagger' : '') + '">' + g.items.map(t => txRow(t, { pending: pend, did: u.rDompet })).join('') + '</div>';
      }).join('');
    }
    box.innerHTML = html;
  }

  /* ==========================================================
   * HALAMAN: LAPORAN
   * ========================================================== */
  function donut(items, total, label) {
    const R = 50, C = 2 * Math.PI * R;
    const top = items.slice(0, 6);
    const rest = items.slice(6).reduce((a, x) => a + x.total, 0);
    if (rest) top.push({ nama: 'Lainnya', total: rest, persen: rest / total * 100 });
    let off = 0;
    const segs = top.map((x, i) => {
      const len = total ? x.total / total * C : 0;
      const s = '<circle r="' + R + '" cx="60" cy="60" stroke="' + PALET[i % PALET.length] + '" style="stroke-dasharray:0 ' + C + '" data-len="' + len + '" stroke-dashoffset="' + (-off) + '"/>';
      off += len;
      return s;
    }).join('');
    return '<div class="donut-wrap">' +
      '<div class="donut"><svg viewBox="0 0 120 120"><circle r="' + R + '" cx="60" cy="60" stroke="var(--surface-2)" style="stroke-width:16"/>' + segs + '</svg>' +
        '<div class="center"><div>' + label + '<b>' + rpShort(total) + '</b></div></div></div>' +
      '<div class="legend">' + (top.length ? top.map((x, i) =>
        '<div><i style="background:' + PALET[i % PALET.length] + '"></i><span>' + esc(x.nama) + '</span><em>' + Math.round(x.persen) + '%</em></div>').join('')
        : '<div><span style="color:var(--muted)">Belum ada data</span></div>') +
      '</div></div>';
  }

  function catRows(items, color) {
    if (!items.length) return '';
    const max = items[0].total || 1;
    return '<div class="cat-rows">' + items.map((x, i) =>
      '<div class="cat-row"><div class="cr-top"><span>' + esc(x.ikon + ' ' + x.nama) + '</span><b>' + rp(x.total) + '</b></div>' +
      '<div class="bar-bg"><div class="bar-fill" style="width:' + (x.total / max * 100) + '%;background:' + (color || PALET[i % PALET.length]) + ';animation-delay:' + (i * 0.05) + 's"></div></div></div>').join('') + '</div>';
  }

  function renderLaporan() {
    const el = $('#page-laporan');
    const u = S.ui;
    const r = report(u.lBulan, u.lDompet);
    const months = [];
    for (let i = 5; i >= 0; i--) months.push(ymAdd(u.lBulan, -i));
    const mreps = months.map(m => report(m, u.lDompet));
    const max = Math.max(1, ...mreps.map(x => Math.max(x.masuk, x.keluar)));

    el.innerHTML =
      '<div class="page-title"><h1>Laporan</h1><button class="icon-btn" data-act="pdf" aria-label="Unduh PDF">' + ICON.file + '</button></div>' +
      monthSwitch('l', u.lBulan) +
      dompetChips('l', u.lDompet) +
      '<div class="rep-card"><h3>Ringkasan<small>' + (r.akum ? 'Akumulasi saldo: ON' : 'Akumulasi saldo: OFF') + '</small></h3><div class="rep-sum">' +
        (r.akum ? '<div><span>Saldo awal bulan</span><b>' + rpSigned(r.saldoAwal) + '</b></div>' : '') +
        '<div><span>Pemasukan</span><b class="amt-in">+' + rp(r.masuk) + '</b></div>' +
        '<div><span>Pengeluaran</span><b class="amt-out">−' + rp(r.keluar) + '</b></div>' +
        (u.lDompet && r.pindah ? '<div><span>Pindah saldo (bersih)</span><b>' + (r.pindah > 0 ? '+' : '−') + rp(r.pindah) + '</b></div>' : '') +
        '<div class="total"><span>' + (r.akum ? 'Saldo akhir bulan' : 'Selisih bulan ini') + '</span><b class="' + (r.saldoAkhir < 0 ? 'amt-out' : '') + '">' + rpSigned(r.saldoAkhir) + '</b></div>' +
      '</div></div>' +
      '<div class="rep-card"><h3>Sumber Pemasukan<small>' + rp(r.masuk) + '</small></h3>' + donut(r.katMasuk, r.masuk, 'Masuk') + catRows(r.katMasuk, 'var(--green)') + '</div>' +
      '<div class="rep-card"><h3>Pengeluaran per Kategori<small>' + rp(r.keluar) + '</small></h3>' + donut(r.katKeluar, r.keluar, 'Keluar') + catRows(r.katKeluar) + '</div>' +
      '<div class="rep-card"><h3>Tren 6 Bulan</h3><div class="bars">' + mreps.map((x, i) =>
        '<div class="b-col' + (x.ym === u.lBulan ? ' cur' : '') + '"><div class="b-pair">' +
          '<div class="b in" style="height:' + (x.masuk / max * 100) + '%;animation-delay:' + (i * 0.05) + 's"></div>' +
          '<div class="b out" style="height:' + (x.keluar / max * 100) + '%;animation-delay:' + (i * 0.05 + 0.03) + 's"></div>' +
        '</div><small>' + ymShort(x.ym) + '</small></div>').join('') +
      '</div><div class="bar-legend"><span><i style="background:var(--green)"></i>Pemasukan</span><span><i style="background:var(--red)"></i>Pengeluaran</span></div></div>' +
      '<button class="btn" data-act="pdf">' + ICON.file + 'Unduh Laporan PDF</button>';

    // jalankan animasi donat setelah tampil
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.querySelectorAll('.donut circle[data-len]').forEach(c => {
        const C = 2 * Math.PI * 50;
        c.style.strokeDasharray = c.dataset.len + ' ' + (C - c.dataset.len);
      });
    }));
  }

  /* ---------- PDF hitam-putih ---------- */
  function pdfHtml(r) {
    const d = r.did ? dompetById(r.did) : null;
    const ids = r.did ? [r.did] : S.data.dompet.map(x => x.id_dompet);
    const tx = activeTx().filter(t => t.bulan === r.ym && (!r.did || t.id_dompet === r.did || t.id_dompet_tujuan === r.did))
      .sort((a, b) => a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0);
    const now = new Date();
    const cetak = now.getDate() + ' ' + BULAN[now.getMonth()] + ' ' + now.getFullYear() + ', ' + pad(now.getHours()) + '.' + pad(now.getMinutes());
    const katTable = (items, tot, judul) =>
      '<h2>' + judul + '</h2><table><tr><th style="width:8%">No</th><th>Kategori</th><th class="r" style="width:30%">Jumlah</th><th class="r" style="width:14%">%</th></tr>' +
      (items.length ? items.map((x, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(x.nama) + '</td><td class="r">' + rp(x.total) + '</td><td class="r">' + x.persen.toFixed(1).replace('.', ',') + '</td></tr>').join('')
        : '<tr><td colspan="4" class="c">Tidak ada data</td></tr>') +
      '<tr class="tot"><td colspan="2">Total</td><td class="r">' + rp(tot) + '</td><td class="r">100</td></tr></table>';

    const rows = tx.map((t, i) => {
      const k = katById(t.id_kategori), dd = dompetById(t.id_dompet), d2 = dompetById(t.id_dompet_tujuan);
      let masuk = '', keluar = '';
      if (t.jenis === 'Masuk') masuk = rp(t.nominal);
      else if (t.jenis === 'Keluar') keluar = rp(t.nominal);
      else if (r.did) { if (effect(t, r.did) > 0) masuk = rp(t.nominal); else keluar = rp(t.nominal); }
      const kat = t.jenis === 'Pindah' ? 'Pindah saldo' : (k ? k.nama : '-');
      const dom = t.jenis === 'Pindah' ? (dd ? dd.nama : '?') + ' → ' + (d2 ? d2.nama : '?') : (dd ? dd.nama : '-');
      return '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(dateShort(t.tanggal)) + '</td><td>' + esc(t.keterangan || '-') + '</td><td>' + esc(kat) + '</td><td>' + esc(dom) + '</td><td class="r">' + masuk + '</td><td class="r">' + keluar + '</td></tr>';
    }).join('');

    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Laporan Dompetku ' + r.ym + '</title><style>' +
      '@page{size:A4;margin:15mm 14mm}' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#000;font-size:10pt;line-height:1.35;margin:0}' +
      '.kop{border-bottom:2.5px solid #000;padding-bottom:8px;margin-bottom:12px}' +
      'h1{font-size:17pt;margin:0 0 2px;letter-spacing:.5px}h2{font-size:11.5pt;margin:16px 0 6px;text-transform:uppercase;letter-spacing:.4px}' +
      '.meta td{border:0;padding:1px 10px 1px 0;font-size:10pt}' +
      'table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:4px 6px;vertical-align:top}' +
      'th{background:#e6e6e6;font-weight:bold;text-align:left}.r{text-align:right}.c{text-align:center}' +
      '.tot td{font-weight:bold;background:#f2f2f2}.big td{font-size:11pt}' +
      '.foot{margin-top:22px;font-size:8.5pt;color:#333;border-top:1px solid #000;padding-top:6px}' +
      '</style></head><body>' +
      '<div class="kop"><h1>LAPORAN KEUANGAN BULANAN</h1><div>Dompetku — Catatan Keuangan Pribadi</div></div>' +
      '<table class="meta"><tr><td>Nama</td><td>: ' + esc(S.data.profil.nama || '-') + '</td></tr>' +
      '<tr><td>Periode</td><td>: ' + ymLabel(r.ym) + '</td></tr>' +
      '<tr><td>Dompet</td><td>: ' + esc(d ? d.nama : 'Semua dompet') + '</td></tr>' +
      '<tr><td>Akumulasi saldo</td><td>: ' + (r.akum ? 'ON (saldo dibawa dari bulan lalu)' : 'OFF (dihitung dari nol)') + '</td></tr>' +
      '<tr><td>Dicetak</td><td>: ' + cetak + '</td></tr></table>' +
      '<h2>Ringkasan</h2><table class="big">' +
      (r.akum ? '<tr><td>Saldo awal bulan</td><td class="r">' + rpSigned(r.saldoAwal) + '</td></tr>' : '') +
      '<tr><td>Total pemasukan</td><td class="r">' + rp(r.masuk) + '</td></tr>' +
      '<tr><td>Total pengeluaran</td><td class="r">' + rp(r.keluar) + '</td></tr>' +
      (r.did && r.pindah ? '<tr><td>Pindah saldo (bersih)</td><td class="r">' + rpSigned(r.pindah) + '</td></tr>' : '') +
      '<tr class="tot"><td>' + (r.akum ? 'Saldo akhir bulan' : 'Selisih bulan ini') + '</td><td class="r">' + rpSigned(r.saldoAkhir) + '</td></tr></table>' +
      katTable(r.katMasuk, r.masuk, 'Pemasukan per Kategori') +
      katTable(r.katKeluar, r.keluar, 'Pengeluaran per Kategori') +
      '<h2>Saldo per Dompet (akhir ' + ymLabel(r.ym) + ')</h2><table><tr><th style="width:8%">No</th><th>Dompet</th><th>Jenis</th><th class="r" style="width:30%">Saldo</th></tr>' +
      ids.map((id, i) => { const x = dompetById(id); return '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(x.nama) + (x.aktif === false ? ' (nonaktif)' : '') + '</td><td>' + esc(x.jenis) + '</td><td class="r">' + rpSigned(saldoAt([id], r.ym)) + '</td></tr>'; }).join('') +
      '</table>' +
      '<h2>Rincian Transaksi</h2><table><tr><th style="width:5%">No</th><th style="width:10%">Tgl</th><th>Keterangan</th><th style="width:17%">Kategori</th><th style="width:15%">Dompet</th><th class="r" style="width:14%">Masuk</th><th class="r" style="width:14%">Keluar</th></tr>' +
      (rows || '<tr><td colspan="7" class="c">Tidak ada transaksi</td></tr>') + '</table>' +
      '<div class="foot">Dokumen ini dibuat otomatis oleh aplikasi Dompetku.</div>' +
      '</body></html>';
  }

  async function downloadPdf(btn) {
    const r = report(S.ui.lBulan, S.ui.lDompet);
    const html = pdfHtml(r);
    const fname = 'Laporan-Dompetku-' + r.ym + '.pdf';
    if (API.DEMO) { printHtml(html); return; }
    const label = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = 'Membuat PDF…'; }
    try {
      const res = await API.call('buatPdf', { html, filename: fname }, { timeout: 60000 });
      const bin = atob(res.data.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url; a.download = res.data.filename || fname;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast('PDF diunduh');
    } catch (e) {
      toast('Gagal membuat PDF: ' + e.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = label; }
    }
  }

  function printHtml(html) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    document.body.appendChild(f);
    f.onload = () => {
      try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Tidak bisa mencetak', 'error'); }
      setTimeout(() => f.remove(), 60000);
    };
    f.srcdoc = html;
    toast('Mode Demo: pilih "Simpan sebagai PDF"');
  }

  /* ==========================================================
   * HALAMAN: PROFIL
   * ========================================================== */
  function renderProfil() {
    const el = $('#page-profil');
    const p = S.data.profil;
    const nTrash = trashTx().length;
    const ym = ymNow();
    el.innerHTML =
      '<div class="page-title"><h1>Profil</h1></div>' +
      '<div class="profile-top">' +
        '<div class="avatar-wrap">' + avatarHtml('xl') + '<button class="cam" data-act="foto" aria-label="Ganti foto">' + ICON.cam + '</button></div>' +
        '<button data-act="editNama"><h2>' + esc(p.nama || 'Pemilik') + ICON.pen + '</h2></button>' +
        '<p>Pemilik Dompetku</p>' +
      '</div>' +
      '<div class="mini-stats">' +
        '<div><b>' + aktifDompet().length + '</b><small>Dompet</small></div>' +
        '<div><b>' + activeTx().filter(t => t.bulan === ym).length + '</b><small>Transaksi bulan ini</small></div>' +
        '<div><b>' + S.data.kategori.filter(k => k.aktif !== false).length + '</b><small>Kategori</small></div>' +
      '</div>' +
      '<div class="menu">' +
        '<button class="menu-item" data-act="akumulasi"><span class="m-ic">' + ICON.layers + '</span>' +
          '<span class="m-txt"><b>Akumulasi ke bulan berikutnya</b><small>' + (akumulasiOn() ? 'ON — sisa saldo menjadi saldo awal bulan depan' : 'OFF — laporan tiap bulan dihitung dari nol') + '</small></span>' +
          '<span class="switch' + (akumulasiOn() ? ' on' : '') + '"></span></button>' +
        '<button class="menu-item" data-act="theme"><span class="m-ic">' + (curTheme() === 'gelap' ? ICON.moon : ICON.sun) + '</span>' +
          '<span class="m-txt"><b>Tema terang</b><small>' + (curTheme() === 'terang' ? 'Aktif' : 'Nonaktif — memakai tema gelap') + '</small></span>' +
          '<span class="switch' + (curTheme() === 'terang' ? ' on' : '') + '"></span></button>' +
      '</div>' +
      '<div class="menu">' +
        '<button class="menu-item" data-act="go" data-r="dompet"><span class="m-ic">' + ICON.wallet + '</span><span class="m-txt"><b>Kelola Dompet</b><small>Tambah, ubah warna & saldo awal</small></span><span class="m-end">' + ICON.right + '</span></button>' +
        '<button class="menu-item" data-act="go" data-r="kategori"><span class="m-ic">' + ICON.tag + '</span><span class="m-txt"><b>Kelola Kategori</b><small>Gaji Sekolah, PKBM, Makan, dll.</small></span><span class="m-end">' + ICON.right + '</span></button>' +
        '<button class="menu-item" data-act="go" data-r="sampah"><span class="m-ic">' + ICON.trash + '</span><span class="m-txt"><b>Tempat Sampah</b><small>Pulihkan transaksi yang terhapus</small></span><span class="m-end">' + (nTrash ? '<span class="badge">' + nTrash + '</span>' : '') + ICON.right + '</span></button>' +
      '</div>' +
      '<div class="menu">' +
        '<button class="menu-item" data-act="refresh"><span class="m-ic">' + ICON.refresh + '</span><span class="m-txt"><b>Muat ulang data</b><small>Ambil data terbaru dari Google Sheets</small></span></button>' +
        (!API.DEMO ? '<button class="menu-item" data-act="gantiPin"><span class="m-ic">🔐</span><span class="m-txt"><b>Ganti PIN</b><small>PIN 6 angka untuk membuka aplikasi</small></span><span class="m-end">' + ICON.right + '</span></button>' +
          '<button class="menu-item" data-act="kunci"><span class="m-ic">🔒</span><span class="m-txt"><b>Kunci aplikasi di HP ini</b><small>Data disembunyikan sampai PIN dimasukkan lagi</small></span></button>' : '') +
        (API.DEMO ? '<button class="menu-item" data-act="resetDemo"><span class="m-ic">🧪</span><span class="m-txt"><b>Reset data demo</b><small>Kembalikan data contoh dari awal</small></span></button>' : '') +
      '</div>' +
      '<p class="foot-note">Dompetku v1.0 · ' + (API.DEMO ? 'Mode Demo' : 'Terhubung ke Google Sheets') + '</p>';
  }

  /* ==========================================================
   * SUB-HALAMAN: KELOLA DOMPET / KATEGORI / SAMPAH
   * ========================================================== */
  function subHead(title, actionHtml) {
    return '<div class="page-title"><button class="icon-btn" data-act="back" aria-label="Kembali">' + ICON.left + '</button><h1>' + title + '</h1>' + (actionHtml || '') + '</div>';
  }

  function renderKelolaDompet() {
    const el = $('#page-sub');
    const list = S.data.dompet.slice().sort((a, b) => (b.aktif !== false) - (a.aktif !== false));
    el.innerHTML = subHead('Kelola Dompet', '<button class="icon-btn" data-act="formDompet" aria-label="Tambah dompet">' + ICON.plus + '</button>') +
      '<div class="list stagger">' + list.map(d =>
        '<button class="tx" data-act="formDompet" data-id="' + esc(d.id_dompet) + '"' + (d.aktif === false ? ' style="opacity:.5"' : '') + '>' +
          '<div class="t-ic" style="background:' + esc(d.warna) + ';color:#fff">' + (JENIS_DOMPET[d.jenis] || '👛') + '</div>' +
          '<div class="t-mid"><b>' + esc(d.nama) + '</b><small>' + esc(d.jenis) + (d.aktif === false ? ' · nonaktif' : '') + ' · saldo awal ' + rp(d.saldo_awal) + '</small></div>' +
          '<div class="t-amt">' + rpSigned(saldoDompet(d.id_dompet)) + '</div></button>').join('') + '</div>' +
      '<p class="foot-note">Dompet yang sudah dipakai tidak dihapus, cukup dinonaktifkan agar riwayatnya tetap utuh.</p>';
  }

  function renderKelolaKategori() {
    const el = $('#page-sub');
    const tab = S.ui.katTab;
    const list = S.data.kategori.filter(k => k.tipe === tab).sort((a, b) => (b.aktif !== false) - (a.aktif !== false));
    const count = id => activeTx().filter(t => t.id_kategori === id).length;
    el.innerHTML = subHead('Kelola Kategori', '<button class="icon-btn" data-act="formKategori" aria-label="Tambah kategori">' + ICON.plus + '</button>') +
      segHtml('katTab', [['Pemasukan', 'Pemasukan'], ['Pengeluaran', 'Pengeluaran']], tab) +
      (list.length ? '<div class="list stagger">' + list.map(k =>
        '<button class="tx" data-act="formKategori" data-id="' + esc(k.id_kategori) + '"' + (k.aktif === false ? ' style="opacity:.5"' : '') + '>' +
          '<div class="t-ic">' + esc(k.ikon) + '</div>' +
          '<div class="t-mid"><b>' + esc(k.nama) + '</b><small>' + count(k.id_kategori) + ' transaksi' + (k.aktif === false ? ' · nonaktif' : '') + '</small></div>' +
          '<div class="t-amt" style="color:var(--muted)">' + ICON.right + '</div></button>').join('') + '</div>'
        : '<div class="empty">Belum ada kategori.</div>');
    positionSeg(el);
  }

  function renderSampah() {
    const el = $('#page-sub');
    const list = trashTx().sort((a, b) => String(b.dihapus_pada).localeCompare(String(a.dihapus_pada)));
    const pend = pendingIds();
    el.innerHTML = subHead('Tempat Sampah', list.length ? '<button class="chip" data-act="emptyTrash" style="color:var(--red)">Kosongkan</button>' : '') +
      (list.length
        ? '<p class="foot-note" style="margin:-6px 0 12px">Ketuk transaksi untuk memulihkan atau menghapus permanen.</p><div class="list stagger">' +
          list.map(t => txRow(t, { pending: pend, showDate: true }).replace('data-act="detail"', 'data-act="trashItem"')).join('') + '</div>'
        : '<div class="empty"><div class="e-ic">🗑️</div>Tempat sampah kosong.</div>');
  }

  /* ==========================================================
   * ONBOARDING (pertama kali dibuka)
   * ========================================================== */
  let onb = { step: 0, nama: '', foto: '', saldo: '' };
  function renderOnboarding() {
    const el = $('#page-onboarding');
    if (onb.step === 0) {
      el.innerHTML =
        '<div class="onb"><div class="onb-hero">' +
          '<span class="coin" style="top:14%;left:12%">💰</span><span class="coin" style="bottom:16%;right:10%;animation-delay:-2s">🪙</span>' +
          '<div class="card3d"><div class="c-row"><span class="chip-g"></span><span class="c-logo">Dompetku</span></div>' +
          '<b>•••• 2026</b><div class="c-row"><span>Saldo terkendali</span><span>IDR</span></div></div>' +
        '</div><div class="onb-body">' +
          '<h1>Uangmu,<br><em>Kendalimu.</em></h1>' +
          '<p>Catat pemasukan dan pengeluaran, pantau saldo tiap dompet, dan lihat laporan bulanan dalam satu aplikasi.</p>' +
          '<div class="dots"><i class="on"></i><i></i></div>' +
          '<button class="btn" data-act="onbNext">Mulai Sekarang ' + ICON.right + '</button>' +
        '</div></div>';
    } else {
      const tunai = S.data.dompet[0];
      el.innerHTML =
        '<div class="onb-form">' +
          '<div class="dots"><i></i><i class="on"></i></div>' +
          '<h2>Kenalan dulu, yuk 👋</h2><p>Nama dan foto ini tampil di halaman depan aplikasi.</p>' +
          '<button class="photo-pick" data-act="onbFoto">' +
            '<div class="avatar xl">' + (onb.foto ? '<img src="' + onb.foto + '" alt="">' : esc(initial(onb.nama))) + '</div>' +
            '<span class="cam" style="position:absolute;right:-2px;bottom:2px;width:34px;height:34px;border-radius:50%;background:var(--surface);border:2px solid var(--bg);display:grid;place-items:center">' + ICON.cam + '</span>' +
          '</button>' +
          '<div class="field"><label>Nama Anda</label><input class="input" id="onbNama" placeholder="contoh: Nana" value="' + esc(onb.nama) + '" maxlength="50" autocomplete="name"></div>' +
          (tunai ? '<div class="field"><label>Uang tunai saat ini (opsional)</label><input class="input" id="onbSaldo" inputmode="numeric" placeholder="Rp 0" value="' + esc(onb.saldo) + '"></div>' : '') +
          '<button class="btn" data-act="onbSave" style="margin-top:10px">' + ICON.check + 'Simpan & Masuk</button>' +
        '</div>';
    }
  }

  /* ==========================================================
   * BOTTOM SHEET
   * ========================================================== */
  const sheet = $('#sheet'), overlay = $('#overlay'), sheetBody = $('#sheetBody');
  let sheetOpen = false, sheetState = null;

  function openSheet(html, mount) {
    sheetBody.innerHTML = html;
    sheetBody.scrollTop = 0;
    if (!sheetOpen) {
      sheetOpen = true;
      history.pushState({ sheet: true }, '');
      overlay.classList.add('show');
      requestAnimationFrame(() => sheet.classList.add('show'));
    }
    if (mount) mount(sheetBody);
  }
  function closeSheet(fromPop) {
    if (!sheetOpen) return;
    sheetOpen = false;
    sheetState = null;
    sheet.classList.remove('show');
    overlay.classList.remove('show');
    if (document.activeElement && sheet.contains(document.activeElement)) document.activeElement.blur();
    if (!fromPop && history.state && history.state.sheet) history.back();
  }
  overlay.addEventListener('click', () => closeSheet());

  // tarik ke bawah untuk menutup
  (function () {
    let y0 = 0, dy = null;
    sheet.addEventListener('touchstart', e => {
      if (!e.target.closest('.sheet-handle, .sheet-title')) return;
      y0 = e.touches[0].clientY; dy = 0; sheet.classList.add('dragging');
    }, { passive: true });
    sheet.addEventListener('touchmove', e => {
      if (dy === null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      sheet.style.transform = 'translate(-50%,' + dy + 'px)';
    }, { passive: true });
    sheet.addEventListener('touchend', () => {
      if (dy === null) return;
      sheet.classList.remove('dragging');
      sheet.style.transform = '';
      if (dy > 90) closeSheet();
      dy = null;
    });
  })();

  function segHtml(name, opts, cur) {
    return '<div class="seg" data-seg="' + name + '">' + opts.map(o =>
      '<button type="button" data-act="seg" data-name="' + name + '" data-v="' + o[0] + '" class="' + (o[0] === cur ? 'on' : '') + '">' + o[1] + '</button>').join('') +
      '<span class="seg-ind"></span></div>';
  }
  function positionSeg(root) {
    root.querySelectorAll('.seg').forEach(seg => {
      const btns = Array.from(seg.querySelectorAll('button'));
      const i = Math.max(0, btns.findIndex(b => b.classList.contains('on')));
      const ind = seg.querySelector('.seg-ind');
      ind.style.width = 'calc((100% - 8px) / ' + btns.length + ')';
      ind.style.transform = 'translateX(' + (i * 100) + '%)';
      const v = btns[i] && btns[i].dataset.v;
      ind.classList.toggle('in', v === 'Masuk' || v === 'Pemasukan');
      ind.classList.toggle('move', v === 'Pindah');
    });
  }

  /* ---------- Form transaksi ---------- */
  function lastWallet() {
    const id = lsGet(LS_LASTW);
    const ok = aktifDompet();
    return (ok.find(d => d.id_dompet === id) || ok[0] || {}).id_dompet || '';
  }

  function openTxForm(jenis, editId) {
    const t = editId ? S.data.transaksi.find(x => x.id_transaksi === editId) : null;
    if (!aktifDompet().length) { toast('Tambahkan dompet dulu', 'error'); go('dompet'); return; }
    sheetState = {
      kind: 'tx',
      id: t ? t.id_transaksi : '',
      jenis: t ? t.jenis : (jenis || 'Keluar'),
      nominal: t ? t.nominal : 0,
      id_kategori: t ? t.id_kategori : '',
      id_dompet: t ? t.id_dompet : lastWallet(),
      id_dompet_tujuan: t ? t.id_dompet_tujuan : '',
      tanggal: t ? t.tanggal : todayStr(),
      keterangan: t ? t.keterangan : '',
      struk: t ? t.struk_file_id : '',
      strukNew: '',
      hapusStruk: false
    };
    renderTxForm(true);
  }

  function renderTxForm(focus) {
    const f = sheetState;
    const tipe = f.jenis === 'Masuk' ? 'Pemasukan' : 'Pengeluaran';
    const kats = S.data.kategori.filter(k => k.tipe === tipe && (k.aktif !== false || k.id_kategori === f.id_kategori));
    if (f.jenis !== 'Pindah' && !kats.some(k => k.id_kategori === f.id_kategori)) f.id_kategori = '';
    const wallets = S.data.dompet.filter(d => d.aktif !== false || d.id_dompet === f.id_dompet || d.id_dompet === f.id_dompet_tujuan);
    if (f.jenis === 'Pindah' && !f.id_dompet_tujuan) {
      const other = wallets.find(d => d.id_dompet !== f.id_dompet);
      f.id_dompet_tujuan = other ? other.id_dompet : '';
    }
    const strukSrc = f.strukNew || (f.hapusStruk ? '' : (f.struk ? (S.fileCache[f.struk] || '') : ''));
    const hasStruk = !!(f.strukNew || (f.struk && !f.hapusStruk));
    const walletPick = (field, cur, exclude) => '<div class="wallet-pick">' + wallets.filter(d => d.id_dompet !== exclude).map(d =>
      '<button type="button" class="pick' + (cur === d.id_dompet ? ' on' : '') + '" data-act="pickW" data-field="' + field + '" data-id="' + esc(d.id_dompet) + '">' +
      '<span class="w-dot" style="background:' + esc(d.warna) + '"></span><span style="text-align:left">' + esc(d.nama) + '<small>' + rpSigned(saldoDompet(d.id_dompet)) + '</small></span></button>').join('') + '</div>';

    openSheet(
      '<div class="sheet-title">' + (f.id ? 'Ubah Transaksi' : 'Catat Transaksi') + '</div>' +
      segHtml('jenis', [['Masuk', 'Pemasukan'], ['Keluar', 'Pengeluaran'], ['Pindah', 'Pindah']], f.jenis) +
      '<div class="amount-input"><label>Nominal</label><div class="ai"><span>Rp</span><input id="fNominal" inputmode="numeric" autocomplete="off" placeholder="0" value="' + fmtNum(f.nominal) + '"></div><div class="under"></div><div id="fWarn" class="warn"></div></div>' +
      (f.jenis === 'Pindah'
        ? '<div class="field"><label>Dari dompet</label>' + walletPick('id_dompet', f.id_dompet, '') + '</div>' +
          '<div class="field"><label>Ke dompet</label>' + walletPick('id_dompet_tujuan', f.id_dompet_tujuan, f.id_dompet) + '</div>'
        : '<div class="field"><label>Kategori</label><div class="grid-pick">' + kats.map(k =>
            '<button type="button" class="pick' + (f.id_kategori === k.id_kategori ? ' on' : '') + '" data-act="pickK" data-id="' + esc(k.id_kategori) + '"><span class="p-ic">' + esc(k.ikon) + '</span>' + esc(k.nama) + '</button>').join('') +
          '</div></div>' +
          '<div class="field"><label>' + (f.jenis === 'Masuk' ? 'Masuk ke dompet' : 'Dibayar dari dompet') + '</label>' + walletPick('id_dompet', f.id_dompet, '') + '</div>') +
      '<div class="row-2"><div class="field"><label>Tanggal</label><input type="date" class="input" id="fTanggal" value="' + esc(f.tanggal) + '" max="' + todayStr() + '"></div>' +
      '<div class="field"><label>Foto struk</label>' +
        (hasStruk
          ? '<div class="struk-box" style="padding:7px 8px">' + (strukSrc ? '<img src="' + strukSrc + '" alt="">' : '<span style="font-size:24px">🧾</span>') + '<span class="sb-txt">Terlampir</span><button type="button" class="sb-x" data-act="rmStruk" aria-label="Hapus struk">' + ICON.x + '</button></div>'
          : '<button type="button" class="struk-box" data-act="addStruk" style="height:50px">' + ICON.image + '<span class="sb-txt">Opsional</span></button>') +
      '</div></div>' +
      '<div class="field"><label>Keterangan</label><input class="input" id="fKet" maxlength="300" placeholder="contoh: Belanja sayur" value="' + esc(f.keterangan) + '"></div>' +
      '<button class="btn" data-act="saveTx" style="margin-top:6px">' + ICON.check + (f.id ? 'Simpan Perubahan' : 'Simpan') + '</button>',
      body => {
        positionSeg(body);
        const inp = $('#fNominal', body);
        const fit = () => { inp.style.width = Math.max(1, inp.value.length || 1) * 0.92 + 0.4 + 'ch'; };
        inp.addEventListener('input', () => {
          f.nominal = num(inp.value);
          inp.value = fmtNum(f.nominal);
          fit();
          checkWarn();
        });
        fit();
        $('#fTanggal', body).addEventListener('change', e => { f.tanggal = e.target.value; });
        $('#fKet', body).addEventListener('input', e => { f.keterangan = e.target.value; });
        checkWarn();
        if (focus && !f.id) setTimeout(() => { if (sheetState === f) inp.focus({ preventScroll: true }); }, 380);
      });
  }

  function checkWarn() {
    const f = sheetState;
    const w = $('#fWarn');
    if (!f || !w) return;
    let msg = '';
    if (f.jenis !== 'Masuk' && f.nominal && f.id_dompet) {
      let saldo = saldoDompet(f.id_dompet);
      if (f.id) { const old = S.data.transaksi.find(t => t.id_transaksi === f.id); if (old && old.status !== 'Sampah') saldo -= effect(old, f.id_dompet); }
      if (f.nominal > saldo) msg = '⚠️ Melebihi saldo dompet (' + rpSigned(saldo) + '). Tetap bisa disimpan.';
    }
    w.textContent = msg;
  }

  function saveTx() {
    const f = sheetState;
    const tg = $('#fTanggal'); if (tg) f.tanggal = tg.value;
    if (!f.nominal) return shakeErr('#fNominal', 'Isi nominal dulu');
    if (f.jenis !== 'Pindah' && !f.id_kategori) return shakeErr('.grid-pick', 'Pilih kategori');
    if (!f.id_dompet) return shakeErr('.wallet-pick', 'Pilih dompet');
    if (f.jenis === 'Pindah') {
      if (!f.id_dompet_tujuan) return shakeErr('.wallet-pick', 'Pilih dompet tujuan');
      if (f.id_dompet_tujuan === f.id_dompet) return shakeErr('.wallet-pick', 'Dompet asal dan tujuan sama');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal)) return shakeErr('#fTanggal', 'Tanggal tidak valid');

    const id = f.id || uid('TRX');
    const old = S.data.transaksi.find(t => t.id_transaksi === id);
    let strukId = f.hapusStruk ? '' : f.struk;
    if (f.strukNew) { strukId = 'local-' + id; S.fileCache[strukId] = f.strukNew; }
    const trx = {
      id_transaksi: id, tanggal: f.tanggal, bulan: f.tanggal.slice(0, 7), jenis: f.jenis, nominal: f.nominal,
      id_kategori: f.jenis === 'Pindah' ? '' : f.id_kategori,
      id_dompet: f.id_dompet, id_dompet_tujuan: f.jenis === 'Pindah' ? f.id_dompet_tujuan : '',
      keterangan: f.keterangan.trim(), struk_file_id: strukId,
      status: old ? old.status : 'Aktif', dihapus_pada: old ? old.dihapus_pada : '',
      dibuat: old ? old.dibuat : new Date().toISOString(), diubah: new Date().toISOString()
    };
    if (old) Object.assign(old, trx); else S.data.transaksi.push(trx);
    lsSet(LS_LASTW, f.id_dompet);
    saveCache();

    const payload = Object.assign({}, trx, { hapusStruk: f.hapusStruk && !f.strukNew });
    if (f.strukNew) payload.strukBase64 = f.strukNew;
    delete payload.struk_file_id;

    vibrate(12);
    closeSheet();
    toast(f.id ? 'Perubahan disimpan' : (f.jenis === 'Masuk' ? 'Pemasukan dicatat' : f.jenis === 'Keluar' ? 'Pengeluaran dicatat' : 'Saldo dipindahkan'));
    // pindah ke bulan transaksi supaya langsung terlihat di riwayat
    S.ui.rBulan = trx.bulan;
    renderCurrent();
    enqueue('saveTransaksi', payload, [id]);
  }

  function shakeErr(sel, msg) {
    toast(msg, 'error');
    const el = $(sel, sheetBody);
    if (el && el.animate) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 320 });
    vibrate(30);
  }

  /* ---------- Detail transaksi ---------- */
  function openDetail(id, trashMode) {
    const t = S.data.transaksi.find(x => x.id_transaksi === id);
    if (!t) return;
    const k = katById(t.id_kategori), d = dompetById(t.id_dompet), d2 = dompetById(t.id_dompet_tujuan);
    const jenisTxt = { Masuk: 'Pemasukan', Keluar: 'Pengeluaran', Pindah: 'Pindah Saldo' }[t.jenis];
    const cls = t.jenis === 'Masuk' ? 'amt-in' : t.jenis === 'Keluar' ? 'amt-out' : '';
    const sign = t.jenis === 'Masuk' ? '+' : t.jenis === 'Keluar' ? '−' : '';
    openSheet(
      '<div class="detail-top"><div class="d-ic">' + esc(t.jenis === 'Pindah' ? '🔁' : (k ? k.ikon : '❔')) + '</div>' +
        '<div class="d-amt ' + cls + '">' + sign + rp(t.nominal) + '</div><small>' + jenisTxt + '</small></div>' +
      '<div class="kv">' +
        (t.jenis === 'Pindah'
          ? '<div><span>Dari</span><b>' + esc(d ? d.nama : '?') + '</b></div><div><span>Ke</span><b>' + esc(d2 ? d2.nama : '?') + '</b></div>'
          : '<div><span>Kategori</span><b>' + esc(k ? k.nama : '-') + '</b></div><div><span>Dompet</span><b>' + esc(d ? d.nama : '-') + '</b></div>') +
        '<div><span>Tanggal</span><b>' + esc(dateLong(t.tanggal)) + '</b></div>' +
        '<div><span>Keterangan</span><b>' + esc(t.keterangan || '-') + '</b></div>' +
        (trashMode ? '<div><span>Dihapus</span><b>' + esc(t.dihapus_pada ? new Date(t.dihapus_pada).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-') + '</b></div>' : '') +
      '</div>' +
      (t.struk_file_id ? '<div class="struk-view" id="strukView">Memuat struk…</div>' : '') +
      (trashMode
        ? '<div class="btn-row"><button class="btn danger" data-act="purge" data-id="' + esc(id) + '">' + ICON.trash + 'Hapus Permanen</button>' +
          '<button class="btn" data-act="restore" data-id="' + esc(id) + '">' + ICON.restore + 'Pulihkan</button></div>'
        : '<div class="btn-row"><button class="btn danger" data-act="delTx" data-id="' + esc(id) + '">' + ICON.trash + 'Hapus</button>' +
          '<button class="btn" data-act="editTx" data-id="' + esc(id) + '">' + ICON.pen + 'Ubah</button></div>'),
      () => { if (t.struk_file_id) loadStruk(t.struk_file_id); });
  }

  async function loadStruk(fileId) {
    const box = () => $('#strukView');
    const show = src => { const b = box(); if (b) b.innerHTML = '<img src="' + src + '" alt="Foto struk">'; };
    if (S.fileCache[fileId]) return show(S.fileCache[fileId]);
    try {
      const r = await API.call('getFile', { fileId });
      S.fileCache[fileId] = r.data.dataUrl;
      show(r.data.dataUrl);
    } catch (e) {
      const b = box(); if (b) b.textContent = 'Struk belum bisa dimuat (' + e.message + ')';
    }
  }

  function softDelete(id) {
    const t = S.data.transaksi.find(x => x.id_transaksi === id);
    if (!t) return;
    t.status = 'Sampah'; t.dihapus_pada = new Date().toISOString();
    saveCache();
    closeSheet();
    renderCurrent();
    enqueue('setStatus', { ids: [id], status: 'Sampah' }, [id]);
    toast('Dipindah ke tempat sampah', 'ok', { label: 'Batalkan', fn: () => restore(id, true) });
  }

  function restore(id, quiet) {
    const t = S.data.transaksi.find(x => x.id_transaksi === id);
    if (!t) return;
    t.status = 'Aktif'; t.dihapus_pada = '';
    saveCache();
    closeSheet();
    renderCurrent();
    enqueue('setStatus', { ids: [id], status: 'Aktif' }, [id]);
    toast(quiet ? 'Dibatalkan' : 'Transaksi dipulihkan');
  }

  function confirmSheet(title, text, okLabel, onOk) {
    openSheet('<div class="confirm-ic">' + ICON.trash + '</div><div class="sheet-title">' + title + '</div><p class="confirm-txt">' + text + '</p>' +
      '<div class="btn-row"><button class="btn ghost" data-act="close">Batal</button><button class="btn" data-act="confirmOk">' + okLabel + '</button></div>');
    sheetState = { kind: 'confirm', onOk };
  }

  function purge(ids) {
    S.data.transaksi = S.data.transaksi.filter(t => !(ids.indexOf(t.id_transaksi) >= 0 && t.status === 'Sampah'));
    saveCache();
    closeSheet();
    renderCurrent();
    enqueue('hapusPermanen', { ids });
    toast(ids.length > 1 ? 'Tempat sampah dikosongkan' : 'Dihapus permanen');
  }

  /* ---------- Form dompet ---------- */
  function openDompetForm(id) {
    const d = id ? dompetById(id) : null;
    sheetState = {
      kind: 'dompet', id: d ? d.id_dompet : '', nama: d ? d.nama : '', jenis: d ? d.jenis : 'Bank',
      saldo_awal: d ? d.saldo_awal : 0, warna: d ? d.warna : WARNA_DOMPET[(S.data.dompet.length) % WARNA_DOMPET.length], aktif: d ? d.aktif !== false : true
    };
    renderDompetForm();
  }
  function renderDompetForm() {
    const f = sheetState;
    openSheet(
      '<div class="sheet-title">' + (f.id ? 'Ubah Dompet' : 'Dompet Baru') + '</div>' +
      '<div class="wallet" style="background:' + esc(f.warna) + ';width:100%;min-height:96px;margin-bottom:16px;flex:none" id="dPrev"><small>' + (JENIS_DOMPET[f.jenis] || '👛') + ' ' + esc(f.jenis) + '</small><div><b id="dPrevNama">' + esc(f.nama || 'Nama dompet') + '</b><span class="w-saldo">' + rp(f.saldo_awal) + '</span></div></div>' +
      '<div class="field"><label>Nama dompet</label><input class="input" id="dNama" maxlength="40" placeholder="contoh: BRI, DANA, Tabungan" value="' + esc(f.nama) + '"></div>' +
      '<div class="field"><label>Jenis</label>' + segHtml('djenis', [['Tunai', 'Tunai'], ['Bank', 'Bank'], ['E-Wallet', 'E-Wallet'], ['Lainnya', 'Lainnya']], f.jenis) + '</div>' +
      '<div class="field"><label>Saldo awal</label><input class="input" id="dSaldo" inputmode="numeric" placeholder="Rp 0" value="' + fmtNum(f.saldo_awal) + '"></div>' +
      '<div class="field"><label>Warna kartu</label><div class="swatches">' + WARNA_DOMPET.map(w =>
        '<button type="button" class="swatch' + (w === f.warna ? ' on' : '') + '" style="background:' + w + '" data-act="pickColor" data-v="' + w + '" aria-label="Warna"></button>').join('') + '</div></div>' +
      (f.id ? '<button type="button" class="toggle-row" data-act="toggleAktif" style="width:100%"><b>Dompet aktif</b><span class="switch' + (f.aktif ? ' on' : '') + '"></span></button>' : '') +
      '<button class="btn" data-act="saveDompet">' + ICON.check + 'Simpan Dompet</button>',
      body => {
        positionSeg(body);
        $('#dNama', body).addEventListener('input', e => { f.nama = e.target.value; $('#dPrevNama').textContent = f.nama || 'Nama dompet'; });
        const s = $('#dSaldo', body);
        s.addEventListener('input', () => { f.saldo_awal = num(s.value); s.value = fmtNum(f.saldo_awal); $('#dPrev .w-saldo').textContent = rp(f.saldo_awal); });
      });
  }
  function saveDompet() {
    const f = sheetState;
    if (!f.nama.trim()) return shakeErr('#dNama', 'Nama dompet wajib diisi');
    const obj = { id_dompet: f.id || uid('DMP'), nama: f.nama.trim(), jenis: f.jenis, saldo_awal: f.saldo_awal, warna: f.warna, aktif: f.aktif };
    const old = dompetById(obj.id_dompet);
    if (old) Object.assign(old, obj); else S.data.dompet.push(Object.assign({ dibuat: new Date().toISOString() }, obj));
    saveCache();
    closeSheet();
    renderCurrent();
    enqueue('saveDompet', obj);
    toast('Dompet disimpan');
  }

  /* ---------- Form kategori ---------- */
  function openKategoriForm(id) {
    const k = id ? katById(id) : null;
    sheetState = { kind: 'kategori', id: k ? k.id_kategori : '', nama: k ? k.nama : '', tipe: k ? k.tipe : S.ui.katTab, ikon: k ? k.ikon : '📦', aktif: k ? k.aktif !== false : true };
    renderKategoriForm();
  }
  function renderKategoriForm() {
    const f = sheetState;
    openSheet(
      '<div class="sheet-title">' + (f.id ? 'Ubah Kategori' : 'Kategori Baru') + '</div>' +
      '<div style="text-align:center;font-size:44px;margin-bottom:8px">' + esc(f.ikon) + '</div>' +
      '<div class="field"><label>Nama kategori</label><input class="input" id="kNama" maxlength="40" placeholder="contoh: Gaji Sekolah" value="' + esc(f.nama) + '"></div>' +
      '<div class="field"><label>Tipe</label>' + segHtml('ktipe', [['Pemasukan', 'Pemasukan'], ['Pengeluaran', 'Pengeluaran']], f.tipe) + '</div>' +
      '<div class="field"><label>Ikon</label><div class="grid-pick" style="grid-template-columns:repeat(8,1fr);gap:6px">' + EMOJI.map(e =>
        '<button type="button" class="pick' + (e === f.ikon ? ' on' : '') + '" data-act="pickEmoji" data-v="' + e + '" style="padding:8px 0"><span class="p-ic" style="font-size:20px">' + e + '</span></button>').join('') + '</div></div>' +
      (f.id ? '<button type="button" class="toggle-row" data-act="toggleAktif" style="width:100%"><b>Kategori aktif</b><span class="switch' + (f.aktif ? ' on' : '') + '"></span></button>' : '') +
      '<button class="btn" data-act="saveKategori">' + ICON.check + 'Simpan Kategori</button>',
      body => {
        positionSeg(body);
        $('#kNama', body).addEventListener('input', e => { f.nama = e.target.value; });
      });
  }
  function saveKategori() {
    const f = sheetState;
    if (!f.nama.trim()) return shakeErr('#kNama', 'Nama kategori wajib diisi');
    const obj = { id_kategori: f.id || uid('KAT'), nama: f.nama.trim(), tipe: f.tipe, ikon: f.ikon, aktif: f.aktif };
    const old = katById(obj.id_kategori);
    if (old) Object.assign(old, obj); else S.data.kategori.push(obj);
    S.ui.katTab = f.tipe;
    saveCache();
    closeSheet();
    renderCurrent();
    enqueue('saveKategori', obj);
    toast('Kategori disimpan');
  }

  /* ---------- Ubah nama ---------- */
  function openNamaForm() {
    openSheet('<div class="sheet-title">Ubah Nama</div>' +
      '<div class="field"><label>Nama Anda</label><input class="input" id="pNama" maxlength="50" value="' + esc(S.data.profil.nama) + '"></div>' +
      '<button class="btn" data-act="saveNama">' + ICON.check + 'Simpan</button>',
      body => setTimeout(() => { const i = $('#pNama', body); if (i) i.focus(); }, 350));
    sheetState = { kind: 'nama' };
  }

  /* ==========================================================
   * FOTO: pilih & kompres di HP sebelum dikirim
   * ========================================================== */
  const fileInput = $('#fileInput');
  let fileTarget = null;
  function pickImage(target, capture) {
    fileTarget = target;
    fileInput.value = '';
    if (capture) fileInput.setAttribute('capture', 'environment'); else fileInput.removeAttribute('capture');
    fileInput.click();
  }
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      if (fileTarget === 'struk') {
        const data = await compressImage(file, 1280, 0.7, false);
        if (sheetState && sheetState.kind === 'tx') { sheetState.strukNew = data; sheetState.hapusStruk = false; renderTxForm(); }
      } else if (fileTarget === 'profil') {
        const data = await compressImage(file, 512, 0.82, true);
        S.foto = { id: 'local-foto', dataUrl: data };
        S.data.profil.foto_file_id = 'local-foto';
        saveCache();
        renderCurrent();
        enqueue('saveProfil', { fotoBase64: data });
        toast('Foto profil diperbarui');
      } else if (fileTarget === 'onb') {
        onb.foto = await compressImage(file, 512, 0.82, true);
        const n = $('#onbNama'); if (n) onb.nama = n.value;
        const s = $('#onbSaldo'); if (s) onb.saldo = s.value;
        renderOnboarding();
      }
    } catch (e) {
      toast('Gambar tidak bisa dibaca', 'error');
    }
  });

  function compressImage(file, maxSide, quality, square) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
        if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
        const scale = Math.min(1, maxSide / Math.max(sw, sh));
        const w = Math.round(sw * scale), h = Math.round(sh * scale);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        let q = quality, out = c.toDataURL('image/jpeg', q);
        while (out.length > 400000 && q > 0.35) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        URL.revokeObjectURL(url);
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('gambar rusak')); };
      img.src = url;
    });
  }

  /* ==========================================================
   * TOAST
   * ========================================================== */
  let toastTimer = null;
  function toast(msg, type, action) {
    const el = $('#toast');
    el.className = 'toast' + (type === 'error' ? ' error' : '');
    el.innerHTML = esc(msg) + (action ? '<button class="t-act">' + esc(action.label) + '</button>' : '');
    if (action) $('.t-act', el).onclick = () => { el.classList.remove('show'); action.fn(); };
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), action ? 4500 : 2400);
  }

  /* ==========================================================
   * AKSI (event delegation — satu pendengar untuk semua tombol)
   * ========================================================== */
  const ACT = {
    go: b => go(b.dataset.r),
    back: () => { if (inAppNav && history.length > 1) history.back(); else location.replace('#profil'); },
    retry: () => { S.loadError = ''; renderLoading(); sync(); },
    theme: () => { applyTheme(curTheme() === 'gelap' ? 'terang' : 'gelap', true); renderCurrent(); },
    hide: () => { S.ui.hide = !S.ui.hide; lsSet(LS_HIDE, S.ui.hide ? '1' : '0'); S.shownTotal = null; renderHome(); },
    new: b => openTxForm(b.dataset.jenis),
    detail: b => openDetail(b.dataset.id),
    trashItem: b => openDetail(b.dataset.id, true),
    editTx: b => openTxForm(null, b.dataset.id),
    delTx: b => softDelete(b.dataset.id),
    restore: b => restore(b.dataset.id),
    purge: b => { const id = b.dataset.id; confirmSheet('Hapus permanen?', 'Transaksi dan foto struknya akan dihapus selamanya dan tidak bisa dikembalikan.', 'Hapus', () => purge([id])); },
    emptyTrash: () => { const ids = trashTx().map(t => t.id_transaksi); confirmSheet('Kosongkan tempat sampah?', ids.length + ' transaksi akan dihapus permanen.', 'Kosongkan', () => purge(ids)); },
    confirmOk: () => { const s = sheetState; if (s && s.onOk) s.onOk(); },
    close: () => closeSheet(),
    walletRiwayat: b => { S.ui.rDompet = b.dataset.id; S.ui.rBulan = ymNow(); S.ui.rJenis = ''; S.ui.rKat = ''; go('riwayat'); },
    month: b => {
      const key = b.dataset.key === 'r' ? 'rBulan' : 'lBulan';
      const nx = ymAdd(S.ui[key], Number(b.dataset.k));
      if (nx > ymNow()) return;
      S.ui[key] = nx;
      renderCurrent();
    },
    fdompet: b => { if (b.dataset.key === 'r') S.ui.rDompet = b.dataset.id; else S.ui.lDompet = b.dataset.id; renderCurrent(); },
    fjenis: b => { S.ui.rJenis = b.dataset.v; S.ui.rKat = ''; renderRiwayat(); },
    pdf: b => downloadPdf(b.classList.contains('btn') ? b : null),
    akumulasi: () => {
      const v = akumulasiOn() ? 'OFF' : 'ON';
      S.data.pengaturan.akumulasi_saldo = v;
      saveCache();
      renderCurrent();
      enqueue('savePengaturan', { kunci: 'akumulasi_saldo', nilai: v });
      toast('Akumulasi saldo ' + v);
    },
    refresh: () => sync({ toast: true, force: true }),
    resetDemo: () => confirmSheet('Reset data demo?', 'Semua perubahan di mode demo akan dikembalikan ke data contoh.', 'Reset', () => {
      API.resetDemo(); lsSet(LS_DATA, ''); localStorage.removeItem(LS_FOTO); S.foto = null;
      closeSheet(); S.loaded = false; onb.step = 0; sync({ force: true }).then(route);
    }),
    foto: () => pickImage('profil'),
    editNama: () => openNamaForm(),
    saveNama: () => {
      const v = ($('#pNama').value || '').trim();
      if (!v) return shakeErr('#pNama', 'Nama tidak boleh kosong');
      S.data.profil.nama = v; saveCache(); closeSheet(); renderCurrent();
      enqueue('saveProfil', { nama: v }); toast('Nama disimpan');
    },
    gantiPin: () => openGantiPin(),
    saveGantiPin: b => saveGantiPin(b),
    kunci: () => {
      if (S.outbox.length) { toast('Tunggu, masih ada ' + S.outbox.length + ' perubahan yang belum terkirim', 'error'); flushOutbox(); return; }
      confirmSheet('Kunci aplikasi?', 'Data di HP ini akan disembunyikan. Masukkan PIN untuk membukanya lagi.', 'Kunci', () => { closeSheet(); logout(); });
    },
    formDompet: b => openDompetForm(b.dataset.id),
    formKategori: b => openKategoriForm(b.dataset.id),
    saveDompet: () => saveDompet(),
    saveKategori: () => saveKategori(),
    pickColor: b => { sheetState.warna = b.dataset.v; renderDompetForm(); },
    pickEmoji: b => { sheetState.ikon = b.dataset.v; renderKategoriForm(); },
    toggleAktif: () => { sheetState.aktif = !sheetState.aktif; sheetState.kind === 'dompet' ? renderDompetForm() : renderKategoriForm(); },
    seg: b => {
      const name = b.dataset.name, v = b.dataset.v;
      if (name === 'katTab') { S.ui.katTab = v; renderKelolaKategori(); return; }
      if (!sheetState) return;
      if (name === 'jenis') { if (sheetState.jenis !== v) { sheetState.jenis = v; sheetState.id_kategori = ''; renderTxForm(); } return; }
      if (name === 'djenis') { sheetState.jenis = v; renderDompetForm(); return; }
      if (name === 'ktipe') { sheetState.tipe = v; renderKategoriForm(); }
    },
    pickK: b => {
      sheetState.id_kategori = b.dataset.id;
      sheetBody.querySelectorAll('[data-act="pickK"]').forEach(x => x.classList.toggle('on', x === b));
      vibrate(6);
    },
    pickW: b => {
      const f = sheetState;
      f[b.dataset.field] = b.dataset.id;
      if (f.jenis === 'Pindah' && f.id_dompet === f.id_dompet_tujuan) f.id_dompet_tujuan = '';
      if (f.jenis === 'Pindah') { renderTxForm(); return; }
      b.parentNode.querySelectorAll('.pick').forEach(x => x.classList.toggle('on', x === b));
      checkWarn();
      vibrate(6);
    },
    addStruk: () => pickImage('struk'),
    rmStruk: () => { sheetState.strukNew = ''; sheetState.hapusStruk = true; renderTxForm(); },
    saveTx: () => saveTx(),
    onbNext: () => { onb.step = 1; renderOnboarding(); },
    onbFoto: () => { const n = $('#onbNama'); if (n) onb.nama = n.value; pickImage('onb'); },
    onbSave: () => {
      const nama = ($('#onbNama').value || '').trim();
      if (!nama) { toast('Isi nama Anda dulu', 'error'); $('#onbNama').focus(); return; }
      const s = $('#onbSaldo');
      const saldo = s ? num(s.value) : 0;
      S.data.profil.nama = nama;
      const payload = { nama };
      if (onb.foto) {
        payload.fotoBase64 = onb.foto;
        S.data.profil.foto_file_id = 'local-foto';
        S.foto = { id: 'local-foto', dataUrl: onb.foto };
      }
      enqueue('saveProfil', payload);
      const tunai = S.data.dompet[0];
      if (tunai && saldo) {
        tunai.saldo_awal = saldo;
        enqueue('saveDompet', { id_dompet: tunai.id_dompet, nama: tunai.nama, jenis: tunai.jenis, saldo_awal: saldo, warna: tunai.warna, aktif: true });
      }
      saveCache();
      S.shownTotal = null;
      location.hash = 'home';
      route();
      toast('Selamat datang, ' + nama + '! 🎉');
    }
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const fn = ACT[b.dataset.act];
    if (fn) { e.preventDefault(); fn(b); }
  });
  $('#fab').addEventListener('click', () => { vibrate(10); openTxForm('Keluar'); });
  document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));

  // input filter riwayat
  document.addEventListener('input', e => {
    if (e.target.id === 'rSearch') { S.ui.rQ = e.target.value; renderRiwayatList(); }
    if (e.target.id === 'onbSaldo') { const v = num(e.target.value); e.target.value = v ? 'Rp ' + fmtNum(v) : ''; }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'rKat') { S.ui.rKat = e.target.value; renderRiwayatList(true); }
  });
  // tombol Enter di form = simpan
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !sheetOpen || !sheetState) return;
    if (e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const map = { tx: 'saveTx', dompet: 'saveDompet', kategori: 'saveKategori', nama: 'saveNama', pin: 'saveGantiPin' };
    if (map[sheetState.kind]) ACT[map[sheetState.kind]]();
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('popstate', () => { if (sheetOpen) closeSheet(true); });
  window.addEventListener('online', () => { setOffline(false); sync(); });
  window.addEventListener('dompetku:auth', () => { if (!API.DEMO && !S.locked) showLock(); });
  window.addEventListener('offline', () => setOffline(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !S.locked) sync(); });
  setInterval(() => { if (S.outbox.length && navigator.onLine && !S.locked) flushOutbox(); }, 30000);

  /* ==========================================================
   * MULAI
   * ========================================================== */
  function boot() {
    try { S.outbox = JSON.parse(lsGet(LS_OUTBOX) || '[]'); } catch (e) { S.outbox = []; }
    try { S.foto = JSON.parse(lsGet(LS_FOTO) || 'null'); } catch (e) { S.foto = null; }
    try {
      const cached = JSON.parse(lsGet(LS_DATA) || 'null');
      if (cached && cached.dompet) { S.data = normalizeData(cached); S.loaded = true; }
    } catch (e) { /* cache rusak, abaikan */ }
    if (S.data.profil.foto_file_id === 'local-foto' && S.foto) S.fileCache['local-foto'] = S.foto.dataUrl;
    updateTopbar();
    route();
    if (!API.DEMO && !API.getToken()) { showLock(); return registerSW(); }
    sync().then(() => { if (S.route === 'onboarding' || (S.loaded && !S.data.profil.nama)) route(); else if (S.loaded) renderCurrent({ soft: true }); });

    registerSW();
  }

  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(() => { /* tidak wajib */ });
    }
  }

  /* ==========================================================
   * KUNCI PIN
   * ========================================================== */
  const lockEl = $('#lock');
  const L = { mode: 'enter', step: 1, pin: '', first: '', busy: false, help: false };

  function lockShell() {
    lockEl.innerHTML =
      '<div class="lock-in">' +
        '<img class="lock-logo" src="icons/icon-192.png" alt="">' +
        '<h2 id="lockTitle">Dompetku</h2><p id="lockSub" class="lock-sub">Memeriksa…</p>' +
        '<div class="pin-dots" id="pinDots">' + '<i></i>'.repeat(6) + '</div>' +
        '<p class="lock-err" id="lockErr"></p>' +
        '<div class="keypad" id="keypad">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<button data-k="' + n + '">' + n + '</button>').join('') +
          '<button data-k="help" class="kp-text">Lupa?</button><button data-k="0">0</button>' +
          '<button data-k="del" aria-label="Hapus"><svg viewBox="0 0 24 24"><path d="M21 5H8l-6 7 6 7h13z"/><path d="M12 9l6 6M18 9l-6 6"/></svg></button>' +
        '</div>' +
        '<p class="lock-help" id="lockHelp" hidden>Lupa PIN? Buka editor Apps Script, pilih fungsi <b>resetPin</b>, klik ▶ Jalankan, lalu buka aplikasi ini lagi untuk membuat PIN baru. Data keuangan tidak ikut terhapus.</p>' +
      '</div>';
  }

  async function showLock() {
    if (sheetOpen) closeSheet();
    S.locked = true;
    API.clearToken();
    lockShell();
    lockEl.hidden = false;
    requestAnimationFrame(() => lockEl.classList.add('show'));
    Object.assign(L, { pin: '', first: '', step: 1, busy: true });
    paintLock();
    try {
      const r = await API.call('authStatus');
      L.mode = r.data.pinSet ? 'enter' : 'create';
      L.busy = false;
      paintLock();
    } catch (e) {
      L.busy = false;
      $('#lockSub').textContent = 'Butuh koneksi internet untuk membuka kunci.';
      $('#lockErr').innerHTML = '<button class="chip on" id="lockRetry">Coba lagi</button>';
      $('#lockRetry').onclick = () => showLock();
    }
  }

  function paintLock(err) {
    const t = $('#lockTitle'), sub = $('#lockSub');
    if (!t) return;
    if (L.busy && !L.pin) { sub.textContent = 'Memeriksa…'; }
    else if (L.mode === 'create') {
      t.textContent = L.step === 1 ? 'Buat PIN Baru' : 'Ulangi PIN';
      sub.textContent = L.step === 1 ? 'Buat 6 angka untuk mengunci Dompetku.' : 'Ketik sekali lagi untuk memastikan.';
    } else {
      t.textContent = S.data.profil.nama ? 'Halo, ' + S.data.profil.nama : 'Masukkan PIN';
      sub.textContent = 'Masukkan 6 angka PIN Anda.';
    }
    $('#pinDots').querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < L.pin.length));
    $('#lockErr').textContent = err || '';
    $('#keypad').classList.toggle('busy', L.busy);
  }

  function lockShake(msg) {
    const d = $('#pinDots');
    if (d && d.animate) d.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-12px)' }, { transform: 'translateX(12px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 360 });
    vibrate(40);
    L.pin = '';
    paintLock(msg);
  }

  async function lockKey(k) {
    if (L.busy) return;
    if (k === 'help') { const h = $('#lockHelp'); h.hidden = !h.hidden; return; }
    if (k === 'del') { L.pin = L.pin.slice(0, -1); paintLock(); return; }
    if (L.pin.length >= 6) return;
    L.pin += k;
    vibrate(6);
    paintLock();
    if (L.pin.length < 6) return;

    if (L.mode === 'create' && L.step === 1) {
      L.first = L.pin; L.pin = ''; L.step = 2;
      setTimeout(paintLock, 150);
      return;
    }
    if (L.mode === 'create' && L.pin !== L.first) {
      L.step = 1; L.first = '';
      return lockShake('PIN tidak sama, ulangi dari awal.');
    }
    L.busy = true;
    paintLock();
    try {
      const r = await API.call(L.mode === 'create' ? 'setPin' : 'login', { pin: L.pin });
      API.setToken(r.data.token);
      unlock(L.mode === 'create' ? 'PIN dibuat 🔐' : '');
    } catch (e) {
      L.busy = false;
      if (e.code === 'NOPIN') { L.mode = 'create'; L.step = 1; }
      if (/sudah pernah dibuat/.test(e.message)) { L.mode = 'enter'; }
      lockShake(e.message);
    }
  }

  function unlock(msg) {
    S.locked = false;
    L.busy = false;
    lockEl.classList.remove('show');
    setTimeout(() => { lockEl.hidden = true; lockEl.innerHTML = ''; }, 320);
    if (msg) toast(msg);
    sync({ force: true }).then(() => { route(); });
  }

  function logout() {
    API.clearToken();
    ['dompetku_cache_v1', 'dompetku_foto_v1'].forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* */ } });
    S.data = normalizeData({});
    S.foto = null;
    S.fileCache = {};
    S.loaded = false;
    S.shownTotal = null;
    showLock();
  }

  lockEl.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (b) lockKey(b.dataset.k);
  });
  document.addEventListener('keydown', e => {
    if (!S.locked) return;
    if (/^\d$/.test(e.key)) lockKey(e.key);
    else if (e.key === 'Backspace') lockKey('del');
  });

  /* ---------- Ganti PIN ---------- */
  function openGantiPin() {
    const inp = (id, label) => '<div class="field"><label>' + label + '</label><input class="input pin-input" id="' + id + '" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••••"></div>';
    openSheet('<div class="sheet-title">Ganti PIN</div>' + inp('pLama', 'PIN sekarang') + inp('pBaru', 'PIN baru (6 angka)') + inp('pBaru2', 'Ulangi PIN baru') +
      '<button class="btn" data-act="saveGantiPin">' + ICON.check + 'Simpan PIN</button>' +
      '<p class="foot-note">HP lain yang memakai Dompetku perlu memasukkan PIN baru.</p>',
      body => body.querySelectorAll('.pin-input').forEach(i => i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, 6); })));
    sheetState = { kind: 'pin' };
  }

  async function saveGantiPin(btn) {
    const lama = $('#pLama').value, baru = $('#pBaru').value, baru2 = $('#pBaru2').value;
    if (!/^\d{6}$/.test(lama)) return shakeErr('#pLama', 'PIN sekarang harus 6 angka');
    if (!/^\d{6}$/.test(baru)) return shakeErr('#pBaru', 'PIN baru harus 6 angka');
    if (baru !== baru2) return shakeErr('#pBaru2', 'Ulangan PIN baru tidak sama');
    btn = btn || $('[data-act="saveGantiPin"]');
    btn.disabled = true;
    try {
      const r = await API.call('gantiPin', { pinLama: lama, pinBaru: baru });
      API.setToken(r.data.token);
      closeSheet();
      toast('PIN berhasil diganti 🔐');
    } catch (e) {
      if (e.code !== 'AUTH') toast(e.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  boot();
})();
