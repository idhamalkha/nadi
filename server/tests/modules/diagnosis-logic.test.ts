import { describe, it, expect } from 'vitest';

function validasiSyaratFinal(input: {
  diagnosis_utama?: string | null;
  status_alergi?: string | null;
  alergi?: string | null;
  status_pantangan?: string | null;
  pantangan?: string | null;
  tekstur?: string | null;
}): { valid: boolean; error?: string } {
  if (!input.diagnosis_utama?.trim()) {
    return { valid: false, error: 'Diagnosis utama wajib diisi sebelum final.' };
  }
  if (!input.status_alergi || input.status_alergi === 'Belum diketahui') {
    return { valid: false, error: 'Status alergi harus "Ada" atau "Tidak ada", tidak boleh "Belum diketahui".' };
  }
  if (input.status_alergi === 'Ada' && !input.alergi?.trim()) {
    return { valid: false, error: 'Rincian alergi wajib diisi bila status alergi "Ada".' };
  }
  if (input.status_pantangan === 'Ada' && !input.pantangan?.trim()) {
    return { valid: false, error: 'Rincian pantangan wajib diisi bila status pantangan "Ada".' };
  }
  if (!input.tekstur) {
    return { valid: false, error: 'Tekstur makanan wajib dipilih sebelum final.' };
  }
  return { valid: true };
}

describe('F11: Validasi 5 Syarat Diagnosis Final', () => {
  it('semua lengkap → valid', () => {
    const res = validasiSyaratFinal({
      diagnosis_utama: 'Demam Tifoid',
      status_alergi: 'Tidak ada',
      status_pantangan: 'Tidak ada',
      tekstur: 'Lunak',
    });
    expect(res.valid).toBe(true);
  });

  it('diagnosis utama kosong → gagal', () => {
    const res = validasiSyaratFinal({
      diagnosis_utama: '',
      status_alergi: 'Tidak ada',
      status_pantangan: 'Tidak ada',
      tekstur: 'Lunak',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/Diagnosis utama wajib/);
  });

  it('status alergi Belum diketahui → gagal (tidak boleh final)', () => {
    const res = validasiSyaratFinal({
      diagnosis_utama: 'Gastritis',
      status_alergi: 'Belum diketahui',
      status_pantangan: 'Tidak ada',
      tekstur: 'Biasa',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/Belum diketahui/);
  });

  it('status alergi Ada tapi rincian kosong → gagal', () => {
    const res = validasiSyaratFinal({
      diagnosis_utama: 'Gastritis',
      status_alergi: 'Ada',
      alergi: '',
      status_pantangan: 'Tidak ada',
      tekstur: 'Biasa',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/Rincian alergi/);
  });

  it('status pantangan Ada tapi rincian kosong → gagal', () => {
    const res = validasiSyaratFinal({
      diagnosis_utama: 'Gastritis',
      status_alergi: 'Tidak ada',
      status_pantangan: 'Ada',
      pantangan: '   ',
      tekstur: 'Biasa',
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/Rincian pantangan/);
  });

  it('tekstur kosong → gagal', () => {
    const res = validasiSyaratFinal({
      diagnosis_utama: 'Gastritis',
      status_alergi: 'Tidak ada',
      status_pantangan: 'Tidak ada',
      tekstur: null,
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/Tekstur/);
  });
});

describe('KT-D: Format Nomor Rekam Medis', () => {
  it('format RS-YYYY-NNNNNN valid regex', () => {
    const regex = /^RS-\d{4}-\d{6}$/;
    expect(regex.test('RS-2026-000001')).toBe(true);
    expect(regex.test('RS-2026-999999')).toBe(true);
    expect(regex.test('NC-001')).toBe(false);
    expect(regex.test('RS-26-0001')).toBe(false);
  });
});
