import * as THREE from 'three';
import { findPath, randomWalkable, type Arena } from './arena';
import { Bot } from './bots';
import { MOVE, Player } from './player';
import { between, gauss, type RankProfile } from './ranks';
import { WEAPONS } from './weapons';

// Bot de combate: usa a MESMA física do jogador (aceleração, counter-strafe, imprecisão
// correndo) e só "aperta teclas". O que muda por elo está em ranks.ts.

const DEG = Math.PI / 180;
const AK = WEAPONS.ak;

export type Role = 'hold' | 'push' | 'roam';

export interface PlayerSample {
  t: number;
  x: number;
  y: number;
  z: number;
  eye: number;
}

export interface CombatCtx {
  arena: Arena;
  now: number;
  playerAlive: boolean;
  /** posição do jogador há `lag` segundos (o bot reage ao passado, não ao futuro) */
  playerAt: (lag: number) => PlayerSample;
  /** dispara: o motor resolve parede, corpo do jogador, dano, som e rastro */
  shoot: (f: Fighter, origin: THREE.Vector3, dir: THREE.Vector3) => void;
  dryFire: (f: Fighter) => void;
  footstep: (f: Fighter) => void;
  /** tiro de verdade ou só clique seco */
  live: boolean;
}

/** distância até a primeira caixa no segmento (Infinity se livre); teste de placas, sem alocação */
export function firstHit(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxT: number,
  boxes: THREE.Box3[],
): number {
  let best = maxT;
  const ix = 1 / dx;
  const iy = 1 / dy;
  const iz = 1 / dz;
  for (const b of boxes) {
    let t0 = (b.min.x - ox) * ix;
    let t1 = (b.max.x - ox) * ix;
    if (t0 > t1) {
      const s = t0;
      t0 = t1;
      t1 = s;
    }
    let u0 = (b.min.y - oy) * iy;
    let u1 = (b.max.y - oy) * iy;
    if (u0 > u1) {
      const s = u0;
      u0 = u1;
      u1 = s;
    }
    if (t0 > u1 || u0 > t1) {
      continue;
    }
    t0 = Math.max(t0, u0);
    t1 = Math.min(t1, u1);
    let w0 = (b.min.z - oz) * iz;
    let w1 = (b.max.z - oz) * iz;
    if (w0 > w1) {
      const s = w0;
      w0 = w1;
      w1 = s;
    }
    if (t0 > w1 || w0 > t1) {
      continue;
    }
    t0 = Math.max(t0, w0);
    t1 = Math.min(t1, w1);
    if (t1 < 0) {
      continue;
    }
    const t = Math.max(0, t0);
    if (t < best) {
      best = t;
    }
  }
  // chão
  if (dy < 0) {
    const tg = -oy / dy;
    if (tg >= 0 && tg < best) {
      best = tg;
    }
  }

  return best < maxT ? best : Infinity;
}

function angDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) {
    d -= Math.PI * 2;
  }
  while (d < -Math.PI) {
    d += Math.PI * 2;
  }

  return d;
}

function aimAngles(from: THREE.Vector3, tx: number, ty: number, tz: number): [number, number] {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const dz = tz - from.z;

  return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))];
}

export class Fighter {
  bot: Bot;
  body = new Player();
  rank: RankProfile;
  name = '';
  /** mira (rad): yaw no padrão do three (0 = +z) e pitch pra cima positivo */
  yaw = 0;
  pitch = 0;
  role: Role = 'roam';
  kills = 0;
  private eye = new THREE.Vector3();
  private path: THREE.Vector3[] = [];
  private goal: THREE.Vector3 | null = null;
  private pushGoal: THREE.Vector3 | null = null;
  private roamGoal: THREE.Vector3 | null = null;
  private knowsAt: THREE.Vector3 | null = null;
  private knowsTime = -1e9;
  private seeing = false;
  private lastSeen = -1e9;
  private reactAt = Infinity;
  private engaged = false;
  private flick: { t0: number; dur: number; fy: number; fp: number; ey: number; ep: number } | null = null;
  private errY = 0;
  private errP = 0;
  private aimHead = true;
  private wobblePhase = Math.random() * 10;
  private ammo = AK.magazine;
  private reloadUntil = 0;
  private nextShot = 0;
  private shotIdx = 0;
  private burstLeft = 0;
  private pauseUntil = 0;
  private stopForShot = false;
  private crouchBurst = false;
  private recoilP = 0;
  private recoilY = 0;
  private strafeDir = 1;
  private strafeUntil = 0;
  private strafing = false;
  private retreatUntil = 0;
  private hurtThisFight = 0;
  private hold: THREE.Vector3 | null = null;
  private holdLook = 0;
  private holdUntil = 0;
  private stuckT = 0;
  private stuckFrom = new THREE.Vector3();
  private repathAt = 0;
  private senseAcc = Math.random() * 0.016;
  private walkQuiet = false;
  private stepAcc = 0;
  private lookAround = 0;
  private muzzleT = 0;
  private wishX = 0;
  private wishZ = 0;
  private wantWalk = false;
  private wantCrouch = false;

