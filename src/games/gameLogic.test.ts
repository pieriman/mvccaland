import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOWLING_BET_COST,
  CANS_BET_COST,
  CHIANINA_COWS,
  GHIGLIOTTINA_START_PRIZE,
  RUOTA_SEGMENTS,
  RUOTA_VOWEL_COST,
  SLOT_SPIN_COST,
  buildGhigliottinaPairChoice,
  calculateBowlingBallLaunch,
  calculateBowlingPayout,
  calculateCansBallLaunch,
  calculateCansPayout,
  calculateChianinePayout,
  calculateRuotaWinCoins,
  checkGhigliottinaSolution,
  computeBowlingScoreboard,
  countLetterInPhrase,
  evaluateChianinaThrow,
  evaluateSlotOutcome,
  formatBowlingRollMarks,
  ghigliottinaPrizeToCoins,
  halveGhigliottinaPrize,
  isBowlingFrameComplete,
  isRuotaConsonant,
  isRuotaSolved,
  isRuotaVowel,
  pickRandomChianine,
  resolveWheelPegIndex,
  resolveWheelSegment,
  shouldResetBowlingPinsForNextRoll,
} from './gameLogic';
import * as CANNON from 'cannon-es';
import {
  KEYBOARD_KEY_TO_INDEX,
  OMNICHORD_EFFECT_PRESETS,
  THEREMIN_MAX_FREQ,
  THEREMIN_MIN_FREQ,
  buildOmnichordBank,
  buildTwoOctaveKeyboard,
  buildWaveShaperCurve,
  snapFreqToChord,
  thereminNormXToFreq,
} from './omnichordChords';
import {
  CHORD_DURATION_STEPS,
  CHORD_SEQUENCE_PRESETS,
  CUSTOM_ROLL_TRACKS,
  DEFAULT_KEYBOARD_INSTRUMENT,
  DEFAULT_MIXER_VOLUMES,
  DEFAULT_STRUM_FX,
  DEFAULT_STRUM_INSTRUMENT,
  DEFAULT_THEREMIN_SETTINGS,
  DRUM_GENRE_PATTERNS,
  DRUM_INHERIT_ID,
  DRUM_PAUSE_ID,
  OMNICHORD_DEMO_SONGS,
  OMNICHORD_MAX_BPM,
  OMNICHORD_MIN_BPM,
  OMNICHORD_STRUM_INSTRUMENTS,
  SongLoopGroup,
  SongTimelineItem,
  clampOmnichordBpm,
  computeFxGainStaging,
  computeKeyboardFxGains,
  createDefaultDrumPatterns,
  createEmptyCustomRollGrid,
  createInitialChordSequence,
  createStarterCustomRollGrid,
  cycleChordDuration,
  duplicateBlockInLoopGroup,
  duplicateDrumPatternSlot,
  duplicateSongTimelineItem,
  flattenSongTimeline,
  getDrumGenrePattern,
  getStepSwingOffsetSec,
  moveBlockAcrossTimeline,
  reorderRootTimelineItems,
  resolveSequenceBlockAtStep,
  resolveSongTimelineAtStep,
  sixteenthDurationSec,
  toggleCustomRollCell,
} from './omnichordSequencer';
import {
  BOWLING_PIN_HEAD_Z,
  BOWLING_PIN_OFFSETS,
  BOWLING_PIT_BACK_Z,
  BOWLING_PIT_CENTER_Z,
  BOWLING_PIT_DEPTH_Z,
  BOWLING_PIT_FLOOR_Y,
  BOWLING_PIT_START_Z,
  dampPitCushionVelocity,
  isBelowPinPitHideDepth,
  isInRearPinPit,
} from './bowlingPit';
import { DEFAULT_CONFIG } from '../services/configService';

