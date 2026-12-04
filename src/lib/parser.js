// Motor de análisis de información técnica cruda (OLT / ONT).
// Funciones puras: reciben texto y devuelven lo detectado, con la línea
// que sirvió de evidencia para que se pueda verificar a simple vista.

export const RANGO = { min: -27, max: -7 };

const IP_RE = /\b((?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})\b/;

const num = (s) => parseFloat(String(s).replace(',', '.'));
const limpiar = (t) => (t || '').replace(/\r/g, '').replace(/[−–]/g, '-');

export function claseIP(ip) {
  const [a, b] = ip.split('.').map(Number);
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return 'privada';
  if (a === 100 && b >= 64 && b <= 127) return 'cgnat';
  if (a === 169 && b === 254) return 'apipa';
  return 'publica';
}

// Divide la salida en bloques WAN (Huawei "display ont wan-info" lista uno por
// servicio: TR069, VOIP, INTERNET...). Así se analiza solo el de INTERNET.
function bloques(lineas) {
  const bs = [];
  let cur = null;
  for (const L of lineas) {
    const st = L.match(/(?:service\s*type|tipo\s*de\s*servicio)\s*[:=]\s*(.+)/i);
    if (/^\s*(?:index|wan\s*index)\s*[:=]/i.test(L) || (st && cur && cur.svc)) {
      cur = { svc: '', lineas: [] };
      bs.push(cur);
    }
    if (!cur) {
      cur = { svc: '', lineas: [] };
      bs.push(cur);
    }
    if (st) cur.svc = st[1].trim();
    cur.lineas.push(L);
  }
  return bs;
}

function primero(lineas, re, omitir) {
  for (const L of lineas) {
    if (omitir && omitir.test(L)) continue;
    const m = L.match(re);
    if (m) return { v: m[1].trim(), ev: L.trim() };
  }
  return { v: '', ev: '' };
}

// ---------- Potencia óptica ----------
export function leerPotencia(texto) {
  const r = { rx: null, tx: null, olt: null, nota: '', ev: '' };
  const t = limpiar(texto);
  if (!t.trim()) return r;
  const N = /-?\d+(?:[.,]\d+)?/;

  for (const L of t.split('\n')) {
    const l = L.toLowerCase();
    if (/thresh|umbral|alarm|warning|precision|precisi[oó]n/.test(l)) continue;

    // ZTE "show pon power attenuation": línea up = OLT Rx / ONU Tx, línea down = ONU Rx
    const ud = l.match(/^\s*(up|down)\b/);
    if (ud) {
      for (const m of l.matchAll(/\b(rx|tx)\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)/g)) {
        const v = num(m[2]);
        if (ud[1] === 'down' && m[1] === 'rx' && r.rx == null) { r.rx = v; r.ev = L.trim(); }
        if (ud[1] === 'up' && m[1] === 'rx' && r.olt == null) r.olt = v;
        if (ud[1] === 'up' && m[1] === 'tx' && r.tx == null) r.tx = v;
      }
      continue;
    }

    const despues = (re) => {
      const m = l.match(re);
      if (!m) return null;
      const n = l.slice(m.index + m[0].length).match(N);
      return n ? num(n[0]) : null;
    };

    if (/olt\s*rx|rx\s*(?:at|en)\s*(?:la\s*)?olt|upstream|subida/.test(l)) {
      const v = despues(/olt\s*rx|rx\s*(?:at|en)\s*(?:la\s*)?olt|upstream|subida/);
      if (v != null && r.olt == null) r.olt = v;
    } else if (/\btx\b|transmi/.test(l)) {
      const v = despues(/\btx\b|transmi\w*/);
      if (v != null && r.tx == null) r.tx = v;
    } else if (/\brx\b|recep|recib|downstream|bajada|potencia|rx_?power/.test(l)) {
      const v = despues(/\brx\b|recep\w*|recib\w*|downstream|bajada|potencia\w*|rx_?power/);
      if (v != null && r.rx == null) { r.rx = v; r.ev = L.trim(); }
    }
  }

  if (r.rx == null) {
    const m = t.match(/(-\d+(?:[.,]\d+)?)\s*dbm/i);
    if (m) {
      r.rx = num(m[1]);
      r.ev = m[0];
    } else {
      const s = t.trim().replace(/dbm/i, '').trim();
      if (/^-?\d+(?:[.,]\d+)?$/.test(s)) {
        let v = num(s);
        // La potencia Rx de una ONT siempre es negativa: "19.5" se toma como -19.5
        if (v > 0) { v = -v; r.nota = `Se tomó como ${v.toFixed(2)} dBm`; }
        r.rx = v;
        r.ev = t.trim();
      }
    }
  }
  return r;
}

