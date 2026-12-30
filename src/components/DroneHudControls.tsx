import React, { useRef } from 'react';
import { ThemeStyle } from '../types/config';

interface Props {
  themeStyle: ThemeStyle;
  onDroneInput: (climb: number, turn: number) => void;
  onExit: () => void;
}

export const DroneHudControls: React.FC<Props> = ({
  themeStyle,
  onDroneInput,
  onExit,
}) => {
  const isRiso = themeStyle === 'riso';
  const climbRef = useRef(0);
  const turnRef = useRef(0);

  const push = (nextClimb: number, nextTurn: number) => {
    climbRef.current = nextClimb;
    turnRef.current = nextTurn;
    onDroneInput(nextClimb, nextTurn);
  };

  const holdBtnProps = (
    kind: 'climb' | 'turn',
    value: number
  ): React.ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown: (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      if (kind === 'climb') push(value, turnRef.current);
      else push(climbRef.current, value);
    },
    onPointerUp: (e) => {
      e.stopPropagation();
      if (kind === 'climb') push(0, turnRef.current);
      else push(climbRef.current, 0);
    },
    onPointerCancel: () => {
      if (kind === 'climb') push(0, turnRef.current);
      else push(climbRef.current, 0);
    },
    onPointerLeave: (e) => {
      if (e.buttons === 0) {
        if (kind === 'climb') push(0, turnRef.current);
        else push(climbRef.current, 0);
      }
    },
  });

  return (
    <div
      data-testid="drone-hud-controls"
      className="fixed bottom-4 sm:bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex flex-col items-center gap-2 max-w-[96vw]"
    >
      <div
        className={`flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 ${
          isRiso
            ? 'riso-box'
            : 'rounded-2xl bg-[#FBF8F1]/95 dark:bg-[#1A1D2B]/95 border border-[#1E242E]/15 dark:border-white/20 shadow-lg'
        }`}
      >
        <span className="text-[11px] font-extrabold uppercase tracking-wide px-1 flex items-center gap-1 whitespace-nowrap">
          <span aria-hidden="true">🛸</span>
          <span>Drone</span>
        </span>

        <button
          type="button"
          data-testid="drone-btn-up"
          aria-label="Sali di quota"
          className="riso-btn touch-none select-none px-3 py-2 text-xs font-extrabold whitespace-nowrap"
          {...holdBtnProps('climb', 1)}
        >
          ▲ Sale
        </button>

        <button
          type="button"
          data-testid="drone-btn-down"
          aria-label="Scendi di quota"
          className="riso-btn touch-none select-none px-3 py-2 text-xs font-extrabold whitespace-nowrap"
          {...holdBtnProps('climb', -1)}
        >
          ▼ Scende
        </button>

        <button
          type="button"
          data-testid="drone-btn-rot-left"
          aria-label="Ruota a sinistra"
          className="riso-btn touch-none select-none px-3 py-2 text-xs font-extrabold whitespace-nowrap"
          {...holdBtnProps('turn', 1)}
        >
          ↺ Ruota SX
        </button>

        <button
          type="button"
          data-testid="drone-btn-rot-right"
          aria-label="Ruota a destra"
          className="riso-btn touch-none select-none px-3 py-2 text-xs font-extrabold whitespace-nowrap"
          {...holdBtnProps('turn', -1)}
        >
          ↻ Ruota DX
        </button>

        <button
          type="button"
          data-testid="drone-btn-exit"
          onClick={(e) => {
            e.currentTarget.blur();
            push(0, 0);
            onExit();
          }}
          className="riso-btn-pink px-3.5 py-2 text-xs font-extrabold whitespace-nowrap"
        >
          ✕ Esci dal Drone
        </button>
      </div>

      <p className="hidden sm:block text-[10px] font-bold px-2.5 py-0.5 rounded bg-black/55 text-[#FAF7F0] whitespace-nowrap">
        WASD / Frecce / Joypad per volare · Trascina lo schermo per orientare · Q/Z quota · ESC esci
      </p>
    </div>
  );
};
