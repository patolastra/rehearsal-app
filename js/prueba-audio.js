// Diagnóstico: graba de varias maneras en este aparato y revisa las últimas grabaciones. No guarda ni cambia nada.
import { leerIdeas, leerArchivo } from './datos.js';

const pausa = ms => new Promise(r => setTimeout(r, ms));
const r = n => Number.isFinite(n) ? Math.round(n * 1000) / 1000 : String(n);
const LIMPIO = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
const WEBM = 'audio/webm;codecs=opus', SEGUNDOS = 4;
const MANERAS = [
  ['como la app', LIMPIO, true, 1000, WEBM],
  ['sin medidor', LIMPIO, false, 1000, WEBM],
  ['sin medidor ni pedazos', LIMPIO, false, 0, WEBM],
  ['con filtros', true, true, 1000, WEBM],
  ['con filtros, sin medidor', true, false, 0, WEBM],
  ['mp4', LIMPIO, false, 0, 'audio/mp4'],
];

/** Qué trae de verdad un archivo: duración, volumen y en qué parte deja de sonar. */
async function mirar(archivo) {
  try {
    const a = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await archivo.arrayBuffer());
    const d = a.getChannelData(0);
    let max = 0, suma = 0, ultimo = 0;
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); suma += v * v; if (v > max) max = v; if (v > 0.003) ultimo = i; }
    return `archivo ${r(a.duration)} s, max ${r(max)}, medio ${r(Math.sqrt(suma / d.length))}, suena hasta ${r(ultimo / a.sampleRate)} s, ${a.numberOfChannels} canal`;
  } catch (e) { return `no se abre: ${e.name} ${e.message}`; }
}
/** Lo toca de principio a fin y mide cuánto alcanzó a sonar. */
async function escuchar(archivo, tope) {
  const p = new Audio(), u = URL.createObjectURL(archivo), t = performance.now();
  try {
    const fin = new Promise(ok => { p.onended = () => ok('terminó'); p.onerror = () => ok(`error ${p.error?.code} ${p.error?.message}`); p.onpause = () => { if (!p.ended) ok('se pausó solo'); }; });
    p.src = u;
    await p.play();
    const como = await Promise.race([fin, pausa(tope * 1000).then(() => 'no terminó')]);
    return `escuchado: ${como}, llegó a ${r(p.currentTime)} s en ${r((performance.now() - t) / 1000)} s, dice durar ${r(p.duration)}`;
  } catch (e) { return `no suena: ${e.name} ${e.message}`; } finally { p.onpause = null; p.pause(); URL.revokeObjectURL(u); }
}
async function grabar([nombre, audio, medidor, cada, tipo]) {
  if (!MediaRecorder.isTypeSupported(tipo)) return `${nombre}: ${tipo} no existe aquí`;
  let micro, c, reloj;
  try {
    c = medidor ? new AudioContext() : null;
    micro = await navigator.mediaDevices.getUserMedia({ audio });
    const pista = micro.getAudioTracks()[0], s = pista.getSettings(), pedazos = [];
    let vivo = 0, cortes = 0, entrada;
    pista.onmute = () => cortes++;
    if (c) {
      await c.resume();
      const o = c.createAnalyser(), m = new Float32Array(o.fftSize = 2048);
      entrada = c.createMediaStreamSource(micro);
      entrada.connect(o);
      reloj = setInterval(() => { o.getFloatTimeDomainData(m); for (const v of m) vivo = Math.max(vivo, Math.abs(v)); }, 50);
    }
    const g = new MediaRecorder(micro, { mimeType: tipo, audioBitsPerSecond: 128000 });
    g.ondataavailable = e => { if (e.data.size) pedazos.push(e.data); };
    const t = performance.now();
    cada ? g.start(cada) : g.start();
    await pausa(SEGUNDOS * 1000);
    const van = (performance.now() - t) / 1000;
    await new Promise(ok => { g.onstop = ok; g.stop(); });
    const archivo = new Blob(pedazos, { type: g.mimeType });
    const estado = c?.state;
    entrada?.disconnect();
    return { archivo, texto: `${nombre}: grabó ${r(van)} s, ${pedazos.length} pedazos, ${archivo.size} bytes, ${await mirar(archivo)}${c ? `, medidor ${r(vivo)} (${estado}, ${c.sampleRate})` : ''}, silencios del micrófono ${cortes}, micrófono ${s.sampleRate}/${s.channelCount}/eco ${s.echoCancellation}` };
  } catch (e) { return `${nombre}: ${e.name} ${e.message}`; } finally { clearInterval(reloj); micro?.getTracks().forEach(t => t.stop()); c?.close(); }
}

/** avisar(texto) muestra en qué va. Devuelve el informe. */
export async function probarAudio(avisar) {
  const linea = [`PRUEBA DE AUDIO ${new Date().toLocaleString('sv-SE')}`, navigator.userAgent, `versión ${(await caches.keys().catch(() => [])).join(' ')}`];
  const bloqueo = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    avisar('Revisando tus grabaciones. Vas a escuchar un poco de cada una…');
    for (const i of (await leerIdeas()).filter(x => x.clase === 'audio').slice(-3)) {
      const a = await leerArchivo(i.id);
      if (!a) { linea.push(`idea ${i.id}: sin archivo`); continue; }
      const antes = i.alGrabar ? `al grabar ${r(i.alGrabar.duracion)} s y onda ${r(i.alGrabar.onda)}` : 'sin medir';
      linea.push(`idea ${i.id}: dura ${r(i.duracion)} s, onda ${r(Math.max(0, ...i.picos))}, ${antes}, ${a.type}, ${a.size} bytes, ${await mirar(a)}, ${await escuchar(a, Math.min(12, i.duracion + 2))}`);
    }
    let n = 0;
    for (const m of MANERAS) {
      avisar(`Toca o canta sin parar… ${++n} de ${MANERAS.length}`);
      const x = await grabar(m);
      linea.push(x.texto || x);
      if (n === 1 && x.archivo) { avisar('Escuchando la primera…'); linea.push(`  ${await escuchar(x.archivo, SEGUNDOS + 3)}`); }
      await pausa(300);
    }
  } catch (e) { linea.push(`se cayó: ${e.name} ${e.message}`); } finally { bloqueo?.release().catch(() => {}); }
  return linea.join('\n');
}
