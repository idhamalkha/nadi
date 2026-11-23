// Portal Perawat Nadi.
// Setiap menu punya satu tabel utama; semua form dibuka sebagai modal dari tombol di tabel.
// Hanya memanggil endpoint yang benar-benar ada di server dan hanya menampilkan field yang dikirim server.
// showAlert() dan clearAlert() berasal dari api.js.

let semuaPasien = [];
let semuaKunjungan = [];
let daftarRuangan = [];
let penampungFokus = null;

const STATUS_BADGE = {
  'Terdaftar': 'badge-terdaftar',
  'Dalam Pemeriksaan': 'badge-pemeriksaan',
  'Menunggu Kamar': 'badge-menunggu-kamar',
  'Dirawat': 'badge-dirawat',
  'Selesai': 'badge-selesai',
  'Pulang': 'badge-pulang',
  'Dibatalkan': 'badge-dibatalkan',
};

const JUDUL_HALAMAN = {
  antrean: { title: 'Antrean dan Triase', crumb: 'Antrean & Triase' },
  pendaftaran: { title: 'Data Pasien', crumb: 'Data Pasien' },
  kamar: { title: 'Kamar dan Rawat Inap', crumb: 'Kamar & Rawat Inap' },
  laporan: { title: 'Laporan Gizi', crumb: 'Laporan Gizi' },
  profil: { title: 'Profil', crumb: 'Profil' },
  pengaturan: { title: 'Pengaturan', crumb: 'Pengaturan' },
};

// ==================== HELPER ====================
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function hariIni() {
  const d = new Date();
  const bulan = String(d.getMonth() + 1).padStart(2, '0');
  const tgl = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${bulan}-${tgl}`;
}

function tanggalIndo(iso) {
  if (!iso) return '-';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  if (isNaN(d)) return esc(iso);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function hitungUsia(tglLahir) {
  const lahir = new Date(tglLahir);
  if (isNaN(lahir)) return null;
  const now = new Date();
  let usia = now.getFullYear() - lahir.getFullYear();
  const m = now.getMonth() - lahir.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < lahir.getDate())) usia--;
  return usia;
}

function badgeStatus(status) {
  return `<span class="badge ${STATUS_BADGE[status] || 'badge-terdaftar'}">${esc(status)}</span>`;
}

function barisKosong(kolom, judul, petunjuk) {
  return `<tr><td colspan="${kolom}" class="table-empty"><strong>${esc(judul)}</strong>${petunjuk ? `<span>${esc(petunjuk)}</span>` : ''}</td></tr>`;
}

function barisMuat(kolom, teks) {
  return `<tr><td colspan="${kolom}" class="table-empty" aria-busy="true">${esc(teks)}</td></tr>`;
}

function barisGagal(kolom, apa, err, fnUlang) {
  return `<tr><td colspan="${kolom}" class="table-empty is-error"><strong>${esc(apa)}</strong><span>${esc(err && err.message ? err.message : 'Tidak ada respons dari server.')}</span><button type="button" class="btn btn-secondary btn-sm" data-ulang="${fnUlang}">Coba lagi</button></td></tr>`;
}

function pesanSukses(html) { showAlert('main-alert', html, 'success'); }
function pesanGagal(teks) { showAlert('main-alert', esc(teks), 'danger'); }

function pesanModal(modalId, teks) {
  const body = document.querySelector(`#${modalId} .modal-body`);
  if (!body) return;
  let kotak = body.querySelector('.modal-alert');
  if (!kotak) {
    kotak = document.createElement('div');
    kotak.className = 'modal-alert';
    kotak.setAttribute('role', 'alert');
    body.prepend(kotak);
  }
  kotak.innerHTML = teks ? `<div class="alert alert-danger">${esc(teks)}</div>` : '';
}

function kunciTombol(tombol, sibuk, teksSibuk) {
  if (!tombol) return;
  if (sibuk) {
    tombol.dataset.teksAsli = tombol.textContent;
    tombol.textContent = teksSibuk;
    tombol.disabled = true;
  } else {
    tombol.textContent = tombol.dataset.teksAsli || tombol.textContent;
    tombol.disabled = false;
  }
}

// ==================== MODAL ====================
function bukaModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  penampungFokus = document.activeElement;
  pesanModal(id, '');
  modal.classList.add('show');
  const pertama = modal.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])');
  if (pertama) pertama.focus();
}

function tutupModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('show');
  if (penampungFokus && typeof penampungFokus.focus === 'function' && document.contains(penampungFokus)) {
    penampungFokus.focus();
  }
  penampungFokus = null;
}

function modalTerbuka() {
  const daftar = document.querySelectorAll('.modal-backdrop.show');
  return daftar.length ? daftar[daftar.length - 1] : null;
}

document.addEventListener('keydown', (e) => {
  const modal = modalTerbuka();
  if (!modal) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (modal.id === 'modal-konfirmasi') modal.querySelector('[data-batal]').click();
    else tutupModal(modal.id);
    return;
  }
  if (e.key !== 'Tab') return;
  const fokus = Array.from(modal.querySelectorAll('a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'))
    .filter((el) => el.getClientRects().length > 0);
  if (!fokus.length) return;
  const awal = fokus[0];
  const akhir = fokus[fokus.length - 1];
  if (!modal.contains(document.activeElement)) { e.preventDefault(); awal.focus(); }
  else if (e.shiftKey && document.activeElement === awal) { e.preventDefault(); akhir.focus(); }
  else if (!e.shiftKey && document.activeElement === akhir) { e.preventDefault(); awal.focus(); }
});

