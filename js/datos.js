// Lo único que sabe dónde se guardan las ideas. Hoy: solo en este aparato. La nube se conecta aquí, sin tocar las pantallas.
const BASE = 'rehearsal', VERSION = 1;
let abierta;

function base() {
  return abierta ??= new Promise((bien, mal) => {
    const p = indexedDB.open(BASE, VERSION);
    p.onupgradeneeded = () => {
      const b = p.result;
      b.createObjectStore('ideas', { keyPath: 'id' });
      b.createObjectStore('archivos', { keyPath: 'id' });
      b.createObjectStore('pedazos', { autoIncrement: true });
      b.createObjectStore('anotaciones', { keyPath: 'id' });
    };
    p.onsuccess = () => bien(p.result);
    p.onerror = () => { abierta = null; mal(p.error); };
  });
}
async function hacer(almacenes, modo, trabajo) {
  const b = await base();
  return new Promise((bien, mal) => {
    const t = b.transaction(almacenes, modo);
    let pedido;
    t.oncomplete = () => bien(pedido?.result);
    t.onerror = t.onabort = () => mal(t.error || new Error('No se guardó'));
    pedido = trabajo(...almacenes.map(a => t.objectStore(a)));
  });
}

export const nuevoId = () => `${Date.now().toString(36)}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`;

/** Una idea: { id, clase: 'audio'|'texto'|'imagen', creada, cambiada, borrada, nombre, texto, notas, tipos, duracion, picos } */
export async function guardarIdea(idea, archivo) {
  idea.cambiada = Date.now();
  await hacer(['ideas', 'archivos'], 'readwrite', (i, a) => {
    if (archivo) a.put({ id: idea.id, archivo });
    return i.put(idea);
  });
  return idea;
}
export const crearIdea = (clase, datos, archivo) => guardarIdea({
  id: nuevoId(), clase, creada: Date.now(), borrada: null, nombre: '', texto: '', notas: '', tipos: [], ...datos,
}, archivo);

export const leerIdeas = async () => (await hacer(['ideas'], 'readonly', i => i.getAll()))
  .filter(i => !i.borrada).sort((a, b) => a.creada - b.creada);
export const leerArchivo = async id => (await hacer(['archivos'], 'readonly', a => a.get(id)))?.archivo;

// Mientras se graba, cada pedazo queda guardado: si la app se cierra, la grabación no se pierde.
export const guardarPedazo = (grabacion, tipo, pedazo) =>
  hacer(['pedazos'], 'readwrite', p => p.add({ grabacion, tipo, pedazo, cuando: Date.now() }));
export const leerPedazos = () => hacer(['pedazos'], 'readonly', p => p.getAll());
/** Borra solo los de esa grabación: los de otra que falló siguen ahí para rescatarla. */
export const borrarPedazos = grabacion => hacer(['pedazos'], 'readwrite', p => {
  p.openCursor().onsuccess = e => {
    const c = e.target.result;
    if (!c) return;
    if (c.value.grabacion === grabacion) c.delete();
    c.continue();
  };
});

export const guardarAnotacion = a => hacer(['anotaciones'], 'readwrite', n => n.put(a));
export const leerAnotaciones = () => hacer(['anotaciones'], 'readonly', n => n.getAll());
