import { pool, transaction } from '../db/pool.js';
import { ValidationError, NotFoundError, ConflictError } from '../http/errors.js';
import { serializeKunjungan } from '../serializers/index.js';
import { hitungKalori, hitungUsia } from '../rules/kalori.js';

// Validasi bahwa slot masuk dalam jadwal dokter di hari itu
async function validateSlot(db: any, dokterId: string, tanggal: string, slotMulai: string) {
  const tgl = new Date(tanggal);
  // getDay() = 0 (Minggu)..6 (Sabtu); konversi ke 1 (Senin)..7 (Minggu)
  const hari = tgl.getDay() === 0 ? 7 : tgl.getDay();
  const result = await db.query(
    `SELECT id, jam_mulai, jam_selesai, durasi_slot_menit FROM jadwal_dokter
     WHERE dokter_id = $1 AND hari = $2 AND aktif = true AND deleted_at IS NULL
       AND jam_mulai <= $3::time AND jam_selesai > $3::time`,
    [dokterId, hari, slotMulai]
  );
  if (!result.rows.length) {
    throw new ValidationError('Slot tidak tersedia dalam jadwal praktik dokter.');
  }
}

export async function getAntrean(dokterId?: string, tanggal?: string) {
  const conditions = ['k.deleted_at IS NULL', "k.status <> 'Dibatalkan'"];
  const values: any[] = [];
  let n = 1;
  if (dokterId) { conditions.push(`k.dokter_id = $${n++}`); values.push(dokterId); }
  if (tanggal) { conditions.push(`k.tanggal = $${n++}`); values.push(tanggal); }

  const result = await pool.query(
    `SELECT k.*, p.nama AS pasien_nama, p.rm AS pasien_rm,
            pr.nama AS dokter_nama
     FROM kunjungan k
     JOIN pasien_rs p ON p.id = k.pasien_rs_id
     JOIN profiles pr ON pr.id = k.dokter_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY k.tanggal, k.slot_mulai`,
    values
  );
  return result.rows.map(serializeKunjungan);
}

export async function getKunjunganById(id: string) {
  const result = await pool.query(
    `SELECT k.*, p.nama AS pasien_nama, p.rm AS pasien_rm,
            p.jenis_kelamin AS pasien_jk, p.tanggal_lahir AS pasien_tgl_lahir,
            pr.nama AS dokter_nama
     FROM kunjungan k
     JOIN pasien_rs p ON p.id = k.pasien_rs_id
     JOIN profiles pr ON pr.id = k.dokter_id
     WHERE k.id = $1 AND k.deleted_at IS NULL`,
    [id]
  );
  if (!result.rows.length) throw new NotFoundError('Kunjungan tidak ditemukan.');
  return serializeKunjungan(result.rows[0]);
}

export async function createKunjungan(data: any, userId?: string) {
  const pasienId = data?.pasien_id || data?.pasien_rs_id;
  const dataNormalized = { ...data, pasien_id: pasienId };
  const wajib = ['pasien_id', 'dokter_id', 'tanggal', 'slot_mulai'];
  const kosong = wajib.filter(f => dataNormalized?.[f] === undefined || dataNormalized?.[f] === null || dataNormalized?.[f] === '');
  if (kosong.length) throw new ValidationError(`Field wajib belum diisi: ${kosong.join(', ')}.`, kosong[0]);

  return transaction(async (client) => {
    // Validasi slot
    await validateSlot(client, dataNormalized.dokter_id, dataNormalized.tanggal, dataNormalized.slot_mulai);

    // Data fisik dan keluhan awal berasal dari data pasien; nilai di payload (jika ada) menimpa.
    const pasienRes = await client.query(
      'SELECT bb, tb, faktor_aktivitas, keluhan_awal FROM pasien_rs WHERE id = $1 AND deleted_at IS NULL',
      [pasienId]
    );
    if (!pasienRes.rows.length) throw new NotFoundError('Pasien tidak ditemukan.');
    const dataPasien = pasienRes.rows[0];
    const ambil = (dariForm: any, dariPasien: any) =>
      (dariForm === undefined || dariForm === null || dariForm === '') ? dariPasien : dariForm;
    const bb = ambil(dataNormalized.bb, dataPasien.bb);
    const tb = ambil(dataNormalized.tb, dataPasien.tb);
    const faktorAktivitas = ambil(dataNormalized.faktor_aktivitas, dataPasien.faktor_aktivitas);
    const keluhanAwal = ambil(dataNormalized.keluhan_awal, dataPasien.keluhan_awal) || '';
    const dataFisikKosong = [['bb', bb], ['tb', tb], ['faktor_aktivitas', faktorAktivitas]]
      .filter(([, v]) => v === undefined || v === null)
      .map(([k]) => k);
    if (dataFisikKosong.length) {
      throw new ValidationError(
        'Data fisik pasien belum lengkap (berat badan, tinggi badan, faktor aktivitas). Lengkapi lewat menu Data Pasien, tombol Ubah.',
        dataFisikKosong[0] as string
      );
    }

    // Nomor antrean = urutan slot di hari itu untuk dokter ini
    const antrean = await client.query(
      `SELECT count(*) + 1 AS nomor FROM kunjungan
       WHERE dokter_id = $1 AND tanggal = $2 AND deleted_at IS NULL AND status <> 'Dibatalkan'`,
      [dataNormalized.dokter_id, dataNormalized.tanggal]
    );

    const result = await client.query(
      `INSERT INTO kunjungan
         (pasien_rs_id, dokter_id, tanggal, slot_mulai, bb, tb, faktor_aktivitas,
          keluhan_awal, jenis_rawat, status, nomor_antrean, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Jalan','Terdaftar',$9,$10) RETURNING *`,
      [pasienId, dataNormalized.dokter_id, dataNormalized.tanggal, dataNormalized.slot_mulai,
       bb, tb, faktorAktivitas, keluhanAwal,
       antrean.rows[0].nomor, userId === 'demo-user' ? null : userId || null]
    );

    // Buat entri diagnosis dan rekam medis kosong (Draf) langsung
    await client.query(
      `INSERT INTO diagnosis_pasien (kunjungan_id) VALUES ($1)`,
      [result.rows[0].id]
    );
    await client.query(
      `INSERT INTO rekam_medis (kunjungan_id) VALUES ($1)`,
      [result.rows[0].id]
    );

    const joined = await client.query(
      `SELECT k.*, p.nama AS pasien_nama, p.rm AS pasien_rm, pr.nama AS dokter_nama
       FROM kunjungan k
       JOIN pasien_rs p ON p.id = k.pasien_rs_id
       JOIN profiles pr ON pr.id = k.dokter_id
       WHERE k.id = $1`,
      [result.rows[0].id]
    );
    return serializeKunjungan(joined.rows[0]);
  });
}