export function evaluarRx(v) {
  if (v == null || Number.isNaN(v)) return { k: 'none', t: 'Sin lectura', s: 'Pega la potencia Rx de la ONT' };
  if (v < RANGO.min) return { k: 'bad', t: 'Fuera de rango', s: `Señal baja: ${(RANGO.min - v).toFixed(2)} dB por debajo de ${RANGO.min} dBm` };
  if (v > RANGO.max) return { k: 'bad', t: 'Fuera de rango', s: `Señal alta: ${(v - RANGO.max).toFixed(2)} dB por encima de ${RANGO.max} dBm` };
  return { k: 'ok', t: 'Dentro de rango', s: `Margen de ${(v - RANGO.min).toFixed(2)} dB sobre el mínimo de ${RANGO.min} dBm` };
}

// ---------- Análisis general ----------
export function analizar(textoCrudo, textoPotencia = '') {
  const T = limpiar(textoCrudo);
  const lineas = T.split('\n');
  const inet = bloques(lineas).filter((b) => /internet/i.test(b.svc));
  const wl = inet.length ? inet.flatMap((b) => b.lineas) : lineas;
  const d = { hay: !!T.trim(), bloqueInternet: inet.length > 0 };

  // --- Modo Router / Bridge ---
  let br = 0, ro = 0, eb = { w: 0, s: '' }, er = { w: 0, s: '' };
  for (const L of wl) {
    const s = L.trim();
    if (!s) continue;
    const fuerte = /(connection\s*type|wan\s*(?:connection\s*)?mode|modo(?:\s*wan|\s*de\s*operaci[oó]n|\s*de\s*conexi[oó]n)?|tipo\s*de\s*conexi[oó]n|forwarding\s*mode|ont\s*mode)\s*[:=]/i.test(s);
    let k = '', w = 0;
    if (/bridg|puente|_B_VID/i.test(s)) { k = 'b'; w = fuerte ? 3 : /_B_VID/i.test(s) ? 2 : 1; }
    else if (/ip_?\s*routed|\brout(?:e|ed|er|ing)\b|_R_VID/i.test(s)) { k = 'r'; w = fuerte ? 3 : /_R_VID/i.test(s) ? 2 : 1; }
    else if (/\bnat\b[^:=]*[:=]\s*(?:enable|on|habilitad|activ)/i.test(s)) { k = 'r'; w = 2; }
    else if (/(access\s*type|ip\s*mode|connection\s*type|tipo\s*de\s*conexi[oó]n)\s*[:=]\s*pppoe/i.test(s)) { k = 'r'; w = 2; }
    if (k === 'b') { br += w; if (w > eb.w) eb = { w, s }; }
    if (k === 'r') { ro += w; if (w > er.w) er = { w, s }; }
  }
  d.modo = ro > br ? 'Router' : br > ro ? 'Bridge' : ro ? 'Revisar' : '';
  d.modoEv = ro > br ? er.s : br > ro ? eb.s : ro ? `${er.s} / ${eb.s}` : '';

  // --- IP WAN ---
  const etiquetaIP = /(ipv4\s*address|ip\s*address|wan\s*ip|ip\s*wan|current\s*ip|direcci[oó]n\s*ip|ip\s*addr|^\s*ip)\s*[:=]/i;
  const tomar = (arr, f) => {
    for (const L of arr) {
      if (!f(L)) continue;
      const m = L.match(IP_RE);
      if (m && m[1] !== '0.0.0.0') return { ip: m[1], ev: L.trim() };
    }
    return null;
  };
  const p =
    tomar(wl, (L) => etiquetaIP.test(L)) ||
    tomar(lineas, (L) => etiquetaIP.test(L)) ||
    tomar(wl, (L) => !/mask|m[aá]scara|gateway|puerta|dns|255\.|server|servidor|acs|\bgw\b/i.test(L));
  d.ip = p ? p.ip : '';
  d.ipEv = p ? p.ev : '';

  // --- Tipo de asignación ---
  let acc = '', accEv = '';
  const etiquetaAcc = /(access\s*type|address(?:ing)?\s*(?:type|mode)|ip\s*mode|tipo\s*de\s*(?:ip|acceso|direccionamiento|asignaci[oó]n|conexi[oó]n)|asignaci[oó]n|ip\s*type|connection\s*type|wan\s*mode|modo\s*wan)\s*[:=]\s*(.+)/i;
  for (const L of wl.concat(lineas)) {
    const m = L.match(etiquetaAcc);
    if (!m) continue;
    const v = m[2];
    if (/static|est[aá]tic|fij|fixed|manual/i.test(v)) { acc = 'Estática'; accEv = L.trim(); break; }
    if (/pppoe/i.test(v)) { acc = 'PPPoE'; accEv = L.trim(); break; }
    if (/dhcp|ipoe|din[aá]mic|dynamic/i.test(v)) { acc = /dhcp/i.test(v) ? 'DHCP' : 'Dinámica'; accEv = L.trim(); break; }
  }
  if (!acc) {
    const m = T.match(/.*\b(?:ip\s*(?:fija|est[aá]tica)|static\s*ip|fixed\s*ip)\b.*/i);
    if (m) { acc = 'Estática'; accEv = m[0].trim(); }
  }
  d.acceso = acc;

  // --- Clasificación de la IP ---
  let ipTipo = '', ipDet = '';
  if (d.ip) {
    const c = claseIP(d.ip);
    if (c === 'cgnat') { ipTipo = 'Nateada'; ipDet = 'CGNAT (100.64.0.0/10)'; }
    else if (c === 'privada') { ipTipo = 'Nateada'; ipDet = 'IP privada (RFC 1918)'; }
    else if (c === 'apipa') { ipDet = '169.254.x.x: la ONT no obtuvo IP por DHCP'; }
    else if (acc === 'Estática') { ipTipo = 'Fija'; ipDet = 'IP pública con asignación estática'; }
    else if (acc) { ipTipo = 'Dinámica'; ipDet = `IP pública asignada por ${acc}`; }
    else { ipDet = 'IP pública; no se encontró el tipo de asignación'; }
  } else if (acc === 'Estática') {
    ipTipo = 'Fija'; ipDet = 'Asignación estática, sin IP visible';
  } else if (d.modo === 'Bridge') {
    ipDet = 'ONT en bridge: la IP la toma el router del cliente';
  } else if (acc) {
    ipTipo = 'Dinámica'; ipDet = `${acc}, sin IP visible`;
  }
  d.ipTipo = ipTipo;
  d.ipDet = ipDet;
  d.ipEvidencia = [d.ipEv, accEv].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);

  // --- Datos de la ONT ---
  d.sn = primero(lineas, /\b(?:sn|serial(?:\s*number)?|n[uú]mero\s*de\s*serie|serie)\s*[:=]\s*([A-Za-z0-9-]{8,24})/i).v;
  d.modelo = primero(lineas, /(?:equipment[-\s]?id|ont\s*model|onu\s*model|modelo|model|onu\s*type|ont\s*type)\s*[:=]\s*([A-Za-z0-9][\w.-]{2,30})/i).v;
  const est = primero(lineas, /(?:run\s*state|phase\s*state|estado(?:\s*de\s*la\s*ont)?|ont\s*status|onu\s*status|status)\s*[:=]\s*(\S+)/i, /connection|config|match|control/i).v;
  d.estadoCrudo = est;
  d.estado = /online|working|en\s*l[ií]nea|up\b|activ/i.test(est)
    ? 'En línea'
    : /offline|los|dying|gasp|down|fuera|power/i.test(est)
      ? 'Fuera de línea'
      : est;
  d.causa = primero(lineas, /(?:last\s*down\s*cause|last\s*offline\s*reason|offline\s*reason|down\s*cause|causa(?:\s*de\s*ca[ií]da)?)\s*[:=]\s*(.+)/i).v;
  d.caida = primero(lineas, /(?:last\s*down\s*time|last\s*offline\s*time|[uú]ltima\s*ca[ií]da)\s*[:=]\s*(.+)/i).v;
  d.vlan = primero(wl, /(?:manage\s*vlan|vlan(?:\s*id)?|svlan|cvlan)\s*[:=]\s*(\d{1,4})/i).v;
  d.desc = primero(lineas, /^\s*(?:description|descripci[oó]n|desc)\s*[:=]\s*(.+)/i).v;

  // --- Potencia: primero el recuadro de potencia, si no, la info cruda ---
  let P = leerPotencia(textoPotencia);
  d.potFuente = textoPotencia.trim() ? 'recuadro' : '';
  const Q = leerPotencia(T);
  if (P.rx == null && Q.rx != null) { P = Q; d.potFuente = 'info'; }
  else { P.olt ??= Q.olt; P.tx ??= Q.tx; }
  d.rx = P.rx;
  d.tx = P.tx;
  d.olt = P.olt;
  d.rxEv = P.ev;
  d.rxNota = P.nota;
  d.rxE = evaluarRx(P.rx);
  return d;
}
