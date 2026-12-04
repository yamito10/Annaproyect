import { useEffect, useMemo, useState } from 'react';
import Modal from './components/Modal.jsx';
import Check from './components/Check.jsx';
import { analizarPerfiles, leerPotencia, estadoPotencia, RANGO } from './lib/perfil.js';
import { SCRIPTS, armarScript, faltantes } from './lib/scripts.js';

const VACIO = { sn: '', modo: '', ip: '', vlan: '', potencia: null };
const BORRADOR = { texto: '', potencia: '', sn: null, modo: null, ip: null };

const ICONOS = {
  sin: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.6 2.6 2.6 13.4 0 16M12 4c-2.6 2.6-2.6 13.4 0 16" /><path d="M5 5l14 14" /></>,
  lenta: <><path d="M4 16.5a8 8 0 1 1 16 0" /><path d="M12 16.5L8.5 12" /></>,
  inter: <path d="M2.5 12h4l2-5 3 10 3-8 2 3h5" />,
  fo_no: <><path d="M4 11.5L12 5l8 6.5V20H4z" strokeDasharray="2.6 2.4" /><path d="M3 21L21 3" /></>,
  fo_si: <><path d="M4 11.5L12 5l8 6.5V20H4z" /><circle className="led" cx="12" cy="14.5" r="2.2" /></>,
  masiva: <><circle cx="12" cy="11" r="1.8" /><path d="M12 13v7M8 6.5a6 6 0 0 0 0 9M16 6.5a6 6 0 0 1 0 9M5 4a9.8 9.8 0 0 0 0 14M19 4a9.8 9.8 0 0 1 0 14" /></>,
};

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const t = document.createElement('textarea');
    t.value = texto;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
}