export async function mulaiSesi(id: string) {
  const result = await pool.query(
    `UPDATE kunjungan SET status = 'Dalam Pemeriksaan'
     WHERE id = $1 AND status = 'Terdaftar' AND deleted_at IS NULL RETURNING *`,
    [id]
  );
  if (!result.rows.length) throw new NotFoundError('Kunjungan tidak ditemukan atau tidak bisa dimulai.');
  return { id: String(result.rows[0].id), status: result.rows[0].status };
}

export async function batalkanKunjungan(id: string, userId: string) {
  const result = await pool.query(
    `UPDATE kunjungan SET status = 'Dibatalkan', deleted_at = now(), deleted_by = $2
     WHERE id = $1 AND status = 'Terdaftar' AND deleted_at IS NULL RETURNING id`,
    [id, userId === 'demo-user' ? null : userId]
  );
  if (!result.rows.length) throw new NotFoundError('Kunjungan tidak ditemukan atau tidak dapat dibatalkan.');
}

export async function selesaikanSesi(id: string, userId: string) {
  // Pastikan diagnosis dan rekam medis sudah Final
  const check = await pool.query(
    `SELECT d.status AS d_status, rm.status AS rm_status, rm.indikasi_rawat_inap, k.jenis_rawat
     FROM kunjungan k
     LEFT JOIN diagnosis_pasien d ON d.kunjungan_id = k.id
     LEFT JOIN rekam_medis rm ON rm.kunjungan_id = k.id
     WHERE k.id = $1 AND k.deleted_at IS NULL`,
    [id]
  );
  if (!check.rows.length) throw new NotFoundError('Kunjungan tidak ditemukan.');
  const { d_status, rm_status, indikasi_rawat_inap, jenis_rawat } = check.rows[0];
  if (d_status !== 'Final') throw new ValidationError('Diagnosis belum final. Selesaikan diagnosis terlebih dahulu.');
  if (rm_status !== 'Final') throw new ValidationError('Rekam medis belum final. Selesaikan rekam medis terlebih dahulu.');

  const butuhInap = Boolean(indikasi_rawat_inap?.trim()) || jenis_rawat === 'Inap';
  const statusBaru = butuhInap ? 'Menunggu Kamar' : 'Selesai';
  const jenisRawatBaru = butuhInap ? 'Inap' : 'Jalan';

  const result = await pool.query(
    `UPDATE kunjungan
     SET status = $2, jenis_rawat = $3, selesai_at = now()
     WHERE id = $1 AND status = 'Dalam Pemeriksaan' AND deleted_at IS NULL RETURNING *`,
    [id, statusBaru, jenisRawatBaru]
  );
  if (!result.rows.length) throw new NotFoundError('Kunjungan tidak dalam sesi aktif.');
  return { id: String(result.rows[0].id), status: result.rows[0].status };
}
