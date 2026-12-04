import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { SCRIPTS, CAMPOS_SCRIPT, armarScript, sonOriginales } from '../lib/scripts.js';

const copia = (lista) => lista.map((s) => ({ ...s }));

// Modal para editar, agregar o quitar scripts sin tocar código.
export default function EditorScripts({ abierto, onCerrar, scripts, onGuardar, cliente }) {
  const [lista, setLista] = useState(() => copia(scripts));
  const [sel, setSel] = useState(scripts[0]?.id);
  const [confirmar, setConfirmar] = useState(null); // 'borrar' | 'restaurar' | null
  const texto = useRef(null);

  // Cada vez que se abre, parte de los scripts actuales
  useEffect(() => {
    if (abierto) {
      setLista(copia(scripts));
      setSel(scripts[0]?.id);
      setConfirmar(null);
    }
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const actual = lista.find((s) => s.id === sel) || lista[0];
  const cambiar = (campo, valor) => setLista((l) => l.map((s) => (s.id === actual.id ? { ...s, [campo]: valor } : s)));
  const vacios = lista.filter((s) => !s.nombre.trim() || !s.texto.trim());

  const agregar = () => {
    const nuevo = { id: `c${Date.now()}`, nombre: 'Nuevo script', texto: '' };
    setLista((l) => [...l, nuevo]);
    setSel(nuevo.id);
    setConfirmar(null);
    setTimeout(() => texto.current?.focus(), 50);
  };

  const borrar = () => {
    if (confirmar !== 'borrar') { setConfirmar('borrar'); return; }
    const resto = lista.filter((s) => s.id !== actual.id);
    setLista(resto);
    setSel(resto[0]?.id);
    setConfirmar(null);
  };

  const restaurar = () => {
    if (confirmar !== 'restaurar') { setConfirmar('restaurar'); return; }
    setLista(copia(SCRIPTS));
    setSel(SCRIPTS[0].id);
    setConfirmar(null);
  };

  const mover = (d) => {
    const i = lista.findIndex((s) => s.id === actual.id);
    const j = i + d;
    if (j < 0 || j >= lista.length) return;
    const l = [...lista];
    [l[i], l[j]] = [l[j], l[i]];
    setLista(l);
  };

  const insertarCampo = (k) => {
    const el = texto.current;
    const marca = `{${k}}`;
    if (!el) { cambiar('texto', actual.texto + marca); return; }
    const ini = el.selectionStart ?? actual.texto.length;
    const fin = el.selectionEnd ?? ini;
    cambiar('texto', actual.texto.slice(0, ini) + marca + actual.texto.slice(fin));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(ini + marca.length, ini + marca.length); });
  };

  const guardar = () => {
    if (vacios.length || !lista.length) return;
    onGuardar(lista.map((s) => ({ ...s, nombre: s.nombre.trim(), texto: s.texto.trim() })));
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Editar scripts"
      ancho={860}
      pie={<>
        <button type="button" className={`btn btn-suave ${confirmar === 'restaurar' ? 'btn-peligro' : ''}`} onClick={restaurar} disabled={sonOriginales(lista)}>
          {confirmar === 'restaurar' ? '¿Seguro? Restaurar originales' : 'Restaurar originales'}
        </button>
        <span className="espacio" />
        <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
        <button type="button" className="btn btn-azul" onClick={guardar} disabled={vacios.length > 0 || !lista.length}>Guardar scripts</button>
      </>}
    >
      <div className="editor">
        <div className="ed-lista" role="listbox" aria-label="Scripts">
          {lista.map((s) => (
            <button
              type="button"
              key={s.id}
              role="option"
              aria-selected={s.id === actual?.id}
              className={`ed-item ${!s.nombre.trim() || !s.texto.trim() ? 'ed-item-mal' : ''}`}
              onClick={() => { setSel(s.id); setConfirmar(null); }}
            >
              {s.nombre.trim() || 'Sin nombre'}
            </button>
          ))}
          <button type="button" className="btn ed-agregar" onClick={agregar}>+ Agregar script</button>
        </div>

        {actual ? (
          <div className="ed-form">
            <div className="campo">
              <label className="etq" htmlFor="ed-nombre">Nombre del botón</label>
              <input id="ed-nombre" value={actual.nombre} onChange={(e) => cambiar('nombre', e.target.value)} autoComplete="off" />
            </div>
            <div className="campo">
              <label className="etq" htmlFor="ed-texto">Texto del script</label>
              <textarea id="ed-texto" ref={texto} className="pegar ed-texto" rows={6} value={actual.texto}
                onChange={(e) => cambiar('texto', e.target.value)} placeholder="Cliente reporta…" />
            </div>
            <div>
              <p className="etq">Insertar dato del cliente</p>
              <div className="ed-campos">
                {CAMPOS_SCRIPT.map((c) => (
                  <button type="button" key={c.k} className="op" title={c.d} onClick={() => insertarCampo(c.k)}>{`{${c.k}}`}</button>
                ))}
              </div>
              <p className="fila-n">Se rellenan solos al copiar. Si el dato no está capturado, queda vacío.</p>
            </div>
            <div className="ed-vista">
              <p className="etq">Así se copiará con el cliente actual</p>
              <p>{armarScript(actual.texto, cliente) || 'Escribe el texto del script.'}</p>
            </div>
            <div className="ed-acciones">
              <button type="button" className="btn btn-suave" onClick={() => mover(-1)} disabled={lista[0]?.id === actual.id}>Subir</button>
              <button type="button" className="btn btn-suave" onClick={() => mover(1)} disabled={lista[lista.length - 1]?.id === actual.id}>Bajar</button>
              <span className="espacio" />
              <button type="button" className={`btn btn-suave ${confirmar === 'borrar' ? 'btn-peligro' : ''}`} onClick={borrar}>
                {confirmar === 'borrar' ? '¿Seguro? Eliminar' : 'Eliminar script'}
              </button>
            </div>
            {vacios.length ? <p className="ed-error">Cada script necesita nombre y texto para poder guardar.</p> : null}
          </div>
        ) : (
          <div className="ed-form"><p className="ayuda">No hay scripts. Agrega uno o restaura los originales.</p></div>
        )}
      </div>
    </Modal>
  );
}
