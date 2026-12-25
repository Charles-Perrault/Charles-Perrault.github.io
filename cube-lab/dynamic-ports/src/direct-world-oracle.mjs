import {
  ANGLE_DELTA, LAYER_DELTA, TAU,
  dot3, rotateAroundLine, rotate3, sub3, unit3, wrapPi,
} from './math3d.mjs';
import { parseBoundedPuzzleSpec } from './bounded-spec.mjs';

function isAngleValid(availableAngles, angle) {
  if (!availableAngles.length) return false;
  const w = wrapPi(angle);
  return availableAngles.some(a => Math.abs(wrapPi(w - a)) < ANGLE_DELTA);
}

/**
 * Independent Direct-World Oracle Simulator.
 * Stores and mutates world-space part vertices, face normals, and world-space axes directly.
 * Used as an independent ground-truth reference to verify the Relative-Frame simulator.
 */
export class DirectWorldOracle {
  constructor(rawSpec) {
    this.spec = parseBoundedPuzzleSpec(rawSpec);
    this.reset();
  }

  reset() {
    this.parts = this.spec.parts.map(p => ({
      id: p.id,
      visible: p.visible,
      vertices: p.vertices.map(v => v.slice()),
      faces: p.faces.map(f => ({
        color: f.color,
        normal: f.normal ? f.normal.slice() : null,
        polygon: f.polygon.map(pt => pt.slice()),
      })),
    }));
    this.axes = this.spec.axes.map(ax => ({
      base: ax.base.slice(),
      normal: ax.normal.slice(),
      planeDistances: ax.planeDistances.slice(),
      enabled: ax.enabled,
      turnAxesWithLayer: ax.turnAxesWithLayer,
      turnAxesWithPartNo: ax.turnAxesWithPartNo,
      connectedGroups: ax.connectedGroups.map(g => g.slice()),
      layers: ax.layers.map(l => ({ ...l, angle: 0 })),
    }));
  }

  getPartPosition(axisNo, partNo) {
    const axis = this.axes[axisNo];
    const part = this.parts[partNo];
    let minD = Infinity;
    let maxD = -Infinity;
    for (const v of part.vertices) {
      const d = dot3(sub3(v, axis.base), axis.normal);
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }
    let iFrom = 0;
    for (let i = 1; i < axis.layers.length; i++) {
      if (axis.layers[i].distanceFrom < minD + LAYER_DELTA) iFrom = i;
      else break;
    }
    let iTo = axis.layers.length - 1;
    for (let i = axis.layers.length - 2; i >= 0; i--) {
      if (axis.layers[i].distanceTo > maxD - LAYER_DELTA) iTo = i;
      else break;
    }
    return [iFrom, iTo];
  }

  isPlaneBlocked(axisNo, planeNo) {
    const axis = this.axes[axisNo];
    if (!axis.enabled) return true;
    for (let i = 0; i < this.parts.length; i++) {
      if (!this.parts[i].visible) continue;
      const [iFrom, iTo] = this.getPartPosition(axisNo, i);
      if (iFrom < planeNo + 1 && iTo > planeNo) return true;
    }
    return false;
  }

  calcMovingLayers(axisNo, seedMask) {
    const axis = this.axes[axisNo];
    if (!axis.enabled) return null;
    const n = axis.layers.length;
    const layers = new Array(n).fill(false);

    const addLayer = layerNo => {
      if (layerNo < 0 || layerNo >= n || layers[layerNo]) return;
      layers[layerNo] = true;
      if (layerNo < n - 1 && this.isPlaneBlocked(axisNo, layerNo)) {
        addLayer(layerNo + 1);
      }
      if (layerNo > 0 && this.isPlaneBlocked(axisNo, layerNo - 1)) {
        addLayer(layerNo - 1);
      }
      for (let p = 0; p < this.parts.length; p++) {
        if (!this.parts[p].visible) continue;
        const [pFrom, pTo] = this.getPartPosition(axisNo, p);
        if (layerNo >= pFrom && layerNo <= pTo) {
          for (let j = pFrom; j <= pTo; j++) addLayer(j);
        }
      }
      for (const group of axis.connectedGroups) {
        if (group.includes(layerNo)) {
          for (const other of group) addLayer(other);
        }
      }
    };

    for (let i = 0; i < n; i++) {
      if (seedMask[i]) addLayer(i);
    }

    if (layers.every(Boolean) || !layers.some(Boolean)) return null;
    return layers;
  }

  isTurnWithAxes(axisNo, movingLayers) {
    const axis = this.axes[axisNo];
    if (axis.turnAxesWithLayer !== -1 && movingLayers[axis.turnAxesWithLayer]) {
      return true;
    }
    if (axis.turnAxesWithPartNo !== -1) {
      const [hFrom, hTo] = this.getPartPosition(axisNo, axis.turnAxesWithPartNo);
      for (let i = hFrom; i <= hTo; i++) {
        if (movingLayers[i]) return true;
      }
    }
    return false;
  }

  getMovingParts(axisNo, movingLayers) {
    const axis = this.axes[axisNo];
    if (!axis.enabled) return [];
    const moved = [];
    for (let p = 0; p < this.parts.length; p++) {
      const [pFrom, pTo] = this.getPartPosition(axisNo, p);
      let hit = false;
      for (let j = pFrom; j <= pTo; j++) {
        if (movingLayers[j]) { hit = true; break; }
      }
      if (hit) moved.push(p);
    }
    return moved;
  }