document.addEventListener('mousedown', (e) => {
  if (e.target.classList && e.target.classList.contains('modal-backdrop') && e.target.id !== 'modal-konfirmasi') {
    tutupModal(e.target.id);
  }
});

// Dialog konfirmasi pengganti confirm() bawaan browser.
function konfirmasi({ judul, isi, tombol, bahaya }) {
  return new Promise((resolve) => {
    let el = document.getElementById('modal-konfirmasi');
    if (!el) {
      el = document.createElement('div');
      el.id = 'modal-konfirmasi';
      el.className = 'modal-backdrop';
      el.innerHTML = `
        <div class="modal modal-sm" role="alertdialog" aria-modal="true" aria-labelledby="konfirmasi-judul" aria-describedby="konfirmasi-isi">
          <div class="modal-header"><h2 class="modal-title" id="konfirmasi-judul"></h2></div>
          <div class="modal-body"><div id="konfirmasi-isi"></div></div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-batal>Batal</button>
            <button type="button" class="btn btn-primary" data-ya></button>
          </div>
        </div>`;
      document.body.appendChild(el);
    }
    const opener = document.activeElement;
    el.querySelector('#konfirmasi-judul').textContent = judul;
    el.querySelector('#konfirmasi-isi').innerHTML = isi;
    const ya = el.querySelector('[data-ya]');
    const batal = el.querySelector('[data-batal]');
    ya.textContent = tombol;
    ya.className = bahaya ? 'btn btn-danger-solid' : 'btn btn-primary';
    const selesai = (hasil) => {
      el.classList.remove('show');
      ya.onclick = null;
      batal.onclick = null;
      if (opener && document.contains(opener)) opener.focus();
      resolve(hasil);
    };
    ya.onclick = () => selesai(true);
    batal.onclick = () => selesai(false);
    el.classList.add('show');
    batal.focus();
  });
}

// ==================== INISIALISASI ====================
document.addEventListener('DOMContentLoaded', () => {
  API.setAuth('perawat');

  const filterTgl = document.getElementById('filter-tanggal');
  if (filterTgl) filterTgl.value = hariIni();

  mulaiJam();
  muatAntrean();
  muatCacahMenungguKamar();

  const cari = document.getElementById('cari-pasien-input');
  if (cari) cari.addEventListener('input', (e) => filterTabelPasien(e.target.value));

  const bb = document.getElementById('pasien-bb');
  const tb = document.getElementById('pasien-tb');
  if (bb && tb) {
    bb.addEventListener('input', perbaruiBmi);
    tb.addEventListener('input', perbaruiBmi);
  }

  document.addEventListener('click', onKlikAksi);
});

function mulaiJam() {
  const el = document.getElementById('clock-display');
  if (!el) return;
  const tik = () => {
    const now = new Date();
    const tgl = now.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    const jam = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
    el.textContent = `${tgl}, ${jam} WIB`;
  };
  tik();
  setInterval(tik, 30000);
}

// Satu penangan klik untuk semua tombol di dalam tabel dan denah.
function onKlikAksi(e) {
  const ulang = e.target.closest('[data-ulang]');
  if (ulang) { const fn = window[ulang.dataset.ulang]; if (typeof fn === 'function') fn(); return; }

  const t = e.target.closest('[data-aksi]');
  if (!t) return;
  const { aksi, id } = t.dataset;
  if (aksi === 'ubah-pasien') bukaModalPasien(id);
  else if (aksi === 'kunjungan-pasien') bukaModalKunjungan(id);
  else if (aksi === 'batal-kunjungan') batalkanKunjungan(id, t.dataset.nama);
  else if (aksi === 'tetapkan-kamar') bukaModalKamar(id, t.dataset.nama, t.dataset.rm);
  else if (aksi === 'pulangkan') pulangkanPasien(id, t.dataset.nama, t.dataset.ruangan, t.dataset.bed);
}

// ==================== NAVIGASI ====================
function switchNav(navId) {
  document.querySelectorAll('.nav-section').forEach((s) => { s.style.display = 'none'; });
  const target = document.getElementById('section-' + navId);
  if (target) target.style.display = 'block';

  document.querySelectorAll('.nav-item').forEach((item) => {
    const aktif = (item.getAttribute('onclick') || '').includes(`'${navId}'`);
    item.classList.toggle('active', aktif);
    if (aktif) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });

  const meta = JUDUL_HALAMAN[navId] || { title: 'Portal Perawat', crumb: navId };
  const judul = document.getElementById('section-title');
  const crumb = document.getElementById('breadcrumb-current');
  if (judul) judul.textContent = meta.title;
  if (crumb) crumb.textContent = meta.crumb;
  document.title = `Nadi: ${meta.title}`;

  if (navId === 'antrean') muatAntrean();
  if (navId === 'pendaftaran') muatDaftarPasien();
  if (navId === 'kamar') { muatMenungguKamar(); muatDenahBangsal(); muatRawatInap(); }
  if (navId === 'laporan') muatRiwayatLaporan();
}

