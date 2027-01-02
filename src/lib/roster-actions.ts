"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { eq, inArray, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import * as t from "@/db/schema";
import { planImport, type ImportPlan } from "@/lib/roster-import";
import {
  fetchRoster,
  rosterSource,
  type RosterPerson,
} from "@/lib/roster-source";

/** What the browser needs to show: GTIDs are cut to their last four digits. */
export type ImportPreview = {
  key: string;
  add: { name: string; gtid: string }[];
  change: { id: string; name: string; what: string }[];
  held: { id: string; name: string; what: string }[];
  missing: ImportPlan["missing"];
  noGtid: string[];
  conflicts: ImportPlan["conflicts"];
  unchanged: number;
};

export type ImportResult =
  | { status: "error"; message: string }
  | { status: "preview"; preview: ImportPreview; message?: string }
  | { status: "done"; message: string };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const keyOf = (plan: ImportPlan) =>
  createHash("sha256").update(JSON.stringify(plan)).digest("hex");

const lastFour = (gtid: string) => `•••••${gtid.slice(-4)}`;

function describe(c: {
  newName?: string;
  newGtid?: string;
  reactivate?: true;
}): string {
  return [
    c.newName && `name becomes ${c.newName}`,
    c.newGtid && `GTID ${lastFour(c.newGtid)} added (matched by name)`,
    c.reactivate && "active again",
  ]
    .filter(Boolean)
    .join(", ");
}

function toPreview(plan: ImportPlan): ImportPreview {
  const show = (c: ImportPlan["change"][number]) => ({
    id: c.id,
    name: c.name,
    what: describe(c),
  });
  return {
    key: keyOf(plan),
    add: plan.add.map((m) => ({ name: m.name, gtid: lastFour(m.gtid) })),
    change: plan.change.map(show),
    held: plan.held.map(show),
    missing: plan.missing,
    noGtid: plan.noGtid,
    conflicts: plan.conflicts,
    unchanged: plan.unchanged,
  };
}

async function buildPlan(tx: Tx | typeof db, roster: RosterPerson[]) {
  const members = await tx.select().from(t.members).orderBy(t.members.id);
  const openVoters = await tx
    .select({ id: t.electionVoters.memberId })
    .from(t.electionVoters)
    .innerJoin(t.elections, eq(t.elections.id, t.electionVoters.electionId))
    .where(eq(t.elections.status, "open"));
  return planImport(roster, members, new Set(openVoters.map((v) => v.id)));
}

/** The active members, or a message saying why there aren't any. */
async function loadRoster(): Promise<RosterPerson[] | string> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "admin") {
    return "Only full admins can import members. Sign in again if you are one.";
  }
  const source = rosterSource();
  if (!source) return "The roster database isn't set up for this app.";
  try {
    const roster = await fetchRoster(source);
    // Otherwise an empty answer would offer to take everyone off.
    if (roster.length === 0) {
      return "The roster database has no active members, so there's nothing to import.";
    }
    return roster;
  } catch (e) {
    console.error(
      "[roster] import failed:",
      e instanceof Error ? e.message : "unknown error",
    );
    return "Couldn't get members from the roster database. Nothing has changed. You can still paste names below.";
  }
}

export async function previewRosterImport(): Promise<ImportResult> {
  const roster = await loadRoster();
  if (typeof roster === "string") return { status: "error", message: roster };
  return { status: "preview", preview: toPreview(await buildPlan(db, roster)) };
}

/**
 * Saves the import the admin was shown. The roster is read again, and if that
 * would now do anything different, nothing is saved and the new version is
 * shown instead. Nobody is ever deleted and no election's voter list changes:
 * people taken off are only marked inactive.
 */
export async function applyRosterImport(
  key: string,
  removeIds: string[],
): Promise<ImportResult> {
  const roster = await loadRoster();
  if (typeof roster === "string") return { status: "error", message: roster };
  if (typeof key !== "string" || !Array.isArray(removeIds)) {
    return { status: "error", message: "Open the import again." };
  }

  const result = await db.transaction(async (tx): Promise<ImportResult> => {
    // Keeps other roster edits out until this is saved. Voting only reads
    // members, so it carries on.
    await tx.execute(sql`LOCK TABLE members IN SHARE ROW EXCLUSIVE MODE`);
    const plan = await buildPlan(tx, roster);
    if (keyOf(plan) !== key) {
      return {
        status: "preview",
        preview: toPreview(plan),
        message:
          "Something changed since you opened this, so nothing was saved. Check the new list.",
      };
    }

    if (plan.add.length > 0) await tx.insert(t.members).values(plan.add);
    for (const c of plan.change) {
      await tx
        .update(t.members)
        .set({
          ...(c.newName ? { name: c.newName } : {}),
          ...(c.newGtid ? { gtid: c.newGtid } : {}),
          ...(c.reactivate ? { active: true } : {}),
        })
        .where(eq(t.members.id, c.id));
    }
    // Only people this import offered to take off.
    const chosen = new Set(removeIds);
    const remove = plan.missing.filter((m) => chosen.has(m.id));
    if (remove.length > 0) {
      await tx
        .update(t.members)
        .set({ active: false })
        .where(inArray(t.members.id, remove.map((m) => m.id)));
    }
    return {
      status: "done",
      message: `Added ${plan.add.length}, updated ${plan.change.length}, made ${remove.length} inactive.`,
    };
  });
  if (result.status === "done") revalidatePath("/admin/roster");
  return result;
}
