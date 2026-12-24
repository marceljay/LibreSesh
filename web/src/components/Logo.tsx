import { useEffect, useState } from 'react';
import logoOneline from '../assets/brand/logo-oneline.svg';
import logoOnelineReversed from '../assets/brand/logo-oneline-reversed.svg';
import logoStacked from '../assets/brand/logo.svg';
import logoStackedReversed from '../assets/brand/logo-reversed.svg';
import logoStackedAnimated from '../assets/brand/logo-animated.svg';
import logoStackedAnimatedReversed from '../assets/brand/logo-animated-reversed.svg';
import mark from '../assets/brand/mark.svg';
import markReversed from '../assets/brand/mark-reversed.svg';

export interface LogoProps {
  /** `stacked` carries the "open source scheduling" tagline beneath the
   *  wordmark; `oneline` is the wordmark alone, for a header that already has
   *  something else to say beside it; `mark` drops the wordmark too, leaving
   *  the braces and the calendar, for a phone header where the horizontal
   *  space belongs to the event name. */
  variant?: 'stacked' | 'oneline' | 'mark';
  /** Draw the mark in each time the page is shown, and again every minute
   *  while it stays open; `stacked` only. For the pages a visit starts on.
   *  Every other variant is the finished mark. */
  animate?: boolean;
  /** Size it by height — the SVGs carry their own aspect ratio. */
  className?: string;
}

const VARIANTS = {
  stacked: [logoStacked, logoStackedReversed],
  oneline: [logoOneline, logoOnelineReversed],
  mark: [mark, markReversed],
} as const;

const STACKED_ANIMATED = [logoStackedAnimated, logoStackedAnimatedReversed] as const;

/** How long the finished mark rests before it draws itself again. */
const REPLAY_MS = 60_000;

/** The brand mark. Each variant ships as two files rather than one tinted with
 *  `currentColor`, because the artwork is two colours, not one: dark mode
 *  lightens the braces, the plus and the wordmark and leaves the sage cells
 *  as they are. So the theme swaps the file. Only one is ever displayed, and
 *  `display: none` keeps the other out of the accessibility tree, so both may
 *  carry the same alt text.
 *
 *  Because the theme swap already spends this component's `display` classes,
 *  `className` must not carry responsive visibility of its own — a `sm:hidden`
 *  here would race `dark:block` in the cascade. Switch variants by breakpoint
 *  from a wrapper element instead.
 *
 *  The draw-in is a CSS animation inside the SVG file, so it starts when the
 *  image loads. To play it again the `src` gets a new fragment: the browser
 *  loads the file afresh from its cache and keeps the old picture up until
 *  the new one is ready, where a remounted `<img>` would be empty for a frame.
 *  The file itself shows the finished mark under reduced motion, so there the
 *  replay is skipped rather than reloading an image that does not move. */
export function Logo({ variant = 'stacked', className = '', animate = false }: LogoProps) {
  const draws = animate && variant === 'stacked';
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!draws) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      // A hidden tab would spend the animation unseen.
      if (!document.hidden) setRound((n) => n + 1);
    }, REPLAY_MS);
    return () => window.clearInterval(id);
  }, [draws]);

  const [light, dark] = draws ? STACKED_ANIMATED : VARIANTS[variant];
  const replay = draws && round > 0 ? `#${round}` : '';

  return (
    <>
      <img src={light + replay} alt="LibreSesh" className={`${className} dark:hidden`} />
      <img src={dark + replay} alt="LibreSesh" className={`hidden ${className} dark:block`} />
    </>
  );
}
