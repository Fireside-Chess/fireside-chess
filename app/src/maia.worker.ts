// Maia3 off the main thread, so the board never stutters while the bot thinks.
import { Maia3 } from 'maia3-js/web';

let maia: Maia3 | null = null;

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      const base = msg.base; // absolute: a relative URL would resolve against this worker's folder
      maia = new Maia3({ url: `${base}models/maia3_5m_int8.onnx`, wasmPaths: `${base}ort/`, numThreads: 1, topK: 0 });
      await maia.load();
      self.postMessage({ type: 'ready' });
    } else if (msg.type === 'predict') {
      const r = await maia!.predict({ fen: msg.fen, priorMoves: msg.priorMoves, baseFen: msg.baseFen, selfElo: msg.elo, oppoElo: msg.elo, topK: 0 });
      self.postMessage({ type: 'policy', id: msg.id, moves: [...r.moves.entries()] });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: msg.id, error: String(err) });
  }
};
