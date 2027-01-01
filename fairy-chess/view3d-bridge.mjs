import { initFairyView3D } from "./view3d.mjs";

let instance = null;
let pendingSnapshot = null;

function ensureInstance() {
  if (instance) return instance;
  const host = document.getElementById("board-3d-host");
  const statusEl = document.getElementById("board-3d-status");
  instance = initFairyView3D({
    host,
    statusEl,
    onSquareClick: (index) => window.FairyAppBridge?.clickSquare(index)
  });
  if (instance && pendingSnapshot) instance.sync(pendingSnapshot);
  return instance;
}

window.FairyView3D = {
  sync(snapshot) {
    pendingSnapshot = snapshot;
    if (instance) instance.sync(snapshot);
  },
  setActive(flag) {
    if (flag) {
      const inst = ensureInstance();
      if (inst) {
        inst.setActive(true);
        if (pendingSnapshot) inst.sync(pendingSnapshot);
      }
      return Boolean(inst);
    }
    if (instance) instance.setActive(false);
    return true;
  },
  setCameraPreset(preset) {
    const inst = ensureInstance();
    if (inst) inst.applyCameraPreset(preset);
  },
  setBoardMaterial(kind) {
    const inst = ensureInstance();
    if (inst) inst.setBoardMaterial(kind);
  },
  setPieceFinish(finish) {
    const inst = ensureInstance();
    if (inst) inst.setPieceFinish(finish);
  }
};

if (window.FairyAppBridge?.getSnapshot) {
  pendingSnapshot = window.FairyAppBridge.getSnapshot();
}
