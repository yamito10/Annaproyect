import { useEffect, useRef, useState } from 'react';

// Modal flotante con entrada y salida animadas. Se cierra con Esc o clic fuera.
export default function Modal({ abierto, onCerrar, titulo, children, pie, ancho = 620 }) {
  const [visible, setVisible] = useState(abierto);
  const [saliendo, setSaliendo] = useState(false);
  const panel = useRef(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;

  useEffect(() => {
    if (abierto) {
      setVisible(true);
      setSaliendo(false);
    } else if (visible) {
      setSaliendo(true);
      const t = setTimeout(() => { setVisible(false); setSaliendo(false); }, 180);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!abierto) return undefined;
    const tecla = (e) => e.key === 'Escape' && cerrar.current();
    window.addEventListener('keydown', tecla);
    const t = setTimeout(() => (panel.current?.querySelector('[data-autofocus], .modal-cuerpo textarea, .modal-cuerpo input') || panel.current?.querySelector('button'))?.focus(), 60);
    return () => { window.removeEventListener('keydown', tecla); clearTimeout(t); };
  }, [abierto]);

  if (!visible) return null;
  return (
    <div className={`fondo ${saliendo ? 'sale' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo} ref={panel} style={{ maxWidth: ancho }}>
        <div className="modal-top">
          <h2>{titulo}</h2>
          <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="modal-cuerpo">{children}</div>
        {pie ? <div className="modal-pie">{pie}</div> : null}
      </div>
    </div>
  );
}
