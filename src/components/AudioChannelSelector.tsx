import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import {
  AUDIO_CHANNELS,
  AUDIO_STREAM_TITLE,
  AudioChannelId,
  getAudioChannelById,
} from '../world/audioChannels';
import { ThemeStyle } from '../types/config';

export interface AudioChannelSelectorProps {
  activeChannel: AudioChannelId;
  onSelectChannel: (channelId: AudioChannelId) => void;
  variant: 'desktop' | 'mobile' | 'rail';
  themeStyle: ThemeStyle;
  radioError?: boolean;
}

interface MenuCoords {
  top: number;
  left: number;
  maxHeight: number;
}

const MENU_WIDTH = 228;
const VIEWPORT_MARGIN = 10;

export const AudioChannelSelector: React.FC<AudioChannelSelectorProps> = ({
  activeChannel,
  onSelectChannel,
  variant,
  themeStyle,
  radioError = false,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords>({
    top: 56,
    left: 16,
    maxHeight: 360,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const current = getAudioChannelById(activeChannel);
  const isRiso = themeStyle === 'riso';
  const isActive = current.kind !== 'mute';

  const updateMenuPosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left: number;
    let top: number;

    if (variant === 'rail') {
      left = Math.max(VIEWPORT_MARGIN, rect.left - MENU_WIDTH - 8);
      top = Math.max(VIEWPORT_MARGIN, rect.top);
    } else {
      left = rect.right - MENU_WIDTH;
      top = rect.bottom + 6;
    }

    if (left + MENU_WIDTH > vw - VIEWPORT_MARGIN) {
      left = vw - MENU_WIDTH - VIEWPORT_MARGIN;
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    const availableBelow = vh - top - VIEWPORT_MARGIN;
    const estimatedHeight = 320;
    if (availableBelow < Math.min(240, estimatedHeight) && rect.top > availableBelow) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - estimatedHeight - 6);
    }

    const maxHeight = Math.max(160, vh - top - VIEWPORT_MARGIN);
    setCoords({ top, left, maxHeight });
  }, [variant]);

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, updateMenuPosition]);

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

    const handleReposition = () => updateMenuPosition();

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updateMenuPosition]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    setOpen((prev) => !prev);
  };

  const handleChoose = (channelId: AudioChannelId) => {
    onSelectChannel(channelId);
    setOpen(false);
    triggerRef.current?.blur();
  };

  const activeTriggerClass =
    current.kind === 'ambient'
      ? isRiso
        ? '!bg-[#4DB870] !text-[#181818]'
        : '!bg-[#2E8B78] !text-[#FAF7F0]'
      : current.kind === 'radio'
        ? isRiso
          ? '!bg-[#FF48B0] !text-[#FAF7F0]'
          : '!bg-[#E85D4A] !text-[#FAF7F0]'
        : '';

  const buttonClasses =
    variant === 'desktop'
      ? `riso-btn px-2.5 py-1.5 text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 ${activeTriggerClass}`
      : variant === 'mobile'
        ? `riso-btn px-1.5 py-1 text-[10px] font-extrabold flex items-center gap-0.5 whitespace-nowrap shrink-0 ${activeTriggerClass}`
        : `riso-btn w-11 py-0.5 px-0.5 flex flex-col items-center justify-center gap-0 text-[7.5px] font-extrabold leading-tight ${activeTriggerClass}`;

  const menu = open ? (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Selettore canali audio"
      title={AUDIO_STREAM_TITLE}
      data-testid="audio-channel-menu"
      className="riso-box fixed z-[120] overflow-y-auto p-1.5 select-none"
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${MENU_WIDTH}px`,
        maxHeight: `${coords.maxHeight}px`,
        fontFamily: "'PP Mori', 'Manrope', sans-serif",
      }}
    >
      <div className="flex items-center justify-between px-1.5 pb-1 mb-1 border-b border-current/15">
        <span className="text-[10px] font-black uppercase tracking-[0.09em] opacity-80">
          Canali Audio
        </span>
        {isActive && (
          <span className="text-[9px] font-extrabold uppercase tracking-wider opacity-75">
            {current.kind === 'radio' ? (radioError ? 'Errore rete' : 'Radio 35%') : 'Synth On'}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-0.5">
        {AUDIO_CHANNELS.map((channel) => {
          const selected = channel.id === activeChannel;
          const isSpecial = channel.kind !== 'radio';
          const selectedClass = selected
            ? channel.kind === 'mute'
              ? isRiso
                ? 'bg-[#EFECE4] text-[#181818] border border-[#181818] dark:bg-[#2A2F42] dark:text-[#FAF7F0] dark:border-[#FAF7F0]'
                : 'bg-[#1E242E]/10 text-[#1E242E] ring-1 ring-[#1E242E]/25 dark:bg-[#FAF7F0]/15 dark:text-[#FAF7F0] dark:ring-[#FAF7F0]/25'
              : channel.kind === 'ambient'
                ? isRiso
                  ? 'bg-[#4DB870] text-[#181818]'
                  : 'bg-[#2E8B78] text-[#FAF7F0]'
                : isRiso
                  ? 'bg-[#FF48B0] text-[#FAF7F0]'
                  : 'bg-[#E85D4A] text-[#FAF7F0]'
            : 'hover:bg-current/10';

          return (
            <React.Fragment key={channel.id}>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                data-testid={`audio-channel-${channel.id}`}
                onClick={() => handleChoose(channel.id)}
                className={`w-full px-2 py-1.5 text-left text-xs font-extrabold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isRiso ? '' : 'rounded-lg'
                } ${selectedClass}`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <span aria-hidden="true" className="w-4 text-center text-[13px] leading-none shrink-0">
                    {channel.icon}
                  </span>
                  <span className="truncate">{channel.label}</span>
                </span>
                {channel.provider ? (
                  <span className="text-[9px] font-semibold opacity-70 truncate shrink-0">
                    {channel.provider}
                  </span>
                ) : selected ? (
                  <span aria-hidden="true" className="text-[10px] font-black shrink-0">
                    ●
                  </span>
                ) : null}
              </button>
              {isSpecial && channel.id === 'ambient' && (
                <div className="my-0.5 border-b border-current/15" aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </div>

      <p
        className="mt-1.5 pt-1 border-t border-current/15 px-1.5 text-[9px] leading-snug font-medium opacity-60"
        title={AUDIO_STREAM_TITLE}
      >
        {AUDIO_STREAM_TITLE}
      </p>
    </div>
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid="btn-toggle-audio"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Audio: ${current.label} — scegli canale`}
        title={AUDIO_STREAM_TITLE}
        onClick={handleToggle}
        className={buttonClasses}
      >
        <span aria-hidden="true" className={variant === 'rail' ? 'text-[10px] leading-none' : 'text-[11px] leading-none'}>
          {current.icon}
        </span>
        {variant === 'desktop' && (
          <>
            <span>{current.label}</span>
            <ChevronDown
              className={`h-3 w-3 opacity-75 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </>
        )}
        {variant === 'mobile' && (
          <span className="max-w-[52px] truncate">{current.kind === 'mute' ? 'Audio' : current.label}</span>
        )}
        {variant === 'rail' && (
          <span className="max-w-[40px] truncate">{current.kind === 'mute' ? 'Muto' : current.label}</span>
        )}
      </button>
      {typeof document !== 'undefined' && menu ? createPortal(menu, document.body) : null}
    </>
  );
};
