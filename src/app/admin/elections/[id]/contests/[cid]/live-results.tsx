"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import {
  closeContest,
  closeContestAndPublish,
  reopenContest,
  resetBallot,
  setContestPaused,
  setResultsPublished,
} from "@/lib/actions";
import type { MultiSeatIrvResult, SeatResult } from "@/lib/irv";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ResultsPayload {
  viewerRole: "admin" | "observer";
  contest: {
    id: string;
    title: string;
    status: "pending" | "open" | "closed";
    seats: number;
    method: "ranked" | "single";
    paused: boolean;
    resultsPublished: boolean;
    electionStatus: string;
  };
  candidates: { id: string; name: string; withdrawn: boolean }[];
  turnout: { voted: number; eligible: number; abstained: number };
  checklist: { memberId: string; name: string; voted: boolean }[];
  result: MultiSeatIrvResult;
}

/**
 * One seat's count, boiled down to what gets read out to the chapter:
 * the final numbers, how many ballots ran out of usable rankings, and
 * whether the ranked-choice machinery was needed at all.
 *
 * A single round means nobody was eliminated — the first choices alone
 * settled it, so ranked choice never came into play. That distinction
 * matters at a meeting, where "it was decided on first choices" is a
 * much easier thing to announce than a multi-round redistribution.
 */