test('Ghigliottina validates solution, randomizes pairs, and halves prize', () => {
  const round = DEFAULT_CONFIG.ghigliottinaRounds[0];
  assert.equal(checkGhigliottinaSolution(round, '  risograph  '), true);
  assert.equal(checkGhigliottinaSolution(round, 'Sbagliato'), false);

  assert.equal(halveGhigliottinaPrize(GHIGLIOTTINA_START_PRIZE), 5000);
  assert.equal(halveGhigliottinaPrize(5000), 2500);
  assert.equal(ghigliottinaPrizeToCoins(10000), 100);
  assert.equal(ghigliottinaPrizeToCoins(5000), 50);

  const leftFirst = buildGhigliottinaPairChoice(['CARTA', 'PIETRA'], () => 0.2);
  assert.deepEqual(leftFirst.options, ['CARTA', 'PIETRA']);
  assert.equal(leftFirst.correctIndex, 0);

  const rightFirst = buildGhigliottinaPairChoice(['CARTA', 'PIETRA'], () => 0.8);
  assert.deepEqual(rightFirst.options, ['PIETRA', 'CARTA']);
  assert.equal(rightFirst.correctIndex, 1);
});

test('Ruota del Brief has 16 slices, rim pegs, consonant/vowel distinction, and coin payout', () => {
  assert.equal(RUOTA_SEGMENTS.length, 16);
  assert.equal(RUOTA_VOWEL_COST, 15);
  assert.equal(isRuotaVowel('A'), true);
  assert.equal(isRuotaVowel('R'), false);
  assert.equal(isRuotaConsonant('R'), true);
  assert.equal(isRuotaConsonant('E'), false);

  const phrase = { category: 'TEST', phrase: 'MUU CIAO' };
  assert.equal(countLetterInPhrase(phrase, 'u'), 2);
  assert.equal(countLetterInPhrase(phrase, 'z'), 0);
  const revealed = new Set(['M', 'U', 'C', 'I', 'A', 'O']);
  assert.equal(isRuotaSolved(phrase, revealed), true);
  assert.equal(isRuotaSolved(phrase, new Set(['M', 'U'])), false);

  const seg = resolveWheelSegment(0);
  assert.ok(seg.label.length > 0);
  assert.notEqual(resolveWheelPegIndex(0), resolveWheelPegIndex(0.5));
  assert.equal(calculateRuotaWinCoins(1000), 50);
});

test('Corsa Chianine draws 5 distinct cows from 15 font names and scores 10/20/30 holes & bets', () => {
  assert.equal(CHIANINA_COWS.length, 15);
  const picked = pickRandomChianine(5);
  assert.equal(picked.length, 5);
  const uniqueIds = new Set(picked.map((c) => c.id));
  assert.equal(uniqueIds.size, 5);

  const peak = evaluateChianinaThrow(0.8);
  assert.equal(peak.points, 30);
  assert.equal(peak.advance, 24);
  const mid = evaluateChianinaThrow(0.68);
  assert.equal(mid.points, 20);
  const low = evaluateChianinaThrow(0.55);
  assert.equal(low.points, 10);
  const miss = evaluateChianinaThrow(0.1);
  assert.equal(miss.points, 0);

  assert.equal(calculateChianinePayout(true, false), 20);
  assert.equal(calculateChianinePayout(true, true), 40);
  assert.equal(calculateChianinePayout(false, true), 0);
});

test('Slot Machine enforces 5-coin cost and tiered payouts up to +150 jackpot', () => {
  assert.equal(SLOT_SPIN_COST, 5);
  assert.equal(evaluateSlotOutcome(['MUU', 'MUU', 'MUU']).coinsWon, 150);
  assert.equal(evaluateSlotOutcome(['A', 'A', 'A']).jackpot, true);
  assert.equal(evaluateSlotOutcome(['RISO', 'RISO', 'RISO']).coinsWon, 45);
  assert.equal(evaluateSlotOutcome(['A', 'A', 'CMYK']).coinsWon, 12);
  assert.equal(evaluateSlotOutcome(['RISO', 'RISO', 'A']).coinsWon, 12);
  assert.equal(evaluateSlotOutcome(['RISO', 'RISO', 'CMYK']).coinsWon, 5);
  assert.equal(evaluateSlotOutcome(['RISO', 'CMYK', 'MUU']).won, false);
  assert.equal(evaluateSlotOutcome(['RISO', 'CMYK', 'MUU']).coinsWon, 0);
});

