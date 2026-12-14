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
