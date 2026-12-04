# Asistente ONT

Portal en React + Vite para monitoreo nivel 1. Se pegan los perfiles de la ONT en un modal,
se escribe la potencia, y con un clic se copia el script del reporte ya rellenado.

## Reglas que aplica

| En los perfiles        | Significa    |
|------------------------|--------------|
| 3D                     | Modo Router  |
| 2S                     | Modo Bridge  |
| VLAN ID termina en 2   | IP NAT       |
| VLAN ID termina en 5   | IP dinámica  |
| VLAN ID termina en 4   | IP fija      |
| Potencia −27 a −7 dBm  | Dentro de rango (palomita verde) |

Formato esperado: la tabla **Name / Value de la NCE** copiada como texto
(Service Profile, Line Profile, ONU General VAS Profile, Terminal Type, SN...).
El 3D / 2S se busca solo en los perfiles (primero en *ONU General VAS Profile*),
nunca en el SN ni en el alias, y la VLAN en la columna **VLAN ID** de *Service Port Info* (fila HSI / internet;
se ignoran VOIP, *User VLAN* e *Inner VLAN ID*).
También se leen el equipo, el F/S/P/ONU y la cuenta (inicio del alias).

La **potencia Rx** se lee sola si se pega también *ONU Optical Module Info*
(`Rx Optical Power(dBm)`; se ignoran *OLT Rx ONT Optical Power* y los umbrales).
También se puede escribir a mano. Si no hay potencia, el script no dice "en rango".

Si algo no se detecta, se elige a mano en el mismo modal.

Los **scripts se editan desde la página** (botón *Editar scripts*): cambiar nombre y texto,
agregar, eliminar, ordenar y restaurar los originales. Los cambios se guardan en el
navegador de quien los edita (localStorage).

## Uso

```bash
npm install
npm run dev     # desarrollo en http://localhost:5173
npm run build   # genera dist/ para subir a un servidor
npm test        # pruebas de las reglas y los scripts
```

## Dónde cambiar cosas

- `src/lib/scripts.js`: textos originales de los scripts. Campos: `{potencia}`, `{rango}`, `{modo}`, `{ip}`, `{sn}`. Los scripts se copian aunque falten datos.
- `src/lib/perfil.js`: reglas de detección y rango de potencia.
