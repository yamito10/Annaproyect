// Reglas para leer los perfiles de la ONT.
//   3D en el perfil  -> modo Router
//   2S en el perfil  -> modo Bridge
//   VLAN termina en 2 -> IP NAT
//   VLAN termina en 5 -> IP dinámica
//   VLAN termina en 4 -> IP fija
//   (la VLAN es la VLAN ID de Service Port Info, fila HSI / internet)
//   Potencia válida: de -27 a -7 dBm

export const RANGO = { min: -27, max: -7 };

export const TIPO_POR_DIGITO = { 2: 'NAT', 5: 'Dinámica', 4: 'Fija' };

const lineaDe = (texto, re) => (texto.split('\n').find((l) => re.test(l)) || '').trim();

export function detectarModo(texto) {
  const router = /(?<![0-9])3D(?![A-Z0-9])/i;
  const bridge = /(?<![0-9])2S(?![A-Z0-9])/i;
  const r = router.test(texto);
  const b = bridge.test(texto);
  if (r && !b) return { modo: 'Router', ev: lineaDe(texto, router) };
  if (b && !r) return { modo: 'Bridge', ev: lineaDe(texto, bridge) };
  if (r && b) return { modo: '', ev: 'Aparecen 3D y 2S: elige el modo a mano' };
  return { modo: '', ev: '' };
}

// ¿A qué servicio pertenece la fila? (HSI = internet, VOIP = voz...)
function servicioDe(linea) {
  if (/\bHSI|internet|datos|\bdata\b/i.test(linea)) return 'Internet';
  if (/voip|\bvoz\b|\bsip\b/i.test(linea)) return 'Voz';
  if (/iptv|video|\btv\b/i.test(linea)) return 'IPTV';
  if (/tr-?069|mgmt|gesti[oó]n|manage/i.test(linea)) return 'Gestión';
  return '';
}

