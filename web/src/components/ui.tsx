import {
  createContext,
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Role } from '@shared/types';
import {
  maxDigits,
  numberFieldMessage,
  parseNumberField,
  sanitizeNumberInput,
  type NumberFieldSpec,
} from '../lib/numberField';
import { Link, type LinkProps } from 'react-router-dom';
import { FieldInfo } from './FieldInfo';
import { ArrowLeftIcon, HideIcon, UnhideIcon } from './icons';

/*
 * Inline controls all stand 38px tall — `2.375rem` — so a field, a select and a
 * button on one line align by construction. It is written out as a literal at
 * each of the three places that need it (`ControlShell` below as `min-h-`, the
 * Select trigger in `ui/select.tsx` as `h-`) rather than shared as a constant,
 * because Tailwind scans source text: an interpolated `h-[${x}]` generates no
 * class at all. `tests/controlShell.test.ts` pins the three to each other.
 */

/**
 * Field focus. There is already a global focus ring in `index.css`
 * (`:focus-visible` → an offset ring on *everything* a keyboard reaches), and
 * that is the ring buttons, links and bare controls use — nothing here re-adds
 * one. A field needs its own handling for two reasons the global rule cannot
 * cover on its own:
 *
 * 1. A `ControlShell` wraps its `<input>`. The global ring lands on the inner
 *    input, drawing a ring *inside* the shell — the "ugly inner border". So the
 *    input opts out of the global ring (see `TextInput`) and the **shell** takes
 *    a ring instead, via `focus-within`, so it wraps the whole control.
 * 2. A field already has a 1px border, and an *offset* ring a gap away from that
 *    border reads as a second concentric line. So a focused field hides its own
 *    border and shows one flush ring in its place — a single, thicker line.
 *
 * `TextArea` and `select` are not wrapped, so the global ring lands on them
 * correctly; they only override it to flush (no offset) and hide their border,
 * matching the shell. Keep all three in step.
 */
const fieldFocusRing =
  'focus-within:border-transparent focus-within:ring-2 focus-within:ring-stone-500 dark:focus-within:ring-stone-400';

/**
 * The same treatment for a field that is **not** wrapped in a `ControlShell` —
 * `TextArea`, and the compact search boxes that are their own bordered element.
 * `focus-visible` rather than `focus-within` because the ring belongs to the
 * element itself, and `ring-offset-0` because the global rule in `index.css`
 * sets an offset that would otherwise leave a gap between this ring and the
 * border it is replacing: border, gap, ring — three lines for one field.
 *
 * Any bordered field the app draws by hand needs this. Without it the global
 * `:focus-visible` ring is *added to* the border rather than replacing it,
 * which is the "ugly focus border" in both of its directions.
 */
export const bareFieldFocusRing =
  'focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-stone-500 focus-visible:ring-offset-0 dark:focus-visible:ring-stone-400';

/**
 * Secondary text in a form — a hint under a field, an aside beside a control.
 *
 * The numbers, measured against the Tailwind v4 stone palette on the surfaces
 * these actually sit on (white, and stone-900 in dark):
 *
 * | colour    | on white | on stone-900 |
 * |-----------|----------|--------------|
 * | stone-400 |   2.59   |    6.76      |
 * | stone-500 |   4.81   |    3.64      |
 * | stone-600 |   7.64   |     —        |
 * | stone-300 |    —     |   11.75      |
 *
 * stone-500 light was the old value: it clears 4.5:1 by 0.31, which is a pass
 * on paper and thin grey text in a bright room. stone-600 is the same choice
 * the label already made. Dark stays stone-400 — comfortable at 6.76, and it
 * keeps the hint distinct from the label's stone-300.
 *
 * Exported because SessionModal wrote this pair by hand in five places; a
 * token is what stops the next hint being a shade of its own.
 */
export const hintClass = 'text-xs text-stone-600 dark:text-stone-400';

/**
 * What a field is filled with.
 *
 * Fields used to be `bg-white` on a `bg-white` panel, so the only thing saying
 * "you can type here" was a 1px border. Dark was worse than that: the field was
 * `stone-900` and so was the modal behind it — the same colour, exactly, with
 * the border doing all of the work in both themes.
 *
 * A step off the panel in each direction instead — stone-50 on white, stone-950
 * on stone-900 — so the box reads as a box before you look for its outline. It
 * is deliberately a small step (1.04:1 light, 1.13:1 dark): enough to see the
 * shape, not so much that a form of eight fields turns into a striped page.
 * Typed text keeps 16.8:1 on it and the border 4.61:1.
 *
 * A container that is itself stone-50 has to move (see `AdminPermissions`), or
 * the fill inside it disappears.
 */
export const fieldSurfaceClass = 'bg-stone-50 dark:bg-stone-950';

/**
 * What a `Field` tells the control inside it: the id its label points at, the
 * ids its hint and error carry (so the control can name them in
 * `aria-describedby`), and whether it is in an invalid state.
 *
 * This is the fix for the app's oldest, quietest bug: at 95 of 96 call sites a
 * `<label>` was not associated with its control at all — `Field` rendered the
 * label as a *sibling* of `children` and passed `htmlFor` on to nobody. So
 * clicking a label did nothing and a screen reader read the placeholder or
 * silence. Now `Field` owns the id and hands it down; a control that consumes
 * this context is wired up without the call site remembering to.
 */
