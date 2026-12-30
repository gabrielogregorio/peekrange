import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildArena, findPath, MAPS, type MapId } from '../src/game/arena.ts';

// as texturas são desenhadas em canvas; aqui basta um contexto que aceita tudo e não desenha nada
const context: unknown = new Proxy(() => undefined, {
  get: (_t, key) => (key === Symbol.toPrimitive ? () => 0 : context),
  set: () => true,
  apply: () => context,
});
(globalThis as unknown as { document: unknown }).document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => context }),
};

for (const id of Object.keys(MAPS) as MapId[]) {
  test(`${id}: todo spawn do jogador tem caminho até todo spawn inimigo`, () => {
    const arena = buildArena(id, false);
    assert.ok(arena.playerSpawns.length > 0);
    assert.ok(arena.enemySpawns.length > 0);
    for (const from of arena.playerSpawns) {
      for (const to of arena.enemySpawns) {
        assert.ok(findPath(arena, from, to).length > 0);
      }
    }
  });
}
