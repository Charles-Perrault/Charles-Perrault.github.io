import { OrbitTurns } from './orbit-turns.mjs?v=turbo-1';
import { createSolutionProgress } from './solution-progress.mjs';
import { Cube, formatTurn, parseMoves, scrambleLength, scrambleMoves, solvedColors } from './cube.mjs?v=turbo-1';
import { CubeRenderer } from './renderer.mjs?v=barrel-display-1';
import { greedyWhiteMoves } from './greedy-white.mjs?v=11';
import { maxPackedSize, PackedTurns, TurnTape, unpackTurns } from './packed-turns.mjs?v=turbo-1';
import { SolutionList } from './solution-list.mjs?v=19';
import { PictureState, pictureFaces } from './cube-display.mjs?v=2';
import { pictureFaceGroups, isPictureSolved } from './picture-equivalence.mjs';
import { validatePaintedCube } from './painted-cube.mjs?v=17';

const solveProgress = createSolutionProgress();
const get = (id) => document.getElementById(id);
const sizeInput = get('cube-size');
const speedInput = get('turn-speed');
const sequenceInput = get('move-sequence');
const status = get('cube-status');
const message = get('status-message');
const progress = get('turn-progress');
const planningEstimate = get('planning-estimate');
const stopButton = get('stop-turns');
const endSearchButton = get('end-search');
const playbackButton = get('playback-toggle');
const paintToggle = get('color-picker');
const paintPanel = get('color-panel');
const paintError = get('color-error');
const swatches = [...paintPanel.querySelectorAll('[data-color]')];
const solutionList = new SolutionList(get('solution-panel'));
const animatedButton = get('animate-scramble');
const instantButton = get('instant-scramble');
const lightScrambleForm = get('light-scramble-form');
const lightScrambleCount = get('light-scramble-count');
const undoScrambleButton = get('undo-scramble');
const solveWhiteButton = get('solve-white');
const greedyWhiteButton = get('greedy-white');
const solveBlocksButton = get('solve-white-blocks');
const solveYellowButton = get('solve-yellow');
const solveCubeButton = get('solve-cube');
const solveFastButton = get('solve-fast');
const solveBlindButton = get('solve-blind');
const solveEfficientButton = get('solve-efficient');
const solveCcmButton = get('solve-ccm');
const solveMessages = {
  full: { solved: 'Cube solved', alreadySolved: 'Cube already solved' },
  fast: { solved: 'Cube solved', alreadySolved: 'Cube already solved' },
  blind: { solved: 'Cube solved with Old Pochmann', alreadySolved: 'Cube already solved' },
  efficient: { solved: 'Cube solved', alreadySolved: 'Cube already solved' },
  ccm: { solved: 'Cube solved', alreadySolved: 'Cube already solved' },
  yellow: { solved: 'White and yellow centers solved', alreadySolved: 'White and yellow centers already solved' },
  blocks: { solved: 'White center solved with blocks', alreadySolved: 'White center already solved' },
  white: { solved: 'White center solved', alreadySolved: 'White center already solved' },
};
const incompleteSolve = 'Solve incomplete. Try again.';

function isFullSolve(stage) {
  return ['full', 'fast', 'blind', 'efficient', 'ccm'].includes(stage);
}

function solveGoalReached(stage) {
  if (isFullSolve(stage)) return activePicture() ? isPictureSolved(pictureState, pictureGroups) : cube.isSolved();
  return cube.hasSolvedCenters(stage === 'yellow' ? [3, 0] : [3]);
}
const faceButtons = [...document.querySelectorAll('[data-move]')];
const sizeButtons = [...document.querySelectorAll('[data-size]')];
const countFormat = new Intl.NumberFormat();

let cube = new Cube(3);
let paintDraft = null;
let paintChanges = 0;
let paintColor = 0;
const animationLimit = 100_000;
let turnHistory = new PackedTurns();

