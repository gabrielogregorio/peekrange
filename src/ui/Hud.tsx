import { useEffect, useRef, useState } from 'react';
import type { CombatStats, HitEvent, Stats } from '../game/engine';
import { TIMED_SECONDS } from '../game/engine';
import type { Settings } from '../game/settings';
import { ZONE_LABEL } from '../game/weapons';
import { Crosshair } from './Crosshair';

export function pct(a: number, b: number): string {
  return b > 0 ? `${Math.round((a / b) * 100)}%` : '-';
}

export function kpm(s: Stats): string {
  if (s.elapsed < 1) {
    return '-';
  }

  return (s.kills / (s.elapsed / 60)).toFixed(1);
}

export function Hud({
  stats,
  hit,
  settings,
  onMinimap,
}: {
  stats: Stats;
  hit: HitEvent | null;
  settings: Settings;
  onMinimap?: (c: HTMLCanvasElement | null) => void;
}) {
  const [shownHit, setShownHit] = useState<HitEvent | null>(null);

  useEffect(() => {
    if (!hit) {
      return;
    }
    setShownHit(hit);
    const t = setTimeout(() => setShownHit(null), 700);

    return () => clearTimeout(t);
  }, [hit]);

  const timed = stats.mode === 'contra-tempo';
  const c = stats.combat;

  return (
    <div className="hud">
      {c && <CombatHud c={c} kills={stats.kills} onMinimap={onMinimap} />}
      <Crosshair cfg={settings.crosshair} />
      {hit && (
        <div key={`m${hit.id}`} className={`hitmarker ${hit.zone === 'cabeca' ? 'head' : ''} ${hit.killed ? 'kill' : ''}`}>
          <span />
          <span />
          <span />
          <span />
        </div>
      )}
      {settings.showFps && (
        <div className="fps">
          {stats.fps} FPS{settings.freeMove ? ` · ${stats.speed.toFixed(2)} m/s` : ''}
        </div>
      )}

      {!c && <div className="top-center">
        {timed ? (
          <div className={`timer ${stats.timeLeft < 5 && stats.started ? 'urgent' : ''}`}>
            {stats.started ? stats.timeLeft.toFixed(1) : TIMED_SECONDS.toFixed(1)}
            {!stats.started && <small>atire pra começar</small>}
          </div>
        ) : (
          <div className="timer small">{formatTime(stats.elapsed)}</div>
        )}
      </div>}

      {!c && <div className="stats-panel">
        <div className="big">
          <b>{stats.kills}</b>
          <span>kills</span>
        </div>
        <div>
          <b>{kpm(stats)}</b>
          <span>kills/min</span>
        </div>
        <div>
          <b>{pct(stats.hits, stats.shots)}</b>
          <span>precisão</span>
        </div>
        <div>
          <b>{pct(stats.headshots, stats.hits)}</b>
          <span>headshot</span>
        </div>
        <div>
          <b>{stats.score}</b>
          <span>pontos</span>
        </div>
      </div>}

      {hit && hit.killed && (
        <div key={`k${hit.id}`} className={`kill-pop ${hit.zone === 'cabeca' ? 'hs' : ''}`}>
          {hit.zone === 'cabeca' ? '◎' : '✖'}
        </div>
      )}
      {hit && hit.zone === 'cabeca' && <div key={`f${hit.id}`} className="hs-flash" />}
      {shownHit && (
        <div key={`l${shownHit.id}`} className={`hit-label z-${shownHit.zone}`}>
          {shownHit.killed ? '✖ ' : ''}
          {ZONE_LABEL[shownHit.zone]} <small>{Math.round(shownHit.dist)} m</small>
        </div>
      )}

      {stats.test360 !== null && (
        <div className="test360">
          TESTE 360: <b>{Math.abs(stats.test360).toFixed(1)}°</b>
          <small>T zera/fecha. Ande com o mouse os cm do cm/360; deve dar 360°.</small>
        </div>
      )}

      <div className="ammo">
        <span className="weapon-name">{stats.weapon === 'ak' ? 'AK' : 'PISTOLA'}</span>
        <b className={stats.ammo === 0 ? 'empty' : ''}>
          {stats.reloading ? '...' : Number.isFinite(stats.ammo) ? stats.ammo : '∞'}
        </b>
        {Number.isFinite(stats.ammo) && <span>/ {stats.magazine}</span>}
      </div>
    </div>
  );
}

function CombatHud({
  c,
  kills,
  onMinimap,
}: {
  c: CombatStats;
  kills: number;
  onMinimap?: (c: HTMLCanvasElement | null) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [dmg, setDmg] = useState<{ id: number; angle: number } | null>(null);

  useEffect(() => {
    onMinimap?.(ref.current);

    return () => onMinimap?.(null);
  }, [onMinimap]);

  useEffect(() => {
    if (c.dmgId === 0) {
      return;
    }
    setDmg({ id: c.dmgId, angle: c.dmgAngle });
    const t = setTimeout(() => setDmg(null), 900);

    return () => clearTimeout(t);
  }, [c.dmgId, c.dmgAngle]);

  return (
    <>
      <canvas ref={ref} className="minimap" width={220} height={220} />
      <div className="c-score">
        <div className="side you">
          <b>{c.type === 'rodadas' ? c.won : kills}</b>
          <span>VOCÊ</span>
        </div>
        <div className="mid">
          <b>{c.type === 'rodadas' ? formatTime(c.roundTime) : `${c.deaths} mortes`}</b>
          <span>
            {c.map} · <i style={{ color: c.rankColor }}>{c.rank}</i> · {c.botsAlive}/{c.botsTotal} vivos
          </span>
        </div>
        <div className="side bots">
          <b>{c.type === 'rodadas' ? c.lost : c.deaths}</b>
          <span>BOTS</span>
        </div>
      </div>
      <div className="feed">
        {c.feed.map((f) => (
          <div key={f.id} className={`feed-row ${f.you}`}>
            <span>{f.killer}</span>
            <em>{f.head ? '◎' : '✖'}</em>
            <span>{f.victim}</span>
          </div>
        ))}
      </div>
      <div className="vitals">
        <b className={c.hp <= 30 ? 'low' : ''}>{c.hp}</b>
        {c.shield > 0 && <span className="shield">{c.shield}</span>}
        <div className="bar">
          <i style={{ width: `${c.hp}%` }} />
        </div>
        <small className={c.loud ? 'loud' : ''}>{c.loud ? 'PASSOS: fazendo barulho' : 'passos: silencioso'}</small>
      </div>
      {dmg && (
        <div key={`d${dmg.id}`} className="dmg-dir" style={{ transform: `translate(-50%, -50%) rotate(${dmg.angle}deg)` }}>
          <i />
        </div>
      )}
      {dmg && <div key={`v${dmg.id}`} className="dmg-vignette" />}
      {c.alive && c.hp <= 30 && <div className="low-hp" />}
      {c.banner && (
        <div className={`banner ${c.bannerKind}`}>
          {c.banner}
          {c.prep > 0 && <small>bots soltam em {c.prep.toFixed(1)} s</small>}
        </div>
      )}
      {!c.alive && (
        <div className="dead">
          <b>ELIMINADO</b>
          {c.killedBy && <span>por {c.killedBy}</span>}
          {c.type === 'mata-mata' && <small>volta em {c.respawnIn.toFixed(1)} s</small>}
        </div>
      )}
    </>
  );
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);

  return `${m}:${s.toString().padStart(2, '0')}`;
}
