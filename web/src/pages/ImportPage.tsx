import { errorText } from '../lib/errorText';
import { plural } from '../lib/plural';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { GeneratedPasswords, ImportResult } from '@shared/types';
import { api, ApiError } from '../lib/api';
import { InviteNotice } from '../components/InviteNotice';
import { forgetEventInvite, useEventInvite } from '../lib/useEventInvite';
import {
  IMPORT_PART_LABELS,
  parseDoc,
  partsIn,
  withOverrides,
  withParts,
  type DocOverrides,
  type DocSummary,
  type ImportPart,
} from '../lib/importDoc';
import { EXPORT_PART_NEEDS } from '@shared/exportParts';
import {
  BackLink,
  ControlShell,
  Field,
  FormError,
  FormGrid,
  PrimaryButton,
  SecondaryButton,
  TextArea,
  TextInput,
  linkClass,
  useToast,
} from '../components/ui';

/**
 * The server's own body cap — `express.json({ limit: '256kb' })` in app.ts.
 * Checked here so an oversized document is caught with the file in hand rather
 * than after a round trip, and so the number quoted is the one that applies.
 * A schedule this size is a wrong file: the whole VoTC programme is 31 KB.
 */
const MAX_BYTES = 256 * 1024;

const asKb = (bytes: number): string => `${Math.round(bytes / 1024)} KB`;

/** What the request will weigh. Not `text.length`: “Jörg” and “→” are not one
 *  byte each, and the cap the server applies is on bytes. */
const byteLength = (text: string): number => new TextEncoder().encode(text).length;

/** The counted nouns the import summary lists. */
const NOUNS = {
  rooms: { one: 'room', other: 'rooms' },
  tracks: { one: 'track', other: 'tracks' },
  sessions: { one: 'session', other: 'sessions' },
  breaks: { one: 'break', other: 'breaks' },
  tags: { one: 'tag', other: 'tags' },
  speakers: { one: 'speaker', other: 'speakers' },
  things: { one: 'thing', other: 'things' },
} as const;

/**
 * Import a schedule.
 *
 * The route this drives has existed for a while and was curl-only, which is
 * fine for the person who runs the server and no use at all to the person who
 * has the schedule — usually an organiser with a booklet, a spreadsheet and no
 * terminal. Everything here is in service of that person seeing what a document
 * would do before it does it.
 *
 * Hence the shape: paste, **check**, then import, with the check not optional.
 * The dry run is the same transaction rolled back at the end, so the counts and
 * warnings on screen are the ones the real import would produce, not a
 * prediction of them. Importing is only offered once a rehearsal of *that exact
 * text* has succeeded — editing the box withdraws the offer, because a result
 * that no longer describes what is in the box is worse than no result.
 */
