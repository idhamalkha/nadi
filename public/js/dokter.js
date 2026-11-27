// Logic Portal Dokter Nadi (Sistem Medis Rumah Sakit - Anti-Slop Professional UI)

let kunjunganAktif = null;
let diagnosisData = null;
let rekamMedisData = null;
let semuaPasien = [];
let semuaKunjungan = [];

document.addEventListener('DOMContentLoaded', () => {
  API.setAuth('dokter');

  // Live clock
  mulaiLiveClock();

  // Muat data antrean hari ini
  muatAntreanDokter();
});

// ==================== LIVE CLOCK & DATE ====================
function mulaiLiveClock() {
  const clockEl = document.getElementById('live-clock');
  const dateEl = document.getElementById('live-date');

  const update = () => {
    const now = new Date();
    if (clockEl) {
      clockEl.innerText = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
    }
    if (dateEl) {
      dateEl.innerText = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
    }
  };
  update();
  setInterval(update, 1000);
}

// ==================== SIDEBAR NAVIGATION ====================
const sectionMeta = {
  'dashboard': { title: 'Dashboard Antrean Dokter', breadcrumb: 'Dashboard Antrean' },
  'pemeriksaan': { title: 'Pemeriksaan Klinis (SOAP) & Diagnosis', breadcrumb: 'Diagnosis & Rekam Medis' },
  'pasien': { title: 'Rekam Medis', breadcrumb: 'Rekam Medis' },
  'cetak-rm': { title: 'Akses Cetak Resume Medis A4', breadcrumb: 'Cetak Resume Medis' },
  'jadwal': { title: 'Jadwal Praktik & Booking Dokter', breadcrumb: 'Jadwal Praktik' },
  'profil': { title: 'Profil Saya', breadcrumb: 'Profil' },
  'pengaturan': { title: 'Pengaturan', breadcrumb: 'Pengaturan' }
};

function switchNav(navId) {
  // Sembunyikan semua section
  const sections = document.querySelectorAll('.nav-section');
  sections.forEach(s => s.style.display = 'none');

  // Tampilkan section yang dipilih
  const target = document.getElementById('section-' + navId);
  if (target) target.style.display = 'block';

  // Perbarui sidebar class active
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => {
    const fnAttr = item.getAttribute('onclick') || '';
    item.classList.toggle('active', fnAttr.includes(`'${navId}'`));
  });

  // Perbarui judul & breadcrumb
  const meta = sectionMeta[navId] || { title: 'Portal Dokter', breadcrumb: navId };
  const titleEl = document.getElementById('section-title');
  const breadcrumbEl = document.getElementById('breadcrumb-current');
  if (titleEl) titleEl.innerText = meta.title;
  if (breadcrumbEl) breadcrumbEl.innerText = meta.breadcrumb;

  // Trigger loading data
  if (navId === 'dashboard') muatAntreanDokter();
  if (navId === 'pasien') muatMasterPasienDokter();
  if (navId === 'jadwal') muatJadwalDokter();
  if (navId === 'cetak-rm') {
    if (kunjunganAktif) isiDataPratinjauCetak();
  }
}

// ==================== SUBTABS PEMERIKSAAN ====================
function switchSubTab(subTab) {
  const diagTab = document.getElementById('subtab-diagnosis');
  const rmTab = document.getElementById('subtab-rekam-medis');
  const diagBtn = document.getElementById('tab-btn-diag');
  const rmBtn = document.getElementById('tab-btn-rm');

  if (subTab === 'diagnosis') {
    if (diagTab) diagTab.style.display = 'block';
    if (rmTab) rmTab.style.display = 'none';
    if (diagBtn) {
      diagBtn.style.borderBottom = '2px solid var(--primary)';
      diagBtn.style.color = 'var(--primary)';
    }
    if (rmBtn) {
      rmBtn.style.borderBottom = 'none';
      rmBtn.style.color = 'inherit';
    }
  } else {
    if (diagTab) diagTab.style.display = 'none';
    if (rmTab) rmTab.style.display = 'block';
    if (diagBtn) {
      diagBtn.style.borderBottom = 'none';
      diagBtn.style.color = 'inherit';
    }
    if (rmBtn) {
      rmBtn.style.borderBottom = '2px solid var(--primary)';
      rmBtn.style.color = 'var(--primary)';
    }
  }
}

