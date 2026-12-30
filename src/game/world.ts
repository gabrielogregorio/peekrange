import * as THREE from 'three';

export const EYE_HEIGHT = 1.65;
export const BOT_HEIGHT = 1.8;

export interface SpawnPoint {
  /** posição dos pés */
  pos: THREE.Vector3;
  /** distância horizontal até o jogador, em metros */
  dist: number;
  /** faixa em x onde o boneco pode andar sem cair nem entrar em caixa */
  minX: number;
  maxX: number;
}

// paleta clara e saturada, leitura limpa a 100 m
const PALETTE = {
  ground: 0xd8c7a3,
  groundLine: 0xc4b089,
  wall: 0xeee6d6,
  wallAccent: 0x3fb8af,
  coral: 0xff7a59,
  purple: 0x7a6ff0,
  yellow: 0xf7c35f,
  teal: 0x2a9d8f,
  slate: 0x5b6c8f,
  sand: 0xe9d8b4,
};

let gradientMap: THREE.DataTexture | null = null;

/** degradê de 3 tons pro MeshToonMaterial: visual estilizado e barato */
export function toonGradient(): THREE.DataTexture {
  if (gradientMap) {
    return gradientMap;
  }
  // tons levantados: sombra fica cinza claro, nunca preta
  const data = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  gradientMap = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.needsUpdate = true;

  return gradientMap;
}

export function toon(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
}

/** RNG determinístico: o mapa é sempre o mesmo */
function mulberry32(seed: number): () => number {
  let a = seed;

  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function labelTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = fg;
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  return tex;
}

export function sky(top = 0x4a8fe0, horizon = 0xf6d9b8): THREE.Mesh {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(top) },
      horizon: { value: new THREE.Color(horizon) },
      sunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(horizon, top, pow(h, 0.55));
        float sun = pow(max(dot(vDir, sunDir), 0.0), 900.0);
        float glow = pow(max(dot(vDir, sunDir), 0.0), 12.0) * 0.25;
        col += vec3(1.0, 0.92, 0.75) * (sun * 2.0 + glow);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  return new THREE.Mesh(geo, mat);
}

export interface World {
  scene: THREE.Scene;
  /** malhas que bloqueiam tiro (raycast) */
  solids: THREE.Mesh[];
  spawns: SpawnPoint[];
  sun: THREE.DirectionalLight;
  /** caixas de colisão do movimento livre */
  colliders: THREE.Box3[];
}

