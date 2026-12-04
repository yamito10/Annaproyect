import Check from './Check.jsx';
import { RANGO } from '../lib/parser.js';

const MIN = -35;
const MAX = 0;
const pos = (v) => ((Math.min(MAX, Math.max(MIN, v)) - MIN) / (MAX - MIN)) * 100;
const menos = (v) => String(v).replace('-', '−');
const MARCAS = [-35, -30, -25, -20, -15, -10, -5, 0];

// Medidor óptico: escala de −35 a 0 dBm con la ventana válida (−27 a −7) marcada.
export default function Medidor({ d }) {
  const { rx, rxE } = d;
  const hay = rx != null;
  return (
    <div className={`med med-${rxE.k}`}>
      <div className="med-top">
        <Check k={rxE.k} firma={String(rx)} size={34} />
        <div>
          <p className="med-k">Potencia Rx de la ONT</p>
          <p className="med-v" aria-live="polite">
            {hay ? menos(rx.toFixed(2)) : '—'}
            <span className="med-u">dBm</span>
          </p>
        </div>
        <div className="med-estado">
          <strong>{rxE.t}</strong>
          <span>{rxE.s}</span>
        </div>
      </div>

      <div className="esc" role="img" aria-label={`Escala de ${MIN} a ${MAX} dBm. Rango válido de ${RANGO.min} a ${RANGO.max} dBm.${hay ? ` Lectura ${rx} dBm.` : ''}`}>
        <div className="esc-barra">
          <div className="esc-bajo" style={{ width: `${pos(RANGO.min)}%` }} />
          <div className="esc-ok" style={{ left: `${pos(RANGO.min)}%`, width: `${pos(RANGO.max) - pos(RANGO.min)}%` }} />
          <div className="esc-alto" style={{ left: `${pos(RANGO.max)}%` }} />
          {hay ? (
            <div className="aguja" style={{ left: `${pos(rx)}%` }}>
              <span>{menos(rx.toFixed(1))}</span>
            </div>
          ) : null}
        </div>
        <div className="esc-marcas">
          {MARCAS.map((m) => (
            <span key={m} className={m % 10 ? 'menor' : ''} style={{ left: `${pos(m)}%` }}>{menos(m)}</span>
          ))}
        </div>
        <div className="esc-limites">
          <span style={{ left: `${pos(RANGO.min)}%` }}>mín {menos(RANGO.min)}</span>
          <em style={{ left: `${(pos(RANGO.min) + pos(RANGO.max)) / 2}%` }}>rango válido</em>
          <span style={{ left: `${pos(RANGO.max)}%` }}>máx {menos(RANGO.max)}</span>
        </div>
      </div>

      <div className="med-pie">
        {d.olt != null ? <span>Rx en OLT: <b>{menos(d.olt.toFixed(2))} dBm</b></span> : null}
        {d.tx != null ? <span>Tx de la ONT: <b>{menos(d.tx.toFixed(2))} dBm</b></span> : null}
        {d.potFuente === 'info' ? <span>Tomada de la información técnica</span> : null}
        {d.rxNota ? <span>{d.rxNota}</span> : null}
      </div>
      {d.rxEv ? <code className="det-ev">{d.rxEv.replace(/\s{2,}/g, ' ')}</code> : null}
    </div>
  );
}
