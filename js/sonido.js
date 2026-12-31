// Escuchar una idea. Suena una sola a la vez; si la misma se ve en dos lugares, las dos ondas avanzan juntas.
import { leerArchivo } from './datos.js';
import { crearOnda } from './onda.js';
import { reloj, crear, dibujo } from './util.js';

const TOCAR = dibujo('M7 4l13 8-13 8z'), PAUSA = dibujo('M6 4h4v16H6zM14 4h4v16h-4z');
const parlante = new Audio(), vistas = new Set();
let actual = null; // { id, duracion, carga }
let alFallar = () => {};
export const siFalla = f => { alFallar = f; };

function pintar() {
  for (const v of vistas) {
    if (v.puesta && !v.fila.isConnected) { v.onda.quitar(); vistas.delete(v); continue; }
    v.puesta ||= v.fila.isConnected;
    const mia = actual?.id === v.id, suena = mia && !parlante.paused;
    if (v.suena !== suena) {
      v.suena = suena;
      v.boton.innerHTML = suena ? PAUSA : TOCAR;
      v.boton.setAttribute('aria-label', suena ? 'Pausar' : 'Escuchar');
    }
    const t = mia ? parlante.currentTime : 0;
    v.onda.avanzar(mia ? t / actual.duracion : 0);
    v.dura.textContent = reloj(mia && (t || suena) ? t : v.duracion);
  }
}
function seguir() { pintar(); if (!parlante.paused) requestAnimationFrame(seguir); }
parlante.addEventListener('play', seguir);
parlante.addEventListener('pause', pintar);
parlante.addEventListener('ended', () => { parlante.currentTime = 0; pintar(); });

/** La onda y la duración medidas del archivo reemplazan a las del momento, sin cortar lo que suena. */
export function corregir(id, { picos, duracion }) {
  for (const v of vistas) if (v.id === id) { v.duracion = duracion; v.onda.cambiar(picos); }
  if (actual?.id === id && !isFinite(parlante.duration)) actual.duracion = duracion;
  pintar();
}
export const pausar = () => parlante.pause();
/** Suelta el sonido; con id, solo si es esa idea. */
export function soltar(id) {
  if (!actual || (id && actual.id !== id)) return;
  parlante.pause();
  if (parlante.src) URL.revokeObjectURL(parlante.src);
  actual = null;
  pintar();
}
function cargar(id, duracion) {
  if (actual?.id === id) return actual.carga;
  soltar();
  const yo = actual = { id, duracion };
  return yo.carga = (async () => {
    const archivo = await leerArchivo(id);
    if (actual !== yo) return false;
    if (!archivo) throw new Error('sin archivo');
    await new Promise((r, mal) => { parlante.onloadedmetadata = r; parlante.onerror = mal; parlante.src = URL.createObjectURL(archivo); });
    // Lo grabado en el navegador no trae su duración: vale la que se midió. No saltar al final para averiguarla, que corta el sonido.
    if (isFinite(parlante.duration)) yo.duracion = parlante.duration;
    return actual === yo;
  })();
}
const cuidar = f => async (...a) => { try { await f(...a); } catch (e) { if (e?.name !== 'AbortError') { soltar(); alFallar(); } } };

export function bloqueSonido(idea, color) {
  const fila = crear('div', 'sonido'), boton = crear('button', 'tocar'), caja = crear('div', 'onda'), dura = crear('span', 'dura');
  fila.append(boton, caja, dura);
  let quiere = null;
  const onda = crearOnda(caja, {
    picos: idea.picos, ...color,
    alMover: cuidar(async v => {
      quiere = v; // al arrastrar, vale lo último
      if (!await cargar(idea.id, idea.duracion) || quiere === null) return;
      parlante.currentTime = quiere * actual.duracion;
      quiere = null;
      pintar();
    }),
  });
  boton.onclick = cuidar(async () => {
    if (actual?.id === idea.id && !parlante.paused) return parlante.pause();
    if (await cargar(idea.id, idea.duracion)) await parlante.play();
  });
  vistas.add({ id: idea.id, duracion: idea.duracion, fila, boton, dura, onda });
  pintar();
  return fila;
}
