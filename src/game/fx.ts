import * as THREE from 'three';

// Efeitos de impacto num único THREE.Points (1 draw call pra tudo) + anéis em pool.
// Estilo limpo e estilizado: faísca e fragmento colorido, sem sangue.

const MAX = 900;

function dotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  }

  return new THREE.CanvasTexture(c);
}

export class Fx {
  points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private baseSize = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private baseCol = new Float32Array(MAX * 3);
  private next = 0;
  private rings: THREE.Mesh[] = [];
  private ringT: number[] = [];
  private ringNext = 0;
  private tmp = new THREE.Color();

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: dotTexture() } },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (300.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        varying vec3 vColor;
        void main() {
          vec4 t = texture2D(map, gl_PointCoord);
          if (t.a < 0.02) discard;
          gl_FragColor = vec4(vColor * t.a, t.a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    for (let i = 0; i < 12; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 1, 32),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
      );
      ring.visible = false;
      this.rings.push(ring);
      this.ringT.push(0);
    }
  }

  addTo(scene: THREE.Scene): void {
    scene.add(this.points, ...this.rings);
  }

  private spawn(p: THREE.Vector3, v: THREE.Vector3, color: number, size: number, life: number, gravity: number): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos[i * 3] = p.x;
    this.pos[i * 3 + 1] = p.y;
    this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x;
    this.vel[i * 3 + 1] = v.y;
    this.vel[i * 3 + 2] = v.z;
    this.tmp.setHex(color);
    this.baseCol[i * 3] = this.tmp.r;
    this.baseCol[i * 3 + 1] = this.tmp.g;
    this.baseCol[i * 3 + 2] = this.tmp.b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.baseSize[i] = size;
    this.grav[i] = gravity;
  }

  private burst(
    p: THREE.Vector3,
    normal: THREE.Vector3 | null,
    n: number,
    speed: [number, number],
    colors: number[],
    size: [number, number],
    life: [number, number],
    gravity: number,
  ): void {
    const v = new THREE.Vector3();
    for (let k = 0; k < n; k += 1) {
      v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      if (normal && v.dot(normal) < 0) {
        v.reflect(normal);
      }
      v.multiplyScalar(speed[0] + Math.random() * (speed[1] - speed[0]));
      this.spawn(
        p,
        v,
        colors[k % colors.length],
        size[0] + Math.random() * (size[1] - size[0]),
        life[0] + Math.random() * (life[1] - life[0]),
        gravity,
      );
    }
  }

  private ring(p: THREE.Vector3, facing: THREE.Vector3, color: number, size: number): void {
    const r = this.rings[this.ringNext];
    this.ringT[this.ringNext] = 0.0001;
    this.ringNext = (this.ringNext + 1) % this.rings.length;
    r.position.copy(p);
    r.lookAt(p.clone().add(facing));
    r.userData.size = size;
    (r.material as THREE.MeshBasicMaterial).color.setHex(color);
    r.visible = true;
  }

  /** headshot: faísca branca-amarela, anel que abre e lascas do capacete */
  head(p: THREE.Vector3, toCam: THREE.Vector3): void {
    this.burst(p, toCam, 34, [2.5, 7], [0xffffff, 0xfff2a8, 0xffd04a], [0.06, 0.12], [0.18, 0.4], 4);
    this.burst(p, null, 10, [1, 3], [0x8ef6ff, 0xffffff], [0.05, 0.08], [0.35, 0.6], 9);
    this.ring(p, toCam, 0xfff2a8, 0.55);
  }

  /** corpo: fragmentos na cor do boneco */
  body(p: THREE.Vector3, toCam: THREE.Vector3, color = 0xff4655): void {
    this.burst(p, toCam, 16, [1.2, 3.5], [color, 0xffb0a0, 0xffffff], [0.05, 0.1], [0.2, 0.4], 8);
  }

  /** parede: poeira e faísca curtas */
  wall(p: THREE.Vector3, normal: THREE.Vector3): void {
    this.burst(p, normal, 10, [0.6, 2], [0xd8c8a8, 0xbfae8e], [0.08, 0.16], [0.3, 0.6], 3);
    this.burst(p, normal, 5, [3, 6], [0xfff1b0], [0.03, 0.05], [0.08, 0.15], 6);
  }

  /** kill: estouro de fragmentos e anel no chão */
  kill(p: THREE.Vector3, head: boolean, color = 0xff4655): void {
    const c = p.clone().setY(p.y + 1.1);
    this.burst(c, null, head ? 70 : 45, [1.5, 6], head ? [0xffffff, 0xfff2a8, color] : [color, 0xffffff], [0.06, 0.14], [0.35, 0.8], 7);
    this.ring(p.clone().setY(p.y + 0.05), new THREE.Vector3(0, 1, 0), head ? 0xfff2a8 : color, 1.6);
  }

  update(dt: number, camPos: THREE.Vector3): void {
    for (let i = 0; i < MAX; i += 1) {
      if (this.life[i] <= 0) {
        if (this.size[i] !== 0) {
          this.size[i] = 0;
        }
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      const drag = Math.exp(-dt * 2.5);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] = Math.max(0.01, this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt);
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * k);
      this.col[i * 3] = this.baseCol[i * 3] * k;
      this.col[i * 3 + 1] = this.baseCol[i * 3 + 1] * k;
      this.col[i * 3 + 2] = this.baseCol[i * 3 + 2] * k;
    }
    const g = this.points.geometry;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.size as THREE.BufferAttribute).needsUpdate = true;
    for (let i = 0; i < this.rings.length; i += 1) {
      const t = this.ringT[i];
      if (t <= 0) {
        continue;
      }
      const nt = t + dt / 0.28;
      this.ringT[i] = nt >= 1 ? 0 : nt;
      const r = this.rings[i];
      r.visible = nt < 1;
      const s = (r.userData.size as number) * (0.2 + nt);
      r.scale.setScalar(s);
      (r.material as THREE.MeshBasicMaterial).opacity = 1 - nt;
    }
    void camPos;
  }
}
