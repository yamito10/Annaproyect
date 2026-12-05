# Asistente ONT

Portal en React + Vite para monitoreo nivel 1. Se copia el texto en la NCE y en el modal se da
clic en **Pegar perfiles** y **Pegar VLAN**: cada botón pega solo lo que hay en el portapapeles
(o se selecciona el botón y se presiona Ctrl+V). Si el navegador no deja leer el portapapeles,
aparece un recuadro para pegar con Ctrl+V. Luego se escribe la potencia y con un clic se copia
el script del reporte ya rellenado.

Si la ficha copiada ya trae la tabla de VLAN, el botón VLAN la marca como incluida.

## Reglas que aplica

| En los perfiles        | Significa    |
|------------------------|--------------|
| 3D                     | Modo Router  |
| 3S                     | Modo Router e IP fija configurada en la ONT |
| 2S                     | Modo Bridge  |
| VLAN termina en 2      | IP NAT       |
| VLAN termina en 5      | IP dinámica  |
| VLAN termina en 4      | IP fija      |
| VLAN termina en 8      | IP NAT, solo con LINE PROFILE `EC_IU_IFPD_T-3_V-4_C_A_M` |
| Potencia −27 a −7 dBm  | Dentro de rango (palomita verde) |

Formato esperado: la **ficha del cliente** pegada como texto (N° SERIE, MODELO,
FRAME/SLOT/PUERTO/ONT ID, CUENTA, SERVICE PROFILE, VAS PROFILE...) más la tabla
*Service VLAN / User VLAN / Perfil Bajada...*.

- El 3D / 3S / 2S se busca solo en **VAS PROFILE**. Con 3S el tipo de IP es siempre fija.
- La VLAN es la **Service VLAN de la fila con User VLAN 400**
  (ej. `184 400 HSI_AAA ...` → 184 termina en 4 → IP fija). Las demás filas no cuentan.
- Con LINE PROFILE `EC_IU_IFPD_T-3_V-4_C_A_M` la Service VLAN también puede terminar en 8, y eso es IP NAT
  (ej. `1448 400 HSI_AAA ...` → NAT). Las reglas 2, 5 y 4 siguen igual. La fila de User VLAN 420 no cuenta.
- Si no hay fila con User VLAN 400, el tipo de IP se elige a mano.

Como respaldo también se lee el formato de tablas de la NCE (ONU Details / Service Port Info).

La **potencia Rx** se lee sola si se pega *ONU Optical Module Info* con el botón Perfiles (se suma a lo ya pegado)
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