// Kelompok radio di form diagnosis: baca dan isi nilainya lewat nama kelompok.
function ambilRadio(nama) {
  const terpilih = document.querySelector(`input[name="${nama}"]:checked`);
  return terpilih ? terpilih.value : '';
}

function setRadio(nama, nilai) {
  document.querySelectorAll(`input[name="${nama}"]`).forEach((el) => { el.checked = el.value === nilai; });
}

function toggleAlergiInput() {
  const grp = document.getElementById('group-alergi-detail');
  if (grp) grp.hidden = ambilRadio('diag-status-alergi') !== 'Ada';
}

function togglePantanganInput() {
  const grp = document.getElementById('group-pantangan-detail');
  if (grp) grp.hidden = ambilRadio('diag-status-pantangan') !== 'Ada';
}

// ==================== ALERT HELPERS ====================
function showAlert(containerId, message, type = 'error') {
  const container = document.getElementById(containerId);
  if (!container) return;
  const isSuccess = type === 'success';
  container.innerHTML = `
    <div class="alert ${isSuccess ? 'alert-success' : 'alert-danger'}">
      <span>${isSuccess ? '✓' : '⚠️'}</span>
      <div>${message}</div>
    </div>
  `;
}

function clearAlert(containerId) {
  const container = document.getElementById(containerId);
  if (container) container.innerHTML = '';
}

