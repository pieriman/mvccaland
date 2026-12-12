export type DrumPresetGenreId =
  | 'synthpop_80s'
  | 'bossa_nova'
  | 'lofi_hiphop'
  | 'electro_techno';

export type DrumGenreId = DrumPresetGenreId | 'custom_roll';

export type CustomRollTrackId = 'kick' | 'snare' | 'hihat' | 'clap';

export type CustomRollGrid = Record<CustomRollTrackId, boolean[]>;

export interface CustomRollTrackMeta {
  id: CustomRollTrackId;
  label: string;
  shortLabel: string;
  color: string;
}

export const CUSTOM_ROLL_TRACKS: readonly CustomRollTrackMeta[] = [
  { id: 'kick', label: 'Kick', shortLabel: 'KICK', color: '#E85D4A' },
  { id: 'snare', label: 'Snare', shortLabel: 'SNR', color: '#0078BF' },
  { id: 'hihat', label: 'Hi-Hat', shortLabel: 'HAT', color: '#FFB511' },
  { id: 'clap', label: 'Clap/Perc', shortLabel: 'CLAP', color: '#FF48B0' },
];

export function createEmptyCustomRollGrid(): CustomRollGrid {
  return {
    kick: Array<boolean>(16).fill(false),
    snare: Array<boolean>(16).fill(false),
    hihat: Array<boolean>(16).fill(false),
    clap: Array<boolean>(16).fill(false),
  };
}

export function createStarterCustomRollGrid(): CustomRollGrid {
  return {
    kick: [true, false, false, false, false, false, false, false, true, false, true, false, false, false, false, false],
    snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    hihat: [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, true],
    clap: [false, false, false, false, false, false, false, false, false, false, false, false, true, false, false, false],
  };
}

export function toggleCustomRollCell(
  grid: CustomRollGrid,
  track: CustomRollTrackId,
  step16: number
): CustomRollGrid {
  const idx = ((Math.floor(step16) % 16) + 16) % 16;
  const row = grid[track].slice();
  row[idx] = !row[idx];
  return {
    ...grid,
    [track]: row,
  };
}

export type StrumInstrumentId =
  | 'harp'
  | 'rhodes'
  | 'organ'
  | 'guitar'
  | 'chiptune'
  | 'vibraphone';

export interface StrumInstrumentMeta {
  id: StrumInstrumentId;
  label: string;
  shortLabel: string;
  desc: string;
}

export const OMNICHORD_STRUM_INSTRUMENTS: readonly StrumInstrumentMeta[] = [
  { id: 'harp', label: 'Arpa Omnichord', shortLabel: 'Arpa', desc: 'Suono cristallino originale Suzuki' },
  { id: 'rhodes', label: 'Synth Rhodes', shortLabel: 'Rhodes', desc: 'E-Piano caldo e morbido' },
  { id: 'organ', label: 'Organo Vintage', shortLabel: 'Organo', desc: 'Ricco di armoniche vintage' },
  { id: 'guitar', label: 'Chitarra Elettrica', shortLabel: 'Chitarra', desc: 'Attacco pizzicato + corpo elettrico' },
  { id: 'chiptune', label: '8-Bit / Chiptune', shortLabel: '8-Bit', desc: 'Onda quadra retro anni 80' },
  { id: 'vibraphone', label: 'Campane / Vibrafono', shortLabel: 'Vibrafono', desc: 'Tintinnio metallico risonante' },
];

export type DrumVoiceName =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'clap'
  | 'hihat'
  | 'openHat'
  | 'shaker';

export interface DrumGenrePattern {
  id: DrumPresetGenreId;
  label: string;
  shortLabel: string;
  defaultBpm: number;
  /** Subtle off-beat 16th-note swing ratio (0 = straight, 0.18 = laid-back lo-fi). */
  swing: number;
  /** 16-step velocity patterns (0 = rest, 0..1 = hit gain). */
  steps: Partial<Record<DrumVoiceName, readonly number[]>>;
}

export const OMNICHORD_MIN_BPM = 60;
export const OMNICHORD_MAX_BPM = 170;
export const OMNICHORD_DEFAULT_BPM = 114;

