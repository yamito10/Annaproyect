// Reglas para leer los perfiles de la ONT.
//   3D en el perfil  -> modo Router
//   2S en el perfil  -> modo Bridge
//   VLAN termina en 2 -> IP NAT
//   VLAN termina en 5 -> IP dinámica
//   VLAN termina en 4 -> IP fija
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

export function detectarVlans(texto) {
  const vistas = [];
  const agregar = (n) => {
    const v = Number(n);
    if (v >= 2 && v <= 4094 && !vistas.includes(String(v))) vistas.push(String(v));
  };
  // Con etiqueta: VLAN 1005, vlan:1002, VID=1004, VLAN_1005 ...
  for (const m of texto.matchAll(/(?:v[lo]an|vid)\s*(?:id)?\s*[:=_#\-]?\s*(\d{1,4})(?!\d)/gi)) agregar(m[1]);
  // Sin etiqueta: números sueltos de 3 o 4 cifras que terminen en 2, 4 o 5
  if (!vistas.length) {
    for (const m of texto.matchAll(/(?<![\w.\-])(\d{3,4})(?![\w.])/g)) {
      if (/[245]$/.test(m[1])) agregar(m[1]);
    }
  }
  return vistas.map((v) => ({ vlan: v, tipo: TIPO_POR_DIGITO[v.slice(-1)] || '' }));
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
//   Alias:                    0200408140_EC_NOMBRE_DEL_CLIENTE
//   Service Profile:          EC_MA5675M_400-400-400-401-N
//   Line Profile:             EC_MA5675_I-200_EV-1
//   ONU General VAS Profile:  EC_MA5675M_2S_2_2_V_N      <- aquí viene 3D / 2S
//   ONU Service Level Profile: alarm-policy_0
//   Terminal Type:            MA5675M
//   Software Version:         V8R016C00S202
//   SN:                       4857544383D6EA33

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

// Números de 3 o 4 cifras dentro de Service Profile y Line Profile
function vlansDeCampos(c) {
  const vistas = [];
  for (const k of ['servicio', 'linea']) {
    for (const t of tokens(c[k])) {
      if (/^\d{3,4}$/.test(t) && +t >= 2 && +t <= 4094 && !vistas.some((v) => v.vlan === String(+t))) {
        vistas.push({ vlan: String(+t), tipo: TIPO_POR_DIGITO[t.slice(-1)] || '', campo: CAMPOS[k].etq });
      }
    }
  }
  return vistas;
}

export function analizarPerfiles(texto = '') {
  const c = leerCampos(texto);
  const nce = ['servicio', 'linea', 'vas', 'modelo', 'puerto', 'alias'].filter((k) => c[k]).length >= 2;

  let modo, vlans;
  if (nce) {
    modo = modoDeCampos(c);
    const etiquetadas = detectarVlans(texto.split('\n').filter((l) => /v[lo]an|vid/i.test(l)).join('\n'));
    vlans = etiquetadas.length ? etiquetadas : vlansDeCampos(c);
  } else {
    // Texto libre: se ignoran las líneas de SN y alias para no confundir el 3D de una serie
    const libre = texto.split('\n').filter((l) => !/\b(sn|serial|serie|alias)\b/i.test(l)).join('\n');
    modo = detectarModo(libre);
    vlans = detectarVlans(libre);
  }
  const principal = vlans.find((v) => v.tipo);
  const cuenta = (c.alias || '').match(/^(\d{6,})/);
  return {
    nce,
    campos: c,
    sn: c.sn ? c.sn.toUpperCase() : detectarSN(texto),
    modelo: c.modelo || '',
    puerto: c.puerto || '',
    cuenta: cuenta ? cuenta[1] : '',
    modo: modo.modo,
    modoEv: modo.ev,
    vlans,
    vlan: principal ? principal.vlan : '',
    ip: principal ? principal.tipo : '',
  };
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
