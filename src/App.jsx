import { useMemo, useState, useRef, useEffect } from 'react';
import Captura from './components/Captura.jsx';
import Deteccion from './components/Deteccion.jsx';
import Medidor from './components/Medidor.jsx';
import Check from './components/Check.jsx';
import { analizar } from './lib/parser.js';
import { SITUACIONES, generarReporte } from './lib/plantillas.js';
import { EJEMPLO_INFO, EJEMPLO_POTENCIA } from './lib/ejemplo.js';

const ICONOS = {
  sin: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.6 2.6 2.6 13.4 0 16M12 4c-2.6 2.6-2.6 13.4 0 16" /><path className="corte" d="M4.5 4.5l15 15" /></>,
  lenta: <><path d="M4 16.5a8 8 0 1 1 16 0" /><path d="M12 16.5L8 12" /><circle cx="12" cy="16.5" r="1.2" /></>,
  inter: <path d="M2.5 12h4l2-5 3 10 3-8 2 3h5" />,
  masiva: <><circle cx="12" cy="10" r="1.8" /><path d="M12 12v8M8.5 20h7M8 6a5.6 5.6 0 0 0 0 8M16 6a5.6 5.6 0 0 1 0 8M5.2 3.4a9.4 9.4 0 0 0 0 13.2M18.8 3.4a9.4 9.4 0 0 1 0 13.2" /></>,
};

