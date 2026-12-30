import { useState, type CSSProperties } from 'react';
import type { RawStatus, Stats } from '../game/engine';
import { activePreset, type ModeId, type Settings, type WeaponId } from '../game/settings';
import { MAPS, type MapId } from '../game/arena';
import { TRACKS } from '../game/music';
import { RANKS, RANK_ORDER } from '../game/ranks';
import { SKINS, SKIN_ORDER } from '../game/skins';
import { cmPer360, GAMES, yawOf } from '../game/sens';
import { Crosshair } from './Crosshair';
import { pct } from './Hud';
import { SensPanel } from './SensPanel';

type Tab = 'jogar' | 'sens' | 'camera' | 'video';

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  onStart: () => void;
  onResume: (() => void) | null;
  result: Stats | null;
  isNewBest: boolean;
  rawStatus: RawStatus;
}

const RAW_LABEL: Record<RawStatus, string> = {
  ativo: 'raw input ativo (sem aceleração do sistema)',
  indisponivel: 'raw input recusado pelo navegador: desligue a aceleração do mouse no sistema',
  desligado: 'raw input desligado nas configurações',
  desconhecido: 'raw input: confere ao entrar no jogo',
};

const MODES: Array<{ id: ModeId; name: string; desc: string }> = [
  { id: 'estaticos', name: 'Estáticos', desc: 'Bonecos parados do perto ao longe. Mata no seu ritmo, eles voltam no mesmo lugar.' },
  { id: 'espalhados', name: 'Espalhados', desc: 'Bonecos em pontos aleatórios do cenário, em alturas diferentes. Cada kill reaparece em outro lugar.' },
  { id: 'contra-tempo', name: 'Contra o tempo', desc: '30 segundos, máximo de kills. O tempo começa no primeiro tiro.' },
  { id: 'combate', name: 'Combate', desc: 'Você contra 1 a 10 bots armados, do Ferro ao Xiter, em mapa tático. O desafio é sair vivo.' },
];

const FOV_PRESETS: Array<[string, number]> = [
  ['Valorant', 103],
  ['CS2 16:9', 106.26],
  ['CS 1.6 4:3', 90],
  ['Apex 110', 110],
];

