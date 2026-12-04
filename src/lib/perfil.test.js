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
