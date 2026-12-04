// Scripts que se copian con un clic.
// Para cambiar un texto, edita "texto". Campos que se rellenan solos:
//   {sn}        número de serie de la ONT
//   {potencia}  potencia de la ONT, por ejemplo -23
//   {modo}      Router o Bridge
//   {ip}        NAT, dinámica o fija

export const SCRIPTS = [
  {
    id: 'sin',
    nombre: 'Sin navegación',
    texto: 'Cliente reporta no tener navegación, confirma SN de ONT {sn}, se realiza monitoreo en LANWAN / NCE y se tiene potencia de {potencia} dBm, modo {modo}, IP {ip}, no se tiene notificación de FM durante llamada.',
  },
  {
    id: 'lenta',
    nombre: 'Navegación lenta',
    texto: 'Cliente reporta navegación lenta, confirma SN de ONT {sn}, se realiza monitoreo en LANWAN / NCE y se tiene potencia de {potencia} dBm, modo {modo}, IP {ip}, no se tiene notificación de FM durante llamada.',
  },
  {
    id: 'inter',
    nombre: 'Intermitencia',
    texto: 'Cliente reporta intermitencia en el servicio, confirma SN de ONT {sn}, se realiza monitoreo en LANWAN / NCE y se tiene potencia de {potencia} dBm, modo {modo}, IP {ip}, no se tiene notificación de FM durante llamada.',
  },
  {
    id: 'masiva',
    nombre: 'Falla masiva',
    texto: 'Cliente reporta no tener navegación, confirma SN de ONT {sn}, se realiza monitoreo en LANWAN / NCE y se tiene potencia de {potencia} dBm, modo {modo}, IP {ip}, se tiene notificación de FM durante llamada, se informa al cliente.',
  },
];

const NOMBRES = { sn: 'SN', potencia: 'potencia', modo: 'modo', ip: 'tipo de IP' };

export function valoresDe(cliente) {
  return {
    sn: cliente.sn || '',
    potencia: cliente.potencia == null ? '' : String(cliente.potencia),
    modo: cliente.modo || '',
    ip: cliente.ip ? cliente.ip.replace('Dinámica', 'dinámica').replace('Fija', 'fija') : '',
  };
}

export function faltantes(texto, cliente) {
  const v = valoresDe(cliente);
  return [...new Set([...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))]
    .filter((k) => !v[k])
    .map((k) => NOMBRES[k] || k);
}

export function armarScript(texto, cliente) {
  const v = valoresDe(cliente);
  return texto.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
}
