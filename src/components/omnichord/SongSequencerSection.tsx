import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  ListMusic,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
} from 'lucide-react';
import { ThemeStyle } from '../../types/config';
import { ChordQuality, OmnichordChordDef } from '../../games/omnichordChords';
import {
  CHORD_DURATION_OPTIONS,
  CHORD_SEQUENCE_PRESETS,
  ChordStepDuration,
  DRUM_INHERIT_ID,
  DRUM_PAUSE_ID,
  DrumPatternSlot,
  SongLoopGroup,
  SongSingleItem,
  SongTimelineItem,
} from '../../games/omnichordSequencer';

interface DragPayload {
  kind: 'root_item' | 'group_block';
  itemUid: string;
  fromGroupUid: string | null;
}

interface ActiveSongHighlight {
  rootItemUid: string;
  blockUid: string;
  groupUid: string | null;
  repeatIndex: number;
  repeatCount: number;
  beatInBlock: number;
  resolvedDrumPatternId: string;
}

interface Props {
  themeStyle: ThemeStyle;
  chordBank: OmnichordChordDef[];
  chordById: Map<string, OmnichordChordDef>;
  timeline: SongTimelineItem[];
  drumPatterns: DrumPatternSlot[];
  chordPlaying: boolean;
  drumPlaying: boolean;
  activeHighlight: ActiveSongHighlight | null;
  draftChordId: string;
  draftDuration: ChordStepDuration;
  onChangeDraftChordId: (id: string) => void;
  onChangeDraftDuration: (dur: ChordStepDuration) => void;
  onToggleChordsPlay: () => void;
  onToggleFullSongPlay: () => void;
  onApplyPreset: (presetId: string) => void;
  onClearTimeline: () => void;
  onAddRootBlock: () => void;
  onAddLoopGroup: () => void;
  onAddBlockToLoopGroup: (groupUid: string) => void;
  onRemoveRootItem: (uid: string) => void;
  onRemoveBlockFromGroup: (groupUid: string, blockUid: string) => void;
  onDuplicateRootItem: (uid: string) => void;
  onDuplicateGroupBlock: (groupUid: string, blockUid: string) => void;
  onChangeBlockChord: (groupUid: string | null, blockUid: string, nextChordId: string) => void;
  onCycleBlockDuration: (groupUid: string | null, blockUid: string) => void;
  onChangeItemDrumPattern: (
    groupUid: string | null,
    itemUid: string,
    drumPatternId: string
  ) => void;
  onChangeLoopRepeatCount: (groupUid: string, repeatCount: number) => void;
  onMoveRootItem: (uid: string, delta: -1 | 1) => void;
  onMoveGroupBlock: (groupUid: string, blockUid: string, delta: -1 | 1) => void;
  onDropReorderRoot: (sourceUid: string, targetUid: string) => void;
  onDropMoveBlock: (
    blockUid: string,
    fromGroupUid: string | null,
    targetGroupUid: string | null,
    targetUid?: string | null
  ) => void;
}

const QUALITY_ROWS: { quality: ChordQuality; label: string }[] = [
  { quality: 'major', label: 'Major' },
  { quality: 'minor', label: 'Minor' },
  { quality: '7th', label: '7th' },
];

