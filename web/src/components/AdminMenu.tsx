import { FloatingFocusManager } from '@floating-ui/react';
import { useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { popoverPanelClass, usePopover } from './Popover';

const ITEMS = [
  { to: '/new', label: 'New event', note: 'Set one up by hand' },
  { to: '/import', label: 'Import', note: 'From an exported file or a schedule' },
  { to: '/host', label: 'Invite links', note: 'Let someone else create one event' },
  { to: '/host/demo', label: 'Demo events', note: 'Make or rebuild sample data' },
] as const;

/**
 * What whoever hosts the instance can do from the event list.
 *
 * Shown to everyone, because the app has no accounts and cannot tell who the
 * host is: each page behind it asks for the instance password itself.
 */
export function AdminMenu() {
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context, getReferenceProps, getFloatingProps } = usePopover({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-end',
    role: 'menu',
  });

  const arrowKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const to =
      all.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
    all[(to + all.length) % all.length]?.focus();
  };

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        {...getReferenceProps({ onClick: () => setOpen((o) => !o) })}
        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:border-stone-500 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-300 dark:hover:border-stone-400"
      >
        Admin <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <FloatingFocusManager context={context} modal={false}>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            aria-label="Admin"
            className={`${popoverPanelClass} w-60 py-1`}
            {...getFloatingProps({ onKeyDown: arrowKeys })}
          >
            {ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                role="menuitem"
                aria-label={item.label}
                className="block px-3 py-2 hover:bg-stone-100 focus-visible:bg-stone-100 focus:outline-hidden dark:hover:bg-stone-800 dark:focus-visible:bg-stone-800"
              >
                <span className="block text-xs font-semibold text-stone-700 dark:text-stone-200">
                  {item.label}
                </span>
                <span className="block text-xs text-stone-500 dark:text-stone-400">
                  {item.note}
                </span>
              </Link>
            ))}
          </div>
        </FloatingFocusManager>
      )}
    </>
  );
}