test('buildOmnichordBank builds 36 chords, 24-key 2-octave keyboard with flats, and Theremin pitch quantization', () => {
  const bank = buildOmnichordBank(14);
  assert.equal(bank.length, 36);
  const cMaj = bank.find((c) => c.name === 'C');
  const aMin = bank.find((c) => c.name === 'Am');
  const g7 = bank.find((c) => c.name === 'G7');
  assert.ok(cMaj && aMin && g7);
  assert.equal(cMaj.chordFreqs.length, 3);
  assert.equal(aMin.chordFreqs.length, 3);
  assert.equal(g7.chordFreqs.length, 4);
  assert.equal(cMaj.harpFreqs.length, 14);

  // Verify exact semitone ratios on every single one of the 36 chords
  for (const ch of bank) {
    const [r, t, f, s] = ch.chordFreqs;
    const expectedThirdRatio = Math.pow(2, (ch.quality === 'minor' ? 3 : 4) / 12);
    const expectedFifthRatio = Math.pow(2, 7 / 12);
    assert.ok(Math.abs(t / r - expectedThirdRatio) < 0.002, `${ch.name} 3rd ratio`);
    assert.ok(Math.abs(f / r - expectedFifthRatio) < 0.002, `${ch.name} 5th ratio`);
    if (ch.quality === '7th') {
      assert.ok(Math.abs(s / r - Math.pow(2, 10 / 12)) < 0.002, `${ch.name} 7th ratio`);
    }
    for (let i = 1; i < ch.harpFreqs.length; i++) {
      assert.ok(ch.harpFreqs[i] > ch.harpFreqs[i - 1], `${ch.name} harp not ascending`);
    }
  }

  // Verify 2-Octave Keyboard (24 keys w/ Db/Eb/Gb/Ab/Bb, QWERTY map, and -1/0/+1 octave shifts)
  const keys0 = buildTwoOctaveKeyboard(0);
  const keysDown = buildTwoOctaveKeyboard(-1);
  const keysUp = buildTwoOctaveKeyboard(1);
  assert.equal(keys0.length, 24);
  assert.equal(keys0[0].fullLabel, 'C4');
  assert.equal(keys0[1].fullLabel, 'Db4');
  assert.equal(keys0[23].fullLabel, 'B5');
  assert.equal(keysDown[0].fullLabel, 'C3');
  assert.equal(keysUp[0].fullLabel, 'C5');
  assert.ok(Math.abs(keysUp[0].freq - keys0[0].freq * 2) < 0.1);
  assert.equal(KEYBOARD_KEY_TO_INDEX['Z'], 0);
  assert.equal(KEYBOARD_KEY_TO_INDEX['S'], 1);
  assert.equal(KEYBOARD_KEY_TO_INDEX['Q'], 12);
  assert.equal(KEYBOARD_KEY_TO_INDEX['U'], 23);

  // Verify Theremin exponential frequency mapping and chord-snap quantization
  assert.ok(Math.abs(thereminNormXToFreq(0) - THEREMIN_MIN_FREQ) < 0.01);
  assert.ok(Math.abs(thereminNormXToFreq(1) - THEREMIN_MAX_FREQ) < 0.01);
  const snappedC = snapFreqToChord(270, cMaj.chordFreqs); // near C4 (261.63 Hz)
  assert.ok(Math.abs(snappedC - 261.63) < 1.0);

  // Verify all 5 Distortion/FX presets & WaveShaper curves
  assert.equal(OMNICHORD_EFFECT_PRESETS.length, 5);
  const clean = buildWaveShaperCurve('clean', 0.8, 257);
  const od = buildWaveShaperCurve('overdrive', 0.8, 257);
  const fuzz = buildWaveShaperCurve('fuzz', 0.8, 257);
  const crush = buildWaveShaperCurve('bitcrush', 0.9, 257);
  assert.ok(Math.abs(clean[128]) < 1e-5);
  assert.ok(od[192] > 0.5 && od[192] < 1.0);
  assert.ok(Math.abs(fuzz[192] - fuzz[256]) < 0.12);
  const uniqueLevels = new Set(Array.from(crush).map((v) => Math.round(v * 1000)));
  assert.ok(uniqueLevels.size <= 16, `Expected stepped bitcrush curve, got ${uniqueLevels.size}`);
});

