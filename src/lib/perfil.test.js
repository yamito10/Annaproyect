import { describe, it, expect } from 'vitest';
import { analizarPerfiles, detectarModo, leerPotencia, estadoPotencia, leerRxDeTexto } from './perfil.js';
import { SCRIPTS, armarScript, faltantes, cargarScripts, guardarScripts } from './scripts.js';

describe('modo', () => {
  it('3D es Router y 2S es Bridge', () => {
    expect(detectarModo('Perfil: INTERNET_3D').modo).toBe('Router');
    expect(detectarModo('perfil 2s vlan 1005').modo).toBe('Bridge');
  });
  it('no confunde 13D ni 2SN', () => {
    expect(detectarModo('13D 2SN').modo).toBe('');
  });
  it('si aparecen los dos, queda sin decidir', () => {
    expect(detectarModo('3D\n2S').modo).toBe('');
  });
});

describe('VLAN', () => {
  it('termina en 2 = NAT, 5 = dinámica, 4 = fija', () => {
    expect(analizarPerfiles('VLAN 1002').ip).toBe('NAT');
    expect(analizarPerfiles('vlan:1005').ip).toBe('Dinámica');
    expect(analizarPerfiles('VID=1004').ip).toBe('Fija');
  });
  it('toma la primera VLAN con regla', () => {
    const d = analizarPerfiles('Mgmt VLAN 100\nInternet VLAN 2005');
    expect(d.vlan).toBe('2005');
    expect(d.vlans).toHaveLength(2);
  });
});

describe('ejemplo completo', () => {
  const d = analizarPerfiles(`SN: HWTC1A2B3C4D
Perfil de linea: FTTH_3D_INTERNET
Perfil de servicio: SRV_HG8145
VLAN 1005`);
  it('detecta todo', () => {
    expect(d.sn).toBe('HWTC1A2B3C4D');
    expect(d.modo).toBe('Router');
    expect(d.ip).toBe('Dinámica');
  });
});

describe('potencia', () => {
  it('lee el número y valida el rango', () => {
    expect(leerPotencia('-23')).toBe(-23);
    expect(leerPotencia('23')).toBe(-23);
    expect(leerPotencia('-19,5 dBm')).toBe(-19.5);
    expect(estadoPotencia(-23)).toBe('ok');
    expect(estadoPotencia(-27)).toBe('ok');
    expect(estadoPotencia(-7)).toBe('ok');
    expect(estadoPotencia(-28)).toBe('bad');
    expect(estadoPotencia(-5)).toBe('bad');
    expect(estadoPotencia(null)).toBe('none');
  });
});

describe('scripts', () => {
  const cliente = { sn: 'HWTC1A2B3C4D', potencia: -23, modo: 'Router', ip: 'Fija' };
  it('rellena el script de sin navegación', () => {
    expect(armarScript(SCRIPTS[0].texto, cliente)).toBe(
      'Cliente reporta no tener navegación, Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia en rango -23 dBm, modo Router vlan de IP fija. No se tiene notificación de FM durante llamada.',
    );
  });
  it('potencia fuera de rango cambia el texto', () => {
    expect(armarScript(SCRIPTS[1].texto, { ...cliente, potencia: -29 })).toMatch(/potencia fuera de rango -29 dBm/);
  });
  it('se copia aunque no haya datos, sin espacios dobles', () => {
    const t = armarScript(SCRIPTS[0].texto, {});
    expect(t).toBe('Cliente reporta no tener navegación, Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia, modo vlan de IP. No se tiene notificación de FM durante llamada.');
    expect(faltantes(SCRIPTS[0].texto, {})).toEqual(['potencia', 'modo', 'tipo de IP']);
  });
  it('corte FO en sitio lleva el SN', () => {
    const fo = SCRIPTS.find((s) => s.id === 'fo_si');
    expect(armarScript(fo.texto, cliente)).toMatch(/^Cliente reporta no tener servicio de dato, Confirma SN de ONT HWTC1A2B3C4D comenta que tiene Led LOS en rojo\./);
    expect(armarScript(fo.texto, {})).toMatch(/Confirma SN de ONT comenta/);
  });
  it('falla masiva no lleva campos', () => {
    expect(faltantes(SCRIPTS[3].texto, {})).toEqual([]);
  });
});

