// LÓGICA de Color VCA (habla con LUNA, sin pantalla).
//
// La idea: LUNA no tiene VCA. Aquí un VCA es
//   - un GRUPO de LUNA (sus miembros son las pistas o buses que controla),
//   - un PLUGIN que tú eliges, puesto en el ÚLTIMO insert de cada miembro,
//   - un PARÁMETRO de ese plugin (salida, drive, ganancia...).
// El fader del VCA mueve ese parámetro en todos los miembros a la vez.
// Los faders de las pistas no se tocan: la ganancia (y el color) va por detrás.
//
// Trabajos:
//   1. plugins(luna)                  -> tus plugins instalados
//   2. leer / guardar(sesion)         -> la lista de VCA, guardada DENTRO de la sesión
//   3. crearGrupo(sesion, nombre)     -> grupo nuevo con las pistas seleccionadas en LUNA
//   4. miembros(sesion, vca)          -> pistas y buses del grupo
//   5. aplicar(sesion, vca)           -> pone el plugin en el último insert de cada miembro
//   6. controles(sesion, vca)         -> el parámetro elegido en cada miembro
//   7. empezar / mover / terminar     -> el gesto del fader (un deshacer por gesto)
//   8. quitar(sesion, vca)            -> quita los plugins del VCA

const ADD_ON_ID = 'com.ramironieto.color-vca';
let colaGuardar = Promise.resolve();

// Palabras para adivinar el parámetro bueno, de más a menos preferida.
const PALABRAS = ['output', 'out', 'salida', 'drive', 'saturation', 'gain', 'level', 'volume', 'input'];

// Plugins de color gratuitos que Ramiro sugiere: si los tienes, salen arriba.
const SUGERIDOS = ['valvola', 'heatwave', 'fire the gold', 'fire gold', 'gsat'];

// Espera algo de LUNA como mucho "ms" milisegundos. Un plugin que no carga
// (p. ej. un Waves sin licencia) puede dejar una espera colgada para siempre
// y bloquear toda la pantalla; así no.
function conTiempo(promesa, ms = 4000) {
  return Promise.race([Promise.resolve(promesa), new Promise((_, no) => setTimeout(() => no(new Error('LUNA no responde')), ms))]);
}

// ¿El slot tiene ya el plugin cargado de verdad?
function cargado(slot, pluginId) {
  return !slot.isEmpty && slot.pluginId.value === pluginId;
}

// Textos: usa T() de i18n.js si está (en los tests no hace falta).
const tx = (clave, es, ...d) => (globalThis.T ? globalThis.T(clave, ...d) : es);

