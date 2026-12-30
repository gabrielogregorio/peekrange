import { useCallback, useEffect, useRef, useState } from 'react';
import { Game, type HitEvent, type RawStatus, type Stats } from '../game/engine';
import { music, nextTrack } from '../game/music';
import { loadSettings, saveSettings, type Settings } from '../game/settings';
import { Hud } from './Hud';
import { Menu } from './Menu';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const settingsRef = useRef(settings);
  const [stats, setStats] = useState<Stats | null>(null);
  const [hit, setHit] = useState<HitEvent | null>(null);
  const [locked, setLocked] = useState(false);
  const [session, setSession] = useState(false);
  const [result, setResult] = useState<Stats | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [rawStatus, setRawStatus] = useState<RawStatus>('desconhecido');

  // sombras e antialias exigem recriar o renderer
  const rendererKey = `${settings.shadows}-${settings.antialias}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const game = new Game(canvas, settingsRef.current, {
      onStats: setStats,
      onHit: setHit,
      onLockChange: setLocked,
      onRawStatus: setRawStatus,
      onNextTrack: () => setSettings((prev) => ({ ...prev, music: nextTrack(prev.music) })),
      onTimedEnd: (s) => {
        const best = settingsRef.current.best30s;
        const newBest = s.kills > best;
        setIsNewBest(newBest);
        setResult(s);
        setSession(false);
        if (newBest) {
          setSettings((prev) => ({ ...prev, best30s: s.kills }));
        }
      },
    });
    gameRef.current = game;
    setSession(false);

    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, [rendererKey]);

  useEffect(() => {
    settingsRef.current = settings;
    saveSettings(settings);
    gameRef.current?.applySettings(settings);
    music.set(settings.music, settings.musicVolume);
  }, [settings]);

  // o navegador só deixa tocar depois do primeiro clique ou tecla
  useEffect(() => {
    const kick = () => music.set(settingsRef.current.music, settingsRef.current.musicVolume);
    window.addEventListener('pointerdown', kick, { once: true });
    window.addEventListener('keydown', kick, { once: true });

    return () => {
      window.removeEventListener('pointerdown', kick);
      window.removeEventListener('keydown', kick);
    };
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const start = () => {
    const game = gameRef.current;
    if (!game) {
      return;
    }
    setResult(null);
    setHit(null);
    game.start(settings.mode, settings.weapon);
    setSession(true);
    game.lock();
  };

  const resume = () => gameRef.current?.lock();
  const onMinimap = useCallback((c: HTMLCanvasElement | null) => gameRef.current?.setMinimap(c), []);

  return (
    <>
      <canvas ref={canvasRef} className="game" />
      {locked && stats && <Hud stats={stats} hit={hit} settings={settings} onMinimap={onMinimap} />}
      {!locked && (
        <Menu
          settings={settings}
          update={update}
          onStart={start}
          onResume={session ? resume : null}
          result={result}
          isNewBest={isNewBest}
          rawStatus={rawStatus}
        />
      )}
    </>
  );
}
