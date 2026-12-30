import * as THREE from 'three';
import type { WeaponId } from './settings';
import { paintMaterial, SKINS, type SkinId } from './skins';

// materiais compartilhados pelas duas armas: a skin repinta só estes três
const SKIN_MATS = {
  body: new THREE.MeshLambertMaterial({ color: 0x2b2e35 }),
  accent: new THREE.MeshLambertMaterial({ color: 0xa0582c }),
  dark: new THREE.MeshLambertMaterial({ color: 0x16181c }),
};

// Arma em primeira pessoa numa cena própria, com FOV fixo: não distorce
// quando o jogador muda o FOV do mundo e nunca entra na parede.

function lambert(color: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color });
}

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);

  return m;
}

function buildAk(): THREE.Group {
  const g = new THREE.Group();
  const metal = SKIN_MATS.body;
  const wood = SKIN_MATS.accent;
  const dark = SKIN_MATS.dark;
  g.add(box(0.07, 0.09, 0.42, metal, 0, 0, -0.05)); // caixa da culatra
  g.add(box(0.075, 0.07, 0.24, wood, 0, -0.01, -0.36)); // guarda-mão
  g.add(box(0.03, 0.03, 0.42, dark, 0, 0.02, -0.62)); // cano
  g.add(box(0.02, 0.05, 0.02, dark, 0, 0.065, -0.78)); // massa de mira
  g.add(box(0.06, 0.1, 0.26, wood, 0, -0.04, 0.27)); // coronha
  const grip = box(0.05, 0.12, 0.05, wood, 0, -0.1, 0.07);
  grip.rotation.x = 0.35;
  g.add(grip);
  // carregador curvo em 3 gomos
  for (let i = 0; i < 3; i += 1) {
    const seg = box(0.05, 0.08, 0.07, metal, 0, -0.08 - i * 0.065, -0.1 - i * 0.03);
    seg.rotation.x = -0.25 - i * 0.12;
    g.add(seg);
  }

  return g;
}

function buildPistol(): THREE.Group {
  const g = new THREE.Group();
  const slide = SKIN_MATS.body;
  const frame = SKIN_MATS.dark;
  const accent = SKIN_MATS.accent;
  g.add(box(0.05, 0.055, 0.24, slide, 0, 0.02, -0.08));
  g.add(box(0.045, 0.035, 0.2, frame, 0, -0.02, -0.07));
  const grip = box(0.045, 0.13, 0.06, frame, 0, -0.09, 0.02);
  grip.rotation.x = 0.25;
  g.add(grip);
  g.add(box(0.052, 0.012, 0.05, accent, 0, 0.05, 0.0));

  return g;
}

function buildArms(isAk: boolean): THREE.Group {
  const g = new THREE.Group();
  const sleeve = lambert(0x2f3b52);
  const glove = lambert(0x1b1e24);
  const cuff = lambert(0xff4655);
  // mão direita no punho, antebraço descendo pra fora da tela
  const rHand = box(0.065, 0.07, 0.09, glove, 0.0, -0.1, 0.08);
  const rArm = box(0.085, 0.085, 0.5, sleeve, 0.06, -0.2, 0.36);
  rArm.rotation.set(0.35, 0.25, 0);
  const rCuff = box(0.09, 0.09, 0.03, cuff, 0.03, -0.14, 0.15);
  rCuff.rotation.set(0.35, 0.25, 0);
  g.add(rHand, rArm, rCuff);
  // mão esquerda no guarda-mão (AK) ou apoiando a direita (pistola)
  const lz = isAk ? -0.36 : 0.06;
  const lx = isAk ? -0.01 : -0.04;
  const lHand = box(0.07, 0.06, 0.1, glove, lx, -0.06, lz);
  const lArm = box(0.085, 0.085, 0.55, sleeve, lx - 0.14, -0.2, lz + 0.26);
  lArm.rotation.set(0.3, -0.55, 0);
  const lCuff = box(0.09, 0.09, 0.03, cuff, lx - 0.06, -0.12, lz + 0.07);
  lCuff.rotation.set(0.3, -0.55, 0);
  g.add(lHand, lArm, lCuff);

  return g;
}

function flashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,250,220,1)');
    grad.addColorStop(0.3, 'rgba(255,190,90,0.9)');
    grad.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const r = i % 2 === 0 ? 32 : 13;
      ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    ctx.fill();
  }

  return new THREE.CanvasTexture(c);
}