interface FieldContextValue {
  id: string;
  describedBy?: string;
  invalid: boolean;
}
const FieldContext = createContext<FieldContextValue | null>(null);

/** For a control that lives inside a `Field` and wants its wiring. Null when a
 *  control is used bare, which is allowed — the control just gets no free id. */
export const useFieldContext = (): FieldContextValue | null => useContext(FieldContext);

/**
 * A labelled control. Deliberately carries **no** outer margin: spacing is the
 * parent's job via `FormStack`/`FormRow`/`FormGrid`. An earlier version owned a
 * `mb-3`, which forced every adjacent button to hardcode a matching `mb-3` to
 * line up — and that broke the moment a field grew a `hint` and got taller.
 *
 * It generates its own id when `htmlFor` is not given, associates the label
 * with it, and provides `FieldContext` so `TextInput` (and any future control)
 * picks up `id`, `aria-invalid` and `aria-describedby` on its own. Pass `error`
 * and the field goes invalid and renders the message under the control with
 * `role="alert"`, the id wired into `aria-describedby` automatically.
 */
export function Field({
  label,
  hint,
  info,
  error,
  htmlFor,
  action,
  children,
}: {
  label: string;
  /** The longer explanation, behind an ⓘ beside the label. For what does not
   *  fit the one line a hint gets: what the setting does and what changing it
   *  costs. */
  info?: ReactNode;
  /** Something small beside the label — an ⓘ, a "why?" — for a field whose
   *  name cannot carry the whole explanation and whose hint should not try.
   *  Absent, the label renders exactly as it always did. */
  action?: ReactNode;
  hint?: string;
  /** A sentence, present only when the field is wrong. Sets the invalid state
   *  and is announced; absent is a field that is simply not-yet-filled. */
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  const generated = useId();
  const id = htmlFor ?? generated;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error) }}>
      <div className="min-w-0">
        {action || info ? (
          <div className="mb-1 flex items-center gap-1">
            <label htmlFor={id} className="text-xs font-medium text-stone-600 dark:text-stone-300">
              {label}
            </label>
            {info && <FieldInfo label={`About ${label}`}>{info}</FieldInfo>}
            {action}
          </div>
        ) : (
          <label
            htmlFor={id}
            className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-300"
          >
            {label}
          </label>
        )}
        {children}
        {hint && (
          <p id={hintId} className={`mt-1 ${hintClass}`}>
            {hint}
          </p>
        )}
        {error && <FieldError id={errorId}>{error}</FieldError>}
      </div>
    </FieldContext.Provider>
  );
}

/** The message under a control, announced. A sibling of the hint rather than a
 *  toast, because a field's error belongs under the field it is about. `Field`
 *  renders it from its `error` prop; exported for the field-at-a-time editors
 *  that own their own error state. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
      {children}
    </p>
  );
}

/**
 * The bordered, focus-ringed box that **is** the field. Owns the border, the
 * height floor, the radius, the padding, the focus ring and the invalid state
 * — nothing else in the app may draw a field border.
 *
 * The point is an inversion. Until now the `<input>` was the field, so anything
 * that belongs *in* a field — a chosen tag, a unit like "days", a submit ↵ —
 * had to render as a sibling outside the border, which is why selected items
 * turned up outside the box that owns them. Here the box is the field and the
 * input is one child of it: `flex flex-wrap` so chips and adornments sit inside
 * the border and wrap, `min-h` rather than a fixed height so a shell holding
 * two rows of tags can grow, and a `:focus-within` ring so focus shows on the
 * box however many children it holds. Clicking empty space in the box focuses
 * the input, the way a native field does.
 *
 * The 38px control height is the floor here, matching the button primitives and
 * the Select trigger — see the note at the top of this file.
 */
