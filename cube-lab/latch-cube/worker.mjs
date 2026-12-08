import { planLatch } from './solver.mjs?v=1';

self.onmessage = ({ data: { state, validateOnly } }) => {
  try {
    const { moves } = planLatch(state, (fraction, progress) => self.postMessage({ fraction, progress }));
    self.postMessage(validateOnly ? { valid: true } : { moves });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
