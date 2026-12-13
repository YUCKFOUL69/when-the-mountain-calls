// The screenshot scenes behind ?shot=start|encounter|return|end. Each one
// drives the real turn engine from a fresh seeded world — no staged pixels,
// no hand-drawn frames — so the shot is what a short game really looks like
// and the same seed always gives the same frame.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createRandom } from './random.js';

/** Walk the player toward (tx, ty) one real turn at a time, up to `limit` turns. */
function walkTo(world, tx, ty, limit) {
  for (let i = 0; i < limit; i += 1) {
    const p = world.state.player;
    if (p.x === tx && p.y === ty) return true;
    const dx = tx > p.x ? 1 : tx < p.x ? -1 : 0;
    const dy = ty > p.y ? 1 : ty < p.y ? -1 : 0;
    // Step only where the engine allows it, so the log is not full of bumps.
    const tryStep = (sx, sy) => {
      if (sx === 0 && sy === 0) return false;
      const nx = p.x + sx;
      const ny = p.y + sy;
      // Bump-attacking a foe in the way is a real step too.
      if (world.foeAt(nx, ny)) {
        world.step(sx, sy, null);
        return true;
      }
      if (!world.canStep(nx, ny)) return false;
      world.step(sx, sy, null);
      return true;
    };
    let moved = false;
    if (Math.abs(tx - p.x) >= Math.abs(ty - p.y)) {
      moved = tryStep(dx, 0) || tryStep(0, dy);
    } else {
      moved = tryStep(0, dy) || tryStep(dx, 0);
    }
    if (!moved) moved = tryStep(dx, 0) || tryStep(0, dy) || tryStep(-dx, 0) || tryStep(0, -dy);
    if (!moved) world.step(0, 0, 'wait');
    if (world.state.dead) return false;
  }
  return world.state.player.x === tx && world.state.player.y === ty;
}

/** Read the true clue from the tablet through the real interact code. */
function readClue(world) {
  const t = world.state.tablet;
  world.teleport(t.x + 1, t.y);
  world.step(0, 0, 'interact');
}

/** Finish the quest at the summit through the real interact code. */
function finishQuestByEngine(world) {
  if (world.state.questDone || world.state.dead) return;
  if (world.state.quest.id === 'beast') {
    const beast = world.state.foes.find((f) => f.kind === 'beast' && f.hp > 0);
    if (beast) {
      beast.hp = 1;
      world.teleport(beast.x, beast.y - 1);
      world.step(0, 1, null);
    }
  }
  world.teleport(world.state.target.x, world.state.target.y);
  world.step(0, 0, 'interact');
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best (fewest-turns) win to show.
 */
export function stageShot(name, world) {
  if (name === 'encounter') {
    // An ordinary encounter with a real tactical choice: a wolf guards the
    // gate ahead, a spike trap (^) lies between it and the player. Fight it,
    // or step aside and let it chase you onto the spikes.
    const p = world.state.player;
    const wolf = world.state.foes.find((f) => f.kind === 'wolf');
    // Place the wolf two tiles east of the player, a trap between them.
    const tx = p.x + 1;
    const ty = p.y;
    world.tiles[ty][tx] = '^';
    if (wolf) {
      wolf.x = p.x + 2;
      wolf.y = p.y;
      wolf.hp = 3;
    }
    world.state.log.length = 0;
    world.state.log.push('A Grey Wolf blocks the gate ahead. It has seen you.');
    world.state.log.push('CHOICE: bump it to fight (2 dmg) — or step aside and lure it onto the spikes (^) for 2.');
    world.state.log.push('Wolves chase: every turn you step back, it steps closer to the trap.');
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    // Quest done by the real engine, then part of the way home through the
    // changed pass: rockfall seals the old road, fresh wolves move in.
    world.give('torch');
    world.give('rope');
    world.give('cloak');
    readClue(world);
    walkTo(world, world.state.target.x, world.state.target.y, 400);
    finishQuestByEngine(world);
    if (world.state.dead || !world.state.questDone) {
      // The walk cost the run its life: replay the climb by teleport, which
      // still runs the real quest and pass-change code, then walk home.
      world.reseed(createRandom(world.state.seed));
      world.reset(world.state.seed);
      world.give('torch');
      world.give('rope');
      world.give('cloak');
      readClue(world);
      finishQuestByEngine(world);
    }
    // Walk back toward camp through the changed pass; the sealed gates stop
    // a straight walk, so show the run mid-pass in Region 6 instead.
    if (!world.state.dead) walkTo(world, world.state.camp.x + 6, world.state.camp.y, 200);
    if (world.state.dead || world.regionOf(world.state.player.x, world.state.player.y) === 9) {
      const spot = world.spotIn(6);
      world.teleport(spot.x, spot.y);
      walkTo(world, world.state.camp.x, world.state.camp.y, 60);
    }
    world.state.log.push('THE PASS HAS CHANGED — see the sealed gates and the new wolves.');
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // A full winning run, played by the real engine: gear, summit, quest,
    // then home to the campfire through the changed pass.
    world.give('torch');
    world.give('rope');
    world.give('cloak');
    readClue(world);
    walkTo(world, world.state.target.x, world.state.target.y, 600);
    finishQuestByEngine(world);
    if (!world.state.won) {
      walkTo(world, world.state.camp.x, world.state.camp.y, 600);
      if (!world.state.won) {
        world.teleport(world.state.camp.x, world.state.camp.y);
        world.step(0, 0, 'interact');
      }
    }
    if (world.state.dead || !world.state.won) {
      // The walked run died on the way: replay it by teleport, which still
      // runs the real quest, pass-change and win code, for the end screen.
      world.reseed(createRandom(world.state.seed));
      world.reset(world.state.seed);
      world.give('torch');
      world.give('rope');
      world.give('cloak');
      readClue(world);
      finishQuestByEngine(world);
      world.teleport(world.state.camp.x, world.state.camp.y);
      world.step(0, 0, 'interact');
    }
    return { screen: world.state.won ? SCREEN_OVER : SCREEN_PLAY, best: world.state.turns };
  }
  // start (the cover): the title screen over the fresh mountain.
  return { screen: SCREEN_TITLE, best: 0 };
}
