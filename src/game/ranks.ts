// Perfis de habilidade dos bots por elo.
//
// De onde vêm os números (pesquisa em wiki/outputs/answers/2026-12-29-bots-por-elo-tempo-de-reacao-e-movimento.md):
// - reação simples de uma pessoa comum no Human Benchmark: mediana ~273 ms;
// - estudo da Univ. de Sheffield com 230 jogadores de CS: especialistas reagem ~90 ms mais rápido que novatos;
// - profissionais: 150-180 ms citados em blogs, sem fonte forte (confiança baixa).
// Dentro do jogo a reação inclui reconhecer o alvo, então os valores aqui são maiores que no teste de clique.
// O resto (mira no chão, spray, counter-strafe, ADAD) vem de guias de coach: é qualitativo e foi
// traduzido em números estimados. Tudo fica aqui pra ajuste.

export type RankId =
  | 'ferro'
  | 'bronze'
  | 'prata'
  | 'ouro'
  | 'platina'
  | 'diamante'
  | 'ascendente'
  | 'imortal'
  | 'radiante'
  | 'pro'
  | 'xiter';

export interface RankProfile {
  id: RankId;
  name: string;
  color: string;
  desc: string;
  /** reação ao ver o jogador (ms, sorteado entre min e max) */
  reaction: [number, number];
  /** ms extra de reação por grau fora da mira (visão periférica) */
  reactionPerDeg: number;
  /** duração do flick: ms base + ms por grau */
  flickBase: number;
  flickPerDeg: number;
  /** erro ao fim do flick (graus, desvio padrão a 10° de flick) */
  flickError: number;
  /** velocidade da correção depois do flick (1/s) */
  trackRate: number;
  /** tremor da mira acompanhando (graus) */
  trackNoise: number;
  /** atira quando o erro de mira fica abaixo disso (graus) */
  fireTolerance: number;
  /** chance de mirar na cabeça em cada troca */
  headChance: number;
  /** altura da mira enquanto anda/segura ângulo: graus abaixo da cabeça (mira no chão = número alto) */
  placementDrop: number;
  /** giro máximo sem alvo (graus/s) */
  turnRate: number;
  /** chance de parar antes de atirar (counter-strafe) */
  counterStrafe: number;
  /** chance de fazer ADAD entre as rajadas */
  strafe: number;
  /** intervalo de troca de lado no ADAD (s) */
  strafeEvery: [number, number];
  /** tiros por rajada */
  burst: [number, number];
  /** pausa entre rajadas (s) */
  burstPause: [number, number];
  /** quanto do recuo ele compensa (0 a 1) */
  recoilControl: number;
  /** chance de agachar no spray */
  crouchSpray: number;
  /** chance de ir caminhando (sem som) quando chega perto */
  walkNear: number;
  /** campo de visão (graus) */
  fov: number;
  /** alcance da audição em relação ao normal */
  hearing: number;
  /** recua pra cobertura quando toma muito dano */
  retreat: boolean;
  /** anda pra cima de você atirando (elo baixo) */
  runAndGun: boolean;
  /** vê através da parede e mira já pronto */
  wallhack: boolean;
}

