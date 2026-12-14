# Panel IoT + Qwen en Oracle (piloto privado)

El panel original conserva sus rutas y controles. Se agregó **Asistente IoT · Demo** en `/asistente`. En el despliegue de prueba, `/` lleva allí; el servidor local no expone la terminal ni los controles del panel original.

## Flujo
1. React carga uno de tres escenarios simulados: sensor sin datos, temperatura alta u operación normal.
2. El servidor selecciona la telemetría de ese escenario. El navegador no puede cambiar sus mediciones.
3. Node envía la pregunta y ese contexto al Ollama de la misma VM (`127.0.0.1:11434`, `qwen3.5:9b`).
4. Se muestra la explicación en español. No hay broker MQTT activo en esta demo, sensores reales, acceso a GPIO ni publicación de comandos.

## Arrancar en Linux
Requiere Node.js 24 LTS, npm, curl, flock y Ollama ya iniciado con `qwen3.5:9b`. Desde un checkout de este proyecto:

```sh
bash backend/oracle-demo/deploy.sh
```

El servidor escucha **solamente en `127.0.0.1:5173`**. No abras los puertos 5173, 11434 ni los puertos de MQTT en Oracle. Una vez que SSH funcione, usa en Termius un túnel local TCP desde `127.0.0.1:5173` a `127.0.0.1:5173` del servidor, o su equivalente con OpenSSH:

```sh
ssh -N -L 127.0.0.1:5173:127.0.0.1:5173 opc@IP_DE_LA_VM
```

Abre `http://127.0.0.1:5173/asistente` en ese mismo equipo. Usa la clave SSH de la VM, no la contraseña de Oracle Cloud. El túnel solo funciona una vez que el host de SSH sea alcanzable y te autentiques. No se configura un servicio de arranque automático en este piloto.

## Pruebas
- `node --test backend/oracle-demo/server.test.mjs`: contrato HTTP, contexto elegido en el servidor, entradas inválidas, origen y rutas desactivadas; Ollama simulado.
- El script de despliegue también verifica el modelo real, carga la página y ejecuta una consulta de extremo a extremo sobre el ESP32 simulado.
- `GET /api/health`, `GET /api/scenarios` y `POST /api/assistant` son las únicas rutas API de la demo.

## Operación
Registro del servidor y PID en `~/iot-assistant-oracle/` de la cuenta que lo ejecuta. Comprueba el PID y que corresponda a este servidor antes de detenerlo. No se cambia el plan de Oracle ni se crean instancias. Para una etapa con telemetría real, separar credenciales del código y conectar el backend en modo de solo lectura a un broker autenticado, antes de habilitar cualquier acceso adicional.

## Plan y estado del piloto (14 de diciembre de 2026)
1. **Integración:** implementada en la rama `oracle/iot-assistant-demo`, sin modificar `main`. La demo es de solo lectura y usa tres escenarios simulados.
2. **Pruebas locales:** compilar el frontend y ejecutar las pruebas del servidor. Ambas comprobaciones pasaron.
3. **Despliegue:** Oracle Run Command terminó con código 0 al desplegar `303e628f8d3d3fbb8e24a689582e1992661af3d0`. El chequeo confirmó la página, el estado `ready: true` y una respuesta real de `qwen3.5:9b` en español: el ESP32 simulado llevaba 210 segundos sin reportar y el asistente recomendó revisar la conexión y el estado del dispositivo. Código de comprobación: `IOT_ORACLE_SMOKE_OK`.
4. **Acceso privado:** confirmado que la página y Ollama escuchan solo en loopback. Desde el equipo cliente, el puerto SSH agotó el tiempo de espera; el acceso por túnel y la prueba desde el navegador del usuario quedan pendientes. No se abrieron puertos nuevos para el panel ni el modelo.
5. **Siguiente fase, fuera de este piloto:** una vez verificado el acceso privado, conectar primero un ESP32 de prueba a un MQTT autenticado y validar lectura, pérdida y recuperación de telemetría sin publicar comandos. Este despliegue no utilizó un ESP32 físico.
