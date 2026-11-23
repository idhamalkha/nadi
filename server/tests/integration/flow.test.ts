import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';
import { FastifyInstance } from 'fastify';

describe('End-to-End Alur Pelayanan Medis Nadi & Serah Terima NutriCare', () => {
  let app: FastifyInstance;
  let dokterId: string;
  let pasienId: string;
  let pasienRm: string;
  let kunjunganId: string;
  let tempatTidurId: string;

  beforeAll(async () => {
    app = buildApp();

    // Ambil dokter demo
    const dRes = await pool.query("SELECT id FROM profiles WHERE role = 'dokter' LIMIT 1");
    expect(dRes.rows.length).toBeGreaterThan(0);
    dokterId = dRes.rows[0].id;

    // Ambil satu tempat tidur kosong
    const bRes = await pool.query(`
      SELECT t.id FROM tempat_tidur t
      LEFT JOIN penempatan_kamar pk ON pk.tempat_tidur_id = t.id AND pk.selesai IS NULL
      WHERE pk.id IS NULL AND t.deleted_at IS NULL AND t.aktif = true LIMIT 1
    `);
    expect(bRes.rows.length).toBeGreaterThan(0);
    tempatTidurId = bRes.rows[0].id;
  });

  afterAll(async () => {
    // Bersihkan data tes
    if (kunjunganId) {
      await pool.query('DELETE FROM penempatan_kamar WHERE kunjungan_id = $1', [kunjunganId]);
      await pool.query('DELETE FROM rekam_medis WHERE kunjungan_id = $1', [kunjunganId]);
      await pool.query('DELETE FROM diagnosis_pasien WHERE kunjungan_id = $1', [kunjunganId]);
      await pool.query('DELETE FROM revisi_klinis WHERE entitas_id = $1', [kunjunganId]);
      await pool.query('DELETE FROM kunjungan WHERE id = $1', [kunjunganId]);
    }
    if (pasienRm) {
      // Hapus dari NutriCare jika ada
      await pool.query('DELETE FROM pantangan_alergi WHERE pasien_id IN (SELECT id FROM pasien WHERE rm = $1)', [pasienRm]);
      await pool.query('DELETE FROM pasien WHERE rm = $1', [pasienRm]);
      // Hapus dari Nadi
      await pool.query('DELETE FROM pasien_rs WHERE id = $1', [pasienId]);
    }
    await app.close();
  });

  it('1. Perawat mendaftarkan pasien baru (RM otomatis RS-YYYY-NNNNNN)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/pasien',
      headers: { 'x-nadi-role': 'perawat' },
      payload: {
        nama: 'Pasien Uji Integrasi',
        jenis_kelamin: 'L',
        tanggal_lahir: '1995-05-15',
        telepon: '081234567890',
        alamat: 'Jl. Uji Coba No. 1',
        bb: 68.5,
        tb: 172.0,
        faktor_aktivitas: 1.375,
        keluhan_awal: 'Demam tinggi 3 hari',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.nama).toBe('Pasien Uji Integrasi');
    expect(body.rm).toMatch(/^RS-\d{4}-\d{6}$/);

    pasienId = body.id;
    pasienRm = body.rm;
  });

  it('2. Dokter tidak boleh mendaftarkan pasien (RBAC check)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/pasien',
      headers: { 'x-nadi-role': 'dokter' },
      payload: {
        nama: 'Pasien Ditolak',
        jenis_kelamin: 'P',
        tanggal_lahir: '2000-01-01',
      },
    });
    expect(res.statusCode).toBe(403);
  });

  it('3. Perawat membuat kunjungan & booking slot dokter', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/kunjungan',
      headers: { 'x-nadi-role': 'perawat' },
      payload: {
        pasien_rs_id: pasienId,
        dokter_id: dokterId,
        tanggal: '2026-12-01',
        slot_mulai: '09:00',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.status).toBe('Terdaftar');
    expect(body.nomor_antrean).toBeGreaterThanOrEqual(1);
    // Data fisik dan keluhan awal disalin dari data pasien
    expect(Number(body.bb)).toBeCloseTo(68.5);
    expect(Number(body.tb)).toBeCloseTo(172.0);
    expect(Number(body.faktor_aktivitas)).toBeCloseTo(1.375);
    expect(body.keluhan_awal).toBe('Demam tinggi 3 hari');

    kunjunganId = body.id;
  });

  it('4. Booking ganda di slot dan dokter yang sama harus ditolak (Race condition prevention)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/kunjungan',
      headers: { 'x-nadi-role': 'perawat' },
      payload: {
        pasien_rs_id: pasienId,
        dokter_id: dokterId,
        tanggal: '2026-12-01',
        slot_mulai: '09:00',
        bb: 70,
        tb: 170,
        faktor_aktivitas: 1.2,
      },
    });

    expect(res.statusCode).toBe(422);
  });

  it('5. Dokter memulai sesi pemeriksaan', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/kunjungan/${kunjunganId}/mulai`,
      headers: { 'x-nadi-role': 'dokter' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('Dalam Pemeriksaan');
  });

  it('6. Dokter mencoba finalkan diagnosis dengan status_alergi "Belum diketahui" → DITOLAK (F11)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/diagnosis/kunjungan/${kunjunganId}/final`,
      headers: { 'x-nadi-role': 'dokter' },
      payload: {
        diagnosis_utama: 'Demam Dengue',
        status_alergi: 'Belum diketahui',
        tekstur: 'Lunak',
      },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().message).toMatch(/Belum diketahui/);
  });

  it('7. Dokter melengkapi diagnosis dan memfinalkannya (F11)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/diagnosis/kunjungan/${kunjunganId}/final`,
      headers: { 'x-nadi-role': 'dokter' },
      payload: {
        diagnosis_utama: 'Demam Berdarah Dengue Derajat II',
        kode_icd10: 'A91',
        status_alergi: 'Ada',
        alergi: 'Penisilin, Udang',
        status_pantangan: 'Ada',
        pantangan: 'Makanan pedas dan asam',
        tekstur: 'Lunak',
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('Final');
  });

  it('8. Dokter melengkapi rekam medis dan memfinalkannya (F12) dengan indikasi rawat inap', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/rekam-medis/kunjungan/${kunjunganId}/final`,
      headers: { 'x-nadi-role': 'dokter' },
      payload: {
        keluhan_utama: 'Demam 3 hari berturut-turut, mimisan 1x tadi pagi',
        riwayat_penyakit: 'Tidak ada riwayat penyakit kronis',
        pemeriksaan_fisik: 'Rumple Leede (+), hepatomegali (-) ',
        tanda_vital: { td: '110/70', nadi: '88', suhu: '38.8' },
        pemeriksaan_penunjang: 'Trombosit: 78.000 /uL, Hematokrit: 45%',
        pengobatan: 'IVFD RL 20 tpm, Paracetamol 500mg prn',
        rencana_tindak_lanjut: 'Observasi tanda vital & cek trombosit per 12 jam',
        indikasi_rawat_inap: 'Trombositopenia < 100.000 dengan perdarahan spontan (mimisan)',
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('Final');
  });

  it('9. Dokter menyelesaikan sesi → Kunjungan otomatis beralih ke "Menunggu Kamar"', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/kunjungan/${kunjunganId}/selesai`,
      headers: { 'x-nadi-role': 'dokter' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('Menunggu Kamar');
  });

  it('10. Perawat menetapkan kamar → Serahkan ke NutriCare (F17 kalori otomatis & kasus RM baru)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/kamar/tetapkan',
      headers: { 'x-nadi-role': 'perawat' },
      payload: {
        kunjungan_id: kunjunganId,
        tempat_tidur_id: tempatTidurId,
      },
    });

    if (res.statusCode !== 200) {
      console.error('Error Test 10:', res.json());
    }
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('Dirawat');

    // Verifikasi data di NutriCare: pasien berhasil dibuat
    const ncPasien = await pool.query('SELECT id, nama, rm, status, kalori, tekstur FROM pasien WHERE rm = $1', [pasienRm]);
    expect(ncPasien.rows.length).toBe(1);
    expect(ncPasien.rows[0].nama).toBe('Pasien Uji Integrasi');
    expect(ncPasien.rows[0].status).toBe('Aktif');
    expect(ncPasien.rows[0].tekstur).toBe('Lunak');
    expect(ncPasien.rows[0].kalori).toBeGreaterThanOrEqual(1000);

    // Verifikasi pantangan & alergi tersalin ke tabel pantangan_alergi NutriCare
    const ncPa = await pool.query('SELECT alergi, pantangan FROM pantangan_alergi WHERE pasien_id = $1', [ncPasien.rows[0].id]);
    expect(ncPa.rows.length).toBeGreaterThan(0);
  });

  it('11. Tempat tidur yang sudah terisi tidak boleh diisi pasien lain (Double bed assignment rejected)', async () => {
    // Buat pasien kedua
    const p2 = await app.inject({
      method: 'POST',
      url: '/api/pasien',
      headers: { 'x-nadi-role': 'perawat' },
      payload: { nama: 'Pasien Kedua', jenis_kelamin: 'P', tanggal_lahir: '1998-01-01', bb: 50, tb: 160, faktor_aktivitas: 1.2 },
    });
    expect(p2.statusCode).toBe(201);
    const p2Id = p2.json().id;

    // Buat kunjungan kedua dan set status 'Menunggu Kamar' dengan diagnosis final
    const k2 = await app.inject({
      method: 'POST',
      url: '/api/kunjungan',
      headers: { 'x-nadi-role': 'perawat' },
      payload: {
        pasien_rs_id: p2Id,
        dokter_id: dokterId,
        tanggal: '2026-12-01',
        slot_mulai: '10:00',
        bb: 50,
        tb: 160,
        faktor_aktivitas: 1.2,
      },
    });
    expect(k2.statusCode).toBe(201);
    const k2Id = k2.json().id;

    // Update status kunjungan ke 'Menunggu Kamar' & buat diagnosis final
    await pool.query(
      "UPDATE diagnosis_pasien SET diagnosis_utama='Gastritis Akut', status_alergi='Tidak ada', status_pantangan='Tidak ada', tekstur='Biasa', status='Final' WHERE kunjungan_id=$1",
      [k2Id]
    );
    await pool.query("UPDATE kunjungan SET status='Menunggu Kamar' WHERE id=$1", [k2Id]);

    // Coba tetapkan ke tempat tidur yang sama yang sudah terisi
    const res = await app.inject({
      method: 'POST',
      url: '/api/kamar/tetapkan',
      headers: { 'x-nadi-role': 'perawat' },
      payload: {
        kunjungan_id: k2Id,
        tempat_tidur_id: tempatTidurId,
      },
    });
    if (res.statusCode !== 409) {
      console.error('Error Test 11:', res.json());
    }
    expect(res.statusCode).toBe(409); // ConflictError
    expect(res.json().message).toMatch(/sudah terisi/);

    // Bersihkan pasien kedua
    await pool.query('DELETE FROM rekam_medis WHERE kunjungan_id = $1', [k2Id]);
    await pool.query('DELETE FROM diagnosis_pasien WHERE kunjungan_id = $1', [k2Id]);
    await pool.query('DELETE FROM kunjungan WHERE id = $1', [k2Id]);
    await pool.query('DELETE FROM pasien_rs WHERE id = $1', [p2Id]);
  });

  it('12. Perawat melihat daftar pasien rawat inap aktif (getPasienDirawat)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/kamar/rawat-inap',
      headers: { 'x-nadi-role': 'perawat' },
    });
    expect(res.statusCode).toBe(200);
    const list = res.json();
    expect(Array.isArray(list)).toBe(true);
    const pasien = list.find((p: any) => p.kunjungan_id === kunjunganId);
    expect(pasien).toBeDefined();
    expect(pasien.pasien_nama).toBe('Pasien Uji Integrasi');
    expect(pasien.ruangan_nama).toBeTruthy();
    expect(pasien.tempat_tidur_nomor).toBeTruthy();
  });

  it('13. Perawat memulangkan pasien (KT-C / F10) → Membebaskan tempat tidur & sync NutriCare soft-delete', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/kamar/pulangkan',
      headers: { 'x-nadi-role': 'perawat' },
      payload: {
        kunjungan_id: kunjunganId,
        alasan: 'Sembuh total',
        catatan: 'Dipulangkan setelah trombosit stabil',
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('Pulang');

    // Cek kunjungan status di database
    const kCheck = await pool.query('SELECT status FROM kunjungan WHERE id = $1', [kunjunganId]);
    expect(kCheck.rows[0].status).toBe('Pulang');

    // Cek penempatan kamar selesai terisi (bed bebas)
    const penempatanCheck = await pool.query(
      'SELECT selesai FROM penempatan_kamar WHERE kunjungan_id = $1 ORDER BY mulai DESC LIMIT 1',
      [kunjunganId]
    );
    expect(penempatanCheck.rows[0].selesai).not.toBeNull();

    // Cek NutriCare pasien status soft-deleted & status Pulang
    const ncPasien = await pool.query('SELECT status, deleted_at FROM pasien WHERE rm = $1', [pasienRm]);
    expect(ncPasien.rows[0].status).toBe('Pulang');
    expect(ncPasien.rows[0].deleted_at).not.toBeNull();

    // Verifikasi tempat tidur sekarang muncul kembali di daftar tempat tidur kosong
    const vacantRes = await app.inject({
      method: 'GET',
      url: '/api/kamar/tempat-tidur',
      headers: { 'x-nadi-role': 'perawat' },
    });
    expect(vacantRes.statusCode).toBe(200);
    const vacantList = vacantRes.json();
    const bedBebas = vacantList.find((b: any) => b.id === tempatTidurId);
    expect(bedBebas).toBeDefined();
  });
});
