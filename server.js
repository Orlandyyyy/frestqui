// Frestqui — servidor de la tienda y del panel (proyecto aparte, con su propia base de datos)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, newId } from './lib/db.js';
import { hashPassword, verifyPassword, safeEqual, newToken, tokenHash, rateLimit, decodeUpload, cleanText } from './lib/security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
const SETUP_CODE = process.env.SETUP_CODE || '';
const PROD = process.env.NODE_ENV === 'production';
const SESSION_DAYS = 14;
const MAX_BODY = 12 * 1024 * 1024;
const COOKIE = 'fq_sesion';

const ESTADOS = ['nuevo', 'prep', 'listo', 'entregado', 'cancelado'];
const BANCOS = ['', 'Banreservas', 'Banco Popular', 'BHD', 'Scotiabank', 'Banco Santa Cruz', 'Banco Caribe', 'Banesco', 'APAP', 'Asociación Cibao', 'Otro'];

const AJUSTES_BASE = {
  id: 'main',
  abierta: true,
  tienda: { desc: '', instagram: 'frestquii', whatsapp: '', direccion: '', horario: '', aviso: '' },
  pagos: {
    efectivo: { on: true, nota: 'Pagas al recibir o al recoger.' },
    transferencia: { on: false, banco: '', tipo: 'Ahorros', cuenta: '', titular: '', comprobante: true },
    tarjeta: { on: false, nota: 'Llevamos datáfono.' }
  },
  entrega: { recoger: true, delivery: true, costo: 0, minimo: 0, tiempo: '', zonas: '' }
};

const db = await openDb();

// ---------------- utilidades ----------------
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new HttpError(status, message); };

function cabeceras(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "script-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; '));
  if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function leerBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new HttpError(413, 'Los archivos son muy grandes')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(v && typeof v === 'object' ? v : {}); }
      catch { reject(new HttpError(400, 'Datos inválidos')); }
    });
    req.on('error', reject);
  });
}

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const ip = (req) => { const f = req.headers['x-forwarded-for']; return (typeof f === 'string' && f.split(',')[0].trim()) || req.socket.remoteAddress || '?'; };
const num = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const bool = (v) => v === true;
const soloDigitos = (v, max) => String(v || '').replace(/\D/g, '').slice(0, max);

async function ajustes() {
  const s = await db.get('settings', 'main');
  const b = structuredClone(AJUSTES_BASE);
  if (!s) { await db.put('settings', b); return b; }
  return {
    ...b, ...s,
    tienda: { ...b.tienda, ...(s.tienda || {}) },
    pagos: {
      efectivo: { ...b.pagos.efectivo, ...(s.pagos?.efectivo || {}) },
      transferencia: { ...b.pagos.transferencia, ...(s.pagos?.transferencia || {}) },
      tarjeta: { ...b.pagos.tarjeta, ...(s.pagos?.tarjeta || {}) }
    },
    entrega: { ...b.entrega, ...(s.entrega || {}) }
  };
}

