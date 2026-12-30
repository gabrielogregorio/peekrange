import * as THREE from 'three';
import { Sfx } from './audio';
import { Bot, setBotHeadColor, type HitPart } from './bots';
import { activePreset, type ModeId, type Settings, type WeaponId } from './settings';
import { yawOf } from './sens';
import { ViewModel } from './viewmodel';
import { WEAPONS, ZONE_SCORE, type Zone } from './weapons';
import { buildWorld, type SpawnPoint, type World } from './world';
import { emptyInput, MOVE, Player, type MoveInput } from './player';
import { buildArena, randomWalkable, findPath, MAPS, type Arena } from './arena';
import { Fighter, firstHit, type CombatCtx, type PlayerSample, type Role } from './combat';
import { RANKS, RANK_ORDER } from './ranks';
import { SKINS } from './skins';
import { Fx } from './fx';

export const TIMED_SECONDS = 30;

export interface HitEvent {
  id: number;
  zone: Zone;
  dist: number;
  killed: boolean;
}

export interface Stats {
  mode: ModeId;
  started: boolean;
  shots: number;
  hits: number;
  headshots: number;
  kills: number;
  score: number;
  zones: Record<Zone, number>;
  elapsed: number;
  timeLeft: number;
  ammo: number;
  magazine: number;
  reloading: boolean;
  weapon: WeaponId;
  fps: number;
  test360: number | null;
  /** velocidade horizontal em m/s (movimento livre) */
  speed: number;
  combat: CombatStats | null;
}

export interface FeedItem {
  id: number;
  killer: string;
  victim: string;
  head: boolean;
  you: 'killer' | 'victim';
}

export interface CombatStats {
  hp: number;
  shield: number;
  alive: boolean;
  deaths: number;
  round: number;
  won: number;
  lost: number;
  roundTime: number;
  botsAlive: number;
  botsTotal: number;
  banner: string;
  bannerKind: '' | 'win' | 'lose' | 'info';
  rank: string;
  rankColor: string;
  map: string;
  /** seus passos fazem barulho agora (correndo) */
  loud: boolean;
  dmgId: number;
  /** de onde veio o último tiro, em graus relativos à mira (0 = frente, 90 = direita) */
  dmgAngle: number;
  feed: FeedItem[];
  killedBy: string;
  respawnIn: number;
  type: 'rodadas' | 'mata-mata';
  /** segundos que faltam da preparação */
  prep: number;
}

export const ROUND_SECONDS = 100;
export const PREP_SECONDS = 3;

export type RawStatus = 'ativo' | 'indisponivel' | 'desligado' | 'desconhecido';

export interface GameCallbacks {
  onStats: (s: Stats) => void;
  onHit: (h: HitEvent) => void;
  onLockChange: (locked: boolean) => void;
  onTimedEnd: (s: Stats) => void;
  onRawStatus: (r: RawStatus) => void;
  /** tecla N: próxima música */
  onNextTrack?: () => void;
}

function emptyZones(): Record<Zone, number> {
  return { cabeca: 0, peito: 0, barriga: 0, braco: 0, perna: 0 };
}

const DEG = Math.PI / 180;

