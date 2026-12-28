import type { Db } from './db.js';

interface Reference {
  child: string;
  from: string;
  table: string;
  to: string | null;
}

/**
 * Delete one event and every row that hangs off it, at any depth.
 *
 * The tables come from the schema's own foreign keys rather than from a list.
 * The list this replaces had fallen behind the migrations: a demo event with
 * a tagged pitch, a profile claim or a notification in it could not be
 * reseeded, because the delete failed on a table nobody had added.
 *
 * Only children are followed, never parents, so `identities` — which belong
 * to the instance and not to an event — are out of reach. Caller wraps this
 * in a transaction.
 */
export function wipeEvent(db: Db, eventId: number): void {
  const tables = db
    .prepare<[], { name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all();
  const references = tables.flatMap(({ name }) =>
    (db.pragma(`foreign_key_list("${name}")`) as Omit<Reference, 'child'>[]).map((f) => ({
      child: name,
      from: f.from,
      table: f.table,
      to: f.to,
    })),
  );

  const wipe = (table: string, where: string): void => {
    for (const ref of references) {
      if (ref.table !== table) continue;
      wipe(
        ref.child,
        `"${ref.from}" IN (SELECT "${ref.to ?? 'id'}" FROM "${table}" WHERE ${where})`,
      );
    }
    db.prepare(`DELETE FROM "${table}" WHERE ${where}`).run(eventId);
  };
  wipe('events', 'id = ?');
}
