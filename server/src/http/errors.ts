export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public code: string = 'ERROR',
    public field?: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string, field?: string) {
    super(422, message, 'VALIDATION', field);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Data tidak ditemukan.') {
    super(404, message, 'NOT_FOUND');
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Anda tidak memiliki izin untuk aksi ini.') {
    super(403, message, 'FORBIDDEN');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Autentikasi diperlukan.') {
    super(401, message, 'UNAUTHORIZED');
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, message, 'CONFLICT');
  }
}

const CONSTRAINT_MESSAGES: Record<string, { pesan: string; field?: string }> = {
  pasien_rs_jenis_kelamin_check: { field: 'jenis_kelamin', pesan: 'Jenis kelamin harus L atau P.' },
  kunjungan_status_check: { field: 'status', pesan: 'Status kunjungan tidak valid.' },
  kunjungan_jenis_rawat_check: { field: 'jenis_rawat', pesan: 'Jenis rawat harus Jalan atau Inap.' },
  kunjungan_faktor_aktivitas_check: { field: 'faktor_aktivitas', pesan: 'Faktor aktivitas harus salah satu: 1.2, 1.375, 1.55, 1.725, atau 1.9.' },
  diagnosis_pasien_status_alergi_check: { field: 'status_alergi', pesan: 'Status alergi harus: Ada, Tidak ada, atau Belum diketahui.' },
  diagnosis_pasien_status_pantangan_check: { field: 'status_pantangan', pesan: 'Status pantangan harus: Ada atau Tidak ada.' },
  diagnosis_pasien_tekstur_check: { field: 'tekstur', pesan: 'Tekstur harus: Biasa, Lunak, Bubur, atau Cair.' },
  diagnosis_pasien_status_check: { field: 'status', pesan: 'Status diagnosis harus Draf atau Final.' },
  rekam_medis_status_check: { field: 'status', pesan: 'Status rekam medis harus Draf atau Final.' },
  jadwal_dokter_hari_check: { field: 'hari', pesan: 'Hari harus antara 1 (Senin) sampai 7 (Minggu).' },
  jadwal_dokter_durasi_check: { field: 'durasi_slot_menit', pesan: 'Durasi slot harus antara 10 sampai 120 menit.' },
  ruangan_kelas_check: { field: 'kelas', pesan: 'Kelas ruangan tidak valid.' },
};

export function formatError(error: unknown) {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: {
        message: error.message,
        code: error.code,
        ...(error.field && { field: error.field }),
      },
    };
  }

  if (typeof error === 'object' && error !== null && 'code' in error) {
    const pgError = error as any;

    if (pgError.code === '23505') {
      return { statusCode: 422, body: { message: 'Data sudah ada.', code: 'VALIDATION' } };
    }
    if (pgError.code === '23503') {
      return { statusCode: 422, body: { message: 'Data terkait tidak ditemukan.', code: 'VALIDATION' } };
    }
    if (pgError.code === '23502') {
      return {
        statusCode: 422,
        body: {
          message: pgError.column ? `Field wajib belum diisi: ${pgError.column}.` : 'Ada field wajib yang belum diisi.',
          code: 'VALIDATION',
        },
      };
    }
    if (pgError.code === '22P02') {
      return { statusCode: 422, body: { message: 'Format data tidak valid.', code: 'VALIDATION' } };
    }
    if (pgError.code === '23514') {
      const aturan = CONSTRAINT_MESSAGES[String(pgError.constraint || '')];
      return {
        statusCode: 422,
        body: {
          message: aturan ? aturan.pesan : 'Nilai tidak diizinkan untuk kolom ini.',
          code: 'VALIDATION',
          ...(aturan?.field && { field: aturan.field }),
        },
      };
    }

    // Koneksi database penuh / terputus
    const kode = String(pgError.code || '');
    const pesan = String(pgError.message || '');
    const dbSibuk =
      ['XX000', '53300', '57P01', '08006', '08003'].includes(kode) ||
      /EMAXCONNSESSION|max clients|too many clients|Connection terminated|timeout expired/i.test(pesan);
    if (dbSibuk) {
      console.warn('Koneksi database penuh/terputus:', pesan.slice(0, 120));
      return {
        statusCode: 503,
        body: { message: 'Server sedang sibuk. Coba lagi beberapa detik lagi.', code: 'DB_UNAVAILABLE' },
      };
    }
  }

  console.error('Unhandled error:', error);
  return { statusCode: 500, body: { message: 'Terjadi kesalahan server.', code: 'INTERNAL_ERROR' } };
}
