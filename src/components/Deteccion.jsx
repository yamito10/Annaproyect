import Check from './Check.jsx';

// Una fila del diagnóstico: qué se detectó, con qué línea, y botones para corregirlo a mano.
export default function Deteccion({ titulo, valor, detalle, evidencia = [], estado, opciones, manual, onElegir }) {
  return (
    <div className={`det det-${estado}`}>
      <Check k={estado} firma={valor} />
      <div className="det-cuerpo">
        <p className="det-k">{titulo}</p>
        <p className="det-v">{valor || 'Sin detectar'}{manual ? <span className="det-man">ajustado a mano</span> : null}</p>
        {detalle ? <p className="det-d">{detalle}</p> : null}
        {evidencia.map((e) => (
          <code className="det-ev" key={e}>{e.replace(/\s{2,}/g, ' ')}</code>
        ))}
      </div>
      <div className="chips" role="group" aria-label={`Corregir ${titulo.toLowerCase()}`}>
        {opciones.map((o) => (
          <button
            type="button"
            key={o}
            className="chip"
            aria-pressed={valor === o}
            onClick={() => onElegir(manual && valor === o ? null : o)}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
