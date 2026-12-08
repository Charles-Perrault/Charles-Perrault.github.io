let pendingMoves = 0, resetCount = false, queued = false;

export function countMove(delta = 1, reset = false) {
  if (reset) { pendingMoves = 0; resetCount = true; }
  pendingMoves += delta;
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    const detail = { delta: pendingMoves, reset: resetCount };
    pendingMoves = 0;
    resetCount = queued = false;
    window.dispatchEvent(new CustomEvent('playground-move-count', { detail }));
  });
}

export function reverseButton(anchor, run) {
  const button = document.createElement('button');
  button.id = 'reverse-scramble';
  button.type = 'button';
  button.textContent = 'Undo scramble';
  button.disabled = true;
  button.onclick = run;
  anchor.after(button);
  return button;
}

export function recordedTurns(anchor, invert, play) {
  const history = [];
  const button = reverseButton(anchor, () => {
    play(history.slice().reverse().map(move => ({ ...invert(move), reversing: true })));
  });
  return {
    record(move) {
      if (move.reversing) history.pop();
      else history.push(move);
      countMove();
    },
    clear() { history.length = 0; countMove(0, true); },
    sync(busy = false) {
      button.disabled = busy || history.length === 0;
    },
  };
}

export function scramblePlayback({apply, invert, render, update, speed, preview, framePolicy, trackHistory = false}) {
  let moves = [], cursor = 0, frame = 0, previous = 0, credit = 0;
  let lowerBound = 0;
  const committed = trackHistory ? [] : null;
  let signedRate = null, forcedDirection = 0, direction = 1, paused = false;
  const report = () => update?.({
    cursor, total: moves.length, playing: Boolean(frame),
    historyLength: committed?.length ?? cursor,
    paused: Boolean(frame) && (paused || (signedRate === 0 && !forcedDirection)),
  });
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    credit = previous = 0;
    paused = false;
    preview?.(null, 0);
    report();
  };
  const canMove = dir => Boolean(dir < 0 ? cursor > lowerBound : cursor < moves.length);
  const next = dir => dir < 0 ? invert(moves[cursor - 1]) : moves[cursor];
  function tick(now) {
    const selectedRate = signedRate ?? Math.max(0.001, Number(speed()) || 24);
    const dir = forcedDirection || Math.sign(selectedRate);
    if (!dir || paused) {
      previous = now;
      frame = requestAnimationFrame(tick);
      return;
    }
    if (dir !== direction) {
      direction = dir;
      credit = 0;
      preview?.(null, 0);
    }
    const policy = framePolicy?.({cursor,total:moves.length,direction:dir,rate:selectedRate});
    const rate=policy?.rate ?? selectedRate;
    credit += Math.min(100, previous ? now - previous : 0) * Math.abs(rate || (forcedDirection ? speed() || 24 : 0)) / 1000;
    credit = Math.min(credit, policy?.maxCredit ?? Infinity);
    previous = now;
    const deadline = performance.now() + 7;
    let changed = false;
    let allowance = policy?.maxMoves ?? Infinity;
    while (credit >= 1 && canMove(dir) && allowance-- > 0) {
      const move = next(dir);
      if (apply(move, dir) === false) { stop(); render(); return; }
      if (dir > 0) committed?.push(move);
      else committed?.pop();
      if (committed) countMove();
      cursor += dir;
      credit--;
      changed = true;
      if (performance.now() >= deadline) break;
    }
    if (!canMove(dir)) stop();
    else {
      frame = requestAnimationFrame(tick);
      preview?.(next(dir), Math.min(credit, 1));
      report();
    }
    if (changed || preview) render();
  }
  const resume = () => {
    if (!frame) frame = requestAnimationFrame(tick);
    report();
  };
  window.addEventListener('playback-rate', event => {
    signedRate = event.detail;
    paused = false;
    if (signedRate !== null) forcedDirection = 0;
    const dir = forcedDirection || (signedRate === null ? 1 : Math.sign(signedRate));
    if (dir && canMove(dir) && !frame) {
      resume();
    } else if (frame) report();
  });
  return {
    start(sequence, instant = false, forward = false) {
      stop();
      forcedDirection = forward ? 1 : 0;
      moves = Array.from(sequence);
      cursor = 0;
      lowerBound = 0;
      if (!instant) {
        resume();
        return;
      }
      while (cursor < moves.length && apply(moves[cursor]) !== false) {
        committed?.push(moves[cursor]);
        cursor++;
      }
      if (committed) countMove(cursor);
      if (cursor < moves.length) moves.length = cursor;
      render();
      report();
    },
    undo(count = Infinity) {
      if (!(committed?.length ?? cursor)) return;
      stop();
      if (committed) {
        moves = committed.slice();
        cursor = moves.length;
      }
      lowerBound = Math.max(0, cursor - count);
      forcedDirection = -1;
      resume();
    },
    stop,
    togglePause() {
      if (!frame) return;
      if (signedRate === 0) signedRate = null;
      else paused = !paused;
      report();
    },
    clear() {
      moves = [];
      cursor = 0;
      lowerBound = 0;
      stop();
    },
    reset() {
      if (committed) committed.length = 0;
      if (committed) countMove(0, true);
      this.clear();
    },
    record(move, notify = true, count = true) {
      committed?.push(move);
      if (committed && count) countMove();
      if (notify) report();
    },
    forgetLast(notify = true) {
      committed?.pop();
      if (committed) countMove();
      if (notify) report();
    },
    get historyLength() { return committed?.length ?? cursor; },
    get cursor() { return cursor; },
    get total() { return moves.length; },
    get playing() { return Boolean(frame); },
  };
}