export function Menu({ settings, update, onStart, onResume, result, isNewBest, rawStatus }: Props) {
  const [tab, setTab] = useState<Tab>('jogar');
  const preset = activePreset(settings);
  const yaw = yawOf(preset.game, settings.customGames);

  return (
    <div className="menu">
      <header>
        <h1>
          PEEK<span>RANGE</span>
        </h1>
        <nav>
          {(
            [
              ['jogar', 'Jogar'],
              ['sens', 'Sensibilidade'],
              ['camera', 'Câmera e mira'],
              ['video', 'Vídeo e som'],
            ] as Array<[Tab, string]>
          ).map(([id, label]) => (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      {result && (
        <section className="result">
          <h2>{isNewBest ? 'NOVO RECORDE' : 'FIM DOS 30 s'}</h2>
          <div className="result-grid">
            <div>
              <b>{result.kills}</b>kills
            </div>
            <div>
              <b>{settings.best30s}</b>recorde
            </div>
            <div>
              <b>{pct(result.hits, result.shots)}</b>precisão
            </div>
            <div>
              <b>{pct(result.headshots, result.hits)}</b>headshot
            </div>
            <div>
              <b>{result.score}</b>pontos
            </div>
          </div>
        </section>
      )}

      <main>
        {tab === 'jogar' && (
          <div className="panel-grid">
            <section className="card wide">
              <h3>Modo</h3>
              <div className="modes">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    className={`mode ${settings.mode === m.id ? 'on' : ''}`}
                    onClick={() => update({ mode: m.id })}
                  >
                    <b>{m.name}</b>
                    <span>{m.desc}</span>
                    {m.id === 'contra-tempo' && settings.best30s > 0 && <em>recorde: {settings.best30s} kills</em>}
                  </button>
                ))}
              </div>
            </section>
            {settings.mode === 'combate' && <CombatCard settings={settings} update={update} />}
            <section className="card">
              <h3>Arma</h3>
              <div className="seg">
                {(['ak', 'pistola'] as WeaponId[]).map((w) => (
                  <button key={w} className={settings.weapon === w ? 'on' : ''} onClick={() => update({ weapon: w })}>
                    {w === 'ak' ? 'AK (auto)' : 'Pistola'}
                  </button>
                ))}
              </div>
              <p className="hint">
                <kbd>1</kbd> AK, <kbd>2</kbd> pistola, <kbd>Q</kbd> alterna, <kbd>R</kbd> recarrega, <kbd>Esc</kbd>{' '}
                menu.
              </p>
              <h4 className="sub">Skin</h4>
              <div className="skins">
                {SKIN_ORDER.map((id) => (
                  <button
                    key={id}
                    className={settings.skin === id ? 'on' : ''}
                    title={SKINS[id].desc}
                    onClick={() => update({ skin: id })}
                  >
                    <i
                      style={{
                        background: `linear-gradient(135deg, #${SKINS[id].body.color.toString(16).padStart(6, '0')} 55%, #${SKINS[id].accent.color.toString(16).padStart(6, '0')} 55%)`,
                      }}
                    />
                    {SKINS[id].name}
                  </button>
                ))}
              </div>
              <label className="check">
                <input type="checkbox" checked={settings.voices} onChange={(e) => update({ voices: e.target.checked })} />
                Gemidos de dor (seus e dos bots)
              </label>
              <h4>Cabeça dos bonecos</h4>
              <div className="seg wrap head-colors">
                {['#ffe1d6', '#ffd400', '#00e5ff', '#39ff6a', '#ff3df2', '#ffffff'].map((c) => (
                  <button
                    key={c}
                    className={settings.botHeadColor === c ? 'on' : ''}
                    style={{ background: c }}
                    title={c}
                    onClick={() => update({ botHeadColor: c })}
                  />
                ))}
                <input
                  type="color"
                  value={settings.botHeadColor}
                  title="Escolher qualquer cor"
                  onChange={(e) => update({ botHeadColor: e.target.value })}
                />
              </div>
              <h4>Música de fundo</h4>
              <div className="seg wrap music-list">
                {TRACKS.map((t) => (
                  <button key={t.id} className={settings.music === t.id ? 'on' : ''} onClick={() => update({ music: t.id })}>
                    {t.name}
                  </button>
                ))}
              </div>
              <label>
                Volume da música {Math.round(settings.musicVolume * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => update({ musicVolume: Number(e.target.value) })}
                />
              </label>
              <p className="hint">
                <kbd>N</kbd> troca de música durante o jogo. Faixas CC0 do OpenGameArt, créditos em public/musica/CREDITOS.md.
              </p>
              <label className="check">
                <input type="checkbox" checked={settings.recoil} onChange={(e) => update({ recoil: e.target.checked })} />
                Recuo e spray
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.oneTapKill}
                  onChange={(e) => update({ oneTapKill: e.target.checked })}
                />
                Qualquer acerto mata
              </label>
            </section>
            <section className="card">
              <h3>Variações</h3>
              <label className="check">
                <input type="checkbox" checked={settings.freeMove} onChange={(e) => update({ freeMove: e.target.checked })} />
                Movimento livre pelo cenário
              </label>
              <p className="hint">
                <kbd>WASD</kbd> anda, <kbd>Shift</kbd> caminha, <kbd>Ctrl</kbd>/<kbd>C</kbd> agacha, <kbd>Espaço</kbd>{' '}
                pula. Correndo ou no ar a bala abre, como em shooter tático: pare (ou contra-strafe) pra acertar.
              </p>
              <label className="check">
                <input type="checkbox" checked={settings.botsWalk} onChange={(e) => update({ botsWalk: e.target.checked })} />
                Bonecos andando (ADAD)
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.infiniteAmmo}
                  onChange={(e) => update({ infiniteAmmo: e.target.checked })}
                />
                Bala infinita (sem recarga)
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.fullscreen}
                  onChange={(e) => update({ fullscreen: e.target.checked })}
                />
                Tela cheia ao jogar (trava Ctrl+W e corta latência)
              </label>
            </section>
            <section className="card">
              <h3>Bonecos</h3>
              <label>
                Distância mínima: <b>{settings.minDistance} m</b>
                <input
                  type="range"
                  min={5}
                  max={95}
                  step={5}
                  value={settings.minDistance}
                  onChange={(e) =>
                    update({
                      minDistance: Number(e.target.value),
                      maxDistance: Math.max(settings.maxDistance, Number(e.target.value) + 5),
                    })
                  }
                />
              </label>
              <label>
                Distância máxima: <b>{settings.maxDistance} m</b>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={settings.maxDistance}
                  onChange={(e) =>
                    update({
                      maxDistance: Number(e.target.value),
                      minDistance: Math.min(settings.minDistance, Number(e.target.value) - 5),
                    })
                  }
                />
              </label>
              <label>
                Quantidade: <b>{settings.botCount}</b>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={settings.botCount}
                  onChange={(e) => update({ botCount: Number(e.target.value) })}
                />
              </label>
            </section>
            <section className="card">
              <h3>Sensibilidade ativa</h3>
              <p className="big-line">{preset.name}</p>
              <p className="hint">
                {GAMES.find((g) => g.id === preset.game)?.name} {preset.sens} @ {preset.dpi} DPI
                {yaw !== null && ` · ${cmPer360(preset.sens, preset.dpi, yaw).toFixed(1)} cm/360`}
              </p>
              <p className={`hint ${rawStatus === 'indisponivel' ? 'warn' : ''}`}>{RAW_LABEL[rawStatus]}</p>
              <button className="btn ghost" onClick={() => setTab('sens')}>
                Trocar / converter
              </button>
            </section>
          </div>
        )}
        {tab === 'sens' && <SensPanel settings={settings} update={update} />}
        {tab === 'camera' && <CameraPanel settings={settings} update={update} />}
        {tab === 'video' && <VideoPanel settings={settings} update={update} />}
      </main>

      <footer>
        {onResume && (
          <button className="btn ghost" onClick={onResume}>
            Continuar
          </button>
        )}
        <button className="btn play" onClick={onStart}>
          {onResume ? 'Recomeçar' : 'Jogar'}
        </button>
      </footer>
    </div>
  );
}

