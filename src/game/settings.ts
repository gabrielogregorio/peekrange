import type { MapId } from './arena';
import type { TrackId } from './music';
import { RANK_ORDER, type RankId } from './ranks';
import type { GameSens } from './sens';
import type { SkinId } from './skins';

export type ModeId = 'estaticos' | 'espalhados' | 'contra-tempo' | 'combate';
export type DuelType = 'rodadas' | 'mata-mata';
export type WeaponId = 'pistola' | 'ak';

export interface SensPreset {
  id: string;
  name: string;
  game: string;
  sens: number;
  dpi: number;
}

export interface Crosshair {
  color: string;
  length: number;
  thickness: number;
  gap: number;
  dot: boolean;
  outline: boolean;
}

export interface Settings {
  presets: SensPreset[];
  activePresetId: string;
  customGames: GameSens[];
  /** multiplicador do movimento entregue pelo navegador (ajuste fino do teste 360) */
  browserFactor: number;
  rawInput: boolean;
  fovHorizontal: number;
  crosshair: Crosshair;
  shadows: boolean;
  antialias: boolean;
  renderScale: number;
  showFps: boolean;
  volume: number;
  recoil: boolean;
  oneTapKill: boolean;
  weapon: WeaponId;
  mode: ModeId;
  minDistance: number;
  maxDistance: number;
  botCount: number;
  best30s: number;
  freeMove: boolean;
  botsWalk: boolean;
  infiniteAmmo: boolean;
  fullscreen: boolean;
  /** modo combate */
  duelMap: MapId;
  duelRank: RankId;
  duelBots: number;
  duelType: DuelType;
  /** bots atiram de verdade (false: miram e dão clique seco) */
  botsLive: boolean;
  /** escudo de 50 além dos 100 de vida */
  shield: boolean;
  skin: SkinId;
  /** gemidos de dor (seus e dos bots) */
  voices: boolean;
  /** cor da cabeça dos bonecos */
  botHeadColor: string;
  /** música de fundo */
  music: TrackId;
  musicVolume: number;
}

const KEY = 'peekrange:settings:v1';
/** chave do nome antigo (Mira Range): lida uma vez pra não perder as configurações */
const OLD_KEY = 'mira-range:settings:v1';

export const DEFAULT_SETTINGS: Settings = {
  presets: [{ id: 'padrao', name: 'Padrão', game: 'generico', sens: 1, dpi: 800 }],
  activePresetId: 'padrao',
  customGames: [],
  browserFactor: 1,
  rawInput: true,
  fovHorizontal: 103,
  crosshair: { color: '#00ffa3', length: 5, thickness: 2, gap: 3, dot: false, outline: true },
  shadows: true,
  antialias: true,
  renderScale: 1,
  showFps: true,
  volume: 0.7,
  recoil: true,
  oneTapKill: false,
  weapon: 'ak',
  mode: 'estaticos',
  minDistance: 5,
  maxDistance: 100,
  botCount: 8,
  best30s: 0,
  freeMove: false,
  botsWalk: false,
  infiniteAmmo: false,
  fullscreen: true,
  duelMap: 'ocre',
  duelRank: 'diamante',
  duelBots: 5,
  duelType: 'rodadas',
  botsLive: true,
  shield: true,
  skin: 'padrao',
  voices: true,
  botHeadColor: '#ffe1d6',
  music: 'luta',
  musicVolume: 0.35,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
    if (!raw) {
      return structuredClone(DEFAULT_SETTINGS);
    }
    const parsed = JSON.parse(raw) as Partial<Settings> & { calibratedYaw?: Record<string, number> };
    if (parsed.calibratedYaw) {
      // versão antiga guardava só o yaw calibrado; agora cada um é um jogo cadastrado
      const old = Object.entries(parsed.calibratedYaw).map(([id, yaw]) => ({
        id,
        name: id === 'cyberpunk' ? 'Cyberpunk 2077' : 'Outro jogo',
        yaw,
      }));
      parsed.customGames = [...(parsed.customGames ?? []), ...old];
      delete parsed.calibratedYaw;
    }

    if ((parsed.duelRank as string) === 'xitado') {
      parsed.duelRank = 'xiter';
    }
    if (parsed.duelRank && !RANK_ORDER.includes(parsed.duelRank)) {
      parsed.duelRank = DEFAULT_SETTINGS.duelRank;
    }

    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...parsed,
      crosshair: { ...DEFAULT_SETTINGS.crosshair, ...parsed.crosshair },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // sem storage (janela privada): segue sem salvar
  }
}

export function activePreset(settings: Settings): SensPreset {
  return settings.presets.find((p) => p.id === settings.activePresetId) ?? settings.presets[0];
}
