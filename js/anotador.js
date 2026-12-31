// Pieza: Anotador · modelo: Profe Apps versión 3, copiada desde Landing (taller/anotador.js).
// Computador: mouse sobre el objeto → Ctrl + Shift + Ñ → escribir → Enter.
// Celular: 2 dedos quietos medio segundo → tocar el objeto → escribir.
// Adaptado: guarda en este aparato, tiene lista para copiar y suma el gesto de 2 dedos. Sin los últimos 10 minutos.
import { nuevoId, guardarAnotacion, leerAnotaciones } from './datos.js';

const ESTILO = 'position:fixed;left:14px;right:14px;bottom:14px;z-index:20;max-width:420px;margin-left:auto;padding:12px;background:#0E0E0E;color:#F4F4F0;border:2px solid #F4F4F0;font-size:15px';
let version = '';
self.caches?.keys().then(k => { version = k.filter(n => n.startsWith('rehearsal-')).map(n => n.slice(10)).join('+'); }).catch(() => {});
let bajo = null, caja = null, lugar = '', antes = null, senalando = null;
const corto = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const raiz = () => [...document.querySelectorAll('dialog[open]')].pop() || document.body;
const hacer = (etiqueta, texto, estilo = '') => { const e = document.createElement(etiqueta); e.textContent = texto; e.style.cssText = estilo; return e; };
addEventListener('pointerover', e => { if (!caja?.contains(e.target)) bajo = e.target; }, true);

function describir(el) {
  if (!el || el.nodeType !== 1 || !el.isConnected || /^(html|body)$/i.test(el.tagName)) return '';
  const o = el.closest('button, a, input, textarea, .onda, #onda-viva, h1, .idea, dialog, header, main, footer') || el;
  const tag = o.tagName.toLowerCase();
  const tipo = o.matches('.idea') ? 'idea' : o.matches('.onda, #onda-viva') ? 'onda'
    : { button: 'botón', a: 'enlace', input: 'campo', textarea: 'campo', h1: 'título', dialog: 'ventana' }[tag] || 'zona';
  const nombre = corto(o.getAttribute('aria-label') || (/input|textarea|main|footer|header/.test(tag) ? '' : o.innerText), 60);
  const marca = o.id ? '#' + o.id : o.className ? '.' + String(o.className).trim().split(/\s+/)[0] : tag;
  const idea = o.closest('[data-id]');
  return `${tipo}${nombre ? ` "${nombre}"` : ''} (${marca}${idea ? ` en idea ${idea.id === 'detalle' ? 'abierta' : idea.classList[1]} ${idea.dataset.id}` : ''})`;
}
function capturar(el) {
  const p = [];
  try { const c = window.anotarContexto?.(); if (c) p.push(corto(c, 200)); } catch (_) {}
  const o = describir(el);
  if (o) p.push(o);
  try { const d = window.anotarIdea?.(el?.closest?.('[data-id]')?.dataset.id); if (d) p.push(d); } catch (_) {}
  p.push(`pantalla ${innerWidth}×${innerHeight}`);
  if (version) p.push(`versión ${version}`);
  return p.join(' · ');
}