function rememberTurn(move) {
  turnHistory?.append(move);
}
let renderer;
let pictureState = null;
let pictureImages = [];
let pictureGroups = null;
let displayMode = 'cube';
let displayRequest = 0;
let sharedPictureKey = null;
const displayButtons = [...document.querySelectorAll('[data-display]')];
const picturePanel = get('picture-panel');
function activePicture() {
  return displayMode === 'gurt' || (displayMode === 'picture' && pictureImages.length) ? pictureState : null;
}
function makePictureState() {
  const state = new PictureState(cube.size);
  if (turnHistory) for (const move of turnHistory) state.apply(move);
  return state;
}
async function loadPicture(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}
async function displayAtlas(sources, nativeResolution = false) {
  const images = await Promise.all(sources.map(loadPicture));
  const tile = nativeResolution ? Math.min(images[0].width, images[0].height) : 128;
  const atlas = document.createElement('canvas');
  atlas.width = 6 * tile; atlas.height = tile;
  const ctx = atlas.getContext('2d');
  for (const [face, index] of pictureFaces(images.length).entries()) {
    const image = images[index], crop = Math.min(image.width, image.height);
    ctx.drawImage(image, (image.width-crop)/2, (image.height-crop)/2, crop, crop, face*tile, 0, tile, tile);
  }
  return atlas;
}
async function chooseDisplay(mode, { images = pictureImages, key = sharedPictureKey, request = ++displayRequest } = {}) {
  if (task || worker || paintDraft) return false;
  if ((mode === 'picture' || mode === 'gurt') && !turnHistory && !pictureState) {
    showMessage('Reset the cube before using pictures after editing colors'); return false;
  }
  let atlas = null;
  if (mode === 'gurt') atlas = await displayAtlas(['gurt.png'], true);
  if (mode === 'picture' && images.length) atlas = await displayAtlas(images);
  if (request !== displayRequest || task || worker || paintDraft) return false;
  if ((mode === 'picture' || mode === 'gurt') && !pictureState) pictureState = makePictureState();
  pictureGroups = atlas ? pictureFaceGroups(atlas.getContext('2d').getImageData(0, 0, atlas.width, atlas.height)) : null;
  pictureImages = images;
  sharedPictureKey = key;
  displayMode = mode;
  for (const button of displayButtons) button.setAttribute('aria-pressed', String(button.dataset.display === mode));
  picturePanel.hidden = mode !== 'picture';
  renderer.setDisplay(({ barrel: 1, sphere: 2 })[mode] || 0,
    activePicture() || null, atlas);
  setBusy(false);
  return true;
}
async function resizePicture(file) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadPicture(objectUrl), canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const crop = Math.min(image.width,image.height);
    canvas.getContext('2d').drawImage(image,(image.width-crop)/2,(image.height-crop)/2,crop,crop,0,0,128,128);
    return canvas.toDataURL('image/jpeg',0.72);
  } finally { URL.revokeObjectURL(objectUrl); }
}

let task = null;
let worker = null;
let frame = 0;
let totalMoves = 0;
let rate = speedInput.valueAsNumber;
let playbackOverride = null;
let playbackSession = null;
const invertMove = (move) => ({ ...move, turns: move.turns === 2 ? 2 : -move.turns });

function nextPlaybackMove(work) {
  work.pendingNew = false;
  const played = work.sequence ?? work.history;
  if (work.direction < 0) return work.cursor ? invertMove(played.at(work.cursor - 1)) : undefined;
  if (work.cursor < work.sourceIndex) return played.at(work.cursor);
  const move = work.sequence ? work.sequence.at(work.sourceIndex) : work.moves.next().value;
  if (move) work.pendingNew = true;
  return move;
}

function reverseTurns(turns) {
  const reversed = new PackedTurns();
  for (let i = turns.length - 1; i >= 0; i--) reversed.append(invertMove(turns.at(i)));
  return reversed;
}
function showMessage(text) {
  message.textContent = text;
}

function updateMoves() {
  get('moves-applied').textContent = countFormat.format(totalMoves);
}

function supportsCombinedCenters() {
  return cube.size >= 4 && cube.size <= maxPackedSize && !['picture', 'gurt'].includes(displayMode);
}

function setBusy(busy, label) {
  const editing = Boolean(paintDraft);
  const locked = busy || editing;
  const solved = !locked && solveGoalReached('full');
  status.textContent = busy ? label : editing ? 'Editing colors' : solved ? 'Solved' : 'Scrambled';
  status.dataset.state = locked ? 'busy' : solved ? 'solved' : 'scrambled';
  stopButton.disabled = !busy;
  paintToggle.disabled = busy || displayMode === 'gurt' || displayMode === 'picture';
  for (const button of displayButtons) button.disabled = locked;
  get('picture-files').disabled = locked;
  get('share-picture').disabled = locked;
  animatedButton.disabled = locked;
  instantButton.disabled = locked;
  lightScrambleForm.querySelector('button').disabled = locked;
  undoScrambleButton.disabled = locked || !turnHistory?.length;
  for (const button of [solveWhiteButton, greedyWhiteButton, solveBlocksButton, solveYellowButton]) {
    button.disabled = locked || cube.size < 3;
  }
  for (const button of [solveCubeButton, solveFastButton, ...faceButtons]) {
    button.disabled = locked;
  }
  solveBlindButton.disabled = locked || cube.size < 3;
  solveEfficientButton.disabled = locked || cube.size < 3;
  solveCcmButton.disabled = locked || !supportsCombinedCenters();
  get('move-form').querySelector('button').disabled = locked;
  get('reset-cube').disabled = editing;
  get('size-form').querySelector('button').disabled = editing;
  for (const button of sizeButtons) button.disabled = editing;
}

function stopWork() {
  solveProgress.hide();
  endSearchButton.hidden = true;
  endSearchButton.onclick = null;
  cancelAnimationFrame(frame);
  frame = 0;
  if (task?.sequence) solutionList.update(task, cube.size, { ended: true, force: true });
  task = null;
  if (worker) worker.terminate();
  worker = null;
  progress.hidden = true;
  planningEstimate.hidden = true;
  playbackButton.hidden = true;
}

function settle(text) {
  stopWork();
  if (!turnHistory && cube.faces.every((face, i) => face[0] === solvedColors[i]) && cube.isSolved()
    && (!pictureState || pictureState.isSolved())) {
    turnHistory = new PackedTurns();
  }
  renderer.cancelDrag();
  renderer.draw(cube);
  setBusy(false);
  showMessage(text);
}

