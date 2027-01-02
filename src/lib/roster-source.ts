/**
 * Optional outside source for the chapter roster: any address that returns
 * the active members as JSON. Without these settings members are only pasted
 * in or added by hand. See "Advanced: import members from a roster database"
 * in the README.
 */
import { normalizeGtid } from "./utils";

export type RosterPerson = { name: string; gtid: string | null };
export type RosterSource = { url: string; token: string };

type Env = Record<string, string | undefined>;

const TIMEOUT_MS = 8000;
const MAX_PEOPLE = 5000;

/** Null unless both settings are there and usable. */
export function parseRosterSource(env: Env): RosterSource | null {
  const url = env.ROSTER_URL?.trim();
  const token = env.ROSTER_TOKEN?.trim();
  if (!url || !token) return null;
  try {
    if (!["http:", "https:"].includes(new URL(url).protocol)) return null;
  } catch {
    return null;
  }
  return { url, token };
}

export const rosterSource = () => parseRosterSource(process.env);

/** Checks the whole answer, so a broken one is refused rather than half-imported. */
export function parseRoster(body: unknown): RosterPerson[] {
  const rows = (body as { members?: unknown } | null)?.members;
  if (!Array.isArray(rows) || rows.length > MAX_PEOPLE) {
    throw new Error("unexpected answer");
  }
  const seen = new Set<string>();
  return rows.map((row) => {
    const { name: rawName, id } = (row ?? {}) as { name?: unknown; id?: unknown };
    const name =
      typeof rawName === "string" ? rawName.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > 200) throw new Error("a member has no usable name");
    if (id != null && typeof id !== "string") throw new Error("an ID isn't text");
    const gtid = normalizeGtid(id) || null;
    if (gtid && seen.has(gtid)) throw new Error("two members share an ID");
    if (gtid) seen.add(gtid);
    return { name, gtid };
  });
}

export async function fetchRoster(source: RosterSource): Promise<RosterPerson[]> {
  const res = await fetch(source.url, {
    headers: { Authorization: `Bearer ${source.token}` },
    cache: "no-store",
    redirect: "error", // never pass the token on to another address
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  return parseRoster(await res.json());
}
