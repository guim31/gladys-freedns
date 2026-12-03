# FreeDNS

Esta integración mantiene sus nombres **FreeDNS** ([freedns.afraid.org](https://freedns.afraid.org))
apuntando a la dirección pública de su casa. Solo gestiona FreeDNS: para No-IP,
OVHcloud DynHost, DuckDNS o Cloudflare, utilice sus propias integraciones de la
tienda.

> Desarrollada sin el hardware: sus comentarios son bienvenidos. Se ha
> desarrollado sin cuenta FreeDNS: las respuestas de error proceden del
> servicio real, las de éxito de fuentes públicas (ddclient, Home Assistant).
> Díganos cómo le funciona en
> [GitHub](https://github.com/guim31/gladys-freedns/issues).

## Lo que obtiene

- Un dispositivo por registro FreeDNS, con la última dirección aceptada por
  FreeDNS, el último resultado (al día, actualizado o el error) y la fecha de
  la última actualización.
- Un dispositivo **Dirección pública (FreeDNS)** con la IPv4 y/o la IPv6
  pública de su casa.
- Un botón **Actualizar ahora**, tres disparadores de escena, una acción de
  escena y un widget del panel.

## Antes de empezar

1. Inicie sesión en [freedns.afraid.org](https://freedns.afraid.org) y abra
   **Dynamic DNS**.
2. Para cada registro (A para IPv4, AAAA para IPv6), copie su URL de
   actualización: el enlace de la versión 2 (`https://sync.afraid.org/u/…/`,
   el «randomized update token») o la «Direct URL» de la versión 1
   (`https://freedns.afraid.org/dynamic/update.php?…`).

El token es secreto: quien lo tenga puede mover su nombre.

## Configuración

- **Tokens de actualización (IPv4, registros A)**: una entrada por registro,
  separadas por comas. Una entrada es la URL de actualización completa, o solo
  el token de la versión 2. Escriba el nombre delante para conservar el
  dispositivo y su historial si regenera el token:
  `casa.mooo.com=https://sync.afraid.org/u/…/`. Sin nombre, el dispositivo
  depende del token.
- **Tokens de actualización (IPv6, registros AAAA)**: lo mismo, para los
  registros AAAA.
- **Comprobación de la dirección pública**: frecuencia de lectura de la
  dirección pública, cada 5 minutos por defecto.
- **Idioma de los textos de la integración**: idioma de los nombres de las
  funciones (fijados al añadir un dispositivo) y de los resultados.

Guarde y luego añada los dispositivos desde la pestaña **Descubrimiento**.

## Dispositivos

| Dispositivo                 | Funciones                                                        |
| --------------------------- | ---------------------------------------------------------------- |
| `<nombre> (FreeDNS)`        | Última dirección enviada, Último resultado, Última actualización |
| Dirección pública (FreeDNS) | IPv4 pública y/o IPv6 pública (según las familias seguidas)      |

Los textos se vuelven a publicar cada 12 horas, aunque no cambien, para que
Gladys nunca los muestre como antiguos.

## Acciones

**Actualizar ahora** (pestaña Configuración): lee la dirección pública y envía
cada registro a FreeDNS, aunque no haya cambiado. El resultado aparece en
verde, o en rojo con el motivo. Como máximo una vez por minuto.

## Escenas

- **FreeDNS: dirección pública cambiada** (disparador): la dirección pública de
  la casa ha cambiado. Variables: tipo de dirección (`ipv4`, `ipv6`), nueva y
  anterior dirección.
- **FreeDNS: registro actualizado** (disparador): FreeDNS ha apuntado un
  registro a una nueva dirección. Puede elegir el registro.
- **FreeDNS: actualización fallida** (disparador): no se ha podido actualizar
  un registro, una vez por error (no en cada intento). Filtro por motivo:
  token rechazado, URL de actualización no válida, rechazado por FreeDNS, error
  de FreeDNS, FreeDNS inaccesible.
- **FreeDNS: actualizar ahora** (acción): envía cada registro; devuelve el
  número de registros al día y con error, y las direcciones públicas. Falla si
  no se ha podido actualizar ningún registro.

## Panel

El widget **FreeDNS** muestra la dirección pública, una fila por registro (su
dirección cuando FreeDNS está al día, el error en caso contrario) y la hora de
la última comprobación. Su botón **Actualizar ahora** fuerza una
actualización. Dos ajustes ocultan la dirección pública y el botón.

## Frecuencia de las llamadas a FreeDNS

afraid.org pide no hacer peticiones inútiles. La dirección pública se lee en
tres servicios de eco de IP (ipify, icanhazip, ident.me): una petición por
comprobación, y una nueva dirección debe verse en dos de ellos. Solo se llama a
FreeDNS cuando un registro debe cambiar, para un nuevo token, o con
**Actualizar ahora**. Una actualización fallida se reintenta tras 2, 4, 8…
minutos (una hora como máximo); un token rechazado espera a que cambie la
dirección o la configuración. Lo que FreeDNS ha aceptado se conserva: un
reinicio no envía nada.

## Límites

- IPv6 requiere que el contenedor de Gladys salga a internet por IPv6, lo que
  la red Docker por defecto no hace: el estado de la integración lo indica.
- Detrás de un NAT de operador (CGNAT), la dirección vista desde internet no es
  la de su router: ningún nombre DNS puede llegar a su casa así.
- Una dirección cambiada a mano en afraid.org no se detecta hasta que cambie la
  dirección pública o pulse **Actualizar ahora**.

## Solución de problemas

- «Token rechazado»: copie de nuevo la URL de actualización desde la página
  Dynamic DNS; un registro borrado y vuelto a crear recibe un nuevo token.
- «No se puede leer la dirección pública»: Gladys no tiene acceso a internet, o
  los tres servicios están bloqueados.
- Ponga `LOG_LEVEL=debug` para ver cada comprobación en los registros. Los
  tokens nunca aparecen en los registros.

## Créditos y comentarios

Sin relación con afraid.org. Informe de un problema o una idea en
[GitHub](https://github.com/guim31/gladys-freedns/issues).
