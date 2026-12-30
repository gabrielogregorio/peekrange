import * as THREE from 'three';
import { toon } from './world';
import type { Zone } from './weapons';
import type { SpawnPoint } from './world';

export interface HitPart extends THREE.Mesh {
  userData: { zone: Zone; bot: Bot };
}

const geo = {
  head: new THREE.SphereGeometry(0.13, 20, 14),
  visor: new THREE.BoxGeometry(0.2, 0.06, 0.08),
  torso: new THREE.CapsuleGeometry(0.19, 0.22, 6, 14),
  belly: new THREE.CapsuleGeometry(0.16, 0.08, 6, 14),
  arm: new THREE.CapsuleGeometry(0.058, 0.46, 4, 10),
  leg: new THREE.CapsuleGeometry(0.082, 0.62, 4, 10),
};

const visorMat = new THREE.MeshBasicMaterial({ color: 0x1df2c4 });

/** materiais de cabeça de todos os bonecos, pra trocar a cor de uma vez */
const headMats: THREE.MeshToonMaterial[] = [];
let headColor = '#ffe1d6';

export function setBotHeadColor(color: string): void {
  headColor = color;
  for (const m of headMats) {
    m.color.set(color);
  }
}

export class Bot {
  group = new THREE.Group();
  parts: HitPart[] = [];
  hp = 100;
  alive = false;
  spawn: SpawnPoint | null = null;
  /** segundos desde a morte (animação + espera do respawn) */
  deadFor = 0;
  private flash = 0;
  private dir = 1;
  private speed = 0;
  private turnIn = 0;
  /** arma na mão (modo combate) */
  gun = new THREE.Group();
  muzzle: THREE.Mesh;
  private arms: HitPart[] = [];
  private bodyMat = toon(0xff4655);
  private headMat = toon(0xffe1d6) as THREE.MeshToonMaterial;
  private limbMat = toon(0xd93a4a);