// ==================== ANTREAN & TRIASE ====================
async function muatAntrean() {
  const tbody = document.getElementById('antrean-body');
  if (!tbody) return;
  const tanggal = (document.getElementById('filter-tanggal') || {}).value || hariIni();
  tbody.innerHTML = barisMuat(8, 'Memuat antrean...');
  clearAlert('main-alert');

  try {
    semuaKunjungan = (await API.get('/api/kunjungan?tanggal=' + encodeURIComponent(tanggal))) || [];
    perbaruiKpiAntrean(semuaKunjungan);
    renderAntrean();
  } catch (err) {
    perbaruiKpiAntrean(null);
    tbody.innerHTML = barisGagal(8, 'Antrean tidak dapat dimuat.', err, 'muatAntrean');
  }
}

function renderAntrean() {
  const tbody = document.getElementById('antrean-body');
  const status = (document.getElementById('filter-status') || {}).value || 'Semua';
  const daftar = status === 'Semua' ? semuaKunjungan : semuaKunjungan.filter((k) => k.status === status);

  if (!daftar.length) {
    if (!semuaKunjungan.length) {
      tbody.innerHTML = barisKosong(8, 'Belum ada kunjungan pada tanggal ini.', 'Pilih "Kunjungan Baru" untuk menerbitkan nomor antrean.');
    } else if (status === 'Dibatalkan') {
      tbody.innerHTML = barisKosong(8, 'Kunjungan yang dibatalkan tidak ditampilkan di antrean.', 'Server hanya mengirim kunjungan yang masih aktif.');
    } else {
      tbody.innerHTML = barisKosong(8, `Tidak ada kunjungan berstatus ${status}.`, 'Ubah filter status untuk melihat kunjungan lain.');
    }
    return;
  }

  tbody.innerHTML = daftar.map((k) => {
    const slot = k.slot_mulai ? esc(String(k.slot_mulai).slice(0, 5)) : '-';
    const bbTb = (k.bb && k.tb) ? `${esc(k.bb)} kg / ${esc(k.tb)} cm` : '-';
    const keluhan = k.keluhan_awal ? `<div class="cell-note">${esc(k.keluhan_awal)}</div>` : '';
    const aksi = k.status === 'Terdaftar'
      ? `<button type="button" class="btn btn-danger btn-sm" data-aksi="batal-kunjungan" data-id="${esc(k.id)}" data-nama="${esc(k.pasien_nama)}">Batalkan</button>`
      : '<span class="cell-note">Tidak ada aksi</span>';
    return `
      <tr>
        <td><strong class="font-mono">${esc(k.nomor_antrean)}</strong></td>
        <td><code class="font-mono">${esc(k.pasien_rm || '-')}</code></td>
        <td><strong>${esc(k.pasien_nama || '-')}</strong>${keluhan}</td>
        <td>${esc(k.dokter_nama || '-')}</td>
        <td class="font-mono">${slot}</td>
        <td class="font-mono">${bbTb}</td>
        <td>${badgeStatus(k.status)}</td>
        <td class="actions">${aksi}</td>
      </tr>`;
  }).join('');
}

function perbaruiKpiAntrean(daftar) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const lencana = document.getElementById('badge-antrean-count');
  if (daftar === null) {
    ['kpi-antrean-total', 'kpi-antrean-tunggu', 'kpi-antrean-periksa', 'kpi-antrean-selesai'].forEach((id) => set(id, '-'));
    if (lencana) lencana.textContent = '-';
    return;
  }
  const tunggu = daftar.filter((k) => k.status === 'Terdaftar').length;
  const periksa = daftar.filter((k) => k.status === 'Dalam Pemeriksaan').length;
  const selesai = daftar.filter((k) => ['Selesai', 'Menunggu Kamar', 'Dirawat', 'Pulang'].includes(k.status)).length;
  set('kpi-antrean-total', daftar.length);
  set('kpi-antrean-tunggu', tunggu);
  set('kpi-antrean-periksa', periksa);
  set('kpi-antrean-selesai', selesai);
  if (lencana) lencana.textContent = tunggu;
}

// Filter status dijalankan di klien karena server hanya menyaring berdasarkan tanggal dan dokter.
function terapkanFilterStatus() { renderAntrean(); }

async function batalkanKunjungan(id, nama) {
  const ya = await konfirmasi({
    judul: 'Batalkan kunjungan?',
    isi: `<p>Kunjungan <strong>${esc(nama)}</strong> akan dibatalkan dan hilang dari antrean. Tindakan ini tidak dapat diurungkan.</p>`,
    tombol: 'Batalkan kunjungan',
    bahaya: true,
  });
  if (!ya) return;
  try {
    await API.delete('/api/kunjungan/' + id);
    pesanSukses(`Kunjungan ${esc(nama)} dibatalkan.`);
    muatAntrean();
  } catch (err) {
    pesanGagal('Kunjungan tidak dapat dibatalkan. ' + err.message);
  }
}

// ==================== DATA PASIEN ====================
async function muatDaftarPasien() {
  const tbody = document.getElementById('daftar-pasien-body');
  if (!tbody) return;
  tbody.innerHTML = barisMuat(7, 'Memuat data pasien...');
  try {
    semuaPasien = (await API.get('/api/pasien')) || [];
    filterTabelPasien((document.getElementById('cari-pasien-input') || {}).value);
  } catch (err) {
    tbody.innerHTML = barisGagal(7, 'Data pasien tidak dapat dimuat.', err, 'muatDaftarPasien');
  }
}