export function ImportPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);

  const [instanceKey, setInstanceKey] = useState('');
  // An invite from the host stands in for the instance password (D9).
  const invite = useEventInvite();
  const unlocked = invite.state === 'none' ? instanceKey !== '' : invite.state === 'open';
  const boundSlug = invite.state === 'open' ? invite.slug : null;
  const [text, setText] = useState('');
  /** The file the text came from, when it came from one — for the label only. */
  const [fileName, setFileName] = useState<string | null>(null);
  /** A new address, name and dates for the event. Blank sends the document's
   *  own. The address is what a restore needs; the name and dates are what
   *  running an event again needs — the same frame, next year. */
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  // An invite made for one address sets it, whatever the document says.
  useEffect(() => {
    if (boundSlug) setSlug(boundSlug);
  }, [boundSlug]);
  const overrides: DocOverrides = { slug, name, startDate, endDate };
  /** Parts of the document unticked in the rehearsal — left out of the import. */
  const [omitted, setOmitted] = useState<Set<ImportPart>>(() => new Set());
  const overridesKey = JSON.stringify({ ...overrides, omitted: [...omitted].sort() });
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'check' | 'import' | null>(null);
  /** The dry run, and exactly what it was run against: the text and the
   *  overrides, since any of them changes what would be sent. */
  const [checked, setChecked] = useState<{
    text: string;
    overridesKey: string;
    result: ImportResult;
  } | null>(null);
  const [done, setDone] = useState<{ slug: string; generated: GeneratedPasswords } | null>(null);

  const parsed = parseDoc(text);
  const summary: DocSummary | null = parsed.ok ? parsed.summary : null;
  // A paste can be over the cap just as a file can, and the server would answer
  // 413 for both. Saying so here costs nothing and keeps the button honest.
  const bytes = byteLength(text);
  const oversize = bytes > MAX_BYTES;
  /** A result only describes the box while the box still says what it said. */
  const rehearsal =
    checked && checked.text === text && checked.overridesKey === overridesKey
      ? checked.result
      : null;
  /** The parts this document carries, for the boxes in the rehearsal. */
  const present: ImportPart[] = parsed.ok ? partsIn(parsed.doc) : [];
  /** Unticked, or greyed because the part it needs is unticked. */
  const isOut = (part: ImportPart): boolean => {
    const needs = EXPORT_PART_NEEDS[part] as ImportPart | undefined;
    return omitted.has(part) || (needs !== undefined && present.includes(needs) && isOut(needs));
  };
  /** Unticking re-runs the check on its own: the counts on screen must always
   *  be the counts of what the Import button would send. */
  const togglePart = (part: ImportPart) => {
    const next = new Set(omitted);
    if (next.has(part)) next.delete(part);
    else next.add(part);
    setOmitted(next);
    void run(true, next);
  };
  /** During a re-check the last panel stays up, dimmed, rather than blinking. */
  const shown =
    rehearsal ?? (busy === 'check' && checked && checked.text === text ? checked.result : null);

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError(
        `${file.name} is ${asKb(file.size)}, and this server accepts ${asKb(MAX_BYTES)}. ` +
          'That is far larger than any programme — check it is the right file.',
      );
      return;
    }
    void file.text().then((contents) => {
      setText(contents);
      setFileName(file.name);
      setError(null);
      setChecked(null);
      setOmitted(new Set());
    });
  };

  const run = async (dryRun: boolean, leaveOut: Set<ImportPart> = omitted) => {
    if (!parsed.ok || oversize) return;
    setBusy(dryRun ? 'check' : 'import');
    setError(null);
    const doc = withOverrides(withParts(parsed.doc, leaveOut), overrides);
    const key = JSON.stringify({ ...overrides, omitted: [...leaveOut].sort() });
    try {
      const result = await api.importEvent(
        invite.state === 'none' ? { instanceKey } : { invite: invite.token },
        doc,
        { dryRun },
      );
      if (dryRun) {
        setChecked({ text, overridesKey: key, result });
        setBusy(null);
        return;
      }
      // A real import spends the invite; a rehearsal returned above.
      forgetEventInvite();
      const generated = result.generatedPasswords ?? {};
      if (Object.keys(generated).length > 0) {
        // Hashed on the way in, so this is the only chance to read them.
        setDone({ slug: result.slug, generated });
        setBusy(null);
        return;
      }
      toast.show('Schedule imported — you are its admin');
      navigate(`/e/${result.slug}`);
    } catch (err) {
      // A slug collision is the one failure with an obvious fix, and the
      // general sentence does not say where to apply it. One whole message,
      // not the general one with a clause bolted on — see i18n readiness.
      const message =
        err instanceof ApiError && err.code === 'slug_taken'
          ? 'That address is already taken. Give the event a new one in the Address field.'
          : errorText(err);
      setError(message);
      setBusy(null);
    }
  };

  if (done) {
    const rows: [string, string | undefined][] = [
      ['Viewer', done.generated.viewerPassword],
      ['Attendee', done.generated.userPassword],
      ['Admin', done.generated.adminPassword],
    ];
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <h1 className="mb-1 text-lg font-semibold tracking-tight">Schedule imported</h1>
        <p className="mb-5 text-sm text-stone-500 dark:text-stone-400">
          You are its admin already. These passwords were generated for the roles the document left
          blank — <strong>write them down now</strong>. They are stored hashed, so this screen is
          the only place they can be read.
        </p>
        <dl className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-700 dark:bg-stone-900">
          {rows.map(([label, value]) =>
            value ? (
              <div key={label} className="mb-3 last:mb-0">
                <dt className="text-xs font-medium text-stone-600 dark:text-stone-300">{label}</dt>
                <dd className="mt-1 select-all break-all font-mono text-sm">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
        <PrimaryButton
          className="mt-4 w-full py-2 text-sm"
          onClick={() => navigate(`/e/${done.slug}`)}
        >
          I have written them down — open the event
        </PrimaryButton>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <BackLink to="/events">Back to all events</BackLink>
      <h1 className="mb-1 mt-3 text-lg font-semibold tracking-tight">Import a schedule</h1>
      <p className="mb-5 text-sm text-stone-500 dark:text-stone-400">
        Builds a whole event — rooms, tracks, breaks and a full grid of sessions — from one JSON
        document. The document is written the way a schedule is <em>printed</em>: room names and
        wall-clock times, no ids. An export from another event's Manage Event → Backup works here
        too — settings, permissions and the programme come across; profiles, pitches and
        contributions stay behind. To run an event again, export it without its sessions and give it
        a new address, name and dates below. Nothing is written until you have checked it and said
        so.
      </p>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-700 dark:bg-stone-900">
        {invite.state === 'none' ? (
          <Field
            label="Instance password"
            hint="Set by whoever runs this server. Importing makes an event rather than editing one, so it asks for the same password creating one by hand does — not an event password."
          >
            <ControlShell>
              <TextInput
                type="password"
                value={instanceKey}
                onChange={(e) => setInstanceKey(e.target.value)}
              />
            </ControlShell>
          </Field>
        ) : (
          <InviteNotice invite={invite} />
        )}

        <div className="mt-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
              The document
            </span>
            <span className="flex items-center gap-3">
              {fileName && (
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {fileName} · {asKb(bytes)}
                </span>
              )}
              <SecondaryButton onClick={() => fileInput.current?.click()} disabled={busy !== null}>
                {fileName ? 'Choose another file…' : 'Choose a JSON file…'}
              </SecondaryButton>
            </span>
            {/* eslint-disable-next-line no-restricted-syntax -- hidden file input, not a text field */}
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                readFile(e.target.files?.[0]);
                // Same file twice in a row must fire change again.
                e.target.value = '';
              }}
            />
          </div>
          {/* The box takes a dropped file as readily as the button takes a
              picked one; the paste path stays for a document typed elsewhere. */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              readFile(e.dataTransfer.files?.[0]);
            }}
            className={dragging ? 'rounded-lg ring-2 ring-amber-400' : ''}
          >
            <TextArea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setFileName(null);
                setError(null);
                setOmitted(new Set());
              }}
              spellCheck={false}
              rows={14}
              placeholder={
                'Drop a .json file here, choose one above, or paste:\n{\n  "event": { "name": "…", "slug": "…" },\n  "rooms": [ … ]\n}'
              }
              className="resize-y font-mono text-xs leading-relaxed"
            />
          </div>
          {text.trim() !== '' && !parsed.ok && (
            <p className="mt-2 text-xs text-red-600 dark:text-red-400">{parsed.error}</p>
          )}
          {oversize && (
            <p className="mt-2 text-xs text-red-600 dark:text-red-400">
              This document is {asKb(bytes)}, and this server accepts {asKb(MAX_BYTES)}.
            </p>
          )}
          {summary && <Summary summary={summary} overrides={overrides} />}
        </div>

        <div className="mt-4">
          <Field
            label="Address"
            hint={
              summary?.slug
                ? `Optional. The document says /e/${summary.slug}; fill this in to use a different address — an export's own is always taken on the instance it came from.`
                : 'Optional. Overrides the "slug" in the document. Letters, digits and dashes.'
            }
          >
            <ControlShell>
              <TextInput
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setError(null);
                }}
                placeholder={summary?.slug ?? 'valley-2026'}
                readOnly={boundSlug !== null}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </ControlShell>
          </Field>
        </div>

        <div className="mt-4">
          <Field
            label="Name"
            hint="Optional. Overrides the name in the document — the next edition of an event usually wants the year in it."
          >
            <ControlShell>
              <TextInput
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder={summary?.name ?? 'Valley Conf 2026'}
              />
            </ControlShell>
          </Field>
        </div>

        <FormGrid className="mt-4">
          <Field
            label="Start date"
            hint="Optional. New dates for the whole event; breaks and track hours pinned to a day of the old ones are left out, and the check says which."
          >
            <ControlShell>
              <TextInput
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate !== '' && endDate < e.target.value) setEndDate(e.target.value);
                  setError(null);
                }}
              />
            </ControlShell>
          </Field>
          <Field label="End date">
            <ControlShell>
              <TextInput
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setError(null);
                }}
              />
            </ControlShell>
          </Field>
        </FormGrid>

        {error && <FormError className="mt-4">{error}</FormError>}
        {shown && (
          <Rehearsal
            result={shown}
            stale={shown !== rehearsal}
            parts={present.map((id) => ({
              id,
              label: IMPORT_PART_LABELS[id],
              checked: !isOut(id),
              disabled: !omitted.has(id) && isOut(id),
            }))}
            onToggle={togglePart}
          />
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <SecondaryButton
            onClick={() => void run(true)}
            disabled={!parsed.ok || oversize || busy !== null || !unlocked}
          >
            {busy === 'check' ? 'Checking…' : rehearsal ? 'Check again' : 'Check it'}
          </SecondaryButton>
          <PrimaryButton
            onClick={() => void run(false)}
            disabled={!rehearsal || oversize || busy !== null}
            title={rehearsal ? undefined : 'Check the document first'}
          >
            {busy === 'import' ? 'Importing…' : 'Import'}
          </PrimaryButton>
          {!rehearsal && parsed.ok && !oversize && (
            <span className="text-xs text-stone-500 dark:text-stone-400">
              Check it first — nothing is written until then.
            </span>
          )}
        </div>
      </div>

      <p className="mt-4 text-xs text-stone-500 dark:text-stone-400">
        Rather create an empty event and fill it in by hand?{' '}
        <Link to="/new" className={`${linkClass} underline`}>
          Create an event
        </Link>
        .
      </p>
    </div>
  );
}

