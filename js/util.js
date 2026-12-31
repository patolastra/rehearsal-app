// Ayudas chicas que usan varias pantallas.
export const reloj = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
export const plano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function cuando(ms) {
  const d = new Date(ms), hoy = new Date(), dia = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const hace = Math.round((dia(hoy) - dia(d)) / 864e5);
  const fecha = hace === 0 ? 'hoy' : hace === 1 ? 'ayer' : hace > 1 && hace < 7
    ? d.toLocaleDateString('es-CL', { weekday: 'long' })
    : d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', ...(d.getFullYear() !== hoy.getFullYear() && { year: 'numeric' }) });
  return `${fecha} ${d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}
export function crear(etiqueta, clase, contenido) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (contenido != null) e.textContent = contenido;
  return e;
}
export const dibujo = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