function showSize() {
  sizeInput.value = cube.size;
  get('cube-dimensions').textContent = `${cube.size} × ${cube.size} × ${cube.size}`;
  get('scramble-count').textContent = countFormat.format(scrambleLength(cube.size));
  get('size-link').href = `#id=${cube.size}`;
  for (const button of sizeButtons)
    button.setAttribute('aria-pressed', Number(button.dataset.size) === cube.size);
  updateMoves();
}

function resizeCube(size, updateUrl = true) {
  if (paintDraft) return;
  playbackSession = null;
  if (!Number.isSafeInteger(size) || size < 2) {
    showMessage('Enter a whole cube size of 2 or greater.');
    return;
  }
  if (size > renderer.maxSize) {
    showMessage(`This device supports up to ${countFormat.format(renderer.maxSize)} layers.`);
    return;
  }
  if (size !== cube.size) {
    let next, nextPicture;
    try {
      next = new Cube(size);
      nextPicture = pictureState ? new PictureState(size) : null;
      renderer.draw(next);
    } catch (error) {
      showMessage(
        error instanceof RangeError ? 'This cube is too large for available memory.' : error.message,
      );
      return;
    }
    cube = next;
    pictureState = nextPicture;
    if (activePicture()) renderer.setDisplay(0, pictureState);
    turnHistory = new PackedTurns();
    totalMoves = 0;
    settle('Ready to turn');
    solutionList.clear();
  }
  if (updateUrl && location.hash !== `#id=${size}`) history.pushState(null, '', `#id=${size}`);
  showSize();
}

function openColorPicker() {
  if (task || worker || paintDraft) return;
  try {
    paintDraft = cube.clone();
  } catch (error) {
    showMessage(error instanceof RangeError ? 'There is not enough memory to edit this cube.' : error.message);
    return;
  }
  paintChanges = 0;
  renderer.cancelDrag();
  renderer.draw(paintDraft);
  paintToggle.hidden = true;
  paintPanel.hidden = false;
  get('cube-canvas').classList.add('painting');
  paintError.textContent = '';
  setBusy(false);
  showMessage('Pick a color and click a sticker');
  swatches[paintColor].focus();
}

function paintSticker(face, row, col) {
  const previous = paintDraft.stickerAt(face, row, col);
  if (!paintDraft.setSticker(face, row, col, paintColor)) return;
  const original = cube.stickerAt(face, row, col);
  paintChanges += Number(paintColor !== original) - Number(previous !== original);
  paintError.textContent = '';
  renderer.draw(paintDraft);
}

function closeColorPicker(apply) {
  if (!paintDraft) return;
  if (apply && paintChanges) {
    const error = validatePaintedCube(paintDraft);
    if (error) {
      paintError.textContent = error;
      return;
    }
    cube = paintDraft;
    pictureState = null;
    turnHistory = null;
    totalMoves = 0;
    updateMoves();
    solutionList.clear();
  }
  paintDraft = null;
  paintPanel.hidden = true;
  paintToggle.hidden = false;
  get('cube-canvas').classList.remove('painting');
  settle(apply ? 'Cube colors applied' : 'Color changes discarded');
  paintToggle.focus();
}

function useHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const value = params.get('id');
  const size = value === null ? 3 : /^\d+$/.test(value) ? Number(value) : NaN;
  if (paintDraft && size !== cube.size) closeColorPicker(false);
  resizeCube(size, false);
  const encoded = params.getAll('picture');
  if ([1, 2, 3, 6].includes(encoded.length)) {
    const key = JSON.stringify(encoded);
    if (sharedPictureKey !== key || displayMode !== 'picture') {
      const images = encoded.map(data => 'data:image/jpeg;base64,' + data);
      chooseDisplay('picture', { images, key }).catch(() => showMessage('Could not load picture link'));
    }
  } else if (sharedPictureKey !== null) {
    chooseDisplay(displayMode === 'picture' ? 'cube' : displayMode, { images: [], key: null })
      .catch(() => showMessage('Could not clear shared picture'));
  }
}

function updateSpeed() {
  const next = speedInput.valueAsNumber;
  if (speedInput.validity.valid && next > 0 && Number.isFinite(next)) {
    playbackOverride = null;
    if (next > animationLimit && rate <= animationLimit && task && renderer.move) renderer.draw(cube);
    rate = next;
    const formatted = next < 0.01 || next >= 1e7 ? next.toExponential(2) : countFormat.format(next);
    get('speed-rate').textContent = `${formatted} ${next === 1 ? 'turn' : 'turns'}/sec`;
  } else {
    get('speed-rate').textContent = 'Enter a positive speed';
  }
  if (task) updatePlaybackDirection(1, rate);
}

function updatePlaybackDirection(direction, nextRate = rate) {
  rate = nextRate;
  if (!task) return;
  cancelAnimationFrame(frame);
  frame = 0;
  if (direction !== 0) task.direction = direction;
  task.move = nextPlaybackMove(task);
  task.progress = 0;
  task.lastTime = performance.now();
  if (direction === 0) {
    task.paused = true;
    if (renderer.move) renderer.draw(cube);
    playbackButton.textContent = 'Resume';
    status.textContent = 'Paused';
    showMessage('Playback paused');
    return;
  }
  task.paused = false;
  playbackButton.textContent = 'Pause';
  status.textContent = task.label;
  showMessage(task.move ? task.playingMessage : direction < 0 ? 'At beginning' : 'Waiting for more solution moves');
  if (task.move) frame = requestAnimationFrame(animate);
}

