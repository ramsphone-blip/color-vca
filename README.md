# Color VCA v0.5.2

LUNA Add On that turns your track selection into a VCA group and drives the same saturation plugin on every member from one fader.

## English

1. Select tracks in LUNA and press "New VCA from selection" (or pick an existing group). New groups link mix and inserts.
2. Choose the color plugin (suggested ones are starred).
3. Press Apply: the plugin goes on the last insert of every track in the group.
4. Choose the parameter (output, drive...) and move the VCA fader. Track faders do not move.

Fine control: −/+ buttons and the mouse wheel (hold Shift for finer steps). Delete a VCA with a double click.

New in 0.5:
- Big group fader (Lindell 80 style): moves every track's gain by the same dB, keeping the mix; group Mute and Solo.
- "Show tracks": vertical fader, dB, M and S for each member, in session order.
- Plugin filter: Harmonics / Saturation or All.
- Opens as a window or docked under the Timeline (Add Ons > Editors), saved with the session.
- Collapse each group to its fader only, or Collapse all / Expand all.

Note: it works on an insert, so it also affects pre-fader sends. Each instance uses CPU.

Install: download `descargas/Color-VCA-v0.5.2.lunaaddon` and open it with LUNA.

## Español

1. Selecciona las pistas en LUNA y pulsa "Nuevo VCA con la selección" (o usa un grupo existente). Los grupos nuevos enlazan mezcla e inserts.
2. Elige el plugin de color (los sugeridos salen con estrella).
3. Pulsa Aplicar: el plugin va al último insert de cada pista del grupo.
4. Elige el parámetro (salida, drive...) y mueve el fader del VCA. Los faders de las pistas no se mueven.

Control fino: botones −/+ y rueda del ratón (Mayúsculas = más fino). Para borrar un VCA, doble clic.

Novedades de la 0.5:
- Fader grande de grupo (estilo Lindell 80): sube o baja todas las pistas lo mismo en dB, sin perder la mezcla; Mute y Solo de grupo.
- "Ver pistas": fader vertical, dB, M y S de cada pista, en el orden de la sesión.
- Filtro de plugins: Harmonics / Saturation o Todos.
- Se abre como ventana o abajo, bajo el Timeline (Add Ons > Editors), y LUNA lo recuerda con la sesión.
- Plegar cada grupo para ver solo su fader, o Plegar todo / Desplegar todo.

Ojo: como actúa en el insert, también afecta a los envíos pre-fader. Cada instancia gasta CPU.

Instalar: descarga `descargas/Color-VCA-v0.5.2.lunaaddon` y ábrelo con LUNA.

---

© 2026 Ramiro Nieto. All rights reserved. / Todos los derechos reservados.

`vendor/luna.global.js` is the Universal Audio LUNA Builder SDK, Apache License 2.0 (see `vendor/LICENSE-luna-builder-sdk` and `vendor/NOTICE-luna-builder-sdk`).
