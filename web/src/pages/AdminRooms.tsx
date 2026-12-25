import { useState } from 'react';
import type {
  BookingRole,
  RoomBookingDto,
  RoomBookingHoursDto,
  RoomDto,
  TrackWindowDto,
} from '@shared/types';
import { BOOKING_ROLES } from '@shared/roomBooking';
import { ROOM_COLORS } from '@shared/roomColors';

import { ColorPicker } from '../components/ColorPicker';
import { capacityField, parseNumberField } from '../lib/numberField';
import { fmtMin, minutesOf, snapMinute } from '../lib/format';
import { plural } from '../lib/plural';
import { TrackHoursFields } from './AdminEditors';
import {
  ControlShell,
  DangerButton,
  Field,
  FormGrid,
  FormRow,
  FormStack,
  IconButton,
  InlineForm,
  NumberField,
  PrimaryButton,
  SecondaryButton,
  Section,
  TextArea,
  TextInput,
  Toggle,
} from '../components/ui';

export interface AdminRoomsProps {
  rooms: RoomDto[];
  /** Every date the event runs, for a day whose booking hours differ. */
  days: string[];
  /** The event's day: booking hours cannot reach outside it. */
  dayStartMin: number;
  dayEndMin: number;
  /** What this event calls the attendee role, singular and lower-case. */
  attendeeLabel: string;
  reordering: boolean;
  onCreate: (draft: RoomDraft) => Promise<void>;
  onPatch: (room: RoomDto, patch: Partial<RoomDto>) => Promise<void>;
  onMove: (index: number, direction: -1 | 1) => Promise<void>;
  onDelete: (room: RoomDto) => Promise<void>;
}

export interface RoomDraft {
  name: string;
  capacity: number | null;
  description: string;
  booking: RoomBookingDto;
}

/** One role's half of the booking form, as the fields hold it. */
interface RoleDraft {
  /** The role may book the room. */
  on: boolean;
  /** …but only between `start` and `end`, and on the days in `windows`. */
  limited: boolean;
  start: string;
  end: string;
  windows: TrackWindowDto[];
}
type BookingDraft = Record<BookingRole, RoleDraft>;

const roleDraftOf = (hours: RoomBookingHoursDto | null): RoleDraft => ({
  on: hours !== null,
  // A day that differs is a limit too, even with no everyday hours behind it.
  limited: hours !== null && (hours.startMin !== null || hours.windows.length > 0),
  start: fmtMin(hours?.startMin ?? 9 * 60),
  end: fmtMin(hours?.endMin ?? 18 * 60),
  windows: hours?.windows ?? [],
});

const bookingDraftOf = (booking: RoomBookingDto): BookingDraft => ({
  user: roleDraftOf(booking.user),
  speaker: roleDraftOf(booking.speaker),
});

/** What the fields say, as the API takes it. Hours and overrides are dropped
 *  with the switch that showed them, so nothing hidden is ever saved. */
const roleBookingOf = (draft: RoleDraft): RoomBookingHoursDto | null => {
  if (!draft.on) return null;
  if (!draft.limited) return { startMin: null, endMin: null, windows: [] };
  return {
    startMin: snapMinute(minutesOf(draft.start)),
    endMin: snapMinute(minutesOf(draft.end)),
    windows: draft.windows,
  };
};

const bookingOf = (draft: BookingDraft): RoomBookingDto => ({
  user: roleBookingOf(draft.user),
  speaker: roleBookingOf(draft.speaker),
});

const bookingValid = (draft: BookingDraft): boolean =>
  BOOKING_ROLES.every((role) => {
    const d = draft[role];
    return !d.on || !d.limited || minutesOf(d.end) > minutesOf(d.start);
  });

/** "attendees" / "speakers", for a sentence. The attendee role is whatever
 *  the event calls it; speakers are always speakers. */
const roleNoun = (role: BookingRole, attendeeLabel: string): string =>
  role === 'speaker' ? 'speakers' : `${attendeeLabel}s`;