function cerrar() { caja?.remove(); caja = null; antes?.focus?.({ preventScroll: true }); }
function marco() {
  caja?.remove();
  caja = hacer('div', '', ESTILO);
  caja.id = 'anotador';
  caja.setAttribute('role', 'dialog');
  caja.setAttribute('aria-label', 'Anotar');
  caja.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); cerrar(); } });
  raiz().append(caja);
}
const BOTON = 'min-height:44px;padding:0 12px;border:1px solid #6B6B68';
function abrir(el) {
  if (caja) return caja.querySelector('textarea')?.focus();
  lugar = capturar(el);
  antes = document.activeElement;
  marco();
  const t = document.createElement('textarea'), l = hacer('div', lugar, 'margin:6px 0 10px;font-size:12px;color:#A9A9A4;overflow-wrap:anywhere');
  t.rows = 3;
  t.setAttribute('aria-label', 'Nota');
  t.style.cssText = 'display:block;width:100%;outline:0;resize:none;font-size:16px';
  const fila = hacer('div', '', 'display:flex;gap:8px'), ver = hacer('button', 'lista', BOTON), no = hacer('button', 'cancelar', BOTON + ';margin-left:auto'),
    si = hacer('button', 'anotar', BOTON + ';background:#F4F4F0;color:#0E0E0E');
  fila.append(ver, no, si);
  caja.append(t, l, fila);
  t.focus();
  const guardar = async () => {
    if (!t.value.trim() || t.readOnly) return;
    t.readOnly = true;
    try {
      await guardarAnotacion({ id: nuevoId(), cuando: new Date().toISOString(), texto: t.value.trim(), lugar, lista: false });
      l.textContent = 'Anotado';
      setTimeout(cerrar, 700);
    } catch (_) { t.readOnly = false; l.textContent = 'No se guardó. Intenta de nuevo.'; }
  };
  si.onclick = guardar;
  no.onclick = cerrar;
  ver.onclick = () => { if (!t.value.trim()) lista(); else l.textContent = 'Primero anota o cancela esta.'; };
  t.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); guardar(); } });
}
async function lista() {
  const todas = (await leerAnotaciones()).sort((a, b) => a.cuando < b.cuando ? -1 : 1);
  marco();
  const zona = hacer('div', '', 'max-height:50vh;overflow:auto;overscroll-behavior:contain');
  for (const a of todas) {
    const x = hacer('div', a.texto, 'padding:8px 0;border-bottom:1px solid #6B6B68;white-space:pre-wrap;overflow-wrap:anywhere');
    x.append(hacer('div', a.lugar, 'font-size:12px;color:#A9A9A4'));
    zona.append(x);
  }
  if (!todas.length) zona.textContent = 'Nada anotado.';
  const fila = hacer('div', '', 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px'), copiar = hacer('button', 'copiar todo', BOTON), no = hacer('button', 'cerrar', BOTON + ';margin-left:auto');
  copiar.disabled = !todas.length;
  copiar.onclick = async () => {
    try { await navigator.clipboard.writeText(todas.map(a => `- ${a.texto}\n  ${new Date(a.cuando).toLocaleString('sv-SE').slice(0, 16)} · ${a.lugar}`).join('\n')); copiar.textContent = 'copiado'; }
    catch (_) { copiar.textContent = 'no se pudo copiar'; }
  };
  no.onclick = cerrar;
  const audio = hacer('button', 'probar audio', BOTON);
  audio.onclick = probar;
  fila.append(copiar, audio, no);
  caja.append(zona, fila);
}
/** Diagnóstico del micrófono y del sonido; deja un informe para copiar. */
async function probar() {
  marco();
  const zona = hacer('div', 'Preparando…', 'max-height:50vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px');
  zona.id = 'informe';
  caja.append(zona);
  const mia = caja;
  let informe;
  try { informe = await (await import('./prueba-audio.js')).probarAudio(t => { zona.textContent = t; }); } catch (e) { informe = `No se pudo probar: ${e.message}`; }
  if (caja !== mia) return;
  zona.textContent = informe;
  const fila = hacer('div', '', 'display:flex;gap:8px;margin-top:10px'), copiar = hacer('button', 'copiar informe', BOTON + ';background:#F4F4F0;color:#0E0E0E'), no = hacer('button', 'cerrar', BOTON + ';margin-left:auto');
  copiar.onclick = async () => { try { await navigator.clipboard.writeText(informe); copiar.textContent = 'copiado'; } catch (_) { copiar.textContent = 'no se pudo copiar'; } };
  no.onclick = cerrar;
  fila.append(copiar, no);
  mia.append(fila);
}

addEventListener('keydown', e => {
  if (!e.ctrlKey || !e.shiftKey || e.altKey) return;
  if (e.key.toLowerCase() !== 'ñ' && e.code !== 'Semicolon') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  abrir(bajo);
}, true);

// ---------- Celular ----------
function dejarDeSenalar() { senalando?.remove(); senalando = null; }
function senalar() {
  if (caja || senalando) return;
  navigator.vibrate?.(30);
  // Una capa encima: el toque señala y no aprieta lo que hay debajo.
  senalando = hacer('div', '', 'position:fixed;inset:0;z-index:19;outline:3px solid #F4F4F0;outline-offset:-3px;touch-action:none');
  senalando.append(hacer('div', 'toca lo que quieres anotar', 'position:absolute;top:10px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:8px 12px;background:#F4F4F0;color:#0E0E0E'));
  let dedosFuera = false;
  const capa = senalando;
  capa.addEventListener('click', e => {
    if (!dedosFuera) return;
    capa.style.display = 'none';
    const el = document.elementFromPoint(e.clientX, e.clientY);
    dejarDeSenalar();
    abrir(el);
  });
  addEventListener('touchend', function f(e) { if (e.touches.length) return; removeEventListener('touchend', f, true); setTimeout(() => { dedosFuera = true; }, 50); }, true);
  raiz().append(capa);
}
let espera = null, inicio = [];
const cancelar = () => { clearTimeout(espera); espera = null; };
addEventListener('touchstart', e => {
  cancelar();
  if (e.touches.length !== 2 || caja) return;
  inicio = [...e.touches].map(t => [t.clientX, t.clientY]);
  espera = setTimeout(senalar, 500);
}, { capture: true, passive: true });
addEventListener('touchmove', e => {
  if (espera && [...e.touches].some((t, i) => inicio[i] && Math.hypot(t.clientX - inicio[i][0], t.clientY - inicio[i][1]) > 12)) cancelar();
}, { capture: true, passive: true });
for (const f of ['touchend', 'touchcancel']) addEventListener(f, cancelar, { capture: true, passive: true });
