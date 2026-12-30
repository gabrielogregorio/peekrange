import type { Zone } from './weapons';
import type { WeaponId } from './settings';

// Sons: gravações CC0 em public/sons (créditos em public/sons/CREDITOS.md) quando
// carregam; senão, o som sintetizado aqui (amostra por amostra) vale como reserva.
// Tudo vira AudioBuffer na memória: latência mínima na hora de tocar.

/** gravações por nome de som; cada nome pode ter variações sorteadas */
const RECORDED: Partial<Record<string, string[]>> = {
  'tiro-ak': ['tiro-ak-1', 'tiro-ak-2', 'tiro-ak-3'],
  'tiro-pistola': ['tiro-pistola-1', 'tiro-pistola-2'],
  'dor-voce-1': ['dor-voce-1'],
  'dor-voce-2': ['dor-voce-2'],
  'dor-voce-3': ['dor-voce-3'],
  'morte-voce': ['morte-voce'],
  'dor-bot-1': ['dor-bot-1'],
  'dor-bot-2': ['dor-bot-2'],
  'dor-bot-3': ['dor-bot-3'],
  'morte-bot-1': ['morte-bot-1'],
  'morte-bot-2': ['morte-bot-2'],
  passo: ['passo-1', 'passo-2', 'passo-3'],
};

type Name =
  | 'tiro-ak'
  | 'tiro-pistola'
  | 'hit-cabeca'
  | 'hit-peito'
  | 'hit-barriga'
  | 'hit-braco'
  | 'hit-perna'
  | 'kill'
  | 'kill-cabeca'
  | 'vazio'
  | 'recarga'
  | 'parede'
  | 'passo'
  | 'dor'
  | 'morte'
  | 'rodada'
  | 'tiro-ak-2'
  | 'tiro-ak-3'
  | 'mecanica'
  | 'cauda'
  | 'whiz'
  | 'escudo'
  | 'batida'
  | 'combo'
  | 'crocante'
  | 'dor-voce-1'
  | 'dor-voce-2'
  | 'dor-voce-3'
  | 'morte-voce'
  | 'dor-bot-1'
  | 'dor-bot-2'
  | 'dor-bot-3'
  | 'morte-bot-1'
  | 'morte-bot-2';

function noise(): number {
  return Math.random() * 2 - 1;
}

export class Sfx {
  private ctx: AudioContext;
  private master: GainNode;
  private reverb: ConvolverNode;
  private wet: GainNode;
  private buffers = new Map<Name, AudioBuffer>();
  /** gemidos de dor ligados */
  voices = true;
  private recorded = new Map<string, AudioBuffer[]>();

  constructor(volume: number) {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = volume;
    this.master.connect(this.ctx.destination);
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.impulse(1.1, 3.2);
    this.wet = this.ctx.createGain();
    this.wet.gain.value = 0.22;
    this.reverb.connect(this.wet).connect(this.master);
    this.build();
    void this.loadRecorded();
  }

