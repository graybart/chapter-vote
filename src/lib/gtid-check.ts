import { normalizeGtid } from "./utils";

/**
 * GTID check with a limit on wrong guesses, shared by the verify and vote
 * endpoints so neither can be used to get around the other.
 *
 * Counted per member, not per IP address: at a meeting everyone shares the
 * same wifi address, and a guesser could switch addresses anyway. Kept in
 * memory, which is enough for a single server; a restart clears it. (On
 * serverless each instance keeps its own count, so the limit is looser.)
 */
export const MAX_WRONG = 10;
export const WINDOW_MS = 5 * 60 * 1000;

export type GtidResult = "ok" | "mismatch" | "locked";

interface Wrong {
  count: number;
  resetAt: number;
}

// On globalThis because Next.js bundles each route separately, and both
// routes have to see the same counts.
const store = globalThis as unknown as { __gtidWrong?: Map<string, Wrong> };
const wrong = (store.__gtidWrong ??= new Map<string, Wrong>());

/**
 * Synchronous on purpose: with no `await` between reading and updating the
 * count, a burst of parallel requests can't slip past the limit.
 */
export function checkGtid(
  memberId: string,
  storedGtid: string | null | undefined,
  givenGtid: unknown,
  now = Date.now(),
): GtidResult {
  const stored = normalizeGtid(storedGtid);
  if (!stored) return "ok"; // no GTID on file: nothing to check

  let entry = wrong.get(memberId);
  if (entry && entry.resetAt <= now) {
    wrong.delete(memberId);
    entry = undefined;
  }
  // Refuse even a correct GTID here, or guessing could simply continue.
  if (entry && entry.count >= MAX_WRONG) return "locked";

  if (stored === normalizeGtid(givenGtid)) {
    wrong.delete(memberId);
    return "ok";
  }
  if (entry) entry.count++;
  else wrong.set(memberId, { count: 1, resetAt: now + WINDOW_MS });
  return "mismatch";
}

export const LOCKED_MESSAGE =
  "Too many wrong GTIDs for this name. Wait five minutes and try again, or see the election officer.";
