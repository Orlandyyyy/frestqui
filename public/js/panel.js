// Frestqui — panel de administración
'use strict';
const $ = (s) => document.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ico = (n) => `<svg class="i"><use href="#i-${n}"/></svg>`;
const RD = (n) => 'RD$ ' + Math.round(n || 0).toLocaleString('es-DO');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(t) { const e = $('#toast'); e.querySelector('span').textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
async function api(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Frestqui', ...(opt.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && !url.startsWith('/api/auth')) { mostrarLogin(); throw new Error('Tu sesión se cerró. Entra de nuevo.'); }
  if (!r.ok) throw new Error(d.error || 'No se pudo completar. Intenta de nuevo.');
  return d;
}
const enviar = (url, metodo, datos) => api(url, { method: metodo, body: JSON.stringify(datos || {}) });

/* ================= SESIÓN ================= */
let modoSetup = false;
async function iniciar() {
  try {
    const e = await api('/api/auth/estado');
    if (e.usuario) return entrarPanel();
    modoSetup = !e.hayDueno; mostrarLogin();
  } catch (err) { $('#errLogin').textContent = err.message; }
}
function mostrarLogin() {
  $('#app').hidden = true; $('#login').hidden = false; $('#login').style.opacity = 1; $('#login').style.pointerEvents = '';
  $('#camposSetup').hidden = !modoSetup; $('#camposSetup2').hidden = !modoSetup;
  $('#loginSub').textContent = modoSetup ? 'Primera vez: crea la cuenta del dueño' : 'Panel de administración';
  $('#btnLogin').textContent = modoSetup ? 'Crear cuenta y entrar' : 'Entrar al panel';
  $('#lClave').autocomplete = modoSetup ? 'new-password' : 'current-password';
}
$('#formLogin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('#btnLogin'); $('#errLogin').textContent = ''; b.disabled = true;
  try {
    if (modoSetup) {
      if ($('#lClave').value !== $('#lClave2').value) throw new Error('Las contraseñas no son iguales');
      await enviar('/api/auth/instalar', 'POST', { codigo: $('#lCodigo').value.trim(), nombre: $('#lNombre').value, usuario: $('#lUsuario').value, clave: $('#lClave').value });
    } else {
      await enviar('/api/auth/entrar', 'POST', { usuario: $('#lUsuario').value, clave: $('#lClave').value });
    }
    $('#lClave').value = ''; $('#lClave2').value = '';
    await entrarPanel();
  } catch (err) { $('#errLogin').textContent = err.message; }
  b.disabled = false;
});
$('#salir').addEventListener('click', async () => { try { await enviar('/api/auth/salir', 'POST'); } catch { /* nada */ } clearInterval(vigilar.t); D = null; modoSetup = false; mostrarLogin(); });

/* ================= DATOS ================= */
let D = null, ultimo = 0;
async function recargar() {
  D = await api('/api/admin/todo');
  ultimo = Math.max(0, ...D.pedidos.map((p) => p.f));
  $('#swTienda').classList.toggle('on', D.ajustes.abierta); $('#txtAbierta').textContent = D.ajustes.abierta ? 'abierta' : 'cerrada';
  $('#yoNombre').textContent = D.yo.nombre;
  $$('.lado a[data-v="categorias"],.lado a[data-v="pagos"],.lado a[data-v="entrega"],.lado a[data-v="ajustes"],.lado a[data-v="usuarios"]').forEach((a) => (a.hidden = !esDueno()));
}
const esDueno = () => D?.yo.rol === 'dueno';
async function entrarPanel() {
  const l = $('#login'); l.style.transition = 'opacity .5s'; l.style.opacity = 0; l.style.pointerEvents = 'none';
  setTimeout(() => (l.hidden = true), 500);
  $('#app').hidden = false; $('#vista').innerHTML = '<div class="cargando-panel"><div><div class="gira"></div>Cargando…</div></div>';
  try { await recargar(); ir(vista); vigilar(); } catch (err) { toast(err.message); }
}
// pedidos nuevos en vivo
function vigilar() {
  clearInterval(vigilar.t);
  vigilar.t = setInterval(async () => {
    if (!D || document.hidden) return;
    try {
      const r = await api('/api/admin/nuevos?desde=' + ultimo);
      if (!r.pedidos.length) return;
      for (const p of r.pedidos) { ultimo = Math.max(ultimo, p.f); if (!D.pedidos.some((x) => x.id === p.id)) { D.pedidos.push(p); avisar(p); } }
      pintar();
    } catch { /* se reintenta */ }
  }, 12000);
}
function avisar(p) {
  const a = $('#avisoPed');
  $('#avTit').textContent = '¡Pedido nuevo! #' + p.numero;
  $('#avSub').textContent = p.cliente + ' · ' + RD(p.total) + ' · ' + (p.entrega === 'delivery' ? 'Delivery' : 'Recoger');
  a.classList.remove('on'); void a.offsetWidth; a.classList.add('on');
  const c = a.querySelector('.camp'); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  a.onclick = () => { a.classList.remove('on'); verPedido(p.id); };
  clearTimeout(a.t); a.t = setTimeout(() => a.classList.remove('on'), 8000);
  try { sonido(); } catch { /* sin audio */ }
  if (document.title.indexOf('🔔') !== 0) document.title = '🔔 ' + document.title;
}
addEventListener('focus', () => (document.title = document.title.replace(/^🔔 /, '')));
let ctxAudio = null;
function sonido() {
  ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
  [880, 1175].forEach((f, i) => {
    const o = ctxAudio.createOscillator(), g = ctxAudio.createGain(); o.type = 'sine'; o.frequency.value = f;
    const t = ctxAudio.currentTime + i * 0.18; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(ctxAudio.destination); o.start(t); o.stop(t + 0.4);
  });
}

