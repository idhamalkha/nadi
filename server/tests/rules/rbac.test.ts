import { describe, it, expect } from 'vitest';
import { checkPermission, requirePermission } from '../../src/rbac.js';
import { ForbiddenError } from '../../src/http/errors.js';

describe('RBAC Nadi', () => {
  it('dokter bisa baca pasien_rs', () => {
    expect(checkPermission('dokter', 'pasien_rs', 'read')).toBe(true);
  });
  it('dokter tidak bisa buat pasien_rs', () => {
    expect(checkPermission('dokter', 'pasien_rs', 'create')).toBe(false);
  });
  it('perawat bisa buat pasien_rs', () => {
    expect(checkPermission('perawat', 'pasien_rs', 'create')).toBe(true);
  });
  it('perawat tidak bisa baca rekam_medis', () => {
    expect(checkPermission('perawat', 'rekam_medis', 'read')).toBe(false);
  });
  it('dokter bisa buat dan update diagnosis', () => {
    expect(checkPermission('dokter', 'diagnosis', 'create')).toBe(true);
    expect(checkPermission('dokter', 'diagnosis', 'update')).toBe(true);
  });
  it('perawat hanya bisa baca diagnosis', () => {
    expect(checkPermission('perawat', 'diagnosis', 'read')).toBe(true);
    expect(checkPermission('perawat', 'diagnosis', 'update')).toBe(false);
  });
  it('perawat bisa tetapkan kamar', () => {
    expect(checkPermission('perawat', 'kamar', 'create')).toBe(true);
  });
  it('dokter tidak bisa tetapkan kamar', () => {
    expect(checkPermission('dokter', 'kamar', 'create')).toBe(false);
  });
  it('requirePermission melempar ForbiddenError', () => {
    expect(() => requirePermission('dokter', 'pasien_rs', 'create')).toThrow(ForbiddenError);
  });
});
