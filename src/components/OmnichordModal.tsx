import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Music,
  Sparkles,
  Square,
  Sliders,
  Hand,
  Play,
  Plus,
  Trash2,
  Volume2,
  Drum,
  ListMusic,
} from 'lucide-react';
import { ThemeStyle } from '../types/config';
import {
  ChordQuality,
  OMNICHORD_EFFECT_PRESETS,
  OMNICHORD_ROOTS,
  OmnichordChordDef,
  OmnichordDistortionMode,
  buildOmnichordBank,
} from '../games/omnichordChords';
import {
  CHORD_DURATION_OPTIONS,
  CHORD_SEQUENCE_PRESETS,
  CUSTOM_ROLL_TRACKS,
  ChordSequenceBlock,
  ChordStepDuration,
  CustomRollGrid,
  CustomRollTrackId,
  DRUM_GENRE_PATTERNS,
  DrumGenreId,
  OMNICHORD_DEFAULT_BPM,
  OMNICHORD_MAX_BPM,
  OMNICHORD_MIN_BPM,
  OMNICHORD_STRUM_INSTRUMENTS,
  StrumInstrumentId,
  clampOmnichordBpm,
  createEmptyCustomRollGrid,
  createInitialChordSequence,
  createStarterCustomRollGrid,
  cycleChordDuration,
  getDrumGenrePattern,
  getStepSwingOffsetSec,
  resolveSequenceBlockAtStep,
  sixteenthDurationSec,
  toggleCustomRollCell,
} from '../games/omnichordSequencer';
import { OmnichordAudioEngine } from '../games/omnichordAudioEngine';

interface Props {
  themeStyle: ThemeStyle;
  onClose: () => void;
}

type TouchLayoutMode = 'two_hands' | 'one_hand';

const PIANO_KEYS: { note: string; keyHint: string; freq: number }[] = [
  { note: 'Do4', keyHint: 'A', freq: 261.63 },
  { note: 'Re4', keyHint: 'S', freq: 293.66 },
  { note: 'Mi4', keyHint: 'D', freq: 329.63 },
  { note: 'Fa4', keyHint: 'F', freq: 349.23 },
  { note: 'Sol4', keyHint: 'G', freq: 392.0 },
  { note: 'La4', keyHint: 'H', freq: 440.0 },
  { note: 'Si4', keyHint: 'J', freq: 493.88 },
  { note: 'Do5', keyHint: 'K', freq: 523.25 },
  { note: 'Re5', keyHint: 'L', freq: 587.33 },
];

const QUALITY_ROWS: { quality: ChordQuality; label: string }[] = [
  { quality: 'major', label: 'Major' },
  { quality: 'minor', label: 'Minor' },
  { quality: '7th', label: '7th' },
];

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.095;
const MAX_SEQUENCE_BLOCKS = 24;

function defaultStringBg(idx: number): string {
  return idx % 2 === 0 ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.12)';
}

