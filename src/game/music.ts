// Música de fundo: faixas CC0 em public/musica (créditos em public/musica/CREDITOS.md).
// Fica num <audio> à parte do Web Audio dos efeitos, pra tocar em stream sem decodificar tudo na memória.

export type TrackId = 'off' | 'luta' | 'eletronica' | 'corrida' | 'aventura' | 'espaco';

export const TRACKS: { id: TrackId; name: string }[] = [
  { id: 'off', name: 'Sem música' },
  { id: 'luta', name: 'Luta rápida' },
  { id: 'eletronica', name: 'Eletrônica' },
  { id: 'corrida', name: 'Corrida 170 bpm' },
  { id: 'aventura', name: 'Aventura' },
  { id: 'espaco', name: 'Espaço' },
];

export function nextTrack(id: TrackId): TrackId {
  const i = TRACKS.findIndex((t) => t.id === id);

  return TRACKS[(i + 1) % TRACKS.length].id;
}

class Music {
  private el: HTMLAudioElement | null = null;
  private current: TrackId = 'off';

  /** troca a faixa e o volume; só toca depois de um gesto do usuário (regra do navegador) */
  set(id: TrackId, volume: number): void {
    if (!this.el) {
      this.el = new Audio();
      this.el.loop = true;
      this.el.preload = 'none';
    }
    this.el.volume = Math.max(0, Math.min(1, volume));
    if (id === this.current) {
      if (id !== 'off' && this.el.paused) {
        void this.el.play().catch(() => undefined);
      }

      return;
    }
    this.current = id;
    if (id === 'off') {
      this.el.pause();

      return;
    }
    this.el.src = `${import.meta.env.BASE_URL}musica/${id}.ogg`;
    void this.el.play().catch(() => undefined);
  }
}

export const music = new Music();
