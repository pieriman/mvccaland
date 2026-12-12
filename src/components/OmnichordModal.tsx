import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Drum,
  Hand,
  Music,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { ThemeStyle } from '../types/config';
import {
  ChordQuality,
  KEYBOARD_KEY_TO_INDEX,
  KeyboardOctaveShift,
  OMNICHORD_EFFECT_PRESETS,
  OMNICHORD_ROOTS,
  OmnichordChordDef,
  OmnichordDistortionMode,
  PianoKeyDef,
  buildOmnichordBank,
  buildTwoOctaveKeyboard,
} from '../games/omnichordChords';
import {
  CHORD_SEQUENCE_PRESETS,
  CUSTOM_ROLL_TRACKS,
  ChordStepDuration,
  CustomRollTrackId,
  DEFAULT_KEYBOARD_FX,
  DEFAULT_KEYBOARD_INSTRUMENT,
  DEFAULT_KEYBOARD_OCTAVE,
  DEFAULT_MIXER_VOLUMES,
  DEFAULT_STRUM_FX,
  DEFAULT_STRUM_INSTRUMENT,
  DRUM_GENRE_PATTERNS,
  DRUM_INHERIT_ID,
  DRUM_PAUSE_ID,
  DrumGenreId,
  DrumPatternSlot,
  KeyboardFxSettings,
  MAX_DRUM_PATTERNS,
  OMNICHORD_DEFAULT_BPM,
  OMNICHORD_MAX_BPM,
  OMNICHORD_MIN_BPM,
  OMNICHORD_STRUM_INSTRUMENTS,
  SavedSongRecord,
  SongLoopGroup,
  SongSingleItem,
  SongTimelineItem,
  StrumInstrumentId,
  StudioMixerVolumes,
  clampOmnichordBpm,
  cloneCustomRollGrid,
  createEmptyCustomRollGrid,
  createInitialSongTimeline,
  createStarterCustomRollGrid,
  cycleChordDuration,
  duplicateBlockInLoopGroup,
  duplicateDrumPatternSlot,
  duplicateSongTimelineItem,
  getDrumGenrePattern,
  getStepSwingOffsetSec,
  loadDrumPatternsFromStorage,
  loadSavedSongsFromStorage,
  moveBlockAcrossTimeline,
  moveBlockInsideGroupByDelta,
  moveRootTimelineItemByDelta,
  reorderRootTimelineItems,
  resolveSongTimelineAtStep,
  saveDrumPatternsToStorage,
  saveSongsToStorage,
  sixteenthDurationSec,
  toggleCustomRollCell,
} from '../games/omnichordSequencer';
import { OmnichordAudioEngine } from '../games/omnichordAudioEngine';
import { ThereminPad } from './omnichord/ThereminPad';
import { PianoStudioSection } from './omnichord/PianoStudioSection';
import { SongSequencerSection } from './omnichord/SongSequencerSection';
import { StudioMixerPanel } from './omnichord/StudioMixerPanel';

interface Props {
  themeStyle: ThemeStyle;
  onClose: () => void;
}

type TouchLayoutMode = 'two_hands' | 'one_hand';