function filterTabelPasien(query) {
  const q = (query || '').toLowerCase().trim();
  const hasil = !q ? semuaPasien : semuaPasien.filter((p) =>
    (p.nama || '').toLowerCase().includes(q) ||
    (p.rm || '').toLowerCase().includes(q) ||
    (p.telepon || '').includes(q));
  renderTabelPasien(hasil, Boolean(q));
}

function renderTabelPasien(daftar, sedangCari) {
  const tbody = document.getElementById('daftar-pasien-body');
  if (!tbody) return;
  if (!daftar.length) {
    tbody.innerHTML = sedangCari
      ? barisKosong(7, 'Tidak ada pasien yang cocok dengan pencarian.', 'Periksa ejaan nama, No. RM, atau nomor telepon.')
      : barisKosong(7, 'Belum ada pasien terdaftar.', 'Pilih "Pasien Baru" untuk mendaftarkan pasien pertama.');
    return;
  }
  tbody.innerHTML = daftar.map((p) => {
    const usia = p.tanggal_lahir ? hitungUsia(p.tanggal_lahir) : null;
    const lahir = p.tanggal_lahir ? `${esc(tanggalIndo(p.tanggal_lahir))}${usia !== null ? ` (${usia} th)` : ''}` : '-';
    return `
      <tr>
        <td><code class="font-mono">${esc(p.rm)}</code></td>
        <td><strong>${esc(p.nama)}</strong></td>
        <td>${p.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</td>
        <td>${lahir}</td>
        <td class="font-mono">${esc(p.telepon || '-')}</td>
        <td>${esc(p.alamat || '-')}</td>
        <td class="actions">
          <button type="button" class="btn btn-secondary btn-sm" data-aksi="ubah-pasien" data-id="${esc(p.id)}">Ubah</button>
          <button type="button" class="btn btn-primary btn-sm" data-aksi="kunjungan-pasien" data-id="${esc(p.id)}">Buat Kunjungan</button>
        </td>
      </tr>`;
  }).join('');
}

function bukaModalPasien(pasienId) {
  const form = document.getElementById('form-pasien-baru');
  form.reset();
  document.getElementById('pasien-id').value = '';
  const judul = document.getElementById('modal-pasien-title');
  const simpan = document.getElementById('btn-submit-pasien');

  const pasien = pasienId ? semuaPasien.find((p) => String(p.id) === String(pasienId)) : null;
  if (pasien) {
    judul.textContent = 'Ubah Data Pasien';
    simpan.textContent = 'Simpan Perubahan';
    document.getElementById('pasien-id').value = pasien.id;
    document.getElementById('pasien-nama').value = pasien.nama || '';
    document.getElementById('pasien-jk').value = pasien.jenis_kelamin || '';
    document.getElementById('pasien-tgl-lahir').value = pasien.tanggal_lahir || '';
    document.getElementById('pasien-telepon').value = pasien.telepon || '';
    document.getElementById('pasien-alamat').value = pasien.alamat || '';
    document.getElementById('pasien-bb').value = pasien.bb ?? '';
    document.getElementById('pasien-tb').value = pasien.tb ?? '';
    document.getElementById('pasien-fa').value = pasien.faktor_aktivitas ?? '';
    document.getElementById('pasien-keluhan').value = pasien.keluhan_awal || '';
  } else {
    judul.textContent = 'Pasien Baru';
    simpan.textContent = 'Simpan Pasien';
  }
  perbaruiBmi();
  bukaModal('modal-pasien');
}

async function simpanPasienBaru(e) {
  e.preventDefault();
  const id = document.getElementById('pasien-id').value;
  const data = {
    nama: document.getElementById('pasien-nama').value.trim(),
    jenis_kelamin: document.getElementById('pasien-jk').value,
    tanggal_lahir: document.getElementById('pasien-tgl-lahir').value,
    telepon: document.getElementById('pasien-telepon').value.trim(),
    alamat: document.getElementById('pasien-alamat').value.trim(),
    bb: parseFloat(document.getElementById('pasien-bb').value),
    tb: parseFloat(document.getElementById('pasien-tb').value),
    faktor_aktivitas: parseFloat(document.getElementById('pasien-fa').value),
    keluhan_awal: document.getElementById('pasien-keluhan').value.trim(),
  };
  const tombol = document.getElementById('btn-submit-pasien');
  kunciTombol(tombol, true, 'Menyimpan...');
  try {
    const hasil = id ? await API.patch('/api/pasien/' + id, data) : await API.post('/api/pasien', data);
    tutupModal('modal-pasien');
    pesanSukses(id
      ? `Data pasien <strong>${esc(hasil.nama)}</strong> diperbarui.`
      : `Pasien <strong>${esc(hasil.nama)}</strong> terdaftar dengan No. RM <strong class="font-mono">${esc(hasil.rm)}</strong>.`);
    await muatDaftarPasien();
  } catch (err) {
    pesanModal('modal-pasien', 'Data pasien tidak dapat disimpan. ' + err.message);
  } finally {
    kunciTombol(tombol, false);
  }
}

