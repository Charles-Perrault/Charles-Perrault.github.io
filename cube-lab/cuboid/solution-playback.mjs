// Never catch up by committing multiple solution turns before a paint.
const maxTurnsPerSecond = 24;

export function solutionFrame({direction, rate}) {
  return {
    rate: direction * Math.min(maxTurnsPerSecond, Math.abs(rate) || maxTurnsPerSecond),
    maxMoves: 1,
    maxCredit: 1,
  };
}