function SeatSummary({
  seatResult,
  showHeading,
  isRanked,
  name,
}: {
  seatResult: SeatResult;
  showHeading: boolean;
  isRanked: boolean;
  name: (id: string | null) => string;
}) {
  const rounds = seatResult.rounds;
  const first = rounds[0];
  const final = rounds[rounds.length - 1];
  if (!first || !final) return null;

  const roundsRun = rounds.length;
  const eliminated = rounds.reduce((n, r) => n + r.eliminated.length, 0);
  const exhausted = final.exhaustedBallots;
  // Ballots that counted toward someone in the first round, plus the ones
  // that didn't — that's everything cast for this contest.
  const castForSeat =
    Object.values(first.tally).reduce((s, n) => s + n, 0) +
    first.exhaustedBallots;

  // Final standings, with each candidate's first-choice count alongside so
  // eliminated names don't simply vanish from the summary.
  const rows = Object.keys(first.tally)
    .map((cid) => ({
      cid,
      first: first.tally[cid] ?? 0,
      final: final.tally[cid],
    }))
    .sort((a, b) => (b.final ?? -1) - (a.final ?? -1) || b.first - a.first);

  const usageLine = !isRanked ? null : roundsRun > 1 ? (
    <>
      <strong className="font-semibold">Ranked choice voting used</strong> —
      decided after {roundsRun} rounds, with {eliminated} candidate
      {eliminated === 1 ? "" : "s"} eliminated and their ballots transferred.
    </>
  ) : seatResult.isTie ? (
    <>
      <strong className="font-semibold">Ranked choice voting not used</strong>{" "}
      — the leaders are tied on first choices, so there was nothing to
      redistribute.
    </>
  ) : (
    <>
      <strong className="font-semibold">Ranked choice voting not used</strong>{" "}
      — a candidate held a majority of first choices outright, so no
      elimination rounds were needed.
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      {showHeading && (
        <div className="flex items-center gap-2 border-b border-outline-variant pb-1">
          <span className="m3-title">Seat {seatResult.seat}</span>
          {seatResult.winner ? (
            <span className="m3-body-sm text-tertiary">
              → {name(seatResult.winner)}
            </span>
          ) : (
            <span className="m3-body-sm text-amber-700">
              → unresolved tie
            </span>
          )}
        </div>
      )}

      {usageLine && (
        <p className="m3-body text-on-surface-variant">{usageLine}</p>
      )}

      <dl className="flex flex-col">
        {rows.map((r) => (
          <div
            key={r.cid}
            className="flex items-baseline justify-between gap-4 border-b border-outline-variant/60 py-1.5 last:border-b-0"
          >
            <dt
              className={`m3-body ${
                r.final === undefined
                  ? "text-on-surface-variant line-through"
                  : ""
              }`}
            >
              {name(r.cid)}
            </dt>
            <dd className="m3-body shrink-0 tabular-nums">
              {r.final ?? 0}
              {roundsRun > 1 && isRanked && (
                <span className="m3-body-sm ml-2 text-on-surface-variant">
                  ({r.first} first choice{r.first === 1 ? "" : "s"})
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      <p className="m3-body-sm text-on-surface-variant">
        {isRanked ? (
          exhausted > 0 ? (
            <>
              <span className="tabular-nums">{exhausted}</span> of{" "}
              <span className="tabular-nums">{castForSeat}</span> ballots
              exhausted — every candidate they ranked has been eliminated, so
              they count toward no one in the final round.
            </>
          ) : (
            <>No ballots exhausted — every ballot cast still counted in the
            final round.</>
          )
        ) : exhausted > 0 ? (
          <>
            <span className="tabular-nums">{exhausted}</span> of{" "}
            <span className="tabular-nums">{castForSeat}</span> ballots
            abstained and are excluded from the count.
          </>
        ) : (
          <>No abstentions.</>
        )}
      </p>
    </div>
  );
}

const POLL_MS = 3000;

export function LiveResults({ contestId }: { contestId: string }) {
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const refetch = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/contests/${contestId}/results`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData(await res.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "fetch failed");
    }
  }, [contestId]);

  useEffect(() => {
    refetch();
    const id = setInterval(refetch, POLL_MS);
    return () => clearInterval(id);
  }, [refetch]);

  if (!data) {
    return (
      <p className="text-sm text-on-surface-variant">
        {error ? `Couldn’t load results (${error}) — retrying…` : "Loading…"}
      </p>
    );
  }

  const names = new Map(data.candidates.map((c) => [c.id, c.name]));
  const name = (id: string | null) =>
    (id && names.get(id)) || "Unknown candidate";
  const { result, turnout, checklist, contest } = data;
  const canManage = data.viewerRole === "admin";
  const pct =
    turnout.eligible > 0
      ? Math.round((turnout.voted / turnout.eligible) * 100)
      : 0;
  const notVoted = checklist.filter((v) => !v.voted);
  const voted = checklist.filter((v) => v.voted);
  const multiSeat = contest.seats > 1;
  // A plain multiple-choice contest is one count, not a series of rounds.
  const isRanked = contest.method !== "single";

  return (
    <div className="flex flex-col gap-6">
      {/* Status + actions */}
      <div className="flex flex-wrap items-center gap-3">
        <Badge
          variant={
            contest.status === "open"
              ? contest.paused
                ? "destructive"
                : "success"
              : contest.status === "closed"
                ? "outline"
                : "secondary"
          }
        >
          {contest.status === "open"
            ? contest.paused
              ? "voting paused"
              : "voting open — live"
            : contest.status === "pending"
              ? "draft"
              : contest.status}
        </Badge>
        {canManage && contest.status === "open" && (
          <>
            <Button
              size="sm"
              variant={contest.paused ? "warning" : "secondary"}
              disabled={isPending}
              disabledReason="Working — please wait…"
              hint={
                contest.paused
                  ? undefined
                  : "Stops new ballots without closing the contest — use it while you reset a ballot or exclude someone."
              }
              onClick={() =>
                startTransition(async () => {
                  await setContestPaused(contestId, !contest.paused);
                  await refetch();
                })
              }
            >
              {contest.paused ? "Resume voting" : "Pause voting"}
            </Button>
            <Button
              size="sm"
              disabled={isPending}
              disabledReason="Working — please wait…"
              onClick={() => {
                if (
                  confirm(
                    "Close voting for this contest and put the result on the projector?",
                  )
                ) {
                  startTransition(async () => {
                    await closeContestAndPublish(contestId);
                    await refetch();
                  });
                }
              }}
            >
              Close Voting and Display Results
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={isPending}
              disabledReason="Working — please wait…"
              onClick={() => {
                if (
                  confirm(
                    "Close voting for this contest? The result will be frozen but not shown on the projector yet.",
                  )
                ) {
                  startTransition(async () => {
                    await closeContest(contestId);
                    await refetch();
                  });
                }
              }}
            >
              Close voting
            </Button>
          </>
        )}
        {canManage && contest.status === "closed" && (
          <Button
            size="sm"
            variant={contest.resultsPublished ? "outline" : "secondary"}
            disabled={isPending}
            disabledReason="Working — please wait…"
            onClick={() =>
              startTransition(async () => {
                await setResultsPublished(contestId, !contest.resultsPublished);
                await refetch();
              })
            }
          >
            {contest.resultsPublished
              ? "Hide result from projector"
              : "Show result on projector"}
          </Button>
        )}
        {canManage && contest.status === "closed" && contest.electionStatus === "open" && (
          <Button
            variant="outline"
            size="sm"
            disabled={isPending}
            disabledReason="Working — please wait…"
            onClick={() =>
              startTransition(async () => {
                await reopenContest(contestId);
                await refetch();
              })
            }
          >
            Reopen voting
          </Button>
        )}
        {error && (
          <span className="text-xs text-destructive">
            Connection issue — retrying
          </span>
        )}
      </div>

      {/* Winner(s) / tie banner */}
      {result.winners.length > 0 && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4">
          <div className="text-sm text-emerald-700">
            {multiSeat
              ? `${contest.status === "closed" ? "Elected" : "Currently winning"} — ${result.winners.length} of ${contest.seats} seat${contest.seats === 1 ? "" : "s"} filled`
              : contest.status === "closed"
                ? "Winner (official)"
                : "Current leader"}
          </div>
          {multiSeat ? (
            <ol className="mt-1 flex flex-col gap-0.5">
              {result.winners.map((w, i) => (
                <li key={w} className="text-lg font-bold text-emerald-900">
                  <span className="mr-2 text-sm font-normal text-emerald-700">
                    Seat {i + 1}
                  </span>
                  {name(w)}
                </li>
              ))}
            </ol>
          ) : (
            <div className="text-2xl font-bold text-emerald-900">
              {name(result.winners[0])}
            </div>
          )}
        </div>
      )}
      {result.isTie && (
        <div className="rounded-lg border-2 border-amber-400 bg-amber-50 p-4">
          <div className="font-semibold text-amber-900">
            Tie — no winner declared{multiSeat && ` for seat ${result.winners.length + 1}`}
          </div>
          <p className="mt-1 text-sm text-amber-900">
            The count cannot separate these candidates:{" "}
            <span className="font-semibold">
              {result.tiedCandidates.map(name).join(", ") || "—"}
            </span>
          </p>
          <p className="mt-1 text-sm text-amber-800">
            Breaking this tie would require picking by chance, which this
            system will not do. Announce the tie to the chapter and hold a
            revote{multiSeat && " for the remaining seat(s)"}.
            {result.winners.length > 0 &&
              multiSeat &&
              " Seats already awarded above were decided outright and stand."}
          </p>
        </div>
      )}
      {!result.isTie &&
        contest.status === "closed" &&
        result.winners.length < contest.seats && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
            <div className="font-semibold text-amber-900">
              {contest.seats - result.winners.length} seat(s) unfilled
            </div>
            <p className="text-sm text-amber-800">
              No remaining candidate had any support left on the continuing
              ballots, so the count couldn’t fill every seat. The chapter will
              need to re-nominate or hold another vote for the rest.
            </p>
          </div>
        )}

      {/* Turnout */}
      <Card>
        <CardHeader>
          <CardTitle>
            Turnout: {turnout.voted} / {turnout.eligible} ({pct}%)
            {turnout.abstained > 0 && (
              <span className="ml-2 text-sm font-normal text-on-surface-variant">
                · {turnout.abstained} abstained
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-highest">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Count summary */}
      <Card>
        <CardHeader>
          <CardTitle>{isRanked ? "Count summary" : "Vote count"}</CardTitle>
          <CardDescription>
            {contest.status === "open"
              ? "Recomputed live as ballots come in."
              : "Frozen official tally."}
            {isRanked
              ? multiSeat &&
                " Seats are awarded one at a time; each winner is removed from all ballots before the next seat is counted."
              : " Each voter picked one option; abstentions are excluded from the vote count."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {result.seatResults.length === 0 && (
            <p className="m3-body text-on-surface-variant">No ballots yet.</p>
          )}
          {result.seatResults.map((seatResult) => (
            <SeatSummary
              key={seatResult.seat}
              seatResult={seatResult}
              showHeading={multiSeat && isRanked}
              isRanked={isRanked}
              name={name}
            />
          ))}
        </CardContent>
      </Card>

      {/* Who has / hasn't voted */}
      <Card>
        <CardHeader>
          <CardTitle>Roster check</CardTitle>
          <CardDescription>
            Ballots are secret — this only shows who has turned one in. While
            voting is open, “reset” nullifies someone’s ballot (permanently
            discarded, never viewed) so they can vote again — e.g. after
            voting under the wrong name.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2">
          <div>
            <div className="mb-2 text-sm font-medium text-amber-700">
              Hasn’t voted ({notVoted.length})
            </div>
            <div className="flex flex-col gap-1 text-sm">
              {notVoted.map((v) => (
                <span key={v.memberId}>{v.name}</span>
              ))}
              {notVoted.length === 0 && (
                <span className="text-on-surface-variant">
                  Everyone has voted 🎉
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium text-emerald-700">
              Voted ({voted.length})
            </div>
            <div className="flex flex-col gap-1 text-sm text-on-surface-variant">
              {voted.map((v) => (
                <div
                  key={v.memberId}
                  className="flex items-center justify-between gap-2"
                >
                  <span>✓ {v.name}</span>
                  {canManage && contest.status === "open" && (
                    <button
                      disabled={isPending}
                      title={isPending ? "Working — please wait…" : undefined}
                      onClick={() => {
                        if (
                          confirm(
                            `Reset ${v.name}’s ballot for “${contest.title}”? ` +
                              `Their vote will be permanently discarded (contents are never shown) and they can vote again.`,
                          )
                        ) {
                          startTransition(async () => {
                            await resetBallot(contestId, v.memberId);
                            await refetch();
                          });
                        }
                      }}
                      className="text-xs underline hover:text-destructive disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      reset
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
