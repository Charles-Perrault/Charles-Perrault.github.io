import { solveCuboid } from './solver.mjs?v=3';

if (typeof self !== 'undefined') self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await solveCuboid(data, { report: (message, fraction) =>
      self.postMessage({ status: 'progress', message, fraction }),
    }));
  } catch (error) {
    self.postMessage({ status: 'error', message: error.message });
  }
};
