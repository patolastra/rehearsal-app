// Grabar del micrófono sin perder nada: guarda cada segundo y rescata lo que quedó a medias.
import { guardarPedazo, leerPedazos, borrarPedazos, crearIdea, nuevoId } from './datos.js';

const CADA = 50, MAX_PICOS = 600;
const FORMATOS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

const achicar = p => p.length <= MAX_PICOS ? p : Array.from({ length: MAX_PICOS }, (_, i) => {
  const t = p.slice(Math.floor(i * p.length / MAX_PICOS), Math.floor((i + 1) * p.length / MAX_PICOS));
  return Math.max(...t);
});
const redondear = p => p.map(v => Math.round(v * 1000) / 1000);

/** Mide el audio ya guardado: su duración y su onda de verdad, no lo que se alcanzó a ver mientras se grababa. */
export async function medir(archivo) {
  const c = new OfflineAudioContext(1, 1, 22050);
  const a = await c.decodeAudioData(await archivo.arrayBuffer());
  const d = a.getChannelData(0), n = Math.min(MAX_PICOS, Math.max(1, Math.ceil(a.duration * 20))), picos = [];
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let k = Math.floor(i * d.length / n), f = Math.floor((i + 1) * d.length / n); k < f; k++) m = Math.max(m, Math.abs(d[k]));
    picos.push(m);
  }
  return { duracion: a.duration, picos: redondear(picos) };
}

export async function empezar({ alAvanzar, alCortarse }) {
  // Se crea con el toque mismo: si se espera al permiso, el celular puede dejarlo dormido y la onda no se mueve.
  const contexto = new AudioContext();
  contexto.resume().catch(() => {});
  // Sin filtros de llamada: se comen la guitarra y los coros.
  const micro = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    .catch(e => { contexto.close(); throw e; });
  let soltar = () => {}, reloj, pantalla, entrada;
  const apagar = () => { clearInterval(reloj); micro.getTracks().forEach(t => t.stop()); entrada?.disconnect(); if (contexto.state !== 'closed') contexto.close(); pantalla?.release?.().catch(() => {}); soltar(); };
  try {
    await new Promise(listo => {
      if (!navigator.locks) return listo();
      navigator.locks.request('grabando', () => { listo(); return new Promise(r => { soltar = r; }); });
    });
    const mimeType = FORMATOS.find(f => MediaRecorder.isTypeSupported(f));
    const maquina = new MediaRecorder(micro, { ...(mimeType && { mimeType }), audioBitsPerSecond: 128000 });
    const id = nuevoId(), pedazos = [], picos = [], guardados = [];
    maquina.ondataavailable = e => {
      if (!e.data.size) return;
      pedazos.push(e.data);
      guardados.push(guardarPedazo(id, maquina.mimeType, e.data).catch(() => {}));
    };
    contexto.resume().catch(() => {});
    const oido = contexto.createAnalyser(), muestra = new Float32Array(oido.fftSize = 2048);
    entrada = contexto.createMediaStreamSource(micro); // se guarda: suelta, el navegador puede apagarla
    entrada.connect(oido);
    maquina.start(1000);
    const inicio = performance.now(), creada = Date.now();
    reloj = setInterval(() => {
      oido.getFloatTimeDomainData(muestra);
      let m = 0;
      for (const v of muestra) m = Math.max(m, Math.abs(v));
      const van = performance.now() - inicio;
      while (picos.length < van / CADA) picos.push(m);
      alAvanzar(picos, van / 1000);
    }, CADA);
    navigator.wakeLock?.request('screen').then(p => { pantalla = p; }).catch(() => {});
    let fin, duracion;
    const terminar = (borrada = null) => fin ??= new Promise((bien, mal) => {
      duracion ??= (performance.now() - inicio) / 1000;
      const cerrar = async () => {
        apagar();
        try {
          await Promise.all(guardados);
          const idea = await crearIdea('audio', { id, creada, duracion, picos: redondear(achicar(picos)), borrada }, new Blob(pedazos, { type: maquina.mimeType }));
          await borrarPedazos(id);
          bien(idea);
        } catch (e) { fin = null; mal(e); } // se puede volver a intentar
      };
      if (maquina.state === 'inactive') return cerrar();
      maquina.onstop = cerrar;
      maquina.stop();
    });
    // Una llamada o el sistema pueden quitar el micrófono: se guarda lo que alcanzó.
    micro.getAudioTracks()[0].addEventListener('ended', () => { if (!fin) alCortarse(); });
    return { terminar };
  } catch (e) { apagar(); throw e; }
}

/** Al abrir: si quedó una grabación a medias, la convierte en idea. */
export async function rescatar() {
  const trabajo = async llave => {
    if (llave === null) return 0; // se está grabando en otra ventana
    const todos = await leerPedazos();
    if (!todos.length) return 0;
    const grupos = Map.groupBy ? Map.groupBy(todos, p => p.grabacion) : todos.reduce((m, p) => m.set(p.grabacion, [...(m.get(p.grabacion) || []), p]), new Map());
    for (const [id, partes] of grupos) {
      const archivo = new Blob(partes.map(p => p.pedazo), { type: partes[0].tipo });
      const medidas = await medir(archivo).catch(() => ({ duracion: partes.length, picos: [] }));
      await crearIdea('audio', { id, creada: partes[0].cuando, ...medidas, medida: medidas.picos.length > 0 }, archivo);
      await borrarPedazos(id);
    }
    return grupos.size;
  };
  return navigator.locks ? navigator.locks.request('grabando', { ifAvailable: true }, trabajo) : trabajo();
}
