// La pantalla del cajón: mostrar, escribir, grabar, sacar fotos, arrastrar, buscar y borrar.
import { crearIdea, cambiarIdea, leerIdeas, leerArchivo, leerAjuste, guardarAjuste, recuperarApartado } from './datos.js';
import { crearOnda } from './onda.js';
import { bloqueSonido, pausar, soltar, siFalla, corregir } from './sonido.js';
import { crearDetalle } from './detalle.js';
import { empezar, rescatar, medir } from './grabar.js';
import { reloj, plano, cuando, crear, dibujo } from './util.js';

const $ = id => document.getElementById(id);
const lista = $('ideas'), cajon = $('cajon'), texto = $('texto');
const BORRADOR = 'rehearsal-borrador';
const ancha = matchMedia('(min-width: 900px)'); // con espacio para la idea abierta al lado
let ideas = [], tipos = [], tipoActivo = null, elegida = null;

// ---------- Ayudas ----------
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
siFalla(() => avisar('No se pudo escuchar.'));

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

function pedir(titulo, valor, corto = false) {
  const d = $('editor'), campo = $('valor');
  d.querySelector('label').textContent = titulo;
  campo.value = valor;
  // Ctrl + Enter guarda siempre; si es de una línea, basta Enter.
  campo.onkeydown = e => {
    if (e.key !== 'Enter' || e.isComposing || !(e.ctrlKey || e.metaKey || (corto && !e.shiftKey))) return;
    e.preventDefault();
    d.close('si');
  };
  d.returnValue = 'no';
  d.showModal();
  campo.focus();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'si' ? campo.value.trim() : null), { once: true }));
}

// ---------- Mostrar ----------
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
  li.tabIndex = 0;
  li.onclick = e => { if (!e.target.closest('.mas')) elegir(idea); };
  li.onkeydown = e => { if (e.key === 'Enter' && e.target === li) elegir(idea); };
  if (idea === elegida) li.classList.add('elegida');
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
  const palabras = plano($('buscar').value).split(/\s+/).filter(Boolean);
  let hay = 0;
  for (const li of lista.children) {
    const i = ideas.find(x => x.id === li.dataset.id);
    const todo = plano([i.nombre, i.texto, i.notas, i.tipos.join(' '), CLASES[i.clase], cuando(i.creada)].join(' '));
    li.hidden = !palabras.every(p => todo.includes(p)) || (tipoActivo !== null && !i.tipos.includes(tipoActivo));
    if (!li.hidden) hay++;
  }
  $('vacio').hidden = hay > 0;
  lista.hidden = !hay;
  $('vacio').textContent = palabras.length || tipoActivo !== null ? 'nada con eso' : 'vacío';
}
function agregar(idea) {
  ideas.push(idea);
  ideas.sort((a, b) => a.creada - b.creada);
  const n = ideas.indexOf(idea);
  lista.insertBefore(bloque(idea), lista.children[n] || null);
  filtrar();
}
const filaDe = idea => [...lista.children].find(x => x.dataset.id === idea.id);
function sacar(idea) {
  soltar(idea.id);
  const li = filaDe(idea);
  if (elegida === idea) {
    const visibles = [...lista.children].filter(x => !x.hidden), n = visibles.indexOf(li);
    const otra = visibles[n + 1] || visibles[n - 1];
    elegida = null;
    elegir(ideas.find(x => x.id === otra?.dataset.id) || null);
  }
  if (li) { soltarImagenes(li); li.remove(); }
  ideas = ideas.filter(x => x !== idea);
  filtrar();
}
/** Un solo camino para cambiar una idea, venga del menú o de la idea abierta. */
async function guardar(idea, cambios) {
  Object.assign(idea, cambios);
  const li = filaDe(idea);
  if (li) { soltarImagenes(li); li.replaceWith(bloque(idea)); }
  filtrar();
  if (cambios.tipos) pintarFiltros();
  try { await cambiarIdea(idea.id, cambios); return true; } catch (_) { avisar(NO_GUARDO); return false; }
}
async function cambiar(idea, campo, titulo) {
  const v = await pedir(titulo, idea[campo], campo === 'nombre');
  if (v === null || v === idea[campo] || (campo === 'texto' && !v)) return;
  await guardar(idea, { [campo]: v });
  if (elegida === idea && ancha.matches) detalle.mostrar(idea);
}
async function borrar(idea) {
  await detalle.vaciar();
  try { await cambiarIdea(idea.id, { borrada: Date.now() }); } catch (_) { return avisar(NO_GUARDO); }
  sacar(idea);
  avisar('Borrada', 'deshacer', () => devolver(idea));
}
async function devolver(idea) {
  try { await cambiarIdea(idea.id, { borrada: null }); } catch (_) { return avisar(NO_GUARDO); }
  idea.borrada = null;
  agregar(idea);
  elegir(idea);
}
function nueva(idea) {
  tipoActivo = null;
  pintarFiltros();
  cerrarBusqueda();
  agregar(idea);
  elegir(idea);
  abajo();
}

