// Scripts que se copian con un clic.
// Para cambiar un texto, edita "texto". Campos que se rellenan solos:
//   {potencia}  potencia de la ONT, por ejemplo -23 dBm
//   {rango}     "en rango" o "fuera de rango", según la potencia capturada
//   {modo}      Router o Bridge
//   {ip}        NAT, dinámica o fija
//   {sn}        número de serie de la ONT
// Si un dato no está capturado, el script se copia igual y ese campo queda vacío.

export const SCRIPTS = [
  {
    id: 'sin',
    nombre: 'Sin navegación',
    texto: 'Cliente reporta no tener navegación, Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia {rango} {potencia}, modo {modo} vlan de IP {ip}. No se tiene notificación de FM durante llamada.',
  },
  {
    id: 'lenta',
    nombre: 'Navegación lenta',
    texto: 'Cliente reporta presentar navegación lenta, Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia {rango} {potencia}, modo {modo} vlan de IP {ip}. No se tiene notificación de FM durante llamada.',
  },
  {
    id: 'inter',
    nombre: 'Intermitencia',
    texto: 'Cliente reporta presentar intermitencia en servicio de datos, indica se presenta como desconexiones constantes en el servicio. Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia {rango} {potencia}, modo {modo} vlan de IP {ip}. No se tiene notificación de FM durante llamada.',
  },
  {
    id: 'masiva',
    nombre: 'Falla masiva',
    texto: 'Cliente reporta no tener servicio de internet, se realiza monitoreo en herramienta UX y se detecta offline con alarma de LOS. Se confirma en plataforma NOC FM en curso por corte en OLT.',
  },
];

const NOMBRES = { sn: 'SN', potencia: 'potencia', modo: 'modo', ip: 'tipo de IP' };

export function valoresDe(cliente) {
  const p = cliente.potencia;
  const fuera = p != null && (p < -27 || p > -7);
  return {
    sn: cliente.sn || '',
    potencia: p == null ? '' : `${p} dBm`,
    rango: fuera ? 'fuera de rango' : 'en rango',
    modo: cliente.modo || '',
    ip: cliente.ip ? cliente.ip.replace('Dinámica', 'dinámica').replace('Fija', 'fija') : '',
  };
}

// Campos del script que quedaron vacíos (solo para avisar; el script se copia igual)
export function faltantes(texto, cliente) {
  const v = valoresDe(cliente);
  return [...new Set([...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))]
    .filter((k) => !v[k])
    .map((k) => NOMBRES[k] || k);
}

export function armarScript(texto, cliente) {
  const v = valoresDe(cliente);
  return texto
    .replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.])/g, '$1')
    .trim();
}
