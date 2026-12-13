// The game's rules and state, with no drawing and no browser in it: the seeded
// nine-region mountain pass, the adventurer, foes, gear, the quest, and the
// pass that changes on the way back. step() advances one turn and returns what
// happened as bit flags, so the caller can react without the world knowing
// about screens or sound.
import { COLS, ROWS, FOES, GEAR, PLAYER_ATK, PLAYER_MAX_HP, QUESTS } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_LOG = 1;
export const EVENT_PICKUP = 2;
export const EVENT_QUEST = 4;
export const EVENT_RETURN = 8;
export const EVENT_DEAD = 16;
export const EVENT_WON = 32;

// Region borders: columns 21/42 and rows 9/18 split the 64x28 map into 3x3 regions.
const RX = [0, 21, 42, COLS];
const RY = [0, 9, 18, ROWS];

export function regionOf(x, y) {
  const rx = x < 21 ? 0 : x < 42 ? 1 : 2;
  const ry = y < 9 ? 0 : y < 18 ? 1 : 2;
  return ry * 3 + rx + 1;
}

function regionBounds(region) {
  const r = region - 1;
  const rx = r % 3;
  const ry = Math.floor(r / 3);
  return { x0: RX[rx], x1: RX[rx + 1], y0: RY[ry], y1: RY[ry + 1] };
}

