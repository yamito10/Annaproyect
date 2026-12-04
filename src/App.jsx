import { useEffect, useMemo, useState } from 'react';
import Modal from './components/Modal.jsx';
import Check from './components/Check.jsx';
import EditorScripts from './components/EditorScripts.jsx';
import { analizarPerfiles, leerPotencia, estadoPotencia, leerRxDeTexto, RANGO, esLineaNat8 } from './lib/perfil.js';
import { armarScript, faltantes, cargarScripts, guardarScripts } from './lib/scripts.js';

const VACIO = { sn: '', modo: '', ip: '', vlan: '', potencia: null };
// potencia: null = automática (leída del texto pegado); texto = escrita a mano
const BORRADOR = { texto: '', potencia: null, sn: null, modo: null, ip: null };

const almacen = (() => {
  try { return window.localStorage; } catch { return undefined; }
})();

const ICONOS = {
  sin: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.6 2.6 2.6 13.4 0 16M12 4c-2.6 2.6-2.6 13.4 0 16" /><path d="M5 5l14 14" /></>,
  lenta: <><path d="M4 16.5a8 8 0 1 1 16 0" /><path d="M12 16.5L8.5 12" /></>,
  inter: <path d="M2.5 12h4l2-5 3 10 3-8 2 3h5" />,
  fo_no: <><path d="M4 11.5L12 5l8 6.5V20H4z" strokeDasharray="2.6 2.4" /><path d="M3 21L21 3" /></>,
  fo_si: <><path d="M4 11.5L12 5l8 6.5V20H4z" /><circle className="led" cx="12" cy="14.5" r="2.2" /></>,
  otro: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 12h6M9 15.5h6" /></>,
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
  const [scripts, setScripts] = useState(() => cargarScripts(almacen));

  const det = useMemo(() => analizarPerfiles(b.texto), [b.texto]);
  const efectivo = {
    sn: b.sn ?? det.sn,
    modo: b.modo ?? det.modo,
    ip: b.ip ?? det.ip,
  };
  const potAuto = b.potencia == null && det.rx != null;
  const valorPot = b.potencia ?? (det.rx != null ? String(det.rx) : '');
  const pot = leerPotencia(valorPot);
  const estPot = estadoPotencia(pot);

  const abrirDatos = () => {
    setB({
      ...BORRADOR,
      texto: cliente.texto || '',
      potencia: cliente.potManual ? (cliente.potencia == null ? '' : String(cliente.potencia)) : null,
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
      potManual: b.potencia != null,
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

  // Al abrir un modal se quita el aviso para que no tape el título
  useEffect(() => {
    if (modal) setAviso(null);
  }, [modal]);

  useEffect(() => {
    if (!copiado) return undefined;
    const t = setTimeout(() => setCopiado(null), 1800);
    return () => clearTimeout(t);
  }, [copiado]);

  const guardarListaScripts = (lista) => {
    setScripts(lista);
    const ok = guardarScripts(almacen, lista);
    setModal(null);
    if (ok) mostrarAviso('ok', 'Scripts guardados', 'Los cambios quedan guardados en este navegador.');
    else mostrarAviso('bad', 'Scripts actualizados solo por ahora', 'Este navegador no permite guardarlos: se perderán al cerrar la página.');
  };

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
        <div className="scripts-top">
          <h2 id="t-scripts">Scripts</h2>
          <button type="button" className="btn" onClick={() => setModal('scripts')}>Editar scripts</button>
        </div>
        <p className="ayuda">Un clic copia el script con los datos capturados. Después solo pégalo en la herramienta de reportes.</p>
        <div className="botones">
          {scripts.map((s) => (
            <button
              type="button"
              key={s.id}
              className={`script ${copiado === s.id ? 'copiado' : ''}`}
              onClick={() => usarScript(s)}
            >
              <span className="script-ico" aria-hidden="true">
                {copiado === s.id ? <Check k="ok" firma={s.id} size={30} /> : <svg viewBox="0 0 24 24">{ICONOS[s.id] || ICONOS.otro}</svg>}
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
          placeholder={"Pega aquí la ficha completa del cliente\n\nN° SERIE ...\nMODELO ...\nSERVICE PROFILE ...\nVAS PROFILE ...\n\nService VLAN User VLAN Perfil Bajada ..."}
          value={b.texto}
          onChange={(e) => {
            const texto = e.target.value;
            setB({ ...b, texto, sn: null, modo: null, ip: null, potencia: leerRxDeTexto(texto) != null ? null : b.potencia });
          }}
        />

        {det.nce ? (
          <div className="leido">
            {det.modelo ? <span>Equipo <b>{det.modelo}</b></span> : null}
            {det.puerto ? <span>{det.formato === 'ficha' ? 'F/S/P/ONT' : 'F/S/P/ONU'} <b>{det.puerto}</b></span> : null}
            {det.cuenta ? <span>Cuenta <b>{det.cuenta}</b></span> : null}
            {det.olt ? <span>OLT <b>{det.olt}</b></span> : null}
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
              {b.ip ? 'Elegido a mano'
                : det.formato === 'ficha'
                  ? (det.vlan && det.ip ? `Service VLAN ${det.vlan} (User VLAN 400) termina en ${det.vlan.slice(-1)}${det.ipRegla === '8' ? ' (LINE PROFILE IFPD: 8 = NAT)' : ''}`
                    : det.vlan ? `Service VLAN ${det.vlan} (User VLAN 400) no termina en ${esLineaNat8(det.lineProfile) ? '2, 5, 4 u 8' : '2, 5 o 4'}: elige a mano`
                      : det.vlans.length ? 'No se encontró la User VLAN 400: elige a mano' : 'Pega también la tabla Service VLAN / User VLAN')
                  : det.vlan ? `VLAN ID ${det.vlan} termina en ${det.vlan.slice(-1)}${det.ipRegla === '8' ? ' (LINE PROFILE IFPD: 8 = NAT)' : ''}` : det.vlans.length ? 'La VLAN de internet no termina en 2, 5 o 4: elige a mano' : 'Pega también Service Port Info para leer la VLAN ID'}
            </span>
          </div>
          {det.vlans.length > 1 || (det.vlans.length && !det.ip) ? (
            <p className="vlans">{det.formato === 'ficha' ? 'Service VLAN' : 'VLAN ID'}: {det.vlans.map((v) => `${v.vlan}${v.userVlan ? ` (User ${v.userVlan})` : ''}${v.servicio ? ` ${v.servicio}` : ''}${v.vlan === det.vlan ? ' ✓' : ''}`).join(' · ')}</p>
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
              <input id="pot" inputMode="decimal" value={valorPot} placeholder="-23" autoComplete="off"
                onChange={(e) => setB({ ...b, potencia: e.target.value })} />
              <span className="unidad">dBm</span>
              <Check k={estPot} size={28} />
            </div>
            <p className={`pot-msg pot-msg-${estPot}`} aria-live="polite">
              {estPot === 'ok' ? 'Dentro de rango' : estPot === 'bad' ? `Fuera de rango (${RANGO.min} a ${RANGO.max} dBm)` : `Rango válido: ${RANGO.min} a ${RANGO.max} dBm`}
            </p>
            <p className="fila-n">
              {potAuto ? 'Leída de ONU Optical Module Info' : b.potencia != null && det.rx != null ? (
                <button type="button" className="enlace" onClick={() => setB({ ...b, potencia: null })}>Usar la leída de la NCE ({det.rx} dBm)</button>
              ) : 'Escríbela o pega también ONU Optical Module Info'}
            </p>
          </div>
        </div>
      </Modal>

      <EditorScripts
        abierto={modal === 'scripts'}
        onCerrar={() => setModal(null)}
        scripts={scripts}
        onGuardar={guardarListaScripts}
        cliente={cliente}
      />

      <Modal abierto={modal === 'guia'} onCerrar={() => setModal(null)} titulo="Guía rápida" ancho={520}>
        <table className="guia">
          <tbody>
            <tr><th>3D en el perfil</th><td>Modo Router</td></tr>
            <tr><th>2S en el perfil</th><td>Modo Bridge</td></tr>
            <tr><th>VLAN termina en 2</th><td>IP NAT</td></tr>
            <tr><th>VLAN termina en 5</th><td>IP dinámica</td></tr>
            <tr><th>VLAN termina en 4</th><td>IP fija</td></tr>
            <tr><th>VLAN termina en 8 (solo con LINE PROFILE EC_IU_IFPD_T-3_V-4_C_A_M)</th><td>IP NAT</td></tr>
            <tr><th>Potencia de la ONT</th><td>Válida de −27 a −7 dBm</td></tr>
            <tr><th>Rx Optical Power</th><td>Se lee de ONU Optical Module Info</td></tr>
          </tbody>
        </table>
        <p className="ayuda">El 3D / 2S se lee en VAS PROFILE. La VLAN es la Service VLAN de la fila con User VLAN 400 (ej. 184 400 → 184 termina en 4 = IP fija); las demás filas (voz, gestión, otras) no cuentan. Si algo no se detecta, elígelo a mano en el modal de datos.</p>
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
