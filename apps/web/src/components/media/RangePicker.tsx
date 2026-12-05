import {
  msToFraction,
  withEnd,
  withStart,
  xToMs,
  type Selection,
} from '@everything/media/audio/cut-selection';
import { formatTimestamp } from '@everything/shared';
import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

import { Button } from '../ui';
import { TimeField } from './TimeField';

type Props = {
  durationMs: number;
  value: Selection;
  onChange: (value: Selection) => void;
  /** The preview player: dragging a handle scrubs it, "Play selection" plays the range. */
  mediaRef: RefObject<HTMLMediaElement | null>;
  /** Playback position, for the playhead. */
  currentMs: number;
  disabled?: boolean;
};

/**
 * Timeline range selection for trimming: drag the two handles (scrubs the preview), click
 * the track to seek, use arrow keys on a handle (Shift = 1 s), or type exact times.
 * Selection maths is shared with the app (`@everything/media/audio/cut-selection`).
 */
export function RangePicker({ durationMs, value, onChange, mediaRef, currentMs, disabled }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const stopAt = useRef<number | null>(null);

  const seek = (ms: number) => {
    const el = mediaRef.current;
    if (el) el.currentTime = ms / 1000;
  };

  const msAt = (clientX: number) => {
    const rect = track.current?.getBoundingClientRect();
    return rect ? xToMs(clientX - rect.left, rect.width, durationMs) : 0;
  };

  const setStart = (ms: number) => {
    const next = withStart(value, ms);
    onChange(next);
    seek(next.startMs);
  };
  const setEnd = (ms: number) => {
    const next = withEnd(value, ms, durationMs);
    onChange(next);
    seek(next.endMs);
  };

  const playSelection = () => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = value.startMs / 1000;
    stopAt.current = value.endMs;
    const onTime = () => {
      if (stopAt.current !== null && el.currentTime * 1000 >= stopAt.current) {
        el.pause();
        stopAt.current = null;
      }
      if (stopAt.current === null) el.removeEventListener('timeupdate', onTime);
    };
    el.addEventListener('timeupdate', onTime);
    void el.play();
  };

  const left = msToFraction(value.startMs, durationMs) * 100;
  const right = msToFraction(value.endMs, durationMs) * 100;
  const head = msToFraction(currentMs, durationMs) * 100;

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={track}
        className={`relative h-12 rounded-xl bg-zinc-200 select-none dark:bg-zinc-800 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
        onPointerDown={(e) => {
          if (!disabled) seek(msAt(e.clientX));
        }}
      >
        <div
          className="absolute inset-y-0 border-y-4 border-indigo-600 bg-indigo-500/25 dark:border-indigo-400"
          style={{ left: `${left}%`, width: `${right - left}%` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-zinc-900 dark:bg-white"
          style={{ left: `${head}%` }}
        />
        <Handle
          label="Start"
          valueMs={value.startMs}
          durationMs={durationMs}
          leftPct={left}
          disabled={disabled}
          onDrag={(x) => setStart(msAt(x))}
          onStep={(d) => setStart(value.startMs + d)}
        />
        <Handle
          label="End"
          valueMs={value.endMs}
          durationMs={durationMs}
          leftPct={right}
          disabled={disabled}
          onDrag={(x) => setEnd(msAt(x))}
          onStep={(d) => setEnd(value.endMs + d)}
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <TimeField label="Start" valueMs={value.startMs} onCommit={setStart} disabled={disabled} />
        <TimeField label="End" valueMs={value.endMs} onCommit={setEnd} disabled={disabled} />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => setStart(currentMs)}
          >
            Start here
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => setEnd(currentMs)}
          >
            End here
          </Button>
          <Button variant="ghost" size="sm" icon="play" disabled={disabled} onClick={playSelection}>
            Play selection
          </Button>
        </div>
      </div>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Selected {formatTimestamp(value.endMs - value.startMs)} of {formatTimestamp(durationMs)}
      </p>
    </div>
  );
}

type HandleProps = {
  label: string;
  valueMs: number;
  durationMs: number;
  leftPct: number;
  disabled?: boolean;
  /** Pointer moved while dragging, with its clientX. */
  onDrag: (clientX: number) => void;
  /** Arrow keys: ±100 ms, ±1 s with Shift. */
  onStep: (deltaMs: number) => void;
};

/** One draggable, keyboard-accessible end of the selection. */
function Handle({ label, valueMs, durationMs, leftPct, disabled, onDrag, onStep }: HandleProps) {
  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={durationMs}
      aria-valuenow={valueMs}
      aria-valuetext={formatTimestamp(valueMs)}
      aria-disabled={disabled || undefined}
      className="absolute top-0 bottom-0 z-10 w-4 -translate-x-1/2 cursor-ew-resize touch-none rounded-md bg-indigo-600 outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/40 dark:bg-indigo-400"
      style={{ left: `${leftPct}%` }}
      onPointerDown={(e: PointerEvent<HTMLElement>) => {
        if (disabled) return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus();
      }}
      onPointerMove={(e: PointerEvent<HTMLElement>) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onDrag(e.clientX);
      }}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
        const step = e.shiftKey ? 1000 : 100;
        const delta =
          e.key === 'ArrowRight' || e.key === 'ArrowUp'
            ? step
            : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
              ? -step
              : 0;
        if (!delta || disabled) return;
        e.preventDefault();
        onStep(delta);
      }}
    />
  );
}