export function ControlShell({
  invalid,
  disabled,
  className = '',
  children,
}: {
  /** Overrides the `Field`'s invalid state; usually left to the context. */
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ctx = useFieldContext();
  const isInvalid = invalid ?? ctx?.invalid ?? false;
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      onMouseDown={(e) => {
        // Only a click on the box's own padding, not on a child control: a tap
        // on a chip's remove button or the input itself must reach it.
        if (e.target !== ref.current) return;
        const field = ref.current?.querySelector<HTMLElement>(
          'input, textarea, select, [contenteditable="true"]',
        );
        if (field) {
          e.preventDefault();
          field.focus();
        }
      }}
      className={`flex min-h-[2.375rem] flex-wrap items-center gap-1.5 rounded-lg border ${fieldSurfaceClass} px-3 py-1.5 transition-colors ${fieldFocusRing} ${
        isInvalid ? 'border-red-500 dark:border-red-500' : 'border-stone-500 dark:border-stone-500'
      } ${disabled ? 'opacity-60' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * The bare text input that lives inside a `ControlShell`. No border, no
 * padding, no background of its own — the shell owns all of that. Reads
 * `FieldContext` for its `id`, `aria-invalid` and `aria-describedby`, so a
 * `Field` + `ControlShell` + `TextInput` is wired up with none of it written
 * at the call site.
 *
 * `text-base sm:text-sm`: 16px on a phone, because iOS Safari zooms the whole
 * viewport when a field below 16px takes focus and does not zoom back out —
 * every text field in the app has had that bug. 14px returns above `sm`, where
 * there is no such behaviour and the denser size reads better.
 *
 * `focus-visible:ring-0`: the input opts out of the global `:focus-visible` ring
 * (`index.css`). Without this it draws that ring *inside* the shell — the "ugly
 * inner border". Focus is shown on the shell instead (`ControlShell`'s
 * `focus-within` ring), so the whole field rings, not the input within it.
 */
export const TextInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className = '', ...props }, ref) {
    const ctx = useFieldContext();
    return (
      <input
        ref={ref}
        id={props.id ?? ctx?.id}
        aria-invalid={props['aria-invalid'] ?? (ctx?.invalid || undefined)}
        aria-describedby={props['aria-describedby'] ?? ctx?.describedBy}
        {...props}
        className={`min-w-0 flex-1 bg-transparent text-base text-stone-900 outline-hidden placeholder:text-stone-500 focus-visible:ring-0 focus-visible:ring-offset-0 disabled:cursor-not-allowed sm:text-sm dark:text-stone-100 dark:placeholder:text-stone-400 ${className}`}
      />
    );
  },
);

/**
 * The multi-line sibling of `TextInput`. Unlike `TextInput` it owns its own
 * border rather than living inside a `ControlShell`: a textarea never holds
 * chips or adornments, which is the whole reason `ControlShell` exists, so
 * wrapping one buys nothing and fights the flex layout. It still reads
 * `FieldContext` for `id`/`aria-invalid`/`aria-describedby` and carries the
 * same 16px-on-mobile fix, so a `Field` + `TextArea` is wired up with none of
 * it at the call site.
 *
 * Border and focus tokens are kept in step with `ControlShell` by hand; the
 * Phase 3 contrast pass changes both together (and the `border-stone-300` ban
 * lands only after it).
 */
export const TextArea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea({ className = '', ...props }, ref) {
  const ctx = useFieldContext();
  const invalid = props['aria-invalid'] ?? ctx?.invalid;
  return (
    <textarea
      ref={ref}
      id={props.id ?? ctx?.id}
      aria-invalid={invalid || undefined}
      aria-describedby={props['aria-describedby'] ?? ctx?.describedBy}
      {...props}
      className={`w-full rounded-lg border ${fieldSurfaceClass} px-3 py-2 text-base text-stone-900 outline-hidden transition-colors placeholder:text-stone-500 disabled:cursor-not-allowed sm:text-sm dark:text-stone-100 dark:placeholder:text-stone-400 ${bareFieldFocusRing} ${
        invalid ? 'border-red-500 dark:border-red-500' : 'border-stone-500 dark:border-stone-500'
      } ${className}`}
    />
  );
});

/** Trailing (or leading) content inside a `ControlShell` — a unit like "days",
 *  a submit ↵, an icon button. Sits inside the border, which is the whole
 *  reason `ControlShell` exists. */
export function ControlAdornment({ children }: { children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
      {children}
    </span>
  );
}

/**
 * A `TextInput` for a secret, with an eye beside it that shows the characters
 * — the thing every login has, and the one an event password most needs: it
 * is typed once, from a slide or a whisper, into a box that only shows dots.
 *
 * The eye follows the login convention rather than the icon's own gloss: an
 * open eye on the masked box (press to show), a struck one on the revealed
 * box (press to hide). It is a `type="button"`, so it never submits the form
 * it sits in, and it swallows its own mousedown so the caret stays in the box
 * and typing carries on after the press. Everything else — `name`,
 * `autoComplete`, `enterKeyHint`, `autoFocus` — passes straight through, so a
 * password manager sees the same field it did.
 */
export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>
>(function PasswordInput(props, ref) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <TextInput ref={ref} type={shown ? 'text' : 'password'} {...props} />
      <ControlAdornment>
        <button
          type="button"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShown((s) => !s)}
          disabled={props.disabled}
          className="-me-1 flex h-6 w-6 items-center justify-center rounded-md text-stone-500 hover:bg-stone-200 hover:text-stone-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-200"
        >
          {shown ? <UnhideIcon /> : <HideIcon />}
        </button>
      </ControlAdornment>
    </>
  );
});

/** Vertically stacked form controls, evenly spaced. */
export function FormStack({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`flex flex-col gap-3 ${className}`}>{children}</div>;
}

/**
 * Controls on one line, bottom-aligned so inputs and buttons share a baseline
 * regardless of label or hint height. This is what replaces the `mb-3` hack.
 */
/**
 * Controls side by side, wrapping when the viewport cannot hold them.
 *
 * `items-end` is what lines a control up with the button beside it: both stand
 * 38px, so bottom-aligning puts their tops together too, whatever labels sit
 * above them.
 *
 * **A `Field` with a `hint` must not be a direct child of a row that also holds
 * a button.** A `Field` is label + control + hint stacked, so its bottom edge is
 * the last line of the hint, not the box — `items-end` then drops the button a
 * hint's height below the control it belongs to. Put the button *inside* the
 * Field instead, in a `FormRow` of its own:
 *
 * ```tsx
 * <Field label="Expect someone" hint="…">
 *   <FormRow>
 *     <ControlShell className="min-w-40 flex-1"><TextInput … /></ControlShell>
 *     <PrimaryButton>Add person</PrimaryButton>
 *   </FormRow>
 * </Field>
 * ```
 *
 * The label then spans the whole row and the hint sits under both, which is
 * also what the hint means. `tests/controlShell.test.ts` enforces this.
 */
export function FormRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-end gap-2 ${className}`}>{children}</div>;
}

/**
 * Responsive grid of fields. `items-start`, not `items-end`: every child is a
 * `Field`, whose label is one line, so aligning the tops aligns the inputs and
 * lets a hint hang below its own field. Bottom-aligning instead lifted the
 * input of any field *without* a hint by the height of its neighbour's — which
 * is what knocked the room editor's Name and Capacity out of line.
 */
export function FormGrid({
  children,
  cols = 2,
  className = '',
}: {
  children: ReactNode;
  cols?: 2 | 3;
  className?: string;
}) {
  const at = cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  return <div className={`grid items-start gap-3 ${at} ${className}`}>{children}</div>;
}

/**
 * A real `<form>` for controls that are not in a dialog: an add-row on a
 * settings tab, the login page, an unlock box. `Modal` already renders one when it
 * is given `onSubmit`; this is the same contract for everything else.
 *
 * It replaces the hand-rolled `onKeyDown={(e) => e.key === 'Enter' && …}` that
 * every loose section had grown, each on some of its fields and not others —
 * so Enter submitted the room's name but not its capacity, and the login page's
 * password but not the phrase beside it. A form submits from any field in it,
 * and the primary button is `type="submit"` so a phone's keyboard labels the
 * key for it (`enterKeyHint`) and a screen reader calls it what it is.
 *
 * `noValidate` is load-bearing: a `required` or `pattern` on a field would
 * otherwise raise the browser's own bubble — unstyled, in the browser's
 * language, pointed at whichever field it chose — a beat before the app's
 * sentence arrives. Validation is the handler's job, and the handler renders
 * its verdict where the rest of the app does (see ARCHITECTURE §The component
 * layer, "where a failure goes").
 *
 * Carries no layout of its own. Put a `FormRow` or `FormStack` inside it, or
 * pass `className="contents"` to let a surrounding stack keep its spacing.
 */
export function InlineForm({
  onSubmit,
  className = '',
  children,
}: {
  onSubmit: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className={className}
    >
      {children}
    </form>
  );
}

/**
 * A field that holds a number. The only one — see `lib/numberField.ts` for why
 * `type="number"` is not it.
 *
 * Digits are all that can be typed or pasted, and the range is checked here
 * rather than by the server, so a value out of bounds says so under the field
 * while you are still looking at it. The parsed value is the caller's to read
 * back with `parseNumberField`; this renders the same verdict it would get.
 */
export function NumberField({
  label,
  hint,
  info,
  spec,
  value,
  onChange,
  suffix,
  className = 'w-24',
  autoFocus,
}: {
  label: string;
  hint?: string;
  info?: ReactNode;
  spec: NumberFieldSpec;
  value: string;
  onChange: (next: string) => void;
  /** Reads on from the field: "days · the rail is on for this event". */
  suffix?: ReactNode;
  className?: string;
  autoFocus?: boolean;
}) {
  const { error } = parseNumberField(value, spec);
  // A field you have not filled in yet is not a field you got wrong, so the
  // message waits until there is something in it to be wrong about.
  const shown = value.trim() === '' ? null : error;

  // The proof that the Phase 1 primitives carry a real field: no id, no aria
  // wiring and no bespoke error markup here any more — `Field` owns the id and
  // the message, `ControlShell` owns the border and the invalid state,
  // `TextInput` picks all of it up from context. The digits-only rule and
  // "empty is not yet wrong" are unchanged.
  //
  // The suffix stays *outside* the box, beside it, not in a `ControlAdornment`.
  // In this app the suffix is not a unit like "days" but a running sentence —
  // "days · the rail is on for this event" — and inside a `w-32` shell it would
  // wrap into a heap. `ControlAdornment` is for the short in-field kind (a ↵, a
  // real unit), which arrives with the inline-create control later.
  return (
    <Field
      label={label}
      hint={hint}
      info={info}
      error={shown ? numberFieldMessage(shown) : undefined}
    >
      <div className="flex items-center gap-2">
        <ControlShell className={className}>
          <TextInput
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(sanitizeNumberInput(e.target.value, spec))}
            maxLength={maxDigits(spec)}
            autoFocus={autoFocus}
          />
        </ControlShell>
        {suffix && <span className="text-xs text-stone-500 dark:text-stone-400">{suffix}</span>}
      </div>
    </Field>
  );
}

