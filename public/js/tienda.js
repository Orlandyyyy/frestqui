// Frestqui — tienda
'use strict';
const $ = (s) => document.querySelector(s);
const RD = (n) => 'RD$ ' + Math.round(n).toLocaleString('es-DO');
const ico = (n) => `<svg class="i"><use href="#i-${n}"/></svg>`;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200); }
async function api(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Frestqui', ...(opt.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo completar. Intenta de nuevo.');
  return d;
}

/* ================= NOMBRE ANIMADO Y ENTRADA ================= */
function armarNombre(el, base) {
  const t = 'Frestqui';
  el.querySelector('.ls').innerHTML = [...t].map((c, i) => `<span class="l" style="animation-delay:${base + i * 0.07}s">${c}</span>`).join('') + `<span class="brillo-txt">${t}</span>`;
  el.querySelectorAll('.subraya path').forEach((p) => (p.style.animationDelay = base + 0.6 + 's'));
}
function encender(el) { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
armarNombre($('#enNombre'), 0.9); armarNombre($('#heroNombre'), 0.15); armarNombre($('#pieNombre'), 0);
new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { encender(e.target); o.unobserve(e.target); } }), { threshold: 0.5 }).observe($('#pieNombre'));
requestAnimationFrame(() => encender($('#enNombre')));

const yaEntro = (() => { try { return sessionStorage.getItem('fq_entro') === '1'; } catch { return false; } })();
function entrar(rapido) {
  const en = $('#entrada'); if (en.classList.contains('sale')) return;
  try { sessionStorage.setItem('fq_entro', '1'); } catch { /* sin almacenamiento */ }
  document.body.classList.remove('bloq');
  if (rapido) { en.style.display = 'none'; $('#inicio').classList.add('vivo'); encender($('#heroNombre')); return; }
  en.classList.add('sale');
  setTimeout(() => { $('#inicio').classList.add('vivo'); encender($('#heroNombre')); }, 350);
  setTimeout(() => (en.style.display = 'none'), 1000);
}
$('#entrar').addEventListener('click', () => entrar(false));
const params = new URLSearchParams(location.search);
if (yaEntro || params.get('pedido')) entrar(true);

/* ================= BARRA, LOGO, CINTA, EFECTOS ================= */
const barra = $('#barra'); addEventListener('scroll', () => barra.classList.toggle('solida', scrollY > 20), { passive: true });
const vit = $('#vitrina'), disco = $('#disco');
addEventListener('pointermove', (e) => {
  if (innerWidth < 900) return; const r = vit.getBoundingClientRect();
  const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
  disco.style.transform = `translate(${x * 24}px,${y * 24}px) rotate(${x * 8}deg)`;
});
addEventListener('scroll', () => { vit.style.translate = `0 ${scrollY * 0.12}px`; }, { passive: true });
const pal = ['Fresas con crema', 'Snacks', 'Mangonadas', 'Helados', 'Hecho con amor'];
$('#cinta').innerHTML = Array(4).fill(pal.map((p) => `<span>${p}</span><span class="st">✦</span>`).join('')).join('');