  legalAngles(axisNo, seedMask) {
    const axis = this.axes[axisNo];
    const movingLayers = this.calcMovingLayers(axisNo, seedMask);
    if (!movingLayers) return { movingLayers: null, movingParts: [], turnWithAxes: false, angles: [] };
    if (movingLayers.some((on, i) => on && axis.layers[i].fixed)) {
      return { movingLayers: null, movingParts: [], turnWithAxes: false, angles: [] };
    }
    const movingParts = this.getMovingParts(axisNo, movingLayers);
    if (movingParts.length === 0 || movingParts.length >= this.parts.length) {
      return { movingLayers: null, movingParts: [], turnWithAxes: false, angles: [] };
    }

    const turnWithAxes = this.isTurnWithAxes(axisNo, movingLayers);
    const activeIndices = [];
    for (let i = 0; i < axis.layers.length; i++) {
      if (turnWithAxes ? !movingLayers[i] : movingLayers[i]) {
        activeIndices.push(i);
      }
    }
    if (activeIndices.length === 0) {
      return { movingLayers: null, movingParts: [], turnWithAxes, angles: [] };
    }

    // Active layers cannot be fixed in the effective frame
    if (activeIndices.some(i => axis.layers[i].fixed)) {
      return { movingLayers: null, movingParts: [], turnWithAxes, angles: [] };
    }

    let minDelta = -1e6;
    let maxDelta = 1e6;
    for (const i of activeIndices) {
      const l = axis.layers[i];
      if (!turnWithAxes) {
        minDelta = Math.max(minDelta, l.minAngle - l.angle);
        maxDelta = Math.min(maxDelta, l.maxAngle - l.angle);
      } else {
        minDelta = Math.max(minDelta, l.angle - l.maxAngle);
        maxDelta = Math.min(maxDelta, l.angle - l.minAngle);
      }
    }

    const firstLayer = axis.layers[activeIndices[0]];
    const sign = turnWithAxes ? -1 : 1;
    const baseLoop = Math.round(firstLayer.angle / TAU) * TAU;
    const candidates = new Set();
    for (const target of firstLayer.availableAngles) {
      for (const loop of [baseLoop - TAU, baseLoop, baseLoop + TAU]) {
        const effDelta = (target + loop) - firstLayer.angle;
        const worldAngle = sign * effDelta;
        if (Math.abs(worldAngle) < ANGLE_DELTA || Math.abs(worldAngle) > TAU - ANGLE_DELTA) continue;
        if (worldAngle < minDelta - ANGLE_DELTA || worldAngle > maxDelta + ANGLE_DELTA) continue;
        const allOk = activeIndices.every(i =>
          isAngleValid(axis.layers[i].availableAngles, axis.layers[i].angle + sign * worldAngle),
        );
        if (allOk) candidates.add(Math.round(worldAngle * 1e9) / 1e9);
      }
    }

    const angles = [...candidates].sort((a, b) => a - b);
    return { movingLayers, movingParts, turnWithAxes, angles };
  }

  turn(axisNo, seedLayerOrMask, targetAngle) {
    const axis = this.axes[axisNo];
    const seedMask = Array.isArray(seedLayerOrMask)
      ? seedLayerOrMask
      : Array.from({ length: axis.layers.length }, (_, i) => i === seedLayerOrMask);

    const { movingLayers, movingParts, turnWithAxes, angles } = this.legalAngles(axisNo, seedMask);
    if (!movingLayers || angles.length === 0) {
      throw new Error(`Illegal/blocked turn on axis ${axisNo}`);
    }

    let chosen;
    if (targetAngle === undefined) {
      const pos = angles.filter(a => a > ANGLE_DELTA);
      chosen = pos.length ? pos[0] : angles.at(-1);
    } else {
      chosen = angles.find(a => Math.abs(a - targetAngle) < ANGLE_DELTA);
      if (chosen === undefined) {
        // Fallback: closest in same sign if caller passed direction +/-1 via magnitude
        throw new Error(`Requested angle ${targetAngle} not legal on axis ${axisNo}; legal=${angles.join(',')}`);
      }
    }

    const base = axis.base.slice();
    const normal = axis.normal.slice();

    for (const pIdx of movingParts) {
      const part = this.parts[pIdx];
      part.vertices = part.vertices.map(v => rotateAroundLine(v, base, normal, chosen));
      for (const f of part.faces) {
        f.polygon = f.polygon.map(pt => rotateAroundLine(pt, base, normal, chosen));
        if (f.normal) f.normal = unit3(rotate3(f.normal, normal, chosen));
      }
    }

    if (turnWithAxes) {
      for (const ax of this.axes) {
        ax.base = rotateAroundLine(ax.base, base, normal, chosen);
        ax.normal = unit3(rotate3(ax.normal, normal, chosen));
      }
    }

    for (let i = 0; i < axis.layers.length; i++) {
      if (!turnWithAxes && movingLayers[i]) axis.layers[i].angle += chosen;
      else if (turnWithAxes && !movingLayers[i]) axis.layers[i].angle -= chosen;
    }

    return { axisNo, movingLayers, movingParts, turnWithAxes, angle: chosen };
  }
}