/** `userLabel` is the event's own word for the middle role, e.g. "attendee". */
/**
 * The colour each role wears, and the pill it wears it in.
 *
 * Split out from `RoleBadge` so the editable tag in the People list can be the
 * same object as the badge everywhere else. A role that is a plain select in
 * one place and a coloured pill in another reads as two different facts; an
 * organiser scanning the list should recognise "organiser" by colour before
 * they have read the word.
 */
export const roleTagColor: Record<Role, string> = {
  admin: 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900',
  speaker: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  user: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  viewer: 'bg-stone-200 text-stone-600 dark:bg-stone-700 dark:text-stone-300',
};

/** The pill itself, without the colour — shared with the "signed out" tag,
 *  which is not a role and so has no entry above. The `capitalize` that used
 *  to live here does not: "signed out" is a sentence about somebody, not a
 *  role's name, and "Signed Out" beside a lowercase "speaker" reads as a
 *  different kind of thing. Whoever renders a role word adds it. */
export const roleTagShape = 'rounded-full px-2 py-0.5 text-xs font-semibold';

/** What this event calls the role. `user` is the one an organiser may rename,
 *  which is why nothing hard-codes "attendee" but this. */
export const roleWord = (role: Role, userLabel?: string): string =>
  role === 'user' ? (userLabel ?? 'attendee') : role;