// ==================== KUNJUNGAN BARU (MODAL) ====================
async function bukaModalKunjungan(pasienId) {
  document.getElementById('form-booking').reset();
  const tgl = document.getElementById('booking-tanggal');
  tgl.value = hariIni();
  tgl.min = hariIni();
  document.getElementById('booking-slot').innerHTML = '<option value="">Pilih dokter dan tanggal terlebih dahulu</option>';
  bukaModal('modal-kunjungan');

  await Promise.all([isiPilihanPasien(pasienId), isiPilihanDokter()]);
}

async function isiPilihanPasien(terpilih) {
  const sel = document.getElementById('booking-pasien');
  try {
    if (!semuaPasien.length) semuaPasien = (await API.get('/api/pasien')) || [];
    if (!semuaPasien.length) {
      sel.innerHTML = '<option value="">Belum ada pasien. Daftarkan pasien dulu di menu Data Pasien</option>';
      return;
    }
    sel.innerHTML = '<option value="">Pilih pasien</option>' +
      semuaPasien.map((p) => `<option value="${esc(p.id)}">${esc(p.rm)} - ${esc(p.nama)}</option>`).join('');
    if (terpilih) sel.value = terpilih;
  } catch (err) {
    sel.innerHTML = `<option value="">Gagal memuat pasien: ${esc(err.message)}</option>`;
  }
}

async function isiPilihanDokter() {
  const sel = document.getElementById('booking-dokter');
  try {
    const jadwal = (await API.get('/api/jadwal-dokter')) || [];
    const dokter = new Map();
    jadwal.forEach((j) => dokter.set(j.dokter_id, j.dokter_nama));
    if (!dokter.size) {
      sel.innerHTML = '<option value="">Belum ada jadwal dokter yang aktif</option>';
      return;
    }
    sel.innerHTML = '<option value="">Pilih dokter</option>' +
      Array.from(dokter.entries()).map(([id, nama]) => `<option value="${esc(id)}">${esc(nama)}</option>`).join('');
  } catch (err) {
    sel.innerHTML = `<option value="">Gagal memuat dokter: ${esc(err.message)}</option>`;
  }
}

async function muatSlotTersedia() {
  const dokterId = document.getElementById('booking-dokter').value;
  const tanggal = document.getElementById('booking-tanggal').value;
  const sel = document.getElementById('booking-slot');
  if (!dokterId || !tanggal) {
    sel.innerHTML = '<option value="">Pilih dokter dan tanggal terlebih dahulu</option>';
    return;
  }
  sel.innerHTML = '<option value="">Memuat slot...</option>';
  try {
    const slot = (await API.get(`/api/jadwal-dokter/slot?dokter_id=${encodeURIComponent(dokterId)}&tanggal=${encodeURIComponent(tanggal)}`)) || [];
    if (!slot.length) {
      sel.innerHTML = '<option value="">Tidak ada slot kosong pada tanggal ini</option>';
      return;
    }
    sel.innerHTML = '<option value="">Pilih slot waktu</option>' +
      slot.map((s) => `<option value="${esc(s)}">${esc(String(s).slice(0, 5))} WIB</option>`).join('');
  } catch (err) {
    sel.innerHTML = `<option value="">Gagal memuat slot: ${esc(err.message)}</option>`;
  }
}

function perbaruiBmi() {
  const bb = parseFloat(document.getElementById('pasien-bb').value);
  const tb = parseFloat(document.getElementById('pasien-tb').value);
  const el = document.getElementById('pasien-bmi-calc');
  if (!(bb > 0 && tb > 0)) { el.textContent = ''; return; }
  const bmi = bb / Math.pow(tb / 100, 2);
  let kategori = 'normal';
  if (bmi < 18.5) kategori = 'kurang';
  else if (bmi >= 30) kategori = 'obesitas';
  else if (bmi >= 25) kategori = 'lebih';
  el.textContent = `IMT ${bmi.toFixed(1)} kg/m2 (${kategori})`;
}

async function simpanBooking(e) {
  e.preventDefault();
  const slot_mulai = document.getElementById('booking-slot').value;
  const payload = {
    pasien_rs_id: document.getElementById('booking-pasien').value,
    dokter_id: document.getElementById('booking-dokter').value,
    tanggal: document.getElementById('booking-tanggal').value,
    slot_mulai,
  };
  if (!payload.pasien_rs_id || !payload.dokter_id || !payload.tanggal || !slot_mulai) {
    pesanModal('modal-kunjungan', 'Pasien, dokter, tanggal, dan slot waktu wajib dipilih.');
    return;
  }
  const tombol = document.getElementById('btn-submit-booking');
  kunciTombol(tombol, true, 'Menerbitkan...');
  try {
    const hasil = await API.post('/api/kunjungan', payload);
    tutupModal('modal-kunjungan');
    const filter = document.getElementById('filter-tanggal');
    if (filter) filter.value = payload.tanggal;
    switchNav('antrean');
    pesanSukses(`Kunjungan dibuat. Nomor antrean <strong class="font-mono">${esc(hasil.nomor_antrean)}</strong>, slot ${esc(String(slot_mulai).slice(0, 5))} WIB.`);
  } catch (err) {
    pesanModal('modal-kunjungan', 'Kunjungan tidak dapat dibuat. ' + err.message);
  } finally {
    kunciTombol(tombol, false);
  }
}

