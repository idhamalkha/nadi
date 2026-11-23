import { pool, transaction } from '../db/pool.js';
import { ValidationError, NotFoundError, ConflictError } from '../http/errors.js';
import { serializeRuangan, serializeTempatTidur } from '../serializers/index.js';
import { hitungKalori, hitungUsia } from '../rules/kalori.js';

export async function getRuangan() {
  const result = await pool.query(
    `SELECT r.*,
            count(tt.id) FILTER (WHERE tt.aktif AND tt.deleted_at IS NULL) AS kapasitas,
            count(pk.id) FILTER (WHERE pk.selesai IS NULL) AS terisi
     FROM ruangan r
     LEFT JOIN tempat_tidur tt ON tt.ruangan_id = r.id
     LEFT JOIN penempatan_kamar pk ON pk.tempat_tidur_id = tt.id
     WHERE r.deleted_at IS NULL AND r.aktif = true
     GROUP BY r.id ORDER BY r.nama`
  );
  return result.rows.map(serializeRuangan);
}

export async function getTempatTidurKosong(ruanganId?: string) {
  const conditions = ['tt.aktif = true', 'tt.deleted_at IS NULL',
    'NOT EXISTS (SELECT 1 FROM penempatan_kamar pk WHERE pk.tempat_tidur_id = tt.id AND pk.selesai IS NULL)'];
  const values: any[] = [];
  if (ruanganId) { conditions.push(`tt.ruangan_id = $${values.length + 1}`); values.push(ruanganId); }
  const result = await pool.query(
    `SELECT tt.*, r.nama AS ruangan_nama FROM tempat_tidur tt
     JOIN ruangan r ON r.id = tt.ruangan_id
     WHERE ${conditions.join(' AND ')} ORDER BY r.nama, tt.nomor`,
    values
  );
  return result.rows.map(r => ({ ...serializeTempatTidur(r), terisi: false }));
}

export async function tetapkanKamar(kunjunganId: string, tempatTidurId: string, userId: string) {
  return transaction(async (client) => {
    // Pastikan kunjungan ada dan statusnya Menunggu Kamar
    const kunjungan = await client.query(
      `SELECT k.*, p.nama AS pasien_nama, p.rm, p.jenis_kelamin, p.tanggal_lahir,
              r.nama AS ruangan_nama, tt.nomor AS tt_nomor,
              d.diagnosis_utama, d.status_alergi, d.alergi, d.status_pantangan, d.pantangan, d.tekstur, d.kalori_manual
       FROM kunjungan k
       JOIN pasien_rs p ON p.id = k.pasien_rs_id
       JOIN tempat_tidur tt ON tt.id = $2
       JOIN ruangan r ON r.id = tt.ruangan_id
       LEFT JOIN diagnosis_pasien d ON d.kunjungan_id = k.id AND d.status = 'Final'
       WHERE k.id = $1 AND k.status = 'Menunggu Kamar' AND k.deleted_at IS NULL
       FOR UPDATE OF k`,
      [kunjunganId, tempatTidurId]
    );
    if (!kunjungan.rows.length) throw new NotFoundError('Kunjungan tidak ditemukan atau belum siap ditempatkan.');
    const kj = kunjungan.rows[0];
    if (!kj.diagnosis_utama) throw new ValidationError('Diagnosis belum final. Tidak bisa menempatkan kamar.');

    // Hitung kalori di server (F17)
    const usia = hitungUsia(kj.tanggal_lahir, new Date(kj.tanggal));
    const kalori = hitungKalori({ bb: Number(kj.bb), tb: Number(kj.tb), usia, jenis_kelamin: kj.jenis_kelamin, faktor_aktivitas: Number(kj.faktor_aktivitas) });
    if (kalori === null && !kj.kalori_manual) {
      throw new ValidationError('Kalori tidak bisa dihitung otomatis (usia < 18 atau di luar range). Isi kalori_manual terlebih dahulu.');
    }
    const kaloriAkhir = kalori ?? Number(kj.kalori_manual);

    // Pastikan tempat tidur kosong (database constraint juga, ini sebagai pesan yang lebih jelas)
    const cekTT = await client.query(
      'SELECT id FROM penempatan_kamar WHERE tempat_tidur_id = $1 AND selesai IS NULL FOR UPDATE',
      [tempatTidurId]
    );
    if (cekTT.rows.length) throw new ConflictError('Tempat tidur sudah terisi.');

    // Penempatan kamar
    await client.query(
      `INSERT INTO penempatan_kamar (kunjungan_id, tempat_tidur_id, ditempatkan_oleh)
       VALUES ($1, $2, $3)`,
      [kunjunganId, tempatTidurId, userId === 'demo-user' ? null : userId]
    );

    // Serah-terima ke NutriCare
    await serahkanKeNutricare(client, kj, kaloriAkhir, userId);

    // Update status kunjungan
    await client.query(
      `UPDATE kunjungan SET status = 'Dirawat' WHERE id = $1`,
      [kunjunganId]
    );

    return { kunjungan_id: kunjunganId, status: 'Dirawat', ruangan: kj.ruangan_nama, tempat_tidur: kj.tt_nomor };
  });
}

