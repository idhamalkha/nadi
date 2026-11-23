import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const supabaseAdmin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

async function check() {
  const res = await pool.query("SELECT id, role, nama, username FROM profiles WHERE role IN ('perawat', 'dokter')");
  console.log('Profil Dokter & Perawat di DB:', res.rows);

  const dokter = res.rows.find(r => r.role === 'dokter');
  if (!dokter) {
    console.log('Belum ada akun dokter, membuat auth user & profil dokter...');
    const email = 'dokter@nadi.internal';
    const password = 'dokter123';

    // Buat auth user di Supabase
    let authUserId: string;
    const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: 'dokter', nama: 'dr. Budi Setiawan, Sp.PD' },
    });

    if (createError) {
      if (createError.message.includes('already exists') || (createError as any).status === 422) {
        // Ambil user yang ada
        const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
        const existing = listData.users.find(u => u.email === email);
        if (!existing) throw createError;
        authUserId = existing.id;
      } else {
        throw createError;
      }
    } else {
      authUserId = createData.user.id;
    }

    // Buat profil di profiles
    await pool.query(`
      INSERT INTO profiles (id, role, nama, username, aktif)
      VALUES ($1, 'dokter', 'dr. Budi Setiawan, Sp.PD', 'dokter', true)
      ON CONFLICT (id) DO UPDATE SET role = 'dokter', nama = 'dr. Budi Setiawan, Sp.PD', aktif = true;
    `, [authUserId]);

    console.log('Dokter demo dibuat dengan user ID:', authUserId);

    // Tambah profil_dokter dan jadwal_dokter
    await pool.query(`
      INSERT INTO profil_dokter (user_id, spesialisasi) VALUES ($1, 'Penyakit Dalam')
      ON CONFLICT (user_id) DO NOTHING;
    `, [authUserId]);

    // Jadwal dokter: Setiap hari (1-7), 08:00 - 16:00, durasi slot 30 menit
    for (let hari = 1; hari <= 7; hari++) {
      await pool.query(`
        INSERT INTO jadwal_dokter (dokter_id, hari, jam_mulai, jam_selesai, durasi_slot_menit)
        VALUES ($1, $2, '08:00', '16:00', 30)
        ON CONFLICT DO NOTHING;
      `, [authUserId, hari]);
    }
    console.log('Jadwal praktik dokter demo berhasil dibuat (Senin-Minggu, 08:00 - 16:00)!');
  }

  await pool.end();
}

check().catch(console.error);
