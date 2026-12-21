import { Modal } from './Modal';
import { useState } from 'react';
import type { FormatDto, PersonDto, ProposalDto, Role, TagDto } from '@shared/types';
import { DURATION_CHOICES, durationLabel } from '@shared/sessionLimits';
import { fmtMin } from '../lib/format';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import type { ProposalWrite } from '../lib/api';
import { SpeakerCombobox, type SpeakerChoice } from './SpeakerCombobox';
import {
  Chip,
  ControlShell,
  DangerButton,
  Field,
  FormError,
  FormGrid,
  FormStack,
  hintClass,
  PrimaryButton,
  SecondaryButton,
  TextArea,
  TextInput,
  Toggle,
} from './ui';

export interface ProposalModalProps {
  proposal?: ProposalDto;
  people: PersonDto[];
  role: Role;
  /** `session.credit_others` for this role — see SessionModal. */
  canCreditOthers: boolean;
  tags: TagDto[];
  /** Every format the event defines; the row is absent when there are none. */
  formats: FormatDto[];
  /** The event's days and hours, which bound what a pitch may ask for. */
  days: string[];
  dayLabels: Record<string, string>;
  dayStartMin: number;
  dayEndMin: number;
  saving: boolean;
  /** The event publishes to Nostr: say so above the form and offer the opt-out. */
  nostrEnabled?: boolean;
  onCancel: () => void;
  onSave: (body: ProposalWrite) => void;
  onDelete?: () => void;
}

/** How far apart the preferred starts on offer are. Coarser than the grid: it
 *  is a wish the organiser reads, and the placing form takes the exact time. */
const START_STEP = 30;

/** Pitch a session with no room or slot yet — mirrors SessionModal's
 *  select-or-new speaker pattern (SPEC §8). What a pitch says about format,
 *  length and time is a wish; the organiser placing it sets the real slot. */