  constructor(bot: Bot, rank: RankProfile) {
    this.bot = bot;
    this.rank = rank;
  }

  get alive(): boolean {
    return this.bot.alive;
  }

  get eyePos(): THREE.Vector3 {
    return this.eye.set(this.body.pos.x, this.body.pos.y + this.body.eye, this.body.pos.z);
  }

  /** o bot está vendo você agora (pro minimapa) */
  get spotted(): boolean {
    return this.seeing;
  }

  spawn(pos: THREE.Vector3, role: Role, rank: RankProfile, faceTo: THREE.Vector3, now: number): void {
    this.rank = rank;
    this.role = role;
    this.body.reset(pos.x, pos.z);
    this.bot.place({ pos: pos.clone(), dist: 0, minX: pos.x, maxX: pos.x });
    this.bot.setArmed(true, 0xff4655);
    this.yaw = Math.atan2(faceTo.x - pos.x, faceTo.z - pos.z);
    this.pitch = -rank.placementDrop * DEG;
    this.path = [];
    this.goal = null;
    this.pushGoal = null;
    this.roamGoal = null;
    this.knowsAt = null;
    this.knowsTime = -1e9;
    this.seeing = false;
    this.engaged = false;
    this.reactAt = Infinity;
    this.flick = null;
    this.errY = 0;
    this.errP = 0;
    this.ammo = AK.magazine;
    this.reloadUntil = 0;
    this.burstLeft = 0;
    this.pauseUntil = now + 0.3;
    this.recoilP = 0;
    this.recoilY = 0;
    this.retreatUntil = 0;
    this.hurtThisFight = 0;
    this.hold = null;
    this.holdUntil = now + 15 + Math.random() * 25;
    this.stuckT = 0;
    this.repathAt = 0;
    this.walkQuiet = false;
    this.lookAround = 0;
  }

  setHold(spot: THREE.Vector3, look: number): void {
    this.hold = spot.clone();
    this.holdLook = look;
  }

  /** ouviu passo ou tiro; `radius` é o alcance do som em metros */
  hear(pos: THREE.Vector3, radius: number, now: number): void {
    if (!this.alive) {
      return;
    }
    const d = pos.distanceTo(this.body.pos);
    if (d > radius * this.rank.hearing) {
      return;
    }
    // som dá direção, não posição exata
    const err = Math.min(4, d * 0.06);
    this.knowsAt = new THREE.Vector3(pos.x + gauss() * err, 0, pos.z + gauss() * err);
    this.knowsTime = now;
  }

  /** tomou tiro: sabe de onde veio */
  hurt(from: THREE.Vector3, amount: number, now: number): void {
    this.knowsAt = from.clone().setY(0);
    this.knowsTime = now;
    this.hurtThisFight += amount;
    if (this.rank.retreat && this.bot.hp < 45 && this.hurtThisFight > 50 && now > this.retreatUntil) {
      this.retreatUntil = now + 0.7 + Math.random() * 0.5;
    }
  }