  constructor(shadows: boolean) {
    const add = (g: THREE.BufferGeometry, mat: THREE.Material, zone: Zone, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(g, mat) as unknown as HitPart;
      m.position.set(x, y, z);
      m.castShadow = shadows;
      m.userData = { zone, bot: this };
      this.group.add(m);
      this.parts.push(m);

      return m;
    };
    // altura total 1,80 m em todos os bonecos
    this.headMat.color.set(headColor);
    headMats.push(this.headMat);
    add(geo.head, this.headMat, 'cabeca', 0, 1.67);
    add(geo.visor, visorMat, 'cabeca', 0, 1.685, 0.1);
    const torso = add(geo.torso, this.bodyMat, 'peito', 0, 1.33);
    torso.scale.set(1.2, 1, 0.75);
    const belly = add(geo.belly, this.bodyMat, 'barriga', 0, 1.0);
    belly.scale.set(1.1, 1, 0.75);
    this.arms.push(add(geo.arm, this.limbMat, 'braco', -0.31, 1.22));
    this.arms.push(add(geo.arm, this.limbMat, 'braco', 0.31, 1.22));
    add(geo.leg, this.limbMat, 'perna', -0.11, 0.42);
    add(geo.leg, this.limbMat, 'perna', 0.11, 0.42);
    this.group.visible = false;

    // fuzil simples: corpo, cano e carregador
    const gunMat = toon(0x2b2f3a);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.62), gunMat);
    body.position.set(0, 0, 0.18);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.3), gunMat);
    barrel.position.set(0, 0.02, 0.62);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.08), toon(0x7d5530));
    mag.position.set(0, -0.12, 0.26);
    mag.rotation.x = 0.25;
    this.gun.add(body, barrel, mag);
    this.muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1a0 }));
    this.muzzle.position.set(0, 0.02, 0.82);
    this.muzzle.visible = false;
    this.gun.add(this.muzzle);
    this.gun.position.set(0.1, 1.33, 0.12);
    this.gun.visible = false;
    for (const m of [body, barrel, mag]) {
      m.castShadow = shadows;
    }
    this.group.add(this.gun);
  }

  /** pose de combate: braços pra frente segurando o fuzil */
  setArmed(on: boolean, color?: number): void {
    this.gun.visible = on;
    const [l, r] = this.arms;
    if (on) {
      l.position.set(-0.1, 1.3, 0.24);
      l.rotation.set(Math.PI / 2 - 0.1, 0, -0.35);
      r.position.set(0.16, 1.3, 0.18);
      r.rotation.set(Math.PI / 2 - 0.1, 0, 0.15);
    } else {
      l.position.set(-0.31, 1.22, 0);
      l.rotation.set(0, 0, 0);
      r.position.set(0.31, 1.22, 0);
      r.rotation.set(0, 0, 0);
    }
    this.bodyMat.color.setHex(color ?? 0xff4655);
    this.limbMat.color.setHex(color !== undefined ? new THREE.Color(color).multiplyScalar(0.85).getHex() : 0xd93a4a);
  }

  /** inclina a arma pra onde ele mira (pitch em rad) e abaixa o corpo agachado */
  pose(pitch: number, crouchT: number): void {
    this.gun.rotation.x = -pitch;
    this.group.scale.y = 1 - crouchT * 0.28;
  }

  place(spawn: SpawnPoint): void {
    this.spawn = spawn;
    this.hp = 100;
    this.alive = true;
    this.deadFor = 0;
    this.group.visible = true;
    this.group.position.copy(spawn.pos);
    this.group.rotation.set(0, Math.atan2(-spawn.pos.x, -spawn.pos.z), 0);
    this.group.scale.setScalar(1);
    this.setFlash(0);
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.turnIn = 0.3 + Math.random() * 1.2;
    this.speed = 0;
  }

  hide(): void {
    this.alive = false;
    this.spawn = null;
    this.group.visible = false;
  }

  /** devolve true se matou */
  damage(amount: number): boolean {
    this.hp -= amount;
    this.flash = 1;
    if (this.hp <= 0) {
      this.alive = false;
      this.deadFor = 0;

      return true;
    }

    return false;
  }

  /** passo de andar estilo ADAD: troca de lado, para às vezes, nunca sai da faixa */
  walk(dt: number): void {
    const s = this.spawn;
    if (!s || !this.alive || s.maxX - s.minX < 0.6) {
      return;
    }
    this.turnIn -= dt;
    if (this.turnIn <= 0) {
      const r = Math.random();
      this.dir = r < 0.15 ? 0 : r < 0.6 ? -this.dir || 1 : this.dir || -1;
      this.turnIn = 0.25 + Math.random() * 1.3;
    }
    const target = this.dir * 4.2;
    const rate = 40 * dt;
    this.speed = this.speed < target ? Math.min(target, this.speed + rate) : Math.max(target, this.speed - rate);
    let x = this.group.position.x + this.speed * dt;
    if (x > s.maxX || x < s.minX) {
      x = Math.max(s.minX, Math.min(s.maxX, x));
      this.dir = x >= s.maxX ? -1 : 1;
      this.speed = 0;
    }
    this.group.position.x = x;
  }

  face(x: number, z: number): void {
    const p = this.group.position;
    this.group.rotation.y = Math.atan2(x - p.x, z - p.z);
  }

  update(dt: number): void {
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 9);
      this.setFlash(this.flash);
    }
    if (!this.alive && this.group.visible) {
      this.deadFor += dt;
      const t = Math.min(1, this.deadFor / 0.22);
      this.group.rotation.x = -t * (Math.PI / 2) * 0.92;
      if (this.deadFor > 0.35) {
        this.group.scale.setScalar(Math.max(0.001, 1 - (this.deadFor - 0.35) / 0.15));
      }
      if (this.deadFor > 0.5) {
        this.group.visible = false;
      }
    } else if (!this.alive) {
      this.deadFor += dt;
    }
  }

  private setFlash(v: number): void {
    const e = v * 0.9;
    this.bodyMat.emissive.setRGB(e, e, e);
    this.headMat.emissive.setRGB(e, e, e);
    this.limbMat.emissive.setRGB(e, e, e);
  }
}