// Texto real copiado de la NCE (tabla Name / Value)
const NCE = `Name\tValue
Frame/Slot/Port/ONU ID:\t0/2/7/4
Alias:\t0100000001_EC_CLIENTE_DE_PRUEBA
Service Profile:\tEC_MA5675M_400-400-400-401-N
Line Profile:\tEC_MA5675_I-200_EV-1
ONU General VAS Profile:\tEC_MA5675M_2S_2_2_V_N
ONU Service Level Profile:\talarm-policy_0
Terminal Type:\tMA5675M
Software Version:\tV8R016C00S202
SN:\t48575443A1B2C3D4`;

describe('formato NCE', () => {
  const formatos = {
    tabuladores: NCE,
    espacios: NCE.replace(/\t/g, '    '),
    'una sola línea': NCE.replace(/\n/g, ' '),
    'sin dos puntos': NCE.replace(/:\t/g, '\t'),
  };
  for (const [nombre, texto] of Object.entries(formatos)) {
    it(`lee el ejemplo pegado con ${nombre}`, () => {
      const d = analizarPerfiles(texto);
      expect(d.nce).toBe(true);
      expect(d.modo).toBe('Bridge');
      expect(d.modoEv).toBe('2S en ONU General VAS Profile');
      expect(d.sn).toBe('48575443A1B2C3D4');
      expect(d.modelo).toBe('MA5675M');
      expect(d.puerto).toBe('0/2/7/4');
      expect(d.cuenta).toBe('0100000001');
      expect(d.campos.servicio).toBe('EC_MA5675M_400-400-400-401-N');
      expect(d.campos.nivel).toBe('alarm-policy_0');
    });
  }
  it('3D en el VAS Profile es Router', () => {
    const d = analizarPerfiles(NCE.replace('_2S_', '_3D_'));
    expect(d.modo).toBe('Router');
  });
  it('un 3D dentro del SN o del alias no cuenta', () => {
    const t = NCE.replace('48575443A1B2C3D4', '48575443AB12C_3D').replace('CLIENTE', 'IMPRESION_3D').replace('_2S_', '_X_');
    expect(analizarPerfiles(t).modo).toBe('');
  });
});

// Tabla "Service Port Info" de la NCE
const SPI = `Status\tName\tAlias\tConnection Type\tInterface Information\tService Type\tVLAN ID\tService Para\tUpstream Traffic Profile\tDownstream Traffic Profile\tDNET ID\tInner VLAN ID
Fault\tVOIP100000000000000001\t\tLAN-GPON\tFrame:0/Slot:2/Port:7/ONTID:4/GEMPORT:1\tMulti-Service VLAN\t121\tUser VLAN:401\t1MB_VOIP\t1MB_VOIP\t0\t--
Fault\tHSI100000000000000001\t\tLAN-GPON\tFrame:0/Slot:2/Port:7/ONTID:4/GEMPORT:2\tMulti-Service VLAN\t124\tUser VLAN:400\t200MB_HSI\t200MB_HSI\t0\t--`;

