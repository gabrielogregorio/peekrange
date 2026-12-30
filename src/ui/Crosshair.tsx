import type { Crosshair as Cfg } from '../game/settings';

export function Crosshair({ cfg }: { cfg: Cfg }) {
  const { color, length, thickness, gap, dot, outline } = cfg;
  const shadow = outline ? '0 0 0 1px rgba(0,0,0,0.85)' : 'none';
  const bar = (style: React.CSSProperties) => (
    <div className="xh-bar" style={{ background: color, boxShadow: shadow, ...style }} />
  );
  const half = thickness / 2;

  return (
    <div className="crosshair">
      {length > 0 && (
        <>
          {bar({ width: length, height: thickness, left: gap, top: -half })}
          {bar({ width: length, height: thickness, left: -gap - length, top: -half })}
          {bar({ width: thickness, height: length, top: gap, left: -half })}
          {bar({ width: thickness, height: length, top: -gap - length, left: -half })}
        </>
      )}
      {dot && bar({ width: thickness, height: thickness, left: -half, top: -half })}
    </div>
  );
}