export class ViewModel {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
  private guns: Record<WeaponId, THREE.Group>;
  private holder = new THREE.Group();
  private flash: THREE.Sprite;
  private flashTime = 0;
  private kick = 0;
  private reloadT = -1;
  private reloadDur = 1;
  private swap = 0;
  private current: WeaponId = 'ak';
  private bob = 0;
  private walkPhase = 0;
  private walkAmp = 0;
  private casings: Array<{ m: THREE.Mesh; v: THREE.Vector3; t: number }> = [];
  private casingNext = 0;

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 2.2));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1, 2, 1);
    this.scene.add(key);
    this.guns = { ak: buildAk(), pistola: buildPistol() };
    this.guns.ak.add(buildArms(true));
    this.guns.pistola.add(buildArms(false));
    this.holder.add(this.guns.ak, this.guns.pistola);
    this.holder.scale.setScalar(0.4);
    this.scene.add(this.holder);
    this.flash = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.flash.visible = false;
    this.scene.add(this.flash);
    const brass = new THREE.MeshLambertMaterial({ color: 0xd9a53a, emissive: 0x3a2400, emissiveIntensity: 0.5 });
    const cg = new THREE.CylinderGeometry(0.0045, 0.0045, 0.018, 6);
    for (let i = 0; i < 8; i += 1) {
      const m = new THREE.Mesh(cg, brass);
      m.visible = false;
      this.scene.add(m);
      this.casings.push({ m, v: new THREE.Vector3(), t: 0 });
    }
    this.setWeapon('ak');
  }

  setSkin(id: SkinId): void {
    const skin = SKINS[id] ?? SKINS.padrao;
    paintMaterial(SKIN_MATS.body, skin.body);
    paintMaterial(SKIN_MATS.accent, skin.accent);
    paintMaterial(SKIN_MATS.dark, skin.dark);
    this.flash.material.color.setHex(skin.flash);
  }

  setWeapon(id: WeaponId): void {
    this.current = id;
    this.guns.ak.visible = id === 'ak';
    this.guns.pistola.visible = id === 'pistola';
    this.swap = 1;
    this.reloadT = -1;
  }

  shoot(): void {
    this.kick = 1;
    this.flashTime = 0.035;
    this.flash.material.rotation = Math.random() * Math.PI;
    // cápsula sai pela direita, gira e cai
    const c = this.casings[this.casingNext];
    this.casingNext = (this.casingNext + 1) % this.casings.length;
    const isAk = this.current === 'ak';
    c.m.position.set(isAk ? 0.17 : 0.135, isAk ? -0.13 : -0.105, isAk ? -0.43 : -0.33);
    c.v.set(0.5 + Math.random() * 0.3, 0.55 + Math.random() * 0.3, 0.15 + Math.random() * 0.1);
    c.t = 0.6;
    c.m.rotation.set(Math.random() * 3, 0, Math.PI / 2);
    c.m.visible = true;
  }

  reload(ms: number): void {
    this.reloadT = 0;
    this.reloadDur = ms / 1000;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** moveRatio 0..1 da corrida (só balança a arma, nunca a câmera) */
  update(dt: number, moveRatio = 0, land = 0): void {
    this.kick = Math.max(0, this.kick - dt * 14);
    this.swap = Math.max(0, this.swap - dt * 5);
    this.bob += dt;
    this.walkPhase += dt * 11 * moveRatio;
    this.walkAmp += (moveRatio - this.walkAmp) * Math.min(1, dt * 12);
    let dip = 0;
    let tilt = 0;
    if (this.reloadT >= 0) {
      this.reloadT += dt;
      const p = this.reloadT / this.reloadDur;
      const s = Math.sin(Math.min(1, p) * Math.PI);
      dip = s * 0.12;
      tilt = s * 0.6;
      if (p >= 1) {
        this.reloadT = -1;
      }
    }
    const isAk = this.current === 'ak';
    const base = isAk ? new THREE.Vector3(0.16, -0.155, -0.4) : new THREE.Vector3(0.13, -0.12, -0.3);
    const breathe = Math.sin(this.bob * 1.6) * 0.003;
    const swayX = Math.sin(this.walkPhase) * 0.008 * this.walkAmp;
    const swayY = -Math.abs(Math.cos(this.walkPhase)) * 0.007 * this.walkAmp - land * 0.03;
    this.holder.position.set(
      base.x + swayX,
      base.y - dip - this.swap * 0.2 + breathe + swayY,
      base.z + this.kick * (isAk ? 0.025 : 0.035),
    );
    this.holder.rotation.set(this.kick * (isAk ? 0.06 : 0.16) - tilt * 0.3, 0.05, tilt);

    for (const c of this.casings) {
      if (c.t <= 0) {
        continue;
      }
      c.t -= dt;
      c.v.y -= 3.2 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += dt * 22;
      c.m.visible = c.t > 0;
    }
    this.flashTime -= dt;
    const muzzleZ = (isAk ? -0.85 : -0.2) * 0.4;
    this.flash.visible = this.flashTime > 0;
    this.flash.position.set(base.x, base.y + 0.012, base.z + muzzleZ);
    this.flash.scale.setScalar(isAk ? 0.13 : 0.09);
  }
}
