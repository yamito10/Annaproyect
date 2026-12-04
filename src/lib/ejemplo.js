// Salida de ejemplo (OLT Huawei MA5800) para mostrar cómo trabaja el portal.
export const EJEMPLO_INFO = `MA5800-X15(config-if-gpon-0/1)# display ont info 3 12
  F/S/P                   : 0/1/3
  ONT-ID                  : 12
  Control flag            : active
  Run state               : online
  Config state            : normal
  Match state             : match
  SN                      : 485754431A2B3C4D (HWTC-1A2B3C4D)
  Description             : CTE-458812
  Last down cause         : dying-gasp
  Last down time          : 2026-12-03 07:52:10-06:00
  Last up time            : 2026-12-03 08:14:22-06:00
  ONT distance(m)         : 2310

MA5800-X15(config-if-gpon-0/1)# display ont version 3 12
  Vendor-ID               : HWTC
  Equipment-ID            : EG8145V5

MA5800-X15(config-if-gpon-0/1)# display ont wan-info 3 12
  ------------------------------------------------------------
  Index                    : 1
  Name                     : 1_TR069_R_VID_100
  Service type             : TR069
  Connection type          : IP routed
  IPv4 Connection status   : Connected
  IPv4 access type         : DHCP
  IPv4 address             : 10.20.14.77
  Manage VLAN              : 100
  NAT switch               : Disable
  ------------------------------------------------------------
  Index                    : 2
  Name                     : 2_INTERNET_R_VID_200
  Service type             : INTERNET
  Connection type          : IP routed
  IPv4 Connection status   : Connected
  IPv4 access type         : PPPoE
  IPv4 address             : 100.72.18.45
  Subnet mask              : 255.255.255.255
  Default gateway          : 100.72.0.1
  Manage VLAN              : 200
  NAT switch               : Enable`;

export const EJEMPLO_POTENCIA = `MA5800-X15(config-if-gpon-0/1)# display ont optical-info 3 12
  Rx optical power(dBm)                  : -19.52
  Rx power current warning threshold(dBm): [-27.000,-8.000]
  Tx optical power(dBm)                  : 2.31
  OLT Rx ONT optical power(dBm)          : -21.40`;
