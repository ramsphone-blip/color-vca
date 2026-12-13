// FADERS VERTICALES de Color VCA.
// LUNA no respeta los <input type="range"> verticales, así que estos faders son un <div>
// que se arrastra con el ratón (Luna.bindDrag / Luna.bindGesture hacen el trabajo fino:
// un deshacer por gesto y una pasada de automatización).

// Dibuja un fader vertical vacío: ranura, marcas y capuchón. Devuelve { el, pintar(v) }
// donde v va de 0 (abajo) a 1 (arriba).
function crearFaderVertical({ alto = 140, grande = false, marcas = [] } = {}) {
  const el = document.createElement('div');
  el.className = grande ? 'vf grande' : 'vf';
  el.style.height = `${alto}px`;
  const ranura = document.createElement('div'); ranura.className = 'vranura';
  el.appendChild(ranura);
  for (const m of marcas) {               // m = { pos: 0..1, texto }
    const r = document.createElement('div'); r.className = 'vmarca';
    r.style.bottom = `calc(${m.pos * 100}% - ${m.pos * (grande ? 34 : 22)}px + ${(grande ? 34 : 22) / 2}px)`;
    if (m.texto) for (const lado of ['izq', 'der']) { const s = document.createElement('span'); s.className = lado; s.textContent = m.texto; r.appendChild(s); }
    el.appendChild(r);
  }
  const cap = document.createElement('div'); cap.className = 'vcap';
  el.appendChild(cap);
  const capAlto = grande ? 34 : 22;
  const pintar = (v) => {
    const x = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
    cap.style.bottom = `calc(${x * 100}% - ${x * capAlto}px)`;
  };
  pintar(0);
  return { el, pintar };
}

// Fader vertical pequeño para una pista del spill, atado a su ganancia.
function faderDePista(control, onError) {
  const marcas = [];
  try {
    const tp = control.taper.value;
    if (tp) for (const db of [6, 0, -10, -20, -40]) marcas.push({ pos: tp.toNormalized(db), texto: '' });
  } catch { /* sin marcas */ }
  const f = crearFaderVertical({ alto: 120, marcas });
  const b = Luna.bindDrag(f.el, control, { axis: 'y', pixelsPerUnit: 120, render: f.pintar, onError });
  return { el: f.el, dispose: () => b.dispose() };
}

// Posición del fader grande (0..1) <-> desplazamiento en dB que suma a todas las pistas.
// Arriba +12 dB, 0 dB hacia el 77 %, abajo -40 dB; del todo abajo = silencio.
const MASTER_TOP = 12, MASTER_RANGO = 52;
const posADb = (p) => (p <= 0.005 ? -Infinity : MASTER_TOP - (1 - p) * MASTER_RANGO);
const dbAPos = (db) => (db === -Infinity || db == null ? 0 : Math.min(1, Math.max(0, 1 - (MASTER_TOP - db) / MASTER_RANGO)));
const textoDb = (db) => (db === -Infinity ? '-∞' : `${db > 0 ? '+' : ''}${db.toFixed(1)}`);

// Fader GRANDE del grupo: mueve la ganancia de todas las pistas a la vez, como un VCA:
// cada pista sube o baja lo mismo en dB desde donde estaba, y guarda su mezcla relativa.
//   canales: pistas/buses del grupo
//   inicio: dB guardado del fader (0 si es nuevo)
//   alSoltar(db): para guardar la posición
function faderMaster(canales, inicio, { alSoltar, onError, mostrar }) {
  // Estilo Lindell 80: atenuación a ambos lados (0, 5, 10... sin signo menos) y ∞ abajo.
  const marcas = [12, 6, 0, -5, -10, -15, -20, -30].map((db) => ({ pos: dbAPos(db), texto: db > 0 ? `+${db}` : String(-db) }));
  marcas.push({ pos: 0, texto: '∞' });
  const f = crearFaderVertical({ alto: 260, grande: true, marcas });
  for (const t of ['arriba', 'abajo']) { const tor = document.createElement('div'); tor.className = `tornillo ${t}`; f.el.appendChild(tor); }
  const controles = canales.map((c) => c.gain).filter(Boolean);
  let actual = Number.isFinite(inicio) || inicio === -Infinity ? inicio : 0;
  let pos = dbAPos(actual);
  f.pintar(pos); mostrar?.(textoDb(actual));
  let desde = null; // { y, pos, db, bases: [dB de cada pista al empezar] }

  const escribir = () => {
    if (!desde) return;
    for (let i = 0; i < controles.length; i++) {
      const c = controles[i], base = desde.bases[i];
      const tp = c.taper.value;
      if (!tp || base === -Infinity) continue;   // una pista a -∞ se queda a -∞
      let n;
      if (actual === -Infinity) n = 0;
      else if (desde.db === -Infinity) n = tp.toNormalized(base);   // venías del silencio: vuelve a su sitio
      else n = tp.toNormalized(Math.min(12, base + (actual - desde.db)));
      c.normalized.set(Math.min(1, Math.max(0, n))).catch(onError);
    }
  };

  const g = Luna.bindGesture(f.el, controles, {
    capture: true,
    onBegin: (e) => {
      const bases = controles.map((c) => {
        const r = c.real.value;
        return typeof r === 'number' && Number.isFinite(r) ? r : -Infinity;
      });
      desde = { y: e.clientY, pos, db: actual, bases };
    },
    onEnd: () => { desde = null; alSoltar?.(actual); },
  });
  const mover = (e) => {
    if (!g.active || !desde) return;
    const fino = e.shiftKey ? 4 : 1;
    pos = Math.min(1, Math.max(0, desde.pos + (desde.y - e.clientY) / ((f.el.clientHeight || 260) * fino)));
    actual = posADb(pos);
    f.pintar(pos); mostrar?.(textoDb(actual));
    escribir();
  };
  f.el.addEventListener('pointermove', mover);
  f.el.style.touchAction = 'none';
  return { el: f.el, dispose: () => { g.dispose(); f.el.removeEventListener('pointermove', mover); } };
}

// Mute / Solo de todo el grupo: si alguna pista no lo tiene, se lo pone a todas; si todas lo
// tienen, se lo quita a todas.
async function interruptorGrupo(controles) {
  const lista = controles.filter(Boolean);
  const todas = lista.length > 0 && lista.every((c) => c.on);
  for (const c of lista) if (!!c.on === todas) await c.toggle();
}

Object.assign(globalThis, { crearFaderVertical, faderDePista, faderMaster, interruptorGrupo, textoDbMaster: textoDb });
