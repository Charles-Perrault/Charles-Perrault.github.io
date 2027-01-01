// Unified State-Only Browser Web Worker Entrypoint (Batch 1+2+3: 2,024 Active Routes from Pinned V41 + Lane 2 v30)
// Strictly state-only: accepts { framePose, partPoses } XOR { worldStickers } with zero scramble history.
// Bounded memory (<256 MB): 4-entry LRU solver cache + 8-entry isomorphic stabilizer-table cache + live progress feedback.

import {
  clearStabilizerTableCache,
  createUnifiedRc74WorkerRouter,
  getStabilizerTableCacheStats,
} from './unified-rc74-state-only-router.mjs';

const workerRouter = createUnifiedRc74WorkerRouter({ maxCachedSolvers: 4 });

export function handleUnifiedRc74WorkerRequest(data, opts) {
  return workerRouter.handleWorkerMessage(data, opts);
}

export function clearUnifiedRc74WorkerCache() {
  workerRouter.clearCache();
  clearStabilizerTableCache();
}

export function getUnifiedRc74WorkerCachedIds() {
  return workerRouter.getCachedIds();
}

export { getStabilizerTableCacheStats };

if (typeof globalThis.self !== 'undefined' && typeof globalThis.self.postMessage === 'function') {
  globalThis.self.onmessage = event => {
    let progressCount = 0;
    const reqId = typeof event?.data?.id === 'string' ? event.data.id : null;
    const reply = workerRouter.handleWorkerMessage(event?.data, {
      onProgress(info) {
        progressCount++;
        globalThis.self.postMessage({
          type: 'progress',
          id: reqId,
          stage: info?.stage || 'building',
          elapsedMs: info?.elapsedMs ?? 0,
          detail: info?.detail || 'Building stabilizer table…',
        });
      },
    });
    globalThis.self.postMessage({
      ...reply,
      progressEventsEmitted: progressCount,
      stabilizerCacheStats: getStabilizerTableCacheStats(),
    });
  };
}