export default function App() {
  const [cliente, setCliente] = useState(VACIO);
  const [modal, setModal] = useState(null); // 'datos' | 'guia' | null
  const [b, setB] = useState(BORRADOR);
  const [aviso, setAviso] = useState(null);
  const [copiado, setCopiado] = useState(null);

  const det = useMemo(() => analizarPerfiles(b.texto), [b.texto]);
  const efectivo = {
    sn: b.sn ?? det.sn,
    modo: b.modo ?? det.modo,
    ip: b.ip ?? det.ip,
  };
  const pot = leerPotencia(b.potencia);
  const estPot = estadoPotencia(pot);

  const abrirDatos = () => {
    setB({
      ...BORRADOR,
      texto: cliente.texto || '',
      potencia: cliente.potencia == null ? '' : String(cliente.potencia),
      sn: cliente.snManual ? cliente.sn : null,
      modo: cliente.modoManual ? cliente.modo : null,
      ip: cliente.ipManual ? cliente.ip : null,
    });
    setModal('datos');
  };

  const guardar = () => {
    setCliente({
      texto: b.texto,
      sn: efectivo.sn.trim().toUpperCase(),
      modo: efectivo.modo,
      ip: efectivo.ip,
      vlan: det.vlan,
      modelo: det.modelo,
      potencia: pot,
      snManual: b.sn != null,
      modoManual: b.modo != null,
      ipManual: b.ip != null,
    });
    setModal(null);
    mostrarAviso('ok', 'Datos guardados', 'Ya puedes copiar los scripts.');
  };

  const nuevoCliente = () => {
    setCliente(VACIO);
    setB(BORRADOR);
    mostrarAviso('ok', 'Listo para un nuevo cliente', '');
  };

  function mostrarAviso(k, titulo, texto, nota = '') {
    setAviso({ k, titulo, texto, nota, id: Date.now() });
  }

  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), aviso.texto.length > 60 ? 5500 : 3200);
    return () => clearTimeout(t);
  }, [aviso]);

  useEffect(() => {
    if (!copiado) return undefined;
    const t = setTimeout(() => setCopiado(null), 1800);
    return () => clearTimeout(t);
  }, [copiado]);

  const usarScript = async (s) => {
    // Siempre se copia; si falta algún dato solo se avisa cuál quedó vacío
    const falta = faltantes(s.texto, cliente);
    const texto = armarScript(s.texto, cliente);
    await copiarTexto(texto);
    setCopiado(s.id);
    mostrarAviso('ok', `${s.nombre}: copiado`, texto, falta.length ? `Sin capturar: ${falta.join(', ')}` : '');
  };

  const fichas = [
    { k: 'SN de la ONT', v: cliente.sn, sub: cliente.modelo, est: cliente.sn ? 'ok' : 'none', mono: true },
    { k: 'Modo', v: cliente.modo, est: cliente.modo ? 'ok' : 'none' },
    { k: 'Tipo de IP', v: cliente.ip ? `IP ${cliente.ip}` : '', sub: cliente.vlan ? `VLAN ${cliente.vlan}` : '', est: cliente.ip ? 'ok' : 'none' },
    {
      k: 'Potencia',
      v: cliente.potencia == null ? '' : `${cliente.potencia} dBm`,
      sub: cliente.potencia == null ? '' : estadoPotencia(cliente.potencia) === 'ok' ? 'Dentro de rango' : 'Fuera de rango',
      est: estadoPotencia(cliente.potencia),
    },
  ];
  const hayDatos = fichas.some((f) => f.v);

  return (
    <div className="pagina">
      <header className="cabecera">
        <div className="marca">
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="3" /><circle cx="7.5" cy="12" r="1.2" /><circle cx="11.5" cy="12" r="1.2" /><path d="M15 12h3" /></svg>
          </span>
          <div>
            <h1>Asistente ONT</h1>
            <p>Captura los datos de la ONT y copia el script del reporte.</p>
          </div>
        </div>
        <button type="button" className="btn" onClick={() => setModal('guia')}>Guía rápida</button>
      </header>

      <section className="tarjeta cliente" aria-labelledby="t-cliente">
        <div className="tarjeta-top">
          <h2 id="t-cliente">Cliente en atención</h2>
          <div className="acciones">
            {hayDatos ? <button type="button" className="btn" onClick={nuevoCliente}>Nuevo cliente</button> : null}
            <button type="button" className="btn btn-azul" onClick={abrirDatos}>
              {hayDatos ? 'Editar datos' : 'Pegar perfiles de la ONT'}
            </button>
          </div>
        </div>
        <div className="fichas">
          {fichas.map((f) => (
            <div className={`ficha ficha-${f.est}`} key={f.k}>
              <Check k={f.est} firma={f.v} size={26} />
              <div>
                <p className="ficha-k">{f.k}</p>
                <p className={`ficha-v ${f.mono && f.v ? 'mono' : ''}`}>{f.v || 'Sin capturar'}</p>
                {f.sub ? <p className="ficha-s">{f.sub}</p> : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="scripts" aria-labelledby="t-scripts">
        <h2 id="t-scripts">Scripts</h2>
        <p className="ayuda">Un clic copia el script con los datos capturados. Después solo pégalo en la herramienta de reportes.</p>
        <div className="botones">
          {SCRIPTS.map((s) => (
            <button
              type="button"
              key={s.id}
              className={`script ${copiado === s.id ? 'copiado' : ''}`}
              onClick={() => usarScript(s)}
            >
              <span className="script-ico" aria-hidden="true">
                {copiado === s.id ? <Check k="ok" firma={s.id} size={30} /> : <svg viewBox="0 0 24 24">{ICONOS[s.id]}</svg>}
              </span>
              <span className="script-txt">
                <strong>{s.nombre}</strong>
                <small>{copiado === s.id ? 'Copiado al portapapeles' : 'Clic para copiar'}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <Modal
        abierto={modal === 'datos'}
        onCerrar={() => setModal(null)}
        titulo="Datos de la ONT"
        pie={<>
          <button type="button" className="btn" onClick={() => setModal(null)}>Cancelar</button>
          <button type="button" className="btn btn-azul" onClick={guardar}>Guardar datos</button>
        </>}
      >
        <label className="etq" htmlFor="perfiles">Perfiles de la ONT</label>
        <textarea
          id="perfiles"
          className="pegar"
          rows={6}
          spellCheck={false}
          placeholder={"Pega aquí la tabla Name / Value de la NCE\n\nService Profile:  ...\nLine Profile:  ...\nONU General VAS Profile:  ...\nSN:  ..."}
          value={b.texto}
          onChange={(e) => setB({ ...b, texto: e.target.value, sn: null, modo: null, ip: null })}
        />

        {det.nce ? (
          <div className="leido">
            {det.modelo ? <span>Equipo <b>{det.modelo}</b></span> : null}
            {det.puerto ? <span>F/S/P/ONU <b>{det.puerto}</b></span> : null}
            {det.cuenta ? <span>Cuenta <b>{det.cuenta}</b></span> : null}
            {det.estado ? <span className={/online/i.test(det.estado) ? 'on' : /offline/i.test(det.estado) ? 'off' : ''}>Estado <b>{det.estado}</b></span> : null}
          </div>
        ) : null}

        <div className="lectura">
          <div className="fila">
            <span className="fila-k">Modo</span>
            <div className="opciones">
              {['Router', 'Bridge'].map((o) => (
                <button type="button" key={o} className="op" aria-pressed={efectivo.modo === o} onClick={() => setB({ ...b, modo: o })}>
                  {efectivo.modo === o ? <Check k="ok" firma={o} size={18} /> : null}{o}
                </button>
              ))}
            </div>
            <span className="fila-n">{b.modo ? 'Elegido a mano' : det.nce ? det.modoEv : det.modo ? `Detectado por ${det.modo === 'Router' ? '3D' : '2S'}` : det.modoEv || 'Busca 3D o 2S en el perfil'}</span>
          </div>

          <div className="fila">
            <span className="fila-k">IP</span>
            <div className="opciones">
              {['NAT', 'Dinámica', 'Fija'].map((o) => (
                <button type="button" key={o} className="op" aria-pressed={efectivo.ip === o} onClick={() => setB({ ...b, ip: o })}>
                  {efectivo.ip === o ? <Check k="ok" firma={o} size={18} /> : null}{o}
                </button>
              ))}
            </div>
            <span className="fila-n">
              {b.ip ? 'Elegido a mano' : det.vlan ? `VLAN ID ${det.vlan} termina en ${det.vlan.slice(-1)}` : det.vlans.length ? 'La VLAN de internet no termina en 2, 5 o 4: elige a mano' : 'Pega también Service Port Info para leer la VLAN ID'}
            </span>
          </div>
          {det.vlans.length > 1 || (det.vlans.length && !det.vlan) ? (
            <p className="vlans">VLAN ID: {det.vlans.map((v) => `${v.vlan}${v.servicio ? ` ${v.servicio}` : ''}${v.vlan === det.vlan ? ' ✓' : ''}`).join(' · ')}</p>
          ) : null}
        </div>

        <div className="pequenos">
          <div className="campo">
            <label className="etq" htmlFor="sn">SN de la ONT</label>
            <input id="sn" value={efectivo.sn} placeholder="HWTC1A2B3C4D" autoComplete="off" spellCheck={false}
              onChange={(e) => setB({ ...b, sn: e.target.value })} />
          </div>
          <div className="campo">
            <label className="etq" htmlFor="pot">Potencia de la ONT</label>
            <div className={`potencia pot-${estPot}`}>
              <input id="pot" inputMode="decimal" value={b.potencia} placeholder="-23" autoComplete="off"
                onChange={(e) => setB({ ...b, potencia: e.target.value })} />
              <span className="unidad">dBm</span>
              <Check k={estPot} size={28} />
            </div>
            <p className={`pot-msg pot-msg-${estPot}`} aria-live="polite">
              {estPot === 'ok' ? 'Dentro de rango' : estPot === 'bad' ? `Fuera de rango (${RANGO.min} a ${RANGO.max} dBm)` : `Rango válido: ${RANGO.min} a ${RANGO.max} dBm`}
            </p>
          </div>
        </div>
      </Modal>

      <Modal abierto={modal === 'guia'} onCerrar={() => setModal(null)} titulo="Guía rápida" ancho={520}>
        <table className="guia">
          <tbody>
            <tr><th>3D en el perfil</th><td>Modo Router</td></tr>
            <tr><th>2S en el perfil</th><td>Modo Bridge</td></tr>
            <tr><th>VLAN ID termina en 2</th><td>IP NAT</td></tr>
            <tr><th>VLAN ID termina en 5</th><td>IP dinámica</td></tr>
            <tr><th>VLAN ID termina en 4</th><td>IP fija</td></tr>
            <tr><th>Potencia de la ONT</th><td>Válida de −27 a −7 dBm</td></tr>
          </tbody>
        </table>
        <p className="ayuda">El 3D / 2S se lee en ONU General VAS Profile (ONU Details). La VLAN ID se lee en Service Port Info, en la fila HSI (internet); la de VOIP no cuenta. Si algo no se detecta, elígelo a mano en el modal de datos.</p>
      </Modal>

      {aviso ? (
        <div key={aviso.id} className={`toast toast-${aviso.k}`} role="status">
          <Check k={aviso.k} firma={String(aviso.id)} size={26} />
          <div>
            <strong>{aviso.titulo}</strong>
            {aviso.texto ? <p>{aviso.texto}</p> : null}
            {aviso.nota ? <p className="toast-nota">{aviso.nota}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
