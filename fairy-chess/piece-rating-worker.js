"use strict";
importScripts("engine.js?v=sim-points-2");
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ result: self.FairyChess.ratingPair(data) });
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) });
  }
};