const BASE: Record<'ferro' | 'prata' | 'diamante' | 'radiante' | 'pro' | 'xiter', RankProfile> = {
  ferro: {
    id: 'ferro',
    name: 'Ferro',
    color: '#8d8d8d',
    desc: 'Reação lenta, mira no chão, corre atirando, spray inteiro sem controle.',
    reaction: [430, 620],
    reactionPerDeg: 6,
    flickBase: 140,
    flickPerDeg: 9,
    flickError: 5.5,
    trackRate: 4,
    trackNoise: 1.6,
    fireTolerance: 7,
    headChance: 0.1,
    placementDrop: 16,
    turnRate: 200,
    counterStrafe: 0,
    strafe: 0.05,
    strafeEvery: [0.8, 1.6],
    burst: [12, 30],
    burstPause: [0.6, 1.1],
    recoilControl: 0.1,
    crouchSpray: 0.05,
    walkNear: 0,
    fov: 90,
    hearing: 0.6,
    retreat: false,
    runAndGun: true,
    wallhack: false,
  },
  prata: {
    id: 'prata',
    name: 'Prata',
    color: '#c9d2d6',
    desc: 'Já para às vezes pra atirar, mira na altura do peito, spray longo.',
    reaction: [340, 460],
    reactionPerDeg: 5,
    flickBase: 120,
    flickPerDeg: 7,
    flickError: 4,
    trackRate: 6,
    trackNoise: 1.1,
    fireTolerance: 4.5,
    headChance: 0.2,
    placementDrop: 9,
    turnRate: 260,
    counterStrafe: 0.25,
    strafe: 0.2,
    strafeEvery: [0.6, 1.2],
    burst: [6, 14],
    burstPause: [0.5, 0.9],
    recoilControl: 0.3,
    crouchSpray: 0.15,
    walkNear: 0.1,
    fov: 100,
    hearing: 0.8,
    retreat: false,
    runAndGun: false,
    wallhack: false,
  },
  diamante: {
    id: 'diamante',
    name: 'Diamante',
    color: '#c58cf7',
    desc: 'Counter-strafe, mira quase na cabeça, rajadas de 3 a 6 e ADAD entre elas.',
    reaction: [250, 320],
    reactionPerDeg: 3,
    flickBase: 90,
    flickPerDeg: 4.5,
    flickError: 2.2,
    trackRate: 10,
    trackNoise: 0.6,
    fireTolerance: 2.5,
    headChance: 0.45,
    placementDrop: 2.5,
    turnRate: 360,
    counterStrafe: 0.85,
    strafe: 0.7,
    strafeEvery: [0.3, 0.6],
    burst: [3, 6],
    burstPause: [0.25, 0.5],
    recoilControl: 0.65,
    crouchSpray: 0.2,
    walkNear: 0.6,
    fov: 110,
    hearing: 1,
    retreat: false,
    runAndGun: false,
    wallhack: false,
  },
  radiante: {
    id: 'radiante',
    name: 'Radiante',
    color: '#ffe680',
    desc: 'Mira na cabeça o tempo todo, tap e rajada curta, ADAD rápido, chega caminhando.',
    reaction: [195, 250],
    reactionPerDeg: 2,
    flickBase: 75,
    flickPerDeg: 3.2,
    flickError: 1.3,
    trackRate: 14,
    trackNoise: 0.35,
    fireTolerance: 1.6,
    headChance: 0.7,
    placementDrop: 0.8,
    turnRate: 480,
    counterStrafe: 1,
    strafe: 0.85,
    strafeEvery: [0.22, 0.45],
    burst: [1, 4],
    burstPause: [0.18, 0.35],
    recoilControl: 0.85,
    crouchSpray: 0.1,
    walkNear: 0.85,
    fov: 115,
    hearing: 1.1,
    retreat: true,
    runAndGun: false,
    wallhack: false,
  },
  pro: {
    id: 'pro',
    name: 'Pro player',
    color: '#ff4655',
    desc: 'Reação de campeonato, pré-mira nos ângulos, recua quando toma dano, quase sem erro.',
    reaction: [165, 210],
    reactionPerDeg: 1.5,
    flickBase: 65,
    flickPerDeg: 2.6,
    flickError: 0.9,
    trackRate: 18,
    trackNoise: 0.25,
    fireTolerance: 1.2,
    headChance: 0.8,
    placementDrop: 0,
    turnRate: 560,
    counterStrafe: 1,
    strafe: 0.9,
    strafeEvery: [0.18, 0.4],
    burst: [1, 3],
    burstPause: [0.15, 0.3],
    recoilControl: 0.92,
    crouchSpray: 0.1,
    walkNear: 0.95,
    fov: 120,
    hearing: 1.2,
    retreat: true,
    runAndGun: false,
    wallhack: false,
  },
  xiter: {
    id: 'xiter',
    name: 'Xiter',
    color: '#39ff6a',
    desc: 'Aimbot, wallhack e triggerbot: te segue pela parede e atira na cabeça no instante em que aparece.',
    reaction: [40, 80],
    reactionPerDeg: 0,
    flickBase: 15,
    flickPerDeg: 0.4,
    flickError: 0.05,
    trackRate: 60,
    trackNoise: 0,
    fireTolerance: 0.4,
    headChance: 1,
    placementDrop: 0,
    turnRate: 3000,
    counterStrafe: 1,
    strafe: 0.5,
    strafeEvery: [0.3, 0.6],
    burst: [3, 30],
    burstPause: [0.05, 0.1],
    recoilControl: 1,
    crouchSpray: 0,
    walkNear: 0.3,
    fov: 360,
    hearing: 3,
    retreat: false,
    runAndGun: false,
    wallhack: true,
  },
};

