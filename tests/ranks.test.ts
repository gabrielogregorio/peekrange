import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, RANK_ORDER } from '../src/game/ranks.ts';

test('11 níveis na ordem, do Ferro ao Xiter', () => {
  assert.deepEqual(RANK_ORDER, ['ferro', 'bronze', 'prata', 'ouro', 'platina', 'diamante', 'ascendente', 'imortal', 'radiante', 'pro', 'xiter']);
  for (const id of RANK_ORDER) {
    assert.equal(RANKS[id].id, id);
  }
});

test('reação mínima e máxima caem a cada nível', () => {
  for (let i = 1; i < RANK_ORDER.length; i += 1) {
    const a = RANKS[RANK_ORDER[i - 1]];
    const b = RANKS[RANK_ORDER[i]];
    assert.ok(b.reaction[0] < a.reaction[0], `${b.id} reage mais rápido que ${a.id}`);
    assert.ok(b.reaction[1] < a.reaction[1], `${b.id} tem teto menor que ${a.id}`);
  }
});

test('chance de cabeça nunca cai e erro do flick nunca sobe', () => {
  for (let i = 1; i < RANK_ORDER.length; i += 1) {
    const a = RANKS[RANK_ORDER[i - 1]];
    const b = RANKS[RANK_ORDER[i]];
    assert.ok(b.headChance >= a.headChance, `${b.id} headChance`);
    assert.ok(b.flickError <= a.flickError, `${b.id} flickError`);
  }
});

test('níveis interpolados ficam entre os vizinhos', () => {
  const pairs: Array<[string, string, string]> = [
    ['ferro', 'bronze', 'prata'],
    ['prata', 'ouro', 'platina'],
    ['platina', 'diamante', 'ascendente'],
    ['diamante', 'ascendente', 'imortal'],
    ['imortal', 'radiante', 'pro'],
  ];
  for (const [lo, mid, hi] of pairs) {
    const m = RANKS[mid as keyof typeof RANKS];
    const l = RANKS[lo as keyof typeof RANKS];
    const h = RANKS[hi as keyof typeof RANKS];
    assert.ok(m.trackRate >= l.trackRate && m.trackRate <= h.trackRate, `${mid} trackRate`);
    assert.ok(Number.isInteger(m.burst[0]) && Number.isInteger(m.burst[1]), `${mid} rajada inteira`);
    assert.ok(m.burst[0] <= m.burst[1], `${mid} rajada min <= max`);
  }
});

test('só o Xiter tem wallhack', () => {
  for (const id of RANK_ORDER) {
    assert.equal(RANKS[id].wallhack, id === 'xiter');
  }
});
