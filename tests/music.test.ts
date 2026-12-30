import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { TRACKS, nextTrack } from '../src/game/music.ts';

test('N percorre todas as faixas e volta pro começo', () => {
  let id = TRACKS[0].id;
  const seen = new Set([id]);
  for (let i = 0; i < TRACKS.length; i += 1) {
    id = nextTrack(id);
    seen.add(id);
  }
  assert.equal(seen.size, TRACKS.length);
  assert.equal(id, TRACKS[0].id);
});

test('toda faixa tem arquivo em public/musica', () => {
  for (const t of TRACKS) {
    if (t.id === 'off') {
      continue;
    }
    assert.ok(existsSync(new URL(`../public/musica/${t.id}.ogg`, import.meta.url)), t.id);
  }
});