/** What is in the box, read locally. Not a verdict — that is the dry run's.
 *  A filled-in override wins over what the document says, as it will on import. */
function Summary({ summary, overrides }: { summary: DocSummary; overrides: DocOverrides }) {
  const pick = (wanted: string | undefined, written: string | null): string | null =>
    wanted?.trim() ? wanted.trim() : written;
  const address = pick(overrides.slug, summary.slug);
  const name = pick(overrides.name, summary.name);
  const start = pick(overrides.startDate, summary.dates?.[0] ?? null);
  const end = pick(overrides.endDate, summary.dates?.[1] ?? null);
  const parts = [
    plural(summary.rooms, NOUNS.rooms),
    plural(summary.tracks, NOUNS.tracks),
    plural(summary.sessions, NOUNS.sessions),
    ...(summary.breaks > 0 ? [plural(summary.breaks, NOUNS.breaks)] : []),
    ...(summary.tags > 0 ? [plural(summary.tags, NOUNS.tags)] : []),
    ...(summary.speakers > 0 ? [plural(summary.speakers, NOUNS.speakers)] : []),
  ];
  return (
    <div className="mt-2 text-xs text-stone-500 dark:text-stone-400">
      <span className="font-medium text-stone-700 dark:text-stone-200">{name ?? 'Untitled'}</span>
      {address && <span className="font-mono"> /e/{address}</span>}
      {start && end && (
        <span>
          {' · '}
          {start} → {end}
        </span>
      )}
      {summary.timezone && <span> · {summary.timezone}</span>}
      <br />
      {parts.join(' · ')}
      {summary.exportedAt && (
        <>
          <br />
          An export made {summary.exportedAt.slice(0, 10)} — it will be read as the programme it
          describes.
        </>
      )}
    </div>
  );
}