const AddOnLogic = {
  conTiempo,
  SUGERIDOS,
  ADD_ON_ID,

  // 1. Plugins instalados y con licencia, por nombre.
  plugins(luna) {
    return luna.plugins.items
      .filter((p) => p.installed.value !== false && p.authorized.value !== false)
      .map((p) => {
        const nombre = p.name.value ?? p.id;
        const sugerido = SUGERIDOS.some((s) => nombre.toLowerCase().includes(s));
        let cats = [];
        try { cats = (p.categories ?? []).map((c) => String(c).toLowerCase()); } catch { cats = []; }
        const color = sugerido || cats.some((c) => /harmonic|saturat/.test(c));
        return { id: p.id, nombre, sugerido, color };
      })
      .sort((a, b) => (b.sugerido - a.sugerido) || a.nombre.localeCompare(b.nombre));
  },

  // 2. La lista de VCA vive en el almacén de la sesión: viaja con ella.
  async leer(sesion) {
    const almacen = sesion.storage.context(ADD_ON_ID);
    await almacen.load();
    const v = almacen.value('vcas', 'lista');
    try { await almacen.add('vcas', 'lista', []); } catch { /* ya existía */ }
    return Array.isArray(v.value) ? v.value.map((x) => ({ ...x })) : [];
  },

  // Guarda en fila (una cosa detrás de otra) y no escribe si no ha cambiado nada:
  // LUNA espera ver un cambio y, si el valor es el mismo, se queja de que "no apareció".
  guardar(sesion, lista) {
    const copia = JSON.parse(JSON.stringify(lista));
    colaGuardar = colaGuardar.catch(() => undefined).then(async () => {
      const almacen = sesion.storage.context(ADD_ON_ID);
      const igual = () => JSON.stringify(almacen.value('vcas', 'lista').value ?? null) === JSON.stringify(copia);
      try { await almacen.add('vcas', 'lista', []); } catch { /* ya existía */ }
      if (igual()) return;
      try { await almacen.set('vcas', 'lista', copia); } catch (e) {
        await new Promise((r) => setTimeout(r, 300));
        if (!igual()) throw e;   // de verdad no se guardó
      }
    });
    return colaGuardar;
  },

  nuevoVca(lista, grupoUid, nombre) {
    return { id: `vca${Date.now().toString(36)}`, nombre, grupoUid, pluginId: null, param: null, valor: null };
  },

  // 3. Grupo nuevo con lo seleccionado en LUNA (pistas del timeline o la enfocada).
  //    Atributos "mix" (como un VCA de Pro Tools) y "plugin" (los inserts van enlazados en el grupo).
  async crearGrupo(sesion, nombre) {
    await sesion.context.refreshSelection().catch(() => undefined);
    const ids = sesion.context.selectionTracks.value ?? [];
    const canales = [...sesion.visibleTracks, ...sesion.buses.items].filter((c) => ids.includes(c.id));
    if (!canales.length) throw new Error(tx('errSeleccion', 'Selecciona en LUNA las pistas que quieres en el VCA'));
    await sesion.groups.load();
    return sesion.groups.add({ name: nombre, attributes: ['mix', 'plugin'], members: canales, makeNameUnique: true });
  },

  // 4. Miembros del grupo: pistas o buses.
  async miembros(sesion, vca) {
    await sesion.groups.load();
    const g = sesion.groups.byId(vca.grupoUid);
    if (!g) return [];
    await g.load();
    const uids = [...new Set(g.members.value ?? [])];
    const canales = uids.map((u) => sesion.tracks.byId(u) ?? sesion.buses.byId(u)).filter(Boolean);
    // En el mismo orden que la sesión (pistas visibles y luego buses).
    const orden = [...(sesion.visibleTracks ?? []), ...(sesion.buses?.items ?? [])].map((c) => c.id);
    const pos = (c) => { const i = orden.indexOf(c.id); return i < 0 ? 1e9 : i; };
    return canales.sort((a, b) => pos(a) - pos(b));
  },

  // El slot del VCA en un canal: el último insert. Dice si está libre, si ya es nuestro
  // o si lo ocupa otro plugin.
  async slotDe(canal, pluginId) {
    await conTiempo(canal.effects.load()).catch(() => undefined);
    const slots = canal.effectSlots;
    const ultimo = slots[slots.length - 1];
    if (!ultimo) return { slot: null, estado: 'sin-slots' };
    if (ultimo.isEmpty) return { slot: ultimo, estado: 'libre' };
    if (ultimo.pluginId.value === pluginId) return { slot: ultimo, estado: 'puesto' };
    return { slot: ultimo, estado: 'ocupado' };
  },

  // 5. Pone el plugin en el último insert de cada miembro. Todo en un deshacer.
  //    Si el último insert tiene otro plugin, no lo pisa: lo avisa.
  async aplicar(sesion, vca, avisar = () => {}) {
    if (!vca.pluginId) throw new Error(tx('errPlugin', 'Elige primero el plugin del VCA'));
    const canales = await this.miembros(sesion, vca);
    if (!canales.length) throw new Error(tx('errVacio', 'El grupo del VCA no tiene pistas'));
    const plan = [];
    for (const c of canales) plan.push({ canal: c, ...(await this.slotDe(c, vca.pluginId)) });
    const nuevos = plan.filter((p) => p.estado === 'libre');
    const fallidos = [];
    const ocupados = plan.filter((p) => p.estado === 'ocupado' || p.estado === 'sin-slots').map((p) => p.canal.name.value);
    if (nuevos.length) {
      avisar(tx('poniendo', `Poniendo el plugin en ${nuevos.length} pista(s)...`, nuevos.length));
      await sesion.transaction(`VCA ${vca.nombre}: poner plugins`, async () => {
        for (const p of nuevos) await p.slot.setPlugin(vca.pluginId, { wait: false });
      });
      for (const p of nuevos) {
        p.ok = await p.slot.waitForPlugin(20_000, vca.pluginId).then(() => true, () => false);
        if (p.ok && !cargado(p.slot, vca.pluginId)) p.ok = false;
      }
      // Los que no han cargado (sin licencia, plugin roto...): se quitan para no dejar el slot pillado.
      const malos = nuevos.filter((p) => !p.ok);
      if (malos.length) {
        await sesion.transaction(`VCA ${vca.nombre}: quitar plugins que no cargan`, async () => {
          for (const p of malos) await p.slot.clear().catch(() => undefined);
        }).catch(() => undefined);
        fallidos.push(...malos.map((p) => p.canal.name.value));
      }
    }
    // Ajusta los nuevos al valor que tenga el VCA, para que todos suenen igual.
    if (vca.param && vca.valor != null && nuevos.length) {
      for (const p of nuevos.filter((x) => x.ok)) {
        await conTiempo(p.slot.controls.load()).catch(() => undefined);
        const c = p.slot.params.find((x) => x.id === vca.param);
        if (c) await c.normalized.set(vca.valor).catch(() => undefined);
      }
    }
    const puestos = plan.filter((p) => p.estado === 'puesto' || (p.estado === 'libre' && p.ok !== false)).length;
    return { puestos, nuevos: nuevos.length, ocupados, fallidos };
  },

  // Parámetros del plugin del VCA (del primer miembro que lo tenga), y una sugerencia.
  async parametros(sesion, vca) {
    for (const c of await this.miembros(sesion, vca)) {
      const { slot, estado } = await this.slotDe(c, vca.pluginId);
      if (estado !== 'puesto') continue;
      try {
        await conTiempo(slot.controls.load());
        await conTiempo(slot.controls.membersReady?.());
      } catch { continue; } // este plugin no responde: prueba con el siguiente miembro
      // Cada parámetro: id (fijo, para guardarlo) y nombre (el que ves en LUNA).
      const lista = slot.params
        .filter((p) => !p.discrete.value && p.id !== slot.bypassControl.value)
        .map((p) => ({ id: p.id, nombre: p.name.value ?? p.id }));
      return { lista, sugerido: this.sugerir(lista) };
    }
    return { lista: [], sugerido: null };
  },

  // Devuelve el id del parámetro que mejor suena a "salida / drive / ganancia".
  sugerir(lista) {
    for (const palabra of PALABRAS) {
      const n = lista.find((x) => `${x.nombre} ${x.id}`.toLowerCase().includes(palabra));
      if (n) return n.id;
    }
    return lista[0]?.id ?? null;
  },

  // 6. El parámetro del VCA en cada miembro que tenga el plugin puesto.
  async controles(sesion, vca) {
    const lista = [];
    if (!vca.pluginId || !vca.param) return lista;
    for (const c of await this.miembros(sesion, vca)) {
      const { slot, estado } = await this.slotDe(c, vca.pluginId);
      if (estado !== 'puesto') continue;
      try {
        await conTiempo(slot.controls.load());
        await conTiempo(slot.controls.membersReady?.());
      } catch { continue; }
      const control = slot.params.find((p) => p.id === vca.param);
      if (control) lista.push(control);
    }
    return lista;
  },

  // 7. El gesto del fader: tocar todos, mover todos, soltar todos.
  //    Si LUNA graba automatización, cada miembro graba la suya.
  empezar(controles) { controles.forEach((c) => c.begin()); },
  async mover(controles, normalizado) {
    const v = Math.min(1, Math.max(0, normalizado));
    await Promise.all(controles.map((c) => c.normalized.set(v).catch(() => undefined)));
  },
  terminar(controles) { controles.forEach((c) => c.end()); },

  // 8. Quita el plugin del VCA de los miembros (solo donde es el nuestro). Un deshacer.
  async quitar(sesion, vca) {
    const slots = [];
    if (!vca.pluginId) return 0;
    for (const c of await this.miembros(sesion, vca)) {
      const { slot, estado } = await this.slotDe(c, vca.pluginId);
      if (estado === 'puesto') slots.push(slot);
    }
    if (!slots.length) return 0;
    await sesion.transaction(`VCA ${vca.nombre}: quitar plugins`, async () => {
      for (const s of slots) await s.clear().catch(() => undefined); // si uno falla, sigue con los demás
    });
    return slots.length;
  },
};

globalThis.AddOnLogic = AddOnLogic;