describe('VLAN ID de Service Port Info', () => {
  const casos = {
    'con encabezado y tabuladores': SPI,
    'sin encabezado': SPI.split('\n').slice(1).join('\n'),
    'copiada con espacios': SPI.replace(/\t/g, '  '),
    'junto con la tabla de detalles': NCE + '\n\n' + SPI,
  };
  for (const [nombre, texto] of Object.entries(casos)) {
    it(`toma la VLAN de internet (HSI) ${nombre}`, () => {
      const d = analizarPerfiles(texto);
      expect(d.vlans.map((v) => v.vlan)).toEqual(['121', '124']);
      expect(d.vlan).toBe('124');
      expect(d.ip).toBe('Fija');
    });
  }
  it('nunca toma User VLAN ni Inner VLAN', () => {
    const d = analizarPerfiles(SPI);
    expect(d.vlans.some((v) => ['400', '401'].includes(v.vlan))).toBe(false);
  });
  it('identifica voz e internet', () => {
    const d = analizarPerfiles(SPI);
    expect(d.vlans.map((v) => v.servicio)).toEqual(['Voz', 'Internet']);
  });
  it('ejemplo completo: Bridge, IP fija, SN y estado', () => {
    const d = analizarPerfiles(NCE.replace('Frame/Slot/Port/ONU ID:\t0/2/7/4', 'Frame/Slot/Port/ONU ID:\t0/2/7/4\tRunning Status:\tOffline') + '\n' + SPI);
    expect(d.modo).toBe('Bridge');
    expect(d.ip).toBe('Fija');
    expect(d.sn).toBe('48575443A1B2C3D4');
    expect(d.estado).toBe('Offline');
    expect(d.puerto).toBe('0/2/7/4');
  });
  it('VLAN ID terminada en 2 y 5', () => {
    expect(analizarPerfiles(SPI.replace('\t124\t', '\t1002\t')).ip).toBe('NAT');
    expect(analizarPerfiles(SPI.replace('\t124\t', '\t1005\t')).ip).toBe('Dinámica');
    expect(analizarPerfiles('VLAN ID: 125').ip).toBe('Dinámica');
  });
  it('si la VLAN de internet no termina en 2, 4 o 5, no adivina con la de voz', () => {
    const d = analizarPerfiles(SPI.replace('\t121\t', '\t122\t').replace('\t124\t', '\t120\t'));
    expect(d.ip).toBe('');
  });
});

describe('potencia desde ONU Optical Module Info', () => {
  const OPT = `Name\tValue
Module Type:\tBOSA
Rx Optical Power(dBm):\t-21.35
Rx Power Current Warning Threshold(dBm):\t[-27.000,-8.000]
Tx Optical Power(dBm):\t2.31
OLT Rx ONT Optical Power(dBm):\t-23.10`;
  it('lee la Rx de la ONT, no la de la OLT ni el umbral', () => {
    expect(leerRxDeTexto(OPT)).toBe(-21.35);
    expect(analizarPerfiles(NCE + '\n' + SPI + '\n' + OPT).rx).toBe(-21.35);
  });
  it('si la OLT Rx viene primero, igual toma la de la ONT', () => {
    expect(leerRxDeTexto('OLT Rx ONT Optical Power(dBm): -23.10\nRx Optical Power(dBm): -19.8')).toBe(-19.8);
  });
  it('variantes de escritura', () => {
    expect(leerRxDeTexto('Rx Optical Power (dBm)  -18,4')).toBe(-18.4);
    expect(leerRxDeTexto('Receive optical power(dBm): -24.01')).toBe(-24.01);
    expect(leerRxDeTexto('Potencia Rx: -22')).toBe(-22);
  });
  it('sin lectura (ONT offline muestra --)', () => {
    expect(leerRxDeTexto('Rx Optical Power(dBm):\t--')).toBe(null);
    expect(leerRxDeTexto(NCE + '\n' + SPI)).toBe(null);
  });
});

describe('potencia sin capturar', () => {
  it('no dice "en rango" si no hay potencia', () => {
    const t = armarScript(SCRIPTS[0].texto, { modo: 'Bridge', ip: 'Fija' });
    expect(t).toMatch(/se detecta ONT online, potencia, modo Bridge vlan de IP fija\./);
    expect(t).not.toMatch(/en rango/);
    expect(faltantes(SCRIPTS[0].texto, { modo: 'Bridge', ip: 'Fija' })).toEqual(['potencia']);
  });
});

