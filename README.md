# Asistente ONT

Portal en React + Vite para monitoreo nivel 1. Se pegan los perfiles de la ONT en un modal,
se escribe la potencia, y con un clic se copia el script del reporte ya rellenado.

## Reglas que aplica

| En los perfiles        | Significa    |
|------------------------|--------------|
| 3D                     | Modo Router  |
| 2S                     | Modo Bridge  |
| VLAN termina en 2      | IP NAT       |
| VLAN termina en 5      | IP dinámica  |
| VLAN termina en 4      | IP fija      |
| Potencia −27 a −7 dBm  | Dentro de rango (palomita verde) |

Si algo no se detecta, se elige a mano en el mismo modal.

## Uso

```bash
npm install
npm run dev     # desarrollo en http://localhost:5173
npm run build   # genera dist/ para subir a un servidor
npm test        # pruebas de las reglas y los scripts
```

## Dónde cambiar cosas

- `src/lib/scripts.js`: textos de los scripts. Campos: `{potencia}`, `{rango}`, `{modo}`, `{ip}`, `{sn}`. Los scripts se copian aunque falten datos.
- `src/lib/perfil.js`: reglas de detección y rango de potencia.