// Busca la VLAN ID. Fuente principal: tabla "Service Port Info" de la NCE
//   Status  Name  Alias  Connection Type  Interface Information  Service Type  VLAN ID  Service Para ...
//   Fault   HSI15206...  LAN-GPON  Frame:0/Slot:2/Port:7/ONTID:4/...  Multi-Service VLAN  124  User VLAN:400 ...
// Nunca toma "User VLAN" (Service Para) ni "Inner VLAN ID".
export function detectarVlans(texto) {
  const lineas = texto.split('\n');
  const vistas = [];
  const agregar = (n, linea) => {
    const v = String(Number(n));
    if (+v >= 1 && +v <= 4094 && !vistas.some((x) => x.vlan === v)) {
      vistas.push({ vlan: v, tipo: TIPO_POR_DIGITO[v.slice(-1)] || '', servicio: servicioDe(linea) });
    }
  };

  // A) Tabla con encabezado separada por tabuladores: se usa la columna "VLAN ID"
  const h = lineas.findIndex((l) => l.includes('\t') && /(^|\t)\s*VLAN\s*ID\s*(\t|$)/i.test(l));
  if (h >= 0) {
    const col = lineas[h].split('\t').findIndex((c) => /^\s*VLAN\s*ID\s*$/i.test(c));
    for (const l of lineas.slice(h + 1)) {
      const celda = (l.split('\t')[col] || '').trim();
      if (/^\d{1,4}$/.test(celda)) agregar(celda, l);
    }
  }

  // B) Filas sin encabezado o copiadas con espacios: el número que sigue al Service Type
  if (!vistas.length) {
    for (const l of lineas) {
      for (const m of l.matchAll(/(?:multi|single)[-\s]*service(?:[-\s]*vlan)?\s+(\d{1,4})(?!\d)/gi)) agregar(m[1], l);
    }
  }

  // C) Etiquetado: "VLAN ID: 124", "VLAN 1005", "vlan:1002", "VID=1004" (sin User VLAN ni Inner VLAN)
  if (!vistas.length) {
    for (const l of lineas) {
      for (const m of l.matchAll(/(?<!(?:user|inner|service)[\s_-]*)(?:v[lo]an|vid)(?:\s*id)?\s*[:=_#\-]?\s*(\d{1,4})(?!\d)/gi)) agregar(m[1], l);
    }
  }
  return vistas;
}

// La VLAN que manda es la de internet (HSI); la de voz o IPTV no define el tipo de IP
export function vlanPrincipal(vlans) {
  return (
    vlans.find((v) => v.servicio === 'Internet' && v.tipo) ||
    vlans.find((v) => v.tipo && !['Voz', 'IPTV', 'Gestión'].includes(v.servicio)) ||
    null
  );
}

export function detectarSN(texto) {
  let m = texto.match(/(?:\bsn\b|serial(?:\s*number)?|serie|n[uú]mero\s*de\s*serie)\s*[:=#]?\s*([A-Z0-9]{8,16})\b/i);
  if (m) return m[1].toUpperCase();
  m = texto.match(/\b([A-Z]{4}[0-9A-F]{8})\b/);
  if (m) return m[1];
  m = texto.match(/\b([0-9A-F]{16})\b/i);
  return m ? m[1].toUpperCase() : '';
}

// ---------- Formato de la NCE (tabla Name / Value copiada como texto) ----------
//   Frame/Slot/Port/ONU ID:   0/2/7/4
//   Alias:                    0100000001_EC_NOMBRE_DEL_CLIENTE
//   Service Profile:          EC_MA5675M_400-400-400-401-N
//   Line Profile:             EC_MA5675_I-200_EV-1
//   ONU General VAS Profile:  EC_MA5675M_2S_2_2_V_N      <- aquí viene 3D / 2S
//   ONU Service Level Profile: alarm-policy_0
//   Terminal Type:            MA5675M
//   Software Version:         V8R016C00S202
//   SN:                       48575443A1B2C3D4

export const CAMPOS = {
  puerto: { etq: 'Frame/Slot/Port/ONU ID', re: 'Frame\\s*/\\s*Slot\\s*/\\s*Port\\s*/\\s*ONU\\s*ID' },
  alias: { etq: 'Alias', re: 'Alias' },
  servicio: { etq: 'Service Profile', re: 'Service\\s*Profile' },
  linea: { etq: 'Line Profile', re: 'Line\\s*Profile' },
  vas: { etq: 'ONU General VAS Profile', re: '(?:ONU\\s*)?General\\s*VAS\\s*Profile' },
  nivel: { etq: 'ONU Service Level Profile', re: '(?:ONU\\s*)?Service\\s*Level\\s*Profile' },
  modelo: { etq: 'Terminal Type', re: 'Terminal\\s*Type' },
  version: { etq: 'Software Version', re: 'Software\\s*Version' },
  sn: { etq: 'SN', re: 'SN' },
  estado: { etq: 'Running Status', re: 'Running\\s*Status' },
};

export function leerCampos(texto) {
  const r = {};
  for (const [k, { re }] of Object.entries(CAMPOS)) {
    const m = texto.match(new RegExp(`(?:^|[\\s|])${re}\\s*:?[ \\t]*\\|?[ \\t]*([^\\s|]+)`, 'i'));
    if (m) r[k] = m[1].replace(/:$/, '');
  }
  if (r.sn && !/^[A-Z0-9]{8,16}$/i.test(r.sn)) delete r.sn;
  return r;
}

const tokens = (v) => (v || '').toUpperCase().split(/[_\-\s.]+/).filter(Boolean);

// El modo se busca solo en los perfiles (primero VAS), nunca en el SN ni en el alias
function modoDeCampos(c) {
  for (const k of ['vas', 'servicio', 'linea']) {
    const t = tokens(c[k]);
    const r = t.includes('3D');
    const b = t.includes('2S');
    if (r && !b) return { modo: 'Router', ev: `3D en ${CAMPOS[k].etq}` };
    if (b && !r) return { modo: 'Bridge', ev: `2S en ${CAMPOS[k].etq}` };
  }
  return { modo: '', ev: 'No se encontró 3D ni 2S en los perfiles' };
}

export function analizarPerfiles(texto = '') {
  const c = leerCampos(texto);
  const nce = ['servicio', 'linea', 'vas', 'modelo', 'puerto', 'alias'].filter((k) => c[k]).length >= 2;

  let modo, vlans;
  if (nce) {
    modo = modoDeCampos(c);
    vlans = detectarVlans(texto);
  } else {
    // Texto libre: se ignoran las líneas de SN y alias para no confundir el 3D de una serie
    const libre = texto.split('\n').filter((l) => !/^\s*(sn|serial(\s*number)?|serie|alias)\s*[:=\t ]/i.test(l)).join('\n');
    modo = detectarModo(libre);
    vlans = detectarVlans(libre);
  }
  const principal = vlanPrincipal(vlans);
  const cuenta = (c.alias || '').match(/^(\d{6,})/);
  return {
    nce,
    campos: c,
    sn: c.sn ? c.sn.toUpperCase() : detectarSN(texto),
    modelo: c.modelo || '',
    puerto: c.puerto || '',
    estado: c.estado || '',
    rx: leerRxDeTexto(texto),
    cuenta: cuenta ? cuenta[1] : '',
    modo: modo.modo,
    modoEv: modo.ev,
    vlans,
    vlan: principal ? principal.vlan : '',
    ip: principal ? principal.tipo : '',
  };
}

// Potencia Rx de la ONT dentro del texto pegado (pestaña "ONU Optical Module Info" de la NCE):
//   Rx Optical Power(dBm):   -21.35        <- esta
//   Tx Optical Power(dBm):   2.31
//   OLT Rx ONT Optical Power(dBm): -23.10  <- esta no (es la que recibe la OLT)
//   Rx Power Current Warning Threshold(dBm): [-27.000,-8.000]  <- esta no (umbral)
export function leerRxDeTexto(texto = '') {
  const t = texto.replace(/[−–]/g, '-');
  const re = /(?<!OLT[\s_-]*)(?:\bRx|\bReceiv\w*|\bRecepci[oó]n)[\s_-]*(?:Optical[\s_-]*)?Power[\s_-]*(?:\(dBm\))?[\s_]*:?[ \t]*(-?\d+(?:[.,]\d+)?)/i;
  let m = t.match(re);
  if (!m) m = t.match(/Potencia[\s_-]*(?:Rx|de[\s_-]*recepci[oó]n)[\s_-]*(?:\(dBm\))?[\s_]*:?[ \t]*(-?\d+(?:[.,]\d+)?)/i);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  return Number.isNaN(v) || v > 10 || v < -50 ? null : v;
}

export function leerPotencia(valor) {
  const m = String(valor ?? '').replace(',', '.').replace(/[−–]/g, '-').match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const v = parseFloat(m[0]);
  // La potencia de la ONT siempre es negativa: si escriben 23 se toma como -23
  return v > 0 ? -v : v;
}

export function estadoPotencia(v) {
  if (v == null) return 'none';
  return v >= RANGO.min && v <= RANGO.max ? 'ok' : 'bad';
}