export function RoleBadge({ role, userLabel }: { role: Role; userLabel?: string }) {
  return (
    <span className={`${roleTagShape} ${roleTagColor[role]} capitalize`}>
      {roleWord(role, userLabel)}
    </span>
  );
}

/** A stored colour is free text (an organiser may type one), so anything that
 *  is not a hex literal must not reach `color-mix` — an invalid argument
 *  invalidates the whole declaration and takes the chip's shape with it. */
export const isHex = (value: string): boolean =>
  /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6,8})$/i.test(value.trim());

/**
 * A tag as it appears on the schedule: its colour as a pale wash and a
 * hue-carrying edge, with neutral ink.
 *
 * The palette is bright on purpose — Okabe–Ito, chosen so two tags stay
 * distinct to the common forms of colour blindness — but a *filled* chip
 * spends that brightness on a surface, and a session with four tags became
 * four saturated blocks shouting over the title they belong to. The hue is
 * what has to survive, not the saturation: it does, in the border and the
 * wash, and the same eight colours are still eight distinguishable things.
 *
 * Neutral ink rather than `readableInk`: the wash sits on the page's own
 * background, so the text is reading against that and not against the tag's
 * colour. That also means a colour someone typed in cannot produce an
 * unreadable chip, which was the whole reason `readableInk` had to exist for
 * the filled version.
 */
export function TagChip({ color, children }: { color: string; children: ReactNode }) {
  const tint = isHex(color)
    ? {
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
      }
    : undefined;
  return (
    <span
      style={tint}
      className="inline-flex items-center rounded-full border border-stone-300 px-2 py-0.5 text-xs font-medium text-stone-700 dark:border-stone-600 dark:text-stone-200"
    >
      {children}
    </span>
  );
}

/**
 * A session's format, beside its title. Not a chip: a format is what the
 * session *is*, where a tag is something it is about, and drawing both as
 * coloured pills in one row made them read as one list of interchangeable
 * labels. No fill at all, and the colour only as a rule down the leading
 * edge — enough to tell two formats apart, not enough to compete with the
 * title it is annotating.
 */
export function FormatLabel({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span
      style={isHex(color) ? { borderColor: color } : undefined}
      className="inline-flex items-center border-s-2 border-stone-400 ps-1.5 text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400"
    >
      {children}
    </span>
  );
}

