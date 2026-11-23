import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

async function runMigrations() {
  const migrationsDir = path.resolve(__dirname, '../../../supabase/migrations');
  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

  console.log(`Menemukan ${files.length} file migrasi:`, files);

  for (const file of files) {
    const filePath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(filePath, 'utf-8');
    console.log(`Menjalankan migrasi: ${file}...`);
    try {
      await pool.query(sql);
      console.log(`✅ Sukses: ${file}`);
    } catch (err) {
      console.error(`❌ Gagal pada ${file}:`, err);
      process.exit(1);
    }
  }

  // Jalankan seed jika ada
  const seedPath = path.resolve(__dirname, '../../../supabase/seed.sql');
  if (fs.existsSync(seedPath)) {
    console.log('Menjalankan seed...');
    const seedSql = fs.readFileSync(seedPath, 'utf-8');
    try {
      await pool.query(seedSql);
      console.log('✅ Seed berhasil!');
    } catch (err: any) {
      console.warn('⚠️ Peringatan saat seed:', err?.message || err);
    }
  }

  await pool.end();
  console.log('Semua migrasi selesai!');
}

runMigrations().catch(console.error);
