// IDIOMAS de Color VCA: español e inglés. Para añadir otro, copia el bloque "en" y tradúcelo.
// Elige solo según el idioma del sistema, y recuerda lo que elijas con los botones ES / EN.
const TEXTOS = {
  es: {
    sub: 'VCA para LUNA: mueve la ganancia por detrás, con el color del plugin que elijas',
    deshacer: '↶ Deshacer', deshacerT: 'Deshacer en LUNA',
    nombreVca: 'Nombre del VCA (p. ej. Batería)', nuevo: 'Nuevo VCA con la selección',
    usarGrupo: 'Usar un grupo de LUNA...', sinGrupos: 'No hay grupos libres',
    conectando: 'Conectando con LUNA...', esperando: 'Esperando a LUNA...', abreSesion: 'Abre una sesión en LUNA',
    inicio: 'Selecciona pistas en LUNA y pulsa "Nuevo VCA", o usa un grupo que ya tengas',
    vacio: '1. Selecciona en LUNA las pistas del VCA y pulsa <b>Nuevo VCA</b> (o usa un grupo que ya tengas).<br>2. Elige el <b>plugin</b>: se pone en el último insert de cada pista.<br>3. Elige el <b>parámetro</b> (salida, drive...) y mueve el <b>fader</b>. Tus faders no se mueven.',
    plugin: 'Plugin', param: 'Parámetro', eligePlugin: 'Elige plugin...',
    fino: 'Mayúsculas + rueda o flechas: ajuste fino', min: 'mín', max: 'máx',
    menosT: 'Bajar un poquito (0,1 %)', masT: 'Subir un poquito (0,1 %)',
    aplicar: 'Aplicar', aplicarT: 'Pone el plugin en las pistas del grupo que no lo tengan',
    quitar: 'Quitar', quitarT: 'Quita el plugin del VCA de sus pistas',
    verPistas: (n) => `▾ Ver pistas (${n})`, ocultarPistas: '▴ Ocultar pistas', plegarT: 'Plegar: solo el fader', desplegarT: 'Desplegar: ver todo', plegarTodo: 'Plegar todo', desplegarTodo: 'Desplegar todo', muteT: 'Mute', soloT: 'Solo',
    muteGrupo: 'Mute de todo el grupo', soloGrupo: 'Solo de todo el grupo', grupoFader: 'GRUPO',
    fColor: 'Harmonics / Saturation', fTodos: 'Todos',
    borrar: 'Borrar VCA', seguro: '¿Seguro? Pulsa otra vez',
    pistas: (n) => `${n} pista(s)`, grupoBorrado: 'Grupo borrado en LUNA',
    sinPlugin: (n) => `${n} pista(s) sin el plugin del VCA`,
    quitando: 'Quitando el plugin anterior...', quitado: (n) => `Plugin quitado de ${n} pista(s)`,
    borrado: (v) => `VCA "${v}" borrado (el grupo de LUNA se queda)`,
    creado: (v) => `VCA "${v}" creado. Elige su plugin.`,
    puesto: (n) => `Plugin en ${n} pista(s)`, ocupado: (l) => `. Último insert ocupado en: ${l}`,
    noCargo: (l) => `. No cargó (¿sin licencia?) en: ${l}. Elige otro plugin`,
    poniendo: (n) => `Poniendo el plugin en ${n} pista(s)...`,
    noGuardo: (e) => `No se pudo guardar: ${e}`,
    errSeleccion: 'Selecciona en LUNA las pistas que quieres en el VCA',
    errPlugin: 'Elige primero el plugin del VCA', errVacio: 'El grupo del VCA no tiene pistas',
  },
  en: {
    sub: 'VCA for LUNA: rides the gain behind the scenes, with the color of the plugin you choose',
    deshacer: '↶ Undo', deshacerT: 'Undo in LUNA',
    nombreVca: 'VCA name (e.g. Drums)', nuevo: 'New VCA from selection',
    usarGrupo: 'Use a LUNA group...', sinGrupos: 'No free groups',
    conectando: 'Connecting to LUNA...', esperando: 'Waiting for LUNA...', abreSesion: 'Open a session in LUNA',
    inicio: 'Select tracks in LUNA and press "New VCA", or use a group you already have',
    vacio: '1. Select the VCA tracks in LUNA and press <b>New VCA</b> (or use an existing group).<br>2. Choose the <b>plugin</b>: it goes on the last insert of each track.<br>3. Choose the <b>parameter</b> (output, drive...) and move the <b>fader</b>. Your track faders stay put.',
    plugin: 'Plugin', param: 'Parameter', eligePlugin: 'Choose plugin...',
    fino: 'Shift + wheel or arrow keys: fine adjust', min: 'min', max: 'max',
    menosT: 'Nudge down (0.1 %)', masT: 'Nudge up (0.1 %)',
    aplicar: 'Apply', aplicarT: 'Puts the plugin on group tracks that don\'t have it',
    quitar: 'Remove', quitarT: 'Removes the VCA plugin from its tracks',
    verPistas: (n) => `▾ Show tracks (${n})`, ocultarPistas: '▴ Hide tracks', plegarT: 'Collapse: fader only', desplegarT: 'Expand: show all', plegarTodo: 'Collapse all', desplegarTodo: 'Expand all', muteT: 'Mute', soloT: 'Solo',
    muteGrupo: 'Mute the whole group', soloGrupo: 'Solo the whole group', grupoFader: 'GROUP',
    fColor: 'Harmonics / Saturation', fTodos: 'All',
    borrar: 'Delete VCA', seguro: 'Sure? Click again',
    pistas: (n) => `${n} track(s)`, grupoBorrado: 'Group deleted in LUNA',
    sinPlugin: (n) => `${n} track(s) without the VCA plugin`,
    quitando: 'Removing the previous plugin...', quitado: (n) => `Plugin removed from ${n} track(s)`,
    borrado: (v) => `VCA "${v}" deleted (the LUNA group stays)`,
    creado: (v) => `VCA "${v}" created. Choose its plugin.`,
    puesto: (n) => `Plugin on ${n} track(s)`, ocupado: (l) => `. Last insert busy on: ${l}`,
    noCargo: (l) => `. Failed to load (no license?) on: ${l}. Choose another plugin`,
    poniendo: (n) => `Loading the plugin on ${n} track(s)...`,
    noGuardo: (e) => `Couldn't save: ${e}`,
    errSeleccion: 'Select the tracks you want in the VCA in LUNA',
    errPlugin: 'Choose the VCA plugin first', errVacio: 'The VCA group has no tracks',
  },
};