export function ProposalModal({
  proposal,
  people,
  role,
  canCreditOthers,
  tags,
  formats,
  days,
  dayLabels,
  dayStartMin,
  dayEndMin,
  saving,
  nostrEnabled = false,
  onCancel,
  onSave,
  onDelete,
}: ProposalModalProps) {
  const [title, setTitle] = useState(proposal?.title ?? '');
  const [description, setDescription] = useState(proposal?.description ?? '');
  // A pitch is by one person, so this is a list of at most one — the control
  // is shared with the session form, which takes as many as are giving it.
  // A new pitch by anyone but an organiser starts as their own: a pitch is
  // "I would give this", and it is one click to say otherwise.
  const isAdmin = role === 'admin';
  const [speaker, setSpeaker] = useState<SpeakerChoice[]>(() => {
    if (proposal) return proposal.speakerId === null ? [] : [proposal.speakerId];
    const mine = people.find((p) => p.isMine);
    return !isAdmin && mine ? [mine.id] : [];
  });
  const [tagIds, setTagIds] = useState<number[]>(proposal?.tagIds ?? []);
  const [formatId, setFormatId] = useState<number | null>(proposal?.formatId ?? null);
  const [durationMin, setDurationMin] = useState<number | null>(proposal?.durationMin ?? null);
  // A day the event no longer runs on is dropped rather than sent back: the
  // server would refuse it, and the pitcher could not see what was wrong.
  const [preferredDay, setPreferredDay] = useState<string | null>(
    proposal?.preferredDay != null && days.includes(proposal.preferredDay)
      ? proposal.preferredDay
      : null,
  );
  const [preferredStartMin, setPreferredStartMin] = useState<number | null>(
    proposal?.preferredStartMin ?? null,
  );
  // The lists, each with the saved value in it even when it is off the list —
  // a length set through the API, a start outside hours that have since moved.
  const durations = withCurrent(DURATION_CHOICES, durationMin);
  const starts = withCurrent(
    range(Math.ceil(dayStartMin / START_STEP) * START_STEP, dayEndMin, START_STEP),
    preferredStartMin,
  );
  const [publishToNostr, setPublishToNostr] = useState(!(proposal?.nostrOptOut ?? false));
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!title.trim()) {
      setError('A title is required');
      return;
    }
    onSave({
      title: title.trim(),
      description: description.trim(),
      ...(speaker.length === 0
        ? { speakerId: null }
        : typeof speaker[0] === 'number'
          ? { speakerId: speaker[0] }
          : { speakerName: speaker[0] }),
      tagIds,
      formatId,
      durationMin,
      preferredDay,
      preferredStartMin,
      ...(nostrEnabled ? { nostrOptOut: !publishToNostr } : {}),
    });
  };

  return (
    <Modal
      title={proposal ? 'Edit pitch' : 'Pitch a session'}
      description="A pitch has no room or slot yet. Say what you would like, and an organiser places the popular ones on the grid."
      onClose={onCancel}
      onSubmit={save}
      footer={
        <>
          {error && <FormError className="basis-full">{error}</FormError>}
          {onDelete && (
            <DangerButton className="me-auto" onClick={onDelete}>
              Withdraw
            </DangerButton>
          )}
          <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </PrimaryButton>
        </>
      }
    >
      <FormStack>
        {nostrEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-600 dark:border-stone-700 dark:text-stone-300">
            <span>This event publishes its programme and pitch board to Nostr.</span>
            <Toggle
              checked={publishToNostr}
              onChange={setPublishToNostr}
              label="Publish to Nostr"
              title="A pitch placed on the grid keeps this choice"
            />
          </div>
        )}
        {/* An event starts with no formats, and a missing row cannot be told
            apart from a form that has no such field. The organiser, who can
            add them, is told where; an attendee cannot, and is spared it —
            the same rule as the session form. */}
        {formats.length === 0 && isAdmin && (
          <Field label="Format">
            <p className={hintClass}>
              This event defines none yet. Add them under Manage Event → Programme and they appear
              here, at the top of this form.
            </p>
          </Field>
        )}
        {/* First, as in the session form, because it is what the thing is. */}
        {formats.length > 0 && (
          <Field label="Format">
            <div className="flex flex-wrap gap-1.5">
              {formats.map((f) => (
                <Chip
                  key={f.id}
                  dot={f.color}
                  active={formatId === f.id}
                  onClick={() => setFormatId(formatId === f.id ? null : f.id)}
                >
                  {f.name}
                </Chip>
              ))}
            </div>
          </Field>
        )}
        <Field label="Title">
          <ControlShell>
            <TextInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              autoFocus
            />
          </ControlShell>
        </Field>
        <Field label="Speaker or host">
          <SpeakerCombobox
            people={people}
            value={speaker}
            onChange={setSpeaker}
            max={1}
            isAdmin={isAdmin}
            onlySelf={!isAdmin && !canCreditOthers}
          />
        </Field>
        <Field label="Description" hint="Markdown is supported.">
          <TextArea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={5000}
            className="resize-none"
          />
        </Field>

        <Field label="Tags">
          <div className="flex flex-wrap gap-1.5">
            {tags.length === 0 && (
              <span className="text-xs text-stone-400 dark:text-stone-500">No tags yet.</span>
            )}
            {tags.map((t) => (
              <Chip
                key={t.id}
                dot={t.color}
                active={tagIds.includes(t.id)}
                onClick={() =>
                  setTagIds((prev) =>
                    prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id],
                  )
                }
              >
                {t.name}
              </Chip>
            ))}
          </div>
        </Field>

        {/* Wishes, each optional. Nothing here is checked against the grid —
            a pitch books nothing — so no slot is ever shown as taken. */}
        <FormGrid>
          <Field label="Preferred day">
            <Select
              value={preferredDay ?? ANY}
              onValueChange={(v) => v != null && setPreferredDay(v === ANY ? null : v)}
            >
              <SelectTrigger aria-label="Preferred day">
                <SelectValue>
                  {(v: string | null) => (v == null || v === ANY ? 'Any day' : (dayLabels[v] ?? v))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>Any day</SelectItem>
                {days.map((d) => (
                  <SelectItem key={d} value={d}>
                    {dayLabels[d] ?? d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Preferred start">
            <Select
              value={preferredStartMin === null ? ANY : String(preferredStartMin)}
              onValueChange={(v) => v != null && setPreferredStartMin(v === ANY ? null : Number(v))}
            >
              <SelectTrigger aria-label="Preferred start">
                <SelectValue>
                  {(v: string | null) => (v == null || v === ANY ? 'Any time' : fmtMin(Number(v)))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>Any time</SelectItem>
                {starts.map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {fmtMin(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Length">
            <Select
              value={durationMin === null ? ANY : String(durationMin)}
              onValueChange={(v) => v != null && setDurationMin(v === ANY ? null : Number(v))}
            >
              <SelectTrigger aria-label="Preferred length">
                <SelectValue>
                  {(v: string | null) =>
                    v == null || v === ANY ? 'No preference' : durationLabel(Number(v))
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>No preference</SelectItem>
                {durations.map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {durationLabel(d)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormGrid>
        <p className="-mt-2 text-xs text-stone-500 dark:text-stone-400">
          Length, day and start are optional wishes. The organiser who places the pitch sets its
          slot.
        </p>
      </FormStack>
    </Modal>
  );
}

/** The "no preference" row of each picker: a select needs a value for it. */
const ANY = 'any';

const range = (from: number, to: number, step: number): number[] => {
  const out: number[] = [];
  for (let m = from; m < to; m += step) out.push(m);
  return out;
};

/** `choices` with `current` slotted in where it sorts, when it is not there. */
const withCurrent = (choices: readonly number[], current: number | null): number[] =>
  current === null || choices.includes(current)
    ? [...choices]
    : [...choices, current].sort((a, b) => a - b);