/** Elo intermediário: mistura numérica de dois perfis calibrados (t = 0 é o de baixo). */
function mix(
  a: RankProfile,
  b: RankProfile,
  t: number,
  head: Pick<RankProfile, 'id' | 'name' | 'color' | 'desc' | 'reaction'>,
): RankProfile {
  const out = { ...a } as Record<string, unknown>;
  const ra = a as unknown as Record<string, unknown>;
  const rb = b as unknown as Record<string, unknown>;
  for (const key of Object.keys(ra)) {
    const va = ra[key];
    const vb = rb[key];
    if (typeof va === 'number' && typeof vb === 'number') {
      out[key] = Math.round((va + (vb - va) * t) * 100) / 100;
    } else if (Array.isArray(va) && Array.isArray(vb)) {
      out[key] = [0, 1].map((i) => Math.round(((va[i] as number) + ((vb[i] as number) - (va[i] as number)) * t) * 100) / 100);
    } else if (typeof va === 'boolean') {
      out[key] = t < 0.5 ? va : vb;
    }
  }
  const rank = { ...(out as unknown as RankProfile), ...head };
  rank.burst = [Math.round(rank.burst[0]), Math.round(rank.burst[1])];

  return rank;
}

export const RANKS: Record<RankId, RankProfile> = {
  ferro: BASE.ferro,
  bronze: mix(BASE.ferro, BASE.prata, 0.5, {
    id: 'bronze',
    name: 'Bronze',
    color: '#b97a4a',
    desc: 'Ainda corre atirando de vez em quando, mira baixa, spray longo e sem pausa.',
    reaction: [385, 540],
  }),
  prata: BASE.prata,
  ouro: mix(BASE.prata, BASE.diamante, 0.33, {
    id: 'ouro',
    name: 'Ouro',
    color: '#e6b422',
    desc: 'Para pra atirar na maioria das trocas, mira no peito alto, começa a usar ADAD.',
    reaction: [310, 410],
  }),
  platina: mix(BASE.prata, BASE.diamante, 0.67, {
    id: 'platina',
    name: 'Platina',
    color: '#3fb8b0',
    desc: 'Counter-strafe quase sempre, rajadas médias, mira perto da cabeça.',
    reaction: [280, 360],
  }),
  diamante: BASE.diamante,
  ascendente: mix(BASE.diamante, BASE.radiante, 0.33, {
    id: 'ascendente',
    name: 'Ascendente',
    color: '#4cd07d',
    desc: 'Mira na cabeça na maior parte do tempo, ADAD rápido, chega caminhando.',
    reaction: [230, 295],
  }),
  imortal: mix(BASE.diamante, BASE.radiante, 0.67, {
    id: 'imortal',
    name: 'Imortal',
    color: '#e0457b',
    desc: 'Flick curto e preciso, taps na cabeça, recua quando toma dano.',
    reaction: [210, 270],
  }),
  radiante: BASE.radiante,
  pro: BASE.pro,
  xiter: BASE.xiter,
};

export const RANK_ORDER: RankId[] = [
  'ferro',
  'bronze',
  'prata',
  'ouro',
  'platina',
  'diamante',
  'ascendente',
  'imortal',
  'radiante',
  'pro',
  'xiter',
];

export function between([a, b]: [number, number]): number {
  return a + Math.random() * (b - a);
}

/** normal padrão (Box-Muller) */
export function gauss(): number {
  const u = Math.max(1e-9, Math.random());
  const v = Math.random();

  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
