import { add3, cross3, dot3, scale3, unit3 } from './math3d.mjs';

export function createCameraBasis(yaw, pitch, zoom, width, height) {
  const forward = [
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = cross3(forward, right);
  const lens = Math.min(width, height) * 1.4 * zoom;
  const center = [width / 2, height / 2];

  const project = point => {
    const denom = Math.max(0.25, 4 - dot3(point, forward));
    const s = lens / denom;
    return [center[0] + dot3(point, right) * s, center[1] - dot3(point, up) * s];
  };

  return { forward, right, up, lens, center, project };
}

export function buildProjectedTiles(sim, camera, animated = null, fraction = 0) {
  const { forward, project } = camera;
  const lightDir = unit3([0.28, 0.74, 0.59]);
  const tiles = [];

  for (const tile of sim.bodyTiles ? [...sim.stickers, ...sim.bodyTiles] : sim.stickers) {
    const tfPt = sim.transformFor(tile, animated, fraction);
    const tfDir = sim.transformDirFor(tile, animated, fraction);
    const normal = tfDir(tile.normal);
    const center = tfPt(tile.center);
    if (4 * dot3(normal, forward) <= dot3(center, normal)) continue;

    const outline = tile.polygons ?? [tile.polygon];
    const screen = outline.map(poly => poly.map(tfPt).map(project));
    const stickerPoly = outline.map(poly =>
      poly.map(p => add3(scale3(p, 0.94), scale3(tile.center, 0.06))).map(tfPt).map(project),
    );
    tiles.push({
      id: tile.id,
      tile,
      normal,
      center,
      screen,
      sticker: stickerPoly,
      depth: dot3(center, forward),
      shade: 0.24 * (1 - Math.max(0, dot3(normal, lightDir))),
    });
  }

  tiles.sort((a, b) => a.depth - b.depth);
  return tiles;
}

export function pointInPolygon2D(x, y, polygon) {
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const [a, b] = polygon[i];
    const [c, d] = polygon[(i + 1) % polygon.length];
    if ((b > y) !== (d > y) && x < a + ((c - a) * (y - b)) / (d - b)) {
      inside = !inside;
    }
  }
  return inside;
}

export function pickTileAt(projectedTiles, x, y) {
  for (let i = projectedTiles.length - 1; i >= 0; i--) {
    const entry = projectedTiles[i];
    if (entry.screen.some(poly => pointInPolygon2D(x, y, poly))) {
      return entry.id < 0 ? null : entry;
    }
  }
  return null;
}

export function handleCanvasDragTurn(sim, projectedTiles, camera, downPoint, upPoint, shiftKey = false) {
  const hit = pickTileAt(projectedTiles, downPoint[0], downPoint[1]);
  if (!hit) return null;
  const dx = upPoint[0] - downPoint[0];
  const dy = upPoint[1] - downPoint[1];
  const len = Math.hypot(dx, dy);
  if (len < 8) {
    // Click fallback: pick first legal move affecting hit part
    const legal = sim.legalMoves().filter(m => m.capture.has(hit.tile.part));
    if (!legal.length) return null;
    const chosen = shiftKey ? legal.find(m => m.angle < 0) ?? legal[0] : legal.find(m => m.angle > 0) ?? legal[0];
    return { move: chosen, hit };
  }
  const matched = sim.matchDragMove(hit.tile, hit.center, dx, dy, camera.project);
  return matched ? { move: matched.move, hit, alignment: matched.alignment } : null;
}