let idioma = (() => {
  try { const g = localStorage.getItem('colorvca.idioma'); if (TEXTOS[g]) return g; } catch { /* sin almacén */ }
  return (globalThis.navigator?.language ?? 'es').toLowerCase().startsWith('es') ? 'es' : 'en';
})();

// T('clave', ...datos) -> el texto en el idioma elegido (si falta, en español).
function T(clave, ...datos) {
  const t = TEXTOS[idioma]?.[clave] ?? TEXTOS.es[clave] ?? clave;
  return typeof t === 'function' ? t(...datos) : t;
}

// Pone los textos fijos de la página: data-t (texto), data-th (HTML), data-tt (tooltip), data-tp (placeholder).
function traducirPagina(raiz = document) {
  raiz.querySelectorAll('[data-t]').forEach((e) => { e.textContent = T(e.dataset.t); });
  raiz.querySelectorAll('[data-th]').forEach((e) => { e.innerHTML = T(e.dataset.th); });
  raiz.querySelectorAll('[data-tt]').forEach((e) => { e.title = T(e.dataset.tt); });
  raiz.querySelectorAll('[data-tp]').forEach((e) => { e.placeholder = T(e.dataset.tp); });
  document.documentElement.lang = idioma;
}

function cambiarIdioma(nuevo) {
  idioma = nuevo;
  try { localStorage.setItem('colorvca.idioma', nuevo); } catch { /* da igual */ }
}

Object.assign(globalThis, { T, traducirPagina, cambiarIdioma, idiomaActual: () => idioma, IDIOMAS: Object.keys(TEXTOS) });
