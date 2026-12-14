import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, Bot, FlaskConical, ShieldCheck } from 'lucide-react';

type Scenario = { label: string; event: string; id: string; [key: string]: string | number | number[] };

export function IoTAssistant() {
  const [items, setItems] = useState<Record<string, Scenario>>({});
  const [scenario, setScenario] = useState('silencio');
  const [question, setQuestion] = useState('¿Qué pasó y qué debería revisar primero?');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/scenarios', { signal: controller.signal }).then(async r => {
      if (!r.ok) throw new Error('No pude cargar la simulación.');
      const payload = await r.json();
      setItems(payload.scenarios);
    }).catch(e => { if (e.name !== 'AbortError') setError('Inicia el servidor privado de la demo para cargar los escenarios.'); });
    fetch('/api/health', { signal: controller.signal }).then(r => setConnected(r.ok)).catch(() => {});
    return () => controller.abort();
  }, []);

  async function ask(e: FormEvent) {
    e.preventDefault();
    if (busy || !items[scenario] || !question.trim()) return;
    setBusy(true); setAnswer(''); setError('');
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario, question }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo obtener una respuesta.');
      setAnswer(result.answer);
      setConnected(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo obtener una respuesta.');
    } finally { setBusy(false); }
  }

  const selected = items[scenario];
  const captions: Record<string, string> = {
    expectedIntervalSeconds: 'Intervalo esperado (s)', secondsSinceLastSample: 'Última lectura hace (s)',
    lastTemperatureC: 'Última temperatura (°C)', lastHumidityPct: 'Última humedad (%)',
    readingsC: 'Temperaturas de la muestra (°C)', thresholdC: 'Umbral (°C)',
  };

  return <div className="min-h-screen bg-slate-950 text-slate-100">
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-16">
      <header className="mb-10">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan-300">
          <FlaskConical size={16} /> IoT Hub / Laboratorio
        </div>
        <h1 className="text-4xl font-bold tracking-tight md:text-6xl">Asistente IoT</h1>
        <p className="mt-4 max-w-xl text-slate-300">Diagnostica lecturas de un ESP32 simulado con Qwen. Ninguna consulta controla equipos reales.</p>
        <div className="mt-5 flex flex-wrap gap-3 text-sm">
          <span className="flex items-center gap-2 rounded-full bg-emerald-950 px-3 py-1 text-emerald-200"><ShieldCheck size={15} /> Solo lectura</span>
          <span className="rounded-full bg-slate-800 px-3 py-1 text-slate-200">{connected ? 'Qwen disponible' : 'Qwen aún no confirmado'}</span>
        </div>
      </header>
      <div className="grid gap-6 md:grid-cols-[minmax(0,_2fr)_minmax(0,_3fr)]">
        <section className="rounded-2xl border border-slate-700 bg-slate-900 p-6">
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Activity size={20} /> Telemetría simulada</h2>
          <label htmlFor="scenario" className="mb-2 mt-6 block text-sm text-slate-300">Escenario</label>
          <select id="scenario" value={scenario} disabled={busy} onChange={e => { setScenario(e.target.value); setAnswer(''); setError(''); }}
            className="w-full rounded-lg border border-slate-600 bg-slate-950 p-3">
            {Object.entries(items).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
          </select>
          {selected && <>
            <p className="mt-5 text-sm text-cyan-200">{selected.id} · {selected.event}</p>
            <dl className="mt-3 divide-y divide-slate-700">
              {Object.entries(selected).filter(([key]) => captions[key]).map(([key, value]) =>
                <div key={key} className="flex flex-wrap justify-between gap-2 py-3"><dt className="text-sm text-slate-400">{captions[key]}</dt>
                  <dd className="font-mono text-sm text-slate-100">{Array.isArray(value) ? value.join(' → ') : String(value)}</dd></div>)}
            </dl>
          </>}
        </section>
        <section className="rounded-2xl border border-slate-700 bg-slate-900 p-6">
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Bot size={22} /> Consulta el diagnóstico</h2>
          <form onSubmit={ask} className="mt-6">
            <label htmlFor="question" className="mb-2 block text-sm text-slate-300">Pregunta para Qwen</label>
            <textarea id="question" value={question} maxLength={500} rows={3} onChange={e => setQuestion(e.target.value)}
              className="w-full rounded-lg border border-slate-600 bg-slate-950 p-3" />
            <button type="submit" disabled={busy || !selected || !question.trim()}
              className="mt-3 rounded-lg bg-cyan-300 px-5 py-2.5 font-semibold text-slate-950 disabled:opacity-50">
              {busy ? 'Analizando…' : 'Analizar escenario'}
            </button>
          </form>
          <div aria-live="polite" aria-busy={busy} className="mt-6 min-h-24 rounded-xl bg-slate-950 p-4 text-sm leading-relaxed text-slate-200">
            {error ? <p role="alert" className="text-rose-300">{error}</p> : answer ? <p className="whitespace-pre-wrap">{answer}</p> :
              <p className="text-slate-400">{busy ? 'El modelo está leyendo estos datos simulados.' : 'La respuesta aparecerá aquí.'}</p>}
          </div>
        </section>
      </div>
    </div>
  </div>;
}
