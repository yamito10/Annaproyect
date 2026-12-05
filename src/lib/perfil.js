// Reglas para leer los perfiles de la ONT.
//   3D en el perfil  -> modo Router
//   2S en el perfil  -> modo Bridge
//   3S en el perfil  -> modo Router con IP fija configurada en la ONT
//   VLAN termina en 2 -> IP NAT
//   VLAN termina en 5 -> IP dinámica
//   VLAN termina en 4 -> IP fija
//   VLAN termina en 8 -> IP NAT, solo con LINE PROFILE EC_IU_IFPD_T-3_V-4_C_A_M
//   (la VLAN es la VLAN ID de Service Port Info, fila HSI / internet)
//   Potencia válida: de -27 a -7 dBm

export const RANGO = { min: -27, max: -7 };

export const TIPO_POR_DIGITO = { 2: 'NAT', 5: 'Dinámica', 4: 'Fija' };

// Escenario adicional: con este LINE PROFILE la VLAN también puede terminar en 8, y eso es NAT.
// Las reglas 2, 5 y 4 siguen igual.
export const LINE_PROFILE_NAT_8 = 'EC_IU_IFPD_T-3_V-4_C_A_M';
export const esLineaNat8 = (lineProfile = '') => lineProfile.replace(/\s+/g, '').toUpperCase() === LINE_PROFILE_NAT_8;

export function tipoDeVlan(vlan, lineProfile = '') {
  const d = String(vlan).slice(-1);
  if (d === '8' && esLineaNat8(lineProfile)) return 'NAT';
  return TIPO_POR_DIGITO[d] || '';
}

// Recalcula el tipo de cada VLAN según el LINE PROFILE leído
const conLinea = (vlans, lineProfile) => vlans.map((v) => ({ ...v, tipo: tipoDeVlan(v.vlan, lineProfile) }));
const reglaDe = (vlan) => (vlan && vlan.tipo && vlan.vlan.slice(-1) === '8' ? '8' : '');

const lineaDe = (texto, re) => (texto.split('\n').find((l) => re.test(l)) || '').trim();

