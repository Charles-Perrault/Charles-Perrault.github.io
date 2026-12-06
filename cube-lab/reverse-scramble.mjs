export function reverseButton(anchor, run) {
  const button = document.createElement('button');
  button.id = 'reverse-scramble';
  button.type = 'button';
  button.textContent = 'Reverse scramble';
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
    },
    clear() { history.length = 0; },
    sync(busy = false, available = true) {
      button.hidden = !available;
      button.disabled = busy || history.length === 0;
    },
  };
}
