import { bindStaticPolyhedralRenderer } from './renderer.mjs';

export function mountCatalanPuzzle(createModel) {
  const $ = (id) => document.getElementById(id);
  const canvas = $('sim-canvas');
  const titleEl = $('puzzle-title');
  const statusEl = $('puzzle-status');
  const moveCountEl = $('move-count');
  const statParts = $('stat-parts');
  const statAxes = $('stat-axes');
  const statMoves = $('stat-moves');
  const sourceNote = $('source-note');
  const btnScramble = $('btn-scramble');
  const btnReset = $('btn-reset');
  const btnUndo = $('btn-undo');
  const btnRedo = $('btn-redo');
  const btnView = $('btn-view');
  const rotorGrid = $('rotor-grid');

  const simulator = createModel();

  const renderer = bindStaticPolyhedralRenderer(canvas, simulator, {
    onMoveCommitted(move) {
      if (simulator.applyMove(move)) syncUi();
      else renderer.draw();
    },
  });

  function syncUi() {
    titleEl.textContent = simulator.meta.name;
    const solved = simulator.isSolved();
    statusEl.textContent = solved ? 'Solved' : 'Scrambled';
    statusEl.dataset.solved = String(solved);
    moveCountEl.textContent = String(simulator.history.length);

    const legal = simulator.legalMoves();
    const paintedCount = simulator.homeParts.filter((p) => p.painted).length;
    statParts.textContent = String(paintedCount);
    statAxes.textContent = String(simulator.axes.length);
    statMoves.textContent = String(legal.length);

    sourceNote.textContent = 'Simulator only';

    btnUndo.disabled = simulator.history.length === 0;
    btnRedo.disabled = simulator.redoStack.length === 0;

    rotorGrid.replaceChildren(
      ...legal.map((move) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = move.label;
        b.onclick = () => {
          if (simulator.applyMove(move)) syncUi();
        };
        return b;
      })
    );

    renderer.draw();
  }

  btnScramble.onclick = () => {
    simulator.scramble(18);
    syncUi();
  };
  btnReset.onclick = () => {
    simulator.reset();
    syncUi();
  };
  btnUndo.onclick = () => {
    if (simulator.undo()) syncUi();
  };
  btnRedo.onclick = () => {
    if (simulator.redo()) syncUi();
  };
  btnView.onclick = () => renderer.resetCamera();

  new ResizeObserver(() => renderer.draw()).observe(canvas);
  syncUi();

  if (new URLSearchParams(location.search).has('test')) window.__catalanPuzzleTest = {
    simulator,
    renderer,
    syncUi,
  };
}