// ---------- La idea abierta al lado (computador) ----------
const detalle = crearDetalle($('detalle'), {
  guardar, borrar, imagen: bloqueImagen, menu: abrirMenu, tipos: () => tipos,
  async nuevoTipo() {
    const t = (await pedir('nuevo tipo', '', true))?.toLowerCase().replace(/\s+/g, ' ');
    if (t && !tipos.includes(t)) await guardarTipos([...tipos, t]);
    return t;
  },
  async editarTipos() {
    const v = await pedir('tipos, uno por línea', tipos.join('\n'));
    if (v !== null) await guardarTipos([...new Set(v.toLowerCase().split('\n').map(t => t.trim()).filter(Boolean))]);
  },
});
function elegir(idea) {
  if (!ancha.matches || idea === elegida) return;
  elegida = idea;
  for (const li of lista.children) li.classList.toggle('elegida', li.dataset.id === idea?.id);
  soltarImagenes($('detalle'));
  detalle.mostrar(idea);
}
function acomodar() {
  if (ancha.matches) { const i = elegida || ideas.at(-1) || null; elegida = null; elegir(i); return; }
  detalle.mostrar(null);
  for (const li of lista.children) li.classList.remove('elegida');
}
ancha.addEventListener('change', acomodar);
// Flechas: ordenar una tras otra sin soltar el teclado.
addEventListener('keydown', e => {
  if (!ancha.matches || !['ArrowUp', 'ArrowDown'].includes(e.key) || e.target.closest('input, textarea, dialog, .menu')) return;
  const visibles = [...lista.children].filter(x => !x.hidden), n = visibles.findIndex(x => x.dataset.id === elegida?.id);
  const li = visibles[n + (e.key === 'ArrowUp' ? -1 : 1)];
  e.preventDefault();
  if (!li) return;
  elegir(ideas.find(x => x.id === li.dataset.id));
  li.focus({ preventScroll: true });
  li.scrollIntoView({ block: 'nearest' });
});

