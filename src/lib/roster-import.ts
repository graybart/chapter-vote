import { normalizeGtid, normalizeName } from "./utils";
import type { RosterPerson } from "./roster-source";

export type ExistingMember = {
  id: string;
  name: string;
  gtid: string | null;
  active: boolean;
};

export type MemberChange = {
  id: string;
  name: string;
  newName?: string;
  /** Only ever fills in a missing GTID; one on file is never replaced. */
  newGtid?: string;
  reactivate?: true;
};

export type ImportPlan = {
  add: { name: string; gtid: string }[];
  change: MemberChange[];
  /** Changes left out because the person is a voter in an open election. */
  held: { id: string; name: string; newName?: string; newGtid?: string }[];
  /** Active here, but not matched to an active member in the source. */
  missing: { id: string; name: string; reason: "gone" | "duplicate" | "no-gtid" }[];
  /** Active in the source without a GTID. Never imported: they'd vote unchecked. */
  noGtid: string[];
  /** Needs a person to sort out. Never imported. */
  conflicts: { name: string; reason: "different-gtid" | "same-name" }[];
  unchanged: number;
};

/**
 * Works out what an import would do, without doing it.
 *
 * People are matched on GTID. A name alone is used in one case: someone here
 * with no GTID on file gets the GTID of the member with that exact name.
 */
export function planImport(
  roster: RosterPerson[],
  existing: ExistingMember[],
  openVoterIds: ReadonlySet<string>,
): ImportPlan {
  const plan: ImportPlan = {
    add: [],
    change: [],
    held: [],
    missing: [],
    noGtid: [],
    conflicts: [],
    unchanged: 0,
  };

  const byGtid = new Map<string, ExistingMember[]>();
  const byName = new Map<string, ExistingMember[]>();
  const push = (
    map: Map<string, ExistingMember[]>,
    key: string,
    m: ExistingMember,
  ) => map.set(key, [...(map.get(key) ?? []), m]);
  for (const m of existing) {
    const gtid = normalizeGtid(m.gtid);
    if (gtid) push(byGtid, gtid, m);
    push(byName, normalizeName(m.name), m);
  }

  const activeGtids = new Set(roster.map((p) => p.gtid).filter(Boolean));
  const accountedFor = new Set<string>();
  const newNames = new Set<string>();
  /** Names are unique here, so a new one must not be anyone else's. */
  const claimName = (name: string, ownId?: string): boolean => {
    const key = normalizeName(name);
    const taken =
      newNames.has(key) || (byName.get(key) ?? []).some((m) => m.id !== ownId);
    if (!taken) newNames.add(key);
    return !taken;
  };

  for (const person of roster) {
    const sameName = byName.get(normalizeName(person.name)) ?? [];
    if (!person.gtid) {
      plan.noGtid.push(person.name);
      sameName.forEach((m) => accountedFor.add(m.id));
      continue;
    }

    const sameGtid = byGtid.get(person.gtid) ?? [];
    const match =
      sameGtid.find((m) => m.name === person.name) ??
      sameGtid.find((m) => m.active) ??
      sameGtid[0] ??
      sameName.find((m) => !normalizeGtid(m.gtid));

    if (!match) {
      if (sameName.length > 0) {
        // Someone here matched by GTID to another member is a different person,
        // so don't suggest correcting their GTID.
        const someoneElse = sameName.some((m) =>
          activeGtids.has(normalizeGtid(m.gtid)),
        );
        plan.conflicts.push({
          name: person.name,
          reason: someoneElse ? "same-name" : "different-gtid",
        });
        sameName.forEach((m) => accountedFor.add(m.id));
      } else if (claimName(person.name)) {
        plan.add.push({ name: person.name, gtid: person.gtid });
      } else {
        plan.conflicts.push({ name: person.name, reason: "same-name" });
      }
      continue;
    }

    accountedFor.add(match.id);
    const details: { newName?: string; newGtid?: string } = {};
    if (match.name !== person.name) {
      if (claimName(person.name, match.id)) details.newName = person.name;
      else plan.conflicts.push({ name: person.name, reason: "same-name" });
    }
    if (!normalizeGtid(match.gtid)) details.newGtid = person.gtid;

    const hasDetails = Object.keys(details).length > 0;
    // Voters pick their name and are checked against the GTID on file, so
    // neither may shift under an election that's running.
    const hold = hasDetails && openVoterIds.has(match.id);
    if (hold) plan.held.push({ id: match.id, name: match.name, ...details });
    if ((hasDetails && !hold) || !match.active) {
      plan.change.push({
        id: match.id,
        name: match.name,
        ...(hold ? {} : details),
        ...(match.active ? {} : { reactivate: true as const }),
      });
    } else if (!hold) {
      plan.unchanged++;
    }
  }

  for (const m of existing) {
    if (!m.active || accountedFor.has(m.id)) continue;
    const gtid = normalizeGtid(m.gtid);
    plan.missing.push({
      id: m.id,
      name: m.name,
      reason: !gtid ? "no-gtid" : activeGtids.has(gtid) ? "duplicate" : "gone",
    });
  }

  const sortByName = (rows: { name: string }[]) =>
    rows.sort((a, b) => a.name.localeCompare(b.name));
  [plan.add, plan.change, plan.held, plan.missing, plan.conflicts].forEach(
    sortByName,
  );
  plan.noGtid.sort((a, b) => a.localeCompare(b));
  return plan;
}