  update(dt: number, ctx: CombatCtx): void {
    if (!this.alive) {
      return;
    }
    const r = this.rank;
    const now = ctx.now;
    const eye = this.eyePos;

    // percepção a ~60 Hz por bot (barato e suficiente)
    this.senseAcc += dt;
    if (this.senseAcc >= 1 / 60) {
      this.senseAcc = 0;
      this.sense(ctx);
    }

    // alvo (com atraso de percepção: elo baixo acompanha o passado)
    const lag = r.wallhack ? 0 : (r.reaction[0] / 1000) * 0.45;
    const p = ctx.playerAt(lag);
    const tgtY = p.y + (this.aimHead ? p.eye + 0.06 : p.eye - 0.42);
    const [wantYaw, wantPitch] = aimAngles(eye, p.x, tgtY, p.z);

    const fighting = this.engaged && ctx.playerAlive;
    if (fighting) {
      this.aimFight(dt, now, wantYaw, wantPitch);
    } else {
      this.aimIdle(dt, now, ctx);
    }

    // recuo da arma volta sozinho
    if (now - this.nextShot > 0.15) {
      const k = Math.exp(-dt * 8);
      this.recoilP *= k;
      this.recoilY *= k;
    }

    // tiro
    if (this.reloadUntil > 0 && now >= this.reloadUntil) {
      this.reloadUntil = 0;
      this.ammo = AK.magazine;
    }
    if (fighting && this.seeing) {
      this.tryShoot(now, ctx, wantYaw, wantPitch);
    } else {
      this.burstLeft = 0;
      this.stopForShot = false;
      this.crouchBurst = false;
      if (this.ammo < 12 && this.reloadUntil === 0 && now - this.lastSeen > 1.5) {
        this.reload(now);
      }
    }

    this.move(dt, ctx, fighting, p);

    // malha acompanha corpo e mira
    this.bot.group.position.copy(this.body.pos);
    this.bot.group.rotation.set(0, this.yaw + this.recoilY * DEG, 0);
    this.bot.pose(this.pitch + this.recoilP * DEG, this.body.crouchT);
    if (this.muzzleT > 0) {
      this.muzzleT -= dt;
      this.bot.muzzle.visible = this.muzzleT > 0;
    }
  }

  private sense(ctx: CombatCtx): void {
    const r = this.rank;
    const now = ctx.now;
    if (!ctx.playerAlive) {
      this.seeing = false;
      this.engaged = false;

      return;
    }
    const p = ctx.playerAt(0);
    const eye = this.eyePos;
    const dx = p.x - eye.x;
    const dz = p.z - eye.z;
    const dist = Math.hypot(dx, dz);
    const yawTo = Math.atan2(dx, dz);
    const off = Math.abs(angDiff(yawTo, this.yaw)) / DEG;
    let visible = false;
    if (dist < 140 && (off <= r.fov / 2 || r.wallhack || this.engaged)) {
      for (const h of [p.eye + 0.06, p.eye - 0.4, 0.5]) {
        const tx = p.x - eye.x;
        const ty = p.y + h - eye.y;
        const tz = p.z - eye.z;
        const len = Math.hypot(tx, ty, tz);
        if (firstHit(eye.x, eye.y, eye.z, tx / len, ty / len, tz / len, len - 0.2, ctx.arena.colliders) === Infinity) {
          visible = true;
          break;
        }
      }
    }
    if (r.wallhack) {
      this.knowsAt = new THREE.Vector3(p.x, 0, p.z);
      this.knowsTime = now;
    }
    if (visible) {
      if (!this.seeing && !this.engaged) {
        const reaction = between(r.reaction) + r.reactionPerDeg * Math.min(90, off);
        this.reactAt = now + reaction / 1000;
        this.aimHead = Math.random() < r.headChance;
        this.hurtThisFight = 0;
      }
      this.seeing = true;
      this.lastSeen = now;
      this.knowsAt = new THREE.Vector3(p.x, 0, p.z);
      this.knowsTime = now;
      if (!this.engaged && now >= this.reactAt) {
        this.engaged = true;
        this.startFlick(now);
      }
    } else {
      this.seeing = false;
      // perdeu de vista: segue mirando um instante (trava na quina) e depois vai caçar
      if (this.engaged && now - this.lastSeen > (r.wallhack ? 99 : 0.6)) {
        this.engaged = false;
        this.reactAt = Infinity;
        this.flick = null;
      }
      if (!this.engaged) {
        this.reactAt = Infinity;
      }
    }
    if (r.wallhack && ctx.playerAlive && !this.engaged) {
      // com wallhack a mira já está colada em você antes de aparecer
      this.engaged = true;
      this.startFlick(now);
    }
  }

