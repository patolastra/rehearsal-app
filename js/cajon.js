// La pantalla del cajón: mostrar, escribir, grabar, sacar fotos, buscar y borrar.
import { crearIdea, guardarIdea, leerIdeas, leerArchivo } from './datos.js';
import { crearOnda } from './onda.js';
import { empezar, rescatar } from './grabar.js';

const $ = id => document.getElementById(id);
const lista = $('ideas'), cajon = $('cajon'), texto = $('texto');
const BORRADOR = 'rehearsal-borrador';
let ideas = [];

// ---------- Ayudas ----------
const reloj = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const plano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function cuando(ms) {
  const d = new Date(ms), hoy = new Date(), dia = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const hace = Math.round((dia(hoy) - dia(d)) / 864e5);
  const fecha = hace === 0 ? 'hoy' : hace === 1 ? 'ayer' : hace > 1 && hace < 7
    ? d.toLocaleDateString('es-CL', { weekday: 'long' })
    : d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', ...(d.getFullYear() !== hoy.getFullYear() && { year: 'numeric' }) });
  return `${fecha} ${d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}
function crear(etiqueta, clase, contenido) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (contenido != null) e.textContent = contenido;
  return e;
}
const dibujo = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const TOCAR = dibujo('M7 4l13 8-13 8z'), PAUSA = dibujo('M6 4h4v16H6zM14 4h4v16h-4z');

let olvidar;
function avisar(mensaje, accion, alTocar) {
  clearTimeout(olvidar);
  const caja = crear('div', '', mensaje);
  if (accion) {
    const b = crear('button', '', accion);
    b.onclick = () => { $('aviso').replaceChildren(); alTocar(); };
    caja.append(b);
  }
  $('aviso').replaceChildren(caja);
  olvidar = setTimeout(() => $('aviso').replaceChildren(), accion ? 8000 : 5000);
}
const NO_GUARDO = 'No se guardó. Puede que falte espacio.';

let menuAbierto;
function cerrarMenu() { menuAbierto?.remove(); menuAbierto = null; }
function abrirMenu(boton, opciones) {
  cerrarMenu();
  const m = menuAbierto = crear('div', 'menu');
  m.setAttribute('role', 'menu');
  for (const [nombre, hacer] of opciones) {
    const b = crear('button', '', nombre);
    b.setAttribute('role', 'menuitem');
    b.onclick = () => { cerrarMenu(); hacer(); };
    m.append(b);
  }
  document.body.append(m);
  const r = boton.getBoundingClientRect();
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  m.style.top = `${r.top - m.offsetHeight - 4 > 8 ? r.top - m.offsetHeight - 4 : r.bottom + 4}px`;
  m.firstChild.focus({ preventScroll: true });
}
addEventListener('pointerdown', e => { if (menuAbierto && !menuAbierto.contains(e.target)) cerrarMenu(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape') cerrarMenu(); });
cajon.addEventListener('scroll', cerrarMenu, { passive: true });

function pedir(titulo, valor) {
  const d = $('editor'), campo = $('valor');
  d.querySelector('label').textContent = titulo;
  campo.value = valor;
  d.returnValue = 'no';
  d.showModal();
  campo.focus();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'si' ? campo.value.trim() : null), { once: true }));
}

// ---------- Escuchar: suena una sola a la vez ----------
const parlante = new Audio();
let sonando = null; // { id, avanzar, boton, dura, duracion }
const pintarBoton = (b, suena) => { b.innerHTML = suena ? PAUSA : TOCAR; b.setAttribute('aria-label', suena ? 'Pausar' : 'Escuchar'); };
function seguir() {
  if (!sonando) return;
  sonando.avanzar(parlante.currentTime / sonando.duracion);
  sonando.dura.textContent = reloj(parlante.currentTime);
  if (!parlante.paused) requestAnimationFrame(seguir);
}
function soltarSonido() {
  if (!sonando) return;
  parlante.pause();
  pintarBoton(sonando.boton, false);
  sonando.avanzar(0);
  sonando.dura.textContent = reloj(sonando.duracion);
  URL.revokeObjectURL(parlante.src);
  sonando = null;
}
parlante.onplay = () => { if (sonando) { pintarBoton(sonando.boton, true); seguir(); } };
parlante.onpause = () => { if (sonando) pintarBoton(sonando.boton, false); };
parlante.onended = soltarSonido;

async function cargar(control) {
  if (sonando?.id === control.id) return;
  soltarSonido();
  sonando = control;
  const archivo = await leerArchivo(control.id);
  if (!archivo) throw new Error('sin archivo');
  if (sonando !== control) return;
  parlante.src = URL.createObjectURL(archivo);
  await new Promise((r, mal) => { parlante.onloadedmetadata = r; parlante.onerror = mal; });
  // Lo grabado en el navegador no trae su duración: se le obliga a calcularla para poder saltar.
  if (!isFinite(parlante.duration)) {
    await new Promise(r => { parlante.ondurationchange = () => { if (isFinite(parlante.duration)) r(); }; parlante.currentTime = 1e7; setTimeout(r, 1500); });
    parlante.ondurationchange = null;
    parlante.currentTime = 0;
  }
  if (isFinite(parlante.duration)) control.duracion = parlante.duration;
}
const conSonido = f => async (...a) => { try { await f(...a); } catch (e) { if (e?.name !== 'AbortError') { soltarSonido(); avisar('No se pudo escuchar.'); } } };

// ---------- Mostrar ----------
function bloqueSonido(idea) {
  const fila = crear('div', 'sonido'), boton = crear('button', 'tocar'), caja = crear('div', 'onda'), dura = crear('span', 'dura', reloj(idea.duracion));
  pintarBoton(boton, false);
  fila.append(boton, caja, dura);
  const control = { id: idea.id, boton, dura, duracion: idea.duracion };
  const listo = {};
  const onda = crearOnda(caja, {
    picos: idea.picos,
    alMover: conSonido(async v => {
      listo.quiere = v; // al arrastrar, vale lo último
      await cargar(control);
      if (sonando !== control || listo.quiere == null) return;
      parlante.currentTime = listo.quiere * control.duracion;
      listo.quiere = null;
      seguirQuieto(control);
    }),
  });
  control.avanzar = onda.avanzar;
  boton.onclick = conSonido(async () => {
    if (sonando?.id === idea.id && !parlante.paused) return parlante.pause();
    await cargar(control);
    if (sonando === control) await parlante.play();
  });
  return fila;
}
function seguirQuieto(control) {
  control.avanzar(parlante.currentTime / control.duracion);
  control.dura.textContent = reloj(parlante.currentTime);
}

function bloqueImagen(idea) {
  const b = crear('button', 'ver'), img = crear('img');
  b.setAttribute('aria-label', idea.nombre || 'Ver imagen');
  img.alt = '';
  b.append(img);
  leerArchivo(idea.id).then(a => { if (a) img.src = URL.createObjectURL(a); }).catch(() => {});
  b.onclick = () => { $('visor').querySelector('img').src = img.src; $('visor').showModal(); };
  return b;
}
$('visor').onclick = () => $('visor').close();

const CLASES = { audio: 'audio', texto: 'texto', imagen: 'imagen foto' };
function bloque(idea) {
  const li = crear('li', `idea ${idea.clase}`);
  li.dataset.id = idea.id;
  if (idea.nombre) li.append(crear('div', 'nombre', idea.nombre));
  li.append(idea.clase === 'audio' ? bloqueSonido(idea) : idea.clase === 'imagen' ? bloqueImagen(idea) : crear('div', 'cuerpo', idea.texto));
  const t = crear('time', '', cuando(idea.creada));
  t.dateTime = new Date(idea.creada).toISOString();
  const mas = crear('button', 'mas', '⋯');
  mas.setAttribute('aria-label', 'Más opciones');
  mas.onclick = () => abrirMenu(mas, [
    idea.clase === 'texto' ? ['editar', () => cambiar(idea, 'texto', 'editar')] : ['nombre', () => cambiar(idea, 'nombre', 'nombre')],
    ['borrar', () => borrar(idea)],
  ]);
  li.append(t, mas);
  return li;
}
const abajo = () => { cajon.scrollTop = cajon.scrollHeight; };
function soltarImagenes(n) { for (const i of n.querySelectorAll('.ver img')) URL.revokeObjectURL(i.src); }
function filtrar() {
  const palabras = plano($('buscar').hidden ? '' : $('buscar').value).split(/\s+/).filter(Boolean);
  let hay = 0;
  for (const li of lista.children) {
    const i = ideas.find(x => x.id === li.dataset.id);
    const todo = plano([i.nombre, i.texto, i.notas, i.tipos.join(' '), CLASES[i.clase], cuando(i.creada)].join(' '));
    li.hidden = !palabras.every(p => todo.includes(p));
    if (!li.hidden) hay++;
  }
  $('vacio').hidden = hay > 0;
  lista.hidden = !hay;
  $('vacio').textContent = palabras.length ? 'nada con eso' : 'vacío';
}
function agregar(idea) {
  ideas.push(idea);
  ideas.sort((a, b) => a.creada - b.creada);
  const n = ideas.indexOf(idea);
  lista.insertBefore(bloque(idea), lista.children[n] || null);
  filtrar();
}
function sacar(idea) {
  if (sonando?.id === idea.id) soltarSonido();
  const li = [...lista.children].find(x => x.dataset.id === idea.id);
  if (li) { soltarImagenes(li); li.remove(); }
  ideas = ideas.filter(x => x !== idea);
  filtrar();
}
async function cambiar(idea, campo, titulo) {
  const v = await pedir(titulo, idea[campo]);
  if (v === null || v === idea[campo] || (campo === 'texto' && !v)) return;
  try { await guardarIdea({ ...idea, [campo]: v }); } catch (_) { return avisar(NO_GUARDO); }
  idea[campo] = v;
  if (sonando?.id === idea.id) soltarSonido();
  const li = [...lista.children].find(x => x.dataset.id === idea.id);
  if (!li) return;
  soltarImagenes(li);
  li.replaceWith(bloque(idea));
  filtrar();
}
async function borrar(idea) {
  try { await guardarIdea({ ...idea, borrada: Date.now() }); } catch (_) { return avisar(NO_GUARDO); }
  sacar(idea);
  avisar('Borrada', 'deshacer', () => devolver(idea));
}
async function devolver(idea) {
  idea.borrada = null;
  try { await guardarIdea(idea); agregar(idea); } catch (_) { avisar(NO_GUARDO); }
}
function nueva(idea) {
  if (!$('buscar').hidden) alternarBusqueda();
  agregar(idea);
  abajo();
}

// ---------- Escribir ----------
const conDedo = matchMedia('(pointer: coarse)');
function alEscribir() {
  $('guardar').disabled = !texto.value.trim();
  try { localStorage.setItem(BORRADOR, texto.value); } catch (_) {}
}
texto.addEventListener('input', alEscribir);
texto.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !conDedo.matches) { e.preventDefault(); $('escribir').requestSubmit(); }
});
let guardandoTexto = false;
$('escribir').addEventListener('submit', async e => {
  e.preventDefault();
  const v = texto.value.trim();
  if (!v || guardandoTexto) return;
  guardandoTexto = true;
  try {
    const idea = await crearIdea('texto', { texto: v });
    if (texto.value.trim() === v) texto.value = '';
    alEscribir();
    nueva(idea);
  } catch (_) { avisar(NO_GUARDO); } finally { guardandoTexto = false; }
  texto.focus();
});

// ---------- Grabar ----------
let grabacion = null, pidiendo = false;
const viva = { onda: null };
function mostrarGrabando(si) {
  $('escribir').hidden = $('acciones').hidden = si;
  $('grabando').hidden = $('acciones-grabando').hidden = !si;
  $('listo').disabled = $('descartar').disabled = false;
  viva.onda?.quitar();
  viva.onda = si ? crearOnda($('onda-viva'), { enVivo: true, color: '#FF6EB4' }) : null;
  $('van').textContent = '0:00';
}
$('grabar').onclick = async () => {
  if (pidiendo || grabacion) return;
  pidiendo = true;
  parlante.pause();
  try {
    grabacion = await empezar({
      alAvanzar(picos, s) { viva.onda?.cambiar(picos); $('van').textContent = reloj(Math.floor(s)); },
      alCortarse: () => { terminar(false); avisar('Se cortó el micrófono. Guardé lo que alcanzó.'); },
    });
    mostrarGrabando(true);
  } catch (e) {
    avisar(e.name === 'NotAllowedError' ? 'Falta el permiso del micrófono.' : e.name === 'NotFoundError' ? 'No hay micrófono.' : 'No se pudo grabar.');
  } finally { pidiendo = false; }
};
async function terminar(descartar) {
  if (!grabacion) return;
  $('listo').disabled = $('descartar').disabled = true;
  try {
    const idea = await grabacion.terminar(descartar ? Date.now() : null);
    grabacion = null;
    mostrarGrabando(false);
    if (descartar) avisar('Descartada', 'deshacer', () => devolver(idea));
    else nueva(idea);
  } catch (_) {
    $('listo').disabled = $('descartar').disabled = false;
    avisar(`${NO_GUARDO} Intenta de nuevo.`);
  }
}
$('listo').onclick = () => terminar(false);
$('descartar').onclick = () => terminar(true);
addEventListener('beforeunload', e => { if (grabacion) e.preventDefault(); });

// ---------- Fotos ----------
/** Baja el tamaño para que quepan muchas; si no se puede, guarda la original. */
async function achicar(archivo, lado = 2000) {
  try {
    const f = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    const k = Math.min(1, lado / Math.max(f.width, f.height));
    const c = crear('canvas');
    c.width = Math.round(f.width * k);
    c.height = Math.round(f.height * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(f, 0, 0, c.width, c.height);
    f.close();
    const chica = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    return chica && chica.size < archivo.size ? chica : archivo;
  } catch (_) { return archivo; }
}
$('foto').onclick = () => conDedo.matches
  ? abrirMenu($('foto'), [['cámara', () => $('camara').click()], ['galería', () => $('galeria').click()]])
  : $('galeria').click();
for (const id of ['camara', 'galeria']) $(id).onchange = async e => {
  const archivos = [...e.target.files];
  e.target.value = '';
  for (const a of archivos) {
    try { nueva(await crearIdea('imagen', {}, await achicar(a))); } catch (_) { avisar(NO_GUARDO); }
  }
};

// ---------- Buscar ----------
function alternarBusqueda() {
  const b = $('buscar'), abrir = b.hidden;
  b.hidden = !abrir;
  b.value = '';
  $('lupa').setAttribute('aria-expanded', abrir);
  $('lupa').setAttribute('aria-label', abrir ? 'Cerrar la búsqueda' : 'Buscar');
  $('lupa').innerHTML = abrir ? dibujo('M5 5l14 14M19 5L5 19') : '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/></svg>';
  filtrar();
  if (abrir) b.focus(); else abajo();
}
$('lupa').onclick = alternarBusqueda;
$('buscar').addEventListener('input', filtrar);
$('buscar').addEventListener('keydown', e => { if (e.key === 'Escape') alternarBusqueda(); });

// ---------- Abrir ----------
window.anotarContexto = () => grabacion ? 'Cajón, grabando' : $('buscar').hidden ? 'Cajón' : `Cajón, buscando "${$('buscar').value}"`;
(async () => {
  try { texto.value = localStorage.getItem(BORRADOR) || ''; } catch (_) {}
  alEscribir();
  try {
    const rescatadas = await rescatar().catch(() => 0);
    ideas = await leerIdeas();
    lista.replaceChildren(...ideas.map(bloque));
    filtrar();
    abajo();
    if (rescatadas) avisar('Recuperé una grabación que quedó a medias.');
  } catch (_) { avisar('No se pudo abrir el cajón. Cierra la app y ábrela de nuevo.'); }
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  document.documentElement.dataset.lista = 'si';
})();