test('Bowling Tipografico 3-frame scoring handles strikes, spares, final bonus roll, and payouts', () => {
  assert.equal(BOWLING_BET_COST, 15);
  assert.equal(isBowlingFrameComplete([10], 0), true);
  assert.equal(isBowlingFrameComplete([6], 0), false);
  assert.equal(isBowlingFrameComplete([6, 4], 0), true);
  assert.equal(isBowlingFrameComplete([10], 2), false);
  assert.equal(isBowlingFrameComplete([6, 4], 2), false);
  assert.equal(isBowlingFrameComplete([6, 3], 2), true);
  assert.equal(isBowlingFrameComplete([10, 10, 10], 2), true);

  assert.equal(shouldResetBowlingPinsForNextRoll([10], 2), true);
  assert.equal(shouldResetBowlingPinsForNextRoll([6, 4], 2), true);
  assert.equal(shouldResetBowlingPinsForNextRoll([6], 0), false);

  assert.deepEqual(formatBowlingRollMarks([10], 0), ['X']);
  assert.deepEqual(formatBowlingRollMarks([0, 10], 1), ['-', '/']);
  assert.deepEqual(formatBowlingRollMarks([10, 7, 3], 2), ['X', '7', '/']);

  const perfect = computeBowlingScoreboard([[10], [10], [10, 10, 10]]);
  assert.deepEqual(perfect.frameTotals, [30, 60, 90]);
  assert.equal(perfect.total, 90);
  assert.equal(perfect.strikes, 5);

  const mixed = computeBowlingScoreboard([[7, 3], [5, 4], [6, 4, 8]]);
  assert.deepEqual(mixed.frameTotals, [15, 24, 42]);
  assert.equal(mixed.total, 42);
  assert.equal(mixed.spares, 2);

  const launch = calculateBowlingBallLaunch(0.4, 0.9);
  assert.ok(launch.vz < -18);
  assert.ok(launch.curveAccelX < 0);

  assert.deepEqual(calculateBowlingPayout(60, 42, 'bot', false), { winner: 'p1', coinsAwarded: 25 });
  assert.deepEqual(calculateBowlingPayout(60, 42, 'bot', true), { winner: 'p1', coinsAwarded: 45 });
  assert.deepEqual(calculateBowlingPayout(30, 50, 'bot', true), { winner: 'p2', coinsAwarded: 0 });
  assert.deepEqual(calculateBowlingPayout(30, 50, '2p', false), { winner: 'p2', coinsAwarded: 25 });
  assert.deepEqual(calculateBowlingPayout(40, 40, 'bot', true), { winner: 'draw', coinsAwarded: 15 });
});

test('Tiro ai Barattoli Risograph computes 3D launch velocity and payouts', () => {
  assert.equal(CANS_BET_COST, 10);
  const centerThrow = calculateCansBallLaunch(0, 0, 0.85);
  assert.ok(centerThrow.vz < -15);
  assert.ok(Math.abs(centerThrow.vx) < 0.01);
  assert.ok(centerThrow.vy > 0);

  const rightHigh = calculateCansBallLaunch(0.8, 0.9, 1.0);
  assert.ok(rightHigh.vx > 1.5);
  assert.ok(rightHigh.vy > centerThrow.vy);

  assert.deepEqual(calculateCansPayout(15, 11, 'bot', false), { winner: 'p1', coinsAwarded: 20 });
  assert.deepEqual(calculateCansPayout(15, 11, 'bot', true), { winner: 'p1', coinsAwarded: 35 });
  assert.deepEqual(calculateCansPayout(9, 14, 'bot', true), { winner: 'p2', coinsAwarded: 0 });
  assert.deepEqual(calculateCansPayout(9, 14, '2p', true), { winner: 'p2', coinsAwarded: 35 });
});

