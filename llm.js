// Three free brains: WebLLM (GPU), wllama (CPU, any recent phone) or your own local server.
import { CPU_MODELS, loadCPU } from './cpu.js';
import { fitMessages } from './lib.js';
const CDN = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js';

export { CPU_MODELS };
export const hasWebGPU = async () => !!(await navigator.gpu?.requestAdapter().catch(() => null));

export const MODELS = [
  ['Qwen2.5-0.5B-Instruct-q4f16_1-MLC', 'Lite: Qwen 0.5B (kamzor phone)'],
  ['Llama-3.2-1B-Instruct-q4f16_1-MLC', 'Balanced: Llama 1B'],
  ['Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 'Better: Qwen 1.5B (6GB+ RAM)'],
  ['Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC', 'Coder: Qwen Coder 1.5B'],
];

let cpu = null, engine = null, worker = null, server = null, abort = null;
export const isCPU = () => !!cpu;
export const ready = () => !!(cpu || engine || server);
export const label = () => server ? `Local server: ${server.model}` : cpu ? cpu.name : engine ? engine.modelName : 'AI model load nahi';

export async function loadBrowserModel(id, onProgress) {
  if (id.startsWith('cpu:')) {
    unload();
    cpu = await loadCPU(id, onProgress);
    return;
  }
  if (!navigator.gpu) throw new Error('Is browser mein WebGPU nahi. Android par latest Chrome use karein.');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('WebGPU adapter nahi mila. Ye phone on-device model nahi chala sakta.');
  if (!adapter.features.has('shader-f16')) id = id.replace('q4f16_1', 'q4f32_1');
  const { CreateWebWorkerMLCEngine } = await import(CDN);
  unload();
  worker = new Worker('llm-worker.js', { type: 'module' });
  const e = await CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: p => onProgress(p.text, p.progress) });
  e.modelName = id.split('-Instruct')[0];
  engine = e;
}

export async function useServer(url, model) {
  const base = url.trim().replace(/\/+$/, '');
  const r = await fetch(`${base}/v1/models`);
  if (!r.ok) throw new Error(`Server ne ${r.status} diya`);
  unload();
  server = { base, model: model.trim() || (await r.json()).data?.[0]?.id || 'local' };
}

export function unload() {
  worker?.terminate();
  cpu?.exit();
  cpu = worker = engine = server = null;
}

export function stop() {
  abort?.abort();
  engine?.interruptGenerate();
}

export async function generate(messages, onText = () => {}) {
  let out = '';
  if (cpu) {
    abort = new AbortController();
    try { return await cpu.generate(fitMessages(messages), onText, abort.signal); }
    catch (e) { if (e.name === 'StallError') unload(); throw e; }
  }
  if (engine) {
    const stream = await engine.chat.completions.create({ messages, stream: true, temperature: .6, max_tokens: 800 });
    for await (const c of stream) { out += c.choices[0]?.delta?.content || ''; onText(out); }
    return out;
  }
  if (!server) throw new Error('Pehle Setup tab mein AI model load karein.');
  abort = new AbortController();
  const r = await fetch(`${server.base}/v1/chat/completions`, {
    method: 'POST', signal: abort.signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: server.model, messages, stream: true, temperature: .6, max_tokens: 800 }),
  });
  if (!r.ok) throw new Error(`Server ne ${r.status} diya`);
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) {
        if (!l.startsWith('data:') || l.includes('[DONE]')) continue;
        out += JSON.parse(l.slice(5)).choices?.[0]?.delta?.content || '';
        onText(out);
      }
    }
  } catch (e) { if (e.name !== 'AbortError') throw e; }
  return out;
}