describe('scripts editables', () => {
  const memoria = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m };
  };
  it('sin nada guardado usa los originales', () => {
    expect(cargarScripts(memoria())).toBe(SCRIPTS);
    expect(cargarScripts(undefined)).toBe(SCRIPTS);
  });
  it('guarda y vuelve a cargar cambios', () => {
    const st = memoria();
    const nueva = [...SCRIPTS, { id: 'c1', nombre: 'Prueba', texto: 'Hola {sn}' }];
    expect(guardarScripts(st, nueva)).toBe(true);
    expect(cargarScripts(st)).toEqual(nueva);
  });
  it('si se dejan como los originales, borra lo guardado', () => {
    const st = memoria();
    guardarScripts(st, [{ id: 'x', nombre: 'X', texto: 'Y' }]);
    guardarScripts(st, SCRIPTS.map((s) => ({ ...s })));
    expect(st.m.size).toBe(0);
  });
  it('datos dañados no rompen la página', () => {
    const st = memoria();
    st.setItem('asistente-ont.scripts.v1', '{roto');
    expect(cargarScripts(st)).toBe(SCRIPTS);
    const falla = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(cargarScripts(falla)).toBe(SCRIPTS);
    expect(guardarScripts(falla, SCRIPTS)).toBe(false);
  });
});

describe('script de intermitencia', () => {
  const VIEJO = 'Cliente reporta presentar intermitencia en servicio de datos, indica se presenta como desconexiones constantes en el servicio. Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia {rango} {potencia}, modo {modo} vlan de IP {ip}. No se tiene notificación de FM durante llamada.';
  const inter = () => SCRIPTS.find((s) => s.id === 'inter');
  it('texto nuevo sin datos', () => {
    expect(armarScript(inter().texto, {})).toBe('Cliente reporta presentar intermitencia en servicio de datos, indica se presenta como desconexiones constantes en el servicio. Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia, modo vlan de IP. No se tiene notificación de FM durante llamada. No se detectan caídas del medio recientemente. De su apoyo con revisión.');
  });
  it('texto nuevo con datos', () => {
    expect(armarScript(inter().texto, { potencia: -23, modo: 'Router', ip: 'NAT' })).toBe('Cliente reporta presentar intermitencia en servicio de datos, indica se presenta como desconexiones constantes en el servicio. Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia en rango -23 dBm, modo Router vlan de IP NAT. No se tiene notificación de FM durante llamada. No se detectan caídas del medio recientemente. De su apoyo con revisión.');
  });
  const conGuardado = (lista) => { const m = new Map([['asistente-ont.scripts.v1', JSON.stringify(lista)]]); return { getItem: (k) => m.get(k) ?? null }; };
  it('quien guardó scripts sin editar intermitencia recibe el texto nuevo', () => {
    const guardada = [...SCRIPTS.map((s) => (s.id === 'inter' ? { ...s, texto: VIEJO } : s)), { id: 'c1', nombre: 'Mío', texto: 'x' }];
    const l = cargarScripts(conGuardado(guardada));
    expect(l.find((s) => s.id === 'inter').texto).toBe(inter().texto);
    expect(l.find((s) => s.id === 'c1').texto).toBe('x');
  });
  it('quien editó intermitencia conserva su versión', () => {
    const guardada = SCRIPTS.map((s) => (s.id === 'inter' ? { ...s, texto: 'Mi versión' } : s));
    expect(cargarScripts(conGuardado(guardada)).find((s) => s.id === 'inter').texto).toBe('Mi versión');
  });
});

// Formato de la ficha del sistema (datos ficticios)
const FICHA = `N° SERIE 485754435CCCD4A5
OLT FRACCIONAMIENTO_EJEMPLO_2_VSA
FRAME/SLOT/PUERTO/ONT ID 3/1/11/16
IP OLT 10.0.0.4
IP ONT 10.0.0.135
 
NOMBRE CLIENTE DE PRUEBA
CUENTA 0100000002
MODELO HG8145V5
LINE PROFILE EC_IU_IFPD_T-3_V-4_C_A_M
SERVICE PROFILE EC_8145_420-420-420-420-401
 
VAS PROFILE EC_8145_3D_3_3_3_V_A_M
VER SOFTWARE V5R022C00S298
IP WAN 1 10.0.0.135

Service VLAN User VLAN Perfil Bajada Perfil Subida GEMPORTID Acción Quitar/Agregar Megas
182 420 HSI_AAA HSI_AAA 0  No disponible
184 400 HSI_AAA HSI_AAA 0  No disponible
3281 401 1MB_VOIP 1MB_VOIP 1  No disponible`;

