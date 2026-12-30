import * as THREE from 'three';
import { sky, toon, type World } from './world';

// Mapas originais de shooter tático (bombsites, meio, corredores), montados numa grade de 2 m.
// Não são cópia de mapa de jogo nenhum. Cada mapa é uma lista de "escavações" num bloco
// sólido + caixas de cobertura. A grade vira, de uma vez: colisão, malha unida por
// material (poucos draw calls) e navegação dos bots.

export type MapId = 'ocre' | 'doca' | 'arena';

export const CELL = 2;

type Ch = '#' | '.' | 'A' | 'B' | 'E' | 'P' | 'c' | 'C' | 'K' | 'k' | '=';

interface MapSpec {
  id: MapId;
  name: string;
  desc: string;
  cols: number;
  rows: number;
  wallHeight: number;
  theme: Theme;
  carve: Array<[number, number, number, number, Ch]>;
  props: Array<[number, number, Ch] | [number, number, number, number, Ch]>;
}

interface Theme {
  floor: string;
  floorLine: string;
  siteA: string;
  siteB: string;
  spawnE: string;
  spawnP: string;
  wall: string;
  wallBand: string;
  wallTop: string;
  crate: string;
  crateEdge: string;
  container: number[];
  sky: [number, number];
  fog: number;
}

const OCRE: MapSpec = {
  id: 'ocre',
  name: 'Ocre',
  desc: 'Vila de pedra no deserto: site A à esquerda, B à direita, meio estreito. Bom pra 5 a 10 bots.',
  cols: 32,
  rows: 42,
  wallHeight: 5,
  theme: {
    floor: '#d9c39a',
    floorLine: '#c7ad80',
    siteA: '#e6b27a',
    siteB: '#b9a6d9',
    spawnE: '#c98f86',
    spawnP: '#86b4c9',
    wall: '#efe3cc',
    wallBand: '#3fb8af',
    wallTop: '#d8c8a8',
    crate: '#b98552',
    crateEdge: '#7d5530',
    container: [0x3fb8af, 0xff7a59, 0x7a6ff0],
    sky: [0x4a8fe0, 0xf6d9b8],
    fog: 0xf3dcc0,
  },
  carve: [
    [12, 1, 19, 5, 'E'],
    [4, 4, 11, 6, '.'],
    [20, 4, 28, 6, '.'],
    [2, 7, 11, 15, 'A'],
    [21, 7, 29, 15, 'B'],
    [14, 6, 17, 26, '.'],
    [10, 12, 13, 13, '.'],
    [18, 19, 23, 20, '.'],
    [21, 16, 23, 20, '.'],
    [2, 16, 6, 30, '.'],
    [26, 16, 29, 30, '.'],
    [2, 31, 29, 33, '.'],
    [14, 26, 17, 30, '.'],
    [11, 34, 20, 39, 'P'],
    [7, 27, 10, 30, '.'],
  ],
  props: [
    // meio com porta de 2 células
    [14, 15, '#'],
    [17, 15, '#'],
    // site A
    [5, 10, 'C'],
    [6, 10, 'C'],
    [9, 13, 'c'],
    [3, 8, 'c'],
    [8, 8, '='],
    // site B
    [24, 10, 'C'],
    [25, 11, 'C'],
    [28, 8, 'c'],
    [22, 14, 'c'],
    [27, 13, '='],
    // corredores
    [15, 21, 'c'],
    [4, 22, 'c'],
    [27, 24, 'c'],
    [8, 32, 'C'],
    [23, 32, 'C'],
    [15, 31, 'c'],
    [19, 3, 'c'],
    [12, 3, 'c'],
    // chicane no fim do meio: nenhuma linha reta de spawn a spawn
    [15, 26, 17, 26, '#'],
    [14, 28, 16, 28, '#'],
  ],
};