// ---------------- sesiones ----------------
async function usuarioActual(req) {
  const token = cookies(req)[COOKIE];
  if (!token || token.length > 100) return null;
  const s = await db.get('sessions', tokenHash(token));
  if (!s) return null;
  if (s.expires < Date.now()) { await db.del('sessions', s.id); return null; }
  const u = await db.get('users', s.userId);
  return u && u.activo !== false ? u : null;
}
async function abrirSesion(res, u) {
  const token = newToken();
  await db.put('sessions', { id: tokenHash(token), userId: u.id, expires: Date.now() + SESSION_DAYS * 864e5 });
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}${PROD ? '; Secure' : ''}`);
}
async function cerrarSesiones(userId) { for (const s of await db.all('sessions')) if (s.userId === userId) await db.del('sessions', s.id); }
async function pedirUsuario(req) { const u = await usuarioActual(req); if (!u) fail(401, 'Inicia sesión para continuar'); return u; }
async function pedirDueno(req) { const u = await pedirUsuario(req); if (u.rol !== 'dueno') fail(403, 'Solo el dueño puede hacer esto'); return u; }
const usuarioPublico = (u) => u && { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol, creado: u.creado };
function claveValida(p) { if (typeof p !== 'string' || p.length < 8 || p.length > 200) fail(400, 'La contraseña debe tener al menos 8 caracteres'); return p; }
const limpiarUsuario = (v) => cleanText(v, 40).toLowerCase().replace(/[^a-z0-9._-]/g, '');

// ---------------- formas públicas ----------------
const imgUrl = (id) => (id ? '/img/' + id : '');
function productoPublico(p) {
  return { id: p.id, n: p.n, d: p.d, cat: p.cat, tams: p.tams, nuevo: !!p.nuevo, agotado: !!p.agotado, img: imgUrl(p.img), orden: p.orden || 0 };
}
function ajustesPublicos(s) {
  const t = s.pagos.transferencia;
  return {
    abierta: s.abierta,
    tienda: s.tienda,
    entrega: s.entrega,
    pagos: {
      efectivo: s.pagos.efectivo.on ? { nota: s.pagos.efectivo.nota } : null,
      transferencia: t.on ? { banco: t.banco, tipo: t.tipo, cuenta: t.cuenta, titular: t.titular, comprobante: t.comprobante } : null,
      tarjeta: s.pagos.tarjeta.on ? { nota: s.pagos.tarjeta.nota } : null
    }
  };
}
const ordenar = (a, b) => (a.orden || 0) - (b.orden || 0) || (a.creado || 0) - (b.creado || 0);
async function categorias() { return (await db.all('categories')).sort(ordenar); }

// ---------------- rutas ----------------
const rutas = [];
function ruta(method, pattern, handler) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([A-Za-z0-9_-]+)'; }) + '$');
  rutas.push({ method, re, keys, handler });
}

ruta('GET', '/api/health', async () => ({ ok: true }));

// --- Tienda pública ---
ruta('GET', '/api/tienda', async () => {
  const s = await ajustes();
  const cats = await categorias();
  const prods = (await db.all('products')).filter((p) => p.visible !== false).sort(ordenar).map(productoPublico);
  return { ajustes: ajustesPublicos(s), cats: cats.map((c) => ({ id: c.id, n: c.n, e: c.e })), prods };
});

ruta('POST', '/api/pedidos', async (req, res, p, b) => {
  if (!rateLimit('pedido:' + ip(req), 8, 15 * 60 * 1000)) fail(429, 'Has hecho muchos pedidos seguidos. Espera unos minutos.');
  const s = await ajustes();
  if (!s.abierta) fail(409, 'La tienda está cerrada en este momento. Intenta más tarde.');
  const cliente = cleanText(b.cliente, 60);
  const tel = soloDigitos(b.tel, 15);
  if (!cliente) fail(400, 'Escribe tu nombre');
  if (tel.length < 10) fail(400, 'Escribe un teléfono válido (10 dígitos)');
  const entrega = b.entrega === 'delivery' ? 'delivery' : 'recoger';
  if (entrega === 'delivery' && !s.entrega.delivery) fail(400, 'Ahora mismo no hay delivery');
  if (entrega === 'recoger' && !s.entrega.recoger) fail(400, 'Ahora mismo solo hay delivery');
  const dir = entrega === 'delivery' ? cleanText(b.dir, 200) : '';
  if (entrega === 'delivery' && dir.length < 6) fail(400, 'Escribe la dirección para el delivery');
  const pago = ['efectivo', 'transferencia', 'tarjeta'].includes(b.pago) ? b.pago : '';
  if (!pago || !s.pagos[pago].on) fail(400, 'Elige una forma de pago válida');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 40) fail(400, 'Tu pedido está vacío');

  const prods = new Map((await db.all('products')).map((x) => [x.id, x]));
  const items = [];
  for (const it of b.items) {
    const pr = prods.get(String(it.id || ''));
    const j = num(it.j, 0, 20), c = num(it.c, 1, 50);
    if (!pr || pr.visible === false || j === null || c === null || !pr.tams[j]) fail(400, 'Un producto de tu pedido ya no está disponible. Revisa el carrito.');
    if (pr.agotado) fail(400, `"${pr.n}" se agotó. Quítalo del carrito para seguir.`);
    items.push({ id: pr.id, n: pr.n, t: pr.tams[j][0], p: pr.tams[j][1], c });
  }
  const subtotal = items.reduce((a, i) => a + i.p * i.c, 0);
  const envio = entrega === 'delivery' ? (s.entrega.costo || 0) : 0;
  if (entrega === 'delivery' && s.entrega.minimo && subtotal < s.entrega.minimo) fail(400, `El pedido mínimo para delivery es RD$ ${s.entrega.minimo}`);

  let comp = null;
  if (pago === 'transferencia' && b.comprobante) {
    const up = decodeUpload(b.comprobante, { allowPdf: true, maxBytes: 6 * 1024 * 1024 });
    if (up.error) fail(400, up.error);
    comp = newId();
    await db.putFile(comp, { kind: 'comprobante', mime: up.buf && up.mime, creado: Date.now() }, up.buf);
  }
  if (pago === 'transferencia' && s.pagos.transferencia.comprobante && !comp) fail(400, 'Sube la foto del comprobante de la transferencia');

  const numero = await db.counter('pedido', 1000);
  const token = newToken().slice(0, 24);
  const ped = {
    id: newId(), numero, token, f: Date.now(), cliente, tel, entrega, dir, pago, pagado: false, comp,
    nota: cleanText(b.nota, 300), items, subtotal, envio, total: subtotal + envio, est: 'nuevo', historial: [{ est: 'nuevo', f: Date.now() }]
  };
  await db.put('orders', ped);
  return { id: ped.id, numero, token };
});

ruta('GET', '/api/pedido/:id', async (req, res, p) => {
  const url = new URL(req.url, 'http://x');
  const ped = await db.get('orders', p.id);
  if (!ped || !safeEqual(url.searchParams.get('t') || '', ped.token)) fail(404, 'Pedido no encontrado');
  return { numero: ped.numero, est: ped.est, total: ped.total, entrega: ped.entrega, pagado: ped.pagado, items: ped.items.map((i) => ({ n: i.n, t: i.t, c: i.c })), f: ped.f };
});

// --- Sesión ---
ruta('GET', '/api/auth/estado', async (req) => {
  const users = await db.all('users');
  return { hayDueno: users.some((u) => u.rol === 'dueno'), usuario: usuarioPublico(await usuarioActual(req)) };
});

ruta('POST', '/api/auth/instalar', async (req, res, p, b) => {
  if (!rateLimit('setup:' + ip(req), 6, 15 * 60 * 1000)) fail(429, 'Demasiados intentos. Espera 15 minutos.');
  if ((await db.all('users')).some((u) => u.rol === 'dueno')) fail(403, 'La cuenta del dueño ya existe.');
  if (!SETUP_CODE) fail(503, 'Falta el código de instalación (SETUP_CODE) en el servidor.');
  if (!safeEqual(String(b.codigo || ''), SETUP_CODE)) fail(403, 'Código de instalación incorrecto');
  const nombre = cleanText(b.nombre, 60), usuario = limpiarUsuario(b.usuario);
  if (!nombre || usuario.length < 3) fail(400, 'Escribe tu nombre y un usuario (mínimo 3 letras)');
  const u = { id: newId(), nombre, usuario, rol: 'dueno', clave: hashPassword(claveValida(b.clave)), creado: Date.now() };
  await db.put('users', u);
  await abrirSesion(res, u);
  return { usuario: usuarioPublico(u) };
});

ruta('POST', '/api/auth/entrar', async (req, res, p, b) => {
  const usuario = limpiarUsuario(b.usuario);
  if (!rateLimit('login:' + ip(req), 10, 15 * 60 * 1000) || !rateLimit('login:' + usuario, 8, 15 * 60 * 1000)) fail(429, 'Demasiados intentos. Espera 15 minutos.');
  const u = (await db.all('users')).find((x) => x.usuario === usuario);
  if (!u || !verifyPassword(String(b.clave || ''), u.clave)) fail(401, 'Usuario o contraseña incorrectos');
  if (u.activo === false) fail(403, 'Tu cuenta está desactivada');
  await abrirSesion(res, u);
  return { usuario: usuarioPublico(u) };
});

ruta('POST', '/api/auth/salir', async (req, res) => {
  const token = cookies(req)[COOKIE];
  if (token) await db.del('sessions', tokenHash(token));
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${PROD ? '; Secure' : ''}`);
  return { ok: true };
});

