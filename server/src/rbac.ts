// RBAC Nadi — perawat dan dokter
// Peran ini bersifat eksklusif: NutriCare menolak perawat/dokter, Nadi menolak peran NutriCare.

import { ForbiddenError } from './http/errors.js';

export type Role = 'perawat' | 'dokter';
export type Resource =
  | 'pasien_rs'
  | 'kunjungan'
  | 'diagnosis'
  | 'rekam_medis'
  | 'kamar'
  | 'jadwal_dokter'
  | 'laporan_kondisi';
export type Permission = 'create' | 'read' | 'update' | 'delete' | 'action';

const permissions: Record<Role, Record<Resource, Permission[]>> = {
  perawat: {
    pasien_rs: ['create', 'read', 'update'],      // ubah selama status Terdaftar
    kunjungan: ['create', 'read', 'delete'],       // daftar, batal, lihat antrean
    diagnosis: ['read'],                           // lihat saja (hanya final)
    rekam_medis: [],
    kamar: ['create', 'read', 'update'],           // tetapkan kamar & pulangkan pasien
    jadwal_dokter: ['read'],                       // lihat jadwal untuk booking
    laporan_kondisi: ['create', 'read', 'update', 'delete'],
  },
  dokter: {
    pasien_rs: ['read'],                           // lihat saja
    kunjungan: ['read', 'action'],                 // lihat antrean sendiri, mulai/selesaikan sesi
    diagnosis: ['create', 'read', 'update'],       // draf, final, revisi
    rekam_medis: ['create', 'read', 'update'],     // draf, final
    kamar: ['read'],
    jadwal_dokter: ['read'],
    laporan_kondisi: ['read'],
  },
};

export function checkPermission(role: Role, resource: Resource, permission: Permission): boolean {
  return permissions[role]?.[resource]?.includes(permission) ?? false;
}

export function requirePermission(role: Role, resource: Resource, permission: Permission) {
  if (!checkPermission(role, resource, permission)) {
    throw new ForbiddenError('Anda tidak memiliki izin untuk aksi ini.');
  }
}