function animate(now) {
  frame = 0;
  const work = task;
  if (!work || work.paused) return;
  let turnCredit = work.progress + (Math.min(Math.max(now - work.lastTime, 0), 100) / 1000) * rate;
  work.lastTime = now;
  const snap = rate > animationLimit;
  const deadline = performance.now() + Math.max(2, (snap ? 12 : 7) - work.drawCost);
  let applied = 0, operations = 0;
  const orbits = snap && !pictureState && work.sequence instanceof OrbitTurns ? work.sequence : null;
  // Use the available frame time when the requested rate exceeds the refresh rate.
  while (turnCredit >= 1 && work.move) {
    const shot = orbits?.applyShot(cube, renderer, work.cursor, work.direction, turnCredit);
    if (shot < 0) break;
    if (shot > 0) {
      if (turnHistory) {
        if (!(turnHistory instanceof TurnTape)) turnHistory = new TurnTape(turnHistory);
        turnHistory.appendSpan(orbits, work.direction > 0 ? work.cursor : work.cursor - 1, shot, work.direction);
      }
      work.cursor += work.direction * shot;
      work.done = work.cursor;
      work.sourceIndex = Math.max(work.sourceIndex, work.cursor);
      applied += shot;
      turnCredit -= shot;
      work.move = nextPlaybackMove(work);
      if ((++operations & 31) === 0 && performance.now() >= deadline) {
        turnCredit = 0;
        break;
      }
      continue;
    }
    const move = work.move;
    const wasNew = work.pendingNew;
    work.pendingNew = false;
    const forwardMove = work.direction < 0 ? invertMove(move) : move;
    if (wasNew) {
      work.history?.appendExact(forwardMove);
      work.sourceIndex++;
    }
    renderer.recordTurn(cube, move);
    cube.apply(move);
    pictureState?.apply(move);
    rememberTurn(move);
    work.cursor += work.direction;
    work.done = work.cursor;
    applied++;
    turnCredit--;
    work.sourceIndex = Math.max(work.sourceIndex, work.cursor);
    work.move = nextPlaybackMove(work);
    const checkBudget = (applied & 15) === 0 || cube.size >= 2048 || (move.endLayer ?? move.layer) - move.layer >= 16;
    if (checkBudget && performance.now() >= deadline) {
      turnCredit = 0;
      break;
    }
  }
  // Present the committed stickers before publishing their move count.
  if (applied || renderer.move || (!snap && work.move)) {
    const drawStarted = performance.now();
    renderer.draw(cube, !snap && turnCredit > 0 ? work.move : null, turnCredit);
    work.drawCost = (work.drawCost + performance.now() - drawStarted) / 2;
  }
  if (applied) {
    totalMoves += applied;
    updateMoves();
    if (!work.live) {
      progress.value = work.done;
      if (work.center) solveProgress.play(work.done, work.count);
    }
  }
  if (work.sequence) solutionList.update(work, cube.size, { snap });
  if (work.move) {
    work.progress = turnCredit;
    frame = requestAnimationFrame(animate);
  } else if (work.direction < 0) {
    work.progress = 0;
    showMessage('At beginning');
  } else if (work.live) {
    work.progress = 0;
    showMessage('Waiting for more solution moves');
  } else finishPlayback(work);
}

function finishPlayback(work) {
  playbackSession = { history: work.sequence ?? work.history, cursor: work.cursor };
  settle(work.greedy ? greedyWhiteResult() : work.center && !solveGoalReached(work.center) ? incompleteSolve : work.complete);
}

function resumePlaybackSession(direction, nextRate) {
  if (task || !playbackSession?.history.length) return;
  const session = playbackSession;
  playbackSession = null;
  beginTurns(null, session.history.length, { sequence: session.history });
  if (!task) return;
  cancelAnimationFrame(frame);
  frame = 0;
  task.cursor = session.cursor;
  task.done = session.cursor;
  task.sourceIndex = session.history.length;
  task.pendingNew = false;
  task.move = undefined;
  updatePlaybackDirection(direction, nextRate);
}

function greedyWhiteResult() {
  return cube.hasSolvedCenters([3]) ? 'White center solved' : 'No improving turn or pair found';
}

function togglePlayback() {
  if (!task) return;
  if (task.paused) {
    task.paused = false;
    task.started = true;
    task.lastTime = performance.now();
    playbackButton.textContent = 'Pause';
    status.textContent = task.label;
    showMessage(task.move ? task.playingMessage : 'Waiting for more solution moves');
    if (task.move) frame = requestAnimationFrame(animate);
  } else {
    task.paused = true;
    cancelAnimationFrame(frame);
    frame = 0;
    playbackButton.textContent = 'Resume';
    if (rate > animationLimit) renderer.draw(cube);
    status.textContent = 'Paused';
    showMessage('Playback paused');
  }
  if (task.sequence) solutionList.update(task, cube.size, { snap: rate > animationLimit, force: true });
}

