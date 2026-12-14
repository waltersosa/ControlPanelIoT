import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const MODEL = 'qwen3.5:9b';
const OLLAMA = 'http://127.0.0.1:11434';
const DIST = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
export const scenarios = Object.freeze({
  silencio: { label: 'Sensor sin datos', id: 'esp32-aula', expectedIntervalSeconds: 30, secondsSinceLastSample: 210, lastTemperatureC: 24.2, lastHumidityPct: 58, event: 'sin telemetría por más de 120 segundos' },
  calor: { label: 'Temperatura alta', id: 'esp32-lab', readingsC: [25.2, 26.1, 31.0, 33.4], thresholdC: 30, event: 'dos lecturas consecutivas sobre el umbral' },
  normal: { label: 'Operación normal', id: 'esp32-aula', readingsC: [23.8, 24.1, 24.2], thresholdC: 30, secondsSinceLastSample: 18, event: 'sin alertas en la muestra' },
});
const mime = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', ico: 'image/x-icon' };

function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 4096) {
      const err = new Error('Solicitud demasiado grande.');
      err.status = 413;
      req.resume();
      throw err;
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function demoServer({ modelFetch = fetch, dist = DIST } = {}) {
  let busy = false;
  return createServer({ requestTimeout: 12000, headersTimeout: 8000, connectionsCheckingInterval: 1000 }, async (req, res) => {
    const host = req.headers.host ?? '';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
    if (!/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host) ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return json(res, 403, { error: 'Este panel solo está disponible por acceso local o túnel privado.' });
    }
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (req.method === 'GET' && pathname === '/api/health') {
      try {
        const status = await modelFetch(OLLAMA + '/api/tags', { signal: AbortSignal.timeout(3000) });
        const data = status.ok ? await status.json() : {};
        const ready = data.models?.some(item => item.name === MODEL) ?? false;
        return json(res, ready ? 200 : 503, { app: 'panel-iot-demo', model: MODEL, ready, mode: 'simulated-read-only' });
      } catch { return json(res, 503, { app: 'panel-iot-demo', model: MODEL, ready: false }); }
    }
    if (req.method === 'GET' && pathname === '/api/scenarios') return json(res, 200, { scenarios });
    if (req.method === 'POST' && pathname === '/api/assistant') {
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return json(res, 415, { error: 'Envía JSON.' });
      if (Number(req.headers['content-length']) > 4096) return json(res, 413, { error: 'Solicitud demasiado grande.' });
      let body;
      try { body = await readJson(req); }
      catch (e) { return json(res, e.status || 400, { error: e.status ? e.message : 'JSON inválido.' }); }
      const { scenario, question } = body ?? {};
      if (typeof scenario !== 'string' || !Object.hasOwn(scenarios, scenario) ||
          typeof question !== 'string' || !question.trim() || question.length > 500) {
        return json(res, 400, { error: 'Elige un escenario válido y escribe una pregunta de hasta 500 caracteres.' });
      }
      if (busy) return json(res, 429, { error: 'El asistente está respondiendo otra consulta. Intenta de nuevo.' });
      busy = true;
      try {
        const result = await modelFetch(OLLAMA + '/api/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90000),
          body: JSON.stringify({
            model: MODEL, stream: false, think: false, keep_alive: '5m',
            messages: [
              { role: 'system', content: 'Asistente IoT de solo lectura. Responde en español, en máximo 3 frases. Usa solo la telemetría simulada proporcionada. Distingue hechos de hipótesis. No afirmes haber visto sensores reales ni haber ejecutado acciones. No tienes herramientas ni control de dispositivos.' },
              { role: 'user', content: 'Datos simulados: ' + JSON.stringify(scenarios[scenario]) + '\nPregunta: ' + question.trim() },
            ],
            options: { num_ctx: 4096, num_predict: 180, temperature: 0.2 },
          }),
        });
        if (!result.ok) return json(res, 502, { error: 'Ollama no pudo responder. Revisa que el modelo esté cargado en la VM.' });
        const data = await result.json();
        const answer = data.message?.content?.trim();
        if (!answer) return json(res, 502, { error: 'El modelo no devolvió texto.' });
        return json(res, 200, { answer, model: MODEL, scenario, simulated: true });
      } catch (e) {
        return json(res, e?.name === 'TimeoutError' ? 504 : 502, { error: 'No pude obtener una respuesta de Ollama. Intenta de nuevo.' });
      } finally { busy = false; }
    }
    if (req.method === 'GET' && pathname === '/') { res.writeHead(302, { Location: '/asistente' }); return res.end(); }
    if (req.method === 'GET' && (pathname === '/asistente' || /^\/assets\/[A-Za-z0-9_.-]+$/.test(pathname))) {
      const file = pathname === '/asistente' ? 'index.html' : pathname.slice(1);
      const type = file === 'index.html' ? 'text/html; charset=utf-8' : mime[file.split('.').at(-1)];
      if (!type) return json(res, 404, { error: 'Archivo no encontrado.' });
      try { const bytes = await readFile(resolve(dist, file)); res.writeHead(200, { 'Content-Type': type }); return res.end(bytes); }
      catch { return json(res, 404, { error: 'Archivo no encontrado. Compila el frontend.' }); }
    }
    return json(res, 404, { error: 'Ruta no disponible en el modo demo.' });
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  demoServer().listen(5173, '127.0.0.1', () => console.log('Demo IoT en 127.0.0.1:5173/asistente'));
}