export const DRUM_GENRE_PATTERNS: readonly DrumGenrePattern[] = [
  {
    id: 'synthpop_80s',
    label: '80s Synth-Pop',
    shortLabel: '80s Pop',
    defaultBpm: 118,
    swing: 0,
    steps: {
      kick: [1, 0, 0, 0, 0, 0, 0.35, 0, 0.95, 0, 0.65, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.25],
      clap: [0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0],
      hihat: [0.65, 0.25, 0.7, 0.25, 0.55, 0.25, 0.75, 0.3, 0.65, 0.25, 0.7, 0.25, 0.55, 0.25, 0.4, 0.35],
      openHat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.55, 0],
    },
  },
  {
    id: 'bossa_nova',
    label: 'Bossa Nova',
    shortLabel: 'Bossa',
    defaultBpm: 112,
    swing: 0.04,
    steps: {
      // Traditional surdo heartbeat pattern
      kick: [0.95, 0, 0, 0.52, 0.88, 0, 0, 0.52, 0.95, 0, 0, 0.52, 0.88, 0, 0, 0.5],
      // Classic 1-bar bossa clave cross-stick rimshot
      rim: [0.85, 0, 0, 0.8, 0, 0, 0.85, 0, 0, 0, 0.78, 0, 0.85, 0, 0, 0],
      shaker: [0.55, 0.28, 0.48, 0.32, 0.58, 0.28, 0.48, 0.3, 0.55, 0.28, 0.48, 0.32, 0.58, 0.28, 0.52, 0.35],
      hihat: [0.3, 0, 0.42, 0, 0.3, 0, 0.42, 0, 0.3, 0, 0.42, 0, 0.3, 0, 0.42, 0],
    },
  },
  {
    id: 'lofi_hiphop',
    label: 'Lo-Fi Hip-Hop',
    shortLabel: 'Lo-Fi',
    defaultBpm: 84,
    swing: 0.2,
    steps: {
      kick: [1, 0, 0, 0, 0, 0, 0, 0.68, 0, 0.38, 0.85, 0, 0, 0, 0, 0.32],
      snare: [0, 0, 0, 0, 0.82, 0, 0, 0, 0, 0, 0, 0, 0.86, 0, 0, 0],
      rim: [0, 0, 0, 0.25, 0, 0, 0, 0, 0, 0, 0, 0.28, 0, 0, 0.22, 0],
      hihat: [0.55, 0, 0.45, 0.22, 0.5, 0, 0.42, 0.2, 0.58, 0, 0.46, 0.24, 0.5, 0, 0.38, 0.26],
      shaker: [0, 0.18, 0, 0.16, 0, 0.18, 0, 0.15, 0, 0.18, 0, 0.16, 0, 0.18, 0, 0.2],
    },
  },
  {
    id: 'electro_techno',
    label: 'Electro / Techno',
    shortLabel: 'Electro',
    defaultBpm: 130,
    swing: 0,
    steps: {
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      clap: [0, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, 0.92, 0, 0, 0.28],
      hihat: [0.3, 0.45, 0.25, 0.5, 0.3, 0.45, 0.25, 0.52, 0.3, 0.45, 0.25, 0.5, 0.3, 0.48, 0.25, 0.62],
      openHat: [0, 0, 0.72, 0, 0, 0, 0.72, 0, 0, 0, 0.72, 0, 0, 0, 0.78, 0],
      snare: [0, 0, 0, 0, 0.38, 0, 0, 0, 0, 0, 0, 0, 0.42, 0, 0, 0],
    },
  },
];

export function getDrumGenrePattern(id: DrumGenreId): DrumGenrePattern {
  if (id === 'custom_roll') return DRUM_GENRE_PATTERNS[0];
  return DRUM_GENRE_PATTERNS.find((g) => g.id === id) ?? DRUM_GENRE_PATTERNS[0];
}

export function clampOmnichordBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return OMNICHORD_DEFAULT_BPM;
  return Math.round(Math.max(OMNICHORD_MIN_BPM, Math.min(OMNICHORD_MAX_BPM, bpm)));
}

/** Exact duration in seconds of a single 16th-note step at the given BPM. */
export function sixteenthDurationSec(bpm: number): number {
  const safeBpm = clampOmnichordBpm(bpm);
  return 60 / safeBpm / 4;
}

/** Returns optional micro-timing delay (in seconds) for odd 16th-note steps to add groove swing. */
export function getStepSwingOffsetSec(step16: number, bpm: number, swing01: number): number {
  if (step16 % 2 === 0 || swing01 <= 0) return 0;
  const clampedSwing = Math.max(0, Math.min(0.45, swing01));
  return sixteenthDurationSec(bpm) * clampedSwing;
}

// ============================================================================
// CHORD BLOCK SEQUENCER (4/4 intero, 2/4 metà, 1/4 un quarto)
// ============================================================================
export type ChordStepDuration = '4/4' | '2/4' | '1/4';

export interface ChordDurationMeta {
  id: ChordStepDuration;
  label: string;
  shortDesc: string;
  beats: number;
  steps16: number;
}

