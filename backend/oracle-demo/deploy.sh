#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
state="${IOT_DEMO_STATE_DIR:-$HOME/iot-assistant-oracle}"
mkdir -p "$state"
exec 9>"$state/deploy.lock"
flock -n 9 || { echo 'Ya hay un despliegue en curso.'; exit 2; }
command -v node >/dev/null
command -v npm >/dev/null
cd "$root"
npm ci --prefix frontend --ignore-scripts --no-audit --no-fund
npm run build --prefix frontend
node --test backend/oracle-demo/server.test.mjs
if curl -sS --connect-timeout 2 http://127.0.0.1:5173/api/scenarios >/dev/null 2>&1; then
  echo 'El puerto 5173 ya está en uso. Si es la demo anterior, detenla antes de actualizar.' >&2
  exit 3
fi
nohup node "$root/backend/oracle-demo/server.mjs" 9>&- >"$state/server.log" 2>&1 </dev/null &
pid=$!
printf '%s\n' "$pid" >"$state/server.pid"
for ((i=0;i<20;i++)); do
  if curl -fsS http://127.0.0.1:5173/api/scenarios >/dev/null 2>&1; then break; fi
  kill -0 "$pid" 2>/dev/null || { cat "$state/server.log"; exit 4; }
  sleep 1
done
curl -fsS http://127.0.0.1:5173/asistente -o /dev/null
curl -fsS http://127.0.0.1:5173/api/health
echo
curl -fsS --max-time 100 http://127.0.0.1:5173/api/assistant -H 'Content-Type: application/json' \
  -d '{"scenario":"silencio","question":"¿Qué pasó y qué debería revisar primero?"}' |
node --input-type=module -e 'import fs from "node:fs"; const x=JSON.parse(fs.readFileSync(0,"utf8")); if(!x.answer?.trim()||!x.simulated) process.exit(5); console.log("IOT_ORACLE_SMOKE_OK", x.model, x.answer);'
