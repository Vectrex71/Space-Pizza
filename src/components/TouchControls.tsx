import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from './ControlIcons';
import type { InputState } from '../game/types';

interface TouchControlsProps {
  inputRef: React.MutableRefObject<InputState>;
  liftSpool: number;
  onUnlockAudio: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  inputRef,
  liftSpool,
  onUnlockAudio,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const activeStickPointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [liftPressed, setLiftPressed] = useState(false);
  const [downPressed, setDownPressed] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    setKnob({ x: dx, y: dy });

    const normX = dx / maxR;
    const normY = -dy / maxR; // Up = forward (+1)
    inputRef.current.analogTurn = Math.abs(normX) < 0.12 ? 0 : normX;
    inputRef.current.analogForward = Math.abs(normY) < 0.12 ? 0 : normY;
  };

  const resetStick = () => {
    activeStickPointer.current = null;
    setKnob({ x: 0, y: 0 });
    inputRef.current.analogTurn = 0;
    inputRef.current.analogForward = 0;
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex items-end justify-between px-4 sm:px-8">
      {/* Left Thumb: Analog Flight & Steering Stick */}
      <div className="pointer-events-auto flex flex-col items-center gap-1.5">
        <div
          ref={stickRef}
          onPointerDown={(e) => {
            onUnlockAudio();
            e.currentTarget.setPointerCapture(e.pointerId);
            activeStickPointer.current = e.pointerId;
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activeStickPointer.current !== e.pointerId) return;
            updateStick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (activeStickPointer.current !== e.pointerId) return;
            resetStick();
          }}
          onPointerCancel={resetStick}
          className="relative h-32 w-32 rounded-full border border-slate-500/40 bg-[#0b101d]/85 touch-none flex items-center justify-center"
          aria-label="Steuerung Vorwärts, Rückwärts und Drehen"
        >
          {/* Crosshair marks */}
          <div className="pointer-events-none absolute inset-4 rounded-full border border-dashed border-slate-600/45" />
          <span className="pointer-events-none absolute top-1.5 text-[10px] font-semibold text-slate-400">
            VOR
          </span>
          <span className="pointer-events-none absolute bottom-1.5 text-[10px] font-semibold text-slate-400">
            BREMS
          </span>
          <span className="pointer-events-none absolute left-2 text-[10px] font-semibold text-slate-400">
            L
          </span>
          <span className="pointer-events-none absolute right-2 text-[10px] font-semibold text-slate-400">
            R
          </span>

          {/* Movable thumbstick knob */}
          <div
            style={{
              transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            }}
            className="h-12 w-12 rounded-full border-2 border-amber-400/90 bg-amber-500/25 transition-transform duration-75"
          />
        </div>
      </div>

      {/* Right Thumb: Anti-Gravity Thrust (SCHUB) & Down Thruster */}
      <div className="pointer-events-auto flex items-end gap-3">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onUnlockAudio();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDownPressed(true);
            inputRef.current.down = true;
          }}
          onPointerUp={() => {
            setDownPressed(false);
            inputRef.current.down = false;
          }}
          onPointerCancel={() => {
            setDownPressed(false);
            inputRef.current.down = false;
          }}
          className={`flex h-12 min-w-[78px] items-center justify-center gap-1 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
            downPressed
              ? 'border-sky-400 bg-sky-900/80 text-white'
              : 'border-slate-600/60 bg-[#0b101d]/85 text-slate-300'
          }`}
        >
          <ArrowDown />
          <span>Sinken</span>
        </button>

        {/* Main Vertical Anti-Gravity Lift Button */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onUnlockAudio();
            e.currentTarget.setPointerCapture(e.pointerId);
            setLiftPressed(true);
            inputRef.current.lift = true;
          }}
          onPointerUp={() => {
            setLiftPressed(false);
            inputRef.current.lift = false;
          }}
          onPointerCancel={() => {
            setLiftPressed(false);
            inputRef.current.lift = false;
          }}
          className={`relative flex h-28 w-24 flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border-2 touch-none transition-colors ${
            liftPressed
              ? 'border-amber-300 bg-amber-500/35 text-white'
              : 'border-amber-500/70 bg-[#0b101d]/90 text-amber-200'
          }`}
          aria-label="Vertikal-Schub gegen Gravitation"
        >
          {/* Live residual spool fill bar */}
          <div
            style={{ transform: `scaleY(${Math.min(1, liftSpool)})` }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-full origin-bottom bg-amber-500/25 transition-transform duration-75"
          />
          <ArrowUp />
          <span className="font-display relative z-10 text-sm font-bold tracking-wide">
            SCHUB
          </span>
          <span className="font-mono-tabular relative z-10 text-[10px] text-amber-200/85">
            {Math.round(liftSpool * 100)}%
          </span>
        </button>
      </div>
    </div>
  );
};