// ==================== KAMAR & RAWAT INAP ====================
async function ambilKunjunganSemuaTanggal() {
  return (await API.get('/api/kunjungan')) || [];
}

async function muatCacahMenungguKamar() {
  const lencana = document.getElementById('badge-menunggu-kamar');
  if (!lencana) return;
  try {
    const n = (await ambilKunjunganSemuaTanggal()).filter((k) => k.status === 'Menunggu Kamar').length;
    lencana.textContent = n;
    lencana.style.display = n > 0 ? '' : 'none';
  } catch (err) {
    lencana.style.display = 'none';
  }
}

async function muatMenungguKamar() {
  const tbody = document.getElementById('menunggu-kamar-body');
  if (!tbody) return;
  tbody.innerHTML = barisMuat(5, 'Memuat antrean kamar...');
  try {
    const daftar = (await ambilKunjunganSemuaTanggal()).filter((k) => k.status === 'Menunggu Kamar');
    const lencana = document.getElementById('badge-menunggu-kamar');
    if (lencana) { lencana.textContent = daftar.length; lencana.style.display = daftar.length ? '' : 'none'; }
    if (!daftar.length) {
      tbody.innerHTML = barisKosong(5, 'Tidak ada pasien yang menunggu kamar.', 'Pasien muncul di sini setelah dokter menyelesaikan pemeriksaan dengan indikasi rawat inap.');
      return;
    }
    tbody.innerHTML = daftar.map((k) => `
      <tr>
        <td><code class="font-mono">${esc(k.pasien_rm || '-')}</code></td>
        <td><strong>${esc(k.pasien_nama || '-')}</strong></td>
        <td>${esc(k.dokter_nama || '-')}</td>
        <td>${esc(tanggalIndo(k.tanggal))}</td>
        <td class="actions"><button type="button" class="btn btn-primary btn-sm" data-aksi="tetapkan-kamar" data-id="${esc(k.id)}" data-nama="${esc(k.pasien_nama)}" data-rm="${esc(k.pasien_rm)}">Tetapkan Kamar</button></td>
      </tr>`).join('');
  } catch (err) {
    tbody.innerHTML = barisGagal(5, 'Antrean kamar tidak dapat dimuat.', err, 'muatMenungguKamar');
  }
}

async function muatRawatInap() {
  const tbody = document.getElementById('rawat-inap-body');
  if (!tbody) return;
  tbody.innerHTML = barisMuat(7, 'Memuat pasien rawat inap...');
  const terisi = document.getElementById('kpi-kamar-terisi');
  const kosong = document.getElementById('kpi-kamar-kosong');
  try {
    const [rawat, bedKosong] = await Promise.all([
      API.get('/api/kamar/rawat-inap'),
      API.get('/api/kamar/tempat-tidur'),
    ]);
    const daftar = rawat || [];
    if (terisi) terisi.textContent = daftar.length;
    if (kosong) kosong.textContent = (bedKosong || []).length;
    if (!daftar.length) {
      tbody.innerHTML = barisKosong(7, 'Belum ada pasien rawat inap.', 'Pasien muncul di sini setelah kamar ditetapkan.');
      return;
    }
    tbody.innerHTML = daftar.map((p) => `
      <tr>
        <td><code class="font-mono">${esc(p.rm)}</code></td>
        <td><strong>${esc(p.pasien_nama)}</strong></td>
        <td>${esc(p.ruangan_nama)}</td>
        <td class="font-mono">${esc(p.tempat_tidur_nomor)}</td>
        <td>${esc(tanggalIndo(p.mulai))}</td>
        <td>Diserahkan saat kamar ditetapkan</td>
        <td class="actions"><button type="button" class="btn btn-secondary btn-sm" data-aksi="pulangkan" data-id="${esc(p.kunjungan_id)}" data-nama="${esc(p.pasien_nama)}" data-ruangan="${esc(p.ruangan_nama)}" data-bed="${esc(p.tempat_tidur_nomor)}">Pulangkan</button></td>
      </tr>`).join('');
  } catch (err) {
    if (terisi) terisi.textContent = '-';
    if (kosong) kosong.textContent = '-';
    tbody.innerHTML = barisGagal(7, 'Daftar rawat inap tidak dapat dimuat.', err, 'muatRawatInap');
  }
}

