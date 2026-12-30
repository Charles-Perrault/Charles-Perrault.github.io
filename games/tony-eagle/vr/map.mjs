import { Matrix4, Vector3, Quaternion, BoxGeometry } from './vendor/three.module.js';

// Compiles the 26 TrickSphere trigger boxes (children of node '391') in Unity local TrickSphere space
// so SpinChecker raycasts match PlayerMove.SpinChecker + CheckTricks 1:1.
export function compileTrickSphere(scene) {
  const sphereNode = scene.nodes.find(n => n.id === '391' || n.name === 'TrickSphere');
  if (!sphereNode) return [];
  const children = scene.nodes.filter(n => n.parent === sphereNode.id);
  const boxes = [];
  for (const ch of children) {
    const col = (ch.colliders || []).find(c => c.enabled && c.type === 'box');
    if (!col) continue;
    const pos = new Vector3(ch.position[0], ch.position[1], ch.position[2]);
    const quat = new Quaternion(ch.quaternion[0], ch.quaternion[1], ch.quaternion[2], ch.quaternion[3]);
    const scale = new Vector3(ch.scale[0], ch.scale[1], ch.scale[2]);
    const mat = new Matrix4().compose(pos, quat, scale);
    const invMat = mat.clone().invert();
    const cx = col.center?.[0] ?? 0, cy = col.center?.[1] ?? 0, cz = col.center?.[2] ?? 0;
    const hx = (col.size?.[0] ?? 1) * 0.5, hy = (col.size?.[1] ?? 1) * 0.5, hz = (col.size?.[2] ?? 1) * 0.5;
    const worldCenter = new Vector3(cx, cy, cz).applyMatrix4(mat);
    const len = worldCenter.length() || 1;
    const e = invMat.elements;
    boxes.push({
      name: ch.name,
      inv: e.slice(),
      ox: e[12] - cx, oy: e[13] - cy, oz: e[14] - cz,
      hx, hy, hz,
      dirX: worldCenter.x / len,
      dirY: worldCenter.y / len,
      dirZ: worldCenter.z / len
    });
  }
  return boxes;
}

