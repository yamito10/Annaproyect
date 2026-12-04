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

export function analizarPerfiles(texto = '') {
  const { modo, ev } = detectarModo(texto);
  const vlans = detectarVlans(texto);
  const principal = vlans.find((v) => v.tipo);
  return {
    sn: detectarSN(texto),
    modo,
    modoEv: ev,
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