function beginTurns(moves, count, { scramble = false, center = '', start = 0, greedy = false, backend = '', sequence, live = false, undo = false } = {}) {
  if (paintDraft || task || (worker && !live) || !count) return;
  if (center !== 'blind') get('blind-memo').hidden = true;
  const move = sequence ? sequence.at(0) : moves.next().value;
  if (greedy && !move) {
    showMessage(greedyWhiteResult());
    return;
  }
  const label = center || greedy ? 'Solving' : scramble ? 'Scrambling' : 'Turning';
  const solveCount = countFormat.format(count);
  const playingMessage = greedy
    ? 'Picking the best turn for white on D'
    : center
      ? live ? 'Solving while planning ahead' : `Solving in ${solveCount} turns`
      : scramble
        ? `Playing ${countFormat.format(count)} turns`
        : count === 1
          ? formatTurn(move, cube.size)
          : 'Playing move sequence';
  task = {
    moves,
    sequence,
    move,
    count,
    live,
    center,
    greedy,
    label,
    playingMessage,
    paused: false,
    started: true,
    progress: start,
    done: 0,
    sourceIndex: 0,
    cursor: 0,
    history: sequence ? null : new PackedTurns(),
    direction: undo || playbackOverride === null || playbackOverride === 0 ? 1 : Math.sign(playbackOverride),
    pendingNew: true,
    scramble,
    lastTime: performance.now(),
    drawCost: 0,
    complete: center
      ? center === 'ccm' && backend === 'Weighted centers (CCM fallback)'
        ? 'Cube solved with Weighted centers (CCM fallback)'
        : solveMessages[center].solved
      : scramble
        ? 'Scramble complete'
        : count === 1
          ? `${formatTurn(move, cube.size)} complete`
          : 'Sequence complete',
  };
  task.paused = !undo && playbackOverride === 0;
  if (task.direction < 0) task.move = undefined;
  if (playbackOverride) rate = Math.abs(playbackOverride);
  renderer.cancelDrag();
  setBusy(true, label);
  playbackButton.hidden = false;
  playbackButton.textContent = 'Pause';
  if (center) {
    const source = backend ? ` from ${backend}` : '';
    const detail = live ? 'Planning ahead' : `${solveCount} turns`;
    showMessage(`Solving${source} · ${detail}`);
  } else showMessage(playingMessage);
  progress.max = count;
  progress.value = 0;
  if (live) progress.removeAttribute('value');
  if (center && !live) solveProgress.play(0, count);
  planningEstimate.hidden = true;
  progress.setAttribute('aria-label', 'Turn progress');
  progress.hidden = greedy || (!live && count === 1);
  if (sequence) solutionList.update(task, cube.size, { force: true });
  else solutionList.clear();
  renderer.draw(cube, start && rate <= animationLimit ? move : null, start);
  if (task.paused) {
    playbackButton.textContent = 'Resume';
    status.textContent = 'Paused';
  } else frame = requestAnimationFrame(animate);
}

function acceptSolutionBatch(batch, center, packed = true, backend = '', orbits = false) {
  if (!task) {
    const sequence = orbits ? new OrbitTurns(cube.size - 1) : packed ? new PackedTurns() : batch;
    if (orbits) sequence.append(batch);
    else if (packed) sequence.appendWords(batch);
    beginTurns(null, sequence.length, { center, backend, sequence, live: true });
    return;
  }
  if (orbits) {
    if (!(task.sequence instanceof OrbitTurns)) task.sequence = new OrbitTurns(cube.size - 1, task.sequence);
    task.sequence.append(batch);
  } else if (packed) task.sequence.appendWords(batch);
  else task.sequence.push(...batch);
  task.count = task.sequence.length;
  if (!task.move) {
    task.move = nextPlaybackMove(task);
    if (task.move && !task.paused) {
      task.lastTime = performance.now();
      showMessage(task.playingMessage);
      frame = requestAnimationFrame(animate);
    }
  }
  solutionList.update(task, cube.size, { snap: rate > animationLimit });
}

function finishSolutionStream() {
  worker.terminate();
  worker = null;
  const work = task;
  work.live = false;
  if (!work.move && work.direction > 0) {
    finishPlayback(work);
    return;
  }
  const total = countFormat.format(work.count);
  work.playingMessage = `Solving in ${total} turns`;
  progress.max = work.count;
  progress.value = work.done;
  solveProgress.play(work.done, work.count);
  if (!work.paused) showMessage(work.playingMessage);
  solutionList.update(work, cube.size, { snap: rate > animationLimit, force: true });
}

function instantScramble() {
  if (paintDraft || task || worker) return;
  playbackSession = null;
  solutionList.clear();
  renderer.cancelDrag();
  const { size, faces, orientations } = cube;
  try {
    const job = new Worker(new URL('./scramble-worker.mjs?v=14', import.meta.url), { type: 'module' });
    worker = job;
    job.onmessage = ({ data }) => {
      if (worker !== job) return;
      if (data.error) {
        settle(data.error);
        return;
      }
      cube = new Cube(size, data.faces, data.orientations);
      const sequence = new PackedTurns();
      for (const move of unpackTurns(data.history)) { sequence.append(move); pictureState?.apply(move); rememberTurn(move); }
      playbackSession = { history: sequence, cursor: sequence.length };
      totalMoves += scrambleLength(size);
      updateMoves();
      settle('Scramble complete');
    };
    job.onerror = () => {
      if (worker === job) settle('Could not scramble the cube. Try again.');
    };
    // The worker gets copies. Stopping a scramble leaves the previous puzzle intact.
    job.postMessage({ size, faces, orientations });
  } catch {
    settle('Could not start instant scramble.');
    return;
  }
  setBusy(true, 'Scrambling');
  showMessage('Applying scramble');
}

