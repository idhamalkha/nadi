// Rumus Mifflin-St Jeor × faktor aktivitas (sama dengan NutriCare di browser, tapi kini di server)
// Jenis kelamin: 'L' (laki) atau 'P' (perempuan)
export function hitungKalori(params: {
  bb: number;
  tb: number;
  usia: number;
  jenis_kelamin: 'L' | 'P';
  faktor_aktivitas: number;
}): number | null {
  const { bb, tb, usia, jenis_kelamin, faktor_aktivitas } = params;
  if (usia < 18) return null; // kalori manual untuk anak
  const bmr = 10 * bb + 6.25 * tb - 5 * usia + (jenis_kelamin === 'L' ? 5 : -161);
  const kalori = Math.round(bmr * faktor_aktivitas);
  if (kalori < 500 || kalori > 5000) return null; // di luar range, butuh kalori manual
  return kalori;
}

// Hitung usia dari tanggal lahir pada tanggal tertentu
export function hitungUsia(tanggalLahir: string, padaTanggal: Date = new Date()): number {
  const lahir = new Date(tanggalLahir);
  let usia = padaTanggal.getFullYear() - lahir.getFullYear();
  const bulan = padaTanggal.getMonth() - lahir.getMonth();
  if (bulan < 0 || (bulan === 0 && padaTanggal.getDate() < lahir.getDate())) usia--;
  return usia;
}