ruta('POST', '/api/admin/clave', async (req, res, p, b) => {
  const u = await pedirUsuario(req);
  if (!verifyPassword(String(b.actual || ''), u.clave)) fail(400, 'La contraseña actual no es correcta');
  u.clave = hashPassword(claveValida(b.nueva));
  await db.put('users', u);
  return { ok: true };
});

// --- Panel: todo de una vez ---
ruta('GET', '/api/admin/todo', async (req) => {
  const u = await pedirUsuario(req);
  const s = await ajustes();
  const pedidos = (await db.all('orders')).sort((a, b) => a.f - b.f).slice(-800).map(({ token, ...x }) => x);
  const prods = (await db.all('products')).sort(ordenar).map((x) => ({ ...x, img: imgUrl(x.img) }));
  return {
    yo: usuarioPublico(u), ajustes: s, cats: await categorias(), prods, pedidos,
    usuarios: u.rol === 'dueno' ? (await db.all('users')).map(usuarioPublico) : []
  };
});

ruta('GET', '/api/admin/nuevos', async (req) => {
  await pedirUsuario(req);
  const url = new URL(req.url, 'http://x');
  const desde = Number(url.searchParams.get('desde')) || 0;
  return { pedidos: (await db.all('orders')).filter((x) => x.f > desde).sort((a, b) => a.f - b.f).map(({ token, ...x }) => x) };
});

