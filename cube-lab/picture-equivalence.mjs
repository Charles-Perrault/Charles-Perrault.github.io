const faceCount = 6;

/**
 * Group entire image crops from the actual rendered six-face atlas. Groups
 * use their first matching face index, so IDs are stable and transferable.
 * A fingerprint only avoids needless comparisons: equal hashes are always
 * checked byte by byte. A single shared tile does not make pictures equal.
 */
export function pictureFaceGroups(source, tileSize = source?.height) {
  const rgba = source?.data ?? source;
  const stride = faceCount * tileSize * 4;
  if (!Number.isSafeInteger(tileSize) || tileSize < 1 || !ArrayBuffer.isView(rgba) ||
      rgba.BYTES_PER_ELEMENT !== 1 || rgba.length !== stride * tileSize ||
      (source?.width != null && source.width !== faceCount * tileSize)) {
    throw new TypeError('Expected a six-face square RGBA picture atlas.');
  }
  const span = tileSize * 4;
  const fingerprints = Array.from({length:faceCount}, (_, face) => {
    let hash = 0x811c9dc5;
    for (let row=0; row<tileSize; row++) {
      const start = row * stride + face * span;
      for (let i=start; i<start+span; i++) hash = Math.imul(hash ^ rgba[i],0x01000193);
    }
    return hash >>> 0;
  });
  function equalFaces(a,b) {
    for (let row=0; row<tileSize; row++) {
      const left = row * stride + a * span, right = row * stride + b * span;
      for (let i=0; i<span; i++) if (rgba[left+i] !== rgba[right+i]) return false;
    }
    return true;
  }
  return fingerprints.map((hash,face) => {
    for (let candidate=0; candidate<face; candidate++) {
      if (fingerprints[candidate] === hash && equalFaces(candidate,face)) return candidate;
    }
    return face;
  });
}

/**
 * Test the pictured goal, not the hidden six-color goal. Same-image tiles
 * may come from any matching face but only count at their exact row/column
 * and displayed orientation. With no metadata, preserve strict identities.
 */
export function isPictureSolved(state, groups) {
  if (!groups) return state.isSolved();
  if (groups.length !== faceCount ||
      Array.from(groups).some(key => !Number.isInteger(key) || key < 0 || key >= faceCount)) {
    throw new TypeError('Expected six picture image group IDs.');
  }
  const [cols,rows,faces,turns,highCols,highRows]=state.channels;
  const n=state.size;
  for (let face=0; face<faceCount; face++) {
    const rotation=cols.orientations[face], group=groups[face];
    for (let row=0; row<n; row++) for (let col=0; col<n; col++) {
      const source=faces.stickerAt(face,row,col);
      if (groups[source] !== group ||
          cols.stickerAt(face,row,col) !== (col & 255) ||
          rows.stickerAt(face,row,col) !== (row & 255) ||
          ((turns.stickerAt(face,row,col)+rotation) & 3) !== 0 ||
          (state.wide && (highCols.stickerAt(face,row,col) !== col >>> 8 ||
                          highRows.stickerAt(face,row,col) !== row >>> 8))) return false;
    }
  }
  return true;
}