export const OmnichordModal: React.FC<Props> = ({ themeStyle, onClose }) => {
  const isRiso = themeStyle === 'riso';
  const chordBank = useMemo(() => buildOmnichordBank(14), []);
  const chordById = useMemo(() => {
    const map = new Map<string, OmnichordChordDef>();
    for (const c of chordBank) map.set(c.id, c);
    return map;
  }, [chordBank]);

  const [selectedChord, setSelectedChord] = useState<OmnichordChordDef>(chordBank[0]);
  const [holdEnabled, setHoldEnabled] = useState(true);
  const [isSustaining, setIsSustaining] = useState(false);
  const [activeVoiceCount, setActiveVoiceCount] = useState(0);

  const [layoutMode, setLayoutMode] = useState<TouchLayoutMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 680 ? 'one_hand' : 'two_hands'
  );
  const [fxMode, setFxMode] = useState<OmnichordDistortionMode>('clean');
  const [fxDrive, setFxDrive] = useState(0.45);
  const [fxTone, setFxTone] = useState(0.72);

  // Synthesized Drum Machine state (+ Custom 16-step ROLL grid)
  const [drumEnabled, setDrumEnabled] = useState(false);
  const [drumGenre, setDrumGenre] = useState<DrumGenreId>('synthpop_80s');
  const [drumVolume, setDrumVolume] = useState(0.72);
  const [bpm, setBpm] = useState(OMNICHORD_DEFAULT_BPM);
  const [customRollGrid, setCustomRollGrid] = useState<CustomRollGrid>(createStarterCustomRollGrid);

  // 6 Strumplate Timbre Selector
  const [strumInstrument, setStrumInstrument] = useState<StrumInstrumentId>('harp');

  // Block-based Chord Sequencer state
  const [seqBlocks, setSeqBlocks] = useState<ChordSequenceBlock[]>(createInitialChordSequence);
  const [seqPlaying, setSeqPlaying] = useState(false);
  const [activeSeqIndex, setActiveSeqIndex] = useState<number | null>(null);
  const [activeSeqBeat, setActiveSeqBeat] = useState<number>(0);
  const [draftChordId, setDraftChordId] = useState<string>('C');
  const [draftDuration, setDraftDuration] = useState<ChordStepDuration>('4/4');
  const seqUidCounterRef = useRef(1);

  // Zero-lag refs: Strumplate, piano highlight, ROLL step playhead, active chord, audio engine & clock
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const strumRef = useRef<HTMLDivElement | null>(null);
  const stringElRefs = useRef<Array<HTMLDivElement | null>>([]);
  const stringDecayTimersRef = useRef<Array<number | null>>([]);
  const keyElRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const beatLedRef = useRef<HTMLSpanElement | null>(null);
  const rollStepDotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const lastLitRollStepRef = useRef<number | null>(null);

  const isStrummingRef = useRef(false);
  const activeStrumPointerRef = useRef<number | null>(null);
  const lastStrumIdxRef = useRef<number | null>(null);
  const activePointerChordIdRef = useRef<number | null>(null);
  const renderCountRef = useRef(0);
  renderCountRef.current += 1;

  const selectedChordRef = useRef(selectedChord);
  selectedChordRef.current = selectedChord;
  const layoutModeRef = useRef(layoutMode);
  layoutModeRef.current = layoutMode;
  const holdEnabledRef = useRef(holdEnabled);
  holdEnabledRef.current = holdEnabled;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Live scheduler refs (never restart clock on slider drag, ROLL edit, or genre change!)
  const drumEnabledRef = useRef(drumEnabled);
  drumEnabledRef.current = drumEnabled;
  const drumGenreRef = useRef(drumGenre);
  drumGenreRef.current = drumGenre;
  const customRollGridRef = useRef(customRollGrid);
  customRollGridRef.current = customRollGrid;
  const strumInstrumentRef = useRef(strumInstrument);
  strumInstrumentRef.current = strumInstrument;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const seqPlayingRef = useRef(seqPlaying);
  seqPlayingRef.current = seqPlaying;
  const seqBlocksRef = useRef(seqBlocks);
  seqBlocksRef.current = seqBlocks;

  // Single autonomous master audio engine (completely ignores global game mute!)
  const engineRef = useRef<OmnichordAudioEngine | null>(null);
  const getEngine = useCallback((): OmnichordAudioEngine => {
    if (!engineRef.current) {
      const eng = new OmnichordAudioEngine();
      eng.setFxParams(fxMode, fxDrive, fxTone);
      eng.setDrumVolume(drumVolume);
      eng.setStrumInstrument(strumInstrumentRef.current);
      engineRef.current = eng;
    }
    return engineRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unlock autonomous AudioContext immediately on open and dispose cleanly on unmount
  useEffect(() => {
    const eng = getEngine();
    eng.unlock();
    if (dialogRef.current) {
      dialogRef.current.dataset.audioReady = eng.isReady ? 'true' : 'false';
      dialogRef.current.dataset.strumCount = '0';
      dialogRef.current.dataset.drumSteps = '0';
    }

    const stringTimers = stringDecayTimersRef.current;
    return () => {
      for (let i = 0; i < stringTimers.length; i++) {
        const tid = stringTimers[i];
        if (tid !== null && tid !== undefined) window.clearTimeout(tid);
      }
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [getEngine]);

  // Sync shared WaveShaper FX parameters without recreating nodes or interrupting held notes
  useEffect(() => {
    engineRef.current?.setFxParams(fxMode, fxDrive, fxTone);
  }, [fxMode, fxDrive, fxTone]);

  // Sync independent Drum Machine volume smoothly
  useEffect(() => {
    engineRef.current?.setDrumVolume(drumVolume);
  }, [drumVolume]);

  // Sync Strumplate timbre smoothly without interrupting sustained chords
  useEffect(() => {
    engineRef.current?.setStrumInstrument(strumInstrument);
  }, [strumInstrument]);

  const stopChord = useCallback(
    (immediate = false) => {
      const eng = engineRef.current;
      if (!eng) {
        setActiveVoiceCount(0);
        return;
      }
      eng.stopChord(immediate);
      setActiveVoiceCount(0);
    },
    []
  );

  const startChord = useCallback(
    (chord: OmnichordChordDef, whenSec?: number) => {
      const eng = getEngine();
      const count = eng.startChord(chord.chordFreqs, whenSec);
      setActiveVoiceCount(count);
      if (dialogRef.current) {
        dialogRef.current.dataset.audioReady = eng.isReady ? 'true' : 'false';
      }
    },
    [getEngine]
  );

  // ============================================================================
  // SHARED HARDWARE-CLOCK LOOKAHEAD SCHEDULER (Drum Machine + Chord Sequencer)
  // ============================================================================
  const clockTimerRef = useRef<number | null>(null);
  const uiTimersRef = useRef<Set<number>>(new Set());
  const nextStepTimeRef = useRef(0);
  const globalStepRef = useRef(0);
  const seqStartStepRef = useRef(0);

  const clearScheduledUiTimers = useCallback(() => {
    uiTimersRef.current.forEach((tid) => window.clearTimeout(tid));
    uiTimersRef.current.clear();
  }, []);

  const flashBeatLed = useCallback((isDownbeat: boolean) => {
    const led = beatLedRef.current;
    if (!led) return;
    led.style.backgroundColor = isDownbeat ? '#FF48B0' : '#FFB511';
    led.style.transform = isDownbeat ? 'scale(1.35)' : 'scale(1.15)';
    window.setTimeout(() => {
      if (!beatLedRef.current) return;
      beatLedRef.current.style.backgroundColor = drumEnabledRef.current
        ? '#2E8B78'
        : 'rgba(0,0,0,0.22)';
      beatLedRef.current.style.transform = 'scale(1)';
    }, 85);
  }, []);

  const highlightRollStepDom = useCallback((step16: number | null) => {
    const prev = lastLitRollStepRef.current;
    if (prev !== null && prev !== step16) {
      const prevEl = rollStepDotRefs.current[prev];
      if (prevEl) {
        prevEl.style.backgroundColor = '';
        prevEl.style.color = '';
        prevEl.style.transform = '';
      }
    }
    lastLitRollStepRef.current = step16;
    if (step16 !== null) {
      const el = rollStepDotRefs.current[step16];
      if (el) {
        el.style.backgroundColor = '#FFB511';
        el.style.color = '#181818';
        el.style.transform = 'scale(1.12)';
      }
    }
  }, []);

  const stopClockIfIdle = useCallback(() => {
    if (!drumEnabledRef.current && !seqPlayingRef.current) {
      if (clockTimerRef.current !== null) {
        window.clearInterval(clockTimerRef.current);
        clockTimerRef.current = null;
      }
      clearScheduledUiTimers();
      highlightRollStepDom(null);
    }
  }, [clearScheduledUiTimers, highlightRollStepDom]);

  const ensureClockRunning = useCallback(
    (resetSeqPhase = false) => {
      const eng = getEngine();
      const ctx = eng.unlock();
      if (!ctx) return;

      if (clockTimerRef.current === null) {
        globalStepRef.current = 0;
        seqStartStepRef.current = 0;
        nextStepTimeRef.current = ctx.currentTime + 0.025;
      } else if (resetSeqPhase) {
        seqStartStepRef.current = globalStepRef.current;
      }

      if (clockTimerRef.current !== null) return;

      const scheduleTick = () => {
        const audio = engineRef.current;
        if (!audio || !audio.isReady) return;
        if (!drumEnabledRef.current && !seqPlayingRef.current) {
          stopClockIfIdle();
          return;
        }

        const now = audio.currentTime;
        // Guard against huge drift if browser tab was backgrounded
        if (nextStepTimeRef.current < now - 0.25) {
          nextStepTimeRef.current = now + 0.02;
        }

        while (nextStepTimeRef.current < now + SCHEDULE_AHEAD_SEC) {
          const step = globalStepRef.current;
          const baseTime = nextStepTimeRef.current;
          const curBpm = bpmRef.current;
          const curGenre = drumGenreRef.current;
          const pat = getDrumGenrePattern(curGenre);
          const swingOffset = drumEnabledRef.current
            ? getStepSwingOffsetSec(step % 16, curBpm, pat.swing)
            : 0;
          const drumTime = baseTime + swingOffset;

          // 1. Trigger Drum Machine hit on hardware audio clock (ZERO React setState per step!)
          if (drumEnabledRef.current) {
            const step16 = step % 16;
            audio.triggerDrumStep(curGenre, step16, drumTime, customRollGridRef.current);
            if (dialogRef.current) {
              dialogRef.current.dataset.drumSteps = String(audio.totalDrumStepsPlayed);
            }
            const stepDelayMs = Math.max(0, Math.round((drumTime - now) * 1000));
            const isBeat = step % 4 === 0;
            const isDownbeat = step16 === 0;
            if (isBeat || curGenre === 'custom_roll') {
              const tid = window.setTimeout(() => {
                uiTimersRef.current.delete(tid);
                if (!drumEnabledRef.current) return;
                if (isBeat) flashBeatLed(isDownbeat);
                if (drumGenreRef.current === 'custom_roll') {
                  highlightRollStepDom(step16);
                }
              }, stepDelayMs);
              uiTimersRef.current.add(tid);
            }
          }

          // 2. Trigger Chord Sequencer block transition on hardware audio clock
          if (seqPlayingRef.current) {
            const blocks = seqBlocksRef.current;
            const relStep = step - seqStartStepRef.current;
            const cursor = resolveSequenceBlockAtStep(blocks, relStep);
            if (cursor) {
              if (cursor.isBlockStart) {
                const targetChord = chordById.get(cursor.block.chordId) ?? chordBank[0];
                const voiceCount = audio.startChord(targetChord.chordFreqs, baseTime);
                selectedChordRef.current = targetChord;
                const bIdx = cursor.blockIndex;
                const delayMs = Math.max(0, Math.round((baseTime - now) * 1000));
                const tid = window.setTimeout(() => {
                  uiTimersRef.current.delete(tid);
                  if (!seqPlayingRef.current) return;
                  setSelectedChord(targetChord);
                  setIsSustaining(true);
                  setActiveVoiceCount(voiceCount);
                  setActiveSeqIndex(bIdx);
                  setActiveSeqBeat(0);
                }, delayMs);
                uiTimersRef.current.add(tid);
              } else if (cursor.stepInBlock % 4 === 0) {
                const bIdx = cursor.blockIndex;
                const beat = cursor.beatInBlock;
                const delayMs = Math.max(0, Math.round((baseTime - now) * 1000));
                const tid = window.setTimeout(() => {
                  uiTimersRef.current.delete(tid);
                  if (!seqPlayingRef.current) return;
                  setActiveSeqIndex(bIdx);
                  setActiveSeqBeat(beat);
                }, delayMs);
                uiTimersRef.current.add(tid);
              }
            }
          }

          globalStepRef.current += 1;
          nextStepTimeRef.current += sixteenthDurationSec(curBpm);
        }
      };

      scheduleTick();
      clockTimerRef.current = window.setInterval(scheduleTick, LOOKAHEAD_MS);
    },
    [chordBank, chordById, flashBeatLed, getEngine, highlightRollStepDom, stopClockIfIdle]
  );

  // Cleanup scheduler on unmount
  useEffect(() => {
    return () => {
      if (clockTimerRef.current !== null) {
        window.clearInterval(clockTimerRef.current);
        clockTimerRef.current = null;
      }
      clearScheduledUiTimers();
    };
  }, [clearScheduledUiTimers]);

  // Stop sequence automatically if all blocks are removed while playing
  useEffect(() => {
    if (seqPlaying && seqBlocks.length === 0) {
      seqPlayingRef.current = false;
      setSeqPlaying(false);
      setActiveSeqIndex(null);
      setIsSustaining(false);
      stopChord(false);
      stopClockIfIdle();
    }
  }, [seqBlocks.length, seqPlaying, stopChord, stopClockIfIdle]);

  const handleToggleDrums = () => {
    const next = !drumEnabledRef.current;
    drumEnabledRef.current = next;
    setDrumEnabled(next);
    if (next) {
      ensureClockRunning(false);
    } else {
      stopClockIfIdle();
      if (beatLedRef.current) {
        beatLedRef.current.style.backgroundColor = 'rgba(0,0,0,0.22)';
        beatLedRef.current.style.transform = 'scale(1)';
      }
    }
  };

  const handleToggleSequence = () => {
    if (seqBlocksRef.current.length === 0) return;
    const next = !seqPlayingRef.current;
    seqPlayingRef.current = next;
    setSeqPlaying(next);
    if (next) {
      ensureClockRunning(true);
    } else {
      setActiveSeqIndex(null);
      setActiveSeqBeat(0);
      setIsSustaining(false);
      stopChord(false);
      stopClockIfIdle();
    }
  };

  const handleSelectGenre = (genreId: DrumGenreId) => {
    drumGenreRef.current = genreId;
    setDrumGenre(genreId);
    if (genreId !== 'custom_roll') {
      highlightRollStepDom(null);
    }
    getEngine().unlock();
  };

  const handleToggleRollCell = (trackId: CustomRollTrackId, step16: number) => {
    getEngine().unlock();
    setCustomRollGrid((prev) => {
      const next = toggleCustomRollCell(prev, trackId, step16);
      customRollGridRef.current = next;
      return next;
    });
  };

  const handleClearRollGrid = () => {
    const empty = createEmptyCustomRollGrid();
    customRollGridRef.current = empty;
    setCustomRollGrid(empty);
  };

  const handleStarterRollGrid = () => {
    const starter = createStarterCustomRollGrid();
    customRollGridRef.current = starter;
    setCustomRollGrid(starter);
  };

  const handleSelectStrumInstrument = (instId: StrumInstrumentId) => {
    strumInstrumentRef.current = instId;
    setStrumInstrument(instId);
    const eng = getEngine();
    eng.unlock();
    eng.setStrumInstrument(instId);
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = CHORD_SEQUENCE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const nextBlocks: ChordSequenceBlock[] = preset.blocks.map((b) => ({
      uid: `seq-${Date.now()}-${seqUidCounterRef.current++}`,
      chordId: b.chordId,
      duration: b.duration,
    }));
    seqBlocksRef.current = nextBlocks;
    setSeqBlocks(nextBlocks);
    drumGenreRef.current = preset.genre;
    setDrumGenre(preset.genre);
    bpmRef.current = preset.bpm;
    setBpm(preset.bpm);
    if (seqPlayingRef.current) {
      seqStartStepRef.current = globalStepRef.current;
      setActiveSeqIndex(0);
      setActiveSeqBeat(0);
    }
  };

  const handleAddSequenceBlock = (chordIdToAdd?: string, durationToAdd?: ChordStepDuration) => {
    if (seqBlocksRef.current.length >= MAX_SEQUENCE_BLOCKS) return;
    const chordId = chordIdToAdd ?? draftChordId;
    const duration = durationToAdd ?? draftDuration;
    const newBlock: ChordSequenceBlock = {
      uid: `seq-${Date.now()}-${seqUidCounterRef.current++}`,
      chordId,
      duration,
    };
    setSeqBlocks((prev) => {
      const next = [...prev, newBlock];
      seqBlocksRef.current = next;
      return next;
    });
  };

  const handleRemoveSequenceBlock = (uid: string) => {
    setSeqBlocks((prev) => {
      const next = prev.filter((b) => b.uid !== uid);
      seqBlocksRef.current = next;
      return next;
    });
  };

  const handleCycleBlockDuration = (uid: string) => {
    setSeqBlocks((prev) => {
      const next = prev.map((b) =>
        b.uid === uid ? { ...b, duration: cycleChordDuration(b.duration) } : b
      );
      seqBlocksRef.current = next;
      return next;
    });
  };

  const handleChangeBlockChord = (uid: string, nextChordId: string) => {
    setSeqBlocks((prev) => {
      const next = prev.map((b) => (b.uid === uid ? { ...b, chordId: nextChordId } : b));
      seqBlocksRef.current = next;
      return next;
    });
  };

  // ============================================================================
  // MANUAL CHORD PADS
  // ============================================================================
  const handleChordDown = (
    chord: OmnichordChordDef,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    activePointerChordIdRef.current = e.pointerId;
    selectedChordRef.current = chord;
    setSelectedChord(chord);
    setDraftChordId(chord.id);
    setIsSustaining(true);
    startChord(chord);
  };

  const handleChordUpOrCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerChordIdRef.current === e.pointerId) {
      activePointerChordIdRef.current = null;
    }
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (!holdEnabledRef.current && !seqPlayingRef.current) {
      setIsSustaining(false);
      stopChord(false);
    }
  };

  const handleStopAll = () => {
    seqPlayingRef.current = false;
    setSeqPlaying(false);
    setActiveSeqIndex(null);
    setActiveSeqBeat(0);
    setIsSustaining(false);
    activePointerChordIdRef.current = null;
    stopChord(false);
    stopClockIfIdle();
  };

  const toggleHold = () => {
    setHoldEnabled((prev) => {
      const next = !prev;
      holdEnabledRef.current = next;
      if (!next && isSustaining && activePointerChordIdRef.current === null && !seqPlayingRef.current) {
        setIsSustaining(false);
        stopChord(false);
      }
      return next;
    });
  };

  // ============================================================================
  // ZERO-LAG STRUMPLATE (Pure useRef + direct DOM styling — ZERO React setState!)
  // ============================================================================
  const flashStringDom = useCallback((idx: number, color: string) => {
    const el = stringElRefs.current[idx];
    if (!el) return;
    el.style.backgroundColor = color;
    el.style.filter = 'brightness(1.18)';
    const existing = stringDecayTimersRef.current[idx];
    if (existing !== null && existing !== undefined) {
      window.clearTimeout(existing);
    }
    stringDecayTimersRef.current[idx] = window.setTimeout(() => {
      stringDecayTimersRef.current[idx] = null;
      const node = stringElRefs.current[idx];
      if (!node) return;
      node.style.backgroundColor = defaultStringBg(idx);
      node.style.filter = '';
    }, 150);
  }, []);

  const triggerStrumIndex = useCallback(
    (idx: number) => {
      const chord = selectedChordRef.current;
      if (idx < 0 || idx >= chord.harpFreqs.length || idx === lastStrumIdxRef.current) return;
      lastStrumIdxRef.current = idx;
      const eng = getEngine();
      eng.playHarpNote(chord.harpFreqs[idx]);
      flashStringDom(idx, chord.color);
      if (dialogRef.current) {
        dialogRef.current.dataset.strumCount = String(eng.totalHarpNotesPlayed);
        dialogRef.current.dataset.audioReady = eng.isReady ? 'true' : 'false';
      }
    },
    [flashStringDom, getEngine]
  );

  const handleStrumCoords = useCallback(
    (clientX: number, clientY: number) => {
      const el = strumRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const n = selectedChordRef.current.harpFreqs.length;

      if (layoutModeRef.current === 'one_hand') {
        if (rect.width <= 0) return;
        const relX = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
        triggerStrumIndex(Math.floor(relX * n));
      } else {
        if (rect.height <= 0) return;
        const relY = Math.max(0, Math.min(0.9999, (clientY - rect.top) / rect.height));
        triggerStrumIndex(n - 1 - Math.floor(relY * n));
      }
    },
    [triggerStrumIndex]
  );

  const endStrum = useCallback((pointerId?: number) => {
    if (pointerId !== undefined && activeStrumPointerRef.current !== null && activeStrumPointerRef.current !== pointerId) {
      return;
    }
    isStrummingRef.current = false;
    activeStrumPointerRef.current = null;
    lastStrumIdxRef.current = null;
  }, []);

  // ============================================================================
  // AUTONOMOUS MELODIC PIANO ROW (Zero-lag DOM flash, ignores global mute)
  // ============================================================================
  const playKey = useCallback(
    (idx: number) => {
      const k = PIANO_KEYS[idx];
      if (!k) return;
      getEngine().playPianoNote(k.freq);
      const btn = keyElRefs.current[idx];
      if (btn) {
        btn.dataset.lit = 'true';
        btn.style.backgroundColor = '#FFB511';
        btn.style.transform = 'translateY(2px)';
        window.setTimeout(() => {
          const cur = keyElRefs.current[idx];
          if (!cur) return;
          delete cur.dataset.lit;
          cur.style.backgroundColor = '';
          cur.style.transform = '';
        }, 160);
      }
    },
    [getEngine]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          stopChord(false);
          onCloseRef.current();
        }
        return;
      }
      const k = e.key.toUpperCase();
      const idx = PIANO_KEYS.findIndex((p) => p.keyHint === k);
      if (idx !== -1) playKey(idx);
      if (e.key === 'Escape') {
        stopChord(false);
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [playKey, stopChord]);

  const activePreset =
    OMNICHORD_EFFECT_PRESETS.find((p) => p.id === fxMode) ?? OMNICHORD_EFFECT_PRESETS[0];

  const stringIndices = useMemo(() => {
    const arr = Array.from({ length: 14 }, (_, i) => i);
    return layoutMode === 'one_hand' ? arr : arr.reverse();
  }, [layoutMode]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-1.5 sm:p-3 pointer-events-auto">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Suzuki Omnichord OM-84 Studio"
        data-testid="omnichord-dialog"
        data-sustaining={isSustaining ? 'true' : 'false'}
        data-hold={holdEnabled ? 'true' : 'false'}
        data-active-voices={activeVoiceCount}
        data-render-count={renderCountRef.current}
        data-drums-on={drumEnabled ? 'true' : 'false'}
        data-drum-genre={drumGenre}
        data-strum-instrument={strumInstrument}
        data-seq-playing={seqPlaying ? 'true' : 'false'}
        data-seq-active-index={activeSeqIndex === null ? '' : String(activeSeqIndex)}
        className={`${
          isRiso ? 'riso-box' : 'riso-box rounded-2xl'
        } w-full max-w-5xl max-h-[96dvh] overflow-y-auto p-3 sm:p-4`}
      >
        {/* Header + Autonomous Audio Pill + 1-Hand / 2-Hand Toggle */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 ${
            isRiso
              ? 'border-b-2 border-[#181818] dark:border-[#FAF7F0]'
              : 'border-b border-[#181818]/15 dark:border-white/15'
          }`}
        >
          <div>
            <p
              className={`text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider ${
                isRiso ? 'text-[#FF48B0]' : 'text-[#E85D4A]'
              }`}
            >
              OMNICHORD STUDIO · 36 ACCORDI · DRUM MACHINE · SEQUENZIATORE
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-xl font-extrabold flex items-center gap-1.5">
                <Music className="h-4 w-4 sm:h-5 sm:w-5" />
                Omnichord Studio MVCCA
              </h2>
              <span
                data-testid="omnichord-audio-badge"
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                  isRiso
                    ? 'border border-[#181818] bg-[#2E8B78] text-[#FAF7F0]'
                    : 'rounded-md bg-[#2E8B78]/15 text-[#1F6A5B] border border-[#2E8B78]/30'
                }`}
              >
                <Volume2 className="h-3 w-3" />
                Audio Studio ON
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Touch Ergonomic Mode Switch: 2 Mani vs 1 Mano */}
            <div
              role="group"
              aria-label="Layout touch 1 o 2 mani"
              data-testid="omnichord-layout-switch"
              className={`flex items-center p-0.5 ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818]'
                  : 'rounded-xl bg-black/5 dark:bg-white/10 border border-black/15'
              }`}
            >
              <button
                type="button"
                data-testid="omnichord-layout-two-hands"
                onClick={() => setLayoutMode('two_hands')}
                className={`px-2 py-1 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                  layoutMode === 'two_hands'
                    ? isRiso
                      ? 'bg-[#0078BF] text-[#FAF7F0]'
                      : 'bg-[#2C6B9E] text-white rounded-lg shadow-sm'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Hand className="h-3 w-3" />
                <span>2 Mani</span>
              </button>
              <button
                type="button"
                data-testid="omnichord-layout-one-hand"
                onClick={() => setLayoutMode('one_hand')}
                className={`px-2 py-1 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                  layoutMode === 'one_hand'
                    ? isRiso
                      ? 'bg-[#FF48B0] text-[#FAF7F0]'
                      : 'bg-[#E85D4A] text-white rounded-lg shadow-sm'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Hand className="h-3 w-3" />
                <span>1 Mano</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                handleStopAll();
                drumEnabledRef.current = false;
                setDrumEnabled(false);
                stopClockIfIdle();
                onCloseRef.current();
              }}
              aria-label="Chiudi Omnichord"
              data-testid="omnichord-close-btn"
              className="riso-btn px-2.5 py-1.5 text-sm font-bold"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Row 1: HOLD + STOP + Active Chord + Shared WaveShaper FX Rack */}
        <div className="mt-2.5 grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-2 items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="omnichord-hold-btn"
              onClick={toggleHold}
              aria-pressed={holdEnabled}
              className={`px-2.5 py-1.5 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-transform ${
                isRiso
                  ? `border-2 border-[#181818] ${
                      holdEnabled
                        ? 'bg-[#FFB511] text-[#181818] shadow-[2px_2px_0_#181818]'
                        : 'bg-[#FAF7F0] text-[#181818]'
                    }`
                  : `rounded-xl border ${
                      holdEnabled
                        ? 'bg-[#FFB511] text-[#1E242E] shadow-sm border-transparent'
                        : 'bg-white text-[#1E242E] border-black/15'
                    }`
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block w-2 h-2 rounded-full border border-[#181818] ${
                  holdEnabled ? 'bg-[#FF1E56]' : 'bg-black/20'
                }`}
              />
              <span>HOLD: {holdEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              data-testid="omnichord-stop-btn"
              onClick={handleStopAll}
              className="riso-btn px-2.5 py-1.5 text-xs font-extrabold flex items-center gap-1"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>STOP</span>
            </button>

            <span
              data-testid="omnichord-active-chord"
              className={`px-2.5 py-1 text-xs font-extrabold text-white ${
                isRiso ? 'border-2 border-[#181818]' : 'rounded-lg'
              }`}
              style={{ backgroundColor: selectedChord.color }}
            >
              {selectedChord.name} {isSustaining ? '♪' : ''}
            </span>
          </div>

          <div
            data-testid="omnichord-fx-rack"
            className={`px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#EFE9DA] dark:bg-[#222638]'
                : 'rounded-xl bg-black/5 dark:bg-white/10 border border-black/10'
            }`}
          >
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-70 mr-0.5 flex items-center gap-1">
                <Sliders className="h-3 w-3" />
                FX:
              </span>
              {OMNICHORD_EFFECT_PRESETS.map((preset) => {
                const active = fxMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`omnichord-fx-${preset.id}`}
                    title={preset.desc}
                    onClick={() => setFxMode(preset.id)}
                    className={`px-2 py-0.5 text-[11px] font-extrabold cursor-pointer transition-colors ${
                      isRiso
                        ? `border border-[#181818] ${
                            active ? 'bg-[#FF48B0] text-white' : 'bg-[#FAF7F0] text-[#181818]'
                          }`
                        : `rounded-lg ${
                            active
                              ? 'bg-[#E85D4A] text-white shadow-sm'
                              : 'bg-white/80 text-[#1E242E] hover:bg-white'
                          }`
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 text-[11px] font-extrabold">
              <label className="flex items-center gap-1">
                <span className="opacity-75">Drive</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(fxDrive * 100)}
                  onChange={(e) => setFxDrive(Number(e.target.value) / 100)}
                  aria-label="Drive Distorsione"
                  data-testid="omnichord-drive-slider"
                  className="w-14 sm:w-18 accent-[#FF48B0] cursor-pointer"
                />
              </label>
              <label className="flex items-center gap-1">
                <span className="opacity-75">Tone</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(fxTone * 100)}
                  onChange={(e) => setFxTone(Number(e.target.value) / 100)}
                  aria-label="Tone Filtro"
                  data-testid="omnichord-tone-slider"
                  className="w-14 sm:w-18 accent-[#0078BF] cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Row 2: Synthesized Drum Machine (4 Genres + ROLL Custom 16-Step + ON/OFF + Volume + BPM 60–170) */}
        <div
          data-testid="omnichord-drum-section"
          className={`mt-2 px-2.5 py-2 flex flex-col gap-2 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#1E2333]'
              : 'rounded-xl bg-[#1E242E]/[0.05] dark:bg-white/10 border border-black/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 flex items-center gap-1 mr-0.5">
                <Drum className="h-3.5 w-3.5" />
                Batteria
              </span>

              <button
                type="button"
                data-testid="omnichord-drum-toggle"
                aria-pressed={drumEnabled}
                onClick={handleToggleDrums}
                className={`px-2.5 py-1 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  isRiso
                    ? `border-2 border-[#181818] ${
                        drumEnabled
                          ? 'bg-[#2E8B78] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                          : 'bg-[#EFE9DA] text-[#181818]'
                      }`
                    : `rounded-lg border ${
                        drumEnabled
                          ? 'bg-[#2E8B78] text-white border-transparent shadow-sm'
                          : 'bg-white text-[#1E242E] border-black/15'
                      }`
                }`}
              >
                <span
                  ref={beatLedRef}
                  aria-hidden="true"
                  className="inline-block w-2 h-2 rounded-full border border-[#181818]/50 transition-transform"
                  style={{
                    backgroundColor: drumEnabled ? '#FFB511' : 'rgba(0,0,0,0.22)',
                  }}
                />
                <span>{drumEnabled ? 'ON' : 'OFF'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Genere batteria elettronica">
                {DRUM_GENRE_PATTERNS.map((g) => {
                  const active = drumGenre === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      data-testid={`omnichord-drum-genre-${g.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectGenre(g.id)}
                      className={`px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                        isRiso
                          ? `border border-[#181818] ${
                              active
                                ? 'bg-[#0078BF] text-[#FAF7F0]'
                                : 'bg-[#FAF7F0] text-[#181818] hover:bg-[#EFE9DA]'
                            }`
                          : `rounded-lg ${
                              active
                                ? 'bg-[#2C6B9E] text-white shadow-sm'
                                : 'bg-white/85 text-[#1E242E] hover:bg-white border border-black/10'
                            }`
                      }`}
                    >
                      {g.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  data-testid="omnichord-drum-genre-custom_roll"
                  aria-pressed={drumGenre === 'custom_roll'}
                  onClick={() => handleSelectGenre('custom_roll')}
                  className={`px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                    isRiso
                      ? `border-2 border-[#181818] ${
                          drumGenre === 'custom_roll'
                            ? 'bg-[#FF48B0] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                            : 'bg-[#FFB511] text-[#181818] hover:bg-[#FFC73B]'
                        }`
                      : `rounded-lg border ${
                          drumGenre === 'custom_roll'
                            ? 'bg-[#E85D4A] text-white border-transparent shadow-sm'
                            : 'bg-[#FFB511]/85 text-[#1E242E] border-black/15 hover:bg-[#FFB511]'
                        }`
                  }`}
                >
                  ROLL (Custom)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-extrabold">
              <label className="flex items-center gap-1.5">
                <span className="opacity-75">Vol</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(drumVolume * 100)}
                  onChange={(e) => setDrumVolume(Number(e.target.value) / 100)}
                  aria-label="Volume Batteria"
                  data-testid="omnichord-drum-volume"
                  className="w-16 sm:w-20 accent-[#2E8B78] cursor-pointer"
                />
                <span className="w-7 text-right tabular-nums text-[10px] opacity-80">
                  {Math.round(drumVolume * 100)}%
                </span>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="opacity-75">BPM</span>
                <input
                  type="range"
                  min={OMNICHORD_MIN_BPM}
                  max={OMNICHORD_MAX_BPM}
                  value={bpm}
                  onChange={(e) => {
                    const next = clampOmnichordBpm(Number(e.target.value));
                    bpmRef.current = next;
                    setBpm(next);
                  }}
                  aria-label="Tempo BPM"
                  data-testid="omnichord-bpm-slider"
                  className="w-20 sm:w-24 accent-[#E85D4A] cursor-pointer"
                />
                <span
                  data-testid="omnichord-bpm-readout"
                  className={`px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                    isRiso
                      ? 'border border-[#181818] bg-[#FFB511] text-[#181818]'
                      : 'rounded-md bg-white border border-black/15 text-[#1E242E]'
                  }`}
                >
                  {bpm}
                </span>
              </label>
            </div>
          </div>

          {/* Interactive 16-Step × 4-Track ROLL Sequencer Grid (Zero-Lag DOM Playhead) */}
          {drumGenre === 'custom_roll' && (
            <div
              data-testid="omnichord-roll-grid"
              className={`p-2 ${
                isRiso
                  ? 'border-2 border-[#181818] bg-[#EFE9DA] dark:bg-[#191D2B]'
                  : 'rounded-xl bg-black/[0.04] dark:bg-black/25 border border-black/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                  ROLL · Crea il tuo ritmo (16 step × 4 tracce · {bpm} BPM)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="omnichord-roll-starter"
                    onClick={handleStarterRollGrid}
                    className={`px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                      isRiso
                        ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                        : 'rounded bg-white/85 text-[#1E242E] border border-black/15 hover:bg-white'
                    }`}
                  >
                    Base
                  </button>
                  <button
                    type="button"
                    data-testid="omnichord-roll-clear"
                    onClick={handleClearRollGrid}
                    className={`px-1.5 py-0.5 text-[10px] font-bold cursor-pointer flex items-center gap-0.5 ${
                      isRiso
                        ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                        : 'rounded bg-white/85 text-[#1E242E] border border-black/15 hover:bg-white'
                    }`}
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                    <span>Pulisci</span>
                  </button>
                </div>
              </div>

              <div className="w-full">
                <div className="space-y-1">
                  {/* Step 1..16 playhead numbers (DOM-updated directly via ref for 0 lag) */}
                  <div className="grid grid-cols-[42px_repeat(16,minmax(0,1fr))] sm:grid-cols-[66px_repeat(16,minmax(0,1fr))] gap-0.5 sm:gap-1 items-center">
                    <div className="text-[8px] sm:text-[9px] font-extrabold uppercase opacity-60">Step</div>
                    {Array.from({ length: 16 }, (_, s) => {
                      const isBeatHead = s % 4 === 0;
                      return (
                        <span
                          key={s}
                          ref={(node) => {
                            rollStepDotRefs.current[s] = node;
                          }}
                          className={`text-center text-[8px] sm:text-[9px] font-extrabold tabular-nums py-0.5 transition-transform ${
                            isRiso ? '' : 'rounded-sm'
                          } ${isBeatHead ? 'opacity-95 underline' : 'opacity-60'}`}
                        >
                          {s + 1}
                        </span>
                      );
                    })}
                  </div>

                  {/* 4 Tracks: Kick, Snare, Hi-Hat, Clap/Perc */}
                  {CUSTOM_ROLL_TRACKS.map((track) => {
                    const row = customRollGrid[track.id];
                    return (
                      <div
                        key={track.id}
                        className="grid grid-cols-[42px_repeat(16,minmax(0,1fr))] sm:grid-cols-[66px_repeat(16,minmax(0,1fr))] gap-0.5 sm:gap-1 items-center"
                      >
                        <div className="text-[9px] sm:text-[10px] font-extrabold tracking-tight truncate pr-0.5 sm:pr-1 flex items-center gap-1">
                          <span
                            aria-hidden="true"
                            className="inline-block w-1.5 h-1.5 sm:w-2 sm:h-2 shrink-0 border border-[#181818]/40"
                            style={{ backgroundColor: track.color }}
                          />
                          <span className="sm:hidden">{track.shortLabel}</span>
                          <span className="hidden sm:inline">{track.label}</span>
                        </div>
                        {row.map((active, stepIdx) => {
                          const isBeatBlockAlt = Math.floor(stepIdx / 4) % 2 === 1;
                          return (
                            <button
                              key={stepIdx}
                              type="button"
                              data-testid={`roll-cell-${track.id}-${stepIdx}`}
                              aria-label={`${track.label} step ${stepIdx + 1}`}
                              aria-pressed={active}
                              onClick={() => handleToggleRollCell(track.id, stepIdx)}
                              className={`h-7 sm:h-7 cursor-pointer select-none transition-transform active:scale-95 ${
                                isRiso
                                  ? `border border-[#181818] ${
                                      active
                                        ? 'shadow-[1px_1px_0_#181818]'
                                        : isBeatBlockAlt
                                          ? 'bg-[#DDD4C2] hover:bg-white'
                                          : 'bg-[#FAF7F0] hover:bg-white'
                                    }`
                                  : `rounded border ${
                                      active
                                        ? 'border-transparent shadow-sm'
                                        : isBeatBlockAlt
                                          ? 'bg-white/60 border-black/15 hover:bg-white/80'
                                          : 'bg-white/90 border-black/15 hover:bg-white'
                                    }`
                              }`}
                              style={active ? { backgroundColor: track.color } : undefined}
                            />
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Row 3: Block-Based Chord Sequencer (36 chords + 4/4, 2/4, 1/4 + PLAY SEQUENZA loop) */}
        <div
          data-testid="omnichord-sequencer-section"
          className={`mt-2 p-2.5 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#222638]'
              : 'rounded-xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 flex items-center gap-1">
                <ListMusic className="h-3.5 w-3.5" />
                Sequenziatore Accordi
              </span>

              <button
                type="button"
                data-testid="omnichord-seq-play"
                aria-pressed={seqPlaying}
                disabled={seqBlocks.length === 0}
                onClick={handleToggleSequence}
                className={`px-2.5 py-1 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40 ${
                  isRiso
                    ? `border-2 border-[#181818] ${
                        seqPlaying
                          ? 'bg-[#FF48B0] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                          : 'bg-[#FFB511] text-[#181818] shadow-[2px_2px_0_#181818]'
                      }`
                    : `rounded-lg ${
                        seqPlaying
                          ? 'bg-[#E85D4A] text-white shadow-sm'
                          : 'bg-[#FFB511] text-[#1E242E] shadow-sm'
                      }`
                }`}
              >
                {seqPlaying ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>STOP SEQUENZA</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 fill-current" />
                    <span>PLAY SEQUENZA</span>
                  </>
                )}
              </button>

              {/* Quick preset progressions */}
              <div className="flex items-center gap-1">
                {CHORD_SEQUENCE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`omnichord-seq-preset-${p.id}`}
                    onClick={() => handleApplyPreset(p.id)}
                    className={`px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                      isRiso
                        ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                        : 'rounded-md bg-white/80 text-[#1E242E] border border-black/10 hover:bg-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="omnichord-seq-clear"
                  onClick={() => {
                    seqBlocksRef.current = [];
                    setSeqBlocks([]);
                  }}
                  title="Svuota sequenza"
                  className={`px-1.5 py-0.5 text-[10px] font-bold cursor-pointer flex items-center gap-0.5 opacity-80 hover:opacity-100 ${
                    isRiso
                      ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818]'
                      : 'rounded-md bg-white/70 text-[#1E242E] border border-black/10'
                  }`}
                >
                  <Trash2 className="h-2.5 w-2.5" />
                  <span>Svuota</span>
                </button>
              </div>
            </div>

            {/* Add block controls: choose from all 36 chords + 4/4 | 2/4 | 1/4 duration */}
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Scegli accordo da aggiungere"
                data-testid="omnichord-seq-chord-select"
                value={draftChordId}
                onChange={(e) => setDraftChordId(e.target.value)}
                className={`px-2 py-1 text-[11px] font-extrabold cursor-pointer ${
                  isRiso
                    ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818]'
                    : 'rounded-lg border border-black/15 bg-white text-[#1E242E]'
                }`}
              >
                {QUALITY_ROWS.map((row) => (
                  <optgroup key={row.quality} label={row.label}>
                    {chordBank
                      .filter((c) => c.quality === row.quality)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>

              <div
                className="flex items-center gap-0.5"
                role="group"
                aria-label="Durata blocchetto accordo"
              >
                {CHORD_DURATION_OPTIONS.map((opt) => {
                  const active = draftDuration === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`omnichord-seq-dur-${opt.id.replace('/', '-')}`}
                      title={`${opt.label} (${opt.shortDesc})`}
                      onClick={() => setDraftDuration(opt.id)}
                      className={`px-1.5 py-1 text-[10px] font-extrabold tabular-nums cursor-pointer ${
                        isRiso
                          ? `border border-[#181818] ${
                              active ? 'bg-[#181818] text-[#FAF7F0]' : 'bg-[#FAF7F0] text-[#181818]'
                            }`
                          : `rounded-md border ${
                              active
                                ? 'bg-[#1E242E] text-white border-transparent'
                                : 'bg-white text-[#1E242E] border-black/15'
                            }`
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="omnichord-seq-add-btn"
                disabled={seqBlocks.length >= MAX_SEQUENCE_BLOCKS}
                onClick={() => handleAddSequenceBlock()}
                className={`px-2 py-1 text-[11px] font-extrabold flex items-center gap-0.5 cursor-pointer disabled:opacity-40 ${
                  isRiso
                    ? 'border-2 border-[#181818] bg-[#0078BF] text-[#FAF7F0]'
                    : 'rounded-lg bg-[#2C6B9E] text-white shadow-sm'
                }`}
              >
                <Plus className="h-3 w-3" />
                <span>Aggiungi</span>
              </button>
            </div>
          </div>

          {/* Horizontal Timeline of Chord Blocks */}
          <div
            data-testid="omnichord-seq-timeline"
            className="mt-2 flex items-stretch gap-1.5 overflow-x-auto pb-1"
          >
            {seqBlocks.length === 0 ? (
              <div className="text-[11px] font-bold opacity-65 py-2 px-1">
                Nessun blocchetto: scegli un accordo sopra o premi un preset per creare un loop automatico.
              </div>
            ) : (
              seqBlocks.map((block, idx) => {
                const chord = chordById.get(block.chordId) ?? chordBank[0];
                const isActive = seqPlaying && activeSeqIndex === idx;
                const beats = block.duration === '4/4' ? 4 : block.duration === '2/4' ? 2 : 1;
                const widthClass =
                  block.duration === '4/4'
                    ? 'min-w-[116px]'
                    : block.duration === '2/4'
                      ? 'min-w-[88px]'
                      : 'min-w-[68px]';
                return (
                  <div
                    key={block.uid}
                    data-testid={`omnichord-seq-block-${idx}`}
                    data-chord={block.chordId}
                    data-duration={block.duration}
                    data-active={isActive ? 'true' : 'false'}
                    className={`${widthClass} shrink-0 px-2 py-1.5 flex flex-col justify-between gap-1 text-white transition-transform ${
                      isRiso
                        ? `border-2 border-[#181818] ${
                            isActive
                              ? 'ring-2 ring-[#FFB511] -translate-y-0.5 shadow-[2px_2px_0_#181818]'
                              : 'opacity-90'
                          }`
                        : `rounded-lg ${
                            isActive
                              ? 'ring-2 ring-[#FFB511] scale-[1.03] shadow-md'
                              : 'opacity-90'
                          }`
                    }`}
                    style={{ backgroundColor: chord.color }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <select
                        aria-label={`Accordo blocco ${idx + 1}`}
                        value={block.chordId}
                        onChange={(e) => handleChangeBlockChord(block.uid, e.target.value)}
                        className="bg-black/20 text-white text-xs font-extrabold rounded px-1 py-0.5 cursor-pointer outline-none max-w-[60px]"
                      >
                        {chordBank.map((c) => (
                          <option key={c.id} value={c.id} className="text-[#181818] bg-white">
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label={`Rimuovi blocco ${idx + 1} (${block.chordId})`}
                        onClick={() => handleRemoveSequenceBlock(block.uid)}
                        className="text-white/80 hover:text-white text-xs font-extrabold leading-none px-0.5 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        title="Clicca per cambiare durata (4/4 → 2/4 → 1/4)"
                        onClick={() => handleCycleBlockDuration(block.uid)}
                        className="text-[10px] font-extrabold tabular-nums bg-black/25 hover:bg-black/40 px-1.5 py-0.5 rounded cursor-pointer"
                      >
                        {block.duration}
                      </button>
                      <div className="flex items-center gap-0.5" aria-hidden="true">
                        {Array.from({ length: beats }, (_, bi) => (
                          <span
                            key={bi}
                            className={`inline-block w-1.5 h-1.5 rounded-full ${
                              isActive && activeSeqBeat === bi ? 'bg-[#FFB511] scale-125' : 'bg-white/40'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* MAIN ERGONOMIC BODY: 2 MANI (Split) vs 1 MANO (Stacked Thumb Grid + Wide Bar) */}
        <div
          data-testid="omnichord-instrument-body"
          data-layout={layoutMode}
          className={
            layoutMode === 'two_hands'
              ? 'mt-2.5 grid grid-cols-1 md:grid-cols-[2.15fr_1fr] gap-2.5 items-stretch'
              : 'mt-2.5 flex flex-col gap-2.5'
          }
        >
          {/* 36-Chord Tactile Matrix */}
          <div
            className={`p-2.5 sm:p-3 ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#222638]'
                : 'rounded-2xl bg-black/5 dark:bg-white/5 border border-black/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-75 mb-1.5">
              <span>
                1. 36 Accordi Reali ({seqPlaying ? 'In loop sequenza' : holdEnabled ? 'Hold Attivo' : 'Premi e tieni'})
              </span>
              <span className="text-[10px] opacity-80">Timbro: {activePreset.label}</span>
            </div>

            {layoutMode === 'one_hand' ? (
              <div className="space-y-1.5">
                {QUALITY_ROWS.map((row) => (
                  <div key={row.quality} className="space-y-1">
                    <div className="text-[10px] font-extrabold uppercase opacity-70">
                      {row.label}
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {OMNICHORD_ROOTS.map((root) => {
                        const chord = chordBank.find(
                          (c) => c.root === root && c.quality === row.quality
                        )!;
                        const active = selectedChord.id === chord.id;
                        const lit = active && isSustaining;
                        return (
                          <button
                            key={chord.id}
                            type="button"
                            data-testid={`chord-${chord.id}`}
                            onPointerDown={(e) => handleChordDown(chord, e)}
                            onPointerUp={handleChordUpOrCancel}
                            onPointerCancel={handleChordUpOrCancel}
                            className={`h-9 text-xs font-extrabold text-center cursor-pointer select-none touch-none transition-transform ${
                              isRiso
                                ? `border-2 border-[#181818] ${
                                    active
                                      ? 'text-white shadow-[2px_2px_0_#181818]'
                                      : 'bg-[#FAF7F0] text-[#181818]'
                                  }`
                                : `rounded-lg border ${
                                    active
                                      ? 'text-white shadow-md scale-[1.03] border-transparent'
                                      : 'bg-white text-[#1E242E] border-black/15'
                                  }`
                            } ${lit ? 'ring-2 ring-[#FFB511]' : ''}`}
                            style={active ? { backgroundColor: chord.color } : undefined}
                          >
                            {chord.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className="min-w-[500px] space-y-1.5">
                  <div className="grid grid-cols-[50px_repeat(12,minmax(0,1fr))] gap-1 text-center text-[10px] font-extrabold opacity-70">
                    <div />
                    {OMNICHORD_ROOTS.map((r) => (
                      <div key={r}>{r}</div>
                    ))}
                  </div>

                  {QUALITY_ROWS.map((row) => (
                    <div
                      key={row.quality}
                      className="grid grid-cols-[50px_repeat(12,minmax(0,1fr))] gap-1 items-center"
                    >
                      <div className="text-[10px] font-extrabold uppercase opacity-80 pr-1">
                        {row.label}
                      </div>
                      {OMNICHORD_ROOTS.map((root) => {
                        const chord = chordBank.find(
                          (c) => c.root === root && c.quality === row.quality
                        )!;
                        const active = selectedChord.id === chord.id;
                        const lit = active && isSustaining;
                        return (
                          <button
                            key={chord.id}
                            type="button"
                            data-testid={`chord-${chord.id}`}
                            onPointerDown={(e) => handleChordDown(chord, e)}
                            onPointerUp={handleChordUpOrCancel}
                            onPointerCancel={handleChordUpOrCancel}
                            className={`h-10 px-0.5 text-[11px] font-extrabold text-center cursor-pointer select-none touch-none transition-transform ${
                              isRiso
                                ? `border-2 border-[#181818] ${
                                    active
                                      ? 'text-white shadow-[2px_2px_0_#181818] -translate-y-0.5'
                                      : 'bg-[#FAF7F0] text-[#181818] hover:bg-white'
                                  }`
                                : `rounded-lg border ${
                                    active
                                      ? 'text-white shadow-md scale-[1.04] border-transparent'
                                      : 'bg-white text-[#1E242E] border-black/15 hover:bg-white/90'
                                  }`
                            } ${lit ? 'ring-2 ring-[#FFB511]' : ''}`}
                            style={active ? { backgroundColor: chord.color } : undefined}
                          >
                            {chord.name}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 14-String Zero-Lag Electronic Harp Strumplate + 6 Timbre Selector (NO setState on pointermove!) */}
          <div
            className={`p-2.5 sm:p-3 flex flex-col justify-between ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#181818] text-[#FAF7F0]'
                : 'rounded-2xl bg-[#1E242E] text-white shadow-inner'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider mb-1.5">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#FFB511]" />
                2. Strumplate (14 corde)
              </span>
              <span className="text-[#FFB511]">{selectedChord.name}</span>
            </div>

            {/* 6 Synthesized Strumplate Instruments Selector */}
            <div
              role="group"
              aria-label="Strumento note Strumplate"
              data-testid="omnichord-instrument-selector"
              className="grid grid-cols-3 gap-1 mb-2"
            >
              {OMNICHORD_STRUM_INSTRUMENTS.map((inst) => {
                const active = strumInstrument === inst.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    data-testid={`omnichord-inst-${inst.id}`}
                    title={inst.desc}
                    aria-pressed={active}
                    onClick={() => handleSelectStrumInstrument(inst.id)}
                    className={`px-1.5 py-1 text-[10px] font-extrabold truncate cursor-pointer transition-colors ${
                      isRiso
                        ? `border ${
                            active
                              ? 'border-[#FFB511] bg-[#FFB511] text-[#181818]'
                              : 'border-[#FAF7F0]/35 bg-[#2A2A2A] text-[#FAF7F0] hover:bg-[#383838]'
                          }`
                        : `rounded-md ${
                            active
                              ? 'bg-[#FFB511] text-[#1E242E] shadow-sm'
                              : 'bg-white/10 text-white/85 hover:bg-white/20'
                          }`
                    }`}
                  >
                    {inst.shortLabel}
                  </button>
                );
              })}
            </div>

            <div
              ref={strumRef}
              data-testid="omnichord-strumplate"
              onPointerDown={(e) => {
                e.preventDefault();
                isStrummingRef.current = true;
                activeStrumPointerRef.current = e.pointerId;
                lastStrumIdxRef.current = null;
                try {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                } catch {
                  // ignore synthetic pointer events
                }
                handleStrumCoords(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (isStrummingRef.current || e.buttons > 0) {
                  handleStrumCoords(e.clientX, e.clientY);
                }
              }}
              onPointerUp={(e) => endStrum(e.pointerId)}
              onPointerCancel={(e) => endStrum(e.pointerId)}
              onPointerLeave={(e) => {
                if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                  endStrum(e.pointerId);
                }
              }}
              className={`touch-none select-none p-1.5 ${
                layoutMode === 'one_hand'
                  ? 'flex flex-row items-stretch justify-between gap-1 h-24 w-full cursor-ew-resize'
                  : 'flex flex-col justify-between gap-0.5 h-56 w-full cursor-ns-resize'
              } ${isRiso ? 'border border-[#FAF7F0]/30 bg-[#252525]' : 'rounded-xl bg-black/35'}`}
            >
              {stringIndices.map((idx) => (
                <div
                  key={idx}
                  ref={(node) => {
                    stringElRefs.current[idx] = node;
                  }}
                  className={`${
                    layoutMode === 'one_hand'
                      ? 'flex-1 h-full flex flex-col items-center justify-between py-1.5'
                      : 'w-full flex-1 flex items-center justify-between px-2'
                  } ${isRiso ? '' : 'rounded-sm'}`}
                  style={{
                    backgroundColor: defaultStringBg(idx),
                    transition: 'background-color 90ms ease-out',
                  }}
                >
                  <span className="text-[9px] font-bold opacity-65 tabular-nums pointer-events-none">
                    {idx + 1}
                  </span>
                  <span
                    className={`pointer-events-none ${
                      layoutMode === 'one_hand'
                        ? 'w-[1px] flex-1 my-1 bg-white/35'
                        : 'h-[1px] flex-1 mx-2 bg-white/35'
                    }`}
                  />
                </div>
              ))}
            </div>

            <p className="text-[10px] sm:text-[11px] opacity-75 mt-1.5">
              {layoutMode === 'one_hand'
                ? `Scorri a destra/sinistra col pollice per arpeggiare ${selectedChord.name}.`
                : `Strimpella verticalmente per arpeggiare ${selectedChord.name} in tempo reale.`}
            </p>
          </div>
        </div>

        {/* Playable 9-Key Melodic Piano Row */}
        <div className="mt-2.5">
          <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-75 mb-1">
            3. Tastiera Melodica (Tocca o usa tasti A – L)
          </div>
          <div className="grid grid-cols-9 gap-1 sm:gap-1.5">
            {PIANO_KEYS.map((k, idx) => (
              <button
                key={k.note}
                ref={(node) => {
                  keyElRefs.current[idx] = node;
                }}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  playKey(idx);
                }}
                className={`py-2 px-0.5 text-center font-extrabold cursor-pointer select-none touch-none transition-transform ${
                  isRiso
                    ? 'border-2 border-[#181818] bg-[#FAF7F0] text-[#181818] shadow-[2px_2px_0_#181818]'
                    : 'rounded-b-xl border border-black/15 bg-white text-[#1E242E] shadow-sm hover:bg-[#FAF7F0]'
                }`}
              >
                <div className="text-[10px] sm:text-xs">{k.note}</div>
                <div className="text-[9px] opacity-60 mt-0.5">[{k.keyHint}]</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
