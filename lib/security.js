import crypto from 'node:crypto';

// ---- Contraseñas (scrypt, con sal única por cuenta) ----
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 64, SCRYPT);
  return 'scrypt$' + salt.toString('hex') + '$' + key.toString('hex');
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false;
  const [, saltHex, keyHex] = stored.split('$');
  const key = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64, SCRYPT);
  const expected = Buffer.from(keyHex, 'hex');
  return expected.length === key.length && crypto.timingSafeEqual(expected, key);
}

// Para comparar códigos sin filtrar información por el tiempo de respuesta
export function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function newToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ---- Límite de intentos (contra fuerza bruta) ----
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.count++;
  if (buckets.size > 20000) {
    for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  }
  return b.count <= max;
}

// ---- Archivos: solo se aceptan si su contenido real es imagen o PDF ----
export function sniffFile(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length > 5 && buf.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

export function decodeUpload(obj, { allowPdf, maxBytes }) {
  if (!obj || typeof obj.data !== 'string') return { error: 'Archivo faltante' };
  const b64 = obj.data.replace(/^data:[^;]+;base64,/, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) return { error: 'Archivo dañado' };
  const buf = Buffer.from(b64, 'base64');
  if (buf.length === 0) return { error: 'Archivo vacío' };
  if (buf.length > maxBytes) return { error: 'El archivo es muy grande' };
  const mime = sniffFile(buf);
  if (!mime || (mime === 'application/pdf' && !allowPdf)) {
    return { error: allowPdf ? 'Solo se aceptan imágenes (JPG, PNG, WEBP) o PDF' : 'Solo se aceptan imágenes JPG, PNG o WEBP' };
  }
  return { buf, mime };
}

// ---- Limpieza de textos ----
export function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  // quita caracteres de control (deja saltos de línea)
  return v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
}

export function cleanEmail(v) {
  const e = cleanText(v, 120).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}