test('Omnichord Drum Machine exposes 7 genres, duplicable pattern slots, 10 shared instruments, and swing timing', () => {
  assert.equal(DRUM_GENRE_PATTERNS.length, 7);
  const ids = DRUM_GENRE_PATTERNS.map((g) => g.id);
  assert.deepEqual(ids, [
    'synthpop_80s',
    'bossa_nova',
    'lofi_hiphop',
    'electro_techno',
    'psytrance',
    'downtempo',
    'dance_hype',
  ]);

  for (const genre of DRUM_GENRE_PATTERNS) {
    assert.ok(genre.defaultBpm >= OMNICHORD_MIN_BPM && genre.defaultBpm <= OMNICHORD_MAX_BPM);
    const voiceArrays = Object.values(genre.steps);
    assert.ok(voiceArrays.length >= 4, `${genre.id} should layer at least 4 drum voices`);
    for (const arr of voiceArrays) {
      assert.equal(arr?.length, 16, `${genre.id} pattern must be 16 sixteenth-note steps`);
      for (const v of arr ?? []) {
        assert.ok(v >= 0 && v <= 1, `${genre.id} velocity out of bounds: ${v}`);
      }
    }
  }

  assert.equal(clampOmnichordBpm(30), 60);
  assert.equal(clampOmnichordBpm(240), 170);
  assert.equal(clampOmnichordBpm(120), 120);
  assert.ok(Math.abs(sixteenthDurationSec(120) - 0.125) < 1e-6);
  assert.equal(getStepSwingOffsetSec(0, 100, 0.2), 0);
  assert.ok(getStepSwingOffsetSec(1, 100, 0.2) > 0);
  assert.equal(getStepSwingOffsetSec(1, 100, 0), 0);

  // ROLL custom grid & Multiple Duplicable Drum Pattern Slots
  assert.equal(CUSTOM_ROLL_TRACKS.length, 4);
  const emptyRoll = createEmptyCustomRollGrid();
  const toggled = toggleCustomRollCell(emptyRoll, 'kick', 4);
  assert.equal(toggled.kick[4], true);
  assert.equal(emptyRoll.kick[4], false);

  const starterRoll = createStarterCustomRollGrid();
  assert.equal(starterRoll.kick[0], true);
  assert.equal(getDrumGenrePattern('custom_roll').id, 'synthpop_80s');

  const slots = createDefaultDrumPatterns();
  assert.equal(slots.length, 3);
  const dup = duplicateDrumPatternSlot(slots, 'drum-1', 99);
  assert.equal(dup.patterns.length, 4);
  assert.ok(dup.created?.name.includes('Copia'));

  // 10 Shared Instruments (6 classic + 4 expressive electronic) without brand/artist names
  assert.equal(OMNICHORD_STRUM_INSTRUMENTS.length, 10);
  assert.deepEqual(
    OMNICHORD_STRUM_INSTRUMENTS.map((i) => i.id),
    [
      'harp',
      'rhodes',
      'organ',
      'guitar',
      'chiptune',
      'vibraphone',
      'ondes_martenot',
      'kid_pad',
      'modular_bass',
      'tape_wobble',
    ]
  );
  for (const inst of OMNICHORD_STRUM_INSTRUMENTS) {
    assert.ok(!/radiohead|idioteque/i.test(`${inst.label} ${inst.desc}`));
  }
  assert.equal(Object.keys(DEFAULT_MIXER_VOLUMES).length, 7);
  assert.ok(DEFAULT_MIXER_VOLUMES.keyboard <= 0.6, 'Keyboard mixer default should stay balanced');
  assert.equal(DEFAULT_STRUM_FX.mode, 'clean');
  assert.equal(DEFAULT_STRUM_INSTRUMENT, 'harp');
  assert.equal(DEFAULT_KEYBOARD_INSTRUMENT, 'ondes_martenot');
  assert.equal(DEFAULT_THEREMIN_SETTINGS.waveform, 'ondes');

  // Verify Overdrive & Fuzz attenuate output gain to avoid loudness spikes on chords
  const cleanGain = computeFxGainStaging('clean', 0.45);
  const odGain = computeFxGainStaging('overdrive', 0.8);
  const fuzzGain = computeFxGainStaging('fuzz', 0.8);
  assert.ok(odGain.outGain < cleanGain.outGain * 0.45);
  assert.ok(fuzzGain.outGain < odGain.outGain);
  assert.ok(computeKeyboardFxGains(0.8).dryGain < computeKeyboardFxGains(0).dryGain * 0.4);
});