async function muatDenahBangsal() {
  const wadah = document.getElementById('ward-matrix-container');
  if (!wadah) return;
  wadah.innerHTML = '<div class="table-empty" aria-busy="true">Memuat denah bangsal...</div>';
  try {
    const [ruangan, bedKosong, rawat] = await Promise.all([
      API.get('/api/kamar/ruangan'),
      API.get('/api/kamar/tempat-tidur'),
      API.get('/api/kamar/rawat-inap'),
    ]);
    if (!ruangan || !ruangan.length) {
      wadah.innerHTML = '<div class="table-empty"><strong>Belum ada ruangan rawat inap.</strong><span>Ruangan dan tempat tidur diatur oleh administrator sistem.</span></div>';
      return;
    }
    wadah.innerHTML = ruangan.map((r) => {
      const kosongDi = (bedKosong || []).filter((b) => String(b.ruangan_id) === String(r.id))
        .map((b) => ({ nomor: b.nomor, terisi: false }));
      const terisiDi = (rawat || []).filter((p) => p.ruangan_nama === r.nama)
        .map((p) => ({ nomor: p.tempat_tidur_nomor, terisi: true, nama: p.pasien_nama, rm: p.rm, kunjungan_id: p.kunjungan_id }));
      const bed = kosongDi.concat(terisiDi)
        .sort((a, b) => String(a.nomor).localeCompare(String(b.nomor), undefined, { numeric: true }));

      const kartu = bed.map((b) => b.terisi ? `
        <div class="bed-card occupied">
          <div class="bed-card-header"><span class="bed-number">${esc(b.nomor)}</span><span class="bed-status-badge status-occupied">Terisi</span></div>
          <div class="bed-patient-info"><div class="bed-patient-name">${esc(b.nama)}</div><div class="bed-patient-rm">${esc(b.rm)}</div></div>
          <div class="bed-actions"><button type="button" class="btn btn-secondary btn-sm" data-aksi="pulangkan" data-id="${esc(b.kunjungan_id)}" data-nama="${esc(b.nama)}" data-ruangan="${esc(r.nama)}" data-bed="${esc(b.nomor)}">Pulangkan</button></div>
        </div>` : `
        <div class="bed-card vacant">
          <div class="bed-card-header"><span class="bed-number">${esc(b.nomor)}</span><span class="bed-status-badge status-vacant">Kosong</span></div>
          <div class="bed-patient-info">Siap ditempati</div>
        </div>`).join('');

      return `
        <div class="ward-room-group">
          <div class="ward-room-header">
            <div class="ward-room-title"><span>${esc(r.nama)}</span>${r.kelas ? `<span class="ward-room-class">Kelas ${esc(r.kelas)}</span>` : ''}</div>
            <div class="ward-room-count">Terisi <strong class="font-mono">${terisiDi.length}</strong> dari <strong class="font-mono">${bed.length}</strong> bed</div>
          </div>
          ${bed.length ? `<div class="bed-card-grid">${kartu}</div>` : '<div class="table-empty">Ruangan ini belum punya tempat tidur aktif.</div>'}
        </div>`;
    }).join('');
  } catch (err) {
    wadah.innerHTML = `<div class="table-empty is-error"><strong>Denah bangsal tidak dapat dimuat.</strong><span>${esc(err.message)}</span><button type="button" class="btn btn-secondary btn-sm" data-ulang="muatDenahBangsal">Coba lagi</button></div>`;
  }
}

async function bukaModalKamar(kunjunganId, nama, rm) {
  document.getElementById('kamar-kunjungan-id').value = kunjunganId;
  document.getElementById('kamar-pasien-info').innerHTML = `Pasien <strong>${esc(nama)}</strong>, No. RM <code class="font-mono">${esc(rm)}</code>`;
  document.getElementById('kamar-tt').innerHTML = '<option value="">Pilih ruangan terlebih dahulu</option>';
  const sel = document.getElementById('kamar-ruangan');
  sel.innerHTML = '<option value="">Memuat ruangan...</option>';
  bukaModal('modal-kamar');
  try {
    daftarRuangan = (await API.get('/api/kamar/ruangan')) || [];
    if (!daftarRuangan.length) { sel.innerHTML = '<option value="">Belum ada ruangan aktif</option>'; return; }
    sel.innerHTML = '<option value="">Pilih ruangan</option>' +
      daftarRuangan.map((r) => `<option value="${esc(r.id)}">${esc(r.nama)}${r.kelas ? ' (kelas ' + esc(r.kelas) + ')' : ''}</option>`).join('');
  } catch (err) {
    sel.innerHTML = `<option value="">Gagal memuat ruangan: ${esc(err.message)}</option>`;
  }
}

async function muatTempatTidurKosong() {
  const ruanganId = document.getElementById('kamar-ruangan').value;
  const sel = document.getElementById('kamar-tt');
  if (!ruanganId) { sel.innerHTML = '<option value="">Pilih ruangan terlebih dahulu</option>'; return; }
  sel.innerHTML = '<option value="">Memuat tempat tidur...</option>';
  try {
    const bed = (await API.get('/api/kamar/tempat-tidur?ruangan_id=' + encodeURIComponent(ruanganId))) || [];
    if (!bed.length) { sel.innerHTML = '<option value="">Tidak ada tempat tidur kosong di ruangan ini</option>'; return; }
    sel.innerHTML = '<option value="">Pilih tempat tidur</option>' +
      bed.map((b) => `<option value="${esc(b.id)}">Bed ${esc(b.nomor)}</option>`).join('');
  } catch (err) {
    sel.innerHTML = `<option value="">Gagal memuat tempat tidur: ${esc(err.message)}</option>`;
  }
}