const DOCA: MapSpec = {
  id: 'doca',
  name: 'Doca',
  desc: 'Pátio de contêineres no porto: muitas quinas, linhas longas entre as pilhas. Bom pra 2 a 6 bots.',
  cols: 28,
  rows: 32,
  wallHeight: 6,
  theme: {
    floor: '#9aa3a8',
    floorLine: '#e8c547',
    siteA: '#a8b3a0',
    siteB: '#a5a0b3',
    spawnE: '#b39a9a',
    spawnP: '#9ab0b3',
    wall: '#5b6c8f',
    wallBand: '#ff7a59',
    wallTop: '#3e4a63',
    crate: '#b98552',
    crateEdge: '#7d5530',
    container: [0xd0473a, 0x2a7fbf, 0xe8a33a, 0x2a9d8f, 0x7a6ff0],
    sky: [0x3f7fd0, 0xdce8f0],
    fog: 0xd6e2ea,
  },
  carve: [
    [1, 1, 26, 30, '.'],
    [9, 1, 18, 3, 'E'],
    [9, 28, 18, 30, 'P'],
    [2, 10, 8, 16, 'A'],
    [19, 15, 25, 21, 'B'],
  ],
  props: [
    // contêineres (2 x 6 m = 1 x 3 células), alguns empilhados (k)
    [4, 5, 6, 5, 'K'],
    [11, 6, 11, 8, 'k'],
    [16, 5, 18, 5, 'K'],
    [21, 4, 21, 6, 'K'],
    [23, 9, 25, 9, 'k'],
    [6, 9, 6, 11, 'K'],
    [13, 11, 15, 11, 'K'],
    [10, 14, 10, 16, 'k'],
    [17, 13, 17, 15, 'K'],
    [3, 19, 5, 19, 'K'],
    [13, 18, 13, 20, 'K'],
    [21, 23, 23, 23, 'K'],
    [8, 22, 10, 22, 'k'],
    [16, 24, 16, 26, 'K'],
    [4, 25, 4, 27, 'K'],
    [23, 27, 25, 27, 'K'],
    [5, 14, 'c'],
    [22, 17, 'c'],
    [20, 20, 'C'],
    [19, 10, 'c'],
    [7, 18, 'c'],
    [12, 23, 'c'],
    [14, 2, 'c'],
    [13, 29, 'c'],
    // fecha a linha reta entre os spawns
    [11, 15, 12, 17, 'K'],
    [15, 17, 17, 17, 'K'],
  ],
};

const ARENA: MapSpec = {
  id: 'arena',
  name: 'Arena',
  desc: 'Pátio pequeno e simétrico pra duelo: 1 a 3 bots, troca rápida.',
  cols: 18,
  rows: 18,
  wallHeight: 4,
  theme: {
    floor: '#cfd6dc',
    floorLine: '#b4bfc8',
    siteA: '#e6c08a',
    siteB: '#c0a8e0',
    spawnE: '#e0a8a8',
    spawnP: '#a8cce0',
    wall: '#f3eee6',
    wallBand: '#7a6ff0',
    wallTop: '#d6d0c4',
    crate: '#b98552',
    crateEdge: '#7d5530',
    container: [0x7a6ff0, 0xff7a59],
    sky: [0x5a9ae6, 0xf1e3d0],
    fog: 0xefe0cc,
  },
  carve: [
    [1, 1, 16, 16, '.'],
    [6, 1, 11, 2, 'E'],
    [6, 15, 11, 16, 'P'],
    [1, 7, 3, 10, 'A'],
    [14, 7, 16, 10, 'B'],
  ],
  props: [
    [4, 4, 'C'],
    [13, 4, 'C'],
    [4, 13, 'C'],
    [13, 13, 'C'],
    [8, 8, 9, 9, 'k'],
    [6, 6, 'c'],
    [11, 11, 'c'],
    [11, 6, '='],
    [6, 11, '='],
    [2, 8, 'c'],
    [15, 9, 'c'],
  ],
};

export const MAPS: Record<MapId, MapSpec> = { ocre: OCRE, doca: DOCA, arena: ARENA };

const SOLID = new Set<Ch>(['#', 'c', 'C', 'K', 'k', '=']);

export function heightOf(ch: Ch, wallHeight: number): number {
  switch (ch) {
    case '#':
      return wallHeight;
    case 'c':
      return 1.1;
    case 'C':
      return 2.2;
    case '=':
      return 1.05;
    case 'K':
      return 2.6;
    case 'k':
      return 5.2;
    default:
      return 0;
  }
}