const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "Attendees and speakers may book this room", or '' when only organisers
 *  may — the summary line under a room's name. */
export const bookingSummary = (booking: RoomBookingDto, attendeeLabel: string): string => {
  const who = BOOKING_ROLES.filter((role) => booking[role] !== null).map((role) =>
    roleNoun(role, attendeeLabel),
  );
  return who.length === 0 ? '' : `${capitalised(who.join(' and '))} may book this room`;
};

/**
 * Who may book the room, one switch per role, and under a switch that is on
 * the hours that narrow it.
 *
 * The hours are asked for only once the role may book at all, and only once
 * someone says they are limited: most rooms are open or closed and nothing
 * more, and two rows of time fields under every room said otherwise. With
 * both switches off the room is the organisers' alone, which needs no third
 * control to say.
 */
function RoomBookingFields({
  draft,
  onChange,
  days,
  dayStartMin,
  dayEndMin,
  attendeeLabel,
}: {
  draft: BookingDraft;
  onChange: (next: BookingDraft) => void;
  days: string[];
  dayStartMin: number;
  dayEndMin: number;
  attendeeLabel: string;
}) {
  const set = (role: BookingRole, patch: Partial<RoleDraft>) =>
    onChange({ ...draft, [role]: { ...draft[role], ...patch } });

  return (
    <div className="space-y-3">
      {BOOKING_ROLES.map((role) => {
        const d = draft[role];
        const noun = roleNoun(role, attendeeLabel);
        return (
          <div key={role} className="space-y-2">
            <Toggle
              checked={d.on}
              onChange={(on) => set(role, { on })}
              label={`${capitalised(noun)} may book this room`}
            />
            {d.on && (
              <div className="ms-6 space-y-2">
                <Toggle
                  checked={d.limited}
                  onChange={(limited) => set(role, { limited })}
                  label={`Only at certain hours`}
                />
                {d.limited && (
                  <TrackHoursFields
                    start={d.start}
                    end={d.end}
                    windows={d.windows}
                    days={days}
                    dayStartMin={dayStartMin}
                    dayEndMin={dayEndMin}
                    onStart={(start) => set(role, { start })}
                    onEnd={(end) => set(role, { end })}
                    onWindows={(windows) => set(role, { windows })}
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
      {!draft.user.on && !draft.speaker.on && (
        <p className="text-xs text-stone-500 dark:text-stone-400">
          Only organisers can place sessions in this room.
        </p>
      )}
    </div>
  );
}

/** '' means "no capacity", which is a real state distinct from 0 — so a blank
 *  field parses to `null` with no complaint. A value the field cannot make a
 *  number of also parses to `null`, which is why saving is blocked on the
 *  error rather than on the value: `null` alone cannot tell "unset" from
 *  "wrong", and treating the second as the first would clear a capacity
 *  somebody was in the middle of typing. */
const parseCapacity = (raw: string) => parseNumberField(raw, capacityField);

const capacityLabel = (capacity: number | null): string =>
  capacity === null ? 'no capacity set' : plural(capacity, { one: 'seat', other: 'seats' });

/**
 * One room. Collapsed it is a summary row; expanded it is a real form.
 *
 * The previous version put a borderless input in the row that saved on blur,
 * which gave no hint it was editable and no way to cancel — and left capacity
 * and description with no editor at all, even though the API has always
 * accepted both.
 */
function RoomRow({
  room,
  index,
  total,
  days,
  dayStartMin,
  dayEndMin,
  attendeeLabel,
  reordering,
  onPatch,
  onMove,
  onDelete,
}: {
  room: RoomDto;
  index: number;
  total: number;
  days: string[];
  dayStartMin: number;
  dayEndMin: number;
  attendeeLabel: string;
  reordering: boolean;
  onPatch: (room: RoomDto, patch: Partial<RoomDto>) => Promise<void>;
  onMove: (index: number, direction: -1 | 1) => Promise<void>;
  onDelete: (room: RoomDto) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(room.name);
  const [capacity, setCapacity] = useState(room.capacity === null ? '' : String(room.capacity));
  const [description, setDescription] = useState(room.description);
  const [color, setColor] = useState(room.color);
  const [booking, setBooking] = useState(() => bookingDraftOf(room.booking));
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName(room.name);
    setCapacity(room.capacity === null ? '' : String(room.capacity));
    setDescription(room.description);
    setColor(room.color);
    setBooking(bookingDraftOf(room.booking));
  };

  const parsedCapacity = parseCapacity(capacity);

  const dirty =
    name.trim() !== room.name ||
    parsedCapacity.value !== room.capacity ||
    description.trim() !== room.description ||
    color !== room.color ||
    JSON.stringify(bookingOf(booking)) !== JSON.stringify(room.booking);

  const save = async () => {
    if (!name.trim() || parsedCapacity.error || !bookingValid(booking) || saving) return;
    setSaving(true);
    try {
      await onPatch(room, {
        name: name.trim(),
        capacity: parsedCapacity.value,
        description: description.trim(),
        color,
        booking: bookingOf(booking),
      });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="rounded-lg bg-stone-50 dark:bg-stone-800">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <div className="flex shrink-0">
          <IconButton
            onClick={() => void onMove(index, -1)}
            disabled={index === 0 || reordering}
            aria-label={`Move ${room.name} up`}
          >
            ↑
          </IconButton>
          <IconButton
            onClick={() => void onMove(index, 1)}
            disabled={index === total - 1 || reordering}
            aria-label={`Move ${room.name} down`}
          >
            ↓
          </IconButton>
        </div>

        <span
          aria-hidden
          className="h-5 w-5 shrink-0 rounded-full border border-stone-300 dark:border-stone-600"
          style={{ background: room.color }}
        />

        <div className="min-w-32 flex-1">
          <p className="truncate text-sm font-medium">{room.name}</p>
          <p className="truncate text-xs text-stone-500 dark:text-stone-400">
            {bookingSummary(room.booking, attendeeLabel) && (
              <span className="font-medium text-stone-600 dark:text-stone-300">
                {bookingSummary(room.booking, attendeeLabel)} ·{' '}
              </span>
            )}
            {capacityLabel(room.capacity)}
            {room.description && ` · ${room.description}`}
          </p>
        </div>

        <SecondaryButton
          className="shrink-0 px-3 py-1.5"
          onClick={() => {
            if (open) reset();
            setOpen(!open);
          }}
          aria-expanded={open}
        >
          {open ? 'Close' : 'Edit'}
        </SecondaryButton>
      </div>

      {open && (
        <div className="border-t border-stone-200 px-3 py-3 dark:border-stone-700">
          <FormStack>
            <FormGrid>
              <Field label="Room name">
                <ControlShell>
                  <TextInput
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                  />
                </ControlShell>
              </Field>
              <NumberField
                label="Capacity"
                hint="Leave blank if it does not matter."
                spec={capacityField}
                value={capacity}
                onChange={setCapacity}
                className="w-20"
              />
            </FormGrid>

            <Field label="Description" hint="Shown to attendees. Where it is, how to find it.">
              <TextArea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                maxLength={500}
                className="resize-none"
              />
            </Field>

            <ColorPicker
              value={color}
              onChange={setColor}
              palette={ROOM_COLORS}
              label="Room colour"
            />

            <RoomBookingFields
              draft={booking}
              onChange={setBooking}
              days={days}
              dayStartMin={dayStartMin}
              dayEndMin={dayEndMin}
              attendeeLabel={attendeeLabel}
            />

            <FormRow className="mt-1">
              <PrimaryButton
                onClick={() => void save()}
                disabled={
                  !dirty ||
                  !name.trim() ||
                  parsedCapacity.error !== null ||
                  !bookingValid(booking) ||
                  saving
                }
              >
                {saving ? 'Saving…' : 'Save room'}
              </PrimaryButton>
              <SecondaryButton
                onClick={() => {
                  reset();
                  setOpen(false);
                }}
              >
                Cancel
              </SecondaryButton>
              <DangerButton className="ms-auto" onClick={() => void onDelete(room)}>
                Delete
              </DangerButton>
            </FormRow>
          </FormStack>
        </div>
      )}
    </li>
  );
}

/** Rooms — create, edit, reorder, delete. */
export function AdminRooms({
  rooms,
  days,
  dayStartMin,
  dayEndMin,
  attendeeLabel,
  reordering,
  onCreate,
  onPatch,
  onMove,
  onDelete,
}: AdminRoomsProps) {
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  // Most rooms never get one, so the field is asked for rather than always sat
  // there taking width off the name.
  const [capacityOpen, setCapacityOpen] = useState(false);
  // Hours are set from the room's own form once it exists: the line that adds
  // a room asks who, and leaves when for the editor that has space for it.
  const [forAttendees, setForAttendees] = useState(false);
  const [forSpeakers, setForSpeakers] = useState(false);
  const [busy, setBusy] = useState(false);

  const parsedCapacity = parseCapacity(capacity);

  const add = async () => {
    if (!name.trim() || parsedCapacity.error || busy) return;
    setBusy(true);
    try {
      await onCreate({
        name: name.trim(),
        capacity: parsedCapacity.value,
        description: '',
        booking: {
          user: forAttendees ? { startMin: null, endMin: null, windows: [] } : null,
          speaker: forSpeakers ? { startMin: null, endMin: null, windows: [] } : null,
        },
      });
      setName('');
      setCapacity('');
      setCapacityOpen(false);
      setForAttendees(false);
      setForSpeakers(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="Rooms"
      description="Where sessions happen. Their order is the order of the schedule's columns."
      className="mb-6"
    >
      <ul className="mb-4 space-y-2">
        {rooms.map((room, index) => (
          <RoomRow
            key={room.id}
            room={room}
            index={index}
            total={rooms.length}
            days={days}
            dayStartMin={dayStartMin}
            dayEndMin={dayEndMin}
            attendeeLabel={attendeeLabel}
            reordering={reordering}
            onPatch={onPatch}
            onMove={onMove}
            onDelete={onDelete}
          />
        ))}
        {rooms.length === 0 && (
          <li className="text-sm text-stone-400 dark:text-stone-500">No rooms yet.</li>
        )}
      </ul>

      {/* One line on a desktop, wrapping on a phone. `items-end` is doing the
          alignment, so nothing here carries a nudged margin — which is why the
          capacity field has no hint: a hint would make it taller than the name
          and lift the buttons off the baseline. */}
      <InlineForm onSubmit={() => void add()}>
        <FormRow>
          <div className="min-w-40 flex-1">
            <Field label="New room">
              <ControlShell>
                <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </ControlShell>
            </Field>
          </div>

          {capacityOpen ? (
            <NumberField
              label="Capacity"
              spec={capacityField}
              value={capacity}
              onChange={setCapacity}
              className="w-20"
              autoFocus
            />
          ) : (
            <SecondaryButton onClick={() => setCapacityOpen(true)}>
              Specify capacity
            </SecondaryButton>
          )}

          <PrimaryButton
            type="submit"
            disabled={!name.trim() || parsedCapacity.error !== null || busy}
          >
            Add room
          </PrimaryButton>
        </FormRow>

        {/* Sits against the name field it qualifies, not floating in the gap
            between two form rows. */}
        <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
          <Toggle
            checked={forAttendees}
            onChange={setForAttendees}
            label={`${capitalised(roleNoun('user', attendeeLabel))} may book this room`}
          />
          <Toggle
            checked={forSpeakers}
            onChange={setForSpeakers}
            label="Speakers may book this room"
          />
        </div>
      </InlineForm>
    </Section>
  );
}
