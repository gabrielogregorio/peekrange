import * as THREE from 'three';

// Movimento em primeira pessoa no estilo Valorant: aceleração e frenagem
// quase instantâneas (counter-strafe funciona), sem bob de câmera, pulo curto.
// Riot não publica os números; estes são referência da comunidade e ficam
// todos aqui pra ajuste.
export const MOVE = {
  run: 6.75,
  walk: 3.6,
  crouch: 2.4,
  groundAccel: 75,
  groundFriction: 65,
  airAccel: 9,
  gravity: 21,
  jumpSpeed: 6.1,
  step: 0.42,
  radius: 0.32,
  standHeight: 1.8,
  crouchHeight: 1.3,
  standEye: 1.62,
  crouchEye: 1.16,
  crouchSpeed: 10,
};

export interface MoveInput {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  walk: boolean;
  crouch: boolean;
  jump: boolean;
}

export function emptyInput(): MoveInput {
  return { forward: false, back: false, left: false, right: false, walk: false, crouch: false, jump: false };
}

export class Player {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  onGround = true;
  /** 0 em pé, 1 agachado */
  crouchT = 0;
  private box = new THREE.Box3();
  private jumpHeld = false;

  reset(x: number, z: number): void {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.onGround = true;
    this.crouchT = 0;
  }

  get height(): number {
    return MOVE.standHeight + (MOVE.crouchHeight - MOVE.standHeight) * this.crouchT;
  }

  get eye(): number {
    return MOVE.standEye + (MOVE.crouchEye - MOVE.standEye) * this.crouchT;
  }

  /** 0..1 da velocidade horizontal em relação à corrida */
  get speedRatio(): number {
    return Math.hypot(this.vel.x, this.vel.z) / MOVE.run;
  }

  update(dt: number, input: MoveInput, yaw: number, colliders: THREE.Box3[]): void {
    let ix = 0;
    let iz = 0;
    if (input.forward) {
      iz -= 1;
    }
    if (input.back) {
      iz += 1;
    }
    if (input.left) {
      ix -= 1;
    }
    if (input.right) {
      ix += 1;
    }
    const len = Math.hypot(ix, iz);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    let wishX = 0;
    let wishZ = 0;
    if (len > 0) {
      ix /= len;
      iz /= len;
      wishX = ix * cos + iz * sin;
      wishZ = -ix * sin + iz * cos;
    }
    this.updateWish(dt, wishX, wishZ, input.walk, input.crouch, input.jump, colliders);
  }

  /** mesma física pra jogador e bot: direção desejada no mundo (comprimento 0 ou 1) */
  updateWish(
    dt: number,
    wishX: number,
    wishZ: number,
    walk: boolean,
    crouch: boolean,
    jump: boolean,
    colliders: THREE.Box3[],
  ): void {
    // agachar: levantar só se couber
    const wantCrouch = crouch || (this.crouchT > 0 && !this.fits(MOVE.standHeight, colliders));
    const target = wantCrouch ? 1 : 0;
    const step = dt * MOVE.crouchSpeed;
    // só anda na direção do alvo; no alvo fica parado (antes, em 1 ele voltava e a câmera tremia)
    if (target > this.crouchT) {
      this.crouchT = Math.min(1, this.crouchT + step);
    } else if (target < this.crouchT) {
      this.crouchT = Math.max(0, this.crouchT - step);
    }

    const moving = wishX !== 0 || wishZ !== 0;
    let maxSpeed = MOVE.run;
    if (walk) {
      maxSpeed = MOVE.walk;
    }
    if (this.crouchT > 0.5) {
      maxSpeed = MOVE.crouch;
    }

    const tx = wishX * maxSpeed;
    const tz = wishZ * maxSpeed;
    if (this.onGround) {
      // sem input freia com atrito; com input acelera até a velocidade alvo
      const rate = moving ? MOVE.groundAccel : MOVE.groundFriction;
      this.vel.x = approach(this.vel.x, tx, rate * dt);
      this.vel.z = approach(this.vel.z, tz, rate * dt);
    } else if (moving) {
      this.vel.x = approach(this.vel.x, tx, MOVE.airAccel * dt);
      this.vel.z = approach(this.vel.z, tz, MOVE.airAccel * dt);
    }

    if (jump && !this.jumpHeld && this.onGround) {
      this.vel.y = MOVE.jumpSpeed;
      this.onGround = false;
    }
    this.jumpHeld = jump;
    this.vel.y -= MOVE.gravity * dt;

    this.moveAxis('x', this.vel.x * dt, colliders);
    this.moveAxis('z', this.vel.z * dt, colliders);
    this.moveAxis('y', this.vel.y * dt, colliders);
  }

  private fillBox(x: number, y: number, z: number, h: number): THREE.Box3 {
    const r = MOVE.radius;
    this.box.min.set(x - r, y, z - r);
    this.box.max.set(x + r, y + h, z + r);

    return this.box;
  }

  private fits(h: number, colliders: THREE.Box3[]): boolean {
    const b = this.fillBox(this.pos.x, this.pos.y + 0.01, this.pos.z, h);

    return !colliders.some((c) => c.intersectsBox(b));
  }

  private moveAxis(axis: 'x' | 'y' | 'z', delta: number, colliders: THREE.Box3[]): void {
    if (delta === 0) {
      return;
    }
    const h = this.height;
    this.pos[axis] += delta;
    if (axis === 'y') {
      this.onGround = false;
      if (this.pos.y <= 0) {
        this.pos.y = 0;
        this.vel.y = 0;
        this.onGround = true;
      }
    }
    const b = this.fillBox(this.pos.x, this.pos.y + (axis === 'y' ? 0 : 0.001), this.pos.z, h);
    for (const c of colliders) {
      if (!c.intersectsBox(b)) {
        continue;
      }
      if (axis === 'y') {
        if (delta < 0) {
          this.pos.y = c.max.y;
          this.onGround = true;
        } else {
          this.pos.y = c.min.y - h;
        }
        this.vel.y = 0;
      } else {
        // degrau: sobe sozinho se for baixo e houver espaço em cima
        const rise = c.max.y - this.pos.y;
        if (this.onGround && rise > 0 && rise <= MOVE.step) {
          const up = this.fillBox(this.pos.x, c.max.y + 0.001, this.pos.z, h);
          if (!colliders.some((o) => o.intersectsBox(up))) {
            this.pos.y = c.max.y;
            continue;
          }
        }
        const r = MOVE.radius;
        if (delta > 0) {
          this.pos[axis] = (axis === 'x' ? c.min.x : c.min.z) - r - 0.0005;
        } else {
          this.pos[axis] = (axis === 'x' ? c.max.x : c.max.z) + r + 0.0005;
        }
        this.vel[axis] = 0;
      }
      this.fillBox(this.pos.x, this.pos.y + 0.001, this.pos.z, h);
    }
  }
}

function approach(v: number, target: number, maxDelta: number): number {
  if (v < target) {
    return Math.min(target, v + maxDelta);
  }

  return Math.max(target, v - maxDelta);
}