/* ================= NAVEGACIÓN Y EFECTOS ================= */
const VISTAS = {
  inicio: ['Resumen', 'Así va tu tienda hoy'], pedidos: ['Pedidos', 'Los pedidos que llegan desde la página'], ventas: ['Ventas', 'Lo que has vendido'],
  productos: ['Productos', 'Lo que se ve en la tienda'], categorias: ['Categorías', 'Cómo se agrupan tus productos'], pagos: ['Formas de pago', 'Cómo te pueden pagar los clientes'],
  entrega: ['Entrega', 'Recoger en tienda y delivery'], ajustes: ['Mi tienda', 'Información que sale en la página'], usuarios: ['Usuarios', 'Quién puede entrar al panel']
};
const SOLO_DUENO = ['categorias', 'pagos', 'entrega', 'ajustes', 'usuarios'];
let vista = (location.hash || '').slice(1) in VISTAS ? location.hash.slice(1) : 'inicio';
$$('.lado a[data-v]').forEach((a) => a.addEventListener('click', () => ir(a.dataset.v)));
function ir(v) {
  if (SOLO_DUENO.includes(v) && !esDueno()) v = 'inicio';
  if (v !== vista) { borradorPagos = null; borradorEnt = null; }
  vista = v; history.replaceState(null, '', '#' + v);
  $$('.lado a[data-v]').forEach((a) => a.classList.toggle('on', a.dataset.v === v));
  $('#titulo').textContent = VISTAS[v][0]; $('#sub').textContent = VISTAS[v][1];
  pintar(); scrollTo(0, 0);
}
function moverIndic() { const a = $('.lado a.on'), i = $('#indic'); if (!a || innerWidth < 900) { i.style.opacity = 0; return; } i.style.opacity = 1; i.style.top = a.offsetTop + 'px'; }
addEventListener('resize', moverIndic);
function contar() {
  $$('[data-cnt]').forEach((el) => {
    const fin = +el.dataset.cnt, rd = el.dataset.rd === '1', t0 = performance.now();
    (function paso(t) { const p = Math.min((t - t0) / 1100, 1), v = fin * (1 - Math.pow(1 - p, 4)); el.textContent = rd ? RD(v) : Math.round(v); if (p < 1) requestAnimationFrame(paso); })(t0);
  });
}
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.btn'); if (!b) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
  const o = document.createElement('span'); o.className = 'onda-btn';
  o.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.appendChild(o); setTimeout(() => o.remove(), 600);
});
function escalonar() {
  $$('.kpi').forEach((k, i) => (k.style.animationDelay = i * 0.08 + 's'));
  $$('.tabla tr.clic').forEach((r, i) => (r.style.animationDelay = 0.25 + Math.min(i, 15) * 0.05 + 's'));
  $$('.pc').forEach((r, i) => (r.style.animationDelay = Math.min(i, 15) * 0.06 + 's'));
  $$('.caja').forEach((r, i) => (r.style.animationDelay = 0.15 + i * 0.08 + 's'));
}
function pintar() {
  if (!D) return;
  const el = $('#vista'); el.className = 'vista'; void el.offsetWidth;
  el.innerHTML = R[vista]();
  (A[vista] || (() => {}))();
  moverIndic(); contar(); escalonar(); activarGraf();
  const n = D.pedidos.filter((p) => p.est === 'nuevo').length;
  $('#cNuevos').textContent = n; $('#cNuevos').style.display = n ? '' : 'none';
}
$('#swTienda').addEventListener('click', async () => {
  const v = !D.ajustes.abierta;
  try { D.ajustes = await enviar('/api/admin/ajustes', 'PATCH', { abierta: v }); $('#swTienda').classList.toggle('on', v); $('#txtAbierta').textContent = v ? 'abierta' : 'cerrada'; toast(v ? 'La tienda está abierta' : 'Tienda cerrada: no entran pedidos'); if (vista === 'inicio') pintar(); }
  catch (err) { toast(err.message); }
});

