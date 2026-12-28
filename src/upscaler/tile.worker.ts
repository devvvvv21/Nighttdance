/** Runs Real-ESRGAN on one tile at a time, off the main thread so the phone stays usable. */
const ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';

interface OrtSession {
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>>;
}

interface Ort {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => unknown;
  InferenceSession: {
    create(model: Uint8Array, options: { executionProviders: string[] }): Promise<OrtSession>;
  };
}

let ort: Ort;
let session: OrtSession;

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      ort = (await import(/* @vite-ignore */ `${ORT_BASE}ort.webgpu.min.mjs`)) as Ort;
      ort.env.wasm.wasmPaths = ORT_BASE;
      ort.env.wasm.numThreads = 1;
      session = await ort.InferenceSession.create(msg.model, {
        executionProviders: [msg.gpu ? 'webgpu' : 'wasm'],
      });
      self.postMessage({ type: 'ready' });
      return;
    }
    const { output } = await session.run({
      input: new ort.Tensor('float32', msg.input, [1, 3, msg.height, msg.width]),
    });
    const data = new Float32Array(output.data);
    self.postMessage({ type: 'tile', data }, { transfer: [data.buffer] });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err) });
  }
};