const prog = $('#progreso'), luz = $('#luz');
addEventListener('scroll', () => { const h = document.documentElement.scrollHeight - innerHeight; prog.style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`; }, { passive: true });
let lx = innerWidth / 2, ly = innerHeight / 2, tx = lx, ty = ly;
addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; });
(function seguir() { lx += (tx - lx) * 0.08; ly += (ty - ly) * 0.08; luz.style.transform = `translate(${lx}px,${ly}px)`; requestAnimationFrame(seguir); })();
const bb = $('#burbujas');
for (let i = 0; i < 14; i++) {
  const b = document.createElement('span'); const t = 10 + Math.random() * 28;
  b.style.cssText = `left:${Math.random() * 100}%;width:${t}px;height:${t}px;animation-duration:${14 + Math.random() * 16}s;animation-delay:${-Math.random() * 25}s;--dx:${Math.random() * 80 - 40}px`;
  bb.appendChild(b);
}
const ec = $('#enChispas');
for (let i = 0; i < 16; i++) ec.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;animation-delay:${-Math.random() * 3}s;width:${8 + Math.random() * 12}px"><path fill="currentColor" d="M12 0c1 7 5 11 12 12-7 1-11 5-12 12-1-7-5-11-12-12 7-1 11-5 12-12Z"/></svg>`);
document.querySelectorAll('.mag').forEach((b) => {
  b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px,${(e.clientY - r.top - r.height / 2) * 0.35}px)`; });
  b.addEventListener('pointerleave', () => (b.style.transform = ''));
});
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.btn,.agregar'); if (!b) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
  const o = document.createElement('span'); o.className = 'onda-btn';
  o.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
  b.style.overflow = 'hidden'; b.appendChild(o); setTimeout(() => o.remove(), 600);
});
const heroTxt = document.querySelector('.hero .cont>div');
addEventListener('scroll', () => { const p = Math.min(scrollY / innerHeight, 1); heroTxt.style.transform = `translateY(${p * 60}px)`; heroTxt.style.opacity = 1 - p * 1.2; }, { passive: true });
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('si'); io.unobserve(e.target); } }), { threshold: 0.2 });
document.querySelectorAll('.rev').forEach((el) => io.observe(el));
$('#anio').textContent = new Date().getFullYear();

/* ================= DATOS DE LA TIENDA ================= */
let A = null, CATS = [], PRODS = [], cat = 'todos', q = '';
const fotoVacia = (() => {
  const cv = document.createElement('canvas'); cv.width = 600; cv.height = 510; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 600, 510); g.addColorStop(0, '#fbcfe0'); g.addColorStop(1, '#f48fb4'); x.fillStyle = g; x.fillRect(0, 0, 600, 510);
  x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.3; x.lineCap = 'round'; x.lineJoin = 'round'; x.translate(300, 255); x.scale(5, 5); x.translate(-12, -12);
  x.stroke(new Path2D('M7 10a5 5 0 0 1 10 0M6 10h12l-1.5 9a2 2 0 0 1-2 1.7h-5A2 2 0 0 1 7.5 19L6 10ZM12 5V3'));
  return cv.toDataURL('image/jpeg', 0.9);
})();
const imgDe = (p) => p.img || fotoVacia;
const nombreCat = (id) => (CATS.find((c) => c.id === id) || {}).n || '';

async function cargar() {
  $('#grid').innerHTML = '<div class="cargando"><i></i><i></i><i></i></div>';
  try {
    const d = await api('/api/tienda');
    A = d.ajustes; CATS = d.cats; PRODS = d.prods;
    aplicarAjustes(); pintar(); cargarCarrito(); pintarCar();
  } catch (e) {
    $('#grid').innerHTML = `<div class="vacio"><h3>No pudimos cargar el menú</h3><p>${esc(e.message)}</p><button class="btn" id="reintentar" style="margin-top:18px">Intentar de nuevo</button></div>`;
    $('#reintentar').addEventListener('click', cargar);
  }
}

function aplicarAjustes() {
  const T = A.tienda;
  if (T.desc) $('#desc').textContent = T.desc;
  const ig = T.instagram || 'frestquii';
  document.querySelectorAll('[data-ig]').forEach((a) => { a.href = 'https://www.instagram.com/' + ig; if (/@/.test(a.textContent)) a.lastChild.textContent = a.textContent.includes('Síguenos') ? 'Síguenos @' + ig : '@' + ig; });
  const datos = [];
  datos.push(`<div><span class="ic">${ico('pin')}</span><span><b>${esc(T.direccion || 'Baní')}</b>${T.direccion ? 'Baní, República Dominicana' : 'República Dominicana'}</span></div>`);
  if (T.horario) datos.push(`<div><span class="ic">${ico('reloj')}</span><span><b>Horario</b>${esc(T.horario)}</span></div>`);
  else datos.push(`<div><span class="ic">${ico('ig')}</span><span><b>@${esc(ig)}</b>Síguenos</span></div>`);
  $('#datos').innerHTML = datos.join('');
  const av = $('#avisoTop');
  if (!A.abierta) { av.hidden = false; av.classList.add('cerrada'); av.textContent = 'Ahora mismo estamos cerrados. Puedes ver el menú, pero los pedidos están pausados.'; }
  else if (T.aviso) { av.hidden = false; av.classList.remove('cerrada'); av.textContent = T.aviso; }
  else av.hidden = true;
  const wa = $('#waFlot');
  if (T.whatsapp) { wa.hidden = false; wa.href = 'https://wa.me/' + (T.whatsapp.length === 10 ? '1' + T.whatsapp : T.whatsapp) + '?text=' + encodeURIComponent('¡Hola Frestqui! 🍓'); }
}

/* ================= PRODUCTOS ================= */
function pintar() {
  const g = $('#grid');
  const conProd = CATS.filter((c) => PRODS.some((p) => p.cat === c.id));
  $('#cats').innerHTML = PRODS.length > 0 && conProd.length > 1
    ? [`<button class="cat${cat === 'todos' ? ' on' : ''}" data-c="todos">Todos<span class="n">${PRODS.length}</span></button>`,
      ...conProd.map((c) => `<button class="cat${c.id === cat ? ' on' : ''}" data-c="${c.id}">${esc(c.e)} ${esc(c.n)}<span class="n">${PRODS.filter((p) => p.cat === c.id).length}</span></button>`)].join('')
    : '';
  $('#cats').querySelectorAll('.cat').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.c; pintar(); }));
  if (!PRODS.length) {
    g.innerHTML = `<div class="vacio rev si"><div class="ico">${ico('copa')}</div><h3>Muy pronto, nuevos antojos</h3><p>Estamos preparando el menú. Mientras tanto, síguenos en Instagram.</p>
      <a class="btn claro" href="https://www.instagram.com/${esc(A?.tienda.instagram || 'frestquii')}" target="_blank" rel="noopener">${ico('ig')}@${esc(A?.tienda.instagram || 'frestquii')}</a></div>`;
    return;
  }
  const lista = PRODS.filter((p) => (cat === 'todos' || p.cat === cat) && (p.n + ' ' + p.d).toLowerCase().includes(q))
    .sort((a, b) => CATS.findIndex((c) => c.id === a.cat) - CATS.findIndex((c) => c.id === b.cat));
  if (!lista.length) { g.innerHTML = '<div class="vacio"><h3>Sin resultados</h3><p>Prueba con otra palabra.</p></div>'; return; }
  g.innerHTML = lista.map((p, i) => `<article class="card" data-id="${p.id}" style="animation-delay:${Math.min(i, 12) * 0.07}s">
    <div class="foto"><img src="${esc(imgDe(p))}" alt="${esc(p.n)}" loading="lazy">${p.nuevo ? '<span class="badge">Nuevo</span>' : ''}${p.agotado ? '<span class="badge oscuro">Agotado</span>' : ''}</div>
    <div class="info"><span class="cat-n">${esc(nombreCat(p.cat))}</span><h3>${esc(p.n)}</h3><p>${esc(p.d)}</p>
      ${p.tams.length > 1 ? `<div class="tams"><span class="sel"></span>${p.tams.map((t, j) => `<button data-j="${j}" class="${j ? '' : 'on'}">${esc(t[0])}</button>`).join('')}</div>` : ''}
      <div class="pie"><span class="precio"><small>RD$</small><span class="v">${p.tams[0][1].toLocaleString('es-DO')}</span></span>
      <button class="agregar" ${p.agotado ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>${ico('mas')}Agregar</button></div></div></article>`).join('');
  g.querySelectorAll('.card').forEach((card) => {
    const p = PRODS.find((x) => x.id === card.dataset.id); let j = 0;
    const tams = card.querySelector('.tams');
    const mover = () => { const b = tams.querySelectorAll('button')[j], s = tams.querySelector('.sel'); s.style.left = b.offsetLeft + 'px'; s.style.width = b.offsetWidth + 'px'; };
    if (tams) {
      requestAnimationFrame(mover);
      tams.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        j = +b.dataset.j; tams.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); mover();
        const v = card.querySelector('.v'); v.textContent = p.tams[j][1].toLocaleString('es-DO');
        v.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 350, easing: 'cubic-bezier(.16,1,.3,1)' });
      }));
    }
    card.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = card.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-6px)`; });
    card.addEventListener('pointerleave', () => (card.style.transform = ''));
    const ag = card.querySelector('.agregar');
    ag.addEventListener('click', (e) => {
      if (p.agotado) return;
      volar(e.clientX, e.clientY); agregar(p, j);
      ag.classList.add('ok'); ag.innerHTML = ico('ok') + 'Listo';
      setTimeout(() => { ag.classList.remove('ok'); ag.innerHTML = ico('mas') + 'Agregar'; }, 1300);
    });
  });
}
$('#q').addEventListener('input', (e) => { q = e.target.value.toLowerCase(); pintar(); });