/* ================= MODAL ================= */
function modal(t, cuerpo, pie) {
  $('#modal').innerHTML = `<div class="mc"><h3>${t}</h3><button class="cerrar" data-cerrar>${ico('x')}</button></div><div class="mb">${cuerpo}</div>${pie ? `<div class="mf">${pie}</div>` : ''}`;
  $('#velo').classList.add('on');
}
function cerrar() { $('#velo').classList.remove('on'); }
$('#velo').addEventListener('click', (e) => { if (e.target.id === 'velo' || e.target.closest('[data-cerrar]')) cerrar(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
function preguntar(texto, siTxt) {
  return new Promise((ok) => {
    modal('¿Seguro?', `<p style="font-size:16px">${esc(texto)}</p>`, `<button class="btn claro" data-cerrar>Cancelar</button><button class="btn peligro" id="siOk">${esc(siTxt || 'Sí, borrar')}</button>`);
    $('#siOk').addEventListener('click', () => { cerrar(); ok(true); });
    $('#velo').addEventListener('click', function f(e) { if (e.target.id === 'velo' || e.target.closest('[data-cerrar]')) { $('#velo').removeEventListener('click', f); ok(false); } });
  });
}

/* ================= VISTAS ================= */
const ESTADOS = [['nuevo', 'Nuevo'], ['prep', 'Preparando'], ['listo', 'Listo'], ['entregado', 'Entregado'], ['cancelado', 'Cancelado']];
const nomEst = (k) => (ESTADOS.find((e) => e[0] === k) || [, ''])[1];
const NOM_PAGO = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta' };
const hoy = () => new Date().toDateString();
const R = {}, A = {};

R.inicio = () => {
  const ph = D.pedidos.filter((p) => new Date(p.f).toDateString() === hoy() && p.est !== 'cancelado');
  const vendido = ph.reduce((a, p) => a + p.total, 0);
  const pend = D.pedidos.filter((p) => ['nuevo', 'prep', 'listo'].includes(p.est)).slice().reverse();
  const h = new Date().getHours(), sal = h < 12 ? '¡Buenos días' : h < 19 ? '¡Buenas tardes' : '¡Buenas noches';
  const primerPaso = !D.prods.length ? `<div class="caja"><h2>Para empezar</h2><div class="nota-info">${esDueno() ? `1) Crea tus <b>categorías</b> · 2) Agrega tus <b>productos</b> con foto y precio · 3) Revisa las <b>formas de pago</b> y la <b>entrega</b>. Cuando tengas productos, ya los clientes pueden pedir.` : 'El dueño todavía no ha agregado productos.'}</div>${esDueno() ? `<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button class="btn rosa" data-ir="categorias">${ico('cat')}Crear categorías</button><button class="btn claro" data-ir="productos">${ico('prod')}Agregar productos</button></div>` : ''}</div>` : '';
  return `<div class="saludo"><div class="brilla"></div>${[0, 1, 2, 3, 4].map((i) => `<span class="burb" style="left:${15 + i * 18}%;bottom:-40px;width:${20 + i * 7}px;height:${20 + i * 7}px;animation-duration:${6 + i * 1.5}s;animation-delay:${-i * 1.3}s"></span>`).join('')}
    <div class="in"><img src="/img/logo.webp" alt=""><div><h2>${sal}, ${esc(D.yo.nombre.split(' ')[0])}!</h2><p>${new Date().toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' })} · la tienda está ${D.ajustes.abierta ? 'abierta' : 'cerrada'}</p></div>
    <div class="der"><div class="chip">Por atender<b>${pend.length}</b></div><div class="chip">Nuevos<b>${D.pedidos.filter((p) => p.est === 'nuevo').length}</b></div></div></div></div>
  <div class="kpis">
    <div class="kpi"><span class="ic">${ico('dinero')}</span><div><small>Vendido hoy</small><b data-cnt="${vendido}" data-rd="1">RD$ 0</b></div>${spark(0)}</div>
    <div class="kpi"><span class="ic">${ico('pedidos')}</span><div><small>Pedidos de hoy</small><b data-cnt="${ph.length}">0</b></div>${spark(1)}</div>
    <div class="kpi"><span class="ic">${ico('campana')}</span><div><small>Por atender</small><b data-cnt="${pend.length}">0</b></div></div>
    <div class="kpi"><span class="ic">${ico('prod')}</span><div><small>Productos</small><b data-cnt="${D.prods.length}">0</b></div></div></div>
  ${primerPaso}
  <div class="caja"><h2>Pedidos por atender <button class="btn claro chico" data-ir="pedidos">Ver todos</button></h2>${tablaPedidos(pend.slice(0, 8))}</div>
  <div class="caja"><h2>Ventas · últimos 7 días</h2>${grafica()}</div>`;
};
function semana() {
  const d = [];
  for (let i = 6; i >= 0; i--) {
    const f = new Date(); f.setDate(f.getDate() - i);
    const l = D.pedidos.filter((p) => new Date(p.f).toDateString() === f.toDateString() && p.est !== 'cancelado');
    d.push([f.toLocaleDateString('es-DO', { weekday: 'short' }), l.reduce((a, p) => a + p.total, 0), l.length]);
  }
  return d;
}
function spark(k) {
  if (!D.pedidos.length) return '';
  const d = semana().map((x) => (k ? x[2] : x[1])); const m = Math.max(1, ...d);
  return `<svg class="spark" viewBox="0 0 100 46" preserveAspectRatio="none"><polyline points="${d.map((v, i) => `${i * 100 / 6},${44 - v / m * 38}`).join(' ')}" fill="none" stroke="#e2336f" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function grafica() {
  if (!D.pedidos.length) return `<div class="vacio">${ico('ventas')}<p>Cuando entren ventas, aquí verás la gráfica</p></div>`;
  const d = semana(), m = Math.max(1, ...d.map((x) => x[1])) * 1.15, W = Math.max(320, Math.min(1400, ($('main')?.clientWidth || 700) - 110)), H = 220;
  const px = (i) => 24 + i * (W - 48) / 6, py = (v) => H - 30 - v / m * (H - 56);
  const ruta = d.map((x, i) => { if (!i) return `M${px(0)},${py(x[1])}`; const x0 = px(i - 1), y0 = py(d[i - 1][1]), x1 = px(i), y1 = py(x[1]), c = (x1 - x0) / 2; return `C${x0 + c},${y0} ${x1 - c},${y1} ${x1},${y1}`; }).join(' ');
  return `<div class="graf"><svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2336f" stop-opacity=".35"/><stop offset="1" stop-color="#e2336f" stop-opacity="0"/></linearGradient></defs>
    ${[0, 1, 2].map((k) => `<line class="guia" x1="10" x2="${W - 10}" y1="${26 + k * (H - 56) / 2}" y2="${26 + k * (H - 56) / 2}"/>`).join('')}
    <path class="area" d="${ruta} L${px(6)},${H - 30} L${px(0)},${H - 30}Z" fill="url(#ga)"/><path class="linea-g" d="${ruta}"/>
    ${d.map((x, i) => `<circle class="pt" cx="${px(i)}" cy="${py(x[1])}" r="5.5" style="animation-delay:${1 + i * 0.08}s" data-t="${x[0]}: ${RD(x[1])} · ${x[2]} pedidos"/><text class="eje" x="${px(i)}" y="${H - 8}" text-anchor="middle">${x[0]}</text>`).join('')}
  </svg><div class="tip"></div></div>`;
}
function activarGraf() {
  $$('.graf').forEach((g) => {
    const tip = g.querySelector('.tip');
    $$('.pt', g).forEach((p) => {
      p.addEventListener('mouseenter', () => { const r = p.getBoundingClientRect(), gr = g.getBoundingClientRect(); tip.textContent = p.dataset.t; tip.style.left = r.left - gr.left + r.width / 2 + 'px'; tip.style.top = r.top - gr.top + 'px'; tip.classList.add('on'); p.setAttribute('r', 8); });
      p.addEventListener('mouseleave', () => { tip.classList.remove('on'); p.setAttribute('r', 5.5); });
    });
  });
}
function tablaPedidos(l) {
  if (!l.length) return `<div class="vacio">${ico('pedidos')}<p>No hay pedidos por ahora</p></div>`;
  return `<div class="scroll-x"><table class="tabla"><tr><th>#</th><th>Cliente</th><th>Entrega</th><th>Pago</th><th>Total</th><th>Estado</th></tr>
  ${l.map((p) => `<tr class="clic" data-ped="${p.id}"><td><b>#${p.numero}</b><br><small style="color:var(--suave)">${new Date(p.f).toLocaleString('es-DO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></td>
  <td>${esc(p.cliente)}<br><small style="color:var(--suave)">${esc(p.tel)}</small></td><td>${p.entrega === 'delivery' ? '🛵 Delivery' : '🏪 Recoger'}</td>
  <td><span class="pago ${p.pagado ? 'ok' : (p.pago === 'transferencia' ? 'pend' : '')}">${NOM_PAGO[p.pago] || p.pago}${p.pagado ? ' ✓' : ''}</span></td><td><b>${RD(p.total)}</b></td><td><span class="est ${p.est}">${nomEst(p.est)}</span></td></tr>`).join('')}</table></div>`;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-ped]'); if (t) return verPedido(t.dataset.ped);
  const g = e.target.closest('[data-ir]'); if (g) return ir(g.dataset.ir);
});

let filtroPed = 'todos';
R.pedidos = () => {
  const l = D.pedidos.filter((p) => filtroPed === 'todos' || p.est === filtroPed).slice().reverse();
  return `<div class="filtros">${[['todos', 'Todos'], ...ESTADOS].map(([k, n]) => `<button class="filtro${filtroPed === k ? ' on' : ''}" data-f="${k}">${n} <span style="opacity:.6">${k === 'todos' ? D.pedidos.length : D.pedidos.filter((p) => p.est === k).length}</span></button>`).join('')}</div>
  <div class="caja">${tablaPedidos(l.slice(0, 200))}</div>`;
};
A.pedidos = () => $$('.filtro[data-f]').forEach((b) => b.addEventListener('click', () => { filtroPed = b.dataset.f; pintar(); }));

function verPedido(id) {
  const p = D.pedidos.find((x) => x.id === id); if (!p) return;
  const wa = p.tel.length === 10 ? '1' + p.tel : p.tel;
  modal(`Pedido #${p.numero}`, `<div class="det-ped">
    <div class="info"><div><small>Cliente</small><b>${esc(p.cliente)}</b><br>${esc(p.tel)}</div><div><small>Entrega</small><b>${p.entrega === 'delivery' ? 'Delivery' : 'Recoger en tienda'}</b>${p.dir ? `<br>${esc(p.dir)}` : ''}</div>
    <div><small>Forma de pago</small><b>${NOM_PAGO[p.pago] || p.pago}</b><br><span class="pago ${p.pagado ? 'ok' : 'pend'}">${p.pagado ? 'Pagado' : 'Sin confirmar'}</span></div><div><small>Hora</small><b>${new Date(p.f).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })}</b></div></div>
    ${p.items.map((i) => `<div class="linea"><span>${i.c}× ${esc(i.n)} <small style="color:var(--suave)">(${esc(i.t)})</small></span><b>${RD(i.p * i.c)}</b></div>`).join('')}
    ${p.envio ? `<div class="linea"><span>Delivery</span><b>${RD(p.envio)}</b></div>` : ''}
    <div class="linea" style="border:none;font-size:18px"><b>Total</b><b>${RD(p.total)}</b></div>
    ${p.nota ? `<p style="background:var(--fondo);padding:12px;border-radius:12px;margin-top:8px"><small style="color:var(--suave)">Nota del cliente</small><br>${esc(p.nota)}</p>` : ''}
    ${p.pago === 'transferencia' ? `<div class="comp" style="flex-wrap:wrap"><span class="mini">${ico('foto')}</span><div style="flex:1"><b>Comprobante de transferencia</b><br><small style="color:var(--suave)">${p.comp ? 'El cliente lo subió' : 'No lo subió'}</small></div>
      ${p.comp ? `<button class="btn chico claro" id="verComp">Ver comprobante</button>` : ''}${!p.pagado ? `<button class="btn chico rosa" id="marcarPago">Confirmar pago</button>` : ''}<div id="compVista" style="width:100%"></div></div>`
      : !p.pagado ? `<div style="margin-top:12px"><button class="btn chico claro" id="marcarPago">Marcar como pagado</button></div>` : ''}
    <p style="font-weight:700;margin-top:18px">Cambiar estado</p>
    <div class="pasos">${ESTADOS.map(([k, n]) => `<button class="${p.est === k ? 'on' : ''}" data-est="${k}">${n}</button>`).join('')}</div></div>`,
  `<a class="btn claro" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent('Hola ' + p.cliente.split(' ')[0] + ', te escribimos de Frestqui sobre tu pedido #' + p.numero + ' 🍓')}">Escribirle por WhatsApp</a>`);
  $$('[data-est]').forEach((b) => b.addEventListener('click', async () => {
    try { Object.assign(p, await enviar('/api/admin/pedidos/' + p.id, 'PATCH', { est: b.dataset.est })); verPedido(p.id); pintar(); toast(`Pedido #${p.numero}: ${nomEst(p.est)}`); } catch (err) { toast(err.message); }
  }));
  $('#marcarPago')?.addEventListener('click', async () => {
    try { Object.assign(p, await enviar('/api/admin/pedidos/' + p.id, 'PATCH', { pagado: true })); verPedido(p.id); pintar(); toast('Pago confirmado'); } catch (err) { toast(err.message); }
  });
  $('#verComp')?.addEventListener('click', async () => {
    const r = await fetch('/api/admin/archivo/' + p.comp); if (!r.ok) return toast('No se pudo abrir el comprobante');
    const blob = await r.blob(), url = URL.createObjectURL(blob);
    $('#compVista').innerHTML = blob.type === 'application/pdf' ? `<a class="btn chico claro" style="margin-top:10px" href="${url}" target="_blank" rel="noopener">Abrir PDF</a>` : `<img class="comp-img" src="${url}" alt="Comprobante">`;
  });
}

