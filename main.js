// PANTALLA de Color VCA. La lógica (lo que habla con LUNA) está en logic.js.
//
// Cada VCA es una tira: grupo, plugin, parámetro y un fader vertical.
// El fader mueve el parámetro elegido en el plugin del último insert de cada miembro.

const L = globalThis.AddOnLogic;
const $ = (id) => document.getElementById(id);

let luna = null;     // la conexión con LUNA
let sesion = null;   // la sesión abierta
let vcas = [];       // la lista de VCA de esta sesión
let plugins = [];    // tus plugins
let arrastrando = false;
let limpiar = [];
const abiertos = new Set(); // VCA con el spill abierto (sus pistas a la vista)
const ESCALA = 10000; // pasos del fader: 10.000 = ajuste fino (antes 1.000)    // escuchas a quitar al redibujar

function decir(texto, error = false) {
  $('estado').textContent = texto;
  $('estado').className = error ? 'error' : '';
}

function opciones(sel, lista, elegido) {
  sel.innerHTML = '';
  for (const o of lista) {
    const op = document.createElement('option');
    op.value = o.valor; op.textContent = o.texto;
    if (o.valor === elegido) op.selected = true;
    sel.appendChild(op);
  }
}

// Confirmar con un segundo clic en el mismo botón (las ventanas confirm() del
// navegador no salen dentro de LUNA: por eso antes no se podía borrar ni cambiar).
function dobleClic(boton, texto, accion) {
  let armado = null, original = '';
  boton.onclick = async () => {
    if (!armado) {
      original = boton.textContent; // se lee al pulsar, ya traducido
      boton.textContent = texto;
      boton.classList.add('peligro');
      armado = setTimeout(() => { armado = null; boton.textContent = original; boton.classList.remove('peligro'); }, 3000);
      return;
    }
    clearTimeout(armado); armado = null;
    boton.textContent = original; boton.classList.remove('peligro');
    await accion();
  };
}

async function guardar() {
  try { await L.guardar(sesion, vcas); } catch (e) { decir(T('noGuardo', e.message), true); }
}


// ---------- Spill: las pistas del VCA, con su fader, mute y solo ----------
// Como en Console Mixer: pulsas "Ver pistas" y salen debajo. LUNA no deja esconder pistas
// de su propio mezclador, así que el spill vive en esta ventana.
// Ojo: si el grupo tiene el atributo "mix" (los VCA nuevos lo tienen), LUNA mueve
// juntos los faders del grupo, igual que en su mezclador.
function soloDe(c) {
  try { return c.solo ?? c.controls?.get('solo') ?? null; } catch { return null; }
}
function interruptor(boton, control, clase) {
  if (!control) { boton.disabled = true; return; }
  const pintar = () => boton.classList.toggle(clase, !!control.on);
  pintar();
  try { limpiar.push(control.normalized.onChange(pintar)); } catch { /* sin aviso */ }
  boton.onclick = () => control.toggle().catch((e) => decir(e.message, true));
}
function spill(caja, miembros) {
  caja.replaceChildren();
  for (const c of miembros) {
    const col = document.createElement('div');
    col.className = 'pista';
    const db = document.createElement('span'); db.className = 'pdb';
    const ms = document.createElement('div'); ms.className = 'pms';
    const m = document.createElement('button'); m.className = 'boton suave pm'; m.textContent = 'M'; m.title = T('muteT');
    const so = document.createElement('button'); so.className = 'boton suave ps'; so.textContent = 'S'; so.title = T('soloT');
    ms.append(m, so);
    const nombre = document.createElement('span');
    nombre.className = 'pnombre'; nombre.textContent = c.name.value ?? ''; nombre.title = nombre.textContent;
    let faderEl;
    try {
      const f = faderDePista(c.gain, (e) => decir(e?.message ?? String(e), true));
      limpiar.push(f.dispose); faderEl = f.el;
      const verDb = () => { db.textContent = c.gain.display.value ?? ''; };
      verDb(); limpiar.push(c.gain.display.onChange(verDb));
    } catch { faderEl = document.createElement('div'); }
    col.append(db, faderEl, ms, nombre);
    caja.appendChild(col);
    interruptor(m, c.mute, 'mon');
    interruptor(so, soloDe(c), 'son');
  }
}

