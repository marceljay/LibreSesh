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
  /** Draw the mark in, once per browser session; `stacked` only. For the
   *  pages a visit starts on. Every later showing, and every other variant,
   *  is the finished mark. */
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

const DRAWN_KEY = 'libresesh:logo-drawn';

/** Whether the draw-in has yet to play in this session. Storage can be
 *  unavailable (private mode, a blocked third-party frame); then the logo
 *  stays still instead of drawing itself on every page. */
function drawPending(): boolean {
  try {
    return sessionStorage.getItem(DRAWN_KEY) === null;
  } catch {
    return false;
  }
}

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
 *  image loads and needs nothing from this component but the choice of file.
 *  The file itself shows the finished mark under reduced motion. */
export function Logo({ variant = 'stacked', className = '', animate = false }: LogoProps) {
  // Decided once per mount: a re-render must not swap the file under a
  // running animation. The flag is written in an effect so the initialiser
  // stays pure and StrictMode's second call reads the same answer.
  const [draw] = useState(() => animate && variant === 'stacked' && drawPending());
  useEffect(() => {
    if (!draw) return;
    try {
      sessionStorage.setItem(DRAWN_KEY, '1');
    } catch {
      // Nothing to record it in; drawPending() already answers false there.
    }
  }, [draw]);

  const [light, dark] = draw ? STACKED_ANIMATED : VARIANTS[variant];

  return (
    <>
      <img src={light} alt="LibreSesh" className={`${className} dark:hidden`} />
      <img src={dark} alt="LibreSesh" className={`hidden ${className} dark:block`} />
    </>
  );
}
