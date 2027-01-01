// Unified State-Only Browser Web Worker Entrypoint (Batch 1: 670 Active Routes from Pinned V41 + Lane 2 v30)
// Strictly state-only: accepts { framePose, partPoses } XOR { worldStickers } with zero scramble history.

import { createUnifiedRc74WorkerRouter } from './unified-rc74-state-only-router.mjs';

const workerRouter = createUnifiedRc74WorkerRouter({ maxCachedSolvers: 6 });

export function handleUnifiedRc74WorkerRequest(data) {
  return workerRouter.handleWorkerMessage(data);
}

export function clearUnifiedRc74WorkerCache() {
  workerRouter.clearCache();
}

export function getUnifiedRc74WorkerCachedIds() {
  return workerRouter.getCachedIds();
}

if (typeof globalThis.self !== 'undefined' && typeof globalThis.self.postMessage === 'function') {
  globalThis.self.onmessage = event => {
    const reply = workerRouter.handleWorkerMessage(event?.data);
    globalThis.self.postMessage(reply);
  };
}