// --- Categorías ---
const EMOJIS = /^[\p{Extended_Pictographic}‍️]{1,8}$/u;
ruta('POST', '/api/admin/categorias', async (req, res, p, b) => {
  await pedirDueno(req);
  const n = cleanText(b.n, 40); if (!n) fail(400, 'Escribe el nombre');
  const cats = await categorias();
  if (cats.length >= 40) fail(400, 'Máximo 40 categorías');
  const c = { id: newId(), n, e: EMOJIS.test(b.e || '') ? b.e : '🍓', orden: cats.length, creado: Date.now() };
  await db.put('categories', c); return c;
});
ruta('PUT', '/api/admin/categorias/:id', async (req, res, p, b) => {
  await pedirDueno(req);
  const c = await db.get('categories', p.id); if (!c) fail(404, 'No existe');
  const n = cleanText(b.n, 40); if (n) c.n = n;
  if (EMOJIS.test(b.e || '')) c.e = b.e;
  await db.put('categories', c); return c;
});
ruta('POST', '/api/admin/categorias-orden', async (req, res, p, b) => {
  await pedirDueno(req);
  if (!Array.isArray(b.ids)) fail(400, 'Datos inválidos');
  for (const [i, id] of b.ids.entries()) { const c = await db.get('categories', String(id)); if (c) { c.orden = i; await db.put('categories', c); } }
  return { ok: true };
});
ruta('DELETE', '/api/admin/categorias/:id', async (req, res, p) => {
  await pedirDueno(req);
  if ((await db.all('products')).some((x) => x.cat === p.id)) fail(400, 'Mueve o borra primero los productos de esta categoría');
  await db.del('categories', p.id); return { ok: true };
});

// --- Productos ---
async function datosProducto(b, previo) {
  const n = cleanText(b.n, 70); if (!n) fail(400, 'Ponle un nombre al producto');
  const cat = String(b.cat || '');
  if (!(await db.get('categories', cat))) fail(400, 'Elige una categoría');
  const tams = (Array.isArray(b.tams) ? b.tams : []).slice(0, 8)
    .map((t) => [cleanText(t?.[0], 30), num(t?.[1], 0, 1000000)]).filter((t) => t[0] && t[1] !== null);
  if (!tams.length) fail(400, 'Pon al menos un tamaño con su precio');
  const o = { n, d: cleanText(b.d, 400), cat, tams, nuevo: bool(b.nuevo), agotado: bool(b.agotado), visible: b.visible !== false };
  if (b.imagen) {
    const up = decodeUpload(b.imagen, { allowPdf: false, maxBytes: 4 * 1024 * 1024 });
    if (up.error) fail(400, up.error);
    const id = newId();
    await db.putFile(id, { kind: 'producto', mime: up.mime, creado: Date.now() }, up.buf);
    if (previo?.img) await db.delFile(previo.img);
    o.img = id;
  } else if (b.quitarImagen && previo?.img) { await db.delFile(previo.img); o.img = null; }
  return o;
}
ruta('POST', '/api/admin/productos', async (req, res, p, b) => {
  await pedirDueno(req);
  const prods = await db.all('products');
  if (prods.length >= 300) fail(400, 'Máximo 300 productos');
  const x = { id: newId(), creado: Date.now(), orden: prods.length, img: null, ...(await datosProducto(b, null)) };
  await db.put('products', x); return { ...x, img: imgUrl(x.img) };
});
ruta('PUT', '/api/admin/productos/:id', async (req, res, p, b) => {
  await pedirDueno(req);
  const x = await db.get('products', p.id); if (!x) fail(404, 'No existe');
  Object.assign(x, await datosProducto(b, x));
  await db.put('products', x); return { ...x, img: imgUrl(x.img) };
});
ruta('PATCH', '/api/admin/productos/:id', async (req, res, p, b) => {
  await pedirUsuario(req);
  const x = await db.get('products', p.id); if (!x) fail(404, 'No existe');
  if (typeof b.agotado === 'boolean') x.agotado = b.agotado;
  await db.put('products', x); return { ok: true };
});
ruta('DELETE', '/api/admin/productos/:id', async (req, res, p) => {
  await pedirDueno(req);
  const x = await db.get('products', p.id); if (!x) fail(404, 'No existe');
  if (x.img) await db.delFile(x.img);
  await db.del('products', x.id); return { ok: true };
});

