import { useEffect, useRef, useState } from 'react';
import Check from './Check.jsx';

const reducido = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Botón que pega lo que hay en el portapapeles con un clic.
// Si el navegador no deja leer el portapapeles, muestra un recuadro para pegar con Ctrl+V.
export default function BotonPegar({ id, icono, k = 'none', etiqueta, detalle, texto, onPegar, onQuitar, autoFocus }) {
  const [n, setN] = useState(0); // cuenta los pegados para repetir la animación
  const [manual, setManual] = useState(false);
  const [error, setError] = useState('');
  const [ver, setVer] = useState(false);
  const caja = useRef(null);

  const animar = (cuadros, ms) => {
    if (!caja.current?.animate || reducido()) return;
    caja.current.animate(cuadros, { duration: ms, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  };

  // Pulso verde (o ámbar si no se reconoció el texto) cada vez que se pega
  useEffect(() => {
    if (!n) return;
    const c = k === 'ok' ? '22, 163, 74' : '217, 119, 6';
    animar([
      { transform: 'scale(1)', boxShadow: `0 0 0 0 rgba(${c}, .45)` },
      { transform: 'scale(1.025)', offset: 0.35 },
      { transform: 'scale(1)', boxShadow: `0 0 0 14px rgba(${c}, 0)` },
    ], 560);
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  const fallo = (msg) => {
    setError(msg);
    animar([
      { transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' },
      { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' },
    ], 380);
  };

  const aceptar = (t) => {
    if (!t || !t.trim()) { fallo('El portapapeles está vacío: copia primero el texto en la NCE.'); return; }
    setError('');
    setManual(false);
    setVer(false);
    setN((x) => x + 1);
    onPegar(t.replace(/\r\n?/g, '\n'));
  };

  const leer = async () => {
    if (!navigator.clipboard?.readText) {
      setManual(true);
      setError('Este navegador no deja pegar con un clic. Pega aquí con Ctrl+V.');
      return;
    }
    try {
      aceptar(await navigator.clipboard.readText());
    } catch {
      setManual(true);
      setError('El navegador no dio permiso para leer el portapapeles. Pega aquí con Ctrl+V.');
    }
  };

  // Ctrl+V con el botón seleccionado, o en el recuadro de respaldo
  const alPegar = (e) => {
    const t = e.clipboardData?.getData('text');
    if (t == null) return;
    e.preventDefault();
    aceptar(t);
  };

  return (
    <div className={`pegado pegado-${k}`} ref={caja} onPaste={alPegar}>
      <button type="button" id={id} className="pegado-btn" onClick={leer} data-autofocus={autoFocus ? '' : undefined}>
        {n ? <span key={n} className="pegado-brillo" aria-hidden="true" /> : null}
        <span className="pegado-ico" aria-hidden="true">
          {k === 'none' ? <svg viewBox="0 0 24 24">{icono}</svg> : <Check k={k} firma={String(n)} size={30} />}
        </span>
        <span className="pegado-txt">
          <strong>{etiqueta}</strong>
          <small>{detalle}</small>
        </span>
      </button>

      {texto ? (
        <div className="pegado-acc">
          <button type="button" className="enlace" onClick={() => setVer((v) => !v)}>{ver ? 'Ocultar texto' : 'Ver texto'}</button>
          <button type="button" className="enlace" onClick={() => { setVer(false); onQuitar(); }}>Quitar</button>
        </div>
      ) : null}

      {error ? <p className="pegado-err" role="alert">{error}</p> : null}
      {manual ? (
        <textarea className="pegar" rows={3} autoFocus spellCheck={false} placeholder="Pega aquí con Ctrl+V" aria-label="Pegar texto" value="" onChange={() => {}} />
      ) : null}
      {ver && texto ? <pre className="pegado-pre">{texto}</pre> : null}
    </div>
  );
}