describe('formato ficha del sistema', () => {
  const variantes = {
    'tal cual': FICHA,
    'con tabuladores': FICHA.replace(/ (?=\S)/g, '\t'),
    'con dos puntos': FICHA.replace(/^(N° SERIE|OLT|CUENTA|MODELO|VAS PROFILE|SERVICE PROFILE) /gm, '$1: '),
    'con saltos de Windows': FICHA.replace(/\n/g, '\r\n'),
    'sin encabezado de la tabla': FICHA.replace(/^Service VLAN.*\n/m, ''),
  };
  for (const [nombre, texto] of Object.entries(variantes)) {
    it(`lee todo ${nombre}`, () => {
      const d = analizarPerfiles(texto);
      expect(d.formato).toBe('ficha');
      expect(d.modo).toBe('Router');
      expect(d.modoEv).toBe('3D en VAS PROFILE');
      expect(d.vlan).toBe('184');
      expect(d.ip).toBe('Fija');
      expect(d.sn).toBe('485754435CCCD4A5');
      expect(d.modelo).toBe('HG8145V5');
      expect(d.puerto).toBe('3/1/11/16');
      expect(d.cuenta).toBe('0100000002');
    });
  }
  it('lee todas las filas de la tabla', () => {
    const d = analizarPerfiles(FICHA);
    expect(d.vlans.map((v) => `${v.vlan}/${v.userVlan}/${v.servicio}`)).toEqual(['182/420/Internet', '184/400/Internet', '3281/401/Voz']);
  });
  it('2S en VAS PROFILE es Bridge', () => {
    expect(analizarPerfiles(FICHA.replace('_3D_', '_2S_')).modo).toBe('Bridge');
  });
  it('el 3D o 2S de otros campos no cuenta (nombre, serie, line profile)', () => {
    const t = FICHA.replace('_3D_', '_X_').replace('CLIENTE DE PRUEBA', 'IMPRESIONES 3D').replace('LINE PROFILE EC_IU', 'LINE PROFILE EC_2S_IU');
    expect(analizarPerfiles(t).modo).toBe('');
  });
  it('manda la fila de User VLAN 400 aunque no sea la primera ni la única HSI', () => {
    const d = analizarPerfiles(FICHA);
    expect(d.vlan).toBe('184');
    expect(d.ip).toBe('Fija');
  });
  it('Service VLAN de la User VLAN 400 terminada en 2 o 5', () => {
    expect(analizarPerfiles(FICHA.replace('184 400', '1002 400')).ip).toBe('NAT');
    expect(analizarPerfiles(FICHA.replace('184 400', '185 400')).ip).toBe('Dinámica');
  });
  it('ignora voz, gestión y otras VLAN aunque terminen en 2, 4 o 5', () => {
    const t = FICHA.replace('184 400', '190 400').replace('3281 401', '3285 401') + '\n4002 4000 MGMT MGMT 2  No disponible';
    const d = analizarPerfiles(t);
    expect(d.vlan).toBe('190');
    expect(d.ip).toBe('');
  });
  it('sin User VLAN 400 no adivina', () => {
    const d = analizarPerfiles(FICHA.replace('184 400', '184 410'));
    expect(d.vlan).toBe('');
    expect(d.ip).toBe('');
  });
  it('variantes de la etiqueta de serie', () => {
    expect(analizarPerfiles(FICHA.replace('N° SERIE', 'No. SERIE')).sn).toBe('485754435CCCD4A5');
    expect(analizarPerfiles(FICHA.replace('N° SERIE', 'Número de serie')).sn).toBe('485754435CCCD4A5');
  });
});

