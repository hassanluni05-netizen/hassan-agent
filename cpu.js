// CPU AI for phones without WebGPU: llama.cpp compiled to WebAssembly (wllama).
// Pinned to 2.3.7: newer versions need browser features that older Android Chrome may not have.
const CDN = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@2.3.7/esm/';
const HF = 'https://huggingface.co/bartowski/';

export const CPU_MODELS = [
  ['cpu:qwen', 'CPU: Qwen 0.5B (400 MB, behtar)', `${HF}Qwen2.5-0.5B-Instruct-GGUF/resolve/main/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf`],
  ['cpu:smol', 'CPU: SmolLM2 360M (270 MB, halka, English)', `${HF}SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf`],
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
      try {
        await wllama.createChatCompletion(messages, {
          nPredict: 256, useCache: false, abortSignal: signal,
          sampling: { temp: .6, top_p: .9, penalty_repeat: 1.1 },
          onNewToken: (token, piece, text) => { out = text; onText(out); },
        });
      } catch (e) { if (!signal.aborted) throw e; }
      return out;
    },
    exit: () => wllama.exit().catch(() => {}),
  };
}
