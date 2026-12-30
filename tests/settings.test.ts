import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
};

const { loadSettings, saveSettings, DEFAULT_SETTINGS } = await import('../src/game/settings.ts');

beforeEach(() => store.clear());

test('sem nada salvo, volta o padrão', () => {
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});

test('lê as configurações do nome antigo (Mira Range)', () => {
  store.set('mira-range:settings:v1', JSON.stringify({ volume: 0.2 }));
  assert.equal(loadSettings().volume, 0.2);
});

test('elo antigo "xitado" vira "xiter" e elo inválido vira o padrão', () => {
  store.set('peekrange:settings:v1', JSON.stringify({ duelRank: 'xitado' }));
  assert.equal(loadSettings().duelRank, 'xiter');
  store.set('peekrange:settings:v1', JSON.stringify({ duelRank: 'lendario' }));
  assert.equal(loadSettings().duelRank, DEFAULT_SETTINGS.duelRank);
});

test('salvar e ler devolve o mesmo, com mira mesclada', () => {
  saveSettings({ ...DEFAULT_SETTINGS, botHeadColor: '#00e5ff', music: 'espaco' });
  const s = loadSettings();
  assert.equal(s.botHeadColor, '#00e5ff');
  assert.equal(s.music, 'espaco');
  store.set('peekrange:settings:v1', JSON.stringify({ crosshair: { color: '#ff0000' } }));
  assert.equal(loadSettings().crosshair.thickness, DEFAULT_SETTINGS.crosshair.thickness);
});

test('JSON quebrado não derruba o app', () => {
  store.set('peekrange:settings:v1', '{nada');
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});

test('padrão é neutro: um preset genérico e nenhum jogo cadastrado', () => {
  assert.deepEqual(DEFAULT_SETTINGS.presets.map((p) => p.game), ['generico']);
  assert.deepEqual(DEFAULT_SETTINGS.customGames, []);
});

test('yaw calibrado na versão antiga vira jogo cadastrado', () => {
  store.set('mira-range:settings:v1', JSON.stringify({ calibratedYaw: { cyberpunk: 0.05 } }));
  assert.deepEqual(loadSettings().customGames, [{ id: 'cyberpunk', name: 'Cyberpunk 2077', yaw: 0.05 }]);
});
