import { solve, solveLargeClock } from './puzzle.mjs?v=5';

self.onmessage = ({ data: { size, state } }) => {
  try {
    const report = fraction => self.postMessage({ fraction });
    const moves = size === 3 ? solve(state, report) : solveLargeClock(size, state, report);
    self.postMessage({ moves });
  } catch (error) {
    self.postMessage({ error: error.message || 'Could not solve this Clock position.' });
  }
};
