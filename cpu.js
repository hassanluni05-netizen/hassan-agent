// CPU AI for phones without WebGPU: llama.cpp compiled to WebAssembly (wllama).
// Pinned to 2.3.7: newer versions need browser features that older Android Chrome may not have.
const CDN = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@2.3.7/esm/';
const HF = 'https://huggingface.co/bartowski/';

export const STALL = { first: 600000, next: 180000 };

export const CPU_MODELS = [
  ['cpu:qwen', 'CPU: Qwen 0.5B (400 MB, behtar)', `${HF}Qwen2.5-0.5B-Instruct-GGUF/resolve/main/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf`],
  ['cpu:smol', 'CPU: SmolLM2 360M (270 MB, halka, English)', `${HF}SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf`],
  ['cpu:tiny', 'CPU: SmolLM2 135M (sab se tez, kamzor jawab, English)', `${HF}SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf`],
];

export async function loadCPU(id, onProgress) {
  const [, label, url] = CPU_MODELS.find(m => m[0] === id);
  const { Wllama } = await import(CDN + 'index.js');
  const wllama = new Wllama(
    { 'single-thread/wllama.wasm': CDN + 'single-thread/wllama.wasm', 'multi-thread/wllama.wasm': CDN + 'multi-thread/wllama.wasm' },
    { allowOffline: true });
  navigator.storage?.persist?.(); // ask Chrome not to evict the downloaded model
  try {
    await wllama.loadModelFromUrl(url, {
      n_ctx: 2048, n_batch: 128,
      progressCallback: ({ loaded, total }) => onProgress(
        loaded < total ? `Download ${(loaded / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB` : 'Model memory mein load ho raha hai...',
        total ? loaded / total : 0),
    });
  } catch (e) {
    await wllama.exit().catch(() => {});
    throw e;
  }
  return {
    name: label.split(' (')[0],
    async generate(messages, onText, signal) {
      let out = '';
      let timer, stall;
      const stalled = new Promise((ok, no) => { stall = no; });
      // If nothing arrives for this long, the model is treated as crashed.
      const watch = ms => {
        clearTimeout(timer);
        timer = setTimeout(() => stall(Object.assign(new Error('Model ne jawab nahi diya (phone ki memory kam ho sakti hai). Setup mein chhota SmolLM2 135M load karein.'), { name: 'StallError' })), ms);
      };
      watch(STALL.first);
      const run = wllama.createChatCompletion(messages, {
        nPredict: 160, useCache: false, abortSignal: signal,
        sampling: { temp: .6, top_p: .9, penalty_repeat: 1.1 },
        onNewToken: (token, piece, text) => { watch(STALL.next); out = text; onText(out); },
      });
      try { await Promise.race([run, stalled]); }
      catch (e) { if (e.name === 'StallError' || !signal.aborted) throw e; }
      finally { clearTimeout(timer); }
      return out;
    },
    exit: () => wllama.exit().catch(() => {}),
  };
}
