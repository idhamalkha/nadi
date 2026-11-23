import { describe, it, expect } from 'vitest';
import { hitungKalori, hitungUsia } from '../../src/rules/kalori.js';

describe('hitungUsia', () => {
  it('hitung usia tepat', () => {
    expect(hitungUsia('2000-06-15', new Date('2026-06-15'))).toBe(26);
    expect(hitungUsia('2000-06-15', new Date('2026-06-14'))).toBe(25); // belum ulang tahun
  });
});

describe('hitungKalori', () => {
  it('laki-laki dewasa normal', () => {
    // 10*70 + 6.25*170 - 5*30 + 5 = 700+1062.5-150+5 = 1617.5; × 1.2 = 1941
    const k = hitungKalori({ bb: 70, tb: 170, usia: 30, jenis_kelamin: 'L', faktor_aktivitas: 1.2 });
    expect(k).toBe(1941);
  });

  it('perempuan dewasa normal', () => {
    // 10*55 + 6.25*160 - 5*25 - 161 = 550+1000-125-161 = 1264; × 1.375 = 1738
    const k = hitungKalori({ bb: 55, tb: 160, usia: 25, jenis_kelamin: 'P', faktor_aktivitas: 1.375 });
    expect(k).toBe(1738);
  });

  it('usia < 18 → null (kalori manual)', () => {
    expect(hitungKalori({ bb: 40, tb: 150, usia: 15, jenis_kelamin: 'L', faktor_aktivitas: 1.2 })).toBeNull();
  });

  it('hasil di luar 500-5000 → null', () => {
    // Nilai sangat kecil (kalori < 500)
    expect(hitungKalori({ bb: 20, tb: 100, usia: 80, jenis_kelamin: 'P', faktor_aktivitas: 1.2 })).toBeNull();
  });
});