export const CHORD_DURATION_OPTIONS: readonly ChordDurationMeta[] = [
  { id: '4/4', label: '4/4', shortDesc: 'Intero', beats: 4, steps16: 16 },
  { id: '2/4', label: '2/4', shortDesc: 'Metà', beats: 2, steps16: 8 },
  { id: '1/4', label: '1/4', shortDesc: 'Quarto', beats: 1, steps16: 4 },
];

export const CHORD_DURATION_STEPS: Record<ChordStepDuration, number> = {
  '4/4': 16,
  '2/4': 8,
  '1/4': 4,
};

export function cycleChordDuration(current: ChordStepDuration): ChordStepDuration {
  if (current === '4/4') return '2/4';
  if (current === '2/4') return '1/4';
  return '4/4';
}

export interface ChordSequenceBlock {
  uid: string;
  chordId: string;
  duration: ChordStepDuration;
}

export interface SequencePreset {
  id: string;
  label: string;
  genre: DrumPresetGenreId;
  bpm: number;
  blocks: Array<{ chordId: string; duration: ChordStepDuration }>;
}

export const CHORD_SEQUENCE_PRESETS: readonly SequencePreset[] = [
  {
    id: 'pop_classic',
    label: 'Pop',
    genre: 'synthpop_80s',
    bpm: 118,
    blocks: [
      { chordId: 'C', duration: '4/4' },
      { chordId: 'G', duration: '4/4' },
      { chordId: 'Am', duration: '4/4' },
      { chordId: 'F', duration: '4/4' },
    ],
  },
  {
    id: 'bossa_sunset',
    label: 'Bossa',
    genre: 'bossa_nova',
    bpm: 112,
    blocks: [
      { chordId: 'Dm', duration: '4/4' },
      { chordId: 'G7', duration: '4/4' },
      { chordId: 'C', duration: '2/4' },
      { chordId: 'A7', duration: '2/4' },
    ],
  },
  {
    id: 'lofi_rain',
    label: 'Lo-Fi',
    genre: 'lofi_hiphop',
    bpm: 84,
    blocks: [
      { chordId: 'F', duration: '4/4' },
      { chordId: 'Em', duration: '2/4' },
      { chordId: 'Am', duration: '2/4' },
      { chordId: 'Dm', duration: '2/4' },
      { chordId: 'G7', duration: '2/4' },
    ],
  },
  {
    id: 'electro_drive',
    label: 'Electro',
    genre: 'electro_techno',
    bpm: 130,
    blocks: [
      { chordId: 'Am', duration: '2/4' },
      { chordId: 'F', duration: '2/4' },
      { chordId: 'C', duration: '2/4' },
      { chordId: 'G', duration: '1/4' },
      { chordId: 'E7', duration: '1/4' },
    ],
  },
];

export function createInitialChordSequence(): ChordSequenceBlock[] {
  return [
    { uid: 'seq-init-1', chordId: 'C', duration: '4/4' },
    { uid: 'seq-init-2', chordId: 'Am', duration: '4/4' },
    { uid: 'seq-init-3', chordId: 'F', duration: '2/4' },
    { uid: 'seq-init-4', chordId: 'G7', duration: '2/4' },
  ];
}

export function getSequenceTotalSteps(blocks: readonly ChordSequenceBlock[]): number {
  let total = 0;
  for (let i = 0; i < blocks.length; i++) {
    total += CHORD_DURATION_STEPS[blocks[i].duration] ?? 16;
  }
  return total;
}

export interface ActiveSequenceCursor {
  blockIndex: number;
  block: ChordSequenceBlock;
  isBlockStart: boolean;
  stepInBlock: number;
  blockTotalSteps: number;
  beatInBlock: number;
  totalBeats: number;
}

/**
 * Resolves which chord block is active at any monotonically increasing 16th-note clock tick.
 * Wraps seamlessly across loops of arbitrary mixed durations (4/4, 2/4, 1/4).
 */
export function resolveSequenceBlockAtStep(
  blocks: readonly ChordSequenceBlock[],
  globalStep16: number
): ActiveSequenceCursor | null {
  if (blocks.length === 0) return null;
  const total = getSequenceTotalSteps(blocks);
  if (total <= 0) return null;

  const wrapped = ((Math.floor(globalStep16) % total) + total) % total;
  let acc = 0;
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const len = CHORD_DURATION_STEPS[block.duration] ?? 16;
    if (wrapped < acc + len) {
      const stepInBlock = wrapped - acc;
      return {
        blockIndex: i,
        block,
        isBlockStart: stepInBlock === 0,
        stepInBlock,
        blockTotalSteps: len,
        beatInBlock: Math.floor(stepInBlock / 4),
        totalBeats: len / 4,
      };
    }
    acc += len;
  }
  return null;
}