R.ventas = () => {
  const ok = D.pedidos.filter((p) => p.est !== 'cancelado'); const tot = ok.reduce((a, p) => a + p.total, 0);
  const porProd = {}; ok.forEach((p) => p.items.forEach((i) => { porProd[i.n] = (porProd[i.n] || 0) + i.c; }));
  const top = Object.entries(porProd).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const porPago = {}; ok.forEach((p) => { porPago[p.pago] = (porPago[p.pago] || 0) + p.total; });
  return `<div class="kpis"><div class="kpi"><span class="ic">${ico('dinero')}</span><div><small>Total vendido</small><b data-cnt="${tot}" data-rd="1">RD$ 0</b></div>${spark(0)}</div>
    <div class="kpi"><span class="ic">${ico('pedidos')}</span><div><small>Pedidos</small><b data-cnt="${ok.length}">0</b></div>${spark(1)}</div>
    <div class="kpi"><span class="ic">${ico('ventas')}</span><div><small>Promedio por pedido</small><b data-cnt="${ok.length ? tot / ok.length : 0}" data-rd="1">RD$ 0</b></div></div></div>
  <div class="caja"><h2>Ventas de la semana</h2>${grafica()}</div>
  <div class="dos"><div class="caja"><h2>Lo más vendido</h2>${top.length ? top.map(([n, c], i) => `<div class="opc" style="${i ? '' : 'border:none'}"><span><b>${i + 1}. ${esc(n)}</b></span><b>${c} vendidos</b></div>`).join('') : `<div class="vacio">${ico('prod')}<p>Sin ventas todavía</p></div>`}</div>
  <div class="caja"><h2>Por forma de pago</h2>${Object.keys(porPago).length ? dona(porPago) : `<div class="vacio">${ico('pago')}<p>Sin ventas todavía</p></div>`}</div></div>`;
};
function dona(o) {
  const C = ['#e2336f', '#f7a8c8', '#f27a2e', '#6b5cf0'], tot = Object.values(o).reduce((a, b) => a + b, 0), L = 2 * Math.PI * 60; let acc = 0;
  const segs = Object.entries(o).map(([, v], i) => { const len = v / tot * L, s = `<circle r="60" cx="75" cy="75" stroke="${C[i % 4]}" stroke-dasharray="0 ${L}" data-d="${len} ${L - len}" stroke-dashoffset="${-acc}"/>`; acc += len; return s; }).join('');
  setTimeout(() => $$('.dona circle[data-d]').forEach((c) => c.setAttribute('stroke-dasharray', c.dataset.d)), 80);
  return `<div class="dona"><svg viewBox="0 0 150 150"><circle r="60" cx="75" cy="75" stroke="#f6e7ee"/>${segs}</svg><div class="ley">${Object.entries(o).map(([k, v], i) => `<div><i style="background:${C[i % 4]}"></i>${NOM_PAGO[k] || k}<b style="margin-left:auto;padding-left:12px">${RD(v)} · ${Math.round(v / tot * 100)}%</b></div>`).join('')}</div></div>`;
}

