// Boot and the one loop: input is read every keypress, each one a turn, and
// the renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, SHOT_SEED } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_NEW, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (shot ? SHOT_SEED : Math.floor(Math.random() * 4294967296));

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// Debug handle for local playtesting (harmless in the shipped game).
window.__mountain = { world, seed };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  world.reseed(createRandom(seed));
  world.reset(seed);
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(window);
  let screen = SCREEN_TITLE;
  let best = readBest();
  world.reset(seed);

  function announce(message) {
    status.textContent = message;
  }

  function startGame(newSeed) {
    const fresh = newSeed ? Math.floor(Math.random() * 4294967296) : seed;
    world.reseed(createRandom(fresh));
    world.reset(fresh);
    input.clearTurns();
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.name}. Find the tablet in Region 2.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.won && (best === 0 || world.state.turns < best)) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.outcome());
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_NEW) {
      startGame(true);
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame(screen === SCREEN_OVER);
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    if (screen === SCREEN_PLAY) {
      const turn = input.takeTurn();
      if (turn) {
        if (turn.kind === 'move') world.step(turn.dx, turn.dy, null);
        else world.step(0, 0, turn.kind);
        if (world.state.dead || world.state.won) endGame();
        else if (world.state.log.length > 0) announce(world.state.log[world.state.log.length - 1]);
      }
    } else {
      input.clearTurns();
    }
    renderer.draw(world, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