// El fader grande del grupo, con su Mute y Solo.
function master(q, vca, miembros) {
  const caja = q('.master');
  caja.replaceChildren();
  if (!miembros.length) return;
  const db = document.createElement('div'); db.className = 'mdb';
  const f = faderMaster(miembros, (vca.master ?? 0) <= -1e8 ? -Infinity : (vca.master ?? 0), {
    alSoltar: (v) => { vca.master = Number.isFinite(v) ? v : -1e9; guardar(); },
    onError: (e) => decir(e?.message ?? String(e), true),
    mostrar: (t) => { db.textContent = t; },
  });
  limpiar.push(f.dispose);
  const ms = document.createElement('div'); ms.className = 'mms';
  const m = document.createElement('button'); m.className = 'boton suave mm'; m.textContent = 'M'; m.title = T('muteGrupo');
  const so = document.createElement('button'); so.className = 'boton suave msolo'; so.textContent = 'S'; so.title = T('soloGrupo');
  ms.append(m, so);
  const mutes = miembros.map((c) => c.mute), solos = miembros.map(soloDe);
  const pintar = () => {
    m.classList.toggle('mon', mutes.length > 0 && mutes.every((c) => c?.on));
    so.classList.toggle('son', solos.some(Boolean) && solos.filter(Boolean).every((c) => c.on));
  };
  pintar();
  for (const c of [...mutes, ...solos]) if (c) { try { limpiar.push(c.normalized.onChange(pintar)); } catch { /* */ } }
  m.onclick = () => interruptorGrupo(mutes).catch((e) => decir(e.message, true));
  so.onclick = () => interruptorGrupo(solos).catch((e) => decir(e.message, true));
  const etiqueta = document.createElement('div'); etiqueta.className = 'metq'; etiqueta.textContent = T('grupoFader');
  caja.append(db, f.el, ms, etiqueta);
}

// ---------- Una tira de VCA ----------

