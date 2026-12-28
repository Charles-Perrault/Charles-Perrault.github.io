import {
  ANGLE_DELTA, IDENTITY_MAT4, LAYER_DELTA, TAU,
  dot3, isIdentityMat4, mulMat4, polygonCentroid, polygonNormal,
  rotationMat4, sub3, transformDirMat4, transformPointMat4, unit3, wrapPi,
} from './math3d.mjs';
import { parseBoundedPuzzleSpec } from './bounded-spec.mjs';
import { calcSolvedStateFromSimulator, compareSolvedStates, evaluateSavedDeclarationOnSimulator } from './xml-saved-state.mjs';

function isAngleValid(availableAngles, angle) {
  if (!availableAngles.length) return false;
  const w = wrapPi(angle);
  return availableAngles.some(a => Math.abs(wrapPi(w - a)) < ANGLE_DELTA);
}

/**
 * Relative-Frame Cube-Lab-Convention Dynamic Puzzle Simulator.
 *
 * Maintains:
 *  - Fixed axis-frame axes (home geometry)
 *  - Global axis-frame pose `framePose` (Q in SE(3))
 *  - Per-part poses `partPoses[p]` in the axis frame (T_p^(f))
 *    World pose of part p = Q * T_p^(f).
 *
 * When IsTurnWithAxes(axisNo, movingLayers) is true:
 *  - Q' = Q * R_f(axis, theta)
 *  - Selected parts stay fixed in the axis frame (T_p^(f)' = T_p^(f))
 *  - Unselected parts receive inverse rotation (T_p^(f)' = R_f(axis, -theta) * T_p^(f))
 *  - Unselected layers record angle -= theta
 */
