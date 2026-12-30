import { useState } from 'react';
import { activePreset, DEFAULT_SETTINGS, type SensPreset, type Settings } from '../game/settings';
import { allGames, cmPer360, convertSens, roundSens, yawFromMeasurement, yawOf } from '../game/sens';

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}

export function SensPanel({ settings, update }: Props) {
  const active = activePreset(settings);
  const games = allGames(settings.customGames);
  const [game, setGame] = useState(active.game);
  const [sens, setSens] = useState(String(active.sens));
  const [dpi, setDpi] = useState(String(active.dpi));
  const [targetDpi, setTargetDpi] = useState(String(active.dpi));
  const [name, setName] = useState('');
  const [newName, setNewName] = useState('');
  const [newBy, setNewBy] = useState<'cm' | 'yaw'>('cm');
  const [newSens, setNewSens] = useState('');
  const [newDpi, setNewDpi] = useState(String(active.dpi));
  const [newValue, setNewValue] = useState('');

  const srcYaw = yawOf(game, settings.customGames);
  const s = Number(sens.replace(',', '.'));
  const d = Number(dpi);
  const td = Number(targetDpi);
  const valid = srcYaw !== null && s > 0 && d > 0 && td > 0;
  const cm = valid ? cmPer360(s, d, srcYaw) : 0;

  const savePreset = (presetGame: string, presetSens: number, presetDpi: number) => {
    const gameName = games.find((g) => g.id === presetGame)?.name ?? presetGame;
    const preset: SensPreset = {
      id: `p${Date.now().toString(36)}`,
      name: name.trim() || `${gameName} ${presetSens} @ ${presetDpi}`,
      game: presetGame,
      sens: presetSens,
      dpi: presetDpi,
    };
    update({ presets: [...settings.presets, preset], activePresetId: preset.id });
    setName('');
  };

  const removePreset = (id: string) => {
    if (settings.presets.length <= 1) {
      return;
    }
    const presets = settings.presets.filter((p) => p.id !== id);
    update({ presets, activePresetId: id === settings.activePresetId ? presets[0].id : settings.activePresetId });
  };

  const num = (v: string) => Number(v.replace(',', '.'));
  const newYaw = newBy === 'yaw' ? num(newValue) : yawFromMeasurement(num(newSens), num(newDpi), num(newValue));
  const newOk = newName.trim() !== '' && num(newSens) > 0 && num(newDpi) > 0 && Number.isFinite(newYaw) && newYaw > 0;

  /** cadastra o jogo e já deixa a sens dele como preset ativo */
  const addGame = () => {
    if (!newOk) {
      return;
    }
    const stamp = Date.now().toString(36);
    const title = newName.trim();
    const added = { id: `g${stamp}`, name: title, yaw: newYaw };
    const preset: SensPreset = {
      id: `p${stamp}`,
      name: `${title} ${num(newSens)} @ ${num(newDpi)}`,
      game: added.id,
      sens: num(newSens),
      dpi: num(newDpi),
    };
    update({
      customGames: [...settings.customGames, added],
      presets: [...settings.presets, preset],
      activePresetId: preset.id,
    });
    setNewName('');
    setNewValue('');
  };

  /** apaga o jogo e os presets que dependem dele; o último preset nunca some */
  const removeGame = (id: string) => {
    const presets = settings.presets.filter((p) => p.game !== id);
    if (presets.length === 0) {
      presets.push(...DEFAULT_SETTINGS.presets);
    }
    const keep = presets.some((p) => p.id === settings.activePresetId);
    update({
      customGames: settings.customGames.filter((g) => g.id !== id),
      presets,
      activePresetId: keep ? settings.activePresetId : presets[0].id,
    });
    if (game === id) {
      setGame(presets[0].game);
    }
  };

  const activeYaw = yawOf(active.game, settings.customGames);

  return (
    <div className="panel-grid">
      <section className="card">
        <h3>Presets salvos</h3>
        <p className="hint">
          O treino usa a mesma distância de mouse do preset ativo: girar 360° aqui custa os mesmos cm que no jogo
          dele.
        </p>
        <ul className="presets">
          {settings.presets.map((p) => {
            const y = yawOf(p.game, settings.customGames);

            return (
              <li key={p.id} className={p.id === settings.activePresetId ? 'on' : ''}>
                <button className="pick" onClick={() => update({ activePresetId: p.id })} disabled={y === null}>
                  <b>{p.name}</b>
                  <span>
                    {games.find((g) => g.id === p.game)?.name} · {p.sens} · {p.dpi} DPI
                    {y !== null ? ` · ${cmPer360(p.sens, p.dpi, y).toFixed(1)} cm/360` : ' · jogo apagado'}
                  </span>
                </button>
                <button className="del" onClick={() => removePreset(p.id)} title="apagar">
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
        {activeYaw !== null && (
          <p className="hint">
            Ativo: <b>{cmPer360(active.sens, active.dpi, activeYaw).toFixed(2)} cm/360</b>, eDPI{' '}
            {Math.round(active.sens * active.dpi * 100) / 100}.
          </p>
        )}
      </section>

      <section className="card wide">
        <h3>Conversor de sensibilidade</h3>
        <div className="row">
          <label>
            Jogo de origem
            <select value={game} onChange={(e) => setGame(e.target.value)}>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sens
            <input value={sens} onChange={(e) => setSens(e.target.value)} inputMode="decimal" />
          </label>
          <label>
            DPI
            <input value={dpi} onChange={(e) => setDpi(e.target.value)} inputMode="numeric" />
          </label>
          <label>
            DPI de destino
            <input value={targetDpi} onChange={(e) => setTargetDpi(e.target.value)} inputMode="numeric" />
          </label>
        </div>
        {srcYaw === null && <p className="warn">Esse jogo não está mais cadastrado. Escolha outro ou cadastre de novo abaixo.</p>}
        {valid && (
          <>
            <p className="hint">
              <b>{cm.toFixed(2)} cm</b> pra uma volta de 360° · eDPI {Math.round(s * d * 100) / 100}
            </p>
            <table className="conv">
              <thead>
                <tr>
                  <th>Jogo</th>
                  <th>Sens @ {td} DPI</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {games.map((g) => {
                  const out = roundSens(convertSens(s, srcYaw, d, g.yaw, td));

                  return (
                    <tr key={g.id} className={g.id === game ? 'src' : ''}>
                      <td>
                        {g.name}
                        {g.note && <small>{g.note}</small>}
                      </td>
                      <td className="num">{out}</td>
                      <td>
                        <button className="mini" onClick={() => savePreset(g.id, out, td)}>
                          salvar preset
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <label className="inline">
              Nome do preset (opcional)
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: mouse de casa" />
            </label>
          </>
        )}
      </section>

      <section className="card">
        <h3>Adicionar qualquer jogo</h3>
        <p className="hint">
          O jogo não está na lista? Cadastre com a sua sens dele. Se não souber o yaw, use os cm por 360°: no jogo,
          gire exatamente uma volta e meça quantos cm o mouse andou.
        </p>
        <div className="seg">
          <button className={newBy === 'cm' ? 'on' : ''} onClick={() => setNewBy('cm')}>
            Sei os cm por 360°
          </button>
          <button className={newBy === 'yaw' ? 'on' : ''} onClick={() => setNewBy('yaw')}>
            Sei o yaw
          </button>
        </div>
        <div className="row">
          <label>
            Nome do jogo
            <input value={newName} onChange={(e) => setNewName(e.target.value)} />
          </label>
          <label>
            Sens no jogo
            <input value={newSens} onChange={(e) => setNewSens(e.target.value)} inputMode="decimal" />
          </label>
          <label>
            DPI
            <input value={newDpi} onChange={(e) => setNewDpi(e.target.value)} inputMode="numeric" />
          </label>
          <label>
            {newBy === 'cm' ? 'cm por 360°' : 'Yaw (°/contagem)'}
            <input value={newValue} onChange={(e) => setNewValue(e.target.value)} inputMode="decimal" />
          </label>
        </div>
        <button className="btn" onClick={addGame} disabled={!newOk}>
          Adicionar jogo e usar
        </button>
        {settings.customGames.length > 0 && (
          <ul className="presets">
            {settings.customGames.map((g) => (
              <li key={g.id}>
                <span className="pick">
                  <b>{g.name}</b>
                  <span>yaw {g.yaw.toPrecision(4)}</span>
                </span>
                <button className="del" onClick={() => removeGame(g.id)} title="apagar jogo e presets dele">
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h3>Conferir no treino (teste 360)</h3>
        <p className="hint">
          Dentro do jogo aperte <kbd>T</kbd> e arraste o mouse os cm do cm/360 do preset. O contador deve chegar em
          360°. Se não chegar, o navegador está escalando o movimento: ajuste o fator.
        </p>
        <div className="row">
          <label>
            Fator do navegador
            <input
              type="number"
              step="0.01"
              value={settings.browserFactor}
              onChange={(e) => update({ browserFactor: Number(e.target.value) || 1 })}
            />
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.rawInput} onChange={(e) => update({ rawInput: e.target.checked })} />
            Raw input (sem aceleração do sistema)
          </label>
        </div>
      </section>
    </div>
  );
}