/* ---------- productos ---------- */
R.productos = () => `<div class="gp">${esDueno() ? `<button class="nuevo-card" id="nuevoProd"><div><span class="mas">${ico('mas')}</span>Agregar producto</div></button>` : ''}
  ${D.prods.map((p) => { const c = D.cats.find((x) => x.id === p.cat); return `<div class="pc"><div class="f">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : ico('foto')}<div class="tg">${p.nuevo ? '<span>Nuevo</span>' : ''}${p.agotado ? '<span class="ag">Agotado</span>' : ''}${p.visible === false ? '<span class="ag">Oculto</span>' : ''}</div></div>
  <div class="in"><small>${c ? esc(c.e + ' ' + c.n) : 'Sin categoría'}</small><b>${esc(p.n)}</b><span class="pr">${p.tams.map((t) => `${esc(t[0])} ${RD(t[1])}`).join(' · ')}</span></div>
  <div class="acc">${esDueno() ? `<button class="btn claro chico" data-editar="${p.id}">${ico('lapiz')}Editar</button>` : ''}<button class="btn chico ${p.agotado ? 'rosa' : 'claro'}" data-agotar="${p.id}">${p.agotado ? 'Hay de nuevo' : 'Agotado'}</button></div></div>`; }).join('')}</div>
  ${!D.prods.length && !esDueno() ? `<div class="vacio">${ico('prod')}<p>Todavía no hay productos</p></div>` : ''}`;
A.productos = () => {
  $('#nuevoProd')?.addEventListener('click', () => editarProd());
  $$('[data-editar]').forEach((b) => b.addEventListener('click', () => editarProd(b.dataset.editar)));
  $$('[data-agotar]').forEach((b) => b.addEventListener('click', async () => {
    const p = D.prods.find((x) => x.id === b.dataset.agotar);
    try { await enviar('/api/admin/productos/' + p.id, 'PATCH', { agotado: !p.agotado }); p.agotado = !p.agotado; pintar(); toast(p.agotado ? 'Marcado como agotado' : 'Disponible otra vez'); } catch (err) { toast(err.message); }
  }));
};
async function achicar(f, max, calidad) {
  const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', calidad);
}
function editarProd(id) {
  if (!D.cats.length) { toast('Primero crea una categoría'); return ir('categorias'); }
  const p = id ? D.prods.find((x) => x.id === id) : { n: '', d: '', cat: D.cats[0].id, tams: [['Pequeño', ''], ['Grande', '']], nuevo: false, agotado: false, visible: true, img: '' };
  let nuevaImg = null, quitar = false;
  modal(id ? 'Editar producto' : 'Nuevo producto', `
  <label class="subir" id="subir">${p.img ? `<img src="${esc(p.img)}" alt="">` : `<div>${ico('foto')}<p><b>Subir foto</b><br><small>Toca para elegir una imagen</small></p></div>`}<input type="file" accept="image/*" hidden id="fFoto"></label>
  <label class="campo"><span>Nombre</span><input id="fN" maxlength="70" value="${esc(p.n)}" placeholder="Ej: Fresa con crema"></label>
  <label class="campo"><span>Descripción</span><textarea id="fD" maxlength="400" placeholder="Lo que lleva, cómo es...">${esc(p.d)}</textarea></label>
  <label class="campo"><span>Categoría</span><select id="fC">${D.cats.map((c) => `<option value="${c.id}" ${c.id === p.cat ? 'selected' : ''}>${esc(c.e)} ${esc(c.n)}</option>`).join('')}</select></label>
  <div class="campo"><span>Tamaños y precios (RD$)</span><div id="tams"></div><button class="btn claro chico" id="masTam" type="button">${ico('mas')}Agregar tamaño</button></div>
  <div class="opc"><div><b>Mostrar como "Nuevo"</b><small>Sale con la etiqueta de Nuevo</small></div><button class="sw ${p.nuevo ? 'on' : ''}" id="swN" type="button"></button></div>
  <div class="opc"><div><b>Agotado</b><small>Se ve, pero no se puede pedir</small></div><button class="sw ${p.agotado ? 'on' : ''}" id="swA" type="button"></button></div>
  <div class="opc"><div><b>Visible en la tienda</b><small>Si lo apagas, se esconde</small></div><button class="sw ${p.visible !== false ? 'on' : ''}" id="swV" type="button"></button></div>`,
  `${id ? `<button class="btn peligro" id="borrarP">${ico('basura')}Borrar</button><span style="flex:1"></span>` : ''}<button class="btn claro" data-cerrar>Cancelar</button><button class="btn rosa" id="guardarP">Guardar</button>`);
  const tams = p.tams.map((t) => [...t]);
  const pTams = () => {
    $('#tams').innerHTML = tams.map((t, i) => `<div class="tam-fila"><input value="${esc(t[0])}" maxlength="30" placeholder="Tamaño (ej: Grande)" data-i="${i}" data-k="0"><input type="number" inputmode="numeric" min="0" value="${t[1]}" placeholder="Precio" data-i="${i}" data-k="1"><button type="button" data-q="${i}" aria-label="Quitar">${ico('x')}</button></div>`).join('');
    $$('#tams input').forEach((x) => x.addEventListener('input', () => (tams[x.dataset.i][x.dataset.k] = x.value)));
    $$('#tams [data-q]').forEach((b) => b.addEventListener('click', () => { if (tams.length > 1) { tams.splice(b.dataset.q, 1); pTams(); } }));
  };
  pTams();
  $('#masTam').addEventListener('click', () => { if (tams.length < 8) { tams.push(['', '']); pTams(); } });
  ['swN', 'swA', 'swV'].forEach((s) => $('#' + s).addEventListener('click', (e) => e.currentTarget.classList.toggle('on')));
  $('#fFoto').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { nuevaImg = await achicar(f, 1200, 0.84); quitar = false; $('#subir').querySelector('div')?.remove(); $('#subir').querySelector('img')?.remove(); $('#subir').insertAdjacentHTML('afterbegin', `<img src="${nuevaImg}" alt="">`); }
    catch { toast('No se pudo leer esa imagen'); }
  });
  $('#guardarP').addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const datos = { n: $('#fN').value, d: $('#fD').value, cat: $('#fC').value, tams: tams.filter((x) => x[0] && x[1] !== '').map((x) => [x[0], Number(x[1])]),
      nuevo: $('#swN').classList.contains('on'), agotado: $('#swA').classList.contains('on'), visible: $('#swV').classList.contains('on'),
      imagen: nuevaImg ? { data: nuevaImg } : null, quitarImagen: quitar };
    try {
      const r = await enviar(id ? '/api/admin/productos/' + id : '/api/admin/productos', id ? 'PUT' : 'POST', datos);
      if (id) Object.assign(p, r); else D.prods.push(r);
      cerrar(); pintar(); toast(id ? 'Producto actualizado' : 'Producto agregado a la tienda');
    } catch (err) { toast(err.message); b.disabled = false; }
  });
  $('#borrarP')?.addEventListener('click', async () => {
    if (!(await preguntar(`¿Borrar "${p.n}"? Esto no se puede deshacer.`))) return editarProd(id);
    try { await enviar('/api/admin/productos/' + id, 'DELETE'); D.prods = D.prods.filter((x) => x.id !== id); pintar(); toast('Producto borrado'); } catch (err) { toast(err.message); }
  });
}