export function Chip({
  active,
  onClick,
  children,
  dot,
  title,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  dot?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        active
          ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
          : 'border-stone-300 bg-white text-stone-600 hover:border-stone-400 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-300 dark:hover:border-stone-500'
      }`}
    >
      {dot && <span className="h-2 w-2 rounded-full" style={{ background: dot }} />}
      {children}
    </button>
  );
}

/** Exported for the same reason `secondaryButtonClass` is: the landing page's
 *  call to action is a router `<Link>`, which owns its own element.
 *
 *  Deliberately *not* `inline-flex`, which `secondaryButtonClass` does carry.
 *  A `<button>` centres its label by the UA's `text-align: center`; make it a
 *  flex container and the label becomes a flex item at `flex-start` instead,
 *  which silently left-aligns all eight full-width PrimaryButtons — the login page's
 *  "Enter schedule" among them. An `<a>` that wants the button's box adds
 *  `inline-flex items-center` itself, the way `SessionDetail` already adds
 *  `justify-center` to the one wide SecondaryButton. */
export const primaryButtonClass =
  'rounded-lg border border-transparent bg-stone-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-stone-700 disabled:opacity-40 ' +
  'dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300';

export function PrimaryButton({
  children,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={`${primaryButtonClass} ${className}`}>
      {children}
    </button>
  );
}

/** Exported so a download `<a>` can look like the button it stands in for. */
export const secondaryButtonClass =
  'inline-flex items-center rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 hover:border-stone-500 disabled:opacity-40 ' +
  'dark:border-stone-600 dark:bg-stone-900 dark:text-stone-200 dark:hover:border-stone-400';

export const SecondaryButton = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(function SecondaryButton({ children, className = '', ...rest }, ref) {
  return (
    <button ref={ref} type="button" {...rest} className={`${secondaryButtonClass} ${className}`}>
      {children}
    </button>
  );
});

/**
 * A button that becomes the field it stands for.
 *
 * Adding a track, a tag, a format or an expected person is something an
 * organiser does a handful of times and then never again, but each one used to
 * cost a labelled box, a hint and a button sitting open in the page forever,
 * asking to be filled in. Four of those in a column is most of what the admin
 * page looked like. Collapsed to a button, the page reads as the list of things
 * that exist, with one affordance for adding to it.
 *
 * The details are the whole difference between this and an annoying version of
 * it: opening puts the caret in the box, Escape cancels without saving and puts
 * focus back on the button that opened it, Enter saves and **stays open** with
 * the box cleared — because the moment you add one track you usually add three
 * — and a save that fails keeps what was typed rather than eating it.
 *
 * The open row is exactly the height of the collapsed button (both 38px, see
 * `FormRow`), so opening does not jog the rest of the section sideways or make
 * the button move out from under the pointer.
 *
 * `onSubmit` answers whether it saved. It never throws: these handlers report
 * failure as a toast, and the box needs to know only whether to clear.
 *
 * A save is announced — "Lightning talks added" — through a polite live
 * region, because the box stays open and clears: to a screen reader a cleared
 * box and a failed save look the same, and the new row appears somewhere
 * else on the page where nothing is reading. Failure is *not* announced here;
 * the toast that reports it already is, and would be read twice.
 */
export function InlineCreate({
  action,
  fieldLabel,
  submitLabel,
  onSubmit,
  hint,
  placeholder,
  maxLength,
  className = '',
  children,
}: {
  /** The collapsed button's label — "Add a track". */
  action: string;
  /** The box's accessible name once open. There is no visible label: the
   *  collapsed button already said what this is, and a label would make the
   *  open row taller than the button it replaced. */
  fieldLabel: string;
  /** The submit button's label — "Add track". */
  submitLabel: string;
  /** Saves, and answers whether it saved. */
  onSubmit: (value: string) => Promise<boolean>;
  /** Shown under the row while open. The reason a hint can afford to be long
   *  here: nobody reads it until they have asked for the form. */
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  className?: string;
  /** Anything else the form needs while open — the tag colour picker. Kept
   *  inside so it collapses with the field it belongs to. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [announced, setAnnounced] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLInputElement>(null);
  /** Set only when *this* closed the form, so focus goes back to the button
   *  the person pressed — and not on the first render, which never opened. */
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (open || !restoreFocus.current) return;
    restoreFocus.current = false;
    opener.current?.focus();
  }, [open]);

  const close = () => {
    restoreFocus.current = true;
    setValue('');
    setOpen(false);
  };

  const submit = async () => {
    const name = value.trim();
    if (!name || busy) return;
    setBusy(true);
    const saved = await onSubmit(name);
    setBusy(false);
    // Failure is already a toast; keeping the text means the fix is a word,
    // not typing the whole thing again.
    if (!saved) return;
    setAnnounced(`${name} added`);
    setValue('');
    box.current?.focus();
  };

  if (!open) {
    return (
      <SecondaryButton ref={opener} className={className} onClick={() => setOpen(true)}>
        + {action}
      </SecondaryButton>
    );
  }

  return (
    <InlineForm className={className} onSubmit={() => void submit()}>
      <FormRow>
        <ControlShell className="min-w-40 flex-1">
          <TextInput
            ref={box}
            autoFocus
            aria-label={fieldLabel}
            placeholder={placeholder}
            maxLength={maxLength}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                // Stopped here so a surrounding dialog does not also close:
                // Escape in this box means "not this after all", not "leave".
                e.stopPropagation();
                close();
              }
            }}
          />
        </ControlShell>
        <PrimaryButton type="submit" disabled={!value.trim() || busy}>
          {submitLabel}
        </PrimaryButton>
        <SecondaryButton onClick={close} disabled={busy}>
          Cancel
        </SecondaryButton>
      </FormRow>
      {hint && <p className={`mt-1 ${hintClass}`}>{hint}</p>}
      {children}
      {/* Rendered from the moment the row opens, empty: a live region only
          announces changes to a node that was already there. */}
      <p className="sr-only" aria-live="polite">
        {announced}
      </p>
    </InlineForm>
  );
}

/**
 * Destructive action. Previously these were red *underlined text links*, which
 * read as navigation rather than as a button and gave no hit target.
 */
export function DangerButton({
  children,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-lg border border-red-300 bg-white px-4 py-2.5 text-xs font-semibold text-red-600 hover:border-red-500 hover:bg-red-50 disabled:opacity-40 dark:border-red-900 dark:bg-stone-900 dark:text-red-400 dark:hover:border-red-700 dark:hover:bg-red-950/40 ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * A round "?" that reveals a note beside the control it explains. For the
 * handful of fields whose meaning is not in their name — where a hint under
 * the field would be permanent clutter for something you read once.
 */
export function HelpButton({
  open,
  onClick,
  label,
}: {
  open: boolean;
  onClick: () => void;
  /** Names what is being explained, e.g. "session types". */
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={`Explain ${label}`}
      // 24px, not 20: WCAG 2.2 SC 2.5.8 (Target Size, AA) wants a 24×24 CSS px
      // target unless the spacing exception applies, and this sits in a row of
      // chips with a 6px gap, which is not the 24px offset the exception needs.
      // Phase 0 finding 5; the glyph stays 11px so the circle reads as a note,
      // not a button.
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold leading-none ${
        open
          ? 'border-stone-500 bg-stone-500 text-white dark:border-stone-400 dark:bg-stone-400 dark:text-stone-900'
          : 'border-stone-300 text-stone-500 hover:border-stone-500 hover:text-stone-700 dark:border-stone-600 dark:text-stone-400 dark:hover:border-stone-400 dark:hover:text-stone-200'
      }`}
    >
      ?
    </button>
  );
}

