// Plantillas de reporte por situación.
// PROVISIONALES: se reemplazan por el script oficial.
//
// Cómo funcionan:
//  - {{campo}} se sustituye por el dato detectado o capturado.
//  - Si una línea tiene algún {{campo}} vacío, esa línea se omite completa,
//    así el reporte nunca lleva renglones a medias.
//
// Campos disponibles:
//  cuenta, modelo, sn, estado, causa, caida, modo, ip_tipo, ip, acceso,
//  rx, rx_estado, olt, vlan, obs, zona, afectados, hora

const BLOQUE = `Cuenta: {{cuenta}}
Equipo: {{modelo}}
SN: {{sn}}
Estado de la ONT: {{estado}}
Modo de la ONT: {{modo}}
Tipo de IP: {{ip_tipo}}
IP WAN: {{ip}}
Asignación: {{acceso}}
Potencia Rx ONT: {{rx}} dBm ({{rx_estado}})`;

export const SITUACIONES = [
  { id: 'sin', nombre: 'Sin navegación' },
  { id: 'lenta', nombre: 'Navegación lenta' },
  { id: 'inter', nombre: 'Intermitencia' },
  { id: 'masiva', nombre: 'Falla masiva' },
];

export const PLANTILLAS = {
  resumen: `Resumen técnico de la ONT
${BLOQUE}
Observaciones: {{obs}}`,

  sin: `Falla reportada: Sin navegación
Cliente reporta que no cuenta con servicio de internet.
${BLOQUE}
Última causa de caída: {{causa}}
Observaciones: {{obs}}`,

  lenta: `Falla reportada: Navegación lenta
Cliente reporta lentitud al navegar.
${BLOQUE}
Observaciones: {{obs}}`,

  inter: `Falla reportada: Intermitencia
Cliente reporta cortes intermitentes del servicio.
${BLOQUE}
Última causa de caída: {{causa}}
Hora de la última caída: {{caida}}
Observaciones: {{obs}}`,

  masiva: `Falla reportada: Falla masiva
Zona / OLT / puerto: {{zona}}
Clientes afectados: {{afectados}}
Inicio de la afectación: {{hora}}
Cuenta de referencia: {{cuenta}}
${BLOQUE.replace(/^Cuenta.*\n/, '')}
Observaciones: {{obs}}`,
};

export function rellenar(plantilla, valores) {
  return plantilla
    .split('\n')
    .filter((linea) => {
      const campos = [...linea.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
      return campos.every((c) => String(valores[c] ?? '').trim() !== '');
    })
    .map((linea) => linea.replace(/\{\{(\w+)\}\}/g, (_, c) => String(valores[c]).trim()))
    .join('\n');
}

export function observaciones(d) {
  const o = [];
  if (d.rxE?.k === 'bad') {
    o.push(d.rx < -27
      ? 'Potencia Rx por debajo de -27 dBm: revisar fibra, conectores y empalmes'
      : 'Potencia Rx por encima de -7 dBm: posible saturación del receptor');
  }
  if (d.estado === 'Fuera de línea') o.push('ONT fuera de línea al momento de la revisión');
  if (/dying|gasp/i.test(d.causa)) o.push('Última caída por dying-gasp (corte de energía en el domicilio)');
  else if (/\blos[i]?\b|loss\s*of\s*signal/i.test(d.causa)) o.push('Última caída por LOS (pérdida de señal óptica)');
  if (d.modo === 'Bridge') o.push('ONT en bridge: la conexión y la IP dependen del router del cliente');
  if (d.ip && d.ip.startsWith('169.254.')) o.push('La ONT no obtuvo IP por DHCP');
  return o.join('; ');
}

export function generarReporte(sit, d, extra) {
  const fmt = (v) => (v == null ? '' : v.toFixed(2));
  const valores = {
    cuenta: extra.cuenta,
    modelo: d.modelo,
    sn: d.sn,
    estado: d.estado,
    causa: d.causa,
    caida: d.caida,
    modo: d.modo === 'Revisar' ? '' : d.modo,
    ip_tipo: d.ipTipo,
    ip: d.ip,
    acceso: d.acceso,
    rx: fmt(d.rx),
    rx_estado: d.rx == null ? '' : d.rxE.t.toLowerCase(),
    olt: fmt(d.olt),
    vlan: d.vlan,
    obs: observaciones(d),
    zona: extra.zona,
    afectados: extra.afectados,
    hora: extra.hora,
  };
  return rellenar(PLANTILLAS[sit] || PLANTILLAS.resumen, valores);
}