/* ---------- categorías ---------- */
const EMOS = ['🍓', '🍨', '🥭', '🍦', '🍿', '🥤', '🍫', '🍬', '🧁', '🍒', '🍍', '🌶️', '🍪', '🥥', '🍌', '🍉'];
const filaEmos = (sel, idc) => `<div style="display:flex;flex-wrap:wrap;gap:6px" id="${idc}">${EMOS.map((e) => `<button type="button" class="filtro${e === sel ? ' on' : ''}" data-e="${e}" style="font-size:18px">${e}</button>`).join('')}</div>`;
function elegirEmo(idc, cb) { $$('#' + idc + ' [data-e]').forEach((b) => b.addEventListener('click', () => { cb(b.dataset.e); $$('#' + idc + ' [data-e]').forEach((x) => x.classList.toggle('on', x === b)); })); }
R.categorias = () => `<div class="dos"><div class="caja"><h2>Tus categorías <small style="color:var(--suave);font-weight:500">El orden aquí es el orden en la tienda</small></h2>
  ${D.cats.length ? D.cats.map((c, i) => `<div class="cat-fila"><div class="mov"><button data-mov="${i}" data-d="-1" aria-label="Subir">${ico('arriba')}</button><button data-mov="${i}" data-d="1" aria-label="Bajar">${ico('abajo')}</button></div>
  <span class="ico">${esc(c.e)}</span><b>${esc(c.n)}<br><small>${D.prods.filter((p) => p.cat === c.id).length} productos</small></b>
  <button class="btn claro chico" data-ecat="${c.id}" aria-label="Editar">${ico('lapiz')}</button><button class="btn peligro chico" data-bcat="${c.id}" aria-label="Borrar">${ico('basura')}</button></div>`).join('')
  : `<div class="vacio">${ico('cat')}<p>Todavía no hay categorías</p></div>`}</div>
  <div class="caja"><h2>Nueva categoría</h2><label class="campo"><span>Nombre</span><input id="nc" maxlength="40" placeholder="Ej: Fresas con crema"></label>
  <div class="campo"><span>Ícono</span>${filaEmos(EMOS[0], 'emos')}</div>
  <button class="btn rosa full" id="crearCat">${ico('mas')}Crear categoría</button></div></div>`;
A.categorias = () => {
  let e = EMOS[0]; elegirEmo('emos', (x) => (e = x));
  $('#crearCat').addEventListener('click', async () => {
    try { const c = await enviar('/api/admin/categorias', 'POST', { n: $('#nc').value, e }); D.cats.push(c); pintar(); toast('Categoría creada'); } catch (err) { toast(err.message); }
  });
  $$('[data-mov]').forEach((b) => b.addEventListener('click', async () => {
    const i = +b.dataset.mov, j = i + +b.dataset.d; if (j < 0 || j >= D.cats.length) return;
    [D.cats[i], D.cats[j]] = [D.cats[j], D.cats[i]]; pintar();
    try { await enviar('/api/admin/categorias-orden', 'POST', { ids: D.cats.map((c) => c.id) }); } catch (err) { toast(err.message); }
  }));
  $$('[data-ecat]').forEach((b) => b.addEventListener('click', () => {
    const c = D.cats.find((x) => x.id === b.dataset.ecat); let e2 = c.e;
    modal('Editar categoría', `<label class="campo"><span>Nombre</span><input id="ecn" maxlength="40" value="${esc(c.n)}"></label><div class="campo"><span>Ícono</span>${filaEmos(c.e, 'eemos')}</div>`,
      `<button class="btn claro" data-cerrar>Cancelar</button><button class="btn rosa" id="gCat">Guardar</button>`);
    elegirEmo('eemos', (x) => (e2 = x));
    $('#gCat').addEventListener('click', async () => { try { Object.assign(c, await enviar('/api/admin/categorias/' + c.id, 'PUT', { n: $('#ecn').value, e: e2 })); cerrar(); pintar(); toast('Categoría actualizada'); } catch (err) { toast(err.message); } });
  }));
  $$('[data-bcat]').forEach((b) => b.addEventListener('click', async () => {
    const c = D.cats.find((x) => x.id === b.dataset.bcat);
    if (D.prods.some((p) => p.cat === c.id)) return toast('Mueve o borra primero los productos de esta categoría');
    if (!(await preguntar(`¿Borrar la categoría "${c.n}"?`))) return;
    try { await enviar('/api/admin/categorias/' + c.id, 'DELETE'); D.cats = D.cats.filter((x) => x.id !== c.id); pintar(); toast('Categoría borrada'); } catch (err) { toast(err.message); }
  }));
};