/**
 * The note a {@link HelpButton} reveals, which scrolls itself into view as it
 * opens. The field being explained is usually the last one in a tall dialog, so
 * the text arrived entirely below the fold: you pressed "?" and, from where you
 * were sitting, nothing happened. `block: 'nearest'` scrolls the least it can
 * get away with, so a note that is already visible does not move the form.
 */
export function HelpNote({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);

  return (
    <div
      ref={box}
      className="mt-2 space-y-1.5 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300"
    >
      {children}
    </div>
  );
}

/** Square button for a single glyph — reorder arrows, close, etc. Always needs
 *  an `aria-label`, since the glyph is not a name. */
export function IconButton({
  children,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-sm text-stone-500 hover:border-stone-300 hover:bg-stone-100 disabled:opacity-30 disabled:hover:border-transparent disabled:hover:bg-transparent dark:text-stone-400 dark:hover:border-stone-600 dark:hover:bg-stone-800 ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Inline navigation. Underline appears on hover/focus rather than at rest —
 * permanently underlined links made dense admin screens look noisy, and were
 * being used for actions (delete) that are not navigation at all.
 */
export function TextLink({
  children,
  className = '',
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      {...rest}
      className={`rounded-sm text-stone-600 underline-offset-2 hover:text-stone-900 hover:underline focus-visible:underline dark:text-stone-400 dark:hover:text-stone-100 ${className}`}
    >
      {children}
    </a>
  );
}

/** The class `TextLink` applies, for react-router `<Link>`, which needs to own
 *  its own element. Keeps one definition of what a link looks like. */
export const linkClass =
  'rounded-sm text-stone-600 underline-offset-2 hover:text-stone-900 hover:underline ' +
  'focus-visible:underline dark:text-stone-400 dark:hover:text-stone-100';

/** A titled card. Replaces the `rounded-2xl border … p-5 shadow-xs` string that
 *  was repeated at every section on the admin page. */
export function Section({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-700 dark:bg-stone-900 ${className}`}
    >
      <div className={`flex flex-wrap items-start gap-3 ${children ? 'mb-3' : ''}`}>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && (
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{description}</p>
          )}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Checkbox with its label as one hit target, aligned to the same baseline as
 *  the inputs beside it. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled,
  title,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <label
      title={title}
      className={`flex items-center gap-1.5 text-xs ${
        disabled
          ? 'cursor-not-allowed text-stone-400 dark:text-stone-600'
          : 'cursor-pointer text-stone-600 dark:text-stone-300'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-stone-900 disabled:opacity-50 dark:accent-stone-100"
      />
      {label}
    </label>
  );
}

/** Why the last attempt did not go through. Sits in the modal footer beside the
 *  button you just pressed, rather than at the top of a form you have scrolled
 *  away from. */
export function FormError({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role="alert"
      className={`rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 ${className}`}
    >
      {children}
    </p>
  );
}

/** A run of related fields under a quiet heading. A form of a dozen controls
 *  reads as three or four things you are being asked, not as a wall. */
export function FieldGroup({
  title,
  description,
  children,
  className = '',
}: {
  /** Optional: a group whose contents say what they are needs no heading, and
   *  an empty one would still cost the space above the first field. */
  title?: string;
  /** One line under the title, for what holds for every field in the group. */
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      {title && (
        <h3
          className={`text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 ${description ? 'mb-1' : 'mb-2'}`}
        >
          {title}
        </h3>
      )}
      {description && (
        <p className="mb-2 text-xs text-stone-500 dark:text-stone-400">{description}</p>
      )}
      <FormStack>{children}</FormStack>
    </section>
  );
}

/* ------------------------------- Toasts ------------------------------- */

interface ToastApi {
  show: (message: string) => void;
}

const ToastContext = createContext<ToastApi>({ show: () => {} });

export const useToast = (): ToastApi => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);

  const show = useCallback((text: string) => setMessage(text), []);
  const value = useMemo(() => ({ show }), [show]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 2800);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {message && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 start-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-lg bg-stone-900 px-4 py-2 text-center text-xs font-medium text-white shadow-lg dark:bg-stone-100 dark:text-stone-900"
        >
          {message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export interface ConfirmRequest {
  title: string;
  /** What will actually happen. Where the thing goes, and whether it can be
   *  brought back — those are the two questions, and a browser alert could
   *  answer neither because it cannot hold a sentence worth reading. */
  body: ReactNode;
  confirmLabel?: string;
  /** Red button. Default true: nearly everything that asks is a removal. */
  danger?: boolean;
  /** A third way out, as the primary button: do this first, then go on. The
   *  dialog closes at once and the question's answer is whatever `run` settles
   *  to, so a `false` from work that failed counts as a cancel. */
  alternative?: { label: string; run: () => Promise<boolean> };
}

const ConfirmContext = createContext<(request: ConfirmRequest) => Promise<boolean>>(() =>
  Promise.resolve(false),
);

/**
 * Ask before doing something that cannot be taken back, in the app's own
 * voice rather than the browser's.
 *
 * `window.confirm` was doing this job and doing it badly: it renders as an
 * alert from the *browser*, unstyled, untranslatable, one line, and it says
 * "Delete X?" without ever saying what deleting means here — that a session
 * goes to the bin and can be restored, while a room or a tag simply goes. It
 * also freezes the page's JavaScript, which on a phone at a conference is
 * indistinguishable from a hang.
 *
 * Shaped as a promise so it drops straight into the place a `confirm()` call
 * used to sit, rather than turning every caller into a state machine.
 */
/**
 * Loaded on demand, not imported. `ui.tsx` is pulled into the app shell for its
 * providers, so a static import here would drag Base UI's Dialog (~20 kB gz)
 * into the first-paint chunk for every visitor — including the ones who only
 * ever read the schedule. A confirm is rare and always a response to a click,
 * so fetching the dialog at that moment costs nothing anyone notices.
 */
const LazyModal = lazy(() => import('./Modal').then((m) => ({ default: m.Modal })));

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<{
    request: ConfirmRequest;
    settle: (ok: boolean | Promise<boolean>) => void;
  } | null>(null);

  const ask = useCallback(
    (request: ConfirmRequest) => new Promise<boolean>((settle) => setPending({ request, settle })),
    [],
  );

  const close = (ok: boolean | Promise<boolean>) => {
    pending?.settle(ok);
    setPending(null);
  };

  const danger = pending?.request.danger !== false;
  const label = pending?.request.confirmLabel ?? 'Delete';
  const alternative = pending?.request.alternative;

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending && (
        <Suspense fallback={null}>
          <LazyModal
            title={pending.request.title}
            onClose={() => close(false)}
            onSubmit={() => close(true)}
            footer={
              <>
                <SecondaryButton onClick={() => close(false)}>Cancel</SecondaryButton>
                {danger ? (
                  <DangerButton type="submit">{label}</DangerButton>
                ) : (
                  <PrimaryButton type="submit">{label}</PrimaryButton>
                )}
                {alternative && (
                  <PrimaryButton onClick={() => close(alternative.run())}>
                    {alternative.label}
                  </PrimaryButton>
                )}
              </>
            }
          >
            <p className="text-sm text-stone-600 dark:text-stone-300">{pending.request.body}</p>
          </LazyModal>
        </Suspense>
      )}
    </ConfirmContext.Provider>
  );
}

export const useConfirm = (): ((request: ConfirmRequest) => Promise<boolean>) =>
  useContext(ConfirmContext);

/**
 * The link back to the page this one was reached from — the schedule, the list
 * of events, whatever a profile was opened from. One component because there
 * were four spellings of it: a `←` typed into the label, the same character in
 * its own span, a bare underlined sentence, and an underlined sentence inside
 * another sentence.
 *
 * The arrow sits in a filled disc and the label is not underlined. The disc is
 * what says "control" here, and it fills on hover while the arrow moves the way
 * the link goes. Nothing pads the outside, so the disc's edge lines up with the
 * text column under it and the link centres properly in an `EmptyState`.
 *
 * `size="sm"` is for the line under the event name in the header bar.
 */
export function BackLink({
  size = 'md',
  className = '',
  children,
  ...props
}: LinkProps & { size?: 'sm' | 'md' }) {
  return (
    <Link
      {...props}
      className={`group inline-flex max-w-full items-center rounded-full font-medium text-stone-600 no-underline transition-colors hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 ${
        size === 'sm' ? 'gap-1.5 text-xs' : 'gap-2 text-sm'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-full bg-stone-200/70 text-stone-600 transition-colors group-hover:bg-stone-900 group-hover:text-white dark:bg-stone-800 dark:text-stone-300 dark:group-hover:bg-stone-100 dark:group-hover:text-stone-900 ${
          size === 'sm' ? 'h-5 w-5' : 'h-7 w-7'
        }`}
      >
        <ArrowLeftIcon
          className={`transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none rtl:rotate-180 rtl:group-hover:translate-x-0.5 ${
            size === 'sm' ? 'h-3 w-3' : 'h-4 w-4'
          }`}
        />
      </span>
      <span className="truncate">{children}</span>
    </Link>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="py-16 text-center text-sm text-stone-500 dark:text-stone-400">{children}</div>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="py-20 text-center text-sm text-stone-500 dark:text-stone-400" role="status">
      {label}
    </div>
  );
}
