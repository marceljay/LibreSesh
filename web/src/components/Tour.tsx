import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { PrimaryButton, SecondaryButton } from './ui';

/** One coach-mark: `target` is a `data-tour` id somewhere in the page. */
export interface TourStep {
  target: string;
  title: string;
  body: string;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

const selectorFor = (id: string): string => `[data-tour="${id}"]`;

/**
 * The target for a step, or `null` when there is nothing to point at. A
 * control the role does not get is not rendered at all; one the viewport does
 * not get — the organiser's Arrange button below `sm`, folded into the
 * + Session menu there — is rendered and `display: none`, and a coach-mark on
 * that would sit over an empty corner of the page.
 */
const find = (id: string): HTMLElement | null => {
  const el = document.querySelector<HTMLElement>(selectorFor(id));
  if (!el || window.getComputedStyle(el).display === 'none') return null;
  return el;
};

/** Space between the target's edge and the edge of the hole around it. */
const HOLE_PAD = 4;

interface Hole {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
}

/**
 * The hole to cut for a target: its box grown by `HOLE_PAD`, with corners that
 * follow the target's own — a pill-shaped button gets a pill-shaped hole. The
 * radius is capped at half the shorter side, which is where CSS stops too
 * (`rounded-full` computes to a radius far larger than the box).
 */
const holeFor = (rect: DOMRect, cornerRadius: string): Hole => {
  const width = rect.width + HOLE_PAD * 2;
  const height = rect.height + HOLE_PAD * 2;
  const value = parseFloat(cornerRadius) || 0;
  const own = cornerRadius.trim().endsWith('%')
    ? (Math.min(rect.width, rect.height) * value) / 100
    : value;
  return {
    left: rect.left - HOLE_PAD,
    top: rect.top - HOLE_PAD,
    width,
    height,
    radius: Math.min(own + HOLE_PAD, Math.min(width, height) / 2),
  };
};

interface Placement {
  top: number;
  left: number;
  width: number;
}

export function Tour({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  // Freeze the step list to those actually on screen now, so a role-conditional
  // control that isn't rendered never becomes a dead step.
  const [resolved] = useState(() => steps.filter((s) => find(s.target)));
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [hole, setHole] = useState<Hole | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);

  // Nothing is remembered about having taken it: the tour is asked for now, so
  // the next press of "?" should give you the same tour again.
  const finish = useCallback(() => {
    onClose();
  }, [onClose]);

  /** Nearest step in `dir` from `from` whose target is currently in the DOM. */
  const resolveFrom = useCallback(
    (from: number, dir: 1 | -1): number => {
      for (let i = from; i >= 0 && i < resolved.length; i += dir) {
        if (find(resolved[i].target)) return i;
      }
      return -1;
    },
    [resolved],
  );

  const next = useCallback(() => {
    const n = resolveFrom(index + 1, 1);
    if (n === -1) finish();
    else setIndex(n);
  }, [resolveFrom, index, finish]);

  const back = useCallback(() => {
    const p = resolveFrom(index - 1, -1);
    if (p !== -1) setIndex(p);
  }, [resolveFrom, index]);

  // Return focus to whatever was focused when the tour opened.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus?.();
  }, []);

  // Bring the current target into view, measure it, and keep the measurement
  // fresh while the page scrolls or resizes underneath.
  useEffect(() => {
    const step = resolved[index];
    if (!step) {
      finish();
      return;
    }
    const el = find(step.target);
    if (!el) {
      const n = resolveFrom(index + 1, 1);
      if (n === -1) finish();
      else setIndex(n);
      return;
    }
    el.scrollIntoView({ block: 'center', inline: 'nearest' });

    // Measured every frame, not on scroll and resize alone: the target also
    // moves when the page lays out again with no event to say so — the
    // schedule's header unfolds over 700ms as the tour opens — and a hole cut
    // from a stale box sits over nothing. State only changes when the box does.
    let last = '';
    let focused = false;
    let raf = 0;
    const measure = () => {
      raf = requestAnimationFrame(measure);
      const node = find(step.target);
      if (!node) {
        const n = resolveFrom(index + 1, 1);
        if (n === -1) finish();
        else setIndex(n);
        return;
      }
      const box = node.getBoundingClientRect();
      const corner = window.getComputedStyle(node).borderTopLeftRadius;
      const key = `${box.left},${box.top},${box.width},${box.height},${corner}`;
      if (key !== last) {
        last = key;
        setRect(box);
        setHole(holeFor(box, corner));
      }
      if (!focused) {
        focused = true;
        cardRef.current?.focus();
      }
    };
    raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [index, resolved, finish, resolveFrom]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finish();
        return;
      }
      const onButton = e.target instanceof HTMLButtonElement;
      if (e.key === 'ArrowRight' || (e.key === 'Enter' && !onButton)) {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, next, back]);

  // Place the card below the target, or above when it would overflow, and clamp
  // it inside the viewport. On a narrow screen it spans the width with a margin.
  useLayoutEffect(() => {
    if (!rect) return;
    const margin = 12;
    const gap = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const narrow = vw < 420;
    const width = narrow ? vw - margin * 2 : Math.min(320, vw - margin * 2);
    const height = cardRef.current?.offsetHeight ?? 200;
    const below = rect.bottom + gap;
    const top = below + height <= vh - margin ? below : Math.max(margin, rect.top - gap - height);
    const left = narrow
      ? margin
      : clamp(rect.left + rect.width / 2 - width / 2, margin, vw - width - margin);
    setPlacement({ top, left, width });
  }, [rect]);

  const step = resolved[index];
  if (!step) return null;
  const isLast = resolveFrom(index + 1, 1) === -1;

  return (
    <div className="pointer-events-none fixed inset-0 z-[70]">
      {hole && (
        <>
          {/* Four invisible panels around the target swallow clicks on the
              rest of the page, so the target itself stays live. They carry no
              colour: four tinted rectangles can only cut a square hole, and
              their edges show as seams where they meet on a fractional pixel. */}
          <div
            className="pointer-events-auto absolute"
            style={{ left: 0, top: 0, width: '100%', height: Math.max(0, hole.top) }}
          />
          <div
            className="pointer-events-auto absolute"
            style={{ left: 0, top: hole.top + hole.height, width: '100%', bottom: 0 }}
          />
          <div
            className="pointer-events-auto absolute"
            style={{ left: 0, top: hole.top, width: Math.max(0, hole.left), height: hole.height }}
          />
          <div
            className="pointer-events-auto absolute"
            style={{ left: hole.left + hole.width, top: hole.top, right: 0, height: hole.height }}
          />
          {/* The dimming is one element: a hole the shape of the target, whose
              spread shadow covers everything else. The inner 2px is the ring. */}
          <div
            className="pointer-events-none absolute text-stone-900/50 dark:text-black/70"
            style={{
              ...hole,
              borderRadius: hole.radius,
              boxShadow: '0 0 0 2px #fff, 0 0 0 200vmax currentColor',
            }}
          />
        </>
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="pointer-events-auto fixed rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-4 shadow-lg outline-hidden"
        style={
          placement
            ? { top: placement.top, left: placement.left, width: placement.width }
            : { top: 0, left: 0, opacity: 0 }
        }
      >
        <button
          type="button"
          onClick={finish}
          aria-label="Close tour"
          title="Close tour"
          className="absolute end-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-500 dark:text-stone-400 hover:bg-stone-100 hover:text-stone-800 dark:hover:bg-stone-800 dark:hover:text-stone-200"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <div id={titleId} className="pe-7 text-sm font-semibold text-stone-900 dark:text-stone-100">
          {step.title}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
          {step.body}
        </p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-stone-400 dark:text-stone-500">
            Step {index + 1} of {resolved.length}
          </span>
          <div className="flex items-center gap-2">
            {index > 0 && <SecondaryButton onClick={back}>Back</SecondaryButton>}
            <PrimaryButton onClick={next}>{isLast ? 'Done' : 'Next'}</PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}
