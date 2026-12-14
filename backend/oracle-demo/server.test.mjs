import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demoServer } from './server.mjs';

test('demo only serves fixtures and sends bounded, read-only context to local Ollama', async t => {
  const dist = await mkdtemp(join(tmpdir(), 'iot-demo-'));
  await mkdir(join(dist, 'assets'));
  await writeFile(join(dist, 'index.html'), '<title>Demo IoT</title>');
  let payload;
  const server = demoServer({ dist, modelFetch: async (url, options) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:11434\/api\/(tags|chat)$/);
    if (url.endsWith('/tags')) return Response.json({ models: [{ name: 'qwen3.5:9b' }] });
    payload = JSON.parse(options.body);
    return Response.json({ message: { content: 'No hay telemetría reciente. Revisa la conexión del ESP32.' } });
  }});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(dist, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (body, extraHeaders = {}) => fetch(base+'/api/assistant', {
    method: 'POST', headers: { 'content-type': 'application/json', ...extraHeaders }, body: JSON.stringify(body),
  });
  assert.equal((await fetch(base+'/', { redirect: 'manual' })).headers.get('location'), '/asistente');
  assert.match(await (await fetch(base+'/asistente')).text(), /Demo IoT/);
  assert.equal((await (await fetch(base+'/api/health')).json()).ready, true);
  assert.equal(Object.keys((await (await fetch(base+'/api/scenarios')).json()).scenarios).length, 3);
  const result = await post({ scenario: 'silencio', question: '¿Qué pasó?', readings: [1000] });
  assert.equal(result.status, 200);
  assert.equal((await result.json()).simulated, true);
  assert.equal(payload.model, 'qwen3.5:9b');
  assert.equal(payload.tools, undefined);
  assert.match(payload.messages[1].content, /210/);
  assert.doesNotMatch(payload.messages[1].content, /1000/);
  assert.equal((await post({ scenario: 'constructor', question: '?' })).status, 400);
  assert.equal((await post({ scenario: 'normal', question: 'a'.repeat(501) })).status, 400);
  assert.equal((await post({ scenario: 'normal', question: 'a'.repeat(5100) })).status, 413);
  assert.equal((await post({ scenario: 'normal', question: '?' }, { origin: 'http://outside.example' })).status, 403);
  assert.equal((await fetch(base+'/api/devices', { method: 'POST' })).status, 404);
  assert.equal((await fetch(base+'/assets/%2e%2e%2f.env')).status, 404);
  assert.equal((await fetch(base+'/terminal')).status, 404);
});
