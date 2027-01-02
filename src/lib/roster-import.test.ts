import { describe, expect, it } from "vitest";
import { planImport, type ExistingMember } from "./roster-import";
import { parseRoster, parseRosterSource } from "./roster-source";

const has = (
  id: string,
  name: string,
  gtid: string | null,
  active = true,
): ExistingMember => ({ id, name, gtid, active });
const plan = (
  roster: [string, string | null][],
  existing: ExistingMember[] = [],
  open: string[] = [],
) =>
  planImport(
    roster.map(([name, gtid]) => ({ name, gtid })),
    existing,
    new Set(open),
  );

describe("planImport", () => {
  it("adds new people and leaves matching ones alone", () => {
    const p = plan(
      [["Ann Lee", "900000001"], ["Bo Diaz", "900000002"]],
      [has("a", "Ann Lee", "900000001")],
    );
    expect(p.add).toEqual([{ name: "Bo Diaz", gtid: "900000002" }]);
    expect(p.unchanged).toBe(1);
    expect([p.change, p.missing, p.held, p.conflicts, p.noGtid].flat()).toEqual([]);
  });

  it("matches on GTID when the name differs", () => {
    const p = plan([["Annie Lee", "900000001"]], [has("a", "Ann Lee", "900-000-001")]);
    expect(p.change).toEqual([{ id: "a", name: "Ann Lee", newName: "Annie Lee" }]);
    expect(p.add).toEqual([]);
  });

  it("never replaces a GTID because the name matches", () => {
    const p = plan([["Ann Lee", "900000009"]], [has("a", "Ann Lee", "900000001")]);
    expect(p.conflicts).toEqual([{ name: "Ann Lee", reason: "different-gtid" }]);
    expect([p.add, p.change, p.missing].flat()).toEqual([]);
  });

  it("doesn't suggest correcting the GTID of a different member", () => {
    const p = plan(
      [["Ann Lee", "900000009"], ["Annie Lee", "900000001"]],
      [has("a", "Ann Lee", "900000001")],
    );
    expect(p.conflicts).toEqual([{ name: "Ann Lee", reason: "same-name" }]);
    expect(p.change[0].newName).toBe("Annie Lee");
  });

  it("fills in a missing GTID by exact name", () => {
    const p = plan([["Ann Lee", "900000001"]], [has("a", "ann  lee", null)]);
    expect(p.change).toEqual([
      { id: "a", name: "ann  lee", newName: "Ann Lee", newGtid: "900000001" },
    ]);
  });

  it("leaves out people with no GTID, and doesn't offer to remove them", () => {
    const p = plan([["Ann Lee", null]], [has("a", "Ann Lee", "900000001")]);
    expect(p.noGtid).toEqual(["Ann Lee"]);
    expect([p.add, p.change, p.missing].flat()).toEqual([]);
  });

  it("lists active people who aren't in the source, but not inactive ones", () => {
    const p = plan(
      [["Cy Fox", "900000003"]],
      [
        has("a", "Ann Lee", "900000001"),
        has("b", "Bo Diaz", null),
        has("c", "Cy Fox", "900000003"),
        has("d", "Cyrus Fox", "900000003"),
        has("e", "Ed Gray", "900000005", false),
      ],
    );
    expect(p.missing.map((m) => [m.id, m.reason])).toEqual([
      ["a", "gone"],
      ["b", "no-gtid"],
      ["d", "duplicate"],
    ]);
  });

  it("reactivates a returning member", () => {
    const p = plan([["Ann Lee", "900000001"]], [has("a", "Ann Lee", "900000001", false)]);
    expect(p.change).toEqual([{ id: "a", name: "Ann Lee", reactivate: true }]);
  });

  it("holds name and GTID changes for voters in an open election", () => {
    const p = plan(
      [["Annie Lee", "900000001"], ["Bo Diaz", "900000002"], ["Cyrus Fox", "900000003"]],
      [
        has("a", "Ann Lee", "900000001"),
        has("b", "Bo Diaz", null),
        has("c", "Cy Fox", "900000003", false),
      ],
      ["a", "b", "c"],
    );
    expect(p.held.map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(p.change).toEqual([{ id: "c", name: "Cy Fox", reactivate: true }]);
  });

  it("never gives two people the same name", () => {
    const p = plan(
      [["Ann Lee", "900000001"], ["ann lee", "900000002"], ["Bo Diaz", "900000003"]],
      [has("b", "Bob Diaz", "900000003"), has("x", "Bo Diaz", "900000009", false)],
    );
    expect(p.add).toEqual([{ name: "Ann Lee", gtid: "900000001" }]);
    expect(p.change).toEqual([]);
    expect(p.conflicts.map((c) => c.reason)).toEqual(["same-name", "same-name"]);
  });
});

describe("parseRoster", () => {
  it("cleans up names and IDs", () => {
    expect(
      parseRoster({ members: [{ name: " Ann  Lee ", id: "900-000-001" }, { name: "Bo", id: null }] }),
    ).toEqual([{ name: "Ann Lee", gtid: "900000001" }, { name: "Bo", gtid: null }]);
  });
  it("refuses a broken answer", () => {
    for (const body of [
      null,
      [],
      {},
      { members: "x" },
      { members: [null] },
      { members: [{ id: "900000001" }] },
      { members: [{ name: "Ann", id: 900000001 }] },
      { members: [{ name: "Ann", id: "1" }, { name: "Bo", id: "1" }] },
    ]) {
      expect(() => parseRoster(body)).toThrow();
    }
  });
});

describe("parseRosterSource", () => {
  it("is off unless both settings are usable", () => {
    const url = "http://roster:8090/members";
    expect(parseRosterSource({})).toBeNull();
    expect(parseRosterSource({ ROSTER_URL: url })).toBeNull();
    expect(parseRosterSource({ ROSTER_TOKEN: "t" })).toBeNull();
    expect(parseRosterSource({ ROSTER_URL: "file:///etc/x", ROSTER_TOKEN: "t" })).toBeNull();
    expect(parseRosterSource({ ROSTER_URL: url, ROSTER_TOKEN: "t" })).toEqual({ url, token: "t" });
  });
});