export class Game {
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1200);
  private world: World;
  private range: World;
  private arena: Arena | null = null;
  private arenaKey = '';
  private fighters: Fighter[] = [];
  private fighterBots: Bot[] = [];
  private botTracers: THREE.Line[] = [];
  private botTracerT: number[] = [];
  private history: PlayerSample[] = [];
  private combat: CombatStats | null = null;
  private hp = 100;
  private shieldHp = 0;
  private playerAlive = true;
  private respawnAt = 0;
  private roundEndAt = 0;
  private roundStart = 0;
  private feedId = 0;
  private dmgId = 0;
  private stepAcc = 0;
  private minimap: HTMLCanvasElement | null = null;
  private lastMinimap = 0;
  private deathCam = 0;
  private fx = new Fx();
  private streak = 0;
  private lastKillAt = -1e9;
  private heartAt = 0;
  private view = new ViewModel();
  private sfx: Sfx;
  private bots: Bot[] = [];
  private botPool: Bot[] = [];
  private ray = new THREE.Raycaster();
  private settings: Settings;
  private cb: GameCallbacks;
  private canvas: HTMLCanvasElement;

  private yaw = 0;
  private pitch = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private shotIndex = 0;
  private lastShot = -1e9;
  private now = 0;
  private triggerHeld = false;
  private pendingShot = false;
  private reloadEnd = 0;
  private ammo: Record<WeaponId, number> = { ak: 30, pistola: 12 };
  private weapon: WeaponId = 'ak';
  private locked = false;
  private stats: Stats;
  private hitId = 0;
  private lastHud = 0;
  private frames = 0;
  private fpsWindow = 0;
  private fps = 0;
  private timedOver = false;
  private test360: number | null = null;
  private degPerCount = 0.022;
  private impacts: THREE.Mesh[] = [];
  private impactAge: number[] = [];
  private impactNext = 0;
  private tracer: THREE.Line;
  private tracerTime = 0;
  private disposed = false;
  private player = new Player();
  private input: MoveInput = emptyInput();
  private landKick = 0;
  private lastFrame = 0;
  private listeners: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement, settings: Settings, cb: GameCallbacks) {
    this.canvas = canvas;
    this.settings = settings;
    this.cb = cb;
    // contexto "desynchronized": o quadro vai pra tela sem esperar o
    // compositor do navegador (menos latência; pode haver tearing, como vsync off)
    const attrs: WebGLContextAttributes & { desynchronized?: boolean } = {
      antialias: settings.antialias,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
      desynchronized: true,
    };
    const context = canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null;
    this.renderer = new THREE.WebGLRenderer({ canvas, context: context ?? undefined, antialias: settings.antialias });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.range = buildWorld(settings.shadows);
    this.world = this.range;
    this.world.scene.add(this.camera);
    this.sfx = new Sfx(settings.volume);
    this.weapon = settings.weapon;
    this.view.setWeapon(this.weapon);
    this.stats = this.freshStats(settings.mode);

    for (let i = 0; i < 40; i += 1) {
      this.botPool.push(new Bot(settings.shadows));
      this.world.scene.add(this.botPool[i].group);
    }

    const impactGeo = new THREE.CircleGeometry(0.06, 8);
    const impactMat = new THREE.MeshBasicMaterial({ color: 0x3a3a3a, polygonOffset: true, polygonOffsetFactor: -2 });
    for (let i = 0; i < 48; i += 1) {
      const m = new THREE.Mesh(impactGeo, impactMat);
      m.visible = false;
      this.world.scene.add(m);
      this.impacts.push(m);
      this.impactAge.push(0);
    }
    this.tracer = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.8 }),
    );
    this.tracer.frustumCulled = false;
    this.tracer.visible = false;
    this.world.scene.add(this.tracer);
    this.fx.addTo(this.world.scene);

    // modo combate: 10 bonecos armados e um rastro de bala por bot
    for (let i = 0; i < 10; i += 1) {
      const b = new Bot(settings.shadows);
      this.fighterBots.push(b);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
        new THREE.LineBasicMaterial({ color: 0xff8a7a, transparent: true, opacity: 0.85 }),
      );
      line.frustumCulled = false;
      line.visible = false;
      this.botTracers.push(line);
      this.botTracerT.push(0);
    }

    this.applySettings(settings);
    this.bindInput();
    this.resize();
    this.renderer.setAnimationLoop((t) => this.tick(t));
    if (import.meta.env.DEV) {
      // gancho só de desenvolvimento, pros testes headless lerem o estado
      (window as unknown as { __mira: Game }).__mira = this;
    }
  }

  /** configurações que valem sem recriar o renderer */
  applySettings(s: Settings): void {
    this.settings = s;
    this.view.setSkin(s.skin);
    setBotHeadColor(s.botHeadColor);
    (this.tracer.material as THREE.LineBasicMaterial).color.setHex(SKINS[s.skin]?.flash ?? 0xfff1b0);
    this.sfx.voices = s.voices;
    const preset = activePreset(s);
    const yaw = yawOf(preset.game, s.customGames) ?? 0.022;
    this.degPerCount = preset.sens * yaw * s.browserFactor;
    this.sfx.setVolume(s.volume);
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio) * s.renderScale);
    this.resize();
  }

  /** minimapa desenhado direto no canvas do HUD, sem passar pelo React */
  setMinimap(canvas: HTMLCanvasElement | null): void {
    this.minimap = canvas;
  }

  private get moving(): boolean {
    return this.settings.freeMove || this.stats.mode === 'combate';
  }

  /** troca o cenário ativo levando câmera, marcas de tiro, rastros e bonecos junto */
  private activate(world: World): void {
    this.world = world;
    const sc = world.scene;
    sc.add(this.camera, this.tracer, ...this.impacts);
    this.fx.addTo(sc);
    for (const b of this.botPool) {
      sc.add(b.group);
    }
    for (const b of this.fighterBots) {
      sc.add(b.group);
    }
    for (const l of this.botTracers) {
      sc.add(l);
    }
    for (const m of this.impacts) {
      m.visible = false;
    }
  }

  start(mode: ModeId, weapon: WeaponId): void {
    this.stats = this.freshStats(mode);
    this.combat = null;
    for (const f of this.fighters) {
      f.bot.hide();
    }
    this.fighters = [];
    if (mode === 'combate') {
      this.startCombat(weapon);

      return;
    }
    if (this.world !== this.range) {
      this.activate(this.range);
    }
    this.timedOver = false;
    this.setWeapon(weapon, true);
    this.ammo = { ak: WEAPONS.ak.magazine, pistola: WEAPONS.pistola.magazine };
    this.reloadEnd = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.player.reset(0, 0);
    this.input = emptyInput();
    for (const b of this.botPool) {
      b.hide();
    }
    this.bots = [];
    const pool = this.spawnsInRange();
    const count = Math.min(this.settings.botCount, this.botPool.length, pool.length);
    if (mode === 'estaticos') {
      // espalha pelas distâncias: do mais perto ao mais longe, 1 por faixa
      for (let i = 0; i < count; i += 1) {
        const idx = Math.floor(((i + 0.5) / count) * pool.length);
        const bot = this.botPool[i];
        bot.place(pool[idx]);
        this.bots.push(bot);
      }
    } else {
      for (let i = 0; i < count; i += 1) {
        const bot = this.botPool[i];
        bot.place(this.randomFreeSpawn(pool));
        this.bots.push(bot);
      }
    }
    this.emitStats();
  }

  lock(): void {
    this.sfx.resume();
    if (this.settings.fullscreen && !document.fullscreenElement) {
      // tela cheia + keyboard lock: Ctrl (agachar) não vira Ctrl+W fechando a aba
      document.documentElement
        .requestFullscreen({ navigationUI: 'hide' })
        .then(() => (navigator as Navigator & { keyboard?: { lock: (k?: string[]) => Promise<void> } }).keyboard?.lock())
        .catch(() => undefined);
    }
    if (!this.settings.rawInput) {
      this.cb.onRawStatus('desligado');
      this.plainLock();

      return;
    }
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true } as PointerLockOptions) as unknown as
        | Promise<void>
        | undefined;
      if (p && typeof p.then === 'function') {
        p.then(() => this.cb.onRawStatus('ativo')).catch(() => {
          this.cb.onRawStatus('indisponivel');
          this.plainLock();
        });
      } else {
        this.cb.onRawStatus('desconhecido');
      }
    } catch {
      this.cb.onRawStatus('indisponivel');
      this.plainLock();
    }
  }

  private plainLock(): void {
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch {
      // usuário precisa clicar de novo
    }
  }

  toggle360(): void {
    this.test360 = this.test360 === null ? 0 : null;
    this.emitStats();
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    for (const off of this.listeners) {
      off();
    }
    this.renderer.dispose();
  }

  private freshStats(mode: ModeId): Stats {
    return {
      mode,
      started: false,
      shots: 0,
      hits: 0,
      headshots: 0,
      kills: 0,
      score: 0,
      zones: emptyZones(),
      elapsed: 0,
      timeLeft: TIMED_SECONDS,
      ammo: this.ammo?.[this.weapon] ?? 30,
      magazine: WEAPONS[this.weapon ?? 'ak'].magazine,
      reloading: false,
      weapon: this.weapon ?? 'ak',
      fps: this.fps,
      test360: this.test360 ?? null,
      speed: 0,
      combat: null,
    };
  }

  private spawnsInRange(): SpawnPoint[] {
    const { minDistance, maxDistance } = this.settings;
    const list = this.world.spawns.filter((s) => s.dist >= minDistance && s.dist <= maxDistance);

    return list.length > 0 ? list : this.world.spawns;
  }

  private randomFreeSpawn(pool: SpawnPoint[], avoid?: SpawnPoint | null): SpawnPoint {
    const used = new Set(this.bots.filter((b) => b.alive).map((b) => b.spawn));
    const free = pool.filter((s) => !used.has(s) && s !== avoid && !this.tooClose(s));
    const list = free.length > 0 ? free : pool;

    return list[Math.floor(Math.random() * list.length)];
  }

  private tooClose(s: SpawnPoint): boolean {
    return this.bots.some((b) => b.alive && b.spawn && b.spawn.pos.distanceTo(s.pos) < 1.2);
  }

  private bindInput(): void {
    const on = <K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void) => {
      document.addEventListener(type, fn as EventListener);
      this.listeners.push(() => document.removeEventListener(type, fn as EventListener));
    };
    const onMove = (e: PointerEvent | MouseEvent) => {
      if (!this.locked) {
        return;
      }
      const dx = e.movementX * this.degPerCount;
      const dy = e.movementY * this.degPerCount;
      this.yaw -= dx * DEG;
      this.pitch = Math.max(-89 * DEG, Math.min(89 * DEG, this.pitch - dy * DEG));
      if (this.test360 !== null) {
        this.test360 += dx;
      }
    };
    // pointerrawupdate entrega o movimento sem esperar o próximo frame
    if ('onpointerrawupdate' in window) {
      on('pointerrawupdate' as keyof DocumentEventMap, onMove as never);
    } else {
      on('mousemove', onMove);
    }
    on('mousedown', (e) => {
      if (!this.locked || e.button !== 0) {
        return;
      }
      this.triggerHeld = true;
      this.pendingShot = true;
      // atira no próprio evento, sem esperar o próximo frame
      this.now = performance.now();
      this.applyCamera();
      this.tryFire();
    });
    on('mouseup', (e) => {
      if (e.button === 0) {
        this.triggerHeld = false;
      }
    });
    const setKey = (code: string, down: boolean) => {
      const i = this.input;
      switch (code) {
        case 'KeyW':
          i.forward = down;
          break;
        case 'KeyS':
          i.back = down;
          break;
        case 'KeyA':
          i.left = down;
          break;
        case 'KeyD':
          i.right = down;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          i.walk = down;
          break;
        case 'ControlLeft':
        case 'ControlRight':
        case 'KeyC':
          i.crouch = down;
          break;
        case 'Space':
          i.jump = down;
          break;
        default:
          return false;
      }

      return true;
    };
    on('keyup', (e) => {
      setKey(e.code, false);
    });
    on('keydown', (e) => {
      if (!this.locked) {
        return;
      }
      if (setKey(e.code, true)) {
        e.preventDefault();

        return;
      }
      if (e.code === 'Escape') {
        document.exitPointerLock();
      } else if (e.code === 'KeyN') {
        this.cb.onNextTrack?.();
      } else if (e.code === 'KeyR') {
        if (this.playerAlive) {
          this.startReload();
        }
      } else if (e.code === 'Digit1') {
        this.setWeapon('ak', false);
      } else if (e.code === 'Digit2') {
        this.setWeapon('pistola', false);
      } else if (e.code === 'KeyQ') {
        this.setWeapon(this.weapon === 'ak' ? 'pistola' : 'ak', false);
      } else if (e.code === 'KeyT') {
        this.toggle360();
      }
    });
    on('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.triggerHeld = false;
      this.input = emptyInput();
      this.cb.onLockChange(this.locked);
    });
    const onResize = () => this.resize();
    window.addEventListener('resize', onResize);
    this.listeners.push(() => window.removeEventListener('resize', onResize));
  }

  private setWeapon(id: WeaponId, force: boolean): void {
    if (id === this.weapon && !force) {
      return;
    }
    this.weapon = id;
    this.reloadEnd = 0;
    this.shotIndex = 0;
    this.view.setWeapon(id);
    // troca leva um instante, como no jogo de verdade
    this.lastShot = this.now - WEAPONS[id].intervalMs + 180;
    this.emitStats();
  }

  private startReload(): void {
    const w = WEAPONS[this.weapon];
    if (this.settings.infiniteAmmo || this.reloadEnd > this.now || this.ammo[this.weapon] === w.magazine) {
      return;
    }
    this.reloadEnd = this.now + w.reloadMs;
    this.view.reload(w.reloadMs);
    this.sfx.reload();
  }

  private resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // FOV configurado é horizontal (como Valorant/CS); o three usa vertical
    const hfov = this.settings.fovHorizontal * DEG;
    this.camera.fov = (2 * Math.atan(Math.tan(hfov / 2) / aspect)) / DEG;
    this.camera.updateProjectionMatrix();
    this.view.resize(aspect);
  }

  private tryFire(): void {
    // morto não atira até renascer ou começar a próxima rodada
    if (!this.playerAlive) {
      this.pendingShot = false;

      return;
    }
    const w = WEAPONS[this.weapon];
    const wantsShot = w.automatic ? this.triggerHeld : this.pendingShot;
    if (!wantsShot) {
      return;
    }
    if (this.reloadEnd > this.now) {
      return;
    }
    if (this.now - this.lastShot < w.intervalMs) {
      return;
    }
    if (this.ammo[this.weapon] <= 0) {
      this.pendingShot = false;
      this.sfx.empty();
      this.startReload();

      return;
    }
    this.pendingShot = false;
    const sinceLast = this.now - this.lastShot;
    if (sinceLast > w.intervalMs * 2.5) {
      this.shotIndex = 0;
    }
    this.lastShot = this.now;
    if (!this.settings.infiniteAmmo) {
      this.ammo[this.weapon] -= 1;
    }
    if (!this.stats.started) {
      this.stats.started = true;
    }
    this.stats.shots += 1;
    this.sfx.shot(this.weapon);
    this.view.shoot();
    if (this.combat) {
      // tiro faz barulho: todo bot num raio de 70 m sabe de onde veio
      for (const f of this.fighters) {
        f.hear(this.player.pos, 70, this.now / 1000);
      }
    }
    this.fire(sinceLast);
    if (this.settings.recoil) {
      const factor = this.shotIndex < 9 ? 1 : 0.3;
      this.recoilPitch += w.kickPitch * factor;
      this.recoilYaw += w.sprayYaw(this.shotIndex);
    }
    this.shotIndex += 1;
    if (this.ammo[this.weapon] === 0) {
      this.startReload();
    }
  }

  private fire(sinceLast: number): void {
    const w = WEAPONS[this.weapon];
    this.camera.updateMatrixWorld();
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    // primeiro tiro parado é perfeito; spray, spam de pistola, correr e pular abrem o cone
    const spamming = this.weapon === 'pistola' && sinceLast < 260;
    let coneDeg = 0;
    if (this.shotIndex >= 3 || spamming) {
      coneDeg += w.spreadAfter * (spamming ? 1.6 : 1);
    }
    if (this.moving) {
      if (!this.player.onGround) {
        coneDeg += w.airSpread;
      } else {
        // até ~30% da corrida conta como parado (counter-strafe)
        const k = Math.max(0, (this.player.speedRatio - 0.3) / 0.7);
        coneDeg += w.moveSpread * Math.min(1, k);
      }
      if (this.player.crouchT > 0.5) {
        coneDeg *= 0.85;
      }
    }
    if (this.settings.recoil && coneDeg > 0) {
      const cone = coneDeg * DEG;
      const r = Math.sqrt(Math.random()) * cone;
      const a = Math.random() * Math.PI * 2;
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
      dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    }
    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    this.ray.set(origin, dir);
    this.ray.far = 600;
    const targets: THREE.Object3D[] = [...this.world.solids];
    for (const b of this.bots) {
      if (b.alive) {
        targets.push(...b.parts);
      }
    }
    for (const f of this.fighters) {
      if (f.alive) {
        targets.push(...f.bot.parts);
      }
    }
    const hit = this.ray.intersectObjects(targets, false)[0];
    const end = hit ? hit.point : origin.clone().addScaledVector(dir, 300);
    this.showTracer(origin, dir, end);
    if (!hit) {
      return;
    }
    const part = hit.object as HitPart;
    if (part.userData?.zone) {
      this.hitBot(part, hit.distance, hit.point);

      return;
    }
    this.sfx.wall();
    this.addImpact(hit);
    const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    this.fx.wall(hit.point, n);
  }

  private hitBot(part: HitPart, distance: number, point: THREE.Vector3): void {
    const { zone, bot } = part.userData;
    const toCam = this.camera.position.clone().sub(point).normalize();
    if (zone === 'cabeca') {
      this.fx.head(point, toCam);
    } else {
      this.fx.body(point, toCam);
    }
    const w = WEAPONS[this.weapon];
    const dmg = this.settings.oneTapKill ? 999 : w.damage[zone];
    const killed = bot.damage(dmg);
    const fighter = this.fighters.find((f) => f.bot === bot);
    if (fighter) {
      const [d, pan] = this.relative(fighter.body.pos);
      this.sfx.botPain(killed, d, pan, this.fighters.indexOf(fighter));
      fighter.hurt(this.player.pos, dmg, this.now / 1000);
      if (killed) {
        this.pushFeed('Você', fighter.name, zone === 'cabeca', 'killer');
        fighter.bot.setArmed(false);
      }
    }
    this.stats.hits += 1;
    this.stats.zones[zone] += 1;
    this.stats.score += ZONE_SCORE[zone];
    if (zone === 'cabeca') {
      this.stats.headshots += 1;
    }
    let streak = 0;
    if (killed) {
      this.stats.kills += 1;
      this.fx.kill(bot.group.position, zone === 'cabeca');
      const t = this.now / 1000;
      this.streak = t - this.lastKillAt < 4.5 ? this.streak + 1 : 1;
      this.lastKillAt = t;
      streak = this.streak;
    }
    this.sfx.hit(zone, killed, streak);
    this.hitId += 1;
    this.cb.onHit({ id: this.hitId, zone, dist: distance, killed });
  }

  private showTracer(origin: THREE.Vector3, dir: THREE.Vector3, end: THREE.Vector3): void {
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const start = origin.clone().addScaledVector(dir, 1.2).addScaledVector(right, 0.18).add(new THREE.Vector3(0, -0.15, 0));
    const pos = this.tracer.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, start.x, start.y, start.z);
    pos.setXYZ(1, end.x, end.y, end.z);
    pos.needsUpdate = true;
    this.tracer.visible = true;
    this.tracerTime = 0.04;
  }

  private addImpact(hit: THREE.Intersection): void {
    const m = this.impacts[this.impactNext];
    this.impactAge[this.impactNext] = 0;
    this.impactNext = (this.impactNext + 1) % this.impacts.length;
    const normal = hit.face
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      : new THREE.Vector3(0, 1, 0);
    m.position.copy(hit.point).addScaledVector(normal, 0.01);
    m.lookAt(m.position.clone().add(normal));
    m.visible = true;
  }

  private tick(t: number): void {
    if (this.disposed) {
      return;
    }
    const dt = Math.max(0, Math.min(0.05, this.lastFrame === 0 ? 0.016 : (t - this.lastFrame) / 1000));
    this.lastFrame = t;
    this.now = Math.max(this.now, t);

    // fps
    this.frames += 1;
    this.fpsWindow += dt;
    if (this.fpsWindow >= 0.5) {
      this.fps = Math.round(this.frames / this.fpsWindow);
      this.frames = 0;
      this.fpsWindow = 0;
    }

    if (this.moving && this.locked) {
      const wasAir = !this.player.onGround;
      const vy = this.player.vel.y;
      this.player.update(dt, this.playerAlive ? this.input : emptyInput(), this.yaw, this.world.colliders);
      if (wasAir && this.player.onGround && vy < -4) {
        this.landKick = Math.min(1, -vy / 10);
      }
    }
    if (this.locked && this.playerAlive) {
      this.applyCamera();
      this.tryFire();
    }
    if (this.combat) {
      this.updateCombat(dt);
    }
    if (this.reloadEnd > 0 && this.now >= this.reloadEnd) {
      this.ammo[this.weapon] = WEAPONS[this.weapon].magazine;
      this.reloadEnd = 0;
    }
    // recuo volta sozinho quando para de atirar
    const w = WEAPONS[this.weapon];
    if (this.now - this.lastShot > w.intervalMs * 1.15) {
      const k = Math.exp(-dt * 9);
      this.recoilPitch *= k;
      this.recoilYaw *= k;
    }

    this.updateMode(dt);

    const px = this.player.pos.x;
    const pz = this.player.pos.z;
    for (const b of this.bots) {
      if (b.alive) {
        if (this.settings.botsWalk && this.locked) {
          b.walk(dt);
        }
        b.face(px, pz);
      }
    }
    for (const b of this.botPool) {
      if (b.group.visible || b.deadFor > 0) {
        b.update(dt);
      }
    }
    for (let i = 0; i < this.impacts.length; i += 1) {
      if (this.impacts[i].visible) {
        this.impactAge[i] += dt;
        if (this.impactAge[i] > 6) {
          this.impacts[i].visible = false;
        }
      }
    }
    if (this.tracerTime > 0) {
      this.tracerTime -= dt;
      this.tracer.visible = this.tracerTime > 0;
    }

    this.applyCamera();
    this.fx.update(dt, this.camera.position);
    this.landKick = Math.max(0, this.landKick - dt * 6);
    this.view.update(dt, this.moving && this.player.onGround ? this.player.speedRatio : 0, this.landKick);

    this.renderer.clear();
    this.renderer.render(this.world.scene, this.camera);
    if (this.playerAlive) {
      this.renderer.clearDepth();
      this.renderer.render(this.view.scene, this.view.camera);
    }
    if (this.combat && t - this.lastMinimap > 33) {
      this.lastMinimap = t;
      this.drawMinimap();
    }

    if (t - this.lastHud > 100) {
      this.lastHud = t;
      this.emitStats();
    }
  }

  /** câmera presa ao olho, sem interpolação nenhuma: o que o mouse mandou é o que aparece */
  private applyCamera(): void {
    const p = this.player.pos;
    // morto: câmera cai até o chão
    this.camera.position.set(p.x, p.y + Math.max(0.35, this.player.eye - this.deathCam * 1.3), p.z);
    this.camera.rotation.set(this.pitch + this.recoilPitch * DEG, this.yaw + this.recoilYaw * DEG, 0, 'YXZ');
    this.camera.updateMatrixWorld();
  }

  private updateMode(dt: number): void {
    const s = this.stats;
    if (s.started && this.locked && !this.timedOver) {
      s.elapsed += dt;
    }
    if (s.mode === 'contra-tempo' && s.started && !this.timedOver) {
      s.timeLeft = Math.max(0, TIMED_SECONDS - s.elapsed);
      if (s.timeLeft <= 0) {
        this.timedOver = true;
        this.emitStats();
        this.cb.onTimedEnd({ ...s, zones: { ...s.zones } });
        document.exitPointerLock();

        return;
      }
    }
    if (s.mode === 'combate') {
      return;
    }
    const pool = this.spawnsInRange();
    for (const b of this.bots) {
      if (b.alive) {
        continue;
      }
      const wait = s.mode === 'estaticos' ? 0.7 : 0.35;
      if (b.deadFor >= wait && !this.timedOver) {
        if (s.mode === 'estaticos' && b.spawn) {
          b.place(b.spawn);
        } else {
          b.place(this.randomFreeSpawn(pool, b.spawn));
        }
      }
    }
  }

  // ---------------------------------------------------------------- combate

  private startCombat(weapon: WeaponId): void {
    const s = this.settings;
    const key = `${s.duelMap}-${s.shadows}`;
    if (!this.arena || this.arenaKey !== key) {
      this.arena = buildArena(s.duelMap, s.shadows);
      this.arenaKey = key;
    }
    this.activate(this.arena);
    for (const b of this.botPool) {
      b.hide();
    }
    this.bots = [];
    this.setWeapon(weapon, true);
    const rank = RANKS[s.duelRank];
    const count = Math.max(1, Math.min(10, s.duelBots));
    this.fighters = [];
    for (let i = 0; i < count; i += 1) {
      const f = new Fighter(this.fighterBots[i], rank);
      f.name = `${rank.name} ${i + 1}`;
      this.fighters.push(f);
    }
    this.combat = {
      hp: 100,
      shield: 0,
      alive: true,
      deaths: 0,
      round: 0,
      won: 0,
      lost: 0,
      roundTime: ROUND_SECONDS,
      botsAlive: count,
      botsTotal: count,
      banner: '',
      bannerKind: '',
      rank: rank.name,
      rankColor: rank.color,
      map: MAPS[s.duelMap].name,
      loud: false,
      dmgId: 0,
      dmgAngle: 0,
      feed: [],
      killedBy: '',
      respawnIn: 0,
      type: s.duelType,
      prep: 0,
    };
    this.stats.started = true;
    this.startRound();
  }

  private resetPlayer(pos: THREE.Vector3, lookAt: THREE.Vector3): void {
    this.player.reset(pos.x, pos.z);
    this.yaw = Math.atan2(-(lookAt.x - pos.x), -(lookAt.z - pos.z));
    this.pitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.hp = 100;
    this.shieldHp = this.settings.shield ? 50 : 0;
    this.playerAlive = true;
    this.deathCam = 0;
    this.respawnAt = 0;
    this.ammo = { ak: WEAPONS.ak.magazine, pistola: WEAPONS.pistola.magazine };
    this.reloadEnd = 0;
    this.history = [];
    this.view.setWeapon(this.weapon);
  }

  private startRound(): void {
    const a = this.arena;
    const c = this.combat;
    if (!a || !c) {
      return;
    }
    const now = this.now / 1000;
    c.round += 1;
    c.banner = c.type === 'rodadas' ? `RODADA ${c.round}` : 'MATA-MATA';
    c.bannerKind = 'info';
    c.killedBy = '';
    this.roundStart = now;
    this.roundEndAt = 0;
    const center = new THREE.Vector3();
    const pSpawn = a.playerSpawns[Math.floor(Math.random() * a.playerSpawns.length)];
    const eCenter = a.enemySpawns.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(a.enemySpawns.length);
    this.resetPlayer(pSpawn, c.type === 'rodadas' ? eCenter : center);

    const rank = RANKS[this.settings.duelRank];
    const high = RANK_ORDER.indexOf(rank.id) >= RANK_ORDER.indexOf('diamante');
    const eSpots = [...a.enemySpawns].sort(() => Math.random() - 0.5);
    const holds = [...a.holds].sort(() => Math.random() - 0.5);
    const pCenter = a.playerSpawns.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(a.playerSpawns.length);
    this.fighters.forEach((f, i) => {
      let role: Role;
      const roll = Math.random();
      if (c.type === 'mata-mata') {
        role = 'roam';
      } else if (high) {
        role = roll < 0.5 ? 'hold' : roll < 0.8 ? 'push' : 'roam';
      } else {
        role = roll < 0.2 ? 'hold' : roll < 0.75 ? 'push' : 'roam';
      }
      const pos =
        c.type === 'rodadas' ? eSpots[i % eSpots.length].clone() : this.farSpot(a, this.player.pos, 22);
      if (c.type === 'rodadas' && i >= eSpots.length) {
        pos.x += (Math.random() - 0.5) * 0.8;
      }
      f.spawn(pos, role, rank, pCenter, now);
      if (role === 'hold' && holds.length > 0) {
        const spot = holds[i % holds.length];
        f.setHold(spot, this.lookFrom(a, spot, pCenter));
      }
    });
    c.botsAlive = this.fighters.length;
    this.emitStats();
  }

  /** pra onde olhar segurando um ponto: o primeiro trecho do caminho até o lado do jogador */
  private lookFrom(a: Arena, spot: THREE.Vector3, toward: THREE.Vector3): number {
    const path = findPath(a, spot, toward);
    const p = path.find((q) => q.distanceTo(spot) > 5) ?? path[path.length - 1] ?? toward;

    return Math.atan2(p.x - spot.x, p.z - spot.z);
  }

  /** ponto andável longe de `from` e fora da linha de visão dele */
  private farSpot(a: Arena, from: THREE.Vector3, minDist: number, avoid: THREE.Vector3[] = []): THREE.Vector3 {
    let best = randomWalkable(a);
    let bestScore = -Infinity;
    for (let k = 0; k < 40; k += 1) {
      const p = randomWalkable(a);
      const d = p.distanceTo(from);
      const near = Math.min(99, ...avoid.map((q) => q.distanceTo(p)));
      const dx = from.x - p.x;
      const dz = from.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      const hidden = firstHit(p.x, 1.6, p.z, dx / len, 1e-6, dz / len, len, a.colliders) !== Infinity;
      const score = Math.min(d, minDist * 1.5) + (hidden ? 30 : 0) + Math.min(near, 20) * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }

    return best;
  }

  private ctx(): CombatCtx {
    const arena = this.arena as Arena;

    return {
      arena,
      now: this.now / 1000,
      playerAlive: this.playerAlive,
      live: this.settings.botsLive,
      playerAt: (lag) => this.sampleAt(lag),
      shoot: (f, origin, dir) => this.botShot(f, origin, dir),
      dryFire: (f) => {
        const [dist, pan] = this.relative(f.body.pos);
        if (dist < 30) {
          this.sfx.footstep(dist * 2, pan);
        }
      },
      footstep: (f) => {
        const [dist, pan] = this.relative(f.body.pos);
        if (dist < 32) {
          this.sfx.footstep(dist, pan);
        }
      },
    };
  }

  /** posição do jogador há `lag` segundos, do histórico */
  private sampleAt(lag: number): PlayerSample {
    const now = this.now / 1000;
    const want = now - lag;
    const h = this.history;
    const cur: PlayerSample = {
      t: now,
      x: this.player.pos.x,
      y: this.player.pos.y,
      z: this.player.pos.z,
      eye: this.player.eye,
    };
    if (lag <= 0 || h.length === 0) {
      return cur;
    }
    for (let i = h.length - 1; i >= 0; i -= 1) {
      if (h[i].t <= want) {
        return h[i];
      }
    }

    return h[0];
  }

  /** distância e lado (pan) de um ponto em relação à sua visão */
  private relative(p: THREE.Vector3): [number, number] {
    const dx = p.x - this.player.pos.x;
    const dz = p.z - this.player.pos.z;
    const dist = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz) - (this.yaw + Math.PI);
    // a câmera olha pra -z com yaw 0; direita da tela = +x
    const pan = -Math.sin(ang);

    return [dist, pan];
  }

  private botShot(f: Fighter, origin: THREE.Vector3, dir: THREE.Vector3): void {
    const a = this.arena;
    if (!a) {
      return;
    }
    const wallT = firstHit(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, 250, a.colliders);
    const ray = new THREE.Ray(origin, dir);
    const p = this.player.pos;
    const eye = this.player.eye;
    let hitT = Infinity;
    let zone: 'cabeca' | 'peito' | 'perna' = 'peito';
    if (this.playerAlive) {
      const head = new THREE.Sphere(new THREE.Vector3(p.x, p.y + eye + 0.05, p.z), 0.15);
      const hp = ray.intersectSphere(head, new THREE.Vector3());
      if (hp) {
        hitT = hp.distanceTo(origin);
        zone = 'cabeca';
      }
      const box = new THREE.Box3(
        new THREE.Vector3(p.x - 0.26, p.y, p.z - 0.26),
        new THREE.Vector3(p.x + 0.26, p.y + eye - 0.1, p.z + 0.26),
      );
      const bp = ray.intersectBox(box, new THREE.Vector3());
      if (bp) {
        const t = bp.distanceTo(origin);
        if (t < hitT) {
          hitT = t;
          zone = bp.y - p.y < 0.85 * (this.player.height / MOVE.standHeight) ? 'perna' : 'peito';
        }
      }
    }
    const endT = Math.min(wallT, hitT, 250);
    const end = origin.clone().addScaledVector(dir, endT);
    // rastro sai do cano
    const i = this.fighters.indexOf(f);
    const line = this.botTracers[i];
    if (line) {
      const muzzle = f.bot.muzzle.getWorldPosition(new THREE.Vector3());
      const pos = line.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, muzzle.x, muzzle.y, muzzle.z);
      pos.setXYZ(1, end.x, end.y, end.z);
      pos.needsUpdate = true;
      line.visible = true;
      this.botTracerT[i] = 0.05;
    }
    const [dist, pan] = this.relative(f.body.pos);
    this.sfx.enemyShot(dist, pan);
    if (hitT < wallT) {
      const dmg = WEAPONS.ak.damage[zone];
      this.hurtPlayer(dmg, f, zone === 'cabeca');
    } else if (this.playerAlive) {
      // bala passou raspando: estalo supersônico perto da sua cabeça
      const head = new THREE.Vector3(p.x, p.y + eye, p.z);
      const along = head.clone().sub(origin).dot(dir);
      if (along > 2 && along < endT + 0.5) {
        const closest = origin.clone().addScaledVector(dir, along);
        const miss = closest.distanceTo(head);
        if (miss < 2.2) {
          const [, sidePan] = this.relative(closest);
          this.sfx.whiz(miss, sidePan);
        }
      }
    }
    if (wallT < hitT && wallT < 250) {
      this.fx.wall(end, dir.clone().negate());
    }
  }

  private hurtPlayer(dmg: number, f: Fighter, head: boolean): void {
    const c = this.combat;
    if (!c || !this.playerAlive) {
      return;
    }
    const fromShield = Math.min(this.shieldHp, dmg);
    this.shieldHp -= fromShield;
    this.hp -= dmg - fromShield;
    this.sfx.hurt(head, fromShield > 0 && this.shieldHp > 0);
    // direção do tiro relativa à mira: 0 frente, 90 direita
    const dx = f.body.pos.x - this.player.pos.x;
    const dz = f.body.pos.z - this.player.pos.z;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const ang = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
    c.dmgAngle = (-ang * 180) / Math.PI;
    this.dmgId += 1;
    c.dmgId = this.dmgId;
    if (this.hp <= 0) {
      this.hp = 0;
      this.playerAlive = false;
      this.triggerHeld = false;
      c.deaths += 1;
      f.kills += 1;
      const dist = Math.round(f.body.pos.distanceTo(this.player.pos));
      c.killedBy = `${f.name}${head ? ' · cabeça' : ''} · ${dist} m`;
      this.pushFeed(f.name, 'Você', head, 'victim');
      this.sfx.death();
      if (c.type === 'rodadas') {
        this.endRound(false, 'VOCÊ MORREU');
      } else {
        this.respawnAt = this.now / 1000 + 2.5;
      }
    }
  }

  private endRound(won: boolean, msg: string): void {
    const c = this.combat;
    if (!c || this.roundEndAt > 0) {
      return;
    }
    if (won) {
      c.won += 1;
    } else {
      c.lost += 1;
    }
    c.banner = msg;
    c.bannerKind = won ? 'win' : 'lose';
    this.roundEndAt = this.now / 1000 + 3.2;
    this.sfx.round(won);
  }

  private pushFeed(killer: string, victim: string, head: boolean, you: 'killer' | 'victim'): void {
    const c = this.combat;
    if (!c) {
      return;
    }
    this.feedId += 1;
    c.feed = [...c.feed, { id: this.feedId, killer, victim, head, you }].slice(-5);
  }

  private updateCombat(dt: number): void {
    const c = this.combat;
    const a = this.arena;
    if (!c || !a) {
      return;
    }
    const now = this.now / 1000;
    if (!this.locked) {
      // pausado (menu aberto): tudo congela
      this.roundStart += dt;
      if (this.roundEndAt > 0) {
        this.roundEndAt += dt;
      }
      if (this.respawnAt > 0) {
        this.respawnAt += dt;
      }
      this.syncCombatHud(now);

      return;
    }

    // histórico da sua posição (os bots reagem ao passado)
    this.history.push({ t: now, x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, eye: this.player.eye });
    while (this.history.length > 0 && now - this.history[0].t > 0.8) {
      this.history.shift();
    }

    // seus passos: correndo no chão faz barulho; Shift (caminhar) e agachado são silenciosos
    const speed = Math.hypot(this.player.vel.x, this.player.vel.z);
    const loud = this.playerAlive && this.player.onGround && speed > MOVE.walk + 0.3;
    c.loud = loud;
    if (loud) {
      this.stepAcc += speed * dt;
      if (this.stepAcc > 2.3) {
        this.stepAcc = 0;
        for (const f of this.fighters) {
          f.hear(this.player.pos, 26, now);
        }
      }
    }

    if (!this.playerAlive) {
      this.deathCam = Math.min(1, this.deathCam + dt * 2.5);
    } else if (this.hp <= 30 && now > this.heartAt) {
      this.sfx.heartbeat();
      this.heartAt = now + 0.85;
    }

    const ctx = this.ctx();
    // rodada começa com 3 s de preparação: bots parados, você se posiciona
    const prep = c.type === 'rodadas' && now - this.roundStart < PREP_SECONDS;
    if (!prep && (this.roundEndAt === 0 || !this.playerAlive || c.type === 'mata-mata')) {
      for (const f of this.fighters) {
        f.update(dt, ctx);
      }
    }
    for (const b of this.fighterBots) {
      if (b.group.visible || b.deadFor > 0) {
        b.update(dt);
      }
    }
    for (let i = 0; i < this.botTracers.length; i += 1) {
      if (this.botTracerT[i] > 0) {
        this.botTracerT[i] -= dt;
        this.botTracers[i].visible = this.botTracerT[i] > 0;
      }
    }

    const alive = this.fighters.filter((f) => f.alive).length;
    c.botsAlive = alive;
    if (c.type === 'rodadas') {
      if (this.roundEndAt === 0) {
        if (alive === 0) {
          this.endRound(true, 'RODADA GANHA');
        } else if (now - this.roundStart > ROUND_SECONDS + PREP_SECONDS) {
          this.endRound(false, 'TEMPO ESGOTADO');
        }
      } else if (now >= this.roundEndAt) {
        this.startRound();
      }
    } else {
      // mata-mata: bot volta 3 s depois, longe de você; você volta 2,5 s depois, longe deles
      for (const f of this.fighters) {
        if (!f.alive && f.bot.deadFor > 3) {
          const live = this.fighters.filter((o) => o.alive).map((o) => o.body.pos);
          f.spawn(this.farSpot(a, this.player.pos, 25, live), 'roam', RANKS[this.settings.duelRank], this.player.pos, now);
        }
      }
      if (!this.playerAlive && now >= this.respawnAt) {
        const live = this.fighters.filter((o) => o.alive).map((o) => o.body.pos);
        const spot = live.length > 0 ? this.farSpot(a, live[0], 25, live) : randomWalkable(a);
        this.resetPlayer(spot, live[0] ?? new THREE.Vector3());
        c.killedBy = '';
      }
      if (c.bannerKind === 'info' && now - this.roundStart > 2) {
        c.banner = '';
        c.bannerKind = '';
      }
    }
    if (c.type === 'rodadas' && c.bannerKind === 'info' && now - this.roundStart > PREP_SECONDS) {
      c.banner = '';
      c.bannerKind = '';
    }
    this.syncCombatHud(now);
  }

  private syncCombatHud(now: number): void {
    const c = this.combat;
    if (!c) {
      return;
    }
    c.hp = Math.max(0, Math.round(this.hp));
    c.shield = Math.max(0, Math.round(this.shieldHp));
    c.alive = this.playerAlive;
    c.roundTime = Math.max(0, ROUND_SECONDS + PREP_SECONDS - (now - this.roundStart));
    c.prep = c.type === 'rodadas' ? Math.max(0, PREP_SECONDS - (now - this.roundStart)) : 0;
    c.respawnIn = this.respawnAt > 0 ? Math.max(0, this.respawnAt - now) : 0;
  }

  private drawMinimap(): void {
    const cv = this.minimap;
    const a = this.arena;
    if (!cv || !a) {
      return;
    }
    const g = cv.getContext('2d');
    if (!g) {
      return;
    }
    const size = cv.width;
    g.clearRect(0, 0, size, size);
    const scale = size / Math.max(a.cols, a.rows) / 2;
    const w = a.cols * 2 * scale;
    const h = a.rows * 2 * scale;
    const ox = (size - w) / 2;
    const oy = (size - h) / 2;
    g.globalAlpha = 0.9;
    g.drawImage(a.minimap, ox, oy, w, h);
    g.globalAlpha = 1;
    const toMap = (x: number, z: number): [number, number] => [ox + (x - a.bounds.minX) * scale, oy + (z - a.bounds.minZ) * scale];
    // bots: aparecem quando você ou eles se enxergam (como inimigo avistado)
    for (const f of this.fighters) {
      if (!f.alive || !f.spotted) {
        continue;
      }
      const [x, y] = toMap(f.body.pos.x, f.body.pos.z);
      g.fillStyle = '#ff4655';
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fill();
    }
    // você: seta pra onde olha
    const [px, py] = toMap(this.player.pos.x, this.player.pos.z);
    const ang = Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    g.save();
    g.translate(px, py);
    g.rotate(-ang + Math.PI);
    g.fillStyle = this.playerAlive ? '#2ee6c4' : '#777';
    g.beginPath();
    g.moveTo(0, 7);
    g.lineTo(-4.5, -4);
    g.lineTo(4.5, -4);
    g.closePath();
    g.fill();
    g.restore();
  }

  private emitStats(): void {
    const s = this.stats;
    s.ammo = this.settings.infiniteAmmo ? Infinity : this.ammo[this.weapon];
    s.magazine = WEAPONS[this.weapon].magazine;
    s.reloading = this.reloadEnd > this.now;
    s.weapon = this.weapon;
    s.fps = this.fps;
    s.test360 = this.test360;
    s.speed = Math.round(Math.hypot(this.player.vel.x, this.player.vel.z) * 100) / 100;
    s.combat = this.combat ? { ...this.combat, feed: [...this.combat.feed] } : null;
    this.cb.onStats({ ...s, zones: { ...s.zones } });
  }
}
