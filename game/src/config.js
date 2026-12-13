// Every tuning number, colour and quest definition in one place.
// The map is a fixed 64x28 ASCII grid; the renderer scales the 1280x720
// canvas to the window, so no rule below depends on the screen size.

export const COLS = 64;
export const ROWS = 28;
export const CELL_W = 16;
export const CELL_H = 20;
export const MAP_X = 0;
export const MAP_Y = 40;
export const PANEL_X = 1024;
export const PANEL_W = 256;
export const FIELD_W = 1280;
export const FIELD_H = 720;

export const PLAYER_MAX_HP = 12;
export const PLAYER_ATK = 2;

/** Quest kinds: the seed picks exactly one. */
export const QUESTS = [
  {
    id: 'relic',
    name: 'RECOVER THE RELIC',
    verb: 'Recover',
    target: 'the Sunken Relic',
    targetGlyph: '*',
    doneText: 'You lift the Sunken Relic from its cairn. It is warm as a coal.',
  },
  {
    id: 'curse',
    name: 'BREAK THE CURSE',
    verb: 'Break',
    target: 'the Cursed Altar',
    targetGlyph: 'A',
    doneText: 'Torchlight burns the curse off the altar. The wind goes quiet.',
  },
  {
    id: 'beast',
    name: 'DRIVE OUT THE BEAST',
    verb: 'Drive out',
    target: 'the Mountain Beast',
    targetGlyph: 'B',
    doneText: 'The Beast flees down the far slope, howling. The pass is yours.',
  },
];

/** Gear found in the pass. Each one gates a danger further up. */
export const GEAR = {
  torch: {
    id: 'torch',
    name: 'Torch',
    glyph: '!',
    blurb: 'Torch: light for the dark caves of Region 5.',
    region: 2,
  },
  rope: {
    id: 'rope',
    name: 'Rope',
    glyph: '%',
    blurb: 'Rope: cross the chasm of Region 7.',
    region: 3,
  },
  cloak: {
    id: 'cloak',
    name: 'Warm Cloak',
    glyph: '&',
    blurb: 'Warm Cloak: endure the frozen shelf of Region 8.',
    region: 4,
  },
};

/** Enemy kinds. */
export const FOES = {
  wolf: { glyph: 'w', name: 'Grey Wolf', hp: 3, atk: 1, chase: 8, xp: 0 },
  bat: { glyph: 'b', name: 'Cave Bat', hp: 1, atk: 1, chase: 0, xp: 0 },
  warden: { glyph: 's', name: 'Stone Warden', hp: 6, atk: 2, chase: 5, xp: 0 },
  beast: { glyph: 'B', name: 'Mountain Beast', hp: 10, atk: 2, chase: 9, xp: 0 },
};

export const PALETTE = {
  backdrop: '#0d0f14',
  header: '#161a23',
  panel: '#141824',
  panelLine: '#2a3040',
  mapBg: '#10131a',
  floor: '#9aa3b2',
  floorDim: '#5b6373',
  wall: '#c8a86a',
  wallDim: '#6b5a3a',
  gate: '#e8c96a',
  trap: '#e5534b',
  water: '#4fc3f7',
  chasm: '#3a2a4a',
  herb: '#7ee081',
  gear: '#f2c94c',
  player: '#ffd94c',
  wolf: '#c9ced6',
  bat: '#b48ce8',
  warden: '#e8a34c',
  beast: '#ff6b5e',
  quest: '#7ee0d2',
  text: '#eef1f5',
  muted: '#8b93a3',
  good: '#7ee081',
  bad: '#ff7a6b',
  gold: '#f2c94c',
  title: '#ffd94c',
};

export const FONT = '"IBM Plex Mono", ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';

/** Where the best (fewest-turns) win is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best-turns';

/** The screenshot seed: every ?shot scene renders from this seed. */
export const SHOT_SEED = 20261211;
