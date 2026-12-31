// Pieza: Onda · versión 1. La única que dibuja ondas en Rehearsal.
// Medidas fijas, en la unidad que se ve igual en cualquier pantalla: si hay más ancho caben más barras, nunca más gruesas.
export const MEDIDAS = { barra: 3, espacio: 2, alto: 32, minimo: 3, punto: 12 };
const PASO = MEDIDAS.barra + MEDIDAS.espacio;

/** Cuántas barras caben en ese ancho. */
export const cuantas = ancho => Math.max(1, Math.floor((ancho + MEDIDAS.espacio) / PASO));

/** Resume (o reparte) los picos guardados en n barras de 0 a 1. */
export function resumir(picos, n) {
  if (!picos?.length) return new Array(n).fill(0);
  const crudo = Array.from({ length: n }, (_, i) => {
    const a = Math.floor(i * picos.length / n), b = Math.max(a + 1, Math.floor((i + 1) * picos.length / n));
    let suma = 0;
    for (let k = a; k < b; k++) suma += picos[k];
    return suma / (b - a);
  });
  const max = Math.max(...crudo);
  return max < 0.004 ? crudo.map(() => 0) : crudo.map(v => v / max);
}

/**
 * Pone una onda dentro de `caja`. alMover(0..1) avisa cuando se toca o arrastra: solo mueve el cursor.
 * enVivo: muestra lo último que suena, pegado a la derecha, sin cursor.
 */
export function crearOnda(caja, { picos = [], color = '#0E0E0E', tenue = 'rgba(14,14,14,.38)', alMover = null, enVivo = false } = {}) {
  const lienzo = document.createElement('canvas');
  lienzo.style.cssText = `display:block;width:100%;height:${MEDIDAS.alto}px`;
  caja.append(lienzo);
  let avance = 0;

  function dibujar() {
    const ancho = lienzo.clientWidth;
    if (!ancho) return;
    const nitidez = devicePixelRatio || 1, { barra, alto, minimo, punto } = MEDIDAS;
    lienzo.width = Math.round(ancho * nitidez);
    lienzo.height = Math.round(alto * nitidez);
    const g = lienzo.getContext('2d');
    g.scale(nitidez, nitidez);
    const n = cuantas(ancho);
    // En vivo no se agranda lo suave: un silencio tiene que verse como silencio.
    const valores = enVivo
      ? Array.from({ length: n }, (_, i) => Math.min(1, (picos[picos.length - n + i] || 0) * 1.6))
      : resumir(picos, n);
    const corte = avance * ancho;
    valores.forEach((v, i) => {
      const x = i * PASO, h = Math.max(minimo, v * alto);
      g.fillStyle = enVivo || x + barra / 2 <= corte ? color : tenue;
      g.beginPath();
      g.roundRect(x, (alto - h) / 2, barra, h, barra / 2);
      g.fill();
    });
    if (!enVivo) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(Math.min(ancho - punto / 2, Math.max(punto / 2, corte)), alto / 2, punto / 2, 0, 7);
      g.fill();
    }
  }

  if (alMover) {
    lienzo.style.touchAction = 'pan-y';
    lienzo.style.cursor = 'pointer';
    const donde = e => { const r = lienzo.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
    lienzo.addEventListener('pointerdown', e => { if (e.button) return; lienzo.setPointerCapture(e.pointerId); alMover(donde(e)); });
    lienzo.addEventListener('pointermove', e => { if (lienzo.hasPointerCapture(e.pointerId)) alMover(donde(e)); });
  }
  const vigia = new ResizeObserver(dibujar);
  vigia.observe(lienzo);
  // Otro monitor o el zoom cambian la nitidez sin cambiar el ancho: hay que volver a dibujar.
  let escala;
  const vigilarEscala = () => {
    escala = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    escala.addEventListener('change', alCambiarEscala, { once: true });
  };
  const alCambiarEscala = () => { dibujar(); vigilarEscala(); };
  vigilarEscala();
  return {
    avanzar(v) { avance = Math.min(1, Math.max(0, v || 0)); dibujar(); },
    cambiar(p) { picos = p; dibujar(); },
    quitar() { vigia.disconnect(); escala.removeEventListener('change', alCambiarEscala); lienzo.remove(); },
  };
}
