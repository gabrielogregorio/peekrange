import type { WeaponId } from './settings';

export type Zone = 'cabeca' | 'peito' | 'barriga' | 'braco' | 'perna';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  automatic: boolean;
  intervalMs: number;
  magazine: number;
  reloadMs: number;
  damage: Record<Zone, number>;
  /** chute vertical por tiro (graus) */
  kickPitch: number;
  /** padrão lateral do spray, em graus, por índice do tiro */
  sprayYaw: (shotIndex: number) => number;
  /** espalhamento aleatório depois do 3º tiro (graus) */
  spreadAfter: number;
  /** imprecisão extra correndo e no ar (graus) */
  moveSpread: number;
  airSpread: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistola: {
    id: 'pistola',
    name: 'Pistola',
    automatic: false,
    intervalMs: 140,
    magazine: 12,
    reloadMs: 1400,
    damage: { cabeca: 160, peito: 34, barriga: 28, braco: 24, perna: 20 },
    kickPitch: 0.9,
    sprayYaw: () => 0,
    spreadAfter: 0.25,
    moveSpread: 1.6,
    airSpread: 4,
  },
  ak: {
    id: 'ak',
    name: 'AK',
    automatic: true,
    intervalMs: 100,
    magazine: 30,
    reloadMs: 2300,
    damage: { cabeca: 160, peito: 40, barriga: 34, braco: 30, perna: 26 },
    kickPitch: 0.55,
    // sobe reto nos primeiros tiros, depois puxa pra esquerda e volta pra direita
    sprayYaw: (i) => {
      if (i < 6) {
        return 0;
      }
      if (i < 15) {
        return -0.32;
      }

      return 0.3 * Math.sin(i * 0.55);
    },
    spreadAfter: 0.35,
    moveSpread: 3.5,
    airSpread: 7,
  },
};

export const ZONE_SCORE: Record<Zone, number> = {
  cabeca: 100,
  peito: 60,
  barriga: 50,
  braco: 30,
  perna: 25,
};

export const ZONE_LABEL: Record<Zone, string> = {
  cabeca: 'CABEÇA',
  peito: 'PEITO',
  barriga: 'BARRIGA',
  braco: 'BRAÇO',
  perna: 'PERNA',
};
