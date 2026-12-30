import * as THREE from 'three';

// Skins originais do Peekrange (nada copiado de jogo nenhum). Cada skin pinta três
// papéis da arma: corpo, detalhe e partes escuras; algumas têm brilho e padrão.

export type SkinId = 'padrao' | 'brasa' | 'neon' | 'ouro' | 'carbono' | 'gelo' | 'tigre';

interface Paint {
  color: number;
  emissive?: number;
  emissiveIntensity?: number;
  pattern?: 'listras' | 'favo' | 'cristal' | 'tigre';
  patternColor?: string;
}

export interface Skin {
  id: SkinId;
  name: string;
  desc: string;
  body: Paint;
  accent: Paint;
  dark: Paint;
  /** cor do clarão do cano e do rastro */
  flash: number;
}

export const SKINS: Record<SkinId, Skin> = {
  padrao: {
    id: 'padrao',
    name: 'Padrão',
    desc: 'Metal fosco e madeira.',
    body: { color: 0x2b2e35 },
    accent: { color: 0xa0582c },
    dark: { color: 0x16181c },
    flash: 0xfff1b0,
  },
  brasa: {
    id: 'brasa',
    name: 'Brasa',
    desc: 'Preto queimado com veios laranja que brilham.',
    body: { color: 0x1c1512, pattern: 'cristal', patternColor: '#ff6a1a' },
    accent: { color: 0xff5a14, emissive: 0xff3c00, emissiveIntensity: 0.9 },
    dark: { color: 0x0e0b0a },
    flash: 0xff8a3a,
  },
  neon: {
    id: 'neon',
    name: 'Neon',
    desc: 'Grafite com linhas ciano acesas.',
    body: { color: 0x22252e, pattern: 'listras', patternColor: '#2ee6f4' },
    accent: { color: 0x2ee6f4, emissive: 0x18d0ff, emissiveIntensity: 1.1 },
    dark: { color: 0x101218 },
    flash: 0x8ef6ff,
  },
  ouro: {
    id: 'ouro',
    name: 'Ouro polido',
    desc: 'Dourado com detalhe marfim.',
    body: { color: 0xd9a53a, emissive: 0x3a2400, emissiveIntensity: 0.4 },
    accent: { color: 0xf2ead8 },
    dark: { color: 0x6b4b16 },
    flash: 0xffe27a,
  },
  carbono: {
    id: 'carbono',
    name: 'Carbono',
    desc: 'Trama de fibra escura com vermelho.',
    body: { color: 0x34363c, pattern: 'favo', patternColor: '#1b1c20' },
    accent: { color: 0xe23a3a },
    dark: { color: 0x121316 },
    flash: 0xfff1b0,
  },
  gelo: {
    id: 'gelo',
    name: 'Gelo',
    desc: 'Branco azulado com cristais.',
    body: { color: 0xdbeaf5, pattern: 'cristal', patternColor: '#8fc7ef' },
    accent: { color: 0x7fc6ff, emissive: 0x2d7fd0, emissiveIntensity: 0.5 },
    dark: { color: 0x5d7489 },
    flash: 0xc9ecff,
  },
  tigre: {
    id: 'tigre',
    name: 'Tigre coral',
    desc: 'Coral com listras pretas e cabo creme.',
    body: { color: 0xff7a59, pattern: 'tigre', patternColor: '#1a1414' },
    accent: { color: 0xf2e3c6 },
    dark: { color: 0x241a18 },
    flash: 0xffd0a0,
  },
};

export const SKIN_ORDER: SkinId[] = ['padrao', 'brasa', 'neon', 'ouro', 'carbono', 'gelo', 'tigre'];

const patternCache = new Map<string, THREE.CanvasTexture>();

function patternTex(kind: NonNullable<Paint['pattern']>, color: string): THREE.CanvasTexture {
  const key = `${kind}-${color}`;
  const hit = patternCache.get(key);
  if (hit) {
    return hit;
  }
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = color;
    g.fillStyle = color;
    if (kind === 'listras') {
      g.lineWidth = 4;
      for (let x = -128; x < 256; x += 22) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + 128, 128);
        g.stroke();
      }
    } else if (kind === 'favo') {
      for (let y = 0; y < 128; y += 8) {
        for (let x = (y / 8) % 2 === 0 ? 0 : 4; x < 128; x += 8) {
          g.globalAlpha = 0.5;
          g.fillRect(x, y, 4, 4);
        }
      }
    } else if (kind === 'cristal') {
      let a = 9;
      const rnd = () => {
        a = (a * 16807) % 2147483647;

        return a / 2147483647;
      };
      g.lineWidth = 2;
      for (let i = 0; i < 14; i += 1) {
        g.beginPath();
        let x = rnd() * 128;
        let y = rnd() * 128;
        g.moveTo(x, y);
        for (let k = 0; k < 4; k += 1) {
          x += (rnd() - 0.5) * 50;
          y += (rnd() - 0.5) * 50;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    } else {
      for (let x = 0; x < 128; x += 26) {
        g.beginPath();
        g.moveTo(x, 0);
        g.quadraticCurveTo(x + 14, 64, x + 4, 128);
        g.lineTo(x + 12, 128);
        g.quadraticCurveTo(x + 22, 64, x + 9, 0);
        g.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  patternCache.set(key, tex);

  return tex;
}

export function paintMaterial(m: THREE.MeshLambertMaterial, p: Paint): void {
  m.color.setHex(p.pattern ? 0xffffff : p.color);
  if (p.pattern) {
    // o padrão vem pintado sobre a cor base: multiplica a textura pela cor
    m.color.setHex(p.color);
    m.map = patternTex(p.pattern, p.patternColor ?? '#000000');
  } else {
    m.map = null;
  }
  m.emissive.setHex(p.emissive ?? 0x000000);
  m.emissiveIntensity = p.emissiveIntensity ?? 0;
  m.needsUpdate = true;
}