// Escenario LINE PROFILE EC_IU_IFPD_T-3_V-4_C_A_M: la Service VLAN puede terminar en 8 = NAT (datos ficticios)
const FICHA_8 = `N° SERIE\t48575443B2C3D4E5 ONT Huawei
OLT\tOLT_EJEMPLO_MTY
FRAME/SLOT/PUERTO/ONT ID\t3/14/12/2
IP OLT\t10.0.0.140
IP ONT\t10.0.0.128
NOMBRE\tCLIENTE DE PRUEBA DOS
CUENTA\t0100000003
MODELO\tHG8145V5
LINE PROFILE\tEC_IU_IFPD_T-3_V-4_C_A_M
SERVICE PROFILE\tEC_8145_420-420-420-420-401
VAS PROFILE\tEC_8145_3D_3_3_3_V_A_M
VER SOFTWARE\tV5R022C00S298
IP WAN 1\t10.0.0.128
IP WAN 2\t
DNS

Service VLAN\tUser VLAN\tPerfil Bajada\tPerfil Subida\tGEMPORTID\tAcción\tQuitar/Agregar Megas
361\t401\t1MB_VOIP\t1MB_VOIP\t1\t\tNo disponible
1442\t420\tHSI_AAA\tHSI_AAA\t0\t\tNo disponible
1448\t400\tHSI_AAA\tHSI_AAA\t0\t\tNo disponible`;

describe('LINE PROFILE EC_IU_IFPD_T-3_V-4_C_A_M: terminación 8 = NAT', () => {
  it('ejemplo real: User VLAN 400 -> 1448 termina en 8 -> NAT', () => {
    const d = analizarPerfiles(FICHA_8);
    expect(d.formato).toBe('ficha');
    expect(d.vlan).toBe('1448');
    expect(d.ip).toBe('NAT');
    expect(d.ipRegla).toBe('8');
    expect(d.modo).toBe('Router');
    expect(d.sn).toBe('48575443B2C3D4E5');
    expect(d.cuenta).toBe('0100000003');
  });
  it('no toma la fila de User VLAN 420 (1442)', () => {
    expect(analizarPerfiles(FICHA_8).vlan).not.toBe('1442');
    // aunque la 420 termine en 8 y la 400 en 4, manda la 400
    const t = FICHA_8.replace('1442\t420', '1448\t420').replace('1448\t400', '1444\t400');
    expect(analizarPerfiles(t).vlan).toBe('1444');
    expect(analizarPerfiles(t).ip).toBe('Fija');
  });
  it('con ese LINE PROFILE se mantienen las reglas 2, 5 y 4', () => {
    expect(analizarPerfiles(FICHA_8.replace('1448\t400', '1442\t400')).ip).toBe('NAT');
    expect(analizarPerfiles(FICHA_8.replace('1448\t400', '1445\t400')).ip).toBe('Dinámica');
    expect(analizarPerfiles(FICHA_8.replace('1448\t400', '1444\t400')).ip).toBe('Fija');
    expect(analizarPerfiles(FICHA_8.replace('1448\t400', '1442\t400')).ipRegla).toBe('');
  });
  it('con otro LINE PROFILE la terminación 8 no es NAT', () => {
    const d = analizarPerfiles(FICHA_8.replace('EC_IU_IFPD_T-3_V-4_C_A_M', 'EC_IU_V-1_A'));
    expect(d.vlan).toBe('1448');
    expect(d.ip).toBe('');
  });
  it('acepta el LINE PROFILE con dos puntos, espacios o minúsculas', () => {
    expect(analizarPerfiles(FICHA_8.replace('LINE PROFILE\tEC_IU_IFPD_T-3_V-4_C_A_M', 'LINE PROFILE: ec_iu_ifpd_t-3_v-4_c_a_m ')).ip).toBe('NAT');
  });
  it('también aplica al formato de tablas de la NCE', () => {
    const nce = 'Line Profile:\tEC_IU_IFPD_T-3_V-4_C_A_M\nONU General VAS Profile:\tEC_8145_3D_3_3_3_V_A_M\nTerminal Type:\tHG8145V5\n\n'
      + 'Status\tName\tService Type\tVLAN ID\tService Para\nNormal\tHSI1\tMulti-Service VLAN\t1448\tUser VLAN:400';
    const d = analizarPerfiles(nce);
    expect(d.vlan).toBe('1448');
    expect(d.ip).toBe('NAT');
  });
});

