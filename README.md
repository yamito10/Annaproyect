# Diagnóstico ONT

Portal en React para apoyar el monitoreo nivel 1: se pega la información técnica cruda
de la OLT/ONT y la potencia, y el portal detecta:

- **Modo de la ONT**: Router o Bridge (usa solo el bloque WAN de INTERNET, ignora TR069/VOIP).
- **Tipo de IP**: Nateada (privada o CGNAT 100.64/10), Dinámica (DHCP/PPPoE) o Fija (estática).
- **Potencia Rx**: dentro de rango entre −27 y −7 dBm (límites incluidos).
- SN, equipo, estado, última causa de caída, VLAN.

Cada detección muestra la línea que la originó y se puede corregir a mano.
Los botones de situación (Sin navegación, Navegación lenta, Intermitencia, Falla masiva)
generan el texto listo para copiar a la herramienta de reportes.

## Uso

```bash
npm install
npm run dev     # desarrollo
npm run build   # genera dist/ (se puede abrir desde cualquier servidor estático)
npm test        # pruebas del motor de análisis
```

## Dónde cambiar cosas

- `src/lib/plantillas.js`: plantillas de cada situación (aquí va el script oficial).
- `src/lib/parser.js`: reglas de detección y rango de potencia (`RANGO`).
- `src/lib/ejemplo.js`: caso de ejemplo que se carga al abrir.
