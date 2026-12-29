import { solveLevel } from './solver.js';

self.addEventListener('message', ({ data }) => {
  self.postMessage({ requestId: data.requestId, result: solveLevel(data.level, data.categories) });
});