// --- Pedidos ---
ruta('PATCH', '/api/admin/pedidos/:id', async (req, res, p, b) => {
  await pedirUsuario(req);
  const x = await db.get('orders', p.id); if (!x) fail(404, 'No existe');
  if (ESTADOS.includes(b.est) && b.est !== x.est) { x.est = b.est; (x.historial ||= []).push({ est: b.est, f: Date.now() }); }
  if (typeof b.pagado === 'boolean') x.pagado = b.pagado;
  await db.put('orders', x);
  const { token, ...r } = x; return r;
});
ruta('GET', '/api/admin/archivo/:id', async (req, res, p) => {
  await pedirUsuario(req);
  const f = await db.getFile(p.id);
  if (!f || f.meta.kind !== 'comprobante') fail(404, 'No existe');
  res.writeHead(200, { 'Content-Type': f.meta.mime, 'Cache-Control': 'private, no-store', 'Content-Length': f.buf.length });
  res.end(f.buf);
});

// --- Ajustes ---
ruta('PATCH', '/api/admin/ajustes', async (req, res, p, b) => {
  const u = await pedirUsuario(req);
  const s = await ajustes();
  if (typeof b.abierta === 'boolean') s.abierta = b.abierta;
  const soloAbrir = Object.keys(b).every((k) => k === 'abierta');
  if (!soloAbrir && u.rol !== 'dueno') fail(403, 'Solo el dueño puede cambiar esto');
  if (b.tienda && typeof b.tienda === 'object') {
    const t = b.tienda;
    if (typeof t.desc === 'string') s.tienda.desc = cleanText(t.desc, 300);
    if (typeof t.instagram === 'string') s.tienda.instagram = t.instagram.replace(/[^A-Za-z0-9._]/g, '').slice(0, 40);
    if (typeof t.whatsapp === 'string') s.tienda.whatsapp = soloDigitos(t.whatsapp, 15);
    if (typeof t.direccion === 'string') s.tienda.direccion = cleanText(t.direccion, 160);
    if (typeof t.horario === 'string') s.tienda.horario = cleanText(t.horario, 100);
    if (typeof t.aviso === 'string') s.tienda.aviso = cleanText(t.aviso, 140);
  }
  if (b.pagos && typeof b.pagos === 'object') {
    const P = b.pagos;
    if (P.efectivo) { s.pagos.efectivo.on = bool(P.efectivo.on); s.pagos.efectivo.nota = cleanText(P.efectivo.nota, 140); }
    if (P.tarjeta) { s.pagos.tarjeta.on = bool(P.tarjeta.on); s.pagos.tarjeta.nota = cleanText(P.tarjeta.nota, 140); }
    if (P.transferencia) {
      const T = P.transferencia, S = s.pagos.transferencia;
      S.on = bool(T.on); S.banco = BANCOS.includes(T.banco) ? T.banco : ''; S.tipo = T.tipo === 'Corriente' ? 'Corriente' : 'Ahorros';
      S.cuenta = cleanText(T.cuenta, 40); S.titular = cleanText(T.titular, 80); S.comprobante = T.comprobante !== false;
      if (S.on && (!S.banco || !S.cuenta || !S.titular)) fail(400, 'Para activar la transferencia pon el banco, la cuenta y a nombre de quién');
    }
    if (!s.pagos.efectivo.on && !s.pagos.transferencia.on && !s.pagos.tarjeta.on) fail(400, 'Deja al menos una forma de pago activa');
  }
  if (b.entrega && typeof b.entrega === 'object') {
    const E = b.entrega;
    s.entrega.recoger = bool(E.recoger); s.entrega.delivery = bool(E.delivery);
    if (!s.entrega.recoger && !s.entrega.delivery) fail(400, 'Deja al menos una forma de entrega');
    s.entrega.costo = num(E.costo, 0, 100000) ?? 0; s.entrega.minimo = num(E.minimo, 0, 1000000) ?? 0;
    s.entrega.tiempo = cleanText(E.tiempo, 40); s.entrega.zonas = cleanText(E.zonas, 300);
  }
  await db.put('settings', s);
  return s;
});