describe('tabla de VLAN pegada sola (botón VLAN)', () => {
  const TABLA = 'Service VLAN\tUser VLAN\tPerfil Bajada\tPerfil Subida\tGEMPORTID\tAcción\tQuitar/Agregar Megas\n361\t401\t1MB_VOIP\t1MB_VOIP\t1\t\tNo disponible\n1442\t420\tHSI_AAA\tHSI_AAA\t0\t\tNo disponible\n184\t400\tHSI_AAA\tHSI_AAA\t0\t\tNo disponible';
  it('lee la User VLAN 400 sin la ficha', () => {
    const d = analizarPerfiles(TABLA);
    expect(d.tablaVlan).toBe(true);
    expect(d.vlans.length).toBe(3);
    expect(d.vlan).toBe('184');
    expect(d.ip).toBe('Fija');
  });
  it('perfiles y tabla pegados por separado se combinan', () => {
    const perfiles = FICHA.split('\nService VLAN')[0];
    const d = analizarPerfiles(perfiles + '\n\n' + TABLA);
    expect(d.formato).toBe('ficha');
    expect(d.modo).toBe('Router');
    expect(d.vlan).toBe('184');
    expect(d.ip).toBe('Fija');
  });
  it('la ficha sin tabla no inventa VLAN', () => {
    const d = analizarPerfiles(FICHA.split('\nService VLAN')[0]);
    expect(d.vlans).toEqual([]);
    expect(d.ip).toBe('');
  });
});

// 3S = Router con IP fija configurada en la ONT (datos ficticios)
const FICHA_3S = `N° SERIE\t48575443C1D2E3F4 ONT Huawei
OLT\tOLT_EJEMPLO_PUE
FRAME/SLOT/PUERTO/ONT ID\t3/3/0/55
IP OLT\t10.0.0.20
IP ONT\t10.0.0.245
NOMBRE\tEMPRESA DE PRUEBA
CUENTA\t0100000004
MODELO\tHG8145V5
LINE PROFILE\tEC_8145_I-50_EV-1
SERVICE PROFILE\tEC_8145_400-400-400-401-N
VAS PROFILE\tEC_8145_3S_3_3_V_N
VER SOFTWARE\tV5R022C00S298
IP WAN 1\t10.0.0.245
IP WAN 2`;

describe('3S en VAS PROFILE', () => {
  it('es modo Router e IP fija aunque no se pegue la VLAN', () => {
    const d = analizarPerfiles(FICHA_3S);
    expect(d.modo).toBe('Router');
    expect(d.modoEv).toBe('3S en VAS PROFILE');
    expect(d.ip).toBe('Fija');
    expect(d.ipPor3S).toBe(true);
    expect(d.sn).toBe('48575443C1D2E3F4');
  });
  it('con la VLAN pegada sigue siendo IP fija', () => {
    const d = analizarPerfiles(FICHA_3S + '\n\nService VLAN\tUser VLAN\tPerfil Bajada\n184\t400\tHSI_AAA');
    expect(d.vlan).toBe('184');
    expect(d.ip).toBe('Fija');
  });
  it('3D y 2S no cambian', () => {
    expect(analizarPerfiles(FICHA_3S.replace('_3S_', '_3D_')).modo).toBe('Router');
    expect(analizarPerfiles(FICHA_3S.replace('_3S_', '_3D_')).ip).toBe('');
    expect(analizarPerfiles(FICHA_3S.replace('_3S_', '_2S_')).modo).toBe('Bridge');
    expect(analizarPerfiles(FICHA_3S.replace('_3S_', '_2S_')).ipPor3S).toBe(false);
  });
  it('formato NCE y texto libre también reconocen 3S', () => {
    expect(analizarPerfiles('ONU General VAS Profile:\tEC_8145_3S_3_3_V_N\nTerminal Type:\tHG8145V5\nLine Profile:\tEC_8145_I-50_EV-1').modo).toBe('Router');
    expect(detectarModo('perfil EC_8145_3S_3_3_V_N').modo).toBe('Router');
  });
});
