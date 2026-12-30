// Conversão de sensibilidade por "yaw": graus que a câmera gira por contagem
// do mouse com sensibilidade 1. Com o yaw dos dois jogos, a conversão preserva
// a distância física (cm) que o mouse anda pra dar uma volta de 360°.

export interface GameSens {
  id: string;
  name: string;
  /** graus por contagem com sens = 1 */
  yaw: number;
  note?: string;
}

/** jogos com yaw conhecido; qualquer outro entra como jogo do usuário (cm/360 medido ou yaw) */
export const GAMES: GameSens[] = [
  { id: 'generico', name: 'Genérico', yaw: 0.022, note: 'yaw 0.022, o mais comum em FPS de PC' },
  { id: 'valorant', name: 'Valorant', yaw: 0.07 },
  { id: 'cs2', name: 'CS2 / CS:GO', yaw: 0.022 },
  { id: 'cs16', name: 'CS 1.6', yaw: 0.022, note: 'm_yaw padrão 0.022, sem m_filter' },
  { id: 'apex', name: 'Apex Legends', yaw: 0.022 },
  { id: 'tf2', name: 'TF2 / Quake / Source', yaw: 0.022 },
  { id: 'overwatch', name: 'Overwatch 2', yaw: 0.0066 },
];

export const CM_PER_INCH = 2.54;

/** tabela pronta + jogos que a pessoa cadastrou */
export function allGames(custom: GameSens[]): GameSens[] {
  return [...GAMES, ...custom];
}

/** yaw do jogo, ou null se ele não existe mais (jogo cadastrado que foi apagado) */
export function yawOf(id: string, custom: GameSens[]): number | null {
  return allGames(custom).find((g) => g.id === id)?.yaw ?? null;
}

export function cmPer360(sens: number, dpi: number, yaw: number): number {
  return (360 / (sens * yaw * dpi)) * CM_PER_INCH;
}

export function convertSens(
  sens: number,
  fromYaw: number,
  fromDpi: number,
  toYaw: number,
  toDpi: number,
): number {
  return (sens * fromYaw * fromDpi) / (toYaw * toDpi);
}

/** yaw a partir de uma medição: sens S, DPI D, C cm pra dar 360° */
export function yawFromMeasurement(sens: number, dpi: number, cm: number): number {
  return (360 * CM_PER_INCH) / (cm * sens * dpi);
}

export function roundSens(value: number): number {
  if (value >= 10) {
    return Math.round(value * 100) / 100;
  }

  return Math.round(value * 10000) / 10000;
}