// --- Usuarios ---
ruta('POST', '/api/admin/usuarios', async (req, res, p, b) => {
  await pedirDueno(req);
  const nombre = cleanText(b.nombre, 60), usuario = limpiarUsuario(b.usuario);
  if (!nombre || usuario.length < 3) fail(400, 'Escribe el nombre y un usuario (mínimo 3 letras)');
  const users = await db.all('users');
  if (users.some((x) => x.usuario === usuario)) fail(409, 'Ese usuario ya existe');
  if (users.length >= 20) fail(400, 'Máximo 20 personas');
  const u = { id: newId(), nombre, usuario, rol: b.rol === 'dueno' ? 'dueno' : 'empleado', clave: hashPassword(claveValida(b.clave)), creado: Date.now() };
  await db.put('users', u); return usuarioPublico(u);
});
ruta('DELETE', '/api/admin/usuarios/:id', async (req, res, p) => {
  const yo = await pedirDueno(req);
  if (p.id === yo.id) fail(400, 'No puedes borrarte a ti mismo');
  await db.del('users', p.id); await cerrarSesiones(p.id); return { ok: true };
});

// ---------------- archivos estáticos ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8'
};
function estatico(req, res, urlPath) {
  const rel = urlPath === '/' ? '/index.html' : (urlPath === '/admin' || urlPath === '/admin/' || urlPath === '/panel') ? '/admin.html' : urlPath;
  let file;
  try { file = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(rel))); } catch { return false; }
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return false;
  let st; try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  const cache = ['.html', '.js', '.css', '.webmanifest'].includes(ext) ? 'no-cache' : 'public, max-age=604800';
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache, 'Content-Length': st.size });
  if (req.method === 'HEAD') { res.end(); return true; }
  fs.createReadStream(file).pipe(res);
  return true;
}
async function imagenProducto(res, id) {
  const f = await db.getFile(id);
  if (!f || f.meta.kind !== 'producto') return false;
  res.writeHead(200, { 'Content-Type': f.meta.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': f.buf.length });
  res.end(f.buf); return true;
}

// ---------------- servidor ----------------
const server = http.createServer(async (req, res) => {
  cabeceras(res);
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  try {
    if (pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        if (req.headers['x-requested-with'] !== 'Frestqui') fail(403, 'Solicitud no permitida');
        const origin = req.headers.origin;
        if (origin) {
          const host = req.headers['x-forwarded-host'] || req.headers.host;
          let ok = false; try { ok = new URL(origin).host === host; } catch { ok = false; }
          if (!ok) fail(403, 'Solicitud no permitida');
        }
      }
      for (const r of rutas) {
        if (r.method !== req.method) continue;
        const m = pathname.match(r.re); if (!m) continue;
        const params = {}; r.keys.forEach((k, i) => { params[k] = m[i + 1]; });
        const body = req.method === 'GET' ? {} : await leerBody(req);
        const out = await r.handler(req, res, params, body);
        if (out !== undefined && !res.headersSent) json(res, 200, out);
        return;
      }
      fail(404, 'No encontrado');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    const img = pathname.match(/^\/img\/([a-f0-9]{24})$/);
    if (img && (await imagenProducto(res, img[1]))) return;
    if (estatico(req, res, pathname)) return;
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Página no encontrada');
  } catch (err) {
    if (res.headersSent) { res.end(); return; }
    if (err instanceof HttpError) { json(res, err.status, { error: err.message }); return; }
    console.error(err); json(res, 500, { error: 'Error del servidor. Intenta de nuevo.' });
  }
});
server.requestTimeout = 60_000;
server.headersTimeout = 30_000;
server.listen(PORT, () => {
  console.log(`Frestqui lista en http://localhost:${PORT}`);
  if (!SETUP_CODE) console.log('AVISO: define SETUP_CODE para poder crear la cuenta del dueño.');
});

// Render gratis duerme la página tras 15 min sin visitas: se hace ping cada 10 min.
const KEEP_ALIVE_URL = process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || '';
if (KEEP_ALIVE_URL && process.env.KEEP_ALIVE !== 'off') {
  setInterval(() => fetch(KEEP_ALIVE_URL.replace(/\/$/, '') + '/api/health').catch(() => {}), 10 * 60 * 1000).unref();
}