/** One box in the rehearsal: a part of the document, and whether it goes in. */
interface PartChoice {
  id: ImportPart;
  label: string;
  checked: boolean;
  /** Greyed: the part it needs is unticked, so it cannot go in on its own. */
  disabled: boolean;
}

/**
 * The dry run's answer: what would land, and what deserves a second look —
 * with a box per part of the document, so what next year should not inherit
 * can be left out here rather than by editing the file. Unticking one runs
 * the check again, so the counts are always the counts of what Import sends.
 */
function Rehearsal({
  result,
  stale,
  parts,
  onToggle,
}: {
  result: ImportResult;
  stale: boolean;
  parts: PartChoice[];
  onToggle: (part: ImportPart) => void;
}) {
  const { counts, warnings } = result;
  const rows: [string, number][] = [
    ['Rooms', counts.rooms],
    ['Tracks', counts.tracks],
    ['Tags', counts.tags],
    ['Breaks', counts.breaks],
    ['Sessions', counts.sessions],
    ['Profiles', counts.people],
  ];
  return (
    <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4 dark:border-stone-700 dark:bg-stone-950/40">
      <p className="text-xs font-semibold text-stone-700 dark:text-stone-200">
        {stale
          ? 'Checking again…'
          : 'Checked — nothing was written. This is what importing would put on the grid:'}
      </p>
      {parts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {parts.map(({ id, label, checked, disabled }) => (
            <label
              key={id}
              className={`flex items-center gap-1.5 text-xs ${
                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
              }`}
              title={
                disabled
                  ? `Only with the ${IMPORT_PART_LABELS[EXPORT_PART_NEEDS[id] as ImportPart].toLowerCase()}`
                  : undefined
              }
            >
              {/* eslint-disable-next-line no-restricted-syntax -- checkbox, not a text field */}
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => onToggle(id)}
                className="accent-stone-900 dark:accent-stone-100"
              />
              <span className="text-stone-700 dark:text-stone-200">{label}</span>
            </label>
          ))}
        </div>
      )}
      <dl className={`mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6 ${stale ? 'opacity-50' : ''}`}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[0.65rem] uppercase tracking-wide text-stone-400 dark:text-stone-500">
              {label}
            </dt>
            <dd className="text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {warnings.length > 0 && (
        <div className="mt-3 border-t border-stone-200 pt-3 dark:border-stone-700">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            {plural(warnings.length, NOUNS.things)} worth a second look — none of them stop the
            import:
          </p>
          <ul className="mt-1.5 list-disc space-y-1 ps-4 text-xs text-stone-600 dark:text-stone-300">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