export function detectarModo(texto) {
  const router = /(?<![0-9])3[DS](?![A-Z0-9])/i;
  const bridge = /(?<![0-9])2S(?![A-Z0-9])/i;
  const r = router.test(texto);
  const b = bridge.test(texto);
  if (r && !b) return { modo: 'Router', ev: lineaDe(texto, router), fija: /(?<![0-9])3S(?![A-Z0-9])/i.test(texto) };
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
function modoDeCampos(c, etiquetas = CAMPOS, donde = ['vas', 'servicio', 'linea']) {
  for (const k of donde) {
    const t = tokens(c[k]);
    const r = t.includes('3D') || t.includes('3S');
    const b = t.includes('2S');
    // 3S: Router con la IP fija configurada en la ONT
    if (r && !b) return t.includes('3S') ? { modo: 'Router', ev: `3S en ${etiquetas[k].etq}`, fija: true } : { modo: 'Router', ev: `3D en ${etiquetas[k].etq}` };
    if (b && !r) return { modo: 'Bridge', ev: `2S en ${etiquetas[k].etq}` };
  }
  return { modo: '', ev: 'No se encontró 3D, 3S ni 2S en los perfiles' };
}

// ---------- Formato de la ficha del sistema (el que se pega normalmente) ----------
//   N° SERIE 485754435CCCD4A5
//   OLT FRACCIONAMIENTO_EJEMPLO_2_VSA
//   FRAME/SLOT/PUERTO/ONT ID 3/1/11/16
//   IP OLT 10.0.0.4            IP ONT 10.0.0.135
//   NOMBRE CLIENTE EJEMPLO     CUENTA 0100000001
//   MODELO HG8145V5
//   LINE PROFILE EC_IU_IFPD_T-3_V-4_C_A_M
//   SERVICE PROFILE EC_8145_420-420-420-420-401
//   VAS PROFILE EC_8145_3D_3_3_3_V_A_M            <- aquí viene 3D / 2S
//   VER SOFTWARE V5R022C00S298
//   IP WAN 1 10.0.0.135
//
//   Service VLAN User VLAN Perfil Bajada Perfil Subida GEMPORTID ...
//   182 420 HSI_AAA HSI_AAA 0  No disponible      <- no cuenta
//   184 400 HSI_AAA HSI_AAA 0  No disponible      <- esta: User VLAN 400 -> Service VLAN 184 -> termina en 4 = IP fija
//   3281 401 1MB_VOIP 1MB_VOIP 1  No disponible   <- voz, no cuenta

export const CAMPOS_FICHA = {
  sn: { etq: 'N° SERIE', re: '(?:N\\s*[°ºo.]{0,2}|N[uú]mero)\\s*(?:de\\s*)?SERIE' },
  puerto: { etq: 'FRAME/SLOT/PUERTO/ONT ID', re: 'FRAME\\s*/\\s*SLOT\\s*/\\s*PUERTO\\s*/\\s*ONT\\s*ID' },
  ipOlt: { etq: 'IP OLT', re: 'IP\\s*OLT' },
  ipOnt: { etq: 'IP ONT', re: 'IP\\s*ONT' },
  ipWan: { etq: 'IP WAN', re: 'IP\\s*WAN(?:\\s*\\d+)?' },
  olt: { etq: 'OLT', re: 'OLT' },
  nombre: { etq: 'NOMBRE', re: 'NOMBRE' },
  cuenta: { etq: 'CUENTA', re: 'CUENTA' },
  modelo: { etq: 'MODELO', re: 'MODELO' },
  linea: { etq: 'LINE PROFILE', re: 'LINE\\s*PROFILE' },
  servicio: { etq: 'SERVICE PROFILE', re: 'SERVICE\\s*PROFILE' },
  vas: { etq: 'VAS PROFILE', re: 'VAS\\s*PROFILE' },
  version: { etq: 'VER SOFTWARE', re: 'VER(?:SI[OÓ]N)?\\s*(?:DE\\s*)?SOFTWARE' },
};

export function leerFicha(texto) {
  const r = {};
  for (const linea of texto.split('\n')) {
    for (const [k, { re }] of Object.entries(CAMPOS_FICHA)) {
      if (r[k]) continue;
      const m = linea.match(new RegExp(`^\\s*${re}\\s*[:\\t ]\\s*(\\S.*?)\\s*$`, 'i'));
      if (m) { r[k] = m[1]; break; }
    }
  }
  if (r.sn) {
    const sn = r.sn.match(/^[A-Z0-9]{8,16}\b/i);
    if (sn) r.sn = sn[0].toUpperCase(); else delete r.sn;
  }
  if (r.cuenta) r.cuenta = (r.cuenta.match(/\d{6,}/) || [''])[0];
  return r;
}

// Tabla "Service VLAN / User VLAN / Perfil Bajada / Perfil Subida ..."
export function leerTablaVlans(texto) {
  const lineas = texto.split('\n');
  const conEncabezado = lineas.some((l) => /service\s*vlan/i.test(l) && /user\s*vlan/i.test(l));
  const filas = [];
  for (const l of lineas) {
    const m = l.match(/^\s*(\d{1,4})[\s|]+(\d{1,4})[\s|]+(\S+)(?:[\s|]+(\S+))?/);
    if (!m) continue;
    if (!conEncabezado && !/HSI|VOIP|IPTV|MB_|INTERNET|VOZ/i.test(l)) continue;
    const vlan = String(+m[1]);
    const userVlan = String(+m[2]);
    if (+vlan < 1 || +vlan > 4094 || filas.some((f) => f.vlan === vlan && f.userVlan === userVlan)) continue;
    filas.push({
      vlan,
      userVlan,
      perfil: m[3],
      tipo: TIPO_POR_DIGITO[vlan.slice(-1)] || '',
      servicio: servicioDe(`${m[3]} ${m[4] || ''}`),
    });
  }
  return filas;
}

// La fila que manda es la de User VLAN 400 (internet): se toma su Service VLAN.
// Las demás filas (voz, gestión, otras) no cuentan.
export const USER_VLAN_INTERNET = '400';

export function vlanPrincipalFicha(filas) {
  return filas.find((f) => f.userVlan === USER_VLAN_INTERNET) || null;
}

export function analizarPerfiles(texto = '') {
  const f = leerFicha(texto);
  // Etiquetas que solo tiene la ficha (las tablas de la NCE no las usan)
  if (['sn', 'puerto', 'cuenta', 'modelo', 'nombre', 'vas'].filter((k) => f[k]).length >= 2) {
    const modo = modoDeCampos(f, CAMPOS_FICHA, ['vas']);
    const vlans = conLinea(leerTablaVlans(texto), f.linea);
    const principal = vlanPrincipalFicha(vlans);
    return {
      nce: true,
      formato: 'ficha',
      campos: f,
      sn: f.sn || detectarSN(texto),
      modelo: f.modelo || '',
      puerto: f.puerto || '',
      olt: f.olt || '',
      nombre: f.nombre || '',
      estado: '',
      rx: leerRxDeTexto(texto),
      cuenta: f.cuenta || '',
      modo: modo.modo,
      modoEv: modo.ev === 'No se encontró 3D, 3S ni 2S en los perfiles' ? 'No se encontró 3D, 3S ni 2S en VAS PROFILE' : modo.ev,
      vlans,
      vlan: principal ? principal.vlan : '',
      ip: modo.fija ? 'Fija' : principal ? principal.tipo : '',
      ipPor3S: !!modo.fija,
      ipRegla: reglaDe(principal),
      lineProfile: f.linea || '',
      tablaVlan: vlans.length > 0,
    };
  }
  const r = analizarNCE(texto);
  // Tabla "Service VLAN / User VLAN" pegada sin la ficha: manda la fila de User VLAN 400
  if (!r.vlans.length && /service\s*vlan/i.test(texto) && /user\s*vlan/i.test(texto)) {
    const vlans = conLinea(leerTablaVlans(texto), r.lineProfile);
    if (vlans.length) {
      const principal = vlanPrincipalFicha(vlans);
      return { ...r, vlans, vlan: principal ? principal.vlan : '', ip: r.ipPor3S ? 'Fija' : principal ? principal.tipo : '', ipRegla: reglaDe(principal), tablaVlan: true };
    }
  }
  return r;
}

// Formato anterior (tablas de la NCE): se conserva como respaldo
function analizarNCE(texto) {
  const c = leerCampos(texto);
  const nce = ['servicio', 'linea', 'vas', 'modelo', 'puerto', 'alias'].filter((k) => c[k]).length >= 2;

  let modo, vlans;
  if (nce) {
    modo = modoDeCampos(c);
    vlans = conLinea(detectarVlans(texto), c.linea);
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
    formato: nce ? 'nce' : '',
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
    ip: modo.fija ? 'Fija' : principal ? principal.tipo : '',
    ipPor3S: !!modo.fija,
    ipRegla: reglaDe(principal),
    lineProfile: c.linea || '',
    tablaVlan: false,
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
