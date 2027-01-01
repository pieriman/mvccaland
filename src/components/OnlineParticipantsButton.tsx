import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Users } from 'lucide-react';
import { MultiplayerStatus, PresencePlayerMeta } from '../types/multiplayer';
import { ThemeStyle } from '../types/config';
import { normalizeShirtColor } from '../utils/shirtPalette';

export interface OnlineParticipantsButtonProps {
  status: MultiplayerStatus;
  onlineCount: number;
  participants: PresencePlayerMeta[];
  selfId: string;
  themeStyle: ThemeStyle;
  variant: 'desktop' | 'mobile' | 'rail';
  onEditNickname?: () => void;
}

interface PopoverCoords {
  top: number;
  left: number;
  maxHeight: number;
}

const POPOVER_WIDTH = 236;
const VIEWPORT_MARGIN = 10;

export const OnlineParticipantsButton: React.FC<OnlineParticipantsButtonProps> = ({
  status,
  onlineCount,
  participants,
  selfId,
  themeStyle,
  variant,
  onEditNickname,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 52,
    left: 16,
    maxHeight: 280,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isRiso = themeStyle === 'riso';

  const displayCount = Math.max(onlineCount, participants.length, 1);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left =
      variant === 'desktop' ? rect.right - POPOVER_WIDTH : rect.left;
    let top = rect.bottom + 6;

    if (left + POPOVER_WIDTH > vw - VIEWPORT_MARGIN) {
      left = vw - POPOVER_WIDTH - VIEWPORT_MARGIN;
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    const availableBelow = vh - top - VIEWPORT_MARGIN;
    if (availableBelow < 180 && rect.top > availableBelow) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - 220 - 6);
    }

    const maxHeight = Math.max(140, Math.min(320, vh - top - VIEWPORT_MARGIN));
    setCoords({ top, left, maxHeight });
  }, [variant]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, participants.length]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        (target && triggerRef.current?.contains(target)) ||
        (target && menuRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    setOpen((prev) => !prev);
  };

  const statusLabel =
    status === 'online'
      ? `${displayCount} Online`
      : status === 'connecting'
        ? 'Connessione...'
        : 'Modalità Offline';

  const triggerClass =
    variant === 'desktop'
      ? 'riso-btn px-2.5 py-1.5 text-[11px] font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'mobile'
        ? 'riso-btn px-1.5 py-1 text-[10px] font-extrabold flex items-center gap-0.5 whitespace-nowrap shrink-0 tabular-nums cursor-pointer'
        : 'riso-btn px-2 py-0.5 text-[10px] font-extrabold flex items-center gap-0.5 whitespace-nowrap shrink-0 tabular-nums cursor-pointer';

  const popover = open ? (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Partecipanti online"
      data-testid="online-participants-menu"
      className="riso-box fixed z-[125] flex flex-col overflow-hidden p-2 select-none"
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${POPOVER_WIDTH}px`,
        maxHeight: `${coords.maxHeight}px`,
        fontFamily: "'PP Mori', 'Manrope', sans-serif",
      }}
    >
      <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-current/15">
        <span className="text-[10px] font-black uppercase tracking-[0.08em] opacity-85">
          Partecipanti ({participants.length})
        </span>
        <span className="text-[9px] font-extrabold uppercase tracking-wider opacity-70">
          {status === 'online' ? '🟢 Online' : status === 'connecting' ? '⏳ Conn.' : 'Locale'}
        </span>
      </div>

      <ul className="flex flex-col gap-1 overflow-y-auto pr-0.5">
        {participants.map((player) => {
          const isSelf = player.id === selfId;
          const swatch = normalizeShirtColor(player.shirtColor);
          const zoneLabel = player.zone === 'museum' ? 'Museo' : 'Isola';
          return (
            <li
              key={player.id}
              data-testid="participant-item"
              className={`flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-extrabold ${
                isSelf
                  ? isRiso
                    ? 'bg-[#FFB511]/35 border border-[#181818]'
                    : 'bg-[#E85D4A]/14 rounded-lg'
                  : isRiso
                    ? 'bg-current/5'
                    : 'bg-current/5 rounded-lg'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="inline-block w-2.5 h-2.5 border border-[#181818] shrink-0"
                  style={{ backgroundColor: swatch }}
                />
                <span className="truncate">
                  {player.nickname}
                  {isSelf ? (
                    <span className="ml-1 text-[9px] font-black uppercase opacity-65">
                      (Tu)
                    </span>
                  ) : null}
                </span>
              </span>
              <span className="text-[9px] font-bold uppercase tracking-wide opacity-60 shrink-0">
                {zoneLabel}
              </span>
            </li>
          );
        })}
      </ul>

      {onEditNickname && (
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onEditNickname();
          }}
          className={`mt-2 w-full cursor-pointer border-t border-current/15 pt-1.5 text-left text-[10px] font-extrabold uppercase tracking-wide opacity-80 hover:opacity-100 flex items-center justify-between px-1 ${
            isRiso ? '' : 'rounded-md'
          }`}
        >
          <span>Cambia nickname</span>
          <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid="mp-status-badge"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${statusLabel} — vedi nomi dei partecipanti`}
        title="Tocca per vedere chi è online"
        onClick={handleToggle}
        className={triggerClass}
      >
        {variant === 'desktop' ? (
          status === 'online' ? (
            <>
              <span aria-hidden="true">🟢</span>
              <span className="tabular-nums">{displayCount} Online</span>
            </>
          ) : status === 'connecting' ? (
            <>
              <Users className="h-3.5 w-3.5 text-[#FFB511]" />
              <span>Connessione...</span>
            </>
          ) : (
            <>
              <Users className="h-3.5 w-3.5 opacity-60" />
              <span>Modalità Offline</span>
            </>
          )
        ) : status === 'online' ? (
          <>
            <span aria-hidden="true">🟢</span>
            <span>{displayCount}</span>
          </>
        ) : (
          <>
            <Users className="h-3 w-3 opacity-70" />
            <span>{displayCount}</span>
          </>
        )}
      </button>
      {typeof document !== 'undefined' && popover ? createPortal(popover, document.body) : null}
    </>
  );
};
