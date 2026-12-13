// Keyboard input only: each keypress becomes one queued action, so a turn
// is exactly one move, wait, rest or interaction. No mouse, no polling.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_NEW = 4;

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  K: [0, -1], J: [0, 1], H: [-1, 0], L: [1, 0],
};

export function createInput(target) {
  const queue = [];
  let actions = 0;

  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (MOVES[key]) {
      event.preventDefault();
      queue.push({ kind: 'move', dx: MOVES[key][0], dy: MOVES[key][1] });
      return;
    }
    if (key === '.' || key === ' ') {
      event.preventDefault();
      queue.push({ kind: 'wait' });
    } else if (key === 'e' || key === 'E') {
      queue.push({ kind: 'interact' });
    } else if (key === 'r' || key === 'R') {
      queue.push({ kind: 'rest' });
    } else if (key === 'Enter') {
      actions |= ACTION_CONFIRM;
    } else if (key === 'p' || key === 'P' || key === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (key === 'n' || key === 'N') {
      actions |= ACTION_NEW;
    }
  }

  target.addEventListener('keydown', onKey);

  return {
    takeTurn() {
      return queue.shift() ?? null;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    clearTurns() {
      queue.length = 0;
    },
  };
}