async function serahkanKeNutricare(client: any, kj: any, kalori: number, userId: string) {
  const ruangan = `${kj.ruangan_nama} - ${kj.tt_nomor}`;

  // Cek apakah RM sudah ada di pasien NutriCare
  const existing = await client.query(
    'SELECT id, deleted_at FROM pasien WHERE lower(rm) = lower($1)',
    [kj.rm]
  );

  let pasienId: string;

  if (!existing.rows.length) {
    // Kasus 1: pasien baru → INSERT
    const ins = await client.query(
      `INSERT INTO pasien (nama, rm, ruangan, diagnosis, usia, bb, tb, kalori, tekstur, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Aktif') RETURNING id`,
      [kj.pasien_nama, kj.rm, ruangan, kj.diagnosis_utama,
       hitungUsia(kj.tanggal_lahir, new Date(kj.tanggal)),
       Number(kj.bb), Number(kj.tb), kalori, kj.tekstur]
    );
    pasienId = ins.rows[0].id;
    await client.query(
      `INSERT INTO pantangan_alergi (pasien_id, alergi, pantangan)
       VALUES ($1,$2,$3)`,
      [pasienId,
       kj.status_alergi === 'Ada' && kj.alergi ? kj.alergi : '-',
       kj.status_pantangan === 'Ada' && kj.pantangan ? kj.pantangan : 'Tidak ada']
    );
  } else if (existing.rows[0].deleted_at !== null) {
    // Kasus 2: pasien pernah pulang → pulihkan (seperti readmitPasien)
    pasienId = existing.rows[0].id;
    await client.query(
      `UPDATE pasien SET nama=$2, ruangan=$3, diagnosis=$4, bb=$5, tb=$6, kalori=$7, tekstur=$8,
              status='Aktif', deleted_at=NULL, deleted_by=NULL, updated_at=now()
       WHERE id=$1`,
      [pasienId, kj.pasien_nama, ruangan, kj.diagnosis_utama,
       Number(kj.bb), Number(kj.tb), kalori, kj.tekstur]
    );
    // Ganti pantangan_alergi episode baru (jangan reuse lama)
    await client.query(
      'UPDATE pantangan_alergi SET deleted_at=now() WHERE pasien_id=$1 AND deleted_at IS NULL',
      [pasienId]
    );
    await client.query(
      `INSERT INTO pantangan_alergi (pasien_id, alergi, pantangan)
       VALUES ($1,$2,$3)`,
      [pasienId,
       kj.status_alergi === 'Ada' && kj.alergi ? kj.alergi : '-',
       kj.status_pantangan === 'Ada' && kj.pantangan ? kj.pantangan : 'Tidak ada']
    );
  } else {
    // Kasus 3: pasien masih aktif di NutriCare → tolak
    throw new ConflictError(`Pasien dengan RM ${kj.rm} sedang aktif dirawat di NutriCare.`);
  }

  // Audit log
  await client.query(
    `INSERT INTO audit_log (user_id, role, aksi, entitas, entitas_id, sesudah)
     VALUES ($1,'perawat','create','pasien',$2,$3)`,
    [userId === 'demo-user' ? null : userId, pasienId,
     JSON.stringify({ rm: kj.rm, nama: kj.pasien_nama, ruangan, kalori })]
  );

  // Notifikasi ahli gizi (bentuk detail sama persis dengan NutriCare)
  const ahliGizi = await client.query(
    "SELECT id FROM profiles WHERE role = 'ahli-gizi' AND aktif = true"
  );
  if (ahliGizi.rows.length) {
    const detail = {
      kind: 'pasien',
      ringkas: `${kj.pasien_nama} terdaftar sebagai pasien aktif di ${ruangan}.`,
      fields: [
        { label: 'Nama', value: kj.pasien_nama },
        { label: 'No. RM', value: kj.rm },
        { label: 'Ruangan', value: ruangan },
        { label: 'Diagnosis', value: kj.diagnosis_utama },
        { label: 'Tekstur', value: kj.tekstur },
        { label: 'Target kalori', value: `${kalori} kkal` },
      ],
    };
    for (const ag of ahliGizi.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, role, type, title, body, link, detail)
         VALUES ($1, 'ahli-gizi', 'info', $2, $3, $4, $5)`,
        [
          ag.id,
          'Pasien baru masuk dari Nadi',
          `${kj.pasien_nama} · ${ruangan} · ${kalori} kkal`,
          '/pages/ahli-gizi.html#pasien',
          detail,
        ]
      );
    }
  }
}

export async function getPasienDirawat() {
  const result = await pool.query(
    `SELECT k.*, p.nama AS pasien_nama, p.rm AS pasien_rm, p.jenis_kelamin, p.tanggal_lahir,
            r.nama AS ruangan_nama, tt.nomor AS tt_nomor, pk.mulai AS mulai_rawat,
            d.diagnosis_utama, d.tekstur
     FROM kunjungan k
     JOIN pasien_rs p ON p.id = k.pasien_rs_id
     JOIN penempatan_kamar pk ON pk.kunjungan_id = k.id AND pk.selesai IS NULL
     JOIN tempat_tidur tt ON tt.id = pk.tempat_tidur_id
     JOIN ruangan r ON r.id = tt.ruangan_id
     LEFT JOIN diagnosis_pasien d ON d.kunjungan_id = k.id
     WHERE k.status = 'Dirawat' AND k.deleted_at IS NULL
     ORDER BY pk.mulai DESC`
  );
  return result.rows.map((r: any) => ({
    id: r.id,
    kunjungan_id: r.id,
    pasien_rs_id: r.pasien_rs_id,
    pasien_nama: r.pasien_nama,
    pasien_rm: r.pasien_rm,
    rm: r.pasien_rm,
    jenis_kelamin: r.jenis_kelamin,
    tanggal_lahir: r.tanggal_lahir,
    ruangan_nama: r.ruangan_nama,
    tempat_tidur_nomor: r.tt_nomor,
    mulai_rawat: r.mulai_rawat,
    mulai: r.mulai_rawat,
    diagnosis_utama: r.diagnosis_utama,
    tekstur: r.tekstur,
    status: r.status,
  }));
}

export async function pulangkanPasien(kunjunganId: string, userId: string) {
  return transaction(async (client) => {
    const q = await client.query(
      `SELECT k.*, p.nama AS pasien_nama, p.rm,
              pk.id AS penempatan_id, pk.tempat_tidur_id,
              r.nama AS ruangan_nama, tt.nomor AS tt_nomor
       FROM kunjungan k
       JOIN pasien_rs p ON p.id = k.pasien_rs_id
       LEFT JOIN penempatan_kamar pk ON pk.kunjungan_id = k.id AND pk.selesai IS NULL
       LEFT JOIN tempat_tidur tt ON tt.id = pk.tempat_tidur_id
       LEFT JOIN ruangan r ON r.id = tt.ruangan_id
       WHERE k.id = $1 AND k.status = 'Dirawat' AND k.deleted_at IS NULL
       FOR UPDATE OF k`,
      [kunjunganId]
    );

    if (!q.rows.length) {
      throw new NotFoundError('Kunjungan tidak ditemukan atau pasien tidak sedang dirawat inap.');
    }
    const kj = q.rows[0];

    // 1. Bebaskan tempat tidur di penempatan_kamar
    if (kj.penempatan_id) {
      await client.query(
        `UPDATE penempatan_kamar SET selesai = now() WHERE id = $1`,
        [kj.penempatan_id]
      );
    }

    // 2. Update status kunjungan menjadi 'Pulang'
    await client.query(
      `UPDATE kunjungan SET status = 'Pulang', selesai_at = now() WHERE id = $1`,
      [kunjunganId]
    );

    // 3. Update status pasien di NutriCare menjadi pulang & soft delete
    await client.query(
      `UPDATE pasien SET status = 'Pulang', deleted_at = now(), deleted_by = $2, updated_at = now()
       WHERE lower(rm) = lower($1) AND deleted_at IS NULL`,
      [kj.rm, userId === 'demo-user' ? null : userId]
    );

    // 4. Audit log
    await client.query(
      `INSERT INTO audit_log (user_id, role, aksi, entitas, entitas_id, sesudah)
       VALUES ($1, 'perawat', 'update', 'kunjungan', $2, $3)`,
      [userId === 'demo-user' ? null : userId, kunjunganId,
       JSON.stringify({ status: 'Pulang', selesai_at: new Date().toISOString() })]
    );

    // 5. Notifikasi ke Ahli Gizi NutriCare
    const ahliGizi = await client.query(
      "SELECT id FROM profiles WHERE role = 'ahli-gizi' AND aktif = true"
    );
    for (const ag of ahliGizi.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, role, type, title, body, link, detail)
         VALUES ($1, 'ahli-gizi', 'info', $2, $3, $4, $5)`,
        [
          ag.id,
          'Pasien Pulang (Rawat Inap Selesai)',
          `${kj.pasien_nama} (${kj.rm}) telah dipulangkan dari ${kj.ruangan_nama || ''} ${kj.tt_nomor || ''}. Distribusi diet dihentikan.`,
          '/pages/ahli-gizi.html#pasien',
          {
            kind: 'pasien',
            ringkas: `${kj.pasien_nama} telah dipulangkan.`,
            fields: [
              { label: 'Nama', value: kj.pasien_nama },
              { label: 'No. RM', value: kj.rm },
              { label: 'Status', value: 'Pulang' },
            ],
          },
        ]
      );
    }

    return {
      kunjungan_id: kunjunganId,
      status: 'Pulang',
      pasien_nama: kj.pasien_nama,
      rm: kj.rm,
      tempat_tidur_dibebaskan: `${kj.ruangan_nama || ''} ${kj.tt_nomor || ''}`.trim() || null,
    };
  });
}