test('Unified Song Sequencer resolves Loop Groups, Single Blocks, Drum inheritance/pauses, Drag & Drop, and Demo Songs', () => {
  const bankIds = new Set(buildOmnichordBank(14).map((c) => c.id));
  assert.equal(CHORD_DURATION_STEPS['4/4'], 16);
  assert.equal(CHORD_DURATION_STEPS['2/4'], 8);
  assert.equal(CHORD_DURATION_STEPS['1/4'], 4);
  assert.equal(cycleChordDuration('4/4'), '2/4');
  assert.equal(cycleChordDuration('2/4'), '1/4');
  assert.equal(cycleChordDuration('1/4'), '4/4');

  // Legacy flat block compatibility
  const seq = [
    { uid: '1', chordId: 'C', duration: '4/4' as const },
    { uid: '2', chordId: 'Am', duration: '2/4' as const },
    { uid: '3', chordId: 'F', duration: '1/4' as const },
    { uid: '4', chordId: 'G7', duration: '1/4' as const },
  ];
  assert.equal(resolveSequenceBlockAtStep(seq, 24)?.block.chordId, 'F');
  assert.equal(resolveSequenceBlockAtStep(seq, 32)?.blockIndex, 0);
  assert.equal(createInitialChordSequence().length, 4);

  // Unified Song Timeline w/ Loop Group (x2) + Single Bridge (Drum Pause)
  let seqId = 1;
  const uid = () => `u-${seqId++}`;
  const timeline: SongTimelineItem[] = [
    {
      kind: 'loop',
      uid: 'g1',
      name: 'Loop A',
      repeatCount: 2,
      drumPatternId: 'drum-1',
      blocks: [
        { kind: 'block', uid: 'b1', chordId: 'Am', duration: '4/4', drumPatternId: DRUM_INHERIT_ID },
        { kind: 'block', uid: 'b2', chordId: 'F', duration: '2/4', drumPatternId: DRUM_INHERIT_ID },
      ],
    },
    {
      kind: 'block',
      uid: 'b3',
      chordId: 'C',
      duration: '1/4',
      drumPatternId: DRUM_PAUSE_ID,
    },
  ];

  // Loop A (24 steps) x 2 = 48 steps + C 1/4 (4 steps) = 52 total steps
  const flat = flattenSongTimeline(timeline, 'drum-1');
  assert.equal(flat.length, 5);
  assert.equal(flat[0].repeatIndex, 1);
  assert.equal(flat[2].repeatIndex, 2);
  assert.equal(flat[4].resolvedDrumPatternId, DRUM_PAUSE_ID);

  const cur0 = resolveSongTimelineAtStep(timeline, 0, 'drum-1')!;
  assert.equal(cur0.segment.chordId, 'Am');
  assert.equal(cur0.drumStep16, 0);
  assert.equal(cur0.segment.resolvedDrumPatternId, 'drum-1');

  const cur20 = resolveSongTimelineAtStep(timeline, 20, 'drum-1')!; // Inside F 2/4 repeat 1, step 4 -> drumStep16 = 4
  assert.equal(cur20.segment.chordId, 'F');
  assert.equal(cur20.drumStep16, 4);

  const cur48 = resolveSongTimelineAtStep(timeline, 48, 'drum-1')!; // Single block C 1/4 with Pausa drum
  assert.equal(cur48.segment.chordId, 'C');
  assert.equal(cur48.segment.resolvedDrumPatternId, DRUM_PAUSE_ID);
  assert.equal(cur48.drumStep16, 0);

  // Pure Duplication & Drag-and-Drop Reducers
  const dupGroup = duplicateSongTimelineItem(timeline, 'g1', uid);
  assert.equal(dupGroup.length, 3);
  assert.equal((dupGroup[1] as SongLoopGroup).blocks.length, 2);

  const dupInside = duplicateBlockInLoopGroup(timeline, 'g1', 'b1', uid);
  assert.equal((dupInside[0] as SongLoopGroup).blocks.length, 3);

  const reorderedRoot = reorderRootTimelineItems(timeline, 'b3', 'g1');
  assert.equal(reorderedRoot[0].uid, 'b3');

  const extractedToRoot = moveBlockAcrossTimeline(timeline, 'b2', 'g1', null, null);
  assert.equal(extractedToRoot.length, 3);
  assert.equal((extractedToRoot[0] as SongLoopGroup).blocks.length, 1);

  const movedIntoGroup = moveBlockAcrossTimeline(timeline, 'b3', null, 'g1', 'b1');
  assert.equal(movedIntoGroup.length, 1);
  assert.equal((movedIntoGroup[0] as SongLoopGroup).blocks[0].uid, 'b3');

  // Verify both ready Demo Songs have valid chords, clean naming, & timelines
  assert.equal(OMNICHORD_DEMO_SONGS.length, 2);
  for (const demo of OMNICHORD_DEMO_SONGS) {
    assert.ok(!/radiohead|idioteque/i.test(demo.name), `Demo name should not contain band/song ref: ${demo.name}`);
    for (const dp of demo.drumPatterns) {
      assert.ok(!/radiohead|idioteque/i.test(dp.name), `Drum pattern name should not contain band/song ref: ${dp.name}`);
    }
    assert.ok(demo.bpm >= OMNICHORD_MIN_BPM && demo.bpm <= OMNICHORD_MAX_BPM);
    const demoFlat = flattenSongTimeline(demo.timeline, demo.selectedDrumPatternId);
    assert.ok(demoFlat.length >= 4);
    for (const seg of demoFlat) {
      assert.ok(bankIds.has(seg.chordId), `Invalid chord in demo ${demo.id}: ${seg.chordId}`);
    }
  }
});

