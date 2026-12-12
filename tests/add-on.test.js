// Pruebas de Color VCA con un LUNA de mentira. `npm test`.
import { describe, expect, it } from 'vitest';
import { Luna } from '@uaudio/luna-builder-sdk';

globalThis.Luna = Luna;
await import('../logic.js');
const logic = globalThis.AddOnLogic;

async function preparar() {
  const engine = new Luna.MockEngine();
  engine.addSession('abc', { name: 'Demo', tracks: ['Bombo', 'Caja', 'Bajo'] });
  engine.addPlugin('consola', { name: 'Consola Color', categories: ['Console'] });
  engine.addPlugin('otro', { name: 'Otro', categories: ['EQ'] });
  await engine.settled();
  const luna = await Luna.connect({ port_: engine.port() });
  await luna.sessions.ready();
  const sesion = luna.sessions.current();
  await sesion.ready();
  await luna.plugins.load();
  return { engine, luna, sesion };
}

async function vcaDeBateria(sesion) {
  const [bombo, caja] = sesion.visibleTracks;
  await sesion.context.select({ startTick: 0, stopTick: Luna.WHOLE_NOTE, trackUids: [bombo.id, caja.id] });
  const g = await logic.crearGrupo(sesion, 'VCA Batería');
  const vca = logic.nuevoVca([], g.id, 'Batería');
  vca.pluginId = 'consola';
  return { vca, bombo, caja };
}

describe('Color VCA (LUNA de mentira)', () => {
  it('lista tus plugins', async () => {
    const { luna } = await preparar();
    expect(logic.plugins(luna).map((p) => p.id)).toEqual(['consola', 'otro']);
  });

  it('pone arriba los plugins de color sugeridos', async () => {
    const engine = new Luna.MockEngine();
    engine.addSession('abc', { name: 'Demo', tracks: ['Bombo'] });
    engine.addPlugin('a', { name: 'Aaa EQ' });
    engine.addPlugin('v', { name: 'Valvola' });
    await engine.settled();
    const luna = await Luna.connect({ port_: engine.port() });
    await luna.plugins.load();
    const l = logic.plugins(luna);
    expect(l[0]).toMatchObject({ id: 'v', sugerido: true });
  });

  it('pide selección para crear el grupo', async () => {
    const { sesion } = await preparar();
    await expect(logic.crearGrupo(sesion, 'X')).rejects.toThrow(/Selecciona/);
  });

  it('crea el grupo con las pistas seleccionadas', async () => {
    const { sesion } = await preparar();
    const { vca, bombo, caja } = await vcaDeBateria(sesion);
    const m = await logic.miembros(sesion, vca);
    expect(m.map((c) => c.id).sort()).toEqual([bombo.id, caja.id].sort());
  });

  it('pone el plugin en el último insert de cada miembro, sin tocar los demás', async () => {
    const { sesion } = await preparar();
    const { vca, bombo, caja } = await vcaDeBateria(sesion);
    const r = await logic.aplicar(sesion, vca);
    expect(r).toMatchObject({ puestos: 2, nuevos: 2, ocupados: [] });
    for (const t of [bombo, caja]) {
      const s = t.effectSlots;
      expect(s[s.length - 1].pluginId.value).toBe('consola');
      expect(s.slice(0, -1).every((x) => x.isEmpty)).toBe(true);
    }
    // Aplicar otra vez no duplica nada.
    expect(await logic.aplicar(sesion, vca)).toMatchObject({ puestos: 2, nuevos: 0 });
  });

  it('si un plugin no carga (sin licencia), lo quita y lo avisa', async () => {
    const { sesion } = await preparar();
    const { vca, bombo } = await vcaDeBateria(sesion);
    await bombo.effects.load();
    const slot = bombo.effectSlots[bombo.effectSlots.length - 1];
    slot.waitForPlugin = () => Promise.reject(new Error('no autorizado'));
    const r = await logic.aplicar(sesion, vca);
    expect(r.fallidos).toEqual(['Bombo']);
    expect(r.puestos).toBe(1);
    expect(slot.isEmpty).toBe(true);
  });

  it('el grupo nuevo enlaza mezcla e inserts', async () => {
    const { sesion } = await preparar();
    const { vca } = await vcaDeBateria(sesion);
    const g = sesion.groups.byId(vca.grupoUid);
    await g.load();
    expect([...g.attributes.value]).toEqual(expect.arrayContaining(['mix', 'plugin']));
  });

  it('no pisa un plugin ajeno en el último insert', async () => {
    const { sesion } = await preparar();
    const { vca, caja } = await vcaDeBateria(sesion);
    await caja.effects.load();
    await caja.effectSlots[caja.effectSlots.length - 1].setPlugin('otro');
    const r = await logic.aplicar(sesion, vca);
    expect(r.puestos).toBe(1);
    expect(r.ocupados).toEqual(['Caja']);
  });

  it('el fader mueve el parámetro en todos los miembros', async () => {
    const { sesion } = await preparar();
    const { vca } = await vcaDeBateria(sesion);
    await logic.aplicar(sesion, vca);
    const { lista, sugerido } = await logic.parametros(sesion, vca);
    expect(lista.map((p) => p.id)).toContain('input');
    expect(sugerido).toBe('input');
    vca.param = sugerido;
    const ctrls = await logic.controles(sesion, vca);
    expect(ctrls.length).toBe(2);
    logic.empezar(ctrls);
    await logic.mover(ctrls, 0.8);
    logic.terminar(ctrls);
    for (const c of ctrls) expect(c.normalized.value).toBeCloseTo(0.8, 5);
  });

  it('sugiere salida antes que entrada', () => {
    const l = (...n) => n.map((x, i) => ({ id: `p${i}`, nombre: x }));
    expect(logic.sugerir(l('Input', 'Drive', 'Output Level'))).toBe('p2');
    expect(logic.sugerir(l('Mix', 'Drive'))).toBe('p1');
  });

  it('guarda la lista de VCA en la sesión', async () => {
    const { sesion } = await preparar();
    expect(await logic.leer(sesion)).toEqual([]);
    const { vca } = await vcaDeBateria(sesion);
    await logic.guardar(sesion, [vca]);
    const leida = await logic.leer(sesion);
    expect(leida[0]).toMatchObject({ nombre: 'Batería', pluginId: 'consola' });
  });

  it('quita solo sus plugins', async () => {
    const { sesion } = await preparar();
    const { vca, bombo } = await vcaDeBateria(sesion);
    await logic.aplicar(sesion, vca);
    expect(await logic.quitar(sesion, vca)).toBe(2);
    await bombo.effects.load();
    expect(bombo.effectSlots.every((x) => x.isEmpty)).toBe(true);
  });
});