export const SongSequencerSection: React.FC<Props> = ({
  themeStyle,
  chordBank,
  chordById,
  timeline,
  drumPatterns,
  chordPlaying,
  drumPlaying,
  activeHighlight,
  draftChordId,
  draftDuration,
  onChangeDraftChordId,
  onChangeDraftDuration,
  onToggleChordsPlay,
  onToggleFullSongPlay,
  onApplyPreset,
  onClearTimeline,
  onAddRootBlock,
  onAddLoopGroup,
  onAddBlockToLoopGroup,
  onRemoveRootItem,
  onRemoveBlockFromGroup,
  onDuplicateRootItem,
  onDuplicateGroupBlock,
  onChangeBlockChord,
  onCycleBlockDuration,
  onChangeItemDrumPattern,
  onChangeLoopRepeatCount,
  onMoveRootItem,
  onMoveGroupBlock,
  onDropReorderRoot,
  onDropMoveBlock,
}) => {
  const isRiso = themeStyle === 'riso';
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);

  const renderDrumSelect = (
    value: string,
    ariaLabel: string,
    testId: string,
    onChange: (nextVal: string) => void,
    darkSurface = false
  ) => (
    <select
      aria-label={ariaLabel}
      data-testid={testId}
      value={value || DRUM_INHERIT_ID}
      onChange={(e) => onChange(e.target.value)}
      className={`px-1.5 py-0.5 text-[10px] font-extrabold cursor-pointer outline-none max-w-[125px] ${
        darkSurface
          ? 'bg-black/30 text-white border border-white/25 rounded'
          : isRiso
            ? 'border border-[#181818] bg-[#FAF7F0] text-[#181818]'
            : 'rounded border border-black/15 bg-white text-[#1E242E]'
      }`}
    >
      <option value={DRUM_INHERIT_ID} className="text-[#181818] bg-white">
        Drum: Eredita
      </option>
      {drumPatterns.map((p) => (
        <option key={p.id} value={p.id} className="text-[#181818] bg-white">
          Drum: {p.name}
        </option>
      ))}
      <option value={DRUM_PAUSE_ID} className="text-[#181818] bg-white">
        Drum: Pausa (Mute)
      </option>
    </select>
  );

  const renderSingleBlockCard = (
    block: SongSingleItem,
    idx: number,
    totalCount: number,
    groupUid: string | null
  ) => {
    const chord = chordById.get(block.chordId) ?? chordBank[0];
    const isActive = chordPlaying && activeHighlight?.blockUid === block.uid;
    const beats = block.duration === '4/4' ? 4 : block.duration === '2/4' ? 2 : 1;
    const widthClass =
      block.duration === '4/4'
        ? 'min-w-[144px]'
        : block.duration === '2/4'
          ? 'min-w-[122px]'
          : 'min-w-[112px]';

    return (
      <div
        key={block.uid}
        draggable
        data-testid={groupUid ? `loop-block-${block.uid}` : `omnichord-seq-block-${idx}`}
        data-chord={block.chordId}
        data-duration={block.duration}
        data-active={isActive ? 'true' : 'false'}
        onDragStart={(e) => {
          e.stopPropagation();
          setDragPayload({
            kind: groupUid ? 'group_block' : 'root_item',
            itemUid: block.uid,
            fromGroupUid: groupUid,
          });
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!dragPayload) return;
          if (dragPayload.kind === 'root_item' && groupUid === null) {
            onDropReorderRoot(dragPayload.itemUid, block.uid);
          } else {
            onDropMoveBlock(
              dragPayload.itemUid,
              dragPayload.fromGroupUid,
              groupUid,
              block.uid
            );
          }
          setDragPayload(null);
        }}
        onDragEnd={() => setDragPayload(null)}
        className={`${widthClass} shrink-0 p-2 flex flex-col justify-between gap-1.5 text-white transition-transform ${
          isRiso
            ? `border-2 border-[#181818] ${
                isActive
                  ? 'ring-2 ring-[#FFB511] -translate-y-0.5 shadow-[2px_2px_0_#181818]'
                  : 'opacity-95'
              }`
            : `rounded-lg ${
                isActive ? 'ring-2 ring-[#FFB511] scale-[1.02] shadow-md' : 'opacity-95'
              }`
        }`}
        style={{ backgroundColor: chord.color }}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-0.5">
            <span
              title="Trascina per spostare"
              className="cursor-grab active:cursor-grabbing opacity-75 hover:opacity-100"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
            <select
              aria-label={`Accordo blocco ${idx + 1}`}
              value={block.chordId}
              onChange={(e) => onChangeBlockChord(groupUid, block.uid, e.target.value)}
              className="bg-black/25 text-white text-xs font-extrabold rounded px-1 py-0.5 cursor-pointer outline-none max-w-[56px]"
            >
              {chordBank.map((c) => (
                <option key={c.id} value={c.id} className="text-[#181818] bg-white">
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Sposta indietro"
              aria-label="Sposta indietro"
              disabled={idx === 0}
              onClick={() =>
                groupUid
                  ? onMoveGroupBlock(groupUid, block.uid, -1)
                  : onMoveRootItem(block.uid, -1)
              }
              className="p-0.5 rounded bg-black/20 hover:bg-black/40 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Sposta avanti"
              aria-label="Sposta avanti"
              disabled={idx >= totalCount - 1}
              onClick={() =>
                groupUid
                  ? onMoveGroupBlock(groupUid, block.uid, 1)
                  : onMoveRootItem(block.uid, 1)
              }
              className="p-0.5 rounded bg-black/20 hover:bg-black/40 disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Duplica blocco"
              aria-label={`Duplica blocco ${block.chordId}`}
              data-testid={`duplicate-block-${block.uid}`}
              onClick={() =>
                groupUid
                  ? onDuplicateGroupBlock(groupUid, block.uid)
                  : onDuplicateRootItem(block.uid)
              }
              className="p-0.5 rounded bg-black/20 hover:bg-black/40 cursor-pointer"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={`Rimuovi blocco ${block.chordId}`}
              onClick={() =>
                groupUid
                  ? onRemoveBlockFromGroup(groupUid, block.uid)
                  : onRemoveRootItem(block.uid)
              }
              className="text-white/85 hover:text-white text-xs font-extrabold leading-none px-1 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            title="Clicca per cambiare durata (4/4 → 2/4 → 1/4)"
            onClick={() => onCycleBlockDuration(groupUid, block.uid)}
            className="text-[10px] font-extrabold tabular-nums bg-black/25 hover:bg-black/40 px-1.5 py-0.5 rounded cursor-pointer"
          >
            {block.duration}
          </button>

          <div className="flex items-center gap-0.5" aria-hidden="true">
            {Array.from({ length: beats }, (_, bi) => (
              <span
                key={bi}
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isActive && activeHighlight?.beatInBlock === bi
                    ? 'bg-[#FFB511] scale-125'
                    : 'bg-white/45'
                }`}
              />
            ))}
          </div>
        </div>

        {renderDrumSelect(
          block.drumPatternId,
          `Pattern batteria blocco ${block.chordId}`,
          `block-drum-${block.uid}`,
          (val) => onChangeItemDrumPattern(groupUid, block.uid, val),
          true
        )}
      </div>
    );
  };

  const renderLoopGroupCard = (group: SongLoopGroup, rootIdx: number) => {
    const isGroupActive = chordPlaying && activeHighlight?.groupUid === group.uid;
    return (
      <div
        key={group.uid}
        draggable
        data-testid={`song-loop-group-${rootIdx}`}
        data-active={isGroupActive ? 'true' : 'false'}
        onDragStart={() => {
          setDragPayload({ kind: 'root_item', itemUid: group.uid, fromGroupUid: null });
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (!dragPayload) return;
          if (dragPayload.kind === 'root_item' && dragPayload.itemUid !== group.uid) {
            onDropReorderRoot(dragPayload.itemUid, group.uid);
          } else if (dragPayload.kind === 'group_block') {
            onDropMoveBlock(dragPayload.itemUid, dragPayload.fromGroupUid, group.uid, null);
          }
          setDragPayload(null);
        }}
        onDragEnd={() => setDragPayload(null)}
        className={`shrink-0 p-2 flex flex-col gap-1.5 transition-all ${
          isRiso
            ? `border-2 border-[#181818] bg-[#E8E1D1] dark:bg-[#1A2033] ${
                isGroupActive ? 'ring-2 ring-[#FF48B0] shadow-[3px_3px_0_#181818]' : ''
              }`
            : `rounded-xl border border-black/15 bg-black/[0.05] dark:bg-white/[0.06] ${
                isGroupActive ? 'ring-2 ring-[#FF48B0] shadow-md' : ''
              }`
        }`}
      >
        {/* Loop Group Header */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <span
              title="Trascina Gruppo Loop"
              className="cursor-grab active:cursor-grabbing opacity-70 hover:opacity-100"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
            <Repeat className="h-3.5 w-3.5 text-[#FF48B0]" />
            <span className="text-[11px] font-extrabold">{group.name}</span>

            <label className="flex items-center gap-0.5 text-[10px] font-extrabold ml-1">
              <span>×</span>
              <select
                aria-label={`Ripetizioni ${group.name}`}
                data-testid={`loop-repeat-${group.uid}`}
                value={group.repeatCount}
                onChange={(e) => onChangeLoopRepeatCount(group.uid, Number(e.target.value))}
                className={`px-1 py-0.5 text-[10px] font-extrabold tabular-nums cursor-pointer ${
                  isRiso
                    ? 'border border-[#181818] bg-[#FFB511] text-[#181818]'
                    : 'rounded bg-[#FFB511] text-[#1E242E]'
                }`}
              >
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            {isGroupActive && activeHighlight && (
              <span
                data-testid={`loop-rep-badge-${group.uid}`}
                className={`px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white ${
                  isRiso ? 'bg-[#FF48B0] border border-[#181818]' : 'rounded bg-[#FF48B0]'
                }`}
              >
                Rip. {activeHighlight.repeatIndex}/{activeHighlight.repeatCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {renderDrumSelect(
              group.drumPatternId,
              `Drum gruppo ${group.name}`,
              `loop-drum-${group.uid}`,
              (val) => onChangeItemDrumPattern(null, group.uid, val)
            )}

            <button
              type="button"
              title="Aggiungi blocco dentro al Loop"
              onClick={() => onAddBlockToLoopGroup(group.uid)}
              className={`px-1.5 py-0.5 text-[10px] font-extrabold cursor-pointer flex items-center gap-0.5 ${
                isRiso
                  ? 'border border-[#181818] bg-[#0078BF] text-[#FAF7F0]'
                  : 'rounded bg-[#2C6B9E] text-white'
              }`}
            >
              <Plus className="h-2.5 w-2.5" />
              <span>Accordo</span>
            </button>

            <button
              type="button"
              title="Sposta gruppo indietro"
              disabled={rootIdx === 0}
              onClick={() => onMoveRootItem(group.uid, -1)}
              className="p-0.5 border border-black/20 rounded bg-white/70 text-[#181818] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Sposta gruppo avanti"
              disabled={rootIdx >= timeline.length - 1}
              onClick={() => onMoveRootItem(group.uid, 1)}
              className="p-0.5 border border-black/20 rounded bg-white/70 text-[#181818] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-3 w-3" />
            </button>

            <button
              type="button"
              title="Duplica Gruppo Loop"
              data-testid={`duplicate-loop-${group.uid}`}
              onClick={() => onDuplicateRootItem(group.uid)}
              className="p-0.5 border border-black/20 rounded bg-white/70 hover:bg-white text-[#181818] cursor-pointer"
            >
              <Copy className="h-3 w-3" />
            </button>

            <button
              type="button"
              title="Elimina Gruppo Loop"
              onClick={() => onRemoveRootItem(group.uid)}
              className="px-1 py-0.5 text-[11px] font-extrabold text-[#E85D4A] hover:opacity-80 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        {/* Blocks inside Loop Group */}
        <div
          className={`flex items-stretch gap-1.5 p-1.5 min-h-[68px] ${
            isRiso
              ? 'border border-dashed border-[#181818]/45 bg-[#FAF7F0]/60 dark:bg-black/25'
              : 'rounded-lg border border-dashed border-black/20 bg-white/35 dark:bg-black/20'
          }`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!dragPayload) return;
            onDropMoveBlock(dragPayload.itemUid, dragPayload.fromGroupUid, group.uid, null);
            setDragPayload(null);
          }}
        >
          {group.blocks.length === 0 ? (
            <div className="text-[10px] font-bold opacity-65 flex items-center px-2">
              Trascina qui un blocco o premi + Accordo
            </div>
          ) : (
            group.blocks.map((blk, bi) =>
              renderSingleBlockCard(blk, bi, group.blocks.length, group.uid)
            )
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="omnichord-sequencer-section"
      className={`mt-2 p-2.5 ${
        isRiso
          ? 'border-2 border-[#181818] bg-[#F4EFE3] dark:bg-[#222638]'
          : 'rounded-xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10'
      }`}
    >
      {/* Top Controls: PLAY ACCORDI (sync) + PLAY TUTTO + Presets + Add Block / Loop Group */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 flex items-center gap-1">
            <ListMusic className="h-3.5 w-3.5" />
            Sequenziatore
          </span>

          <button
            type="button"
            data-testid="omnichord-chords-play"
            aria-pressed={chordPlaying}
            disabled={timeline.length === 0}
            onClick={onToggleChordsPlay}
            title="Avvia o ferma solo la sequenza Accordi in sincrono con la Batteria"
            className={`px-2.5 py-1 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${
              isRiso
                ? `border-2 border-[#181818] ${
                    chordPlaying
                      ? 'bg-[#0078BF] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                      : 'bg-[#FAF7F0] text-[#181818] shadow-[2px_2px_0_#181818]'
                  }`
                : `rounded-lg border ${
                    chordPlaying
                      ? 'bg-[#2C6B9E] text-white border-transparent shadow-sm'
                      : 'bg-white text-[#1E242E] border-black/15'
                  }`
            }`}
          >
            {chordPlaying ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>Stop Accordi</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>Play Accordi</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="omnichord-seq-play"
            aria-pressed={chordPlaying && drumPlaying}
            disabled={timeline.length === 0}
            onClick={onToggleFullSongPlay}
            title="Avvia o ferma insieme Accordi + Batteria sincronizzati"
            className={`px-2.5 py-1 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${
              isRiso
                ? `border-2 border-[#181818] ${
                    chordPlaying && drumPlaying
                      ? 'bg-[#FF48B0] text-[#FAF7F0] shadow-[2px_2px_0_#181818]'
                      : 'bg-[#FFB511] text-[#181818] shadow-[2px_2px_0_#181818]'
                  }`
                : `rounded-lg ${
                    chordPlaying && drumPlaying
                      ? 'bg-[#E85D4A] text-white shadow-sm'
                      : 'bg-[#FFB511] text-[#1E242E] shadow-sm'
                  }`
            }`}
          >
            {chordPlaying && drumPlaying ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>Stop Tutto</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>Play Tutto</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1">
            {CHORD_SEQUENCE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid={`omnichord-seq-preset-${p.id}`}
                onClick={() => onApplyPreset(p.id)}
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
              onClick={onClearTimeline}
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

        {/* Add Single Block OR New Loop Group */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Scegli accordo da aggiungere"
            data-testid="omnichord-seq-chord-select"
            value={draftChordId}
            onChange={(e) => onChangeDraftChordId(e.target.value)}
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

          <div className="flex items-center gap-0.5" role="group" aria-label="Durata blocchetto">
            {CHORD_DURATION_OPTIONS.map((opt) => {
              const active = draftDuration === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`omnichord-seq-dur-${opt.id.replace('/', '-')}`}
                  title={`${opt.label} (${opt.shortDesc})`}
                  onClick={() => onChangeDraftDuration(opt.id)}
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
            onClick={onAddRootBlock}
            className={`px-2 py-1 text-[11px] font-extrabold flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0 ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#0078BF] text-[#FAF7F0]'
                : 'rounded-lg bg-[#2C6B9E] text-white shadow-sm'
            }`}
          >
            <Plus className="h-3 w-3" />
            <span>Blocco</span>
          </button>

          <button
            type="button"
            data-testid="omnichord-add-loop-btn"
            onClick={onAddLoopGroup}
            className={`px-2 py-1 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              isRiso
                ? 'border-2 border-[#181818] bg-[#FF48B0] text-[#FAF7F0]'
                : 'rounded-lg bg-[#E85D4A] text-white shadow-sm'
            }`}
          >
            <Repeat className="h-3 w-3" />
            <span>+ Gruppo Loop</span>
          </button>
        </div>
      </div>

      {/* Unified Horizontal Song Timeline */}
      <div
        data-testid="omnichord-seq-timeline"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (dragPayload && dragPayload.fromGroupUid !== null) {
            // Dropped on empty root area -> extract block out of loop group to root!
            onDropMoveBlock(dragPayload.itemUid, dragPayload.fromGroupUid, null, null);
          }
          setDragPayload(null);
        }}
        className="mt-2 flex items-stretch gap-2 overflow-x-auto pb-1.5"
      >
        {timeline.length === 0 ? (
          <div className="text-[11px] font-bold opacity-65 py-2 px-1">
            Sequenza vuota: aggiungi un Blocco o un Gruppo Loop per comporre la canzone.
          </div>
        ) : (
          timeline.map((item, idx) =>
            item.kind === 'loop'
              ? renderLoopGroupCard(item, idx)
              : renderSingleBlockCard(item, idx, timeline.length, null)
          )
        )}
      </div>
    </div>
  );
};
