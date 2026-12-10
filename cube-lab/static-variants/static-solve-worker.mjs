import { createSolver } from './static-solver-api.mjs';
const models = new Map();
self.onmessage = ({ data: { request, id, snapshot } }) => {
  try {
    if (!['four-corners', 'x-block'].includes(id)) throw new Error('This puzzle is not supported');
    if (!models.has(id)) models.set(id, createSolver(id));
    const { moves } = models.get(id).solve(snapshot);
    self.postMessage({ request, moves });
  } catch (error) {
    self.postMessage({ request, error: error.message });
  }
};