export function createDynamicSimulator(rawSpec) {
  const spec = parseBoundedPuzzleSpec(rawSpec);
  const { axes, parts, palette } = spec;

  const stickers = [];
  const partStickers = parts.map(() => []);
  for (const [pIdx, part] of parts.entries()) {
    if (!part.visible) continue;
    for (const face of part.faces) {
      if (face.color < 0) continue; // Internal gray faces are hidden from sticker list (rendered as body)
      const normal = face.normal ? face.normal.slice() : polygonNormal(face.polygon);
      const center = polygonCentroid(face.polygon);
      const id = stickers.length;
      const tile = {
        id,
        part: pIdx,
        face: face.color,
        normal,
        polygon: face.polygon,
        polygons: [face.polygon],
        center,
      };
      stickers.push(tile);
      partStickers[pIdx].push(id);
    }
  }

  // Fallback: if all faces had color -1 (mono/uncut), expose visible faces with color 0
  if (stickers.length === 0) {
    for (const [pIdx, part] of parts.entries()) {
      if (!part.visible) continue;
      for (const face of part.faces) {
        const normal = face.normal ? face.normal.slice() : polygonNormal(face.polygon);
        const center = polygonCentroid(face.polygon);
        const id = stickers.length;
        stickers.push({
          id,
          part: pIdx,
          face: 0,
          normal,
          polygon: face.polygon,
          polygons: [face.polygon],
          center,
        });
        partStickers[pIdx].push(id);
      }
    }
  }

  const home = Uint8Array.from(stickers, s => s.face);
  const state = home.slice();

  let framePose = IDENTITY_MAT4.slice();
  let partPoses = parts.map(() => IDENTITY_MAT4.slice());
  let layerAngles = axes.map(ax => new Float64Array(ax.layers.length));
  let positionCache = new Map();
  let captureCache = new Map();

  function invalidateCaches() {
    positionCache.clear();
    captureCache.clear();
  }

  // Enumerate base single-layer moves (plus multi-layer non-trivial seeds)
  const moves = [];
  for (let axisNo = 0; axisNo < axes.length; axisNo++) {
    const ax = axes[axisNo];
    for (let layer = 0; layer < ax.layers.length; layer++) {
      if (ax.layers[layer].fixed) continue;
      moves.push({
        axisNo,
        layer,
        layers: Array.from({ length: ax.layers.length }, (_, i) => i === layer),
        normal: ax.normal,
        base: ax.base,
        order: Math.abs(ax.layers[layer].turningAngle) >= 1e-4
          ? Math.round(TAU / Math.abs(ax.layers[layer].turningAngle))
          : 2,
        name: `Axis ${axisNo + 1} · L${layer + 1}`,
      });
    }
  }

  function partPositionInFrame(axisNo, partNo) {
    const key = `${axisNo}:${partNo}`;
    const cached = positionCache.get(key);
    if (cached) return cached;

    const axis = axes[axisNo];
    const pose = partPoses[partNo];
    const verts = parts[partNo].vertices;
    let minD = Infinity;
    let maxD = -Infinity;
    for (let i = 0; i < verts.length; i++) {
      const p = transformPointMat4(pose, verts[i]);
      const d = dot3(sub3(p, axis.base), axis.normal);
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

    const res = [iFrom, iTo];
    positionCache.set(key, res);
    return res;
  }

  function isPlaneBlocked(axisNo, planeNo) {
    const axis = axes[axisNo];
    if (!axis.enabled) return true;
    for (let p = 0; p < parts.length; p++) {
      if (!parts[p].visible) continue;
      const [iFrom, iTo] = partPositionInFrame(axisNo, p);
      if (iFrom < planeNo + 1 && iTo > planeNo) return true;
    }
    return false;
  }

  function calcMovingLayers(axisNo, seedMask) {
    const axis = axes[axisNo];
    if (!axis.enabled) return null;
    const n = axis.layers.length;
    const moving = new Array(n).fill(false);

    const addLayer = layerNo => {
      if (layerNo < 0 || layerNo >= n || moving[layerNo]) return;
      moving[layerNo] = true;
      if (layerNo < n - 1 && isPlaneBlocked(axisNo, layerNo)) addLayer(layerNo + 1);
      if (layerNo > 0 && isPlaneBlocked(axisNo, layerNo - 1)) addLayer(layerNo - 1);
      for (let p = 0; p < parts.length; p++) {
        const [pFrom, pTo] = partPositionInFrame(axisNo, p);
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

    for (let i = 0; i < n; i++) if (seedMask[i]) addLayer(i);
    if (moving.every(Boolean) || !moving.some(Boolean)) return null;
    return moving;
  }

  function isTurnWithAxes(axisNo, movingLayers) {
    const axis = axes[axisNo];
    if (axis.turnAxesWithLayer !== -1 && movingLayers[axis.turnAxesWithLayer]) return true;
    if (axis.turnAxesWithPartNo !== -1) {
      const [hFrom, hTo] = partPositionInFrame(axisNo, axis.turnAxesWithPartNo);
      for (let i = hFrom; i <= hTo; i++) {
        if (movingLayers[i]) return true;
      }
    }
    return false;
  }

  function evaluateMove(axisNo, seedMask) {
    const key = `${axisNo}:${seedMask.map(b => (b ? '1' : '0')).join('')}`;
    if (captureCache.has(key)) return captureCache.get(key);

    const axis = axes[axisNo];
    const movingLayers = calcMovingLayers(axisNo, seedMask);
    if (!movingLayers || movingLayers.some((on, i) => on && axis.layers[i].fixed)) {
      captureCache.set(key, null);
      return null;
    }

    const movingParts = new Set();
    for (let p = 0; p < parts.length; p++) {
      const [pFrom, pTo] = partPositionInFrame(axisNo, p);
      for (let j = pFrom; j <= pTo; j++) {
        if (movingLayers[j]) {
          movingParts.add(p);
          break;
        }
      }
    }
    if (movingParts.size === 0 || movingParts.size >= parts.length) {
      captureCache.set(key, null);
      return null;
    }

    const turnWithAxes = isTurnWithAxes(axisNo, movingLayers);
    const activeIndices = [];
    for (let i = 0; i < axis.layers.length; i++) {
      if (turnWithAxes ? !movingLayers[i] : movingLayers[i]) activeIndices.push(i);
    }
    if (!activeIndices.length || activeIndices.some(i => axis.layers[i].fixed)) {
      captureCache.set(key, null);
      return null;
    }

    let minDelta = -1e6;
    let maxDelta = 1e6;
    const anglesNow = layerAngles[axisNo];
    for (const i of activeIndices) {
      const l = axis.layers[i];
      if (!turnWithAxes) {
        minDelta = Math.max(minDelta, l.minAngle - anglesNow[i]);
        maxDelta = Math.min(maxDelta, l.maxAngle - anglesNow[i]);
      } else {
        minDelta = Math.max(minDelta, anglesNow[i] - l.maxAngle);
        maxDelta = Math.min(maxDelta, anglesNow[i] - l.minAngle);
      }
    }

    const firstLayer = axis.layers[activeIndices[0]];
    const firstNow = anglesNow[activeIndices[0]];
    const sign = turnWithAxes ? -1 : 1;
    const baseLoop = Math.round(firstNow / TAU) * TAU;
    const legal = new Set();
    for (const target of firstLayer.availableAngles) {
      for (const loop of [baseLoop - TAU, baseLoop, baseLoop + TAU]) {
        const effDelta = (target + loop) - firstNow;
        const worldAngle = sign * effDelta;
        if (Math.abs(worldAngle) < ANGLE_DELTA || Math.abs(worldAngle) > TAU - ANGLE_DELTA) continue;
        if (worldAngle < minDelta - ANGLE_DELTA || worldAngle > maxDelta + ANGLE_DELTA) continue;
        const ok = activeIndices.every(i =>
          isAngleValid(axis.layers[i].availableAngles, anglesNow[i] + sign * worldAngle),
        );
        if (ok) legal.add(Math.round(worldAngle * 1e9) / 1e9);
      }
    }

    const angles = [...legal].sort((a, b) => a - b);
    if (angles.length === 0) {
      captureCache.set(key, null);
      return null;
    }

    const result = {
      axisNo,
      movingLayers,
      capture: movingParts,
      turnWithAxes,
      angles,
      worldNormal: unit3(transformDirMat4(framePose, axis.normal)),
      worldBase: transformPointMat4(framePose, axis.base),
    };
    captureCache.set(key, result);
    return result;
  }

  function options(moveOrIndex) {
    const baseMove = typeof moveOrIndex === 'number' ? moves[moveOrIndex] : moveOrIndex;
    if (!baseMove) return [];
    const evalRes = evaluateMove(baseMove.axisNo, baseMove.layers);
    if (!evalRes) return [];
    return evalRes.angles.map(angle => ({
      ...baseMove,
      angle,
      target: wrapPi((layerAngles[baseMove.axisNo][baseMove.layer] ?? 0) + angle),
      capture: evalRes.capture,
      turnWithAxes: evalRes.turnWithAxes,
      movingLayers: evalRes.movingLayers,
      normal: evalRes.worldNormal,
      base: evalRes.worldBase,
    }));
  }

  function prepare(move, direction = 1) {
    const evalRes = evaluateMove(move.axisNo, move.layers);
    if (!evalRes) return null;

    let chosenAngle;
    if (move.angle !== undefined) {
      const target = move.angle * (direction < 0 ? -1 : 1);
      chosenAngle = evalRes.angles.find(a => Math.abs(a - target) < ANGLE_DELTA);
    } else if (direction >= 0) {
      const positives = evalRes.angles.filter(a => a > ANGLE_DELTA);
      chosenAngle = positives.length ? positives[0] : undefined;
    } else {
      const negatives = evalRes.angles.filter(a => a < -ANGLE_DELTA);
      chosenAngle = negatives.length ? negatives.at(-1) : undefined;
    }

    if (chosenAngle === undefined) return null;
    return {
      ...move,
      angle: chosenAngle,
      capture: evalRes.capture,
      turnWithAxes: evalRes.turnWithAxes,
      movingLayers: evalRes.movingLayers,
      normal: evalRes.worldNormal,
      base: evalRes.worldBase,
    };
  }

  function turn(move, direction = 1) {
    const evalRes = evaluateMove(move.axisNo, move.layers);
    if (!evalRes) {
      throw new Error(`Blocked or invalid move: ${move.name ?? `axis ${move.axisNo}`}`);
    }

    let chosenAngle;
    if (move.angle !== undefined) {
      const desired = move.angle * (direction < 0 ? -1 : 1);
      chosenAngle = evalRes.angles.find(a => Math.abs(a - desired) < ANGLE_DELTA);
      if (chosenAngle === undefined) {
        throw new Error(`Angle ${desired} is not legal for ${move.name ?? `axis ${move.axisNo}`}`);
      }
    } else {
      const prepared = prepare(move, direction);
      if (!prepared) throw new Error(`No legal angle for ${move.name ?? `axis ${move.axisNo}`}`);
      chosenAngle = prepared.angle;
    }

    const axis = axes[move.axisNo];
    if (!evalRes.turnWithAxes) {
      const rotF = rotationMat4(axis.base, axis.normal, chosenAngle);
      for (const pIdx of evalRes.capture) {
        partPoses[pIdx] = mulMat4(rotF, partPoses[pIdx]);
      }
      for (let i = 0; i < axis.layers.length; i++) {
        if (evalRes.movingLayers[i]) layerAngles[move.axisNo][i] += chosenAngle;
      }
    } else {
      // Relative-frame equivalence:
      // Global framePose <- framePose * R_f(axis, +theta)
      // Selected parts keep fixed relative pose; unselected parts receive R_f(axis, -theta)
      const rotF = rotationMat4(axis.base, axis.normal, chosenAngle);
      const invRotF = rotationMat4(axis.base, axis.normal, -chosenAngle);
      framePose = mulMat4(framePose, rotF);
      for (let pIdx = 0; pIdx < parts.length; pIdx++) {
        if (!evalRes.capture.has(pIdx)) {
          partPoses[pIdx] = mulMat4(invRotF, partPoses[pIdx]);
        }
      }
      for (let i = 0; i < axis.layers.length; i++) {
        if (!evalRes.movingLayers[i]) layerAngles[move.axisNo][i] -= chosenAngle;
      }
    }

    invalidateCaches();
    return {
      axisNo: move.axisNo,
      angle: chosenAngle,
      capture: evalRes.capture,
      turnWithAxes: evalRes.turnWithAxes,
      movingLayers: evalRes.movingLayers,
    };
  }

  function isJumbled() {
    if (!isIdentityMat4(framePose, 1e-6)) return true;
    return partPoses.some(p => !isIdentityMat4(p, 1e-6));
  }

  function worldPoseForPart(partNo) {
    return mulMat4(framePose, partPoses[partNo]);
  }

  function worldAxes() {
    return axes.map(ax => ({
      base: transformPointMat4(framePose, ax.base),
      normal: unit3(transformDirMat4(framePose, ax.normal)),
    }));
  }

  function worldPartVertices(partNo) {
    const pose = worldPoseForPart(partNo);
    return parts[partNo].vertices.map(v => transformPointMat4(pose, v));
  }

  function transformFor(tile, animated, fraction = 0) {
    const worldPose = worldPoseForPart(tile.part);
    if (animated && animated.capture?.has(tile.part) && fraction) {
      const animMat = rotationMat4(
        animated.base ?? [0, 0, 0],
        animated.normal,
        animated.angle * fraction,
      );
      const combined = mulMat4(animMat, worldPose);
      return point => transformPointMat4(combined, point);
    }
    return point => transformPointMat4(worldPose, point);
  }

  function transformDirFor(tile, animated, fraction = 0) {
    const worldPose = worldPoseForPart(tile.part);
    if (animated && animated.capture?.has(tile.part) && fraction) {
      const animMat = rotationMat4(
        animated.base ?? [0, 0, 0],
        animated.normal,
        animated.angle * fraction,
      );
      const combined = mulMat4(animMat, worldPose);
      return dir => unit3(transformDirMat4(combined, dir));
    }
    return dir => unit3(transformDirMat4(worldPose, dir));
  }

  function legalMoves() {
    const out = [];
    for (const move of moves) {
      const evalRes = evaluateMove(move.axisNo, move.layers);
      if (!evalRes) continue;
      for (const angle of evalRes.angles) {
        out.push({
          ...move,
          angle,
          capture: evalRes.capture,
          turnWithAxes: evalRes.turnWithAxes,
          movingLayers: evalRes.movingLayers,
          normal: evalRes.worldNormal,
          base: evalRes.worldBase,
        });
      }
    }
    return out;
  }

  /**
   * Mouse-drag turn matching in Cube Lab convention:
   * Given a hit sticker `tile`, its world center, a 2D drag vector [dx, dy],
   * and a `project(point3)` function, select the best matching legal axis-layer move & direction.
   */
  function matchDragMove(tile, worldCenter, dx, dy, project) {
    const length = Math.hypot(dx, dy);
    if (!(length > 0)) return null;
    const [cx, cy] = project(worldCenter);
    let bestScore = 0.35;
    let best = null;
    const seen = new Set();

    for (const move of moves) {
      const evalRes = evaluateMove(move.axisNo, move.layers);
      if (!evalRes || !evalRes.capture.has(tile.part)) continue;
      const capKey = `${move.axisNo}:${[...evalRes.capture].sort((a, b) => a - b).join(',')}`;
      if (seen.has(capKey)) continue;
      seen.add(capKey);

      const tangentProbe = transformPointMat4(
        rotationMat4(evalRes.worldBase, evalRes.worldNormal, 0.02),
        worldCenter,
      );
      const [tx, ty] = project(tangentProbe);
      const vx = tx - cx;
      const vy = ty - cy;
      const dist = Math.hypot(vx, vy);
      if (dist < 0.01) continue;
      const alignment = (vx * dx + vy * dy) / (dist * length);
      if (Math.abs(alignment) <= bestScore + 0.001) continue;
      const dir = Math.sign(alignment);
      const prepared = prepare(move, dir);
      if (!prepared) continue;
      bestScore = Math.abs(alignment);
      best = { move: prepared, direction: 1, rawDirection: dir, alignment };
    }
    return best;
  }

  function snapshot() {
    return {
      state: state.slice(),
      framePose: framePose.slice(),
      partPoses: partPoses.map(p => p.slice()),
      layerAngles: layerAngles.map(a => a.slice()),
    };
  }

  function restore(snap) {
    state.set(snap.state);
    framePose = snap.framePose.slice();
    partPoses = snap.partPoses.map(p => p.slice());
    layerAngles = snap.layerAngles.map(a => a.slice());
    invalidateCaches();
  }

  function reset() {
    state.set(home);
    framePose = IDENTITY_MAT4.slice();
    partPoses = parts.map(() => IDENTITY_MAT4.slice());
    layerAngles = axes.map(ax => new Float64Array(ax.layers.length));
    invalidateCaches();
  }

  function paintedPlane(n, c) {
    const offset = Math.round(dot3(c, n) * 1e3);
    return `${n.map(x => Math.round(x * 1e3)).join(',')}:${offset}`;
  }
  // A monochrome-per-plane result is not solved when a shape-shifting
  // puzzle still has extra exterior planes or has lost its home outline.
  const homePlanes = rawSpec.requireHomePlanes
    ? new Set(stickers.map(t => paintedPlane(unit3(t.normal), t.center)))
    : null;

  // Some saved states have several colors on one plane. Compare the actual
  // painted polygons, not the generic one-color-per-plane solved heuristic.
  const savedStickerKey = (tile, pose, color) => {
    const points = tile.polygon.map(point =>
      transformPointMat4(pose, point).map(v => Math.round(v * 1e4)).join(','),
    ).sort();
    return color + ':' + points.join(';');
  };
  const savedStickerLayout = rawSpec.solvedRule === 'saved-sticker-layout'
    ? stickers.map(tile => savedStickerKey(tile, IDENTITY_MAT4, home[tile.id])).sort()
    : null;

  let homeSavedState = null;

  function isSolved() {
    if (rawSpec.savedStateDeclaration) {
      return Boolean(evaluateSavedDeclarationOnSimulator(api, rawSpec.savedStateDeclaration).solved);
    }
    if (savedStickerLayout) {
      if (!homeSavedState) homeSavedState = calcSolvedStateFromSimulator(api);
      if (homeSavedState.valid) {
        const cur = calcSolvedStateFromSimulator(api);
        return Boolean(cur.valid && compareSolvedStates(cur, homeSavedState));
      }
      const current = stickers.map(tile =>
        savedStickerKey(tile, worldPoseForPart(tile.part), state[tile.id]),
      ).sort();
      return current.every((key, i) => key === savedStickerLayout[i]);
    }

    if (rawSpec.solvedRule === 'same-or-opposite-direction-per-color' || rawSpec.solvedRule === 'same-direction-per-color') {
      const byColor = new Map();
      for (const tile of stickers) {
        const pose = worldPoseForPart(tile.part);
        const normal = unit3(transformDirMat4(pose, tile.normal));
        const color = state[tile.id];
        const first = byColor.get(color);
        if (!first) byColor.set(color, normal);
        else if ((rawSpec.solvedRule === 'same-direction-per-color' ? dot3(first, normal) : Math.abs(dot3(first, normal))) < 1 - 1e-6) return false;
      }
      return byColor.size > 0;
    }

    if (!isJumbled() && state.every((v, i) => v === home[i])) return true;
    const byPlane = new Map();
    for (const tile of stickers) {
      const pose = worldPoseForPart(tile.part);
      const wn = unit3(transformDirMat4(pose, tile.normal));
      const wc = transformPointMat4(pose, tile.center);
      const key = paintedPlane(wn, wc);
      const color = state[tile.id];
      if (!byPlane.has(key)) byPlane.set(key, color);
      else if (byPlane.get(key) !== color) return false;
    }
    return stickers.length > 0 && (!homePlanes || (byPlane.size === homePlanes.size && [...homePlanes].every(k => byPlane.has(k))));
  }

  const api = {
    spec,
    axes,
    parts,
    stickers,
    moves,
    palette,
    home,
    state,
    options,
    prepare,
    turn,
    legalMoves,
    matchDragMove,
    isJumbled,
    isSolved,
    snapshot,
    restore,
    reset,
    poseFor: tile => worldPoseForPart(tile.part),
    transformFor,
    transformDirFor,
    worldAxes,
    worldPartVertices,
    getFramePose: () => framePose.slice(),
    getPartPoses: () => partPoses.map(p => p.slice()),
    getLayerAngles: () => layerAngles.map(a => Array.from(a)),
    partPositionInFrame,
    isPlaneBlocked,
    calcMovingLayers,
    isTurnWithAxes,
  };
  return api;
}
