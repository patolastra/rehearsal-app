// La idea abierta al lado, en el computador: escuchar o ver, nombre, tipo y notas. Se guarda sola al escribir.
import { bloqueSonido } from './sonido.js';
import { cuando, crear } from './util.js';
import { apartar, soltarApartado } from './datos.js';

const COLOR = { audio: '#FF6EB4', texto: '#C8FF4D', imagen: '#4DE3F7' };
const TENUE = { color: COLOR.audio, tenue: 'rgba(255,110,180,.4)' };
let pendiente = null; // { idea, cambios, reloj }

/**
 * acciones: { guardar(idea, cambios), imagen(idea), menu(boton, opciones), borrar(idea), tipos(), nuevoTipo(), editarTipos() }
 */
export function crearDetalle(lugar, acciones) {
  async function vaciar() {
    if (!pendiente) return;
    const { idea, cambios, reloj } = pendiente;
    clearTimeout(reloj);
    pendiente = null;
    if (await acciones.guardar(idea, cambios) && !pendiente) soltarApartado();
  }
  function anotar(idea, campo, valor) {
    if (pendiente && pendiente.idea !== idea) vaciar();
    pendiente ??= { idea, cambios: {} };
    pendiente.cambios[campo] = valor;
    apartar(idea.id, pendiente.cambios);
    clearTimeout(pendiente.reloj);
    pendiente.reloj = setTimeout(vaciar, 400);
  }
  addEventListener('pagehide', vaciar);
  document.addEventListener('visibilitychange', () => { if (document.hidden) vaciar(); });

  function campo(idea, cual, etiqueta, clase) {
    const t = crear('textarea', clase);
    t.rows = 1;
    t.value = idea[cual];
    t.placeholder = etiqueta;
    t.setAttribute('aria-label', etiqueta);
    // Una idea de texto no puede quedar vacía: para eso está borrar.
    t.oninput = () => { if (cual !== 'texto' || t.value.trim()) anotar(idea, cual, cual === 'nombre' ? t.value.replace(/\n/g, ' ') : t.value); };
    t.onblur = () => { vaciar(); if (cual === 'texto' && !t.value.trim()) t.value = idea.texto; };
    if (cual === 'nombre') t.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } };
    return t;
  }
  function filaTipos(idea) {
    const fila = crear('div', 'tipos');
    const poner = tipos => { acciones.guardar(idea, { tipos }); fila.replaceWith(filaTipos(idea)); };
    for (const t of idea.tipos) {
      const b = crear('button', 'tipo si', t);
      b.setAttribute('aria-label', `Quitar ${t}`);
      b.title = 'quitar';
      b.onclick = () => poner(idea.tipos.filter(x => x !== t));
      fila.append(b);
    }
    const mas = crear('button', 'tipo', '+ tipo');
    mas.onclick = () => acciones.menu(mas, [
      ...acciones.tipos().filter(t => !idea.tipos.includes(t)).map(t => [t, () => poner([...idea.tipos, t])]),
      ['nuevo…', async () => { const t = await acciones.nuevoTipo(); if (t && !idea.tipos.includes(t)) poner([...idea.tipos, t]); }],
      ['cambiar la lista…', acciones.editarTipos],
    ]);
    fila.append(mas);
    return fila;
  }
  return {
    vaciar,
    mostrar(idea) {
      vaciar();
      lugar.replaceChildren();
      if (!idea) return;
      lugar.dataset.id = idea.id;
      const arriba = crear('div', 'arriba'), nombre = campo(idea, 'nombre', 'nombre', 'titulo'), mas = crear('button', 'icono', '⋯');
      nombre.style.color = COLOR[idea.clase];
      mas.setAttribute('aria-label', 'Más opciones');
      mas.onclick = () => acciones.menu(mas, [['borrar', () => acciones.borrar(idea)]]);
      arriba.append(nombre, mas);
      lugar.append(arriba, crear('time', '', cuando(idea.creada)),
        idea.clase === 'audio' ? bloqueSonido(idea, TENUE) : idea.clase === 'imagen' ? acciones.imagen(idea) : campo(idea, 'texto', 'texto', 'escrito'),
        filaTipos(idea), campo(idea, 'notas', 'notas', 'notas'));
    },
  };
}
