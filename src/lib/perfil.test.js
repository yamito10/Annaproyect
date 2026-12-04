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
  it('en el ejemplo no hay VLAN terminada en 2, 5 o 4', () => {
    const d = analizarPerfiles(NCE);
    expect(d.ip).toBe('');
    expect(d.vlans.map((v) => v.vlan)).toEqual(['400', '401', '200']);
  });
  it('3D en el VAS Profile es Router', () => {
    const d = analizarPerfiles(NCE.replace('_2S_', '_3D_'));
    expect(d.modo).toBe('Router');
  });
  it('un 3D dentro del SN o del alias no cuenta', () => {
    const t = NCE.replace('4857544383D6EA33', '48575443AB12C_3D').replace('HYDRA', 'IMPRESION_3D').replace('_2S_', '_X_');
    expect(analizarPerfiles(t).modo).toBe('');
  });
  it('VLAN dentro del Service Profile', () => {
    const d = analizarPerfiles(NCE.replace('400-400-400-401', '1005'));
    expect(d.vlan).toBe('1005');
    expect(d.ip).toBe('Dinámica');
  });
});