export function compileMap(scene) {
  const nodes = new Map(scene.nodes.map(n => [n.id, n])), world = new Map(), upCells = new Map(), downCells = new Map(), size = 3;
  const pose = id => {
    if (world.has(id)) return world.get(id);
    const n = nodes.get(id);
    if (!n) return new Matrix4();
    const m = new Matrix4().compose(
      new Vector3(n.position[0], n.position[1], -n.position[2]),
      new Quaternion(-n.quaternion[0], -n.quaternion[1], n.quaternion[2], n.quaternion[3]),
      new Vector3(...n.scale)
    );
    if (nodes.has(n.parent)) m.premultiply(pose(n.parent));
    world.set(id, m);
    return m;
  };
  const key = (x, z) => (x + 8192) * 16384 + z + 8192;
  const box = new BoxGeometry(1, 1, 1);
  let triangles = 0;
  for (const n of scene.nodes) {
    if (n.category !== 'level' || n.activeInHierarchy === false) continue;
    for (const c of n.colliders ?? []) {
      if (!c.enabled || c.trigger) continue;
      const mesh = c.type === 'mesh' ? scene.meshes[c.mesh] : null;
      if (!mesh && c.type !== 'box') continue;
      const src = mesh?.positions ?? box.attributes.position.array, idx = mesh?.indices ?? box.index.array;
      const v = [], m = pose(n.id), cx = c.center ?? [0, 0, 0], sz = mesh ? [1, 1, 1] : c.size;
      const flip = (mesh ? -1 : 1) * (m.determinant() < 0 ? -1 : 1);
      for (let i = 0; i < src.length; i += 3) {
        v.push(new Vector3(src[i] * sz[0] + cx[0], src[i + 1] * sz[1] + cx[1], (mesh ? -src[i + 2] : src[i + 2]) * sz[2] - cx[2]).applyMatrix4(m));
      }
      for (let i = 0; i < idx.length; i += 3) {
        const a = v[idx[i]], b = flip < 0 ? v[idx[i + 2]] : v[idx[i + 1]], d = flip < 0 ? v[idx[i + 1]] : v[idx[i + 2]];
        const bx = b.x - a.x, bz = b.z - a.z, by = b.y - a.y, dx = d.x - a.x, dz = d.z - a.z, dy = d.y - a.y;
        const ny = bz * dx - bx * dz, den = bx * dz - bz * dx;
        if (Math.abs(den) < 1e-7) continue;
        const gx = (by * dz - dy * bz) / den, gz = (bx * dy - dx * by) / den;
        if (gx * gx + gz * gz > 25) continue;
        const t = [a.x, a.y, a.z, bx, bz, dx, dz, 1 / den, gx, gz, n.id, n.name === 'Terrain' ? 0 : 1];
        const target = ny > 0 ? upCells : downCells;
        for (let x = Math.floor(Math.min(a.x, b.x, d.x) / size); x <= Math.floor(Math.max(a.x, b.x, d.x) / size); x++) {
          for (let z = Math.floor(Math.min(a.z, b.z, d.z) / size); z <= Math.floor(Math.max(a.z, b.z, d.z) / size); z++) {
            const k = key(x, z); let l = target.get(k); if (!l) target.set(k, l = []); l.push(t);
          }
        }
        if (ny > 0) triangles++;
      }
    }
  }
  const scratch = { y: -999, gx: 0, gz: 0, id: '', type: 0 };
  function floor(x, z, top = 100, out = scratch) {
    out.y = -999; out.gx = out.gz = 0; out.id = ''; out.type = 0;
    const list = upCells.get(key(Math.floor(x / size), Math.floor(z / size)));
    if (!list) return out;
    for (const t of list) {
      const rx = x - t[0], rz = z - t[2], u = (rx * t[6] - rz * t[5]) * t[7], w = (t[3] * rz - t[4] * rx) * t[7];
      if (u < -0.0001 || w < -0.0001 || u + w > 1.0001) continue;
      const y = t[1] + t[8] * rx + t[9] * rz;
      if (y > out.y && y <= top) { out.y = y; out.gx = t[8]; out.gz = t[9]; out.id = t[10]; out.type = t[11]; }
    }
    return out;
  }
  function ceiling(x, z, bottom = -999, top = 999) {
    const ck = key(Math.floor(x / size), Math.floor(z / size));
    const list = downCells.get(ck);
    let best = Infinity;
    if (list) {
      for (const t of list) {
        const rx = x - t[0], rz = z - t[2], u = (rx * t[6] - rz * t[5]) * t[7], w = (t[3] * rz - t[4] * rx) * t[7];
        if (u < -0.0001 || w < -0.0001 || u + w > 1.0001) continue;
        const y = t[1] + t[8] * rx + t[9] * rz;
        if (y >= bottom && y <= top && y < best) best = y;
      }
    }
    // Single-sided Terrain heightmap (t[11] === 0) has no downCells; block upward head penetration from underneath hills.
    const ups = upCells.get(ck);
    if (ups) {
      for (const t of ups) {
        if (t[11] !== 0) continue;
        const rx = x - t[0], rz = z - t[2], u = (rx * t[6] - rz * t[5]) * t[7], w = (t[3] * rz - t[4] * rx) * t[7];
        if (u < -0.0001 || w < -0.0001 || u + w > 1.0001) continue;
        const y = t[1] + t[8] * rx + t[9] * rz;
        if (y >= bottom && y <= top && y < best) best = y;
      }
    }
    return best;
  }
  function blocked(x, z, yFeet, fromX = x, fromZ = z, stepUp = 0.48, height = 1.35) {
    const ck = key(Math.floor(x / size), Math.floor(z / size));
    const ups = upCells.get(ck);
    if (!ups) return false;
    const downs = downCells.get(ck), stepDist = Math.hypot(x - fromX, z - fromZ);
    for (const t of ups) {
      const rx = x - t[0], rz = z - t[2], u = (rx * t[6] - rz * t[5]) * t[7], w = (t[3] * rz - t[4] * rx) * t[7];
      if (u < -0.0001 || w < -0.0001 || u + w > 1.0001) continue;
      const yTop = t[1] + t[8] * rx + t[9] * rz;
      const yFrom = t[1] + t[8] * (fromX - t[0]) + t[9] * (fromZ - t[2]);
      if (yTop <= yFeet + stepUp || (stepDist > 0 && yFrom <= yFeet + stepUp && yTop <= yFeet + stepUp + stepDist * 2.2)) continue;
      if (t[11] === 0) return true;
      let yBot = -999;
      if (downs) {
        for (const dt of downs) {
          if (dt[10] !== t[10]) continue;
          const drx = x - dt[0], drz = z - dt[2], du = (drx * dt[6] - drz * dt[5]) * dt[7], dw = (dt[3] * drz - dt[4] * drx) * dt[7];
          if (du < -0.0001 || dw < -0.0001 || du + dw > 1.0001) continue;
          const dy = dt[1] + dt[8] * drx + dt[9] * drz;
          if (dy <= yTop + 0.05 && dy > yBot) yBot = dy;
        }
      }
      if (yBot < yFeet + height) return true;
    }
    return false;
  }
  // CharacterController (radius=0.4, height=1.5, stepOffset=0.25) perimeter check + park outer bounds
  const PERIM = [[0, 0], [0.36, 0], [-0.36, 0], [0, 0.36], [0, -0.36], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]];
  function capsuleBlocked(x, z, yFeet, fromX = x, fromZ = z, stepUp = 0.25, height = 1.50) {
    if (x < -25.2 || x > 120.2 || z < -159.8 || z > 82.6) return true;
    for (let i = 0; i < PERIM.length; i++) {
      const ox = PERIM[i][0], oz = PERIM[i][1];
      if (blocked(x + ox, z + oz, yFeet, fromX + ox, fromZ + oz, stepUp, height)) return true;
    }
    return false;
  }
  const trickSphere = compileTrickSphere(scene);
  return { floor, ceiling, blocked, capsuleBlocked, trickSphere, triangles };
}
