import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cmPer360, convertSens, yawFromMeasurement, yawOf } from '../src/game/sens.ts';

test('Valorant 0.3 a 800 DPI vira CS2 ~0.9545', () => {
  const cs = convertSens(0.3, 0.07, 800, 0.022, 800);
  assert.ok(Math.abs(cs - 0.954545) < 1e-4);
});

test('cm/360 de Valorant 0.3 a 800 DPI ~54.4 cm', () => {
  assert.ok(Math.abs(cmPer360(0.3, 800, 0.07) - 54.43) < 0.05);
});

test('trocar DPI mantém o cm/360', () => {
  const s1600 = convertSens(0.3, 0.07, 800, 0.07, 1600);
  assert.ok(Math.abs(cmPer360(s1600, 1600, 0.07) - cmPer360(0.3, 800, 0.07)) < 1e-9);
});

test('calibração devolve o yaw usado na medição', () => {
  const cm = cmPer360(2, 800, 0.022);
  assert.ok(Math.abs(yawFromMeasurement(2, 800, cm) - 0.022) < 1e-12);
});

test('jogo cadastrado por medição converte de volta pros mesmos cm', () => {
  const custom = [{ id: 'meu', name: 'Meu jogo', yaw: yawFromMeasurement(12, 1600, 30) }];
  const yaw = yawOf('meu', custom);
  assert.ok(yaw !== null && Math.abs(cmPer360(12, 1600, yaw) - 30) < 1e-9);
  assert.equal(yawOf('nao-existe', custom), null);
});