async function tira(vca) {
  const t = document.getElementById('plantilla').content.firstElementChild.cloneNode(true);
  const q = (c) => t.querySelector(c);
  q('.nombre').value = vca.nombre;
  q('.nombre').onchange = () => { vca.nombre = q('.nombre').value.trim() || vca.nombre; guardar(); };
  // Plegar: solo se ve el fader grande (más limpio para mezclar).
  t.classList.toggle('plegada', !!vca.plegado);
  q('.plegar').textContent = vca.plegado ? '▸' : '◂';
  q('.plegar').title = vca.plegado ? T('desplegarT') : T('plegarT');
  q('.plegar').onclick = () => { vca.plegado = !vca.plegado; guardar(); redibujar(); };

  // Grupo y miembros
  const g = sesion.groups.byId(vca.grupoUid);
  const miembros = await L.miembros(sesion, vca);
  q('.grupo').textContent = g ? `${g.name.value} · ${T('pistas', miembros.length)}` : T('grupoBorrado');
  q('.miembros').textContent = miembros.map((c) => c.name.value).join(', ');
  // Spill
  const ver = q('.ver'), cajaSpill = q('.spill');
  const pintarSpill = () => {
    const abierto = abiertos.has(vca.id);
    ver.textContent = abierto ? T('ocultarPistas') : T('verPistas', miembros.length);
    cajaSpill.hidden = !abierto;
    if (abierto) spill(cajaSpill, miembros); else cajaSpill.replaceChildren();
  };
  ver.disabled = !miembros.length;
  ver.onclick = () => { if (abiertos.has(vca.id)) abiertos.delete(vca.id); else abiertos.add(vca.id); redibujar(); };
  pintarSpill();
  master(q, vca, miembros);
  if (g) {
    const off = g.members.onChange(() => { if (!arrastrando) redibujar(); });
    limpiar.push(off);
  }

  // Plugin
  // Filtro: "Color" (Harmonics / Saturation) o "Todos". El elegido se ve siempre.
  const hayColor = plugins.some((p) => p.color);
  const filtro = hayColor ? (vca.filtro ?? 'color') : 'todos';
  q('.fcolor').disabled = !hayColor;
  q('.fcolor').classList.toggle('on', filtro === 'color');
  q('.ftodos').classList.toggle('on', filtro === 'todos');
  q('.fcolor').onclick = () => { vca.filtro = 'color'; guardar(); redibujar(); };
  q('.ftodos').onclick = () => { vca.filtro = 'todos'; guardar(); redibujar(); };
  const visibles = plugins.filter((p) => filtro === 'todos' || p.color || p.id === vca.pluginId);
  opciones(q('.plugin'), [{ valor: '', texto: T('eligePlugin') }, ...visibles.map((p) => ({ valor: p.id, texto: p.sugerido ? `★ ${p.nombre}` : p.nombre }))], vca.pluginId ?? '');
  q('.plugin').onchange = async () => {
    // Cambiar de plugin quita el anterior de las pistas (se puede recuperar con Deshacer).
    if (vca.pluginId && vca.pluginId !== q('.plugin').value) {
      decir(T('quitando'));
      await L.quitar(sesion, vca).catch(() => undefined);
    }
    vca.pluginId = q('.plugin').value || null; vca.param = null; vca.valor = null;
    await guardar();
    if (vca.pluginId) await aplicar(vca); else redibujar();
  };

  // Parámetro
  const { lista, sugerido } = vca.pluginId ? await L.parametros(sesion, vca) : { lista: [], sugerido: null };
  if (vca.pluginId && !vca.param && sugerido) { vca.param = sugerido; await guardar(); }
  opciones(q('.param'), lista.length ? lista.map((p) => ({ valor: p.id, texto: p.nombre })) : [{ valor: '', texto: '—' }], vca.param ?? '');
  q('.param').disabled = !lista.length;
  q('.param').onchange = async () => { vca.param = q('.param').value; await guardar(); redibujar(); };

  // Fader
  const fader = q('.fader'), valor = q('.valor');
  const controles = await L.controles(sesion, vca);
  const primero = controles[0];
  fader.disabled = !controles.length;
  const pintar = () => {
    if (!primero) { valor.textContent = '—'; return; }
    if (!arrastrando) fader.value = String(Math.round((primero.normalized.value ?? 0) * ESCALA));
    valor.textContent = primero.display.value ?? '';
  };
  pintar();
  if (primero) {
    limpiar.push(primero.normalized.onChange(pintar));
    limpiar.push(primero.display.onChange(pintar));
  }
  let pendiente = null, enCurso = false;
  const empujar = async () => {
    if (enCurso || pendiente == null) return;
    enCurso = true;
    const v = pendiente; pendiente = null;
    await L.mover(controles, v);
    enCurso = false;
    if (pendiente != null) empujar();
  };
  fader.onpointerdown = () => { arrastrando = true; L.empezar(controles); };
  fader.oninput = () => { pendiente = Number(fader.value) / ESCALA; empujar(); };
  const soltar = async () => {
    if (!arrastrando) return;
    arrastrando = false;
    while (enCurso || pendiente != null) { await empujar(); await new Promise((r) => setTimeout(r, 10)); }
    L.terminar(controles);
    vca.valor = Number(fader.value) / ESCALA; guardar();
  };
  fader.onpointerup = soltar; fader.onpointercancel = soltar; fader.onlostpointercapture = soltar;
  // Ajuste fino: botones − / +, y rueda del ratón (con Mayúsculas, aún más fino).
  const toque = async (pasos) => {
    fader.value = String(Math.min(ESCALA, Math.max(0, Number(fader.value) + pasos)));
    L.empezar(controles); await L.mover(controles, Number(fader.value) / ESCALA); L.terminar(controles);
    vca.valor = Number(fader.value) / ESCALA; guardar(); pintar();
  };
  q('.menos').onclick = () => toque(-10);
  q('.mas').onclick = () => toque(10);
  q('.menos').disabled = q('.mas').disabled = !controles.length;
  fader.onwheel = (e) => {
    if (!controles.length) return;
    e.preventDefault();
    const dir = (e.deltaY || e.deltaX) > 0 ? -1 : 1;
    toque(dir * (e.shiftKey ? 2 : 20));
  };
  fader.onkeyup = async () => { // flechas del teclado: un toque cada vez
    L.empezar(controles); await L.mover(controles, Number(fader.value) / ESCALA); L.terminar(controles);
    vca.valor = Number(fader.value) / ESCALA; guardar();
  };

  // Aviso de pistas sin plugin
  if (vca.pluginId) {
    const sin = miembros.length - controles.length;
    q('.aviso').textContent = sin > 0 ? T('sinPlugin', sin) : '';
  }

  q('.aplicar').onclick = () => aplicar(vca);
  q('.quitar').onclick = async () => {
    const n = await L.quitar(sesion, vca).catch((e) => { decir(e.message, true); return 0; });
    decir(T('quitado', n)); redibujar();
  };
  // Borrar: primer clic pregunta, segundo clic borra. El grupo de LUNA se queda.
  dobleClic(q('.borrar'), T('seguro'), async () => {
    await L.quitar(sesion, vca).catch(() => undefined);
    vcas = vcas.filter((v) => v !== vca); await guardar();
    decir(T('borrado', vca.nombre)); redibujar();
  });
  return t;
}