function CombatCard({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const rank = RANKS[settings.duelRank];

  return (
    <section className="card wide combat-card">
      <h3>Combate</h3>
      <div className="combat-cols">
        <div>
          <h4>Elo dos bots</h4>
          <div className="ranks">
            {RANK_ORDER.map((id) => (
              <button
                key={id}
                className={settings.duelRank === id ? 'on' : ''}
                style={{ '--rank': RANKS[id].color } as CSSProperties}
                onClick={() => update({ duelRank: id })}
              >
                {RANKS[id].name}
              </button>
            ))}
          </div>
          <p className="hint">
            {rank.desc} Reação {rank.reaction[0]}-{rank.reaction[1]} ms, cabeça {Math.round(rank.headChance * 100)}%.
          </p>
          <h4>Quantidade de bots</h4>
          <div className="seg">
            {[1, 2, 3, 5, 10].map((n) => (
              <button key={n} className={settings.duelBots === n ? 'on' : ''} onClick={() => update({ duelBots: n })}>
                {n}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={1}
            max={10}
            value={settings.duelBots}
            onChange={(e) => update({ duelBots: Number(e.target.value) })}
          />
        </div>
        <div>
          <h4>Mapa</h4>
          <div className="maps">
            {(Object.keys(MAPS) as MapId[]).map((id) => (
              <button key={id} className={`mode ${settings.duelMap === id ? 'on' : ''}`} onClick={() => update({ duelMap: id })}>
                <b>{MAPS[id].name}</b>
                <span>{MAPS[id].desc}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <h4>Regras</h4>
          <div className="seg">
            <button className={settings.duelType === 'rodadas' ? 'on' : ''} onClick={() => update({ duelType: 'rodadas' })}>
              Rodadas
            </button>
            <button
              className={settings.duelType === 'mata-mata' ? 'on' : ''}
              onClick={() => update({ duelType: 'mata-mata' })}
            >
              Mata-mata
            </button>
          </div>
          <p className="hint">
            {settings.duelType === 'rodadas'
              ? 'Uma vida por rodada de 100 s. Bots defendem os sites (A e B) e alguns vêm atrás de você.'
              : 'Todo mundo renasce: bot em 3 s, você em 2,5 s, sempre longe e fora de vista.'}
          </p>
          <label className="check">
            <input type="checkbox" checked={settings.botsLive} onChange={(e) => update({ botsLive: e.target.checked })} />
            Bots com munição (desligado: miram e só dão clique seco)
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.shield} onChange={(e) => update({ shield: e.target.checked })} />
            Escudo de 50 (vida 100 + 50)
          </label>
          <p className="hint">
            <kbd>WASD</kbd> anda, <kbd>Shift</kbd> caminha sem barulho, <kbd>Ctrl</kbd>/<kbd>C</kbd> agacha,{' '}
            <kbd>Espaço</kbd> pula, <kbd>clique</kbd> atira, <kbd>R</kbd> recarrega, <kbd>1</kbd>/<kbd>2</kbd>/<kbd>Q</kbd>{' '}
            troca arma, <kbd>N</kbd> troca a música, <kbd>Esc</kbd> pausa. Correndo você faz barulho e os bots ouvem a ~26 m; tiro se ouve a 70 m.
          </p>
        </div>
      </div>
    </section>
  );
}

function CameraPanel({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const ch = settings.crosshair;
  const setCh = (patch: Partial<Settings['crosshair']>) => update({ crosshair: { ...ch, ...patch } });

  return (
    <div className="panel-grid">
      <section className="card">
        <h3>Campo de visão</h3>
        <label>
          FOV horizontal: <b>{settings.fovHorizontal.toFixed(1)}°</b>
          <input
            type="range"
            min={70}
            max={120}
            step={0.5}
            value={settings.fovHorizontal}
            onChange={(e) => update({ fovHorizontal: Number(e.target.value) })}
          />
        </label>
        <div className="seg wrap">
          {FOV_PRESETS.map(([label, v]) => (
            <button key={label} className={settings.fovHorizontal === v ? 'on' : ''} onClick={() => update({ fovHorizontal: v })}>
              {label}
            </button>
          ))}
        </div>
        <p className="hint">A sensibilidade é casada pelo cm/360, então não muda com o FOV.</p>
      </section>
      <section className="card">
        <h3>Mira</h3>
        <div className="xh-preview">
          <Crosshair cfg={ch} />
        </div>
        <label>
          Cor
          <input type="color" value={ch.color} onChange={(e) => setCh({ color: e.target.value })} />
        </label>
        <label>
          Comprimento: <b>{ch.length}</b>
          <input type="range" min={0} max={20} value={ch.length} onChange={(e) => setCh({ length: Number(e.target.value) })} />
        </label>
        <label>
          Espessura: <b>{ch.thickness}</b>
          <input type="range" min={1} max={6} value={ch.thickness} onChange={(e) => setCh({ thickness: Number(e.target.value) })} />
        </label>
        <label>
          Espaço central: <b>{ch.gap}</b>
          <input type="range" min={0} max={20} value={ch.gap} onChange={(e) => setCh({ gap: Number(e.target.value) })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={ch.dot} onChange={(e) => setCh({ dot: e.target.checked })} />
          Ponto central
        </label>
        <label className="check">
          <input type="checkbox" checked={ch.outline} onChange={(e) => setCh({ outline: e.target.checked })} />
          Contorno
        </label>
      </section>
    </div>
  );
}

function VideoPanel({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  return (
    <div className="panel-grid">
      <section className="card">
        <h3>Vídeo</h3>
        <label className="check">
          <input type="checkbox" checked={settings.showFps} onChange={(e) => update({ showFps: e.target.checked })} />
          Mostrar FPS
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.shadows} onChange={(e) => update({ shadows: e.target.checked })} />
          Sombras
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.antialias} onChange={(e) => update({ antialias: e.target.checked })} />
          Antisserrilhado (MSAA, sem blur)
        </label>
        <label>
          Escala de resolução: <b>{Math.round(settings.renderScale * 100)}%</b>
          <input
            type="range"
            min={0.5}
            max={1}
            step={0.05}
            value={settings.renderScale}
            onChange={(e) => update({ renderScale: Number(e.target.value) })}
          />
        </label>
        <p className="hint">
          Sem pós-processamento nenhum: nada de motion blur, bloom ou TAA. O navegador comum trava o FPS na taxa do
          monitor; pra destravar, abra com <kbd>./iniciar.sh --sem-limite</kbd>.
        </p>
      </section>
      <section className="card">
        <h3>Som</h3>
        <label>
          Volume: <b>{Math.round(settings.volume * 100)}%</b>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => update({ volume: Number(e.target.value) })}
          />
        </label>
      </section>
    </div>
  );
}
