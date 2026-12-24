import { DESIGNS } from '@shared/designs';
import type { EventDto } from '@shared/types';
import { useDesignChoice } from '../lib/useDesign';

/**
 * A person's own choice of design for this event (see `lib/useDesign.ts`).
 * Same segmented control as `ThemeToggle` and placed under it, with the names
 * written out: a design has no glyph that would say which one it is. The
 * caller renders it only while the event lets people choose.
 */
export function DesignSwitch({
  event,
}: {
  event: Pick<EventDto, 'id' | 'slug' | 'design' | 'designOverridable'>;
}) {
  const { design, setDesign } = useDesignChoice(event);
  return (
    <div
      role="group"
      aria-label="Design"
      className="flex w-full shrink-0 rounded-lg border border-stone-300 bg-white p-0.5 dark:border-stone-600 dark:bg-stone-900"
    >
      {DESIGNS.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => setDesign(option.id)}
          aria-pressed={design === option.id}
          title={option.id === event.design ? 'This event’s own design' : undefined}
          className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium leading-none ${
            design === option.id
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
              : 'text-muted-foreground hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