// ---------- Tipos ----------
async function guardarTipos(nuevos) {
  tipos = nuevos;
  pintarFiltros();
  try { await guardarAjuste('tipos', tipos); } catch (_) { avisar(NO_GUARDO); }
}
function pintarFiltros() {
  // Un tipo que salió de la lista se sigue viendo mientras alguna idea lo tenga.
  const todos = [...new Set([...tipos, ...ideas.flatMap(i => i.tipos)])];
  if (tipoActivo !== null && !todos.includes(tipoActivo)) { tipoActivo = null; filtrar(); }
  $('filtros').replaceChildren(...[null, ...todos].map(t => {
    const b = crear('button', 'tipo' + (t === tipoActivo ? ' si' : ''), t ?? 'todo');
    b.setAttribute('aria-pressed', t === tipoActivo);
    b.onclick = () => { tipoActivo = t; pintarFiltros(); filtrar(); abajo(); };
    return b;
  }));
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
  pausar();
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
    remedir([idea]);
  } catch (_) {
    $('listo').disabled = $('descartar').disabled = false;
    avisar(`${NO_GUARDO} Intenta de nuevo.`);
  }
}
/** Mide desde el archivo las grabaciones que faltan, de a una. También repara las que quedaron sin onda. */
async function remedir(cuales) {
  for (const idea of cuales.filter(i => i.clase === 'audio' && !i.medida && i.duracion < 900)) {
    try {
      const real = await medir(await leerArchivo(idea.id));
      const cambios = { ...real, medida: true, alGrabar: { duracion: idea.duracion, onda: Math.max(0, ...idea.picos) } };
      Object.assign(idea, cambios);
      corregir(idea.id, real);
      await cambiarIdea(idea.id, cambios);
    } catch (_) {} // se vuelve a intentar al abrir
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
const AUDIO = /\.(mp3|wav|m4a|aac|ogg|opus|flac|webm)$/i, IMAGEN = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
/** Cuánto dura, sin abrirlo entero: uno muy largo llenaría la memoria, así que entra sin dibujo de onda. */
const largo = archivo => new Promise(r => {
  const a = new Audio(), u = URL.createObjectURL(archivo), fin = d => { URL.revokeObjectURL(u); r(isFinite(d) ? d : 0); };
  a.preload = 'metadata';
  a.onloadedmetadata = () => fin(a.duration);
  a.onerror = () => fin(0);
  a.src = u;
});
async function traer(archivos, conNombre) {
  let ajenos = 0;
  for (const a of archivos) {
    const nombre = conNombre ? a.name.replace(/\.[^.]+$/, '') : '';
    const clase = a.type.startsWith('image/') || IMAGEN.test(a.name) ? 'imagen' : a.type.startsWith('audio/') || AUDIO.test(a.name) ? 'audio' : null;
    if (!clase) { ajenos++; continue; }
    let datos = { nombre }, archivo = a;
    if (clase === 'imagen') archivo = await achicar(a);
    else try { const d = await largo(a); Object.assign(datos, d > 1800 ? { duracion: d, picos: [] } : await medir(a), { medida: true }); } catch (_) { avisar(`No pude abrir ${a.name}.`); continue; }
    try { nueva(await crearIdea(clase, datos, archivo)); } catch (_) { avisar(NO_GUARDO); }
  }
  if (ajenos) avisar('Solo audios e imágenes.');
}
for (const id of ['camara', 'galeria']) $(id).onchange = async e => {
  const archivos = [...e.target.files];
  e.target.value = '';
  await traer(archivos, false);
};
const traeArchivos = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragover', e => { if (!traeArchivos(e)) return; e.preventDefault(); document.body.classList.add('soltando'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('soltando'); });
addEventListener('drop', e => {
  if (!traeArchivos(e)) return;
  e.preventDefault();
  document.body.classList.remove('soltando');
  traer([...e.dataTransfer.files], true);
});

// ---------- Buscar ----------
const buscando = () => document.body.classList.contains('buscando');
function alternarBusqueda() {
  const abrir = document.body.classList.toggle('buscando');
  $('buscar').value = '';
  $('lupa').setAttribute('aria-expanded', abrir);
  $('lupa').setAttribute('aria-label', abrir ? 'Cerrar la búsqueda' : 'Buscar');
  $('lupa').innerHTML = abrir ? dibujo('M5 5l14 14M19 5L5 19') : '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/></svg>';
  filtrar();
  if (abrir) $('buscar').focus(); else abajo();
}
function cerrarBusqueda() {
  if (buscando()) return alternarBusqueda();
  $('buscar').value = '';
  filtrar();
}
$('lupa').onclick = alternarBusqueda;
$('buscar').addEventListener('input', filtrar);
$('buscar').addEventListener('keydown', e => { if (e.key === 'Escape') cerrarBusqueda(); });

// ---------- Abrir ----------
// Para que una anotación sobre un audio diga por qué falla, sin preguntarle nada a quien anota.
window.anotarIdea = id => {
  const i = ideas.find(x => x.id === id), r = n => Math.round(n * 100) / 100;
  if (i?.clase !== 'audio') return '';
  return `dura ${r(i.duracion)} s, onda ${r(Math.max(0, ...i.picos))}${i.alGrabar ? `, al grabar ${r(i.alGrabar.duracion)} s y onda ${r(i.alGrabar.onda)}` : ''}, ${i.medida ? 'medida' : 'sin medir'}`;
};
window.anotarContexto = () => grabacion ? 'Cajón, grabando' : `Cajón${$('buscar').value ? `, buscando "${$('buscar').value}"` : ''}${tipoActivo ? `, filtro ${tipoActivo}` : ''}${elegida && ancha.matches ? `, abierta ${elegida.clase} ${elegida.id}` : ''}`;
(async () => {
  try { texto.value = localStorage.getItem(BORRADOR) || ''; } catch (_) {}
  alEscribir();
  try {
    const rescatadas = await rescatar().catch(() => 0);
    await recuperarApartado().catch(() => {});
    [ideas, tipos] = await Promise.all([leerIdeas(), leerAjuste('tipos', ['guitarra', 'armonía', 'melodía', 'letra'])]);
    pintarFiltros();
    lista.replaceChildren(...ideas.map(bloque));
    filtrar();
    abajo();
    acomodar();
    remedir(ideas);
    if (rescatadas) avisar('Recuperé una grabación que quedó a medias.');
  } catch (_) { avisar('No se pudo abrir el cajón. Cierra la app y ábrela de nuevo.'); }
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) {
    // Una versión nueva se toma sola, salvo que se esté grabando o escribiendo: entonces queda para la próxima.
    const habia = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const ocupado = grabacion || pidiendo || document.querySelector('dialog[open], #anotador') || document.activeElement?.matches('input, textarea');
      if (habia && !ocupado) location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(s => document.addEventListener('visibilitychange', () => { if (!document.hidden) s.update().catch(() => {}); })).catch(() => {});
  }
  document.documentElement.dataset.lista = 'si';
})();