export function createWorld(random) {
  // The random stream is replaceable, so a seed always rebuilds the same
  // mountain: reseed, then reset(seed).
  let rng = random;
  function reseed(next) {
    rng = next;
  }
  const tiles = [];
  for (let y = 0; y < ROWS; y += 1) tiles.push(new Array(COLS).fill('#'));
  let centres = [];
  const state = {
    seed: 0,
    quest: QUESTS[0],
    player: { x: 0, y: 0, hp: PLAYER_MAX_HP },
    foes: [],
    items: [],
    target: { x: 0, y: 0 },
    tablet: { x: 0, y: 0 },
    camp: { x: 0, y: 0 },
    gates: [],
    gear: {},
    clueFound: false,
    questDone: false,
    returning: false,
    won: false,
    dead: false,
    cause: '',
    turns: 0,
    kills: 0,
    herbs: 0,
    regionsVisited: {},
    lastRegion: 1,
    log: [],
    passChanged: false,
    changeNote: '',
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 7) state.log.shift();
  }

  function tile(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
    return tiles[y][x];
  }

  function setTile(x, y, ch) {
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles[y][x] = ch;
  }

  function carveRoom(x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) setTile(x, y, '.');
    }
  }

  function carveHCorridor(y, x0, x1) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) {
      if (tile(x, y) === '#') setTile(x, y, '.');
    }
  }

  function carveVCorridor(x, y0, y1) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
      if (tile(x, y) === '#') setTile(x, y, '.');
    }
  }

  function randomFloorIn(region, margin) {
    const b = regionBounds(region);
    for (let tries = 0; tries < 200; tries += 1) {
      const x = b.x0 + margin + Math.floor(rng() * (b.x1 - b.x0 - margin * 2));
      const y = b.y0 + margin + Math.floor(rng() * (b.y1 - b.y0 - margin * 2));
      if (tile(x, y) === '.') return { x, y };
    }
    return { x: Math.floor((b.x0 + b.x1) / 2), y: Math.floor((b.y0 + b.y1) / 2) };
  }

  function foeAt(x, y) {
    for (const foe of state.foes) if (foe.hp > 0 && foe.x === x && foe.y === y) return foe;
    return null;
  }

  function itemAt(x, y) {
    for (const item of state.items) if (!item.taken && item.x === x && item.y === y) return item;
    return null;
  }

  function passable(x, y, forFoe) {
    const t = tile(x, y);
    if (t === '#' || t === '~') return false;
    if (t === '=' && !forFoe && !state.gear.rope) return false;
    if (t === '=' && forFoe) return false;
    if (foeAt(x, y)) return false;
    return true;
  }

  function isSafeWater(x, y) {
    const pass = (ch) => ch === '.' || ch === ',' || ch === '+' || ch === 'H' || ch === '=';
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const adj = [];
    for (const [dx, dy] of dirs) {
      const ch = tile(x + dx, y + dy);
      if (ch === '+') return false;
      if (pass(ch)) adj.push([x + dx, y + dy]);
    }
    if (adj.length <= 1) return true;
    const seen = new Set([`${adj[0][0]},${adj[0][1]}`]);
    const queue = [adj[0]];
    for (let i = 0; i < queue.length; i += 1) {
      const [cx, cy] = queue[i];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx === x && ny === y) continue;
        if (Math.abs(nx - x) > 1 || Math.abs(ny - y) > 1) continue;
        const key = `${nx},${ny}`;
        if (!seen.has(key) && pass(tile(nx, ny))) {
          seen.add(key);
          queue.push([nx, ny]);
        }
      }
    }
    return adj.every(([ax, ay]) => seen.has(`${ax},${ay}`));
  }

  function spawnFoe(kind, region) {
    let spot = randomFloorIn(region, 1);
    for (let tries = 0; tries < 20 && (foeAt(spot.x, spot.y) || (spot.x === state.player.x && spot.y === state.player.y)); tries += 1) {
      spot = randomFloorIn(region, 1);
    }
    const def = FOES[kind];
    state.foes.push({ kind, glyph: def.glyph, name: def.name, hp: def.hp, atk: def.atk, chase: def.chase, x: spot.x, y: spot.y, slow: false });
  }

  function reset(seed) {
    state.seed = seed;
    for (let y = 0; y < ROWS; y += 1) tiles[y].fill('#');
    state.foes = [];
    state.items = [];
    state.gates = [];
    state.gear = {};
    state.clueFound = false;
    state.questDone = false;
    state.returning = false;
    state.won = false;
    state.dead = false;
    state.cause = '';
    state.turns = 0;
    state.kills = 0;
    state.herbs = 0;
    state.regionsVisited = { 1: true };
    state.lastRegion = 1;
    state.log = [];
    state.passChanged = false;
    state.changeNote = '';

    // The seed picks exactly one quest.
    state.quest = QUESTS[Math.floor(rng() * QUESTS.length)];

    // One room per region, then corridors joining neighbours through gates.
    centres = [];
    for (let region = 1; region <= 9; region += 1) {
      const b = regionBounds(region);
      const w = 8 + Math.floor(rng() * 8);
      const h = 4 + Math.floor(rng() * 3);
      const x0 = b.x0 + 1 + Math.floor(rng() * Math.max(1, b.x1 - b.x0 - w - 2));
      const y0 = b.y0 + 1 + Math.floor(rng() * Math.max(1, b.y1 - b.y0 - h - 2));
      carveRoom(x0, y0, x0 + w, y0 + h);
      centres.push({ x: x0 + Math.floor(w / 2), y: y0 + Math.floor(h / 2) });
    }
    // Horizontal gates between region columns.
    for (let ry = 0; ry < 3; ry += 1) {
      for (let rx = 0; rx < 2; rx += 1) {
        const a = centres[ry * 3 + rx];
        const b = centres[ry * 3 + rx + 1];
        const gy = a.y;
        const gx = RX[rx + 1];
        carveHCorridor(gy, a.x, b.x);
        carveVCorridor(b.x, gy, b.y);
        setTile(gx, gy, '+');
        state.gates.push({ x: gx, y: gy, sealed: false });
      }
    }
    // Vertical gates between region rows.
    for (let rx = 0; rx < 3; rx += 1) {
      for (let ry = 0; ry < 2; ry += 1) {
        const a = centres[ry * 3 + rx];
        const b = centres[(ry + 1) * 3 + rx];
        const gx = a.x;
        const gy = RY[ry + 1];
        carveVCorridor(gx, a.y, b.y);
        carveHCorridor(b.y, gx, b.x);
        setTile(gx, gy, '+');
        state.gates.push({ x: gx, y: gy, sealed: false });
      }
    }

    // Region flavour: scree, pools, traps, the chasm of Region 7.
    for (let region = 1; region <= 9; region += 1) {
      const b = regionBounds(region);
      for (let i = 0; i < 10; i += 1) {
        const x = b.x0 + 1 + Math.floor(rng() * (b.x1 - b.x0 - 2));
        const y = b.y0 + 1 + Math.floor(rng() * (b.y1 - b.y0 - 2));
        if (tile(x, y) === '.') setTile(x, y, region === 8 ? ',' : ',');
      }
      if (region === 6 || region === 7) {
        for (let i = 0; i < 2; i += 1) {
          const spot = randomFloorIn(region, 1);
          if (isSafeWater(spot.x, spot.y)) setTile(spot.x, spot.y, '~');
        }
      }
      // Spike traps, never on a gate, the camp, or the summit target.
      const traps = region === 5 ? 4 : 2;
      for (let i = 0; i < traps; i += 1) {
        let spot = randomFloorIn(region, 1);
        for (let tries = 0; tries < 20 && ((spot.x === centres[0].x && spot.y === centres[0].y) || (spot.x === centres[8].x && spot.y === centres[8].y)); tries += 1) {
          spot = randomFloorIn(region, 1);
        }
        if ((tile(spot.x, spot.y) === '.' || tile(spot.x, spot.y) === ',')
          && !(spot.x === centres[0].x && spot.y === centres[0].y)
          && !(spot.x === centres[8].x && spot.y === centres[8].y)) {
          setTile(spot.x, spot.y, '^');
        }
      }
    }
    // The chasm: a vertical band across Region 7, crossed only with a rope.
    {
      const b = regionBounds(7);
      const midX = b.x0 + Math.floor((b.x1 - b.x0) / 2);
      const cx = Math.max(midX, centres[3].x + 1, centres[6].x + 1);
      const placeChasm = (col) => {
        let placed = 0;
        for (let y = b.y0 + 1; y < b.y1 - 1; y += 1) {
          const ch = tile(col, y);
          if (ch === '.' || ch === ',' || ch === '^') {
            setTile(col, y, '=');
            placed += 1;
          }
        }
        return placed;
      };
      if (placeChasm(cx) === 0) placeChasm(centres[6].x);
    }

    // Camp (start) in Region 1, quest target in Region 9.
    state.camp = centres[0];
    setTile(state.camp.x, state.camp.y, 'H');
    state.player.x = state.camp.x;
    state.player.y = state.camp.y;
    state.player.hp = PLAYER_MAX_HP;
    state.target = { x: centres[8].x, y: centres[8].y };

    // The true clue: a stone tablet in Region 2.
    state.tablet = randomFloorIn(2, 1);

    const freeItemFloor = (region) => {
      let spot = randomFloorIn(region, 1);
      for (let tries = 0; tries < 20 && ((spot.x === state.tablet.x && spot.y === state.tablet.y) || itemAt(spot.x, spot.y)); tries += 1) {
        spot = randomFloorIn(region, 1);
      }
      return spot;
    };

    // Gear, one piece per region as the brief's gating demands.
    for (const key of Object.keys(GEAR)) {
      const spot = freeItemFloor(GEAR[key].region);
      state.items.push({ kind: key, name: GEAR[key].name, glyph: GEAR[key].glyph, x: spot.x, y: spot.y, taken: false });
    }
    // Healing herbs.
    for (const region of [3, 5, 7]) {
      const spot = freeItemFloor(region);
      state.items.push({ kind: 'herb', name: 'Mountain Herb', glyph: '%', x: spot.x, y: spot.y, taken: false });
    }

    // Foes: wolves prowl the middle pass, bats haunt the dark caves of Region 5,
    // a warden guards the high gates, the Beast waits at the summit.
    spawnFoe('wolf', 3);
    spawnFoe('wolf', 5);
    spawnFoe('wolf', 6);
    spawnFoe('wolf', 7);
    spawnFoe('bat', 5);
    spawnFoe('bat', 5);
    spawnFoe('warden', 8);
    spawnFoe('warden', 6);
    if (state.quest.id === 'beast') {
      const def = FOES.beast;
      state.foes.push({ kind: 'beast', glyph: def.glyph, name: def.name, hp: def.hp, atk: def.atk, chase: def.chase, x: state.target.x, y: state.target.y, slow: false });
    }

    log(`Seed ${seed} — Quest: ${state.quest.name}.`);
    log('Find the stone tablet in Region 2: it holds the true clue.');
    log('Reach the campfire H in Region 1 to end the run.');
  }

  function clueText() {
    const q = state.quest;
    if (q.id === 'relic') return 'CLUE (true): the Sunken Relic sleeps in Region 9, past the chasm — bring a Rope.';
    if (q.id === 'curse') return 'CLUE (true): the Cursed Altar stands in Region 9 — only Torchlight breaks it.';
    return 'CLUE (true): the Mountain Beast dens in Region 9 — strike it, then run for the camp.';
  }

  function hurtPlayer(amount, cause) {
    state.player.hp -= amount;
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      state.dead = true;
      state.cause = cause;
      log(`You die — ${cause}. The mountain keeps you.`);
      return EVENT_DEAD;
    }
    return EVENT_NONE;
  }

  function triggerPassChange() {
    if (state.passChanged) return;
    state.passChanged = true;
    // Rockfall seals two gates of the road you came up.
    const sealed = [];
    for (const gate of state.gates) {
      if (!gate.sealed && sealed.length < 2 && (gate.x === 21 || gate.x === 42)) {
        setTile(gate.x, gate.y, '#');
        gate.sealed = true;
        sealed.push(gate);
      }
    }
    // A hidden stair opens in Region 5: a new gate on its east wall.
    const b = regionBounds(5);
    let sy = b.y0 + 2 + Math.floor(rng() * (b.y1 - b.y0 - 4));
    if (sy === centres[4].y) {
      sy = sy > b.y0 + 2 ? sy - 1 : sy + 1;
    }
    carveVCorridor(centres[4].x, centres[4].y, sy);
    carveHCorridor(sy, centres[4].x, centres[5].x);
    carveVCorridor(centres[5].x, centres[5].y, sy);
    setTile(42, sy, '+');
    if (!state.gates.some((g) => g.x === 42 && g.y === sy)) {
      state.gates.push({ x: 42, y: sy, sealed: false });
    }
    // Fresh wolves move into the changed pass.
    spawnFoe('wolf', 6);
    spawnFoe('wolf', 7);
    spawnFoe('wolf', 8);
    state.changeNote = 'THE PASS HAS CHANGED: rockfall seals the old road, wolves move in, a hidden stair opens in Region 5.';
    log(state.changeNote);
    log('Find the hidden stair (+) in Region 5, or pick another road home.');
  }

  function completeQuest() {
    state.questDone = true;
    state.returning = true;
    log(state.quest.doneText);
    triggerPassChange();
    return EVENT_QUEST | EVENT_RETURN;
  }

  function interact() {
    const p = state.player;
    let events = EVENT_NONE;
    // Clue tablet (adjacent counts).
    if (Math.abs(p.x - state.tablet.x) + Math.abs(p.y - state.tablet.y) <= 1 && !state.clueFound) {
      state.clueFound = true;
      log(clueText());
      events |= EVENT_LOG;
    }
    // Quest target: on it or beside it.
    const near = Math.abs(p.x - state.target.x) + Math.abs(p.y - state.target.y) <= 1;
    if (near && !state.questDone) {
      if (state.quest.id === 'relic') {
        events |= completeQuest();
      } else if (state.quest.id === 'curse') {
        if (!state.gear.torch) {
          log('The altar hums with cold. It needs Torchlight — find a Torch first.');
          events |= EVENT_LOG;
        } else {
          events |= completeQuest();
        }
      } else if (state.quest.id === 'beast') {
        const beast = state.foes.find((f) => f.kind === 'beast' && f.hp > 0);
        if (beast) {
          log('The Beast is still alive! Strike it down first (bump into it).');
          events |= EVENT_LOG;
        } else {
          events |= completeQuest();
        }
      }
    }
    // Camp: ending the run.
    if (p.x === state.camp.x && p.y === state.camp.y) {
      if (state.questDone && state.returning) {
        state.won = true;
        log('You reach the campfire with the quest done. The run is over — you lived.');
        return events | EVENT_WON;
      }
      log('The campfire crackles. The mountain waits above.');
      events |= EVENT_LOG;
    }
    return events;
  }

  function pickupAt(x, y) {
    const item = itemAt(x, y);
    if (!item) return EVENT_NONE;
    item.taken = true;
    if (item.kind === 'herb') {
      state.herbs += 1;
      state.player.hp = Math.min(PLAYER_MAX_HP, state.player.hp + 3);
      log('Mountain Herb: +3 HP. You chew the bitter leaves.');
    } else {
      state.gear[item.kind] = true;
      log(`You take the ${item.name}. ${GEAR[item.kind].blurb}`);
    }
    return EVENT_PICKUP;
  }

  function foeStep(foe) {
    if (foe.hp <= 0) return EVENT_NONE;
    // Wardens are slow: they move every other turn.
    if (foe.kind === 'warden') {
      foe.slow = !foe.slow;
      if (foe.slow) return EVENT_NONE;
    }
    const p = state.player;
    const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
    if (dist === 1) {
      log(`The ${foe.name} hits you for ${foe.atk}.`);
      return hurtPlayer(foe.atk, `slain by a ${foe.name}`);
    }
    let dx = 0;
    let dy = 0;
    if (foe.kind === 'bat') {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];
      const pick = dirs[Math.floor(rng() * dirs.length)];
      dx = pick[0];
      dy = pick[1];
    } else if (dist <= foe.chase) {
      // Chase along the axis with the bigger gap.
      if (Math.abs(p.x - foe.x) >= Math.abs(p.y - foe.y)) dx = p.x > foe.x ? 1 : p.x < foe.x ? -1 : 0;
      else dy = p.y > foe.y ? 1 : p.y < foe.y ? -1 : 0;
    } else {
      return EVENT_NONE;
    }
    const nx = foe.x + dx;
    const ny = foe.y + dy;
    if (nx === p.x && ny === p.y) {
      log(`The ${foe.name} hits you for ${foe.atk}.`);
      return hurtPlayer(foe.atk, `slain by a ${foe.name}`);
    }
    if (!passable(nx, ny, true)) return EVENT_NONE;
    foe.x = nx;
    foe.y = ny;
    // Lured onto a spike trap: the trap bites the foe instead of you.
    if (tile(nx, ny) === '^') {
      setTile(nx, ny, '.');
      foe.hp -= 2;
      log(`The ${foe.name} blunders onto the spikes (^) for 2!`);
      if (foe.hp <= 0) {
        state.kills += 1;
        log(`The ${foe.name} dies on the spikes.`);
      }
    }
    return EVENT_NONE;
  }

  function foesTurn() {
    let events = EVENT_NONE;
    for (const foe of state.foes) {
      events |= foeStep(foe);
      if (state.dead) break;
    }
    return events;
  }

  function noteRegion() {
    const region = regionOf(state.player.x, state.player.y);
    state.regionsVisited[region] = true;
    if (region !== state.lastRegion) {
      if (region === 8 && !state.gear.cloak) {
        log('The frozen shelf bites: -1 HP without a Warm Cloak.');
        hurtPlayer(1, 'frozen on the high shelf');
      } else if (region === 5 && !state.gear.torch) {
        log('Region 5 is pitch dark. Without a Torch you cannot see the traps.');
      } else if (region === 9) {
        log(`Region 9 — the summit. ${state.quest.target} is here.`);
      } else {
        log(`Region ${region} of 9.`);
      }
      state.lastRegion = region;
    }
  }

  /** One keyboard turn. dx/dy move, or action 'wait' | 'rest' | 'interact'. */
  function step(dx, dy, action) {
    if (state.dead || state.won) return EVENT_NONE;
    let events = EVENT_NONE;
    const p = state.player;
    if (action === 'interact') {
      events |= interact();
      if (state.won) return events | EVENT_WON;
      if (state.dead) return events | EVENT_DEAD;
      state.turns += 1;
      events |= foesTurn();
      return events;
    }
    if (action === 'rest') {
      if (p.hp < PLAYER_MAX_HP) {
        p.hp += 1;
        log('You rest a turn and catch your breath. +1 HP.');
      } else {
        log('You are already at full strength.');
      }
      state.turns += 1;
      events |= foesTurn();
      return events;
    }
    if (action === 'wait') {
      state.turns += 1;
      events |= foesTurn();
      return events;
    }
    // Move (or bump-attack).
    const nx = p.x + dx;
    const ny = p.y + dy;
    const foe = foeAt(nx, ny);
    if (foe) {
      foe.hp -= PLAYER_ATK;
      log(`You strike the ${foe.name} for ${PLAYER_ATK}.`);
      if (foe.hp <= 0) {
        state.kills += 1;
        log(`The ${foe.name} falls.`);
        if (foe.kind === 'beast') log('The Beast is dead. Press E at its den to finish the quest.');
      }
    } else if (!passable(nx, ny, false)) {
      const t = tile(nx, ny);
      if (t === '=') log('The chasm yawns below. You need a Rope to cross.');
      else if (t === '~') log('The icy stream is too deep to wade.');
      else log('The way is blocked.');
      return EVENT_LOG;
    } else {
      p.x = nx;
      p.y = ny;
      events |= pickupAt(nx, ny);
      if (tile(nx, ny) === '^') {
        setTile(nx, ny, '.');
        log('Spikes! -1 HP.');
        events |= hurtPlayer(1, 'bled out on the spikes');
        if (state.dead) return events | EVENT_DEAD;
      }
      noteRegion();
      if (state.dead) return events | EVENT_DEAD;
    }
    state.turns += 1;
    events |= foesTurn();
    if (state.dead) return events | EVENT_DEAD;
    return events;
  }

  // ---- helpers for the screenshot scenes (shots.js drives the real engine) ----
  function canStep(x, y) {
    return passable(x, y, false) && !foeAt(x, y);
  }

  function spotIn(region) {
    return randomFloorIn(region, 1);
  }

  function teleport(x, y) {
    state.player.x = x;
    state.player.y = y;
    noteRegion();
  }

  function give(kind) {
    state.gear[kind] = true;
  }

  function tileAt(x, y) {
    return tile(x, y);
  }

  function foeVisible(foe) {
    // In the dark caves of Region 5, without a Torch, foes past 3 tiles are unseen.
    if (!state.gear.torch && regionOf(state.player.x, state.player.y) === 5) {
      return Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y) <= 3;
    }
    return true;
  }

  function trapVisible(x, y) {
    if (tile(x, y) !== '^') return false;
    if (!state.gear.torch && regionOf(x, y) === 5) return false;
    return true;
  }

  function outcome() {
    if (state.won) {
      return `VICTORY — ${state.quest.name} done in ${state.turns} turns, ${state.kills} foes slain, ${Object.keys(state.regionsVisited).length}/9 regions seen.`;
    }
    if (state.dead) {
      return `DEATH — ${state.cause}, turn ${state.turns}, quest ${state.questDone ? 'done but the return failed' : 'unfinished'}.`;
    }
    return `RUN IN PROGRESS — turn ${state.turns}, Region ${regionOf(state.player.x, state.player.y)} of 9.`;
  }

  return {
    state,
    tiles,
    reseed,
    tileAt,
    regionOf,
    reset,
    step,
    interact,
    clueText,
    triggerPassChange,
    teleport,
    give,
    canStep,
    spotIn,
    foeVisible,
    trapVisible,
    outcome,
    foeAt,
    itemAt,
  };
}