const horaLocal = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export default function App() {
  const [info, setInfo] = useState(EJEMPLO_INFO);
  const [pot, setPot] = useState(EJEMPLO_POTENCIA);
  const [esEjemplo, setEsEjemplo] = useState(true);
  const [cuenta, setCuenta] = useState('');
  const [ov, setOv] = useState({ modo: null, ip: null });
  const [sit, setSit] = useState(null);
  const [masiva, setMasiva] = useState({ zona: '', afectados: '', hora: '' });
  const [texto, setTexto] = useState('');
  const [editado, setEditado] = useState(false);
  const [copiado, setCopiado] = useState(0);
  const salida = useRef(null);

  const auto = useMemo(() => analizar(info, pot), [info, pot]);

  // Aplica las correcciones manuales sobre lo detectado
  const d = useMemo(() => {
    const r = { ...auto };
    if (ov.modo) r.modo = ov.modo;
    if (ov.ip) {
      r.ipTipo = ov.ip;
      if (!r.ip && ov.ip !== 'Nateada') r.ipDet = '';
    }
    return r;
  }, [auto, ov]);

  const estadoModo = !d.modo ? 'none' : d.modo === 'Revisar' ? 'warn' : 'ok';
  const estadoIP = d.ipTipo ? 'ok' : d.ipDet ? 'warn' : 'none';

  const generado = useMemo(
    () => generarReporte(sit || 'resumen', d, { cuenta, ...masiva }),
    [sit, d, cuenta, masiva],
  );

  // El texto del reporte se regenera solo, salvo que se haya editado a mano
  useEffect(() => {
    if (!editado) setTexto(generado);
  }, [generado, editado]);

  const nuevoCaso = () => {
    setOv({ modo: null, ip: null });
    setEditado(false);
    setEsEjemplo(false);
  };

  // Si el ejemplo sigue cargado, lo que se pegue reemplaza el ejemplo completo
  const pegar = (setter) => (e) => {
    if (esEjemplo) {
      e.preventDefault();
      setInfo(''); setPot('');
      setter(e.clipboardData.getData('text'));
    }
    nuevoCaso();
  };

  const cambiarInfo = (v) => { setInfo(v); if (esEjemplo) setEsEjemplo(false); };
  const cambiarPot = (v) => { setPot(v); if (esEjemplo) setEsEjemplo(false); };

  const limpiar = () => {
    setInfo(''); setPot(''); setCuenta(''); setSit(null);
    setMasiva({ zona: '', afectados: '', hora: '' });
    nuevoCaso();
  };

  const cargarEjemplo = () => {
    setInfo(EJEMPLO_INFO); setPot(EJEMPLO_POTENCIA); setOv({ modo: null, ip: null });
    setEditado(false); setEsEjemplo(true);
  };

  const elegirSituacion = (id) => {
    const nueva = sit === id ? null : id;
    setSit(nueva);
    setEditado(false);
    if (nueva === 'masiva' && !masiva.hora) setMasiva((m) => ({ ...m, hora: horaLocal() }));
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      salida.current?.select();
      document.execCommand('copy');
    }
    setCopiado((n) => n + 1);
  };

  useEffect(() => {
    if (!copiado) return undefined;
    const t = setTimeout(() => setCopiado(0), 2200);
    return () => clearTimeout(t);
  }, [copiado]);

  const datos = [
    ['SN', d.sn],
    ['Equipo', d.modelo],
    ['Estado', d.estado && d.estadoCrudo && d.estado !== d.estadoCrudo ? `${d.estado} (${d.estadoCrudo})` : d.estado],
    ['Última caída', d.causa],
    ['Hora de caída', d.caida],
    ['Descripción', d.desc],
    ['VLAN', d.vlan],
    ['IP WAN', d.ip],
    ['Asignación', d.acceso],
  ].filter(([, v]) => v);

  return (
    <>
      <header className="top band">
        <div className="ancho top-in">
          <div>
            <h1>Diagnóstico ONT</h1>
            <p>Pega la información técnica y la potencia. Revisa lo detectado, elige la situación y copia el texto al reporte.</p>
          </div>
          <div className="top-acc">
            <button type="button" className="btn-claro" onClick={cargarEjemplo}>Cargar ejemplo</button>
            <button type="button" className="btn-claro" onClick={limpiar}>Nuevo cliente</button>
          </div>
        </div>
      </header>

      <main className="band">
        <div className="ancho rejilla">
          <section className="entradas" aria-label="Captura">
            {esEjemplo ? <p className="aviso">Hay un caso de ejemplo cargado. Pulsa “Nuevo cliente” para empezar con recuadros vacíos.</p> : null}
            <Captura
              id="info"
              titulo="Información técnica cruda"
              ayuda="Salida de la OLT o de la ONT: display ont info, wan-info, show gpon onu detail-info…"
              placeholder={'Ejemplo:\n  Run state        : online\n  Connection type  : IP routed\n  IPv4 access type : PPPoE\n  IPv4 address     : 100.72.18.45'}
              valor={info}
              onChange={cambiarInfo}
              onPaste={pegar(setInfo)}
              filas={14}
            />
            <Captura
              id="potencia"
              titulo="Potencia de la ONT"
              ayuda="Pega la salida de optical-info o escribe solo el valor, por ejemplo −19.52"
              placeholder="Rx optical power(dBm) : -19.52"
              valor={pot}
              onChange={cambiarPot}
              onPaste={pegar(setPot)}
              filas={4}
            />
            <div className="campo">
              <label htmlFor="cuenta">Cuenta o cliente</label>
              <input id="cuenta" value={cuenta} onChange={(e) => setCuenta(e.target.value)} placeholder={d.desc || 'Número de cuenta'} autoComplete="off" />
            </div>
          </section>

          <section className="resultados" aria-label="Diagnóstico">
            <Medidor d={d} />
            <Deteccion
              titulo="Modo de la ONT"
              valor={d.modo === 'Revisar' ? 'Revisar' : d.modo}
              detalle={d.modo === 'Revisar' ? 'Hay señales de router y de bridge: confirma con el botón correcto.' : ''}
              evidencia={!ov.modo && d.modoEv ? [d.modoEv] : []}
              estado={estadoModo}
              opciones={['Router', 'Bridge']}
              manual={!!ov.modo}
              onElegir={(v) => setOv((o) => ({ ...o, modo: v }))}
            />
            <Deteccion
              titulo="Tipo de IP"
              valor={d.ipTipo}
              detalle={[d.ip, d.ipDet].filter(Boolean).join(' · ')}
              evidencia={ov.ip ? [] : d.ipEvidencia}
              estado={estadoIP}
              opciones={['Nateada', 'Dinámica', 'Fija']}
              manual={!!ov.ip}
              onElegir={(v) => setOv((o) => ({ ...o, ip: v }))}
            />
            <div className="datos">
              <p className="det-k">Datos encontrados</p>
              {datos.length ? (
                <dl>
                  {datos.map(([k, v]) => (
                    <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
              ) : (
                <p className="vacio">Aún no hay datos. Pega la salida de la OLT o de la ONT en el recuadro de información técnica.</p>
              )}
            </div>
          </section>
        </div>
      </main>

      <section className="band sit" aria-labelledby="sit-t">
        <div className="ancho">
          <h2 id="sit-t">Situación del cliente</h2>
          <div className="sit-botones">
            {SITUACIONES.map((s) => (
              <button
                type="button"
                key={s.id}
                className={`sit-b sit-${s.id}`}
                aria-pressed={sit === s.id}
                onClick={() => elegirSituacion(s.id)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">{ICONOS[s.id]}</svg>
                <span>{s.nombre}</span>
                {sit === s.id ? <Check k="ok" size={22} /> : null}
              </button>
            ))}
          </div>

          {sit === 'masiva' ? (
            <div className="masiva">
              <div className="campo">
                <label htmlFor="zona">Zona, OLT o puerto</label>
                <input id="zona" value={masiva.zona} onChange={(e) => setMasiva({ ...masiva, zona: e.target.value })} placeholder="OLT Norte 0/1/3" />
              </div>
              <div className="campo">
                <label htmlFor="afectados">Clientes afectados</label>
                <input id="afectados" inputMode="numeric" value={masiva.afectados} onChange={(e) => setMasiva({ ...masiva, afectados: e.target.value })} placeholder="48" />
              </div>
              <div className="campo">
                <label htmlFor="hora">Inicio</label>
                <input id="hora" type="time" value={masiva.hora} onChange={(e) => setMasiva({ ...masiva, hora: e.target.value })} />
              </div>
            </div>
          ) : null}

          <div className="reporte">
            <div className="rep-top">
              <label htmlFor="salida">{sit ? `Texto para el reporte: ${SITUACIONES.find((s) => s.id === sit).nombre}` : 'Resumen técnico (elige una situación para el reporte)'}</label>
              {editado ? (
                <button type="button" className="mini" onClick={() => setEditado(false)}>Regenerar</button>
              ) : null}
            </div>
            <textarea
              id="salida"
              ref={salida}
              rows={Math.max(8, texto.split('\n').length + 1)}
              value={texto}
              spellCheck={false}
              onChange={(e) => { setTexto(e.target.value); setEditado(true); }}
            />
            <div className="rep-pie">
              <p>{editado ? 'Editado a mano: ya no se actualiza solo.' : 'Se actualiza con cada cambio. Puedes editarlo antes de copiar.'}</p>
              <button type="button" className={`copiar ${copiado ? 'hecho' : ''}`} onClick={copiar} disabled={!texto.trim()}>
                {copiado ? <Check k="ok" firma={String(copiado)} size={22} /> : null}
                <span>{copiado ? 'Copiado' : 'Copiar texto'}</span>
              </button>
            </div>
            <p className="nota">Plantillas provisionales; se reemplazan con el script oficial.</p>
          </div>
        </div>
      </section>
    </>
  );
}