/* ================= CARRITO ================= */
let CAR = []; // {id, j, c}
const guardarCarrito = () => { try { localStorage.setItem('fq_carrito', JSON.stringify(CAR)); } catch { /* sin almacenamiento */ } };
function cargarCarrito() {
  try { CAR = JSON.parse(localStorage.getItem('fq_carrito') || '[]'); } catch { CAR = []; }
  CAR = (Array.isArray(CAR) ? CAR : []).filter((l) => { const p = PRODS.find((x) => x.id === l.id); return p && p.tams[l.j] && !p.agotado; });
}
const lineas = () => CAR.map((l) => { const p = PRODS.find((x) => x.id === l.id); return { ...l, p, t: p.tams[l.j] }; });
const subtotal = () => lineas().reduce((a, l) => a + l.t[1] * l.c, 0);
function volar(x, y) {
  const c = $('#carBtn').getBoundingClientRect(), d = document.createElement('span');
  d.className = 'punto-vuela'; d.style.left = x - 8 + 'px'; d.style.top = y - 8 + 'px'; document.body.appendChild(d);
  d.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${(c.left + c.width / 2 - x) / 2}px,${c.top - y - 80}px) scale(1.3)`, offset: 0.5 }, { transform: `translate(${c.left + c.width / 2 - x}px,${c.top + c.height / 2 - y}px) scale(.4)` }],
    { duration: 750, easing: 'cubic-bezier(.5,0,.5,1)' }).onfinish = () => d.remove();
}
function agregar(p, j) {
  const l = CAR.find((x) => x.id === p.id && x.j === j); l ? l.c++ : CAR.push({ id: p.id, j, c: 1 }); guardarCarrito();
  setTimeout(() => { pintarCar(); const b = $('#carBtn'); b.classList.remove('toque'); void b.offsetWidth; b.classList.add('toque'); }, 700);
}

let paso = 'lista';
const F = { cliente: '', tel: '', entrega: '', dir: '', pago: '', nota: '', comprobante: null, compNombre: '' };
try { Object.assign(F, JSON.parse(localStorage.getItem('fq_cliente') || '{}'), { comprobante: null, compNombre: '' }); } catch { /* nada */ }

function pintarCar() {
  const n = CAR.reduce((a, l) => a + l.c, 0);
  $('#carNum').textContent = n; $('#carNum').classList.toggle('si', n > 0);
  $('#atras').hidden = paso !== 'datos';
  if (paso === 'lista') return pintarLista();
  if (paso === 'datos') return pintarDatos();
}
function pintarLista() {
  $('#carTit').textContent = 'Tu pedido';
  const L = lineas();
  $('#carCuerpo').innerHTML = L.length
    ? L.map((l, i) => `<div class="linea"><img src="${esc(imgDe(l.p))}" alt=""><div class="t"><b>${esc(l.p.n)}</b><small>${esc(l.t[0])} · ${RD(l.t[1])}</small></div>
      <div class="cant"><button data-i="${i}" data-d="-1" aria-label="Quitar uno">−</button><span>${l.c}</span><button data-i="${i}" data-d="1" aria-label="Agregar uno">+</button></div></div>`).join('')
    : `<div class="car-vacio">${ico('bolsa')}<p>Tu pedido está vacío</p></div>`;
  $('#carCuerpo').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    const l = CAR[b.dataset.i]; l.c += +b.dataset.d; if (l.c < 1) CAR.splice(b.dataset.i, 1); guardarCarrito(); pintarCar();
  }));
  $('#carPie').innerHTML = `${A && !A.abierta ? '<div class="cerrada-nota">Estamos cerrados ahora mismo. Vuelve más tarde para pedir.</div>' : ''}
    <div class="tot"><span>Total</span><b>${RD(subtotal())}</b></div>
    <button class="btn rosa" id="seguir" ${!L.length || (A && !A.abierta) ? 'disabled style="opacity:.5;cursor:not-allowed"' : ''}>Continuar <svg class="i"><use href="#i-flecha"/></svg></button>`;
  $('#seguir').addEventListener('click', () => { if (!L.length || !A.abierta) return; paso = 'datos'; pintarCar(); $('#carCuerpo').scrollTop = 0; });
}

function pintarDatos() {
  $('#carTit').textContent = 'Tus datos';
  const E = A.entrega, P = A.pagos;
  if (!F.entrega || (F.entrega === 'delivery' && !E.delivery) || (F.entrega === 'recoger' && !E.recoger)) F.entrega = E.recoger ? 'recoger' : 'delivery';
  const pagos = ['efectivo', 'transferencia', 'tarjeta'].filter((k) => P[k]);
  if (!pagos.includes(F.pago)) F.pago = pagos[0] || '';
  const envio = F.entrega === 'delivery' ? E.costo || 0 : 0;
  const T = P.transferencia;
  $('#carCuerpo').innerHTML = `<div class="form-ped">
    <div class="grp"><b>Tu nombre</b><input id="fCliente" maxlength="60" autocomplete="name" value="${esc(F.cliente)}" placeholder="Ej: María Pérez"></div>
    <div class="grp"><b>Teléfono / WhatsApp</b><input id="fTel" inputmode="tel" autocomplete="tel" maxlength="20" value="${esc(F.tel)}" placeholder="809-000-0000"></div>
    <div class="grp"><b>¿Cómo lo quieres?</b><div class="opciones">
      ${E.recoger ? `<button class="op ${F.entrega === 'recoger' ? 'on' : ''} ${E.delivery ? '' : 'uno'}" data-ent="recoger"><span class="ic">${ico('casa')}</span><span>Recoger<small>en la tienda</small></span></button>` : ''}
      ${E.delivery ? `<button class="op ${F.entrega === 'delivery' ? 'on' : ''} ${E.recoger ? '' : 'uno'}" data-ent="delivery"><span class="ic">${ico('moto')}</span><span>Delivery<small>${E.costo ? RD(E.costo) : 'Te lo llevamos'}${E.tiempo ? ' · ' + esc(E.tiempo) : ''}</small></span></button>` : ''}
    </div></div>
    ${F.entrega === 'delivery' ? `<div class="grp"><b>Dirección</b><textarea id="fDir" maxlength="200" placeholder="Calle, número, sector y una referencia">${esc(F.dir)}</textarea>${E.zonas ? `<small style="color:var(--suave);display:block;margin-top:6px">Llevamos a: ${esc(E.zonas)}</small>` : ''}${E.minimo ? `<small style="color:var(--suave);display:block;margin-top:4px">Pedido mínimo para delivery: ${RD(E.minimo)}</small>` : ''}</div>` : ''}
    <div class="grp"><b>Forma de pago</b><div class="opciones">
      ${P.efectivo ? `<button class="op ${F.pago === 'efectivo' ? 'on' : ''}" data-pago="efectivo"><span class="ic">${ico('cash')}</span><span>Efectivo</span></button>` : ''}
      ${P.transferencia ? `<button class="op ${F.pago === 'transferencia' ? 'on' : ''}" data-pago="transferencia"><span class="ic">${ico('banco')}</span><span>Transferencia</span></button>` : ''}
      ${P.tarjeta ? `<button class="op ${F.pago === 'tarjeta' ? 'on' : ''}" data-pago="tarjeta"><span class="ic">${ico('tarjeta')}</span><span>Tarjeta<small>al recibir</small></span></button>` : ''}
    </div>
    ${F.pago === 'efectivo' && P.efectivo.nota ? `<small style="color:var(--suave);display:block;margin-top:8px">${esc(P.efectivo.nota)}</small>` : ''}
    ${F.pago === 'tarjeta' && P.tarjeta.nota ? `<small style="color:var(--suave);display:block;margin-top:8px">${esc(P.tarjeta.nota)}</small>` : ''}
    </div>
    ${F.pago === 'transferencia' ? `<div class="banco"><div class="fila"><span>Banco</span><b>${esc(T.banco)}</b></div><div class="fila"><span>Cuenta (${esc(T.tipo)})</span><b>${esc(T.cuenta)}</b></div><div class="fila"><span>A nombre de</span><b>${esc(T.titular)}</b></div>
      <button class="copiar" id="copiar">${ico('copiar')}Copiar número de cuenta</button></div>
      <label class="subida"><span class="ic" id="compIc">${ico('subir')}</span><span><b>${F.compNombre ? 'Comprobante listo' : 'Subir comprobante'}${T.comprobante ? '' : ' (opcional)'}</b><br><small style="color:var(--suave)">${F.compNombre ? esc(F.compNombre) : 'Foto o captura de la transferencia'}</small></span><input type="file" id="fComp" accept="image/*,application/pdf" hidden></label>` : ''}
    <div class="grp"><b>Nota (opcional)</b><textarea id="fNota" maxlength="300" placeholder="Ej: sin chamoy, con poco hielo...">${esc(F.nota)}</textarea></div>
    <div class="resumen-ped">${lineas().map((l) => `<div><span>${l.c}× ${esc(l.p.n)} <small style="color:var(--suave)">(${esc(l.t[0])})</small></span><span>${RD(l.t[1] * l.c)}</span></div>`).join('')}
      ${envio ? `<div><span>Delivery</span><span>${RD(envio)}</span></div>` : ''}<div class="t"><span>Total</span><span>${RD(subtotal() + envio)}</span></div></div>
    <div id="errPed"></div>
  </div>`;
  const guardarF = () => {
    F.cliente = $('#fCliente').value; F.tel = $('#fTel').value; F.nota = $('#fNota').value; if ($('#fDir')) F.dir = $('#fDir').value;
    try { localStorage.setItem('fq_cliente', JSON.stringify({ cliente: F.cliente, tel: F.tel, dir: F.dir })); } catch { /* nada */ }
  };
  $('#carCuerpo').querySelectorAll('[data-ent]').forEach((b) => b.addEventListener('click', () => { guardarF(); F.entrega = b.dataset.ent; pintarDatos(); }));
  $('#carCuerpo').querySelectorAll('[data-pago]').forEach((b) => b.addEventListener('click', () => { guardarF(); F.pago = b.dataset.pago; pintarDatos(); }));
  $('#copiar')?.addEventListener('click', () => { navigator.clipboard?.writeText(T.cuenta).then(() => toast('Número de cuenta copiado'), () => toast(T.cuenta)); });
  $('#fComp')?.addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 6 * 1024 * 1024 && f.type === 'application/pdf') return toast('El PDF es muy grande (máximo 6 MB)');
    try {
      F.comprobante = f.type === 'application/pdf' ? { data: await leerArchivo(f) } : { data: await achicar(f, 1600, 0.82) };
      F.compNombre = f.name; guardarF(); pintarDatos();
      if (f.type !== 'application/pdf') $('#compIc').innerHTML = `<img src="${F.comprobante.data}" alt="">`;
    } catch { toast('No se pudo leer ese archivo'); }
  });
  $('#carPie').innerHTML = `<button class="btn rosa" id="enviar">Enviar pedido · ${RD(subtotal() + envio)}</button>`;
  $('#enviar').addEventListener('click', async () => {
    guardarF();
    const btn = $('#enviar'); btn.disabled = true; btn.textContent = 'Enviando…';
    try {
      const r = await api('/api/pedidos', { method: 'POST', body: JSON.stringify({
        cliente: F.cliente, tel: F.tel, entrega: F.entrega, dir: F.dir, pago: F.pago, nota: F.nota, comprobante: F.comprobante,
        items: CAR.map((l) => ({ id: l.id, j: l.j, c: l.c }))
      }) });
      CAR = []; guardarCarrito(); F.nota = ''; F.comprobante = null; F.compNombre = ''; paso = 'lista'; pintarCar();
      try { localStorage.setItem('fq_ultimo', JSON.stringify({ id: r.id, t: r.token, numero: r.numero })); } catch { /* nada */ }
      history.replaceState(null, '', `/?pedido=${r.id}&t=${r.token}`);
      seguirPedido(r.id, r.token, true);
    } catch (e) {
      $('#errPed').innerHTML = `<div class="error-ped">${esc(e.message)}</div>`; $('#errPed').scrollIntoView({ behavior: 'smooth', block: 'center' });
      btn.disabled = false; btn.textContent = 'Enviar pedido';
    }
  });
}
const leerArchivo = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
async function achicar(f, max, calidad) {
  const url = await leerArchivo(f);
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', calidad);
}

const abrir = (v) => { $('#velo').classList.toggle('on', v); $('#carrito').classList.toggle('on', v); if (!v && paso === 'seguimiento') { paso = 'lista'; clearInterval(seguirPedido.t); } if (v && paso !== 'seguimiento') pintarCar(); };
$('#carBtn').addEventListener('click', () => abrir(true));
$('#cerrar').addEventListener('click', () => abrir(false));
$('#velo').addEventListener('click', () => abrir(false));
$('#atras').addEventListener('click', () => { paso = 'lista'; pintarCar(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') abrir(false); });

/* ================= SEGUIMIENTO DEL PEDIDO ================= */
const PASOS = [['nuevo', 'Recibido'], ['prep', 'Preparando'], ['listo', 'Listo'], ['entregado', 'Entregado']];
async function seguirPedido(id, t, recien) {
  paso = 'seguimiento'; abrir(true); $('#atras').hidden = true; $('#carTit').textContent = 'Tu pedido';
  const pintarS = (p) => {
    const k = PASOS.findIndex((x) => x[0] === p.est);
    const txt = { nuevo: 'Lo recibimos. En un momento empezamos a prepararlo.', prep: '¡Lo estamos preparando!', listo: p.entrega === 'delivery' ? 'Está listo y va saliendo para tu casa.' : '¡Está listo! Puedes pasar a buscarlo.', entregado: '¡Entregado! Que lo disfrutes 💗', cancelado: 'Este pedido fue cancelado. Escríbenos si tienes dudas.' }[p.est];
    $('#carCuerpo').innerHTML = `<div class="listo-ped"><div class="chk">${ico('ok')}</div><h4>${recien ? '¡Pedido enviado!' : 'Tu pedido'}</h4>
      <span class="num">#${p.numero}</span><p>${txt}</p>
      ${p.est !== 'cancelado' ? `<div class="pasos-ped"><span class="barra-p" style="width:${Math.max(0, k) * 28}%"></span>${PASOS.map((x, i) => `<div class="${i <= k ? 'on' : ''}"><i>${i < k ? '✓' : i + 1}</i>${x[1]}</div>`).join('')}</div>` : ''}
      <div class="resumen-ped" style="margin-top:18px;text-align:left">${p.items.map((i) => `<div><span>${i.c}× ${esc(i.n)} <small style="color:var(--suave)">(${esc(i.t)})</small></span></div>`).join('')}<div class="t"><span>Total</span><span>${RD(p.total)}</span></div></div>
      <p style="font-size:13px;margin-top:14px">Esta página se actualiza sola. Guárdala para ver cómo va tu pedido.</p></div>`;
    const wa = A?.tienda.whatsapp;
    $('#carPie').innerHTML = `${wa ? `<a class="btn claro" style="width:100%;margin-bottom:8px" target="_blank" rel="noopener" href="https://wa.me/${wa.length === 10 ? '1' + wa : wa}?text=${encodeURIComponent('Hola Frestqui, sobre mi pedido #' + p.numero)}">Escribir por WhatsApp</a>` : ''}<button class="btn rosa" id="otroPed">Seguir viendo el menú</button>`;
    $('#otroPed').addEventListener('click', () => abrir(false));
  };
  const tick = async () => { try { pintarS(await api(`/api/pedido/${id}?t=${encodeURIComponent(t)}`)); } catch (e) { $('#carCuerpo').innerHTML = `<div class="car-vacio"><p>${esc(e.message)}</p></div>`; clearInterval(seguirPedido.t); } };
  await tick();
  clearInterval(seguirPedido.t); seguirPedido.t = setInterval(() => { if (paso === 'seguimiento') tick(); }, 15000);
}

cargar().then(() => {
  if (params.get('pedido') && params.get('t')) seguirPedido(params.get('pedido'), params.get('t'), false);
});