/* ---------- pagos ---------- */
const BANCOS = ['', 'Banreservas', 'Banco Popular', 'BHD', 'Scotiabank', 'Banco Santa Cruz', 'Banco Caribe', 'Banesco', 'APAP', 'Asociación Cibao', 'Otro'];
let borradorPagos = null;
R.pagos = () => {
  const P = borradorPagos || (borradorPagos = structuredClone(D.ajustes.pagos));
  return `<div class="caja"><h2>Métodos que acepta tu tienda <small style="color:var(--suave);font-weight:500">El cliente elige uno al hacer el pedido</small></h2>
  <div class="metodo ${P.efectivo.on ? '' : 'off'}"><div class="cab"><span class="ico">${ico('cash')}</span><b>Efectivo<small>El cliente paga al recibir o al recoger</small></b><button class="sw ${P.efectivo.on ? 'on' : ''}" data-m="efectivo"></button></div>
    <div class="det"><label class="campo" style="grid-column:1/-1"><span>Mensaje para el cliente</span><input data-k="efectivo.nota" maxlength="140" value="${esc(P.efectivo.nota)}"></label></div></div>
  <div class="metodo ${P.transferencia.on ? '' : 'off'}"><div class="cab"><span class="ico">${ico('banco')}</span><b>Transferencia bancaria<small>Se le muestran tus datos y sube el comprobante</small></b><button class="sw ${P.transferencia.on ? 'on' : ''}" data-m="transferencia"></button></div>
    <div class="det"><label class="campo"><span>Banco</span><select data-k="transferencia.banco">${BANCOS.map((b) => `<option ${b === P.transferencia.banco ? 'selected' : ''} value="${b}">${b || 'Elige el banco'}</option>`).join('')}</select></label>
    <label class="campo"><span>Tipo de cuenta</span><select data-k="transferencia.tipo">${['Ahorros', 'Corriente'].map((b) => `<option ${b === P.transferencia.tipo ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
    <label class="campo"><span>Número de cuenta</span><input data-k="transferencia.cuenta" maxlength="40" value="${esc(P.transferencia.cuenta)}" placeholder="Lo verá el cliente al pagar"></label>
    <label class="campo"><span>A nombre de</span><input data-k="transferencia.titular" maxlength="80" value="${esc(P.transferencia.titular)}"></label>
    <div class="opc" style="grid-column:1/-1"><div><b>Pedir comprobante</b><small>El cliente tiene que subir la foto de la transferencia</small></div><button class="sw ${P.transferencia.comprobante ? 'on' : ''}" id="swComp"></button></div></div></div>
  <div class="metodo ${P.tarjeta.on ? '' : 'off'}"><div class="cab"><span class="ico">${ico('tarjeta')}</span><b>Tarjeta al recibir<small>Si tienen datáfono para cobrar con tarjeta</small></b><button class="sw ${P.tarjeta.on ? 'on' : ''}" data-m="tarjeta"></button></div>
    <div class="det"><label class="campo" style="grid-column:1/-1"><span>Mensaje para el cliente</span><input data-k="tarjeta.nota" maxlength="140" value="${esc(P.tarjeta.nota)}"></label></div></div>
  <button class="btn rosa" id="gPagos">Guardar cambios</button></div>`;
};
A.pagos = () => {
  const P = borradorPagos;
  $$('[data-m]').forEach((b) => b.addEventListener('click', () => { P[b.dataset.m].on = !P[b.dataset.m].on; pintar(); }));
  $('#swComp').addEventListener('click', (e) => { P.transferencia.comprobante = !P.transferencia.comprobante; e.currentTarget.classList.toggle('on'); });
  $$('[data-k]').forEach((x) => { const f = () => { const [a, b] = x.dataset.k.split('.'); P[a][b] = x.value; }; x.addEventListener('input', f); x.addEventListener('change', f); });
  $('#gPagos').addEventListener('click', async () => {
    try { D.ajustes = await enviar('/api/admin/ajustes', 'PATCH', { pagos: P }); borradorPagos = null; pintar(); toast('Formas de pago guardadas'); } catch (err) { toast(err.message); }
  });
};

/* ---------- entrega ---------- */
let borradorEnt = null;
R.entrega = () => {
  const E = borradorEnt || (borradorEnt = structuredClone(D.ajustes.entrega));
  return `<div class="caja"><h2>Cómo reciben el pedido</h2>
  <div class="opc" style="border:none"><div><b>🏪 Recoger en la tienda</b><small>El cliente pasa a buscarlo</small></div><button class="sw ${E.recoger ? 'on' : ''}" data-e="recoger"></button></div>
  <div class="opc"><div><b>🛵 Delivery</b><small>Se lo llevan a donde esté</small></div><button class="sw ${E.delivery ? 'on' : ''}" data-e="delivery"></button></div>
  <div class="fila2" style="margin-top:14px"><label class="campo"><span>Costo del delivery (RD$)</span><input type="number" min="0" data-k="costo" value="${E.costo}"></label>
  <label class="campo"><span>Pedido mínimo para delivery (RD$)</span><input type="number" min="0" data-k="minimo" value="${E.minimo}"></label>
  <label class="campo"><span>Tiempo aproximado</span><input data-k="tiempo" maxlength="40" value="${esc(E.tiempo)}" placeholder="Ej: 25–40 min"></label>
  <label class="campo"><span>Zonas donde llevan</span><input data-k="zonas" maxlength="300" value="${esc(E.zonas)}" placeholder="Ej: Baní centro, Villa Fundación..."></label></div>
  <button class="btn rosa" id="gEnt">Guardar cambios</button></div>
  <div class="caja"><h2>Repartidores de PedidosYa</h2>
  <div class="peya"><span class="lg">PeYa</span><div style="flex:1"><b>PedidosYa Envíos</b><br><small style="color:var(--suave)">Para que un motorista de PedidosYa lleve los pedidos, Frestqui necesita su cuenta de negocio en PedidosYa Envíos. Cuando la tengan, Orlandy.dev lo conecta aquí.</small></div></div></div>`;
};
A.entrega = () => {
  const E = borradorEnt;
  $$('[data-e]').forEach((b) => b.addEventListener('click', () => { E[b.dataset.e] = !E[b.dataset.e]; b.classList.toggle('on'); }));
  $$('[data-k]').forEach((x) => x.addEventListener('input', () => (E[x.dataset.k] = x.type === 'number' ? Number(x.value) || 0 : x.value)));
  $('#gEnt').addEventListener('click', async () => {
    try { D.ajustes = await enviar('/api/admin/ajustes', 'PATCH', { entrega: E }); borradorEnt = null; pintar(); toast('Entrega guardada'); } catch (err) { toast(err.message); }
  });
};

/* ---------- mi tienda ---------- */
R.ajustes = () => {
  const T = D.ajustes.tienda;
  return `<div class="dos"><div class="caja"><h2>Información de la tienda</h2>
  <label class="campo"><span>Descripción corta (sale en el Inicio)</span><textarea data-t="desc" maxlength="300" placeholder="Si la dejas vacía, sale el texto de siempre">${esc(T.desc)}</textarea></label>
  <div class="fila2"><label class="campo"><span>Instagram (sin @)</span><input data-t="instagram" maxlength="40" value="${esc(T.instagram)}"></label>
  <label class="campo"><span>WhatsApp para pedidos</span><input data-t="whatsapp" inputmode="tel" maxlength="20" value="${esc(T.whatsapp)}" placeholder="8090000000"></label></div>
  <label class="campo"><span>Dirección</span><input data-t="direccion" maxlength="160" value="${esc(T.direccion)}" placeholder="Ej: Calle 30 de Mayo, Baní"></label>
  <label class="campo"><span>Horario</span><input data-t="horario" maxlength="100" value="${esc(T.horario)}" placeholder="Ej: Todos los días 10:00 am – 9:00 pm"></label>
  <button class="btn rosa" id="gTienda">Guardar cambios</button></div>
  <div class="caja"><h2>Aviso en la página</h2><p style="color:var(--suave);font-size:14px;margin-bottom:12px">Un mensaje que sale arriba en la tienda. Ej: "¡Nuevo sabor de mangonada!" o "Hoy cerramos temprano".</p>
  <label class="campo"><span>Mensaje</span><input data-t="aviso" maxlength="140" value="${esc(T.aviso)}" placeholder="Déjalo vacío para no mostrar nada"></label>
  <button class="btn claro" id="gAviso">Guardar aviso</button></div></div>`;
};
A.ajustes = () => {
  const guardar = async () => {
    const t = {}; $$('[data-t]').forEach((x) => (t[x.dataset.t] = x.value));
    try { D.ajustes = await enviar('/api/admin/ajustes', 'PATCH', { tienda: t }); pintar(); toast('Información guardada'); } catch (err) { toast(err.message); }
  };
  $('#gTienda').addEventListener('click', guardar); $('#gAviso').addEventListener('click', guardar);
};

/* ---------- usuarios ---------- */
R.usuarios = () => `<div class="dos"><div class="caja"><h2>Quién entra al panel</h2><div class="scroll-x"><table class="tabla"><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th></th></tr>
  ${D.usuarios.map((u) => `<tr><td><b>${esc(u.nombre)}</b>${u.id === D.yo.id ? ' <small style="color:var(--suave)">(tú)</small>' : ''}</td><td>${esc(u.usuario)}</td><td><span class="est ${u.rol === 'dueno' ? 'nuevo' : 'listo'}">${u.rol === 'dueno' ? 'Dueño' : 'Empleado'}</span></td><td>${u.id !== D.yo.id ? `<button class="btn peligro chico" data-busr="${u.id}" aria-label="Borrar">${ico('basura')}</button>` : ''}</td></tr>`).join('')}</table></div></div>
  <div class="caja"><h2>Agregar persona</h2><label class="campo"><span>Nombre</span><input id="un" maxlength="60"></label><label class="campo"><span>Usuario</span><input id="uu" maxlength="40" autocapitalize="none" autocomplete="off"></label>
  <label class="campo"><span>Contraseña (mínimo 8)</span><input id="uc" type="password" autocomplete="new-password"></label>
  <label class="campo"><span>Rol</span><select id="ur"><option value="empleado">Empleado</option><option value="dueno">Dueño</option></select></label>
  <p style="color:var(--suave);font-size:13px;margin-bottom:12px"><b>Empleado:</b> ve y atiende pedidos y marca productos agotados. <b>Dueño:</b> puede cambiar todo.</p>
  <button class="btn rosa full" id="addU">${ico('mas')}Agregar</button></div></div>`;
A.usuarios = () => {
  $('#addU').addEventListener('click', async () => {
    try { const u = await enviar('/api/admin/usuarios', 'POST', { nombre: $('#un').value, usuario: $('#uu').value, clave: $('#uc').value, rol: $('#ur').value }); D.usuarios.push(u); pintar(); toast('Persona agregada. Pásale su usuario y contraseña.'); } catch (err) { toast(err.message); }
  });
  $$('[data-busr]').forEach((b) => b.addEventListener('click', async () => {
    const u = D.usuarios.find((x) => x.id === b.dataset.busr);
    if (!(await preguntar(`¿Quitarle el acceso a ${u.nombre}?`, 'Sí, quitar'))) return;
    try { await enviar('/api/admin/usuarios/' + u.id, 'DELETE'); D.usuarios = D.usuarios.filter((x) => x.id !== u.id); pintar(); toast('Acceso quitado'); } catch (err) { toast(err.message); }
  }));
};

/* ---------- mi cuenta ---------- */
$('#yoBtn').addEventListener('click', () => {
  modal('Mi cuenta', `<p style="margin-bottom:14px"><b>${esc(D.yo.nombre)}</b> · usuario <b>${esc(D.yo.usuario)}</b> · ${D.yo.rol === 'dueno' ? 'Dueño' : 'Empleado'}</p>
    <label class="campo"><span>Contraseña actual</span><input id="ca" type="password" autocomplete="current-password"></label>
    <label class="campo"><span>Contraseña nueva (mínimo 8)</span><input id="cn" type="password" autocomplete="new-password"></label>`,
    `<button class="btn claro" data-cerrar>Cancelar</button><button class="btn rosa" id="gClave">Cambiar contraseña</button>`);
  $('#gClave').addEventListener('click', async () => { try { await enviar('/api/admin/clave', 'POST', { actual: $('#ca').value, nueva: $('#cn').value }); cerrar(); toast('Contraseña cambiada'); } catch (err) { toast(err.message); } });
});

iniciar();