async function konfirmasiTetapkanKamar() {
  const kunjungan_id = document.getElementById('kamar-kunjungan-id').value;
  const tempat_tidur_id = document.getElementById('kamar-tt').value;
  if (!tempat_tidur_id) { pesanModal('modal-kamar', 'Pilih ruangan dan tempat tidur terlebih dahulu.'); return; }
  const tombol = document.querySelector('#modal-kamar .btn-success');
  kunciTombol(tombol, true, 'Menetapkan...');
  try {
    await API.post('/api/kamar/tetapkan', { kunjungan_id, tempat_tidur_id });
    tutupModal('modal-kamar');
    pesanSukses('Kamar ditetapkan. Kebutuhan energi dihitung, data pasien dikirim ke NutriCare, dan ahli gizi diberi notifikasi.');
    muatMenungguKamar(); muatDenahBangsal(); muatRawatInap();
  } catch (err) {
    pesanModal('modal-kamar', 'Kamar tidak dapat ditetapkan. ' + err.message);
  } finally {
    kunciTombol(tombol, false);
  }
}

async function pulangkanPasien(kunjunganId, nama, ruangan, bed) {
  const ya = await konfirmasi({
    judul: 'Pulangkan pasien?',
    isi: `<p><strong>${esc(nama)}</strong> di ${esc(ruangan)}, bed ${esc(bed)}.</p><p>Tempat tidur dikosongkan, status kunjungan menjadi Pulang, dan pasien dinonaktifkan di NutriCare sehingga pengiriman diet berhenti.</p>`,
    tombol: 'Pulangkan pasien',
    bahaya: false,
  });
  if (!ya) return;
  try {
    await API.post('/api/kamar/pulangkan', { kunjungan_id: kunjunganId });
    pesanSukses(`Pasien ${esc(nama)} dipulangkan. Bed ${esc(bed)} di ${esc(ruangan)} kini kosong.`);
    muatRawatInap(); muatDenahBangsal();
  } catch (err) {
    pesanGagal('Pasien tidak dapat dipulangkan. ' + err.message);
  }
}

// ==================== LAPORAN GIZI ====================
async function muatRiwayatLaporan() {
  const tbody = document.getElementById('riwayat-laporan-body');
  if (!tbody) return;
  tbody.innerHTML = barisMuat(3, 'Memuat riwayat laporan...');
  try {
    const daftar = (await API.get('/api/laporan-kondisi')) || [];
    if (!daftar.length) {
      tbody.innerHTML = barisKosong(3, 'Belum ada laporan gizi.', 'Pilih "Laporan Baru" untuk melaporkan kondisi makan pasien rawat inap.');
      return;
    }
    tbody.innerHTML = daftar.map((l) => `
      <tr>
        <td class="font-mono">${esc(tanggalIndo(l.tanggal))}<div class="cell-note">${esc(String(l.waktu || '').slice(0, 5))}</div></td>
        <td><strong>${esc(l.pasien_nama || '-')}</strong><div>${esc(l.info || '-')}</div></td>
        <td>${badgeStatus(l.status || 'Baru').replace('badge-terdaftar', 'badge-pemeriksaan')}</td>
      </tr>`).join('');
  } catch (err) {
    tbody.innerHTML = barisGagal(3, 'Riwayat laporan tidak dapat dimuat.', err, 'muatRiwayatLaporan');
  }
}

async function bukaModalLaporan() {
  document.getElementById('form-laporan-kondisi').reset();
  const sel = document.getElementById('laporan-kunjungan-id');
  sel.innerHTML = '<option value="">Memuat pasien rawat inap...</option>';
  bukaModal('modal-laporan');
  try {
    const rawat = (await API.get('/api/kamar/rawat-inap')) || [];
    if (!rawat.length) {
      sel.innerHTML = '<option value="">Tidak ada pasien rawat inap</option>';
      pesanModal('modal-laporan', 'Laporan hanya bisa dibuat untuk pasien yang sedang dirawat inap. Saat ini belum ada.');
      return;
    }
    sel.innerHTML = '<option value="">Pilih pasien</option>' +
      rawat.map((p) => `<option value="${esc(p.kunjungan_id)}">${esc(p.rm)} - ${esc(p.pasien_nama)}</option>`).join('');
  } catch (err) {
    sel.innerHTML = '<option value="">Gagal memuat pasien</option>';
    pesanModal('modal-laporan', 'Daftar pasien rawat inap tidak dapat dimuat. ' + err.message);
  }
}

async function simpanLaporanKondisi(e) {
  e.preventDefault();
  const kunjungan_id = document.getElementById('laporan-kunjungan-id').value;
  const keluhan = document.getElementById('laporan-keluhan').value.trim();
  const sisa = document.getElementById('laporan-sisa').value;
  const usulan = document.getElementById('laporan-rekomendasi').value.trim();
  if (!kunjungan_id || !keluhan) { pesanModal('modal-laporan', 'Pilih pasien dan isi keluhan atau catatan klinis.'); return; }

  const now = new Date();
  const waktu = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const info = `Sisa makanan: ${sisa}. Keluhan: ${keluhan}.` + (usulan ? ` Usulan diet: ${usulan}.` : '');

  const tombol = document.querySelector('#modal-laporan button[type="submit"]');
  kunciTombol(tombol, true, 'Mengirim...');
  try {
    await API.post('/api/laporan-kondisi', { kunjungan_id, tanggal: hariIni(), waktu, info });
    tutupModal('modal-laporan');
    pesanSukses('Laporan tersimpan dan dikirim ke ahli gizi.');
    muatRiwayatLaporan();
  } catch (err) {
    pesanModal('modal-laporan', 'Laporan tidak dapat dikirim. ' + err.message);
  } finally {
    kunciTombol(tombol, false);
  }
}