  /** baixa as gravações do próprio servidor local; o que falhar fica no sintetizado */
  private async loadRecorded(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}sons/`;
    await Promise.all(
      Object.entries(RECORDED).map(async ([name, files]) => {
        const list: AudioBuffer[] = [];
        for (const f of files ?? []) {
          try {
            const res = await fetch(`${base}${f}.ogg`);
            if (!res.ok) {
              continue;
            }
            list.push(await this.ctx.decodeAudioData(await res.arrayBuffer()));
          } catch {
            // sem o arquivo: segue com o sintetizado
          }
        }
        if (list.length > 0) {
          this.recorded.set(name, list);
        }
      }),
    );
  }

  /** gravação (sorteando a variação) ou, na falta, o sintetizado */
  private pick(name: Name): AudioBuffer | undefined {
    // as 3 variações sintéticas do tiro da AK caem todas nas gravações da AK
    const key = name.startsWith('tiro-ak') ? 'tiro-ak' : name;
    const rec = this.recorded.get(key);
    if (rec && rec.length > 0) {
      return rec[Math.floor(Math.random() * rec.length)];
    }

    return this.buffers.get(name);
  }

  /** quantos sons estão vindo de gravação (pro teste e pro menu) */
  get recordedCount(): number {
    return this.recorded.size;
  }

  setVolume(volume: number): void {
    this.master.gain.value = volume;
  }

  resume(): void {
    if (this.ctx.state !== 'running') {
      void this.ctx.resume();
    }
  }

  shot(weapon: WeaponId): void {
    // três variações + mecanismo + cauda: nunca soa igual duas vezes seguidas
    const v = weapon === 'ak' ? (['tiro-ak', 'tiro-ak-2', 'tiro-ak-3'] as Name[])[Math.floor(Math.random() * 3)] : 'tiro-pistola';
    this.play(v, 1, 0.97 + Math.random() * 0.06, true);
    this.play('mecanica', weapon === 'ak' ? 0.35 : 0.45, 0.95 + Math.random() * 0.1, false);
    const rec = this.recorded.has(weapon === 'ak' ? 'tiro-ak' : 'tiro-pistola');
    this.play('cauda', (weapon === 'ak' ? 0.5 : 0.35) * (rec ? 0.4 : 1), 0.9 + Math.random() * 0.1, true);
  }

  hit(zone: Zone, killed: boolean, streak = 0): void {
    this.play(`hit-${zone}` as Name, 1, 1, false);
    if (zone === 'cabeca') {
      this.play('crocante', 0.4, 0.95 + Math.random() * 0.1, false);
    }
    if (killed) {
      this.play(zone === 'cabeca' ? 'kill-cabeca' : 'kill', zone === 'cabeca' ? 0.6 : 0.8, 1, true);
      if (streak > 1) {
        // sequência de kills: cada uma um degrau acima
        this.play('combo', 0.4, Math.pow(2, (Math.min(streak, 6) - 1) * (2 / 12)), true);
      }
    }
  }

  /** bala passando perto: quanto mais perto, mais forte */
  whiz(miss: number, pan: number): void {
    this.spatial('whiz', Math.min(1, 1.1 - miss * 0.4), pan, 0.9 + Math.random() * 0.25, 0);
  }

  heartbeat(): void {
    this.play('batida', 0.8, 1, false);
  }

  /** gemido do bot quando leva tiro; morte tem grito próprio */
  botPain(killed: boolean, dist: number, pan: number, who: number): void {
    if (!this.voices) {
      return;
    }
    const rate = 0.92 + (who % 4) * 0.06 + Math.random() * 0.05;
    const name = killed
      ? ((['morte-bot-1', 'morte-bot-2'] as Name[])[Math.floor(Math.random() * 2)])
      : ((['dor-bot-1', 'dor-bot-2', 'dor-bot-3'] as Name[])[Math.floor(Math.random() * 3)]);
    this.spatial(name, Math.min(0.9, 9 / (5 + dist)), pan, rate, dist);
  }

  wall(): void {
    this.play('parede', 0.35, 0.9 + Math.random() * 0.2, false);
  }

  empty(): void {
    this.play('vazio', 0.6, 1, false);
  }

  reload(): void {
    this.play('recarga', 0.6, 1, false);
  }

  /** tiro de bot: mais baixo e abafado quanto mais longe, com lado (pan -1 esquerda, 1 direita) */
  enemyShot(dist: number, pan: number): void {
    this.spatial('tiro-ak', Math.min(0.9, 7 / (6 + dist)), pan, 0.94 + Math.random() * 0.05, dist);
  }

  footstep(dist: number, pan: number): void {
    this.spatial('passo', Math.min(1, 5 / (3 + dist)), pan, 0.85 + Math.random() * 0.3, dist);
  }

  hurt(head: boolean, shieldHit = false): void {
    this.play('dor', head ? 1 : 0.7, head ? 1.3 : 1, false);
    if (shieldHit) {
      this.play('escudo', 0.6, 0.9 + Math.random() * 0.2, false);
    }
    if (this.voices) {
      const name = (['dor-voce-1', 'dor-voce-2', 'dor-voce-3'] as Name[])[Math.floor(Math.random() * 3)];
      this.play(name, head ? 0.9 : 0.7, 0.95 + Math.random() * 0.1, false);
    }
  }

  death(): void {
    this.play('morte', 0.9, 1, true);
    if (this.voices) {
      this.play('morte-voce', 0.85, 1, true);
    }
  }

  round(won: boolean): void {
    this.play('rodada', 0.7, won ? 1.25 : 0.8, true);
  }

  private spatial(name: Name, gain: number, pan: number, rate: number, dist: number): void {
    const buffer = this.pick(name);
    if (!buffer) {
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    // longe perde agudo
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.max(900, 16000 / (1 + dist / 8));
    src.connect(lp).connect(g).connect(p).connect(this.master);
    if (dist > 10) {
      g.connect(this.reverb);
    }
    src.start();
  }

  private play(name: Name, gain: number, rate: number, reverb: boolean): void {
    const buffer = this.pick(name);
    if (!buffer) {
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.master);
    if (reverb) {
      g.connect(this.reverb);
    }
    src.start();
  }

  private impulse(seconds: number, decay: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        data[i] = noise() * Math.pow(1 - i / len, decay);
      }
    }

    return buf;
  }

  private make(seconds: number, fn: (t: number, i: number) => number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(1, len, rate);
    const data = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < len; i += 1) {
      data[i] = fn(i / rate, i);
      peak = Math.max(peak, Math.abs(data[i]));
    }
    // normaliza e corta qualquer estalo no fim
    const scale = peak > 0 ? 0.95 / peak : 1;
    for (let i = 0; i < len; i += 1) {
      const fadeOut = Math.min(1, (len - i) / (rate * 0.004));
      data[i] *= scale * fadeOut;
    }

    return buf;
  }

  private gunshot(opts: {
    seconds: number;
    thumpHz: number;
    thumpDecay: number;
    crackDecay: number;
    bodyDecay: number;
    lpStart: number;
    thumpGain: number;
  }): AudioBuffer {
    const rate = this.ctx.sampleRate;
    let lp = 0;
    let lp2 = 0;
    let phase = 0;

    return this.make(opts.seconds, (t) => {
      // estalo: ruído branco muito curto
      const crack = noise() * Math.exp(-t / opts.crackDecay);
      // corpo: ruído com passa-baixa que vai fechando
      const cutoff = opts.lpStart * Math.exp(-t * 9) + 300;
      const a = Math.min(1, (2 * Math.PI * cutoff) / rate);
      lp += a * (noise() - lp);
      lp2 += a * (lp - lp2);
      const body = lp2 * 3.2 * Math.exp(-t / opts.bodyDecay);
      // pancada grave com queda de afinação: é o "peso" do tiro
      const hz = opts.thumpHz * (0.45 + 0.55 * Math.exp(-t * 30));
      phase += (2 * Math.PI * hz) / rate;
      const thump = Math.sin(phase) * Math.exp(-t / opts.thumpDecay) * opts.thumpGain;
      const mix = crack * 0.55 + body + thump;

      return Math.tanh(mix * 1.6);
    });
  }

  /**
   * Voz sintética por formantes: pulso glotal (fonte) passando por 3 ressonadores
   * (as vogais). É uma voz original, gerada aqui, nada gravado de jogo.
   */
  private voice(
    seconds: number,
    f0: [number, number],
    formants: Array<[hz: number, bw: number, gain: number]>,
    breath: number,
    shape: (t: number) => number,
  ): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const state = formants.map(() => ({ y1: 0, y2: 0 }));
    const coef = formants.map(([hz, bw]) => {
      const r = Math.exp((-Math.PI * bw) / rate);

      return { a1: 2 * r * Math.cos((2 * Math.PI * hz) / rate), a2: r * r, b0: 1 - r };
    });
    let phase = 0;
    let jitter = 0;

    return this.make(seconds, (t) => {
      const k = t / seconds;
      // afinação cai ao longo do gemido, com tremor leve (soa humano)
      jitter += (Math.random() - 0.5) * 0.02;
      jitter *= 0.995;
      const hz = (f0[0] + (f0[1] - f0[0]) * k) * (1 + jitter + 0.015 * Math.sin(t * 38));
      phase += hz / rate;
      if (phase >= 1) {
        phase -= 1;
      }
      // pulso glotal: abre rápido, fecha devagar
      const glottal = phase < 0.4 ? Math.sin((phase / 0.4) * Math.PI) ** 2 : 0;
      const src = glottal - 0.3 + noise() * breath;
      let out = 0;
      for (let i = 0; i < formants.length; i += 1) {
        const c = coef[i];
        const st = state[i];
        const y = c.b0 * src + c.a1 * st.y1 - c.a2 * st.y2;
        st.y2 = st.y1;
        st.y1 = y;
        out += y * formants[i][2];
      }

      return Math.tanh(out * 4) * shape(k);
    });
  }

  private tone(
    seconds: number,
    partials: Array<[hz: number, gain: number, decay: number]>,
    noiseAmt: number,
    noiseDecay: number,
  ): AudioBuffer {
    return this.make(seconds, (t) => {
      let v = 0;
      for (const [hz, gain, decay] of partials) {
        v += Math.sin(2 * Math.PI * hz * t) * gain * Math.exp(-t / decay);
      }
      v += noise() * noiseAmt * Math.exp(-t / noiseDecay);
      const attack = Math.min(1, t / 0.0015);

      return v * attack;
    });
  }

  private build(): void {
    this.buffers.set(
      'tiro-ak',
      this.gunshot({
        seconds: 0.45,
        thumpHz: 110,
        thumpDecay: 0.07,
        crackDecay: 0.006,
        bodyDecay: 0.09,
        lpStart: 5200,
        thumpGain: 1.1,
      }),
    );
    this.buffers.set(
      'tiro-pistola',
      this.gunshot({
        seconds: 0.32,
        thumpHz: 160,
        thumpDecay: 0.04,
        crackDecay: 0.004,
        bodyDecay: 0.05,
        lpStart: 7000,
        thumpGain: 0.75,
      }),
    );
    // cabeça: "toc" grave e seco, tipo capacete batendo; nada de sino agudo
    this.buffers.set(
      'hit-cabeca',
      this.tone(
        0.28,
        [
          [196, 0.9, 0.06],
          [294, 0.5, 0.045],
          [392, 0.25, 0.03],
        ],
        0.45,
        0.01,
      ),
    );
    // peito: pancada seca média, ainda boa
    this.buffers.set(
      'hit-peito',
      this.tone(
        0.22,
        [
          [520, 0.8, 0.05],
          [780, 0.35, 0.03],
        ],
        0.5,
        0.015,
      ),
    );
    this.buffers.set(
      'hit-barriga',
      this.tone(
        0.2,
        [
          [380, 0.8, 0.045],
          [570, 0.2, 0.025],
        ],
        0.4,
        0.018,
      ),
    );
    // braço e perna: abafado, sem brilho, pra soar "menos gostoso"
    this.buffers.set('hit-braco', this.tone(0.16, [[240, 0.7, 0.035]], 0.35, 0.02));
    this.buffers.set('hit-perna', this.tone(0.15, [[180, 0.7, 0.03]], 0.3, 0.02));
    // kill normal: pop subindo
    this.buffers.set(
      'kill',
      this.make(0.25, (t) => {
        const hz = 600 + 900 * Math.min(1, t / 0.08);

        return Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / 0.07);
      }),
    );
    // kill na cabeça: baque grave e fundo, sem agudo
    this.buffers.set(
      'kill-cabeca',
      this.tone(
        0.45,
        [
          [98, 0.9, 0.14],
          [147, 0.5, 0.1],
          [196, 0.25, 0.07],
        ],
        0.2,
        0.012,
      ),
    );
    this.buffers.set('vazio', this.tone(0.06, [[2400, 0.3, 0.01]], 0.8, 0.006));
    this.buffers.set(
      'recarga',
      this.make(0.5, (t) => {
        const c1 = t < 0.03 ? noise() * Math.exp(-t / 0.006) : 0;
        const t2 = t - 0.32;
        const c2 = t2 > 0 && t2 < 0.04 ? noise() * Math.exp(-t2 / 0.008) : 0;

        return c1 * 0.8 + c2;
      }),
    );
    this.buffers.set('parede', this.tone(0.09, [[900, 0.3, 0.02]], 0.9, 0.01));
    this.buffers.set(
      'tiro-ak-2',
      this.gunshot({ seconds: 0.45, thumpHz: 100, thumpDecay: 0.075, crackDecay: 0.005, bodyDecay: 0.1, lpStart: 4800, thumpGain: 1.2 }),
    );
    this.buffers.set(
      'tiro-ak-3',
      this.gunshot({ seconds: 0.45, thumpHz: 120, thumpDecay: 0.065, crackDecay: 0.007, bodyDecay: 0.085, lpStart: 5600, thumpGain: 1.05 }),
    );
    // mecanismo: dois cliques metálicos do ferrolho
    this.buffers.set(
      'mecanica',
      this.make(0.09, (t) => {
        const a = Math.sin(2 * Math.PI * 3400 * t) * Math.exp(-t / 0.004);
        const t2 = t - 0.035;
        const b = t2 > 0 ? Math.sin(2 * Math.PI * 2600 * t2) * Math.exp(-t2 / 0.005) : 0;

        return (a + b * 0.8 + noise() * 0.3 * Math.exp(-t / 0.006)) * 0.8;
      }),
    );
    // cauda: eco grave que espalha depois do estampido (dá "tamanho" ao tiro)
    {
      let lp = 0;
      this.buffers.set(
        'cauda',
        this.make(0.9, (t) => {
          lp += 0.04 * (noise() - lp);

          return lp * 6 * Math.exp(-t / 0.22) * Math.min(1, t / 0.02);
        }),
      );
    }
    // estalo de bala passando: chiado que cai de afinação + estalo seco
    {
      let lp = 0;
      let hp = 0;
      this.buffers.set(
        'whiz',
        this.make(0.22, (t) => {
          const cut = 0.5 * Math.exp(-t * 12) + 0.05;
          lp += cut * (noise() - lp);
          hp = lp - hp * 0.6;
          const crack = t < 0.004 ? noise() : 0;
          const env = Math.min(1, t / 0.01) * Math.exp(-t / 0.06);

          return hp * env * 2 + crack * 0.9;
        }),
      );
    }
    // escudo absorvendo: "plim" metálico grave
    this.buffers.set('escudo', this.tone(0.25, [[330, 0.6, 0.06], [495, 0.3, 0.04]], 0.3, 0.01));
    // batimento: tum-tum grave
    this.buffers.set(
      'batida',
      this.make(0.5, (t) => {
        const beat = (x: number) => (x > 0 ? Math.sin(2 * Math.PI * 55 * x) * Math.exp(-x / 0.05) : 0);

        return beat(t) + beat(t - 0.2) * 0.75;
      }),
    );
    // sequência de kills: acorde curto que sobe a cada kill
    this.buffers.set('combo', this.tone(0.3, [[262, 0.5, 0.09], [392, 0.3, 0.07]], 0, 0.01));
    // crocância do headshot: estalo curto e abafado por cima do toc
    {
      let hp = 0;
      this.buffers.set(
        'crocante',
        this.make(0.08, (t) => {
          // passa-baixa: estalo abafado, sem chiado agudo
          hp += 0.25 * (noise() - hp);

          return hp * 2 * Math.exp(-t / 0.015) * (Math.random() < 0.3 ? 1 : 0.4);
        }),
      );
    }
    // vozes de dor (formantes de "uh", "ah", "eh"); você mais grave, bots variados
    const fade = (atk: number, rel: number) => (k: number) => Math.min(1, k / atk) * Math.min(1, (1 - k) / rel);
    this.buffers.set('dor-voce-1', this.voice(0.28, [135, 95], [[640, 90, 1], [1190, 110, 0.6], [2390, 160, 0.25]], 0.25, fade(0.08, 0.5)));
    this.buffers.set('dor-voce-2', this.voice(0.22, [150, 110], [[700, 90, 1], [1220, 110, 0.55], [2600, 170, 0.2]], 0.3, fade(0.06, 0.6)));
    this.buffers.set('dor-voce-3', this.voice(0.32, [125, 90], [[530, 80, 1], [1840, 120, 0.5], [2480, 160, 0.25]], 0.2, fade(0.1, 0.45)));
    this.buffers.set('morte-voce', this.voice(0.85, [160, 70], [[760, 100, 1], [1150, 120, 0.6], [2500, 170, 0.25]], 0.35, fade(0.05, 0.7)));
    this.buffers.set('dor-bot-1', this.voice(0.24, [175, 130], [[800, 100, 1], [1150, 120, 0.6], [2900, 180, 0.25]], 0.25, fade(0.07, 0.5)));
    this.buffers.set('dor-bot-2', this.voice(0.2, [190, 150], [[640, 90, 1], [1190, 110, 0.6], [2390, 160, 0.25]], 0.3, fade(0.05, 0.6)));
    this.buffers.set('dor-bot-3', this.voice(0.28, [165, 120], [[530, 80, 1], [1840, 120, 0.5], [2480, 160, 0.25]], 0.25, fade(0.08, 0.5)));
    this.buffers.set('morte-bot-1', this.voice(0.7, [200, 90], [[800, 100, 1], [1150, 120, 0.6], [2900, 180, 0.25]], 0.35, fade(0.05, 0.7)));
    this.buffers.set('morte-bot-2', this.voice(0.6, [180, 85], [[700, 100, 1], [1220, 120, 0.6], [2600, 170, 0.25]], 0.4, fade(0.04, 0.75)));
    // passo: baque grave curto + arrasto
    this.buffers.set('passo', this.tone(0.12, [[95, 0.9, 0.03], [190, 0.3, 0.02]], 0.5, 0.012));
    // dano recebido: pancada surda
    this.buffers.set('dor', this.tone(0.25, [[70, 1, 0.08], [140, 0.4, 0.05]], 0.6, 0.02));
    this.buffers.set(
      'morte',
      this.make(0.9, (t) => {
        const hz = 220 * Math.exp(-t * 1.6);

        return Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / 0.35) + noise() * 0.2 * Math.exp(-t / 0.05);
      }),
    );
    this.buffers.set(
      'rodada',
      this.tone(
        0.8,
        [
          [523, 0.6, 0.3],
          [659, 0.5, 0.3],
          [784, 0.5, 0.3],
        ],
        0,
        0.01,
      ),
    );
  }
}