  private startFlick(now: number): void {
    const r = this.rank;
    const p = this.eyePos;
    const knows = this.knowsAt;
    if (!knows) {
      return;
    }
    const [ty, tp] = aimAngles(p, knows.x, p.y, knows.z);
    const ang = Math.hypot(angDiff(ty, this.yaw), tp - this.pitch) / DEG;
    const spread = r.flickError * (0.5 + Math.min(60, ang) / 20);
    this.flick = {
      t0: now,
      dur: (r.flickBase + r.flickPerDeg * ang) / 1000,
      fy: this.yaw,
      fp: this.pitch,
      ey: gauss() * spread * DEG,
      ep: gauss() * spread * 0.6 * DEG,
    };
    this.errY = this.flick.ey;
    this.errP = this.flick.ep;
  }

  private aimFight(dt: number, now: number, wantYaw: number, wantPitch: number): void {
    const r = this.rank;
    const f = this.flick;
    if (f && now < f.t0 + f.dur) {
      // flick: sai de onde estava e vai pro alvo + erro, freando no fim (ease-out)
      const k = (now - f.t0) / f.dur;
      const e = 1 - Math.pow(1 - k, 3);
      const ty = wantYaw + f.ey;
      const tp = wantPitch + f.ep;
      this.yaw = f.fy + angDiff(ty, f.fy) * e;
      this.pitch = f.fp + (tp - f.fp) * e;

      return;
    }
    this.flick = null;
    // correção: o erro do flick some na velocidade do elo, com tremor por cima
    const decay = Math.exp(-r.trackRate * dt);
    this.errY *= decay;
    this.errP *= decay;
    this.wobblePhase += dt;
    const w = r.trackNoise * DEG * 0.5;
    const wy = w * (Math.sin(this.wobblePhase * 1.7) + Math.sin(this.wobblePhase * 2.9 + 1.3));
    const wp = w * 0.6 * (Math.sin(this.wobblePhase * 2.3 + 0.7) + Math.sin(this.wobblePhase * 3.7));
    // compensação de recuo: puxa a mira pra baixo na proporção do controle
    const comp = this.recoilP * r.recoilControl * DEG;
    this.yaw = wantYaw + this.errY + wy - this.recoilY * r.recoilControl * DEG;
    this.pitch = wantPitch + this.errP + wp - comp;
  }

  private aimIdle(dt: number, now: number, ctx: CombatCtx): void {
    const r = this.rank;
    const eye = this.eyePos;
    let lookYaw = this.yaw;
    // mira parada na altura da cabeça de quem aparecer, menos o "mira no chão" do elo
    let lookPitch = -r.placementDrop * DEG;
    const recent = this.knowsAt && now - this.knowsTime < 6;
    if (recent && this.knowsAt) {
      // pré-mira onde ouviu/viu por último
      const [y, pch] = aimAngles(eye, this.knowsAt.x, eye.y, this.knowsAt.z);
      lookYaw = y;
      lookPitch = pch - r.placementDrop * DEG;
    } else if (this.hold && this.body.pos.distanceTo(this.hold) < 1.2) {
      lookYaw = this.holdLook + Math.sin(now * 0.7) * 0.25;
    } else if (this.path.length > 0) {
      const n = this.path[0];
      lookYaw = Math.atan2(n.x - this.body.pos.x, n.z - this.body.pos.z);
    } else if (this.lookAround > 0) {
      lookYaw = this.yaw + 1.4 * dt;
      this.lookAround -= dt;
    }
    void ctx;
    const maxTurn = r.turnRate * DEG * dt;
    const dy = angDiff(lookYaw, this.yaw);
    this.yaw += Math.max(-maxTurn, Math.min(maxTurn, dy));
    const dp = lookPitch - this.pitch;
    this.pitch += Math.max(-maxTurn, Math.min(maxTurn, dp));
  }