export interface Arena extends World {
  id: MapId;
  cols: number;
  rows: number;
  grid: Ch[];
  /** células onde se anda */
  walk: Uint8Array;
  playerSpawns: THREE.Vector3[];
  enemySpawns: THREE.Vector3[];
  /** pontos de segurar ângulo (sites e meio) */
  holds: THREE.Vector3[];
  cellCenter: (c: number, r: number) => THREE.Vector3;
  cellOf: (x: number, z: number) => [number, number];
  isWalk: (c: number, r: number) => boolean;
  /** contorno pro minimapa */
  minimap: HTMLCanvasElement;
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
}

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    draw(g, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }

  return tex;
}

function speckle(g: CanvasRenderingContext2D, s: number, base: string, amount: number, seed: number): void {
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);
  let a = seed;
  const rnd = () => {
    a = (a * 16807) % 2147483647;

    return a / 2147483647;
  };
  for (let i = 0; i < amount; i += 1) {
    const v = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${0.03 + rnd() * 0.04})`;
    const r = 1 + rnd() * 3;
    g.fillRect(rnd() * s, rnd() * s, r, r);
  }
}

interface Batch {
  pos: number[];
  nor: number[];
  uv: number[];
}

/**
 * Caixa com UV em coordenada de mundo (textura não estica): u ao longo da face,
 * v = altura / alturaUV. Sem face de baixo (nunca é vista).
 */
function pushBox(b: Batch, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, uvScale: number, vSpan: number): void {
  const quad = (
    p: Array<[number, number, number]>,
    n: [number, number, number],
    uvs: Array<[number, number]>,
  ) => {
    const idx = [0, 1, 2, 0, 2, 3];
    for (const i of idx) {
      b.pos.push(...p[i]);
      b.nor.push(...n);
      b.uv.push(...uvs[i]);
    }
  };
  const v0 = y0 / vSpan;
  const v1 = y1 / vSpan;
  // +x
  quad(
    [
      [x1, y0, z1],
      [x1, y0, z0],
      [x1, y1, z0],
      [x1, y1, z1],
    ],
    [1, 0, 0],
    [
      [z1 / uvScale, v0],
      [z0 / uvScale, v0],
      [z0 / uvScale, v1],
      [z1 / uvScale, v1],
    ],
  );
  // -x
  quad(
    [
      [x0, y0, z0],
      [x0, y0, z1],
      [x0, y1, z1],
      [x0, y1, z0],
    ],
    [-1, 0, 0],
    [
      [z0 / uvScale, v0],
      [z1 / uvScale, v0],
      [z1 / uvScale, v1],
      [z0 / uvScale, v1],
    ],
  );
  // +z
  quad(
    [
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ],
    [0, 0, 1],
    [
      [x0 / uvScale, v0],
      [x1 / uvScale, v0],
      [x1 / uvScale, v1],
      [x0 / uvScale, v1],
    ],
  );
  // -z
  quad(
    [
      [x1, y0, z0],
      [x0, y0, z0],
      [x0, y1, z0],
      [x1, y1, z0],
    ],
    [0, 0, -1],
    [
      [x1 / uvScale, v0],
      [x0 / uvScale, v0],
      [x0 / uvScale, v1],
      [x1 / uvScale, v1],
    ],
  );
  // topo
  quad(
    [
      [x0, y1, z1],
      [x1, y1, z1],
      [x1, y1, z0],
      [x0, y1, z0],
    ],
    [0, 1, 0],
    [
      [x0 / uvScale, z1 / uvScale],
      [x1 / uvScale, z1 / uvScale],
      [x1 / uvScale, z0 / uvScale],
      [x0 / uvScale, z0 / uvScale],
    ],
  );
}

function batchMesh(b: Batch, mat: THREE.Material, shadows: boolean): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  m.matrixAutoUpdate = false;

  return m;
}

function toonTex(map: THREE.Texture): THREE.MeshToonMaterial {
  const m = toon(0xffffff);
  m.map = map;

  return m;
}

export function buildArena(id: MapId, shadows: boolean): Arena {
  const spec = MAPS[id];
  const { cols, rows, theme } = spec;
  const grid: Ch[] = new Array(cols * rows).fill('#');
  const at = (c: number, r: number) => r * cols + c;
  for (const [c0, r0, c1, r1, ch] of spec.carve) {
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        grid[at(c, r)] = ch;
      }
    }
  }
  for (const p of spec.props) {
    if (p.length === 3) {
      grid[at(p[0], p[1])] = p[2];
    } else {
      for (let r = p[1]; r <= p[3]; r += 1) {
        for (let c = p[0]; c <= p[2]; c += 1) {
          grid[at(c, r)] = p[4];
        }
      }
    }
  }
  // borda sempre fechada
  for (let c = 0; c < cols; c += 1) {
    grid[at(c, 0)] = '#';
    grid[at(c, rows - 1)] = '#';
  }
  for (let r = 0; r < rows; r += 1) {
    grid[at(0, r)] = '#';
    grid[at(cols - 1, r)] = '#';
  }

  const ox = (-cols * CELL) / 2;
  const oz = (-rows * CELL) / 2;
  const cellCenter = (c: number, r: number) => new THREE.Vector3(ox + (c + 0.5) * CELL, 0, oz + (r + 0.5) * CELL);
  const cellOf = (x: number, z: number): [number, number] => [Math.floor((x - ox) / CELL), Math.floor((z - oz) / CELL)];
  const walk = new Uint8Array(cols * rows);
  for (let i = 0; i < grid.length; i += 1) {
    walk[i] = SOLID.has(grid[i]) ? 0 : 1;
  }
  const isWalk = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows && walk[at(c, r)] === 1;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.sky[1]);
  scene.fog = new THREE.Fog(theme.fog, 90, 260);
  scene.add(sky(theme.sky[0], theme.sky[1]));
  const hemi = new THREE.HemisphereLight(0xdcecff, 0xcdb894, 1.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.1);
  const span = Math.max(cols, rows) * CELL * 0.6;
  sun.position.set(span * 0.5, 70, span * 0.35);
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    cam.left = -span;
    cam.right = span;
    cam.top = span;
    cam.bottom = -span;
    cam.near = 10;
    cam.far = 200;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
  }

  // texturas procedurais: estilizadas, limpas, sem ruído forte (leitura de alvo em primeiro lugar)
  const floorTex = (base: string) =>
    canvasTex(256, (g, s) => {
      speckle(g, s, base, 500, 7);
      g.strokeStyle = theme.floorLine;
      g.globalAlpha = 0.55;
      g.lineWidth = 3;
      g.strokeRect(1.5, 1.5, s - 3, s - 3);
      g.globalAlpha = 0.25;
      g.beginPath();
      g.moveTo(s / 2, 0);
      g.lineTo(s / 2, s);
      g.moveTo(0, s / 2);
      g.lineTo(s, s / 2);
      g.stroke();
      g.globalAlpha = 1;
    });
  const wallTex = canvasTex(256, (g, s) => {
    speckle(g, s, theme.wall, 900, 3);
    // faixa colorida perto do chão e rodapé escuro (v cresce pra cima: canvas de baixo pra cima)
    g.fillStyle = theme.wallBand;
    g.fillRect(0, s - s * 0.2, s, s * 0.035);
    g.fillStyle = theme.wallTop;
    g.fillRect(0, s - s * 0.08, s, s * 0.08);
    g.fillRect(0, 0, s, s * 0.05);
    g.strokeStyle = 'rgba(0,0,0,0.06)';
    g.lineWidth = 2;
    for (let y = s * 0.3; y < s * 0.78; y += s * 0.16) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y);
      g.stroke();
    }
  });
  const crateTex = canvasTex(128, (g, s) => {
    speckle(g, s, theme.crate, 200, 11);
    g.strokeStyle = theme.crateEdge;
    g.lineWidth = 10;
    g.strokeRect(5, 5, s - 10, s - 10);
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(8, 8);
    g.lineTo(s - 8, s - 8);
    g.stroke();
  });
  const containerTex = (color: number) =>
    canvasTex(128, (g, s) => {
      g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      g.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 8) {
        g.fillStyle = x % 16 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
        g.fillRect(x, 0, 4, s);
      }
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(0, 0, s, 6);
      g.fillRect(0, s - 6, s, 6);
    });

  const floorMats: Record<string, THREE.Material> = {
    '.': toonTex(floorTex(theme.floor)),
    A: toonTex(floorTex(theme.siteA)),
    B: toonTex(floorTex(theme.siteB)),
    E: toonTex(floorTex(theme.spawnE)),
    P: toonTex(floorTex(theme.spawnP)),
  };
  const wallMat = toonTex(wallTex);
  const crateMat = toonTex(crateTex);
  const lowWallMat = toon(0x5b6c8f);
  const containerMats = theme.container.map((c) => toonTex(containerTex(c)));

  const solids: THREE.Mesh[] = [];
  const colliders: THREE.Box3[] = [];

  // chão: um quad por célula, juntados por material
  const floorBatches = new Map<string, Batch>();
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const ch = grid[at(c, r)];
      const key = ch in floorMats ? ch : '.';
      let b = floorBatches.get(key);
      if (!b) {
        b = { pos: [], nor: [], uv: [] };
        floorBatches.set(key, b);
      }
      const x0 = ox + c * CELL;
      const z0 = oz + r * CELL;
      const x1 = x0 + CELL;
      const z1 = z0 + CELL;
      const p: Array<[number, number, number]> = [
        [x0, 0, z1],
        [x1, 0, z1],
        [x1, 0, z0],
        [x0, 0, z0],
      ];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        b.pos.push(...p[i]);
        b.nor.push(0, 1, 0);
        b.uv.push(p[i][0] / 4, p[i][2] / 4);
      }
    }
  }
  for (const [key, b] of floorBatches) {
    const m = batchMesh(b, floorMats[key], false);
    m.receiveShadow = shadows;
    scene.add(m);
    solids.push(m);
  }

  // paredes: agrupamento guloso (retângulos máximos) pra ter pouca caixa de colisão
  const used = new Uint8Array(cols * rows);
  const wallBatch: Batch = { pos: [], nor: [], uv: [] };
  const crateBatch: Batch = { pos: [], nor: [], uv: [] };
  const lowBatch: Batch = { pos: [], nor: [], uv: [] };
  const containerBatches = containerMats.map(() => ({ pos: [], nor: [], uv: [] }) as Batch);
  let containerIdx = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const ch = grid[at(c, r)];
      if (!SOLID.has(ch) || used[at(c, r)]) {
        continue;
      }
      // caixas soltas não se juntam (cada uma é um objeto); parede e contêiner sim
      const merge = ch === '#' || ch === 'K' || ch === 'k' || ch === '=';
      let w = 1;
      while (merge && c + w < cols && grid[at(c + w, r)] === ch && !used[at(c + w, r)]) {
        w += 1;
      }
      let h = 1;
      outer: while (merge && r + h < rows) {
        for (let k = 0; k < w; k += 1) {
          if (grid[at(c + k, r + h)] !== ch || used[at(c + k, r + h)]) {
            break outer;
          }
        }
        h += 1;
      }
      for (let rr = r; rr < r + h; rr += 1) {
        for (let cc = c; cc < c + w; cc += 1) {
          used[at(cc, rr)] = 1;
        }
      }
      const height = heightOf(ch, spec.wallHeight);
      let x0 = ox + c * CELL;
      let z0 = oz + r * CELL;
      let x1 = x0 + w * CELL;
      let z1 = z0 + h * CELL;
      if (ch === 'c' || ch === 'C') {
        // caixa um pouco menor que a célula: dá pra passar rente
        const inset = 0.15;
        x0 += inset;
        z0 += inset;
        x1 -= inset;
        z1 -= inset;
      }
      if (ch === '=') {
        // mureta fina no meio da célula, no sentido mais comprido
        if (w >= h) {
          z0 += CELL * 0.35;
          z1 -= CELL * 0.35;
        } else {
          x0 += CELL * 0.35;
          x1 -= CELL * 0.35;
        }
      }
      colliders.push(new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, height, z1)));
      if (ch === '#') {
        pushBox(wallBatch, x0, 0, z0, x1, height, z1, 4, spec.wallHeight);
      } else if (ch === 'c' || ch === 'C') {
        pushBox(crateBatch, x0, 0, z0, x1, height, z1, 1.1, 1.1);
      } else if (ch === '=') {
        pushBox(lowBatch, x0, 0, z0, x1, height, z1, 4, 4);
      } else {
        const b = containerBatches[containerIdx % containerBatches.length];
        containerIdx += 1;
        if (ch === 'k') {
          // pilha de dois contêineres com fresta visual
          pushBox(b, x0 + 0.05, 0, z0 + 0.05, x1 - 0.05, 2.58, z1 - 0.05, 2.6, 2.6);
          const b2 = containerBatches[containerIdx % containerBatches.length];
          containerIdx += 1;
          pushBox(b2, x0 + 0.05, 2.62, z0 + 0.05, x1 - 0.05, 5.2, z1 - 0.05, 2.6, 2.6);
        } else {
          pushBox(b, x0 + 0.05, 0, z0 + 0.05, x1 - 0.05, height, z1 - 0.05, 2.6, 2.6);
        }
      }
    }
  }
  const addBatch = (b: Batch, mat: THREE.Material) => {
    if (b.pos.length === 0) {
      return;
    }
    const m = batchMesh(b, mat, shadows);
    scene.add(m);
    solids.push(m);
  };
  addBatch(wallBatch, wallMat);
  addBatch(crateBatch, crateMat);
  addBatch(lowBatch, lowWallMat);
  containerBatches.forEach((b, i) => addBatch(b, containerMats[i]));

  // letras dos sites no chão
  const siteLabel = (ch: 'A' | 'B') => {
    const cells: THREE.Vector3[] = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (grid[at(c, r)] === ch) {
          cells.push(cellCenter(c, r));
        }
      }
    }
    if (cells.length === 0) {
      return;
    }
    const center = cells.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(cells.length);
    const tex = canvasTex(
      128,
      (g, s) => {
        g.clearRect(0, 0, s, s);
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.font = 'bold 110px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(ch, s / 2, s / 2 + 6);
      },
      false,
    );
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 4),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(center.x, 0.02, center.z);
    scene.add(m);
  };
  siteLabel('A');
  siteLabel('B');
  scene.updateMatrixWorld(true);

  const playerSpawns: THREE.Vector3[] = [];
  const enemySpawns: THREE.Vector3[] = [];
  const holds: THREE.Vector3[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const ch = grid[at(c, r)];
      if (ch === 'P') {
        playerSpawns.push(cellCenter(c, r));
      } else if (ch === 'E') {
        enemySpawns.push(cellCenter(c, r));
      } else if (ch === 'A' || ch === 'B') {
        // segurar ângulo: célula de site encostada em cobertura
        let cover = false;
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          if (SOLID.has(grid[at(c + dc, r + dr)])) {
            cover = true;
          }
        }
        if (cover) {
          holds.push(cellCenter(c, r));
        }
      }
    }
  }

  // minimapa (desenhado uma vez; o jogo pinta só os pontos por cima)
  const mm = document.createElement('canvas');
  const px = 6;
  mm.width = cols * px;
  mm.height = rows * px;
  const g = mm.getContext('2d');
  if (g) {
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const ch = grid[at(c, r)];
        g.fillStyle =
          ch === '#'
            ? 'rgba(20,24,32,0.0)'
            : SOLID.has(ch)
              ? 'rgba(90,100,120,0.95)'
              : ch === 'A'
                ? 'rgba(230,178,122,0.9)'
                : ch === 'B'
                  ? 'rgba(185,166,217,0.9)'
                  : 'rgba(200,205,215,0.85)';
        g.fillRect(c * px, r * px, px, px);
      }
    }
  }

  return {
    scene,
    solids,
    spawns: [],
    sun,
    colliders,
    id,
    cols,
    rows,
    grid,
    walk,
    playerSpawns,
    enemySpawns,
    holds,
    cellCenter,
    cellOf,
    isWalk,
    minimap: mm,
    bounds: { minX: ox, minZ: oz, maxX: -ox, maxZ: -oz },
  };
}

/** A* em 8 direções sem cortar quina; devolve pontos no centro das células, já suavizados */
export function findPath(a: Arena, from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const { cols, rows } = a;
  const [sc, sr] = a.cellOf(from.x, from.z);
  let [tc, tr] = a.cellOf(to.x, to.z);
  if (!a.isWalk(tc, tr)) {
    // alvo dentro de parede/caixa: pega a célula livre mais perto
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        if (a.isWalk(tc + dc, tr + dr) && dc * dc + dr * dr < bd) {
          bd = dc * dc + dr * dr;
          best = [tc + dc, tr + dr];
        }
      }
    }
    if (!best) {
      return [];
    }
    [tc, tr] = best;
  }
  const n = cols * rows;
  const gScore = new Float32Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const start = sr * cols + sc;
  const goal = tr * cols + tc;
  if (start < 0 || start >= n) {
    return [];
  }
  gScore[start] = 0;
  const open: number[] = [start];
  const fScore = new Float32Array(n).fill(Infinity);
  const h = (i: number) => {
    const dc = Math.abs((i % cols) - tc);
    const dr = Math.abs(Math.floor(i / cols) - tr);

    return Math.max(dc, dr) + 0.414 * Math.min(dc, dr);
  };
  fScore[start] = h(start);
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (fScore[open[i]] < fScore[open[bi]]) {
        bi = i;
      }
    }
    const cur = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    if (cur === goal) {
      break;
    }
    closed[cur] = 1;
    const cc = cur % cols;
    const cr = Math.floor(cur / cols);
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dc === 0 && dr === 0) {
          continue;
        }
        const nc = cc + dc;
        const nr = cr + dr;
        if (!a.isWalk(nc, nr)) {
          continue;
        }
        if (dc !== 0 && dr !== 0 && (!a.isWalk(cc + dc, cr) || !a.isWalk(cc, cr + dr))) {
          continue;
        }
        const ni = nr * cols + nc;
        if (closed[ni]) {
          continue;
        }
        const tentative = gScore[cur] + (dc !== 0 && dr !== 0 ? 1.414 : 1);
        if (tentative < gScore[ni]) {
          if (gScore[ni] === Infinity) {
            open.push(ni);
          }
          gScore[ni] = tentative;
          fScore[ni] = tentative + h(ni);
          came[ni] = cur;
        }
      }
    }
  }
  if (came[goal] === -1 && goal !== start) {
    return [];
  }
  const cells: number[] = [];
  for (let i = goal; i !== -1 && i !== start; i = came[i]) {
    cells.push(i);
  }
  cells.reverse();
  const pts = cells.map((i) => a.cellCenter(i % cols, Math.floor(i / cols)));
  if (pts.length > 0) {
    pts[pts.length - 1] = new THREE.Vector3(to.x, 0, to.z);
    if (!a.isWalk(...a.cellOf(to.x, to.z))) {
      pts[pts.length - 1] = a.cellCenter(tc, tr);
    }
  }

  // suaviza: pula pontos quando a linha reta é livre
  const out: THREE.Vector3[] = [];
  let anchor = from.clone();
  let i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !clearLine(a, anchor, pts[j])) {
      j -= 1;
    }
    out.push(pts[j]);
    anchor = pts[j];
    i = j + 1;
  }

  return out;
}

/** linha livre pra um corpo de ~0,35 m de raio andar */
export function clearLine(a: Arena, p: THREE.Vector3, q: THREE.Vector3): boolean {
  const dx = q.x - p.x;
  const dz = q.z - p.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-3) {
    return true;
  }
  const nx = -dz / len;
  const nz = dx / len;
  const steps = Math.ceil(len / 0.4);
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    const x = p.x + dx * t;
    const z = p.z + dz * t;
    for (const o of [-0.45, 0, 0.45]) {
      if (!a.isWalk(...a.cellOf(x + nx * o, z + nz * o))) {
        return false;
      }
    }
  }

  return true;
}

/** célula andável aleatória */
export function randomWalkable(a: Arena): THREE.Vector3 {
  for (let k = 0; k < 500; k += 1) {
    const c = Math.floor(Math.random() * a.cols);
    const r = Math.floor(Math.random() * a.rows);
    if (a.isWalk(c, r) && a.isWalk(c + 1, r) && a.isWalk(c - 1, r) && a.isWalk(c, r + 1) && a.isWalk(c, r - 1)) {
      return a.cellCenter(c, r);
    }
  }

  return a.playerSpawns[0].clone();
}