async function aplicar(vca) {
  try {
    const r = await L.aplicar(sesion, vca, decir);
    let texto = T('puesto', r.puestos);
    if (r.ocupados.length) texto += T('ocupado', r.ocupados.join(', '));
    if (r.fallidos?.length) texto += T('noCargo', r.fallidos.join(', '));
    decir(texto, r.ocupados.length > 0 || r.fallidos?.length > 0);
  } catch (e) { decir(e.message, true); }
  redibujar();
}

// ---------- Redibujar todo ----------

let redibujando = null;
function redibujar() {
  redibujando = (redibujando ?? Promise.resolve()).then(async () => {
    limpiar.forEach((f) => { try { f(); } catch { /* ya quitada */ } }); limpiar = [];
    const caja = $('tiras');
    const nuevas = [];
    for (const v of vcas) nuevas.push(await tira(v));
    nuevas.forEach((t) => traducirPagina(t));
    caja.replaceChildren(...nuevas);
    $('vacio').hidden = vcas.length > 0;
    await rellenarGrupos();
  }).catch((e) => decir(e.message, true));
  return redibujando;
}

async function rellenarGrupos() {
  await sesion.groups.load();
  const usados = new Set(vcas.map((v) => v.grupoUid));
  const libres = sesion.groups.sorted.filter((g) => !usados.has(g.id));
  opciones($('grupos'), [{ valor: '', texto: libres.length ? T('usarGrupo') : T('sinGrupos') }, ...libres.map((g) => ({ valor: g.id, texto: g.name.value }))], '');
  $('grupos').disabled = !libres.length;
}

// ---------- Arriba: crear VCA ----------

function montarPantalla() {
  // Idioma: ES / EN arriba a la derecha.
  const marcar = () => document.querySelectorAll('[data-idioma]').forEach((b) => b.classList.toggle('on', b.dataset.idioma === idiomaActual()));
  document.querySelectorAll('[data-idioma]').forEach((b) => {
    b.onclick = () => { cambiarIdioma(b.dataset.idioma); traducirPagina(); marcar(); if (sesion) redibujar(); };
  });
  traducirPagina(); marcar();
  const plegarTodos = (v) => { vcas.forEach((x) => { x.plegado = v; }); guardar(); redibujar(); };
  $('plegarTodo').onclick = () => plegarTodos(true);
  $('desplegarTodo').onclick = () => plegarTodos(false);
  $('nuevo').onclick = async () => {
    const nombre = $('nombre').value.trim() || `VCA ${vcas.length + 1}`;
    try {
      const g = await L.crearGrupo(sesion, nombre);
      vcas.push(L.nuevoVca(vcas, g.id, nombre));
      $('nombre').value = '';
      await guardar(); decir(T('creado', nombre)); redibujar();
    } catch (e) { decir(e.message, true); }
  };
  $('grupos').onchange = async () => {
    const g = sesion.groups.byId($('grupos').value);
    if (!g) return;
    vcas.push(L.nuevoVca(vcas, g.id, g.name.value));
    await guardar(); redibujar();
  };
  $('deshacer').onclick = () => sesion?.undo().catch(() => undefined);
}

async function prepararSesion() {
  sesion = luna.sessions.current();
  $('nuevo').disabled = !sesion;
  if (!sesion) { decir(T('abreSesion')); return; }
  await sesion.ready();
  vcas = await L.leer(sesion);
  decir(T('inicio'));
  await redibujar();
}

async function conectar() {
  montarPantalla();
  for (;;) {
    try { luna = await Luna.connect(); break; } catch {
      decir(T('esperando'));
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  Luna.bindShortcuts(luna);
  await luna.sessions.ready();
  try { await luna.plugins.load(); plugins = L.plugins(luna); } catch { plugins = []; }
  await prepararSesion();
  luna.sessions.focused.onChange(prepararSesion);
}

conectar();