// ==================== ANTREAN PASIEN DOKTER ====================
async function muatAntreanDokter() {
  const today = new Date().toISOString().slice(0, 10);
  const tbody = document.getElementById('antrean-dokter-body');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--slate-500); padding: 2.5rem;">Memuat antrean klinis...</td></tr>';

  try {
    const list = await API.get('/api/kunjungan?tanggal=' + today);
    semuaKunjungan = list || [];

    // Perbarui KPI
    updateDokterKPI(semuaKunjungan);

    // Pasien yang sudah selesai diperiksa keluar dari antrean; KPI tetap menghitung semuanya.
    const antrean = semuaKunjungan.filter((k) => ['Terdaftar', 'Dalam Pemeriksaan'].includes(k.status));
    if (antrean.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--slate-500); padding: 2.5rem;">' + (semuaKunjungan.length ? 'Semua pasien hari ini sudah diperiksa.' : 'Tidak ada pasien terjadwal hari ini.') + '</td></tr>';
      return;
    }

    tbody.innerHTML = antrean.map((k) => {
      let badgeClass = 'badge-terdaftar';
      if (k.status === 'Dalam Pemeriksaan') badgeClass = 'badge-pemeriksaan';
      if (k.status === 'Selesai Diagnosis') badgeClass = 'badge-selesai-diag';
      if (k.status === 'Menunggu Kamar') badgeClass = 'badge-menunggu-kamar';
      if (k.status === 'Dirawat') badgeClass = 'badge-dirawat';
      if (k.status === 'Selesai') badgeClass = 'badge-selesai';
      if (k.status === 'Pulang') badgeClass = 'badge-selesai';
      if (k.status === 'Dibatalkan') badgeClass = 'badge-dibatalkan';

      const slot = k.slot_mulai ? k.slot_mulai.slice(0, 5) : '-';
      const fisik = (k.bb && k.tb) ? `${k.bb}kg / ${k.tb}cm` : '-';

      return `
        <tr>
          <td><strong style="color: var(--primary);">#${k.nomor_antrean}</strong></td>
          <td><code class="font-mono">${k.pasien_rm || '-'}</code></td>
          <td><strong>${k.pasien_nama || '-'}</strong></td>
          <td class="font-mono">${slot} WIB</td>
          <td class="font-mono" style="font-size: 0.8rem;">${fisik}</td>
          <td style="font-size: 0.8rem; color: var(--slate-600);">${k.keluhan_awal || '-'}</td>
          <td><span class="badge ${badgeClass}">${k.status}</span></td>
          <td style="text-align: right;">
            <button class="btn btn-primary btn-sm" onclick="pilihPasien('${k.id}')">
              🩺 Periksa
            </button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    showAlert('main-alert', 'Gagal memuat antrean dokter: ' + err.message);
  }
}

function updateDokterKPI(list) {
  const total = list.length;
  const tunggu = list.filter(k => k.status === 'Terdaftar').length;
  const periksa = list.filter(k => k.status === 'Dalam Pemeriksaan').length;
  const selesai = list.filter(k => ['Selesai', 'Selesai Diagnosis', 'Menunggu Kamar', 'Dirawat', 'Pulang'].includes(k.status)).length;

  const elTotal = document.getElementById('kpi-antrean-total');
  const elTunggu = document.getElementById('kpi-antrean-tunggu');
  const elPeriksa = document.getElementById('kpi-antrean-periksa');
  const elSelesai = document.getElementById('kpi-antrean-selesai');

  if (elTotal) elTotal.innerText = total;
  if (elTunggu) elTunggu.innerText = tunggu;
  if (elPeriksa) elPeriksa.innerText = periksa;
  if (elSelesai) elSelesai.innerText = selesai;
}

// ==================== PROSES PEMERIKSAAN ====================
async function pilihPasien(kunjunganId, tanpaMulai) {
  clearAlert('main-alert');
  try {
    kunjunganAktif = await API.get('/api/kunjungan/' + kunjunganId);

    // Switch ke section pemeriksaan
    switchNav('pemeriksaan');

    // Tampilkan form pemeriksaan
    document.getElementById('area-kosong').style.display = 'none';
    document.getElementById('area-pemeriksaan').style.display = 'block';

    // Isi informasi banner pasien aktif
    document.getElementById('pasien-nama-aktif').innerText = kunjunganAktif.pasien_nama;
    document.getElementById('pasien-rm-aktif').innerText = kunjunganAktif.pasien_rm;
    document.getElementById('pasien-jk-aktif').innerText = kunjunganAktif.pasien_jk === 'L' ? 'Laki-laki (L)' : 'Perempuan (P)';
    document.getElementById('pasien-usia-aktif').innerText = (kunjunganAktif.pasien_tgl_lahir ? hitungUsia(kunjunganAktif.pasien_tgl_lahir) : '-') + ' tahun';
    document.getElementById('pasien-slot-aktif').innerText = (kunjunganAktif.slot_mulai ? kunjunganAktif.slot_mulai.slice(0, 5) : '-') + ' WIB';
    document.getElementById('pasien-bb-aktif').innerText = kunjunganAktif.bb || '-';
    document.getElementById('pasien-tb-aktif').innerText = kunjunganAktif.tb || '-';
    document.getElementById('pasien-fa-aktif').innerText = kunjunganAktif.faktor_aktivitas || '-';
    document.getElementById('pasien-keluhan-aktif').innerText = kunjunganAktif.keluhan_awal || 'Tidak ada keluhan awal.';

    // Hitung BMI & Kategori
    const bb = parseFloat(kunjunganAktif.bb);
    const tb = parseFloat(kunjunganAktif.tb);
    const bmiEl = document.getElementById('disp-bmi-val');
    const bmiBadge = document.getElementById('disp-bmi-badge');

    if (bb > 0 && tb > 0) {
      const tbM = tb / 100;
      const bmi = (bb / (tbM * tbM)).toFixed(1);
      if (bmiEl) bmiEl.innerText = bmi;
      if (bmiBadge) {
        if (bmi < 18.5) {
          bmiBadge.innerText = 'Underweight';
          bmiBadge.className = 'bmi-badge bmi-underweight';
        } else if (bmi < 25) {
          bmiBadge.innerText = 'Normal';
          bmiBadge.className = 'bmi-badge bmi-normal';
        } else if (bmi < 30) {
          bmiBadge.innerText = 'Overweight';
          bmiBadge.className = 'bmi-badge bmi-overweight';
        } else {
          bmiBadge.innerText = 'Obesitas';
          bmiBadge.className = 'bmi-badge bmi-obese';
        }
      }
    } else {
      if (bmiEl) bmiEl.innerText = '-';
      if (bmiBadge) {
        bmiBadge.innerText = 'Data belum lengkap';
        bmiBadge.className = 'bmi-badge';
      }
    }

    // Estimasi Kalori Mifflin-St Jeor
    const usia = kunjunganAktif.pasien_tgl_lahir ? hitungUsia(kunjunganAktif.pasien_tgl_lahir) : 30;
    const fa = parseFloat(kunjunganAktif.faktor_aktivitas) || 1.2;
    const jk = kunjunganAktif.pasien_jk;
    const kaloriEstEl = document.getElementById('disp-kalori-est');
    if (bb > 0 && tb > 0 && kaloriEstEl) {
      let bmr = (10 * bb) + (6.25 * tb) - (5 * usia);
      bmr = jk === 'L' ? bmr + 5 : bmr - 161;
      const kalori = Math.round(bmr * fa);
      kaloriEstEl.innerHTML = `~${kalori.toLocaleString('id-ID')} <span style="font-size: 0.85rem; font-weight: 600; color: var(--slate-500);">kkal/hari</span>`;
    } else if (kaloriEstEl) {
      kaloriEstEl.innerHTML = `~0 <span style="font-size: 0.85rem; font-weight: 600; color: var(--slate-500);">kkal/hari</span>`;
    }

    const statusBadge = document.getElementById('status-kunjungan-badge');
    statusBadge.innerText = kunjunganAktif.status;
    statusBadge.className = 'badge ' + getBadgeClass(kunjunganAktif.status);

    // Jika status masih Terdaftar, otomatis mulai sesi (Dalam Pemeriksaan)
    if (kunjunganAktif.status === 'Terdaftar' && !tanpaMulai) {
      await API.patch('/api/kunjungan/' + kunjunganId + '/mulai', {});
      kunjunganAktif.status = 'Dalam Pemeriksaan';
      statusBadge.innerText = 'Dalam Pemeriksaan';
      statusBadge.className = 'badge badge-pemeriksaan';
    }

    // Muat data klinis diagnosis dan rekam medis
    await muatDataKlinis(kunjunganId);

    // Periksa apakah perawat telah merekam triase tanda vital
    let vitalData = {};
    const storedVital = sessionStorage.getItem('tanda_vital_' + kunjunganId);
    if (storedVital) {
      try {
        vitalData = JSON.parse(storedVital);
        if (!document.getElementById('rm-td').value && vitalData.td) document.getElementById('rm-td').value = vitalData.td;
        if (!document.getElementById('rm-nadi').value && vitalData.nadi) document.getElementById('rm-nadi').value = vitalData.nadi;
        if (!document.getElementById('rm-suhu').value && vitalData.suhu) document.getElementById('rm-suhu').value = vitalData.suhu;
        if (!document.getElementById('rm-keluhan-utama').value && vitalData.catatan_triase) {
          document.getElementById('rm-keluhan-utama').value = vitalData.catatan_triase;
        }
      } catch (e) {}
    }

    // Tampilkan tanda vital di Left Pane
    const elTd = document.getElementById('disp-vital-td');
    const elNadi = document.getElementById('disp-vital-nadi');
    const elSuhu = document.getElementById('disp-vital-suhu');
    const elRr = document.getElementById('disp-vital-rr');
    const elSpo2 = document.getElementById('disp-vital-spo2');
    const elNyeri = document.getElementById('disp-vital-nyeri');

    const tdVal = vitalData.td || (rekamMedisData?.tanda_vital?.td) || '';
    const nadiVal = vitalData.nadi || (rekamMedisData?.tanda_vital?.nadi) || '';
    const suhuVal = vitalData.suhu || (rekamMedisData?.tanda_vital?.suhu) || '';
    const rrVal = vitalData.rr || '';
    const spo2Val = vitalData.spo2 || '';
    const nyeriVal = vitalData.skala_nyeri !== undefined ? vitalData.skala_nyeri : '';

    if (elTd) elTd.innerText = tdVal || '-';
    if (elNadi) elNadi.innerText = nadiVal ? `${nadiVal} x/m` : '-';
    if (elSuhu) elSuhu.innerText = suhuVal ? `${suhuVal} °C` : '-';
    if (elRr) elRr.innerText = rrVal ? `${rrVal} x/m` : '-';
    if (elSpo2) elSpo2.innerText = spo2Val ? `${spo2Val}%` : '-';
    if (elNyeri) elNyeri.innerText = nyeriVal !== '' ? nyeriVal : '-';
  } catch (err) {
    showAlert('main-alert', 'Gagal membuka data pasien: ' + err.message);
  }
}

async function muatDataKlinis(kunjunganId) {
  try {
    diagnosisData = await API.get('/api/diagnosis/kunjungan/' + kunjunganId);
    if (diagnosisData) {
      document.getElementById('diag-utama').value = diagnosisData.diagnosis_utama || '';
      document.getElementById('diag-icd10').value = diagnosisData.kode_icd10 || '';
      setRadio('diag-status-alergi', diagnosisData.status_alergi || 'Belum diketahui');
      document.getElementById('diag-alergi-detail').value = diagnosisData.alergi || '';
      setRadio('diag-status-pantangan', diagnosisData.status_pantangan || 'Tidak ada');
      document.getElementById('diag-pantangan-detail').value = diagnosisData.pantangan || '';
      setRadio('diag-tekstur', diagnosisData.tekstur || '');
      document.getElementById('diag-kalori-manual').value = diagnosisData.kalori_manual || '';

      const diagBadge = document.getElementById('badge-status-diag');
      if (diagBadge) {
        diagBadge.innerText = diagnosisData.status;
        diagBadge.className = diagnosisData.status === 'Final' ? 'badge badge-success' : 'badge badge-warning';
      }
      toggleAlergiInput();
      togglePantanganInput();

      // Perbarui Banner Alergi Klinis
      const allergyPill = document.getElementById('allergy-alert-pill');
      const allergyText = document.getElementById('pasien-alergi-banner');
      if (allergyPill && allergyText) {
        if (diagnosisData.status_alergi === 'Ada') {
          allergyPill.className = 'allergy-alert-pill';
          allergyText.innerText = diagnosisData.alergi || 'Ada riwayat alergen';
        } else if (diagnosisData.status_alergi === 'Tidak ada') {
          allergyPill.className = 'allergy-alert-pill allergy-none';
          allergyText.innerText = 'Tidak ada';
        } else {
          allergyPill.className = 'allergy-alert-pill allergy-none';
          allergyText.innerText = 'Belum diketahui';
        }
      }
    }

    rekamMedisData = await API.get('/api/rekam-medis/kunjungan/' + kunjunganId);
    if (rekamMedisData) {
      document.getElementById('rm-keluhan-utama').value = rekamMedisData.keluhan_utama || kunjunganAktif.keluhan_awal || '';
      document.getElementById('rm-riwayat').value = rekamMedisData.riwayat_penyakit || '';
      document.getElementById('rm-fisik').value = rekamMedisData.pemeriksaan_fisik || '';
      document.getElementById('rm-penunjang').value = rekamMedisData.pemeriksaan_penunjang || '';
      document.getElementById('rm-pengobatan').value = rekamMedisData.pengobatan || '';
      document.getElementById('rm-rencana').value = rekamMedisData.rencana_tindak_lanjut || '';
      document.getElementById('rm-indikasi-inap').value = rekamMedisData.indikasi_rawat_inap || '';

      const tv = rekamMedisData.tanda_vital || {};
      document.getElementById('rm-td').value = tv.td || '';
      document.getElementById('rm-nadi').value = tv.nadi || '';
      document.getElementById('rm-suhu').value = tv.suhu || '';

      const rmBadge = document.getElementById('badge-status-rm');
      if (rmBadge) {
        rmBadge.innerText = rekamMedisData.status;
        rmBadge.className = rekamMedisData.status === 'Final' ? 'badge badge-success' : 'badge badge-warning';
      }
    }
  } catch (err) {
    console.error('Error muat data klinis:', err);
  }
}

function getDiagnosisPayload() {
  const kaloriManualRaw = document.getElementById('diag-kalori-manual').value;
  return {
    diagnosis_utama: document.getElementById('diag-utama').value,
    kode_icd10: document.getElementById('diag-icd10').value || null,
    status_alergi: ambilRadio('diag-status-alergi') || 'Belum diketahui',
    alergi: document.getElementById('diag-alergi-detail').value || null,
    status_pantangan: ambilRadio('diag-status-pantangan') || 'Tidak ada',
    pantangan: document.getElementById('diag-pantangan-detail').value || null,
    tekstur: ambilRadio('diag-tekstur') || null,
    kalori_manual: kaloriManualRaw ? parseInt(kaloriManualRaw, 10) : null,
  };
}

function getRekamMedisPayload() {
  return {
    keluhan_utama: document.getElementById('rm-keluhan-utama').value,
    riwayat_penyakit: document.getElementById('rm-riwayat').value,
    pemeriksaan_fisik: document.getElementById('rm-fisik').value,
    tanda_vital: {
      td: document.getElementById('rm-td').value,
      nadi: document.getElementById('rm-nadi').value,
      suhu: document.getElementById('rm-suhu').value,
    },
    pemeriksaan_penunjang: document.getElementById('rm-penunjang').value,
    pengobatan: document.getElementById('rm-pengobatan').value,
    rencana_tindak_lanjut: document.getElementById('rm-rencana').value,
    indikasi_rawat_inap: document.getElementById('rm-indikasi-inap').value,
  };
}

async function simpanDiagnosisDraf() {
  if (!kunjunganAktif) return;
  clearAlert('main-alert');
  try {
    const payload = getDiagnosisPayload();
    await API.patch('/api/diagnosis/kunjungan/' + kunjunganAktif.id, payload);
    showAlert('main-alert', 'Draf diagnosis berhasil disimpan.', 'success');
  } catch (err) {
    showAlert('main-alert', 'Gagal menyimpan draf diagnosis: ' + err.message);
  }
}

async function finalkanDiagnosis() {
  if (!kunjunganAktif) return;
  clearAlert('main-alert');
  try {
    const payload = getDiagnosisPayload();
    await API.patch('/api/diagnosis/kunjungan/' + kunjunganAktif.id + '/final', payload);
    showAlert('main-alert', 'Diagnosis medis berhasil difinalkan!', 'success');
    await muatDataKlinis(kunjunganAktif.id);
  } catch (err) {
    showAlert('main-alert', 'Gagal memfinalkan diagnosis: ' + err.message);
  }
}

async function simpanRekamMedisDraf() {
  if (!kunjunganAktif) return;
  clearAlert('main-alert');
  try {
    const payload = getRekamMedisPayload();
    await API.patch('/api/rekam-medis/kunjungan/' + kunjunganAktif.id, payload);
    showAlert('main-alert', 'Draf rekam medis SOAP berhasil disimpan.', 'success');
  } catch (err) {
    showAlert('main-alert', 'Gagal menyimpan draf rekam medis: ' + err.message);
  }
}

async function finalkanRekamMedis() {
  if (!kunjunganAktif) return;
  clearAlert('main-alert');
  try {
    const payload = getRekamMedisPayload();
    await API.patch('/api/rekam-medis/kunjungan/' + kunjunganAktif.id + '/final', payload);
    showAlert('main-alert', 'Rekam medis SOAP berhasil difinalkan!', 'success');
    await muatDataKlinis(kunjunganAktif.id);
  } catch (err) {
    showAlert('main-alert', 'Gagal memfinalkan rekam medis: ' + err.message);
  }
}

async function selesaikanPemeriksaan() {
  if (!kunjunganAktif) return;
  const konfirmasi = confirm('Pastikan Diagnosis dan Rekam Medis telah berstatus FINAL. Selesaikan sesi pemeriksaan ini sekarang?');
  if (!konfirmasi) return;

  clearAlert('main-alert');
  try {
    const res = await API.patch('/api/kunjungan/' + kunjunganAktif.id + '/selesai', {});
    showAlert('main-alert', `Sesi pemeriksaan selesai! Status kunjungan diperbarui menjadi: <strong>${res.status}</strong>`, 'success');
    await muatAntreanDokter();
    await pilihPasien(kunjunganAktif.id);
  } catch (err) {
    showAlert('main-alert', 'Gagal menyelesaikan sesi: ' + err.message);
  }
}

// ==================== DATA PASIEN (READ-ONLY) ====================
async function muatMasterPasienDokter() {
  const tbody = document.getElementById('master-pasien-dokter-body');
  if (!tbody) return;

  try {
    const list = await API.get('/api/pasien');
    semuaPasien = list || [];
    renderMasterPasienDokter(semuaPasien);
  } catch (err) {
    showAlert('main-alert', 'Gagal memuat master pasien: ' + err.message);
  }
}

function renderMasterPasienDokter(list) {
  const tbody = document.getElementById('master-pasien-dokter-body');
  if (!tbody) return;

  if (!list || list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--slate-500); padding: 2.5rem;">Tidak ada data pasien terdaftar.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(p => {
    const usia = p.tanggal_lahir ? hitungUsia(p.tanggal_lahir) : '-';
    return `
      <tr>
        <td><code class="font-mono" style="font-weight: 700; color: var(--primary);">${p.rm}</code></td>
        <td><strong>${p.nama}</strong></td>
        <td>${p.jenis_kelamin === 'L' ? 'Laki-laki (L)' : 'Perempuan (P)'}</td>
        <td>${p.tanggal_lahir || '-'} (${usia} thn)</td>
        <td>${p.telepon || '-'}</td>
        <td style="font-size: 0.8rem; color: var(--slate-600);">${p.alamat || '-'}</td>
        <td style="text-align: right;">
          <button class="btn btn-secondary btn-sm" onclick="cetakResumePasien('${p.id}')">Cetak Resume</button>
        </td>
      </tr>
    `;
  }).join('');
}

function filterPasienDokter(query) {
  const q = (query || '').toLowerCase().trim();
  if (!q) {
    renderMasterPasienDokter(semuaPasien);
    return;
  }
  const filtered = semuaPasien.filter(p =>
    (p.nama && p.nama.toLowerCase().includes(q)) ||
    (p.rm && p.rm.toLowerCase().includes(q))
  );
  renderMasterPasienDokter(filtered);
}

function cetakResumePasien(id) {
  const pasien = semuaPasien.find((p) => String(p.id) === String(id));
  const kunjungan = semuaKunjungan.find((k) => String(k.pasien_id) === String(id));
  if (!kunjungan) {
    showAlert('main-alert', 'Pasien ' + (pasien ? pasien.nama : '') + ' belum memiliki kunjungan hari ini, jadi resume medis belum bisa dicetak.');
    return;
  }
  // Muat data klinis tanpa memulai sesi pemeriksaan, lalu buka menu cetak.
  pilihPasien(kunjungan.id, true).then(() => cetakResumeMedis());
}

// ==================== CETAK RESUME MEDIS A4 ====================
function cetakResumeMedis() {
  if (!kunjunganAktif) {
    showAlert('main-alert', 'Silakan pilih pasien terlebih dahulu dari antrean.');
    return;
  }
  isiDataPratinjauCetak();
  switchNav('cetak-rm');
}

function isiDataPratinjauCetak() {
  if (!kunjunganAktif) return;

  document.getElementById('prev-rm').innerText = kunjunganAktif.pasien_rm || '-';
  document.getElementById('prev-nama').innerText = kunjunganAktif.pasien_nama || '-';
  document.getElementById('prev-tanggal').innerText = kunjunganAktif.tanggal || new Date().toISOString().slice(0, 10);
  document.getElementById('prev-dokter').innerText = kunjunganAktif.dokter_nama || 'dr. Hendra Setiawan';
  document.getElementById('prev-sign-dokter').innerText = kunjunganAktif.dokter_nama || 'dr. Hendra Setiawan';

  const usia = kunjunganAktif.pasien_tgl_lahir ? hitungUsia(kunjunganAktif.pasien_tgl_lahir) : '-';
  const jk = kunjunganAktif.pasien_jk === 'L' ? 'Laki-laki' : 'Perempuan';
  document.getElementById('prev-jk-usia').innerText = `${jk} / ${usia} tahun`;
  document.getElementById('prev-status-rawat').innerText = kunjunganAktif.status || 'Rawat Jalan';

  document.getElementById('prev-keluhan').innerText = document.getElementById('rm-keluhan-utama')?.value || kunjunganAktif.keluhan_awal || '-';
  document.getElementById('prev-riwayat').innerText = document.getElementById('rm-riwayat')?.value || '-';

  const td = document.getElementById('rm-td')?.value;
  const nadi = document.getElementById('rm-nadi')?.value;
  const suhu = document.getElementById('rm-suhu')?.value;
  document.getElementById('prev-vital').innerText = `TD: ${td || '-'}, Nadi: ${nadi || '-'}, Suhu: ${suhu || '-'} °C`;

  document.getElementById('prev-fisik').innerText = document.getElementById('rm-fisik')?.value || '-';
  document.getElementById('prev-penunjang').innerText = document.getElementById('rm-penunjang')?.value || 'Dalam batas normal';

  document.getElementById('prev-diag').innerText = document.getElementById('diag-utama')?.value || '-';
  const icd = document.getElementById('diag-icd10')?.value;
  document.getElementById('prev-icd').innerText = icd ? `(${icd})` : '';

  const alergiStatus = ambilRadio('diag-status-alergi');
  const alergiDetail = document.getElementById('diag-alergi-detail')?.value;
  document.getElementById('prev-alergi').innerText = alergiStatus === 'Ada' ? alergiDetail : (alergiStatus || 'Tidak ada');

  const pantanganStatus = ambilRadio('diag-status-pantangan');
  const pantanganDetail = document.getElementById('diag-pantangan-detail')?.value;
  document.getElementById('prev-pantangan').innerText = pantanganStatus === 'Ada' ? pantanganDetail : (pantanganStatus || 'Tidak ada');

  document.getElementById('prev-tekstur').innerText = ambilRadio('diag-tekstur') || 'Biasa';
  document.getElementById('prev-pengobatan').innerText = document.getElementById('rm-pengobatan')?.value || '-';
  document.getElementById('prev-rencana').innerText = document.getElementById('rm-rencana')?.value || 'Kontrol poli 3 hari ke depan bila keluhan berlanjut';

  const inap = document.getElementById('rm-indikasi-inap')?.value;
  document.getElementById('prev-inap').innerText = inap ? `DIRAWAT INAP: ${inap}` : 'Rawat Jalan';
}

// ==================== JADWAL DOKTER ====================
async function muatJadwalDokter() {
  const tbody = document.getElementById('jadwal-dokter-body');
  if (!tbody) return;

  const namaHari = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

  try {
    const list = await API.get('/api/jadwal-dokter');
    if (!list || list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--slate-500); padding: 2rem;">Belum ada jadwal praktik terdaftar.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(j => `
      <tr>
        <td><strong>${namaHari[j.hari] || j.hari}</strong></td>
        <td class="font-mono">${j.jam_mulai.slice(0, 5)} - ${j.jam_selesai.slice(0, 5)} WIB</td>
        <td>${j.durasi_slot_menit} menit</td>
        <td><span class="badge badge-success">✓ Aktif Praktik</span></td>
      </tr>
    `).join('');
  } catch (err) {
    showAlert('main-alert', 'Gagal memuat jadwal: ' + err.message);
  }
}

// ==================== UTILS ====================
function hitungUsia(tglLahirStr) {
  const lahir = new Date(tglLahirStr);
  const now = new Date();
  let usia = now.getFullYear() - lahir.getFullYear();
  const m = now.getMonth() - lahir.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < lahir.getDate())) usia--;
  return usia;
}

function getBadgeClass(status) {
  if (status === 'Dalam Pemeriksaan') return 'badge-pemeriksaan';
  if (status === 'Selesai Diagnosis') return 'badge-selesai-diag';
  if (status === 'Menunggu Kamar') return 'badge-menunggu-kamar';
  if (status === 'Dirawat') return 'badge-dirawat';
  if (status === 'Selesai') return 'badge-selesai';
  if (status === 'Pulang') return 'badge-selesai';
  return 'badge-terdaftar';
}
