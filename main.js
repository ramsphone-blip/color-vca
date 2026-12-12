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

// ---------- Una tira de VCA ----------

async function tira(vca) {
  const t = document.getElementById('plantilla').content.firstElementChild.cloneNode(true);
  const q = (c) => t.querySelector(c);
  q('.nombre').value = vca.nombre;
  q('.nombre').onchange = () => { vca.nombre = q('.nombre').value.trim() || vca.nombre; guardar(); };

  // Grupo y miembros
  const g = sesion.groups.byId(vca.grupoUid);
  const miembros = await L.miembros(sesion, vca);
  q('.grupo').textContent = g ? `${g.name.value} · ${T('pistas', miembros.length)}` : T('grupoBorrado');
  q('.miembros').textContent = miembros.map((c) => c.name.value).join(', ');
  if (g) {
    const off = g.members.onChange(() => { if (!arrastrando) redibujar(); });
    limpiar.push(off);
  }

  // Plugin
  opciones(q('.plugin'), [{ valor: '', texto: T('eligePlugin') }, ...plugins.map((p) => ({ valor: p.id, texto: p.sugerido ? `★ ${p.nombre}` : p.nombre }))], vca.pluginId ?? '');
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
