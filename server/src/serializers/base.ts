// Serializer dasar
export const serializeId = (v: unknown) => String(v);
export const serializeNumber = (v: unknown) => v === null || v === undefined ? null : Number(v);
export const serializeDate = (v: unknown) => {
  if (!v) return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = v instanceof Date ? v : new Date(String(v));
  if (isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};
export const serializeTime = (v: unknown) => v ? String(v).substring(0, 5) : null;
