import { describe, it, expect } from 'vitest';
import { analizar, leerPotencia, evaluarRx } from './parser.js';
import { generarReporte, rellenar } from './plantillas.js';
import { EJEMPLO_INFO, EJEMPLO_POTENCIA } from './ejemplo.js';

describe('ejemplo Huawei', () => {
  const d = analizar(EJEMPLO_INFO, EJEMPLO_POTENCIA);
  it('usa solo el bloque INTERNET, no el de TR069', () => {
    expect(d.bloqueInternet).toBe(true);
    expect(d.ip).toBe('100.72.18.45');
  });
  it('detecta router, IP nateada (CGNAT) y PPPoE', () => {
    expect(d.modo).toBe('Router');
    expect(d.ipTipo).toBe('Nateada');
    expect(d.ipDet).toMatch(/CGNAT/);
    expect(d.acceso).toBe('PPPoE');
  });
  it('extrae datos de la ONT', () => {
    expect(d.sn).toBe('485754431A2B3C4D');
    expect(d.modelo).toBe('EG8145V5');
    expect(d.estado).toBe('En línea');
    expect(d.causa).toBe('dying-gasp');
    expect(d.vlan).toBe('200');
  });
  it('lee Rx de la ONT ignorando umbrales y OLT Rx', () => {
    expect(d.rx).toBe(-19.52);
    expect(d.tx).toBe(2.31);
    expect(d.olt).toBe(-21.4);
    expect(d.rxE.k).toBe('ok');
  });
});

describe('modo bridge e IP', () => {
  it('bridge sin IP', () => {
    const d = analizar(`Service type : INTERNET\nConnection type : IP_Bridged\nManage VLAN : 300`);
    expect(d.modo).toBe('Bridge');
    expect(d.ipTipo).toBe('');
    expect(d.ipDet).toMatch(/bridge/);
  });
  it('IP pública por DHCP = dinámica', () => {
    const d = analizar(`Connection type: IP routed\nIPv4 access type: DHCP\nIPv4 address: 187.190.33.10`);
    expect(d.ipTipo).toBe('Dinámica');
  });
  it('IP pública estática = fija', () => {
    const d = analizar(`Connection type: IP routed\nIPv4 access type: Static\nIPv4 address: 201.144.2.9\nSubnet mask: 255.255.255.248`);
    expect(d.ipTipo).toBe('Fija');
    expect(d.ip).toBe('201.144.2.9');
  });
  it('IP privada = nateada', () => {
    const d = analizar(`Modo: Router\nIP WAN: 192.168.100.20`);
    expect(d.modo).toBe('Router');
    expect(d.ipTipo).toBe('Nateada');
  });
  it('ZTE ip-host', () => {
    const d = analizar(`Host ID: 1\nCurrent IP mode: DHCP\nCurrent IP: 189.203.5.77\nCurrent mask: 255.255.255.0\nCurrent gateway: 189.203.5.1`);
    expect(d.ip).toBe('189.203.5.77');
    expect(d.ipTipo).toBe('Dinámica');
  });
});

describe('potencia', () => {
  it('ZTE show pon power attenuation', () => {
    const p = leerPotencia(`           OLT                  ONU              Attenuation
--------------------------------------------------------------------------
 up      Rx :-20.456(dbm)      Tx:2.123(dbm)        22.579(dB)
 down    Tx :6.123(dbm)        Rx:-28.234(dbm)      34.357(dB)`);
    expect(p.rx).toBe(-28.234);
    expect(p.olt).toBe(-20.456);
    expect(evaluarRx(p.rx).k).toBe('bad');
  });
  it('número suelto y coma decimal', () => {
    expect(leerPotencia('-18,7').rx).toBe(-18.7);
    expect(leerPotencia('19.5').rx).toBe(-19.5);
    expect(leerPotencia('−24.1 dBm').rx).toBe(-24.1);
  });
  it('límites del rango son inclusivos', () => {
    expect(evaluarRx(-27).k).toBe('ok');
    expect(evaluarRx(-7).k).toBe('ok');
    expect(evaluarRx(-27.01).k).toBe('bad');
    expect(evaluarRx(-6.5).k).toBe('bad');
  });
});

describe('reporte', () => {
  it('omite líneas con campos vacíos', () => {
    expect(rellenar('A: {{a}}\nB: {{b}}\nFijo', { a: '1', b: '' })).toBe('A: 1\nFijo');
  });
  it('sin navegación incluye datos y observaciones', () => {
    const d = analizar(EJEMPLO_INFO, EJEMPLO_POTENCIA);
    const r = generarReporte('sin', d, { cuenta: 'CTE-458812' });
    expect(r).toMatch(/^Falla reportada: Sin navegación/);
    expect(r).toMatch(/Potencia Rx ONT: -19.52 dBm \(dentro de rango\)/);
    expect(r).toMatch(/Tipo de IP: Nateada/);
    expect(r).toMatch(/dying-gasp/);
  });
});
