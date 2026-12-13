// @vitest-environment jsdom
// Pruebas del fader grande del grupo y del Mute/Solo de grupo, con un LUNA de mentira.
import { describe, expect, it } from 'vitest';
import { Luna } from '@uaudio/luna-builder-sdk';

globalThis.Luna = Luna;
await import('../logic.js');
await import('../faders.js');
const logic = globalThis.AddOnLogic;

async function preparar() {
  const engine = new Luna.MockEngine();
  engine.addSession('abc', { name: 'Demo', tracks: ['Bombo', 'Caja', 'Bajo'] });
  engine.addPlugin('sat', { name: 'Saturador', categories: ['Saturation'] });
  engine.addPlugin('eq', { name: 'Ecu', categories: ['EQ'] });
  await engine.settled();
  const luna = await Luna.connect({ port_: engine.port() });
  await luna.sessions.ready();
  const sesion = luna.sessions.current();
  await sesion.ready();
  await luna.plugins.load();
  return { luna, sesion };
}
const esperar = (ms = 50) => new Promise((r) => setTimeout(r, ms));
const ev = (el, tipo, y) => el.dispatchEvent(Object.assign(new window.MouseEvent(tipo, { bubbles: true, clientY: y, button: 0 }), { pointerId: 1 }));

describe('Faders verticales', () => {
  it('marca los plugins de Harmonics / Saturation', async () => {
    const { luna } = await preparar();
    const p = logic.plugins(luna);
    expect(p.find((x) => x.id === 'sat').color).toBe(true);
    expect(p.find((x) => x.id === 'eq').color).toBe(false);
  });

  it('el fader grande sube todas las pistas lo mismo en dB', async () => {
    const { sesion } = await preparar();
    const [bombo, caja] = sesion.visibleTracks;
    await bombo.gain.real.set(-6); await caja.gain.real.set(-12); await esperar();
    const f = globalThis.faderMaster([bombo, caja], 0, {});
    document.body.appendChild(f.el);
    ev(f.el, 'pointerdown', 200);
    ev(f.el, 'pointermove', 200 - 26); // 26 px de 260 = +5,2 dB
    ev(window, 'pointerup', 174);
    await esperar(150);
    expect(bombo.gain.real.value).toBeCloseTo(-0.8, 0);
    expect(caja.gain.real.value).toBeCloseTo(-6.8, 0);
    f.dispose();
  });

  it('mute de grupo: pone a todas y luego quita a todas', async () => {
    const { sesion } = await preparar();
    const [bombo, caja] = sesion.visibleTracks;
    await bombo.mute.toggle(); await esperar();
    await globalThis.interruptorGrupo([bombo.mute, caja.mute]); await esperar();
    expect([bombo.mute.on, caja.mute.on]).toEqual([true, true]);
    await globalThis.interruptorGrupo([bombo.mute, caja.mute]); await esperar();
    expect([bombo.mute.on, caja.mute.on]).toEqual([false, false]);
  });
});