const QUALITY_ROWS: { quality: ChordQuality; label: string }[] = [
  { quality: 'major', label: 'Major' },
  { quality: 'minor', label: 'Minor' },
  { quality: '7th', label: '7th' },
];

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.095;
const MAX_TIMELINE_ITEMS = 28;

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

  // Chords & Hold
  const [selectedChord, setSelectedChord] = useState<OmnichordChordDef>(chordBank[0]);
  const [holdEnabled, setHoldEnabled] = useState(true);
  const [isSustaining, setIsSustaining] = useState(false);
  const [activeVoiceCount, setActiveVoiceCount] = useState(0);

  // Touch Layout & Shared Chord/Strum WaveShaper FX
  const [layoutMode, setLayoutMode] = useState<TouchLayoutMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 680 ? 'one_hand' : 'two_hands'
  );
  const [fxMode, setFxMode] = useState<OmnichordDistortionMode>(DEFAULT_STRUM_FX.mode);
  const [fxDrive, setFxDrive] = useState(DEFAULT_STRUM_FX.drive);
  const [fxTone, setFxTone] = useState(DEFAULT_STRUM_FX.tone);

  // 10 Instruments shared across Strumplate & 2-Octave Keyboard
  const [strumInstrument, setStrumInstrument] =
    useState<StrumInstrumentId>(DEFAULT_STRUM_INSTRUMENT);
  const [keyboardInstrument, setKeyboardInstrument] =
    useState<StrumInstrumentId>(DEFAULT_KEYBOARD_INSTRUMENT);
  const [keyboardOctave, setKeyboardOctave] =
    useState<KeyboardOctaveShift>(DEFAULT_KEYBOARD_OCTAVE);
  const [keyboardFx, setKeyboardFx] = useState<KeyboardFxSettings>(() => ({
    ...DEFAULT_KEYBOARD_FX,
  }));

  // 7-Bus Analog Studio Console Mixer
  const [mixer, setMixer] = useState<StudioMixerVolumes>(() => ({
    ...DEFAULT_MIXER_VOLUMES,
  }));

  // Multiple & Duplicable Drum Patterns + BPM + Manual Drum Switch
  const [drumPatterns, setDrumPatterns] = useState<DrumPatternSlot[]>(loadDrumPatternsFromStorage);
  const [selectedDrumPatternId, setSelectedDrumPatternId] = useState<string>(
    () => loadDrumPatternsFromStorage()[0]?.id ?? 'drum-1'
  );
  const [drumEnabled, setDrumEnabled] = useState(false);
  const [bpm, setBpm] = useState(OMNICHORD_DEFAULT_BPM);

  // Unified Song Sequencer (Single Blocks + Loop Groups + Per-item Drum switching)
  const [timeline, setTimeline] = useState<SongTimelineItem[]>(createInitialSongTimeline);
  const [songPlaying, setSongPlaying] = useState(false);
  const [activeSongHighlight, setActiveSongHighlight] = useState<{
    rootItemUid: string;
    blockUid: string;
    groupUid: string | null;
    repeatIndex: number;
    repeatCount: number;
    beatInBlock: number;
    resolvedDrumPatternId: string;
  } | null>(null);
  const [draftChordId, setDraftChordId] = useState<string>('C');
  const [draftDuration, setDraftDuration] = useState<ChordStepDuration>('4/4');
  const uidCounterRef = useRef(1);
  const nextUid = useCallback((prefix = 'item') => `${prefix}-${Date.now()}-${uidCounterRef.current++}`, []);

  // Saved Songs (localStorage) + Demo Loader tracking
  const [savedSongs, setSavedSongs] = useState<SavedSongRecord[]>(loadSavedSongsFromStorage);
  const [activeSongId, setActiveSongId] = useState<string | null>(null);

  // Zero-lag DOM & Audio Refs
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const strumRef = useRef<HTMLDivElement | null>(null);
  const stringElRefs = useRef<Array<HTMLDivElement | null>>([]);
  const stringDecayTimersRef = useRef<Array<number | null>>([]);
  const keyElRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pressedKeyboardMapRef = useRef<Map<string, PianoKeyDef>>(new Map());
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

  // Live Scheduler Refs
  const drumEnabledRef = useRef(drumEnabled);
  drumEnabledRef.current = drumEnabled;
  const drumPatternsRef = useRef(drumPatterns);
  drumPatternsRef.current = drumPatterns;
  const selectedDrumPatternIdRef = useRef(selectedDrumPatternId);
  selectedDrumPatternIdRef.current = selectedDrumPatternId;
  const strumInstrumentRef = useRef(strumInstrument);
  strumInstrumentRef.current = strumInstrument;
  const keyboardInstrumentRef = useRef(keyboardInstrument);
  keyboardInstrumentRef.current = keyboardInstrument;
  const keyboardOctaveRef = useRef(keyboardOctave);
  keyboardOctaveRef.current = keyboardOctave;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const songPlayingRef = useRef(songPlaying);
  songPlayingRef.current = songPlaying;
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const activeDrumPattern = useMemo(
    () => drumPatterns.find((p) => p.id === selectedDrumPatternId) ?? drumPatterns[0],
    [drumPatterns, selectedDrumPatternId]
  );

  // Persist drum patterns edits cleanly
  useEffect(() => {
    saveDrumPatternsToStorage(drumPatterns);
  }, [drumPatterns]);

  // Single Autonomous Audio Engine
  const engineRef = useRef<OmnichordAudioEngine | null>(null);
  const getEngine = useCallback((): OmnichordAudioEngine => {
    if (!engineRef.current) {
      const eng = new OmnichordAudioEngine();
      eng.setFxParams(fxMode, fxDrive, fxTone);
      eng.setStrumInstrument(strumInstrumentRef.current);
      eng.setKeyboardInstrument(keyboardInstrumentRef.current);
      eng.setKeyboardFx(keyboardFx);
      eng.setMixerVolumes(mixer);
      engineRef.current = eng;
    }
    return engineRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  useEffect(() => {
    engineRef.current?.setFxParams(fxMode, fxDrive, fxTone);
  }, [fxMode, fxDrive, fxTone]);

  useEffect(() => {
    engineRef.current?.setStrumInstrument(strumInstrument);
  }, [strumInstrument]);

  useEffect(() => {
    engineRef.current?.setKeyboardInstrument(keyboardInstrument);
  }, [keyboardInstrument]);

  useEffect(() => {
    engineRef.current?.setKeyboardFx(keyboardFx);
  }, [keyboardFx]);

  useEffect(() => {
    engineRef.current?.setMixerVolumes(mixer);
  }, [mixer]);

  const stopChord = useCallback((immediate = false) => {
    const eng = engineRef.current;
    if (!eng) {
      setActiveVoiceCount(0);
      return;
    }
    eng.stopChord(immediate);
    setActiveVoiceCount(0);
  }, []);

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
  // HARDWARE-CLOCK LOOKAHEAD SCHEDULER (Unified Drum + Song Timeline)
  // ============================================================================
  const clockTimerRef = useRef<number | null>(null);
  const uiTimersRef = useRef<Set<number>>(new Set());
  const nextStepTimeRef = useRef(0);
  const globalStepRef = useRef(0);
  const songStartStepRef = useRef(0);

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
      beatLedRef.current.style.backgroundColor =
        drumEnabledRef.current || songPlayingRef.current ? '#2E8B78' : 'rgba(0,0,0,0.22)';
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
    if (!drumEnabledRef.current && !songPlayingRef.current) {
      if (clockTimerRef.current !== null) {
        window.clearInterval(clockTimerRef.current);
        clockTimerRef.current = null;
      }
      clearScheduledUiTimers();
      highlightRollStepDom(null);
    }
  }, [clearScheduledUiTimers, highlightRollStepDom]);

  const ensureClockRunning = useCallback(
    (phaseMode: 'fresh' | 'sync_bar' | 'keep' = 'keep') => {
      const eng = getEngine();
      const ctx = eng.unlock();
      if (!ctx) return;

      if (clockTimerRef.current === null || phaseMode === 'fresh') {
        if (clockTimerRef.current === null) {
          globalStepRef.current = 0;
          songStartStepRef.current = 0;
          nextStepTimeRef.current = ctx.currentTime + 0.025;
        } else {
          songStartStepRef.current = globalStepRef.current;
        }
      } else if (phaseMode === 'sync_bar') {
        // Lock chord bar start strictly onto the running drum 16th-note bar phase
        const barPhase = ((globalStepRef.current % 16) + 16) % 16;
        songStartStepRef.current = globalStepRef.current - barPhase;
      }

      if (clockTimerRef.current !== null) return;

      const scheduleTick = () => {
        const audio = engineRef.current;
        if (!audio || !audio.isReady) return;
        if (!drumEnabledRef.current && !songPlayingRef.current) {
          stopClockIfIdle();
          return;
        }

        const now = audio.currentTime;
        if (nextStepTimeRef.current < now - 0.25) {
          nextStepTimeRef.current = now + 0.02;
        }

        while (nextStepTimeRef.current < now + SCHEDULE_AHEAD_SEC) {
          const step = globalStepRef.current;
          const baseTime = nextStepTimeRef.current;
          const curBpm = bpmRef.current;
          const patterns = drumPatternsRef.current;

          if (songPlayingRef.current && timelineRef.current.length > 0) {
            // Unified Song Mode: Chord Sequence synced on master clock; Drum plays only if drumEnabledRef is ON
            const relStep = step - songStartStepRef.current;
            const cursor = resolveSongTimelineAtStep(
              timelineRef.current,
              relStep,
              selectedDrumPatternIdRef.current
            );

            if (cursor) {
              const seg = cursor.segment;
              if (cursor.isBlockStart) {
                const targetChord = chordById.get(seg.chordId) ?? chordBank[0];
                const voiceCount = audio.startChord(targetChord.chordFreqs, baseTime);
                selectedChordRef.current = targetChord;
                const delayMs = Math.max(0, Math.round((baseTime - now) * 1000));
                const tid = window.setTimeout(() => {
                  uiTimersRef.current.delete(tid);
                  if (!songPlayingRef.current) return;
                  setSelectedChord(targetChord);
                  setIsSustaining(true);
                  setActiveVoiceCount(voiceCount);
                  setActiveSongHighlight({
                    rootItemUid: seg.rootItemUid,
                    blockUid: seg.blockUid,
                    groupUid: seg.groupUid,
                    repeatIndex: seg.repeatIndex,
                    repeatCount: seg.repeatCount,
                    beatInBlock: 0,
                    resolvedDrumPatternId: seg.resolvedDrumPatternId,
                  });
                }, delayMs);
                uiTimersRef.current.add(tid);
              } else if (cursor.stepInBlock % 4 === 0) {
                const beat = cursor.beatInBlock;
                const delayMs = Math.max(0, Math.round((baseTime - now) * 1000));
                const tid = window.setTimeout(() => {
                  uiTimersRef.current.delete(tid);
                  if (!songPlayingRef.current) return;
                  setActiveSongHighlight({
                    rootItemUid: seg.rootItemUid,
                    blockUid: seg.blockUid,
                    groupUid: seg.groupUid,
                    repeatIndex: seg.repeatIndex,
                    repeatCount: seg.repeatCount,
                    beatInBlock: beat,
                    resolvedDrumPatternId: seg.resolvedDrumPatternId,
                  });
                }, delayMs);
                uiTimersRef.current.add(tid);
              }

              // Synced Drum Audio (plays only while Drum Play is ON and segment isn't 'pause')
              if (drumEnabledRef.current && seg.resolvedDrumPatternId !== DRUM_PAUSE_ID) {
                const slot =
                  patterns.find((p) => p.id === seg.resolvedDrumPatternId) ?? patterns[0];
                if (slot) {
                  const pat = getDrumGenrePattern(slot.genre);
                  const swingOffset = getStepSwingOffsetSec(
                    cursor.drumStep16,
                    curBpm,
                    slot.genre === 'custom_roll' ? 0 : pat.swing
                  );
                  const drumTime = baseTime + swingOffset;
                  audio.triggerDrumStep(slot.genre, cursor.drumStep16, drumTime, slot.customGrid);
                  if (dialogRef.current) {
                    dialogRef.current.dataset.drumSteps = String(audio.totalDrumStepsPlayed);
                  }
                  const stepDelayMs = Math.max(0, Math.round((drumTime - now) * 1000));
                  const isBeat = cursor.drumStep16 % 4 === 0;
                  const isDownbeat = cursor.drumStep16 === 0;
                  const stepIdx = cursor.drumStep16;
                  const tid = window.setTimeout(() => {
                    uiTimersRef.current.delete(tid);
                    if (!drumEnabledRef.current) return;
                    if (isBeat) flashBeatLed(isDownbeat);
                    if (slot.id === selectedDrumPatternIdRef.current && slot.genre === 'custom_roll') {
                      highlightRollStepDom(stepIdx);
                    }
                  }, stepDelayMs);
                  uiTimersRef.current.add(tid);
                }
              } else if (cursor.drumStep16 % 4 === 0) {
                const delayMs = Math.max(0, Math.round((baseTime - now) * 1000));
                const isDownbeat = cursor.drumStep16 === 0;
                const tid = window.setTimeout(() => {
                  uiTimersRef.current.delete(tid);
                  if (!songPlayingRef.current) return;
                  flashBeatLed(isDownbeat);
                }, delayMs);
                uiTimersRef.current.add(tid);
              }
            }
          } else if (drumEnabledRef.current) {
            // Standalone Synced Drum Mode (before starting Chords, or after stopping Chords)
            const slot =
              patterns.find((p) => p.id === selectedDrumPatternIdRef.current) ?? patterns[0];
            if (slot) {
              const step16 = step % 16;
              const pat = getDrumGenrePattern(slot.genre);
              const swingOffset = getStepSwingOffsetSec(
                step16,
                curBpm,
                slot.genre === 'custom_roll' ? 0 : pat.swing
              );
              const drumTime = baseTime + swingOffset;
              audio.triggerDrumStep(slot.genre, step16, drumTime, slot.customGrid);
              if (dialogRef.current) {
                dialogRef.current.dataset.drumSteps = String(audio.totalDrumStepsPlayed);
              }
              const stepDelayMs = Math.max(0, Math.round((drumTime - now) * 1000));
              const isBeat = step % 4 === 0;
              const isDownbeat = step16 === 0;
              if (isBeat || slot.genre === 'custom_roll') {
                const tid = window.setTimeout(() => {
                  uiTimersRef.current.delete(tid);
                  if (!drumEnabledRef.current) return;
                  if (isBeat) flashBeatLed(isDownbeat);
                  if (slot.genre === 'custom_roll') {
                    highlightRollStepDom(step16);
                  }
                }, stepDelayMs);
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

  useEffect(() => {
    return () => {
      if (clockTimerRef.current !== null) {
        window.clearInterval(clockTimerRef.current);
        clockTimerRef.current = null;
      }
      clearScheduledUiTimers();
    };
  }, [clearScheduledUiTimers]);

  useEffect(() => {
    if (songPlaying && timeline.length === 0) {
      songPlayingRef.current = false;
      setSongPlaying(false);
      setActiveSongHighlight(null);
      setIsSustaining(false);
      stopChord(false);
      stopClockIfIdle();
    }
  }, [timeline.length, songPlaying, stopChord, stopClockIfIdle]);

  // ============================================================================
  // DRUM PATTERN CONTROLS (Synced Independent Play/Stop + Duplicate + ROLL)
  // ============================================================================
  const handleToggleDrums = () => {
    const next = !drumEnabledRef.current;
    drumEnabledRef.current = next;
    setDrumEnabled(next);
    if (next) {
      // Join running chord clock on exact bar/step if chords are active, else start fresh
      ensureClockRunning(songPlayingRef.current ? 'keep' : 'fresh');
    } else {
      highlightRollStepDom(null);
      stopClockIfIdle();
      if (beatLedRef.current) {
        beatLedRef.current.style.backgroundColor = songPlayingRef.current
          ? '#2E8B78'
          : 'rgba(0,0,0,0.22)';
        beatLedRef.current.style.transform = 'scale(1)';
      }
    }
  };

  const handleSelectDrumGenreForActiveSlot = (genreId: DrumGenreId) => {
    getEngine().unlock();
    setDrumPatterns((prev) => {
      const next = prev.map((p) =>
        p.id === selectedDrumPatternId ? { ...p, genre: genreId } : p
      );
      drumPatternsRef.current = next;
      return next;
    });
    if (genreId !== 'custom_roll') {
      highlightRollStepDom(null);
    }
  };

  const handleToggleRollCell = (trackId: CustomRollTrackId, step16: number) => {
    getEngine().unlock();
    setDrumPatterns((prev) => {
      const next = prev.map((p) =>
        p.id === selectedDrumPatternId
          ? { ...p, customGrid: toggleCustomRollCell(p.customGrid, trackId, step16) }
          : p
      );
      drumPatternsRef.current = next;
      return next;
    });
  };

  const handleResetActiveRollGrid = (starter: boolean) => {
    const grid = starter ? createStarterCustomRollGrid() : createEmptyCustomRollGrid();
    setDrumPatterns((prev) => {
      const next = prev.map((p) =>
        p.id === selectedDrumPatternId ? { ...p, customGrid: grid } : p
      );
      drumPatternsRef.current = next;
      return next;
    });
  };

  const handleDuplicateActiveDrumPattern = () => {
    const res = duplicateDrumPatternSlot(
      drumPatternsRef.current,
      selectedDrumPatternIdRef.current,
      uidCounterRef.current++
    );
    if (!res.created) return;
    drumPatternsRef.current = res.patterns;
    setDrumPatterns(res.patterns);
    selectedDrumPatternIdRef.current = res.created.id;
    setSelectedDrumPatternId(res.created.id);
  };

  const handleDeleteDrumPattern = (id: string) => {
    if (drumPatternsRef.current.length <= 1) return;
    const filtered = drumPatternsRef.current.filter((p) => p.id !== id);
    drumPatternsRef.current = filtered;
    setDrumPatterns(filtered);
    if (selectedDrumPatternIdRef.current === id) {
      const fallback = filtered[0]?.id ?? 'drum-1';
      selectedDrumPatternIdRef.current = fallback;
      setSelectedDrumPatternId(fallback);
    }
  };

  // ============================================================================
  // UNIFIED SONG SEQUENCER HANDLERS (Synced Chords Play/Stop + Play/Stop Tutto)
  // ============================================================================
  const startChordsSynced = useCallback(() => {
    if (timelineRef.current.length === 0) return;
    const clockWasRunning = clockTimerRef.current !== null && drumEnabledRef.current;
    songPlayingRef.current = true;
    setSongPlaying(true);

    if (clockWasRunning) {
      ensureClockRunning('sync_bar');
      // If triggered mid-bar, voice the current bar's active chord immediately in lockstep
      const barPhase = ((globalStepRef.current % 16) + 16) % 16;
      if (barPhase !== 0) {
        const cursorNow = resolveSongTimelineAtStep(
          timelineRef.current,
          barPhase,
          selectedDrumPatternIdRef.current
        );
        if (cursorNow) {
          const targetChord = chordById.get(cursorNow.segment.chordId) ?? chordBank[0];
          const voiceCount = getEngine().startChord(targetChord.chordFreqs);
          selectedChordRef.current = targetChord;
          setSelectedChord(targetChord);
          setIsSustaining(true);
          setActiveVoiceCount(voiceCount);
          setActiveSongHighlight({
            rootItemUid: cursorNow.segment.rootItemUid,
            blockUid: cursorNow.segment.blockUid,
            groupUid: cursorNow.segment.groupUid,
            repeatIndex: cursorNow.segment.repeatIndex,
            repeatCount: cursorNow.segment.repeatCount,
            beatInBlock: cursorNow.beatInBlock,
            resolvedDrumPatternId: cursorNow.segment.resolvedDrumPatternId,
          });
        }
      }
    } else {
      ensureClockRunning('fresh');
    }
  }, [chordBank, chordById, ensureClockRunning, getEngine]);

  const stopChordsOnly = useCallback(() => {
    songPlayingRef.current = false;
    setSongPlaying(false);
    setActiveSongHighlight(null);
    setIsSustaining(false);
    stopChord(false);
    stopClockIfIdle();
  }, [stopChord, stopClockIfIdle]);

  const handleToggleChordsOnly = () => {
    if (timelineRef.current.length === 0) return;
    if (songPlayingRef.current) {
      stopChordsOnly();
    } else {
      startChordsSynced();
    }
  };

  const handleToggleFullSong = () => {
    if (timelineRef.current.length === 0) return;
    const bothPlaying = songPlayingRef.current && drumEnabledRef.current;
    if (bothPlaying) {
      songPlayingRef.current = false;
      drumEnabledRef.current = false;
      setSongPlaying(false);
      setDrumEnabled(false);
      setActiveSongHighlight(null);
      setIsSustaining(false);
      stopChord(false);
      stopClockIfIdle();
      return;
    }

    if (!songPlayingRef.current && !drumEnabledRef.current) {
      drumEnabledRef.current = true;
      setDrumEnabled(true);
      startChordsSynced();
    } else if (!songPlayingRef.current && drumEnabledRef.current) {
      startChordsSynced();
    } else {
      // Chords already running, join Drum cleanly on current clock phase
      drumEnabledRef.current = true;
      setDrumEnabled(true);
      ensureClockRunning('keep');
    }
  };

  const updateTimeline = useCallback((updater: (prev: SongTimelineItem[]) => SongTimelineItem[]) => {
    setTimeline((prev) => {
      const next = updater(prev);
      timelineRef.current = next;
      return next;
    });
  }, []);

  const handleApplyPreset = (presetId: string) => {
    const preset = CHORD_SEQUENCE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const firstSlotId = drumPatternsRef.current[0]?.id ?? 'drum-1';
    setDrumPatterns((prev) => {
      const next = prev.map((p, idx) => (idx === 0 ? { ...p, genre: preset.genre } : p));
      drumPatternsRef.current = next;
      return next;
    });
    const loopGroup: SongLoopGroup = {
      kind: 'loop',
      uid: nextUid('loop'),
      name: `Loop ${preset.label}`,
      repeatCount: 2,
      drumPatternId: firstSlotId,
      blocks: preset.blocks.map((b) => ({
        kind: 'block',
        uid: nextUid('blk'),
        chordId: b.chordId,
        duration: b.duration,
        drumPatternId: DRUM_INHERIT_ID,
      })),
    };
    timelineRef.current = [loopGroup];
    setTimeline([loopGroup]);
    bpmRef.current = preset.bpm;
    setBpm(preset.bpm);
    if (songPlayingRef.current) {
      songStartStepRef.current = globalStepRef.current;
    }
  };

  const handleAddRootBlock = () => {
    if (timelineRef.current.length >= MAX_TIMELINE_ITEMS) return;
    const newBlock: SongSingleItem = {
      kind: 'block',
      uid: nextUid('blk'),
      chordId: draftChordId,
      duration: draftDuration,
      drumPatternId: DRUM_INHERIT_ID,
    };
    updateTimeline((prev) => [...prev, newBlock]);
  };

  const handleAddLoopGroup = () => {
    if (timelineRef.current.length >= MAX_TIMELINE_ITEMS) return;
    const letter = String.fromCharCode(
      65 + (timelineRef.current.filter((i) => i.kind === 'loop').length % 26)
    );
    const group: SongLoopGroup = {
      kind: 'loop',
      uid: nextUid('loop'),
      name: `Loop ${letter}`,
      repeatCount: 2,
      drumPatternId: DRUM_INHERIT_ID,
      blocks: [
        {
          kind: 'block',
          uid: nextUid('blk'),
          chordId: draftChordId,
          duration: draftDuration,
          drumPatternId: DRUM_INHERIT_ID,
        },
        {
          kind: 'block',
          uid: nextUid('blk'),
          chordId: draftChordId === 'C' ? 'G' : 'C',
          duration: draftDuration,
          drumPatternId: DRUM_INHERIT_ID,
        },
      ],
    };
    updateTimeline((prev) => [...prev, group]);
  };

  const handleAddBlockToLoopGroup = (groupUid: string) => {
    updateTimeline((prev) =>
      prev.map((item) => {
        if (item.kind !== 'loop' || item.uid !== groupUid) return item;
        const nextBlock: SongSingleItem = {
          kind: 'block',
          uid: nextUid('blk'),
          chordId: draftChordId,
          duration: draftDuration,
          drumPatternId: DRUM_INHERIT_ID,
        };
        return { ...item, blocks: [...item.blocks, nextBlock] };
      })
    );
  };

  // ============================================================================
  // CHORDS + STRUMPLATE (Zero-lag useRef)
  // ============================================================================
  const handleSelectStrumInstrument = (instId: StrumInstrumentId) => {
    strumInstrumentRef.current = instId;
    setStrumInstrument(instId);
    const eng = getEngine();
    eng.unlock();
    eng.setStrumInstrument(instId);
  };

  const handleChordDown = (
    chord: OmnichordChordDef,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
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
    if (!holdEnabledRef.current && !songPlayingRef.current) {
      setIsSustaining(false);
      stopChord(false);
    }
  };

  const handleStopAll = () => {
    songPlayingRef.current = false;
    drumEnabledRef.current = false;
    setSongPlaying(false);
    setDrumEnabled(false);
    setActiveSongHighlight(null);
    setIsSustaining(false);
    activePointerChordIdRef.current = null;
    engineRef.current?.stopAllKeyboardNotes();
    engineRef.current?.stopTheremin();
    stopChord(false);
    stopClockIfIdle();
  };

  const handleResetStrumFx = () => {
    setFxMode(DEFAULT_STRUM_FX.mode);
    setFxDrive(DEFAULT_STRUM_FX.drive);
    setFxTone(DEFAULT_STRUM_FX.tone);
  };

  const handleResetDrumSettings = () => {
    bpmRef.current = OMNICHORD_DEFAULT_BPM;
    setBpm(OMNICHORD_DEFAULT_BPM);
    setMixer((prev) => ({ ...prev, drum: DEFAULT_MIXER_VOLUMES.drum }));
  };

  const handleResetStrumInstrument = () => {
    handleSelectStrumInstrument(DEFAULT_STRUM_INSTRUMENT);
  };

  const handleResetKeyboard = () => {
    engineRef.current?.stopAllKeyboardNotes();
    keyboardInstrumentRef.current = DEFAULT_KEYBOARD_INSTRUMENT;
    setKeyboardInstrument(DEFAULT_KEYBOARD_INSTRUMENT);
    setKeyboardOctave(DEFAULT_KEYBOARD_OCTAVE);
    setKeyboardFx({ ...DEFAULT_KEYBOARD_FX });
  };

  const handleResetMixer = () => {
    setMixer({ ...DEFAULT_MIXER_VOLUMES });
  };

  const toggleHold = () => {
    setHoldEnabled((prev) => {
      const next = !prev;
      holdEnabledRef.current = next;
      if (!next && isSustaining && activePointerChordIdRef.current === null && !songPlayingRef.current) {
        setIsSustaining(false);
        stopChord(false);
      }
      return next;
    });
  };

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
    if (
      pointerId !== undefined &&
      activeStrumPointerRef.current !== null &&
      activeStrumPointerRef.current !== pointerId
    ) {
      return;
    }
    isStrummingRef.current = false;
    activeStrumPointerRef.current = null;
    lastStrumIdxRef.current = null;
  }, []);

  // ============================================================================
  // 2-OCTAVE MELODIC KEYBOARD + CAPTURE-PHASE ISOLATION (Blocks car W/A/S/D/E)
  // ============================================================================
  const currentKeyboardKeys = useMemo(
    () => buildTwoOctaveKeyboard(keyboardOctave),
    [keyboardOctave]
  );
  const currentKeyboardKeysRef = useRef(currentKeyboardKeys);
  currentKeyboardKeysRef.current = currentKeyboardKeys;

  const setKeyDomHighlight = useCallback((idx: number, lit: boolean) => {
    const btn = keyElRefs.current[idx];
    if (!btn) return;
    if (lit) {
      btn.dataset.lit = 'true';
      btn.style.backgroundColor = '#FFB511';
      btn.style.color = '#181818';
      btn.style.transform = 'translateY(2px)';
    } else {
      delete btn.dataset.lit;
      btn.style.backgroundColor = '';
      btn.style.color = '';
      btn.style.transform = '';
    }
  }, []);

  const pressPianoKey = useCallback(
    (key: PianoKeyDef) => {
      const eng = getEngine();
      eng.startKeyboardNote(`idx-${key.index}`, key.freq);
      setKeyDomHighlight(key.index, true);
      if (dialogRef.current) {
        dialogRef.current.dataset.keyboardCount = String(eng.totalKeyboardNotesPlayed);
      }
    },
    [getEngine, setKeyDomHighlight]
  );

  const releasePianoKey = useCallback(
    (key: PianoKeyDef) => {
      engineRef.current?.stopKeyboardNote(`idx-${key.index}`);
      setKeyDomHighlight(key.index, false);
    },
    [setKeyDomHighlight]
  );

  useEffect(() => {
    const onKeyDownCapture = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isFormField =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleStopAll();
        onCloseRef.current();
        return;
      }

      if (isFormField) {
        // Still isolate from 3D world engine when typing Song names!
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }

      // Block underlying car/world/App shortcuts (W, A, S, D, E, Space, etc.)
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();
      } else {
        return;
      }

      if (e.repeat) return;

      const k = e.key.toUpperCase();
      const idx = KEYBOARD_KEY_TO_INDEX[k];
      if (idx !== undefined) {
        const keyDef = currentKeyboardKeysRef.current[idx];
        if (keyDef && !pressedKeyboardMapRef.current.has(k)) {
          pressedKeyboardMapRef.current.set(k, keyDef);
          pressPianoKey(keyDef);
        }
      }
    };

    const onKeyUpCapture = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isFormField =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if (isFormField) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();
      }

      const k = e.key.toUpperCase();
      const activeKeyDef = pressedKeyboardMapRef.current.get(k);
      if (activeKeyDef) {
        pressedKeyboardMapRef.current.delete(k);
        releasePianoKey(activeKeyDef);
      }
    };

    window.addEventListener('keydown', onKeyDownCapture, true);
    window.addEventListener('keyup', onKeyUpCapture, true);
    return () => {
      window.removeEventListener('keydown', onKeyDownCapture, true);
      window.removeEventListener('keyup', onKeyUpCapture, true);
      pressedKeyboardMapRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressPianoKey, releasePianoKey]);

  // ============================================================================
  // SONG ARCHIVE SAVE / LOAD / DELETE
  // ============================================================================
  const handleSaveSong = (name: string) => {
    const newId = `song-${Date.now()}-${uidCounterRef.current++}`;
    const record: SavedSongRecord = {
      id: newId,
      name,
      savedAt: new Date().toISOString(),
      bpm: bpmRef.current,
      fxMode,
      fxDrive,
      fxTone,
      strumInstrument,
      keyboardInstrument,
      keyboardOctave,
      keyboardFx: { ...keyboardFx },
      mixer: { ...mixer },
      drumPatterns: drumPatterns.map((p) => ({
        ...p,
        customGrid: cloneCustomRollGrid(p.customGrid),
      })),
      selectedDrumPatternId,
      timeline: JSON.parse(JSON.stringify(timeline)) as SongTimelineItem[],
    };
    const nextList = [record, ...savedSongs];
    setSavedSongs(nextList);
    setActiveSongId(newId);
    saveSongsToStorage(nextList);
  };

  const handleLoadSong = (song: SavedSongRecord) => {
    getEngine().unlock();
    const clonedPatterns = song.drumPatterns.map((p) => ({
      ...p,
      customGrid: cloneCustomRollGrid(p.customGrid),
    }));
    const clonedTimeline = JSON.parse(JSON.stringify(song.timeline)) as SongTimelineItem[];

    setBpm(clampOmnichordBpm(song.bpm));
    bpmRef.current = clampOmnichordBpm(song.bpm);
    setFxMode(song.fxMode);
    setFxDrive(song.fxDrive);
    setFxTone(song.fxTone);
    setStrumInstrument(song.strumInstrument);
    strumInstrumentRef.current = song.strumInstrument;
    setKeyboardInstrument(song.keyboardInstrument);
    keyboardInstrumentRef.current = song.keyboardInstrument;
    setKeyboardOctave(song.keyboardOctave);
    setKeyboardFx({ ...song.keyboardFx });
    setMixer({ ...song.mixer });
    setDrumPatterns(clonedPatterns);
    drumPatternsRef.current = clonedPatterns;
    const targetDrumId = song.selectedDrumPatternId || clonedPatterns[0]?.id || 'drum-1';
    setSelectedDrumPatternId(targetDrumId);
    selectedDrumPatternIdRef.current = targetDrumId;
    setTimeline(clonedTimeline);
    timelineRef.current = clonedTimeline;
    setActiveSongId(song.id);

    if (songPlayingRef.current) {
      songStartStepRef.current = globalStepRef.current;
    }
  };

  const handleDeleteSavedSong = (songId: string) => {
    const nextList = savedSongs.filter((s) => s.id !== songId);
    setSavedSongs(nextList);
    saveSongsToStorage(nextList);
    if (activeSongId === songId) setActiveSongId(null);
  };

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
        aria-label="Omnichord Electronic Mini-Studio"
        data-testid="omnichord-dialog"
        data-sustaining={isSustaining ? 'true' : 'false'}
        data-hold={holdEnabled ? 'true' : 'false'}
        data-active-voices={activeVoiceCount}
        data-render-count={renderCountRef.current}
        data-drums-on={drumEnabled ? 'true' : 'false'}
        data-drum-pattern-id={selectedDrumPatternId}
        data-drum-genre={activeDrumPattern?.genre ?? 'synthpop_80s'}
        data-strum-instrument={strumInstrument}
        data-keyboard-instrument={keyboardInstrument}
        data-chords-playing={songPlaying ? 'true' : 'false'}
        data-seq-playing={songPlaying ? 'true' : 'false'}
        data-seq-active-index={activeSongHighlight?.blockUid ?? ''}
        className={`${
          isRiso ? 'riso-box' : 'riso-box rounded-2xl'
        } w-full max-w-6xl max-h-[96dvh] overflow-y-auto p-3 sm:p-4`}
      >
        {/* Header + Autonomous Audio Badge + Touch Ergonomic Switch */}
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
              OMNICHORD ELECTRONIC MINI-STUDIO · 10 TIMBRI · THEREMIN · MIXER CONSOLE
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

        {/* Row 1: HOLD + STOP + Active Chord + Shared Chord/Strum WaveShaper FX */}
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
                FX Strum:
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

              <button
                type="button"
                data-testid="reset-strum-fx"
                title="Ripristina FX Strum predefinito"
                onClick={handleResetStrumFx}
                className={`px-2 py-0.5 text-[10px] font-extrabold cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isRiso
                    ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818] hover:bg-white'
                    : 'rounded-md border border-black/15 bg-white/85 text-[#1E242E] hover:bg-white'
                }`}
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>Default</span>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Multiple & Duplicable Drum Patterns + 4 Genres + ROLL 16-Step Editor */}
        <div
          data-testid="omnichord-drum-section"
          className={`mt-2 px-2.5 py-2 flex flex-col gap-2 ${
            isRiso
              ? 'border-2 border-[#181818] bg-[#FAF7F0] dark:bg-[#1E2333]'
              : 'rounded-xl bg-[#1E242E]/[0.05] dark:bg-white/10 border border-black/10'
          }`}
        >
          {/* Drum Pattern Slots Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-black/10 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 flex items-center gap-1 mr-0.5">
                <Drum className="h-3.5 w-3.5" />
                Pattern Batteria:
              </span>

              {drumPatterns.map((pat) => {
                const active = pat.id === selectedDrumPatternId;
                const songPlayingThis =
                  songPlaying && activeSongHighlight?.resolvedDrumPatternId === pat.id;
                return (
                  <div key={pat.id} className="inline-flex items-center">
                    <button
                      type="button"
                      data-testid={`drum-slot-${pat.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        selectedDrumPatternIdRef.current = pat.id;
                        setSelectedDrumPatternId(pat.id);
                      }}
                      className={`px-2 py-0.5 text-[11px] font-extrabold cursor-pointer flex items-center gap-1 ${
                        isRiso
                          ? `border border-[#181818] ${
                              active
                                ? 'bg-[#FFB511] text-[#181818] shadow-[1px_1px_0_#181818]'
                                : 'bg-[#EFE9DA] text-[#181818]'
                            }`
                          : `rounded-md border ${
                              active
                                ? 'bg-[#FFB511] text-[#1E242E] border-transparent shadow-sm'
                                : 'bg-white text-[#1E242E] border-black/15'
                            }`
                      } ${songPlayingThis ? 'ring-2 ring-[#FF48B0]' : ''}`}
                    >
                      <span>{pat.name}</span>
                    </button>
                    {drumPatterns.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Elimina ${pat.name}`}
                        onClick={() => handleDeleteDrumPattern(pat.id)}
                        className="ml-0.5 px-1 text-[10px] font-extrabold opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                data-testid="omnichord-drum-duplicate"
                disabled={drumPatterns.length >= MAX_DRUM_PATTERNS}
                onClick={handleDuplicateActiveDrumPattern}
                className={`px-2 py-0.5 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                  isRiso
                    ? 'border border-[#181818] bg-[#2E8B78] text-[#FAF7F0]'
                    : 'rounded-md bg-[#2E8B78] text-white'
                }`}
              >
                <Copy className="h-2.5 w-2.5" />
                <span>Duplica Pattern</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-extrabold">
              <label className="flex items-center gap-1.5">
                <span className="opacity-75">Vol</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(mixer.drum * 100)}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value) / 100;
                    setMixer((prev) => ({ ...prev, drum: nextVal }));
                  }}
                  aria-label="Volume Batteria"
                  data-testid="omnichord-drum-volume"
                  className="w-16 sm:w-20 accent-[#2E8B78] cursor-pointer"
                />
                <span className="w-7 text-right tabular-nums text-[10px] opacity-80">
                  {Math.round(mixer.drum * 100)}%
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

              <button
                type="button"
                data-testid="reset-drum-settings"
                title="Ripristina Volume e BPM batteria predefiniti"
                onClick={handleResetDrumSettings}
                className={`px-2 py-0.5 text-[10px] font-extrabold cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  isRiso
                    ? 'border border-[#181818] bg-[#EFE9DA] text-[#181818] hover:bg-white'
                    : 'rounded-md border border-black/15 bg-white/85 text-[#1E242E] hover:bg-white'
                }`}
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>Default</span>
              </button>
            </div>
          </div>

          {/* Active Pattern Genre & Independent Synced Drum Play/Stop */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="omnichord-drum-toggle"
              aria-pressed={drumEnabled}
              onClick={handleToggleDrums}
              title="Avvia o ferma la Batteria sempre sincronizzata con gli Accordi"
              className={`px-2.5 py-1 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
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
                  backgroundColor: drumEnabled || songPlaying ? '#FFB511' : 'rgba(0,0,0,0.22)',
                }}
              />
              {drumEnabled ? (
                <Square className="h-2.5 w-2.5 fill-current" />
              ) : (
                <Play className="h-2.5 w-2.5 fill-current" />
              )}
              <span>{drumEnabled ? 'Stop Drum' : 'Play Drum'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Genere pattern batteria">
              {DRUM_GENRE_PATTERNS.map((g) => {
                const active = activeDrumPattern?.genre === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    data-testid={`omnichord-drum-genre-${g.id}`}
                    aria-pressed={active}
                    onClick={() => handleSelectDrumGenreForActiveSlot(g.id)}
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
                aria-pressed={activeDrumPattern?.genre === 'custom_roll'}
                onClick={() => handleSelectDrumGenreForActiveSlot('custom_roll')}
                className={`px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                  isRiso
                    ? `border-2 border-[#181818] ${
                        activeDrumPattern?.genre === 'custom_roll'
                          ? 'bg-[#FF48B0] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                          : 'bg-[#FFB511] text-[#181818] hover:bg-[#FFC73B]'
                      }`
                    : `rounded-lg border ${
                        activeDrumPattern?.genre === 'custom_roll'
                          ? 'bg-[#E85D4A] text-white border-transparent shadow-sm'
                          : 'bg-[#FFB511]/85 text-[#1E242E] border-black/15 hover:bg-[#FFB511]'
                      }`
                }`}
              >
                ROLL (Custom)
              </button>
            </div>
          </div>

          {/* 16-Step ROLL Editor for Active Pattern Slot */}
          {activeDrumPattern?.genre === 'custom_roll' && (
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
                  ROLL · {activeDrumPattern.name} (16 step × 4 tracce · {bpm} BPM)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="omnichord-roll-starter"
                    onClick={() => handleResetActiveRollGrid(true)}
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
                    onClick={() => handleResetActiveRollGrid(false)}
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

              <div className="space-y-1">
                <div className="grid grid-cols-[42px_repeat(16,minmax(0,1fr))] sm:grid-cols-[66px_repeat(16,minmax(0,1fr))] gap-0.5 sm:gap-1 items-center">
                  <div className="text-[8px] sm:text-[9px] font-extrabold uppercase opacity-60">
                    Step
                  </div>
                  {Array.from({ length: 16 }, (_, s) => (
                    <span
                      key={s}
                      ref={(node) => {
                        rollStepDotRefs.current[s] = node;
                      }}
                      className={`text-center text-[8px] sm:text-[9px] font-extrabold tabular-nums py-0.5 transition-transform ${
                        isRiso ? '' : 'rounded-sm'
                      } ${s % 4 === 0 ? 'opacity-95 underline' : 'opacity-60'}`}
                    >
                      {s + 1}
                    </span>
                  ))}
                </div>

                {CUSTOM_ROLL_TRACKS.map((track) => {
                  const row = activeDrumPattern.customGrid[track.id];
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
                            className={`h-7 cursor-pointer select-none transition-transform active:scale-95 ${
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
          )}
        </div>

        {/* Row 3: Unified Song Sequencer (Single Blocks + Loop Groups + Drum Switching + Drag & Drop) */}
        <SongSequencerSection
          themeStyle={themeStyle}
          chordBank={chordBank}
          chordById={chordById}
          timeline={timeline}
          drumPatterns={drumPatterns}
          chordPlaying={songPlaying}
          drumPlaying={drumEnabled}
          activeHighlight={activeSongHighlight}
          draftChordId={draftChordId}
          draftDuration={draftDuration}
          onChangeDraftChordId={setDraftChordId}
          onChangeDraftDuration={setDraftDuration}
          onToggleChordsPlay={handleToggleChordsOnly}
          onToggleFullSongPlay={handleToggleFullSong}
          onApplyPreset={handleApplyPreset}
          onClearTimeline={() => {
            timelineRef.current = [];
            setTimeline([]);
          }}
          onAddRootBlock={handleAddRootBlock}
          onAddLoopGroup={handleAddLoopGroup}
          onAddBlockToLoopGroup={handleAddBlockToLoopGroup}
          onRemoveRootItem={(uid) =>
            updateTimeline((prev) => prev.filter((it) => it.uid !== uid))
          }
          onRemoveBlockFromGroup={(groupUid, blockUid) =>
            updateTimeline((prev) =>
              prev.map((it) =>
                it.kind === 'loop' && it.uid === groupUid
                  ? { ...it, blocks: it.blocks.filter((b) => b.uid !== blockUid) }
                  : it
              )
            )
          }
          onDuplicateRootItem={(uid) =>
            updateTimeline((prev) => duplicateSongTimelineItem(prev, uid, () => nextUid('dup')))
          }
          onDuplicateGroupBlock={(groupUid, blockUid) =>
            updateTimeline((prev) =>
              duplicateBlockInLoopGroup(prev, groupUid, blockUid, () => nextUid('dup'))
            )
          }
          onChangeBlockChord={(groupUid, blockUid, nextChordId) =>
            updateTimeline((prev) =>
              prev.map((it) => {
                if (groupUid === null && it.kind === 'block' && it.uid === blockUid) {
                  return { ...it, chordId: nextChordId };
                }
                if (it.kind === 'loop' && it.uid === groupUid) {
                  return {
                    ...it,
                    blocks: it.blocks.map((b) =>
                      b.uid === blockUid ? { ...b, chordId: nextChordId } : b
                    ),
                  };
                }
                return it;
              })
            )
          }
          onCycleBlockDuration={(groupUid, blockUid) =>
            updateTimeline((prev) =>
              prev.map((it) => {
                if (groupUid === null && it.kind === 'block' && it.uid === blockUid) {
                  return { ...it, duration: cycleChordDuration(it.duration) };
                }
                if (it.kind === 'loop' && it.uid === groupUid) {
                  return {
                    ...it,
                    blocks: it.blocks.map((b) =>
                      b.uid === blockUid ? { ...b, duration: cycleChordDuration(b.duration) } : b
                    ),
                  };
                }
                return it;
              })
            )
          }
          onChangeItemDrumPattern={(groupUid, itemUid, drumPatternId) =>
            updateTimeline((prev) =>
              prev.map((it) => {
                if (groupUid === null && it.uid === itemUid) {
                  return { ...it, drumPatternId };
                }
                if (it.kind === 'loop' && it.uid === groupUid) {
                  return {
                    ...it,
                    blocks: it.blocks.map((b) =>
                      b.uid === itemUid ? { ...b, drumPatternId } : b
                    ),
                  };
                }
                return it;
              })
            )
          }
          onChangeLoopRepeatCount={(groupUid, repeatCount) =>
            updateTimeline((prev) =>
              prev.map((it) =>
                it.kind === 'loop' && it.uid === groupUid ? { ...it, repeatCount } : it
              )
            )
          }
          onMoveRootItem={(uid, delta) =>
            updateTimeline((prev) => moveRootTimelineItemByDelta(prev, uid, delta))
          }
          onMoveGroupBlock={(groupUid, blockUid, delta) =>
            updateTimeline((prev) => moveBlockInsideGroupByDelta(prev, groupUid, blockUid, delta))
          }
          onDropReorderRoot={(srcUid, targetUid) =>
            updateTimeline((prev) => reorderRootTimelineItems(prev, srcUid, targetUid))
          }
          onDropMoveBlock={(blockUid, fromGroupUid, targetGroupUid, targetUid) =>
            updateTimeline((prev) =>
              moveBlockAcrossTimeline(prev, blockUid, fromGroupUid, targetGroupUid, targetUid)
            )
          }
        />

        {/* Row 4: 36 Chords + 14-String Strumplate (10 Instruments!) */}
        <div
          data-testid="omnichord-instrument-body"
          data-layout={layoutMode}
          className={
            layoutMode === 'two_hands'
              ? 'mt-2.5 grid grid-cols-1 md:grid-cols-[2fr_1.15fr] gap-2.5 items-stretch'
              : 'mt-2.5 flex flex-col gap-2.5'
          }
        >
          {/* 36 Chords Matrix */}
          <div
            className={`p-2.5 sm:p-3 ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#222638]'
                : 'rounded-2xl bg-black/5 dark:bg-white/5 border border-black/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-75 mb-1.5">
              <span>
                1. 36 Accordi Reali ({songPlaying ? 'In loop canzone' : holdEnabled ? 'Hold Attivo' : 'Premi e tieni'})
              </span>
              <span className="text-[10px] opacity-80">Timbro FX: {activePreset.label}</span>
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

          {/* 14-String Strumplate + 10 Shared Instruments (6 Classic + 4 Electronic) */}
          <div
            className={`p-2.5 sm:p-3 flex flex-col justify-between ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#181818] text-[#FAF7F0]'
                : 'rounded-2xl bg-[#1E242E] text-white shadow-inner'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wider mb-1.5">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#FFB511]" />
                2. Strumplate (14 corde)
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[#FFB511]">{selectedChord.name}</span>
                <button
                  type="button"
                  data-testid="reset-strum-instrument"
                  title="Ripristina timbro Arpa Omnichord predefinito"
                  onClick={handleResetStrumInstrument}
                  className={`px-1.5 py-0.5 text-[10px] font-extrabold normal-case cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isRiso
                      ? 'border border-[#FAF7F0]/45 bg-[#2A2A2A] text-[#FAF7F0] hover:bg-[#383838]'
                      : 'rounded bg-white/10 text-white/90 hover:bg-white/20'
                  }`}
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>Default</span>
                </button>
              </div>
            </div>

            {/* 10 Shared Instruments Selector for Strumplate */}
            <div
              role="group"
              aria-label="Strumento note Strumplate"
              data-testid="omnichord-instrument-selector"
              className="grid grid-cols-5 gap-1 mb-2"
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
                    className={`px-1 py-1 text-[9px] sm:text-[10px] font-extrabold truncate cursor-pointer transition-colors ${
                      isRiso
                        ? `border ${
                            active
                              ? 'border-[#FFB511] bg-[#FFB511] text-[#181818]'
                              : inst.group === 'electronic'
                                ? 'border-[#FF48B0]/55 bg-[#2A2036] text-[#FAF7F0] hover:bg-[#3A2B4C]'
                                : 'border-[#FAF7F0]/35 bg-[#2A2A2A] text-[#FAF7F0] hover:bg-[#383838]'
                          }`
                        : `rounded-md ${
                            active
                              ? 'bg-[#FFB511] text-[#1E242E] shadow-sm'
                              : inst.group === 'electronic'
                                ? 'bg-[#FF48B0]/20 text-white/95 hover:bg-[#FF48B0]/35'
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
                  // ignore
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
                  : 'flex flex-col justify-between gap-0.5 h-52 w-full cursor-ns-resize'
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
          </div>
        </div>

        {/* Row 5: Interactive Theremin Simulator (XY Pad + Antennas + Luminous Trail + Chord Snap) */}
        <div className="mt-2.5">
          <ThereminPad
            themeStyle={themeStyle}
            selectedChord={selectedChord}
            getEngine={getEngine}
          />
        </div>

        {/* Row 6: 2-Octave Chromatic Melodic Keyboard (24 keys + 10 shared instruments + Dedicated Keyboard FX) */}
        <PianoStudioSection
          themeStyle={themeStyle}
          octaveShift={keyboardOctave}
          onChangeOctaveShift={(shift) => {
            engineRef.current?.stopAllKeyboardNotes();
            setKeyboardOctave(shift);
          }}
          keyboardInstrument={keyboardInstrument}
          onSelectInstrument={(inst) => {
            keyboardInstrumentRef.current = inst;
            setKeyboardInstrument(inst);
            getEngine().unlock();
          }}
          keyboardFx={keyboardFx}
          onChangeKeyboardFx={setKeyboardFx}
          onResetKeyboard={handleResetKeyboard}
          keyElRefs={keyElRefs}
          onPressKey={pressPianoKey}
          onReleaseKey={releasePianoKey}
        />

        {/* Row 7: Analog Studio Console Mixer (7 Vertical Faders) + Song Archive & 2 Ready Demo Songs */}
        <StudioMixerPanel
          themeStyle={themeStyle}
          mixer={mixer}
          onChangeMixer={setMixer}
          onResetMixer={handleResetMixer}
          savedSongs={savedSongs}
          activeSongId={activeSongId}
          onSaveSong={handleSaveSong}
          onLoadSong={handleLoadSong}
          onDeleteSavedSong={handleDeleteSavedSong}
        />
      </div>
    </div>
  );
};