function startSolve(center) {
  if (paintDraft || task || worker) return;
  const efficient = center === 'efficient';
  if (center === 'ccm' && !supportsCombinedCenters()) return;
  const pictureSolve = isFullSolve(center) && activePicture();
  if ((center === 'blind' || efficient) && cube.size < 3) return;
  if (pictureSolve && isPictureSolved(pictureState, pictureGroups)) {
    showMessage('Picture already solved');
    return;
  }
  if (cube.size === 2 && center !== 'full' && center !== 'fast') {
    showMessage('A 2 × 2 × 2 cube has no centers');
    return;
  }
  solutionList.clear();
  const blindMemo = get('blind-memo');
  blindMemo.replaceChildren();
  if (center === 'blind' && cube.size > 3) {
    const key = document.createElement('div');
    key.textContent = 'Sticker numbers: U, R, F, D, L, B faces, left to right and top to bottom.';
    blindMemo.append(key);
  }
  blindMemo.hidden = true;
  renderer.cancelDrag();
  try {
    const job = new Worker(new URL('./solver-worker.mjs?v=turbo-1', import.meta.url), { type: 'module' });
    worker = job;
    solveProgress.plan();
    let bestSearch;
    let phase = 'white';
    let phaseStarted = performance.now();
    const showPlanningProgress = (nextPhase, fraction) => {
      if (phase !== nextPhase) {
        phase = nextPhase;
        phaseStarted = performance.now();
        const subject = { brobdicube: 'with Brobdicube', fallback: 'with the browser solver', cuda: 'white blocks on the GPU', edges: 'edge pairing', finish: 'the 3 × 3 finish' }[phase] ?? `the ${phase} center`;
        const stages = {
          verify: 'Checking Brobdicube solution',
          'ccm-combine': 'Combining center moves',
          'ccm-replay': 'Verifying the combined center moves solution',
          'ccm-fallback': 'CCM unavailable; planning with Weighted centers instead',
          'direct-search': 'Checking for a short solution',
          'three-search': 'Searching for a short 3×3 solution',
          'optimal-search': 'Finding the shortest 2×2 solution',
          'four-tables': 'Preparing 4×4 search tables',
          'four-search': 'Searching 4×4 solutions',
          'gulli-download': 'Loading Gullicube search tables',
          'gulli-prep': 'Preparing Gullicube search',
          'gulli-search': 'Searching for shorter solutions',
          picture: 'Planning exact picture tiles',
          'orbit-wings': 'Planning wing orbits',
          'orbit-wing-cycles': 'Queuing wing moves',
          'orbit-centers': 'Planning center orbits',
        };
        const stageMessage = stages[phase] ?? `Planning ${subject}`;
        showMessage(phase === 'gulli-search' && bestSearch
          ? `${stageMessage} · Best so far: ${countFormat.format(bestSearch.length)} turns`
          : stageMessage);
        progress.setAttribute('aria-label', stageMessage);
      }
      solveProgress.plan(fraction, progress.getAttribute('aria-label'));
      if (fraction === null) {
        progress.removeAttribute('value');
        planningEstimate.textContent = '';
        return;
      }
      progress.value = fraction * 100;
      planningEstimate.textContent = `~${Math.floor(progress.value)}%`;
      const elapsed = (performance.now() - phaseStarted) / 1000;
      if (fraction >= 0.05 && elapsed >= 2) {
        const remaining = (elapsed * (1 - fraction)) / fraction;
        const time =
          remaining < 60 ? `${Math.max(1, Math.round(remaining))}s` : `${Math.round(remaining / 60)}m`;
        planningEstimate.textContent += ` · ~${time} left`;
      }
    };
    job.onmessage = ({ data }) => {
      if (worker !== job) return;
      if (data.bestSearch) {
        bestSearch = data.bestSearch;
        showMessage(`Searching for shorter solutions · Best so far: ${countFormat.format(bestSearch.length)} turns`);
        return;
      }
      if (data.progress) {
        if (!task || task.live) showPlanningProgress(data.progress.phase, data.progress.fraction);
        return;
      }
      if (data.orbitBatch) {
        acceptSolutionBatch(data.orbitBatch, center, false, '', true);
        return;
      }
      if (data.batch) {
        acceptSolutionBatch(data.batch, center, true, data.backend ?? 'Brobdicube');
        return;
      }
      if (data.blindStage) {
        const line = document.createElement('div');
        line.textContent = data.memo.length ? `${data.blindStage}: ${data.memo.join(' ')}` : data.blindStage;
        blindMemo.append(line);
        if (cube.size > 32 && blindMemo.children.length > 17) blindMemo.children[1].remove();
        blindMemo.hidden = false;
        if (!data.movesBatch) return;
      }
      if (data.movesBatch) {
        acceptSolutionBatch(data.movesBatch, center, false);
        return;
      }
      if (data.streamEnd) {
        finishSolutionStream();
        return;
      }
      if (data.error) { settle(data.error); return; }
      stopWork();
      const count = data.packed?.length ?? data.moves?.length ?? 0;
      if (data.error || !count) {
        settle(data.error || (solveGoalReached(center) ? solveMessages[center].alreadySolved : incompleteSolve));
        return;
      }
      const sequence = data.moves ?? new PackedTurns();
      if (data.packed) sequence.appendWords(data.packed);
      beginTurns(null, count, { center, backend: data.backend, sequence });
    };
    job.onerror = () => {
      if (worker === job) settle('Could not plan the solve');
    };
    setBusy(true, 'Solving');
    if (!pictureSolve && cube.size >= 5 && cube.size <= 7 && (center === 'full' || center === 'fast')) {
      endSearchButton.hidden = false;
      endSearchButton.onclick = () => {
        if (worker !== job) return;
        if (!bestSearch) {
          settle('Search ended before finding a solution');
          return;
        }
        stopWork();
        beginTurns(null, bestSearch.length, { center, backend: 'Gullicube', sequence: bestSearch });
      };
    }
    const planningLabel = efficient ? 'Planning by piece orbit' : 'Planning blind solve';
    showMessage(center === 'ccm' ? 'Planning combined center moves' : center === 'blind' || efficient ? planningLabel : center === 'blocks' ? 'Planning the white center with blocks' : 'Planning the white center');
    progress.max = 100;
    progress.setAttribute('aria-label', 'Planning progress for the white center');
    progress.hidden = false;
    planningEstimate.hidden = false;
    if (center === 'blind' || efficient) {
      progress.removeAttribute('value');
      progress.setAttribute('aria-label', planningLabel);
    } else showPlanningProgress('white', 0);
    job.postMessage({
      size: cube.size,
      faces: cube.faces,
      orientations: cube.orientations,
      center: efficient ? 'blind' : center,
      efficient,
      picture: pictureSolve ? {
        faces: pictureState.channels.map(channel => channel.faces),
        orientations: pictureState.channels[0].orientations,
        groups: pictureGroups,
      } : undefined,
      history: center === 'fast' ? turnHistory?.view?.().slice() : undefined,
      brobdicube: location.port === '8766' || new URLSearchParams(location.search).get('brobdicube') === '1',
      cuda: new URLSearchParams(location.search).get('cuda') === '1',
    });
  } catch {
    settle('Could not start the solve');
  }
}