test('Bowling Tipografico rear pin pit drops ball and knocked pins below lane level while standing pins stay safe', () => {
  // Verify back-row pins sit comfortably on solid lane deck before BOWLING_PIT_START_Z
  const backRowZ = Math.min(...BOWLING_PIN_OFFSETS.map(([, oz]) => BOWLING_PIN_HEAD_Z + oz));
  assert.ok(backRowZ - 0.23 > BOWLING_PIT_START_Z + 0.25, 'Back-row pins need solid support margin');

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  const laneMat = new CANNON.Material('lane');
  const ballMat = new CANNON.Material('ball');
  const pinMat = new CANNON.Material('pin');
  const cushionMat = new CANNON.Material('cushion');
  world.addContactMaterial(new CANNON.ContactMaterial(laneMat, ballMat, { friction: 0.08, restitution: 0.1 }));
  world.addContactMaterial(new CANNON.ContactMaterial(laneMat, pinMat, { friction: 0.42, restitution: 0.25 }));
  world.addContactMaterial(new CANNON.ContactMaterial(ballMat, pinMat, { friction: 0.25, restitution: 0.55 }));
  world.addContactMaterial(new CANNON.ContactMaterial(cushionMat, ballMat, { friction: 0.88, restitution: 0.03 }));
  world.addContactMaterial(new CANNON.ContactMaterial(cushionMat, pinMat, { friction: 0.88, restitution: 0.04 }));

  const deckFrontZ = 11.0;
  const floorBody = new CANNON.Body({ mass: 0, material: laneMat });
  floorBody.addShape(new CANNON.Box(new CANNON.Vec3(2.2, 0.5, (deckFrontZ - BOWLING_PIT_START_Z) * 0.5)));
  floorBody.position.set(0, -0.5, (deckFrontZ + BOWLING_PIT_START_Z) * 0.5);
  world.addBody(floorBody);

  const pitFloor = new CANNON.Body({ mass: 0, material: cushionMat });
  pitFloor.addShape(new CANNON.Box(new CANNON.Vec3(2.4, 0.35, BOWLING_PIT_DEPTH_Z * 0.5 + 0.4)));
  pitFloor.position.set(0, BOWLING_PIT_FLOOR_Y - 0.35, BOWLING_PIT_CENTER_Z);
  world.addBody(pitFloor);

  const backWall = new CANNON.Body({ mass: 0, material: cushionMat });
  backWall.addShape(new CANNON.Box(new CANNON.Vec3(2.4, 2.6, 0.25)));
  backWall.position.set(0, 0, BOWLING_PIT_BACK_Z - 0.2);
  world.addBody(backWall);

  // Back-row pins must remain upright & supported at rest before launch
  const pins = BOWLING_PIN_OFFSETS.map(([ox, oz]) => {
    const b = new CANNON.Body({
      mass: 1.35,
      material: pinMat,
      shape: new CANNON.Cylinder(0.15, 0.23, 1.18, 8),
      position: new CANNON.Vec3(ox, 0.6, BOWLING_PIN_HEAD_Z + oz),
      linearDamping: 0.18,
      angularDamping: 0.22,
    });
    world.addBody(b);
    return b;
  });

  for (let i = 0; i < 60; i++) world.step(1 / 60);
  for (const p of pins) {
    assert.ok(p.position.y > 0.52, `Standing pin fell early: y=${p.position.y.toFixed(2)}`);
  }

  // Launch fast center bowling ball straight down the lane into the pins & rear pit
  const launch = calculateBowlingBallLaunch(0, 0.9);
  const ball = new CANNON.Body({
    mass: 7.5,
    material: ballMat,
    shape: new CANNON.Sphere(0.34),
    position: new CANNON.Vec3(launch.startX, 0.35, 7.6),
    velocity: new CANNON.Vec3(launch.vx, 0, launch.vz),
    linearDamping: 0.04,
    angularDamping: 0.06,
  });
  world.addBody(ball);

  let ballSwept = false;
  let pinsDroppedBelowLane = 0;
  const sweptPins = new Set<number>();

  for (let i = 0; i < 165; i++) {
    world.step(1 / 60);
    const bd = dampPitCushionVelocity(ball.position.z, ball.position.y, ball.velocity.x, ball.velocity.y, ball.velocity.z, 1 / 60);
    if (bd.damped) ball.velocity.set(bd.vx, bd.vy, bd.vz);
    if (isBelowPinPitHideDepth(ball.position.y)) ballSwept = true;

    pins.forEach((p, idx) => {
      const pd = dampPitCushionVelocity(p.position.z, p.position.y, p.velocity.x, p.velocity.y, p.velocity.z, 1 / 60);
      if (pd.damped) p.velocity.set(pd.vx, pd.vy, pd.vz);
      if (isInRearPinPit(p.position.z, p.position.y) || isBelowPinPitHideDepth(p.position.y)) {
        sweptPins.add(idx);
      }
    });
  }
  pinsDroppedBelowLane = sweptPins.size;

  assert.equal(ballSwept, true, `Bowling ball should plunge into rear pit below hide depth, final pos=(${ball.position.x.toFixed(2)}, ${ball.position.y.toFixed(2)}, ${ball.position.z.toFixed(2)})`);
  assert.ok(pinsDroppedBelowLane >= 2, `Expected knocked pins to fall into rear pit, got ${pinsDroppedBelowLane}`);
});