  private tryShoot(now: number, ctx: CombatCtx, wantYaw: number, wantPitch: number): void {
    const r = this.rank;
    if (this.flick || this.reloadUntil > 0) {
      return;
    }
    if (this.ammo <= 0) {
      this.reload(now);

      return;
    }
    if (now < this.pauseUntil) {
      return;
    }
    if (this.burstLeft <= 0) {
      this.burstLeft = Math.round(between(r.burst));
      this.stopForShot = Math.random() < r.counterStrafe;
      this.crouchBurst = Math.random() < r.crouchSpray;
      this.shotIdx = 0;
    }
    // counter-strafe: só atira quando o corpo já quase parou
    if (this.stopForShot && this.body.speedRatio > 0.3) {
      return;
    }
    const err = Math.hypot(angDiff(this.yaw, wantYaw), this.pitch - wantPitch) / DEG;
    if (err > r.fireTolerance) {
      return;
    }
    if (now < this.nextShot) {
      return;
    }
    this.nextShot = now + AK.intervalMs / 1000;
    this.ammo -= 1;
    this.burstLeft -= 1;
    this.muzzleT = 0.045;
    this.bot.muzzle.visible = true;
    if (!ctx.live) {
      ctx.dryFire(this);
    } else {
      const dir = this.shotDir();
      ctx.shoot(this, this.eyePos.clone(), dir);
    }
    this.recoilP += AK.kickPitch * (this.shotIdx < 9 ? 1 : 0.3);
    this.recoilY += AK.sprayYaw(this.shotIdx);
    this.shotIdx += 1;
    if (this.burstLeft <= 0) {
      this.pauseUntil = now + between(r.burstPause);
      this.crouchBurst = false;
    }
  }

  /** direção do tiro: mira + recuo + imprecisão do movimento (mesmas regras do jogador) */
  private shotDir(): THREE.Vector3 {
    const y = this.yaw + this.recoilY * DEG;
    const pch = this.pitch + this.recoilP * DEG;
    let cone = 0;
    if (this.shotIdx >= 3) {
      cone += AK.spreadAfter;
    }
    if (!this.body.onGround) {
      cone += AK.airSpread;
    } else {
      const k = Math.max(0, (this.body.speedRatio - 0.3) / 0.7);
      cone += AK.moveSpread * Math.min(1, k);
    }
    if (this.body.crouchT > 0.5) {
      cone *= 0.85;
    }
    const rr = Math.sqrt(Math.random()) * cone * DEG;
    const a = Math.random() * Math.PI * 2;
    const fy = y + Math.cos(a) * rr;
    const fp = pch + Math.sin(a) * rr;

    return new THREE.Vector3(Math.sin(fy) * Math.cos(fp), Math.sin(fp), Math.cos(fy) * Math.cos(fp));
  }

  private reload(now: number): void {
    if (this.reloadUntil > 0 || this.ammo === AK.magazine) {
      return;
    }
    this.reloadUntil = now + AK.reloadMs / 1000;
    this.burstLeft = 0;
  }

  private move(dt: number, ctx: CombatCtx, fighting: boolean, p: PlayerSample): void {
    const r = this.rank;
    const now = ctx.now;
    const pos = this.body.pos;
    this.wishX = 0;
    this.wishZ = 0;
    this.wantWalk = false;
    this.wantCrouch = this.crouchBurst;

    if (fighting && now < this.retreatUntil) {
      // recua pra trás da última cobertura: anda pra longe de você
      const dx = pos.x - p.x;
      const dz = pos.z - p.z;
      const l = Math.hypot(dx, dz) || 1;
      this.setWish(dx / l + this.strafeDir * 0.6 * (-dz / l), dz / l + this.strafeDir * 0.6 * (dx / l));
    } else if (fighting) {
      const dx = p.x - pos.x;
      const dz = p.z - pos.z;
      const l = Math.hypot(dx, dz) || 1;
      if (now > this.strafeUntil) {
        this.strafeUntil = now + between(r.strafeEvery);
        this.strafing = Math.random() < r.strafe;
        this.strafeDir = Math.random() < 0.7 ? -this.strafeDir : this.strafeDir;
      }
      const shooting = this.burstLeft > 0 && now >= this.pauseUntil;
      if (r.runAndGun) {
        // elo baixo: vai pra cima atirando, às vezes para no meio
        if (Math.sin(now * 1.3 + this.wobblePhase) > -0.3 && l > 4) {
          this.setWish(dx / l, dz / l);
        }
      } else if (this.reloadUntil > 0 && r.retreat) {
        this.setWish(-dx / l + this.strafeDir * (-dz / l), -dz / l + this.strafeDir * (dx / l));
      } else if (this.strafing && !(shooting && this.stopForShot)) {
        // ADAD: lateral em relação a você
        this.setWish(this.strafeDir * (-dz / l), this.strafeDir * (dx / l));
      } else if (!this.seeing && this.knowsAt) {
        // você sumiu atrás da quina: dá um passo pra reabrir o ângulo
        this.followTo(this.knowsAt, now, ctx);
      }
      this.path = [];
      this.goal = null;
    } else {
      this.navigate(dt, ctx);
    }

    // não sai do mapa nem entra em caixa: a física já colide, aqui só segue
    this.body.updateWish(dt, this.wishX, this.wishZ, this.wantWalk, this.wantCrouch, false, ctx.arena.colliders);

    // passos audíveis (correndo no chão), como os seus
    const speed = Math.hypot(this.body.vel.x, this.body.vel.z);
    if (speed > MOVE.walk + 0.3 && this.body.onGround) {
      this.stepAcc += speed * dt;
      if (this.stepAcc > 2.3) {
        this.stepAcc = 0;
        ctx.footstep(this);
      }
    }
  }