function applyNotation(text) {
  try {
    const moves = parseMoves(text, cube.size);
    if (moves.length) beginTurns(moves.values(), moves.length);
    else showMessage('Enter a move sequence.');
  } catch (error) {
    showMessage(error.message);
  }
}

function initialize() {
  try {
    renderer = new CubeRenderer(get('cube-canvas'));
    renderer.draw(cube);
  } catch (error) {
    showMessage(error.message);
    document.querySelectorAll('.controls button, .controls input, #reset-view').forEach((control) => {
      control.disabled = true;
    });
    return;
  }

  renderer.canTurn = () => !paintDraft && !task && !worker;
  renderer.canPaint = () => Boolean(paintDraft);
  renderer.onPaint = paintSticker;
  renderer.onTurn = (move, start) => beginTurns([move].values(), 1, { start });
  for (const button of displayButtons) button.addEventListener('click', () => chooseDisplay(button.dataset.display).catch(error => showMessage(error.message)));
  get('picture-files').addEventListener('change', async event => {
    const files = [...event.target.files];
    const message = get('picture-message');
    if (task || worker || paintDraft) return;
    const request = ++displayRequest;
    if (![1,2,3,6].includes(files.length)) { message.textContent = 'Choose 1, 2, 3, or 6 images.'; return; }
    try {
      const images = await Promise.all(files.map(resizePicture));
      if (request !== displayRequest) return;
      const applied = await chooseDisplay('picture', { images, key: null, request });
      if (request === displayRequest) message.textContent = applied ? 'Images are cropped to squares for the cube.' :
        'Picture not changed. Try again after solving or scrambling.';
    } catch {
      if (request === displayRequest) message.textContent = 'Could not read those images.';
    }
  });
  get('share-picture').addEventListener('click', async () => {
    if (!pictureImages.length) { get('picture-message').textContent = 'Choose images first.'; return; }
    const url = new URL(location.href); url.hash = '';
    const params = new URLSearchParams({id: String(cube.size)});
    for (const image of pictureImages) params.append('picture',image.split(',')[1]);
    url.hash = params.toString();
    try { await navigator.clipboard.writeText(url.href); get('picture-message').textContent = 'Picture link copied.'; }
    catch { get('picture-message').textContent = 'Clipboard unavailable; copy the link from the address bar.'; location.hash = params.toString(); }
  });
  paintToggle.addEventListener('click', openColorPicker);
  get('paint-by-position').addEventListener('click', () => {
    if (!paintDraft) return;
    const face = Number(get('paint-face').value);
    const row = get('paint-row').valueAsNumber;
    const col = get('paint-col').valueAsNumber;
    if (![row, col].every(n => Number.isInteger(n) && n >= 1 && n <= cube.size)) {
      paintError.textContent = `Enter a row and column between 1 and ${cube.size}.`;
      return;
    }
    paintSticker(face, row - 1, col - 1);
    showMessage(`Painted ${get('paint-face').selectedOptions[0].textContent}, row ${row}, column ${col}`);
  });
  get('apply-colors').addEventListener('click', () => closeColorPicker(true));
  get('cancel-colors').addEventListener('click', () => closeColorPicker(false));
  for (const button of swatches) {
    button.addEventListener('click', () => {
      paintColor = Number(button.dataset.color);
      for (const swatch of swatches) swatch.setAttribute('aria-pressed', String(swatch === button));
    });
  }
  paintPanel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeColorPicker(false);
  });
  get('reset-view').addEventListener('click', () => renderer.resetView());
  get('size-form').addEventListener('submit', (event) => {
    event.preventDefault();
    resizeCube(sizeInput.valueAsNumber);
  });
  for (const button of sizeButtons)
    button.addEventListener('click', () => resizeCube(Number(button.dataset.size)));
  window.addEventListener('hashchange', useHash);
  get('size-link').addEventListener('click', async (event) => {
    event.preventDefault();
    const link = get('size-link').href;
    try {
      await navigator.clipboard.writeText(link);
      showMessage('Size link copied');
    } catch {
      if (location.href !== link) history.replaceState(null, '', link);
      showMessage('Size link is in the address bar');
    }
  });
  speedInput.addEventListener('input', updateSpeed);
  window.addEventListener('playback-rate', ({ detail: signedRate }) => {
    if (signedRate === null) return;
    playbackOverride = signedRate;
    const direction = Math.sign(signedRate);
    const selectedRate = Math.abs(signedRate) || rate;
    if (!task && direction) resumePlaybackSession(direction, selectedRate);
    else updatePlaybackDirection(direction, selectedRate);
  });
  animatedButton.addEventListener('click', () =>
    beginTurns(scrambleMoves(cube.size), scrambleLength(cube.size), { scramble: true }),
  );
  instantButton.addEventListener('click', instantScramble);
  undoScrambleButton.addEventListener('click', () => {
    if (!turnHistory?.length || task || worker) return;
    let inverse;
    if (turnHistory instanceof TurnTape) {
      // Rewinding reads from a stable tape while recording into a new one.
      inverse = new TurnTape();
      inverse.appendSpan(turnHistory, turnHistory.length - 1, turnHistory.length, -1);
      turnHistory = new TurnTape(turnHistory);
    } else inverse = reverseTurns(turnHistory);
    playbackSession = null;
    beginTurns(null, inverse.length, { sequence: inverse, undo: true });
    if (task) {
      task.complete = 'Recorded turns rewound';
      task.playingMessage = `Rewinding ${countFormat.format(inverse.length)} recorded turns`;
      showMessage(task.playingMessage);
    }
  });
  lightScrambleForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const count = lightScrambleCount.valueAsNumber;
    if (!Number.isSafeInteger(count) || count < 1) {
      showMessage('Enter a positive whole number of moves');
      return;
    }
    beginTurns(scrambleMoves(cube.size, Math.random, count), count, { scramble: true });
  });
  solveWhiteButton.addEventListener('click', () => startSolve('white'));
  greedyWhiteButton.addEventListener('click', () => {
    if (cube.size === 2) {
      showMessage('A 2 × 2 × 2 cube has no centers');
      return;
    }
    beginTurns(greedyWhiteMoves(cube), 2 * (cube.size - 2) ** 2, { greedy: true });
  });
  solveBlocksButton.addEventListener('click', () => startSolve('blocks'));
  solveYellowButton.addEventListener('click', () => startSolve('yellow'));
  solveCubeButton.addEventListener('click', () => startSolve('full'));
  solveFastButton.addEventListener('click', () => startSolve('fast'));
  solveCcmButton.addEventListener('click', () => startSolve('ccm'));
  solveBlindButton.addEventListener('click', () => startSolve('blind'));
  solveEfficientButton.addEventListener('click', () => startSolve('efficient'));
  stopButton.addEventListener('click', () => settle('Stopped'));
  playbackButton.addEventListener('click', togglePlayback);
  get('reset-cube').addEventListener('click', () => {
    playbackSession = null;
      cube.reset();
    if (pictureState) { pictureState = new PictureState(cube.size); if (displayMode === 'picture' || displayMode === 'gurt') renderer.setDisplay(0, pictureState); }
    turnHistory = new PackedTurns();
    totalMoves = 0;
    updateMoves();
    settle('Cube reset');
    solutionList.clear();
  });
  for (const button of faceButtons) {
    button.addEventListener('click', (event) =>
      applyNotation(button.dataset.move + (event.shiftKey ? "'" : '')),
    );
  }
  get('move-form').addEventListener('submit', (event) => {
    event.preventDefault();
    applyNotation(sequenceInput.value);
  });
  get('cube-canvas').addEventListener('keydown', (event) => {
    if (!event.altKey && !event.ctrlKey && !event.metaKey && /^[UDRLFB]$/i.test(event.key)) {
      applyNotation(event.key.toUpperCase() + (event.shiftKey ? "'" : ''));
    }
    if (event.key === 'Escape') {
      if (paintDraft) closeColorPicker(false);
      else if (task || worker) settle('Stopped');
      else renderer.cancelDrag();
    }
  });

  showSize();
  setBusy(false);
  updateSpeed();
  useHash();
  if (sharedPictureKey === null) {
    const display = new URLSearchParams(location.search).get('display');
    if (['barrel', 'sphere', 'gurt', 'picture'].includes(display)) chooseDisplay(display).catch(error => showMessage(error.message));
  }
}

initialize();