export function buildWorld(shadows: boolean): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf6d9b8);
  scene.fog = new THREE.Fog(0xf3dcc0, 160, 420);
  scene.add(sky());

  const hemi = new THREE.HemisphereLight(0xdcecff, 0xcdb894, 1.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.1);
  sun.position.set(40, 70, 30);
  sun.target.position.set(0, 0, -55);
  scene.add(sun, sun.target);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    cam.left = -70;
    cam.right = 70;
    cam.top = 75;
    cam.bottom = -75;
    cam.near = 10;
    cam.far = 200;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
  }

  const solids: THREE.Mesh[] = [];
  const blockers: Array<{ box: THREE.Box3; top: number; spawnable: boolean }> = [];
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const materials = new Map<number, THREE.MeshToonMaterial>();
  const matOf = (color: number) => {
    let m = materials.get(color);
    if (!m) {
      m = toon(color);
      materials.set(color, m);
    }

    return m;
  };

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    spawnable = false,
  ) => {
    const mesh = new THREE.Mesh(boxGeo, matOf(color));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh);
    solids.push(mesh);
    blockers.push({
      box: new THREE.Box3(new THREE.Vector3(x - w / 2, y, z - d / 2), new THREE.Vector3(x + w / 2, y + h, z + d / 2)),
      top: y + h,
      spawnable,
    });

    return mesh;
  };

  // chão
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), matOf(PALETTE.ground));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -60;
  ground.receiveShadow = shadows;
  scene.add(ground);
  solids.push(ground);

  // linhas de distância no chão a cada 10 m, com placa
  const lineMat = new THREE.MeshBasicMaterial({ color: PALETTE.groundLine });
  for (let d = 10; d <= 100; d += 10) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(80, d % 50 === 0 ? 0.35 : 0.15), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.01, -d);
    scene.add(line);
    for (const side of [-1, 1]) {
      const tex = labelTexture(`${d}m`, '#2b2f3a', '#f7c35f');
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: tex }));
      sign.position.set(side * 38.5, 3.2, -d);
      sign.rotation.y = side * -0.5;
      scene.add(sign);
      addBox(side * 38.5, 0, -d - 0.12, 0.3, 2.6, 0.2, PALETTE.slate);
    }
  }

  // paredes laterais e de fundo, com faixas coloridas
  for (const side of [-1, 1]) {
    addBox(side * 46, 0, -60, 2, 9, 130, PALETTE.wall);
    addBox(side * 44.9, 2.2, -60, 0.2, 0.8, 130, PALETTE.wallAccent);
    for (let z = -10; z > -120; z -= 22) {
      addBox(side * 44.5, 0, z, 1, 12, 3, side < 0 ? PALETTE.coral : PALETTE.purple);
    }
  }
  addBox(0, 0, -124, 94, 16, 2, PALETTE.wall);
  addBox(0, 6, -122.9, 94, 1.2, 0.2, PALETTE.coral);
  // estande do jogador
  addBox(0, 0, -1.1, 3, 0.95, 0.4, PALETTE.slate);
  addBox(-3.2, 0, 0.6, 0.4, 3.2, 3.4, PALETTE.wall);
  addBox(3.2, 0, 0.6, 0.4, 3.2, 3.4, PALETTE.wall);
  addBox(0, 0, 4, 12, 4, 0.6, PALETTE.wall);

  // plataformas em alturas diferentes: os bonecos têm altura igual, quem
  // muda é o chão onde eles pisam
  const rand = mulberry32(1337);
  const colors = [PALETTE.coral, PALETTE.purple, PALETTE.yellow, PALETTE.teal, PALETTE.sand, PALETTE.slate];
  const heights = [0.8, 1.6, 2.4, 3.6, 5, 6.5, 8];
  const rows = [9, 16, 24, 32, 41, 50, 60, 70, 80, 90, 99];
  for (const d of rows) {
    const count = d < 20 ? 2 : 3;
    for (let i = 0; i < count; i += 1) {
      const spanX = Math.min(34, 6 + d * 0.42);
      const x = (i / Math.max(1, count - 1) - 0.5) * 2 * spanX * 0.85 + (rand() - 0.5) * 6;
      const h = heights[Math.floor(rand() * Math.min(heights.length, 2 + d / 14))];
      const w = 2.6 + rand() * 2.4;
      const depth = 2.6 + rand() * 1.6;
      addBox(x, 0, -d, w, h, depth, colors[Math.floor(rand() * colors.length)], true);
      // escada/rampa lateral pra plataforma alta não parecer flutuar
      if (h > 3) {
        addBox(x + w / 2 + 0.7, 0, -d, 1.4, h * 0.5, depth * 0.8, PALETTE.wall);
      }
    }
  }
  // torres altas no fundo
  for (const [x, d, h] of [
    [-24, 78, 11],
    [22, 66, 9.5],
    [6, 95, 13],
  ] as const) {
    addBox(x, 0, -d, 4, h, 4, PALETTE.wall, true);
    addBox(x, h - 0.6, -d, 4.4, 0.6, 4.4, PALETTE.wallAccent);
  }
  // caixas baixas de cobertura (não spawnam, só enfeitam e criam leitura de profundidade)
  for (let i = 0; i < 22; i += 1) {
    const d = 12 + rand() * 85;
    const x = (rand() - 0.5) * 70;
    const s = 0.8 + rand() * 0.6;
    addBox(x, 0, -d, s, s, s, PALETTE.sand);
  }

  // pontos de spawn: topo das plataformas + chão livre
  const candidates: Array<{ p: THREE.Vector3; minX: number; maxX: number }> = [];
  for (const b of blockers) {
    if (!b.spawnable) {
      continue;
    }
    const c = b.box.getCenter(new THREE.Vector3());
    candidates.push({ p: new THREE.Vector3(c.x, b.top, c.z), minX: b.box.min.x + 0.35, maxX: b.box.max.x - 0.35 });
  }
  const freeAt = (x: number, z: number) =>
    !blockers.some(
      (b) => x > b.box.min.x - 0.4 && x < b.box.max.x + 0.4 && z > b.box.min.z - 0.4 && z < b.box.max.z + 0.4,
    );
  for (let d = 5; d <= 100; d += 2.5) {
    const span = Math.min(36, 3 + d * 0.55);
    for (let k = 0; k < 4; k += 1) {
      const x = (rand() - 0.5) * 2 * span;
      const z = -d;
      let minX = x;
      let maxX = x;
      while (maxX - x < 4 && freeAt(maxX + 0.25, z) && maxX < 40) {
        maxX += 0.25;
      }
      while (x - minX < 4 && freeAt(minX - 0.25, z) && minX > -40) {
        minX -= 0.25;
      }
      candidates.push({ p: new THREE.Vector3(x, 0, z), minX, maxX });
    }
  }

  const spawns: SpawnPoint[] = [];
  const eye = new THREE.Vector3(0, EYE_HEIGHT, 0);
  const ray = new THREE.Raycaster();
  scene.updateMatrixWorld(true);
  for (const { p, minX, maxX } of candidates) {
    const dist = Math.hypot(p.x, p.z);
    if (dist < 5 || dist > 101) {
      continue;
    }
    // chão: não pode estar dentro de caixa
    if (p.y === 0 && blockers.some((b) => b.box.containsPoint(new THREE.Vector3(p.x, 0.5, p.z)))) {
      continue;
    }
    // precisa enxergar cabeça e peito do estande
    const visible = [BOT_HEIGHT - 0.12, 1.2].every((h) => {
      const target = new THREE.Vector3(p.x, p.y + h, p.z);
      const dir = target.clone().sub(eye);
      const len = dir.length();
      ray.set(eye, dir.normalize());
      ray.far = len - 0.3;

      return ray.intersectObjects(solids, false).length === 0;
    });
    if (visible) {
      spawns.push({ pos: p, dist, minX: Math.min(minX, p.x), maxX: Math.max(maxX, p.x) });
    }
  }
  spawns.sort((a, b) => a.dist - b.dist);

  return { scene, solids, spawns, sun, colliders: blockers.map((b) => b.box) };
}