  private setWish(x: number, z: number): void {
    const l = Math.hypot(x, z);
    if (l > 1e-4) {
      this.wishX = x / l;
      this.wishZ = z / l;
    }
  }

  private navigate(dt: number, ctx: CombatCtx): void {
    const r = this.rank;
    const now = ctx.now;
    const pos = this.body.pos;
    const knows = this.knowsAt && now - this.knowsTime < 10 ? this.knowsAt : null;

    let target: THREE.Vector3 | null = null;
    if (knows && (this.role !== 'hold' || now > this.holdUntil || knows.distanceTo(pos) < 14 || r.wallhack)) {
      // caça: vai onde viu/ouviu você por último
      target = knows;
    } else if (this.role === 'hold' && this.hold && now <= this.holdUntil) {
      if (pos.distanceTo(this.hold) < 0.8) {
        // segurando ângulo: parado, mira na entrada

        return;
      }
      target = this.hold;
    } else if (this.role === 'push') {
      if (!this.pushGoal) {
        const list = ctx.arena.playerSpawns;
        this.pushGoal = list[Math.floor(Math.random() * list.length)];
      }
      target = this.pushGoal;
    } else {
      target = this.roamGoal;
    }
    if (target && pos.distanceTo(target) < 1.2) {
      // chegou: olha em volta e escolhe outro ponto
      this.lookAround = 0.8 + Math.random();
      if (target === this.knowsAt) {
        this.knowsAt = null;
      }
      if (this.role === 'push' || this.role === 'hold') {
        this.role = 'roam';
      }
      this.roamGoal = randomWalkable(ctx.arena);
      target = this.roamGoal;
    }
    if (!target) {
      this.roamGoal = randomWalkable(ctx.arena);
      target = this.roamGoal;
    }
    if (target !== this.goal || now > this.repathAt) {
      this.goal = target;
      this.path = findPath(ctx.arena, pos, target);
      this.repathAt = now + (knows ? 0.7 : 3);
      this.walkQuiet = Math.random() < r.walkNear;
    }
    this.followPath(dt, now, knows);
  }

  private followTo(dest: THREE.Vector3, now: number, ctx: CombatCtx): void {
    if (this.goal !== dest || now > this.repathAt) {
      this.goal = dest;
      this.path = findPath(ctx.arena, this.body.pos, dest);
      this.repathAt = now + 0.5;
    }
    const n = this.path[0];
    if (n) {
      this.setWish(n.x - this.body.pos.x, n.z - this.body.pos.z);
      this.wantWalk = this.rank.walkNear > 0.5;
    }
  }

  private followPath(dt: number, now: number, knows: THREE.Vector3 | null): void {
    const pos = this.body.pos;
    while (this.path.length > 0 && Math.hypot(this.path[0].x - pos.x, this.path[0].z - pos.z) < 0.6) {
      this.path.shift();
    }
    const n = this.path[0];
    if (!n) {
      return;
    }
    this.setWish(n.x - pos.x, n.z - pos.z);
    // chega perto de onde você está caminhando (sem barulho), se o elo sabe disso
    if (knows && this.walkQuiet && knows.distanceTo(pos) < 18) {
      this.wantWalk = true;
    }
    // travou numa quina: recalcula
    this.stuckT += dt;
    if (this.stuckT > 1) {
      if (pos.distanceTo(this.stuckFrom) < 0.4) {
        this.repathAt = 0;
        this.goal = null;
      }
      this.stuckT = 0;
      this.stuckFrom.copy(pos);
    }
    void now;
  }
}
