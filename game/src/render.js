// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 field is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Monospace ASCII glyphs, no images.
import { CELL_H, CELL_W, COLS, FIELD_H, FIELD_W, FONT, MAP_X, MAP_Y, PANEL_W, PANEL_X, PLAYER_MAX_HP, PALETTE, ROWS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TILE_COLORS = {
  '#': PALETTE.wall,
  '.': PALETTE.floor,
  ',': PALETTE.floorDim,
  '~': PALETTE.water,
  '^': PALETTE.trap,
  '=': PALETTE.chasm,
  '+': PALETTE.gate,
  H: PALETTE.good,
};

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width) {
      lines.push(line.trim());
      line = word;
    } else {
      line += ' ' + word;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD_W, height / FIELD_H);
    view.x = (width - FIELD_W * view.scale) / 2;
    view.y = (height - FIELD_H * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function cell(ch, cx, cy, color, bg) {
    const x = MAP_X + cx * CELL_W;
    const y = MAP_Y + cy * CELL_H;
    if (bg) {
      context.fillStyle = bg;
      context.fillRect(x, y, CELL_W, CELL_H);
    }
    context.font = `bold 16px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(ch, x + CELL_W / 2, y + CELL_H / 2 + 1);
  }

  function drawHeader(world) {
    const s = world.state;
    context.fillStyle = PALETTE.header;
    context.fillRect(0, 0, FIELD_W, MAP_Y);
    text('WHEN THE MOUNTAIN CALLS', 12, 26, 20, PALETTE.title, 'left', true);
    text(`SEED ${s.seed}`, 400, 25, 15, PALETTE.muted, 'left');
    text(`TURN ${s.turns}`, 540, 25, 15, PALETTE.text, 'left');
    const hpText = `HP ${s.player.hp}/${PLAYER_MAX_HP}`;
    text(hpText, 660, 25, 15, s.player.hp <= 3 ? PALETTE.bad : PALETTE.good, 'left', true);
    context.fillStyle = '#2a3040';
    context.fillRect(790, 12, 150, 14);
    context.fillStyle = s.player.hp <= 3 ? PALETTE.bad : PALETTE.good;
    context.fillRect(790, 12, Math.round(150 * (s.player.hp / PLAYER_MAX_HP)), 14);
    text(`REGION ${world.regionOf(s.player.x, s.player.y)} / 9`, 970, 25, 15, PALETTE.gold, 'left', true);
  }

  function drawMap(world) {
    const s = world.state;
    context.fillStyle = PALETTE.mapBg;
    context.fillRect(MAP_X, MAP_Y, COLS * CELL_W, ROWS * CELL_H);
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        let ch = world.tileAt(x, y);
        if (ch === '^' && !world.trapVisible(x, y)) ch = '.';
        const dim = world.regionOf(x, y) === 5 && !s.gear.torch;
        let color = TILE_COLORS[ch] ?? PALETTE.floor;
        if (ch === '#' && dim) color = PALETTE.wallDim;
        if (ch === '.' && dim) color = '#3d4350';
        cell(ch, x, y, color);
      }
    }
    // Quest target marker.
    if (!s.questDone) {
      cell(s.quest.targetGlyph, s.target.x, s.target.y, PALETTE.quest, '#12333a');
    }
    // Clue tablet.
    if (!s.clueFound) cell('?', s.tablet.x, s.tablet.y, PALETTE.gold, '#2a2410');
    // Items.
    for (const item of s.items) {
      if (!item.taken) cell(item.glyph, item.x, item.y, PALETTE.gear);
    }
    // Foes (hidden in the dark of Region 5 without a torch, past 3 tiles).
    for (const foe of s.foes) {
      if (foe.hp <= 0 || !world.foeVisible(foe)) continue;
      const color = foe.kind === 'wolf' ? PALETTE.wolf : foe.kind === 'bat' ? PALETTE.bat : foe.kind === 'warden' ? PALETTE.warden : PALETTE.beast;
      cell(foe.glyph, foe.x, foe.y, color, '#2a1214');
    }
    // The adventurer.
    cell('@', s.player.x, s.player.y, PALETTE.player, '#3a2f10');
    // Region grid lines, faint.
    context.strokeStyle = 'rgba(200,168,106,0.25)';
    context.lineWidth = 1;
    for (const gx of [21, 42]) {
      context.beginPath();
      context.moveTo(MAP_X + gx * CELL_W, MAP_Y);
      context.lineTo(MAP_X + gx * CELL_W, MAP_Y + ROWS * CELL_H);
      context.stroke();
    }
    for (const gy of [9, 18]) {
      context.beginPath();
      context.moveTo(MAP_X, MAP_Y + gy * CELL_H);
      context.lineTo(MAP_X + COLS * CELL_W, MAP_Y + gy * CELL_H);
      context.stroke();
    }
    // Return-journey banner.
    if (s.returning && !s.won) {
      context.fillStyle = 'rgba(13,15,20,0.85)';
      context.fillRect(MAP_X + 180, MAP_Y + 8, 664, 30);
      text(s.passChanged ? 'THE PASS HAS CHANGED — the old road is sealed. Find another way home.' : 'RETURN TO THE CAMPFIRE (H) IN REGION 1', MAP_X + 512, MAP_Y + 29, 15, PALETTE.gold, 'center', true);
    }
  }

  function drawPanel(world) {
    const s = world.state;
    const x = PANEL_X + 12;
    context.fillStyle = PALETTE.panel;
    context.fillRect(PANEL_X, MAP_Y, PANEL_W, ROWS * CELL_H);
    context.strokeStyle = PALETTE.panelLine;
    context.strokeRect(PANEL_X + 0.5, MAP_Y + 0.5, PANEL_W - 1, ROWS * CELL_H - 1);
    let y = MAP_Y + 24;

    text('QUEST', x, y, 14, PALETTE.gold, 'left', true);
    y += 20;
    for (const line of wrap(s.quest.name, 30)) {
      text(line, x, y, 14, PALETTE.text, 'left', true);
      y += 18;
    }
    text(`${s.quest.verb} ${s.quest.target} — Region 9`, x, y, 12, PALETTE.muted, 'left');
    y += 18;
    text(s.questDone ? 'DONE — return to camp (H)!' : 'Not yet done', x, y, 12, s.questDone ? PALETTE.good : PALETTE.bad, 'left', true);
    y += 26;

    text('CLUE', x, y, 14, PALETTE.gold, 'left', true);
    y += 20;
    if (s.clueFound) {
      for (const line of wrap(world.clueText(), 30)) {
        text(line, x, y, 12, PALETTE.quest, 'left');
        y += 16;
      }
    } else {
      text('Tablet (?) in Region 2.', x, y, 12, PALETTE.muted, 'left');
      y += 16;
      text('Press E beside it.', x, y, 12, PALETTE.muted, 'left');
      y += 16;
    }
    y += 10;

    text('GEAR', x, y, 14, PALETTE.gold, 'left', true);
    y += 20;
    const gearLines = [
      ['Torch (!)', !!s.gear.torch, 'light in the dark caves'],
      ['Rope (%)', !!s.gear.rope, 'cross the chasm, Region 7'],
      ['Warm Cloak (&)', !!s.gear.cloak, 'endure the frozen shelf'],
    ];
    for (const [name, have, use] of gearLines) {
      text(`${have ? '[x]' : '[ ]'} ${name}`, x, y, 12, have ? PALETTE.good : PALETTE.muted, 'left');
      y += 16;
      text(`    ${use}`, x, y, 11, PALETTE.muted, 'left');
      y += 16;
    }
    y += 6;

    text('REGIONS 1-9', x, y, 14, PALETTE.gold, 'left', true);
    y += 22;
    const here = world.regionOf(s.player.x, s.player.y);
    for (let ry = 0; ry < 3; ry += 1) {
      let row = '';
      for (let rx = 0; rx < 3; rx += 1) {
        const region = ry * 3 + rx + 1;
        row += region === here ? `[${region}]` : s.regionsVisited[region] ? ` ${region} ` : ' . ';
      }
      text(row, x, y, 13, PALETTE.text, 'left');
      y += 17;
    }
    y += 8;

    text('LOG', x, y, 14, PALETTE.gold, 'left', true);
    y += 18;
    const tail = s.log.slice(-6);
    for (const line of tail) {
      for (const piece of wrap(line, 30)) {
        text(piece, x, y, 11, PALETTE.muted, 'left');
        y += 14;
        if (y > MAP_Y + ROWS * CELL_H - 92) break;
      }
      if (y > MAP_Y + ROWS * CELL_H - 92) break;
    }

    // Credits + controls, pinned to the panel's foot.
    const foot = MAP_Y + ROWS * CELL_H - 80;
    context.strokeStyle = PALETTE.panelLine;
    context.beginPath();
    context.moveTo(PANEL_X + 8, foot - 12);
    context.lineTo(PANEL_X + PANEL_W - 8, foot - 12);
    context.stroke();
    text('Move: arrows / WASD / hjkl', x, foot + 4, 11, PALETTE.muted, 'left');
    text('E interact · . wait · R rest', x, foot + 19, 11, PALETTE.muted, 'left');
    text('N new mountain · P pause', x, foot + 34, 11, PALETTE.muted, 'left');
    text('All art: original ASCII,', x, foot + 49, 10, PALETTE.muted, 'left');
    text('drawn in code. No outside assets.', x, foot + 62, 10, PALETTE.muted, 'left');
  }

  function overlay(title, lines, accent) {
    context.fillStyle = 'rgba(10,12,17,0.88)';
    context.fillRect(0, 0, FIELD_W, FIELD_H);
    context.strokeStyle = accent;
    context.lineWidth = 2;
    context.strokeRect(290, 130, 700, 460);
    text(title, 640, 200, 34, accent, 'center', true);
    let y = 250;
    for (const line of lines) {
      for (const piece of wrap(line, 64)) {
        text(piece, 640, y, 16, PALETTE.text, 'center');
        y += 24;
      }
      y += 10;
    }
    return y;
  }

  function drawTitle(world) {
    const s = world.state;
    drawHeader(world);
    drawMap(world);
    drawPanel(world);
    const y = overlay('WHEN THE MOUNTAIN CALLS', [
      'An original ASCII roguelike. One adventurer (@) crosses a seeded',
      'mountain pass of nine connected regions, one keyboard turn at a time.',
      '',
      `This mountain's quest: ${s.quest.name} — ${s.quest.verb} ${s.quest.target} in Region 9.`,
      'Find the stone tablet (?) in Region 2 for the true clue.',
      'Gear gates danger: Torch for the dark caves, Rope for the chasm,',
      'Warm Cloak for the frozen shelf. The pass changes on the way back.',
      '',
      'Ordinary encounters are the game: a wolf that chases you can be',
      'fought — or lured onto the spike traps (^) it cannot see.',
      '',
      'All art is original ASCII drawn in code. No outside assets.',
    ], PALETTE.title);
    text('Press ENTER to climb  ·  N for a new seed', 640, y + 16, 16, PALETTE.gold, 'center', true);
  }

  function drawOver(world, best) {
    const s = world.state;
    drawHeader(world);
    drawMap(world);
    drawPanel(world);
    const won = s.won;
    const y = overlay(won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU', [
      world.outcome(),
      won
        ? 'You carried the quest home to the campfire. The pass is crossed.'
        : `Cause: ${s.cause}. The run is over — death ends the run, and the mountain does not forget.`,
      '',
      `Turns: ${s.turns}  ·  Foes slain: ${s.kills}  ·  Regions seen: ${Object.keys(s.regionsVisited).length}/9`,
      `Quest: ${s.quest.name} — ${s.questDone ? 'done' : 'unfinished'}  ·  Clue found: ${s.clueFound ? 'yes' : 'no'}`,
      `Gear carried: ${Object.keys(s.gear).join(', ') || 'none'}`,
      best ? `Best winning run: ${best} turns.` : 'No winning run yet on this browser.',
      '',
      'All art is original ASCII drawn in code. No outside assets.',
    ], won ? PALETTE.good : PALETTE.bad);
    text('Press ENTER for a new mountain', 640, y + 16, 16, PALETTE.gold, 'center', true);
  }

  function drawPaused(world) {
    drawHeader(world);
    drawMap(world);
    drawPanel(world);
    overlay('PAUSED', ['The mountain waits. Press P or Enter to keep climbing.'], PALETTE.muted);
  }

  function draw(world, screen, best) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD_W, FIELD_H);
    if (screen === SCREEN_TITLE) drawTitle(world);
    else if (screen === SCREEN_OVER) drawOver(world, best);
    else if (screen === SCREEN_PAUSED) drawPaused(world);
    else {
      drawHeader(world);
      drawMap(world);
      drawPanel(world);
    }
  }

  return { draw, resize };
}
