import { describe, it, expect } from 'vitest';
import { analizarPerfiles, detectarModo, leerPotencia, estadoPotencia } from './perfil.js';
import { SCRIPTS, armarScript, faltantes } from './scripts.js';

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
    expect(t).toBe('Cliente reporta no tener navegación, Se realiza Monitoreo en LANWAN / NCE se detecta ONT online, potencia en rango, modo vlan de IP. No se tiene notificación de FM durante llamada.');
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
Alias:\t0200408140_EC_HYDRA_TECHNOLOGIES_DE_MEXICO
Service Profile:\tEC_MA5675M_400-400-400-401-N
Line Profile:\tEC_MA5675_I-200_EV-1
ONU General VAS Profile:\tEC_MA5675M_2S_2_2_V_N
ONU Service Level Profile:\talarm-policy_0
Terminal Type:\tMA5675M
Software Version:\tV8R016C00S202
SN:\t4857544383D6EA33`;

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
      expect(d.sn).toBe('4857544383D6EA33');
      expect(d.modelo).toBe('MA5675M');
      expect(d.puerto).toBe('0/2/7/4');
      expect(d.cuenta).toBe('0200408140');
      expect(d.campos.servicio).toBe('EC_MA5675M_400-400-400-401-N');
      expect(d.campos.nivel).toBe('alarm-policy_0');
    });
  }
  it('3D en el VAS Profile es Router', () => {
    const d = analizarPerfiles(NCE.replace('_2S_', '_3D_'));
    expect(d.modo).toBe('Router');
  });
  it('un 3D dentro del SN o del alias no cuenta', () => {
    const t = NCE.replace('4857544383D6EA33', '48575443AB12C_3D').replace('HYDRA', 'IMPRESION_3D').replace('_2S_', '_X_');
    expect(analizarPerfiles(t).modo).toBe('');
  });
});

// Tabla "Service Port Info" de la NCE
const SPI = `Status\tName\tAlias\tConnection Type\tInterface Information\tService Type\tVLAN ID\tService Para\tUpstream Traffic Profile\tDownstream Traffic Profile\tDNET ID\tInner VLAN ID
Fault\tVOIP152062217000844568\t\tLAN-GPON\tFrame:0/Slot:2/Port:7/ONTID:4/GEMPORT:1\tMulti-Service VLAN\t121\tUser VLAN:401\t1MB_VOIP\t1MB_VOIP\t0\t--
Fault\tHSI152062217000844568\t\tLAN-GPON\tFrame:0/Slot:2/Port:7/ONTID:4/GEMPORT:2\tMulti-Service VLAN\t124\tUser VLAN:400\t200MB_HSI\t200MB_HSI\t0\t--`;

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
    expect(d.sn).toBe('4857544383D6EA33');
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
